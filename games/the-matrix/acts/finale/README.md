# Act 5: finale

Chapters `subway`, `chase`, `fire-escape`, `the-one` and `flight` (film 6776–7766 s), plus the shared sets `hotel` and `sewer` and the shared models `neb` and `sentinel`.

## Layout

| Path | Contents |
| --- | --- |
| `<chapter>.js` | Beats for one chapter. Pure simulation. |
| `lines/` | Dialogue. |
| `lib/tuning.js` | Every feel and pacing value, with units in the names. |
| `lib/stage.js` | Staging: actors, cameras, scenes, chatter, duels, the ship's deck. |
| `lib/lens.js` | Composing a shot around a face by size, angle and place in frame. |
| `lib/play.js` | Bespoke mechanics: `struggle holdOn steady parry seek heartbeat survey turret`. |
| `lib/chase.js` | Routes, pursuers and bystanders. |
| `lib/fly.js`, `lib/city-plan.js` | Free flight and the procedural downtown it flies over. |
| `lib/city-crowd.js` | Where the pedestrians around the phone booth walk. |
| `lib/swarm.js` | Scripted Sentinels. |
| `lib/screens.js` | Canvas overlays: monitors, the final transmission, mechanic HUD. |
| `sets/` | Set definitions and their views. `sets/gen/` is exported by the Blender scripts. |
| `view/` | Shared set runtime, textures and surfaces, light shafts, crowds, level of detail, portrait lighting, atmosphere and scripted effects. |
| `models.js` | `neb` and `sentinel`. |

## Shared sets

Other acts depend on these names and positions. Keep them fixed.

### `hotel`
Third floor of the Heart O' the City Hotel, mid-renovation. The corridor runs along Z (x -1.3..1.3, z -14..8.4, ceiling 3.2 m) and widens into a lift vestibule (x ±2.7) up to the lift at z = 14. The window is at z = -14. Room 303 spans x 1.5..9, z -2.5..5.2 with its door at (1.4, 0, 0.5). Side passages open west at z 1.7..3.9 and east at z -7.4..-5.4.
- Variants: `night` (also the default), `day`, `escape`. `escape` opens the window onto a climbable fire escape and an alley at y = -7; `setDef.climb` lists the waypoints up.
- Anchors: `start window lift hall_mid hall_far hall_n door_out door_in ambush body desk room_mid room_back cop1–4 agent1–3 cross cross_e escape`.
- Props: `door303` swings open with `state` 0..1. `lift_l` and `lift_r` slide open the same way. `table chair phone laptop` are in the room.

### `sewer`
A vaulted cavern about 150 × 180 m around the origin (clear radius 55 m, clear to y = 45) with tunnels of radius 32 m along Z past ±400. Water at y = -20. There are no colliders.
- Variants: default (ship hovering at the origin), `landed` (ship at y = -12, powered down), `attack`.
- Anchors: `start ship ahead behind above side below mouth_n mouth_s deep_n deep_s vault`.
- The `ship` prop is the `neb` model. `g.call('emp', {pos})` fires the shared `emp` effect at the ship; `g.fx('emp', ...)` does the same.

## Shared models

Use `g.addProp(id, {model: 'sentinel', pos, data: {...}})` and change `prop.data` at any time, or `await V.model('sentinel', {...})` in view code. Directly created models animate themselves; `obj.userData.set(state)` and `obj.userData.update(dt, state)` drive them by hand.

- `neb`: 14 × 12 × 40 m, nose toward +Z, origin at the hull centre (`origin: 'base'` moves it to the base). State: `power`, `charge` (EMP glow), `hover`, `lights`, each 0..1. `userData.marks` and `userData.pads` give attachment points.
- `sentinel`: head 2.5 m across, about 10 m long, faces +Z, origin at the head centre. Options `scale`, `lod` (1 is the cheap swarm version), `seed`. State: `mode` (`swim open attack crawl dead`), `speed`, `eyes`, `laser` (0..1), `reach` (beam length).

## How the chapters work

- `begin(g, state)` starts per-beat presentation state in `g.fin`, which the set views read. Keys such as `blood`, `crater` and `holes` toggle modelled dressing. `cut()` changes set mid-beat and starts fresh state.
- `chatter(g, ...ids)` speaks lines over play without blocking. The queue belongs to the current context. `heard(g)` waits for it and closes it, `quiet(g)` drops it along with any pending delay, and `aside(g, id, room)` queues a minor line only if it fits. Scripted lines, replies and cuts wait for chatter, and every beat lets its chatter finish.
- `duel()` runs one phase of a boss fight through `g.fight`, sized by the seconds it should take, and ends it on time if needed.
- `run()` and `pursuer()` drive chases. Pursuers follow the player's footsteps, ease off when close and catch up when far. The camera swings along the route when the player leaves it alone; on switchback stairs it trails along the route so that forward always climbs.
- Mechanics accept keyboard, mouse, pad and touch, ease off after `assistAfterSec`, and most finish on their own after `giveUpSec`.
- Choices are remembered in `g.carry.finale`.

