#!/usr/bin/env bash
set -euo pipefail

export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"

echo "Starting MoneyVault Backend on http://0.0.0.0:8000 ..."
(
  cd "$ROOT_DIR/backend"
  PYTHONPATH=src .venv/bin/uvicorn main:app --host 0.0.0.0 --port 8000 --reload
) &
BACK_PID=$!

echo "Starting MoneyVault Frontend on http://localhost:5173 ..."
(
  cd "$ROOT_DIR/frontend"
  npm run dev
) &
FRONT_PID=$!

trap "kill $BACK_PID $FRONT_PID 2>/dev/null || true" EXIT INT TERM
wait
