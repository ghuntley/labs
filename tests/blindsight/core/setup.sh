#!/bin/sh
# Installs what the overhaul tools need. Safe to rerun.
#   sh tests/blindsight/core/setup.sh        then: . /tmp/bsenv/env.sh
set -e
H=${BS_HOME:-/tmp/bsenv}; HERE=$(cd "$(dirname "$0")" && pwd); mkdir -p "$H"
[ -d /tmp/pw/node_modules/playwright-core ] || npm i --silent --prefix /tmp/pw playwright-core
if [ ! -x "$H/venv/bin/python" ]; then
  python3 -m venv "$H/venv" 2>/dev/null || { sudo apt-get update -q >/dev/null; sudo apt-get install -y -q python3-venv >/dev/null; rm -rf "${H:?}/venv"; python3 -m venv "$H/venv"; }
fi
"$H/venv/bin/python" -c 'import numpy,scipy,PIL,cv2,xatlas' 2>/dev/null || "$H/venv/bin/pip" install -q numpy scipy pillow opencv-python-headless xatlas scikit-image fast-simplification numba trimesh
if command -v blender >/dev/null && [ ! -d "$H/bpy/scipy" ]; then
  V=$(blender -b --python-expr 'import sys;print("PYV", "%d.%d"%sys.version_info[:2])' 2>/dev/null | sed -n 's/^PYV //p')
  "$H/venv/bin/pip" install -q --target "$H/bpy" --python-version "$V" --only-binary=:all: scipy pillow fast-simplification scikit-image xatlas opencv-python-headless || true
fi
mkdir -p /tmp/bs/work /tmp/wit/src
cat > "$H/env.sh" <<E
export PATH=$H/venv/bin:\$PATH
export PYTHONPATH=$HERE:$HERE/../art\${PYTHONPATH:+:\$PYTHONPATH}
export BS_BPY=$H/bpy BS_WORK=\${BS_WORK:-/tmp/bs/work} BS_SRC=\${BS_SRC:-/tmp/wit/src}
export NODE_PATH=/tmp/pw/node_modules
E
echo "ready: . $H/env.sh"
