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
| `tuning.js` | `MT`, the feel values and on/off switches. |
| `meta.js` | Clip timing overrides. Empty: durations and contact times are those in `CLIPS`. |

## How it works

Takes are stored in the same pose vector the keyed clips write (`beasts/rt/pose.js`), plus a head-relative hand position. At runtime `fit` remaps hands toward each body's midline, keeps them outside deep chests and places hands that touch the head against that head.

Each replacement runs the keyed clip first, so faces, jaw, ears and tails carry over, then either replaces the body or adds captured motion on top. Idles keep each character's posture. Every figure gets its own take, phase and rate from its seed, so capture stays deterministic.

Gaits blend walk, run and sprint by speed, mixed with a stylised take per character. Stance feet travel at exactly ground speed.

Changes of stance and interrupted clips blend inertially: the offset from the last pose decays along a quintic curve, the head first and the hands last. Blends into strikes finish before contact. Sprung lean and captured follow-through give starts and stops weight. Feet are held in world space while planted and step one at a time when a stance changes or the body turns.

Speech picks a take by emotion and speaker and retimes it so gesture strokes land on the beats in `speaking.track`. `speaking.lips` adds accents. Nearby listeners react, and a speaker's body keeps the mood of the last line for several seconds. Poses outside `GESTURE_OK` get head and torso acting through `HOOKS.pose`.

## API

```js
const M = V.cast.motion;
M.enable(false);            // back to keyed animation
M.tune.on.listen = false;   // switch one system off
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
node tests/shrek-the-third/motion/soak.mjs [chapter ...]
node tests/shrek-the-third/motion/studio.mjs --cast shrek --clips cheer,jab --both /tmp/a.jpg
node tests/shrek-the-third/motion/studio.mjs --cast fiona --say angry,happy --both /tmp/b.jpg
node tests/shrek-the-third/motion/studio.mjs --cast artie --speed 1.8,5 --both /tmp/c.jpg
```
