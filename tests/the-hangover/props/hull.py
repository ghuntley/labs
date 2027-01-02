"""Car body shells. A shell is a rounded block whose surface is reshaped by curves along its length,
so that sides, deck, nose and tail form one continuous skin. Panels are cut out of that skin."""
import math
import numpy as np
from kit import *


def K(c):
    return c if callable(c) else curve(c) if isinstance(c, (list, tuple)) else (lambda q, c=c: np.zeros_like(np.asarray(q, float)) + c)


# ------------------------------------------------------------------ clipping triangle soups by a field
def clip(A, T, f):
    """Split triangles along f = 0. A: (n, k) vertex attributes. Returns (inside(f<0), outside(f>=0)) as (A, T)."""
    s = f[T] < 0; cnt = s.sum(1)
    ins, out = [T[cnt == 3]], [T[cnt == 0]]
    mix = T[(cnt == 1) | (cnt == 2)]
    if len(mix):
        sm = f[mix] < 0; one = sm.sum(1) == 1
        lone = np.where(one, sm.argmax(1), (~sm).argmax(1))
        r = np.arange(len(mix)); a, b, c = mix[r, lone], mix[r, (lone + 1) % 3], mix[r, (lone + 2) % 3]
        E = np.concatenate([np.stack([a, b], 1), np.stack([a, c], 1)]); E.sort(1)
        uE, inv = np.unique(E, axis=0, return_inverse=True); inv = inv.ravel()
        f0, f1 = f[uE[:, 0]], f[uE[:, 1]]; w = np.clip(f0 / (f0 - f1), 0, 1)
        N = A[uE[:, 0]] * (1 - w[:, None]) + A[uE[:, 1]] * w[:, None]
        base = len(A); ab, ac = inv[:len(mix)] + base, inv[len(mix):] + base
        A = np.vstack([A, N])
        t1 = np.stack([a, ab, ac], 1); t2 = np.stack([ab, b, c], 1); t3 = np.stack([ab, c, ac], 1)
        ins += [t1[one], t2[~one], t3[~one]]; out += [t1[~one], t2[one], t3[one]]
    return compact(A, np.vstack(ins)) if sum(map(len, ins)) else (A[:0], np.zeros((0, 3), int)), compact(A, np.vstack(out)) if sum(map(len, out)) else (A[:0], np.zeros((0, 3), int))


