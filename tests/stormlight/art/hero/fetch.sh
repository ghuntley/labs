#!/bin/sh
# Fetches the sources the hero heads are built from into $SL_HERO (default /tmp/hero). Safe to rerun.
#   sh fetch.sh        GNM head model and Vitruvian donor skin
#   sh fetch.sh fit    also the environment for fitface.py (GNM Head Prediction)
# Build tools: pip install numpy scipy numba opencv-python-headless pillow OpenEXR ; Blender 4.2+ for vit_export.py.
set -e
SRC=${SL_HERO:-/tmp/hero}
mkdir -p "$SRC"; cd "$SRC"
get() { [ -s "$1" ] || { mkdir -p "$(dirname "$1")"; curl -fsSL --retry 3 -o "$1.part" "$2" && mv "$1.part" "$1"; }; }

# Google GNM v4 (Apache-2.0)
[ -d gnm ] || git clone -q --depth 1 https://github.com/google/GNM gnm
for m in gnm_head gnm_openxr_head; do get gnmdata/$m.npz https://huggingface.co/google/gnm-v4/resolve/main/v4_0/$m.npz; done

# CharMorph Vitruvian (CC0)
V=https://raw.githubusercontent.com/Upliner/CharMorph-Vitruvian/HEAD
get vit/char.blend https://media.githubusercontent.com/media/Upliner/CharMorph-Vitruvian/HEAD/char.blend
get vit/config.yaml $V/config.yaml
for n in Light_Skin_Color.1001 Dark_Skin_Color.1001 Skin_Height.1001 Skin_Roughness.1001 Skin_Age_Height.1001 \
         Iris_Color.1007 Iris_Height.1007 Sclera_Color.1005 Sclera_Height.1005; do get vit/textures/4K/$n.exr $V/textures/4K/$n.exr; done

# Portraits of invented adults go in $SRC/gen/<name>/{front,l40,r40}.jpg; see README.md.
mkdir -p gen fits out

if [ "$1" = fit ]; then
  E=$SRC/fitenv
  [ -x "$E/bin/python" ] || python3 -m venv "$E"
  "$E/bin/pip" install -q absl-py etils imageio immutabledict importlib_resources jaxtyping numpy opencv-python-headless opt-einsum rtree scipy tqdm trimesh \
    typeguard==2.13.3 typing_extensions ai-edge-litert chex einops jax matplotlib mediapy "optax>=0.2.4" pillow pygltflib huggingface_hub
fi
echo "sources ready in $SRC"
