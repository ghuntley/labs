"""Modelling kit for props. Runs inside Blender (blender -b --python build_x.py).
Coordinates are game space: metres, Y up, +Z forward. Faces wind counter-clockwise seen from outside.

A Model holds named Parts; each Part gathers geometry per material group. Most surfaces share the 'kit'
group, whose vertices carry colour, roughness, metalness, a detail layer and a wear style."""
import math, os, sys, json, struct, contextlib, subprocess, random
import numpy as np

for p in os.environ.get('HG_BPY', '/tmp/bpy').split(':'):
    if p and os.path.isdir(p) and p not in sys.path: sys.path.append(p)
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '../../..'))
GAME = os.path.join(REPO, 'games/the-hangover')
OUT = os.path.join(GAME, 'assets/props')
WORK = os.environ.get('HG_WORK', '/tmp/hgprops')
os.makedirs(WORK, exist_ok=True); os.makedirs(OUT, exist_ok=True)
PI = math.pi

# ------------------------------------------------------------------ maths
def V(*a): return np.array(a if len(a) == 3 or len(a) == 2 else a[0], float)
def nrm(v):
    v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def rotY(a): c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rotX(a): c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def rotZ(a): c, s = math.cos(a), math.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
def lerp(a, b, t): return a + (b - a) * t
def clamp(x, a=0., b=1.): return np.minimum(b, np.maximum(a, x))
def ss(a, b, x):
    t = clamp((np.asarray(x, float) - a) / (b - a)); return t * t * (3 - 2 * t)
def basis(d, up=(0, 1, 0)):
    """Rotation whose +Y column points along d."""
    y = nrm(d); r = np.array([1., 0, 0]) if abs(y[0]) < .9 else np.array([0, 0, 1.])
    x = nrm(r - y * (r @ y)); z = np.cross(x, y); return np.stack([x, y, z], 1)
def look(d, up=(0, 1, 0)):
    """Rotation whose +Z column points along d."""
    z = nrm(d); up = V(up)
    if abs(z @ up) > .98: up = V(0, 0, 1) if abs(z[2]) < .9 else V(1, 0, 0)
    x = nrm(np.cross(up, z)); y = np.cross(z, x); return np.stack([x, y, z], 1)


