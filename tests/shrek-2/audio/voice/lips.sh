#!/bin/bash
# Rebuilds every lip sync track from the shipped voices, fetching what it needs on first use.
#
#   bash tests/shrek-2/audio/voice/lips.sh [chapter ...]
#
# Needs ffmpeg, node and about 4 GB of disk in $LIPS_HOME (default /tmp/lips).
# Reuses the studio's Python when kit/studio.sh has installed one.
set -eu
HERE=$(cd "$(dirname "$0")" && pwd)
export LIPS_HOME=${LIPS_HOME:-/tmp/lips} PYTHONDONTWRITEBYTECODE=1 TRANSFORMERS_VERBOSITY=error HF_HUB_DISABLE_PROGRESS_BARS=1 TOKENIZERS_PARALLELISM=false
H=$LIPS_HOME; mkdir -p "$H/m"

fetch() { [ -s "$2" ] || { curl -fsSL --retry 5 -o "$2.part" "$1" && mv "$2.part" "$2"; }; }
for f in config.json vocab.json pytorch_model.bin; do
  fetch "https://huggingface.co/facebook/wav2vec2-lv-60-espeak-cv-ft/resolve/ae45363bf3413b374fecd9dc8bc1df0e24c3b7f4/$f" "$H/m/$f"
done
fetch https://raw.githubusercontent.com/cmusphinx/cmudict/74790861f652b15e4ac49015a90074ad62a27690/cmudict.dict "$H/cmudict.dict"

PY=${STUDIO:-/tmp/studio}/env/bin/python
if [ ! -x "$PY" ]; then
  PY=$H/env/bin/python
  if [ ! -f "$H/env/ready" ]; then
    command -v uv >/dev/null || { curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$H/bin" UV_NO_MODIFY_PATH=1 sh >/dev/null 2>&1; PATH=$H/bin:$PATH; }
    uv venv -q --allow-existing --python 3.12 "$H/env"
    VIRTUAL_ENV=$H/env uv pip install -q torch==2.16.0 --index-url https://download.pytorch.org/whl/cpu
    VIRTUAL_ENV=$H/env uv pip install -q numpy scipy soundfile soxr praat-parselmouth num2words rapidfuzz transformers==5.27.1
    touch "$H/env/ready"
  fi
fi
exec "$PY" -u "$HERE/lips.py" "$@"
