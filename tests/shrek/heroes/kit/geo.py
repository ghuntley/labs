"""Mesh container and procedural geometry. Game space."""
import os, sys, math, copy
sys.path.append(os.environ.get('CAST_PY', '/tmp/cast/bpy'))
import numpy as np
from scipy import sparse
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial import cKDTree
from sdf import A, unit, sstep, mix, hexc, rot, frame, look, spline, resample, axis_rot, lib, fp, ip, ptr, noise, cells

TAU = math.tau

# Surface classes understood by heroes/shared/material.js
MATS = ['skin', 'cloth', 'linen', 'velvet', 'leather', 'croc', 'metal', 'gold', 'hair', 'fur', 'scale', 'wood',
        'mouth', 'teeth', 'gloss', 'membrane', 'mail', 'brocade', 'silk', 'straw', 'cookie', 'rope', 'glow', 'horn',
        'plain', 'knit', 'plaid', 'lace', 'mud', 'feather', 'satin', 'stone']
MAT = {m: i for i, m in enumerate(MATS)}


def save(path, img, q=88):
    from PIL import Image
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    im = Image.fromarray((np.clip(img, 0, 1) * 255 + 0.5).astype(np.uint8)) if img.dtype != np.uint8 else Image.fromarray(img)
    if path.endswith('.webp'): im.save(path, quality=q, method=5)
    elif path.endswith('.jpg'): im.convert('RGB').save(path, quality=q)
    else: im.save(path)


def vnormals(v, f):
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    n = np.zeros_like(v, dtype=float)
    for k in range(3):
        for c in range(3): n[:, c] += np.bincount(f[:, k], fn[:, c], len(v))
    l = np.linalg.norm(n, axis=1, keepdims=True)
    n = np.where(l < 1e-20, [0, 1, 0], n / np.maximum(l, 1e-30))
    return n


def adjacency(n, f):
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    M = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); M.data[:] = 1
    return M


def smooth(x, M, it=5, a=0.5, fixed=None):
    """Laplacian smoothing of per-vertex values."""
    one = x.ndim == 1; X = x[:, None].astype(float) if one else np.asarray(x, float)
    deg = np.asarray(M.sum(1)).ravel(); W = sparse.diags(1 / np.maximum(deg, 1)) @ M
    keep = None if fixed is None else np.asarray(fixed, float).reshape(-1, 1)
    for _ in range(it):
        Y = W @ X; Y[deg == 0] = X[deg == 0]
        s = (Y - X) * a
        if keep is not None: s *= 1 - keep
        X = X + s
    return X[:, 0] if one else X


def edges_of(f):
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    return np.sort(e, 1)


def boundary(f):
    """Directed boundary edges."""
    e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    n = f.max() + 1 if len(f) else 1
    key = e[:, 0] * n + e[:, 1]; rev = e[:, 1] * n + e[:, 0]
    return e[~np.isin(key, rev)]


def loops(f):
    e = boundary(f); nxt = dict(zip(e[:, 0].tolist(), e[:, 1].tolist())); out = []
    while nxt:
        s, c = nxt.popitem(); L = [s]
        while c != s and c in nxt: L.append(c); c = nxt.pop(c)
        out.append(np.array(L))
    return sorted(out, key=len, reverse=True)


