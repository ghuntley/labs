#!/bin/sh
# Installs the motion generator that gen.py drives (CPU build, about 6 GB). Only needed to make new takes;
# the takes in use are kept in takes.bin. Adapted from tests/the-matrix/anim/gen/setup.sh.
#   KIMODO=/tmp/kimodo sh tests/spaceballs/anim/gen/setup.sh
set -e
K=${KIMODO:-/tmp/kimodo}
mkdir -p "$K/ckpt"
export HF_HOME="$K/hf"
if command -v uv >/dev/null; then
  [ -x "$K/venv/bin/python" ] || uv venv -q --python 3.12 "$K/venv"
  PIP="env VIRTUAL_ENV=$K/venv uv pip install -q"
else
  [ -x "$K/venv/bin/pip" ] || python3 -m venv "$K/venv"
  PIP="$K/venv/bin/pip install -q"
fi
$PIP --index-url https://download.pytorch.org/whl/cpu torch==2.7.1
$PIP hydra-core omegaconf numpy scipy "transformers==5.1.0" peft einops tqdm packaging pydantic safetensors "huggingface_hub>=1.0" accelerate pyyaml pillow "vector-quantize-pytorch<1.26" "gradio_client>=2.0"
[ -d "$K/kimodo" ] || git clone -q --depth 1 https://github.com/nv-tlabs/kimodo "$K/kimodo"
[ -d "$K/ardy" ] || git clone -q --depth 1 https://github.com/nv-tlabs/ardy "$K/ardy"
HF="$K/venv/bin/hf"
for m in ARDY-SOMA-RP-30FPS-Horizon60 TMR-SOMA-RP-v1; do
  [ -f "$K/ckpt/$m/config.yaml" ] || $HF download "nvidia/$m" --local-dir "$K/ckpt/$m"
done
[ -f "$K/qwen/config.json" ] || $HF download ubaada/kimodo-qwen3-0.6b-adapter --local-dir "$K/qwen" --exclude "assets/*"
$HF download Qwen/Qwen3-Embedding-0.6B
echo "ready: $K/venv/bin/python tests/spaceballs/anim/gen/gen.py"
