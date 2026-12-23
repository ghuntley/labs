#!/usr/bin/env bash
# devenv shell -- bash tests/online/run.sh [game ...]
set -eu
cd "$DEVENV_ROOT"
pkg=$(nix build .#realtime --no-link --print-out-paths)
export REALTIME_ROOT="$pkg/lib/labs-realtime"
port=${PORT:-8876}
if [ $# = 0 ]; then set -- bunyip esky grind-the-rail ibis roo skycat surf thongs toward-the-sky trash-panda ute; fi
for game do
  for flow in explore online; do
    spec=spec.ts; width=844; height=390; duration=30s
    if [ "$flow" = online ]; then spec=flow.spec.ts; width=390; height=844; duration=55s; fi
    query="flow=$flow"
    if [ "$game" = surf ]; then query="$query&demo=8"; fi
    "$pkg/bin/node" tests/realtime/serve.mjs "$port" --fixture & server=$!
    trap 'kill "$server"' EXIT
    curl -fsS --retry 5 --retry-connrefused --retry-delay 1 "http://localhost:$port/realtime/v1/health" >/dev/null
    kill -0 "$server"
    echo "== $game $spec"
    bombadil browser test --headless --no-sandbox --exit-on-violation --time-limit "$duration" \
      --allow-url "http://localhost:$port/games/$game/*" --width "$width" --height "$height" \
      "http://localhost:$port/games/$game/?$query" "tests/online/$spec"
    kill "$server"
    wait "$server"
    trap - EXIT
  done
done
