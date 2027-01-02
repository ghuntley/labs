# Training act assets

Every model in this folder was generated procedurally in Blender by the scripts in
`tests/the-matrix/training/` (`build_*.py`, `kit.py`, `parts.py`, `dress.py`, `ship.py`, `city.py`, `sculpt.py`) and compressed with
`pack.mjs`. Third-party sources are credited below.

Surfaces named `lib_*` use the shared material library; see `assets/gfx/CREDITS.md`.
Monitor screens, signs, skies, mat weave and other runtime textures are drawn in code by
`acts/training/view/tex.js`, `view/pbr.js` and the set views.

`decal_*.webp` are painted procedurally by `tests/the-matrix/training/decals.py`. Their stencilled
lettering is rasterised from the DejaVu fonts (Bitstream Vera licence, public domain changes).
`screens.webp`, `plaque_c.webp` and `plaque_n.webp` are painted the same way by `screens.py`.

`tv.webp` holds the pictures on the Construct television. They are captures of this act's own sets,
made by `tests/the-matrix/training/tv.mjs`.

Rebuild with `sh tests/the-matrix/training/build.sh [name ...]`.

<!-- scans -->
## Scanned surfaces

`tex/` holds surfaces derived from these CC0 scans by `tests/the-matrix/training/scans.py`.

- `hull`: [Rusty Metal Sheet](https://polyhaven.com/a/rusty_metal_sheet) by Amal Kumar, Poly Haven, CC0
- `shutter`: [Rusted Shutter](https://polyhaven.com/a/rusted_shutter) by Dimitrios Savva, Poly Haven, CC0
- `deck`: [Metal Plate](https://polyhaven.com/a/metal_plate) by Rob Tuytel, Poly Haven, CC0
<!-- /scans -->
