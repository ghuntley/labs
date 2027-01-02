"""A small notation for writing cues, and the mixer that renders them in three layers.

Notes:  'D5:1.5 F#5:.5 r:1 A4'   pitch:beats (beats carry over), 'r' rests, '!' accents, "'" shortens, '~' ties on.
Chords: 'Dm | Bb C | A7 | %'      one bar per '|', '%' repeats.
Every part belongs to a layer: 0 bed (always heard), 1 body (the tune), 2 drive (added as intensity rises).
"""
import math, random, re, zlib
import numpy as np
from scipy import signal
from scipy.ndimage import uniform_filter1d, maximum_filter1d
import sampler
from sampler import SR

PC = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
QUAL = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'maj7': (0, 4, 7, 11), 'm7': (0, 3, 7, 10), 'dim': (0, 3, 6), 'dim7': (0, 3, 6, 9), 'm7b5': (0, 3, 6, 10),
        'aug': (0, 4, 8), 'sus4': (0, 5, 7), 'sus2': (0, 2, 7), 'sus': (0, 5, 7), '6': (0, 4, 7, 9), 'm6': (0, 3, 7, 9), 'add9': (0, 4, 7, 14), 'madd9': (0, 3, 7, 14),
        '9': (0, 4, 7, 10, 14), 'm9': (0, 3, 7, 10, 14), 'maj9': (0, 4, 7, 11, 14), '5': (0, 7), '7sus4': (0, 5, 7, 10), 'mmaj7': (0, 3, 7, 11), '7b9': (0, 4, 7, 10, 13),
        '13': (0, 4, 10, 14, 21), 'm11': (0, 3, 10, 14, 17), '69': (0, 4, 7, 9, 14), 'maj7#11': (0, 4, 7, 11, 18)}
SCALES = {'maj': (0, 2, 4, 5, 7, 9, 11), 'min': (0, 2, 3, 5, 7, 8, 10), 'harm': (0, 2, 3, 5, 7, 8, 11), 'dor': (0, 2, 3, 5, 7, 9, 10), 'mix': (0, 2, 4, 5, 7, 9, 10),
          'lyd': (0, 2, 4, 6, 7, 9, 11), 'phr': (0, 1, 4, 5, 7, 8, 10)}


def pc(s):
    m = re.match(r'([A-G])([#b]*)', s); return (PC[m.group(1)] + m.group(2).count('#') - m.group(2).count('b')) % 12


def midi(s):
    if isinstance(s, (int, float)): return int(s)
    m = re.fullmatch(r'([A-G][#b]*)(-?\d)', s); assert m, s
    n = m.group(1); return 12 * (int(m.group(2)) + 1) + PC[n[0]] + n.count('#') - n.count('b')


