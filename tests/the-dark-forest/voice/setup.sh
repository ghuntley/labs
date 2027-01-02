#!/bin/bash
# Installs the voice studio in /tmp/rd and, given a queue, renders from it.
#   bash setup.sh                      install only
#   bash setup.sh QUEUE WORKER WORKERS install, then render until the queue is empty
# Voices are performed by Fish Audio Drama 3 (drama3-small) through audio.cpp.
#
# The whole pipeline, with PY=/tmp/rd/env/bin/python:
#   node lines.mjs > lines.json
#   $PY cast.py QUEUE
#   $PY jobs.py QUEUE lines.json b-all [--only Beihai,Hines] [--ids ID,ID]
#   bash setup.sh QUEUE 0 1
#   $PY pack.py QUEUE lines.json && node ../stamp.mjs
H=${TTS_HOME:-/tmp/rd}; K=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$H/acpp" "$H/m" "$H/bin"; cd "$H" || exit 1
get() {
  [ -s "$2" ] && return 0
  for i in 1 2 3 4 5 6; do curl -fsSL --retry 3 -C - -o "$2.part" "$1" && mv "$2.part" "$2" && return 0; sleep $((i * 5)); done
  echo "could not fetch $1"; return 1
}
HF=https://huggingface.co; GH=https://github.com/k2-fsa/sherpa-onnx/releases/download
pids=()
bg() { get "$1" "$2" & pids+=($!); }
[ -x acpp/audiocpp_server ] || { (get https://github.com/0xShug0/audio.cpp/releases/download/v0.9.10-preview/audio-v0.9.10-preview-bin-ubuntu-x64-cpu.tar.gz a.tgz && tar xzf a.tgz -C acpp && rm a.tgz) & pids+=($!); }
[ -n "$NO_DRAMA" ] || bg $HF/pentacoxian-dev/drama3-small-GGUF/resolve/main/drama3-small-IQ3_XXS.gguf m/drama.gguf
bg $HF/OpenVoiceOS-Model-Exports/utmos-onnx/resolve/main/utmos22_strong.onnx m/utmos.onnx
bg $HF/steveway/wav2vec2-large-robust-12-ft-emotion-msp-dim_onnx/resolve/main/wav2vec2-large-robust-12-ft-emotion-msp-dim.onnx m/dim.onnx
bg $HF/Voldorn/emotion2vec-plus-large-onnx/resolve/main/emotion2vec_plus_large.onnx m/e2v.onnx
bg $GH/speaker-recongition-models/wespeaker_en_voxceleb_resnet34_LM.onnx m/spk.onnx
[ -d m/asr ] || { (cd m && curl -fsSL --retry 5 $GH/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2 | tar xj && mv sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8 asr) & pids+=($!); }
if [ ! -f env/ok ]; then
  export PATH=$H/bin:$HOME/.local/bin:$PATH
  command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$H/bin" UV_NO_MODIFY_PATH=1 sh >/dev/null 2>&1
  uv venv -q --allow-existing --python 3.12 env && VIRTUAL_ENV=$H/env uv pip install -q numpy scipy soundfile sherpa-onnx onnxruntime praat-parselmouth num2words && touch env/ok || { echo "python setup failed"; exit 1; }
fi
for p in "${pids[@]}"; do wait "$p" || { echo "download failed"; exit 1; }; done
echo "studio ready"
[ -z "$1" ] && exit 0
for i in $(seq 25); do
  cp "$K/studio.py" "$K/listen.py" "$H/"
  TTS_HOME=$H env/bin/python -u "$H/studio.py" "$1" "$2" "$3" && exit 0
  [ -e "$1/STOP" ] && exit 0
  sleep 5
done
exit 1
