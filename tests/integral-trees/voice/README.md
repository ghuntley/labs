# Voices

Every line of narration and dialogue, every hidden record and every skirmish call has a recording in `games/integral-trees/assets/voice/`. `chN.bin` holds one chapter's clips (`chwar.bin` the calls) and `chN.json` maps each line's id to `[offset, bytes, seconds, loudness]`. `games/integral-trees/js/voice.js` reads them. A line's id is a hash of speaker and text, so editing a line makes `../voice.test.mjs` fail until it is recorded again.

- `cast.json`: one original synthetic voice per character, as a written description, a reference line and the age and pitch it should have. The CARM's voice is Kendy's, filtered.
- `moods.json`: the directions used in `../story/*.txt`, each with the shift in arousal and valence it should produce.
- `setup.sh`, `engine.py`: install and run audio.cpp with Qwen3-TTS VoiceDesign and a compressed Fish Audio Drama 3 (Fish Audio Community License).
- `casting.py`: auditions several voices per character and casts the best fit that sounds unlike the others.
- `direct.py`: turns compiled lines into directed recording jobs.
- `studio.py`, `ears.py`: record takes and judge them on words heard, length, speaker identity, naturalness and feeling. A take that fails, or a big moment that lands flat, is recorded again with a revised direction.
- `collect.py`, `pack.py`: gather the best takes, master them and write the packs.

## Recording

```
Q=/tmp/it-voice; mkdir -p $Q/kit $Q/jobs; cp ears.py engine.py studio.py setup.sh $Q/kit/
bash $Q/kit/setup.sh $Q local &          # any number of machines may share one queue
P=/tmp/studio/env/bin/python
$P casting.py jobs $Q c                  # wait for the auditions
$P casting.py cast $Q
node ../story/compile.mjs $Q/lines.json
$P direct.py $Q/lines.json $Q b00        # --ch 3,4 or --only ids.txt --salt 1 for retakes
$P collect.py $Q $Q/takes                # once recording is done
$P pack.py $Q/lines.json $Q/takes        # needs ffmpeg
touch $Q/STOP
node ../stamp.mjs
```

On four CPU cores recording takes about ten seconds per second of speech and needs about 14 GB of memory. Keep `$Q/refs`: a voice designed again on other hardware may differ slightly.
