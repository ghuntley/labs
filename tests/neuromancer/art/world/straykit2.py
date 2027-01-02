# More set-building helpers for Villa Straylight and the beach.
import math, random
import numpy as np
from tk import *
from straykit import *
import strayart2 as sa2
import strayart3 as sa3
import strayart4 as sa4

PAINTINGS = [f'sl_painting{i}' for i in range(6)]


def turned(m, d):
    """Turn a mesh so that it faces direction d (or f(P) -> directions)."""
    D = d(m.P) if callable(d) else A(d)
    return m if (m.N * D).sum() >= 0 else m.flip()


def salon(s, x0, x1, y0, y1, z=0.0, k=(1.0, 1.8)):
    """Gilt-framed paintings hung edge to edge on the current wall."""
    R = s.R; x = x0
    while x < x1 - 0.5:
        f = R.uniform(*k); w = 0.66 * f
        if x + w > x1: break
        y = y0
        while y < y1 - 0.5:
            g = f * R.uniform(0.8, 1.0); h = 0.77 * g
            if y + h > y1: break
            s.put(R.choice(PAINTINGS), x + w / 2, y + h / 2, z, 0, g, rz=R.uniform(-0.03, 0.03)); y += h + R.uniform(0.08, 0.2)
        x += w + R.uniform(0.08, 0.25)


class Rugs:
    """Carpets laid over one another at random."""
    def __init__(s_, s, cols=('#c8b8a8', '#a89888', '#b0a0a0', '#988c80')): s_.s, s_.k, s_.cols = s, 0, cols
    def __call__(s_, x, z, w, d, ry=None, n=None):
        s = s_.s; R = s.R; s_.k += 1; y = 0.008 + (s_.k % 8) * 0.005
        ry = R.uniform(-0.35, 0.35) + R.choice([0, PI / 2]) if ry is None else ry
        m = art.M(n or f'rug{R.randrange(4)}', R.choice(s_.cols), mode='cloth')
        with s.at(x, y, z, ry):
            s.add(m, quad((-w / 2, 0, d / 2), (w, 0, 0), (0, 0, -d), 2, 2, uv=(0, 0, 1, 1)))
            s.box(cloth('#2a201c'), -w / 2, -0.05, -d / 2, w / 2, -0.001, d / 2, 0, skip='yY')


def cove(s, mat, x0, x1, H, r=1.4, n=8, wob=0.0):
    """A broad curved haunch between the current wall and the ceiling."""
    nx = max(2, int((x1 - x0) / 1.0)) if wob else 1
    a, x = np.meshgrid(np.linspace(0, PI / 2, n + 1), np.linspace(x0, x1, nx + 1))
    rr = r * (1 + wob * (noise2(x * 0.3 + s.M[0, 3], x * 0 + s.M[2, 3], 3) - 0.5) * 2)
    P = np.stack([x, H - rr + rr * np.sin(a), rr - rr * np.cos(a)], -1)
    s.add(mat, turned(grid(P), (0, -1, 1)), lit='lm')
