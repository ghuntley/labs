#!/bin/bash
# Prepares a machine for the comparison studio and the art tools.
#   . tests/three-body-problem/studio/setup.sh [cast]
# Sets NODE_PATH for playwright-core and PY for the Python tools. `cast` also fetches the character sources.
TB=${TB:-/tmp/tbp}; mkdir -p "$TB"
_here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
[ -d "$TB/node_modules/playwright-core" ] || (cd "$TB" && npm init -y >/dev/null && npm i -s playwright-core)
export NODE_PATH="$TB/node_modules"
if [ ! -x "$TB/env/bin/python" ]; then
  if command -v uv >/dev/null; then uv venv -q "$TB/env" && VIRTUAL_ENV="$TB/env" uv pip install -q numpy scipy pillow opencv-python-headless soundfile
  else python3 -m venv "$TB/env" && "$TB/env/bin/pip" install -q numpy scipy pillow opencv-python-headless soundfile; fi
fi
export PY="$TB/env/bin/python"
if [ "$1" = cast ]; then
  export AM_SRC=${AM_SRC:-/tmp/am/src} MH_SRC=${MH_SRC:-/tmp/tb/mh}
  mkdir -p "$AM_SRC" "$MH_SRC"
  ( cd "$_here/../art" && $PY fetch.py && blender -b --python dump_fbx.py -- "$AM_SRC/dump" "$AM_SRC"/rb/*/*.fbx >/dev/null && blender -b --python dump_face.py -- "$AM_SRC/face" "$AM_SRC"/face/*_facial.fbx >/dev/null ) &
  ( cd "$MH_SRC" && { [ -d mpfb2 ] || git clone -q --depth 1 https://github.com/makehumancommunity/mpfb2; }
    for n in makehuman_system_assets skins01; do [ -d "${n}_cc0" ] || [ -d "$n" ] || { curl -sL -o "$n.zip" "https://files.makehumancommunity.org/asset_packs/$n/${n}_cc0.zip" && mkdir -p "${n}_cc0" && unzip -q "$n.zip" -d "${n}_cc0" && rm "$n.zip"; }; done ) &
  wait
fi
