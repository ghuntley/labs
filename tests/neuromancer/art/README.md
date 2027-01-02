# Neuromancer art pipeline

Offline scripts that produce everything under `games/neuromancer/assets/` except the voices. The game itself needs no build step.

## Setup

Python 3.12 with `numpy scipy pillow numba opencv-python-headless xatlas mapbox-earcut`, Blender on `PATH` (or in `BLENDER`), Noto CJK fonts, and these native helpers in `$NM_LIB` (default `/tmp/v2`):

- Embree 4 unpacked in `embree/`, meshoptimizer 0.22 in `meshoptimizer-0.22/`, then `world/build.sh`.
- Intel Open Image Denoise 2 unpacked in `oidn/`.

Downloads go to `$NM_SRC` (default `/tmp/src`). Intermediates go to `$NM_WORK` (`/tmp/w`) and `$NM_CAST` (`/tmp/cast`).

## World (`world/`)

`sets/*.py` describe each place and each length of track. `arch.py`, `furn.py`, `city.py` and `more.py` are the building blocks, `lib_*.py` the library of props, plants and craft, `tex.py` and `gentex*.py` the surfaces, and `art.py` the pictures, signs and decals. `art.py` reads generated source sheets `nm-*.jpg` from `$NM_GEN` (default `$NM_SRC/gen`), which are not kept in the repository.

```
python3 tex.py            # fetch and prepare surfaces
python3 shared.py         # grime, window interiors, skies and Earth
python3 coursetex.py      # masks for the course shaders
python3 prep.py           # fetch and prepare props (optional)
python3 build.py -k       # models that move through the courses
python3 build.py          # every set and variant; or `build.py chat loft:night`
python3 credits.py        # refresh the source lists in CREDITS.txt
```

`build.py -f` bakes quickly for previews and `-n` only checks that sets author cleanly. `build.py` writes `js/gfx/world/index.js`. `bake.cpp` path traces direct and bounced light into lightmaps, vertex samples and an irradiance volume.

## Cast (`cast/`)

`roster.py` dresses each figure from Rocketbox avatars using `fig.py` and `gear.py`.

```
python3 fetch.py /tmp/src
blender -b --python extract.py --
python3 build.py [names...]
python3 anim.py           # base clips from games/inception plus Rocketbox motion capture
node ../../voice/export.mjs > /tmp/cast/lines.json
python3 lips.py           # needs torch, torchaudio, cmudict, num2words and ffmpeg
```

## Other

`blender -b --python models.py` builds the hand-held props in `assets/models/hero.bin`. `python3 env.py <cache>` makes the small environment maps that light them.

## Working on another machine

`sh tests/neuromancer/art/setup.sh [seed.tar.gz] [generated-art.zip]` installs the tools. `python3 world/seed.py seed.tar.gz` packs the cached pieces and picture summaries, so single sets can be rebuilt elsewhere without disturbing shared pieces. A changed shared piece invalidates the baked light of every set that uses it, so add new pieces under new names.

`tests/neuromancer/bench/` holds fixed comparison shots (`shoot.mjs`, `cast.mjs`) and tools to compare them (`compare.py`, `metrics.py`).
