"""Notation, harmony helpers and the mixer that turns a Score into looping stems."""
import re, itertools
from fractions import Fraction
import numpy as np
from dsp import *
import orchestra as O
from orchestra import midi

PC = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
QUAL = {
    '': [0, 4, 7], 'm': [0, 3, 7], 'dim': [0, 3, 6], 'aug': [0, 4, 8], 'sus': [0, 5, 7], 'sus2': [0, 2, 7], '5': [0, 7],
    '7': [0, 4, 7, 10], 'maj7': [0, 4, 7, 11], 'm7': [0, 3, 7, 10], 'mmaj7': [0, 3, 7, 11], 'm7b5': [0, 3, 6, 10], 'dim7': [0, 3, 6, 9],
    '6': [0, 4, 7, 9], 'm6': [0, 3, 7, 9], 'add9': [0, 4, 7, 14], 'madd9': [0, 3, 7, 14], '9': [0, 4, 7, 10, 14], 'm9': [0, 3, 7, 10, 14],
    'maj9': [0, 4, 7, 11, 14], 'm11': [0, 3, 7, 10, 14, 17], '7b9': [0, 4, 7, 10, 13], '7#9': [0, 4, 7, 10, 15], '7b13': [0, 4, 10, 14, 20],
    '13': [0, 4, 10, 14, 21], '69': [0, 4, 7, 9, 14], 'm69': [0, 3, 7, 9, 14], 'maj7#11': [0, 4, 7, 11, 18], '7sus': [0, 5, 7, 10],
    'mmaj9': [0, 3, 7, 11, 14], 'aug7': [0, 4, 8, 10], 'mb6': [0, 3, 7, 8], '7alt': [0, 4, 10, 13, 20],
}


def pc(s): return (PC[s[0]] + s[1:].count('#') - s[1:].count('b')) % 12


class Chord:
    def __init__(s, name, tr=0):
        m = re.fullmatch(r'([A-G][#b]?)([^/]*)(?:/([A-G][#b]?))?', name)
        if not m or m[2] not in QUAL: raise ValueError(name)
        s.name = name; s.root = (pc(m[1]) + tr) % 12; s.iv = QUAL[m[2]]; s.q = m[2]
        s.bass = (pc(m[3]) + tr) % 12 if m[3] else s.root
        s.pcs = [(s.root + i) % 12 for i in s.iv]

    def low(s, lo=36): return near(s.bass, lo)
    def r(s, lo=48): return near(s.root, lo)
    def tones(s, lo): b = near(s.root, lo); return [b + i for i in s.iv]
    def has(s, m): return m % 12 in s.pcs or m % 12 == s.bass


def near(p, lo):
    """Lowest pitch of class p at or above lo."""
    return lo + (p - lo) % 12


def closest(p, ref):
    c = near(p % 12, int(ref) - 6); return c


def prog(text, beats=4, tr=0):
    """'Dm | Bb:2 A7:2 | Gm' -> [(start, dur, Chord)]"""
    out, t = [], 0.0
    for bar in text.split('|'):
        toks = bar.split()
        if not toks: continue
        fixed = sum(float(k.split(':')[1]) for k in toks if ':' in k); free = [k for k in toks if ':' not in k]
        for k in toks:
            n, _, d = k.partition(':'); d = float(d) if d else (beats - fixed) / len(free)
            out.append((t, d, Chord(n, tr))); t += d
    return out


def at(P, t):
    L = P[-1][0] + P[-1][1]; t %= L
    for st, d, c in P:
        if st <= t + 1e-6 < st + d: return c
    return P[-1][2]


def shiftP(P, by): return [(a + by, d, c) for a, d, c in P]


def voice(c, n=4, lo=52, hi=72, prev=None, rootless=False):
    """Close-ish voicing with smooth leading."""
    pcs = list(dict.fromkeys(c.pcs))
    if rootless and len(pcs) > n: pcs = pcs[1:]
    if len(pcs) > n:  # drop the fifth first
        fifth = (c.root + 7) % 12
        if fifth in pcs: pcs.remove(fifth)
        pcs = pcs[:n]
    while len(pcs) < n: pcs = pcs + list(c.pcs)[:n - len(pcs)]
    cands = []
    opts = [[m for m in range(lo, hi + 1) if m % 12 == p] for p in pcs]
    for combo in itertools.product(*opts):
        v = sorted(combo)
        if len(set(v)) < n or v[-1] - v[0] > 16: continue
        if any(b - a < 3 and a < 55 for a, b in zip(v, v[1:])): continue
        if any(b - a == 1 for a, b in zip(v, v[1:])) and c.q not in ('mb6',): continue
        cost = abs(np.mean(v) - (lo + hi) / 2) * .5 + (v[-1] - v[0]) * .1
        if prev and len(prev) == n: cost += sum(abs(a - b) for a, b in zip(v, prev))
        cands.append((cost, v))
    return min(cands)[1] if cands else sorted(near(p, lo) for p in pcs)


