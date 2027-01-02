#!/bin/bash
# Builds the batched Drama 3 server: audio.cpp's AMX fork plus audio.cpp.patch.   studio/build.sh DIR
set -e
K=$(dirname "$(readlink -f "$0")"); D=${1:?directory}
[ -d "$D/.git" ] || git clone https://github.com/amx-community/audio.cpp "$D"
cd "$D"; git checkout -q e87776bc0b5e4521a1cfaf5676349ea4855cf15f
git apply --reverse --check "$K/audio.cpp.patch" 2>/dev/null || git apply "$K/audio.cpp.patch"
cmake -G Ninja -S . -B build -DCMAKE_BUILD_TYPE=Release -DENGINE_ENABLE_NATIVE_CPU=ON -DENGINE_ENABLE_CUDA=OFF -DENGINE_ENABLE_VULKAN=OFF \
  -DAUDIOCPP_MODEL_SET=custom -DAUDIOCPP_MODELS=fish_drama3 -DAUDIOCPP_DEPLOYMENT_BUILD=ON
cmake --build build --target audiocpp_server
echo "built $D/build/bin/audiocpp_server"
