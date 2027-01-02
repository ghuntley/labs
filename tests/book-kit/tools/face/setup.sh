#!/bin/sh
# Installs the offline face tools under $FACE_HOME (/tmp/kit/face). Safe to rerun.
#   sh tests/book-kit/tools/face/setup.sh           phoneme aligner (1.3 GB model, best quality)
#   sh tests/book-kit/tools/face/setup.sh char      character aligner (0.4 GB, about twice as fast)
#   sh tests/book-kit/tools/face/setup.sh energy    no acoustic model; rough timing from loudness
set -e
H=${FACE_HOME:-/tmp/kit/face}; KIND=${1:-phoneme}
mkdir -p "$H/models"
command -v ffmpeg >/dev/null || { sudo apt-get install -y -q ffmpeg >/dev/null 2>&1 || { sudo apt-get update -q >/dev/null; sudo apt-get install -y -q ffmpeg >/dev/null; }; }
[ -s "$H/cmudict.dict" ] || curl -fsSL --retry 4 -o "$H/cmudict.dict" https://raw.githubusercontent.com/cmusphinx/cmudict/master/cmudict.dict
PY="$H/venv/bin/python"
if [ ! -x "$PY" ]; then
  python3 -m venv "$H/venv" 2>/dev/null || { sudo apt-get install -y -q python3-venv >/dev/null 2>&1 || { sudo apt-get update -q >/dev/null; sudo apt-get install -y -q python3-venv >/dev/null; }; python3 -m venv "$H/venv"; }
fi
"$PY" -c 'import numpy, scipy, numba, PIL' 2>/dev/null || "$PY" -m pip install -q numpy scipy numba pillow
if [ "$KIND" != energy ]; then
  "$PY" -c 'import torch' 2>/dev/null || "$PY" -m pip install -q torch --index-url https://download.pytorch.org/whl/cpu
  "$PY" -c 'import transformers, huggingface_hub' 2>/dev/null || "$PY" -m pip install -q transformers safetensors huggingface_hub
  case "$KIND" in
    phoneme) REPO=facebook/wav2vec2-lv-60-espeak-cv-ft; REV=ae45363bf3413b374fecd9dc8bc1df0e24c3b7f4 ;;
    char) REPO=facebook/wav2vec2-base-960h; REV=22aad52d435eb6dbaf354bdad9b0da84ce7d6156 ;;
    *) echo "unknown aligner $KIND" >&2; exit 1 ;;
  esac
  D="$H/models/${REPO#*/}"
  if [ ! -f "$D/vocab.json" ] || { [ ! -f "$D/pytorch_model.bin" ] && [ ! -f "$D/model.safetensors" ]; }; then
    HF_HOME="$H/hf" HF_HUB_DISABLE_PROGRESS_BARS=1 "$PY" -c "
import sys
from huggingface_hub import snapshot_download
snapshot_download(sys.argv[1], revision=sys.argv[2], local_dir=sys.argv[3], allow_patterns=['*.json', '*.safetensors', '*.bin', 'README.md'])" "$REPO" "$REV" "$D"
  fi
fi
echo "face tools ready. Build tracks with: sh $(dirname "$0")/build.sh lines.json --out games/<slug>/assets/kit/face --split group"
