# Renderer

`R` is the renderer handed to every place view and subsystem. It lights any `MeshStandardMaterial` or `MeshPhysicalMaterial` in the scene, including ones with their own `onBeforeCompile`. A place needs no `env` at all: its `look` supplies sun, sky, fog and grade, and interiors with few lights get automatic ones.

`tests/the-hangover/render/lookdev.js` has worked examples of most of what follows.

## env

Put `env` on a place or a variant. Every field is optional. The same fields work as `over` in `g.look(id, over, sec)`, and a view can call `R.setEnv({...})` while building.

```js
env: {
  sun: { az: 20, el: 35, color: '#fff0dc', power: 3.5 },
  ceiling: 3.6,
  exposure: 0.2,
  fog: { density: 0.002 },
  lights: [{ pos: [0, 2.5, 0], color: '#ffc890', power: 8 }],
  windows: [{ pos: [0, 1.8, -5] }],
  looks: { night: { sun: false, exposure: 0.5 } },
}
```

**Place**

| Field | Meaning |
| --- | --- |
| `indoor` (or `interior`) | Treat as an interior. Defaults to the place's `indoor`, then the look's. |
| `ceiling` | Ceiling height in metres. Defaults to the top of the tallest solid. |
| `box` | `[x0,y0,z0,x1,y1,z1]` of the lit interior. Defaults to the extent of the solids. |
| `shadowRange` | Metres covered by sun shadows around the camera. |
| `looks` | Overrides for one look id, or for `day` / `night`, applied after the rest of `env`. Use this when a place is seen in several looks. |

**Sun and sky**

| Field | Meaning |
| --- | --- |
| `sun` | `{ az, el, dir, color, power, soft, shadow, strength }`, or `false`. `az` is the compass bearing the light comes from in degrees (0 north/-Z, 90 east/+X). `el` is degrees above the horizon. `dir` is a vector toward the sun. Power 3–4 is daylight. |
| `sky` | Visible sky: `desert clear clouds hazy golden dawn dusk night`, or `null`. |
| `hdri` | Light and reflections. Any sky, or `city_day city_night room_day room_warm room_night room_cool room_home`, or a path to your own `.hdr`/`.exr`. |
| `skyK skyTint skySat skyTurn skyGlow skyGlowColor` | Brightness, tint, saturation, rotation (degrees) and horizon glow of the sky. |
| `ground` | Colour of the ground for reflections and bounced light outdoors. |
| `ambient ambientTint reflect fill bounce` | Strength and tint of ambient light, reflection strength, flat extra light `[r,g,b]`, bounce multiplier. |

**Air**

| Field | Meaning |
| --- | --- |
| `fog` | `{ color, density, height, falloff, start, max, sun }`, a density, or `false`. Without `color` it matches the horizon. |
| `haze shafts glow rays` | Density of volumetric air, strength of sun shafts through it, halos around lamps, screen-space sun rays. |
| `wet` (or `wetness`) | 0..1. Darkens surfaces and puts reflective puddles on ground. |
| `wear` | Multiplier on weathering everywhere (1 default). |
| `wind` | Sway of foliage. |

**Lights and probes**

| Field | Meaning |
| --- | --- |
| `lights` | List of `R.light` descriptions. |
| `beams` | List of `R.shaft` descriptions (a list in `shafts` works too). |
| `autoLight` | `false` disables automatic lights; a number forces them at that strength. `lamps: { color, power }` styles them. |
| `probes` | `[{ pos, color, power, radius }]` soft pools of fill light in the bounce volume (power about 0.2–1). One with `reflect: true` and optional `box` places the reflection probe. |
| `probe` | `{ pos, box }` for the interior reflection probe, or `false`. |
| `windows` | `[{ pos, radius, power }]` daylight spilling in around a window. |
| `baked` | Path to a bounce volume from `hg_bake.bake_volume`. `volume: false` turns the volume off. |
| `mirror` | `false` stops the largest polished floor or pool becoming a mirror automatically. |
| `ssr` | 0..1 screen-space reflections on the floor (follows `wet` by default). |
| `decals clutter` | Lists of `{ kind, pos, normal, ... }` and `{ theme, area, ... }`. |

**Camera and grade**

`exposure` (stops), `autoExposure` (0..1), `key` (target brightness), `bloom`, `bloomAt`, `ao`, `contact`, `gi`, `dof`, `rim: { color, power }`, `charFill`, `tint`, `sat`, `contrast`, `lift`, `gamma`, `gain`, `shadows`, `highlights`, `vignette`, `grain`, `fringe`, `sharpen`, `halation`, `glare`, `warm`, `mono`, `daze`, `cctv`. Defaults are in `looks.js`.

