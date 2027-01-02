# The wardrobe: cloth painted in body space, tailored shells, wigs, shaped faces, hats and trimmings.
import math, contextlib
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
import geo, model
from cast import *
from model import *
from geo import V, rx, ry, rz, mixc, n3, hexc, spline, cells, Canvas, text_mask, project

GOLD, SILVER, BLACK, WHITE = '#d4a640', '#b8bcc4', '#17171a', '#ece8e0'


def over(a, b, m):
    m = np.clip(np.asarray(m, float), 0, 1)[..., None]; return a * (1 - m) + hexc(b) * m


def rect(x, y, cx, cy, w, h, r=0., e=.0015):
    """Mask of a rounded rectangle of full size w, h."""
    return sstep(e, -e, srect(x, y, cx, cy, w, h, r))


def srect(x, y, cx, cy, w, h, r=0.):
    qx, qy = np.abs(x - cx) - w / 2 + r, np.abs(y - cy) - h / 2 + r
    return np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r


def disc(x, y, cx, cy, r, e=.0015): return sstep(r + e, r - e, np.hypot(x - cx, y - cy))
def oval(x, y, cx, cy, a, b, e=.05): return sstep(1 + e, 1 - e, np.hypot((x - cx) / a, (y - cy) / b))
def line(d, w=.002, e=.0012): return sstep(w + e, w - e, np.abs(d))
def span(v, a, b, e=.002): return sstep(a - e, a + e, v) * sstep(b + e, b - e, v)
def shade(c, k): return np.clip(hexc(c) * k, 0, 1)


def seg_d(x, y, pts):
    """Distance in the plane to a polyline."""
    d = np.full(np.shape(x), 9.)
    for (ax, ay), (bx, by) in zip(pts[:-1], pts[1:]):
        dx, dy = bx - ax, by - ay; t = np.clip(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy + 1e-12), 0, 1)
        d = np.minimum(d, np.hypot(x - ax - t * dx, y - ay - t * dy))
    return d


def gingham(u, v, s=.012):
    a = sstep(.02, -.02, (u / s) % 1 - .5); b = sstep(.02, -.02, (v / s) % 1 - .5)
    return (a + b) / 2


def brocade(u, v, s=.08):
    """A damask figure in 0..1 over metres."""
    a, b = u / s, v / (s * 1.3)
    b = b + (np.floor(a) % 2) * .5; x, y = a % 1 - .5, b % 1 - .5
    x = np.abs(x); r = np.hypot(x, y * .8); th = np.arctan2(y, x)
    petal = sstep(.03, 0, r - (.2 + .07 * np.cos(th * 8))) * (1 - sstep(.03, 0, r - .09) * .7)
    ogee = sstep(.04, .015, np.abs(x - (.4 * np.abs(np.cos(y * 3.14)) + .03)))
    curl = sstep(.03, .01, np.abs(np.hypot(x - .22, y - .3) - .08)) * (x > .16)
    return np.clip(petal + ogee * .8 + curl * .8 + sstep(.03, 0, r - .05), 0, 1)


def scroll(u, v, s=.1):
    a, b = u / s * 6.28, v / s * 6.28
    q = np.sin(a + 1.6 * np.sin(b)) * np.sin(b + 1.6 * np.sin(a * .5 + 1))
    return np.clip(sstep(.5, .62, q) + sstep(.1, .03, np.abs(q + .1)) * .7, 0, 1)


def lace(u, v, s=.05):
    a, b = u / s, v / s; a = a + (np.floor(b) % 2) * .5; x, y = a % 1 - .5, b % 1 - .5
    r = np.hypot(x, y); th = np.arctan2(y, x)
    fl = sstep(.04, 0, r - (.24 + .1 * np.cos(th * 6)))
    ring = sstep(.05, .02, np.abs(r - .42))
    net = sstep(.3, .6, np.sin(u * 900) * np.sin(v * 900)) * .4
    return np.clip(fl * (.6 + .4 * np.cos(th * 6)) + ring * .8 + net, 0, 1)


def ermine(u, v, s=.07):
    a, b = u / s, v / (s * 1.2); a = a + (np.floor(b) % 2) * .5; x, y = a % 1 - .5, b % 1 - .5
    tail = sstep(.02, -.02, np.maximum(np.abs(x) - (.015 + .07 * sstep(.3, -.2, y)), np.abs(y) - .28))
    dots = sum(disc(x, y, dx, .36, .035, .02) for dx in (-.08, 0, .08))
    return np.clip(tail + dots, 0, 1)


# ------------------------------------------------------------------ painting in body space
class Tex:
    """Texels of a surface with their places on the body. Masks are arrays over the same shape."""
    def __init__(s, P, N, col, kind='cloth', keep=None, fold=None, seed=0):
        s.P, s.N = P, N; s.x, s.y, s.z = P[..., 0], P[..., 1], P[..., 2]; s.ax = np.abs(s.x)
        s.sh = s.x.shape
        s.col = np.broadcast_to(hexc(col), s.sh + (3,)).astype(np.float32).copy()
        s.h = np.zeros(s.sh, np.float32); s.gl = np.full(s.sh, MAT[kind][2], np.float32); s.dye = np.zeros(s.sh, np.float32)
        s.cls = np.full(s.sh, MAT[kind][0], np.uint8); s.cov = np.zeros(s.sh, np.float32)
        s.fold = np.zeros(s.sh, np.float32) if fold is None else fold
        s.seed = seed; s._n = {}

    def n(s, f=20, o=1, k=0):
        key = (f, o, k)
        if key not in s._n: s._n[key] = n3(s.P, f, s.seed % 50 + k, o).astype(np.float32)
        return s._n[key]

    def m(s, m): return np.broadcast_to(np.clip(np.asarray(m, np.float32), 0, 1), s.sh)

    def put(s, m, col, kind=None, h=0., gl=None, dye=0., k=1., grain=.05, fold=1.):
        """Lay a material over mask m, raised h metres."""
        m = s.m(m) * k
        c = hexc(col) if isinstance(col, str) else np.asarray(col, np.float32)
        v = 1 + s.n(60, 2) * grain + s.n(9, 1, 3) * grain * .8 + s.fold * fold
        c = c * v[..., None] + (v[..., None] - 1) * .03
        s.col = s.col * (1 - m[..., None]) + c * m[..., None]
        if np.ndim(h) or h: s.h = s.h + h * m
        g = MAT[kind][2] if gl is None and kind else gl
        if g is not None: s.gl = s.gl * (1 - m) + g * m
        s.dye = s.dye * (1 - m) + dye * m
        if kind: s.cls = np.where(m > .5, MAT[kind][0], s.cls).astype(np.uint8)
        s.cov = np.maximum(s.cov, m)
        return m

    def tint(s, m, col, k=1.):
        m = s.m(m)[..., None] * k; s.col = s.col * (1 - m) + hexc(col) * m; return m

    def mul(s, m, k):
        m = s.m(m)[..., None]; s.col = s.col * (1 + (k - 1) * m)

    def seam(s, d, m=1., w=.0018, depth=.0012, dark=.7):
        q = line(d, w) * s.m(m); s.h = s.h - q * depth; s.mul(q, dark); return q

    def stitch(s, d, along, m=1., col=None, pitch=.008):
        q = line(d, .0008, .0006) * ((along / pitch) % 1 < .6) * s.m(m)
        if col: s.tint(q, col, .8)
        else: s.mul(q, 1.35)
        s.h = s.h + q * .0004

    def pocket(s, cx, cy, w, h, m=1., flap=.35, col=None, btn=None, x=None, y=None):
        x = s.x if x is None else x; y = s.y if y is None else y; m = s.m(m)
        d = srect(x, y, cx, cy, w, h, .008)
        body = sstep(.0015, -.0015, d) * m
        if col: s.put(body, col)
        s.h = s.h + body * .0025; s.seam(d, m, .0015)
        s.stitch(d + .006, x + y, m)
        if flap:
            fy = cy + h / 2 - h * flap
            fd = srect(x, y, cx, (fy + cy + h / 2) / 2 + .004, w + .008, h * flap + .008, .006)
            f = sstep(.0015, -.0015, fd) * m
            s.h = s.h + f * .002; s.seam(fd, m, .0015); s.mul(sstep(.012, 0, np.abs(y - fy + .008)) * (np.abs(x - cx) < w / 2) * m, .75)
            if btn: s.button(cx, fy + .014, .007, btn, m, x, y)

    def button(s, cx, cy, r, col, m=1., x=None, y=None, kind='metal'):
        x = s.x if x is None else x; y = s.y if y is None else y
        d = np.hypot(x - cx, y - cy); q = sstep(r + .001, r - .001, d) * s.m(m)
        if not q.any(): return
        s.put(q, col, kind, fold=0, grain=.02)
        s.h = s.h + np.sqrt(np.clip(1 - (d / r) ** 2, 0, 1)) * r * .5 * s.m(m)
        s.mul(sstep(r * 1.6, r, d) * (1 - q) * s.m(m), .75)

    def decal(s, img, cx, cy, w, h, m=1., x=None, y=None, col=None, kind=None, lift=.0008, rot=0., k=1.):
        x = s.x if x is None else x; y = s.y if y is None else y
        near = (np.abs(x - cx) < max(w, h) * .75) & (np.abs(y - cy) < max(w, h) * .75) & (s.m(m) > 0)
        if not near.any(): return
        smp = project(img, x[near], y[near], cx, cy, w, h, rot)
        a = np.zeros(s.sh, np.float32)
        if img.ndim == 2:
            a[near] = smp; s.put(a * s.m(m), col, kind, h=lift, k=k, fold=.5)
        else:
            a[near] = smp[:, 3]; c = np.zeros(s.sh + (3,), np.float32); c[near] = smp[:, :3]
            s.put(a * s.m(m), c, kind, h=lift, k=k, fold=.5, grain=.02)

    def text(s, txt, cx, cy, w, h, col, m=1., font='sans', **k):
        s.decal(text_mask(txt, 512, max(32, int(512 * h / w)), font), cx, cy, w, h, m, col=col, **k)

    def grime(s, k=.3, col='#4a4034', f=14):
        s.tint(sstep(.1, .9, s.n(f, 3, 11)) * k, col)

    def creases(s, amp=.002, f=14, along=(1, 3, 1), m=1.):
        """Soft wrinkles in the cloth."""
        q = n3(s.P * np.array(along), f, s.seed % 40 + 5, 2).astype(np.float32)
        r = (1 - np.abs(q)) ** 3 - .3
        s.h = s.h + r * amp * s.m(m); s.col = s.col * (1 + r[..., None] * .12 * s.m(m)[..., None])


INV = {v[0]: k for k, v in MAT.items()}


def texel_size(P, UV, n):
    T = P.reshape(-1, 3, 3); U = UV.reshape(-1, 3, 2)
    return np.linalg.norm(T[:, 0] - T[:, 1], axis=1).sum() / (np.linalg.norm(U[:, 0] - U[:, 1], axis=1).sum() * n + 1e-9)


class Body(Tex):
    """The avatar's own skin as a canvas. Masks: top, arms, legs, feet, hands, torso, front, back.
    `al` runs 0..1 from shoulder to wrist; `ang` goes round the torso (0 front, +pi/2 left)."""
    def __init__(s, f, keep=.5, n=BS):
        a, m = raster_smooth(f.bUV, np.concatenate([f.bP, f.bN], 1), n); a = fill(a, m)
        L = f.orig; rel = np.clip(L / (ndimage.gaussian_filter(L, 24) + .03), .6, 1.5) - 1
        super().__init__(a[..., :3], norm(a[..., 3:]), '#808080', fold=(rel * keep).astype(np.float32), seed=f.seed)
        s.f = f; s.col = f.bimg.copy(); s.gl = f.bgloss.copy(); s.keepn = keep; s.mask = m
        s.cls[:] = 255
        J = f.J; sh, wr = J[B['uaL'], 0], J[B['handL'], 0]
        s.hands = sstep(.3, .6, f.hands); s.arms = sstep(.35, .6, f.arms) * (1 - s.hands)
        s.feet = sstep(.4, .6, f.feet) * (1 - s.hands)
        s.legs = sstep(.4, .6, f.legs) * (1 - s.feet)
        s.torso = np.clip(1 - s.hands - s.arms - s.feet - s.legs, 0, 1)
        s.top = np.clip(s.torso + s.arms, 0, 1); s.body = 1 - s.hands; s.all = np.clip(s.top + s.legs, 0, 1)
        s.trunk = np.clip(s.torso + s.legs, 0, 1)
        s.cz = f.J[0, 2] + .01
        s.front = sstep(-.02, .03, s.z - s.cz) ; s.back = 1 - s.front
        s.fr = (s.z > s.cz).astype(np.float32) * s.trunk; s.bk = (s.z <= s.cz).astype(np.float32) * s.trunk
        s.al = (s.ax - sh) / (wr - sh)
        s.ang = np.arctan2(s.x, s.z - s.cz)
        s.u = s.ang * .16   # metres around the trunk
        s.hy, s.nk, s.sh_y, s.kn = f.hy, f.nk, J[B['uaL'], 1], J[B['shL'], 1]
        # coordinates around limbs, for patterns
        s.armu = np.arctan2(s.y - J[B['uaL'], 1], s.z - J[B['uaL'], 2]) * .05
        lx = s.ax - J[B['thL'], 0]
        s.legu = np.arctan2(lx, s.z - J[B['shL'], 2]) * .07
        s.pu = np.where(s.arms > .5, s.armu, np.where(s.y < f.hy - .08, s.legu, s.u))
        s.pv = np.where(s.arms > .5, s.ax, s.y)
        s.lx = lx

    def below(s, y, e=.002): return sstep(y + e, y - e, s.y)
    def above(s, y, e=.002): return sstep(y - e, y + e, s.y)
    def band(s, y, h, e=.002): return span(s.y, y - h / 2, y + h / 2, e) * s.trunk
    def sleeve(s, a, b=9, e=.006): return span(s.al, a, b, e) * s.arms

    def done(s):
        f = s.f; cov = s.cov
        f.bimg = np.clip(s.col, 0, 1).astype(np.float32); f.bgloss = np.clip(s.gl, 0, 1).astype(np.float32)
        f.dye = (f.dye * (1 - cov) + s.dye).astype(np.float32); f.skinm = (f.skinm * (1 - cov)).astype(np.float32)
        e = texel_size(f.bP, f.bUV, BS)
        b = geo.bump(ndimage.gaussian_filter(s.h, .8), 1 / e) - .5
        k = (1 - cov * (1 - s.keepn))[..., None]
        f.bn[..., :2] = np.clip(.5 + (f.bn[..., :2] - .5) * k + b, 0, 1)
        for c in np.unique(s.cls):
            if c != 255: f.layers.append((s.cls == c, INV[int(c)]))


def fabric(col, kind='cloth', grain=.05, fn=None, seed=0):
    """A painter for baked surfaces: fn(t) decorates a Tex."""
    def paint(p, n, *e):
        t = Tex(p, n, col, kind, seed=seed); t.put(1., col, kind, grain=grain)
        if fn: fn(t)
        return {'col': np.clip(t.col, 0, 1), 'h': t.h, 'gloss': np.clip(t.gl, 0, 1), 'dye': t.dye}
    return paint


# ------------------------------------------------------------------ cutting meshes cleanly
def clip(P, F, d, attrs=()):
    """Keep the part of a mesh where d >= 0, cutting triangles along d = 0."""
    d = np.asarray(d, float); ins = d >= 0
    cnt = ins[F].sum(1)
    keep = [F[cnt == 3]]
    cut = F[(cnt == 1) | (cnt == 2)]
    newP, newA, cache = [], [[] for _ in attrs], {}
    n0 = len(P)
    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in cache:
            t = d[a] / (d[a] - d[b]); cache[k] = n0 + len(newP); newP.append(P[a] + (P[b] - P[a]) * t)
            for L, A in zip(newA, attrs): L.append(A[a] + (A[b] - A[a]) * t)
        return cache[k]
    out = []
    for tri in cut:
        i = [bool(ins[v]) for v in tri]
        if sum(i) == 1:
            r = i.index(True); a, b, c = tri[r], tri[(r + 1) % 3], tri[(r + 2) % 3]
            out.append((a, mid(a, b), mid(a, c)))
        else:
            r = i.index(False); c, a, b = tri[r], tri[(r + 1) % 3], tri[(r + 2) % 3]
            m1, m2 = mid(b, c), mid(c, a); out += [(a, b, m1), (a, m1, m2)]
    if newP:
        P = np.concatenate([P, newP]); attrs = [np.concatenate([A, L]) for A, L in zip(attrs, newA)]
        keep.append(np.array(out))
    F = np.concatenate(keep)
    u, inv = np.unique(F, return_inverse=True)
    return P[u], inv.reshape(-1, 3), [A[u] for A in attrs]


