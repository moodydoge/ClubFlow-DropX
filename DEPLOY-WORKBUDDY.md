# WorkBuddy 路径 A：Cloud Studio 临时预览

适合快速拿到可分享链接。链接通常有时效，**不适合作为正式长期提交地址**。

## 本次预览（2026-12-05，已核对）

打开这个完整链接（必须带 `sharecode`，浏览器会建立会话）：

https://clubflow-preview.app.workbuddy.host/?sharecode=ZDBZFE76B6

核对结果：`/api/health` 返回 `api_configured: true`；工作台能列出已有活动，并显示「DeepSeek 已配置」。沙箱里有一条自测活动「部署自测临时活动」，可在界面里删掉。

直接访问不带 `sharecode` 的 `/api/*` 会 403，这是分享鉴权，不是服务挂了。首次打开若短暂显示「API 未配置」，等页面数据加载完再看一次。

## 你在本机要做的

1. 用 WorkBuddy 打开本仓库根目录 `G_ClubFlow_DropX` 作为工作区。
2. 切到 **代码开发**。
3. 把下面「一键提示词」整段粘贴发送（把 `YOUR_DEEPSEEK_API_KEY` 换成真实 Key，或改为让 Agent 交互式询问）。
4. 等 Agent 返回 **前端公网 URL**；用浏览器打开并按验收清单自测。

## 一键提示词（复制到 WorkBuddy）

```text
请用 Cloud Studio 沙箱部署本仓库 ClubFlow（路径 A 临时预览），不要改业务逻辑。

## 项目结构
- 前端：仓库根目录，Next.js 16 + yarn，默认端口 3000
- 后端：backend/，FastAPI（api.py）+ uvicorn，默认端口 8000
- 前端通过 NEXT_PUBLIC_CLUBFLOW_API_URL 调用后端（见 lib/api.ts）

## 环境要求
- Node.js >= 20
- Python 3.11+（没有就用可用的 3.x）
- 包管理：前端用 yarn；若无 yarn 先 npm i -g yarn，或退回 npm（但优先 yarn）

## 后端步骤
1. cd backend
2. python -m venv .venv && 激活 venv
3. pip install -r requirements-api.txt
4. 写入 backend/.env（不要打印密钥到日志）：
   DEEPSEEK_API_KEY=YOUR_DEEPSEEK_API_KEY
   DEEPSEEK_BASE_URL=https://api.deepseek.com
   DEEPSEEK_MODEL=deepseek-flash
   CLUBFLOW_DB_PATH=data/clubflow.sqlite3
   CLUBFLOW_CORS_ORIGINS=*
5. 启动（后台常驻，绑定全网卡）：
   uvicorn api:app --host 0.0.0.0 --port 8000
6. 用 curl 打 http://127.0.0.1:8000/api/health 确认 API 起来

## 前端步骤
1. 回到仓库根目录
2. yarn install
3. 设置环境变量后构建并启动（把 API 指到沙箱内后端的可被浏览器访问的地址）：
   - 若前后端同沙箱且前端浏览器可直连后端公网端口：
     NEXT_PUBLIC_CLUBFLOW_API_URL=https://<后端公网主机>:8000
   - 若只能暴露一个入口，请用反向代理把 /api 转到 8000，并把
     NEXT_PUBLIC_CLUBFLOW_API_URL 设为该公网同源前缀（与代理一致）
4. yarn build
5. yarn start -H 0.0.0.0 -p 3000
   （若 yarn start 不接受 -H，改用：npx next start -H 0.0.0.0 -p 3000）

## 交付
完成后请明确返回：
1. 前端公网预览 URL
2. 后端健康检查 URL（`/api/health`）
3. 实际使用的 NEXT_PUBLIC_CLUBFLOW_API_URL
4. 启动失败时的关键日志摘要与修复动作
5. 提醒：这是临时沙箱链接，有时效

## 验收（你部署后自测）
- 打开前端首页/工作台能加载活动列表
- 新建或打开一个活动不报 CORS / Network Error
- （有 Key 时）智能策划能发起一次生成请求
```

## 验收清单

- [ ] 前端公网链接可打开
- [ ] 工作台能拉到活动数据（不是一直 loading / Network Error）
- [ ] 浏览器控制台无 CORS 报错
- [ ] （可选）策划/宣传 Agent 能跑通（依赖 `DEEPSEEK_API_KEY`）

## 常见问题

| 现象 | 处理 |
| --- | --- |
| 页面开了但接口全挂 | 检查 `NEXT_PUBLIC_CLUBFLOW_API_URL`；该变量在 **build 时** 打进前端，改完需重新 `yarn build` |
| CORS 报错 | 后端 `.env` 设 `CLUBFLOW_CORS_ORIGINS=*` 后重启 uvicorn |
| Agent 生成失败 | 检查 `DEEPSEEK_API_KEY` 是否写入 `backend/.env` |
| 端口冲突 | 换端口并同步改 API URL / 代理配置 |

## 下一步（路径 B/C）

临时预览够用后，若需要长期链接：

- 路径 B：WorkBuddy 对话 `/cloudbase`，部署到 CloudBase 独立子域名
- 路径 C：Tencent Lighthouse 原样跑 Next + FastAPI
