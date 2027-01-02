---
cursor:
  subagentId: "bc-b160ff35-a696-525b-b50b-2a84e5e6fc10"
---

# surface API (v1)

Materials, the PBR texture library, silhouette parallax, ageing, decals, glass and emissive surfaces.
Branch `cursor/book-kit-surface-fc10`. Paths are relative to `tests/book-kit/`. `status.md` says what is implemented; calls marked *(full)* arrive with the full delivery and are safe to reference now.

Conventions: metres, +y up, linear RGB. Colours also accept `'#rrggbb'` or `0xrrggbb` as sRGB, like `render`. Amounts are 0..1.

## 1. Quick start

```js
import { install } from './kit/surface/index.js';
const surface = await install(engine);                 // engine.services.surface
await surface.load(['brick_red', 'cobble_grey']);
wall.material = surface.material('brick_red', { wear: 0.4, dirt: 0.5 });
floor.material = surface.material('cobble_grey', { wet: 0.8 });
surface.prepare(wall);                                 // optional: silhouette cutting and exact edge wear
```

```python
import surface                                         # PYTHONPATH=tests/book-kit/py
s = surface.get('brick_red')                           # unpacks from the shared library on demand
s.sizeM, s.avg, s.rough, s.metal, s.depthM, s.files    # files = {'a': path, 'n': path, 'h': path}
```

```
node tests/book-kit/tools/surface/fetch.mjs --list brick
node tests/book-kit/tools/surface/fetch.mjs brick_red cobble_grey 'metal_*'          # -> /tmp/kit/lib/surface/
node tests/book-kit/tools/surface/fetch.mjs brick_red soil --to games/<slug>/assets/kit/surface --hero brick_red --budget-mb 10
```

## 2. Runtime API

`install(engine, { base: 'surface/', hero, weather: true, auto: true, fallback: true })`
- `base`: folder under the asset base, or an absolute URL such as `'/lib/surface/'`.
- `hero`: `true` or a list of ids to load at 2K when the 2K files exist (library only; games ship one size).
- `auto`: prepare geometry that uses surface materials as it appears in the scene, within a per-tier budget.

| call | returns |
| --- | --- |
| `await load(ids, { hero })` | Loads textures. `ids` is an id, a list, or a tag `'#scifi'`. |
| `material(id, overrides)` | `Material`. Identical id + overrides share one material; pass `unique: true` for a private copy. Works before `load` finishes: it shows the mean colour and fills in when textures arrive. |
| `info(id)` | `{ id, group, kind, impact, sizeM, avg, rough, metal, depthM, tags, tile, aux, ready, ... }` |
| `list(tag)` | Ids. `tag` may be a tag, group, kind, glob (`'brick_*'`) or omitted. Only installed ids unless `{ all: true }`. |
| `has(id)` | True when that exact id is installed. |
| `find(nameOrTags, hints)` | Nearest installed id for a free-text name (`'Wall_Brick_Old_01'`) or `['stone','floor']`. `hints: { color, rough, metal }`. |
| `resolve(id)` | The installed id that will be drawn for `id`. |
| `textures(id)` | `{ a, n, h, e, info }` raw `THREE.Texture`s in the packing of section 4, for other modules' shaders. |
| `await array(ids, { size })` | *(full)* `{ a, n, h, layers: {id: index} }` as `DataArrayTexture`s, for terrain and batching. |
| `prepare(objectOrGeometry, opts)` | Adds relief data (section 5). Returns the prepared geometry or object. |
| `mesh(geometry, id, overrides, opts)` | `Mesh` with material and prepared geometry. |
| `apply(root, mapping, opts)` | Replaces host materials under `root`. `mapping`: `{ hostName: id \| [id, overrides] }` or `(material, mesh) => ...`. Unmapped names go through `find` when `opts.auto`. |
| `set(globals)` | Scene-wide `{ wear, dirt, dust, streak, imperfect, wet, snow, moss, rain, relief, groundY, dustColor, dirtColor }`. |
| `decal(id, opts)`, `decals(list)` | Section 8. |
| `trim(keep)`, `stats()`, `dispose()` | `stats()` → `{ surfaces, materials, texMB, bytes, prepared, prepMs }`. |

Unknown or uninstalled ids never throw. They resolve to the nearest installed surface by shared tags, kind and name, and `material.userData.surface` records `{ id, asked }`.

