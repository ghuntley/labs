# gfx: renderer

`createRenderer(canvas, { tier, capture, assets, settings })` returns `R`. Everything in the original placeholder contract still works.

## Quick start in a set view

```js
export async function build({ R, THREE, root }) {
  root.add(await R.loadModel('assets/quest/hall.glb'));
  const floor = new THREE.Mesh(new THREE.BoxGeometry(20, 0.2, 20), R.material('flagstone', { wear: 0.6, grime: 0.4 }));
  floor.receiveShadow = true; root.add(floor);
  R.addLight({ pos: [3, 2.5, 0], color: '#ff9a48', intensity: 14, range: 10, flicker: 'fire' });
  R.addVolume({ type: 'shaft', pos: [6, 7, -4], to: [2, 0, 0], radius: 1.2 });
  return {};
}
```

## Materials: `R.material(id, opts)`

Every id in `MATERIALS` has a scanned or authored PBR surface. Results are cached and shared; pass `unique: true` for a private copy. Textures stream in, and `R.endSet` waits for them. `await R.loadMaterials([...ids])` preloads.

| Option | Meaning |
| --- | --- |
| `tint` | **Recolours** the surface so its average colour becomes `tint`, keeping the texture's detail. `'#3a6a9a'` on `velvet` gives blue velvet. Patterned surfaces (`tapestry`, `stained_glass`, `books`) multiply instead. `mul` is a plain multiplier. |
| `rough`, `metal` | Absolute roughness and metalness, 0..1. |
| `scale` | Texture size multiplier. 2 makes stones twice as large. |
| `wear`, `grime`, `wet`, `moss` | 0..1. Edge wear, dirt and streaks, wetness with puddles, moss in joints and on top faces. Unset values follow the look. |
| `pom` | Relief depth in metres, or `true`/`false`. `carve: false` keeps outlines straight. |
| `sss`, `sheen`, `coat`, `rim`, `normal` | Subsurface scattering, cloth sheen, clear coat, rim light, normal strength. |
| `emit`, `emitK` | Glow colour and strength. On `emissive`, `stained_glass` and `window`, `emitK` scales the built-in glow. |
| `double`, `opacity`, `wind` | Two-sided, transparency, sway amount. |
| `uv` | `'auto'` (default), `'mesh'` or `'box'`. |

UVs are in metres with +V up. three.js primitives with 0..1 UVs are box projected automatically when their density is far from 1 per metre. Meshes present when the set finishes loading get silhouette carving and edge wear; call `R.prepare(obj)` for meshes added later.

Added ids: `wood_fine` (polished furniture), `wood_light`, `wood_panel`, `bark_birch`, `autumn_leaves`, `stone_trim` (pale ashlar), `terracotta`, `gingham`, `books` (spines), `window` (leaded panes that glow at night), `ash`, `snow`. Surface names such as `stone`, `wood`, `metal` and `carpet` map to sensible defaults.

## Custom materials: `R.shade(mat, opts)`

Brings any `MeshStandardMaterial` or `MeshPhysicalMaterial` into the shared lighting. An existing `onBeforeCompile` keeps working, and `mat.clone()` keeps the shading. Standard materials that were never shaded are adopted automatically (opt out with `mat.userData.noShade = true`).

- `kind`: `skin cloth fur hair foliage food wax eye metal stone wood ground character`. Each sets rim, subsurface, sheen and character fill.
- Overrides: `sss`, `sssColor`, `thin` (back-lit translucency), `rim`, `sheen`, `fill` (shaped key that keeps faces readable in play), `coat`, `wear`, `grime`, `moss`, `wet`.
- `wind`: sway in metres-ish units; `windHeight` ramps it from the object's base.
- `pom`: depth in metres, with height in the blue channel of `normalMap`.
- Character fill and the stronger rim switch on automatically for materials used on figures. Force it with `character: true|false`.
- Calling `R.shade` again on the same material updates its values, for example `R.shade(mat, { kind: 'skin', wet: 1 })`.
- `mat.u.uHit.value.set(r, g, b, a)`: positive `a` flashes the surface, negative `a` adds an aura on the silhouette.

