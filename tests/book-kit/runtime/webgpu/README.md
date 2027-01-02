# webgpu: the `gpu` backend

The kit engine on three r188 `WebGPURenderer`. It implements the same `engine.impl` and the same descriptors as `gl`, and shares `core/` for descriptors, lights, exposure, grading and post state. **`render/README.md` is the authority** for `createEngine` options, environment, light, probe, reflector, volume, irradiance, `bake`, look and post descriptors, `userData.kit` hints and the meaning of every `kit*` function. This file covers what differs on `gpu` and what `gpu` adds.

```js
import { createEngine } from './kit/core/engine.js';
import * as THREE from './kit/three.js';

const engine = await createEngine({ canvas, tier: 'auto', backend: 'auto', modules: [] });   // list the kit modules you install
engine.setEnvironment({ preset: 'interior', bounds: [-6, 0, -6, 6, 4, 6], sun: { dir: [0.8, 0.5, 0.3], intensity: 6 } });
engine.setLook('filmic');
const floor = new THREE.Mesh(new THREE.BoxGeometry(12, 0.2, 12), engine.material('standard', { color: [0.3, 0.28, 0.26], roughness: 0.2 }));
floor.position.y = -0.1; engine.scene.add(floor);
for (let i = 0; i < 60; i++) engine.addLight({ pos: [(i % 10) - 4.5, 2.5, Math.floor(i / 10) - 2.5], temp: 3000, intensity: 2, range: 4 });
engine.resize(innerWidth, innerHeight, devicePixelRatio);
engine.camera.position.set(0, 1.7, 5); engine.camera.lookAt(0, 1, 0);
await engine.prepare();
```
The same calls work on both backends. A real game also handles a runtime fallback; see the worked example in section 1.

## 1. Selecting the backend

`?gfx=webgpu|webgl|auto` overrides `createEngine({ backend })`. `?gfx=gpu` and `?gfx=gl` work too.

| Request | Result |
| --- | --- |
| `webgl` | `gl` backend. |
| `webgpu` | `gpu` on any adapter that can create a device, including software adapters and phones. Remembered failures and module readiness are ignored. Falls back to `gl` if it cannot start. |
| `auto` (default) | `gpu` only when every module in `modules` is ready on `gpu`, on a desktop hardware adapter that passes the capability check, at tier `medium` or above, with no remembered failure. Otherwise `gl`. |

### Module readiness
Tell `createEngine` which kit modules the game uses: `modules: ['cast', 'anim', 'fx']`. Without `modules`, `auto` stays on `gl`. Pass `modules: []` for a game that uses only the engine. `{ cast: castModule, anim: animModule }` with already imported modules works too.

A module is ready when its `runtime/<module>/index.js` has `export const gpuReady = true` (or a function returning a boolean or a promise of one). `core`, `render`, `webgpu`, `anim` and `face` count as ready without it. Every other module counts as not ready until its owner adds the export. When a module is missing, `lastDecision()` is `{ backend: 'gl', reason: 'modules', detail: 'cast,fx' }`.

### Options
Extra `createEngine` options:

| option | default | meaning |
| --- | --- | --- |
| `modules` | | Kit modules the game uses. Required for `auto`. `gpu.modules` and `gpu.require` are accepted too. |
| `gpu.ready` | [] | Extra modules this game treats as ready, accepting their stand-ins. |
| `gpu.warn` | true | Warn once per family that fell back. |
| `gpu.mobile` | false | Let `auto` pick WebGPU on phones and tablets. |
| `gpu.minTier` | `'medium'` | Lowest tier at which `auto` picks WebGPU. |
| `gpu.health` | true | Self test at start and a watch on the first frames. |
| `gpu.remember` | true | Remember failures. |
| `gpu.timeoutMs` | 8000 / 15000 | Limit for the adapter request / device start. |
| `gpu.offscreen` | auto | Render into a texture and present through a 2D canvas. On for software adapters. |
| `onFallback(reason, next, old)` | | Runtime fallback happened. May be async. |
| `replaceCanvas(old)` | clone | Returns the canvas for `gl`. `id`, classes and `data-*` of the old canvas are copied onto it, and it takes the old one's place in the page. Move input listeners here or in `onFallback`. |

