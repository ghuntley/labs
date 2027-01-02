#!/bin/bash
# Fetches the sources the character pipeline builds from, and makes a Python environment for it.
#   bash fetch.sh [SRC=/tmp/src] [ENV=/tmp/env]
# Google GNM (Apache-2.0): statistical head and body, OpenXR expressions, landmark and mesh regressors.
set -e
SRC=${1:-/tmp/src}; ENV=${2:-/tmp/env}
GNM_REV=aa3c1150a8b0ab75304cd8784a840accb5a47f0c
mkdir -p "$SRC/gnmdata"
if [ ! -d "$SRC/gnm/.git" ]; then
  git init -q "$SRC/gnm"; git -C "$SRC/gnm" fetch -q --depth 1 https://github.com/google/GNM "$GNM_REV"; git -C "$SRC/gnm" checkout -q FETCH_HEAD
fi
get() { [ -s "$2" ] || { mkdir -p "$(dirname "$2")"; curl -fL --retry 4 -sS -o "$2.part" "https://huggingface.co/google/$1"; mv "$2.part" "$2"; }; }
for m in gnm_head gnm_openxr_head gnm_body; do get "gnm-v4/resolve/main/v4_0/$m.npz" "$SRC/gnmdata/$m.npz"; done
for m in glr-v4:glr_head_small glr-v4:glr_head_large gmr-v4:gmr_head; do
  for f in metadata.json model.tflite; do get "${m%%:*}/resolve/main/v4_0/tflite/${m##*:}/$f" "$SRC/gnmdata/${m##*:}/$f"; done
done
if [ ! -x "$ENV/bin/python" ]; then
  command -v uv >/dev/null || { curl -LsSf https://astral.sh/uv/install.sh | sh; export PATH="$HOME/.local/bin:$PATH"; }
  uv venv -q -p 3.12 "$ENV"
  VIRTUAL_ENV=$ENV uv pip install -q absl-py etils imageio immutabledict importlib_resources jaxtyping numpy opencv-python-headless opt-einsum \
    rtree scipy tqdm trimesh typeguard==2.13.3 typing_extensions ai-edge-litert chex einops jax matplotlib mediapy "optax>=0.2.4" pillow pygltflib \
    numba xatlas fast-simplification embreex scikit-image
  VIRTUAL_ENV=$ENV uv pip install -q --no-deps -e "$SRC/gnm"
fi
echo "sources in $SRC, python in $ENV"
npm i --prefix /tmp/pw meshoptimizer playwright-core >/dev/null
