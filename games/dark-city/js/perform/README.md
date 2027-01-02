# perform

Body motion, contact, facial expression and speech. `js/cast/` builds the bodies; this folder moves them.

## Speech

Every voiced line has a track in `assets/perform/speech/<chapter>.bin`: phonemes force-aligned to the recording, stressed beats, phrases, effort and pitch, and a reading of the director's note. The stage passes `s.line` and the figure speaks from the track. Lines without a track fall back to the live `s.lips`, or to a rough track made from the text.

`perform.track(key)` returns `{ dur, segs, beats, phrases, ar, va, k, mood, tint, deliv, cues }` once the chapter is loaded. `speech.js` exports `sample`, `effort`, `pitch` and `beatAt` for reading one.

The mouth is driven in the fourteen Oculus visemes `PP FF TH DD kk CH SS nn RR aa E I O U`. Heads that lack them get a mix of `aa oh oo ee ff press`.

## Contact: `touch`

`touch(who, spec)` from `js/core/dsl.js`, or `touch` in a cast entry, says how a body meets the world. `touch(who)` lets go. Bodies ease in and out over `blend` seconds.

```js
touch('john', 'table')                                   // both hands on the table in front
touch('emma', { seat: 0.52 })                            // sit on a seat 0.52 m above the root
touch('john', { R: [1.2, 1.0, -3.4] })                   // right hand to a world point
touch('john', { R: 'emma:shoulder' })                    // a hand on someone
touch('karl', { seat: 'auto', hands: { on: 'table' }, L: false })
```

Shorthands: `seat table desk counter rail keys wheel glass`, and `off` to stop automatic fitting. A list of specs is merged.

| Field | Meaning |
| --- | --- |
| `seat` | Height of the seat above the root in metres, `'auto'` to measure it, or `{ h, y, fwd, side }` (`y` in world space). Feet stay on the floor. |
| `L`, `R`, `hands` | Where the left, right or both hands go. `false` frees one hand. |
| `feet` | `{ L: [x,y,z], R: [x,y,z] }`, or `false` to leave the legs as posed. |
| `shift` | `[x, y, z]` metres to move the whole body in its own frame. |
| `lean`, `side` | Radians of forward and sideways lean. Without `lean` the body leans as far as a reach needs. |
| `blend` | Seconds to ease in and out (0.4). |
| `auto` | `false` turns off automatic fitting for this body. |

A hand target is a world point `[x, y, z]`, an actor, thing or mark id, `'actor:part'`, a surface name, or an object:

| Field | Meaning |
| --- | --- |
| `at` | World point, id, Object3D, or `fn(fig, s)`. `local: true` reads `at` in the body's own frame (x to its left, y up, z ahead). `anchor` names an anchor of a prop. |
| `on` | `table rail wall wheel lap ground auto`: found in the built set. `h` and `d` state height and distance instead. |
| `who`, `part`, `side` | Another actor. Parts: `shoulder arm elbow hand wrist chest back cheek head brow neck waist knee hip`, or any bone. `shoulderL` picks a side. |
| `wheel` | `{ at, r, tilt, turn }` for a steering wheel. |
| `grip` | `flat rest grip fist point pinch keys open hold`. |
| `palm`, `fwd`, `elbow` | Directions in the body's frame (`world: true` for world). `mirror` flips x for the right hand. |
| `off`, `spread` | Offset in metres; half the gap between two hands sharing a target. |
| `play`, `amp` | Motion while touching: `keys type strum fret slide pluck tap drum wipe work`. |
| `snap` | Settle onto the nearest real surface. |
| `w`, `keep` | Strength 0..1; `keep` holds on through acts. |

## Files

- `index.js` `createPerform`, the per-scene driver the stage calls.
- `motion.js`, `face.js`, `contact.js` are mixed into `Figure` (`js/cast/figure.js`).
- `speech.js` tracks and coarticulated viseme curves. `rig.js` maps controls onto the shapes a head has.
- `surface.js` rays against the built set.
- `anim.js` clips, `held.js` grips, `ride.js` vehicles, `moods.js` expressions, `tuning.js`.

## Rebuilding and checking

```
sh tests/dark-city/perform/speech/setup.sh
cd tests/dark-city/perform/speech && python align.py && python build.py
node --test tests/dark-city/perform/perform.test.mjs
node tests/dark-city/perform/shoot.mjs /tmp/out specs.json [--clip]
```

`tests/dark-city/perform/dev.html?line=limbo/warning.1` plays a line in a plain studio.
