# Rescue act assets

The models in this folder were generated procedurally for this game. The textures mix procedural
maps with CC0 scans. No film material is included.

- `*.glb`: built in Blender by the scripts in `tests/the-matrix/rescue/art/` (`office.py`, `lobby.py`,
  `shaft.py`, `roof.py`, `air.py`, `heli.py`, `props.py`, `racks.py`, with `kit.py`, `interrogation.py` and `roofkit.py`) and compressed
  with `pack.mjs`. Extruded lettering uses Blender's built-in font.
- `tex/*.webp`: built with numpy by `tests/the-matrix/rescue/art/tex.py`. Each surface has colour
  (`_c`), normal (`_n`) and occlusion, roughness and metalness (`_o`) maps. `racks_c` is rendered
  from the modelled guns by `racks.py`. Lettering in the decals
  uses the DejaVu fonts.
- The skyline, signs, monitor screens, clutter and other runtime textures are drawn in code under
  `acts/rescue/view/`.

## Scans

All scans are in the public domain (CC0 1.0). They were recoloured, combined and given extra detail.

| Source | Scan | Used in |
| --- | --- | --- |
| [ambientCG](https://ambientcg.com) | Granite002A | `granite` |
| ambientCG | Marble009, Marble016 | `marble` |
| ambientCG | Wood051 | `wood` |
| [Poly Haven](https://polyhaven.com) | concrete_debris | `rubble` |
| Poly Haven | concrete_floor_02 | `concrete`, `pavers` |
| Poly Haven | concrete_wall_006 | `shaft`, `clad` |
| Poly Haven | metal_plate | `tread` |

Rebuild with `sh tests/the-matrix/rescue/art/build.sh [tex office lobby shaft roof air heli props racks]`.
