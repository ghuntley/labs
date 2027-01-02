#!/bin/sh
# Rebuild finale assets. Needs Blender, Python with numpy, Pillow and scipy, and meshoptimizer
# (npm i --prefix /tmp/gt meshoptimizer). Scans are fetched from Poly Haven into $PH_CACHE (/tmp/ph/dl).
#   sh tests/the-matrix/finale/art/build.sh            everything
#   sh tests/the-matrix/finale/art/build.sh hotel city  only those models
set -e
cd "$(dirname "$0")/../../../.."
A=tests/the-matrix/finale/art
if [ $# -eq 0 ]; then
  for t in tex_machines tex_atlas tex_atlas_maps tex_walls tex_street tex_city tex_world tex_detail tex_subway; do python3 $A/$t.py; done
  set -- neb sentinel sewer hotel subway street tenement city
fi
for m in "$@"; do blender -b --python-exit-code 1 --python $A/$m.py; done
python3 $A/credits.py
