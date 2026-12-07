# ClubFlow → WorkBuddy 云服务形态改造 · 只读差异清单

**日期**：2026-12-06
**性质**：只读核查报告。**本轮未修改任何代码、配置或云资源**，仅新增本文档。
**目的**：在动手改造前，逐条列清「改成静态前端 + WorkBuddy 云服务」后 24 个端点、7 个路由、4 个 AI 功能会怎么变，以及每项「怎么验证没坏」，供授权决策使用。
**前置结论**：**无法保证「所有样子和功能完全不变」**。若「完全不变」是硬约束，应改走方案 B（独立服务器，零业务改动）。

---

## 0. 一页速览

| 问题 | 结论 |
| --- | --- |
| 当前形态 | 路径 A 运行时沙箱：Next.js SSR + FastAPI + SQLite + 常驻进程 + `sharecode` 门；链接现已 404「链接已失效」 |
| 目标形态 | 静态产物 + WorkBuddy 云应用（Database / Auth / LLM），无常驻进程、平台持久托管 |
| 能保住 | 页面 JSX / Tailwind 样式 / 组件 / 图表 / 交互流程；`lib/api.ts` 的 24 个方法签名与返回类型；`ClubFlowProject` 字段结构 |
| 必然变 | 静态导出与路由行为、24 端点实现、4 个 AI 功能的模型与调用方式、密钥托管、可能的登录界面、数据迁移 |
| 技术支点 | 只替换 `lib/api.ts` 的 `request()` 内部实现（改为 `cloud.database.rpc()` / `cloud.llm`），保持 `api` 对象 24 个方法签名不变 → 7 个页面与 `project-store.tsx` 可零改动 |
| 最大风险 | 3287 行 Python 业务逻辑（含中文 Markdown 章节解析、fingerprint 校验链）需要重写；模型从 `deepseek-flash` 换成平台目录模型，生成结果会变 |

**变化等级**：🟢 无变化｜🟡 内部实现替换（UI 不变，需验证）｜🔴 行为或外观必变（需明确接受）

---

## 1. 现状基线（只读核查所得）

### 1.1 前端

| 项 | 事实 | 证据 |
| --- | --- | --- |
| 框架 | Next.js 16 App Router / React 19 / TS strict / Tailwind 4 | `package.json`、`AGENTS.md` |
| 构建模式 | 标准 SSR，`next.config.ts` **无** `output: 'export'` | `next.config.ts:3-5` |
| 根路由 | `app/page.tsx` 服务端 `redirect("/workspace")` | `app/page.tsx:1-5` |
| 字体 | `next/font/google` 引入 Geist / Geist_Mono | `app/layout.tsx:4` |
| 布局 | `app/(admin)/layout.tsx` 为服务端组件（Sidebar/Header/Footer）；`workspace/layout.tsx` 为 `"use client"` + `ProjectProvider` + `ContextBar` | 对应文件 |
| 路由 | `config/navigation.ts` 定义 7 个 `/workspace/*` href | `config/navigation.ts:15-34` |
| 跳转方式 | `next/link` 的 `<Link href>` + `useRouter().push()` | 各页面 |
| API 层 | `lib/api.ts` 24 个方法，统一 `fetch(API_BASE + path)`；`API_BASE = process.env.NEXT_PUBLIC_CLUBFLOW_API_URL ?? "http://127.0.0.1:8000"` | `lib/api.ts:1,79-103,105-253` |
| 数据源 | `components/workspace/project-store.tsx` 调 `api.health()` / `listProjects()` / `getProject()`，7 个页面共享 | `project-store.tsx:58,71,108` |

7 个 workspace 页面全部为 `"use client"`，无动态路由段（`[id]` 之类），无 Server Actions。

### 1.2 后端

