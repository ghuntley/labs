# gfx: renderer, materials and lighting

`R` is the renderer handed to every stage view, effect and character module. Everything below is available on it.
Colours accept `'#rrggbb'`, `0xrrggbb`, `[r,g,b]` (sRGB 0..1 or 0..255) or a `THREE.Color`. Positions are `[x,y,z]` in metres.

To try things: `node tests/shrek-2/tools/serve.mjs 8420` and open `/tests/shrek-2/gfx/lookdev.html`.
The Blender pipeline is described in `tests/shrek-2/gfx/README.md`.

## Materials

```js
const m = R.material('stone_wall');                       // shared, cached; do not mutate
const red = R.material('plaster', { tint: '#b0483a', grime: 0.6 });
const mine = R.clone(m);                                  // private copy you may animate (color, emissive, opacity)
```
A plain `m.clone()` is repaired when the mesh is first seen, but `R.clone` is the safe way.

Ids are `MATERIALS` in `core/ids.js` (also `R.ids.materials`). `SURFACES` names and common words (`stone`, `wood`, `leaves`, `cloth`) resolve too.

| Param | Meaning |
| --- | --- |
| `tint` | Average colour of the surface. The texture keeps its light and dark detail. |
| `rough`, `metal` | 0..1 |
| `scale` | Multiplies the size of the pattern (2 = twice as large). |
| `wear`, `grime`, `moss`, `wet` | Weathering 0..1. Each material has sensible defaults. |
| `emissive`, `glow` | Emission colour and strength. |
| `pom` | Relief depth in metres (0 turns it off). `normal` scales bumpiness. |
| `sss` | Subsurface scattering 0..1. |
| `opacity`, `double`, `vertexColors` | Transparency, two-sided, multiply by vertex colours. |
| `sway` | Wind sway for foliage and cloth: a number, or `{ amount, base, flutter }`. |
| `accent`, `accentMix` | Second colour for `wallpaper` and `curtain` patterns, and its strength. |
| `macro`, `seam`, `noEdges`, `clip:false` | Large-scale variation, slab seams (m), skip edge detection, keep silhouettes uncut. |

**UVs are in metres.** three.js primitives (`BoxGeometry`, `CylinderGeometry`, …) and meshes without UVs get metric UVs automatically, honouring their scale. For merged geometry call `geo = R.boxUv(geo)` or author UVs in metres. Set `mesh.userData.keepUv = true` to opt out.

### Custom materials: `R.shade(material, hints)`

Adds relief, weathering, edge wear, scattering, bounce and rim light to your own `MeshStandardMaterial`/`MeshPhysicalMaterial`. Hints may also sit in `material.userData` or glTF extras. An existing `onBeforeCompile` keeps running first.

- `pom`: relief depth in metres. The normal map then carries R,G = normal x,y and B = height (1 at the surface, 0 deepest).
- `kind`: `stone wood metal cloth ground plaster foliage food glass`, or for characters `skin fur hair eye costume character` (`wax` works for either).
- `wear grime moss wet sss macro` 0..1, `sssColor`, `sheen`, `coat`, `thin` (translucency), `sway`, `chip` (colour under worn paint).
- `rim`, `fill`, `bounce`: multipliers for those lights. `aniso` adds a brushed or hair-like highlight. `lite: true` applies lighting only. `noshade: true` opts out.
- `thinAttr: 'name'` reads translucency per vertex from a float attribute (ears, leaves). `keepNormals: true` keeps authored normals on both faces of leaf cards. `gaps: false` in `userData` keeps a leaf material's shadow solid under a wooded sky.
- `character: true` gives any material the light a figure gets. Materials found on figures get it automatically; `character: false` opts out.

## Models: `await R.model(path, opts)`

Loads a `.glb`. Materials named `lib_<id>` or `lib_<id>__tag` become library materials, with glTF extras as params. Others pass through `R.shade`. Nodes `col_*` are hidden. Node extras: `noshadow`, `noreceive`, `noEdges`, `mirror`.
Options: `materials: { <name or id>: 'other_id' | {params} | Material }`, `params` (for all), `tint`, `shadow:false`, `shade:false`, `lights:true` (adopt glTF lights), `pos`, `yaw`, `scale`.
`root.userData.animations` holds the clips. Missing UVs on library materials are regenerated.

