#!/bin/sh
# Fetches Embree 4 (Apache-2.0) and builds the baker. BAKE_HOME holds the downloads and the library.
set -e
cd "$(dirname "$0")"
H=${BAKE_HOME:-/tmp/sb-bake}; mkdir -p "$H"
if [ ! -f "$H/embree/libembree4.so" ] && [ ! -f "$H/embree/lib64/libembree4.so" ]; then
  mkdir -p "$H/embree"
  curl -fsSL https://github.com/RenderKit/embree/releases/download/v4.4.0/embree-4.4.0.x86_64.linux.tar.gz | tar xz -C "$H/embree"
fi
E=$H/embree
if [ -d "$E/include" ]; then I=$E/include; L=$E/lib64; else I=$E; L=$E; fi
if [ ! -f "$H/libbake.so" ] || [ bake.cpp -nt "$H/libbake.so" ]; then
  g++ -O3 -fopenmp -shared -fPIC bake.cpp -I"$I" -L"$L" -lembree4 -Wl,-rpath,"$L" -o "$H/libbake.so"
fi
echo "$H/libbake.so"
