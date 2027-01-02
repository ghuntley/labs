# Voices

Every line of narration and dialogue, every loose page, every question and every combat call in `games/house-of-leaves/js/story/` is spoken. `js/lines.js` lists the lines and decides who says each one. A line carries its own direction:

```
Tom~radio: {tense: breaking up, worried} Navy... something's wrong up here.
```

`~radio` is how the voice arrives (radio, phone, tape, far, echo). `{tense: ...}` is the family of feeling and the note for the actor. `[sighs]` and `<emphasis>` shape the delivery. Only the words reach the screen.

- `casting.py`: one original voice per character, as a written description, an audition text and the seed of the candidate that was kept.
- `moods.py`: the families of feeling, with what to listen for and how loud each sits in the mix.
- `spoken.py`: turns a line into the directed prompt, with respellings and numbers.
- `produce.py`: queues auditions and lines, chooses the cast and reports on the takes.
- `studio.py`: a worker that records queued jobs and keeps the best take of each.
- `ear.py`: automatic listening. Parakeet TDT checks the words, WeSpeaker the speaker, UTMOS the naturalness, wav2vec2 MSP-Podcast and emotion2vec+ the feeling, and Praat the pitch.
- `pack.py`: trims, levels, applies effects, encodes 40 kbit/s MP3 and writes one pack per chapter to `assets/v/`. Pack 99 holds the combat calls.

A take that fails a check is recorded again. Lines with strong feeling get a second, more pointed reading when the first falls flat. `polish` asks again for takes that passed with a slipped word, a rough sound, a drifting voice or a missed feeling.

## Setup

`setup.sh` installs everything on Linux x86_64 under `$STUDIO` (default `/tmp/d3`): [audio.cpp](https://github.com/0xShug0/audio.cpp) v0.9.10, [Qwen3-TTS 12Hz 1.7B VoiceDesign](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign) (Apache 2.0), [drama3-small](https://huggingface.co/pentacoxian-dev/drama3-small-GGUF), a compressed derivative of [Fish Audio Drama 3](https://huggingface.co/fishaudio/drama-3) under the Fish Audio Community License, the listening models and a Python environment. Packing also needs ffmpeg. On four CPU cores recording takes about seven seconds per second of speech.

## Regenerate

```sh
bash setup.sh
PY=/tmp/d3/env/bin/python Q=/tmp/voices
node lines.mjs > lines.json
$PY produce.py recast $Q            # or `audition` to try several candidates
bash setup.sh $Q 0 1 &              # more workers can share the queue
# once the voices are recorded:
$PY produce.py choose $Q
$PY produce.py record $Q lines.json c-01
$PY produce.py report $Q lines.json
$PY produce.py polish $Q lines.json d-redo   # or `record $Q lines.json d-redo all redo` for failures only
touch $Q/STOP
$PY pack.py $Q lines.json ../../../games/house-of-leaves/assets/v
node ../stamp.mjs
```

`record` only queues lines that are new. An edited line gets a new id, and `voice.test.mjs` fails until its clip is packed. Keep `$Q/refs`: a voice designed again on other hardware may differ slightly.
