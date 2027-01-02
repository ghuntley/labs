# build: architecture, props and set dressing

`build` has two halves.

- **Offline (Python, `py/build`)**: generate rooms and halls around your layout, place or automatically furnish props, model and bake your own props, and bake lighting.
- **Runtime (`runtime/build`)**: load those scenes, place or instance props, and dress a room in the browser.

Units are metres and radians, +y up. A prop's front faces +z and `yaw` is three.js `rotation.y`.

## Quick start

```sh
cd tests/book-kit
sh tools/build/setup.sh
export PATH=/tmp/kit/venv/bin:$PATH PYTHONPATH=$PWD/py

node tools/build/fetch.mjs --list lamp                       # browse the library
node tools/build/fetch.mjs --theme domestic                  # unpack into /tmp/kit/lib/build
node tools/build/fetch.mjs --ids 'desk_writing,#seat,lamp_*' \
  --to ../../games/<slug>/assets/kit/build --budget-mb 4     # ship a selection to a game
```

Build a lit room offline:

```python
from build import Scene, arch, dress

s = Scene('study', seed=7, style='victorian')
room = arch.room(s, [-3, -2.5, 3, 2.5], 3.2, 'victorian', openings=[
    dict(kind='window', at=(0, -2.5), sheer='side', tie=1.1),
    dict(kind='door', at=(3, 1.2))])
arch.backdrop(s, room.side('n'), 'art:view_street')
desk = room.side('n').put('desk_writing', 0, gap=0.3, clutter='desk')
s.put('lamp_desk', on=desk, at=(0.8, -0.5), light=0.5)
s.mark('start', (1.5, 0, 1.2))
dress.furnish(s, room, 'study', keep_clear=[[0.5, 0.5, 2.5, 2.0]])
s.sun((0.3, 0.5, -0.8), 4800, 8)
s.sky('clear', intensity=4)
s.camera('main', (2.5, 1.6, 2.2), (-1, 1.1, -2), 58)
s.preview('/tmp/kit/lib/build/scenes/study', quality='draft')
```

Look at it, then ship it:

```sh
node tools/shoot.mjs ./build.js /tmp/study --query v=study --shots main --stats
node tools/build/fetch.mjs --scene /tmp/kit/lib/build/scenes/study --to ../../games/<slug>/assets/kit/build/study --budget-mb 8
```

Use it in the game:

```js
import { install } from './kit/build/index.js';
const build = await install(engine);                  // reads assets/kit/build/
const study = await build.scene('build/study');       // { root, marks, lights, colliders, cameras, layout, dispose }

const mug = await build.prop('mug_ceramic', { held: true });
const chairs = build.instance('chair_dining', [{ pos: [0, 0, 0], yaw: 1 }, { pos: [1, 0, 0] }]);
engine.scene.add(chairs);
const dressing = await build.dress({ recipe: 'living_room', seed: 3, footprint: [-3, -3, 3, 3],
  openings: [{ kind: 'door', at: [3, 0], w: 1 }], keepClear: [{ at: [0, 0], r: 1 }] });
```

`py/build/vignettes.py` holds two complete worked examples (`apartment`, `chapel`).

## Runtime API

Any argument that takes a prop id also takes a query: `'#seat'` (role, tag or theme), `'books_*'`, or `{ role, theme, era, tag, mount, maxSize, not }`.

| Call | Result |
| --- | --- |
| `install(engine, { base = 'build/', catalog, items, maxTex })` | The API, also at `engine.services.build`. `catalog: false` skips `catalog.bin`. |
| `build.list(q)`, `build.info(id)`, `build.has(id)` | Catalogue entries. |
| `await build.load(ids)` | Preloads props. |
| `await build.prop(id, o)` | A `Group`. `o`: `pos yaw scale lod tint held castShadow receiveShadow cutaway lights fx lit seed`. |
| `build.spawn(id, o)` | The same, synchronously, for a loaded prop; otherwise `null`. |
| `build.instance(id, matrices, o)` | Instanced copies with per-instance LOD and culling. `o.tints` colours each one. Has `.ready`, `.setMatrices()`, `.dispose()`. |
| `build.dress(desc)` | Furnishes a layout. Await it or `.ready`. Has `root items lights colliders marks paths show() dispose()`. |
| `build.plan(desc)` | The placement list alone, synchronously. |
| `await build.populate(items, parent, o)` | Draws a placement list. |
| `await build.scene(path, o)` | Loads a scene. `o`: `parent exposure look env env:false bake:false fx:false cutaway ownSurfaces lod texMB`. |
| `build.register(id, url, info)` | Adds a prop stored elsewhere. |
| `build.refresh()`, `build.trim(keep)`, `build.stats()`, `build.dispose()` | Upkeep. |

