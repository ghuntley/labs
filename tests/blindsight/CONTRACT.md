# Blindsight visual overhaul: contract

The first renderer stays in place as the fallback and on the `min` tier. New work plugs in through the seams in `games/blindsight/js/gfx/core/`. Owners may add to these interfaces; removing or changing one needs the lead.

## Layout and ownership

| Owner | Runtime (`games/blindsight/js/gfx/`) | Assets (`games/blindsight/assets/`) | Tools and tests | Budget |
| --- | --- | --- | --- | --- |
| light | `light/`, `renderer.js`, `post.js`, `glsl.js`, `materials.js`, `surface.js`, `finish.js`, `shape.js`, `baked.js`, `decals.js`, `../looks.js` | `light/`, `tex/` | `tests/blindsight/light/` | 3 MB (bakes count against the set that owns them) |
| cast | `cast/` | `people/` | `tests/blindsight/cast/` | 13 MB |
| act | `act/`, `../anim.js` | `act/`, `anims.bin` | `tests/blindsight/act/` | 3 MB |
| ship | `ship/` | `ship/` | `tests/blindsight/ship/` | 14 MB |
| earth | `earth/`, `ground.js` | `earth/` | `tests/blindsight/earth/` | 9 MB |
| alien | `alien/` | `alien/` | `tests/blindsight/alien/` | 9 MB |
| craft | `craft/`, `sky.js` | `craft/` | `tests/blindsight/craft/` | 6 MB |
| vfx | `vfx/`, `fx.js`, `holo.js` | `vfx/` | `tests/blindsight/vfx/` | 2.5 MB |
| lead | everything else | | | |

Keep `case '<kind>'` labels in `holo.js`. Keep every existing export and public field of the files you own.

## Rules for runtime code

- Plain ES modules, relative imports, no build step, no network outside the site. Import three from `../three.js` (r188). `js/vendor/` also has `meshopt.module.min.js` and `bvh.module.min.js`.
- Assets are `.bin` (the pack of `tests/blindsight/art/pack.py`) and `.webp`. No `.json` assets: put manifests in a pack header or a `.js` module. Each file under 12 MB. Load with `pack()` and `tex()` from `../assets.js`; `release(name)` frees them.
- r188 notes: `material.diffuseContribution` is the non-metal albedo; environment irradiance is inside `irradiance`; shadow maps are depth textures with comparison; PMREM is a cube target.
- At most 16 fragment samplers. Guard `pow`, `normalize` and division against NaN.
- Advance only with `dt`. Use `Math.random` (seeded under capture) or `hub.rng(seed)`, never the wall clock.
- Everything created can be disposed. Respect `hub.comfort` (`shake`, `flash`, `motion`, 0..1). At most three flashes a second.
- Tunable numbers live in a tuning object with units in their names.
- Metres, +y up. Characters and models face +z. Yaw is `atan2(dx, dz)`. UVs follow three.js (v up, textures flipped on load) except lightmap UVs (`uv1`, v down).

## Tiers

`hub.level`: 0 min, 1 low, 2 medium, 3 high, 4 ultra. `hub.budget` gives `tex`, `texMB`, `tris`, `calls`.
Registrations apply from level 1 up unless they set `minLevel`. `min` must stay as cheap as before. On `low` and `medium` (phones) the whole frame stays near 150 MB of textures, 150–180 draw calls and 400k triangles. `high`: about 400 calls and 2M triangles. The first playable scene (the playground) stays under 15 MB on desktop and 8 MB on phones.

## Modules (`core/hub.js`)

Each `<owner>/index.js` exports `async function install(hub, reg)` and returns its API, stored at `hub.services.<owner>`. Install in the order light, cast, act, ship, earth, alien, craft, vfx. Keep `install` cheap; load content per scene. Tolerate a missing service (`hub.services.x?.`). `?off=name` or `?off=all` disables modules.

- `hub.R` renderer (`r`, `scene`, `cam`, `post`, `q`, `env`, `sun`, `hemi`, `torch`, `pool`, `flashLight()`, `cut()`), `hub.view`, `hub.time`, `hub.fixed`.
- `addSystem({ preload(g, view), built(S, L), setup(view, g), update(dt, t, view, g), event(view, g, e), beforeRender(R, dt, focus), look(R, o, L), setTier(tier, R), teardown(view), clear(S) })`. All optional. `event` returning `true` swallows the event.
- `reg.looks['set']` or `reg.looks['set.look']`: fields laid over `looks.js`.

