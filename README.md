# EventFlow × DropX Admin

校园活动智能运营平台 **EventFlow** 的 Next.js 壳层，基于 [DropX Admin](https://themewagon.com/themes/dropx-admin/)（DataDropX / ThemeWagon）布局，对接 Python Agent / 校验逻辑。

> **正式参赛请提交同级目录 `G_ClubFlow`（Streamlit）**。本目录是外观原型 / 加分演示，不替代赛题约定的 Python + Streamlit 主交付。

页脚保留 **Designed & developed by DataDropX · Distributed by ThemeWagon** 署名（许可证要求）。

## 目录

| 路径 | 说明 |
| --- | --- |
| `G_ClubFlow/` | **正式提交**：Streamlit 工作台 |
| `G_ClubFlow_Streamlit_Saved/` | Streamlit 备份 |
| `G_ClubFlow_DropX/` | 本目录：EventFlow DropX 前端 + FastAPI 后端（原型） |

## 启动

### 1. Python API（8000）

```bat
cd backend
python -m venv .venv
.\.venv\Scripts\pip install -r requirements-api.txt
copy .env.example .env
REM 编辑 .env 填入 DEEPSEEK_API_KEY（可选；活动管理可不配）
.\.venv\Scripts\python -m uvicorn api:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Next.js（3000）

```bat
npm install
npm run dev
```

打开 http://127.0.0.1:3000 → 自动进入 `/workspace`。

侧栏 **DropX 预览** 分组仍保留原模板 `/dashboard` 等页面，便于和官方预览逐页对照。

## 路由

- `/workspace` 工作台首页
- `/workspace/new` 新建活动
- `/workspace/overview` 活动概览
- `/workspace/plan` 智能策划
- `/workspace/execution` 执行管理
- `/workspace/publicity` 宣传运营
- `/workspace/review` 活动复盘
- `/dashboard` … DropX 原预览页

## 环境

- Node ≥ 20
- `NEXT_PUBLIC_CLUBFLOW_API_URL` 默认 `http://127.0.0.1:8000`
- 后端 `DEEPSEEK_*` 与 Streamlit 版相同
