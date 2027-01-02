#!/bin/sh
# Overlay another owner's work from their branch without committing it.
#   sh tests/dark-city/tools/pull.sh <branch> <owner>     owner: gfx bake city cast crowd perform fx props audio act1..act14
#   sh tests/dark-city/tools/pull.sh --reset <owner>
set -e
cd "$(git rev-parse --show-toplevel)"
o=$2; case $o in act*) code="games/dark-city/js/acts/$o";; *) code="games/dark-city/js/$o";; esac
paths="$code games/dark-city/assets/$o tests/dark-city/$o"
[ "$o" = gfx ] && paths="$paths games/dark-city/js/vendor"
if [ "$1" = "--reset" ]; then
  for p in $paths; do git rm -rqf --ignore-unmatch "$p"; rm -rf "$p"; git checkout -q HEAD -- "$p" 2>/dev/null || true; done
  exit 0
fi
git fetch -q origin "$1"
if command -v node >/dev/null; then # keep what is here when the branch does not parse
  tmp=$(mktemp -d); git archive FETCH_HEAD "$code" | tar -x -C "$tmp"
  for f in $(find "$tmp" -name '*.js'); do node --check "$f" 2>/dev/null || { echo "skipped $o: ${f#$tmp/} does not parse on $1"; rm -rf "$tmp"; exit 0; }; done
  rm -rf "$tmp"
fi
for p in $paths; do
  if git cat-file -e "FETCH_HEAD:$p" 2>/dev/null; then git rm -rqf --ignore-unmatch "$p"; rm -rf "$p"; git checkout -q FETCH_HEAD -- "$p"; git reset -q -- "$p"; fi
done
echo "overlaid $o from $1"