Every material carries `userData.avg` (mean linear albedo after tint), `userData.emit` for emitters, `userData.surface = { id, kind, impact }` and
`userData.kit = { set(name, value), get(name), setLight(sample), setBake(bake), dispose() }`. `set` accepts every numeric and colour override below and takes effect without recompiling, except where noted.

`impact` is the class `fx` uses for impacts and footsteps: `stone metal wood dirt sand grass snow ice cloth flesh glass`.

## 3. Overrides

| name | default | meaning |
| --- | --- | --- |
| `tint` | `[1,1,1]` | Multiplies albedo. On surfaces with mixed metal and paint it colours the paint. |
| `recolor` | – | Target mean albedo. Keeps the texture's light and dark detail. Best on ids tagged `tintable`. |
| `scale` | 1 | Multiplies physical size: 2 makes features twice as large. Number or `[u, v]`. |
| `sizeM` | from info | Absolute metres per repeat, instead of `scale`. |
| `rotate`, `offset` | 0, `[0,0]` | Texture rotation in radians and offset in metres. |
| `uv` | `'m'` | `'m'`: UVs in metres. `'tile'`: one UV unit is one repeat. `'auto'`: `'m'` unless all UVs lie in 0..1 on a surface much larger than a tile, then triplanar. |
| `triplanar` | false | `true`/`'world'` or `'object'`. Ignores UVs. Recompiles. |
| `rough` | from info | Target mean roughness; the texture's variation is kept around it. |
| `metal` | from info | Replaces metalness. |
| `normal` | 1 | Normal map strength. |
| `ao` | 1 | Strength of the texture's occlusion. |
| `depth` | from info | Relief depth in metres. `relief` (default 1) scales it; `relief: 0` is plain normal mapping. |
| `silhouette` | auto | Allow outlines to be cut. Needs prepared geometry. |
| `depthOffset` | auto | Write parallax depth (high and ultra, near the camera). |
| `shadow` | 0.85 | Self-shadowing strength inside the relief. |
| `wear` | per kind, ~0.25 | Edge wear exposing the substrate. |
| `under` | per kind | Substrate exposed by wear: `{ color, rough, metal }`. |
| `dirt` | per kind, ~0.25 | Dirt in cavities, inner corners and rising from the ground. |
| `streak` | ~0.5 × dirt | Streaks running down from ledges and top edges. |
| `dust` | ~0.15 | Dust settled on upward faces. `dustColor`, `dirtColor` override colours. |
| `imperfect` | per kind, ~0.4 | Smudges, fingerprints and scratches in roughness. |
| `age` | – | Shorthand that sets `wear`, `dirt`, `streak`, `dust` and `imperfect` together. `age: 0` is factory clean. |
| `wet` | 0 | Wetness. Porous surfaces darken; above ~0.4 water gathers in hollows, then puddles. |
| `puddles` | 1 | Share of standing water on wet floors. |
| `rain` | `env.rain` | Ripples in puddles. |
| `snow` | 0 | Snow cover on upward faces. |
| `moss` | 0 | Moss in crevices, on upward faces and near the ground. |
| `weather` | 1 | How much `engine.env.wet`, `snow`, `rain`, `dust` affect this material. 0 for sheltered interiors. Indoors (`env.indoor`) the default is 0. |
| `maskB` | auto | What `mask.b` drives: `'wet' 'moss' 'snow' 'layer' 'dust'`. Auto: `layer` if `layer.by` is `'mask'`, else `moss` if `moss > 0`, else `wet`. |
| `emissive` | – | Colour or number. Multiplies the emission map, or makes the whole surface glow by its albedo. `emissiveIntensity` scales it. |
| `macro` | per kind | Strength of broad colour and roughness variation. |
| `tiling` | from info | `'hex'` (rotated stochastic), `'shift'` (offset only, keeps direction), `'none'`. Recompiles. |
| `layer` | – | Second surface blended by height: `'moss'` or `{ id, amount, by: 'noise'|'mask'|'up'|'cavity'|'slope', sharp, ...overrides }`. Recompiles. |
| `groundY` | `env.groundY` ?? 0 | Floor height for rising dirt when geometry carries none. |
| `side` | `'front'` | `'front' 'back' 'double'`. |
| `vertexColors` | auto | Multiply albedo by `color`. |
| `anchor` | `'world'` | `'object'` fixes ageing patterns to moving objects. |
| `bake` | – | render's baked light descriptor, forwarded untouched. |
| `unique` | false | Do not share this material. |

## 4. Textures and files

Installed layout under `<assets>/surface/`:

