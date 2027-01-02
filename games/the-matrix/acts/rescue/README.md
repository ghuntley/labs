# Rescue act

Chapters `plan`, `lobby`, `bullet-time`, `helicopter` (film 5488–6776 s).

| File | Contents |
| --- | --- |
| `plan.js`, `lobby.js`, `bullet-time.js`, `helicopter.js` | Chapter scripts. Dialogue is in `lines/`. |
| `mech.js`, `flight.js` | Bespoke `g.activity` mechanics. |
| `assault.js` | Lobby destruction and stunts layered over `g.fight`. Stunts use `special`, or `lock` on a gamepad while armed, where `special` toggles bullet time. |
| `orbit.js` | Camera path and rounds of the rooftop bullet-time orbit, fitted to the arch that `view/arch.js` lays over `matrix_dodge`. `g.combat.bulletTime` still runs the prompt, the time ramp and the pose. |
| `pairs.js` | Layout of the wrist grip, the embrace and Smith's grip on Morpheus's head that `view/pairs.js` poses. Set `actor.data.pair = { kind, with, t, open }` on the leading actor. |
| `hud.js` | Canvas overlays, docked at the edges through `core/layout.js`. `{action}` in a hint is drawn as the control from `g.input.label`. `mech.js` names each mechanic's buttons. |
| `touch.js` | Direct touch on top of the shell's stick and buttons. |
| `framing.js` | Reframes scripted shots for narrow screens from `g.aspect` and pulls focus. |
| `tuning.js` | Feel and balance values. |
| `common.js` | Staging helpers, loadouts, carried state. |
| `layout.js`, `city.js`, `looks.js`, `rigs.js` | Shared dimensions, city layout, lighting and the office light rig in `gov-air`. |
| `surfaces.js`, `clutter.js`, `beams.js` | Surface sets, clutter layout and light shafts, as pure data. |
| `sets/`, `view/` | Set definitions and their browser views. |

## Touch and narrow screens
Every mechanic can be finished with the shell's stick and the buttons in its `touch` list. `touch.js` adds gestures on the scene itself: touch a target to fire the door gun, tap a program to pick it, swipe to dodge or lean, drag to steer, hold to strain or fire.
`cam`, `push` and `ride` accept `keep: [actors]` to hold subjects in a portrait frame and `fixed: true` to opt out. `tallOr(g, tall, wide)` picks a portrait variant. Wrap a chapter in `chapter({...})` to enable this.

## Effects
`g.fx` events go to the effects library untouched. The lobby adds stone chips and brass that stay on the floor. Its downlights are kept out of the renderer's light estimate for effects (`fxShare: 0`), which would otherwise overstate the light on dust severalfold. The rooftop adds a character-only bounce light during the orbit.

## Surfaces and light
- `surfaces.js` lists the texture sets in `assets/rescue/tex/`. Each has colour, normal and occlusion/roughness/metalness maps. Sets with `pom` keep height in the blue channel of the normal map for the shared parallax shader; `tex.py` and `surfaces.js` must agree on which. `surface(R, id)` in `view/kit.js` makes a material for runtime geometry.
- `glass()` is a smooth dielectric with premultiplied reflections.
- Towers within `NEAR_FACADE_M` of the cameras in `gov-air` and `gov-roof` use a renderer-lit skin (`view/cladding.js`, `nearMat` in `view/city.js`). Farther towers and the backdrops seen from inside `gov-office` and `gov-lobby` keep the cheaper backdrop shader.
- `B(name, micro=...)` in `tests/the-matrix/rescue/art/kit.py` chamfers hard edges. Geometry under `b.fine()` goes to a `<part>_fine` part that the low tier leaves out.
- `clutter.js` scatters clutter clear of anchors, props, cover and the `keep` rectangles. `view/dress.js` merges it into one mesh per set. `SHARED` in the same file is `env.dress` for the shared dressing toolkit, which adds weathering and keeps off the same routes.
- `beams.js` holds `R.addVolume` shafts. `beams(R, id).set(when, k)` drives those tied to a state.
- `cam`, `push` and `ride` take `focus` (an actor, a point or metres) and `lens: false`. With an aperture above zero and someone at the focus, `framing.js` opens the lens to at least `lensBlurMinPx`, as far as the others in the shot stay sharp. `aperture: 0` keeps a shot fully sharp.
- `view/budget.js` limits character and weapon detail in the lobby on `medium` and below and chooses who casts shadows and who is mirrored. The renderer draws the coarser bodies in those passes and skips objects marked `userData.noReflect`.

## Carried state
`g.carry.rescue` holds `loadout`, `edge`, `will`, `belief`, `stunts`, `dodges`, `doubt`. Every reader has a default, so any beat can start cold.

## Models
- `b212`: `g.addProp(id, { model: 'b212', pos, yaw, data: { rotor: 1, gun: 1 } })`. Origin under the mast, nose +Z, gun in the starboard (−X) door. `data`: `rotor`, `gun`, `spin`, `fire`, `heat`, `gunYaw`, `gunPitch`, `damage`, `brass`.
- `rescue-kit`: chosen by `kind`. `racks`, `display` (`data.weapon`), `shroud` (`data.i`).

## Checks
- `node --test tests/the-matrix/rescue/*.test.mjs`
- `node tests/the-matrix/tools/overlay.mjs rescue`
- `node tests/the-matrix/rescue/touch.mjs [all|gun,rope] [390x844]` plays the set pieces with real touch input. `MX_BROWSER=webkit` runs it in WebKit.
- `node tests/the-matrix/tools/play.mjs rescue`
- `node tests/the-matrix/tools/pbr.mjs rescue` reports how visible surfaces are shaded.
- `node tests/the-matrix/rescue/shots.mjs list.json` captures review stills.
- Art sources and the rebuild script are in `tests/the-matrix/rescue/art/`.

## Memory
Prepared models, materials, textures and skylines are cached in `view/cache.js`. Between chapters, whatever went unused for `R.q.keep` chapters (one on phones) is dropped. The cache follows the shared `assets.onTrim` hook, so it also empties after the act has ended. `trim()` and `residency()` in `view/kit.js` expose it. `node tests/the-matrix/rescue/memory.mjs` checks it across real chapter changes.
