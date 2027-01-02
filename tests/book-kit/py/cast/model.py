"""The shared full-body topology: GNM body geometry on the canonical rig, with a MakeHuman proxy
registered to it so that MakeHuman shape targets transfer across."""
import functools
import numpy as np
from scipy import sparse
from scipy.sparse.linalg import factorized
from scipy.spatial import cKDTree
from .geo import *
from . import gnm, mh
from .skel import *

TOPO = 'gnm4'

GMAP = {'hips': 'hips', 'spine': 'spine_1', 'chest': 'spine_2', 'chest2': 'spine_3', 'neck': 'neck', 'head': 'head'}
MMAP = {'hips': 'pelvis', 'spine': 'spine_01', 'chest': 'spine_02', 'chest2': 'spine_03', 'neck': 'neck_01', 'head': 'head'}
MJOINT = {'hips': 'pelvis', 'spine': 'spine-4', 'chest': 'spine-3', 'chest2': 'spine-2', 'neck': 'neck', 'head': 'head'}
for s, l in (('L', 'left'), ('R', 'right')):
    m = s.lower()
    for c, g, w, j in [('eye', 'eye', None, 'eye'), ('clav', 'shoulder', 'clavicle', 'clavicle'), ('ua', 'arm', 'upperarm', 'shoulder'),
                       ('fa', 'elbow', 'lowerarm', 'elbow'), ('hand', 'hand', 'hand', 'hand'), ('th', 'leg', 'thigh', 'upper-leg'),
                       ('sh', 'knee', 'calf', 'knee'), ('ft', 'foot', 'foot', 'ankle'), ('toe', 'toe_base', 'ball', 'foot-1')]:
        GMAP[c + s] = f'{l}_{g}'; MJOINT[c + s] = f'{m}-{j}'
        if w: MMAP[c + s] = f'{w}_{m}'
    for fi, f in enumerate(FINGERS):
        for i in (1, 2, 3):
            GMAP[fb(f, i, s)] = f'{l}_hand_{GFING[f]}_{i}'; MMAP[fb(f, i, s)] = f'{GFING[f]}_0{i}_{m}'; MJOINT[fb(f, i, s)] = f'{m}-finger-{fi+1}-{i}'


