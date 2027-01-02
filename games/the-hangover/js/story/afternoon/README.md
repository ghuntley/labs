# afternoon

Chapters 12–17 (`jade`, `lockup`, `trunk`, `champ`, `tiger`, `footage`) and the kit that both the afternoon and homecoming acts are built on.

## Files

| File | Contents |
| --- | --- |
| `<chapter>.js`, `lines/<chapter>.js` | Chapter scripts and their dialogue. |
| `places.js` | Layouts: `outskirts` (shared), `aft-apartment`, `aft-station`, `aft-pool`, `aft-impound`, `aft-roadside`, `aft-mansion`. |
| `plan.js` | `plan({ rooms, props, ...def })` turns one description of a set into collision for the simulation and dressing for the view. |
| `kit.js` | Staging helpers used by every chapter of both acts. |
| `tuning.js` | `K`, the feel values for those helpers and their small games. |
| `cards.js` | Painted evidence for `inspect` and `g.card`. |
| `photos.js` | The hidden snapshots of both acts. |
| `views.js`, `view/` | One view per set, plus the shared builders `view/kit.js`, `view/parts.js` and `view/things.js`. |

## Staging (`kit.js`)

- Wardrobe by era: `crew(g, names, at, era, o)`, `pal(g, who, at, era)`, `castOf(era, ...who)`. Eras are `rough hurt robbed heist dawn found tux lost`.
- Blocking: `put`, `go`, `sit`, `stand`, `look`, `hold`, `release`, `lead`, `solo`, `P`. These resolve a string through `mark(g, t)`, which prefers the layout mark when a body has the same name.
- Camera: `cam`, `establish`, `frame(g, actor, kind, o)`. `frame` takes the same kinds as `g.cam.frame` and tries other angles when a wall or another person is in the way.
- Dialogue: `talk` (coverage, wrapping a cutscene if needed; `turn: false` stops speakers turning to face their listener), `over` (no camera), `bg`, `bark`, `ask`, `beat`.
- Vehicles: `car`, `aboard`, `board`, `alight`, `cruise`, `roll(g, c, points, o)` (always ends on its last point), `mount`, `carTalk`.
- Small games that never fail: `nerve` (keep a meter up), `scrub` (find moments on a tape), `alongside` (hold station), `slides` (flip through photos).

## Building sets (`view/kit.js`, `view/parts.js`)

`new Kit(ctx, seed)` collects static geometry per material and merges it. `k.done(api)` returns the place API.

- Materials: `k.m(surface, params)`, `k.vc(surface, color)` for many tints in one draw call, `k.glow`, `k.neon`, `k.sign`, `k.text`, `k.atlas`.
- Shapes: `box span cyl ball lathe torus tube rod beam ext slab quad grid disc floor`, with `k.at(x, y, z, ry, fn)` for transforms.
- Blender models: `await k.load(KIT)`, then `k.model(name, x, y, z, ry, scale, swap)` or `k.instances(name, list)`.
- Mouldings over `R.geo`: `trim ring frame panel drape column soft`.
- Light and life: `k.env light shaft decal strip scatter clutter crowd tick`.
- `k.dress(table)` calls a builder for every prop in the plan. `FURN` in `parts.js` covers common furniture; `shell` builds a room.

## Models

- `aft-door`: `data: { style: 'flat'|'white'|'station'|'dark'|'grand', double, num, swing }`. Follows `thing.open`.
- `aft-item`: a loose hand item. `data: { item, scale, lie, tilt }`.
- `aft-prop`: `data: { kind }`, one of `vetkit veil chiptower chart slate satchel`.

## outskirts

1.6 km heading north. Strip malls until the underpass at z -420..-520, then walled estates up to the gate at z -1640. Variants `night`, `day`, `dusk`. Keep traffic within |x| < 8.

## Rebuilding and checking

```
blender -b --python tests/the-hangover/afternoon/build_kit.py
node tests/the-hangover/afternoon/photos.mjs [ids|all] [tier]     # rerender snapshots
FULL=1 node --test tests/the-hangover/afternoon/branches.test.mjs  # alternate paths at full speed
node tests/the-hangover/afternoon/staging.mjs [chapters]           # blocked cameras, actors in furniture
node tests/the-hangover/afternoon/scenes.mjs [chapters] > list.json
node tests/the-hangover/afternoon/shots.mjs list.json outdir [tier] [WxH]
```
