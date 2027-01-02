# Voices

Built with Fish Audio. Every line declared in `js/acts/*/lines/` is performed offline by [Fish Audio Drama 3](https://huggingface.co/fishaudio/drama-3) in its [pruned 4-bit build](https://huggingface.co/ps-naman/drama-3-en-hi-gguf), through [audio.cpp](https://github.com/0xShug0/audio.cpp). Clips ship one pack per chapter in `assets/voice/<chapter>.bin`; `js/audio/voice.js` reads them.

## The cast

- `cast.py` describes each speaker's voice.
- `choose.py` casts them. Voices invented from text alone came out without a Scottish accent, so each voice is a new blend of two timbres from the [CSTR VCTK corpus](https://doi.org/10.7488/ds/2645) (CC BY 4.0, fetched by `vctk.py`) and adult Scottish speakers in Common Voice 17 (CC0, fetched by `sources.py`). [ZONOS3-Mini](https://github.com/Zyphra/ZONOS3-Mini) blends and reshapes them through `engine.py`. Andreas was designed from his description with Qwen3-TTS VoiceDesign. Candidates are judged on how Drama 3 performs them, and speakers who share scenes are kept apart.
- `refs/` holds the chosen reference clip for each voice and what the judge expects of it. `tommyill` is Tommy from `withdrawal` onward. Keep these to record later edits in the same voices.

## Recording

| File | Purpose |
|---|---|
| `say.py` | Writes out numbers, money and abbreviations and respells Scots words and place names. |
| `direct.py` | Directs each line from its mood, the speaker's manner, the scene (`SCENES`) and whether it is narration. Single lines can be directed by hand in `notes.txt`. |
| `record.py` | Queues lines, gathers and re-judges takes, and queues retakes for weak ones. |
| `studio.sh`, `kit/run.sh` | Install the studio in `/tmp/dr` and serve a queue. Any number of machines may share one queue folder. |
| `kit/batch.py` | Performs queued takes. The shipped recordings came from a modified audio.cpp that performs many takes at once; that build is not kept here. Without it (`D3SRV`), stock audio.cpp performs one take at a time. |
| `kit/listen.py`, `kit/hear.py`, `kit/accent.py` | Measure each take: words, likeness to the voice, naturalness, arousal, valence, emotion, pitch and accent. `kit/manner.py` is used only in casting. |
| `kit/judge.py` | Weighs those measures and decides when a line needs another take. |
| `tend.py` | Does the queueing, retaking and packing by itself while workers run. |
| `pack.py` | Trims, levels, treats narration, phones, televisions and distant voices, and writes the packs and `js/audio/voiced.js`. |

Exclamation marks and heated directions push the model up an octave, so loud lines are read without them and held down. A take that comes out flat is followed by a stronger reading.

## Recording edited lines

A recording is identified by its speaker, words and direction, so only changed lines are recorded again.

```sh
node tests/trainspotting/export-lines.mjs --out /tmp/lines
cd tests/trainspotting/voice
export LINES=/tmp/lines Q=/tmp/voice-queue PY=/tmp/dr/tenv/bin/python
bash studio.sh
$PY record.py install $Q
$PY record.py queue $Q chase fives
STUDIO_IDLE=60 bash kit/run.sh start me $Q && bash kit/run.sh wait 86400
$PY record.py report $Q
$PY record.py again $Q chase fives      # then serve the queue once more
$PY pack.py $Q chase fives
node ../stamp.mjs
node --test voice.test.mjs
```

`pack.py` rebuilds a whole chapter, so keep the queue folder or record the whole chapter again. `record.py status $Q` shows progress and any line refused for its content.