class Mesh:
    """v (n,3), f (m,3). a: per-vertex attributes. w: {bone: weights}. k: {shape: deltas}."""

    def __init__(self, v, f, **a):
        self.v = np.asarray(v, float).reshape(-1, 3); self.f = np.asarray(f, np.int64).reshape(-1, 3)
        self.a = {k: np.asarray(x, float) for k, x in a.items() if x is not None}
        self.w = {}; self.k = {}; self.name = ''; self.meta = {}

    def __len__(self): return len(self.v)
    def copy(self):
        m = Mesh(self.v.copy(), self.f.copy()); m.a = {k: x.copy() for k, x in self.a.items()}
        m.w = {k: x.copy() for k, x in self.w.items()}; m.k = {k: x.copy() for k, x in self.k.items()}
        m.name = self.name; m.meta = dict(self.meta); return m

    def __getitem__(self, k): return self.a[k]
    def __setitem__(self, k, x): self.a[k] = self._full(x)
    def _full(self, x):
        x = np.asarray(x, float)
        if x.ndim == 0: return np.full(len(self.v), float(x))
        if x.ndim == 1 and len(x) != len(self.v): return np.tile(x, (len(self.v), 1))
        return x
    def get(self, k, d=0.0): return self.a[k] if k in self.a else self._full(d)

    @property
    def n(self): return self.a['n'] if 'n' in self.a else vnormals(self.v, self.f)
    def fnormals(self):
        v, f = self.v, self.f; return np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    def centers(self): return self.v[self.f].mean(1)
    def adj(self): return adjacency(len(self.v), self.f)
    def area(self): return 0.5 * np.linalg.norm(self.fnormals(), axis=1).sum()

    # -- appearance
    def paint(self, col=None, mat=None, **kw):
        if col is not None:
            c = hexc(col) if isinstance(col, str) else np.asarray(col, float)
            self.a['col'] = np.tile(c, (len(self.v), 1)) if c.ndim == 1 else c
        if mat is not None: self.a['mat'] = np.full(len(self.v), float(MAT[mat] if isinstance(mat, str) else mat))
        for k, x in kw.items(): self[k] = x
        return self

    def tint(self, col, t):
        c = hexc(col) if isinstance(col, str) else np.asarray(col, float)
        t = np.asarray(t, float); t = t[:, None] if t.ndim == 1 else t
        self.a['col'] = self.a['col'] + (c - self.a['col']) * t; return self

    def shade(self, s):
        self.a['col'] = self.a['col'] * (np.asarray(s, float).reshape(-1, 1) if np.ndim(s) else s); return self

    def bind(self, w):
        """w: bone name, or {bone: scalar|array}."""
        if isinstance(w, str): w = {w: 1.0}
        self.w = {b: self._full(x).astype(float) for b, x in w.items()}
        return self

    def blend(self, bone, t):
        """Move a share t of every vertex's weight to bone."""
        t = np.clip(self._full(t), 0, 1)
        for b in self.w: self.w[b] = self.w[b] * (1 - t)
        self.w[bone] = self.w.get(bone, 0) + t; return self

    # -- transforms
    def tf(self, R=None, t=(0, 0, 0), s=1.0):
        R = np.eye(3) if R is None else (rot(*R) if isinstance(R, (tuple, list)) else np.asarray(R, float))
        s = np.asarray(s, float)
        self.v = (self.v * s) @ R.T + A(t)
        for k in self.k: self.k[k] = (self.k[k] * s) @ R.T
        if 'n' in self.a: self.a['n'] = unit((self.a['n'] / s) @ R.T)
        if 'tan' in self.a: self.a['tan'] = unit((self.a['tan'] * s) @ R.T)
        if np.linalg.det(R) * np.prod(s) < 0: self.f = self.f[:, ::-1].copy()
        return self

    def move(self, x=0, y=0, z=0): return self.tf(t=(x, y, z) if np.ndim(x) == 0 else x)

    def mirror(self):
        """Mirrored copy across X with L/R swapped in bone and shape names."""
        m = self.copy(); m.v[:, 0] *= -1; m.f = m.f[:, ::-1].copy()
        for k in ('n', 'tan'):
            if k in m.a: m.a[k][:, 0] *= -1
        m.w = {swap(b): x for b, x in m.w.items()}
        m.k = {swap(k): x * [-1, 1, 1] for k, x in m.k.items()}
        return m

    def both(self): return join([self, self.mirror()])

    def flip(self):
        self.f = self.f[:, ::-1].copy()
        if 'n' in self.a: self.a['n'] = -self.a['n']
        return self

    def outward(self, c=None):
        c = self.v.mean(0) if c is None else A(c)
        if (np.einsum('ij,ij->i', self.fnormals(), self.centers() - c)).sum() < 0: self.flip()
        return self

    # -- topology
    def take(self, idx, f):
        m = Mesh(self.v[idx], f); m.a = {k: x[idx] for k, x in self.a.items()}
        m.w = {k: x[idx] for k, x in self.w.items()}; m.k = {k: x[idx] for k, x in self.k.items()}
        m.name = self.name; m.meta = dict(self.meta); return m

    def sub(self, mask):
        f = self.f[mask]; used, inv = np.unique(f, return_inverse=True)
        return self.take(used, inv.reshape(-1, 3))

    def cutv(self, keep):
        """Keep faces whose vertices are all kept."""
        return self.sub(np.asarray(keep)[self.f].all(1))

    def clean(self, minf=16):
        f = self.f[(self.f[:, 0] != self.f[:, 1]) & (self.f[:, 1] != self.f[:, 2]) & (self.f[:, 0] != self.f[:, 2])]
        if not len(f): return self
        n, lab = connected_components(adjacency(len(self.v), f), directed=False)
        cnt = np.bincount(lab[f[:, 0]], minlength=n)
        return self.sub(cnt[lab[f[:, 0]]] >= minf) if len(f) == len(self.f) else Mesh(self.v, f).clean(minf) if not self.a else self._with(f).clean(minf)

    def _with(self, f): m = self.copy(); m.f = f; return m

    def decimate(self, tris, agg=6):
        import fast_simplification
        if len(self.f) <= tris: return self
        v, f = fast_simplification.simplify(self.v.astype(np.float32), self.f.astype(np.int32), target_count=int(tris), agg=agg)
        m = Mesh(v, f).clean(8)
        if self.a or self.w or self.k: m.transfer(self, k=3)
        m.name = self.name; m.meta = dict(self.meta); return m

    def transfer(self, src, k=4, what=('a', 'w', 'k'), keys=None):
        d, i = cKDTree(src.v).query(self.v, k=k)
        if k == 1: d, i = d[:, None], i[:, None]
        ww = 1 / (d + 1e-5 + d.mean() * 0.1); ww /= ww.sum(1, keepdims=True)
        for g in what:
            S, D = getattr(src, g), getattr(self, g)
            for key, x in S.items():
                if keys is not None and key not in keys: continue
                if key in ('mat', 'slot', 'id', 'auto'): D[key] = x[i[:, 0]]
                elif x.ndim == 1: D[key] = (x[i] * ww).sum(1)
                else: D[key] = (x[i] * ww[..., None]).sum(1)
        return self

    def relax(self, it=5, a=0.5, fixed=None, taubin=True):
        M = self.adj(); v = self.v
        for _ in range(it):
            v = smooth(v, M, 1, a, fixed)
            if taubin: v = smooth(v, M, 1, -a * 1.04, fixed)
        self.v = v; return self

    def weld(self, tol=1e-5):
        _, idx, inv = np.unique(np.round(self.v / tol).astype(np.int64), axis=0, return_index=True, return_inverse=True)
        f = inv.ravel()[self.f]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]
        return self.take(idx, f)

    def flat(self, angle=40):
        """Split normals at creases sharper than angle."""
        fn = self.fnormals(); fu = unit(fn); cosA = math.cos(math.radians(angle))
        # per corner normal from incident faces within the angle
        nv = len(self.v); corner = self.f.ravel(); fid = np.repeat(np.arange(len(self.f)), 3)
        order = np.argsort(corner, kind='stable'); cs = corner[order]
        start = np.searchsorted(cs, np.arange(nv + 1))
        out = np.zeros((len(corner), 3))
        deg = np.diff(start); mx = deg.max() if nv else 0
        for j in range(mx):
            has = deg[corner] > j
            other = fid[order[np.minimum(start[corner] + j, len(order) - 1)]]
            ok = has & ((fu[fid] * fu[other]).sum(1) > cosA)
            out[ok] += fn[other[ok]]
        out = unit(out)
        key = np.concatenate([corner[:, None], np.round(out * 60).astype(np.int64)], 1)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        m = self.take(corner[first], inv.reshape(-1, 3)); m.a['n'] = out[first]; return m

    def solid(self, th, rim=True, inner=None):
        """Give an open surface thickness (inward)."""
        n = self.n; th = np.broadcast_to(np.asarray(th, float), len(self.v))
        back = self.copy(); back.v = self.v - n * th[:, None]; back.flip()
        if inner is not None: back.paint(inner)
        e = boundary(self.f); N = len(self.v)
        m = join([self, back])
        if rim and len(e):
            a, b = e[:, 0], e[:, 1]
            m.f = np.concatenate([m.f, np.stack([b, a, a + N], 1), np.stack([b, a + N, b + N], 1)])
        return m

    def posed(self, **ks):
        v = self.v.copy()
        for k, x in ks.items():
            if k in self.k: v += self.k[k] * x
        return v


