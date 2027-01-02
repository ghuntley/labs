"""Geometry helpers for plants and rocks."""
import math
import numpy as np


def nrm(v):
    v = np.asarray(v, np.float64)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def perp(d):
    d = nrm(d); a = np.array([0, 1.0, 0]) if abs(d[1]) < 0.95 else np.array([1.0, 0, 0])
    return nrm(np.cross(d, a))


def rot(v, axis, ang):
    """Rodrigues rotation of v about axis."""
    axis = nrm(axis); v = np.asarray(v, float); c, s = math.cos(ang), math.sin(ang)
    return v * c + np.cross(axis, v) * s + axis * np.dot(axis, v) * (1 - c)


def rand_unit(r, n=None):
    v = r.normal(size=3 if n is None else (n, 3)); return nrm(v)


def grid_idx(rows, cols, wrap=False):
    i, j = np.meshgrid(np.arange(rows - 1), np.arange(cols if wrap else cols - 1), indexing='ij')
    a = i * cols + j; b = i * cols + (j + 1) % cols; c = a + cols; d = b + cols
    return np.stack([a, c, b, b, c, d], -1).reshape(-1, 3)


class Builder:
    """Accumulates vertices with a fixed attribute set."""
    ATTR = dict(pos=3, nrm=3, uv=2, col=3, wind=4, ao=1, ex=2)

    def __init__(self):
        self.d = {k: [] for k in self.ATTR}; self.I = []; self.n = 0

    def add(self, pos, idx, nrm=None, uv=(0, 0), col=(1, 1, 1), wind=(0, 0, 0, 0), ao=1.0, ex=(0, 0)):
        pos = np.asarray(pos, np.float64).reshape(-1, 3); n = len(pos)
        vals = dict(pos=pos, nrm=nrm if nrm is not None else (0, 1, 0), uv=uv, col=col, wind=wind, ao=ao, ex=ex)
        for k, w in self.ATTR.items():
            self.d[k].append(np.broadcast_to(np.asarray(vals[k], np.float64).reshape(-1, w) if np.size(vals[k]) != w else np.asarray(vals[k], float).reshape(1, w), (n, w)).copy())
        self.I.append(np.asarray(idx, np.int64).reshape(-1, 3) + self.n); self.n += n
        return self

    def arrays(self):
        if not self.n: return None
        o = {k: np.concatenate(v) for k, v in self.d.items()}; o['idx'] = np.concatenate(self.I); return o

    @property
    def tris(self): return sum(len(i) for i in self.I)


def frames(P):
    """Parallel-transport frames along a polyline."""
    T = nrm(np.gradient(P, axis=0)) if len(P) > 2 else np.repeat(nrm(P[1] - P[0])[None], 2, 0)
    N = np.zeros_like(P); n = perp(T[0])
    for i in range(len(P)):
        n = n - T[i] * np.dot(n, T[i]); l = np.linalg.norm(n)
        n = n / l if l > 1e-6 else perp(T[i]); N[i] = n
    return T, N, np.cross(T, N)


def tube(P, R, sides, uv_scale=1.0, lobes=None, v0=0.0, cap=False):
    """Tube along polyline P with radii R. Returns pos, nrm, uv, idx, ring parameter t (0..1)."""
    P = np.asarray(P, float); R = np.asarray(R, float)
    T, N, B = frames(P)
    a = np.linspace(0, 2 * np.pi, sides + 1)
    D = np.cos(a)[None, :, None] * N[:, None] + np.sin(a)[None, :, None] * B[:, None]
    rr = R[:, None] * np.ones(sides + 1)[None]
    if lobes is not None: rr = rr * lobes(a, np.linspace(0, 1, len(P)))
    pos = P[:, None] + D * rr[..., None]
    seg = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))])
    circ = max(1, round(2 * np.pi * R.max() / uv_scale))
    uv = np.stack(np.broadcast_arrays((a / (2 * np.pi) * circ)[None], (-seg / uv_scale + v0)[:, None]), -1)
    idx = grid_idx(len(P), sides + 1)
    idx = idx[:, [0, 2, 1]]
    t = np.repeat(np.linspace(0, 1, len(P)), sides + 1)
    return pos.reshape(-1, 3), D.reshape(-1, 3), uv.reshape(-1, 2), idx, t


def card(o, ax, side, length, width, rect, bend=0.0, fold=0.0, segs=2, across=1, twist=0.0, droop=None):
    """A bent card growing from o along ax. rect = (u0, v0, u1, v1) with the stem at the bottom (v1).
    bend curls the tip toward -normal (fraction of length); fold lifts the edges."""
    ax = nrm(ax); side = nrm(side - ax * np.dot(side, ax)); up = np.cross(side, ax)
    ts = np.linspace(0, 1, segs + 1); ss = np.linspace(-1, 1, across + 1)
    pos, nn, uv = [], [], []
    for t in ts:
        c = o + ax * length * t - up * bend * length * t * t
        if droop is not None: c = c + droop * length * t * t
        sd = rot(side, ax, twist * t) if twist else side; u2 = np.cross(sd, ax)
        tang = nrm(ax - up * 2 * bend * t)
        for s in ss:
            pos.append(c + sd * s * width / 2 + u2 * fold * abs(s) * width / 2)
            nn.append(nrm(np.cross(sd, tang) - sd * s * fold))
            uv.append((rect[0] + (s * 0.5 + 0.5) * (rect[2] - rect[0]), rect[3] + (rect[1] - rect[3]) * t))
    idx = grid_idx(segs + 1, across + 1)[:, [0, 2, 1]]
    return np.array(pos), np.array(nn), np.array(uv), idx, np.repeat(ts, across + 1)