Reasons: `requested`, `no-webgpu`, `no-adapter`, `modules`, `software-adapter`, `mobile`, `low-tier`, `limits`, `remembered`, `init-failed`, `init-timeout`, `validation`, `device-lost`, `health`, `render-error`.

- Startup is proven offscreen, so a failed start leaves your canvas untouched and `createEngine` returns a `gl` engine.
- Failures are kept in `localStorage['kit.webgpu.fail']` for 7 days per adapter and browser version. `?gfxreset` clears them.
- `?gpuFail=init|validation|health|lost|error` simulates a failure. `engine.impl.fallback()` triggers one by hand. `?gpuKeep` keeps running through errors, for debugging.

From `runtime/webgpu/select.js` (no three.js import): `lastDecision()` → `{ backend, reason, adapter, detail }`, `unreadyModules(['cast', 'fx'])` → Promise of names, `forgetFailure()`, `rememberedFailure()`. Games installed without `--gpu` do not have this file, so import it dynamically.

### Families that fell back
When a family has no `gpu` version, the engine uses a stand-in or plain `standard` and records it:

```js
engine.impl.families?.().fellBack;   // [{ family: 'skin', kind: 'stand-in', count: 12 }]
engine.stats().fallbackFamilies;     // ['skin']
engine.on('familyfallback', ({ family, kind }) => console.info(family, kind));
```
`kind` is `'stand-in'` (a simpler `gpu` version), `'standard'` (unknown family) or `'glsl'` (GLSL hooks, `ShaderMaterial`, `onBeforeCompile` patches and passes without `tsl`, named `glsl:<name>` or `pass:<name>`).

### Runtime fallback
At runtime the backend calls `fallbackToGL(engine, reason)` from `core/engine.js`. In order:

1. A `gl` engine is created on a replacement canvas with the same camera, tier, size, comfort and time.
2. Environment, look, irradiance, `engine.post`, focus, subject and render scale carry over. Lights, probes, volumes and reflectors are recreated, and **handles taken before the fallback keep working**: they now drive the replacements.
3. Scene children move to the new scene, still wearing their `gpu` materials.
4. Each system with `rebuild(next, old)` runs. Then the `'fallback'` event fires on the old engine.
5. `await onFallback(reason, next, old)`.
6. The old engine and every system still attached to it are disposed.

**The host reinstalls every module that has no `rebuild`.** At the time of writing none of `cast`, `anim`, `face`, `light`, `nature`, `surface`, `build`, `attire` or `beasts` has one; `fx` moves itself. Do not hard-code that list: `next.fallback` is `{ from, reason, rebuilt: [names], notRebuilt: [names], handle(old) }`, and `next.services[name]` holds whatever came across.

The host also recreates its own materials, `lightObject` handles, `addPass` passes and `engine.on` listeners, and rebinds input on the canvas.

### Worked example
Keep game state outside the scene and put everything backend-specific in one `build(engine)`. Open it with `?gfx=webgpu&gpuFail=lost` to watch it recover.

