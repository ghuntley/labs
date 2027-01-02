#!/bin/bash
# Installs the voice studio in $STUDIO (default /tmp/dcc-studio) on a Linux x86-64 machine
# with 16 GB of memory and 20 GB of disk. No GPU is needed.
#
#   bash studio.sh                          install only
#   bash studio.sh QUEUE WORKER WORKERS     install, then perform queued lines until QUEUE/STOP exists
#
# The voice designer is fetched when STUDIO_DESIGN=1 or the queue has a DESIGN file. STUDIO_NO_DRAMA=1 skips the performer.
set -u
KIT=$(cd "$(dirname "$0")" && pwd)
H=${STUDIO:-/tmp/dcc-studio}
mkdir -p "$H/acpp" "$H/m" "$H/bin" && cd "$H" || exit 1

fetch() {
  [ -s "$2" ] && return 0
  for i in 1 2 3 4 5 6; do
    curl -fsSL --retry 3 -C - -o "$2.part" "$1" && mv "$2.part" "$2" && return 0
    sleep $((i * 5))
  done
  echo "could not fetch $1"; return 1
}
hf() { fetch "https://huggingface.co/$1/resolve/$2/$3" "m/$4" & pids+=($!); }
pids=()

[ -x acpp/audiocpp_server ] || {
  (fetch https://github.com/0xShug0/audio.cpp/releases/download/v0.9.10-preview/audio-v0.9.10-preview-bin-ubuntu-x64-cpu.tar.gz a.tgz &&
    tar xzf a.tgz -C acpp && rm a.tgz) & pids+=($!)
}
[ -n "${STUDIO_NO_DRAMA:-}" ] || hf pentacoxian-dev/drama3-small-GGUF 4a3078e885344bb9b24d511cec389d2726854d15 drama3-small-IQ3_XXS.gguf drama.gguf
[ -z "${STUDIO_DESIGN:-}" ] && [ ! -e "${1:-/nonexistent}/DESIGN" ] || hf audio-cpp/audio.cpp-gguf 0dc9c9307387635eb7731ae879671026c6994824 Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf design.gguf

# listeners, used only to choose between takes
hf suprim/redimnet2-plus-onnx 9a2023b6956223baf85591b2db7ee62ae63c3603 speaker/redimnet2_plus_fp32.onnx spk.onnx
hf OpenVoiceOS-Model-Exports/utmos-onnx 417c324a2fbdaea0ed5db3c719ff108e18b8f019 utmos22_strong.onnx mos.onnx
hf steveway/wav2vec2-large-robust-12-ft-emotion-msp-dim_onnx 9c9f2c247fa2731c799048c54da2e4e79516298d wav2vec2-large-robust-12-ft-emotion-msp-dim.onnx dim.onnx
hf Voldorn/emotion2vec-plus-large-onnx cdcbc0964e2fa3092f79937287d4222056bc12fc emotion2vec_plus_large.onnx emo.onnx
[ -d m/asr ] || {
  A=sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8
  (fetch "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/$A.tar.bz2" m/asr.tbz && python3 -c "import tarfile; tarfile.open('m/asr.tbz').extractall('m')" && mv "m/$A" m/asr && rm m/asr.tbz) & pids+=($!)
}

if [ ! -f env/ready ]; then
  export PATH=$H/bin:$HOME/.local/bin:$PATH
  command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$H/bin" UV_NO_MODIFY_PATH=1 sh >/dev/null 2>&1
  uv venv -q --allow-existing --python 3.12 env &&
    VIRTUAL_ENV=$H/env uv pip install -q numpy scipy soundfile soxr sherpa-onnx onnxruntime praat-parselmouth num2words rapidfuzz &&
    touch env/ready || { echo 'python setup failed'; exit 1; }
fi
for p in "${pids[@]}"; do wait "$p" || { echo 'download failed'; exit 1; }; done
echo 'studio ready'
[ -z "${1:-}" ] && exit 0

# studio.py exits 3 when its scripts changed in the queue, so edits reach running workers
for i in $(seq 40); do
  cp "$KIT"/*.py "$H/"
  STUDIO=$H env/bin/python -u "$H/studio.py" "$1" "$2" "$3" && exit 0
  [ -e "$1/STOP" ] && exit 0
  sleep 5
done
exit 1
