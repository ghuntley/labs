# gfx: rendering, surfaces, looks and set dressing

Every builder method, material, decal, look and uniform of the baseline still works. This file covers what was added.
`tests/spaceballs/gfx/gallery.js` builds a showroom with most of it; render them with `node tests/spaceballs/gfx/shoot.mjs`.
`node --test tests/spaceballs/gfx/*.test.mjs` checks compatibility, lighting logic and that everything builds; `node tests/spaceballs/gfx/cost.mjs` measures each quality tier. `WEBKIT=1` runs the captures in Playwright's WebKit.

| File | Holds |
| --- | --- |
| `renderer.js` | `Renderer`, `QUALITY`, lights, shadows, environment |
| `post.js`, `mirror.js` | post chain, planar floor reflections |
| `looks.js`, `sky.js` | `LOOKS`, `resolveLook`, skies and starfields |
| `materials.js`, `library.js` | `material(name)`, `MATERIALS`, `U`, `look`, `patch`, the surface table |
| `build.js`, `dress.js`, `shapes.js` | `Builder` and its dressing tools |
| `decals.js`, `marks.js`, `cards.js`, `fonts.js` | decals, markings and labels, light cards, signage faces |
| `taa.js`, `taashaders.js`, `velocity.js`, `redraw.js` | temporal antialiasing, upscaling, motion vectors and motion blur |
| `shotlight.js`, `light.js`, `seams.js` | light on the people in a shot, and how it reaches every material |
| `meter.js`, `trims.js`, `fit.js`, `probe.js` | metered exposure, per-place corrections, grade trims |
| `tuning.js` | `GT` numbers and `GON` switches for all of the above |
| `gi.js`, `bakes.js` | baked light volumes, written by `tests/spaceballs/gfx/bake/` |
| `ground.js`, `kit.js`, `relief.js`, `contact.js` | terrain and water, Blender models, edge measuring, contact shadows |

## Surfaces

Pass any of these wherever a material name goes: `B.box('hull', …)`, `K.box`, `g.prop(id, { mat })`, `B.terrain({ a })`, and Blender models built with `tests/spaceballs/art/kit.py`.

Surfaces marked * are neutral: the tint you pass is the colour you see, and leaving the tint out gives a sensible default. The others carry their own colour and the tint multiplies it.

- **Ships and machinery:** `hull`* (plating, 8 m repeat), `greeble`* (dense machinery), `panel`* (interior cladding), `deckplate`*, `grate`*, `tread`*, `vent`*, `rivet`*, `ribs`* (corrugated siding), `windows`* (lit hull windows), `facade`* (city towers, 48 m repeat), `console` (blinking controls), `brushed`*, `paint`*.
- **Rooms:** `carpet`*, `shag`*, `vinyl`*, `tufted`* (channel upholstery), `paneling` (70s wood), `veneer`, `fabric`*, `velvet`*, `plaid`, `checker`, `formica`*, `ceiling`*, `ivory` (white marble), `wainscot`*, `rug`, `subway`*.
- **Outdoors:** `dune`, `asphalt`, `cinder`, `sandstone`, `carved` (temple glyphs), `regolith`*, `beachsand`.
- **Finishes** (no texture): `gold`, `brass`, `copper`, `gunmetal`, `rubber`, `plastic`, `matte`, `enamel`, `lacquer`, `satin`, `ceramic`, `wax`.
- **Special:** `light` (soft backlit panel, gentler than `glow`), `neon`, `blink`, `screen` (scrolling readouts), `glassClear` (see-through), `holo`, `drape` (two-sided cloth), `scrub`.

Common misspellings work too (`panelling`, `greebles`, `checkerboard`, `paintedMetal`, `brushedSteel`…; see `ALIAS` in `library.js`).
Scale a texture per piece with `{ tile: metres }`. On a kilometre hull use `tile: 60` or more; relief reach grows with the tile. On `medium` and above, relief also breaks the outline of `hull`, `greeble`, `paneling`, `dune`, `sand`, `rock`, `brick` and other deep surfaces.
`sand` now wears wind-rippled dunes; `metal`, `wood`, `deck`, `marble`, `concrete`, `plaster` and `leather` were regraded for this film.

