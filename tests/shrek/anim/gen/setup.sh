#!/bin/sh
# Installs the motion generators used by gen/worker.py (CPU build, about 6 GB).
#   KIMODO=/tmp/kimodo sh tests/shrek/anim/gen/setup.sh
# Only needed to generate new takes; chosen takes are kept in gen/takes.bin.
set -e
K=${KIMODO:-/tmp/kimodo}
mkdir -p "$K/ckpt"
export HF_HOME="$K/hf"
UV=$(command -v uv || echo /tmp/hv/bin/uv)
[ -x "$K/venv/bin/python" ] || $UV venv -q -p 3.12 "$K/venv"
PIP="$UV pip install -q -p $K/venv/bin/python"
$PIP --index-url https://download.pytorch.org/whl/cpu torch==2.7.1
$PIP hydra-core omegaconf numpy scipy "transformers==5.1.0" peft einops tqdm packaging pydantic safetensors "huggingface_hub>=1.0" accelerate pyyaml pillow "vector-quantize-pytorch<1.26"
[ -d "$K/kimodo" ] || git clone -q --depth 1 https://github.com/nv-tlabs/kimodo "$K/kimodo"
[ -d "$K/ardy" ] || git clone -q --depth 1 https://github.com/nv-tlabs/ardy "$K/ardy"
HF="$K/venv/bin/hf"
for m in ARDY-SOMA-RP-30FPS-Horizon60 Kimodo-SOMA-RP-v1.2 TMR-SOMA-RP-v1; do
  [ -f "$K/ckpt/$m/config.yaml" ] || $HF download "nvidia/$m" --local-dir "$K/ckpt/$m"
done
[ -f "$K/qwen/config.json" ] || $HF download ubaada/kimodo-qwen3-0.6b-adapter --local-dir "$K/qwen" --exclude "assets/*"
$HF download Qwen/Qwen3-Embedding-0.6B
echo "ready: $K/venv/bin/python gen/worker.py"
