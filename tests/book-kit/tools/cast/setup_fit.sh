#!/bin/sh
# Environment for tools/cast/fit_portrait.py (GNM Head Prediction, Apache-2.0). Only needed to add new portrait identities.
set -e
K=${KIT_HOME:-/tmp/kit}; S=${CAST_SRC:-$K/src/cast}; REV=aa3c1150a8b0ab75304cd8784a840accb5a47f0c
mkdir -p "$S"
if [ ! -d "$S/gnm" ]; then git clone -q https://github.com/google/GNM "$S/gnm" && git -C "$S/gnm" checkout -q $REV; fi
[ -x "$K/gnmenv/bin/python" ] || python3 -m venv "$K/gnmenv"
"$K/gnmenv/bin/pip" install -q absl-py "etils[epath]" imageio immutabledict importlib_resources jaxtyping numpy opencv-python-headless opt-einsum rtree scipy tqdm trimesh typeguard==2.13.3 typing_extensions ai-edge-litert chex einops jax matplotlib mediapy "optax>=0.2.4" pillow pygltflib numba
"$K/gnmenv/bin/pip" install -q --no-deps -e "$S/gnm"
echo "ready: $K/gnmenv/bin/python"
