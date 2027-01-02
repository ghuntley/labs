#!/bin/sh
# Overlay another owner's work from their branch for local testing. Do not commit it.
#   pull.sh <branch> <owner>...      pull.sh --reset <owner>...
set -e
cd "$(git rev-parse --show-toplevel)"
src=$1; shift
paths() { case $1 in awakening|training|betrayal|rescue|finale) c=acts/$1;; *) c=$1;; esac; echo "games/the-matrix/$c games/the-matrix/assets/$1 tests/the-matrix/$1"; }
if [ "$src" = --reset ]; then
  for o in "$@"; do for p in $(paths $o); do rm -rf "$p"; git checkout -q HEAD -- "$p" 2>/dev/null || true; done; done; exit 0
fi
git fetch -q origin "$src"
for o in "$@"; do for p in $(paths $o); do
  if git cat-file -e "FETCH_HEAD:$p" 2>/dev/null; then rm -rf "$p"; mkdir -p "$(dirname $p)"; git archive FETCH_HEAD "$p" | tar -x; echo "pulled $p"; fi
done; done
