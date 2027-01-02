"""Plain clothing cast supplies itself: a shirt and trousers for adults nothing else dresses, and the fixed cover minors wear."""
import functools
import numpy as np
from .geo import *
from scipy.spatial import cKDTree
from . import anatomy, growth
from .model import model
from .skel import *


def cut(V, T, f, attrs):
    """Clip a triangle mesh to f > 0, interpolating attributes."""
    inside = f > 0; n_in = inside[T].sum(1)
    keep = T[n_in == 3]; mixed = T[(n_in > 0) & (n_in < 3)]
    cache, newV, newA, tris = {}, [], [[] for _ in attrs], []
    nv = len(V)
    def mid(a, c):
        key = (min(a, c), max(a, c))
        if key not in cache:
            a, c = key; t = f[a] / (f[a] - f[c])
            cache[key] = nv + len(newV); newV.append(V[a] + (V[c] - V[a]) * t)
            for i, A in enumerate(attrs): newA[i].append(A[a] + (A[c] - A[a]) * t)
        return cache[key]
    for tri in mixed:
        poly = []
        for i in range(3):
            a, c = tri[i], tri[(i + 1) % 3]
            if inside[a]: poly.append(a)
            if inside[a] != inside[c]: poly.append(mid(a, c))
        for i in range(1, len(poly) - 1): tris.append([poly[0], poly[i], poly[i + 1]])
    V2 = np.concatenate([V, np.array(newV).reshape(-1, 3)])
    A2 = [np.concatenate([A, np.array(n).reshape((-1,) + A.shape[1:])]) for A, n in zip(attrs, newA)]
    T2 = np.concatenate([keep, np.array(tris, int).reshape(-1, 3)])
    u, T2 = submesh(T2)
    return V2[u], T2, [A[u] for A in A2]



def _lin(c): c = np.asarray(c, float); return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
def _srgb(c): c = np.clip(np.asarray(c, float), 0, 1); return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


def _hex(c):
    """Any recipe colour -> '#rrggbb' or None."""
    if isinstance(c, str): return c if len(c) == 7 and c[0] == '#' else None
    try: return '#' + ''.join(f'{int(round(v * 255)):02x}' for v in _srgb(np.asarray(c, float)[:3]))
    except Exception: return None


# ------------------------------------------------------------------ garment pieces
SHIRT, LEGS, SHOE = 1.0, 0.5, 0.0


def _level(V, lp, it=20):
    """Smooth a hem and lay it in its own plane."""
    P = V[lp].copy()
    for _ in range(it): P = 0.5 * P + 0.25 * (np.roll(P, 1, 0) + np.roll(P, -1, 0))
    c = P.mean(0); n = np.linalg.svd(P - c)[2][2]
    return P, c, n


def _folds(V, J, kind, u, seed):
    """Broad displacement of hanging cloth, in metres."""
    rng = np.random.default_rng(seed); ph = rng.uniform(0, 6.28, 6); x, y, z = V.T
    from .texfields import snoise
    n = snoise(V / u, 5, seed, 2)
    if kind == SHIRT:
        hip, sh = J['thL'][1], J['uaL'][1]; t = np.clip((sh - y) / (sh - hip), 0, 1.3)
        a = np.arctan2(x, z - J['spine'][2])
        trunk = ss(J['uaL'][0] * 1.1, J['uaL'][0] * 0.85, np.abs(x))
        hang = (np.sin(a * 6 + ph[0] + n * 1.2) * 0.65 + np.sin(a * 10 + ph[1] + t * 1.5) * 0.35) * ss(0.35, 1.0, t)
        arm = np.sin(np.abs(x) / u * 70 + n * 2 + ph[3]) * (1 - trunk)
        return (0.006 * hang * trunk + 0.0025 * arm) * u
    cx = np.sign(x) * J['shL'][0]; a = np.arctan2(x - cx, z - J['shL'][2])
    knee = np.exp(-((y - J['shL'][1]) / (0.10 * u)) ** 2); ankle = ss(0.32 * u, 0.12 * u, y)
    low = ss(J['thL'][1], J['thL'][1] - 0.25 * u, y)
    return (0.004 * np.sin(a * 4 + ph[4] + n * 1.5) * low + 0.004 * np.sin(y / u * 75 + n * 2.5 + a * 1.5) * (knee * 0.6 + ankle)) * u


