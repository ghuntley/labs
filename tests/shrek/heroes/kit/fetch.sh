#!/bin/sh
# Downloads the CC0 MakeHuman sources the heroes are built from (base mesh, targets, face units, skins, teeth).
# sh tests/shrek/heroes/kit/fetch.sh
set -e
S=${CAST_WORK:-/tmp/cast}/src; mkdir -p "$S"; cd "$S"
B=https://files.makehumancommunity.org
[ -d mpfb2 ] || git clone -q --depth 1 https://github.com/makehumancommunity/mpfb2
get() { [ -d "$2" ] || { curl -sfL --retry 3 -o "$2.zip" "$1"; unzip -qo "$2.zip" -d "$2"; rm "$2.zip"; }; }
get $B/functional/faceunits01.zip faceunits01
get $B/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip sys
# CharMorph Vitruvian (CC0): skin and eye detail for the sculpted heads
V=https://raw.githubusercontent.com/Upliner/CharMorph-Vitruvian/HEAD; mkdir -p vit
one() { [ -s "vit/$1" ] || { curl -fsSL --retry 3 -o "vit/$1.part" "$2" && mv "vit/$1.part" "vit/$1"; }; }
one char.blend https://media.githubusercontent.com/media/Upliner/CharMorph-Vitruvian/HEAD/char.blend
for n in Light_Skin_Color.1001 Skin_Height.1001 Skin_Roughness.1001 Skin_Age_Height.1001 Iris_Color.1007 Iris_Height.1007 Sclera_Color.1005; do one $n.exr $V/textures/4K/$n.exr; done