`flashback`, `cctv` and `snapshot` restyle whatever light the place already has.

**Calibration.** Places own their exposure, ambient and balance. The renderer adds only gentle, shared treatment over what they ask for, and `R.look` keeps the authored values.

- `cal: { amb, bounce, lamps, sun, haze, sky, sat }` multiply, `cal.ev` adds stops, `cal.con` adds contrast, `cal.wb` multiplies the tint. `cal.fit` (0..1) scales the small per-look grade in `gradefit.js`, applied beside these values as `R.look.fit`. `cal: false` turns all of it off.
- `ambSat`, `lampSat`, `sunSat`: colour kept in ambient, warm practical and sun light. `R.light({ ..., pure: true })` exempts one lamp.
- `lampFall` 0..1 tightens the pools of practical light.
- `balance` 0..1 automatic white balance, which acts only on strong casts. `adapt: [down, up]` limits auto exposure in stops. Metering favours the subject's face.
- `slope` is contrast in scene light about the look's mid grey, `toe` deepens what lies below it (together they never take away more than about a third), `black` crushes the darkest values and `shoulder` eases highlights toward white.
- `skyDepth` darkens the sky toward the zenith. `skyGrad` 0..1 swaps the sky's hue for a gradient from `skyLow` to `skyHigh` at the same level.
- Refit with `tests/the-hangover/render/dump_grade.mjs` and `fit_grade.py`.

## Lights

`R.light({ type, pos, at, dir, color, power, range, angle, penumbra, shadow, flicker, glow, priority, parent, bake })` returns `{ obj, set(p), remove() }`.

- `type` is `point`, `spot`, `area` (a wide soft spot) or `sun`. Giving `at` or `dir` implies a spot.
- `power` is in candela-like units: 2–5 for a table lamp, 10–20 for a ceiling light, 40+ for a street lamp.
- `angle` is the half-angle in radians. `flicker` 0..1. `glow` scales the halo in the air. `parent` attaches it to a moving object.
- You may declare dozens. The most important few near the camera are lit live (6 on phones, 14 on high); `priority` helps one win. The rest still contribute bounce light.
- `shadow: true` competes for one to three shadow slots, chosen when the place loads.

`R.flash(pos, color, power, sec, range)` is a brief burst. `R.shaft({ from, to, radius | size: [w, h], spread, color, power, parent })` is a hand-placed beam; sun through real window openings also makes shafts by itself. `R.haze(pos, radius, k)` adds heat shimmer. `R.lightAt(pos)` returns `{ sun, dir, ambient, night, indoor }` for lighting particles. `R.relight()` re-solves bounce and reflections after a big change.

## Surfaces

`R.surface(id, params)` returns a shared material. Call `.clone()` before changing one.

| Param | Meaning |
| --- | --- |
| `color` | Recolours the surface. `tint` multiplies instead. |
| `rough metal` | Mean roughness and metalness. |
| `scale` | Multiplies the size of the texture. `tile` sets metres per repeat. |
| `relief` | Parallax depth in metres, or `false`. `clip: false` keeps silhouettes straight. |
| `wear dirt imperfections dust` | Multipliers, 1 default. `wearColor`, `dirtColor`. |
| `glow glowK opacity double` | Emission, transparency, two-sided. |
| `bump coat sheen scatter trans scatterColor` | Normal strength, clear coat, cloth sheen, subsurface scattering. |
| `seams` | `[w, h]` metres between panel joints, or `false`. |
| `mapping` | `auto`, `uv` (trust my metre UVs), `box`, `world` or `fit`. |
| `local` | Keeps grime attached to a moving object. |
| `vertexColors` | Multiply by vertex colours. |
| `map` | For `screen`: a texture or path to show. |

UVs are in metres. Built-in three.js geometries and meshes without UVs are mapped automatically. For the best clipped silhouettes on brick, stone and tile, use sharp-edged boxes (`R.geo.box(w, h, d, 0)`).

Extra surfaces beyond the catalog: `lampshade skin wax ceramic lacquer copper frosted_glass tinted_glass pool_water neon`. `R.surfaces` lists them all.

## Custom materials

`R.treat(material, opts)` adds the same features to your own standard material and returns it. Your `onBeforeCompile` still runs, whether set before or after.

