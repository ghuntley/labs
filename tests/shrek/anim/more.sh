#!/bin/sh
# Downloads and samples the extra Rocketbox takes named in acts*.py.  sh tests/shrek/anim/more.sh /tmp/mocap [names...]
cache=${1:-/tmp/mocap}; shift; here=$(dirname "$0")
raw=https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets/Animations
list=${*:-$(cat "$here"/acts*.py | grep -oE "rb:[mf]_[a-z0-9_-]+" | cut -d: -f2 | sort -u)}
mkdir -p "$cache/anim"
for c in $list; do
  [ -s "$cache/anim/$c.fbx" ] || [ -s "$cache/npz/$c.npz" ] && continue
  ( for d in static xy xyz; do curl -sfL --retry 3 -m 60 -o "$cache/anim/$c.fbx" "$raw/all_animations_max_motextr_$d/$c.max.fbx" && break; done; [ -s "$cache/anim/$c.fbx" ] || echo "missing $c" ) &
done; wait
for i in 0 1 2; do blender -b --python "$here/sample.py" -- "$cache" $i 3 >/dev/null 2>&1 & done; wait
