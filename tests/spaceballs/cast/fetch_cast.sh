#!/bin/sh
# Downloads the Rocketbox avatars and MakeHuman hair that the cast is built from, and extracts the avatars in Blender.
#   sh tests/spaceballs/cast/fetch_cast.sh <cache dir>
#   CAST_CACHE=<cache dir> python3 tests/spaceballs/cast/build.py
# Needs curl, unzip, blender, and python3 with numpy scipy pillow numba scikit-image xatlas fast-simplification.
set -e
cache=$1; here=$(dirname "$0")
[ -n "$cache" ] || { echo "usage: sh $0 <cache dir>"; exit 1; }
mkdir -p "$cache"; cache=$(cd "$cache" && pwd)
raw=https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets
get() { [ -s "$2" ] || curl -sfL --retry 4 -o "$2" "$1"; }
avatars=$(cat "$here"/*.py | grep -oE "[A-Z][A-Za-z]*_(Adult|Male|Female|Party)_[0-9]{2}" | sort -u)
for a in $avatars; do
  case $a in Male_Adult*|Female_Adult*|Female_Party*) group=Adults;; *) group=Professions;; esac
  base="Avatars/$group/$a"
  mkdir -p "$cache/rb/$a"
  get "$raw/$base/Export/${a}_facial.fbx" "$cache/rb/$a/${a}_facial.fbx"
  for f in $(curl -sfL --retry 4 "https://api.github.com/repos/microsoft/Microsoft-Rocketbox/contents/Assets/$base/Textures" | grep -o '"name": "[^"]*"' | cut -d'"' -f4 | grep -E '_(body|head)_(color|normal|specular)\.tga$|_opacity_color\.tga$'); do
    get "$raw/$base/Textures/$f" "$cache/rb/$a/$f" &
  done
  wait
done
mh=$cache/mh; mkdir -p "$mh"
packs=https://files.makehumancommunity.org/asset_packs
mpfb=https://raw.githubusercontent.com/makehumancommunity/mpfb2/master/src/mpfb/data
for p in bodyparts05 hair01; do
  [ -d "$mh/$p" ] || { get "$packs/$p/${p}_cc0.zip" "$mh/$p.zip"; unzip -qo "$mh/$p.zip" -d "$mh/$p"; rm "$mh/$p.zip"; }
done
[ -d "$mh/sys" ] || { get "$packs/makehuman_system_assets/makehuman_system_assets_cc0.zip" "$mh/sys.zip"; unzip -qo "$mh/sys.zip" 'hair/*' -d "$mh/sys"; rm "$mh/sys.zip"; }
get "$mpfb/3dobjs/base.obj" "$mh/base.obj"
get "$mpfb/mesh_metadata/basemesh_vertex_groups.json" "$mh/groups.json"
blender -b --python "$here/extract.py" -- "$cache" $avatars
