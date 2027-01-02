"""Full-body model: GNM body geometry on the canonical rig, with a MakeHuman proxy registered to it
so that MakeHuman shape targets, skins and garments transfer across."""
import functools
import numpy as np
from scipy import sparse
from scipy.sparse.linalg import spsolve, factorized
from scipy.spatial import cKDTree
from geo import *
import gnm, mh
from rig import *

GMAP = {'hips': 'hips', 'spine': 'spine_1', 'chest': 'spine_2', 'upperChest': 'spine_3', 'neck': 'neck', 'head': 'head'}
MMAP = {'hips': 'pelvis', 'spine': 'spine_01', 'chest': 'spine_02', 'upperChest': 'spine_03', 'neck': 'neck_01', 'head': 'head'}
MJOINT = {'hips': 'pelvis', 'spine': 'spine-4', 'chest': 'spine-3', 'upperChest': 'spine-2', 'neck': 'neck', 'head': 'head'}
for s, l in (('L', 'left'), ('R', 'right')):
    m = s.lower()
    for c, g, w, j in [('eye', 'eye', None, 'eye'), ('shoulder', 'shoulder', 'clavicle', 'clavicle'), ('upperArm', 'arm', 'upperarm', 'shoulder'),
                       ('foreArm', 'elbow', 'lowerarm', 'elbow'), ('hand', 'hand', 'hand', 'hand'), ('thigh', 'leg', 'thigh', 'upper-leg'),
                       ('shin', 'knee', 'calf', 'knee'), ('foot', 'foot', 'foot', 'ankle'), ('toe', 'toe_base', 'ball', 'foot-1')]:
        GMAP[c + s] = f'{l}_{g}'; MJOINT[c + s] = f'{m}-{j}'
        if w: MMAP[c + s] = f'{w}_{m}'
    for fi, f in enumerate(FINGERS):
        for i in (1, 2, 3):
            GMAP[f'{f}{i}{s}'] = f'{l}_hand_{f}_{i}'; MMAP[f'{f}{i}{s}'] = f'{f}_0{i}_{m}'; MJOINT[f'{f}{i}{s}'] = f'{m}-finger-{fi+1}-{i}'