## Sets

`addSet(owner, match, async (L, ctx) => handle)`. `match` is `'theseus'`, `'tent.sarasti'`, a list, or `(L) => bool`. `ctx = { hub, R, env, look, fx, S }`.

Handle: `{ root, tagged: {tag: Object3D}, hooks: {}, lights: [{pos: Vector3, color, i, range, flicker, pulse, tag}], fx: [{kind,x,y,z,s,color}], extras: [], look: {}, marks, data, replace: 'all'|'none', keep: {items, extras, lights, emitters, dressing, ground}, dressed: {props, decals}, built(S), update(dt, t), show(tag, on), dispose() }`.
`replace: 'all'` drops generated items (except tagged ones), extras (except `screen`), lights, dressing and ground. `keep` entries are booleans or predicates.

Gameplay layout is fixed (`overhaul.test.mjs`). Build around `node tests/blindsight/core/layout.mjs` output or `bsgeo.layout('set.look')`: collision, zones, marks with seats, views, hologram anchor, and the scenes and cast that use each place. Keep walkable space and sight lines clear, seats at their height, and the things marks look at where they are.

Hooks the View uses: `dome {k, want}`, `firefall {k, want}`, `crown {g, o, R, k, want, rage, twist, hidden, at()}`, `theseus`, `comet`, `coma`, `skimmer` (Object3D), `screens`, `gut`. Tags: `bell`, `septum`, `rock`, `sway1`, `sway2`.

### Authoring (`tests/blindsight/core/bsgeo.py`, `core/set.js`)

```python
import bsgeo
S = bsgeo.Scene('cell', indoor=True)
S.material('wall', map='earth/wall.webp', normalMap='earth/wall_n.webp', ormMap='earth/wall_orm.webp')
S.add(bsgeo.Mesh(pos, idx, 'wall', nrm=n, uv=uv), tag=None, detail=0, lit='auto')
S.instance(mesh, 'bolt', [bsgeo.matrix(p, yaw, s)])
S.light('spot', (0, 2.5, 0), '#ffe0b0', 20, dir=(0, -1, 0), angle=0.6, range=8)
S.variant('night', lightScale=0.3, look={'exp': 1.4})
S.save('earth/cell.bin')
```
```js
import { loadSet, loadModel } from '../core/set.js';
addSet('earth', 'cell', L => loadSet('earth/cell.bin', { variant: L.lookName }));
```

Piece fields: `tag`, `detail` (lowest level), `lit` (`auto map vertex volume none occluder`), `density`, `cast`, `shadow`, `tint`, `only: [variants]`.
Light fields: `type` (`point spot area tube`), `pos`, `dir`, `color` (linear), `intensity` (three.js units; radiance for `area`), `range`, `radius`, `angle` (half angle, rad), `penumbra`, `size`, `up`, `to`, `mode` (`baked mixed dynamic`), `group`, `id`, `flicker`, `pulse`, `volumetric`, `tag`.
`sun`: `{dir (toward the sun), color, intensity}`. `sky`: `{zenith, horizon, ground, intensity, hdri}`. `probes`: `[{pos, box}]`. Variant: `{lights, lightScale, set: {id: {...}}, sun, sky, hide, show, look, data, fx}`.
Attributes: `pos nrm uv uv1 tan col` (linear rgba) `mask` (r wear, g cavity, b wet, a occlusion) and any extra.

### Materials (`core/material.js`)

A string or `{surface, tint, limit}` uses an existing surface with parallax relief (`finish.js`). Otherwise:
`{ color, map, normalMap, normalScale, ormMap (r occlusion, g roughness, b metal), roughness, metalness, emissive, emissiveMap, emissiveIntensity, kind: 'opaque'|'cutout'|'foliage'|'glass'|'emissive'|'unlit'|'decal'|'backdrop'|'occluder', alphaTest, opacity, doubleSide, additive, vertexColors, mask, scatter: {color, wrap, through}, physical: {...}, repeat, max, avg, family }`.
`reg.materials[family] = async (desc, {hub, resolve, clone}) => Material` adds a family. `clone(m)` keeps shader patches. `patch(mat, key, o)` from `materials.js` adds the shared light model.

