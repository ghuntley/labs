#!/bin/sh
# Builds the native helpers used by the world pipeline.
# EMBREE: an unpacked Embree 4 release. MESHOPT: a meshoptimizer checkout. OUT: where libraries go.
cd "$(dirname "$0")"
EMBREE=${EMBREE:-/tmp/v2/embree}; MESHOPT=${MESHOPT:-/tmp/v2/meshoptimizer-0.22}; OUT=${OUT:-/tmp/v2}
g++ -O3 -march=native -fopenmp -shared -fPIC bake.cpp -I"$EMBREE/include" -L"$EMBREE/lib64" -lembree4 -Wl,-rpath,"$EMBREE/lib64" -o "$OUT/libbake.so"
[ -f "$OUT/libmeshopt.so" ] || g++ -O3 -shared -fPIC "$MESHOPT"/src/*.cpp -o "$OUT/libmeshopt.so"
