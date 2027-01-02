"""Writing and rendering a cue: chords, melodies, accompaniment patterns, mixing and seamless loops."""
import re, zlib
import numpy as np, pyloudnorm
from scipy import signal
import band
from sampler import SR, key as K

PC = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
Q = {'': [0, 4, 7], 'm': [0, 3, 7], '7': [0, 4, 7, 10], 'maj7': [0, 4, 7, 11], 'm7': [0, 3, 7, 10], '6': [0, 4, 7, 9], 'm6': [0, 3, 7, 9], 'dim': [0, 3, 6], 'dim7': [0, 3, 6, 9],
     'm7b5': [0, 3, 6, 10], 'aug': [0, 4, 8], 'sus4': [0, 5, 7], 'sus2': [0, 2, 7], 'add9': [0, 4, 7, 14], 'madd9': [0, 3, 7, 14], '9': [0, 4, 7, 10, 14], 'm9': [0, 3, 7, 10, 14],
     'maj9': [0, 4, 7, 11, 14], '5': [0, 7], '7sus4': [0, 5, 7, 10], 'mmaj7': [0, 3, 7, 11], '13': [0, 4, 10, 14, 21], '69': [0, 4, 7, 9, 14]}
SCALES = {'maj': [0, 2, 4, 5, 7, 9, 11], 'min': [0, 2, 3, 5, 7, 8, 10], 'hmin': [0, 2, 3, 5, 7, 8, 11], 'dor': [0, 2, 3, 5, 7, 9, 10], 'mix': [0, 2, 4, 5, 7, 9, 10], 'lyd': [0, 2, 4, 6, 7, 9, 11],
          'phr': [0, 1, 4, 5, 7, 8, 10], 'pent': [0, 2, 4, 7, 9]}


def pc(s): return (PC[s[0]] + {'#': 1, 'b': -1}.get(s[1:2], 0)) % 12


