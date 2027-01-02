#!/bin/sh
# Fetches Embree 4 and builds the tracer into $BAKE_HOME (default /tmp/bake/lib).
set -e
H=${BAKE_HOME:-/tmp/bake/lib}; D=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$H"
if [ ! -d "$H/include/embree4" ]; then
  curl -fsSL -o "$H/embree.tgz" https://github.com/RenderKit/embree/releases/download/v4.5.0/embree-4.5.0.x86_64.linux.tar.gz
  echo "b21b8062f30cef8d568225a5bda97119702d68fe4c458b8b0f517bda8c6bcf64  $H/embree.tgz" | sha256sum -c --quiet
  tar xzf "$H/embree.tgz" -C "$H"; rm "$H/embree.tgz"
fi
g++ -O3 -march=native -fopenmp -shared -fPIC -std=c++17 "$D/trace.cpp" -I"$H/include" -L"$H/lib64" -lembree4 -Wl,-rpath,"$H/lib64" -o "$H/libtrace.so"
