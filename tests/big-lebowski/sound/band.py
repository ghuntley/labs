"""A small studio for composed cues: parts written as notes, played by FluidSynth with the MuseScore General
soundfont (MIT) or by a few synthesised voices, then mixed stem by stem into a seamless loop."""
import os, re, struct, subprocess, zlib
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, fftconvolve, lfilter, resample_poly, welch, firwin2

W = os.environ.get('SOUND_WORK', '/tmp/mus')
SF2 = f'{W}/sf/MuseScore_General.sf2'
SF2_URL = 'https://ftp.osuosl.org/pub/musescore/soundfont/MuseScore_General/MuseScore_General.sf2'
WORK = f'{W}/band'
SR, TPB = 44100, 960

GM = dict(piano=0, bright=1, honky=3, rhodes=4, ep=5, harpsi=6, clav=7, celesta=8, glock=9, box=10, vibes=11, marimba=12, xylo=13, bells=14,
          organ=16, porgan=17, rorgan=18, church=19, accordion=21, harmonica=22, nylon=24, steel=25, jazzgtr=26, clean=27, muted=28, drive=29, dist=30,
          upright=32, bass=33, pick=34, fretless=35, slap=36, sbass=38, sbass2=39, violin=40, viola=41, cello=42, contra=43, trem=44, pizz=45, harp=46,
          timp=47, strings=48, slow=49, sstr=50, choir=52, oohs=53, hit=55, trumpet=56, trombone=57, tuba=58, mtpt=59, horn=60, brass=61, sbrass=62,
          alto=65, tenor=66, bari=67, oboe=68, ehorn=69, bassoon=70, clar=71, piccolo=72, flute=73, whistle=78, square=80, saw=81, warm=89, poly=90,
          bowed=92, metal=93, halo=94, sweep=95, crystal=98, sitar=104, banjo=105, kalimba=108, fiddle=110, steeldrum=114, wood=115, taiko=116)
VAR = dict(twelve=(8, 25), mandolin=(16, 25), funkgtr=(8, 28), hawai=(8, 26), castanets=(8, 115), grand=(8, 0), harpsi2=(8, 6), bigdrum=(8, 116),
           vlns=(20, 48), vlns2=(25, 48), vlas=(30, 48), vcs=(40, 48), cbs=(50, 48), vlns_s=(20, 49), vlas_s=(30, 49), vcs_s=(40, 49), cbs_s=(50, 49),
           vpizz=(20, 45), apizz=(30, 45), cpizz=(40, 45), bpizz=(50, 45), vtrem=(20, 44), ctrem=(40, 44), brass2=(8, 61), organ2=(8, 16))
KIT = dict(k=36, r=37, s=38, c=39, s2=40, f=41, h=42, t=45, p=44, o=46, m=47, T=50, x=49, R=51, b=53, tb=54, cb=56, x2=57,
           bh=60, bl=61, cm=62, ch=63, cl=64, th=65, tl=66, sh=70, cv=75, wh=76, wl=77, tr=81, g=69, ag=67, al=68)
NOTE = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
QUAL = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'm7': (0, 3, 7, 10), 'M7': (0, 4, 7, 11), 'm9': (0, 3, 7, 10, 14), '9': (0, 4, 7, 10, 14),
        'M9': (0, 4, 7, 11, 14), '6': (0, 4, 7, 9), 'm6': (0, 3, 7, 9), 'dim': (0, 3, 6), 'dim7': (0, 3, 6, 9), 'm7b5': (0, 3, 6, 10), 'aug': (0, 4, 8),
        'sus': (0, 5, 7), 'sus2': (0, 2, 7), '7sus': (0, 5, 7, 10), '5': (0, 7), 'mM7': (0, 3, 7, 11), 'add9': (0, 4, 7, 14), 'madd9': (0, 3, 7, 14),
        '7b9': (0, 4, 7, 10, 13), '13': (0, 4, 10, 14, 21), 'm11': (0, 3, 7, 10, 17)}


def pc(s): return (NOTE[s[0]] + s[1:].count('#') - s[1:].count('b')) % 12
def note(s):
    if isinstance(s, (int, np.integer)): return int(s)
    m = re.fullmatch(r'([A-G][#b]*)(-?\d)', s); return 12 * (int(m[2]) + 1) + NOTE[m[1][0]] + m[1].count('#') - m[1].count('b')