## Builder

Wall fittings take `(x, y, z, yaw, …)`: the centre of the fitting on the wall and the direction it faces, as `wallDecal` does. Floor pieces sit on `y`. Everything below follows `B.at()` frames. Points are `[x, y, z]`.

### Shapes
- `B.frame(x, y, z, { yaw, rx, rz, s }, fn)`: like `at`, with tilt.
- `B.beam(m, a, b, r, tint, { w, d })`: rod or bar between two points.
- `B.tube(m, pts, r, tint, { bend, hard, n })`: smooth through points, or hard with rounded elbows.
- `B.torus(m, x, y, z, r, t, tint, { upright, arc })`, `B.lathe(m, x, y, z, [[r, y], …], tint)`.
- `B.extrude(m, x, y, z, [[x, y], …], depth, tint, { holes, bevel })`, `B.wedge(m, x, y, z, w, h, d, tint, { low })`, `B.stairs(m, x, y, z, w, h, d, n, tint)`.
- `B.cushion(m, x, y, z, w, h, d, tint, { r, mid })`: round-edged box. `B.arch(m, x, y, z, r, t, depth, tint)`.
- `B.surface(m, nu, nv, (u, v) => [x, y, z], tint, { flip })`, `B.sweep(m, path, profile, tint)`.

### Trim and seams
- `B.trim(m, path, { profile, h, d, tint, flip })`. Profiles: `flat bevel round step base crown rail channel tech`.
- `B.moulding(m, w, d, y, { x, z, profile, h, depth, tint, skip })` around the inside of a room. `B.room(…, { trim: true | { m, tint } })` adds skirting and cornice.
- `B.border(m, x, y, z, yaw, w, h, t, depth, tint)`.
- `B.panels(m, x, y, z, yaw, w, h, { cols, rows, gap, depth, tint, inset, jitter })`: separate raised panels; `y` is the bottom edge.
- `B.seam(a, b, { n, w })`, `B.seams(x, y, z, yaw, w, h, cols, rows)`, `B.bolts(a, b, count, { n, r })`.
- `B.ribs(m, w, h, d, { every, t, depth, knee, tint, along })`, `B.railing(a, b, { h, every, tint })`.

### Pipes, cables, fittings
- `B.pipe(pts, r, { m, tint, every, flange, valve, wall: [dx, dy, dz], band })`, `B.pipes(pts, n, { step, r, tints })`.
- `B.cable(a, b, { sag, r, tint, ribs })` or `B.cable(pts, null, o)`, `B.cables(a, b, n, { spread, sag })`, `B.floorCable([x, z], [x, z])`.
- `B.duct(pts, w, h)`.
- `B.vent(x, y, z, yaw, w, h, { tint, glow })`, `B.hatch(x, y, z, yaw, w, h, { label })`, `B.junction(x, y, z, yaw, { up, down })`.
- `B.greebles(x, y, z, yaw, w, h, { depth, density, tint, lights, min, max, scale, rx })`. `rx: -Math.PI / 2` lays them on a floor; raise `scale` for big hulls.
- `B.console(x, y, z, yaw, { w, kind: 'desk' | 'stand' | 'wall' | 'bank', tint, screen, screens, light })`. The operator stands on the side `yaw` faces.