- `kind` chooses how it ages: `stone plaster wall wood floor polish tile cloth carpet leather metal gilt paint plastic paper plant bark roof car glass skin plain none ground road`. `skin`, `fur`, `hair` and `character` get rim light and no grime.
- `wear`, `dirt` (0.6 default), `imperfections`, `dust`, `wearColor`, `dirtColor`, `edgeWidth`, `grimeScale`, `local`.
- `scatter` 0..1, `trans`, `scatterColor`. Implied by `kind: 'skin' | 'foliage' | 'curtain' | 'lampshade' | 'wax'`.
- `rim` 0..1. `reflect: true` lets it show a mirror. `sway: true` moves it in the wind.

**Custom height maps.** Set `relief` in metres and give the height (white is high) in one of these ways:

1. `height: texture` or `height: 'assets/<owner>/x_h.webp'`, with optional `channel: 'r'|'g'|'b'|'a'`.
2. `material.displacementMap` or `material.bumpMap`, which is taken over.
3. `heightIn: 'alpha'` reads the alpha of `roughnessMap`.
4. Otherwise `aoMap` is used.

The height map shares the UVs of the material's other maps, and all of them shift with the parallax. Supply a matching normal map. `R.tune(material, { wear, dirt, dust, relief, rough, bump })` adjusts levels live. `hook` is an internal extension point used by `js/props`.

## Models

`await R.model(path, { params, treat, shadow, skinned })` loads a glb.

- Materials named `srf_<surface>[__tag]` become library surfaces; their extras are surface params. `params` overrides per surface or per material name.
- Other materials go through `R.treat` with their extras (`relief kind wear dirt scatter scatterColor trans height channel clip rim local dust imperfections wearColor reflect sway wet`). A relative `height` path sits beside the glb. `treat: false` opts out. `lightmap` and `lightmapK` add a light map on the second UV set.
- Node extra `shadow: false` stops casting. `hg_light`, `hg_probe` and `hg_mirror` create lights, probes and mirrors.

`tests/the-hangover/render/hg_bake.py` extends `tools/hgb.py` with vertex baking of occlusion, curvature and dirt (`bake`), `light`, `probe`, `mirror`, `bake_volume` and `export`.

## Reflections

`R.mirror(mesh, { normal, strength, rough, distort, priority })` makes a floor, pool or wall mirror reflect. One mirror is live at a time, from `medium` up. Any glossy treated surface in the same plane reflects too.

## Decals

`R.decal(kind, pos, normal, { size, turn, opacity, color, parent, onto, depth })` returns `{ obj, set, remove }`. `size` is a width or `[w, h]`. On floors the top of the image points north. `onto` projects onto a mesh. Static decals share one draw call.

Kinds: `stain stain2 coffee wine water_stain ring spill puddle oil splat crack crack2 shatter scuff scratches claws skid tracks line line_yellow double_yellow dash arrow stop crosswalk hazard grime leak rust_leak dirt dirt_edge dust soot sand_drift manhole drain patch pothole gum footprints pawprints confetti petals leaves litter glass_bits chips_scatter poster poster2 poster3 poster4 notice sign_exit sign_parking sign_keepout sign_wet sign_valet graffiti chipped shadow vent`.

For your own artwork pass `map` (texture or path), `paint(ctx, w, h)`, `canvas`, or `text` with `bg`, `color`, `font`, `border`. `glow` makes it emissive.

## Clutter

`R.clutter(theme, [x0, z0, x1, z1] | [[x,y,z], ...], opts)` returns `{ obj, count, remove }`. It avoids the place's solids and merges into a few meshes.

Themes: `party_mess hotel casino street desert office home wedding garage garden construction bar table roof litter`, or the name of a single piece.

Options: `density count max seed y` (number or `(x, z) => y`) `scale turn avoid` (`[x,z,r]` or `[x0,z0,x1,z1]`) `only exclude items` (`{ piece: weight }`) `edge clump tidy decals big shadow parent`.

Pieces: `bottle beer can cup glass flute mug plate pizza slice confetti streamer balloon cards chips chipstack cash dice cloth towel cushion shoe feathers paper stack crumple books bookrow pen folder binder stapler vase flowers bowl candle plant succulent toiletries remote magazine ashtray ticket bucket wrapper butts flyer newspaper bag carton crate leaves weeds rock pebbles shrub brush tuft grass yucca cactus stick petals gift lantern blooms tyre drum pail oilcan toolbox wrench pallet planks bricks rubble pipe rag cone hubcap`.

## Geometry

`R.geo` returns `BufferGeometry` with metre UVs.

