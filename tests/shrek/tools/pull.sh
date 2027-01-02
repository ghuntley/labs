#!/bin/sh
# Try another helper's work locally. Never commit what this pulls.
#   sh tests/shrek/tools/pull.sh <branch> <group|module>...
#   sh tests/shrek/tools/pull.sh --reset <group|module>...
set -e
cd "$(git rev-parse --show-toplevel)"
src=$1; shift
paths() { case $1 in swamp|duloc|wilds) c=realms/$1;; *) c=$1;; esac; echo "games/shrek/$c games/shrek/assets/$1 tests/shrek/$1"; }
[ "$src" = --reset ] || git fetch -q origin "$src"
mods=""; for o in "$@"; do case $o in world) mods="$mods gfx nature fx";; cast) mods="$mods heroes beasts folk";; story) mods="$mods swamp duloc wilds";; *) mods="$mods $o";; esac; done
for o in $mods; do for p in $(paths "$o"); do
  if [ "$src" = --reset ]; then rm -rf "$p"; git checkout -q HEAD -- "$p" 2>/dev/null || true
  elif git cat-file -e "FETCH_HEAD:$p" 2>/dev/null; then rm -rf "$p"; mkdir -p "$(dirname "$p")"; git archive FETCH_HEAD "$p" | tar -x; echo "pulled $p"; fi
done; done
