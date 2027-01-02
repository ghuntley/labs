#!/bin/sh
# Rebuild set models: sh tests/shrek/swamp/build.sh tests/shrek/swamp/home.py [name...]
f=$1; shift
log=$(mktemp)
blender -b --factory-startup --python-exit-code 1 --python "$f" -- "$@" > "$log" 2>&1; code=$?
grep '^BUILT' "$log"
if [ $code -ne 0 ] || ! grep -q '^BUILT' "$log"; then grep -v 'INFO' "$log" | tail -25; code=1; fi
rm -f "$log"; exit $code
