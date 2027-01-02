#!/bin/bash
# Installs the voice studio under $STUDIO (default /tmp/studio).
#   bash setup.sh                       install only
#   bash setup.sh cast QUEUE NAME       install, then record auditions from QUEUE/jobs
#   bash setup.sh lines QUEUE NAME      install, then record lines from QUEUE/batch
# Qwen3-TTS VoiceDesign casts the voices. Fish Audio Drama 3 performs the lines in batches through
# QUEUE/engine/d3srv, a build of audio.cpp for AMX CPUs that is not kept in this repository.
S=${STUDIO:-/tmp/studio}; K=$(cd "$(dirname "$0")" && pwd); MODE=$1; Q=$2; NAME=$3
mkdir -p "$S/acpp" "$S/m" "$S/bin" "$S/kit"; cd "$S" || exit 1
fetch() {
  [ -s "$2" ] && return 0
  for n in 1 2 3 4 5 6; do curl -fsSL --retry 3 -C - -o "$2.part" "$1" && mv "$2.part" "$2" && return 0; sleep $((n * 4)); done
  echo "could not fetch $1"; return 1
}
HF=https://huggingface.co; SH=https://github.com/k2-fsa/sherpa-onnx/releases/download
pids=(); bg() { "$@" & pids+=($!); }
[ -x acpp/audiocpp_server ] || bg bash -c "curl -fsSL --retry 5 -o a.tgz https://github.com/0xShug0/audio.cpp/releases/download/v0.9.10-preview/audio-v0.9.10-preview-bin-ubuntu-x64-cpu.tar.gz && tar xzf a.tgz -C acpp && rm a.tgz"
[ "$MODE" = lines ] || bg fetch $HF/audio-cpp/audio.cpp-gguf/resolve/main/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf m/design.gguf
[ "$MODE" = cast ] || bg fetch $HF/ps-naman/drama-3-en-hi-gguf/resolve/3f0c7e68d71fd166250900ef160effec4c6e15e2/drama3-en-hi-rtx4080_q4k_primary.gguf m/v2.gguf
bg fetch $HF/OpenVoiceOS-Model-Exports/utmos-onnx/resolve/main/utmos22_strong.onnx m/utmos.onnx
bg fetch $HF/steveway/wav2vec2-large-robust-12-ft-emotion-msp-dim_onnx/resolve/main/wav2vec2-large-robust-12-ft-emotion-msp-dim.onnx m/dim.onnx
bg fetch $HF/Voldorn/emotion2vec-plus-large-onnx/resolve/main/emotion2vec_plus_large.onnx m/e2v.onnx
bg fetch $HF/pirisman-weber/wav2vec2-large-robust-24-ft-age-gender-onnx/resolve/main/onnx/model_quantized.onnx m/age.onnx
bg fetch $SH/speaker-recongition-models/wespeaker_en_voxceleb_resnet34_LM.onnx m/spk.onnx
[ -d m/asr ] || bg bash -c "cd m && rm -rf sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8 && curl -fsSL --retry 5 $SH/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2 | tar xj && mv sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8 asr"
if [ ! -f env/ready ]; then
  export PATH=$S/bin:$HOME/.local/bin:$PATH
  command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$S/bin" UV_NO_MODIFY_PATH=1 sh >/dev/null 2>&1
  uv venv -q --allow-existing --python 3.12 env && VIRTUAL_ENV=$S/env uv pip install -q numpy scipy soundfile sherpa-onnx onnxruntime praat-parselmouth num2words && touch env/ready || { echo "python setup failed"; exit 1; }
fi
for p in "${pids[@]}"; do wait "$p" || { echo "setup failed"; exit 1; }; done
echo "studio ready"
[ -z "$Q" ] && exit 0
B=$K/batch; [ -d "$B" ] || B=$Q/engine/kit
if [ "$MODE" = lines ]; then
  grep -q amx_int8 /proc/cpuinfo || { echo "this CPU has no AMX"; exit 2; }
  [ -x d3srv ] || { cp "$Q/engine/d3srv" d3srv && chmod +x d3srv; } || exit 1
fi
for n in $(seq 20); do
  if [ "$MODE" = lines ]; then cp "$B"/*.py kit/; STUDIO=$S env/bin/python -u kit/batch.py "$Q" "$NAME" && { echo "STUDIO FINISHED"; exit 0; }
  else cp "$K"/ears.py "$K"/engine.py "$K"/studio.py "$S/"; STUDIO=$S env/bin/python -u "$S/studio.py" "$Q" "$NAME" && { echo "STUDIO FINISHED"; exit 0; }; fi
  [ -e "$Q/STOP" ] && exit 0
  sleep 5
done
exit 1
