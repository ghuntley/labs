# Voices

Built with Fish Audio. Every spoken line in Cryptonomicon is performed ahead of time by [Fish Audio Drama 3](https://huggingface.co/fishaudio/drama-3) (the [drama3-small](https://huggingface.co/pentacoxian-dev/drama3-small-GGUF) build, Fish Audio Community License 1.0) on [audio.cpp](https://github.com/0xShug0/audio.cpp).

- `../story/script/*.txt` directs each page: a mood for the narration, the lines each character says, and an acting direction for every line. `barks.txt` holds reactions heard during operations.
- `cast.txt` describes one invented voice per character. [Qwen3-TTS VoiceDesign](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign) (Apache 2.0) turns each description into auditions. The older Enoch Root is derived from his younger voice.
- `moods.py` gives each mood its directions, pace, level and the shift in arousal and valence a good take should show.
- `speak.py` spells out numbers, codes and hard names.
- `direct.py` chooses the cast and writes recording jobs. `studio.py` records them and retakes misses. `listen.py` checks the words, the speaker, naturalness and feeling of each take; `ears.py` builds the [VoiceCLAP](https://huggingface.co/laion/voiceclap-commercial) listener (CC BY 4.0) that judges feeling, calibrated by `ears.json`. `pack.py` masters the takes and writes `assets/voice/*.bin` and `core/voicepacks.js`. Clips are bare Opus packets, decoded in the browser by a bundled libopus (`js/vendor/opus.js`) so that Safari and every other browser play them alike.

## Rebake

Needs a Linux x86_64 machine with 16 GB of memory, `curl`, `ffmpeg` and about 20 GB of disk. `Q` is any working folder; several machines can share one.

```sh
Q=/tmp/cn-queue; PY=/tmp/cn/env/bin/python
mkdir -p $Q/kit && cp setup.sh listen.py studio.py ears.py ears.json moods.py $Q/kit/
node ../compile.mjs && node cues.mjs > $Q/cues.json
bash $Q/kit/setup.sh

$PY direct.py cast $Q/cues.json $Q
bash $Q/kit/setup.sh $Q one &          # records whatever is queued until $Q/STOP exists
$PY direct.py pick $Q/cues.json $Q     # once casting is done
$PY direct.py age $Q/cues.json $Q
$PY direct.py pick $Q/cues.json $Q
$PY direct.py lines $Q/cues.json $Q c-lines
$PY direct.py again $Q/cues.json $Q c-again 70   # optional: fresh takes for the weakest dialogue (add `narr` for narration)
$PY direct.py fix $Q/cues.json $Q d-fix   # optional: fresh takes for lines that failed
touch $Q/STOP
$PY pack.py $Q/cues.json $Q /tmp/cn-enc
node ../stamp.mjs
```

`direct.py lines` takes an optional filter, such as `"ch < 5"`, to record part of the book first. Takes are keyed by speaker, mood and text, so editing one line and queueing another phase records only that line.

After rebaking, realign lip movement and refresh the line manifest:

```sh
node ../art/lips_export.mjs /tmp/lips && python ../art/lips.py /tmp/lips
node ../manifest.mjs && node ../stamp.mjs
```
