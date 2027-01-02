#!/bin/bash
# setup.sh QUEUE WORKER WORKERS: fetches the speech engine and renders queued lines.
Q=$(realpath "$1"); HERE=$(dirname "$(realpath "$0")"); shift
mkdir -p /tmp/vox "$Q/out" "$Q/status" && cd /tmp/vox
[ -x acpp/audiocpp_server ] || (mkdir -p acpp && curl -fsSL --retry 5 https://github.com/0xShug0/audio.cpp/releases/download/v0.9.10-preview/audio-v0.9.10-preview-bin-ubuntu-x64-cpu.tar.gz | tar xz -C acpp)
[ -s voxcpm2-q8_0.gguf ] || curl -fsSL --retry 5 -o voxcpm2-q8_0.gguf https://huggingface.co/audio-cpp/audio.cpp-gguf/resolve/main/VoxCPM2-GGUF/voxcpm2-q8_0.gguf
if [ ! -x env/bin/python ]; then
  command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | env UV_NO_MODIFY_PATH=1 sh >/dev/null 2>&1
  export PATH=$HOME/.local/bin:$PATH
  uv venv -q --python 3.12 env && VIRTUAL_ENV=/tmp/vox/env uv pip install -q faster-whisper numpy scipy soundfile praat-parselmouth
fi
cp "$HERE/render.py" /tmp/vox/render.py
exec env/bin/python -u /tmp/vox/render.py "$Q" $1 $2
