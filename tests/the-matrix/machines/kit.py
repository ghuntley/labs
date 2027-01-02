"""Modelling kit for the machine assets. Runs inside Blender or plain Python with numpy.

Geometry is authored in game space (Y up, +Z forward, metres). Every primitive builds two meshes:
the game mesh, with its own UV charts laid out in metres, and a dense sculpt of the same part with
rounded edges, pressed seams, rivets, vents, corrugation and dents. bake.py projects the sculpt onto
the game mesh.

    k = Kit('sentinel', unit=0.01)
    with k.group('head'):
        k.box('steel', (0, 0, 0), (1, 0.5, 2))
"""
import math, contextlib, random
import numpy as np

TAU = math.tau
F32 = np.float32


# ------------------------------------------------------------------ maths
def A(x): return np.asarray(x, float)


def norm(v):
    v = np.asarray(v, float); return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


def lerp(a, b, t): return a + (b - a) * t


def ss(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def T(x=0, y=0, z=0):
    if np.ndim(x): x, y, z = x
    m = np.eye(4); m[:3, 3] = (x, y, z); return m


def S(x=1, y=None, z=None):
    return np.diag([x, x if y is None else y, x if z is None else z, 1.0])


def R(yaw=0, pitch=0, roll=0):
    """Rotation in radians, order Y X Z as in three.js 'YXZ'."""
    cy, sy, cp, sp, cr, sr = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch), math.cos(roll), math.sin(roll)
    Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]); Rx = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]]); Rz = np.array([[cr, -sr, 0], [sr, cr, 0], [0, 0, 1]])
    m = np.eye(4); m[:3, :3] = Ry @ Rx @ Rz; return m


def frame(o, z, up=(0, 1, 0)):
    """Matrix at o whose +Z points along z and whose +Y leans toward up."""
    z = norm(z); up = A(up)
    if abs(z @ norm(up)) > 0.995: up = A((1, 0, 0)) if abs(z[0]) < 0.9 else A((0, 0, 1))
    x = norm(np.cross(up, z)); y = np.cross(z, x)
    m = np.eye(4); m[:3, 0] = x; m[:3, 1] = y; m[:3, 2] = z; m[:3, 3] = o; return m


def onto(o, n, fwd=(0, 0, 1)):
    """Matrix at o whose +Y is the surface normal n and whose +Z leans toward fwd."""
    y = norm(n); f = A(fwd)
    if abs(y @ norm(f)) > 0.995: f = A((0, 1, 0)) if abs(y[1]) < 0.9 else A((1, 0, 0))
    x = norm(np.cross(y, f)); z = np.cross(x, y)
    m = np.eye(4); m[:3, 0] = x; m[:3, 1] = y; m[:3, 2] = z; m[:3, 3] = o; return m


def pt(m, p): return A(p) @ m[:3, :3].T + m[:3, 3]


def spline(pts, n=12):
    """Catmull-Rom through pts, n samples."""
    P = A(pts)
    if len(P) == 2: return P[0] + (P[1] - P[0]) * np.linspace(0, 1, n)[:, None]
    P = np.vstack([P[0] * 2 - P[1], P, P[-1] * 2 - P[-2]]); segs = len(P) - 3
    u = np.linspace(0, segs, n); s = np.minimum(u.astype(int), segs - 1); t = (u - s)[:, None]
    a, b, c, d = P[s], P[s + 1], P[s + 2], P[s + 3]
    return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)


def bez(a, b, c, d, n=12):
    a, b, c, d = A(a), A(b), A(c), A(d); t = np.linspace(0, 1, n)[:, None]
    return (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d


def sag(a, b, drop, n=10, side=(0, -1, 0)):
    a, b = A(a), A(b); t = np.linspace(0, 1, n)[:, None]
    return a + (b - a) * t + A(side) * drop * 4 * t * (1 - t)


def length(P): return float(np.linalg.norm(np.diff(A(P), axis=0), axis=1).sum())


def resample(P, n):
    P = A(P); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; t = np.linspace(0, d[-1], n)
    return np.stack([np.interp(t, d, P[:, i]) for i in range(P.shape[1])], 1)


def fillet(pts, r, n=3, closed=True):
    """Round the corners of a polyline. r may be a list per corner."""
    P = A(pts); m = len(P); rr = np.broadcast_to(A(r), (m,)); out = []
    for i in range(m):
        if (not closed and i in (0, m - 1)) or rr[i] <= 0: out.append(P[i]); continue
        a, b, c = P[i - 1], P[i], P[(i + 1) % m]
        la, lc = np.linalg.norm(a - b), np.linalg.norm(c - b)
        if la < 1e-9 or lc < 1e-9: out.append(b); continue
        da, dc = (a - b) / la, (c - b) / lc
        if da @ dc < -0.995: out.append(b); continue
        k = min(rr[i], la * 0.45, lc * 0.45); p, q = b + da * k, b + dc * k
        for t in np.linspace(0, 1, n + 1): out.append((1 - t) ** 2 * p + 2 * t * (1 - t) * b + t * t * q)
    return np.array(out)


def rrect(w, h, r, n=3):
    r = min(r, w / 2 - 1e-6, h / 2 - 1e-6); o = []
    for (cx, cy, a) in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 1), (-w / 2 + r, -h / 2 + r, 2), (w / 2 - r, -h / 2 + r, 3)):
        for t in np.linspace(a, a + 1, n + 1) * math.pi / 2: o.append((cx + r * math.cos(t), cy + r * math.sin(t)))
    return np.array(o)


def circle(n, r=1.0, a0=0.0, sx=1.0, sy=1.0):
    a = a0 + np.arange(n) * TAU / n; return np.c_[np.cos(a) * r * sx, np.sin(a) * r * sy]


def superellipse(n, w=1.0, h=1.0, p=3.0, a0=0.0):
    a = a0 + np.arange(n) * TAU / n; c, s = np.cos(a), np.sin(a); e = 2 / p
    return np.c_[w * np.sign(c) * abs(c) ** e, h * np.sign(s) * abs(s) ** e]


def interp(keys, x):
    """Smooth (monotone-ish cubic) interpolation through rows [x, a, b, ...]."""
    K = A(keys); X = K[:, 0]; Y = K[:, 1:]; x = np.clip(np.asarray(x, float), X[0], X[-1])
    i = np.clip(np.searchsorted(X, x, 'right') - 1, 0, len(X) - 2)
    h = np.diff(X)[:, None]; d = np.diff(Y, axis=0) / h
    d0, d1 = d[:-1], d[1:]; m = np.zeros_like(Y); m[1:-1] = np.where(d0 * d1 > 0, 2 * d0 * d1 / np.where(d0 * d1 > 0, d0 + d1, 1), 0)
    m[0] = d[0]; m[-1] = d[-1]
    hh = h[i]; t = ((x - X[i])[..., None]) / hh
    return (2 * t ** 3 - 3 * t ** 2 + 1) * Y[i] + (t ** 3 - 2 * t ** 2 + t) * hh * m[i] + (-2 * t ** 3 + 3 * t ** 2) * Y[i + 1] + (t ** 3 - t ** 2) * hh * m[i + 1]


def noise(p, seed=0):
    """Cheap smooth 3D noise in about -1..1."""
    p = A(p) + seed * 7.31
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    return (np.sin(x * 1.7 + np.sin(y * 2.3 + z)) * np.sin(y * 1.9 + np.sin(z * 1.3 + x * 0.7)) + 0.6 * np.sin(z * 2.9 + x * 1.1 + np.sin(y * 1.3))) / 1.6


