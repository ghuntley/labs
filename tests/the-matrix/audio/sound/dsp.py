"""Small offline DSP kit shared by the effects, ambience and score builders.
Mono signals are 1-D float arrays, stereo signals are (n, 2)."""
import os, subprocess, functools
import numpy as np
import soundfile as sf
from scipy.signal import butter, sosfilt, lfilter, oaconvolve
from numba import njit

SR = 44100
WORK = os.environ.get('MXA_WORK', '/tmp/a')
rng = np.random.default_rng(7)


def seed(s):
    global rng
    import zlib
    rng = np.random.default_rng(zlib.crc32(str(s).encode()))
    return rng


def R(): return rng


def N(sec): return max(1, int(round(sec * SR)))
def T(sec): return np.arange(N(sec)) / SR
def db(x): return 10 ** (x / 20)
def hz(m): return 440.0 * 2 ** ((np.asarray(m, float) - 69) / 12)


# ---------------------------------------------------------------- io
def load(path, ch=1, sr=SR):
    try:
        x, r = sf.read(path, dtype='float32', always_2d=True)
    except Exception:
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', str(ch), '-ar', str(sr), '-'], capture_output=True, check=True).stdout
        x, r = np.frombuffer(raw, np.float32).reshape(-1, ch).copy(), sr
    if r != sr:
        import soxr
        x = soxr.resample(x, r, sr)
    x = x.astype(np.float64)
    if ch == 1: return x.mean(1)
    return np.repeat(x, 2, 1) if x.shape[1] == 1 else x[:, :2]


def save(path, x):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    sf.write(path, np.asarray(x, np.float32), SR, subtype='PCM_24' if path.endswith('.flac') else 'FLOAT')


def opus(x, path, kbps=48, app='audio', frame=20):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    x = np.asarray(x, np.float32)
    ch = 1 if x.ndim == 1 else x.shape[1]
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-', '-c:a', 'libopus', '-b:a', f'{kbps}k',
                    '-vbr', 'on', '-application', app, '-frame_duration', str(frame), '-compression_level', '10', '-map_metadata', '-1',
                    '-fflags', '+bitexact', '-flags:a', '+bitexact', path], input=x.tobytes(), check=True)
    return os.path.getsize(path)


# ---------------------------------------------------------------- shaping
def mono(x): return x if x.ndim == 1 else x.mean(1)
def stereo(x, pan=0.0):
    if x.ndim == 2: return x
    a = (pan + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], 1) * 1.4142


def _ax(x, e): return e if x.ndim == 1 else e[:, None]
def peak(x): return float(np.abs(x).max()) if len(x) else 0.0
def rms(x): return float(np.sqrt((x ** 2).mean() + 1e-20))
def norm(x, p=0.9): return x * (p / (peak(x) + 1e-12))


def fade(x, a=0.002, b=0.01):
    x = x.copy(); n = len(x)
    i, o = min(n, int(a * SR)), min(n, int(b * SR))
    if i > 0: x[:i] *= _ax(x, np.linspace(0, 1, i))
    if o > 0: x[n - o:] *= _ax(x, np.linspace(1, 0, o) ** 2)
    return x


def cut(x, a=0.0, b=None): return x[int(a * SR):None if b is None else int(b * SR)]


def fit(x, sec):
    n = N(sec)
    if len(x) >= n: return x[:n]
    pad = [(0, n - len(x))] + ([(0, 0)] if x.ndim == 2 else [])
    return np.pad(x, pad)


def env_db(x, hop=0.005):
    m = mono(x); h = N(hop); n = len(m) // h
    if n == 0: return np.array([-120.0])
    return 10 * np.log10((m[:n * h].reshape(n, h) ** 2).mean(1) + 1e-12)


def trim(x, head=-40, tail=-55, pre=0.002, post=0.02):
    """Cut leading and trailing silence relative to the loudest frame."""
    e = env_db(x); top = e.max()
    on = np.where(e > top + head)[0]; off = np.where(e > top + tail)[0]
    if not len(on): return x
    a = max(0, on[0] * 0.005 - pre); b = off[-1] * 0.005 + 0.005 + post
    return fade(cut(x, a, b), 0.001, min(0.05, (b - a) / 4))


