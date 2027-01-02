#!/bin/sh
# Installs what the attire tools need.  sh tools/attire/setup.sh [scans] [mh]
#   scans  fetch the CC0 fabric scans used for weave detail
#   mh     fetch MakeHuman sources for the stand-in bodies
set -e
D=$(cd "$(dirname "$0")/../.." && pwd)
sh "$D/tools/setup.sh"
K=${KIT_HOME:-/tmp/kit}
"$K/venv/bin/python" -c 'import trimesh, embreex, pyacvd, skimage, xatlas' 2>/dev/null || "$K/venv/bin/pip" install -q trimesh embreex rtree pyvista pyacvd scikit-image xatlas networkx
export PATH=$K/venv/bin:$PATH PYTHONPATH=$D/py
[ -f "$K/lib/cast/bodies/base_m.body.bin" ] || sh "$D/tools/cast/fetch.sh" || echo "cast bodies unavailable; stand-in bodies need: setup.sh mh"
mkdir -p "$K/lib/attire-dev"
for a in "$@"; do
  case $a in
    scans) python -m attire.sources ;;
    mh) python -c 'from attire import sources; sources.makehuman()'; python -m attire.devbody m f ;;
  esac
done
python -c 'from attire import devbody, sources
import os
for n in sources.HDRI:
    if not os.path.exists(devbody.HOME + "/lib/attire-dev/" + n + ".bin"): devbody.export_env(n)' || echo "HDRIs unavailable"
echo "attire ready: export PATH=$K/venv/bin:\$PATH PYTHONPATH=$D/py"
