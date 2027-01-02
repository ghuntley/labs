"""Signal tools for building the sound effects."""
import os, subprocess, json, urllib.request
import numpy as np
from scipy.signal import butter, sosfilt, lfilter, fftconvolve, resample_poly

SR = 32000
R = np.random.default_rng(1987)
def seed(n):
    global R; R = np.random.default_rng(n)
def rnd(a=0., b=1.): return R.uniform(a, b)
def N(d): return max(1, int(d * SR))
def T(d): return np.arange(N(d)) / SR
def noise(d): return R.standard_normal(N(d))
def _f(x, kind, f, o=2):
    f = np.clip(f, 20, SR * 0.47); return sosfilt(butter(o, f, kind, fs=SR, output='sos'), x)
def lp(x, f, o=2): return _f(x, 'low', f, o)
def hp(x, f, o=2): return _f(x, 'high', f, o)
def bp(x, a, b, o=2): return _f(x, 'band', [a, min(b, SR * 0.46)], o)
def peak(x, f, g=6, q=1.5):
    A = 10 ** (g / 40); w = 2 * np.pi * min(f, SR * .45) / SR; al = np.sin(w) / (2 * q); c = np.cos(w)
    return lfilter(np.array([1 + al * A, -2 * c, 1 - al * A]) / (1 + al / A), [1, -2 * c / (1 + al / A), (1 - al / A) / (1 + al / A)], x)

def sweepf(x, f0, f1, kind='lp', q=1.0, curve=None, block=128):
    """A filter whose cutoff glides (state variable)."""
    n = len(x); u = np.linspace(0, 1, n) if curve is None else curve
    fc = f0 * (f1 / f0) ** np.clip(u, 0, 1) if np.isscalar(f0) else f0
    out = np.zeros(n); lo = bd = 0.0; damp = 1 / q
    g = 2 * np.sin(np.pi * np.minimum(fc, SR / 6.5) / SR)
    xs = x.tolist(); gs = g.tolist(); o = [0.0] * n
    for i in range(n):
        lo += gs[i] * bd; hi = xs[i] - lo - damp * bd; bd += gs[i] * hi
        o[i] = lo if kind == 'lp' else bd if kind == 'bp' else hi
    return np.array(o)

def env(d, a=0.005, dec=None, hold=0, rel=None, shape=1.0):
    t = T(d); e = np.minimum(1, t / max(a, 1e-4))
    if dec is not None: e = e * np.exp(-np.maximum(0, t - a - hold) / dec)
    if rel: e = e * np.clip((d - t) / rel, 0, 1) ** shape
    return e
def adsr(d, pts):
    """pts: [(time 0..1, level)]"""
    t = np.linspace(0, 1, N(d)); return np.interp(t, [p[0] for p in pts], [p[1] for p in pts])
def glide(d, f0, f1, k=None):
    u = np.linspace(0, 1, N(d))
    if k: u = (1 - np.exp(-k * u)) / (1 - np.exp(-k))
    return f0 * (f1 / f0) ** u
def path(d, pts):
    t = np.linspace(0, 1, N(d)); return np.exp(np.interp(t, [p[0] for p in pts], [np.log(p[1]) for p in pts]))
def ph(f, d=None):
    f = np.full(N(d), float(f)) if np.isscalar(f) else f; return np.cumsum(f) / SR
def sine(f, d=None): return np.sin(2 * np.pi * ph(f, d))
def tri(f, d=None): p = ph(f, d) % 1; return 4 * np.abs(p - .5) - 1
def saw(f, d=None, n=24):
    f = np.full(N(d), float(f)) if np.isscalar(f) else np.asarray(f); p = 2 * np.pi * np.cumsum(f) / SR; o = np.zeros(len(f))
    for k in range(1, n + 1):
        if f.min() * k > SR * .45: break
        o += np.sin(k * p) / k * (f * k < SR * .45)
    return o * .6
