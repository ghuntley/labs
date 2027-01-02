"""Signal tools shared by the score and the effects. Mono is (n,), stereo (n, 2), float32."""
import subprocess
import numpy as np
from numba import njit
from scipy import signal
from scipy.ndimage import maximum_filter1d, uniform_filter1d

SR = 44100
F32 = np.float32


def secs(s): return int(round(s * SR))
def tt(s): return np.arange(secs(s)) / SR
def hz(m): return 440.0 * 2 ** ((np.asarray(m, float) - 69) / 12)
def db(x): return 10 ** (x / 20)
def rng(seed=0): return np.random.default_rng(seed)
def noise(n, seed=0): return rng(seed).standard_normal(n).astype(F32)


def pink(n, seed=0):
    w = np.fft.rfft(rng(seed).standard_normal(n)); f = np.arange(len(w)) + 1.0
    y = np.fft.irfft(w / np.sqrt(f), n); return (y / (y.std() + 1e-9)).astype(F32)


def brown(n, seed=0):
    w = np.fft.rfft(rng(seed).standard_normal(n)); f = np.arange(len(w)) + 20.0
    y = np.fft.irfft(w / f, n); return (y / (y.std() + 1e-9)).astype(F32)


def _f(x, kind, f, o=2):
    f = np.clip(f, 10, SR * 0.47)
    return signal.sosfilt(signal.butter(o, f, kind, fs=SR, output='sos'), x, axis=0).astype(F32)


def lp(x, f, o=2): return _f(x, 'low', f, o)
def hp(x, f, o=2): return _f(x, 'high', f, o)
def bp(x, a, b, o=2): return _f(x, 'band', [a, b], o)


def _biquad(x, b, a): return signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=0).astype(F32)


def peak(x, f, g, q=1.0):
    A = 10 ** (g / 40); w = 2 * np.pi * f / SR; al = np.sin(w) / (2 * q); c = np.cos(w)
    return _biquad(x, [1 + al * A, -2 * c, 1 - al * A], [1 + al / A, -2 * c, 1 - al / A])


def shelf(x, f, g, high=True):
    A = 10 ** (g / 40); w = 2 * np.pi * f / SR; c = np.cos(w); al = np.sin(w) / 2 * np.sqrt(2); s = 2 * np.sqrt(A) * al
    if high: return _biquad(x, [A * ((A + 1) + (A - 1) * c + s), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - s)], [(A + 1) - (A - 1) * c + s, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - s])
    return _biquad(x, [A * ((A + 1) - (A - 1) * c + s), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - s)], [(A + 1) + (A - 1) * c + s, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - s])


@njit(cache=True, fastmath=True)
def _svf(x, fc, q, mode):
    y = np.empty_like(x); ic1 = 0.0; ic2 = 0.0; k = 1.0 / q
    for i in range(len(x)):
        f = min(max(fc[i], 15.0), 19000.0); g = np.tan(np.pi * f / 44100.0)
        a1 = 1.0 / (1.0 + g * (g + k)); a2 = g * a1; a3 = g * a2
        v3 = x[i] - ic2; v1 = a1 * ic1 + a2 * v3; v2 = ic2 + a2 * ic1 + a3 * v3
        ic1 = 2 * v1 - ic1; ic2 = 2 * v2 - ic2
        y[i] = v2 if mode == 0 else v1 if mode == 1 else x[i] - k * v1 - v2
    return y


@njit(cache=True, fastmath=True)
def _ladder(x, fc, res, drive):
    y = np.empty_like(x); s0 = s1 = s2 = s3 = 0.0
    for i in range(len(x)):
        f = min(max(fc[i], 20.0), 16000.0); g = 1.0 - np.exp(-2 * np.pi * f / 88200.0)
        for _ in range(2):
            u = np.tanh(x[i] * drive - res * 4.0 * s3)
            s0 += g * (u - s0); s1 += g * (s0 - s1); s2 += g * (s1 - s2); s3 += g * (s2 - s3)
        y[i] = s3 * (1 + res * 1.5)
    return y


def _curve(fc, n): return np.broadcast_to(np.asarray(fc, np.float64), (n,)).astype(np.float64)


def svf(x, fc, q=0.707, mode='lp'):
    """State-variable filter with a moving cutoff."""
    m = {'lp': 0, 'bp': 1, 'hp': 2}[mode]
    if x.ndim == 2: return np.stack([svf(x[:, c], fc, q, mode) for c in range(2)], 1)
    return _svf(x.astype(np.float64), _curve(fc, len(x)), float(q), m).astype(F32)


