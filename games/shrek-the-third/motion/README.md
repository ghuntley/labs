# motion

Captured animation, conversational acting, contact and crowds. `app/cast.js` installs this layer, which fills the hooks in `app/hooks.js`. Nothing here edits `beasts/`. If the bank fails to load, or a hook throws, figures fall back to the keyed animation. `?motion=0` turns the layer off for comparison.

## Files

| File | Purpose |
| --- | --- |
| `index.js` | Loads the bank and installs the hooks. `V.cast.motion` is what `install` returns. |
| `bank.js` | Decodes `assets/motion/clips.bin`, samples takes and fits them to a body. |
| `kit.js` | Per-figure state (`fig.mo`), channel groups, mixing helpers. |
| `casting.js` | Which takes each character or kind of body uses. |
| `clips.js` | Replacements for clips in `CLIPS`. |
| `loco.js` | Captured gaits with planted feet. |
| `blend.js` | Inertial blending, weight in starts, stops and turns, and planted feet. |
| `act.js` | Speech performances, listeners and lingering mood. |
| `frame.js` | Keeps faces near `actor.eye` and turned toward the lens in conversation, seated poses and framed shots. |
| `contact.js` | Hugs, kisses, handshakes and high fives between two characters. |
| `touch.js` | Carries, riders, seats, beds, walls, captives and two-handed grips. |
| `ik.js` | Limb placement on the solved skeleton and views of another body. |
| `body.js`, `shell.js` | Body shape: `fig.body` when the cast provides it, otherwise measured from the mesh, plus a finer torso outline. |
| `probe.js` | Finds visible walls and rails in the built set. |
| `tuning.js` | `MT`, the feel values and on/off switches. |
| `meta.js` | Clip timing overrides. Empty: durations and contact times are those in `CLIPS`. |

## How it works

Takes are stored in the same pose vector the keyed clips write (`beasts/rt/pose.js`), plus a head-relative hand position. At runtime `fit` remaps hands toward each body's midline, keeps them outside deep chests and places hands that touch the head against that head.

Each replacement runs the keyed clip first, so faces, jaw, ears and tails carry over, then either replaces the body or adds captured motion on top. Idles keep each character's posture. Every figure gets its own take, phase and rate from its seed, so capture stays deterministic.

Gaits blend walk, run and sprint by speed, mixed with a stylised take per character. Stance feet travel at exactly ground speed.

Changes of stance and interrupted clips blend inertially: the offset from the last pose decays along a quintic curve, the head first and the hands last. Blends into strikes finish before contact. Sprung lean and captured follow-through give starts and stops weight. Feet are held in world space while planted and step one at a time when a stance changes or the body turns.

Speech picks a take by emotion and speaker and retimes it so gesture strokes land on the beats in `speaking.track`. `speaking.lips` adds accents. Nearby listeners react, and a speaker's body keeps the mood of the last line for several seconds. Poses outside `GESTURE_OK` get head and torso acting through `HOOKS.pose`.

## Keeping faces in frame

Cameras aim at `actor.eye`, so `frame.js` holds the performed head near it. The anchor is where the keyed pose for the current stance puts the face, raised a little for bodies built low.

- **When.** Fully while a character speaks, listens, carries a mood, sits, or is the subject of a framed shot. Loosely for anyone else standing nearby. Never while walking, riding, lying or in contact with a partner.
- **Position.** Small movement passes through and larger movement eases toward a limit of about 4 cm down and 6 cm sideways for a 1.8 m person. Height lost at the hips is given back there; the rest eases the body's lean toward the anchor.
- **Direction.** The face may bow about 11° below its gaze and tip about 9° above it, with a few degrees more for sorrow and for grand speech. In a framed shot the head follows a steep gaze only part of the way, leans toward the lens and cannot stray far from it. The eyes take over part of what the head gives up. Stances built around a hung or lifted head, such as `idle_sad`, `hold_baby` and `sing`, keep more of it.
- **Gestures** get more room. Hands resting on the head follow it, and free gesturing hands keep out of the line to the face. Bows, pickups, strikes and falls are left alone. Idle fidgets wait while their owner is framed.
- `a.data.frame = false` exempts one actor and `MT.on.frame = false` switches it off.

