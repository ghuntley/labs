# nature

Sky and clouds, terrain, forests and ground cover, rocks, grass, water and weather on surfaces.

This is the first drop. It renders on the `gl` backend through render's `lit` hooks. `temperate`, `desert` and `coast` are the finished biomes. See [Not built yet](#not-built-yet) before planning around anything else.

## Quick start

```sh
node tests/book-kit/tools/install.mjs <slug> --modules nature
node tests/book-kit/tools/nature/fetch.mjs temperate --game <slug>     # about 14 MB into games/<slug>/assets/kit/nature/
```

```js
import { install } from './kit/nature/index.js';

const nature = await install(engine, { wind: 3 });
engine.camera.far = 20000; engine.camera.updateProjectionMatrix();

const sky = await nature.sky({ preset: 'earth', time: 16.5, clouds: { coverage: 0.35, clearing: true } });
const land = await nature.terrain({
  biome: 'temperate',
  bounds: [-150, -150, 150, 150],
  height: (x, z) => game.groundHeight(x, z),       // followed exactly inside bounds
  paths: [{ points: [[0, 100], [10, 0], [-20, -120]], widthM: 2.5 }],
  waterLevelM: -3,
});
const woods = await nature.scatter({ terrain: land, exclude: [{ center: [0, 0], radiusM: 15 }] });
const lake = await nature.water({ kind: 'lake', terrain: land, levelM: -3 });

nature.pushers([player.root]);                     // grass and bushes part around these
for (const c of woods.colliders) game.addCylinder(c.x, c.z, c.radiusM);
```

Create the sky first, then terrain, water and scatter, and put the camera where play starts before creating them. Handles drive themselves from `engine.update` and `engine.render`.

To see the reference vistas: `node tools/nature/fetch.mjs --all`, then `node tools/shoot.mjs nature.js /tmp/out/ --query vista=forest --shots main,wide --tier high` (vistas `forest canyon coast golden`). `harness/nature.js` shows how each is set up.

## Assets

```sh
node tests/book-kit/tools/nature/fetch.mjs --list [plant|rock|ground|terrain|desert]
node tests/book-kit/tools/nature/fetch.mjs --all                          # into /tmp/kit/lib/nature, served at /lib/nature/
node tests/book-kit/tools/nature/fetch.mjs desert red_canyon --game <slug>
node tests/book-kit/tools/nature/fetch.mjs oak boulder --into some/assets  # writes some/assets/nature/
```

A biome name brings its ground layers, plants, rocks and their textures. Repeated calls add to the same folder. `CREDITS.md` is written beside the assets. Approximate download: `temperate` 14 MB, `desert` 8 MB, `coast` 10 MB, a terrain pack with its far range 2–3.6 MB.

Without assets everything still runs on procedural stand-ins, which are only placeholders. Sky, grass and water need no assets.

## Conventions

- Factories `sky terrain scatter water` are async and return a handle with `root`, `desc`, `set(partial)`, `stats()`, `dispose()`. `desc` may be a string (preset, biome or water kind).
- `root` goes into `desc.parent`, by default `engine.scene`. `parent: null` leaves it detached. Keep terrain and water at the origin, unrotated.
- Metres, seconds, degrees. Colours are linear RGB arrays. `bounds` is `[x0, z0, x1, z1]`.
- Directions are `dir: [x, y, z]` or `{ azimuthDeg, elevationDeg }`. Azimuth 0 faces +z and 90 faces +x.
- Regions are `{ center: [x, z], radiusM }`, `{ bounds }`, `{ polygon: [[x, z], ...] }`, `{ points: [[x, z], ...], widthM }` or `(x, z) => 0..1`, each with optional `featherM`.
- Placement is seeded and deterministic. Wind and waves slow down with `engine.comfort.motion`.

## Module

`install(engine, options)` returns the module and stores it as `engine.services.nature`.