def ladder(x, fc, res=0.2, drive=1.0):
    if x.ndim == 2: return np.stack([ladder(x[:, c], fc, res, drive) for c in range(2)], 1)
    return _ladder(x.astype(np.float64), _curve(fc, len(x)), float(res), float(drive)).astype(F32)


@njit(cache=True, fastmath=True)
def _osc(f, kind, pw, ph):
    y = np.empty_like(f)
    for i in range(len(f)):
        dt = f[i] / 44100.0; ph += dt
        if ph >= 1.0: ph -= np.floor(ph)
        if kind == 0:  # saw
            v = 2 * ph - 1
            if ph < dt: t = ph / dt; v -= t + t - t * t - 1
            elif ph > 1 - dt: t = (ph - 1) / dt; v -= t * t + t + t + 1
        elif kind == 1:  # pulse
            w = pw[i]; v = 1.0 if ph < w else -1.0
            if ph < dt: t = ph / dt; v += t + t - t * t - 1
            elif ph > 1 - dt: t = (ph - 1) / dt; v += t * t + t + t + 1
            p2 = ph - w
            if p2 < 0: p2 += 1.0
            if p2 < dt: t = p2 / dt; v -= t + t - t * t - 1
            elif p2 > 1 - dt: t = (p2 - 1) / dt; v -= t * t + t + t + 1
        elif kind == 2: v = 4 * abs(ph - 0.5) - 1
        else: v = np.sin(2 * np.pi * ph)
        y[i] = v
    return y


def osc(kind, f, n=None, pw=0.5, ph=0.0):
    f = np.asarray(f, np.float64)
    if f.ndim == 0: f = np.full(n, float(f))
    return _osc(f, {'saw': 0, 'sq': 1, 'tri': 2, 'sin': 3}[kind], _curve(pw, len(f)), float(ph) % 1.0).astype(F32)


def supersaw(f, n, voices=7, spread=0.18, seed=0):
    """Detuned saws spread across the stereo field. spread in semitones."""
    r = rng(seed); out = np.zeros((n, 2), F32); f = np.asarray(f, float)
    for i in range(voices):
        d = (i / (voices - 1) * 2 - 1) if voices > 1 else 0
        v = osc('saw', f * 2 ** (d * spread / 12), n, ph=r.random())
        p = d * 0.8; out[:, 0] += v * np.sqrt(0.5 * (1 - p)); out[:, 1] += v * np.sqrt(0.5 * (1 + p))
    return out / np.sqrt(voices)


def adsr(n, gate, a=0.005, d=0.2, s=0.7, r=0.1):
    t = np.arange(n) / SR; a = max(a, 0.0005)
    def held(t): return np.where(t < a, t / a, s + (1 - s) * np.exp(-(t - a) / max(d, 1e-3) * 3))
    e = held(np.minimum(t, gate)); g = float(held(np.array(gate)))
    return np.where(t < gate, e, g * np.exp(-(t - gate) / max(r, 1e-3) * 4)).astype(F32)


def decay(n, d, a=0.001):
    t = np.arange(n) / SR
    return (np.minimum(1, t / max(a, 1e-5)) * np.exp(-t / d)).astype(F32)


def fade(x, a=0.003, b=0.01):
    x = x.copy(); i, o = min(len(x), secs(a)), min(len(x), secs(b))
    sh = (-1, 1) if x.ndim == 2 else (-1,)
    if i: x[:i] *= np.linspace(0, 1, i, dtype=F32).reshape(sh)
    if o: x[len(x) - o:] *= np.linspace(1, 0, o, dtype=F32).reshape(sh)
    return x


def stereo(x, pan=0.0):
    if x.ndim == 2: return x * np.array([min(1, 1 - pan), min(1, 1 + pan)], F32)
    return np.stack([x * np.sqrt(0.5 * (1 - pan)), x * np.sqrt(0.5 * (1 + pan))], 1).astype(F32) * 1.414


def mono(x): return x.mean(1) if x.ndim == 2 else x
def width(x, w):
    m, s = (x[:, 0] + x[:, 1]) / 2, (x[:, 0] - x[:, 1]) / 2 * w
    return np.stack([m + s, m - s], 1).astype(F32)


def sat(x, k=2.0): return (np.tanh(x * k) / np.tanh(k)).astype(F32)
def rms(x): return float(np.sqrt(np.mean(np.square(x, dtype=np.float64)) + 1e-12))
def norm(x, p=0.9): return (x / (np.abs(x).max() + 1e-9) * p).astype(F32)


