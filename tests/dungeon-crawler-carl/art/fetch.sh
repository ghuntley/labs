#!/bin/sh
# Downloads the third-party sources the art pipeline reads from $FF_SRC.
#   FF_SRC=./sources sh fetch.sh
# Then: python3 build.py; python3 people.py; python3 anims.py; python3 textures.py; python3 hdri.py; python3 detail.py
#       blender -b --factory-startup --python props.py
# Needs Blender, g++, numpy, scipy, pillow, scikit-image, xatlas and fast_simplification.
set -e
D=${FF_SRC:-./sources}; mkdir -p "$D"; cd "$D"
get() { [ -d "$2" ] || { curl -fsSL "$1" -o "$2.zip"; mkdir -p "$2"; unzip -qo "$2.zip" -d "$2"; rm "$2.zip"; }; }
[ -d mpfb2 ] || git clone -q --depth 1 https://github.com/makehumancommunity/mpfb2
for p in makehuman_system_assets skins02 hair01 pants01 shirts01; do
  get "https://files.makehumancommunity.org/asset_packs/$p/${p}_cc0.zip" "${p}_cc0"
done
get https://accad.osu.edu/sites/accad.osu.edu/files/Male2_bvh.zip accad
U=https://github.com/WaviestSun/atelier-packs/releases/download
[ -f ual1.glb ] || curl -fsSL "$U/characters-1/UAL1_Standard.glb" -o ual1.glb
get "$U/packs-2/Universal-Animation-Library-2-Standard.zip" u2
cp "$(find u2 -name UAL2_Standard.glb | head -1)" ual2.glb