| Option | Meaning |
| --- | --- |
| `base` | Asset folder relative to the kit asset base. Default `nature/`. |
| `wind`, `windScale` | Initial wind in m/s (number or vector) and a gain on visible sway. |
| `provideLight` | Install `nature.sample` as `engine.light` when none exists. |
| `followFx` | `false` stops following `fx.weatherState`. |
| `cutaway` | `false` opts foliage, bark and rocks out of render's occluder cutaway. |

| Call | Does |
| --- | --- |
| `load(ids)` | Prefetch packs for ids or biomes. Optional. |
| `list(kind)`, `info(id)` | Catalogue. Kinds: `biome sky shape water plant rock ground terrain atlas`. |
| `place(id, { position, yawDeg, scale, variant, season, state, tint })` | One plant or rock. Leave `y` undefined to sit on the terrain. |
| `weather(kind, k, opts)` | Surface weather, see below. `weatherState` holds current amounts. |
| `pushers(list)` | Up to 8 Object3Ds, vectors or `{ position, radiusM }` that part grass and small plants. |
| `groundAt(x, z)` | `{ y, normal, surface, water }`. `surface` is `grass dirt mud sand rock snow ice gravel leaves water`. |
| `sample(pos, out)` | Outdoor light sample with terrain, canopy and cloud shadowing. |
| `exportBake({ bounds, cellM })` | Sun, sky, terrain mesh and instances for the light baker. |
| `stats()` | Triangles, draw calls and texture memory per system. |
| `frame(dt)` | Steps and prepares a frame for hosts that render by themselves. |
| `trim()`, `dispose()` | Free cached pixels; remove everything. |

## Sky

```js
nature.sky({
  preset: 'earth',
  time: 14, latitudeDeg: 42, dayOfYear: 160, northDeg: 180,   // north is -z by default
  rate: 0,                                   // game hours per real second
  sun: { azimuthDeg, elevationDeg },         // or { dir }; overrides time
  suns: [{ kelvin, color, intensity, sizeDeg }, { offsetDeg: [9, -5], kelvin: 3400, intensity: 0.5 }],
  atmosphere: { rayleigh, rayleighScale, rayleighHeightKm, mie, mieScatter, mieAbsorb, mieHeightKm, mieG,
                ozone, radiusKm, heightKm, altitudeM, groundAlbedo, tint },
  clouds: false | 0.4 | { coverage, type: 'cumulus'|'stratus'|'stratocumulus'|'cumulonimbus', baseM, thicknessM,
                density, scale, cirrus, speedMps, shadows, tint, seed, light,
                clearing: true | [x, z],     // shift the clouds so the sun reaches this point
                offset: [x, z] },
  fog: false | { amount: 1, density, heightM, falloff, color, sunScatter, aerial, max, startM },
  bodies: [{ preset: 'moon'|'saturn'|'gas'|'ice_giant'|'mars'|'earth', azimuthDeg, elevationDeg, sizeDeg, tint, brightness, light, lightColor }],
  stars: 1, eclipse: 0..1, glare: 1, sunDisc: true,
  exposureBias: 0,                           // stops
  ambient: 1, sunScale: 1, fill: 0.36, ambientSaturation: 0.7, moonlight: 1, nightFill: 1, nightColor,
  shadowRangeM, shadowSoftness, shadows: true,
  env: { ... }, look, volumetric, gi,        // merged into render's environment descriptor
  drive: true | false | { sun, ambient, fog, exposure, environment },
  visible: true,
})
```

Presets: `earth clear partly_cloudy overcast storm hazy golden dusk dawn night moonlit arctic desert mars mars_storm titan venus twin_suns alien_teal alien_violet red_giant smog ash airless space`.

For a black starfield that still lights the scene use `{ preset: 'space', sunDisc: false, sun: { azimuthDeg, elevationDeg } }`.