Snow White's `roar` is an upright war cry with the arms flung wide (`warcry` in `casting.js`). Everyone else keeps the hunched bellow.

## Contact

Contact is automatic and purely visual. The simulated actor stays where the scene put it; the drawn body steps across and comes back.

- **Pairs.** When two nearby characters play `hug`, `kiss`, `handshake` or `high_five` together they find each other, step in and meet. Lips touch, palms meet and hands wrap round the other's torso. A much taller partner stoops. Seated neighbours high five with their near hands. A one-sided `hug` also works on an idle character standing close in front or beside, and on a four-legged creature that answers with `lick`, `hug` or `kiss`.
- **Carries and riders.** Carried characters rest on the carrier, whose hands hold them. The style follows the mount: across the arms (yaw near ±90° or `face: 'sleep'`), face to face (yaw near 180°), over a shoulder, overhead, cradled (`hold_baby`) or on the forearms. Riders sit astride the mount's barrel and hold the reins.
- **Seats and beds.** Seated hands rest on the lap and hovering feet settle. Lying bodies rest on the mattress with their limbs on it.
- **Walls.** `sneak_wall` presses back and palms to the wall behind. `lean` finds a wall or rail nearby. `push` puts palms on a broad, tall face ahead.
- **Captives.** A character in `tug` beside one in `struggle`, `bound` or `chained` takes hold of their arms.
- **Grips.** Both hands take the sides of a two-handed load, clear of the belly, and the second hand closes on long handles.

Left alone: standing characters in `mode: 'fixed'` or tilted, anyone with `data.contact = false`, hands driven by `a.ik`, and distant figures. Children and pupils are never paired for a kiss.

## API

```js
const M = V.cast.motion;
M.enable(false);            // back to keyed animation
M.tune.on.listen = false;   // switch one system off
M.tune.on.contact = false;  // no contact solving
M.tune.on.frame = false;    // heads may wander
M.partner(actor);           // { kind, mode, with } while in a pair
M.covered();                // clip names with captured motion
M.bank.clip('cheer0');      // a take: { d, l, h, b, ... }
```

## Rebuilding

```
python3 tests/shrek-the-third/motion/fetch.py
blender -b --python tests/shrek-the-third/motion/sample.py -- /tmp/mocap
python3 tests/shrek-the-third/motion/build.py
```

The catalogue of takes is `tests/shrek-the-third/motion/catalogue.py`.

## Reviewing and testing

```
node --test tests/shrek-the-third/motion/*.test.mjs
S3_HERO=1 node --test tests/shrek-the-third/motion/contact.test.mjs   # on hero models, where the cast has them
node tests/shrek-the-third/motion/soak.mjs [chapter ...]
node tests/shrek-the-third/motion/framing.mjs [--off] [--authored] [--hero] [chapter ...]   # face offset from actor.eye in every framed shot
node tests/shrek-the-third/motion/cost.mjs
node tests/shrek-the-third/motion/studio.mjs --cast shrek --clips cheer,jab --both /tmp/a.jpg
node tests/shrek-the-third/motion/studio.mjs --cast fiona --say angry,happy --both /tmp/b.jpg
node tests/shrek-the-third/motion/studio.mjs --cast artie --say sad --frame close --size 320x180 /tmp/e.jpg   # framed as in the game
node tests/shrek-the-third/motion/studio.mjs --cast artie --speed 1.8,5 --both /tmp/c.jpg
node tests/shrek-the-third/motion/studio.mjs tests/shrek-the-third/motion/review/pairs.json /tmp/d.jpg
```

`review/` holds the fixed comparison sheets. Rows marked "old" are keyed animation and rows marked "prev" have one system switched off.