## Lighting and `env`

`g.light(id, over, dur)` in the simulation, `R.setLighting(id, over, dur)` in the view. `over` and the stage's `env` take the same fields; `over` wins over `env`, which wins over the preset. Nested objects merge.

```js
env: {
  interior: true,
  sun: { dir: [0.5, 0.8, 0.3], color: '#ffe0c0', intensity: 3, shadow: 1, soft: 1.5 },   // dir points toward the sun; or az, el in degrees
  sky: { top, mid, horizon, glow, clouds: 0.4, cloudColor, cloudShade, stars, moon, moonSize, moonDir, sunSize, sunDir },
  fog: { color, density: 0.004, falloff: 0.02, height: 0, max: 0.9, start: 5, sun: 0.5 },
  ambient: { color, intensity: 0.5, ground },
  hdri: 'forest',
  wind: [0.8, 0, 0.3],
  grade: { exposure: 1, saturation: 1.05, contrast: 1.05, bloom: 0.06, vignette: 0.3, warmth: 0, tint },
}
```

- `sun.dir` points from the ground toward the light. When a stage fixes `sun.dir` and a low-sun preset (`golden sunset dusk sunrise`) is used, the bearing is kept and the sun is lowered; `sun.keep: true` prevents that. `az` 0 is +Z (south), 90 is +X. Daylight intensity is about 3.5, moonlight 1–2. `sun.shadow` 0..1 is shadow strength. Shadows are crisp where things touch and soften with distance; `sun.penumbra` scales that spread (0 keeps an even edge).
- `sky` also takes a single colour, the name of another preset (`sky: 'night'`), or `false`. `sky.sunDir`/`moonDir` place the disc apart from the light; sizes are radii in degrees.
- `fog` also takes a number (density), a colour or `false`. `falloff` is how fast it thins with height.
- `ambient.intensity` is the mean surrounding light (0.3 night … 0.7 bright day). `hdri` picks the probe: `meadow golden dusk night overcast forest woods snow desert beach city city_night studio cottage hearth palace ballroom tavern hall cellar factory barn forge magic room`.
- `bounce`, `rim`, `fill`: `{ color, intensity }` or a number.
- `exposure`, `saturation`, `contrast`, `bloom`, `vignette`, `warmth` may sit at top level. `exposure` is a multiplier here; `g.grade({exposure})` is in stops.
- `vol` (volumetric sunlight), `rays` (screen-space shafts), `haze` (glow around lamps), `dapple` (leaf shadows 0..1), `gaps` (openings in the shadows of high foliage 0..1; follows `dapple`), `shape` (share of ambient light moved into the key 0..0.9), `lampReach` (scales lamp ranges), `wet`, `snow`, `age` (weathering), `lightning`, `lamps` (gain on practical lights), `glow` (gain on emissives), `gi`, `contact`, `shadowRange` (m).
- `grade.adapt` 0..1 controls gentle auto exposure toward the preset's measured brightness; `grade.target` sets it (0..255). Saturation is likewise eased toward the film's; `grade.chroma` sets that goal (0..1, 0 off). Setting `saturation` yourself turns it off.
- `outside: 'night'` picks the sky seen through the windows of an interior.
- Stage only: `lights: [...]` and `volumes: [...]` (same as `addLight`/`addVolume`), `floor` (height for grime and fog), `autoLights: false`.

Extra presets: `evening` (candle-lit palace room), `sunrise`, `blizzard`, `tv_night`. `tv` is the harsh daylight of the patrol show. `ball` and `party` are outdoors at night; add `interior: true` to use them inside.

`env` describes the stage under its own lighting. When a scene calls for a preset of the other sort, such as `g.light('moonlit')` on leaving an interior stage or `g.light('forge')` on entering a building in an outdoor one, that preset decides whether it is indoors and brings its own colours and intensities. `g.light(id, { interior: true })` forces the matter. An outdoor preset used indoors (a stormy barn) keeps rain and snow off the floor.

