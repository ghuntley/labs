# Building the audio

Everything in `games/shrek/assets/audio/` is made here. The Python tools run in the studio environment that `voice/kit/setup.sh` installs under `/tmp/hv` (CPU only, about 20 GB).

```sh
bash voice/kit/setup.sh
PY=/tmp/hv/env/bin/python
```

## Voices

```sh
node ../tools/lines.mjs /tmp/lines                 # export the dialogue
mkdir -p /tmp/q && cp -r voice/kit voice/run.sh /tmp/q/
HV_CAST=1 bash voice/kit/setup.sh
$PY voice/casting.py again /tmp/cast /tmp/q/refs   # design the cast again from voice/cast.json
$PY voice/produce.py plan /tmp/q /tmp/lines        # queue every line not yet recorded
bash /tmp/q/run.sh me                              # record; any number of machines can join one shared queue
$PY voice/produce.py review /tmp/q /tmp/lines --bad
$PY voice/produce.py retake /tmp/q /tmp/lines --round 1
$PY voice/sing.py /tmp/q/refs /tmp/lines           # sung lines
$PY voice/pack.py /tmp/q /tmp/lines                # master and write voice/<chapter>.mp3
```

Recordings are keyed by a hash of voice, words and direction, so after an edit `plan` queues only what changed, and `pack.py` keeps the shipped clip of every unchanged line it has no recording for.

| File | Role |
| --- | --- |
| `voice/cast.py` | Descriptions of each voice and which speaker uses which. |
| `voice/casting.py` | Designs candidate voices and chooses among them. `cast.json` records the choice. |
| `voice/direction.py` | Turns `mood`, `power`, `dir` and `stress` into acting directions and takes. |
| `voice/kit/studio.py` | The queue worker. |
| `voice/kit/ears.py`, `judge.py` | Measure each take and choose the best. |
| `voice/songs.py`, `sing.py` | Melodies and backing for sung lines, and the singer. |
| `voice/master.py`, `pack.py` | Mastering, effects and packing. |
| `voice/track.py`, `lips.py` | Speech tracks: phonemes aligned to each recording, stress, loudness and pitch. `lips.py` holds the dictionary and the aligner the singer uses. |
| `voice/mfa.py`, `mfa.sh` | Optional second aligner that sharpens phoneme boundaries. Run `sh voice/mfa.sh` once before packing. |
| `voice/calibrate.py`, `bounds.json` | Measures boundary accuracy against reference alignments and fits where boundaries fall. |

`voice/picks.json`, if present, overrides single lines: `{"chapter/id": {"say": prompt, "take": "phase:i", "heard": [accepted spellings], "again": round}}`.

## Music

```sh
$PY music/fetch.py        # instrument samples into /tmp/snd
$PY music/check.py        # bars, tempos and harmony
$PY music/render.py [cue ...]
$PY music/measure.py
```

Cues are written in `music/cues.py`. Keep tempos in step with `games/shrek/audio/cues.js`.

## Sound effects and ambience

```sh
$PY sfx/fetch.py --chosen   # the CC0 recordings listed in sfx/sources.json
$PY sfx/build.py --wav /tmp/w/sfx
$PY sfx/measure.py /tmp/w/sfx
$PY credits.py
```

`sfx/catalog.py` describes each recorded sound and `sfx/synth.py` makes the rest. To choose recordings afresh, run `sfx/fetch.py [name]` and then `sfx/find.py [name]`. Roars in Shrek's own voice come from `voice/produce.py roars QUEUE LINES`; copy `QUEUE/out/b02y-roars/*.zip` to `/tmp/w/roars` before building.

## Checks

```sh
node --test audio.test.mjs          # FULL=1 also demands every line and cue
node browser.mjs [--all] [--phone]  # the mixer in Chrome, measured on each bus
node ingame.mjs [chapter] [scene]   # sound and lip sync in the real game
node listen.mjs [chapter|all]       # plays chapters headless and reports what would be heard
$PY verify.py /tmp/lines [--sample 200] [--reels DIR]
```

`manifest.py` rewrites `games/shrek/audio/manifest.js`; the builders call it themselves.
