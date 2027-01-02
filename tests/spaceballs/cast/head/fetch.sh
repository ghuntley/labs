#!/bin/sh
# Fetches what the head builder needs into <cache dir>: Google GNM (Apache-2.0) and CharMorph Vitruvian (CC0).
#   sh tests/spaceballs/cast/head/fetch.sh /tmp/c
# Then, in a Python 3.12 environment with GNM installed (pip install -e "<cache>/gnm[all]" numba):
#   export CAST_CACHE=/tmp/c GNM_CACHE_DIR=/tmp/c/gnmcache
#   npm i --prefix /tmp/pw meshoptimizer
#   python detect.py portraits/*.jpg      # only for portraits without a .npz beside them
#   python build.py
set -e
cache=$1; [ -n "$cache" ] || { echo "usage: sh $0 <cache dir>"; exit 1; }
mkdir -p "$cache/gnmcache/v4_0"; cache=$(cd "$cache" && pwd); here=$(cd "$(dirname "$0")" && pwd)
[ -d "$cache/gnm" ] || git clone https://github.com/google/GNM "$cache/gnm"
for m in gnm_head gnm_openxr_head; do
  [ -s "$cache/gnmcache/v4_0/$m.npz" ] || curl -sfL --retry 4 -o "$cache/gnmcache/v4_0/$m.npz" "https://huggingface.co/google/gnm-v4/resolve/main/v4_0/$m.npz"
done
if [ ! -d "$cache/vit" ]; then GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 https://github.com/Upliner/CharMorph-Vitruvian "$cache/vit"; fi
if [ "$(wc -c < "$cache/vit/char.blend")" -lt 10000 ]; then curl -sfL --retry 4 -o "$cache/vit/char.blend" https://media.githubusercontent.com/media/Upliner/CharMorph-Vitruvian/main/char.blend; fi
[ -s "$cache/vit/mesh.npz" ] || blender -b "$cache/vit/char.blend" --python "$here/vit_extract.py" -- "$cache/vit"