### Models and extras

- `reg.models[name] = async (name, ctx) => model` replaces a legacy model everywhere. `loadModel(file, name)` reads `bsgeo.save_models`. A model is `{name, parts: [{name, geo, mat, own, cast}], box, sockets, meta}`. Set `.owner` and `.minLevel` on the function.
- `reg.extras[kind] = { owner, needs(e, q) -> {tex, mat, model}, build(S, e, ctx) }` replaces or adds an extra. `ctx = {own, solid, MT, TX, K, root, kit}`; `kit.legacy(S, e, ctx)` runs the old builder.

## Light (`core/lighting.js`)

Irradiance E in three.js units; outgoing = albedo·E/π.

- Moving objects get a sample `{on, sh[12], keys: [{dir, col}] (≤4), sun, spec, rim}` through `figure.setLight(sample)`. `lightAt(pos, out)` samples anywhere.
- `const h = bind(material, {mode: 'object', kind}); h.set(sample)` wires any standard or physical material. Call after your own `onBeforeCompile`. With `on: false` the scene's own lights apply.
- `custom()` gives GLSL and uniforms for raw ShaderMaterials.
- Offline: `python -m bake <set.bin> [--variant v] [--quality draft|final]` in `tests/blindsight/light/` (owner: light) bakes a saved `bsgeo.Scene` in place and records `baked: {variant: file}`. Until it lands, sets render with live lights.
- Bake pack (initial form, owned by light): `lightmaps [{map, dir, scale}]` with `E = (exp2(c·12)-1)/255·scale` and dir = dominant direction·0.5+0.5, a = sun visibility; `bind {pieceIndex: {map} | {vertex}}`; `volume {min, step, dims}`.

## Characters

`reg.bodies[name] = { owner, minLevel, load: async (name, ctx) => def, create: (def, o) => figure }`. `o`: `{scale, tint, ghost, aura, idle, still, twitch, seed, shadow}`.

Any figure: `root`, `height`, `eyeH`, `init` (false forces a snap), `update(dt, s)`, `act(clip)`, `headPos(v)`, `dispose()`, setters `ghost meat hit aura dissolve pulse`, `setAura(hex)`, optional `setLight(sample)`, `noBlob`.

State `s`: `{id, actor, speed, pose, seat, air, asleep, talk, mouth, face, rage, look, lookUp, lookAt (Vector3), lookWho, line, heard, mood, who, composure (0..1), crowd, holo, foe}`.
`line` (this figure speaking) and `heard` (anyone else): `{id, line, who, mood, text, t, dur, ch}`. `who` is the speaking personality. `tests/blindsight/voice/lines.jsonl` describes every line.

Poses: `idle sit float lie dead curl seize pull gawk point crouch`. Acts: `punch stagger getup`.

Humans are a `Body` (`core/figure.js`) on the canonical rig (`core/rig.js`, T-pose, identity bind rotations). `cast` builds it and applies `pose`, `face`, `gaze`, `fx`, `light` in the `apply` stage, plus secondary motion in `post`. `hub.services.act.attach(body, o)` adds `anim`, `face` and `post` stages; `act.load(name)` preloads. Without act, the first animator drives the body.
`body.meta`: `{age, minor, sex, eye: [x,y,z], shapes: [...], sockets, colliders, expressiveness (0..1), ...}`.

`act.direct(view, g, gaze, pos, dt)` may return `{pos, look, fov, dof, focus, roll, k, cut}` to frame conversation.

## Effects

`hub.services.vfx`: `createFX(R, FX, legacy)` (same methods as `FX`), `make: {makeHolo, makeGate, ...}` and `holoNeeds` (same contracts as `holo.js`; return null to fall back), `effect(view, g, e)` (true swallows), `screenMat(color, kind, seed)`.

## Checking

```
sh tests/blindsight/core/setup.sh && . /tmp/bsenv/env.sh
node tests/blindsight/bench/bench.mjs /tmp/out [--tag ship] [--only regex] [--all] [--q low] [--list my.json] [--strip 6]
python tests/blindsight/bench/sheet.py pair <before> <after> out.jpg
node --test tests/blindsight/*.test.mjs
```