def _piece(V, T, f, W, col, lift, u, J, kind, seed, folds=1.0, thick=0.006, flat=0.8, drop=0.0, S=None, skin=None):
    """One garment cut from surface V where f > 0. Returns V, T, W, colour, aux (hem distance, kind, shade, trim)."""
    V, TT, (W, F) = cut(V, T, f, [W, f[:, None]])
    A = adjacency(TT, len(V)); L = [lp for lp in loops(TT) if len(lp) >= 8]
    be = np.concatenate(L); edge = cKDTree(V[be]).query(V)[0]
    # relax the cut edge and carry the correction inward
    D = np.zeros_like(V); low = min(L, key=lambda lp: V[lp, 1].mean())
    for lp in L:
        P, c, n = _level(V, lp)
        k = flat if c[1] < J['chest'][1] or abs(c[0]) > J['uaL'][0] else 0.5
        if abs(n[1]) > 0.8 and c[1] < J['chest'][1]: n = np.array([0, 1., 0])
        D[lp] = P - ((P - c) @ n)[:, None] * n * k - V[lp]
    pin = np.zeros(len(V)); pin[be] = 1; D0 = D.copy()
    for _ in range(25): D = smooth(D, A, 1, 0.6); D[be] = D0[be]
    V = V + D
    V = smooth(V, A, 4, 0.5, mask=1 - pin)
    N = vnormals(V, TT)
    hem = ss(0.12 * u, 0.0, edge)
    off = lift(V, edge, hem) if callable(lift) else np.full(len(V), lift)
    d = _folds(V, J, kind, u, seed) * folds * (ss(0.0, 0.05 * u, edge) if kind == SHIRT else 1)
    V = V + N * (off + np.maximum(d, -0.003 * u))[:, None]
    def clear(Q, gap):
        if S is None: return Q
        Q = Q.copy(); k = Q[:, 1] < J['spine'][1]; k &= np.abs(Q[:, 0]) < J['faL'][0]
        if k.any(): Q[k] = S.push_out(Q[k], gap)
        return Q
    V = clear(V, 0.006 * u)
    if skin is not None:   # the collar lies on the neck
        k = (1 - ss(0.0, 0.05 * u, edge)) * (V[:, 1] > J['chest2'][1]) * (np.abs(V[:, 0]) < 0.13 * u)
        i = np.where(k > 0)[0]
        if len(i):
            ti, bw, _ = skin.closest(V[i]); Q = skin.point(ti, bw) + norm(skin.interp(skin.N, ti, bw)) * 0.003 * u
            V[i] = lerp(V[i], Q, k[i, None])
    if drop > 0:
        # the shirt hangs on below the cut as a free skirt
        P = V[low]; c = P.mean(0); r = norm((P - c) * [1, 0, 1]); prev = low; rows = 4; e0 = edge.copy(); edge = edge + drop
        for i in range(1, rows + 1):
            t = i / rows; Q = P + r * 0.006 * u * t - [0, drop * t, 0]
            Q = Q + r * (_folds(Q, J, kind, u, seed) * folds * 0.5 * t)[:, None]
            Q = clear(Q, 0.010 * u)
            cur = len(V) + np.arange(len(low)); nx = np.roll(np.arange(len(low)), -1)
            TT = np.concatenate([TT, np.c_[prev[nx], prev, cur], np.c_[prev[nx], cur, cur[nx]]])
            wq = W[low].copy(); V = np.concatenate([V, Q]); W = np.concatenate([W, wq]); edge = np.r_[edge, np.full(len(low), drop * (1 - t))]; prev = cur
        # other hems keep their own distance
        m = len(e0); far = cKDTree(V[[i for lp in L if lp is not low for i in lp]]).query(V[:m])[0]; edge[:m] = np.minimum(edge[:m], far)
        L = [prev if lp is low else lp for lp in L]
    C = np.tile(col, (len(V), 1))
    X = np.c_[np.clip(edge / (0.08 * u), 0, 1), np.full(len(V), kind), np.ones(len(V)), np.zeros(len(V))]
    ext, eT, eW, eC, eX = [], [], [], [], []; k0 = len(V); N = vnormals(V, TT)
    for lp in L:   # turn the edge inward so the cloth has thickness
        n = len(lp); ext.append(V[lp] - N[lp] * thick * u); eW.append(W[lp]); eC.append(C[lp] * 0.7); eX.append(X[lp] * [1, 1, 0.4, 1])
        i = np.arange(n); j = (i + 1) % n
        eT += [np.c_[lp[j], lp[i], k0 + i], np.c_[lp[j], k0 + i, k0 + j]]; k0 += n
    return np.concatenate([V] + ext), np.concatenate([TT] + eT), np.concatenate([W] + eW), np.concatenate([C] + eC), np.concatenate([X] + eX)


