# render: the kit engine and its WebGL2 backend

`createEngine` gives a game a complete frame: HDR lighting with many lights, cascaded and local shadows, bounce light, reflection probes, fog and volumetrics, temporal antialiasing, metered exposure, ACES tone mapping and grading. `attachEngine` embeds kit modules in a renderer a game already has.

## Quick start

```js
import { createEngine } from './kit/core/engine.js';
import * as THREE from './kit/three.js';

const engine = await createEngine({ canvas: document.querySelector('canvas'), tier: 'auto', modules: [] });
const fit = () => engine.resize(innerWidth, innerHeight, Math.min(devicePixelRatio, 2));
addEventListener('resize', fit); fit();

engine.setEnvironment({ preset: 'golden', bounds: [-20, 0, -20, 20, 10, 20], sun: { dir: [-0.8, 0.3, 0.2] } });
engine.setLook('filmic');

const floor = new THREE.Mesh(new THREE.BoxGeometry(40, 0.2, 40), engine.material('standard', { color: [0.3, 0.28, 0.25], roughness: 0.8 }));
floor.position.y = -0.1; floor.receiveShadow = true;
const crate = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), engine.material('standard', { color: '#8a6a48' }));
crate.position.y = 0.5; crate.castShadow = true;
engine.scene.add(floor, crate);

const lamp = engine.addLight({ type: 'spot', pos: [2, 4, 2], target: [0, 0, 0], temp: 3000, intensity: 60, angle: 0.5, shadow: true });
engine.camera.position.set(4, 2, 6); engine.camera.lookAt(0, 0.5, 0);
await engine.prepare();               // solves bounce light, captures reflections, compiles shaders

let last = performance.now();
requestAnimationFrame(function loop(now) { requestAnimationFrame(loop); const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now; engine.render(dt); });
```

Conventions: metres, +y up, seconds, radians. Colours are linear `[r,g,b]`; a number (`0xffcc88`) or `'#ffcc88'` is read as sRGB; `{ kelvin: 3200 }` or a `temp` field gives a colour temperature. Vectors are `[x,y,z]` or `Vector3`, boxes `[x0,y0,z0,x1,y1,z1]` or `Box3`. Light units are three.js units (radiance = albedo * E / PI): daylight sun 4–7, a room lamp 5–20, a street light 20–100. Every descriptor field is optional and unknown fields are ignored.

Install with `node tests/book-kit/tools/install.mjs <slug> --modules cast,fx` (section 13). Imports here assume a script in the game's `js/` folder. Coming from three.js r170, read `MIGRATION.md`.

Set `castShadow` on meshes that should cast. In full mode every lit surface receives shadows; opt out with `receiveShadow: false` in the material params or `object.userData.kit = { receiveShadow: false }`.

## 1. Creating an engine

```js
import { createEngine, attachEngine } from './kit/core/engine.js';
const engine = await createEngine({ canvas, tier: 'auto', backend: 'auto' });
engine.resize(innerWidth, innerHeight, devicePixelRatio);
engine.setEnvironment({ preset: 'day' });
engine.setLook('filmic');
// each frame
engine.render(dt);
```

### `createEngine(o)` — the kit owns the frame
| option | default | meaning |
| --- | --- | --- |
| `canvas` | new canvas | |
| `tier` | `'auto'` | `min low medium high ultra`, the aliases in `core/quality.js`, or `'auto'`. `?tier=` overrides. |
| `backend` | `'auto'` | `'auto' 'gl' 'gpu'`. `?gfx=webgl|webgpu|auto` overrides. |
| `modules` | | Kit modules the game uses, e.g. `['cast', 'fx']`. `auto` picks WebGPU only when all of them are ready there; without it `auto` stays on `gl`. |
| `fixedStep` | false | Deterministic: no governor, no wall clock, synchronous exposure, every shadow refreshed. |
| `seed`, `comfort`, `base`, `rev` | | As in the contract. `comfort = { shake, flash, motion, dof }`, each 0..1. |
| `scene`, `camera` | new | |
| `env`, `look` | `'default'`, `'neutral'` | Initial descriptors. |
| `governor` | true when tier is `'auto'` | `true`, `false` or `{ minTier, targetFps, dropTier, onDrop(next, apply) }`. With `onDrop` the host decides when to call `apply()`, e.g. between scenes. |
| `features` | {} | Per-feature overrides, e.g. `{ taa: false, ssr: false, dof: false, vol: false, ao: false, gi: false, motionBlur: true, ssgi: true }`. `true` turns on a feature the tier leaves off, in a cheap form on `min` and `low`. `?off=taa,ssr` and `?on=dof` override. |
| `scale` | 1 | Render scale multiplier. Change it live with `engine.setScale(k)`. |
| `lightFade` | true | Lights near the budget cut-off fade instead of popping. |
| `expose` | under `fixedStep` or `?trailer` | Sets `globalThis.__KIT__ = engine`. |
| `adoptLights` | true | Native `THREE.PointLight`/`SpotLight` in the scene are drawn through the clusters. |
| `autoLit` | true | Every built-in lit material in the scene receives kit lighting. |
| `alpha`, `antialias`, `preserveDrawingBuffer`, `powerPreference` | | Passed to the renderer. |
| `replaceCanvas(old)` | | Returns a fresh canvas when a failed WebGPU start consumed the old one. Default: swap in a clone. `id`, classes and `data-*` are kept. |
| `onFallback(reason, next, old)` | | Called when the gpu backend gives up at runtime. See section 12. |
| `onContextLost()`, `onContextRestored()` | | |
| `onTier(q)` | | Called after the governor changes tier. |

`createEngineSync(o)` from `render/index.js` builds the gl engine synchronously for hosts that construct renderers in a constructor.