### Clutter
- `B.crate(x, y, z, s, { yaw, tint, kind: 'cargo' | 'wood' | 'case', w, h, d })`, `B.crates(x, y, z, n, { s, stack, kind })`.
- `B.barrel(x, y, z, { r, h, tint, lying })`, `B.canister(x, y, z)`, `B.shelf(x, y, z, yaw, { w, h, rows })`.
- `B.tabletop(x, y, z, w, d, { kind: 'office' | 'galley' | 'tech' | 'royal' | 'bar', n, yaw })`.
- `B.rock(x, y, z, r, { kind: 'boulder' | 'slab' | 'spire' | 'shard' | 'asteroid', m, tint })`, `B.rocks(n, area, { min, max, avoid })`.
- `B.bush(x, y, z, s, { kind: 'bush' | 'dry' | 'tuft' })`, `B.scrub(n, area, { min, max, avoid })`.
- `B.clutter(theme, [x0, z0, x1, z1], n, { clear, avoid })`: `hangar cargo workshop camp desert rubble`.
- `B.grime(area, n, { kinds, min, max, a })`.
- `B.curtain(x, y, z, yaw, w, h, { tint, folds, gather })` hangs from `y`. `B.rug(x, z, w, d, { m, tint, edge })`.

Scattered clutter thins out on lower tiers. None of it collides; add `walls` to the set data where it should.

### Decals, labels, signs
`B.decal` and `B.wallDecal` accept these as well, with `o.tint`, `o.rot` and `o.glow`:
`blast bolt soot skid smear leak ruststain tread footprints coffee jam sanddrift stripes stripesRed line dashes arrow chevrons pad box cross emblem nostep caution keepclear thiswayup fragile rescue exhaust number danger voltage radiation hot label notice warranty airlock barcode serial tape hatch grille`.

- `B.mark(k, x, y, z, yaw, size, { h, a, tint, rot, glow, flat, n })` places one on any surface.
- `B.stencil(text, x, y, z, yaw, w, { style, h, tint, font, flat, n, rot, glow })`. Styles: `stencil paint hull label warning danger plate brass tape readout lit`. All labels of a set share one draw call, so prefer this to `B.sign` for small lettering.
- `B.label(text, x, y, z, yaw, w, o)` is `stencil` in the `label` style.
- `B.hazard(a, b, w, { n, kind })`: a strip of hazard paint.
- `B.sign(lines, x, y, z, w, h, { font, style, depth, rx, … })`. `font` may be `tech stencil condensed terminal royal script retro`. `style`: `neon lightbox plaque marquee screen`.
- In your own canvas drawing: `B.canvas(w, h, draw, { fonts: ['tech'] })` and `ctx.font = font('tech', 40)` (exported from `build.js`).

### Light
- `B.fixture(kind, x, y, z, { color, yaw, i, range, k, light: false, flicker, floor, w, d, r, drop, h })` builds a visible lamp with glow and a real light, and returns that light.
  Ceiling (hangs from `y`): `panel strip dome pendant cage chandelier`. Wall (faces `yaw`): `sconce bulkhead tube beacon`. Floor: `floor post bollard brazier`. Table: `desk`. `floor: 0` adds a pool of light on the floor beneath.
- `B.lightStrip(a, b, { n, w, color, k, wash })`.
- `B.card(kind, x, y, z, yaw, w, h, color, k, { flat, n, rot, flicker })`: free fake light. Kinds `pool rect wash halo cone`; `flicker`: `true | 'pulse' | 'faulty'`. `B.halo(x, y, z, r, color, k)`, `B.pool(x, z, r, color, k)`.
- `B.light(x, y, z, color, i, range, flicker, { pulse, phase, pri, haze, k })`. Change `l.k` or `l.i` at run time.
- `B.mirror(m, x, y, z, w, d, tint, { k, blur })` or `B.room(…, { mirror: true })`: a floor that reflects the room on `high` and `ultra`. One height per set.

## Good interiors

Where no bake is active, the key light of an interior is a shadow-casting sun that shines through the shell. To make that read as room light:

