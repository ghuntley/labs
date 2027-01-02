#!/bin/bash
# usage: QUEUE/kit/run.sh NAME [--install]    Installs the voice studio in /tmp/st and serves the queue until STOP appears.
K=$(dirname "$(readlink -f "$0")"); Q=$(dirname "$K"); ME=$1; H=${STUDIO:-/tmp/st}; export STUDIO=$H
mkdir -p $H/m $H/bin $Q/status; cd $H
echo "setup $(nproc)cpu $(free -g | awk '/Mem/{print $2}')G" > $Q/status/$ME
grep -q amx_int8 /proc/cpuinfo || { echo "SETUP_FAILED no amx" > $Q/status/$ME; echo SETUP_FAILED; exit 1; }
get() { [ -s "$2" ] && return 0; for i in 1 2 3 4 5 6; do curl -fsSL --retry 3 -C - -o "$2.part" "$1" && mv "$2.part" "$2" && return 0; sleep $((i*5)); done; echo "failed $1" >> $H/err; return 1; }
HF=https://huggingface.co; GH=https://github.com/k2-fsa/sherpa-onnx/releases/download
rm -f $H/err
command -v ffmpeg >/dev/null || (sudo apt-get update -qq && sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ffmpeg) >/dev/null 2>&1
get $HF/ps-naman/drama-3-en-hi-gguf/resolve/3f0c7e68d71fd166250900ef160effec4c6e15e2/drama3-en-hi-rtx4080_q4k_primary.gguf m/v2.gguf &
get $HF/OpenVoiceOS-Model-Exports/utmos-onnx/resolve/main/utmos22_strong.onnx m/utmos.onnx &
get $HF/steveway/wav2vec2-large-robust-12-ft-emotion-msp-dim_onnx/resolve/main/wav2vec2-large-robust-12-ft-emotion-msp-dim.onnx m/dim.onnx &
get $GH/speaker-recongition-models/wespeaker_en_voxceleb_resnet34_LM.onnx m/spk.onnx &
[ -d m/asr ] || { (get $GH/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2 m/asr.tbz && cd m && tar xjf asr.tbz && mv sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8 asr && rm asr.tbz || echo "failed asr" >> $H/err) & }
if [ ! -f env/ok ]; then
    export PATH=$H/bin:$HOME/.local/bin:$PATH
    command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$H/bin" UV_NO_MODIFY_PATH=1 sh >/dev/null 2>&1
    uv venv -q --allow-existing --python 3.12 env && VIRTUAL_ENV=$H/env uv pip install -q numpy scipy soundfile sherpa-onnx onnxruntime praat-parselmouth num2words && touch env/ok
fi
wait
[ -f env/ok ] && [ ! -s $H/err ] || { { echo SETUP_FAILED; cat $H/err; } > $Q/status/$ME; cat $Q/status/$ME; exit 1; }
[ "$2" = --install ] && exit 0
n=0
while [ ! -e $Q/STOP ] && [ $n -lt 20 ]; do
  cp $K/*.py $H/; cp $K/d3srv $H/d3srv.new && chmod +x $H/d3srv.new && mv $H/d3srv.new $H/d3srv
  EAR=$H/m env/bin/python -u $H/studio.py $Q $ME 2> >(grep --line-buffered -v libncurses >&2)
  rc=$?; [ $rc -eq 0 ] && break
  [ $rc -ne 3 ] && { n=$((n+1)); sleep 10; }
done
cat $Q/status/$ME
