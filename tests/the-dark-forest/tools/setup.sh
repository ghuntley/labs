#!/bin/sh
# Tools for building art and capturing shots on a fresh machine. Everything goes under /tmp.
#   . tests/the-dark-forest/tools/setup.sh
mkdir -p /tmp/df/work /tmp/df/src
[ -d /tmp/df/pw/node_modules/playwright-core ] || npm i --silent --prefix /tmp/df/pw playwright-core
if [ ! -d /tmp/df/bpy/scipy ]; then
  BPY=$(blender -b --python-expr 'import sys; print("PY", sys.executable)' 2>/dev/null | sed -n 's/^PY //p')
  "$BPY" -m ensurepip >/dev/null 2>&1
  "$BPY" -m pip install -q --target /tmp/df/bpy pillow scipy fast_simplification
fi
python3 -c 'import numpy, PIL, scipy' 2>/dev/null || pip install -q --user --break-system-packages numpy pillow scipy
export NODE_PATH=/tmp/df/pw/node_modules CHROME=${CHROME:-$(command -v google-chrome || command -v chromium)} DF_BPY=/tmp/df/bpy PYTHONDONTWRITEBYTECODE=1
if [ -z "$GL_ARGS" ] && [ -e /usr/share/glvnd/egl_vendor.d/50_mesa.json ]; then export GL_ARGS="--use-gl=angle --use-angle=gl-egl"; fi
echo "ready: NODE_PATH=$NODE_PATH CHROME=$CHROME"