def sq(f, d=None, n=15, duty=.5):
    f = np.full(N(d), float(f)) if np.isscalar(f) else np.asarray(f); p = 2 * np.pi * np.cumsum(f) / SR; o = np.zeros(len(f))
    for k in range(1, 2 * n):
        if f.min() * k > SR * .45: break
        o += np.sin(k * p + k * np.pi * duty) * np.sin(np.pi * k * duty) / k * (f * k < SR * .45)
    return o * .8
def fm(f, d, ratio=2., idx=2., idec=None):
    f = np.full(N(d), float(f)) if np.isscalar(f) else f; p = 2 * np.pi * np.cumsum(f) / SR
    i = idx * (np.exp(-T(d) / idec) if idec else 1); return np.sin(p + i * np.sin(p * ratio))
def lfo(d, hz, depth=1., phase=0.): return depth * np.sin(2 * np.pi * hz * T(d) + phase)
def drift(d, hz=3.):
    """Smooth random wander in -1..1."""
    k = max(4, int(d * hz) + 4); pts = R.uniform(-1, 1, k); x = np.linspace(0, k - 3, N(d)); i = x.astype(int); u = x - i; u = u * u * (3 - 2 * u)
    return pts[i] * (1 - u) + pts[i + 1] * u

def mix(*parts):
    """mix(a, (b, at, gain), ...)"""
    P = [(p, 0, 1) if isinstance(p, np.ndarray) else (tuple(p) + (0, 1)[len(p) - 1:]) for p in parts]
    n = max(int(a * SR) + len(x) for x, a, g in P); o = np.zeros(n)
    for x, a, g in P: i = int(a * SR); o[i:i + len(x)] += x * g
    return o
def cat(*xs): return np.concatenate(xs)
def sil(d): return np.zeros(N(d))
def norm(x, p=1.): return x / (np.abs(x).max() + 1e-9) * p
def drive(x, k=2.): return np.tanh(x * k) / np.tanh(k)
def fade(x, a=0.002, b=0.02):
    x = x.copy(); i, j = min(len(x), N(a)), min(len(x), N(b)); x[:i] *= np.linspace(0, 1, i); x[len(x) - j:] *= np.linspace(1, 0, j); return x
def speed(x, k):
    """Resample: k > 1 is faster and higher."""
    if abs(k - 1) < 1e-3: return x
    n = int(len(x) / k); return np.interp(np.arange(n) * k, np.arange(len(x)), x)
def varispeed(x, rate):
    pos = np.cumsum(rate); pos = pos[pos < len(x) - 1]; return np.interp(pos, np.arange(len(x)), x)

_ir = {}
def verb(x, sec=1.0, wet=.25, tone=5000, pre=.01):
    key = (sec, tone)
    if key not in _ir:
        r = np.random.default_rng(int(sec * 100)); t = T(sec); ir = lp(r.standard_normal(len(t)), tone) * np.exp(-t * 6.9 / sec); ir[:N(pre)] = 0; _ir[key] = ir / np.sqrt((ir ** 2).sum())
    y = fftconvolve(x, _ir[key]); o = np.zeros(len(y)); o[:len(x)] = x; return o + y * wet
def echo(x, dt=.12, fb=.4, n=4):
    return mix(x, *[(x, dt * (i + 1), fb ** (i + 1)) for i in range(n)])
def comb(x, f, fb=.9):
    d = max(1, int(SR / f)); a = np.zeros(d + 1); a[0] = 1; a[d] = -fb; return lfilter([1], a, x)

# ---- building blocks
def thump(f0=120, f1=45, d=.3, dec=.08): return sine(glide(d, f0, f1, 6)) * env(d, .002, dec)
def burst(d, a, b, dec=.05, att=.001): return bp(noise(d), a, b) * env(d, att, dec)
def click(f=3000, d=.02): return burst(d, f * .6, f * 1.6, d / 5)
def modes(fs, d, decs, gains=None):
    t = T(d); gains = gains or [1 / (i + 1) ** .7 for i in range(len(fs))]
    decs = decs if hasattr(decs, '__len__') else [decs / (1 + i * .4) for i in range(len(fs))]
    return sum(np.sin(2 * np.pi * f * t + i) * np.exp(-t / dc) * g for i, (f, dc, g) in enumerate(zip(fs, decs, gains)) if f < SR * .45)
