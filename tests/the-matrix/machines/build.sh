#!/bin/sh
# Rebuilds games/the-matrix/assets/machines. Needs Blender, gcc, node, and Python with numpy and Pillow.
# Scanned surfaces are downloaded once into $MX_SCANS (see scans.py).
#   sh tests/the-matrix/machines/build.sh [tentacle sentinel ...]
set -e
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
[ -d /tmp/gt/node_modules/meshoptimizer ] || [ -n "$MESHOPT" ] || npm i --prefix /tmp/gt meshoptimizer
[ $# -gt 0 ] || set -- detail plating tentacle sentinel neb
for m in "$@"; do
  case $m in
    tentacle|detail|plating) "${PYTHON:-python3}" "build_$m.py" ;;
    *) "${BLENDER:-blender}" -b --python-exit-code 1 --python "build_$m.py" ;;
  esac
done
