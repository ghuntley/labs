#!/bin/bash
# Tries another helper's work in your tree without committing it.
#   bash tests/big-lebowski/tools/pull.sh <branch>    overlay every file that branch changed
#   bash tests/big-lebowski/tools/pull.sh --reset     put those files back
# Always --reset before you commit.
set -e
cd "$(git rev-parse --show-toplevel)"
L=$(git rev-parse --git-dir)/bl-pulled
if [ "$1" = "--reset" ]; then
  [ -f "$L" ] || exit 0
  while read -r f; do
    if git cat-file -e "HEAD:$f" 2>/dev/null; then git checkout -q HEAD -- "$f"; else git rm -qf --cached "$f" 2>/dev/null || true; rm -f "$f"; fi
  done < "$L"
  rm "$L"; echo "reset"; exit 0
fi
git fetch -q origin "$1"
base=$(git merge-base HEAD FETCH_HEAD)
n=0
while IFS=$'\t' read -r st f; do
  case "$f" in games/big-lebowski/*|tests/big-lebowski/*|services/realtime/big-lebowski*) ;; *) continue;; esac
  if ! git diff --quiet "$base" HEAD -- "$f" || [ -n "$(git status --porcelain -- "$f")" ]; then
    grep -qxF "$f" "$L" 2>/dev/null || { echo "skipping $f (changed here too)"; continue; }
  fi
  if [ "$st" = D ]; then rm -f "$f"; else mkdir -p "$(dirname "$f")"; git show "FETCH_HEAD:$f" > "$f"; fi
  echo "$f" >> "$L"; n=$((n+1))
done < <(git diff --no-renames --name-status "$base" FETCH_HEAD)
echo "overlaid $n files from $1. Run with --reset before committing."
