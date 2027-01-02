#!/bin/sh
# Rebuild act 3 assets:  sh tests/shrek-2/ball/build.sh [court moat ...]
set -e
cd "$(dirname "$0")/../../.."
D=tests/shrek-2/ball
[ -d "${GT:-/tmp/gt}/node_modules/@gltf-transform" ] || npm i --prefix "${GT:-/tmp/gt}" @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
[ -f /tmp/bal-tex/clock.png ] || python3 $D/paint.py
# Scanned sources are fetched once into ${S2_SRC:-/tmp/src}; `build.sh scans` repacks them.
[ "${1:-}" = scans ] && { python3 $D/scanpack.py; shift; [ $# = 0 ] && exit 0; }
[ -d "${S2_SRC:-/tmp/src}/phm" ] || python3 $D/scanpack.py fetch
node $D/dump.mjs
for n in ${*:-court moat isle cell bakery tower road props}; do
  blender -b --python-exit-code 1 --python $D/build_$n.py > /tmp/bal-$n.log 2>&1 || { tail -20 /tmp/bal-$n.log; exit 1; }
  grep -E 'triangles|\[ball\]' /tmp/bal-$n.log
done
