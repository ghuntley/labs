#!/bin/bash
# Installs the recording studio and, given a queue, records from it.
#   bash setup.sh [QUEUE WORKER]
# Lines are performed by Fish Audio Drama 3 (a pruned 4-bit build of the V2 checkpoint) through audio.cpp.
# With CAST=1, Qwen3-TTS VoiceDesign is fetched to invent reference voices and Drama 3 is left out.
# With D3SRV naming a batched build of audio.cpp, batch.py records many takes at once.
H=${STUDIO:-/tmp/s}; K=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$H/acpp" "$H/m" "$H/bin" "$H/w" || exit 1
cd "$H" || exit 1

get() {
  [ -s "$2" ] && return 0
  for i in 1 2 3 4 5 6; do
    curl -fsSL --retry 3 -C - -o "$2.part" "$1" && mv "$2.part" "$2" && return 0
    sleep $((i * 5))
  done
  echo "could not fetch $1"; return 1
}
HF=https://huggingface.co; GH=https://github.com/k2-fsa/sherpa-onnx/releases/download
pids=()
bg() { get "$1" "$2" & pids+=($!); }
[ -x acpp/audiocpp_server ] || { (get https://github.com/0xShug0/audio.cpp/releases/download/v0.9.10-preview/audio-v0.9.10-preview-bin-ubuntu-x64-cpu.tar.gz a.tgz && tar xzf a.tgz -C acpp && rm a.tgz) & pids+=($!); }
if [ -z "$CAST" ]; then bg $HF/ps-naman/drama-3-en-hi-gguf/resolve/3f0c7e68d71fd166250900ef160effec4c6e15e2/drama3-en-hi-rtx4080_q4k_primary.gguf m/v2.gguf
else bg $HF/audio-cpp/audio.cpp-gguf/resolve/main/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf m/qwen.gguf; fi
bg $HF/OpenVoiceOS-Model-Exports/utmos-onnx/resolve/main/utmos22_strong.onnx m/utmos.onnx
bg $HF/steveway/wav2vec2-large-robust-12-ft-emotion-msp-dim_onnx/resolve/main/wav2vec2-large-robust-12-ft-emotion-msp-dim.onnx m/dim.onnx
bg $HF/Voldorn/emotion2vec-plus-large-onnx/resolve/main/emotion2vec_plus_large.onnx m/e2v.onnx
bg $GH/speaker-recongition-models/3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx m/spk.onnx
[ -d m/asr ] || { (cd m && curl -fsSL --retry 5 $GH/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2 | tar xj && mv sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8 asr) & pids+=($!); }
if [ ! -f env/ok ]; then
  export PATH=$H/bin:$HOME/.local/bin:$PATH
  command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$H/bin" UV_NO_MODIFY_PATH=1 sh >/dev/null 2>&1
  uv venv -q --allow-existing --python 3.12 env && VIRTUAL_ENV=$H/env uv pip install -q numpy scipy soundfile sherpa-onnx onnxruntime praat-parselmouth num2words && touch env/ok || { echo "python setup failed"; exit 1; }
fi
for p in "${pids[@]}"; do wait "$p" || { echo "download failed"; exit 1; }; done
echo "studio ready"
[ -z "$1" ] && exit 0
run=studio.py
if [ -n "$D3SRV" ] && [ -z "$CAST" ]; then cp "$D3SRV" "$H/d3srv"; chmod +x "$H/d3srv"; run=batch.py; fi
mkdir -p "$H/kit"
for i in $(seq 20); do
  cp "$K"/listen.py "$K"/judge.py "$K"/hear.py "$K"/studio.py "$K"/batch.py "$H/kit/"
  STUDIO=$H KIT=${KIT:-$K} env/bin/python -u "$H/kit/$run" "$1" "$2" && exit 0
  [ -e "$1/STOP" ] && exit 0
  sleep 5
done
exit 1
