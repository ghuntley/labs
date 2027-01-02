"""A small recording studio: write parts in a compact notation, play them on sampled
instruments (FluidSynth) or synthesised ones, and mix each part on its own channel
into a seamless loop with an optional extra layer for intensity."""
import os, re, struct, subprocess, tempfile, zlib
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from dsp import *

SF2 = os.environ.get('SF2', '/tmp/au/gu.sf2')
WORK = os.environ.get('WORK', '/tmp/au/music')
os.makedirs(WORK, exist_ok=True)

# ------------------------------------------------------------------ notation
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def pc(s): return (NOTE[s[0].upper()] + s[1:].count('#') - s[1:].count('b')) % 12


def N(s):
    """'C4' -> 60, 'F#2' -> 42"""
    if isinstance(s, (int, np.integer)): return int(s)
    m = re.fullmatch(r'([A-Ga-g])([#b]*)(-?\d)', s)
    return 12 * (int(m[3]) + 1) + NOTE[m[1].upper()] + m[2].count('#') - m[2].count('b')


QUAL = {'': [0, 4, 7], 'm': [0, 3, 7], '5': [0, 7], '7': [0, 4, 7, 10], 'm7': [0, 3, 7, 10], 'maj7': [0, 4, 7, 11], '6': [0, 4, 7, 9], 'm6': [0, 3, 7, 9],
        '9': [0, 4, 7, 10, 14], 'm9': [0, 3, 7, 10, 14], 'maj9': [0, 4, 7, 11, 14], 'add9': [0, 4, 7, 14], 'madd9': [0, 3, 7, 14], 'sus4': [0, 5, 7], 'sus2': [0, 2, 7],
        '7sus4': [0, 5, 7, 10], 'dim': [0, 3, 6], 'dim7': [0, 3, 6, 9], 'm7b5': [0, 3, 6, 10], 'aug': [0, 4, 8], '13': [0, 4, 10, 14, 21], 'm11': [0, 3, 7, 10, 14, 17],
        '69': [0, 4, 7, 9, 14], 'mmaj7': [0, 3, 7, 11], '7#9': [0, 4, 10, 15], '11': [0, 7, 10, 14, 17]}


class Ch:
    def __init__(s, name):
        s.name = name; main, _, bass = name.partition('/')
        m = re.fullmatch(r'([A-G][#b]?)(.*)', main); s.root = pc(m[1]); s.iv = QUAL[m[2]]; s.bass = pc(bass) if bass else s.root
    def low(s, lo=36):
        """Bass note at or above lo."""
        return lo + (s.bass - lo) % 12
    def at(s, lo=48): r = lo + (s.root - lo) % 12; return [r + i for i in s.iv]
    def tones(s): return [(s.root + i) % 12 for i in s.iv]
    def voice(s, centre=62, n=4, drop=()):
        """Close voicing around a centre pitch."""
        T = [t for i, t in enumerate(s.tones()) if s.iv[i] not in drop]
        while len(T) > n: T.remove((s.root + 7) % 12) if (s.root + 7) % 12 in T else T.pop(0)
        best = None
        for k in range(len(T)):
            order = T[k:] + T[:k]
            for base in range(centre - 12, centre + 6):
                if base % 12 != order[0]: continue
                v = [base]
                for t in order[1:]: v.append(v[-1] + ((t - v[-1]) % 12 or 12))
                while len(v) < n: v.append(v[len(v) - len(T)] + 12)
                d = abs(sum(v) / len(v) - centre)
                if best is None or d < best[0]: best = (d, v)
        return best[1]
    def power(s, lo=40): r = lo + (s.root - lo) % 12; return [r, r + 7, r + 12]


def prog(s, beats=4):
    """'Am F | C G' -> [(beat, length, Ch)]. Bars split by |; chords in a bar share it."""
    out, b = [], 0.0
    bars = s.split('|') if '|' in s else s.split()
    for bar in bars:
        cs = bar.split()
        if not cs: continue
        L = beats / len(cs)
        for c in cs:
            if c == '%' and out: out[-1] = (out[-1][0], out[-1][1] + L, out[-1][2])
            else: out.append((b, L, Ch(c)))
            b += L
    return out


def mel(s, step=0.5):
    """'E4 . G4 - A4:2 r C5+E5' -> [(beat, len, [pitches])]. Each token is `step` beats; ':n' sets n steps; '-' holds; '.' or 'r' rests."""
    out, b = [], 0.0
    for tok in s.replace('|', ' ').split():
        name, _, d = tok.partition(':'); d = float(d) * step if d else step
        if name == '-':
            if out: out[-1] = (out[-1][0], out[-1][1] + d, out[-1][2])
        elif name not in ('.', 'r'): out.append((b, d, [N(p) for p in name.split('+')]))
        b += d
    return out


