# Garments cut for the leads: shells grown over the body with clean edges and real thickness,
# cloth draped in Blender, and cloth painted in the space of the body (folds, seams, pockets, zips).
import os, sys, math
import numpy as np, cv2
from scipy import ndimage, sparse
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fig import *
from gear import spline
PI = math.pi

# ------------------------------------------------------------------ noise in space
_perm = np.random.default_rng(7).random(4096).astype(np.float32)
def n3(P, f=10., seed=0):
    """Value noise over points, in -1..1."""
    q = np.asarray(P, np.float32) * np.asarray(f, np.float32) + seed * 17.31
    i = np.floor(q).astype(np.int64); t = q - i; t = t * t * (3 - 2 * t)
    def h(a, b, c): return _perm[((i[..., 0] + a) * 73856093 ^ (i[..., 1] + b) * 19349663 ^ (i[..., 2] + c) * 83492791) & 4095]
    x0 = h(0, 0, 0) * (1 - t[..., 0]) + h(1, 0, 0) * t[..., 0]; x1 = h(0, 1, 0) * (1 - t[..., 0]) + h(1, 1, 0) * t[..., 0]
    x2 = h(0, 0, 1) * (1 - t[..., 0]) + h(1, 0, 1) * t[..., 0]; x3 = h(0, 1, 1) * (1 - t[..., 0]) + h(1, 1, 1) * t[..., 0]
    y0 = x0 * (1 - t[..., 1]) + x1 * t[..., 1]; y1 = x2 * (1 - t[..., 1]) + x3 * t[..., 1]
    return ((y0 * (1 - t[..., 2]) + y1 * t[..., 2]) * 2 - 1).astype(np.float32)
def fbm3(P, f=10., seed=0, o=3):
    return sum(n3(P, np.asarray(f) * 2.03 ** i, seed + i) / 2 ** i for i in range(o))

def folds(f, P, arm, leg, amt=1.0, seed=0, scale=1.0):
    """Height of cloth folds over a body in T-pose, roughly -1..1. `arm`, `leg`: membership of each point."""
    J = f.J; k = f.k; x, y, z = P[..., 0], P[..., 1], P[..., 2]; ax = np.abs(x)
    w = fbm3(P, 6, seed, 2); gate = ss(-.4, .6, n3(P, 5, seed + 4)) * .8 + .2
    def crease(Q, fr, sd):
        # sharp valleys between soft swells
        v = n3(Q, np.asarray(fr) * scale, seed + sd) + .35 * n3(Q, np.asarray(fr) * scale * 2.1, seed + sd + 1)
        return (np.abs(v) ** .8) * 2.2 - .75
    Q = P + w[..., None] * .03
    sh, el, wr = J[7, 0], J[8, 0], J[9, 0]
    e = np.exp(-((ax - el) / (.1 * k)) ** 2) + .8 * np.exp(-((ax - (wr - .08 * k)) / (.07 * k)) ** 2) + .5 * np.exp(-((ax - (sh + .06)) / .07) ** 2)
    Qa = np.stack([Q[..., 0] + (Q[..., 1] - J[8, 1]) * .6, Q[..., 1], Q[..., 2]], -1)
    fa = crease(Qa, (26, 7, 7), 1) * (.3 + e)
    kn = J[19, 1]
    e = np.exp(-((y - kn) / (.1 * k)) ** 2) + 1.1 * np.exp(-((y - .2 * k) / (.1 * k)) ** 2) + .7 * np.exp(-((y - (f.hy - .12 * k)) / .08) ** 2)
    Ql = np.stack([Q[..., 0], Q[..., 1] + Q[..., 2] * .5 + (ax - .1) * .4, Q[..., 2]], -1)
    fl = crease(Ql, (7, 22, 7), 3) * (.25 + e)
    Qt = np.stack([Q[..., 0], Q[..., 1] + ax * .8, Q[..., 2]], -1)
    drag = crease(Qt, (8, 20, 8), 5) * np.exp(-((ax - .12 * k) / .08) ** 2) * np.exp(-((y - (J[7, 1] - .18 * k)) / .14) ** 2)
    waist = crease(Q, (9, 24, 9), 7) * np.exp(-((y - (f.hy + .12 * k)) / .1) ** 2)
    hang = crease(Q, (16, 3, 16), 9) * ss(J[7, 1] - .05, f.hy + .1, y) * .7
    tor = np.clip(1 - arm - leg, 0, 1)
    return (np.clip((fa * arm + fl * leg + (drag + waist * .8 + hang) * tor) * gate, -1.5, 1.5) * amt).astype(np.float32)

def seg(P, a, b):
    """Distance from points to a segment, and the parameter along it."""
    a, b = np.asarray(a, np.float32), np.asarray(b, np.float32); d = b - a
    t = np.clip(((P - a) @ d) / (d @ d + 1e-12), 0, 1); return np.linalg.norm(P - a - t[..., None] * d, axis=-1), t
def poly(P, pts):
    best = np.full(P.shape[:-1], 9., np.float32); along = np.zeros_like(best); acc = 0.
    for a, b in zip(pts[:-1], pts[1:]):
        d, t = seg(P, a, b); L = float(np.linalg.norm(np.subtract(b, a))); m = d < best
        best = np.where(m, d, best); along = np.where(m, acc + t * L, along); acc += L
    return best, along
