#!/bin/sh
# Try another owner's work locally without committing it.
#   sh tests/the-hangover/tools/pull.sh <branch> <owner>...
#   sh tests/the-hangover/tools/pull.sh --reset <owner>...
set -e
cd "$(git rev-parse --show-toplevel)"
src=$1; shift
[ "$src" = --reset ] || git fetch -q origin "$src"
for o in "$@"; do
  for p in $(node -e "import('./tests/the-hangover/owners.mjs').then(m=>console.log(m.areasOf('$o').flatMap(m.pathsOf).join(' ')))"); do
    rm -rf "${p:?}"
    ref=FETCH_HEAD; [ "$src" = --reset ] && ref=HEAD
    if git cat-file -e "$ref:${p%/}" 2>/dev/null; then mkdir -p "$p"; git archive "$ref" "$p" | tar -x; fi
  done
  echo "$o <- $src"
done
