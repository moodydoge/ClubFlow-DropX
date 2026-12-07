# EventFlow（群策智行）· ClubFlow DropX

高校校园活动智能运营平台：**建活动 → 写策划 → 排执行 → 做宣传 → 做复盘**。

前端为 Next.js 16 + React 19 + Tailwind CSS v4（UI 壳层基于 [DropX Admin](https://datadropx.net)，按许可保留 DataDropX 署名）；后端为 FastAPI + SQLite；文档智能体直连 DeepSeek（默认 `deepseek-flash`）。

## 在线演示（评委可直接打开）

- 工作台：http://81.71.45.192/
- 健康检查：http://81.71.45.192/api/health

部署于腾讯云轻量应用服务器（Lighthouse），`systemd` 常驻 + 定时健康巡检，无需 `sharecode`，不依赖本机开机。

## 仓库结构

| 路径 | 说明 |
| --- | --- |
| `app/(admin)/workspace/` | 工作台页面（概览 / 策划 / 执行 / 宣传 / 复盘） |
| `backend/` | FastAPI、Agent、策划案解析、SQLite |
| `backend/prompts/` | 策划 / 宣传 / 复盘提示词 |
| `components/` | UI 与工作台组件 |
| `deploy/` | Lighthouse 安装、启动网关、健康巡检脚本 |
| `lib/api.ts` | 前端 API 客户端（24 个接口） |

## 本地运行

### 1. 后端（8000）

```bash
cd backend
python -m venv .venv
# Windows: .\.venv\Scripts\activate
# Linux/macOS: source .venv/bin/activate
pip install -r requirements-api.txt
cp .env.example .env   # 编辑填入 DEEPSEEK_API_KEY（可选；无 Key 时 CRUD 仍可用）
uvicorn api:app --host 127.0.0.1 --port 8000
```

### 2. 前端（3000）

```bash
# 需 Node.js >= 20
yarn install   # 或 npm install
yarn dev       # 或 npm run dev
```

打开 http://127.0.0.1:3000 → 自动进入 `/workspace`。

### 环境变量

- 前端：`NEXT_PUBLIC_CLUBFLOW_API_URL`（默认 `http://127.0.0.1:8000`；同源网关部署时可留空）
- 后端：见 `backend/.env.example`（`DEEPSEEK_*`、`CLUBFLOW_DB_PATH`、`CLUBFLOW_CORS_ORIGINS`）

**请勿将含真实密钥的 `.env` 提交到仓库。**

## 生产部署（Lighthouse）

```bash
bash deploy/install.sh
sudo PORT=80 bash deploy/start.sh
# 或使用 systemd 单元 clubflow（见参赛部署记录）
```

- `deploy/gateway.mjs`：单端口反代，`/api/*` → FastAPI，其余 → Next.js  
- `deploy/healthcheck.sh`：定时探测 `/api/health`，失败则重启服务  

## 许可证

DropX Admin 壳层遵循 DropX Admin License：保留页脚 DataDropX 署名。业务逻辑与 Agent 提示词由本团队编写。
