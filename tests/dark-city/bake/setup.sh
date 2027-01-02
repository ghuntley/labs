#!/bin/bash
# Fetches what the offline baker needs into $BAKE_HOME (default /tmp/dcbake) and builds the tracer.
#   bash tests/dark-city/bake/setup.sh
set -e
cd "$(dirname "$0")"
H=${BAKE_HOME:-/tmp/dcbake}
mkdir -p "$H"
EMBREE=4.5.0; OIDN=2.5.1
fetch() { # url dir
  [ -d "$H/$2" ] && return 0
  curl -fsSL --retry 4 -o "$H/$2.tgz" "$1"
  mkdir -p "$H/$2.tmp"; tar xzf "$H/$2.tgz" -C "$H/$2.tmp"
  if [ -d "$H/$2.tmp/include" ]; then mv "$H/$2.tmp" "$H/$2"; else mv "$H/$2.tmp"/* "$H/$2"; rmdir "$H/$2.tmp"; fi
  rm "$H/$2.tgz"
}
fetch https://github.com/RenderKit/embree/releases/download/v$EMBREE/embree-$EMBREE.x86_64.linux.tar.gz embree &
fetch https://github.com/RenderKit/oidn/releases/download/v$OIDN/oidn-$OIDN.x86_64.linux.tar.gz oidn &
if [ ! -f "$H/env/ok" ]; then
  export PATH=$H/bin:$HOME/.local/bin:$PATH
  command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$H/bin" UV_NO_MODIFY_PATH=1 sh >/dev/null 2>&1
  uv venv -q --allow-existing --python 3.12 "$H/env"
  VIRTUAL_ENV=$H/env uv pip install -q numpy scipy pillow
  touch "$H/env/ok"
fi
[ -d /tmp/pw/node_modules/playwright-core ] || npm i --silent --prefix /tmp/pw playwright-core
wait
E=$H/embree; L=$E/lib64; [ -d "$L" ] || L=$E/lib
if [ -f trace.cpp ] && [ ! "$H/libtrace.so" -nt trace.cpp ]; then
  g++ -O3 -march=native -fopenmp -shared -fPIC -std=c++17 trace.cpp -I"$E/include" -L"$L" -lembree4 -Wl,-rpath,"$L" -o "$H/libtrace.so"
fi
echo "baker ready in $H"