class Model:
    def __init__(self):
        B = self.B = gnm.body(); H = self.H = gnm.head()
        self.n = len(B.V); self.hm = gnm.head_map()
        self.skin = B.g('skin'); self.ishead = B.g('head'); self.ext = B.g('skin_exterior')
        k = B.faces(self.skin)
        self.skinT = B.T[k]; self.skinUV = B.TUV[k]
        kq = B.faces(self.skin, B.Q); self.skinQ = B.Q[kq]
        self.A = adjacency(self.skinQ, self.n)
        W = np.zeros((self.n, NBONE))
        for c, g in GMAP.items(): W[:, BI[c]] = B.W[:, B.jnames.index(g)]
        self.W = W / W.sum(1, keepdims=True)
        self.Wh = self.helper_weights()

    @functools.cached_property
    def M(self): return mh.base()

    @functools.cached_property
    def AM(self): return adjacency(self.M.Q, len(self.M.v))

    @functools.cached_property
    def WM(self):
        M = self.M; WM = np.zeros((len(M.v), NBONE))
        for c, g in MMAP.items():
            a = np.array(M.weights[g]); WM[a[:, 0].astype(int), BI[c]] += a[:, 1]
        a = np.array(M.weights['Root']).reshape(-1, 2)
        if len(a): WM[a[:, 0].astype(int), 0] += a[:, 1]
        return WM / np.maximum(WM.sum(1, keepdims=True), 1e-9)

    def helper_weights(self):
        B = self.B; dn = [str(x) for x in B.z['deformation_rig/joint_names']]; DW = B.z['deformation_rig/skinning_weights'].T
        W = self.W.copy()
        col = lambda n: DW[:, dn.index(n)].astype(float)
        for s, l in (('L', 'left'), ('R', 'right')):
            def split(canon, src, helper, share):
                tot = sum(col(n) for n in src)
                W[:, BI[helper]] = self.W[:, BI[canon]] * np.clip(share / np.maximum(tot, 1e-6), 0, 1)
                W[:, BI[canon]] = self.W[:, BI[canon]] - W[:, BI[helper]]
            # GNM: proximal self twist is removed and handed back along the limb (0, .25, .5, .75).
            a = [f'{l}_arm'] + [f'{l}_arm_twist_{i}' for i in (1, 2, 3)]
            split('ua' + s, a, 'uatwist' + s, col(a[0]) + 0.9 * col(a[1]) + 0.6 * col(a[2]) + 0.3 * col(a[3]))
            a = [f'{l}_leg'] + [f'{l}_leg_twist_{i}' for i in (1, 2, 3)]
            split('th' + s, a, 'thtwist' + s, col(a[0]) + 0.9 * col(a[1]) + 0.6 * col(a[2]) + 0.3 * col(a[3]))
            a = [f'{l}_elbow'] + [f'{l}_elbow_twist_{i}' for i in (1, 2, 3)]
            split('fa' + s, a, 'twist' + s, 0.38 * col(a[1]) + 0.77 * col(a[2]) + col(a[3]))
            a = [f'{l}_knee'] + [f'{l}_knee_twist_{i}' for i in (1, 2, 3)]
            split('sh' + s, a, 'shTwist' + s, 0.4 * col(a[1]) + 0.8 * col(a[2]) + col(a[3]))
            # half-rotation helpers preserve volume where two segments blend
            for h, pa, ch, k in [('halfShoulder', ['chest2', 'chest', 'clav' + s], ['ua' + s, 'uatwist' + s], 0.8),
                                 ('halfElbow', ['ua' + s, 'uatwist' + s], ['fa' + s, 'twist' + s], 0.9),
                                 ('halfKnee', ['th' + s, 'thtwist' + s], ['sh' + s], 0.9),
                                 ('halfHip', ['hips', 'spine'], ['th' + s, 'thtwist' + s], 0.7)]:
                wp, wc = wsum(W, pa), wsum(W, ch)
                take = np.minimum(wp, wc) * k
                for n in pa: W[:, BI[n]] -= take * W[:, BI[n]] / np.maximum(wp, 1e-9)
                for n in ch: W[:, BI[n]] -= take * W[:, BI[n]] / np.maximum(wc, 1e-9)
                W[:, BI[h + s]] += 2 * take
        W = np.maximum(W, 0)
        return W / W.sum(1, keepdims=True)

    def joints(self, Jg):
        J = {c: Jg[self.B.jnames.index(g)].copy() for c, g in GMAP.items()}
        tips = {f + s: Jg[self.B.jnames.index(f'{l}_hand_{GFING[f]}_4')] for s, l in (('L', 'left'), ('R', 'right')) for f in FINGERS}
        return J, tips

    def mjoints(self, v):
        J = {c: self.M.joint(v, j) for c, j in MJOINT.items()}
        tips = {f + s: self.M.joint(v, f'{s.lower()}-finger-{fi+1}-4') for s in 'LR' for fi, f in enumerate(FINGERS)}
        return J, tips

    def mh_posed(self, v, J, tips):
        """Roughly pose a MakeHuman body (metres) onto GNM joints."""
        Jm, tm = self.mjoints(v)
        Ag = tpose_rotations(J, tips); Am = tpose_rotations(Jm, tm)
        child = {'ua': 'fa', 'fa': 'hand', 'th': 'sh', 'sh': 'ft', 'hand': 'fing'}
        ys_m = [Jm['thL'][1], Jm['uaL'][1], Jm['eyeL'][1]]; ys_g = [J['thL'][1], J['uaL'][1], J['eyeL'][1]]
        k = (ys_g[1] - ys_g[0]) / (ys_m[1] - ys_m[0])
        def torso(P):
            o = P.copy(); y = P[:, 1]
            o[:, 1] = np.interp(y, ys_m, ys_g) + np.minimum(y - ys_m[0], 0) * k + np.maximum(y - ys_m[2], 0) * k
            o[:, 0] *= k; o[:, 2] = (P[:, 2] - Jm['thL'][2]) * k + J['thL'][2]
            return o
        out = torso(v) * wsum(self.WM, TORSO + ['neck', 'head'])[:, None]
        for b in MMAP:
            if b in TORSO or b in ('neck', 'head'): continue
            w = self.WM[:, BI[b]]; sel = w > 0
            if not sel.any(): continue
            R = Ag[b].T @ Am[b]; base, s = b[:-1], b[-1]
            if base in child: c = child[base] + s; sc = np.linalg.norm(J[c] - J[b]) / np.linalg.norm(Jm[c] - Jm[b])
            elif base in ('ft', 'toe'): sc = k
            else: sc = np.linalg.norm(J['fing' + s] - J['hand' + s]) / np.linalg.norm(Jm['fing' + s] - Jm['hand' + s])
            out[sel] += ((v[sel] - Jm[b]) @ R.T * sc + J[b]) * w[sel, None]
        return out

    def register(self, v, V, J, tips, stiff=(200, 80, 30, 10, 4, 2)):
        """Non-rigidly fit MakeHuman vertices v (metres) onto GNM surface V."""
        X = self.mh_posed(v, J, tips)
        nb = mh.NB
        S = Surface(V, self.skinT[self.ext[self.skinT].all(1)])
        A = self.AM[:nb, :nb]; L = sparse.diags(np.asarray(A.sum(1)).ravel()) - A
        X0 = X[:nb]; D = np.zeros_like(X0)
        def lab(W):
            return np.stack([wsum(W, TORSO + ['neck', 'head']), wsum(W, ARM['L'] + HAND['L']), wsum(W, ARM['R'] + HAND['R']),
                             wsum(W, LEG['L'] + ['ftL', 'toeL']), wsum(W, LEG['R'] + ['ftR', 'toeR'])], 1)
        lm, lg = lab(self.WM[:nb]), lab(self.W)
        handm = wsum(self.WM[:nb], HAND['L'] + HAND['R'])
        for st in stiff:
            P = X0 + D; N = vnormals(P, self.M.T)
            ti, bw, d = S.closest(P, N, 24)
            tgt = S.point(ti, bw)
            agree = (S.interp(lg, ti, bw) * lm).sum(1)
            w = ((d < 0.06) & (agree > 0.25)).astype(float) * (1 - 0.7 * handm)
            sol = factorized((sparse.diags(w + 1e-4) + st * L).tocsc())
            D = np.stack([sol(w * (tgt[:, c] - X0[:, c])) for c in range(3)], 1)
        out = X.copy(); out[:nb] = X0 + D
        dd, ii = cKDTree(X0).query(X[nb:], k=8); ww = 1 / (dd + 0.005); ww /= ww.sum(1, keepdims=True)
        out[nb:] = X[nb:] + (D[ii] * ww[..., None]).sum(1)
        return out


@functools.lru_cache(None)
def model(): return Model()


@functools.lru_cache(None)
def corr():
    """For each GNM body vertex, a point on the MakeHuman surface."""
    def make():
        b = model(); B = b.B; J, tips = b.joints(B.J)
        v = b.M.shape(mh.macro(0.5)) * 0.1
        R = b.register(v, B.V, J, tips)
        S = Surface(R, b.M.T)
        ti, bw, d = S.closest(B.V, vnormals(B.V, b.skinT), 24)
        return dict(R=R, tri=b.M.T[ti], tuv=b.M.TUV[ti], bw=bw, d=d)
    return cached('corr1', make)


def from_mh(X):
    c = corr(); return (X[c['tri']] * c['bw'][..., None]).sum(1)
