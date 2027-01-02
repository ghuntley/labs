#!/bin/sh
# Installs the light baker's native parts under $KIT_HOME/native: Embree 4, Open Image Denoise 2,
# meshoptimizer, xatlas, and builds libkitbake.so. Safe to rerun; rerun after editing bake.cpp.
set -e
HERE=$(cd "$(dirname "$0")" && pwd); KIT=$(cd "$HERE/../.." && pwd)
K=${KIT_HOME:-/tmp/kit}; N=$K/native; mkdir -p "$N"
EMBREE_V=4.5.0; OIDN_V=2.5.1

if [ ! -x "$K/venv/bin/pip" ]; then
  if ! python3 -c 'import ensurepip' 2>/dev/null; then sudo apt-get update -q >/dev/null; sudo apt-get install -y -q python3-venv >/dev/null; fi
  rm -rf "${K:?}/venv"
fi
sh "$KIT/tools/setup.sh" >/dev/null
"$K/venv/bin/python" -c 'import xatlas' 2>/dev/null || "$K/venv/bin/pip" install -q xatlas
command -v g++ >/dev/null || { sudo apt-get update -q >/dev/null; sudo apt-get install -y -q g++ >/dev/null; }

if [ ! -f "$N/embree/lib64/libembree4.so" ]; then
  echo "fetching Embree $EMBREE_V"; mkdir -p "$N/embree"
  curl -fsSL "https://github.com/RenderKit/embree/releases/download/v$EMBREE_V/embree-$EMBREE_V.x86_64.linux.tar.gz" | tar xz -C "$N/embree" --wildcards '*include/*' '*lib64/*'
fi
if [ ! -f "$N/oidn/lib/libOpenImageDenoise.so.2" ]; then
  echo "fetching Open Image Denoise $OIDN_V"; mkdir -p "$N/oidn"
  curl -fsSL "https://github.com/RenderKit/oidn/releases/download/v$OIDN_V/oidn-$OIDN_V.x86_64.linux.tar.gz" | tar xz -C "$N/oidn" --strip-components=1 --wildcards '*/lib/*'
fi
KIT_HOME=$K "$K/venv/bin/python" "$KIT/py/kitgeo.py" >/dev/null

SRC=$KIT/py/light/bake.cpp
if [ ! -f "$N/libkitbake.so" ] || [ "$SRC" -nt "$N/libkitbake.so" ]; then
  echo "building libkitbake.so"
  g++ -O3 -march=native -fopenmp -shared -fPIC -std=c++17 "$SRC" -I"$N/embree/include" -L"$N/embree/lib64" -lembree4 -Wl,-rpath,"$N/embree/lib64" -o "$N/libkitbake.so.$$"
  mv "$N/libkitbake.so.$$" "$N/libkitbake.so"
fi
echo "light baker ready: export PATH=$K/venv/bin:\$PATH PYTHONPATH=$KIT/py"
