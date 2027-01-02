# Rates a take against the performance its line asks for.
# Hard checks: the right words, the right voice, clean audio and a plausible length.
# Soft score: how well the delivery lands on the intended feeling without overplaying it.
import base64, json, math, os
import numpy as np
from moods import MOODS, RAW, BREATHY

AX = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'axes.json')))
_AX = {a: ([(h.lstrip('-'), -1 if h[0] == '-' else 1, *AX['heads'][h.lstrip('-')]) for h in v.split()], c) for a, (v, c) in AX['axes'].items()}
TUNE = dict(fit=1.8, match=0.6, genuine=0.25, cart=0.25, mos=0.5, sim=2.0, floor=-9.0, extra=1)

def axes(o):
    """A take's delivery on each axis, in spreads around the average take."""
    t = {**o['tr'], 'A': o['A'], 'D': o['D'], 'V': o['V']}
    return {a: sum(s * (t[h] - m) / d for h, s, m, d in hs) / len(hs) / c for a, (hs, c) in _AX.items()}

def describe(texts):
    """Directions as vectors that contrast each with the average direction."""
    import listen as L
    out = []
    for i in range(0, len(texts), 32):
        for v in L.describe([f'The speaker sounds {t}.' for t in texts[i:i + 32]]):
            v = v - np.array(AX['desc'], np.float32); v = v / (np.linalg.norm(v) + 1e-9)
            out.append(base64.b64encode(np.round(v / np.abs(v).max() * 127).astype(np.int8).tobytes()).decode())
    return out

def vector(t):
    v = np.frombuffer(base64.b64decode(t), np.int8).astype(np.float32); return v / (np.linalg.norm(v) + 1e-9)

def feeling(j, x, base):
    """How far a take moved from the speaker's rest toward the wanted profile, about -1.5..2.2."""
    prof = MOODS[j['mood']]['feel']
    if not prof: return 0.0
    k = j.get('k', 1.0); tot = wsum = 0.0
    for a, w in prof.items():
        d = (x[a] - base.get(a, 0)) * (1 if w > 0 else -1); goal = abs(w) * k
        cap = goal * 1.3 + 0.4
        v = (d if d < cap else cap + 0.25 * min(2.0, d - cap)) if d > 0 else max(d, -2.0)  # diminishing credit past the goal
        tot += v * goal; wsum += goal
    return tot / wsum

def ceiling(j):
    """Arousal above which a take sounds overplayed for this line."""
    if 'top' in j: return j['top']
    m, k = j['mood'], j.get('k', 1.0)
    if j.get('who') == 'narr': return 0.8 if m in RAW else 0.74
    return (0.9 if k > 1.1 or j.get('loud') else 0.86) if m in RAW else 0.86 if j.get('loud') else 0.8

