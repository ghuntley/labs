#!/bin/sh
# Rebuild the dress assets.
#   sh tests/the-matrix/dress/build.sh [decals|tex|kit|traces|credits|all]
# Needs python3 with numpy, scipy and pillow, Blender 4.2+ and node. Missing Python and node
# packages are installed under /tmp. Downloads are cached in $MX_DRESS_CACHE (/tmp/mx-dress-cache).
set -e
cd "$(dirname "$0")/../../.."
D=tests/the-matrix/dress
export PYTHONDONTWRITEBYTECODE=1
export PYTHONPATH="${PYTHONPATH:-/tmp/py}"
what="${1:-all}"
want() { [ "$what" = all ] || [ "$what" = "$1" ]; }

if want decals || want tex; then
  python3 -c 'import numpy, scipy, PIL' 2>/dev/null || pip install --target /tmp/py numpy scipy pillow
fi
if want decals; then python3 $D/build_decals.py; fi
if want tex; then python3 $D/build_kit_tex.py; fi
if want kit; then
  [ -d /tmp/gt/node_modules/meshoptimizer ] || [ -n "$MESHOPT" ] || npm i --prefix /tmp/gt meshoptimizer
  "${BLENDER:-blender}" -b --factory-startup --python-exit-code 1 -P $D/build_kit.py -- /tmp/mx-dress-kit.bin
  node $D/pack.mjs /tmp/mx-dress-kit.bin
fi
if want traces; then node $D/trace.mjs; fi
if want decals || want tex || want credits; then python3 $D/credits.py; fi
