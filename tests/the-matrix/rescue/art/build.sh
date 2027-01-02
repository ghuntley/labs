#!/bin/sh
# Rebuild rescue assets. Needs Blender 5.x, node, python3 with numpy/scipy/pillow, and meshoptimizer:
#   npm i --prefix /tmp/gt meshoptimizer
#   sh tests/the-matrix/rescue/art/build.sh [tex] [office lobby ruin shaft roof air heli props racks]
cd "$(dirname "$0")"
[ $# -eq 0 ] && set -- tex office lobby ruin shaft roof air heli props racks
for t in "$@"; do
  if [ "$t" = tex ]; then python3 tex.py || exit 1
  else "${BLENDER:-blender}" -b --python-exit-code 1 --python "$t.py" 2>&1 | grep -E "^==|Error|error|Traceback|line [0-9]" ; fi
done