# ------------------------------------------------------------------ sampled instruments
def _vlq(n):
    o = [n & 127]; n >>= 7
    while n: o.append((n & 127) | 128); n >>= 7
    return bytes(reversed(o))


def fluid(notes, program, bpm, length, bank=0, drums=False, tail=4.0, bend=None):
    """notes: [(beat, len, pitch, vel 0..1)] -> stereo audio, dry."""
    TPB = 960; ch = 9 if drums else 0
    ev = [(0, 0, bytes([0xB0 | ch, 0, bank])), (0, 0, bytes([0xC0 | ch, program])), (0, 0, bytes([0xB0 | ch, 7, 110])), (0, 0, bytes([0xB0 | ch, 91, 0])), (0, 0, bytes([0xB0 | ch, 93, 0]))]
    for b, d, p, v in notes:
        t0 = max(0, int(b * TPB)); t1 = max(t0 + 10, int((b + d) * TPB)); p = int(max(0, min(127, p)))
        ev.append((t0, 2, bytes([0x90 | ch, p, int(max(1, min(127, v * 127)))]))); ev.append((t1, 1, bytes([0x80 | ch, p, 0])))
    for b, val in bend or []:
        x = int(max(0, min(16383, 8192 + val * 4096))); ev.append((max(0, int(b * TPB)), 1, bytes([0xE0 | ch, x & 127, x >> 7])))
    ev.sort(key=lambda e: (e[0], e[1]))
    out = bytearray(b'\x00\xff\x51\x03' + int(60e6 / bpm).to_bytes(3, 'big')); now = 0
    for t, _, m in ev: out += _vlq(t - now) + m; now = t
    end = int((length + tail) * bpm / 60 * TPB); out += _vlq(max(0, end - now)) + b'\xff\x2f\x00'
    data = b'MThd' + struct.pack('>IHHH', 6, 0, 1, TPB) + b'MTrk' + struct.pack('>I', len(out)) + out
    key = f'{WORK}/c{zlib.crc32(data):08x}{len(data)}.wav'
    if not os.path.exists(key):
        with tempfile.TemporaryDirectory(dir=WORK) as d:
            open(d + '/a.mid', 'wb').write(data)
            subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '0.6', '-r', str(SR), '-O', 'float', '-T', 'wav', '-o', 'synth.polyphony=512', '-F', d + '/a.wav', SF2, d + '/a.mid'], check=True, capture_output=True)
            os.replace(d + '/a.wav', key)
    a, _ = sf.read(key, dtype='float32')
    n = secs(length + tail)
    return np.pad(a, ((0, max(0, n - len(a))), (0, 0)))[:n]


# ------------------------------------------------------------------ synthesisers
def _syn(fn):
    def make(**kw):
        def play(notes, bpm, length, tail=4.0):
            out = np.zeros((secs(length + tail), 2), F32); cache = {}
            for i, (b, d, p, v) in enumerate(notes):
                g = d * 60 / bpm; k = (p, round(g, 2), round(v, 1), i % 3)
                if k not in cache: cache[k] = stereo(fn(float(hz(p)), g, round(v, 1) or 0.1, seed=p * 3 + i % 3, **kw))
                place(out, cache[k], secs(b * 60 / bpm))
            return out
        play.one = lambda f, g, v=1.0: fn(f, g, v, **kw)
        return play
    return make


def _line(fn):
    """A monophonic patch that glides between notes."""
    def make(**kw):
        def play(notes, bpm, length, tail=4.0): return stereo(fn(sorted(notes), bpm, secs(length + tail), **kw))
        return play
    return make


def _gate(notes, bpm, n, glide=0.0):
    f = np.zeros(n); on = []; prev = None
    for b, d, p, v in notes:
        i = secs(b * 60 / bpm); j = min(n, secs((b + d) * 60 / bpm)); fr = float(hz(p))
        if i >= n: break
        seg = np.full(n - i, fr)
        if prev is not None and glide > 0:
            k = min(len(seg), secs(glide * 4)); seg[:k] = fr * (prev / fr) ** np.exp(-np.arange(k) / SR / glide)
        f[i:] = seg; on.append((i, j, v)); prev = fr
    if on: f[:on[0][0]] = f[on[0][0]]
    return f, on


def _env(n, on, a, d, s, r):
    e = np.zeros(n, F32); vel = np.zeros(n, F32)
    for i, j, v in on:
        L = min(n - i, j - i + secs(r * 1.5)); seg = adsr(L, (j - i) / SR, a, d, s, r)
        e[i:i + L] = np.maximum(e[i:i + L] * 0.3, seg); vel[i:] = v
    return e, vel


