"""Judges one round of takes in a process of its own and stores each, trimmed, at 24 kHz."""
import json, os, sys
import numpy as np, soundfile as sf
import listen as L
from judge import judge

out, segs = [], []
E = json.load(open(sys.argv[1]))
count = {}
for e in E: count[(e['b'], e['line']['id'])] = count.get((e['b'], e['line']['id']), 0) + 1
for e in E:
    j, r, p = e['line'], e['ref'], e['path']
    head = {'b': e['b'], 'id': j['id'], 'i': e['i'], 'text': e['text']}
    if not os.path.exists(p + '.wav'):
        out.append({**head, 'ok': False, 'score': -100, 'feel': -9, 'why': 'empty', 'err': e['err']}); continue
    a, sr = sf.read(p + '.wav', dtype='float32')
    if a.ndim > 1: a = a.mean(1)
    aim = j.get('aim') or {}
    x = L.to16(a, sr)
    o = L.listen(x, j['want'], np.array(r['vp'], np.float32), keep=e['vp'], emo=bool(e['vp'] or aim.get('emo') or (aim.get('avoid') and j.get('lvl', 2) >= 2)))
    o['capped'] = e['limit'] and not (o['acc'] > 0.95 and o['dur'] - o['t1'] > 0.3); o['feel'] = -9
    o['score'], o['ok'], o['why'] = judge(o, j, r); o['score'] = round(o['score'] + e['bias'], 3)
    # the accent listener only means much on calmer speech, and only matters when there is a choice
    if j.get('accent') and not j.get('soft') and o['speech'] >= 2.5 and (e['vp'] or (o['ok'] and o['aro'] < 0.7 and (count[(e['b'], j['id'])] > 1 or e['i'] > 0 or j.get('probe')))):
        segs.append((len(out), e, x[int(o['t0'] * 16000):int(o['t1'] * 16000)]))
    y = a[max(0, int((o['t0'] - 0.1) * sr)):int((o['t1'] + 0.3) * sr)] if o['speech'] else a[:sr // 2]
    sf.write(p + '.flac', np.clip(L.to(y, sr, 24000), -1, 1), 24000, format='FLAC', subtype='PCM_16')
    out.append({**head, **o})
if segs:  # does the take keep its accent?
    L._loaded.clear()
    import gc; gc.collect()
    try: import accent
    except ImportError: accent = None
    if accent and os.path.exists(accent.EV + '/wavlm/model.safetensors'):
        for i, e, x in segs:
            o = out[i]; o['burr'] = accent.accent(x[:16000 * (8 if e['vp'] else 5)], both=e['vp'], lean=0.35)[e['line']['accent']]
            o['score'], o['ok'], o['why'] = judge(o, e['line'], e['ref']); o['score'] = round(o['score'] + e['bias'], 3)
json.dump(out, open(sys.argv[2], 'w'))