def voicings(P, n=4, lo=52, hi=72, rootless=False):
    out, prev = [], None
    for _ in range(2):
        out = []
        for st, d, c in P: prev = voice(c, n, lo, hi, prev, rootless); out.append((st, d, prev))
    return out


def mel(text, tr=0):
    """'D5:1.5 E5:.5 r:1 F5+A5:2' -> [(start, dur, [pitches])]. A trailing ' marks a detached note, > an accent, ~ ties."""
    out, t, d = [], 0.0, 1.0
    for tok in text.replace('|', ' ').split():
        acc = '>' in tok; det = "'" in tok; tok = tok.replace('>', '').replace("'", '')
        n, _, ds = tok.partition(':')
        if ds: d = float(Fraction(ds)) if '/' in ds else float(ds)
        if n != 'r': out.append((t, d, [midi(p) + tr for p in n.split('+')], acc, det))
        t += d
    return out


def length(text):
    t, d = 0.0, 1.0
    for tok in text.replace('|', ' ').replace("'", '').replace('>', '').split():
        _, _, ds = tok.partition(':')
        if ds: d = float(Fraction(ds)) if '/' in ds else float(ds)
        t += d
    return t


SCALES = {'min': [0, 2, 3, 5, 7, 8, 10], 'harm': [0, 2, 3, 5, 7, 8, 11], 'maj': [0, 2, 4, 5, 7, 9, 11], 'dor': [0, 2, 3, 5, 7, 9, 10],
          'phr': [0, 1, 3, 5, 7, 8, 10], 'lyd': [0, 2, 4, 6, 7, 9, 11], 'mix': [0, 2, 4, 5, 7, 9, 10]}


class Part:
    def __init__(s, sc, name, inst, gain, pan, send, layer, o):
        s.sc, s.name, s.inst, s.gain, s.pan, s.send, s.layer, s.o = sc, name, inst, gain, pan, send, layer, o
        s.ev, s.auto, s.raw = [], None, []

    def n(s, t, d, p, v=.6, **k):
        if isinstance(p, (list, tuple)):
            for q in p: s.n(t, d, q, v, **k)
            return s
        s.ev.append(dict(t=t, d=d, p=midi(p) if s.inst != 'kit' else p, v=v, **k)); return s

    def m(s, t, text, v=.6, tr=0, k=1.0, legato=True, arc=.12, **kw):
        """Play a melody. Dynamics arch over each phrase."""
        M = mel(text, tr) if isinstance(text, str) else [(a, d, [p + tr for p in ps], ac, de) for a, d, ps, ac, de in text]
        if not M: return t
        # split into phrases at rests
        phrases, cur = [], [M[0]]
        for e in M[1:]:
            if e[0] - (cur[-1][0] + cur[-1][1]) > .4: phrases.append(cur); cur = [e]
            else: cur.append(e)
        phrases.append(cur)
        for ph in phrases:
            a, b = ph[0][0], ph[-1][0] + ph[-1][1]; ps = [e[2][0] for e in ph]; lo, hi = min(ps), max(ps)
            for i, (st, d, pp, ac, de) in enumerate(ph):
                u = (st - a) / max(b - a, 1e-6); h = (pp[0] - lo) / max(hi - lo, 1)
                vv = v + arc * (np.sin(np.pi * min(1, u * 1.15)) - .5) + arc * .6 * (h - .5) + (.15 if ac else 0)
                nxt = ph[i + 1] if i + 1 < len(ph) else None
                tie = legato and nxt is not None and not de and nxt[2][0] != pp[0]
                for p in pp:
                    s.n(t + st * k, d * k * (.5 if de else 1), p, float(np.clip(vv, .05, 1)), line=legato and len(pp) == 1, tie=tie, **kw)
        return t + (length(text) if isinstance(text, str) else M[-1][0] + M[-1][1]) * k

    def pad(s, V, v=.5, off=0, tr=0, **kw):
        """Sustained chords; common tones are held over."""
        held = {}
        for st, d, ps in V:
            ps = [p + tr for p in ps]
            for p in list(held):
                if p not in ps or abs(held[p]['t'] + held[p]['d'] - (st + off)) > 1e-6: del held[p]
            for p in ps:
                if p in held: held[p]['d'] += d
                else: s.n(st + off, d, p, v, **kw); held[p] = s.ev[-1]
        return s

    def dyn(s, pts):
        """Expression curve over the whole part: [(beat, gain)]."""
        s.auto = pts; return s

    def hit(s, t, name, v=.6, **k): s.ev.append(dict(t=t, d=0, p=name, v=v, **k)); return s

    def pat(s, t, name, pattern, step=.5, v=.6, rep=1, **k):
        """'x..o..X.' x normal, X accent, o ghost."""
        L = {'x': 1, 'X': 1.3, 'o': .55, 'g': .35}
        for r in range(rep):
            for i, ch in enumerate(pattern.replace(' ', '')):
                if ch in L: s.hit(t + (r * len(pattern.replace(' ', '')) + i) * step, name, min(1, v * L[ch]), **k)
        return s

    def audio(s, t, x, g=1.0): s.raw.append((t, x, g)); return s


