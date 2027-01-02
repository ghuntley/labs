#!/bin/sh
# Rebuild act 2 assets. Needs Blender 5, python3 with numpy/scipy/pillow, and
#   npm i --prefix /tmp/gt @gltf-transform/cli
# Usage: sh tests/shrek-2/potion/art/build.sh [textures] [module...]
set -e
cd "$(dirname "$0")"
if [ "$1" = textures ]; then shift; python3 fetch.py; python3 textures.py; python3 textures2.py; python3 foliage2.py; python3 foliage3.py; python3 scanpack.py; python3 textures3.py; python3 textures4.py; node sitters.mjs; python3 deco.py; python3 deco2.py; python3 deco3.py; fi
python3 mats.py
node layout.mjs
[ $# -eq 0 ] && set -- nature props clutter forest hall garden works reception factory study vault farm barn chamber
for m in "$@"; do
  rc=0; blender -b --python-exit-code 1 --python build.py -- "$m" > /tmp/pot_build.log 2>&1 || rc=$?
  grep -vE '^(Blender|$|Read prefs|prune:)|\| INFO:' /tmp/pot_build.log || true
  [ $rc -eq 0 ] || exit $rc
done
