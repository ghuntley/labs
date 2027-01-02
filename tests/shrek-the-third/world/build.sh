#!/bin/sh
# Rebuilds the world kit: sh tests/shrek-the-third/world/build.sh [names or groups...]
# Needs Blender 4+, python3 with numpy, scipy and pillow, and `npm i --prefix /tmp/pw meshoptimizer`.
set -e
D=$(dirname "$0"); OUT=${KIT_OUT:-/tmp/kit}; N=${JOBS:-4}
mkdir -p "$OUT"
[ $# -eq 0 ] && rm -f "$OUT"/*.bin "$OUT"/*.json
i=0; pids=""
while [ $i -lt $N ]; do blender -b --python "$D/build.py" -- shard=$i/$N "$@" > "$OUT/log$i.txt" 2>&1 & pids="$pids $!"; i=$((i+1)); done
bad=0; for p in $pids; do wait $p || bad=1; done
cat "$OUT"/log*.txt | grep -E '^KIT .* tris' | sort -k3 -n -r | head -${TOP:-8}
grep -q "^KIT done" "$OUT/log0.txt" || bad=1
if [ $bad = 1 ]; then cat "$OUT"/log*.txt | grep -A14 -E "^FAIL|Error|Traceback" | head -80; exit 1; fi
node "$D/pack.mjs"
