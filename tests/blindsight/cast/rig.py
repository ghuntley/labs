"""The canonical rig of games/blindsight/js/gfx/core/rig.js and a MakeHuman body posed on it."""
import functools, re, os, json
import numpy as np
from geo import *
import mh

_src = open(os.path.join(HERE, '../../../games/blindsight/js/gfx/core/rig.js')).read()
BONES = json.loads(re.search(r'BONES = (\[.*?\])', _src).group(1))
PAR = json.loads(re.search(r'PARENTS = (\[.*?\])', _src).group(1))
BI = {b: i for i, b in enumerate(BONES)}
NBONE = len(BONES)
FING = [('thumb', 'thumb'), ('idx', 'index'), ('fing', 'middle'), ('ring', 'ring'), ('pinky', 'pinky')]
SUF = ['', '2', '3']


def side(*n): return [x + s for x in n for s in 'LR']
def hand(s): return ['hand' + s] + [f + k + s for f, _ in FING for k in SUF]
HANDS = hand('L') + hand('R')
ARMS = side('ua', 'fa', 'twist', 'uatwist')
LEGS = side('th', 'sh', 'thtwist')
FEET = side('ft', 'toe')
TORSO = ['hips', 'spine', 'chest', 'chest2', 'clavL', 'clavR']
def wsum(W, names): return W[:, [BI[n] for n in names]].sum(1)


MAP = {'hips': ('pelvis', 'pelvis'), 'spine': ('spine_01', 'spine-4'), 'chest': ('spine_02', 'spine-3'), 'chest2': ('spine_03', 'spine-2'), 'neck': ('neck_01', 'neck'), 'head': ('head', 'head')}
for s in 'LR':
    m = s.lower()
    for c, w, j in [('clav', 'clavicle', 'clavicle'), ('ua', 'upperarm', 'shoulder'), ('fa', 'lowerarm', 'elbow'), ('hand', 'hand', 'hand'),
                    ('th', 'thigh', 'upper-leg'), ('sh', 'calf', 'knee'), ('ft', 'foot', 'ankle'), ('toe', 'ball', 'foot-1')]:
        MAP[c + s] = (f'{w}_{m}', f'{m}-{j}')
    for i, (f, mf) in enumerate(FING):
        for k in range(3): MAP[f + SUF[k] + s] = (f'{mf}_0{k+1}_{m}', f'{m}-finger-{i+1}-{k+1}')


@functools.lru_cache(None)
def base_weights():
    M = mh.base(); W = np.zeros((len(M.v), NBONE))
    for c, (w, _) in MAP.items():
        a = np.array(M.weights[w]); W[a[:, 0].astype(int), BI[c]] += a[:, 1]
    a = np.array(M.weights.get('Root', [])).reshape(-1, 2)
    if len(a): W[a[:, 0].astype(int), 0] += a[:, 1]
    s = W.sum(1, keepdims=True)
    return W / np.maximum(s, 1e-9)


def top4(W):
    top = np.argsort(-W, 1)[:, :4]
    tw = np.take_along_axis(W, top, 1); tw = tw / np.maximum(tw.sum(1, keepdims=True), 1e-9)
    q = np.round(tw * 255).astype(int); q[:, 0] += 255 - q.sum(1); top[q == 0] = 0
    return top.astype(np.uint8), q.astype(np.uint8)


def lbs(V, W, M):
    out = np.zeros_like(V)
    for b in range(W.shape[1]):
        w = W[:, b]; k = w > 1e-5
        if k.any(): out[k] += (V[k] @ M[b][:, :3].T + M[b][:, 3]) * w[k, None]
    return out