@_line
def acid(notes, bpm, n, cut=300, env=2600, res=0.8, dec=0.18, drive=2.5, wave='saw', glide=0.03):
    f, on = _gate(notes, bpm, n, glide); e, vel = _env(n, on, 0.003, 0.4, 0.6, 0.03); fe, _ = _env(n, on, 0.002, dec, 0.0, 0.05)
    return sat(ladder(osc(wave, f), cut + env * fe * vel ** 2, res, 1.5) * e * (0.5 + 0.5 * vel), drive) * 0.6


@_line
def subbass(notes, bpm, n, cut=500, env=900, dec=0.15, wave='saw', sub=0.7, res=0.15, drive=1.5, a=0.004, r=0.05, s=0.8, glide=0.0):
    f, on = _gate(notes, bpm, n, glide); e, vel = _env(n, on, a, 0.3, s, r); fe, _ = _env(n, on, 0.002, dec, 0.1, r)
    x = ladder(osc(wave, f) * 0.7 + osc('saw', f * 1.004) * 0.3, cut + env * fe * vel, res) + osc('sin', f) * sub
    return sat(x * e * (0.4 + 0.6 * vel), drive) * 0.6


@_line
def reese(notes, bpm, n, cut=700, lfo=0.3, depth=400, drive=2.0):
    f, on = _gate(notes, bpm, n, 0.04); e, vel = _env(n, on, 0.01, 0.5, 0.9, 0.12); t = np.arange(n) / SR
    x = sum(osc('saw', f * 2 ** (d / 12), ph=i * 0.3) for i, d in enumerate((-0.16, 0.0, 0.13, 0.22))) / 2.5
    return sat(ladder(x, cut + depth * np.sin(2 * np.pi * lfo * t), 0.25) * e + osc('sin', f) * e * 0.6, drive) * 0.5


@_line
def lead(notes, bpm, n, cut=2500, env=2500, wave='saw', glide=0.025, vib=0.12, a=0.01, r=0.15, det=0.08, res=0.2, s=0.8):
    f, on = _gate(notes, bpm, n, glide); e, vel = _env(n, on, a, 0.4, s, r); fe, _ = _env(n, on, a, 0.3, 0.3, r); t = np.arange(n) / SR
    f = f * 2 ** (vib * np.sin(2 * np.pi * 5.4 * t) / 12)
    x = osc(wave, f) * 0.6 + osc('saw', f * 2 ** (det / 12), ph=0.4) * 0.5
    return ladder(x, cut + env * fe, res) * e * (0.5 + 0.5 * vel) * 0.6


@_syn
def pluck(f, g, v, seed=0, cut=500, env=4000, dec=0.18, wave='saw', r=0.15, res=0.2, det=0.1):
    n = secs(min(g, 1.5) + r * 1.5 + dec); e = adsr(n, min(g, 1.5), 0.002, dec * 1.5, 0.0, r + dec * 0.5); fe = decay(n, dec * 0.6)
    x = osc(wave, f, n, ph=seed * 0.37) * 0.6 + osc('saw', f * 2 ** (det / 12), n, ph=seed * 0.71) * 0.5
    return svf(x, cut + env * fe * v, 0.8 + res * 4) * e * v * 0.6


@_syn
def pad(f, g, v, seed=0, cut=1400, a=0.6, r=1.2, spread=0.14, voices=5, move=0.3, sub=0.0):
    n = secs(g + r * 1.3); t = np.arange(n) / SR; e = adsr(n, g, a, 1.0, 0.85, r)
    x = supersaw(f, n, voices, spread, seed)
    x = svf(x, cut * (1 + move * np.sin(2 * np.pi * 0.21 * t + seed)) * (0.6 + 0.4 * e), 0.8)
    if sub: x = x + (osc('tri', f / 2, n) * sub)[:, None]
    return x * (e * v * 0.35)[:, None]


@_syn
def stab(f, g, v, seed=0, cut=900, env=5000, dec=0.25, r=0.12, spread=0.2, s=0.25):
    n = secs(g + r * 1.5); e = adsr(n, g, 0.003, dec, s, r); fe = decay(n, dec * 0.5)
    return svf(supersaw(f, n, 5, spread, seed), cut + env * fe * v, 1.0) * (e * v * 0.4)[:, None]


@_syn
def rave(f, g, v, seed=0, dec=0.5):
    """Hollow detuned rave chord voice: pulse waves an octave apart with a pitch dip."""
    n = secs(g + 0.3); t = np.arange(n) / SR; e = adsr(n, g, 0.005, dec, 0.5, 0.15)
    ff = f * 2 ** (-0.6 * np.exp(-t / 0.03) / 12); pw = 0.3 + 0.15 * np.sin(2 * np.pi * 3 * t)
    x = np.stack([osc('sq', ff * 0.994, pw=pw) + osc('saw', ff * 2.003) * 0.5, osc('sq', ff * 1.006, pw=pw, ph=0.5) + osc('saw', ff * 0.5) * 0.5], 1)
    return chorus(svf(x, 1800 + 3000 * decay(n, 0.2), 1.2), 0.6, 1.2, 3) * (e * v * 0.3)[:, None]


