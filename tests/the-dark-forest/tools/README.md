# Extending the look of The Dark Forest

The look is divided into areas: `cast`, `motion`, `space`, `rooms`, `land` and `town`. Each area keeps its own
code in `games/the-dark-forest/js/areas/<area>/`, its assets in `games/the-dark-forest/assets/<area>/` and its
build scripts and tests in `tests/the-dark-forest/<area>/` (`people/` for the cast, whose assets stay in `assets/cast/`).
The original builders in `js/places.js`, `js/skies.js`, `js/looks.js` and `js/gfx/extras.js` remain underneath.

Units are metres, seconds and radians. +y is up. Models and people face +z at yaw 0, and yaw is `atan2(dx, dz)`.

## Tools

```
. tests/the-dark-forest/tools/setup.sh                      # playwright, Blender's Python modules, env vars
node tests/the-dark-forest/shots.mjs /tmp/a hall say 7.2    # fixed shots, or any scene by chapter.scene
LIST=my.json SIZE=960x540 Q=high node tests/the-dark-forest/shots.mjs /tmp/a
ROOT=/tmp/base node tests/the-dark-forest/shots.mjs /tmp/b 7.2   # the same shots from another checkout
SWEEP=1 Q=low SIZE=480x270 FRAMES=1 node tests/the-dark-forest/shots.mjs /tmp/sweep
python3 tests/the-dark-forest/tools/sheet.py /tmp/cmp.jpg /tmp/before /tmp/after [names]
node tests/the-dark-forest/tools/layout.mjs --list          # every scene
node tests/the-dark-forest/tools/layout.mjs 7.1 > hall.json # one layout as data
node --test tests/the-dark-forest/*.test.mjs
```

A shot is `[scene, options]`; see the head of `shots.mjs`. `js` is the body of an async function `(A, v, g, T)` run in
the page, and `each` is a function source `(g, h, t, v) => …` run every simulation step. `shots.mjs` exits non-zero on
page errors, shader errors or missing files. `window.__TRAILER__` (`js/trailer.js`) is the capture API underneath.

## `data.js`: pure data, runs in node

No three.js, DOM, `Math.random` or timers. Use `L.r` or `rng(seed)` from `js/util.js`.

- `sets[name] = (L, o, b, base, H) => {}` builds a layout. Call `base()` to run the original builder and then adjust
  it, or build from scratch. `o` is the scene's options, `b` the beat, `H` the helpers from `places.js`.
- `after(L, o, b, H)` runs on every layout.
- `looks['set']` or `looks['set.look']` is an object merged over the lighting in `js/looks.js`, or
  `(env, PRESETS) => ({...})`.
- `solids[model]` is a collision radius, `[halfWidth, halfDepth]`, or `false`. A remodelled original keeps its old
  footprint; a new model takes one from its bounds.
- `surfaces[name]` declares a surface (below). `skies[name] = { file, u, el, sun, hor, zen, range }` adds a sky in the
  format of `js/gfx/baked.js`. A light probe `env: 'area/name'` loads `assets/area/name.bin`.
- `extras` lists the new kinds of extra that `gfx.js` draws.

`Layout` (`js/world.js`) offers `put`, `box`, `cyl`, `ball`, `light`, `emit`, `fire`, `extra`, `decal`, `shaft`, `solid`,
`strip(pred, solidPred)`, `swap(from, to, opts)`, `person`, `seat`, `scatter`, `land`, `room`, `dress`, `litter`.
Extra options on items: `hide`, `cast: false` (no shadow), `min` / `max` (shown only when tier density is at least /
below that). `L.contact = false` drops the contact shadow quads. `L.dressed = true` marks a hand-dressed place.

Keep everything the simulation reads: every mark and its options, `spawn`, `bounds`, `eye`, `fov`, `eva`, `balls`,
`noHero`, `extraCast`, `road`, `iceZ`, `camp`, `prey`, `posts`, `cover`, `amb`, and walkable ground near its old height.
`tests/the-dark-forest/saves.test.mjs` checks that old saves still resume.

## `gfx.js`: drawing

Import three from `../../gfx/three.js`. Every export is optional. `v` is the View (`js/view.js`), `v.R` the Renderer.

| Hook | When |
| --- | --- |
| `init(v)` async | once at start |
| `needs(v, g, { bodies, kits, mats })` | add models (`kits` → `v.K`), surfaces (`mats` → `v.M`), bodies |
| `fetch(v, g)` async | load anything else the scene needs |
| `setup(v, g)` | after scenery, cast and extras exist; add to `v.root` |
| `handle(v, e)`, `cue(v, c, again)` | simulation events and story cues |
| `relit(v, env, look)` | after the lighting changes mid-scene |
| `update(v, dt, t)` | every frame before the camera moves |
| `frame(v, dt)` | every frame after the camera is placed, before drawing |
| `clear(v)` | before the scene is torn down |