def events(x, gap=0.12, rel=-24, maxlen=None, pre=0.004):
    """Split a recording into separate hits."""
    e = env_db(x); top = e.max(); on = e > top + rel
    out, i, n, g = [], 0, len(e), int(gap / 0.005)
    while i < n:
        if not on[i]: i += 1; continue
        j = last = i
        while j < n and j - last < g:
            if on[j]: last = j
            j += 1
        a = max(0, i * 0.005 - pre); b = last * 0.005 + min(gap, 0.3)
        if maxlen: b = min(b, a + maxlen)
        out.append(fade(cut(x, a, b), 0.001, min(0.06, (b - a) / 3)))
        i = j
    return out


def mix(*parts, sec=None):
    """mix((sig, at, gain), ...)"""
    P = [(p, 0, 1) if isinstance(p, np.ndarray) else (tuple(p) + (0, 1)[len(p) - 1:]) for p in parts]
    st = any(p[0].ndim == 2 for p in P)
    n = N(sec) if sec else max(int(a * SR) + len(s) for s, a, g in P)
    out = np.zeros((n, 2) if st else n)
    for s, a, g in P: add(out, s, a, g)
    return out


def add(out, s, at=0.0, g=1.0, wrap=False):
    i = int(round(at * SR))
    if out.ndim == 2 and s.ndim == 1: s = stereo(s)
    if out.ndim == 1 and s.ndim == 2: s = mono(s)
    if wrap:
        i %= len(out)
        while len(s):
            k = min(len(s), len(out) - i); out[i:i + k] += s[:k] * g; s = s[k:]; i = 0
        return out
    if i < 0: s = s[-i:]; i = 0
    k = min(len(s), len(out) - i)
    if k > 0: out[i:i + k] += s[:k] * g
    return out


def speed(x, r):
    """Resample playback: r > 1 is higher and shorter. r may be an array (per output sample)."""
    if np.isscalar(r):
        if abs(r - 1) < 1e-4: return x
        pos = np.arange(0, len(x) - 1, r)
    else:
        pos = np.cumsum(r); pos = pos[pos < len(x) - 1]
    i = pos.astype(int); f = pos - i
    f = _ax(x, f)
    return x[i] * (1 - f) + x[i + 1] * f


def semis(x, s): return speed(x, 2 ** (s / 12))
def rev(x): return x[::-1].copy()


def loopify(x, sec, xf=1.0):
    """Seamless loop of `sec` seconds from a longer recording."""
    n, k = N(sec), N(xf)
    if len(x) < n + k: n = len(x) - k
    y = x[:n].copy(); w = np.linspace(0, 1, k)
    y[:k] = x[:k] * _ax(x, np.sqrt(w)) + x[n:n + k] * _ax(x, np.sqrt(1 - w))
    return y


def widen(x, ms=11, amt=0.5):
    """Mono to pseudo-stereo by decorrelating the side signal."""
    m = mono(x); d = N(ms / 1000)
    s = np.concatenate([np.zeros(d), m[:-d]]) if len(m) > d else m
    s = hp(s, 200) * amt
    return np.stack([m + s, m - s], 1)


# ---------------------------------------------------------------- filters
@functools.lru_cache(None)
def _sos(kind, f, order): return butter(order, f, kind, fs=SR, output='sos')


def lp(x, f, o=2): return sosfilt(_sos('low', float(min(f, SR * 0.45)), o), x, axis=0)
def hp(x, f, o=2): return sosfilt(_sos('high', float(max(f, 10)), o), x, axis=0)
def bp(x, a, b, o=2): return sosfilt(_sos('band', (float(max(a, 10)), float(min(b, SR * 0.45))), o), x, axis=0)