<!-- example:fallback -->
```js
import * as THREE from './kit/three.js';
import { createEngine } from './kit/core/engine.js';
import { mannequin } from './kit/core/figure.js';
import * as anim from './kit/anim/index.js';

// 1. Game state lives outside the engine and survives the swap.
const state = { x: 0, lampOn: true, speed: 1 };
let engine, world = null, input = null;

// 2. Geometry can be shared by both backends. Materials cannot.
const floorGeo = new THREE.BoxGeometry(10, 0.2, 10), crateGeo = new THREE.BoxGeometry(1, 1, 1);

// 3. Everything tied to one engine is made here, and undone by world.dispose().
async function build(e) {
  world?.dispose(e);
  const root = new THREE.Group(), owned = [];
  const add = (geo, family, params, x, y, z) => {
    const m = new THREE.Mesh(geo, e.material(family, params));
    m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; root.add(m); owned.push(m.material); return m;
  };
  const floor = add(floorGeo, 'standard', { color: [0.3, 0.28, 0.26], roughness: 0.25 }, 0, -0.1, 0);
  const crate = add(crateGeo, 'standard', { color: [0.5, 0.25, 0.1] }, state.x, 0.5, 0);

  // Old handles drive their replayed copies, so disposing them here avoids duplicates.
  const lamp = e.addLight({ pos: [2, 3, 2], temp: 3200, intensity: 20, shadow: true, enabled: state.lampOn });
  const mirror = e.addReflector({ mesh: floor });
  const pass = e.addPass({ stage: 'ldr', uniforms: { k: 0.1 },
    glsl: 'uniform float k; vec3 kitPass(vec3 c, vec2 uv){ return mix(c, vec3(dot(c, vec3(0.333))), k); }',
    tsl: ({ color, u, k }) => color.mul(u.k.oneMinus()).add(k.kitLuma(color).mul(u.k)) });

  // Reuse a module that moved itself across, otherwise install it again.
  const motion = e.services.anim || await anim.install(e, { auto: true });
  const hero = mannequin(); hero.root.position.set(-1.5, 0, 0); root.add(hero.root);
  motion.animator(hero).play('idle');
  const lit = e.lightObject(hero);
  e.setFocus({ target: hero, aperture: 4 });

  const off = e.on('tier', q => { e.renderer.domElement.dataset.quality = q.name; });
  e.renderer.domElement.dataset.quality = e.q.name;
  e.scene.add(root);

  world = { crate, lamp, pass, dispose(next) {
    off(); lamp.remove(); mirror.remove(); pass.remove(); lit.remove();
    if (next?.services.anim !== motion) motion.dispose();
    hero.dispose(); root.removeFromParent();
    for (const m of owned) m.dispose();
  } };
  await e.prepare();
}

// 4. Listeners on the canvas die with it. An AbortController makes rebinding cheap.
function bindInput(canvas) {
  input?.abort(); input = new AbortController();
  canvas.addEventListener('pointerdown', () => { state.lampOn = !state.lampOn; world.lamp.enabled = state.lampOn; }, { signal: input.signal });
}

let swapping = false;
engine = await createEngine({
  canvas: document.getElementById('scene'), tier: 'auto', backend: 'auto', modules: { anim },
  async onFallback(reason, next, old) {
    swapping = true;                       // stop drawing while the world is rebuilt
    console.info('now on gl:', reason, 'reinstalling', next.fallback.notRebuilt);
    engine = next;
    bindInput(next.renderer.domElement);   // same id, classes and data-* as before
    await build(next);
    swapping = false;
  },
});
engine.resize(innerWidth, innerHeight, devicePixelRatio);
addEventListener('resize', () => engine.resize(innerWidth, innerHeight, devicePixelRatio));

// 5. Set once: environment, look and camera carry over.
engine.setEnvironment('golden'); engine.setLook('filmic');
engine.camera.position.set(0, 2, 6); engine.camera.lookAt(0, 1, 0);
bindInput(engine.renderer.domElement);
await build(engine);

let last = performance.now();
requestAnimationFrame(function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (swapping || engine.fallingBack) return;
  state.x = Math.sin(engine.time) * state.speed;
  world.crate.position.x = state.x;
  engine.render(dt);
});
```
For `cast`, `light` or `nature` the pattern is the same: dispose the old instance unless it moved across, install on the new engine, and recreate figures and sets from game state.

A module or game system that rebuilds itself:
```js
const system = {
  update(dt) {},
  async rebuild(next, old) {
    old.remove(this);                 // otherwise the old engine disposes it afterwards
    next.add(this); next.services.mine = this;
    mesh.material = next.material('standard', params);
  },
};
engine.add(system);
```

