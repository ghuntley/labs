"""Designs an original synthetic voice for every character and casts the best audition.
  python casting.py jobs QUEUE [names...]   queue auditions from the descriptions in cast.json
  python casting.py cast QUEUE [names...]   choose one reference per character

Each audition is scored for naturalness, clarity, liveliness, fit to the part's pitch range
and distance from the voices already cast, so that no two characters sound alike."""
import glob, json, math, os, sys
import numpy as np, soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
CAST = json.load(open(os.path.join(HERE, 'cast.json')))
ROUND = os.environ.get('DIA_ROUND', 'a')


def jobs(q, names):
    out = []
    for i in range(max(CAST[n]['takes'] for n in names)):
        for n in names:
            c = CAST[n]
            if i >= c['takes']: continue
            d = c['alt'] if i % 2 and 'alt' in c else c['design']
            out.append({'id': f'{n}.{ROUND}{i}', 'kind': 'cast', 'text': c['ref'], 'design': d,
                        'seed': 400 + i * 31 + sum(map(ord, ROUND + n)) * 7, 'w': len(out)})
    os.makedirs(f'{q}/jobs', exist_ok=True)
    json.dump(out, open(f'{q}/jobs/a-{ROUND}.json', 'w'))
    print(len(out), 'auditions queued')


def cast(q, names):
    R = f'{q}/refs'; os.makedirs(R, exist_ok=True)
    refs = json.load(open(f'{R}/refs.json')) if os.path.exists(f'{R}/refs.json') else {}
    chosen = {n: np.array(r['vp']) for n, r in refs.items() if n not in names}
    texts = {j['id']: j['text'] for f in glob.glob(f'{q}/jobs/a-*.json') for j in json.load(open(f))}
    for n in sorted(names, key=list(CAST).index):
        c = CAST[n]; best = None
        for f in sorted(glob.glob(f'{q}/out/a-*/{n}.*.json')):
            d = json.load(open(f)); k = os.path.basename(f)[:-5]
            if 'vp' not in d: continue
            lo, hi = c['f0']; f0 = d['f0'] or 100
            off = max(0, math.log2(lo / f0), math.log2(f0 / hi)) * 12
            sim = max([float(np.dot(d['vp'], v)) for v in chosen.values()] or [0])
            text = texts.get(k, c['ref']); rate = len(text.split()) / max(d['speech'], 0.5)
            strained = max(0, d['aro'] - 0.68) * 4 if n not in ('mob', 'gua', 'eni', 'her') else 0
            strained += max(0, 0.32 - d['aro']) * 5  # a listless reference makes listless lines
            s = d['mos'] * 1.2 - strained + min(d['rng'], 11) * 0.07 - off * 0.35 - max(0, sim - 0.45) * 7 \
                - (1 - d['acc']) * 10 - (2 if not 1.4 < rate < 4.2 else 0) - max(0, d['gap'] - 1.2)
            print(f"  {k:10s} f0={d['f0']} rng={d['rng']} A={d['aro']:.2f} V={d['val']:.2f} mos={d['mos']} acc={d['acc']} sim={sim:.2f} rate={rate:.1f} -> {s:.2f}")
            if c.get('pick') == k: s += 100
            if not best or s > best[0]: best = (s, f, k, d, text)
        if not best: print(n, 'has no audition'); continue
        _, f, k, d, text = best
        a, sr = sf.read(f[:-5] + '.flac', dtype='float32')
        a = a[int(max(0, d['t0'] - 0.08) * sr):int((d['t1'] + 0.15) * sr)]; a = a / max(np.abs(a).max(), 1e-4) * 0.8
        sf.write(f'{R}/{n}.wav', a, sr, subtype='PCM_16')
        refs[n] = {'text': text, 'from': k, 'vp': d['vp'], 'aro': d['aro'], 'val': d['val'], 'f0': d['f0'], 'mos': d['mos']}
        chosen[n] = np.array(d['vp']); print(n, '=>', k, flush=True)
    json.dump(refs, open(f'{R}/refs.json', 'w'))


if __name__ == '__main__':
    {'jobs': jobs, 'cast': cast}[sys.argv[1]](sys.argv[2], sys.argv[3:] or list(CAST))