@_syn
def keys(f, g, v, seed=0, bright=1.0, dec=1.6, trem=0.0):
    """FM electric piano."""
    n = secs(g + 0.5); t = np.arange(n) / SR; e = adsr(n, g, 0.002, dec, 0.0, 0.25)
    ph = 2 * np.pi * f * t; idx = (1.6 * v * bright) * np.exp(-t / 0.35) + 0.2
    x = np.sin(ph + idx * np.sin(ph)) + 0.25 * v * bright * np.sin(ph + 2 * np.sin(ph * 14) * np.exp(-t / 0.02)) * np.exp(-t / 0.08)
    x = (x * e * v * 0.5).astype(F32)
    if trem: m = np.sin(2 * np.pi * trem * t) * 0.3; return np.stack([x * (1 + m), x * (1 - m)], 1).astype(F32)
    return x


@_syn
def bell(f, g, v, seed=0, dec=1.5, ratio=3.5, idx=2.0):
    n = secs(dec * 3); t = np.arange(n) / SR; ph = 2 * np.pi * f * t
    return (np.sin(ph + idx * np.exp(-t / (dec * 0.3)) * np.sin(ph * ratio)) * decay(n, dec * 0.6, 0.002) * v * 0.4).astype(F32)


@_syn
def organ(f, g, v, seed=0, bars=(0.8, 1, 0.6, 0.5, 0, 0.3, 0, 0.2), perc=0.5, r=0.04):
    n = secs(g + r * 2); t = np.arange(n) / SR; e = adsr(n, g, 0.006, 0.1, 1.0, r); x = np.zeros(n)
    for m, a in zip((0.5, 1, 1.5, 2, 3, 4, 5, 6), bars):
        if a and f * m < 12000: x += a * np.sin(2 * np.pi * f * m * t + m)
    x += perc * np.sin(2 * np.pi * f * 3 * t) * np.exp(-t / 0.12)
    return (x * e * (0.6 + 0.4 * v) * 0.18).astype(F32)


@_syn
def glass(f, g, v, seed=0, a=0.8, r=2.0):
    n = secs(g + r * 1.3); t = np.arange(n) / SR; e = adsr(n, g, a, 1, 0.9, r)
    x = sum(w * np.sin(2 * np.pi * f * m * t + 0.6 * np.sin(2 * np.pi * (0.3 + m * 0.1) * t + seed)) for m, w in ((1, 1), (2.001, 0.4), (3.003, 0.15), (4.01, 0.08)))
    return (x * e * v * 0.3).astype(F32)


@_syn
def drone(f, g, v, seed=0, cut=400, a=2.0, r=3.0):
    n = secs(g + r * 1.3); t = np.arange(n) / SR; e = adsr(n, g, a, 1, 1, r)
    x = supersaw(f, n, 5, 0.25, seed); x = ladder(x, cut * (1 + 0.5 * np.sin(2 * np.pi * 0.13 * t + seed)), 0.35, 1.5)
    return x * (e * v * 0.4)[:, None]


# ------------------------------------------------------------------ drum machines
def _sweep(f0, f1, k, n): t = np.arange(n) / SR; return f1 + (f0 - f1) * np.exp(-t / k)


def kick(f=50, punch=160, dec=0.28, click=0.3, drive=1.6, k=0.03):
    n = secs(dec * 3); x = osc('sin', _sweep(punch, f, k, n)) * decay(n, dec * 0.5, 0.001)
    x = x + hp(noise(n, 1), 2000) * decay(n, 0.004) * click
    return fade(sat(x, drive), 0.0005, 0.02)


def snare(f=190, dec=0.16, tone=0.6, nz=0.8, bright=5000, seed=2):
    n = secs(dec * 4); x = osc('sin', _sweep(f * 1.5, f, 0.01, n)) * decay(n, 0.05) * tone + osc('sin', f * 1.78, n) * decay(n, 0.03) * tone * 0.5
    return fade(sat(x + bp(noise(n, seed), 900, bright + 3000) * decay(n, dec * 0.5) * nz * 1.5, 1.5), 0.0005, 0.02)


def clap(dec=0.14, seed=3):
    n = secs(dec * 4 + 0.05); w = bp(noise(n, seed), 900, 5000); e = np.zeros(n, F32)
    for i, o in enumerate((0, 0.011, 0.021)): place(e, decay(n, 0.006), secs(o))
    place(e, decay(n, dec * 0.5), secs(0.03)); return fade(w * e * 1.5)


