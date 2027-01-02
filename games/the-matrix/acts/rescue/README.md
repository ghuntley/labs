# Rescue act

Chapters `plan`, `lobby`, `bullet-time`, `helicopter` (film 5488–6776 s).

| File | Contents |
| --- | --- |
| `plan.js`, `lobby.js`, `bullet-time.js`, `helicopter.js` | Chapter scripts. Dialogue is in `lines/`. |
| `mech.js`, `flight.js` | Bespoke `g.activity` mechanics. |
| `assault.js` | Lobby destruction and stunts layered over `g.fight`. Stunts use `special`, or `lock` on a gamepad while armed, where `special` toggles bullet time. |
| `hud.js` | Canvas overlays, docked at the edges through `core/layout.js`. `{action}``{action}` in a hint is drawn as the control from `g.input.label`. `mech.js` names the buttons of each mechanic. `mech.js` names each mechanic's buttons. |
| `touch.js` | Direct touch on top of the shell's stick and buttons. |
| `framing.js` | Reframes scripted shots for narrow screens from `g.aspect`. |
| `tuning.js` | Feel and balance values. |
| `common.js` | Staging helpers, loadouts, carried state. |
| `layout.js`, `city.js`, `looks.js` | Shared dimensions, city layout and lighting. |
| `sets/`, `view/` | Set definitions and their browser views. |

## Touch and narrow screens
Every mechanic can be finished with the shell's stick and the buttons in its `touch` list. `touch.js` adds gestures on the scene itself: touch a target to fire the door gun, tap a program to pick it, swipe to dodge or lean, drag to steer, hold to strain or fire.
`cam`, `push` and `ride` accept `keep: [actors]` to hold subjects in a portrait frame and `fixed: true` to opt out. `markShot(g, { focus, span })` centres a camera driven by someone else. `tallOr(g, tall, wide)` picks a portrait variant. Wrap a chapter in `chapter({...})` to enable this.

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
- `node tests/the-matrix/rescue/shots.mjs list.json` captures review stills.
- Art sources and the rebuild script are in `tests/the-matrix/rescue/art/`.

## Memory
Prepared models, materials, textures and skylines are cached in `view/cache.js`. Between chapters, whatever went unused for `R.q.keep` chapters (one on phones) is dropped. The cache follows the shared `assets.trim()` call, so it also empties after the act has ended. `trim()` and `residency()` in `view/kit.js` expose it. `node tests/the-matrix/rescue/memory.mjs` checks it across real chapter changes.
