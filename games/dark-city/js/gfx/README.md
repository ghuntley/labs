# gfx: renderer

`const R = await createRenderer(canvas, { quality, capture, settings })`

Everything in the contract works as specified. This file lists the details and the additions.

## Quick start

```js
R.beginSet({ id: 'hotel', look: 'interior', interior: true, bounds: [-3, 0, -4, 3, 3.2, 4] });
const floor = R.mesh(R.geo.plane(6, 8, { ground: true }), 'floorboards');
R.world.add(floor, R.box(1, 0.8, 0.5, 'woodDark', { pos: [0, 0.4, 0] }));
R.light({ pos: [0, 2.4, 0], color: 0xffc890, intensity: 10, range: 9, shadow: true });
R.light({ type: 'spot', pos: [0, 4, -9], through: [0, 1.7, -4], size: [1.2, 1.6], gobo: 'blinds', intensity: 300, range: 16, shadow: true });
R.decal('stain', [1, 2, -4], [0, 0, 1], 1.5);
await R.endSet();
R.render({ dt, time, focus: 4, aperture: 0, post: {} });
```

## Materials: `R.material(id, o)`

Returns a shared material at once; maps stream in. `await R.ready()` waits for them. `await R.preload(ids)` loads ahead.
Besides `MATERIALS`: `carpaint`, `skin`, `wax`, `matte`, `metal` (plain tintable metal), `window` (opaque dark glass).

| Option | Meaning |
| --- | --- |
| `color` | The colour the surface should have. Its average becomes this colour and the pattern is kept. |
| `tint` | Multiplies the surface colour instead. |
| `rough` | Mean roughness; variation in the map is kept. |
| `metal` | Metalness. |
| `scale` | Size of the pattern: 2 doubles it. Number or `[u, v]`. |
| `offset` | `[u, v]` shift in metres. |
| `wear`, `grime` | Multipliers on edge wear and on dirt and weathering. 1 is normal, 0 is clean. |
| `worn` | Colour uncovered by wear. |
| `wet` | 0..1 fixed wetness. Omit to follow the weather. |
| `emit`, `emitK` | Emission colour and strength. `emitTex` 0..1 lets the pattern modulate it. |
| `pom` | `false`, or relief depth in metres. |
| `clip` | `false` keeps relief from cutting the silhouette. |
| `sss`, `trans`, `sheen`, `coat`, `rim` | Scattering, translucency, cloth sheen, clear coat, rim light. |
| `bump` | Normal strength multiplier. |
| `seam` | Panel joints: `[w, h, width?]` in metres, a number, `true` or `false`. |
| `side` | three constant or `'double'`, `'back'`, `'front'`. |
| `opacity` | Transparency. For `glass`, how much body the pane has. |
| `proj` | `'box'` projects in object space, `'world'` in world space, `'uv'` insists on the mesh UVs. |
| `unique` | Return an unshared copy. |

UVs are in metres. Stock three primitives (`BoxGeometry`, `PlaneGeometry`, ...) given a library material are projected in metres automatically.

`R.glow(color, k, { map, opacity, additive, side, unique, fog })` is an unlit emissive material. Values above 1 bloom.

## Surfaces of your own

Maps kept in another package's `assets/` folder can join the library and take its relief, weathering, wear and rain.

```js
import { registerSurface, registerSurfaces } from '../../gfx/registry.js'; // no three.js; safe at module load
registerSurface('act7/soot', { path: 'act7/tex/soot', avg: [0.056, 0.053, 0.051, 0.86], like: 'brickDark', m: 1.9 });
registerSurfaces(AVG, { path: 'act7/tex', prefix: 'act7/', kind: 'stone' });
R.material('act7/soot', { wet: 0.5 });
```

The same is on the renderer as `R.registerSurface(id, def)` or `R.registerSurface(table, shared)`, with `R.hasSurface(id)`.

