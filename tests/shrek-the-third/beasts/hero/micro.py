"""Tileable close-up skin relief shared by every hero face.
  python3 tests/shrek-the-third/beasts/hero/micro.py      rewrites assets/beasts/micro.webp
R height of pores and fine creases, G broad unevenness, B speckle."""
import os, sys
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import OUT, sstep, Strokes

N = 512
y, x = np.mgrid[0:N, 0:N] / N


def pnoise(cells, seed=0, cy=None, rot=0.0):
    r = np.random.default_rng(seed); cy = cy or cells
    w = r.standard_normal((N, N)); fy = np.fft.fftfreq(N)[:, None] * N; fx = np.fft.fftfreq(N)[None] * N
    c, s = np.cos(rot), np.sin(rot); u, v = fx * c + fy * s, -fx * s + fy * c
    o = np.real(np.fft.ifft2(np.fft.fft2(w) * np.exp(-(u / cells) ** 2 - (v / cy) ** 2))); return (o - o.mean()) / o.std()


def cells(n, seed):
    r = np.random.default_rng(seed); pts = r.random((n, 2)); t = cKDTree(pts, boxsize=1)
    d, i = t.query(np.stack([x.ravel(), y.ravel()], 1), 2)
    return d.reshape(N, N, 2), r.random(n)[i[:, 0]].reshape(N, N)


def make():
    rng = np.random.default_rng(5)
    # pores of mixed size
    d, rv = cells(1400, 1); rad = 0.004 + 0.006 * rv ** 2
    pore = sstep(rad, rad * 0.2, d[..., 0]) * (0.4 + 0.6 * rv)
    # the crosshatched net of fine furrows between them
    S = Strokes()
    for k in range(900):
        p = rng.random(2) * N; a = (0.6 if k % 2 else 2.3) + rng.normal(0, 0.35); L = rng.uniform(14, 50)
        t = np.linspace(0, 1, 6); bend = rng.normal(0, 0.3)
        ang = a + bend * t; P = p + np.cumsum(np.stack([np.cos(ang), np.sin(ang)], 1) * L / 5, 0)
        S.add(P, 1.1 * np.sin(np.pi * t) + 0.2, rng.uniform(0.4, 1.0))
    fur = S.draw(N, N, True)[..., 0]
    d2, rv2 = cells(500, 2); plate = sstep(0.0, 0.012, d2[..., 1] - d2[..., 0])
    h = 0.75 - 0.55 * pore - 0.22 * fur - 0.10 * (1 - plate) + 0.05 * pnoise(40, 3)
    h = ndimage.gaussian_filter(h, 0.7, mode='wrap')
    broad = 0.5 + 0.16 * (pnoise(5, 4) + 0.6 * pnoise(12, 5) + 0.35 * pnoise(28, 6))
    d3, rv3 = cells(700, 7); spk = 0.5 + 0.14 * pnoise(60, 8) + 0.25 * (rv3 - 0.5) * sstep(0.02, 0.0, d3[..., 0])
    return np.clip(np.stack([h, broad, spk], 2), 0, 1)


if __name__ == '__main__':
    from surf import save_img
    p = save_img(os.path.join(OUT, 'micro.webp'), make(), 90); print(p, os.path.getsize(p))
