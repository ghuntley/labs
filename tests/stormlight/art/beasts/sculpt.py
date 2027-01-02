"""Sculpting kit for creatures.

A creature is a skeleton plus pieces. A piece is either a `Sculpt` (signed-distance shapes blended,
carved and displaced, then meshed and decimated in Blender) or a `Shell` (a parametric surface for
plates, horns, teeth and wings). Every piece carries a material, a bone or skin weights, and
coordinates the painter can use. All pieces share one UV atlas, baked per texel in `bake`.
"""
import math, os, sys
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree, ConvexHull
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from kit import norm, sstep, vnormals, rotm, spline, frames, M, to_obj, evaluated, drop, bvh

PI = math.pi
A = lambda x: np.asarray(x, float)
V3 = lambda *x: np.array(x, float)


def hexc(c):
    if not isinstance(c, str): return A(c)
    c = c.lstrip('#'); return np.array([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def cmix(a, b, t):
    """Blend colours per point."""
    a, b = hexc(a), hexc(b); t = np.clip(np.asarray(t, float), 0, 1)
    return a + (b - a) * (t[:, None] if t.ndim == 1 else t)


def basis(d, up=(0, 1, 0)):
    """Columns x, y, z with z along d and y toward up."""
    z = norm(d); up = A(up)
    if abs(z @ norm(up)) > 0.98: up = A((1, 0, 0)) if abs(z[0]) < 0.9 else A((0, 0, 1))
    x = norm(np.cross(up, z)); y = np.cross(z, x); return np.stack([x, y, z], 1)


def eul(x=0, y=0, z=0): return rotm((0, 1, 0), y) @ rotm((1, 0, 0), x) @ rotm((0, 0, 1), z)


# ------------------------------------------------------------------ noise
_R = np.random.default_rng(11)
NV = 64
_VOL = ndimage.gaussian_filter(_R.normal(size=(NV, NV, NV)).astype(np.float32), 1.0, mode='wrap')
_VOL /= _VOL.std()
_ROT = eul(31, 47, 13)


def noise(p, f=1.0, seed=0):
    """Smooth noise, about unit deviation, features near 1/f across."""
    q = (A(p) @ _ROT) * (f * 2.6) + seed * 7.31
    return ndimage.map_coordinates(_VOL, q.T, order=1, mode='grid-wrap', prefilter=False).astype(float)


def fbm(p, f=1.0, oct=4, seed=0, gain=0.5):
    s, a, t = 0.0, 1.0, 0.0
    for i in range(oct): s = s + a * noise(p, f, seed + i * 3); t += a * a; a *= gain; f *= 2.03
    return s / math.sqrt(t)


def ridge(p, f=1.0, oct=3, seed=0):
    s, a, t = 0.0, 1.0, 0.0
    for i in range(oct): s = s + a * (1 - np.minimum(np.abs(noise(p, f, seed + i * 5)) * 1.2, 1)) ** 2; t += a; a *= 0.5; f *= 2.1
    return s / t


_WP = _R.random((4096, 3)); _WV = _R.random(4096)
_WT = cKDTree(_WP * 16, boxsize=16)


def cells(p, f=1.0, seed=0):
    """Worley cells: (distance to nearest, to second, random value of the cell), in cell units."""
    q = np.mod((A(p) @ _ROT) * f + seed * 3.17, 16.0); q = np.minimum(q, 15.99999)
    d, i = _WT.query(q, k=2, workers=-1)
    return d[:, 0], d[:, 1], _WV[i[:, 0]]


# ------------------------------------------------------------------ distance shapes
def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1); return b + (a - b) * h - k * h * (1 - h)


class Shape:
    def __init__(self, f, lo, hi): self.f, self.lo, self.hi = f, A(lo), A(hi)


def _bounds(c, ext, R):
    e = np.abs(R) @ A(ext) if R is not None else A(ext); return A(c) - e, A(c) + e


def ell(c, r, R=None):
    c, r = A(c), np.broadcast_to(A(r), (3,)).astype(float)
    def f(p):
        q = p - c
        if R is not None: q = q @ R
        k0 = np.linalg.norm(q / r, axis=1); k1 = np.linalg.norm(q / (r * r), axis=1)
        return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
    return Shape(f, *_bounds(c, r, R))


def cone(a, b, ra, rb, sq=1.0, up=(0, 1, 0)):
    """Tapered capsule; sq < 1 flattens it along `up`."""
    a, b = A(a), A(b); d = b - a; L = max(np.linalg.norm(d), 1e-6); R = basis(d, up)
    sx, sy = (1.0, sq) if np.isscalar(sq) else sq
    s = A((sx, sy, 1.0)); m = min(sx, sy, 1.0)
    def f(p):
        q = ((p - a) @ R) / s; t = np.clip(q[:, 2] / L, 0, 1); q[:, 2] -= t * L
        return (np.linalg.norm(q, axis=1) - (ra + (rb - ra) * t)) * m
    r = max(ra, rb) * max(sx, sy, 1)
    return Shape(f, np.minimum(a, b) - r, np.maximum(a, b) + r)


def muscle(a, b, r, w=None, up=(0, 1, 0)):
    """Ellipsoid spanning a to b."""
    a, b = A(a), A(b); L = np.linalg.norm(b - a)
    return ell((a + b) / 2, (w or r, r, L / 2), basis(b - a, up))


def rbox(c, h, rad=0.0, R=None):
    c, h = A(c), A(h)
    def f(p):
        q = p - c
        if R is not None: q = q @ R
        q = np.abs(q) - (h - rad)
        return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0) - rad
    return Shape(f, *_bounds(c, h, R))