def active_rms(x):
    m = mono(x); h = 2205; k = len(m) // h
    if k < 2: return rms(m)
    e = np.sqrt((m[:k * h].reshape(k, h) ** 2).mean(1)); a = e[e > np.percentile(e, 95) * 0.2]
    return float(np.sqrt((a ** 2).mean()) + 1e-9) if len(a) else 1e-6


def place(buf, x, at, g=1.0):
    """Mix x into buf at sample `at`."""
    at = int(at)
    if at < 0: x = x[-at:]; at = 0
    n = min(len(x), len(buf) - at)
    if n > 0: buf[at:at + n] += x[:n] * g
    return buf


def placew(buf, x, at, g=1.0):
    """Mix into a loop, wrapping the tail round to the start."""
    N = len(buf); at = int(at) % N; i = 0
    while i < len(x):
        n = min(len(x) - i, N - at); buf[at:at + n] += x[i:i + n] * g; i += n; at = 0
    return buf


def wrap(x, n):
    """Fold everything past n back onto the start."""
    out = x[:n].copy()
    for i in range(n, len(x), n): seg = x[i:i + n]; out[:len(seg)] += seg
    return out


def circ(fn, x, pre=2.0):
    """Run an effect round a loop so its state at the start follows from the end."""
    p = min(len(x), secs(pre)); return fn(np.concatenate([x[-p:], x]))[p:]


_ir = {}
def impulse(sec=2.0, damp=6000, pre=0.015, seed=1, low=1.0):
    key = (sec, damp, pre, seed, low)
    if key in _ir: return _ir[key]
    n = secs(sec * 1.1); t = np.arange(n) / SR; out = np.zeros((n + secs(pre), 2), F32)
    for c in range(2):
        w = noise(n, seed * 7 + c)
        lo, mid, hi = lp(w, 400), bp(w, 400, 3000), hp(w, 3000)
        y = lo * np.exp(-6.9 * t / (sec * low)) + mid * np.exp(-6.9 * t / sec) + hi * np.exp(-6.9 * t / (sec * 0.45)) * 0.8
        y = lp(y, damp) * np.minimum(1, t / 0.01)
        r = rng(seed + c)
        for _ in range(10):  # early reflections
            k = secs(r.uniform(0.004, min(0.08, sec / 3))); y[k] += r.uniform(-1, 1) * 6
        out[secs(pre):, c] = y / np.sqrt((y ** 2).sum())
    _ir[key] = out; return out


def reverb(x, sec=2.0, damp=6000, pre=0.015, loop=False, low=1.0):
    """Wet signal only."""
    x = stereo(x); h = impulse(sec, damp, pre, 1, low)
    y = np.stack([signal.oaconvolve(x[:, c], h[:, c]) for c in range(2)], 1).astype(F32)
    return wrap(y, len(x)) if loop else y


def delay(x, t, fb=0.35, damp=3500, loop=False, ping=True, taps=8):
    x = stereo(x); d = secs(t); out = np.zeros((len(x) + d * taps, 2), F32); cur = hp(x, 200)
    for i in range(1, taps + 1):
        cur = lp(cur, damp, 1) * (fb if i > 1 else 1.0)
        if ping: m = mono(cur); out[i * d:i * d + len(x), (i + 1) % 2] += m * 1.2
        else: out[i * d:i * d + len(x)] += cur
    return wrap(out, len(x)) if loop else out


@njit(cache=True, fastmath=True)
def _mod(x, base, depth, rate, ph):
    y = np.zeros_like(x)
    for i in range(len(x)):
        d = (base + depth * np.sin(2 * np.pi * rate * i / 44100.0 + ph)) * 44.1
        p = i - d; j = int(np.floor(p)); fr = p - j
        if j >= 0: y[i] = x[j] * (1 - fr) + x[j + 1] * fr
    return y


def chorus(x, mix=0.5, rate=0.6, depth=2.5, base=12.0):
    x = stereo(x)
    w = np.stack([_mod(x[:, c].astype(np.float64), base, depth, rate * (1 + 0.13 * c), c * 1.7) for c in range(2)], 1).astype(F32)
    return x * (1 - mix * 0.5) + w * mix


def wow(x, depth=1.5, rate=0.7):
    """Tape wow and flutter; depth in ms."""
    f = lambda v: _mod(_mod(v.astype(np.float64), 6.0, depth, rate, 0.0), 2.0, depth * 0.08, 7.3, 1.0).astype(F32)
    return f(x) if x.ndim == 1 else np.stack([f(x[:, 0]), f(x[:, 1])], 1)


@njit(cache=True)
def _follow(e, a, r):
    y = np.empty_like(e); v = 0.0
    for i in range(len(e)):
        c = a if e[i] > v else r; v += c * (e[i] - v); y[i] = v
    return y


