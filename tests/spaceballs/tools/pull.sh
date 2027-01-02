#!/bin/sh
# Try another worker's output without committing it.
#   sh tests/spaceballs/tools/pull.sh <branch> <module> [module ...]
#   sh tests/spaceballs/tools/pull.sh --reset <module> [module ...]
#   sh tests/spaceballs/tools/pull.sh --list
set -e
cd "$(git rev-parse --show-toplevel)"
paths() { node -e "import('./tests/spaceballs/tools/owners.mjs').then(m=>{const o=m.OWNERS['$1']; if(!o){console.error('unknown module $1');process.exit(1)} console.log(o.paths.join(' '))})"; }
src=$1; shift
if [ "$src" = --list ]; then git ls-remote --heads origin 'cursor/*' | grep -i -E 'spaceball|sb-' || true; exit 0; fi
[ "$src" = --reset ] || git fetch -q origin "$src"
for m in "$@"; do
  for p in $(paths "$m"); do
    git rm -rq --cached --ignore-unmatch "$p" >/dev/null; rm -rf "./${p:?}"
    ref=FETCH_HEAD; [ "$src" = --reset ] && ref=HEAD
    if git cat-file -e "$ref:${p%/}" 2>/dev/null; then git checkout -q "$ref" -- "$p"; fi
    git reset -q -- "$p"
  done
  echo "$m <- $src"
done
