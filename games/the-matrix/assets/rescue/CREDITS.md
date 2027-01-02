# Rescue act assets

Every model and texture in this folder was generated procedurally for this game. No third-party
models, textures, scans or film material are included.

- `*.glb`: built in Blender by the scripts in `tests/the-matrix/rescue/art/` (`office.py`, `lobby.py`,
  `shaft.py`, `roof.py`, `air.py`, `heli.py`, `props.py`, with `kit.py` and `roofkit.py`) and compressed
  with `pack.mjs`. Extruded lettering uses Blender's built-in font.
- `tex/*.webp`: generated with numpy by `tests/the-matrix/rescue/art/tex.py`.
- The skyline, signs, monitor screens and other runtime textures are drawn in code under
  `acts/rescue/view/`.

Rebuild with `sh tests/the-matrix/rescue/art/build.sh [tex office lobby shaft roof air heli props]`.
