# Eisenhorn voices

Built with Fish Audio. Narration and dialogue are performed offline by [Fish Audio Drama 3](https://huggingface.co/fishaudio/drama-3), a speech model that takes acting direction in plain words. It runs here as the compressed [drama3-small](https://huggingface.co/pentacoxian-dev/drama3-small-GGUF) edition under the [Fish Audio Community License](https://huggingface.co/fishaudio/drama-3/blob/main/LICENSE), which allows non-commercial use and asks for the "Built with Fish Audio" credit.

Each character's voice was designed from a written description with [VoxCPM2](https://huggingface.co/openbmb/VoxCPM2) (Apache 2.0) and stored as one fixed [ZONOS3-Mini](https://github.com/Zyphra/ZONOS3-Mini) (Apache 2.0) speaker embedding. ZONOS3-Mini records a ten-second reference reading for each character, and Drama 3 performs every line in that voice, so a character sounds the same in every chapter. No real person's voice was cloned.

## Files

| File | Purpose |
| --- | --- |
| `script.mjs` | Collects every spoken line (`core/lines.js`), splits quoted speech out of narration and applies the directions. `--afar` writes `core/afar.js`, the speakers heard but not seen. |
| `direct-*.txt` | One hand-written direction per line, in the order `node script.mjs --list` prints. |
| `direct.py` | How each of the 40 directions is put to Drama 3, and what a good take of it should measure. |
| `design.py` | Descriptions of the 80 designed voices. |
| `candidates.py`, `audition.py` | Generate candidate voices, measure them and choose a distinct cast into `voices.json`. |
| `cast.py` | Maps each speaker to a voice. Smaller parts share a bank of voices, reshaped by age, pitch, accent and texture. |
| `zonos.py` | Measures each voice into `calibration.json` and records the reference readings. |
| `speak.py` | Spells out numbers and respells invented names. |
| `drama.py` | Client for the Drama 3 server. |
| `bake.py`, `judge.py` | Perform each line, listen to the take, retake it when needed and pack the result. |
| `fx.py` | Mastering, character effects (vox, daemons, machines, telepathy) and MP3 encoding. |

## Directing a line

```
# x01
@0 grave tell tell weary resolve wry grave
@1 doubt fear tell grave dread dread~mind ask resolve cmd tense
```

A token is `[Speaker:]mood[+|-][~effect]`. `+` and `-` strengthen or soften it. `a/b` directs the segments of a line that mixes narration and speech, and `a|b` turns the delivery partway through. `E` is Eisenhorn and `N` the narrator. Effects: `vox`, `mind`, `ghost`, `machine`.

## How takes are chosen

`bake.py render` gives Drama 3 the line with a director's note such as `[grief-stricken, voice breaking]`, restated at later sentences of a long line. Narration gets a storyteller's version of the same note.

Every take is then checked: the words with Parakeet speech recognition, naturalness with UTMOS, identity with a WeSpeaker voiceprint, pitch with Praat, arousal and valence with audEERING's wav2vec2 model and the emotion heard with emotion2vec+. A take that is too flat is retaken with a stronger note, one that overshoots or stops sounding like the character with a softer one, and one whose words are unclear with a plainer one. Acted dialogue and the most dramatic narration always get two readings, and the better one is kept.

`bake.py pack` writes `games/eisenhorn/assets/voice/<chapter>.bin`: a JSON cue table followed by mono MP3 clips at about 30 kbit/s. The game loads one chapter at a time.

## Rebuilding

```bash
export WORK=/tmp/tts/work ZONOS=/tmp/tts/ZONOS3-Mini TOOLS=/tmp/tts
mkdir -p $WORK $TOOLS/asr
pip install numpy scipy soundfile requests sherpa-onnx onnxruntime praat-parselmouth transformers torch safetensors huggingface_hub
curl -L https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-nemo-parakeet_tdt_ctc_110m-en-36000-int8.tar.bz2 | tar xj -C $TOOLS/asr --strip-components=1
curl -L -o $TOOLS/utmos.onnx https://huggingface.co/OpenVoiceOS-Model-Exports/utmos-onnx/resolve/main/utmos22_strong.onnx
curl -L -o $TOOLS/spk.onnx https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/wespeaker_en_voxceleb_resnet34_LM.onnx
curl -L -o $TOOLS/e2v.onnx https://huggingface.co/Voldorn/emotion2vec-plus-large-onnx/resolve/main/emotion2vec_plus_large.onnx
```

Reference readings come from ZONOS3-Mini:

```bash
git clone --recurse-submodules https://github.com/Zyphra/ZONOS3-Mini $ZONOS
cd $ZONOS/servers/ggml
cmake -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build --target zonos3-server spk-encoder-cli
for f in backbone-ptq-edit zac-keep2 spk-encoder; do hf download Zyphra/ZONOS3-Mini gguf/$f.gguf --local-dir .; done
./build/zonos3-server gguf/backbone-ptq-edit.gguf --cpu --port 1919 --batch 8 \
  --laci-heads en_gb=../../assets/laci_heads/zonos3_mini_heads.json --tts-default-voices-dir ../../assets/default_voices &

cd tests/eisenhorn/voice
python zonos.py calibrate   # only after changing voices.json or cast.py
python zonos.py refs        # writes $WORK/refs/<speaker>.wav
```

The lines themselves come from Drama 3, served by [audio.cpp](https://github.com/0xShug0/audio.cpp) v0.9.10-preview or later. It needs about 16 GB of memory and, on four CPU cores, takes about six seconds per second of speech.

```bash
curl -L https://github.com/0xShug0/audio.cpp/releases/download/v0.9.10-preview/audio-v0.9.10-preview-bin-ubuntu-x64-cpu.tar.gz | tar xz -C $TOOLS
hf download pentacoxian-dev/drama3-small-GGUF drama3-small-IQ3_XXS.gguf --local-dir $TOOLS
python drama.py $TOOLS/audiocpp_server $TOOLS/drama3-small-IQ3_XXS.gguf &

node script.mjs $WORK/script.json
python bake.py render [x01 ...] # resumes; takes stay in $WORK/takes
python bake.py pack             # needs ffmpeg with libmp3lame and rubberband
node ../stamp.mjs
```

To design new voices, serve VoxCPM2 with audio.cpp as `audiocpp_server --model voxcpm2-q8_0.gguf --family voxcpm2 --model-id vox --task tts --port 8123`, then run `python candidates.py cands.json 3 Name` and `python audition.py cands.json`.
