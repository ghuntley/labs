#!/bin/sh
# Overlay the latest work of every other owner listed in the shared status folder.
#   sh tests/shrek-2/tools/sync.sh <my-owner> [owner...]
S=${S2_STORE:-/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/shrek-2}/status
me=$1; shift; list=${*:-gfx fx cast folk beasts anim play audio arrival potion ball}
for o in $list; do
  [ "$o" = "$me" ] && continue; [ -f "$S/$o.md" ] || continue
  b=$(grep -m1 -oE 'cursor/[A-Za-z0-9._/-]+' "$S/$o.md" | sed 's/[.]$//')
  [ -n "$b" ] && [ "$b" != cursor/shrek-2-0b57 ] && sh "$(dirname "$0")/pull.sh" "$b" "$o" || true
done
