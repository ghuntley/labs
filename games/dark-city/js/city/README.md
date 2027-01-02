# city

Draws the city that `js/core/city.js` simulates: buildings that rebuild themselves, streets, traffic, vehicles, street furniture and the vistas. Everything public comes from `view.js`.

```js
import { createCityView, vehicle, streetProp, createVista } from './city/view.js';
```

In a set, the options of `createCityView` go in `k.city({ ..., view: { ... } })`, and the running view is `stage.cityView`.

## createCityView(R, city, o)

| Option | Meaning |
| --- | --- |
| `parent` | Group to add to. Default `R.world`. |
| `fx` | Effects system for dust, grit and sparks. Without one the city draws its own. |
| `streets` | `false` draws bare ground only. An object tunes the layout (below). |
| `traffic` | `false`, a density multiplier, or an object (below). |
| `skyline` | `true`, `false` or skyline options. By default on for 12 or more buildings with ground. |
| `ground` | `false` draws no ground (as does `ground: null` in the city). An object takes `{ extent, groundBounds, drawGround }`. |
| `surface` | `'cobble'` paves the open ground. |
| `daylight`, `wet` | 0..1. By default both follow the renderer's look. |
| `light` | Multiplier on the light the city sheds on itself. |
| `lights` | `false` declares no real lights. |
| `skew` | Multiplier on the slight lean of ordinary buildings. 0 makes them plumb. |
| `gain` | Multipliers for this view alone: `{ window, shop, sign, glow, street, streetReach, fill, flood }`, and linear colours `glowColor`, `strainColor`, `streetColor`. |
| `reach` | Multiplier on the distances at which detail drops, for views from afar. |
| `lamps` | Extra light baked into streets and walls: `[{ x, y, z, color, k, pool, glint, baked }]`; `baked` leaves the real light to the set. |

The view returned:

- `root`, `update(dt, camera)`, `dispose()`.
- `set({ skyline, daylight, wet, traffic, chaos, light, gain, props, streets })`. `null` for `daylight`, `wet` or `chaos` hands control back. `props` is a boolean or `{ visible, lights }`.
- `groundAt(x, z)` height of the drawn ground, kerbs included.
- `sprout(id)` unfolds a building's crown again. `blackout(id | null, k)` puts out windows.
- `stats()`, `plan` (the street layout), `traffic` (`cars`, `count`), `furniture` (`list`), `buildings`, `tune`.

Buildings added to or removed from `city.list` are picked up on the next update. Changing `style` outright plays a three-second change. `city.frozen` stops traffic and signals; `city.chaos` churns the skyline.

## Buildings

All 13 styles in `STYLES`. The front faces local +Z unless a neighbour stands against it. `seed` fixes every choice; `sign` puts any text on the front; `lit` is the share of lit windows; `solid: false` marks backdrop, drawn more cheaply.

- `twist` turns the top relative to the base, partly storey by storey. `lean` tilts the top toward local +Z; `leanDir` turns that direction.
- `morph` lets `style2` consume `style`. `morphMode` picks the path: 0 rising spiral, 1 falling spiral, 2 outward from the middle, 3 across.
- `glow` and `strain` light the edges and seams. `damage` opens breaches and knocks ornaments askew.
- `walk`, or `tunable` declared in the set, gives a flat, plumb roof at `y + h` with a 0.45 m parapet and a little clutter in the corners.
- `crown` forces one of `CROWNS`: `none flat clutter tank billboard deco spire lantern gothic pinnacles mansard gable turret roofsign cupola mast penthouse chimneys balustrade hip theatre falsefront works sawtooth clock pyramid`.
- `hero: true` favours full detail; `lod` 0, 1 or 2 pins it.
- `flood`, `floodC` (linear rgb) and `floodReach` (m) set the floodlighting of the upper storeys and may change at any time.
- `arch` (and `arch2` for `style2`) settles choices otherwise left to the seed: `planH` (height to plan for), `surf`, `pal`, `col`, `trim`, `frame`, `roofC`, `neon`, `font`, `grime`, `flood`, `floodC`, `skew`, `twistStep`, `win`, `base` (`'none'` leaves the street storey to the set), `ground` (its exact height), `tiers`, `crown`, `blade`, `escape`, `oriel`, `balcony`, `quoins`, `bands`, `ghost`, `variant` (spires), `clock` (brightness of dials). `exposed` lists which of the four sides are open.

### Gameplay forms

Small masses meant to be moved are drawn as machinery so that they look intended at any height. `form` chooses one, or `'building'` forbids it.

