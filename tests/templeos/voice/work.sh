#!/bin/bash
# work.sh QUEUE WORKER WORKERS: fetches the engine and renders queued singing and word jobs.
# QUEUE/refs holds god.wav (the audition clip) and s_<singer>.wav with s_<singer>.json (see singers.py).
Q=$(realpath "$1"); HERE=$(dirname "$(realpath "$0")"); shift
mkdir -p /tmp/vox "$Q/out" "$Q/status" "$Q/jobs" && cd /tmp/vox
[ -x acpp/audiocpp_server ] || (mkdir -p acpp && curl -fsSL --retry 5 https://github.com/0xShug0/audio.cpp/releases/download/v0.9.10-preview/audio-v0.9.10-preview-bin-ubuntu-x64-cpu.tar.gz | tar xz -C acpp)
if [ ! -x env/bin/python ]; then
  command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | env UV_NO_MODIFY_PATH=1 sh >/dev/null 2>&1
  export PATH=$HOME/.local/bin:$PATH
  uv venv -q --python 3.12 env && VIRTUAL_ENV=/tmp/vox/env uv pip install -q faster-whisper numpy scipy soundfile praat-parselmouth onnxruntime
fi
CTC=https://huggingface.co/onnx-community/wav2vec2-base-960h-ONNX/resolve/main
[ -s ctc.onnx ] || curl -fsSL --retry 5 -o ctc.onnx $CTC/onnx/model_quantized.onnx
[ -s ctc.json ] || curl -fsSL --retry 5 -o ctc.json $CTC/vocab.json
[ -s cmudict.dict ] || curl -fsSL --retry 5 -o cmudict.dict https://raw.githubusercontent.com/cmusphinx/cmudict/master/cmudict.dict
cp "$HERE/work.py" /tmp/vox/work.py
exec env/bin/python -u /tmp/vox/work.py "$Q" $1 $2
