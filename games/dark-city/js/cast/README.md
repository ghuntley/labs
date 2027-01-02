# cast

Characters, costumes, faces and animation. Implements the `cast` interface in the shared contract.

```js
const cast = await createCast(R, { props });   // props optional: an existing prop library for held things
const fig = await cast.create('john', { hero: true });
```

## Cast

- `preload(ids)`, `create(id, { hero, seed, state, shadows, hairColor, ghost, imply })`, `crowd(n, o)`, `trim(keep)`, `dispose()`.
- `has(id)`, `ids()`: who has been built. Every id in `CAST` is, along with the passers-by `folk1`–`folk8`. Unknown ids fall back to a relative or a passer-by of the right height.
- `hero` keeps full detail at any distance. On the `low` tier only three others do at a time, the nearest and whoever speaks (`lodBudget` in `tuning.js`). `imply: false` stops poses from supplying their own props.
- `useProps(props)`: take held things from this library. Without it a private one is made on first use.
- `light({ rim, fill, glow })`: rim and fill on figures under the plain renderer, and the colour of the tuning glow.
- Unused characters are released automatically when the next scene preloads.

## Figure

- `root`, `height`, `id`, `state`, `update(dt, s)`, `act(name, { rate, hold })`, `duration(name)`, `bone(name, out)`, `attach(slot, obj)`, `hold(id, slot)`, `teleport()`, `dispose()`.
- `stop()` releases a held act. `busy` is true while an act plays. `bones` and `B` expose the skeleton.
- `bone` also knows `mouth`, `eyes` and every skeleton bone (`upperChest`, `footL`, ...). `head` is between the eyes.
- Slots: `handR` (default), `handL`, `head`, `mouth`, `chest`, `back`, `hips`, or a bone name.
- Held things follow the frames of the prop library and settle to suit the pose: papers turn to the reader, a receiver meets the ear, a broom passes through both hands, a shotgun rests across a sitter's lap.
- With empty hands, `holdPhone`, `read`, `write`, `smoke`, `drink` and `sweep` supply a phone, papers, a pencil, a cigarette, a cup and a broom, and `write` a notebook for the other hand.
- `s` also takes `rate` (pose playback speed). `wind` may be a number or a world vector.
- `fade` runs from 0 (solid) to 1 (gone). Partway, a figure becomes a faint, pale presence that thins toward the feet. The hero fades plainly, as when the camera crowds in, unless created with `ghost: true`.

## Conventions

- `sit*`, `sleepSlump`, `playPiano`, `row`: root on the floor under the seat, seat at 0.45 m.
- `lie*`: on the back along Z, centred on the root, head toward -Z.
- `hang`: the ledge is 1.8 m above and 0.25 m ahead of the root.
- `tread`, `swim`: the water surface is 1.1 m above the root.
- `carried`: shares the root of the figure in `carryBody`, and stays carried while that root moves or the body sleeps. On the move, `carryBody` walks with the `carry` gait.
- `playAccordion` stands. With an accordion in hand, `overlay: 'playAccordion'` over any seated pose, or `sitDrive`, plays it on the lap (`sitAccordion`).
- `embrace`: two figures embracing within 0.9 m of each other step in to meet.
- `hostage`: whoever stands idle or talking within 0.9 m behind, facing the same way with a knife in hand, steps up, holds the shoulder and lays the blade before the throat. Any other pose lets go.
- `sing` moves the mouth through held notes.
- A sitter whose root lies under a seat of a vehicle (`userData.kind` and `seats`) beside it in the scene rides in it: feet on the floor, coat tucked in, head under the roof, hands on the wheel or the oars. `s.ride = false` turns this off.
- `knockdown`, `fallBack`, `collapse` hold their last frame unless `hold: false`. A fall flows on into a `lie*` pose, and any other change of pose gets the figure up again.
- An act done seated, kneeling, lying, afloat or on the move keeps to the upper body.
- Extra poses: `idle3 sadIdle proud angryIdle still stoop elder sit2 kneel2 sleepStand2 sleepCounter talkAlien`. Extra gaits: `jog stroll`.

## Crowds

`crowd(n, { area, paths, seed, kind, still, pose, wet, wind, exact })`. `area` is `[x0, z0, x1, z1]`. With `paths`, people keep to them. `kind` is `street night day rich club work police strangers bath children`, a cast id or a list of ids. `still` is the share standing about. `update(dt, { frozen, wet, wind })`; `figures` lists the members, which may also be placed and updated one by one.

## Files

`kit.js` loading and the shared garment atlas, `build.js` assembly, `shade.js` materials, `anim.js` clips, `figure.js` behaviour, `moods.js` faces, `held.js` grips, `ride.js` vehicles, `crowd.js`, `tuning.js`.

## Rebuilding and checking

Scripts are in `tests/dark-city/cast/art/`. They need Python with numpy, scipy, Pillow, numba and fast-simplification, and Blender. Sources go to `$DC_SRC` (`/tmp/src`), caches to `$DC_WORK` (`/tmp/work`).

```
python fetch.py
blender -b --python extract_rb.py -- /tmp/src
python build.py                 # or: python build.py wear only=m_overcoat
python anims.py [clip...]
```

`roster.py` says who is who and what they wear. `wardrobe.py` lists garments made with `tailor.py`, `garb.py`, `cut.py`, `skin.py` and `hats.py`. `face.py` and `head.py` make faces, `coif.py` and `hair.py` hair, `anims.py` and `poise.py` motion.

- `node --test tests/dark-city/cast/cast.test.mjs`
- `tests/dark-city/cast/dev.html?ids=john,emma&pose=sit` shows any character, pose, act or mood. `?sheet=cast&view=bust` lays out a contact sheet.
- `node tests/dark-city/cast/shots.mjs /tmp/out 'ids=john&view=face'` renders stills.
- `Q=low node tests/dark-city/cast/cost.mjs` measures draw calls, triangles, CPU time and memory in crowded scenes of the game.
