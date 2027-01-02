"""Rates a take against the performance its line asks for, and decides what to record next.

A take fails when words are wrong, the voice is not the character's, the audio is poor or the timing is off.
Among passing takes, the one that carries the intended feeling best, without overplaying it, wins.
"""
import base64, json, math, os
import numpy as np

AX = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'axes.json')))
_key = lambda h: h if h in ('A', 'D', 'V') or not h.isupper() else 'v_' + h
_AX = {a: ([(_key(h.lstrip('-')), -1 if h[0] == '-' else 1, *AX['heads'][h.lstrip('-')]) for h in v.split()], c) for a, (v, c) in AX['axes'].items()}
TUNE = dict(fit=1.7, match=0.6, genuine=0.25, mos=0.7, sim=2.2, floor=-0.1, extra=1, drag=1.0, pace=1.2, over=14)


def axes(r):
    """A take's delivery on each axis, in spreads around the average take."""
    t = {**r['attr'], 'A': r.get('A', 0.509), 'D': r.get('D', 0.597), 'V': r.get('V', 0.346)}
    return {a: sum(s * (t.get(h, m) - m) / d for h, s, m, d in hs) / len(hs) / c for a, (hs, c) in _AX.items()}


def pack(v):
    v = np.asarray(v, np.float32); v = v - np.array(AX['desc'], np.float32); v = v / (np.linalg.norm(v) + 1e-9)
    return base64.b64encode(np.round(v / np.abs(v).max() * 127).astype(np.int8).tobytes()).decode()


def vector(t):
    v = np.frombuffer(base64.b64decode(t), np.int8).astype(np.float32); return v / (np.linalg.norm(v) + 1e-9)


def fit(prof, x, base):
    """How far a take moved from the speaker's resting delivery toward the wanted profile, roughly -1.5..2."""
    if not prof: return 0.0
    tot = wsum = 0.0
    for k, w in prof.items():
        g = abs(w); d = (x[k] - base.get(k, 0)) * (1 if w > 0 else -1); cap = g * 1.3 + 0.4
        v = (d if d < cap else cap + 0.25 * min(2.0, d - cap)) if d > 0 else max(d, -2.0)
        tot += v * g; wsum += g
    return tot / wsum


