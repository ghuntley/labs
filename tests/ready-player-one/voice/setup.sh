#!/bin/bash
# Installs the recording studio in $STUDIO (default /tmp/studio) and, given a queue, records from it.
#   bash setup.sh [QUEUE WORKER WORKERS]
# Fish Audio Drama 3 (drama3-small GGUF, Fish Audio Community License) performs every line on CPU
# through audio.cpp. The listening models only choose between takes. NODRAMA=1 skips the 10 GB model.
H=${STUDIO:-/tmp/studio}; K=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$H/acpp" "$H/m" "$H/bin" "$H/ev"; cd "$H" || exit 1
export PATH=$H/bin:$HOME/.local/bin:$PATH HF_HUB_DISABLE_PROGRESS_BARS=1 HF_HUB_DISABLE_TELEMETRY=1 TOKENIZERS_PARALLELISM=false PYTHONWARNINGS=ignore TRANSFORMERS_VERBOSITY=error PYTHONDONTWRITEBYTECODE=1
get() {
  [ -s "$2" ] && return 0
  for i in 1 2 3 4 5 6; do curl -fsSL --retry 3 -C - -o "$2.part" "$1" && mv "$2.part" "$2" && return 0; sleep $((i * 5)); done
  echo "could not fetch $1"; return 1
}
HF=https://huggingface.co; GH=https://github.com/k2-fsa/sherpa-onnx/releases/download
pids=(); bg() { get "$1" "$2" & pids+=($!); }
if [ -z "$NODRAMA" ]; then
  [ -x acpp/audiocpp_server ] || { (get https://github.com/0xShug0/audio.cpp/releases/download/v0.9.10-preview/audio-v0.9.10-preview-bin-ubuntu-x64-cpu.tar.gz a.tgz && tar xzf a.tgz -C acpp && rm a.tgz) & pids+=($!); }
  rm -f m/drama.failed
  ( get $HF/pentacoxian-dev/drama3-small-GGUF/resolve/4a3078e885344bb9b24d511cec389d2726854d15/drama3-small-IQ3_XXS.gguf m/drama.gguf || touch m/drama.failed ) > dl.log 2>&1 &
fi
bg $HF/OpenVoiceOS-Model-Exports/utmos-onnx/resolve/main/utmos22_strong.onnx m/utmos.onnx
bg $GH/speaker-recongition-models/3dspeaker_speech_campplus_sv_en_voxceleb_16k.onnx m/spk.onnx
[ -d m/asr ] || { (cd m && curl -fsSL --retry 5 $GH/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2 | tar xj && mv sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8 asr) & pids+=($!); }
if [ ! -f env/ok2 ]; then
  command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$H/bin" UV_NO_MODIFY_PATH=1 sh >/dev/null 2>&1
  export VIRTUAL_ENV=$H/env
  { uv venv -q --allow-existing --python 3.12 env &&
    uv pip install -q torch==2.16.0 --index-url https://download.pytorch.org/whl/cpu &&
    uv pip install -q numpy scipy soundfile sherpa-onnx onnxruntime praat-parselmouth num2words pyloudnorm transformers==5.27.1 safetensors huggingface_hub &&
    touch env/ok2; } || { echo "python setup failed"; exit 1; }
fi
if [ ! -f ev/ok ]; then
  env/bin/python - <<'P' || { echo "judge download failed"; exit 1; }
from huggingface_hub import snapshot_download as s
s('laion/voiceclap-commercial', revision='4e0170bf9a7e29704dd3a26ca92855b3cdd8706c', local_dir='ev/vclap')
s('laion/voiceclap-commercial-attribute-heads', revision='8441fbd4050fb670c34453d99b3fdae7e8513667', local_dir='ev/heads', allow_patterns=['heads.pt', 'config.json'])
s('laion/voiceclap-commercial-genuineness', revision='36526b2264d92c61b372248253de4270791f52ee', local_dir='ev/gen', allow_patterns=['genuineness_head.pt'])
s('laion/voicenet-dimension-predictors-commercial', revision='cdafe5170561eaadb09f012ed5ae48e4f82b7b91', local_dir='ev/vnet', allow_patterns=['regression/*'])
P
  touch ev/ok
fi
for p in "${pids[@]}"; do wait "$p" || { echo "download failed"; exit 1; }; done
echo "studio ready"
[ -z "$1" ] && { wait; exit 0; }
fails=0
while [ $fails -lt 10 ]; do
  rm -rf "$H/kit"; mkdir -p "$H/kit"; cp "$K"/*.py "$H/kit/"
  STUDIO=$H env/bin/python -u "$H/kit/studio.py" "$1" "$2" "$3" "$K" && exit 0
  [ $? = 3 ] || { fails=$((fails + 1)); sleep 10; }
  [ -e "$1/STOP" ] && exit 0
done
exit 1
