#!/bin/sh
# Headless Chromium hides WebGL without a GPU. Point Bombadil's CHROME here:
#   REAL_CHROME="$CHROME" CHROME="$PWD/tests/the-matrix/chrome-webgl.sh" bombadil browser test ...
# Mesa's llvmpipe is several times faster than SwiftShader where it is installed.
if [ -z "$SWIFTSHADER" ] && [ -e /usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0 ]; then
  exec "${REAL_CHROME:-chromium}" --use-gl=angle --use-angle=gl --ignore-gpu-blocklist "$@"
fi
exec "${REAL_CHROME:-chromium}" --enable-unsafe-swiftshader --ignore-gpu-blocklist "$@"