def swap(s):
    if s.endswith('L'): return s[:-1] + 'R'
    if s.endswith('R'): return s[:-1] + 'L'
    return s


DEFAULTS = {'col': (0.6, 0.6, 0.6), 'ao': 1.0, 'mat': float(MAT['plain']), 'uv': (0, 0), 'duv': (0, 0), 'auto': 1.0}


def join(ms):
    ms = [m for m in ms if m is not None and len(m.v)]
    if not ms: return Mesh(np.zeros((0, 3)), np.zeros((0, 3)))
    if len(ms) == 1: return ms[0].copy()
    off = np.cumsum([0] + [len(m.v) for m in ms])
    out = Mesh(np.concatenate([m.v for m in ms]), np.concatenate([m.f + o for m, o in zip(ms, off)]))
    keys = {k for m in ms for k in m.a}
    for k in keys:
        ref = next(m.a[k] for m in ms if k in m.a)
        parts = []
        for m in ms:
            if k in m.a: parts.append(m.a[k])
            elif k == 'n': parts.append(m.n)
            else:
                d = DEFAULTS.get(k, 0.0 if ref.ndim == 1 else np.zeros(ref.shape[1]))
                parts.append(np.broadcast_to(np.asarray(d, float), (len(m.v),) + ref.shape[1:]))
        out.a[k] = np.concatenate(parts)
    for g in ('w', 'k'):
        keys = []
        for m in ms:
            for k in getattr(m, g):
                if k not in keys: keys.append(k)
        D = getattr(out, g)
        for k in keys:
            arr = np.zeros((off[-1],) if g == 'w' else (off[-1], 3))
            for m, o in zip(ms, off):
                x = getattr(m, g).get(k)
                if x is not None: arr[o:o + len(m.v)] = x
            D[k] = arr
    out.name = ms[0].name; out.meta = dict(ms[0].meta)
    return out


