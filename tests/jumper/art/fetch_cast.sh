#!/bin/bash
# Downloads the Rocketbox avatars named in roster.py and extracts them in Blender.
# bash tests/jumper/art/fetch_cast.sh <cache dir>
set -e
cache=$1; here=$(dirname "$0")
mkdir -p "$cache/rb"
[ -s "$cache/paths.txt" ] || curl -sfL "https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1" | grep -o '"path": *"[^"]*"' | cut -d'"' -f4 > "$cache/paths.txt"
names=$(grep -oE "[A-Za-z]+_[A-Za-z]+_[0-9]{2}" "$here/roster.py" | sort -u)
for a in $names; do
  mkdir -p "$cache/rb/$a"
  grep -E "^Assets/Avatars/[^/]+/$a/(Export/${a}_facial.fbx|Textures/.*(color|normal).*\.tga)$" "$cache/paths.txt" | grep -v -E 'pistol|facial.*tga| ' | sed "s|^|$a |"
done | xargs -P 12 -n 2 sh -c 'f="'"$cache"'/rb/$0/$(basename "$1")"; [ -s "$f" ] || { curl -sfL --retry 4 -o "$f.part" "https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/$1" && mv "$f.part" "$f"; }'
blender -b --python "$here/extract.py" -- "$cache" $names 2>&1 | grep -E 'EXTRACTED|MISSING|Error' || true
