#!/bin/sh
# Prepares a Debian-like machine for the art pipeline. Afterwards use $NM_LIB/env/bin/python.
#   sh tests/neuromancer/art/setup.sh [seed.tar.gz] [generated-art.zip]
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
LIB=${NM_LIB:-/tmp/v2}; WORK=${NM_WORK:-/tmp/w}; SRC=${NM_SRC:-/tmp/src}
mkdir -p "$LIB" "$WORK" "$SRC/gen"
command -v g++ >/dev/null && [ -f /usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc ] || { sudo apt-get update -qq; sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq g++ fonts-noto-cjk fonts-noto-cjk-extra unzip curl python3-venv >/dev/null; }
[ -f /usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc ] || sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq fonts-noto-cjk-extra >/dev/null
PKGS="numpy scipy pillow numba opencv-python-headless xatlas mapbox-earcut"
if [ ! -x "$LIB/env/bin/python" ]; then
  if command -v uv >/dev/null; then uv venv -q "$LIB/env" && uv pip install -q -p "$LIB/env/bin/python" $PKGS
  else python3 -m venv "$LIB/env" && "$LIB/env/bin/pip" install -q $PKGS; fi
fi
get() { [ -d "$LIB/$1" ] || { curl -fsSL "$2" | tar xz -C "$LIB"; mv "$LIB/$3" "$LIB/$1"; }; }
get embree https://github.com/RenderKit/embree/releases/download/v4.5.0/embree-4.5.0.x86_64.linux.tar.gz embree-4.5.0.x86_64.linux
get oidn https://github.com/RenderKit/oidn/releases/download/v2.5.1/oidn-2.5.1.x86_64.linux.tar.gz oidn-2.5.1.x86_64.linux
[ -d "$LIB/meshoptimizer-0.22" ] || curl -fsSL https://github.com/zeux/meshoptimizer/archive/refs/tags/v0.22.tar.gz | tar xz -C "$LIB"
EMBREE=$LIB/embree MESHOPT=$LIB/meshoptimizer-0.22 OUT=$LIB sh "$HERE/world/build.sh"
[ -n "$1" ] && { tar xzf "$1" -C "$WORK"; NM_WORK=$WORK "$LIB/env/bin/python" "$HERE/world/seed.py"; }
[ -n "$2" ] && unzip -qo "$2" -d "$SRC/gen"
[ -d "$LIB/node_modules/playwright-core" ] || (cd "$LIB" && npm install -s playwright-core)
echo "ready: $LIB/env/bin/python, NODE_PATH=$LIB/node_modules"
