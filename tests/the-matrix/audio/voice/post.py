"""Per-line mastering: trim, EQ, gentle compression, loudness, lip-sync envelope."""
import re
import numpy as np
from scipy.signal import butter, sosfilt, lfilter
import judge as J

SR = 44100
TARGET = -18.0  # LUFS for a neutral line
ENV_HZ = 30
MASTER = 3      # bump to re-master cached takes


def biquad(kind, f, g=0.0, q=0.707, sr=SR):
    A = 10 ** (g / 40); w = 2 * np.pi * f / sr; cw, sw = np.cos(w), np.sin(w); al = sw / (2 * q)
    if kind == 'peak':
        b = [1 + al * A, -2 * cw, 1 - al * A]; a = [1 + al / A, -2 * cw, 1 - al / A]
    else:
        s = 2 * np.sqrt(A) * al; sg = 1 if kind == 'low' else -1
        b = [A * ((A + 1) - sg * (A - 1) * cw + s), sg * 2 * A * ((A - 1) - sg * (A + 1) * cw), A * ((A + 1) - sg * (A - 1) * cw - s)]
        a = [(A + 1) + sg * (A - 1) * cw + s, -sg * 2 * ((A - 1) + sg * (A + 1) * cw), (A + 1) + sg * (A - 1) * cw - s]
    return np.array(b) / a[0], np.array(a) / a[0]


def eq(x, kind, f, g=0.0, q=0.707):
    b, a = biquad(kind, f, g, q); return lfilter(b, a, x)


_meter = None


def lufs(x, sr=SR):
    global _meter
    import pyloudnorm
    if _meter is None or _meter.rate != sr: _meter = pyloudnorm.Meter(sr)
    y = x if len(x) > sr * 0.5 else np.tile(x, int(np.ceil(sr * 0.5 / max(1, len(x)))))
    v = _meter.integrated_loudness(y.astype(np.float64))
    return v if np.isfinite(v) else -70.0


def follow(v, att, rel):
    from numba import njit
    global _follow
    if _follow is None:
        @njit(cache=False)
        def f(v, att, rel):
            o = np.empty_like(v); s = 0.0
            for i in range(len(v)):
                c = att if v[i] > s else rel
                s = c * s + (1 - c) * v[i]; o[i] = s
            return o
        _follow = f
    return _follow(v, att, rel)


_follow = None


def compress(x, thr=-24, ratio=2.5, att=0.008, rel=0.12):
    hop = 44
    n = len(x) // hop + 1
    p = np.pad(x, (0, n * hop - len(x))).reshape(n, hop)
    e = follow((p ** 2).mean(1), np.exp(-1 / (att * 1000)), np.exp(-1 / (rel * 1000)))
    db = 10 * np.log10(e + 1e-10)
    over = db - thr
    gr = np.where(over > 3, over * (1 - 1 / ratio), np.where(over > -3, (over + 3) ** 2 / 12 * (1 - 1 / ratio), 0))
    g = np.interp(np.arange(len(x)), np.arange(n) * hop + hop / 2, 10 ** (-gr / 20))
    return x * g


def limit(x, ceil=0.89):
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    w = int(0.006 * SR)
    pk = maximum_filter1d(np.abs(x), 2 * w + 1)
    g = np.minimum(1, ceil / (pk + 1e-9))
    g = uniform_filter1d(g, w)
    return np.clip(x * g, -ceil, ceil)


def deess(x):
    hi = sosfilt(butter(2, 5500, 'high', fs=SR, output='sos'), x)
    hop = 88; n = len(x) // hop + 1
    f = lambda s: (np.pad(s, (0, n * hop - len(s))).reshape(n, hop) ** 2).mean(1)
    eh, ef = f(hi), f(x)
    r = eh / (ef + 1e-9)
    g = np.where((r > 0.45) & (eh > ef.max() * 0.01), np.clip(0.45 / (r + 1e-9), 0.5, 1), 1.0)
    g = np.convolve(g, np.ones(5) / 5, 'same')
    g = np.interp(np.arange(len(x)), np.arange(n) * hop, g)
    return x - hi * (1 - g)


