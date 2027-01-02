#!/bin/sh
# Fetches Embree 4 and Open Image Denoise 2 and builds the path tracer. Safe to rerun.
#   sh tests/blindsight/light/setup.sh      then: . /tmp/bsenv/env.sh
set -e
HERE=$(cd "$(dirname "$0")" && pwd); H=${BS_LIGHT:-/tmp/bslight}; mkdir -p "$H"
[ -f "${BS_HOME:-/tmp/bsenv}/env.sh" ] || sh "$HERE/../core/setup.sh"
command -v g++ >/dev/null || { sudo apt-get update -q >/dev/null; sudo apt-get install -y -q g++ >/dev/null; }
get() { # url dir strip
  [ -d "$H/$2" ] && return 0
  curl -fsSL --retry 4 -o "$H/$2.tgz" "$1"; mkdir -p "$H/$2.tmp"; tar xzf "$H/$2.tgz" -C "$H/$2.tmp" --strip-components=$3
  mv "$H/$2.tmp" "$H/$2"; rm "$H/$2.tgz"
}
get https://github.com/RenderKit/embree/releases/download/v4.3.3/embree-4.3.3.x86_64.linux.tar.gz embree 0
get https://github.com/RenderKit/oidn/releases/download/v2.3.1/oidn-2.3.1.x86_64.linux.tar.gz oidn 1
L="$H/embree/lib64"; [ -d "$L" ] || L="$H/embree/lib"
if [ ! -f "$H/libbstrace.so" ] || [ "$HERE/trace.cpp" -nt "$H/libbstrace.so" ]; then
  g++ -O3 -march=native -fopenmp -shared -fPIC "$HERE/trace.cpp" -I"$H/embree/include" -L"$L" -lembree4 -Wl,-rpath,"$L" -o "$H/libbstrace.so.$$"
  mv "$H/libbstrace.so.$$" "$H/libbstrace.so"
fi
echo "baker ready in $H"