# ------------------------------------------------------------------ generators
def grid(P, close_u=False, close_v=False, uv=None, cap0=False, cap1=False):
    """Quad grid from P[rows, cols, 3]. u runs along columns, v along rows."""
    P = np.asarray(P, float); R, C = P.shape[:2]
    i, j = np.meshgrid(np.arange(R if close_v else R - 1), np.arange(C if close_u else C - 1), indexing='ij')
    a = i * C + j; b = i * C + (j + 1) % C; c = ((i + 1) % R) * C + (j + 1) % C; d = ((i + 1) % R) * C + j
    f = np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([a, c, d], -1).reshape(-1, 3)])
    v = P.reshape(-1, 3)
    if uv is None:
        du = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2).mean(0))])
        dv = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1))])
        uv = np.stack(np.meshgrid(du, dv), -1)
    uv = np.asarray(uv, float).reshape(-1, 2)
    t = np.tile((np.arange(R) / max(R - 1, 1))[:, None], (1, C)).ravel()
    extra_v, extra_f, extra_uv, extra_t = [], [], [], []
    for cap, r, sg in ((cap0, 0, 1), (cap1, R - 1, -1)):
        if not cap: continue
        ci = len(v) + len(extra_v); extra_v.append(P[r].mean(0)); extra_uv.append(uv[r * C:(r + 1) * C].mean(0)); extra_t.append(t[r * C])
        jj = np.arange(C if close_u else C - 1); p, q = r * C + jj, r * C + (jj + 1) % C
        tri = np.stack([np.full_like(p, ci), q, p] if sg > 0 else [np.full_like(p, ci), p, q], 1); extra_f.append(tri)
    if extra_v:
        v = np.concatenate([v, extra_v]); f = np.concatenate([f] + extra_f); uv = np.concatenate([uv, extra_uv]); t = np.concatenate([t, extra_t])
    return Mesh(v, f, duv=uv, t=t, auto=np.zeros(len(v)))


def frames(C, up=(0, 1, 0), closed=False):
    """Parallel-transported frames along a path: T, X, Y."""
    C = np.asarray(C, float)
    T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0)) if closed else unit(np.gradient(C, axis=0))
    up = np.asarray(up, float)
    X = np.zeros_like(C)
    if up.ndim == 2:
        X = unit(np.cross(up, T))
    else:
        u = unit(up)
        if abs(u @ T[0]) > 0.95: u = A([1, 0, 0]) if abs(T[0][0]) < 0.9 else A([0, 0, 1])
        x = unit(np.cross(u, T[0]))
        for i in range(len(C)):
            x = x - T[i] * (x @ T[i]); x = unit(x); X[i] = x
    Y = np.cross(T, X)
    return T, X, Y


def sweep(C, r, n=10, up=(0, 1, 0), caps=True, closed=False, prof=None, twist=0.0, shape=None, ry=None):
    """Tube along path C. r: scalar, per-point, or (k,2) for elliptical. prof: (n,2) custom section.
    shape(theta, t) -> radial multiplier."""
    C = np.asarray(C, float); K = len(C)
    r = np.asarray(r, float)
    if r.ndim == 0: r = np.full(K, float(r))
    if r.ndim == 1: rx, rz = r, (r if ry is None else np.broadcast_to(np.asarray(ry, float), K))
    else: rx, rz = r[:, 0], r[:, 1]
    T, X, Y = frames(C, up, closed)
    if prof is None:
        th = np.arange(n) / n * TAU; sec = np.stack([np.cos(th), np.sin(th)], 1)
    else:
        sec = np.asarray(prof, float); n = len(sec); th = np.arctan2(sec[:, 1], sec[:, 0])
    t = np.linspace(0, 1, K)
    S = np.broadcast_to(sec, (K, n, 2)).copy()
    if np.any(twist):
        ang = np.broadcast_to(np.asarray(twist, float) * (t if np.ndim(twist) == 0 else 1), K)
        c, s = np.cos(ang)[:, None], np.sin(ang)[:, None]
        S = np.stack([S[..., 0] * c - S[..., 1] * s, S[..., 0] * s + S[..., 1] * c], -1)
    if shape is not None: S = S * np.asarray(shape(th[None, :], t[:, None]))[..., None]
    P = C[:, None] + X[:, None] * (S[..., :1] * rx[:, None, None]) + Y[:, None] * (S[..., 1:] * rz[:, None, None])
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))])
    circ = TAU * np.mean((rx + rz) / 2)
    uv = np.stack(np.meshgrid(np.arange(n) / n * circ, L), -1)
    c0, c1 = (caps, caps) if isinstance(caps, (bool, int, float)) else caps
    m = grid(P, close_u=True, close_v=closed, uv=uv, cap0=bool(c0) and not closed, cap1=bool(c1) and not closed)
    # rounded caps
    idx = len(C) * n
    for cap, i, sg in ((c0, 0, -1), (c1, K - 1, 1)):
        if cap and not closed:
            m.v[idx] += T[i] * sg * min(rx[i], rz[i]) * (0.6 if cap is True else float(cap)); idx += 1
    return m