class Form:
    """A MakeHuman body in T-pose, in metres, feet on y = 0."""
    def __init__(self, spec, height):
        M = self.M = mh.base(); self.h = height; self.u = height / 1.75
        raw = self.raw = M.shape(spec)
        J = {c: M.joint(raw, j) for c, (_, j) in MAP.items()}
        lo, hi = J['spine'][1], J['neck'][1]
        for n, t in (('chest', 0.3), ('chest2', 0.58)): J[n] = np.array([0, lo + (hi - lo) * t, J[n][2]])
        tips = {f + s: M.joint(raw, f'{s.lower()}-finger-{i+1}-4') for s in 'LR' for i, (f, _) in enumerate(FING)}
        A = {b: np.eye(3) for b in BONES}
        for s, g in (('L', 1), ('R', -1)):
            X = np.array([g, 0, 0.]); Z = np.array([0, 0, 1.]); U = np.array([0, 1, 0.])
            ua, fa, ha = J['ua' + s], J['fa' + s], J['hand' + s]
            across = norm(J['idx' + s] - J['pinky' + s])
            H = align(norm(J['fing' + s] - ha), across, X, Z); A['hand' + s] = H
            A['fa' + s] = align(ha - fa, across, X, Z)
            A['ua' + s] = align(fa - ua, norm(np.cross(fa - ua, ha - fa)), X, -U * g)
            for f, _ in FING:
                pts = [J[f + k + s] for k in SUF] + [tips[f + s]]
                for k in range(3):
                    d = pts[k + 1] - pts[k]
                    A[f + SUF[k] + s] = swing(H @ d, norm([g * 0.75, -0.25, 0.6])) @ H if f == 'thumb' else align(d, across, X, Z)
            A['th' + s] = swing(J['sh' + s] - J['th' + s], -U); A['sh' + s] = swing(J['ft' + s] - J['sh' + s], -U)
        JT = {}
        Mx = np.zeros((NBONE, 3, 4))
        for i, b in enumerate(BONES):
            if b not in J: continue
            p = BONES[PAR[i]] if PAR[i] >= 0 else None
            JT[b] = J[b].copy() if p is None else JT[p] + A[p] @ (J[b] - J[p])
            Mx[i, :, :3] = A[b]; Mx[i, :, 3] = JT[b] - A[b] @ J[b]
        self.Mx = Mx; self.W = base_weights()
        P = lbs(raw, self.W, Mx)
        lo, hi = P[:mh.NB, 1].min(), P[:mh.NB, 1].max(); self.k = height / (hi - lo); self.off = np.array([0, lo, JT['hips'][2]])
        self.V = self.f(P); self.J = {b: self.f(p) for b, p in JT.items()}
        for s in 'LR':
            for f, _ in FING:
                i = BI[f + '3' + s]; self.J[f + 'tip' + s] = self.f(Mx[i, :, :3] @ tips[f + s] + Mx[i, :, 3])
            self.J['uatwist' + s] = lerp(self.J['ua' + s], self.J['fa' + s], 0.3)
            self.J['twist' + s] = lerp(self.J['fa' + s], self.J['hand' + s], 0.6)
            self.J['thtwist' + s] = lerp(self.J['th' + s], self.J['sh' + s], 0.3)
        self.T = M.T; self.A = adjacency(M.Q, len(raw))
        self.N = vnormals(self.V, self.T)

    def f(self, q): return (q - self.off) * self.k

    def group(self, n): return self.V[self.M.groups[n]]

    def fit(self, p):
        """A MakeHuman proxy fitted and posed: positions and weights."""
        raw = mh.fit(p, self.raw)
        W = np.maximum((self.W[p['refs']] * p['w'][..., None]).sum(1), 0); W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
        return self.f(lbs(raw, W, self.Mx)), W

    def twist(self, V, W):
        """Hand part of each limb's weight to its twist bone."""
        W = W.copy(); J = self.J
        for s in 'LR':
            for b, c, t, a0, a1 in (('ua', 'fa', 'uatwist', 0.7, 0.1), ('fa', 'hand', 'twist', 0.2, 0.9), ('th', 'sh', 'thtwist', 0.7, 0.1)):
                p0, p1 = J[b + s], J[c + s]; d = p1 - p0
                u = (V - p0) @ d / (d @ d); k = ss(a0, a1, u)
                w = W[:, BI[b + s]] * k; W[:, BI[t + s]] += w; W[:, BI[b + s]] -= w
        return W

    def near(self, V, allow=None, k=8):
        from scipy.spatial import cKDTree
        idx = np.arange(mh.NB)
        if allow is not None: idx = idx[wsum(self.W[idx], allow) > 0.5]
        d, i = cKDTree(self.V[idx]).query(V, k=k); w = 1 / (d + 0.01)
        return (self.W[idx[i]] * w[..., None]).sum(1) / w.sum(1)[:, None]

    def joints(self): return np.array([self.J[b] for b in BONES])


def rigid(n, bone):
    W = np.zeros((n, NBONE)); W[:, BI[bone]] = 1; return W
