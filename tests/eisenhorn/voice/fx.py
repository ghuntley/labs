"""Mastering and character effects for baked voices."""
import subprocess
import numpy as np
from scipy import signal

SR = 24000


def resample(a, sr=44100):
    return signal.resample_poly(a, 80, 147).astype(np.float32) if sr == 44100 else a


def sos(kind, f, order=2): return signal.butter(order, f, kind, fs=SR, output='sos')
def filt(a, kind, f, order=2): return signal.sosfilt(sos(kind, f, order), a).astype(np.float32)


def shelf(a, f, db, kind='low'):
    """Gentle shelf by mixing a filtered band back in."""
    g = 10 ** (db / 20) - 1
    return a + g * filt(a, kind, f)


def env(a, win=0.02):
    n = int(SR * win)
    k = len(a) // n
    if k == 0: return np.array([np.sqrt((a ** 2).mean() + 1e-12)])
    return np.sqrt((a[:k * n].reshape(k, n) ** 2).mean(1) + 1e-12)


def trim(a, lead=0.04, tail=0.12):
    e = env(a, 0.01)
    thr = max(e.max() * 0.03, 1e-4)
    idx = np.where(e > thr)[0]
    if not len(idx): return a
    s = max(0, int((idx[0] * 0.01 - lead) * SR)); t = min(len(a), int((idx[-1] * 0.01 + 0.01 + tail) * SR))
    a = a[s:t].copy()
    f = min(len(a) // 4, int(0.012 * SR)); a[:f] *= np.linspace(0, 1, f)
    f = min(len(a) // 4, int(0.05 * SR)); a[-f:] *= np.linspace(1, 0, f)
    return a


def squeeze(a, keep=0.7):
    """Shorten overlong internal pauses, keeping a little of their extra length."""
    e = env(a, 0.01); quiet = e < e.max() * 0.03
    on = np.where(~quiet)[0]
    if len(on) < 2: return a
    # a click or breath shorter than 50 ms does not end a pause
    runs, start = [], on[0]
    for p, q in zip(on[:-1], on[1:]):
        if q - p > 1: runs.append([start, p]); start = q
    runs.append([start, on[-1]])
    runs = [r for k, r in enumerate(runs) if r[1] - r[0] >= 5 or k in (0, len(runs) - 1)]
    out, last, f = [], 0, int(0.03 * SR)
    for (_, p), (q, _) in zip(runs[:-1], runs[1:]):
        g = (q - p - 1) * 0.01
        if g <= keep * 1.25: continue
        h = int((keep + min(0.25, (g - keep) * 0.15)) / 2 * SR)
        seg = a[last:(p + 1) * 240 + h].copy(); seg[-f:] *= np.linspace(1, 0, f)
        out.append(seg); last = q * 240 - h
    out.append(a[last:].copy())
    for seg in out[1:]: seg[:f] *= np.linspace(0, 1, f)
    return np.concatenate(out)


def level(a):
    e = env(a)
    act = e[e > e.max() * 0.15]
    return 20 * np.log10(np.sqrt((act ** 2).mean()) + 1e-9)


def compress(a, thr=-20, ratio=2.5):
    e = np.abs(a)
    b, c = signal.butter(1, 12, fs=SR)
    e = np.maximum(signal.filtfilt(b, c, e), 0) * 1.4
    db = 20 * np.log10(e + 1e-6)
    over = np.maximum(0, db - thr)
    return (a * 10 ** (-over * (1 - 1 / ratio) / 20)).astype(np.float32)


def norm(a, target=-17.0):
    a = a * 10 ** ((target - level(a)) / 20)
    a = compress(a, target - 2)
    a = a * 10 ** ((target - level(a)) / 20)
    # soft limiter
    k = 0.7; m = np.abs(a)
    return np.where(m > k, np.sign(a) * (k + (0.98 - k) * np.tanh((m - k) / (0.98 - k))), a).astype(np.float32)


def ff(a, af):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', af, '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-'],
                       input=a.astype('<f4').tobytes(), capture_output=True, check=True)
    o = np.frombuffer(r.stdout, '<f4').copy()
    return np.pad(o, (0, max(0, len(a) - len(o))))[:len(a)]


def shift(a, semis, formant=False):
    return ff(a, f"rubberband=pitch={2 ** (semis / 12):.4f}:formant={'shifted' if formant else 'preserved'}:pitchq=quality")


_ir = {}
def reverb(a, t=1.2, wet=0.2, pre=0.015, damp=4000):
    key = (t, pre, damp)
    if key not in _ir:
        rng = np.random.default_rng(7); n = int(t * SR)
        ir = rng.standard_normal(n) * np.exp(-6.9 * np.arange(n) / n)
        ir = filt(ir, 'low', damp); ir[:int(pre * SR)] = 0
        _ir[key] = ir / np.sqrt((ir ** 2).sum())
    x = np.pad(a, (0, int(min(t, 1.0) * SR)))
    w = signal.fftconvolve(x, _ir[key])[:len(x)]
    f = int(0.3 * SR); w[-f:] *= np.linspace(1, 0, f)
    return (x + wet * w).astype(np.float32)


def delay(a, ms, g):
    d = int(ms * SR / 1000); return a + g * np.concatenate([np.zeros(d, np.float32), a[:-d]])


def ring(a, f, mix):
    t = np.arange(len(a)) / SR
    return (a * (1 - mix) + a * np.sin(2 * np.pi * f * t) * mix).astype(np.float32)


def drive(a, k=2.0):
    p = np.abs(a).max() + 1e-9
    return (np.tanh(a / p * k) / np.tanh(k) * p).astype(np.float32)


def chorus(a, depth=0.004, rate=0.7, mix=0.5):
    n = np.arange(len(a)); d = (0.012 + depth * np.sin(2 * np.pi * rate * n / SR)) * SR
    return (a + mix * np.interp(n - d, n, a, left=0)).astype(np.float32)


def effect(a, fx):
    if not fx: return a
    if fx == 'vox':
        x = drive(filt(a, 'band', [320, 3600], 3), 2.2)
        rng = np.random.default_rng(len(a)); x = x + filt(rng.standard_normal(len(x)), 'band', [800, 4000]) * 0.004
        return (0.85 * x + 0.15 * a).astype(np.float32)
    if fx == 'mind': return reverb(chorus(delay(a, 110, 0.12), 0.003, 0.5, 0.2), 1.2, 0.18)
    if fx == 'ghost': return reverb(filt(chorus(a, 0.004, 0.4, 0.3), 'high', 160), 1.6, 0.28)
    if fx == 'machine': return delay(ring(filt(a, 'band', [200, 5000]), 60, 0.35), 6, 0.5)
    if fx == 'helm': return delay(drive(filt(a, 'band', [180, 4500]), 1.6), 4, 0.4)
    if fx == 'implant': return delay(ring(drive(filt(a, 'band', [220, 4200]), 2.5), 45, 0.4), 8, 0.5)
    if fx == 'astartes':
        x = shift(a, -2.5, True); return reverb(shelf(delay(x, 5, 0.25), 200, 3), 0.6, 0.12)
    if fx == 'traitor':
        x = shift(a, -3, True); x = x + 0.2 * filt(shift(a, -12), 'low', 1200)
        return reverb(drive(shelf(x, 200, 2), 1.4), 0.9, 0.14)
    if fx == 'daemon':
        x = a + 0.2 * filt(shift(a, -7), 'low', 2500) + 0.08 * filt(shift(a, 5), 'high', 1500)
        return reverb(chorus(x, 0.003, 0.6, 0.25), 1.1, 0.16)
    if fx == 'daemonlite': return reverb(chorus(a + 0.12 * shift(a, -7), 0.003, 0.6, 0.25), 0.8, 0.12)
    if fx == 'quixos':
        x = shift(a, -2, True); x = drive(x + 0.2 * filt(shift(a, -12), 'low', 1200), 1.5)
        return reverb(x, 1.2, 0.16)
    if fx == 'magos': return reverb(delay(delay(ring(a, 70, 0.22), 7, 0.45), 11, 0.3), 0.5, 0.1)
    if fx == 'casket': return reverb(delay(chorus(filt(a, 'high', 120), 0.002, 0.8, 0.25), 9, 0.2), 0.9, 0.14)
    if fx == 'golem':
        x = shift(a, -2, True); return reverb(delay(x + 0.15 * shift(a, -12), 8, 0.2), 0.9, 0.14)
    if fx == 'chair': return reverb(chorus(a, 0.003, 0.5, 0.3), 1.0, 0.2)
    if fx == 'eldar': return reverb(chorus(a + 0.1 * filt(shift(a, 12), 'high', 2000), 0.003, 0.4, 0.25), 1.3, 0.18)
    if fx == 'xeno': return reverb(ring(chorus(a + 0.5 * shift(a, 7) + 0.4 * shift(a, -5), 0.006, 3, 0.6), 33, 0.3), 1.2, 0.25)
    raise ValueError(fx)


def master(a, gain=0.0, fx=(), narr=False, sr=44100, pause=0.7):
    a = squeeze(trim(filt(resample(a, sr), 'high', 70)), pause)
    a = shelf(a, 180, 1.5 if narr else 0.5)
    a = shelf(a, 3500, 1.5, 'high')
    a = norm(a, -17 + gain)
    for f in fx:
        if f: a = norm(effect(a, f), -17 + gain)
    return a


def encode(a):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-q:a', '9',
                        '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], input=a.astype('<f4').tobytes(), capture_output=True, check=True)
    return r.stdout
