# Performance pipeline

Builds `games/blindsight/assets/act/` and reviews `games/blindsight/js/gfx/act/`.

## Lip sync and cues
1. `python align.py [part parts]` force-aligns every voiced line (torch, torchaudio, num2words, numpy, ffmpeg). Cache: `$ACT_WORK/align`.
2. `python lips.py` writes `lips<N>.bin` per chapter: visemes, loudness, cues, mood and flags (numpy, scipy, cmudict, num2words).

## Motion
Sources go to `$ACT_SRC` (default `/tmp/act/src`).
1. `python3 fetch.py` downloads the takes named in `clips.py`.
2. `blender -b --python dump_fbx.py -- $ACT_SRC/rbd 16 $ACT_SRC/rbref/*.fbx $ACT_SRC/rb/*.fbx`
3. `python3 retarget.py` moves every take onto the canonical rig.
4. `python build.py [--sheet out.jpg regex]` cuts, loops and packs `motion.bin`, and marks gesture strokes in talking takes.
   `python sticks.py out.jpg c:79_73 ...` previews raw takes.

## Runtime
| File | Role |
| --- | --- |
| `index.js` | Hooks into the game; per-scene circumstances and alarming scenes |
| `tuning.js` | Every tuning value |
| `persona.js` | Bearing, habits and expressiveness of each character |
| `actor.js` | Clip choice, blending, gaze, foot planting, business |
| `gestures.js` | Gesture vocabulary and the plan of gestures per line |
| `face.js`, `speech.js` | Expressions, blinks, coarticulated visemes |
| `hands.js`, `poses.js`, `skel.js` | IK contact, authored poses, skeleton |
| `director.js`, `probe.js` | Conversation framing and ray casts against the set |

## Review
- `node --test tests/blindsight/act/act.test.mjs`
- `node tests/blindsight/act/shoot.mjs out.jpg '[{"who":"ike","line":"Maybe the bloodsucker","view":"face","strip":6,"gap":0.2}]'`
  Other view keys: `pose seat air speed heard mood clip move as table lean busy face noblink vis scene`.
- `node tests/blindsight/act/inspect.mjs [regex] [--list file] [--js expr]` reports framing and performer state in the game.
- `node tests/blindsight/bench/bench.mjs out --list tests/blindsight/act/shots.json`
- In the game, `?nodirect` turns off framing and `?nolegacy` leaves bodies cast has not replaced alone.
