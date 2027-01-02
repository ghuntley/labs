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
| `follow` | 0..1, how far the level follows the brightness of the place (0.45). 1 keeps the face as bright as the room had it |
| `reach` | metres down the body over which the key falls off |
| `flicker` | `'fire'`, `'candle'`, a number, or `false` |
| `wide` | `true` keeps the rig at any distance; a number is the frame height in metres where it has faded out |
| `rimAngle`, `rimHeight`, `rimSide: 'same'`, `specular`, `fade` (seconds), `track: true` (re-aim every frame) | |
| `game`, `play` | share of the rig in game cameras (default 1 when asked for) and in free play (default 0) |

Without settings the rig runs in conversation shots up to about 4.5 m of frame height (7 m in the dark) and in game cameras closer than 2.2 m. Outdoors in full sun the sun stays the key and the rig only bounces light back and lifts faces in shade; in close shots the face gets a fine shadow of its own from the sun. Naming a preset (other than `auto` or `natural`), an `angle`, a `side`, a `colour` or `from` gives a full key there too.

Fields changed in place, for example with `g.tween(o, { strength: 0.5 }, 2)`, are followed.

The level is set against the exposure the shot opened on. Changes to `g.grade.exp` during the shot reach faces as they reach the set.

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
| `velocity` | `false` to ignore an object's motion, or a description for geometry shaped in a vertex shader (below) |
| `strand` | on an opaque material: `true` or 0..1. Thin or dithered geometry whose history is held steady |
| `cover` | on a material with `alphaTest`: dither the edge so it resolves smoothly |

Hand-written `ShaderMaterial` vertex shaders are followed automatically, including `float`/`vec` uniforms and `DynamicDrawUsage` attributes that change.

A whole world sliding past a still camera is described once: `v.flow = { at: [x, y, z], still: [x0, y0, z0, x1, y1, z1], within: [...] }`. `at` is how far it has travelled in total, `still` a box that stays put, `within` the box that moves.

`velocity: { now, prev, pars, uniforms, defines, vertexShader, fragmentShader, tolerance, always }`
- Built-in materials: `now` is GLSL that deforms `transformed` as the material does, `prev` moves it back to where it was a frame ago. Both run before skinning. `pars` declares what they use.
- `ShaderMaterial`: give a `vertexShader` that writes `gl_Position`. It is run twice; `bool gfxThen` (under `#ifdef GFX_VELOCITY`) is true for the previous frame, so it can read last frame's positions from another texture. `track: ['uName']` also supplies last frame's value of those uniforms.
- A depth-style `vertexShader` may use `skinMatrix`, `objectNormal` and `transformedNormal` as a lit material does.
- `fragmentShader` may `discard`. `tolerance` is the relative depth error accepted (0.03 for strands).

### Knowing whether TAA is on
`TEMPORAL` from `hooks.js`, the same object as `v.temporal` and `actorQuality.temporal`:

| Field | Meaning |
| --- | --- |
| `on` | frames are gathered on this tier |
| `frame` | index of the frame being drawn, 0 after a cut, counting frames gathered for a still |
| `age` | frames in the history |
| `jitter` | `[x, y]` offset of this frame in internal pixels |
| `phases`, `scale`, `width`, `height`, `bias` | length of the jitter sequence, internal over shown size, internal size, texture bias |
| `still` | true while `v.settle()` gathers |

It is updated just before the scene is drawn, so read it in `onBeforeRender` for the current frame. `actorQuality.taa` holds the same flag as `on`.

### Dithered coverage and strands in shaders
These are available in the fragment shader of any built-in material that names them, on every tier. A `ShaderMaterial` pastes `TEMPORAL_PARS` from `hooks.js` in front of its code.
- `gfxTaaOn`: true while frames are gathered. `gfxFrame`: the frame index. `gfxF.yz`: jitter, `gfxF.w`: scale.
- `bool gfxCut(float coverage)` and `gfxCut(coverage, seed)`: true when the pixel should be discarded. Under TAA the share kept equals `coverage` and the pixel is marked as a strand; otherwise it cuts at 0.5. Give overlapping layers different seeds.
- `float gfxDither(vec2 fragCoord)`: noise in 0..1 that changes every frame.
- `gfxStrand = 0..1`: marks this pixel as a strand without cutting.
- `gfxT.z`: texture bias, `gfxT.w`: the same as a scale on gradients.

