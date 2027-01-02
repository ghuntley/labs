#!/bin/sh
# Downloads the Rocketbox avatars named in roster.py and the motion capture named in anim.py.
# Then run extract.py and roster.py for the cast, mocap.py and anim.py for the gestures.
# sh tests/spaceballs/cast/fetch_cast.sh <cache dir>
set -e
cache=$1; here=$(dirname "$0")
raw=https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets
get() { [ -s "$2" ] || curl -sfL --retry 3 -o "$2" "$raw/$1"; }
for a in $(grep -o "F('[^)]*" "$here/roster.py" | grep -o "[A-Za-z]*_[A-Za-z]*_[0-9]*" | sort -u); do
  case $a in Male*|Female*) group=Adults;; *) group=Professions;; esac
  base="Avatars/$group/$a"
  mkdir -p "$cache/rb/$a"
  get "$base/Export/${a}_facial.fbx" "$cache/rb/$a/${a}_facial.fbx"
  for f in $(curl -sfL "https://api.github.com/repos/microsoft/Microsoft-Rocketbox/contents/Assets/$base/Textures" | grep -o '"name": "[^"]*"' | cut -d'"' -f4 | grep '\.tga$' | grep -v -E 'facial|wr\.tga'); do
    get "$base/Textures/$f" "$cache/rb/$a/$f"
  done
done
mkdir -p "$cache/anim"
for c in $(python3 "$here/../anim/anim.py" list); do
  get "Animations/all_animations_max_motextr_static/$c.max.fbx" "$cache/anim/$c.max.fbx" ||
    get "Animations/all_animations_max_motextr_xyz/$c.max.fbx" "$cache/anim/$c.max.fbx"
done
