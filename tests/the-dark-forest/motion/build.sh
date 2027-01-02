#!/bin/sh
# Rebuilds the motion library: fetch, unpack in Blender, retarget and pack.
#   sh tests/the-dark-forest/motion/build.sh
set -e
cd "$(dirname "$0")"
export DF_MOTION=${DF_MOTION:-/tmp/df/src/motion} PYTHONDONTWRITEBYTECODE=1
python3 fetch.py
ls "$DF_MOTION"/rb/*.fbx | xargs -P 4 -n 12 sh -c 'blender -b --python dump_fbx.py -- "$DF_MOTION/rbd" "$@" | grep dumped || true' _
python3 build.py "$@"
