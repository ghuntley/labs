#!/bin/sh
# Gives headless Bombadil a WebGL context on hosts without a GPU:
#   REAL_CHROME=$CHROME CHROME=$PWD/tests/bunker-crawl/chrome-gl.sh bombadil browser test ...
exec "${REAL_CHROME:-chromium}" --use-gl=angle --use-angle="${ANGLE:-swiftshader}" --ignore-gpu-blocklist --enable-unsafe-swiftshader "$@"
