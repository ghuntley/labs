#!/bin/sh
# Sets up NVIDIA Kimodo on CPU for py/anim/generate.py. Only needed to generate new motion;
# takes already used by clips.py are kept in the library (sh tools/anim/fetch.sh --takes).
set -e
H=${KIMODO_HOME:-/tmp/kit/kimodo}; mkdir -p "$H"; cd "$H"
[ -d src ] || { git clone -q https://github.com/nv-tlabs/kimodo src; git -C src checkout -q e1c219c99b4b94ba48be1fb6a1cbc64ecee4c954; }
[ -x venv/bin/python ] || python3 -m venv venv
. venv/bin/activate
export HF_HOME=$H/hf
pip install -q torch --index-url https://download.pytorch.org/whl/cpu
pip install -q setuptools wheel "hydra-core>=1.3" omegaconf numpy scipy transformers==5.1.0 peft einops tqdm packaging pydantic filelock trimesh pillow bvhio safetensors
SKIP_MOTION_CORRECTION_IN_SETUP=1 pip install -q --no-deps --no-build-isolation -e src
python -c "
import glob, shutil
from huggingface_hub import snapshot_download as s
s('nvidia/Kimodo-SOMA-RP-v1.2'); s('Qwen/Qwen3-Embedding-0.6B')
d = s('ubaada/kimodo-qwen3-0.6b-adapter', revision='96a6b9eb31a396d2c3600e874cada0a82a0ea94d', allow_patterns=['*.json', '*.safetensors', '*.py'])
shutil.copy(d + '/kimodo_qwen_encoder.py', '.')"
echo "kimodo ready: $H/venv/bin/python py/anim/generate.py py/anim/jobs.json"
