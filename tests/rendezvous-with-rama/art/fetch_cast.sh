#!/bin/sh
# Downloads the Rocketbox avatars (MIT) named in roster.py and extracts them with Blender.
# sh tests/rendezvous-with-rama/art/fetch_cast.sh <cache dir>
cache=$1; here=$(dirname "$0")
list=$(grep -oE "[A-Z][a-z]+_[A-Z][a-z]+_[0-9]{2}" "$here/roster.py" | sort -u)
base() {
  case $1 in Male_*|Female_*) group=Adults;; *) group=Professions;; esac
  echo "https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Avatars/$group/$1"
}
for a in $list; do
  mkdir -p "$cache/rb/$a"
  [ -s "$cache/rb/$a/$a.fbx" ] || curl -sfL --retry 3 -o "$cache/rb/$a/$a.fbx" "$(base $a)/Export/$a.fbx" &
done
wait
blender -b --python "$here/../../hyperion/art/extract.py" -- "$cache" $list > /dev/null
for a in $list; do
  for m in $(python3 -c "import numpy as np, json, sys; print(' '.join(m['name'] for m in json.loads(str(np.load(sys.argv[1])['meta']))['mats']))" "$cache/raw/$a.npz"); do
    for s in color color_acu normal opacity_color; do
      [ -s "$cache/rb/$a/${m}_$s.tga" ] || curl -sfL -o "$cache/rb/$a/${m}_$s.tga" "$(base $a)/Textures/${m}_$s.tga" &
    done
  done
  wait
done