| 项 | 事实 | 证据 |
| --- | --- | --- |
| 框架 | FastAPI + uvicorn，24 个 REST 端点 | `backend/api.py:161-516` |
| 响应包装 | 24 个端点中 **21 个**返回 `_dump()`；它在 Pydantic 模型外附加 `freshness`（模块新鲜度），依赖 `module_states()` 计算链 | `api.py:57-77`、`services/project_state.py:30-80` |
| 存储 | SQLite 单表 `projects(id, name, updated_at, payload TEXT)`，整个 `EventProject` 以 JSON 存 `payload`；`expected_updated_at` 实现乐观锁（冲突返回 409） | `storage/repository.py:22-60` |
| 数据库内容 | 4 张表：`projects` 4 行、`knowledge_documents` 2 行、`knowledge_chunks` 37 行、`knowledge_terms` **2000 行** | 只读查询 |
| 知识库参与生成？ | **否**。当前代码仅在 `models.py` 定义 `knowledge_used_ids` 字段、`presentation.py` 有展示文案，无检索调用 | 全仓检索 |
| 业务体量 | 35 个 Python 模块 / **3287 行**；`models.py` 485 行、`presentation.py` 280 行 | 只读统计 |
| 解析逻辑 | `tools/schedule_from_plan.py`(127)、`flow_from_plan.py`、`expense_from_plan.py` 从策划案「四、活动组织与筹办」「五、活动流程」「七、经费预算及物资」章节解析生成数据 | `services/schedule_service.py:21-34` 等 |
| 提示词资产 | `backend/prompts/`：`smart_planning.md` 7.6 KB、`publicity.md` 11 KB、`review.md` 1.5 KB | 目录清单 |
| AI 客户端 | OpenAI SDK；`response_format={"type":"json_object"}`、`extra_body={"thinking":...}`、`max_tokens`、`max_retries` 指数退避、`TokenUsage` 记录 | `services/deepseek_client.py:34-127` |
| 密钥 | `DEEPSEEK_API_KEY` 等仅存 `backend/.env`，4 个生成端点启动时检查 | `config.py:41-43`、`api.py:232/251/272/504` |

**对方案 A 有利的一点**：数据模型是「一行一个 JSON blob」，迁到 PostgreSQL 时可保留 `payload jsonb` 单表形态，**不必拆成 6 张表**，也不必做「此刻有光」那种 69 条 SQL 迁移。真正要重写的是逻辑，不是表结构。

---

## 2. 目标形态的平台硬约束（均有出处，非推测）

| # | 约束 | 出处 |
| --- | --- | --- |
| C1 | 前端禁止持有长期密钥；只能使用 `publicConfig`（`endpoint` / `publishableKey` / `oauthRelayBaseUrl`），底层密钥留在服务端 | `cloud-service/SKILL.md`「Secrets never land in code」 |
| C2 | LLM 免密钥；模型 id 只能来自 `cloud.llm.models.list()` 或 `inspect.llm.models.available`，**不得硬编码** `deepseek-flash` | `references/llm/code-generation.md:16-18,73-96` |
| C3 | LLM **只支持流式** `stream:true`；非流式被 SDK 以 `request_stream_required` 拒绝；`response_format` / `stream_options` 在流式下转发；每次请求必须有应用自带 `system` message | `references/llm/code-generation.md:126-159,249-287` |
| C4 | 数据库为 PostgREST / supabase-js 风格：`from().select()`、`rpc()`、`{data,error}`；App 代码不跑 DDL，表/RLS/函数由 `exec_sql mode:"migrate"` 建；`SECURITY DEFINER` 函数可绕过 RLS 供 RPC 使用 | `references/database/code-generation.md:9-44`、`management.md:214-241` |
| C5 | 用户级数据必须 `owner_id TEXT DEFAULT auth.uid()` + RLS；默认拒绝一切未授权访问；查询前必须 `cloud.auth.getSession()`；**禁止匿名登录、mock 会话、localStorage 假用户** | `database/code-generation.md:26-35`、`database/management.md:112-132`、`auth/code-generation.md:54-58` |
| C6 | Web OAuth 回调只认**已发布的 HTTPS release 域名**，localhost / 预览 URL 不行 | `auth/code-generation.md:63-68` |
| C7 | 静态托管**无 SPA fallback**，深层路由刷新/登出必 404；预览容器不反代 `/.cloud/**`，必须发布后才能验；根路径必须带 `sharecode` | `此刻有光/docs/WORKBUDDY_MIGRATION_AND_AI_GUIDE.md`、`M5_2B_SQL_MIGRATION_RESULT.md` |
| C8 | 发布必须复用同一 `applicationId` 以保住 reserved domain，否则云登录 Origin 精确匹配失败 | `cloud-service/SKILL.md`「Publishing After Activation」、`sites/SKILL.md` |
| C9 | 激活云服务由可信 UI 弹计费确认；一个应用对应一个云环境 | `cloud-service/SKILL.md`「Activation Confirmation Is UI-Driven」 |

---

## 3. 逐端点差异清单（24 个）