| Field | Meaning |
| --- | --- |
| `path` | Under `assets/`, without extension. Reads `<path>.webp`, `<path>_n.webp`, `<path>_h.webp`. `ext` changes the extension. |
| `maps` | `{ color, normal, height }` names files one by one; `normal: false` or `height: false` leaves one out. |
| `avg` | Mean linear colour and roughness `[r, g, b, rough]`. Measured on load when left out; give it so that `min` shows the right colour. |
| `like` | A library surface to inherit `m kind depth clip pool sss trans sheen coat rust worn` from, and to stand in when the maps fail to load. Without `path` it makes a variant of that surface. |
| `m`, `kind`, `depth`, `clip`, `bump`, `metalMap`, `metal`, `gain`, `hue`, `base`, `pool`, `seam`, ... | As in `surfaces.js`. `m` is metres per repeat. `metalMap: 1` reads metalness from the maps. |
| `hero` | Keeps full resolution on `medium` and allows 2048 px from `high` up. `max` caps the size. |
| `atlas` | Unique UVs: no repeat and no clipped silhouette. |

The call returns the id to use, which is the stand-in if the description is unusable. Library names cannot be taken over. To swap surfaces for one set, including on geometry built through the kit, use `env.surfaces = { brick: 'act7/soot' }` and register at module load so that preloading finds them.

Packing: `<path>.webp` is sRGB colour; `_n` holds OpenGL normal x, y and roughness; `_h` holds height (white is high), occlusion, and metalness or, without `metalMap`, a mask of crests. `python3 tests/dark-city/gfx/pack_surface.py <download dir> games/dark-city/assets/act7/tex/soot --meta games/dark-city/js/acts/act7/avg.js` packs Poly Haven or ambientCG downloads and collects the means.

Entries written directly into `SURFACES` (`surfaces.js`) and `META.tex` (`meta.js`), with `tex` paths such as `../../act5/tex/<name>`, keep working.

## Geometry

`R.box(w, h, d, mat, o)` → centred mesh. `o`: `bevel` (m or false), `pos`, `parent`, `base` (origin at the bottom), `color` (vertex multiplier), `ao`, `offset`, `skip` and `joined` (faces: `'top' 'bottom' 'left' 'right' 'front' 'back'`), `inside`, `cuts`, `shadow`.
On deep-relief materials a small bevel is drawn by the shader so that relief can break the silhouette. Geometry is shared between identical boxes; do not edit it in place.

`R.mesh(geometry, mat, o)` wraps any geometry with sensible shadow flags.

`R.geo` returns BufferGeometry:
- `box(w, h, d, o)`, `plane(w, h, { ground, edges, cuts })` (faces +Z, or +Y with `ground`)
- `cylinder(r, h, o)` or `cylinder(rTop, rBottom, h, o)`; `o.seg, open, base, inside`
- `lathe([[r, y], ...], { seg, arc })`, `sphere(r, o)`, `tube([[x,y,z], ...], r, { straight, closed })`
- `extrude(shape | [[x,y],...], depth, { holes, up, base })` along Z, or along +Y with `up`
- `merge([geo | [geo, transform, color] | { geo, pos, rot, yaw, scale, matrix, color } | mesh])`
- `place(geo, { pos, rot, yaw, scale })`, `prepare(geo, { uv: 'box' | 'keep' })`
- `builder()` → `{ add(mat, geo, transform, color), box(mat, w, h, d, x, y, z, o), build(parent) }`

`R.batch(root)` merges meshes with `userData.batch = true` (inherited by children) per material.

Attributes, all optional on your own geometry:
- `color` vec3 multiplier, default white.
- `edge` vec4: metres to convex edges toward -u, +u, -v, +v (1000 = none). Round bodies: `(-radius, 0, d0, d1)`.
- `surf` vec4: `(max relief m, clip 0/1, occlusion 0..1, 1)`. All zero means no edge data.

## Adopting: `R.adopt(obj, o)`, `await R.model(path, o)`

