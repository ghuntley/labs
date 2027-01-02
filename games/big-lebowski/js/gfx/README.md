# Renderer

`View` in `view.js` loads a set, lights it and draws each frame. Tuning values live in `tuning.js`.

## three.js

three.js r188 is vendored in `vendor/` and re-exported by `three.js`. Import it from there. Preload path: `js/gfx/vendor/three.module.min.js`.
Rebuild with `node tests/big-lebowski/gfx/vendor.mjs`.

The build keeps the shading interface the game's shaders were written against, so existing `onBeforeCompile` patches work unchanged:
- `material.diffuseColor` excludes the metal share and `material.specularColor` includes it. Environment irradiance is `iblIrradiance`.
- The `RE_Direct` lines, `vec3 clearcoatSpecularDirect` and `void RE_Direct_Physical(` keep their r170 wording.
- `textureCubeUV(envMap, dir, roughness)` and `ENVMAP_TYPE_CUBE_UV` still work.
- `vColor` is a `vec3` unless the geometry has vertex alpha.
- Matrices edited by hand with `matrixAutoUpdate = false` are picked up without flagging.
- The sun's shadow map is a depth texture read through `sampler2DShadow`. Use `light.shadow.map.depthTexture`. The old `unpackRGBAToDepth(textureLod(directionalShadowMap[0], ...))` lookup in a vertex shader is rewritten automatically.

New shading from r188: multi-scattering compensation, energy kept between specular and diffuse, the newer sheen, multi-bounce occlusion.

`hook({ name, key, compile, draw })` in `hooks.js` reaches every material the renderer compiles. Uniforms put in `SHARED` go to every built-in material.

## Shot lighting

In conversation shots the renderer lights the person on screen, and up to two others near them. It picks the nearest strong source (a lamp, a window, a fire, the sun or moon), keys the face from that side with a real shadow, holds the shadow side at a set level and adds a restrained rim. The light falls on people only. Nothing needs to be written for this to happen.

To steer it, give `light` settings in any of these places. The most specific one wins.
- a camera: `g.camera({ pos, at, light: {...} })`, `single('walter', 'cu', { light: 'moody' })`, `coverage(g, 'me', 'walter', { light })`, or the object a camera function returns
- the script: `g.light({...})`, and `g.light(null)` to return to the default
- the scene: `{ id, set, light: {...}, *run(g) {} }`
- the set: `s.extra['opts'] = {'light': {...}}` (lies underneath the others)

`light` may be `false` (no shot light), `true` (the default, at any distance), a number (strength), a preset name, or an object:

| Setting | Meaning |
| --- | --- |
| `side` | `'left'` or `'right'` of the frame, `-1`/`1`, `'short'` (the cheek turned away from the lens), `'broad'`, or `'auto'` |
| `angle` | degrees round from the lens: 0 frontal, 45 three-quarter, 90 from the side, 150 from behind. A negative angle also means left |
| `height` | degrees above eye level. Negative lights from below |
| `strength` | brightness of the lit side. 1 is normal for the place. `ev` gives the same in stops |
| `fill` | light on the shadow side as a share of the lit side. 0.15 is dramatic, 0.3 natural, 0.5 flat |
| `rim` | strength of the edge light. 1 normal, 0 none |
| `colour` | colour of the key (`color` works too). `fillColour` and `rimColour` likewise |
| `preset` | one of `auto soft hard side front back top low moody silhouette fire candle moon natural off` |
| `from` | where the light comes from: `[x, y, z]` or an anchor name. The key swings toward it; `exact: true` puts it exactly there |
| `soft` | softness of the shadow, 1 normal. `shadow: false` or 0..1 |
| `subject` | whom to light |
| `others` | share given to others near the subject (0.85). `solo: true` lights the subject alone |
| `amount` | 0..1, how far the rig replaces the scene's own light on the person |
| `keep` | most of the scene's lamp light left on the person. `keepSun` for the sun |
| `tint` | 0..1, how much colour the key takes from its source |
| `reach` | metres down the body over which the key falls off |
| `flicker` | `'fire'`, `'candle'`, a number, or `false` |
| `wide` | `true` keeps the rig at any distance; a number is the frame height in metres where it has faded out |
| `rimAngle`, `rimHeight`, `rimSide: 'same'`, `specular`, `fade` (seconds), `track: true` (re-aim every frame) | |
| `game`, `play` | share of the rig in game cameras (default 1 when asked for) and in free play (default 0) |