```js
const k = R.geo.kit();                       // one merged mesh per material
k.box(R.surface('plaster'), 4, 3, 0.2, 0, 0, -3);   // w h d, x y z with y at the base
k.add(R.geo.trim(4, 'crown', { w: 0.12, h: 0.15 }), mat, [0, 2.85, -2.9]);
root.add(k.build());
```

- `box(w, h, d, bevel = 0.01, { base })`, `cyl(r, h, { top, bevel, open, seg })`, `sphere`, `torus`, `plane(w, h, { flat, fit })`
- `lathe([[r, y], ...], seg)`, `extrude(outline, depth, { bevel, holes, center })`, `roundRect(w, h, r)`, `tube(points, r)`
- `moulding(path, profile, { w, h, closed, flip })`, `trim(len, profile, o)`, `frame(w, h, profile, { t, d, open })`. Profiles: `flat chamfer base crown ogee round bead rail casing step cornice`, or your own `[[out, up], ...]`.
- `panel(w, h, { cols, rows, gap, style: 'raised'|'flat'|'slats'|'frame' })`, `slab(w, d, { tile, gap, thick })`
- `stairs(w, rise, run, n)`, `arch(w, h, depth, ow, oh)`, `column(r, h)`, `drape(w, h, { folds, amp })`
- `place(g, pos, rot, scale)`, `merge(list)`, `paint(g, color)`, `metreUV(g)`, `Builder`

## Other hooks

- `R.rim(obj, k)` gives an object character rim light. Figures get it automatically.
- `R.contact(obj, w, len, alpha)` adds a soft ground shadow and returns a remover.
- `R.before(fn)` runs before each frame. `R.track(promise)` holds `R.ready()` until it settles.
- `R.look`, `R.lookId`, `R.env`. `R.look.night` is 0 by day and 1 at night.
- `R.texture(path, { srgb, repeat, flipY })` loads a texture sized for the tier.
- `obj.userData.hgIgnore` hides a mesh from place analysis. `material.userData.hgSkip` leaves a material untouched.

## Tiers

`min low medium high ultra`, chosen by `pickTier()`. Resolution adapts while playing. `R.tuning.on` switches single effects. Check a scene with `node tests/the-hangover/render/lookdev.mjs --q high`.

## Shot lighting

In composed shots the renderer lights the subject with a key from the side or three-quarter back, a controlled fill and one restrained rim. The side, angle and colour come from the strongest nearby window, lamp or the sun. On `medium` and up the key casts a real shadow across the face. A second face in a two-shot is lit too, and the rig fades out in wide shots. It runs automatically on every existing shot, so you only need this to direct it.

```js
g.cam.frame(phil, 'close', { light: 'side' });
g.cam.shot({ from, at, subject: stu, light: { preset: 'hard', side: 'left', key: 1.2, from: [4, 2.5, -3] } });
g.cam.orbit(alan, { light: false });
g.cam.manual(fn, 0, { subject: jade, light: { key: 0.8, grade: { ev: -0.3 } } });
g.cam.light = { preset: 'back', rim: 1.5 };   // change the current shot
g.shotLight = 'soft';                          // every shot for the rest of the scene
env: { shotLight: { fill: 0.2, from: [6, 2, 0] } }   // default for a place; also in env.looks.<id>, g.look() and R.setEnv()
R.shotLight({ preset: 'soft' });               // from view code; R.shotLight(null) clears it
```

Layers apply in this order, each overriding only the fields it names: the look's defaults, `env.shotLight`, `g.shotLight`, `R.shotLight()`, then the shot's own `light`. `R.shotLight()` lasts until the place is cleared.

A description is `false` (off), `true` (automatic), a number (`gain`), a preset name, or an object.

**Presets:** `auto` `side` `back` `three` `front` `top` `under` `soft` `hard` `lowkey` `silhouette` `natural` `off`. `natural` leaves the scene's own light on the subject and adds only a touch of fill and rim. `off` drops the light but keeps `grade`.