class Chord:
    def __init__(s, name, at=0, dur=4):
        m = re.fullmatch(r'([A-G][#b]?)([^/]*)(?:/([A-G][#b]?))?', name)
        s.name, s.at, s.dur, s.root, s.iv = name, at, dur, pc(m[1]), QUAL[m[2]]
        s.low = pc(m[3]) if m[3] else s.root
    @property
    def pcs(s): return [(s.root + i) % 12 for i in s.iv]
    def bass(s, lo=33, i=0):
        """The bass note at or above `lo`, moved `i` semitones."""
        r = s.low if i == 0 else s.root
        return lo + (r - lo) % 12 + i
    def tone(s, k, lo=48):
        """The k-th chord tone counted up from the root at or above `lo`."""
        n = len(s.iv); return lo + (s.root - lo) % 12 + s.iv[k % n] + 12 * (k // n)
    def near(s, p):
        return min((q for q in range(p - 6, p + 7) if q % 12 in s.pcs), key=lambda q: abs(q - p))


def chords(text, meter=4, at=0):
    """'Am7 | F G7 | C' gives one bar per cell; chords sharing a bar split it evenly."""
    out = []
    for cell in [c for c in text.split('|') if c.strip()]:
        names = cell.split(); d = meter / len(names)
        for n in names:
            if n == '%': out.append(Chord(out[-1].name, at, d))
            else: out.append(Chord(n, at, d))
            at += d
    return out


def voicing(ch, prev=None, lo=52, hi=76, n=4, rootless=False):
    """A close voicing that moves as little as it can from the one before."""
    iv = list(ch.iv)
    if rootless and len(iv) > 3: iv = iv[1:]
    if len(iv) > n: iv = [i for i in iv if i != 7][:n]
    pcs = [(ch.root + i) % 12 for i in iv]
    while len(pcs) < n: pcs.append(pcs[len(pcs) % len(iv)] if len(iv) > 2 else (ch.root + (0 if len(pcs) % 2 == 0 else 7)) % 12)
    mid = np.mean(prev) if prev else (lo + hi) / 2; best = None
    for base in range(lo, hi - 5):
        if base % 12 not in pcs: continue
        v = [base]; rest = list(pcs); rest.remove(base % 12)
        while rest:
            q = min(rest, key=lambda q: (q - v[-1]) % 12 or 12); v.append(v[-1] + ((q - v[-1]) % 12 or 12)); rest.remove(q)
        if v[-1] > hi + 2: continue
        cost = abs(np.mean(v) - mid) + 0.3 * abs(np.mean(v) - (lo + hi) / 2) + (2 if v[1] - v[0] < 3 and v[0] < 55 else 0)
        if best is None or cost < best[0]: best = (cost, v)
    return best[1] if best else [ch.tone(i, lo) for i in range(n)]


# ------------------------------------------------------------------ signal processing
def _f(kind, f, x, o=2): return sosfilt(butter(o, f, kind, fs=SR, output='sos'), x, axis=0).astype(np.float32)
def lp(x, f, o=2): return _f('low', f, x, o)
def hp(x, f, o=2): return _f('high', f, x, o)
def bp(x, a, b, o=2): return _f('band', [a, b], x, o)
def db(v): return 10 ** (v / 20)


def eq(x, f, g, q=1.0):
    A = 10 ** (g / 40); w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q); c = np.cos(w)
    b = np.array([1 + al * A, -2 * c, 1 - al * A]); a = np.array([1 + al / A, -2 * c, 1 - al / A])
    return lfilter(b / a[0], a / a[0], x, axis=0).astype(np.float32)


def level(x):
    """RMS of the sounding part of a signal."""
    m = x.mean(1) if x.ndim > 1 else x; n = 2048; k = len(m) // n
    if not k: return 1e-6
    e = np.sqrt((m[:k * n].reshape(k, n) ** 2).mean(1)); top = np.percentile(e, 98)
    return float(np.sqrt((e[e > top * 0.2] ** 2).mean())) if top > 0 else 1e-6


def shelf(x, f, g, high=True):
    A = 10 ** (g / 40); w = 2 * np.pi * f / SR; c, sn = np.cos(w), np.sin(w); al = sn / 2 * np.sqrt(2); r = 2 * np.sqrt(A) * al; k = 1 if high else -1
    b = [A * ((A + 1) + k * (A - 1) * c + r), -2 * k * A * ((A - 1) + k * (A + 1) * c), A * ((A + 1) + k * (A - 1) * c - r)]
    a = [(A + 1) - k * (A - 1) * c + r, 2 * k * ((A - 1) - k * (A + 1) * c), (A + 1) - k * (A - 1) * c - r]
    return lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=0).astype(np.float32)


