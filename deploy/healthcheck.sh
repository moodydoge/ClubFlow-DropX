#!/usr/bin/env bash
# ClubFlow uptime check for competition period.
# Curl the local gateway health endpoint; restart systemd unit on failure.
set -u

URL="${CLUBFLOW_HEALTH_URL:-http://127.0.0.1/api/health}"
LOG="${CLUBFLOW_HEALTH_LOG:-/var/log/clubflow-health.log}"
SERVICE="${CLUBFLOW_SERVICE:-clubflow}"
TIMEOUT="${CLUBFLOW_HEALTH_TIMEOUT:-8}"

ts() { date '+%Y-%m-%d %H:%M:%S %z'; }

mkdir -p "$(dirname "$LOG")" 2>/dev/null || true

body="$(curl -fsS --connect-timeout "$TIMEOUT" --max-time "$TIMEOUT" "$URL" 2>/dev/null || true)"
code="$(curl -o /dev/null -sS -w '%{http_code}' --connect-timeout "$TIMEOUT" --max-time "$TIMEOUT" "$URL" 2>/dev/null || echo 000)"

if [ "$code" = "200" ] && echo "$body" | grep -q '"ok":true'; then
  echo "$(ts) OK $URL ($code)" >>"$LOG"
  exit 0
fi

echo "$(ts) FAIL $URL (http=$code body=${body:-<empty>}) -> restart $SERVICE" >>"$LOG"
if command -v systemctl >/dev/null 2>&1; then
  systemctl restart "$SERVICE" >>"$LOG" 2>&1 || true
  sleep 5
  code2="$(curl -o /dev/null -sS -w '%{http_code}' --connect-timeout "$TIMEOUT" --max-time "$TIMEOUT" "$URL" 2>/dev/null || echo 000)"
  echo "$(ts) AFTER_RESTART http=$code2" >>"$LOG"
fi
exit 1