```
manifest.bin              kit pack, meta { kind:'surfaces', v:1, items:{ id: info }, shared:[names], alias:{asked:id} }
<id>/<id>_a.webp          albedo
<id>/<id>_n.webp          normal + roughness
<id>/<id>_h.webp          height + occlusion + aux
<id>/<id>_e.webp          emission, only on emissive surfaces
shared/detail.webp        shared ageing detail
shared/noise.webp         shared macro noise
```
The library in `/tmp/kit/lib/surface/` has the same layout plus `<id>_<x>_2k.webp` and `<id>/info.json`.

| file | R | G | B | A | space |
| --- | --- | --- | --- | --- | --- |
| `_a` | albedo | albedo | albedo | coverage, cut-out surfaces only | sRGB |
| `_n` | normal X | normal Y | roughness | – | linear |
| `_h` | height | ambient occlusion | aux | – | linear |
| `_e` | emission | emission | emission | – | sRGB |

- Normals are OpenGL / glTF tangent space: +X right in the image, +Y **up** the image. Decode `xy = rg*2-1; z = sqrt(max(1-dot(xy,xy), 0.02))`. With glTF UVs (v down) the +Y axis of the normal points along **−v**.
- Height 1 lies on the polygon surface; 0 lies `depthM` below it. Flat finishes (`depthM` 0) still carry a height for blending.
- `aux` is named by `info.aux`: `'metal'` = metalness, `'cavity'` = fine crevice mask (0 open, 1 deep). When `aux` is `'cavity'`, metalness is the constant `info.metal`.
- `_a` and `_n` match `nature`'s ground layout, and so do R and G of `_h`.
- Textures use `flipY = false` and repeat wrapping. `_h` may be half the size of `_a`.
- `shared/detail`: R smudges and fingerprints, G scratches, B chipping noise (uniform 0..1). `shared/noise`: R, G, B three scales of tileable noise (uniform 0..1).

Standard size 1024, hero 2048. Runtime caps follow `engine.q.tex`.

### `info` fields
`id group kind impact sizeM` (metres per repeat; all tiles are square) `avg` (mean linear albedo) `rough metal` (means) `depthM tags tile aux`
`hq` (heights at the 10th, 35th, 65th, 95th percentile) `hMean` `res` `maps` (`'anh'` or `'anhe'`)
optional `sub` ([r,g,b,rough,metal] substrate), `cut` (alpha tested), `emit` (mean emission), `strips` (trim sheets).

Kinds: `brick stone concrete plaster marble tile wood fabric leather asphalt ground sand grass snow ice rock bark metal painted rust panel rubber plastic ceramic paper organic`.

### Trim sheets *(full)*
`trim_*` ids tile along u. `info.strips = { name: [v0, v1, heightM] }` in 0..1 of the sheet. Map a strip with `uv: 'trim'`: u in metres, v in 0..1 across the sheet. `surface.trimUv(id, strip)` returns `[v0, v1]`.

## 5. Geometry

**UVs** are in metres, glTF orientation. Seen from the front, +u runs right and +v runs **down**, so on a wall `v = -y` puts the bottom of each tile at y = 0. The material divides by `sizeM`. Mirrored UVs are handled. `tan` is optional.

**`mask`** (u8x4 normalized; three attribute `mask`). Neutral value `(0, 0, 0, 1)`, which is also what a missing attribute reads as.

| ch | meaning | 0 | 1 |
| --- | --- | --- | --- |
| r | edge wear | untouched | fully exposed convex edge |
| g | cavity / dirt | clean | deep crevice or inner corner |
| b | wetness, moss or layer (`maskB`) | none | full |
| a | occlusion | fully occluded | open |

r and g say *where* wear and dirt can happen; the `wear` and `dirt` amounts say how much. Author r = 1 on exposed edges falling to 0 over 2–5 cm, and g = 1 in creases falling off over 10–30 cm. The shader breaks both up with noise, so smooth gradients are what it wants. When geometry has no mask, `prepare` derives the same information from its shape. When both exist they combine.

**`col`** multiplies albedo (linear).

**Relief data.** `prepare(target, { depth, floor, cut, open })` analyses any triangle mesh for convex and concave edges, bevels and curvature and returns a copy with up to three extra attributes `relief0`, `relief1`, `relief2` (float32 × 4). Vertices may be split; all other attributes, groups and the index ranges are preserved. Treat the contents as private to `surface`.
- `cut: false` skips silhouette data. `open: true` also cuts open borders. `floor`: height of the floor in object space, or a function.
- Offline: `surface.prepare(mesh_or_arrays, depth=0.02)` in Python, or `node tools/surface/prepare.mjs in.bin out.bin`. Save with `kitgeo.save(m, path, exact=('relief0','relief1','relief2'))`.
- Without relief data, parallax still works on the surface interior and curvature is estimated from the shading normal; hard edges are not cut.
- `object.userData.relief = false` opts a mesh out.