def loud(x):
    """Level weighted roughly as the ear hears it, so that bass and treble parts sit together at the same gain."""
    m = x.mean(1) if x.ndim > 1 else x; raw = level(m)
    w = level(shelf(hp(m, 160, 1), 1500, 4)) * 1.1
    return float(np.clip(w, raw * db(-7), raw * db(4)))


# Long-term balance of a finished mix, in dB per octave band from 40 Hz.
BANDS = np.array([40, 80, 160, 320, 640, 1280, 2560, 5120, 10240, 20000.])
TONE = {'band': [-6, -5, -8, -11, -14, -16, -18, -23, -30], 'soft': [-11, -7, -7, -8, -11, -15, -20, -26, -35], 'orch': [-14, -9, -7, -7, -10, -14, -19, -26, -36]}


def balance(x, tone='band', amount=0.7, most=6):
    """Eases the mix toward that balance."""
    f, P = welch(x.mean(1), SR, nperseg=8192); tot = P[(f >= 40)].sum()
    have = np.array([10 * np.log10(P[(f >= lo) & (f < hi)].sum() / tot + 1e-12) for lo, hi in zip(BANDS, BANDS[1:])])
    want = np.array(TONE[tone], float); want -= 10 * np.log10((10 ** (want / 10)).sum())
    g = np.clip((want - have) * amount, -most, most); g[0] = min(g[0], 3); g[-1] = min(g[-1], 3); g[-2] = min(g[-2], 3)
    g = np.convolve(np.pad(g, 1, mode='edge'), [0.25, 0.5, 0.25], 'valid')
    mid = np.sqrt(BANDS[:-1] * BANDS[1:])
    h = firwin2(4097, np.concatenate([[0], mid, [SR / 2]]), db(np.concatenate([[g[0]], g, [g[-1]]])), fs=SR)
    return np.stack([fftconvolve(x[:, c], h, 'same') for c in range(2)], 1).astype(np.float32)


def comp(x, ratio=3, over=0, att=0.01, rel=0.15):
    """Compresses above `over` dB from the signal's own level."""
    m = np.abs(x).max(1) if x.ndim > 1 else np.abs(x); h = 64; k = len(m) // h
    e = m[:k * h].reshape(k, h).max(1); thr = level(x) * 2.5 * db(over)
    want = np.minimum(1, (thr / (e + 1e-9)) ** (1 - 1 / ratio)); g = np.empty(k); v = 1.0
    ca, cr = np.exp(-h / (att * SR)), np.exp(-h / (rel * SR))
    for i, w in enumerate(want.tolist()):
        c = ca if w < v else cr; v = c * v + (1 - c) * w; g[i] = v
    g = np.interp(np.arange(len(m)), np.arange(k) * h + h / 2, g).astype(np.float32)
    return x * (g[:, None] if x.ndim > 1 else g)


def sat(x, k=2.0):
    s = level(x) * 3; return (np.tanh(x / s * k) / k * s).astype(np.float32)


def amp(x, gain=8, tone=4500):
    """A guitar amplifier: pre-emphasis, two soft clipping stages run at twice the rate, and a speaker cabinet."""
    m = x.mean(1) if x.ndim > 1 else x; m = m / (level(m) * 4)
    m = hp(m, 90); m = eq(m, 700, 4, 0.7); m = lp(m, 6000, 1)
    u = resample_poly(m, 2, 1); g = 1 + gain * 0.8
    y = np.tanh(u * g + 0.15) - np.tanh(0.15)
    y = sosfilt(butter(1, 6500, 'low', fs=2 * SR, output='sos'), y); y = np.tanh(y * (1 + gain / 10))
    y = resample_poly(y, 1, 2)[:len(m)].astype(np.float32)
    y = hp(y, 80); y = eq(y, 130, 2.5, 1); y = eq(y, 450, -2.5, 1); y = eq(y, 1800, 1.5, 1.0); y = lp(y, tone, 4); y = lp(y, tone * 1.6, 2)
    return np.stack([y, y], 1).astype(np.float32)


def chorus(x, depth=0.003, rate=0.8, mix=0.5, base=0.012):
    n = len(x); t = np.arange(n); out = x.copy()
    for c in range(2):
        d = (base + depth * np.sin(2 * np.pi * rate * t / SR + c * 1.7)) * SR
        out[:, c] = x[:, c] * (1 - mix / 2) + mix * np.interp(t - d, t, x[:, c], left=0)
    return out.astype(np.float32)


def trem(x, rate=5, depth=0.4, pan=False):
    l = np.sin(2 * np.pi * rate * np.arange(len(x)) / SR).astype(np.float32)
    g = np.stack([1 - depth * (0.5 + 0.5 * l), 1 - depth * (0.5 + (-0.5 if pan else 0.5) * l)], 1); return x * g


