"""Chooses one audition per part and installs it as that voice's reference.

  python choose.py QUEUE [AGES.json] [FORCE.json]

AGES maps an audition id to [age, [female, male, child]] from an age and
gender estimator. FORCE maps a part to an audition id.
"""
import collections, glob, io, json, os, sys
import numpy as np, soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import CAST, role
from build import lines, slug

# Preferred pitch range in Hz for the leads, so that they stay apart.
PITCH = {'Raven': (70, 105), 'Narrator': (95, 125), 'Hiro': (105, 140), 'Juanita': (160, 210), 'Y.T.': (215, 300), 'Enzo': (90, 130),
         'Librarian': (105, 150), 'Rife': (105, 160), 'Fisheye': (105, 150), 'Ng': (100, 150), 'Mom': (170, 230), 'Fido': (120, 190)}


def gather(q, ages):
    by = {slug(r): r for r in CAST}; out = {}
    for jf in sorted(glob.glob(f'{q}/jobs/*cast*.json')):
        phase = os.path.basename(jf)[:-5]
        for j in json.load(open(jf)):
            p = f"{q}/out/{phase}/{j['id']}"
            if not os.path.exists(p + '.json'): continue
            d = json.load(open(p + '.json'))
            if 'vp' not in d: continue
            d.update(id=j['id'], role=by[j['id'].rsplit('-', 1)[0]], path=p + '.flac', text=j['text'], v=np.array(d['vp']))
            d['v'] /= np.linalg.norm(d['v'])
            d['age'], d['g'] = ages.get(j['id'], (CAST[d['role']][1], [1, 0, 0] if CAST[d['role']][0] == 'f' else [0, 1, 0]))
            out[j['id']] = d
    return out


def merit(d, r):
    g, age = CAST[r][:2]; f, m, c = d['g']
    s = d['mos']
    if d['acc'] < 0.9: s -= 2
    elif d['acc'] < 0.96: s -= 0.4
    if age < 18:
        s += 1.5 * c - 0.08 * max(0, d['age'] - 20)
        if g == 'f' and m > 0.5: s -= 3
        if g == 'm' and f > 0.6 and d['f0'] < 200: s -= 1
    else:
        s -= 4 * (1 - (m if g == 'm' else f))
        s -= 0.04 * max(0, abs(d['age'] - age) - 8)
        if g == 'm' and d['f0'] > 200: s -= 0.6
    if r in PITCH:
        lo, hi = PITCH[r]; s -= 0.04 * (max(0, lo - d['f0']) + max(0, d['f0'] - hi))
    s -= 5 * max(0, d['aro'] - 0.72) + 3 * max(0, 0.3 - d['aro'])
    if r not in ('Interrogator', 'Vic'): s += 0.06 * min(d['rng'], 12)
    cps = len(d['text']) / max(0.1, d['speech'])
    s -= 0.15 * (max(0, cps - 19) + max(0, 10 - cps))
    return s


def choose(F, force={}):
    L = lines(); cnt = collections.Counter(role(l) for l in L)
    beats = collections.defaultdict(set)
    for l in L: beats[(l['ch'], l['b'])].add(role(l))
    co = collections.Counter((x, y) for b in beats.values() for x in b for y in b if x != y)
    chosen = {r: F[i] for r, i in force.items()}
    for r, _ in cnt.most_common():
        if r in chosen: continue
        used = {d['id'] for d in chosen.values()}
        C = [d for d in F.values() if d['role'] == r and d['id'] not in used]
        if not C: continue
        again = [d for d in C if int(d['id'].rsplit('-', 1)[1]) >= 10]  # a second round replaces the first
        C = again or C
        top = max(merit(d, r) for d in C)
        C = [d for d in C if merit(d, r) > top - 0.8]

        def sc(d):
            s = merit(d, r)
            for o, e in chosen.items():
                w = 1.0 if co[(r, o)] else 0.6 if cnt[o] > 8 and cnt[r] > 8 else 0.15
                sim = float(d['v'] @ e['v'])
                s -= w * (3 * max(0, sim - 0.6) + 10 * max(0, sim - 0.7))
            return s
        chosen[r] = max(C, key=sc)
    return chosen, co, cnt


def install(q, chosen):
    os.makedirs(f'{q}/refs', exist_ok=True); refs = {}
    for r, d in chosen.items():
        a, sr = sf.read(d['path'], dtype='float32')
        a = a[int(max(0, d['t0'] - 0.05) * sr):int((d['t1'] + 0.15) * sr)].copy()
        a *= min(10 ** ((-22 - d['lvl']) / 20), 0.95 / (np.abs(a).max() + 1e-6))
        k = int(sr * 0.01); a[:k] *= np.linspace(0, 1, k); a[-k:] *= np.linspace(1, 0, k)
        b = io.BytesIO(); sf.write(b, a, sr, format='WAV', subtype='PCM_16')
        open(f'{q}/refs/{slug(r)}.wav', 'wb').write(b.getvalue())
        # the resting point of a voice sits nearer the middle than one audition suggests
        refs[slug(r)] = dict(text=d['text'] if d['acc'] >= 0.97 else d['heard'], aro=round(0.6 * d['aro'] + 0.4 * 0.52, 3), val=round(0.5 * d['val'] + 0.5 * 0.42, 3), f0=d['f0'], src=d['id'])
    json.dump(refs, open(f'{q}/refs/refs.json', 'w'), indent=0)


if __name__ == '__main__':
    q = sys.argv[1]
    ages = json.load(open(sys.argv[2])) if len(sys.argv) > 2 else {}
    force = json.load(open(sys.argv[3])) if len(sys.argv) > 3 else {}
    chosen, co, cnt = choose(gather(q, ages), force)
    for r, d in chosen.items():
        near = max(((float(d['v'] @ e['v']), o) for o, e in chosen.items() if o != r and co[(r, o)]), default=(0, ''))
        print(f"{r:13s} {cnt[r]:3d} {d['id']:16s} {merit(d, r):5.2f} mos{d['mos']:.2f} age{d['age']} g{d['g']} A{d['aro']:.2f} f0={d['f0']} rng{d['rng']} {d['speech']}s near {near[1]} {near[0]:.2f}")
    if os.environ.get('INSTALL'): install(q, chosen)
