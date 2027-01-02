# surface: materials for the kit

`surface` gives a game physically based materials from a shared library of scanned and authored textures. Each material comes at its real size and adds silhouette parallax relief, wear on exposed edges, dirt where dirt collects, and wetness, snow and moss.

This page shows how to use it. [API.md](API.md) lists every call, override, file format and id.

## Quick start

```sh
# 1. code
node tests/book-kit/tools/install.mjs <slug> --modules surface
# 2. the textures this game uses
node tests/book-kit/tools/surface/fetch.mjs --list brick
node tests/book-kit/tools/surface/fetch.mjs brick_red cobble_grey metal_painted concrete_floor \
  --to games/<slug>/assets/kit/surface --hero brick_red --budget-mb 8
```

```js
import { createEngine } from './kit/core/engine.js';
import { install } from './kit/surface/index.js';
import { boxUv } from './kit/surface/geometry.js';
import * as THREE from './kit/three.js';

const engine = await createEngine({ canvas: document.querySelector('canvas') });
engine.setEnvironment({ preset: 'day' });

const surface = await install(engine);
await surface.load(['brick_red', 'cobble_grey', 'metal_painted', 'concrete_floor']);

// UVs are in metres. boxUv makes them for boxy shapes.
const wall = surface.mesh(boxUv(new THREE.BoxGeometry(6, 3, 0.4).translate(0, 1.5, -3)), 'brick_red', { dirt: 0.5 });
const yard = surface.mesh(boxUv(new THREE.BoxGeometry(20, 0.2, 20).translate(0, -0.1, 0)), 'cobble_grey');
const post = surface.mesh(new THREE.CylinderGeometry(0.15, 0.15, 3, 32), 'metal_painted',
  { recolor: '#3f6a66', wear: 0.7, triplanar: true, anchor: 'object' });
post.position.set(2, 1.5, 0);
engine.scene.add(wall, yard, post);

engine.env.wet = 0.7;          // or surface.set({ wet: 0.7 })
engine.addReflector({ y: 0 }); // gives puddles something to mirror
await surface.settle();
```

`surface.mesh` is shorthand. `mesh.material = surface.material(id, overrides)` and `engine.material('surface', { id, ...overrides })` do the same, and geometry that appears in the scene is prepared automatically over the next frames.

## Choosing surfaces

- `fetch.mjs --list [word]` prints ids, sizes and download cost. Built ids are marked `*`.
- `surface.find('Wall_Brick_Old_01')` or `surface.find(['stone', 'floor'])` maps a free name to the nearest installed id.
- An id that is not installed never fails. The nearest installed surface stands in, and `material.userData.surface.asked` keeps what you asked for. `fetch.mjs --to` resolves unbuilt ids the same way and records the alias.
- One texture covers many looks. Use `recolor` on ids tagged `tintable`, and vary `age`, `scale` and `seed`.

## The overrides you will use most

| Want | Override |
| --- | --- |
| Another colour | `recolor: '#7a2e22'` (target mean) or `tint: [1, 0.9, 0.8]` (multiplier) |
| Bigger or smaller features | `scale: 1.5` or `sizeM: 3` |
| Clean interior | `age: 0.1` |
| Neglected exterior | `age: 0.8`, or `wear`, `dirt`, `streak`, `dust` one by one |
| Chipped paint over steel | `metal_painted` with `wear: 0.7`; `rust: 0` keeps exposed steel bright |
| Wet street | `wet: 0.7` for puddles in drying ground, `wet: 1` for a downpour, `rain: 1` for ripples |
| Snow or moss | `snow: 0.6`, `moss: 0.5` |
| Sheltered from weather | `weather: 0` |
| Grass over soil | `layer: { id: 'grass', amount: 0.5, by: 'noise' }` |
| No UVs | `triplanar: true` |
| Moving object | `anchor: 'object'`, so dirt and wear travel with it |
| Plain normal mapping | `relief: 0` |
| Keep the exact tile layout | `tiling: 'none'` (relaid masonry deals its bricks afresh by default) |
| Live changes | `unique: true`, then `material.userData.kit.set('wet', 0.5)` |

Defaults are deliberately restrained. Most scenes look best with `wear` and `dirt` between 0.2 and 0.6.

## Geometry

