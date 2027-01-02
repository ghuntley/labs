# Performance

Lip sync, facial acting, motion and body contact for `games/trainspotting/js/cast/`.

```
node --test tests/trainspotting/move/*.test.mjs
```

## Lip sync

`align.py` force-aligns every recorded line with a phoneme recogniser and writes `assets/move/<chapter>.bin`.
`js/cast/move/track.js` turns those tracks into coarticulated mouth shapes; `js/cast/face.js` mixes them with expression,
gaze and blinks. Lines without a track fall back to the loudness of the audio or to shapes guessed from the text.

```
pip install torch transformers cmudict num2words praat-parselmouth scipy
python align.py manifest [QUEUE]     # lines.jsonl
python align.py build [chapter ...]
```

## Reviewing

- `studio.mjs` films staged performances in the browser; `strips.py` lays the frames out.
- `scenes.mjs` stages the contact cases; `sketch.py` draws them without a browser.
- `rig.mjs` runs the animator headless.
- `review.py` writes the fixed review jobs for `studio.mjs`; `gauge.mjs` measures the lips of the new heads.
