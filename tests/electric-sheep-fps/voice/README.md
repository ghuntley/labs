# Voices

Every line is performed offline and shipped as one MP3 pack per chapter. Run these from this folder with `/tmp/hv/env/bin/python`.

```
bash kit/setup.sh                                   # installs the studio, about 16 GB
mkdir -p Q/jobs Q/refs Q/out
node ../story/compile.mjs --lines lines.json
python castjobs.py queue Q                          # auditions for the voices in cast.py
bash kit/setup.sh Q w1                              # records them; create Q/STOP when done
python castjobs.py pick Q                           # one reference voice per part
python direct.py lines.json Q b1                    # directed jobs, optionally for some chapters (1-4)
bash kit/setup.sh Q w1                              # any number of workers may share Q
python retake.py Q e00                              # calmer retakes of weak lines
python pack.py Q lines.json                         # writes assets/voice/NN.bin and report.json
```

`cast.py` describes each voice. `direct.py` maps moods to directions and target feelings. `kit/ears.py` and `kit/judge.py` listen to each take and score it.
