# Act 1: arrival

Chapters 1–10 (`prologue`, `honeymoon`, `homecoming`, `invitation`, `journey`, `arrival`, `dinner`, `godmother`, `deal`, `poison-apple`) and the shared stages `swamp`, `swamp-house`, `city`, `palace-front`, `fiona-room` and `tavern`.

## Layout

- `<chapter>.js`: scenes. `lines/<chapter>.js`: dialogue.
- `lib/`: pure simulation. `kit.js` staging and camera helpers (`aim` points an authored angle at one or more faces and lets the view settle it on them; `converse` does the same for its angles; `act` runs an effect as a move lands), `games.js` minigames, `hud.js` canvas cues, `tuning.js` feel values, `geo.js` and `road.js` routes, `models.js` model names.
- `stages/<id>.js`: collision, marks, props and lighting. Each header describes the layout. `stages/<id>.view.js` assembles the view.
- `art/`: browser-side helpers. `stage.js` scaffold and doors, `mat.js` material families, `geo.js` baked geometry, `land.js` terrain, water and ranges, `flora.js` vegetation (`woodland` for distant stands), `dress.js` signs, decals and glows, `roads.js`, `vista.js`, `kingdom.js`, `storybook.js`, `models.js`.

## Shared stages

Doors (`door`, `balcony_doors`, `frontdoor`, `backdoor`) take state 0 closed, 1 open and have no collision. A closed door swings aside while an actor passes unless `prop.data.manual` is set.

| Stage | Variants | Notes |
| --- | --- | --- |
| `swamp` | `day night` | Flat over x -16..15, z -10..26. Mud bath at (19.6, -0.7, -6.6). Hook `party`. |
| `swamp-house` | `day party night` | Seats 0.5, table 0.9, bed 0.6. `fishbowl` state 1 turns the fish over. Floor x -2.8..1.6, z 1..3.2 is clear. |
| `city` | `day evening night` | Carriageway \|x\|<7 clear from z=200 to -140. Solids tagged `gate` and `palm`. An actor taller than 10 m breaks the gate arch and topples palms and lamps. |
| `palace-front` | `day quiet gala night storm` | Nothing fixed in \|x\|<30, z -18..44. Gardens at \|x\| 34..58. |
| `fiona-room` | `day evening night morning` | Mattress 0.7, mantel 1.4, vanity 0.9, toy chest 0.8. `balcony_doors` starts open. |
| `tavern` | `night day` | Bar 1.1, tables 0.9. Open back-room window at (12, 1.6, 3.15). `frontdoor.data.hatch = 1` shows the doorman's eye. Hook `dark`. Call `g.light` with an outdoor preset outside. |

## Private stages

| Stage | Variants | Props and hooks |
| --- | --- | --- |
| `arr-book` | | `book`: 0 closed, 1..5 spreads |
| `arr-ride` | `forest snow desert` | |
| `arr-keep` | | `towerdoor` |
| `arr-chamber` | | `veil` (1 drawn) |
| `arr-cottage` | `dusk morning` | `door`; hook `title` |
| `arr-beach` | `day moon` | |
| `arr-glade` | | |
| `arr-road` | `country rain snow falls` | |
| `arr-cabin` | | hook `vista` |
| `arr-dining` | | `doors`, `kdoors`, `feast` (state > 0.25 shows the mess) |
| `arr-show` | | |
| `arr-royal` | | `doors` |
| `arr-sky` | | |
| `arr-coach` | `fly drive` | hooks `halt`, `menu(i)` |

## Models

`{ model: 'arr-<name>' }` for every name in `lib/models.js`. `onion` and `fairy` have turning wheels; seat offsets are in `SEATS` in `lib/kit.js`. `arr-crowd` wraps the shared crowd (`data: { n, kind, area, mood, face, follow, back, bias, wrap, more }`). `arr-sign` takes `data.text` and `data.sub`.

## Minigames

`strike crank charge steady catcher echo drive evade duel sneak herd carry fly nerve choose3` in `lib/games.js`. Each has a winning bot, works by touch and returns `{ won, score }`.

## Building and testing

```
npm i --prefix /tmp/gt @gltf-transform/cli
blender -b --python tests/shrek-2/arrival/build/build.py -- <stage|all>
python3 tests/shrek-2/arrival/build/painted.py
python3 tests/shrek-2/arrival/build/surfaces.py
blender -b --python tests/shrek-2/arrival/build/interiors.py && python3 tests/shrek-2/arrival/build/interiors.py pack
python3 tests/shrek-2/arrival/build/scanned.py
python3 tests/shrek-2/arrival/build/prints.py
python3 tests/shrek-2/arrival/build/scans.py
python3 tests/shrek-2/arrival/build/credits.py
node --test tests/shrek-2/arrival/*.test.mjs
node tests/shrek-2/arrival/input.mjs
node tests/shrek-2/arrival/shoot.mjs plan.json
```

`craft.py`, `town.py` and `castle.py` hold the richer building vocabulary. Geometry inside `k.fine()` is drawn on medium tiers and up, `k.coarse()` below. `pane` glazing shows a room from `tex/rooms.webp` through interior mapping; `cards` are baked leaf cards and `deco` heraldic cloth.

Interiors are furnished with `furnish.py`, and the movable story props live in `wares.py`. `scanned.py` turns CC0 scans into the interior surfaces, `prints.py` paints signs, posters and cask ends into one atlas, and `scans.py` simplifies CC0 props into the shared `atlas` family. Sources download on demand into `$ARR_CACHE` (default `/tmp/arr-src`); rerun `credits.py` after adding any. `k.alias` folds similar families together to save draw calls, and `AO['lights']` bakes shadowed pools of lamplight into vertex colours. `outdoors()` in `art/vista.js` relights geometry seen through a window.