## Models: `R.loadModel(path, { shadow, tint, materials, shade })`

Materials named `lib_<id>[__tag]` use the library, with glTF extras as options. Vertex colours on `lib_` meshes multiply the surface colour (`vcol: 0` in extras ignores them). Others go through `R.shade`. Nodes `col_*` are hidden and extras `noshadow` skip shadows. `materials: { id: opts }` overrides per model. Use `tests/shrek-the-third/gfx/s3blend.py` to export from Blender.

## Batched surfaces: `R.kit`

One material that draws many library surfaces in a single call. Each vertex names its surface. `world/` and the quest sets are built on it.

```js
await R.kit.use(['brick', 'timber']);          // claim texture slots (R.endSet waits for them too)
geo.setAttribute('s3m', new THREE.BufferAttribute(m, 4, true));   // Uint8Array, see below
geo.setAttribute('s3c', new THREE.BufferAttribute(c, 4, true));
geo.setAttribute('s3s', new THREE.BufferAttribute(s, 4));         // Float32Array
const mesh = new THREE.Mesh(geo, R.kit.material({ grime: 0.6 }));
mesh.customDepthMaterial = R.kit.depth();      // only needed when vertices sway
```

| Call | Meaning |
| --- | --- |
| `material(o)` | Shared material. `double`, `tint` (recolours vertices flagged tintable), `glow` (emission multiplier), `grime`, `moss`, `wet`, `autumn`, `see` (dissolves between camera and player), `held` (clean, with character fill), `unique`. `mat.u.uKHit.value.set(r, g, b, a)` flashes it. An `InstancedMesh` with `instanceColor` recolours tintable vertices per instance. |
| `index(id)` | Byte written to `s3m.x` for a library id, alias or finish. |
| `ids` | Every id in index order. |
| `use(ids)` | Claims texture slots for ids or indices and resolves once loaded. |
| `depth()` | Shadow material that follows the same wind. |
| `trim()` | Starts a new round of slots. `R.beginSet` already does this, and calling it again while that set is being built changes nothing. `kitTrim` exported by `materials.js` is the same function. |
| `keep(obj)` | Claims slots for every kit mesh under `obj`. |
| `slots`, `stats()` | Limit for this tier, and `{ slots, allocated, used, missed, has(id) }`. |

Vertex attributes, besides `position`, `normal` and `uv` (metres, +V up):

| Attribute | Contents |
| --- | --- |
| `s3m` | Normalised bytes: index, emission × 8, wind × 2, flag bits. |
| `s3c` | Normalised bytes: sRGB tint and its amount. |
| `s3s` | Floats: curvature (1/m) for carving round shells, edge exposure 0..1, occlusion 0..1 (0 is open), and 1 when `s3e` holds edges (2 wears those edges without carving). |
| `s3e` | Optional floats: distance in metres to up to four convex edges of the face, 1000 for none. |

Flag bits: 1 tintable, 2 glossier, 4 matter, 8 never carve, 16 emission follows dusk, 32 keeps its colour in autumn. Keep one index per triangle.

Finishes without a texture cost no slot: `matte satin gloss chrome glow flesh gem rubber gilt`.

**Texture slots.** The array grows as needed up to `R.q.kit[1]`: 40 on `min`, 44 on `low` and `medium`, 48 on `high`, 56 on `ultra`. Each set starts a fresh round, so slots left by earlier sets are reused. Kit meshes still in the scene keep theirs, and meshes present when the set finishes loading, or added later, are claimed automatically. Claim the largest surfaces first; beyond the limit a surface draws in its average colour.

## Shader hooks: `R.patch(mat, spec)` and `R.maps(id)`

`R.patch` puts your own GLSL inside the shared lighting of a `MeshStandardMaterial` and returns the material. `mat.u` holds its uniforms.