def _shoes(V, J, col, sole, u):
    """A plain pair of shoes lofted around the feet."""
    b = model(); out = []
    for s in 'LR':
        fw = wsum(b.W, ['ft' + s, 'toe' + s]); P = V[(fw > 0.5) & b.skin]
        z0, z1 = P[:, 2].min() - 0.008 * u, P[:, 2].max() + 0.014 * u
        nz, na = 18, 16; t = np.linspace(0, 1, nz); zs = lerp(z0, z1, 0.5 - 0.5 * np.cos(np.pi * t))
        lo, hi, top = [], [], []
        for z in zs:
            q = P[np.abs(P[:, 2] - z) < 0.02 * u]
            if len(q) < 4: q = P[np.argsort(np.abs(P[:, 2] - z))[:20]]
            lo.append(q[:, 0].min()); hi.append(q[:, 0].max()); top.append(q[:, 1].max())
        from scipy.ndimage import gaussian_filter1d
        sm = lambda a: gaussian_filter1d(np.array(a), 1.5, mode='nearest')
        cx, hw, top = sm((np.array(lo) + hi) / 2), sm((np.array(hi) - lo) / 2) + 0.007 * u, sm(top)
        ank = J['ft' + s]; ta = (ank[2] - z0) / (z1 - z0)
        hgt = np.maximum(top + 0.008 * u, np.interp(t, [0, ta, ta + 0.15, 0.7, 1], [0.09, 0.11, 0.095, 0.062, 0.045]) * u)
        hgt = np.minimum(hgt, 0.115 * u)
        cap = np.clip(np.sin(np.pi * np.clip(t, 0.01, 0.99)) ** 0.35 * 1.15, 0, 1)
        a = np.linspace(0, 2 * np.pi, na, endpoint=False)
        ca, sa = np.cos(a), np.sin(a)
        sx = np.sign(ca) * np.abs(ca) ** 0.7; sy = np.where(sa > 0, np.abs(sa) ** 0.8, -np.abs(sa) ** 0.25)
        X = np.zeros((nz, na, 3))
        base_ = 0.012 * u
        X[..., 0] = cx[:, None] + sx * (hw * cap)[:, None]
        X[..., 1] = np.where(sa > 0, base_ + sy * ((hgt - base_) * (0.6 + 0.4 * cap))[:, None], base_ * (1 + sy))
        X[..., 2] = zs[:, None]
        i, j = np.meshgrid(np.arange(nz - 1), np.arange(na), indexing='ij'); i, j = i.ravel(), j.ravel(); k = (j + 1) % na
        A_, B_, C_, D_ = i * na + j, i * na + k, (i + 1) * na + j, (i + 1) * na + k
        T = np.concatenate([np.c_[A_, B_, C_], np.c_[B_, D_, C_]])
        X = X.reshape(-1, 3)
        ends = np.array([X[:na].mean(0), X[-na:].mean(0)]); e = len(X); r = np.arange(na); r2 = (r + 1) % na; o = (nz - 1) * na
        T = np.concatenate([T, np.c_[np.full(na, e), r2, r], np.c_[np.full(na, e + 1), o + r, o + r2]]); X = np.concatenate([X, ends])
        if (fnormals(X, T) * (X[T].mean(1) - X.mean(0))).sum() < 0: T = T[:, ::-1]
        W = np.zeros((len(X), NBONE)); tw = ss(J['toe' + s][2] - 0.03 * u, J['toe' + s][2] + 0.03 * u, X[:, 2])
        W[:, BI['toe' + s]] = tw; W[:, BI['ft' + s]] = 1 - tw
        sl = ss(0.026 * u, 0.018 * u, X[:, 1])
        C = lerp(np.asarray(col), np.asarray(sole), sl[:, None])
        out.append((X, T, W, C, np.c_[np.ones(len(X)), np.zeros(len(X)), np.ones(len(X)), sl]))
    return out


