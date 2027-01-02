#!/bin/sh
# Installs what the craft pipeline needs beyond tests/blindsight/core/setup.sh:
# Embree 4 and meshoptimizer, with the ray tracer and simplifier from tests/neuromancer/art/world.
#   sh tests/blindsight/craft/setup.sh
set -e
HERE=$(cd "$(dirname "$0")" && pwd); L=${NM_LIB:-/tmp/v2}; mkdir -p "$L"
"${BS_HOME:-/tmp/bsenv}/venv/bin/pip" install -q mapbox-earcut
cd "$L"
if [ ! -d embree ]; then
  mkdir embree; curl -sL https://github.com/RenderKit/embree/releases/download/v4.3.3/embree-4.3.3.x86_64.linux.tar.gz | tar xz -C embree
  [ -d embree/lib64 ] || ln -s lib embree/lib64
fi
if [ ! -d meshoptimizer-0.22 ]; then
  curl -sL https://github.com/zeux/meshoptimizer/archive/refs/tags/v0.22.tar.gz | tar xz
fi
[ -f libbake.so ] && [ -f libmeshopt.so ] || OUT=$L EMBREE=$L/embree MESHOPT=$L/meshoptimizer-0.22 sh "$HERE/../../neuromancer/art/world/build.sh"
echo ready