def start(x, sr=SR, pre=0.03):
    return max(0, J.speech_bounds(x, sr, rel=42, floor=-62)[0] - int(pre * sr))


def trim(x, sr=SR, pre=0.03, post=0.12):
    a, b, d, thr = J.speech_bounds(x, sr, rel=42, floor=-62)
    a = max(0, a - int(pre * sr)); b = min(len(x), b + int(post * sr))
    y = x[a:b].astype(np.float64).copy()
    fi, fo = min(len(y), int(0.008 * sr)), min(len(y), int(0.05 * sr))
    y[:fi] *= np.linspace(0, 1, fi); y[len(y) - fo:] *= np.linspace(1, 0, fo) ** 1.5
    return y


def tighten(x, limit=1.3, sr=SR):
    """Shorten any internal silence longer than `limit` seconds."""
    d = J.frame_db(x, sr); thr = max(-60, np.percentile(d, 98) - 38)
    quiet = d < thr; out = []; pos = 0; i = 0; n = len(d)
    on = np.where(~quiet)[0]
    if not len(on): return x
    i = on[0]
    while i < on[-1]:
        if quiet[i]:
            j = i
            while quiet[j]: j += 1
            if (j - i) / 100 > limit:
                keep = int(limit * 50)
                a, b = int((i + keep) / 100 * sr), int((j - keep) / 100 * sr)
                seg = x[pos:a].copy(); k = int(0.02 * sr); seg[-k:] *= np.linspace(1, 0, k); out.append(seg); pos = b
                x = x.copy(); x[pos:pos + k] *= np.linspace(0, 1, k)
            i = j
        else: i += 1
    out.append(x[pos:])
    return np.concatenate(out)


def master(x, gain=0.0, who='', g='m'):
    y = trim(x)
    y = sosfilt(butter(2, 60 if g == 'm' else 85, 'high', fs=SR, output='sos'), y)
    y = y * 10 ** (min(30, -20 - lufs(y)) / 20)
    y = eq(y, 'peak', 320, -1.5, 1.0)
    y = eq(y, 'peak', 3200, 1.5, 0.8)
    y = eq(y, 'high', 9000, 1.5)
    if who == 'morpheus': y = eq(y, 'low', 140, 1.5)
    if who == 'smith': y = eq(y, 'peak', 1400, 1.5, 1.2)
    y = deess(y)
    y = compress(y, -24, 2.5)
    y = compress(y, -16, 4, 0.002, 0.06)   # catch plosives and sudden peaks
    if who == 'system':  # a faint synthetic sheen
        t = np.arange(len(y)) / SR
        d = int(0.006 * SR)
        y = y + 0.35 * np.concatenate([np.zeros(d), y[:-d]]) * (0.6 + 0.4 * np.sin(2 * np.pi * 70 * t))
    if who == 'pa':
        y = sosfilt(butter(2, [250, 5000], 'band', fs=SR, output='sos'), y)
    # Boomy takes lose level on phone speakers: trim some of the excess and make up part of the rest.
    full = lufs(y); loss = full - lufs(sosfilt(butter(4, 300, 'high', fs=SR, output='sos'), y))
    if loss > 3.5:
        y = eq(y, 'low', 220, -min(5.0, (loss - 3.5) * 1.5)); full = lufs(y); gain += min(1.5, (loss - 3.5) * 0.4)
    want = TARGET + gain
    y = y * 10 ** ((want - full) / 20)
    # Keep about 14 dB of crest, so dialogue stays even on phone speakers.
    ceil = min(0.89, 10 ** ((want + 14) / 20))
    return limit(y, ceil).astype(np.float32)


ALPHA = '0123456789abcdefghijklmnopqrstuv'


