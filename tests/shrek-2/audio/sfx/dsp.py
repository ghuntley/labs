"""Small signal tools shared by the sound effect and ambience builders. Everything is mono float32 at 24 kHz
unless noted."""
import functools, subprocess
import numpy as np
from scipy import signal
from scipy.ndimage import uniform_filter1d, maximum_filter1d, minimum_filter1d

SR = 24000
rng = np.random.default_rng(2027)


def seed(n):
    global rng
    rng = np.random.default_rng(n)


def load(path, sr=SR, ch=1, most=None, start=0):
    cmd = ['ffmpeg', '-v', 'error'] + (['-ss', str(start)] if start else []) + ['-i', path] + (['-t', str(most)] if most else []) + ['-f', 'f32le', '-ar', str(sr), '-ac', str(ch), '-']
    x = np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, '<f4').copy()
    return x if ch == 1 else x.reshape(-1, ch)


def N(sec): return int(round(sec * SR))
def T(sec): return np.arange(N(sec)) / SR
def db(v): return 10 ** (v / 20)
def mono(x): return x.mean(1) if x.ndim > 1 else x


def env(x, hop=0.005):
    """Level in dB per hop."""
    x = mono(x); h = max(1, N(hop)); n = len(x) // h
    if not n: return np.array([-120.0])
    return 10 * np.log10((x[:n * h].reshape(n, h).astype(np.float64) ** 2).mean(1) + 1e-12)


def filt(x, kind, f, o=2):
    f = np.clip(f, 15, SR * 0.47)
    return signal.sosfilt(signal.butter(o, f, kind, fs=SR, output='sos'), x, axis=0).astype(np.float32)


hp = lambda x, f, o=2: filt(x, 'high', f, o)
lp = lambda x, f, o=2: filt(x, 'low', f, o)
bp = lambda x, f0, f1, o=2: filt(x, 'band', [f0, f1], o)


def shelf(x, f, g, kind='low'): return (x + (db(g) - 1) * filt(x, kind, f)).astype(np.float32)
def bell(x, f, g, q=1.0): return (x + (db(g) - 1) * bp(x, f / (1 + 0.5 / q), f * (1 + 0.5 / q), 1)).astype(np.float32)


def fade(x, a=0.003, b=0.05):
    x = np.array(x, np.float32); na, nb = min(len(x), N(a)), min(len(x), N(b))
    sh = (-1,) + (1,) * (x.ndim - 1)
    if na: x[:na] *= np.linspace(0, 1, na, dtype=np.float32).reshape(sh)
    if nb: x[-nb:] *= (np.linspace(1, 0, nb, dtype=np.float32) ** 1.5).reshape(sh)
    return x


def rate(x, r):
    """Plays faster or slower, pitch and all."""
    if abs(r - 1) < 1e-3: return x
    p = np.arange(0, len(x) - 1, r)
    if x.ndim == 1: return np.interp(p, np.arange(len(x)), x).astype(np.float32)
    return np.stack([np.interp(p, np.arange(len(x)), x[:, c]) for c in range(x.shape[1])], 1).astype(np.float32)


def semis(x, s): return rate(x, 2 ** (s / 12))


def sweep_rate(x, r0, r1, curve=1.0):
    """Playback rate gliding from r0 to r1."""
    n = int(len(x) / ((r0 + r1) / 2)); u = np.linspace(0, 1, n) ** curve
    p = np.cumsum(r0 + (r1 - r0) * u); p = p[p < len(x) - 1]
    return np.interp(p, np.arange(len(x)), x).astype(np.float32)


def peak(x): return float(np.abs(x).max()) if len(x) else 0.0
def norm(x, p=0.9): return (x * (p / (peak(x) + 1e-9))).astype(np.float32)


def loud(x):
    """Loudness of the busiest 300 ms, roughly K-weighted, in dB."""
    y = mono(x).astype(np.float64)
    y = signal.lfilter(*signal.butter(2, 100, 'high', fs=SR), y)
    y = y + 0.6 * signal.lfilter(*signal.butter(1, 1500, 'high', fs=SR), y)
    w = min(len(y), N(0.3))
    if w < 10: return -90.0
    e = uniform_filter1d(y ** 2, w)
    return float(10 * np.log10(e.max() + 1e-12))


def mean_loud(x):
    y = mono(x).astype(np.float64)
    y = signal.lfilter(*signal.butter(2, 100, 'high', fs=SR), y)
    y = y + 0.6 * signal.lfilter(*signal.butter(1, 1500, 'high', fs=SR), y)
    return float(10 * np.log10((y ** 2).mean() + 1e-12))


