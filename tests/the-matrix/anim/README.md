# Animation pipeline

```
node --test tests/the-matrix/anim/anim.test.mjs    # from the repo root; needs nothing else
```

Rebuilding the library, from this directory:

```
export MX_SRC=/tmp/mx/src
python3 fetch.py                                   # download sources
blender -b --python dump_fbx.py -- $MX_SRC/rbd 14 $MX_SRC/rbref/*.fbx $MX_SRC/rb/*.fbx
python3 retarget.py                                # needs numpy, scipy
node build.mjs [clip,prefix*,group]                # writes assets/anim/*.mxa and anim/clips.gen.js
```

Reviewing (needs Chrome and `npm i --prefix /tmp/pw playwright-core`):

```
node sheet.mjs /tmp/out.jpg jab,cross --view side       # contact sheets; --pair, --at, --per, --src, --cast neo
node live.mjs /tmp/out.jpg stairs,finisher:finisher_b   # runtime scenes from preview/scenes.js; --cast, --at
node close.mjs /tmp/out.jpg neo/drink/glass_drink@1.2   # close-ups: cast/clip/prop/base/flags@seconds
node review.mjs /tmp/review [filter]                    # the standard review set
```

The preview page lives in `preview/` and is not shipped. `--cast` uses whatever character models are in `games/the-matrix/cast`.

`lib/key.mjs` is the key-pose solver, `lib/motion.mjs` edits mocap, `lib/gait.mjs` builds cycles, `lib/weight.mjs` and `lib/feel.mjs` add secondary motion, and `clips/` defines every clip. `sources/used.json` records where each clip came from. `harness.mjs` runs the animator headless, alone or inside the real combat system. Set `PACE.list` (simulation steps per drawn frame, such as `[2]` for 30 fps) to try other frame rates.
