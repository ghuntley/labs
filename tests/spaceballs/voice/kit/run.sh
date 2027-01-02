#!/bin/bash
# bash run.sh start QUEUE NAME   installs the studio in /tmp/studio and serves the queue in the background
# bash run.sh wait [SECS]        waits, then prints recent progress
# With QUEUE/engine/d3srv, a batched build of audio.cpp, many takes are performed at once.
# Without it, stock audio.cpp performs them one by one. CAST=1 stops after the auditions.
K=$(dirname "$(readlink -f "$0")"); H=${STUDIO:-/tmp/studio}; L=$H.log
if [ "$1" = wait ]; then
  end=$((SECONDS + ${2:-1500}))
  while [ $SECONDS -lt $end ] && ! grep -q '^EXIT' $L 2>/dev/null; do sleep 15; done
  tail -n 5 $L; exit 0
fi
if [ "$1" = start ]; then
  T="tmux"; [ -f /exec-daemon/tmux.portal.conf ] && T="tmux -f /exec-daemon/tmux.portal.conf"
  Q=$(readlink -f "$2"); rm -f $L
  $T has-session -t studio 2>/dev/null || $T new-session -d -s studio "STUDIO='$H' CAST='$CAST' STUDIO_IDLE='$STUDIO_IDLE' bash '$K/run.sh' serve '$Q' '$3' >> $L 2>&1; echo EXIT \$? >> $L"
  exit 0
fi
Q=$2; ME=$3
mkdir -p $H/acpp $H/m $H/bin $H/w $H/kit $Q/status $Q/castout; cd $H
note() { echo "{\"t\": $(date +%s), \"phase\": \"$1\"}" > $Q/status/$ME.json; echo "$1"; }
BATCH=; [ -f $Q/engine/d3srv ] && grep -q amx_int8 /proc/cpuinfo && BATCH=1
note installing
get() { [ -s "$2" ] && return 0; for i in 1 2 3 4 5 6; do curl -fsSL --retry 3 -C - -o "$2.part" "$1" && mv "$2.part" "$2" && return 0; sleep $((i*5)); done; touch $H/err; return 1; }
HF=https://huggingface.co; GH=https://github.com/k2-fsa/sherpa-onnx/releases/download
rm -f $H/err
if [ -n "$CAST" ]; then true & else get $HF/ps-naman/drama-3-en-hi-gguf/resolve/3f0c7e68d71fd166250900ef160effec4c6e15e2/drama3-en-hi-rtx4080_q4k_primary.gguf m/v2.gguf & fi; big=$!
pids=()
bg() { get "$1" "$2" & pids+=($!); }
bg $HF/OpenVoiceOS-Model-Exports/utmos-onnx/resolve/main/utmos22_strong.onnx m/utmos.onnx
bg $HF/steveway/wav2vec2-large-robust-12-ft-emotion-msp-dim_onnx/resolve/main/wav2vec2-large-robust-12-ft-emotion-msp-dim.onnx m/dim.onnx
bg $HF/Voldorn/emotion2vec-plus-large-onnx/resolve/main/emotion2vec_plus_large.onnx m/e2v.onnx
bg $GH/speaker-recongition-models/wespeaker_en_voxceleb_resnet34_LM.onnx m/spk.onnx
[ -d m/asr ] || { (get $GH/asr-models/sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8.tar.bz2 m/asr.tbz && (cd m && tar xjf asr.tbz && mv sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8 asr && rm asr.tbz) || touch $H/err) & pids+=($!); }
if [ -n "$(ls $Q/cast 2>/dev/null)" ] && [ ! -e $Q/CASTDONE ]; then
  bg $HF/audio-cpp/audio.cpp-gguf/resolve/main/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf m/qwen.gguf
  bg $HF/pirisman-weber/wav2vec2-large-robust-24-ft-age-gender-onnx/resolve/main/onnx/model_quantized.onnx m/age.onnx
  ACPP=1
fi
[ -z "$BATCH" ] && ACPP=1
[ -n "$ACPP" ] && [ ! -x acpp/audiocpp_server ] && { (get https://github.com/0xShug0/audio.cpp/releases/download/v0.9.10-preview/audio-v0.9.10-preview-bin-ubuntu-x64-cpu.tar.gz a.tgz && tar xzf a.tgz -C acpp && rm a.tgz) & pids+=($!); }
if [ ! -f env/ok ]; then
  export PATH=$H/bin:$HOME/.local/bin:$PATH
  command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR="$H/bin" UV_NO_MODIFY_PATH=1 sh >/dev/null 2>&1
  uv venv -q --allow-existing --python 3.12 env && VIRTUAL_ENV=$H/env uv pip install -q numpy scipy soundfile sherpa-onnx onnxruntime praat-parselmouth num2words && touch env/ok || touch $H/err
fi
for p in "${pids[@]}"; do wait $p; done
[ -e $H/err ] && { note 'setup failed'; exit 1; }
cp $K/*.py $H/kit/
export STUDIO=$H KIT=$K STUDIO_IDLE=${STUDIO_IDLE:-7200} D3_STOCK=$([ -z "$BATCH" ] && echo 1)
[ -s m/qwen.gguf ] && env/bin/python -u $H/kit/audition.py $Q $ME
[ -n "$CAST" ] && { note 'auditions done'; exit 0; }
note 'waiting for model'
wait $big || { note 'setup failed: model'; exit 1; }
[ -n "$BATCH" ] && cp $Q/engine/d3srv $H/d3srv.new && chmod +x $H/d3srv.new && mv $H/d3srv.new $H/d3srv
for i in $(seq 10); do
  cp $K/*.py $H/kit/
  env/bin/python -u $H/kit/batch.py $Q $ME && exit 0
  [ -e $Q/STOP ] && exit 0
  sleep 10
done
note 'gave up'; exit 1