Handle: `state`, `setTime(h)`, `set(desc)`, `environment({ width, sun }) -> { width, height, data }`, `envTexture`, `radiance(dir)`, `cloudShadowAt(x, z)`, `flash(k)` for lightning, `onChange(fn)`.

The sky sends sun, a second sun, sky irradiance, fog, exposure and cloud shadows to render through `updateEnvironment`, and render mirrors them into `engine.env`. `sky.state` holds `sunDir sunColor sunIntensity suns sky ground sh fog exposure ev night cloudCover cloudShadow envMap`. Clear noon sunlight is about 3.8. Clouds are raymarched into a panorama around the camera and refreshed progressively, so they suit views from the ground.

## Terrain

```js
nature.terrain({
  biome: 'temperate', seed: 1,
  bounds: [-128, -128, 128, 128],
  // one source:
  height: (x, z) => y,                       // exact inside bounds
  grid: { data, nx, nz, cellM, x0, z0 },
  pack: 'meadow_valley', offset: [x, y, z],  // id, 'terrain/x.bin' or a decoded pack
  shape: 'hills', reliefM, baseM, shapeSizeM,
  cellM,                                     // finest vertex spacing
  far: true | false | { radiusM, shape, heightM, blendM, pack, height, open: { azimuthDeg, widthDeg } },
  layers: { base, alt, rock, path, shore, snow, scree, floor },   // 'id' or { id, tint, color, sizeM, depthM, rough }
  aerial: ['cliff_granite', 'ground_aerial'],                     // landscape-scale cliff and ground detail
  rules: { rockSlopeDeg, screeSlopeDeg, snowLineM, treeLineM, moisture, altAmount, macro, strata, strataM, shoreM, dryTint,
           ledgeCover, scrub, scrubM, scrubColor, crownM, capM, capTint, capBlendM, cliffBump, cliffContrast, cragM, cragScaleM },
  paint: (x, z, out) => { out.alt = ... },   // out: alt rock path shore snow wet grass scree
  splat: { data: Uint8Array, nx, nz, channels: ['alt', 'path'] },
  paths: [{ points, widthM, featherM, layer, flatten, wear }],
  clearings: [{ ...region, layer, flatten, y, blendM, grass }],
  holes: [region],
  waterLevelM,
  occluders: [{ x, z, radiusM, k }],
  modify: false,                             // true lets flatten change an exact height source
  landCover: true,                           // false ignores cover baked into a pack
  castShadow, receiveShadow, farShadow,
})
```

Shapes: `flat plains hills mountains alpine valley canyon mesa badlands dunes craters coast island fjord glacier`. Runtime shapes are simple noise. For convincing land use a library pack or generate one offline.

Library packs, each a 1 km near field inside a far range, with the vista looking toward -z from the origin:

| Pack | Place | Biome |
| --- | --- | --- |
| `meadow_valley` | Yosemite Valley | `temperate` |
| `red_canyon` | Zion Canyon | `desert` |
| `north_coast` | McWay Cove, Big Sur (sea at y = 0) | `coast` |

A layer id that nature does not ship is looked up in `engine.services.surface`.

Handle: `bounds`, `heightAt(x, z)`, `normalAt(x, z, out)`, `slopeAt(x, z)`, `surfaceAt(x, z)`, `masksAt(x, z, out)`, `coverAt(x, z)` (or null), `raycast(origin, dir, maxM)`, `sunVisibility(x, y, z)`, `heightTexture`, `stamp({ x, z, radiusM, kind: 'scorch'|'mud'|'track'|'snow'|'clear', k })`, `refresh()`, `set({ rules })`, `meta`, `waterLevelM`.

Limits to plan for: material masks, grass placement and water depth use one square map over `bounds` (1024 texels on `high`, 256 on `low`). Geometry follows the camera at full detail anywhere, but on a long thin corridor the masks get coarse. Keep `bounds` near 1 km or less where paths and shorelines must be crisp.

