# Building act 3 assets

```
npm i --prefix /tmp/pw gltfpack playwright-core
export PYTHONPATH=/tmp/py        # wherever numpy and pillow live, if not in the system python3
sh build.sh [target ...]         # a set, kit-<area>, tex-<area> or an area; FLAGS=--fast skips the bake
node budget.mjs [area]           # sizes, triangles and draw calls per device class
python3 credits.py               # fold recorded sources into assets/betrayal/CREDITS.md
```

| Area | Sets | Chapter |
| --- | --- | --- |
| `city` | alley, drive, tenement, streets | back-in (streets are played in walls and unplugged) |
| `home` | oracle | oracle |
| `hotel` | stairs, eighth, and props hosted in `lafayette` | ambush |
| `cavity` | walls | walls |
| `shop` | tvshop, and props hosted in `neb-core` | unplugged |

Each area owns `areas/<area>.py` (assembly, finishing pass, kit), `areas/<area>_tex.py` (its textures) and any `areas/<area>_*.py` helpers. Its runtime side is `acts/betrayal/view/areas/<area>.js` and `acts/betrayal/areas/<area>.js`.

## Pieces

- `geo.py`: the mesh accumulator. Game axes, Y up, metres. `G.at` frames, `G.node` separate nodes, `G.into` another group in the same frame, `G.tint`.
- `craft.py`: rounded boxes, lofts, sweeps, bevelled extrusions, cloth, rubble, warping and vertex painting, instancing, and a bridge to Blender modifiers and bmesh.
- `arch.py`, `props*.py`, `detail.py`: rooms, the shared prop builders (`P[kind]`; re-registering a kind in an area module replaces it for that area) and dressing helpers.
- `mats.py`: the shared material table and `surf()` for an area's own surfaces.
- `texlib.py`: fetching CC0 scans and writing surfaces. `scans.py`: scanned props packed into an atlas.
- `decay.py`: shared ruin dressing (rubble heaps, broken lath, torn plaster, cables, dust sheets). `damage.py` composes the craters drawn by `view/wreck.js` (`sh build.sh damage`).
- `bake.py`: per-vertex occlusion and export.

## Device classes

Geometry inside `with G.tier('hi')` is drawn on desktop `high` and `ultra`; `with G.tier('lo')` everywhere else. Phones should draw about what the first release drew, so put new density under `hi` with a cheap stand-in under `lo`, or in the `fine2` dressing layer. Both versions ship in the same file, at roughly 10–15 bytes a triangle. `craft.instance` and `prop.put(inst=True)` store one copy of a prop repeated many times.

## Own surfaces

```python
# areas/home_tex.py
from texlib import *
scanned('home_floor', 'wood_floor_worn', px=1024, grade=lambda a: grade(a, sat=0.7), rough=(0.45, 0.1), relief=(0.03, 60))
write('home_paper', col, h=height, k=1.5, rough=0.75)

# areas/home.py
mats.surf('home_floor', 'wood', 2.0, pom=0.005)
mats.surf('home_paper', 'plaster', 0.6, k='m')
```

Prefix names with the area. `texlib.Sheet` packs labels and pictures; `mats.cell(sheet, key)` returns the UVs. `view/core.js` `onSurface(tex, fn)` can adjust the material at load, and `maps(V, tex, owner)` lends the maps to code-built materials.

## Scanned props

```python
A = scans.Atlas(G, 'oracle_props', px=2048)
chair = A.get('ArmChair_01', px=512, tris=4000, lo=1200)
chair.put(1.2, 0, -2, ry=0.5)
```

`python3 scans.py list <regex>`, `python3 scans.py info <id>` and `python3 scans.py sheet out.jpg /<regex>` browse the catalogue. Sources are recorded in `gen/` for the credits; anything else goes in `areas/<area>_credits.md`.

## Bake options

`@setdef(name, **opt)` takes the arguments of `bake.bake`, `skip=True`, and `groups=(...)` for further nodes to bake.
