# fx: effects and cosmetic physics

Everything here is cosmetic. Simulation code calls `g.fx` and `g.emit`; view code (`g.view`, set views) can also use the helpers on `V.fx`. All options are optional. Try any effect live with `node tests/the-matrix/fx/shoot.mjs --serve` and open http://localhost:8410/.

## Common options for `g.fx(name, o)`

| Option | Meaning |
| --- | --- |
| `pos`, `at`, `actor` | Where. With only `actor` (or `at` naming an actor) body effects anchor at the chest and ground effects (`land_dust`, `footstep`, `ground_crack`, `dust`, `shockwave`, `splash`, `ripple`, `jack_in`, `jack_out`, `agent_morph`, `smoke_puff`, `debris`, `explosion`) at the feet. |
| `dir` | Direction of travel or emission. |
| `normal` | Surface normal. Inferred from the collision world when missing. |
| `to` | End point for tracers, arcs and strands. Accepts a position, an actor or an anchor name. |
| `surface` | A `SURFACES` or `MATERIALS` id. Inferred from the collider when missing. |
| `scale` | Size multiplier, default 1. |
| `color` | `'#rrggbb'`, `0xrrggbb`, a basic name, or linear `[r,g,b]`. |
| `size` | `[x,y,z]` box in metres, or one number. |
| `count`, `dur`, `radius`, `kind` | Per effect, below. `dur` is in seconds, `radius` in metres. |

`glitch`, `flash`, `jack_in`, `jack_out`, `emp`, `lightning` and `sonic_boom` also work with no position.

## One-shot effects

