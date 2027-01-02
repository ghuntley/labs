"""Trims, levels and colours rendered speech. Output is mono float32 at 24 kHz."""
import math, subprocess, numpy as np
from scipy.signal import resample_poly, butter, sosfilt, fftconvolve
SR = 24000

def rs(x, a, b=SR):
    if a == b: return x.astype(np.float32)
    g = math.gcd(a, b); return resample_poly(x, b // g, a // g).astype(np.float32)

def frames(x, n=240):
    k = len(x) // n
    if not k: return np.array([1e-9])
    return np.sqrt((x[:k * n].reshape(k, n) ** 2).mean(1)) + 1e-9

def level(x):
    f = frames(x); a = f[f > f.max() * 0.1]; return 20 * np.log10(np.sqrt((a ** 2).mean()))

def trim(x):
    f = frames(x); thr = max(f.max() * 0.02, 10 ** (-60 / 20)); on = np.where(f > thr)[0]
    if not len(on): return x[:SR // 4]
    a = max(0, on[0] * 240 - 1200); b = min(len(x), (on[-1] + 1) * 240 + 2400)
    y = x[a:b].copy(); n = min(240, len(y) // 2); y[:n] *= np.linspace(0, 1, n); n = min(1200, len(y) // 2); y[-n:] *= np.linspace(1, 0, n)
    return y

def squeeze(x, keep=0.7):
    """Shortens dead air inside a take."""
    f = frames(x); quiet = f < max(f.max() * 0.015, 1e-4); out = []; i = 0; last = 0; lim = int(keep * 100)
    while i < len(f):
        if quiet[i]:
            j = i
            while j < len(f) and quiet[j]: j += 1
            if j - i > lim * 1.4:
                out.append(x[last * 240:(i + lim // 2) * 240]); last = j - lim // 2
            i = j
        else: i += 1
    if not out: return x
    out.append(x[last * 240:]); return np.concatenate(out)

def ff(x, flt):
    r = subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', flt, '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-'], input=x.astype(np.float32).tobytes(), capture_output=True)
    return np.frombuffer(r.stdout, np.float32).copy() if r.returncode == 0 and r.stdout else x

def _ir(sec, decay, seed=3, pre=0.012, lp=5000):
    r = np.random.default_rng(seed); n = int(sec * SR); t = np.arange(n) / SR
    h = r.standard_normal(n) * np.exp(-t * decay / sec); h = sosfilt(butter(2, lp, 'low', fs=SR, output='sos'), h); h[:int(pre * SR)] = 0
    return (h / np.sqrt((h ** 2).sum())).astype(np.float32)
IR = {'room': _ir(0.35, 7, 1, 0.006, 4000), 'hall': _ir(1.6, 6, 2, 0.025, 3500), 'air': _ir(0.9, 6, 4, 0.015, 7000), 'mind': _ir(0.5, 6, 5, 0.02, 2500)}

def verb(x, k, wet):
    y = fftconvolve(x, IR[k]).astype(np.float32); y[:len(x)] = y[:len(x)] * wet + x; y[len(x):] *= wet; return y
def bp(x, lo=None, hi=None):
    if lo and hi: s = butter(2, [lo, hi], 'band', fs=SR, output='sos')
    elif lo: s = butter(2, lo, 'high', fs=SR, output='sos')
    else: s = butter(2, hi, 'low', fs=SR, output='sos')
    return sosfilt(s, x).astype(np.float32)
def delay(x, ms, g):
    d = int(ms * SR / 1000); y = np.zeros(len(x) + d, np.float32); y[:len(x)] += x; y[d:] += g * x; return y
def shift(x, st, formant=True):
    return ff(x, f"rubberband=pitch={2 ** (st / 12):.4f}:formant={'preserved' if formant else 'shifted'}")
def mix(a, b, g):
    n = max(len(a), len(b)); y = np.zeros(n, np.float32); y[:len(a)] += a; y[:len(b)] += g * b; return y

def colour(x, fx):
    if fx == 'god':
        low = shift(x, -5, False); x = mix(x, bp(low, hi=1800), 0.45); x = x + 0.5 * bp(x, hi=180); return verb(x, 'hall', 0.22)
    if fx == 'spren': return verb(delay(x, 11, 0.25), 'air', 0.13)
    if fx == 'buzz':
        t = np.arange(len(x)) / SR; am = x * (0.78 + 0.22 * np.sin(2 * np.pi * 62 * t)).astype(np.float32)
        return verb(delay(am, 6, 0.35), 'air', 0.08)
    if fx == 'void':
        return verb(mix(delay(x, 9, 0.3), bp(shift(x, -7, False), hi=2500), 0.18), 'air', 0.1)
    if fx == 'unmade':
        return verb(mix(mix(x, shift(x, -4), 0.3), bp(shift(x, 5), lo=600), 0.15), 'hall', 0.25)
    if fx == 'chorus':
        y = mix(x, np.concatenate([np.zeros(430, np.float32), shift(x, -3)]), 0.5); y = mix(y, shift(x, 4), 0.35); return verb(y, 'hall', 0.25)
    if fx == 'mind': return verb(delay(bp(x, lo=120), 23, 0.3), 'mind', 0.2)
    if fx == 'thought': return verb(bp(x, lo=90, hi=7000), 'mind', 0.16)
    if fx == 'young': return shift(x, 1.5)
    return x

def compress(x, thr=-20, ratio=2.5):
    f = frames(x, 120); db = 20 * np.log10(f); over = np.maximum(0, db - thr); g = -over * (1 - 1 / ratio)
    s = np.zeros_like(g); c = 0.0
    for i, v in enumerate(g): c += (v - c) * (0.5 if v < c else 0.04); s[i] = c
    return x * np.interp(np.arange(len(x)), np.arange(len(s)) * 120 + 60, 10 ** (s / 20)).astype(np.float32)

def norm(x, target):
    return x * np.float32(10 ** ((target - level(x)) / 20))

def limit(x, ceil=0.89):
    p = np.abs(x).max()
    if p <= ceil: return x
    k = 0.6; a = np.abs(x); y = np.where(a > k, k + (ceil - k) * np.tanh((a - k) / (ceil - k)), a); return (np.sign(x) * y).astype(np.float32)
