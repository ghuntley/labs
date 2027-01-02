#!/bin/sh
# Tools for the ship pipeline: the light baker, mapbox-earcut and meshoptimizer.
set -e
HERE=$(cd "$(dirname "$0")" && pwd); H=${SHIP_LIB:-/tmp/v2}; mkdir -p "$H"
sh "$HERE/../light/setup.sh"
. "${BS_HOME:-/tmp/bsenv}/env.sh"
python -c 'import mapbox_earcut' 2>/dev/null || pip install -q mapbox-earcut
[ -d "$H/meshoptimizer-0.22" ] || curl -fsSL https://github.com/zeux/meshoptimizer/archive/refs/tags/v0.22.tar.gz | tar xz -C "$H"
[ -f "$H/libmeshopt.so" ] || g++ -O3 -shared -fPIC "$H"/meshoptimizer-0.22/src/*.cpp -o "$H/libmeshopt.so"
echo "ship tools ready"
