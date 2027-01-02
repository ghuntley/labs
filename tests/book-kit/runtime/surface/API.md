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

`install(engine, { base: 'surface/', hero, weather: true, auto: true, prepTris, lighting })`
- `base`: folder under the asset base, or an absolute URL such as `'/lib/surface/'`.
- `hero`: `true` or a list of ids to load at 2K when the 2K files exist (library only; games ship one size).
- `auto`: prepare geometry that uses surface materials as it appears in the scene, within a per-tier budget (30k triangles on low, 80k medium, 200k high, 300k ultra; `prepTris` overrides it). Meshes beyond the budget keep plain parallax.
- `weather: false` ignores `engine.env`. `lighting: 'host'` forces the plain three.js lighting path.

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
| `await array(ids, { size })` | `{ a, n, h, layers: {id: index}, info, dispose() }` as `DataArrayTexture`s in the same packing, for terrain and batching. `size` defaults to the tier's texture size, at most 1024. |
| `prepare(objectOrGeometry, opts)` | Adds relief data (section 5). Returns the prepared geometry or object. |
| `mesh(geometry, id, overrides, opts)` | `Mesh` with material, shadows and prepared geometry. `opts === false` skips preparation. |
| `apply(root, mapping, opts)` | Replaces host materials under `root`. `mapping`: `{ hostName: id \| [id, overrides] }` or `(material, mesh) => ...`. Unmapped names go through `find` when `opts.auto`. `opts`: `{ auto, overrides, uv: 'box'\|'m'\|'tile', keepColor }`. Returns `{ replaced, ready, undo() }`. |
| `set(globals)` | Scene-wide `{ wear, dirt, dust, streak, imperfect, macro, relief, emissive }` (multipliers, 1 = as authored), `{ wet, snow, moss, rain }` (amounts), `{ groundY, dustColor, dirtColor }`. `globals` reads them. |
| `await settle()` | Waits for every pending texture and prepares all geometry in the scene now. |
| `glass(params)`, `emissive(params)` | Section 6. |
| `decal(id, opts)`, `decals(list)` | Section 8. |
| `trim(keep)`, `stats()`, `dispose()` | `stats()` → `{ surfaces, materials, texMB, prepared, prepMs, tier }`. |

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
| `flipV` | false | For geometry whose v runs up (three.js and OpenGL convention). Normals follow automatically. |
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
| `rust` | 0.85 painted, 0.15 panel | How much exposed metal has rusted. 0 keeps it bright. |
| `dirt` | per kind, ~0.25 | Dirt in cavities, inner corners and rising from the ground. |
| `streak` | 0.2–0.6 × dirt | Streaks running down from ledges and top edges. |
| `dust` | ~0.15 | Dust settled on upward faces. `dustColor`, `dirtColor` override colours. |
| `imperfect` | per kind, ~0.4 | Smudges, fingerprints and scratches in roughness. |
| `age` | – | Shorthand that sets `wear`, `dirt`, `streak`, `dust` and `imperfect` together. `age: 0` is factory clean. |
| `wet` | 0 | Wetness. Porous surfaces darken. From ~0.3 water gathers in hollows; 0.5–0.8 is drying ground with puddles in damp halos; 1 is soaked everywhere. |
| `puddles` | 1 | Share of standing water on wet floors. |
| `porous` | per kind | How much water darkens the surface. |
| `rain` | `env.rain` | Ripples in puddles. |
| `snow` | 0 | Snow cover on upward faces. |
| `moss` | 0 | Moss in crevices, on upward faces and near the ground. |
| `weather` | 1 | How much `engine.env.wet`, `snow`, `rain`, `dust` affect this material. 0 for sheltered interiors. Indoors (`env.indoor`) the default is 0. |
| `maskB` | auto | What `mask.b` drives: `'wet' 'moss' 'snow' 'layer' 'dust'`. Auto: `layer` if `layer.by` is `'mask'`, else `moss` if `moss > 0`, else `wet`. |
| `emissive` | – | Colour or number. Multiplies the emission map, or makes the whole surface glow by its albedo. `emissiveIntensity` scales it. |
| `macro` | per kind | Strength of broad colour and roughness variation. |
| `tiling` | from info | `'hex'` (rotated stochastic), `'shift'` (offset only, keeps direction), `'bays'` (reshuffles interchangeable panels of `scifi_wall`), `'courses'` (deals the bricks or courses of relaid masonry afresh, so walls never repeat), `'none'`. Recompiles. |
| `seed` | 0 | Shifts stochastic cells, bays, courses, macro noise and puddles. |
| `layer` | – | Second surface blended by height: `'grass'` or `{ id, amount, by: 'noise'|'mask'|'up'|'cavity'|'slope', sharp, ...overrides }`. Recompiles. |
| `groundY` | `env.groundY` ?? 0 | Floor height for rising dirt when geometry carries none. |
| `side` | `'front'` | `'front' 'back' 'double'`. |
| `vertexColors` | auto | Multiply albedo by `color`. |
| `anchor` | `'world'` | `'object'` fixes ageing patterns to moving objects. |
| `bevel` | 1 | Shading bevel on sharp convex edges. |
| `chip` | per kind | Rounding of cut silhouettes at convex edges, in units of depth. |
| `flank` | per kind | Hides stretching on steep flanks of the relief (high and up). |
| `sheen`, `scatter` | per kind | Cloth sheen and soft subsurface wrap. |
| `bake` | – | render's baked light descriptor, forwarded untouched. |
| `cutaway` | true | Whether render's occluder fade (`engine.setCutaway`) may open this surface. |
| `unique` | false | Do not share this material. `material.clone()` also gives an independent copy. |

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