def rgb(c):
    """sRGB 0..1"""
    if isinstance(c, str):
        c = c.lstrip('#')
        if len(c) == 3: c = ''.join(ch * 2 for ch in c)
        return np.array([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    if isinstance(c, (int, float)): return np.full(3, float(c))
    return np.array(c, float)


def curve(keys):
    """Monotone cubic through [(x, y), ...]; returns f(x)."""
    k = np.array(sorted(keys), float); x, y = k[:, 0], k[:, 1]
    if len(x) == 1: return lambda q: np.zeros_like(np.asarray(q, float)) + y[0]
    h = np.diff(x); d = np.diff(y) / h
    m = np.zeros_like(y); m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(x) - 1):
        if d[i - 1] * d[i] > 0:
            w1, w2 = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]; m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    def f(q):
        q = np.clip(np.asarray(q, float), x[0], x[-1]); i = np.clip(np.searchsorted(x, q) - 1, 0, len(x) - 2)
        t = (q - x[i]) / h[i]; t2, t3 = t * t, t * t * t
        return (2 * t3 - 3 * t2 + 1) * y[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * y[i + 1] + (t3 - t2) * h[i] * m[i + 1]
    return f


def spline(pts, n=8, closed=False, alpha=.5):
    """Centripetal Catmull-Rom through points, n samples per span."""
    P = np.asarray(pts, float)
    if len(P) < 3 and not closed: return np.linspace(P[0], P[-1], n + 1)
    Q = np.vstack([P[-1], P, P[0], P[1]]) if closed else np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    for i in range(len(Q) - 3):
        p0, p1, p2, p3 = Q[i:i + 4]
        t0 = 0; t1 = t0 + max(np.linalg.norm(p1 - p0), 1e-6) ** alpha; t2 = t1 + max(np.linalg.norm(p2 - p1), 1e-6) ** alpha; t3 = t2 + max(np.linalg.norm(p3 - p2), 1e-6) ** alpha
        t = np.linspace(t1, t2, n, endpoint=False)[:, None]
        A1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1; A2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2; A3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
        B1 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2; B2 = (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3
        out.append((t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2)
    out.append((P[0] if closed else P[-1])[None]); return np.vstack(out)


def resample(P, n):
    P = np.asarray(P, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    q = np.linspace(0, d[-1], n); return np.stack([np.interp(q, d, P[:, i]) for i in range(P.shape[1])], 1)


def fillet(pts, r, n=4, closed=True):
    """Round the corners of a 2D or 3D polyline. r may be a list per corner."""
    P = np.asarray(pts, float); N = len(P); R = np.broadcast_to(np.asarray(r, float), N); out = []
    for i in range(N):
        if (not closed and i in (0, N - 1)) or R[i] <= 0: out.append(P[i]); continue
        a, b, c = P[i - 1], P[i], P[(i + 1) % N]
        la, lc = np.linalg.norm(a - b), np.linalg.norm(c - b); k = min(R[i], la * .49, lc * .49)
        p, q = b + (a - b) / la * k, b + (c - b) / lc * k
        for t in np.linspace(0, 1, n + 1): out.append((1 - t) ** 2 * p + 2 * t * (1 - t) * b + t * t * q)
    return np.array(out)


def rrect(w, h, r, n=4, cx=0, cy=0):
    x, y = w / 2, h / 2
    return fillet([(cx + x, cy - y), (cx + x, cy + y), (cx - x, cy + y), (cx - x, cy - y)], r, n)


def circle(r, n=24, cx=0, cy=0, a0=0):
    a = a0 + np.arange(n) / n * 2 * PI; return np.stack([cx + r * np.cos(a), cy + r * np.sin(a)], 1)


def area2(P): P = np.asarray(P); return .5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])
def ccw(P): P = np.asarray(P, float); return P if area2(P) > 0 else P[::-1]


def inset(P, d):
    """Offset a closed CCW polygon inward by d."""
    P = np.asarray(P, float); e = nrm(np.roll(P, -1, 0) - P); n = np.stack([-e[:, 1], e[:, 0]], 1)
    m = nrm(n + np.roll(n, 1, 0)); k = 1 / np.maximum((m * n).sum(1), .4); return P + m * (k * d)[:, None]


def triangulate(P, holes=()):
    """Triangulate a 2D polygon. Returns (points, tris)."""
    from mathutils.geometry import tessellate_polygon
    from mathutils import Vector
    loops = [np.asarray(P, float)] + [np.asarray(h, float) for h in holes]
    T = np.array(tessellate_polygon([[Vector((x, y, 0)) for x, y in L] for L in loops]), int).reshape(-1, 3)
    A = np.vstack(loops)
    if len(T):
        a, b, c = A[T[:, 0]], A[T[:, 1]], A[T[:, 2]]
        s = (b[:, 0] - a[:, 0]) * (c[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c[:, 0] - a[:, 0])
        T[s < 0] = T[s < 0][:, ::-1]
    return A, T


def gridtri(r, c, mask=None):
    i = np.arange(r * c).reshape(r, c); a, b, d, e = i[:-1, :-1], i[:-1, 1:], i[1:, :-1], i[1:, 1:]
    t = np.stack([np.stack([a, b, e], -1), np.stack([a, e, d], -1)], 2)
    if mask is not None: t = t[mask]
    return t.reshape(-1, 3)


def vnormals(v, t):
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); n = np.zeros_like(v, dtype=float)
    for i in range(3): np.add.at(n, t[:, i], fn)
    return nrm(n)


def weld_normals(v, t, eps=1e-5):
    _, inv = np.unique(np.round(v / eps).astype(np.int64), axis=0, return_inverse=True); inv = inv.ravel()
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); n = np.zeros((inv.max() + 1, 3))
    for i in range(3): np.add.at(n, inv[t[:, i]], fn)
    return nrm(n[inv])


def gridnormals(G):
    du = np.gradient(G, axis=1); dv = np.gradient(G, axis=0); return nrm(np.cross(du, dv))


def compact(v, t, *rest):
    u, inv = np.unique(t, return_inverse=True); return (v[u], inv.reshape(-1, 3), *[r[u] for r in rest])


def autosmooth(v, t, angle=40):
    """Split vertices along creases sharper than `angle` degrees."""
    _, first, inv = np.unique(np.round(v * 1e5).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
    W = v[first]; T = inv[t]
    fn = np.cross(W[T[:, 1]] - W[T[:, 0]], W[T[:, 2]] - W[T[:, 0]]); un = nrm(fn); cs = math.cos(math.radians(angle))
    around = [[] for _ in W]
    for f, tri in enumerate(T):
        for k in tri: around[k].append(f)
    ov, on, ot = [], [], np.zeros_like(T)
    for k, fs in enumerate(around):
        groups = []
        for f in fs:
            for g in groups:
                if un[f] @ un[g[0]] > cs: g.append(f); break
            else: groups.append([f])
        for g in groups:
            idx = len(ov); ov.append(W[k]); on.append(fn[g].sum(0))
            for f in g: ot[f][T[f] == k] = idx
    return np.array(ov), ot, nrm(np.array(on))


# ------------------------------------------------------------------ materials
# detail layers in assets/props/detail.webp (see build_detail.py)
LAYERS = ['none', 'grain', 'leather', 'cloth', 'brushed', 'wood', 'carpet', 'rubber', 'paper', 'metal', 'knit', 'marble', 'card', 'felt', 'foam', 'tread']
# wear styles: 0 none, 1 chalky, 2 bare wood, 3 bare metal under paint, 4 polished metal, 5 rubbed soft
class Mat:
    __slots__ = ('g', 'c', 'r', 'm', 'l', 'w', 'x')
    def __init__(s, c='#808080', r=.5, m=0., l='none', w=0, g='kit', x=0):
        s.c = rgb(c); s.r, s.m, s.l, s.w, s.g, s.x = r, m, LAYERS.index(l) if isinstance(l, str) else l, w, g, x
    def __call__(s, c=None, **kw):
        o = Mat(s.c if c is None else c, s.r, s.m, s.l, s.w, s.g, s.x)
        for k, v in kw.items(): setattr(o, k, LAYERS.index(v) if k == 'l' and isinstance(v, str) else v)
        return o

M = dict(
    chrome=Mat('#e4e6e8', .08, 1, 'none', 4), steel=Mat('#a8aaac', .32, 1, 'brushed', 4), alu=Mat('#b8babc', .38, 1, 'metal', 4),
    iron=Mat('#3a3a3c', .55, .8, 'metal', 4), dark=Mat('#2a2b2d', .45, .7, 'metal', 4), gold=Mat('#e8b860', .22, 1, 'none', 4),
    brass=Mat('#c49a58', .32, 1, 'brushed', 4), copper=Mat('#d08a68', .3, 1, 'none', 4),
    plastic=Mat('#808080', .42, 0, 'grain', 5), gloss=Mat('#808080', .18, 0, 'none', 5), matte=Mat('#808080', .8, 0, 'grain', 1),
    rubber=Mat('#1c1c1d', .75, 0, 'rubber', 5), tyre=Mat('#1e1e1f', .82, 0, 'tread', 0), black=Mat('#141415', .5, 0, 'grain', 5),
    paint=Mat('#808080', .4, 0, 'grain', 3), enamel=Mat('#808080', .22, 0, 'none', 3),
    leather=Mat('#5a3420', .45, 0, 'leather', 5), vinyl=Mat('#303030', .4, 0, 'leather', 5), cloth=Mat('#808080', .9, 0, 'cloth', 5),
    knit=Mat('#808080', .95, 0, 'knit', 0), felt=Mat('#1f6a44', .95, 0, 'felt', 0), carpet=Mat('#404040', .95, 0, 'carpet', 0),
    wood=Mat('#7a5030', .45, 0, 'wood', 2), varnish=Mat('#6a3a20', .2, 0, 'wood', 2), paper=Mat('#e8e4da', .8, 0, 'paper', 0),
    card=Mat('#a8845a', .85, 0, 'card', 1), marble=Mat('#e4e0d8', .3, 0, 'marble', 1), ceramic=Mat('#ecebe6', .12, 0, 'none', 1),
    foam=Mat('#d8c890', .95, 0, 'foam', 0), skin=Mat('#d8a888', .5, 0, 'none', 0), food=Mat('#a06030', .5, 0, 'foam', 0),
    car=Mat((0, 1, 0), .3, .5, 'none', 3, 'paint'), car2=Mat((1, 1, 0), .3, .5, 'none', 3, 'paint'),
    glass=Mat('#c8d4d4', .05, 0, 'none', 0, 'glass'), decal=Mat('#ffffff', .5, 0, 'none', 0, 'decal'),
)
# lamp channels in the 'x' slot: 1 head, 2 tail/brake, 3 reverse, 4 amber, 5..8 siren groups, 9 always, 10 screen, 11..14 switchable
def lamp(c, ch=9, r=.15): return Mat(c, r, 0, 'none', 0, 'kit', ch)


# ------------------------------------------------------------------ geometry gathering
class Chunk:
    __slots__ = ('v', 'n', 't', 'c', 's', 'uv', 'ao', 'tag')


class Part:
    def __init__(s, name='body', pivot=(0, 0, 0), parent=None, **extra):
        s.name, s.pivot, s.parent, s.extra = name, V(pivot), parent, extra
        s.g = {}; s.R = np.eye(3); s.T = np.zeros(3); s.mat = M['plastic']; s.tag = 0; s.q = 1.0; s.shade = None

    # -- state
    def m(s, mat, c=None, **kw):
        if isinstance(mat, str): mat = M[mat]
        s.mat = mat(c, **kw) if c is not None or kw else mat; return s

    @contextlib.contextmanager
    def at(s, x=0, y=0, z=0, ry=0, rx=0, rz=0, sc=1, R=None):
        if not np.isscalar(x): x, y, z = x
        oR, oT = s.R, s.T
        L = (rotY(ry) @ rotX(rx) @ rotZ(rz)) if R is None else np.asarray(R, float)
        L = L @ np.diag(np.broadcast_to(np.asarray(sc, float), 3))
        s.T = oT + oR @ V(x, y, z); s.R = oR @ L
        try: yield s
        finally: s.R, s.T = oR, oT

    def seg(s, n, lo=4): return max(lo, int(round(n * s.q)))

    def add(s, v, t, n=None, uv=None, c=None, mat=None, world=False):
        v = np.asarray(v, float).reshape(-1, 3); t = np.asarray(t, np.int64).reshape(-1, 3)
        if not len(t): return None
        mat = mat or s.mat
        if isinstance(mat, str): mat = M[mat]
        n = vnormals(v, t) if n is None else np.broadcast_to(np.asarray(n, float), v.shape)
        if not world:
            v = v @ s.R.T + s.T; n = nrm(n @ np.linalg.inv(s.R))
            if np.linalg.det(s.R) < 0: t = t[:, ::-1]
        k = Chunk(); k.v, k.n, k.t = v, np.array(n), t
        k.c = np.broadcast_to(mat.c if c is None else np.asarray(c, float), v.shape).copy()
        if s.shade is not None: k.c = np.clip(k.c * np.asarray(s.shade(v))[..., None] if np.ndim(s.shade(v[:1])) == 1 else s.shade(v), 0, 1)
        k.s = np.tile([mat.r, mat.m, (mat.l + 16 * mat.w) / 255, mat.x / 255], (len(v), 1))
        k.uv = None if uv is None else np.asarray(uv, float); k.ao = np.ones(len(v)); k.tag = s.tag
        s.g.setdefault(mat.g, []).append(k); return k

    def merge(s, o):
        for g, L in o.g.items():
            for k in L:
                q = s.add(k.v, k.t, k.n, k.uv, k.c, Mat(g=g)); q.s = k.s.copy(); q.ao = k.ao.copy()
        return s

    def mirror(s, fn):
        """Call fn(side) for +1 and -1 with x mirrored."""
        for sd in (1, -1):
            with s.at(sc=(sd, 1, 1)): fn(sd)

    # -- sheets
    def grid(s, G, out=None, mask=None, uv=None, c=None, wrap=False, n=None, both=False, mat=None):
        """Quad sheet through G[r, c, 3]. `out` is a direction or f(points)->directions the front should face."""
        G = np.asarray(G, float)
        if wrap:
            G = np.concatenate([G, G[:, :1]], 1)
            if uv is not None and np.shape(uv)[1] == G.shape[1] - 1: uv = np.concatenate([uv, uv[:, :1]], 1)
            if c is not None and np.ndim(c) == 3 and np.shape(c)[1] == G.shape[1] - 1: c = np.concatenate([c, c[:, :1]], 1)
        r, cc = G.shape[:2]; t = gridtri(r, cc, mask); v = G.reshape(-1, 3)
        if not len(t): return None
        if n is None:
            n = weld_normals(v, t) if wrap or mask is None else vnormals(v, t)
        else: n = np.asarray(n, float).reshape(-1, 3)
        if out is not None:
            cen = v[t].mean(1); fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
            d = out(cen) if callable(out) else np.broadcast_to(V(out), cen.shape)
            if (fn * d).sum() < 0: t = t[:, ::-1]; n = -n
        uvf = np.zeros((len(v), 2)) if uv is None else np.asarray(uv, float).reshape(-1, 2)
        cf = np.zeros((len(v), 3)) if c is None else np.broadcast_to(np.asarray(c, float), G.shape).reshape(-1, 3)
        if mask is not None: v, t, n, uvf, cf = compact(v, t, n, uvf, cf)
        k = s.add(v, t, n, None if uv is None else uvf, None if c is None else cf, mat)
        if both: s.add(v, t[:, ::-1], -n, None if uv is None else uvf, None if c is None else cf, mat)
        return k

    def solid(s, G, cap0=True, cap1=True, uv=None, c=None, flatcaps=True, mat=None):
        """Closed tube through rings G[r, c, 3]."""
        G = np.asarray(G, float); cen = G.mean(1)
        mid = (cen[:-1] + cen[1:]) / 2
        W = np.concatenate([G, G[:, :1]], 1); r, cc = W.shape[:2]
        t = gridtri(r, cc); v = W.reshape(-1, 3)
        fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); tc = v[t].mean(1)
        ref = np.repeat(mid, (cc - 1) * 2, 0)
        flip = (fn * (tc - ref)).sum() < 0
        if flip: t = t[:, ::-1]
        n = weld_normals(v, t)
        if c is not None and np.ndim(c) == 3: c = np.concatenate([c, c[:, :1]], 1).reshape(-1, 3)
        s.add(v, t, n, None if uv is None else np.concatenate([uv, uv[:, :1]], 1).reshape(-1, 2), c, mat)
        for on, i, j in ((cap0, 0, 1), (cap1, -1, -2)):
            if not on: continue
            ring = G[i]; d = cen[i] - cen[j]
            if np.linalg.norm(ring - cen[i], axis=1).max() < 1e-6: continue
            s.fan(ring, d, mat=mat)

    def fan(s, ring, out, c=None, mat=None):
        ring = np.asarray(ring, float); cen = ring.mean(0) if c is None else V(c); N = len(ring)
        v = np.vstack([cen, ring]); i = np.arange(N); t = np.stack([np.zeros(N, int), i + 1, (i + 1) % N + 1], 1)
        fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]).sum(0)
        if fn @ V(out) < 0: t = t[:, ::-1]; fn = -fn
        return s.add(v, t, nrm(fn), mat=mat)

    def quad(s, a, b, c, d, uv=None, mat=None, both=False):
        v = np.array([a, b, c, d], float); n = nrm(np.cross(v[1] - v[0], v[3] - v[0])); t = np.array([[0, 1, 2], [0, 2, 3]])
        k = s.add(v, t, n, uv, mat=mat)
        if both: s.add(v, t[:, ::-1], -n, uv, mat=mat)
        return k

    def poly(s, P, z=0, holes=(), flip=False, uv=None, mat=None):
        """Flat polygon in local XY facing +Z."""
        A, T = triangulate(ccw(P) if not holes else P, holes)
        v = np.c_[A, np.full(len(A), z)]; n = V(0, 0, 1)
        if flip: T = T[:, ::-1]; n = -n
        return s.add(v, T, n, uv(A) if callable(uv) else uv, mat=mat)

    def decal(s, rect, w, h, x=0, y=0, z=0, mat=None, nx=1, ny=1):
        """Textured rectangle in local XY facing +Z. rect = (u0, v0, u1, v1) in image space (v down)."""
        u0, v0, u1, v1 = rect
        U, W = np.meshgrid(np.linspace(0, 1, nx + 1), np.linspace(0, 1, ny + 1))
        G = np.stack([x + (U - .5) * w, y + (W - .5) * h, np.full_like(U, z)], -1)
        uv = np.stack([u0 + (u1 - u0) * U, v1 + (v0 - v1) * W], -1)
        return s.grid(G, out=(0, 0, 1), uv=uv, mat=mat or M['decal'])

    # -- solids
    def box(s, c, size, b=.005, seg=1, mat=None, sub=0):
        """Rounded box centred at c. b = bevel radius."""
        h = V(size) / 2; c = V(c); b = min(b, h.min() * .95)
        if b <= 1e-5 or s.q < .4 and b < .01:
            for ax in range(3):
                for sg in (1, -1):
                    i, j = (ax + 1) % 3, (ax + 2) % 3; P = np.zeros((4, 3)); P[:, ax] = sg * h[ax]
                    P[:, i] = np.array([-1, 1, 1, -1]) * h[i]; P[:, j] = np.array([-1, -1, 1, 1]) * h[j]
                    n = np.zeros(3); n[ax] = sg; t = np.array([[0, 1, 2], [0, 2, 3]])
                    s.add(P + c, t if sg > 0 else t[:, ::-1], n, mat=mat)
            return
        seg = max(1, seg if s.q >= .7 else 1)
        def axis(k):
            inner = h[k] - b; e = [inner + b * math.tan(PI / 4 * (q / seg)) for q in range(seg + 1)]
            mids = list(np.linspace(-inner, inner, max(1, int(2 * inner / sub)) + 1)[1:-1]) if sub else []
            return np.array([-q for q in e[::-1]] + mids + e)
        A = [axis(k) for k in range(3)]; inner = h - b
        vs, ns, ts, off = [], [], [], 0
        for ax in range(3):
            i, j = (ax + 1) % 3, (ax + 2) % 3
            I, J = np.meshgrid(A[i], A[j])
            for sg in (1, -1):
                P = np.zeros(I.shape + (3,)); P[..., ax] = sg * h[ax]; P[..., i] = I; P[..., j] = J; P = P.reshape(-1, 3)
                core = np.clip(P, -inner, inner); n = nrm(P - core)
                t = gridtri(*I.shape)
                ts.append((t if sg > 0 else t[:, ::-1]) + off); vs.append(core + n * b + c); ns.append(n); off += len(P)
        return s.add(np.vstack(vs), np.vstack(ts), np.vstack(ns), mat=mat)

    def span(s, a, b, bev=.005, **kw):
        a, b = V(a), V(b); return s.box((a + b) / 2, np.abs(b - a), bev, **kw)

    def lathe(s, prof, seg=24, a0=0, arc=2 * PI, sharp=50, uv=None, c=None, mat=None, smooth=0):
        """Revolve [(r, y), ...] about Y. Going upward the outside faces out."""
        P = np.asarray(prof, float)
        if smooth: P = spline(P, smooth); P[:, 0] = np.maximum(P[:, 0], 0)
        seg = s.seg(seg, 6); full = arc >= 2 * PI - 1e-6
        a = a0 + np.linspace(0, arc, seg + 1)
        d = np.diff(P, axis=0); L = np.linalg.norm(d, axis=1); keep = L > 1e-9
        sn = np.stack([d[:, 1], -d[:, 0]], 1) / np.maximum(L, 1e-12)[:, None]
        cs = math.cos(math.radians(sharp)); run = np.r_[0, np.cumsum(L)]
        vs, ns, ts, us, off = [], [], [], [], 0
        ca, sa = np.cos(a), np.sin(a)
        for i in range(len(d)):
            if not keep[i]: continue
            for e, k in ((0, i), (1, i + 1)):
                nn = sn[i].copy(); o = i - 1 if e == 0 else i + 1
                if 0 <= o < len(d) and keep[o] and sn[o] @ sn[i] > cs: nn = nrm(sn[i] + sn[o])
                r, y = P[k]
                vs.append(np.stack([r * ca, np.full_like(a, y), -r * sa], 1)); ns.append(np.stack([nn[0] * ca, np.full_like(a, nn[1]), -nn[0] * sa], 1))
                if uv is not None: us.append(np.stack([uv[0] + (uv[2] - uv[0]) * (a - a0) / arc, np.full_like(a, uv[3] + (uv[1] - uv[3]) * run[k] / run[-1])], 1))
            ts.append(gridtri(2, seg + 1) + off); off += 2 * (seg + 1)
        return s.add(np.vstack(vs), np.vstack(ts), np.vstack(ns), np.vstack(us) if us else None, c, mat)

    def cyl(s, a, b, r, r2=None, seg=16, bev=0, caps=True, mat=None):
        a, b = V(a), V(b); L = np.linalg.norm(b - a); r2 = r if r2 is None else r2
        if L < 1e-9: return
        bev = min(bev, L * .4, r * .5, r2 * .5)
        P = ([(0, 0)] if caps else []) + ([(r - bev, 0), (r, bev), (r2, L - bev), (r2 - bev, L)] if bev else [(r, 0), (r2, L)]) + ([(0, L)] if caps else [])
        with s.at(a, R=basis(b - a)): return s.lathe(P, seg, mat=mat)

    def ball(s, c, r, seg=16, sc=(1, 1, 1), mat=None, rings=None):
        sc = np.broadcast_to(np.asarray(r, float), 3) * np.asarray(sc, float) if np.ndim(r) else np.asarray(sc, float) * r
        rings = s.seg(rings or max(4, seg // 2), 3); seg = s.seg(seg, 6)
        th = np.linspace(-PI / 2, PI / 2, rings + 1)[:, None]; ph = np.linspace(0, 2 * PI, seg + 1)[None]
        n = np.stack([np.cos(th) * np.cos(ph), np.sin(th) + 0 * ph, -np.cos(th) * np.sin(ph)], -1)
        return s.add((n * sc + V(c)).reshape(-1, 3), gridtri(rings + 1, seg + 1), nrm(n / sc).reshape(-1, 3), mat=mat)

    def torus(s, R, r, seg=24, sides=8, arc=2 * PI, a0=0, mat=None):
        """Ring in the XZ plane."""
        seg = s.seg(seg, 6); sides = s.seg(sides, 4)
        a = a0 + np.linspace(0, arc, seg + 1)[:, None]; b = np.linspace(0, 2 * PI, sides + 1)[None]
        n = np.stack([np.cos(b) * np.cos(a), np.sin(b) + 0 * a, -np.cos(b) * np.sin(a)], -1)
        v = np.stack([R * np.cos(a) + 0 * b, 0 * a + 0 * b, -R * np.sin(a) + 0 * b], -1) + n * r
        return s.add(v.reshape(-1, 3), gridtri(seg + 1, sides + 1)[:, ::-1], n.reshape(-1, 3), mat=mat)

    def sweep(s, path, prof, closed=False, up=(0, 1, 0), caps=True, scale=None, loop=True, mat=None, twist=0, frames=None):
        """Sweep a 2D profile [(side, up), ...] along a path."""
        P = np.asarray(path, float); prof = np.asarray(prof, float); N = len(P)
        if closed and np.linalg.norm(P[0] - P[-1]) > 1e-9: P = np.vstack([P, P[:1]]); N += 1
        T = np.gradient(P, axis=0)
        if closed: T[0] = T[-1] = P[1] - P[-2]
        T = nrm(T)
        if frames is None:
            U = np.zeros_like(P); u = V(up)
            if abs(u @ T[0]) > .95: u = V(1, 0, 0) if abs(T[0][0]) < .9 else V(0, 0, 1)
            u = nrm(u - T[0] * (u @ T[0]))
            for i in range(N):
                u = nrm(u - T[i] * (u @ T[i])); U[i] = u
            if closed:  # spread the mismatch
                e = U[-1]; ang = math.atan2(np.cross(e, U[0]) @ T[0], e @ U[0])
                for i in range(N):
                    a = ang * i / (N - 1); U[i] = U[i] * math.cos(a) + np.cross(T[i], U[i]) * math.sin(a)
        else:
            U = np.asarray(frames, float); U = nrm(U - T * (U * T).sum(1, keepdims=True))
        S = np.cross(T, U)
        k = np.ones(N) if scale is None else np.broadcast_to(np.asarray(scale, float), (N,)) if np.ndim(scale) <= 1 else np.asarray(scale, float)
        kx, ky = (k, k) if k.ndim == 1 else (k[:, 0], k[:, 1])
        G = P[:, None] + S[:, None] * (prof[None, :, 0] * kx[:, None])[..., None] + U[:, None] * (prof[None, :, 1] * ky[:, None])[..., None]
        if loop: s.solid(G, caps and not closed, caps and not closed, mat=mat)
        else: s.grid(G, out=lambda q: q - P[np.argmin(((q[:, None] - P[None]) ** 2).sum(2), 1)], mat=mat)
        return G

    def tube(s, path, r, sides=8, closed=False, caps=True, mat=None, smooth=0):
        P = spline(path, smooth, closed) if smooth else np.asarray(path, float)
        rr = np.asarray(r, float)
        if rr.ndim: rr = np.interp(np.linspace(0, 1, len(P)), np.linspace(0, 1, len(rr)), rr)
        if closed and np.linalg.norm(P[0] - P[-1]) > 1e-9: P = np.vstack([P, P[:1]]); rr = np.r_[rr, rr[:1]] if rr.ndim else rr
        return s.sweep(P, circle(1, s.seg(sides, 3)), closed, caps=caps, scale=np.broadcast_to(rr, (len(P),)).copy(), mat=mat)

    def beam(s, a, b, w, h, bev=.004, up=(0, 1, 0), mat=None):
        a, b = V(a), V(b)
        with s.at((a + b) / 2, R=look(b - a, up)): return s.box((0, 0, 0), (w, h, np.linalg.norm(b - a)), bev, mat=mat)

    def extrude(s, P, z0, z1, bev=0, holes=(), seg=1, mat=None, back=True, front=True, sharp=40):
        """Extrude a 2D outline along local Z with optional bevelled rims."""
        P = ccw(P); bev = min(bev, (z1 - z0) * .45)
        H = [ccw(h)[::-1] for h in holes]
        rings = [(0, z0 + bev), (0, z1 - bev)]
        if bev > 0:
            e = [(bev * (1 - math.cos(q)), bev * math.sin(q)) for q in np.linspace(0, PI / 2, seg + 1)]
            rings = ([(d, z0 + bev - o) for d, o in e[:0:-1]] if back else [(0, z0)]) + rings + [(d, z1 - bev + o) for d, o in e[1:]]
            if not back: rings[1] = (0, z0 + bev)
        for L in [P] + H:
            G = np.array([np.c_[inset(L, d) if d else L, np.full(len(L), z)] for d, z in rings])
            W = np.concatenate([G, G[:, :1]], 1); t = gridtri(*W.shape[:2])
            v, t, n = autosmooth(W.reshape(-1, 3), t, sharp if bev == 0 or seg == 1 else max(sharp, 50))
            s.add(v, t, n, mat=mat)
        F = inset(P, bev) if bev else P; FH = [inset(h, bev) if bev else h for h in H]
        if front: s.poly(F, z1, FH, mat=mat)
        if back: s.poly(F if bev else P, z0, FH if bev else H, flip=True, mat=mat)

    def slab(s, P, y0, y1, **kw):
        """Extrude an outline given in (x, z) upward."""
        f = lambda Q: np.asarray(Q, float) * [1, -1]
        if 'holes' in kw: kw['holes'] = [f(h) for h in kw['holes']]
        with s.at(R=rotX(-PI / 2)): s.extrude(f(P), y0, y1, **kw)

    def side(s, P, x0, x1, **kw):
        """Extrude an outline given in (z, y) across X."""
        f = lambda Q: np.asarray(Q, float) * [-1, 1]
        if 'holes' in kw: kw['holes'] = [f(h) for h in kw['holes']]
        with s.at(R=rotY(PI / 2)): s.extrude(f(P), x0, x1, **kw)

    def pillow(s, c, size, puff=.3, n=8, e=.35, mat=None, warp=None):
        """Soft rounded block (superellipsoid). e small = boxy."""
        c, h = V(c), V(size) / 2; n = s.seg(n, 4)
        th = np.linspace(-PI / 2, PI / 2, n + 1)[:, None]; ph = np.linspace(0, 2 * PI, 2 * n, endpoint=False)[None]
        f = lambda x, k: np.sign(x) * np.abs(x) ** k
        G = np.stack([f(np.cos(th), e) * f(np.cos(ph), e), f(np.sin(th), e) + 0 * ph, f(np.cos(th), e) * f(np.sin(ph), e)], -1) * h
        if warp is not None: G = warp(G)
        G = G + c
        W = np.concatenate([G, G[:, :1]], 1); t = gridtri(*W.shape[:2]); v = W.reshape(-1, 3)
        fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
        if (fn * (v[t].mean(1) - c)).sum() < 0: t = t[:, ::-1]
        return s.add(v, t, weld_normals(v, t), mat=mat)

    def mesh(s, v, t, angle=None, **kw):
        v, t = np.asarray(v, float), np.asarray(t, int)
        if angle is None: return s.add(v, t, **kw)
        v, t, n = autosmooth(v, t, angle); return s.add(v, t, n, **kw)

    # -- output
    def arrays(s, g):
        L = s.g[g]; off = 0; T = []
        for k in L: T.append(k.t + off); off += len(k.v)
        cat = lambda f: np.concatenate([f(k) for k in L])
        hasuv = any(k.uv is not None for k in L)
        return dict(v=cat(lambda k: k.v), n=cat(lambda k: k.n), c=cat(lambda k: k.c), s=cat(lambda k: k.s), ao=cat(lambda k: k.ao),
                    uv=cat(lambda k: k.uv if k.uv is not None else np.zeros((len(k.v), 2))) if hasuv else None, t=np.concatenate(T))

    def tris(s): return sum(len(k.t) for L in s.g.values() for k in L)


class Model:
    def __init__(s, name, q=1.0, **extra):
        s.name, s.q, s.parts, s.extra, s.morphs = name, q, {}, extra, {}
    def part(s, name='body', pivot=(0, 0, 0), parent=None, **extra):
        if name not in s.parts: p = s.parts[name] = Part(name, pivot, parent, **extra); p.q = s.q
        return s.parts[name]
    def tris(s): return sum(p.tris() for p in s.parts.values())


# ------------------------------------------------------------------ Blender bridge
def to_b(v): v = np.asarray(v, float); return np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1)
def to_g(v): v = np.asarray(v, float); return np.stack([v[..., 0], v[..., 2], -v[..., 1]], -1)


def bl_clear():
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)


