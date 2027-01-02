# gfx: renderer, lighting and materials

`createRenderer(canvas, {tier, capture, assets, settings})` returns `R`. Everything in the shared contract works as before; this file covers what was added.

The short version for set authors: pick a `look`, use library materials, place a few lights with `R.addLight`, and stop there. Bounce light, reflections, exposure, shadows and grading are automatic. A set with no lights at all gets automatic fill lights.

## Quick start

```js
// set definition
env: { interior: true, fog: 0.01, sun: { dir: [-0.8, 0.5, 0.2], intensity: 4 } },

// set view
export async function build({ R, THREE, root }) {
  root.add(await R.loadModel('assets/me/room.glb'));
  const lamp = R.addLight({ pos: [0, 2.8, 0], color: '#ffd9a0', intensity: 12, range: 10 });
  R.addLight({ type: 'spot', pos: [3, 3, 3], target: [0, 0, 0], angle: 0.4, intensity: 40, shadow: true });
  R.addVolume({ type: 'shaft', pos: [-4, 2, 0], target: [0, 0, 1], size: [1.5, 2] });
  return { cache: true, hooks: { off() { lamp.intensity = 0; } } };
}
```

## Materials

`R.material(id, params)` returns a shared `MeshStandardMaterial`. `await R.loadMaterials(ids)` preloads; `endSet` waits for pending textures anyway.

UVs are in metres. Stock three.js primitives (`BoxGeometry`, `PlaneGeometry`, `CylinderGeometry`, `RoundedBoxGeometry`, …) are converted to metre UVs automatically, including object scale. Opt out with `geometry.userData.mxKeepUv = true` or `{uv: 'mesh'}`. For hand-built geometry without useful UVs pass `{uv: 'world'}`.

| param | meaning |
| --- | --- |
| `tint` / `color` | Resulting average colour. The texture keeps its detail. `keepHue: true` multiplies instead of recolouring; `mul` is an extra multiplier. |
| `rough`, `metal` | Average roughness and metalness, 0..1. |
| `scale` | Multiplies the size of one texture tile. `repeat` sets raw repeats instead. `rot` (radians), `offset` [u,v]. |
| `grime`, `wear`, `wet`, `macro` | 0..1 weathering. `puddles` adds puddle coverage on wet floors. |
| `bump` | Normal strength multiplier. |
| `emit` / `emissive`, `emit_k` / `intensity` | Emission colour and strength. |
| `glow` | Self-lit translucency, as on paper screens and curtains. |
| `sss`, `sheen` | Back-lit scattering and cloth sheen. |
| `double`, `side`, `opacity` | Sidedness and transparency. |
| `reflect` | 0..1. Marks a floor as a candidate for planar reflection. |
| `unique: true` | Uncached copy you may animate. Or call `R.cloneMaterial(m)`. |

Special kinds:

