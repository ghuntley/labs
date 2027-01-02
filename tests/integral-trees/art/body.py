"""Turns MakeHuman bodies into the canonical T-posed shared body."""
import numpy as np
from scipy import sparse
from mh import Base
from rig import BONES, PARENT, BI, MH, norm, align, swing, rot

NB = 13380


class Body:
    def __init__(self):
        self.b = b = Base()
        n = len(b.v)
        W = np.zeros((n, len(BONES)))
        for k, lst in b.weights.items():
            if not lst: continue
            a = np.array(lst); W[a[:, 0].astype(int), BI[MH[k]]] += a[:, 1]
        s = W.sum(1, keepdims=True); self.has_w = s[:, 0] > 0
        self.W = W / np.maximum(s, 1e-9)
        self.quads = np.array([[c[0] for c in f] for f in b.faces_of('body')])
        self.quv = np.array([[c[1] for c in f] for f in b.faces_of('body')])
        self.adj = adjacency(self.quads, NB)

    def joints(self, v):
        J = lambda n: self.b.joint(v, 'joint-' + n)
        j = {'hips': J('pelvis'), 'spine': J('spine-4'), 'chest': J('spine-3'), 'upperChest': J('spine-2'), 'neck': J('neck'), 'head': J('head')}
        # The stock chest joints sit low; spread them over the torso for nicer bending.
        lo, hi = j['spine'][1], j['neck'][1]
        for name, t in (('chest', 0.3), ('upperChest', 0.58)):
            j[name] = np.array([0, lo + (hi - lo) * t, j[name][2]])
        tips = {}
        for s, m in (('L', 'l'), ('R', 'r')):
            j['shoulder' + s] = J(f'{m}-clavicle'); j['upperArm' + s] = J(f'{m}-shoulder'); j['foreArm' + s] = J(f'{m}-elbow'); j['hand' + s] = J(f'{m}-hand')
            j['thumb' + s] = J(f'{m}-finger-1-1'); j['thumb2' + s] = J(f'{m}-finger-1-2'); tips['thumb' + s] = J(f'{m}-finger-1-4')
            j['index' + s] = J(f'{m}-finger-2-1'); j['index2' + s] = J(f'{m}-finger-2-2'); tips['index' + s] = J(f'{m}-finger-2-4'); tips['index3' + s] = J(f'{m}-finger-2-3')
            avg = lambda k: np.mean([J(f'{m}-finger-{f}-{k}') for f in (3, 4, 5)], 0)
            j['fingers' + s] = avg(1); j['fingers2' + s] = avg(2); tips['fingers' + s] = avg(4); tips['fingers3' + s] = avg(3)
            tips['pinky' + s] = J(f'{m}-finger-5-1'); tips['mid' + s] = J(f'{m}-finger-3-1')
            j['thigh' + s] = J(f'{m}-upper-leg'); j['shin' + s] = J(f'{m}-knee'); j['foot' + s] = J(f'{m}-ankle'); j['toe' + s] = J(f'{m}-foot-1')
        return j, tips

    def tpose(self, v, stretch=None):
        """Returns per-bone (R, src, dst) taking the A-pose into a T-pose."""
        j, tips = self.joints(v)
        R = {b: np.eye(3) for b in BONES}
        for s, sg in (('L', 1), ('R', -1)):
            out = np.array([sg, 0, 0.]); fwd = np.array([0, 0, 1.]); up = np.array([0, 1, 0.])
            ua, fa, ha = j['upperArm' + s], j['foreArm' + s], j['hand' + s]
            hd = norm(tips['mid' + s] - ha)
            across = norm(j['index' + s] - tips['pinky' + s])  # toward the thumb side
            # palm normal
            R['hand' + s] = align(hd, across, out, fwd)
            R['foreArm' + s] = align(ha - fa, across, out, fwd)
            # upper arm: keep the elbow hinge consistent with the forearm
            hinge = norm(np.cross(fa - ua, ha - fa))
            R['upperArm' + s] = align(fa - ua, hinge, out, -up * sg)
            for f in ('index', 'fingers'):
                R[f + s] = align(j[f + '2' + s] - j[f + s], across, out, fwd)
                R[f + '2' + s] = align(tips[f + s] - j[f + '2' + s], across, out, fwd)
            tdir = norm(np.array([sg * 0.75, -0.25, 0.6]))
            Rh = R['hand' + s]
            R['thumb' + s] = swing(Rh @ (j['thumb2' + s] - j['thumb' + s]), tdir) @ Rh
            R['thumb2' + s] = swing(Rh @ (tips['thumb' + s] - j['thumb2' + s]), tdir) @ Rh
            down = np.array([0, -1, 0.])
            R['thigh' + s] = swing(j['shin' + s] - j['thigh' + s], down)
            R['shin' + s] = swing(j['foot' + s] - j['shin' + s], down)
        if stretch:
            for b in BONES: R[b] = np.diag(stretch.get(b, (1, 1, 1))) @ R[b]
        dst = {}
        for b in BONES:
            p = PARENT[b]
            dst[b] = j[b].copy() if p is None else dst[p] + R[p] @ (j[b] - j[p])
        return R, j, dst

    def apply(self, v, xf, W=None):
        R, src, dst = xf; W = self.W if W is None else W
        out = np.zeros_like(v)
        for b in BONES:
            w = W[:, BI[b]]; m = w > 0
            if m.any(): out[m] += ((v[m] - src[b]) @ R[b].T + dst[b]) * w[m, None]
        return out

    def posed(self, spec, height=1.78, stretch=None):
        v = self.b.shape(spec)
        xf = self.tpose(v, stretch)
        p = self.apply(v, xf)
        lo = p[:NB, 1].min(); hi = p[:NB, 1].max(); k = height / (hi - lo)
        off = np.array([0, lo, xf[2]['hips'][2]])
        f = lambda q: (q - off) * k
        return dict(v=f(p), raw=v, xf=xf, f=f, k=k, J={b: f(q) for b, q in xf[2].items()})


def adjacency(quads, n):
    e = np.concatenate([quads[:, [i, (i + 1) % quads.shape[1]]] for i in range(quads.shape[1])])
    e = e[(e < n).all(1)]
    A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)).tocsr()
    A = ((A + A.T) > 0).astype(float)
    return A


def smooth(x, A, it=1, k=0.5):
    d = np.asarray(A.sum(1)).ravel(); Dinv = sparse.diags(1 / np.maximum(d, 1)); M = Dinv @ A
    for _ in range(it): x = x * (1 - k) + (M @ x) * k
    return x


def tris(q):
    return np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]) if q.shape[1] == 4 else q


def normals(v, t):
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    n = np.zeros_like(v)
    for i in range(3): np.add.at(n, t[:, i], fn)
    return norm(n)
