# Tileable noise generation in the frequency domain.
import numpy as np
from PIL import Image
from scipy import ndimage

def spectral(n, beta=2.0, seed=0, lo=1, hi=None, aniso=(1, 1)):
    rng = np.random.default_rng(seed)
    w = rng.normal(size=(n, n))
    F = np.fft.fft2(w)
    fy = np.fft.fftfreq(n)[:, None] * n * aniso[1]; fx = np.fft.fftfreq(n)[None, :] * n * aniso[0]
    f = np.sqrt(fx ** 2 + fy ** 2); f[0, 0] = 1
    amp = f ** (-beta / 2); amp[f < lo] = 0
    if hi: amp[f > hi] = 0
    amp[0, 0] = 0
    o = np.real(np.fft.ifft2(F * amp))
    return (o - o.mean()) / o.std()

def worley(n, cells, seed=0, jitter=1.0):
    rng = np.random.default_rng(seed)
    pts = (np.stack(np.meshgrid(np.arange(cells), np.arange(cells)), -1) + 0.5 + (rng.random((cells, cells, 2)) - 0.5) * jitter) / cells
    y, x = (np.mgrid[0:n, 0:n] + 0.5) / n
    ci, cj = (x * cells).astype(int), (y * cells).astype(int)
    d1 = np.full((n, n), 9.); d2 = d1.copy(); idm = np.zeros((n, n), int)
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            i, j = (ci + di) % cells, (cj + dj) % cells
            p = pts[j, i]
            dx = p[..., 0] - x; dy = p[..., 1] - y
            dx -= np.round(dx); dy -= np.round(dy)
            d = np.sqrt(dx * dx + dy * dy) * cells
            closer = d < d1
            d2 = np.where(closer, d1, np.minimum(d2, d)); idm = np.where(closer, j * cells + i, idm); d1 = np.where(closer, d, d1)
    return d1, d2, idm

def norm01(a, lo=0.5, hi=99.5):
    l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / (h - l), 0, 1)

def warp(a, dx, dy):
    n = a.shape[0]; y, x = np.mgrid[0:n, 0:n].astype(float)
    return ndimage.map_coordinates(a, [y + dy, x + dx], order=1, mode='grid-wrap')

def to8(a): return np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8)

def normal_map(h, s=1.0):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * s; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * s
    # image rows run downward; with flipY the +v axis points up the image
    n = np.stack([-gx, gy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5

if __name__ == '__main__':
    import sys
    n = 512
    r = norm01(spectral(n, 2.6, 1, lo=2))
    g = norm01(spectral(n, 1.8, 2, lo=6))
    d1, d2, _ = worley(n, 16, 3)
    b = norm01(1 - d1 + 0.25 * spectral(n, 2, 4, lo=8))
    Image.fromarray(to8(np.stack([r, g, b], -1))).save(sys.argv[1] + '/noise.webp', quality=90, method=6)
