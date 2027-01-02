"""Borrows photographic skin and some facial structure from Rocketbox (MIT) heads,
carrying both onto the shared head through matched landmarks."""
import glob, os
import numpy as np
from scipy.spatial import cKDTree
from scipy.interpolate import RBFInterpolator
from scipy import ndimage
from common import *
from raster import raster, sample, dense


def front(V, T, c, s=.12, N=480, A=None):
    q = V - c; P = np.stack([(q[:, 0] / s * .5 + .5) * N, (.5 - q[:, 1] / s * .5) * N, q[:, 2]], 1)
    o, m = raster(P, T, np.concatenate([V, A if A is not None else V[:, :0]], 1), N)
    return o, m


class Donor:
    def __init__(self, name):
        self.name = name; d = np.load(f'{SRC}/npz/{name}.npz'); V, UV = d['v'], d['uv'] * [1, -1] + [0, 1]
        P = self.P = {str(b)[6:]: m[:3, 3] for b, m in zip(d['bones'], d['rest'])}
        _, first, inv = np.unique(np.round(np.concatenate([UV * 8000, V * 20000], 1)), axis=0, return_index=True, return_inverse=True)
        T = inv.ravel().reshape(-1, 3); V, UV = V[first], UV[first]
        _, wf, wi = np.unique(np.round(UV * 8000), axis=0, return_index=True, return_inverse=True)
        UT = wi.ravel()[T]; tl = components(UT)[UT[:, 0]]
        big = np.bincount(tl).argmax()
        c = UV[T].mean(1); eye = (tl != big) & (c[:, 0] > .2) & (c[:, 0] < .34) & (c[:, 1] > .85)
        self.V, self.UV, self.T, ET = V, UV, T[tl == big], T[eye]
        _, wf, wi = np.unique(np.round(V * 20000), axis=0, return_index=True, return_inverse=True)
        WV, WT = V[wf], wi.ravel()[self.T]; self.WV, self.WT = WV, WT
        m = {}; ctr = (P['LEye'] + P['REye']) / 2
        a, ma = front(V, self.T, ctr); b, mb = front(V, ET, ctr)
        vis = mb & (~ma | (b[..., 2] > a[..., 2]))
        for nm, sg in (('L', 1), ('R', -1)):
            q = b[vis & (b[..., 0] * sg > 0)][:, :3].astype(float)
            # pull the lid points onto the skin around the opening
            m['in' + nm] = q[np.argmin(q[:, 0] * sg)]; m['out' + nm] = q[np.argmax(q[:, 0] * sg)]
            mid = q[np.abs(q[:, 0] - (q[:, 0].min() + q[:, 0].max()) / 2) < .002]
            m['up' + nm] = mid[mid[:, 1].argmax()]; m['dn' + nm] = mid[mid[:, 1].argmin()]
        L = min(loops(WT), key=lambda l: np.linalg.norm(WV[l].mean(0) - P['MUpperLip']))
        q = WV[L]; m['mL'] = q[q[:, 0].argmax()]; m['mR'] = q[q[:, 0].argmin()]; m['mC'] = q[np.abs(q[:, 0]) < .004].mean(0)
        col = a[:, 240][ma[:, 240]][:, :3].astype(float)
        nz = col[(col[:, 1] < ctr[1]) & (col[:, 1] > m['mC'][1])]; m['nose'] = nz[nz[:, 2].argmax()]
        ch = col[(col[:, 1] < m['mC'][1] - .02)]; m['chin'] = ch[(ch[:, 2] - ch[:, 1]).argmax()]
        self.M = m; self.ctr = ctr
        self.dir = f'{SRC}/rb/{name}'

    def tex(self, kind, S=2048): return load(glob.glob(f'{self.dir}/*_head_{kind}.tga')[0], S)


KEYS = ['inL', 'outL', 'upL', 'dnL', 'inR', 'outR', 'upR', 'dnR', 'mL', 'mR', 'mC', 'nose', 'chin']


def similarity(A, B):
    ca, cb = A.mean(0), B.mean(0); a, b = A - ca, B - cb
    U, S, Vt = np.linalg.svd(a.T @ b); D = np.diag([1, 1, np.sign(np.linalg.det(U @ Vt))])
    R = (U @ D @ Vt).T; s = (S * np.diag(D)).sum() / (a ** 2).sum()
    return lambda X: (X - ca) @ R.T * s + cb


