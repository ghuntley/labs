"""Shared render topology for heads and bodies: decimated LODs over one vertex set."""
import functools
import numpy as np
from geo import *
import model, lids


def lods(V, src, uv, T, counts, lock=None, imp=None, uvw=0.3):
    """Simplify in render-vertex space. `imp` per source vertex >1 keeps more detail there."""
    P = V[src].copy()
    lk = None if lock is None else lock[src]
    out = []
    for n in counts:
        if imp is not None:
            # inflate important regions so the simplifier values them more
            out.append(simplify(imp_space(V, imp)[src], T, n, uv, [uvw, uvw], lk))
        else:
            out.append(simplify(P, T, n, uv, [uvw, uvw], lk))
    return out


def imp_space(V, imp):
    """Radially magnify around weighted centres. imp: list of (centre, radius, gain)."""
    P = V.copy()
    for c, r, g in imp:
        d = V - c; L = np.linalg.norm(d, axis=1) + 1e-9
        # monotone radial remap f(L) = L + (g-1)*r*tanh(L/r)
        f = L + (g - 1) * r * np.tanh(L / r)
        P = P + d / L[:, None] * (f - L)[:, None]
    return P


class Part:
    """A render mesh over a subset of source vertices."""
    def __init__(self, src, uv, L):
        used = np.unique(np.concatenate([t.ravel() for t in L]))
        # order render vertices so that the first occurrence of each source vertex comes first
        s = src[used]
        _, first = np.unique(s, return_index=True)
        isfirst = np.zeros(len(used), bool); isfirst[first] = True
        order = np.concatenate([used[isfirst], used[~isfirst]])
        remap = np.full(len(src), -1); remap[order] = np.arange(len(order))
        self.vid = src[used[isfirst]]            # unique source vertices
        self.nv = len(self.vid)
        loc = {v: i for i, v in enumerate(self.vid)}
        self.src = np.array([loc[v] for v in src[order]])  # render vertex -> local vertex
        self.uv = uv[order]
        self.L = [remap[t] for t in L]
        self.loc = loc

    def wtris(self, i=0): return self.src[self.L[i]]




def chain(V, src, uv, T, counts, lock=None, imp=None, uvw=0.3):
    """Each coarser LOD is simplified from the one before, so it only uses vertices the finer one has."""
    P = (imp_space(V, imp) if imp else V)[src]; lk = None if lock is None else lock[src]
    out = []
    for i, n in enumerate(counts):
        T = simplify(P, T, n, uv, [uvw, uvw], lk if i == 0 else None); out.append(T)
    return out


@functools.lru_cache(None)
def head_topo():
    def make():
        H = model.head(); V = H.V; k = H.faces(H.g('skin'))
        src, uv, T = split_uv(H.T[k], model.head_uv())
        lock = np.zeros(len(V), bool); lock[loops(H.T[k])[0]] = True
        ext = H.g('skin_exterior')
        for j in (2, 3): lock |= ext & (np.linalg.norm((V - H.J[j] - [0, 0.002, 0]) * [0.85, 1.1, 1], axis=1) < 0.022)
        lock |= ext & (np.linalg.norm((V - [0, 0.232, 0.128]) * [0.8, 1.3, 1], axis=1) < 0.025)
        return Part(src, uv, chain(V, src, uv, T, [13000, 4500, 1400], lock, [(np.array([0, 0.265, 0.12]), 0.06, 1.8)]))
    return cached('headtopo1', make)


@functools.lru_cache(None)
def mouth_topo():
    def make():
        H = model.head(); V = H.V
        k = H.faces(H.g('upper_teeth_and_gums', 'lower_teeth_and_gums')); kt = H.faces(H.g('tongue'))
        k &= (V[:, 2] > 0.085)[H.T].all(1); kt &= (V[:, 2] > 0.07)[H.T].all(1)
        T = np.concatenate([H.T[k], H.T[kt]])
        uv = np.concatenate([H.TUV[k] * [1, 0.75] + [0, 0.25], H.TUV[kt] * [0.5, 0.25]])
        src, uv, TT = split_uv(T, uv)
        return Part(src, uv, chain(V, src, uv, TT, [2000, 700, 200], uvw=0.2))
    return cached('mouthtopo1', make)


@functools.lru_cache(None)
def body_topo():
    """Skin of the body below the head: hands in full, the rest coarse."""
    def make():
        import body
        from rig import wsum, HAND
        b = body.body(); F = body.form('m'); V = F['V']
        k = (wsum(b.W, ['head', 'neck']) < 0.6)[b.T].all(1)
        src, uv, T = split_uv(b.T[k], b.TUV[k])
        imp = [(F['J']['fingers' + s], 0.08, 2.2) for s in 'LR']
        return Part(src, uv, chain(V, src, uv, T, [7000, 2600, 900], None, imp))
    return cached('bodytopo1', make)
