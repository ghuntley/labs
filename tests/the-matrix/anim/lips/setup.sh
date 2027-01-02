#!/bin/sh
# Installs the phoneme recogniser and dictionary used by lips/align.py (CPU build, about 2.5 GB).
#   MX_LIPS=/tmp/mxlips sh lips/setup.sh
# Only needed to align new recordings; alignments are kept in lips/aligned.json.gz.
set -e
W=${MX_LIPS:-/tmp/mxlips}
mkdir -p "$W"
[ -d "$W/venv" ] || python3 -m venv "$W/venv"
PIP="$W/venv/bin/pip install -q"
$PIP --index-url https://download.pytorch.org/whl/cpu torch==2.7.1
$PIP numpy "transformers==5.1.0" "huggingface_hub>=1.0"
[ -f "$W/model/pytorch_model.bin" ] || "$W/venv/bin/hf" download facebook/wav2vec2-lv-60-espeak-cv-ft \
  --revision ae45363bf3413b374fecd9dc8bc1df0e24c3b7f4 --local-dir "$W/model" config.json preprocessor_config.json vocab.json pytorch_model.bin
[ -f "$W/cmudict.dict" ] || curl -fsSL -o "$W/cmudict.dict" https://raw.githubusercontent.com/cmusphinx/cmudict/74790861f652b15e4ac49015a90074ad62a27690/cmudict.dict
echo "ready: $W/venv/bin/python lips/align.py"
