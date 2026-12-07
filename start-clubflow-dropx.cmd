@echo off
set ROOT=%~dp0
start "ClubFlow API" cmd /k "cd /d "%ROOT%backend" && .venv\Scripts\python.exe -m uvicorn api:app --host 127.0.0.1 --port 8000 --reload"
start "ClubFlow DropX UI" cmd /k "cd /d "%ROOT%" && npm run dev -- --hostname 127.0.0.1 --port 3000"
echo API: http://127.0.0.1:8000
echo UI:  http://127.0.0.1:3000
