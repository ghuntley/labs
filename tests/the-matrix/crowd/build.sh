#!/bin/sh
# Rebuild the crowd assets from the Microsoft Rocketbox library.
#   sh tests/the-matrix/crowd/build.sh [fetch|motion|people|surfaces|pack|credits|all] [body ids...]
# Needs python3 with numpy, scipy and pillow, Blender 4.2+ and node. Missing Python and node
# packages are installed under /tmp. Downloads (about 4 GB) are cached in $MX_CROWD_CACHE (/tmp/mx-crowd-cache).
set -e
cd "$(dirname "$0")/../../.."
D=tests/the-matrix/crowd
export PYTHONDONTWRITEBYTECODE=1
export PYTHONPATH="${PYTHONPATH:-/tmp/py}"
export MX_CROWD_CACHE="${MX_CROWD_CACHE:-/tmp/mx-crowd-cache}"
what="${1:-all}"; [ $# -gt 0 ] && shift
want() { [ "$what" = all ] || [ "$what" = "$1" ]; }

python3 -c 'import numpy, scipy, PIL' 2>/dev/null || pip install --target /tmp/py numpy scipy pillow
[ -d /tmp/gt/node_modules/meshoptimizer ] || [ -n "$MESHOPT" ] || npm i --prefix /tmp/gt meshoptimizer@1.3.0

if want fetch || want motion || want people; then
  python3 $D/fetch.py
  mkdir -p "$MX_CROWD_CACHE/dump"
  # only hand Blender what has not been read yet
  todo=$(python3 $D/fetch.py --list | while read -r f; do n=$(basename "$f"); [ -f "$MX_CROWD_CACHE/dump/${n%%.*}.npz" ] || echo "$f"; done)
  if [ -n "$todo" ]; then echo "$todo" | xargs -P 4 -n 12 "${BLENDER:-blender}" -b --factory-startup --python-exit-code 1 --python $D/dump.py -- "$MX_CROWD_CACHE/dump" 16; fi
fi
if want motion; then python3 $D/motion.py; fi
if want people; then python3 $D/people.py "$@"; fi
if want surfaces; then python3 $D/surfaces.py; fi
if [ "$what" = motion ]; then node $D/pack.mjs motion; elif want people || want pack; then node $D/pack.mjs; fi
if want motion || want people || want surfaces || want credits; then python3 $D/credits.py; fi