**Why `gl` and not `forceWebGL`.** Measured with `tools/webgpu/probe.mjs --gl`: under `forceWebGL` clustered lighting cost 121 ms against 33 ms for plain forward lights, VXGI failed (`storageTexture` not implemented), and every module ships its `gl` families first. The `gl` backend is the path all families support.

## 2. `engine.impl`

Everything in section 2 of `render/README.md`, including `sceneBuffers`, `lightsNear`, `shake`, `getExposure`, `fadeTo`, `setScale`, `setFeatures`, `setScene`, callable `post(state)` and `stats()`. Differences:

- `capture(type, opts)` always returns a Promise. `capture('raw')` resolves to `{ width, height, data }`.
- `buffers()` → `{ color, depth, rawDepth, width, height, near, far, reversed: false, linear: true }`. Prefer `kitSceneDepth` and `kitSceneColor`.
- `addPass({ stage, order, uniforms, tsl, glsl })`. `tsl({ color, uv, texel, sample, depth, k, u })` returns a `vec3`. `uv` has its origin at the top left; `sample(uv)` and `depth(uv)` (metres) take the same convention. `uniforms` takes plain values or `{ value }`; write `handle.uniforms.x.value` or call `handle.set('x', v)`. Passes run on every tier, `min` included. Read comfort from `k.engine.comfort`.
- `features` adds `taau` (temporal upscaling, `true` or a scale), `sss`, `inset` and `strands` (section 8). `?on=taau`, `?off=ssr`. `features: { dof: true }` enables depth of field on `low`.
- `setHostBuffers` and `postProcess` do nothing: there is no embedded `gpu` mode.
- `gpu` only: `lib`, `crowd`, `strands`, `fallback(reason)`, `gpuInfo`, `families()` → `{ owned, standIns, used, fellBack }`. `stats().fallbackFamilies` lists the names that fell back.
- `gi: { solver: 'core' }` uses the unmodified solver of `core/irradiance.js` indoors.

Budgets per frame (`min low medium high ultra`): lights 8 / 24 / 96 / 128 / 256, per cluster 8 / 16 / 32 / 48 / 64, shadowed lights 0 / 1 / 2 / 4 / 6. Registering more lights than that is fine; the most important in view are drawn.

## 3. Writing a `gpu/` material family

```
runtime/<module>/index.js        if (engine.backend === 'gpu') (await import('./gpu/index.js')).register(engine);
runtime/<module>/gpu/index.js    export function register(engine) { defineFamily('skin', makeSkin); }
```
Only files under `gpu/` import `three.gpu.js`, `tsl.js` or `webgpu/`. A game adds its own families the same way from a `gpu/` folder of its own.

```js
// runtime/cast/gpu/index.js
import { defineFamily, lit } from '../../webgpu/lighting.js';
import { uniform, vec3, max, dot } from '../../tsl.js';
import * as THREE from '../../three.gpu.js';

export function register(engine) {
  defineFamily('skin', (params, engine, k) => {
    const tint = uniform(new THREE.Color(1, 0.9, 0.85));
    return lit(engine, params, {
      key: 'skin', uniforms: { tint }, character: true, backLight: true,
      surface(s, k) { s.albedo = s.albedo.mul(tint); s.rough = s.rough.mul(0.9); },
      direct(s, l, acc, k) {
        k.kitBRDF(s, l, acc);
        const wrap = max(dot(l.L, s.N).add(0.4), 0).div(1.4);
        acc.diffuse.addAssign(l.color.mul(vec3(0.5, 0.15, 0.1)).mul(wrap).mul(0.1));
      },
    });
  });
}
```
`defineFamily(name, make)` replaces the built-in stand-in of that name. When everything the module draws works on `gpu`, add `export const gpuReady = true` to `runtime/<module>/index.js`; until then `auto` keeps games that use the module on `gl`.

### `lit(engine, params, hooks)`
`params` are those of `standard` on `gl`, or an existing `MeshStandardMaterial`. `params.bake` is forwarded. `sss: { wrap, color }` gives per-channel wrapped diffuse.

