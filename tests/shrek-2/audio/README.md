# Building the audio for Shrek 2

Everything ships as Ogg Opus in `games/shrek-2/assets/audio/`. Needs ffmpeg, node and the Python environment that `voice/kit/studio.sh` installs.

```
bash voice/kit/studio.sh --install          # /tmp/studio/env/bin/python and the voice models
PY=/tmp/studio/env/bin/python
```

## Voices (`voice/`)

The queue is a folder holding `kit/`, `refs/`, `jobs/` and `out/`. Any number of machines can record from it with `bash QUEUE/kit/studio.sh QUEUE NAME`.

1. Cast: `STUDIO_DESIGN=1 bash voice/kit/studio.sh --install`, `bash voice/zonos.sh &`, then `$PY voice/choose.py again WORK` and `$PY voice/choose.py pick WORK QUEUE --write`. `audition.py` and `choose.py shape` design new voices from `cast.py`.
2. Direct: `$PY voice/direct.py LINES QUEUE` turns exported lines (`tools/lines.mjs`) into jobs keyed by content. Rerun it after edits; only changed lines are queued.
3. Record: `bash QUEUE/kit/studio.sh QUEUE w0`. Takes are judged on words, speaker similarity, naturalness and feeling (`kit/judge.py`).
4. Review: `$PY voice/review.py QUEUE --bad --again r1 --limit 80` queues fresh readings for weak lines.
5. Master: `$PY voice/master.py LINES QUEUE`. This also builds the lip sync tracks.

## Lip sync

`bash voice/lips.sh [chapter ...]` rebuilds every track from the shipped voices alone. It fetches CMUdict and a phoneme recogniser into `/tmp/lips` on first use and needs no recording queue. `voice/lexicon.py` holds pronunciations, `voice/align.py` the forced alignment and `voice/lips.py` the timing, emphasis and file format. `node lipsheet.mjs out.jpg chapter/line ...` draws tracks over their waveform.

## Music (`music/`)

`bash music/setup.sh`, `$PY music/check.py`, `$PY music/render.py [cue ...] [--again]`. Tunes are in `themes.py`, arrangements in `cues.py`.

## Effects and ambience (`sfx/`)

`$PY voice/efforts.py QUEUE /tmp/sfx/efforts`, then `$PY sfx/build.py`. `sfx/sources.json` pins the CC0 recordings; `fetch.py search` and `pick.py` choose new ones.

## Finish

`node survey.mjs` (after chapters change) and `python3 manifest.py`.

Tests: `node --test tests/shrek-2/audio/audio.test.mjs` and `node tests/shrek-2/audio/browser.mjs [chapter]`.