class Skin:
    """A piece of surface: positions, normals and any extra per-vertex channels."""
    def __init__(s, v, n, t, **ch):
        s.v, s.n, s.t, s.ch = np.asarray(v, float), np.asarray(n, float), np.asarray(t, int), ch

    @property
    def b(s): return s.ch['b']
    @property
    def x(s): return s.v[:, 0]
    @property
    def y(s): return s.v[:, 1]
    @property
    def z(s): return s.v[:, 2]

    def pack(s):
        ks = list(s.ch); cols = [s.v, s.n] + [s.ch[k].reshape(len(s.v), -1) for k in ks]
        return np.hstack(cols), ks, [c.shape[1] for c in cols]

    def unpack(s, A, T, ks, w):
        o = np.cumsum([0] + w); P = [A[:, o[i]:o[i + 1]] for i in range(len(w))]
        return Skin(P[0], nrm(P[1]), T, **{k: (P[i + 2][:, 0] if s.ch[k].ndim == 1 else P[i + 2]) for i, k in enumerate(ks)})

    def cut(s, fn):
        """fn(skin) -> field, negative inside. Returns (inside, outside)."""
        if not len(s.t): return s, s
        A, ks, w = s.pack(); (a, ta), (b, tb) = clip(A, s.t, np.asarray(fn(s), float) + 1e-9)
        return s.unpack(a, ta, ks, w), s.unpack(b, tb, ks, w)

    def keep(s, fn): return s.cut(fn)[0]
    def drop(s, fn): return s.cut(fn)[1]

    def moved(s, d):
        d = np.asarray(d, float); return Skin(s.v + (s.n * (d[:, None] if d.ndim == 1 else d) if d.ndim < 2 else d), s.n, s.t, **s.ch)

    def mirrored(s): return Skin(s.v * [-1, 1, 1], s.n * [-1, 1, 1], s.t[:, ::-1], **s.ch)
    def flipped(s): return Skin(s.v, -s.n, s.t[:, ::-1], **s.ch)

    def __add__(s, o):
        if not len(o.t): return s
        if not len(s.t): return o
        return Skin(np.vstack([s.v, o.v]), np.vstack([s.n, o.n]), np.vstack([s.t, o.t + len(s.v)]), **{k: np.concatenate([s.ch[k], o.ch[k]]) for k in s.ch})

    def both(s): return s + s.mirrored()

    def put(s, part, mat=None, c=None, uv=None):
        if len(s.t): return part.add(s.v, s.t, s.n, uv, c, mat)

    def edges(s):
        """Boundary edges as (i, j) pairs in winding order, on welded positions."""
        _, inv = np.unique(np.round(s.v * 2e4).astype(np.int64), axis=0, return_inverse=True); inv = inv.ravel()
        E = np.concatenate([s.t[:, [0, 1]], s.t[:, [1, 2]], s.t[:, [2, 0]]]); W = inv[E]
        key = W[:, 0] * (inv.max() + 1) + W[:, 1]; rkey = W[:, 1] * (inv.max() + 1) + W[:, 0]
        return E[~np.isin(key, rkey) & (W[:, 0] != W[:, 1])]

    def rim(s, part, depth=.02, mat=None, where=None, toward=None, hole=False):
        """Turn the open edges inward, giving the panel thickness. hole=True lines the opening this panel came out of."""
        if not len(s.t): return
        E = s.edges()
        if hole: E = E[:, ::-1]
        a, b = s.v[E[:, 0]], s.v[E[:, 1]]
        if where is not None:
            k = where((a + b) / 2); E, a, b = E[k], a[k], b[k]
        if not len(E): return
        na, nb = s.n[E[:, 0]], s.n[E[:, 1]]
        da = -na * depth if toward is None else toward(a, na); db = -nb * depth if toward is None else toward(b, nb)
        n = nrm(np.cross(b - a, (na + nb) / 2)); m = len(E)
        v = np.concatenate([a, b, b + db, a + da]); i = np.arange(m)
        t = np.concatenate([np.stack([i, i + 3 * m, i + 2 * m], 1), np.stack([i, i + 2 * m, i + m], 1)])
        part.add(v, t, np.tile(n, (4, 1)), mat=mat)


# fields (negative inside)
def box2(a, b, a0, a1, b0, b1, r=0.):
    ca, cb, ha, hb = (a0 + a1) / 2, (b0 + b1) / 2, (a1 - a0) / 2 - r, (b1 - b0) / 2 - r
    qa, qb = np.abs(a - ca) - ha, np.abs(b - cb) - hb
    return np.hypot(np.maximum(qa, 0), np.maximum(qb, 0)) + np.minimum(np.maximum(qa, qb), 0) - r


def polyf(P, x, y):
    """Signed distance to a 2D polygon."""
    P = np.asarray(P, float); q = np.stack([x, y], -1); d = np.full(x.shape, 1e9); inside = np.zeros(x.shape, bool)
    for i in range(len(P)):
        a, b = P[i], P[(i + 1) % len(P)]; e = b - a; w = q - a
        h = np.clip((w @ e) / (e @ e), 0, 1); d = np.minimum(d, np.linalg.norm(w - h[:, None] * e, axis=1))
        c = ((a[1] > y) != (b[1] > y)) & (x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1] + 1e-12) + a[0]); inside ^= c
    return np.where(inside, -d, d)


def U(*f): return np.minimum.reduce(f)
def I(*f): return np.maximum.reduce(f)


