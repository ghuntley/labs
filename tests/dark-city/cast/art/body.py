"""MakeHuman bodies brought into the shared T-pose."""
import numpy as np
from scipy.spatial import cKDTree
from common import adjacency, smooth, tris, normals, norm, sstep
from mh import Base, target_path, fit, carry
from rig import BIND, to_bind, BONES, BODY, PARENT, BI, MH, NB_, align, swing, rot, wsum, HANDS, ARMS, LEGS, FEET, TORSO

NB = 13380


def macro(sex=1.0, race=(0.8, 0.1, 0.1), muscle=0.0, weight=0.0, old=0.0, child=0.0, ideal=0.5):
    s = {}; M = 'macrodetails/'
    def add(k, w):
        if w > 0.01 and target_path(k): s[k] = s.get(k, 0) + w
    race = np.asarray(race, float) / sum(race)
    for g, gw in (('male', sex), ('female', 1 - sex)):
        for age, aw in (('young', 1 - old - child), ('old', old), ('child', child)):
            k0 = gw * aw
            if k0 < 0.01: continue
            for r, w in zip(('caucasian', 'asian', 'african'), race): add(f'{M}{r}-{g}-{age}', w * k0)
            wt = 'maxweight' if weight > 0 else 'minweight'; mu = 'maxmuscle' if muscle > 0 else 'minmuscle'
            a, b = abs(muscle), abs(weight)
            add(f'{M}universal-{g}-{age}-{mu}-averageweight', k0 * a * (1 - b))
            add(f'{M}universal-{g}-{age}-{mu}-{wt}', k0 * a * b)
            add(f'{M}universal-{g}-{age}-averagemuscle-{wt}', k0 * (1 - a) * b)
            add(f'{M}universal-{g}-{age}-averagemuscle-averageweight', k0 * (1 - a) * (1 - b))
            add(f'{M}proportions/{g}-{age}-averagemuscle-averageweight-idealproportions', k0 * ideal)
    return s


