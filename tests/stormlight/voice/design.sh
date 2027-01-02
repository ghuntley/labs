#!/bin/bash
# Designs the reference clip of every voice in voices.json with Qwen3-TTS VoiceDesign.   design.sh WORKDIR
set -e
K=$(dirname "$(readlink -f "$0")"); W=$(readlink -f "$1"); L=$W/design; mkdir -p "$L/bin" "$L/out"
[ -x "$L/bin/audiocpp_cli" ] || curl -fsSL --retry 5 https://github.com/0xShug0/audio.cpp/releases/download/v0.9.10-preview/audio-v0.9.10-preview-bin-ubuntu-x64-cpu.tar.gz | tar xz -C "$L/bin"
[ -f "$L/q.gguf" ] || { curl -fsSL --retry 5 -o "$L/q.part" https://huggingface.co/audio-cpp/audio.cpp-gguf/resolve/main/Qwen3-TTS-12Hz-1.7B-VoiceDesign-GGUF/qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf && mv "$L/q.part" "$L/q.gguf"; }
python3 - "$K" "$L" <<'P'
import json, os, sys
K, L = sys.argv[1:]
V = json.load(open(f'{K}/voices.json'))['voices']
json.dump([{'id': i, 'text': v['text'], 'seed': v['seed'], 'options': {'instruct': v['design'], 'language': 'English', 'max_tokens': '180'}}
           for i, v in V.items() if not os.path.exists(f'{L}/out/{i}.wav')], open(f'{L}/req.json', 'w'))
P
cd "$L/bin"
./audiocpp_cli --family qwen3_tts --task vdes --backend cpu --threads "$(nproc)" --model "$L/q.gguf" --request-sequence "$L/req.json" --out-dir "$L/out"
