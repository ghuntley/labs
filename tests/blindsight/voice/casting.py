"""Designs an original synthetic voice for every character and casts the best audition.
  python casting.py jobs QUEUE [names...]   queue candidates, each from a text description in cast.json
  python casting.py cast QUEUE [names...]   choose one reference per character
Candidates live in $BS_VOICE/pool as <name>.<n>.flac with a .json record of their scores and text."""
import glob, json, math, os, sys
import numpy as np, soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
CAST = json.load(open(os.path.join(HERE, 'cast.json')))
WORK = os.environ.get('BS_VOICE', '/tmp/bs/voice')
ORDER = ['siri', 'sarasti', 'ike', 'bates', 'susan', 'robert', 'chelsea', 'sascha', 'michelle', 'cruncher', 'pag', 'jim', 'helen']
TAKES = {'siri': 8, 'sarasti': 6, 'ike': 5, 'bates': 5, 'susan': 4, 'robert': 4, 'chelsea': 4, 'sascha': 5, 'cruncher': 6, 'kpag': 5, 'ksiri': 5, 'bully': 4}


def jobs(q, names, tag=os.environ.get('BS_ROUND', 'c')):
    out = []
    for n in names:
        c = CAST[n]
        for i in range(int(os.environ.get('BS_TAKES', TAKES.get(n, 3)))):
            d = c['alt'] if i % 2 and 'alt' in c else c['design']
            out.append({'id': f'{n}.{tag}{i}', 'kind': 'cast', 'text': c['ref'], 'design': d, 'seed': 300 + i * 17 + sum(map(ord, tag)) * 100, 'w': len(out)})
    json.dump(out, open(f'{q}/jobs/a-{tag}.json', 'w'))
    print(len(out), 'auditions queued')


def fit(c, d):
    """How far a voice is from the part. Zero is a good fit."""
    lo, hi = c['age']; off = max(0, lo - d['age'], d['age'] - hi) * 0.08
    if c['sex'] == 'c': off += (1 - d['child']) * 2.5
    elif c['sex'] == 'f': off += d['male'] * 4 + (d['child'] * 1.5 if lo > 25 else 0)
    else: off += (1 - d['male']) * 4
    return off


def cast(q, names):
    A = f'{WORK}/pool'; R = f'{q}/refs'; os.makedirs(R, exist_ok=True)
    refs = json.load(open(f'{R}/refs.json')) if os.path.exists(f'{R}/refs.json') else {}
    chosen = {n: np.array(r['vp']) for n, r in refs.items() if n not in names}
    for n in sorted(names, key=lambda n: ORDER.index(n) if n in ORDER else 99):
        c = CAST[n]; best = None
        for f in sorted(glob.glob(f'{A}/{n}.*.json')):
            d = json.load(open(f)); k = os.path.basename(f)[:-5]
            if 'age' not in d: continue
            lo, hi = c['f0']; f0 = d['f0'] or 100
            off = max(0, math.log2(lo / f0), math.log2(f0 / hi)) * 12
            sim = max([float(np.dot(d['vp'], v)) for v in chosen.values()] or [0])
            rate = len(d['text'].split()) / max(d['speech'], 0.5)
            strained = max(0, d['aro'] - 0.65) * 4 if n not in ('bully', 'probe', 'sascha') else 0
            s = d['mos'] * 1.2 - strained - fit(c, d) + min(d['rng'], 10) * 0.06 - off * 0.3 - max(0, sim - 0.5) * 6 - (1 - d['acc']) * 10 - (2 if not 1.3 < rate < 4.3 else 0) - max(0, d['gap'] - 1.2)
            print(f"  {k:16s} age={d['age']} f={d['fem']} m={d['male']} c={d['child']} f0={d['f0']} rng={d['rng']} A={d['aro']:.2f} V={d['val']:.2f} mos={d['mos']} acc={d['acc']} sim={sim:.2f} rate={rate:.1f} -> {s:.2f}")
            if c.get('pick') == k: s += 100
            if not best or s > best[0]: best = (s, k, d)
        if not best: print(n, 'has no audition'); continue
        _, k, d = best
        a, sr = sf.read(f'{A}/{k}.flac', dtype='float32')
        a = a[int(max(0, d['t0'] - 0.08) * sr):int((d['t1'] + 0.15) * sr)]; a = a / max(np.abs(a).max(), 1e-4) * 0.8
        sf.write(f'{R}/{n}.wav', a, sr, subtype='PCM_16')
        refs[n] = {'text': d['text'], 'from': k, 'vp': d['vp'], 'aro': d['aro'], 'val': d['val'], 'f0': d['f0'], 'mos': d['mos']}
        chosen[n] = np.array(d['vp']); print(n, '=>', k, flush=True)
    json.dump(refs, open(f'{R}/refs.json', 'w'))


if __name__ == '__main__':
    {'jobs': jobs, 'cast': cast}[sys.argv[1]](sys.argv[2], sys.argv[3:] or list(CAST))
