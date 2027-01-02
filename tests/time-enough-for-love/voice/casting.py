"""Designs an original synthetic voice for every character and casts the best audition.
  python casting.py jobs QUEUE [names...]   queue candidates, each from a text description in cast.json
  python casting.py cast QUEUE [names...]   choose one reference per character
Candidates come from studio.py as QUEUE/out/a-*/<name>.<n>.flac with a .json record of their scores."""
import glob, json, math, os, sys
import numpy as np, soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
CAST = json.load(open(os.path.join(HERE, 'cast.json')))


def jobs(q, names, tag=os.environ.get('ROUND', 'c')):
    out = []
    for n in names:
        c = CAST[n]
        for i in range(c.get('takes', 3)):
            d = c['alt'] if i % 2 and 'alt' in c else c['design']
            out.append({'id': f'{n}.{tag}{i}', 'kind': 'cast', 'text': c['ref'], 'design': d, 'seed': 400 + i * 31 + sum(map(ord, tag)) * 100, 'w': len(out)})
    json.dump(out, open(f'{q}/jobs/a-{tag}.json', 'w'))
    print(len(out), 'auditions queued')


def cast(q, names):
    R = f'{q}/refs'; os.makedirs(R, exist_ok=True)
    refs = json.load(open(f'{R}/refs.json')) if os.path.exists(f'{R}/refs.json') else {}
    chosen = {n: np.array(r['vp']) for n, r in refs.items() if n not in names}
    for n in [n for n in CAST if n in names]:
        c = CAST[n]; best = None
        for f in sorted(glob.glob(f"{q}/out/{c.get('round', 'a-*')}/{n}.*.json")):
            d = json.load(open(f)); k = os.path.basename(f)[:-5]
            if 'vp' not in d: continue
            lo, hi = c['f0']; f0 = d['f0'] or 100
            off = max(0, math.log2(lo / f0), math.log2(f0 / hi)) * 12
            sim = max([float(np.dot(d['vp'], v)) for v in chosen.values()] or [0])
            rate = len(c['ref'].split()) / max(d['speech'], 0.5)
            strained = max(0, d['aro'] - 0.68) * 4
            s = d['mos'] * 1.2 - strained + min(d['rng'], 11) * 0.08 - off * 0.35 - max(0, sim - 0.5) * 6 - (1 - d['acc']) * 10
            s -= (2 if not 1.3 < rate < 4.3 else 0) + max(0, d['gap'] - 1.2) + max(0, d['speech'] - 12) * 0.5
            print(f"  {k:14s} f0={d['f0']} rng={d['rng']} A={d['aro']:.2f} V={d['val']:.2f} mos={d['mos']} acc={d['acc']} sim={sim:.2f} rate={rate:.1f} -> {s:.2f}")
            if c.get('pick') == k: s += 100
            if not best or s > best[0]: best = (s, f[:-5], d)
        if not best: print(n, 'has no audition'); continue
        _, f, d = best
        a, sr = sf.read(f + '.flac', dtype='float32')
        a = a[int(max(0, d['t0'] - 0.08) * sr):int((d['t1'] + 0.15) * sr)]; a = a / max(np.abs(a).max(), 1e-4) * 0.8
        sf.write(f'{R}/{n}.wav', a, sr, subtype='PCM_16')
        refs[n] = {'text': c['ref'], 'from': os.path.basename(f), 'vp': d['vp'], 'aro': d['aro'], 'val': d['val'], 'f0': d['f0'], 'mos': d['mos']}
        chosen[n] = np.array(d['vp']); print(n, '=>', os.path.basename(f), flush=True)
    json.dump(refs, open(f'{R}/refs.json', 'w'))


if __name__ == '__main__':
    {'jobs': jobs, 'cast': cast}[sys.argv[1]](sys.argv[2], sys.argv[3:] or list(CAST))
