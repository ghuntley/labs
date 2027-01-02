"""Generates the shared tiling textures of the renderer into games/gravitys-rainbow/assets/gfx/.
    python tests/gravitys-rainbow/art/gfx/textures.py
noise:  R broad fbm, G medium fbm, B fine grain            (each equalised to 0..1)
grime:  R smudges, G chipped breakup, B streaks along v
waves:  RG slope of a wind-driven water surface, B height
detail: R moss clumps, G foam lace, B scratches and scuffs
"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'pipe'))
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from common import ASSETS, save_img, rnd

OUT = os.path.join(ASSETS, 'gfx')


def spectral(n, seed, lo, hi, slope=1.0, aniso=(1, 1)):
    R = rnd(seed); f = np.fft.fftfreq(n) * n; fy, fx = np.meshgrid(f * aniso[1], f * aniso[0], indexing='ij'); r = np.hypot(fx, fy)
    amp = np.where((r >= lo) & (r <= hi), 1 / np.maximum(r, 1) ** slope, 0)
    return np.fft.ifft2(np.fft.fft2(R.normal(size=(n, n))) * amp).real


def eq(a):
    """Rank-equalise so that thresholds mean coverage."""
    o = np.argsort(a, axis=None); r = np.empty(a.size); r[o] = np.linspace(0, 1, a.size); return r.reshape(a.shape)


def worley(n, k, seed):
    R = rnd(seed); p = R.random((k, 2)); t = np.concatenate([p + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    y, x = (np.mgrid[0:n, 0:n] + 0.5) / n; d, _ = cKDTree(t).query(np.c_[x.ravel(), y.ravel()], k=2)
    return d[:, 0].reshape(n, n) * np.sqrt(k), (d[:, 1] - d[:, 0]).reshape(n, n) * np.sqrt(k)


def warp(a, k, seed):
    n = a.shape[0]; y, x = np.mgrid[0:n, 0:n].astype(float)
    dx, dy = spectral(n, seed + 'x', 2, 12), spectral(n, seed + 'y', 2, 12)
    return ndimage.map_coordinates(a, [y + dy / dy.std() * k, x + dx / dx.std() * k], order=1, mode='grid-wrap')


def main():
    n = 512
    save_img(np.dstack([eq(spectral(n, 'a', 2, 64, 1.6)), eq(spectral(n, 'b', 6, 160, 1.3)), eq(spectral(n, 'c', 24, 256, 0.9))]), f'{OUT}/noise.webp', 90)

    smudge = eq(warp(spectral(n, 's', 3, 80, 1.4), 18, 's') + 0.25 * spectral(n, 's2', 40, 200, 1) * 3)
    w1, w2 = worley(n, 220, 'w'); chip = eq(warp(w1, 10, 'w') * 0.8 + eq(spectral(n, 'ch', 8, 200, 1.1)) * 1.2)
    streak = eq(spectral(n, 'st', 4, 200, 1.0, aniso=(1, 9)) + 0.6 * spectral(n, 'st2', 2, 20, 1.0) / 3)
    save_img(np.dstack([smudge, chip, streak]), f'{OUT}/grime.webp', 88)

    # water: a Phillips-like spectrum with a preferred wind direction
    R = rnd('waves'); f = np.fft.fftfreq(n) * n; fy, fx = np.meshgrid(f, f, indexing='ij'); k = np.hypot(fx, fy) + 1e-6
    L = 5.0; wind = (fx * 0.8 + fy * 0.6) / k
    P = np.exp(-(L / k) ** 2) / k ** 4 * (0.25 + 0.75 * np.abs(wind) ** 2) * np.exp(-(k / 110) ** 2)
    h = np.fft.ifft2((R.normal(size=(n, n)) + 1j * R.normal(size=(n, n))) * np.sqrt(P)).real
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2; s = 2.6 * np.sqrt((gx ** 2 + gy ** 2).mean() / 2)
    save_img(np.dstack([0.5 - 0.5 * gx / s, 0.5 - 0.5 * gy / s, np.clip(0.5 + h / h.std() * 0.2, 0, 1)]), f'{OUT}/waves.webp', 92)

    m1, _ = worley(n, 900, 'm'); m2, _ = worley(n, 120, 'm2')
    moss = eq(-m1 * 0.6 - m2 * 0.5 + eq(spectral(n, 'mo', 10, 256, 1.0)) * 0.8)
    _, e1 = worley(n, 160, 'f1'); _, e2 = worley(n, 700, 'f2')
    foam = eq(warp(np.exp(-e1 * 5) + 0.6 * np.exp(-e2 * 4), 8, 'f') + 0.5 * eq(spectral(n, 'fo', 6, 120, 1.2)))
    sc = np.zeros((n * 3, n * 3), np.float32); R = rnd('sc')
    for _ in range(260):
        c = R.uniform(n, 2 * n, 2); a = R.normal(0.6, 0.5) if R.random() < 0.7 else R.uniform(0, 3.14); l = R.uniform(15, 120); v = R.uniform(0.3, 1)
        d = np.array([np.cos(a), np.sin(a)]) * l / 2
        for i in (-n, 0, n):
            for j in (-n, 0, n):
                o = np.array([i, j]); cv2.line(sc, tuple((c - d + o).astype(int)), tuple((c + d + o).astype(int)), float(v), 1, cv2.LINE_AA)
    sc = sc[n:2 * n, n:2 * n]; scuff = np.clip(sc + 0.35 * np.clip(eq(spectral(n, 'sf', 6, 100, 1.2)) * 2 - 1, 0, 1), 0, 1)
    save_img(np.dstack([moss, foam, scuff]), f'{OUT}/detail.webp', 88)


if __name__ == '__main__': main()
