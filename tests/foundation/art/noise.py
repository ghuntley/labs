# Tileable spectral noise helpers.
import numpy as np
from scipy import ndimage

def spectral(n, beta=2.0, seed=0, lo=1, hi=None, aniso=(1, 1), m=None):
    m = m or n
    rng = np.random.default_rng(seed)
    F = np.fft.rfft2(rng.normal(size=(m, n)).astype(np.float32))
    fy = np.fft.fftfreq(m)[:, None] * m * aniso[1]; fx = np.fft.rfftfreq(n)[None, :] * n * aniso[0]
    f = np.sqrt(fx ** 2 + fy ** 2); f[0, 0] = 1
    amp = f ** (-beta / 2); amp[f < lo] = 0
    if hi: amp[f > hi] = 0
    o = np.fft.irfft2(F * amp, s=(m, n)).astype(np.float32)
    return (o - o.mean()) / o.std()

def norm01(a, lo=0.5, hi=99.5):
    l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / (h - l), 0, 1)
def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def to8(a): return np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8)
def warp(a, dx, dy, mode='grid-wrap'):
    y, x = np.mgrid[0:a.shape[0], 0:a.shape[1]].astype(np.float32)
    return ndimage.map_coordinates(a, [y + dy, x + dx], order=1, mode=mode)
def normal_map(h, s=1.0):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * s; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * s
    n = np.stack([-gx, gy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5
def mix(a, b, t):
    a = np.asarray(a, np.float32); b = np.asarray(b, np.float32)
    return a + (b - a) * (t[..., None] if np.ndim(t) == 2 else t)
def ramp(t, stops):
    xs = [s[0] for s in stops]
    return np.stack([np.interp(t, xs, [s[1][i] for s in stops]) for i in range(3)], -1).astype(np.float32)
