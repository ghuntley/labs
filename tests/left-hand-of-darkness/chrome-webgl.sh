#!/bin/sh
# Headless Chromium hides WebGL without a GPU. Point Bombadil's CHROME here:
#   REAL_CHROME="$CHROME" CHROME="$PWD/tests/left-hand-of-darkness/chrome-webgl.sh" bombadil browser test ...
exec "${REAL_CHROME:-chromium}" --enable-unsafe-swiftshader --ignore-gpu-blocklist "$@"
