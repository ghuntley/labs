# Training act assets

The models in this folder were built in Blender by the scripts in
`tests/the-matrix/training/` (`build_*.py`, `kit.py`, `parts.py`, `joinery.py`, `dress.py`, `ship.py`, `city.py`, `sculpt.py`) and compressed with
`pack.mjs`. Scanned props merged into them and other third-party sources are credited below.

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
- `tatami`: [Tatami Mat Borderless](https://polyhaven.com/a/tatami_mat_borderless) by Charlotte Baglioni, Poly Haven, CC0
- `timber`: [Dark Wood](https://polyhaven.com/a/dark_wood) by Dario Barresi, Dimitrios Savva, Rico Cilliers, Poly Haven, CC0
- `boards`: [Wood Floor Worn](https://polyhaven.com/a/wood_floor_worn) by Dimitrios Savva, Poly Haven, CC0
- `reeds`: [Bamboo Wall](https://polyhaven.com/a/bamboo_wall) by Amal Kumar, Poly Haven, CC0
- `clay`: [Clay Plaster](https://polyhaven.com/a/clay_plaster) by Amal Kumar, Poly Haven, CC0
<!-- /scans -->

<!-- props -->
## Scanned props

`props_*` atlases and the props drawn with them derive from these CC0 models, simplified and repacked by `tests/the-matrix/training/scanprops.py`.

- `props_dojo`: [Antique Katana 01](https://polyhaven.com/a/antique_katana_01) by Tal Swicegood, Poly Haven, CC0
- `props_dojo`: [Wooden Candlestick](https://polyhaven.com/a/wooden_candlestick) by Josh Dean, Poly Haven, CC0
- `props_dojo`: [Katana Stand 01](https://polyhaven.com/a/katana_stand_01) by Rico Cilliers, Poly Haven, CC0
- `props_dojo`: [Wooden Bucket 01](https://polyhaven.com/a/wooden_bucket_01) by James Ray Cock, Poly Haven, CC0
- `props_dojo`: [Ceramic Vase 01](https://polyhaven.com/a/ceramic_vase_01) by James Ray Cock, Poly Haven, CC0
- `props_dojo`: [Antique Ceramic Vase 01](https://polyhaven.com/a/antique_ceramic_vase_01) by James Ray Cock, Poly Haven, CC0
- `props_dojo`: [Brass Vase 03](https://polyhaven.com/a/brass_vase_03) by Rico Cilliers, Poly Haven, CC0
<!-- /props -->

<!-- art -->
## Pictures

`art_*` pictures are assembled from these CC0 works and scans by `tests/the-matrix/training/art.py`.

- [Left Scroll from Calligraphy Couplet](https://clevelandart.org/art/2023.162.1) by Liang Qichao (Chinese, 1873–1929), The Cleveland Museum of Art, CC0
- [Right Scroll from Calligraphy Couplet](https://clevelandart.org/art/2023.162.2) by Liang Qichao (Chinese, 1873–1929), The Cleveland Museum of Art, CC0
- [Calligraphy in Semi-Cursive Style (xing-caoshu)](https://clevelandart.org/art/2003.354) by Yueshan Daozong (Chinese, 1629–1709), The Cleveland Museum of Art, CC0
- [Landscape with Gentle Peaks](https://clevelandart.org/art/1978.7) by Kan Tenju (Japanese, 1727–1795), The Cleveland Museum of Art, CC0
- [Poem on Imperial Gift of an Embroidered Silk: Calligraphy in Running-Standard Script (xingkaishu)](https://clevelandart.org/art/1998.169) by Wen Zhengming (Chinese, 1470–1559), The Cleveland Museum of Art, CC0
- [Calligraphy in Semi-Cursive Style (xing-caoshu)](https://clevelandart.org/art/2003.353) by Yueshan Daozong (Chinese, 1629–1709), The Cleveland Museum of Art, CC0
- [Quatrefoil Jacquard Fabric](https://polyhaven.com/a/quatrefoil_jacquard_fabric) by colormass, Rico Cilliers, Poly Haven, CC0
- [Floral Jacquard](https://polyhaven.com/a/floral_jacquard) by colormass, Rico Cilliers, Poly Haven, CC0
- [Fine Grained Wood](https://polyhaven.com/a/fine_grained_wood) by Rob Tuytel, Poly Haven, CC0
<!-- /art -->