def _metal(n, base=1.0): return sum(osc('sq', f * base, n, ph=i * 0.17) for i, f in enumerate((205.3, 304.4, 369.6, 522.7, 540, 800))) / 6


def hat(dec=0.04, tone=8000, seed=4):
    n = secs(dec * 5); x = hp(_metal(n, 1.6) * 0.7 + noise(n, seed) * 0.5, tone * 0.8, 4)
    return fade(peak(x, tone + 2000, 4) * decay(n, dec * 0.6) * 1.5, 0.0005, 0.01)


def ride(dec=0.8):
    n = secs(dec * 3); return fade(hp(_metal(n, 2.3) + noise(n, 8) * 0.15, 5000, 2) * (decay(n, dec * 0.5) * 0.6 + decay(n, 0.02) * 0.6), 0.001, 0.05)


def crash(dec=1.6):
    n = secs(dec * 2.5); return np.stack([fade(hp(_metal(n, 1.3 + c * 0.05) * 0.5 + noise(n, 20 + c), 3500) * decay(n, dec * 0.4, 0.002), 0.001, 0.1) for c in range(2)], 1)


def tom(f=110, dec=0.3):
    n = secs(dec * 3); return fade(sat(osc('sin', _sweep(f * 1.6, f, 0.04, n)) * decay(n, dec * 0.5) + lp(noise(n, 5), 2000) * decay(n, 0.02) * 0.4, 1.4))


def rim():
    n = secs(0.08); return fade((osc('tri', 480, n) + osc('sin', 1700, n) * 0.6) * decay(n, 0.008) + hp(noise(n, 6), 3000) * decay(n, 0.003) * 0.5)


def shaker(dec=0.05, seed=7):
    n = secs(dec * 4); return fade(bp(noise(n, seed), 5000, 11000) * decay(n, dec * 0.6, dec * 0.4))


def cowbell():
    n = secs(0.4); return fade(bp(osc('sq', 540, n) + osc('sq', 800, n), 600, 3000) * (decay(n, 0.08) * 0.6 + decay(n, 0.01)))


def tamb(seed=9):
    n = secs(0.3); return fade(hp(_metal(n, 9) + noise(n, seed) * 0.6, 6000) * (decay(n, 0.06, 0.004)))


def boom(dec=1.8):
    n = secs(dec * 2.5); x = osc('sin', _sweep(110, 34, 0.12, n)) * decay(n, dec * 0.4, 0.003) + lp(noise(n, 11), 300) * decay(n, 0.3) * 1.5
    return fade(sat(x, 1.5), 0.001, 0.2)


def riser(sec, f0=300, f1=9000, seed=12):
    n = secs(sec); u = np.linspace(0, 1, n)
    return np.stack([svf(noise(n, seed + c), f0 * (f1 / f0) ** u, 2.0, 'bp') * (u ** 2) for c in range(2)], 1).astype(F32)


def kit909(**o):
    return {'k': kick(**{'f': 52, 'punch': 190, 'dec': 0.3, 'click': 0.5, 'drive': 2.0, **o}), 's': snare(), 'c': clap(), 'h': hat(), 'o': hat(0.28), 'r': ride(), 'x': crash(),
            'm': rim(), 't': tom(90), 'T': tom(140), 'p': shaker(), 'b': cowbell(), 'j': tamb()}


def kit808():
    return {'k': kick(46, 110, 0.6, 0.1, 1.3, 0.02), 's': snare(180, 0.12, 0.9, 0.6), 'c': clap(0.18), 'h': hat(0.035, 7000), 'o': hat(0.3, 7000), 'r': ride(), 'x': crash(),
            'm': rim(), 't': tom(80, 0.4), 'T': tom(130, 0.35), 'p': shaker(), 'b': cowbell(), 'j': tamb()}


GM = {'k': 36, 'K': 35, 's': 38, 'S': 40, 'm': 37, 'c': 39, 'h': 42, 'f': 44, 'o': 46, 'x': 49, 'X': 57, 'r': 51, 'R': 53, 't': 45, 'T': 48, 'l': 41, 'L': 43, 'u': 50,
      'j': 54, 'b': 56, 'p': 70, 'q': 69, 'g': 63, 'G': 64, 'n': 60, 'N': 61, 'w': 75, 'W': 76, 'y': 81, 'z': 39, 'i': 73, 'v': 58}


