#!/bin/sh
# Fetches the sources and tools of the cast build. Run after tests/blindsight/core/setup.sh.
#   sh tests/blindsight/cast/fetch.sh && . /tmp/bsenv/env.sh
set -e
. "${BS_HOME:-/tmp/bsenv}/env.sh"
S=$BS_SRC; mkdir -p "$S/gnmdata"; cd "$S"
clone() { [ -d "$1" ] || { git clone -q "$2" "$1" && git -C "$1" checkout -q "$3"; }; }
# Google GNM v4 (Apache-2.0)
clone gnm https://github.com/google/GNM aa3c1150a8b0ab75304cd8784a840accb5a47f0c
for f in gnm_head gnm_openxr_head; do
  [ -s "gnmdata/$f.npz" ] || curl -fsSL --retry 4 -o "gnmdata/$f.npz" "https://huggingface.co/google/gnm-v4/resolve/main/v4_0/$f.npz"
done
# TrueGaze UV lookup between MakeHuman and GNM (Apache-2.0)
mkdir -p truegaze/assets
[ -s truegaze/assets/skin_transfer.npz ] || curl -fsSL --retry 4 -o truegaze/assets/skin_transfer.npz \
  https://raw.githubusercontent.com/akshat333-debug/TrueGaze/99e98bf85cfd74795e6e047ab49c6ff42c21469e/assets/skin_transfer.npz
# MPFB2 data and MakeHuman asset packs (CC0)
clone mpfb2 https://github.com/makehumancommunity/mpfb2 9c4e3d58dda3e4b300818143049d997345bae2f9
B=https://files.makehumancommunity.org
get() { [ -d "$1" ] && return 0; curl -fsSL --retry 4 -o "$1.zip" "$2" && mkdir -p "$1.tmp" && unzip -q -o "$1.zip" -d "$1.tmp" && mv "$1.tmp" "$1" && rm "$1.zip"; }
get makehuman_system_assets_cc0 $B/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip &
for p in suits01 pants01 shoes01; do get $p $B/asset_packs/$p/${p}_cc0.zip & done

wait
pip install -q absl-py etils imageio immutabledict importlib_resources jaxtyping opt-einsum rtree tqdm typeguard==2.13.3 typing_extensions \
  ai-edge-litert chex einops jax matplotlib mediapy optax pygltflib
pip install -q --no-deps -e "$S/gnm"
npm i --silent --prefix /tmp/pw meshoptimizer@1.3.0
echo "cast sources ready in $S"