A stage view may call `R.setLighting` during `build`; its choice stands until the scene changes the light.

**Interiors.** The key light shines through roofs with partial shadows (`sun.shadow` 0.8) so that closed rooms are never black. Only things within about 3 m of the floor cast, which leaves out ceilings and beams; `sun.reach` (m) replaces that with a fixed distance toward the light. For true window light set `sun: { shadow: 1 }` and model openings, or turn the key down and use `addLight`. Keep ceilings from casting shadows with `noshadow` if you want full sun indoors.

### Shot lighting

In directed shots the subject gets a key light from the side or three-quarter, a soft fill opposite it and a restrained rim from behind. It is automatic. The subject is the shot's own (`g.cam.subject`), else the speaker (`g.line?.body`), else whoever fills the frame; companions at the same depth share the light. The key takes its side and colour from the strongest source nearby: the sun, a window or a lamp. Outdoors, a sun that already models the face well is kept as the key, and in close-up it casts through the same sharp shadow map. In play a gentler version follows the player.

```js
g.cam.frame('shrek', 'close', { light: 'drama' });
g.cam.shot({ pos, look, light: { key: { side: 'left', angle: 60, color: '#ffc890' }, fill: 0.6, rim: 1.5 } });
g.cam.orbit('fiona', { light: false });          // only the set's own light
env: { shotLight: { contrast: 4, rim: 0.7 } }    // default for a stage; also in g.light(id, { shotLight })
R.shotLight('warm')                              // from the view; R.shotLight() clears it
```

`light` takes `false`, a number (strength), a preset name, `'left'`/`'right'`, a colour, or an object. Later layers override earlier ones: preset of the lighting, `env.shotLight`, `g.light` override, `R.shotLight`, the shot's `light`.

Presets: `auto soft drama side split back silhouette front flat top under warm cool moon fire natural off`.

| Field | Meaning |
| --- | --- |
| `preset` | Start from a named look. |
| `key` | `{ side, angle, height, dir, from, color, intensity, flicker }`, or a number, colour or side. `side angle height dir from color intensity flicker` may also sit at top level. |
| `side` | `'left'` or `'right'` of the screen, `'short'` (the cheek turned away) or `'broad'`. |
| `angle`, `height` | Degrees. `angle` 0 is from the lens, 90 from the side, 180 from behind. `height` is elevation. |
| `dir`, `from` | World direction toward the light, or a point, mark or actor it comes from. |
| `fill`, `rim` | Multiplier, colour, `false`, or `{ intensity, color, angle, height, side, dir, from }`. |
| `contrast` | Ratio of lit to shaded side (about 5 by day, 7 indoors and at night). |
| `exposure` | Stops on the subject alone. |
| `strength` | 0..1, how far the rig takes over from the set's light. |
| `ambient`, `sun`, `lamps` | Multipliers on the set's light reaching the subject. |
| `shadow`, `soft`, `falloff` | Key shadow strength, softness, and how much the key dims below the chest. |
| `subject`, `radius` | Who to light and how far around them (m). |
| `play` | Share applied during play (default 0.5; 0 off). |

Intensities are multipliers of what the rig worked out for the scene, so one setting holds across day and night. A `drive` camera counts as play unless `g.cine` is set or it is given `subject` or `light`.

### Baked light

The most-seen interiors and streets carry a probe grid path traced offline. It holds openness, bounce from sky, sun and lamps, and shadowed lamp light as separate terms, which are recombined for the current lighting. Sets and characters both read it. It needs no setup in a stage.

- After changing sets, rebake with `node tests/shrek-2/gfx/bake/bake.mjs [all | stage | stage/variant]`. The list of stages and their options is in `tests/shrek-2/gfx/bake/stages.mjs`. It needs a C++ compiler.
- A stage that has changed a lot since its bake fades back to live light by itself. Stages without a bake are lit live.
- Indoors the key light gathers where the room's own light falls and fades toward corners and under things. Outdoors, sky light is held back under eaves, awnings and canopies, and sunlight bounces back off lit ground and walls.
- `env.bake` (or in `g.light` overrides): `false`, a strength 0..1, or `{ strength, occ, amb, sky, sun, lamp, direct, key, pool, tint, even }`. `direct` is the share of fixed lamps' light taken from the bake; `key` is how much the indoor key follows the bake and `pool` how strongly it gathers around sources; `even` is how far the overall level is held to that of live light.
- A set whose materials scale `reflectedLight.directDiffuse` in `pre` counts as lit by hand, and the bake then adds only gentle occlusion and bounce.
- Lamps that follow or hang from something, and lamps added after the stage loads, stay fully live. `mesh.userData.noBake = true` leaves a mesh out of the bake.

