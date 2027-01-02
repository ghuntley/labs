"""A shared join through the neck, so that any head fits any body of the same sex.

Every avatar's neck is sliced along one curve per sex. The part below (the yoke) stays with the
body and the part above with the head. Near the curve both are drawn onto one shared outline and
given shared skin weights, normals and occlusion.
"""
import json, os
import numpy as np
from scipy import ndimage
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from rig import *

K = 48  # samples around the neck
# axis z, height of the cut in front and behind, blend above and below, depth of the yoke strip
# height of the cut from the front to the back of the neck, just above the highest collars
CUT = {'m': dict(cz=0.003, up=0.024, down=0.04, depth=0.12, curve=[1.526, 1.532, 1.541, 1.550, 1.559, 1.566, 1.572, 1.578, 1.583, 1.587, 1.589, 1.591, 1.592]),
       'f': dict(cz=-0.057, up=0.032, down=0.05, depth=0.13, curve=[1.452, 1.455, 1.458, 1.461, 1.464, 1.469, 1.475, 1.484, 1.493, 1.497, 1.500, 1.502, 1.503])}
TABLE = os.path.join(HERE, 'neck.json')


def smooth(t):
    t = np.clip(t, 0, 1); return t * t * (3 - 2 * t)


class Cut:
    def __init__(self, sex, table=None):
        self.sex = sex; c = CUT[sex]; self.__dict__.update(c)
        self.table = table

    def ang(self, p): return np.arctan2(p[..., 0], p[..., 2] - self.cz)
    def rad(self, p): return np.hypot(p[..., 0], p[..., 2] - self.cz)
    def h(self, a): return np.interp(np.abs(a), np.linspace(0, np.pi, len(self.curve)), self.curve)
    def f(self, p): return p[..., 1] - self.h(self.ang(p))

    def look(self, key, a):
        """Sample a per-angle table."""
        T = np.asarray(self.table[key]); x = (a / (2 * np.pi) % 1) * K
        i = np.floor(x).astype(int) % K; t = x - np.floor(x)
        if T.ndim == 2: t = t[..., None]
        return T[i] * (1 - t) + T[(i + 1) % K] * t

    def at(self, a, r, dy=0.0):
        return np.stack([np.sin(a) * r, self.h(a) + dy, self.cz + np.cos(a) * r], -1)


def comps(tri, nv):
    e = np.concatenate([tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]])
    return connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(nv, nv)), directed=False)[1]


class Mesh:
    """Growable copy of a body's mesh."""
    def __init__(self, B):
        self.pos = [p for p in B.pos]; self.W = [w for w in B.W]
        self.tri = [list(t) for t in B.tri]; self.uv = [u for u in B.uv]; self.nrm = [n for n in B.nrm]
        self.part = list(B.part); self.src = list(range(len(B.tri)))

    def vert(self, p, w):
        self.pos.append(np.asarray(p, float)); self.W.append(np.asarray(w, float)); return len(self.pos) - 1

    def add(self, t, uv, n, part, src):
        self.tri.append(list(t)); self.uv.append(np.asarray(uv)); self.nrm.append(np.asarray(n)); self.part.append(part); self.src.append(src)
        return len(self.tri) - 1

    def arrays(self):
        return dict(pos=np.array(self.pos), W=np.array(self.W), tri=np.array(self.tri, int).reshape(-1, 3), uv=np.array(self.uv).reshape(-1, 3, 2),
                    nrm=np.array(self.nrm).reshape(-1, 3, 3), part=np.array(self.part, int), src=np.array(self.src, int))


def seam_of(B):
    return np.intersect1d(np.unique(B.tri[B.part == 0]), np.unique(B.tri[B.part == 1]))


def lower_seam(B, cut, room=0.012):
    """Push a collar that reaches the cut down below it. Returns how far it moved."""
    seam = seam_of(B); S = B.pos[seam]
    a = cut.ang(S) % (2 * np.pi); o = np.argsort(a); a = a[o]
    q = np.arange(K) / K * 2 * np.pi
    need = np.maximum(cut.f(S)[o] + room, 0)
    if need.max() <= 0: return 0.0
    ext = np.concatenate([a - 2 * np.pi, a, a + 2 * np.pi])
    d = np.interp(q, ext, np.tile(need, 3)); top = np.interp(q, ext, np.tile(S[o, 1], 3))
    d = circ_smooth(ndimage.maximum_filter1d(d, 7, mode='wrap'), 1.5)
    C2 = Cut(cut.sex, dict(d=d, top=top))
    P = B.pos; ang = cut.ang(P); r = cut.rad(P)
    dy = P[:, 1] - C2.look('top', ang)
    w = np.where(dy > 0, 1 - smooth(dy / 0.03), 1 - smooth(-dy / 0.08)) * (1 - smooth((r - 0.09) / 0.06))
    # leave the jaw alone
    w = w * (1 - np.clip(B.src_weight('Jaw', 'Mouth', 'Lip') * 2, 0, 1))
    B.pos = P.copy(); B.pos[:, 1] -= C2.look('d', ang) * w
    return float(d.max())


