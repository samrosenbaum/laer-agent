#!/usr/bin/env bash
# One command: a local Vercel Board, seeded with the PG agent team, with the agents live.
# Opens the inspector at http://127.0.0.1:4100. Ctrl-C stops everything.
set -euo pipefail
cd "$(dirname "$0")"
export BOARD_URL=http://127.0.0.1:4100/api/board
fresh=0; [ -d .board ] || fresh=1
npx --no-install vb serve --dir .board & serve=$!
trap 'kill $serve $agents 2>/dev/null' EXIT
until curl -sf -o /dev/null "$BOARD_URL"; do sleep 0.5; done
[ "$fresh" = 1 ] && bash seed.sh
node agents.mjs --simulate & agents=$!
wait $serve
