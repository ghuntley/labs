"""The shape of each person's head."""
import functools, zlib
import numpy as np
from scipy.spatial import cKDTree
from geo import *
import model, lids, faces, mh


def gauss(V, c, r): return np.exp(-(((V - np.asarray(c)) / np.asarray(r)) ** 2).sum(1))


def warp(D, V, J):
    """Apply a displacement field defined on the template skin, carrying teeth, tongue and eyes along."""
    H = model.head(); ext = np.where(H.g('skin_exterior'))[0]; tree = cKDTree(H.V[ext])
    D = D.copy(); other = np.where(~H.g('skin_exterior'))[0]
    d, i = tree.query(H.V[other], k=24); w = 1 / (d + 0.01) ** 2; w /= w.sum(1, keepdims=True)
    D[other] = (D[ext[i]] * w[..., None]).sum(1)
    J = J.copy()
    for j, s in ((2, 'left_eye'), (3, 'right_eye')):
        d, i = tree.query(H.J[j], k=60); m = D[ext[i]].mean(0); D[H.g(s)] = m; J[j] += m
    return V + D, J


def sculpt(V, J, bumps):
    """Soft edits: (centre on the left side, radius, displacement), mirrored."""
    T = model.head().V; D = np.zeros_like(T)
    for c, r, d in bumps:
        for sg in ((1, -1) if c[0] else (1,)):
            m = np.array([sg, 1, 1.0]); D += gauss(T, np.array(c) * m, r)[:, None] * np.array(d) * m
    return warp(D, V, J)


# Named edits, in template metres.
EDITS = {
    'gaunt': [((0.045, 0.245, 0.10), (0.018, 0.02, 0.03), (-0.003, 0, -0.004)), ((0.068, 0.325, 0.06), (0.015, 0.02, 0.02), (-0.002, 0, 0)),
              ((0.032, 0.287, 0.115), (0.012, 0.006, 0.02), (0, 0, -0.0012))],
    'sag': [((0.045, 0.215, 0.09), (0.02, 0.02, 0.03), (0.002, -0.003, 0.001)), ((0.032, 0.285, 0.115), (0.012, 0.006, 0.02), (0, -0.0008, 0.0015)),
            ((0.04, 0.31, 0.115), (0.012, 0.006, 0.02), (0, -0.0012, 0.001)), ((0, 0.265, 0.145), (0.012, 0.012, 0.02), (0, -0.0015, 0.0008))],
    'jaw': [((0.055, 0.215, 0.05), (0.02, 0.02, 0.03), (0.004, -0.002, 0))],
    'cheek': [((0.052, 0.275, 0.095), (0.015, 0.012, 0.02), (0.002, 0, 0.002))],
    'chin': [((0, 0.195, 0.125), (0.018, 0.012, 0.02), (0, -0.002, 0.003))],
    'neck': [((0.05, 0.17, 0.01), (0.03, 0.03, 0.05), (0.006, 0, 0))],
    'full': [((0.042, 0.245, 0.10), (0.02, 0.022, 0.03), (0.003, 0, 0.003))],
}


def child(V, J, k=1.0):
    """A small child's proportions, from MakeHuman's child shape: short lower face, small nose and chin, full cheeks."""
    import body
    H = model.head(); M = mh.base(); T = H.V; x, y, z = T.T
    A = body.on_body(M.shape(mh.macro(0.5, race=(0, 1, 0))) * 0.1); B = body.on_body(M.shape(mh.macro(0.5, child=1.0, race=(0, 1, 0))) * 0.1)
    sel = H.g('skin_exterior') & (y > 0.2); ca, cb = A[sel].mean(0), B[sel].mean(0)
    s = np.sqrt(((A[sel] - ca) ** 2).sum() / ((B[sel] - cb) ** 2).sum())
    D = ((B - cb) * s - (A - ca)) * ss(0.14, 0.22, y)[:, None]; D[~H.g('skin_exterior')] = 0
    D = smooth(D, lids.adj(), 25)
    low = ss(0.29, 0.25, y) * ss(0.12, 0.19, y)
    D = D + np.stack([-x * 0.10 * ss(0.26, 0.19, y), (0.29 - y) * 0.24, -(z - 0.03) * 0.10], 1) * low[:, None]
    D = D + gauss(T, [0, 0.232, 0.125], [0.03, 0.015, 0.03])[:, None] * np.stack([-x * 0.12, 0 * x, 0 * x], 1)
    D = D + gauss(T, [0, 0.270, 0.14], [0.02, 0.02, 0.03])[:, None] * np.stack([-x * 0.2, 0 * x + 0.005, 0 * x - 0.013], 1)
    D = D + gauss(T, [0, 0.298, 0.125], [0.012, 0.012, 0.02])[:, None] * [0, 0, -0.006]
    D = D + gauss(T, [0, 0.365, 0.11], [0.05, 0.03, 0.04])[:, None] * [0, 0.003, 0.008]
    D = D + np.stack([x * 0.06, (y - 0.3) * 0.05, (z - 0.02) * 0.04], 1) * ss(0.30, 0.36, y)[:, None]
    for sg in (1, -1):
        D = D + gauss(T, [sg * 0.042, 0.255, 0.10], [0.022, 0.022, 0.03])[:, None] * [sg * 0.007, 0, 0.006]
        D = D + gauss(T, [sg * 0.03, 0.322, 0.115], [0.025, 0.01, 0.02])[:, None] * [0, 0.002, -0.003]
    return warp(D * k, V, J)