1. Build walls, floor and ceiling with `B.room` or `{ shell: true }`. The largest `B.room` (or `def.room`) gives the renderer the room's box, which darkens corners, lets light fall off toward the ceiling and gathers the key into soft pools.
2. Static pieces wholly in the top third of the room stop casting shadows, so beams and ducts leave no bars on the floor. Pass `{ shadow: true }` to keep one, or `B.lighting({ overhead: true })` for all.
3. Use four to eight real lights near where people stand and let `B.card`, `B.lightStrip` and fixtures with `light: false` carry the rest. Only the nearest few are live (2 on phones, 6 on `high`); `pri: 1` keeps one.
4. Keep fixture strengths modest: 3–6 in a cabin, 10–20 in a hall.
5. Tune per set with `B.lighting({ key, amb, exp, counter, corners, fall, pools, gap, tame, haze, vol, shadowR, ground, box })`. `key`, `amb` and `exp` multiply the look; `tame: 0` lets the key glint off floors at full strength; `box: false` turns room shading off.
6. For windows onto space give the set `env: { sky: 'space', noSky: false, fogSky: 0 }`.

## Looks

All ids in `core/vocab.js`, plus `hangar engine infrared sunset overcast nebula dark`. Override with `{ base: 'bridge', exp: 1.1 }`.

Fields added: `counter`, `counterC` (shadowless fill light), `fillC`, `rimC`, `iblSat`, `iblRot`, `expK`, `grain`, `halation`, `aberr`, `heat` (shimmer), `lampK`, `lampTint`, `pulse` (throbbing key), `corners`, `ceilFall`, `pools`, `skySat`, `polar: [zenith, horizon, k]` (a polarizing filter that deepens a clear sky without changing the light), `horGlow`, `horGlowFall`, `neb` (nebula strength), `band` (galactic band colour), `sunAt: [az, el]`, `sunDisc`, `starfield` (stars on a `grad` sky).
`bodies: [[az, el, radius, color, kind]]` kinds: 0 moon, 1 planet, 2 sun, 3 eclipse, 4 gas giant, 5 ringed giant.

## Shot lighting

In staged shots the renderer keys the subject (`R.shot.subject`, and `R.shot.with` or the people beside them) from the side or three-quarter. Side, height and colour lean toward the strongest nearby source in the set. The scene's own light is turned down on those people only, and a controlled fill and one restrained rim complete the rig. On `medium` and up the key casts a real shadow across the face. Flashes, blades and other effect lights are never turned down. `SEAMS.shot.on` is set, so the old lens-side key is off.

```js
g.cam.frame(starr, 'close', { light: 'side' });
g.cam.shot('cab', { light: { preset: 'soft', key: 1.1 } });
g.cam.shot({ pos, at, subject: helmet, light: { preset: 'low', side: 'left', from: [3, 2, -1] } });
g.cam.drive(fn, 0, { subject: 'vespa', light: false });
// core/direction.js: 'count.3': { kind: 'close', light: { preset: 'hard', ev: -0.3 } }
// a set's own shot: shots: { cab: { pos, at, fov, light: 'soft' } }
g.cam.light = { ...g.cam.light, ev: -1 };      // change the current shot's light
g.shotLight = 'fire';                          // every shot until the set changes (simulation side)
R.shotLight({ preset: 'soft' });               // the same from view code; null clears
// defaults for a place: look or env field `shotLight`, or B.lighting({ shotLight })
env: { shotLight: { from: [4, 2.5, 0], fill: 0.2 } }
```

Layers apply in this order, each overriding the fields it names: built-in defaults for the look and set, `shotLight` on the look or `env`, `B.lighting({ shotLight })`, `g.shotLight`, `R.shotLight()`, `g.cam.light`.

A description is `false` (off), `true` (on), a number (`gain`), a preset name or an object.

Presets: `auto` `three` `side` `back` `front` `top` `under` `soft` `hard` `low` (low-key, dramatic) `silhouette` `natural` `fire` `moon` `off`.

