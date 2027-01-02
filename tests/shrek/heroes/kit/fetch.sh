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
