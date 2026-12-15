#!/bin/sh
# Record a human-paced demo of one checkout (a story's worktree, or the main checkout).
# Starts that checkout's app as its own Compose project with a throwaway database and only fake
# data, runs the scenario, then removes the containers and their database.
# Usage: run.sh <checkout dir> <scenario.mjs> <output dir> <name>
set -e
CHECKOUT=$(cd "$1" && pwd)
SCENARIO=$(cd "$(dirname "$2")" && pwd)/$(basename "$2")
OUT=$3
NAME=$4
SKILL=$(cd "$(dirname "$0")" && pwd)
PROJECT="demo-$NAME"

if docker ps --format '{{.Ports}}' | grep -q -E ':(5173|8000|5432)->'; then
  echo "Ports 5173/8000/5432 are in use: stop the other app first (never ./prod while recording)." >&2
  exit 1
fi

[ -d "$SKILL/node_modules/@playwright/test" ] || (cd "$SKILL" && npm install --silent --no-audit --no-fund)
(cd "$SKILL" && npx playwright install chromium >/dev/null)

cd "$CHECKOUT"
python3 backend/scripts/make_fake_data.py >/dev/null
export DB_PASSWORD=demo-only-throwaway APP_ENV=dev
trap 'cd "$CHECKOUT" && docker compose -p "$PROJECT" down -v --remove-orphans >/dev/null 2>&1' EXIT
docker compose -p "$PROJECT" up -d --build --quiet-pull >/dev/null 2>&1

node "$SKILL/demo.mjs" "$SCENARIO" "$CHECKOUT/dev-data" "$OUT" "$NAME"