def rate(j, r, e, ref, tune=None):
    T = {**TUNE, **(tune or {})}
    if r.get('silent') or 'attr' not in r:
        r.update(score=-99.0, ok=False, why='silent', fit=-9.0, feel=-9.0, sim=0.0); return r
    a, n, dur, raw, whis, noise = r['attr'], j['words'], r['dur'], j.get('raw'), j.get('whis'), j.get('noise')
    tiny, short = dur < 1.3, dur < 2.2
    A = r.get('A', 0.5); heat = max(0.0, min(0.3, A - 0.65))
    why = []
    # words
    tol = j.get('tol', 0.1 if n > 6 else 0.15 if n > 4 else 0.25 if n > 2 else 0.45 if n > 1 else 0.55) + (0.04 if raw else 0) + ref.get('tol', 0)
    leak = r.get('heard', '').lower().lstrip(' "').startswith(('direction', 'line:')) and not any(w.lower().startswith('direction') for w in j['want'])
    if not noise and (r['cer'] > tol or r['lost'] > j.get('lost', 11 if n > 5 else 8) or leak): why.append('words')
    s = 0.0 if noise else -12 * max(0, r['cer'] - 0.02) - 0.1 * max(0, r['lost'] - 5) - (5 if leak else 0)
    # voice
    r['sim'] = round(float(np.dot(e[:192], np.asarray(ref['spk'], np.float32))), 3)
    if 'own' in ref: r['sim'] = round(max(r['sim'], float(np.dot(e[:192], ref['own'])) - 0.08), 3)
    floor = (0.12 if tiny else 0.24 if short else 0.3 if dur < 3 else 0.36) - max(0.1 if raw else 0, 0.45 * heat) - (0.2 if whis else 0) + ref.get('simadj', 0)
    floor = j.get('simmin', -1 if noise else floor)
    if r['sim'] < floor: why.append('voice')
    s += (0.4 if whis or noise else 0.7 if raw else 1) * T['sim'] * min(r['sim'], 0.7) - 5 * max(0, floor + 0.08 - r['sim'])
    # quality
    mf = j.get('mosmin', 0.8 if noise else min(ref.get('mos', 4.4) - 1.2, 1.0 if whis else 1.9 if tiny else 2.2 if raw or j.get('event') else 2.6 if short else max(2.4, 3.0 - 3.5 * heat)) + ref.get('mosadj', 0))
    if (raw or j.get('bark')) and A > 0.85 and r['cer'] < 0.1: mf = min(mf, 1.25)   # the naturalness model underrates shouting
    if r['mos'] < mf: why.append('quality')
    s += (0.3 if whis or noise else 0.7 if raw or j.get('event') else 1) * T['mos'] * min(r['mos'], 4.3) - 1.5 * max(0, mf + 0.3 - r['mos'])
    x = axes(r); base = ref.get('base') or axes(ref)
    if not tiny: s += T['genuine'] * max(-2, min(2, x['genuine'] - base.get('genuine', 0)))
    s -= 0.5 * max(0, a.get('Background_Noise', 0) - 0.9)
    # feeling
    trust = 0.5 if tiny or whis else 1
    r['fit'] = round(fit(j.get('prof'), x, base), 3); r['feel'] = r['fit']
    s += T['fit'] * r['fit'] * trust
    if j.get('tv'):
        d = e[192:] - np.asarray(ref['cmean'], np.float32)
        r['match'] = round(max(-3, min(3, float(d @ vector(j['tv'])) / 0.1)), 2)
        s += T['match'] * max(-2.5, min(2.5, r['match'])) * trust
        r['feel'] = round(r['fit'] + 0.3 * r['match'], 3)
    top = j.get('top', 0.9 if raw else 0.84)
    r['over'] = round(max(0.0, A - top), 3); s -= T['over'] * r['over']
    # pitch and voicing
    r.pop('dst', None)
    if r.get('f0') and ref.get('f0') and not whis and not noise:
        st = 12 * math.log2(r['f0'] / ref['f0']); r['dst'] = round(st, 1); want = j.get('st', 0)
        off = max(0, st - want - 3) + max(0, want - st - 4)
        if not tiny:
            s -= 0.1 * off + 0.2 * max(0, off - 5)
            if st > j.get('rise', 15 if raw else 12) + max(0, 3 - (ref['f0'] - 90) / 15) or st < -10: why.append('pitch')
    if whis: s += 5 * max(0, ref.get('voiced', 0.75) - r['voiced'])
    if j.get('live') and not tiny: s += 0.06 * min(r['sd'], 5)
    # timing
    q = math.log(max(0.1, dur - r['idle']) / (j['exp'] * T['pace'])); r['q'] = round(q, 2)
    s -= T['drag'] * 3 * max(0, abs(q) - (0.25 if n > 4 else 0.45))
    if n > 4: s -= 5 * max(0, -q - 0.45)
    if (q > (0.8 if n > 4 else 1.15) or q < -0.7) and not (n <= 2 and dur < 3) and not (noise and dur < 5): why.append('length')
    lim = j.get('gap', 1.2)
    s -= 1.2 * max(0, r['gap'] - lim)
    if r['gap'] > lim + 2.2: why.append('pause')
    if not j.get('event') and not noise and n > 1:
        s -= 1.5 * max(0, r.get('w0', 0) - 1.1) + 1.5 * max(0, r.get('w1', 0) - 1.8)
        if r.get('w0', 0) > 2.6 or r.get('w1', 0) > 3.8: why.append('stray')
    if r.get('cut'): why.append('cutoff'); s -= 5
    r.update(score=round(float(s), 3), ok=not why, why=','.join(why))
    return r


def best(takes):
    return max(range(len(takes)), key=lambda i: (takes[i]['ok'], takes[i]['score'])) if takes else None


def heated(t):
    """Whether a take ran away into a shriek."""
    return 'attr' in t and (t.get('A', 0) > 0.95 or (t.get('A', 0) > 0.85 and t.get('mos', 4) < 2.4) or t.get('dst', 0) > 14)


def wording(t, temper=0.0):
    """The prompt for a take: its milder wording when this voice has lately been running away with raised lines."""
    return t['mild'] if t.get('mild') and temper > 0.4 else t['text']