def phaser(x, rate=0.3, depth=0.002, mix=0.6):
    n = len(x); t = np.arange(n); out = np.empty_like(x)
    for c in range(2):
        d = (0.0005 + depth * (0.5 + 0.5 * np.sin(2 * np.pi * rate * t / SR + c))) * SR
        out[:, c] = x[:, c] + mix * np.interp(t - d, t, x[:, c], left=0)
    return out


def wah(x, rate=2.0, lo=400, hi=1800, q=0.5):
    """A swept band-pass, mixed from a bank of fixed bands."""
    bands = np.geomspace(lo, hi, 7); pos = (0.5 + 0.5 * np.sin(2 * np.pi * rate * np.arange(len(x)) / SR - np.pi / 2)) * 6
    out = np.zeros_like(x)
    for i, f in enumerate(bands):
        w = np.maximum(0, 1 - np.abs(pos - i)).astype(np.float32)[:, None]; out += bp(x, f * 0.75, f * 1.33) * w
    return out * 2 + x * (1 - q) * 0.5


def echo(x, sec, fb=0.35, mix=0.3, tone=3000, n=5):
    out = x.copy(); y = x; d = int(sec * SR)
    for i in range(1, n + 1):
        y = lp(y, tone, 1) * (fb if i > 1 else mix)
        if d * i >= len(x): break
        out[d * i:] += y[:len(x) - d * i][:, ::-1] if i % 2 else y[:len(x) - d * i]
    return out


def room(sec, tone=6000, pre=0.015, seed=1):
    r = np.random.default_rng(seed); n = int(SR * sec); t = np.arange(n) / SR; ir = np.zeros((n + int(pre * SR), 2), np.float32)
    for c in range(2):
        z = r.standard_normal(n); lo = lp(z, 1200); hi = z - lo
        y = lo * np.exp(-6.9 * t / sec) + hi * np.exp(-6.9 * t / (sec * 0.55)) * 0.6
        y *= np.minimum(1, t / 0.02); y = hp(lp(y, tone), 180)
        for k in range(6): y[int(r.uniform(0.003, 0.05) * SR)] += r.uniform(2, 6) * r.choice([-1, 1])
        ir[int(pre * SR):, c] = y / np.sqrt((y ** 2).sum())
    m, d = ir.mean(1), (ir[:, 0] - ir[:, 1]) / 2 * 0.6  # keep the two sides partly alike
    return (np.stack([m + d, m - d], 1) * 1.2).astype(np.float32)


def verb(x, ir): return np.stack([fftconvolve(x[:, c], ir[:, c])[:len(x)] for c in range(2)], 1).astype(np.float32)


# ------------------------------------------------------------------ synthesised voices
def hz(p): return 440 * 2 ** ((p - 69) / 12)
def tt(sec): return np.arange(int(sec * SR)) / SR
_rng = np.random.default_rng(7)
def noise(n): return _rng.standard_normal(n).astype(np.float32)


def osc(f, n, kind='saw', ph=0.0):
    f = np.broadcast_to(np.asarray(f, float), (n,)); dt = f / SR; p = (ph + np.cumsum(dt)) % 1
    if kind == 'sin': return np.sin(2 * np.pi * p)
    if kind == 'tri': return 2 * np.abs(2 * p - 1) - 1
    def blep(p):
        y = np.zeros(n); a = p < dt; u = p[a] / dt[a]; y[a] = u + u - u * u - 1
        b = p > 1 - dt; u = (p[b] - 1) / dt[b]; y[b] = u * u + u + u + 1; return y
    if kind == 'saw': return 2 * p - 1 - blep(p)
    w = 0.5 if kind == 'sq' else 0.3
    return np.where(p < w, 1.0, -1.0) + blep(p) - blep((p - w) % 1)


def adsr(n, hold, a=0.005, d=0.2, s=0.7, r=0.1):
    t = np.arange(n) / SR; e = np.where(t < a, t / a, s + (1 - s) * np.exp(-(t - a) / max(d, 1e-3) * 3))
    i = min(n - 1, int(hold * SR)); e[i:] = e[i] * np.exp(-(t[i:] - t[i]) / max(r, 1e-3) * 4); return e


def sweep(x, f0, f1, dec):
    """A low-pass closing from f0 to f1, in short blocks."""
    out = np.empty_like(x); zi = np.zeros((1, 2)); B = 256
    for i in range(0, len(x), B):
        f = min(18000, f1 + (f0 - f1) * np.exp(-i / SR / dec))
        out[i:i + B], zi = sosfilt(butter(2, f, 'low', fs=SR, output='sos'), x[i:i + B], zi=zi)
    return out


