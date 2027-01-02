# fx

Visual effects for the book kit: simulated fire, smoke and explosions, impacts, weather, energy, magic, marks, telegraphs and effect materials.

## Quick start

```sh
node tests/book-kit/tools/install.mjs <slug> --modules fx
node tests/book-kit/tools/fx/fetch.mjs --effects campfire,explosion,rain,portal --game <slug>
```

```js
import { install } from './kit/fx/index.js';

const fx = await install(engine, { load: ['campfire', 'explosion', 'portal'] }); // also engine.services.fx

fx.spawn('explosion', { pos: [4, 0, -10], scale: 1.5 });
const fire = fx.spawn('campfire', { pos: [0, 0, 0] });
const jet = fx.attach('thrust', ship, { socket: 'engine' });
jet.set({ throttle: 0.4 });
fx.spawn('blaster_bolt', { pos: muzzle, to: target, onHit: p => damage(p) });
fx.weather('rain', 0.8);
fire.stop();
// engine.update(dt) or engine.render(dt) advances everything.
```

Try any effect in the test range: `harness/index.html?scene=fx.js&shot=explosion` or `&fx=<name>`.

## Install options

All optional. `load` (effect names, groups, sets or `'all'`), `ground` (height, `(x, z) => y`, or `null` for space; defaults to `services.nature.groundAt`, else 0), `surfaceAt(pos, normal)`, `seed`, `parent`, `base` (asset folder, default `fx/`), `lighting`, `lights: false`, `screen: false`, `marks: false`, `blood` (0..1), `budget` (overrides for `TIER` in `tuning.js`), `hooks: { flash, addLight, screen, shake }`, `depth`, `color`, `manual` (you call `fx.update(dt)`), `headless`, `driveEnv`.

## Spawning

`fx.spawn(name, opts)` returns a handle at once. Unknown names warn once and return an inert handle. If a flipbook is not loaded yet a stand-in plays while it loads, so preload with `load`.

Vectors take `Vector3`, `[x, y, z]` or `{x, y, z}`. Colours are linear `[r, g, b]`; hex numbers, CSS strings and `THREE.Color` also work.

| Option | Meaning |
| --- | --- |
| `pos`, `dir`, `normal`, `to` | Placement. `to` ends beams and bolts and may be an Object3D or `() => pos`. |
| `scale`, `radius`, `length`, `width`, `height` | Size in metres where the effect supports it. |
| `color`, `color2`, `intensity`, `opacity` | Look. `color` replaces the fire ramp. |
| `count`, `rate`, `speed`, `throttle` | Emission and motion. |
| `dur`, `delay`, `timeScale`, `at`, `prewarm`, `seed` | Timing. `at` starts that many seconds in. |
| `follow`, `vel`, `inherit` | Movement. |
| `light`, `mark`, `debris`, `wave`, `screen`, `smoke`, `embers` | `false` drops that layer, a number scales it. |
| `surface`, `priority`, `onEnd`, `onHit`, `impact` | `impact: false` or another effect name for what a bolt leaves on arrival. |

`fx.attach(name, target, { socket, offset, dir, keep })` follows an Object3D or Figure. `dir` is local. Aimed effects (thrust, muzzle flash, steam) leave along the socket's +z.

Handle: `name alive age dur pos done`, `set(opts)`, `stop(fadeS)`, `kill()`, `seek(t)`, `hit(pos, strength)`.

Other calls: `load`, `trim`, `list`, `has`, `info`, `define`, `alias`, `clear({ keep })`, `setGround`, `setWind`, `setLighting`, `setTimeScale`, `reseed`, `schedule`, `seek`, `stats`, `dispose`.

## Weather

`fx.weather(kind, k, { blendS, color, wind, area, pos, splashes, shelter, density })`. `k = 0` ends one kind and `'clear'` ends all. `shelter` is up to four `[x0,y0,z0,x1,y1,z1]` boxes. `fx.weatherState` reports `{ kind, k, rain, snow, dust, ash, fog, kinds }`.

## Helpers

```js
fx.burst(pos, { count: 20, color: [1, 0.5, 0.2], speed: 6 });
fx.puff(pos, { size: 0.8, color: [0.4, 0.4, 0.4] });
fx.emit({ pos, vel: [0, 2, 0], life: 1, size: [0.1, 0], sprite: 'mote' });
fx.flash(pos, [1, 0.6, 0.3], 20, 10, 0.2);
fx.mark('scorch', { pos, normal: [0, 1, 0], size: 3, heat: 1 });
fx.telegraph({ pos, shape: 'cone', length: 6, angle: 1.2, dir: [0, 0, 1], dur: 1.5, style: 'danger' });
fx.screen('shockwave', 1, { pos });
```

- Marks: `scorch blaster_scorch bullet_hole bullet_hole_metal bullet_hole_wood crack footprint footprint_snow blood frost wet soot`.
- Telegraphs: shapes `circle ring cone line rect`, styles `danger ally objective arcane tech`. Pass `progress` to drive the fill, or an `id` and call it every frame it should show. `snap: false` keeps the given height.
- Screen: `exposure flash shockwave frost water heat glitch desaturate vignette shake`. All obey `engine.comfort`. Each has its own channel in the engine's post chain and leaves `engine.post` alone. `blood: 0` at install turns blood off for the whole game.

### One-frame drawing

For games that redraw markers every frame. Call before `engine.update(dt)`.

```js
fx.draw.glow(pos, 0.5, [1, 0.8, 0.4]);
fx.draw.ring(pos, 2, [0.3, 0.7, 1], { normal: [0, 0, 1] });
fx.draw.line(a, b, [1, 0.2, 0.1], { width: 0.03 });
fx.draw.area({ pos, shape: 'circle', radius: 3, progress: 0.4 });
// also sprite, beam, path, bolt, orb
```

