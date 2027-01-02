# Voice generator

Renders every spoken line of Stormlight with a synthetic cast and packs the result into `games/stormlight/voice/<chapter>.slv`.

| File | Purpose |
|---|---|
| `direction/` | Emotion, intensity and delivery for each line, chosen line by line in context ([format](direction/README.md)) |
| `cast.txt`, `pool.txt` | Descriptions of the main cast and of the shared voices for minor roles |
| `voices.json` | The chosen reference for each of 261 voices and which voice plays each of 522 roles |
| `plan.py`, `text.py` | Split lines between speakers, clean and respell the text |
| `direct.py` | Turn direction into a prompt for Fish Audio Drama 3 and a target for judging takes |
| `jobs.py`, `studio/` | Queue the work; workers render, listen and retake |
| `collect.py`, `assemble.py`, `finish.py` | Keep the best takes, finish them and pack Opus at 16 kbps |

## Running it

Rendering needs Linux machines with Intel AMX and about 16 GB of memory. One machine renders roughly 40 minutes of speech an hour.

```sh
W=/tmp/voice; mkdir -p $W
node tests/stormlight/voice/export.mjs > $W/script.json
cd tests/stormlight/voice
python3 plan.py $W
./design.sh $W                                   # reference clips from Qwen3-TTS VoiceDesign
studio/build.sh $W/audio.cpp                     # batched decoder
mkdir -p $W/queue/kit && cp studio/run.sh $W/queue/kit/ && $W/queue/kit/run.sh setup --install
EAR=/tmp/st/m /tmp/st/env/bin/python setup.py $W $W/audio.cpp/build/bin/audiocpp_server
python3 jobs.py $W m --defer                     # or --only wok-003,wok-005
$W/queue/kit/run.sh w1                           # on each machine sharing $W/queue; touch $W/queue/STOP to end
python3 collect.py $W
/tmp/st/env/bin/python assemble.py $W ../../../games/stormlight/voice
```

## How takes are made and chosen

`studio/audio.cpp.patch` adds batched decoding to the [AMX fork of audio.cpp](https://github.com/amx-community/audio.cpp) (Apache 2.0, see `studio/LICENSE-audio.cpp`), so twenty lines advance together. For emotions the model tends to overplay, and for shouts and whispers, each step blends the directed prompt with a plainer one.

Every take is transcribed and measured for speaker match, naturalness, arousal and valence. A take with wrong words, the wrong voice or poor quality is redone with gentler, stronger or plainer direction. A usable take that lands far from its intended energy gets one more try. Oaths and the strongest lines of the leads get two takes from the start; `--star` renders six and keeps them all.

The listening models (Parakeet, WeSpeaker, UTMOS22, audEERING wav2vec2) only choose takes. None of them ships with the game.