SHAPES = [(r'oo|ew|ue|ui|w|qu', 'U'), (r'ou', 'O'), (r'ee|ea|ie|ey', 'I'), (r'oa|aw|au|o', 'O'), (r'ai|ay|a|igh|u', 'A'), (r'(?<=[a-z])y\b', 'I'), (r'i', 'E'), (r'e', 'E'),
          (r'ph|[fv]', 'F'), (r'[mbp]', 'M'), (r'[a-z]', 'C')]
_SHAPE = re.compile('|'.join(f'({p})' for p, _ in SHAPES))
OPEN = {'A': 1.0, 'E': 0.8, 'I': 0.7, 'O': 0.9, 'U': 0.7, 'M': 0.15, 'F': 0.4, 'C': 0.6}


def shapes(text):
    """Mouth shapes for the letters of a word, in order."""
    out = []
    w = re.sub(r'(?<=[a-z]{2})e\b', '', text.lower())   # silent final e
    for m in _SHAPE.finditer(w):
        v = SHAPES[m.lastindex - 1][1]
        if not out or out[-1] != v: out.append(v)
    return out or ['A']


def envelope(x, text='', words=None, sr=SR):
    """Mouth openness per 1/30 s as base-32 digits, plus a viseme track at 15 Hz."""
    hop = sr // ENV_HZ; n = max(1, int(np.ceil(len(x) / hop)))
    p = np.pad(x, (hop, hop * 2))
    win = np.hanning(hop * 2)
    fr = np.stack([p[i * hop:i * hop + 2 * hop] * win for i in range(n)])
    S = np.abs(np.fft.rfft(fr, axis=1)) ** 2
    fq = np.fft.rfftfreq(2 * hop, 1 / sr)
    band = lambda a, b: S[:, (fq >= a) & (fq < b)].sum(1) + 1e-10
    lo, mid, hi, sib = band(150, 500), band(500, 1300), band(1300, 3500), band(3500, 9000)
    e = 10 * np.log10(lo + mid + hi)
    top = np.percentile(e, 95)
    v = np.clip((e - (top - 28)) / 28, 0, 1) ** 1.4
    v = v * (0.6 + 0.4 * np.clip(mid / (lo + mid) * 2, 0, 1))
    o = np.zeros(n); s = 0
    for i in range(n):
        s = s + (v[i] - s) * (0.75 if v[i] > s else 0.5); o[i] = s
    o = o / max(0.5, o.max())
    act = o > 0.12
    # Lay each word's shapes over the span the recogniser heard it in.
    track = [''] * n
    if words:
        for k, (w, t0) in enumerate(words):
            sh = shapes(w)
            if k == 0: t0 = 0.0
            t1 = min(words[k + 1][1] if k + 1 < len(words) else n / ENV_HZ, t0 + 0.2 + 0.13 * len(sh))
            i0, i1 = max(0, int(t0 * ENV_HZ)), min(n, max(int(t0 * ENV_HZ) + 1, int(t1 * ENV_HZ)))
            for i in range(i0, i1): track[i] = sh[min(len(sh) - 1, (i - i0) * len(sh) // (i1 - i0))]
    else:
        sh = shapes(text); pos = np.cumsum(act) / max(1, act.sum())
        track = [sh[min(len(sh) - 1, int(p * len(sh)))] for p in pos]
    vis = []
    for i in range(0, n, 2):
        seg = [q for q in track[i:i + 2] if q]
        if not act[i] and not (i + 1 < n and act[i + 1]):
            vis.append('M' if act[max(0, i - 6):i].any() and act[i:i + 7].any() else '-'); continue
        if 'M' in seg and o[i] < 0.6: q = 'M'
        elif 'F' in seg: q = 'F'
        elif sib[i] > (lo[i] + mid[i] + hi[i]): q = 'I'
        else:
            near = [q for q in seg + track[i + 2:i + 5] + track[max(0, i - 3):i] if q and q in 'AEIOU']
            q = near[0] if near else 'E'
        vis.append(q)
        for j in (i, i + 1):
            if j < n: o[j] *= 0.45 + 0.55 * OPEN[q]
    env = ''.join(ALPHA[int(round(min(1, q) * 31))] for q in o)
    return env, ''.join(vis)
