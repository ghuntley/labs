#!/bin/sh
# Tools for rebuilding the authored sets. Everything lands under /tmp.
set -e
PY=${HG_PY:-/tmp/hgpy}; GT=${HG_GT:-/tmp/gt}
PKGS="numpy scipy pillow opencv-python-headless"
if [ ! -x "$PY/bin/python" ]; then
  command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR=/tmp/hgbin UV_NO_MODIFY_PATH=1 sh >/dev/null 2>&1
  PATH=/tmp/hgbin:$PATH uv venv -q --python 3.12 "$PY"
  PATH=/tmp/hgbin:$PATH uv pip install -q -p "$PY/bin/python" $PKGS
fi
[ -d "$GT/node_modules/@gltf-transform/functions" ] || npm i -s --prefix "$GT" @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
[ -d /tmp/pw/node_modules/playwright-core ] || npm i -s --prefix /tmp/pw playwright-core
echo "ready: $PY/bin/python"
