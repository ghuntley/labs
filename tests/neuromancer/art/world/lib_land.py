# Cheap scenery for the landscapes flown over in the courses.
import math, random
import numpy as np
from craftlib import *
from kit import family

DEPS = ('craftlib.py',)


def _fir(g, seed, h=14.0, n=5, k=7):
    """Snow-laden fir: drooping, ragged tiers."""
    R = random.Random(seed); g.cyl(Mat('bark', '#605850'), 0, -1, 0, 0.3, h * 0.4, 4, r2=0.2, caps='')
    green = Mat('plain', '#1e2c26', 0.9, x=0.3); snow = Mat('snow', '#c0c8d8', sc=0.6)
    close = lambda q: np.vstack([q, q[:1]])
    for i in range(n):
        t = i / n; y = h * (0.14 + 0.74 * t); r = h * 0.17 * (1 - t * 0.82); step = h * 0.74 / n
        a = np.arange(k) * TAU / k + i * 1.3; rr = r * np.array([R.uniform(0.7, 1.2) * (1.15 if j % 2 else 0.85) for j in range(k)])
        droop = np.array([R.uniform(0, 0.5) * step for _ in range(k)])
        rim = np.c_[np.cos(a) * rr, y - droop, np.sin(a) * rr]
        mid = np.c_[np.cos(a) * rr * 0.62, y + step * 0.55 - droop * 0.3, np.sin(a) * rr * 0.62]; top = np.tile([0, y + step * 1.9, 0], (k, 1))
        g.add(green, outward(grid(np.array([close(rim), close(mid)])), (0, y, 0)))
        g.add(snow, outward(grid(np.array([close(mid), close(top)])), (0, y, 0)))
        if n > 3: g.add(green, outward(grid(np.array([close(rim), close(np.tile([0, y + 0.4, 0], (k, 1)))])), (0, y + 5, 0)))


def _stack(g, seed, r=10.0, h=22.0, n=14, m=9, tex='cliff', c='#8a8a8e'):
    """A sea stack or outcrop of bedded rock, its foot below the origin."""
    R = np.random.default_rng(seed); a = np.linspace(0, TAU, n + 1)[:-1]; t = np.linspace(0, 1, m)
    lobe = 0.75 + 0.35 * np.array([R.uniform() for _ in range(n)]); lobe = (lobe + np.roll(lobe, 1) * 0.5 + np.roll(lobe, -1) * 0.5) / 2
    beds = np.cumsum(R.uniform(0.02, 0.09, m)); lean = R.normal(size=2) * r * 0.25
    P = np.zeros((m + 1, n, 3))
    for i, q in enumerate(t):
        y = -h * 0.4 + q * h * 1.4
        rad = r * lobe * max(0.25, 1.25 - beds[i] * 1.1 - q * 0.35) * (1 + R.uniform(-0.06, 0.06))
        P[i, :, 0] = np.cos(a) * rad + lean[0] * q; P[i, :, 2] = np.sin(a) * rad * 0.8 + lean[1] * q; P[i, :, 1] = y + R.uniform(-0.04, 0.04, n) * h
    P[m] = P[m - 1] * (0.3, 1, 0.3) + (lean[0] * 0.7, h * 0.06, lean[1] * 0.7)
    V = P.reshape(-1, 3); I = []
    for i in range(m):
        for j in range(n):
            p, q = i * n + j, i * n + (j + 1) % n; I += [(p, p + n, q), (q, p + n, q + n)]
    V = np.vstack([V, P[m].mean(0)]); e = len(V) - 1
    I += [(m * n + j, e, m * n + (j + 1) % n) for j in range(n)]
    I = np.array(I); f = np.cross(V[I[:, 1]] - V[I[:, 0]], V[I[:, 2]] - V[I[:, 0]])
    if (f * (V[I].mean(1) - (0, h * 0.2, 0))).sum() < 0: I = I[:, ::-1]
    mesh = soup(V, I, 35)
    g.add(Mat(tex, c, sc=1.5), shade(mesh, lambda P, N: np.clip(0.55 + P[:, 1] / h * 0.6, 0.5, 1.1)))


def _log(g, seed):
    R = random.Random(seed); w = Mat('bark', '#8a8680', sc=1.5)
    pts = [(x, 0.3 + 0.1 * math.sin(x + seed), 0.3 * math.sin(x * 0.7 + seed)) for x in np.linspace(-4, 4, 6)]
    g.tube(w, pts, 0.35, 6)
    for _ in range(3):
        p = A(R.choice(pts[1:-1])); g.rod(w, p, p + (R.uniform(-1, 1), R.uniform(0.2, 1.0), R.uniform(-1.8, 1.8)), 0.15, 4, 0.05)


K = dict(ground=True, lit='p', cell=4, maxpts=40)
family('c_fir', _fir, 1, **K); family('c_fir2', _fir, 2, 10.0, **K); family('c_fir3', _fir, 3, 14.0, 3, 5, **K)
family('c_stack', _stack, 1, aor=6, **K); family('c_stack2', _stack, 2, 12.0, 14.0, aor=6, **K); family('c_stack3', _stack, 3, 7.0, 26.0, aor=6, **K)
family('c_outcrop', _stack, 4, 6.0, 5.0, 10, 5, 'rock', '#9a9aa0', aor=3, **K); family('c_outcrop2', _stack, 5, 5.0, 7.0, 10, 5, 'rock', '#9a9aa0', aor=3, **K)
family('c_log', _log, 1, **K); family('c_log2', _log, 2, **K)
