"""Signal tools shared by the score and the effects. Audio is float32, shape (n,) or (n, 2)."""
import os, subprocess, functools, json, zlib
import numpy as np
from scipy import signal
from scipy.ndimage import maximum_filter1d, uniform_filter1d, minimum_filter1d

SR = 44100
HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.environ.get('DC_WORK', '/tmp/dc')
GAME = os.path.normpath(os.path.join(HERE, '../../../games/dark-city'))
OUT = os.path.join(GAME, 'assets/audio')


def rng(seed):
    return np.random.default_rng(zlib.crc32(seed.encode()) if isinstance(seed, str) else seed)


def N(sec): return max(1, int(round(sec * SR)))
def T(sec): return np.arange(N(sec)) / SR
def db(x): return 10 ** (x / 20)
def todb(x): return 20 * np.log10(np.maximum(x, 1e-9))
def hz(m): return 440.0 * 2 ** ((np.asarray(m, float) - 69) / 12)
def f32(x): return np.asarray(x, np.float32)


def load(path, ch=1, start=0, dur=0, sr=SR):
    cmd = ['ffmpeg', '-v', 'error'] + (['-ss', str(start)] if start else []) + (['-t', str(dur)] if dur else []) + ['-i', path, '-ac', str(ch), '-ar', str(sr), '-f', 'f32le', '-']
    x = np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, np.float32).copy()
    return x if ch == 1 else x.reshape(-1, ch)


def save(path, x, sr=SR):
    import soundfile as sf
    os.makedirs(os.path.dirname(path), exist_ok=True)
    sf.write(path, np.clip(x, -1, 1), sr, subtype='PCM_24')


def mp3(path, x, kbps=64, sr=SR, out_sr=None):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    ch = 1 if x.ndim == 1 else x.shape[1]
    cmd = ['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(sr), '-ac', str(ch), '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-compression_level', '0']
    if out_sr: cmd += ['-ar', str(out_sr)]
    cmd += ['-map_metadata', '-1', '-id3v2_version', '0', path]
    subprocess.run(cmd, input=f32(np.clip(x, -1, 1)).tobytes(), check=True)
    return os.path.getsize(path)


def mono(x): return x if x.ndim == 1 else x.mean(1)
def stereo(x): return x if x.ndim == 2 else np.stack([x, x], 1)


def pan(x, p=0.0):
    """Equal-power pan of mono, or balance of stereo. p in -1..1 (scalar or per sample)."""
    a = (np.clip(p, -1, 1) + 1) * np.pi / 4
    l, r = np.cos(a) * 1.4142, np.sin(a) * 1.4142
    if x.ndim == 1: return f32(np.stack([x * l, x * r], 1))
    return f32(np.stack([x[:, 0] * np.minimum(l, 1.2), x[:, 1] * np.minimum(r, 1.2)], 1))


def width(x, w):
    m, s = (x[:, 0] + x[:, 1]) / 2, (x[:, 0] - x[:, 1]) / 2 * w
    return f32(np.stack([m + s, m - s], 1))


# ------------------------------------------------------------------ filters
@functools.lru_cache(512)
def _sos(kind, f, o): return signal.butter(o, f, kind, fs=SR, output='sos')
def lp(x, f, o=2): return f32(signal.sosfilt(_sos('low', float(min(f, SR * .45)), o), x, axis=0))
def hp(x, f, o=2): return f32(signal.sosfilt(_sos('high', float(max(f, 10)), o), x, axis=0))
def bp(x, a, b, o=2): return f32(signal.sosfilt(_sos('band', (float(max(a, 10)), float(min(b, SR * .45))), o), x, axis=0))


def _biquad(x, b, a): return f32(signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=0))


def peak(x, f, g, q=1.0):
    A, w = 10 ** (g / 40), 2 * np.pi * f / SR; al = np.sin(w) / (2 * q); c = np.cos(w)
    return _biquad(x, [1 + al * A, -2 * c, 1 - al * A], [1 + al / A, -2 * c, 1 - al / A])


def shelf(x, f, g, high=True):
    A, w = 10 ** (g / 40), 2 * np.pi * f / SR; c = np.cos(w); al = np.sin(w) / 2 * np.sqrt(2); k = 2 * np.sqrt(A) * al
    s = -1 if high else 1
    b = [A * ((A + 1) - s * (A - 1) * c + k), s * 2 * A * ((A - 1) - s * (A + 1) * c), A * ((A + 1) - s * (A - 1) * c - k)]
    a = [(A + 1) + s * (A - 1) * c + k, -s * 2 * ((A - 1) + s * (A + 1) * c), (A + 1) + s * (A - 1) * c - k]
    return _biquad(x, b, a)


