# Hand adjustments to a fitted face, in millimetres or small factors.
# calm, tuck, even_mask and shading_normals are adapted from tests/the-matrix/cast/build/people.py.
import functools
import numpy as np
from hk import *
import gnmh as gnm, lids


def gauss(c, r):
    T = gnm.head().V.copy(); T[:, 0] = np.abs(T[:, 0])
    return np.exp(-(((T - c) / r) ** 2).sum(1))


@functools.lru_cache(None)
def calm_mask():
    H = gnm.head()
    m = np.maximum(gauss([0.032, 0.286, 0.112], [0.018, 0.010, 0.03]), gauss([0.016, 0.284, 0.12], [0.009, 0.018, 0.03]))
    m = m * ss(0.004, 0.010, np.minimum(lids.edge_dist(1), lids.edge_dist(-1))) * ss(0.262, 0.272, H.V[:, 1]) * H.g('skin_exterior')
    return np.clip(smooth(m, lids.adj(), 3) * 1.3, 0, 1)


def calm(V, k):
    S = smooth(V, lids.adj(), 30, 0.6, mask=calm_mask()); return V + (S - V) * k


def tuck(V, k):
    H = gnm.head(); D = np.zeros_like(V)
    for sg in (1, -1):
        e = H.g('ears') & (H.V[:, 0] * sg > 0)
        root = np.array([sg * 0.070, 0.272, 0.030]) + (V[e].mean(0) - H.V[e].mean(0))
        w = smooth(e.astype(float), lids.adj(), 4)
        r = V - root; out = np.maximum(r[:, 0] * sg, 0)
        D[:, 0] -= sg * out * 0.6 * k * w
        D[:, 1:] -= r[:, 1:] * (0.12 * k * w)[:, None]
    return V + D


@functools.lru_cache(None)
def even_mask():
    H = gnm.head(); V = H.V; ext = H.g('skin_exterior')
    far = lambda g: cKDTree(V[H.g(*g)]).query(V)[0]
    nose = np.clip(1.6 * gauss([0.0, 0.262, 0.135], [0.024, 0.014, 0.03]), 0, 1)
    m = ss(0.006, 0.016, np.minimum(lids.edge_dist(1), lids.edge_dist(-1))) * ss(0.002, 0.012, far(('upper_lip', 'lower_lip'))) * ss(0.0, 0.01, far(('ears',)))
    m = m * (1 - nose) * (1 - 0.5 * smooth(H.g('nose_region').astype(float), lids.adj(), 6)) * ext
    return smooth(m, lids.adj(), 4) * ext


def shading_normals(V, k=0.6):
    N = vnormals(V, lids.skin_tris())
    return norm(lerp(N, norm(smooth(N, lids.adj(), 16, 0.5, mask=even_mask())), k))


# name: (centre, radius, direction for +1 mm; x is outward)
PUSH = {
    'chin': ([0, .200, .125], [.025, .018, .04], [0, 0, 1]),
    'chinl': ([0, .195, .12], [.03, .02, .04], [0, -1, 0]),
    'chinw': ([.018, .203, .12], [.015, .015, .03], [1, 0, 0]),
    'jaw': ([.055, .225, .06], [.02, .025, .035], [1, 0, 0]),
    'nose': ([0, .265, .14], [.015, .02, .02], [0, 0, 1]),
    'nosew': ([.014, .262, .13], [.008, .01, .015], [1, 0, 0]),
    'tip': ([0, .262, .145], [.012, .01, .015], [0, 1, 0]),
    'bridge': ([0, .29, .13], [.01, .015, .015], [0, 0, 1]),
    'cheekb': ([.05, .28, .10], [.018, .012, .025], [.6, 0, .8]),
    'cheek': ([.045, .25, .10], [.02, .018, .03], [.7, 0, .7]),
    'lips': ([0, .231, .135], [.025, .012, .02], [0, 0, 1]),
    'browr': ([.03, .318, .12], [.025, .01, .02], [0, 0, 1]),
    'mouthw': ([.025, .231, .12], [.01, .01, .02], [1, 0, 0]),
    'skull': ([.07, .35, .02], [.03, .05, .08], [1, 0, 0]),
}


def push(V, spec):
    H = gnm.head(); sg = np.sign(H.V[:, 0]); D = np.zeros_like(V)
    for k, mm in spec.items():
        c, r, d = PUSH[k]; w = gauss(c, r)
        D += w[:, None] * np.array(d) * mm / 1000 * np.c_[sg, np.ones((len(V), 2))]
    return V + D


def asym(V, k=1.0, seed=0):
    """A little natural lopsidedness."""
    from fields import snoise
    H = gnm.head(); m = H.g('skin') * ss(.17, .22, H.V[:, 1])
    D = np.stack([snoise(H.V, 9, seed + i, 2) for i in range(3)], 1) * .0006 * k
    near = ss(.015, .03, np.minimum(np.linalg.norm(H.V - H.J[2], axis=1), np.linalg.norm(H.V - H.J[3], axis=1)))
    return V + D * (m * near)[:, None]
