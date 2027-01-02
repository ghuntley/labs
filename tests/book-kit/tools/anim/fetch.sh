#!/bin/sh
# Unpacks the anim library into /tmp/kit/lib/anim (served at /lib/anim/ by tools/shoot.mjs).
#   sh tools/anim/fetch.sh                                   all clip archives
#   sh tools/anim/fetch.sh --sets core,talk,melee --clips 'swim*,read' --to games/<slug>/assets/kit/anim
#   sh tools/anim/fetch.sh --dev                             also the harness bodies
#   sh tools/anim/fetch.sh --takes                           raw generated takes, for rebuilding
# Other options go to tools/anim/select.mjs (--exclude, --sex, --add, --alias, --max-kb, --list).
set -e
LIB=${ANIM_LIB:-/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/visual-overhaul/library/anim}
K=${KIT_HOME:-/tmp/kit}; DEST=$K/lib/anim; HERE=$(cd "$(dirname "$0")" && pwd)
[ -f "$LIB/catalog.json" ] || { echo "anim library not found at $LIB" >&2; exit 1; }
mkdir -p "$DEST/clips"

unpack() { # name dir
  f="$LIB/$1.tar"; [ -f "$f" ] || return 0
  sum=$(cksum < "$f"); stamp="$2/.$1.stamp"
  if [ "$(cat "$stamp" 2>/dev/null)" != "$sum" ]; then mkdir -p "$2"; tar -xf "$f" -C "$2"; echo "$sum" > "$stamp"; fi
}
for t in core talk daily combat; do unpack $t "$DEST"; done
cp "$LIB/catalog.json" "$LIB/CREDITS.md" "$DEST/"

TO=; n=$#; i=0
while [ $i -lt $n ]; do
  a=$1; shift; i=$((i + 1))
  case $a in
    --to) TO=$1; shift; i=$((i + 1)) ;;
    --dev) unpack dev "$DEST" ;;
    --takes) unpack takes "${ANIM_SRC:-$K/src/anim}" ;;
    *) set -- "$@" "$a" ;;
  esac
done
export KIT_LIB=$K/lib
if [ -n "$TO" ]; then exec node "$HERE/select.mjs" "$@" --out "$TO/clips.bin"; fi
if [ $# -gt 0 ]; then exec node "$HERE/select.mjs" "$@"; fi
echo "anim library in $DEST"