def reson(x, f, q=20):
    b, a = signal.iirpeak(min(f, SR * .45), q, fs=SR); return f32(signal.lfilter(b, a, x, axis=0))


def sweep(x, fc, kind='low', q=1.0, block=256):
    """Time-varying state-variable filter. fc is a per-sample or per-block cutoff curve."""
    from numba_filters import svf
    fc = np.broadcast_to(np.asarray(fc, np.float64), (len(x),)) if np.ndim(fc) == 0 or len(fc) == len(x) else np.interp(np.linspace(0, 1, len(x)), np.linspace(0, 1, len(fc)), fc)
    mode = {'low': 0, 'band': 1, 'high': 2}[kind]
    if x.ndim == 1: return f32(svf(x.astype(np.float64), np.ascontiguousarray(fc, np.float64), float(q), mode, float(SR)))
    return f32(np.stack([svf(x[:, c].astype(np.float64), np.ascontiguousarray(fc, np.float64), float(q), mode, float(SR)) for c in range(2)], 1))


# ------------------------------------------------------------------ envelopes and shaping
def curve(n, pts, log=False):
    """pts: [(position 0..1, value)] -> per-sample curve."""
    p, v = zip(*pts); u = np.linspace(0, 1, n)
    return f32(np.exp(np.interp(u, p, np.log(v))) if log else np.interp(u, p, v))


def mul(x, e): return f32(x * (e if x.ndim == 1 else e[:, None]))
def env(x, pts): return mul(x, curve(len(x), pts))
def decay(n, tau): return f32(np.exp(-np.arange(n) / SR / tau))
def adsr(n, a=.01, r=.1):
    e = np.ones(n, np.float32); ia, ir = min(n, N(a)), min(n, N(r))
    e[:ia] *= np.linspace(0, 1, ia); e[n - ir:] *= np.linspace(1, 0, ir) ** 1.5
    return e


def fade(x, a=.005, r=.05):
    x = x.copy(); n = len(x)
    if a > 0: i = min(n, N(a)); x[:i] = mul(x[:i], np.linspace(0, 1, i))
    if r > 0: i = min(n, N(r)); x[n - i:] = mul(x[n - i:], np.linspace(1, 0, i) ** 2)
    return x


def smooth_noise(n, rate, r):
    """Band-limited random wander in roughly -1..1, `rate` changes per second."""
    k = max(4, int(n / SR * rate) + 4); pts = r.uniform(-1, 1, k)
    u = np.linspace(0, k - 3, n) + .5
    from scipy.interpolate import CubicSpline
    return f32(CubicSpline(np.arange(k), pts)(u))


def noise(sec, r, color='white'):
    return noise_n(N(sec), r, color)


def noise_n(n, r, color='white'):
    w = r.standard_normal(n)
    if color == 'white': return f32(w * .3)
    S = np.fft.rfft(w); f = np.maximum(np.fft.rfftfreq(n, 1 / SR), 20)
    S /= np.sqrt(f / 100) if color == 'pink' else (f / 100)
    y = np.fft.irfft(S, n); return f32(y / (y.std() + 1e-9) * .3)


def osc(freq, n=None, shape='sine', ph=0.0):
    freq = np.full(n, float(freq)) if np.ndim(freq) == 0 else np.asarray(freq, np.float64)
    p = (np.cumsum(freq) / SR + ph) % 1.0
    if shape == 'sine': return f32(np.sin(2 * np.pi * p))
    if shape == 'tri': return f32(4 * np.abs(p - .5) - 1)
    dt = np.maximum(freq / SR, 1e-6)
    def blep(t):
        o = np.zeros_like(t); a = t < dt; b = t > 1 - dt
        u = t[a] / dt[a]; o[a] = u + u - u * u - 1
        u = (t[b] - 1) / dt[b]; o[b] = u * u + u + u + 1
        return o
    if shape == 'saw': return f32(2 * p - 1 - blep(p))
    if shape == 'square': return f32(np.where(p < .5, 1., -1.) + blep(p) - blep((p + .5) % 1))


def sat(x, drive=2.0): return f32(np.tanh(x * drive) / np.tanh(drive))