| Field | Where it goes |
| --- | --- |
| `key` | Required. Materials with the same key share a program. |
| `uniforms` | `{ name: { value } }`. Add `shared: true` to share one with clones. |
| `vHead`, `fHead` | Declarations. |
| `vNormal`, `vBegin` | After `objectNormal` and `transformed` are set. |
| `vWorld` | Adjust `s3w`, the world position. `windAt(pos, amount)` returns a wind offset. |
| `fMap` | Replaces `map_fragment`. |
| `fColor` | Replaces `color_fragment`. |
| `fSurf` | After vertex colour, before alpha. Set `diffuseColor` and the `g*` values here. |
| `fRough`, `fMetal`, `fNormal` | Replace those chunks. Declare `float roughnessFactor` or `float metalnessFactor`, or set the view-space `normal`. |
| `fNormalPost` | After the normal is final. |
| `fEmit` | After `totalEmissiveRadiance` is set. |
| `fPre`, `fLight` | Before and after occlusion, fill and rim are applied to `reflectedLight`. |
| `fEnd` | Before output, on `outgoingLight`. Fog follows. |
| `chain` | `true` keeps an existing `onBeforeCompile`. |
| `fig` | `true` for surfaces worn by figures, so shot lighting reaches them. |
| `dither` | `true` treats the whole surface as fine dithered coverage under temporal antialiasing. |

Values to set per fragment: `gAO`, `gSun` (extra sun shadow), `gRim`, `gSss`, `gSssC`, `gThin` (translucency), `gSkin`, `gSheen`, `gCoat`, `gFill`, `gBounce`, `gFog`, `gAdd` (added indirect light).

Available: `vW` (world position), `gWN` (world normal), `uTime`, `uWind`, `uSunD`, `uSunC`, `uAmb`, `uAmbG`, `uWet`, `uAge`, `uEnvK` (y ground height, w dusk), `uLeaf`, `uPush`, `uSee`, `tNoise`, `tWear`, the helpers `sat sat3 luma hash12 hash13 ign fogAmt applyFog`, and the define `S3Q` (0 on `min` to 4 on `ultra`).

`R.maps(id)` returns the raw textures of a library surface, or null for an unknown id. `a` and `n` are ready-made uniforms that fill in as they load: `a` is sRGB colour, `n` holds the normal's x and y in red and green and height in blue. Rows run top first. Also `tile` (metres per repeat), `mean` (linear rgb), `rough` and `ready`.

## Looks: `R.setLook(id, over, seconds)` and `def.env`

All 31 looks in `LOOKS` are defined in `looks.js`. `def.env` and the `over` argument of `g.look(id, over, dur)` accept:

| Key | Value |
| --- | --- |
| `interior` | Indoor looks are interiors already. An outdoor look (say `night`) used in a set marked `interior` keeps its sky. `false` turns an indoor look's backdrop off. |
| `sun` | `false` or `{ dir:[x,y,z]` (toward the sun) or `el, az` in degrees, `color, intensity, shadow` (0..1 or false), `shadowRange, disc }` |
| `sky` | `'#rrggbb'` flat colour, `false`, a probe name, or `{ zenith, horizon, ground, glow, glowK, intensity, clouds, cloudLit, cloudDark, stars, moon, disc, discSize, probe, visible }` |
| `fog` | density number, `false`, or `{ color, density, falloff, height, max, sun, start, exact }`. `height` is the world height where fog is densest; it defaults to `groundY`. `exact: true` keeps fog and haze as authored. |
| `ambient` | number or `{ intensity, color, ground }` |
| `wind` | strength number (1 is a breeze, 3 a storm), `[x, z]` vector, or `{ strength, dir }` |
| `rim` | number or `{ intensity, color }` |
| `grade` | `{ exposure, bloom, saturation, contrast, vignette, grain, shadows:[r,g,b], highlights:[r,g,b], lift, gain, toe, calm, autoExposure }` (also accepted at top level) |
| `autoExposure`, `haze` | See Exposure, grade and haze. |
| weather and mood | `wet wind clouds stars lightning gale waves volumetrics rays bounce fill lamps lampGlow windows dream sepia soft ao gi contact cloudShadow` |
| ageing | `age moss dust soot` (0..1) applied to every library surface |
| `autumn` / `leaf` | 0..1 autumn shift, or an `[r,g,b]` multiplier for foliage |
| `lights`, `volumes` | arrays passed to `addLight` and `addVolume` |
| `shotLight` | Default light on characters in staged shots; see Shot lighting. |
| `probe` | HDRI used for lighting: `day golden dawn overcast night storm hall chapel hearth tavern crypt theatre studio` |
| `shadowRange`, `near`, `far`, `groundY` | numbers |

