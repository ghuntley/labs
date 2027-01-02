# Voices for Hyperion

Every spoken line, question, reply and deduction is performed by a synthetic cast. Voices are invented from written descriptions; none is cloned from a real person.

| File | Purpose |
| --- | --- |
| `direction.txt` | Hand-written direction for each line: emotion, intensity 1–3, delivery and a note for the actor. |
| `script.mjs` | Joins the story and the direction into `script.json`. |
| `cast.json` | A description of each voice, drawn from the novel, its target pitch and traits, effects, and the recipe of the voice that was cast. |
| `casting.py` | Queues candidate voices for Qwen3-TTS 1.7B VoiceDesign and picks one per character, keeping voices that share scenes apart. |
| `direct.py` | Turns a line's direction into prompts for Fish Audio Drama 3 and into what a good take should measure like. |
| `speak.py` | Spells out numbers, abbreviations and stutters and respells invented names. |
| `setup.sh`, `studio.py` | Install the models and record queued jobs. Any number of machines can share one queue folder. |
| `ears.py` | Listens to a take: Parakeet TDT 0.6B v2 for the words, ReDimNet2+ for the voice, UTMOS22 for naturalness, VoiceCLAP with its attribute heads for feeling. |
| `judge.py` | Rejects wrong words, wrong voices, poor audio and odd timing, then prefers the take that carries the intended feeling. |
| `record.py` | Plans jobs, reviews the chosen takes, queues retakes and writes finished audio. `picks.json` holds hand-chosen takes and tolerances. |
| `finish.py` | Trims, levels and colours the chosen take. |
| `pack.py` | Writes `games/hyperion/assets/voice/<chapter>.mp3` and `games/hyperion/js/lines.js`. |
| `moods.mjs` | Writes each line's direction to `games/hyperion/js/moods.js`, which `js/acting.js` turns into expressions and gestures. |

The strongest lines get at least two takes. A take that misses its feeling is tried again with a plainer, stronger direction and then with a note relative to the best take so far (`[angrier versus previous]`).

## Rebuilding

Needs Linux x86-64 with 16 GB of RAM and about 16 GB of free disk, `curl` and `ffmpeg`. No GPU is used. `setup.sh` fetches pinned copies of audio.cpp and every model into `/tmp/hv` (or `$HV_HOME`).

```sh
cd tests/hyperion/voice
Q=/tmp/v; PY=/tmp/hv/env/bin/python; mkdir -p $Q
node script.mjs > $Q/script.json
bash setup.sh
$PY casting.py again $Q                  # or `casting.py jobs $Q $Q/script.json` to audition new voices
bash setup.sh $Q me &                    # one worker; start more on other machines with other names
# wait for $Q/out/a0-again/
$PY casting.py pick $Q $Q/script.json
$PY record.py plan $Q $Q/script.json b1-main      # --only REGEX for a few lines
# wait for $Q/out/b1-main/
$PY record.py review $Q $Q/script.json --bad
$PY record.py retake $Q $Q/script.json c1-again --round 1
touch $Q/STOP
$PY record.py finish $Q $Q/script.json $Q/parts
$PY pack.py $Q/script.json $Q/parts
node moods.mjs
node ../stamp.mjs
```

On four CPU cores one machine records about a fifth of real time, so the full script takes several machines a few hours. `$Q/parts/report.json` lists every chosen take.

Drama 3 is used under the Fish Audio Community License for this non-commercial fan work. Keep the credit "Built with Fish Audio" in the game.