def hull(pts, rad=0.0):
    """Convex solid around points, rounded by rad."""
    pts = A(pts); c = pts.mean(0)
    inner = pts if rad <= 0 else c + (pts - c) * np.maximum(1 - rad / np.maximum(np.linalg.norm(pts - c, axis=1, keepdims=True), 1e-6), 0.2)
    E = ConvexHull(inner).equations
    E = np.unique(np.round(E, 5), axis=0); N, o = E[:, :3], E[:, 3]
    def f(p):
        out = np.empty(len(p))
        for i in range(0, len(p), 200000): out[i:i + 200000] = (p[i:i + 200000] @ N.T + o).max(1)
        return out - rad
    return Shape(f, pts.min(0) - rad, pts.max(0) + rad)


def chain(pts, rad, n=None, sq=1.0, up=(0, 1, 0)):
    pts = A(pts); rad = np.broadcast_to(A(rad), (len(pts),))
    if n:
        u = np.linspace(0, 1, n); rad = np.interp(u, np.linspace(0, 1, len(pts)), rad); pts = spline(pts, n)
    return [cone(pts[i], pts[i + 1], rad[i], rad[i + 1], sq, up) for i in range(len(pts) - 1)]


def body(secs, axis=2, power=2.0):
    """Lofted solid along an axis. secs: rows (pos, cx, cy, rx, ry_top, ry_bot). For axis 2, cx is x and cy is y;
    for axis 1, cx is x and cy is z."""
    S = A(secs); S = S[np.argsort(S[:, 0])]
    u = np.linspace(S[0, 0], S[-1, 0], 200)
    from scipy.interpolate import PchipInterpolator
    T = PchipInterpolator(S[:, 0], S[:, 1:], axis=0)(u)
    ia, ib = (0, 1) if axis == 2 else (0, 2)
    def f(p):
        z = p[:, axis]; i = np.clip(((z - u[0]) / (u[-1] - u[0]) * 199).astype(int), 0, 198); w = np.clip((z - u[i]) / (u[1] - u[0]), 0, 1)[:, None]
        t = T[i] * (1 - w) + T[i + 1] * w
        x = (p[:, ia] - t[:, 0]); y = p[:, ib] - t[:, 1]; rx = np.maximum(t[:, 2], 1e-4); ry = np.maximum(np.where(y > 0, t[:, 3], t[:, 4]), 1e-4)
        X, Y = np.abs(x) / rx, np.abs(y) / ry
        k = (X ** power + Y ** power) ** (1 / power) if power != 2 else np.sqrt(X * X + Y * Y)
        d = (k - 1) * np.minimum(rx, ry) * 0.5 + (k - 1) * (rx + ry) * 0.25
        e = np.maximum(u[0] - z, z - u[-1])
        return np.where(e > 0, np.sqrt(np.maximum(d, 0) ** 2 + e ** 2), np.maximum(d, e))
    lo, hi = np.zeros(3), np.zeros(3)
    lo[axis], hi[axis] = u[0], u[-1]
    lo[ia], hi[ia] = (T[:, 0] - T[:, 2]).min(), (T[:, 0] + T[:, 2]).max(); lo[ib], hi[ib] = (T[:, 1] - T[:, 4]).min(), (T[:, 1] + T[:, 3]).max()
    s = Shape(f, lo, hi); s.at = lambda z: T[np.clip(((A(z) - u[0]) / (u[-1] - u[0]) * 199).round().astype(int), 0, 199)]
    return s