`gale: 0..1` (1 in `storm`) brings a heavy cloud deck down to the horizon and turns the sea slate-coloured. `waves` above 1.3 adds whitecaps and wind-drawn foam to the sea.

Indoor looks let part of the key light through ceilings (`sun.shadow` 0.6) so closed rooms keep their form. Set `sun: { shadow: 1 }` when real window openings should shape the light.

## Exposure, grade and haze

Each look carries a grade fitted to measured frames of the film (`FIT` in `exposure.js`): a small exposure correction, a white balance, how far deep shadows open and how far very vivid colour is eased. It applies on top of what a set authors, so existing `env` values keep their meaning.

On `low` and up the renderer meters the frame on the GPU and eases exposure part of the way toward the look's target, inside limits of about one stop per look. The middle of the frame and the subject of a staged shot count for more, and bright highlights hold back any opening up. Cutscenes may go darker and open up less than play. Darkening through `g.grade({ exposure })` is left alone. Under `?trailer=1` the meter settles at once on cuts, seeks and stills.

- `autoExposure: false` turns metering off for a set. A number sets its strength (0..1, default 0.65). `{ strength, target, down, up, ev }` sets the target level, the limits in stops and a fixed offset in stops.
- `toe` (0..1) opens deep shadows before tone mapping. `calm` (0..1) eases strongly saturated colour. `contrast` turns about the look's middle grey and never clips to black.
- `R.meterInfo()` returns `{ ev, level, high, lim, settings }` or null. It stalls the GPU, so keep it for tools.

Heavy fog is thinned, the air just in front of the lens stays clear, and very bright fog, volumetric haze, mist banks and backdrop haze are held back. `dream`, `memory`, `magic` and `neutral` keep theirs, and storms keep half. `fog: { exact: true }` or `haze: 1` keeps everything as authored; `haze` between 0 and 1 blends.

`?gfx=nometer` and `?gfx=nohaze` switch these off for comparison.

## Lights

`R.addLight({ type:'point'|'spot', pos, target, color, intensity, range, angle, decay, flicker, priority, follow, offset, beam, glow, name, keep })`

Units and falloff match three.js `PointLight`/`SpotLight` (decay 2). Defaults: intensity 15, range 12 for points; 20, 15 and angle 0.6 for spots. `flicker`: `true`, a number, `'fire'`, `'candle'`, `'pulse'` or `'magic'`. `follow` is an Object3D or actor. `beam: true` (or a strength) adds a visible cone to a spot. The nearest lights get real slots (2 to 14 by tier).

The handle has `position`, `color`, `intensity`, `distance`, `target.position`, `visible`, `set(opts)` and `remove()`.

`R.flashLight(pos, color, intensity, range, life)` or `R.flashLight({ pos, color, intensity, range, life })`.

## Shot lighting

In a staged shot (`g.cam.shot`, `frame`, `cover`, `frameAll`, `orbit`, and `drive` inside a cutscene) the renderer finds the subject, turns the scene's own light down on them and keys them from the side the set's light comes from. A controlled fill opens the shadow side and one rim separates them from the background. Only the subject, up to three others in the same shot and what they hold are affected; the set is untouched. Outdoors, a sun that already falls well on the face stays the key, and a sun behind the subject stays on as their rim. The rig fades out on wide shots.

It works with no changes. To steer it:

```js
// one shot
g.cam.cover(shrek, 'close', { light: 'dramatic' });
g.cam.shot({ pos, look, subject: fiona, light: { preset: 'soft', side: 'left', ev: 0.5 } });
g.cam.frame(donkey, 'medium', { light: false });

// a whole set or variant, or a look change through g.look(id, { shotLight })
env: { shotLight: { from: 'hearth', fill: 0.25, zones: [{ box: [10, -5, 20, 5], light: 'moon' }] } }

// the rest of the beat, from a script or a view
g.view(V => { V.R.shotLight?.({ preset: 'fire', from: [0, 0.5, 2] }); });
R.shotLight(null);   // clears
```

Layers apply in this order, later ones winning: the look's defaults, `env.shotLight`, its matching zone, `R.shotLight()`, the shot's `light`. `R.shotLight` lasts until the beat ends; `{ hold: true }` keeps it for the life of the set, which is the default when called while a set is built.

A description is a preset name, `false` (off), `true` (on, even in a wide shot), a number (`gain`) or an object. A `light` given on the shot itself applies at full strength whatever the framing.

Presets: `auto three side back front top under soft hard dramatic villain silhouette natural fire candle moon stage off`. `'auto'` drops earlier layers.

| Field | Meaning |
| --- | --- |
| `preset` | Starting point for the other fields. |
| `strength` | 0..1 blend between the scene's light and the rig. |
| `gain`, `ev` | Brightness of the whole rig, as a multiplier or in stops. |
| `key`, `rim` | Multipliers, 1 is normal for the look. A colour given here sets `color` or `rimColor`. |
| `fill` | Light on the shadow side as a share of the key, about 0.12 (moody) to 0.45 (open). |
| `level` | Absolute key level after exposure, in place of the look's (0.45 at night to 0.95 by day). |
| `color`, `fillColor`, `rimColor` | Override the colours taken from the set. `tint` 0..1 is how much of the source's colour the key takes. |
| `angle`, `elevation` | Degrees. `angle` runs from the lens (0) past the side (90) to behind (180). Giving either pins it. `range: [lo, hi]` lets the motivating light move the key within limits. |
| `side` | `'left'`, `'right'` (on screen), `'short'` (the side the face turns to) or `'broad'`. |
| `from` | What motivates the key: a light's `name`, `'sun'`, `[x,y,z]`, a mark, prop or actor. `motivate` 0..1 is how far the key leans toward it. |
| `pos` | Puts the key exactly at a point. |
| `soft`, `shadow`, `specular` | Softness of the key (0.4 hard to 2 broad), strength of the shadow the subject casts on themselves (0..1 or false), highlight multiplier. |
| `penumbra` | Width of the edge of that shadow alone (1 normal, 0.5 crisper, 2 broader). |
| `reach`, `dist` | How far down the body the key carries, and how far off it sits, in person-sized units. |
| `flicker` | As for lights. `false` stops the key following a flickering source. |
| `rimAngle`, `rimElevation`, `rimSide` | `rimSide` -1 is opposite the key, 1 on its side. |
| `keep` | 0..1 share of the scene's light left on the subject. `keepSun`, `keepLamps`, `keepAmbient` separately. `keepSun: true` makes the real sun the key. |
| `subject`, `with` | Who to light, and others to light with them. `second` scales their light; `group: false` lights only the subject; `cross: false` keys everyone from the same side. |
| `at`, `size`, `radius` | Light whatever figures stand at a point instead of following an actor. |
| `wide` | `[from, to]` frame height in metres over which the rig fades out (default `[2.4, 6]`), a number, or `true` to keep it at any distance. |
| `lock`, `track` | `lock: 'world'` fixes the key in the world (default for orbits). `track: false` stops it following the head. |
| `play` | 0..1 strength of the rig on the player outside staged shots. A `light` on `g.cam.follow` does the same. |
| `fade` | Seconds to ease changes within a shot. Cuts are instant. |
| `zones`, `zone` | In `env.shotLight`: `[{ box: [x0,z0,x1,z1] or [x0,y0,z0,x1,y1,z1], light }]` chosen by where the camera looks, or `zone(point, g)` returning a description. |