class Body:
    def __init__(self):
        B = self.B = gnm.body(); H = self.H = gnm.head()
        self.n = len(B.V); self.hm = gnm.head_map()
        self.skin = B.g('skin'); self.ishead = B.g('head')
        self.skinT = B.T[B.faces(self.skin)]; self.skinUV = B.TUV[B.faces(self.skin)]
        self.A = adjacency(B.Q[B.faces(self.skin, B.Q)], self.n)
        W = np.zeros((self.n, NBONE))
        for c, g in GMAP.items(): W[:, BI[c]] = B.W[:, B.jnames.index(g)]
        self.W = W / W.sum(1, keepdims=True)
        self.Wh = self.helper_weights()
        # MakeHuman side
        M = self.M = mh.base(); WM = np.zeros((len(M.v), NBONE))
        for c, g in MMAP.items():
            a = np.array(M.weights[g]); WM[a[:, 0].astype(int), BI[c]] += a[:, 1]
        a = np.array(M.weights['Root']).reshape(-1, 2)
        if len(a): WM[a[:, 0].astype(int), 0] += a[:, 1]
        self.WM = WM / np.maximum(WM.sum(1, keepdims=True), 1e-9)
        self.AM = adjacency(M.Q, len(M.v))

    def helper_weights(self):
        B = self.B; dn = [str(x) for x in B.z['deformation_rig/joint_names']]; DW = B.z['deformation_rig/skinning_weights'].T
        W = self.W.copy()
        col = lambda n: DW[:, dn.index(n)].astype(float)
        for s, l in (('L', 'left'), ('R', 'right')):
            def split(canon, src, parts):
                tot = sum(col(n) for n in src)
                for h, share in parts.items():
                    W[:, BI[h]] = self.W[:, BI[canon]] * share / np.maximum(tot, 1e-6)
                W[:, BI[canon]] = self.W[:, BI[canon]] - sum(W[:, BI[h]] for h in parts)
            a = [f'{l}_arm'] + [f'{l}_arm_twist_{i}' for i in (1, 2, 3)]
            split('upperArm' + s, a, {'uaTwist0' + s: col(a[0]) + 0.5 * col(a[1]), 'uaTwist1' + s: 0.5 * col(a[1]) + col(a[2]) + 0.5 * col(a[3])})
            a = [f'{l}_leg'] + [f'{l}_leg_twist_{i}' for i in (1, 2, 3)]
            split('thigh' + s, a, {'thTwist0' + s: col(a[0]) + 0.5 * col(a[1]), 'thTwist1' + s: 0.5 * col(a[1]) + col(a[2]) + 0.5 * col(a[3])})
            a = [f'{l}_elbow'] + [f'{l}_elbow_twist_{i}' for i in (1, 2, 3)]
            split('foreArm' + s, a, {'faTwist1' + s: 0.6 * col(a[1]) + col(a[2]), 'faTwist2' + s: col(a[3])})
            a = [f'{l}_knee'] + [f'{l}_knee_twist_{i}' for i in (1, 2, 3)]
            split('shin' + s, a, {'shTwist' + s: 0.5 * col(a[2]) + col(a[3])})
            # half-rotation helpers preserve volume where two segments blend
            for h, pa, ch, k in [('shoulderHalf', ['upperChest', 'chest', 'shoulder' + s], ['upperArm' + s, 'uaTwist0' + s, 'uaTwist1' + s], 0.8),
                                 ('elbowHalf', ['upperArm' + s, 'uaTwist1' + s], ['foreArm' + s, 'faTwist1' + s], 0.9),
                                 ('kneeHalf', ['thigh' + s, 'thTwist1' + s], ['shin' + s], 0.9),
                                 ('hipHalf', ['hips', 'spine'], ['thigh' + s, 'thTwist0' + s, 'thTwist1' + s], 0.7)]:
                wp, wc = wsum(W, pa), wsum(W, ch)
                take = np.minimum(wp, wc) * k
                for n in pa: W[:, BI[n]] -= take * W[:, BI[n]] / np.maximum(wp, 1e-9)
                for n in ch: W[:, BI[n]] -= take * W[:, BI[n]] / np.maximum(wc, 1e-9)
                W[:, BI[h + s]] += 2 * take
        W = np.maximum(W, 0)
        return W / W.sum(1, keepdims=True)

    # ---------------- joints
    def joints(self, Jg, V):
        J = {c: Jg[self.B.jnames.index(g)].copy() for c, g in GMAP.items()}
        tips = {f + s: Jg[self.B.jnames.index(f'{l}_hand_{f}_4')] for s, l in (('L', 'left'), ('R', 'right')) for f in FINGERS}
        return J, tips

    def mjoints(self, v):
        J = {c: self.M.joint(v, j) for c, j in MJOINT.items()}
        tips = {f + s: self.M.joint(v, f'{s.lower()}-finger-{fi+1}-4') for s in 'LR' for fi, f in enumerate(FINGERS)}
        return J, tips

    # ---------------- MakeHuman registration
    def mh_posed(self, v, J, tips):
        """Roughly pose a MakeHuman body (metres) onto GNM joints."""
        Jm, tm = self.mjoints(v)
        Ag = tpose_rotations(J, tips); Am = tpose_rotations(Jm, tm)
        child = {'upperArm': 'foreArm', 'foreArm': 'hand', 'thigh': 'shin', 'shin': 'foot', 'hand': 'middle1'}
        M = np.zeros((NBONE, 3, 4))
        # torso: piecewise vertical remap
        ys_m = [Jm['thighL'][1], Jm['upperArmL'][1], Jm['eyeL'][1]]; ys_g = [J['thighL'][1], J['upperArmL'][1], J['eyeL'][1]]
        k = (ys_g[1] - ys_g[0]) / (ys_m[1] - ys_m[0])
        def torso(P):
            o = P.copy(); y = P[:, 1]
            o[:, 1] = np.interp(y, ys_m, ys_g) + np.minimum(y - ys_m[0], 0) * k + np.maximum(y - ys_m[2], 0) * k
            o[:, 0] *= k; o[:, 2] = (P[:, 2] - Jm['thighL'][2]) * k + J['thighL'][2]
            return o
        out = np.zeros_like(v)
        tw = wsum(self.WM, TORSO + ['neck', 'head'])
        out += torso(v) * tw[:, None]
        for b in BONES[:NCANON]:
            if b in TORSO or b in ('neck', 'head', 'jaw', 'eyeL', 'eyeR'): continue
            w = self.WM[:, BI[b]]; sel = w > 0
            if not sel.any(): continue
            R = Ag[b].T @ Am[b]; base, s = b[:-1], b[-1]
            if base in child: c = child[base] + s; sc = np.linalg.norm(J[c] - J[b]) / np.linalg.norm(Jm[c] - Jm[b])
            elif base in ('foot', 'toe'): sc = k
            else: sc = np.linalg.norm(J['middle1' + s] - J['hand' + s]) / np.linalg.norm(Jm['middle1' + s] - Jm['hand' + s])
            out[sel] += ((v[sel] - Jm[b]) @ R.T * sc + J[b]) * w[sel, None]
        return out

    def register(self, v, V, J, tips, stiff=(200, 80, 30, 10, 4, 2), pins=None):
        """Non-rigidly fit MakeHuman vertices v (metres) onto GNM surface V."""
        X = self.mh_posed(v, J, tips)
        nb = mh.NB
        ext = self.B.g('skin_exterior')
        T = self.skinT[ext[self.skinT].all(1)]
        S = Surface(V, T)
        A = self.AM[:nb, :nb]; L = sparse.diags(np.asarray(A.sum(1)).ravel()) - A
        X0 = X[:nb]; D = np.zeros_like(X0)
        # region labels keep limbs from snapping to the torso
        def lab(W):
            return np.stack([wsum(W, TORSO + ['neck', 'head']), wsum(W, ARM['L'] + HAND['L']), wsum(W, ARM['R'] + HAND['R']),
                             wsum(W, LEG['L'] + ['footL', 'toeL']), wsum(W, LEG['R'] + ['footR', 'toeR'])], 1)
        lm, lg = lab(self.WM[:nb]), lab(self.W)
        handm = wsum(self.WM[:nb], HAND['L'] + HAND['R'])
        for st in stiff:
            P = X0 + D; N = vnormals(P, self.M.T)
            ti, bw, d = S.closest(P, N, 24)
            tgt = S.point(ti, bw)
            agree = (S.interp(lg, ti, bw) * lm).sum(1)
            w = ((d < 0.06) & (agree > 0.25)).astype(float) * (1 - 0.7 * handm)
            if pins is not None:
                idx, pos, pw = pins; tgt[idx] = pos; w[idx] = pw
            sol = factorized((sparse.diags(w + 1e-4) + st * L).tocsc())
            D = np.stack([sol(w * (tgt[:, c] - X0[:, c])) for c in range(3)], 1)
        out = X.copy(); out[:nb] = X0 + D
        # helpers follow the nearest body vertices
        dd, ii = cKDTree(X0).query(X[nb:], k=8); ww = 1 / (dd + 0.005); ww /= ww.sum(1, keepdims=True)
        out[nb:] = X[nb:] + (D[ii] * ww[..., None]).sum(1)
        return out


