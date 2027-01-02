"""Judges one round of takes in a process of its own and stores each, trimmed, at 24 kHz."""
import json, os, sys
import numpy as np, soundfile as sf
import listen as L
from judge import judge

out = []
for e in json.load(open(sys.argv[1])):
    j, r, p = e['line'], e['ref'], e['path']
    head = {'b': e['b'], 'id': j['id'], 'i': e['i'], 'text': e['text']}
    if not os.path.exists(p + '.wav'):
        out.append({**head, 'ok': False, 'score': -100, 'feel': -9, 'why': 'empty', 'err': e['err']}); continue
    a, sr = sf.read(p + '.wav', dtype='float32')
    if a.ndim > 1: a = a.mean(1)
    aim = j.get('aim') or {}
    o = L.listen(L.to16(a, sr), j['want'], np.array(r['vp'], np.float32), keep=e['vp'], emo=bool(e['vp'] or aim.get('emo') or aim.get('avoid')))
    o['capped'] = e['limit'] and not (o['acc'] > 0.95 and o['dur'] - o['t1'] > 0.3); o['feel'] = -9
    o['score'], o['ok'], o['why'] = judge(o, j, r); o['score'] = round(o['score'] + e['bias'], 3)
    y = a[max(0, int((o['t0'] - 0.1) * sr)):int((o['t1'] + 0.3) * sr)] if o['speech'] else a[:sr // 2]
    sf.write(p + '.flac', np.clip(L.to(y, sr, 24000), -1, 1), 24000, format='FLAC', subtype='PCM_16')
    out.append({**head, **o})
json.dump(out, open(sys.argv[2], 'w'))
