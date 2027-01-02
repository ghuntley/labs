"""Casts an original synthetic voice for every part in cast.txt.
  python casting.py jobs QUEUE [ROUND] [names...]   queue auditions designed from the descriptions
  python casting.py cast QUEUE [names...]           choose one reference per part"""
import glob, json, math, os, sys, zlib

HERE = os.path.dirname(os.path.abspath(__file__))
TAIL = ' Speaking in a relaxed, conversational tone at a natural pitch, without shouting. Clean studio recording, close microphone, like a professional voice actor.'


def load():
    cast = {}
    for row in open(os.path.join(HERE, 'cast.txt')):
        if row.startswith('#') or not row.strip(): continue
        k, sex, age, f0, n, design, ref = [x.strip() for x in row.split('|')]
        cast[k] = dict(sex=sex, age=[int(x) for x in age.split('-')], f0=[int(x) for x in f0.split('-')], n=int(n), design=design, ref=ref)
    return cast


CAST = load()


def jobs(q, rnd='a', names=()):
    out = []
    for i in range(8):  # first auditions of every part come first
        for k in names or CAST:
            c = CAST[k]
            if i >= min(c['n'], int(os.environ.get('MOST', 9))): continue
            d = ('Male voice. ' if c['sex'] == 'm' else 'Female voice. ') + c['design'] + TAIL
            out.append({'id': f'{k}.{rnd}{i}', 'text': c['ref'], 'design': d, 'seed': zlib.crc32(f'{k}{rnd}{i}'.encode()) % 100000})
    json.dump(out, open(f'{q}/cast/{rnd}.json', 'w'))
    print(len(out), 'auditions queued')


def cast(q, names=()):
    import numpy as np, soundfile as sf
    R = f'{q}/refs'; os.makedirs(R, exist_ok=True)
    refs = json.load(open(f'{R}/refs.json')) if os.path.exists(f'{R}/refs.json') else {}
    names = list(names or CAST)
    chosen = {n: np.array(r['vp']) for n, r in refs.items() if n not in names}
    for n in names:
        c = CAST[n]; best = None
        for f in sorted(glob.glob(f'{q}/castout/{n}.*.json')):
            d = json.load(open(f)); k = os.path.basename(f)[:-5]
            if 'age' not in d: continue
            lo, hi = c['f0']; f0 = d['f0'] or 100
            off = max(0, math.log2(lo / f0), math.log2(f0 / hi)) * 12
            a0, a1 = c['age']; aoff = max(0, a0 - d['age'], d['age'] - a1) * 0.06
            fem, male, child = d['g']
            goff = (1 - (male if c['sex'] == 'm' else fem)) * 3 + child * 4
            sim = max([float(np.dot(d['vp'], v)) for v in chosen.values()] or [0])
            rate = len(d['text'].split()) / max(d['speech'], 0.5)
            s = (d['mos'] * 1.2 - max(0, d['aro'] - 0.62) * 10 - aoff - goff + min(d['rng'], 11) * 0.06 - off * 0.5
                 - max(0, sim - 0.5) * 6 - (1 - d['acc']) * 10 - (2 if not 1.4 < rate < 4.3 else 0) - max(0, d['gap'] - 1.2))
            if not best or s > best[0]: best = (s, k, d, sim)
        if not best: print(n, 'has no audition'); continue
        s, k, d, sim = best
        a, sr = sf.read(f'{q}/castout/{k}.flac', dtype='float32')
        a = a[int(max(0, d['t0'] - 0.08) * sr):int((d['t1'] + 0.15) * sr)]; a = a / max(np.abs(a).max(), 1e-4) * 0.8
        sf.write(f'{R}/{n}.flac', a, sr, format='FLAC')
        if os.path.exists(f'{R}/{n}.codes'): os.remove(f'{R}/{n}.codes')
        refs[n] = {'text': d['text'], 'take': k, 'vp': d['vp'], 'aro': d['aro'], 'val': d['val'], 'f0': d['f0'], 'mos': d['mos'], 'age': d['age'], 'secs': round(len(a) / sr, 1)}
        chosen[n] = np.array(d['vp'])
        print(f"{n:9s} {k:12s} age={d['age']:.0f} f0={d['f0']} mos={d['mos']} acc={d['acc']} aro={d['aro']:.2f} sim={sim:.2f} -> {s:.2f}")
    json.dump(refs, open(f'{R}/refs.json', 'w'))


def fits(c, d):
    """Whether an audition is usable without another try."""
    if 'age' not in d: return False
    lo, hi = c['f0']; f0 = d['f0'] or 1
    fem, male, child = d['g']
    return (lo * 0.9 <= f0 <= hi * 1.12 and d['aro'] < 0.72 and d['mos'] > 3.6 and d['acc'] > 0.9 and child < 0.3
            and (male if c['sex'] == 'm' else fem) > 0.5)


# Parts filled from spare auditions of other parts.
SPARE = {'fabet': 'ty.b4', 'kelly': 'givens.b0', 'jeff': 'gen.b0', 'eager': 'gen.b1', 'horvath': 'gorku.a0'}


def spare(q):
    import numpy as np, soundfile as sf
    R = f'{q}/refs'; refs = json.load(open(f'{R}/refs.json'))
    for n, k in SPARE.items():
        d = json.load(open(f'{q}/castout/{k}.json')); a, sr = sf.read(f'{q}/castout/{k}.flac', dtype='float32')
        a = a[int(max(0, d['t0'] - 0.08) * sr):int((d['t1'] + 0.15) * sr)]; a = a / max(np.abs(a).max(), 1e-4) * 0.8
        sf.write(f'{R}/{n}.flac', a, sr, format='FLAC')
        refs[n] = {'text': d['text'], 'take': k, 'vp': d['vp'], 'aro': d['aro'], 'val': d['val'], 'f0': d['f0'], 'mos': d['mos'], 'age': d['age'], 'secs': round(len(a) / sr, 1)}
    json.dump(refs, open(f'{R}/refs.json', 'w'))


if __name__ == '__main__':
    if sys.argv[1] == 'jobs': jobs(sys.argv[2], *(sys.argv[3:4] or ['a']), sys.argv[4:])
    else: cast(sys.argv[2], sys.argv[3:])