## Scatter

```js
nature.scatter({
  terrain,                                   // default: the latest terrain. Or height + bounds.
  biome, seed, density: 1,
  season: 'spring'|'summer'|'autumn'|'winter', state: 'live'|'dead'|'burnt',
  bounds, rangeM, focus: [x, z],             // trees are placed around focus (default: camera)
  smallRangeM, smallBounds,                  // where small plants are placed
  cover: 0..1 | (x, z) => 0..1, coverScaleM,
  include: [region], exclude: [region],
  layers: [{ id | ids: { id: weight }, perHa, scale: [a, b], skew, slopeDeg, altitudeM, moisture, aboveWaterM,
             cluster, clusterM, spacingM, align, sink, avoidPaths, mask, rangeM, bounds,
             where: 'open'|'forest'|'edge'|'under'|'shore'|'any' }],
  replace: false,                            // true drops the biome's layers
  instances: [{ id, x, y, z, yawDeg, scale, variant, tint, sink }],
  grass: true | false | { density, heightM, widthM, radiusM, color, dryColor, dry, flowers, clump, underTrees,
                          mask: (x, z) => 0..1, exclude: [region] | null, override },
  impostors: true, shadows: true, tint, moss, triBudget, canopy: true,
})
```

Handle: `instances`, `colliders` (`[{ x, y, z, radiusM, heightM, id }]`), `removeNear(x, z, radiusM)`, `canopyAt(x, z)`, `coverAt(x, z)`.

`exclude` also clears grass; pass `grass: { exclude: null }` to keep it. Placement happens once. Small plants cover only the area around `focus`, so for a long route give `smallBounds` or add a second scatter further on. Detail is pulled in automatically to stay inside the tier's triangle budget, and distant trees become impostors in one draw call.

### Biomes
Finished: `temperate desert coast`. Derived from those and not yet art-directed: `meadow boreal autumn jungle savanna swamp tundra alpine glacier mars volcanic wasteland alien`.

### Plants and rocks
- Trees: `oak beech birch spruce pine cypress juniper pinyon saguaro`
- Small plants: `bush hazel fern flowers_mixed meadow_tuft herb sage scrub grass_tuft gorse marram`
- Rocks and debris: `boulder rock_slab outcrop cliff_face pebbles log stump hoodoo sea_stack`

`boulder`, `rock_slab`, `outcrop`, `cliff_face`, `pebbles` and `grass_tuft` pick the biome's own version. Some planned ids fall back to a relative, for example `fir` to `spruce` and `maple` to `beech`.

## Water

```js
nature.water({
  kind: 'ocean'|'lake'|'river'|'swamp'|'pond'|'globe',
  preset: 'clear'|'tropical'|'temperate'|'glacial'|'murky'|'swamp'|'alien'|'methane',
  levelM, terrain,                           // terrain: null for none
  bounds | polygon | { center, radiusM },    // oceans follow the camera
  path: [[x, y, z], ...], widthM, flowMps,   // rivers; carve the bed yourself
  center, radiusM, wobble,                   // globes
  windMps, windDeg, waveM, lengthM, chop, spread, foam, surf, detail, speed,
  clarityM, absorb, scatter, glow, scum, ice, depthM,
  reflections: 'auto'|'sky'|'planar', caustics: true, underwater: true,
})
```

Handle: `heightAt(x, z)`, `normalAt(x, z, out)`, `flowAt(x, z, out)`, `depthAt(x, z)`, `contains(x, z)`, `isUnderwater(pos)`, `ripple(x, z, strength)`, `set(desc)`, `levelM`.

`heightAt` evaluates the same waves as the vertex shader. Near the camera it matches within about a centimetre. Far away the renderer drops short waves, and breaking surf at ocean shores is drawn but not included in the query.

## Weather

