# awakening: act 1

Chapters `trace`, `rooftops`, `white-rabbit`, `metacortex`, `interrogation`, `adams-street`, `red-pill` (film 0–1942 s).

## Layout

| Path | Contents |
| --- | --- |
| `<chapter>.js` | Beats for one chapter. Dialogue lives in `lines/`. |
| `lib.js` | Staging helpers: coverage, choices, exploration, riding and driving props. |
| `play.js` | Bespoke mechanics (trace, possessed keyboard, hold and steady meters, climbing, looking, signing, ledge, extraction, signal lock, pills). |
| `run.js` | Self-contained traversal controller with leaps, vaults, coyote time and pursuers. |
| `stealth.js` | Guard perception, scripted patrols and the guided stealth activity. |
| `hud.js` | Canvas painters for overlays and mechanics. |
| `tuning.js` | Every feel and timing value. |
| `sets/` | Pure set data. `layout` carries geometry shared by the Blender scripts and the views. |
| `view/` | Browser-only set views. |

## How beats talk to views

`begin(g, {...})` creates `g.awk`, a per-beat state object. Beats write to it and views only read it, so a view never affects the simulation. Views read it through `state(g)` in `view/kit.js`, which returns an empty object once the beat has ended.

`index.js` maps each set to its view and models. `models.awk303` dresses the shared `hotel` set for the opening and is attached as a temporary prop, so it is removed with the beat.

## Shared set `lafayette`

Room 1313 spans x −5..5, z −4..4 with a 4.2 m ceiling. Windows are on the north wall, the entry door is south at x = −3 and the side door is east at z = 1.

- Variants `''` and `night`: storm outside. The doors lead to a corridor with a stairwell (west) and an operations room (x 5.2..13.2).
- Variants `day` and `bricked`: room 1313 only. Both doorways are blocked just outside.
- `chair_a` is the west armchair facing east. `table1313` stands between the chairs.
- Prop `state`: `door` and `sidedoor` 0 shut to 1 open, `curtains` 0 drawn back to 1 closed, `mirror` 0 cracked to 1 healed.

## Other sets

`awk-street` has variants `day` (Metacortex frontage) and `lafayette` (rain). `awk-apartment` has `morning`. `awk-bridge` keeps a second, looping stretch of road at x = 200 for driving scenes.

## Development

```
node --test tests/the-matrix/awakening/awakening.test.mjs
node tests/the-matrix/tools/play.mjs awakening
tests/the-matrix/awakening/build.sh [set ...]     # rebuild models with Blender
node tests/the-matrix/awakening/shots.mjs tests/the-matrix/awakening/shots.json /tmp/shots
```

`shots.json` lists the framings used for review. Each entry names a chapter and beat and either a time (`at`) or a condition (`until`) followed by a delay (`after`).
