#!/bin/bash
# Rebuilds every art asset. Needs Blender 4+, Python 3 with numpy, scipy and pillow.
#   bash build.sh <cache dir>
set -e
C=${1:?cache dir}; cd "$(dirname "$0")"; PY=${PY:-python3}
$PY fetch.py "$C/ph"; $PY fetch_cast.py "$C/rb"
$PY textures.py "$C/ph"; $PY heights.py "$C/ph"; $PY detail.py
blender -b --python cast_extract.py -- "$C/rb" "$C/ex" ../../../games/inception/assets
$PY cast_build.py "$C/rb" "$C/ex"
blender -b --python props_extract.py -- "$C/ph" "$C/px"
blender -b --python cards.py -- "$C/ph" "$C/cards"
$PY props_build.py "$C/px" "$C/cards"
blender -b --python models.py