`R.addLight` takes `name` (for `from`) and `keep: true` for a light the rig must leave alone. Flashes are always left alone.

`R.shotInfo` reports `{ on, strength, subject, others, side, angle, elevation, key, fill, rim, keep, level, dir, color, source, sun, shadow, preset }`.

Outside the rig every character gets a shaped fill from above and to the side the scene's light leans to, so play stays readable. `env.fill` scales it.

The rig runs on `low` and up; `high` and `ultra` add the subject's own shadow map. In close-ups that map closes in on the head. Both sides of every casting mesh are drawn into it, so noses, brows and chins throw shadows that start where they touch and soften with distance. When the real sun is the key, this map replaces the coarser shadow the subject casts on themselves, while shadows from the set still fall on them. `?gfx=noshot` switches the rig off for comparison.

For custom character shaders: `S3_FIG` is defined in both stages when the rig is compiled in. In the fragment stage `gRig` is the rig's weight on this figure. After the lights, `uSunD` and `uSunC` describe whichever of the sun and the key is stronger. A shader that replaces `RE_Direct` and needs the unshadowed light colour can `#define S3_RAW(c) ...` in its declarations. `R.patch` accepts `fig: true`.

Hooks for the face shadow, in the same shaders (guard with `#ifdef S3_FIG`; `S3_RIGSH` is defined where the map exists):

- `gRigShK` (default 1), set before the lights, scales how much of the shadow a fragment takes. Meshes with `receiveShadow = false` take half.
- `gRigSh` holds the shadow at this fragment (1 lit) from `RE_Direct` onward.
- `#define S3_VOLUME` in the declarations keeps the authored normal on the back faces of double-sided cards, as hair that stands for a volume wants. `R.shade(mat, { softNormals: true })` and the cast's strand shader get it automatically.
- `mesh.userData.faceShadow = true|false` overrides `castShadow` for this map alone, for instance to let hair cards with a `customDepthMaterial` cast onto the face. `material.shadowSide` overrides which sides cast.

## Volumes

`R.addVolume({ type, pos, to | dir, length, radius, radius0, angle, size, color, intensity })` → `{ object, intensity, set(o), remove() }`.
Types: `shaft` (sunbeam), `beam`/`cone`/`spot`, `fog` (a bank filling `size`), `glow`.

## Water and mirrors

`R.addWater({ kind:'sea'|'pond'|'swamp'|'river'|'fountain', y, pos, size:[w,d] | radius, round, yaw, waves, color, shallow, flow:[x,z], foam, ripple, scum, opacity, reflect, ground, geometry })`
→ `{ object, heightAt(x, z), set(o), remove() }`. A `sea` without `size` reaches the horizon. With `def.terrain` (or `ground(x, z)`) shores get depth colour and foam. `R.waterAt(x, z)` returns the surface height or null.

`R.addReflector({ pos, size:[w,h], yaw | normal, round, tint, strength })` makes a mirror. `R.addReflector({ object, strength: 0.4, floor: true })` lays reflections over an existing floor. Below `medium` mirrors fall back to a polished material. Reflections are drawn only while their surface is in view; `R.noReflect(obj)` leaves fine detail out of water and floor reflections.

## Temporal antialiasing and motion blur

On `medium` and up the renderer gathers several jittered frames into each picture. Camera motion, skinned characters and, on `high` and `ultra`, every moving mesh and instance carry their own motion vectors. Occlusion, bounce, shafts and soft shadows change their sampling each frame and are smoothed with the rest. When the frame rate drops the scene is drawn smaller and rebuilt at full size. History is dropped on camera cuts, jumps and instant look changes. `low`, `min` and devices without float targets keep the older path.