- glTF materials named `lib_<id>` or `lib_<id>__x` become library materials; extras are the options above. UVs not in metres are re-projected (`uv: 'keep' | 'box'` forces it). Materials named `glow*` become emissive.
- Other standard materials keep their maps. `userData.finish = { kind, wear, grime, sss, trans, sheen, rim, wet, fill }`. Kinds: `stone plaster paper wood polish paint floor glaze cloth tar roof ground metal gilt enamel leather chalk glass bark leaf alien car soft none`, plus `skin hair character`.
- `userData.pom = { depth, channel = 'b', map, invert }`: height in the blue channel of the normal map, or in `map`.
- `o`: the finish fields, `actor`, `contact` (true, false, radius or options), `shadow`, `dynamic`, `material` (id or `{ name: id }`).
- Skinned meshes and `actor: true` get rim light, a soft fill and a contact shadow, and are left out of bakes.
- Any lit three material added to the scene receives the renderer's lights even without `adopt`. `material.userData.gfx = false` opts out.
- `R.model` clones skinned hierarchies properly and sets `obj.animations`.

## Extending: `R.extend(material, key, fn, o)`

**Use the returned material.** A library material (or id) yields a new variant; your own `MeshStandardMaterial` is patched in place.

`fn(shader)` sees every standard `#include` of three's shader. Write `transformed` after `<begin_vertex>` and `objectNormal` after `<beginnormal_vertex>`. Change `diffuseColor`, `roughnessFactor`, `metalnessFactor`, `normal`, `totalEmissiveRadiance` after their chunks, and `reflectedLight` after `<lights_fragment_end>`.

Available in both stages: `uTime uWet uRain uNight uSunDir uSunCol uAmbCol uFogCol`. In the fragment stage: `gP` (world position), `gWN` (world normal), and before lighting `gAO`, `gRimK`, `gWetK`, `gFill`.

Shadows follow vertex changes automatically; `fn` then runs again with `shader.shadowPass = true`. Your own `customDepthMaterial` / `customDistanceMaterial` are left alone.
`o`: `{ shadow: false, shadowClip: true (carry discards into shadows), uniforms, cache, clone, kind, rim, actor, bake: false }`.
Extended meshes are skipped by the bake unless `userData.bake` is set.

## Sets and looks

`R.beginSet({ id, look, interior, bounds, env, lookOver })`. `env` is an environment name or `{ map, ground, wear, wet, ambient, exposure, bounce, haze, bake, probe, reflect, center, fogBase, shadowRange, bodyShadows, surfaces, autoFill, batch, shotLight, trim, graded, ownFaceLight }`.
`R.endSet()` bakes occlusion, bounce light and (indoors) a reflection probe. `R.rebake()` repeats it. Mark moving things `userData.dynamic = true`.

`R.setLook(id, overrides, seconds)` returns a promise. Overrides are fields of `looks.js`, e.g. `fog fogCol fogH sun sunDir sunCol sunI amb gnd env envI exp exposure sat con bloom wet rain haze vol lamps rim fill sky`. `exposure` multiplies the look's own; `sunI` or `sunDir` also lets the key light into interiors. `sky: 'none'` hides the sky.

Grading a set: `ambient` (multiplier), `lamps`, `bounce`, `meter` (brightness exposure adapts toward; 0 fixes it), `tint shadow mid high` (linear [r, g, b]), `lampCast`/`lampCol` and `coolCast`/`coolCol` (draw warm and cool lamps toward a colour), `tame`, `olive`, `knee`, `skyMap skyI skyTint`. Environments and skies: `street square nightsky room dim club office bath lab under subway aquarium day golden dawn stars`.
`R.setWet(wet, rain)` overrides wetness; `null` releases it. `R.key` is the directional light.

## Lights

