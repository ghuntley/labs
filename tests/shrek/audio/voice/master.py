"""Masters a chosen take: trims, tightens pauses, reshapes creature voices, levels, applies effects and encodes."""
import subprocess
import numpy as np, pyloudnorm
from scipy import signal

SR = 24000
TARGET = -18.0   # LUFS for an ordinary line
_meter = pyloudnorm.Meter(SR)


def filt(a, kind, f, order=2, sr=SR): return signal.sosfilt(signal.butter(order, f, kind, fs=sr, output='sos'), a).astype(np.float32)
def shelf(a, f, db, kind='low'): return (a + (10 ** (db / 20) - 1) * filt(a, kind, f)).astype(np.float32)


def envelope(a, sr=SR, win=0.01):
    n = int(sr * win); m = len(a) // n
    if not m: return np.array([-120.0])
    return 10 * np.log10((a[:m * n].reshape(m, n) ** 2).mean(1) + 1e-12)


def trim(a, lead=0.03, tail=0.1, rel=38):
    e = envelope(a); on = np.where(e > max(np.percentile(e, 95) - rel, -60))[0]
    if not len(on): return a
    return a[max(0, on[0] * 240 - int(lead * SR)):min(len(a), (on[-1] + 1) * 240 + int(tail * SR))]


def squeeze(a, most=0.8, sr=SR):
    """Shortens dead air inside a take, keeping a little of its extra length."""
    n = sr // 100; e = envelope(a, sr); quiet = e < np.percentile(e, 95) - 36
    out, last, i, f = [], 0, 0, int(0.02 * sr)
    while i < len(e):
        if not quiet[i]: i += 1; continue
        j = i
        while j < len(e) and quiet[j]: j += 1
        g = (j - i) / 100
        if g > most and i > 0 and j < len(e):
            h = int((most + min(0.2, (g - most) * 0.15)) / 2 * sr)
            seg = a[last:i * n + h].copy(); seg[-f:] *= np.linspace(1, 0, f); out.append(seg); last = j * n - h
        i = j
    out.append(a[last:].copy())
    for seg in out[1:]: seg[:f] *= np.linspace(0, 1, f)
    return np.concatenate(out)


def loudness(a):
    x = a if len(a) > SR * 0.5 else np.tile(a, int(SR * 0.6 / max(1, len(a))) + 1)
    l = _meter.integrated_loudness(x.astype(np.float64))
    return l if np.isfinite(l) else -40


def gain(a, db): return (a * 10 ** (db / 20)).astype(np.float32)
def level(a, to=TARGET): return gain(a, float(np.clip(to - loudness(a), -20, 30)))


def compress(a, thr=-17, ratio=2.5):
    e = envelope(a, win=0.005); g = np.minimum(0, (thr - e) * (1 - 1 / ratio)); s = np.zeros_like(g); v = 0
    for i, x in enumerate(g): v += (x - v) * (0.5 if x < v else 0.05); s[i] = v
    return (a * 10 ** (np.interp(np.arange(len(a)), np.arange(len(s)) * 120 + 60, s) / 20)).astype(np.float32)


def limit(a, k=0.7, top=0.94):
    m = np.abs(a); return np.where(m > k, np.sign(a) * (k + (top - k) * np.tanh((m - k) / (top - k))), a).astype(np.float32)


def ff(a, af):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', af, '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-'],
                       input=np.asarray(a, '<f4').tobytes(), capture_output=True, check=True)
    return np.frombuffer(r.stdout, '<f4').copy()


def fit(a, n): return np.pad(a, (0, max(0, n - len(a))))[:n]


def tempo(a, k):
    return a if abs(k - 1) < 0.02 else ff(a, f'atempo={k:.3f}')


def reshape(a, semis, formant=1.0):
    """Moves pitch by `semis` and the size of the throat by `formant` (>1 is a smaller creature)."""
    import parselmouth
    from parselmouth.praat import call
    snd = parselmouth.Sound(np.pad(a, (2400, 2400)).astype(np.float64), SR)
    f = snd.to_pitch_ac(pitch_floor=70, pitch_ceiling=700).selected_array['frequency']; f = f[f > 0]
    if len(f) < 5: return fit(ff(a, f'rubberband=pitch={2 ** (semis / 12):.4f}:formant=shifted'), len(a))
    med = float(np.median(f))
    out = call(snd, 'Change gender', max(60, med * 0.55), min(900, med * 2.6), formant, med * 2 ** (semis / 12), 1.0, 1.0)
    return fit(out.values[0][2400:].astype(np.float32), len(a))


def shift(a, semis): return fit(ff(a, f'rubberband=pitch={2 ** (semis / 12):.4f}:formant=preserved'), len(a))


