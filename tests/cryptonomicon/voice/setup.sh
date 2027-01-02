#!/bin/bash
# Installs the recording studio in $CN_HOME (default /tmp/cn) on a Linux x86_64 machine:
# audio.cpp, Qwen3-TTS VoiceDesign for casting, Fish Audio Drama 3 for performing,
# and the listening models that check each take.
#   bash setup.sh              install only
#   bash setup.sh Q NAME       install, then record queue Q as worker NAME
K=$(cd "$(dirname "$0")" && pwd); H=${CN_HOME:-/tmp/cn}
mkdir -p "$H/m" "$H/bin" "$H/code"; cd "$H" || exit 1
HF=https://huggingface.co; GH=https://github.com/k2-fsa/sherpa-onnx/releases/download
get() { [ -s "$2" ] && return 0; for i in 1 2 3 4 5; do curl -fsSL --retry 3 -C - -o "$2.part" "$1" && mv "$2.part" "$2" && return 0; sleep $((i * 4)); done; echo "could not fetch $1"; return 1; }
pids=(); bg() { get "$1" "$2" & pids+=($!); }
[ -x acpp/audiocpp_server ] || { mkdir -p acpp; (get https://github.com/0xShug0/audio.cpp/releases/download/v0.9.10-preview/audio-v0.9.10-preview-bin-ubuntu-x64-cpu.tar.gz a.tgz && tar xzf a.tgz -C acpp && rm a.tgz) & pids+=($!); }
bg $HF/audio-cpp/audio.cpp-gguf/resolve/main/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf m/qwen.gguf
bg $HF/OpenVoiceOS-Model-Exports/utmos-onnx/resolve/main/utmos22_strong.onnx m/utmos.onnx
bg $HF/steveway/wav2vec2-large-robust-12-ft-emotion-msp-dim_onnx/resolve/main/wav2vec2-large-robust-12-ft-emotion-msp-dim.onnx m/dim.onnx
bg $HF/pirisman-weber/wav2vec2-large-robust-24-ft-age-gender-onnx/resolve/main/onnx/model_quantized.onnx m/age.onnx
bg $GH/speaker-recongition-models/wespeaker_en_voxceleb_resnet34_LM.onnx m/spk.onnx
[ -d m/asr ] || { (cd m && curl -fsSL --retry 5 $GH/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2 | tar xj && mv sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8 asr) & pids+=($!); }
# The performing model is large; casting can start while it downloads.
( get $HF/pentacoxian-dev/drama3-small-GGUF/resolve/main/drama3-small-IQ3_XXS.gguf m/drama.gguf || touch m/drama.failed ) > dl.log 2>&1 &
if [ ! -f env/ok ]; then
  export PATH=$H/bin:$HOME/.local/bin:$PATH
  command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$H/bin" UV_NO_MODIFY_PATH=1 sh >/dev/null 2>&1
  [ -x env/bin/python ] || uv venv -q --python 3.12 env
  VIRTUAL_ENV=$H/env uv pip install -q numpy scipy soundfile sherpa-onnx onnxruntime praat-parselmouth num2words pyloudnorm && touch env/ok || { echo "python setup failed"; exit 1; }
fi
for p in "${pids[@]}"; do wait "$p" || { echo "download failed"; exit 1; }; done
# The listener for feeling is exported once from its published weights.
if [ ! -s m/clap.onnx ] && [ -f "$K/ears.py" ]; then
  export PATH=$H/bin:$HOME/.local/bin:$PATH
  uv venv -q --allow-existing --python 3.12 tenv && VIRTUAL_ENV=$H/tenv uv pip install -q torch --index-url https://download.pytorch.org/whl/cpu &&
    VIRTUAL_ENV=$H/tenv uv pip install -q transformers onnx safetensors huggingface_hub numpy && tenv/bin/python "$K/ears.py" "$H/m" > ears.log 2>&1 || { echo "no feeling listener"; rm -f m/clap.onnx; }
fi
cp "$K/ears.json" m/ 2>/dev/null
echo "studio ready"
[ -z "$1" ] && { wait; exit 0; }
bad=0
while [ $bad -lt 10 ]; do
  cp "$K"/listen.py "$K"/studio.py code/ || { bad=$((bad+1)); sleep 10; continue; }
  t=$(date +%s)
  CN_HOME=$H "$H/env/bin/python" -u code/studio.py "$1" "$2"; rc=$?
  [ $rc = 0 ] && exit 0
  [ -e "$1/STOP" ] && exit 0
  [ $(( $(date +%s) - t )) -gt 1800 ] && bad=0
  [ $rc = 3 ] || bad=$((bad+1))
  sleep 5
done
exit 1
