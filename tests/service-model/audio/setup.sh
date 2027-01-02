#!/bin/bash
# Installs the Drama 3 voice studio under $STUDIO (default /tmp/studio).
#   bash setup.sh                      install
#   bash setup.sh QUEUE NAME           install, then perform queued jobs until QUEUE/STOP exists
H=${STUDIO:-/tmp/studio}; K=$(cd "$(dirname "$0")" && pwd)
mkdir -p $H/acpp $H/m $H/ev $H/bin; cd $H || exit 1
[ -n "$1" ] && mkdir -p "$1/status" && echo "{\"t\": $(date +%s), \"phase\": \"setup\"}" > "$1/status/$2.json"
get() { [ -s "$2" ] && return 0; for i in 1 2 3 4 5 6; do curl -fsSL --retry 3 -C - -o "$2.part" "$1" && mv "$2.part" "$2" && return 0; sleep $((i*5)); done; echo "could not fetch $1"; return 1; }
HF=https://huggingface.co; GH=https://github.com/k2-fsa/sherpa-onnx/releases/download
P=(); bg() { get "$1" "$2" & P+=($!); }
[ -x acpp/audiocpp_server ] || { (get https://github.com/0xShug0/audio.cpp/releases/download/v0.9.10-preview/audio-v0.9.10-preview-bin-ubuntu-x64-cpu.tar.gz a.tgz && tar xzf a.tgz -C acpp && rm a.tgz) & P+=($!); }
bg $HF/audio-cpp/audio.cpp-gguf/resolve/main/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf m/qwen.gguf
bg $HF/pentacoxian-dev/drama3-small-GGUF/resolve/main/drama3-small-IQ3_XXS.gguf m/drama.gguf
bg $HF/OpenVoiceOS-Model-Exports/utmos-onnx/resolve/main/utmos22_strong.onnx ev/utmos.onnx
bg $HF/steveway/wav2vec2-large-robust-12-ft-emotion-msp-dim_onnx/resolve/main/wav2vec2-large-robust-12-ft-emotion-msp-dim.onnx ev/msp.onnx
bg $HF/Voldorn/emotion2vec-plus-large-onnx/resolve/main/emotion2vec_plus_large.onnx ev/e2v.onnx
bg $GH/speaker-recongition-models/3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx ev/spk.onnx
A=sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8
[ -d ev/asr ] || { (cd ev && curl -fsSL --retry 5 $GH/asr-models/$A.tar.bz2 | tar xj && mv $A asr) & P+=($!); }
if [ ! -f venv/ok ]; then
  export PATH=$H/bin:$PATH
  [ -x bin/uv ] || curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR=$H/bin UV_NO_MODIFY_PATH=1 sh >/dev/null 2>&1
  uv venv -q --allow-existing --python 3.12 venv && VIRTUAL_ENV=$H/venv uv pip install -q numpy scipy soundfile requests soxr onnxruntime sherpa-onnx praat-parselmouth num2words && touch venv/ok || { echo "python setup failed"; exit 1; }
fi
for p in "${P[@]}"; do wait $p || { echo "download failed"; exit 1; }; done
echo "studio ready"
[ -z "$1" ] && exit 0
for i in $(seq 60); do
  cp "$K"/*.py "$H/"
  STUDIO=$H EV=$H/ev venv/bin/python -u $H/perform.py "$1" "$2" && exit 0
  [ -e "$1/STOP" ] && exit 0
  sleep 5
done
exit 1
