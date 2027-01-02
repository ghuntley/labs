#!/bin/sh
# Overlay other owners' latest pushed work onto your checkout without committing it.
#   sh tests/shrek-the-third/tools/pull.sh gfx cast ...      (finds branches in status files)
#   sh tests/shrek-the-third/tools/pull.sh --branch <b> gfx
#   sh tests/shrek-the-third/tools/pull.sh --reset gfx
#   sh tests/shrek-the-third/tools/pull.sh --take <b> gfx    (lead: stage the files for commit)
set -e
cd "$(git rev-parse --show-toplevel)"
. tests/shrek-the-third/tools/owners.sh
STORE=${S3_STORE:-/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/shrek-the-third}
mode=pull; branch=""
case "$1" in --reset) mode=reset; shift ;; --branch) branch=$2; shift 2 ;; --take) mode=take; branch=$2; shift 2 ;; esac
who() { case "$1" in gfx|fx|world|vendor) echo visuals ;; beasts|people) echo cast ;; *) echo "$1" ;; esac; }
for o in "$@"; do
  P=$(paths "$o")
  if [ "$mode" = reset ]; then
    for p in $P; do git rm -rq --cached --ignore-unmatch "$p"; rm -rf "$p"; git cat-file -e "HEAD:$p" 2>/dev/null && git checkout -q HEAD -- "$p"; done
    echo "reset $o"; continue
  fi
  b=$branch
  if [ -z "$b" ]; then
    f="$STORE/status/$o.md"; [ -f "$f" ] || f="$STORE/status/$(who "$o").md"
    b=$(grep -m1 -oE 'cursor/[A-Za-z0-9._/-]+' "$f" 2>/dev/null | sed 's/[.]*$//') || true
    [ -n "$b" ] || { echo "no branch for $o yet"; continue; }
  fi
  git fetch -q origin "$b"
  for p in $P; do
    if git cat-file -e "FETCH_HEAD:$p" 2>/dev/null; then git rm -rq --cached --ignore-unmatch "$p"; rm -rf "$p"; git checkout -q FETCH_HEAD -- "$p"; fi
    [ "$mode" = pull ] && git reset -q -- "$p"
  done
  echo "$o <- $b $(git rev-parse --short FETCH_HEAD)"
done