def rate(j, o, e, r, tune=None):
    T = {**TUNE, **(tune or {})}
    sp, w = o['speech'], j['words']
    if sp < 0.15 or 'tr' not in o: o.update(score=-99.0, ok=False, why='silent', fit=-9.0, sim=0.0); return o
    m = MOODS[j['mood']]; k = j.get('k', 1.0)
    narr = j.get('who') == 'narr'
    raw = j['mood'] in RAW or (j.get('loud', False) and not narr)
    tiny = sp < 1.4; why = []
    x = axes(o); base = r.get('base', {})
    # Heated delivery lowers both speaker similarity and predicted naturalness.
    heat = max(0.0, min(0.3, o['A'] - 0.65))

    # words
    tol = j.get('tol', 0.1 if w > 6 else 0.15 if w > 4 else 0.25 if w > 2 else 0.45) + (0.04 if raw else 0) + r.get('tol', 0)
    if o['miss'] > tol or o['lost'] > (11 if w > 5 else 8) or (w > 4 and o.get('edge', 0) > 7): why.append('words')
    s = -12 * max(0, o['miss'] - 0.02)

    # identity
    o['sim'] = round(float(np.dot(e[:192], np.asarray(r['spk'], np.float32))), 3)
    floor = (0.12 if tiny else 0.24 if sp < 2 else 0.3 if sp < 3 else 0.36) - max(0.1 if raw else 0, 0.45 * heat) + r.get('simadj', 0)
    if o['sim'] < floor: why.append('voice')
    s += (0.7 if raw else 1) * T['sim'] * min(o['sim'], 0.7) - 5 * max(0, floor + 0.08 - o['sim'])

    # naturalness
    mf = (2.0 if tiny else 2.3 if raw or j.get('event') else 2.8 if sp < 2 else max(2.4, (2.8 if j.get('airy') else 3.2) - 3.5 * heat)) + r.get('mosadj', 0)
    # a few gasped or murmured words score low on naturalness however well they are played
    if w <= 4 and sp < 3.2 and (raw or j['mood'] in BREATHY or j.get('event')): mf = min(mf, 1.8)
    if o['mos'] < mf: why.append('quality')
    s += (0.7 if raw or j.get('event') else 1) * T['mos'] * min(o['mos'], 4.3) - 1.5 * max(0, mf + 0.3 - o['mos'])
    if not tiny:
        s += T['genuine'] * max(-2, min(2, x['genuine'] - base.get('genuine', 0)))
        s -= T['cart'] * max(0, x['cart'] - base.get('cart', 0) - (1.5 if raw else 1.0))
        s -= 0.5 * max(0, o['tr'].get('Background_Noise', 0) - 0.8)

    # feeling
    # A hand-written direction often departs from its mood's stock profile, so its own wording counts for more.
    fit = feeling(j, x, base); own = o['own'] = bool(j.get('own')); trust = 0.5 if tiny else 1
    if j.get('tv') and r.get('clap'):
        d = e[192:] - np.asarray(r['clap'], np.float32)
        o['match'] = round(float(d @ vector(j['tv'])) / 0.1, 2)
        s += T['match'] * (1.4 if own else 1) * max(-2.5, min(2.5, o['match'])) * trust
    o['fit'] = round(fit, 3); s += T['fit'] * (0.8 if own else 1) * fit * trust
    top = ceiling(j); o['over'] = round(max(0.0, o['A'] - top), 3)
    s -= 10 * o['over']

    # pitch
    o.pop('st', None)
    if o['f0'] and r.get('f0') and not tiny:
        st = 12 * math.log2(o['f0'] / r['f0']); o['st'] = round(st, 1)
        want = m['st'] * k * (0.8 if narr else 1)
        off = st - want - 3 if st > want else want - st - 3
        s -= 0.08 * max(0, off)
        if st > (14 if narr else 17) or st < -11: why.append('pitch')

    # timing
    q = math.log(max(0.1, sp - o['idle']) / j['exp']); o['q'] = round(q, 3)
    s -= 3 * max(0, abs(q) - (0.25 if w > 4 else 0.45))
    if (q > (0.85 if w > 4 else 1.2) or q < -0.7) and not (w <= 2 and sp < 3): why.append('length')
    lim = 1.2 + (0.5 if j.get('beat') else 0)
    s -= 1.2 * max(0, o['gap'] - lim)
    if o['gap'] > lim + 2: why.append('pause')
    if not j.get('event'):  # stray sound before or after the words
        lead = 1.8 if j.get('airy') else 1.0
        s -= 1.5 * max(0, o.get('w0', 0) - lead) + 1.5 * max(0, o.get('w1', 0) - 1.6)
        if o.get('w0', 0) > lead + 1.5 or o.get('w1', 0) > 3.5: why.append('stray')
    if o.get('capped'): why.append('cutoff'); s -= 5
    o.update(score=round(float(s), 3), ok=not why, why=','.join(why))
    return o

def best(takes):
    return max(range(len(takes)), key=lambda i: (takes[i]['ok'], takes[i]['score'])) if takes else None

def landed(t):
    """How well a take carries its direction, from both measures of feeling."""
    m = max(-2.5, min(2.5, t.get('match', 0)))
    return 0.8 * t['fit'] + 0.35 * m if t.get('own') else t['fit'] + 0.25 * m

def overdone(j, t):
    """A take that was played too hard."""
    if 'A' not in t: return False
    return t.get('over', 0) > 0.05 or t.get('st', 0) > (10 if j.get('who') == 'narr' else 13)

def enough(j, takes, tune=None):
    """Stop once the minimum is recorded and a good take carries the feeling."""
    T = {**TUNE, **(tune or {})}
    good = [t for t in takes if t['ok']]; least = j.get('min', 1)
    if len(takes) < least or not good: return False
    if len(good) >= least + T['extra'] or len(takes) >= j.get('max', 9): return True
    return max(landed(t) for t in good) >= j.get('floor', T['floor'])
