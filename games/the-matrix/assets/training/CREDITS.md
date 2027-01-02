# Training act assets

Every model in this folder was generated procedurally in Blender by the scripts in
`tests/the-matrix/training/` (`build_*.py`, `kit.py`, `ship.py`, `city.py`) and compressed with
`pack.mjs`. No third-party models, textures or scans are included.

Surfaces named `lib_*` use the shared material library; see `assets/gfx/CREDITS.md`.
Monitor screens, signs, skies, mat weave and other runtime textures are drawn in code by
`acts/training/view/tex.js`, `tv.js` and the set views.

Rebuild with `sh tests/the-matrix/training/build.sh [name ...]`.
