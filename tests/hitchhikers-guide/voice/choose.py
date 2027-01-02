# Chooses one shaped audition per character and writes it to QUEUE/refs.
#   python choose.py QUEUE [who ...] [--show] [--pick who=id]
# Scores clarity, pitch, accent, character and how distinct the voice is from those already cast.
import glob, hashlib, io, json, math, os, re, sys
import numpy as np, soundfile as sf
import record, judge
from cast import CAST

import threading
_net, _lock = [], threading.Lock()


def classify(x):
    """Probability of a British and of a North American accent in 16 kHz speech."""
    import torch
    with _lock:
        if not _net:
            from transformers import AutoModelForAudioClassification
            _net.append(AutoModelForAudioClassification.from_pretrained(f'{record.HOME}/m/acc').eval())
        x = x[:160000]; x = (x - x.mean()) / (x.std() + 1e-7)
        with torch.inference_mode(): p = torch.softmax(_net[0](torch.from_numpy(np.asarray(x, np.float32))[None]).logits[0], -1).numpy()
    return [round(float(p[1]), 2), round(float(p[0] + p[4]), 2)]


def pool(q):
    out = {}
    for f in sorted(glob.glob(f'{q}/out/s-shape/*.zip')):
        m, _, e = record.read(f, False); o = m['takes'][0]
        if 'tr' not in o or not o.get('f0'): continue
        out.setdefault(m['job']['who'], []).append({'id': m['id'], 'f': f, 'o': o, 'e': e[0], 'text': m['job']['text'], 'x': judge.axes(o)})
    return out


def score(w, c, taken):
    C = CAST[w]; o, x = c['o'], c['x']; lo, hi = C['f0']
    off = max(0, 12 * math.log2(lo / o['f0']), 12 * math.log2(o['f0'] / hi))
    s = 1.5 * min(o['mos'], 4.5) - 0.35 * off - 10 * o['miss']
    g = o['tr']['GEND']; s -= 1.5 * (max(0, 3.5 - g) if C['sex'] == 'm' else max(0, g - 2.5))
    hot = 0.8 if C.get('high') else 0.62
    s -= 5 * max(0, o['A'] - hot)
    s += 0.5 * max(-2, min(2, x['esth'])) + 0.3 * max(-2, min(2, x['genuine'])) - (0.2 if C.get('odd') else 0.5) * max(0, x['cart'] - 0.5)
    s += 0.08 * min(o['rng'], 12) if w != 'marvin' else 0
    s -= max(0, o['gap'] - 1.0) + (2 if not 5 < o['speech'] < 15 else 0)
    for a, v in re.findall(r'([a-z]+)(-?[\d.]+)', C.get('want', '')): s += float(v) * max(-2, min(2.5, x[a])) * 0.6
    from shape import SHAPE
    uk, us = o['acc']; acc = SHAPE[w][0]
    if acc in ('british', 'american'): s -= 4 * (1 - (uk if acc == 'british' else us))
    sim = max([float(c['e'][:192] @ t) for t in taken] or [0]); c['sim'] = sim
    return s - 8 * max(0, sim - 0.55)


def save(q, w, c):
    o = c['o']; x = record.read(c['f'])[1][0]; sr = record.KEEP
    x = x[int(max(0, o['t0'] - 0.08) * sr):int((o['t1'] + 0.2) * sr)]; x = x / (np.abs(x).max() + 1e-6) * 0.8
    b = io.BytesIO(); sf.write(b, x, sr, format='FLAC', subtype='PCM_16'); data = b.getvalue()
    C = CAST[w]
    r = {'h': hashlib.sha1(data).hexdigest()[:10], 'from': c['id'], 'text': c['text'], 'f0': o['f0'], 'mos': o['mos'],
         'cps': round(len(c['text']) / o['speech'], 2), 'spk': [round(float(v), 5) for v in c['e'][:192]], 'clap': [round(float(v), 5) for v in c['e'][192:]],
         'ref': {k: round(v, 2) for k, v in c['x'].items()}, 'base': {k: round(v * 0.6, 2) for k, v in c['x'].items()}}
    if o['mos'] < 4.2: r['mosadj'] = round(max(-1.0, (o['mos'] - 4.2) * 1.2), 2)
    if C.get('odd') or C.get('low'): r['simadj'] = -0.06; r['mosadj'] = round(r.get('mosadj', 0) - 0.3, 2)
    os.makedirs(f'{q}/refs', exist_ok=True)
    record.put(f'{q}/refs/{w}.flac', data); record.put(f'{q}/refs/{w}.json', json.dumps(r).encode())


if __name__ == '__main__':
    q = sys.argv[1]; args = sys.argv[2:]; show = '--show' in args
    pick = dict(a.split('=') for a in args if '=' in a); only = [a for a in args if not a.startswith('-') and '=' not in a]
    P = pool(q)
    have = {os.path.basename(f)[:-5]: json.load(open(f)) for f in glob.glob(f'{q}/refs/*.json')}
    names = only or list(CAST)
    taken = [np.array(r['spk']) for w, r in have.items() if w not in names]
    for w in names:
        cs = P.get(w, [])
        if not cs: print(w, 'no auditions'); continue
        for c in cs: c['s'] = score(w, c, taken) + (100 if pick.get(w) == c['id'] else 0)
        cs.sort(key=lambda c: -c['s'])
        for c in cs if show or '-v' in args else cs[:1]:
            o = c['o']
            print(f"{w:9} {c['id']:11} {c['s']:5.2f} f0={o['f0']:4.0f} mos={o['mos']} A={o['A']:.2f} V={o['V']:.2f} rng={o['rng']} acc={o['acc']} sim={c['sim']:.2f} "
                  + ' '.join(f"{k}={c['x'][k]:.1f}" for k in ('hum', 'esth', 'genuine', 'cart')))
        taken.append(cs[0]['e'][:192])
        if not show: save(q, w, cs[0])
