"""Render topology shared by every head: three levels of detail over one vertex set."""
import functools
import numpy as np
from geo import *
import gnmh


def imp_space(V, imp):
    P = V.copy()
    for c, r, g in imp:
        d = V - c; L = np.linalg.norm(d, axis=1) + 1e-9
        f = L + (g - 1) * r * np.tanh(L / r)
        P = P + d / L[:, None] * (f - L)[:, None]
    return P


class Part:
    """src[i]: source vertex of render vertex i. vid: unique source vertices. loc[i]: index into vid."""
    def __init__(self, src, uv, L):
        used = np.unique(np.concatenate([t.ravel() for t in L]))
        remap = np.full(len(src), -1); remap[used] = np.arange(len(used))
        self.src = src[used]; self.uv = uv[used]; self.L = [remap[t] for t in L]
        self.vid, self.loc = np.unique(self.src, return_inverse=True)

    def wtris(self, i=0): return self.src[self.L[i]]


@functools.lru_cache(None)
def head_topo():
    def make():
        H = gnmh.head(); V = H.V; k = H.faces(H.g('skin'))
        src, uv, T = split_uv(H.T[k], gnmh.head_uv())
        lock = np.zeros(len(V), bool); lock[loops(H.T[k])[0]] = True
        fine = lock.copy(); ext = H.g('skin_exterior')
        for j in (2, 3): fine |= ext & (np.linalg.norm((V - H.J[j] - [0, 0.002, 0]) * [0.85, 1.1, 1], axis=1) < 0.019)
        fine |= ext & (np.linalg.norm((V - [0, 0.232, 0.128]) * [0.8, 1.3, 1], axis=1) < 0.021)
        P = imp_space(V, [(np.array([0, 0.265, 0.12]), 0.06, 1.8)])[src]
        L0 = simplify(P, T, 10000, uv, [0.3, 0.3], fine[src])
        # lower levels keep to the vertices of the first, which carry the normals
        L1 = simplify(P, L0, 3800, uv, [0.5, 0.5], lock[src])
        return Part(src, uv, [L0, L1, simplify(P, L1, 1200, uv, [0.5, 0.5], lock[src])])
    return cached('headtopo3', make)


def mouth_src():
    H = gnmh.head(); k = H.faces(H.g('upper_teeth_and_gums', 'lower_teeth_and_gums')); kt = H.faces(H.g('tongue'))
    return np.concatenate([H.T[k], H.T[kt]]), np.concatenate([H.TUV[k] * [1, 0.75] + [0, 0.25], H.TUV[kt] * [0.5, 0.25]]), k.sum()


@functools.lru_cache(None)
def mouth_topo():
    def make():
        H = gnmh.head(); V = H.V; T, uv, nk = mouth_src()
        keep = np.r_[(V[:, 2] > 0.085)[T[:nk]].all(1), (V[:, 2] > 0.07)[T[nk:]].all(1)]
        src, uv, TT = split_uv(T[keep], uv[keep])
        L0 = simplify(V[src], TT, 1500, uv, [0.2, 0.2])
        return Part(src, uv, [L0, simplify(V[src], L0, 600, uv, [0.2, 0.2])])
    return cached('mouthtopo3', make)