class Body:
    def __init__(self):
        self.b = b = Base(); n = len(b.v)
        W = np.zeros((n, NB_), np.float32)
        for k, lst in b.weights.items():
            if lst: a = np.array(lst); W[a[:, 0].astype(int), BI[MH[k]]] += a[:, 1]
        s = W.sum(1, keepdims=True); self.has_w = s[:, 0] > 0
        W = W / np.maximum(s, 1e-9)
        miss = ~self.has_w
        if miss.any(): W[miss] = W[cKDTree(b.v[:NB]).query(b.v[miss])[1]]
        self.W = W
        fs = b.faces_of('body')
        self.quads = np.array([[c[0] for c in f] for f in fs]); self.quv = np.array([[c[1] for c in f] for f in fs])
        self.T, self.TU = tris(self.quads), tris(self.quv)
        self.adj = adjacency(self.quads, NB)
        self.respread()

    def respread(self):
        """The stock spine weights belong to joints bunched low in the torso. Share them out again to suit evenly spaced joints."""
        j, _ = self.joints(self.b.v)
        ys = [j[b][1] for b in ('hips', 'spine', 'chest', 'upperChest', 'neck')]
        # each bone owns the span from its joint to the next; blend across the joints
        y = self.b.v[:, 1]; ids = [BI[b] for b in ('hips', 'spine', 'chest', 'upperChest')]
        tot = self.W[:, ids].sum(1)
        mids = [(ys[i] + ys[i + 1]) / 2 for i in range(4)]; mids[0] = ys[0] - (ys[1] - ys[0]) * .2
        mids[3] = ys[3] + (ys[4] - ys[3]) * .35
        new = np.stack([np.interp(y, mids, np.eye(4)[i]) for i in range(4)], 1)
        new = new * new * (3 - 2 * new); new /= new.sum(1, keepdims=True)
        self.W[:, ids] = new * tot[:, None]

    def joints(self, v):
        J = lambda n: self.b.joint(v, 'joint-' + n)
        j = {'hips': J('pelvis'), 'spine': J('spine-4'), 'chest': J('spine-3'), 'upperChest': J('spine-2'), 'neck': J('neck'), 'head': J('head')}
        lo, hi = j['spine'][1], j['neck'][1]
        for name, t in (('chest', 0.3), ('upperChest', 0.6)): j[name] = np.array([0, lo + (hi - lo) * t, j[name][2]])
        tips = {}
        for s, m in (('L', 'l'), ('R', 'r')):
            j['shoulder' + s] = J(f'{m}-clavicle'); j['upperArm' + s] = J(f'{m}-shoulder'); j['foreArm' + s] = J(f'{m}-elbow'); j['hand' + s] = J(f'{m}-hand')
            j['thumb' + s] = J(f'{m}-finger-1-1'); j['thumb2' + s] = J(f'{m}-finger-1-2'); tips['thumb' + s] = J(f'{m}-finger-1-4')
            j['index' + s] = J(f'{m}-finger-2-1'); j['index2' + s] = J(f'{m}-finger-2-2'); tips['index' + s] = J(f'{m}-finger-2-4')
            avg = lambda k: np.mean([J(f'{m}-finger-{f}-{k}') for f in (3, 4, 5)], 0)
            j['fingers' + s] = avg(1); j['fingers2' + s] = avg(2); tips['fingers' + s] = avg(4)
            tips['pinky' + s] = J(f'{m}-finger-5-1'); tips['mid' + s] = J(f'{m}-finger-3-1')
            j['thigh' + s] = J(f'{m}-upper-leg'); j['shin' + s] = J(f'{m}-knee'); j['foot' + s] = J(f'{m}-ankle'); j['toe' + s] = J(f'{m}-foot-1')
        return j, tips

    def tpose(self, v):
        j, tips = self.joints(v); R = {b: np.eye(3) for b in BODY}
        fwd, up, down = np.array([0, 0, 1.]), np.array([0, 1, 0.]), np.array([0, -1, 0.])
        for s, sg in (('L', 1), ('R', -1)):
            out = np.array([sg, 0, 0.]); ua, fa, ha = j['upperArm' + s], j['foreArm' + s], j['hand' + s]
            across = norm(j['index' + s] - tips['pinky' + s])
            R['hand' + s] = align(tips['mid' + s] - ha, across, out, fwd)
            R['foreArm' + s] = align(ha - fa, across, out, fwd)
            R['upperArm' + s] = align(fa - ua, norm(np.cross(fa - ua, ha - fa)), out, -up * sg)
            for f in ('index', 'fingers'):
                R[f + s] = align(j[f + '2' + s] - j[f + s], across, out, fwd)
                R[f + '2' + s] = align(tips[f + s] - j[f + '2' + s], across, out, fwd)
            tdir = norm([sg * 0.75, -0.25, 0.6]); Rh = R['hand' + s]
            R['thumb' + s] = swing(Rh @ (j['thumb2' + s] - j['thumb' + s]), tdir) @ Rh
            R['thumb2' + s] = swing(Rh @ (tips['thumb' + s] - j['thumb2' + s]), tdir) @ Rh
            R['thigh' + s] = swing(j['shin' + s] - j['thigh' + s], down)
            R['shin' + s] = swing(j['foot' + s] - j['shin' + s], down)
        dst = {}
        for b in BODY:
            p = PARENT[b]; dst[b] = j[b].copy() if p is None else dst[p] + R[p] @ (j[b] - j[p])
        return R, j, dst

    def apply(self, v, xf, W=None):
        R, src, dst = xf; W = self.W if W is None else W; out = np.zeros_like(v)
        for b in BODY:
            w = W[:, BI[b]]; m = w > 0
            if m.any(): out[m] += ((v[m] - src[b]) @ R[b].T + dst[b]) * w[m, None]
        return out


_B = None
def body():
    global _B
    if _B is None: _B = Body()
    return _B


class Frame:
    """One body shape in the bound pose, feet on the floor."""
    def __init__(self, spec, height=1.8, like=None):
        B = self.B = body()
        self.raw = B.b.shape(spec) if isinstance(spec, dict) else spec
        R, src, dst = B.tpose(self.raw)
        self.xf = ({b: BIND[b] @ R[b] for b in BODY}, src, to_bind(dst))
        p = B.apply(self.raw, self.xf)
        if like is None:
            lo, hi = p[:NB, 1].min(), p[:NB, 1].max(); self.k = height / (hi - lo); self.off = np.array([0, lo, dst['hips'][2]])
        else: self.k, self.off = like.k, like.off.copy()
        self.v = self.f(p)                                   # bound pose
        self.J = {b: self.f(q) for b, q in dst.items()}      # T-pose joints
        self.JB = {b: self.f(q) for b, q in self.xf[2].items()}
        self.h = float(self.v[:NB, 1].max()); self.u = self.h / 1.8
        self.n = normals(self.v[:NB], B.T)
        el, er = self.f(self.raw[B.b.groups['helper-l-eye']]), self.f(self.raw[B.b.groups['helper-r-eye']])
        self.eyeL, self.eyeR, self.eyeRad = el.mean(0), er.mean(0), np.ptp(el[:, 1]) / 2
        self.eye = (self.eyeL + self.eyeR) / 2

    def f(self, q): return (q - self.off) * self.k
    def joint(self, n): return self.f(self.B.b.joint(self.raw, 'joint-' + n))
    def group(self, n): return self.f(self.raw[self.B.b.groups[n]])

    def wear(self, p):
        W = np.maximum(carry(p, self.B.W), 0); W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
        return self.f(self.B.apply(fit(p, self.raw), self.xf, W)), W