def lathe(prof, n=24, arc=TAU, a0=0.0, sx=1.0, sz=1.0):
    """Revolve (r, y) pairs about Y. Angle 0 faces +Z."""
    prof = np.asarray(prof, float); full = arc >= TAU - 1e-6
    th = a0 + (np.arange(n) / n * TAU if full else np.linspace(0, arc, n))
    r, y = prof[:, 0][:, None], prof[:, 1][:, None]
    P = np.stack([np.sin(th) * r * sx, np.broadcast_to(y, (len(prof), n)), np.cos(th) * r * sz], -1)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))])
    uv = np.stack(np.meshgrid(th * max(prof[:, 0].mean(), 1e-3), L), -1)
    m = grid(P, close_u=full, uv=uv)
    if full and (prof[0, 0] < 1e-6 or prof[-1, 0] < 1e-6):
        m = m.weld(1e-7)
    return m


def ball(c=(0, 0, 0), r=1.0, n=16, m=None, R=None):
    m = m or max(4, n * 2 // 3)
    a = np.linspace(-math.pi / 2, math.pi / 2, m + 1)
    prof = np.stack([np.cos(a), np.sin(a)], 1); prof[0, 0] = prof[-1, 0] = 0
    g = lathe(prof, n)
    r = np.broadcast_to(np.asarray(r, float), 3)
    g.a['duv'] *= r.mean()
    return g.tf(R, c, r)


def rbox(c, half, r=0.01, n=2, R=None, div=1):
    """Rounded box."""
    half = A(half); r = min(r, half.min() * 0.999)
    def axis(h):
        inner = h - r
        e = [inner + r * math.tan(math.pi / 4 * i / n) for i in range(n + 1)] if r > 0 else [h]
        mid = list(np.linspace(-inner, inner, div + 1))[1:-1] if div > 1 else []
        return np.unique(np.round(np.array([-x for x in e[::-1]] + mid + e), 9))
    ax = [axis(h) for h in half]; parts = []
    for d in range(3):
        for sg in (-1, 1):
            u, w = (d + 1) % 3, (d + 2) % 3
            G = np.zeros((len(ax[w]), len(ax[u]), 3))
            G[..., u], G[..., w] = np.meshgrid(ax[u], ax[w]); G[..., d] = sg * half[d]
            g = grid(G)
            if sg < 0: g.flip()
            parts.append(g)
    m = join(parts).weld(1e-7)
    inner = np.clip(m.v, -(half - r), half - r)
    if r > 0: m.v = inner + unit(m.v - inner) * r
    m.a['duv'] = m.v[:, [0, 1]] + m.v[:, [2, 2]] * 0.7
    return m.tf(R, c)


def extrude(pts, th, bevel=0.0, c=(0, 0, 0), R=None, holes=()):
    """Extrude a 2D outline (x, y) along Z, centred, with an optional bevel."""
    pts = np.asarray(pts, float)
    if area2(pts) < 0: pts = pts[::-1]
    hs = [np.asarray(h, float) for h in holes]; hs = [h if area2(h) < 0 else h[::-1] for h in hs]
    rings = [pts] + hs
    def inset(P, d):
        e0 = unit(P - np.roll(P, 1, 0)); e1 = unit(np.roll(P, -1, 0) - P)
        n0 = np.stack([-e0[:, 1], e0[:, 0]], 1); n1 = np.stack([-e1[:, 1], e1[:, 0]], 1)
        nn = unit(n0 + n1); k = 1 / np.maximum((nn * n1).sum(1), 0.5)
        return P + nn * (d * k)[:, None]
    z = th / 2; b = min(bevel, z * 0.95)
    levels = [(-z, b), (-z + b, 0), (z - b, 0), (z, b)] if b > 0 else [(-z, 0), (z, 0)]
    parts = []
    for P in rings:
        G = np.array([np.concatenate([inset(P, d) if d else P, np.full((len(P), 1), zz)], 1) for zz, d in levels])
        parts.append(grid(G, close_u=True))
    capr = [inset(P, b) if b else P for P in rings]
    V2, F2 = tri2d(capr[0], capr[1:])
    for sg in (1, -1):
        g = Mesh(np.concatenate([V2, np.full((len(V2), 1), sg * z)], 1), F2 if sg > 0 else F2[:, ::-1], duv=V2)
        parts.append(g)
    m = join(parts).weld(1e-6).flat(50)
    return m.tf(R, c)


def area2(P):
    P = np.asarray(P); return 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])


def cdt(V, E, faces=None, mode=0):
    """Constrained Delaunay through Blender. Returns (V, F, orig) with orig mapping output to input (-1 if new)."""
    from mathutils.geometry import delaunay_2d_cdt
    V = np.asarray(V, float); lo = V.min(0); sc = max(np.ptp(V, 0).max(), 1e-9)
    Q = (V - lo) / sc
    ov, oe, of, orig, _, _ = delaunay_2d_cdt([tuple(p) for p in Q.tolist()], [tuple(e) for e in np.asarray(E, int).reshape(-1, 2).tolist()], faces or [], mode, 1e-7, True)
    ov = np.array([tuple(p) for p in ov]) * sc + lo
    o = np.array([x[0] if x else -1 for x in orig])
    return ov, np.array(of, np.int64).reshape(-1, 3), o


