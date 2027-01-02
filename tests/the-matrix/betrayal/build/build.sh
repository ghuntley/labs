#!/bin/sh
# Rebuild act 3 assets. Needs Blender 5.x, node, gltfpack (npm i --prefix /tmp/pw gltfpack, or set GLTFPACK)
# and python3 with numpy and pillow (for textures).
#   sh tests/the-matrix/betrayal/build/build.sh [set ...]     (no args: everything)
set -e
cd "$(dirname "$0")"
node dump.mjs /tmp/btr
if [ $# -eq 0 ]; then python3 textures.py; python3 marks.py; set -- kit alley drive tenement oracle stairs eighth walls streets tvshop; fi
printf '%s\n' "$@" | xargs -P "${JOBS:-3}" -I{} sh -c 'blender -b --python-exit-code 1 --python build.py -- {} /tmp/btr $FLAGS > /tmp/btr/{}.log 2>&1 || { tail -20 /tmp/btr/{}.log; exit 1; }; grep -E "BUILD|MISSING|packed" /tmp/btr/{}.log'
