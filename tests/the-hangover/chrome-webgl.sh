#!/bin/sh
# Headless Chromium hides WebGL without a GPU. Point Bombadil's CHROME here:
#   REAL_CHROME="$CHROME" CHROME="$PWD/tests/the-hangover/chrome-webgl.sh" bombadil browser test ...
# ANGLE=gl uses Mesa's software renderer where it is installed, which is quicker.
if [ -n "$ANGLE" ]; then set -- --use-gl=angle --use-angle="$ANGLE" "$@"; fi
exec "${REAL_CHROME:-chromium}" --enable-unsafe-swiftshader --ignore-gpu-blocklist "$@"
