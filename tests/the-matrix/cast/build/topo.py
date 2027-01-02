"""Shared render topology for heads and bodies: decimated LODs over one vertex set."""
import functools
import numpy as np
from geo import *
import gnm, faces
from body import body
from rig import *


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


@functools.lru_cache(None)
def head_topo():
    H = gnm.head(); V = H.V
    k = H.faces(H.g('skin'))
    def make():
        src, uv, T = split_uv(H.T[k], H.TUV[k])
        lock = np.zeros(len(V), bool); lock[loops(H.T[k])[0]] = True
        imp = [(np.array([0, 0.265, 0.12]), 0.06, 1.8)]
        L = lods(V, src, uv, T, [11000, 4200, 1300], lock, imp)
        return Part(src, uv, L)
    def refine():
        # The close-up LOD keeps the full mesh around eyes and mouth. Vertices it adds go after the
        # original ones, whose indices hair and headwear refer to.
        p = cached('headtopo2', make)
        src, uv, T = split_uv(H.T[k], H.TUV[k])
        lock = np.zeros(len(V), bool); lock[loops(H.T[k])[0]] = True
        ext = H.g('skin_exterior')
        for j in (2, 3): lock |= ext & (np.linalg.norm((V - H.J[j] - [0, 0.002, 0]) * [0.85, 1.1, 1], axis=1) < 0.024)
        lock |= ext & (np.linalg.norm((V - [0, 0.232, 0.128]) * [0.8, 1.3, 1], axis=1) < 0.026)
        fine = simplify(imp_space(V, [(np.array([0, 0.265, 0.12]), 0.06, 1.8)])[src], T, 15000, uv, [0.3, 0.3], lock[src])
        # rebuild render vertices: match old ones by (vertex, uv)
        key = {(int(s), round(a, 5), round(b, 5)): i for i, (s, (a, b)) in enumerate(zip(src, uv))}
        rmap = np.array([key[(int(p.vid[s]), round(a, 5), round(b, 5))] for s, (a, b) in zip(p.src, p.uv)])
        L = [fine, rmap[p.L[1]], rmap[p.L[2]]]
        used = np.unique(np.concatenate([t.ravel() for t in L]))
        extra = np.setdiff1d(np.unique(src[used]), p.vid)
        q = Part.__new__(Part)
        q.vid = np.concatenate([p.vid, extra]); q.nv = len(q.vid); q.n0 = p.nv
        q.loc = {v: i for i, v in enumerate(q.vid)}
        have = set(rmap.tolist()); more = [i for i in used if i not in have]
        order = np.concatenate([rmap, np.array(more, int)])
        rm = np.full(len(src), -1); rm[order] = np.arange(len(order))
        q.src = np.array([q.loc[v] for v in src[order]]); q.uv = uv[order]; q.L = [rm[t] for t in L]
        return q
    p = cached('headtopo3', refine)
    p.uv = np.stack([np.interp(p.uv[:, 0], *gnm._WU), np.interp(p.uv[:, 1], *gnm._WV)], 1)
    return p


@functools.lru_cache(None)
def mouth_topo():
    def make():
        H = gnm.head(); V = H.V
        k = H.faces(H.g('upper_teeth_and_gums', 'lower_teeth_and_gums'))
        kt = H.faces(H.g('tongue'))
        # drop the rearmost molars' backs: keep everything in front of z=0.075
        front = V[:, 2] > 0.085
        k &= front[H.T].all(1); kt &= (V[:, 2] > 0.07)[H.T].all(1)
        T = np.concatenate([H.T[k], H.T[kt]])
        uv = np.concatenate([H.TUV[k] * [1, 0.75] + [0, 0.25], H.TUV[kt] * [0.5, 0.25]])
        src, uv, TT = split_uv(T, uv)
        return Part(src, uv, lods(V, src, uv, TT, [1800, 700, 240], uvw=0.2))
    return cached('mouthtopo1', make)


@functools.lru_cache(None)
def body_topo():
    def make():
        b = body(); B = b.B; V = B.V
        k = ~B.faces(b.ishead, b.skinT)
        T, UV = b.skinT[k], b.skinUV[k]
        src, uv, TT = split_uv(T, UV)
        lock = np.zeros(len(V), bool); lock[b.ishead] = True
        imp = [(B.J[B.jnames.index(f'{s}_hand_middle_1')], 0.07, 1.6) for s in ('left', 'right')]
        L = lods(V, src, uv, TT, [16000, 6000, 1800], lock, imp)
        return Part(src, uv, L)
    return cached('bodytopo1', make)


def eye_mesh(seg=20, rings=10):
    """Unit-ish eyeball: sphere of radius 1 with a corneal bulge. Returns V, uv, T."""
    # polar layout: rings from the front pole
    ang = np.concatenate([np.linspace(0, 0.55, rings // 2 + 2)[1:], np.linspace(0.55, 2.2, rings // 2 + 1)[1:]])
    V = [[0, 0, 1.0]]
    for a in ang:
        for i in range(seg):
            t = 2 * np.pi * i / seg; V.append([np.sin(a) * np.cos(t), np.sin(a) * np.sin(t), np.cos(a)])
    V = np.array(V); T = []
    for i in range(seg): T.append([0, 1 + i, 1 + (i + 1) % seg])
    for r in range(len(ang) - 1):
        for i in range(seg):
            a, b_, c, d = 1 + r * seg + i, 1 + r * seg + (i + 1) % seg, 1 + (r + 1) * seg + i, 1 + (r + 1) * seg + (i + 1) % seg
            T += [[a, c, d], [a, d, b_]]
    return V, np.array(T)