`R.light({ type, pos, target, dir, color, intensity, range, angle, penumbra, shadow, flicker, parent, priority })`.
Intensity is in three.js units: about 10 for a room lamp, 60 for a street lamp. `angle` is the half angle in radians.
`flicker`: 0..1 or `'fire' 'candle' 'neon' 'pulse'`.
Extras: `gobo` (`blinds window bars arch leaves fan spiral`), `slats`, `size: [w, h]`, `through` (point or distance where `size` applies), `haze`, `vol`, `bounce`, `near`, `on`, `cast: false` (keep the exact colour whatever the look).
The handle's `obj` is an Object3D; moving it or setting `obj.intensity`, `obj.color`, `obj.visible` works.
Shadows of local lamps share one atlas. `high` holds eleven spots and eight omni lamps, `ultra` fifteen and four, `medium` four and three (one and one on phones), `low` one spot. The most important lamps with `shadow` get a tile; the rest shine without full shadows. What stands still is drawn once and kept. `shadow` may be a number 0..1 for strength, and `soft` scales the softness of the edge.
On desktops from `medium` up, shadows are sharp where they touch what casts them and soften with distance. `radius` is the size of the source in metres (0.08 for a spot, 0.1 for an omni lamp, 0.15 through a window).
There too, the lamps that light people most throw those people's shadows even without `shadow`: three such lamps at `medium`, eight at `high` and `ultra`. Only people cast into these, so a lamp inside a fitting or behind a wall lights the room as before. Lamps with `haze: 0` and `bounce: false`, fills and flashes are left out. `bodyShadow: false | true | 0..1` decides per lamp and `env.bodyShadows` for a whole set.
`name` lets shot lighting refer to a lamp. `keep: true` (or 0..1) exempts a lamp from being turned down by shot lighting. `rig: true` marks a lamp as a stand-in for shot lighting, which fades out while the rig works; `rig: false` says it is not one.

`R.flash(pos, color, intensity, dur, range)`.
`R.shaft({ pos, dir | target, length, radius, radius0, size: [w, h], spread, color, intensity, shape, count, soft, parent })`. Shapes: `cone beam box` and the gobo names.
`R.lightAt(pos)` → `{ color, dir, ambient }` for effects.
`R.contact(obj, { radius, size, k, ground, body, height })`. With `body: true` (set for adopted actors) or a skinned mesh inside, the object also throws shadows from nearby lamps.

## Decals, mirrors, ripples

`R.decal(kind, pos, normal, size, { variant, seed, rot, opacity, color, emit, emitK, flip, parent })`. Added to `world` unless `parent: null`. `R.decals([...])` draws many at once.
`R.reflector(mesh, { mirror, strength, color, rough, normal, keep })`. One planar reflection is live at a time; wet streets get one automatically.
`R.ripple({ pos, radius, strength, kind: 'ripple' | 'wave' | 'spiral' | 'lens', dur, speed })` distorts the picture locally.

## Frame

`R.render({ dt, time, focus, aperture, cut, post, shot, still })`. `shot` describes who is in frame (see below); `still: true` marks frames gathered for one converged picture. `focus` is metres, a point or an object. `aperture` 0 is off, about 0.3–1 is typical.
`post.warpAt` is `[u, v]` with v up, or a world point. `post.shake` adds a screen shake. `R.settings.shake / flash / motion` scale these; full-screen flashes are limited to three a second.

## For other shaders

`R.shared` holds the shared uniforms (`uTime uWet uRain uNight uWind uSunDir uSunCol uAmbCol uFogCol uFog uExposure uNoise`).
`R.glsl.lights` declares `gCell(viewPos)`, `gCellIds`, `gLight(i, P, L, d)`; assign `R.shared` into your uniforms to use it.
`R.tune` holds live tuning values and `R.tune.on` switches effects off for comparison.
`?gfx=nograde,norig,notaa,noblur,notrim,nobake,noshadows,nosoft,nobodies` (and `no` + any switch of `R.tune.on`) turns features off from the address bar. `handheld` and `desktop` force the device class, which `R.handheld` reports.

## Light on faces