def tuck(V, k):
    """Lay the ears a little closer to the head."""
    H = model.head(); D = np.zeros_like(V)
    for sg in (1, -1):
        w = smooth((H.g('ears') & (H.V[:, 0] * sg > 0)).astype(float), lids.adj(), 4)
        r = V - [sg * 0.070, 0.272, 0.030]
        D[:, 0] -= sg * np.maximum(r[:, 0] * sg, 0) * 0.6 * k * w
        D[:, 1:] -= r[:, 1:] * (0.12 * k * w)[:, None]
    return V + D


def asym(V, J, seed, k=1.0):
    """A little natural lopsidedness."""
    r = np.random.default_rng(seed); T = model.head().V; D = np.zeros_like(T)
    for c, rad, a in (((0, 0.268, 0.14), (0.015, 0.02, 0.03), 0.0012), ((0, 0.232, 0.13), (0.03, 0.012, 0.03), 0.0008), ((0, 0.198, 0.12), (0.02, 0.015, 0.03), 0.0015)):
        D += gauss(T, c, rad)[:, None] * r.normal(0, a, 3) * [1, 0.5, 0.3]
    D += gauss(T, [0.03, 0.322, 0.115], [0.02, 0.01, 0.03])[:, None] * [0, r.normal(0, 0.001), 0]
    D += gauss(T, [0.025, 0.232, 0.12], [0.01, 0.01, 0.03])[:, None] * [0, r.normal(0, 0.0007), 0]
    return warp(D * k, V, J)


def ident(name, o):
    f = np.load(f'{WORK}/fit/{o.get("src", name)}.npz'); c = f['ident'].astype(float)
    if 'like' in o:  # the same person years later keeps their bones
        c = lerp(c, np.load(f'{WORK}/fit/{o["like"]}.npz')['ident'].astype(float), o.get('keep', 0.5))
    return c * o.get('gain', 1.0), f['expr'].astype(float) * o.get('expr', 0.5)


def make(name, o, fem=False):
    """o: shape options of one person. -> dict(V, J, blink, lids, lash)."""
    return cached(f'head_{name}_{zlib.crc32(repr((o, fem, 4 if o.get('child') else 3)).encode())}', lambda: _make(name, o, fem))


def _make(name, o, fem):
    H = model.head(); seed = zlib.crc32(name.encode())
    if o.get('child'):
        c = model.mean_identity(0.2, {'as': 1}); V, J = child(H.shape(c), H.joints(c))
    else:
        c, e = ident(name, o); V, J = H.shape(c, e), H.joints(c)
    k = H.g('skin_exterior') & (H.V[:, 1] > 0.25)
    sh = (H.V[k] - V[k]).mean(0); sh[0] = 0
    V = V + sh; J = J + sh
    bumps = [(c_, r, np.array(d) * a) for n, a in o.get('edit', {}).items() for c_, r, d in EDITS[n]]
    if bumps: V, J = sculpt(V, J, bumps)
    if not o.get('child'): V, J = asym(V, J, seed, o.get('asym', 1.0))
    V = tuck(V, o.get('ears', 0.3))
    V = lids.socket(V, J, o.get('socket', 0.35))
    own = (lids.opening(V, J[2], 1) + lids.opening(V, J[3], -1)) / 2
    want = np.array(o.get('eyes', (0.30, -0.40) if o.get('child') else (0.23, -0.38) if fem else (0.20, -0.37)))
    V = lids.fit_opening(V, J, *lerp(own[2:], want, o.get('fit', 1.0 if o.get('child') else 0.55)))
    op = (lids.opening(V, J[2], 1) + lids.opening(V, J[3], -1)) / 2
    blink = lids.close(V, J, model.xr().xr({'eyes_closed': 1.0})) - faces.morphs()['blink']
    return dict(V=V, J=J, blink=blink, lids=op, lash=o.get('lash', 1.0 if fem else 0.75))
