# Dungeon Crawler Carl audio

The scripts here bake everything in `games/dungeon-crawler-carl/assets/` that makes a sound. The game itself only plays the results.

## Voices

Every line of dialogue, narration, description, achievement, boss introduction and spoken reply is performed by an original synthetic cast.

| File | Purpose |
| --- | --- |
| `script.mjs` | Lists every line the game speaks. |
| `lines.json` | Barks, and moods for replies and feats earned in play. |
| `cast.py` | The cast: a description of each voice, the text of its reference clip and its effect chain. |
| `moods.py` | Delivery presets and how each lead colours them. |
| `direction.txt` | A mood for every line, keyed by `lineKey()` from `js/cues.js`. `a/b \| words` changes mood where `words` begin. |
| `notes.txt` | Bespoke direction for particular lines. |
| `spoken.py` | Spells out numbers, abbreviations and invented names. |
| `design.py`, `pick.py` | Queue candidate reference clips and choose a distinct cast from them. |
| `refs/` | The chosen reference clip of every voice, kept so that new lines sound like the old ones. |
| `perform.py` | Turns the directed script into jobs. |
| `studio.sh`, `studio.py`, `listen.py` | Install the studio, perform jobs, judge each take and keep the best. |
| `review.py` | Summarises progress and lists takes worth redoing. |
| `pack.py` | Masters the takes and writes one pack per chapter. |

Reference voices come from Qwen3-TTS 1.7B VoiceDesign. Lines are performed by Fish Audio Drama 3 (`drama3-small-IQ3_XXS`) through audio.cpp on the CPU. Each request opens with a style direction. The model follows the opening direction far better than one in the middle, so a line that turns sharply in feeling is performed in pieces and joined.

`listen.py` checks every take: the words (Parakeet), the speaker (ReDimNet2+), cleanliness (UTMOS) and feeling (dimensional arousal and valence, emotion2vec+). A take that fails is redone with another seed and then plainer direction. The strongest lines get at least two takes.

### Recording

Work happens in a shared `QUEUE` folder that any number of machines can serve.

```sh
Q=/path/to/queue W=/path/to/work G=../../../games/dungeon-crawler-carl
mkdir -p $Q/jobs $Q/kit $W && cp studio.sh studio.py listen.py $Q/kit/
bash studio.sh                                   # installs into /tmp/dcc-studio
PY=/tmp/dcc-studio/env/bin/python

mkdir -p $Q/refs && cp refs/refs.json $Q/refs/   # reuse the shipped cast
for f in refs/*.opus; do ffmpeg -v error -i $f -ar 24000 $Q/refs/$(basename $f .opus).wav; done
bash $Q/kit/studio.sh $Q 0 1 &                   # start a worker; more machines use 1, 2, ...

node script.mjs > $W/script.json
$PY perform.py $W $Q b-main --best 2             # --only 01,02  --who carl  --dry
$PY review.py $Q
$PY perform.py $W $Q c-again --again 1 --pick $($PY review.py $Q --ids)
touch $Q/STOP

uv pip install --python $PY pedalboard pyloudnorm
$PY pack.py $W $Q $G                             # needs ffmpeg with libopus
node ../stamp.mjs
```

To cast new voices, `touch $Q/DESIGN` before starting the worker, queue candidates with `$PY design.py $Q a-cast` and choose among them with `$PY pick.py $Q/out/a-cast $Q --work $W --keep` (or force a choice with `carl=2`).

Editing a line changes its key, so give the new key a direction and run `perform.py` again; only new lines are queued. `pack.py` keeps the best take of each line across all phases.

### Format

Each clip is a separate mono Ogg Opus stream at 28 kbit/s, laid end to end in `assets/voice/<chapter>.bin`. `js/voice.js` maps `lineKey(who, text)` to `[byteOffset, bytes, seconds]`. Feats and barks live in `common.bin`. The game fetches one chapter at a time and decodes clips as they are needed. Where the browser cannot decode Ogg Opus, `js/opus.js` loads a WebAssembly decoder.

## Music and effects

```sh
python music.py FluidR3_GM.sf2 work/music $G/assets     # fluidsynth, mido
python crowd.py kokoro-dir work/crowd                   # kokoro-onnx
python sfx.py work/crowd work/music work/sfx $G/assets $G/js/sounds.js
```