A prop carries `userData.sockets`, `userData.hold` and `userData.build = { id, info, mesh, socket(name), setLod(n), setTint(c), dispose() }`. Lamps bring their lights. Flames go to `engine.services.fx` when it is installed, has a finished effect for each and the tier can afford them all; otherwise the built-in flames stay. Props and scenes take part in `engine.setCutaway`; pass `cutaway: false` to opt out (held props opt out by default).

Colliders are `{ type: 'box', c, h, yaw }` with half extents, or `{ type: 'cyl', c, r, h }`.

### Dressing description

```js
{ recipe: 'living_room', seed: 1, density: 1, era: ['period'],
  footprint: [-3, -2.5, 3, 2.5], y: 0, height: 3,          // or a polygon, or a list of rectangles
  openings: [{ id: 'door0', kind: 'door', at: [3, 1], w: 1 }, { kind: 'window', at: [0, -2.5], w: 1.3, h: 1.8, sill: 0.8 }],
  blocks: [[x0, z0, x1, z1], { at: [2, 2], size: [1, 0.5], yaw: 0.6 }], keepClear: [{ at: [0, 0], r: 1 }], paths: [{ points: ['door0', 'start'], width: 1 }],
  marks: { start: [0, 0, 1] }, anchors: [{ prop: 'desk_writing', at: [0, -2], yaw: 0 }],
  existing: [{ pos: [1, 0, 1], size: [1, 0.8, 0.6], yaw: 0, top: 0.8 }],
  layers: { furniture: 1, clutter: 1, wall: 1, ceiling: 1, floor: 1 }, avoid: ['#plant'], budget: { tris: 150000 },
  from: hostGroup }                                         // optional: derive the layout from existing meshes
```

Recipes are data in `recipes.js`; pass an object instead of a name to use your own. `build.recipes()` lists them. A recipe can only use props in the installed catalogue. Today `living_room`, `study`, `library` and `chapel` are well stocked; the others fall back to whatever loosely fits.

### Cost by tier

`tuning.js` holds every per-tier value. Lower tiers use coarser LODs, smaller textures, shorter draw distances, fewer lights and less clutter. A baked scene fits its textures into `TUNING.sceneTexMB` (override with `texMB`) and draws reduced geometry on `min` and `low`. Geometry made inside `with s.level(2):` and props placed with `detail=2` appear only from `medium` up.

## Offline API

### Scene
`Scene(id, seed, style)` is also a `Geo`, so every modelling call works on it.

- `s.put(id, x, y, z, yaw, scale, on=, at=(u, v), tint=, light=, fit=, detail=, clutter=)` returns a `Placed` with `.pos .yaw .size .bounds .point() .top(u, v) .socket(name)`. `at` runs from -1 to 1 across the host's top.
- `s.drape(material, over, at, w, d, yaw, gather=, slack=, fringe=)` settles a cloth over placed props.
- `s.model(geo, name, res)` bakes a one-off model into the set.
- `s.light(type, pos, color, intensity, ...)`, `s.sun(dir, color, intensity)`, `s.sky(preset, intensity=)`, `s.env(look=...)`, `s.mark()`, `s.camera()`, `s.collider()`, `s.fx()`. Add `bakeOnly=True` for fill lights.
- `s.layout(dict)` adopts a game layout in the dressing shape above.
- `s.preview(dir, quality='preview'|'draft'|'final')` bakes light and writes `scene.bin`. `s.bake(exposureBias=, sunGain=, bounce=, compress=, whiteBalance=, shafts=, density=)` tunes it.
- `s.save(dir)` writes `scene.json` and meshes without baking; `s.to_light()` hands them to `py/light`.

### Architecture
Styles: `gothic classical medieval temple baroque georgian victorian midcentury suburb modern brutalist cyberpunk utopia scifi dungeon`. `victorian` and `gothic` are the most developed.

