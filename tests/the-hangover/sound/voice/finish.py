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

def squeeze(a, most=0.9):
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
    return a[keep]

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

def effect(a, fx):
    if fx == 'chorus':   # several people at once
        return reverb(a + 0.6 * double(a, 22, 0.7) + 0.6 * double(a, 37, 1.1), 0.5, 0.1)
    return a

# Pentatonic notes that sit well over each backing cue, and how firmly to pull toward them.
KEYS = {'lullaby': ([0, 2, 4, 7, 9], 0.8), 'ballad': ([11, 2, 4, 6, 9], 0.7), 'chant': ([7, 9, 11, 2, 4], 0.35)}

def tune(a, song):
    """Eases a sung take onto the notes of its backing, holding each syllable nearer one pitch."""
    import parselmouth
    from parselmouth.praat import call
    scale, k = KEYS[song]
    snd = parselmouth.Sound(a.astype(np.float64), SR)
    man = call(snd, 'To Manipulation', 0.01, 70, 600)
    tier = call(man, 'Extract pitch tier'); n = call(tier, 'Get number of points')
    if n < 10: return a
    t = np.array([call(tier, 'Get time from index', i + 1) for i in range(n)])
    m = 69 + 12 * np.log2(np.array([call(tier, 'Get value at index', i + 1) for i in range(n)]) / 440)
    notes = np.array([o * 12 + p for o in range(2, 8) for p in scale], float)
    # the transposition that disturbs the take least
    near = lambda v: notes[np.abs(v[:, None] - notes[None]).argmin(1)]
    shift = min(np.arange(-1.5, 1.6, 0.25), key=lambda s: np.abs(near(m + s) - (m + s)).mean() + 0.1 * abs(s))
    out = m.copy(); cuts = np.flatnonzero(np.diff(t) > 0.04) + 1
    for seg in np.split(np.arange(n), cuts):
        v = m[seg] + shift
        sm = np.array([np.median(v[max(0, i - 6):i + 7]) for i in range(len(v))])
        goal = near(sm)
        out[seg] = m[seg] + shift + k * (goal - v) * 0.9
        out[seg] = np.convolve(np.pad(out[seg], 2, mode='edge'), np.ones(5) / 5, 'valid')
    call(tier, 'Remove points between', 0, snd.duration)
    for ti, mi in zip(t, out): call(tier, 'Add point', float(ti), float(440 * 2 ** ((mi - 69) / 12)))
    call([tier, man], 'Replace pitch tier')
    y = call(man, 'Get resynthesis (overlap-add)').values[0].astype(np.float32)
    return np.pad(y, (0, max(0, len(a) - len(y))))[:len(a)]


def finish(a, db=0.0, fx=None, most=1.0, song=None):
    a = np.nan_to_num(np.asarray(a, np.float32))
    a = filt(a, 'high', 70)
    s, e = bounds(a); a = squeeze(a[s:e], most)
    if song in KEYS: a = tune(a, song)
    a = a * 10 ** (np.clip(TARGET - loudness(a), -20, 32) / 20)
    a = compress(a)
    if fx: a = effect(a, fx)
    if song in ('ballad', 'lullaby'): a = reverb(a, 0.9, 0.12)[:len(a) + SR // 3]
    a = a * 10 ** (np.clip(TARGET + db - loudness(a), -12, 12) / 20)
    peak = np.abs(a).max()
    if peak > 0.89:   # soft knee above -3 dB
        k = 0.7; m = np.abs(a); a = np.where(m > k, np.sign(a) * (k + 0.25 * np.tanh((m - k) / 0.25)), a)
    o = signal.resample_poly(a, 80, 147).astype(np.float32)
    f, g = int(0.01 * OUT), int(0.04 * OUT)
    o[:f] *= np.linspace(0, 1, f); o[-g:] *= np.linspace(1, 0, g)
    return np.concatenate([np.zeros(int(0.03 * OUT), np.float32), o, np.zeros(int(0.05 * OUT), np.float32)])
