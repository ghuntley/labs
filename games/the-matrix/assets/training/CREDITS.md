# Training act assets

Every model in this folder was generated procedurally in Blender by the scripts in
`tests/the-matrix/training/` (`build_*.py`, `kit.py`, `dress.py`, `ship.py`, `city.py`, `sculpt.py`) and compressed with
`pack.mjs`. No third-party models, textures or scans are included.

Surfaces named `lib_*` use the shared material library; see `assets/gfx/CREDITS.md`.
Monitor screens, signs, skies, mat weave and other runtime textures are drawn in code by
`acts/training/view/tex.js`, `view/pbr.js` and the set views.

`decal_*.webp` are painted procedurally by `tests/the-matrix/training/decals.py`. Their stencilled
lettering is rasterised from the DejaVu fonts (Bitstream Vera licence, public domain changes).

`tv.webp` holds the pictures on the Construct television. They are captures of this act's own sets,
made by `tests/the-matrix/training/tv.mjs`.

Rebuild with `sh tests/the-matrix/training/build.sh [name ...]`.
