# training: act 2

Chapters `pod`, `neb`, `construct`, `dojo`, `jump`, `red-dress`, `sentinel`, `cypher` (film 1942–4028 s).

| Path | Contents |
| --- | --- |
| `<chapter>.js`, `lines/` | Beats and dialogue |
| `lib.js` | Staging, conversation coverage, choices, exploration, intercuts |
| `play.js`, `tuning.js` | Bespoke mechanics on `g.activity` and their tuning |
| `hud.js` | Their HUD, arranged in the edge docks of `core/layout.js` |
| `framing.js` | Recomposes scripted shots for portrait screens |
| `crowd.js` | Deterministic pedestrian flow, and the scenery walkers that thicken it on screen |
| `city.js`, `fields.js` | Generated scenery: the city around the jump towers, and the flight and layout of the fetus fields |
| `broadcast.js` | Channels and timing of the Construct television |
| `womb.js` | Solved poses for Neo's body inside the pod |
| `sets/` | Pure set data. `own.js` holds the act's private sets |
| `view/` | Set views. `kit.js` is the shared runtime, `pbr.js` the generated surfaces |
| `models.js` | Small props and stand-ins for `neb` and `sentinel` |

## Shared sets

`construct`, `dojo`, `neb-core`, `neb-quarters` and `neb-cockpit` keep every placeholder anchor, prop and variant at its original position. Each file in `sets/` describes its layout.

Every view returns `cache: true` and `resume(g)`. All content lives under `root`, and state is derived each frame, so intercutting is cheap and nothing leaks between visits.

Steer a view for the current beat with `g.call('set', {...})`. Values reset at the next beat or set change; `g.call('set', null)` resets them at once.

### `neb-core`
- 16 × 16 × 6 m. Core radius 1.6 at the origin, operator console on the −Z wall.
- `chair0`–`chair6`: Neo, Morpheus, Trinity, Cypher, Apoc, Switch, Mouse. Lie an actor there with pose `lie_chair` and `mode: 'fixed'`. Chairs are non-solid props.
- `besideN` and `headN` are standing spots beside each chair and its head end.
- `body` (floor near the console), `stash` and `stash2` (lockers in two corners), `breach` (ceiling at (−4, 6, 2)) with `breach_floor`, `plaque`, `core_front`, `ladder_up`, `gather`.
- Variants `night`, `alarm`, `wrecked` (torn ceiling at `breach`, fire and sparks), `dark`.
- `g.call('set', { power: 0..1, alarm: 0..1, screens: 0..1, code: true })`. `code` turns every monitor to falling code. `screens` prop state below 0 turns the monitors off.

### `construct`
- No fixed colliders. `chairs` adds two armchairs and a television; `guns` adds the non-solid `racks` prop with a clear aisle along Z (|x| < 1.6).
- `tv` prop state: 0 off, 1 city, 2 ruins, 3 static, 4 towers. `g.call('set', { tv, appear: 0..1 })` overrides the channel and scales the furniture in. `tvShot` holds one picture of the channel (city: 0 skyline, 1 crowd, 2 night traffic turning to code; towers: 0 towers, 1 fields).

### `dojo`
- Hall x −11..8.6, z −7..7, ceiling 7.4 m. The shrine alcove and two weapon bays stand on a plinth from x = 7.2 at the +X end. Posts at z = ±5, plus two flanking the shrine at x = 7. Extra anchors `shrine`, `entry`, `wall_n`, `wall_s`.

### `neb-quarters`
- `door` prop state 0 open (default), 1 closed. Non-solid. Variant `night`. `g.call('set', { power })`.

### `neb-cockpit`
- Seat pilots at `pilot`/`copilot` with `sit` or `sit_drive` and `mode: 'fixed'`. The camera passes through the windshield at z = 2; `outside` lies in the tunnel beyond.
- Variants `dark`, `alarm`. `g.call('set', { power, contact: 0..1, emp: 0..1, outside: false, track: [x, y, z] })`. `contact` moves a blip on the hologram, `emp` lights the EMP warning, `outside: false` hides the tunnel and `track` lights something passing outside.

## Inside the act

Chapters drive views through `ch(g, {...})` in `lib.js`, a beat-scoped object the views read every frame.

`cover()` and `talk()` frame conversations by the height shown in frame, on long lenses, around walls, set dressing (`sets/occluders.js`, generated) and bystanders. `single(g, actor, at, h, o)` places one by hand. `intercut()` cuts to the crew watching on the main deck and back.

Mechanics in `play.js`: `struggle`, `steady`, `timing`, `lookAround`, `balance`, `glide`, plus `act()` for one-offs. All work with keyboard, gamepad and touch, time out safely and have an autopilot. `steady` and `timing` widen after misses. Steering answers the stick, a dragging finger or the mouse. Numbers and switches are in `tuning.js`.

`struggle(g, { during: 'line.id' })` paces the ring so that line is heard out. `aside(g, id)` speaks over play without cutting anyone off, and `await heard(g)` waits for the current line to end.

