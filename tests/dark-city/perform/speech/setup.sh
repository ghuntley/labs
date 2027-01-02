#!/bin/sh
# Installs what the speech build needs. ENV=/tmp/dc/env DC_MODELS=/tmp/pf/models
set -e
ENV=${ENV:-/tmp/dc/env}; M=${DC_MODELS:-/tmp/pf/models}
[ -x "$ENV/bin/python" ] || uv venv -q --python 3.12 "$ENV"
VIRTUAL_ENV=$ENV uv pip install -q torch --index-url https://download.pytorch.org/whl/cpu
VIRTUAL_ENV=$ENV uv pip install -q transformers safetensors huggingface_hub numpy scipy numba cmudict num2words
"$ENV/bin/python" -c "from huggingface_hub import snapshot_download as d; d('facebook/wav2vec2-lv-60-espeak-cv-ft', allow_patterns=['*.json','pytorch_model.bin'], local_dir='$M/wav2vec2-lv-60-espeak-cv-ft')"