### Practical lights

```js
const l = R.addLight({ type: 'point'|'spot', kind: 'torch', pos, target, color, intensity: 20, range: 15, angle: 0.6, flicker: 0.3, shadow, parent });
l.intensity = 5; l.color.set('#f00'); l.position.x = 3; l.visible = false; l.set({...}); l.remove();
```

`kind` fills in defaults: `candle torch fire lamp lantern window magic moon`. Any number may exist; the most relevant few are lit. `parent` attaches the light to an object. `priority` biases selection, `haze` scales its glow in the air, `always: true` ignores the preset's lamp gain. Indoors, lamps hidden behind a collision wall rank lower and dim; `through: true` exempts one.

**Shadows from lamps.** From `medium` up, the lamps that matter most around the subject cast soft shadows (one on medium, two on high, three on ultra), and figures throw a soft shadow on the set away from the leading lamp. This is automatic indoors and at night. `shadow: true` puts a lamp first and is needed for spots; `shadow: false` exempts one. `size` (m) sets how broad the source is, and `shadowNear` (m) how far from the lamp things start to cast, which by default clears the fitting it sits in. `env.lampShadows` scales or disables all of it. Fires, windows and lamps with a `kind` are preferred over fills (`haze` 0.35 or less).

`follow: actorOrObject` tracks something, with `pos` as the offset. Giving `target` implies a spot.
Emitters `fire torch candle embers cauldron magic_aura alarm_light lava_bubbles`, fixed or started by a scene, get a light automatically unless another light is within about 3 m. `{ light: false }` on the emitter or `env.autoLights: false` prevents it.
`R.flash(pos, color, intensity, dur, range)` (or one object with those fields) is a brief flash, limited for safety.

### Volumes, mirrors, contact shadows

- `R.addVolume({ kind: 'shaft'|'cone'|'fog'|'glow', pos, dir | to, size, length, radius, radius2, color, density, intensity })` → `{ object, opacity, set(p), remove() }`. Shafts start at `pos` and follow the sun unless aimed. For `fog`, `pos` is the base centre and `size` is `[x,y,z]`.
- `R.addMirror(mesh, { strength, normal, rough, distort, tint, kind:'mirror'|'floor' })`. A `mirror` material gives a true mirror; anything else gets a glossy floor reflection. One planar reflection is drawn per frame on medium and up; elsewhere the environment probe stands in.
- `R.addContact({ pos | follow, size: r | [w,d], yaw, strength })` grounds a prop. Characters get contact shadows automatically (`userData.noContact` opts out).

## Terrain: `R.terrain(opts)` → Mesh

```js
root.add(R.terrain({
  bounds: [x0, z0, x1, z1], height: (x, z) => y, extend: 400,
  layers: ['grass',
    { material: 'dirt', path: [[0, 20], [3, 0]], width: 3, wobble: 0.6 },
    { material: 'forest_floor', noise: { scale: 15, threshold: 0.55 } },
    { material: 'rock', slope: 35 }],
}));
```

Up to four layers; the first is the base and each later one paints over those before. A layer shows where all its conditions hold:
`slope` (degrees, min or `[min,max]`), `height: [min,max]` / `above` / `below`, `mask` (shape or `(x,z,y,slope)=>0..1`), `noise`, `surface` (matches `def.surfaceAt`), `avoid`. Also `tint scale rough pom wet opacity soft`.
Without `layers`, `material` is used with automatic variation and rock on steep slopes (`auto:false` disables; `surfaces:true` follows `def.surfaceAt`).
Other options: `res` or `cell`, `extend` (continue past the bounds toward the horizon), `outer(x,z,dist,height)`, `rise`, `water` (level for wet shores), `holes`, `colorAt(x,z,y)`, `paths`, `castShadow`.
`mesh.userData`: `heightAt(x,z)`, `layerAt(x,z)`, `weightsAt(x,z)`, `weightOf(id,x,z)`.

