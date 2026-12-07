#!/usr/bin/env bash
# Cloud-sandbox entrypoint for ClubFlow "path A" temporary preview.
# This file is deployment glue only: it starts the two EXISTING services and puts
# deploy/gateway.mjs in front of them on the single public $PORT. No business logic.
set -u
cd "$(dirname "$0")/.." || exit 1

# The sandbox injects PORT (single public port). Keep the two upstream services on
# their documented ports, unless PORT would collide with Next.js.
PORT="${PORT:-8080}"
API_PORT=8000
WEB_PORT=3000
if [ "$PORT" = "3000" ]; then WEB_PORT=3100; fi
export CLUBFLOW_API_PORT="$API_PORT"
export CLUBFLOW_WEB_PORT="$WEB_PORT"

echo "[clubflow] node=$(node -v 2>&1) python=$(python3 -V 2>&1) PORT=$PORT (api=$API_PORT web=$WEB_PORT)"

# Fallback only if dotfiles were stripped from the upload. The real key lives in
# backend/.env (git-ignored); never embed or log a key in this script.
if [ ! -f backend/.env ]; then
  mkdir -p backend
  cat > backend/.env <<'ENVEOF'
DEEPSEEK_BASE_URL=https://api.deepseek.com
DEEPSEEK_MODEL=deepseek-flash
CLUBFLOW_DB_PATH=data/clubflow.sqlite3
CLUBFLOW_CORS_ORIGINS=*
ENVEOF
  echo "[clubflow] WARNING: backend/.env missing; regenerated without API key (AI features disabled)"
fi

PY=python3
# Absolute path: the subshell below cd's into backend/ before exec'ing it.
if [ -x backend/.venv-sandbox/bin/python ]; then PY="$(pwd)/backend/.venv-sandbox/bin/python"; fi

# 1) FastAPI on 8000, background, bound to loopback (only the gateway is public).
(
  cd backend || exit 1
  exec "$PY" -m uvicorn api:app --host 127.0.0.1 --port "$API_PORT"
) > /tmp/clubflow-api.log 2>&1 &
echo "[clubflow] uvicorn started pid=$!"

# 2) Next.js production server on 3000, background.
NEXT_PUBLIC_CLUBFLOW_API_URL= npx next start -H 0.0.0.0 -p "$WEB_PORT" > /tmp/clubflow-web.log 2>&1 &
echo "[clubflow] next start pid=$!"

# 3) Open the public port immediately. Waiting here leaves the sandbox edge
# returning 502 (mobile Chrome: ERR_HTTP_RESPONSE_CODE_FAILURE) for the whole
# Next.js boot. The gateway answers page requests with a 200 auto-refresh
# until the upstreams are up. Readiness is logged in the background.
(
  wait_up() {
    local port="$1" route="$2" label="$3"
    for _ in $(seq 1 90); do
      if node -e "
        const http = require('http');
        const req = http.get({ host: '127.0.0.1', port: process.argv[1], path: process.argv[2], timeout: 1500 },
          (res) => { res.resume(); process.exit(res.statusCode < 500 ? 0 : 1); });
        req.on('error', () => process.exit(1));
        req.on('timeout', () => { req.destroy(); process.exit(1); });
      " "$port" "$route" > /dev/null 2>&1; then
        echo "[clubflow] $label ready"
        return 0
      fi
      sleep 1
    done
    echo "[clubflow] WARNING: $label did not become ready in 90s"
    echo "[clubflow] --- uvicorn log tail ---"; tail -15 /tmp/clubflow-api.log
    echo "[clubflow] --- next log tail ---"; tail -15 /tmp/clubflow-web.log
    return 1
  }
  wait_up "$API_PORT" /api/health uvicorn
  wait_up "$WEB_PORT" / next
) > /tmp/clubflow-ready.log 2>&1 &

# 4) Foreground gateway on the single public port (the sandbox watches this process).
echo "[clubflow] gateway listening on 0.0.0.0:$PORT"
exec node deploy/gateway.mjs