def learn(temper, t, said, o):
    if not t.get('mild') or 'attr' not in o: return temper
    if said == t['mild']: return min(1, temper + 0.1) if heated(o) else max(0, temper - (0.15 if o.get('feel', 1) < 0.3 else 0.04))
    return 0.75 * temper + 0.25 * heated(o)


def overdone(t, j=None):
    """Played too hard. Heated lines are allowed more heat before another take is spent on them."""
    if j and j.get('raw'): return t.get('over', 0) > 0.1 and t.get('mos', 4) < 3.0 or t.get('dst', 0) > 16
    return t.get('over', 0) > 0.04 or t.get('dst', 0) > 12


def upcoming(j, takes, tune=None):
    """Indices of the takes to record next; empty when the line is done.
    A take's `if` says when it helps: 'more' after a usable but flat take, 'soft' after one played too hard,
    'brisk' after a drawn-out one, 'bad' after a failure, 'last' when nothing else worked."""
    T = {**TUNE, **(tune or {})}
    have = {t['i'] for t in takes}; least = min(j.get('min', 1), len(j['takes']))
    first = [i for i in range(least) if i not in have]
    if first: return first
    left = [i for i in range(len(j['takes'])) if i not in have]
    if not left or len(takes) >= j.get('max', least + (3 if j.get('key') else 2)): return []
    kind = lambda i: j['takes'][i].get('if')
    good = [t for t in takes if t['ok']]
    if not good:
        t = max(takes, key=lambda t: t['score']); why = t['why']
        hot = any(w in why for w in ('voice', 'quality', 'pitch')) or overdone(t)
        rank = {'soft': 0, 'bad': 1, None: 1, 'brisk': 2, 'last': 3} if hot else {'brisk': 0, 'bad': 1, None: 1, 'soft': 2, 'last': 3} if 'length' in why and t.get('q', 0) > 0 else {'bad': 0, None: 0, 'soft': 1, 'brisk': 2, 'last': 3}
        c = sorted((i for i in left if kind(i) != 'more'), key=lambda i: rank.get(kind(i), 2))
        return c[:2 if len(takes) == least and j.get('key') else 1]
    if len(takes) >= least + T['extra'] + (1 if j.get('key') else 0): return []
    top = max(good, key=lambda t: t['score'])
    want = 'soft' if overdone(top, j) else 'brisk' if top.get('q', 0) > 0.55 and j['words'] > 4 else 'more' if top['feel'] < j.get('floor', T['floor']) else None
    if not want: return []
    return [i for i in left if kind(i) == want][:1]


# ------------------------------------------------------------------ resting delivery
def observe(seen, j, r, e):
    """Remembers how a voice sounds in performance."""
    if 'attr' not in r or r['dur'] < 1.5 or r.get('cer', 1) > 0.2 or j.get('whis') or j.get('noise'): return
    x = axes(r); prof = j.get('prof') or {}
    seen.setdefault(j['voice'], []).append(({a: v - 0.5 * prof.get(a, 0) for a, v in x.items()}, np.asarray(e, np.float32)))
    del seen[j['voice']][:-200]


def settle(refs, seen):
    """Each voice's resting delivery is the average of its own takes once there are enough of them.
    A voice with few takes borrows the drift the others show from reference to performance."""
    drift = {}
    for v, xs in seen.items():
        if v in refs:
            b0 = axes(refs[v])
            for x, _ in xs:
                for a in b0: drift.setdefault(a, []).append(x[a] - b0[a])
    drift = {a: float(np.mean(d)) * min(1, len(d) / 30) for a, d in drift.items()}
    for v, r in refs.items():
        xs = seen.get(v, []); w = min(1, len(xs) / 15); b0 = axes(r)
        r['base'] = {a: round((1 - w) * (b0[a] + drift.get(a, 0)) + (w * float(np.mean([x[a] for x, _ in xs])) if xs else 0), 3) for a in b0}
        cm = np.array(r.setdefault('cmean0', r['cmean']))
        if xs: r['cmean'] = [round(float(z), 4) for z in (1 - w) * cm + w * np.mean([e[192:] for _, e in xs], 0)]
        if len(xs) >= 8:
            own = np.mean([e[:192] for _, e in xs], 0); r['own'] = [round(float(z), 4) for z in own / np.linalg.norm(own)]
    return refs