| Form | Chosen for | Looks like |
| --- | --- | --- |
| `lift` | walkable, up to about 10 × 13 m, industrial or starting under 8 m | a deck on telescoping stages |
| `span` | walkable industrial strip under 18 m long | a bridge deck on trestles |
| `wall` | long thin strip that is walkable, fixed or sunk | blind arcades, or sluice gates for industrial styles |

A `fixed` tower that starts under 8 m with `max` of 30 or more is treated as buried: it waits in an iron collar and unfolds its crown as it rises.

## Streets

`streets: { ... }`

- `roads: [{ from: [x, z], to: [x, z], width, surface, traffic, park }]`. Roads run along x or z. `surface` is `asphalt`, `cobble`, `tram` (cobbles with rails) or `rails` (asphalt with rails). `lane` sets how far from the centre line traffic drives.
- `blocks: [[x0, z0, x1, z1]]` raised pavements. `plazas` likewise for paving level with the road.
- `kerb` (0.1 m), `walk` (3.2 m), `cobbles` (share of cobbled roads), `extend`, `keepClear`, `signals`, `signalShare`.
- `props: false` or `{ density, only, skip, avoid: [[x0, z0, x1, z1]], extra: [{ kind, x, z, yaw, y, variant, k, glow, baked }], lamp, spacing, color, lampColor, lights }`.

Without `roads`, a `grid` city gets its own streets and hand-placed buildings get roads through the gaps between them. Kerbs, furniture and traffic have no collision.

## Traffic

`traffic: { density, count, speed, kinds, avoid, obstacles, parked, clear, seed, range, yield, signals, escort }`. `avoid` lists rectangles to keep clear; `obstacles` lists `[x, z, r]`; `parked` is `false` or a share, on roads at least 11.5 m wide; `clear` lists rectangles where nobody parks.

`escort: { x, z, yaw, v, len, wid, axis, dir, green, share }` is a car driven by the story, to be updated in place every frame. Traffic gathers on its road, draws away in front of it, follows behind, waits at junctions and holds the signals green (`green: false` leaves them be). `share` caps how many cars use its lane.

 Cars keep right, obey signals, stop for buildings that move into the road and, unless `yield: false`, for a camera at street level. `view.set({ traffic: false | density | { density, speed, obstacles, escort, visible } })`.

## vehicle(R, kind, o)

`sedan cab police bus truck train boat ferry`. Faces +Z, origin on the ground at the centre.

| Kind | Size (m) | Variants | Seats |
| --- | --- | --- | --- |
| `sedan` | 1.9 × 1.7 × 5 | `sedan` (1941), `sedan30` (1936), `sedan50` (1949) | 4 |
| `cab`, `police` | 1.9 × 1.7 × 5 | | 4 |
| `bus` | 2.5 × 3.1 × 10 | | 19, door on the right |
| `truck` | 2.3 × 2.8 × 6.5 | `van`, `flat`, `fire` | 2 |
| `train` | 3 × 3.75 × 16 | floor at 1.1 m | 12, facing inward |
| `boat` | 1.45 × 0.8 × 3.9 | waterline 0.12 m up | 3, rower first |
| `ferry` | 10 × 10 × 40 | waterline at 0, deck at 1.8 m | 4 |

Options: `variant` (name or index), `color`, `color2`, `seed`, `text` (route or livery), `labels`, `lights`, `cabin`, `beacon`, `door`, `beam` (real lights on or off), `shadow`, `clearGlass`, `swell`, `lod`, `contact`. A bright red `truck` is a fire engine. Cars parked with `k.car` are drawn in one piece until driven; `dynamic: true` builds them in parts from the start.

`userData`:

- `seats` is a list of hip positions `[x, y, z]` that also answers to `drive`, `pass`, `back`, `back2`. `seatMap` holds the same by name. `seat(name, 0.45)` gives the root for a seated figure. `seatYaw[i]` is the way each rider faces.
- `update(dt, { speed, lights, door, doorSide, steer, beacon, cabin, row, swell })`. Wheels roll, the body pitches and leans, brake lights come on, oars pull. `doorSide` is `'L'` or `'R'`. `set({...})` applies the same at once.
- `size`, `exits`, `parts`, `model`, `floor` (train and ferry), `smoke` (ferry funnel), `dispose()`.

## streetProp(R, kind, o)

`lamp hydrant mailbox phoneBooth newsstand bench trash subwayEntrance signal fence waterTower fireEscape billboard`, and also `ashcan bollard callbox hoarding crates barrel cart clock`. Origin on the ground at the centre, front toward +Z.