class Chord:
    def __init__(s, name, t=0, d=4):
        s.name, s.t, s.d = name, t, d
        m = re.fullmatch(r'([A-G][#b]?)([^/]*)(?:/([A-G][#b]?))?', name)
        s.root = pc(m.group(1)); s.iv = Q[m.group(2)]; s.bass = pc(m.group(3)) if m.group(3) else s.root
        s.pcs = [(s.root + i) % 12 for i in s.iv]

    def low(s, lo=36): return lo + (s.bass - lo) % 12
    def at(s, i, lo=48):
        """The i-th chord tone counting up from the root at or above lo."""
        r = lo + (s.root - lo) % 12; n = len(s.iv); iv = [x % 12 for x in s.iv]
        return r + 12 * (i // n) + iv[i % n]
    def tones(s, lo, hi): return [p for p in range(lo, hi + 1) if p % 12 in s.pcs]
    def near(s, p): return min(s.tones(p - 6, p + 6), key=lambda q: (abs(q - p), q))


def chords(text, meter=4, t0=0.0):
    """'C | Am F | G7:3 C:1' -> [Chord]. Chords in a bar share it evenly unless given a length."""
    out, t = [], t0
    for bar in text.split('|'):
        cs = bar.split()
        if not cs: continue
        fixed = sum(float(c.split(':')[1]) for c in cs if ':' in c); free = [c for c in cs if ':' not in c]
        for c in cs:
            n, _, d = c.partition(':'); d = float(d) if d else (meter - fixed) / len(free)
            if n != '-': out.append(Chord(n, t, d))
            t += d
    return out


def melody(text, unit=1.0):
    """'c5:1 e5:.5 r:.5 g5' -> [(beat, len, midi)]. A missing length repeats the last. '|' is ignored; '!' accents."""
    out, t, d = [], 0.0, 1.0
    for tok in text.replace('|', ' ').split():
        acc = 1.25 if tok.endswith('!') else 1.0; tok = tok.rstrip('!')
        n, _, l = tok.partition(':')
        if l: d = eval(l) if '/' in l else float(l)
        if n != 'r':
            for q in n.split('+'): out.append((t * unit, d * unit, K(q), acc))
        t += d
    return out


def length(text, unit=1.0):
    t, d = 0.0, 1.0
    for tok in text.replace('|', ' ').split():
        _, _, l = tok.rstrip('!').partition(':')
        if l: d = eval(l) if '/' in l else float(l)
        t += d
    return t * unit


# default seat: pan, reverb send, dB
SEAT = {'vln': (-.45, .35, 0), 'vla': (.15, .35, -2), 'vc': (.4, .3, 0), 'cb': (.5, .25, -3), 'solo': (-.2, .35, 0), 'harp': (-.5, .4, -3), 'fl': (-.15, .35, 0), 'picc': (-.1, .35, -5),
        'ob': (.1, .35, -1), 'cl': (-.2, .35, -1), 'bsn': (.2, .3, 0), 'hn': (-.3, .45, 0), 'tpt': (.2, .35, -2), 'tbn': (.35, .35, -2), 'tuba': (.4, .3, -3), 'timp': (0, .35, -5),
        'glock': (.3, .4, -10), 'xylo': (.3, .3, -7), 'marimba': (.2, .3, -2), 'vibes': (.3, .4, -4), 'bells': (-.3, .45, -8), 'chimes': (.3, .5, -7), 'glass': (0, .6, -8), 'celesta': (.25, .45, -6),
        'musicbox': (.1, .4, -5), 'choir': (0, .5, -3), 'ooh': (0, .5, -3), 'pad': (0, .5, -6), 'piano': (0, .3, 0), 'bass': (0, .05, -3), 'egtr': (-.4, .2, -3), 'dist': (.4, .15, -5),
        'gtr': (-.3, .2, 0), 'uke': (.35, .2, -3), 'accord': (.2, .2, -3), 'hammond': (-.2, .2, -8), 'sax': (.15, .25, -1), 'organ': (0, .5, -3), 'sub': (0, 0, -2), 'whistle': (.1, .3, -3),
        'perc': (0, .25, -3), 'rec': (-.1, .3, -2), 'cembalo': (.2, .25, -4), 'harmonica': (.2, .2, -4), 'zither': (-.3, .35, -2), 'strum': (.4, .2, -4), 'epiano': (-.2, .25, -3), 'pipes': (0, .3, -8)}


class Part:
    def __init__(s, cue, inst, db=0, pan=None, rev=None, layer=0, hp=0, lp=0, name=None, drive=0):
        seat = SEAT.get(inst, SEAT.get(inst.split('_')[0], (0, .25, 0)))
        s.cue, s.inst, s.ev, s.layer, s.hp, s.lp, s.drive = cue, inst, [], layer, hp, lp, drive
        s.db = seat[2] + db; s.pan = seat[0] if pan is None else pan; s.rev = seat[1] if rev is None else rev; s.name = name or inst

    def n(s, t, d, p, v=.7, **k):
        if isinstance(p, (list, tuple)):
            for q in p: s.n(t, d, q, v, **k)
            return s
        if isinstance(p, str) and s.inst != 'perc': p = K(p)
        s.ev.append((t, d, p, v, k)); return s


class Cue:
    def __init__(s, name, bpm, bars, meter=4, key='C', mode='maj', swing=0.0, hall=2.2, wet=1.0, level=-17.0, human=1.0):
        s.name, s.bpm, s.bars, s.m, s.key, s.mode, s.swing, s.hall, s.wet, s.level, s.human = name, bpm, bars, meter, pc(key), mode, swing, hall, wet, level, human
        s.warn = []; s.parts = []; s.R = np.random.default_rng(zlib.crc32(name.encode())); s.beats = bars * meter; s.prog = []

    @property
    def spb(s): return 60 / s.bpm
    def bar(s, b): return b * s.m

    def part(s, inst, **k):
        p = Part(s, inst, **k); s.parts.append(p); return p

    def set(s, text, bar=0):
        c = chords(text, s.m, s.bar(bar)); s.prog += c; s.prog.sort(key=lambda c: c.t)
        if abs(c[-1].t + c[-1].d - s.beats) > 1e-6: s.warn.append(f'chords fill {(c[-1].t + c[-1].d) / s.m:g} of {s.bars} bars')
        return c

    def chord(s, t):
        c = s.prog[0]
        for q in s.prog:
            if q.t <= t + 1e-6: c = q
        return c

    def span(s, b0=0, b1=None):
        b1 = s.bars if b1 is None else b1
        return [c for c in s.prog if s.bar(b0) - 1e-6 <= c.t < s.bar(b1) - 1e-6]

    def scale(s): return [(s.key + i) % 12 for i in SCALES[s.mode]]

    def step(s, p, n):
        """Move n scale steps."""
        sc = s.scale(); d = 1 if n > 0 else -1
        for _ in range(abs(n)):
            p += d
            while p % 12 not in sc: p += d
        return p

    def below(s, p, n, t):
        """A harmony note n steps from p that belongs to the chord sounding at t."""
        c = s.chord(t); d = -1 if n < 0 else 1; want = 3.5 * abs(n) / 2
        opts = [p + d * k for k in range(3, 10) if (p + d * k) % 12 in c.pcs]
        return min(opts, key=lambda q: abs(abs(q - p) - want)) if opts else s.step(p, n)

    # ------------------------------------------------------------ writing
    def mel(s, part, bar, text, v=.75, tr=0, leg=.95, unit=1.0, harm=0, shape=True, off=0.0):
        d = '1'
        for i, b in enumerate(text.split('|')):
            toks = b.split()
            if toks and ':' not in toks[0]: toks[0] = toks[0].rstrip('!') + ':' + d
            L = length(' '.join(toks), unit)
            for q in toks:
                if ':' in q: d = q.rstrip('!').split(':')[1]
            if abs(L - s.m) > 1e-6: s.warn.append(f'{part.inst} bar {bar + i}: {L:g} beats in "{b.strip()}"')
        t0 = s.bar(bar) + off; M = melody(text, unit); L = length(text, unit) or 1
        prev = None
        for t, d, p, acc in M:
            p += tr
            if harm: p = s.below(p, harm, t0 + t)
            arc = (0.9 + 0.15 * np.sin(np.pi * ((t % (s.m * 4)) / (s.m * 4)))) if shape else 1
            lg = prev is not None and abs(prev - t) < 1e-6 and d >= .5
            part.n(t0 + t, d * leg, p, min(1, v * acc * arc), legato=lg); prev = t + d
        return part

    def voicing(s, c, lo, hi, n=3, prev=None):
        T = c.tones(lo, hi)
        if len(T) <= n: return T
        best, bs = None, 1e9
        for i in range(len(T) - n + 1):
            for spread in (1, 2):
                idx = [i + j * spread for j in range(n)]
                if idx[-1] >= len(T): continue
                V = [T[j] for j in idx]
                cover = len({q % 12 for q in V}); cost = -3 * cover + (sum(abs(a - b) for a, b in zip(V, prev)) if prev and len(prev) == n else abs(np.mean(V) - (lo + hi) / 2))
                if spread == 2: cost += 1.5
                if cost < bs: best, bs = V, cost
        return best

    def pad(s, part, b0=0, b1=None, lo=55, hi=72, n=3, v=.55, swell=0.0, leg=1.0):
        prev = None
        for c in s.span(b0, b1):
            V = s.voicing(c, lo, hi, n, prev); prev = V
            part.n(c.t, c.d * leg, V, v, swell=swell)
        return part

    def bassline(s, part, b0=0, b1=None, pat='R---', lo=36, v=.7, leg=.9):
        """One character per step of a bar: R root, 5 fifth, 3 third, 8 octave, 7 seventh, 6 sixth, L low fifth, W walk to next, - hold, . rest."""
        return s.pattern(part, b0, b1, pat, lambda c, ch, t: s._tone(c, ch, lo, t), v, leg)

    def _tone(s, c, ch, lo, t):
        r = c.low(lo); third = c.iv[1] if len(c.iv) > 2 else 7; fifth = c.iv[2] if len(c.iv) > 2 else 7
        root = lo + (c.root - lo) % 12
        if ch == 'R': return r
        if ch == '5': return root + fifth if root + fifth < lo + 14 else root + fifth - 12
        if ch == 'L': return root + fifth - 12 if root + fifth - 12 >= lo - 5 else root + fifth
        if ch == '3': return root + third
        if ch == '8': return r + 12
        if ch == '6': return root + 9
        if ch == '7': return root + (c.iv[3] if len(c.iv) > 3 else 10)
        if ch == '4': return root + 5
        if ch == '2': return root + 2
        if ch == 'W':
            nx = s.chord((c.t + c.d) % s.beats).low(lo); return nx - 1 if nx > r else nx + 2 if nx < r else r + 7
        raise ValueError(ch)

    def pattern(s, part, b0, b1, pat, tone, v=.7, leg=.9):
        pats = pat.split('|'); b1 = s.bars if b1 is None else b1
        for b in range(b0, b1):
            P = pats[(b - b0) % len(pats)].strip(); st = s.m / len(P)
            for i, ch in enumerate(P):
                if ch in '-. ': continue
                j = i + 1
                while j < len(P) and P[j] == '-': j += 1
                t = s.bar(b) + i * st; c = s.chord(t)
                acc = 1.1 if i == 0 else 1.0 if abs((i * st) - round(i * st)) < 1e-6 else .88
                p = tone(c, ch, t)
                if p is not None: part.n(t, (j - i) * st * leg, p, min(1, v * acc))
        return part

    def comp(s, part, b0=0, b1=None, pat='x---', lo=55, hi=70, n=3, v=.6, leg=.9, strum=0.0):
        """Chord stabs: x full, o softer, u up-strum."""
        cache = {}; prev = [None]
        def tone(c, ch, t):
            if id(c) not in cache: cache[id(c)] = prev[0] = s.voicing(c, lo, hi, n, prev[0])
            return cache[id(c)]
        pats = pat.split('|'); b1 = s.bars if b1 is None else b1
        for b in range(b0, b1):
            P = pats[(b - b0) % len(pats)].strip(); st = s.m / len(P)
            for i, ch in enumerate(P):
                if ch in '-. ': continue
                j = i + 1
                while j < len(P) and P[j] == '-': j += 1
                t = s.bar(b) + i * st; V = tone(s.chord(t), ch, t); vv = v * (.7 if ch in 'ou' else 1.15 if ch == 'X' else 1)
                for k, p in enumerate(V[::-1] if ch == 'u' else V): part.n(t + k * strum / s.spb, (j - i) * st * leg, p, min(1, vv))
        return part

    def arp(s, part, b0=0, b1=None, pat='01242120', lo=48, v=.55, leg=1.0):
        """Digits pick chord tones upward from the root."""
        return s.pattern(part, b0, b1, pat, lambda c, ch, t: c.at(int(ch, 16), lo), v, leg)

    def drums(s, part, b0, b1, grid, v=.8, fill=None, every=4):
        """grid {hit: 'x..ox.X.'}; x normal, X accent, o soft, g ghost."""
        vel = {'x': 1, 'X': 1.2, 'o': .65, 'g': .4}
        for b in range(b0, b1):
            G = fill if fill and (b - b0) % every == every - 1 else grid
            for h, pat in G.items():
                pats = pat.split('|'); P = pats[(b - b0) % len(pats)].strip(); st = s.m / len(P)
                for i, ch in enumerate(P):
                    if ch in vel: part.n(s.bar(b) + i * st, st, h, min(1, v * vel[ch]))
        return part

    def hits(s, part, h, bars, v=.8, off=0.0, **k):
        for b in bars: part.n(s.bar(b) + off, 1, h, v, **k)
        return part

    def gliss(s, part, t, d, lo, hi, v=.6):
        sc = s.scale(); ps = [p for p in range(min(lo, hi), max(lo, hi) + 1) if p % 12 in sc]
        if hi < lo: ps = ps[::-1]
        for i, p in enumerate(ps): part.n(t + d * i / len(ps), 1, p, v * (.7 + .4 * i / len(ps)))
        return part

    def counter(s, part, b0=0, b1=None, lo=55, hi=67, v=.55, rhythm=None):
        """A slow inner line that moves by step through chord tones."""
        p = (lo + hi) // 2
        for c in s.span(b0, b1):
            T = [q for q in c.tones(lo, hi) if q != p] or c.tones(lo, hi)
            q = min(T, key=lambda q: abs(q - p) + (0.5 if q % 12 == c.root else 0))
            if rhythm and c.d >= 2:
                part.n(c.t, c.d - 1, q, v, legato=True); part.n(c.t + c.d - 1, 1, s.step(q, 1 if s.R.random() < .5 else -1), v * .9, legato=True)
            else: part.n(c.t, c.d, q, v, legato=True)
            p = q
        return part

    # ------------------------------------------------------------ rendering
    def sec(s, t):
        if s.swing:
            b = np.floor(t + 1e-9); f = t - b
            f = f / .5 * (.5 + s.swing / 2) if f < .5 else (.5 + s.swing / 2) + (f - .5) / .5 * (.5 - s.swing / 2)
            t = b + f
        return t * s.spb

    def render(s, loop=True, tail=5.0):
        N = int(round(s.beats * s.spb * SR)); T = int(tail * SR)
        layers = sorted({p.layer for p in s.parts if p.ev}); out = {}
        ir = impulse(s.hall)
        for L in layers:
            dry = np.zeros((N + T, 2), np.float32); send = np.zeros((N + T, 2), np.float32)
            for p in s.parts:
                if p.layer != L or not p.ev: continue
                buf = np.zeros((N + T, 2), np.float32)
                I = None if p.inst == 'perc' else band.inst(p.inst)
                hum = s.human * (0.004 if I is None else 0.008)
                for t, d, q, v, k in p.ev:
                    a = s.sec(t); dur = max(.03, s.sec(t + d) - a)
                    a = max(0, a + s.R.normal(0, hum)) if t > 0 else 0
                    v = float(np.clip(v * (1 + s.R.normal(0, .04 * s.human)), .05, 1))
                    if I is None:
                        y = band.hit(q, v, k.get('tune', 0))
                        if k.get('pre'): a = max(0, a - len(y) / SR * k['pre'])
                        if 'cut' in k:
                            y = y[:int(k['cut'] * SR)].copy(); f = min(len(y), 1600); y[-f:] *= np.linspace(1, 0, f)[:, None]
                    else: y = I.note(q, v, dur, legato=k.get('legato', False) and I.kind == 'sus', swell=k.get('swell', 0))
                    i = int(a * SR); m = min(len(y), len(buf) - i)
                    if m > 0: buf[i:i + m] += y[:m]
                if p.drive: buf = np.tanh(buf * p.drive) / p.drive * 1.5
                if p.hp: buf = signal.sosfilt(signal.butter(2, p.hp, 'high', fs=SR, output='sos'), buf, axis=0).astype(np.float32)
                if p.lp: buf = signal.sosfilt(signal.butter(2, p.lp, 'low', fs=SR, output='sos'), buf, axis=0).astype(np.float32)
                # Every part is brought to one reference level, weighted for the ear, and then placed by its dB.
                w = signal.sosfilt(EAR, buf[:N].mean(1)); k = max(1, len(w) // 1600)
                e = (w[:k * 1600].reshape(k, -1) ** 2).mean(1) if len(w) >= 1600 else np.array([(w ** 2).mean()])
                on = e[e > e.max() * .02]; lvl = 10 * np.log10(on.mean() + 1e-12) if len(on) else -60
                g = 10 ** (np.clip(-24 - lvl, -30, 30) / 20 + p.db / 20); p.heard = -24 + p.db
                th = (p.pan + 1) * np.pi / 4
                mid = buf.mean(1, keepdims=True); buf = mid + (buf - mid) * .7
                buf = buf * g * np.array([np.cos(th), np.sin(th)], np.float32) * 1.414
                dry += buf; send += buf * p.rev * s.wet
            wet = np.stack([signal.oaconvolve(send[:, c], ir[:, c])[:N + T] for c in range(2)], 1).astype(np.float32)
            mix = dry + wet
            if loop:
                o = mix[:N].copy(); k = N
                while k < N + T: m = min(N, N + T - k); o[:m] += mix[k:k + m]; k += m
                mix = o
            out[L] = mix
        return out


EAR = signal.butter(1, 150, 'high', fs=SR, output='sos')
_ir = {}
def impulse(sec):
    if sec in _ir: return _ir[sec]
    r = np.random.default_rng(11); n = int(sec * SR); t = np.arange(n) / SR; ir = np.zeros((n, 2))
    for c in range(2):
        z = r.standard_normal(n)
        for lo, hi, k in ((60, 400, 1.1), (400, 2000, 1.0), (2000, 6000, .7), (6000, 12000, .4)):
            ir[:, c] += signal.sosfilt(signal.butter(2, [lo, hi], 'band', fs=SR, output='sos'), z) * np.exp(-6.9 * t / (sec * k))
        ir[:, c] *= np.minimum(1, t / .03)
        for d, g in ((.011, 1), (.017, .8), (.023, .7), (.031, .6), (.043, .5)):
            ir[int((d + c * .003) * SR), c] += g * 6
    ir = np.concatenate([np.zeros((int(.018 * SR), 2)), ir])
    ir = signal.sosfilt(signal.butter(1, 180, 'high', fs=SR, output='sos'), ir, axis=0)
    _ir[sec] = (ir / np.sqrt((ir ** 2).sum(0)) * .9).astype(np.float32); return _ir[sec]


def master(stems, level=-17.0, loop=True):
    """Glue and level the stems together so that they still sum. -> {layer: audio}"""
    ks = sorted(stems); full = sum(stems[k] for k in ks); N = len(full)
    wrap = (lambda x: np.concatenate([x[-SR:], x, x[:SR]])) if loop else (lambda x: x)
    cut = (lambda x: x[SR:SR + N]) if loop else (lambda x: x)
    sos = signal.butter(2, 35, 'high', fs=SR, output='sos'); air = signal.butter(1, 5000, 'high', fs=SR, output='sos'); mud = signal.butter(2, [220, 420], 'band', fs=SR, output='sos')
    def eq(x):
        x = signal.sosfilt(sos, wrap(x), axis=0); x = x + .25 * signal.sosfilt(air, x, axis=0) - .2 * signal.sosfilt(mud, x, axis=0); return cut(x)
    stems = {k: eq(stems[k]) for k in ks}; full = sum(stems.values())
    # keep the low end in proportion
    fr, P = signal.welch(full.mean(1), SR, nperseg=4096); low = 10 * np.log10(P[fr < 120].sum() / P.sum() + 1e-9)
    if low > -8:
        cutdb = max(-6, -8 - low); shelf = signal.butter(2, 130, 'low', fs=SR, output='sos'); k_ = 1 - 10 ** (cutdb / 20)
        stems = {k: v - k_ * cut(signal.sosfiltfilt(shelf, wrap(v), axis=0)) for k, v in stems.items()}
    # an intensity layer should be heard: bring it to about 5 dB under the base
    if 0 in stems and 1 in stems:
        rel = 10 * np.log10((stems[1] ** 2).mean() / ((stems[0] ** 2).mean() + 1e-12) + 1e-12)
        stems[1] = stems[1] * 10 ** (np.clip(-5 - rel, -4, 6) / 20)
    full = sum(stems.values())
    meter = pyloudnorm.Meter(SR); g0 = 10 ** ((level - meter.integrated_loudness(full)) / 20)
    # gentle bus compression, one gain curve for all stems
    x = wrap(full * g0); h = SR // 200; m = len(x) // h
    e = 10 * np.log10((x[:m * h].mean(1).reshape(m, h) ** 2).mean(1) + 1e-10)
    over = np.maximum(0, e - (level + 4)) * .5; sm = np.zeros(m); a = 0
    for i, o in enumerate(over): a += (o - a) * (.25 if o > a else .02); sm[i] = a
    gc = cut(np.interp(np.arange(len(x)), np.arange(m) * h, 10 ** (-sm / 20)))[:, None] * g0
    stems = {k: v * gc for k, v in stems.items()}; full = sum(stems.values())
    g1 = 10 ** ((level - meter.integrated_loudness(full)) / 20); stems = {k: v * g1 for k, v in stems.items()}; full = full * g1
    # peak limiter
    pk = np.abs(wrap(full)).max(1); need = np.minimum(1, .89 / np.maximum(pk, 1e-6))
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    w = int(.006 * SR); lim = uniform_filter1d(minimum_filter1d(need, 2 * w + 1), w)
    lim = np.minimum(lim, uniform_filter1d(minimum_filter1d(need, 8 * w), 4 * w) * .5 + .5 * lim)
    lim = cut(np.minimum(lim, need))[:, None]
    return {k: (v * lim).astype(np.float32) for k, v in stems.items()}
