# Score, ambience and effects

Everything `js/core/cues.js` promises under `MUSIC`, `AMBIENCE` and `SFX` is built here and played by `js/audio/`.

| File | Purpose |
|---|---|
| `score.py` | The twenty original cues. Each is a seamless loop at the tempo `js/play/tuning.js` expects. |
| `band.py` | Notation, instruments and the mixer. Parts marked `layer=1` go to a second file that comes in at high intensity. |
| `dsp.py` | Filters, envelopes, reverb, compression and MP3 output. |
| `render.py` | Renders cues to `assets/music/<name>.mp3` and `<name>-hi.mp3`. |
| `effects.py` | Cuts and layers recorded effects, synthesises the rest, and builds the ambience loops `assets/sfx/amb-<name>.mp3`. |
| `fetch.py`, `sources.json` | The CC0 recordings from Freesound that the effects use, with author, title and id. |
| `manifest.py` | Writes `js/audio/tracks.js` from `tracks.json`. |
| `audio.test.mjs`, `browser.mjs` | Checks in Node and in Chrome. |

## Building

Needs `ffmpeg`, `fluidsynth`, and Python with `numpy scipy numba soundfile`.

```sh
mkdir -p /tmp/au
curl -L -o /tmp/au/gu.sf2 https://raw.githubusercontent.com/mrbumpy409/GeneralUser-GS/main/GeneralUser-GS.sf2
cd tests/trainspotting/audio
python render.py [cue ...]          # REUSE=1 re-encodes the last render
python fetch.py get /tmp/au
python effects.py [name ...]        # amb-<name> for one bed
python manifest.py
```

Loops carry half a second of themselves at each end and start at 0.5 s. An effect with several variants keeps them end to end in one file, and `CUTS` in `tracks.js` says where each sits.

## Checking

```sh
node --test tests/trainspotting/audio/audio.test.mjs
CHROME=/path/to/chrome NODE_PATH=/tmp/pw/node_modules node tests/trainspotting/audio/browser.mjs
```

Mix levels and timings are in `js/audio/tuning.js`.

On phones (`?lean` forces this anywhere) `js/audio/lean.js` keeps two decoded cues and one bed, decodes only the common effects up front, and decodes the rest when a scene or game names them or they are first played.