# ------------------------------------------------------------------ the shell
class Hull:
    """
    L, W      half length and half width of the ideal block
    top, bot  curves of deck and sill height along z
    wid       curve of half width along z (fraction of W or metres)
    prof      side profile: [(h 0..1, inset metres), ...] how far the side tucks in at each height
    crown     rise of the deck toward the centre
    rplan     plan corner radii (front, rear)
    rsh       shoulder radius; rnose, rtail: radius where deck meets the ends
    lean      [(h, dz)] shift of the end faces with height, for front and rear: (front, rear)
    """
    def __init__(s, L, W, top, bot, wid=1., prof=((0, .06), (.3, 0), (.8, .01), (1, .05)), crown=.04, rplan=(.3, .3), rsh=.08, rnose=.1, rtail=.1,
                 rlow=.05, lean=(0, 0), bow=(.05, .05), shape=None, H=.7):
        s.L, s.W, s.H = L, W, H
        s.top, s.bot, s.wid = K(top), K(bot), K(wid); s.prof = K(list(prof)); s.crown = K(crown)
        s.rplan, s.rsh, s.rnose, s.rtail, s.rlow = rplan, K(rsh), rnose, rtail, rlow
        s.lean = (K(lean[0]), K(lean[1])); s.bow = bow; s.shape = shape

    def map(s, P):
        """Block coordinates (x 0..W, y 0..H, z -L..L) to car space."""
        P = np.asarray(P, float); x, y, z = P[..., 0], P[..., 1], P[..., 2]
        front = z > 0; az = np.abs(z); upper = y > s.H / 2
        rs = s.rsh(z) * np.ones_like(x); re = np.where(front, s.rnose, s.rtail)
        # one radius triple per octant keeps the rounding continuous
        rx = rs; rz = re; ry = np.where(upper, np.minimum(rs, re) * .5 + np.maximum(rs, re) * .5, s.rlow)
        cx, cz = s.W - rx, s.L - rz; cy = np.where(upper, s.H - ry, ry)
        qx = np.maximum(x - cx, 0) / rx; qz = np.maximum(az - cz, 0) / rz
        qy = np.where(upper, np.maximum(y - cy, 0), np.maximum(cy - y, 0)) / ry
        ln = np.sqrt(qx * qx + qy * qy + qz * qz); k = 1 / np.maximum(ln, 1e-9)
        X = np.where(qx > 0, cx + qx * k * rx, x); A = np.where(qz > 0, cz + qz * k * rz, az)
        Y = np.where(qy > 0, cy + np.where(upper, 1, -1) * qy * k * ry, y)
        # plan corners: pull the corner region of the block onto a quarter ellipse
        rp = np.where(front, s.rplan[0], s.rplan[1]); rpx = np.minimum(rp, s.W * .9)
        u = np.clip((X - (s.W - rpx)) / rpx, 0, 1); w = np.clip((A - (s.L - rp)) / rp, 0, 1)
        # square to disc
        u2 = u * np.sqrt(1 - w * w / 2); w2 = w * np.sqrt(1 - u * u / 2)
        X = np.where(u > 0, s.W - rpx + u2 * rpx, X); A = np.where(w > 0, s.L - rp + w2 * rp, A)
        return s.form(X, Y / s.H, A * np.where(front, 1, -1))

    def form(s, X, h, Z):
        w = s.wid(Z) * s.W; fx = X / s.W
        top, bot = s.top(Z), s.bot(Z)
        x = fx * w - s.prof(h) * fx ** 3
        y = bot + (top - bot) * h
        y = y + s.crown(Z) * (1 - fx ** 2) * ss(.5, 1, h)
        front = Z > 0; e = ss(s.L - .6, s.L, np.abs(Z))
        sg = np.where(front, 1, -1)
        dz = np.where(front, s.lean[0](h), s.lean[1](h)) - np.where(front, s.bow[0], s.bow[1]) * fx ** 2
        z = Z + sg * dz * e
        P = np.stack([x, y, z], -1)
        return s.shape(P, fx, h) if s.shape else P

    def skin(s, step=.06, fine=.02, zs=(), xs=(), ys=(), z0=None, z1=None):
        """Half shell (+X) without a floor. Extra stations in zs/xs/ys put edges exactly on panel lines."""
        def stations(a, b, bands, extra):
            pts = list(np.linspace(a, b, max(2, int(round((b - a) / step)) + 1)))
            for lo, hi in bands: pts += list(np.linspace(max(a, lo), min(b, hi), max(2, int((min(b, hi) - max(a, lo)) / fine) + 1)))
            ex = [e for e in extra if a < e < b]
            pts = [p for p in pts if all(abs(p - e) > fine * .6 for e in ex)] + ex
            pts = np.unique(np.round(pts, 5)); keep = np.r_[True, np.diff(pts) > fine * .3]; pts = pts[keep]; pts[-1] = b; return pts
        rmax = max(*s.rplan, s.rnose, s.rtail); rs = float(np.max(s.rsh(np.linspace(-s.L, s.L, 9))))
        Z = stations(-s.L, s.L, [(-s.L, -s.L + max(s.rplan[1], s.rtail)), (s.L - max(s.rplan[0], s.rnose), s.L)], zs)
        X = stations(0, s.W, [(s.W - max(rmax, rs), s.W)], xs)
        Y = stations(0, s.H, [(s.H - max(rs, s.rnose, s.rtail), s.H), (0, s.rlow)], ys)
        out = []
        def face(A, B, f, fid):
            a, b = np.meshgrid(A, B, indexing='ij'); P = f(a, b); G = s.map(P)
            # analytic-ish normals from the mapping
            e = 1e-3
            out.append((G, P, fid))
        one = np.ones_like
        face(Z, Y, lambda a, b: np.stack([one(a) * s.W, b, a], -1), 0)
        face(Z, X, lambda a, b: np.stack([b, one(a) * s.H, a], -1), 1)
        face(X, Y, lambda a, b: np.stack([a, b, one(a) * s.L], -1), 2)
        face(X, Y, lambda a, b: np.stack([a, b, -one(a) * s.L], -1), 3)
        vs, ts, ps, fs, off = [], [], [], [], 0
        for G, P, fid in out:
            v = G.reshape(-1, 3); t = gridtri(*G.shape[:2])
            fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
            d = [V(1, 0, 0), V(0, 1, 0), V(0, 0, 1), V(0, 0, -1)][fid]
            if (fn @ d).sum() < 0: t = t[:, ::-1]
            vs.append(v); ts.append(t + off); ps.append(P.reshape(-1, 3)); fs.append(np.full(len(v), fid, float)); off += len(v)
        v, t, p, f = np.vstack(vs), np.vstack(ts), np.vstack(ps), np.concatenate(fs)
        # weld across faces; mirror for normals on the centreline
        _, first, inv = np.unique(np.round(p * 1e5).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
        t = inv[t]; v, p = v[first], p[first]
        t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
        n = vnormals(v, t); mid = p[:, 0] < 1e-6; n[mid, 0] = 0; n = nrm(n)
        # smooth normals straight from the mapping, measured across the block surface
        e = 2e-3; on = np.stack([np.abs(p[:, 0] - s.W) < 1e-6, (np.abs(p[:, 1] - s.H) < 1e-6), np.abs(np.abs(p[:, 2]) - s.L) < 1e-6], 1)
        one = on.sum(1) == 1
        ax = on.argmax(1); N2 = n.copy()
        for a in range(3):
            k = one & (ax == a)
            if not k.any(): continue
            i, j = (a + 1) % 3, (a + 2) % 3; q = p[k]
            def d(c):
                o = np.zeros(3); o[c] = e; lo_, hi_ = q - o, q + o
                lim = [(0, s.W), (0, s.H), (-s.L, s.L)][c]; lo_[:, c] = np.maximum(lo_[:, c], lim[0]); hi_[:, c] = np.minimum(hi_[:, c], lim[1])
                return s.map(hi_) - s.map(lo_)
            m_ = nrm(np.cross(d(i), d(j))); m_ *= np.sign((m_ * n[k]).sum(1, keepdims=True) + 1e-12); N2[k] = m_
        N2[mid, 0] = 0
        return Skin(v, nrm(N2), t, b=p)


class Probe:
    """Finds points on a skin by casting rays."""
    def __init__(s, skin): s.tree = bvh(skin.v, skin.t); s.skin = skin

    def hit(s, o, d, far=20.):
        h = s.tree.ray_cast(tuple(map(float, o)), tuple(map(float, d)), far)
        if h[0] is None: return None, None
        n = np.array(h[1]); d = np.asarray(d, float)
        return np.array(h[0]), (n if n @ d < 0 else -n)

    def side(s, z, y, off=0.):
        p, n = s.hit((5, y, z), (-1, 0, 0))
        return None if p is None else p + n * off

    def top(s, x, z, off=0.):
        p, n = s.hit((x, 8, z), (0, -1, 0))
        return None if p is None else p + n * off

    def front(s, x, y, off=0., sg=1):
        p, n = s.hit((x, y, sg * 12), (0, 0, -sg))
        return None if p is None else p + n * off

    def x(s, z, y): p = s.side(z, y); return p[0] if p is not None else 0
    def y(s, x, z): p = s.top(x, z); return p[1] if p is not None else 0
    def z(s, x, y, sg=1): p = s.front(x, y, 0, sg); return p[2] if p is not None else 0

    def patch(s, P2, view, off=.004, n=6, sg=1):
        """A grid draped on the skin. P2: 4 corners (a, b) in the view plane; view 'side' (z,y), 'top' (x,z), 'front'/'back' (x,y)."""
        P2 = np.asarray(P2, float); G = np.zeros((n + 1, n + 1, 3))
        for i in range(n + 1):
            for j in range(n + 1):
                u, v = j / n, i / n; q = lerp(lerp(P2[0], P2[1], u), lerp(P2[3], P2[2], u), v)
                G[i, j] = s.on(view, q, off)
        return G

    def on(s, view, q, off=0.):
        a, b = q
        if view == 'side': o, d = (5, b, a), (-1, 0, 0)
        elif view == 'top': o, d = (a, 8, b), (0, -1, 0)
        elif view == 'front': o, d = (a, b, 12), (0, 0, -1)
        else: o, d = (a, b, -12), (0, 0, 1)
        p, n = s.hit(o, d)
        if p is None:
            h = s.tree.find_nearest(tuple(map(float, np.array(o) + np.array(d) * (5 if view == 'side' else 8 if view == 'top' else 12))))
            p, n = np.array(h[0]), np.array(h[1])
        return p + n * off


def sheet(G, out=None, mask=None, wrap=False):
    """Skin from a grid."""
    G = np.asarray(G, float)
    if wrap: G = np.concatenate([G, G[:, :1]], 1)
    v = G.reshape(-1, 3); t = gridtri(*G.shape[:2], mask)
    if out is not None:
        cen = v[t].mean(1); fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
        d = out(cen) if callable(out) else np.broadcast_to(V(out), cen.shape)
        if (fn * d).sum() < 0: t = t[:, ::-1]
    n = weld_normals(v, t)
    if mask is not None: v, t, n = compact(v, t, n)
    return Skin(v, n, t)


def coons(A, B, C, D):
    """Patch bounded by four curves: A bottom (u→), B right (v→), C top (u→), D left (v→)."""
    A, B, C, D = map(lambda q: np.asarray(q, float), (A, B, C, D))
    u = np.linspace(0, 1, len(A))[None, :, None]; v = np.linspace(0, 1, len(B))[:, None, None]
    return ((1 - v) * A[None] + v * C[None] + (1 - u) * D[:, None] + u * B[:, None]
            - ((1 - u) * (1 - v) * A[0] + u * (1 - v) * A[-1] + (1 - u) * v * C[0] + u * v * C[-1]))


def noise3(p, f=1., seed=0):
    """Cheap smooth 3D noise in -1..1."""
    p = np.asarray(p, float) * f + seed * 17.13
    return (np.sin(p[..., 0] * 1.7 + np.sin(p[..., 1] * 2.3 + seed)) * np.sin(p[..., 1] * 1.9 + np.sin(p[..., 2] * 1.3)) + np.sin(p[..., 2] * 2.9 + p[..., 0] * 1.1 + np.sin(p[..., 1] * 3.1)) * .6) / 1.6