Around marked pixels the resolve follows the nearest strand's motion, does not mistake gaps for disocclusion, gathers longer and clips more loosely, easing off as motion quickens. Draw strands opaque with depth writes. The fixed pattern `fract(52.9829189 * ...)` and `alphaHash` are converted automatically. The cast's strand grooms (`defines.C_STRAND`) are treated as strands without asking; `userData.strand = false` opts out.

## Subsurface scattering
On `high` and `ultra` the diffuse light on skin can be spread in screen space after shading and before frames are gathered. It is off until a material asks.
- `material.userData.scatter = true`, `0..1`, or `{ strength, mask: 'glsl expression' }`.
- Or set `gfxScatter = 0..1` per pixel in the fragment shader.
- Highlights stay sharp: the diffuse share and albedo are read from three.js's lighting. A shader that composes its own colour sets `gfxDiffuse` and `gfxAlbedo`.
- `gfxScattering` is true in the shader while the pass will run, so a material can drop its own wrap lighting there.
- `SCATTER` from `scatter.js` (`v.scatter`, `actorQuality.scatter`): `on` (offered on this tier), `active` (ran this frame), and the settings `strength`, `radiusM`, `falloff` (reach per channel), `weight` (share of each channel spread), `keepAlbedo`.
- `SCATTER.pass = ctx => target` replaces the built-in spreading. `ctx` is `{ renderer, post, scene, depth, camera, width, height, rect, settings, exposure, phase }`. `scene` is the HDR target; `MARK_PARS` gives `vec3 gfxScatterOf(float a)` (strength, diffuse share, albedo) to read its alpha. Return a target with the whole picture, or null.

Set `needsUpdate = true` after changing `userData` on a material already drawn.

## Light of the set
`SCENE` from `scenelight.js` (`v.sceneLight`, `actorLight.scene`) holds `exposure`, `base` (without the scene's trim), `indoor`, `night`, `place`, `sunDir`, `sun`, `sky`, `bounce`, `tint`. `SCENE.at(p, normal, { sun })` returns the irradiance a surface of the set receives there: `{ ambient, dir, lamps, sun, sunVis }`. The cast's meter is given the same exposure, and shaders can read `gfxS.z`.
`material.userData.sceneLight = true` gives any standard material the baked room light, bounce and reflections that props in the set get.

## For character materials
The rig enters any `MeshStandardMaterial` with `userData.kind` (or `userData.rig = 'skin' | 'hair' | 'eye' | 'cloth'`, `false` to opt out) on a mesh under a root named `fig:*`, through three.js's own light loop and `RE_Direct`. It expects each such material to belong to one figure. When a figure carries the meter uniforms of `cast/fig/host.js` (`lightU.uLG0` ... `uLRaw`, `metered`), the rig reads and adjusts them; without them it measures the light itself.

`v.rig.lightOn(figure)` returns `{ weight, at, dir, key, fillDir, fill, rimDir, rim, keep, uniforms }` for shaders that light themselves, or null.

The face shadow is cast by meshes with `castShadow` or a `customDepthMaterial`, and by spectacle frames (`glassesFrame`). `userData.faceShadow` on a mesh or material overrides that.

## Switches
`?taa=0|1`, `?upscale=0.5..1`, `?blur=0`, `?light=0`, `?sss=0|1` (1 also applies scattering to the cast's existing skin).

## WebGPU
Not used. r188's compute lighting and bakers (`ClusteredLighting`, `RayTracedRadiosity`, `LightMapper`, VXGI) need `WebGPURenderer` and TSL, which would mean rewriting every custom shader here, and the light mapper needs light-map UVs our per-vertex bake does not have. `TRAANode`, `TAAUNode` and `FSR1Node` informed the GLSL in `taashaders.js`.

## Checks
`node --test tests/big-lebowski/gfx/gfx.test.mjs` and `node tests/big-lebowski/gfx/check.mjs [--q low]`.