# ------------------------------------------------------------------ meshes
class Mesh:
    """Indexed triangles with per-vertex normals and chart-local UVs in metres."""
    __slots__ = ('v', 'n', 'uv', 'ch', 'f', 'nch')

    def __init__(self, v, n, uv, f, ch=None, nch=None):
        self.v = np.asarray(v, float).reshape(-1, 3); self.n = np.asarray(n, float).reshape(-1, 3)
        self.uv = np.asarray(uv, float).reshape(-1, 2); self.f = np.asarray(f, np.int64).reshape(-1, 3)
        self.ch = np.zeros(len(self.v), np.int64) if ch is None else np.asarray(ch, np.int64)
        self.nch = (int(self.ch.max()) + 1 if len(self.ch) else 0) if nch is None else nch

    def copy(self): return Mesh(self.v.copy(), self.n.copy(), self.uv.copy(), self.f.copy(), self.ch.copy(), self.nch)

    def xf(self, m):
        M = m[:3, :3]; v = self.v @ M.T + m[:3, 3]
        n = norm(self.n @ np.linalg.inv(M)); f = self.f[:, ::-1] if np.linalg.det(M) < 0 else self.f
        k = abs(np.linalg.det(M)) ** (1 / 3)
        return Mesh(v, n, self.uv * k, f, self.ch, self.nch)


def merge(ms):
    ms = [m for m in ms if m is not None and len(m.f)]
    if not ms: return Mesh([], [], [], [])
    if len(ms) == 1: return ms[0]
    o = c = 0; F, C = [], []
    for m in ms: F.append(m.f + o); C.append(m.ch + c); o += len(m.v); c += m.nch
    return Mesh(np.vstack([m.v for m in ms]), np.vstack([m.n for m in ms]), np.vstack([m.uv for m in ms]), np.vstack(F), np.concatenate(C), c)


def vnormals(v, f):
    t = v[f]; fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); n = np.zeros_like(v)
    for i in range(3):
        for k in range(3): n[:, k] += np.bincount(f[:, i], fn[:, k], len(v))
    return norm(n)


def clean(m):
    """Drop degenerate triangles and unused vertices."""
    t = m.v[m.f]; keep = np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) > 1e-12
    f = m.f[keep]
    if not len(f): return Mesh([], [], [], [])
    used, inv = np.unique(f, return_inverse=True)
    return Mesh(m.v[used], m.n[used], m.uv[used], inv.reshape(-1, 3), m.ch[used], m.nch)


def grid(P, closed=False, uv=None, flip=False, hard=None, hardc=None, N=None, weight=None):
    """Surface through a (rows, cols, 3) grid; the front faces cross(col step, row step).
    hard / hardc: crease angle in degrees between rows / columns. N: given normals."""
    P = A(P)
    if closed:
        P = np.concatenate([P, P[:, :1]], 1)
        if N is not None: N = np.concatenate([N, N[:, :1]], 1)
        if uv is not None and uv.shape[1] == P.shape[1] - 1: raise ValueError('uv needs the closing column')
    r, c = P.shape[:2]
    if uv is None:
        du = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=2).mean(0))]
        dv = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2).mean(1))]
        uv = np.stack(np.meshgrid(du, dv), -1)
    uv = A(uv)
    a, b, d, e = P[:-1, :-1], P[:-1, 1:], P[1:, :-1], P[1:, 1:]
    qn = np.cross(e - a, d - b)  # (col+row) x (row-col) = 2 col x row
    if flip: qn = -qn
    if N is None:
        area = np.linalg.norm(qn, axis=-1, keepdims=True); un = qn / (area + 1e-20)
        wq = un * (area ** (weight if weight is not None else 1.0))
        if hard is None and hardc is None:
            acc = np.zeros((r, c, 3))
            acc[:-1, :-1] += wq; acc[:-1, 1:] += wq; acc[1:, :-1] += wq; acc[1:, 1:] += wq
            if closed: s = acc[:, 0] + acc[:, -1]; acc[:, 0] = s; acc[:, -1] = s
            N = norm(acc)
        else:
            cr = math.cos(math.radians(hard if hard is not None else 180)); cc = math.cos(math.radians(hardc if hardc is not None else (hard if hard is not None else 180)))
            C = np.zeros((r - 1, c - 1, 4, 3))
            def nb(oi, oj):
                q = np.roll(np.roll(wq, -oi, 0), -oj, 1); u = np.roll(np.roll(un, -oi, 0), -oj, 1); ok = np.ones(un.shape[:2], bool)
                if oi == -1: ok[0] = False
                if oi == 1: ok[-1] = False
                if not closed:
                    if oj == -1: ok[:, 0] = False
                    if oj == 1: ok[:, -1] = False
                dt = (u * un).sum(-1); lim = cr if oj == 0 else cc if oi == 0 else max(cr, cc)
                return q * (ok & (dt > lim))[..., None]
            for di, dj, k in ((0, 0, 0), (0, 1, 1), (1, 1, 2), (1, 0, 3)):
                oi, oj = di * 2 - 1, dj * 2 - 1
                C[:, :, k] = norm(wq + nb(oi, 0) + nb(0, oj) + nb(oi, oj))
            I, J = np.meshgrid(np.arange(r - 1), np.arange(c - 1), indexing='ij')
            idx = np.stack([I * c + J, I * c + J + 1, (I + 1) * c + J + 1, (I + 1) * c + J], -1).ravel()
            V, U, NN = P.reshape(-1, 3)[idx], uv.reshape(-1, 2)[idx], C.reshape(-1, 3)
            key = np.c_[idx, np.round(NN * 200)].astype(np.int64)
            _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
            q = inv.reshape(-1, 4)
            f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]) if not flip else np.concatenate([q[:, [0, 2, 1]], q[:, [0, 3, 2]]])
            return clean(Mesh(V[first], NN[first], U[first], f))
    i, j = np.meshgrid(np.arange(r - 1), np.arange(c - 1), indexing='ij'); a = (i * c + j).ravel(); b = a + 1; d = a + c; e = d + 1
    f = np.concatenate([np.c_[a, b, e], np.c_[a, e, d]]) if not flip else np.concatenate([np.c_[a, e, b], np.c_[a, d, e]])
    return clean(Mesh(P.reshape(-1, 3), A(N).reshape(-1, 3), uv.reshape(-1, 2), f))


def gnorm(P, closed=False, flip=False):
    """Normals of a grid."""
    P = A(P)
    du = (np.roll(P, -1, 1) - np.roll(P, 1, 1)) if closed else np.gradient(P, axis=1)
    dv = np.gradient(P, axis=0)
    n = norm(np.cross(du, dv)); return -n if flip else n


def cap(ring, out=None, flip=False):
    """Flat fan over a convex ring."""
    ring = A(ring); c = ring.mean(0); n = len(ring)
    nn = norm(np.cross(ring - c, np.roll(ring, -1, 0) - c).sum(0))
    if (out is not None and nn @ A(out) < 0) or (out is None and flip): nn = -nn; flip = True
    else: flip = False
    x = norm(ring[0] - c); y = np.cross(nn, x)
    v = np.vstack([c, ring]); f = np.array([[0, 1 + i, 1 + (i + 1) % n] for i in range(n)])
    if flip: f = f[:, ::-1]
    uv = np.c_[(v - c) @ x, (v - c) @ y]
    return Mesh(v, np.tile(nn, (n + 1, 1)), uv - uv.min(0), f)


