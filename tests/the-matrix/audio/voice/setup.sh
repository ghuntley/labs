#!/usr/bin/env bash
# Install the voice pipeline under $MXA_WORK (default /tmp/a). CPU only, about 14 GB. Safe to rerun.
#   setup.sh                  renderer and judges
#   setup.sh --design         also the Qwen3-TTS voice designer used by casting.py
#   setup.sh run QUEUE NAME   install, then render jobs from QUEUE as worker NAME
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
W=${MXA_WORK:-/tmp/a}
export MXA_WORK=$W
[ "${1:-}" = run ] && [ -e "${2:-}/STOP" ] && { echo "rendering is finished"; exit 0; }
mkdir -p "$W"/{d3/acpp,ev,bin,am}
export PATH=$W/bin:$W/venv/bin:$PATH
export UV_CACHE_DIR=$W/uvcache UV_PYTHON_INSTALL_DIR=$W/uvpy HF_HOME=$W/hf HF_HUB_DISABLE_PROGRESS_BARS=1 HF_HUB_DISABLE_TELEMETRY=1
export NUMBA_CACHE_DIR=$W/numba PYTHONWARNINGS=ignore TRANSFORMERS_VERBOSITY=error TOKENIZERS_PARALLELISM=false PYTHONDONTWRITEBYTECODE=1

retry() { local i; for i in 1 2 3 4 5; do "$@" && return 0; sleep $((i * 8)); done; return 1; }

command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$W/bin" UV_NO_MODIFY_PATH=1 sh
[ -x "$W/venv/bin/python" ] || uv venv -q -p 3.12 "$W/venv"
if [ ! -e "$W/venv/.ok3" ]; then
  retry uv pip install -q -p "$W/venv/bin/python" torch==2.16.0 torchaudio==2.11.1 --index-url https://download.pytorch.org/whl/cpu
  retry uv pip install -q -p "$W/venv/bin/python" numpy==2.5.5 scipy==1.18.1 soundfile==0.14.0 soxr==1.2.0 pyloudnorm==0.2.0 numba==0.68.1 \
    num2words==0.5.14 onnxruntime==1.32.0 sherpa-onnx==2.0.4 praat-parselmouth==0.4.7 transformers==5.27.1 safetensors==0.8.0 \
    huggingface_hub==2.9.0 tokenizers==0.23.3 requests
  touch "$W/venv/.ok3"
fi

if [ "${1:-}" != run ] && [ ! -e "$W/venv/.ok-whisper" ]; then   # second opinion for choose.py; render workers do not need it
  retry uv pip install -q -p "$W/venv/bin/python" faster-whisper==1.2.1 ctranslate2==4.9.5 && touch "$W/venv/.ok-whisper"
fi

hfget() { local d=$1 r=$2 v=$3; shift 3; [ -e "$d/.ok-$v" ] || { retry hf download "$r" --revision "$v" --local-dir "$d" "$@" >/dev/null && touch "$d/.ok-$v"; }; }

runtime() {
  [ -x "$W/d3/acpp/audiocpp_server" ] && return 0
  curl -fsSL --retry 5 -o "$W/d3/acpp.tgz" https://github.com/0xShug0/audio.cpp/releases/download/v0.9.10-preview/audio-v0.9.10-preview-bin-ubuntu-x64-cpu.tar.gz
  echo "be65ad4ba0f2c86093af071f35c8a80e157739632255512779c0c74300cdf8b0  $W/d3/acpp.tgz" | sha256sum -c --quiet
  tar xzf "$W/d3/acpp.tgz" -C "$W/d3/acpp" && rm "$W/d3/acpp.tgz"
}
asr() {
  [ -d "$W/ev/parakeet" ] && return 0
  curl -fsSL --retry 5 https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2 | tar xj -C "$W/ev"
  mv "$W/ev/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8" "$W/ev/parakeet"
}
judges() {
  hfget "$W/ev/vclap" laion/voiceclap-commercial 4e0170bf9a7e29704dd3a26ca92855b3cdd8706c
  hfget "$W/ev/heads" laion/voiceclap-commercial-attribute-heads 8441fbd4050fb670c34453d99b3fdae7e8513667 heads.pt config.json
  hfget "$W/ev/gen" laion/voiceclap-commercial-genuineness 36526b2264d92c61b372248253de4270791f52ee genuineness_head.pt
  hfget "$W/ev/vnet" laion/voicenet-dimension-predictors-commercial cdafe5170561eaadb09f012ed5ae48e4f82b7b91 --include 'regression/*'
  hfget "$W/ev/utmos" prj-beatrice/utmos22-torch-native eecd3e6e7ad9dd794308a4338c3ac7cb34691af9
  hfget "$W/ev/spk" suprim/redimnet2-plus-onnx 9a2023b6956223baf85591b2db7ee62ae63c3603 speaker/redimnet2_plus_fp32.onnx
}

pids=()
runtime & pids+=($!)
retry asr & pids+=($!)
judges & pids+=($!)
[ -s "$W/d3/drama3-small-IQ3_XXS.gguf" ] || { hfget "$W/d3" pentacoxian-dev/drama3-small-GGUF 4a3078e885344bb9b24d511cec389d2726854d15 drama3-small-IQ3_XXS.gguf LICENSE NOTICE & pids+=($!); }
if [ "${1:-}" = --design ] || [ -n "${MXA_DESIGN:-}" ]; then
  [ -s "$W/am/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf" ] || {
    hfget "$W/am" audio-cpp/audio.cpp-gguf 0dc9c9307387635eb7731ae879671026c6994824 Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf & pids+=($!); }
fi
for p in "${pids[@]}"; do wait "$p" || { echo "setup failed" >&2; exit 1; }; done
echo "voice pipeline ready in $W"

if [ "${1:-}" = run ]; then
  Q=$2; NAME=${3:-$(hostname)-$$}
  mkdir -p "$W/kit" "$Q/status"
  echo "{\"t\": $(date +%s), \"phase\": \"ready\"}" > "$Q/status/$NAME.json"
  fails=0
  while [ ! -e "$Q/STOP" ]; do
    if [ ! -e "$HERE/worker.py" ]; then sleep 15; continue; fi
    rm -rf "$W/kit"; mkdir -p "$W/kit"; cp -r "$HERE"/. "$W/kit/"
    code=0; python -u "$W/kit/worker.py" "$Q" "$NAME" "$HERE" || code=$?
    [ "$code" = 0 ] && exit 0
    [ "$code" = 3 ] && continue   # kit changed: reload
    fails=$((fails + 1)); [ "$fails" -gt 20 ] && exit 1
    sleep 10
  done
fi
