#!/bin/sh
# Installs the art toolchain under $GR_HOME (default /tmp/gr): Python, Embree 4, Open Image Denoise,
# meshoptimizer, the light baker and the Node tools for capture and packing. Safe to rerun.
#   sh tests/gravitys-rainbow/art/pipe/setup.sh && export PATH=/tmp/gr/venv/bin:$PATH
set -e
H=${GR_HOME:-/tmp/gr}; D=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$H/src" "$H/work" "$H/bin"; cd "$H"
export PATH=$H/bin:$PATH
if [ ! -x venv/bin/python ] || [ ! -f venv/ok ]; then
  command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$H/bin" UV_NO_MODIFY_PATH=1 sh >/dev/null 2>&1
  uv venv -q --allow-existing -p 3.12 venv
  VIRTUAL_ENV=$H/venv uv pip install -q numpy scipy pillow numba opencv-python-headless xatlas mapbox-earcut trimesh scikit-image
  touch venv/ok
fi
[ -d node_modules/three ] || npm i --silent --prefix "$H" three@0.188.0 three-mesh-bvh@0.10.1 meshoptimizer@1.3.0 playwright-core esbuild @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions sharp
[ -d embree ] || { curl -fsSL --retry 4 https://github.com/RenderKit/embree/releases/download/v4.4.0/embree-4.4.0.x86_64.linux.tar.gz -o e.tgz; mkdir embree; tar xzf e.tgz -C embree; rm e.tgz; }
[ -d oidn ] || { curl -fsSL --retry 4 https://github.com/RenderKit/oidn/releases/download/v2.3.3/oidn-2.3.3.x86_64.linux.tar.gz | tar xz; mv oidn-2.3.3.x86_64.linux oidn; }
[ -d meshoptimizer ] || { curl -fsSL --retry 4 https://github.com/zeux/meshoptimizer/archive/refs/tags/v0.22.tar.gz | tar xz; mv meshoptimizer-0.22 meshoptimizer; }
[ -f libmeshopt.so ] || g++ -O3 -shared -fPIC meshoptimizer/src/*.cpp -o libmeshopt.so
if [ ! -f libbake.so ] || [ "$D/bake.cpp" -nt libbake.so ]; then
  L=$H/embree/lib; [ -d "$L" ] || L=$H/embree/lib64
  g++ -O3 -march=native -fopenmp -shared -fPIC "$D/bake.cpp" -I"$H/embree/include" -L"$L" -lembree4 -Wl,-rpath,"$L" -o libbake.so
fi
echo "ready: export PATH=$H/venv/bin:\$PATH"
