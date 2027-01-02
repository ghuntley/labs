#!/bin/sh
# Prepares the tools the baked props are built with, outside the repository.
#   sh setup.sh && export PATH=/tmp/dcprops/bin:$PATH
set -e
SRC=${PROPS_SRC:-/tmp/dcprops}
HERE=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$SRC/bin"
[ -n "$(ls "$SRC"/py/xatlas* 2>/dev/null)" ] || pip install -q --target "$SRC/py" numpy scipy pillow xatlas scikit-image
if [ ! -d "$SRC/mo" ]; then
  git init -q "$SRC/mo" && git -C "$SRC/mo" fetch -q --depth 1 https://github.com/zeux/meshoptimizer.git f098fa617d9e063e47b1729a05bd15ba6e1db9e7 && git -C "$SRC/mo" checkout -q FETCH_HEAD
fi
g++ -O3 -march=native -shared -fPIC -std=c++17 -pthread -I"$SRC/mo/src" "$HERE/baker.cpp" "$SRC"/mo/src/*.cpp -o "$SRC/baker.so"
printf '#!/bin/sh\nPYTHONPATH=%s/py PYTHONDONTWRITEBYTECODE=1 exec python3 "$@"\n' "$SRC" > "$SRC/bin/py"
chmod +x "$SRC/bin/py"
