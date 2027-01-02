# Set-building kit

Optional Python toolkit for authoring sets. It writes the `scene.glb` and `scene.json` that `../pipe/build.py` bakes, so it can be mixed with or ignored in favour of Blender. Adapted from the toolkit in `tests/neuromancer/art/world`.

```sh
export PATH=/tmp/gr/venv/bin:$PATH
python tests/gravitys-rainbow/art/kit/example.py          # worked example (writes the `demo` scene)
```

A set script in `art/sets/<id>/build.py` starts with

```python
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../kit'))
from tk import *
s = Set('roof')
...
s.save(build=sys.argv[1] if len(sys.argv) > 1 else None)   # fast | full | preview
```

| Module | Contents |
| --- | --- |
| `geo.py` | Materials (`Mat`, `paint`, `wood`, `brass`, `iron`, `enamel`, `cloth`, `glass`, `glow`, `lampglow`…) and modelling on `s`: `box cb cc beam cyl lathe ball torus rod tube pipe cable ext slab sweep mould grid floor ceil panel wallq`, frames `with s.at(x,y,z,ry)`. |
| `scene.py` | `Set`: lights, placement `s.put(name, x, y, z, ry, sc, ...)`, marks `s.mk / s.at3 / s.setmark`, `s.block`, `s.shot`, `s.spawnshot`, `s.fx`, `s.weather`, `s.indoors`, `s.flooris`, `s.crowd`, `s.gameprop`, `s.sit`, `s.sun`, `s.sky`, `s.look`, `s['key']` for `extra`. |
| `arch.py` | `shell`, `Wall`, `wallface`, `trim`, `door`, `window`, `glazing`, `curtain`, lamps (`lamp key fill wash pendant sconce tablelamp candle`), `sign pic poster decal fdecal stencil rug`, `pipes cables`, placement helpers. |
| `furn.py`, `city.py`, `more.py` | Counters, shelving, streets, terrain, vaults, desks, trusses, balustrades, skies (`s.hdri`). |
| `tex.py`, `gentex*.py` | Surface layers. Any Poly Haven texture works as `Mat('ph:<id>')`. |
| `lib_*.py` | Placeable pieces. Any Poly Haven model id works in `s.put`; register tuned ones with `kit.scan(name, id, tris, res)`. |
| `art.py`, `pics.py` | Pictures: `art0..15`, `photo0..3`, `poster0..8`, `maplondon maplondon2 mapeurope mapgermany mapberlin mapos`, `rug0..3`, decals, foliage; generators `pics.doc news notice board crop`. |
| `bl.py` | Blender booleans, bevels, subdivision and cloth. |
| `export.py` | Folds materials into a few dozen draw calls and writes the scene. |

Conventions: metres, +y up, yaw 0 faces +z (`S_`), `N_` faces -z, `E_` +x, `W_` -x. Lamp strengths are in lamp units (`i=4` lights a small room). Emission `e` is in display units. `s.xk` scales exposure.

Useful knobs on `s`: `density` (lightmap texels/m), `spp`, `cell`, `vol`, `own` (dedicated materials), `hero`, `sizes`, `keep`, `budget` (atlas pixels), `opts[layer]` and `all` (extra pipeline material options such as `wet`, `wear`, `dirt`, `macro`), `wet`, `bake`, `cfg`. `with s.group('b1')` tags geometry; `with s.detail(1)` marks clutter dropped on low tiers; `with s.mode(lmk=0.3)` lowers lightmap density.

Put your own generators in `art/kit/<owner>/` (files named `lib_*.py` there are registered automatically).
