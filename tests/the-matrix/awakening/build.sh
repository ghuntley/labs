#!/bin/sh
# Rebuild act 1 assets. ./build.sh [set ...]   (needs blender, node, python3 with Pillow and numpy)
# Optional: npm i --prefix /tmp/gt @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer  (halves file size)
cd "$(dirname "$0")"
[ -f .cache/screens.png ] || python3 textures.py
sets=${*:-"lafayette vehicles street roofs booth apartment club office interrogation bridge hotel303"}
for s in $sets; do blender -b --factory-startup --python-exit-code 1 -P "$s.py" 2>&1 | grep -E '^\[|exported|packed|Error|Traceback|File "|line [0-9]' ; done