### HUD
`plan(c, w, h, state, g)` places the title, the gauges and any display underneath (`screen.block`) together, outside the clear middle and clear of the shell's HUD and touch controls. Blocks tighten before moving to another dock, and merge into one panel when a single edge is free. Text is at least 12 px.

### Portrait framing
`framing.js` reads `g.aspect` and moves only the camera. Shots holding one to three people are reframed automatically: the camera swings round a pair, backs away and opens the lens. Two-shots from `cover()` become a deeper over-the-shoulder composition. To direct it, pass `{ tall: [a, b] }`, `{ tall: { keep, swing, pull, widen } }`, `{ tall: { pos, look, fov } }` or `{ tall: false }` to `shot()`, or call `hold(g, …)` after `g.cam.drive`.

## Rendering

- `view/scans.js` loads scanned CC0 surfaces packed by `scans.py` into `assets/training/tex/`. Builders name them with `SC(id, tag, ...)`; views call `await S.scans([...])` and `S.scan(id, o)`. Phones and lower tiers hold smaller maps.
- Scanned CC0 props share one atlas per set (`assets/training/props_<set>_*.webp`, material `sp_<set>`). `scanprops.py` fetches and packs them and `propkit.py` places them in a build. `joinery.py` builds grain-aligned timber and draws several tints of one surface in a single call. `S.art(set)` loads pictures assembled by `art.py` from public-domain museum scans.
- `view/rig.js` hands this act's shot lighting to the renderer's rig. `S.shotLight(desc)` sets a set's default, `ch(g, { light })` a beat's, and `light` and `subject` on any camera call one shot's. Other acts using the shared sets are left alone.
- `view/screens.js` animates the ship's monitors. `view/bokeh.js` opens small bright sources into discs when a long lens defocuses them.
- `view/pbr.js` bakes tileable PBR sets (chitin, hose, iron, plating, membrane, flesh, soil, gunk, asphalt, bark, leaf, paper, ripple). `surface(kind, { color, rough, metal, tile, pom, cut, finish, hook })` returns a standard material for UVs in metres. Kinds with relief pack height into the normal map's blue channel and set `userData.pom` for `relief/`. `extend()` adds shader code after the stock chunks and leaves those in place.
- `finish.sss` or `scatter()` adds subsurface scattering. The shared finish does it where the renderer offers it; otherwise a pass of our own does.
- Every set scales weathering, imperfections and edge wear with `env.finish`.
- `sets/ship.js` holds the ship's light. `deck()` is the dark teal of `neb-core`, `tr-infirmary` and `neb-mess`, where warm lamps are small accents; `ship()` is the milder base of the bunk and the cockpit. `alarm`, `wrecked` and `dark` on `neb-core` keep the stock look.
- `sets/dress.js` limits the shared dressing (`env.dress`) so it adds mostly wear over the clutter these sets already carry.
- `S.beam(pos, target, o)` in `view/kit.js` places an `R.addVolume` shaft. List the most important first: lower tiers and phones keep only the first few.
- `view/decals.js` draws the decal atlases. Builders place decals, seamed plating, trim and clutter with `dress.py`. Groups named `fine<tier>` and `clutter<tier>` appear from that tier up and are merged into the static meshes; `k.below(tier)` holds stand-ins drawn only beneath it.
- `spots.mjs` records anchors and props so builders keep clutter off them. Rerun it and rebuild after moving one.

## Tests and tools

```
node --test tests/the-matrix/training/*.test.mjs
node tests/the-matrix/training/live.browser.mjs [--only desk|phone|touch] [--size 390x844] [--shots dir]
node tests/the-matrix/training/webkit.browser.mjs         # needs Playwright WebKit
node tests/the-matrix/training/cache.browser.mjs
node tests/the-matrix/training/shots.mjs list.json outdir [--size 390x844] [--touch]
node tests/the-matrix/training/audit.mjs [chapter]        # obstructed or cramped shots
node tests/the-matrix/training/spar.mjs novice 1 [touch]  # dojo lesson pacing
sh tests/the-matrix/training/build.sh [core dojo ...]
node tests/the-matrix/training/tv.mjs                     # recapture the television pictures
node tests/the-matrix/training/occluders.mjs              # after rebuilding interiors
node tests/the-matrix/training/spots.mjs                  # after moving anchors or props
python3 tests/the-matrix/training/scans.py [--sync]      # fetch and pack the scanned surfaces in use
python3 tests/the-matrix/training/scanprops.py [set]      # fetch and pack scanned props
python3 tests/the-matrix/training/art.py [set]            # assemble hung pictures from museum scans
python3 tests/the-matrix/training/screens.py              # repaint the monitors and the plaque
node tests/the-matrix/training/sightlines.mjs             # record guest cameras that build_core.py keeps clear
python3 tests/the-matrix/training/decals.py               # repaint the decal atlases (numpy, scipy, Pillow)
```
