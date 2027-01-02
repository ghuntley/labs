#!/bin/sh
# Fetches and builds the offline tools of the stage pipeline into $SB_LIB (default /tmp/v2).
# Needs g++, curl and uv (or python3 -m venv). Blender is optional but used for booleans and cloth.
set -e
cd "$(dirname "$0")"; HERE=$PWD
LIB=${SB_LIB:-/tmp/v2}; mkdir -p "$LIB"
if [ ! -x "$LIB/py/bin/python" ]; then
  PK="numpy scipy pillow numba opencv-python-headless xatlas mapbox-earcut"
  if command -v uv >/dev/null; then uv venv -p 3.12 "$LIB/py" && uv pip install -p "$LIB/py" $PK
  else python3 -m venv "$LIB/py" && "$LIB/py/bin/pip" install $PK; fi
fi
cd "$LIB"
if [ ! -d embree ]; then mkdir embree; curl -fsSL https://github.com/RenderKit/embree/releases/download/v4.3.3/embree-4.3.3.x86_64.linux.tar.gz | tar xz -C embree; fi
if [ ! -d meshoptimizer-0.22 ]; then curl -fsSL https://github.com/zeux/meshoptimizer/archive/refs/tags/v0.22.tar.gz | tar xz; fi
if [ ! -d oidn ]; then curl -fsSL https://github.com/RenderKit/oidn/releases/download/v2.3.3/oidn-2.3.3.x86_64.linux.tar.gz | tar xz && mv oidn-2.3.3.x86_64.linux oidn; fi
EL="$LIB/embree/lib"; [ -d "$EL" ] || EL="$LIB/embree/lib64"
[ "$LIB/libbake.so" -nt "$HERE/bake.cpp" ] || g++ -O3 -march=native -fopenmp -shared -fPIC "$HERE/bake.cpp" -I"$LIB/embree/include" -L"$EL" -lembree4 -Wl,-rpath,"$EL" -o "$LIB/libbake.so"
[ -f "$LIB/libmeshopt.so" ] || g++ -O3 -shared -fPIC "$LIB"/meshoptimizer-0.22/src/*.cpp -o "$LIB/libmeshopt.so"
echo "ready: $LIB/py/bin/python build.py <set>"