def rrect(u, v, cx, cy, w, h, r=.01):
    """Signed distance to a rounded rectangle (negative inside)."""
    qx = np.abs(u - cx) - w / 2 + r; qy = np.abs(v - cy) - h / 2 + r
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r

# ------------------------------------------------------------------ a canvas over cloth
class Cloth:
    """Paint on a surface through its texel positions. Heights are in millimetres."""
    def __init__(s, f, P, N, arm, leg, col, kind='cloth', cov=None, base=None, rough=None, px=None):
        s.f = f; s.P = P.astype(np.float32); s.N = N; s.S = P.shape[0]
        s.x, s.y, s.z = s.P[..., 0], s.P[..., 1], s.P[..., 2]; s.ax = np.abs(s.x)
        s.arm, s.leg = arm, leg; s.tor = np.clip(1 - arm - leg, 0, 1)
        s.front = ss(-.1, .3, N[..., 2]) * (s.z > f.J[1, 2] - .02); s.back = ss(-.1, .3, -N[..., 2]) * (s.z < f.J[1, 2] + .02)
        s.kind = kind; s.col = hexc(col)
        s.c = np.ones(P.shape, np.float32) * s.col if base is None else base.astype(np.float32).copy()
        s.h = np.zeros(P.shape[:2], np.float32); s.r = np.full(P.shape[:2], ROUGH[kind] if rough is None else rough, np.float32)
        s.ao = np.ones(P.shape[:2], np.float32); s.cov = np.ones(P.shape[:2], bool) if cov is None else cov
        if px is None:
            d = np.linalg.norm(s.P[:, 1:] - s.P[:, :-1], axis=-1); d = d[(d > 1e-5) & (d < .02)]; px = float(np.median(d)) if len(d) else .002
        s.px = px; s.xy = s.P[..., :2]; s.axy = np.stack([s.ax, s.y], -1)
        s.along = (s.ax - f.J[7, 0]) / (f.J[9, 0] - f.J[7, 0])
        s.ang = np.arctan2(s.y - f.J[8, 1], s.z - f.J[8, 2])   # around the arm: 0 front, +pi/2 top
    def Y(s, t): return s.f.hy + (s.f.nk - s.f.hy) * t   # 0 at the hips, 1 at the neck
    def m(s, d, soft=None):
        e = soft or s.px * .8; return 1 - ss(-e, e, d)
    def tint(s, m, col, k=1.):
        s.c = mix(s.c, hexc(col) * np.ones_like(s.c) if not np.ndim(col) == 3 else col, np.clip(m, 0, 1) * k); return s
    def shade(s, m, k): s.c = s.c * (1 + (k - 1) * np.clip(m, 0, 1))[..., None]; return s
    def weave(s, kind=None, amt=1., where=1.):
        """The surface of the fabric itself."""
        kind = kind or s.kind; S = s.S; q = S / 1024; yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
        fine = noise(S, S, .6 * q + .3, 3); mid = fbm3(s.P, 25, 5, 2); big = fbm3(s.P, 5, 6, 2)
        v = 1 + big * .05 * amt; h = mid * .3; r = mid * .04
        if kind in ('canvas', 'cloth'):
            g = np.sin(xx * 2.2) * np.sin(yy * 2.2); h = h + g * .12 + fine * .12; v = v * (1 + fine * .025 * amt + g * .02 * amt)
        elif kind == 'denim':
            g = np.sin((xx + yy) * 1.6); slub = noise(S, S, (6 * q, .7), 4); h = h + g * .2 + slub * .15; v = v * (1 + (g * .05 + slub * .06) * amt)
        elif kind == 'nylon':
            cr = fbm3(s.P, (30, 45, 30), 8, 3); h = cr * .7; v = v * (1 + cr * .03 * amt); r = cr * .06
        elif kind == 'leather':
            cr = fbm3(s.P, (30, 50, 30), 8, 3); cell = np.abs(noise(S, S, 1.2 * q + .3, 9)); h = cr * 1.2 + cell * .25; v = v * (1 + cr * .08 * amt); r = cr * .12 + cell * .04
        elif kind in ('silk', 'velvet'):
            cr = fbm3(s.P, (30, 8, 30), 8, 2); h = cr * .6; v = v * (1 + cr * .05 * amt); r = cr * .05
        elif kind == 'knit':
            g = np.abs(np.sin(xx * 1.1 + np.sin(yy * .8) * .8)); h = g * .5 + fine * .2; v = v * (1 + (g - .6) * .18 * amt + fine * .03)
        elif kind == 'terry':
            g = noise(S, S, .7 * q + .3, 11); h = g * .12; v = v * (1 + g * .025 * amt)
        elif kind == 'tweed':
            col = (xx // 10) % 2; g = np.sin((np.where(col > 0, xx, -xx) + yy) * 1.3); fl = noise(S, S, .7, 12)
            h = g * .35 + fl * .3; v = v * (1 + (g * .12 + fl * .1) * amt)
            s.c = s.c + (ss(1.8, 2.5, fl) * .08 * amt * where)[..., None] * np.array([1, .7, .4], np.float32)
        elif kind == 'ripstop':
            g = np.maximum(ss(.8, 1, np.sin(xx * .9)), ss(.8, 1, np.sin(yy * .9))); h = h + g * .15 + fine * .1; v = v * (1 + g * .03 * amt + fine * .02)
        s.h += h * amt * where; s.c = s.c * (1 + (v - 1) * where)[..., None]; s.r = s.r + r * amt * where; return s
    def fold(s, amt=1., depth=3., seed=0, scale=1., where=1.):
        F = folds(s.f, s.P, s.arm, s.leg, amt, seed or s.f.seed, scale) * where
        s.h += F * depth; s.ao *= 1 - .2 * np.clip(-F, 0, 1); s.c = s.c * (1 + .04 * F)[..., None]; return s
    def seam(s, d, along=None, where=1., stitch=True, thread=None, gap=.005):
        """A sewn seam along the zero line of distance field `d`."""
        g = np.exp(-(d / .0016) ** 2) * where; puff = np.exp(-((np.abs(d) - .006) / .005) ** 2) * where
        s.h += puff * .8 - g * 1.5; s.shade(g, .6); s.ao *= 1 - .3 * g
        if stitch and along is not None: s.stitch(np.abs(d) - gap, along, where, thread)
        return s
    def stitch(s, d, along, where=1., thread=None):
        t = (1 - ss(.0004, .0011, np.abs(d))) * ss(-.2, .3, np.sin(along * 2 * PI / .007)) * where
        if thread is None: s.shade(t, 1.25 if lum(s.col) < .5 else .8)
        else: s.tint(t, thread, .8)
        s.h += t * .3; return s
    def panel(s, d, where=1., lift=1.5, col=None, k=None, stitch=True, rough=None, thread=None):
        """A patch of cloth laid on top (pockets, flaps, yokes)."""
        m = s.m(d) * where; edge = np.exp(-(np.maximum(d, 0) / .004) ** 2) * (d > 0) * where
        s.h += blur(m, 1) * lift; s.ao *= 1 - .35 * edge; s.shade(edge, .75)
        if col is not None: s.tint(m, col)
        if k is not None: s.shade(m, k)
        if rough is not None: s.r = mix(s.r, rough, m)
        if stitch: s.stitch(d + .005, s.x + s.y + s.z, where, thread)
        return m
    def zip(s, d, along, where=1., col='#8c8e92', w=.004, tape=None):
        t = s.m(np.abs(d) - w * 2.2) * where; s.tint(t, tape) if tape else s.shade(t, .7); s.h -= t * .6
        teeth = s.m(np.abs(d) - w) * where; g = .6 + .4 * (np.sin(along * 2 * PI / .005 + np.sign(d) * 1.5) > 0)
        s.c = mix(s.c, hexc(col) * g[..., None], teeth); s.h += teeth * g * 1.5; s.r = mix(s.r, .35, teeth); return s
    def button(s, u, v, cx, cy, r=.007, where=1., col='#2a2622'):
        d = np.hypot(u - cx, v - cy) - r; m = s.m(d) * where
        s.ao *= 1 - .4 * np.exp(-(np.maximum(d, 0) / .003) ** 2) * (d > 0) * where
        s.tint(m, col); s.h += m * (2 + 1.5 * ss(0, -r, d)); s.r = mix(s.r, .35, m); s.shade(s.m(d + r * .6) * where, .7); return s
    def rib(s, m, u, pitch=.006, k=.85):
        g = np.sin(u * 2 * PI / pitch); s.h += g * .8 * m; s.c = s.c * (1 + (k * (1 + g * .1) - 1) * m)[..., None]; return s
    def quilt(s, m, u, v, pitch=.04):
        a = np.abs(((u + v) / pitch) % 1 - .5); b = np.abs(((u - v) / pitch) % 1 - .5); d = .5 - np.maximum(a, b)
        g = np.sqrt(np.clip(d * 4, 0, 1)); s.h += g * 3 * m; s.c = s.c * (1 + (g - .8) * .3 * m)[..., None]; s.ao *= 1 - .3 * (1 - g) * m; return s
    def wear(s, amt=.5, where=1., edge=None):
        f = s.f; n = fbm3(s.P, 9, f.seed + 20, 3); fine = fbm3(s.P, 60, f.seed + 21, 2)
        grime = (ss(.6 * f.k, .1, s.y) * .7 + ss(.1, .6, n) * .5) * amt * where
        s.c = s.c * (1 - .35 * np.clip(grime, 0, 1))[..., None]
        rub = np.exp(-((s.y - f.J[19, 1]) / .08) ** 2) * s.leg * (s.N[..., 2] > 0) + np.exp(-((s.ax - f.J[8, 0]) / .07) ** 2) * s.arm
        rub = rub + ss(.93, 1., s.along) * s.arm + np.clip(s.h / 4, 0, 1) * .5 + (0 if edge is None else edge)
        rub = np.clip(rub * (.6 + fine), 0, 1) * amt * where
        l = lum(s.c)[..., None]; s.c = s.c + rub[..., None] * (.07 + (l - s.c) * .6); s.r = s.r - rub * .08; return s
    def stain(s, amt=.5, where=1., col=(.7, .62, .5)):
        n = fbm3(s.P, 6, s.f.seed + 40, 4); m = ss(.25, .4, n) * amt * where
        rim = np.exp(-((n - .27) / .02) ** 2) * amt * where
        s.c = s.c * (1 - (m * .6 + rim * .3)[..., None] * (1 - np.array(col, np.float32))); return s
    def normals(s, k=1.):
        return h2n(blur(s.h, .6), k / (s.px * 1000))

# ------------------------------------------------------------------ painting the body's own clothes
def relief(f, mask, k=1., hp=.02):
    """Shading of the source garment inside `mask`, as a multiplier around 1."""
    l = lum(f.bimg0) + .02; sel = mask > .5
    if sel.sum() < 20: return np.ones_like(l)
    sig = f.S * hp; m = mask.astype(np.float32)
    loc = blur(l * m, sig) / (blur(m, sig) + 1e-3); mean = np.median(l[sel])
    return np.clip(1 + ((l / (loc + 1e-3) - 1) * .8 + (loc / mean - 1) * .35) * k, .45, 1.6).astype(np.float32)

def redress(f, mask, col, kind='cloth', keep=.6, weave=None, fold=.6, wear=0., region='top', depth=2.5, rough=None, flatn=.5):
    """Replace the cloth under `mask` with a new fabric. Returns the canvas; call `done(c)` after detailing it."""
    mask = np.clip(mask, 0, 1).astype(np.float32)
    base = hexc(col) * relief(f, mask, keep)[..., None]
    c = Cloth(f, f.bp, f.bnrm, np.clip(f.r_arm, 0, 1), np.clip(f.r_legs, 0, 1), col, kind, f.bcov, base, rough)
    c.mask = mask; c.flatn = flatn; c.weave(weave or kind)
    if fold: c.fold(fold, depth)
    if wear: c.wear(wear)
    if region == 'top': f.cls_top = kind
    elif region == 'legs': f.cls_legs = kind
    elif region == 'both': f.cls_top = f.cls_legs = kind
    return c
def done(c):
    f = c.f; m = c.mask
    f.bimg = mix(f.bimg, np.clip(c.c * (.6 + .4 * c.ao)[..., None], 0, 1), m).astype(np.float32)
    f.bn = mix(f.bn, f.bn * c.flatn + c.normals(), m).astype(np.float32)
    f.brough = mix(f.brough, np.clip(c.r, .1, 1), m).astype(np.float32); f.bskin = (f.bskin * (1 - m)).astype(np.float32)
    f.bspec = f.bspec * (1 - m)

# ------------------------------------------------------------------ mesh surgery
def cut(V, F, d, *attrs):
    """Keep the part of a mesh where d > 0, splitting triangles on the zero line."""
    V = list(map(tuple, V)); A = [list(a) for a in attrs]; d = list(d); cache = {}; out = []
    def mid(i, j):
        key = (min(i, j), max(i, j))
        if key not in cache:
            t = d[i] / (d[i] - d[j]); cache[key] = len(V)
            V.append(tuple(np.add(V[i], (np.subtract(V[j], V[i])) * t))); d.append(0.)
            for a in A: a.append(a[i] + (a[j] - a[i]) * t)
        return cache[key]
    for tri in F:
        ins = [d[i] > 0 for i in tri]; n = sum(ins)
        if n == 3: out.append(tuple(tri))
        elif n:
            r = ins.index(True) if n == 1 else (ins.index(False) + 1) % 3
            a, b, c = tri[r], tri[(r + 1) % 3], tri[(r + 2) % 3]
            if n == 1: out.append((a, mid(a, b), mid(a, c)))
            else: bc, ca = mid(b, c), mid(c, a); out += [(a, b, bc), (a, bc, ca)]
    F = np.array(out, np.int64).reshape(-1, 3); u, inv = np.unique(F, return_inverse=True)
    return (np.array(V)[u], inv.reshape(-1, 3), *[np.array(a)[u] for a in A])

def split(V, F, *attrs):
    """Split every triangle in four."""
    e = np.sort(edges(F), 1); u, inv = np.unique(e, axis=0, return_inverse=True); m = inv.reshape(3, -1).T + len(V)
    a, b, c = F.T; ab, bc, ca = m.T
    F2 = np.concatenate([np.c_[a, ab, ca], np.c_[ab, b, bc], np.c_[ca, bc, c], np.c_[ab, bc, ca]])
    g = lambda X: np.concatenate([X, (X[u[:, 0]] + X[u[:, 1]]) / 2])
    return (g(V), F2, *[g(x) for x in attrs])

def welded(m, F=None):
    F = m.F if F is None else F; g = m.take(F); idx, inv = weld(g.P, 4000); F = inv[g.F]
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    return g.P[idx].copy(), F, g.W[idx].copy()

def largest(V, F, *attrs, keep=1):
    A = adjacency(len(V), F); n, lab = connected_components(A, directed=False)
    if n <= keep: return (V, F, *attrs)
    big = np.argsort(-np.bincount(lab))[:keep]; F = F[np.isin(lab[F[:, 0]], big)]
    u, inv = np.unique(F, return_inverse=True); return (V[u], inv.reshape(-1, 3), *[a[u] for a in attrs])

def smooth_border(V, F, it=8):
    be = border(F); bnd = np.zeros(len(V), bool); bnd[be.ravel()] = True
    e = np.concatenate([be, be[:, ::-1]]); Ab = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (len(V),) * 2).tocsr()
    Vb = relax(V, Ab, it, .5, ~bnd); return Vb, bnd

