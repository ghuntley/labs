#!/bin/bash
# Installs the recording studio in $STUDIO (default /tmp/studio) on a Linux x86-64
# machine with 16 GB of memory and 25 GB of free disk. No GPU is needed.
#
#   bash studio.sh [QUEUE] [NAME]   install, then record queued lines until the queue has been idle a while
#   bash studio.sh --install        install only
#
# Lines are performed by Fish Audio Drama 3 (a GGUF under the Fish Audio Community
# License) through audio.cpp. With an AMX CPU and QUEUE/engine/d3srv, a build of audio.cpp
# that performs many takes side by side, batch.py does the work; otherwise record.py does.
# The other models only listen to takes and choose between them.
# STUDIO_DESIGN=1 also fetches the Qwen3-TTS voice designer used for casting.
set -u
KIT=$(cd "$(dirname "$0")" && pwd)
H=${STUDIO:-/tmp/studio}
mkdir -p "$H"/{acpp,m/clap,m/vnet,bin} && cd "$H" || exit 1
export STUDIO=$H PATH=$H/bin:$HOME/.local/bin:$PATH PYTHONDONTWRITEBYTECODE=1
export HF_HOME=${HF_HOME:-$H/hf} HF_HUB_DISABLE_PROGRESS_BARS=1 HF_HUB_DISABLE_TELEMETRY=1 TOKENIZERS_PARALLELISM=false TRANSFORMERS_VERBOSITY=error

Q=${1:-$(dirname "$KIT")}; NAME=${2:-}
[ "$Q" = --install ] && Q=
[ -s "$H/name" ] || echo "w$(hostname | tr -cd 'a-z0-9' | tail -c 4)$((RANDOM % 900 + 100))" > "$H/name"
NAME=${NAME:-$(cat "$H/name")}
note() { [ -n "$Q" ] && { mkdir -p "$Q/status"; echo "{\"t\": $(date +%s), \"phase\": \"$1\"}" > "$Q/status/$NAME.json"; }; echo "$1"; }

fetch() {
  [ -s "$2" ] && return 0
  for i in 1 2 3 4 5 6; do
    curl -fsSL --retry 3 -C - -o "$2.part" "$1" && mv "$2.part" "$2" && return 0
    sleep $((i * 5))
  done
  echo "could not fetch $1"; return 1
}
pids=()
hf() { fetch "https://huggingface.co/$1/resolve/$2/$3" "m/$4" & pids+=($!); }

note installing
[ -e /swapfile ] || (sudo -n fallocate -l 8G /swapfile && sudo -n chmod 600 /swapfile && sudo -n mkswap /swapfile && sudo -n swapon /swapfile) >/dev/null 2>&1
run=record
if [ -s "$Q/engine/d3srv" ] && grep -q amx_int8 /proc/cpuinfo; then
  run=batch
  [ -x d3srv ] || { cp "$Q/engine/d3srv" d3srv.new && chmod +x d3srv.new && mv d3srv.new d3srv; }
fi
if [ $run = record ] || [ -n "${STUDIO_DESIGN:-}" ]; then
  [ -x acpp/audiocpp_server ] || {
    (fetch https://github.com/0xShug0/audio.cpp/releases/download/v0.9.10-preview/audio-v0.9.10-preview-bin-ubuntu-x64-cpu.tar.gz a.tgz &&
      tar xzf a.tgz -C acpp && rm a.tgz) & pids+=($!)
  }
fi
[ -z "${STUDIO_DESIGN:-}" ] ||
  hf audio-cpp/audio.cpp-gguf 0dc9c9307387635eb7731ae879671026c6994824 Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf design.gguf

# The performer: an English-pruned 4-bit build of Fish Audio Drama 3.
fetch https://huggingface.co/ps-naman/drama-3-en-hi-gguf/resolve/3f0c7e68d71fd166250900ef160effec4c6e15e2/drama3-en-hi-rtx4080_q4k_primary.gguf m/v2.gguf & pids+=($!)

