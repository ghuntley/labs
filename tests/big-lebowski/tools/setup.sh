#!/bin/bash
# Development tools for this game, all under /tmp/bl: playwright-core and a Python with numpy, scipy and Pillow.
#   bash tests/big-lebowski/tools/setup.sh [first_second last_second ...]
# With ranges, also unpacks those reference frames into /tmp/bl/frames.
set -e
H=/tmp/bl; mkdir -p $H/bin
export PATH=$H/bin:$HOME/.local/bin:$PATH
[ -d /tmp/pw/node_modules/playwright-core ] || npm i -s --prefix /tmp/pw playwright-core
if [ ! -x $H/env/bin/python ]; then
  command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | env UV_INSTALL_DIR=$H/bin UV_NO_MODIFY_PATH=1 sh >/dev/null 2>&1
  uv venv -q --allow-existing --python 3.12 $H/env
  VIRTUAL_ENV=$H/env uv pip install -q numpy scipy pillow opencv-python-headless
fi
R=${REF:-/cursor/stores/bc-3568e6c9-0de3-49ef-ba17-02c1c6a96bc1/internal/big-lebowski/reference}
while [ $# -ge 2 ]; do
  mkdir -p $H/frames
  for z in "$R"/frames-*.zip; do
    b=$(basename "$z" .zip); a=$((10#$(echo "$b" | cut -d- -f2))); e=$((10#$(echo "$b" | cut -d- -f3)))
    if [ "$e" -ge "$1" ] && [ "$a" -le "$2" ] && [ ! -f "$H/frames/.$(basename "$z")" ]; then unzip -qo "$z" -d $H/frames && touch "$H/frames/.$(basename "$z")"; fi
  done
  shift 2
done
echo "ready: $H/env/bin/python"