class Score:
    def __init__(s, name, bpm, bars, meter=4, swing=0.0, hall=2.8, wet=1.0, damp=.5, loop=True, tail=8, human=1.0):
        s.name, s.bpm, s.bars, s.meter, s.swing = name, bpm, bars, meter, swing
        s.hall, s.wet, s.damp, s.loop, s.tail, s.human = hall, wet, damp, loop, tail, human
        s.parts = {}; s.r = rng(name); s.layer_bars = {}; s.post = {}; s.shape = None

    @property
    def beats(s): return s.bars * s.meter
    @property
    def spb(s): return 60 / s.bpm
    def bar(s, i): return i * s.meter

    def part(s, name, inst=None, gain=0.0, pan=None, send=.3, layer=0, **o):
        inst = inst or name
        if pan is None: pan = O.DEFS[inst][2].get('pan', 0) if inst in O.DEFS else 0
        p = Part(s, name, inst, gain, pan, send, layer, o); s.parts[name] = p; return p

    def arc(s, pts, depth=1.0):
        """Long-range dynamics for the whole base layer: [(position 0..1, dB)]. The ends are tied together."""
        pts = sorted(pts)
        if pts[0][0] > 0: pts.insert(0, (0, pts[-1][1]))
        if pts[-1][0] < 1: pts.append((1, pts[0][1]))
        s.shape = [(u, g * depth) for u, g in pts]

    def sec(s, b):
        if s.swing:
            i = np.floor(b); f = b - i; w = .5 + s.swing / 6
            f = f / .5 * w if f < .5 else w + (f - .5) / .5 * (1 - w); b = i + f
        return b * s.spb

    def render_part(s, P):
        nb = s.layer_bars.get(P.layer, s.bars) * s.meter
        n = int(round(nb * s.spb * SR)); buf = np.zeros((n + N(s.tail), 2), np.float32)
        r = rng(s.name + P.name); hum = s.human * P.o.get('human', 1)

        def add(x, t):
            if t < 0:
                k = min(len(x), int(round(-t * SR)))
                if s.loop: put(buf, x[:k], (n - k) / SR)
                x = x[k:]; t = 0
            put(buf, x, t)
        evs = sorted(P.ev, key=lambda e: e['t'])
        if P.inst == 'kit':
            for e in evs:
                t = s.sec(e['t']) + r.normal(0, .004) * hum
                x = O.hit(e['p'], float(np.clip(e['v'] * r.uniform(.93, 1.07), .02, 1.2)), r, e.get('semi', 0), e.get('max', 6))
                if e.get('rev'): x = fade(x[::-1].copy(), .05, .01); t -= len(x) / SR
                if 'len' in e: x = fade(x[:N(e['len'] * s.spb)], e.get('fi', 0), e.get('fo', .08))
                if 'pan' in e: x = pan(x, e['pan'])
                add(x, t)
        elif P.inst != 'raw':
            I = O.inst(P.inst); ens = P.o.get('ens', I.o.get('ens', 1)); prev = None
            for e in evs:
                t0, t1 = s.sec(e['t']), s.sec(e['t'] + e['d']); d = max(.03, t1 - t0)
                j = r.normal(0, .007) * hum; v = float(np.clip(e['v'] + r.normal(0, .025) * hum, .03, 1))
                kw = {k: e[k] for k in ('att', 'rel', 'shape', 'bend', 'hold') if k in e}
                for k in ('att', 'rel', 'shape', 'hold'):
                    if k in P.o and k not in kw: kw[k] = P.o[k]
                leg = False; pv = None
                if I.kind == 's':
                    if e.get('line') and prev is not None and prev.get('tie') and abs(prev['t'] + prev['d'] - e['t']) < .05: leg, pv = True, prev['p']
                    if e.get('tie'): kw['rel'] = I.o.get('leg', .1) * 1.1; d = d - I.o.get('leg', .1) * .5
                    if 'shape' not in kw and d > 1.2 and not P.o.get('flat'):
                        kw['shape'] = [(0, .8), (.4, 1.0), (1, .72)] if not e.get('tie') else [(0, .85), (.5, 1.0), (1, .9)]
                    if e.get('line'): prev = e
                else: kw.pop('att', None); kw.pop('shape', None); kw.pop('rel', None); kw.pop('bend', None)
                if I.kind == 's': kw.pop('hold', None)
                for q in range(ens):
                    det = P.o.get('detune', 0) + ((q - (ens - 1) / 2) * P.o.get('spread', 9) if ens > 1 else 0)
                    y, lead = I.note(e['p'], max(.03, d), v, r, legato=leg, prev=pv, detune=det, **kw)
                    if ens > 1: y = pan(y, (q / (ens - 1) - .5) * 1.1) / np.sqrt(ens)
                    add(y, t0 - lead + j + (r.uniform(0, .018) if q else 0))
        for t, x, g in P.raw: add(stereo(x) * g, s.sec(t))
        if P.auto:
            b, g = zip(*P.auto); tt = np.arange(0, len(buf), 256) / SR / s.spb
            c = np.interp(tt, b, g); c = np.interp(np.arange(len(buf)), np.arange(0, len(buf), 256), c)
            buf = mul(buf, f32(c))
        x = buf
        if 'hp' in P.o: x = hp(x, P.o['hp'])
        if 'lp' in P.o: x = lp(x, P.o['lp'])
        for f, g, q in P.o.get('eq', []): x = peak(x, f, g, q)
        if 'fx' in P.o: x = fit(stereo(P.o['fx'](x)), len(buf))
        if 'width' in P.o: x = width(x, P.o['width'])
        # every part is brought to the same perceived level; `gain` is then its place in the mix
        lvl = active(x)
        x = pan(x, P.pan) * db(-24 - lvl + P.gain if lvl > -90 else 0)
        if s.shape and P.layer == 0 and P.inst != 'raw':
            u, g = zip(*s.shape); k = .6 if P.name.startswith('lead') else 1.0
            pos = (np.arange(0, len(x) + 512, 512) % n) / n
            c = np.interp(pos, u, g)
            c = uniform_filter1d(c, 60, mode='nearest')
            x = mul(x, f32(db(k * np.interp(np.arange(len(x)), np.arange(len(c)) * 512, c))))
        return x, n

    def render(s, report=True):
        stems, sends = {}, {}
        for P in s.parts.values():
            if not P.ev and not P.raw: continue
            x, n = s.render_part(P)
            if report: s.levels = getattr(s, 'levels', {}); s.levels[P.name] = (P.layer, round(active(x), 1))
            if s.loop: x = fold(x, n)
            if P.layer not in stems: stems[P.layer] = np.zeros_like(x); sends[P.layer] = np.zeros_like(x)
            stems[P.layer] += x; sends[P.layer] += x * P.send
        h = ir(s.hall, s.damp, .025, 7)
        out = {}
        for L, x in stems.items():
            snd = hp(sends[L], 140); snd = lp(snd, 7000)
            w = conv(snd, h) * s.wet * 1.6
            if s.loop: y = x + fold(w, len(x))
            else: y = fit(x, len(w)) + w
            if L in s.post: y = s.post[L](y)
            out[L] = f32(y)
        return out


