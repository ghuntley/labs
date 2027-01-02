#!/bin/bash
# Installs everything needed to record and check voice takes on a Linux CPU machine,
# then, given a queue directory, records from it until QUEUE/STOP appears.
#   bash setup.sh [QUEUE WORKER]
# Qwen3-TTS VoiceDesign invents reference voices; Fish Audio Drama 3 (an English-pruned 4-bit build)
# performs the lines; audio.cpp runs both. STUDIO/d3srv is a build of audio.cpp that batches takes.
S=${STUDIO:-/tmp/studio}; K=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$S/acpp" "$S/m" "$S/bin" "$S/w" && cd "$S" || exit 1

fetch() {
  [ -s "$2" ] && return 0
  for try in 1 2 3 4 5 6; do
    curl -fsSL --retry 3 -C - -o "$2.part" "$1" && mv "$2.part" "$2" && return 0
    sleep $((try * 5))
  done
  echo "could not fetch $1"; return 1
}
HF=https://huggingface.co; SH=https://github.com/k2-fsa/sherpa-onnx/releases/download
jobs_=()
later() { fetch "$1" "$2" & jobs_+=($!); }
if [ ! -x acpp/audiocpp_server ]; then
  (fetch https://github.com/0xShug0/audio.cpp/releases/download/v0.9.10-preview/audio-v0.9.10-preview-bin-ubuntu-x64-cpu.tar.gz a.tgz && tar xzf a.tgz -C acpp && rm a.tgz) & jobs_+=($!)
fi
# The large model keeps arriving while casting runs.
rm -f m/drama.failed
(fetch $HF/ps-naman/drama-3-en-hi-gguf/resolve/3f0c7e68d71fd166250900ef160effec4c6e15e2/drama3-en-hi-rtx4080_q4k_primary.gguf m/v2.gguf || touch m/drama.failed) & big=$!
[ -n "$NO_CAST" ] || later $HF/audio-cpp/audio.cpp-gguf/resolve/main/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf m/qwen.gguf
later $HF/pirisman-weber/wav2vec2-large-robust-24-ft-age-gender-onnx/resolve/main/onnx/model_quantized.onnx m/age.onnx
later $HF/OpenVoiceOS-Model-Exports/utmos-onnx/resolve/main/utmos22_strong.onnx m/utmos.onnx
later $HF/steveway/wav2vec2-large-robust-12-ft-emotion-msp-dim_onnx/resolve/main/wav2vec2-large-robust-12-ft-emotion-msp-dim.onnx m/dim.onnx
later $HF/Voldorn/emotion2vec-plus-large-onnx/resolve/main/emotion2vec_plus_large.onnx m/e2v.onnx
later $SH/speaker-recongition-models/wespeaker_en_voxceleb_resnet34_LM.onnx m/spk.onnx
if [ ! -d m/asr ]; then
  (cd m && curl -fsSL --retry 5 $SH/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2 | tar xj && mv sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8 asr) & jobs_+=($!)
fi
if [ ! -f env/ok ]; then
  export PATH=$S/bin:$HOME/.local/bin:$PATH
  command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$S/bin" UV_NO_MODIFY_PATH=1 sh >/dev/null 2>&1
  uv venv -q --allow-existing --python 3.12 env && VIRTUAL_ENV=$S/env uv pip install -q numpy scipy soundfile sherpa-onnx onnxruntime praat-parselmouth num2words && touch env/ok || { echo "python setup failed"; exit 1; }
fi
for p in "${jobs_[@]}"; do wait "$p" || { echo "setup failed"; exit 1; }; done
echo "studio ready"
[ -z "$1" ] && { wait $big; exit 0; }
mkdir -p "$S/kit"
for try in $(seq 30); do
  cp "$K"/*.py "$S/kit/"
  STUDIO=$S KIT=$K env/bin/python -u "$S/kit/studio.py" "$1" "${2:-$RANDOM}" && { echo "STUDIO FINISHED"; exit 0; }
  [ -e "$1/STOP" ] && { echo "STUDIO FINISHED"; exit 0; }
  sleep 5
done
exit 1