- `lamp`: `variant` 0 crook, 1 single globe, 2 twin arms.
- `subwayEntrance` is entered from -Z at `userData.entry`. The stair is drawn in the shader; `well: true` gives real steps for a hole in the floor.
- `fireEscape` hangs on the plane z = 0 with its lowest landing at y = 0. Three storeys, or one with `variant: 1`. `open` drops the ladder.
- `fence`, `hoarding`: `length` repeats the panel along x.
- `billboard`: `ad` 0–8, `title`, `sub`, or `image` (canvas, image or texture). `ad: false` leaves it bare.
- `signal`: `state` `'red' 'amber' 'green' 'off'`.
- `phoneBooth`: `open` swings the door.

Common options: `color`, `color2`, `seed`, `text`, `on`, `open`, `light` (boolean or overrides), `shadow`, `lod`, `dynamic`. Lit pieces bring a light, except lamps and billboards placed with `k.street`, which sets light themselves.

`userData`: `set({ on, open, state })`, `light` (suggested `{ pos, color, intensity, range }`), `size`, `seats` (bench), `parts`, `dispose()`.

Call `dispose()` on vehicles and props you made yourself. Those left behind by an earlier set are freed when the next set asks for one.

## createVista(R, kind, o)

Each returns `{ root, kind, state, set(o), update(dt, camera), dispose() }`. `o.init` gives starting values.

### skyline

Thousands of distant towers in two draw calls. Options `center`, `ground`, `inner` (180), `outer` (1300), `hole: [x0, z0, x1, z1]`, `arc: [from, to]`, `density`, `height`, `fog`, `seed`. For composed views: `peaks: [[x, z, radius, k]]`, `landmarks: false`, `extra` (towers of one's own), `shape(x, z, h, rand)` returning a height or 0, `glow`, `win`, `bounce`, `low`, `fogK`, `fogH`, `amb`. `set({ chaos, daylight, grow, visible })`.

### orbit

The walled city adrift in space over its machinery. **Radius 250 m** (`ORBIT_RADIUS`, or `o.radius`), ground at y = 0, centred on the origin.

- `breach` opens a hole in the wall at `[0, 20, 250]`, facing +Z.
- `ocean` spreads a sea from the wall out to 425 m, 6 m below the ground, and swallows the machinery.
- `shore` raises headlands and islands. Left unset in a vista made directly, it follows the last part of `ocean`. Placed with `k.vista` it waits to be set. `autoShore` overrides either.
- `tilt` rolls the disc 0.22 rad and reveals the star. `dawn` brings daylight. `chaos` churns the towers.
- Options: `radius`, `seed`, `sunBearing` (yaw toward the star, default -2.75), `tiltBearing`, `stars` (off when placed with `k.vista`).

`radius`, `disc` and `anchors: { breach, sea, outer, depth }` describe it. Measuring its bounds gives the nominal radius, so `fit` works.

### model

The Strangers' table model, **4 m across** (radius 2, or `o.radius`), standing on y = 0 with its lit face at 0.12 m. Options `color`, `gapAngle`, `gap`, `light`, `seed`. `set({ on, gap, chaos, grow, mark, markAt: [x, z], size, pulse })`: `gap` shows the missing avenue, `mark` rings a spot, `pulse` sends one wave outward. `vista.pulse()` does the same.

## Tuning and cost

Every number is in `tuning.js` (`TUNE`), with switches in `TUNE.on`. `R.settings.shake`, `flash` and `motion` scale tremor, flicker and sway; nothing flashes more than three times a second.

Buildings are instanced pieces, one draw call per kind of piece, at three levels of detail. `min` skips textures and uses the simplest forms. Output depends only on seeds and the frames stepped.

## Files

`arch.js`, `styles.js`, `forms.js`, `kit.js` generate buildings; `buildings.js`, `motion.js`, `batch.js`, `glsl.js` move and draw them. `streetplan.js`, `roads.js`, `kerbside.js` are pure logic drawn by `streets.js`, `traffic.js`, `furniture.js`. `models.js` loads the Blender models. `host.js` adapts to the renderer.

## Working on it

```
node --test tests/dark-city/city/city.test.mjs
node tests/dark-city/tools/serve.mjs 8400
# /tests/dark-city/city/dev.html?scene=grid|styles|transform|forms|models|vista&q=high&look=night&live=1
node tests/dark-city/city/shoot.mjs 'scene=transform' /tmp/a.png 1280x720 "S.go('rise'); S.run(3)"
```

To rebuild the assets: `python3 tests/dark-city/city/fetch.py`, then `build_tex.py`, `build_glyphs.py`, `build_rooms.py`, and `blender -b --python tests/dark-city/city/build_models.py`.
