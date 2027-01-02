"""Designs an original synthetic voice for every character and casts the best audition.
  python casting.py jobs QUEUE [names...]   queue candidates, each from a text description in cast.json
  python casting.py cast QUEUE [names...]   choose one reference per character"""
import glob, json, math, os, sys, zlib

HERE = os.path.dirname(os.path.abspath(__file__))
CAST = json.load(open(os.path.join(HERE, 'cast.json')))


def jobs(q, names, tag=os.environ.get('ROUND', 'a')):
    out = []
    for i in range(8):
        for n in names:
            c = CAST[n]
            if i >= int(os.environ.get('TAKES', c['takes'])): continue
            d = c['alt'] if i % 2 and 'alt' in c else c['design']
            out.append({'id': f'{n}.{tag}{i}', 'text': c['ref'], 'design': d, 'seed': zlib.crc32(f'{n}{tag}{i}'.encode()) % 100000})
    os.makedirs(f'{q}/cast', exist_ok=True); os.makedirs(f'{q}/castout', exist_ok=True)
    json.dump(out, open(f'{q}/cast/{tag}.json', 'w'))
    print(len(out), 'auditions queued')


def fit(c, d):
    fem, male, child = d.get('g', [0.5, 0.5, 0])
    lo, hi = c['age']; a = d.get('age', 40)
    off = max(0, lo - a, a - hi) * 0.05 + child * 2
    if c['sex'] == 'f': off += male * 4
    elif c['sex'] == 'm': off += fem * 4
    return off


def cast(q, names):
    import numpy as np, soundfile as sf
    R = f'{q}/refs'; os.makedirs(R, exist_ok=True)
    refs = json.load(open(f'{R}/refs.json')) if os.path.exists(f'{R}/refs.json') else {}
    norm = lambda v: np.array(v) / np.linalg.norm(v)
    chosen = {n: norm(r['vp']) for n, r in refs.items() if n not in names}
    for n in names:
        c = CAST[n]; best = None
        for f in sorted(glob.glob(f"{q}/castout/{c.get('from', n)}.*.json")):
            d = json.load(open(f))
            if 'vp' not in d: continue
            k = f[:-5]; lo, hi = c['f0']; f0 = d['f0'] or 100
            off = max(0, math.log2(lo / f0), math.log2(f0 / hi)) * 12
            sim = max([float(np.dot(norm(d['vp']), v)) for v in chosen.values()] or [0])
            rate = len(d['text'].split()) / max(d['speech'], 0.5)
            strained = max(0, d['aro'] - 0.68) * 4
            s = d['mos'] * 1.2 - strained - fit(c, d) + min(d['rng'], 10) * 0.06 - off * 0.4 - max(0, sim - 0.55) * 6 - (1 - d['acc']) * 10 - (2 if not 1.3 < rate < 4.3 else 0) - max(0, d['gap'] - 1.2)
            print(f"  {os.path.basename(k):14s} age={d.get('age')} g={d.get('g')} f0={d['f0']} rng={d['rng']} A={d['aro']:.2f} V={d['val']:.2f} mos={d['mos']} acc={d['acc']} sim={sim:.2f} rate={rate:.1f} -> {s:.2f}")
            if c.get('pick') == os.path.basename(k): s += 100
            if not best or s > best[0]: best = (s, k, d)
        if not best: print(n, 'has no audition'); continue
        s, k, d = best
        a, sr = sf.read(k + '.flac', dtype='float32')
        a = a[int(max(0, d['t0'] - 0.08) * sr):int((d['t1'] + 0.15) * sr)]; a = a / max(np.abs(a).max(), 1e-4) * 0.8
        sf.write(f'{R}/{n}.flac', a, sr, subtype='PCM_16')
        if os.path.exists(f'{R}/{n}.codes'): os.remove(f'{R}/{n}.codes')
        refs[n] = {'text': d['text'], 'take': os.path.basename(k), 'vp': d['vp'], 'aro': d['aro'], 'val': d['val'], 'dom': d['dom'], 'f0': d['f0'], 'mos': d['mos'], 'rng': d['rng'], 'age': d.get('age'), 'secs': round(len(a) / sr, 2)}
        chosen[n] = norm(d['vp']); print(n, '=>', os.path.basename(k), round(s, 2), flush=True)
    json.dump(refs, open(f'{R}/refs.json', 'w'))


if __name__ == '__main__':
    {'jobs': jobs, 'cast': cast}[sys.argv[1]](sys.argv[2], sys.argv[3:] or list(CAST))
