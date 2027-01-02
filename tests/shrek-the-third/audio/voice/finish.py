"""Trims, levels and colours a raw take."""
import numpy as np, pyloudnorm
from scipy import signal

SR, OUT = 44100, 24000
TARGET = -18.0   # LUFS for an ordinary line
_meter = pyloudnorm.Meter(SR)

def envelope(a, win=0.01):
    n = int(SR * win); m = len(a) // n
    if not m: return np.array([-120.0])
    return 10 * np.log10((a[:m * n].reshape(m, n) ** 2).mean(1) + 1e-12)

def bounds(a):
    e = envelope(a); top = np.percentile(e, 95)
    on = np.where(e > max(top - 38, -60))[0]
    if not len(on): return 0, len(a)
    return max(0, on[0] * 441 - int(0.04 * SR)), min(len(a), (on[-1] + 1) * 441 + int(0.12 * SR))

def longest_gap(a):
    e = envelope(a); quiet = e < np.percentile(e, 95) - 35; best = run = 0
    for q in quiet: run = run + 1 if q else 0; best = max(best, run)
    return best / 100

def squeeze(a, most=0.9, mask=False):
    """Shortens dead air inside a take."""
    e = envelope(a); quiet = e < np.percentile(e, 95) - 38; keep = np.ones(len(a), bool); i = 0
    while i < len(e):
        if quiet[i]:
            j = i
            while j < len(e) and quiet[j]: j += 1
            if (j - i) / 100 > most:
                h = int(most * 50); keep[(i + h) * 441:(j - h) * 441] = False
            i = j
        else: i += 1
    return keep if mask else a[keep]

def loudness(a):
    x = a if len(a) > SR * 0.5 else np.tile(a, int(SR * 0.6 / max(1, len(a))) + 1)
    l = _meter.integrated_loudness(x.astype(np.float64))
    return l if np.isfinite(l) else -40

def filt(a, kind, f, order=2): return signal.sosfilt(signal.butter(order, f, kind, fs=SR, output='sos'), a).astype(np.float32)

def compress(a, thr=-16, ratio=2):
    e = envelope(a, 0.005); g = np.minimum(0, (thr - e) * (1 - 1 / ratio)); s = np.zeros_like(g); v = 0
    for i, x in enumerate(g): v += (x - v) * (0.5 if x < v else 0.04); s[i] = v
    return a * 10 ** (np.interp(np.arange(len(a)), np.arange(len(s)) * 220 + 110, s) / 20)

def reverb(a, secs, wet, seed=3):
    r = np.random.default_rng(seed); n = int(secs * SR); t = np.arange(n) / SR
    ir = r.standard_normal(n) * np.exp(-6.9 * t / secs); ir = filt(ir, 'band', [200, 5000]); ir /= np.sqrt((ir ** 2).sum())
    w = signal.fftconvolve(a, ir).astype(np.float32)
    return np.pad(a, (0, n - 1)) + wet * w

def delay(a, ms, g):
    d = int(ms * SR / 1000); o = np.pad(a, (0, d)); o[d:] += g * a; return o

def double(a, ms, hz, depth=3):
    """A second, slightly drifting copy of the voice."""
    n = np.arange(len(a)); d = (ms + depth * np.sin(2 * np.pi * hz * n / SR)) * SR / 1000
    return np.interp(n - d, n, a, left=0).astype(np.float32)

def shift(a, st, dry=False):
    """Moves pitch and timbre together, keeping most of the original pace."""
    if not st: return a
    import subprocess
    k = 2 ** (st / 12); tempo = k ** 0.3
    af = f'rubberband=tempo={tempo:.4f}' if dry else f'asetrate={int(SR * k)},aresample={SR},rubberband=tempo={tempo / k:.4f}'
    b = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', af, '-f', 'f32le', '-ar', str(SR), '-'], input=a.astype('<f4').tobytes(), capture_output=True, check=True).stdout
    return np.frombuffer(b, np.float32).copy()

def effect(a, fx):
    if fx == 'tiny':     return filt(a, 'high', 220)
    if fx == 'hollow':   return reverb(delay(filt(a, 'low', 3500), 18, 0.5), 0.8, 0.18)
    if fx == 'magic':    return reverb(a + 0.35 * double(a, 25, 0.8), 1.4, 0.2)
    if fx == 'memory':   return reverb(filt(a, 'band', [180, 6000]), 1.2, 0.2)
    if fx == 'muffled':  return filt(a, 'low', 700, 3)
    if fx == 'far':      return reverb(delay(filt(a, 'band', [300, 4000]), 160, 0.2), 1.2, 0.3)
    if fx == 'megaphone': return np.tanh(filt(a, 'band', [500, 3500], 2) * 4) / 4
    return a

def finish(a, db=0.0, fx=None, most=1.0, st=0, fx2=None, dry=None):
    """dry: a list that receives the uncoloured voice on the same timeline, for alignment."""
    a = filt(np.nan_to_num(np.asarray(a, np.float32)), 'high', 70)
    d = shift(a, st, True) if dry is not None and st else a
    a = shift(a, st)
    s, e = bounds(a); keep = squeeze(a[s:e], most, True); a = a[s:e][keep]
    if dry is not None:
        d = np.pad(d, (0, max(0, e - len(d))))[s:e][keep]
        d = signal.resample_poly(d * (0.5 / max(1e-4, np.abs(d).max())), 80, 147).astype(np.float32)
    a = a * 10 ** (np.clip(TARGET - loudness(a), -20, 32) / 20)
    a = compress(a)
    if fx: a = effect(a, fx)
    if fx2: a = effect(a, fx2)
    if fx2 == 'far': db -= 4
    a = a * 10 ** (np.clip(TARGET + db - loudness(a), -12, 12) / 20)
    peak = np.abs(a).max()
    if peak > 0.89:   # soft knee above -3 dB
        k = 0.7; m = np.abs(a); a = np.where(m > k, np.sign(a) * (k + 0.25 * np.tanh((m - k) / 0.25)), a)
    o = signal.resample_poly(a, 80, 147).astype(np.float32)
    f, g = int(0.01 * OUT), int(0.04 * OUT)
    o[:f] *= np.linspace(0, 1, f); o[-g:] *= np.linspace(1, 0, g)
    o = np.concatenate([np.zeros(int(0.03 * OUT), np.float32), o, np.zeros(int(0.05 * OUT), np.float32)])
    if dry is not None:
        d = np.concatenate([np.zeros(int(0.03 * OUT), np.float32), d]); dry.append(np.pad(d, (0, max(0, len(o) - len(d))))[:len(o)])
    return o