改造统一路径：保持 `lib/api.ts` 的 `api` 对象 24 个方法签名、参数、返回类型**不变**，只把 `request()` 内部从 `fetch()` 换成 `cloud.database.rpc(...)` 或 `cloud.llm`。这样 7 个页面与 `project-store.tsx` 无需改动。

### 3.1 元信息（2 个）🟡

| 端点 | 现状行为 | 改造后 | 验证方法 |
| --- | --- | --- | --- |
| `GET /api/health` | 返回 `ok/product/api_configured/model/db` | 前端常量或云环境探测；`api_configured` 语义变为「LLM 已开启」 | 首页右上角「DeepSeek 已配置」类状态显示一致；`model` 字段不可再断言等于 `deepseek-flash` |
| `GET /api/meta` | 返回品牌名 + 7 个页面导航 | 静态常量或云数据库配置表 | 侧边栏 7 个菜单项、分组、顺序、图标逐项比对 `config/navigation.ts` |

### 3.2 项目 CRUD（4 个）🟡

| 端点 | 现状行为 | 改造后 | 验证方法 |
| --- | --- | --- | --- |
| `GET /api/projects` | 按 `updated_at DESC` 列 id/name | `from('projects').select('id,name').order(...)` | 活动列表 4 条、顺序一致 |
| `GET /api/projects/{id}` | `_dump()`：反序列化 JSON + 计算 `freshness` | 读 `payload jsonb` + **在前端或 RPC 内重算 `freshness`** | 对同一活动比对 `_dump()` 输出的每个字段，尤其 `freshness` 的 4 个键（planning/publicity/execution/review）取值 |
| `POST /api/projects` | Pydantic 校验（`ProjectCreate` 14 字段、长度/范围约束）、UUID 生成 | 前端校验或 RPC 内校验；`owner_id` 由数据库填 | 逐一构造非法输入（空名称、负人数、超长描述、非法日期），确认错误提示文案与状态码语义一致 |
| `PUT /api/projects/{id}` | `model_copy(update=...)` + **乐观锁**（`expected_updated_at`，冲突 409） | 需用 RPC 保留 `updated_at` 比对；PostgREST 默认无条件覆盖 | 双标签页并发编辑同一活动，确认仍返回「活动已在其他操作中更新，请重新加载后重试；本次未覆盖数据。」 |

> ⚠️ `freshness` 不是存储字段，是 `services/project_state.py` 用 `fingerprint()`、`validate_budget()`、`validate_publicity()`、`rendered_copy()`、`validate_saved_execution()` 等一整条 Python 链实时算出来的。这是**最容易被忽略、也最容易「看起来没坏但状态全错」**的一项。

### 3.3 AI 生成（4 个）🔴

| 端点 | 现状 | 改造后必然变化 | 验证方法 |
| --- | --- | --- | --- |
| `POST .../plan/generate` | `smart_planning.md` 系统提示 + 16 行结构化 user message → DeepSeek 输出 Markdown，8 个固定章节（一~八），`strip_markdown_fences` 清洗后存 `plan_markdown` | 模型换平台目录模型；改流式收集；`thinking` 参数消失；`max_retries` 与失败重发 prompt 需自行实现；提示词文件需随静态产物发布 | 同一活动、同一输入，比对是否存在 8 个章节标题、Markdown 结构、字数区间、生成耗时；连续 5 次生成检查章节完整率 |
| `POST .../plan/revise` | 按 `section` + 自然语言 `instruction` 改写某一章节 | 同上；且改写定位逻辑依赖章节标题解析 | 对「四、活动组织与筹办」下发同一条修订指令，比对只改目标章节、其余 7 章不变 |
| `POST .../publicity/generate` | 4 个 channel（`group_notice`/`poster_prompt`/`article`/`summary_article`），`publicity.md` 11 KB 提示词 | 同上；4 个 channel 各自 prompt 需逐一迁移 | 4 个渠道各生成一次，比对字段落位（`announcement`/`recruitment`/`social_copy`/`poster_prompt`/`summary_article`）与文案风格 |
| `POST .../review/run` | `review.md` + 结构化 JSON 输出 → `retrospective.analysis` / `report_markdown` | `response_format: json_object` 在 `stream:true` 下仍可用，但需前端自行 `JSON.parse` 与 schema 校验重试 | 比对 `analysis` 各键、`report_markdown` 是否生成；构造一次非法 JSON 响应，确认重试与错误提示 |

