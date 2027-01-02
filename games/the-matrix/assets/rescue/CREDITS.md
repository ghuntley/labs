# Rescue act assets

The models in this folder were generated procedurally for this game, with some shapes taken from CC0
scans. The textures mix procedural maps with CC0 scans. No film material is included.

- `*.glb`: built in Blender by the scripts in `tests/the-matrix/rescue/art/` (`office.py`, `lobby.py`,
  `ruin.py`, `shaft.py`, `roof.py`, `air.py`, `heli.py`, `props.py`, `racks.py`, with `kit.py`, `interrogation.py`, `roofkit.py`,
  `fracture.py` and `scans.py`) and compressed
  with `pack.mjs`. Extruded lettering uses Blender's built-in font.
- `tex/*.webp`: built with numpy by `tests/the-matrix/rescue/art/tex.py`. Each surface has colour
  (`_c`), normal (`_n`) and occlusion, roughness and metalness (`_o`) maps. `racks_c` is rendered
  from the modelled guns by `racks.py` and smeared into `rush_c` by `rush.py`. Lettering in the decals
  uses the DejaVu fonts.
- The skyline, signs, monitor screens, clutter and other runtime textures are drawn in code under
  `acts/rescue/view/`.

## Scans

All scans are in the public domain (CC0 1.0). They were recoloured, combined and given extra detail.

| Source | Scan | Used in |
| --- | --- | --- |
| [ambientCG](https://ambientcg.com) | Granite002A, Granite004A | `granite` |
| ambientCG | Marble006, Marble009, Marble016 | `marble` |
| ambientCG | Concrete018 | `rubble` |
| ambientCG | Gravel043 | `ruin` |
| ambientCG | Wood051 | `wood` |
| [Poly Haven](https://polyhaven.com) | rock_face_03, rock_boulder_dry | `rubble`, `ruin`, the broken cores in `ruin.glb` |
| Poly Haven | moon_rock_01, moon_rock_03, rock_07 (models) | lumps of rubble in `ruin.glb` |
| Poly Haven | concrete_floor_02 | `concrete`, `pavers` |
| Poly Haven | concrete_wall_006 | `shaft`, `clad` |
| Poly Haven | metal_plate | `tread` |

Rebuild with `sh tests/the-matrix/rescue/art/build.sh [tex office lobby ruin shaft roof air heli props racks]`.
