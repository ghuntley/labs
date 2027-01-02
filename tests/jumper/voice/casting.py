"""Casts an original synthetic voice for every part from the descriptions in cast.json.
  python casting.py jobs QUEUE [ROUND] [names...]   queue auditions for studio.py
  python casting.py cast QUEUE [names...]           choose one reference per voice"""
import glob, json, math, os, sys
import numpy as np, soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
CAST = json.load(open(os.path.join(HERE, 'cast.json')))


def jobs(q, rnd='a', names=()):
    out = []
    for n in names or CAST:
        c = CAST[n]
        for i in range(c['n']):
            d = c['alt'] if i % 2 and 'alt' in c else c['design']
            out.append({'id': f'{n}.{rnd}{i}', 'kind': 'cast', 'text': c['ref'], 'design': d, 'seed': 500 + i * 31 + sum(map(ord, rnd)) * 97, 'w': len(out)})
    os.makedirs(f'{q}/jobs', exist_ok=True)
    json.dump(out, open(f'{q}/jobs/a-{rnd}.json', 'w'))
    print(len(out), 'auditions queued')


def cast(q, names=()):
    R = f'{q}/refs'; os.makedirs(R, exist_ok=True)
    refs = json.load(open(f'{R}/refs.json')) if os.path.exists(f'{R}/refs.json') else {}
    names = list(names or CAST)
    chosen = {n: np.array(r['vp']) for n, r in refs.items() if n not in names}
    pool = []
    for pf in sorted(glob.glob(f'{q}/jobs/a-*.json')):
        d = f'{q}/out/{os.path.basename(pf)[:-5]}'
        for j in json.load(open(pf)):
            if os.path.exists(f'{d}/{j["id"]}.json'): pool.append((j, d))
    for n in names:
        c = CAST[n]; best = None
        for j, d in pool:
            if j['id'].split('.')[0] != n: continue
            o = json.load(open(f'{d}/{j["id"]}.json'))
            if 'vp' not in o: continue
            lo, hi = c['f0']; f0 = o['f0'] or 100
            off = max(0, math.log2(lo / f0), math.log2(f0 / hi)) * 12
            sim = max([float(np.dot(o['vp'], v)) for v in chosen.values()] or [0])
            rate = len(j['text'].split()) / max(o['speech'], 0.5)
            s = o['mos'] * 1.2 - max(0, o['aro'] - 0.68) * 4 + min(o['rng'], 10) * 0.06 - off * 0.4 - max(0, sim - 0.5) * 6 - (1 - o['acc']) * 10
            s -= (2 if not 1.5 < rate < 4.3 else 0) + max(0, o['gap'] - 1.2)
            a0, a1 = c['age']; s -= max(0, a0 - o['age'], o['age'] - a1) * 0.1 + (1 - o['g'][0 if c['sex'] == 'f' else 1]) * 4
            print(f"  {j['id']:12s} age={o['age']} g={o['g'][:2]} f0={o['f0']} rng={o['rng']} A={o['aro']:.2f} mos={o['mos']} acc={o['acc']} sim={sim:.2f} rate={rate:.1f} -> {s:.2f}")
            if c.get('pick') == j['id']: s += 100
            if not best or s > best[0]: best = (s, j, d, o)
        if not best: print(n, 'has no audition'); continue
        _, j, d, o = best
        a, sr = sf.read(f'{d}/{j["id"]}.flac', dtype='float32')
        a = a[int(max(0, o['t0'] - 0.08) * sr):int((o['t1'] + 0.15) * sr)]; a = a / max(np.abs(a).max(), 1e-4) * 0.8
        sf.write(f'{R}/{n}.flac', a, sr, format='FLAC', subtype='PCM_16')
        if os.path.exists(f'{R}/{n}.codes'): os.remove(f'{R}/{n}.codes')
        refs[n] = {'text': j['text'], 'from': j['id'], 'vp': o['vp'], 'aro': o['aro'], 'val': o['val'], 'f0': o['f0'], 'mos': o['mos'], 'secs': round(len(a) / sr, 1), 'age': o['age']}
        chosen[n] = np.array(o['vp']); print(n, '=>', j['id'], flush=True)
    json.dump(refs, open(f'{R}/refs.json', 'w'))


if __name__ == '__main__':
    if sys.argv[1] == 'jobs': jobs(sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else 'a', sys.argv[4:])
    else: cast(sys.argv[2], sys.argv[3:])