class Chord:
    def __init__(s, name, t=0, d=4):
        s.name, s.t, s.d = name, t, d
        main, _, bass = name.partition('/')
        m = re.fullmatch(r'([A-G][#b]?)(.*)', main); assert m and m.group(2) in QUAL, name
        s.root = pc(m.group(1)); s.iv = QUAL[m.group(2)]; s.q = m.group(2)
        s.bass = pc(bass) if bass else s.root
        s.pcs = [(s.root + i) % 12 for i in s.iv]

    def low(s, lo=36, which=None):
        """The bass note (or another chord tone by index) at or above `lo`."""
        p = s.bass if which is None else s.pcs[which % len(s.pcs)]
        return lo + (p - lo) % 12

    def tone(s, i, lo=48):
        """i-th chord tone stacked upward from the root at or above lo."""
        r = lo + (s.root - lo) % 12; iv = [v % 12 for v in s.iv[:4]]
        return r + iv[i % len(iv)] + 12 * (i // len(iv))

    def near(s, p):
        return min((p + d for d in range(-6, 7) if (p + d) % 12 in s.pcs), key=lambda q: abs(q - p))


def parse(text):
    """-> [(t, dur, pitch, flags)], length in beats"""
    out, t, d, tie = [], 0.0, 1.0, False
    for tok in text.replace('|', ' ').split():
        m = re.fullmatch(r"([A-G][#b]*-?\d|r)(?::([\d./]+))?([!'~>_]*)", tok); assert m, tok
        if m.group(2):
            v = m.group(2); d = eval(v) if '/' in v else float(v)
        if m.group(1) != 'r':
            p = midi(m.group(1))
            if tie and out and out[-1][2] == p: out[-1] = (out[-1][0], out[-1][1] + d, p, out[-1][3])
            else: out.append((t, d, p, m.group(3)))
        tie = '~' in m.group(3); t += d
    return out, t


NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B']


def shift(prog, k):
    """Transposes a chord chart."""
    return re.sub(r'(?<![A-Za-z#])([A-G][#b]?)(?![a-z]*[A-Z])', lambda m: NAMES[(pc(m.group(1)) + k) % 12], prog) if k else prog


def bars_of(text, meter=4):
    notes, L = parse(text); return notes, L / meter


class Part:
    def __init__(s, cue, name, inst, layer, gain, pan, rev):
        s.cue, s.name, s.inst, s.layer, s.gain, s.pan, s.rev, s.ev = cue, name, inst, layer, gain, pan, rev, []

    def n(s, t, d, p, v=80, leg=False, sw=0.0):
        if isinstance(p, (list, tuple)):
            for q in p: s.n(t, d, q, v, leg, sw)
            return s
        s.ev.append([t, d, midi(p), v, leg, sw]); return s

    def mel(s, t, text, v=80, tr=0, k=1.0, leg=True, gate=1.0, harm=0):
        """Plays a written line. harm shifts by scale steps for a harmony."""
        notes, L = parse(text) if isinstance(text, str) else (text, max(a + b for a, b, *_ in text))
        prev = -9
        for i, (a, d, p, f) in enumerate(notes):
            a, d = t + a * k, d * k; p += tr
            if harm: p = s.cue.step(p, harm, a)
            short = "'" in f
            # phrase shaping: lean on downbeats and longer notes
            ph = 6 * math.sin(math.pi * ((a - t) / max(1, L * k)))
            vv = v + ph + (12 if '!' in f else 0) + (4 if abs(a / s.cue.meter - round(a / s.cue.meter)) < 1e-6 else 0) + min(5, d * 2)
            s.n(a, d * (0.45 if short else gate), p, vv, leg and not short and abs(prev - a) < 1e-6 and d > 0.3)
            prev = a + d if not short else -9
        return s


class Cue:
    def __init__(s, name, bpm, bars, key='C', mode='maj', meter=4, swing=0.0, hall=2.2, wet=1.0, lufs=-19.0, once=False, human=0.008):
        s.name, s.bpm, s.bars, s.meter, s.swing, s.hall, s.wet, s.lufs, s.once, s.human = name, bpm, bars, meter, swing, hall, wet, lufs, once, human
        s.key, s.mode = pc(key), mode; s.scale = [(s.key + i) % 12 for i in SCALES[mode]]
        s.parts, s.chords = {}, []; s.R = random.Random(zlib.crc32(name.encode()))
        s.mix = (0, 0, -2)  # dB trims per layer
        s.lead = 1.0        # how far the tune sits above the bed, in LU

    # ---- time and harmony
    @property
    def beats(s): return s.bars * s.meter
    @property
    def spb(s): return 60 / s.bpm
    def bar(s, i): return i * s.meter

    def prog(s, text, at=0, tr=0):
        text = shift(text, tr); t, last = at * s.meter, None
        for b in text.split('|'):
            b = b.strip()
            if not b: continue
            names = last if b == '%' else b.split(); last = names
            w = [(n.split(':')[0], float(n.split(':')[1]) if ':' in n else None) for n in names]
            free = (s.meter - sum(d for _, d in w if d)) / max(1, sum(1 for _, d in w if not d))
            for n, d in w:
                d = d or free; s.chords.append(Chord(n, t, d)); t += d
        s.chords.sort(key=lambda c: c.t); return s

    def at(s, t):
        c = s.chords[0]
        for x in s.chords:
            if x.t <= t + 1e-6: c = x
            else: break
        return c

    def span(s, b0=0, b1=None):
        a, z = b0 * s.meter, (s.bars if b1 is None else b1) * s.meter
        return [c for c in s.chords if a - 1e-6 <= c.t < z - 1e-6]

    def each(s, b0=0, b1=None):
        """(bar index, start beat) for bars in range."""
        return [(i, i * s.meter) for i in range(b0, s.bars if b1 is None else b1)]

    def step(s, p, k, t=0):
        """Moves p by k steps of the scale, borrowing the current chord's accidentals."""
        c = s.at(t) if s.chords else None; sc = set(s.scale)
        if c:
            for q in c.pcs:
                if q not in sc:
                    for d in (1, -1):
                        if (q + d) % 12 in sc and (q + d) % 12 not in c.pcs: sc.discard((q + d) % 12); break
                    sc.add(q)
        q, n = p, abs(k)
        while n:
            q += 1 if k > 0 else -1
            if q % 12 in sc: n -= 1
        return q

    def part(s, inst, layer=0, gain=0.0, pan=None, rev=None, name=None):
        key = (name or inst, layer)
        if key not in s.parts:
            _, pn, rv = sampler.DEFS[inst]
            s.parts[key] = Part(s, name or inst, inst, layer, gain, pn if pan is None else pan, rv if rev is None else rev)
        return s.parts[key]

    # ---- accompaniment
    def voicing(s, c, lo=55, n=3, prev=None):
        """Close voicing of n notes from `lo` up, moving as little as possible."""
        pcs = list(dict.fromkeys(c.pcs))
        if len(pcs) > n: pcs = [pcs[i] for i in ([0, 1, 3, 2, 4] if len(pcs) == 4 else [1, 3, 4, 0, 2]) if i < len(pcs)][:n]
        best = None
        for base in range(lo, lo + 12):
            if base % 12 not in pcs: continue
            v = [base]
            while len(v) < n:
                q = v[-1] + 1
                while q % 12 not in pcs or (q % 12 in [x % 12 for x in v] and len(v) < len(pcs)): q += 1
                v.append(q)
            cost = sum(abs(a - b) for a, b in zip(v, prev)) if prev and len(prev) == n else abs(np.mean(v) - (lo + 8))
            if best is None or cost < best[0]: best = (cost, v)
        return best[1]

    def pad(s, inst, b0=0, b1=None, layer=0, lo=55, n=3, v=60, gain=0, sw=0.0, hold=1.0):
        P, prev = s.part(inst, layer, gain), None
        for c in s.span(b0, b1):
            prev = s.voicing(c, lo, n, prev); P.n(c.t, c.d * hold, prev, v, sw=sw)
        return P

    def strings(s, b0=0, b1=None, layer=0, v=60, lo=55, gain=0, bass=True, sw=0.0, trem=False):
        x = '_t' if trem else ''
        s.pad('vln' + x, b0, b1, layer, lo + 7, 2, v, gain - 2, sw); s.pad('vla' + x, b0, b1, layer, lo - 3, 2, v, gain - 3, sw)
        if bass: s.bass('vc' + x, b0, b1, layer, 'hold', v, 40, gain - 2); s.bass('cb' + x, b0, b1, layer, 'hold', v - 5, 28, gain - 3)

    def bass(s, inst, b0=0, b1=None, layer=0, pat='hold', v=75, lo=36, gain=0, gate=0.9):
        """pat: 'hold' or [(beat, dur, degree)] per bar; degree 0 root, 1 third, 2 fifth, 7 octave, -1 approach to the next root."""
        P = s.part(inst, layer, gain)
        if pat == 'hold':
            for c in s.span(b0, b1): P.n(c.t, c.d, c.low(lo), v)
            return P
        for i, t in s.each(b0, b1):
            for a, d, k in pat:
                c = s.at(t + a); r = c.low(lo)
                if k == 0: p = r
                elif k == 7: p = r + 12
                elif k == -1:
                    nx = s.at((t + s.meter) % s.beats).low(lo); p = nx + (1 if nx < r else -1) if nx != r else r + 7 - (12 if r + 7 > lo + 14 else 0)
                else:
                    p = c.low(r, k) if c.bass == c.root else c.low(r, k)
                    if p - r > 9: p -= 12
                P.n(t + a, d * gate, p, v + (6 if a == 0 else 0))
        return P

    def walk(s, inst, b0=0, b1=None, layer=0, v=78, lo=36, gain=0):
        P = s.part(inst, layer, gain); cur = None
        for i, t in s.each(b0, b1):
            for b in range(int(s.meter)):
                c = s.at(t + b); nx = s.at((t + b + 1) % s.beats)
                if abs(c.t - (t + b)) < 1e-6 or cur is None: p = c.low(lo if cur is None else max(lo, min(lo + 7, cur - 5)))
                elif nx is not c: q = nx.low(max(lo, min(lo + 7, cur - 5))); p = q + s.R.choice([1, -1, -1, 2])
                else:
                    opts = [q for q in range(cur - 5, cur + 6) if q != cur and lo <= q <= lo + 19 and (q % 12 in c.pcs)]
                    p = s.R.choice(opts) if opts else cur + 2
                P.n(t + b, 0.9, p, v + (5 if b % 2 == 0 else 0)); cur = p
        return P

    def arp(s, inst, b0=0, b1=None, layer=0, pat=(0, 1, 2, 3, 4, 3, 2, 1), step=0.5, lo=48, v=60, gain=0, ring=2.0, acc=8):
        P = s.part(inst, layer, gain)
        for i, t in s.each(b0, b1):
            for j in range(int(round(s.meter / step))):
                k = pat[j % len(pat)]
                if k is None: continue
                a = t + j * step; P.n(a, step * ring, s.at(a).tone(k, lo), v + (acc if j == 0 else 0) - (4 if j % 2 else 0))
        return P

    def ost(s, inst, b0=0, b1=None, layer=0, pat='x.x.x.x.', tones=(0,), step=0.5, lo=48, v=75, gain=0, gate=0.8):
        """Rhythmic figure on chord tones. x hit, X accent, o soft, . rest."""
        P = s.part(inst, layer, gain); n = 0
        for i, t in s.each(b0, b1):
            for j in range(int(round(s.meter / step))):
                ch = pat[(j + (i * int(round(s.meter / step)) if len(pat) > s.meter / step else 0)) % len(pat)]
                if ch == '.': continue
                a = t + j * step; k = tones[n % len(tones)]; n += 1
                P.n(a, step * gate, s.at(a).tone(k, lo), v + {'X': 14, 'x': 0, 'o': -16}[ch])
        return P

    def comp(s, inst, b0=0, b1=None, layer=0, pat=((0, 1),), lo=55, n=3, v=65, gain=0, strum=0.0):
        """Chords on a rhythm: [(beat, dur[, accent])]."""
        P, prev = s.part(inst, layer, gain), None
        for i, t in s.each(b0, b1):
            for e in pat:
                a, d = e[0], e[1]; c = s.at(t + a); prev = s.voicing(c, lo, n, prev)
                for j, p in enumerate(prev if strum >= 0 else prev[::-1]):
                    P.n(t + a + abs(strum) * j * s.bpm / 60, d, p, v + (e[2] if len(e) > 2 else 0))
        return P

    def strum(s, inst, b0=0, b1=None, layer=0, pat='D.DU.UDU', step=0.5, lo=40, v=70, gain=0):
        P = s.part(inst, layer, gain)
        for i, t in s.each(b0, b1):
            for j in range(int(round(s.meter / step))):
                ch = pat[j % len(pat)]
                if ch == '.': continue
                a = t + j * step; c = s.at(a); r = c.low(lo)
                notes = [r] + sorted({c.low(r + 5, 2), c.low(r + 10, 0), c.low(r + 13, 1), c.low(r + 17, 2 % len(c.pcs)), c.low(r + 20, 3 % len(c.pcs)) if len(c.pcs) > 3 else r + 24})
                up = ch in 'uU'; seq = notes[::-1][:4] if up else notes
                run = 1
                while j + run < len(pat) and pat[(j + run) % len(pat)] == '.': run += 1
                vv = v + {'D': 8, 'd': -8, 'U': 0, 'u': -14, 'x': -10}[ch]
                for q, p in enumerate(seq): P.n(a + q * 0.012 * s.bpm / 60, (0.12 if ch == 'x' else step * run), p, vv - q)
        return P

    def drums(s, inst, pat, b0=0, b1=None, layer=0, step=0.5, v=80, gain=0, key=60, every=1):
        """pat over one or more bars: X x o g (ghost) . """
        P = s.part(inst, layer, gain); per = int(round(s.meter / step))
        for i, t in s.each(b0, b1):
            if (i - b0) % every: continue
            for j in range(per):
                ch = pat[((i - b0) * per + j) % len(pat)] if len(pat) > per else pat[j % len(pat)]
                if ch in '. ': continue
                P.n(t + j * step, step, key, v + {'X': 18, 'x': 0, 'o': -20, 'g': -38}[ch])
        return P

    def kit(s, rows, b0=0, b1=None, layer=0, inst='kit', step=0.5, v=85, gain=0):
        K = {'k': 36, 's': 38, 'r': 37, 'h': 42, 'o': 46, 'p': 44, 'c': 49, 'ride': 51, 'bell': 53, 't1': 50, 't2': 47, 't3': 43, 'clap': 39, 'tamb': 54, 'cow': 56, 'shk': 70, 's2': 40}
        for name, pat in rows.items(): s.drums(inst, pat, b0, b1, layer, step, v - (14 if name in ('h', 'shk', 'tamb', 'ride', 'p') else 0), gain, K[name])

    def hit(s, inst, t, v=90, layer=0, key=60, d=1.0, gain=0): s.part(inst, layer, gain).n(t, d, key, v)

    def timp(s, b0=0, b1=None, layer=0, pat=((0, 90),), gain=0, every=1):
        P = s.part('timp', layer, gain)
        for i, t in s.each(b0, b1):
            if (i - b0) % every: continue
            for a, v in pat: P.n(t + a, 1, s.at(t + a).low(41), v)

    def roll(s, t, d, v=80, layer=0, inst='timp_r'):
        s.part(inst, layer).n(t, d, s.at(t).low(41), v, sw=0.7)

    def gliss(s, t, d=1.0, lo=60, hi=96, v=60, layer=0, inst='harp', down=False):
        ns = [p for p in range(lo, hi + 1) if p % 12 in s.scale]
        if down: ns = ns[::-1]
        P = s.part(inst, layer)
        for i, p in enumerate(ns): P.n(t + d * i / len(ns), 1, p, v)

    def mel(s, inst, bar, text, layer=1, v=80, tr=0, gain=0, **k):
        return s.part(inst, layer, gain).mel(bar * s.meter, text, v, tr, **k)

    def counter(s, inst, b0=0, b1=None, layer=2, lo=60, v=62, gain=0, rhythm=None):
        """A slow inner line through the chord tones."""
        P = s.part(inst, layer, gain); cur = lo + 6
        for c in s.span(b0, b1):
            opts = [q for q in range(lo, lo + 13) if q % 12 in c.pcs[1:]] or [c.near(cur)]
            cur = min(opts, key=lambda q: abs(q - cur) + (3 if q == cur else 0) + s.R.random())
            if rhythm and c.d >= s.meter:
                a = c.t
                for j, d in enumerate(rhythm):
                    P.n(a, d, cur if j % 2 == 0 else s.step(cur, 1, a), v, leg=True); a += d
            else: P.n(c.t, c.d, cur, v, leg=True)
        return P


# ------------------------------------------------------------------ rendering
def butter(x, kind, f, o=2): return signal.sosfilt(signal.butter(o, f, kind, fs=SR, output='sos'), x, axis=0).astype(np.float32)


_irs = {}
def hall(sec):
    if sec not in _irs:
        r = np.random.default_rng(11); n = int(sec * SR); t = np.arange(n) / SR; out = np.zeros((n, 2), np.float32)
        for c in range(2):
            z = r.standard_normal(n).astype(np.float32)
            lo, mid, hi = butter(z, 'low', 500), butter(z, 'band', [500, 3500]), butter(z, 'high', 3500)
            ir = lo * np.exp(-6.9 * t / (sec * 1.15)) + mid * np.exp(-6.9 * t / sec) + 0.6 * hi * np.exp(-6.9 * t / (sec * 0.5))
            ir *= np.minimum(1, t / 0.03)
            for d, g in ((0.011, 5), (0.019, 4), (0.027, 3.5), (0.041, 3), (0.053, 2.5)):
                ir[int((d + 0.003 * c * r.random()) * SR)] += g * (1 if r.random() > 0.5 else -1)
            ir = np.concatenate([np.zeros(int(0.018 * SR)), ir])[:n]
            out[:, c] = ir / np.sqrt((ir ** 2).sum())
        _irs[sec] = out
    return _irs[sec]


def seconds(cue, b):
    if cue.swing:
        f = b - math.floor(b); w = 0.5 + cue.swing / 6
        b = math.floor(b) + (f / 0.5 * w if f < 0.5 else w + (f - 0.5) / 0.5 * (1 - w))
    return b * cue.spb


def render_part(cue, P, n):
    I = sampler.inst(P.inst); R = random.Random(zlib.crc32((cue.name + P.name + str(P.layer)).encode()))
    ev = []
    for t, d, p, v, leg, sw in sorted(P.ev, key=lambda e: e[0]):
        a = seconds(cue, t) + R.uniform(-cue.human, cue.human); b = seconds(cue, t + d)
        ev.append((max(0.0, a), max(0.03, b - a), p, max(1, min(127, v + R.uniform(-4, 4))), leg, sw))
    if isinstance(I, sampler.GM): return I.render([(a, d, p, v) for a, d, p, v, _, _ in ev], n)
    out = np.zeros((n, 2), np.float32)
    for a, d, p, v, leg, sw in ev:
        y = I.note(p, v, d + (0.06 if leg else 0), leg, sw); i = int(a * SR); m = min(len(y), n - i)
        if m > 0: out[i:i + m] += y[:m]
    return out


def lufs(x):
    import pyloudnorm
    return pyloudnorm.Meter(SR).integrated_loudness(x.astype(np.float64))


def glue(x, thr_db=-20, ratio=2.0):
    """Slow bus compression; returns the gain curve."""
    e = uniform_filter1d((x ** 2).mean(1), int(0.05 * SR)); e = 10 * np.log10(e[::64] + 1e-10)
    g = -np.maximum(0, e - thr_db) * (1 - 1 / ratio); s = np.zeros_like(g); c = 0.0
    for i, v in enumerate(g): c += (v - c) * (0.08 if v < c else 0.006); s[i] = c
    return np.interp(np.arange(len(x)), np.arange(len(s)) * 64, 10 ** (s / 20)).astype(np.float32)


def render(cue, report=False):
    """-> [stereo layer arrays], exactly one loop long with tails folded back to the start."""
    L = int(round(cue.beats * cue.spb * SR)); tail = int(5 * SR); n = L + tail
    layers = sorted({P.layer for P in cue.parts.values() if P.ev})
    dry = {l: np.zeros((n, 2), np.float32) for l in layers}; send = {l: np.zeros((n, 2), np.float32) for l in layers}
    for P in cue.parts.values():
        if not P.ev: continue
        x = render_part(cue, P, n) * 10 ** (P.gain / 20)
        if report:
            act = x[np.abs(x).max(1) > 1e-4]
            print(f'   {P.layer} {P.name:10} {20 * np.log10(np.sqrt((act ** 2).mean()) + 1e-9) if len(act) else -99:6.1f} dB  {len(P.ev)} notes')
        a = (P.pan + 1) * math.pi / 4; x = x * np.array([math.cos(a), math.sin(a)], np.float32) * 1.414
        dry[P.layer] += x; send[P.layer] += x * P.rev * cue.wet
    ir = hall(cue.hall); outs = []
    for l in layers:
        w = butter(send[l], 'high', 180)
        y = dry[l] + np.stack([signal.oaconvolve(w[:, c], ir[:, c])[:n] for c in range(2)], 1).astype(np.float32) * 0.9
        y = butter(y, 'high', 35)
        # a touch less mud, a touch more air, and a narrower image
        y = y - 0.2 * butter(y, 'band', [180, 400], 1) + 0.45 * butter(y, 'high', 5000, 1)
        mid, side = (y[:, 0] + y[:, 1]) / 2, (y[:, 0] - y[:, 1]) / 2 * 0.7
        y = np.stack([mid + side, mid - side], 1).astype(np.float32) * 10 ** (cue.mix[l] / 20)
        if cue.once:
            f = int(1.5 * SR); y[-f:] *= np.linspace(1, 0, f, dtype=np.float32)[:, None]
        else:
            z = y[:L].copy(); k = min(tail, L); z[:k] += y[L:L + k]; y = z
        outs.append(y)
    # keep the tune just above the bed and the drive a little under both
    if len(outs) == 3:
        l0, l1, l2 = (lufs(o) for o in outs)
        outs[1] = outs[1] * 10 ** (np.clip(l0 + cue.lead - l1, -8, 8) / 20)
        mid = lufs(outs[0] + outs[1])
        outs[2] = outs[2] * 10 ** (np.clip(mid + cue.mix[2] - 2 - l2, -8, 10) / 20)
    # level on the normal mix (bed + body), then share one gain curve across layers
    ref = sum(outs[:2]); g = 10 ** ((cue.lufs - lufs(ref)) / 20); outs = [o * g for o in outs]
    full = sum(outs); wrap = (lambda z: np.concatenate([z[-SR:], z])) if not cue.once else (lambda z: np.concatenate([np.zeros((SR, 2), np.float32), z]))
    curve = glue(wrap(full), cue.lufs - 1, 1.8)[SR:]
    curve = curve * 10 ** (min(3, cue.lufs - lufs(sum(outs[:2]) * curve[:, None])) / 20)
    full = full * curve[:, None]
    pk = maximum_filter1d(np.abs(wrap(full)).max(1), int(0.01 * SR))
    lim = uniform_filter1d(np.minimum(1, 0.89 / (pk + 1e-9)), int(0.008 * SR))[SR:]
    lim = np.minimum(lim, 0.95 / (np.abs(full).max(1) + 1e-9))
    return [o * (curve * lim)[:, None] for o in outs]