**共性变化**：`deepseek_client.py` 的 `generate()`（Pydantic schema 校验 + 非法 JSON 自动带错误字段重发）、`generate_text()`（finish_reason 检查、超时/401/429 分支、TokenUsage）全部要重写。C3 决定不能再用非流式调用。

### 3.4 编排 / 解析（3 个）🔴

| 端点 | 现状业务逻辑 | 改造后 | 验证方法 |
| --- | --- | --- | --- |
| `POST .../schedule/deploy` | 解析策划案「四、活动组织与筹办」生成日程；**保留 manual 项**、追加 `workflow_logs`、裁剪至 200 条、乐观锁保存 | 中文 Markdown 章节解析需移植为 TS 或 PL/pgSQL RPC | 同一份含「四、」章节的策划案，比对生成日程条数、标题/日期/时间、manual 项是否保留 |
| `POST .../flow/deploy` | 解析「五、活动流程」生成流程步骤 | 同上 | 比对步骤条数、时间/标题/内容 |
| `POST .../expenses/import` | 解析「七、经费预算及物资」生成经费行 | 同上 | 比对经费行 `name_qty`/`amount`/`status` |

这三个是**纯业务算法**，不是 CRUD，属于上次「面目全非」的高发区。放在 `SECURITY DEFINER` RPC 里可让前端调用形态保持不变，但算法本身必须重写并逐条比对输出。

### 3.5 子项 CRUD（10 个）🟡

| 组 | 端点 | 改造后 | 验证方法 |
| --- | --- | --- | --- |
| 日程 | `POST/PUT/DELETE .../schedule/events[/{event_id}]` | 对 `payload jsonb` 内数组做增删改；必须用 RPC 保证原子性与 `source` 保留规则（`manual` / `plan`） | 增删改各一次；确认 `source` 不被误改、UUID 格式一致、删除不存在项时错误文案一致 |
| 流程 | `POST/PUT/DELETE .../flow/steps[/{step_id}]` | 同上 | 同上 |
| 经费 | `POST/PUT/DELETE .../expenses[/{item_id}]` | 同上 | 同上；`status` 枚举（已整理/待确认/有出入）保持一致 |
| 宣传 | `PUT .../publicity/copy` | 按 channel 写入手工编辑文案 | 4 个 channel 各保存一次并刷新比对 |

> 直接对 `jsonb` 数组做前端读-改-写会引入并发覆盖风险；现状有乐观锁保护，改造后需以 RPC 事务替代，否则「看起来功能正常、多人/多标签同时编辑会丢数据」。

### 3.6 反馈与杂项（1 个）🟡

| 端点 | 现状 | 改造后 | 验证方法 |
| --- | --- | --- | --- |
| `PUT .../feedback` | `Feedback` 9 字段校验，`actual_spend` 空串归一化，`is_test_data` 默认 true | 前端/RPC 校验 | 提交含空值、评分越界（<1 或 >5）、负数参与人数，比对错误提示与落库结果 |

---

## 4. 逐路由差异清单（7 个）

| 路由 | 调用的 API 方法 | 站内点击 | 刷新 / 新标签 / 直接分享 URL | 等级 |
| --- | --- | --- | --- | --- |
| `/workspace` | `health`、`listProjects`、`getProject`（经 store） | 正常 | 根路径需带 `sharecode`；否则 403 | 🟡 |
| `/workspace/new` | `createProject`、`updateProject`、`router.push` | 正常 | **404**（无 SPA fallback） | 🔴 |
| `/workspace/overview` | `updateProject` | 正常 | **404** | 🔴 |
| `/workspace/plan` | `generatePlan`、`revisePlan` | 正常 | **404** | 🔴 |
| `/workspace/execution` | `deploySchedule`、`deployFlow`、6 个子项方法 | 正常 | **404** | 🔴 |
| `/workspace/publicity` | `generatePublicity`、`savePublicityCopy` | 正常 | **404** | 🔴 |
| `/workspace/review` | `generatePublicity`、`savePublicityCopy`、`importExpenses`、3 个经费方法、`saveFeedback`、`runReview` | 正常 | **404** | 🔴 |

**根因**：C7。`<Link>` 与 `router.push()` 走 History API，不请求服务器，所以站内导航不受影响；但浏览器刷新、新标签打开、把子页链接发给别人、浏览器前进后退到子页，都会向静态托管请求一个不存在的文件 → 404。

