#!/bin/sh
# Rebuilds every generated asset. Needs Blender 5 and Python 3 with numpy, scipy, pillow, fonttools and brotli.
set -e
export PYTHONDONTWRITEBYTECODE=1
cd "$(dirname "$0")"
export TM_CACHE=${TM_CACHE:-/tmp/src}; W=${TM_WORK:-/tmp/work}; O=../../../games/the-martian/assets
python3 fetch.py
python3 textures.py "$O"
python3 surfaces.py "$O"
python3 stickers.py "$O"
python3 hdri.py "$O"
blender -b --python cast_extract.py -- "$TM_CACHE" "$W/cast"
python3 cast.py "$W/cast" "$O/c"
blender -b --python rocks.py -- "$TM_CACHE" "$W/rocks.npz"
python3 rockpack.py "$W/rocks.npz" "$O"
for mod in models props clutter suit; do
  blender -b --python bake.py -- $mod "$W/$mod"
  dst="$O/m"; [ $mod = suit ] && dst="$O/c"
  python3 paint.py "$W/$mod" "$dst"
done
