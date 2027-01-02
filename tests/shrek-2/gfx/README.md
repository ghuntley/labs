# gfx tools and Blender pipeline

## Blender → game

`s2gfx.py` extends `tests/shrek-2/tools/s2blend.py` and re-exports all of it. Coordinates are game coordinates (x right, y up, z south). `example.py` is a complete worked example.

```python
# tests/shrek-2/<owner>/build_well.py      run:  blender -b --python tests/shrek-2/<owner>/build_well.py
import sys, os; sys.path.insert(0, os.path.join(os.getcwd(), 'tests/shrek-2/gfx')); import s2gfx as X

X.reset()
X.box('wall', (0, 1.5, 0), (6, 3, 0.4), X.lib('stone_wall', moss=0.3), bevel=0.03)
X.lathe('urn', [(0.2, 0), (0.35, 0.4), (0.15, 0.8)], X.lib('ceramic', tint='#4060a0'), at=(1, 0, 1))
X.prop(X.box('door', (0, 1, 0.3), (1, 2, 0.1), X.lib('wood_worn')), 'door')
X.merge()                                   # one draw call per material
X.export('assets/<owner>/well.glb')         # meshopt + WebP, extras kept
```

In the stage view: `root.add(await R.model('assets/<owner>/well.glb'))`.

### Materials
- `X.lib(id, tag=None, **params)`: shared library material (`lib_<id>__tag`). Params are those of `R.material`: `tint rough metal scale wet wear grime moss emissive glow pom sss opacity double sway`. The Blender viewport previews the texture; nothing is embedded.
- `X.pbr(name, color, rough, metal, normal, height, pom, ao, emit, glow, alpha, double, **hints)`: your own material. Inputs may be constants, image paths or numpy arrays (row 0 at the top). With `height` and `pom` (metres) it packs the relief convention for you. Hints: `kind wear grime moss wet sss sheen sway`.
- `X.pack_relief(height, normal=None)` and `X.normals_from_height(h)` if you pack by hand.
- `X.mat(...)` from s2blend still works for plain colours.

### Modelling
`X.box X.cyl X.sphere X.lathe(profile) X.extrude(outline, depth, axis) X.tube(path, r)`, `X.bevel(o, width)`, `X.smooth(o, angle)`, `X.jitter(o)` for hand-made wobble, `X.place X.copy X.instance X.join X.apply`.
Bevel visible edges by 1–3 cm. The renderer finds convex edges, including bevelled ones, for wear and silhouette relief.

### Nodes
- `X.prop(obj_or_list, id, origin=None, **extras)` → node `prop_<id>` with its origin at the base centre.
- `X.collider(name, centre, size)` → hidden `col_<name>`.
- `X.marker(name, at, **extras)` → named empty for sockets, lights, spawn points.
- `X.tag(o, noshadow=True)`, `mirror=True`, `noEdges=True`.

### UVs, baking
- `X.uv(o)` writes metric box UVs when a mesh has none; `export` does this for library materials. `X.unwrap(o)` for unique layouts.
- `X.bake(o, size, maps, high=None, pom=0)` bakes procedural nodes or a high-poly source into one PBR material.
- `X.bake_ao(objs)` bakes occlusion to vertex colours (needs dense geometry). `X.paint(o, fn)` paints vertex colours.

### Export
`X.export(path, objs=None, anim=False, quality=82)` prints draw calls, triangles and size, and warns past the per-stage budget (250 draws, 500k triangles, 3 MB). It uses Blender's own meshopt encoder, so no further compression step is needed. If you do run `gltf-transform optimize`, add `--prune-attributes false --flatten false --join false --palette false` to keep UVs, markers and prop origins; the loader repairs the common damage either way.
`X.preview('/tmp/p.png')` renders a quick check in Cycles.

## Look development
- `node tests/shrek-2/tools/serve.mjs 8420`, then `/tests/shrek-2/gfx/lookdev.html?scene=village&light=golden&q=high`. Scenes: village hall materials relief water coast decals flora, `model&glb=<path>`, or any stage id.
- `node tests/shrek-2/gfx/shoot.mjs village hall:tavern --lights day,night --q high --measure --out /tmp/dev`
- `node tests/shrek-2/gfx/survey.mjs [all|act|stage|chapter] --built --q medium` shoots every stage through its chapter's camera and compares brightness and saturation with the film. `--at 3,8,14` lists the moments tried, `--each` shoots every scene, `--light id` tries another preset.

## Rebuilding assets
`pip install numpy pillow scipy opencv-python-headless`. Downloads are cached in `$S2_CACHE` (default `/tmp/s2-src`).
- `textures.py [name…]` material sets (`proc.py` procedural generators, `texlib.py` helpers) → `gfx/texdata.js`
- `hdri.py` lighting probes → `gfx/hdridata.js`
- `decals.py` decal atlas and shared noise, wear, water maps
- `grade.py <frames> <frame-stats.csv>` measured grades → `gfx/gradedata.js`
- `node bake/bake.mjs [all|stage…]` bakes indirect light for the stages in `bake/stages.mjs` → `assets/gfx/bake/`, `gfx/bakedata.js`
- `credits.py` → `assets/gfx/CREDITS.md`; `node dump.mjs` → `lib.json` after editing `gfx/library.js`

## Tests
`node --test tests/shrek-2/gfx/gfx.test.mjs` and `node tests/shrek-2/gfx/smoke.mjs` (browser).
