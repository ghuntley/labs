#!/bin/bash
# Downloads the Rocketbox avatars and animals named in roster.py and beasts.py.
# bash tests/red-rising/art/fetch.sh <cache dir> <list of repository paths>
cache=$1; list=$2; here=$(dirname "$0")
names=$(grep -ohE "(Male|Female|Business|Military|Construction|Medical|Police|Sports|Fire|Pilot|Wood|Horse|Dog|Goat|Sheep|Deer)_[A-Za-z_]*_[0-9]+" "$here/roster.py" "$here/beasts.py" 2>/dev/null | sort -u | paste -sd'|')
grep -E "^Assets/(Avatars/[A-Za-z]+|Animals)/($names)/" "$list" | grep -E "facial\.fbx|Animals/.*/Export/.*\.fbx|_(color|normal|bump|opacity)[a-z_]*\.tga" | grep -v -e specular -e wrinkle -e " " |
while read -r p; do
  a=$(basename "$(dirname "$(dirname "$p")")"); mkdir -p "$cache/rb/$a"
  [ -s "$cache/rb/$a/$(basename "$p")" ] || echo "$p $cache/rb/$a/$(basename "$p")"
done | xargs -r -P 8 -n 2 sh -c 'curl -sfL --retry 4 -o "$1" "https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/$0" || echo "failed $0"'