def taubin(V, A, it=10, fixed=None):
    for _ in range(it): V = relax(V, A, 1, .5, fixed); V = relax(V, A, 1, -.53, fixed)
    return V

def unwrap(V, F, S=1024):
    import xatlas
    at = xatlas.Atlas(); at.add_mesh(V.astype(np.float32), F.astype(np.uint32))
    co = xatlas.ChartOptions(); co.max_iterations = 2
    po = xatlas.PackOptions(); po.resolution = S; po.padding = 6; po.bilinear = True
    at.generate(co, po); vm, I, uv = at.get_mesh(0)
    return vm.astype(np.int64), I.astype(np.int64), uv.astype(float)

def sheet(f, c, ao=None, kind=None, low=0.):
    """Register a painted canvas as a full-size swatch."""
    cov = c.cov
    sw = dict(c=fillout(np.clip(c.c, 0, 1), cov).astype(np.float32), n=fillout(c.normals(), cov).astype(np.float32), r=fillout(np.clip(c.r, .08, 1), cov),
              ao=fillout(np.clip(c.ao * (1 if ao is None else ao), 0, 1), cov), x=low, kind=kind or c.kind, big=True, full=True, i=len(f.swatches), mapped=True, pad=0.)
    f.swatches.append(sw); return sw

class Garment:
    """A welded shell with weights."""
    def __init__(s, f, V, F, W): s.f, s.V, s.F, s.W = f, V, F, W
    @property
    def N(s): return vnormals(s.V, s.F)
    def edge_dist(s, P):
        be = border(s.F)
        if not len(be): return np.full(P.shape[:-1], 1.)
        pts = np.concatenate([s.V[be[:, 0]] * (1 - t) + s.V[be[:, 1]] * t for t in np.linspace(0, 1, 6)])
        return cKDTree(pts).query(P.reshape(-1, 3))[0].reshape(P.shape[:-1])
    def canvas(s, col, kind='cloth', S=None, rough=None):
        S = S or s.f.S; vm, I, uv = unwrap(s.V, s.F, S); s.vm, s.I, s.uv = vm, I, uv
        N = s.N; s.m = Mesh(s.V[vm], N[vm], uv, s.W[vm], I, w=vm)
        W = s.W[vm]; (P, NN, ch), cov = raster(s.m, S, s.m.P, s.m.N, np.c_[ws(W, ARMS), ws(W, LEGS)])
        c = s.c = Cloth(s.f, P, norm(NN).astype(np.float32), np.clip(ch[..., 0], 0, 1), np.clip(ch[..., 1], 0, 1), col, kind, cov, rough=rough)
        c.edge = np.ones((S, S), np.float32); c.edge[cov] = s.edge_dist(P[cov]); c.edge = fillout(c.edge, cov)
        return c
    def hem(s, w=.012, thread=None, k=.9):
        c = s.c; m = c.m(c.edge - w); c.h += blur(m, 1) * 1.2; c.shade(m, k); c.stitch(c.edge - w * .8, c.x + c.y * 1.3 + c.z, 1., thread); return m
    def finish(s, thick=.006, reg=1, lining=.55, low=0., tag='worn'):
        f, c = s.f, s.c
        sw = sheet(f, c, low=low); m = f.add(s.m, sw, reg, tag); m.bake_ao = sw
        if thick: s.rim(thick, sw, reg, tag)
        return m
    def rim(s, thick, sw, reg, tag):
        """Turn the open edges inward so the cloth has thickness."""
        be = border(s.F)
        if not len(be): return
        key = set(map(tuple, be.tolist())); E = np.array([q for q in edges(s.F).tolist() if (min(q), max(q)) in key]).reshape(-1, 2)
        u, inv = np.unique(E, return_inverse=True); E = inv.reshape(-1, 2); N = s.N[u]; V = s.V[u]
        # direction leading into the cloth
        A = adjacency(len(s.V), s.F); cen = (A @ s.V) / (np.asarray(A.sum(1)) + 1e-9); inn = cen[u] - V; inn = norm(inn - N * (inn * N).sum(1, keepdims=True))
        rows = [V, V - N * thick * .5 - inn * thick * .3, V - N * thick, V - N * thick + inn * .02]
        n = len(u); P = np.concatenate(rows); NN = np.concatenate([N, norm(-inn), norm(-inn - N), -N])
        first = np.zeros(len(s.V), int); first[s.vm] = np.arange(len(s.vm)); uv = np.tile(s.uv[first[u]], (4, 1))
        a, b = E[:, 0], E[:, 1]; F = []
        for r in range(3): o = r * n; F += [np.c_[b + o, a + o, a + o + n], np.c_[b + o, a + o + n, b + o + n]]
        m = Mesh(P, NN, uv, np.tile(s.W[u], (4, 1)), np.concatenate(F), w=np.arange(4 * n))
        s.f.add(m, sw, reg, tag)

