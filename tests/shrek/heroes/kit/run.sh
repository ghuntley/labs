#!/bin/bash
# Run a build script inside Blender:  bash tests/shrek/heroes/kit/run.sh script.py [args...]
# One-time setup: sh tests/shrek/heroes/kit/setup.sh
set -o pipefail
s=$1; shift
blender -b --factory-startup --python-exit-code 1 --python "$s" -- "$@" 2>&1 | { grep --line-buffered -v -e '^Blender ' -e '^$' || true; }