def earclip(P):
    """Triangulate a simple counter-clockwise polygon."""
    try:
        from mathutils.geometry import tessellate_polygon
        from mathutils import Vector
        t = np.array(tessellate_polygon([[Vector((x, y, 0)) for x, y in P]]), np.int64).reshape(-1, 3)
        if len(t):
            q = P[t]; s = (q[:, 1, 0] - q[:, 0, 0]) * (q[:, 2, 1] - q[:, 0, 1]) - (q[:, 2, 0] - q[:, 0, 0]) * (q[:, 1, 1] - q[:, 0, 1])
            t[s < 0] = t[s < 0][:, ::-1]
        return t
    except ImportError:
        idx = list(range(len(P))); out = []
        cr = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        guard = 0
        while len(idx) > 3 and guard < 10000:
            guard += 1
            for k in range(len(idx)):
                i0, i1, i2 = idx[k - 1], idx[k], idx[(k + 1) % len(idx)]; a, b, c = P[i0], P[i1], P[i2]
                if cr(a, b, c) <= 1e-12: continue
                if any(cr(a, b, P[j]) > 0 and cr(b, c, P[j]) > 0 and cr(c, a, P[j]) > 0 for j in idx if j not in (i0, i1, i2)): continue
                out.append((i0, i1, i2)); idx.pop(k); break
            else: break
        if len(idx) == 3: out.append(tuple(idx))
        return np.array(out, np.int64).reshape(-1, 3)


def poly(P2, z=0.0, s=1):
    P2 = A(P2); t = earclip(P2)
    if s < 0: t = t[:, ::-1]
    return Mesh(np.c_[P2, np.full(len(P2), z)], np.tile([0, 0, s], (len(P2), 1)), P2 - P2.min(0), t)


def area2(P): P = A(P); return 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])


def inset(P, k):
    P = A(P); e0 = norm(P - np.roll(P, 1, 0)); e1 = norm(np.roll(P, -1, 0) - P)
    n0 = np.c_[-e0[:, 1], e0[:, 0]]; n1 = np.c_[-e1[:, 1], e1[:, 0]]; m = norm(n0 + n1)
    return P + m * (k / np.maximum(0.4, (m * n0).sum(1)))[:, None]


# ------------------------------------------------------------------ primitives (pure geometry)
def g_box(sx, sy, sz, b=0.0, seg=1, skip='', sub=None):
    """Box centred on the origin with rounded edges of radius b. One segment gives a chamfer whose
    normals roll between the faces. skip: faces to leave out ('xXyYzZ'). sub: grid spacing for sculpts."""
    h = np.array([sx, sy, sz], float) / 2; b = min(b, h.min() * 0.95); out = []
    names = {(0, -1): 'x', (0, 1): 'X', (1, -1): 'y', (1, 1): 'Y', (2, -1): 'z', (2, 1): 'Z'}

    def axis(hh):
        inner = hh - b
        mid = np.linspace(-inner, inner, max(2, int(round(2 * inner / sub)) + 1)) if sub else np.array([-inner, inner])
        if b <= 0: return mid
        # half of each edge belongs to each face
        ang = np.linspace(0, math.pi / 4, seg + 1)[1:]; e = inner + b * np.tan(ang)
        return np.r_[-e[::-1], mid, e]
    ax = [axis(hh) for hh in h]
    for k in range(3):
        u, w = (k + 1) % 3, (k + 2) % 3
        for s in (-1, 1):
            if names[(k, s)] in skip: continue
            U, W = np.meshgrid(ax[u], ax[w]); Q = np.zeros(U.shape + (3,)); Q[..., k] = s * h[k]; Q[..., u] = U; Q[..., w] = W
            if b > 0:
                core = np.clip(Q, -(h - b), h - b); N = norm(Q - core); P = core + N * b
            else:
                P = Q; N = np.zeros_like(Q); N[..., k] = s
            uv = np.stack([(U + h[u]) if s > 0 else (h[u] - U), W + h[w]], -1)
            out.append(grid(P, uv=uv, N=N, flip=s < 0))
    return merge(out)


