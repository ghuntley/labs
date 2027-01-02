# Voices

Every briefing, line of dialogue, choice, outcome, log note and chapter summary is recorded ahead of time and packed per chapter in `games/the-martian/assets/v/`. `games/the-martian/story/voices.js` indexes the clips.

Built with Fish Audio. Lines are performed by [Fish Audio Drama 3](https://huggingface.co/fishaudio/drama-3) (the [drama-3-en-hi-gguf](https://huggingface.co/ps-naman/drama-3-en-hi-gguf) derivative of the October 2026 checkpoint, Fish Audio Community License) through [audio.cpp](https://github.com/0xShug0/audio.cpp). The model weights are not part of this repository.

| File | Purpose |
| --- | --- |
| `direction/*.txt` | Speaker and emotion for every line. The syntax is described in `direct.mjs`. |
| `direct.mjs` | Applies the direction to the story when `compile.mjs` runs. |
| `notes.txt` | Hand-written direction for key lines, with sighs, pauses, emphasis and optional strength. |
| `moods.py` | The direction given for each emotion, for characters and for the narrator, with the delivery it should produce and how far to follow it. |
| `cast.json` | One description per character, the chosen voice and its habitual manner. |
| `script.mjs` | Exports the recording script, including where each voice is heard (dry, room, helmet, radio). |
| `speak.py` | Spells out numbers, units and names. |
| `studio.sh`, `booth.py` | Install the models and run them on a CPU. |
| `casting.py` | Designs candidate voices from text with Qwen3-TTS VoiceDesign, ranks them and keeps the chosen references in `voices/`. |
| `plan.py` | Turns the script into recording jobs. |
| `record.py` | Records queued jobs one at a time. Several machines can share one queue folder. |
| `batch.py` | Records the same jobs many at a time. |
| `listen.py`, `judge.py`, `axes.json` | Measure a take and rate it. |
| `review.py` | Summarises what was recorded and queues retakes. |
| `master.py` | Trims, levels, adds room or radio colour, encodes and packs. |

## How a line is performed

Each character has one fixed reference clip, invented from a text description. No recording of a real person is used. Every line is sent with a written direction such as `[gleefully smug, triumphant]`, taken from `notes.txt` or from the line's emotion, intensity and the speaker's manner.

In moods the model tends to overplay, such as anger, urgency and joy, the direction is tempered: `batch.py` blends the directed prompt with the same words undirected, at the strength set in `moods.py` or in `notes.txt`. Hand-directed lines in the strongest moods are recorded twice.

`listen.py` transcribes each take and measures speaker similarity, predicted quality, pitch, pace, energy and feeling. `judge.py` rejects wrong words, a drifting voice, poor audio, odd lengths and clipped endings. A rejected take is tried again, and an overplayed one is tried more gently. `review.py` then finds lines whose delivery missed the intended feeling, compared with other lines in the same mood, and queues another take within a budget. The best take of each line is kept.

## Rebuilding

Needs a Linux x86-64 machine with 16 GB of memory and 25 GB of free disk, Node and ffmpeg. `record.py` takes several seconds per second of speech on four cores and follows every direction fully.

```sh
bash studio.sh
export VOICE_WORK=/tmp/voice; mkdir -p "$VOICE_WORK"; Q=$VOICE_WORK/queue
PY=/tmp/studio/env/bin/python
node script.mjs > "$VOICE_WORK/script.json"
$PY casting.py restore "$Q"
$PY plan.py "$VOICE_WORK/script.json" "$Q" main            # add 3,4 to limit chapters
STUDIO_IDLE=60 $PY record.py "$Q" local                    # resumable
$PY casting.py settle "$Q"
$PY review.py "$VOICE_WORK/script.json" "$Q" retake 15     # up to 15 minutes of retakes
STUDIO_IDLE=60 $PY record.py "$Q" local
$PY master.py "$VOICE_WORK/script.json" "$Q"
node ../stamp.mjs
```

The shipped recordings were made with `batch.py`, which needs a modified build of [amx-community/audio.cpp](https://github.com/amx-community/audio.cpp) at `$STUDIO/d3srv`. That build is not in this repository. It performs about twenty takes side by side on an AMX CPU and supports tempered direction. `studio.sh QUEUE NAME` uses `batch.py` when the build is present.

`tests/the-martian/voice.test.mjs` fails when the script has changed since the recordings were made.
