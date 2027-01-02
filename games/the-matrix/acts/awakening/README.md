# awakening: act 1

Chapters `trace`, `rooftops`, `white-rabbit`, `metacortex`, `interrogation`, `adams-street`, `red-pill` (film 0–1942 s).

## Layout

| Path | Contents |
| --- | --- |
| `<chapter>.js` | Beats for one chapter. Dialogue lives in `lines/`. |
| `lib.js` | Staging helpers: coverage, choices, exploration, background dialogue, riding and driving props. |
| `cine.js` | Framing by subject size (`frame`, `cov`, `scrubShot`), recomposed for upright screens. `tall` on `frame` or `shot` overrides a composition there. |
| `play.js` | Bespoke mechanics: trace, possessed keyboard, swipes, looking and listening, focus, inspecting points, struggling, timing, rhythm, climbing, signing, ledge, extraction, signal lock, pills. |
| `touch.js` | Direct touch for those mechanics: tap, drag and hold on the picture itself. |
| `run.js` | Self-contained traversal controller with leaps, vaults, coyote time and pursuers. |
| `stealth.js` | Guard perception, scripted patrols and the guided stealth activity. |
| `hud.js` | Canvas painters for overlays and mechanics. Words stay in the edge docks of `core/layout.js`. In portrait, direct-touch mechanics use the strip the hidden corner controls leave free. |
| `tuning.js` | Every feel and timing value. |
| `sets/` | Pure set data. `layout` carries geometry shared by the Blender scripts and the views. |
| `view/` | Browser-only set views. `rig.js` fits framing and subject light to the posed skeleton and applies `bend()` adjustments; `garment.js` grows extra clothing from a body; `mirrors.js` holds the Lafayette reflections. |

## How beats talk to views

`begin(g, {...})` creates `g.awk`, a per-beat state object. Beats write to it and views only read it, so a view never affects the simulation. Views read it through `state(g)` in `view/kit.js`, which returns an empty object once the beat has ended. `g.awk.mood` sets subject lighting for the beat and `g.awk.lit` lights a subject outside framed shots.

`index.js` maps each set to its view and models. `models.awk303` dresses the shared `hotel` set for the opening and is attached as a temporary prop, so it is removed with the beat.

Dialogue that runs under play goes through `chatter()`, `aside()` or `bark()`, which queue lines and never cut one off. Meters given a `talk` handle pace themselves to the speech.

## Shared set `lafayette`

Room 1313 spans x −5..5, z −4..4 with a 4.2 m ceiling. Windows are on the north wall, the entry door is south at x = −3 and the side door is east at z = 1.

- Variants `''` and `night`: storm outside. The doors lead to a corridor with a stairwell (west) and an operations room (x 5.2..13.2). Rooms behind a shut door are not drawn.
- Variants `day` and `bricked`: room 1313 only. Both doorways are blocked just outside.
- `chair_a` is the west armchair facing east. `table1313` stands between the chairs.
- Prop `state`: `door` and `sidedoor` 0 shut to 1 open, `curtains` 0 drawn back to 1 closed, `mirror` 0 cracked to 1 healed.

## Other sets

`awk-street` has variants `day` (Metacortex frontage) and `lafayette` (rain). `awk-apartment` has `morning`. `awk-bridge` keeps a second, looping stretch of road at x = 200 for driving scenes.

## Development

```
node --test tests/the-matrix/awakening/*.test.mjs
node tests/the-matrix/tools/play.mjs awakening
node tests/the-matrix/tools/overlay.mjs awakening
node tests/the-matrix/awakening/live.mjs [all|chapter|chapter:beat,...] [--desk]   # real input in a browser
node tests/the-matrix/awakening/webkit.mjs        # iPhone in WebKit
tests/the-matrix/awakening/build.sh [set ...]     # rebuild models with Blender
node tests/the-matrix/awakening/shots.mjs tests/the-matrix/awakening/shots.json /tmp/shots [--size 390x844 --touch]
```

`shots.json` lists the framings used for review. Each entry names a chapter and beat and either a time (`at`) or a condition (`until`) followed by a delay (`after`).
