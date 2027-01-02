# webgpu: the `gpu` backend

The kit engine on three r188 `WebGPURenderer`. It implements the same `engine.impl` and the same descriptors as `gl`, and shares `core/` for descriptors, lights, exposure, grading and post state. **`render/README.md` is the authority** for `createEngine` options, environment, light, probe, reflector, volume, irradiance, `bake`, look and post descriptors, `userData.kit` hints and the meaning of every `kit*` function. This file covers what differs on `gpu` and what `gpu` adds.

Game code needs no changes:

```js
import { createEngine } from './kit/core/engine.js';
import * as THREE from './kit/three.js';

let engine = await createEngine({ canvas, tier: 'auto', backend: 'auto', onFallback: (reason, next) => { engine = next; build(next); bindInput(next.renderer.domElement); } });
engine.setEnvironment({ preset: 'interior', bounds: [-6, 0, -6, 6, 4, 6], sun: { dir: [0.8, 0.5, 0.3], intensity: 6 } });
engine.setLook('filmic');
let world;
function build(e) {
  world?.removeFromParent(); world = new THREE.Group(); e.scene.add(world);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(12, 0.2, 12), e.material('standard', { color: [0.3, 0.28, 0.26], roughness: 0.2 }));
  floor.position.y = -0.1; world.add(floor);
}
build(engine);
for (let i = 0; i < 60; i++) engine.addLight({ pos: [(i % 10) - 4.5, 2.5, Math.floor(i / 10) - 2.5], temp: 3000, intensity: 2, range: 4 });
engine.resize(innerWidth, innerHeight, devicePixelRatio);
engine.camera.position.set(0, 1.7, 5); engine.camera.lookAt(0, 1, 0);
await engine.prepare();
let t = performance.now();
requestAnimationFrame(function loop(now) { engine.render(Math.min(0.05, (now - t) / 1000)); t = now; requestAnimationFrame(loop); });
```
`bindInput` stands for your own input setup. Lights, environment, look and irradiance are replayed on fallback; materials are not.

## 1. Selecting the backend

`?gfx=webgpu|webgl|auto` overrides `createEngine({ backend })`. `?gfx=gpu` and `?gfx=gl` work too.

| Request | Result |
| --- | --- |
| `webgl` | `gl` backend. |
| `webgpu` | `gpu` on any adapter that can create a device, including software adapters and phones. Remembered failures are ignored. Falls back to `gl` if it cannot start. |
| `auto` (default) | `gpu` only on a desktop hardware adapter that passes the capability check, at tier `medium` or above, with no remembered failure. Otherwise `gl`. |

Extra `createEngine` options:

| option | default | meaning |
| --- | --- | --- |
| `gpu.mobile` | false | Let `auto` pick WebGPU on phones and tablets. |
| `gpu.minTier` | `'medium'` | Lowest tier at which `auto` picks WebGPU. |
| `gpu.require` | [] | Modules the game needs on `gpu`, e.g. `['cast', 'fx']`. `auto` stays on `gl` until all are ready. `gpu.ready` overrides the built-in list. |
| `gpu.health` | true | Self test at start and a watch on the first frames. |
| `gpu.remember` | true | Remember failures. |
| `gpu.timeoutMs` | 8000 / 15000 | Limit for the adapter request / device start. |
| `gpu.offscreen` | auto | Render into a texture and present through a 2D canvas. On for software adapters. |
| `onFallback(reason, next, old)` | | Runtime fallback happened. |
| `replaceCanvas(old)` | clone | The clone keeps `id`, classes and `data-*`. Move input listeners here or in `onFallback`. |

Reasons: `requested`, `no-webgpu`, `no-adapter`, `modules`, `software-adapter`, `mobile`, `low-tier`, `limits`, `remembered`, `init-failed`, `init-timeout`, `validation`, `device-lost`, `health`, `render-error`.

- Startup is proven offscreen, so a failed start leaves your canvas untouched and `createEngine` returns a `gl` engine.
- At runtime the backend calls `fallbackToGL(engine, reason)` from `core/engine.js`. Each system's `rebuild(next, old)` runs, then `onFallback`. Modules without `rebuild` must be installed again by the host.
- Failures are kept in `localStorage['kit.webgpu.fail']` for 7 days per adapter and browser version. `?gfxreset` clears them.
- `?gpuFail=init|validation|health|lost|error` simulates a failure. `?gpuKeep` keeps running through errors, for debugging.

From `runtime/webgpu/select.js` (no three.js import): `lastDecision()` → `{ backend, reason, adapter, detail }`, `forgetFailure()`, `rememberedFailure()`.

**Why `gl` and not `forceWebGL`.** Measured with `tools/webgpu/probe.mjs --gl`: under `forceWebGL` clustered lighting cost 121 ms against 33 ms for plain forward lights, VXGI failed (`storageTexture` not implemented), and every module ships its `gl` families first. The `gl` backend is the path all families support.

## 2. `engine.impl`

Everything in section 2 of `render/README.md`, including `sceneBuffers`, `lightsNear`, `shake`, `getExposure`, `fadeTo`, `setScale`, `setFeatures`, `setScene`, callable `post(state)` and `stats()`. Differences:

