#!/bin/sh
# Fits every portrait set in $SL_HERO/gen that has no fit yet, or only the names given.
#   sh fit.sh [name ...]
SRC=${SL_HERO:-/tmp/hero}; HERE=$(cd "$(dirname "$0")" && pwd)
[ $# -gt 0 ] || set -- $(ls "$SRC/gen")
args=""
for n in "$@"; do
  [ -s "$SRC/fits/$n.npz" ] && continue
  args="$args $SRC/fits/$n.npz"
  for v in front l40 r40; do [ -s "$SRC/gen/$n/$v.jpg" ] && args="$args $SRC/gen/$n/$v.jpg"; done
done
[ -n "$args" ] || exit 0
GNM_CACHE_DIR=$SRC/gnmcache PYTHONPATH=$SRC/gnm exec "$SRC/fitenv/bin/python" -P "$HERE/fitface.py" $args
