#!/bin/sh
# Downloads the motion capture and the Quaternius libraries that anim.py needs.
# sh tests/spaceballs/anim/fetch.sh <cache dir>
set -e
cache=$1; here=$(dirname "$0")
raw=https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets
get() { [ -s "$2" ] || curl -sfL --retry 3 -o "$2" "$1"; }
for a in Male_Adult_12 Female_Adult_07; do
  mkdir -p "$cache/rb/$a"; get "$raw/Avatars/Adults/$a/Export/${a}_facial.fbx" "$cache/rb/$a/${a}_facial.fbx"
done
mkdir -p "$cache/anim" "$cache/ual"
for c in $(python3 "$here/anim.py" list; python3 "$here/more.py" list); do
  for k in static xy xyz; do get "$raw/Animations/all_animations_max_motextr_$k/$c.max.fbx" "$cache/anim/$c.max.fbx" && break; done
done
for i in 1 2; do get "https://cdn.jsdelivr.net/npm/metaverse-avatar@0.1.2/anims/UAL${i}_Standard.glb" "$cache/ual/ual$i.glb"; done
