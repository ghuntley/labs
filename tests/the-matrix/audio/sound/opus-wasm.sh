#!/usr/bin/env bash
# Rebuild games/the-matrix/assets/audio/opus.wasm, the libopus decoder the runtime uses on every browser.
#   bash opus-wasm.sh      (downloads wasi-sdk and libopus under $MXA_WORK)
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
W=${MXA_WORK:-/tmp/a}/opusw; mkdir -p "$W"; cd "$W"
SDK=wasi-sdk-35.0-x86_64-linux; OPUS=opus-1.5.2
[ -d $SDK ] || curl -fsSL https://github.com/WebAssembly/wasi-sdk/releases/download/wasi-sdk-35/$SDK.tar.gz | tar xz
[ -d $OPUS ] || curl -fsSL https://downloads.xiph.org/releases/opus/$OPUS.tar.gz | tar xz

cat > glue.c <<'C'
#include <stdlib.h>
#include <opus.h>
#define X(n) __attribute__((export_name(n)))
X("alloc") void *alloc(int n) { return malloc(n); }
X("release") void release(void *p) { free(p); }
X("create") OpusDecoder *create(int rate, int ch) { int e; OpusDecoder *d = opus_decoder_create(rate, ch, &e); return e ? 0 : d; }
X("reset") void reset(OpusDecoder *d) { opus_decoder_ctl(d, OPUS_RESET_STATE); }
X("decode") int decode(OpusDecoder *d, const unsigned char *p, int n, float *out, int max) { return opus_decode_float(d, p, n, out, max, 0); }
C
cat > list.mk <<'M'
include opus_sources.mk celt_sources.mk silk_sources.mk
all: ; @echo $(OPUS_SOURCES) $(CELT_SOURCES) $(SILK_SOURCES) $(SILK_SOURCES_FLOAT)
M
cd $OPUS
SRC=$(make -s -f ../list.mk)
# Baseline WebAssembly only, so older Safari runs it.
"$W/$SDK/bin/clang" --target=wasm32-wasip1 -mcpu=mvp -O2 -flto -mexec-model=reactor -DOPUS_BUILD -DUSE_ALLOCA -DHAVE_LRINT -DHAVE_LRINTF -DNDEBUG \
  -Iinclude -Icelt -Isilk -Isilk/float -Isrc ../glue.c $SRC -o ../opus.wasm \
  -Wl,--no-entry -Wl,--strip-all -Wl,-z,stack-size=262144 -Wl,--initial-memory=1048576
OUT=$HERE/../../../../games/the-matrix/assets/audio
mkdir -p "$OUT"; cp ../opus.wasm "$OUT/opus.wasm"; chmod 644 "$OUT/opus.wasm"; cp COPYING "$OUT/opus-LICENSE.txt"
ls -l "$OUT/opus.wasm"