def shell(f, field, pad=.012, ease=None, smooth=12, sub=1, fold=0., fscale=.6, hide=True, src=None, drape=0., bones=None, tuck=0.):
    """Grow a garment over the body wherever field(P, W) > 0.
    pad: stand-off in metres. ease(P, W): extra stand-off. drape: how far cloth hangs straight down from what is above it."""
    b = src or f.body
    keepF = b.F if bones is None else b.F[ws(b.W, bones)[b.F].mean(1) > .3]
    V, F, W = welded(b, keepF)
    V, F, W = cut(V, F, field(V, W), W); V, F, W = largest(V, F, W)
    for _ in range(sub): V, F, W = split(V, F, W)
    V, bnd = smooth_border(V, F, 6); A = adjacency(len(V), F)
    V0 = V.copy(); V = taubin(V, A, smooth, bnd)
    # fill hollows: cloth bridges them
    for _ in range(3):
        R = relax(V, A, 6, .5, bnd); N = vnormals(V, F); out = ((R - V) * N).sum(1); V = V + N * np.maximum(out, 0)[:, None]
    N = vnormals(V, F); N = norm(relax(N, A, 4, .5))
    off = np.full(len(V), pad * f.k) + (ease(V, W) if ease else 0)
    off = relax(off[:, None], A, 3, .5)[:, 0]
    if tuck: off = off * (1 - tuck * bnd)
    V = V + N * off[:, None]
    if drape:
        tor = ws(W, TORSO + side('th')) > .6; cz = np.median(V[tor][:, 2]) if tor.any() else 0
        ang = np.arctan2(V[:, 0], V[:, 2] - cz); r = np.hypot(V[:, 0], V[:, 2] - cz)
        bins = ((ang + PI) / (2 * PI) * 48).astype(int) % 48; top = np.zeros(48); add = np.zeros(len(V))
        y0 = f.J[7, 1] - .08
        for i in np.argsort(-V[:, 1]):
            if not tor[i] or V[i, 1] > y0: continue
            k = bins[i]; top[k] = max(top[k] - 0, r[i]); add[i] = (top[k] - r[i]) * drape
        add = relax(add[:, None], A, 8, .5)[:, 0]
        V = V + np.c_[np.sin(ang), 0 * ang, np.cos(ang)] * add[:, None]
    V = taubin(V, A, 4, bnd)
    if fold:
        N = vnormals(V, F); h = folds(f, V, np.clip(ws(W, ARMS), 0, 1), np.clip(ws(W, LEGS), 0, 1), 1, f.seed, fscale)
        h = relax(h[:, None].astype(float), A, 1, .5)[:, 0]; V = V + N * (np.maximum(h, -.4) * fold)[:, None]
    W = relax(W, A, 6, .5)
    if hide and src is None:
        d = field(f.body.P, f.body.W); f.keep &= ~((d[f.body.F].min(1) > (hide if hide is not True else .04)) & (cKDTree(V).query(f.body.P[f.body.F].mean(1))[0] < .12))
    return Garment(f, V, F, W)