# Listeners: words, identity, naturalness, energy and feeling.
hf suprim/redimnet2-plus-onnx 9a2023b6956223baf85591b2db7ee62ae63c3603 speaker/redimnet2_plus_fp32.onnx spk.onnx
hf OpenVoiceOS-Model-Exports/utmos-onnx 417c324a2fbdaea0ed5db3c719ff108e18b8f019 utmos22_strong.onnx mos.onnx
hf steveway/wav2vec2-large-robust-12-ft-emotion-msp-dim_onnx 9c9f2c247fa2731c799048c54da2e4e79516298d wav2vec2-large-robust-12-ft-emotion-msp-dim.onnx dim.onnx
for f in config.json configuration_voiceclap.py modeling_voiceclap.py model.safetensors preprocessor_config.json tokenizer.json tokenizer_config.json; do
  hf laion/voiceclap-commercial 4e0170bf9a7e29704dd3a26ca92855b3cdd8706c $f clap/$f
done
hf laion/voiceclap-commercial-attribute-heads 8441fbd4050fb670c34453d99b3fdae7e8513667 heads.pt heads.pt
hf laion/voiceclap-commercial-genuineness 36526b2264d92c61b372248253de4270791f52ee genuineness_head.pt genuine.pt
(
  for d in AROU VALN TENS VULN WARM STNC ATCK VOLT RANG EMPH TEMP DFLU RESP ESTH CLRT SMTH ROUG BRGT GEND AGEV RCQL BKGN \
           S_AUTH S_WHIS S_PLAY S_DRAM S_RANT S_CONV S_CASU S_FORM S_NARR S_STRY S_CART S_NEWS R_NASL R_CHST; do
    fetch "https://huggingface.co/laion/voicenet-dimension-predictors-commercial/resolve/cdafe5170561eaadb09f012ed5ae48e4f82b7b91/regression/$d.pt" "m/vnet/$d.pt" || exit 1
  done
) & pids+=($!)
[ -d m/asr ] || {
  A=sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8
  (fetch "https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/$A.tar.bz2" m/asr.tbz &&
    python3 -c "import tarfile; tarfile.open('m/asr.tbz').extractall('m')" && mv "m/$A" m/asr && rm m/asr.tbz) & pids+=($!)
}

if [ ! -f env/ready ]; then
  command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$H/bin" UV_NO_MODIFY_PATH=1 sh >/dev/null 2>&1
  uv venv -q --allow-existing --python 3.12 env &&
    VIRTUAL_ENV=$H/env uv pip install -q torch==2.16.0 --index-url https://download.pytorch.org/whl/cpu &&
    VIRTUAL_ENV=$H/env uv pip install -q numpy scipy soundfile soxr sherpa-onnx onnxruntime praat-parselmouth num2words rapidfuzz \
      transformers==5.27.1 safetensors pyloudnorm &&
    touch env/ready || { note 'setup failed'; exit 1; }
fi
for p in "${pids[@]}"; do wait "$p" || { note 'setup failed'; exit 1; }; done
note ready
[ -z "$Q" ] && exit 0
# The workers exit 3 when the scripts in the queue changed, so edits reach running workers.
fails=0
while [ ! -e "$Q/STOP" ]; do
  rm -rf "$H/kit"; mkdir -p "$H/kit"; cp "$KIT"/*.py "$KIT"/*.json "$H/kit/" 2>/dev/null
  [ $run = record ] && ln -sf v2.gguf m/drama.gguf
  env/bin/python -u "$H/kit/$run.py" "$Q" "$NAME" "$KIT"; code=$?
  [ $code = 0 ] && { echo "STUDIO FINISHED"; exit 0; }
  [ $code = 3 ] && continue
  fails=$((fails + 1)); [ $fails -gt 6 ] && { note 'gave up'; exit 1; }
  sleep 10
done
echo "STUDIO FINISHED"