`build[kind] = (v, e) => (dt, t) => {}` draws an extra and may return a per-frame function. Reusing an existing kind
replaces it everywhere; keep what it published (`v.mirrors`, `v.mirrorAt`, `v.panels`, `v.follow`, `v.sun`, `v.sunR`,
`v.sc.hooks.*`). `BASE_BUILD` in `gfx/extras.js` holds the originals. `models[kind]` lists models it needs.
`ground.terrain(o, L, R)`, `ground.water(o, L, sc)`, `ground.grass(o, L, sc)` replace those in `gfx/ground.js`.
`modes` holds method mixins for the view.

Mark geometry and materials you create with `userData.own` / `userData.ownMat`, or use `own()` from `gfx/props.js`;
`userData.free = () => {}` runs on teardown. Load assets through `gfx/assets.js` (`tex`, `pack`, `bytes`, `forget`).
Only `.bin` and `.webp` are cache-stamped. Scale cost with `v.R.q` and `v.R.level` (`js/quality.js`); `min` must stay cheap.
Advance with `dt` and use `Math.random` only inside a scene, so capture stays deterministic. No `fillText`.

## Models and surfaces

`tests/the-dark-forest/art/area.py` packs models into `assets/<area>/kit/<group>.bin` and writes `models.js`.
A model with an existing name replaces the original everywhere. Prefix new names with the area.

```python
import sys, os; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../art'))
import area
A = area.Area('rooms')
A.maps('rooms_desk', albedo, normal, rough, metal=metal, ao=ao)       # float arrays, top row first
A.export('study', [A.from_blender(obj, 'rooms_desk', lod='rooms_desk_lo')])
A.manifest()
```

`A.from_kit(model)` accepts the `kit.Model` helpers of `common.py`. `A.mesh(name).add(surf, pos, nrm, uv, tri, col, ao, **attrs)`
takes raw arrays; extra attributes reach the shader by name. `area.load(name)` reads an existing model. `lod` names a
cheaper model used on `min`, `low` and handheld `medium`. Keep `eng*` and other marks of models you replace.

Baked surface keys: `map`, `nrm` (normal x, y, roughness; OpenGL), `orm` (occlusion, roughness, metal), `emit`, `emitK`,
`emitC`, `color`, `rough`, `metal`, `normal` (strength), `alpha` (cutoff), `opacity`, `double`, `repeat`, `tile` (uv in
tiles, scaled with the model), `sss` [r,g,b], `coat`, `coatRough`, `sheen`, `unlit` (gain), `lamp` (emission follows the
look's `lamp`), `leaf` (wind and translucency), `wear`, `shadow: false`, `env`. UVs of baked surfaces lie in 0..1.

Tiling surfaces use the shared relief shader: `A.tile(name, albedo, nmap, rmap, height, ao, mmap, **spec)` returns
an entry for `surfaces` in `data.js` with `rough, metal, normal, wear, depth, edge, imp, worn, sss, seam, double, gain`.

Code-built surfaces: declare `{ kind: 'custom', tile?, shadow? }` and export `surfaces[name] = async () => material` in
`gfx.js`. Build them with `patch(material, key, {...})` from `gfx/materials.js` to get the shared lighting, or with
`surface`, `plain`, `unlit`, `baked` from there.

## Light

`js/gfx/light.js` holds a grid of irradiance probes that every lit three material reads automatically. Inside patched
shaders `gFieldW`, `gFieldC`, `fieldE(n)`, `gFieldSun`, `gFieldOpen` are available in `indirect`, `light` and `out`. Define
`NO_FIELD` in `material.defines` to opt out, or `FIELD_OWN`, declare `vec3 gOwnE;` in `fhead` and set it in `pre` to supply baked irradiance
per surface (a lightmap, say). `R.field.sample(x, y, z)` reads it on the CPU.

The renderer gathers this field when a place loads (`js/gfx/bake.js`). `L.field` or `env.field` may be `false`, or
`{ file, gain, fade, sun, lamp, k }` for an offline bake written by `A.field(...)`. `RIG` in the same file is the key
and rim light for faces in conversation.
`gSunVis` holds how much of the sun reaches the fragment after shadows; multiply any added sunlight by it.

Out of doors the renderer sets the ratio of sun to skylight from the look's `air` (`clear`, `haze`, `low`, `dusk`,
`grey`, `night`, or `false`), adjusts it with `airK: {...}` (see `AIR` in `js/gfx/daylight.js`), and may swing the sun
round to reach walkable ground unless `turn: false`. `nearR` and `farR` size the nearest and farthest shadow cascades.

`js/gfx/rig.js` drives `RIG` and the cast's fill and rim every frame, turns on shadow reception for figures and gives
each figure a `uCast` uniform (define `CAST_LIGHT`) that holds its light in range. Figure option `receive: false`
opts out; a look's `rig: {...}` or `rig: false` adjusts or disables it. Give each figure its own materials.
