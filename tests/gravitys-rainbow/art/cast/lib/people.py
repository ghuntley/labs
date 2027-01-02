"""Bodies and head edits."""
import functools, zlib
import numpy as np
from geo import *
import gnm, shape, faces, mh, lids

BODIES = {
    'm_avg':    dict(sex=1, fat=-0.2, muscle=0.2, adj={'belly': -0.6, 'bust': -0.6}, skel={'shoulders': 0.06, 'height': 0.4}, height=1.78),
    'm_slight': dict(sex=1, fat=-1.2, muscle=-0.4, adj={'belly': -0.8, 'bust': -0.8}, skel={'shoulders': 0.02, 'height': 0.3}, height=1.78),
    'm_heavy':  dict(sex=1, fat=1.6, muscle=0.4, adj={'belly': 0.6, 'bust': -0.8, 'neck': 0.6}, skel={'shoulders': 0.08, 'height': 0.4}, detail={'stomach/stomach-pregnant-incr': 0.18}, height=1.78),
    'f_avg':    dict(sex=0, fat=-0.3, muscle=0.0, adj={'belly': -0.5, 'bust': -0.5}, skel={'shoulders': 0.0, 'height': 0.0}, height=1.66),
}


@functools.lru_cache(None)
def get_body(name):
    return cached('body_' + name + '_' + str(zlib.crc32(repr(BODIES[name]).encode())), lambda: shape.make_body(**BODIES[name]))


@functools.lru_cache(None)
def _mh_head_delta(kind, male):
    """Shape change of a MakeHuman age macro on GNM head vertices, with global scale and shift removed."""
    from body import body, from_mh
    b = body(); H = gnm.head()
    base = b.M.shape(mh.macro(male)) * 0.1
    alt = b.M.shape(mh.macro(male, **{'age': 1.0})) * 0.1
    A, B = from_mh(base)[b.hm], from_mh(alt)[b.hm]
    k = H.g('skin_exterior') & (H.V[:, 1] > 0.2)
    ca, cb = A[k].mean(0), B[k].mean(0)
    s = np.sqrt(((A[k] - ca) ** 2).sum() / ((B[k] - cb) ** 2).sum())
    D = (B - cb) * s - (A - ca)
    D = D * ss(0.14, 0.22, H.V[:, 1])[:, None]
    D[~H.g('skin_exterior')] = 0
    return smooth(D, faces.head_adj(), 25)


def spread(D):
    """Carry a skin displacement field to the teeth, tongue, inner mouth and eyes."""
    from scipy.spatial import cKDTree
    H = gnm.head(); ext = np.where(H.g('skin_exterior'))[0]
    tree = cKDTree(H.V[ext]); out = D.copy()
    other = np.where(~H.g('skin_exterior'))[0]
    d, i = tree.query(H.V[other], k=24); w = 1 / (d + 0.01) ** 2; w /= w.sum(1, keepdims=True)
    out[other] = (D[ext[i]] * w[..., None]).sum(1)
    return out


def warp(D, V, J):
    """Apply a displacement field defined on the template skin."""
    from scipy.spatial import cKDTree
    H = gnm.head(); D = spread(D); ext = np.where(H.g('skin_exterior'))[0]; tree = cKDTree(H.V[ext])
    J = J.copy()
    for j, side_ in ((2, 'left_eye'), (3, 'right_eye')):
        d, i = tree.query(H.J[j], k=60); m = D[ext[i]].mean(0)
        D[H.g(side_)] = m; J[j] += m
    return V + D, J


def aged(k=1.0, male=1.0):
    """Sagging lower face and hollow temples of an older person."""
    def f(V, J):
        H = gnm.head(); T = H.V; D = _mh_head_delta('old', male) * 0.8
        for sg in (1, -1):
            D = D + shape.gauss(T, [sg * 0.045, 0.215, 0.09], [0.02, 0.02, 0.03])[:, None] * [sg * 0.002, -0.003, 0.001]
            D = D + shape.gauss(T, [sg * 0.07, 0.325, 0.06], [0.015, 0.02, 0.02])[:, None] * [-sg * 0.002, 0, 0]
            D = D + shape.gauss(T, [sg * 0.032, 0.285, 0.115], [0.012, 0.006, 0.02])[:, None] * [0, -0.0008, 0.0018]
            D = D + shape.gauss(T, [sg * 0.04, 0.31, 0.115], [0.012, 0.006, 0.02])[:, None] * [0, -0.0015, 0.001]
        D = D + shape.gauss(T, [0, 0.265, 0.145], [0.012, 0.012, 0.02])[:, None] * [0, -0.002, 0.001]
        return warp(D * k, V, J)
    return f


def sculpt(*bumps):
    """Direct soft edits: (centre on the left side, radius, displacement), mirrored."""
    def f(V, J):
        T = gnm.head().V; D = np.zeros_like(T)
        for c, r, d in bumps:
            for sg in ((1, -1) if c[0] else (1,)):
                m = np.array([sg, 1, 1.0]); D += shape.gauss(T, np.array(c) * m, r)[:, None] * np.array(d) * m
        return warp(D, V, J)
    return f


def chainf(*fs):
    def f(V, J):
        for g in fs: V, J = g(V, J)
        return V, J
    return f


def tuck(V, k):
    """Lay the ears a little closer to the head."""
    H = gnm.head(); A = faces.head_adj(); D = np.zeros_like(V)
    for sg in (1, -1):
        e = H.g('ears') & (H.V[:, 0] * sg > 0)
        root = np.array([sg * 0.070, 0.272, 0.030])
        w = smooth(e.astype(float), A, 4)
        r = V - root; out = np.maximum(r[:, 0] * sg, 0)
        D[:, 0] -= sg * out * 0.6 * k * w
        D[:, 1:] -= r[:, 1:] * (0.12 * k * w)[:, None]
    return V + D


@functools.lru_cache(None)
def even_mask():
    """Broad skin of forehead, cheeks and skull, clear of lids, lips, nostrils and ears."""
    from scipy.spatial import cKDTree
    H = gnm.head(); V = H.V; A = lids.adj(); ext = H.g('skin_exterior')
    far = lambda g: cKDTree(V[H.g(*g)]).query(V)[0]
    T = V.copy(); T[:, 0] = np.abs(T[:, 0])
    nose = np.clip(1.6 * shape.gauss(T, [0.0, 0.262, 0.135], [0.024, 0.014, 0.03]), 0, 1)
    m = ss(0.006, 0.016, np.minimum(lids.edge_dist(1), lids.edge_dist(-1))) * ss(0.002, 0.012, far(('upper_lip', 'lower_lip'))) * ss(0.0, 0.01, far(('ears',)))
    m = m * (1 - nose) * (1 - 0.5 * smooth(H.g('nose_region').astype(float), A, 6)) * ext
    return smooth(m, A, 4) * ext


def shading_normals(V, k=0.6):
    """Normals of the full head with the small lumps of the statistical shape evened out, which would break up highlights."""
    N = vnormals(V, lids.skin_tris())
    return norm(lerp(N, norm(smooth(N, lids.adj(), 16, 0.5, mask=even_mask())), k))