**可选缓解**（都会改变 URL 或行为，需明确接受）：
1. 照「此刻有光」做法：捕获 `sharecode`，所有深层路由一律回跳到根 + 带参，由前端再路由 → 刷新后回到首页而非原子页；
2. 改用 hash 路由（`#/workspace/plan`）→ URL 形态全部改变；
3. 为每个子页预生成静态 HTML 入口 → 需 7 份入口 + 资源相对路径（`--base` 类处理），构建复杂度上升，且仍要解决 `sharecode` 透传。

**另有 2 项构建期变化**：
- `app/page.tsx` 的服务端 `redirect("/workspace")` 在 `output: 'export'` 下不可用，需改客户端跳转；
- `app/layout.tsx` 的 `next/font/google` 需处理（沙箱构建期曾因访问不了 `fonts.googleapis.com` 导致 `next build` 失败，上次部署已做过一次性降级）。

---

## 5. 数据迁移清单

| 表 | 行数 | 是否参与当前业务 | 迁移建议 |
| --- | --- | --- | --- |
| `projects` | 4 | 是 | 迁为 `projects(id text, name text, updated_at timestamptz, payload jsonb, owner_id text default auth.uid())`；保留 4 条 id/name 与 `plan_markdown` 全文 |
| `knowledge_documents` | 2 | 否 | 可暂不迁；若保留需 public-read 策略 |
| `knowledge_chunks` | 37 | 否 | 同上 |
| `knowledge_terms` | 2000 | 否 | 同上；若迁移需计数校验 |

**身份与隔离**（C5）：现状是「无登录、全员共享 4 条活动」。改造后要么：
- 引入登录（可见变化：多一道登录界面、每个用户看到自己的活动，4 条种子数据归属需定义）；要么
- 将 `projects` 设为 public-read + 仅通过 `SECURITY DEFINER` RPC 写入（可保持无登录，但绕过 RLS 属高权限设计，需明确接受安全模型变化）。

**验证方法**：迁移后导出 `projects` 4 行，逐字节比对 `payload` 中的 `plan_markdown`、`publicity`、`schedule_events`、`flow_steps`、`expense_items`、`feedback` 等关键字段。

---

## 6. 可保住 / 必然变 汇总

| 类别 | 明细 | 等级 |
| --- | --- | --- |
| 页面 JSX、Tailwind 样式、组件、图表、图标、交互流程 | 7 个页面 + `project-store.tsx` 零改动 | 🟢 |
| `lib/api.ts` 24 个方法签名 / 参数 / 返回类型 | 保持；只换 `request()` | 🟢 |
| `ClubFlowProject` 字段结构 | 保持 | 🟢 |
| 24 个端点的**内部实现** | 全部重写为 `cloud.database.rpc()` / `cloud.llm` | 🟡 |
| `_dump()` 的 `freshness` 计算链 | 需重算，最易隐性出错 | 🟡 |
| 静态导出、`redirect`、`next/font`、构建产物路径 | 构建方式变化 | 🔴 |
| 7 个子页的刷新 / 直达 / 分享行为 | 无 SPA fallback → 404 或回根 | 🔴 |
| 4 个 AI 功能的模型、流式调用、重试、schema 校验 | 模型不再是 `deepseek-flash`，结果会变 | 🔴 |
| DeepSeek Key 托管方式 | 服务端密钥消失，改平台免密钥 LLM（C1） | 🔴 |
| 登录 / 数据隔离 | 大概率新增登录或改安全模型（C5） | 🔴 |
| 链接形态 | 仍是 `*.app.workbuddy.host/?sharecode=...`，但由平台持久托管，不再随电脑休眠失效 | 🟢（目标达成） |

---

## 7. 验收清单（改造后逐项打勾）

