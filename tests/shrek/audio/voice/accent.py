#!/usr/bin/env python3
"""Guesses the accent of each audition, to help choose among candidates. Runs in its own environment:
  uv venv --python 3.11 /tmp/acc/env; uv pip install -p /tmp/acc/env/bin/python torch==2.5.1 torchaudio==2.5.1 speechbrain==1.0.3 'transformers<4.50' 'huggingface_hub<0.26' soundfile soxr
  /tmp/acc/env/bin/python accent.py DIR        writes DIR/accents.json {candidate: {accent: 0..1}}
CommonAccent ECAPA (English accents) and a WavLM classifier of European accents in English. Neither ships with the game."""
import glob, io, json, os, sys, tempfile, zipfile
import numpy as np, soundfile as sf, soxr, torch
from huggingface_hub import snapshot_download

torch.set_num_threads(int(os.environ.get('THREADS', 4)))
d = sys.argv[1]; out = d + '/accents.json'
home = os.environ.get('ACC_HOME', '/tmp/acc')
res = json.load(open(out)) if os.path.exists(out) else {}
EU = {'france': 'French', 'germany': 'German', 'italy': 'Italian'}
want = dict(a.split('=') for a in sys.argv[2:])   # voice=accent
todo = []
for f in sorted(glob.glob(d + '/cast/*.zip')):
    i = os.path.basename(f)[:-4]; v = i.rsplit('_', 1)[0]
    if i not in res and v in want: todo.append((i, v, f))
if not todo: sys.exit()
from speechbrain.inference.classifiers import EncoderClassifier
ec = EncoderClassifier.from_hparams(source='Jzuluaga/accent-id-commonaccent_ecapa', savedir=home + '/sb')
eu = None
if any(want[v] in EU for _, v, _ in todo):
    p = snapshot_download('camillebrl/european_accent_in_english_classification', local_dir=home + '/eu'); sys.path.insert(0, p)
    from modeling_accent import AccentClassifier, predict
    from safetensors.torch import load_file
    cfg = json.load(open(p + '/config.json')); eu = AccentClassifier(len(cfg['labels']), cfg['margin'], cfg['scale'], cfg['labels'])
    eu.load_state_dict(load_file(p + '/model.safetensors')); eu.eval()
for i, v, f in todo:
    with zipfile.ZipFile(f) as z: x, sr = sf.read(io.BytesIO(z.read('takes.flac')), dtype='float32')
    x = soxr.resample(x, sr, 16000).astype(np.float32)
    o = ec.classify_batch(torch.from_numpy(x)[None])[0][0]
    pr = torch.softmax(o * 15, -1).numpy()
    r = {ec.hparams.label_encoder.decode_ndim(k): round(float(pr[k]), 3) for k in range(len(pr))}
    if want[v] in EU:
        with tempfile.NamedTemporaryFile(suffix='.wav') as t:
            sf.write(t.name, x, 16000); e = predict(t.name, eu)['probs']
        r.update({k: round(float(e.get(n, 0)), 3) for k, n in EU.items()})
    res[i] = r
    print(i, sorted(r.items(), key=lambda q: -q[1])[:3], flush=True)
json.dump(res, open(out, 'w'))