def comp(x, thr=-18, ratio=3, att=0.01, rel=0.15, makeup=0.0, key=None):
    k = np.abs(mono(key if key is not None else x)).astype(np.float64) if (key if key is not None else x).ndim == 1 else np.abs(key if key is not None else x).max(1).astype(np.float64)
    h = 32; m = len(k) // h + 1; kk = np.zeros(m * h); kk[:len(k)] = k; e = np.sqrt((kk.reshape(m, h) ** 2).mean(1))
    e = _follow(e, 1 - np.exp(-h / (att * SR)), 1 - np.exp(-h / (rel * SR)))
    over = np.maximum(0, 20 * np.log10(e + 1e-9) - thr); g = db(-over * (1 - 1 / ratio) + makeup)
    g = np.interp(np.arange(len(x)), np.arange(m) * h + h / 2, g).astype(F32)
    return x * (g[:, None] if x.ndim == 2 else g)


def duck(n, hits, depth=0.6, rel=0.18, att=0.004):
    """Gain curve that dips at each hit (in samples) and recovers."""
    L = secs(rel * 2.5); t = np.arange(L) / SR
    shape = (np.minimum(1, t / att) * np.exp(-np.maximum(0, t - att) / rel * 2.2)).astype(F32)
    g = np.zeros(n, F32)
    for h in hits:
        idx = (np.arange(L) + int(h)) % n; g[idx] = np.maximum(g[idx], shape)
    return 1 - depth * g


def limit(x, ceil=0.95, look=0.004):
    a = np.abs(x) if x.ndim == 1 else np.abs(x).max(1); w = max(3, secs(look))
    g = np.minimum(1, ceil / (maximum_filter1d(a, w * 2 + 1) + 1e-9)); g = uniform_filter1d(g, w)
    g = np.minimum(g, ceil / (a + 1e-9)).astype(F32)
    return x * (g[:, None] if x.ndim == 2 else g)


def amp(x, drive=8.0, tone=4500, tight=120, asym=0.15):
    """Guitar amplifier and speaker cabinet."""
    x = mono(x); x = hp(x, tight); x = peak(x, 800, 5, 0.8)
    u = signal.resample_poly(x, 2, 1)
    u = np.tanh(u * drive + asym) - np.tanh(asym); u = np.tanh(u * 1.8)
    y = signal.resample_poly(u, 1, 2)[:len(x)].astype(F32)
    y = hp(y, 85); y = peak(y, 110, 3, 1.2); y = peak(y, 450, -3, 1.0); y = peak(y, 2400, 4, 1.4)
    return lp(y, tone, 4) * 0.5


def crush(x, bits=10, hold=2):
    q = 2 ** (bits - 1); y = np.round(x * q) / q
    return np.repeat(y[::hold], hold, axis=0)[:len(x)].astype(F32)


def shift(x, semis):
    """Resample to change pitch and speed together."""
    r = 2 ** (semis / 12); n = int(len(x) / r); p = np.arange(n) * r
    if x.ndim == 1: return np.interp(p, np.arange(len(x)), x).astype(F32)
    return np.stack([np.interp(p, np.arange(len(x)), x[:, c]) for c in range(2)], 1).astype(F32)


def load(path, ch=1, start=None, dur=None):
    cmd = ['ffmpeg', '-v', 'error']
    if start: cmd += ['-ss', str(start)]
    if dur: cmd += ['-t', str(dur)]
    cmd += ['-i', path, '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-']
    a = np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, F32).copy()
    return a.reshape(-1, ch) if ch > 1 else a


# LAME delays its output by this many samples when no gapless header is written.
MP3_DELAY = 1105


def mp3(path, x, kbps=96, rate=SR, vbr=None):
    ch = 1 if x.ndim == 1 else 2
    q = ['-q:a', str(vbr)] if vbr is not None else ['-b:a', f'{kbps}k']
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', str(ch), '-i', '-', '-ar', str(rate), '-c:a', 'libmp3lame', *q, '-compression_level', '2',
                    '-id3v2_version', '0', '-write_xing', '0', path], input=np.ascontiguousarray(x, F32).tobytes(), check=True)


def loopxf(x, n, xf):
    """Seamless loop of n samples from at least n + xf, by equal-power crossfade."""
    r = np.linspace(0, 1, xf, dtype=F32)
    if x.ndim == 2: r = r[:, None]
    y = x[:n].copy(); y[:xf] = x[:xf] * np.sqrt(r) + x[n:n + xf] * np.sqrt(1 - r); return y