def inter(a, b, k=0.0): return Shape(lambda p: -smin(-a.f(p), -b.f(p), k), np.maximum(a.lo, b.lo), np.minimum(a.hi, b.hi))
def plane(c, n, ext=1e3):
    c, n = A(c), norm(n); return Shape(lambda p: (p - c) @ n, c - ext, c + ext)


# ------------------------------------------------------------------ pieces
class Sculpt:
    """A blended solid. Each added shape names a material and a bone."""
    def __init__(self, res, mat='skin', bone='root', tris=4000, mirror=False, tex=1.0, tag=None):
        self.res, self.mat, self.bone, self.tris, self.mirror, self.tex, self.tag = res, mat, bone, tris, mirror, tex, tag
        self.ops, self.disp, self.soft, self.weights = [], [], None, None

    def add(self, s, k=0.0, mat=None, bone=None, both=False):
        for x in (s if isinstance(s, list) else [s]):
            self.ops.append(('+', x, k, mat or self.mat, bone or self.bone))
            if both: self.ops.append(('+', _flip(x), k, mat or self.mat, _other(bone or self.bone)))
        return self

    def sub(self, s, k=0.0, mat=None, both=False):
        for x in (s if isinstance(s, list) else [s]):
            self.ops.append(('-', x, k, mat, None))
            if both: self.ops.append(('-', _flip(x), k, mat, None))
        return self

    def keep(self, s, k=0.0): self.ops.append(('&', s, k, None, None)); return self
    def paint(self, s, mat, both=False):
        for x in (s if isinstance(s, list) else [s]):
            self.ops.append(('p', x, 0, mat, None))
            if both: self.ops.append(('p', _flip(x), 0, mat, None))
        return self
    def rough(self, f, amp): self.disp.append((f, amp)); return self

    def field(self):
        adds = [o for o in self.ops if o[0] == '+']
        pad = self.res * 3 + sum(a for _, a in self.disp) + max([o[2] for o in adds] + [0]) * 0.3
        lo = np.min([o[1].lo for o in adds], 0) - pad; hi = np.max([o[1].hi for o in adds], 0) + pad
        n = np.ceil((hi - lo) / self.res).astype(int) + 1
        if n.prod() > 40e6: raise ValueError(f'sculpt too fine: {n}')
        D = np.full(n, 1e3, np.float32)
        for op, s, k, *_ in self.ops:
            if op == 'p': continue
            m = k + self.res * 4
            if op == '&': i0, i1 = np.zeros(3, int), n
            else: i0 = np.clip(((s.lo - m - lo) / self.res).astype(int), 0, n); i1 = np.clip(np.ceil((s.hi + m - lo) / self.res).astype(int) + 1, 0, n)
            if (i1 <= i0).any(): continue
            sl = tuple(slice(a, b) for a, b in zip(i0, i1))
            g = np.stack(np.meshgrid(*[lo[j] + self.res * np.arange(i0[j], i1[j]) for j in range(3)], indexing='ij'), -1).reshape(-1, 3)
            d = s.f(g).reshape(i1 - i0).astype(np.float32); cur = D[sl]
            D[sl] = smin(cur, d, k) if op == '+' else -smin(-cur, d, k) if op == '-' else -smin(-cur, -d, k)
        for f, amp in self.disp:
            idx = np.nonzero(np.abs(D) < amp * 2.5 + self.res * 2)
            D[idx] -= f(lo + np.stack(idx, 1) * self.res).astype(np.float32)
        for j in range(3):
            for e in (0, -1):
                sl = [slice(None)] * 3; sl[j] = e; D[tuple(sl)] = np.maximum(D[tuple(sl)], self.res)
        self.D, self.lo = D, lo; return D

    def sample(self, p): return ndimage.map_coordinates(self.D, ((p - self.lo) / self.res).T, order=1, mode='nearest').astype(float)

    def grad(self, p, h=None):
        h = h or self.res; return norm(np.stack([self.sample(p + e * h) - self.sample(p - e * h) for e in np.eye(3)], 1))

    def owner(self, p):
        """Distance from each point to every added shape."""
        adds = [o for o in self.ops if o[0] == '+']; out = np.full((len(p), len(adds)), 1e3, np.float32)
        for i, (_, s, k, *_) in enumerate(adds):
            m = max(self.soft or 0, k) * 3 + self.res * 4
            w = np.nonzero(((p > s.lo - m) & (p < s.hi + m)).all(1))[0]
            if len(w): out[w, i] = s.f(p[w])
        return adds, out

    def mat_at(self, p, mats):
        adds, d = self.owner(p); ids = np.array([mats(o[3]) for o in adds])
        if (ids == ids[0]).all(): out = np.full(len(p), ids[0])
        else:
            # later shapes win near ties, as paint laid over earlier ones
            out = ids[np.argmin(d - np.arange(len(adds)) * 1e-5 - np.array([o[2] * 0.15 for o in adds]), 1)]
        for op, s, k, mat, _ in self.ops:
            if op in '-p' and mat:
                w = np.nonzero(((p > s.lo - self.res * 3) & (p < s.hi + self.res * 3)).all(1))[0]
                if len(w): out[w[s.f(p[w]) < (self.res * 1.5 + k * 0.3 if op == '-' else 0)]] = mats(mat)
        return out


