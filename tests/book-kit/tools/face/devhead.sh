#!/bin/sh
# Builds the stand-in head used by harness/face.js into /tmp/kit/lib/face. Games use cast figures instead.
#   sh tests/book-kit/tools/face/devhead.sh [m]
set -e
K=$(cd "$(dirname "$0")/../.." && pwd); H=${KIT_HOME:-/tmp/kit}
[ -x "$H/venv/bin/python" ] || sh "$K/tools/setup.sh"
export MX_SRC=${MX_SRC:-$H/src/face}
HF=https://huggingface.co/google/gnm-v4/resolve/main/v4_0
RAW=https://raw.githubusercontent.com/google/GNM/aa3c1150a8b0ab75304cd8784a840accb5a47f0c/gnm/shape/data
get() { [ -s "$MX_SRC/$2" ] || { mkdir -p "$(dirname "$MX_SRC/$2")"; curl -fsSL --retry 4 -o "$MX_SRC/$2.tmp" "$1"; mv "$MX_SRC/$2.tmp" "$MX_SRC/$2"; }; }
for f in gnm_head.npz gnm_openxr_head.npz; do get "$HF/$f" "gnmdata/$f"; done
for f in semantic_sampler/identity_decoder_model.npz semantic_sampler/expression_decoder_model.npz landmarks/head_sparse_68.txt; do get "$RAW/$f" "gnm/gnm/shape/data/$f"; done
exec "$H/venv/bin/python" "$K/py/face/devhead.py" "$@"