### `attachEngine(o)` — embedded in a host `WebGLRenderer`
`{ renderer, scene, camera, tier, comfort, fixedStep, seed, base, rev, lighting: 'host'|'kit', post: false, depth, adoptLights, features }`. See section 10.

### Added to `Engine`
Thin forwarders, safe on any backend (they return an inert handle when unsupported):
`setEnvironment(desc, seconds)`, `updateEnvironment(partial)`, `setLook(desc, seconds)`, `updateLook(partial, seconds)`, `addLight(desc)`, `addProbe(desc)`, `addVolume(desc)`, `addReflector(desc)`, `setIrradiance(vol)`, `lightObject(obj, opts)`, `setSubject(target, opts)`, `setFocus(desc)`, `group(name, opts)`, `setScale(k)`, `scale`, `setCutaway(desc)`, `setCharacterLight(desc)`, `view(desc)`, `trackMotion(obj, opts)`, `post` (live channel object), `pulse(name, amount, seconds)`, `addPass(desc)`, `prepare(root)`, `cut()`, `clearScene()`, `stats()`, `capture(type, opts)`, `on(event, fn)`, `emit(event, data)`.

Events: `tier`, `resize`, `environment`, `look`, `group`, `contextlost`, `contextrestored`, `fallback`, `dispose`.

`engine.env` keeps its fields and gains: `exposureNow` (multiplier applied this frame, read only), `exposureSteady` (one value per environment, read only), `rain` 0..1, `cloud` 0..1, `dust`, `glow` (gain on all emission of lit materials), `timeOfDay`, `sh` (Float32Array(12) ambient irradiance, read only), `groundY`. Writing `sunDir`, `sunColor`, `sunIntensity`, `sky`, `ground`, `fogColor`, `fogDensity`, `wind`, `wet`, `snow`, `indoor` directly keeps working and takes effect next frame. `env.exposure` stays an input multiplier.