def active(x):
    """Perceived level in dB over the sounding portion of a part."""
    y = shelf(hp(mono(x), 45), 1500, 4); y = shelf(y, 150, -1.5, high=False)
    e = follow(y, .4)[::2205]
    if e.max() <= 1e-7: return -120.
    e = e[e > e.max() * .18]
    return float(todb(np.sqrt(np.mean(e ** 2))))


# ------------------------------------------------------------------ patterns
def arp(part, P, pattern, step=.5, lo=48, v=.5, off=0, accent=None, dur=None, spread=3):
    """pattern indexes the chord tones stacked upward from `lo`; None rests."""
    for st, d, c in P:
        base = sorted({near(p, lo) for p in c.pcs}); stack = [b + 12 * o for o in range(spread) for b in base]
        for i in range(int(round(d / step))):
            k = int(round((st + i * step) / step)) % len(pattern); ix = pattern[k]
            if ix is None: continue
            a = accent[k % len(accent)] if accent else (1.12 if i == 0 else 1)
            part.n(off + st + i * step, dur or step, stack[min(ix, len(stack) - 1)], min(1, v * a))
    return part


def ostinato(part, P, pattern, step=.5, lo=36, v=.6, off=0, accent=None, dur=None, use_root=False):
    """pattern of semitone offsets from each chord's bass; 'c3' style ints are absolute offsets. None rests."""
    for st, d, c in P:
        b = c.r(lo) if use_root else c.low(lo)
        for i in range(int(round(d / step))):
            k = int(round((st + i * step) / step)) % len(pattern); ix = pattern[k]
            if ix is None: continue
            if isinstance(ix, str): ix = {'3': c.iv[1], '5': c.iv[2] if len(c.iv) > 2 else 7, '7': c.iv[3] if len(c.iv) > 3 else 12}[ix] + ((c.root - c.bass) % 12 if not use_root else 0)
            if ix >= 12 and isinstance(pattern[k], str): ix -= 12
            a = accent[k % len(accent)] if accent else 1
            part.n(off + st + i * step, dur or step * .9, b + ix, min(1, v * a))
    return part


