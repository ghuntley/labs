#!/bin/bash
# Installs the recording studio in $STUDIO (default /tmp/dr) and, given a queue, records from it.
#   bash studio.sh                 install only
#   bash studio.sh QUEUE [NAME]    install, then record until the queue holds a STOP file
#   CAST=1 bash studio.sh          also fetch the casting tools
# Any number of machines may serve one queue, each under its own NAME.
# Lines are performed by Fish Audio Drama 3 (pruned 4-bit English build) through audio.cpp.
# With a batched build of audio.cpp at $D3SRV or QUEUE/engine/d3srv, many takes are performed at once.
# Built with Fish Audio.
H=${STUDIO:-/tmp/dr}; K=$(cd "$(dirname "$0")" && pwd); KIT=${KIT:-$K/kit}
Q=$1; ME=${2:-local}; [ -n "$Q" ] && Q=$(readlink -f "$Q")
note() { echo "$1"; [ -n "$Q" ] && mkdir -p "$Q/status" && echo "{\"t\": $(date +%s), \"phase\": \"$1\"}" > "$Q/status/$ME.json"; }
mkdir -p "$H/acpp" "$H/m" "$H/bin" "$H/w" "$H/ev" "$H/z" "$H/kit"; cd "$H" || exit 1
export PATH=$H/bin:$HOME/.local/bin:$PATH HF_HUB_DISABLE_PROGRESS_BARS=1 TRANSFORMERS_VERBOSITY=error
note installing
[ -z "$D3SRV" ] && [ -n "$Q" ] && [ -f "$Q/engine/d3srv" ] && D3SRV=$Q/engine/d3srv
get() {
  [ -s "$2" ] && return 0
  for i in 1 2 3 4 5 6; do curl -fsSL --retry 3 -C - -o "$2.part" "$1" && mv "$2.part" "$2" && return 0; sleep $((i * 5)); done
  echo "could not fetch $1"; return 1
}
HF=https://huggingface.co; GH=https://github.com/k2-fsa/sherpa-onnx/releases/download
pids=(); bg() { get "$1" "$2" & pids+=($!); }
[ -x acpp/audiocpp_server ] || { (get https://github.com/0xShug0/audio.cpp/releases/download/v0.9.10-preview/audio-v0.9.10-preview-bin-ubuntu-x64-cpu.tar.gz a.tgz && tar xzf a.tgz -C acpp && rm a.tgz) & pids+=($!); }
bg $HF/ps-naman/drama-3-en-hi-gguf/resolve/3f0c7e68d71fd166250900ef160effec4c6e15e2/drama3-en-hi-rtx4080_q4k_primary.gguf m/v2.gguf
bg $HF/OpenVoiceOS-Model-Exports/utmos-onnx/resolve/main/utmos22_strong.onnx m/utmos.onnx
bg $HF/steveway/wav2vec2-large-robust-12-ft-emotion-msp-dim_onnx/resolve/main/wav2vec2-large-robust-12-ft-emotion-msp-dim.onnx m/dim.onnx
bg $HF/Voldorn/emotion2vec-plus-large-onnx/resolve/main/emotion2vec_plus_large.onnx m/e2v.onnx
bg $GH/speaker-recongition-models/wespeaker_en_voxceleb_resnet34_LM.onnx m/spk.onnx
[ -d m/asr ] || { (cd m && curl -fsSL --retry 5 $GH/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2 | tar xj && mv sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8 asr) & pids+=($!); }
if [ -n "$CAST" ]; then
  bg $HF/pirisman-weber/wav2vec2-large-robust-24-ft-age-gender-onnx/resolve/main/onnx/model_quantized.onnx m/age.onnx
  bg $HF/audio-cpp/audio.cpp-gguf/resolve/main/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf m/qwen.gguf
  for f in backbone-ptq zac-keep2 spk-encoder; do bg $HF/Zyphra/ZONOS3-Mini/resolve/main/gguf/$f.gguf z/$f.gguf; done
  [ -d zr ] || { git clone -q --depth 1 --filter=blob:none --sparse https://github.com/Zyphra/ZONOS3-Mini zr && git -C zr sparse-checkout set assets; }
fi
if [ ! -f tenv/ok ]; then
  command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$H/bin" UV_NO_MODIFY_PATH=1 sh >/dev/null 2>&1
  export VIRTUAL_ENV=$H/tenv
  { uv venv -q --allow-existing --python 3.12 tenv &&
    uv pip install -q torch==2.16.0 --index-url https://download.pytorch.org/whl/cpu &&
    uv pip install -q numpy scipy soundfile sherpa-onnx onnxruntime praat-parselmouth num2words transformers==5.27.1 safetensors huggingface_hub pyarrow fsspec &&
    touch tenv/ok; } || { note "python setup failed"; exit 1; }
fi
if [ ! -f ev/wavlm/ok ]; then
  mkdir -p ev/wavlm
  get $HF/microsoft/wavlm-large/resolve/main/config.json ev/wavlm/backbone.json
  tenv/bin/python -c "from huggingface_hub import snapshot_download as s; s('tiantiaf/wavlm-large-narrow-accent', local_dir='ev/wavlm', allow_patterns=['*.safetensors'])" && touch ev/wavlm/ok
fi
if [ -n "$CAST" ] && [ ! -f ev/ok ]; then
  mkdir -p ev/xlsr-cfg
  get $HF/facebook/wav2vec2-large-xlsr-53/resolve/main/config.json ev/xlsr-cfg/config.json
  tenv/bin/python - <<'P' && touch ev/ok
from huggingface_hub import snapshot_download as s
s('Jzuluaga/accent-id-commonaccent_xlsr-en-english', local_dir='ev/xlsr', allow_patterns=['*.ckpt'])
s('laion/voiceclap-commercial', revision='4e0170bf9a7e29704dd3a26ca92855b3cdd8706c', local_dir='ev/vclap')
s('laion/voiceclap-commercial-attribute-heads', revision='8441fbd4050fb670c34453d99b3fdae7e8513667', local_dir='ev/heads', allow_patterns=['heads.pt', 'config.json'])
s('laion/voiceclap-commercial-genuineness', revision='36526b2264d92c61b372248253de4270791f52ee', local_dir='ev/gen', allow_patterns=['genuineness_head.pt'])
s('laion/voicenet-dimension-predictors-commercial', revision='cdafe5170561eaadb09f012ed5ae48e4f82b7b91', local_dir='ev/vnet', allow_patterns=['regression/*'])
P
fi
note "waiting for model"
for p in "${pids[@]}"; do wait "$p" || { note "download failed"; exit 1; }; done
echo "studio ready"
[ -z "$Q" ] && exit 0
[ -n "$D3SRV" ] && [ ! "$D3SRV" -ef d3srv ] && cp "$D3SRV" d3srv.new && chmod +x d3srv.new && mv d3srv.new d3srv
export STUDIO=$H KIT STUDIO_IDLE=${STUDIO_IDLE:-7200}
{ [ -x d3srv ] && grep -q amx_int8 /proc/cpuinfo; } || export D3_STOCK=1
for i in $(seq 10); do
  cp "$KIT"/*.py "$H/kit/"
  tenv/bin/python -u "$H/kit/batch.py" "$Q" "$ME" && { echo "STUDIO DONE"; exit 0; }
  [ -e "$Q/STOP" ] && { echo "STUDIO DONE"; exit 0; }
  sleep 10
done
note "gave up"; exit 1