Hooks are JS functions that build TSL inside an `Fn`, so `If`, `Loop`, `toVar` and `Discard` work in them.

| hook | signature |
| --- | --- |
| `vertex(v, k)` | `v = { position, normal, uv, out, shadow }`, object space after skinning, morphs and instancing. Set `v.previous` for exact motion vectors |
| `world(v, k)` | the same in world space |
| `surface(s, k)` | edit `KitSurface` |
| `direct(s, l, acc, k)` | per light, replaces the BRDF. `acc = { diffuse, specular }` |
| `indirect(s, i, acc, k)` | replaces ambient shading |
| `output(s, o, k)` | `o = { color, alpha }` before fog |
| `shadow(k)` | bool node; false discards in the shadow pass |
| `mask(s, k)` | bool node; false discards in the main pass |
| `depth(s, k)` | world position to shade and write as depth, for POM |

`vertex` and `world` also run in the shadow pass. Order: three's maps → `surface` → lights → `indirect` → `output` → fog.

**Editing.** Replace fields: `s.rough = 0.4`. Inside `If` use a var: `const r = float(s.rough).toVar(); If(c, () => r.assign(0.2)); s.rough = r;`. `acc.diffuse` and `acc.specular` are vars; use `.addAssign()`.

**Varyings.** `v.out.h = v.position.y` in `vertex` or `world`; read `s.vary.h` in `surface`.

Other options: `key`, `uniforms`, `params: { alias: 'uniformName' }`, `defines` (read as `k.defines`), `character`, `backLight`, `reflections`, `scene`, `fog`, `bake`, `castShadow`, `dither`, `reactive` 0..1 (TAA trusts history less), `mayBake` (the family fills `s.bakeE` itself), `model`, `thickness`, `prepare(geometry)` (section 8).

Extra `KitSurface` fields the built-in BRDF understands: `clearcoat`, `clearcoatRough`, `sheen` (rgb), `sheenRough`, `translucency`, `transColor`, `wrap`, `sssColor`, `f0`, `anisotropy` + `tangent`.

`material.userData.kit = { set, get, setLight, setBake, uniforms, dispose }`, with the same names as on `gl` (`bakeIntensity`, `translucency`, …).

Plain `MeshStandardMaterial`, `MeshPhysicalMaterial`, `MeshLambertMaterial`, `MeshPhongMaterial` and their node versions receive kit lighting. `material.userData.kitSkip = true` opts out.

### `kitShader(engine, spec)`
```js
const m = kitShader(engine, {
  uniforms: { glow: uniform(2) },
  vertex(v, k) {}, world(v, k) {},
  fragment(f, k) {                            // f = { P, N, V, uv, vary, screen }
    return vec4(k.kitLightSum(f.P).add(k.kitIrradiance(f.P, f.N)).mul(1 / Math.PI), 0.5);   // linear HDR
  },
  scene: true, fog: true,                     // fog: false to call k.kitFinish yourself
  transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  sprite: false,                              // true: SpriteNodeMaterial with `position` and `scale` nodes
});
```

## 4. TSL library

`kitLib(engine)`, `engine.impl.lib`, or the `k` argument of every hook. World space, linear HDR, same meaning as GLSL.