def _join(pieces, counts, u=1.0):
    o = np.cumsum([0] + [len(q[0]) for q in pieces])
    V, W, C, X = (np.concatenate([q[i] for q in pieces]) for i in (0, 2, 3, 4))
    T = np.concatenate([q[1] + o[i] for i, q in enumerate(pieces)])
    N = vnormals(V, T)
    # soft occlusion where garments meet and in the folds
    ao = ao_points(V, N, V, T, 24, 0.12 * u, 512, 0.004 * u)
    X = X.copy(); X[:, 2] *= np.clip(0.35 + 0.75 * ao, 0, 1)
    L = [simplify(V, T, n, np.c_[X[:, [0, 2, 3]]], [0.3, 0.2, 0.3]) for n in counts]
    k = np.unique(np.concatenate([l.ravel() for l in L])); rm = np.full(len(V), -1); rm[k] = np.arange(len(k))
    return V[k], N[k], [rm[l] for l in L], W[k], C[k], X[k]


def _outer():
    b = model(); return b.skinT[b.ext[b.skinT].all(1)]


COUNTS = (7000, 3600, 1600, 700)


def _part(name, g, nb, tex=None, **kw):
    V, N, L, W, C, X = g; lin = _lin(C)
    W2 = np.zeros((len(V), nb)); W2[:, :W.shape[1]] = W
    params = dict(fabric=kw.pop('fabric', 'cotton'), color=[1, 1, 1], roughness=0.88, vertexColors=True, doubleSide=True, avg=r4(lin.mean(0), 3))
    if tex: params['clothMap'] = tex
    return dict(name=name, V=V, N=N, uv=None, T_lods=L, W=W2, family='cloth', params=params, attrs={'color': lin, 'aux': X}, **kw)


def cloth_texture(n=512):
    """Tileable cloth detail: R, G slope of soft folds, B weave and mottling."""
    from scipy import ndimage
    rng = np.random.default_rng(31)
    def nz(sy, sx): a = ndimage.gaussian_filter(rng.standard_normal((n, n)), (sy, sx), mode='wrap'); return a / a.std()
    yy, xx = np.mgrid[0:n, 0:n].astype(float)
    w1, w2 = nz(60, 60) * 10, nz(60, 60) * 10
    h = ndimage.map_coordinates(nz(60, 12), [yy + w1, xx + w2], order=1, mode='grid-wrap')
    h = h + 0.35 * ndimage.map_coordinates(nz(20, 5), [yy + w1, xx + w2], order=1, mode='grid-wrap')
    h = ndimage.gaussian_filter(h, 3, mode='wrap')
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2; k = 0.12 / gx.std()
    weave = np.sin(xx * np.pi / 2) * np.sin(yy * np.pi / 2) * 0.5 + nz(0.8, 0.8) * 0.5
    return np.clip(np.dstack([0.5 + gx * k, 0.5 + gy * k, 0.5 + 0.12 * weave + 0.08 * nz(12, 12) + 0.1 * h / h.std()]), 0, 1)


# ------------------------------------------------------------------ adults
TOPS = ['#56606b', '#7a5246', '#4b645b', '#8c8577', '#3f4b66', '#a3a5a6', '#6a4a52']
BOTTOMS = ['#2f3644', '#3b3a38', '#5a5044', '#34465c', '#2a2c30']
SHOES = [('#2a2624', '#1a1817'), ('#4a3527', '#2a211c'), ('#b8b5ae', '#d8d5ce'), ('#33363c', '#c9c6c0')]


@functools.lru_cache(None)
def field(long=False):
    """Shirt and trouser fields for adults, template space."""
    b = model(); V = b.B.V; J, _ = b.joints(b.B.J); x, y, z = V.T; ax = np.abs(x)
    arm = wsum(b.W, ARM['L'] + ARM['R'] + HAND['L'] + HAND['R'])
    # crew neck around the base of the neck, dipping in front
    # a tilted plane through the base of the neck, rounded off at the sides
    neck = (1.446 - 0.30 * (z - 0.01) + 3.5 * np.maximum(ax - 0.045, 0) ** 1.2) - y
    neck = np.where(ax > 0.13, 0.2, neck)
    neck = np.where(y < 1.33, 0.2, neck)
    sl = np.full(b.n, 1.0)
    for s, g in (('L', 1), ('R', -1)):
        a, c, e = J['ua' + s], J['fa' + s], J['hand' + s]
        k = (x * g > 0) & (arm > 0.3)
        if long:
            d = e - c; t = (V - c) @ d / (d @ d); sl[k] = (0.9 - t[k]) * np.linalg.norm(d)
        else:
            d = c - a; t = (V - a) @ d / (d @ d); sl[k] = (0.62 - t[k]) * np.linalg.norm(d)
    shirt = np.minimum(np.minimum(neck, sl), y - 0.90)
    from . import gnm
    shirt[b.hm[gnm.head().V[:, 1] > 0.175]] = -1
    legs = np.minimum(np.minimum(1.0 - y, y - 0.085), np.where(arm > 0.3, -1.0, 1.0))
    return smooth(np.clip(shirt, -0.2, 0.2), b.A, 3), smooth(np.clip(legs, -0.2, 0.2), b.A, 3)