def bassline(part, P, lo=36, v=.5, off=0, tr=0, **kw):
    return part.pad([(st, d, [c.low(lo)]) for st, d, c in P], v, off, tr, **kw)


def walk(part, P, lo=31, v=.6, off=0, r=None, two=False):
    r = r or rng('walk'); prev = None
    for i, (st, d, c) in enumerate(P):
        nxt = P[(i + 1) % len(P)][2]
        root = c.low(lo) if prev is None else closest(c.bass, prev)
        while root < lo: root += 12
        while root > lo + 14: root -= 12
        tgt = closest(nxt.bass, root)
        if not two and d == 2:
            part.n(off + st, .92, root, v); part.n(off + st + 1, .92, tgt + (1 if r.random() < .5 else -1) if tgt != root else root + 7, v * .9)
            prev = root; continue
        if two or d < 4:
            part.n(off + st, min(2, d) * .95, root, v)
            if d >= 4: part.n(off + st + 2, 1.9, root + (7 if root + 7 < lo + 19 else -5), v * .9)
            prev = root; continue
        third, fifth = root + c.iv[1], root + c.iv[2]
        if fifth > lo + 19: fifth -= 12; third = root + c.iv[1]
        appr = tgt + (1 if r.random() < .5 else -1)
        if appr == root: appr = tgt + 7 if tgt + 7 < lo + 19 else tgt - 5
        mid = [third, fifth] if r.random() < .6 else [fifth, root + (c.iv[3] if len(c.iv) > 3 else 9) - (12 if root > lo + 8 else 0)]
        for j, p in enumerate([root, *mid, appr]): part.n(off + st + j, .92, p, v * (1.05 if j == 0 else .92))
        prev = appr
    return part


def comp_(part, V, rhythm, v=.5, off=0, roll=0.0, beats=4):
    """rhythm: [(beat in bar, dur, vel scale)]"""
    for st, d, ps in V:
        b0 = np.floor(st / beats) * beats
        while b0 < st + d:
            for t, du, a in rhythm:
                tt = b0 + t
                if st - 1e-6 <= tt < st + d - 1e-6:
                    for j, p in enumerate(ps): part.n(off + tt + j * roll, min(du, st + d - tt + .5), p, v * a)
            b0 += beats
    return part