# ------------------------------------------------------------------ the song
class Part:
    def __init__(s, song, name, inst, **mix):
        s.song, s.name, s.inst, s.mix, s.notes, s.audio = song, name, inst, mix, [], None

    def n(s, b, d, p, v=0.8, hum=None):
        """One note or chord at beat b."""
        if isinstance(p, (list, tuple)):
            for q in p: s.n(b, d, q, v, hum)
            return s
        h = s.mix.get('hum', 0.006) if hum is None else hum; R = s.song.R
        b = s.song.swing(b) + (R.uniform(-h, h) * s.song.bpm / 60 if h else 0)
        s.notes.append((max(0.0, b), max(0.02, d), N(p), float(np.clip(v * (1 + R.uniform(-0.06, 0.06) if h else v), 0.05, 1)))); return s

    def mel(s, bar, text, v=0.8, step=0.5, tr=0, leg=0.95, rep=1, every=None):
        M = mel(text, step); L = every * s.song.sig if every else (np.ceil(max(b + d for b, d, _ in M) / s.song.sig - 1e-6) * s.song.sig)
        for r in range(rep):
            for b, d, ps in M: s.n(bar * s.song.sig + r * L + b, d * leg, [p + tr for p in ps], v)
        return s

    def chords(s, bar, P, pat=None, v=0.7, centre=62, n=4, step=0.5, leg=0.95, strum=0.0, voicing=None, gate=None):
        """Play a progression. pat: rhythm over each bar like 'x..x..x.' (X accent, x normal, o soft, - hold, . rest)."""
        for b, L, c in P:
            ps = voicing(c) if voicing else c.voice(centre, n)
            for o, d, a in s._rhythm(pat, L, step, b):
                for i, p in enumerate(ps): s.n(bar * s.song.sig + b + o + i * strum * s.song.bpm / 60, (gate or d * leg), p, v * a)
        return s

    def _rhythm(s, pat, L, step, b0=0.0):
        if not pat: return [(0.0, L, 1.0)]
        pat = pat.replace(' ', '').replace('|', ''); out = []; k = 0
        if not pat: return out
        while k * step < L - 1e-6:
            ch = pat[int(round(b0 / step + k)) % len(pat)]
            if ch in 'Xxo':
                d = 1
                while (k + d) * step < L - 1e-6 and pat[int(round(b0 / step + k + d)) % len(pat)] == '-': d += 1
                out.append((k * step, d * step, {'X': 1.0, 'x': 0.8, 'o': 0.5}[ch]))
            k += 1
        return out

    def bass(s, bar, P, pat='x-', v=0.8, lo=33, step=0.5, leg=0.9):
        """pat over the chord: digits/letters pick intervals. x root, o soft root, 5 fifth, 8 octave, 3 third, 7 seventh, 6 sixth, 4 fourth, 9 ninth, b flat seventh, c chromatic approach."""
        pat = pat.replace(' ', '').replace('|', '')
        for ci, (b, L, c) in enumerate(P):
            r = c.low(lo); third = 3 if 3 in c.iv else 4 if 4 in c.iv else 5; sev = 11 if 11 in c.iv else 10
            nxt = P[(ci + 1) % len(P)][2].low(lo)
            iv = {'x': 0, 'X': 0, 'o': 0, '1': 0, '3': third, '4': 5, '5': 7, '6': 9, '7': sev, '8': 12, '9': 14, 'b': 10, '2': 2, 'f': -5, 'c': nxt - r - 1, 'd': nxt - r + 1, 't': third + 12}
            k = 0
            while k * step < L - 1e-6:
                ch = pat[int(round(b / step + k)) % len(pat)]
                if ch in iv:
                    d = 1
                    while (k + d) * step < L - 1e-6 and pat[int(round(b / step + k + d)) % len(pat)] == '-': d += 1
                    s.n(bar * s.song.sig + b + k * step, d * step * leg, r + iv[ch], v * (1.0 if ch == 'X' else 0.55 if ch == 'o' else 0.85))
                k += 1
        return s

    def arp(s, bar, P, order=(0, 1, 2, 3, 2, 1), v=0.7, centre=64, n=4, step=0.25, leg=0.9, oct=0, acc=None):
        for b, L, c in P:
            ps = c.voice(centre, n); ps = ps + [p + 12 for p in ps] + [p + 24 for p in ps]
            for k in range(int(round(L / step))):
                i = order[k % len(order)]
                if i is None: continue
                a = acc[k % len(acc)] if acc else (1.0 if k % 4 == 0 else 0.8)
                s.n(bar * s.song.sig + b + k * step, step * leg, ps[i] + oct, v * a)
        return s

    def beat(s, bar, bars, grid, v=0.9, step=0.25):
        """grid: {'k': 'x...x...x...x...', 's': '....x.......x...'} ; X accent, x hit, o mid, g ghost."""
        for name, pat in grid.items():
            pat = pat.replace(' ', '').replace('|', '')
            if not pat: continue
            for k in range(int(round(bars * s.song.sig / step))):
                ch = pat[k % len(pat)]
                if ch in 'Xxog': s.hit(bar * s.song.sig + k * step, name, v * {'X': 1.0, 'x': 0.82, 'o': 0.58, 'g': 0.3}[ch])
        return s

    def hit(s, b, name, v=0.9):
        h = s.mix.get('hum', 0.004); R = s.song.R
        b = s.song.swing(b) + (R.uniform(-h, h) * s.song.bpm / 60 if h else 0)
        s.notes.append((max(0.0, b), 0.25, name, float(np.clip(v * (1 + R.uniform(-0.05, 0.05)), 0.05, 1)))); return s

    def fill(s, bar, names='sssTTTtt', v=0.85, step=0.25, at=None):
        at = s.song.sig - len(names) * step if at is None else at
        for i, c in enumerate(names):
            if c != '.': s.hit(bar * s.song.sig + at + i * step, c, v * (0.7 + 0.3 * i / len(names)))
        return s

    def add(s, bar, audio, g=1.0):
        """Drop raw audio in at a bar."""
        if s.audio is None: s.audio = np.zeros((s.song.n + secs(8), 2), F32)
        place(s.audio, stereo(audio), s.song.at(bar * s.song.sig), g); return s

    def render(s):
        S = s.song; I = s.inst
        if I is None: x = np.zeros((S.n + secs(4), 2), F32)
        elif isinstance(I, dict):
            x = np.zeros((S.n + secs(6), 2), F32); pans = s.mix.get('pans', {'h': 0.25, 'o': 0.25, 'r': -0.3, 'p': -0.4, 't': -0.25, 'T': 0.25, 'j': 0.4, 'b': -0.2, 'm': -0.1})
            lv = s.mix.get('lv', {}); cache = {k: stereo(v, pans.get(k, 0)) * lv.get(k, 1.0) for k, v in I.items()}
            for b, d, k, v in s.notes: place(x, cache[k], S.at(b), v ** 1.5)
        elif isinstance(I, tuple) and I[0] == 'kit':
            x = fluid([(b, d, GM[k] if isinstance(k, str) else k, v) for b, d, k, v in s.notes], I[1], S.bpm, S.len, drums=True)
        elif isinstance(I, (int, tuple)):
            bank, p = (0, I) if isinstance(I, int) else I
            x = fluid(s.notes, p, S.bpm, S.len, bank, bend=s.mix.get('bend'))
        else: x = I(s.notes, S.bpm, S.len)
        if s.audio is not None:
            m = max(len(x), len(s.audio)); y = np.zeros((m, 2), F32); y[:len(x)] += x; y[:len(s.audio)] += s.audio; x = y
        return x


