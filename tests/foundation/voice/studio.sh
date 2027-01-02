#!/bin/bash
# Installs the casting tools under $TTS_HOME (default /tmp/fvo) and serves ZONOS3-Mini on port 1919.
# ZONOS3-Mini shapes each cast voice and reads the reference clips that Drama 3 performs from.
#   bash studio.sh            install what is missing, then serve
#   bash studio.sh install    install only
# Needs git, cmake, a C++ compiler, a current Rust toolchain and ffmpeg.
set -e
H=${TTS_HOME:-/tmp/fvo}; Z=${ZONOS:-$H/zonos}
mkdir -p "$H/m" "$H/bin"; cd "$H"
get() {
  [ -s "$2" ] && return 0
  for i in 1 2 3 4 5; do curl -fsSL --retry 3 -C - -o "$2.part" "$1" && mv "$2.part" "$2" && return 0; sleep $((i * 5)); done
  echo "could not fetch $1"; return 1
}
HF=https://huggingface.co; GH=https://github.com/k2-fsa/sherpa-onnx/releases/download
export PATH=$H/bin:$HOME/.local/bin:$PATH
command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$H/bin" UV_NO_MODIFY_PATH=1 sh >/dev/null 2>&1

if [ ! -d "$Z" ]; then
  git clone -q https://github.com/Zyphra/ZONOS3-Mini "$Z"
  git -C "$Z" checkout -q 9d9dfaae33f8b8303f22966e7b047fb976f261b2
  git -C "$Z" submodule update -q --init --recursive
fi
G=$Z/servers/ggml; mkdir -p "$G/gguf"
pids=()
bg() { get "$1" "$2" & pids+=($!); }
for f in backbone-ptq-edit zac-keep2 spk-encoder; do bg $HF/Zyphra/ZONOS3-Mini/resolve/main/gguf/$f.gguf "$G/gguf/$f.gguf"; done
bg $HF/OpenVoiceOS-Model-Exports/utmos-onnx/resolve/main/utmos22_strong.onnx m/mos.onnx
bg $HF/steveway/wav2vec2-large-robust-12-ft-emotion-msp-dim_onnx/resolve/main/wav2vec2-large-robust-12-ft-emotion-msp-dim.onnx m/dim.onnx
bg $HF/Voldorn/emotion2vec-plus-large-onnx/resolve/main/emotion2vec_plus_large.onnx m/emo.onnx
bg $HF/pirisman-weber/wav2vec2-large-robust-24-ft-age-gender-onnx/resolve/main/onnx/model_quantized.onnx m/age.onnx
bg $GH/speaker-recongition-models/wespeaker_en_voxceleb_resnet34_LM.onnx m/spk.onnx
[ -d m/asr ] || { (cd m && curl -fsSL --retry 5 $GH/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2 | tar xj && mv sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8 asr) & pids+=($!); }
if [ ! -f env/ok2 ]; then
  uv venv -q --allow-existing --python 3.12 env
  VIRTUAL_ENV=$H/env uv pip install -q numpy scipy soundfile sherpa-onnx onnxruntime praat-parselmouth num2words pyloudnorm
  touch env/ok2
fi
if [ ! -x "$G/build/zonos3-server" ]; then
  export CARGO_PROFILE_RELEASE_LTO=off CARGO_PROFILE_RELEASE_CODEGEN_UNITS=16
  cmake -S "$G" -B "$G/build" -DCMAKE_BUILD_TYPE=Release >/dev/null
  cmake --build "$G/build" -j"$(nproc)" --target zonos3-server
fi
# The published steer.gguf predates the bundle's steer-then-hold defaults.
[ -f "$G/gguf/steer2.gguf" ] || (cd "$Z" && uv run -q --package zonos3-tools python tools/convert_gguf.py steer assets/steering/studio_bundle_mect60k_x10.json -o "$G/gguf/steer2.gguf")
for p in "${pids[@]}"; do wait "$p"; done
echo "studio ready"
[ "$1" = install ] && exit 0
cd "$G"
L=../../assets/laci_heads/zonos3_mini_heads.json
exec ./build/zonos3-server gguf/backbone-ptq-edit.gguf --steer gguf/steer2.gguf --cpu --port 1919 --batch "${BATCH:-8}" --zac-threads 2 --max 1000 \
  --laci-heads en_us=$L --laci-heads en_gb=$L --tts-default-voices-dir "" --studio-projects-dir "$H/projects"
