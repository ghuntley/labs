#!/bin/sh
# Chrome wrapper that gives headless Bombadil a WebGL context on GPU-less hosts.
# Usage: REAL_CHROME=$CHROME CHROME=$PWD/tests/cockroach-sim/chrome-gl.sh bombadil browser test ...
exec "${REAL_CHROME:-chromium}" --use-gl=angle --use-angle="${ANGLE:-gl}" --ignore-gpu-blocklist --enable-unsafe-swiftshader "$@"