## Cameras, light and cost

- `cover(g, actor, size, o)` composes a shot around a face: sizes `ecu bcu cu mcu ms mws ws` (or metres of height), `a` degrees round toward the subject's right, `up`, `x`/`y` in frame, `with` a second subject, moves (`push arc slide crane`) and `face`/`level` for people lying down. `ots()` frames over a shoulder. The simulation places the camera from an estimate of the pose; `view/operator.js` recomposes it around the head as drawn. On narrow screens subjects move toward the middle and two-shots swing toward the line between them.
- Any shot also takes per-shot trims, applied by the operator: `ev`, `grade`, `post`, `hand` (handheld drift), `hide`, `focusOn`, `lamps`, `dim` (scales the set's lights, by tag or overall) and `state` (read by set views as `S.cue`, and by `show_`/`hide_` nodes). `g.fin.lampK` dims the set's lights for the beat.
- `on()` loosens close-ups that sit too tight or too square on a face (`closeMinSpanM`, `closeMinAngleRad`). `exact: true` keeps the framing as written.
- Faces in staged shots are lit by the renderer's shot lighting. `lit` on a shot and `light` in `begin()` take its fields or a preset name; `false` turns it off. Where the renderer has none, `view/portrait.js` stands in. It relights whoever a staged camera frames closely, with a side key, falloff and a rim, inside the characters' shaders. The renderer's own rim is turned down on that subject so the two do not stack, and the key and rim scatter through skin with the characters' own helpers. `LOOKS` holds the values per set. `g.fin.light` overrides them for a beat and `shot(..., {lit})` for one shot; `false` turns it off.
- On the ship's deck, `alertDeck()` keeps the proximity alarm in teal with pulsing beacons, and `hush()` relights the wrecked deck coolly (`hush(g, true)` for the breach and the EMP). Never override `dim` there: `neb-core` scales its lights against its variant's value. `lamps()` adds lights for the rest of a beat.
- `view/lod.js` simplifies geometry, culls repeated props and limits how many passers-by cast shadows. `crowd(lanes, {cam, lod: crowdLod(q)})` draws only the people in view, the nearest few in full.
- The street set is split into zones (`zone_*`) that are drawn only when visible. It, the city, the hotel and the tenement cast shadows from merged stand-ins (`shade_*`, built by `k.zones()` or `k.standins()`).
- The city darkens its sun with a baked shade map, so towers shadow each other on every tier. `g.fin.clear`, `throng` and `wedge` steer the crowd around Neo.
- `view/sleeper.js` poses the old man in the subway alcove and lets his blanket settle over him as simulated cloth. `g.fin.doors` opens the doors of the train's lead car.
- Smith's end in `the-one` is staged for `light_burst` and `shatter_body`: arms spread in a medium shot (the animator poses him while `cracks` is held), then the burst seen from behind the other Agents. Both shots leave the lighting to the effects, with no full-screen flash.
- A pursuer with `hold > 0` neither moves nor attacks, and `hurt()` respects `hpFloor`. `hurl(..., {wall})` keeps the body upright; pass `clip: 'hit_heavy'` for other impacts that end standing.

## Surfaces and detail

- `view/surface.js` says what each texture is made of: its relief depth for parallax occlusion mapping and the `finish` (kind, wear, subsurface scattering) the shared surface finish reads. `texMaterial` in `view/kit.js` applies it. A model can override one material with the extras `relief`, `whole`, `kind`, `sss`, `wear` and `weather`, and opt a node out of relief with `norelief`.
- Normal maps marked `p` in `view/tex.js` carry height in blue and are stored losslessly. `pack()` in `texlib.py` writes them. Every packed material keeps `userData.pom` set, even where relief is not marched, because that flag also tells the renderer to unpack the normal.
- Each set may add its own surfaces and atlases: `texlib.declare()` and `texlib.Atlas` record them in `art/extra/<set>.json` and `view/extra/<set>.js`. `k.dec()` and `k.sgn()` find the atlas a cell belongs to. `scans.py` packs simplified CC0 props into one shared atlas per set, and `credits.py` lists every source in `CREDITS.md`.
- Nodes flagged `rich` (`k.rich()`) are drawn only on desktop `high` and `ultra`; `lean` ones only elsewhere.
- Textures load unflipped, so `normalScale.y` is negative.
- Vertex-coloured geometry sits on neutral detail surfaces (`tx_d*__pal`, built by `tex_detail.py`). The models carry no texture coordinates for them; `view/project.js` works them out at load. `k.col(key, colour, class, surface)`, `k.on(surface)` and `k.surf_in` choose them in the Blender scripts.
- `k.bev` in `kit.py` chamfers plain boxes automatically, and `k.bev_where` limits that to what the camera gets near. `clutter.py` holds mouldings, cornices, wall fittings and procedural clutter; its `Keep` holds anchors, routes and cover clear. `cars.py` builds the vehicles.
- `view/beams.js` places `R.addVolume` shafts, keeps the most important and nearest few lit per tier, and falls back to crossed cards on `min`. Hiding a beam's `object` (a child of the set root with `userData.L`) hides the beam.
- Each set scales the shared finish with `env.finish`. Props drawn through `scatter()` go without it, because its pattern follows the instance slot. Shadow stand-ins carry `userData.fxSurface` so the relief analysis does not take them for solid.
- Sets keep the renderer's defaults for panoramas, contact shadows, fog, bloom and depth of field. `fin-city` picks the `clear` panorama and eases contact shadows once aloft, where only the baked map shades the towers. `fin-city` and `sewer` go without the bounce grid because of their size.
- `sets/dressing.js` adjusts the shared dressing through `env.dress`: keep-out boxes over fights, chase lines and staged paths, and names of things the sets already model. `dressOf` in `view/surface.js` gives it finer surface names such as asphalt and carpet.
- Cost scales down with the tier: shallow relief is skipped, normal and surface maps shrink to `q.dataSize` on phones, a model's maps are fitted to a memory budget on phones and `low` (`fitTextures`), fewer shafts are lit, the cavern walls stop casting shadows and the extra fittings on the ship and Sentinels (`fittings`) are dropped.

## Phones, tablets and overlays

- Mechanic HUD goes through `hud(c, w, h, g)` in `lib/screens.js`, which claims slots in the edge docks of `core/layout.js`. Captions sit at the top, gauges and bars at the bottom. World markers are icons; their words go in a dock.
- Only opaque full-frame displays shown in cutscenes (`code`, `transmission`, full `ecg`, `title` on black) set `diegetic`.
- Every mechanic works by touch alone. `btn` names its touch button, and the timed mechanics answer a tap anywhere. Cursors follow a drag or the stick and targets are at least 56 px across. The turret fires while held and pulls toward nearby targets. In flight a tap on Boost latches it and holding it boosts for as long as the thumb stays.
- `shot(..., {keep: [a, b]})` refits a shot on narrow screens so those subjects stay in frame. `shot(..., {tall: {pos, look, fov}})` gives a separate portrait shot. Other shots pan and widen a little to hold whoever the 16:9 frame held, unless `keep: false`.
- Sets free the GPU copies of their textures in `dispose()`. On `medium` and below, textures are capped at the tier's `texSize` (twice that for the sign and decal atlases).

## Building and testing

```
node --test tests/the-matrix/finale/*.test.mjs
node tests/the-matrix/tools/overlay.mjs finale
node tests/the-matrix/tools/hud.mjs finale
MX_ONLY=finale node --test tests/the-matrix/contract.test.mjs
node tests/the-matrix/tools/play.mjs finale
node tests/the-matrix/finale/live.mjs chase --shots        # real keyboard and mouse in Chrome
node tests/the-matrix/finale/live.mjs flight --touch       # real touch input at phone size; --anywhere taps empty space
node tests/the-matrix/finale/shots.mjs tests/the-matrix/finale/devices.mjs --devices 1280x720,390x844t,844x390t --q low --dir /tmp/dev
node tests/the-matrix/finale/board.mjs subway --beats 0,1  # one frame per camera cut
node tests/the-matrix/finale/shots.mjs tests/the-matrix/finale/review.mjs --dir /tmp/review
node tests/the-matrix/finale/shots.mjs tests/the-matrix/finale/closeups.mjs --dir /tmp/close   # surfaces and shafts up close
node tests/the-matrix/tools/pbr.mjs finale                 # audit of visible materials
sh tests/the-matrix/finale/art/build.sh [model ...]        # rebuild assets
```

The browser tools need `playwright-core` (set `PW` to its path) and Chrome (`CHROME`).