def synth(kind='saw', cut=2000, env=3000, dec=0.2, a=0.005, d=0.3, s=0.7, r=0.1, det=0.0, sub=0.0, vib=0.0, glide=0.0):
    def voice(p, dur, vel, prev=None):
        n = int((dur + r * 1.5) * SR); t = np.arange(n) / SR; f = np.full(n, hz(p))
        if glide and prev is not None: f = f * 2 ** ((prev - p) / 12 * np.exp(-t / glide))
        if vib: f = f * 2 ** (vib / 12 * np.sin(2 * np.pi * 5.5 * t) * np.minimum(1, t / 0.4))
        y = osc(f, n, kind)
        if det: y = 0.6 * (y + osc(f * 2 ** (det / 1200), n, kind, 0.3) + osc(f * 2 ** (-det / 1200), n, kind, 0.6))
        if sub: y = y + sub * osc(f / 2, n, 'sq')
        y = sweep(y, cut + env * vel, cut, dec)
        return (y * adsr(n, dur, a, d, s, r) * vel).astype(np.float32)
    return voice


def slide(p, dur, vel, prev=None, bend=2.0, cut=2600):
    """A steel guitar: glides up into the note and swells in."""
    n = int((dur + 0.4) * SR); t = np.arange(n) / SR
    frm = (prev - p) if prev is not None and abs(prev - p) <= 5 else -bend
    f = hz(p) * 2 ** ((frm * np.exp(-t / 0.07) + 0.12 * np.sin(2 * np.pi * 5 * t) * np.minimum(1, t / 0.6)) / 12)
    y = sum(g * osc(f * k, n, 'sin') for k, g in ((1, 1), (2, 0.55), (3, 0.3), (4, 0.18), (5, 0.1), (6, 0.06)))
    y = y * (1 + 0.3 * np.exp(-t * 8))
    return (lp(y, cut) * adsr(n, dur, 0.07, 1.5, 0.6, 0.25) * vel).astype(np.float32)


def pluck(p, dur, vel, prev=None, bright=0.5, dec=1.5):
    """Karplus-Strong string."""
    n = int((dur + 0.3) * SR); N = int(SR / hz(p))
    buf = lp(noise(N * 2), 800 + 6000 * bright)[N:]; y = np.zeros(n + N + 1); y[:N] = buf
    g = 0.001 ** (1 / (dec * hz(p)))
    # y[i] = g * ((1-c) y[i-N] + c y[i-N-1]) in blocks of N
    c = 0.5 * (1 - bright * 0.6); y = np.concatenate([[0], y])
    for i in range(N + 1, len(y), N):
        j = min(len(y), i + N); y[i:j] = g * ((1 - c) * y[i - N:j - N] + c * y[i - N - 1:j - N - 1])
    y = y[1:n + 1]
    return (y * adsr(n, dur, 0.001, 1, 1, 0.15) * vel).astype(np.float32)


def bell(p, dur, vel, prev=None, ratio=3.5, idx=2.0, dec=2.0):
    t = tt(max(dur, dec * 1.5)); f = hz(p)
    y = np.sin(2 * np.pi * f * t + idx * np.exp(-t * 3 / dec) * np.sin(2 * np.pi * f * ratio * t)) * np.exp(-t * 4 / dec)
    return (y * np.minimum(1, t / 0.002) * np.minimum(1, (t[-1] - t) / 0.05) * vel).astype(np.float32)


def bowl(p, dur, vel, prev=None):
    t = tt(dur + 2); f = hz(p)
    y = sum(g * np.sin(2 * np.pi * f * k * t) * (1 + 0.3 * np.sin(2 * np.pi * (1.3 + k) * t)) for k, g in ((1, 1), (2.71, 0.4), (5.1, 0.15)))
    return (y * adsr(len(t), dur, dur * 0.5, 1, 1, 1.2) * vel).astype(np.float32)


def _kick(f0=52, dec=0.35, click=0.3):
    t = tt(dec * 2); y = np.sin(2 * np.pi * np.cumsum(f0 + 110 * np.exp(-t * 35)) / SR) * np.exp(-t * 4 / dec)
    return np.tanh(1.6 * y) + click * hp(noise(len(t)), 2000) * np.exp(-t * 300)
def _snare(dec=0.18):
    t = tt(dec * 2.5); return 0.5 * np.sin(2 * np.pi * 190 * t) * np.exp(-t * 30) + 0.7 * bp(noise(len(t)), 1200, 9000) * np.exp(-t * 4 / dec)