def g_cbox(sx, sy, sz, b, skip=''):
    """Lean chamfered box: 44 triangles, normals rolling across the chamfers. Each chamfer and
    corner is charted with one of its faces."""
    h = np.array([sx, sy, sz], float) / 2; b = min(b, h.min() * 0.95); i = h - b
    names = {(0, -1): 'x', (0, 1): 'X', (1, -1): 'y', (1, 1): 'Y', (2, -1): 'z', (2, 1): 'Z'}
    on = {k: v not in skip for k, v in names.items()}
    V, N, U, C, F = [], [], [], [], []; nch = 0
    def P(k, sg):  # corner point on face k
        p = np.array(sg, float) * i; p[k] = sg[k] * h[k]; return p
    def Nn(k, sg): n = np.zeros(3); n[k] = sg[k]; return n
    for k in range(3):
        u, w = (k + 1) % 3, (k + 2) % 3
        for s in (-1, 1):
            if not on[(k, s)]: continue
            def emit(pts):
                o = len(V)
                for fk, sg in pts:
                    p = P(fk, sg); V.append(p); N.append(Nn(fk, sg)); C.append(nch)
                    # unfold chamfers outward a little so they keep texels
                    ext_ = (h[k] - abs(p[k])) * 0.6
                    U.append((s * (p[u] + sg[u] * ext_), p[w] + sg[w] * ext_))
                for j in range(1, len(pts) - 1):
                    a, bb, c = V[o], V[o + j], V[o + j + 1]
                    F.append((o, o + j, o + j + 1) if np.cross(bb - a, c - a) @ (a + bb + c) > 0 else (o, o + j + 1, o + j))
            def sg(a, c): q = [0, 0, 0]; q[k] = s; q[u] = a; q[w] = c; return q
            emit([(k, sg(a, c)) for a, c in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
            # this face owns its edges toward u, and toward w when that neighbour is missing
            for a in (-1, 1):
                emit([(k, sg(a, -1)), (u, sg(a, -1)), (u, sg(a, 1)), (k, sg(a, 1))])
                if not on[(w, a)]: emit([(k, sg(-1, a)), (w, sg(-1, a)), (w, sg(1, a)), (k, sg(1, a))])
                if k == 0 or not on[(0, sg(a, 1)[0])]:
                    for c in (-1, 1):
                        q = sg(a, c); owner = next(j for j in range(3) if on[(j, q[j])])
                        if owner == k: emit([(0, q), (1, q), (2, q)])
            nch += 1
    U = np.array(U); C = np.array(C)
    for c in range(nch): U[C == c] -= U[C == c].min(0)
    return Mesh(V, N, U, F, C, nch)


def g_lathe(prof, n=16, hard=40, a0=0.0, a1=TAU, sx=1.0, sz=1.0, weight=None):
    """Revolve [(r, y)] about +Y. Going upward the outside faces out."""
    prof = A(prof); full = abs(a1 - a0 - TAU) < 1e-6
    a = np.linspace(a0, a1, n, endpoint=False) if full else np.linspace(a0, a1, n + 1)
    P = np.stack([prof[:, :1] * np.cos(a) * sx, np.repeat(prof[:, 1:], len(a), 1), -prof[:, :1] * np.sin(a) * sz], -1)
    dv = np.r_[0, np.cumsum(np.linalg.norm(np.diff(prof, axis=0), axis=1))]
    circ = abs(a1 - a0) * max(prof[:, 0].mean(), prof[:, 0].max() * 0.6) * (sx + sz) / 2
    cols = n + 1
    uv = np.stack(np.meshgrid(np.linspace(0, circ, cols), dv), -1)
    return grid(P, closed=full, uv=uv, hard=hard, hardc=hard if n <= 8 else None, weight=weight)


def frames(P, up=None):
    """Tangents and parallel-transported side vectors along a path."""
    P = A(P); t = norm(np.gradient(P, axis=0)); m = len(P)
    ref = A(up if up is not None else ((0, 1, 0) if abs(t[0, 1]) < 0.9 else (1, 0, 0)))
    x = norm(np.cross(ref, t[0])); X = np.zeros_like(P)
    for i in range(m):
        if up is not None and abs(t[i] @ ref) < 0.99: x = np.cross(ref, t[i])
        else: x = x - t[i] * (x @ t[i])
        x = x / (np.linalg.norm(x) + 1e-12); X[i] = x
    return t, X, np.cross(t, X)


def sweep_grid(P, r, C, up=None, twist=0.0, fr=None):
    P = A(P); t, X, Y = fr or frames(P, up); m = len(P)
    rr = A(r)
    if rr.ndim == 0: rr = np.full((m, 2), float(rr))
    elif rr.ndim == 1: rr = np.c_[rr, rr]
    k = np.ones(m)
    if m > 2:
        d0 = norm(P[1:-1] - P[:-2]); k[1:-1] = 1 / np.maximum(0.6, (d0 * t[1:-1]).sum(1))
    if twist:
        a = np.linspace(0, twist, m)[:, None]; X, Y = X * np.cos(a) + Y * np.sin(a), Y * np.cos(a) - X * np.sin(a)
    return P[:, None] + (C[None, :, :1] * rr[:, None, :1] * X[:, None] + C[None, :, 1:] * rr[:, None, 1:] * Y[:, None]) * k[:, None, None]


def g_sweep(P, r, n=8, prof=None, caps=True, hard=None, up=None, twist=0.0, fr=None):
    """Sweep a circle or a counter-clockwise 2D profile along a path. r: scalar, per point, or (m, 2)."""
    C = circle(n) if prof is None else A(prof)
    if area2(C) < 0: C = C[::-1]
    G = sweep_grid(P, r, C, up, twist, fr)
    parts = [grid(G, closed=True, hard=hard)]
    if caps:
        P = A(P); c0, c1 = (caps, caps) if isinstance(caps, bool) else caps
        if c0: parts.append(cap(G[0], P[0] - P[1]))
        if c1: parts.append(cap(G[-1], P[-1] - P[-2]))
    return merge(parts)


def g_ext(pts, d, b=0.0, seg=1, caps=(True, True), hard=35, z0=None):
    """Extrude an outline in XY along Z, centred, with bevelled rims."""
    pts = A(pts)
    if area2(pts) < 0: pts = pts[::-1]
    z0 = -d / 2 if z0 is None else z0; z1 = z0 + d; b = min(b, d * 0.45); n = len(pts)
    if b > 0:
        ang = np.linspace(0, math.pi / 2, seg + 1)
        lo = [(inset(pts, b * (1 - math.sin(a))), z0 + b * (1 - math.cos(a))) for a in ang] if caps[0] else [(pts, z0)]
        hi = [(inset(pts, b * (1 - math.cos(a))), z1 - b * (1 - math.sin(a))) for a in ang] if caps[1] else [(pts, z1)]
        rings = lo + hi
    else: rings = [(pts, z0), (pts, z1)]
    G = np.array([np.c_[p, np.full(n, z)] for p, z in rings])
    parts = [grid(G, closed=True, hard=max(hard, 50) if b > 0 else hard, hardc=hard, weight=2.0 if b > 0 and seg == 1 else None)]
    if caps[0]: parts.append(poly(rings[0][0], z0, -1))
    if caps[1]: parts.append(poly(rings[-1][0], z1, 1))
    return merge(parts)


def g_ball(r=1.0, n=12, m=None, s=(1, 1, 1)):
    m = m or max(4, n // 2); a = np.linspace(-math.pi / 2, math.pi / 2, m + 1)
    g = g_lathe(np.c_[np.maximum(np.cos(a), 0) * r, np.sin(a) * r], n, hard=None)
    return g.xf(S(*s)) if tuple(s) != (1, 1, 1) else g


def g_loft(G, caps=True, hard=None, closed=True):
    G = A(G); c = G.mean(1)
    n = gnorm(G, closed); fl = ((G - c[:, None]) * n).sum() < 0
    parts = [grid(G, closed=closed, flip=fl, hard=hard)]
    if caps and closed: parts += [cap(G[0], c[0] - c[1]), cap(G[-1], c[-1] - c[-2])]
    return merge(parts)


def g_torus(R0, r, n=24, m=8, a0=0.0, a1=TAU):
    full = abs(a1 - a0 - TAU) < 1e-6
    a = np.linspace(a0, a1, n, endpoint=False) if full else np.linspace(a0, a1, n + 1)
    b = -np.arange(m) * TAU / m
    rr = R0 + r * np.cos(b)[None]
    P = np.stack([rr * np.cos(a)[:, None], np.repeat(r * np.sin(b)[None], len(a), 0), -rr * np.sin(a)[:, None]], -1)
    if full:
        P = np.concatenate([P, P[:1]]); g = grid(P, closed=True)
        c = m + 1; N = g.n
        if len(N) == (n + 1) * c: N = N.reshape(n + 1, c, 3); s = norm(N[0] + N[-1]); N[0] = s; N[-1] = s
        return g
    return merge([grid(P, closed=True), cap(P[0], P[0].mean(0) - P[1].mean(0)), cap(P[-1], P[-1].mean(0) - P[-2].mean(0))])


# ------------------------------------------------------------------ parametric surfaces
class Surf:
    """A surface f(u, v) -> (..., 3). u and v are arrays of one shape."""

    def __init__(self, f, flip=False, eps=1e-3):
        self.f, self.flip, self.e = f, flip, eps

    def p(self, u, v): return self.f(np.asarray(u, float), np.asarray(v, float))

    def n(self, u, v):
        u, v = np.asarray(u, float), np.asarray(v, float); e = self.e
        n = norm(np.cross(self.p(u + e, v) - self.p(u - e, v), self.p(u, v + e) - self.p(u, v - e)))
        return -n if self.flip else n

    def at(self, u, v, off=0.0):
        n = self.n(u, v); return self.p(u, v) + n * off, n

    def on(self, u, v, off=0.0, fwd=(0, 0, 1)):
        p, n = self.at(u, v, off); return onto(p, n, fwd)


class Hull(Surf):
    """Body of superelliptic sections along Z. keys: (z, half width, y0, y1[, squareness[, x offset]]).
    u is the angle around (0 = +X, pi/2 = up), v is z."""

    def __init__(self, keys, p=2.5, warp=None):
        self.K = np.array([list(k) + [p, 0.0][len(k) - 4:] for k in keys], float); self.warp = warp
        self.z0, self.z1 = self.K[0, 0], self.K[-1, 0]
        super().__init__(self._f, eps=2e-3)

    def sec(self, z): return interp(self.K, z)

    def _f(self, a, z):
        s = self.sec(z); w, y0, y1, p, xo = [s[..., i] for i in range(5)]
        e = 2 / p; c, sn = np.cos(a), np.sin(a)
        x = xo + w * np.sign(c) * abs(c) ** e; y = (y0 + y1) / 2 + (y1 - y0) / 2 * np.sign(sn) * abs(sn) ** e
        P = np.stack(np.broadcast_arrays(x, y, z), -1)
        return self.warp(P, a, z) if self.warp else P

    def front(self, x, y, z_from=None):
        """Depth of the front surface at (x, y)."""
        for z in np.linspace(self.z1 if z_from is None else z_from, self.z0, 400):
            w, y0, y1, p, xo = self.sec(z)
            if (abs(x - xo) / max(w, 1e-6)) ** p + (abs(y - (y0 + y1) / 2) / max((y1 - y0) / 2, 1e-6)) ** p <= 1: return z
        return self.z0


class Blob(Surf):
    """Superellipsoid. u longitude (0 = +X), v latitude -pi/2..pi/2 (poles on Y)."""

    def __init__(self, c, r, p=2.0, q=None, m=None, warp=None):
        self.c, self.r, self.e1, self.e2, self.m, self.warp = A(c), A(r) * np.ones(3), 2 / p, 2 / (q or p), m, warp
        super().__init__(self._f, eps=2e-3)

    def _f(self, u, v):
        v = np.clip(v, -1.5707, 1.5707); cv, sv, cu, su = np.cos(v), np.sin(v), np.cos(u), np.sin(u)
        sp = lambda x, e: np.sign(x) * abs(x) ** e
        P = np.stack(np.broadcast_arrays(sp(cv, self.e2) * sp(cu, self.e1) * self.r[0], sp(sv, self.e2) * self.r[1], -sp(cv, self.e2) * sp(su, self.e1) * self.r[2]), -1)
        if self.warp: P = self.warp(P, u, v)
        return (pt(self.m, P) if self.m is not None else P) + self.c


# ------------------------------------------------------------------ sculpt fields
# Each returns f(x, y, W, H) -> height offset in metres, for points on a W x H metre panel.
def _groove(d, w, depth): return -depth * ss(w, w * 0.35, np.abs(d))


def seams(nu=1, nv=1, w=0.012, d=0.008, at_u=None, at_v=None, jitter=0.0, seed=0):
    """Panel lines dividing the panel."""
    rng = np.random.default_rng(seed)
    U = np.array(at_u) if at_u is not None else (np.arange(1, nu) + rng.uniform(-jitter, jitter, max(nu - 1, 0))) / nu
    V = np.array(at_v) if at_v is not None else (np.arange(1, nv) + rng.uniform(-jitter, jitter, max(nv - 1, 0))) / nv

    def f(x, y, W, H):
        h = np.zeros_like(x)
        for u in U: h = np.minimum(h, _groove(x - u * W, w, d))
        for v in V: h = np.minimum(h, _groove(y - v * H, w, d))
        return h
    return f


def border(m=0.05, w=0.012, d=0.008, r=0.03, raise_=0.0):
    """A groove inset from the panel edge; raise_ lifts or sinks the inside."""
    def f(x, y, W, H):
        qx = np.abs(x - W / 2) - (W / 2 - m - r); qy = np.abs(y - H / 2) - (H / 2 - m - r)
        sd = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
        return _groove(sd, w, d) + raise_ * ss(0, -w * 1.5, sd)
    return f


def rivets(pitch=0.08, r=0.012, h=0.006, m=0.03, edges='lrtb'):
    def f(x, y, W, H):
        out = np.zeros_like(x)
        def row(a, b, L, off):
            n = max(2, int(round((L - 2 * m) / pitch)) + 1); st = (L - 2 * m) / (n - 1)
            i = np.clip(np.round((a - m) / st), 0, n - 1); dd = np.hypot(a - (m + i * st), b - off)
            return h * np.sqrt(np.clip(1 - (dd / r) ** 2, 0, 1))
        if 'b' in edges: out = np.maximum(out, row(x, y, W, m))
        if 't' in edges: out = np.maximum(out, row(x, y, W, H - m))
        if 'l' in edges: out = np.maximum(out, row(y, x, H, m))
        if 'r' in edges: out = np.maximum(out, row(y, x, H, W - m))
        return out
    return f


def sdbox(x, y, cx, cy, hw, hh, r=0.0):
    qx = np.abs(x - cx) - hw + r; qy = np.abs(y - cy) - hh + r
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r


def vent(box, n=6, d=0.012, along='y', w=0.006):
    """Louvre slots in a box given as fractions (x0, y0, x1, y1)."""
    def f(x, y, W, H):
        x0, y0, x1, y1 = box[0] * W, box[1] * H, box[2] * W, box[3] * H
        sd = sdbox(x, y, (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, w)
        t = ((y - y0) / (y1 - y0) if along == 'y' else (x - x0) / (x1 - x0)) * n; t = t - np.floor(t)
        return -d * ss(0, -w, sd) * (ss(0.05, 0.25, t) * (1 - t * 0.8))
    return f


def pad(box, h=0.01, r=0.02, w=0.01, groove=0.0):
    """Raised (or sunk) rounded rectangle in fractions."""
    def f(x, y, W, H):
        x0, y0, x1, y1 = box[0] * W, box[1] * H, box[2] * W, box[3] * H
        sd = sdbox(x, y, (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, r)
        return h * ss(w * 0.5, -w, sd) + (_groove(sd - w, w, groove) if groove else 0)
    return f


def ribs(n=8, h=0.01, along='y', box=(0, 0, 1, 1), sharp=0.5):
    def f(x, y, W, H):
        x0, y0, x1, y1 = box[0] * W, box[1] * H, box[2] * W, box[3] * H
        t = ((y - y0) / (y1 - y0) if along == 'y' else (x - x0) / (x1 - x0)) * n
        prof = ss(0, 1, (0.5 + 0.5 * np.cos(t * TAU)) * (1 + sharp) - sharp / 2)
        sd = sdbox(x, y, (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2)
        return h * prof * (ss(0.0, -0.02 * max(W, H), sd) if box != (0, 0, 1, 1) else 1)
    return f


def holes(box, nu, nv, r=0.01, d=0.02):
    def f(x, y, W, H):
        x0, y0, x1, y1 = box[0] * W, box[1] * H, box[2] * W, box[3] * H
        pu, pv = (x1 - x0) / nu, (y1 - y0) / nv
        i = np.clip(np.floor((x - x0) / pu), 0, nu - 1); j = np.clip(np.floor((y - y0) / pv), 0, nv - 1)
        dd = np.hypot(x - (x0 + (i + .5) * pu), y - (y0 + (j + .5) * pv))
        return -d * ss(r, r * 0.6, dd)
    return f


def dents(n=4, r=0.1, d=0.01, seed=0):
    rng = np.random.default_rng(seed); C = rng.random((n, 4))
    def f(x, y, W, H):
        h = np.zeros_like(x)
        for cx, cy, a, b in C:
            rr = r * (0.5 + a); q = ((x - cx * W) ** 2 + (y - cy * H) ** 2) / rr ** 2
            h -= d * (0.4 + b) * np.exp(-q * 2)
        return h
    return f


def hammer(amp=0.003, size=0.1, seed=0):
    def f(x, y, W, H):
        p = np.stack([x / size, y / size, np.full_like(x, seed * 1.7)], -1)
        return amp * (noise(p, seed) + 0.5 * noise(p * 2.3, seed + 3))
    return f


def greeble(seed=0, cell=0.3, d=0.01, depth=3, w=0.008, fill=0.7):
    """Recursively split panelling: seams, raised and sunk plates, the odd vent."""
    def f(x, y, W, H):
        rng = random.Random(seed); h = np.zeros_like(x)
        def split(x0, y0, x1, y1, lv):
            nonlocal h
            ww, hh = x1 - x0, y1 - y0
            if lv < depth and max(ww, hh) > cell:
                t = rng.uniform(0.35, 0.65)
                inside = (x >= x0 - w) & (x <= x1 + w) & (y >= y0 - w) & (y <= y1 + w)
                if ww > hh:
                    s = x0 + ww * t; h = np.where(inside, np.minimum(h, _groove(x - s, w, d)), h); split(x0, y0, s, y1, lv + 1); split(s, y0, x1, y1, lv + 1)
                else:
                    s = y0 + hh * t; h = np.where(inside, np.minimum(h, _groove(y - s, w, d)), h); split(x0, y0, x1, s, lv + 1); split(x0, s, x1, y1, lv + 1)
                return
            k = rng.random()
            if k > fill: return
            m = min(ww, hh) * rng.uniform(0.12, 0.25); cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
            sel = (x > x0) & (x < x1) & (y > y0) & (y < y1)
            if not sel.any(): return
            X, Y = x[sel], y[sel]; sd = sdbox(X, Y, cx, cy, ww / 2 - m, hh / 2 - m, m * 0.5); ins = ss(w * .5, -w, sd)
            if k < fill * 0.4: v = d * rng.uniform(0.5, 1.2) * ins
            elif k < fill * 0.7: v = -d * 0.8 * ins
            elif k < fill * 0.88:
                n = max(3, int(hh / (w * 5))); t = (Y - y0) / hh * n; t -= np.floor(t); v = -d * 1.2 * ins * ss(0.1, 0.3, t) * (1 - t * 0.7)
            else: v = _groove(sd, w, d * 0.8)
            h[sel] += v
        split(0, 0, W, H, 0); return h
    return f


def fields(*fs):
    fs = [f for f in fs if f]
    return lambda x, y, W, H: sum(f(x, y, W, H) for f in fs) if fs else np.zeros_like(x)


# ------------------------------------------------------------------ the kit
class Part:
    __slots__ = ('lo', 'hi', 'mat', 'group', 'bake', 'dens', 'kind', 'aux', 'reach', 'lod', 'tag', 'iso', 'seed')


class Kit:
    def __init__(self, name, seed=1, unit=0.01, res=None, sculpt=True, q=1.0):
        """unit: typical bevel size in metres. res: spacing of sculpt vertices. q scales tessellation."""
        self.name, self.unit, self.res, self.sculpt, self.q = name, unit, res or unit * 0.6, sculpt, q
        self.rnd = random.Random(seed); self.parts = []; self.M = np.eye(4); self.grp = 'body'
        self.groups = {'body': {}}; self.meta = {}; self.marks = {}; self.protos = {}; self.insts = []
        self.opt = dict(dens=1.0, lod=0, tag='', bake=None, reach=None, iso=None); self.nbake = 0; self.seed = seed

    # ---- context
    def r(self, a=0.0, b=1.0): return self.rnd.uniform(a, b)

    def pick(self, xs): return self.rnd.choice(xs)

    def seg(self, n, lo=3): return max(lo, int(round(n * self.q)))

    @contextlib.contextmanager
    def group(self, name, **info):
        old = self.grp; self.grp = name; self.groups.setdefault(name, {}).update(info)
        try: yield
        finally: self.grp = old

    @contextlib.contextmanager
    def proto(self, name, **info):
        """A reusable piece, baked once on its own and placed with inst()."""
        self.protos[name] = info
        M = self.M; self.M = np.eye(4)
        with self.group('@' + name, proto=True, **info), self.using(iso=name):
            try: yield
            finally: self.M = M

    def inst(self, name, m=None, **kw):
        self.insts.append(dict(proto=name, group=self.grp, m=self.M @ (np.eye(4) if m is None else m), lod=kw.pop('lod', self.opt['lod']), **kw))

    @contextlib.contextmanager
    def at(self, x=0, y=0, z=0, yaw=0, pitch=0, roll=0, s=1, m=None):
        old = self.M; self.M = old @ (m if m is not None else T(x, y, z) @ R(yaw, pitch, roll) @ S(s))
        try: yield
        finally: self.M = old

    def both(self):
        """Run the body for +X and then mirrored to -X."""
        yield 1
        with self.at(m=S(-1, 1, 1)): yield -1

    @contextlib.contextmanager
    def using(self, **kw):
        old = self.opt; self.opt = {**old, **kw}
        try: yield
        finally: self.opt = old

    @contextlib.contextmanager
    def fused(self, reach=None):
        """Parts inside share one projection, so sculpt-only detail lands on its host."""
        self.nbake += 1
        with self.using(bake=self.nbake, reach=reach or self.opt['reach']): yield

    def mark(self, name, p): self.marks[name] = [round(float(c), 4) for c in pt(self.M, p)]

    def world(self, p): return pt(self.M, p)

    # ---- adding
    def add(self, mat, lo, hi=None, kind='surf', aux=None, reach=None, m=None, **kw):
        M = self.M if m is None else self.M @ m
        p = Part(); o = {**self.opt, **kw}
        p.lo = lo.xf(M) if lo is not None and len(lo.f) else None
        p.hi = (hi.xf(M) if hi is not None and len(hi.f) else p.lo) if self.sculpt else p.lo
        if p.lo is None and p.hi is None: return None
        if o['bake'] is None: self.nbake += 1; p.bake = self.nbake
        else: p.bake = o['bake']
        p.mat, p.group, p.kind, p.aux = mat, self.grp, kind, aux
        p.dens, p.lod, p.tag, p.iso = o['dens'], o['lod'], o['tag'], o['iso']
        p.reach = reach or o['reach']; p.seed = self.rnd.random()
        self.parts.append(p); return p

    def detail(self, mat, hi, **kw):
        """Sculpt-only geometry; use inside fused()."""
        if self.sculpt: return self.add(mat, None, hi, **kw)

    # ---- primitives with sculpts
    def box(self, mat, c, s, b=None, yaw=0, pitch=0, roll=0, skip='', m=None, **kw):
        b = self.unit if b is None else b; b = min(b, min(s) * 0.3)
        M = (T(*c) @ R(yaw, pitch, roll)) if m is None else m @ T(*c)
        lo = g_cbox(*s, b, skip) if b > 0 else g_box(*s, 0, 1, skip)
        hi = g_box(*s, b * 1.15, 3, skip) if self.sculpt and b > 0 else None
        return self.add(mat, lo, hi, m=M, **kw)

    def beam(self, mat, a, b, w, h=None, bev=None, up=(0, 1, 0), **kw):
        a, b = A(a), A(b); L = np.linalg.norm(b - a)
        return self.box(mat, (0, 0, L / 2), (w, h or w, L), bev, m=frame(a, b - a, up), **kw)

    def lathe(self, mat, prof, c=(0, 0, 0), axis=(0, 1, 0), n=16, hard=40, rnd=None, sx=1.0, sz=1.0, a0=0.0, a1=TAU, m=None, fwd=(0, 0, 1), **kw):
        M = onto(c, axis, fwd) if m is None else m
        n = self.seg(n, 4) if n > 8 else n
        lo = g_lathe(prof, n, hard, a0, a1, sx, sz)
        hi = None
        if self.sculpt:
            rr = self.unit * 0.7 if rnd is None else rnd
            hp = fillet(prof, rr, 3, closed=False) if rr > 0 else A(prof)
            hp[:, 0] = np.maximum(hp[:, 0], 0)
            hi = g_lathe(hp, max(n * 2, 24) if n > 8 else n, 60 if n > 8 else hard, a0, a1, sx, sz)
        return self.add(mat, lo, hi, m=M, **kw)

    def cyl(self, mat, a, b, r, r2=None, n=12, bev=None, caps=True, **kw):
        a, b = A(a), A(b); L = np.linalg.norm(b - a); r2 = r if r2 is None else r2
        e = min(self.unit * 0.6 if bev is None else bev, r * 0.3, L * 0.3)
        if caps:
            prof = [(0, 0), (r - e, 0), (r, e), (r2, L - e), (max(r2 - e, 0), L), (0, L)] if e > 0 else [(0, 0), (r, 0), (r2, L), (0, L)]
            if r2 <= 1e-6: prof = [(0, 0), (r, 0), (0, L)]
        else: prof = [(r, 0), (r2, L)]
        return self.lathe(mat, prof, a, b - a, n, **kw)

    def ball(self, mat, c, r, n=12, s=(1, 1, 1), m=None, **kw):
        n = self.seg(n, 6); M = T(*c) if m is None else m @ T(*c)
        return self.add(mat, g_ball(r, n, s=s), g_ball(r, n * 2, s=s) if self.sculpt else None, m=M, **kw)

    def torus(self, mat, c, R0, r, axis=(0, 1, 0), n=24, m=6, a0=0.0, a1=TAU, **kw):
        n = self.seg(n, 6)
        return self.add(mat, g_torus(R0, r, n, m, a0, a1), g_torus(R0, r, n * 2, m * 2, a0, a1) if self.sculpt else None, m=onto(c, axis), **kw)

    def tube(self, mat, path, r, n=8, caps=False, rib=0.0, pitch=None, smooth=0, prof=None, hard=None, up=None, twist=0.0, **kw):
        """Cable, hose or pipe. rib: corrugation depth as a share of r, pressed into the sculpt."""
        P = A(path)
        if smooth: P = spline(P, smooth)
        L = length(P); rr = A(r)
        if callable(r): rr = np.array([r(t) for t in np.linspace(0, 1, len(P))])
        n = self.seg(n, 4)
        lo = g_sweep(P, rr, n, prof, caps, hard, up, twist)
        hi = reach = None
        if self.sculpt:
            r0 = float(np.mean(rr)); pch = pitch or r0 * 0.9
            cnt = int(min(1200, max(len(P) * 2, L / (pch / 5)))) if rib else max(len(P), min(200, len(P) * 3))
            d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; t = np.linspace(0, d[-1], cnt)
            Q = spline(P, cnt) if len(P) > 2 and not rib else resample(spline(P, max(len(P) * 4, 8)) if len(P) > 2 else P, cnt)
            if rr.ndim == 0: hr = np.full(cnt, float(rr))
            elif rr.ndim == 1: hr = np.interp(t, d, rr)
            else: hr = np.stack([np.interp(t, d, rr[:, i]) for i in range(2)], 1)
            if rib:
                w = 0.5 + 0.5 * np.cos(t / pch * TAU); k = 1 - rib * ss(0.3, 1.0, w)
                hr = hr * (k if hr.ndim == 1 else k[:, None]); reach = (r0 * 0.5, r0 * 0.9)
            hi = g_sweep(Q, hr, max(n * 2, 12), prof, caps, hard, up, twist)
        kw.setdefault('reach', reach)
        return self.add(mat, lo, hi, **kw)

    def ext(self, mat, pts, d, c=(0, 0, 0), plane='xy', b=None, m=None, hard=35, caps=(True, True), **kw):
        """Extrude an outline. plane 'xy' extrudes along Z, 'zy' along X (outline in z, y), 'xz' along Y."""
        b = self.unit * 0.8 if b is None else b
        O = {'xy': np.eye(4), 'zy': np.array([[0, 0, -1, 0], [0, 1, 0, 0], [1, 0, 0, 0], [0, 0, 0, 1.]]), 'xz': np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1.]])}[plane]
        M = (T(*c) if m is None else m) @ O
        lo = g_ext(pts, d, b, 1, caps, hard)
        hi = g_ext(pts, d, b * 1.2, 3, caps, hard) if self.sculpt and b > 0 else None
        return self.add(mat, lo, hi, m=M, **kw)

    def loft(self, mat, G, caps=True, hard=None, closed=True, **kw):
        return self.add(mat, g_loft(G, caps, hard, closed), None, **kw)

    def solid(self, mat, S_, u=(0, TAU), v=None, nu=24, nv=16, closed=True, field=None, caps=False, **kw):
        """The whole of a parametric surface, or a window of it."""
        v = v or ((S_.z0, S_.z1) if isinstance(S_, Hull) else (-1.5707, 1.5707))
        def G(a, b):
            U, V = np.meshgrid(np.linspace(u[0], u[1], a, endpoint=False) if closed else np.linspace(u[0], u[1], a + 1), np.linspace(v[0], v[1], b + 1))
            return S_.p(U, V), S_.n(U, V)
        P, N = G(self.seg(nu, 4), self.seg(nv, 2))
        parts = [grid(P, closed=closed, N=N, flip=S_.flip)]
        if caps and closed: parts += [cap(P[0], P[0].mean(0) - P[1].mean(0)), cap(P[-1], P[-1].mean(0) - P[-2].mean(0))]
        hi = reach = None
        if self.sculpt:
            W = length(P[len(P) // 2]); H = length(P[:, 0])
            a, b = (int(np.clip(W / self.res, nu, 360)), int(np.clip(H / self.res, nv, 360))) if field else (nu * 2, nv * 2)
            Q, QN = G(a, b)
            if field:
                x, y = np.meshgrid(np.linspace(0, W, Q.shape[1], endpoint=not closed), np.linspace(0, H, Q.shape[0]))
                h = field(x, y, W, H); Q = Q + QN * h[..., None]; QN = gnorm(Q, closed, S_.flip); amp = float(np.abs(h).max()) + self.unit
                reach = (amp * 1.5, amp * 1.5)
            hi = merge([grid(Q, closed=closed, N=QN, flip=S_.flip)] + parts[1:])
        kw.setdefault('reach', reach)
        return self.add(mat, merge(parts), hi, **kw)

    def plate(self, mat, S_, u0, u1, v0, v1, off=0.0, th=None, nu=8, nv=6, shape=None, lift=None, field=None, bev=None, back=False, bulge=0.0, **kw):
        """An armour plate over a window of a surface.
        shape(t) -> (a, b): the span across u, in 0..1, at t along v. Or shape as a name.
        lift(s, t) -> extra offset. off: height of the underside above the surface."""
        th = self.unit * 3 if th is None else th; bev = min(th * 0.6, self.unit * 1.2) if bev is None else bev
        shape = SHAPES[shape] if isinstance(shape, str) else shape
        def base(a, b):
            t = np.linspace(0, 1, b + 1); s = np.linspace(0, 1, a + 1)
            lo_, hi_ = (np.array([shape(x) for x in t]).T) if shape else (np.zeros_like(t), np.ones_like(t))
            SS, TT = np.meshgrid(s, t); su = lo_[:, None] + (hi_ - lo_)[:, None] * SS
            U, V = u0 + (u1 - u0) * su, v0 + (v1 - v0) * TT
            P, N = S_.p(U, V), S_.n(U, V)
            o = off + (lift(SS, TT) if lift else 0) + (bulge * np.sin(SS * math.pi) * np.sin(TT * math.pi) if bulge else 0)
            return P + N * np.asarray(o)[..., None] if np.ndim(o) else P + N * o, N, SS, TT
        nu, nv = self.seg(nu, 2), self.seg(nv, 2)
        P, N, SS, TT = base(nu, nv)
        W = max(np.mean([length(P[i]) for i in (0, nv // 2, nv)]), 1e-4); H = max(np.mean([length(P[:, i]) for i in (0, nu // 2, nu)]), 1e-4)
        fl = (np.cross(P[nv // 2, -1] - P[nv // 2, 0], P[-1, nu // 2] - P[0, nu // 2]) @ N[nv // 2, nu // 2]) < 0

        def build(P, N, SS, TT, h=None, seg=1):
            # pull the top face in by the bevel and roll down to the rim
            a, b = P.shape[1] - 1, P.shape[0] - 1
            top = P + N * (th + (h if h is not None else 0))[..., None] if h is not None else P + N * th
            ring = lambda G: np.concatenate([G[0, :-1], G[:-1, -1], G[-1, :0:-1], G[:0:-1, 0]])
            rp, rn = ring(P), ring(N)
            # inward direction along the rim
            cen = P.mean((0, 1)); tg = norm(np.roll(rp, -1, 0) - np.roll(rp, 1, 0)); inw = norm(np.cross(rn, tg))
            if ((cen - rp) * inw).sum() < 0: inw = -inw
            # shrink the top grid toward its middle by bev
            ks, kt = min(0.3, bev / W), min(0.3, bev / H)
            idx_s = (ks + SS * (1 - 2 * ks)) * a; idx_t = (kt + TT * (1 - 2 * kt)) * b
            def samp(G):
                i0 = np.clip(idx_t.astype(int), 0, b - 1); j0 = np.clip(idx_s.astype(int), 0, a - 1); ft = (idx_t - i0)[..., None]; fs = (idx_s - j0)[..., None]
                return (G[i0, j0] * (1 - fs) + G[i0, j0 + 1] * fs) * (1 - ft) + (G[i0 + 1, j0] * (1 - fs) + G[i0 + 1, j0 + 1] * fs) * ft
            T2 = samp(top); N2 = gnorm(T2, False, fl) if h is not None else norm(samp(N))
            uv = np.stack([SS * W, TT * H], -1)
            if fl: uv[..., 0] = W - uv[..., 0]
            out = [grid(T2, uv=uv, N=N2, flip=fl)]
            rt, rtn = ring(T2), ring(N2)
            rows, nr = [rp], [-inw]
            for k in range(seg):
                ang = k / seg * math.pi / 2
                rows.append(rp + rn * (th - bev + bev * math.sin(ang)) + (rt - rp - rn * th) * (1 - math.cos(ang)))
                nr.append(norm(-inw * math.cos(ang) + rtn * math.sin(ang)))
            rows.append(rt); nr.append(rtn)
            G, GN = np.array(rows), np.array(nr)
            side = gnorm(G, True)
            out.append(grid(G, closed=True, N=GN, flip=(side * GN).sum() < 0))
            if back: out.append(grid(P, uv=uv, N=-N, flip=not fl))
            return merge(out)
        lo = build(P, N, SS, TT)
        hi = reach = None
        if self.sculpt:
            a, b = (int(np.clip(W / self.res, nu, 200)), int(np.clip(H / self.res, nv, 200))) if field else (nu * 2, nv * 2)
            Q, QN, S2, T2 = base(a, b)
            h = field(S2 * W, T2 * H, W, H) if field else None
            if h is not None:
                # keep the rim intact
                e = np.minimum(np.minimum(S2, 1 - S2) * W, np.minimum(T2, 1 - T2) * H); h = h * ss(bev, bev * 3, e)
                amp = float(np.abs(h).max()); reach = (amp + th, amp + th)
            hi = build(Q, QN, S2, T2, h, 3)
        kw.setdefault('reach', reach)
        return self.add(mat, lo, hi, **kw)

    # ---- untextured, shader-driven pieces
    def lens(self, c, axis, r, ch=0, n=16, dome=0.35, seed=None, gain=1.0, **kw):
        """A domed lens. Its UVs run -1..1 across the face."""
        n = self.seg(n, 6); rings = 4 if n >= 12 else 2
        a = np.arange(n) * TAU / n; t = np.linspace(1, 0, rings + 1)
        X = t[:, None] * np.cos(a); Z = -t[:, None] * np.sin(a); Y = dome * (1 - t[:, None] ** 2) * np.ones(n)
        P = np.stack([X, Y, Z], -1) * r
        N = norm(np.stack([2 * dome * X, np.ones_like(X), 2 * dome * Z], -1))
        g = grid(P, closed=True, N=N, uv=np.stack([np.c_[X, X[:, :1]], np.c_[Z, Z[:, :1]]], -1))
        return self.add('lens', g, kind='lens', aux=(ch, self.rnd.random() if seed is None else seed, gain), m=onto(c, axis), **kw)

    def glow(self, g, ch=0, gain=1.0, seed=None, m=None, **kw):
        return self.add('glow', g, kind='glow', aux=(ch, self.rnd.random() if seed is None else seed, gain), m=m, **kw)

    def tris(self, group=None):
        return sum(len(p.lo.f) for p in self.parts if p.lo is not None and (group is None or p.group == group))


def _taper(a, b): return lambda t: (0.5 - (a + (b - a) * t) / 2, 0.5 + (a + (b - a) * t) / 2)


def _round(k=0.25):
    def f(t):
        e = min(t, 1 - t) / k; w = 1 if e >= 1 else math.sqrt(max(0.0, 1 - (1 - e) ** 2))
        w = 0.35 + 0.65 * w; return 0.5 - w / 2, 0.5 + w / 2
    return f


def _leaf(t):
    w = max(0.08, math.sin(math.pi * (0.08 + 0.9 * t)) ** 0.7); return 0.5 - w / 2, 0.5 + w / 2


def _shield(t):
    w = 1.0 if t < 0.55 else max(0.12, 1 - ((t - 0.55) / 0.45) ** 1.5); return 0.5 - w / 2, 0.5 + w / 2


SHAPES = {'taper': _taper(1, 0.5), 'flare': _taper(0.5, 1), 'round': _round(), 'leaf': _leaf, 'shield': _shield, 'shield_r': lambda t: _shield(1 - t)}
taper, rounded = _taper, _round
