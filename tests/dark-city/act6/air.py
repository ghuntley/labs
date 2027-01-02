"""Bakes the vapour, cloud and nebula of the opening.
   python3 air.py [puffs noise nebula]
puffs: eight volumes of vapour, each lit from six sides and seen from the front.
  The top half holds light from the right, from above and from the front; the bottom half light from the left,
  from below, and coverage."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from common import *


def worley3(n, cells, seed):
    r = np.random.default_rng(seed)
    g = np.stack(np.meshgrid(*[range(cells)] * 3, indexing='ij'), -1).reshape(-1, 3)
    pts = (g + r.random(g.shape)) / cells
    c = (np.stack(np.mgrid[0:n, 0:n, 0:n], -1).reshape(-1, 3) + .5) / n
    d, _ = cKDTree(pts, boxsize=1).query(c, workers=-1)
    return (d * cells).reshape(n, n, n).astype(np.float32)


def puffs():
    N, S = 112, 256; sh = (N, N, N)
    w = [1 - np.clip(worley3(N, c, 20 + c) / 1.1, 0, 1) for c in (3, 6, 12, 20)]
    billow = norm(w[0] * .5 + w[1] * .3 + w[2] * .14 + w[3] * .06)
    fb = spectral(sh, 1.5, 31, 2); fine = spectral(sh, 1.1, 32, 10)
    wp = [(spectral(sh, 1.9, 40 + i, 2) - .5) * 4 for i in range(3)]
    g = np.stack(np.mgrid[0:N, 0:N, 0:N].astype(np.float32)); P = (g + .5) / N * 2 - 1   # y down, x, depth
    A = np.zeros((2 * S, 4 * S, 3), np.float32); B = A.copy()
    r = np.random.default_rng(17)
    # kind: 0-3 billowing cloud, 4-5 softer steam, 6-7 torn wisps
    for i in range(8):
        off = tuple(int(x) for x in r.integers(0, N, 3))
        roll = lambda a, k=0: np.roll(a, tuple((s + k * 23) % N for s in off), (0, 1, 2))
        kind = 0 if i < 4 else 1 if i < 6 else 2
        amt = (5, 8, 12)[kind]
        Q = g + np.stack([roll(wp[k], k) for k in range(3)]) * amt
        bl = nd.map_coordinates(roll(billow, 1), Q, order=1, mode='grid-wrap')
        fn = nd.map_coordinates(roll(fb, 2), Q, order=1, mode='grid-wrap')
        base = np.full(sh, -9., np.float32)
        for k in range(12):
            c = r.normal(0, 1, 3); c = c / np.linalg.norm(c) * r.uniform(.25, .5) if k else np.zeros(3)
            if kind == 0: c[0] *= .7
            rad = r.uniform(.2, .36) if k else .5
            d = rad - np.sqrt(((P - c[:, None, None, None]) ** 2).sum(0))
            base = d if k == 0 else np.logaddexp(base * 10, d * 10) / 10
        edge = ss(.97, .7, np.sqrt((P ** 2).sum(0)))
        if kind == 0: d = np.clip((base + (bl - .55) * .7 + (fn - .5) * .3 + (roll(fine, 3) - .5) * .08) / (.12 + .04 * i), 0, 1) * .16
        elif kind == 1: d = np.clip((base + (bl - .5) * .5 + (fn - .5) * .7) / .3, 0, 1) ** 1.3 * .09
        else: d = np.clip((base + (fn - .5) * 1.2 + (bl - .5) * .3) * 1.8, 0, 1) ** 1.6 * .06
        if kind: d = nd.gaussian_filter(d, 1.0)
        d = d * edge

        def trans(axis, rev, k=1.):
            v = np.flip(d, axis) if rev else d; t = np.exp(-np.cumsum(v, axis) * k * .7)
            return np.flip(t, axis) if rev else t
        T = np.exp(-np.cumsum(d, 2)); T = np.concatenate([np.ones((N, N, 1)), T[:, :, :-1]], 2)
        alpha = 1 - np.exp(-d.sum(2)); wgt = T * (1 - np.exp(-d))

        def lit(axis, rev):
            t = trans(axis, rev) * .7 + trans(axis, rev, .25) * .3
            return (wgt * t).sum(2) / np.maximum(wgt.sum(2), 1e-5)
        m = alpha > .02
        up = lambda a: np.clip(nd.zoom(a, S / N, order=3), 0, 1)
        ch = [up(nd.gaussian_filter(bleed(lit(a, v), m), .6)) for a, v in ((1, True), (0, False), (2, False), (1, False), (0, True))]
        al = up(alpha); det = spectral(S, 2.0, 200 + i, 4, 48)
        al = np.clip(al * (.9 + .2 * det) - (1 - al) * .06 * det, 0, 1)
        yy, xx = (np.mgrid[0:S, 0:S] + .5) / S * 2 - 1; al *= ss(1, .85, np.hypot(xx, yy))
        y0, x0 = (i // 4) * S, (i % 4) * S
        A[y0:y0 + S, x0:x0 + S] = np.stack(ch[:3], -1); B[y0:y0 + S, x0:x0 + S] = np.stack([ch[3], ch[4], al], -1)
    save('puffs', np.concatenate([A, B], 0), 90)


def noise():
    """r broad cloud, g finer, b billows. Tiles."""
    n = 512
    a = spectral(n, 1.7, 1, 2); b = spectral(n, 1.4, 2, 6)
    r = np.random.default_rng(3); y, x = (np.mgrid[0:n, 0:n] + .5) / n; q = np.c_[y.ravel(), x.ravel()]
    c = sum((1 - np.clip(cKDTree(r.random((k * k, 2)), boxsize=1).query(q)[0].reshape(n, n) * k, 0, 1)) * w for k, w in ((6, .55), (12, .3), (24, .15)))
    dx, dy = (spectral(n, 1.8, 4, 2) - .5) * 60, (spectral(n, 1.8, 5, 2) - .5) * 60
    save('noise', np.stack([a, b, norm(warp(c, dx, dy))], -1), 92)


def nebula():
    """A ragged band of blue vapour dusted with sparks."""
    h, w = 512, 1024; sh = (h, w)
    sp_ = lambda beta, seed, fmin: spectral(1024, beta, seed, fmin)[:h]
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); u = x / w * 2 - 1; v = y / h * 2 - 1
    dx, dy = (sp_(1.9, 11, 2) - .5) * 140, (sp_(1.9, 12, 2) - .5) * 140
    a = norm(warp(sp_(1.7, 13, 4), dx, dy)); b = norm(warp(sp_(1.4, 14, 10), dx * .5, dy * .5))
    ridge = norm(1 - np.abs(warp(sp_(1.6, 15, 6), dx, dy) - .5) * 2)
    dust = norm(warp(sp_(1.6, 16, 6), -dy, dx))
    band = 1 - np.hypot(u * 1.05, (v + u * .25 + (a - .5) * .5) * 1.3)
    body = ss(.4, 1.05, a * .8 + band * .75 - .2 + (b - .5) * .45) * (1 - ss(.5, .85, dust) * .6)
    fil = ss(.55, 1.05, ridge * .6 + b * .5) * body
    col = body[..., None] * np.array([.02, .12, .5]) + fil[..., None] * np.array([.06, .28, .8]) + (fil ** 3)[..., None] * np.array([.3, .5, .8])
    r = np.random.default_rng(5); sp = np.zeros(sh, np.float32)
    k = r.random(sh) < .012 * body ** 1.5; sp[k] = r.random(k.sum()) ** 3 * 3
    sp = nd.gaussian_filter(sp, .8) * 4
    col = col + sp[..., None] * np.array([.7, .85, 1.])
    col *= (ss(1, .85, np.abs(u)) * ss(1, .85, np.abs(v)))[..., None]
    save('nebula', np.clip(col, 0, 1) ** (1 / 2.2), 88)


if __name__ == '__main__':
    for n in sys.argv[1:] or ['puffs', 'noise', 'nebula']: globals()[n]()
