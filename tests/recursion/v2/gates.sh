#!/usr/bin/env bash
# The checks to pass before each deploy of the overhaul.
#   tests/recursion/v2/gates.sh quick     restamp and unit tests
#   tests/recursion/v2/gates.sh           plus sockets, baseline saves, browser test and Bombadil
#   tests/recursion/v2/gates.sh full      plus device layouts and the scene sweep
#   tests/recursion/v2/gates.sh bombadil <spec> <limit> <query>   one spec, for deploy.json
# GFX="webgl webgpu" repeats the browser checks per backend. ONLY=voice,touch narrows the browser test.
set -euo pipefail
cd "$(dirname "$0")/../../.."
level=${1:-deploy}
kit=${KIT_HOME:-/tmp/kit}
export NODE_PATH=${NODE_PATH:-${KIT_NODE:-$kit/node_modules}}
export CHROME=${CHROME:-${CHROME_BIN:-/usr/local/bin/google-chrome}}
port=${PORT:-8766}
step() { printf '\n== %s\n' "$*"; }

if [ "$level" != bombadil ]; then
  step "stamp and unit tests"
  node tests/recursion/stamp.mjs
  node --test --test-reporter=dot tests/recursion/*.test.mjs tests/games-touch-lock.test.mjs
  [ "$level" = quick ] && exit 0
fi

[ -d "$NODE_PATH/playwright-core" ] || npm i --silent --no-audit --no-fund --prefix "$(dirname "$NODE_PATH")" playwright-core
if ! command -v bombadil > /dev/null; then
  if [ ! -x "$kit/bin/bombadil" ] && [ -z "${NO_BOMBADIL:-}" ]; then
    mkdir -p "$kit/bin"
    if curl -fsSL -o "$kit/bin/bombadil.part" "https://github.com/antithesishq/bombadil/releases/download/v0.8.0/bombadil-$(uname -m)-linux"; then
      chmod +x "$kit/bin/bombadil.part"; mv "$kit/bin/bombadil.part" "$kit/bin/bombadil"
    fi
  fi
  PATH="$kit/bin:$PATH"
  if ! command -v bombadil > /dev/null && [ -z "${NO_BOMBADIL:-}" ]; then echo "bombadil is not installed; run inside devenv shell" >&2; exit 1; fi
fi

[ -d services/realtime/node_modules ] || npm ci --silent --prefix services/realtime
if [ "$level" != bombadil ]; then
  step "sockets"
  node --test --test-reporter=dot tests/recursion/socket.mjs
fi

server=
trap '[ -z "$server" ] || kill "$server" 2> /dev/null || true' EXIT
serve() { # every browser test expects an empty server
  if [ -n "$server" ]; then kill "$server" 2> /dev/null || true; wait "$server" 2> /dev/null || true; fi
  node tests/realtime/serve.mjs "$port" > /tmp/recursion-serve.log 2>&1 &
  server=$!
  for _ in $(seq 50); do curl -fs "http://localhost:$port/realtime/v1/health" > /dev/null && return; sleep 0.2; done
  cat /tmp/recursion-serve.log >&2; exit 1
}
export RECURSION_URL="http://localhost:$port/games/recursion/"
spec() {
  step "bombadil $1"
  REAL_CHROME="$CHROME" CHROME="$PWD/tests/recursion/chrome-webgl.sh" bombadil browser test --headless --no-sandbox --instrument-javascript inline --exit-on-violation \
    --time-limit "$2" "$RECURSION_URL$3${RC_GFX:+&gfx=$RC_GFX}" "tests/recursion/$1" > "/tmp/recursion-$1.log" 2>&1 || { tail -40 "/tmp/recursion-$1.log" >&2; exit 1; }
}

if [ "$level" = bombadil ]; then serve; spec "$2" "$3" "$4"; exit 0; fi

for g in ${GFX:-default}; do
  unset RC_GFX GL_ARGS
  if [ "$g" != default ]; then export RC_GFX=$g; fi
  if [ "$g" = webgpu ] && [ ! -e /dev/dri ]; then export GL_ARGS="--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader --use-angle=swiftshader --use-vulkan=swiftshader --enable-features=Vulkan"; fi

  step "baseline saves load ($g)"
  node tests/recursion/v2/save.mjs check ${RC_GFX:+--gfx "$RC_GFX"}

  step "browser test ($g)"
  serve
  node tests/recursion/browser.mjs

  if command -v bombadil > /dev/null; then
    serve
    spec spec.ts 2m '?q=min'
    spec flow.spec.ts 2m '?quick=1&keep=1&q=min'
    if [ "$level" = full ]; then spec voice.spec.ts 70s '?q=min'; fi
  else
    echo "skipping bombadil" >&2
  fi

  if [ "$level" = full ]; then
    step "device layouts ($g)"
    node tests/recursion/devices.mjs
    step "scene sweep ($g)"
    node tests/recursion/v2/loop.mjs --sweep --cold --strict ${RC_GFX:+--gfx "$RC_GFX"}
  fi
done
echo "all gates passed"
