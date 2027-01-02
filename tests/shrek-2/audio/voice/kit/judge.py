# Rates a take against the performance its line asks for.
# Hard checks: the right words, the right voice, clean audio and a plausible length.
# Soft score: how well the delivery lands on the intended feeling without overplaying it.
import base64, json, math, os
import numpy as np
from moods import MOODS, RAW

AX = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'axes.json')))
_AX = {a: ([(h.lstrip('-'), -1 if h[0] == '-' else 1, *AX['heads'][h.lstrip('-')]) for h in v.split()], c) for a, (v, c) in AX['axes'].items()}
TUNE = dict(fit=1.5, match=0.5, genuine=0.25, cart=0.15, mos=0.6, sim=2.2, floor=-9.0, shift=0.0, extra=1)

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
    """How far a take moved from the speaker's rest toward the wanted profile, about -1.5..1.5."""
    prof = j.get('feel') or MOODS[j['mood']]['feel']
    if not prof: return 0.0
    k = j.get('k', 1.0); tot = wsum = 0.0
    for a, w in prof.items():
        d = (x[a] - base.get(a, 0)) * (1 if w > 0 else -1); goal = abs(w) * k
        cap = goal * 1.3 + 0.4
        v = (d if d < cap else cap + 0.1 * min(2.0, d - cap)) if d > 0 else max(d, -2.0)  # diminishing credit past the goal
        tot += v * goal; wsum += goal
    return tot / wsum

def beat_at(o, f):
    """The pause nearest fraction f of the spoken characters: (time, length) or None."""
    ws, gaps = o.get('ws') or [], o.get('gaps') or []
    if len(ws) < 2: return None
    n = [len(w) + 1 for w, _ in ws]; tot = sum(n); acc = 0; best = None
    for i in range(1, len(ws)):
        acc += n[i - 1]; d = abs(acc / tot - f)
        if best is None or d < best[0]: best = (d, i)
    i = best[1]; a, b = ws[i - 1][1], ws[i][1] + 0.15
    near = [g for g in gaps if g[0] + g[1] > a and g[0] < b]
    if near:
        g = max(near, key=lambda g: g[1]); return (g[0] + g[1] / 2, g[1])
    return (ws[i][1], 0.0)

def ceiling(j, r=None):
    """Arousal above which a take sounds overplayed for this line."""
    if 'top' in j: return j['top']
    m, k = j['mood'], j.get('k', 1.0); up = (r or {}).get('hot', 0)
    if j.get('who') == 'narr': return 0.8 if m in RAW else 0.74
    if m in ('shout', 'fury'): return up + 0.93
    return up + ((0.91 if k > 1.1 or j.get('loud') else 0.88) if m in RAW else 0.88 if j.get('loud') else 0.83)