def inside(P, poly):
    P = np.asarray(P, float); poly = np.asarray(poly, float); x, y = P[:, 0], P[:, 1]; res = np.zeros(len(P), bool)
    x0, y0 = poly[:, 0], poly[:, 1]; x1, y1 = np.roll(x0, -1), np.roll(y0, -1)
    for a, b, c, d in zip(x0, y0, x1, y1):
        if b == d: continue
        m = ((b > y) != (d > y)) & (x < (c - a) * (y - b) / (d - b) + a); res ^= m
    return res


def loop_edges(idx):
    idx = np.asarray(idx); return np.stack([idx, np.roll(idx, -1)], 1)


def tri2d(outer, holes=(), pts=None):
    rings = [np.asarray(outer, float)] + [np.asarray(h, float) for h in holes]
    V = list(rings); E = []; o = 0
    for r in rings: E.append(loop_edges(np.arange(len(r)) + o)); o += len(r)
    if pts is not None and len(pts): V.append(np.asarray(pts, float))
    V = np.concatenate(V); ov, F, _ = cdt(V, np.concatenate(E))
    c = ov[F].mean(1); keep = inside(c, rings[0])
    for h in rings[1:]: keep &= ~inside(c, h)
    return ov, F[keep]


def fill2d(outer, holes, spacing, seed=0, margin=0.6):
    """Evenly spread points inside outer and outside holes. spacing: float or fn(P)->array."""
    outer = np.asarray(outer, float); lo, hi = outer.min(0), outer.max(0)
    fn = spacing if callable(spacing) else (lambda P: np.full(len(P), spacing))
    rng = np.random.default_rng(seed)
    probe = rng.uniform(lo, hi, (400, 2)); smin = fn(probe).min()
    # dart throwing on candidates, densest first
    g = smin * 0.55
    xs, ys = np.meshgrid(np.arange(lo[0], hi[0], g), np.arange(lo[1], hi[1], g))
    C = np.stack([xs.ravel(), ys.ravel()], 1) + rng.uniform(-0.4, 0.4, (xs.size, 2)) * g
    keep = inside(C, outer)
    for h in holes: keep &= ~inside(C, h)
    C = C[keep]
    if not len(C): return C
    B = np.concatenate([resample(np.asarray(r, float), max(len(r), int(perim(r) / (smin * 0.4))), True) for r in [outer, *holes]])
    s = fn(C); d, _ = cKDTree(B).query(C); ok = d > s * margin; C, s = C[ok], s[ok]
    order = np.argsort(s + rng.uniform(0, smin * 0.3, len(s)))
    cell = s.max() if len(s) else 1; H = {}; out = []
    for i in order:
        x, y = C[i]; r = s[i] * 0.92; cx, cy = int(x // cell), int(y // cell); good = True
        for a in (-1, 0, 1):
            for b in (-1, 0, 1):
                for (px, py, pr) in H.get((cx + a, cy + b), ()):
                    rr = (r + pr) * 0.5
                    if (px - x) ** 2 + (py - y) ** 2 < rr * rr: good = False; break
                if not good: break
            if not good: break
        if good: H.setdefault((cx, cy), []).append((x, y, r)); out.append((x, y))
    return np.array(out).reshape(-1, 2)


def perim(P): P = np.asarray(P); return np.linalg.norm(P - np.roll(P, 1, 0), axis=1).sum()


def bridge(a, b, closed=True, V=None):
    """Triangles joining two index loops of possibly different length."""
    a, b = list(a), list(b)
    if closed: a, b = a + a[:1], b + b[:1]
    na, nb = len(a) - 1, len(b) - 1; i = j = 0; F = []
    while i < na or j < nb:
        if j >= nb or (i < na and (i + 0.5) / na < (j + 0.5) / nb): F.append((a[i], a[i + 1], b[j])); i += 1
        else: F.append((a[i], b[j + 1], b[j])); j += 1
    return np.array(F, np.int64).reshape(-1, 3)


def circle(r, n=24, c=(0, 0), sy=1.0):
    t = np.arange(n) / n * TAU; return np.stack([c[0] + r * np.cos(t), c[1] + r * sy * np.sin(t)], 1)


def star(r0, r1, k=5, rot0=math.pi / 2):
    t = rot0 + np.arange(2 * k) / (2 * k) * TAU; r = np.where(np.arange(2 * k) % 2 == 0, r0, r1)
    return np.stack([r * np.cos(t), r * np.sin(t)], 1)


def ribbon(C, w, nrm, across=3, cup=0.0):
    """Flat strip along C facing nrm. w per point."""
    C = np.asarray(C, float); K = len(C); w = np.broadcast_to(np.asarray(w, float), K)
    nrm = np.broadcast_to(np.asarray(nrm, float), C.shape)
    T = unit(np.gradient(C, axis=0)); X = unit(np.cross(nrm, T)); N = np.cross(T, X)
    s = np.linspace(-1, 1, across)
    P = C[:, None] + X[:, None] * (s[None, :, None] * w[:, None, None]) - N[:, None] * (cup * s[None, :, None] ** 2 * w[:, None, None])
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))])
    uv = np.stack([(s[None, :] * 0.5 + 0.5) * np.ones((K, 1)), (L / max(L[-1], 1e-9))[:, None] * np.ones((1, across))], -1)
    m = grid(P, uv=uv).flip(); m.a['uv'] = m.a['duv'].copy(); return m