def _hat(dec=0.05):
    t = tt(dec * 3); m = sum(osc(f, len(t), 'sq') for f in (3140, 4210, 5370, 6830, 8110)); return hp(0.5 * m / 3 + noise(len(t)), 7000) * np.exp(-t * 4 / dec)
def _clap():
    t = tt(0.4); e = sum(np.where(t >= o, np.exp(-(t - o) * 120), 0) for o in (0, 0.011, 0.022)) + np.where(t > 0.03, np.exp(-(t - 0.03) * 22), 0)
    return bp(noise(len(t)), 900, 3500) * e
def _tick(f=2500):
    t = tt(0.06); return (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 1.52 * t)) * np.exp(-t * 120)
def _metal(f=420, dec=1.5):
    t = tt(dec * 1.5); return sum(g * np.sin(2 * np.pi * f * k * t) * np.exp(-t * 4 / dec * (1 + k / 4)) for k, g in ((1, 1), (1.47, .7), (2.09, .6), (2.56, .5), (3.9, .3), (5.4, .2)))
def _boom(f0=45, dec=1.4):
    t = tt(dec * 1.5); return np.tanh(1.5 * np.sin(2 * np.pi * np.cumsum(f0 + 60 * np.exp(-t * 20)) / SR) * np.exp(-t * 4 / dec) + 0.6 * lp(noise(len(t)), 500) * np.exp(-t * 12))
def _swell(sec=2.0):
    t = tt(sec); return hp(noise(len(t)), 3000) * (t / sec) ** 3
def _brush(dec=0.25):
    t = tt(dec * 2); return bp(noise(len(t)), 2000, 8000) * np.minimum(1, t / 0.03) * np.exp(-t * 4 / dec)

SYN = dict(kick=_kick, snare=_snare, hat=_hat, ohat=lambda: _hat(0.3), clap=_clap, tick=_tick, tock=lambda: _tick(1700), metal=_metal,
           metal2=lambda: _metal(1130, 0.8), boom=_boom, swell=_swell, brush=_brush, gong=lambda: _metal(110, 5))
_cache = {}
def sample(k):
    if k not in _cache: y = np.asarray(SYN[k](), np.float32); _cache[k] = y / (np.abs(y).max() + 1e-9)
    return _cache[k]


# ------------------------------------------------------------------ sequencing
def vlq(n):
    o = [n & 127]; n >>= 7
    while n: o.append((n & 127) | 128); n >>= 7
    return bytes(reversed(o))