def varispeed(x, rate):
    """Play x at a fixed or per-output-sample rate (cubic interpolation)."""
    from numba_filters import read
    if np.ndim(rate) == 0:
        if abs(rate - 1) < 1e-6: return x
        pos = np.arange(int((len(x) - 2) / rate)) * rate
    else:
        pos = np.cumsum(np.asarray(rate, np.float64)) - rate[0]; pos = pos[pos < len(x) - 2]
    if x.ndim == 1: return read(x.astype(np.float32), pos)
    return np.stack([read(np.ascontiguousarray(x[:, c], np.float32), pos) for c in range(x.shape[1])], 1)


def shift(x, semis): return varispeed(x, 2 ** (semis / 12))


# ------------------------------------------------------------------ arrangement
def mix(*parts, n=None, ch=None):
    """mix((x, at_sec, gain), ...) or bare arrays."""
    P = [(p, 0, 1) if isinstance(p, np.ndarray) else (p[0], p[1], p[2] if len(p) > 2 else 1) for p in parts]
    ch = ch or max(1 if p[0].ndim == 1 else 2 for p in P)
    n = n or max(int(round(t * SR)) + len(x) for x, t, g in P)
    o = np.zeros((n,) if ch == 1 else (n, 2), np.float32)
    for x, t, g in P: put(o, x, t, g)
    return o


def put(o, x, t, g=1.0, wrap=False):
    i = int(round(t * SR))
    if o.ndim == 2 and x.ndim == 1: x = stereo(x)
    elif o.ndim == 1 and x.ndim == 2: x = mono(x)
    if wrap:
        i %= len(o)
        while len(x):
            m = min(len(x), len(o) - i); o[i:i + m] += x[:m] * g; x = x[m:]; i = 0
        return o
    if i < 0: x = x[-i:]; i = 0
    m = min(len(x), len(o) - i)
    if m > 0: o[i:i + m] += x[:m] * g
    return o


def fit(x, n):
    if len(x) >= n: return x[:n]
    return np.concatenate([x, np.zeros((n - len(x),) + x.shape[1:], np.float32)])


def fold(x, n):
    """Wrap everything after n back onto the start: a seamless loop of a linear render."""
    o = fit(x, n).copy(); i = n
    while i < len(x): m = min(n, len(x) - i); o[:m] += x[i:i + m]; i += m
    return o


def xloop(x, sec, xf=1.0):
    """Seamless loop of `sec` seconds from longer material by equal-power crossfade."""
    n, k = N(sec), N(xf)
    if len(x) < n + k: n = len(x) - k
    r = np.linspace(0, 1, k, dtype=np.float32); o = x[:n].copy()
    o[:k] = mul(x[:k], np.sqrt(r)) + mul(x[n:n + k], np.sqrt(1 - r))
    return o


def circ(fn, x, pre=1.0):
    """Run a stateful process over a loop so that the seam stays continuous."""
    k = min(len(x), N(pre)); y = fn(np.concatenate([x[-k:], x])); return y[k:k + len(x)]


# ------------------------------------------------------------------ space
@functools.lru_cache(32)
def ir(sec=2.5, damp=.5, pre=.02, seed=1, early=.5, low=1.0):
    """Synthetic stereo impulse response with frequency-dependent decay."""
    r = rng(seed); n = N(sec * 1.1); t = np.arange(n) / SR; out = np.zeros((n + N(pre), 2), np.float32)
    bands = [(None, 250, 1.15 * low), (250, 1000, 1.0), (1000, 3000, 1 - .3 * damp), (3000, 7000, 1 - .55 * damp), (7000, None, 1 - .75 * damp)]
    for c in range(2):
        w = r.standard_normal(n); acc = np.zeros(n)
        for a, b, k in bands:
            y = lp(w, b) if a is None else hp(w, a) if b is None else bp(w, a, b)
            acc += y * np.exp(-6.9 * t / (sec * k))
        acc *= 1 - np.exp(-t / (.012 + .02 * min(sec, 4) / 2))
        acc /= np.sqrt((acc ** 2).sum())
        for i in range(14):
            d = int(SR * r.uniform(.004, .03 + .03 * min(sec, 3))); acc[d] += r.choice([-1, 1]) * early * .25 * (1 - i / 16)
        out[N(pre):, c] = acc / np.sqrt((acc ** 2).sum())
    return out


