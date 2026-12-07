#!/usr/bin/env bash
# Sandbox install + build for the ClubFlow path-A preview. Deployment glue only.
# Intermediate output is kept in a log file so stdout stays compact: on failure
# the deploy diagnostic shows the failing step and the relevant error lines.
set -u
cd "$(dirname "$0")/.." || { echo "INSTALL FAILED: cannot cd to project root"; exit 1; }
LOG=/tmp/clubflow-install.log
: > "$LOG"

echo "[install] env node=$(node -v 2>&1) npm=$(npm -v 2>&1) python3=$(python3 -V 2>&1) PORT=${PORT:-unset}"

fail() {
  echo "INSTALL FAILED: $1"
  grep -iE "error|failed|fatal|traceback|no module|not found|command not found|npm ERR|exit code|EACCES|ENOENT" "$LOG" | tail -12
  echo "---- log tail ----"
  tail -12 "$LOG"
  exit 1
}

# The browser talks to the same origin; /api is reverse-proxied by the gateway.
export NEXT_PUBLIC_CLUBFLOW_API_URL=

# Explicit --ignore-scripts: the sandbox blocks unrs-resolver's postinstall,
# and Next.js ships prebuilt SWC binaries as optional deps (no script needed).
npm install --no-audit --no-fund --ignore-scripts >> "$LOG" 2>&1 || fail "npm install"

# The sandbox has no access to fonts.googleapis.com. Keep the local source
# untouched and apply a build-time-only font fallback INSIDE the sandbox:
# next/font/google is swapped for a system font stack. Visual-only, no logic.
python3 - <<'PY' >> "$LOG" 2>&1
import re
from pathlib import Path

p = Path("app/layout.tsx")
s = p.read_text(encoding="utf-8")
s = s.replace('import { Geist, Geist_Mono } from "next/font/google";\n', "")
s = re.sub(r"const geistSans = Geist\(\{.*?\}\);",
           'const geistSans = { variable: "--font-geist-sans" };', s, flags=re.S)
s = re.sub(r"const geistMono = Geist_Mono\(\{.*?\}\);",
           'const geistMono = { variable: "--font-geist-mono" };', s, flags=re.S)
assert "next/font/google" not in s, "font import still present"
assert "Geist(" not in s and "Geist_Mono(" not in s, "font calls still present"
p.write_text(s, encoding="utf-8")

g = Path("app/globals.css")
c = g.read_text(encoding="utf-8")
c = c.replace("--font-sans: var(--font-geist-sans);",
              '--font-sans: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;')
c = c.replace("--font-mono: var(--font-geist-mono);",
              "--font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;")
g.write_text(c, encoding="utf-8")
print("[install] build-time font fallback applied (sandbox only)")
PY
[ $? -eq 0 ] || fail "font fallback"

# Next 16 no longer runs ESLint during build, so no lint bypass is needed.
npx next build >> "$LOG" 2>&1 || fail "next build"

# Prefer an isolated venv; fall back to system pip when ensurepip is missing.
if python3 -m venv backend/.venv-sandbox >> "$LOG" 2>&1 && [ -x backend/.venv-sandbox/bin/python ]; then
  PIP="backend/.venv-sandbox/bin/python -m pip"
else
  echo "[install] venv unavailable -> system pip" >> "$LOG"
  PIP="python3 -m pip"
fi
$PIP install -q --disable-pip-version-check -r backend/requirements-api.txt >> "$LOG" 2>&1 \
  || $PIP install -q --disable-pip-version-check --break-system-packages -r backend/requirements-api.txt >> "$LOG" 2>&1 \
  || fail "pip install -r backend/requirements-api.txt"

echo "INSTALL OK (node deps + next build + python deps)"