## 6. Families

- `surface`: `engine.material('surface', { id, ...overrides })`. Without `id` it takes your own maps `{ map, normalMap, ormMap, heightMap, depth, kind, sizeM, uv:'tile' }` in standard glTF packing and adds relief and ageing.
- `glass`: `{ tint, opacity, rough, dirt, frost, rain, thickness, interior }`. `interior: { room, size:[w,h,d], lit, seed, blinds, light }` draws an interior-mapped room behind the pane *(full)*.
- `emissive`: `{ color, intensity, map, kind: 'panel'|'screen'|'strip'|'neon', flicker, scan }`. Reach it through the `emit_*` ids or `surface.emissive(params)`; `engine.material('emissive')` stays render's when render provides one.

Ids usable anywhere a surface id is: `glass_clear glass_dirty glass_frosted glass_tinted window_home window_office window_shop window_dark emit_panel emit_strip emit_screen emit_neon`.

## 7. Weather
Each frame `surface` reads `engine.env.wet`, `env.snow`, `env.rain`, `env.dust`, `env.groundY` and `env.indoor`. The effective amount is `max(material, env × weather)`. Whoever drives weather (`nature`, `fx`, the game) only writes `engine.env`.

## 8. Decals *(full)*
`surface.decal(id, { pos, normal, up, size, rotate, opacity, tint, target, depth }) -> Mesh`. With `target` the decal is projected onto that mesh; otherwise it is a quad. `surface.decals([...])` merges many into one draw. `list('decal')` lists them. Groups: `crack leak stain scorch poster sign marking vent bullet moss road grime`.

## 9. Python

```python
import surface
surface.ids(tag=None, ready=None)      # list of ids
surface.has(id); surface.info(id)      # catalogue entry, no files touched
surface.find('old brick wall')         # nearest id; ready=True limits to built ids
surface.avg(id, tint=None, recolor=None)   # mean linear albedo [r,g,b]
s = surface.get(id, res=1024)          # entry + files {'a','n','h'[,'e']}; res=2048 for hero. s['avg'] or s.avg
m = surface.maps(id, res=512)          # float32 arrays, row 0 = v 0: albedo (linear), normal (xyz), rough, metal, ao, height, cavity, [alpha], [emissive]
r = surface.resolve(id, res=512, params=None)   # entry + paths to standard images: albedo, normal, orm (glTF), height, [emissive]
surface.ship(ids, dest, res=1024, hero=(), budget_mb=None)   # writes a game's assets/kit/surface
surface.prepare(mesh, depth=0.02, **opts)       # kitgeo.Mesh or dict of arrays -> with relief attributes
```
For an id that is not built yet, `get`, `maps` and `resolve` return the nearest built surface with `standIn` and `asked` set; `info` returns provisional values with `ready: False`.

Regenerate: `python -m surface.make <ids|globs|groups> [--publish]`. Recipes live in `py/surface/recipes.py`.

## 10. Tiers

| | min | low | medium | high | ultra |
| --- | --- | --- | --- | --- | --- |
| textures | 256, albedo only | 512 | 1024 | 1024 / 2048 hero | 2048 |
| parallax steps | – | 4–10 | 6–16 | 8–32 | 12–48 |
| reach | – | 8 m | 14 m | 24 m | 36 m |
| self-shadow | – | – | sun | sun + 1 | sun + 2 |
| silhouettes | – | near, deep relief | yes | yes | yes |
| depth offset | – | – | – | near | yes |
| anti-tiling | macro | macro | stochastic | stochastic | stochastic |

## 11. Seams
- **render**: families are built with `engine.impl.lit` when present and fall back to a patched `MeshStandardMaterial`. `s.sunVis` carries parallax self-shadow. Up to 4 samplers, 6 with a layer or emission.
- **light**: `params.bake` is forwarded; `userData.avg` is set; `surface.resolve` has the shape you asked for, with file paths.
- **build**: `find` and automatic stand-ins cover missing ids. `wear_path` decals will be in the decal set.
- **nature**: same `_a`/`_n` layout; `textures(id)` now and `array(ids)` later.