def bl_obj(name, v, t, smooth=True):
    import bpy
    me = bpy.data.meshes.new(name); v = to_b(v); t = np.asarray(t, np.int32)
    me.vertices.add(len(v)); me.vertices.foreach_set('co', v.astype(np.float32).ravel())
    me.loops.add(t.size); me.loops.foreach_set('vertex_index', t.ravel())
    me.polygons.add(len(t)); me.polygons.foreach_set('loop_start', np.arange(len(t), dtype=np.int32) * 3)
    me.update(calc_edges=True)
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(t), bool))
    ob = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(ob); return ob


def bl_select(ob):
    import bpy
    for o in bpy.context.scene.objects: o.select_set(False)
    ob.select_set(True); bpy.context.view_layer.objects.active = ob


def bl_apply(ob):
    import bpy
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    ob.modifiers.clear(); ob.data = me; return ob


def bl_get(ob):
    me = ob.data; me.calc_loop_triangles()
    v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v)
    t = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', t)
    Mx = np.array(ob.matrix_world); v = v.reshape(-1, 3).astype(float) @ Mx[:3, :3].T + Mx[:3, 3]
    return to_g(v), t.reshape(-1, 3).astype(np.int64)


def bl_drop(ob):
    import bpy
    me = ob.data; bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)


