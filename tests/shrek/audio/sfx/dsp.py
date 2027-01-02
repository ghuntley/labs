"""Cutting, shaping and levelling sound effects. Everything here is mono float32 at 24 kHz."""
import subprocess
import numpy as np
from scipy import signal
from scipy.ndimage import uniform_filter1d, maximum_filter1d, minimum_filter1d

SR = 24000
HOP = 240


def load(path, most=150, start=0):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(start), '-t', str(most), '-i', path, '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, '<f4').copy()


def N(sec): return int(round(sec * SR))
def T(sec): return np.arange(N(sec)) / SR
def db(x): return 10 ** (x / 20)


def filt(a, kind, f, order=2):
    f = np.clip(f, 15, SR / 2 - 200)
    return signal.sosfilt(signal.butter(order, f, kind, fs=SR, output='sos'), a).astype(np.float32)


def env(a):
    m = len(a) // HOP
    return 10 * np.log10((a[:m * HOP].reshape(m, HOP) ** 2).mean(1) + 1e-12) if m else np.array([-120.])


def fade(a, i=.003, o=.05):
    a = a.copy(); i, o = min(len(a), N(i)), min(len(a), N(o))
    if i: a[:i] *= np.linspace(0, 1, i)
    if o: a[-o:] *= np.linspace(1, 0, o) ** 1.5
    return a


def loud(a):
    """Loudness of the active part, roughly as the ear weights it."""
    w = filt(a, 'high', 120, 1); e = env(w); on = e[e > e.max() - 20]
    return 10 * np.log10(np.mean(10 ** (on / 10)) + 1e-12)


def limit(a, top=.95):
    need = np.minimum(1, top / np.maximum(np.abs(a), 1e-6))
    if need.min() >= 1: return a
    w = N(.004); g = uniform_filter1d(minimum_filter1d(need, 2 * w + 1), w)
    return np.clip(a * np.minimum(g, need), -top, top).astype(np.float32)


def level(a, to):
    return limit(a * db(np.clip(to - loud(a), -40, 40)))


def pitch(a, semis):
    if not semis: return a
    import soxr
    return soxr.resample(a, SR * 2 ** (semis / 12), SR).astype(np.float32)


def mix(*parts):
    """mix((audio, gain, delay), ...)"""
    n = max(N(d) + len(a) for a, g, d in parts); out = np.zeros(n, np.float32)
    for a, g, d in parts: out[N(d):N(d) + len(a)] += g * a
    return out


def norm(a, p=.9): return (a / (np.abs(a).max() + 1e-9) * p).astype(np.float32)


def reverb(a, t=1.0, wet=.25, damp=5000, seed=3):
    r = np.random.default_rng(seed); n = N(t); ir = r.standard_normal(n) * np.exp(-6.9 * np.arange(n) / n)
    ir = filt(filt(ir, 'low', damp), 'high', 200); ir /= np.sqrt((ir ** 2).sum())
    x = np.pad(a, (0, n)); return (x + wet * signal.fftconvolve(x, ir)[:len(x)]).astype(np.float32)


def trim(a, rel=45):
    e = env(a); on = np.where(e > max(e.max() - rel, -70))[0]
    if not len(on): return a[:0]
    i = max(0, on[0] * HOP - 48); seg = np.abs(a[i:i + 4 * HOP]); k = np.argmax(seg > seg.max() * .05) if len(seg) else 0
    return a[max(0, i + k - 48):(on[-1] + 2) * HOP]


# ------------------------------------------------------------ cutting
def whole(a, most):
    """The main event of a recording, at most `most` seconds."""
    a = trim(a)
    if len(a) <= N(most): return fade(a, .002, min(.08, len(a) / SR / 4))
    e = env(a); w = int(most * 100); p = 10 ** (e / 10); c = np.concatenate([[0], np.cumsum(p)])
    i = int(np.argmax(c[w:] - c[:-w])) if len(e) > w else 0
    # back up to the onset of that event
    k = i + int(np.argmax(e[i:i + w])); j = k
    while j > 0 and e[j - 1] > e[k] - 30 and k - j < w * .6: j -= 1
    if j < 15: j = 0
    return fade(trim(a[max(0, j * HOP - 48):j * HOP + N(most)]), .004 if j else .002, most * .25)


