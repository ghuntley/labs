#!/bin/sh
# Fetches the Microsoft Rocketbox (MIT) avatars, animals and motion capture listed in rocketbox.txt.
#   sh fetch_cast.sh OUT_DIR
set -e
out=${1:?usage: fetch_cast.sh OUT_DIR}
base=https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/0943055db6ec570bcef9f2c8b41c9e5467c808f9/Assets
while read -r src dst; do
  [ -s "$out/$dst" ] && continue
  mkdir -p "$out/$(dirname "$dst")"
  curl -fsSL --retry 3 -o "$out/$dst" "$base/$src"
done < "$(dirname "$0")/rocketbox.txt"
