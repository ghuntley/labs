# Voices for Children of Time

Every line of narration and dialogue is performed offline by [Fish Audio Drama 3](https://huggingface.co/fishaudio/drama-3) (Built with Fish Audio) and shipped as one pack per chapter in `games/children-of-time/voice/`.

| File | Contents |
| --- | --- |
| `direction.txt` | The mood and a performance direction for every spoken line. |
| `moods.py` | What each mood tends to measure: arousal, valence, pace, loudness. |
| `cast.py` | Which voice speaks each line, its channel effect and pronunciations. |
| `auditions.py` | The descriptions given to Qwen3-TTS VoiceDesign to invent the cast. |
| `cast.json`, `refs/` | The chosen reference clip for each of the 34 voices. All are synthetic. Those marked `shaped` were aged or adjusted with ZONOS3-Mini. |
| `script.mjs` | Joins the story and the direction. |
| `jobs.py` | Queues recording jobs, gathers takes and picks the best of each line. |
| `studio/` | The recorder (`studio.py`, `batch.py`) and the listeners that judge takes (`listen.py`, `judge.py`). |
| `master.py` | Trims, levels and treats the chosen takes and writes the packs. |

## Recording again

The studio needs about 20 GB of disk and 16 GB of memory, and runs on the CPU.

```sh
export WORK=/tmp/cot-voice QUEUE=/tmp/cot-voice/q
bash studio/setup.sh                                   # installs models and listeners
mkdir -p $QUEUE/kit && cp studio/* $QUEUE/kit/
python3 jobs.py prepare
python3 jobs.py queue a 2.3                            # a chapter, single ids such as 2.3_004, or everything
bash $QUEUE/kit/setup.sh $QUEUE w1 &                   # more workers can share QUEUE from other machines
python3 jobs.py gather && python3 jobs.py report
python3 jobs.py retake b 30                            # fresh takes for the weakest lines
touch $QUEUE/STOP
/tmp/studio/env/bin/python master.py 2.3
node ../stamp.mjs
```

Each line gets at least two takes, three for key lines, and more when none passes. `judge.py` rejects takes with wrong words, the wrong length, another speaker's voice or poor sound, and among the rest prefers the one closest to the intended feeling. `jobs.py` also marks down dropped words, strained pitch and sluggish narration. To force a take, map a line id to its path under `WORK` in `WORK/picks.json`. Lines without a new take keep the clip already shipped.

`studio.py` performs one take at a time. When a batched build of audio.cpp is placed at `QUEUE/engine/d3srv`, with the encoded references in `QUEUE/refs/codes.tar`, `batch.py` performs twenty at once. That build is not part of this repository.
