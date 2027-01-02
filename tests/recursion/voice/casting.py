"""Designs an original synthetic voice for every character and casts the best audition.
  python casting.py jobs QUEUE [names...]   queue auditions from the descriptions in cast.json
  python casting.py cast QUEUE [names...]   choose one reference per character"""
import glob, json, math, os, sys
import numpy as np, soundfile as sf
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, 'kit'))
CAST = json.load(open(os.path.join(HERE, 'cast.json')))


def jobs(q, names, tag=os.environ.get('RV_ROUND', 'c')):
    out = []
    for n in names:
        c = CAST[n]
        for i in range(int(os.environ.get('RV_TAKES', c['takes']))):
            out.append({'id': f'{n}.{tag}{i}', 'kind': 'cast', 'text': c['ref'], 'design': c['design'], 'seed': 400 + i * 31 + sum(map(ord, tag + n)) * 7})
    os.makedirs(f'{q}/jobs', exist_ok=True); json.dump(out, open(f'{q}/jobs/a-{tag}.json', 'w'))
    print(len(out), 'auditions queued')


def cast(q, names):
    import listen as L
    said = {j['id']: j['text'] for f in glob.glob(f'{q}/jobs/*.json') for j in json.load(open(f))}
    R = f'{q}/refs'; os.makedirs(R, exist_ok=True)
    refs = json.load(open(f'{R}/refs.json')) if os.path.exists(f'{R}/refs.json') else {}
    chosen = {n: np.array(r['vp']) for n, r in refs.items() if n not in names}
    for n in names:
        c = CAST[n]; best = None
        for f in sorted(glob.glob(f'{q}/out/a-*/{n}.*.json')):
            d = json.load(open(f)); k = os.path.basename(f)[:-5]
            if 'vp' not in d or k not in said: continue
            text = said[k]
            if 'age' not in d:
                x = L.load(f[:-5] + '.flac'); seg = x[int(d['t0'] * 16000):int(d['t1'] * 16000)]
                d['age'], d['g'] = L.who(seg); json.dump(d, open(f, 'w'))
            lo, hi = c['f0']; f0 = d['f0'] or 100
            off = max(0, math.log2(lo / f0), math.log2(f0 / hi)) * 12
            a0, a1 = c['age']; fit = max(0, a0 - d['age'], d['age'] - a1) * 0.08
            fit += (1 - d['g'][1]) * 4 if c['sex'] == 'm' else d['g'][1] * 4 + (d['g'][2] * 1.5 if a0 > 25 else 0)
            sim = max([float(np.dot(d['vp'], v)) for v in chosen.values()] or [0])
            rate = len(text.split()) / max(d['speech'], 0.5)
            s = d['mos'] * 1.2 - fit - max(0, d['aro'] - 0.6) * 8 + min(d['rng'], 10) * 0.08 - off * 0.3 - max(0, sim - 0.5) * 6 - (1 - d['acc']) * 10 - (2 if not 1.5 < rate < 4.3 else 0) - max(0, d['gap'] - 1.2)
            print(f"  {k:14s} age={d['age']:.0f} g={d['g']} f0={d['f0']} rng={d['rng']} A={d['aro']:.2f} mos={d['mos']} acc={d['acc']} sim={sim:.2f} rate={rate:.1f} -> {s:.2f}")
            if c.get('pick') == k: s += 100
            if not best or s > best[0]: best = (s, k, dict(d, text=text), f)
        if not best: print(n, 'has no audition'); continue
        _, k, d, f = best
        a, sr = sf.read(f[:-5] + '.flac', dtype='float32')
        a = a[int(max(0, d['t0'] - 0.08) * sr):int((d['t1'] + 0.15) * sr)]; a = a / max(np.abs(a).max(), 1e-4) * 0.8
        sf.write(f'{R}/{n}.flac', a, sr, format='FLAC', subtype='PCM_16')
        if os.path.exists(f'{R}/{n}.codes'): os.remove(f'{R}/{n}.codes')
        vp = L.voiceprint(L.to16(a, sr))
        refs[n] = {'text': d['text'], 'from': k, 'vp': [round(float(x), 4) for x in vp], 'aro': d['aro'], 'val': d['val'], 'f0': d['f0'], 'mos': d['mos'], 'secs': round(len(a) / sr, 2), 'age': d['age']}
        chosen[n] = np.array(refs[n]['vp']); print(n, '=>', k, flush=True)
    json.dump(refs, open(f'{R}/refs.json', 'w'))


if __name__ == '__main__':
    {'jobs': jobs, 'cast': cast}[sys.argv[1]](sys.argv[2], sys.argv[3:] or list(CAST))
