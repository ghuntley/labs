# Animation pipeline

```
node --test tests/the-matrix/anim/*.test.mjs       # from the repo root; needs nothing else
```

Rebuilding the library, from this directory:

```
export MX_SRC=/tmp/mx/src
python3 fetch.py                                   # download sources
blender -b --python dump_fbx.py -- $MX_SRC/rbd 14 $MX_SRC/rbref/*.fbx $MX_SRC/rb/*.fbx
python3 retarget.py                                # needs numpy, scipy
python3 retarget_pm.py                             # Project Motion clips
node build.mjs [clip,prefix*,group]                # writes assets/anim/*.mxa and anim/clips.gen.js
```

## Performed motion

`clips/` holds the first-release definitions. `build.mjs` builds them once as guides (cached in `$MX_SRC/guide`), and the entries in `perf/` replace them with captured or generated motion fitted to the same duration, travel, end poses and contact points. `sources/frozen.json` keeps the released gameplay metadata.

- `lib/perform.mjs`: `perf(name, spec)` replaces a clip and `add2(name, group, meta, spec)` adds one. A spec names a capture (`cap: '~am2_E3_CrossLeft@0.3:1.5'`, `~` mirrors) or describes generation (`gen`).
- `lib/fit.mjs` and `lib/family.mjs`: fitting, with `blow`, `impact`, `reel`, `over`, `fall`, `stance`, `attitude`, `gesture` and `shift` for families of clips. `beats` marks where gestures land in a conversational loop.
- `lib/stride.mjs`: cycles from long takes, styled gaits and distance-matched starts and stops.
- `gen/sources.mjs` adds every capture the build loaded to `sources/*.txt`.

New generated takes:

```
sh gen/setup.sh                                    # once; installs NVIDIA ARDY and Kimodo in $KIMODO (/tmp/kimodo)
$KIMODO/venv/bin/python gen/worker.py &            # serves the queue in $MX_SRC/gen/q
node gen/run.mjs queue [filter]                    # jobs described in perf/
node gen/run.mjs pool gen/pool.txt                 # unconstrained takes
node gen/run.mjs pick [filter]                     # keep the best sample of each
node gen/run.mjs take hit_face=P_face.6            # or choose one
```

Chosen takes live in `gen/takes.mxa` with their prompts in `gen/takes.json`, so rebuilding needs no model.

## Lip sync

```
node lips/build.mjs                                # writes assets/anim/lips.mxl from lips/aligned.json.gz
```

To align new or changed recordings (needs ffmpeg):

```
export MX_LIPS=/tmp/mxlips
sh lips/setup.sh                                   # once; installs the wav2vec2 phoneme recogniser and the CMU dictionary
node ../tools/lines.mjs $MX_LIPS/lines
$MX_LIPS/venv/bin/python lips/align.py [chapter]   # only lines that are new or changed
node lips/build.mjs
```

`lips/align.py` lays each line's pronunciation over the recogniser's scores and keeps the timing, loudness and pitch of every phoneme. `lips/build.mjs` works out which words the voice leaned on, where phrases fall and where breaths and laughs sound between them.

## Reviewing

Reviewing (needs Chrome and `npm i --prefix /tmp/pw playwright-core`):

```
node compare.mjs /tmp/out.jpg c:jab k:P_face.2 m:am2_E1_JabLeft   # old against new, generated samples, captures
node sheet.mjs /tmp/out.jpg jab,cross --view side       # contact sheets; --pair, --at, --per, --src, --cast neo
node live.mjs /tmp/out.jpg stairs,finisher:finisher_b   # runtime scenes from preview/scenes.js; --cast, --at
node close.mjs /tmp/out.jpg neo/drink/glass_drink@1.2   # close-ups: cast/clip/prop/base/flags@seconds
node review.mjs /tmp/review [filter]                    # the standard review set
node faces.mjs /tmp/out.jpg red-pill/greet.3 --frame mouth --vs /tmp/old   # lip sync in close-up; --beats, --every, --hear
node faces.mjs /tmp/out.mp4 red-pill/greet.3            # the same as a video with the voice
```

The preview page lives in `preview/` and is not shipped. `--cast` uses whatever character models are in `games/the-matrix/cast`.

`lib/key.mjs` is the key-pose solver, `lib/motion.mjs` edits mocap, `lib/gait.mjs` builds cycles, `lib/weight.mjs` and `lib/feel.mjs` add secondary motion, and `clips/` defines every clip. `sources/used.json` records where each clip came from. `harness.mjs` runs the animator headless, alone or inside the real combat system. Set `PACE.list` (simulation steps per drawn frame, such as `[2]` for 30 fps) to try other frame rates.
