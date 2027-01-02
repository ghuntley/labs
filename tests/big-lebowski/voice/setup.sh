#!/bin/bash
# Installs the voice studio under $STUDIO (default /tmp/hv). CPU only, about 20 GB of disk. Safe to rerun.
#   setup.sh                install
#   setup.sh QUEUE NAME     install, then record queued jobs as worker NAME until QUEUE/STOP exists
# STUDIO_NOCAST=1 skips the voice designer. STUDIO_CAST=1 only designs voices. With QUEUE/engine/d3srv and an AMX CPU, lines are recorded in batches
# (batch.py) on the 4-bit English build of Drama 3.
set -u
H=${STUDIO:-/tmp/hv}; K=$(cd "$(dirname "$0")" && pwd)
export STUDIO=$H PATH=$H/bin:$PATH HF_HUB_DISABLE_PROGRESS_BARS=1 HF_HUB_DISABLE_TELEMETRY=1 TRANSFORMERS_VERBOSITY=error
export TOKENIZERS_PARALLELISM=false PYTHONWARNINGS=ignore PYTHONDONTWRITEBYTECODE=1
mkdir -p "$H/m" "$H/bin" "$H/work"; cd "$H" || exit 1

get() { # url file
  [ -s "$2" ] && return 0
  for i in 1 2 3 4 5 6; do
    curl -fsSL --retry 3 -C - -o "$2.part" "$1" && mv "$2.part" "$2" && return 0
    sleep $((i * 5))
  done
  echo "could not fetch $1" >&2; return 1
}
again() { for i in 1 2 3 4; do "$@" && return 0; sleep $((i * 8)); done; return 1; }
hf() { # dir repo revision [files]
  local d=$1 r=$2 v=$3; shift 3
  [ -e "$d/.ok" ] && return 0
  again env/bin/hf download "$r" --revision "$v" --local-dir "$d" "$@" >/dev/null && touch "$d/.ok"
}
runtime() {
  [ -x acpp/audiocpp_server ] && return 0
  get https://github.com/0xShug0/audio.cpp/releases/download/v0.9.10-preview/audio-v0.9.10-preview-bin-ubuntu-x64-cpu.tar.gz acpp.tgz || return 1
  echo "be65ad4ba0f2c86093af071f35c8a80e157739632255512779c0c74300cdf8b0  acpp.tgz" | sha256sum -c --quiet || return 1
  mkdir -p acpp && tar xzf acpp.tgz -C acpp && rm acpp.tgz
}
asr() {
  [ -d m/asr ] && return 0
  local a=sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8
  get https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/$a.tar.bz2 m/asr.tbz && tar xjf m/asr.tbz -C m && mv m/$a m/asr && rm m/asr.tbz
}
ears() {
  hf m/clap laion/voiceclap-commercial 4e0170bf9a7e29704dd3a26ca92855b3cdd8706c &&
  hf m/heads laion/voiceclap-commercial-attribute-heads 8441fbd4050fb670c34453d99b3fdae7e8513667 heads.pt config.json &&
  hf m/genuine laion/voiceclap-commercial-genuineness 36526b2264d92c61b372248253de4270791f52ee genuineness_head.pt &&
  hf m/vnet laion/voicenet-dimension-predictors-commercial cdafe5170561eaadb09f012ed5ae48e4f82b7b91 --include 'regression/*'
}

HF=https://huggingface.co
pids=()
RUN=studio.py
if [ -z "${STUDIO_CAST:-}" ] && [ -n "${1:-}" ] && [ -s "$1/engine/d3srv" ] && grep -q amx_int8 /proc/cpuinfo; then
  RUN=batch.py
  [ -x d3srv ] || { cp "$1/engine/d3srv" d3srv.part && chmod +x d3srv.part && mv d3srv.part d3srv; } || exit 1
  [ -e /swapfile ] || (sudo -n fallocate -l 8G /swapfile && sudo -n chmod 600 /swapfile && sudo -n mkswap /swapfile && sudo -n swapon /swapfile) >/dev/null 2>&1
fi
[ $RUN = batch.py ] && [ -n "${STUDIO_NOCAST:-}" ] || { runtime & pids+=($!); }
asr & pids+=($!)
if [ $RUN = batch.py ]; then get $HF/ps-naman/drama-3-en-hi-gguf/resolve/3f0c7e68d71fd166250900ef160effec4c6e15e2/drama3-en-hi-rtx4080_q4k_primary.gguf m/v2.gguf & pids+=($!)
elif [ -z "${STUDIO_CAST:-}" ]; then get $HF/pentacoxian-dev/drama3-small-GGUF/resolve/4a3078e885344bb9b24d511cec389d2726854d15/drama3-small-IQ3_XXS.gguf m/drama.gguf & pids+=($!); fi
[ -n "${STUDIO_NOCAST:-}" ] || { get $HF/audio-cpp/audio.cpp-gguf/resolve/0dc9c9307387635eb7731ae879671026c6994824/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf m/qwen.gguf & pids+=($!); }
get $HF/suprim/redimnet2-plus-onnx/resolve/9a2023b6956223baf85591b2db7ee62ae63c3603/speaker/redimnet2_plus_fp32.onnx m/spk.onnx & pids+=($!)
get $HF/OpenVoiceOS-Model-Exports/utmos-onnx/resolve/417c324a2fbdaea0ed5db3c719ff108e18b8f019/utmos22_strong.onnx m/utmos.onnx & pids+=($!)

if [ ! -e env/.hv ]; then
  command -v uv >/dev/null || again sh -c 'curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$STUDIO/bin" UV_NO_MODIFY_PATH=1 sh' >/dev/null
  [ -x env/bin/python ] || uv venv -q --python 3.12 env || exit 1
  again uv pip install -q -p env/bin/python torch==2.16.0 --index-url https://download.pytorch.org/whl/cpu || exit 1
  again uv pip install -q -p env/bin/python numpy scipy soundfile soxr pyloudnorm num2words onnxruntime sherpa-onnx praat-parselmouth \
    transformers==5.27.1 safetensors huggingface_hub || exit 1
  touch env/.hv
fi
ears & pids+=($!)
for p in "${pids[@]}"; do wait "$p" || { echo "setup failed" >&2; exit 1; }; done
echo "studio ready in $H"
[ -z "${1:-}" ] && exit 0

Q=$1; NAME=${2:-$(hostname)}
mkdir -p "$Q/status"
fails=0
while [ ! -e "$Q/STOP" ]; do
  rm -rf "$H/kit"; mkdir -p "$H/kit"; cp "$K"/{batch,ears,judge,studio}.py "$H/kit/"
  env/bin/python -u "$H/kit/$RUN" "$Q" "$NAME" "$K"; code=$?
  [ $code = 0 ] && exit 0
  [ $code = 3 ] && continue   # the kit changed
  fails=$((fails + 1)); [ $fails -gt 15 ] && exit 1
  sleep 10
done
