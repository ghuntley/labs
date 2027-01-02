#!/bin/bash
# Downloads the MIT-licensed Rocketbox avatars named in roster.py.
#   bash tests/diaspora/art/fetch_cast.sh <cache dir>
# Then: blender -b --python extract.py -- <cache dir> <Avatar>... && python3 roster.py <cache dir>
set -e
cache=$1; here=$(dirname "$0")
url=https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master
mkdir -p "$cache"
[ -s "$cache/tree.txt" ] || { git clone -q --filter=blob:none --no-checkout --depth 1 https://github.com/microsoft/Microsoft-Rocketbox "$cache/rb.git" && git -C "$cache/rb.git" ls-tree -r --name-only HEAD > "$cache/tree.txt"; }
for a in $(grep -oE "[A-Z][a-z]+_[A-Za-z]+_[0-9]+" "$here/roster.py" | sort -u); do
  mkdir -p "$cache/rb/$a"
  for f in $(grep -E "^Assets/Avatars/[^/]+/$a/" "$cache/tree.txt" | grep -E '_facial\.fbx|\.tga$' | grep -v specular); do
    o="$cache/rb/$a/$(basename "$f")"
    [ -s "$o" ] || { curl -sfL --retry 3 -o "$o.part" "$url/$f" && mv "$o.part" "$o"; } &
  done
  wait
done