def strings(s, V, v=.5, gain=-6, off=0, layer=0, tag='', trem=False, **kw):
    """Distribute a voicing over the string sections."""
    secs = {}
    for st, d, ps in V:
        for p in ps:
            n = 'vc' if p < 52 else 'vla' if p < 62 else 'vln'
            secs.setdefault(n, []).append((st, d, p))
    out = []
    for n, evs in secs.items():
        name = n + ('T' if trem else '') + tag
        P = s.parts.get(name) or s.part(name, n + ('T' if trem else ''), gain=gain - 4 * np.log10(len(secs)) * 1.6, layer=layer, send=kw.get('send', .4))
        held = {}
        for st, d, p in evs:
            h = held.get(p)
            if h and abs(h['t'] + h['d'] - (st + off)) < 1e-6: h['d'] += d
            else: P.n(st + off, d, p, v, **{k: x for k, x in kw.items() if k != 'send'}); held[p] = P.ev[-1]
        out.append(P)
    return out


def counter(P, lo, hi, start=None, seed=1, rhythm=((0, 2), (2, 2))):
    """A plain stepwise inner line through the chords."""
    r = rng(seed); cur = start or (lo + hi) // 2; out = []
    for st, d, c in P:
        for t, du in (rhythm if d >= 4 else ((0, d),)):
            opts = [m for m in range(lo, hi + 1) if m % 12 in c.pcs and m != cur]
            opts.sort(key=lambda m: abs(m - cur) + r.uniform(0, 2.5) + abs(m - (lo + hi) / 2) * .15)
            cur = opts[0]; out.append((st + t, du, [cur], False, False))
    return out


def scale_run(root, mode, lo, n):
    sc = SCALES[mode]; out = []; m = lo
    while len(out) < n:
        if (m - root) % 12 in sc: out.append(m)
        m += 1
    return out


def check(s, P, names):
    """Report long or strong-beat melody notes a semitone off the chord, and notes far outside an instrument."""
    msgs = []
    for nm, part in s.parts.items():
        if part.inst not in O.DEFS: continue
        o = O.DEFS[part.inst][2]
        bad = sorted({e['p'] for e in part.ev if not o['lo'] - 2 <= e['p'] <= o['hi'] + 2})
        if bad: msgs.append(f'{nm} out of range {bad}')
        end = max([e['t'] for e in part.ev] or [0]); lim = s.layer_bars.get(part.layer, s.bars) * s.meter
        if end >= lim: msgs.append(f'{nm} runs past the end ({end} >= {lim})')
    for nm in names:
        for e in s.parts[nm].ev:
            if e['d'] < 1 and not (e['t'] % 2 == 0 and e['d'] >= .75): continue
            c = at(P, e['t'] + .01); p = e['p'] % 12
            if c.has(p): continue
            if any((p - q) % 12 == 1 for q in c.pcs) or (e['d'] >= 2 and any((q - p) % 12 == 1 for q in c.pcs)):
                msgs.append(f"{nm} bar {int(e['t'] // s.meter) + 1}.{e['t'] % s.meter + 1:g}: {NAMES[p]} over {c.name}")
    return msgs


NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']


def rep(P, n=2):
    L = P[-1][0] + P[-1][1]
    return [(a + i * L, d, c) for i in range(n) for a, d, c in P]


def tr_mel(text, semis): return ' '.join(t if t == '|' or t.startswith('r') else _tr(t, semis) for t in text.split())


def nm(m): return NAMES[int(m) % 12] + str(int(m) // 12 - 1)


def _tr(t, s):
    n, c, d = t.partition(':'); return '+'.join(nm(midi(p) + s) for p in n.split('+')) + c + d


def vary(text, fn):
    """Map every pitch of a melody through fn(midi) -> midi."""
    return [(a, d, [fn(p) for p in ps], ac, de) for a, d, ps, ac, de in mel(text)]


def diatonic(steps, root=2, mode='min'):
    sc = SCALES[mode]
    def f(m):
        rel = (m - root) % 12; o = (m - root) // 12
        i = min(range(7), key=lambda k: abs(sc[k] - rel)); j = i + steps
        return root + 12 * (o + j // 7) + sc[j % 7] + (rel - sc[i])
    return f


def under(P, text, t0=0, lo=3, hi=9):
    """Harmony line beneath a melody: the nearest chord tone a third to a sixth below."""
    out = []
    for a, d, ps, ac, de in mel(text):
        c = at(P, t0 + a + .01); m = ps[0]
        cand = [q for q in range(m - hi, m - lo + 1) if q % 12 in c.pcs]
        out.append((a, d, [max(cand) if cand else m - 12], ac, de))
    return out
