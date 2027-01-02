# Voices

Built with Fish Audio. Every line of narration and dialogue in `../story/*.txt` carries a direction such as `{wry}` or `{angry3 loud}`.

- `cast.py` describes each character's voice and the respellings used for invented names.
- `moods.py` turns each emotion, intensity and modifier into a spoken direction and the change in arousal and valence a listener should hear.
- `setup.sh` installs the studio: [audio.cpp](https://github.com/0xShug0/audio.cpp), [Fish Audio Drama 3](https://huggingface.co/fishaudio/drama-3) in the [pruned 4-bit build](https://huggingface.co/ps-naman/drama-3-en-hi-gguf) of its V2 checkpoint, and the listeners. `CAST=1` fetches Qwen3-TTS VoiceDesign instead.
- `queue_lines.py` writes casting and recording jobs. Lines that carry feeling are read two or three ways. Forceful lines are also read without their exclamation marks and with the voice held down, because the model tends to overplay them.
- `choose.py` picks one audition per character, favouring voices that differ from those they share scenes with.
- `studio.py` records queued batches one take at a time. The shipped recordings were made by `batch.py` and `hear.py`, which drive a modified audio.cpp that performs many takes at once; that build is not kept here. Any number of machines may share one queue folder. A `STOP` file ends them all.
- `listen.py` measures each take for the right words, naturalness, likeness to the reference voice and the intended feeling. `judge.py` weighs those measures and decides when a line needs another take.
- `pick.py` gathers every take, sets aside any that drop a word or stop mid-sound, and keeps the best of each line. Given a phase name it queues the weak ones again.
- `master.py` trims, gently hurries drawn-out takes, levels, applies character effects and packs one file per chapter.

```sh
Q=/tmp/vox; mkdir -p $Q/jobs $Q/out $Q/refs $Q/batch $Q/done
node tests/howling-dark/compile.mjs $Q/lines.json
cd tests/howling-dark/voice
python3 queue_lines.py again $Q a-cast1
CAST=1 STUDIO_IDLE=20 bash setup.sh $Q 0
/tmp/s/env/bin/python choose.py $Q $Q/lines.json --write
python3 queue_lines.py batch $Q b1 $Q/lines.json
STUDIO_IDLE=60 bash setup.sh $Q 0
/tmp/s/env/bin/python pick.py $Q $Q/lines.json $Q
/tmp/s/env/bin/python master.py $Q/lines.json $Q $Q
cd ../../.. && node tests/howling-dark/compile.mjs && node tests/howling-dark/stamp.mjs
```

Batches run in name order. Line ids hash speaker, direction and text, so editing a line only requires recording that line. `refs.json` holds the brief and seed behind each character's reference voice. The clips themselves are not kept in the repository.