class Song:
    def __init__(s, name, bpm, bars, key='C', sig=4, swing=0.0, swing8=False, seed=None, verb=(1.8, 6000), level=-16.0):
        s.name, s.bpm, s.bars, s.key, s.sig, s.sw, s.sw8, s.verb, s.level = name, bpm, bars, key, sig, swing, swing8, verb, level
        s.parts = []; s.R = np.random.default_rng(seed if seed is not None else zlib.crc32(name.encode()))
        s.len = bars * sig * 60 / bpm; s.n = secs(s.len); s.post = None; s.kicks = None

    def at(s, b): return int(round(b * 60 / s.bpm * SR))

    def swing(s, b):
        if not s.sw: return b
        g = 0.5 if s.sw8 else 0.25; k = b / g
        return b + s.sw * g if abs(k - round(k)) < 1e-3 and int(round(k)) % 2 == 1 else b

    def part(s, name, inst, gain=0.0, **mix):
        """gain in dB against the others. mix: pan, rev, dly, hp, lp, eq, drive, amp, cho, duck, comp, width, layer, fx, hum, wow, crush."""
        p = Part(s, name, inst, gain=gain, **mix); s.parts.append(p); return p

    def _mix(s, p, x):
        m = p.mix; n = s.n
        x = x / (active_rms(x) + 1e-9) * 0.1
        if 'amp' in m: x = stereo(amp(mono(x), **(m['amp'] if isinstance(m['amp'], dict) else {'drive': m['amp']})))
        if 'drive' in m: x = sat(x * 3, m['drive']) / 3
        if 'crush' in m: x = crush(x * 3, *m['crush']) / 3
        if 'wow' in m: x = wow(x, m['wow'])
        if 'fx' in m: x = m['fx'](x)
        x = wrap(x, n) if len(x) >= n else np.pad(x, ((0, n - len(x)), (0, 0)))
        def tone(y):
            if 'hp' in m: y = hp(y, m['hp'])
            if 'lp' in m: y = lp(y, m['lp'])
            for f, g, *q in m.get('eq', []): y = peak(y, f, g, q[0] if q else 1.0)
            if 'comp' in m: y = comp(y, -22, m['comp'], 0.008, 0.12)
            if 'cho' in m: y = chorus(y, m['cho'])
            return y
        x = circ(tone, x, 1.0)
        if 'auto' in m: x = m['auto'](x)
        x = x / (active_rms(x) + 1e-9) * 0.1 * db(m['gain'])
        if 'width' in m: x = width(x, m['width'])
        pan = m.get('pan')
        if pan is None and m.get('layer', 0) == 0 and not m.get('kick') and np.corrcoef(x[::50, 0], x[::50, 1])[0, 1] > 0.97 and m['gain'] <= -6 and not isinstance(p.inst, (dict, tuple)):
            s.side = -getattr(s, 'side', 1); pan = 0.3 * s.side  # supporting parts step out of the middle
        if pan: x = stereo(mono(x), pan) if m.get('mono', True) else stereo(x, pan)
        if 'duck' in m and s.kicks: x = x * duck(n, s.kicks, m['duck'], m.get('rel', 0.2))[:, None]
        return x.astype(F32)

    def render(s):
        for p in s.parts:
            if p.mix.get('kick'): s.kicks = (s.kicks or []) + [s.at(b) for b, _, k, v in p.notes if k in ('k', 'K', 36, 35) or p.mix.get('kick') == 'all']
        with ThreadPoolExecutor(int(os.environ.get('THREADS', 4))) as ex: raw = list(ex.map(lambda p: p.render(), s.parts))
        out = {}
        for layer in sorted({p.mix.get('layer', 0) for p in s.parts}):
            dry = np.zeros((s.n, 2), F32); rv = np.zeros_like(dry); dl = np.zeros_like(dry)
            for p, x in zip(s.parts, raw):
                if p.mix.get('layer', 0) != layer: continue
                if not np.abs(x).max() > 0: print('silent part', s.name, p.name); continue
                y = s._mix(p, x); dry += y
                if os.environ.get('REPORT'): print(f'    {p.name:10s} L{layer} rms {20 * np.log10(rms(y)):.1f} peak {np.abs(y).max():.2f}')
                if os.environ.get('STEMS'): sf.write(f'{WORK}/{s.name}.{p.name}.wav', y, SR)
                if p.mix.get('rev', 0.15): rv += y * p.mix.get('rev', 0.15)
                if p.mix.get('dly'): dl += y * p.mix['dly']
            if dl.any():
                d = delay(dl, 0.75 * 60 / s.bpm, 0.38, 3000, loop=True); dry += d; rv += d * 0.3
            out[layer] = dry + reverb(hp(rv, 180), s.verb[0], s.verb[1], loop=True) * 0.9
        return master(s, out)