def _want(r): return r.get('cover') if isinstance(r.get('cover'), dict) else {}


def dress(p, lods, nb, tex=None, upper=None):
    """Shirt, trousers and shoes for an adult. Returns the part and the model vertices it hides."""
    b = model(); r = p.r; u = r['height'] / 1.7; want = _want(r); long = want.get('sleeves') == 'long'
    shirt, legs = field(long); T = _outer()
    g = np.random.default_rng(r['seed'] + 17)
    top = hexc(_hex(want.get('top')) or TOPS[g.integers(len(TOPS))]); bot = hexc(_hex(want.get('bottom')) or BOTTOMS[g.integers(len(BOTTOMS))])
    sh, so = SHOES[g.integers(len(SHOES))]; shoes = want.get('shoes', True)
    S = Surface(p.V, T); seed = r['seed'] % 1000
    def form(f, **kw):
        E = growth.envelope(p.V, p.J, cov=f, **kw); k = np.where((f > -0.03) & b.skin)[0]
        for gap in (0.008, 0.006):
            E[k] = S.push_out(E[k], gap * u); E = smooth(E, b.A, 5, 0.5, mask=(f > -0.03).astype(float))
        E[k] = S.push_out(E[k], 0.005 * u)
        return E
    if upper is not None: shirt = np.minimum(shirt, upper)
    Sh = form(shirt, ease=1.0, hang=0.93, k=3)
    pieces = []
    hidden = shirt > 0.04
    if upper is None:
        Lg = form(legs, ease=0.6, hang=0.7, k=3, leg_hang=0.93)
        SL = Surface(Lg, T[(legs[T] > -0.05).all(1)])
        k = np.where((legs > -0.06) & (shirt > -0.05) & b.skin)[0]
        Sh[k] = SL.push_out(Sh[k], 0.010 * u); Sh = smooth(Sh, b.A, 4, 0.5, mask=(shirt > -0.03).astype(float)); Sh[k] = SL.push_out(Sh[k], 0.008 * u)
        pieces.append(_piece(Lg, T, legs, b.Wh, bot, lambda V, e, h: (0.002 + 0.006 * h * (V[:, 1] < p.J['shL'][1])) * u, u, p.J, LEGS, seed))
        hidden = hidden | (legs > 0.03)
        if shoes:
            pieces += _shoes(p.V, p.J, hexc(_hex(shoes) or sh), hexc(so), u)
            hidden = hidden | (wsum(b.W, ['ftL', 'ftR', 'toeL', 'toeR']) > 0.6)
        outer = Surface(Lg, T[(legs[T] > -0.05).all(1)])
    else: outer = None
    W = b.Wh.copy()
    # a hanging hem follows the hips more than the thighs
    for s in 'LR':
        cols = [BI[n] for n in LEG[s]]; take = W[:, cols].sum(1) * 0.6; W[:, cols] *= 0.4; W[:, BI['hips']] += take
    pieces.append(_piece(Sh, T, shirt, W, top, lambda V, e, h: (0.003 * (1 - h * (V[:, 1] > p.J['chest2'][1]) * (np.abs(V[:, 0]) < 0.12 * u)) + 0.008 * h * (np.abs(V[:, 0]) > p.J['uaL'][0])) * u, u, p.J, SHIRT, seed,
                         drop=0.07 * u if upper is None else 0.0, S=outer, skin=S))
    R = anatomy.regions()
    hide = [n for n in anatomy.expand(['torso', 'legs', 'feet']) if hidden[R == anatomy.RI[n]].mean() > 0.98]
    return _part('base', _join(pieces, [COUNTS[i] for i in lods], u), nb, tex, slot='base', hide=hide, fabric='jersey'), hidden