def eq(x, kind, f, g, q=0.8):
    A = 10 ** (g / 40); w = 2 * np.pi * f / SR; cw, sw = np.cos(w), np.sin(w); al = sw / (2 * q)
    if kind == 'peak': b = [1 + al * A, -2 * cw, 1 - al * A]; a = [1 + al / A, -2 * cw, 1 - al / A]
    else:
        s = 2 * np.sqrt(A) * al; sg = 1 if kind == 'low' else -1
        b = [A * ((A + 1) - sg * (A - 1) * cw + s), sg * 2 * A * ((A - 1) - sg * (A + 1) * cw), A * ((A + 1) - sg * (A - 1) * cw - s)]
        a = [(A + 1) + sg * (A - 1) * cw + s, -sg * 2 * ((A - 1) + sg * (A + 1) * cw), (A + 1) + sg * (A - 1) * cw - s]
    return lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=0)


@njit(cache=True)
def _svf(x, fc, q, mode):
    y = np.empty_like(x); s1 = 0.0; s2 = 0.0; k = 1.0 / q
    for i in range(len(x)):
        f = min(max(fc[i], 15.0), 19000.0)
        g = np.tan(np.pi * f / 44100.0)
        a1 = 1.0 / (1.0 + g * (g + k)); a2 = g * a1; a3 = g * a2
        v3 = x[i] - s2; v1 = a1 * s1 + a2 * v3; v2 = s2 + a2 * s1 + a3 * v3
        s1 = 2 * v1 - s1; s2 = 2 * v2 - s2
        y[i] = v2 if mode == 0 else v1 if mode == 1 else x[i] - k * v1 - v2
    return y


def svf(x, fc, q=0.8, mode='lp'):
    """Time-varying state variable filter."""
    m = {'lp': 0, 'bp': 1, 'hp': 2}[mode]
    fc = np.broadcast_to(np.asarray(fc, float), (len(x),)).copy()
    if x.ndim == 2: return np.stack([_svf(np.ascontiguousarray(x[:, c]), fc, q, m) for c in range(2)], 1)
    return _svf(np.ascontiguousarray(x, float), fc, q, m)


def drive(x, amt=2.0): return np.tanh(x * amt) / np.tanh(amt)


def crush(x, bits=8, hold=4):
    y = np.repeat(x[::hold], hold, axis=0)[:len(x)]
    q = 2 ** (bits - 1)
    return np.round(y * q) / q


# ---------------------------------------------------------------- envelopes and sources
def adsr(sec, a=0.01, d=0.1, s=0.7, r=0.2):
    n = N(sec); t = np.arange(n) / SR
    e = np.where(t < a, t / max(a, 1e-5), s + (1 - s) * np.exp(-(t - a) / max(d, 1e-4)))
    k = min(n, N(r)); e[n - k:] *= np.linspace(1, 0, k) ** 1.5
    return e


def decay(sec, tau, a=0.001):
    t = T(sec); return np.minimum(1, t / max(a, 1e-5)) * np.exp(-t / tau)


def ramp(sec, a, b, curve=1.0): return a + (b - a) * np.linspace(0, 1, N(sec)) ** curve
def xramp(sec, a, b): return a * (b / a) ** np.linspace(0, 1, N(sec))
def pts(sec, *p):
    """pts(sec, (t0, v0), (t1, v1), ...) with t in 0..1"""
    u = np.linspace(0, 1, N(sec)); return np.interp(u, [q[0] for q in p], [q[1] for q in p])


def bell(sec, at=0.5, k=2.0):
    u = np.linspace(0, 1, N(sec))
    return np.where(u < at, (u / at) ** k, ((1 - u) / (1 - at)) ** k)


def noise(sec): return rng.standard_normal(N(sec)) * 0.3


def pink(sec):
    n = N(sec); S = np.fft.rfft(rng.standard_normal(n)); f = np.arange(len(S)) + 1.0
    y = np.fft.irfft(S / np.sqrt(f), n); return y / (y.std() + 1e-9) * 0.3


def brown(sec):
    n = N(sec); S = np.fft.rfft(rng.standard_normal(n)); f = np.arange(len(S)) + 1.0
    S[:max(1, int(20 * n / SR))] = 0
    y = np.fft.irfft(S / f, n); return y / (y.std() + 1e-9) * 0.3


