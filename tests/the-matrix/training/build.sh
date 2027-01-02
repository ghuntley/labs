#!/bin/sh
# Rebuild training assets: sh tests/the-matrix/training/build.sh [core dojo ...]   (default: all)
cd "$(dirname "$0")"
[ -d /tmp/gp/node_modules/meshoptimizer ] || npm i --prefix /tmp/gp meshoptimizer >/dev/null
list="$*"; [ -z "$list" ] && list=$(ls build_*.py | sed 's/build_//;s/.py//')
for b in $list; do
  blender -b --factory-startup --python-exit-code 1 -P "build_$b.py" > "/tmp/build_$b.log" 2>&1 || { tail -20 "/tmp/build_$b.log"; exit 1; }
  grep 'unique tris' "/tmp/build_$b.log"
  for f in $(sed -n 's/^exported \(.*\.glb\) .*/\1/p' "/tmp/build_$b.log"); do node pack.mjs "$f"; done
done
python3 scans.py --sync || echo 'scans.py needs numpy, scipy and pillow'
for b in $list; do
  if grep -q "^    '$b': (" scanprops.py; then python3 scanprops.py "$b" || echo 'scanprops.py needs numpy and pillow'; fi
  if grep -q "^def $b(" art.py; then python3 art.py "$b" || echo 'art.py needs numpy, scipy and pillow'; fi
done
node occluders.mjs >/dev/null
