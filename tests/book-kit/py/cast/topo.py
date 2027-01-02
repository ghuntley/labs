"""Render topology shared by every figure: decimated LODs over one vertex set per part."""
import functools
import numpy as np
from .geo import *
from . import gnm, lids
from .model import model


def imp_space(V, imp):
    """Radially magnify around centres so the simplifier keeps more there. imp: [(centre, radius, gain)]."""
    P = V.copy()
    for c, r, g in imp:
        d = V - c; L = np.linalg.norm(d, axis=1) + 1e-9
        P = P + d / L[:, None] * ((g - 1) * r * np.tanh(L / r))[:, None]
    return P


class Topo:
    """src: model vertex per render vertex. L: triangle lists per LOD."""
    def __init__(self, src, uv, L):
        used = np.unique(np.concatenate([t.ravel() for t in L]))
        # vertices of the coarsest LOD first, so low LODs touch a compact prefix
        rank = np.full(len(src), len(L))
        for i in range(len(L) - 1, -1, -1):
            u = np.unique(L[i]); rank[u] = np.maximum(np.where(rank[u] == len(L), -1, rank[u]), i)
        order = used[np.lexsort((src[used], -rank[used]))]
        remap = np.full(len(src), -1); remap[order] = np.arange(len(order))
        self.src, self.uv, self.L = src[order], uv[order], [remap[t] for t in L]


def _make(V, T, UV, counts, lock=None, imp=(), uvw=0.3, lock0=None):
    src, uv, TT = split_uv(T, UV)
    P = imp_space(V, imp)[src]
    lk = np.zeros(len(V), bool) if lock is None else lock
    L = []
    for i, n in enumerate(counts):
        l = lk | lock0 if (i == 0 and lock0 is not None) else lk
        L.append(simplify(P, TT, n, uv, [uvw, uvw], l[src]))
    return Topo(src, uv, L)


HEAD_LODS = [14000, 6000, 2400, 900]
BODY_LODS = [14000, 6000, 2400, 900]
MOUTH_LODS = [2400, 900, 300, 300]


def head_uv(uv): return np.stack([np.interp(uv[..., 0], *gnm._WU), np.interp(uv[..., 1], *gnm._WV)], -1)


@functools.lru_cache(None)
def head():
    """Indices are model (body) vertices."""
    def make():
        b = model(); H = gnm.head(); V = H.V; k = H.faces(H.g('skin'))
        lock = np.zeros(len(V), bool); lock[loops(H.T[k])[0]] = True
        ext = H.g('skin_exterior'); fine = np.zeros(len(V), bool)
        for j in (2, 3): fine |= ext & (np.linalg.norm((V - H.J[j] - [0, 0.002, 0]) * [0.85, 1.1, 1], axis=1) < 0.022)
        fine |= ext & (np.linalg.norm((V - [0, 0.232, 0.128]) * [0.8, 1.3, 1], axis=1) < 0.024)
        t = _make(V, H.T[k], head_uv(H.TUV[k]), HEAD_LODS, lock, [(np.array([0, 0.265, 0.12]), 0.06, 1.8)], lock0=fine)
        t.hsrc = t.src.copy(); t.src = b.hm[t.src]
        return t
    return cached('topo_head1', make)


@functools.lru_cache(None)
def mouth():
    def make():
        b = model(); H = gnm.head(); V = H.V
        k = H.faces(H.g('upper_teeth_and_gums', 'lower_teeth_and_gums')) & (V[:, 2] > 0.08)[H.T].all(1)
        kt = H.faces(H.g('tongue')) & (V[:, 2] > 0.07)[H.T].all(1)
        T = np.concatenate([H.T[k], H.T[kt]])
        uv = np.concatenate([H.TUV[k] * [1, 0.75] + [0, 0.25], H.TUV[kt] * [0.5, 0.25]])
        t = _make(V, T, uv, MOUTH_LODS, uvw=0.2)
        t.hsrc = t.src.copy(); t.src = b.hm[t.src]
        return t
    return cached('topo_mouth1', make)


@functools.lru_cache(None)
def body_uv_box():
    b = model(); k = ~b.B.faces(b.ishead, b.skinT); uv = b.skinUV[k].reshape(-1, 2)
    return uv.min(0), uv.max(0)


def body_uv(uv):
    lo, hi = body_uv_box(); return (uv - lo) / (hi - lo) * 0.99 + 0.005


# island of the left side: source box, destination corner, scale. Right limbs share the left's texels, mirrored.
ATLAS = {'hand': ((0.75, 0.512), (0.01, 0.56), 2.0), 'arm': ((0.754, 0.668), (0.52, 0.56), 1.3), 'leg': ((0.751, 0.13), (0.51, 0.01), 1.3),
         'foot': ((0.755, 0.005), (0.83, 0.30), 1.2)}


@functools.lru_cache(None)
def body_layout():
    """Triangles of the body and their per-corner UVs, repacked so that hands get twice the texels."""
    from . import anatomy
    b = model(); B = b.B; k = ~B.faces(b.ishead, b.skinT); T = b.skinT[k]; U = body_uv(b.skinUV[k])
    src, uv, TT = split_uv(T, U); lab = components(TT, len(src))[TT[:, 0]]; R = anatomy.regions(); out = U.copy()
    kind = {'fingers': 'hand', 'hand': 'hand', 'forearm': 'arm', 'upperArm': 'arm', 'shin': 'leg', 'thigh': 'leg', 'foot': 'foot', 'toes': 'foot'}
    for c in np.unique(lab):
        s = lab == c; r = anatomy.REGIONS[np.bincount(R[T[s][:, 0]]).argmax()]
        if r[:-1] not in kind: continue
        o, d, g = ATLAS[kind[r[:-1]]]; q = U[s].copy()
        if r[-1] == 'R': q[..., 0] = 1.49475 - q[..., 0]
        out[s] = (q - o) * g + d
    return T, out


@functools.lru_cache(None)
def body():
    def make():
        b = model(); B = b.B; T, U = body_layout()
        lock = b.ishead.copy()
        from .skel import wsum, HAND
        # hands are seen up close and the trunk rarely: give each its own share, with the border between them fixed
        hand = (wsum(b.W, HAND['L'] + HAND['R'])[T] > 0.5).all(1)
        src, uv, TT = split_uv(T, U); P = B.V[src]
        border = np.zeros(b.n, bool); border[np.intersect1d(T[hand], T[~hand])] = True
        lock = (lock | border)[src]; L = []
        for n, share in zip(BODY_LODS, (0.45, 0.55, 0.45, 0.3)):
            k = int(n * share)
            L.append(np.concatenate([simplify(P, TT[hand], k, uv, [0.3, 0.3], lock), simplify(P, TT[~hand], n - k, uv, [0.3, 0.3], lock)]))
        return Topo(src, uv, L)
    return cached('topo_body3', make)
