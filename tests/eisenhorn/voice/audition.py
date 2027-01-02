"""Chooses one designed candidate per voice and writes voices.json.

Each candidate is judged as ZONOS3-Mini speaks it: clear, intelligible, the right sex, pitch and
accent, calm enough to leave room for emotion, and unlike the other voices in the cast. The chosen
embedding is then nudged toward the accent and pitch its description asks for.

  python audition.py candidates.json [name=candidate ...]
  candidates: {name-k: {emb, spk, f0, rng, F, mos, sim, emo}}
"""
import json, os, re, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from design import DESIGN
import zonos
from zonos import packed, unpack, unit, steer, HERE, VOICES

ACCENTS = [('Irish', 'irish', 0.2), ('Scottish', 'scottish', 0.2), ('Welsh', 'welsh', 0.2), ('Australian', 'australian', 0.2),
           ('Indian', 'indian', 0.05), ('Eastern European', 'pol', None), ('German', 'deu', None), ('Italian|Mediterranean', 'spa', None),
           ('British|English|London|aristocrat', 'british', 0.2)]


def accent(name):
    for pat, d, want in ACCENTS:
        if re.search(pat, DESIGN[name][2]): return d, want
    return None, None


def emb(c): return unpack(c['emb']) if isinstance(c['emb'], str) else np.asarray(c['emb'], np.float32)
def lean(e, d): return float(unit(e) @ unit(zonos.DIRS[d]))
def semis(name, c): return 12 * np.log2(DESIGN[name][1] / max(c['f0'], 50))


def fit(name, c):
    sex = DESIGN[name][0]
    s = min(c['mos'], 4.4) * 1.5 + min(c['sim'], 0.97) * 6
    fem = c['F'] if sex == 'f' else 1 - c['F']
    s -= (1 - fem) * (2 if name == 'Farseer' else 5)
    s -= max(0, abs(semis(name, c)) - 1.5) * 0.3
    s += min(c['rng'], 10) * 0.06
    if c['emo'][0] > 0.58: s -= (c['emo'][0] - 0.58) * 8   # leave room to climb
    d, want = accent(name)
    if want is not None: s -= max(0, want - lean(emb(c), d)) * 2.5
    return s


def shape(name, c):
    """Gentle corrections baked into the stored embedding."""
    e, adj = emb(c), {}
    d, want = accent(name)
    if want is not None:
        gap = want - lean(e, d)
        if gap > 0.03: adj[d] = min(1.2, gap * np.linalg.norm(e) / np.linalg.norm(zonos.DIRS[d]))
    elif d: adj[d] = 0.4
    off = semis(name, c)
    if abs(off) > 2: adj['pitch'] = float(np.clip((off - np.sign(off) * 1.5) / 2, -1.5, 1.5))
    return steer(e, adj) if adj else e


def choose(cands, pins={}):
    opts = {}
    for k in sorted(cands): opts.setdefault(k.rsplit('-', 1)[0], []).append(k)
    names = [n for n in DESIGN if n in opts]
    for n in DESIGN:
        if n not in opts and n not in VOICES: print('missing', n)
    F = {k: fit(n, cands[k]) for n in names for k in opts[n]}
    V = {k: np.array(cands[k]['spk']) for k in F}
    lead = set(list(DESIGN)[:30])
    chosen = {n: pins[n] for n in names if n in pins}

    def score(n, k):
        pen = 0.0
        for m, o in chosen.items():
            if m == n: continue
            w = 8 if n in lead and m in lead else 4 if n in lead or m in lead else 3
            pen = max(pen, max(0, float(V[k] @ V[o]) - 0.5) * w)
        return F[k] - pen
    for _ in range(4):  # greedy first, then reconsider each choice against the whole cast
        for n in names:
            if n not in pins: chosen[n] = max(opts[n], key=lambda k: score(n, k))
    return {n: chosen[n] for n in names}


if __name__ == '__main__':
    zonos.load()
    cands = json.load(open(sys.argv[1]))
    pins = dict(a.split('=') for a in sys.argv[2:])
    chosen = choose(cands, pins)
    for n, k in chosen.items():
        c = cands[k]
        print(f"{k:14} f0 {c['f0']:4.0f}/{DESIGN[n][1]:<4} rng {c['rng']:4.1f} F {c['F']:.2f} mos {c['mos']:.2f} sim {c['sim']:.2f} A {c['emo'][0]:.2f}")
    json.dump({**VOICES, **{n: packed(shape(n, cands[k])) for n, k in chosen.items()}}, open(os.path.join(HERE, 'voices.json'), 'w'), indent=0)