def _flip(s):
    f = A((-1, 1, 1)); lo, hi = s.lo * f, s.hi * f
    return Shape(lambda p: s.f(p * f), np.minimum(lo, hi), np.maximum(lo, hi))


def _other(b):
    if not isinstance(b, str): return b
    return b[:-2] + ('.R' if b.endswith('.L') else '.L') if b[-2:] in ('.L', '.R') else b


def surface_nets(D, lo, res):
    ins = D < 0; n = np.array(D.shape) - 1
    cnt = np.zeros(n, np.int8)
    C = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    for i, j, k in C: cnt += ins[i:i + n[0], j:j + n[1], k:k + n[2]]
    act = np.argwhere((cnt > 0) & (cnt < 8)); vid = np.full(n, -1, np.int32); vid[tuple(act.T)] = np.arange(len(act))
    val = np.stack([D[act[:, 0] + i, act[:, 1] + j, act[:, 2] + k] for i, j, k in C], 1).astype(float)
    acc = np.zeros((len(act), 3)); num = np.zeros(len(act))
    for a in range(8):
        for b in range(a + 1, 8):
            ca, cb = A(C[a]), A(C[b])
            if np.abs(ca - cb).sum() != 1: continue
            m = (val[:, a] < 0) != (val[:, b] < 0); t = val[m, a] / (val[m, a] - val[m, b])
            acc[m] += ca + (cb - ca) * t[:, None]; num[m] += 1
    v = lo + (act + acc / num[:, None]) * res; Q = []
    for ax in range(3):
        u, w = (ax + 1) % 3, (ax + 2) % 3
        s0 = [slice(None)] * 3; s1 = [slice(None)] * 3; s0[ax] = slice(0, -1); s1[ax] = slice(1, None)
        for o in (u, w): s0[o] = s1[o] = slice(1, -1)
        a, b = ins[tuple(s0)], ins[tuple(s1)]; e = np.argwhere(a != b); flip = a[tuple(e.T)]
        e[:, u] += 1; e[:, w] += 1
        def at(du, dw):
            q = e.copy(); q[:, u] -= du; q[:, w] -= dw; return vid[tuple(q.T)]
        q = np.stack([at(1, 1), at(0, 1), at(0, 0), at(1, 0)], 1); q[~flip] = q[~flip][:, ::-1]; Q.append(q)
    Q = np.concatenate(Q)
    return v, np.concatenate([Q[:, [0, 1, 2]], Q[:, [0, 2, 3]]])