def register(H, D, F=None):
    """Returns the donor surface laid onto the shared head, and how far the shared head would move to take the donor's shape."""
    F = F or H.F; M = H.marks(F)
    A = np.array([D.M[k] for k in KEYS]); B = np.array([M[k] for k in KEYS])
    sim = similarity(A, B); A1 = sim(A); V1 = sim(D.V)
    rbf = RBFInterpolator(A1, B - A1, kernel='thin_plate_spline', smoothing=1e-7)
    V2 = V1 + rbf(V1)
    # settle the rest of the face onto the skin
    ft = H.T[(H.part[H.T] < 2).all(1)]
    tgt, tn = dense(F.v[H.src], ft, 3, [F.n[H.src]]); tree = cKDTree(tgt)
    _, wf, wi = np.unique(np.round(D.V * 20000), axis=0, return_index=True, return_inverse=True); wi = wi.ravel()
    W = V2[wf]; WT = wi[D.T]; used = np.unique(WT); Adj = adjacency(WT, len(W))
    pin = np.exp(-(cKDTree(B).query(W)[0] / .012) ** 2)
    off = np.zeros_like(W)
    for it, sm in ((0, 30), (1, 15), (2, 8), (3, 4)):
        N = normals(W + off, WT); dist, i = tree.query(W + off)
        ok = ((N * tn[i]).sum(1) > .5) & (dist < .03)
        step = np.where(ok[:, None], tgt[i] - (W + off), 0) * (1 - pin)[:, None]
        w = ok.astype(float)[:, None] + 1e-3
        acc = smooth(np.concatenate([step, w], 1), Adj, sm); off += acc[:, :3] / np.maximum(acc[:, 3:], .05)
    V3 = (W + off)[wi]
    # shape: from the shared head toward the rigidly placed donor
    src, sn = dense(V1, D.T, 4, [normals(V1[wf], WT)[wi]]); stree = cKDTree(src)
    hv = F.v[H.weld]; hn = F.n[H.weld]
    rbf2 = RBFInterpolator(B, A1 - B, kernel='thin_plate_spline', smoothing=1e-7)
    near = cKDTree(B).query(hv)[0]
    e = F.eye; rel = hv - e
    region = sstep(-.07, -.03, rel[:, 2]) * sstep(-.16, -.12, rel[:, 1]) * sstep(.09, .05, rel[:, 1]) * sstep(.085, .06, np.abs(rel[:, 0]))
    d0 = rbf2(hv) * region[:, None]
    dist, i = stree.query(hv + d0); ok = ((hn * sn[i]).sum(1) > .6) & (dist < .02)
    pin = np.exp(-(near / .012) ** 2)
    step = np.where(ok[:, None], src[i] - (hv + d0), 0) * (1 - pin)[:, None]
    acc = smooth(np.concatenate([step, ok[:, None] + 1e-3], 1), H.A, 12)
    shape = (d0 + acc[:, :3] / np.maximum(acc[:, 3:], .05)) * region[:, None]
    shape = smooth(shape, H.A, 6)
    return V3, shape


def transfer(H, D, maps, F=None, S=1024):
    """Donor colour and relief in the shared head's layout, with a confidence mask."""
    cache = f'{WORK}/donor_{D.name}_{(F or H.F).name}_{S}.npz'
    if os.path.exists(cache): z = np.load(cache); return z['col'].astype(np.float32) / 255, z['shape']
    F = F or H.F
    V3, shape = register(H, D, F)
    pts, uv = dense(V3, D.T, 10, [D.UV])
    tree = cKDTree(pts)
    sel = maps['cov'] & (maps['part'] < 2)
    dist, i = tree.query(maps['p'][sel], k=4, workers=4)
    w = 1 / (dist + 2e-4); w /= w.sum(1, keepdims=True)
    tex = D.tex('color')
    c = (sample(tex, uv[i]) * w[..., None]).sum(1)
    col = np.zeros((S, S, 3), np.float32); col[sel] = c
    conf = np.zeros((S, S), np.float32); conf[sel] = sstep(.012, .004, dist[:, 0])
    col = fill(col, sel)
    np.savez(cache, col=to8(col), shape=shape.astype(np.float32))
    return col, shape