## Materials

`engine.material(family, params)`, then `material.userData.kit.set(name, value)`.

| Family | Params |
| --- | --- |
| `hologram` | `color map intensity opacity scanlines flicker glitch reveal range` |
| `shield` | `color intensity opacity pattern ('hex' 'grid' 'noise' 'none') cells rim hitScale`; `kit.hit(worldPos, k)` |
| `dissolve` | `amount edge edgeColor edgeWidth noiseScale direction range style ('burn' 'digital' 'frost') base` plus standard params |
| `particle` | `map` or `flipbook`, `color intensity opacity additive lit soft` |
| `distort` | `strength scale speed mask` |

`const h = fx.apply(object, 'dissolve', { style: 'burn' }); h.set('amount', 0.5); h.restore();`

## Your own effects

```js
fx.define('witchfire', { extends: 'campfire', color: [0.3, 1, 0.4], scale: 1.3, patch: { light: { intensity: 10 } } });
fx.define('my_burst', { dur: 1.5, layers: [
  { flipbook: 'smoke_puff', count: 6, life: [1, 1.6], size: [0.5, 1.8], speed: [1, 3], spread: 3, drag: 2, color: [0.5, 0.45, 0.4], opacity: 0.6 },
  { sprite: 'spark', count: 30, life: [0.3, 0.8], size: [0.03, 0.01], speed: [4, 10], spread: 1.2, gravity: 9.8, stretch: 0.04, collide: 'bounce', temp: 0.9, ramp: 'spark', gain: 3 },
  { type: 'light', color: [1, 0.6, 0.3], intensity: 40, range: 8, life: 0.3 },
] });
```

Most numbers accept `[min, max]`. `size` is `[start, end]` radius in metres.

Sprite layer fields:
- emission: `count rate perMetre delay until repeat every stagger hold curve gust`
- placement: `shape` (`point sphere shell hemi disc ring box line span`), `radius box tall length offset even`
- motion: `speed spread axis radial rise vel gravity drag wind turb turbF coherent orbit pull inherit local collide` (`bounce die stick slide`) `bounce`
- look: `book` (or `flipbook`, `sprite`), `life size sizeVar grow aspect opacity fadeIn fadeOut color color1 colors vary gain hot additive lit temp temp1 ramp heat cool glow erode flicker`
- frames and facing: `from till warp fps face` (`camera upright stretch flat axis`) `rot spin stretch len soft bias`
- extras: `sub: { trail, emit, hit, death, chance }`, `shadow`, `group`, `min` and `max` (detail level 0..4), `id`, `tint`

Other layer types: `light debris mark spawn screen wave distort streaks bolt beam ribbon shape call`. See `layers.js` for their fields and `recipes/` for examples.

Sprites in `core`: `glow halo dot mote spark streak bolt ring shock glint flare burst burst2 flash muzzle drop bubble flake bokeh chip shard grit leaf pixel crackle crackle2 ripple crown ray swirl mist ember coals rune0..3`.

## Light, depth and embedding

fx reads `engine.env` and `engine.lightAt`, casts lights through `engine.impl.addLight` or `engine.flash`, and sends screen effects to `engine.impl.post`.

In a host renderer:

```js
const engine = await attachEngine({ renderer, scene, camera, tier: 'high' });
const fx = await install(engine, { load: ['combat'] });
// each frame, before renderer.render(scene, camera):
engine.update(dt);
```

fx reads the host's lights and copies scene depth and colour itself on the tiers that use them. To supply your own, call `fx.setDepth(texture, { near, far, reversed, linear })` or `fx.setSceneBuffers({ depth, color })`. `depth: false` turns copying off. Override lighting with `fx.setLighting({ sunDir, sunColor, sunIntensity, sky, ground, fogColor, fogDensity, exposure })`.

Only the `gl` backend draws so far. Pass `gpu: { require: ['fx'] }` to `createEngine` to stay on it. If a `gpu` engine falls back to `gl`, fx moves over with its live effects and your handles stay valid.

## Capture

Under `engine.fixedStep` the simulation is deterministic. `fx.schedule(t, name, opts)` and `fx.seek(t)` rebuild any moment; use `'weather:rain'` for weather. `tools/fx/capture.mjs` renders stills, strips and video of the test range.

## Effects built so far

Every other name in `catalog.js` is accepted and plays the nearest built effect. `fx.info(name).ready` tells which.

- fire: `campfire`, `torch`
- smoke: `smoke_column`, `smoke`, `smoke_puff`, `steam_vent`
- dust: `dust_burst`
- blasts: `explosion`, `explosion_small`, `explosion_large`, `explosion_air`, `shockwave`
- weapons: `blaster_impact`, `tracer`, `sparks`, `impact_metal`, `impact_stone`, `muzzle_flash`
- energy: `blaster_bolt`, `lightning`, `arc`, `energy_beam`, `laser`, `energy_burst`, `flash`, `energy_ring`
- magic: `shock_bolt`, `portal`, `runes`, `heal`, `frost_impact`
- tech: `force_field`, `shield_hit`
- space: `thrust`, `thrust_ion`, `thrust_rocket`
- weather: `rain`, `drizzle`, `storm`, `snow`, `blizzard`, `ash`, `ember_storm`, `firefly_field`, `motes`
- gameplay: `telegraph`, `marker`, `zone`

## Assets

`tools/fx/fetch.mjs --list` shows flipbooks and sizes. `--set fire|smoke|combat|scifi|magic|weather` picks a group. Rebuild offline with `python3 py/fx/build.py [ids] --preview`.