**Shapes** (terrain, scatter): `[x0,z0,x1,z1]`, `[x,z,r]`, `{rect}`, `{circle:[x,z,r]}`, `{ellipse:[x,z,rx,rz]}`, `{path, width}`, `{poly}`, `{box:[x,z,w,d], yaw}`, collision solids, a function, or a list. Add `soft`, `wobble`, `pad`, `invert`.

## Water: `R.water(opts)` → Mesh

`kind`: `sea lake pond swamp moat river fountain lava potion milk mud`.
`{ kind, pos, size:[x,z] | radius | bounds | path + width, color, shallow, depth, clarity, waves, chop, foam, flow:[x,z]|speed, glow, scum, bubbles, swirl, reflect, ground }`.
Depth and shore foam come from the terrain when there is one. `sea` of 400 m or more follows the camera. `mesh.userData.heightAt(x,z)` and `.set({color, glow, flow})`.

## Ground cover: `R.scatter(opts)` → Group

`kind`: `grass lawn tallgrass drygrass wheat flowers daisies tulips reeds ferns clover weeds mushrooms pebbles lilypads shrubs`.
`{ kind, area, height, density, count, max, scale, colors|color, avoid, mask, on:['grass'], slope, clump, range, sway, seed, points }`.
`height` is the ground (function or level), as for terrain; it defaults to the stage terrain. `scale` sizes plants (number or `[min,max]`). Cover avoids water and collision solids, and on layered terrain keeps to grassy layers. Pass `geometry`+`material` or `object` to instance your own model.

## Decals: `R.decal(opts | [opts])`

`kind`: `cracks moss stain leaves scorch poster runes footprints grime drips puddle splat petals hooves notice ivy`.
`{ kind, pos, normal | facing, size, rot, color, opacity, glow, target, map }`. `pos` may be `[x,z]` on the ground. `target` projects onto a mesh; on terrain decals drape. A list is merged into few draw calls. `map` uses your own texture or image path.

## Hooks for custom and character shaders

Figures' standard materials receive shot lighting, rim and fill automatically. The shot's key goes through `RE_Direct` like any other light. Call `R.shade(m, { kind: 'skin' })` (or `fur hair eye costume cloth wax`) for scattering, sheen, hair highlights or an eye catchlight; tune with `sss sssColor thin sheen coat aniso rim fill`. `userData.noshade = true` on a material or the figure root opts out. A material that replaces `RE_Direct` in its own `onBeforeCompile` keeps its lighting model and still gets fill, rim and bounce.

`R.extend(material, code, uniforms)` inserts GLSL into a shaded material. Additions survive later `R.shade` calls and tier changes. Call `R.clone` first on a library material.

| Piece | Where |
| --- | --- |
| `vpars`, `fpars` | Declarations. |
| `vbegin` | After `begin_vertex`; edit `transformed`. `vworld` runs after `vS2W` (world position) is set. |
| `color`, `rough`, `metal`, `normal`, `emit` | After the matching three.js chunk. |
| `direct` | Inside the per-light function, with `L N V P m R nl`. |
| `maps2`, `pre`, `light` | After environment lookup; before and after the renderer's own lighting terms (`reflectedLight`). |
| `out` | Before output; edit `outgoingLight` and `diffuseColor.a`. |

In `emit` you can set these per pixel, which suits one material covering a whole body: `s2Sss` (scattering), `s2Thin` (translucency), `s2ScatterC`, `s2Sheen`, `s2Coat`, `s2Aniso`, `s2Tan` (strand direction, view space), `s2Occ` (occlusion), `s2RimK`, `s2FillK`. In `light`, `s2RigW` tells how much the shot lighting applies at this pixel.

