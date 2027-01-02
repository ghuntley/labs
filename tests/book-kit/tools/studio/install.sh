#!/bin/sh
# Unpacks the studio tools to /tmp/kit/lib/studio and puts a `studio` command in /tmp/kit/bin.
#   sh install.sh            then: /tmp/kit/bin/studio help
set -e
src=$(cd "$(dirname "$0")" && pwd)
K=${KIT_HOME:-/tmp/kit}; dest=${KIT_LIB:-$K/lib}/studio
mkdir -p "$(dirname "$dest")" "$K/bin"
rm -rf "$dest.new"; mkdir -p "$dest.new"
if [ -f "$src/studio.tar" ]; then tar -xf "$src/studio.tar" -C "$dest.new"; else cp -R "$src/." "$dest.new/"; fi
rm -rf "$dest"; mv "$dest.new" "$dest"
printf '#!/bin/sh\nexec node "%s/studio.mjs" "$@"\n' "$dest" > "$K/bin/studio"; chmod +x "$K/bin/studio"
[ -d "$K/node_modules/playwright-core" ] || npm i --silent --no-audit --no-fund --prefix "$K" playwright-core
echo "studio $(cat "$dest/VERSION" 2>/dev/null) ready: export PATH=$K/bin:\$PATH   (docs: $dest/README.md)"