In staged shots the renderer lights the subject of `shot` itself. Around that person the set's lamps, ambient light and the standing rim and fill are turned down, and one key comes in from the side on which the strongest lamp of the set stands, in that lamp's colour. A little fill in the colour of the room and one restrained rim complete it. From `medium` up the key casts a sharp shadow of the subject's own features, hat and hands. Under a hat the key comes down below the brim, and where a tall collar closes in the sides too (`fig.collar`, or garments named like `carapace`, `collar` or `cape`) it comes round toward the front. A second face near the subject takes the same light. The rig fades out as the frame grows wider than about two metres, and is off in play.

Anything that may carry `light` (a shot, `cam(c, o)`, `say(g, o)`, the result of a shot `fn`, `{ shotLight: l }`, the scene field `light`) accepts:

- `false` or `'off'`: leave the set's own light alone.
- a preset name: `'auto' 'side' 'split' 'top' 'under' 'back' 'three' 'front' 'soft' 'hard' 'noir' 'silhouette' 'natural' 'candle' 'blinds'`.
- a number: scales the whole rig.
- an object with `preset` and any of the fields below.

| Field | Meaning |
| --- | --- |
| `strength` | 0..1, how far the rig takes over from the set. |
| `gain`, `ev` | Scale all of the rig's light, as a factor or in stops. |
| `key`, `rim` | Levels, 1 is usual. A colour given here counts as `color` or `rimColor`. |
| `fill` | Light on the shadow side as a share of the key (0.1). |
| `color`, `fillColor`, `rimColor` | Fixed colours instead of those taken from the set. |
| `side` | `'left'`, `'right'` (of the screen), `'short'` (the side turned from the lens), `'broad'`. |
| `angle`, `elevation` | Degrees. Angle 0 is from the lens, 90 from the side, 180 from behind. Fixing either turns off the guards for turned and bowed heads and hats. |
| `range`, `elRange` | `[min, max]` within which the set's lamp may steer the key. |
| `from` | A lamp's `name` or a world point the key should come from. `pos` places the key outright. |
| `motivate` | 0..1, how far the set's lamp steers the key. |
| `follow` | 0..1, how far the key's level follows the real light at the subject. |
| `tint` | 0..1, how much of the lamp's colour the key takes. |
| `keep` | 0..1 of the set's light left on the subject (0.22). What is left is also capped against the key; `keepCap: false` lifts the cap. `keepLamps keepSun keepAmbient keepReflections` override parts. |
| `soft`, `shadow`, `specular` | Softness, strength of the face shadow, strength of highlights. |
| `dist`, `reach` | Metres from face to key, and how far down the body the key carries. |
| `rimAngle`, `rimElevation`, `rimSide` | Where the edge light comes from; `rimSide` 1 puts it on the key's side. `outline` 0..1 is the share of it drawn as a plain outline. |
| `eye` | Level of the faint light that only eyes receive. |
| `gobo`, `slats`, `flicker` | As for lamps. |
| `subject`, `with` | Actor ids for the subject and the second face. `second` scales the second face's share, 0 drops it. |
| `at`, `part` | Light a world point, or another bone, instead of the head. |
| `wide` | `true` keeps the rig in wide shots; a number or `[a, b]` sets the frame height in metres over which it fades. |
| `play` | 0..1 share of the rig kept in play. |
| `legacy` | 0..1 left of the acts' own camera-side fills. |
| `lock` | `'camera'` keeps the key fixed to the lens as it moves; otherwise it holds its place in the world for the shot. |
| `guard` | `false` turns off the guards. |
| `fade` | Seconds over which changes ease in. |
| `trim` | A trim (below) for this shot only. `{ trim }` alone leaves the light as it was. |

Descriptions layer in this order, later ones winning: the look's default, trims of the set and scene, `env.shotLight`, `shot.light`, `R.shotLight(d)`. `R.shotLight(d)` holds until the set ends or `R.shotLight(null)`. A shot that asks for light explicitly keeps it at any width unless `wide` says otherwise.