```js
k.KIT_Q, k.KIT_SHADOWS, k.KIT_TAA, k.KIT_BAKED, k.KIT_CHAR, k.KIT_HOST      // JS values
k.KIT_SUN, k.KIT_POINT, k.KIT_SPOT, k.KIT_AREA, k.KIT_KEY, k.KIT_PI, k.KIT_INV_PI

KitSurface  { P, N, Ng, V, albedo, rough, metal, ao, alpha, specular, emissive, sunVis, thickness, bakeE, bakeD, baked, custom0, custom1, uv, vary }
KitLight    { L, color, unshadowed, shadow, dist, radius, diffuse, specular, type, valid, isSun }
KitIndirect { E, radiance, R, dir, ao, specOcc }

kitTime() kitWind() kitWet() kitSnow() kitRain() kitExposure() kitSunDir() kitSunColor() kitNoise() kitScreenUv() kitCameraPos()
kitSunShadow(P, N)  kitSun(P, N)  kitLightCount(P)  kitGetLight(i, P, N)  kitEachLight(P, N, l => {})  kitLightSum(P)
kitIrradiance(P, N)  kitAmbientE(N)  kitSkyVis(P)  kitEnv(R, rough)  kitReflection(P, R, rough)  kitPlanarReflection(P, N, rough)  kitGatherIndirect(s)
kitBRDF(s, l, acc)  kitAmbient(s, i, acc)  kitShade(s)  kitShadeSplit(s)  kitBeginSurface(s)  kitSurface(P, N, albedo, rough, metal)
kitEnvBRDF(f0, rough, NoV)  kitEnvAB(rough, NoV)  kitD_GGX(NoH, a)  kitV_Smith(NoV, NoL, a)  kitF_Schlick(f0, VoH)  kitF0(s)
kitSpecOcc(NoV, ao, rough)  kitMultiBounce(v, albedo)  kitAtten(d2, range, radius, decay)  kitSH(c0, cx, cy, cz, n)
kitFog(P)  kitApplyFog(c, P)  kitFinish(c, alpha, P)
kitHasScene()  kitSceneDepth(uv)  kitSceneColor(uv, lod)  kitViewDepth(P)
```
- `kitScreenUv()` starts at the top left. Pass it straight to `kitSceneDepth`/`kitSceneColor`.
- `l.type` is an int node (`l.type.equal(k.KIT_SUN)`); `l.isSun` is a JS bool. `l.valid` replaces the GLSL return value. `kitHasScene()` returns a JS bool.
- `kitBRDF` and `kitAmbient` also accept `(s, l, diffuse, specular)`.
- Call helpers inside a hook or `Fn`, or wrap with `k.fn(() => …)`.
- The same names are exported from `lighting.js`, bound to the newest engine.

Helpers: `kitHash(p)`, `kitValueNoise(p)`, `kitFbm(p, octaves)`, `kitNormalMap(tex, scale)`, `kitTriplanar(tex, P, N, scale)`, `kitFresnel(N, V, power)`, `kitSafeNormalize(v)` / `kitNorm`, `kitLuma(c)` / `kitLum`, `kitSat(x)`, `kitIGN(p)`, `kitAttr(name, type, fallback)`, `kitCurveWorld(P, { origin, radius, axis })`, `kitUniform(value)`.

Rules:
- Inside `If`/`Loop` sample with `.level(0)` or `.grad(dx, dy)`. Compute `dFdx` before branching.
- Guard division, `normalize` and `pow`. Do not reverse `smoothstep` edges; use `smoothstep(a, b, x).oneMinus()`.
- `If` and `Loop` bodies run later. Freeze values used across them with `.toConst()`.
- No assignment to swizzles.
- The engine binds up to 6 textures. Keep a family to 8, or 6 with a lightmap.
- Use `kitTime()`, never TSL `time`. Changing values go in `uniform()` nodes.

## 5. Light, probes and bakes

Same descriptors as `gl`: `addLight`, `addProbe`, `addVolume`, `addReflector`, `setIrradiance` (one volume or an array), `bakeIrradiance`, `lightObject`, `setSunMask`, `params.bake` with `map dirMap sunMap encoding scale channel vertex hasSun ao intensity`. `occ` on volumes affects CPU sampling only, as on `gl`.

A custom encoding: `defineBakeDecoder('myenc', ({ texel, dirTexel, scale, k }) => ({ E, D, sunVis }))`.

## 6. Crowds and compute

`anim.crowd(bake, opts)` works unchanged on `gpu`: it forwards to `impl.crowd({ bake, geometry, material, count, props, shadows, remapped, auto })`, which returns the same handle. Instances and skin weights live in storage buffers, and each instance writes real motion vectors. Props appear one tick later; `await crowd.ready` waits for them.