@functools.lru_cache(None)
def body(): return Body()


# ------------------------------------------------------------------ correspondence and shape fitting
def corr():
    """Fixed correspondence: for each GNM body vertex, a point on the MakeHuman surface."""
    def make():
        b = body(); B = b.B; J, tips = b.joints(B.J, B.V)
        v = b.M.shape(mh.macro(0.5)) * 0.1
        R = b.register(v, B.V, J, tips)
        S = Surface(R, b.M.T)
        N = vnormals(B.V, b.skinT)
        ti, bw, d = S.closest(B.V, N, 24)
        return dict(R=R, tri=b.M.T[ti], tuv=b.M.TUV[ti], bw=bw, d=d)
    return cached('corr1', make)


def from_mh(X):
    c = corr(); return (X[c['tri']] * c['bw'][..., None]).sum(1)


def gnm_fit(target, mask, ncomp=60, reg=2e-3, base=None, prior=None):
    """Least-squares GNM body coefficients matching target positions."""
    B = gnm.body(); idx = np.where(mask)[0][::3]
    base = B.V if base is None else base
    A = B.IB[61:61 + ncomp][:, idx].reshape(ncomp, -1).T.astype(float)
    y = (target[idx] - base[idx]).ravel()
    prior = np.zeros(ncomp) if prior is None else prior[:ncomp]
    lam = reg * len(idx) / 1000
    return np.linalg.solve(A.T @ A + lam * np.eye(ncomp), A.T @ y + lam * prior)
