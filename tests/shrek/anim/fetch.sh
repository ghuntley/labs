#!/bin/sh
# Downloads the source motion for build.py into <cache dir>.
#   sh tests/shrek/anim/fetch.sh /tmp/mocap
#   blender -b --python tests/shrek/anim/sample.py -- /tmp/mocap
#   python3 tests/shrek/anim/build.py /tmp/mocap
set -e
cache=${1:-/tmp/mocap}; here=$(dirname "$0")
mkdir -p "$cache/anim" "$cache/rb"
raw=https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/Assets
get() { [ -s "$2" ] || curl -sfL --retry 4 -o "$2" "$1"; }
for i in 1 2; do get "https://cdn.jsdelivr.net/npm/metaverse-avatar@0.1.2/anims/UAL${i}_Standard.glb" "$cache/UAL${i}_Standard.glb"; done
for a in Male_Adult_12 Female_Adult_07; do get "$raw/Avatars/Adults/$a/Export/${a}_facial.fbx" "$cache/rb/$a.fbx"; done
for c in $(grep -oE "'[mf]_[a-z0-9_-]+'" "$here/build.py" | tr -d "'" | sort -u); do
  for d in static xy xyz; do get "$raw/Animations/all_animations_max_motextr_$d/$c.max.fbx" "$cache/anim/$c.fbx" && break; done
  [ -s "$cache/anim/$c.fbx" ] || { echo "missing $c"; exit 1; }
done
