#!/bin/bash
# Build-once setup for the recording server. ZONOS = checkout of github.com/Zyphra/ZONOS3.
set -e
cd "$ZONOS/servers/ggml"
mkdir -p gguf
for f in backbone-ptq-edit.gguf zac-keep2.gguf spk-encoder.gguf; do
  [ -f gguf/$f ] || curl -fL -o gguf/$f https://huggingface.co/Zyphra/ZONOS3-Mini/resolve/main/gguf/$f
done
[ -f gguf/steer2.gguf ] || PYTHONPATH=../../model/src python3 ../../tools/convert_gguf.py steer ../../assets/steering/studio_bundle_mect60k_x10.json -o gguf/steer2.gguf
exec ./build/zonos3-server gguf/backbone-ptq-edit.gguf --steer gguf/steer2.gguf --cpu --batch 6 --zac-threads 2 --max 900 \
  --tts-default-voices-dir "" --laci-heads en_us=../../assets/laci_heads/zonos3_mini_heads.json --studio-projects-dir /tmp/zonos-projects
