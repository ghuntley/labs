#!/bin/bash
# Installs the voice studio in $DIA_HOME (default /tmp/dv): audio.cpp, Fish Audio Drama 3,
# Qwen3-TTS VoiceDesign for casting, and the listening models used to check each take.
#   bash setup.sh            install only
#   bash setup.sh Q ME N     install, then render queue Q as worker ME of N
# With Q/d3srv and an AMX CPU, lines are recorded in batches (batch.py) on the 4-bit English build.
H=${DIA_HOME:-/tmp/dv}; K=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$H/acpp" "$H/m" "$H/bin"; cd "$H" || exit 1
get() { [ -s "$2" ] && return 0; for i in 1 2 3 4 5; do curl -fsSL --retry 3 -C - -o "$2.part" "$1" && mv "$2.part" "$2" && return 0; sleep $((i * 4)); done; echo "could not fetch $1"; return 1; }
HF=https://huggingface.co; GH=https://github.com/k2-fsa/sherpa-onnx/releases/download
pids=()
bg() { get "$1" "$2" & pids+=($!); }
[ -x acpp/audiocpp_server ] || { (get https://github.com/0xShug0/audio.cpp/releases/download/v0.9.10-preview/audio-v0.9.10-preview-bin-ubuntu-x64-cpu.tar.gz a.tgz && tar xzf a.tgz -C acpp && rm a.tgz) & pids+=($!); }
RUN=studio.py
if [ -n "$1" ] && [ -s "$1/d3srv" ] && grep -q amx_int8 /proc/cpuinfo; then
  RUN=batch.py
  [ -x d3srv ] || { cp "$1/d3srv" d3srv.part && chmod +x d3srv.part && mv d3srv.part d3srv; } || exit 1
  bg $HF/ps-naman/drama-3-en-hi-gguf/resolve/3f0c7e68d71fd166250900ef160effec4c6e15e2/drama3-en-hi-rtx4080_q4k_primary.gguf m/v2.gguf
else bg $HF/pentacoxian-dev/drama3-small-GGUF/resolve/main/drama3-small-IQ3_XXS.gguf m/drama.gguf; fi
[ -n "$DIA_NOCAST" ] || bg $HF/audio-cpp/audio.cpp-gguf/resolve/main/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf m/qwen.gguf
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
for i in $(seq 20); do
  cp "$K"/*.py "$H/"
  DIA_HOME=$H env/bin/python -u "$H/$RUN" "$1" "$2" "$3" && exit 0
  [ -e "$1/STOP" ] && exit 0
  sleep 5
done
exit 1