# ------------------------------------------------------------------ fitting things onto a surface
class Surf:
    def __init__(s, V, F, W):
        s.V, s.F, s.W = V, F, W; s.N = vnormals(V, F)
        s.bk = baker.Baker(V, np.zeros_like(V), np.zeros((len(V), 2)), F, np.zeros(len(F)), [baker.bmat(flags=baker.M_TWO)])
        s.tree = cKDTree(V)
    def hit(s, O, D):
        O = np.asarray(O, float).reshape(-1, 3); D = np.broadcast_to(np.asarray(D, float), O.shape)
        r = s.bk.cast(O, D, 5.); t = r[:, 0]; ok = (t > 0) & (t < 4)
        P = O + D * np.where(ok, t, 0)[:, None]
        if (~ok).any(): P[~ok] = s.V[s.tree.query(O[~ok] + D[~ok] * .5)[1]]
        return P
    def w(s, P, k=6):
        P = np.asarray(P); d, i = s.tree.query(P.reshape(-1, 3), k=k); w = 1 / (d + .005); w /= w.sum(1, keepdims=True)
        return (s.W[i] * w[..., None]).sum(1).reshape(P.shape[:-1] + (NB,))
    def n(s, P):
        P = np.asarray(P); d, i = s.tree.query(P.reshape(-1, 3), k=6); return norm(s.N[i].mean(1)).reshape(P.shape)
    def on(s, x, y, side=1, off=0.):
        """Points on the front (side 1) or back (-1)."""
        x, y = np.broadcast_arrays(x, y); O = np.stack([x, y, np.full(x.shape, side * 1.)], -1).reshape(-1, 3)
        P = s.hit(O, (0, 0, -side)); return (P + s.n(P) * off).reshape(x.shape + (3,))