### Guns and impacts
| Effect | Options and notes |
| --- | --- |
| `muzzle`, `muzzle_big` | `dir`, `weapon` (shapes the flash), `to`, `shell: true` to eject a casing too. With `actor`, snaps to the held weapon's `userData.muzzle` when close (`snap: false` disables). |
| `tracer` | `to` or `dir`, `speed` (m/s), `length`, `hostile`, `wake: false`. |
| `shell` | `dir` is the ejection direction, `weapon` picks the casing. |
| `brass_rain` | `count` (40), `dur` (1.5), `size`. |
| `impact` | `normal`, `dir`, `surface`, `prop` (id), `obj` (Object3D to chip), `chip: true/false`, `decal: false`. Leaves a hole. Flesh bleeds, water splashes. Repeated hits chip breakable masonry props. Dust thins out as sustained fire fills the air. On stone, concrete, brick and plaster see [Masonry](#masonry). |
| `bullet_hole` | `normal`, `surface`. Merged with an `impact` at the same point. |
| `sparks` | `dir` or `normal`, `count`, `speed`, `spread` 0..1, `dur`, `omni`. |
| `blood` | `dir` of the shot. `kind: 'pool'` spreads a pool on the floor over `dur`. `decal: false`. |
| `blood_mist` | Heavier spray. |
| `hit`, `hit_heavy` | `dir` of the blow. A `color` tints the flash. |

### Matter
| Effect | Options and notes |
| --- | --- |
| `dust` | `dir`/`normal`, `surface`, `size`, `count`, `dur`, `opacity`. |
| `land_dust`, `footstep` | Read the floor material. Splash when the ground is wet. `footstep` takes `wet`, `force`. |
| `debris` | `surface`, `size`, `dir`, `count` (chunks), `speed`, `chunks: false`, `decal: false` (no crater). |
| `crater` | Opens one crater in masonry. `normal`, `radius` (0.25 m), `depth`, `surface`, `color`, `fx: false` (no debris). Also `g.fx('debris', {kind: 'crater'})`. |
| `splinters` | `dir`, `size`, `count`. |
| `glass_shatter` | `size` or `w`/`h`, `normal`, `dir`, `point`, `force`, `pane: false` (no large shards), `obj` to shatter a real object. Panes over 60 m² burst into a glittering cloud. |
| `ground_crack` | `radius`, `surface`, `normal` (for walls), `decal: false`. |
| `smoke_puff` | `dir`, `count`, `dur`, `opacity`. |
| `steam_puff` | `dir`, `count`, `dur`. |
| `paper_burst`, `feathers` | `dir`, `count`, `size` (paper). |
| `splash` | `dir`, `y` (water level). |
| `ripple` | `kind: 'water' \| 'mirror' \| 'air'`, `normal`, `count`, `dur`. Ripples any `liquid` or `chrome` surface under it. |
| `goo` | `kind: 'goo' \| 'chrome' \| 'water'`, `dir`, `count`, `speed`, `spread`. `to` stretches a strand for `dur`. |

### Fire and pressure
| Effect | Options and notes |
| --- | --- |
| `explosion` | `kind: 'default' \| 'ground' \| 'air' \| 'elevator' \| 'crash'`. `radius` (3.2 m × `scale`). `dir` biases the blast. `smokeColor`, `heat` (brightness multiplier), `volume` (see below), `wave: false`, `push: false`, `debris: false`, `decal: false`, `screen: false`. |
| `explosion` `'elevator'` | Fire rolling out of a doorway along `dir`. `size: [w,h,_]`, `reach` (9 m), `dur` (2.6). `scale` above 1 is softened, so 1 to 2.5 suits a lobby. The fire stays inside the corridor it finds and brings its own moving lights. `fire` and `smoke` emitters started beside it at the same moment wait until the blaze dies down. |
| `explosion` `'crash'` | Helicopter fireball. `normal` or `dir` points out of the building. Defaults to `scale` 3.5; 4 to 6 suits a tower. In simulated seconds at the default `dur` of 2.4: a storm of glass around a white-cyan burst until 0.4, a white-yellow core until about 1.4, the core breaking into soot with glowing pockets until 3, black smoke after that. `dur` stretches the burn, `lag` sets the delay before ignition (0.4). `glass: false`. Hold the shot about 3 s to see it all, and keep any `g.flash` at 0.15 or less. |
| `fireball` | Slower bloom. `dir`, `radius` (2.4 m), `dur` (2.2), `heat`, `volume`. Skipped when an `elevator` or `crash` blast fires beside it in the same frame. |
| `shockwave` | `kind: 'ground' \| 'air' \| 'wall' \| 'cone'` (inferred from height, `normal`, `dir`), `radius` (4.5 m), `dur`, `strength`, `glow`, `dust: false`. |
| `sound_rings` | `dir`/`normal` (faces the camera otherwise), `count`, `gap`, `dur`, `radius`, `speed`, `strength`, `glow`. |
| `flash` | `dur`, `intensity`, `screen` (bool or amount). |

**Volumetric fire.** On desktop `high` and `ultra`, `'crash'` and `'elevator'` blasts are ray-marched volumes built from simulated 3D sequences. They shadow themselves, glow through their own smoke and carry a light that follows the flames. Other blasts, lighter tiers and handhelds use flipbooks. `volume: true` asks for a volume on any blast (`TUNE.volumeForAllBlasts` does it everywhere) and `volume: false` forces flipbooks. Up to three volumes burn at once (`TUNE.maxVolumeGroups`); further blasts use flipbooks. List `'explosion'` in the chapter's `fx` array so the data loads with the chapter, or set `env.fx.volumes` on a set. Otherwise the first blast of a chapter uses flipbooks while the data loads. `fx.settle()` resolves when loading is done.

### Signature
| Effect | Options and notes |
| --- | --- |
| `code_burst` | `count`, `dir`. With `actor`, glyphs leave the body. Called on a body that is shattering, the glyphs run up inside its column. |
| `jack_in`, `jack_out` | `dur` (1.4). With `actor` the body condenses from or unravels into code. No position, or `screen: true`, plays the full-screen tunnel. `kind: 'chair'` (automatic for actors in `lie_chair`) is a jolt at the neck. `dissolve: false`, `drive: false` (leave body effects alone), `keepHidden`. |
| `agent_morph` | `actor`, `dur` (1.3). Swap the character halfway. In view code `onSwap` and `swapAt` (0..1) are available. `ghosts: false`, `drive: false`. |
| `glitch` | No position: full screen. With `pos`/`actor`: local, `size`, `screen: true` adds the full-screen pass. `dur`, `intensity`, `kind: 'dejavu'`. |
| `electric` | `kind: 'body' \| 'arc' \| 'rifle' \| 'crackle'` (inferred), `to`, `dir`, `dur`. |
| `lightning` | With `to`: a bolt between points. Without: a sky strike at `pos`, `height`. `dur`, `screen: false`. |
| `emp` | `radius` (60 m), `dur` (3.2), `charge` seconds, `screen: false`. Seen from inside its reach, the glowing cloud stays short of the camera. Branching discharges are drawn by the effect itself, so sets need no bolts of their own. Plain line arcs of a set that stages its own EMP (`hooks.emp`) are hidden meanwhile (`TUNE.empReplacesSetArcs`). |
| `light_burst` | Golden fissures and shafts of light tearing out of a body over `dur` (2.6) while the room around it darkens. Full strength arrives at about two thirds of `dur`; frame the body from about 2 m. `scale` below 0.9 or `kind: 'pulse'` is a short pulse for repeated calls. `kind: 'full'` forces the build-up, `kind: 'release'` peaks at once (automatic right after `shatter_body`, where it only strengthens that burst). `fixed`, `drive: false` leaves the body's own effects alone, `screen: false` leaves the room lit. |
| `shatter_body` | Bursts the posed body into a column of light and burning green shards that stay clear of walls. Hide the actor yourself, or pass `hide: true`. `dur`, `force`, `dir`, `color`, `screen: false`. |
| `sonic_boom` | `dir` of flight, `radius` (9 m), `dur`, `actor` to follow, `screen`. |

While an actor holds the `cracks` body effect, fx draws it as the same golden fissures and silences that body's own `cracks`, `glow` and `morph` until the cracks close (`TUNE.burstTakesCracks: false` turns this off). `TUNE.burstDim` sets how far the room darkens.

Extras: `blood_pool`, `scorch`, `decal` (`kind` from the decal list).

## Emitters: `g.emit(name, o)`

Common: `pos`/`at`, `size` (box centred on `pos`), `dir`, `to`, `scale`, `color`, `rate` (multiplier), `intensity`, `fade` (seconds), `prewarm`, `on: false` via `set`. Light-casting emitters accept `light: false` and `range`. In view code `attach` (Object3D or actor) and `offset` make an emitter follow something, and moving `handle.object` works too.

| Emitter | Options |
| --- | --- |
| `rain` | Follows the camera unless `pos` is given. `intensity`, `density`, `wind`, `speed`, `splashes: false`, `floorY`, `extent`. Rain stops on colliders and stays out of vehicle props; `shelter` adds prop ids or `[cx,cy,cz,sx,sy,sz,yaw]` boxes (`false` disables). |
| `smoke` | `dir`, `speed`, `life`, `radius`, `spread`, `opacity`, `perSec`. Starts filled; `prewarm: false` to build up. |
| `steam` | `dir`, `speed`, `life`, `spread`, `opacity`, `pulse` (Hz), `perSec`. |
| `fire` | `pos` at the base. `radius` or `size`, `height`, `smoke` (false or multiplier), `embers: false`. `volume: true` adds rolling volumetric flame to a large standing fire; it stays where it was lit. |
| `embers` | `size`, `perSec`. Around the camera without `pos`. |
| `sparks` | Intermittent by default. `steady: true`, `interval`, `dir`, `speed`, `spread`, `omni`, `perSec`. |
| `dust_motes`, `ash`, `snow` | `size` or `radius`, `count`. Follow the camera without `pos`. |
| `bubbles` | `size`, `count`, `speed`. |
| `flies` | `count`, `radius`. |
| `fog` | `size` box (settles onto the floor), `density` (0.5), `wind`, `wisps: false`. |
| `haze` | Drifting haze of pulverised stone with suspended grit, lit by the room's lamps and by flashes. `size` box centred on `pos`; surrounds the camera without `pos`. `density` 0..1 (0.6), `color`, `grit` (multiplier or false). Also `g.emit('fog', {kind: 'haze'})` and `fx.haze(o)`. |
| `sprinkler` | `pos` at the head. `size` lays out a grid of heads, or give `points`. `radius`, `perSec`. |
| `drip` | `interval`, `size`, `floorY`. |
| `waterfall` | `pos` at the lip. `width`, `height`, `dir`/`yaw`, `speed`, `floorY`. |
| `code_rain` | Volume with a 3D `size`, plane with `[w,h]` or `w`/`h`, full screen with `screen: true`. Other options as `codeRain`. |
| `alarm_light` | `hz`, `kind: 'pulse'` (no rotation), `length`. |
| `strobe` | `hz` (capped at 3), `phase`. |
| `police_lights` | `color2`, `width`, `yaw`/`dir`, `hz`. |
| `tv_glow` | `dir`, `glow: false`. |
| `searchlight` | `to` (position or actor id), or `dir` with `sweep` and `speed`. `angle`, `length`, `lag`. |
| `god_rays` | `dir` or `to`, `length`, `radius`, `count`, `spread`, `motes: false`. |
| `electric_arc` | `to` or `dir` + `length`, `count`, `width`, `jag`, `interval` for bursts. |
| `laser` | `to` or `dir`, `length`, `width`, `collide`, `kind: 'cut'` for a cutting beam with sparks. |
| `wind_debris` | `kind: 'mixed' \| 'paper' \| 'leaves' \| 'grit'`, `count`, `wind` or `dir` + `speed`, `size`. |

## Bullets

`fx.bullets(list)` mirrors `{pos, vel, from, t, frozen, hostile}`. Optional: `id`, `dir`, `weapon`, `scale` (the round itself grows with its square root), `trail` (bool or 0..1; automatic in slow motion), `trailLength`, `trailRadius`, `staged`, `falling`/`dropped`, `rest`, `hidden`, `noDrop`. Frozen rounds leave glassy coils that refract the scene behind them (`TUNE.frozenCoilRefract`). A frozen round that leaves the list falls to the floor by itself.

## Destruction

`prop.destroy({dir, point, force})` reaches `fx.shatter(obj, o)`. `force` up to 30 is m/s. Options, also readable from `obj.userData.fx`:

- `surface`, `chunks`, `color`, `round` (cylindrical), `hollow` (wood breaks into boards; automatic for boxy props), `uvScale`, `keep` (0..1 left standing; tall stone pillars keep a stump), `keepTop` (leave the top hanging; automatic when a ceiling collider sits above), `pieces` (Object3D of pre-cut parts), `chip: true` (chip even if not breakable), `fx: false`.
- Child meshes named `frag_*` are used as pre-fractured pieces. Unlit dressing (blob shadows, glows) and meshes with `userData.noFracture` are ignored.
- `fx.restore(obj)` undoes it. `fx.chip(obj, {point, normal, dir, surface, amount, now, scale})` adds damage.
- `fx.body(obj, {vel, spin, mass, size | radius, bounce, friction, drag, gravity, ghost, life, onHit})` → `{pos, vel, sleeping, push(dv, at), wake(), remove()}`.
- `fx.blast(pos, radius, force)` shoves debris, bodies, cloth and ropes.

## Masonry

Hits on stone, concrete, brick and plaster throw a jet of powder, hundreds of grains and angular chips. Heavier chunks trail dust. The dust left behind hangs in the air, spreads and settles over several seconds.

**Per set.** `env.fx = {haze, craters, follow, level, debris, color, chip, interior, box, drift, grit, light, lamps}` tunes the automatic build-up. `haze` and `craters` are multipliers. Sets without `env.fx` get a little haze (`TUNE.hazeAuto`) and no craters on plain walls (`TUNE.cratersAuto`); sets with it default to 1 and 0.6. `follow` names a prop whose `state` (0..1) sets the standing haze, so it survives fast-forwarding; `level` fixes it instead. `debris` scales chips and grit. `color` tints dust, `chip` loose pieces and `interior` broken stone. `box` is `[x0, y0, z0, x1, y1, z1]` for the haze. `env.fx = false` turns the build-up off. `gov-lobby` has settings built in, and on desktop `high` and `ultra` its damaged pillars and panels are replaced by carved blocks (`takeover: false` keeps the set's own).

**Carved blocks.** `fx.craters({pos, size, yaw, shape, surface, color, material, depth, prop})` → `{object, hit(point, {radius, depth, fx}), set(level), reset(), depthAt(point), remove(), level}`. A block of masonry whose craters accumulate and merge, and whose corners break away. Impacts and `debris` landing on it carve it too.

- `shape: 'box'` stands on `pos` (centre of the base). `shape: 'wall'` is centred on `pos` and faces +Z before `yaw`.
- `material` is the cladding: a `MeshStandardMaterial` or a library id. `from` (an Object3D) takes the cladding and the layout of its slabs from that mesh and hides it.
- `prop` supplies `pos`, `size`, `yaw` and `surface` and drives the damage from the prop's `state`. `level` sets it directly. `facing` (direction most fire comes from) and `band` (`[lo, hi]`) shape where it gathers.
- `depth` limits how deep craters go. `interior` colours broken stone. `seams: [spacing, ...heights]` or `{u, v}` draws joints. `uvScale`, `dust`, `shadow`, `cap: false`, `seed`.

On other walls `crater` lays a crater over the surface with parallax depth. On sets whose `env.fx` asks for it, repeated hits and heavy `debris` open such craters by themselves on box colliders; use that only where colliders match the visible walls.

## Decals

`fx.decal(kind, pos, normal, {size, scale, color, opacity, rot, dir, aspect, grow, persist})` → `{remove}`. Kinds: `hole_concrete hole_stone hole_plaster hole_wood hole_metal hole_glass hole_tile hole_soft hole_dirt blood blood_dir blood_pool scorch crack spall wet`, or any surface id.

## Rope and cloth

`fx.rope({a, b, length, slack, kind, radius, color, segments, stiffness, gravity, damping, wind, collide, attach})`. Ends may be positions, Object3Ds, actors or functions. Without `b` the end hangs free. Kinds: `rope cable wire chain hose`. Without `length` the rope follows the span. Handle: `set(a, b)`, `set({length, slack})`, `at(u)`, `end`, `cut()`, `release()`, `remove()`.

`fx.cloth({kind, pos, w, h, yaw, pin, color, map, material, opacity, wind, flat, tilt, anchor, gather, folds, gravity, drag, damping, bend, world, collide})`. `pos` is the centre (`anchor: 'top' | 'corner'`). Kinds: `curtain sheet plastic tarp flag banner awning`. Pins: `top left right bottom corners top2 edges sides rings none` or `(u, v) => bool`. Actors push through it. Handle: `set({wind, visible, color})`, `push(pos, r, v)`, `unpin(fn)`, `tear(pos, r)`, `reset()`, `remove()`.

## Code rain

`fx.codeRain({mode, ...})` → `{object, material, texture, set(o), dispose()}`.

- `mode: 'screen'` full screen (`rows`, `layers`, `background`).
- `mode: 'volume'` columns in a box: `pos` (centre), `size`, `columns`, `cell`, `follow`, `range`.
- `mode: 'plane'` (default): `pos`, `w`, `h`, `yaw`, `cell`, `cols`, `rows`, `geometry`, `parent`. With no `pos` it only provides a `material`.
- `mode: 'surface'` projects code in world space onto any `geometry` or mesh using the `material`.
- `mode: 'texture'` renders into `texture` (`width`, `height`, `fps`).

Shared: `color`, `headColor`, `speed`, `trail`, `density`, `opacity`, `intensity`, `reveal` 0..1, `digits`, `seed`, `blur`, `realtime`. `CODE_GLSL` is exported for custom shaders.

## Hero surfaces

All take `pos` (centre), `w`, `h` (or `size`), `yaw` or `normal`, `color`, `parent`, `segments`, `timeScale`. Upright surfaces face +Z. Shared handle: `object`, `mesh`, `material`, `ripple(p, {strength, amp, speed, len, decay, width, delay})`, `dent(p, depth, radius)`, `heightAt(p)`, `contains(p)`, `set({pos, visible, idle})`, `remove()`.

- `fx.chrome({cracked, flow, flat, geometry, roughness, envMap})`: `touch(p, {depth, radius, dur, strength})`, `heal(p, dur)`, `crack(p)`, `set({flow, heal})`.
- `fx.facade({bay, floor, band, bandColor, bandGlow, windows, reflection, stiff, scale})`: `impact(p, {strength, radius, depth, hole, delay, explode})` (`hole: 0` only ripples; `explode` is true or a scale), `shatter(p, radius)`, `burn(v)`, `reset()`.
- `fx.rubber({material, map, lanes, laneWidth, radius, edge})`: `impact(p, {depth, radius, freq, damping})`, `press(p, depth, radius)`, `release()`, `groundAt(p)`. Leave a gap in the floor beneath it.
- `fx.liquid({kind, shape, opacity, glow, flow, foam, detail})`: kinds `water goo sewage blood oil`, shapes `rect disc ellipse`. `splash(p, k)`, `drain(p, {radius, depth, drop, dur})`, `set({level, flow})`.

## Lifetime and low-level access

Helpers created inside a set's `build()` live with the set. Helpers created later are removed at the next beat reset unless `persist: true`.

`fx.distort({kind, pos, r0, r1, life, str, normal, color, glow, width, param, delay})` with kinds `ring lens haze shimmer glitch arcs sphere swirl`. `fx.light(pos, color, intensity, dur, range)`. `fx.overlay(channel, amount, dur, {color, delay})` with channels `flash glitch tunnel warp whiteout vignette speed`. `fx.setWind(v)`, `fx.setLighting(o)`, `fx.register(name, (e, kit, ctx) => …)`, `fx.stats()`. `fx.trim()` frees transient effects, parked sets and scene copies between chapters. Tuning lives in `tuning.js`.

## Renderer hooks (optional, on `R`)

- `R.fxScene` or `R.getSceneBuffers()` → `{color, depth}` textures of the main pass. Otherwise fx copies them from the bound framebuffer.
- `R.fxLight` → `{sunDir, sunColor, ambient, ground, exposure, lightGain}`. `exposure` multiplies emissive values; `lightGain` multiplies intensities sent to `flashLight` (20 ≈ muzzle flash). Also accepted as `def.env.fxLight`.
- `R.fxLight` may also give `sceneExposure`, `key`, `interior`, `fog`, `fogDensity`, `fog2` and `lights`. `R.gradeColor(r, g, b)` lets fx calibrate fire colour against a custom grade.
- With `sceneExposure`, fx pulls that light toward the level the exposure aims for. Indoors, estimates more than about 10× too high are held at the brightness of the brightest ordinary interiors (`TUNE.indoorLightGainMin`; 0.2 turns this off). `fx.setLighting({ambient, …})` bypasses the balancing.
- While fire burns under a grade that drains warm highlights, fx temporarily restores that narrow corner of the renderer's grading table (`TUNE.fireProtect`, 0 disables).
- `R.fxAddLight({type, pos, color, intensity, range})` → a light or `{set(o), remove()}` for sustained lights.
- With `R.holdExposure`, exposure is held steady while a blast burns (`TUNE.blastExposureHold`, 0 disables).
- With `R.taa.frame`, volumes vary their sampling per frame. Moving effects are reactive; decals set `userData.reactive = false`.
- fx objects carry `userData.fx = true`; translucent ones also `noAO`, `noShadow`, `noDepth`.

## Development

`node --test tests/the-matrix/fx/*.test.mjs`. Screenshots: `node tests/the-matrix/fx/shoot.mjs all --out /tmp/fxshots` (`--args hdr=1` renders through an HDR target with bloom). `replay.mjs <chapter>` feeds a chapter's real events through fx headless; `ingame.mjs --ch <id> --beat n --on <effect>` captures them in the game. `WEBKIT=1` renders in WebKit and `--legacy` hides float render targets. Textures rebuild with the scripts in `tests/the-matrix/fx/art/`; `pack_fire.py`, `build_volumes.py` and `pack_stone.py` need the CC0 sources listed in `assets/fx/CREDITS.md`.
