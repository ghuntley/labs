# Voices

Every spoken line has a clip in `games/adolescence-of-p1/assets/voice/chN.bin`, one pack per chapter with clips in reading order. `chN.json` maps each line's key to `[offset, bytes, seconds, loudness]`, where loudness is one letter per 1/25 s for lip sync. `js/audio.js` plays them.

- `cast.json`: one original synthetic voice per major character, as a written description and a reference line. `alias.json` maps speakers who share a voice; `pack.py` shifts borrowed voices slightly.
- `moods.json`: the direction, pace, level and expected feeling for each mood used in `../story/`.
- `casting.py` auditions and casts the voices. `direct.py` turns each line's mood and acting note into a recording job. Most lines are read two ways, and forceful ones are also read with the voice held down.
- `studio.py` records queued jobs one take at a time. The shipped recordings were made by `batch.py`, which drives a modified audio.cpp that performs many takes at once; that build is not kept here.
- `judge.py` measures transcript (Parakeet TDT 0.6B), speaker similarity (WeSpeaker ResNet34), naturalness (UTMOS) and feeling (wav2vec2 MSP-Podcast, emotion2vec+). `weigh.py` scores each take and decides when a line needs another.
- `retake.py` picks the best take of each line and queues retakes for lines that still fall short.
- `pack.py` trims, gently hurries drawn-out takes, levels, colours, encodes MP3 and writes the packs.

## Re-rendering

Needs Linux x86-64 and ffmpeg. `setup.sh` installs audio.cpp, Qwen3-TTS VoiceDesign and the pruned 4-bit build of Fish Audio Drama 3 (Fish Audio Community License) in `/tmp/wv`.

```
bash setup.sh && cp *.py /tmp/wv/
export PATH=/tmp/wv/env/bin:$PATH
Q=/tmp/p1-voice; mkdir -p $Q/jobs $Q/refs
node ../story/compile.mjs $Q/lines.json
python casting.py jobs $Q && P1_IDLE=0 python /tmp/wv/studio.py $Q 0 1
python casting.py cast $Q
python direct.py $Q/lines.json $Q c-1 1
P1_IDLE=0 python /tmp/wv/studio.py $Q 0 1
python retake.py $Q/lines.json $Q d-1 1 100
P1_IDLE=0 python /tmp/wv/studio.py $Q 0 1
python retake.py pick $Q/lines.json $Q $Q/takes
python pack.py $Q/lines.json $Q/takes
node ../stamp.mjs
```

`direct.py` also accepts chapter numbers, to record only part of the script. Several machines can share one queue folder.
