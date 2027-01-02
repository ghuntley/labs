# Voices

Every spoken line in the campaign has a clip in `games/neuromancer/assets/voice/NN.bin`, one pack per chapter, with clips in reading order so that playback can start before the whole pack has arrived. The format is described in `games/neuromancer/core/voice.js`.

- `cast.json`: one original synthetic voice per character, as a written description, a reference line and a seed. `alias` maps story speakers who share a voice.
- `script.jsonl`: one entry per clip with its chapter, key and scene. Each part names a voice, the directed prompt, a level offset in dB and an optional effect. A few notes are assembled from more than one voice.
- `export.mjs`: lists every spoken step with its key. Editing a line changes its key, and `voice.test.mjs` then fails until the clip is replaced.
- `render.py`: designs the reference voices and renders the lines, retrying a take that fails its checks.
- `judge.py`: transcript error (faster-whisper), speaker similarity (CAM++), naturalness (UTMOS) and prosody.
- `master.py`: trims, levels, applies effects, encodes MP3 and writes the packs.

## Re-rendering

Needs Python 3.11, ffmpeg, `audiocpp_server` from [audio.cpp](https://github.com/0xShug0/audio.cpp) v0.9.10 or later, and:

- `QWEN_GGUF`: `qwen3-tts-12hz-1.7b-voicedesign-q8_0.gguf` from `audio-cpp/audio.cpp-gguf`
- `DRAMA_GGUF`: `drama3-small-IQ3_XXS.gguf` from `pentacoxian-dev/drama3-small-GGUF` (Fish Audio Community License)
- `CAMPPLUS`: `campplus.onnx` from `inclusionAI/Ming-3.0-tts-0.5B`

```
pip install torch torchaudio "transformers<4.50" "numpy<2" faster-whisper praat-parselmouth soundfile jiwer pyloudnorm requests scipy num2words onnxruntime
python render.py cast /tmp/nm-voice
python render.py lines /tmp/nm-voice --part 0/8   # one process per machine or port
python master.py /tmp/nm-voice/takes
node ../stamp.mjs
```

On four CPU cores rendering takes about six seconds per second of speech. Keep the `refs` folder: a voice designed again on other hardware may differ slightly.

## How the shipped takes were chosen

About 1,300 takes were rendered for the 1,112 parts. Besides `judge.py`, a second listener checked each take with Parakeet TDT 0.6B (transcript), WeSpeaker ResNet34 (speaker similarity), and wav2vec2 MSP-Podcast and emotion2vec+ (arousal, valence and emotion). Lines whose words were misheard, whose voice drifted, or whose energy ran against the direction were rendered again with a revised direction, and the better take was kept. `script.jsonl` records the prompt and seed of the take that shipped.
