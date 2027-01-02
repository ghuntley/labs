#!/bin/sh
# bombadil.sh <spec> <url> <time>: one Bombadil run with the flags this game's specs need.
set -e
here=$(cd "$(dirname "$0")/.." && pwd)
bin=${BOMBADIL:-$(command -v bombadil || true)}
for d in /tmp/bin /tmp/tools/bin /tmp/kit/bin "$HOME/.nix-profile/bin" /nix/var/nix/profiles/default/bin "$HOME/.local/bin" /tmp; do
  [ -n "$bin" ] || [ ! -x "$d/bombadil" ] || bin=$d/bombadil
done
[ -n "$bin" ] || { echo "bombadil not found: put it on PATH or set BOMBADIL" >&2; exit 1; }
REAL_CHROME=$CHROME CHROME=$here/chrome-webgl.sh exec "$bin" browser test --headless --no-sandbox --instrument-javascript inline --exit-on-violation --time-limit "$3" "$2" "$here/$1"
