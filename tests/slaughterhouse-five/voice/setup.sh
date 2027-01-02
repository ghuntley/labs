#!/bin/bash
# Installs the voice studio in $S5_VOICE (default /tmp/s5v) on Linux x86_64 with 16 GB of memory.
#   bash setup.sh                       install only
#   bash setup.sh QUEUE WORKER WORKERS  install, then record queued jobs until QUEUE/STOP exists
# Performances: Fish Audio Drama 3 (drama3-small, Fish Audio Community License) through audio.cpp.
# Casting: Qwen3-TTS VoiceDesign (Apache 2.0). The full workflow is described in direct.py.
H=${S5_VOICE:-/tmp/s5v}; K=$(cd "$(dirname "$0")" && pwd)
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
# The large model arrives in the background so that casting can begin first.
get $HF/pentacoxian-dev/drama3-small-GGUF/resolve/4a3078e885344bb9b24d511cec389d2726854d15/drama3-small-IQ3_XXS.gguf m/drama.gguf & D=$!
[ -n "$S5_NOCAST" ] || bg $HF/audio-cpp/audio.cpp-gguf/resolve/0dc9c9307387635eb7731ae879671026c6994824/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf m/qwen.gguf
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
[ -z "$1" ] && { wait $D; exit $?; }
for i in $(seq 25); do
  cp "$K/listen.py" "$K/studio.py" "$H/"
  S5_VOICE=$H env/bin/python -u "$H/studio.py" "$1" "$2" "$3" && exit 0
  [ -e "$1/STOP" ] && exit 0
  kill -0 $D 2>/dev/null || [ -s m/drama.gguf ] || { echo "download failed"; exit 1; }
  sleep 5
done
exit 1
