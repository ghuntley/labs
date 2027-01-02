#!/bin/sh
# Fetches the sources the cast build reads into $CAST_SRC (default /tmp/src). Safe to rerun.
#   sh fetch.sh        models, MakeHuman packs, Vitruvian skin, motion capture
#   sh fetch.sh fit    also the environment for fitface.py
# Run ../pipe/setup.sh first. Blender is needed to read the Vitruvian mesh and the Rocketbox motion.
#
# Rebuild everything afterwards with:
#   python lib/portrait.py            faces
#   python lib/build.py               base, heads, shared maps, wardrobe, crowds
#   python kit/anim/build.py          motion
#   python3 lips.py                   lip sync
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
H=${GR_HOME:-/tmp/gr}; SRC=${CAST_SRC:-/tmp/src}
export PATH=$H/venv/bin:$H/bin:$PATH
[ -x "$H/venv/bin/python" ] || sh "$HERE/../pipe/setup.sh"
python -c 'import OpenEXR' 2>/dev/null || { if command -v uv >/dev/null; then VIRTUAL_ENV=$H/venv uv pip install -q OpenEXR; else python -m pip install -q OpenEXR; fi; }
mkdir -p "$SRC"; cd "$SRC"
get() { [ -s "$1" ] || { mkdir -p "$(dirname "$1")"; curl -fsSL --retry 3 -o "$1.part" "$2" && mv "$1.part" "$1"; }; }
repo() { [ -d "$1" ] || git clone -q --depth 1 "https://github.com/$2" "$1"; }

# Google GNM v4 (Apache-2.0)
repo gnm google/GNM
for m in gnm_head gnm_body gnm_openxr_head; do get gnmdata/$m.npz https://huggingface.co/google/gnm-v4/resolve/main/v4_0/$m.npz; done

# MPFB2 and MakeHuman footwear (CC0 and CC BY)
repo mpfb2 makehumancommunity/mpfb2
for p in makehuman_system_assets_cc0 shoes01_cc0 shoes02_ccby shoes03_ccby; do
  d=${p%_*}
  [ -d "$d" ] && continue
  get "$d.zip" "https://files.makehumancommunity.org/asset_packs/$d/$p.zip"
  mkdir -p "$d"; unzip -qo "$d.zip" -d "$d"; rm "$d.zip"
done

# CharMorph Vitruvian (CC0)
V=https://raw.githubusercontent.com/Upliner/CharMorph-Vitruvian/HEAD
get vit/char.blend https://media.githubusercontent.com/media/Upliner/CharMorph-Vitruvian/HEAD/char.blend
for t in 1001 1002; do
  for n in Light_Skin_Color Dark_Skin_Color Skin_Height Skin_Roughness Skin_Age_Height; do get vit/textures/4K/$n.$t.exr $V/textures/4K/$n.$t.exr; done
done
for n in Iris_Color.1007 Iris_Height.1007 Sclera_Color.1005; do get vit/textures/4K/$n.exr $V/textures/4K/$n.exr; done

# Motion capture (Microsoft Rocketbox, MIT; CMU Graphics Lab)
(cd "$HERE/kit/anim" && python fetch.py)

if [ "$1" = fit ]; then
  E=$SRC/fitenv
  PKGS="absl-py etils imageio immutabledict importlib_resources jaxtyping numpy opencv-python-headless opt-einsum rtree scipy tqdm trimesh typeguard==2.13.3 typing_extensions ai-edge-litert chex einops jax matplotlib mediapy optax>=0.2.4 pillow pygltflib huggingface_hub"
  if command -v uv >/dev/null; then uv venv -q --allow-existing -p 3.12 "$E"; VIRTUAL_ENV=$E uv pip install -q $PKGS
  else [ -x "$E/bin/python" ] || python3 -m venv "$E"; "$E/bin/pip" install -q $PKGS; fi
fi
echo "sources ready in $SRC"