| field | meaning |
| --- | --- |
| `preset` | Starting point. |
| `strength` | 0..1 blend from the scene's light to the rig. |
| `gain`, `ev` | Multiplier and stops on all of the rig's light. |
| `key` | Key level. 1 is a normally exposed face for this place. |
| `fill` | Light on the shadow side as a share of the key (0.25 is 4:1). |
| `rim` | Rim level. 1 is the restrained default, 0 none. |
| `color`, `fillColor`, `rimColor` | Colours. Default: from the motivating source and the room. |
| `tint` | 0..1 how much of the source's colour the key takes. |
| `angle`, `elevation` | Degrees. 0 is from the lens, 90 from the side, 180 from behind. |
| `range` | `[min, max]` degrees within which the motivating source may move `angle`. |
| `side` | `'left'`/`-1` or `'right'`/`1` on screen, `'short'` (far side of the face) or `'broad'`. |
| `from` | World point, mark or light `name` that motivates the key. |
| `pos` | Exact world position of the key. |
| `motivate` | 0..1 how far the set's sources steer the key. |
| `dist`, `soft`, `shadow` | Metres from the face, softness (1 normal), `false` or 0..1. |
| `reach` | Metres over which the key eases off down the body. |
| `rimAngle`, `rimElevation`, `rimSide` | Rim placement; `rimSide` -1 opposite the key, 1 the same side. |
| `keep` | Share of the scene's own light left on the subject. |
| `subject`, `with`, `second` | Who to light, a second person, and that person's share of the key. |
| `group` | `true` lights everyone near the subject in a wider shot. |
| `wide` | `true` keeps the rig at any distance, or `[full, none]` frame height in metres. |
| `lock` | `'world'` holds the direction through the shot, `'camera'` follows the lens. |
| `play` | Strength behind the gameplay camera, where the rig lights the player with a broad, gentle key over the scene's own light. `playLight: { ... }` beside it adjusts that key. |
| `flicker` | `true` or 0..1 for firelight. Near a fire outdoors the rig turns to `fire` by itself; `fire: { ... }` on a look adjusts that. |
| `fade` | Seconds to ease a change within a shot. Cuts are instant. |
| `grade` | A grade trim for this shot (below). `{ grade }` alone leaves the light automatic. |

Without a description the rig runs in close and medium shots and fades out in wide ones. A shot that names its own `light` is lit at any distance. Outdoors in daylight the sun stays the key and the rig only adds a little bounce fill.

`R.shotInfo` reports `{ on, strength, subject, second, side, angle, elevation, key, fill, rim, keep, pos, dir, color, source, shadow, preset }`. `SEAMS.shot` carries `subject`, `keyDir`, `key`, `fill`, `rim`.

## Grade trims

`{ ev, contrast, sat, warm, tint, black, vignette, bloom }`, or a bare number for `ev`. `ev` in stops; `contrast`, `sat`, `vignette`, `bloom` multiply; `warm` runs -1..1; `tint` is a colour or `[r, g, b]`; `black` deepens (+) or lifts (-) the darkest values, up to about 0.1. Sources: `light.grade` on a shot, `g.gradeTrim`, `R.gradeTrim(t)`, and `gradeTrim` on a look, `env` or `B.lighting()`.

## Exposure

Exposure is metered per shot within a range set for each place, weighted toward the subject's face. It holds still through flashes and eases gently across cuts. `meter: false` or `meter: { key, adapt, range: [lo, hi] }` on a look, `env` or `B.lighting()` adjusts it. gfx keeps per-set trims in `js/gfx/trims.js` that correct the bright `exp` and `power` values the first release's sets carry. If you rebuild a set and author its light afresh, set `fresh: true` in its look or `B.lighting()`: those legacy corrections step aside and every field you wrote into that look stands as written. Fields you leave out keep the general balance of the look (less ambient, deeper blacks). Corrections measured on a rebuilt set are kept apart and apply only to it.