def largest(v, t, keep=0.02):
    """Drops crumbs left by carving."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]]]); g = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(v), len(v)))
    _, lab = connected_components(g, directed=False); c = np.bincount(lab); ok = c[lab[t[:, 0]]] >= c.max() * keep
    return compact(v, t[ok])


def compact(v, t):
    u, inv = np.unique(t, return_inverse=True); return v[u], inv.reshape(-1, 3)


def adjacency(n, t):
    from scipy.sparse import coo_matrix
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    W = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); W.data[:] = 1
    d = np.asarray(W.sum(1)).ravel(); d[d == 0] = 1
    from scipy.sparse import diags
    return diags(1 / d) @ W


def blur(W, x, it=2, a=0.5):
    for _ in range(it): x = (1 - a) * x + a * (W @ x)
    return x


class Shell:
    """An explicit surface. P is (rows, cols, 3). uv attributes run 0..1 along rows (s) and columns (w)."""
    def __init__(self, P, mat='shell', bone='root', close=False, caps=(False, False), tex=1.0, tag=None, weights=None):
        P = A(P); R, C, _ = P.shape
        if close: P = np.concatenate([P, P[:, :1]], 1); C += 1
        self.P, self.mat, self.bone, self.tex, self.tag, self.weights, self.close = P, mat, bone, tex, tag, weights, close
        i, j = np.meshgrid(np.arange(R - 1), np.arange(C - 1), indexing='ij'); a = (i * C + j).ravel(); b = a + 1; c = a + C; d = c + 1
        t = np.concatenate([np.stack([a, b, d], 1), np.stack([a, d, c], 1)]); v = P.reshape(-1, 3).copy()
        # arc-length coordinates
        ds = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1))]); dw = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2).mean(0))])
        self.size = (max(ds[-1], 1e-4), max(dw[-1], 1e-4))
        S, Wd = np.meshgrid(ds / self.size[0], dw / self.size[1], indexing='ij'); sw = np.stack([S.ravel(), Wd.ravel()], 1)
        weld = np.arange(len(v)).reshape(R, C)
        if close: weld[:, -1] = weld[:, 0]
        weld = weld.ravel(); extra = []
        for on, r, rev in ((caps[0], 0, True), (caps[1], R - 1, False)):
            if not on: continue
            ring = P[r, :-1] if close else P[r]; k = len(v)
            # caps get their own vertices in a corner of the chart
            idx = np.arange(len(ring)) + k; cv = np.concatenate([ring, ring.mean(0, keepdims=True)]); cc = k + len(ring)
            m = len(ring) if close else len(ring) - 1
            ct = np.array([[cc, idx[(q + 1) % len(ring)], idx[q]] if rev else [cc, idx[q], idx[(q + 1) % len(ring)]] for q in range(m)])
            t = np.concatenate([t, ct]); v = np.concatenate([v, cv]); sw = np.concatenate([sw, np.tile([float(r > 0), 0.5], (len(cv), 1))]); weld = np.concatenate([weld, np.arange(len(cv)) + k])
            extra.append((k, len(cv)))
        p = v[t]; fn = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
        if close:
            cen = np.repeat(P.mean(1), C, 0); q = t[:2 * (R - 1) * (C - 1), 0]; sgn = (fn[:len(q)] * (p[:len(q)].mean(1) - cen[q])).sum()
        else: sgn = (fn * (p.mean(1) - v.mean(0))).sum()
        if sgn < 0: t = t[:, ::-1].copy()
        self.v, self.t, self.sw, self.weld, self.caps = v, t, sw, weld, extra
        self.grid = (R, C)

    def normals(self):
        n = vnormals(self.v, self.weld[self.t]); return n[self.weld]


def path(pts, n): return spline(pts, n) if len(pts) > 2 else A(pts)[0] + (A(pts)[1] - A(pts)[0]) * np.linspace(0, 1, n)[:, None]


def prof(keys, n):
    """Interpolates a list of values (or rows) smoothly over n samples."""
    k = A(keys)
    if k.ndim == 0: return np.full(n, float(k))
    from scipy.interpolate import PchipInterpolator
    return PchipInterpolator(np.linspace(0, 1, len(k)), k, axis=0)(np.linspace(0, 1, n))


def sweep(pts, rx, ry=None, n=10, seg=10, up=(0, 1, 0), sect=None, twist=0.0, mod=None):
    """Sweeps a cross-section along a path. sect(a) -> (x, y) for angles a; mod(s, a) scales the radius."""
    c = path(pts, n); T, X, Y = frames(c, up)
    # frames() gives X = T x up, Y = T x X (toward up)
    rx = prof(rx, n); ry = rx if ry is None else prof(ry, n)
    a = np.linspace(0, 2 * PI, seg, endpoint=False); s = np.linspace(0, 1, n)
    sx, sy = sect(a) if sect else (np.cos(a), np.sin(a))
    cx = sx[None] * np.cos(twist * s[:, None]) - sy[None] * np.sin(twist * s[:, None]); cy = sx[None] * np.sin(twist * s[:, None]) + sy[None] * np.cos(twist * s[:, None])
    k = mod(s[:, None], a[None]) if mod else 1.0
    return c[:, None] + X[:, None] * (rx[:, None] * cx * k)[..., None] + Y[:, None] * (ry[:, None] * cy * k)[..., None]


def keel(top=1.3, bot=0.8, sharp=1.0, flat=1.0):
    """Cross-section with a ridge on top and a flatter belly."""
    def f(a):
        x, y = np.cos(a), np.sin(a)
        xs = np.sign(x) * np.abs(x) ** sharp
        ys = np.where(y > 0, np.abs(y) ** flat * top, -np.abs(y) * bot)
        return xs, ys
    return f


def horn(base, tip, r, bend=(0, 0, 0), n=8, seg=7, flat=1.0, up=(0, 1, 0), taper=1.0, sect=None, **kw):
    """A curved spike from base to tip."""
    kw.setdefault("tag", 1); base, tip, bend = A(base), A(tip), A(bend); mid = (base + tip) / 2 + bend
    s = np.linspace(0, 1, n); c = (1 - s[:, None]) ** 2 * base + 2 * (s * (1 - s))[:, None] * mid + (s ** 2)[:, None] * tip
    rr = r * np.maximum(1 - s, 0) ** taper + r * 0.015
    return Shell(sweep(c, rr, rr * flat, n, seg, up, sect), close=True, **kw)


def blade(pts, rx, ry, n=12, seg=10, **kw):
    sw = {k: kw.pop(k) for k in ('up', 'sect', 'twist', 'mod') if k in kw}; caps = kw.pop('caps', (True, True))
    return Shell(sweep(pts, rx, ry, n, seg, **sw), close=True, caps=caps, **kw)


def orb(c, r, R=None, seg=12, rings=8, **kw):
    a = np.linspace(-PI / 2 + 0.02, PI / 2 - 0.02, rings); b = np.linspace(0, 2 * PI, seg, endpoint=False)
    P = np.stack([np.outer(np.cos(a), np.cos(b)), np.repeat(np.sin(a)[:, None], seg, 1), np.outer(np.cos(a), np.sin(b))], -1) * A(r)
    if R is not None: P = P @ R.T
    return Shell(P + A(c), close=True, caps=(True, True), **kw)


def plate(F, nu=10, nv=16, th=0.1, lip=1.0, under=0.5, **kw):
    """A thick curved plate. F(u, v) -> points, u 0..1 from root to free edge, v -1..1 across.
    The surface runs over the top, round the lip and part way back underneath. `inside` is a point beneath it."""
    kw.setdefault('tag', 2)
    u = np.linspace(0, 1, nu); v = np.linspace(-1, 1, nv); U, W = np.meshgrid(u, v, indexing='ij')
    P = F(U, W); e = 0.01
    du = F(np.minimum(U + e, 1), W) - F(np.maximum(U - e, 0), W); dv = F(U, np.minimum(W + e, 1)) - F(U, np.maximum(W - e, -1))
    N = norm(np.cross(du, dv))
    c = kw.pop('inside', None)
    if kw.pop('flip', False) or (c is not None and (N * (P - A(c))).sum() < 0): N = -N
    T = (th(U, W) if callable(th) else np.full(U.shape, th))[..., None]
    top = P + N * T * 0.5
    D = norm(du[-1:]); rim = P[-1:] + D * T[-1:] * 0.6 * lip
    k = max(2, int(nu * under)); back = (P - N * T * 0.5)[::-1][:k]
    G = np.concatenate([top, rim, back]); s = Shell(G, **kw)
    # make sure the top faces along N
    n0 = s.normals()[:nu * nv]
    if (n0 * N.reshape(-1, 3)).sum() < 0: s.t = s.t[:, ::-1].copy()
    s.sw[:, 0] = np.repeat(np.concatenate([u, [1.0], u[::-1][:k]]), nv)
    s.under = np.repeat(np.concatenate([np.zeros(nu + 1), np.ones(k)]), nv)
    return s


def on(shape_at, z0, z1, a0, a1, g0=1.0, g1=1.2, sweep_=0.0, keel_=0.0, point=0.0, ribs=0.0, pw=1.3):
    """A plate lying on a lofted body, from z0 (root) to z1 (free edge), between angles a0 and a1 from the top."""
    def F(u, v):
        c = 1 - np.abs(v); a = (a0 + a1) / 2 + v * (a1 - a0) / 2 * (1 - 0.5 * point * u ** 2)
        z = z0 + (z1 - z0) * u * (1 - point * 0.6 * (1 - c ** 1.5)) + sweep_ * (v + 1) / 2 * (0.4 + 0.6 * u)
        _, cy, rx, rt, rb = np.moveaxis(shape_at(z), -1, 0)
        g = g0 + (g1 - g0) * u ** pw + keel_ * np.exp(-(v * 5) ** 2) * (0.4 + 0.6 * u)
        if ribs: g = g + ribs * np.cos(v * 3 * PI) ** 8 * u
        ca = np.cos(a); ry = np.where(ca > 0, rt, rb)
        return np.stack([np.sin(a) * rx * g, cy + ca * ry * g, z + 0 * a], -1)
    return F


def mir(L): return list(L) + [(-x, y, z) for x, y, z in L if x]


def rock(c, r, seed=0, n=14, R=None, rad=0.0, jit=0.25):
    """A faceted boulder."""
    g = np.random.default_rng(seed); i = np.arange(n) + 0.5; ph = np.arccos(1 - 2 * i / n); th = PI * (1 + 5 ** 0.5) * i + seed
    d = np.stack([np.cos(th) * np.sin(ph), np.cos(ph), np.sin(th) * np.sin(ph)], 1) + g.normal(0, 0.18, (n, 3))
    p = norm(d) * (1 + g.uniform(-jit, jit, (n, 1))) * A(r) * 1.12
    if R is not None: p = p @ R.T
    return hull(p + A(c), rad)


def shard(a, b, ra, rb, seed=0, n=6, flat=1.0, up=(0, 0, 1), rad=0.0, mid=None, twist=0.0):
    """A faceted prism or spike from a to b."""
    g = np.random.default_rng(seed); a, b = A(a), A(b); R = basis(b - a, up); L = np.linalg.norm(b - a); pts = []
    rings = [(0, ra), (1, rb)] + ([(mid[0], mid[1])] if mid else [])
    for t, r in rings:
        for i in range(n):
            an = (i + g.uniform(-0.25, 0.25)) / n * 2 * PI + twist * t; rr = r * g.uniform(0.8, 1.15)
            pts.append((math.cos(an) * rr, math.sin(an) * rr * flat, (t + g.uniform(-0.04, 0.04) * (r > ra * 0.2)) * L))
    return hull(A(pts) @ R.T + a, rad)
