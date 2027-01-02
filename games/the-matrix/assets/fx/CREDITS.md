# fx asset credits

No film-derived material is used. Build scripts live in `tests/the-matrix/fx/art/`.

| Files | Source | Licence |
| --- | --- | --- |
| `fire.webp`, `flame.webp`, `fire_flow.webp` | Re-rendered and repacked by `vol.cpp` and `pack_fire.py` from the two CC0 libraries below | CC0 1.0 |
| `vol_a.webp`, `vol_b.webp` | Offline 3D fluid simulation and six-way lit volume render written for this project: `fluid.cpp`, `pack_vol.py` | Original work |
| `sprites.webp`, `decals.webp`, `decals_n.webp`, `noise.webp` | Procedural generator written for this project: `sprites.py` | Original work |

## Third-party sources

- **Unity Labs Paris**, [Free VFX image sequences and flipbooks](https://unity.com/blog/engine-platform/free-vfx-image-sequences-flipbooks), released under CC0. Used: `Explosion00`, `Explosion01-light`, `Explosion01-light-nofire`, `Explosion02HD`, `Flame03-hollow`.
- **JangaFX**, [Free VDB animations created with EmberGen](https://jangafx.com/software/embergen/download/free-vdb-animations), released under CC0 (public domain). Used: Gasoline Explosion, Ground Explosion, Small Camp Fire.

The code-rain glyphs are hand-authored strokes rasterised at runtime (`fx/glyphs.js`). The rigid-body, rope and cloth solvers are original code written for this project.
