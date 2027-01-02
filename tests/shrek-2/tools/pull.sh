#!/bin/sh
# Try another owner's work locally without committing it.
#   sh tests/shrek-2/tools/pull.sh <branch> <owner>...
#   sh tests/shrek-2/tools/pull.sh --reset <owner>...
set -e
cd "$(git rev-parse --show-toplevel)"
src=$1; shift
paths() { case $1 in arrival|potion|ball) c=acts/$1;; *) c=$1;; esac; echo "games/shrek-2/$c games/shrek-2/assets/$1 tests/shrek-2/$1"; [ "$1" = gfx ] && echo "games/shrek-2/vendor tests/shrek-2/vendor"; return 0; }
[ "$src" = --reset ] || git fetch -q origin "$src"
for o in "$@"; do for p in $(paths "$o"); do
  if [ "$src" = --reset ]; then rm -rf "$p"; git checkout -q HEAD -- "$p" 2>/dev/null || true
  elif git cat-file -e "FETCH_HEAD:$p" 2>/dev/null; then rm -rf "$p"; mkdir -p "$(dirname "$p")"; git archive FETCH_HEAD "$p" | tar -x; echo "pulled $p"; fi
done; done