class Part:
    def __init__(s, song, name, inst, gain=0, pan=0, rev=0.15, fx=(), hum=0.008, vj=6, lag=0.0, kit=0, bank=0, width=1.0, dly=0):
        s.song, s.name, s.inst, s.gain, s.pan, s.rev, s.fx, s.hum, s.vj, s.lag, s.kit, s.bank, s.width, s.dly = song, name, inst, gain, pan, rev, list(fx), hum, vj, lag, kit, bank, width, dly
        if isinstance(inst, str) and inst in VAR: s.bank, s.inst = VAR[inst]
        s.ev, s.cc, s.bend = [], [], []

    def n(s, at, dur, p, vel=90):
        if isinstance(p, (list, tuple)):
            for q in p: s.n(at, dur, q, vel)
            return s
        R = s.song.R; p = KIT[p] if s.inst == 'kit' and isinstance(p, str) else p if s.inst == 'syn' else note(p)
        at = s.song.swing(at) + s.lag + R.normal(0, s.hum) * s.song.bpm / 60
        s.ev.append((at, max(0.03, dur), p, int(np.clip(vel + R.normal(0, s.vj), 1, 127)))); return s

    def strum(s, at, dur, ps, vel=80, gap=0.012, up=False):
        ps = sorted(ps, reverse=up)
        for i, p in enumerate(ps): s.n(at + i * gap * s.song.bpm / 60, dur, p, vel - i * 1.5)
        return s

    def mel(s, at, text, vel=90, tr=0, leg=0.95, k=1.0, acc=8):
        """'E5:1 G5:.5 r:.5 C5+E5:2!'  Durations carry over; '!' accents, '?' softens, '.' shortens."""
        d = 1.0; t0 = at
        for tok in text.replace('|', ' ').split():
            fl = tok[-1] if tok[-1] in '!.?' else ''; tok = tok.rstrip('!.?')
            nm, _, du = tok.partition(':')
            if du: d = eval(du) if '/' in du else float(du)
            if nm != 'r':
                v = vel + (14 if fl == '!' else -16 if fl == '?' else 0) + (acc if abs(at - round(at)) < 1e-6 and round(at) % s.song.meter == 0 else 0)
                for q in nm.split('+'): s.n(at, d * k * (0.45 if fl == '.' else leg), note(q) + tr, v)
            at += d * k
        return at - t0

    def pat(s, at, key, steps, vel=90, step=0.25, dur=None):
        """Drum or one-note pattern: x hit, X accent, o ghost, . rest."""
        for i, ch in enumerate(steps.replace(' ', '')):
            v = {'x': 0, 'X': 18, 'o': -35, 'g': -50}.get(ch)
            if v is not None: s.n(at + i * step, dur or step, key, vel + v)
        return s

    def expr(s, at, dur, a, b, cc=11):
        k = max(2, int(dur * 8))
        for i in range(k + 1): s.cc.append((at + dur * i / k, cc, int(a + (b - a) * i / k)))
        return s

    def pb(s, at, dur, a, b):
        """Pitch bend in semitones (range 2)."""
        k = max(2, int(dur * 24))
        for i in range(k + 1): s.bend.append((at + dur * i / k, a + (b - a) * i / k))
        return s

    def feel(s, scoop=0.5, vib=0.18, rate=5.5, glide=False, into=0.07, every=0.5):
        """Plays a single line like a hand does: slides or bends up into notes and adds vibrato on held ones.
        With `glide` each note arrives from the one before, as on a steel guitar."""
        spb = s.song.spb; prev = None; R = s.song.R
        for b, d, p, v in sorted(s.ev):
            sec = d * spb; frm = 0.0
            if glide and prev and b - prev[0] < 0.5 and 0 < abs(prev[1] - p) <= 2: frm = prev[1] - p
            elif sec > 0.25 and R.random() < every: frm = -scoop
            prev = (b + d, p)
            k = max(2, int(sec * 60)); t = np.arange(k + 1) / 60
            c = frm * np.exp(-t / into * 2.5) if not glide else frm * np.maximum(0, 1 - t / into) ** 2
            c = c + vib * np.sin(2 * np.pi * rate * t) * np.clip((t - 0.25) / 0.35, 0, 1)
            s.bend += [(b - 0.002 + ti / spb, float(ci)) for ti, ci in zip(t, c)]
        return s


