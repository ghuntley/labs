#!/bin/sh
# Rebakes the light of every place the story visits, or of those matching a regex.
#   sh tests/the-hangover/bake/run.sh [regex] [--fast|--force]
# Sets whose geometry and lamps are unchanged keep their grids.
# Needs node, playwright-core (see ../tools/chrome.mjs), g++, and Python 3 with numpy and scipy ($PY).
set -e
D=$(cd "$(dirname "$0")" && pwd); W=${BAKE_WORK:-/tmp/bake}; PY=${PY:-python3}
mkdir -p "$W"
[ -f "${BAKE_HOME:-/tmp/bake/lib}/libtrace.so" ] || sh "$D/setup.sh"
node "$D/survey.mjs" > "$W/survey.json"
node "$D/capture.mjs" "$W" --force --only "${1:-.}"
$PY "$D/bake.py" "$W" "${1:-.}" $2