def raycast(m, o, d):
    """First hits on mesh m: (t or -1, face index or -1, barycentric weights)."""
    o, d = np.broadcast_arrays(np.asarray(o, float), unit(d)); n = o.size // 3
    t = np.zeros(n, np.float32); i = np.zeros(n, np.int32); bc = np.zeros((n, 2), np.float32)
    lib().meshray(ptr(fp(m.v)), ptr(ip(m.f)), len(m.f), ptr(fp(o)), ptr(fp(d)), n, ptr(t), ptr(i), ptr(bc))
    bc = bc.astype(float); return t.astype(float), i.astype(np.int64), np.stack([1 - bc.sum(1), bc[:, 0], bc[:, 1]], 1)


def at_hit(m, x, i, bc):
    """Interpolate per-vertex values x at ray hits."""
    x = np.asarray(x); f = m.f[np.maximum(i, 0)]
    return (x[f] * (bc[..., None] if x.ndim > 1 else bc)).sum(1)


# ------------------------------------------------------------------ preview
def view(meshes, eye, at, fov=30, size=(512, 512), bg=(0.2, 0.21, 0.24), wire=False):
    eye, at = A(eye), A(at); f = unit(at - eye); r = unit(np.cross(f, [0, 1, 0])); u = np.cross(r, f)
    W, H = size; t = 1 / math.tan(math.radians(fov) / 2)
    V = np.eye(4); V[0, :3], V[1, :3], V[2, :3] = r, u, f; V[:3, 3] = -V[:3, :3] @ eye
    Pm = np.zeros((4, 4)); Pm[0, 0] = t * H / W; Pm[1, 1] = t; Pm[3, 2] = 1
    M = fp(Pm @ V)
    img = np.empty((H, W, 3), np.float32); img[:] = bg; zb = np.zeros((H, W), np.float32)
    for m in (meshes if isinstance(meshes, (list, tuple)) else [meshes]):
        if not len(m.f): continue
        col = m.get('col', (0.7, 0.66, 0.6)) * (0.35 + 0.65 * m.get('ao', 1.0))[:, None]
        lib().draw(ptr(img), ptr(zb), W, H, ptr(M), ptr(fp(m.v)), ptr(fp(m.n)), ptr(fp(col)), ptr(ip(m.f)), len(m.f), ptr(fp(eye)))
    return img


def sheet(path, meshes, at, dist, views=((0, 5), (35, 8), (90, 5), (180, 8)), fov=30, size=420):
    ims = []
    for yaw, pitch in views:
        y, p = math.radians(yaw), math.radians(pitch)
        ims.append(view(meshes, A(at) + dist * A([math.sin(y) * math.cos(p), math.sin(p), math.cos(y) * math.cos(p)]), at, fov, (size, size)))
    save(path, np.concatenate(ims, 1))


def contact(path, ims, cols=6):
    while len(ims) % cols: ims.append(np.zeros_like(ims[0]))
    save(path, np.concatenate([np.concatenate(ims[i:i + cols], 1) for i in range(0, len(ims), cols)], 0))


# ------------------------------------------------------------------ cutting and shells
def clip(m, s):
    """Keep the part of mesh m where per-vertex scalar s >= 0, cutting triangles cleanly."""
    s = np.asarray(s, float); s = np.where(np.abs(s) < 1e-9, 1e-9, s)
    ins = s >= 0; k = ins[m.f].sum(1)
    keep = m.f[k == 3]; cut = m.f[(k == 1) | (k == 2)]
    if not len(cut): return m.sub(k == 3)
    E = np.concatenate([cut[:, [0, 1]], cut[:, [1, 2]], cut[:, [2, 0]]]); E = E[ins[E[:, 0]] != ins[E[:, 1]]]
    E = np.unique(np.sort(E, 1), axis=0)
    n0 = len(m.v); key = {(a, b): n0 + i for i, (a, b) in enumerate(E.tolist())}
    t = s[E[:, 0]] / (s[E[:, 0]] - s[E[:, 1]])
    def ext(x, nearest=False):
        A_, B_ = x[E[:, 0]], x[E[:, 1]]
        if nearest: return np.where((t < 0.5).reshape(-1, *([1] * (x.ndim - 1))), A_, B_)
        tt = t.reshape(-1, *([1] * (x.ndim - 1))); return A_ + (B_ - A_) * tt
    F = []
    for tri in cut.tolist():
        poly = []
        for i in range(3):
            a, b = tri[i], tri[(i + 1) % 3]
            if ins[a]: poly.append(a)
            if ins[a] != ins[b]: poly.append(key[(min(a, b), max(a, b))])
        for i in range(1, len(poly) - 1): F.append((poly[0], poly[i], poly[i + 1]))
    out = Mesh(np.concatenate([m.v, ext(m.v)]), np.concatenate([keep, np.array(F, np.int64).reshape(-1, 3)]))
    out.a = {kk: np.concatenate([x, ext(x, kk in ('mat', 'slot', 'id', 'auto'))]) for kk, x in m.a.items()}
    out.w = {kk: np.concatenate([x, ext(x)]) for kk, x in m.w.items()}; out.k = {kk: np.concatenate([x, ext(x)]) for kk, x in m.k.items()}
    out.name = m.name; out.meta = dict(m.meta)
    return out.sub(np.ones(len(out.f), bool))


