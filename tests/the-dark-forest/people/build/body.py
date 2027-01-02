"""Bodies from MakeHuman (CC0). Garments are cut in an A-pose with straight legs (`V`, `J`); the game binds them
in the T-pose (`JT`) that the shared motion expects."""
import functools, zlib
import numpy as np
from geo import *
import geo, mh
from rig import *
from rig import norm, align, swing

NB = mh.NB


def mats(R, src, dst):
    M = np.zeros((NBONE, 3, 4))
    for b in BONES[:NCANON]: M[BI[b], :, :3] = R[b]; M[BI[b], :, 3] = dst[b] - R[b] @ src[b]
    return M


class Body:
    def __init__(self):
        self.M = M = mh.base(); self.n = n = len(M.v)
        W = np.zeros((n, NBONE))
        for k, lst in M.weights.items():
            if not lst: continue
            a = np.array(lst); W[a[:, 0].astype(int), BI[MH[k]]] += a[:, 1]
        s = W.sum(1, keepdims=True); self.has_w = s[:, 0] > 0
        self.W = W / np.maximum(s, 1e-9)
        self.T = M.T; self.TUV = M.TUV; self.A = adjacency(M.Q, n)
        self.skin = np.arange(n) < NB
        self.Wh = self.helper_weights()

    def helper_weights(self):
        V = self.M.v * 0.1; J, _ = self.joints(V); W = self.W.copy()
        def along(a, b):
            d = J[b] - J[a]; return ((V - J[a]) @ d) / (d @ d)
        for s in 'LR':
            for h, c, e, k in (('uaTwist', 'upperArm', 'foreArm', lambda t: ss(0.6, 0.05, t)), ('faTwist', 'foreArm', 'hand', lambda t: ss(0.3, 0.95, t)),
                               ('thTwist', 'thigh', 'shin', lambda t: ss(0.6, 0.05, t))):
                f = k(along(c + s, e + s)) * 0.9
                W[:, BI[h + s]] = W[:, BI[c + s]] * f; W[:, BI[c + s]] *= 1 - f
            for h, pa, ch, k in [('shoulderHalf', ['upperChest', 'chest', 'shoulder' + s], ['upperArm' + s, 'uaTwist' + s], 0.8),
                                 ('elbowHalf', ['upperArm' + s], ['foreArm' + s, 'faTwist' + s], 0.9),
                                 ('kneeHalf', ['thigh' + s], ['shin' + s], 0.9),
                                 ('hipHalf', ['hips', 'spine'], ['thigh' + s, 'thTwist' + s], 0.7)]:
                wp, wc = wsum(W, pa), wsum(W, ch); take = np.minimum(wp, wc) * k
                for n in pa: W[:, BI[n]] -= take * W[:, BI[n]] / np.maximum(wp, 1e-9)
                for n in ch: W[:, BI[n]] -= take * W[:, BI[n]] / np.maximum(wc, 1e-9)
                W[:, BI[h + s]] += 2 * take
        W = np.maximum(W, 0)
        return W / np.maximum(W.sum(1, keepdims=True), 1e-9)

    def joints(self, v):
        J = lambda n: self.M.joint(v, n)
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

    def tpose(self, v):
        """Returns per-bone (R, src, dst) taking the A-pose into a T-pose."""
        j, tips = self.joints(v)
        R = {b: np.eye(3) for b in BONES[:NCANON]}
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
        dst = {}
        for b in BONES[:NCANON]:
            p = PARENT[b]
            dst[b] = j[b].copy() if p is None else dst[p] + R[p] @ (j[b] - j[p])
        return R, j, dst



@functools.lru_cache(None)
def body(): return Body()


def make(spec, height):
    """spec: MakeHuman targets. Returns the body in bind (A) pose and the transforms into the T-pose."""
    b = body(); raw = b.M.shape(spec)
    R, src, dst = b.tpose(raw)
    T0 = lbs(raw, b.W, mats(R, src, dst))
    lo, hi = T0[:NB, 1].min(), T0[:NB, 1].max(); k = height / (hi - lo)
    off = np.array([0, lo, dst['hips'][2]]); f = lambda q: (q - off) * k
    JT = {n: f(p) for n, p in dst.items()}; S = {n: f(p) for n, p in src.items()}
    # bind pose: legs straight, arms as modelled
    A = {n: (R[n] if n.startswith(('thigh', 'shin')) else np.eye(3)) for n in R}
    J = {}
    for n in BONES[:NCANON]:
        p = PARENT[n]; J[n] = S[n].copy() if p is None else J[p] + A[p] @ (S[n] - S[p])
    V = lbs(f(raw), b.W, mats(A, S, J))
    toT = mats({n: R[n] @ A[n].T for n in R}, J, JT)
    for h, *_ in HELPERS:
        at = AT[h[:-1]] + h[-1]; JT[h] = JT[at].copy(); J[h] = J[at].copy()
    return dict(V=V, J=J, JT=JT, toT=toT, height=height, k=k, raw=raw, VT=f(T0))


