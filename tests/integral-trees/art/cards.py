"""Trees and undergrowth: recursive branching dressed with the cards rendered by foliage.py."""
import math
import numpy as np
from geo import norm, hexc

T = {n: i for i, n in enumerate(['cotton', 'cotton2', 'dry', 'dry2', 'lush', 'bloom', 'bloom2', 'teal', 'fern', 'yfern', 'hair', 'weed', 'crop', 'twigs', 'frond', 'pods'])}
UP = np.array([0, 1., 0])


def tile_uv(i):
    if isinstance(i, str): i = T[i]
    u, v = (i % 4) / 4, 1 - (i // 4 + 1) / 4
    return (u + 0.003, v + 0.003, u + 0.247, v + 0.247)


class Cards:
    def __init__(s): s.V, s.T, s.U, s.N, s.C = [], [], [], [], []
    def add(s, V, tile, N, C, flip=False):
        u0, v0, u1, v1 = tile_uv(tile)
        if flip: u0, u1 = u1, u0
        k = len(s.V); s.V += list(V); s.T += [[k, k + 1, k + 2], [k, k + 2, k + 3]]; s.U += [[u0, v0], [u1, v0], [u1, v1], [u0, v1]]
        s.N += list(np.broadcast_to(N, (4, 3))); s.C += list(np.broadcast_to(C, (4, 3)))
    def strip(s, rows, tile, N, C):
        """rows: [(left, right)] from root to tip."""
        u0, v0, u1, v1 = tile_uv(tile); k = len(s.V); n = len(rows)
        for i, (a, b) in enumerate(rows):
            v = v0 + (v1 - v0) * i / (n - 1); s.V += [a, b]; s.U += [[u0, v], [u1, v]]; s.N += [N[i], N[i]]; s.C += [C[i], C[i]]
            if i: j = k + i * 2; s.T += [[j - 2, j - 1, j + 1], [j - 2, j + 1, j]]
    def emit(s, m):
        if s.V: m.raw((np.array(s.V), np.array(s.T), np.array(s.U)), 'leaf', uv='keep', nrm=np.array(s.N), cols=np.clip(np.array(s.C), 0, 1))


def spray(c, r, root, out, L, tile, shade=1.0, col=(1, 1, 1), bend=0.35, n=3, wide=1.0):
    """A spray that leaves the surface at `root` and arches over, so that it holds its shape from any side."""
    out = norm(np.asarray(out, float)); side = norm(np.cross(out, r.normal(size=3))); lean = np.cross(side, out)
    rows, N, C = [], [], []
    g = shade * r.uniform(0.88, 1.08); tint = np.asarray(col) * g * r.uniform(0.95, 1.05, 3)
    for i in range(n + 1):
        t = i / n; p = root + out * L * (t - bend * 0.5 * t * t) + lean * L * bend * t * t
        w = L * 0.5 * wide; rows.append((p - side * w, p + side * w))
        N.append(norm(out + lean * (t - 0.3) * 0.8)); C.append(tint * (0.55 + 0.5 * t))
    c.strip(rows, tile, N, C)


def grow(r, p, d, L, n=5, pull=0.2, wob=0.12):
    pts = [np.asarray(p, float)]; d = norm(np.asarray(d, float))
    for _ in range(n):
        d = norm(d + UP * pull / n * 2 + r.normal(0, wob, 3)); pts.append(pts[-1] + d * L / n)
    return np.array(pts)


def along(pts, t):
    x = min(t, 0.999) * (len(pts) - 1); i = int(x); return pts[i] + (pts[i + 1] - pts[i]) * (x - i), norm(pts[i + 1] - pts[i])


def clump(c, r, p, out, size, tile, shade, col, k=2):
    """Crossed cards of leaves around p, lit as part of one rounded crown."""
    for j in range(k):
        f = norm(out * 0.8 + r.normal(0, 0.9, 3)); a = norm(np.cross(f, r.normal(0, 1, 3))); b = np.cross(f, a); s = size * r.uniform(0.8, 1.2) / 2
        q = p + r.normal(0, s * 0.25, 3); V = [q - a * s - b * s, q + a * s - b * s, q + a * s + b * s, q - a * s + b * s]
        N = [norm(out + (v - q) / s * 0.45) for v in V]
        g = shade * r.uniform(0.85, 1.1); c.add(V, tile, N, np.asarray(col) * g * r.uniform(0.95, 1.05, 3), r.random() < 0.5)

