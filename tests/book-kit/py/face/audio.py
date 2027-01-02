"""Decoding and acoustic features."""
import os, subprocess, tempfile, functools
import numpy as np
from scipy.signal import butter, sosfilt
from scipy.ndimage import uniform_filter1d, maximum_filter1d
from numba import njit

SR = 16000
HOP = 160          # 10 ms feature frames


def _ff(args, data=None):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-nostdin' if data is None else '-hide_banner', *args, '-vn', '-f', 'f32le', '-ac', '1', '-ar', str(SR), 'pipe:1'],
                       input=data, capture_output=True)
    return np.frombuffer(r.stdout[:len(r.stdout) // 4 * 4], np.float32).copy(), r.stderr.decode(errors='ignore')


@functools.lru_cache(maxsize=4)
def _whole(path):
    x, err = _ff(['-i', path])
    if not len(x): raise IOError(f'cannot decode {path}: {err.strip()[:200]}')
    return x


def _blob(b):
    x, err = _ff(['-i', 'pipe:0'], b)
    if len(x) and not (err and b[4:8] == b'ftyp'): return x
    with tempfile.NamedTemporaryFile(suffix='.bin') as f:      # containers that need seeking
        f.write(b); f.flush(); x, err = _ff(['-i', f.name])
    if not len(x): raise IOError(f'cannot decode clip: {err.strip()[:200]}')
    return x


def load(path, offset=None, duration=None, byte_offset=None, byte_length=None):
    if byte_offset is not None or byte_length is not None:
        with open(path, 'rb') as f:
            f.seek(int(byte_offset or 0)); x = _blob(f.read(int(byte_length)) if byte_length else f.read())
    else:
        x = _whole(path)
    a = int(round((offset or 0) * SR)); b = a + int(round(duration * SR)) if duration else len(x)
    return np.ascontiguousarray(x[a:b], np.float32)


def frames(x, win=400, hop=HOP):
    n = max(1, int(np.ceil(len(x) / hop)))
    p = np.pad(x, (win // 2, win + hop))
    idx = np.arange(win)[None] + hop * np.arange(n)[:, None]
    return p[idx]


_sos = {}
def band(x, lo=None, hi=None):
    k = (lo, hi)
    if k not in _sos:
        _sos[k] = butter(4, [lo, hi], 'band', fs=SR, output='sos') if lo and hi else butter(4, lo or hi, 'high' if lo else 'low', fs=SR, output='sos')
    return sosfilt(_sos[k], x)


def db(x, win=400):
    return 10 * np.log10((frames(x, win) ** 2).mean(1) + 1e-10)


def pitch(x, fmin=60, fmax=600):
    """f0 per 10 ms frame from YIN candidates joined by a Viterbi path. Returns (f0 Hz, 0 when unvoiced; periodicity 0..1)."""
    y = band(x, 55, 1500)[::2].astype(np.float64); sr = SR // 2; hop = HOP // 2
    W, tmax, tmin = 240, int(sr / fmin), int(sr / fmax)
    n = max(1, int(np.ceil(len(x) / HOP)))
    F = frames(y, W + tmax, hop)
    F = np.pad(F, ((0, max(0, n - len(F))), (0, 0)))[:n]
    # centre the analysis window on the frame
    sh = (tmax // 2) // hop
    F = np.concatenate([F[sh:], np.repeat(F[-1:], sh, 0)])[:n] if n > sh else F
    K = 4; N = 512; t = np.arange(tmax)
    cand = np.zeros((n, K)); cost = np.full((n, K), 9.0); per = np.zeros(n)
    for s in range(0, n, 512):
        G = F[s:s + 512]; m = len(G)
        r = np.fft.irfft(np.conj(np.fft.rfft(G[:, :W], N)) * np.fft.rfft(G, N), N)[:, :tmax]
        c = np.concatenate([np.zeros((m, 1)), np.cumsum(G ** 2, 1)], 1)
        e0 = c[:, W][:, None]; d = np.maximum(e0 + (c[:, t + W] - c[:, t]) - 2 * r, 0)
        dn = np.ones_like(d); dn[:, 1:] = d[:, 1:] * t[1:] / (np.cumsum(d[:, 1:], 1) + 1e-12)
        loc = np.zeros_like(dn, bool); loc[:, tmin:tmax - 1] = (dn[:, tmin:tmax - 1] < dn[:, tmin - 1:tmax - 2]) & (dn[:, tmin:tmax - 1] <= dn[:, tmin + 1:tmax])
        val = np.where(loc, dn + 0.12 * np.log2(np.maximum(t, 1) / tmin) * 0.5, 9.0)   # mild preference for the shorter period
        idx = np.argsort(val, 1)[:, :K]; rows = np.arange(m)[:, None]
        kk = np.clip(idx, 1, tmax - 2); a, b, cc = dn[rows, kk - 1], dn[rows, kk], dn[rows, kk + 1]
        den = a - 2 * b + cc; off = np.clip(np.where(den > 1e-9, 0.5 * (a - cc) / np.maximum(den, 1e-9), 0), -0.5, 0.5)
        cand[s:s + m] = 12 * np.log2(sr / (kk + off) / 55); cost[s:s + m] = val[rows, idx]
        per[s:s + m] = np.clip(1 - np.where(loc, dn, 9).min(1), 0, 1) * (e0[:, 0] > 1e-8)
    path = _track(cand, cost)
    st = cand[np.arange(n), np.maximum(path, 0)]
    return np.where(path >= 0, 55 * 2 ** (st / 12), 0).astype(np.float32), per.astype(np.float32)


@njit(cache=True)
def _track(cand, cost):
    n, K = cand.shape; U = K
    acc = np.zeros(K + 1); bk = np.zeros((n, K + 1), np.int64); new = np.zeros(K + 1)
    for i in range(n):
        for k in range(K + 1):
            em = 0.55 if k == U else cost[i, k]
            best = 1e18; arg = 0
            for j in range(K + 1):
                if i == 0: tr = 0.0
                elif j == U and k == U: tr = 0.0
                elif j == U or k == U: tr = 0.25
                else: tr = 0.08 * abs(cand[i, k] - cand[i - 1, j])
                v = acc[j] + tr
                if v < best: best = v; arg = j
            new[k] = best + em; bk[i, k] = arg
        acc[:] = new
    out = np.full(n, -1, np.int64); k = np.argmin(acc)
    for i in range(n - 1, -1, -1):
        if k != U: out[i] = k
        k = bk[i, k]
    return out


class Features:
    """10 ms features of one clip."""
    def __init__(self, x):
        self.x = x; self.dur = len(x) / SR
        if len(x) < 800: x = np.pad(x, (0, 800 - len(x)))
        self.e = db(x)                                   # broadband dB
        self.lo = db(band(x, 80, 400))
        self.mid = db(band(x, 400, 2500))                # vowel body
        self.f1 = db(band(x, 500, 1100))                 # openness
        self.f2 = db(band(x, 1600, 3200))                # frontness
        self.hi = db(band(x, 3500, 7800))                # sibilance
        n = len(self.e)
        act = self.e[self.e > -70]
        self.top = float(np.percentile(act, 95)) if len(act) > 3 else -30.0
        self.floor = float(np.percentile(self.e, 5))
        self.mtop = float(np.percentile(self.mid, 95)); self.htop = float(np.percentile(self.hi, 97))
        thr = max(self.top - 32, min(self.floor + 8, self.top - 18))
        self.thr = thr
        sp = (self.e > thr) | (self.hi > max(self.htop - 22, self.top - 45))
        self.speech = maximum_filter1d(sp.astype(np.uint8), 5).astype(bool)
        f0, per = pitch(x)
        f0, per = f0[:n], per[:n]
        voiced = (f0 > 0) & (self.e > self.top - 30)
        self.per = per; self.voiced = voiced
        self.f0 = np.where(voiced, f0, 0).astype(np.float32)
        # loudness 0..1 relative to this clip
        rel = np.clip((self.mid - (self.mtop - 30)) / 30, 0, 1.1)
        self.loud = uniform_filter1d(rel, 3).astype(np.float32)
        self.level = float(10 * np.log10(np.mean(10 ** (self.e[self.e > self.top - 20] / 10)) + 1e-10)) if (self.e > self.top - 20).any() else -60.0

    def span(self, a, t0, t1):
        i = min(len(a) - 1, max(0, int(t0 * 100))); j = max(i + 1, min(len(a), int(np.ceil(t1 * 100))))
        return a[i:j]

    def summary(self):
        sp = self.speech; v = self.f0[self.voiced]
        st = 12 * np.log2(v / 100) if len(v) > 5 else np.array([])
        if len(st):
            med = np.median(st); st = st[np.abs(st - med) < 12]
        act = self.e > self.top - 20
        tilt = float(np.mean((self.f2 - self.lo)[act])) if act.any() else -20
        return dict(level=self.level, f0=float(np.median(st)) if len(st) else None,
                    range=float(np.percentile(st, 90) - np.percentile(st, 10)) if len(st) > 10 else 0.0,
                    voiced=float(self.voiced[act].mean()) if act.any() else 0.0, tilt=tilt,
                    dyn=float(np.std(self.e[act])) if act.any() else 0.0, active=float(sp.mean() * self.dur))