def lfo(sec, rate, depth=1.0, ph=0.0): return depth * np.sin(2 * np.pi * rate * T(sec) + ph)


def wander(sec, rate=1.0):
    """Smooth random control in -1..1."""
    k = max(4, int(sec * rate) + 3); v = rng.uniform(-1, 1, k)
    u = np.linspace(0, k - 3, N(sec)); i = u.astype(int); f = u - i; f = f * f * (3 - 2 * f)
    return v[i] * (1 - f) + v[i + 1] * f


def phase(f, sec=None, ph=0.0):
    f = np.full(N(sec), float(f)) if np.isscalar(f) else np.asarray(f, float)
    return ph + np.cumsum(f) / SR


def sine(f, sec=None, ph=0.0): return np.sin(2 * np.pi * phase(f, sec, ph))


@njit(cache=True)
def _blep(f, ph, kind, pw):
    y = np.empty(len(f)); p = ph
    for i in range(len(f)):
        dt = f[i] / 44100.0
        p += dt
        if p >= 1.0: p -= 1.0
        v = 2 * p - 1
        if p < dt: t = p / dt; v -= t + t - t * t - 1
        elif p > 1 - dt: t = (p - 1) / dt; v -= t * t + t + t + 1
        if kind == 1:
            q = p + pw
            if q >= 1.0: q -= 1.0
            w = 2 * q - 1
            if q < dt: t = q / dt; w -= t + t - t * t - 1
            elif q > 1 - dt: t = (q - 1) / dt; w -= t * t + t + t + 1
            v -= w
        y[i] = v
    return y


def _f(f, sec): return np.full(N(sec), float(f)) if np.isscalar(f) else np.ascontiguousarray(f, float)
def saw(f, sec=None, ph=None): return _blep(_f(f, sec), rng.random() if ph is None else ph, 0, 0.5)
def square(f, sec=None, pw=0.5, ph=None): return _blep(_f(f, sec), rng.random() if ph is None else ph, 1, pw)
def tri(f, sec=None): return 2 * np.abs(2 * ((phase(f, sec) + 0.25) % 1) - 1) - 1


def supersaw(f, sec, n=7, det=0.18):
    """Detuned stereo saw stack. det in semitones."""
    out = np.zeros((N(sec), 2))
    for i in range(n):
        u = (i / (n - 1)) * 2 - 1 if n > 1 else 0
        ff = (f if np.isscalar(f) else f[:N(sec)]) * 2 ** (u * det / 12)
        out += stereo(saw(ff, sec), u * 0.8)
    return out / np.sqrt(n)


def fm(f, sec, ratio=2.0, index=2.0):
    f = _f(f, sec); m = np.sin(2 * np.pi * np.cumsum(f * ratio) / SR)
    return np.sin(2 * np.pi * np.cumsum(f) / SR + index * m)


def modal(sec, freqs, taus, amps=None):
    t = T(sec); y = np.zeros(len(t)); amps = amps or [1] * len(freqs)
    for f, tau, a in zip(freqs, taus, amps):
        if f < SR * 0.45: y += a * np.sin(2 * np.pi * f * t + rng.random() * 6.28) * np.exp(-t / tau)
    return y * np.minimum(1, t / 0.0005)


def thump(sec=0.4, f0=120, f1=45, tau=0.12, sweep=0.03):
    t = T(sec); return sine(f1 + (f0 - f1) * np.exp(-t / sweep)) * np.exp(-t / tau) * np.minimum(1, t / 0.001)


def burst(sec, a, b, tau, att=0.0005): return bp(noise(sec), a, b) * decay(sec, tau, att)


def crackle(sec, rate, lo=1000, hi=8000):
    n = N(sec); y = np.zeros(n); k = rng.poisson(rate * sec)
    y[rng.integers(0, n, k)] = rng.standard_normal(k)
    return bp(y, lo, hi) * 4