def weld(v, t, eps=1e-5):
    _, first, inv = np.unique(np.round(v / eps).astype(np.int64), axis=0, return_index=True, return_inverse=True)
    t = inv.ravel()[t]; ok = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])
    return v[first], t[ok]


def decimate(v, t, target, sym=False):
    if len(t) <= target: return v, t
    ob = bl_obj('dec', v, t); m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = target / len(t); m.use_collapse_triangulate = True
    if sym: m.use_symmetry = True; m.symmetry_axis = 'X'
    bl_apply(ob); r = bl_get(ob); bl_drop(ob); return r


def subdivide(v, t, levels=1):
    ob = bl_obj('sub', v, t); m = ob.modifiers.new('s', 'SUBSURF'); m.levels = levels
    bl_apply(ob); r = bl_get(ob); bl_drop(ob); return r


def bvh(v, t):
    from mathutils.bvhtree import BVHTree
    return BVHTree.FromPolygons(np.asarray(v).tolist(), np.asarray(t).tolist())


def ao_rays(v, n, tree, rays=16, dist=.5, bias=.002, floor=None, seed=1):
    rng = np.random.default_rng(seed)
    k = np.arange(rays) + .5; r = np.sqrt(k / rays); a = k * 2.39996
    H = np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)
    ref = np.where(np.abs(n[:, 1:2]) < .9, [[0, 1, 0]], [[1, 0, 0]])
    T = nrm(np.cross(n, ref)); B = np.cross(n, T)
    rot = rng.random(len(v)) * 6.283; c, s_ = np.cos(rot)[:, None], np.sin(rot)[:, None]
    T2, B2 = T * c + B * s_, B * c - T * s_
    out = np.ones(len(v)); cast = tree.ray_cast
    for i0 in range(0, len(v), 4000):
        sl = slice(i0, i0 + 4000)
        D = H[None, :, 0:1] * T2[sl, None] + H[None, :, 1:2] * B2[sl, None] + H[None, :, 2:3] * n[sl, None]
        O = v[sl] + n[sl] * bias
        F = np.full(D.shape[:2], dist)
        if floor is not None:
            dy = D[..., 1]; F = np.where(dy < -1e-4, np.minimum(dist, np.maximum(0, (O[:, None, 1] - floor) / np.minimum(dy, -1e-4))), dist)
        Ol, Dl, Fl = O.tolist(), D.tolist(), F.tolist()
        for i in range(len(Ol)):
            o = Ol[i]; occ = 0.; di = Dl[i]; fi = Fl[i]
            for j in range(rays):
                lim = fi[j]; h = cast(o, di[j], lim)
                occ += 1 - (h[3] if h[0] is not None else lim) / dist
            out[i0 + i] = 1 - occ / rays
    return out