- [ ] **契约**：`lib/api.ts` 的 24 个方法签名与返回类型 diff 为空
- [ ] **视觉**：7 个页面在 1440×900 下截图，与现状逐页比对（侧边栏、面包屑、卡片、图表、按钮、空状态）
- [ ] **数据**：4 条活动 id/name 一致；`payload` 关键字段逐字节一致；知识表行数按第 5 节决议一致
- [ ] **状态**：对同一活动调用 `getProject`，`freshness` 的 planning/publicity/execution/review 四键取值与现状一致
- [ ] **CRUD**：24 个端点逐条跑通；非法输入错误文案一致；并发编辑乐观锁提示一致
- [ ] **编排**：3 个 deploy 端点对同一份策划案输出与现状一致（条数、字段、manual 保留）
- [ ] **AI**：4 个生成端点各跑 5 次，检查 8 章节完整率、4 个 channel 落位、JSON schema 合规率、平均耗时
- [ ] **路由**：7 个 URL 分别做「站内点击 / 刷新 / 新标签 / 直接粘贴 / 前进后退」5 种操作
- [ ] **稳定性（核心目标）**：电脑休眠 24h 后、关闭 WorkBuddy 客户端后，链接仍 200 可打开
- [ ] **冷启动**：首次访问不再出现 502，而是正常的静态页加载
- [ ] **云能力**：`/.cloud/**` 仅在**发布后**验证（预览容器不反代，C7）
- [ ] **配额**：记录激活后的计费状态与 LLM 积分消耗（匿名访问会消耗账号积分）

---

## 8. 风险与成本

1. **工作量**：3287 行 Python 业务逻辑（尤其 `models.py` 485 行 Pydantic 校验、`tools/*` 中文章节解析、`project_state.py` 指纹链）需移植到 TS 或 PL/pgSQL，是本次改造的主体成本，风险高于数据建模。
2. **结果不确定性**：模型变更后，8 章节结构、文案风格、JSON 合规率均可能波动，prompt 需按新模型重调；无法承诺「生成结果一致」。
3. **激活计费**：需通过可信 UI 确认开通云服务；LLM 调用消耗账号积分（C9 / SKILL.md 的 anonymous 提示）。
4. **验证盲区**：`/.cloud/**` 在预览态不可用，必须发布后才能验；发布又需复用同一 `applicationId`（C8），因此改造中期无法在本地完整自测。
5. **不可回退项**：一旦把 `/api/*` 契约从 REST 换成 RPC，后续想回到方案 B（原样跑 FastAPI）需要把适配层改回去。

---

## 9. 决策建议

- **若「所有样子和功能完全不变」是硬约束** → 选方案 B（独立服务器）。同一份代码、同一个 SQLite、同一个 Key、同一套 Next.js SSR，24 端点与 7 路由零改动，仅换运行位置即可获得长期稳定链接。
- **若接受第 6 节 🔴 项** → 建议分阶段，降低风险：
  1. **阶段 0（只读探针）**：新建一次性探测应用，线上验证 4 道门（静态深层路由、云数据库 RPC、Cloud LLM 模型目录与流式、`/.cloud/**` 反代），不改 ClubFlow 任何代码；
  2. **阶段 1**：激活云服务并建 `projects(jsonb)` + RLS + RPC 骨架，迁移 4 条数据；
  3. **阶段 2**：替换 `lib/api.ts` 的 `request()`，先跑通元信息 + 项目 CRUD + 子项 CRUD（20 个非 AI 端点）；
  4. **阶段 3**：迁移 3 个解析 deploy 与 `freshness` 计算链；
  5. **阶段 4**：迁移 4 个 AI 功能与 3 份提示词，按新模型调 prompt；
  6. **阶段 5**：静态导出 + 路由 fallback + 发布，按第 7 节逐项验收。
- 每阶段结束都跑一遍第 7 节对应项，未通过不进入下一阶段。

---

## 附录 · 证据索引

| 结论 | 文件 / 位置 |
| --- | --- |
| 24 端点与 `_dump()` | `backend/api.py:57-77,161-516` |
| 24 个 API 方法 | `lib/api.ts:105-253` |
| SQLite 表结构与乐观锁 | `backend/storage/repository.py:22-60` |
| `freshness` 计算链 | `backend/services/project_state.py:30-80` |
| 章节解析 | `backend/services/schedule_service.py:21-34`、`backend/tools/*_from_plan.py` |
| DeepSeek 客户端参数 | `backend/services/deepseek_client.py:34-127` |
| 8 个策划章节标题 | `backend/agents/plan_document.py:44-53` |
| 提示词资产 | `backend/prompts/*.md` |
| 静态托管无 SPA fallback / sharecode | `../高校好事计划/此刻有光/docs/WORKBUDDY_MIGRATION_AND_AI_GUIDE.md`、`M5_2B_SQL_MIGRATION_RESULT.md` |
| 云服务硬约束 | `cloud-service/SKILL.md` 及 `references/{llm,database,auth}/*.md`（本会话已加载） |
| 路径 A 临时性 | `DEPLOY-WORKBUDDY.md:1-3,93-98` |
