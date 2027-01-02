#!/bin/bash
# Runs the real multiplayer server over this working tree, without Nix.
#   bash tests/big-lebowski/tools/live.sh [port]     -> http://localhost:8766/games/big-lebowski/
#   bash tests/big-lebowski/tools/live.sh --test FILE   runs a node test that imports tests/realtime/helpers.mjs
set -e
R=$(cd "$(dirname "$0")/../../.." && pwd); D=/tmp/bl/rt
mkdir -p $D/services/realtime
if [ ! -d $D/services/realtime/node_modules/ws ]; then cp "$R"/services/realtime/package*.json $D/services/realtime/; (cd $D/services/realtime && npm ci -s --omit=optional --ignore-scripts); fi
rm -f $D/services/realtime/*.mjs; cp "$R"/services/realtime/*.mjs $D/services/realtime/
ln -sfn "$R/games" $D/games
export REALTIME_ROOT=$D/services/realtime
cd "$R"
if [ "$1" = "--test" ]; then shift; exec node --test "$@"; fi
exec node tests/realtime/serve.mjs "${1:-8766}"
