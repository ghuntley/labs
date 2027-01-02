# morning

Chapters 7–11 (`wake-up`, `clues`, `cruiser`, `hospital`, `chapel`) and the tools both `friday` and `morning` are built with.

- `<chapter>.js` scenes, `lines/<chapter>.js` dialogue, `cards.js` painted evidence.
- `places.js` collision, marks and things. `view/<place>.js` builds each place in the browser.
- `tuning.js` holds the feel values (`FEEL`) for both acts.
- `cover.js` wraps `g.cam.frame` in every scene of both acts so that coverage avoids bystanders and nearby walls and keeps the listener at the edge of over-the-shoulder shots. Pass `angle` or `noclip` to keep an exact framing.

## Shared places

| Place | Notes |
| --- | --- |
| `villa` | `clean`, `evening`, `wrecked`, `night`. The last two add wreckage (`burntchair`, `emperor`, `pins`, `cardhouse`) and marks such as `tiger`, `baby`, `couch`. `frontdoor`, `closetdoor` and `bathdoor` open with `open`. |
| `corridor` | `villadoor` at z -8 and `liftdoors` at z 20. |
| `elevator` | `doors` opens onto the landing. |
| `forecourt` | `day`, `evening`, `night`, `mattress`. In `mattress`, `g.cue('lift', 1)` raises the mattress off the statue. |
| `strip` | Keep traffic within \|x\| < 12.5; palms and lamps stand beyond that. |

Own places: `mor-pool`, `mor-hospital`, `mor-chapel`, `mor-lot` (`g.cue('goat')` makes the goats hop).

## Staging kit (`kit.js`)

Pure simulation helpers.

- Cast: `crew(g, names, at, era, { baby, swap, spots })`, `pal`, `carry`, `extra`. Eras `day night rough late` set wardrobe and marks.
- Blocking: `stage(g, { who: mark }, face)`, `moveAll`, `gather`, `stay`, `at`, `facing`. A mark name wins over a body of the same name.
- Camera and talk: `shot` (`fit` keeps that many metres of width in view on narrow screens), `establish`, `scene`, `over`, `bg`, `react`, `seq`, `pickOne`.
- Things: `item`, `prop`, `take`, `door`.
- Cars: `load`, `unload`, `cruise`, `drive(g, car, points, { sec, speed, through, reverse })`, `carCam`, `carTalk`. `drive` treats the car's own id as the mark of that name.
- Flow: `open`, `dip`, `control`, `solo`, `paused`, `show`, `inspect`, `strain`, `hush`, `impact`.

## Architecture kit (`arch/`)

```js
import { place } from '../arch/kit.js';
export const build = place(async (k, ctx) => {
  k.room(k.m('plaster'), -4, -3, 4, 3, 3, { floor: k.m('parquet'), ceil: k.m('plaster'), doors: [{ side: 's', at: 0 }] });
  k.down(0, 2.8, 0);
  return { env: { ceiling: 3 } };
});
```

`kit.js` merges geometry per material. Materials: `k.m(surface, color, params)`, `k.mt` (tinted per vertex), `k.c(color, kind)`, `k.glow`, `k.glass`. Shapes: `box span cyl ball lathe torus ext slab tube rod grid quad floor pic piece`. Frames: `at`, `on(side, plane, along, fn)`. Building: `wall room glazing drape`. Dressing: `light down shaft decal clutter ao crowd tick object`. `k.crowd(n, o, spots)` pins extras to `[x, y, z, heading, clip]`. Repeats: `rep`. `k.cues` and `k.things` are returned to the view.

- `furn.js` furniture and fittings. `green.js` foliage. `house.js` house exteriors. `city.js` towers, skyline, mountains, terrain, streets.
- `art.js` painted signs and pictures in one atlas per place.
- `models.js` movable models: `mor-door`, `mor-liftdoors`, `mor-item`, `mor-box`, `mor-crane`, `fri-wedge`.

## Tools in `tests/the-hangover/morning/`

- `blender -b --python art/build_kit.py` rebuilds `assets/morning/kit.glb`.
- `node photos.mjs` re-renders `assets/morning/photos/`. It prints where the faces land in `wedding.webp`; keep the inspect spots in `chapel.js` in step.
- `node --test branches.test.mjs` plays alternate choices, extras and failures.
- `node --test views.test.mjs` builds every place headlessly.
- `node shots.mjs --scenes friday,morning out/` takes one frame per scene.
- `node check-lines.mjs <chapter>` checks dialogue.