def offset(m, d):
    o = m.copy(); d = np.broadcast_to(np.asarray(d, float), len(m)); o.v = m.v + m.n * d[:, None]; return o


def hem(m, th, lip=0.0, inward=None):
    """Fold every open edge inward by th (and tuck back by lip) so cloth reads as thick."""
    e = boundary(m.f)
    if not len(e): return m
    n = m.n; bv = np.unique(e)
    # direction from the edge into the surface
    cen = np.zeros_like(m.v); fc = m.centers()
    for i in range(3): np.add.at(cen, m.f[:, i], fc - m.v[m.f[:, i]])
    into = unit(cen[bv] - n[bv] * (cen[bv] * n[bv]).sum(1, keepdims=True))
    idx = -np.ones(len(m), int); idx[bv] = len(m) + np.arange(len(bv))
    r1 = m.take(bv, np.zeros((0, 3), int)); r1.v = m.v[bv] - n[bv] * th - into * th * 0.3
    parts = [m, r1]; a, b = e[:, 0], e[:, 1]
    F = [np.stack([b, a, idx[a]], 1), np.stack([b, idx[a], idx[b]], 1)]
    if lip > 0:
        r2 = m.take(bv, np.zeros((0, 3), int)); r2.v = m.v[bv] - n[bv] * th * 1.1 + into * lip; parts.append(r2)
        o = len(bv); F += [np.stack([idx[b], idx[a], idx[a] + o], 1), np.stack([idx[b], idx[a] + o, idx[b] + o], 1)]
    out = join(parts); out.f = np.concatenate([m.f] + F)
    if 'n' in out.a: del out.a['n']
    return out


def edge_dist(m):
    """Distance from each vertex to the nearest open edge, over the surface."""
    bv = np.unique(boundary(m.f))
    if not len(bv): return np.full(len(m), 1e3)
    e = np.unique(edges_of(m.f), axis=0); w = np.linalg.norm(m.v[e[:, 0]] - m.v[e[:, 1]], axis=1) + 1e-9
    G = sparse.coo_matrix((w, (e[:, 0], e[:, 1])), (len(m), len(m)))
    return dijkstra(G, False, bv, min_only=True)


def tube_on(m, r, n=6, closed=True, lift=0.0, step=None, which=0):
    """A cord running along an open edge of m (piping, trim, rolled hems)."""
    L = loops(m.f)
    if not L: return []
    out = []
    for l in (L if which is None else L[which:which + 1]):
        if len(l) < 6: continue
        P = m.v[l] + m.n[l] * lift
        for _ in range(3): P = 0.5 * P + 0.25 * (np.roll(P, 1, 0) + np.roll(P, -1, 0))
        per = perim(P); k = max(8, int(per / (step or r * 3)))
        P = resample(P, min(k, 400), True)
        t = sweep(P, r, n, closed=True)
        if m.w: t.transfer(m, 3, what=('w',))
        out.append(t)
    return out


def chain_w(m, names, pts, root=None, soft=0.5):
    """Weights along a bone chain through pts (len(names)+1 points)."""
    pts = np.asarray(pts, float); seg = np.linalg.norm(np.diff(pts, axis=0), axis=1); acc = np.concatenate([[0], np.cumsum(seg)])
    best = np.full(len(m), 1e9); s = np.zeros(len(m))
    for i in range(len(seg)):
        d = pts[i + 1] - pts[i]; t = np.clip(((m.v - pts[i]) @ d) / (seg[i] ** 2 + 1e-12), 0, 1)
        dist = np.linalg.norm(m.v - (pts[i] + t[:, None] * d), axis=1); u = dist < best
        best[u] = dist[u]; s[u] = (acc[i] + t * seg[i])[u]
    return param_w(m, names, s, acc, root, soft)


def param_w(m, names, s, acc, root=None, soft=0.5):
    """Blend consecutive bones by a parameter s; acc are the joint positions along s."""
    W = {}
    k = len(names); cen = (acc[:-1] + acc[1:]) / 2
    # piecewise linear between segment centres
    xs = list(cen); ns = list(names)
    if root is not None: xs = [acc[0] - (acc[1] - acc[0]) * 0.5 * soft] + xs; ns = [root] + ns
    xs = np.array(xs)
    for i, n in enumerate(ns):
        w = np.interp(s, xs, np.eye(len(ns))[i]) if len(ns) > 1 else np.ones(len(s))
        W[n] = W.get(n, 0) + w
    m.w = W; return m