- `capture(type, opts)` always returns a Promise. `capture('raw')` resolves to `{ width, height, data }`.
- `buffers()` → `{ color, depth, rawDepth, width, height, near, far, reversed: false, linear: true }`. Prefer `kitSceneDepth` and `kitSceneColor`.
- `addPass({ stage, order, uniforms, tsl, glsl })`. `tsl({ color, uv, texel, sample, depth, k, u })` returns a `vec3`. `uv` has its origin at the top left; `sample(uv)` and `depth(uv)` (metres) take the same convention. `uniforms` takes plain values or `{ value }`; write `handle.uniforms.x.value` or call `handle.set('x', v)`. Passes run on every tier, `min` included. Read comfort from `k.engine.comfort`.
- `features` adds `taau` (temporal upscaling, `true` or a scale). `?on=taau`, `?off=ssr`. `features: { dof: true }` enables depth of field on `low`.
- `setHostBuffers` and `postProcess` do nothing: there is no embedded `gpu` mode.
- `gpu` only: `lit`, `kitShader`, `lib`, `fallback(reason)`, `gpuInfo`, `families()` → `{ owned, standIns, used }`. `stats().fallbackFamilies` lists stand-ins in use.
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
`defineFamily(name, make)` replaces the built-in stand-in of that name.

### `lit(engine, params, hooks)`
`params` are those of `standard` on `gl`, or an existing `MeshStandardMaterial`. `params.bake` is forwarded. `sss: { wrap, color }` gives per-channel wrapped diffuse.

Hooks are JS functions that build TSL inside an `Fn`, so `If`, `Loop`, `toVar` and `Discard` work in them.

| hook | signature |
| --- | --- |
| `vertex(v, k)` | `v = { position, normal, uv, out }`, object space after skinning, morphs and instancing |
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

Other options: `key`, `uniforms`, `params: { alias: 'uniformName' }`, `defines` (read as `k.defines`), `character`, `backLight`, `reflections`, `scene`, `fog`, `bake`, `castShadow`, `dither`, `reactive` 0..1 (TAA trusts history less), `mayBake` (the family fills `s.bakeE` itself).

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

## 6. Compute and crowds

Planned for a later drop and **not available yet**: `impl.compute(desc)`, `impl.particles(desc)`, `impl.crowd(desc)`, `crowdSkin(bake)`. Until then use `renderer.compute()` with `kitShader({ sprite: true, position })`.

## 7. Families

Built in: `standard`, `unlit`, `emissive`.

Stand-ins until their owners register: `surface`, `terrain`, `foliage`, `glass`, `water`, `skin`, `eye`, `hair`, `cloth`, `creature`, `particle`, `hologram`, `shield`, `dissolve`. `impl.surfaceBackend(ctx)` is a backend for `runtime/surface/index.js`.

Effects, as families and from `runtime/webgpu/effects.js`. They exist on `gpu` only, so a game that must also run on `gl` needs its own `gl` version.

| family | params |
| --- | --- |
| `glow` | `color intensity opacity mode: 'radial'|'rim'|'core' falloff pulse pulseRate map soft sprite` |
| `energy` | `color color2 intensity opacity speed:[u,v] scale contrast style: 'flow'|'bands'|'plasma' additive rim edges map world` |
| `forcefield`, `shield` | `color intensity opacity pattern: 'hex'|'grid'|'noise' cells rim`; `kit.hit(pos, strength)` |
| `hologram` | `color intensity opacity reveal glitch flicker scanlines map` |
| `dissolve` | `standard` params + `amount edgeColor edgeWidth noiseScale style: 'digital'` |
| `sky` | `top horizon bottom exponent intensity sun sunColor sunSize glow stars clouds cloudColor`, on a large sphere |
| `water` | `color absorb waveM clarityM roughness foam` |

`curveWorld(engine, { radius, origin, axis })` bends all kit materials; `curveWorld(engine, null)` stops. Enable it before creating `kitShader` materials.

## 8. Testing on a VM

```
sh tests/book-kit/tools/setup.sh gpu
node tests/book-kit/tools/webgpu/shoot.mjs ./webgpu.js /tmp/out --tier high --shots hall,table
node tests/book-kit/tools/webgpu/check.mjs cast [--family skin] [--params '{...}'] [--bake] [--out /tmp/m.jpg]
node tests/book-kit/tools/webgpu/compare.mjs ./webgpu-check.js /tmp/cmp     # gl | gpu | difference
node --test tests/book-kit/test/webgpu-select.test.mjs tests/book-kit/test/webgpu-fallback.test.mjs
```
`tools/shoot.mjs … --gfx webgpu` works too. Always force `?gfx=webgpu` on these VMs.

Chrome 159 blocklists Mesa lavapipe for WebGPU (crbug.com/40057808), so WebGPU runs on SwiftShader. With `--use-angle=vulkan` the canvas presents white. `impl.capture()` reads back from a render target and works with any flags; the flags in `tools/webgpu/browser.mjs` also present. Expect 0.2–10 s per frame.

Scenes: `harness/webgpu.js` (hall; shots `hall windows table floor reverse night day`), `webgpu-check.js` (whole API, both backends), `webgpu-basic.js`, `webgpu-materials.js?family=skin&module=cast`.

Which r188 features were kept, and why: `FEATURES.md`.
