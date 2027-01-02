"""The one topology every new head shares: skin, mouth and lashes at three levels of detail."""
import functools
import numpy as np
from geo import *
import headmodel as gnm, lids, lashes, facerig

# Cut the foot of the model's neck away; what is left tucks inside a collar.
NECK_CUT = 0.105


def magnify(V, spots):
    P = V.copy()
    for c, r, g in spots:
        d = V - c; L = np.linalg.norm(d, axis=1) + 1e-9
        P = P + d / L[:, None] * ((g - 1) * r * np.tanh(L / r))[:, None]
    return P


class Part:
    """Render vertices over source vertices. `L` holds index lists, finest first; render vertices used by coarser
    lists come first, so that a coarse level needs only the leading `count[i]` of them."""
    def __init__(self, src, uv, L):
        order = []; seen = set()
        for t in L[::-1]:
            for i in np.unique(t):
                if i not in seen: seen.add(i); order.append(i)
        order = np.array(order); rm = np.full(len(src), -1); rm[order] = np.arange(len(order))
        self.vid = src[order]; self.uv = uv[order]; self.L = [rm[t] for t in L]
        self.count = [int(t.max()) + 1 for t in self.L]


def skin_tris():
    H = gnm.head(); V = H.V; k = H.faces(H.g('skin'))
    # an even cut round the neck, lower in front
    c = V[H.T].mean(1); cut = NECK_CUT + 0.02 * ss(0.05, -0.05, c[:, 2]) + 0.01
    return k & (c[:, 1] > cut)


def mouth_tris():
    H = gnm.head(); V = H.V
    k = H.faces(H.g('upper_teeth_and_gums', 'lower_teeth_and_gums')) & (V[:, 2] > 0.088)[H.T].all(1)
    kt = H.faces(H.g('tongue')) & (V[:, 2] > 0.075)[H.T].all(1)
    return k, kt


def mouth_layout():
    """Triangles of the mouth and their corner UVs: upper teeth, lower teeth and tongue each in a quarter of their own."""
    H = gnm.head(); k, kt = mouth_tris()
    ku = k & H.faces(H.g('upper_teeth_and_gums')); kl = k & ~ku
    T = np.concatenate([H.T[ku], H.T[kl], H.T[kt]])
    uv = np.concatenate([H.TUV[ku] * 0.5 + [0, 0.5], H.TUV[kl] * 0.5 + [0.5, 0.5], H.TUV[kt] * 0.5])
    return T, uv


def build():
    H = gnm.head(); V = H.V
    k = skin_tris(); T = H.T[k]
    src, uv, TT = split_uv(T, gnm.head_uv()[k[H.faces(H.g('skin'))]])
    lock = np.zeros(len(V), bool)
    for l in loops(T): lock[l] = True
    ext = H.g('skin_exterior')
    fine = lock.copy()
    for j in (2, 3): fine |= ext & (np.linalg.norm((V - H.J[j]) * [0.85, 1.1, 1], axis=1) < 0.022)
    fine |= ext & (np.linalg.norm((V - [0, 0.232, 0.128]) * [0.8, 1.3, 1], axis=1) < 0.026)
    mid = lock.copy()
    for sg in (1, -1):
        for r in lids.margins(sg): mid[r] = True
    for r in facerig.lip_rings(): mid[r] = True
    P = magnify(V, [(np.array([0, 0.265, 0.12]), 0.06, 1.8)])[src]
    # deformation matters as much as shape: weigh in how far each vertex travels
    S = facerig.shared(); att = np.c_[uv, S['jawOpen'][src][:, 1] * 20, S['mouthSmileL'][src][:, 0] * 30 + S['mouthSmileR'][src][:, 0] * 30]
    w = [0.3, 0.3, 0.3, 0.3]
    L0 = simplify(P, TT, 14000, att, w, fine[src])
    L1 = simplify(P, L0, 5500, att, w, mid[src])
    L2 = simplify(P, L1, 1600, att, w, lock[src])
    skin = Part(src, uv, [L0, L1, L2])

    T, uvc = mouth_layout()
    src, uv, TT = split_uv(T, uvc)
    M0 = simplify(V[src], TT, 2600, uv, [0.2, 0.2]); M1 = simplify(V[src], M0, 900, uv, [0.2, 0.2]); M2 = simplify(V[src], M1, 300, uv, [0.2, 0.2])
    mouth = Part(src, uv, [M0, M1, M2])
    return skin, mouth


@functools.lru_cache(None)
def parts():
    def make(): return [(p.vid, p.uv, p.L, p.count) for p in build()]
    out = []
    for vid, uv, L, count in cached('topo3', make):
        p = Part.__new__(Part); p.vid, p.uv, p.L, p.count = vid, uv, L, count; out.append(p)
    return tuple(out)


@functools.lru_cache(None)
def points():
    """Source vertices that any part uses, and the index of each among them."""
    skin, mouth = parts(); anc = lashes.build()[0]
    # coarse first here too
    order = []; seen = set()
    for lv in (2, 1, 0):
        for p in (skin, mouth):
            for i in p.vid[:p.count[lv]]:
                if i not in seen: seen.add(i); order.append(i)
    for i in anc:
        if i not in seen: seen.add(i); order.append(i)
    order = np.array(order); idx = np.full(len(gnm.head().V), -1); idx[order] = np.arange(len(order))
    return order, idx


if __name__ == '__main__':
    s, m = parts(); o, _ = points()
    print('skin', [len(t) for t in s.L], s.count, 'mouth', [len(t) for t in m.L], m.count, 'points', len(o))