def master(s, out):
    import pyloudnorm
    full = sum(out.values())
    def bus(y):
        y = hp(y, 35); y = shelf(y, 110, -2.0, False); y = peak(y, 320, -1.5, 0.9); y = peak(y, 2800, -1.0, 0.8); y = shelf(y, 7000, 1.5)  # leave a little room for voices
        y = width(y, 1.25)
        if s.post: y = s.post(y)
        return y
    pre = {k: circ(bus, v, 1.0) for k, v in out.items()}
    full = sum(pre.values()); g0 = 0.12 / rms(full)
    meter = pyloudnorm.Meter(SR)
    glue = lambda y: comp(y, -14, 1.8, 0.025, 0.2, key=None)
    ref = circ(glue, full * g0, 1.0)
    g1 = db(s.level - meter.integrated_loudness(ref))
    # one shared gain curve keeps the layers summing to the mastered mix
    mixed = full * g0; env = circ(lambda y: glue(y), mixed, 1.0) * g1
    fin = circ(lambda y: limit(np.tanh(y * 0.9) / 0.9 if np.abs(y).max() > 1.2 else y, 0.94), env, 0.5)
    if len(pre) == 1: return {0: fin.astype(F32)}
    h = 256; k = len(fin) // h
    e = lambda y: np.sqrt((np.abs(y[:k * h]).mean(1).reshape(k, h) ** 2).mean(1)) + 1e-6
    curve = uniform_filter1d(np.clip(e(fin) / e(mixed), 0, g1 * 1.5), 5)
    curve = np.interp(np.arange(len(fin)), np.arange(k) * h + h / 2, curve).astype(F32)[:, None]
    res = {i: (v * g0 * curve).astype(F32) for i, v in pre.items()}
    pk = np.abs(sum(res.values())).max()
    return {i: v * min(1, 0.97 / pk) for i, v in res.items()}