- `facade_*`: interior-mapped windows. `lit` (0..1, default follows the look), `glowK`, `seed`, `bay: [w,h]`, `window: [w,h]` (fractions), `depth`. `window` is a single interior-mapped pane.
- `glass`, `glass_dirty`: `dirt`, `opacity`.
- `screen`: `mode` `'text' | 'noise' | 'bars' | 'code' | 'flat'`, `scroll`, `seed`, or `map` with your own texture. Expects 0..1 UVs; `fit: false` tiles in metres.
- `emissive`: `color`, `emit_k` (default 4).
- `mirror`: gets a planar reflection automatically.
- `water`, `puddle`, `void_floor` (the Construct's shadow-catching white floor).

`R.materialParams(m, {rough, metal, wet, grime, wear, macro, glow, puddles, lit, glowK, dirt, opacity, mode, scroll})` edits live. `m.color`, `m.roughness`, `m.metalness`, `m.emissive` and `m.emissiveIntensity` also work directly. `m.userData` carries `lib`, `surface` and `avg` (mean linear albedo). `R.materialInfo(id)` describes an entry.

Extra ids beyond `MATERIALS`: `tile_check granite_dark water puddle gold paint void_floor window`. Surface names (`stone wood metal tile …`) resolve to a sensible material.

## Models

`await R.loadModel(path, opts)` returns a fresh Object3D. Geometry is shared with the cached glTF.

- Materials named `lib_<id>` or `lib_<id>__<tag>` are swapped for library materials. Their glTF extras accept every param above, plus `own: 1` for a per-model copy (found in `root.userData.mx.own[name]`) and `vcol: 1` to multiply by vertex colours.
- Other materials are left untouched.
- Lightmaps: scene extras `lm`, `lm_range`, node extra `lm: 1`, UVs in TEXCOORD_1. `lm_sun: 1` says the sun is in the bake.
- Node extras: `noshadow`, `norecv`, `nogi`, `norefl` (left out of planar reflections), `fixed`, `refl` (planar reflector), `mx_detail` (hidden below that `q.detail`), `shadow2` (two-sided shadow), `mx_inst` (repeated nodes become instances), `vbake`, `masks`. `col_*` nodes are hidden.
- Marker nodes with JSON extras `mx_light`, `mx_volume`, `mx_probe` create lights, volumes and probes. Scene extras `mx_lights`, `mx_volumes`, `mx_probes` take arrays; `gi` names a baked probe grid.

Options: `materials: {name: 'other_id' | {params} | Material}`, `params` (applied to all library materials), `own: [names]`, `shadow: false`, `lightmap: false | 'file'`, `lightmapIntensity`, `markers: false`, `instance: false`, `gi: false`, `keep: true` (never evict from the asset cache).

`root.userData.mx` holds `{own, lights, volumes, probes, colliders, animations, extras, node(name)}`. `root.userData.gltf` is the source glTF.

## env schema

Every field is optional. The same fields work as overrides in `g.look(id, overrides, seconds)` and `R.setEnv(overrides, seconds)`.

| field | meaning |
| --- | --- |
| `interior` | Enclosed space. Changes ambient handling, shadow fitting and probes. |
| `sky` | `overcast haze clear dusk night rain storm white black none`, a colour, or `{type, zenith, horizon, ground, gain, clouds, cloudDark, cloudScale, sunGlow, sunDisc, city, glow, stars, storm, speed}`. A sky dome of your own (BackSide, no depth write) replaces it. |
| `background` | Flat background colour. |
| `hdri` | Photographed environment: an id, `{id, rot, intensity, background}` or `false`. See [HDRI lighting](#hdri-lighting). |
| `sun` | `{dir, color, intensity, soft, shadow}`. `dir` points toward the sun (a downward `dir` is flipped). Daylight is 2.5–4.5. `false` turns it off. `shadow: false` also skips its shadow maps unless volumetrics use them. Interiors have none unless given one. |
| `ambient` | `{sky, ground, intensity, fill}` or a number. `fill` is the share added on top of bounce light. |
| `fog` | Density number, colour, `false`, or `{color, density, height, falloff, start, max, sun, gain, exp2, fit, exact}`. 0.003 is outdoor haze, 0.01–0.03 is a murky interior. See [Fog](#fog). |
| `vol` | Volumetric light: density, boolean, or `{density, aniso, ambient, sun, lights, noise, dist, color, height, falloff}`. |
| `exposure` | Fixed compensation in stops. |
| `key`, `ev`, `adapt`, `autoExposure` | Target brightness (0.18 mid grey), allowed range in stops, strength 0..1, or `false`. See [Exposure](#exposure). |
| `levels`, `range` | 0..1 adaptive levels, and the spread in stops they aim for. |
| `lookFit`, `cineExposure` | Strength of the fitted lower key and grade, and stops cutscenes sit below play. See [Lower key](#lower-key). |
| `charLimit` | Multiplier on the limits for lamp light on characters; `false` turns them off. |
| `dim` | 0..1 overall light level, for night and power-cut variants. |
| `practical`, `lightmap`, `lightmapTint`, `emissive` | Multipliers for placed lights, bakes and library emission. |
| `wet`, `rain` | 0..1 surface wetness and rain ripples. |
| `lightning` | 0..1 storm lightning. `R.lightning(power, dir)` strikes on cue. |
| `windows`, `windowGlow` | Lit fraction and brightness of facade windows. |
| `grade` | `{from, strength, contrast, sat, balance, lift, gamma, gain, skin, teal, warm, cool, bleach, mono, monoAmt, black}`. `saturation` and `contrast` work at top level too. |
| `bloom`, `bloomThreshold`, `halation`, `halationColor`, `vignette`, `grain`, `aberration`, `distortion`, `sharpen`, `dof`, `motionBlur` | Lens. |
| `playDof` | Strength of the faint depth of field behind the gameplay camera; `false` turns it off. See [Depth of field](#depth-of-field). |
| `ao`, `gi`, `bounce`, `envI`, `refl`, `ssr` | Strength multipliers. `gi: false` disables bounce light; `gi: 'assets/x/y.mxgi'` loads a baked grid; `giBox` bounds it. |
| `contact`, `grounding` | Strength of contact shadows and of the soft grounding under characters and props; `false` turns them off. See [Contact shadows](#contact-shadows). |
| `fill` | Character key and rim: number, `false` or `{key, rim, color, rimColor}`. |
| `skinScatter`, `fineShadows`, `eyeFocus` | Light under skin, fine shadows on faces and focus held on the eyes. See [Skin and hair in close-up](#skin-and-hair-in-close-up) and [Depth of field](#depth-of-field). |
| `shotLight`, `skinLight`, `gradeTrim` | Default light on the subject of staged shots, how far skin takes the scene's light, and a quick grade trim. See [Shot lighting](#shot-lighting). |
| `autoLight` | `false`, a number, `true` (force) or `{color, intensity, spacing}`. |
| `lights`, `volumes`, `probes`, `reflectors` | Arrays of the descriptors below, as pure data. `probes: false` and `reflections: false` disable the automatic ones; `reflections: true` forces a floor reflection. |
| `shadowRange`, `cascades`, `spotShadows`, `near`, `far` | Shadow distance, reserved shadowed spots, camera planes. |
| `code`, `pulse` | Code vision and alarm pulsing. |
| `fxShare` | Scales how much placed lights count toward `R.fxLight`; `0` leaves them out. See [Lights](#lights). |
| `shareTrim` | `false` keeps the plain trim for crowded lights in this set. See [Lights](#lights). |
| `leanFigures`, `figureShadows` | `leanFigures: false` draws characters in full in shadow and reflection passes. `figureShadows: false` only lifts the limit on distant extras' shadows. See [Characters in shadows and reflections](#characters-in-shadows-and-reflections). |

The `code` and `construct` looks ignore a set's own sun, sky, fog and exposure. A set whose own `look` is that one keeps its exposure and grade settings (`exposure`, `key`, `ev`, `autoExposure`, `adapt`, `levels`, `range`, `grade`), and under `construct` its sun. `alarm` ignores a set's ambient and grade.

## HDRI lighting

Every look but `code` has a photographed environment (CC0, from Poly Haven). It drives sky light and bounce light, gives the ambient fill direction, shows in reflections, and outdoors replaces the procedural sky. The renderer fits each panorama to the look in use, so brightness and overall colour stay where the look and the set put them. A sky whose colours a set chose itself is followed more closely.

```js
env: { hdri: 'dusk' }
env: { hdri: { id: 'overcast', rot: 1.2, intensity: 0.8, background: true } }
env: { hdri: false }   // procedural sky and generated reflections only
```

| field | meaning |
| --- | --- |
| `id` | One of the ids below (`R.hdris`). Left out, the look's default is used. |
| `rot` | Turn about the vertical axis in radians, in the same sense as yaw. By default a sky turns its brightest region toward the sun. |
| `intensity` | Multiplier on the light, reflections and sky it contributes. |
| `background` | Whether it is drawn as the sky: boolean or 0..1. On for skies, off for rooms. |
| `match` | 0..1, how far it takes on the look's colours (default 0.85). |
| `contrast` | Contrast of a sky panorama (default 1). |
| `mix` | 0..1, share blended into captured reflections. |

| id | default for |
| --- | --- |
| `overcast` | `matrix-day` |
| `haze` | `rooftop` |
| `clear` | `neutral` |
| `night` | `matrix-night` |
| `rain` | `matrix-rain` |
| `storm` | `wasteland`, `pod` |
| `dusk` | any outdoor set with `sky: 'dusk'` |
| `home` | `matrix-interior`, `matrix-noir` |
| `office` | `office`, `interrogation` |
| `lobby` | `lobby` |
| `subway` | `subway` |
| `industrial` | `real-world`, `alarm` |
| `club` | `club` |
| `dojo` | `dojo` |
| `warm` | `warm-interior` |
| `kitchen` | `oracle` |
| `studio` | `construct` (reflections only) |

Outdoors the default follows the set's `sky` type. Under a plain colour the look's panorama lights the set and the colour stays as the background. Indoors the sky seen through windows, and the light entering through them, come from the panorama for that sky type. Sets that draw their own sky dome keep it; the panorama still shapes their light. Blending between looks crossfades their skies. `min` uses none.

## Contact shadows

Short shadows are traced through the depth buffer toward the sun and the few lamps that matter most in view. They close the gap shadow maps leave at feet and small objects, and give unshadowed lamps a shadow of their own. Characters and separate props also darken the ground beneath them, most where no shadow map reaches.

- `env.contact` and `env.grounding` scale them; `false` turns them off. `contact: false` alone turns off both, and so does `ao: 0` unless `contact` asks for them.
- `R.addLight({ ..., contact: false })` keeps a lamp out; `contact: true` favours it.
- `object.userData.contact = false` leaves one character or prop out.
- A sun with `shadow: false` casts no contact shadows. Lamps for characters only, flashes and very broad fills cast none either.
- They run on every tier from `low` up, with fewer steps, lamps and bodies on lower tiers and on phones.

## Tone mapping

The grading table applies ACES (the fitted RRT and sRGB output transform). A scene-referred shaping step ahead of it keeps middle grey, `key`, `contrast` and `pivot` where they were, and small per-look trims hold each look's colour. Every tier, including the fallback without float targets, goes through the same table.

## Exposure

Auto exposure meters the frame and moves toward `key`: `stops = clamp(log2(key / mean) * adapt, ev[0], ev[1])`, then `exposure` is added. The meter is centre weighted and ignores the darkest 10% and brightest 3%. It gives up at most one stop to keep broad highlights under 3.5.

| look | key | ev |
| --- | --- | --- |
| `matrix-noir`, `club` | 0.05 | -2 … 2 |
| `matrix-night`, `matrix-rain` | 0.06 | -2 … 2 |
| `pod`, `warm-interior` | 0.065 | -2 … 2 |
| `real-world`, `alarm` | 0.07 | -2 … 2 |
| `wasteland` | 0.07 | -2 … 1.5 |
| `subway` | 0.075 | -2 … 2 |
| `matrix-interior` | 0.09 | -2 … 2.5 |
| `office` | 0.1 | -2 … 2.5 |
| `oracle` | 0.115 | -2 … 2.5 |
| `matrix-day`, `lobby` | 0.12 | -2 … 2.5 |
| `dojo` | 0.14 | -2 … 2.5 |
| `neutral` | 0.16 | -2 … 2.5 |
| `rooftop` | 0.2 | -1.5 … 2 |
| `interrogation` | 0.26 | -1.5 … 1.5 |
| `code` | 0.12 | -1 … 1.5 |
| `construct` | fixed | 0 |

`adapt` defaults to 0.8. `key` means the same as in the first release. Most real sets settle between +0.5 and +2 stops.

`levels` (default 1, or 0 when auto exposure is off) gently removes a veil that lifts the darkest 5% of the frame and stretches contrast by up to 20% when the spread between the 5th and 95th percentile is under `range` stops (default 4.8).

### Lower key

Each look has a level its frames should sit at, fitted on captured frames of the game against the film (`lookfit.js`, refitted with `tests/the-matrix/gfx/fit_looks.py`). After auto exposure, a frame whose body (between its median and 85th percentile) is brighter than that is brought down, by up to 1.5 stops in cutscenes and 0.7 in play. Frames already dark are left alone, and a modest excess in a close-up lit by the shot rig is forgiven, since there the face itself is the body of the frame. Lit parts keep some of what is taken, so the ratio of lit to unlit grows. The same table trims each look's saturation and its colour in shadows, mids and highlights, and fitted looks carry less flat ambient, bounce and haze. That thinning stops at a floor, so a set whose author already cut its fill is not cut twice, a grade built by hand (`grade.bands`) takes half of the fitted colour, and sets lit by an offline bake (`gi.vol.baked`) keep their bounce and fill.

- Cutscenes (`g.cine`, letterbox, or a staged camera without player control) sit about half a stop below play. `env.cineExposure` sets that offset in stops (default -0.55, `0` for none).
- `env.lookFit` scales all of this: `false` or `0` gives the first release's response, `0.5` half. It works in `g.look()` and `R.setEnv()` too. A set's own `key` moves the wanted level 40% of the way.
- Where exposure is fixed by hand (`autoExposure: false`) it stays exact and only the grade and the thinner veil apply; set `lookFit` there to get a gentler, slower correction too. `neutral`, `construct`, `code`, `alarm` and voids are untouched.
- `R.lowered` is the number of stops taken now. `R.exposure` includes it; `R.steadyExposure` does not. `?gfx=nofit` turns it off.

### Reading the exposure

`R.exposure` is the multiplier applied to scene-linear light before tone mapping: metered auto exposure × `2^env.exposure`. Divide by it to make an emissive colour or a character light land at a chosen brightness. `0.18 / R.exposure` is middle grey.

- `R.fxLight.sceneExposure` and the uniform `R.uniforms.mxExposure` carry the same value. In a shader, bind `uniforms: { mxExposure: R.uniforms.mxExposure }` and declare `uniform float mxExposure;`. Hooked materials already have that uniform bound.
- It is read back from the GPU a few times a second. Before the first reading it equals `R.steadyExposure`.
- `R.steadyExposure` (also `R.fxLight.steadyExposure`) is one value per set and look, measured from the reflection probe at load. Use it for anything that fills much of the frame, such as backdrops or room lights. Driving those from the live value makes auto exposure chase itself.
- Neither includes the transient `g.grade({exposure})`, so story ramps still show through compensated content.
- `R.fxLight.exposure` is a partial compensation multiplier for effects, and `R.look.exposure` is the fixed offset in stops. `R.fxLight.key` is the current key.

## Fog

- The curve is unchanged: exponential, with the look's height falloff. `exp2: true` selects the `FogExp2` curve.
- Authored density passes unchanged up to 0.004 outdoors and 0.01 indoors. Above that, half of the excess counts: 0.012 outdoors becomes 0.008, 0.03 indoors becomes 0.02.
- Thin indoor fog is lifted so that depth reads across a room: 0.004 becomes about 0.0085. Dense fog changes little, and fog in sets with dense volumetrics stays as it was. Interiors with `vol.dist` over 80 m count as caverns and keep their fog and haze as authored. Lifted fog stops at 0.6 opacity. A look's own indoor fog colour takes the brightness of the room; a colour you choose keeps its level.
- Unless `start` is given, the first 8 m outdoors and 3 m indoors stay clear. Opacity stops at 0.95 outdoors and 0.85 indoors.
- Fog colour is dimmed until, at the set's steady exposure, it is no brighter than 4 × `key` outdoors or 1 × `key` indoors. `fit: 0..1` scales that; `gain` sets the level yourself.
- `exact: true` turns all of this off.
- `R.fxLight.fog`, `fogDensity` and `fog2` (`[height, falloff, start, max]`) describe the fog in use. With `fogExp2`, `fogDensity` is an exponential approximation.

Volumetrics run at 70% of their earlier strength, thin out near the camera and roll off around 0.6 exposed. In thin haze lamps glow more strongly, four times at density 0.004, twice at 0.01 and not at all from 0.02 up. Authored shafts from `R.addVolume` run at 80% and half compensate for exposure.

## Atmosphere cards

Faked atmosphere under a set's root is recognised and softened. Set `userData.atmosphere` on the material or object to `'haze'`, `'beam'`, `'glow'` or `false` to decide yourself.

- **haze**: normal-blended sprites 1.5 m or larger, and instanced drifting mist shaders. Colour is kept but eased down above 1.5 × the set's mean radiance. Opacity × 0.75. Fades near the camera and at geometry.
- **beam**: crossed additive quads (in one geometry, or siblings sharing a material) and additive open-cylinder shaders. Strength × 0.8, half compensated for exposure above 1, eased toward 0.4 exposed. Fades near the camera, at geometry and, for quads, at grazing angles.
- **glow**: only when tagged. Like a beam without the 0.8 and with a much higher ceiling.
- Single flat additive quads (light pools, decals) and additive sprites are left alone.

## Light on characters

Lamp light on characters is limited in exposed units, so a lamp beside a face cannot burn it out. The sun is not limited.

- Each lamp's light is untouched below half of `R.charLimits.light` (exposed irradiance / π, 1.6 at key 0.1, scaled by `sqrt(key / 0.1)` within 0.65–1.4) and eases toward it above. Several lamps together get a third more.
- Lamp highlights are compressed above a quarter of `R.charLimits.specular` (0.7 at key 0.1) and end near it.
- Lamps closer than `R.charLimits.radius` (0.4 m) stop getting stronger.
- `material.userData.charLimits = false` opts one material out, for materials that limit themselves. `env.charLimit` scales or disables the limits per set.

Characters carry a camera-relative key and a rim light from behind, opposite the key, with a weaker kicker on the other side. `env.fill.rim` and `rimColor` set it. The rim depends little on albedo, so it reads on black clothing, and eases off in daylight, in close-ups and on distant crowds. It also reaches skin that `cast/skinlight.js` lights itself.

A prefiltered studio `envMap` on a material (such as `RoomEnvironment`) is dimmed to suit the light around it. `material.userData.exactEnv = true` keeps it as is. Live cube captures are never touched.

## Shot lighting

In staged shots (`shot`, `frame`, `orbit`, `drive`) the renderer finds the subject, turns the scene's own light down around them and lights them with a key from the side, a controlled fill and one rim. The side, angle and colour lean toward the set's strongest nearby light. On desktop `medium` and up the key casts a dedicated shadow on the face. The set itself is left alone.

```js
g.cam.frame('neo', 'close', { light: 'noir' });
g.cam.shot({ pos, look, subject: 'smith', light: { preset: 'side', side: 'left', key: 1.2, from: [4, 2, -3] } });
g.cam.orbit('neo', { light: false });
g.cam.drive(fn, { subject: 'trinity', light: { key: 0.8, grade: { ev: -0.5 } } });
g.cam.light = { ...g.cam.light, ev: -1 };   // change the current shot's light
g.shotLight = { preset: 'soft' };           // every shot for the rest of the beat (simulation side)
R.shotLight({ preset: 'soft' });            // the same from view code; R.shotLight(null) clears
env: { shotLight: { from: [5, 2, 0], fill: 0.1 } }   // default for a set; also works in g.look() and R.setEnv()
```

Layers apply in this order, each overriding the fields it names: built-in defaults for the look, `env.shotLight`, `g.shotLight`, `R.shotLight()`, `g.cam.light`. `g.shotLight` and `R.shotLight()` end with the beat unless they carry `hold: true`.

A description is `false` (off), `true` (on with defaults), a number (`gain`), a preset name, or an object.

Presets: `auto` `side` `back` `three` `front` `top` `under` `soft` `hard` `noir` `silhouette` `natural` `candle` `off`.

| field | meaning |
| --- | --- |
| `preset` | One of the presets, as a starting point. |
| `strength` | 0..1 blend between the scene's light and the rig. |
| `gain`, `ev` | Multiplier and stops on all of the rig's light. |
| `key` | Level of the key. 1 is a normally lit face for the current look. |
| `fill` | Light on the shadow side as a share of the key. The default 0.12 gives a firm, low-key ratio; 0.25 is open. Values up to 0.05 are passed on whole, so shots set dark by hand stay readable. |
| `rim` | Level of the rim. 1 is the restrained default, 0 none. |
| `color`, `fillColor`, `rimColor` | Colours. By default they are taken from the motivating light and the room. |
| `tint` | 0..1 how much of that colour is taken. |
| `angle`, `elevation` | Degrees. `angle` 0 is from the lens, 90 from the side, 180 from behind. `elevation` is above the face. |
| `range` | `[min, max]` within which the motivating light may move `angle`. |
| `side` | `1`/`'right'` or `-1`/`'left'` on screen, `'short'` (the side of the face turned away), `'broad'`. |
| `from` | World point, anchor or light `name` that motivates the key. |
| `motivate` | 0..1 how far the set's lights steer the key. |
| `pos` | Exact world position of the key. |
| `dist`, `soft`, `specular`, `reach` | Distance in metres, softness, highlight strength, metres over which the key eases off down the body. |
| `shadow` | `false` or 0..1 for the face shadow, which is crisp at contact and softens with distance on `high` and up. |
| `sculpt` | 0..1 how firmly the key turns from light into shade on skin, hair and cloth. |
| `rimAngle`, `rimElevation`, `rimSide` | Rim placement. `rimSide` -1 is opposite the key, 1 the same side. |
| `keep`, `keepSun`, `keepAmbient`, `keepReflections` | Share of the scene's light left on the subject. `keep` covers lamps, sun and ambient. |
| `subject`, `part`, `at` | Who to light (actor or id), a bone or `chest` `hands` `handL` `handR` `hips`, or a fixed world point. |
| `with`, `second`, `group` | A second face to light, its share of the key (0 = none), and whether a group in a wider shot is lit together. |
| `wide` | `true` keeps the rig at any distance; a number or `[full, none]` is the frame height in metres over which it fades. |
| `lock` | `'world'` holds the direction for the shot, `'camera'` follows the lens. Orbits lock by default. |
| `track` | `false` ignores where the face points; `true` keeps following it. |
| `play` | Share kept behind the gameplay camera (default 0). |
| `spill` | Share of the key that also falls on the set. |
| `pool`, `poolColor`, `poolAt`, `poolSize` | A patch of light on the background behind the subject. |
| `flicker`, `rate`, `pulse` | A flicker name as for lights, or `pulse(t, g)` returning a multiplier. |
| `fade` | Seconds to ease changes within a shot. Cuts are instant. |
| `zones` | `[{box: [x0,y0,z0,x1,y1,z1], light: {...}}]` by where the camera looks. `zone(p, g)` works from code. |
| `skin` | See below. |
| `eyeFocus` | `false` leaves the camera's focus exactly where it was set. |
| `grade` | A grade trim for the shot. See [Grade trims](#grade-trims). |
| `off` | `true` turns the light off but keeps `grade` and `skin`. |

Without a description the rig runs in close and medium shots and fades out in wide ones. A shot that gives its own `light` is lit at any distance. `subject` on the camera call only says whom to prefer.

**Skin.** `skin: {color, exposure}` (or one number for both), and `env.skinLight` for a whole set, say how far faces take on the light around them. `color` 1 keeps the full colour of the light, 0 neutralises it. `exposure` 1 follows the level of the light, 0 draws every face to the same brightness. `R.skinLight` holds the values in use (`asked` is true when a set or shot chose them). Character code with its own resting balance sets `R.skinLight.managed = true` to drop the renderer's default.

**Older per-act rigs.** The rigs in `acts/awakening/view/rig.js`, `acts/betrayal/view/rig.js` and `acts/finale/view/portrait.js` hand over to this one. Theirs keeps running unseen, and what it would light each frame guides the shared rig: the subject, side, angle, colour, relative strength, second face, group, background pool, and the shots it leaves dark. `env.shotHandover: false` (or `?gfx=notakeover`) leaves them in charge. Awakening lights marked `world`, which also light the set, stay with their owner. Any description of your own (even `env.shotLight: true`) replaces them outright. Their field names (`k`, `r`, `ang`, `el`, `rang`, `rel`, `rside`, `who`, `on`, `fillC`, `spec`, `solo`, colours in `key` and `rim`) are accepted. Mark other rig lights with `shotRig: true`. A light with `keep: true` (or `userData.keep`) is never turned down on the subject, and neither are flashes and effect lights.

`R.shotInfo` reports `{on, strength, close, subject, second, side, angle, elevation, key, fill, rim, keep, pos, dir, color, source, shadow, legacy, taken, preset}` (`taken` names the older rig it took over from; `close` is 0..1 for how much of the frame the lit face fills). `?gfx=noshot` disables the rig, `?gfx=shotlight` forces it over older rigs. It is off on `min`.

**For character shaders.** Code that meters light at a point, in the vertex or fragment stage, includes the renderer's light code and calls:

```glsl
#ifdef MX_SHOTRIG
float w = mxShotBegin(P);        // 0..1; lamps read through mxAttenL now arrive as the subject gets them
sun *= mxShotSun();
irr = mxShotAmb(irr, N);         // irradiance, with the rig's fill
vec3 keep = mxSkinKeep();        // share of your own colour balance, level correction and shaping to keep
bool own = mxShotOwn(li);        // a light of the rig: skip visibility tests and lamp limits
// MX_SHOT5.xyz direction toward the rim, MX_SHOT6.rgb its colour, MX_SHOT3.w share of MX_KEY1 and MX_RIM kept
#endif
```

## Skin and hair in close-up

On desktop `high` and `ultra`, while a head fills a fair part of the frame, skin and hair write two extra targets beside the picture. What follows from them happens before the rest of post-processing.

**Light under the skin.** The diffuse light on skin, with its surface colour divided out, is spread over the screen along a measured diffusion profile (Burley's normalised diffusion), red furthest. Pores in the colour map, highlights and part of the finest relief stay sharp, and light does not cross gaps in depth or leak out of brows and beards. Light also passes through ears, nostrils and fingers, by the thickness measured in the face shadow map.

- The cast's skin takes part by itself, using its own per-pixel spread (`cSSS`) and thinness (`cThin`). Part of its wrapped diffuse gives way while this runs, and measured transmission joins its `cThru`. A shader that assigns `mxScatter` itself is left to do all of that. That reduction hooks onto `float k = (a + b * cSSS)` in `cDirect`, so keep that form.
- Any other `MeshStandardMaterial` joins with `material.userData.scatter = true` or 0..1. `false` opts out.
- In fragment code, under `#ifdef MX_CLOSEUP`, set `mxScatter` (0..1, how freely light spreads here) and `mxThin` (0..1, how thin the flesh is) before lighting. `MX_CLOSE.x` is 0..1 while spreading runs this frame and `MX_CLOSE.y` the share of wrapped diffuse to keep.
- `R.skinScatter` tunes it globally: `strength`, `scale`, `through`, `detail` (how much of the finest relief is kept) and `profile`, which is `[r, g, b]` in millimetres (the mean spread is 2.5 times that). `always: true` runs it with no head in view. `.on` says the tier offers it and `.active` that it ran this frame.
- `env.skinScatter` scales or disables it per set.

**Fine shadows on faces.** Short shadows (about 4 cm) from the light that shapes each nearby head, and occlusion at the scale of lids, nostrils and the hairline, are traced through the full-resolution depth buffer. They fall on direct and ambient light separately and before the light spreads. The coarse occlusion of the set steps back on skin. Outside lit shots the sun gets the dedicated face shadow map for the nearest head. `env.fineShadows` scales or disables the traced part.

**Hair.** `R.hair` helps strand and card hair. Mentioning any `mxHair*` or `mxStrand*` function in `onBeforeCompile` code brings the helpers in, or call `R.hair.use(shader)`.

```glsl
// vertex
vec4 e = mxStrandEdge(viewPos, viewTangent, side, widthM); // xyz offset to the ribbon's edge, w coverage
vec2 s = mxStrand(widthM, viewDepth);                      // width to draw (at least a pixel), coverage
float px = mxPixelM(viewDepth);                            // metres per pixel
// fragment
if (!mxHairCover(alpha, strandId, 0.4)) discard;           // per-strand noise, so layers add up correctly
alpha = mxHairMip(alpha, uv, vec2(textureSize(map, 0)));   // keeps coverage in distant mips
float edge = mxStrandProfile(x);                           // x -1..1 across a ribbon
vec3 spec; vec3 diff = mxHairShade(base, rough, L, V, T, N, shift, back, ao, spec); // fibre shading after Karis
#ifdef MX_FACETHROUGH
float t = mxFaceThrough(worldPos, 70.0, 1.5);              // light of the face key through hair, absorbing 70 per metre
#endif
```

- `material.userData.strands = true` (or `userData.hair = true`) marks a material as hair: the key's light sinks into it instead of stopping at its surface, the rim treats it as hair, and temporal antialiasing gathers longer over it so dithered coverage resolves smoothly. The cast's hair is treated this way already.
- `R.hair.strandMaterial({color, tip, roughness, width, back, ao, minCover, move, pars, uniforms})` is a ready material for ribbons with attributes `aTangent` (vec3, toward the tip) and `aStrand` (vec4: side -1..1, width in metres, root 0..tip 1, random 0..1). Both vertices of a pair sit on the centre line and `normal` points out of the scalp. `move` is GLSL that may change `p` and `t`. Give the mesh `customDepthMaterial = R.hair.strandDepth(material, {opacity})`, which reuses `move` and `pars` and also carries motion vectors. Uniforms are in `material.userData.u`. `R.hair.strandGeometry([{points, width, tip}])` builds such geometry.
- In a depth material of your own, `R.hair.glsl.depth` provides `mxHairCast(alpha, id)` for coverage-weighted shadows. Depth materials get none of the other helpers; wrap the discard in `#ifndef MX_VELOCITY` and set `depthMaterial.userData.strands = true` so motion vectors cover every strand. `R.hair.glsl.vertex` and `.fragment` hold the source.
- Soft blended hair layers keep their history under temporal antialiasing.
- `mxFaceThrough` describes the light that owns the face shadow: the shot's key, or the sun outside lit shots (`MX_VIEW.w > 0.5`).

`?gfx=nocloseup`, `nosss` and `nofine` switch these off; `showsss` and `showfine` show what they see.

## Grade trims

Quick adjustments over the look, applied in the final pass and free to change every frame: `env.gradeTrim`, `g.gradeTrim`, `R.gradeTrim(t)` (ends with the beat unless `hold: true`) and `light.grade` on a shot. They combine.

`{ev, contrast, sat, warm, magenta, tint, shadows, highlights, black, vignette, bloom, grain, fade}`. `ev` is in stops; `contrast`, `sat`, `vignette`, `bloom` and `grain` multiply; `warm` and `magenta` run -1..1; `tint`, `shadows` and `highlights` are colours or `[r, g, b]` multipliers; `black` crushes (+) or lifts (-) the darkest values by up to 0.1. A bare number is `ev`. `light: {grade: {...}}` alone trims the grade and leaves the lighting automatic.

## Lights

`R.addLight({type, pos, target | dir, color, intensity, range, angle, penumbra, radius, shadow, ...})`

`type` is `point`, `spot` or `area` (a wide soft spot). Units match three.js: 5–15 for a room lamp, 40–150 for a street light or stage spot. `angle` is the half angle in radians.

Extras: `flicker` (`'fire' 'candle' 'fluorescent' 'pulse' 'strobe' 'beacon' 'tv' 'police'`, a number, or `t => k`) with `rate`; `volumetric` (haze response); `beam: true | {…}` (visible cone; narrow spots get one automatically); `specular`; `priority`; `only: 'chars' | 'world'`; `bounce`; `baked`; `noDim`; `parent`; `attach` (follow an object); `temp` (not kept when the set is cached); `decay`.

`shadow: true` on spots uses a small pool of shadow maps (1 on medium, 2 on high, 3 on ultra). `shadow: 'down'` does the same for a point light.

The result is an Object3D. Animate `intensity`, `color`, `position`, `distance`, `visible`, `target.position` freely. It also has `set(desc)`, `lookAt(x,y,z)` and `remove()`. Dozens of lights are fine; the most relevant are drawn each frame.

At most 8 lights overlap one spot on `medium` (6 on `low`, 12 on `high`, 16 on `ultra`). Beyond that every range in the set is shortened, each to where its light falls to one shared level. The grid is flat, so lights on floors above one another count together. Keep ranges tight, and merge clusters of small lamps into one. Auto exposure makes up for most of what is lost. With fixed exposure (`autoExposure: false`) `low` and `medium` allow 12, as `high` does.

When that would leave the median light on `low` or `medium` with less than 60% of its range, a second scheme takes over gradually, fully at 42%:

- The grid is split into layers at least 2.5 m thick, so lights on floors far apart no longer compete. Spots claim only the cells their cone reaches.
- Only lights that crowd the same place give up range, each in proportion to its own. Stronger lights, `only: 'chars'` lights, lights with `priority` above 1 and spots that would fall short of their `target` give up less.
- `env.shareTrim: false` keeps the plain scheme. `high` and `ultra` always use it.

`fxShare` (default 1) scales how much a light counts toward the light estimate effects read from `R.fxLight`. `0` or `false` leaves it out; its bounce light still counts. Use it for strong downlights that would make dust and smoke glow. `env.fxShare` scales all lights of a set, and native lights take `userData.fxShare`. Setting `light.fxOwned = true` also leaves a light out and keeps working.

`R.flashLight(pos, color, intensity = 20, dur = 0.08, range = 10)`: 20 is a muzzle flash.

Native three.js point and spot lights present when the set is built are drawn through the same clusters, with their exact `decay`, and count as authored lighting. Keep animating the original object.

## Reflections, probes, volumes

- `R.addReflector(mesh, {strength, normal, tolerance, distort, mirror, priority})` or `R.addReflector({y} | {pos, normal, size})`. One plane is live at a time. Polished and wet library floors and mirrors are found automatically. Returns `{enabled, strength, update(), remove()}`.
- `object.userData.noReflect = true` (or the glTF extra `norefl`) leaves an object and its children out of planar reflections on every tier. It is still drawn and still casts shadows. The flag is read every frame.
- `R.addProbe({pos, box: [x0,y0,z0,x1,y1,z1] | size, intensity})` captures reflections, box projected when bounded. Returns `{refresh(), remove()}`.
- `R.addVolume(desc)` returns `{intensity, enabled, set(desc), remove()}`.
  - `type: 'fog' | 'sphere'`: `pos` + `size` or `box` or `radius`, `density`, `color`, `noise`, `wind`, `lit`, `emit`.
  - `type: 'shaft' | 'cone'`: `pos`, `target | dir`, `length`, `size: [w,h]` or `radius`/`angle`, `color`, `intensity`, `soft`, `falloff`, `sun: true`.
  - `type: 'blinds'`: as shaft plus `slats`, `open`, `panes`.
  - `type: 'holes'`: beams through bullet holes, plus `grid: [x,y]`, `fill`.
  - `follow`: an Object3D to move with.
- `R.rebake()` recomputes bounce light and probes after big changes. `R.lightAt(pos, normal)` returns irradiance there.

## Characters in shadows and reflections

On `low` and `medium`, characters passed as `R.render({figs})` are drawn more cheaply outside the main view. The shell passes its figures; without a list, top-level `fig:*` groups are used.

- Shadow maps get a coarser level of detail. Faces within 3 m keep full detail where the shadow map can show it. Beyond 7 m (4.5 m for extras), out of view, and in coarse cascades the coarsest level is used. Weapons switch to their stand-in model.
- With more than 6 characters casting (4 on `low`), extras beyond 7 m (5 m) are limited to the nearest 3 (1). The player, co-op partners, allies, named characters and bosses always cast.
- Reflections get coarser bodies without eyes, mouths, lashes or small held props. Clear mirrors keep eyes and glasses on nearby faces.
- Nothing is switched on that set code switched off, and no part is drawn finer than its owner chose. A figure whose meshes have their own `onAfterShadow` hook is left to that code, and a set that manages its casters that way keeps its own selection.

Opt out with `fig.root.userData.keepDetail = true` for one figure, `fig.root.userData.ownShadows = true` to tell the renderer the set chooses casters itself, `userData.noReflect = false` on a part or held prop to keep it in reflections, or `env.leanFigures` and `env.figureShadows`. Distances and counts are in `tuning.js`.

## Temporal antialiasing and motion blur

On desktop `medium`, `high` and `ultra` the scene is drawn with a sub-pixel jitter and resolved over several frames, with motion vectors for moving, skinned and instanced objects. When the scene is drawn below full resolution (the `medium` tier, or the governor) the same pass upscales it. Motion blur uses those vectors per object. `low` and handhelds keep multisampling and FXAA. While it runs `R.taa` is `{frame, phase, jitter, scale}` (`phase` is a 0..1 offset for per-pixel noise, `scale` the internal resolution); otherwise it is `null`. `R.q.taa` says whether the tier offers it. In shaders `MX_TAA.x` is the frame index 0..63.

- History resets on camera cuts and on sudden jumps of the camera.
- `R.grab(canvas, redraw)` gathers several frames of a still moment. `R.grabFrames` sets how many.
- `?gfx=notaa` falls back to multisampling and FXAA. `?gfx=upscale=0.67` forces a lower internal resolution.

**Effects.** Transparent effects are found by comparing the picture before and after they are drawn, and shed their history so they do not smear. By default this covers unlit and custom transparent materials and anything marked `userData.fx = true`. `userData.reactive = true | false` on an object or material decides it yourself.

**Coverage.** For hair, foliage and other cut-outs:
- `material.userData.dither = true` (or a width such as 0.6) spreads an `alphaTest` edge over frames. It is on by default for character materials. `alphaHash` also varies per frame.
- In fragment code added through `onBeforeCompile`: `if (!mxCover(alpha, 0.5, gl_FragCoord.xy)) discard;` draws a share `alpha` of the pixels and falls back to a cut at 0.5 without TAA. `mxDither(gl_FragCoord.xy)` is the per-frame noise, `MX_TAA_ON` says whether TAA runs and `MX_LODBIAS` is the suggested texture bias.

**Motion vectors.** `object.userData.velocity = false` opts out. Geometry moved in a vertex shader is followed through `object.customDepthMaterial`. To supply exact motion:

```js
mesh.userData.velocity = {
  pars: 'uniform float uPrevTime;',          // extra declarations
  uniforms: { uPrevTime },
  prev: 'transformed = deform(position, uPrevTime);', // where this vertex was a frame ago, in object space
  // vertexShader: optional replacement that ends in #include <project_vertex>
};
```

## Bloom

`env.bloom` and `bloomThreshold` control the glow of highlights. A faint, broader glow of whatever is brighter than about twice the frame's mean comes with it and follows the same two settings. `bloom: 0` turns off both.

## Depth of field

Cinematic shots blur according to camera `focus`, `aperture` and field of view, on every tier from `low` up. `env.dof` scales it.

When that focus lies near a face in a close or medium shot, it is held on the drawn eyes and a band from the nose to the ears stays sharp. A focus set clearly elsewhere is left alone. `env.eyeFocus: false`, or `eyeFocus: false` in a shot's `light`, turns this off. On desktop `high` and `ultra` near and far blur are gathered separately and bright points open into discs.

Behind the gameplay camera only the distance softens, by at most 3 px at 1080p, starting 14 m beyond the player outdoors and 7 m indoors. It fades out while aiming and halves in gunfights. `env.playDof` scales or disables it per set and `R.settings.dof` (0..1) for the player. Without `R.settings.dof` it follows `R.settings.motion`. It runs on `medium` and up on desktops.

## Post channels

`g.grade({...})`: `fade` (+ `fadeColor`), `flash` (+ `flashColor`), `slowmo`, `code`, `glitch`, `desat`, `blur`, `damage`, `aberration`, `vignette`, `whiteout` are 0..1. `exposure` is in stops. Depth of field follows camera `focus` and `aperture`.

`R.settings` is read every frame. `flash` scales flashes, strobes, lightning and glitch brightness to zero, and full-screen flashes are capped at three a second. `motion` scales motion blur, lens warps and glitch displacement. `shake` scales glitch jitter.

## Set caching

Return `cache: true` from `build()` to keep a set alive across intercuts. `R.stashSet(root)`, `R.unstashSet(token, def, root)` and `R.dropSet(token)` carry its lights, volumes, probes, reflections and bounce light. `R.onDispose(fn)` registers cleanup that runs when the set is finally dropped.

## Memory

The shell calls `R.trim()` between chapters, after clearing the set. It releases what the last `R.q.keep` chapters (1, or 2 on `high` and `ultra`) did not use:

- library textures and cached library materials;
- lightmaps, baked material clones and probe grids;
- set glTFs, which leave the shared asset cache. That covers models loaded through `R.loadModel` and preloaded ones nobody changed;
- GPU copies of textures that finished sets brought along. three.js uploads them again when drawn.

It then calls `assets.trim()`. Anything in the scene or in a stashed set is kept. `R.trim(0)` releases everything unused; the return value counts what went.

Library textures also have a budget, `R.q.texBudget` in MB. Over it, textures of sets that are no longer live go first, even inside a chapter. On phones and tablets, when the live and cached sets together are still over budget, their least visible maps are held smaller: colour down to 512 px, then surface and normal maps down to 256 px, starting with materials few meshes use. Once the maps in use fit again, they return to full size.

You may keep library materials and their clones across chapters. Their textures reload when the material is next in a set or drawn. Do not hold on to `material.map` itself. Call `R.loadModel` in each `build()` instead of caching the result. A glTF whose source scene you changed in place stays in the cache. `userData.keepGpu = true` on a texture, material or object keeps its GPU copy.

`R.memory()` reports what is held; `R.stats().texMB` is the resident library texture size.

## Hooks for other systems

- `R.onBeforeRender(fn(renderer, scene, camera), {set})` → unsubscribe. `{set: true}` ties it to the current set.
- `R.fxScene()` / `R.getSceneBuffers()` → `{color, depth, near, far, width, height, texel}`. Called from an object's `onBeforeRender` during the main pass it holds what has been drawn so far this frame. Colour is linear HDR; depth is the raw depth buffer.
- `R.exposure`, `R.steadyExposure`, `R.charLimits`: see [Exposure](#exposure).
- `R.fxLight` → `{sunDir, sunColor, ambient, ground, fog, fogDensity, fog2, fogExp2, exposure, lightGain, sceneExposure, steadyExposure, key, interior, lights}`. Colours are irradiance / π. `exposure` is a multiplier for emissive effects.
- `R.fxAddLight(desc)`: a sustained light the caller owns.
- `R.grade` gives access to the colour grade. `color(r, g, b, out)` returns the display colour (0..1) for exposed scene light. `key` changes with the grade and `spec` is `R.look.grade`. `edit(fn, {where, amount})` lays a change over every grade: `fn(r, g, b, out, spec)` alters the display colour in `out`, `where(r, g, b)` limits it to part of the range. The handle has `set(amount)`, `refresh()` and `remove()`. Edits outlive sets.
- fx protects fire colours by editing `R.sys.post.lutB` in place and importing `gfx/grade.js`. Both stay as they are; `tests/the-matrix/gfx/grade.test.mjs` guards them.
- `R.fxExposure = {hold, bias}` or `R.holdExposure(k)`: `hold` 0..1 slows auto exposure and levels to a stop; `bias` adds stops to the final picture.
- `R.onPost(fn)` → unsubscribe. `fn({stage, color, depth, target, exposure, exposureTex, code, time, rdt, camera, width, height, renderer})` runs after the code vision pass, before antialiasing. Draw into `target` and return true to replace the picture.
- `R.precompile(obj)` warms shaders.
- `R.uniforms` exposes the shared lighting uniforms.
- Any built-in three.js material receives the lighting automatically, and existing `onBeforeCompile` hooks keep working. Statements a hook inserts right after `getDirectionalLightInfo( directionalLight, directLight );`, such as `directLight.color *= shade;`, apply to the sun. `material.userData.noMx = true` opts out. `userData.character = true|false` on a material or object controls character fill. `object.userData.noGI` or `noAO` excludes it from bounce light. There is no depth prepass to opt out of.

## Quality

Tiers `min low medium high ultra`. `R.q` has the contract fields plus `maxLights`, `perCell`, `texBudget`, `keep`, `probes`, `handheld` and `env`. `?gfx=notaa,noshot,notakeover,nocloseup,nosss,nofine,nofocus,nobokeh,nofit,nofaceshadow,noreact,nosharp,noskin,nohdri,nocontact,norim,noplaydof,noao,novol,nossr,norefl,nogi,nobloom,nodof,nomblur,noaa,nograin,noexp,nofill,nolevels,nolimits,nocards,nogov,nofig,noshare` switches features off for comparison. Tunables live in `tuning.js` (`R.tune`).

With `auto`, a governor lowers resolution and then the tier, never below `low`. A steady 30 Hz that does not respond to lower resolution is taken as a frame cap (iOS Low Power Mode, battery savers) and accepted.

### Phones and tablets

- `auto` picks `medium` on iPhone, iPad (also when it reports a Mac) and recent Android GPUs, and `low` on older Android GPUs. If the governor had to drop a tier or the context was lost, the next visits that week start lower. Choosing `auto` again in settings forgets that.
- `R.q.handheld` is true there. Every effect stays on except the faint gameplay depth of field on `medium`. Panoramas stop at 1024 px and contact shadows use fewer steps. Shadow maps are smaller, the shadow atlas holds only the tiles a set uses, and on `medium` library textures stop at 768 px for colour and 512 px for the other maps. `?gfx=handheld` forces this.
- `R.device` and `R.caps` describe what was detected.

### Fallbacks

- Float render targets and their sample counts are probed at startup. Without them (`R.hdr === false`, `?gfx=nohdr`) the scene goes to an sRGB 8-bit target with the minimal final pass, fixed per-set exposure and no environment map.
- On a lost context `R.contextLost` is true and `render` does nothing. When it returns, targets, shadows and probes are rebuilt.
- In portrait, depth of field, motion blur, occlusion and code rain keep the size they have in the landscape frame the shot was composed for.

## Blender pipeline

`tests/the-matrix/gfx/mxb_ext.py` extends `tools/mxb.py` and re-exports all of it. See `tests/the-matrix/gfx/example_set.py`.

```python
import sys, os; sys.path.insert(0, os.path.join(REPO, 'tests/the-matrix/gfx')); import mxb_ext as mx
mx.reset()
mx.room('hall', -5, -5, 5, 5, 3.2, floor='wood_floor', wall=mx.lib('plaster', 'sage', tint='#7d8a78'),
        holes=[('n', 0, 1.6, 0.9, 2.5)])
mx.light('lamp', (0, 2.8, 0), color='#ffd9a0', intensity=12, range=10)
mx.probe('main', (0, 1.6, 0), box=(-5, 0, -5, 5, 3.2, 5))
mx.finish('assets/me/hall.glb', bake='lightmap')   # or 'vertex' or None
```

- Modelling in game coordinates: `block span column floor quad panel wall room window stairs pipe lathe extrude`.
- `lib()` previews the real textures in Blender and strips them on export. `glow()` makes emitters.
- `instance scatter` for instancing, `prop` for `prop_<id>`, `tag` for extras, `collider anchor write_layout` to export collision.
- `light sun world volume probe` use runtime units.
- `merge_static cull_outside report`.
- `bake_lightmap`, `bake_vertex` (cheaper, no second UV set), `bake_probes` (offline bounce grid), `masks` (vertex wear, grime, wetness).
- `preview(path, pos, look)` renders a Cycles still.

## Tools

- `node tests/the-matrix/gfx/shoot.mjs --serve` opens the look-dev viewer. `node tests/the-matrix/gfx/shoot.mjs lobby night --q high` or `looks` renders stills. `'glb:{"glb":"assets/me/x.glb"}'` previews any model.
- `node --test tests/the-matrix/gfx/*.test.mjs` runs unit and browser tests. `MX_Q=high` picks the tier, `MX_BROWSER=webkit` runs them in Playwright WebKit.
- `tests/the-matrix/gfx/build_textures.py` rebuilds the textures and `build_hdri.py` the panoramas.

## Material sources

Scans are CC0. Full credits are in `assets/gfx/CREDITS.md`.

| id | surface | tile (m) | source |
| --- | --- | --- | --- |
| `concrete` | concrete | 2.7 | [Poly Haven: Concrete Wall 008](https://polyhaven.com/a/concrete_wall_008) |
| `concrete_dark` | concrete | 2.5 | [Poly Haven: Hangar Concrete Floor](https://polyhaven.com/a/hangar_concrete_floor) |
| `concrete_rough` | concrete | 2.4 | [Poly Haven: Concrete Floor 02](https://polyhaven.com/a/concrete_floor_02) |
| `asphalt` | concrete | 3 | [Poly Haven: Asphalt 02](https://polyhaven.com/a/asphalt_02) |
| `asphalt_wet` | concrete | 3 | [Poly Haven: Asphalt 02](https://polyhaven.com/a/asphalt_02) |
| `pavement` | concrete | 3.6 | [Poly Haven: Concrete Pavement 03](https://polyhaven.com/a/concrete_pavement_03) |
| `brick` | brick | 1.6 | [Poly Haven: Red Brick](https://polyhaven.com/a/red_brick) |
| `brick_dark` | brick | 3 | [Poly Haven: Brick Wall 001](https://polyhaven.com/a/brick_wall_001) |
| `brick_painted` | brick | 2 | [Poly Haven: Whitewashed Brick](https://polyhaven.com/a/whitewashed_brick) |
| `plaster` | plaster | 2 | [Poly Haven: Painted Plaster Wall](https://polyhaven.com/a/painted_plaster_wall) |
| `plaster_peeling` | plaster | 2.2 | [Poly Haven: Damaged Plaster](https://polyhaven.com/a/damaged_plaster) |
| `plaster_dirty` | plaster | 2.4 | [Poly Haven: Worn Plaster Wall](https://polyhaven.com/a/worn_plaster_wall) |
| `wallpaper` | paper | 0.8 | procedural |
| `wallpaper_old` | paper | 1.6 | procedural |
| `ceiling_tile` | plaster | 3.6 | [ambientCG: OfficeCeiling001](https://ambientcg.com/view?id=OfficeCeiling001) |
| `carpet` | carpet | 1.2 | [ambientCG: Carpet012](https://ambientcg.com/view?id=Carpet012) |
| `carpet_dirty` | carpet | 1.7 | [ambientCG: Carpet016](https://ambientcg.com/view?id=Carpet016) |
| `wood_floor` | wood | 2 | [Poly Haven: Wood Floor Worn](https://polyhaven.com/a/wood_floor_worn) |
| `wood_dark` | wood | 1.2 | [Poly Haven: Walnut Veneer](https://polyhaven.com/a/walnut_veneer) |
| `wood_light` | wood | 1.2 | [Poly Haven: Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01) |
| `wood_worn` | wood | 2 | [Poly Haven: Weathered Planks](https://polyhaven.com/a/weathered_planks) |
| `tatami` | fabric | 1.8 | [ambientCG: Tatami001](https://ambientcg.com/view?id=Tatami001) |
| `paper_screen` | paper | 1 | procedural |
| `marble` | stone | 2.4 | [ambientCG: Marble012](https://ambientcg.com/view?id=Marble012) |
| `marble_dark` | stone | 2.4 | [ambientCG: Marble009](https://ambientcg.com/view?id=Marble009) |
| `granite` | stone | 2.3 | [Poly Haven: Granite Tile](https://polyhaven.com/a/granite_tile) |
| `stone_tile` | stone | 3 | [Poly Haven: Large Grey Tiles](https://polyhaven.com/a/large_grey_tiles) |
| `tile_white` | tile | 1.2 | [ambientCG: Tiles107](https://ambientcg.com/view?id=Tiles107) |
| `tile_green` | tile | 1.2 | [ambientCG: Tiles032](https://ambientcg.com/view?id=Tiles032) |
| `tile_dirty` | tile | 2 | [ambientCG: Tiles141](https://ambientcg.com/view?id=Tiles141) |
| `terrazzo` | stone | 1.5 | [ambientCG: Terrazzo013](https://ambientcg.com/view?id=Terrazzo013) |
| `linoleum` | tile | 1.2 | procedural |
| `metal_brushed` | metal | 1 | [ambientCG: Metal009](https://ambientcg.com/view?id=Metal009) |
| `metal_dark` | metal | 2 | [Poly Haven: Metal Plate 02](https://polyhaven.com/a/metal_plate_02) |
| `metal_rust` | metal | 2 | [Poly Haven: Rusty Metal 04](https://polyhaven.com/a/rusty_metal_04) |
| `metal_painted` | metal | 1.5 | [Poly Haven: Green Metal Rust](https://polyhaven.com/a/green_metal_rust) |
| `metal_grate` | metal | 0.5 | procedural |
| `metal_diamond` | metal | 0.6 | [ambientCG: DiamondPlate008C](https://ambientcg.com/view?id=DiamondPlate008C) |
| `chrome` | metal | 1 | procedural |
| `brass` | metal | 1 | procedural |
| `copper` | metal | 1 | procedural |
| `corrugated` | metal | 1.12 | [Poly Haven: Corrugated Iron](https://polyhaven.com/a/corrugated_iron) |
| `roof_tar` | concrete | 2.5 | [Poly Haven: Tarred Gravel](https://polyhaven.com/a/tarred_gravel) |
| `roof_gravel` | dirt | 2 | [Poly Haven: Gravel Floor 02](https://polyhaven.com/a/gravel_floor_02) |
| `leather_red` | fabric | 0.5 | [Poly Haven: Brown Leather](https://polyhaven.com/a/brown_leather) |
| `leather_black` | fabric | 0.5 | [Poly Haven: Brown Leather](https://polyhaven.com/a/brown_leather) |
| `fabric` | fabric | 0.4 | [Poly Haven: Rough Linen](https://polyhaven.com/a/rough_linen) |
| `fabric_dark` | fabric | 0.4 | [Poly Haven: Rough Linen](https://polyhaven.com/a/rough_linen) |
| `fabric_office` | fabric | 0.5 | [ambientCG: Fabric030](https://ambientcg.com/view?id=Fabric030) |
| `curtain` | fabric | 1.2 | [Poly Haven: Velour Velvet](https://polyhaven.com/a/velour_velvet) |
| `plastic` | tile | 0.5 | procedural |
| `plastic_beige` | tile | 0.5 | procedural |
| `rubber` | fabric | 0.5 | procedural |
| `cardboard` | paper | 0.5 | [ambientCG: Cardboard005](https://ambientcg.com/view?id=Cardboard005) |
| `glass` | glass | 1.5 | procedural |
| `glass_dirty` | glass | 1.5 | procedural |
| `mirror` | glass | 1 | procedural |
| `facade_office` | concrete | 2.7 | [Poly Haven: Concrete Wall 008](https://polyhaven.com/a/concrete_wall_008) |
| `facade_glass` | glass | 1 | [ambientCG: Metal009](https://ambientcg.com/view?id=Metal009) |
| `facade_brick` | brick | 1.6 | [Poly Haven: Red Brick](https://polyhaven.com/a/red_brick) |
| `facade_old` | stone | 3 | [Poly Haven: Large Grey Tiles](https://polyhaven.com/a/large_grey_tiles) |
| `rock` | stone | 3 | [Poly Haven: Rock Face 03](https://polyhaven.com/a/rock_face_03) |
| `dirt` | dirt | 2.5 | [Poly Haven: Dirt](https://polyhaven.com/a/dirt) |
| `scorched` | dirt | 2.5 | [Poly Haven: Burned Ground 01](https://polyhaven.com/a/burned_ground_01) |
| `organic` | metal | 2 | procedural |
| `flesh_pod` | flesh | 1.5 | procedural |
| `foliage` | dirt | 1.5 | procedural |
| `emissive` | glass | – | shader |
| `screen` | glass | 0.4 | procedural |
| `tile_check` | tile | 1.2 | procedural |
| `granite_dark` | stone | 2.3 | [Poly Haven: Granite Tile](https://polyhaven.com/a/granite_tile) |
| `water` | water | 4 | procedural |
| `puddle` | water | 4 | procedural |
| `gold` | metal | 1 | procedural |
| `paint` | plaster | 2 | [Poly Haven: Painted Plaster Wall](https://polyhaven.com/a/painted_plaster_wall) |
| `void_floor` | tile | – | shader |
| `window` | glass | 1.5 | procedural |
