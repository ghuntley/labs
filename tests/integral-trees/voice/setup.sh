#!/bin/bash
# Installs the voice studio under $STUDIO (default /tmp/studio).
#   bash setup.sh                 install only
#   bash setup.sh QUEUE NAME      install, then record from QUEUE until QUEUE/STOP exists
# Qwen3-TTS VoiceDesign casts the voices, Fish Audio Drama 3 (drama3-small) performs them,
# both through audio.cpp on the CPU. The remaining models only judge takes.
S=${STUDIO:-/tmp/studio}; K=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$S/acpp" "$S/m" "$S/bin"; cd "$S" || exit 1
fetch() {
  [ -s "$2" ] && return 0
  for n in 1 2 3 4 5 6; do curl -fsSL --retry 3 -C - -o "$2.part" "$1" && mv "$2.part" "$2" && return 0; sleep $((n * 4)); done
  echo "could not fetch $1"; return 1
}
HF=https://huggingface.co; SH=https://github.com/k2-fsa/sherpa-onnx/releases/download
pids=(); bg() { "$@" & pids+=($!); }
rm -f m/drama.failed
(fetch $HF/pentacoxian-dev/drama3-small-GGUF/resolve/4a3078e885344bb9b24d511cec389d2726854d15/drama3-small-IQ3_XXS.gguf m/drama.gguf || touch m/drama.failed) > dl.log 2>&1 &
D=$!
[ -x acpp/audiocpp_server ] || bg bash -c "curl -fsSL --retry 5 -o a.tgz https://github.com/0xShug0/audio.cpp/releases/download/v0.9.10-preview/audio-v0.9.10-preview-bin-ubuntu-x64-cpu.tar.gz && tar xzf a.tgz -C acpp && rm a.tgz"
bg fetch $HF/audio-cpp/audio.cpp-gguf/resolve/main/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf m/design.gguf
bg fetch $HF/OpenVoiceOS-Model-Exports/utmos-onnx/resolve/main/utmos22_strong.onnx m/utmos.onnx
bg fetch $HF/steveway/wav2vec2-large-robust-12-ft-emotion-msp-dim_onnx/resolve/main/wav2vec2-large-robust-12-ft-emotion-msp-dim.onnx m/dims.onnx
bg fetch $HF/Voldorn/emotion2vec-plus-large-onnx/resolve/main/emotion2vec_plus_large.onnx m/emo.onnx
bg fetch $HF/pirisman-weber/wav2vec2-large-robust-24-ft-age-gender-onnx/resolve/main/onnx/model_quantized.onnx m/age.onnx
bg fetch $SH/speaker-recongition-models/wespeaker_en_voxceleb_resnet34_LM.onnx m/print.onnx
[ -d m/asr ] || bg bash -c "cd m && rm -rf sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8 && curl -fsSL --retry 5 $SH/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2 | tar xj && mv sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8 asr"
if [ ! -f env/ready ]; then
  export PATH=$S/bin:$HOME/.local/bin:$PATH
  command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$S/bin" UV_NO_MODIFY_PATH=1 sh >/dev/null 2>&1
  uv venv -q --allow-existing --python 3.12 env && VIRTUAL_ENV=$S/env uv pip install -q numpy scipy soundfile sherpa-onnx onnxruntime praat-parselmouth num2words && touch env/ready || { echo "python setup failed"; exit 1; }
fi
for p in "${pids[@]}"; do wait "$p" || { echo "setup failed"; exit 1; }; done
echo "studio ready"
[ -z "$1" ] && { wait $D; [ -s m/drama.gguf ]; exit $?; }
NAME=${2:-$(hostname)-$RANDOM}
for n in $(seq 40); do
  cp "$K"/ears.py "$K"/engine.py "$K"/studio.py "$S/"
  STUDIO=$S env/bin/python -u "$S/studio.py" "$1" "$NAME" && { echo "STUDIO FINISHED"; exit 0; }
  [ -e "$1/STOP" ] && exit 0
  sleep 5
done
exit 1
