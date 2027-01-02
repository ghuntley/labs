"""Auditions original synthetic voices and casts one per character.
  python casting.py jobs QUEUE ROUND [names...]   queue auditions from cast.json
  python casting.py cast QUEUE [names...]         choose the best fit that sounds unlike those already cast
"""
import glob, json, math, os, shutil, sys, zlib
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
CAST = json.load(open(os.path.join(HERE, 'cast.json')))


def jobs(q, rnd, names):
    out = []
    for i in range(max(CAST[n]['takes'] for n in names)):
        for n in names:
            c = CAST[n]
            if i < c['takes']:
                jid = f'{n}.{rnd}{i}'
                out.append({'id': jid, 'kind': 'cast', 'text': c['ref'], 'design': c['design'], 'seed': zlib.crc32(jid.encode()) % 10 ** 8})
    os.makedirs(f'{q}/jobs', exist_ok=True)
    json.dump(out, open(f'{q}/a-{rnd}.tmp', 'w')); os.replace(f'{q}/a-{rnd}.tmp', f'{q}/jobs/a-{rnd}.json')
    print(len(out), 'auditions queued')


def fit(c, d, sim):
    (a0, a1), (f0, f1) = c['age'], c['f0']
    f = d['f0'] or 120
    s = 1.2 * d['mos'] + 0.06 * min(d['span'], 11) - 10 * (1 - d['acc'])
    s -= 0.08 * max(0, a0 - d['age'], d['age'] - a1)
    s -= 0.35 * 12 * max(0, math.log2(f0 / f), math.log2(f / f1))
    if c['sex'] == 'm': s -= 4 * (1 - d['male'])
    if c['sex'] == 'f': s -= 4 * d['male']
    s -= 6 * max(0, sim - 0.5) + 8 * max(0, d['ar'] - 0.64) + max(0, d['gap'] - 1.2)
    rate = len(d.get('text', c['ref']).split()) / max(d['len'], 0.5)
    if not 1.6 < rate < 4.2: s -= 2
    return s


def cast(q, names):
    R = f'{q}/refs'; os.makedirs(R, exist_ok=True)
    refs = json.load(open(f'{R}/refs.json')) if os.path.exists(f'{R}/refs.json') else {}
    texts = {}
    chosen = {n: np.array(r['vp']) for n, r in refs.items() if n not in names}
    for n in names:
        c, best = CAST[n], None
        for f in sorted(glob.glob(f'{q}/out/a-*/{n}.*.json')):
            d = json.load(open(f)); k = os.path.basename(f)[:-5]
            if 'age' not in d: continue
            b = os.path.basename(os.path.dirname(f))
            if b not in texts: texts[b] = {j['id']: j['text'] for j in json.load(open(f'{q}/jobs/{b}.json'))}
            d['text'] = texts[b].get(k, c['ref'])
            sim = max([float(np.dot(d['vp'], v)) for v in chosen.values()] or [0])
            s = fit(c, d, sim) + (100 if c.get('pick') == k else 0)
            print(f"  {k:14s} age={d['age']:5.1f} m={d['male']:.2f} f0={d['f0']:3d} span={d['span']:4.1f} ar={d['ar']:.2f} val={d['val']:.2f} mos={d['mos']:.2f} acc={d['acc']:.2f} sim={sim:.2f} -> {s:.2f}")
            if not best or s > best[0]: best = (s, k, d, f)
        if not best: print(n, 'has no audition'); continue
        _, k, d, f = best
        shutil.copyfile(f[:-5] + '.flac', f'{R}/{n}.flac')
        refs[n] = {'text': d['text'], 'src': k, 'ar': d['ar'], 'val': d['val'], 'f0': d['f0'], 'mos': d['mos'], 'vp': d['vp']}
        chosen[n] = np.array(d['vp']); print(n, '=>', k, flush=True)
    json.dump(refs, open(f'{R}/refs.tmp', 'w')); os.replace(f'{R}/refs.tmp', f'{R}/refs.json')


if __name__ == '__main__':
    if sys.argv[1] == 'jobs': jobs(sys.argv[2], sys.argv[3], sys.argv[4:] or list(CAST))
    else: cast(sys.argv[2], sys.argv[3:] or list(CAST))
