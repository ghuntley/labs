#!/bin/sh
# Rebuilds every gfx asset. Needs python3 with numpy, scipy and pillow, and ffmpeg.
set -e
cd "$(dirname "$0")"
export PYTHONDONTWRITEBYTECODE=1
python3 fetch.py "${SRC:-/tmp/src}"
python3 build_tex.py
python3 build_sky.py
python3 build_decals.py
python3 credits.py
