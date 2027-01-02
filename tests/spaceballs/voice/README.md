# Voices

Built with Fish Audio. Every line in `../script/*.txt` carries a direction such as `(dry)` or `(outrage: covering instantly)`. The finished clips ship in `games/spaceballs/assets/voice/<chapter>.mp3`, one pack per chapter plus `common.mp3` for the director and other shared barks. `games/spaceballs/js/lines/voice.js` indexes them.

- `cast.py` describes each character's voice. All 38 are original synthetic voices designed from written descriptions. None is cloned from an actor.
- `audition.py` writes casting jobs and `choose.py` picks one audition per character: close to the wanted pitch and age, clean, and unlike the others. `chosen.json` records the seed and any pitch shift in semitones behind each shipped voice.
- `direct.py` turns each line into recording jobs with a spoken direction, respellings for invented names, and the change in arousal and valence a listener should hear. Punchlines and heated lines get at least two takes. Exclamation marks push the model very high, so heated lines are mostly read without them, and the most excitable voices are directed a notch down. Lines spoken together get companion takes from the other speakers. `--again` queues fresh readings for lines whose best take failed, sounded rough or missed its feeling.
- `kit/run.sh` installs the studio and serves a queue folder. Any number of machines may share one. A `STOP` file ends them all and `STOP.<name>` ends one.
- `kit/audition.py` designs reference voices with Qwen3-TTS VoiceDesign. `kit/batch.py` performs the lines with [Fish Audio Drama 3](https://huggingface.co/fishaudio/drama-3) in its [pruned 4-bit build](https://huggingface.co/ps-naman/drama-3-en-hi-gguf) through [audio.cpp](https://github.com/0xShug0/audio.cpp). The shipped recordings came from a modified audio.cpp that performs many takes at once. That build is not kept here; without it, stock audio.cpp performs one take at a time.
- `kit/listen.py` and `kit/hear.py` measure each take: words (Parakeet TDT 0.6B), likeness to the reference (WeSpeaker ResNet34), naturalness (UTMOS22), arousal and valence (wav2vec2 MSP-Podcast), emotion (emotion2vec+) and pitch. `kit/judge.py` weighs those and decides when a line needs another take.
- `collect.py` gathers the best take of every line.
- `master.py` trims and levels, nudges dawdling takes up to a tenth quicker, layers group lines, adds the visor, viewscreen, intercom, bullhorn, echo and droid treatments, encodes MP3 and writes the packs. It also records the prompt and seed of each shipped take in `takes.jsonl`.

## Recording again

```sh
Q=/tmp/sb-voice; mkdir -p $Q/cast $Q/batch
node tests/spaceballs/tools/compile.mjs --lines $Q/lines.json
cd tests/spaceballs/voice
python3 audition.py $Q/cast/a.json chosen
CAST=1 bash kit/run.sh start $Q a && bash kit/run.sh wait
/tmp/studio/env/bin/python choose.py $Q chosen && touch $Q/CASTDONE
python3 direct.py $Q/lines.json $Q/batch --least 1
STUDIO_IDLE=60 bash kit/run.sh start $Q a && bash kit/run.sh wait 86400
python3 collect.py $Q $Q/lines.json $Q/takes
python3 direct.py $Q/lines.json $Q/batch --again $Q/takes/best.json --refs $Q/refs/refs.json --phase c --salt 1
# serve the queue and collect once more, then with numpy, scipy, soundfile, pyloudnorm and ffmpeg:
python master.py $Q/lines.json $Q/takes
node ../tools/stamp.mjs
```

A line's key hashes its voice and text, so editing a line invalidates only that clip, and `../voice.test.mjs` fails until it is replaced. The reference clips are not kept in the repository. A voice designed again on other hardware may differ slightly, so keep `refs/` if you have it.

## Lip sync

`lips.py` force-aligns every shipped clip to the words performed (wav2vec2 through torchaudio), turns them into phonemes with the CMU dictionary and writes mouth shapes, loudness, pitch and stress to `games/spaceballs/assets/lips/`. `js/app/lips.js` reads them. Rerun it after remastering:

```sh
mkdir -p /tmp/lips && node tests/spaceballs/tools/compile.mjs --lines /tmp/lips/lines.json
python tests/spaceballs/voice/lips.py /tmp/lips
```