def slice_neck(B, cut, keep):
    """Slice the head shell along the cut. Returns (Mesh, below mask, ring vertex set) or None."""
    seam = seam_of(B)
    head = np.nonzero((B.part == 1) & keep)[0]
    lab = comps(B.tri[head], len(B.pos))
    tl = lab[B.tri[head, 0]]
    cand = [l for l in np.unique(lab[seam]) if (tl == l).any()]
    if not cand: return None
    main = max(cand, key=lambda l: (tl == l).sum())
    shell = head[tl == main]
    f = cut.f(B.pos)
    f = np.where(np.abs(f) < 2e-4, 2e-4, f)
    M = Mesh(B); M.part = list(B.part)
    side = np.zeros(len(B.tri), int)  # 0 other, 1 above, -1 below
    cache = {}

    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in cache:
            a0, b0 = k; t = f[a0] / (f[a0] - f[b0])
            # refine along the edge, since the cut is curved
            lo, hi = 0.0, 1.0
            for _ in range(12):
                t = (lo + hi) / 2; v = cut.f(B.pos[a0] + (B.pos[b0] - B.pos[a0]) * t)
                if (v > 0) == (f[a0] > 0): lo = t
                else: hi = t
            cache[k] = (M.vert(B.pos[a0] + (B.pos[b0] - B.pos[a0]) * t, B.W[a0] * (1 - t) + B.W[b0] * t), t)
        v, t = cache[k]
        return v, (t if a == k[0] else 1 - t)

    extra = []
    for t in shell:
        tv = B.tri[t]; s = f[tv] > 0
        if s.all(): side[t] = 1; continue
        if not s.any(): side[t] = -1; continue
        # rotate so that corner 0 is the odd one out
        o = int(np.nonzero(s == (s.sum() == 1))[0][0]); i0, i1, i2 = o, (o + 1) % 3, (o + 2) % 3
        v0, v1, v2 = tv[i0], tv[i1], tv[i2]
        m1, t1 = mid(v0, v1); m2, t2 = mid(v0, v2)
        U, N = B.uv[t], B.nrm[t]
        u1, u2 = U[i0] + (U[i1] - U[i0]) * t1, U[i0] + (U[i2] - U[i0]) * t2
        n1, n2 = norm(N[i0] + (N[i1] - N[i0]) * t1), norm(N[i0] + (N[i2] - N[i0]) * t2)
        a, b = (1, -1) if s[i0] else (-1, 1)
        M.tri[t] = [v0, m1, m2]; M.uv[t] = np.array([U[i0], u1, u2]); M.nrm[t] = np.array([N[i0], n1, n2]); side[t] = a
        M.add([m1, v1, v2], [u1, U[i1], U[i2]], [n1, N[i1], N[i2]], 1, t); extra.append(b)
        M.add([m1, v2, m2], [u1, U[i2], u2], [n1, N[i2], n2], 1, t); extra.append(b)
    side = np.concatenate([side, np.array(extra, int)])
    A = M.arrays()
    # the yoke is whatever below the cut reaches the body's seam; the rest is hanging hair
    low = np.nonzero(side == -1)[0]
    if not len(low): return None
    lab2 = comps(A['tri'][low], len(A['pos']))
    good = np.unique(lab2[seam[np.isin(seam, A['tri'][low])]])
    yoke = np.zeros(len(side), bool); yoke[low[np.isin(lab2[A['tri'][low, 0]], good)]] = True
    ring = np.intersect1d(np.unique(A['tri'][yoke]), np.unique(A['tri'][side == 1]))
    return A, yoke, side == 1, ring


def ring_profile(A, ring, cut, vals=None):
    P = A['pos'][ring]; a = cut.ang(P) % (2 * np.pi); o = np.argsort(a); a = a[o]
    q = np.arange(K) / K * 2 * np.pi
    V = cut.rad(P)[o] if vals is None else vals[ring][o]
    ext = np.concatenate([a - 2 * np.pi, a, a + 2 * np.pi])
    if V.ndim == 1: return np.interp(q, ext, np.tile(V, 3))
    return np.stack([np.interp(q, ext, np.tile(V[:, i], 3)) for i in range(V.shape[1])], 1)


def gap(A, ring, cut):
    """Largest angular gap in the ring."""
    a = np.sort(cut.ang(A['pos'][ring])); return np.diff(np.concatenate([a, a[:1] + 2 * np.pi])).max() if len(a) else 9


