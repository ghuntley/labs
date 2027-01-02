#!/bin/sh
# Rebuild act 1 assets. ./build.sh [set ...]   (needs blender, node, python3 with Pillow and numpy)
# `./build.sh surfaces` regenerates the PBR maps and decals in assets/awakening/tex.
# Optional: npm i --prefix /tmp/gt @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer  (halves file size)
cd "$(dirname "$0")"
[ .cache/screens.png -nt textures.py ] || python3 textures.py || exit 1
if [ "$1" = surfaces ]; then exec python3 surfaces.py; fi
[ -f ../../../games/the-matrix/assets/awakening/tex/decals_c.webp ] || python3 surfaces.py
sets=${*:-"lafayette vehicles street roofs booth apartment club office interrogation bridge hotel303"}
for s in $sets; do blender -b --factory-startup --python-exit-code 1 -P "$s.py" 2>&1 | grep -E '^\[|exported|packed|Error|Traceback|File "|line [0-9]' ; done
python3 credits.py