**UVs** are in metres with v running down, as in glTF. On a wall use `v = -y`. For geometry authored with v up, pass `flipV: true`. For UVs already counted in repeats, pass `uv: 'tile'`.

**Relief data.** Parallax works on any mesh. Cut silhouettes at corners and exact edge wear need the extra attributes that `surface.prepare(mesh)` adds. This happens automatically for meshes in the scene, up to a per-tier budget. It costs roughly 10–15 ms per thousand triangles, spread over frames, so for large static sets do it offline:

```python
import kitgeo, surface            # PYTHONPATH=tests/book-kit/py
m = surface.prepare(m)            # depth comes from the mesh's surface ids
kitgeo.save(m, 'wall.bin', exact=('relief0', 'relief1', 'relief2'))
```

Set `mesh.userData.relief = false` to skip a mesh, or `install(engine, { auto: false })` to skip all.

**Masks.** An optional `mask` attribute (four normalized bytes) paints where things happen: r wear, g dirt, b wetness (or moss, snow, dust, layer through `maskB`), a occlusion. Neutral is `(0, 0, 0, 1)`.

Relief sinks below the polygon surface. Extend walls a few centimetres into the ground so no gap shows at their foot.

## Converting an existing scene

```js
const swap = surface.apply(level, {
  Facade_A: ['brick_red', { dirt: 0.4 }],
  Road: 'asphalt',
}, { auto: true, overrides: { age: 0.3 } });
await swap.ready;
// swap.undo() puts the old materials back
```

With `auto`, unmapped materials are matched by name, colour and metalness. 0..1 UVs on host meshes are replaced by metric box UVs; pass `uv: 'm'` or `uv: 'tile'` to keep yours.

To keep your own textures and add relief and ageing, call `engine.material('surface', { map, normalMap, ormMap, heightMap, depth: 0.02, kind: 'stone' })`.

## Weather and scene-wide control

`surface` follows `engine.env.wet`, `snow`, `rain`, `dust`, `groundY` and `indoor` every frame. `surface.set({ ... })` adjusts the whole scene: `wear`, `dirt`, `dust`, `streak`, `macro`, `relief` and `emissive` are multipliers, `wet`, `snow`, `moss` and `rain` are amounts.

## Cost

| | low | medium | high |
| --- | --- | --- | --- |
| GPU memory per surface | 4 MB | 8 MB | 11–16 MB (64 MB at 2K) |
| Parallax steps | 4–10 | 6–16 | 8–32 |
| Relief reach | 8 m | 14 m | 24 m |

A surface downloads in 0.15–1 MB at 1K (0.4 MB typical) and about 1.5 MB at 2K, plus 0.3 MB shared once. `min` loads a 256 px albedo only. Keep a scene to 10–20 surfaces, ship background ones at 512 with `--res 512`, and free unused ones with `surface.trim(keep)`. `surface.stats()` reports memory and preparation time. Identical id and overrides share one material and one draw state.

## Python

```python
import surface
s = surface.get('brick_red')                 # s.sizeM, s.avg, s.depthM, s.files
surface.avg('metal_painted', recolor='#3f6a66')
surface.maps('cobble_grey', res=512)['height']
surface.ship(['brick_red', 'asphalt'], 'games/<slug>/assets/kit/surface', budget_mb=6)
```

## Working on the module

```sh
node --test tests/book-kit/test/surface.test.mjs
node tests/book-kit/tools/surface/fetch.mjs --all
python3 tests/book-kit/tools/surface/env.py                      # optional photographed sky for the yard
python3 tests/book-kit/tools/surface/compare.py /tmp/shots       # high, low and plain side by side
node tests/book-kit/tools/surface/shoot.mjs ./surface-test.js /tmp/t a:high:a
(cd tests/book-kit/py && python3 -m surface.make brick_red 'stone_*')
```

`harness/surface.js` is the test yard (`?shot=corner|cobbles|pillar|wet|scifi|curve|wide`, `?mode=plain|nopom`). `harness/surface-test.js` exercises every feature once. Tuning lives in `tuning.js` and `kinds.js`, recipes in `py/surface/recipes.py`.

## Not there yet

Decals, trim sheets, interior-mapped windows and the full WebGPU version are still to come. Their calls are safe to make: decals return empty groups, glass and emissive are simple stand-ins, and on WebGPU surfaces draw through the engine's stand-in with basic parallax, wear and weather.