def to_t(bd, V, W): return lbs(np.asarray(V, float), canon_w(W), bd['toT'])


def dir_t(bd, N, W):
    M = bd['toT'].copy(); M[:, :, 3] = 0; return geo.norm(lbs(np.asarray(N, float), canon_w(W), M))


def stand():
    r = geo.rot
    return {'upperArmL': r([0, 0, 1], -1.3), 'upperArmR': r([0, 0, 1], 1.3), 'foreArmL': r([0, 1, 0], -0.2), 'foreArmR': r([0, 1, 0], 0.2)}


def posed(bd, V, W, local=None):
    """T-pose vertices -> a preview pose."""
    return lbs(V, canon_w(W), pose_mats(bd['JT'], local or stand()))


AS = (0.3, 0.7, 0)
# Reference builds. Garments are cut on one of these and refitted to the others at runtime.
FORMS = {
    'm':      (dict(male=1, muscle=0.1, weight=-0.1, race=AS), 1.78, {}),
    'm_lean': (dict(male=1, muscle=0.0, weight=-0.6, race=AS), 1.78, {}),
    'm_fit':  (dict(male=1, muscle=0.5, weight=-0.2, race=AS), 1.78, {}),
    'm_bulk': (dict(male=1, muscle=0.6, weight=0.5, age=0.3, race=AS), 1.78, {}),
    'm_heavy': (dict(male=1, muscle=0.1, weight=1.0, age=0.4, race=AS), 1.78, {'stomach/stomach-pregnant-incr': 0.4}),
    'm_old':  (dict(male=1, muscle=-0.3, weight=-0.4, age=0.8, race=AS), 1.78, {}),
    'f':      (dict(male=0, muscle=0.0, weight=-0.2, race=AS), 1.66, {}),
    'f_lean': (dict(male=0, muscle=0.1, weight=-0.5, race=AS), 1.66, {}),
    'f_full': (dict(male=0, muscle=0.0, weight=0.4, age=0.4, race=AS), 1.66, {}),
    'f_old':  (dict(male=0, muscle=-0.3, weight=-0.4, age=0.8, race=AS), 1.66, {}),
    'child':  (dict(male=0.3, child=1.0, race=AS), 1.14, {}),
}


@functools.lru_cache(None)
def form(name):
    m, h, extra = FORMS[name]
    return cached(f'form_{name}_{zlib.crc32(repr(FORMS[name]).encode())}', lambda: make({**mh.macro(**m), **extra}, h))


@functools.lru_cache(None)
def head_corr():
    """Where each vertex of the template head lies on the MakeHuman mesh: (triangle ids, weights)."""
    def make():
        import skin
        X, w = skin.mh_points(); b = body()
        ti, bw, _ = Surface(b.M.v * 0.1, b.T).closest(X)
        return b.T[ti], bw
    return cached('headcorr1', make)


def on_body(A):
    """Carry a per-vertex quantity of the MakeHuman mesh onto the head's vertices."""
    tri, bw = head_corr()
    return (A[tri] * (bw if A.ndim == 1 else bw[..., None])).sum(1)


@functools.lru_cache(None)
def head_frame(name):
    """(offset, scale) taking template head space onto a form."""
    import model
    H = model.head(); k = np.where(H.g('hockey_mask') & (skin_w() > 0.5))[0]
    A, B = H.V[k], on_body(form(name)['V'])[k]
    ca, cb = A.mean(0), B.mean(0)
    s = np.sqrt(((B - cb) ** 2).sum() / ((A - ca) ** 2).sum())
    off = cb - ca * s; off[0] = 0
    return off, float(s)


def skin_w():
    import skin
    return skin.mh_points()[1]


@functools.lru_cache(None)
def neck_blend():
    """1 where the head's own shape rules, 0 at the rim where it meets the body."""
    import model, lids
    from scipy.spatial import cKDTree
    H = model.head(); V = H.V; bl = loops(lids.skin_tris())[0]
    d = cKDTree(V[bl]).query(V)[0]
    jaw = ss(0.175, 0.2, V[:, 1]) * ss(0.03, 0.07, V[:, 2])
    w = np.maximum(ss(0.0, 0.07, d) * ss(0.12, 0.21, V[:, 1]), jaw * ss(0.0, 0.04, d))
    w[~H.g('skin')] = 1
    return smooth(w, lids.adj(), 5) * (d > 1e-6)


def placed_head(name):
    """The template head seated on a form."""
    import model
    H = model.head(); off, s = head_frame(name); w = neck_blend()[:, None]
    return lerp(on_body(form(name)['V']), H.V * s + off, w)