Lamps the acts once hung beside the lens (`dynamic`, `bounce: false`, `haze: 0`, `priority` 2 or more, range up to 8 m, no shadow) fade out while the rig works. New sets need none.

`R.shotInfo` reports `{ on, strength, subject, second, preset, side, angle, elevation, key, fill, rim, keep, pos, dir, color, source, shadow, span, dist }`. `R.shotPresets` lists the presets.

**In shaders.** The key, the edge light and the eye light reach every lit standard material through `gDirect`, so code wrapped around `gDirect` sees them like any other lamp. Fill arrives in `iblIrradiance` and a little outline in `reflectedLight.indirectDiffuse`. Set `gSkin`, `gEye` or `gHair` (0..1) before `<lights_fragment_begin>` to say what a fragment is: skin warms the edges of cast shadows, eyes take the eye light, hair glows against the edge light. The cast's `cSkin`, `cEye` and `cHair` are read automatically. Materials adopted with `actor: true` (or skinned) are governed over the whole body; other surfaces only close to it. Where `G_RIG` is defined, fragment code after `<lights_fragment_begin>` may read `gRigW` (0..1), `gRigKeep(k)`, `gRigKey(P, L)` (unshadowed key, `L` toward it), `gRigEdge(P, L)` and `gRigAmb(E, N)`. Guard such code with `#ifdef G_RIG`, which is absent on `min`. A shader of your own may include `R.glsl.rig` and call `gRigBegin(P, 1.0)` first; `uRig` is bound for you.

## Grade and sets lit by hand

Every look passes through a low-key refit (`grade.js`) after the set's own `lookOpts`: less ambient light, haze and spill at the edge of lamps, firmer exposure adaptation, deeper shadows, held highlights, and a little more exposure and figure fill in play. `looks.js` and `tuning.js` keep their first values.

- `env.graded = true`: this set was lit and graded by hand against the first release. The refit, the trim table and the difference between play and staged shots are all off, so the set renders as it did. A number 0..1 takes back that share of the refit.
- `env.ownFaceLight = true`: this set lights its own faces. The rig stays off and leaves the set's lamps alone. A shot may still ask for the rig with its own `light`. Same as `env.shotLight = false`.
- `env.trim = false` drops only the trim table.

`opening` is treated as both until it says otherwise. The `memory` and `flashback` looks split the picture into two tones by the colour of each surface: cool and neutral colours (sky, sea, white cloth) go to cyan and warm ones (sand, wood) to ochre, with skin spared in part. A set tunes this through `env.trim = { fit: { split, splitCool, splitWarm, splitAt, splitDeep, ev, ... } }`; `split: 0` turns it off and `grade.js` lists every field.
`?gfx=nograde` turns the refit off everywhere. `R.shared.uExposure` remains the exposure effects should follow.

## Trims

A trim corrects the picture of a set, a scene or a shot. It is a number (stops) or `{ ev, contrast, sat, bloom, vignette, grain, haze, ambient, lamps, bounce, fog, sun, rim, fill, warm, magenta, tint, shadows, mid, highlights, black }`. `ev` is in stops, `warm` and `magenta` run -1..1, `black` deepens the darkest values (0.02 is plain to see), colours are `[r, g, b]` multipliers and the rest are multipliers.

`R.trims` (from `trims.js`) maps `setId`, `chapter/*` and `chapter/scene` to trims. These may also carry `look` (fields of `looks.js`), `light` (default shot lighting), `play` and `cine` (further trims for one or the other) `fit` (fields of the refit in `grade.js`) and `when` (look ids, or a function). `env.trim` adds a trim of the set's own; `env.trim = false` drops the table's entries for a set that has been relit. `R.trim(t)` lays one over everything until `R.trim(null)`. Trims that change during play act on exposure and grade only.

## Baked light