Looks also take `toe` (black point), `shoulder` (highlight roll-off), `pivot` (the grey contrast turns about), `vibrance` and `shadeDesat`. A look, `env` or `B.lighting()` may set `level` (brightness of a lit face), `fill`, `grad`, `contrast`, `direct` and `fillTint` (balance of a shared set's fill lights), `surf` and `surfSat` (tint and saturation of set surfaces), `lampSat`, and `gi`, `giTint`, `giFace`, `giDirect`, `giShadow` for baked light (below).

## Baked light

`node tests/spaceballs/gfx/bake/bake.mjs [set[:variant] ... | all]` builds each set in a headless browser, captures geometry, albedo, emission, lights and sky, path traces it with Embree, measures its level against the live picture and writes `assets/gfx/bake/` and `js/gfx/bakes.js`. Per-set options live in `tests/spaceballs/gfx/bake/sets.json`. It needs g++, curl and Python with numpy (`BAKE_PY`); `--draft` is quick, `--reuse` retraces the last capture. Baked light is stored in world space, so it needs no lightmap UVs and survives LOD changes and small edits. The eight strongest lamps keep a shadow mask each and are shaded per pixel; the rest arrive as directional irradiance, part of it as a real light with highlights. When a set has changed a lot since its bake, or has none, the renderer falls back to live light. Baked light runs on `low` and up.

Nothing is required of set authors beyond declaring lights. Optional controls:

```js
B.light(x, y, z, color, i, range, flicker, {
  name: 'desk',          // so shot light can say from: 'desk'
  to: [x, y, z],         // a strip from here to there
  dir: [0, -1, 0], cone: 70,   // a spot; cone is the full angle in degrees
  size: 0.3,             // source radius in metres, for softer baked shadows
  rect: [[hx, 0, 0], [0, 0, hz]], // an area light by its two half axes, emitting along dir
  bake: 'only',          // 'only': exists in the bake alone. false: stays live and unbaked
  shadow: true,          // prefer this lamp for a live shadow
});
B.lighting({ bake: false | { box: [x0, y0, z0, x1, y1, z1], gain, bounce, emit, sky, sun, k } });
mesh.userData.bake = false;      // leave out of the bake (moving or temporary things); 'dynamic' is the same
mesh.userData.bake = 'static';   // include even while hidden, for parts struck only for the lens
mesh.userData.bake = 'occluder'; // blocks light but takes none
material.userData.bake = { albedo: [r, g, b], emit: [r, g, b], opacity }; // override what is captured
```

- Every `B.light` and every fixture is baked. There is no limit on how many a set declares; `bake: 'only'` lights cost nothing at runtime. Declare one per visible source, placed just clear of its housing.
- Emissive surfaces (`glow`, `light`, `neon`, emissive glTF materials, lit layers of `fleet/surf.js`) emit into the bake. Opaque `MeshBasicMaterial` screens count as emitters.
- Lights that flicker or pulse, and lights switched on later, stay live. Dimming or recolouring baked lights at runtime scales and tints the baked light with them. `R.dim` still works.
- Transparent and additive things are ignored. Walls and ceilings block light in the bake even where they cast no live shadow.
- Indoors the bake replaces the sun-through-the-ceiling key, hemisphere and environment fill. The sun's shadow map then holds only people and props, whose soft shadows fall across the baked light. Outdoors it adds bounce and sky occlusion and leaves the sun live.
- Light on people is eased toward the level faces are exposed for, so they stay readable in dark corners.
- Live controls on a look, `env` or `B.lighting()`: `gi` (gain), `giTint` ([r, g, b]), `giFace` (gain on people only), `giDirect` (0..1 share given as direct light), `giShadow` (strength of body shadows).

**Sets with their own bake (`js/stage/`).** Nothing more is baked for them. The renderer reads the irradiance volume behind `B.baked` and lights people and props with it, following `stBake` as the set dims or tints itself. The set's surfaces are left alone. Its own lamps (`B.baked.lamps`) still motivate shot light, set the overall level, and keep a share (`giLive`, 0.4) live on people for modelling and flicker. There is no need to declare `bake: 'only'` sources.

**Shared sets (`sets/stage.js`).** The baker reads `B.bake`. Steady fill lamps become shadowed point, spot and strip lights with the same falloff. Under a bake their diffuse share and the gradient give way, their highlights remain masked by baked visibility, and `fillTint` carries over. Lamps marked `live` stay hand-driven. `S.dim()` and `uFill` keep working: the baked light follows the level and tint of the lamps it came from. Where a fill lamp also has `real`, the two count as one source.

**Reading it.** `SEAMS.gi.k.value` is 0..1. `SEAMS.gi.sample(pos, out, normal?)` writes the irradiance arriving at `pos` (average over all directions, or on a surface facing `normal`) into a `THREE.Color` and returns it, or null without a bake. `SEAMS.gi.dir(pos, out)` writes the dominant direction. `R.gi` scales it live: `R.gi.gain`, `R.gi.tint`. `R.gi.why` says why a set has none.

## Shaders

Every `MeshStandardMaterial` or `MeshPhysicalMaterial` passed through `adopt(mat, family)` receives baked light, shot light and extra lamps. Plain standard materials found in the scene are adopted automatically. Families: `body` and `prop` take shot light; `gfx`, `surf`, `ground` and `other` are set surfaces. `material.userData.sbLight = false` opts out.

Inside fragment code of an adopted material these are always defined, with harmless values when the feature is off:

```glsl
float sbGi;          // 0..1 share of baked light at this pixel. Scale hand-made fill and bounce by (1. - sbGi).
float sbShot;        // 0..1 how far the shot rig owns this pixel. Scale your own fill and rim by (1. - sbShot).
vec3  sbIrradiance;  // baked irradiance arriving here (same units as three's `irradiance`)
vec3  sbKeyDir;      // view-space direction toward the shot key
vec3  sbKeyColor;    // its colour, in the units of directLight.color
float sbDither();                        // per-pixel noise that changes every frame under TAA
bool  sbCover(float alpha, float cut);   // dithered coverage under TAA, a plain cut otherwise
```

`sbGi`, `sbShot` and the rest are valid after `#include <lights_fragment_end>`. Keep `#include <lights_fragment_begin>`, `<lights_fragment_end>` and `<lights_physical_pars_fragment>` in place (expanding `lights_fragment_begin` yourself is fine). Light added through your own `RE_Direct` override is used for the shot key too, so skin scattering applies. If you handle the fade yourself, set `material.userData.sbOwnFill = true`; otherwise gfx scales the known legacy terms (`uFill`, `uRim`, `uBounce`, `sBounce`, the stage fill lights) for you.

## Temporal antialiasing

On `high` and `ultra` (and `medium` on desktop). `SEAMS.taa.on`, `.frame`, `.jitter`. `R.settle(n)` converges a still and `R.grab(canvas)` copies it out. When frames run slow the scene is drawn smaller and rebuilt at full size. `?gfx=notaa` turns it off; `?gfx=noshot`, `nogi`, `nometer`, `noblur`, `notrim` likewise; `?gfx=upscale=0.7` forces upscaling.

- `alphaTest` and `alphaHash` materials get dithered coverage automatically. `material.userData.dither = false` opts out, or give a width.
- Transparent effects are detected and shed history. `userData.reactive = 0..1` (or a boolean) on an object or material overrides that.
- `object.userData.velocity = false` opts out of motion vectors. Vertex-animated geometry can supply `object.userData.velocity = { pars, uniforms, prev }`, where `prev` is GLSL that sets `transformed` to last frame's object-space position.

## For other view code

- `U.uTime, uSunV, uSunC, uBounce, uRimC, uGlow` and `settings.detail/maps/pom` are unchanged. New: `U.uWash` (light thrown over every shared surface), `settings.mirror` and `MIRROR`. A set with its own floor shader can take the planar reflection by reading `MIRROR` and setting `B.refl = { y, k, blur, hide: [] }`.
- `g.post` channels `vhs ir desat white warp sepia blur hurt flash` are all drawn by `post.js`.
- `R.flashLight(pos, color, i, range, life)` adds a brief light. Flashes age with the effects clock and end when the set changes (`R.clearFlashes()`).
- `R.fxLight(color, i, range)` returns a movable light `{ pos, color, i, range, off() }` that leaves `R.lights` alone.
- `R.dim` scales the set's own lighting (1 normal, 0.2 blackout).
- `R.shadowR` may be widened for large hulls. Whoever keeps `R.userShadow.base` finds it updated when the look changes.
- `B.terrain({ …, slope, shadow })`.
