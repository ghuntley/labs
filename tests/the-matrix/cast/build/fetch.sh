#!/bin/sh
# Fetches the sources the cast build reads into $MX_SRC (default /tmp/src). Safe to rerun.
#   sh fetch.sh            models, MakeHuman packs, Vitruvian skin
#   sh fetch.sh fit        also the environment and weights for photo/fitface.py
# Build tools: pip install numpy scipy numba opencv-python-headless pillow OpenEXR xatlas
#              npm i --prefix ${MX_NODE:-/tmp/pw} meshoptimizer ; Blender 4.2+ for vit_export.py and the cloth bakes.
set -e
SRC=${MX_SRC:-/tmp/src}
mkdir -p "$SRC"; cd "$SRC"
get() { [ -s "$1" ] || { mkdir -p "$(dirname "$1")"; curl -fsSL --retry 3 -o "$1.part" "$2" && mv "$1.part" "$1"; }; }
repo() { [ -d "$1" ] || git clone -q --depth 1 "https://github.com/$2" "$1"; }

# Google GNM v4 (Apache-2.0)
repo gnm google/GNM
for m in gnm_head gnm_body gnm_openxr_head; do get gnmdata/$m.npz https://huggingface.co/google/gnm-v4/resolve/main/v4_0/$m.npz; done

# TrueGaze UV lookup (Apache-2.0)
get truegaze/assets/skin_transfer.npz https://raw.githubusercontent.com/akshat333-debug/TrueGaze/HEAD/assets/skin_transfer.npz

# MPFB2 and MakeHuman asset packs (CC0 and CC BY; see assets/cast/CREDITS.md)
repo mpfb2 makehumancommunity/mpfb2
for p in makehuman_system_assets_cc0 skins01_cc0 skins02_cc0 bodyparts05_cc0 bodyparts06_cc-by hair01_cc0 hair02_ccby hair03_ccby \
         pants01_cc0 pants02_ccby shirts01_cc0 shirts02_ccby shirts03_ccby shoes01_cc0 shoes02_ccby shoes03_ccby suits01_cc0 suits03_cc-by; do
  d=${p%_*}
  [ -d "$d" ] && continue
  get "$d.zip" "https://files.makehumancommunity.org/asset_packs/$d/$p.zip"
  mkdir -p "$d"; unzip -qo "$d.zip" -d "$d"; rm "$d.zip"
done

# CharMorph Vitruvian (CC0)
V=https://raw.githubusercontent.com/Upliner/CharMorph-Vitruvian/HEAD
get vit/char.blend https://media.githubusercontent.com/media/Upliner/CharMorph-Vitruvian/HEAD/char.blend
get vit/config.yaml $V/config.yaml
for t in 1001 1002 1003 1004; do
  for n in Light_Skin_Color Dark_Skin_Color Skin_Height Skin_Roughness Skin_Age_Height; do get vit/textures/4K/$n.$t.exr $V/textures/4K/$n.$t.exr; done
done
for n in Iris_Color.1007 Iris_Height.1007 Sclera_Color.1005 Sclera_Height.1005; do get vit/textures/4K/$n.exr $V/textures/4K/$n.exr; done

# Portraits of invented adults live in $MX_PORTRAITS (default $SRC/gen/<name>/{front,l40,r40,zoom}.jpg).
# photo/portraits.md describes how they were made. Fitted identities are kept in photo/ids.npz.
# MX_PORTRAIT_ARCHIVE names a portraits.tar (path or URL) holding gen/ and fits/.
if [ -n "$MX_PORTRAIT_ARCHIVE" ] && [ ! -d "$SRC/gen" ]; then
  case $MX_PORTRAIT_ARCHIVE in http*) get portraits.tar "$MX_PORTRAIT_ARCHIVE"; tar xf portraits.tar;; *) tar xf "$MX_PORTRAIT_ARCHIVE";; esac
fi

if [ "$1" = fit ]; then
  E=${MX_FITENV:-$SRC/fitenv}
  [ -x "$E/bin/python" ] || python3 -m venv "$E"
  "$E/bin/pip" install -q absl-py etils imageio immutabledict importlib_resources jaxtyping numpy opencv-python-headless opt-einsum rtree scipy tqdm trimesh \
    typeguard==2.13.3 typing_extensions ai-edge-litert chex einops jax matplotlib mediapy "optax>=0.2.4" pillow pygltflib huggingface_hub
  mkdir -p "$SRC/fits"
  echo "fit with: GNM_CACHE_DIR=$SRC/gnmcache PYTHONPATH=$SRC/gnm $E/bin/python photo/fitface.py $SRC/fits/NAME.npz $SRC/gen/NAME/front.jpg [$SRC/gen/NAME/l40.jpg $SRC/gen/NAME/r40.jpg]"
fi
echo "sources ready in $SRC"
