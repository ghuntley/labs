#!/bin/sh
# blender build wrapper: sh build.sh villa   (HG_ONLY=prefix,prefix builds a few pieces to /tmp/hgwork)
cd "$(dirname "$0")"; mkdir -p /tmp/hgwork
blender -b --python-exit-code 1 --python "$1.py" > "/tmp/hgwork/$1.log" 2>&1 || { mkdir -p /tmp/hgwork; tail -25 "/tmp/hgwork/$1.log"; exit 1; }
grep -E 'sim |unwrapped|baked|KB|tris|done|preview|Error' "/tmp/hgwork/$1.log"
