#!/bin/sh
# Rebuild act 3 assets. Needs Blender 5.x, node, gltfpack (npm i --prefix /tmp/pw gltfpack, or set GLTFPACK)
# and python3 with numpy and pillow (for textures; set PYTHONPATH so Blender finds pillow too).
#   sh tests/the-matrix/betrayal/build/build.sh [target ...]     (no args: everything)
# Targets: a set (alley drive tenement oracle stairs eighth walls streets tvshop), kit-<area>, tex-<area>, damage,
# or an area name (city home hotel cavity shop) for its textures, kit and sets. FLAGS=--fast skips the bake.
set -e
cd "$(dirname "$0")"
W=${WORK:-/tmp/btr}
node dump.mjs "$W"
area() { case $1 in city) echo "tex-city kit-city alley drive tenement streets";; home) echo "tex-home kit-home oracle";; hotel) echo "tex-hotel kit-hotel stairs eighth";; cavity) echo "tex-cavity kit-cavity walls";; shop) echo "tex-shop kit-shop tvshop";; *) echo "$1";; esac; }
if [ $# -eq 0 ]; then python3 textures.py; python3 marks.py; PYTHONDONTWRITEBYTECODE=1 python3 damage.py; set -- city home hotel cavity shop; fi
T=""; for a in "$@"; do T="$T $(area "$a")"; done
M=""
for a in $T; do
  case $a in damage) PYTHONDONTWRITEBYTECODE=1 python3 damage.py;; tex-*) n=${a#tex-}; if [ -f "areas/${n}_tex.py" ]; then PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="$PWD${PYTHONPATH:+:$PYTHONPATH}" python3 -c "import runpy, texlib; runpy.run_path('areas/${n}_tex.py', run_name='__main__'); texlib.done('tex-$n')"; fi;; *) M="$M $a";; esac
done
[ -z "$M" ] && exit 0
export W
printf '%s\n' $M | xargs -P "${JOBS:-3}" -I{} sh -c 'blender -b --python-exit-code 1 --python build.py -- {} "$W" $FLAGS > "$W/{}.log" 2>&1 || { tail -25 "$W/{}.log"; exit 1; }; grep -E "BUILD|MISSING|packed|ATLAS|WARN" "$W/{}.log"'
