#!/usr/bin/env bash
# The checks to pass before each deploy of the overhaul.
#   tests/recursion/v2/gates.sh quick     restamp and unit tests
#   tests/recursion/v2/gates.sh           plus baseline saves, browser test and Bombadil
#   tests/recursion/v2/gates.sh full      plus device layouts and the scene sweep
# GFX="webgl webgpu" repeats the browser checks per backend. ONLY=voice,touch narrows the browser test.
set -euo pipefail
cd "$(dirname "$0")/../../.."
level=${1:-deploy}
export NODE_PATH=${NODE_PATH:-${KIT_NODE:-/tmp/kit/node_modules}}
export CHROME=${CHROME:-${CHROME_BIN:-/usr/local/bin/google-chrome}}
port=${PORT:-8766}
step() { printf '\n== %s\n' "$*"; }

step "stamp and unit tests"
node tests/recursion/stamp.mjs
node --test tests/recursion/*.test.mjs tests/games-touch-lock.test.mjs
[ "$level" = quick ] && exit 0

for g in ${GFX:-webgl}; do
  step "baseline saves load ($g)"
  node tests/recursion/v2/save.mjs check --gfx "$g"
done

if [ ! -d services/realtime/node_modules ]; then npm ci --silent --prefix services/realtime; fi
node tests/realtime/serve.mjs "$port" > /tmp/recursion-serve.log 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
curl -fs --retry 10 --retry-connrefused --retry-delay 1 "http://localhost:$port/realtime/v1/health" > /dev/null
export RECURSION_URL="http://localhost:$port/games/recursion/"

step "browser test"
node tests/recursion/browser.mjs

if command -v bombadil > /dev/null; then
  spec() { step "bombadil $1"; REAL_CHROME="$CHROME" CHROME="$PWD/tests/recursion/chrome-webgl.sh" bombadil browser test --headless --no-sandbox --instrument-javascript inline --exit-on-violation --time-limit "$2" "$RECURSION_URL$3" "tests/recursion/$1"; }
  spec spec.ts 2m '?q=min'
  spec flow.spec.ts 2m '?quick=1&keep=1&q=min'
  [ "$level" = full ] && spec voice.spec.ts 70s '?q=min'
else
  echo "bombadil is not installed; run inside devenv shell" >&2
  [ -n "${NO_BOMBADIL:-}" ] || exit 1
fi

if [ "$level" = full ]; then
  step "device layouts"
  node tests/recursion/devices.mjs
  step "scene sweep"
  node tests/recursion/v2/loop.mjs --sweep --cold
fi
echo "all gates passed"
