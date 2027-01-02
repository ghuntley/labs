#!/bin/bash
# Builds and starts zonos3-server for casting. ZONOS=/tmp/z/ZONOS3-Mini bash zonos.sh
set -e
Z=${ZONOS:-/tmp/z/ZONOS3-Mini}
[ -d "$Z" ] || git clone --depth 1 --recurse-submodules --shallow-submodules https://github.com/Zyphra/ZONOS3-Mini "$Z"
cd "$Z/servers/ggml"; mkdir -p gguf
for f in backbone-ptq-edit zac-keep2 spk-encoder steer; do
  [ -s gguf/$f.gguf ] || { curl -fsSL --retry 5 -o gguf/$f.part https://huggingface.co/Zyphra/ZONOS3-Mini/resolve/main/gguf/$f.gguf && mv gguf/$f.part gguf/$f.gguf; }
done
if [ ! -x build/zonos3-server ]; then
  CC=gcc CXX=g++ cmake -B build -DCMAKE_BUILD_TYPE=Release
  # Audition lines are plain words, so a pass-through stands in for the Rust text normaliser.
  mkdir -p build/textnorm/release
  cat > build/tn.c <<'C'
#include "zyphra_textnorm.h"
#include <stdlib.h>
#include <string.h>
static char *dup_(const char *t, size_t n) { char *o = malloc(n + 1); memcpy(o, t, n); o[n] = 0; return o; }
zyphra_textnorm *zyphra_textnorm_new(const char *t, size_t n) { return malloc(4); }
void zyphra_textnorm_delete(zyphra_textnorm *t) { free(t); }
char *zyphra_textnorm_normalize(const zyphra_textnorm *tn, const char *t, size_t n, const char *l, size_t m) { return dup_(t, n); }
char *zyphra_textnorm_collapse_line_breaks(const char *t, size_t n) { return dup_(t, n); }
int zyphra_textnorm_supported(const char *l, size_t n) { return 0; }
void zyphra_textnorm_free(char *s) { free(s); }
C
  gcc -c -O2 -fPIC -I../../third_party/zyphra-textnorm/include build/tn.c -o build/tn.o
  ar rcs build/textnorm/release/libzyphra_textnorm.a build/tn.o
  cmake --build build -j 4 --target zonos3-server spk-encoder-cli
fi
H=../../assets/laci_heads/zonos3_mini_heads.json
exec ./build/zonos3-server gguf/backbone-ptq-edit.gguf --cpu --port 1919 --batch 6 --zac-threads 2 --max 600 \
  --laci-heads en_us=$H --laci-heads en_gb=$H --tts-default-voices-dir '' --studio-projects-dir /tmp/zonos-projects