Standard size 1024, hero 2048. Runtime caps follow the tier table in section 10.

### `info` fields
`id group kind impact sizeM` (metres per repeat; all tiles are square) `avg` (mean linear albedo) `rough metal` (means) `depthM tags tile aux`
`hq` (heights at the 10th, 35th, 65th, 95th percentile) `hMean` `res` `maps` (`'anh'` or `'anhe'`)
optional `sub` ([r,g,b,rough,metal] substrate), `cut` (alpha tested), `emit` (mean emission), `bays` (interchangeable panels), `courses` (grid of relaid masonry: bands per tile, blocks per band, stagger, tone variation), `strips` (trim sheets).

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
- Offline: `surface.prepare(mesh_or_arrays, depth=None)` in Python (depth defaults to that of the mesh's materials), or `node tools/surface/prepare.mjs in.bin out.bin`. Save with `kitgeo.save(m, path, exact=('relief0','relief1','relief2'))`.
- Without relief data, parallax still works on the surface interior and curvature is estimated from the shading normal; hard edges are not cut.
- `object.userData.relief = false` opts a mesh out. `object.userData.depthOffset = true` asks for written parallax depth on that mesh.
- `boxUv(geometry)` in `surface/geometry.js` makes metric UVs for boxy host geometry.

## 6. Families

- `surface`: `engine.material('surface', { id, ...overrides })`. Without `id` it takes your own maps `{ map, normalMap, ormMap, heightMap, depth, kind, sizeM, uv:'tile' }` in standard glTF packing and adds relief and ageing.
- `glass`: `{ tint, opacity, rough, dirt, frost, rain, thickness, interior }`. `interior: { room, size:[w,h,d], lit, seed, blinds, light }` draws an interior-mapped room behind the pane *(full)*. Until then glass is a plain translucent pane and windows are dark reflective ones.
- `emissive`: `{ color, intensity, map, vertexColors, side, kind: 'panel'|'screen'|'strip'|'neon' }`. `map` may be a `CanvasTexture`. `flicker` and `scan` are *(full)*; drive `set({ emissive })` or `kit.set('intensity', v)` meanwhile. Reach it through the `emit_*` ids or `surface.emissive(params)`; `engine.material('emissive')` stays render's when render provides one.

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
surface.prepare(mesh, depth=None, **opts)       # kitgeo.Mesh or dict of arrays -> with relief attributes
```
For an id that is not built yet, `get`, `maps` and `resolve` return the nearest built surface with `standIn` and `asked` set; `info` returns provisional values with `ready: False`.

Regenerate: `python -m surface.make <ids|globs|groups> [--publish]`. Recipes live in `py/surface/recipes.py`.

## 10. Tiers

| | min | low | medium | high | ultra |
| --- | --- | --- | --- | --- | --- |
| textures | 256, albedo only | 512 | 1024, data 512 | 1024 / 2048 hero | 1024 / 2048 hero |
| parallax steps | – | 4–10 | 6–16 | 8–32 | 12–48 |
| reach | – | 8 m | 14 m | 24 m | 36 m |
| self-shadow | – | – | sun | sun + 1 | sun + 2 |
| silhouettes | – | 4 m, relief ≥ 18 mm | 8 m, ≥ 12 mm | 16 m, ≥ 8 mm | 24 m, ≥ 6 mm |
| depth offset | – | – | – | 8 m, with silhouettes | 16 m |
| anti-tiling | – | macro, courses, bays | + stochastic | + stochastic | + stochastic |
| rain ripples, streaks, bevels | – | – | yes | yes | yes |

## 11. Seams
- **render**: families are built with `engine.impl.lit` when present and fall back to a patched `MeshStandardMaterial`. Parallax self-shadow is applied in the `direct` hook. `cutaway` defaults to true. Five samplers, one more with emission, three more with a layer.
- **light**: `params.bake` is forwarded; `userData.avg` is set; `surface.resolve` has the shape you asked for, with file paths.
- **build**: `find` and automatic stand-ins cover missing ids. `wear_path` decals will be in the decal set.
- **nature**: same `_a`/`_n` layout; use `textures(id)` or `array(ids)`.
- **webgpu**: until `surface/gpu/` lands, `install` draws through `impl.surfaceBackend(ctx)` when the engine offers it.

## 12. Surface ids

192 ids, 128 built (marked ●). Others resolve to the nearest built id until they land. Sizes of unbuilt ids may shift slightly.


### brick

| id | | size m | depth mm | tags |
| --- | --- | --- | --- | --- |
| `brick_red` | ● | 1.35 | 14 | wall masonry red victorian georgian city period modern |
| `brick_old` | ● | 2 | 25 | wall masonry red old worn medieval period |
| `brick_dark` |  | 1.9 | 20 | wall masonry dark brown industrial soot city |
| `brick_yellow` |  | 2.4 | 18 | wall masonry yellow london victorian period |
| `brick_painted` |  | 1.8 | 18 | wall masonry painted white tintable modern |
| `brick_floor` |  | 2 | 15 | wall masonry floor herringbone paving |

### stone

| id | | size m | depth mm | tags |
| --- | --- | --- | --- | --- |
| `stone_grey` | ● | 2.5 | 35 | masonry wall grey castle medieval gothic dungeon ashlar |
| `stone_rubble` | ● | 2 | 60 | masonry wall rubble rustic village medieval |
| `stone_blocks` | ● | 2 | 50 | masonry wall rough dungeon medieval |
| `stone_ashlar` | ● | 2.5 | 20 | masonry wall ashlar classical baroque pale |
| `stone_sandstone` |  | 3 | 15 | masonry wall sandstone temple ancient desert |
| `stone_red` | ● | 2.5 | 20 | masonry wall red sandstone medieval castle |
| `stone_temple` |  | 3 | 40 | masonry wall temple ancient monumental |
| `stone_mossy` |  | 2 | 50 | masonry wall moss ruin jungle |
| `stone_japanese` |  | 2.5 | 60 | masonry wall japanese castle |
| `stone_smooth` | ● | 2 | 0 | masonry wall limestone trim column classical tintable |
| `stone_carved` |  | 2 | 40 | masonry wall carved relief temple ancient ornate |
| `flagstone` | ● | 2.2 | 25 | masonry floor flagstone medieval dungeon monastery |
| `flagstone_slate` | ● | 2.5 | 12 | masonry floor slate dark |

### concrete

| id | | size m | depth mm | tags |
| --- | --- | --- | --- | --- |
| `concrete_wall` | ● | 2.7 | 5 | wall plain modern brutalist tintable |
| `concrete_worn` | ● | 2.5 | 6 | wall worn stained industrial brutalist |
| `concrete_board` | ● | 3 | 15 | wall board brutalist formed |
| `concrete_block` | ● | 2.4 | 15 | wall block cinder industrial |
| `concrete_damaged` |  | 1.5 | 20 | wall cracked damaged ruin |
| `concrete_floor` | ● | 3 | 3 | floor worn industrial garage |
| `concrete_polished` | ● | 3 | 0 | floor polished smooth modern |
| `concrete_hangar` | ● | 3 | 3 | floor hangar sealed industrial |

### plaster

| id | | size m | depth mm | tags |
| --- | --- | --- | --- | --- |
| `plaster_white` | ● | 2 | 0 | wall white painted interior tintable modern domestic |
| `plaster_rough` | ● | 2 | 8 | wall rough stucco exterior tintable |
| `plaster_old` |  | 2 | 10 | wall old stained worn |
| `plaster_peeling` | ● | 2 | 8 | wall peeling decay abandoned |
| `plaster_damaged` |  | 2 | 20 | wall damaged broken ruin |
| `plaster_clay` | ● | 2 | 12 | wall clay adobe mud desert ancient |
| `wallpaper_damask` | ● | 1 | 2 | paper wall wallpaper damask victorian ornate tintable |
| `wallpaper_retro` | ● | 1 | 0 | paper wall wallpaper retro 1950s floral midcentury domestic |
| `wallpaper_plain` | ● | 1 | 0 | paper wall wallpaper plain modern domestic tintable |
| `ceiling_office` | ● | 2.4 | 12 | wall ceiling office tiles modern |

### marble

| id | | size m | depth mm | tags |
| --- | --- | --- | --- | --- |
| `marble_white` | ● | 2 | 0 | polished classical palace white carrara imperial wall floor |
| `marble_black` | ● | 2 | 0 | polished classical palace black dark wall floor |
| `marble_green` | ● | 2 | 0 | polished classical palace green imperial serpentine |
| `marble_red` |  | 2 | 0 | polished classical palace red imperial porphyry |
| `marble_floor` | ● | 2 | 3 | polished classical palace floor tiles slabs |
| `marble_inlay` |  | 2 | 2 | polished classical palace floor inlay ornate checker |
| `granite_grey` | ● | 2.5 | 4 | polished classical palace floor granite grey modern |
| `terrazzo` | ● | 1.5 | 0 | polished classical palace floor terrazzo midcentury modern |

### tile

| id | | size m | depth mm | tags |
| --- | --- | --- | --- | --- |
| `tile_white` | ● | 1.2 | 5 | wall floor white ceramic bathroom lab tintable |
| `tile_subway` | ● | 1.2 | 5 | wall subway metro bathroom kitchen white ceramic tintable |
| `tile_checker` | ● | 2 | 4 | floor checker kitchen midcentury |
| `tile_dirty` |  | 2 | 6 | floor dirty worn |
| `tile_terracotta` |  | 2 | 10 | floor terracotta clay |
| `tile_mosaic` |  | 1.2 | 5 | floor mosaic ornate classical |
| `tile_glazed` |  | 1.2 | 6 | wall glazed ornate palace |
| `linoleum` | ● | 2 | 0 | plastic floor linoleum vinyl midcentury office |
| `floor_epoxy` | ● | 3 | 0 | plastic floor epoxy resin lab garage sealed tintable |
| `floor_nonslip` | ● | 2 | 3 | rubber floor nonslip deck grip flight carrier ship tintable |

### wood

| id | | size m | depth mm | tags |
| --- | --- | --- | --- | --- |
| `wood_oak` | ● | 1.2 | 0 | oak furniture trim plain |
| `wood_walnut` | ● | 1.2 | 0 | walnut dark furniture trim |
| `wood_mahogany` | ● | 1.2 | 0 | mahogany red dark furniture japanese |
| `wood_laminate` | ● | 2 | 2 | floor laminate modern office domestic |
| `wood_pine` |  | 1.2 | 0 | pine light plain |
| `wood_rough` | ● | 1 | 12 | rough beam timber medieval |
| `planks_floor` | ● | 2 | 6 | floor planks boards domestic |
| `planks_old` | ● | 2.5 | 12 | floor planks old worn tavern |
| `planks_weathered` | ● | 2 | 18 | wall planks weathered fence barn exterior |
| `planks_painted` |  | 2 | 15 | wall painted siding tintable |
| `wood_siding` | ● | 2.4 | 20 | wall siding clapboard suburb tintable |
| `siding_vinyl` | ● | 2.4 | 15 | plastic wall siding vinyl suburb tintable |
| `wood_logs` |  | 2 | 80 | wall logs cabin |
| `parquet_oak` | ● | 2.5 | 3 | floor parquet herringbone oak victorian |
| `parquet_palace` |  | 2.5 | 3 | floor parquet ornate palace baroque |
| `wood_panels` | ● | 2 | 25 | wall panels wainscot library victorian |
| `wood_wainscot` | ● | 1.8 | 8 | wall wainscot beadboard painted tongue groove domestic tintable |
| `bamboo` | ● | 1.5 | 20 | wall bamboo jungle japanese |

### fabric

| id | | size m | depth mm | tags |
| --- | --- | --- | --- | --- |
| `carpet_plain` | ● | 1.2 | 4 | soft floor carpet plain tintable domestic |
| `carpet_office` | ● | 1.2 | 3 | soft floor carpet office |
| `carpet_ornate` | ● | 1.6 | 4 | soft floor carpet rug persian ornate palace |
| `tatami` | ● | 1.8 | 5 | soft floor tatami straw mat japanese |
| `fabric_linen` | ● | 0.5 | 0 | soft linen canvas cloth tintable |
| `fabric_wool` | ● | 0.4 | 0 | soft wool tweed herringbone cloth medieval tintable |
| `fabric_upholstery` | ● | 0.5 | 0 | soft upholstery weave sofa furniture cloth tintable |
| `fabric_velvet` | ● | 0.4 | 0 | soft velvet curtain cloth tintable palace |
| `fabric_hessian` | ● | 0.5 | 3 | soft hessian burlap sack cloth |
| `fabric_brocade` | ● | 0.5 | 2 | soft brocade jacquard ornate palace cloth |
| `fabric_quilted` | ● | 0.6 | 10 | soft quilted padded cloth scifi tintable |
| `fabric_patchwork` | ● | 1.2 | 12 | soft quilt patchwork blanket domestic cloth |
| `fur` | ● | 0.5 | 10 | soft fur pelt hide wool animal tintable |
| `leather_brown` | ● | 0.5 | 0 | leather soft brown furniture |
| `leather_plain` | ● | 0.5 | 0 | leather soft plain furniture tintable |
| `leather_tufted` |  | 0.8 | 20 | leather soft tufted chesterfield |

### paving

| id | | size m | depth mm | tags |
| --- | --- | --- | --- | --- |
| `cobble_grey` | ● | 1.6 | 15 | stone floor street exterior cobble cobblestone setts grey european period |
| `cobble_old` | ● | 2 | 45 | stone floor street exterior cobble cobblestone old worn medieval |
| `cobble_mossy` |  | 2 | 40 | stone floor street exterior cobble moss grass |
| `paving_slabs` | ● | 3 | 12 | stone floor street exterior slabs pavement sidewalk city |
| `paving_concrete` | ● | 2 | 10 | stone floor street exterior concrete pavement sidewalk modern |
| `asphalt` | ● | 3 | 8 | asphalt floor street exterior road tarmac modern |
| `asphalt_new` |  | 2.5 | 4 | asphalt floor street exterior road new dark |
| `asphalt_cracked` |  | 3 | 20 | asphalt floor street exterior road cracked damaged |

### ground

| id | | size m | depth mm | tags |
| --- | --- | --- | --- | --- |
| `soil` | ● | 3 | 30 | floor terrain exterior nature soil dirt earth temperate |
| `soil_dry` | ● | 3 | 30 | floor terrain exterior nature dirt dry dusty savanna desert |
| `soil_red` |  | 3 | 30 | floor terrain exterior nature dirt red laterite jungle |
| `dirt_path` |  | 2.5 | 30 | floor terrain exterior nature dirt path trail |
| `mud` | ● | 2 | 30 | floor terrain exterior nature mud wet swamp |
| `mud_cracked` | ● | 2.5 | 20 | floor terrain exterior nature mud cracked dry desert |
| `ground_burnt` | ● | 1.6 | 30 | floor terrain exterior nature burnt ash scorched battlefield wasteland |
| `gravel` | ● | 2 | 25 | floor terrain exterior nature gravel path |
| `scree` | ● | 3 | 60 | floor terrain exterior nature scree rocky rubble alpine |
| `sand` | ● | 2.5 | 15 | sand floor terrain exterior nature beach desert coast |
| `sand_dune` |  | 3 | 30 | sand floor terrain exterior nature dune ripples desert |
| `sand_wet` |  | 2.5 | 12 | sand floor terrain exterior nature wet beach shore coast |
| `grass` | ● | 2.5 | 25 | grass floor terrain exterior nature lawn meadow temperate |
| `grass_dry` | ● | 2.5 | 25 | grass floor terrain exterior nature dry savanna |
| `straw` | ● | 1.5 | 20 | grass floor terrain exterior nature straw hay stubble farm barn medieval |
| `forest_floor` | ● | 2.5 | 35 | floor terrain exterior nature forest needles boreal temperate |
| `forest_leaves` | ● | 2 | 35 | floor terrain exterior nature forest leaves autumn litter |
| `moss` |  | 1.5 | 20 | grass floor terrain exterior nature moss forest swamp |
| `snow` | ● | 3 | 30 | snow floor terrain exterior nature fresh winter tundra arctic |
| `snow_trodden` | ● | 2.5 | 40 | snow floor terrain exterior nature trodden dirty path winter |
| `ice` | ● | 3 | 0 | floor terrain exterior nature ice frozen lake glacier arctic |
| `ice_rough` |  | 3 | 30 | ice floor terrain exterior nature glacier rough arctic |

### rock

| id | | size m | depth mm | tags |
| --- | --- | --- | --- | --- |
| `rock_grey` | ● | 3 | 100 | nature cliff terrain grey granite temperate alpine |
| `rock_dark` | ● | 3 | 100 | nature cliff terrain dark basalt cave mine |
| `rock_layered` | ● | 3 | 100 | nature cliff terrain layered strata canyon desert |
| `rock_sandstone` | ● | 3 | 80 | nature cliff terrain sandstone desert canyon |
| `rock_mossy` | ● | 3 | 100 | nature cliff terrain moss jungle temperate |
| `rock_coastal` |  | 3 | 80 | nature cliff terrain coast shore |

### bark

| id | | size m | depth mm | tags |
| --- | --- | --- | --- | --- |
| `bark_pine` | ● | 1.6 | 35 | nature tree pine conifer boreal |
| `bark_oak` | ● | 1.5 | 35 | nature tree oak rough temperate |
| `bark_palm` |  | 1.3 | 30 | nature tree palm tropical jungle |
| `bark_mossy` |  | 1.5 | 30 | nature tree moss jungle |
| `bark_birch` | ● | 1.2 | 8 | nature tree birch white aspen temperate |

### alien

| id | | size m | depth mm | tags |
| --- | --- | --- | --- | --- |
| `regolith_mars` | ● | 3 | 30 | sand scifi terrain floor regolith mars red dust |
| `regolith_moon` |  | 4 | 60 | ground scifi terrain floor regolith moon lunar grey dust |
| `rock_alien` |  | 2 | 100 | rock scifi terrain strange |
| `rock_obsidian` |  | 2.5 | 60 | rock scifi terrain obsidian volcanic black glass |
| `rock_crystal` |  | 2 | 80 | rock scifi terrain crystal mineral |
| `lava_crust` | ● | 3 | 60 | rock scifi terrain floor lava volcanic emissive |
| `organic_membrane` | ● | 2 | 40 | organic scifi terrain flesh membrane hive |
| `chitin_plates` |  | 1.5 | 30 | organic scifi terrain chitin shell hive |

### metal

| id | | size m | depth mm | tags |
| --- | --- | --- | --- | --- |
| `metal_steel` | ● | 1 | 0 | steel bare scuffed iron |
| `metal_brushed` | ● | 1 | 0 | steel brushed stainless aluminium |
| `metal_iron` | ● | 1 | 0 | iron cast wrought dark black forged |
| `metal_chrome` | ● | 1 | 0 | chrome polished mirror silver |
| `metal_brass` | ● | 0.8 | 0 | brass gold ornate |
| `metal_gold` | ● | 0.8 | 0 | gold gilt palace ornate |
| `metal_copper` |  | 0.8 | 0 | copper |
| `metal_bronze` | ● | 0.8 | 0 | bronze aged statue |
| `metal_patina` |  | 1 | 0 | copper patina verdigris roof |
| `metal_foil` |  | 0.8 | 10 | foil insulation spacecraft gold |
| `metal_rust` |  | 1.5 | 6 | rust corroded |
| `metal_rusted` | ● | 1.5 | 6 | rust rusted corroded scrap wasteland |
| `metal_painted` | ● | 1.5 | 0 | painted paint industrial tintable green |
| `metal_painted_worn` |  | 1.2 | 4 | painted chipped worn industrial |
| `metal_diamond` | ● | 1 | 5 | floor diamond tread plate industrial |
| `metal_plates` | ● | 2 | 12 | plates riveted industrial floor wall |
| `metal_corrugated` | ● | 2 | 25 | corrugated sheet roof wall industrial |
| `metal_corrugated_rust` |  | 2 | 25 | rust corrugated roof shack |
| `metal_container` | ● | 2.4 | 40 | painted wall container shipping tintable |
| `metal_shutter` | ● | 2 | 20 | painted wall shutter roller rollup garage shop tintable |
| `metal_ship` | ● | 3 | 12 | painted wall ship hull welded seams marine naval tintable |
| `metal_hazard` |  | 1 | 0 | painted hazard stripes warning industrial |
| `grate_steel` | ● | 1 | 0 | floor grate grating walkway catwalk cutout industrial |
| `grate_rust` |  | 1 | 0 | floor grate grating walkway rust cutout |

### scifi

| id | | size m | depth mm | tags |
| --- | --- | --- | --- | --- |
| `hull_panel` | ● | 4 | 40 | panel wall hull exterior spacecraft panels grey |
| `hull_panel_dark` |  | 4 | 40 | panel wall hull exterior spacecraft dark military |
| `hull_greeble` |  | 4 | 120 | panel hull greeble machinery dense exterior |
| `scifi_wall` | ● | 2.4 | 35 | panel wall interior panels corridor spacecraft |
| `scifi_wall_clean` | ● | 2.4 | 15 | panel wall interior clean white utopia lab |
| `scifi_wall_worn` |  | 2.4 | 35 | panel wall interior worn industrial grimy |
| `scifi_floor` |  | 2.4 | 15 | panel floor deck plates spacecraft |
| `scifi_floor_clean` |  | 2.4 | 4 | panel floor clean glossy utopia |
| `scifi_ceiling` |  | 2.4 | 40 | panel ceiling panels lights emissive |
| `scifi_padded` |  | 1.2 | 20 | fabric wall padded quilted cabin |
| `scifi_tech` | ● | 1.6 | 50 | panel wall machinery pipes cables tech |
| `computer_retro` | ● | 1.6 | 25 | panel wall computer mainframe console retro 1960s midcentury lamps emissive |

### trim

| id | | size m | depth mm | tags |
| --- | --- | --- | --- | --- |
| `trim_scifi` |  | 2 | 20 | panel sheet scifi hard surface panels |
| `trim_classical` |  | 2 | 40 | stone sheet classical moulding ornate |
| `trim_wood` |  | 1 | 15 | wood sheet moulding interior domestic |
| `trim_ornate` |  | 1 | 20 | metal sheet ornate gilt palace baroque |

### misc

| id | | size m | depth mm | tags |
| --- | --- | --- | --- | --- |
| `rubber` |  | 0.5 | 0 | rubber black matte |
| `plastic` | ● | 0.6 | 0 | plastic smooth tintable |
| `plastic_worn` | ● | 0.6 | 0 | plastic scratched worn tintable |
| `ceramic` | ● | 0.5 | 0 | ceramic porcelain glazed tintable |
| `paper` |  | 0.4 | 0 | paper |
| `shoji` | ● | 1.8 | 20 | paper wall shoji screen rice japanese |
| `floor_mirror` | ● | 2 | 0 | ceramic floor mirror gloss black reflective metaverse club |
| `car_paint` | ● | 1 | 0 | painted car paint vehicle automotive clearcoat gloss tintable |
| `cardboard` |  | 0.6 | 0 | paper cardboard box |

### roof

| id | | size m | depth mm | tags |
| --- | --- | --- | --- | --- |
| `roof_clay` | ● | 2.5 | 60 | tile exterior clay terracotta tiles mediterranean |
| `roof_slate` | ● | 3 | 25 | stone exterior slate tiles victorian |
| `roof_shingle` | ● | 2.5 | 15 | tile exterior shingles asphalt suburb |
| `roof_thatch` |  | 2.5 | 60 | grass exterior thatch straw medieval village |
| `roof_bitumen` |  | 3 | 8 | asphalt exterior bitumen tar flat |