For your own instancing, `crowdSkin(bake)` from `webgpu/lighting.js` is a `vertex` hook for `lit()` that reads the attributes `CROWD_GLSL` expects (`aSkin`, `aSkinW`, `aAnim`, `aAnim2`).

`impl.compute(desc)` and `impl.particles(desc)` are **not available**. Use `renderer.compute()` with `kitShader({ sprite: true, position })`.

## 7. Families

Built in, on both backends: `standard`, `unlit`, `emissive`.

Stand-ins for families other modules own, used until those modules register their `gpu` versions: `surface`, `glass`, `terrain`, `foliage`, `water`, `skin`, `eye`, `hair`, `cloth`, `creature`, `particle`, `hologram`, `shield`, `dissolve`, `distort`. Their parameters are defined by the owning module (`surface`, `nature`, `cast`, `attire`, `beasts`, `fx`). `impl.surfaceBackend(ctx)` is a stand-in backend for `runtime/surface/index.js`.

`webgpu` adds no families of its own. `glow`, `energy`, `forcefield`, `sky` and `effects.js` from v1 were withdrawn because they had no `gl` version. Use `fx` for glows and energy, `shield` for force fields and `setEnvironment({ sky })` for gradient skies. `kitCurveWorld` remains a helper for a `world` hook.

## 8. Characters: skin, eyes, hair

`gpu` spends its extra budget on close-ups. Families opt in with one hook option and keep using `lit()`:

```js
lit(engine, params, { key: 'skin', model: 'skin', surface(s, k) { s.scatter = mask.r; s.transmit = mask.g; } });
```

| `model` | What it does | Extra `KitSurface` fields |
| --- | --- | --- |
| `'skin'` | Burley diffusion of diffuse light in screen space (albedo detail stays sharp), two specular lobes, red-fringed penumbrae, light through thin parts measured from the shadow map, vellus sheen | `scatter` 0..2, `transmit` 0..1, `sssColor`, `curvature` 1/m, `lobe` 0..1, `fuzz` 0..1 |
| `'eye'` | Cornea reflection with catchlights, scattering sclera, iris lit through the cornea | `eye` from `kitEye()`, `occlusion` 0..1 |
| `'hair'` | Marschner R, TT and TRT lobes, multiple scattering, self shadowing through the hair volume | `strand` world direction root→tip, `shift`, `occlusion` |

These models imply `character: true` and cast shadows from both sides. A `direct` or `indirect` hook still replaces them; inside one, call `k.kitSkinBRDF(s, l, acc)`, `k.kitHairBRDF(s, l, acc)` or `k.kitHairAmbient(s, i, acc)`.

Helpers from `webgpu/lighting.js`:
- `kitSkinDetail(s, strength, sizeM, map)` → `{ N, cavity, rough }`. Pore relief at real-world scale on any uv layout.
- `kitEyeVertex(v, fit)` in `vertex` and `kitEye(s, { fit, irisRadius, depth, pupil })` in `surface` → `{ uv, iris, axis, irisN, limbus }`. `fit = fitEye(geometry)` measures an eyeball whose texture is a front projection centred on (0.5, 0.5); call it from a `prepare(geometry)` hook. It adds a `tangent` attribute so the frame follows skinning.
- `kitUvFrame(P, N, uv)` → `{ T, B, scale, footprint }`.
- `k.kitThickness(l, P, radius)` → metres of matter toward light `l` (up to about 0.09), or -1 when unknown. Needs `thickness: true` in the hooks unless `model` is set.
- `kitSkinTransmit(mm)`.

