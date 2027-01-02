# Voices for The Forever War

Built with Fish Audio. Every line of dialogue, narration, radio chatter, exploration note and journal entry is performed offline and packed one file per chapter in `games/forever-war/assets/voice/`.

- **Casting.** [Qwen3-TTS 1.7B VoiceDesign](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign) (Apache 2.0) invents each character's voice from a written description in `cast.py`. Several auditions are recorded and the best fit for sex, age, pitch, pace and quality is kept, avoiding voices that sound like someone in the same scenes. That one clip is the reference for all of the character's lines.
- **Performance.** [Fish Audio Drama 3](https://huggingface.co/fishaudio/drama-3), in the compressed [drama3-small](https://huggingface.co/pentacoxian-dev/drama3-small-GGUF) form (Fish Audio Community License 1.0), speaks each line with its own direction from `direction.txt`.
- **Judging.** `ears.py` measures every take: words (Parakeet TDT 0.6B), identity (WeSpeaker), naturalness (UTMOS22), arousal and valence (audeering wav2vec2), emotion (emotion2vec+) and pitch. `studio.py` rejects takes with wrong words, the wrong voice or poor audio, and otherwise keeps the one that best lands the intended feeling. Emotional lines get several takes, and a take that misses is redone with a director's note such as "sadder versus previous".
- **Finishing.** `voice.py` joins parts, evens loudness, adds suit, radio or room treatment and encodes 48 kbit/s mono MP3.

Both speech models run on the CPU through [audio.cpp](https://github.com/0xShug0/audio.cpp). A worker needs about 16 GB of memory and 20 GB of disk, and takes roughly seven seconds per second of audio on four cores.

## Recording

```sh
Q=/path/to/queue; mkdir -p $Q/kit $Q/jobs
cp setup.sh ears.py engine.py studio.py $Q/kit/
bash $Q/kit/setup.sh                      # installs into /tmp/studio
PY=/tmp/studio/env/bin/python
node lines.mjs > $Q/lines.json
$PY voice.py audition $Q
bash $Q/kit/setup.sh $Q local &           # any number of workers may share a queue
$PY voice.py cast $Q                      # once the auditions are done
BUDGET=2 $PY voice.py record $Q b-rec     # only lines not yet queued
$PY voice.py report $Q
$PY voice.py retake $Q c-retake 150
$PY voice.py pack $Q ../../../games/forever-war/assets/voice
touch $Q/STOP
node ../stamp.mjs
```

Workers take batches in name order. Keep `$Q/refs` to record more lines in the same voices. After editing a line, add its new key to `direction.txt` and run `record` again. `tests/forever-war/voice.test.mjs` fails when a line has no direction, voice or recording.