def surf(g):
    if isinstance(g, Garment): return Surf(g.V, g.F, g.W)
    if isinstance(g, Mesh): return Surf(*welded(g))
    return Surf(*welded(g.body, g.body.F[g.keep]))

def slab(f, S, sw, outline_grid, lift=.006, thick=None, puff=.004, W=None, reg=1):
    """A raised patch (pocket, flap, placket) from a grid of surface points."""
    G = np.asarray(outline_grid); N = S.n(G); R, C, _ = G.shape
    v, u = np.mgrid[0:R, 0:C] / np.array([R - 1, C - 1])[:, None, None]
    dome = np.sin(u * PI) * np.sin(v * PI)
    top = G + N * (lift + puff * dome)[..., None]
    # skirt down to the surface all round
    ring_ = [(0, j) for j in range(C)] + [(i, C - 1) for i in range(1, R)] + [(R - 1, j) for j in range(C - 2, -1, -1)] + [(i, 0) for i in range(R - 2, -1, -1)]
    ii = tuple(np.array(ring_).T); cen = G.reshape(-1, 3).mean(0)
    Wf = (lambda P: S.w(P)) if W is None else (lambda P: W)
    m = f.grid(top, sw, Wf(top), out=cen - N.reshape(-1, 3).mean(0) * .2, reg=reg)
    side_ = np.stack([top[ii], G[ii] - N[ii] * .004]); f.grid(side_, sw, Wf(side_), out=cen, reg=reg)
    return m

def pocket(f, S, sw, cx, cy, w, h, side=1, lift=.006, flap=None, puff=.006, n=7):
    u, v = np.meshgrid(np.linspace(-.5, .5, n), np.linspace(.5, -.5, n))
    G = S.on(cx + u * w, cy + v * h, side); G = ndimage.uniform_filter(G, (3, 3, 1), mode='nearest')
    slab(f, S, sw, G, lift, puff=puff)
    if flap is not None:
        u, v = np.meshgrid(np.linspace(-.54, .54, n), np.linspace(.54, .22, 4))
        G = S.on(cx + u * w, cy + v * h, side); G = ndimage.uniform_filter(G, (3, 3, 1), mode='nearest')
        slab(f, S, flap, G, lift + puff + .004, puff=.002)