# ---------------------------------------------------------------- space and dynamics
@functools.lru_cache(None)
def ir(rt=2.0, damp=0.5, pre=0.015, lo=1.0, sd=3):
    g = np.random.default_rng(sd); n = N(rt * 1.3); t = np.arange(n) / SR
    out = np.zeros((n + N(pre), 2))
    for c in range(2):
        w = g.standard_normal(n)
        bands = [(lp(w, 400), rt * lo), (bp(w, 400, 2500), rt), (hp(w, 2500), rt * damp)]
        y = sum(b * np.exp(-6.9 * t / r) for b, r in bands)
        y *= np.minimum(1, t / 0.03) ** 0.7
        for _ in range(10):
            i = int(g.uniform(0.003, 0.07) * SR); y[i] += g.choice([-1, 1]) * g.uniform(4, 10)
        out[N(pre):, c] = y
    return out / np.sqrt((out ** 2).sum(0).mean())


def verb(x, rt=2.0, wet=0.3, damp=0.5, pre=0.015, tail=True, dry=1.0):
    s = stereo(x); h = ir(rt, damp, pre)
    w = np.stack([oaconvolve(s[:, c], h[:, c]) for c in range(2)], 1)
    out = w * wet; out[:len(s)] += s * dry
    return out if tail else out[:len(s)]


def verb_loop(x, rt=2.0, wet=0.3, damp=0.5, pre=0.015):
    """Reverb whose tail wraps to the start, for seamless loops."""
    w = verb(x, rt, wet, damp, pre, True, 0.0); out = stereo(x).copy(); add(out, w, 0, 1, wrap=True); return out


def delay(x, t=0.3, fb=0.4, wet=0.3, n=6, tone=3000):
    s = stereo(x); out = np.zeros((len(s) + N(t) * n, 2)); out[:len(s)] += s; e = s
    for i in range(1, n + 1):
        e = lp(e, tone, 1) * (fb if i > 1 else 1)
        add(out, e[:, ::-1] if i % 2 else e, t * i, wet)
    return out


@njit(cache=True)
def _follow(v, a, r):
    o = np.empty_like(v); s = 0.0
    for i in range(len(v)):
        c = a if v[i] > s else r
        s = c * s + (1 - c) * v[i]; o[i] = s
    return o


def comp(x, thr=-18, ratio=3, att=0.01, rel=0.15, makeup=0.0):
    m = np.abs(x) if x.ndim == 1 else np.abs(x).max(1)
    e = _follow(m ** 2, np.exp(-1 / (att * SR)), np.exp(-1 / (rel * SR)))
    over = np.maximum(0, 10 * np.log10(e + 1e-12) - thr)
    return x * _ax(x, db(-over * (1 - 1 / ratio) + makeup))


def limit(x, ceil=0.89, look=0.004):
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    m = np.abs(x) if x.ndim == 1 else np.abs(x).max(1)
    w = N(look); pk = maximum_filter1d(m, 2 * w + 1)
    g = uniform_filter1d(np.minimum(1, ceil / (pk + 1e-9)), w)
    return np.clip(x * _ax(x, g), -ceil, ceil)


_meter = None


def lufs(x):
    global _meter
    import pyloudnorm
    _meter = _meter or pyloudnorm.Meter(SR)
    y = x if len(x) > SR * 0.5 else np.concatenate([x] * int(np.ceil(SR * 0.5 / len(x))))
    v = _meter.integrated_loudness(y)
    return v if np.isfinite(v) else -70.0


def loud(x, win=0.2):
    """Loudest short-term K-weighted level, for one-shots."""
    y = eq(hp(mono(x), 60), 'high', 1500, 4)
    h = N(win)
    if len(y) <= h: return 10 * np.log10((y ** 2).sum() / h + 1e-12)
    c = np.concatenate([[0], np.cumsum(y ** 2)])
    return 10 * np.log10((c[h:] - c[:-h]).max() / h + 1e-12)


def level(x, target=-16, ceil=0.89):
    """Bring a one-shot to a target short-term loudness without clipping."""
    y = x * db(target - loud(x))
    return limit(y, ceil) if peak(y) > ceil else y