class Song:
    def __init__(s, name, bpm, bars, meter=4, swing=0.0, sw16=False, hall=1.8, wet=1.0, tail=5.0, key='C', tone='band'):
        s.name, s.bpm, s.bars, s.meter, s.sw, s.sw16, s.hall, s.wet, s.tail, s.key = name, bpm, bars, meter, swing, sw16, hall, wet, tail, key
        s.R = np.random.default_rng(zlib.crc32(name.encode())); s.parts = {}; s.delay = 0.75; s.bus = []; s.shape = []; s.tone = tone

    @property
    def beats(s): return s.bars * s.meter
    @property
    def spb(s): return 60 / s.bpm

    def swing(s, b):
        if not s.sw: return b
        u = 0.5 if s.sw16 else 1.0; i = np.floor(b / u + 1e-9); f = b / u - i; m = 0.5 + s.sw / 2
        return (i + (f / 0.5 * m if f < 0.5 else m + (f - 0.5) / 0.5 * (1 - m))) * u

    def part(s, name, inst, **kw):
        s.parts[name] = Part(s, name, inst, **kw); return s.parts[name]

    def midi(s, P, path):
        c = 9 if P.inst == 'kit' else 0
        prog = P.kit if P.inst == 'kit' else GM[P.inst] if isinstance(P.inst, str) else P.inst
        out = bytearray(b'\x00\xff\x51\x03' + int(round(60e6 / s.bpm)).to_bytes(3, 'big'))
        for m in ((0xB0 | c, 0, P.bank), (0xC0 | c, prog), (0xB0 | c, 7, 110), (0xB0 | c, 91, 0), (0xB0 | c, 93, 0), (0xB0 | c, 11, 127)): out += b'\x00' + bytes(m)
        msgs = []
        # one pass, shifted a beat late so early notes survive
        T = lambda b: max(0, int(round((b + 1) * TPB)))
        evs = sorted(P.ev, key=lambda e: e[0]); nxt = {}
        ends = [0] * len(evs)
        for i in range(len(evs) - 1, -1, -1):
            b, d, p, v = evs[i]; e = b + d
            if p in nxt and nxt[p] < e: e = max(b + 0.02, nxt[p] - 0.005)
            ends[i] = e; nxt[p] = b
        for (b, d, p, v), e in zip(evs, ends):
            t0 = T(b); msgs += [(t0, 2, bytes([0x90 | c, p, v])), (max(t0 + 1, T(e)), 0, bytes([0x80 | c, p, 0]))]
        for b, cc, v in P.cc: msgs.append((T(b), 1, bytes([0xB0 | c, cc, max(0, min(127, v))])))
        for b, v in P.bend:
            q = int(np.clip(8192 + v / 2 * 8191, 0, 16383)); msgs.append((T(b), 1, bytes([0xE0 | c, q & 127, q >> 7])))
        msgs.sort(key=lambda m: (m[0], m[1])); now = 0
        for t, _, m in msgs: out += vlq(t - now) + m; now = t
        out += vlq(int(s.tail / s.spb * TPB)) + b'\xff\x2f\x00'
        open(path, 'wb').write(b'MThd' + struct.pack('>IHHH', 6, 0, 1, TPB) + b'MTrk' + struct.pack('>I', len(out)) + out)

    def stem(s, P):
        N = int(round(s.beats * s.spb * SR)); n = N + int(s.tail * SR); off = int(round(s.spb * SR))
        if isinstance(P.inst, str) and P.inst != 'syn' or isinstance(P.inst, int):
            mp, wp = f'{WORK}/{s.name}_{P.name}.mid', f'{WORK}/{s.name}_{P.name}.wav'; s.midi(P, mp)
            subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '0.6', '-r', str(SR), '-O', 'float', '-T', 'wav', '-o', 'synth.polyphony=256',
                            '-o', 'synth.cpu-cores=1', '-F', wp, SF2, mp], check=True, capture_output=True)
            x = sf.read(wp, dtype='float32')[0][off:]; os.remove(wp)
        else:
            x = np.zeros((n, 2), np.float32); prev = None; last = -9
            for b, d, p, v in sorted(P.ev, key=lambda e: e[0]):
                i = int(round((b % s.beats) * s.spb * SR))
                y = sample(p) * (v / 127) ** 1.5 if P.inst == 'syn' else P.inst(p, d * s.spb, v / 127, prev if b - last < 0.3 else None)
                prev, last = p, b + d; m = min(len(y), n - i); x[i:i + m] += y[:m, None]
        y = np.zeros((n, 2), np.float32); m = min(n, len(x)); y[:m] = x[:m]
        return y

    def render(s):
        os.makedirs(WORK, exist_ok=True)
        N = int(round(s.beats * s.spb * SR)); n = N + int(s.tail * SR)
        parts = [P for P in s.parts.values() if P.ev]
        for P in parts: P.ev = [((b + 0.5) % s.beats - 0.5 if b < 0 or b >= s.beats else b, d, p, v) for b, d, p, v in P.ev]
        for P in parts: P.ev = [(b + s.beats if b < 0 else b, d, p, v) for b, d, p, v in P.ev]
        def one(P):
            x = s.stem(P); x = x / level(x) * 0.1
            for f in P.fx: x = f(x)
            x = x / loud(x) * 0.1 * db(P.gain)
            mid, side = x.mean(1), (x[:, 0] - x[:, 1]) / 2 * P.width
            a = (P.pan + 1) * np.pi / 4
            return np.stack([(mid + side) * np.cos(a), (mid - side) * np.sin(a)], 1).astype(np.float32) * 1.414
        with ThreadPoolExecutor(2) as ex: stems = list(ex.map(one, parts))
        mix = sum(stems); send = sum(x * P.rev for x, P in zip(stems, parts))
        mix = mix + verb(send, room(s.hall)) * s.wet
        dl = [x * P.dly for x, P in zip(stems, parts) if P.dly]
        if dl: d = sum(dl); mix = mix + echo(d, s.delay * s.spb, 0.4, 0.5) - d
        if s.shape:  # (bar, dB) points shaping the level of whole sections
            b, g = zip(*s.shape); t = np.arange(n) / SR / s.spb / s.meter % s.bars
            mix = mix * db(np.interp(t, b, g)).astype(np.float32)[:, None]
        # fold everything past the end back over the start
        y = mix[:N].copy(); k = N
        while k < n: m = min(N, n - k); y[:m] += mix[k:k + m]; k += m
        z = np.concatenate([y, y, y]) if N < SR * 20 else np.concatenate([y[-SR * 2:], y, y[:SR]])
        o = N if N < SR * 20 else SR * 2
        z = hp(z, 32); z = eq(z, 2400, -1.5, 0.8)
        if s.tone: z = balance(z, s.tone)
        for f in s.bus: z = f(z)
        z = comp(z, 2.0, 0, 0.02, 0.25)
        y = z[o:o + N]; return (y / (np.abs(y).max() + 1e-9) * 0.8).astype(np.float32)