def border(F):
    E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    _, inv, cnt = np.unique(np.sort(E, 1), axis=0, return_inverse=True, return_counts=True)
    return E[cnt[inv.ravel()] == 1]


def loops(F):
    """Ordered boundary loops of a mesh."""
    nxt = {}
    for a, b in border(F): nxt.setdefault(a, []).append(b)
    out = []
    while nxt:
        a = next(iter(nxt)); L = [a]
        while a in nxt:
            b = nxt[a].pop()
            if not nxt[a]: del nxt[a]
            if b == L[0]: break
            L.append(b); a = b
        if len(L) > 5: out.append(np.array(L))
    return out


def welded(P, *attrs):
    idx, inv = weld(P); F = inv.reshape(-1, 3)
    F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]
    return (P[idx].copy(), F, *[A[idx].copy() for A in attrs])


class Surf:
    """A cloud of surface points to lay things on."""
    def __init__(s, soup):
        s.p = dense(soup, 4) if len(soup) else np.zeros((1, 3)); s.t = cKDTree(s.p[:, :2]); s.t3 = cKDTree(s.p)

    def z(s, x, y, side=1, r=.012):
        q = np.stack(np.broadcast_arrays(x, y), -1).reshape(-1, 2); out = np.zeros(len(q))
        for i, (c, ids) in enumerate(zip(q, s.t.query_ball_point(q, r))):
            if not ids: ids = s.t.query(c, 6)[1]
            zz = s.p[ids, 2]; out[i] = zz.max() if side > 0 else zz.min()
        return out.reshape(np.shape(np.broadcast_arrays(x, y)[0]))

    def at(s, x, y, side=1, off=0.): return np.array([x, y, float(s.z(x, y, side)) + off * side])

    def frame(s, x, y, side=1, off=0., e=.02):
        """Point and rotation sitting on the surface, +z outward."""
        c = s.at(x, y, side, off)
        dx = (s.z(x + e, y, side) - s.z(x - e, y, side)) / (2 * e); dy = (s.z(x, y + e, side) - s.z(x, y - e, side)) / (2 * e)
        n = norm(np.array([-dx, -dy, 1.]) * side); n = norm(n + [0, 0, side * .6])
        X = norm(np.cross([0, 1, 0], n)); Y = np.cross(n, X)
        return c, np.stack([X, Y, n], 1)


def face_frame(n, up=(0, 1, 0)):
    """Rotation whose +z looks along n."""
    n = norm(np.asarray(n, float)); X = np.cross(up, n)
    if np.linalg.norm(X) < 1e-3: X = np.cross([0, 0, 1], n)
    X = norm(X); return np.stack([X, np.cross(n, X), n], 1)


def sheet(G, closed=False):
    """Grid mesh with outward-agnostic winding; caller orients."""
    return geo.grid(G)


