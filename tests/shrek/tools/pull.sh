#!/bin/sh
# Try another helper's work locally. Never commit what this pulls.
#   sh tests/shrek/tools/pull.sh <branch> <group|module>...
#   sh tests/shrek/tools/pull.sh --reset <group|module>...
# Only what that branch changed since it last met yours comes across, so newer work on your side survives.
set -e
cd "$(git rev-parse --show-toplevel)"
src=$1; shift
paths() { case $1 in swamp|duloc|wilds) c=realms/$1;; *) c=$1;; esac; echo "games/shrek/$c games/shrek/assets/$1 tests/shrek/$1"; }
[ "$src" = --reset ] || { git fetch -q origin "$src"; base=$(git merge-base HEAD FETCH_HEAD); }
# In the polish pass the world helper holds the wilds.
case $src in *shrek-world*) W="gfx nature fx wilds vendor";; *) W="gfx nature fx vendor";; esac
case $src in *shrek-story*) S="swamp duloc";; *) S="swamp duloc wilds";; esac
mods=""; for o in "$@"; do case $o in world) mods="$mods $W";; cast) mods="$mods heroes beasts folk";; story) mods="$mods $S";; *) mods="$mods $o";; esac; done
for o in $mods; do for p in $(paths "$o"); do
  if [ "$src" = --reset ]; then rm -rf "$p"; git checkout -q HEAD -- "$p" 2>/dev/null || true
  elif git cat-file -e "FETCH_HEAD:$p" 2>/dev/null; then
    if git diff --quiet "$base" HEAD -- "$p"; then rm -rf "$p"; mkdir -p "$(dirname "$p")"; git archive FETCH_HEAD "$p" | tar -x; echo "pulled $p"
    elif ! git diff --quiet "$base" FETCH_HEAD -- "$p"; then
      t=$(mktemp); git diff --binary "$base" FETCH_HEAD -- "$p" > "$t"
      if git apply "$t" 2>/dev/null; then echo "merged $p"; else rm -rf "$p"; git archive FETCH_HEAD "$p" | tar -x; echo "pulled $p over conflicting local changes"; fi; rm -f "$t"
    fi
  fi
done; done