### Strand hair
```js
import { growStrands } from '../../webgpu/lighting.js';
// guides: Float32Array of n * K * 3 points, root to tip, in the space of the parent object
const hair = engine.impl.strands({ points: growStrands(guides, 12, { perGuide: 10, spread: 0.004, clump: 0.6 }), segments: 12, width: 0.00012, color: 'chestnut', grey: 0.1 });
figure.bone('head').add(hair.object);
```
Options: `points segments count width tipWidth normals ao center sway shadows max seed` plus the `hair` params `color grey root tip streak shine roughness`. One draw call; above the tier budget a subset is drawn wider. `features.strands` is 0 on `min` and `low`, where cards are the better choice. The handle has `{ object, material, count, set(name, v), dispose() }`.

### Close-up shadows
The subject (`setSubject`, else the `setFocus` target, else the nearest character within 6 m) gets its own dense sun shadow. In tight framing, shadowed lamps aim their whole shadow map at it. `features: { inset: false }` turns this off.

### Stand-in parameters
Until `cast` and `attire` ship `gpu` families:
- `skin`: standard maps, `sss` 0..2 or `{ wrap, color }`, `scatterMap` (r scatter, g transmission, b specular), `detail`, `detailMap`, `detailM`, `transmit`. Live: `wet sweat dirt frost pallor flush flash flashColor scatter`.
- `eye`: `map`, `irisColor`, `irisRadius`, `pupil`, `lids: [inner, outer, top, bottom]` in eyeball radii, `mirror`, `lidShadow`. Live: `pupil lids shut`.
- `hair`: `color` (or an attire colour name) `grey root tip streak shine map`, `flow: 'v'|'-v'|'u'|'-u'`. Live: `color grey wet dirt frost flash`.
- `cloth`: `fabric` (attire ids), `color`, maps, `mask` attribute. Live: `wet dirt frost wear flash`.

## 9. Indirect light and tiers

From `high` up, near-field bounce light is gathered each frame in screen space with visibility bitmasks and accumulated over time. It adds colour bleed and contact bounce on top of the irradiance volume, and replaces most of the volume's share where one exists. `look.ssgi` sets its strength (0 turns it off, any value turns it on for lower tiers); `features.ssgi` forces it. `impl.debug('gi')` shows it.

| | min | low | medium | high | ultra |
| --- | --- | --- | --- | --- | --- |
| skin diffusion | wrap | wrap | 8 taps | 12 | 20 |
| transmission, hair self shadow | – | – | yes | yes | yes |
| close-up shadow | – | – | 1024 | 1024 | 2048 |
| screen bounce | – | – | opt-in | 2×6 | 3×8 |
| strands | – | – | 24k | 60k | 90k |

Screen diffusion needs a fifth render target. Devices limited to 32 bytes per sample use the wrap model.

## 10. Testing on a VM

```
sh tests/book-kit/tools/setup.sh gpu
node tests/book-kit/tools/webgpu/shoot.mjs ./webgpu.js /tmp/out --tier high --shots hall,table
node tests/book-kit/tools/webgpu/check.mjs cast [--family skin] [--params '{...}'] [--bake] [--out /tmp/m.jpg]
node tests/book-kit/tools/webgpu/compare.mjs ./webgpu-check.js /tmp/cmp     # gl | gpu | difference
node --test tests/book-kit/test/webgpu-*.test.mjs
```
`tools/shoot.mjs … --gfx webgpu` works too. Always force `?gfx=webgpu` on these VMs.

Chrome 159 blocklists Mesa lavapipe for WebGPU (crbug.com/40057808), so WebGPU runs on SwiftShader. With `--use-angle=vulkan` the canvas presents white. `impl.capture()` reads back from a render target and works with any flags; the flags in `tools/webgpu/browser.mjs` also present. Expect 0.2–10 s per frame.

Scenes: `harness/webgpu.js` (hall; shots `hall windows table floor reverse night day`), `webgpu-check.js` (whole API, both backends), `webgpu-crowd.js`, `webgpu-portrait.js` (shots `studio sun back lamp eyes profile`; needs `sh tools/face/devhead.sh m` or `?cast=base_m`), `webgpu-bounce.js`, `webgpu-basic.js`, `webgpu-materials.js?family=skin&module=cast`.

Which r188 features were kept, and why: `FEATURES.md`.
