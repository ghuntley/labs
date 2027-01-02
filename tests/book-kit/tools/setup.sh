#!/bin/sh
# Installs what kit tools need under /tmp/kit. Safe to rerun. `setup.sh gpu` adds lavapipe for WebGPU.
set -e
K=${KIT_HOME:-/tmp/kit}; mkdir -p "$K/lib" "$K/src" "$K/work"
[ -d "$K/node_modules/playwright-core" ] || npm i --silent --prefix "$K" playwright-core three@0.188.0 meshoptimizer esbuild
if [ ! -x "$K/venv/bin/python" ]; then
  python3 -m venv "$K/venv" 2>/dev/null || { sudo apt-get update -q >/dev/null; sudo apt-get install -y -q python3-venv >/dev/null; rm -rf "${K:?}/venv"; python3 -m venv "$K/venv"; }
  "$K/venv/bin/pip" install -q numpy scipy pillow opencv-python-headless numba
fi
if [ "$1" = gpu ] && [ ! -f /usr/share/vulkan/icd.d/lvp_icd.json ]; then
  sudo apt-get install -y -q mesa-vulkan-drivers >/dev/null 2>&1 || { sudo apt-get update -q >/dev/null; sudo apt-get install -y -q mesa-vulkan-drivers >/dev/null; }
fi
echo "kit ready: export PATH=$K/venv/bin:\$PATH PYTHONPATH=$(cd "$(dirname "$0")/../py" && pwd)"