`R.bakeSeam` is 2 where the renderer can take light traced ahead of time (0 on `min`). `R.baker.seam = { version: 2, key, units, uniforms, pars }` is read when `R.baker` is assigned and again before each bake. `uniforms` join `R.shared`, and `pars` is placed just before `main` in every standard material that has `units` samplers to spare. It declares:

```glsl
void bkBegin(vec3 P, vec3 N, vec3 V, float kind);   // kind 1 on figures
float bkVis(float ch);                              // visibility of the lamp tagged L.bake = ch
float bkIndirect(vec3 wN, vec3 R, float rough, inout vec3 E, inout vec3 amb, inout float ao, out float spec);
```

`E` and `amb` come back finished and occluded. The legacy occlusion fades out by the returned weight, `ao` (1 going in) applies to specular and `irradiance`, and `spec` scales environment radiance. `uVolP.w` is the gain the renderer applies to bounce light; `uVolP.x` is that gain times the volume's encoding scale. Where a tagged lamp also has a shadow map the darker of the two wins. `R.baker.ready(def)` returning true skips voxelising. `supply` also receives `lamps`, `gain(avg)`, `sky { avg, envI, amb, gnd }`, `seam` and `lamp` on each light. The rig reads `R.baker.visible(lamp, pos)` and `R.baker.sample(pos)`.

## Temporal antialiasing

On desktops at `medium` and above the scene is drawn with a sub-pixel jitter and resolved over several frames, in place of multisampling and FXAA. When the game lowers its resolution, the same pass gathers the picture back up to the size of the screen. Phones and `low` keep the older path. `?gfx=notaa` turns it off, `?gfx=taa` forces it on and `?gfx=upscale=0.67` forces a lower internal resolution.

`R.taa` is true when the renderer accumulates frames; it is settled before `createRenderer` resolves. `R.taaFrame` counts frames. `R.settleFrames` is how many frames a converged still wants. History resets on cuts and on sudden jumps of the camera.

In the fragment stage of every lit material (`G_TAA` is defined):
- `G_TAA_ON`: whether this frame is accumulated.
- `G_FRAME`: frame index 0..63.
- `G_LODBIAS`: suggested texture bias, 0 or negative.
- `gDither(gl_FragCoord.xy)`: noise in 0..1 that steps through its range from frame to frame.
- `gCover(a)` or `gCover(a, cut)`: true for a share `a` of pixels over time; without accumulation `a >= cut` (0.5). Use `if (!gCover(a)) discard;`.

Shaders of your own get the same through `R.glsl.taa`; `uTaa` (`x` on, `y` frame, `z` bias, `w` phase) is bound for you. Including it twice is harmless.

- **Hair and cut-outs.** `alphaTest` edges on character materials are spread over frames automatically, and `alphaHash` varies per frame. `material.userData.dither = true | false` or a width decides it for any material. While `R.taa` is true `R.q.msaa` is 0, so code that chose `alphaToCoverage` falls back to a plain cut that the renderer then dithers.
- **Effects.** Particles, beams, distortion and water shed their history so they do not smear. By default this covers transparent unlit and custom materials and anything marked `userData.fx`. `userData.reactive = true | false` (or 0..1) on an object or material decides it yourself. Effects need no other change; the scene keeps a single colour attachment.
- **Motion.** Moving, skinned and instanced meshes get motion vectors automatically. `userData.velocity = false` opts out. For vertices moved in a shader, `mesh.userData.velocity = { pars, uniforms, prev }` gives GLSL that sets `transformed` to where the vertex stood a frame ago.
- Motion blur follows the same vectors and scales with `R.settings.motion`.

## three.js

`js/vendor/` holds three.js r188, built by `tests/dark-city/gfx/vendor.mjs`. Shader code written for r170 keeps working: `material.diffuseColor` excludes the metal share, `material.specularColor` includes it, environment light travels in `iblIrradiance`, and `textureCubeUV` and `ENVMAP_TYPE_CUBE_UV` still answer. `RGBELoader.js` exports `HDRLoader`. `vColor` is a `vec4`; read `vColor.rgb`.