def limit(x, ceil=0.89):
    a = np.abs(x) if x.ndim == 1 else np.abs(x).max(1)
    if a.max() <= ceil: return x
    w = N(0.004)
    g = uniform_filter1d(minimum_filter1d(np.minimum(1, ceil / (a + 1e-9)), 2 * w + 1), w)
    g = np.minimum(g, ceil / (a + 1e-9)).astype(np.float32)
    return x * (g if x.ndim == 1 else g[:, None])


def level(x, target=-16.0, squash=4.0):
    """Brings a clip to a loudness, letting the limiter take at most `squash` dB off its peaks."""
    g = db(target - loud(x)); g = min(g, 0.89 * db(squash) / (peak(x) + 1e-9))
    return limit((x * g).astype(np.float32))


def mix(*parts, n=None):
    """mix((clip, at_seconds, gain_db), ...)"""
    P = [(p if isinstance(p, tuple) else (p,)) for p in parts]
    P = [(p[0], p[1] if len(p) > 1 else 0, p[2] if len(p) > 2 else 0) for p in P]
    L = n or max(N(a) + len(c) for c, a, _ in P)
    out = np.zeros((L,) + P[0][0].shape[1:], np.float32)
    for c, a, g in P:
        i = N(a); m = min(len(c), L - i)
        if m > 0: out[i:i + m] += c[:m] * db(g)
    return out


def loopmix(L, parts):
    """Places clips in a loop of L samples, wrapping tails round."""
    out = np.zeros((L,) + parts[0][0].shape[1:], np.float32)
    for c, a, g in parts:
        idx = (N(a) + np.arange(len(c))) % L; np.add.at(out, idx, c * db(g))
    return out


def loop(x, sec, xf=1.0):
    """A seamless loop of `sec` seconds from a longer clip."""
    n, f = N(sec), N(xf); assert len(x) >= n + f, (len(x) / SR, sec)
    y = x[:n].copy(); u = np.linspace(0, 1, f, dtype=np.float32)
    sh = (-1,) + (1,) * (x.ndim - 1)
    y[:f] = y[:f] * np.sqrt(u).reshape(sh) + x[n:n + f] * np.sqrt(1 - u).reshape(sh)
    return y


@functools.lru_cache(maxsize=32)
def _ir(sec, damp, ch):
    r = np.random.default_rng(5); n = N(sec); t = np.arange(n) / SR; out = []
    for _ in range(ch):
        z = r.standard_normal(n)
        ir = lp(z, damp) * np.exp(-6.9 * t / sec) * np.minimum(1, t / 0.01)
        ir = hp(ir, 150); out.append(ir / np.sqrt((ir ** 2).sum()))
    return out


def verb(x, sec=1.2, wet=0.25, damp=4000, tail=True):
    ir = _ir(sec, damp, 1 if x.ndim == 1 else x.shape[1])
    y = np.pad(x, ((0, N(sec) if tail else 0),) + ((0, 0),) * (x.ndim - 1))
    w = signal.oaconvolve(y, ir[0])[:len(y)] if x.ndim == 1 else np.stack([signal.oaconvolve(y[:, c], ir[c])[:len(y)] for c in range(y.shape[1])], 1)
    return (y + wet * w).astype(np.float32)


def verb_loop(x, sec=1.5, wet=0.3, damp=4000):
    n = len(x); y = verb(np.concatenate([x, x]), sec, wet, damp, False)
    return y[n:]


def echo(x, sec, fb=0.4, n=4, damp=3000):
    out = np.pad(x, (0, N(sec * n))); c = x
    for i in range(1, n + 1):
        c = lp(c, damp, 1) * fb; out[N(sec * i):N(sec * i) + len(c)] += c
    return out


def drive(x, k=2.0): return (np.tanh(x * k) / np.tanh(k)).astype(np.float32)


def trim(x, floor=-45, pre=0.004, post=0.03):
    e = env(x); on = np.where(e > e.max() + floor)[0]
    if not len(on): return x
    return x[max(0, N(on[0] * 0.005 - pre)):min(len(x), N((on[-1] + 1) * 0.005 + post))]


# ------------------------------------------------------------------ synthesis
def noise(sec): return rng.standard_normal(N(sec)).astype(np.float32)


def pink(sec):
    w = rng.standard_normal(N(sec)); f = np.fft.rfft(w); k = np.arange(len(f)); f[1:] /= np.sqrt(k[1:]); f[0] = 0
    y = np.fft.irfft(f, len(w)); return (y / (y.std() + 1e-9)).astype(np.float32)