`nature.weather(kind, k = 1, { blendS, immediate, wind })` with `clear rain storm drizzle snow blizzard sleet fog mist dust sandstorm ash wind`, or `nature.weather({ wet, snow, dust, rain, wind })`. Surfaces read `engine.env.wet`, `snow`, `dust` and `wind`. When `fx` is installed, nature follows `fx.weatherState` until you call `nature.weather` yourself.

## Cost and tiers

Budgets per tier are in `tuning.js`. Measured on the main shot of each reference vista. "Frame" counts every pass, including shadow cascades and reflections.

| Vista | Tier | Visible tris / draws | Frame tris / draws | Textures | Download | Setup |
| --- | --- | --- | --- | --- | --- | --- |
| forest | high | 1.53M / 165 | 2.75M / 420 | 320 MB | 17 MB | 4.7 s |
| forest | low | 153k / 98 | 194k / 130 | 75 MB | 17 MB | 1.8 s |
| canyon | high | 503k / 110 | 1.05M / 248 | 230 MB | 11 MB | 3.6 s |
| canyon | low | 104k / 72 | 172k / 98 | 50 MB | 11 MB | 1.5 s |
| coast | high | 484k / 62 | 1.57M / 199 | 260 MB | 12 MB | 4.0 s |
| coast | low | 110k / 39 | 216k / 60 | 58 MB | 12 MB | 1.5 s |
| forest | min | 93k / 51 | 75k / 43 | 22 MB | 17 MB | 1.5 s |

Per-frame CPU work while walking averages 0.1–0.5 ms, with occasional spikes of a few milliseconds when terrain chunks or tree batches are rebuilt. Build vistas behind a loading screen. To spend less, lower `triBudget`, `rangeM` or `density` on scatter and `shadowRangeM` on the sky. `min` drops grass and shadow maps and uses coarse clouds.

## Offline tools

```sh
sh tests/book-kit/tools/setup.sh
export PATH=/tmp/kit/venv/bin:$PATH PYTHONPATH=$PWD/tests/book-kit/py

python -m nature.terrain --shape canyon --size 4000 --res 1024 --seed 3 --out x.bin --preview x.jpg
python -m nature.terrain --guide heights.npy --mask keep.png --size 2000 --out ext.bin
python -m nature.dem --lat 37.74 --lon -119.6 --size 6000 --heading 65 --out yosemite.bin   # real US elevation
python -m nature.tree --species oak --seed 2 [--state dead] [--out dir] [--preview dir]
python -m nature.rock --kind boulder --seed 1 --out dir/        # or --scan file.gltf --id name --size 3
python -m nature.foliage canopy_temperate
python -m nature.cliffs cliff_granite
python -m nature.textures grass
python -m nature.library build all                              # or tex,cliffs,foliage,plants,rocks,terrain
node tests/book-kit/tools/nature/sky.mjs --preset earth --time 17.5 --out /tmp/sky --hdr
```

To use a generated terrain pack in a game, copy it to `assets/kit/nature/terrain/x.bin` and pass `pack: 'terrain/x.bin'`.

```python
from nature import terrain, tree, sky, assets
t = terrain.generate('valley', 4000, 1024, seed=2)   # .height .flow .moisture .sediment .ao, .save(path)
mesh, plant, parts, avg = tree.generate('oak', seed=1)
s = sky.bake(preset='earth', time=17.5)              # light values and s['env'] float32 [h, w, 3]
a = assets.get('oak', variant=0)                     # mesh, lods, impostor, textures, info
```

## Not built yet

- `gpu` (WebGPU) materials. On that backend queries work but nothing is drawn.
- `planet` and `asteroids` return empty handles.
- HDRI skies, nebulae, aurora, Milky Way, ringed bodies, smooth blending in `sky.set`.
- Own vegetation for jungle, savanna, swamp, tundra and alien biomes; ice formations.
- Standalone `foliage`, `rock`, `terrain` and `water` material families for game meshes. Use `nature.place`.
