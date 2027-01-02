# gfx: rendering, surfaces, looks and set dressing

Every builder method, material, decal, look and uniform of the baseline still works. This file covers what was added.
`tests/spaceballs/gfx/gallery.js` builds a showroom with most of it; render them with `node tests/spaceballs/gfx/shoot.mjs`.
`node --test tests/spaceballs/gfx/gfx.test.mjs` checks compatibility and that everything builds; `node tests/spaceballs/gfx/cost.mjs` measures each quality tier. `WEBKIT=1` runs the captures in Playwright's WebKit.

| File | Holds |
| --- | --- |
| `renderer.js` | `Renderer`, `QUALITY`, lights, shadows, environment |
| `post.js`, `mirror.js` | post chain, planar floor reflections |
| `looks.js`, `sky.js` | `LOOKS`, `resolveLook`, skies and starfields |
| `materials.js`, `library.js` | `material(name)`, `MATERIALS`, `U`, `look`, `patch`, the surface table |
| `build.js`, `dress.js`, `shapes.js` | `Builder` and its dressing tools |
| `decals.js`, `marks.js`, `cards.js`, `fonts.js` | decals, markings and labels, light cards, signage faces |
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

The key light of an interior is a shadow-casting sun that shines through the shell. To make that read as room light:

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

## For other view code

- `U.uTime, uSunV, uSunC, uBounce, uRimC, uGlow` and `settings.detail/maps/pom` are unchanged. New: `U.uWash` (light thrown over every shared surface), `settings.mirror` and `MIRROR`. A set with its own floor shader can take the planar reflection by reading `MIRROR` and setting `B.refl = { y, k, blur, hide: [] }`.
- `g.post` channels `vhs ir desat white warp sepia blur hurt flash` are all drawn by `post.js`.
- `R.flashLight(pos, color, i, range, life)` adds a brief light. Flashes age with the effects clock and end when the set changes (`R.clearFlashes()`).
- `R.fxLight(color, i, range)` returns a movable light `{ pos, color, i, range, off() }` that leaves `R.lights` alone.
- `R.dim` scales the set's own lighting (1 normal, 0.2 blackout).
- `R.shadowR` may be widened for large hulls. Whoever keeps `R.userShadow.base` finds it updated when the look changes.
- `B.terrain({ …, slope, shadow })`.