# ------------------------------------------------------------------ the fixed garment worn by minors
SHIRTS = ['#3f6f8f', '#5d7f4a', '#7a4a6a', '#4a5a8a', '#7a3a34', '#2f6f6a', '#6a6f78']
TROUSERS = ['#2c3444', '#3a3a3c', '#34402f', '#40384a']


def _lab(c):
    import cv2
    return cv2.cvtColor(np.asarray(c, np.float32).reshape(1, 1, 3), cv2.COLOR_RGB2Lab).ravel().astype(float)


def _rgb(l):
    import cv2
    return np.clip(cv2.cvtColor(np.asarray(l, np.float32).reshape(1, 1, 3), cv2.COLOR_Lab2RGB).ravel().astype(float), 0, 1)


def skinlike(c):
    """Whether an sRGB colour could pass for skin."""
    L, a, b = _lab(c); C = np.hypot(a, b); h = np.degrees(np.arctan2(b, a))
    return bool(20 < L < 93 and 22 < h < 88 and 7 < C < 55 and not (C > 30 and h < 48))


def safe_color(c, d):
    """A garment colour for a minor. A skin-like colour is moved to the nearest one that is not: greyed and darkened."""
    c = _hex(c)
    if c is None: return d
    try: rgb = hexc(c)
    except ValueError: return d
    if not skinlike(rgb): return c
    L, a, b = _lab(rgb)
    out = _rgb([min(L, 80) * 0.85, a * 5 / np.hypot(a, b), b * 5 / np.hypot(a, b)])
    return '#' + ''.join(f'{int(round(v * 255)):02x}' for v in out)


def modest_colors(r, over=None):
    g = np.random.default_rng(r['seed'] + 17)
    top, bot = SHIRTS[g.integers(len(SHIRTS))], TROUSERS[g.integers(len(TROUSERS))]
    want = _want(r)
    top, bot = safe_color(want.get('top'), top), safe_color(want.get('bottom'), bot)
    if over: top, bot = safe_color(over.get('top'), top), safe_color(over.get('bottom'), bot)
    return hexc(top), hexc(bot)


def _colour_of(pt, idx):
    pr = pt.material.get('params', {}) or {}
    for k in ('col', 'color'):
        c = pt.attrs.get(k)
        if c is not None and len(c) == len(pt.V):
            c = np.asarray(c, float)[idx][:, :3]
            if c.max() > 1.5: c = c / 255
            base = pr.get('color'); base = np.asarray(base, float)[:3] if isinstance(base, (list, tuple, np.ndarray)) else 1.0
            return np.median(c, 0) * base
    for k in ('avg', 'color'):
        c = pr.get(k)
        if c is not None and not (not isinstance(c, str) and np.allclose(np.asarray(c, float)[:3], 1)): return c
    return None


LOWER = ('trouser', 'jean', 'pant', 'short', 'skirt', 'legging', 'kilt', 'chino', 'slack', 'breech', 'hose')
SKIP = ('shoe', 'boot', 'sneaker', 'sandal', 'belt', 'glove', 'hat', 'cap', 'glass', 'sock', 'bag', 'satchel', 'pack', 'scarf', 'tie', 'bandana', 'sash', 'bracer', 'watch', 'mask')


def wears(spec):
    """Whether an attire recipe puts clothing on the body."""
    if isinstance(spec, list): spec = {'items': spec}
    if isinstance(spec, str): return bool(spec)
    if not isinstance(spec, dict): return False
    ids = [str(i.get('id', '') if isinstance(i, dict) else i) for i in spec.get('items') or []]
    return bool(spec.get('outfit')) or any(not any(s in i for s in SKIP) for i in ids)


def spec_colors(spec):
    """Colours named in an attire recipe, for when the garments themselves carry none."""
    out = {}
    if isinstance(spec, list): spec = {'items': spec}
    if not isinstance(spec, dict): return out
    for it in spec.get('items') or []:
        if not isinstance(it, dict): continue
        i = str(it.get('id', '')); c = it.get('hex') or it.get('color') or (it.get('colors') or {}).get('main')
        if c is None or any(s in i for s in SKIP): continue
        k = 'bottom' if any(s in i for s in LOWER) else 'top'
        out.setdefault(k, c)
        if any(s in i for s in ('coverall', 'jumpsuit', 'dress', 'robe', 'suit', 'gown', 'kirtle')): out.setdefault('bottom', c)
        if isinstance(it.get('fabric'), str): out.setdefault('fabric', it['fabric'])
    cols = spec.get('colors')
    if isinstance(cols, dict) and cols.get('main') is not None: out.setdefault('top', cols['main']); out.setdefault('bottom', cols['main'])
    return out