def conv(x, h):
    x = stereo(x); m = mono(x)
    # keep some of the source's placement
    return f32(np.stack([signal.oaconvolve(.65 * x[:, c] + .35 * m, h[:, c]) for c in range(2)], 1))


def verb(x, sec=2.0, wet=.25, damp=.5, pre=.02, seed=1, keep=False):
    y = conv(x, ir(sec, damp, pre, seed)); o = fit(stereo(x), len(y)) + y * wet
    return o[:len(x)] if keep else o


def echo(x, t=.3, fb=.4, n=5, tone=3000):
    o = fit(x, len(x) + N(t * n)).copy(); y = x
    for i in range(1, n + 1): y = lp(y, tone, 1) * fb; put(o, y, t * i)
    return o


# ------------------------------------------------------------------ dynamics
def rms(x): return float(np.sqrt(np.mean(np.square(x, dtype=np.float64)) + 1e-12))
def pk(x): return float(np.abs(x).max() + 1e-9)
def norm(x, p=.9): return f32(x * (p / pk(x)))


def loud(x):
    import pyloudnorm
    y = x if len(x) > SR else fit(x, SR)
    return pyloudnorm.Meter(SR).integrated_loudness(np.asarray(y, np.float64))


def short_loud(x, win=.2):
    """Loudest K-weighted-ish window, for one-shots."""
    y = hp(mono(x), 80); y = shelf(y, 1500, 4)
    e = uniform_filter1d(np.square(y.astype(np.float64)), min(len(y), N(win)))
    return 10 * np.log10(e.max() + 1e-12)


def follow(x, win=.01): return np.sqrt(np.maximum(uniform_filter1d(np.square(mono(x).astype(np.float64)), N(win)), 0))


def comp(x, thr=-18, ratio=3, att=.01, rel=.2, makeup=0, knee=6):
    from numba_filters import gainride
    lvl = todb(np.abs(x) if x.ndim == 1 else np.abs(x).max(1))
    over = lvl - thr
    gr = np.where(over < -knee / 2, 0, np.where(over > knee / 2, over * (1 - 1 / ratio), (over + knee / 2) ** 2 / (2 * knee) * (1 - 1 / ratio)))
    g = gainride(gr.astype(np.float64), np.exp(-1 / (att * SR)), np.exp(-1 / (rel * SR)))
    return mul(x, f32(db(makeup - g)))


def limit(x, ceil=.89, look=.005, rel=.08):
    a = np.abs(x) if x.ndim == 1 else np.abs(x).max(1)
    g = np.minimum(1, ceil / np.maximum(a, 1e-9)); k = N(look) * 2 + 1
    g = minimum_filter1d(g, k); g2 = minimum_filter1d(g, N(rel)); g = np.minimum(g, uniform_filter1d(g2, N(rel)))
    g = uniform_filter1d(g, N(look))
    return f32(np.clip(mul(x, f32(g)), -ceil, ceil))


def trim(x, thr=-50, tail=-60, pre=.002):
    e = follow(x, .004); top = e.max()
    on = np.where(e > top * db(thr))[0]; off = np.where(e > top * db(tail))[0]
    if not len(on): return x
    return x[max(0, on[0] - N(pre)):min(len(x), off[-1] + N(.01))]


def onsets(x, gap=.25, thr=-24):
    """Sample positions where events start."""
    e = follow(x, .005); d = todb(e / (e.max() + 1e-9)); out = []; i = 0; hop = N(.002); armed = True; last = -1e9
    for i in range(0, len(d), hop):
        if armed and d[i] > thr and i - last > N(gap): out.append(max(0, i - N(.008))); last = i; armed = False
        elif not armed and d[i] < thr - 8: armed = True
    return out


def modal(exc, modes):
    """modes: [(freq, decay s, gain)] excited by exc."""
    from numba_filters import modal as _m
    f, d, g = (np.array(c, np.float64) for c in zip(*modes))
    return f32(_m(np.asarray(exc, np.float64), f, d, g, float(SR)))


def burst(sec, r, tau=.005, lo=200, hi=8000):
    n = N(sec); return f32(bp(noise_n(n, r), lo, hi) * decay(n, tau))


def thump(f0=90, f1=40, sec=.6, tau=.15, sweep_t=.05):
    n = N(sec); t = np.arange(n) / SR
    return f32(osc(f1 + (f0 - f1) * np.exp(-t / sweep_t)) * np.exp(-t / tau))