def bake_ao(model, dist=.4, rays=16, floor=None, skip=(), strength=1., least=.15, only=None, occluders=None):
    """Per-vertex occlusion for every opaque chunk of a model."""
    parts = [p for n, p in model.parts.items() if n not in skip and not p.extra.get('noao')]
    occ = [model.parts[n] for n in occluders] if occluders else parts
    vs, ts, off = [], [], 0
    for p in occ:
        for g, L in p.g.items():
            if g.startswith('glass') or g == 'decal': continue
            for k in L: vs.append(k.v); ts.append(k.t + off); off += len(k.v)
    if not vs: return
    tree = bvh(np.vstack(vs), np.vstack(ts))
    chunks = [k for p in (parts if only is None else [model.parts[n] for n in only]) for g, L in p.g.items() if not g.startswith('glass') for k in L]
    if not chunks: return
    v = np.vstack([k.v for k in chunks]); n = np.vstack([k.n for k in chunks])
    key = np.c_[np.round(v / (dist / 60)), np.round(n * 3)].astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    ao = ao_rays(v[first], n[first], tree, rays, dist, max(dist / 200, .0004), floor)[inv.ravel()]
    ao = np.maximum(least, 1 - (1 - ao) * strength); o = 0
    for k in chunks: k.ao = k.ao * ao[o:o + len(k.v)]; o += len(k.v)


