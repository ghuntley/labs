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
| `accent` | Second colour for `wallpaper` and `curtain` patterns. |
| `macro`, `seam`, `noEdges`, `clip:false` | Large-scale variation, slab seams (m), skip edge detection, keep silhouettes uncut. |

**UVs are in metres.** three.js primitives (`BoxGeometry`, `CylinderGeometry`, …) and meshes without UVs get metric UVs automatically, honouring their scale. For merged geometry call `geo = R.boxUv(geo)` or author UVs in metres. Set `mesh.userData.keepUv = true` to opt out.

### Custom materials: `R.shade(material, hints)`

Adds relief, weathering, edge wear, scattering, bounce and rim light to your own `MeshStandardMaterial`/`MeshPhysicalMaterial`. Hints may also sit in `material.userData` or glTF extras. An existing `onBeforeCompile` keeps running first.

- `pom`: relief depth in metres. The normal map then carries R,G = normal x,y and B = height (1 at the surface, 0 deepest).
- `kind`: `stone wood metal cloth ground plaster foliage food glass`, or for characters `skin fur hair wax eye character`.
- `wear grime moss wet sss macro` 0..1, `sssColor`, `sheen`, `coat`, `thin` (translucency), `sway`, `chip` (colour under worn paint).
- `rim`, `fill`, `bounce`: multipliers for those lights. `lite: true` applies lighting only. `noshade: true` opts out.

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

- `sun.dir` points from the ground toward the light. `az` 0 is +Z (south), 90 is +X. Daylight intensity is about 3.5, moonlight 1–2. `sun.shadow` 0..1 is shadow strength.
- `sky` also takes a single colour, the name of another preset (`sky: 'night'`), or `false`. `sky.sunDir`/`moonDir` place the disc apart from the light; sizes are radii in degrees.
- `fog` also takes a number (density), a colour or `false`. `falloff` is how fast it thins with height.
- `ambient.intensity` is the mean surrounding light (0.3 night … 0.7 bright day). `hdri` picks the probe: `meadow golden dusk night overcast forest woods snow desert beach city city_night studio cottage hearth palace ballroom tavern hall cellar factory barn forge magic room`.
- `bounce`, `rim`, `fill`: `{ color, intensity }` or a number.
- `exposure`, `saturation`, `contrast`, `bloom`, `vignette`, `warmth` may sit at top level. `exposure` is a multiplier here; `g.grade({exposure})` is in stops.
- `vol` (volumetric sunlight), `rays` (screen-space shafts), `haze` (glow around lamps), `dapple` (leaf shadows 0..1), `wet`, `snow`, `age` (weathering), `lightning`, `lamps` (gain on practical lights), `glow` (gain on emissives), `gi`, `contact`, `shadowRange` (m).
- `grade.adapt` 0..1 controls gentle auto exposure toward the preset's measured brightness; `grade.target` sets it (0..255).
- Stage only: `lights: [...]` and `volumes: [...]` (same as `addLight`/`addVolume`), `floor` (height for grime and fog), `autoLights: false`.

Extra presets: `evening` (candle-lit palace room), `sunrise`, `blizzard`, `tv_night`. `tv` is the harsh daylight of the patrol show. `ball` and `party` are outdoors at night; add `interior: true` to use them inside.

**Interiors.** The key light shines through roofs with partial shadows (`sun.shadow` 0.7) so that closed rooms are never black. For true window light set `sun: { shadow: 1 }` and model openings, or turn the key down and use `addLight`. Keep ceilings from casting shadows with `noshadow` if you want full sun indoors.

### Practical lights

```js
const l = R.addLight({ type: 'point'|'spot', kind: 'torch', pos, target, color, intensity: 20, range: 15, angle: 0.6, flicker: 0.3, shadow, parent });
l.intensity = 5; l.color.set('#f00'); l.position.x = 3; l.visible = false; l.set({...}); l.remove();
```

`kind` fills in defaults: `candle torch fire lamp lantern window magic moon`. Any number may exist; the most relevant few are lit. `parent` attaches the light to an object. `priority` biases selection, `haze` scales its glow in the air, `always: true` ignores the preset's lamp gain. `shadow: true` works for one spot on high.
Stage emitters `fire torch candle embers cauldron alarm_light lava_bubbles` get a light automatically unless one is already within 2.5 m.
`R.flash(pos, color, intensity, dur, range)` is a brief flash, limited for safety.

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
`{ kind, pos, normal, size, rot, color, opacity, glow, target, map }`. `target` projects onto a mesh; on terrain decals drape. A list is merged into few draw calls. `map` uses your own texture or image path.

## Hooks for custom and character shaders

- Figures' standard materials receive rim and fill light automatically. Call `R.shade(m, { kind: 'skin' })` (or `fur hair cloth wax eye`) for scattering and sheen; tune with `sss sssColor thin sheen rim fill`. `userData.noshade = true` on a material or the figure root opts out.
- `R.extend(material, { vpars, vbegin, fpars, color, rough, normal, emit, maps2, pre, light, out }, uniforms)` inserts GLSL into a shaded material. `vS2W` is world position; in `light` you can add to `reflectedLight`; `s2Occ` scales ambient; `out` may edit `outgoingLight`.
- `R.uniforms` holds shared uniforms to bind in your own `ShaderMaterial`; `R.glsl.uniforms`, `.common`, `.fog` declare them:
  `s2Time`, `s2SunDir`, `s2SunColor`, `s2Ambient`, `s2Bounce`, `s2Rim`, `s2Fill`, `s2Fog` (rgb, density), `s2FogP`, `s2FogSun`, `s2Wind` (x, z, strength), `s2Env` (floor, wet, snow, age), `s2Misc.x` (exposure), `s2Noise`.
- Sun shadows (two cascades) apply to every lit three.js material. Fog, occlusion, exposure and grading are applied to the whole frame afterwards, so custom shaders should output linear HDR and need no fog or tone mapping. `R.sun.shadow.map` and `.matrix` are there if you need them. `R.look` is the resolved lighting; `R.exposure` the current exposure.
- `R.prepare(obj)` readies late additions at once. `R.onBeforeRender(fn)`.

## Post channels

`g.grade({ fade, flash, desat, blur, hurt, dream, magic, tv, sepia, vignette, exposure, whiteout, dizzy })`, all 0..1 except `exposure` (stops). Depth of field follows the camera's `focus` and `blur`.

## Tiers

`min low medium high ultra`, or `auto`. `R.q` exposes `level scale shadows texSize lights particles density crowd post`. A governor lowers resolution and, on auto, the tier when frames run slow.