class Tailor(Kit):
    """Garments and fittings for any figure that has a body cloud bP, bW and joints J."""

    # ---- surfaces to build on
    def soup(s, bones, thr=.5, parts=True):
        c = np.repeat(wsum(s.tW, bones) > thr, 3); L = [s.bP[c]]
        if parts: L += [p['P'] for p in s.parts if not p['alpha'] and not p.get('loose') and (wsum(p['W'], bones) > thr).mean() > .5]
        return np.concatenate(L)

    def trunk(s, parts=True): return Surf(s.soup(TORSO + ('neck',), .4, parts))

    def bw(s, bones=TORSO, k=10):
        """Weights borrowed from the nearest skin."""
        return lambda P: s.nearest_w(P, bones, k)

    def rigid(s, at, bones=TORSO): return s.nearest_w(np.asarray(at, float)[None], bones, 12)[0]

    def spine_w(s, P):
        ys = s.J[:4, 1] + [0, .03, .03, .02]; W = np.zeros((len(P), NB))
        for i in range(4): W[:, i] = np.interp(P[:, 1], ys, np.eye(4)[i])
        return W

    def baked(s, m, paint, kind='cloth', W=None, reg=None, res=None, kinds=None, N=None, two=False, inner=.7, sway=0., fur=0., ao=1., S=None, rough=None, big=True, **k):
        """A mesh with its own UVs, painted in body space by paint(p, n)."""
        P, F, UV = m
        reg = reg or s.region(big); size = REG[reg][2]
        if N is None: N = geo.smooth_normals(P, F)
        pad = .02; U = pad + np.clip(UV, 0, 1) * (1 - 2 * pad)
        dye = {}
        def pt(p, n):
            o = paint(p, n); o = o if isinstance(o, dict) else {'col': o}
            o = dict(o); o.setdefault('gloss', MAT[kind][2])
            if 'dye' in o: dye['v'] = o['dye']
            return o
        r = res or size
        col, nrm, gl = geo.bake(P, F, U, N, r, pt)
        d = 0
        if 'v' in dye and np.max(dye['v']) > 0:
            img, mk = geo.raster(U[F.ravel()], np.zeros(F.size), r); img[mk, 0] = dye['v']; d = geo.resize(fill(img[..., 0], mk), size)
        if r != size: col, nrm, gl = geo.resize(col, size), geo.resize(nrm, size), geo.resize(gl, size)
        s.put(reg, col, nrm, d, gl); s.kind[reg] = (kind, rough)
        Wt = s.weights(P, W if W is not None else s.bw())
        full = lambda v: np.broadcast_to(np.asarray(v(P) if callable(v) else v, float), (len(P),))
        sw, fu, a = full(sway), full(fur), full(ao)
        Sc = None if S is None else np.asarray(S(P) if callable(S) else S, np.float32)
        cls = np.array(kinds(P[F].mean(1)), object) if kinds else np.full(len(F), kind, object)
        A = remap(U, reg, 0)
        for c in sorted(set(cls)):
            T = F[cls == c].ravel()
            s.add(P[T], N[T], A[T], Wt[T], c, S=None if Sc is None else Sc[T], rough=rough, sway=sw[T], fur=fu[T], ao=a[T], **k)
            if two:
                T = F[cls == c][:, ::-1].ravel()
                s.add(P[T] - N[T] * .002, -N[T], A[T], Wt[T], c, S=None if Sc is None else Sc[T], rough=rough, sway=sw[T], ao=a[T] * inner, **k)
        return reg

    def unwrapped(s, P, F, paint, kind='cloth', W=None, **k):
        reg = k.pop('reg', None) or s.region(k.pop('big', True))
        vm, F2, uv = geo.unwrap(P, F, REG[reg][2]); N = geo.vnormals(P, F)
        Wt = W[vm] if isinstance(W, np.ndarray) and W.ndim == 2 else W
        for key in ('sway', 'fur', 'ao', 'S'):
            if isinstance(k.get(key), np.ndarray) and k[key].ndim and len(k[key]) == len(P): k[key] = k[key][vm]
        return s.baked((P[vm], F2, uv), paint, kind, Wt, reg=reg, N=N[vm], **k)

    # ---- garments grown from the skin
    def skinmesh(s, bones=None, thr=.5):
        c = np.ones(len(s.bP), bool) if bones is None else np.repeat(wsum(s.tW, bones) > thr, 3)
        return welded(s.bP[c], s.bW[c])

    def shell(s, d, paint, kind='cloth', pad=.012, smooth=10, bones=None, puff=None, hide=False, lip=True, sub=0, hem=None, hemr=.005, W=None, relax_w=4, **k):
        """A garment cut from the body's surface where d(P, W) >= 0, standing off by `pad`.
        paint: a painter, a swatch, or (colour, kind)."""
        c = np.ones(len(s.bP), bool) if bones is None else np.repeat(wsum(s.tW, bones) > .5, 3)
        P, F, Wt = welded(s.bP[c], s.bW[c])
        S0 = dense(s.bP[c], 3); tree = cKDTree(S0)
        A = adjacency(len(P), F); bnd = np.zeros(len(P), bool); bnd[border(F).ravel()] = True
        N0 = vnormals(P, F)
        def outside(Q, N, gap):
            _, i = tree.query(Q, 12); push = ((S0[i] - Q[:, None]) * N[:, None]).sum(2).max(1) + gap
            return Q + N * np.maximum(push, 0)[:, None]
        for _ in range(max(1, smooth // 4)):
            P = relax(P, A, 4, .5, bnd); P = outside(P, N0, 0)
        P = relax(P, A, 2, .4, bnd)
        if sub: P, F, (Wt,) = geo.subdivide(P, F, (Wt,)); P = geo.taubin(P, F, 2)
        dd = d(P, Wt) if callable(d) else d
        P, F, (Wt,) = clip(P, F, dd, (Wt,))
        if not len(F): return None
        A = adjacency(len(P), F); E = border(F); bnd = np.zeros(len(P), bool); bnd[E.ravel()] = True
        if len(E): P = relax(P, adjacency(len(P), E), 6, .5, ~bnd)
        N = norm(relax(vnormals(P, F), A, 3))
        off = np.full(len(P), pad) if puff is None else pad + puff(P)
        P = relax(P + N * off[:, None], A, 3, .4, bnd)
        P = outside(P, N, pad * .6); P = relax(P, A, 1, .3, bnd); N = vnormals(P, F)
        Wt = relax(Wt, A, relax_w, .5) if W is None else s.weights(P, W)
        s._emit(P, F, Wt, paint, kind, **k)
        if lip and len(E):
            a, b = E[:, 0], E[:, 1]; inn = P - N * (off[:, None] + .01)
            Q = np.concatenate([P, inn]); n = len(P)
            LF = np.concatenate([np.stack([b, a, a + n], 1), np.stack([b, a + n, b + n], 1)])
            u, inv = np.unique(LF, return_inverse=True)
            col = s._lipcol(paint, kind, P[E[:20, 0]], N[E[:20, 0]])
            s.mesh((Q[u], inv.reshape(-1, 3), np.full((len(u), 2), .5)), col, np.concatenate([Wt, Wt])[u], N=np.concatenate([N, N])[u], ao=.75, **{q: v for q, v in k.items() if q in ('ghost', 'loose')})
        if hem is not None:
            for L in loops(F):
                Q = P[L]; Q = (Q + np.roll(Q, 1, 0) + np.roll(Q, -1, 0)) / 3
                tree = cKDTree(Q); WL = Wt[L]
                s.mesh(geo.tube(Q, hemr, 6, closed=True), hem, lambda X, t=tree, w=WL: w[t.query(X)[1]])
        if hide and callable(d):
            inside = (d(s.bP, s.bW) > (hide if hide is not True else .02)).reshape(-1, 3).all(1)
            s.keep &= ~(inside & (c[::3]))
        return P, F, Wt

    def _lipcol(s, paint, kind, P, N):
        if isinstance(paint, (str, tuple)): return paint
        o = paint(P, N); c = o['col'] if isinstance(o, dict) else o
        return (np.median(np.asarray(c).reshape(-1, 3), 0), kind)

    def _emit(s, P, F, Wt, paint, kind, **k):
        if isinstance(paint, (str, tuple)):
            lo, hi = P.min(0), P.max(0)
            uv = np.stack([np.abs(np.arctan2(P[:, 0], P[:, 2] - s.cz)) / math.pi, (P[:, 1] - lo[1]) / (hi[1] - lo[1] + 1e-6)], 1)
            s.mesh((P, F, uv), paint, Wt, **k)
        else: s.unwrapped(P, F, paint, kind, Wt, **k)

    # ---- measured trunk
    def hull(s, y0, y1, rows=24, cols=48, parts=False, bones=TORSO + ('thL', 'thR'), cz=None, lim=.3):
        """Outer radius of the trunk over heights and angles."""
        pts = dense(s.soup(bones, .4, parts), 3); pts = pts[np.abs(pts[:, 0]) < lim]
        cz = s.J[0, 2] + .01 if cz is None else cz
        ys = np.linspace(y0, y1, rows); ang = np.linspace(-math.pi, math.pi, cols, endpoint=False)
        a = np.arctan2(pts[:, 0], pts[:, 2] - cz); r = np.hypot(pts[:, 0], pts[:, 2] - cz)
        i = np.round((pts[:, 1] - y0) / (y1 - y0) * (rows - 1)).astype(int); j = np.round((a + math.pi) / (2 * math.pi) * cols).astype(int) % cols
        ok = (i >= 0) & (i < rows); R = np.zeros((rows, cols)); np.maximum.at(R, (i[ok], j[ok]), r[ok])
        R = fill(R, R > 0)
        R = ndimage.gaussian_filter(ndimage.maximum_filter(R, (2, 3), mode=('nearest', 'wrap')), (1, 1.5), mode=('nearest', 'wrap'))
        R = (R + R[:, (-np.arange(cols)) % cols]) / 2
        def at(y, an):
            y, an = np.broadcast_arrays(y, an)
            return ndimage.map_coordinates(R, [(y - y0) / (y1 - y0) * (rows - 1), ((an + math.pi) / (2 * math.pi) * cols) % cols], order=1, mode='grid-wrap')
        at.cz = cz; return at

    def loft(s, y0, y1, paint, kind='cloth', pad=.012, rows=16, cols=48, a0=-math.pi, a1=math.pi, mod=None, hang=0., flare=0., hull=None, W=None, top=None, bot=None, two=False, follow=.5, **k):
        """A structured garment around the trunk. mod(y, ang, r, t) -> r. top/bot(ang) -> height."""
        H = hull or s.hull(min(y0, y1) - .05, max(y0, y1) + .05)
        closed = a1 - a0 > 6.28
        ang = np.linspace(a0, a1, cols + 1); t = np.linspace(0, 1, rows)[:, None]
        yt = top(ang) if top else np.full(cols + 1, y1); yb = bot(ang) if bot else np.full(cols + 1, y0)
        Y = yt + (yb - yt) * t; A = np.broadcast_to(ang, Y.shape)
        R = H(np.maximum(Y, s.hy - .12), A)
        if hang: R = R + (np.maximum.accumulate(R, 0) - R) * hang
        R = R + pad + flare * t ** 1.2
        if mod: R = mod(Y, A, R, t)
        G = np.stack([np.sin(A) * R, Y, H.cz + np.cos(A) * R], -1)
        m = geo.outward(geo.grid(G), (0, (y0 + y1) / 2, H.cz))
        if W is None: W = s.drape_w(follow)
        if isinstance(paint, (str, tuple)): s.mesh(m, paint, W, two=two, **k)
        else: s.baked(m, paint, kind, W, two=two, **k)
        return G

    def drape_w(s, follow=.5):
        def w(P):
            W = s.spine_w(P); leg = sstep(0, .5, (s.hy + .05 - P[:, 1]) / s.hy) * follow
            side = sstep(-.12, .12, P[:, 0]); shin = sstep(s.J[B['shL'], 1] + .1, s.J[B['shL'], 1] - .25, P[:, 1]) * .5
            # four influences at most: below the knee the hips hand over entirely in the share the shins take
            lowb = sstep(s.hy + .12, s.hy + .04, P[:, 1]); W = W * (1 - lowb)[:, None]; W[:, 0] += lowb
            W = W * (1 - leg)[:, None]
            k = sstep(0, .3, shin); W[:, 0] *= 1 - k; leg = 1 - W.sum(1)
            for sd, q in (('L', side), ('R', 1 - side)): W[:, B['th' + sd]] += leg * q * (1 - shin); W[:, B['sh' + sd]] += leg * q * shin
            return W
        return w

    def sleeve(s, a, b, t0, t1, paint, pad=.01, prof=None, rows=10, cols=20, sides='LR', cap=(True, True), mod=None, W=None, kind='cloth', **k):
        """A fitted tube along a limb from joint a to joint b (names without side). prof(t) scales the radius."""
        out = []
        for sd in sides:
            A, Bp = s.J[B[a + sd]], s.J[B[b + sd]]; d = Bp - A; L = np.linalg.norm(d); d = d / L
            pts = dense(s.soup((a + sd, b + sd), .5, False), 3)
            q = pts - A; al = q @ d / L
            u = norm(np.cross(d, [0, 0, 1.] if abs(d[2]) < .9 else [0, 1., 0])); v = np.cross(d, u)
            ts = np.linspace(t0, t1, rows); C, Rr = [], []
            for t in ts:
                sl = q[np.abs(al - np.clip(t, .1, .9)) < .08]
                if len(sl) < 8: sl = q[np.argsort(np.abs(al - t))[:40]]
                pu, pv = sl @ u, sl @ v; cu, cv = (pu.min() + pu.max()) / 2, (pv.min() + pv.max()) / 2
                C.append((cu, cv)); Rr.append(((pu.max() - pu.min()) / 2, (pv.max() - pv.min()) / 2))
            C = ndimage.uniform_filter1d(np.array(C), 3, axis=0, mode='nearest'); Rr = ndimage.uniform_filter1d(np.array(Rr), 3, axis=0, mode='nearest')
            Rr = np.minimum(Rr, .16) + pad
            an = np.linspace(0, 2 * math.pi, cols + 1); tt = np.linspace(0, 1, rows)
            G = np.zeros((rows, cols + 1, 3)); cen = A + d * (ts * L)[:, None] + C[:, :1] * u + C[:, 1:] * v
            for i in range(rows):
                sc = prof(tt[i]) if prof else 1.
                kk = mod(tt[i], an) if mod else 1.
                G[i] = cen[i] + (np.cos(an)[:, None] * u * Rr[i, 0] + np.sin(an)[:, None] * v * Rr[i, 1]) * np.reshape(sc * kk * np.ones(cols + 1), (-1, 1))
            if cap[0]: G = np.concatenate([(cen[0] + (G[0] - cen[0]) * .6)[None], G])
            if cap[1]: G = np.concatenate([G, (cen[-1] + (G[-1] - cen[-1]) * .6)[None]])
            m = geo.outward(geo.grid(G), cen.mean(0))
            fam = ('ua', 'fa') if a in ('ua', 'fa') else ('th', 'sh')
            w = W if W is not None else s.bw(tuple(q + sd for q in fam), 12)
            if isinstance(paint, (str, tuple)): s.mesh(m, paint, w, **k)
            elif sd == 'R' and out and 'reg' not in k: s.mesh(m, out[0][1], w, **{q: v for q, v in k.items() if q in ('two', 'sway', 'fur')})
            else: out.append((G, s.baked(m, paint, kind, w, **{'big': False, **k}))); continue
            out.append((G, None))
        return out

    def patch(s, cx, cy, w, h, paint, kind='cloth', off=.006, side=1, nx=8, ny=8, surf=None, shape=None, W=None, dome=0., rim=True, **k):
        """A panel lying on the trunk. shape(u, v) in -1..1 may remap the outline to (u, v)."""
        S = surf or s.trunk()
        v, u = np.mgrid[0:ny + 1, 0:nx + 1] / np.array([ny, nx])[:, None, None] * 2 - 1; v = -v
        if shape: u, v = shape(u, v)
        X, Y = cx + u * w / 2 * side, cy + v * h / 2
        Z = ndimage.gaussian_filter(S.z(X, Y, side, .015), .8, mode='nearest')
        Z = Z + side * (off + dome * np.clip(1 - u ** 2, 0, 1) * np.clip(1 - v ** 2, 0, 1))
        G = np.stack([X, Y, Z], -1)
        m = geo.outward(geo.grid(G), (cx, cy, s.cz))
        W = W if W is not None else s.bw()
        if isinstance(paint, (str, tuple)): s.mesh(m, paint, W, **k)
        else: s.baked(m, paint, kind, W, **{'big': False, **k})
        if rim:
            e = np.concatenate([G[0], G[1:, -1], G[-1, -2::-1], G[-2:0:-1, 0]])
            inn = e - [0, 0, side * (off + .012)]
            col = s._lipcol(paint, kind, e, np.tile([0, 0, side], (len(e), 1)).astype(float))
            s.mesh(geo.outward(geo.grid(np.stack([np.vstack([e, e[:1]]), np.vstack([inn, inn[:1]])])), G.reshape(-1, 3).mean(0)), col, W, ao=.8)
        return G

    def cord(s, pts, r, mat, W=None, seg=6, **k):
        s.mesh(geo.tube(pts, r, seg, **k), mat, W if W is not None else s.bw())

    def on_trunk(s, xy, off=.006, side=1, surf=None, n=None):
        S = surf or s.trunk(); xy = np.asarray(xy, float)
        if n: xy = spline(xy, n)
        z = ndimage.gaussian_filter1d(S.z(xy[:, 0], xy[:, 1], side, .015), 1, mode='nearest')
        return np.stack([xy[:, 0], xy[:, 1], z + off * side], 1)

    def stud(s, x, y, r, mat, side=1, surf=None, flat=.5, W=None, off=0.):
        S = surf or s.trunk(); c, R = S.frame(x, y, side, off)
        s.mesh(geo.ball(c, (r, r, r * flat), 10, 6, R), mat, W if W is not None else s.rigid(c))

    def block(s, x, y, size, mat, side=1, surf=None, off=0., bev=.25, W=None, rot=None):
        S = surf or s.trunk(); c, R = S.frame(x, y, side, off + size[2] / 2 - .004)
        if rot is not None: R = R @ rot
        s.mesh(geo.rbox(c, size, bev, 1 if max(size) < .08 else 2, R), mat, W if W is not None else s.rigid(c), sharp=50)
        return c, R

    def strap_over(s, x0, x1, y0, w, mat, off=.008, thick=.006, surf=None, n=24, y1=None):
        """A strap running over the shoulder from the chest at (x0, y0) to the back at (x1, y1)."""
        S = surf or s.trunk(); y1 = y0 if y1 is None else y1
        sh = s.J[B['uaL']]; c = np.array([0, sh[1] - .06, sh[2] + .01])
        pts = S.p; path = []
        for t in np.linspace(0, 1, n):
            x = x0 + (x1 - x0) * t; a = np.interp(t, [0, 1], [-.9, math.pi + .9])
            d = np.array([0, math.sin(a), math.cos(a)])
            q = pts[np.abs(pts[:, 0] - x) < .015] - c
            al = q @ d; perp = np.linalg.norm(q[:, 1:] - al[:, None] * d[1:], axis=1)
            sel = (perp < .02) & (al > 0)
            r = al[sel].max() if sel.any() else .12
            path.append([x, c[1] + d[1] * r, c[2] + d[2] * r])
        path = np.array(path); path = path[(path[:, 1] > np.where(path[:, 2] > c[2], y0, y1) - .01)]
        path = ndimage.gaussian_filter1d(path, 1.2, axis=0, mode='nearest')
        o = norm((path - [0, c[1], c[2]]) * [0, 1, 1]); path = path + o * off
        G = np.stack([path - [w / 2, 0, 0] - o * thick * 2, path - [w / 2, 0, 0], path + [w / 2, 0, 0], path + [w / 2, 0, 0] - o * thick * 2], 1)
        s.mesh(geo.outward(geo.grid(G), (x0, c[1], c[2])), mat, s.bw(), sharp=60)
        return path


# ------------------------------------------------------------------ people
class Wear: pass


class Person(Tailor, Wear, Fig):
    def __init__(s, body, head=None):
        Fig.__init__(s, CACHE, body, head)
        s.brough, s.hrough, s.hlayers = {}, {}, []
        s.e0 = s.eye * [0, 1, 1]
        s.later = []; s.tex = None; s.cards = []
        s.rng = np.random.default_rng(s.seed)

    def pre_save(s):
        if s.tex is not None: s.tex.done(); s.tex = None
        for f in s.later: f()

    def cloth(s, keep=.5):
        s.tex = Body(s, keep); return s.tex

    # ---- face
    def rel(s, k): return (s.lm[k] - s.e0)

    def fxyz(s):
        """Face texels in metres from between the eyes, scaled to a standard head."""
        k = s.fscale; return s.fx / k, s.fy / k, s.fz / k

    def fmask(s): return ((~s.inner) & (s.hisle_map() == 0)).astype(np.float32)

    def hisle_map(s):
        if not hasattr(s, '_him'):
            a, m = raster_smooth(s.hUV, np.repeat(s.hisle, 3)[:, None].astype(np.float32), 256); s._him = np.round(up(fill(a[..., 0], m), HS))
        return s._him

    def fpaint(s, m, col, k=1., keep=.6, hair=False, cls=None, h=0.):
        """Paint on the face, keeping some of the skin's own shading."""
        m = np.clip(m, 0, 1) * (~s.inner) * k
        if not hair: m = m * (1 - s.hairm * .8)
        L = lum(s.himg); ref = lum(s.skin) + 1e-3
        rel = 1 + (np.clip(L / ref, .4, 1.5) - 1) * keep
        c = (hexc(col) if isinstance(col, str) else np.asarray(col)) * rel[..., None]
        s.himg = (s.himg * (1 - m[..., None]) + c * m[..., None]).astype(np.float32)
        if cls: s.hlayers.append((m > .5, cls))
        if np.ndim(h) or h: s.fbump(h * m if not np.ndim(h) else h)

    def fbump(s, h):
        b = geo.bump(ndimage.gaussian_filter(h.astype(np.float32), .8), 1 / texel_size(s.hP, s.hUV, HS)) - .5
        s.hn[..., :2] = np.clip(s.hn[..., :2] + b, 0, 1)

    def makeup(s, lips=None, k=.6, blush=0., shadow=None, liner=0.):
        x, y, z = s.fxyz(); my = s.rel('mouth')[1] / s.fscale; fr = sstep(-.02, .01, z)
        if lips:
            im = s.himg; red = sstep(.02, .08, (im[..., 0] - im[..., 1]) - (s.skin[0] - s.skin[1]))
            s.fpaint(red * oval(x, y, 0, my, .03, .016, .3) * fr, lips, k, .8)
        if blush: s.fpaint(np.exp(-(((np.abs(x) - .045) / .018) ** 2 + ((y + .035) / .014) ** 2)) * fr, '#d8606a', blush * .4, 1)
        if shadow: s.fpaint(np.exp(-(((np.abs(x) - .034) / .016) ** 2 + ((y - .008) / .006) ** 2)) * fr, shadow, .45, 1)
        if liner: s.fpaint(np.exp(-(((np.abs(x) - .034) / .016) ** 4 + ((y - .004) / .0025) ** 2)) * fr, '#1a1210', liner, .3)

    def stubble(s, col='#2a201a', k=.5, tache=1., beard=1., chops=0.):
        x, y, z = s.fxyz(); ax = np.abs(x); my = s.rel('mouth')[1] / s.fscale
        n = noise(HS, 1., s.seed) * .25 + .75
        t = oval(ax, y, .014, my + .016, .02, .008, .4) * (z > 0) * tache
        jaw = sstep(my + .03, my + .005, y - ax * .9 + .01) * sstep(-.11, -.08, z) * sstep(my - .09, my - .06, y)
        jaw = jaw * (1 - oval(x, y, 0, my, .026, .011, .3)) * beard
        ch = sstep(.05, .06, ax) * span(z, -.085, -.05, .008) * span(y, -.07, .02, .01) * chops
        s.fpaint(np.clip(np.maximum.reduce([t, jaw, ch]) * n, 0, 1), col, k, .5)

    def morph(s, **k):
        """Reshape the face. Amounts near 1 are a clear caricature."""
        sc = s.fscale; L = {n: s.rel(n) / sc for n in s.lm}
        nose, mouth, chin = L['MNose'] + [0, -.005, 0], L['mouth'], L['mouth'] + [0, -.045, -.012]
        def g(Q, c, r): return np.exp(-(((Q - c) / np.asarray(r)) ** 2).sum(1))
        def f(Q):
            Q = Q / sc; D = np.zeros_like(Q); sg = np.sign(Q[:, 0]) + (Q[:, 0] == 0); A = Q * [0, 1, 1]; A[:, 0] = np.abs(Q[:, 0])
            def push(c, r, d, sym=True):
                w = g(A if sym else Q, np.asarray(c, float), r)[:, None]; dd = np.asarray(d, float) * np.ones((len(Q), 3))
                if sym: dd[:, 0] *= sg
                D[:] += w * dd
            def grow(c, r, k3, sym=False):
                c = np.asarray(c, float); P = A if sym else Q; w = g(P, c, r)[:, None]; dd = (P - c) * (np.asarray(k3) - 1) * w
                if sym: dd[:, 0] *= sg
                D[:] += dd
            for n, v in k.items():
                if n == 'nose': grow(nose - [0, 0, .02], (.022, .03, .03), 1 + .45 * v)
                elif n == 'long': push(nose, (.018, .025, .03), (0, -.008 * v, .012 * v), False)
                elif n == 'hook': push(nose + [0, .018, -.008], (.012, .014, .02), (0, .002 * v, .008 * v), False); push(nose - [0, .008, 0], (.014, .012, .02), (0, -.006 * v, 0), False)
                elif n == 'wide': grow(nose - [0, .01, .012], (.025, .015, .025), (1 + .6 * v, 1, 1))
                elif n == 'bulb': grow(nose - [0, .004, .008], (.016, .016, .018), 1 + .8 * v)
                elif n == 'chin': push(chin, (.035, .025, .04), (0, -.01 * v, .01 * v), False)
                elif n == 'jaw': push((.055, -.085, -.04), (.035, .035, .05), (.012 * v, -.004 * v, 0))
                elif n == 'jowl': push((.045, -.085, -.01), (.03, .03, .04), (.012 * v, -.008 * v, .006 * v))
                elif n == 'cheek': push((.045, -.035, .01), (.025, .022, .03), (.008 * v, 0, .008 * v))
                elif n == 'double': push((0, -.125, -.03), (.05, .03, .05), (0, -.012 * v, .016 * v), False); push((.04, -.115, -.04), (.04, .03, .05), (.012 * v, -.008 * v, .006 * v))
                elif n == 'brow': push((.03, .022, .02), (.03, .014, .03), (0, -.003 * v, .008 * v))
                elif n == 'ears': grow((.075, -.015, -.095), (.02, .04, .03), 1 + .6 * v, True); push((.085, -.01, -.1), (.015, .04, .03), (.01 * v, 0, 0))
                elif n == 'noears': grow((.072, -.015, -.095), (.02, .045, .035), (1 - .9 * v, 1 - .5 * v, 1 - .5 * v), True)
                elif n == 'lips': grow(mouth - [0, 0, .01], (.03, .016, .025), (1 + .15 * v, 1 + .5 * v, 1 + .5 * v))
                elif n == 'mouth': grow(mouth - [0, 0, .015], (.04, .02, .03), (1 + .35 * v, 1, 1))
                elif n == 'muzzle': push((0, -.065, .02), (.05, .04, .06), (0, -.004 * v, .03 * v), False)
                elif n == 'snout':  # the whole lower face thrust forward and squared off
                    push((0, -.075, .0), (.06, .045, .08), (0, -.006 * v, .04 * v), False); grow((0, -.08, .01), (.05, .04, .06), (1 + .3 * v, 1 + .1 * v, 1))
                elif n == 'skull': grow((0, .03, -.08), (.2, .2, .2), (1 + .12 * v, 1, 1 + .05 * v))
                elif n == 'tall': push((0, .11, -.07), (.1, .07, .12), (0, .03 * v, 0), False)
                elif n == 'eyes': grow((.032, 0, -.005), (.02, .016, .03), 1 + .3 * v, True)
                elif n == 'face':  # lengthen below the eyes
                    w = sstep(0, -.1, Q[:, 1]) * sstep(-.2, -.13, Q[:, 1]) * sstep(-.12, -.04, Q[:, 2]); D[:, 1] -= .015 * v * w
                elif n == 'fat': grow((0, -.06, -.05), (.12, .08, .12), (1 + .25 * v, 1 + .05 * v, 1 + .12 * v))
                elif n == 'gaunt': push((.05, -.055, 0), (.02, .025, .03), (-.008 * v, 0, -.004 * v))
                else: raise KeyError(n)
            return (Q + D) * sc
        s.head_warp(f)
        for n in s.lm: s.lm[n] = f((s.lm[n] - s.e0)[None])[0] + s.e0
        s.lip = s.lm['MUpperLip'].copy()

    def set_face(s, **mix):
        """Bake a resting expression into the face."""
        for n, v in mix.items():
            i = s.shapes.index(n); s.hP = s.hP + s.hS[:, i] * v
            if s.hair is not None: s.hair[0] = s.hair[0] + s.hairS[:, i] * v

    def raw_shape(s, keys):
        h = s.hraw; S = h.shapes('head'); return sum(S[:, h.keys.index(k)] * w for k, w in keys)

    def follow(s, P, k=6, gain=1., reach=.05):
        """Facial shapes for points near the skin, so that what is attached moves with it."""
        c = np.repeat(s.hisle == 0, 3); idx, _ = weld(s.hP[c]); Q, S = s.hP[c][idx], s.hS[c][idx]
        d, i = cKDTree(Q).query(P, k); w = 1 / (d + .004); w /= w.sum(1, keepdims=True)
        return (S[i] * w[..., None, None]).sum(1) * (gain * sstep(reach * 2, reach, d[:, 0]))[:, None, None]

    def hsurf(s):
        return Surf(s.hP[np.repeat((s.hisle == 0) & s.hkeep, 3)])

    def onface(s, x, y, off=0.):
        """A point on the face, x and y from between the eyes."""
        if not hasattr(s, '_hs') or s._hs[0] is not s.hP: s._hs = (s.hP, s.hsurf())
        return s._hs[1].at(x, s.e0[1] + y, 1, off)

    def headmesh(s):
        c = np.repeat(s.hisle == 0, 3); return welded(s.hP[c], s.hW[c])

    def cranium(s):
        """Centre and radii of the bare skull."""
        P = s.hP[np.repeat(s.hisle == 0, 3)]; e = s.e0
        q = P[(P[:, 1] > e[1] + .035) & (P[:, 1] < e[1] + .07)]
        lo, hi = np.percentile(q, 1, 0), np.percentile(q, 99, 0)
        top = np.percentile(P[:, 1], 99.7)
        c = np.array([0, e[1] + .02, (lo[2] + hi[2]) / 2])
        return c, np.array([max(-lo[0], hi[0]), top - c[1], (hi[2] - lo[2]) / 2])

    # ---- hair
    def strip(s, below=None):
        """Drop loose pieces of the head mesh, such as buns and jewellery."""
        s.hkeep &= s.hisle != 3

    def bald(s, col=None):
        s.strip(); s.hair = None
        m = np.clip(s.hairm * 1.5, 0, 1)
        c = hexc(col) if col else s.skin * .95
        n = 1 + noise(HS, 20, 3)[..., None] * .03
        s.himg = (s.himg * (1 - m[..., None]) + c * n * m[..., None]).astype(np.float32)
        s.hn[..., :2] = s.hn[..., :2] * (1 - m[..., None]) + .5 * m[..., None]; s.hairm = s.hairm * 0

    def scalp(s, col, k=1., low=0.):
        """Paint hair over the scalp, under a wig."""
        x, y, z = s.fxyz()
        ln = np.interp(z, [-.2, -.14, -.11, -.085, -.06, -.03, .0, .04], [-.12, -.11, -.04, -.03, .02, .04, .058, .065]) - low
        m = sstep(-.004, .012, y - ln + noise(HS, 6, 1) * .004)
        ear = sstep(.066, .074, np.abs(x)) * span(y, -.06, .02, .01) * span(z, -.13, -.07, .01)
        m = np.maximum(m * (1 - ear), s.hairm) * s.fmask()
        st = noise(HS, (8, 1), 5)
        c = hexc(col) * (1 + st[..., None] * .15)
        s.himg = (s.himg * (1 - (m * k)[..., None]) + c * (m * k)[..., None]).astype(np.float32)
        s.hairm = np.maximum(s.hairm, m * k).astype(np.float32)

    def _mhfit(s):
        v, g = mh_base(); v = v * .1; e = v[g['joint-l-eye']].mean(0) * [0, 1, 1]
        b = v[g['body']] - e; b = b[b[:, 1] > -.2]
        c, R = s.cranium(); c = c - s.e0
        q = b[(b[:, 1] > .035) & (b[:, 1] < .07)]; lo, hi = q.min(0), q.max(0)
        mc = np.array([0, .02, (lo[2] + hi[2]) / 2]); mR = np.array([hi[0], b[:, 1].max() - .02, (hi[2] - lo[2]) / 2])
        return e, b, mc, mR, c, R

    def wig(s, name, col, vol=1., length=1., off=(0, 0, 0), scale=(1, 1, 1), warp=None, scalp=True, contrast=.8, sway=.3, bone=None, cut=None, lift=.004, alpha=1., hang=True, keep=False, native=False):
        """Fit a MakeHuman wig to this head."""
        if not native: s.hair = None; s.strip()
        e, b, mc, mR, c, R = s._mhfit()
        P, vt, F, T, im = mh_proxy(name); Q = P - e
        k = R / mR; k[1] = (k[0] + k[2]) / 2 * .5 + k[1] * .5
        Q = (Q - mc) * k + c
        # swell the hair about the skull and keep it outside
        mine = dense(s.hP[np.repeat((s.hisle == 0) & s.hkeep, 3)] - s.e0, 2)
        D = Q - c; r = np.linalg.norm(D, axis=1) + 1e-9; u = D / r[:, None]
        ell = 1 / np.sqrt(((u / R) ** 2).sum(1))
        # body is added outward from the skull, and sideways below it
        extra = (vol - 1) * .03
        hz = norm(D * [1, 0, 1]); low = sstep(.0, -.1, D[:, 1])[:, None]
        dirn = norm(u * (1 - low) + hz * low)
        face = sstep(.02, .08, D[:, 2]) * sstep(.06, .0, D[:, 1])
        Q = Q + dirn * ((extra + lift) * (1 - .7 * face))[:, None]
        rb = radial(mine[mine[:, 1] > -.1], c, 16, 10)
        D = Q - c; r = np.linalg.norm(D, axis=1) + 1e-9
        need = rb(Q) + lift * .7
        Q = c + D / r[:, None] * np.where(D[:, 1] > -.08, np.maximum(r, need), r)[:, None]
        if length != 1: Q[:, 1] = np.where(Q[:, 1] < 0, Q[:, 1] * length, Q[:, 1])
        Q = c + (Q - c) * np.asarray(scale) + off
        if warp: Q = warp(Q)
        W3 = Q + s.e0
        if hang: W3 = s.clear_body(W3)
        low = sstep(s.nk + .06, s.nk - .12, W3[:, 1]) * .85 if hang else np.zeros(len(W3))
        Wt = np.zeros((len(W3), nbones())); Wt[:, bidx(bone or 'head')] = 1 - low; Wt[:, 3] += low
        s.card(W3, F, vt, T, im, col, contrast, Wt, sway * sstep(0, -.25, Q[:, 1]), cut, alpha, keep)
        if scalp: s.scalp(shade(col, .8))
        return W3

    def clear_body(s, P, gap=.012, parts=False):
        """Push hanging hair out of the shoulders and back."""
        low = P[:, 1] < s.nk + .05
        if not low.any(): return P
        H = s.hull(s.hy, s.nk + .06, 24, 32, parts, TORSO + ('uaL', 'uaR'), lim=.24)
        q = P[low]; a = np.arctan2(q[:, 0], q[:, 2] - H.cz); r = np.hypot(q[:, 0], q[:, 2] - H.cz)
        need = np.minimum(np.maximum(H(q[:, 1], a) + gap - r, 0), .08) * sstep(s.nk + .05, s.nk - .03, q[:, 1])
        P = P.copy(); P[low, 0] += np.sin(a) * need; P[low, 2] += np.cos(a) * need
        return P

    def beard(s, name, col, scale=(1, 1, 1), off=(0, 0, 0), warp=None, contrast=.8, gain=1., cut=None, alpha=1., out=.002):
        e, b, mc, mR, c, R = s._mhfit()
        P, vt, F, T, im = mh_proxy(name); Q = P - e
        my = s.rel('mouth')[1]; k = my / -.066
        kk = np.array([k * 1.05, k, k]); Q = Q * kk
        # carry each lock by the offset between the two faces beneath it
        v, g = mh_base(); bv, _, bf, _ = model._obj(f'{CACHE}/mh/base.obj'); bf = bf[np.isin(bf, g['body']).all(1)]
        bb = (v * .1 - e) * kk; bf = bf[(bb[bf][:, :, 1] > -.25).all(1) & (bb[bf][:, :, 2] > -.12).all(1)]
        src = dense(bb[bf.ravel()], 3); dst = dense(s.hP[np.repeat(s.hisle == 0, 3)] - s.e0, 3)
        _, i = cKDTree(src).query(Q, 6); root = src[i].mean(1)
        _, j = cKDTree(dst).query(root, 6); D = dst[j].mean(1) - root
        _, i = cKDTree(Q).query(Q, 24); D = D[i].mean(1)
        Q = Q + D + norm(Q - [0, my, -.06]) * out
        o = np.array([0, my, s.rel('mouth')[2]]); Q = o + (Q - o) * np.asarray(scale) + off
        if warp: Q = warp(Q)
        W3 = Q + s.e0
        s.card(W3, F, vt, T, im, col, contrast, np.broadcast_to(onehot('head'), (len(W3), NB)), 0, cut, alpha, False, S=s.follow(W3, gain=gain, reach=.08), flat=True)

    def card(s, P, F, vt, T, im, col, contrast, W, sway, cut, alpha, keep, S=None, flat=False):
        if cut is not None:
            ok = ~cut(P[F].mean(1) - s.e0); F, T = F[ok], T[ok]
        a = arr(im.resize((512, 512), Image.LANCZOS)).copy()
        if not keep:
            L = lum(a); m = a[..., 3] > .4; mean = np.median(L[m]) if m.any() else .3
            a[..., :3] = hexc(col) * np.clip((L / (mean + .01)) ** contrast, .4, 1.8)[..., None]
        a[..., 3] = np.clip(a[..., 3] * alpha, 0, 1)
        N = geo.vnormals(P, F); t = F.ravel()
        sw = np.broadcast_to(np.asarray(sway, float), (len(P),))
        s.cards.append(dict(P=P[t], N=N[t], UV=vt[T.ravel()], W=np.asarray(W)[t], img=a, sway=sw[t], S=None if S is None else S[t], flat=flat))
        s.keep_hair = True

    def post_save(s):
        if not s.cards: return
        # share the hair patch among the card sets
        x0, y0, w0, _ = REG['hair']; n = len(s.cards) + (1 if s.hair is not None else 0)
        if n == 1: cells_ = [(x0, y0, w0)]
        elif n == 2: cells_ = [(x0, y0, 512, 256), (x0, y0 + 256, 512, 256)]
        else: cells_ = [(x0 + i % 2 * 256, y0 + i // 2 * 256, 256) for i in range(4)]
        cells_ = [c if len(c) == 4 else (*c, c[2]) for c in cells_]
        def place(i, im):
            x, y, w, h = cells_[i]; m = im[..., 3] > .3
            if m.any(): im = im.copy(); im[..., :3] = fill(im[..., :3], m)
            REG[f'card{i}'] = (x, y, w, h); s.put(f'card{i}', geo.resize(im, w, h)); return f'card{i}'
        i0 = 0
        if s.hair is not None:
            p = next(p for p in s.parts if p['alpha'])
            u = (p['UV'][:, 0] * AW - x0) / w0; v = 1 - ((1 - p['UV'][:, 1]) * AH - y0) / w0
            p['UV'] = remap(np.stack([u, v], 1), place(0, s.hairimg), .005); i0 = 1
        c, R = s.skull()
        for i, cd in enumerate(s.cards):
            reg = place(i + i0, cd['img'])
            o = norm((cd['P'] - c) / R); N = cd['N'] * np.sign((cd['N'] * o).sum(1, keepdims=True) + 1e-6)
            N2 = norm(o * (.5 if cd['flat'] else .75) + N * (.5 if cd['flat'] else .25))
            s.add(cd['P'], N2, remap(cd['UV'], reg, .005), cd['W'], 'hair', True, S=cd['S'], sway=cd['sway'])

    # ---- hair made by hand
    def strands(s, n=6, curl=0., seed=1, wisp=.5, size=512):
        """A sheet of lock textures side by side; returns the image."""
        rng = np.random.default_rng(seed); from PIL import ImageDraw, ImageFilter
        S2 = size * 2; im = Image.new('LA', (S2, S2), (150, 0)); d = ImageDraw.Draw(im); cw = S2 / n
        for i in range(n):
            cx = (i + .5) * cw; ph = rng.uniform(0, 6); fr = 5 + curl * 16
            t = np.linspace(0, 1, 40)
            body = np.sin(t * fr + ph) * cw * (.03 + curl * .1) * t
            # a soft core, then loose strands over it
            half = cw * .3 * np.sin(np.clip(t * 1.15 + .08, 0, 1) * math.pi) ** .6
            d.polygon(list(zip(cx + body - half, t * S2)) + list(zip((cx + body + half)[::-1], (t * S2)[::-1])), fill=(140, 255))
            for k in range(110):
                o = rng.normal(0, .16) * cw; L = rng.uniform(.55, 1.) ; g = int(np.clip(rng.normal(165, 40), 80, 255)); w = int(rng.integers(2, 5))
                tt = t[t <= L]; taper = (1 - (tt / L) ** 2 * .8) * (.5 + .5 * np.sin(np.clip(tt * 4, 0, 1) * 1.57))
                x = cx + o * taper + body[:len(tt)] + np.sin(tt * 9 + k) * 2
                x = np.clip(x, i * cw + 3, (i + 1) * cw - 3)
                d.line(list(zip(x, tt * S2)), fill=(g, 255), width=w)
        im = im.resize((size, size), Image.LANCZOS); a = arr(im)
        return np.stack([a[..., 0]] * 3 + [np.clip(a[..., 1] * 1.3, 0, 1)], -1)

    def locks(s, paths, width, col, n=6, curl=0., W='head', sway=0., S=None, out=None, twist=0., seed=1, contrast=1., sheet_=None):
        """Cards along paths (each k x 3), facing away from `out`."""
        img = sheet_ if sheet_ is not None else s.strands(n, curl, seed)
        c = s.skull()[0] if out is None else np.asarray(out)
        P, N, UV, Wt, SW, SS = [], [], [], [], [], []
        rng = np.random.default_rng(seed)
        for i, p in enumerate(paths):
            p = np.asarray(p, float); k = len(p); T = norm(np.gradient(p, axis=0)); o = norm(p - c)
            side = norm(np.cross(T, o))
            if twist: side = norm(side + o * rng.normal(0, twist))
            w = (width[i] if np.ndim(width) else width) / 2
            G = np.stack([p - side * w, p + side * w], 1)
            j = rng.integers(n); v = np.linspace(.99, .01, k)
            uv = np.stack([np.stack([np.full(k, (j + .03) / n), v], 1), np.stack([np.full(k, (j + .97) / n), v], 1)], 1)
            Q, F, U = geo.grid(G, uv=uv); t = F.ravel()
            P.append(Q[t]); N.append(np.repeat(o, 2, 0)[t]); UV.append(U[t])
            SW.append(np.repeat(np.linspace(0, 1, k) * sway, 2)[t])
        P = np.concatenate(P)
        s.keep_hair = True
        s.cards.append(dict(P=P, N=np.concatenate(N), UV=np.concatenate(UV), W=s.weights(P, W), img=over_hair(img, col, contrast), sway=np.concatenate(SW),
                            S=None if S is None else (S(P) if callable(S) else S), flat=False))

    def mane(s, sc, col, cell=.006, tris=3000, W='head', curl=0., flow=(0, 1, 0), amp=.004, sway=0., S=None, kind='hair', reg=None, streak=1., **k):
        """A solid mass of hair sculpted from clay, with strands combed along `flow`."""
        fl = np.asarray(flow, float); st = 1 + (1 - np.abs(fl)) * 7
        def paint(p, n):
            q = p * st
            a = n3(q, 60, 3, 2); b = n3(q, 18, 4, 2)
            if curl:
                d, v = cells(p, 90 / max(curl, .3), 5); a = a * .5 + (v - .5) * 1.2 - (d - .5); b = b + (.6 - d)
            c = hexc(col) * np.clip(1 + (a * .22 + b * .18) * streak, .5, 1.6)[:, None]
            return {'col': c, 'h': (a * .0012 + b * .002) * streak, 'gloss': .3 + .2 * a}
        disp = (lambda p: n3(p * (1 if curl else st * .5 + .5), 45 if curl else 30, 8, 2) * amp) if amp else None
        return s.clay(sc, cell, tris, paint, kind, W, disp=disp, amp=amp * 1.5, sway=sway, S=S, reg=reg, **k)

    def fuzz(s, d, col, thick=.006, kind='hair', sub=1, gain=1., edge=.3, **k):
        """Hair grown on the face where d(Q) >= 0 (Q relative to the eyes): moustaches and beards."""
        P, F, Wt = s.headmesh()
        for _ in range(sub): P, F, (Wt,) = geo.subdivide(P, F, (Wt,))
        P, F, (Wt,) = clip(P, F, d(P - s.e0), (Wt,))
        if not len(F): return
        N = vnormals(P, F); E = border(F)
        dist = cKDTree(P[np.unique(E)]).query(P)[0] if len(E) else np.ones(len(P))
        th = thick(P - s.e0) if callable(thick) else thick
        off = th * (edge + (1 - edge) * sstep(0, .008, dist))
        Q = P + N * np.reshape(off, (-1, 1)) - N * .0005
        S = s.follow(P, 4, gain)
        st = n3(Q * [8, 1.5, 8], 60, 2, 2)
        C = hexc(col) * np.clip(1 + st * .25, .6, 1.5)[:, None]
        uv = np.stack([(Q[:, 0] * 12 + Q[:, 2] * 6) % 1, (Q[:, 1] * 12) % 1], 1)
        s.mesh((Q, F, uv), ('#ffffff', kind), Wt, col=C, S=S, **k)
        if len(E):
            a, b = E[:, 0], E[:, 1]; n = len(Q); A = np.concatenate([Q, P - N * .002])
            LF = np.concatenate([np.stack([b, a, a + n], 1), np.stack([b, a + n, b + n], 1)]); u, inv = np.unique(LF, return_inverse=True)
            s.mesh((A[u], inv.reshape(-1, 3), np.full((len(u), 2), .5)), ('#ffffff', kind), np.concatenate([Wt, Wt])[u], col=np.concatenate([C, C])[u] * .8,
                   S=np.concatenate([S, S])[u], N=np.concatenate([N, N])[u])
        return Q

    def tache(s, col, w=.032, h=.011, thick=.006, droop=0., curl=0., gap=.004, kind='hair'):
        """A moustache swept as one soft band above the lip. It rides on the upper lip as a whole, so it bends without tearing."""
        m, lip, cn = s.rel('mouth'), s.rel('MUpperLip'), s.rel('LMouthCorner'); top = s.rel('MNose')[1] - .016
        c = np.repeat((s.hisle == 0) & s.hkeep, 3); T = (s.hP[c] - s.e0).reshape(-1, 3, 3)
        near = (np.abs(T[:, :, 0]).min(1) < w + .02) & (np.abs(T[:, :, 1].mean(1) - lip[1]) < .05) & (T[:, :, 2].mean(1) > m[2] - .06)
        D = dense(T[near].reshape(-1, 3), 5); tree = cKDTree(D[:, :2])
        def z(x, y):
            out = np.zeros(len(x))
            for i, ids in enumerate(tree.query_ball_point(np.stack([x, y], 1), .0035)):
                out[i] = D[ids if ids else tree.query([x[i], y[i]], 8)[1], 2].max()
            return out
        N = 41; u = np.linspace(-1, 1, N); t = np.abs(u); x = u * w
        # the lower edge clears the lip in the middle and comes down toward the corners
        edge = lip[1] + .0015 + (cn[1] - lip[1]) * np.clip(np.abs(x) / cn[0], 0, 1) ** 1.6
        lo = np.maximum(m[1] + gap, edge) - droop * t ** 2 + curl * sstep(.6, 1.1, t)
        hi = np.maximum(np.minimum(lo + h * (1.15 - .6 * t ** 2), top + .004 - .004 * (1 - t)), lo + h * .6)
        mid, half = (lo + hi) / 2, (hi - lo) / 2 * np.sqrt(np.clip(1 - t ** 6, .02, 1))
        mid = ndimage.gaussian_filter1d(mid, 1.2, mode='nearest')
        zc = np.maximum(z(x, mid), np.maximum(z(x, mid - half * .6), z(x, mid + half * .6)) - .001)
        zc = ndimage.gaussian_filter1d(ndimage.maximum_filter1d(zc, 5, mode='nearest'), 2., mode='nearest')
        # motion of the skin beneath, one smooth value per slice
        idx, _ = weld(s.hP[c]); Q, S = s.hP[c][idx] - s.e0, s.hS[c][idx]
        drop = -S[:, s.shapes.index('jaw'), 1]; keep = (drop < drop.max() * .25) & (Q[:, 2] > m[2] - .035) & (np.abs(Q[:, 1] - lip[1]) < .04)
        Q, S = Q[keep], S[keep]
        probe = np.stack([x, np.maximum(mid, edge + .004), zc], 1)
        d, i = cKDTree(Q).query(probe, 8); wt = 1 / (d + .003) ** 2; wt /= wt.sum(1, keepdims=True)
        M = ndimage.gaussian_filter1d((S[i] * wt[..., None, None]).sum(1), 3., axis=0, mode='nearest')
        for n, k in (('oo', .6), ('pout', .6), ('ch', .7)):
            if n in s.shapes: M[:, s.shapes.index(n)] *= k
        for n in ('smile', 'grin', 'ee', 'smirk'):
            if n in s.shapes: M[:, s.shapes.index(n), 0] *= .6
        # cross-section: a rounded band whose edges tuck into the skin
        a = np.linspace(-1, 1, 9); th = thick * 1.15 * (.45 + .55 * np.sqrt(np.clip(1 - t ** 4, 0, 1)))
        prof = np.cos(a * math.pi / 2) ** .7; prof[0] = prof[-1] = -.6
        G3 = np.zeros((N, len(a), 3))
        G3[..., 0] = x[:, None] + (u * .002)[:, None] * prof[None]
        G3[..., 1] = mid[:, None] + half[:, None] * a[None] * 1.1
        G3[..., 2] = zc[:, None] + th[:, None] * prof[None] - .0008 * np.abs(a)[None]
        P, F, UV = geo.grid(G3 + s.e0)
        P, F, UV = geo.outward((P, F, UV), s.e0 + [0, lip[1], m[2] - .06])
        rng = np.random.default_rng(s.seed); st = rng.uniform(.9, 1.1, N)
        C = hexc(col) * (st[:, None, None] * (.85 + .25 * np.clip(prof, 0, 1))[None, :, None])
        s.mesh((P, F, UV), ('#ffffff', kind), 'head', col=np.clip(C.reshape(-1, 3), 0, 1), S=np.repeat(M * .9, len(a), 0))
        # a shadow of hair on the skin around it
        fx, fy, fz = s.fx, s.fy, s.fz
        lo2, hi2 = np.interp(fx, x, mid - half), np.interp(fx, x, mid + half)
        mk = span(fy, lo2, hi2, .0025) * sstep(w + .003, w - .002, np.abs(fx)) * sstep(m[2] - .04, m[2] - .03, fz) * s.fmask()
        s.fpaint(mk * (noise(HS, 1., s.seed) * .2 + .8), col, .6, .4)
        return P

    def goatee(s, col, w=.03, L=.05, thick=.01, full=False):
        m = s.rel('mouth')
        def d(Q):
            x, y, z = np.abs(Q[:, 0]), Q[:, 1], Q[:, 2]
            if full:
                top = m[1] - .012 + np.maximum(x - .022, 0) * 1.5
                top = np.minimum(top, -.01)
                return np.minimum.reduce([top - y, y - (m[1] - .075), z - (m[2] - .115)])
            return np.minimum.reduce([m[1] - .013 - y, w * (1 - .3 * sstep(m[1] - .02, m[1] - .06, y)) - x, y - (m[1] - L - .01), z - (m[2] - .06)])
        return s.fuzz(d, col, thick)


def over_hair(img, col, contrast=1.):
    a = img.copy(); L = a[..., 0]; m = a[..., 3] > .4; mean = np.median(L[m]) if m.any() else .5
    a[..., :3] = hexc(col) * np.clip((L / mean) ** (contrast * 1.2), .4, 1.8)[..., None]; return a


def ring_pts(c, a, b, n=48, y=0., a0=0., a1=2 * math.pi):
    t = np.linspace(a0, a1, n + 1); return np.stack([c[0] + np.sin(t) * a, c[1] + y + 0 * t, c[2] + np.cos(t) * b], 1)


def revolve(prof, c, sx=1., sz=1., n=40, mod=None, a0=0., a1=2 * math.pi, k=None):
    """prof [(r, y)] top to bottom or bottom to top, around c."""
    pr = np.asarray(prof, float)
    if k: pr = spline(pr, k); pr[:, 0] = np.maximum(pr[:, 0], 0)
    a = np.linspace(a0, a1, n + 1); A, R = np.meshgrid(a, pr[:, 0]); _, Y = np.meshgrid(a, pr[:, 1]); _, t = np.meshgrid(a, np.linspace(0, 1, len(pr)))
    if mod: R, Y = mod(A, R, Y, t)
    G = np.stack([np.sin(A) * R * sx, Y, np.cos(A) * R * sz], -1) + c
    return geo.outward(geo.grid(G), np.asarray(c) + [0, pr[:, 1].mean() - (0 if np.ptp(pr[:, 1]) > .02 else 1), 0])


def extend(cls):
    def put(c):
        for k, v in vars(c).items():
            if not k.startswith("__"): setattr(cls, k, v)
        return cls
    return put


@extend(Wear)
class _:
    """Hats, collars, boots and trimmings."""

    @contextlib.contextmanager
    def hat(s, tilt=0., roll=0., at=None, lift=(0, 0, 0), removable=True):
        """Whatever is added inside is headwear that `hatless` removes."""
        c, R = s.cranium(); c = c if at is None else np.asarray(at)
        b = s.bone('hat', 'head', c) if removable else 'head'
        n0 = len(s.parts)
        with s.on(b): yield c, R
        M = rx(tilt) @ rz(roll)
        for p in s.parts[n0:]: p['P'] = (p['P'] - c) @ M.T + c + lift; p['N'] = p['N'] @ M.T

    def brimline(s, dy=.045, pad=.008):
        c, R = s.cranium(); y = s.e0[1] + dy
        P = s.hP[np.repeat((s.hisle == 0) & s.hkeep, 3)]; q = P[np.abs(P[:, 1] - y) < .015]
        lo, hi = np.percentile(q, 1, 0), np.percentile(q, 99, 0)
        return np.array([0, y, (lo[2] + hi[2]) / 2]), max(-lo[0], hi[0]) + pad, (hi[2] - lo[2]) / 2 + pad

    def tuck(s, y):
        s.tuck_hair(y)
        for cd in s.cards:
            k = np.repeat(cd['P'].reshape(-1, 3, 3)[..., 1].max(1) < y + .015, 3)
            for key in ('P', 'N', 'UV', 'W', 'sway', 'S'):
                if cd[key] is not None: cd[key] = cd[key][k]
        s.cards = [cd for cd in s.cards if len(cd['P'])]

    # ---- hats
    def peaked_cap(s, col='#2a2a2e', band='#141416', peak='#0c0c0e', badge=SILVER, piping=None, tall=.06, wide=1.4, kind='cloth', tilt=-10, lift=0.):
        c, a, b = s.brimline(.035 + lift); s.tuck(c[1] + .01)
        H = max(tall, (s.cranium()[0][1] + s.cranium()[1][1] - c[1]) * .8)
        with s.hat(tilt, at=c):
            sz = b / a
            s.mesh(revolve([(a, -.004), (a * 1.01, .028)], c, 1, sz), (band, 'leather'))
            def mod(A, R, Y, t):
                fr = np.cos(A); return R * (1 + .05 * fr * t), Y + .028 * fr * sstep(.1, .7, t)
            prof = [(a * 1.01, .026), (a * 1.1, .026 + (H - .026) * .4), (a * wide, H * .9), (a * wide * .98, H), (a * .8, H * 1.08), (0, H * 1.12)]
            m = revolve(prof, c, 1, 1 + (sz - 1) * .8, 48, mod, k=14); s.mesh(m, (col, kind)); K = m[0].reshape(14, 49, 3)
            if piping: s.mesh(geo.tube(K[7], .0025, 5, closed=True), (piping, 'silk'))
            # the peak
            t, u = np.meshgrid(np.linspace(0, 1, 5), np.linspace(-1.25, 1.25, 21), indexing='ij')
            ext = .06 * np.cos(u / 1.25 * 1.5) ** .7
            G = np.stack([np.sin(u) * (a + ext * t * .5), -.002 - .028 * t * np.cos(u / 1.3) + .004 * np.sin(t * 3), np.cos(u) * (b + ext * t)], -1) + c
            s.mesh(geo.outward(geo.grid(G), c - [0, 1, 0]), (peak, 'lacquer'), two=True)
            s.mesh(geo.tube(G[-1], .003, 5), (peak, 'lacquer'))
            s.mesh(geo.tube(ring_pts(c, a * 1.03, b * 1.03, 24, .012, -1.3, 1.3), .004, 5), (badge, 'metal'))
            for sg in (1, -1): s.mesh(geo.ball(c + [sg * a * .99 * math.sin(1.3), .012, b * 1.03 * math.cos(1.3)], .007, 8, 6), (badge, 'metal'))
            if badge:
                o = K[3, 0]; n = norm(np.cross(K[3, 1] - K[3, 0], K[4, 0] - K[3, 0])); n = n if n[2] > 0 else -n
                s.mesh(geo.ball(o + n * .005, (.014, .014, .007), 12, 6, face_frame(n)), (badge, 'gold'))

    def crown(s, col=GOLD, jewel='#b01020', cap='#8a1020', h=.07, n=8, arches=True, fur=WHITE, pad=.012):
        c, a, b = s.brimline(.05, pad); sz = b / a
        with s.hat(-6, at=c):
            s.mesh(revolve([(a, 0), (a * 1.04, .035), (a * 1.06, .04)], c, 1, sz, 48), (col, 'gold'), two=True)
            s.mesh(geo.tube(ring_pts(c, a * 1.05, b * 1.05, 48, .038), .004, 6, closed=True), (col, 'gold'))
            if fur: s.mesh(geo.tube(ring_pts(c, a * 1.04, b * 1.04, 48, 0), .014, 8, closed=True), (fur, 'fur'))
            for i in range(n):
                t = i / n * 2 * math.pi; o = c + [math.sin(t) * a * 1.05, .04, math.cos(t) * b * 1.05]; R = ry(math.degrees(t))
                pts = [(-.018, 0), (.018, 0), (.012, .015), (.02, .028), (0, h * .6), (-.02, .028), (-.012, .015)]
                s.mesh(geo.slab(pts, .005, .001, o, R), (col, 'gold'), sharp=40)
                s.mesh(geo.ball(o + [0, h * .6, 0], .006, 6, 4), ('#f0ece0', 'lacquer'))
                s.mesh(geo.ball(c + [math.sin(t) * a * 1.04, .022, math.cos(t) * b * 1.04], (.009, .009, .006), 6, 4, R), (jewel if i % 2 == 0 else '#1040a0', 'glass'))
            if cap: s.mesh(revolve([(a * .98, .03), (a * 1.0, h * .9), (a * .6, h * 1.3), (0, h * 1.35)], c, 1, sz, 32, lambda A, R, Y, t: (R * (1 + .05 * np.cos(A * 4)), Y), k=8), (cap, 'velvet'))
            if arches:
                for i in range(4):
                    t = i * math.pi / 2 + math.pi / 4; d = np.array([math.sin(t) * a, 0, math.cos(t) * b])
                    s.mesh(geo.tube([c + d * 1.05 + [0, .04, 0], c + d * 1.12 + [0, h * 1.2, 0], c + d * .6 + [0, h * 1.6, 0], c + [0, h * 1.55, 0]], .006, 6, n=12), (col, 'gold'))
                s.mesh(geo.ball(c + [0, h * 1.7, 0], .016, 12, 8), (col, 'gold'))
                s.mesh(geo.rbox(c + [0, h * 1.7 + .03, 0], (.008, .035, .008), .3, 1), (col, 'gold')); s.mesh(geo.rbox(c + [0, h * 1.7 + .033, 0], (.026, .008, .008), .3, 1), (col, 'gold'))

    def tiara(s, col='#d8dce4', jewel='#e8f4ff', h=.04):
        c, a, b = s.brimline(.06, .012)
        with s.hat(-18, at=c):
            u = np.linspace(-1.3, 1.3, 41); top = h * (.25 + .75 * np.cos(u / 1.3 * 1.57) ** 2) * (.8 + .2 * np.cos(u * 14))
            base = np.stack([np.sin(u) * a, 0 * u, np.cos(u) * b], 1) + c
            s.mesh(geo.tube(base, .004, 6), (col, 'gold'))
            s.mesh(geo.tube(base + np.stack([0 * u, top, 0 * u], 1), .003, 6), (col, 'gold'))
            for i in range(0, 41, 4):
                s.mesh(geo.tube([base[i], base[i] + [0, top[i], 0]], .0025, 5), (col, 'gold'))
                s.mesh(geo.ball(base[i] + [0, top[i] + .004, 0], .006, 8, 6), (jewel, 'glass'))
            s.mesh(geo.ball(base[20] + [0, top[20] * .5, .003], (.009, .012, .006), 10, 6), (jewel, 'glass'))

    # ---- neckwear
    def neckring(s, dy=.02):
        c, a, b = s.neck_fit(s.nk + dy); return c, a, b

    def neck_w(s, y0=None, h=.08, k=.6):
        y0 = s.nk if y0 is None else y0
        return wfun(lambda P: {'neck': np.clip((P[:, 1] - y0) / h, 0, 1) * k, 'chest2': 1 - np.clip((P[:, 1] - y0) / h, 0, 1) * k})

    def turtle(s, col, h=.06, kind='cloth', pad=.008, ribs=True):
        c, a, b = s.neckring(.03); c = c - [0, .05, 0]
        prof = [(1.5, -.03), (1.12, .0), (1.0, .02), (1.0, h + .02), (.9, h + .025)]
        m = revolve([(r * (a + pad), y) for r, y in prof], c, 1, (b + pad) / (a + pad), 40, (lambda A, R, Y, t: (R * (1 + .015 * np.sin(A * 30)), Y - .012 * np.maximum(np.cos(A), 0))) if ribs else None)
        s.mesh(m, s.swatch(col, kind, pattern='knit') if isinstance(col, str) and col[0] == '#' else col, s.neck_w(), two=True)

    def shirt_collar(s, col, open_=.35, h=.035, spread=.03, kind='cloth', point=.03, pad=.008, W=None):
        """A turned-down collar."""
        c, a, b = s.neckring(.025); c = c - [0, .035, 0]; a += pad; b += pad
        u = np.linspace(open_, 2 * math.pi - open_, 33); e = np.minimum(u - open_, 2 * math.pi - open_ - u)
        tipk = np.exp(-(e / .45) ** 2); fr = np.maximum(np.cos(u), 0)
        def row(o, y, fw=0.): return np.stack([np.sin(u) * (a + o), y - .02 * fr ** 2, np.cos(u) * (b + o) + fw], 1) + c
        G = np.stack([row(.006, -.02 + 0 * u), row(.0, h * .6 + 0 * u), row(.004, h + 0 * u), row(.012, h - .004 + 0 * u),
                      row(.012 + spread * .5 + tipk * .012, h - .02 - spread * .6 - tipk * point, tipk * .02)])
        s.mesh(geo.outward(geo.grid(G), c - [0, .1, 0]), (col, kind) if not isinstance(col, str) or col[0] == '#' else col, W if W is not None else s.neck_w(k=.3), two=True)

    def ruff(s, col=WHITE, r=.07, h=.03, n=28, dy=0.):
        c, a, b = s.neckring(.01); c = c + [0, dy - .01, 0]
        u = np.linspace(0, 2 * math.pi, n * 6 + 1); w = np.sin(u * n)
        G = np.array([np.stack([np.sin(u) * (a + r * t), w * h * (.3 + .7 * t) - .01 * t, np.cos(u) * (b + r * t)], 1) + c for t in (0, .5, 1)])
        s.mesh(geo.outward(geo.grid(G), c - [0, 1, 0]), (col, 'cloth'), 'chest2', two=True, ao=np.tile(.75 + .25 * w, 3))

    def bowtie(s, col=BLACK, k=1., kind='silk'):
        c, a, b = s.neckring(.0); o = np.array([0, s.nk - .012, c[2] + b + .018])
        for sg in (1, -1):
            s.mesh(geo.tube([o, o + [sg * .025 * k, 0, -.004], o + [sg * .05 * k, 0, -.012], o + [sg * .052 * k, 0, -.012]], np.array([.008, .016, .022, .018]) * k, 10, .35, (0, 0, 1)), (col, kind), 'chest2')
        s.mesh(geo.ball(o + [0, 0, .003], np.array([.011, .012, .009]) * k, 10, 6), (col, kind), 'chest2')

    def necktie(s, col, L=.36, w=.04, kind='silk', stripe=None):
        y0 = s.nk - .03; S = s.trunk()
        ys = np.linspace(y0, y0 - L, 14); P = s.on_trunk(np.stack([0 * ys, ys], 1), .008, 1, S)
        P[:, 2] = np.maximum.accumulate(P[:, 2]) * .5 + P[:, 2] * .5
        t = np.linspace(0, 1, 14); ww = np.interp(t, [0, .1, .9, 1], [.014, .016, w, .002])
        G = np.stack([P - np.stack([ww, 0 * t, 0 * t + .004], 1), P + [0, 0, .004], P + np.stack([ww, 0 * t, 0 * t - .004], 1)], 1)
        m = geo.outward(geo.grid(G), (0, y0 - L / 2, -1))
        if stripe: s.baked(m, fabric(col, kind, fn=lambda q: q.put(((q.x + q.y) / .04) % 1 < .4, stripe)), kind, s.bw(), big=False, two=True)
        else: s.mesh(m, (col, kind), s.bw(), two=True)
        s.mesh(geo.ball(P[0] + [0, .005, .004], (.02, .02, .014), 10, 6), (col, kind), 'chest2')

    # ---- feet and hands
    def boot(s, col='#1c1a1a', h=.36, kind='leather', pad=.012, cuff=None, toe=1., heel=True, sole='#151515', top=1.):
        """Boots built over the feet, up to height h."""
        for sd, sg in (('L', 1), ('R', -1)):
            ft, kn, to = s.J[B['ft' + sd]], s.J[B['sh' + sd]], s.J[B['toe' + sd]]
            pts = s.bP[(wsum(s.bW, ('ft' + sd, 'toe' + sd)) > .5)]
            lo, hi = pts.min(0), pts.max(0); cx = (lo[0] + hi[0]) / 2; w = (hi[0] - lo[0]) / 2 + pad * .5
            z0, z1 = lo[2] - pad * .6, hi[2] + pad + (toe - 1) * .1
            sc = geo.Sculpt()
            sc.ball((cx, .04, z0 + .055), (w * .82, .05, .058), .02, 'ft' + sd)
            sc.ball((cx, .035, z1 - .075), (w * .95, .04, .078), .04, 'toe' + sd)
            sc.limb((cx, .06, z0 + .08), (cx, .04, z1 - .09), w * .8, w * .75, .03, 'ft' + sd)
            sc.limb((cx, .07, ft[2]), (cx, .14, ft[2]), w * .85, w * .82, .03, 'ft' + sd)
            sc.cut(lambda p: .012 - p[..., 1], .005)
            W = wfun(lambda P, sd=sd, to=to, ft=ft: (lambda t, u: {'toe' + sd: t, 'ft' + sd: (1 - t) * (1 - u), 'sh' + sd: (1 - t) * u})(sstep(to[2] - .05, to[2] + .02, P[:, 2]), sstep(.1, .17, P[:, 1])))
            s.blob(sc, .008, 500, col, kind, W)
            u = np.linspace(0, 2 * math.pi, 25); L2 = (z1 - z0) / 2; zc = (z0 + z1) / 2
            ox = np.sin(u) * w * (.92 + .1 * np.cos(u)); oz = np.cos(u) * L2 * 1.01
            ox = np.sign(ox) * np.abs(ox / w) ** .8 * w
            ring = lambda y, k=1.: np.stack([cx + ox * k, np.full(25, y), zc + oz * k], 1)
            s.mesh(geo.volume_out(geo.grid(np.stack([ring(.022, .0), ring(.022), ring(0.), ring(0., 0)]))), (sole, 'rubber'), W, sharp=50)
            if h > .15:
                t1 = (h - kn[1]) / (ft[1] - kn[1])
                s.sleeve('sh', 'ft', t1, .97, (col, kind), pad, lambda t: top + (1 - top) * t, 8, 18, sd, (True, False))
                if cuff: s.sleeve('sh', 'ft', t1 - .02, t1 + .16, (cuff, kind), pad + .012, lambda t: 1.08 - .08 * t, 4, 18, sd)
            s.keep &= ~((wsum(s.tW, ('ft' + sd, 'toe' + sd, 'sh' + sd)) > .5) & (s.tP[:, 1] < max(h - .04, .12)))

    def gloves(s, col, kind='leather', cuff=0., flare=1.25):
        t = s.tex or s.cloth()
        t.put(t.hands, col, kind, grain=.03); t.put(t.sleeve(.9), col, kind)
        if cuff: s.sleeve('fa', 'hand', 1 - cuff, 1.02, (col, kind), .008, lambda u: flare + (1 - flare) * u, 5, 16)

    def bare(s):
        """Treat the whole body of an unclothed avatar as skin."""
        s.skinm = np.ones_like(s.skinm); s.bmat = s.lmat = s.fmat = 'skin'

    def reskin(s, col=None):
        """Repaint bare skin evenly, wiping painted swimwear."""
        t = s.tex or s.cloth(.3); c = hexc(col) if col else s.skin * .97
        L = s.orig; bad = (np.linalg.norm(chroma(s.bimg) - chroma(np.median(s.bimg[s.hands > .8], 0)), axis=-1) > .05) | (L < .25)
        bad = ndimage.binary_dilation(bad, iterations=6)
        s.bimg = np.where(bad[..., None], c, s.bimg).astype(np.float32); t.col = s.bimg.copy(); t.fold = np.where(bad, 0, t.fold)
        s.bn[bad, :2] = .5; s.bare()

    # ---- trimmings
    def epaulet(s, col=GOLD, fringe=True, w=.07, kind='gold', studs=0):
        for sd, sg in (('L', 1), ('R', -1)):
            sh = s.J[B['ua' + sd]]; pts = s.outer_pts('clav' + sd, 'ua' + sd, 'chest2', thr=.3)
            q = pts[(np.abs(pts[:, 0] - sh[0] * .85) < .03) & (np.abs(pts[:, 2] - sh[2]) < .04)]
            y = q[:, 1].max() if len(q) else sh[1] + .07
            W = mixw(**{'clav' + sd: .6, 'ua' + sd: .4}); c = np.array([sh[0] * .82, y + .004, sh[2]])
            R = rz(-sg * 14)
            s.mesh(geo.rbox(c, (.13, .014, w), .5, 2, R), (col, kind), W)
            for i in range(studs): s.mesh(geo.ball(c + R @ V(sg * (-.035 + i * .035), .009, 0), .008, 8, 6), (SILVER, 'gold'), W)
            if fringe:
                e = c + R @ V(sg * .06, 0, 0)
                s.mesh(geo.ball(e, (.035, .014, w * .7), 14, 6, R), (col, kind), W)
                for a in np.linspace(-1.9, 1.9, 15):
                    o = e + R @ V(sg * math.cos(a) * .033, 0, math.sin(a) * w * .68)
                    s.mesh(geo.tube([o, o + [sg * .012, -.05, 0]], .0045, 4), (col, 'gold'), mixw(**{'ua' + sd: .7, 'clav' + sd: .3}))

    def sash(s, col, w=.09, sg=1, kind='silk', off=.01):
        sh = s.J[B['uaL']]; a = np.array([sg * sh[0] * .6, sh[1] + .06]); b = np.array([-sg * .2, s.hy + .08])
        d = norm(b - a); n = np.array([-d[1], d[0]])
        f = lambda P, W: np.minimum(w / 2 - np.abs((P[:, :2] - a) @ n), .5 - wsum(W, ARMS + HANDS))
        s.shell(f, (col, kind), kind, off, 14, TORSO, sub=1)

    def medal_row(s, x, y, n=3, rows=2, S=None):
        S = S or s.trunk(); cols = ['#b02020', '#e0c040', '#2050a0', '#f0f0f0', '#208040', '#101010']
        for r in range(rows):
            for i in range(n): s.block(x + (i - (n - 1) / 2) * .022, y - r * .014, (.021, .012, .008), (cols[(i * 2 + r * 3) % 6], 'silk'), surf=S, bev=.2)

    def chain_of_office(s, col=GOLD, n=11, drop=.2, r=.022, big=.045):
        S = s.trunk(); t = np.linspace(-1, 1, n); sh = s.J[B['uaL']]
        x = t * sh[0] * .6; y = sh[1] + .0 - drop * (1 - np.abs(t) ** 1.6)
        P = s.on_trunk(np.stack([x, y], 1), .01, 1, S)
        s.cord(spline(P, 30), .006, (col, 'gold'))
        for i, p in enumerate(P):
            c = p.copy(); R = face_frame(norm(V(p[0] * 2, .25, 1))); k = big if i == n // 2 else r
            if i == n // 2: c = S.at(0, p[1] - big * .8, 1, .012)
            s.mesh(geo.cyl(c, c + R[:, 2] * .01, k, k * .85, 12), (col, 'gold'), s.rigid(c), sharp=40)
            s.mesh(geo.ball(c + R[:, 2] * .011, (k * .45, k * .45, .006), 8, 4, R), ('#a01828' if i % 2 else '#e8e4d8', 'glass'), s.rigid(c))

    def girdle(s, col, y=None, h=.05, buckle=GOLD, kind='leather', pad=.012, bw=.07, round_=False):
        """A belt at height y (metres)."""
        y = s.hy + .13 if y is None else y
        G = s.belt(s.swatch(col, kind), y / (s.hy / .9), h, pad)
        if buckle:
            c = G[2, 0] + [0, 0, .006]; W = s.rigid(c)
            if round_: s.mesh(geo.cyl(c - [0, 0, .006], c + [0, 0, .008], bw / 2, bw / 2 * .9, 20, .003), (buckle, 'gold'), W, sharp=40)
            else: s.mesh(geo.rbox(c, (bw, h * 1.3, .014), .3, 2), (buckle, 'gold'), W)
        return G

    def mantle(s, paint, kind='cloth', drop=.2, width=1., pad=.02, open_=.25, rows=10, cols=48, trim=None, mod=None, back=0., **k):
        """A short cape over the shoulders."""
        c, a, b = s.neckring(.02); sh = s.J[B['uaL']]
        pts = np.concatenate([dense(s.soup(TORSO, .4), 2), s.hanging()])
        o = np.array([0, sh[1] - .1, c[2]])
        D = pts - o; dist = np.linalg.norm(D, axis=1); tree = cKDTree(D / dist[:, None])
        t = np.linspace(0, 1, rows)[:, None]; u = np.linspace(open_, 2 * math.pi - open_, cols)[None]
        A = np.broadcast_to(u, (rows, cols)); fr = np.abs(np.cos(A))
        el = 1.2 - t * (.75 + drop * 3.2 * (.6 + .6 * fr) + back * np.maximum(-np.cos(A), 0))
        d = np.stack([np.sin(A) * np.cos(el), np.sin(el), np.cos(A) * np.cos(el)], -1)
        _, i = tree.query(d.reshape(-1, 3), 16); r = dist[i].max(1).reshape(rows, cols)
        r = ndimage.gaussian_filter(np.maximum.accumulate(r, 0), (1, 1.5), mode='nearest') + pad
        r = r * (1 + (width - 1) * t)
        if mod: r = r + mod(t, A)
        G = o + d * r[..., None]
        neck = np.stack([np.sin(u[0]) * (a + .015), np.full(cols, s.nk + .01), c[2] + np.cos(u[0]) * (b + .015)], 1)
        G[0] = neck; G[1] = (G[1] + neck) / 2 + [0, .01, 0]
        W = lambda P: s.nearest_w(P, ('chest', 'chest2', 'clavL', 'clavR', 'spine'), 16)
        m = geo.outward(geo.grid(G), o)
        if isinstance(paint, (str, tuple)): s.mesh(m, paint, W, two=True, **k)
        else: s.baked(m, paint, kind, W, two=True, **k)
        if trim:
            e = np.concatenate([G[1:, 0], G[-1, 1:], G[-2:0:-1, -1]]) if open_ > 0 else G[-1]
            s.mesh(geo.tube(e, trim[1] if len(trim) > 1 else .006, 6, closed=open_ == 0), trim[0], W)
        return G

    def specs(s, col='#151515', r=.024, th=.0035, h=None, square=1., lens=None):
        """Spectacles."""
        e = s.eye; zf = max(s.onface(0, 0)[2] + .004, e[2] + .028); _, R = s.cranium(); h = h or r
        a = np.linspace(0, 2 * math.pi, 33)[:-1]; sq = lambda v: np.sign(v) * np.abs(v) ** square
        cx = max(e[0] + .002, r + .008)
        for sg in (1, -1):
            P = np.stack([sg * cx + sq(np.cos(a)) * r, e[1] + sq(np.sin(a)) * h, zf - .004 * (sg * np.cos(a) * .5 + .5)], 1)
            s.mesh(geo.tube(P, th, 6, closed=True, up=(0, 0, 1)), (col, 'lacquer'))
            if lens: s.mesh(geo.ball((sg * cx, e[1], zf - .002), (r, h, .003), 16, 6), (lens, 'glass'))
            o = V(sg * (cx + r), e[1] + .006, zf - .004)
            s.mesh(geo.tube([o, V(sg * (R[0] + .004), e[1] + .008, e[2] - .04), V(sg * (R[0] + .002), e[1] + .004, e[2] - .1), V(sg * (R[0] - .006), e[1] - .02, e[2] - .125)], th * .8, 5, n=10), (col, 'lacquer'))
        s.mesh(geo.tube([V(-(cx - r), e[1] + .004, zf), V(0, e[1] + .01, zf + .004), V(cx - r, e[1] + .004, zf)], th * .8, 5, n=6), (col, 'lacquer'))

    def tongue(s, L=.06, w=.02, col='#c85a64'):
        m = s.lm['mouth']; o = m + [0, -.004, -.035]
        b = s.bone('tongue', 'head', o); s.meta['tongue'] = L
        p = [o - [0, 0, .02], o + [0, 0, .01], o + [0, -.004, .03], o + [0, -.016, .042], o + [0, -.026, .045]]
        s.mesh(geo.tube(p, [w * .8, w, w, w * .85, w * .3], 10, .35, (0, 1, 0), n=10), (col, 'wet'), b, noocc=True, ghost=True)

    def earrings(s, col=GOLD, drop=.0, r=.006):
        P = s.hP[np.repeat(s.hisle == 0, 3)] - s.e0
        q = P[(P[:, 0] > 0) & (np.abs(P[:, 2] + .095 * s.fscale) < .03) & (np.abs(P[:, 1] + .03) < .03)]
        e = q[q[:, 0].argmax()] if len(q) else V(.08, -.03, -.09)
        for sg in (1, -1):
            o = s.e0 + [sg * (e[0] - .006), -.05 * s.fscale, e[2] + .005]
            if drop: s.mesh(geo.tube([o, o - [0, drop, 0]], .0015, 4), (col, 'gold'))
            s.mesh(geo.ball(o - [0, drop, 0], r, 8, 6), (col, 'gold'))



@extend(Wear)
class _:
    def tidy_hair(s, lo=.62, hi=.82):
        """Tighten the hair mask to texels that really are darker than skin."""
        L = ndimage.gaussian_filter(lum(s.himg), 1.5) / (lum(s.skin) + 1e-3)
        x, y, z = s.fxyz()
        core = sstep(.07, .1, y) + sstep(-.13, -.16, z) * sstep(-.08, -.04, y)
        m = np.maximum(sstep(hi, lo, L), np.clip(core, 0, 1) * sstep(hi + .15, lo + .1, L))
        m = np.where(s.hisle_map() == 3, 1, m * ndimage.maximum_filter(s.hairm, 15))
        s.hairm = (ndimage.gaussian_filter(m, 1.5) * ~s.inner).astype(np.float32)

    def clean_neck(s, below=-.14):
        x, y, z = s.fxyz(); low = (y < below) & ~s.inner
        med = up(np.stack([ndimage.median_filter(s.himg[::4, ::4, i], 21) for i in range(3)], -1), HS)
        m = low & (np.abs(s.himg - med).max(-1) > .05)
        m = (ndimage.gaussian_filter(ndimage.binary_dilation(m, iterations=6).astype(np.float32), 2) * low)[..., None]
        s.himg = (s.himg * (1 - m) + med * m).astype(np.float32); s.hairm = s.hairm * (1 - m[..., 0])
        s.hn[..., :2] = s.hn[..., :2] * (1 - m) + .5 * m

    def dye_hair(s, col, k=1., contrast=.7):
        """Recolour hair. Each texel moves in proportion to how much hair it holds, which keeps the hairline soft."""
        L = lum(s.himg); sel = s.hairm > .7
        if sel.any():
            ref = np.median(s.himg[sel], 0); mean = lum(ref); fl = lum(s.skin)
            c = hexc(col)
            if lum(c) > mean:   # lightening: unmix hair from skin
                a = np.clip((fl - L) / (fl - mean + 1e-3), 0, 1) * ndimage.maximum_filter(s.hairm, 9)
                core = sstep(.6, 1, ndimage.uniform_filter(s.hairm, 25))
                a = np.maximum(a, core) * ~s.inner
                tone = c * np.clip(((L + .05) / (mean + .05)) ** contrast, .6, 1.35)[..., None]
                tone = tone * core[..., None] + c * (1 - core[..., None])
                new = s.himg + (tone - ref) * a[..., None] * k
                new = new * (1 - core[..., None] * k) + tone * core[..., None] * k
                s.himg = np.clip(new, 0, 1).astype(np.float32)
            else:
                w = (s.hairm * k)[..., None]
                s.himg = (s.himg * (1 - w) + c * np.clip(((L + .04) / (mean + .04)) ** contrast, .55, 1.5)[..., None] * w).astype(np.float32)
        if s.hairimg is not None:
            h = s.hairimg; hl = lum(h); op = h[..., 3] > .3; hm = np.median(hl[op]) if op.any() else .2
            h[..., :3] = h[..., :3] * (1 - k) + hexc(col) * np.clip(((hl + .05) / (hm + .05)) ** contrast, .55, 1.4)[..., None] * k

    def fluff(s, k=.01, back=0., side=0.):
        """Give the avatar's own hair more body."""
        c = np.repeat(s.hisle == 0, 3)
        tx = (np.clip(((1 - s.hUV[:, 1]) * HS).astype(int), 0, HS - 1), np.clip((s.hUV[:, 0] * HS).astype(int), 0, HS - 1))
        m = s.hairm[tx] * c
        idx, inv = weld(s.hP); P, F = s.hP[idx], inv.reshape(-1, 3); A = adjacency(len(P), F)
        M = np.zeros(len(P)); np.maximum.at(M, inv, m); M = relax(M[:, None], A, 4)[:, 0]
        N = vnormals(P, F); Q = P - s.e0
        D = N * (k * M)[:, None]
        D[:, 2] -= back * M * sstep(-.08, -.16, Q[:, 2]); D[:, 0] += side * M * np.sign(Q[:, 0]) * sstep(.03, .08, np.abs(Q[:, 0]))
        D = relax(D, A, 3)
        if s.hair is not None:
            _, i = cKDTree(P).query(s.hair[0], 6); s.hair[0] = s.hair[0] + D[i].mean(1)
        s.hP = s.hP + D[inv]


@extend(Wear)
class _:
    def inflate(s, amt, bones=TORSO + ARMS + LEGS, where=None, smooth=6):
        """Thicken the body under clothes. amt: metres or f(P)."""
        P, F, W = welded(s.bP, s.bW); _, inv = weld(s.bP)
        A = adjacency(len(P), F); N = vnormals(P, F)
        w = np.clip(wsum(W, bones), 0, 1) * (where(P) if where else 1)
        a = (amt(P) if callable(amt) else amt) * w
        a = relax(np.asarray(a, float)[:, None] * np.ones((len(P), 1)), A, smooth)[:, 0]
        s.bP = s.bP + (N * a[:, None])[inv]; s.tP = s.bP.reshape(-1, 3, 3).mean(1)

    def soften(s, it=8, bones=TORSO + ARMS + LEGS, k=1.):
        """Smooth away the body's anatomy under loose cloth."""
        P, F, W = welded(s.bP, s.bW); _, inv = weld(s.bP); A = adjacency(len(P), F)
        w = np.clip(wsum(W, bones), 0, 1)[:, None] * k
        Q = P.copy()
        for _ in range(it): Q = relax(relax(Q, A, 1, .5), A, 1, -.52)
        N = vnormals(P, F); Q = Q + N * (np.maximum(((P - Q) * N).sum(1), 0) * .5)[:, None]
        s.bP = (P + (Q - P) * w)[inv]; s.tP = s.bP.reshape(-1, 3, 3).mean(1)
        s.bN = norm(s.bN * (1 - w[inv]) + vnormals(P + (Q - P) * w, F)[inv] * w[inv])

    def jacket(s, paint, kind='cloth', hem=None, gap=.03, vee=.25, pad=.014, sleeve=1., puff=.01, blouse=0., sub=1, hemtrim=None, cuff=None, collar=None, top=None, **k):
        """An outer layer over trunk and arms, open down the front by `gap`."""
        hem = s.hy + .02 if hem is None else hem; sh, wr = s.J[B['uaL'], 0], s.J[B['handL'], 0]
        end = sh + (wr - sh) * sleeve; cz = s.J[0, 2]
        def d(P, W):
            x, y, z = P[:, 0], P[:, 1], P[:, 2]
            o = gap + np.maximum(y - (s.nk - .3), 0) * vee if gap > 0 else -1 + 0 * y
            fr = np.where(z > cz + .02, np.abs(x) - o, 1.)
            r = np.minimum.reduce([y - hem, end - np.abs(x), fr, (.5 - wsum(W, HANDS)) if sleeve >= .97 else 1 + 0 * y])
            if top is not None: r = np.minimum(r, top - y)
            return r
        def pf(P):
            arm = sstep(sh - .05, sh + .05, np.abs(P[:, 0]))
            return puff * (1 - arm * .4) * sstep(hem, hem + .12, P[:, 1]) + blouse * np.exp(-((P[:, 1] - hem - .08) / .06) ** 2) + blouse * .5 * np.exp(-((np.abs(P[:, 0]) - end + .07) / .05) ** 2)
        out = s.shell(d, paint, kind, pad, 16, TORSO + ARMS + ('thL', 'thR', 'neck'), pf, sub=sub, hem=hemtrim, **{'hide': .03, **k})
        if cuff: s.sleeve('fa', 'hand', (sleeve - .5) * 2 - .14, (sleeve - .5) * 2 + .01, cuff, pad=.012, rows=4)
        return out


def hairline(Q, k=1.):
    """Height of the hairline at points relative to the eyes."""
    return np.interp(Q[..., 2] / k, [-.2, -.14, -.11, -.085, -.06, -.03, .0, .04], [-.12, -.11, -.04, -.03, .02, .04, .058, .065]) * k


@extend(Wear)
class _:
    def coif(s, col, L=.2, vol=.03, crown=.02, part=.0, fringe=0., wave=.012, waves=3., curl=0., n=70, width=.05, sides=1., back=1., seed=1, lift=0., tuck_ears=False,
             mass=True, flare=.03, front=.9, W=None, sway=.4, layers=2, tris=1800, bangs=0, sweep=0., end=None, hang=True, puff=0.):
        """Hair grown by hand: a soft mass under layered locks.
        L: length below the ears. vol: body at the sides. crown: height on top. part: x of the parting.
        front: how far round toward the face the side locks come (radians from the front)."""
        s.hair = None; s.strip(); s.scalp(shade(col, .75))
        rng = np.random.default_rng(seed); c, R = s.cranium(); e = s.e0
        c = c + [0, -.005, 0]
        Wf = W or wfun(lambda P: (lambda k: {'head': 1 - k, 'chest2': k})(sstep(s.nk + .08, s.nk - .1, P[:, 1]) * .8 if hang else 0 * P[:, 1]))
        def skull(an, el, o=0.):
            an, el = np.broadcast_arrays(an, el)
            d = np.stack([np.sin(an) * np.cos(el), np.sin(el) + 0 * an, np.cos(an) * np.cos(el)], -1)
            return c + d * (R + np.asarray(o)[..., None])
        ybot = e[1] - .06 - L
        def lock(an, o, ln, ph, jit=0.):
            """One lock from near the parting, over the skull and down."""
            a1 = (an + math.pi) % (2 * math.pi) - math.pi; sg = 1 if a1 >= 0 else -1
            side = abs(math.sin(an)); bk = max(-math.cos(an), 0); fr = max(math.cos(an), 0)
            v = vol * (sides * side + back * bk) / max(side + bk, 1e-3) + o
            root = c + V(part + sg * .005, R[1] * .92, np.interp(abs(a1), [0, 1.6, 3.14], [.55, .1, -.5]) * R[2])
            if bk > .6: root = c + V(math.sin(an) * .03, R[1] * .85, -R[2] * .45)
            a_mid = sg * (abs(a1) * .75)
            mid = skull(a_mid, .85, crown + o * .5)
            mid2 = skull(an, .4, v * .7 + crown * .5)
            eq = skull(an, 0., v + puff)
            out = norm(V(math.sin(an), 0, math.cos(an)))
            ln2 = ln * (1 - .35 * fr)
            fall = .05 + ln2
            p1 = eq + out * (puff * .6) + V(0, -fall * .4, 0)
            p2 = eq + out * (flare * .5 - .005) + V(0, -fall * .75, 0)
            p3 = eq + out * flare + V(0, -fall + lift, 0)
            if fr > 0: p2 = p2 + V(0, 0, -.02 * fr); p3 = p3 + V(0, 0, -.03 * fr)
            if end == 'under': p3 = p3 - out * .035 + V(0, .01, 0)
            if end == 'flip': p3 = p3 + out * .04 + V(0, .025, 0)
            P = spline([root, mid, mid2, eq, p1, p2, p3], 14)
            t = np.linspace(0, 1, 14); tang = norm(np.cross(out, [0, 1, 0]))
            g = sstep(.25, .6, t) * wave
            return P + tang * (np.sin(t * waves * 6.28 + ph) * g)[:, None] + out * (np.cos(t * waves * 6.28 + ph) * g * .7)[:, None]
        if mass:
            sc = geo.Sculpt()
            sc.ball(c + [0, .006 + crown * .4, -.006], R + [vol * .5 * sides + .004, crown * .8 + .006, vol * .45 * back + .006], .02)
            if L > .02:
                for an in np.linspace(front + .3, 2 * math.pi - front - .3, 13):
                    P = lock(an, -vol * .5 - .004, L * .8, an * 2)
                    r0 = .016 + vol * .45
                    sc.chain([P[4], P[6], P[8], P[10], P[12]], [r0, r0 * 1.1, r0, r0 * .8, r0 * .4], .025)
            sc.ball(e + [0, -.05, .07], (.07 * s.fscale, .115, .09), .02, sub=True)
            hl = lambda p: p[..., 1] - (e[1] + hairline(p - e, s.fscale) + .006)
            if L <= .02: sc.fn(hl, c - 1, c + 1, .01, sub=True)
            else: sc.fn(lambda p: np.maximum(hl(p), np.minimum(c[2] - p[..., 2], e[1] + .03 - p[..., 1])), c - 1, c + 1, .012, sub=True)
            s.mane(sc, shade(col, .85), .007, tris, Wf, curl, sway=lambda P: sway * sstep(e[1] - .05, ybot, P[:, 1]))
        paths, ws = [], []
        for l in range(layers):
            m = n // layers
            for i in range(m):
                an = front + (2 * math.pi - 2 * front) * (i + rng.uniform(0, 1)) / m
                o = (l - (layers - 1) / 2) * .014 + rng.uniform(-.006, .008)
                paths.append(lock(an, o, L * rng.uniform(.8, 1.1), an * 3 + rng.uniform(0, 1.5 + curl * 4)))
                ws.append(width * rng.uniform(.8, 1.2))
        for i in range(bangs):
            u = (i + .5) / bangs * 2 - 1
            root = c + V(part + u * .015, R[1] * .97, R[2] * .35)
            an = u * .9 + sweep * 12
            ln = fringe * rng.uniform(.8, 1.2) + abs(sweep) * max(u * np.sign(sweep), -.3)
            p1 = skull(an * .5 + part * 5, .8, crown + .012); p2 = skull(an * .85, .45, .018 + crown * .4)
            p3 = skull(an, .32 - ln * 9, .022)
            paths.append(spline([root, p1, p2, p3], 10)); ws.append(width * .75)
        allp = np.concatenate(paths)
        if hang: allp = s.clear_body(allp, .015)
        k = np.cumsum([0] + [len(p) for p in paths]); paths = [allp[a:b] for a, b in zip(k[:-1], k[1:])]
        s.locks(paths, ws, col, 6, curl, Wf, sway, out=c - [0, .03, 0], twist=.5, seed=seed, contrast=.8)


@extend(Wear)
class _:
    def gown(s, paint, kind='silk', top=None, bot=.03, flare=.3, bell=1., folds=14, amp=.02, rows=14, cols=64, follow=.45, sway=.5, train=0., tiers=0, gap=0., open_=0., pad=.012, shape=1.6, W=None, mod=None, **k):
        """A full skirt from the waist. Heights in metres."""
        top = s.hy + .16 if top is None else top
        H = s.hull(s.hy - .2, top + .05, 20, 48, True)
        closed = gap == 0 and open_ == 0
        t = np.linspace(0, 1, rows)[:, None] ** 1.15
        o = gap + open_ * t
        u = np.linspace(0, 1, cols + 1)[None]
        A = (o + (2 * math.pi - 2 * o) * u) if not closed else (-math.pi + 2 * math.pi * u) + 0 * t
        A = np.broadcast_to(A, (rows, cols + 1))
        Y = top + (bot - top) * t + 0 * A
        R = H(np.maximum(Y, s.hy - .1), A); R = np.maximum.accumulate(R, 0)
        ph = np.random.default_rng(s.seed + folds).uniform(0, 6, 3)
        f = amp * t ** .8 * (np.sin(A * folds + ph[0]) * .6 + np.sin(A * round(folds * 1.7) + ph[1] + t * 2) * .3 + np.sin(A * 3 + ph[2]) * .4)
        prof = (1 - (1 - t) ** shape) * bell + t * (1 - bell)
        R = R + pad * sstep(0, .15, t) + flare * prof + f + amp * t
        if tiers: R = R + ((t * tiers) % 1) * .025 * sstep(0, .1, t)
        if mod: R = mod(t, A, R)
        bk = np.maximum(-np.cos(A), 0) ** 2
        G = np.stack([np.sin(A) * R, Y + f * .3, H.cz + np.cos(A) * R - train * bk * t ** 2], -1)
        m = geo.outward(geo.grid(G), (0, (top + bot) / 2, H.cz))
        W = W or s.drape_w(follow); sw = (sway * t ** 1.5 + 0 * A).ravel()
        if isinstance(paint, (str, tuple)): s.mesh(m, paint, W, two=True, sway=sw, loose=True, **k)
        else: s.baked(m, paint, kind, W, two=True, sway=sw, loose=True, **k)
        return G

    def frill(s, path, out, width, mat, n=None, amp=.012, W='chest2', waves=None, sway=0., droop=(0, -1, 0), rows=4, closed=False):
        """A gathered ruffle along a path, spreading along `out`."""
        path = np.asarray(path, float); L = np.linalg.norm(np.diff(path, axis=0), axis=1).sum()
        waves = waves or max(4, int(L / .05)); N = n or waves * 4
        d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
        q = np.linspace(0, d[-1], N + 1); P = np.stack([np.interp(q, d, path[:, i]) for i in range(3)], 1)
        O = np.asarray(out, float)
        O = np.broadcast_to(O, P.shape) if O.ndim == 1 else np.stack([np.interp(q, d, O[:, i]) for i in range(3)], 1)
        T = norm(np.gradient(P, axis=0)); Nn = norm(np.cross(T, O))
        ph = q / d[-1] * waves * 2 * math.pi
        w = np.broadcast_to(width, (len(path),)); w = np.interp(q, d, w) if np.ndim(width) else np.full(len(q), width)
        G = np.array([P + O * (w * r)[:, None] + np.asarray(droop) * (w * r * r * .5)[:, None] + Nn * (np.sin(ph + r) * amp * r)[:, None] for r in np.linspace(0, 1, rows)])
        ao = np.concatenate([.7 + .3 * r * (.6 + .4 * np.sin(ph + r)) for r in np.linspace(0, 1, rows)])
        s.mesh(geo.grid(G), mat, W, two=True, ao=ao, sway=np.repeat(np.linspace(0, sway, rows), N + 1))
        return G


@extend(Wear)
class _:
    def match_skin(s, neck=True):
        """Bring a borrowed head and its body to one skin tone, and clear painted hair off the neck."""
        x, y, z = s.fxyz()
        cheek = (np.abs(np.abs(x) - .04) < .012) & (np.abs(y + .035) < .012) & (z > -.02) & ~s.inner
        tone = np.median(s.himg[cheek], 0) if cheek.any() else s.skin
        if neck:
            low = sstep(-.1, -.14, y) * (s.hisle_map() == 0)
            low = np.maximum(low, s.hairm * sstep(-.06, -.1, y) * (s.hisle_map() == 0))
            L = lum(s.himg); Lb = ndimage.gaussian_filter(L, 12)
            # keep soft shading only where the source was skin
            det = np.clip(L / (np.median(L[(low > .5) & (s.hairm < .3)]) + 1e-3 if ((low > .5) & (s.hairm < .3)).sum() > 100 else lum(tone)), .8, 1.1)
            det = 1 + (ndimage.gaussian_filter(det, 6) - 1) * (1 - s.hairm)
            under = 1 - .12 * np.exp(-((y + .13) / .03) ** 2) * sstep(-.1, 0, z)
            new = tone * .96 * (det * under)[..., None]
            s.himg = (s.himg * (1 - low[..., None]) + new * low[..., None]).astype(np.float32)
            s.hn[..., :2] = s.hn[..., :2] * (1 - low[..., None] * s.hairm[..., None]) + .5 * low[..., None] * s.hairm[..., None]
            s.hairm = (s.hairm * (1 - low)).astype(np.float32)
        ref = np.median(s.bimg[(s.skinm > .8) & (s.hands < .5)], 0) if ((s.skinm > .8) & (s.hands < .5)).sum() > 500 else np.median(s.bimg[s.hands > .8], 0)
        k = tone * .96 / (ref + 1e-3)
        s.bimg = np.clip(s.bimg * (1 + (k - 1) * s.skinm[..., None]), 0, 1).astype(np.float32)
        if s.tex is not None: s.tex.col = s.bimg.copy()
        s.skin = tone.astype(np.float32)


@extend(Wear)
class _:
    def tease(s, vol=.02, crown=.01, length=1., wave=0., back=0.):
        """Restyle the avatar's own long hair: more body, another length, some wave."""
        c, R = s.cranium(); piv = s.e0[1] - .03
        def f(P):
            D = P - c; r = np.linalg.norm(D, axis=1, keepdims=True) + 1e-6; u = D / r
            Q = P.copy()
            side = np.abs(u[:, 0]); fr = sstep(.3, .8, u[:, 2]) * sstep(.06, .0, D[:, 1])
            k = (1 - fr)
            Q[:, 0] += u[:, 0] * vol * k * 1.3
            Q[:, 2] += np.minimum(u[:, 2], .2) * (vol + back) * k
            Q[:, 1] += np.maximum(u[:, 1], 0) * crown
            low = Q[:, 1] < piv; Q[low, 1] = piv + (Q[low, 1] - piv) * length
            if wave:
                g = sstep(piv + .03, piv - .08, Q[:, 1]) * wave
                Q[:, 0] += np.sin(Q[:, 1] * 75 + Q[:, 2] * 20) * g; Q[:, 2] += np.cos(Q[:, 1] * 70 + Q[:, 0] * 20) * g
            return Q
        if s.hair is not None: s.hair[0] = f(s.hair[0])
        tx = (np.clip(((1 - s.hUV[:, 1]) * HS).astype(int), 0, HS - 1), np.clip((s.hUV[:, 0] * HS).astype(int), 0, HS - 1))
        idx, inv = weld(s.hP); P, F = s.hP[idx], inv.reshape(-1, 3); A = adjacency(len(P), F)
        loose = np.repeat(s.hisle == 3, 3)
        M = np.zeros(len(P)); np.maximum.at(M, inv, np.where(loose, 1., s.hairm[tx] * .6)); M = relax(M[:, None], A, 3)[:, 0]
        D = (f(P) - P) * M[:, None]
        s.hP = s.hP + D[inv]


@extend(Wear)
class _:
    def unjewel(s, *ids):
        """Remove jewellery modelled into the head."""
        known = {'Female_Party_01': (16, 22), 'Female_Adult_15': (1, 2), 'Female_Party_02': (11, 12, 13, 14)}
        ids = ids or known.get(s.hraw.name, ())
        if ids: s.hkeep &= ~np.isin(islands(s.hUV), ids)

    def fair_hair(s):
        """Find fair hair by its hue, which the automatic mask misses."""
        x, y, z = s.fxyz(); im = ndimage.uniform_filter(s.himg, (5, 5, 1))
        g = im[..., 1] / (im[..., 0] + 1e-3); ref = s.skin[1] / s.skin[0]
        top = (y > .09) & (s.hisle_map() == 0); hg = np.median(g[top]) if top.any() else ref + .1
        m = sstep(ref + (hg - ref) * .35, ref + (hg - ref) * .7, g)
        face = sstep(1.15, .95, np.hypot(x / .068, (y + .03) / .1)) * (z > -.07)
        m = m * (1 - face) * sstep(-.2, -.15, y)
        m = np.maximum(m, sstep(.085, .1, y))
        m = ndimage.gaussian_filter(ndimage.median_filter(m[::2, ::2], 5), 1.5); m = up(m, HS)
        s.hairm = np.where(s.hisle_map() == 3, 1, m * ~s.inner).astype(np.float32)


@extend(Wear)
class _:
    def graft(s, col=None, kind='skin'):
        """Close the gap between a borrowed head and the shoulders of its body."""
        if s.raw is s.hraw: return
        P, F, W = s.headmesh(); Q, G, QW = s.skinmesh()
        hl = [L for L in loops(F) if P[L][:, 1].mean() < s.nk + .05]
        bl = [L for L in loops(G) if Q[L][:, 1].mean() > s.nk - .15]
        if not hl or not bl: return
        col = s.skin * .95 if col is None else hexc(col)
        cz = s.J[4, 2] + .015
        A_ = np.concatenate(hl); B_ = np.concatenate(bl)
        # snap the head's edge onto the body's where they nearly meet, then bridge what is left
        n = 64; an = np.linspace(-math.pi, math.pi, n + 1)
        def ring(X, XW, idx, outer):
            a = np.arctan2(X[idx, 0], X[idx, 2] - cz); r = np.hypot(X[idx, 0], X[idx, 2] - cz)
            out, ow = [], []
            for t in an:
                d = np.abs(np.angle(np.exp(1j * (a - t)))); k = np.argsort(d)[:4]
                j = k[np.argmax(r[k])] if outer else k[np.argmin(r[k])]
                out.append(X[idx[j]]); ow.append(XW[idx[j]])
            out = np.array(out); out[:-1] = ndimage.uniform_filter1d(out[:-1], 3, axis=0, mode='wrap'); out[-1] = out[0]
            return out, np.array(ow)
        a, aw = ring(P, W, A_, False); b, bw = ring(Q, QW, B_, True)
        ca = np.array([0, 0, cz]); ia = norm((a - ca) * [1, 0, 1])
        a2 = a - ia * .012 + [0, .01, 0]; b2 = b + ia * .012 - [0, .012, 0]
        Gm = np.stack([a2, (a + b) / 2 + [0, -.002, 0], b2]); Wm = np.concatenate([aw, (aw + bw) / 2, bw])
        s.mesh(geo.outward(geo.grid(Gm), (0, s.nk - .3, cz)), (col, kind), Wm, two=True)


def furpaint(col, col2=None, f=50, flow=(6, 1, 6), fn=None, amt=1.):
    def p(q):
        st = n3(q.P * np.array(flow), f, 7, 2)
        q.col = q.col * (1 + st * .18 * amt)[:, None]; q.h = q.h + st * .0015 * amt
        if col2 is not None: q.tint(sstep(-.2, .8, q.n(8, 2, 5)) * .6, col2)
        if fn: fn(q)
    return fabric(col, 'fur', .08, p)


@extend(Wear)
class _:
    def pelt(s, m, length=1.):
        """Grow fur shells on the head where the texel mask m holds."""
        tx = (np.clip(((1 - s.hUV[:, 1]) * HS).astype(int), 0, HS - 1), np.clip((s.hUV[:, 0] * HS).astype(int), 0, HS - 1))
        v = (m * length)[tx] * np.repeat(s.hisle == 0, 3)
        idx, inv = weld(s.hP); A = adjacency(len(idx), inv.reshape(-1, 3))
        s.hfur = relax(v[idx][:, None], A, 2)[inv, 0]

    def coat_body(s, m, length=1.):
        tx = (np.clip(((1 - s.bUV[:, 1]) * BS).astype(int), 0, BS - 1), np.clip((s.bUV[:, 0] * BS).astype(int), 0, BS - 1))
        s.bfur = (np.broadcast_to(m, (BS, BS)) * length)[tx]

    def tail(s, pts, radii, paint, n=4, flat=1., fur=1., parent='hips', kind='fur', seg=12):
        pts = np.asarray(pts, float); P = spline(pts, n * 4 + 1)
        names, W = s.chain('tail', parent, P[::4])
        r = np.interp(np.linspace(0, 1, len(P)), np.linspace(0, 1, len(radii)), radii)
        m = geo.tube(P, r, seg, flat, (1, 0, 0))
        if isinstance(paint, (str, tuple)): s.mesh(m, paint, W, fur=fur, loose=True)
        else: s.baked(m, paint, kind, W, big=False, fur=fur, loose=True)
        s.sock['tail'] = [names[-1], *P[-1]]
        return names

    def ear(s, base, tip, w, paint, inner='#c89080', bend=(0, 0, 0), flat=.3, face=(0, 0, 1), n=2, fur=.6, kind='fur', prof=None, name='ear'):
        """A pair of ears on sprung bones. base and tip are for the left ear."""
        for sd, sg in (('L', 1), ('R', -1)):
            b, t, k = V(base) * [sg, 1, 1], V(tip) * [sg, 1, 1], V(bend) * [sg, 1, 1]
            fc = norm(V(face) * [sg, 1, 1])
            P = spline([b - (t - b) * .1, b + (t - b) * .35 + k * .3, b + (t - b) * .7 + k, t + k * 1.6], 10)
            names, W = s.chain(f'{name}{sd}', 'head', [P[1], P[5], P[9]] if n == 2 else [P[1], P[9]])
            u = np.linspace(0, 1, 10); r = w * (prof(u) if prof else np.interp(u, [0, .25, .6, .9, 1], [.7, 1, .8, .35, .05]))
            G = geo.sweep_grid(P, r, 12, flat, fc)
            # hollow the front
            T, N, Bn = geo.frames(P, fc); a = np.linspace(0, 2 * math.pi, 13)
            cup = np.maximum(np.sin(a), 0) ** 2
            G = G - N[:, None] * (cup[None] * r[:, None] * flat * 1.1)[..., None]
            m = geo.outward(geo.grid(G), P.mean(0) - fc * w)
            inside = np.tile(sstep(.3, .7, cup), 10) * np.repeat(sstep(.05, .25, u) * sstep(.95, .7, u), 13)
            if isinstance(paint, tuple):
                C = mixc(paint[0], inner, inside * .85); s.mesh(m, ('#ffffff', kind), W, col=C, fur=fur * (1 - inside))
            else:
                tree = cKDTree(m[0])
                def pt(p, nn, paint=paint, tree=tree, inside=inside):
                    o = dict(paint(p, nn)); q = inside[tree.query(p)[1]]; o['col'] = over(o['col'], inner, q * .85); return o
                if sd == 'L': reg = s.baked(m, pt, kind, W, big=False, fur=fur * (1 - inside))
                else: s.mesh(m, reg, W, fur=fur * (1 - inside))


def limbseg(a, b, prof, seg=16, flat=1., up=(0, 0, 1), n=None, **k):
    """A turned part between two joints. prof: [(t, r)]."""
    a, b = V(a), V(b); pr = np.asarray(prof, float)
    if n: pr = spline(pr, n)
    return geo.tube(a + (b - a) * pr[:, :1], np.maximum(pr[:, 1], 1e-4), seg, flat, up, **k)


@extend(Wear)
class _:
    def gild(s, col, kind='gold', keep=.5, smooth=3):
        """Turn the whole head to one material, keeping a little of its modelling."""
        s.hair = None; s.strip(); s.hairm = s.hairm * 0
        L = lum(s.himg); Lb = ndimage.gaussian_filter(L, 6)
        rel = 1 + (np.clip(Lb / (ndimage.gaussian_filter(L, 40) + .02), .7, 1.2) - 1) * keep
        m = (~s.inner)[..., None]
        s.himg = np.where(m, hexc(col) * rel[..., None], s.himg).astype(np.float32)
        s.hn[..., :2] = .5 + (s.hn[..., :2] - .5) * .15; s.hgloss = s.hgloss * 0 + .6; s.hskin = kind
        if smooth:
            c = np.repeat(s.hisle == 0, 3); idx, inv = weld(s.hP[c]); P = s.hP[c][idx]; F = inv.reshape(-1, 3)
            Q = geo.taubin(P, F, smooth); s.hP = s.hP.copy(); s.hP[c] = Q[inv]; s.hN = s.hN.copy(); s.hN[c] = vnormals(Q, F)[inv]