# ------------------------------------------------------------------ glb writer
class GLB:
    def __init__(s):
        s.j = dict(asset=dict(version='2.0', generator='the-hangover props kit'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[])
        s.bin = bytearray(); s.mats = {}; s.unit = 1 / 3600  # metres per step of stored positions

    def acc(s, a, kind, ctype=5126, norm=False, target=34962, mm=False):
        dt = {5126: '<f4', 5121: 'u1', 5123: '<u2', 5125: '<u4', 5122: '<i2', 5120: 'i1'}[ctype]
        a = np.ascontiguousarray(a, dt)
        while len(s.bin) % 4: s.bin.append(0)
        bv = dict(buffer=0, byteOffset=len(s.bin), byteLength=a.nbytes)
        if target: bv['target'] = target
        s.bin += a.tobytes(); s.j['bufferViews'].append(bv)
        ac = dict(bufferView=len(s.j['bufferViews']) - 1, componentType=ctype, count=len(a), type=kind)
        if norm: ac['normalized'] = True
        if mm: ac['min'] = np.atleast_1d(a.min(0)).astype(float).tolist(); ac['max'] = np.atleast_1d(a.max(0)).astype(float).tolist()
        s.j['accessors'].append(ac); return len(s.j['accessors']) - 1

    def mat(s, name):
        if name not in s.mats: s.mats[name] = len(s.j['materials']); s.j['materials'].append(dict(name=name))
        return s.mats[name]

    def node(s, name, parent=None, **kw):
        s.j['nodes'].append(dict(name=name, **kw)); i = len(s.j['nodes']) - 1
        if parent is None: s.j['scenes'][0]['nodes'].append(i)
        else: s.j['nodes'][parent].setdefault('children', []).append(i)
        return i

    def image(s, data, mime='image/webp'):
        while len(s.bin) % 4: s.bin.append(0)
        s.j['bufferViews'].append(dict(buffer=0, byteOffset=len(s.bin), byteLength=len(data))); s.bin += data
        s.j.setdefault('images', []).append(dict(bufferView=len(s.j['bufferViews']) - 1, mimeType=mime)); return len(s.j['images']) - 1

    def prim(s, A, g, origin=(0, 0, 0), morphs=None, extra=None):
        u8 = lambda a: np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)
        v = A['v'] - V(origin); n = A['n']; col = u8(np.c_[A['c'], A['ao']]); srf = u8(A['s']); uv = A.get('uv'); T = A['t']
        if not extra:
            key = np.hstack([np.round(v * 5000), np.round(n * 60), col, srf] + ([np.round(uv * 8192)] if uv is not None else [])).astype(np.int64)
            _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
            T = inv.ravel()[T]; T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]
            if not len(T): T = np.array([[0, 0, 0]])
            v, n, col, srf = v[first], n[first], col[first], srf[first]
            if uv is not None: uv = uv[first]
            if morphs: morphs = [(a[first], b[first]) for a, b in morphs]
        q16 = lambda a: np.clip(np.round(a / s.unit), -32767, 32767).astype(np.int16)
        assert np.abs(v).max() / s.unit < 32767, 'model too large for this unit'
        at = dict(POSITION=s.acc(q16(v), 'VEC3', 5122, mm=True), NORMAL=s.acc(n, 'VEC3'), _COL=s.acc(col, 'VEC4', 5121, True), _SRF=s.acc(srf, 'VEC4', 5121, True))
        if uv is not None: at['TEXCOORD_0'] = s.acc(np.round(np.clip(uv, 0, 1) * 65535), 'VEC2', 5123, True) if uv.min() >= 0 and uv.max() <= 1 else s.acc(uv, 'VEC2')
        for k, (a, kind, ct, nm) in (extra or {}).items(): at[k] = s.acc(a, kind, ct, nm)
        idx = T.ravel(); p = dict(attributes=at, indices=s.acc(idx, 'SCALAR', 5123 if len(v) < 65535 else 5125, target=34963), material=s.mat(g))
        if morphs: p['targets'] = [dict(POSITION=s.acc(q16(dv), 'VEC3', 5122, mm=True), NORMAL=s.acc(np.round(np.clip(dn, -1, 1) * 127), 'VEC3', 5120, True)) for dv, dn in morphs]
        return p

    def model(s, model, parent=None, root=True):
        top = s.node(model.name, parent, **({'extras': model.extra} if model.extra else {})) if root else parent
        ids = {}
        for name, p in model.parts.items():
            par = model.parts.get(p.parent); o = p.pivot - (par.pivot if par else 0)
            kw = {}
            if np.abs(o).max() > 1e-9: kw['translation'] = [round(float(x), 5) for x in o]
            if p.extra: kw['extras'] = p.extra
            prims, names = [], []
            for g in p.g:
                A = p.arrays(g); mo = []
                for mn, fn in model.morphs.items():
                    if p.extra.get('rigid'): break
                    dv, dn = fn(A['v'], A['n'], g, p); mo.append((dv, dn))
                if mo and not any(np.abs(dv).max() > 1e-5 for dv, _ in mo): mo = []
                if mo: names = list(model.morphs)
                prims.append(s.prim(A, g, p.pivot, mo))
            if prims:
                me = dict(name=name, primitives=prims)
                if names:
                    # every primitive of a mesh needs the same targets
                    for pr, g in zip(prims, p.g):
                        if 'targets' not in pr:
                            z = np.zeros((s.j['accessors'][pr['attributes']['POSITION']]['count'], 3)); pr['targets'] = [dict(POSITION=s.acc(z, 'VEC3', 5122, mm=True), NORMAL=s.acc(z, 'VEC3', 5120, True)) for _ in names]
                    me['extras'] = dict(targetNames=names); me['weights'] = [0] * len(names)
                s.j['meshes'].append(me); kw['mesh'] = len(s.j['meshes']) - 1
            ids[name] = s.node(name, ids[p.parent] if par else top, **kw)
        return top

    def save(s, name, compress=True):
        path = name if os.path.isabs(name) else os.path.join(OUT, name)
        os.makedirs(os.path.dirname(path), exist_ok=True)
        while len(s.bin) % 4: s.bin.append(0)
        s.j['buffers'] = [dict(byteLength=len(s.bin))]
        s.j['scenes'][0]['extras'] = dict(unit=s.unit)
        js = json.dumps(s.j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
        data = struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(s.bin)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(s.bin), 0x004E4942) + bytes(s.bin)
        raw = os.path.join(WORK, os.path.basename(path)) if compress else path
        open(raw, 'wb').write(data)
        if compress: subprocess.run(['node', os.path.join(HERE, 'pack.mjs'), raw, path], check=True)
        print(f'wrote {os.path.relpath(path, GAME)} {os.path.getsize(path) / 1024:.0f} KB (raw {len(data) / 1024:.0f})', flush=True)
        return path


def save(models, name, unit=None):
    g = GLB()
    if unit: g.unit = unit
    for m in (models if isinstance(models, (list, tuple)) else [models]): g.model(m)
    return g.save(name)


def args():
    return sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
