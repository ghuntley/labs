#!/bin/sh
# Tools for the Earth set builder, on top of tests/blindsight/core/setup.sh and tests/blindsight/light/setup.sh.
set -e
HERE=$(cd "$(dirname "$0")" && pwd); L=${EARTH_LIB:-/tmp/v2}; mkdir -p "$L"
sh "$HERE/../light/setup.sh"
/tmp/bsenv/venv/bin/python -c 'import mapbox_earcut' 2>/dev/null || /tmp/bsenv/venv/bin/pip install -q mapbox-earcut
if [ ! -f "$L/libmeshopt.so" ]; then
  curl -fsSL https://github.com/zeux/meshoptimizer/archive/refs/tags/v0.22.tar.gz | tar xz -C "$L"
  g++ -O3 -shared -fPIC "$L"/meshoptimizer-0.22/src/*.cpp -o "$L/libmeshopt.so"
fi
