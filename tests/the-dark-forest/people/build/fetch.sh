#!/bin/sh
# Fetches the sources and tools the cast build needs. Safe to rerun.
#   sh fetch.sh && export PATH=/tmp/df/env/bin:$PATH
#   python fit.py && python build.py
set -e
SRC=${DF_SRC:-/tmp/df/src}; ENV=${DF_ENV:-/tmp/df/env}; NODE=${DF_NODE:-/tmp/df/pw}
mkdir -p "$SRC/faces" "${DF_WORK:-/tmp/df/work}"; cd "$SRC"
get() { [ -s "$1" ] || { mkdir -p "$(dirname "$1")"; curl -fsSL --retry 3 -o "$1.part" "$2" && mv "$1.part" "$1"; }; }
repo() { [ -d "$1" ] || git clone -q --depth 1 "https://github.com/$2" "$1"; }

# Google GNM v4 (Apache-2.0)
repo gnm google/GNM
for m in gnm_head gnm_openxr_head; do get gnmdata/$m.npz https://huggingface.co/google/gnm-v4/resolve/main/v4_0/$m.npz; done
# TrueGaze UV lookup (Apache-2.0)
get truegaze/assets/skin_transfer.npz https://raw.githubusercontent.com/akshat333-debug/TrueGaze/HEAD/assets/skin_transfer.npz

# MPFB2 and MakeHuman asset packs (CC0)
repo mpfb2 makehumancommunity/mpfb2
for p in makehuman_system_assets_cc0 suits01_cc0 shirts01_cc0 pants01_cc0 shoes01_cc0; do
  d=${p%_*}; [ "$p" = makehuman_system_assets_cc0 ] && d=$p
  [ -d "$d" ] && continue
  get "$d.zip" "https://files.makehumancommunity.org/asset_packs/${p%_*}/$p.zip"
  mkdir -p "$d"; unzip -qo "$d.zip" -d "$d"; rm "$d.zip"
done

# CharMorph Vitruvian (CC0), donor of skin relief, pores, hands and eyes
V=https://raw.githubusercontent.com/Upliner/CharMorph-Vitruvian/HEAD
get vit/char.blend https://media.githubusercontent.com/media/Upliner/CharMorph-Vitruvian/HEAD/char.blend
for t in 1001 1002 1003; do
  for n in Light_Skin_Color Dark_Skin_Color Skin_Height Skin_Roughness Skin_Age_Height; do get vit/textures/4K/$n.$t.exr $V/textures/4K/$n.$t.exr & done
  wait
done
for n in Iris_Color.1007 Iris_Height.1007 Sclera_Color.1005; do get vit/textures/4K/$n.exr $V/textures/4K/$n.exr; done

# Portraits of invented adults go in $SRC/faces/<name>.jpg. portraits.json holds the prompts that made them.
[ -n "$DF_PORTRAITS" ] && tar -xf "$DF_PORTRAITS" -C faces

[ -d "$NODE/node_modules/meshoptimizer" ] || npm i --silent --prefix "$NODE" meshoptimizer
export PATH=$HOME/.local/bin:$PATH
command -v uv >/dev/null || curl -LsSf https://astral.sh/uv/install.sh | env UV_NO_MODIFY_PATH=1 sh
[ -x "$ENV/bin/python" ] || uv venv -q --python 3.12 "$ENV"
VIRTUAL_ENV=$ENV uv pip install -q -e "$SRC/gnm[predict-all]" numba xatlas fast_simplification huggingface_hub scikit-image OpenEXR
echo "sources ready in $SRC"
