"""Judges one round of takes in a process of its own and stores each, trimmed, at 24 kHz."""
import json, os, sys
import numpy as np, soundfile as sf
from scipy.signal import resample_poly
import listen as L
from judge import score

out = []
for e in json.load(open(sys.argv[1])):
    j, r, p = e['line'], e['ref'], e['path']
    if not os.path.exists(p + '.wav'):
        out.append({'id': j['id'], 'i': e['i'], 'text': e['text'], 'ok': False, 'score': -100, 'feel': -9, 'why': 'empty', 'err': str(e['g'].get('err', ''))}); continue
    a, sr = sf.read(p + '.wav', dtype='float32')
    if a.ndim > 1:
        a = a.mean(1)
    o = L.listen(L.to16(a, sr), j['want'], np.array(r['vp'], np.float32), keep=j.get('vp', False))
    o['capped'] = bool(e['g'].get('limit')); o['feel'] = -9
    o['score'], o['ok'], o['why'] = score(o, j, r)
    o.update(i=e['i'], text=e['text'])
    y = a[max(0, int((o['t0'] - 0.25) * sr)):int((o['t1'] + 0.4) * sr)] if o['speech'] else a[:sr // 2]
    sf.write(p + '.flac', np.clip(resample_poly(y, 80, 147) if sr == 44100 else y, -1, 1), 24000 if sr == 44100 else sr, format='FLAC', subtype='PCM_16')
    out.append({'id': j['id'], **o})
json.dump(out, open(sys.argv[2], 'w'))
