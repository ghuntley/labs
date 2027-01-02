#!/bin/sh
# Downloads the Rocketbox avatars named in roster.py. Then run extract.py and roster.py.
# sh tests/hyperion/art/fetch_cast.sh <cache dir>
set -e
cache=$1; here=$(dirname "$0")
for a in $(grep -o "F('[^)]*" "$here/roster.py" | grep -o "[A-Za-z]*_[A-Za-z]*_[0-9]*" | sort -u); do
  case $a in Business*|Military*) group=Professions;; *) group=Adults;; esac
  base="https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/$group/$a"
  mkdir -p "$cache/rb/$a"
  [ -s "$cache/rb/$a/$a.fbx" ] || curl -sfL --retry 3 -o "$cache/rb/$a/$a.fbx" "$base/Export/$a.fbx"
  for f in $(curl -sfL "https://api.github.com/repos/microsoft/Microsoft-Rocketbox/contents/Assets/Avatars/$group/$a/Textures" | grep -o '"name": "[^"]*"' | cut -d'"' -f4 | grep -v -E 'facial|specular|\.png$'); do
    [ -s "$cache/rb/$a/$f" ] || curl -sfL --retry 3 -o "$cache/rb/$a/$f" "$base/Textures/$f"
  done
done
