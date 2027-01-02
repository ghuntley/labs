#!/bin/sh
# Prepares a machine for looking at and rebuilding Stormlight's art.
#   sh tests/stormlight/studio/setup.sh [chars] [tex]
# Installs playwright-core with WebKit in /tmp/node and a Python venv in /tmp/venv.
# `chars` adds the MakeHuman and animation sources, `tex` the Poly Haven scans.
set -e
HERE=$(cd "$(dirname "$0")" && pwd); ART=$HERE/../art; SRC=${SL_SRC:-/tmp/src}; mkdir -p "$SRC"
[ -d /tmp/node/node_modules/playwright-core ] || { mkdir -p /tmp/node && (cd /tmp/node && npm init -y >/dev/null && npm i -s playwright-core@1.66.1); }
ls ~/.cache/ms-playwright 2>/dev/null | grep -q webkit || node /tmp/node/node_modules/playwright-core/cli.js install --with-deps webkit >/tmp/webkit-install.log 2>&1
[ -x /tmp/venv/bin/python ] || python3 -m venv /tmp/venv
/tmp/venv/bin/python -c 'import numpy, scipy, PIL, fast_simplification' 2>/dev/null || /tmp/venv/bin/pip -q install numpy scipy pillow fast-simplification
if command -v blender >/dev/null && [ ! -d /tmp/bpy/scipy ]; then
  V=$(blender -b --python-expr 'import sys; print("PYV%d.%d" % sys.version_info[:2])' | sed -n 's/PYV//p')
  /tmp/venv/bin/pip -q install --target /tmp/bpy scipy --python-version "$V" --only-binary=:all: --no-deps
fi
for what in "$@"; do case $what in
  tex) (cd "$ART" && python3 fetch.py) ;;
  chars)
    [ -d "$SRC/mpfb2" ] || git clone -q --depth 1 https://github.com/makehumancommunity/mpfb2 "$SRC/mpfb2"
    pack() { [ -d "$SRC/$1" ] || { curl -sfL --retry 3 "$2" -o "$SRC/$1.zip" && unzip -qo "$SRC/$1.zip" -d "$SRC/$1" && rm "$SRC/$1.zip"; }; }
    MH=https://files.makehumancommunity.org
    pack makehuman_system_assets_cc0 $MH/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip &
    pack faceunits01 $MH/functional/faceunits01.zip &
    for p in hair01 skins01 skins02 skins03; do pack ${p}_cc0 $MH/asset_packs/$p/${p}_cc0.zip & done
    wait
    if [ ! -f "$SRC/ual1.glb" ]; then
      curl -sfL https://opengameart.org/sites/default/files/universal_animation_librarystandard.zip -o "$SRC/u1.zip"
      curl -sfL https://opengameart.org/sites/default/files/universal_animation_library_2standard.zip -o "$SRC/u2.zip"
      unzip -qo "$SRC/u1.zip" -d "$SRC/u1"; unzip -qo "$SRC/u2.zip" -d "$SRC/u2"
      cp "$(find "$SRC/u1" -name '*.glb' | grep -v Mannequin | head -1)" "$SRC/ual1.glb"; cp "$(find "$SRC/u2" -name '*.glb' | grep -v Mannequin | head -1)" "$SRC/ual2.glb"
    fi ;;
esac; done
echo "ready: export NODE_PATH=/tmp/node/node_modules"