- `R.taa` says whether it runs (`R.q.taa` is 0 when it does not). `R.setTAA(false)` switches to the fallback. `R.taaFrame` steps 0..63 with every frame gathered.
- `?gfx=notaa`, `noblur`, `scale=0.6` (force upscaling) and `settle=N` are for comparison.
- Stills: `capture.settle()` and `capture.grab(canvas)` gather `R.settleFrames` frames. Tools that only call `capture.step` get a few warm-up frames after each cut.
- Motion blur runs on `high` and `ultra`, mostly on things that move by themselves. It follows `settings.motion` down to zero, and `R.settings.motionBlur` (0..1) scales it alone. Tuning lives in `tuning.js`.

**Hair, fur and other partial coverage.** In any shaded or patched fragment shader, including code chained after `R.shade`:

```glsl
s3Cover(cov);          // keeps a share cov of the fragments; a plain cut at .5 without TAA
s3Cover(cov, seed);    // seed tells stacked layers apart (per card or strand); by default depth does
s3Cut(alpha, .5);      // a cut-out with an edge softened over a pixel
float n = s3Dither();  // 0..1 noise that changes every frame; set gDither = 1. where you use it
#ifdef S3_TAA
#endif
```

Pixels drawn this way, and the gaps between them, keep a longer history, follow the motion of the nearest strand and are sharpened gently. `alphaTest`, `alphaHash` and `alphaToCoverage` on shaded materials use this automatically, as does hand-written interleaved gradient noise. `R.shade(mat, { dither: true })`, `R.patch(mat, { dither: true })` or `mat.userData.dither = true` gives the same treatment to a whole material of fine geometry such as fur shells or real strands. `ign()` also changes every frame under TAA.

**Motion vectors** need no setup. `userData.velocity = false` on an object or material opts out (for instance fields that reshuffle). `{ prev, uniforms, reach }` supplies GLSL that moves `transformed` back to where it was a frame ago, for vertex-animated meshes; `reach` widens the depth match in metres. Fur shells share the motion of the body under them.

**Effects** are kept from smearing. Particles, sprites, animated shader materials and transparent meshes that move or fade count as effects; glass, decals, water, clouds and light volumes do not. `userData.reactive = true|false` on an object or material overrides that.

## Frame and quality

Tiers `min low medium high ultra` and `auto`. `R.q` keeps every original field. Resolution adapts to hold frame rate. `R.onTier(fn)` reports changes. `R.stats()` gives draw calls and triangles including shadow passes.

`R.render` draws every `POST` channel. The shell draws the letterbox for `bars`; the renderer adds a slight cinematic vignette with it.

Shared state for custom shaders: `R.uniforms` (`uTime uWind uSunD uSunC uAmb uFogC ...`), `R.fogUniforms()`, `R.glsl.FOG`, `R.sunDir`, `R.look`, `R.wind`. `R.track(promise)` makes loading wait; `await R.ready()`.

## Rebuilding

`python3 tests/shrek-the-third/gfx/textures.py` rebuilds textures and probes (needs numpy, scipy, pillow).
`node --test tests/shrek-the-third/gfx/*.test.mjs` runs the unit tests and `node tests/shrek-the-third/gfx/browser.mjs [--q low]` checks in a browser that each rendering technique changes the picture. `node tests/shrek-the-third/gfx/taa.mjs` checks temporal antialiasing, and `motion.mjs` beside it saves live frames of scripted camera and character moves.

`node tests/shrek-the-third/tools/shot.mjs --script tests/shrek-the-third/gfx/showcase.mjs` renders the showcase scenes. `node tests/shrek-the-third/gfx/shoot.mjs tests/shrek-the-third/gfx/showcase.mjs street,campfire` picks some and prints draw calls and triangles. `scenes.mjs` beside it holds plainer test scenes.

## three.js

`vendor/` holds three.js r188, rebuilt by `node tests/shrek-the-third/vendor/vendor.mjs`. The physical BRDF keeps the r180 interface: `material.diffuseColor` excludes metal, `material.specularColor` includes it, `BRDF_GGX(L, V, N, material)` and `iblIrradiance` exist, and `textureCubeUV` samples the cube PMREM. Shadow maps are depth textures read through `sampler2DShadow`.