def metal(f=500, d=1., dec=.3, bright=1.):
    r = [1, 2.32, 2.76, 4.07, 5.4, 6.8, 8.93]; return modes([f * q * rnd(.98, 1.02) for q in r], d, [dec / (1 + i * .5 / bright) for i in range(7)])
def bell(f, d=1.5, dec=.6): return modes([f, f * 2, f * 2.76, f * 5.4, f * 8.9], d, [dec, dec * .7, dec * .5, dec * .25, dec * .12], [1, .5, .4, .2, .1])
def pluck(f, d=.4, dec=.12): return (tri(f, d) * .7 + sine(f * 2, d) * .3) * env(d, .003, dec)
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def whoosh(d=.4, f0=300, f1=2000, f2=None, q=1.5, pk=.5):
    c = adsr(d, [(0, 0), (pk, 1), (1, 0 if f2 is None else .3)]); return sweepf(noise(d), f0, f1, 'bp', q, c) * adsr(d, [(0, 0), (pk, 1), (1, 0)]) ** 1.5
def crackle(d, rate=40, f=(1000, 6000), dec=.004):
    o = np.zeros(N(d))
    for _ in range(int(d * rate)):
        i = int(rnd(0, len(o) - 200)); g = burst(.02, f[0] * rnd(.7, 1.4), f[1], dec) * rnd(.2, 1); m = min(len(g), len(o) - i); o[i:i + m] += g[:m]
    return o
def grains(d, n, fn, spread=None):
    return mix(sil(d), *[(fn(i), (spread(i / max(1, n)) if spread else rnd(0, d)), rnd(.5, 1)) for i in range(n)])
def formant(src, fs, qs=(6, 8, 10), gs=(1, .6, .3)):
    return sum(bp(src, f * (1 - 1 / q), f * (1 + 1 / q)) * g for f, q, g in zip(fs, qs, gs))
def brass(f, d, bright=1., vib=0.):
    f = np.full(N(d), float(f)) if np.isscalar(f) else f
    if vib: f = f * (1 + vib * lfo(d, 5.5) * adsr(d, [(0, 0), (.3, 1), (1, 1)]))
    e = env(d, .04, rel=min(.15, d / 3)); x = saw(f) + saw(f * 1.004) * .6
    return sweepf(x, 300, 3500 * bright, 'lp', 1.2, e * adsr(d, [(0, .6), (.1, 1), (1, .6)])) * e

def loopify(x, xf=.3):
    """Crossfade the tail into the head."""
    k = N(xf); r = np.linspace(0, 1, k); y = x[:-k].copy(); y[:k] = x[:k] * np.sqrt(r) + x[-k:] * np.sqrt(1 - r); return y
def trim(x, thr=.004):
    a = np.abs(x); idx = np.where(a > a.max() * thr)[0]
    return x[max(0, idx[0] - 32):idx[-1] + 1] if len(idx) else x
def level(x):
    """Loudness of the loud part."""
    y = hp(x, 90); k = max(1, len(y) // 800); e = np.sqrt((y[:k * 800].reshape(k, -1) ** 2).mean(1)) if len(y) >= 800 else np.array([np.sqrt((y ** 2).mean())])
    return np.sqrt((np.sort(e)[-max(1, k // 3):] ** 2).mean()) + 1e-9
def master(x, db=-16, ceil=.95):
    x = hp(x, 30); x = x * (10 ** (db / 20) / level(x)); p = np.abs(x).max()
    if p > ceil: x = np.where(np.abs(x) > .6, np.sign(x) * (.6 + .35 * np.tanh((np.abs(x) - .6) / .35)), x)
    p = np.abs(x).max(); return x / p * ceil if p > ceil else x

def load(path, sr=SR):
    return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).astype(float)
def mp3(path, x, kbps=48, sr=SR):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', path], input=np.asarray(x, np.float32).tobytes(), check=True)