def brown(sec):
    w = rng.standard_normal(N(sec)); f = np.fft.rfft(w); k = np.arange(len(f)); f[1:] /= k[1:] ** 0.9; f[:max(1, int(25 * sec))] = 0
    y = np.fft.irfft(f, len(w)); return (y / (y.std() + 1e-9)).astype(np.float32)


def glide(f0, f1, sec, curve='exp'):
    u = np.linspace(0, 1, N(sec))
    return f0 * (f1 / f0) ** u if curve == 'exp' else f0 + (f1 - f0) * u


def osc(f, sec=None, kind='sine', ph=0.0):
    f = np.full(N(sec), float(f)) if np.isscalar(f) else np.asarray(f)
    p = ph + np.cumsum(f) / SR
    if kind == 'sine': return np.sin(2 * np.pi * p).astype(np.float32)
    q = p % 1
    if kind == 'tri': return (4 * np.abs(q - 0.5) - 1).astype(np.float32)
    if kind == 'saw':
        y = np.zeros(len(f)); top = int(min(24, SR / 2.2 / max(20, f.max())))
        for h in range(1, max(2, top)): y += np.sin(2 * np.pi * h * p) / h
        return (y * 0.6).astype(np.float32)
    if kind == 'sq':
        y = np.zeros(len(f)); top = int(min(24, SR / 2.2 / max(20, f.max())))
        for h in range(1, max(2, top), 2): y += np.sin(2 * np.pi * h * p) / h
        return (y * 0.8).astype(np.float32)


def decay(sec, k=5.0, a=0.002):
    t = T(sec); return (np.exp(-k * t / sec) * np.minimum(1, t / max(a, 1e-4))).astype(np.float32)


def adsr(sec, a, r):
    n = N(sec); e = np.ones(n, np.float32); na, nr = min(n, N(a)), min(n, N(r))
    e[:na] = np.linspace(0, 1, na); e[n - nr:] *= np.linspace(1, 0, nr); return e


def swell(sec, at=0.5, k=2.0):
    u = np.linspace(0, 1, N(sec))
    return np.where(u < at, (u / at) ** k, ((1 - u) / (1 - at)) ** k).astype(np.float32)


def tone(f, sec, k=5.0, kind='sine', a=0.002): return osc(f, sec, kind) * decay(sec, k, a)


def chime(f, sec=1.0, bright=1.0):
    """A struck bell or glass."""
    out = np.zeros(N(sec), np.float32)
    for r, g, k in ((1, 1, 4), (2.0, .5, 6), (2.76, .35 * bright, 8), (4.07, .2 * bright, 10), (5.4, .12 * bright, 13)):
        if f * r < SR * 0.45: out += g * tone(f * r, sec, k)
    return out


def thump(f0=120, f1=45, sec=0.4, k=6): return osc(glide(f0, f1, sec)) * decay(sec, k, 0.003)


def band_sweep(x, f0, f1, q=1.5, steps=48):
    """Noise through a band-pass that travels from f0 to f1."""
    n = len(x); out = np.zeros(n, np.float32); seg = n // steps + 1; w = seg * 2
    win = np.hanning(w).astype(np.float32)
    for i in range(-1, steps + 1):
        u = min(1, max(0, (i + 0.5) / steps)); f = f0 * (f1 / f0) ** u if np.isscalar(f0) else f0(u)
        a = max(0, i * seg - seg // 2); b = min(n, a + w)
        if b - a < 32: continue
        y = bp(x[max(0, a - 400):b], f / (1 + 1 / q), f * (1 + 1 / q))[a - max(0, a - 400):]
        out[a:b] += y * win[:b - a]
    return out


def whoosh(sec=0.5, f0=300, f1=2000, at=0.5, q=1.5):
    return band_sweep(noise(sec), f0, f1, q) * swell(sec, at)


def hz(m): return 440 * 2 ** ((m - 69) / 12)


def lfo(sec, f, depth=1.0, ph=0.0): return (depth * np.sin(2 * np.pi * f * T(sec) + ph)).astype(np.float32)


def drift(sec, f=0.3):
    """Slow random wander in -1..1."""
    k = max(4, int(sec * f) + 3); pts = rng.uniform(-1, 1, k)
    return uniform_filter1d(np.interp(np.linspace(0, k - 1, N(sec)), np.arange(k), pts), max(1, N(0.2 / f))).astype(np.float32)
