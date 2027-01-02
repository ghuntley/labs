# Rescue act

Chapters `plan`, `lobby`, `bullet-time`, `helicopter` (film 5488–6776 s).

| File | Contents |
| --- | --- |
| `plan.js`, `lobby.js`, `bullet-time.js`, `helicopter.js` | Chapter scripts. Dialogue is in `lines/`. |
| `mech.js`, `flight.js` | Bespoke `g.activity` mechanics. |
| `assault.js` | Lobby destruction and stunts layered over `g.fight`. |
| `hud.js` | Canvas overlays. `{action}` in a hint is drawn as the control from `g.input.label`. |
| `tuning.js` | Feel and balance values. |
| `common.js` | Staging helpers, loadouts, carried state. |
| `layout.js`, `city.js`, `looks.js` | Shared dimensions, city layout and lighting. |
| `sets/`, `view/` | Set definitions and their browser views. |

## Carried state
`g.carry.rescue` holds `loadout`, `edge`, `will`, `belief`, `stunts`, `dodges`, `doubt`. Every reader has a default, so any beat can start cold.

## Models
- `b212`: `g.addProp(id, { model: 'b212', pos, yaw, data: { rotor: 1, gun: 1 } })`. Origin under the mast, nose +Z, gun in the starboard (−X) door. `data`: `rotor`, `gun`, `spin`, `fire`, `heat`, `gunYaw`, `gunPitch`, `damage`, `brass`.
- `rescue-kit`: chosen by `kind`. `racks`, `display` (`data.weapon`), `shroud` (`data.i`).

## Checks
- `node --test tests/the-matrix/rescue/rescue.test.mjs`
- `node tests/the-matrix/tools/play.mjs rescue`
- `node tests/the-matrix/rescue/shots.mjs list.json` captures review stills.
- Art sources and the rebuild script are in `tests/the-matrix/rescue/art/`.