_ir = {}
def reverb(a, t=1.2, wet=0.2, pre=0.015, damp=4500, tail=0.8):
    key = (t, pre, damp)
    if key not in _ir:
        r = np.random.default_rng(7); n = int(t * SR); ir = r.standard_normal(n) * np.exp(-6.9 * np.arange(n) / n)
        ir = filt(filt(ir, 'low', damp), 'high', 180); ir[:int(pre * SR)] = 0; _ir[key] = ir / np.sqrt((ir ** 2).sum())
    x = np.pad(a, (0, int(tail * SR))); w = signal.fftconvolve(x, _ir[key])[:len(x)]
    f = int(0.3 * SR); w[-f:] *= np.linspace(1, 0, f)
    return (x + wet * w).astype(np.float32)


def chorus(a, depth=0.003, rate=0.7, mix=0.4, base=0.014):
    n = np.arange(len(a)); d = (base + depth * np.sin(2 * np.pi * rate * n / SR)) * SR
    return (a + mix * np.interp(n - d, n, a, left=0)).astype(np.float32)


def effect(a, fx):
    if fx == 'muffled':   # through a door or inside a costume head: dull, but still understood
        x = filt(a, 'low', 1100, 3) + 0.12 * filt(a, 'band', [1100, 3200])
        return reverb(shelf(x, 300, 3), 0.35, 0.18, 0.005, 1500, 0.15)
    if fx == 'echo':      # a shout rolling around a valley or a great hall
        x = np.pad(a, (0, int(1.1 * SR))); w = np.zeros_like(x); src = filt(a, 'band', [300, 3500])
        for d, g in ((0.19, 0.32), (0.38, 0.2), (0.57, 0.12), (0.76, 0.07)):
            i = int(d * SR); w[i:i + len(a)] += g * src
        return reverb(x + w, 1.6, 0.2, 0.03, 3500, 0.2)
    if fx == 'magic':     # an enchanted voice: shimmer and a glassy halo
        x = chorus(a, 0.0025, 0.6, 0.3) + 0.07 * filt(shift(a, 12), 'high', 1800)
        return reverb(shelf(x, 4000, 2, 'high'), 1.4, 0.2, 0.02, 6000, 0.6)
    if fx == 'helmet':    # inside a tin helm: boxy and a little ringing
        d = int(0.0042 * SR); x = filt(a, 'band', [220, 4200])
        return (x + 0.35 * np.concatenate([np.zeros(d, np.float32), x[:-d]]) + 0.2 * np.concatenate([np.zeros(2 * d, np.float32), x[:-2 * d]])).astype(np.float32)
    if fx == 'crowd': return reverb(chorus(chorus(a, 0.004, 0.9, 0.35, 0.023), 0.005, 1.3, 0.3, 0.041), 0.9, 0.16, 0.02, 4000, 0.4)
    return a


def layer(parts, spread=0.07, seed=1):
    """Several voices saying one line together, loosely in step with the first."""
    r = np.random.default_rng(seed); lead = parts[0]; n = len(lead)
    out = np.zeros(n + int(0.25 * SR), np.float32); out[:n] += lead
    for i, p in enumerate(parts[1:]):
        p = tempo(p, float(np.clip(len(p) / n, 0.8, 1.25)))
        d = int(r.uniform(0.015, spread) * SR); p = p[:len(out) - d]
        out[d:d + len(p)] += 0.62 * p
    return out


def prepare(a, most=0.8, hurry=1.0, shape=None):
    a = filt(np.nan_to_num(np.asarray(a, np.float32)), 'high', 70)
    a = tempo(squeeze(trim(a), most), hurry)
    if shape: a = reshape(a, *shape)
    return compress(level(a))


def hurry_for(secs, exp, slow=False):
    """The model lingers. Drawn-out takes are hurried a little, never much."""
    want = (secs - 0.15) / (exp * (1.05 if slow else 1.0))
    return round(min(1.08 if slow else 1.15, 1 + max(0.0, want - 1.05) * 0.7), 3)


def finish(a, db=0.0, fx=None, color=None):
    """-> (mastered audio, dry audio on the same timeline for lip sync)"""
    dry = a
    if color == 'chest': a = shelf(a, 160, 2.0)
    if color == 'wood':  # a hollow little knock of resonance
        d = int(0.0028 * SR); a = (a + 0.18 * np.concatenate([np.zeros(d, np.float32), filt(a, 'band', [500, 2500])[:-d]])).astype(np.float32)
    a = shelf(a, 3500, 1.2, 'high')
    if fx: a = effect(a, fx)
    a = limit(level(a, TARGET + db - (2 if fx == 'muffled' else 0)))
    f, g = int(0.008 * SR), int(0.04 * SR)
    a[:f] *= np.linspace(0, 1, f); a[-g:] *= np.linspace(1, 0, g)
    pre, post = np.zeros(int(0.02 * SR), np.float32), np.zeros(int(0.04 * SR), np.float32)
    return np.concatenate([pre, a, post]), np.concatenate([pre, fit(dry, len(a)), post])


def encode(a, kbps=40):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k',
                        '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], input=np.asarray(a, '<f4').tobytes(), capture_output=True, check=True)
    return r.stdout