def piping(f, S, sw, pts, r=.004, side=1, off=.002, n=24, flat=1.):
    pts = np.asarray(pts, float); P = spline(pts, n) if len(pts) > 2 else np.linspace(pts[0], pts[1], n)
    Q = S.on(P[:, 0], P[:, 1], side, off); Q = ndimage.uniform_filter1d(Q, 3, axis=0, mode='nearest')
    return f.tube(Q, r, sw, S.w(Q), 6, flat=flat, up=(0, 0, 1))

def band_on(f, S, sw, y, h=.04, lift=.008, cz=None, a0=0., a1=2 * PI, cols=64, reg=1, tilt=None):
    """A strap around the trunk, found by casting inward."""
    cz = f.J[1, 2] if cz is None else cz; a = np.linspace(a0, a1, cols); d = np.c_[np.sin(a), 0 * a, np.cos(a)]
    def row(dy, o):
        yy = y + dy + (tilt(a) if tilt else 0 * a); O = np.c_[0 * a, yy, cz + 0 * a] + d * .6
        P = S.hit(O, -d); r = np.hypot(P[:, 0], P[:, 2] - cz); r = ndimage.gaussian_filter1d(ndimage.maximum_filter1d(r, 3, mode='wrap'), 1.5, mode='wrap')
        return np.c_[0 * a, yy, cz + 0 * a] + d * (r + o)[:, None]
    G = np.stack([row(h / 2, -.004), row(h / 2, lift), row(h / 4, lift * 1.15), row(-h / 4, lift * 1.15), row(-h / 2, lift), row(-h / 2, -.004)])
    return f.grid(G, sw, S.w(G), closed=a1 - a0 > 6.2, out=np.array([0, y, cz]), reg=reg)

def cuff(f, S, sw, t0, t1, lift=.006, a='fa', b='hand', sides='LR', n=20, bulge=.002, reg=1, prof=None):
    """A band around each limb between two fractions of the bone."""
    for sd in sides:
        A, Bp = f.J[B[a + sd]], f.J[B[b + sd]]; d = norm(Bp - A); L = np.linalg.norm(Bp - A)
        u = norm(np.cross(d, (0, 0, 1.))); v = np.cross(d, u); ang = np.linspace(0, 2 * PI, n + 1); D = np.cos(ang)[:, None] * u + np.sin(ang)[:, None] * v
        rows = []
        for t, o in (prof or ((0, -.004), (0, lift), (.5, lift + bulge), (1, lift), (1, -.006))):
            c = A + d * L * (t0 + (t1 - t0) * t); P = S.hit(c + D * .25, -D); r = np.linalg.norm(P - c, axis=1)
            r = np.minimum(r, np.median(r) * 1.5); r = ndimage.gaussian_filter1d(r, 1, mode='wrap'); r[-1] = r[0]
            rows.append(c + D * (r + o)[:, None])
        G = np.array(rows); m = f.grid(G, sw, S.w(G), closed=True, reg=reg)
        cen = A + d * L * (t0 + t1) / 2
        if ((m.P - cen) * m.N).sum() < 0: m.F = m.F[:, ::-1]; m.N = -m.N

def neck_ring(f):
    nk = f.J[4]; k = f.k; P = f.skull.P; q = P[(np.abs(P[:, 1] - (nk[1] + .04 * k)) < .015) & (np.abs(P[:, 0]) < .09)]
    if len(q) < 6: return np.array([0, nk[1], nk[2]]), .06 * k, .06 * k
    return np.array([0, nk[1], (q[:, 2].min() + q[:, 2].max()) / 2]), np.abs(q[:, 0]).max(), np.ptp(q[:, 2]) / 2

def collar2(f, sw, h=.05, gap=.35, pad=.014, flare=.012, fold=0., drop=.02, thick=.006, stand=1., reg=1, low=.03):
    """A collar with thickness. fold > 0 turns the top over and down by that much."""
    c, rx, rz = neck_ring(f); k = f.k; a = np.linspace(gap, 2 * PI - gap, 40); ca, sa = np.cos(a), np.sin(a)
    fr = np.maximum(ca, 0); hh = h * k * (1 - .35 * fr * stand)
    y0 = c[1] - low * k - drop * k * fr
    prof = [(.03, -.01), (.012, .15), (.004, .6), (flare, 1.)]
    if fold: prof += [(flare + .008, 1.04), (flare + .016, 1 - fold * .5), (flare + .026 + fold * .02, 1 - fold), (flare + .02 + fold * .02, 1 - fold), (flare + .006, .9)]
    else: prof += [(flare - thick * .5, 1.03), (flare - thick, 1.), (-thick * .5, .3)]
    G = np.array([np.stack([sa * (rx + pad + e * k), y0 + hh * t, c[2] + ca * (rz + pad + e * k)], 1) for e, t in prof])
    W = np.zeros(G.shape[:2] + (NB,)); up = np.clip(np.array([t for _, t in prof]), 0, 1)[:, None] * .35
    W[..., 3] = 1 - up; W[..., 4] = up
    return f.grid(G, sw, W, closed=gap == 0, out=np.array([0, c[1], c[2]]), reg=reg)