def circ_smooth(v, s=1.5):
    return ndimage.gaussian_filter1d(v, s, axis=0, mode='wrap')


def load_table():
    return json.load(open(TABLE))


def make_table(profiles):
    """profiles: {sex: [(r, W)]} -> shared outline and weights."""
    out = {}
    for sex, L in profiles.items():
        r = np.mean([p[0] for p in L], 0); W = np.mean([p[1] for p in L], 0)
        # mirror symmetry
        mir = (-np.arange(K)) % K
        r = circ_smooth((r + r[mir]) / 2)
        Wm = W[mir].copy(); Wm[:, [6, 10]] = W[mir][:, [10, 6]]
        W = circ_smooth((W + Wm) / 2)
        # keep the four strongest bones overall
        top = np.argsort(-W.sum(0))[:4]; W2 = np.zeros_like(W); W2[:, top] = W[:, top]; W2 /= W2.sum(1, keepdims=True)
        out[sex] = dict(r=[round(float(x), 5) for x in r], W=[[round(float(x), 4) for x in w] for w in W2])
    json.dump(out, open(TABLE, 'w'))
    return out


def profile(B, cut):
    """Outline and weights of one avatar at the cut, or None when it cannot be split."""
    if lower_seam(B, cut) > 0.04: return None
    R = slice_neck(B, cut, B.part < 3)
    if R is None: return None
    A, yoke, up, ring = R
    if len(ring) < 16 or gap(A, ring, cut) > 0.7: return None
    return ring_profile(A, ring, cut), ring_profile(A, ring, cut, A['W'])


def split(B, cut, keep):
    """Split B's mesh at the cut and fit both sides to the shared outline.

    Returns arrays with `part` 3 for the yoke, `fit` (0..1 closeness to the cut per vertex) and `ring`.
    """
    if lower_seam(B, cut) > 0.04: return None
    R = slice_neck(B, cut, keep)
    if R is None: return None
    A, yoke, up, ring = R
    if len(ring) < 16 or gap(A, ring, cut) > 0.7: return None
    own = dict(r=circ_smooth(ring_profile(A, ring, cut), 0.8))
    mine = Cut(cut.sex, own)
    P = A['pos'].copy(); nv = len(P)
    a = cut.ang(P); f = cut.f(P); r = cut.rad(P)
    # how far below the cut the collar sits at each angle
    seam = seam_of(B)
    below = circ_smooth(np.maximum(-ring_profile(A, seam, cut, f), 0.004), 1.0)
    lim = Cut(cut.sex, dict(b=below)).look('b', a)
    delta = cut.look('r', a) - mine.look('r', a)
    shell = np.zeros(nv, bool); shell[np.unique(A['tri'][up | yoke])] = True
    jaw = np.zeros(nv); jaw[:len(B.pos)] = B.src_weight('Jaw', 'Mouth', 'Lip', 'Masseter')
    wu = (1 - smooth(f / cut.up)) * (1 - np.clip(jaw * 1.5, 0, 1))
    # hanging hair and the chin stand clear of the neck
    wu *= 1 - smooth((r - mine.look('r', a) - 0.012) / 0.02)
    wd = 1 - smooth(-f / np.minimum(cut.down, np.maximum(lim, 0.012)))
    w = np.where(f >= 0, wu, wd) * shell
    w[ring] = 1
    nr = r + delta * w
    nr[ring] = cut.look('r', a[ring])
    d = np.stack([np.sin(a), np.zeros(nv), np.cos(a)], -1)
    A['pos'] = P + d * (nr - r)[:, None]
    # shared weights reach a little further, into the collar too
    near = (1 - smooth((r - 0.08) / 0.05))
    body = np.zeros(nv, bool); body[np.unique(A['tri'][A['part'] == 0])] = True
    ww = np.where(f >= 0, (1 - smooth(f / (cut.up * 1.3))) * wu.clip(0, 1) ** 0.5, 1 - smooth(-f / 0.05)) * near * (shell | body)
    ww[ring] = 1
    Wt = cut.look('W', a)
    A['W'] = A['W'] * (1 - ww[:, None]) + Wt * ww[:, None]
    # shared normals on the ring
    e = 0.05
    t = cut.at(a + e, cut.look('r', a + e)) - cut.at(a - e, cut.look('r', a - e))
    n = norm(np.cross(t, [0, 1, 0]))
    n = np.where(((n * d).sum(1) < 0)[:, None], -n, n)
    k = (w * 1.0)[A['tri']][..., None]
    A['nrm'] = norm(A['nrm'] * (1 - k) + n[A['tri']] * k)
    A['part'] = np.where(yoke, 3, A['part'])
    A['fit'] = w; A['ring'] = ring; A['keep'] = np.concatenate([keep, np.ones(len(A['tri']) - len(keep), bool)])
    return A