Without settings the rig runs in conversation shots up to about 4.5 m of frame height (7 m in the dark) and in game cameras closer than 2.2 m. Outdoors in full sun the sun stays the key and the rig only bounces light back and lifts faces in shade. Naming a preset (other than `auto` or `natural`), an `angle`, a `side`, a `colour` or `from` gives a full key there too.

Fields changed in place, for example with `g.tween(o, { strength: 0.5 }, 2)`, are followed.

`v.rig.info` reports what was chosen: subject, place, side, angle, height, source.

### Replacing the old camera fill
`g.vars.key` (the `key()` helpers in each act's `lib.js`) still works. While the rig is on, that light is taken off the people, half of it stays on the set, and its colour and strength nudge the rig. To drop it, delete the `key(g, ...)` calls. Where a scene needs something particular, replace the call with `g.light({...})`. `g.light(false)` also silences an old fill.

Other `v.addLight(..., 'fill')` lights motivate the rig weakly. Set `l.quiet = true` on one that should not.

## Temporal antialiasing

On `high` and `ultra` frames are jittered and gathered over time, with motion vectors for the camera, moving objects, skinned figures, instances and hand-written vertex shaders. `low` and `medium` use FXAA. When resolution is lowered for speed, the scene is drawn smaller and rebuilt at full size.

- `v.cut()` drops the history. The stage calls it on cuts, and large camera jumps are caught too.
- `v.settle(n)` gathers `n` more frames of the moment just drawn.
- Motion blur follows `v.comfort.motion`. `g.grade.blur` scales it per scene (0 off).

Hints on `object.userData` or `material.userData`, all optional:

| Hint | Meaning |
| --- | --- |
| `reactive` | for transparencies: `true` sheds history quickly (particles), `0.4` mildly, `false` not at all. Particles, points and time-driven shaders default to `true`, other unlit transparencies to mild, lit glass and decals to `false` |
| `loose` | 0..0.9 for opaque surfaces whose picture changes without moving. Surfaces showing a render target default to 0.5 |
| `velocity` | `false` to ignore an object's motion, or `{ vertexShader, uniforms, pars, prev, defines }` for geometry shaped in a built-in material's vertex shader. `prev` is GLSL that moves `transformed` back to where it was |
| `cover` | on a material with `alphaTest`: dither the edge so it resolves smoothly |

Hand-written `ShaderMaterial` vertex shaders are followed automatically, including `float`/`vec` uniforms and `DynamicDrawUsage` attributes that change.

A whole world sliding past a still camera is described once: `v.flow = { at: [x, y, z], still: [x0, y0, z0, x1, y1, z1], within: [...] }`. `at` is how far it has travelled in total, `still` a box that stays put, `within` the box that moves.

### Dithered coverage in shaders
`TEMPORAL_PARS` from `hooks.js` declares, for any fragment shader:
- `float gfxDither(vec2 fragCoord)`: noise in 0..1 that changes every frame while frames are gathered.
- `bool gfxCut(float coverage)`: true when the pixel should be discarded. Under TAA the share kept equals `coverage`; otherwise it cuts at 0.5.
- `gfxT.y` is 1 while frames are gathered.

The renderer inserts these into every built-in material on TAA tiers, guarded by `GFX_TEMPORAL`. To use them on every tier, paste `TEMPORAL_PARS` into the shader yourself. The fixed pattern `fract(52.9829189 * ...)` and `alphaHash` are converted automatically. `actorQuality.taa` says whether TAA is on.

## For character materials
The rig enters any `MeshStandardMaterial` with `userData.kind` (or `userData.rig`) on a mesh under a root named `fig:*`, through three.js's own light loop and `RE_Direct`. It expects each such material to belong to one figure. When a figure carries the meter uniforms of `cast/fig/host.js` (`lightU.uLG0` ... `uLRaw`, `metered`), the rig reads and adjusts them; without them it measures the light itself.

## Switches
`?taa=0|1`, `?upscale=0.5..1`, `?blur=0`, `?light=0`.

## WebGPU
Not used. r188's compute lighting and bakers (`ClusteredLighting`, `RayTracedRadiosity`, `LightMapper`, VXGI) need `WebGPURenderer` and TSL, which would mean rewriting every custom shader here, and the light mapper needs light-map UVs our per-vertex bake does not have. `TRAANode`, `TAAUNode` and `FSR1Node` informed the GLSL in `taashaders.js`.

## Checks
`node --test tests/big-lebowski/gfx/gfx.test.mjs` and `node tests/big-lebowski/gfx/check.mjs [--q low]`.
