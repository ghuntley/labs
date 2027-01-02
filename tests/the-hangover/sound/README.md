# Sound for The Hangover

- `music.py` composes the score and renders it with FluidSynth and the FluidR3_GM soundfont into `assets/sound/music/` and `js/sound/score.js`.
- `effects.py` builds effects, held sounds and ambience from the CC0 recordings in `sources.json` and from synthesis, and writes `assets/sound/fx.mp3`, `assets/sound/amb/`, `js/sound/bank.js` and `assets/sound/CREDITS.md`.
- `voice/` records the dialogue.

Both scripts need Python 3 with numpy and scipy, `ffmpeg` and `fluidsynth`.

## Voices

Every line is performed by a synthetic cast. Voices are invented from written descriptions; none is cloned from a real person.

| File | Purpose |
| --- | --- |
| `script.mjs` | Turns the chapters' lines and their `(mood, intensity, direction)` into parts. Ids follow the content, so only edited lines are recorded again. `fixes.json` overrides single lines. |
| `cast.json` | A description of each voice, its target pitch and traits, and the recipe of the voice that was cast. |
| `casting.py` | Queues candidates for Qwen3-TTS 1.7B VoiceDesign and picks one per character, keeping voices that share scenes apart. |
| `direct.py`, `speak.py` | Turn direction into prompts for Fish Audio Drama 3. |
| `setup.sh`, `studio.py` | Install the models and record queued jobs. Any number of machines can share one queue folder. |
| `ears.py`, `judge.py` | Listen to each take (Parakeet, ReDimNet2+, UTMOS22, VoiceCLAP), reject wrong words, wrong voices and poor audio, and prefer the take that carries the feeling. |
| `align.py` | Force-aligns each recording to its text (wav2vec2 CTC, CMU dictionary) and writes lip sync tracks: visemes, word times, stressed words and loudness. Read at runtime by `js/core/lips.js`. |
| `record.py`, `finish.py`, `pack.py` | Plan jobs, review, retake, level and write `assets/sound/voice/<chapter>.mp3` and `js/sound/voices.js`. |

```sh
cd tests/the-hangover/sound/voice
Q=/tmp/v; PY=/tmp/hv/env/bin/python; mkdir -p $Q
node script.mjs > $Q/script.json
bash setup.sh
$PY casting.py again $Q
bash setup.sh $Q me &
# wait for $Q/out/a0-again/
$PY casting.py pick $Q $Q/script.json
$PY record.py plan $Q $Q/script.json b1-main
# wait for $Q/out/b1-main/
$PY record.py review $Q $Q/script.json --bad
$PY record.py retake $Q $Q/script.json c1-again --round 1
touch $Q/STOP
$PY record.py finish $Q $Q/script.json $Q/parts
uv pip install -p $PY cmudict
$PY align.py $Q/script.json $Q/parts
$PY pack.py $Q/script.json $Q/parts
node ../../stamp.mjs
```

Drama 3 is used under the Fish Audio Community License for this non-commercial fan work. Keep the credit "Built with Fish Audio" in the game.
