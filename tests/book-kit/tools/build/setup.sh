#!/bin/sh
# Installs what the build toolkit needs under /tmp/kit, on top of tools/setup.sh. Safe to rerun.
set -e
K=${KIT_HOME:-/tmp/kit}; HERE=$(cd "$(dirname "$0")" && pwd); KIT=$(cd "$HERE/../.." && pwd)
if [ ! -x "$K/venv/bin/python" ] || [ ! -x "$K/venv/bin/pip" ]; then
  rm -rf "$K/venv"; sudo apt-get install -y -q python3-venv >/dev/null 2>&1 || { sudo apt-get update -q >/dev/null; sudo apt-get install -y -q python3-venv >/dev/null; }
fi
sh "$KIT/tools/setup.sh" >/dev/null
"$K/venv/bin/python" -c "import xatlas, mapbox_earcut, shapely, manifold3d" 2>/dev/null || "$K/venv/bin/pip" install -q xatlas mapbox-earcut shapely manifold3d trimesh
N=$K/native/build; mkdir -p "$N"
fetch() { # name url
  [ -d "$N/$1" ] && return 0
  T=$(mktemp -d -p "$N"); curl -fsSL "$2" | tar xz -C "$T"
  if [ -d "$T/include" ]; then mv "$T" "$N/$1"; else mv "$T"/* "$N/$1"; rmdir "$T"; fi
}
fetch embree https://github.com/RenderKit/embree/releases/download/v4.3.3/embree-4.3.3.x86_64.linux.tar.gz
fetch oidn https://github.com/RenderKit/oidn/releases/download/v2.3.1/oidn-2.3.1.x86_64.linux.tar.gz
SRC=$KIT/py/build/native/trace.cpp
if [ ! -f "$N/libtrace.so" ] || [ "$SRC" -nt "$N/libtrace.so" ]; then
  g++ -O3 -march=native -fopenmp -shared -fPIC "$SRC" -I"$N/embree/include" -L"$N/embree/lib" -lembree4 -Wl,-rpath,"$N/embree/lib" -o "$N/libtrace.so.$$" && mv "$N/libtrace.so.$$" "$N/libtrace.so"
fi
PYTHONPATH=$KIT/py "$K/venv/bin/python" -c "import kitgeo; kitgeo.lib()"
echo "build ready: export PATH=$K/venv/bin:\$PATH PYTHONPATH=$KIT/py"
