# Finale act assets

## Models
Every `.glb` in this folder (`hotel`, `sewer`, `neb`, `sentinel`, `subway`, `street`, `tenement`, `city`) was modelled procedurally in Blender by the scripts in `tests/the-matrix/finale/art/`. Props taken from CC0 scans are listed under "Per-set surfaces and props".

## Scanned surfaces
These textures are resized, colour graded and weathered from scans published by [Poly Haven](https://polyhaven.com) under [CC0 1.0](https://polyhaven.com/license). `tex_world.py`, `tex_machines.py` and `tex_detail.py` build them, and pack the scans' displacement into the blue channel of the normal maps.

| Files | Source | Licence |
| --- | --- | --- |
| `tex/board_*` | [Wood Planks Grey](https://polyhaven.com/a/wood_planks_grey) | CC0 1.0 |
| `tex/timber_*` | [Weathered Peeling Timber](https://polyhaven.com/a/weathered_peeling_timber) | CC0 1.0 |
| `tex/ply_*` | [Plywood](https://polyhaven.com/a/plywood) | CC0 1.0 |
| `tex/floor_*` | [Concrete Floor 02](https://polyhaven.com/a/concrete_floor_02) | CC0 1.0 |
| `tex/conc_*` | [Dirty Concrete](https://polyhaven.com/a/dirty_concrete) | CC0 1.0 |
| `tex/plaster_*` | [Worn Plaster Wall](https://polyhaven.com/a/worn_plaster_wall) | CC0 1.0 |
| `tex/paint_*` | [Worn Plaster Wall](https://polyhaven.com/a/worn_plaster_wall) | CC0 1.0 |
| `tex/peel_*` | [Damaged Plaster](https://polyhaven.com/a/damaged_plaster) | CC0 1.0 |
| `tex/brick_*` | [Brick Wall 02](https://polyhaven.com/a/brick_wall_02) | CC0 1.0 |
| `tex/brick2_*` | [Yellow Brick](https://polyhaven.com/a/yellow_brick) | CC0 1.0 |
| `tex/asphalt_*` | [Asphalt 02](https://polyhaven.com/a/asphalt_02) | CC0 1.0 |
| `tex/pave_*` | [Concrete Pavement](https://polyhaven.com/a/concrete_pavement) | CC0 1.0 |
| `tex/rust_*` | [Rusty Metal 02](https://polyhaven.com/a/rusty_metal_02) | CC0 1.0 |
| `tex/plate_*` | [Metal Plate](https://polyhaven.com/a/metal_plate) | CC0 1.0 |
| `tex/shutter_*` | [Painted Metal Shutter](https://polyhaven.com/a/painted_metal_shutter) | CC0 1.0 |
| `tex/corr_*` | [Worn Corrugated Iron](https://polyhaven.com/a/worn_corrugated_iron) | CC0 1.0 |
| `tex/paper_*` | [Decrepit Wallpaper](https://polyhaven.com/a/decrepit_wallpaper) | CC0 1.0 |
| `tex/wood_*` | [Old Wood Floor](https://polyhaven.com/a/old_wood_floor) | CC0 1.0 |
| `tex/carpet_*` | [Dirty Carpet](https://polyhaven.com/a/dirty_carpet) | CC0 1.0 |
| `tex/lino_*` | [Old Linoleum Flooring 01](https://polyhaven.com/a/old_linoleum_flooring_01) | CC0 1.0 |
| `tex/cloth_*` | [Rough Linen](https://polyhaven.com/a/rough_linen) | CC0 1.0 |
| `tex/gravel_*` | [Bicolour Gravel](https://polyhaven.com/a/bicolour_gravel) | CC0 1.0 |
| `tex/slab_*` | [Large Floor Tiles 02](https://polyhaven.com/a/large_floor_tiles_02) | CC0 1.0 |
| `tex/block_*` | [Concrete Block Wall](https://polyhaven.com/a/concrete_block_wall) | CC0 1.0 |
| `tex/cobble_*` | [Square Cobblestone](https://polyhaven.com/a/square_cobblestone) | CC0 1.0 |
| `tex/ashlar_*` | [Concrete Wall 008](https://polyhaven.com/a/concrete_wall_008) | CC0 1.0 |
| `tex/bark_*` | [Tree Bark 03](https://polyhaven.com/a/tree_bark_03) | CC0 1.0 |
| `tex/cavern_*` | [Concrete Wall 006](https://polyhaven.com/a/concrete_wall_006) | CC0 1.0 |
| `tex/rock_*` | [Rock Face 03](https://polyhaven.com/a/rock_face_03) | CC0 1.0 |
| `tex/dmatte_*` | [Grey Plaster](https://polyhaven.com/a/grey_plaster) | CC0 1.0 |
| `tex/dpaint_*` | [Painted Plaster Wall](https://polyhaven.com/a/painted_plaster_wall) | CC0 1.0 |
| `tex/diron_*` | [Rusty Metal 02](https://polyhaven.com/a/rusty_metal_02) | CC0 1.0 |
| `tex/dgrain_*` | [Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01) | CC0 1.0 |

## Procedural textures
`tile`, `fac1`–`fac4`, `roof`, `grate`, `fence`, `awning` (`tex_world.py`), `roofs`, `sprawl` (`tex_city.py`), `leaves`, `shops`, `net` (`tex_street.py`), `walls` (`tex_walls.py`), `hull`, `skin`, `tent`, `water` (`tex_machines.py`), `dgloss`, `dsack`, `dmetal`, `dcard`, `dsheet`, `dcanvas` (`tex_detail.py`) and the `decal` and `signs` atlases (`tex_atlas.py`, `tex_atlas_maps.py`) are generated in code. All signage and graffiti text is original.

<!-- per-set credits: written by tests/the-matrix/finale/art/credits.py -->
## Per-set surfaces and props
Built by the per-set `tex_*.py` scripts and `scans.py`. Sources are from [Poly Haven](https://polyhaven.com) under [CC0 1.0](https://polyhaven.com/license) and, where marked, [ambientCG](https://ambientcg.com) by Lennart Demes under [CC0 1.0](https://docs.ambientcg.com/license/).

| Files | Source | Licence |
| --- | --- | --- |
| `tex/sdec_*` | [GraffitiSet001](https://ambientcg.com/view?id=GraffitiSet001) (ambientCG), [Concrete036](https://ambientcg.com/view?id=Concrete036) (ambientCG), [Leaking002](https://ambientcg.com/view?id=Leaking002) (ambientCG), [Leaking004](https://ambientcg.com/view?id=Leaking004) (ambientCG), [Leaking001](https://ambientcg.com/view?id=Leaking001) (ambientCG), [Leaking005](https://ambientcg.com/view?id=Leaking005) (ambientCG), [Leaking003](https://ambientcg.com/view?id=Leaking003) (ambientCG), [Leaking008](https://ambientcg.com/view?id=Leaking008) (ambientCG), [Concrete019](https://ambientcg.com/view?id=Concrete019) (ambientCG), [AsphaltDamageSet002](https://ambientcg.com/view?id=AsphaltDamageSet002) (ambientCG), [AsphaltDamageSet001](https://ambientcg.com/view?id=AsphaltDamageSet001) (ambientCG), [Smear001](https://ambientcg.com/view?id=Smear001) (ambientCG), [Fingerprints002](https://ambientcg.com/view?id=Fingerprints002) (ambientCG), [ChewingGum001](https://ambientcg.com/view?id=ChewingGum001) (ambientCG), [CardboardSet001](https://ambientcg.com/view?id=CardboardSet001) (ambientCG) | CC0 1.0 |
| `tex/sfloor_*` | [Damaged Concrete Floor](https://polyhaven.com/a/damaged_concrete_floor), [Hangar Concrete Floor](https://polyhaven.com/a/hangar_concrete_floor), [ChewingGum001](https://ambientcg.com/view?id=ChewingGum001) (ambientCG) | CC0 1.0 |
| `tex/sflute_*` | [CorrugatedSteel005](https://ambientcg.com/view?id=CorrugatedSteel005) (ambientCG), [Metal009](https://ambientcg.com/view?id=Metal009) (ambientCG), [Smear004](https://ambientcg.com/view?id=Smear004) (ambientCG) | CC0 1.0 |
| `tex/shero_*` | [GraffitiSet001](https://ambientcg.com/view?id=GraffitiSet001) (ambientCG), [PaintedPlaster012](https://ambientcg.com/view?id=PaintedPlaster012) (ambientCG), [PaintedPlaster014](https://ambientcg.com/view?id=PaintedPlaster014) (ambientCG), [PaintedPlaster011](https://ambientcg.com/view?id=PaintedPlaster011) (ambientCG), [Concrete Wall 003](https://polyhaven.com/a/concrete_wall_003), [Leaking004](https://ambientcg.com/view?id=Leaking004) (ambientCG), [Leaking003](https://ambientcg.com/view?id=Leaking003) (ambientCG), [Concrete036](https://ambientcg.com/view?id=Concrete036) (ambientCG), [Leaking001](https://ambientcg.com/view?id=Leaking001) (ambientCG), [Leaking008](https://ambientcg.com/view?id=Leaking008) (ambientCG), [PaintedPlaster009](https://ambientcg.com/view?id=PaintedPlaster009) (ambientCG) | CC0 1.0 |
| `tex/spier_*` | [Concrete Wall 006](https://polyhaven.com/a/concrete_wall_006), [Concrete028](https://ambientcg.com/view?id=Concrete028) (ambientCG) | CC0 1.0 |
| `tex/sprop_*` | [Fabric Leather 02](https://polyhaven.com/a/fabric_leather_02), [Leather033C](https://ambientcg.com/view?id=Leather033C) (ambientCG), [Concrete036](https://ambientcg.com/view?id=Concrete036) (ambientCG), [Brown Leather](https://polyhaven.com/a/brown_leather), [Cardboard004](https://ambientcg.com/view?id=Cardboard004) (ambientCG), [Cardboard002](https://ambientcg.com/view?id=Cardboard002) (ambientCG), [Leaking004](https://ambientcg.com/view?id=Leaking004) (ambientCG), [PaintedMetal012](https://ambientcg.com/view?id=PaintedMetal012) (ambientCG), [Metal024](https://ambientcg.com/view?id=Metal024) (ambientCG), [PaintedMetal006](https://ambientcg.com/view?id=PaintedMetal006) (ambientCG), [Leaking003](https://ambientcg.com/view?id=Leaking003) (ambientCG), [Metal009](https://ambientcg.com/view?id=Metal009) (ambientCG), [Smear001](https://ambientcg.com/view?id=Smear001) (ambientCG), [Rough Plaster Broken](https://polyhaven.com/a/rough_plaster_broken), [Old Wood Floor](https://polyhaven.com/a/old_wood_floor), [Rusty Metal 02](https://polyhaven.com/a/rusty_metal_02), [Painted Metal Shutter](https://polyhaven.com/a/painted_metal_shutter), [GraffitiSet001](https://ambientcg.com/view?id=GraffitiSet001) (ambientCG), [Paper003](https://ambientcg.com/view?id=Paper003) (ambientCG), [Fish Hoek Beach](https://polyhaven.com/a/fish_hoek_beach) | CC0 1.0 |
| `tex/ssign_*` | [GraffitiSet001](https://ambientcg.com/view?id=GraffitiSet001) (ambientCG), [Fish Hoek Beach](https://polyhaven.com/a/fish_hoek_beach), [Paper003](https://ambientcg.com/view?id=Paper003) (ambientCG), [PaintedPlaster016](https://ambientcg.com/view?id=PaintedPlaster016) (ambientCG), [Concrete036](https://ambientcg.com/view?id=Concrete036) (ambientCG), [Leaking001](https://ambientcg.com/view?id=Leaking001) (ambientCG), [Venice Sunset](https://polyhaven.com/a/venice_sunset), [Kiara 1 Dawn](https://polyhaven.com/a/kiara_1_dawn), [Smear004](https://ambientcg.com/view?id=Smear004) (ambientCG), [Canary Wharf](https://polyhaven.com/a/canary_wharf) | CC0 1.0 |
| `tex/sskim_*` | [PaintedPlaster012](https://ambientcg.com/view?id=PaintedPlaster012) (ambientCG), [Plaster Grey 04](https://polyhaven.com/a/plaster_grey_04) | CC0 1.0 |
| `tex/stile_*` | [Tiles133C](https://ambientcg.com/view?id=Tiles133C) (ambientCG), [SurfaceImperfections003](https://ambientcg.com/view?id=SurfaceImperfections003) (ambientCG), [Concrete036](https://ambientcg.com/view?id=Concrete036) (ambientCG) | CC0 1.0 |
| `tex/swall_*` | [PaintedPlaster011](https://ambientcg.com/view?id=PaintedPlaster011) (ambientCG), [PaintedPlaster014](https://ambientcg.com/view?id=PaintedPlaster014) (ambientCG), [PaintedPlaster009](https://ambientcg.com/view?id=PaintedPlaster009) (ambientCG), [Concrete Wall 003](https://polyhaven.com/a/concrete_wall_003), [Leaking004](https://ambientcg.com/view?id=Leaking004) (ambientCG), [Leaking001](https://ambientcg.com/view?id=Leaking001) (ambientCG), [Leaking008](https://ambientcg.com/view?id=Leaking008) (ambientCG) | CC0 1.0 |
| `tex/swool_*` | [Fabric031](https://ambientcg.com/view?id=Fabric031) (ambientCG), [Poly Wool Herringbone](https://polyhaven.com/a/poly_wool_herringbone), [Concrete036](https://ambientcg.com/view?id=Concrete036) (ambientCG) | CC0 1.0 |

Scanned props, simplified and packed into shared atlases:

| Files | Model | Authors | Licence |
| --- | --- | --- | --- |
| `tex/scan_subway_*` | [Can Rusted](https://polyhaven.com/a/can_rusted) | Rahul Chaudhary | CC0 1.0 |
| `tex/scan_subway_*` | [Cardboard Box 01](https://polyhaven.com/a/cardboard_box_01) | Rahul Chaudhary | CC0 1.0 |
| `tex/scan_subway_*` | [Metal Trash Can](https://polyhaven.com/a/metal_trash_can) | GurJas Studios | CC0 1.0 |
| `tex/scan_subway_*` | [Plastic Bottle Gallon](https://polyhaven.com/a/plastic_bottle_gallon) | Rahul Chaudhary | CC0 1.0 |
| `tex/scan_subway_*` | [Trashbag](https://polyhaven.com/a/trashbag) | Benny Weimer | CC0 1.0 |
| `tex/scan_subway_*` | [Utility Box 01](https://polyhaven.com/a/utility_box_01) | James Ray Cock | CC0 1.0 |
| `tex/scan_subway_*` | [Vintage Suitcase](https://polyhaven.com/a/vintage_suitcase) | Maximilian Schuster | CC0 1.0 |

<!-- end of per-set credits -->

## Fonts rasterised into the atlases
No font files ship with the game. Lettering in `tex/signs_c.webp`, `tex/decal_c.webp` and the per-set atlases was drawn with:

| Font | Licence |
| --- | --- |
| [Liberation Sans and Serif](https://github.com/liberationfonts/liberation-fonts) | SIL Open Font License 1.1 |
| [DejaVu Sans, Serif and Sans Mono](https://dejavu-fonts.github.io/) | Bitstream Vera licence (DejaVu changes public domain) |
| [WenQuanYi Micro Hei](http://wenq.org/wqy2/) | Apache License 2.0 |

Rebuild everything with `sh tests/the-matrix/finale/art/build.sh`.