def rate(j, o, e, r, tune=None):
    T = {**TUNE, **(tune or {})}
    sp, w = o['speech'], j['words']
    if sp < 0.15 or 'tr' not in o: o.update(score=-99.0, ok=False, why='silent', fit=-9.0, sim=0.0); return o
    m = MOODS[j['mood']]; k = j.get('k', 1.0)
    narr = j.get('who') == 'narr'
    raw = j['mood'] in RAW or j.get('raw', False) or (j.get('loud', False) and not narr)
    tiny = sp < 1.4; why = []
    x = axes(o); base = r.get('base', {})
    ev = j.get('event') and not o.get('dry')
    # Heated delivery lowers both speaker similarity and predicted naturalness.
    heat = max(0.0, min(0.3, o['A'] - 0.65))

    # words
    tol = j.get('tol', 0.1 if w > 6 else 0.15 if w > 4 else 0.25 if w > 2 else 0.45) + (0.04 if raw else 0) + r.get('tol', 0)
    slack = j.get('slack', 0)
    if o['miss'] > tol or o['lost'] > (11 if w > 5 else 8) + slack or (w > 4 and o.get('edge', 0) > 7 + slack): why.append('words')
    s = -12 * max(0, o['miss'] - 0.02)

    # identity
    o['sim'] = round(float(np.dot(e[:192], np.asarray(r['spk'], np.float32))), 3)
    floor = (0.12 if tiny else 0.24 if sp < 2 else 0.3 if sp < 3 else 0.36) - max(0.1 if raw else 0, 0.45 * heat) + r.get('simadj', 0) + j.get('simadj', 0)
    if o['sim'] < floor: why.append('voice')
    s += (0.7 if raw else 1) * T['sim'] * min(o['sim'], 0.7) - 5 * max(0, floor + 0.08 - o['sim'])

    # naturalness
    mf = (1.8 if tiny else 2.4 if raw or ev else 2.8 if sp < 2 else max(2.5, (2.8 if j.get('airy') else 3.2) - 3.5 * heat)) + r.get('mosadj', 0) + j.get('mosadj', 0)
    # A true whisper scores poorly on naturalness. Keep a clear one, but look for a voiced stage whisper too.
    o['breathy'] = bool(j.get('raw') and o['mos'] < mf and o['mos'] > 1.2 and o.get('voiced', 1) < 0.45 and o['miss'] < 0.06)
    if o['mos'] < mf and not o['breathy']: why.append('quality')
    s += (0.7 if raw or j.get('event') else 1) * T['mos'] * min(o['mos'], 4.3) - 1.5 * max(0, mf + 0.3 - o['mos'])
    if ev: s += 0.6  # a laugh or sigh is worth keeping when it sounds clean
    if not tiny:
        s += T['genuine'] * max(-2, min(2, x['genuine'] - base.get('genuine', 0)))
        s -= T['cart'] * max(0, x['cart'] - base.get('cart', 0) - (1.5 if raw else 1.0))
        s -= 0.5 * max(0, o['tr'].get('Background_Noise', 0) - 0.8)

    # feeling
    fit = feeling(j, x, base); own = o['own'] = bool(j.get('own'))  # a written note may depart from the stock profile
    if j.get('tv') and r.get('clap'):
        d = e[192:] - np.asarray(r['clap'], np.float32)
        o['match'] = round(float(d @ vector(j['tv'])) / 0.1, 2)
        s += T['match'] * (1.3 if own else 1) * max(-2.5, min(2.5, o['match'])) * (0.5 if tiny else 1)
    o['fit'] = round(fit, 3); s += T['fit'] * (0.8 if own else 1) * fit * (0.5 if tiny else 1)
    o['over'] = round(max(0.0, o['A'] - ceiling(j, r)), 3)
    if o['A'] > 0.8 and o['mos'] < 3.4 + r.get('mosadj', 0) and not tiny and not j.get('wild'): o['over'] = round(max(o['over'], (3.6 - o['mos']) * 0.1), 3)  # strain
    s -= 18 * o['over']

    # pitch
    o.pop('st', None)
    if o['f0'] and r.get('f0') and not tiny and not o['breathy']:
        st = 12 * math.log2(o['f0'] / r['f0']); o['st'] = round(st, 1)
        want = j.get('st', m['st'] * k) * 1.4 * (0.8 if narr else 1)
        leap = 5 if j.get('wild') else 0
        s -= 0.08 * max(0, abs(st - want) - 3) + 0.25 * max(0, st - (9 if narr else 11) - leap)  # a leap of an octave strains
        if st > (14 if narr else 17) + leap or st < -11: why.append('pitch')

    # timing
    q = math.log(max(0.1, sp - o['idle']) / max(0.5, j['exp'] - (j.get('evs', 0.7) if j.get('event') and o.get('dry') else 0))) - r.get('q', 0); o['q'] = round(q, 3)
    s -= 3 * max(0, abs(q) - (0.25 if w > 4 else 0.45))
    loose = 0.3 if j.get('wild') else 0
    if (q > (0.85 if w > 4 else 1.2) + loose or q < -0.7 - loose) and not (w <= 2 and sp < 3 + 3 * loose): why.append('length')
    # comic timing: prefer the take that holds the marked beat
    if j.get('pauses') and o.get('ws'):
        held = [beat_at(o, f) for f in j['pauses']]
        o['held'] = [round(h[1], 2) if h else 0 for h in held]
        s += sum(0.8 * min(1, max(0, (g - 0.12) / 0.35)) for g in o['held']) / len(held)
    lim = 1.2 + (0.6 if j.get('beat') else 0)
    s -= 1.2 * max(0, o['gap'] - lim)
    if o['gap'] > lim + 2: why.append('pause')
    if not ev and not j.get('noise'):  # stray sound before or after the words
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
    return 0.8 * t['fit'] + 0.35 * m if t.get('own') else t['fit'] + 0.2 * m

def overdone(j, t):
    """A take that was played too hard."""
    if 'A' not in t: return False
    if t.get('breathy'): return True
    return t.get('over', 0) > 0.05 or t.get('st', 0) > (10 if j.get('who') == 'narr' else 18 if j.get('wild') else 13)

def short(j, t, T):
    """A usable take that fell short of its direction."""
    return 'floor' in j and landed(t) < j['floor'] + T['shift']

def enough(j, takes, tune=None):
    """Stop once the minimum is recorded and a good take carries the feeling."""
    T = {**TUNE, **(tune or {})}
    good = [t for t in takes if t['ok']]; least = j.get('min', 1)
    if len(takes) < least or not good: return False
    if len(good) >= least + T['extra'] or len(takes) >= j.get('max', 9): return True
    return not short(j, max(good, key=lambda t: t['score']), T)