```js
const body = R.shade(new THREE.MeshStandardMaterial({ vertexColors: true }), { kind: 'character' });
R.extend(body, {
  vpars: 'attribute vec2 surf; varying vec2 vSurf;', vbegin: 'vSurf = surf;',
  fpars: 'varying vec2 vSurf;',
  emit: 's2Sss = vSurf.x; s2Thin = vSurf.y; s2Sheen = 1. - vSurf.x;',
});
```

`R.uniforms` holds shared uniforms to bind in your own `ShaderMaterial`; `R.glsl.uniforms`, `.common`, `.fog` declare them:
`s2Time`, `s2SunDir`, `s2SunColor`, `s2Ambient`, `s2Bounce`, `s2Rim`, `s2Fill`, `s2Fog` (rgb, density), `s2FogP`, `s2FogSun`, `s2Wind` (x, z, strength), `s2Env` (floor, wet, snow, age), `s2Misc.x` (exposure), `s2Air` (dapple, indoors, canopy gaps), `s2Push` (up to four bodies as x, y, z, radius), `s2Noise`.

Sun shadows (two cascades) apply to every lit three.js material. Fog, occlusion, exposure and grading are applied to the whole frame afterwards, so custom shaders should output linear HDR and need no fog or tone mapping. Include `<tonemapping_fragment>` and `<colorspace_fragment>` for the `min` tier. `R.look` is the resolved lighting; `R.exposure` the current exposure. `R.prepare(obj)` readies late additions at once. `R.onBeforeRender(fn)`.

### Effects and particles

```js
const mat = new THREE.ShaderMaterial({ uniforms: { ...R.fx.uniforms, map }, transparent: true, depthWrite: false,
  vertexShader: R.glsl.fx + `varying vec3 vL; … vL = s2LightAt(world, vec3(0.)); …`,
  fragmentShader: R.fx.glsl + `… gl_FragColor = vec4(s2ApplyFog(tex.rgb * vL, vW), tex.a * s2Soft(vDepth, 0.6));` });
const puff = new THREE.Mesh(geo, mat); R.scene.add(puff);
R.fx.layer(puff);
```

- `s2LightAt(world, normal)`: sky, shadowed sun and nearby lamps; pass `vec3(0.)` for a puff. `s2ShadowAt(world)`: 1 lit, 0 shadowed. Both work per vertex.
- `R.fx.layer(obj)` draws the object after fog and occlusion and exposes scene depth. `s2Soft(viewDepth, metres)` hides it behind geometry and softens intersections; `s2SceneDepth()` is the raw distance. `s2ApplyFog` / `s2FogAt` supply fog there (for additive blending scale by `1. - s2FogAt(w).a`). Normal and additive blending are converted for you.
- On `min` there is no layer: `layer` returns false, the object draws normally and the helpers become no-ops. `R.fx.layered` tells which. Spread `R.fx.uniforms` into your own object; don't clone the material.

## Post channels

`g.grade({ fade, flash, desat, blur, hurt, dream, magic, tv, sepia, vignette, exposure, whiteout, dizzy })`, all 0..1 except `exposure` (stops). Depth of field follows the camera's `focus` and `blur`, settling on the characters in frame. A shot aimed more than 5 m away with `blur` of 0.5 or less holds everyone in view sharp. Pass `focus` to `g.cam.shot` to pin it.

## Antialiasing and stills

From `medium` up the frame is antialiased over time. Moving meshes and skinned bodies carry their own motion; lower tiers keep FXAA.
- Effects in `R.fx.layer` are laid on after the history is resolved, so they never smear. Put fast or glowing things there.
- `material.userData.reactive = 0..1` (or on the object, for transparent meshes) makes an animated surface lean on the current frame. `material.userData.static = true` leaves a mesh out of the motion pass.
- `R.grab(canvas)` settles the last frame and copies it to a 2D canvas. `__TRAILER__.grab` uses it.
- Motion blur on `high` and `ultra` follows `settings.motion`. `settings.motionBlur = 0` turns it off, `settings.taa = false` returns to the older antialiasing.

## Tiers

`min low medium high ultra`, or `auto`. `R.q` exposes `level scale shadows texSize lights particles density crowd post`. A governor lowers resolution and, on auto, the tier when frames run slow.