# ------------------------------------------------------------------ draped cloth
def drape(f, top, bot, flare=.08, pad=.02, gap=0., rows=22, cols=64, frames=40, stiff=5., mass=.3, pleat=.01, follow=.8, over=(), shrink=0., seed=0):
    """Simulate a hanging skirt of cloth in Blender, pinned at the waist. Heights are absolute."""
    import bl
    k = f.k; closed = gap == 0; a = np.linspace(gap, 2 * PI - gap, cols)
    b = f.body; sel = ws(b.W, TORSO + LEGS)[b.F].mean(1) > .5
    V, F, _ = welded(b, b.F[sel])
    pts = V if not over else np.concatenate([V] + [g.V for g in over])
    cz = np.median(V[np.abs(V[:, 1] - top) < .05][:, 2])
    d = np.c_[np.sin(a), 0 * a, np.cos(a)]
    pa = np.arctan2(pts[:, 0], pts[:, 2] - cz); pr = np.hypot(pts[:, 0], pts[:, 2] - cz)
    def env(y):
        m = np.abs(pts[:, 1] - y) < .03; out = np.zeros(cols)
        if m.sum() < 5: return out
        # the convex outline: support distance in each direction
        q = np.c_[pts[m, 0], pts[m, 2] - cz]; sup = (q @ d[:, [0, 2]].T).max(0)
        near = np.array([pr[m][np.abs(np.angle(np.exp(1j * (pa[m] - t)))) < .3].max(initial=0) for t in a])
        return np.minimum(sup, np.maximum(near, sup * .8))
    r = env(top); G = np.zeros((rows, cols, 3)); ph = np.random.default_rng(seed).uniform(0, 6, 3)
    for i in range(rows):
        t = i / (rows - 1); y = top + (bot - top) * t
        r = np.maximum(r, env(max(y, .2))); rr = ndimage.gaussian_filter1d(r, 2, mode='wrap' if closed else 'nearest')
        rr = rr + pad * (.6 + .4 * min(1, t * 5)) + flare * t + pleat * t * (np.sin(a * 11 + ph[0]) + .6 * np.sin(a * 17 + ph[1]))
        G[i] = np.c_[0 * a, np.full(cols, y), cz + 0 * a] + d * rr[:, None]
    pins = np.zeros((rows, cols)); pins[0] = 1; pins[1] = .6
    # start wider than it will hang, so that the spare cloth gathers into folds as it settles
    G0 = G.copy(); t = np.linspace(0, 1, rows)[:, None, None]
    G0 = G + d[None] * (t * .05 + t * pleat * 1.5 * np.sin(a * 7 + ph[2])[None, :, None]) + np.array([0, .06, 0]) * t
    try:
        R = bl.call('cloth', P=G0.astype(np.float32), cols=[(V.astype(np.float32), F.astype(np.int32))], frames=frames, mass=mass, stiff=stiff, shrink=shrink, pins=pins.astype(np.float32).ravel(), quality=8)
        R = np.asarray(R, float).reshape(G.shape)
        if np.isfinite(R).all():
            # keep the simulated folds, but hold the intended length and outline
            rel = R - (0, 0, cz); rr = np.hypot(rel[..., 0], rel[..., 2]); r0 = np.hypot(G[..., 0], G[..., 2] - cz)
            det = rr - ndimage.gaussian_filter(rr, (3, 6), mode=('nearest', 'wrap'))
            det = np.clip(ndimage.gaussian_filter(det, .8, mode=('nearest', 'wrap')), -.03, .04)
            G = G + d[None] * (det * 1.5 * np.minimum(1, t[..., 0] * 4))[..., None]
    except Exception as e: print('cloth failed', e)
    if closed: G[:, -1] = G[:, 0] = (G[:, 0] + G[:, -1]) / 2
    W = np.zeros((rows, cols, NB)); kn = f.J[B['shL'], 1]
    for i in range(rows):
        y = G[i, :, 1]; x = G[i, :, 0]; z = G[i, :, 2] - cz
        leg = sstep(0, .22, (f.hy + .1 - y) / f.hy) * follow
        sd = sstep(-.06, .06, x); shin = sstep(kn + .1, kn - .12, y)
        W[i, :, 0] = 1 - leg
        for s_, w_ in (('L', sd), ('R', 1 - sd)): W[i, :, B['th' + s_]] = leg * w_ * (1 - shin); W[i, :, B['sh' + s_]] = leg * w_ * shin
    return G, W

def grid_garment(f, G, W, closed=False, out=None):
    R, C, _ = G.shape; v, u = np.mgrid[0:R, 0:C]; i = (v[:-1, :-1] * C + u[:-1, :-1]).ravel()
    F = np.concatenate([np.c_[i, i + 1, i + C + 1], np.c_[i, i + C + 1, i + C]]); V = G.reshape(-1, 3).copy(); Wt = W.reshape(-1, NB)
    if closed:
        idx = np.arange(R * C).reshape(R, C); idx[:, -1] = idx[:, 0]; F = idx.ravel()[F]
        keep, inv = np.unique(F, return_inverse=True); V, Wt, F = V[keep], Wt[keep], inv.reshape(-1, 3)
    c = V.mean(0) if out is None else np.asarray(out)
    if ((V - c) * vnormals(V, F) * (1, 0, 1)).sum() < 0: F = F[:, ::-1]
    return Garment(f, V, F, Wt)