### Time
`engine.time` is the world clock. `engine.timeScale = 0` freezes it (flicker, flashes, wind, `kitTime()` and every system's `update`) while the camera, exposure, look fades and post keep running on `engine.realTime`. `engine.update(dt)` advances without drawing; after more than 8 updates without a frame, temporal history is dropped.

## 2. `engine.impl`

Callers outside the backends should prefer the `Engine` forwarders. Backends implement:

| member | |
| --- | --- |
| `resize(w, h, dpr)` | CSS pixels and device pixel ratio. |
| `render(dt)` | Draws one frame. |
| `update(dt, realDt = dt)` | Advances backend state. `dt` is world time, `realDt` unscaled. Called by `engine.update`. |
| `setScale(k)`, `scale` | Live render scale, 0.25–2. |
| `setFeatures(partial)` | Changes feature overrides live. |
| `setTier(q)` | |
| `setEnvironment(desc, seconds=0)` | Replaces the environment. Returns the resolved descriptor. `seconds` crossfades its look; the lighting itself switches at once. |
| `updateEnvironment(partial, seconds=0)` | Merges into the current one. |
| `setLook(desc, seconds=0)` | Preset name or descriptor. |
| `updateLook(partial, seconds=0)` | |
| `addLight(desc) -> LightHandle` | |
| `lights()` | Live handles. |
| `flash(pos, color, intensity, range, life)` | Pooled transient light, scaled by `comfort.flash`. |
| `lightsNear(pos, max=4)` | `[{ pos, color, intensity, range, handle }]`, strongest first. |
| `addProbe(desc) -> { enabled, refresh(), remove() }` | |
| `addVolume(desc) -> { enabled, set(partial), remove() }` | |
| `addReflector(desc) -> { enabled, strength, remove() }` | |
| `setIrradiance(volume|array|null)` | Installs an irradiance volume (section 6). Of several, the one at the camera is drawn. |
| `bakeIrradiance({ bounds, probes, rays, bounces, bounce, sky, saturation }) -> Promise<volume>` | Runtime solve for scenes without a bake. |
| `sampleLight(pos, out)` | Fallback behind `engine.lightAt` when `engine.light` is null. `sun` comes from the shadow cascades (read back a few frames late, on demand) or the volume. |
| `lightObject(obj, { sample, offset, auto }) -> { sample, set(sample), remove() }` | |
| `setSunMask({ texture, matrix, strength }|null)` | Cloud shadows: world-to-uv matrix, red channel multiplies the sun. |
| `prepare(root=scene) -> Promise` | Warms shaders, solves irradiance if asked, captures probes. |
| `invalidate({ shadowsOnly })` | Scene changed a lot: refresh shadows, probes, auto irradiance. |
| `clearScene()` | Removes all lights, probes, volumes, reflectors and the irradiance volume. |
| `cut()` | Camera cut: drops temporal history and snaps exposure. |
| `setSubject(target|null, { weight, radius })` | Vector3, Object3D, Figure or array. Biases exposure metering. |
| `setFocus({ distance, target, aperture, strength, depth, near, far }|number|null)` | Depth of field (section 8). |
| `setCutaway(desc|null)` | Opens a hole through occluders between camera and target (section 11). |
| `setCharacterLight({ fill, rim, closeUp, limit, dir }|null)` | Live override of `look.character`, cheap per frame. `dir` is in view space. |
| `view(desc) -> { texture, camera, render(), resize(w,h), dispose() }` | Second camera into a texture (section 11). |
| `trackMotion(obj, { keep, reactive }) -> { remove() }` | Per-object motion vectors (section 11). |
| `post` | Live full-screen channels (section 8). Also callable: `impl.post(state)` sets a second layer owned by an effects module. |
| `fadeTo(channel, value, seconds)` | Eases a channel. |
| `shake(amount, seconds)` | Camera shake, scaled by `comfort.shake`. |
| `pulse(channel, amount, seconds, color)` | One-shot on a post channel. |
| `addPass(desc) -> { enabled, uniforms, set(name, value), supported, remove() }` | |
| `buffers()`, `sceneBuffers()` | `{ color, depth, width, height, near, far, linear }` or null. Copies of the opaque scene. |
| `setHostBuffers({ depth, color, near, far, width, height })` | Embedded mode. |
| `exposure`, `getExposure()` | Applied multiplier. |
| `environment`, `look` | Resolved descriptors. |
| `capture(type='image/jpeg', { quality, settle }) -> string|Promise<string>` | Data URL. Always `await` it. |
| `readPixels({ settle }) -> Promise<{ data: Uint8Array, width, height }>` | RGBA8, top row first. `capture('raw')` is the same. Under `fixedStep`, `settle: 0` returns the frame just drawn unless the camera or engine state changed since. |
| `stats()` | `{ backend, tier, width, height, scale, fps, cpuMs, frameMs, calls, tris, shadowCalls, totalCalls, lights, totalLights, droppedLights, shadowedLights, cascades, probes, programs, textures, geometries, texMB, targetMB, geoMB, exposure, ev, hdr, giMs, gpu }`. `calls` and `tris` cover the scene and reflection passes; `totalCalls` adds shadow passes. |
| `memory` | `{ track(key, bytes), untrack(key), report() }`. Modules may report their own GPU bytes. |
| `features` | Resolved feature table for this tier. |
| `debug(view|null)` | `'albedo' 'normal' 'rough' 'light' 'indirect' 'ao' 'shadow' 'cascades' 'clusters'`. Also `?kitdebug=ao`. |
| `dispose()` | |
| gl only | `lit(material, hooks)`, `shader(params)`, `uniforms`, `adopt(root)`. |

## 3. Environment descriptor

`setEnvironment('golden')` or `setEnvironment({ preset: 'golden', fog: { density: 0.004 } })`.

```js
{
  preset: 'day',            // 'default' 'day' 'golden' 'dusk' 'overcast' 'night' 'studio' 'interior' 'space'
  indoor: false,
  bounds: [x0,y0,z0,x1,y1,z1],   // play area: fixes interior shadows, irradiance and auto probes
  groundY: 0,
  sun: { dir: [x,y,z] /* toward the sun */, color, temp, intensity, shadow: true, softness: 1, strength: 1,
         range: 80 /* m of cascaded shadow */, cascades, angularRadius: 0.0047 } | false,
  sun2: { dir, color, intensity } | null,     // second, unshadowed sun or moon
  sky: 'clear' | 'hazy' | 'overcast' | 'golden' | 'dawn' | 'dusk' | 'night' | 'moonlit' | 'storm' | 'space' | 'studio' | 'none' | color | {
    type, zenith, horizon, ground, intensity, clouds: 0..1, glow, sunDisc: true, stars, backgroundIntensity,
    // supplied by nature or light:
    texture,                // equirect or cube THREE.Texture in linear HDR, sun disc excluded
    data: { width, height, rgb: Float32Array },   // same, on the CPU; row 0 is straight up
    object,                 // Object3D drawn as the visible sky instead of the engine dome
    sh,                     // Float32Array(12) irradiance; derived from the texture when absent
    rotation: 0,            // radians about +y
  },
  hdri: 'path/x.hdr' | 'path/x.bin' | { src | data | texture, rotation: 'auto'|radians, intensity, background: !indoor,
        backgroundIntensity: 1, extractSun: true, normalize: true, sun: 1 /* gain on the extracted sun */,
        ground: [r,g,b] | false /* albedo replacing the lower half of sky-only captures */ },
  background: 'sky' | color | null,   // null leaves scene.background alone
  ambient: { sky, ground, intensity: 1, fill: 0 },   // irradiance up and down; overrides the sky's
  reflections: { intensity: 1, auto: true, normalize: 1 },
  gi: 'auto' | false | { intensity, bounce, sky, saturation: 0.75, bounds, probes, rays } | volume,   // 'auto' in the outdoor and interior presets, otherwise off
  fog: density | false | { color, density /* per metre */, height, falloff /* per metre */, start, max: 0.95,
        sun: 1 /* in-scatter toward the sun */, aerial: 1 /* 0 flat colour .. 1 sky-tinted */ },
  volumetric: density | bool | { density, anisotropy: 0.6, sun: 1, lights: 1, ambient: 0.25, color, noise: 0.3,
        distance: 60, height, falloff, extinction, near, raw: false },
  wind: [x,y,z], wet: 0, snow: 0, rain: 0, dust: 0, glow: 1,
  exposure: 0,              // stops added to the look's exposure
  look: 'warm' | { ... },   // optional look applied with it
  lights: [], probes: [], volumes: [], reflectors: [],   // owned by this environment, removed with it
}
```

Equirect convention for `data` and textures: `u = atan(d.z, d.x) / 2PI + 0.5`, `v = asin(d.y) / PI + 0.5` with v = 1 up (three.js `equirectUv`). In `data` row 0 is the top.

HDRIs: a Radiance `.hdr` works directly. The sun is cut out and becomes the directional light; any of `sun.dir`, `sun.color`, `sun.intensity` you give wins, and `rotation: 'auto'` turns the panorama to match your `dir`. `normalize` scales the sky to an upward irradiance of 1.4. Give `gi: 'auto'` with a bare `hdri` to get bounce light.

Volumetric density: 0.002–0.006 outdoors, 0.01–0.03 indoors. Above 0.006 outdoors and 0.03 indoors only a third of the excess counts, and in-scatter rolls off, so haze does not veil the picture. `raw: true` disables the first limit.

Indoors (`indoor: true` with `bounds` and `gi: 'auto'`), daylight through openings is boosted by the solver, exposure adapts almost fully, and the world outside the windows is held at 0.6 (`INDOOR` in `core/envstate.js`). Start without extra gains. Fog without a colour takes the colour of the room's light.

HDRI pack: kit pack, `meta: { kind:'hdri', v:1, width, height, sun:{dir,color,intensity}|null, sh:[12], scale }`, arrays `rgbe` u8x4 (sun removed) and optionally a larger background.

`nature` drives a changing sky by passing its flat sky state (`{ source: 'nature', sunDir, sunColor, sunIntensity, envMap, sh, fog, exposure, cloudShadow }`) to `setEnvironment`; it is merged in place and its `exposure` anchors metering. Writing `engine.env` each frame and calling `updateEnvironment({ sky: { texture, sh } })` a few times a second works too.

## 4. Lights

```js
const lamp = engine.addLight({
  type: 'point',            // 'point' 'spot' 'tube' 'area'
  pos: [0, 2.5, 0],
  dir: [0, -1, 0],          // direction the light travels; or target: [x,y,z]
  color: [1, 0.8, 0.6], temp: 2700,   // temp is partly adapted, as the eye sees it
  intensity: 10,            // candela-like, as THREE.PointLight; radiance for area lights unless units: 'candela'
  range: 12,                // metres; derived from intensity when absent
  radius: 0.05,             // source radius, softens highlights and shadows
  angle: 0.6, penumbra: 0.4,          // spot half angle, as THREE.SpotLight
  length: 1.2, axis: [1,0,0],         // tube, or to: [x,y,z]
  size: [1, 0.5],                     // area (width, height), facing dir
  decay: 2,
  shadow: false,            // true | 'static' (redrawn only when moved) | 'down' (one downward map)
  baked: false,             // direct diffuse is in the bake: only specular on baked surfaces
  specular: 1, diffuse: 1, volumetric: 1, bounce: 1,
  priority: 1,
  only: null,               // 'chars' | 'world'
  flicker: null,            // 'fire' 'candle' 'fluorescent' 'pulse' | amount | (t) => k
  follow: null, offset: [0,0,0],      // Object3D to track
  group: 'hall',            // optional, see section 11
  id: '',
});
```

Handle: live fields `position` (Vector3), `direction` (Vector3), `color` (Color), `intensity`, `range`, `enabled`, `desc`, plus `set(partial)`, `lookAt(v)`, `remove()`. Mutate fields freely every frame.

Budget of lights drawn per frame: min 4, low 16, medium 32, high 64, ultra 128. Per cluster: 4, 4, 8, 12, 16. The most important in view win and those near the cut-off fade; no shader recompiles. Registering 1,200 lights costs about 0.3 ms per frame. Lights beyond the budget are not drawn. Shadowed local lights: 0, 1, 2, 4, 6.

## 5. Probes, reflectors, volumes

- `addProbe({ pos, box, radius, blend: 0.5, intensity: 1, priority: 0, project, data | texture })`. Without `data` it is captured from the scene. `box` enables box projection. Indoors with `reflections.auto`, one probe fills `bounds`.
- `addReflector({ y } | { pos, normal, size } | { mesh }, strength: 1, distortion: 1, blur: 1, stretch: 1, tolerance: 0.15, priority)`. One plane is live per frame. `stretch: 3` gives the long vertical smear of wet asphalt.
- `addVolume({ type: 'fog', box | { pos, size } | { pos, radius }, density, color, emissive, noise, falloff })`
- `addVolume({ type: 'shaft', pos, dir | target, length, size: [w,h] | radius, color, intensity, softness, spread, round, sun: false })`. The four nearest fog volumes and shafts are drawn.

## 6. Irradiance volume and baked light

### Volume (`setIrradiance`, or `env.gi`)
```js
{ min: [x,y,z],            // position of probe (0,0,0)
  step: [x,y,z],           // metres between probes
  dims: [nx,ny,nz],
  sh: Float32Array(n*12),  // core/lighting.js layout; index = x + nx*(y + ny*z)
  vis: Float32Array(n)?,   // sky visibility 0..1
  sun: Float32Array(n)?,   // sun visibility 0..1
  intensity: 1, fade: 1,   // fade: metres over which it blends to ambient outside
  margin: 0 }              // metres outside over which edge values hold before fading
```
`core/irradiance.js` has `makeVolume`, `sampleVolume(vol, x,y,z, out)`, `solveIrradiance(root, opts)`.

### Baked surface light
Pass `bake` in the params of any family. Families forward it untouched to `lit()` (gl) or the gpu equivalent.

```js
engine.material('surface', { ..., bake: {
  map,                 // Texture. rgb = irradiance E
  dirMap,              // optional Texture. rgb = dominant world direction, d*0.5+0.5, |d| = directionality; a = sun visibility
  encoding: 'log',     // 'linear' E=c*scale | 'sqrt' E=c*c*scale | 'log' E=(exp2(c*14)-1)/256*scale | 'rgbm' E=c*a*scale
  scale: 1,
  channel: 1,          // uv set: attribute 'uv1' (or 'uv2', 'uv3')
  vertex: false,       // true: attributes `bakeLight` vec4 (E.rgb linear, sun vis) and optional `bakeDir` vec3
  hasSun: false,       // dirMap.a / bakeLight.a holds sun visibility
  sunMap,              // optional Texture, r = sun visibility
  intensity: 1,        // live gain; kit.set('bakeIntensity', v)
  ao: 0.5,             // how much material AO still applies
}})
```
A plain `material.lightMap` also works (three.js units). `light`: if you need another encoding, name it in your api.md and I will add it; in gl you can also fill `s.bakeE`, `s.bakeD`, `s.sunVis` in a hook.

On baked surfaces the bake replaces indirect diffuse, `baked` lights add specular only (masked by the bake), and reflections are normalised by the baked level.

### Object and material hints (`userData`)
`object.userData.kit = { character, dynamic, noShadow, receiveShadow, shadowOnly, noReflect, noGI, noProbe, cutaway, motion, reactive }`. Hints are inherited and read on first draw; call `impl.invalidate()` after changing them.
`material.userData.avg` = mean linear albedo `[r,g,b]`, `material.userData.kitSkip = true` opts out of auto lighting. Families should set `avg` and, for emitters, `material.userData.emit = [r,g,b]`.

## 7. Materials and GLSL lighting (gl)

Built-in families: `standard`, `unlit`, `emissive`. `standard` takes the `MeshStandardMaterial`/`MeshPhysicalMaterial` fields plus `bake`, `translucency` (or `sss`), `thickness`, `wrap`, `ormMap`, `double`, `avg`, `character`, `receiveShadow`, `cutaway` and the per-vertex options below. Unknown params are ignored. `unlit` and `emissive` take `color`, `intensity`, `map`, `opacity`, `vertexColors`. `color` arrays are linear.

Every kit material has `material.userData.kit = { set(name, value), get(name), setLight(sample|null), setBake(bake|null), uniforms, dispose() }`.

### Per-vertex surface values
For geometry merged into one draw call:
```js
geometry.setAttribute('kitPbr', new THREE.BufferAttribute(data, 4)); // roughness, metalness, emission, occlusion (0 = open)
engine.material('standard', { vertexColors: true, vertexPbr: true });  // or { emissive: 4, roughness: 1, metalness: 1, keep: 1 }
engine.material('standard', { vertexColors: true, vertexEmissive: 4 }); // whole mesh glows in its vertex colour
engine.material('standard', { vertexColors: true, vertexAO: true });    // alpha of a vec4 colour is occlusion
```
Emission is albedo times the value. `keep` is the share of albedo left under emission. A 3-component `kitPbr` works too. `kit.set('vertexEmissive', gain)` changes the gain live.

### Recommended: extend a lit material
```js
import { lit } from '../../render/gl/lighting.js';   // or engine.impl.lit

const m = lit(engine, { color: 0xffffff, roughness: 0.5, map }, {   // or an existing MeshStandardMaterial
  key: 'skin1',                 // unique per distinct GLSL; variants share programs by key
  defines: { SKIN_HI: 1 },
  uniforms: { uTint: { value: new THREE.Color() } },
  params: { tint: 'uTint' },    // exposes kit.set('tint', v)
  vertexPars: `varying vec2 vUv2;`,
  vertex: `transformed += objectNormal * 0.01;`,   // object space, after skinning; also runs in the shadow pass
  world: `worldPosition.xyz += kitWind() * 0.1;`,  // world space; also runs in the shadow pass
  pars: `uniform vec3 uTint; varying vec2 vUv2;`,
  surface: `s.albedo *= uTint; s.rough = 0.4; s.ao = cav;`,
  direct: `...`,                // optional, replaces the BRDF per light
  indirect: `...`,              // optional, replaces indirect shading
  output: `...`,                // optional, before fog: inout vec3 color, float alpha
  shadowPars, shadow: `if (a < 0.5) discard;`,     // optional alpha for shadows
  samplers: 4,                  // how many samplers your code adds
  depth: `P -= s.V * 0.01;`,    // optional: move the shaded and depth-tested point (parallax)
  character: true, backLight: true, reflections: true, scene: false, fog: true,
  dither: false,                // s.alpha becomes hashed coverage
  castShadow: true, cutaway: false,   // cutaway: true opts in, false opts out
  assist: true,                 // false: the family applies its own character fill and rim
  bake: params.bake,
});
```
All hook bodies are GLSL statements. Hook order: three's maps → `surface` → lights (`direct`) → `indirect` → `output` → fog.

In scope: `surface(inout KitSurface s)`, `direct(KitSurface s, KitLight l, inout vec3 diffuse, inout vec3 specular)`, `indirect(KitSurface s, KitIndirect i, inout vec3 diffuse, inout vec3 specular)`, `output(KitSurface s, inout vec3 color, inout float alpha)`. To keep the default and add to it, call `kitBRDF(s, l, diffuse, specular);` or `kitAmbient(s, i, diffuse, specular);` first. `vKitUv` (uv0), `vKitWorld` and `vKitLocal` are available when `varyings: true` or any hook is given.

### Full custom shader
```js
import { kitShader } from '../../render/gl/lighting.js';
kitShader(engine, { vertexShader, fragmentShader, uniforms, defines, scene: true, lights: true, cutaway: false, ...ShaderMaterialParams });
```
The library is prepended to both stages. Output linear HDR to `gl_FragColor`. In the vertex stage only uniforms, `kitIrradiance`, `kitSunDir/Color`, `kitTime`, `kitWind` and unshadowed lights are available.

### GLSL library (world space, linear HDR)
```glsl
struct KitSurface { vec3 P, N, Ng, V;   // position, shading normal, geometric normal, direction to camera
  vec3 albedo; float rough, metal, ao, alpha; float specular;  // specular: dielectric F0 scale, 1 = 0.04
  vec3 emissive; float sunVis;          // multiply sun (POM self-shadow, baked visibility)
  float thickness;                      // 0 thin .. 1 thick, for transmission
  vec3 bakeE, bakeD; float baked;       // baked irradiance, dominant direction, 0/1
  vec4 custom0, custom1; };             // yours
struct KitLight { vec3 L; vec3 color;   // color = irradiance after attenuation and shadow
  vec3 unshadowed; float shadow; float dist, radius;
  float diffuse, specular;              // weights; diffuse is 0 for baked lights on baked surfaces
  int type; };                          // KIT_SUN KIT_POINT KIT_SPOT KIT_AREA KIT_KEY
struct KitIndirect { vec3 E; vec3 radiance; vec3 R; vec3 dir; float ao; float specOcc; };

// environment
float kitTime(); vec3 kitWind(); float kitWet(); float kitSnow(); float kitRain();
float kitExposure();                    // applied exposure; 0.18/kitExposure() is middle grey
vec3 kitSunDir(); vec3 kitSunColor();   // toward the sun; irradiance
float kitNoise();                       // per-pixel noise, animated under TAA
vec2 kitScreenUv();                     // (0,0) bottom left
float kitGlow();                        // env.glow
float kitCutaway(vec3 P);               // 1 visible .. 0 cut
void kitApplyCutaway(vec3 P);           // discards; lit() calls it for you, kitShader must call it

// direct
float kitSunShadow(vec3 P, vec3 N);
KitLight kitSun(vec3 P, vec3 N);
int kitLightCount(vec3 P);              // local lights near P, including per-object keys
bool kitGetLight(int i, vec3 P, vec3 N, out KitLight l);   // false when negligible
vec3 kitLightSum(vec3 P);               // cheap unshadowed sum for particles

// indirect
vec3 kitIrradiance(vec3 P, vec3 N);     // per-object sample, volume, or sky
float kitSkyVis(vec3 P);
vec3 kitEnv(vec3 R, float rough);       // sky only
vec3 kitReflection(vec3 P, vec3 R, float rough);           // box-projected probes over sky
vec4 kitPlanarReflection(vec3 P, vec3 N, float rough);     // a = weight
KitIndirect kitGatherIndirect(KitSurface s);

// shading
void kitBRDF(KitSurface s, KitLight l, inout vec3 diffuse, inout vec3 specular);
void kitAmbient(KitSurface s, KitIndirect i, inout vec3 diffuse, inout vec3 specular);
vec3 kitShade(KitSurface s);            // whole loop, no fog
void kitShadeSplit(KitSurface s, out vec3 diffuse, out vec3 specular);
void kitBeginSurface(KitSurface s);     // before evaluating lights yourself
KitSurface kitSurface(vec3 P, vec3 N, vec3 albedo, float rough, float metal);
vec3 kitEnvBRDF(vec3 f0, float rough, float NoV);
float kitD_GGX(float NoH, float a); float kitV_Smith(float NoV, float NoL, float a); vec3 kitF_Schlick(vec3 f0, float VoH);
vec3 kitSH(vec3 c0, vec3 cx, vec3 cy, vec3 cz, vec3 n);

// atmosphere and output
vec4 kitFog(vec3 P);                    // rgb in-scattered, a opacity
vec3 kitApplyFog(vec3 c, vec3 P);
vec4 kitFinish(vec3 c, float alpha, vec3 P);   // fog + output transform; use in kitShader

// scene (materials created with scene: true; drawn after opaques)
bool kitHasScene(); float kitSceneDepth(vec2 uv);   // linear view depth, metres
vec3 kitSceneColor(vec2 uv, float lod); float kitViewDepth(vec3 P);
```
Defines available: `KIT_Q` 0..4 (tier), `KIT_HOST` (embedded, host lighting), `KIT_SHADOWS`, `KIT_TAA`, `KIT_BAKED`, `KIT_CHAR`, `KIT_CUT`, `KIT_SHADOWPASS`.

Samplers: the engine takes 5 (data, shadow atlas, volume, environment atlas, screen buffer) plus up to 2 for reflections and 2 with `scene: true`. Keep families to 8, or 6 when lightmapped. Over budget, reflections are dropped for that material.

`backLight: true` keeps evaluating lights behind the surface (foliage, skin, hair, cloth). Hashed alpha: `if (alpha < kitNoise()) discard;` works best with `KIT_TAA`.

### Per-object light samples
`material.userData.kit.setLight(sample)` for a material owned by one object, or `engine.lightObject(root, { sample })` for a whole hierarchy with shared materials. `lightObject(root)` with no sample follows `engine.lightAt(root position + offset)` automatically.

- `sh` replaces indirect irradiance.
- `keys` are added as `KIT_KEY` lights and replace `baked` lights on that object. Live unbaked lights still apply. Samples made by the engine itself carry `live: true`; in full mode those keep per-pixel lights and their keys are ignored.
- `sun` scales the sun where no shadow cascade covers the object (always on `min` and beyond the shadow range).
- `spec` scales reflections. `rim` sets rim colour; null derives a faint rim from `sh` on characters.
- `light`: do not put lights you also add with `baked: false` into `keys`.

## 8. Look and post

`setLook('filmic')` or `setLook({ preset: 'filmic', exposure: { bias: 0.5 }, grade: { saturation: 0.9 } })`.

Presets: `neutral photo reference filmic warm cold golden overcast night neon bleach horror vintage vivid moonlit desert arctic`. `neutral` sits between game and photographic exposure. `photo` is matched to photographers' renderings of measured scenes: brighter, with open shadows. `reference` is fixed exposure with no grade, for look development.

```js
{
  preset,
  exposure: { auto: true, bias: 0 /* stops */, key: 0.125, min: -2.5, max: 2.5 /* stops around the scene's norm */,
              speedUp: 3, speedDown: 1.5, adapt: 0.75, subject: 0.6, fixed: 1 /* multiplier when auto is off */,
              anchor: null /* fixed centre in stops */, dim: 1 /* dim scenes shown darker */,
              local: 0.7 /* local exposure */, levels: 0.8 /* removes veils, restores contrast */, balance: 0.3 /* white balance */ },
  grade: { contrast: 1, toe: 0.8, shoulder: 0.25, saturation: 1, temperature: 0, tint: 0, lift: [0,0,0], gamma: [1,1,1], gain: [1,1,1],
           shadows: [1,1,1], highlights: [1,1,1], vibrance: 0, skinProtect: 0.5, bleach: 0, mono: null, monoAmount: 0,
           lut: { size, data } /* optional display-space 3D LUT */, strength: 1 },
  bloom: { strength: 0.05, threshold: 1, radius: 0.7 },
  dof: { enabled: true, strength: 1, near: 1, far: 1 },
  motionBlur: 0,            // shutter 0..1
  vignette: 0.12, grain: 0.012, sharpen: 0.35, aberration: 0,
  ao: 1, contact: 1, ssr: 1, ssgi: 0, bounce: 1,
  character: { rim: 0.3, fill: 0.15, limit: 1, closeUp: 0.5 /* extra fill near the camera */ },
}
```
Tone mapping is always ACES (fitted RRT+ODT) baked with the grade into one 3D LUT by `core/grade.js`.

### Depth of field
`engine.setFocus({ distance: 6, aperture: 2.8, strength: 1, depth: 0, near: 1, far: 1 })` or `{ target: figure }`. `distance` in metres, `aperture` an f-number on a 24 mm sensor. `depth` keeps everything within that many metres either side of the focus sharp. `near` and `far` weight blur in front of and behind the focus; `near: 0` softens only the distance. `comfort.dof` scales it. Available from `low` up.

### Channels
`engine.post` holds live values read every frame. All are 0..1 unless noted.

| channel | |
| --- | --- |
| `fade` + `fadeColor`, `flash` + `flashColor`, `damage` + `damageColor` | |
| `desaturate`, `tintAmount` + `tint`, `warmth` (-1..1), `vignette`, `exposure` (stops) | |
| `blur`, `radialBlur`, `aberration`, `distort`, `letterbox`, `frost`, `wet`, `heat` | |
| `warp` (sine), `swirl` (-1..1), `ripple`, `ghost` (double image) | `center: [x, y]` (0..1, y down) centres radial blur, swirl and ripple. |
| `glitch`, `static`, `posterize`, `thermal` | |
| `waves` | `[{ pos, radius, strength }]`, up to four shock rings in the world. |

`flash` and `static` obey `comfort.flash`, and at most three flashes start per second. Channels that move the picture obey `comfort.motion`. On `min` the post chain switches on only while a channel or custom pass is active; `blur`, `distort`, `wet`, `heat` and `waves` are skipped there.

`engine.pulse('flash', 0.8, 0.3, [1,0.9,0.8])`, `engine.pulse('exposure', 1.5, 0.4)`.

### Custom passes
```js
const pass = engine.addPass({ stage: 'ldr', order: 0, uniforms: { k: 0.5, tint: [0.2, 0.5, 1] },
  glsl: `uniform float k; uniform vec3 tint;
    vec3 kitPass(vec3 c, vec2 uv) { return mix(c, tint * dot(c, vec3(0.3, 0.6, 0.1)), k * kitComfortFlash()); }` });
pass.set('k', 1);            // or pass.uniforms.k.value = 1
pass.enabled = false; pass.remove();
```
- `uniforms` takes plain numbers, arrays of 2–4, textures, or `{ value }`. The handle always holds `{ value }` objects.
- `uv` is (0,0) at the bottom left and (1,1) at the top right on `gl`. `kitPassUv(uv)` flips it to y down, the convention `gpu` uses.
- Available: `kitPassColor(uv)`, `kitPassDepth(uv)` (metres), `kitTexel()`, `kitTime()`, `kitRealTime()`, `kitExposure()`, `kitComfortShake()`, `kitComfortFlash()`, `kitComfortMotion()`, `kitComfortDof()`.
- `stage: 'hdr'` (the default) runs on scene light before exposure and antialiasing; `'ldr'` runs on display colour. Add `tsl` beside `glsl` for the gpu backend.
- Passes run on every tier, `min` included. They need float render targets; where those are missing the handle has `enabled: false` and `supported: false`. A pass without code for the active backend is skipped (`supported: false`).

## 9. Tiers and capture

| | min | low | medium | high | ultra |
| --- | --- | --- | --- | --- | --- |
| render scale | 1 | 0.8 | 0.9 | 1 | 1 |
| cascades, size | 0 | 2 × 1024 | 3 × 1536 | 3 × 2048 | 4 × 2048 |
| lights / shadowed | 4 / 0 | 16 / 1 | 32 / 2 | 64 / 4 | 128 / 6 |
| probes | 0 | 2 | 4 | 6 | 8 |
| AA | none | FXAA | TAA | TAA | TAA |
| GTAO, contact | – | low | half | half | full |
| volumetrics | – | low | yes | yes | yes |
| SSR / planar | – | – | planar | both | both |
| DOF | – | cheap | yes | yes | yes |
| motion blur | – | – | yes | yes | yes |
| metered exposure | – | yes | yes | yes | yes |

`min` draws straight to the canvas with a diffuse-only shader and costs about what plain three.js costs. Software GL gets `min` automatically.

`shoot.mjs` settles temporal accumulation automatically under `fixedStep`. `impl.capture(type, { settle: n })` renders n extra frames without advancing time (default 12, or 6 on software GL).

Cameras: `camera.setViewOffset` and depth ranges such as 0.08–9000 m work through every pass. Call `engine.cut()` on hard cuts; jumps over 4 m or about 45° are detected anyway.

## 10. Embedded mode

`attachEngine({ renderer, scene, camera, tier })`. The host keeps rendering. Call `engine.update(dt)` (or `engine.render(dt)`) once per frame before `renderer.render`.

- `lighting: 'host'` (default). Kit materials are patched `MeshStandardMaterial`s lit by the host's lights, shadow maps, fog and `scene.environment`. The same hooks run: `direct` is called for each host light, `indirect` receives the host's irradiance and radiance. `kitSunDir()` etc. mirror the host's strongest directional light. Samples from `engine.light` and `bake` apply. `addLight` and `flash` drive a small pool of real `THREE.PointLight`s (`poolSize`, default 4, 0 to disable).
- `lighting: 'kit'`. Only the lighting: kit lights, cascades, volume and probes light every built-in material in the host scene. Host output and post are untouched.
- `post: true`. Only the post chain (combinable with either): the host calls `engine.render(dt)` instead of `renderer.render`, or `impl.render(dt)`. Or run only the chain over your own textures with `impl.postProcess(colorTexture, depthTexture, target)`.
- Depth for soft particles: pass `depth` (a DepthTexture) or call `impl.setHostBuffers({ depth, color })`. Without it `kitHasScene()` is false.
- `impl.setCamera(camera)`, `impl.setScene(scene)` when the host swaps them.

## 11. Gameplay helpers

### Cutaway
One shared occluder fade between the camera and the player.
```js
engine.setCutaway({ target: hero, radius: 1.4, softness: 0.5, floor: 1.2, near: 0.5 });
engine.setCutaway(null);
```
`target` is a Figure, Object3D, Vector3 or array. `radius` is in metres at the target and narrows toward the camera. `floor` spares geometry lower than that many metres below the target. `margin` stops short of the target, `near` also dissolves anything close to the camera, `amount` 0..1 and `fade` (seconds) ease it in, `offset` shifts the target.

Only materials that opted in are cut: `cutaway: true` in material params or `lit()` hooks, or `object.userData.kit.cutaway = true`. `all: true` cuts every opaque surface except characters and `dynamic` objects; `cutaway: false` opts one out. Shadows stay. Families for foliage, rock and architecture should pass `cutaway: params.cutaway ?? true`. The first call recompiles opaque materials once, so set it before `prepare()`.

### Groups
```js
const hall = engine.group('hall', { root: hallMesh });
hall.addLight({ ... }); hall.addProbe({ ... }); hall.addReflector({ ... }); hall.addVolume({ ... });
engine.addLight({ ..., group: 'hall' });      // same effect
hall.within(() => buildHall());               // every add* call inside joins
hall.setIrradiance(volume);
hall.suspend(); hall.resume(); hall.remove(); // also hall.enabled = false
```

### Second view
```js
const tv = engine.view({ scene: studioScene, camera: studioCam, width: 512, height: 512, env: 'studio', lights: [{ pos: [1, 2, 2], intensity: 8 }] });
screen.material = engine.material('unlit', { map: tv.texture });
```
Without `scene` it films the main scene. Without `camera`, `pos`, `at` and `fov` place one. `every: n` redraws every n frames, `every: 0` only on `tv.render()`. The default output is pre-exposed linear light for use inside the scene; `output: 'display'` is tone-mapped sRGB. `exposure`, `gain`, `alpha`, `mips` and `hide` (objects to leave out) are optional. A view of another scene has no shadows or post.

### Motion
`engine.trackMotion(car)` or `car.userData.kit = { motion: true }` gives a moving object its own motion vectors, so TAA and motion blur keep a chased vehicle sharp. `{ keep: true }` (or `motion: 'keep'`) pins it to the camera. `{ reactive: 0.8 }` makes TAA trust history less there. Meant for a handful of rigid objects; instanced meshes share their parent's motion.

## 12. Fallback from WebGPU
When the gpu backend fails at runtime, the kit builds a gl engine, replays environment, look, lights, probes, volumes, reflectors, irradiance, post, scale and cutaway, and calls `onFallback(reason, next, old)`. Keep game state outside the scene and build materials in one function you can call again:
```js
let engine = await createEngine({ canvas, modules: ['fx'], async onFallback(reason, next) { engine = next; bindInput(next.renderer.domElement); await build(next); } });
await build(engine);
```
The webgpu module documents the full pattern.

## 13. Installing
```sh
node tests/book-kit/tools/install.mjs <slug> --modules cast,fx [--gpu] [--compat] [--assets <dir>] [--dest js/kit] [--asset-dest assets/kit] [--dry-run]
```
Modules that the chosen ones import (or list in `export const requires = [...]`) come along. The installer prints sizes per module, writes `VERSION.txt` and a combined `CREDITS.md`, and stamps asset URLs with the revision. It replaces only its own code folder. It never deletes assets: `--assets` adds files, and existing game models in `assets/kit/` are left alone. Use `--asset-dest` to keep kit assets elsewhere. Module READMEs stay behind unless you pass `--docs`.

## 14. Testing
```sh
node --test tests/book-kit/test/render.test.mjs
node tests/book-kit/tools/render/check.mjs [--quick] [--tiers low,high] [--out /tmp/check]
node tests/book-kit/tools/render/bench.mjs ./render-check.js --tier high
node tests/book-kit/tools/render/fetch-test-assets.mjs
node tests/book-kit/tools/shoot.mjs ./render-interior.js /tmp/out --shots wide,table,night --tier high --stats
```
`render-interior.js` shots: `wide table fire bust night face figure back facenight`. `render-exterior.js`: `street square high noon dusk face shade figure facedusk`. Append `@ao`, `@indirect` or another debug view to a shot name. `--query cast` uses a cast figure in the portrait shots when that module is present.