- `arch.room(s, footprint, height, style, openings, mats={slot: surface}, damage=, decay=, skip=, **style)` returns a `Room`.
- `arch.hall(s, footprint, height, style, bays=, aisles=, openings=, windows=)` divides a long space into bays.
- `arch.style(name, mats=, **overrides)` adjusts a style. Slots: `wall floor ceiling trim column frame door metal roof accent wainscot outside`.
- `room.side('n'|'s'|'e'|'w')` gives a `Wall`. `wall.put(id, x, gap=, y=)` stands or hangs a prop on it. Inside `with wall:` x runs along the wall and z points into the room.
- Openings: `kind` is `door window arch open hatch niche`. Windows take `w h sill bars curtains curtain tie sheer`. Gothic windows take `glazing='stained'|'grisaille'|'clear'`, `lights`, `seed`, `splay`, `glow`, `spill`.
- Gothic options: `panels='arcade'`, `rail_y`, `tiercerons=True`, and the `recess shaft boss` slots.
- Parts for hand building: `arch.moulding column pilaster vault dome coffers beams roof stairs balustrade railing pipes cables duct tray tech_panels tracery arcade pinnacle curtains backdrop rubble`.

### Dressing
`dress.furnish(s, room, recipe, **desc)` runs the same solver as the browser and respects props already placed. Python accepts `keep_clear`.

### Materials
Pass a surface id, `mat.surface(id, recolor=, rough=, wear=, dirt=)`, or a finish: `wood paint painted_wood metal steel chrome brass bronze gold copper iron stone marble cloth velvet leather plastic rubber ceramic terracotta paper wax glass glow image screen cutout`.
`surfaces.scanned('build_x', 'ph:<id>', size)` and `surfaces.custom(...)` add tiled surfaces of your own. `mat.image('art:label:TEXT')` and the names in `art.CAT` give ready pictures.

## Making one good prop

1. Look for a CC0 scan first: `props.scan('my_chair', 'polyhaven:ArmChair_01', role='seat', tris=5000)`. `props.scan` also reads a local `.glb`.
2. Otherwise model it from a photograph at real size. Work in this order: silhouette, then bevels and mouldings, then small hardware, then wear.
3. Bake, look at it alone, and fix the worst thing you see before adding more.

```python
from build import props, mat, geo
from build import kitbash as K

g = geo.Geo('reliquary'); g.bev = 0.004
oak, brass = mat.wood('#5a3a22', 0.45, tex='oak'), mat.brass()
K.legs4(g, oak, 0.5, 0.3, 0.08, 0.025, kind='bun')
g.cb(oak, 0, 0.08, 0, 0.5, 0.25, 0.3, bev=0.008)
K.raised_panel(g, oak, -0.22, 0.11, 0.22, 0.3, 0.15, rail=0.04)
K.moulded_top(g, oak, 0.54, 0.34, 0.04, 0.33)
K.escutcheon(g, brass, 0, 0.2, 0.165)
g.decal('art:label:RELIQUIAE', (0, 0.26, 0.17), 0.2, color='#c8a060', metal=1, rough=0.4)
g.top(-0.25, -0.15, 0.25, 0.15, 0.37)
props.custom('reliquary', g, theme='temple', role='storage', res=1024)
```

```sh
node tools/build/sheet.mjs /tmp/look reliquary --size 800x800
```

- `geo`: `box cyl lathe extrude slab sweep tube loft cushion displace`. `kitbash`: legs, vessels, mouldings, frames, panels, handles, cushions, books, candles, bolts, vents, greebles.
- `model`: `cut union bevel subsurf remesh cloth curtain text`.
- `g.detail(material, mesh)` adds geometry that exists only in the baked maps. `g.decal(image, pos, size)` projects a picture.
- Bake options: `age wear dirt dust ao`. Finishes take `wear dirt tex con scale`.
- `props.custom` writes into the local library. To keep a prop in the shared library, register it with `@prop(...)` in `py/build/lib/`.

## Regenerating
`python -m build.props build [ids|globs|themes]`, `python -m build.props publish`, `python -m build.vignettes [name] [--quality final]`, `python -m build.vignettes sample`. Tests: `node --test test/build.test.mjs` and `python tools/build/check.py`.