| field | meaning |
| --- | --- |
| `preset` | Starting point from the list above. |
| `strength` | 0..1 blend between the scene's light and the rig. |
| `gain`, `ev` | Multiplier and stops on all of the rig's light. |
| `key` | Level of the key. 1 is a normally exposed face for the current look. |
| `fill` | Light on the shadow side as a share of the key. 0.2 is about 5:1. |
| `rim` | Level of the rim. 1 is the restrained default, 0 none. |
| `color`, `fillColor`, `rimColor` | Colours. By default they follow the motivating light and the room. |
| `tint` | 0..1 how much of the motivating light's colour the key takes. |
| `side` | `'left'` or `'right'` on screen (or -1, 1). `'short'` keys the side of the face turned away from the lens, `'broad'` the near side. |
| `angle`, `elevation` | Degrees. `angle` 0 is from the lens, 90 from the side, 180 from behind. `elevation` is above the eyes. |
| `range` | `[min, max]` degrees within which the motivating light may move `angle`. |
| `from` | World point `[x, y, z]` or a mark name that motivates the key. |
| `pos` | Exact world position of the key. |
| `soft` | 0..2 softness of the key and its shadow. |
| `shadow` | `false` or 0..1 for the face shadow. |
| `rimAngle`, `rimSide` | Rim placement. `rimSide` -1 is opposite the key (default), 1 the same side. |
| `keep` | 0..1 share of the scene's own light left on the subject. By default it follows from `fill`. |
| `reach` | Metres below the face over which the key eases off. |
| `spill` | 0..1 share of the key that also falls on the set around the subject. |
| `subject`, `at` | Light another actor (actor or id), or a fixed world point. |
| `with`, `second` | Second face to light (actor or id, `false` for none) and its share of the key. |
| `wide` | `true` keeps the rig at any distance. `[full, none]` sets the head sizes (share of frame height) over which it fades. |
| `lock` | `'world'` holds the direction through the shot, `'camera'` follows the lens. Orbits lock by default. |
| `flicker` | 0..1 unsteadiness, for fire or failing tubes. |
| `fade` | Seconds to ease a change within a shot. Cuts are instant. |
| `zones` | `[{ box: [x0, y0, z0, x1, y1, z1], light }]` applied where the subject stands. Meant for `env.shotLight`. |
| `grade` | Grade trim for the shot, below. |

A shot that gives its own `light` (other than a bare `{ grade }`) is lit at any distance.

**Grade trim.** `light.grade`, `env.grade` and `R.grade(trim)` combine over the look and are free to change every frame: `{ ev, contrast, sat, warm, tint, black, vignette, bloom, grain }`. `ev` is in stops. `contrast`, `sat`, `vignette`, `bloom` and `grain` multiply. `warm` runs -1..1. `tint` is a colour or `[r, g, b]`. `black` crushes (+) or lifts (-) the darkest values, about ±0.05. A bare number is `ev`.

**Lamps.** Flashes, effect lights and vehicle lamps are never turned down on the subject. `R.light({ ..., keep: true })` protects any other lamp, and `motivate: false` stops a lamp from steering the key. `env.windows` entries (`{ pos, radius, power }`) steer it by day.

`R.shotInfo` reports `{ on, strength, subject, second, side, angle, elevation, key, fill, rim, pos, dir, color, source, mode, shadow, preset }`. `mode` is `rig`, or `sun`, `shaped` or `bounce` when the subject stands in direct sun. Each look carries its own defaults in `rig`. The rig is off on `min` and under the `cctv` and `snapshot` looks.

**For cast.** The key, fill and rim arrive through `RE_Direct`, so any character shader that replaces it receives them. `hgObj.z` marks a material as belonging to a character; `R.rim(obj)` and `R.treat(m, { kind: 'character' | 'skin' | 'hair' | 'fur' })` set it. `hgObj.x` still scales the rim. Keep `castShadow` on heads and hair. After `#include <lights_fragment_begin>`, `hgShotW` (0..1) says how strongly the rig holds this pixel and `hgShotKey` is the view-space direction toward the key; `HG_SHOT` is defined. `R.treat(m, { held: 0.8 })` lets something carried take part of the light.

## Extensions

`R.extend({ uniforms, vhead, vmain, head, pre, indirect, post, edit, light, bound, at, clear })` lets `js/bake` take part in lighting. The shader points are listed at the top of `shade.js`. `light(ctx)` runs whenever a place is lit and returns true to replace the live bounce volume; `ctx` is what `R.lighting()` returns. Keep these points working when changing the shaders. `lamp.tag` reaches `HG_EXT_LAMP` as `hgLX[i].x`. Lamps in `ctx.lamps` carry their calibrated colour and power in `c` and `k` and the authored ones in `raw`; `ctx.calib` gives `{ ambSat, lampFall, bounceMulti, openFloor }`, the settings the live solver runs with. `at(pos, out)` may also set `out.vis` (0..1), the share of sunlight reaching that point, which the shot rig reads.

## Frames

`R.render(frame)` receives `{ dt, simDt, time, fx, focus, blur, cut, g, figs, subject, still }`. `subject` says who a composed shot is about (see `js/core/subject.js`) or is null during free play. `still` is true while a capture holds the world still to let temporal effects settle; set `R.settleFrames` to the number of frames that takes.
