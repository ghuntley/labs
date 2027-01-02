#!/bin/sh
# Maintainer script: publish.sh <library/studio dir>. Packs the tools for use before merging.
set -e
here=$(cd "$(dirname "$0")" && pwd); dest=$1
[ -n "$dest" ] || { echo "usage: publish.sh <dest dir>"; exit 1; }
mkdir -p "$dest"
rev=$(git -C "$here" rev-parse --short=10 HEAD 2>/dev/null || echo dev)
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
echo "$rev" > "$tmp/VERSION"
tar -C "$here" --exclude=.DS_Store -cf "$tmp/studio.tar" . && tar -C "$tmp" -rf "$tmp/studio.tar" VERSION
cp "$tmp/studio.tar" "$dest/studio.tar.part" && mv "$dest/studio.tar.part" "$dest/studio.tar"
cp "$here/README.md" "$dest/README.md"
cp "$here/install.sh" "$dest/install.sh"
echo "$rev" > "$dest/VERSION"
echo "published $rev to $dest"