def worn_colors(body):
    """Colours of the garments lying over the chest and the thighs, for the cover beneath them."""
    out = {}; u = body.meta.get('height', 1.7) / 1.7
    spots = (('top', body.landmarksT.get('sternum', body.JT['chest2'])), ('bottom', lerp(body.JT['thL'], body.JT['shL'], 0.5)))
    samples = []
    for pt in body.parts:
        if pt.slot in ('hair', 'beard', 'brows', 'head', 'face') or not len(pt.V): continue
        idx = np.arange(0, len(pt.V), max(1, len(pt.V) // 5000))
        samples.append((pt, idx, body.to_bind(pt.V[idx], body.pad(pt.W)[idx])))
    for key, at in spots:
        best = None
        for pt, idx, P in samples:
            d = np.linalg.norm(P - at, axis=1); near = d < 0.22 * u
            if near.sum() < 8: continue
            c = _colour_of(pt, idx[near])
            if c is None: continue
            dist = np.percentile(d[near], 20)
            if best is None or dist < best[0]: best = (dist, c, (pt.material.get('params') or {}).get('fabric'))
        if best:
            out[key] = best[1]
            if isinstance(best[2], str): out.setdefault('fabric', best[2])
    for k, v in spec_colors(body.recipe.get('attire')).items(): out.setdefault(k, v)
    out.update({k: v for k, v in (getattr(body, 'cover', None) or {}).items() if k in ('top', 'bottom', 'fabric') and v is not None})
    return out


def modest(p, lods, nb, under=None, tex=None, upper=None):
    """The fixed cover of a minor. `under` (colours of outer garments) lays it snugly inside them."""
    b = model(); short = growth.is_short(p.r); shirt, legs = growth.cover_fields(short); T = _outer(); u = p.r['height'] / 1.7
    top, bot = modest_colors(p.r, under)
    if upper is not None: shirt, legs = np.minimum(shirt, upper), np.minimum(legs, upper)
    if under is not None:
        # one closed shell just inside the surface outer garments were fitted to, moving exactly with it
        f = np.maximum(shirt, legs)
        V, TT, (W, F, S_) = cut(p.V, T, f, [b.Wh, f[:, None], shirt[:, None]]); F, S_ = F[:, 0], S_[:, 0]
        N = vnormals(V, TT); V = V - N * (0.006 * u * ss(0.0, 0.03, F))[:, None]
        C = np.where((S_ > 0)[:, None], top, bot)
        X = np.c_[np.ones(len(V)), np.where(S_ > 0, SHIRT, LEGS), np.ones(len(V)), np.zeros(len(V))]
        return _part('cover', _join([(V, TT, W, C, X)], [COUNTS[i] // 2 for i in lods], u), nb, tex, slot='cover', locked=True,
                     fabric=under.get('fabric') or 'cotton', data={'under': True})
    seed = p.r['seed'] % 1000; pieces = []
    if upper is None:
        pieces.append(_piece(p.V, T, np.minimum(legs, 0.05 - shirt), b.Wh, bot, lambda V, e, h: (0.002 + 0.006 * h * (V[:, 1] < p.J['thL'][1])) * u, u, p.J, LEGS, seed, thick=0.012))
    pieces.append(_piece(p.V, T, shirt, b.Wh, top, lambda V, e, h: (0.005 + 0.008 * h * (V[:, 1] < p.J['uaL'][1] + 0.03 * u)) * u, u, p.J, SHIRT, seed, thick=0.012))
    return _part('cover', _join(pieces, [COUNTS[i] for i in lods], u), nb, tex, slot='cover', locked=True)


def shoes(p, lods, nb, tex=None):
    """Plain shoes for a minor nothing else dresses."""
    want = _want(p.r).get('shoes', True)
    if not want: return None
    u = p.r['height'] / 1.7
    g = _join(_shoes(p.V, p.J, hexc(safe_color(want, '#3a3d44')), hexc('#b9b6b0'), u), [min(1100, COUNTS[i] // 4) for i in lods], u)
    return _part('shoes', g, nb, tex, slot='feet', hide=anatomy.expand('feet'), fabric='leather', data={'standIn': True})