def slices(a, most, n=6):
    """Separate hits found in a longer recording, strongest and cleanest first."""
    e = uniform_filter1d(env(a), 3)
    if len(e) < 10: return [whole(a, most)]
    top = np.percentile(e, 99.5); floor = np.percentile(e, 20)
    pk, _ = signal.find_peaks(e, height=max(top - 15, floor + 10), distance=max(10, int(most * 70)), prominence=10)
    if not len(pk): return [whole(a, most)]
    out = []
    for q, k in enumerate(pk):
        edge = max(e[k] - 28, floor + 5)
        lo = pk[q - 1] + 5 if q else 0; j = k
        while j > lo and e[max(lo, j - 4):j].max() > edge and k - j < min(20, most * 30): j -= 1
        hi = min(len(e), j + int(most * 100), (pk[q + 1] - 4) if q + 1 < len(pk) else len(e))
        m = k
        while m < hi and e[m:m + 5].max() > edge: m += 1
        if m - j < 6: continue
        seg = a[max(0, j * HOP - 120):m * HOP + HOP]
        clean = e[k] - max(e[max(0, j - 3)], e[min(len(e) - 1, m)])
        out.append((clean + .7 * (e[k] - top) + min(m - j, 30) * .15, fade(seg, .002, min(.12, len(seg) / SR / 3))))
    out.sort(key=lambda x: -x[0])
    return [s for _, s in out[:n]] or [whole(a, most)]


def bed(a, sec, steady=True):
    """Start (seconds) of the steadiest, fullest stretch of `sec` seconds."""
    e = env(a); w = int(sec * 100)
    if len(e) <= w + 5: return 0.0
    best, at = -1e9, 0
    for i in range(int(len(e) * .03), len(e) - w, max(10, w // 8)):
        s = e[i:i + w]; sc = np.median(s) - (1.5 * s.std() + .5 * (s.max() - np.median(s)) if steady else 0)
        if sc > best: best, at = sc, i
    return at / 100


def loop(a, sec, x=.5):
    """A seamless loop of `sec` seconds from audio at least sec + x long."""
    n, f = N(sec), N(x)
    if len(a) < n + f: a = np.tile(a, (n + f) // len(a) + 1)
    out = a[:n].copy(); r = np.linspace(0, 1, f)
    out[:f] = a[:f] * np.sqrt(r) + a[n:n + f] * np.sqrt(1 - r)
    return out.astype(np.float32)


def even(a, most=8):
    """Tames sudden peaks in a bed."""
    e = maximum_filter1d(np.abs(a), N(.05)); g = uniform_filter1d(e, N(.4)); ref = np.median(g) + 1e-6
    k = np.minimum(1, (ref * db(most)) / np.maximum(g, 1e-6))
    return (a * uniform_filter1d(k, N(.2))).astype(np.float32)


def split(a, kind, f):
    """Zero-phase filter, so that what it passes can be subtracted."""
    return signal.sosfiltfilt(signal.butter(2, f, kind, fs=SR, output='sos'), a).astype(np.float32)


def balance(a, most=.5, bright=.25):
    """Keeps a sound audible on small speakers: tames excess bass, adds harmonics where there is little else, softens harsh treble."""
    a = np.asarray(a, np.float32); E = lambda x: float((x.astype(np.float64) ** 2).sum()) + 1e-12
    if len(a) < 200: return a
    tot = E(a); low = split(a, 'low', 160); share = E(low) / tot
    if share > most:
        hi = a - low
        if share > .75:   # next to nothing above the bass: grow some overtones from it
            g = filt(np.tanh(low / (np.abs(low).max() + 1e-9) * 8), 'band', [180, 1200]); hi = hi + g * np.sqrt(tot * .15 / E(g))
        a = hi + max(.2, np.sqrt(most / (1 - most) * E(hi) / E(low))) * low; tot = E(a)
    top = split(a, 'high', 5000); share = E(top) / tot
    if share > bright: a = a - top * (1 - max(.35, np.sqrt(bright / share)))
    return a.astype(np.float32)


def settle(a, to, crest=20, squeeze=8):
    """Levels a sound without letting one spike run away: at most `squeeze` dB of limiting, and peaks within `crest` dB of the target."""
    g = db(np.clip(to - loud(a), -40, 40)); top = min(.95, db(to + crest)); pk = np.abs(a).max() * g + 1e-9
    if pk > top * db(squeeze): g *= top * db(squeeze) / pk
    return limit(a * g, top)


def onset(a, rel=14):
    """Seconds until the sound properly starts."""
    e = env(a); return np.argmax(e > e.max() - rel) / 100


def prompt(a, most=.03, rel=14):
    """Cuts away the run-up so that a hit lands when it is asked for."""
    s = onset(a, rel) - most
    return fade(a[N(s):], min(.03, most * .5 + .003), 0) if s > .01 else a
