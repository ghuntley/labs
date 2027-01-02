#!/bin/sh
# Rebuilds the space assets. Needs Blender 4+, g++ with OpenMP, numpy, scipy and Pillow.
#   sh build.sh [model ...]      (no names: everything)
set -e
cd "$(dirname "$0")"
W=${WORK:-/tmp/df/sp}; mkdir -p "$W"
export PYTHONDONTWRITEBYTECODE=1
list=$(python3 -c "
import importlib, os
for m in ('ships','craft','wrecks'):
    if os.path.exists(m+'.py'):
        for n,(f,c) in importlib.import_module(m).REG.items(): print(n+':'+str(c.get('res',2048)))")
if [ $# -eq 0 ]; then
  python3 plating.py; python3 probes.py; python3 flipbooks.py "$W/vol"
  for s in extra_*.py; do if [ -f "$s" ]; then python3 "$s"; fi; done
fi
for e in $list; do
  n=${e%%:*}; r=${e##*:}
  if [ $# -gt 0 ]; then case " $* " in *" $n "*) ;; *) continue;; esac; fi
  blender -b --python bake.py -- "$n" "$W" "$r" > "$W/$n.log" 2>&1 || { cat "$W/$n.log"; exit 1; }
  grep '##' "$W/$n.log" | tail -1
  python3 paint.py "$W" "$n"
done
python3 export.py "$W"
