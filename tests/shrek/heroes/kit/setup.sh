#!/bin/sh
# Build dependencies, installed outside the repo.
set -e
W=${CAST_WORK:-/tmp/cast}; mkdir -p "$W"
PY=$(blender -b --factory-startup --python-expr "import sys;print('PY='+sys.executable)" | sed -n 's/^PY=//p')
"$PY" -m pip install -q --target "$W/bpy" scipy pillow fast-simplification xatlas
npm i --silent --prefix "$W/node" meshoptimizer
