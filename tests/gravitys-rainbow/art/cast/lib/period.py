"""Clothes of 1944-45: service dress, battledress, greatcoats, overcoats, waistcoats, braces, a dressing gown,
a lab coat and a flying jacket. Each recipe returns one garment whose layers are fitted together."""
import functools
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from outfits import *
import office
from office import Neck, shirt_collar, collar_weights

# slots shared by every composed outfit
MAIN, LEGS, SHIRT, TIE, BTN, BELT, TRIM, ACC = range(8)


def halfw(F, y=1.1): return float(np.abs(F.ring(F.y(y))[2][:, 0]).max())
def front_z(F, y=1.2): return float(F.ring(F.y(y))[2][:, 2].max())
def back_z(F, y=1.2): return float(F.ring(F.y(y))[2][:, 2].min())
def inb(t, a, b, s=0.002): return ss(a - s, a + s, t) * ss(b + s, b - s, t)


def gapf(F, w0, w1=None, y0=1.45, y1=0.9):
    """Field opening the front of a garment: half width w0 at y0 widening to w1 at y1 (metres on this body)."""
    w1 = w0 if w1 is None else w1
    return lambda C: np.where((C['z'] > zc(F)) & (C['arm'] < 0.5), C['ax'] - lerp(w0, w1, ss(F.y(y0), F.y(y1), C['y'])), 1.0)


def edge_of(F, g, sg, ys):
    be = np.unique(boundary_edges(g.T)); P = g.V[be]; C = coords(g, F)
    k = (P[:, 2] > zc(F)) & (P[:, 0] * sg > 0) & (C['arm'][be] < 0.4); P = P[k]
    out = []
    for y in ys:
        q = P[np.abs(P[:, 1] - y) < 0.03]
        out.append(np.abs(q[:, 0]).min() if len(q) else np.nan)
    out = np.array(out); ok = ~np.isnan(out)
    if not ok.any(): return np.full(len(ys), 0.05)
    return ndimage.gaussian_filter1d(np.interp(np.arange(len(ys)), np.where(ok)[0], out[ok]), 1.0, mode='nearest')


def front_band(F, g, width, slot=1, off=0.004, thick=0.004, y0=None, y1=None, lift=0.0, n=18):
    S = surf(g); out = []
    y0 = F.nk['c'][1] - 0.03 * F.s if y0 is None else y0
    y1 = g.V[np.abs(g.V[:, 0]) < 0.25][:, 1].min() + 0.004 if y1 is None else y1
    ys = np.linspace(y0, y1, n)
    for sg in (1, -1):
        ex = edge_of(F, g, sg, ys)
        def ol(U, V, sg=sg, ex=ex):
            w = width(V) if callable(width) else width
            return sg * (np.interp(V, np.linspace(0, 1, n), ex) + 0.002 + U * w), lerp(y0, y1, V)
        out.append(patch(S, ol, 4, n, off, thick, src=g, slot=slot, lift=(lambda U, V: lift * np.sin(np.pi * U)) if lift else None))
    return out


def pouch(F, g, x, y, w, h, depth=0.012, slot=MAIN, flap=0.36, bslot=BTN, S=None, point=0.25, pleat=True):
    """A pleated patch pocket with a scalloped flap and its button."""
    S = S or surf(g)
    ol = lambda U, V: (x + (U - 0.5) * w * (1 - 0.08 * ss(0.85, 1.0, V)), y + (0.5 - V) * h)
    prof = lambda U: np.clip(np.sin(np.pi * np.clip(U, 0, 1)) * 2.2, 0, 1)
    bul = lambda U, V: depth * prof(U) * np.clip(np.sin(np.pi * np.clip(V * 0.85 + 0.15, 0, 1)) * 2.0, 0, 1) + (0.003 * (np.abs(U - 0.5) < 0.16) if pleat else 0)
    body_ = patch(S, ol, 11, 7, 0.003, 0.004, slot=slot, src=g, lift=bul); body_.meta['fold'] = 0.3
    parts = [body_]
    if flap:
        ol2 = lambda U, V: (x + (U - 0.5) * w * 1.06, y + h / 2 + 0.006 - V * h * flap * (1 + point * (1 - np.abs(2 * U - 1)) - point * 0.5))
        fl = patch(S, ol2, 11, 4, 0.008, 0.004, slot=slot, src=g, lift=lambda U, V: depth * prof(U) * (0.5 + 0.6 * V))
        parts.append(fl)
        if bslot is not None: parts.append(buttons(fl, [(x, y + h / 2 + 0.006 - h * flap * (0.8 + point * 0.5))], 0.0075 * F.s, bslot))
    return merge(parts)


def epaulettes(F, g, slot=MAIN, bslot=BTN, w=0.042, board=False):
    """Shoulder straps lying from the collar toward the shoulder seam."""
    S = surf(g); out = []; s = F.s
    for sg in (1, -1):
        a = F.J['upperArmL']; x0, x1 = F.nk['rx'] + 0.035 * s, a[0] + 0.005 * s
        xs = np.linspace(x0, x1, 8); z0 = a[2] - 0.005
        P, N = on_surface(S, np.stack([sg * xs, np.zeros(8), np.full(8, z0)], 1), 0.0, (0, -1, 0))
        P[:, 1] = ndimage.gaussian_filter1d(P[:, 1], 1.0, mode='nearest')
        u = np.linspace(0, 1, 8); hw = w * s / 2 * np.interp(u, [0, 0.15, 1], [0.3 if not board else 0.8, 0.85, 1.0])
        q = np.stack([P + [0, 0.006, 0] - hw[:, None] * [0, 0, 1], P + [0, 0.009 if not board else 0.012, 0], P + [0, 0.006, 0] + hw[:, None] * [0, 0, 1]], 1)
        e = grid(q, slot=slot)
        if fnormals(e.V, e.T)[:, 1].mean() < 0: e.flip()
        e = bind(solidify(e, 0.006 if not board else 0.009), g); out.append(e)
        if bslot is not None: out.append(attach(ellipsoid(P[1] + [0, 0.011, 0], np.array([0.007, 0.003, 0.007]) * s, 10, 5, slot=bslot), e))
    return merge(out)


def cross_strap(F, g, y0=1.07, sg=-1, w=0.035, slot=BELT, off=0.012):
    """A strap from one shoulder across chest and back to the opposite hip. sg=-1 starts on the right shoulder."""
    s = F.s; S = surf(g); a = F.J['upperArmL']; hw = halfw(F, y0); fz, bz = front_z(F, 1.3) + 0.05, back_z(F, 1.3) - 0.05
    xs = sg * 0.11 * s; xe = -sg * hw * 0.75
    pts = [[xe, F.y(y0), fz], [lerp(xe, xs, 0.5), F.y(1.27), fz], [xs, a[1] + 0.07, a[2] + 0.06], [xs, a[1] + 0.08, a[2] - 0.05], [lerp(xe, xs, 0.5), F.y(1.27), bz], [xe, F.y(y0), bz]]
    return strap(S, pts, w * s, off, 0.004, 40, slot, src=g)


def buckle(F, b, y, slot=BTN, w=0.05, h=0.05):
    P, _ = on_surface(surf(b), [[0, F.y(y)]], 0.004); c = P[0]; w2, h2 = w * F.s / 2, h * F.s / 2
    fr = [c + [x, yy, 0] for x, yy in ((-w2, -h2), (w2, -h2), (w2, h2), (-w2, h2))]; path = []
    for i in range(4):
        q0, q1, q2 = fr[i - 1], fr[i], fr[(i + 1) % 4]; path += [lerp(q1, q0, 0.15), lerp(q1, (q0 + q2) / 2, 0.04), lerp(q1, q2, 0.15)]
    return attach(merge([tube(path, 0.003, 6, closed=True, slot=slot), tube([c + [-w2, 0, 0], c + [w2, 0, 0.002]], 0.002, 5, slot=slot)]), b)


def girdle(F, g, y, h=0.05, slot=BELT, bslot=BTN, ease=0.009):
    b = band(F, y, h * F.s, ease, 0.006, 56, slot, torso_pts(g, F)); bind(b, g); b.W = smooth(b.W, b.A, 3)
    return merge([b, buckle(F, b, y, bslot, 0.048, h * 1.0)]) if bslot is not None else b


# ------------------------------------------------------------------ inner layers
@functools.lru_cache(None)
def neck_of(name): return Neck(form(name))


def neck_field(F, N):
    def f(C):
        P = np.stack([C['x'], C['y'], C['z']], 1); h, th, x, z = F.neck_coords(P)
        return np.where(C['arm'] > 0.5, 1.0, np.maximum(N.base(th) + 0.012 * F.s - h, np.hypot(x, z) - 0.14 * F.s))
    return f


def fit_neck(F, N, g, clear=0.011):
    """Draw the neckline in under the collar stand and keep cloth off the base of the neck."""
    s = F.s; C = coords(g, F)
    h, th, x, z = F.neck_coords(g.V); r = np.hypot(x, z); lim = N.r(h, th) + 0.004 * s
    k = ss(-0.012 * s, 0.012 * s, h - N.base(th)) * (r < 0.14 * s) * (C['arm'] < 0.3)
    g.V = g.V - N.dir(th) * smooth(np.maximum(r - lim, 0) * k, g.A, 2)[:, None]
    near = (h > -0.14) & (C['arm'] < 0.3)
    g.V = coherent_out(g, F.S, np.where(near, lerp(clear, 0.004, k) * s * (1 - 0.6 * ss(0.09, 0.15, np.abs(g.V[:, 0]))), 0.0))
    return g


def clear_neck(F, g, gap=0.012):
    """The skin of the neck belongs to the head mesh and reaches over the shoulders: keep cloth outside it."""
    h, th, x, z = F.neck_coords(g.V); C = coords(g, F)
    near = (h > -0.16) & (C['arm'] < 0.3) & (np.abs(g.V[:, 0]) < 0.16 * F.s)
    g.V = coherent_out(g, F.S, np.where(near, gap * F.s * (1 - ss(0.10, 0.16, np.abs(g.V[:, 0]) / F.s)), -1.0))
    return g


@functools.lru_cache(None)
def shirt_body(name, sleeve=1.84, hem=0.98, ease=0.008, seed=11, tris=4500):
    F = form(name); N = neck_of(name); nf = neck_field(F, N); wy = F.y(1.03)
    f = lambda C: both(nf(C), sleeves(C, sleeve) if sleeve > 0 else sleeveless(F, C, 0.0), above(F, C, hem))
    def ez(C):
        a = ss(0.3, 0.7, C['arm'])
        b = ease + 0.008 * ss(wy + 0.25, wy + 0.06, C['y']) * ss(wy - 0.01, wy + 0.05, C['y'])
        arm = 0.006 + 0.010 * ss(0.3, 1.5, C['ta']) - 0.006 * ss(1.6, 1.8, C['ta'])
        return lerp(b * (1 - 0.4 * ss(F.y(1.36), F.y(1.46), C['y'])), arm, a)
    g = shell(F, f, ez, relax=12, drape=0.85, loose=0.45, fall=0.12)
    g.W = smooth(g.W, g.A, 4); C = coords(g, F)
    add_folds(g, F, 0.55, seed, 0.5, np.where(C['arm'] > 0.5, ss(1.8, 1.6, C['ta']) * ss(0.3, 0.8, C['ta']), ss(wy + 0.02, wy + 0.08, g.V[:, 1]) * (1 - 0.7 * ss(F.y(1.34), F.y(1.44), g.V[:, 1]))))
    tuck(g, F, 1.035, 0.004, 0.07)
    fit_neck(F, N, g)
    if sleeve > 0: office.soft_shoulders(g, F)
    return g.decimate(tris)


def necktie(F, g, end=1.04, width=0.045, slot=TIE, off=0.008):
    """Tie lying on shirt g, fixed to it. Broad and short in the manner of the forties."""
    s = F.s; N = neck_of(F.name); S = surf(g)
    b = float(N.base(0.0)); kh = 0.040 * s
    kc = N.at(np.array([b + 0.012 * s]), np.array([0.0]), 0.016 * s)[0]
    y0 = kc[1] - kh * 0.3; y1 = F.y(end); L = y0 - y1
    n = max(10, int(L / 0.016)); v = np.linspace(0, 1, n); ys = lerp(y0, y1, v); m = v * L / s
    wid = np.interp(m, [0, 0.03, 0.13, 0.40], [0.27, 0.30, 0.5, 1.0]) * width * s * np.clip((L - v * L) / (0.04 * s), 0.03, 1)
    zs = np.max([on_surface(S, np.stack([wid * k, ys + d], 1), 0.0)[0][:, 2] for k in (-1, 0, 1) for d in (-0.008, 0, 0.008)], 0)
    zs[0] = min(zs[0], zs[1]); raw = zs + 0.005
    zs = ndimage.gaussian_filter1d(ndimage.maximum_filter1d(zs, 5), 1.5, mode='nearest') + off
    for i in range(1, n): zs[i] = max(zs[i], zs[i - 1] - 0.004)
    zs = np.maximum(lerp(kc[2] + 0.003, zs, ss(0.0, 0.05, m)), np.where(m > 0.012, raw, -1))
    u = np.linspace(-1, 1, 7)
    dimple = -0.0025 * np.exp(-(u / 0.3) ** 2)[None] * np.exp(-((m - 0.012) / 0.016) ** 2)[:, None]
    t = grid(np.stack([u[None] * wid[:, None], np.repeat(ys[:, None], 7, 1), zs[:, None] + 0.003 * (1 - u[None] ** 2) + dimple], -1), slot=slot)
    if fnormals(t.V, t.T)[:, 2].mean() < 0: t.flip()
    t = solidify(t, 0.0035)
    rows = []; ang = np.linspace(0, 2 * np.pi, 16, endpoint=False)
    for q in np.linspace(0, 1, 11):
        e = np.sin(np.pi * np.clip(q * 0.92 + 0.06, 0, 1)) ** 0.35
        hw = lerp(0.0105, 0.0195, q ** 0.8) * s * (0.6 + 0.4 * e); hd = lerp(0.008, 0.011, q) * s * e
        ca, sa = np.cos(ang), np.sin(ang)
        xx = hw * np.sign(ca) * np.abs(ca) ** 0.8; zz = hd * np.sign(sa) * np.abs(sa) ** 0.9
        yy = (q - 0.5) * kh - 0.005 * s * (xx / hw) ** 2 * q
        rows.append(kc + xx[:, None] * [1, 0, 0] + yy[:, None] * N.up + zz[:, None] * N.f)
    knot = orient(grid(np.array(rows), True, slot=slot), kc)
    A = np.linspace(-1.0, 1.0, 20); bb = N.base(A); taper = ss(1.0, 0.3, np.abs(A))
    bd = grid(np.array([N.at(bb + (0.016 + d * (0.6 + 0.4 * taper)) * s, A, (0.0085 + 0.004 * taper) * s) for d in (-0.009, 0.0, 0.009)]), slot=slot)
    orient(bd, np.tile(N.c, (len(bd.V), 1)))
    out = merge([t, knot, bd]); out.W = collar_weights(g.W[cKDTree(g.V).query(out.V)[1]])
    return out


def bowtie(F, slot=TIE):
    s = F.s; N = neck_of(F.name); b = float(N.base(0.0))
    c = N.at(np.array([b + 0.012 * s]), np.array([0.0]), 0.02 * s)[0]
    out = [ellipsoid(c, np.array([0.009, 0.011, 0.008]) * s, 10, 6, slot=slot)]
    for sg in (1, -1):
        rows = []
        for t in np.linspace(0, 1, 8):
            hh = lerp(0.008, 0.024, t ** 0.8) * s * (1 - 0.15 * ss(0.9, 1, t)); a = np.linspace(0, 2 * np.pi, 10, endpoint=False)
            rows.append(c + np.stack([np.full(10, sg * (0.004 + 0.05 * t) * s), np.sin(a) * hh, np.cos(a) * 0.006 * s * (1 - 0.5 * t) - 0.012 * t * t * s], 1))
        out.append(orient(grid(np.array(rows), True, slot=slot), c + [sg * 0.03, 0, -0.006]))
    g = merge(out); g.W = collar_weights(F.weights(g.V, 8)); return g


def shirt_front(F, outer, tie=True, end=None, slot=SHIRT, bow=False, width=0.045, margin=0.035, collar_=True):
    """The part of a shirt, its collar and tie that shows inside the opening of `outer`."""
    N = neck_of(F.name); g = shirt_body(F.name, 0.0, 0.98, 0.006, 11, 3000).copy()
    C = coords(outer, F); tor = outer.sub((C['arm'][outer.T] < 0.5).all(1))
    parts = []
    col = shirt_collar(N, g).set(slot) if collar_ else None
    if end is None:
        be = np.unique(boundary_edges(tor.T)); P = tor.V[be]; P = P[(P[:, 2] > zc(F)) & (np.abs(P[:, 0]) < 0.03) & (P[:, 1] > F.y(1.0))]
        end = inv_y(F, P[:, 1].min() - 0.05) if len(P) else 1.25
    t = bowtie(F) if bow else necktie(F, g, end, width, off=0.006) if tie else None
    g = under(g, tor, 0.008, 0.06)
    g = cull_under(g, tor, margin, 0.1)
    g.set(slot); g.meta.update(fold=0.3, nohem=True)
    parts = [g, col, t]
    return [p for p in parts if p is not None]


@functools.lru_cache(None)
def trouser_body(name, waist=1.05, length=1.97, ease=0.016, seed=12, tris=3500, baggy=0.0, gaiter=False):
    """High-waisted, full-cut trousers."""
    F = form(name); wy = F.y(waist)
    def ez(C):
        e = 0.010 + ease * ss(wy, wy - 0.16, C['y']) + baggy * ss(0.2, 0.7, C['tl'])
        if gaiter: e = e * (1 - 0.7 * ss(1.45, 1.65, C['tl']))
        return e
    g = shell(F, legs_field(F, waist, length), ez, relax=12, loose=0.5, legs=0.95, leg_fall=0.03 if not gaiter else 0.12)
    g.W = smooth(g.W, g.A, 4)
    add_folds(g, F, 0.6, seed, 0.5, ss(wy - 0.03, wy - 0.12, g.V[:, 1]))
    return g.decimate(tris)


def trousers_under(F, outer=None, slot=LEGS, top_=None, **kw):
    g = trouser_body(F.name, **kw).copy(); g.set(slot); g.meta.update(fold=0.8, nohem=False)
    if outer is not None:
        C = coords(outer, F); tor = outer.sub((C['arm'][outer.T] < 0.5).all(1))
        g = under(g, tor, 0.008, 0.06)
        if top_ is not None: g = cut(g, F.y(top_) - g.V[:, 1])
    return g


# ------------------------------------------------------------------ paint
class Outfit:
    """Collects pieces with the paint each one takes."""
    def __init__(self, F, name, seed=1): self.F, self.name, self.seed, self.parts, self.paint, self.cloth = F, name, seed, [], [], None

    def add(self, g, *paint):
        if g is None: return self
        if isinstance(g, (list, tuple)):
            for q in g: self.add(q, *paint)
            return self
        i = len(self.parts); self.parts.append(g)
        for p in paint:
            if p: self.paint.append((i, p))
        return self

    def done(self, n=1024, folds=0.9, thick=0.005, seams='tailored', post=None):
        def p(B):
            main = B.main
            for i, f in self.paint:
                B.main = B.pid == i; f(B)
            B.main = main
            if post: post(B)
        g, mp = finish(self.F, self.name, self.parts, p, self.seed, folds, n, thick, seams)
        return (g, mp, self.cloth) if self.cloth is not None else (g, mp)


def p_front(F, x0=0.006, y1=2.0, w=0.0):
    def p(B):
        x, y, z = B.P.T; m = frontm(B, F) & (y < F.y(y1)); wd = max(0.0015, B.texel)
        B.seam(np.where(m, x - x0, 1.0), wd, 0.0018, 0.01, along=y)
        B.h += m * 0.0015 * ss(0.0, 0.004, x - x0) * ss(0.05, 0.03, x - x0)
    return p


def p_trousers(F, waist=1.05, cuff=True, map_=False):
    base = p_pants(F, waist, map_, True)
    def p(B):
        base(B); C = B.C; x, y, z = B.P.T; w = max(0.0012, B.texel); lg = B.main & (C['leg'] > 0.5)
        B.seam(np.where(lg, (np.abs(C['al']) - 1.57) * 0.07, 1), w, 0.001, 0.0)
        if cuff: B.seam(np.where(lg, (C['tl'] - 1.86) * 0.42, 1), w, 0.0018, 0.0); B.h += lg * 0.002 * ss(1.85, 1.87, C['tl'])
        # pleats below the waistband
        fr = B.main & (z > zc(F)) & (y < F.y(waist) - 0.04) & (y > F.y(waist) - 0.2)
        for o in (0.07, 0.105): B.seam(np.where(fr, C['ax'] - o * F.s, 1), w, 0.0012, 0.0, where=ss(F.y(waist) - 0.2, F.y(waist) - 0.08, y))
    return p


def p_shirt(F, pockets=False):
    def p(B):
        C = B.C; x, y, z = B.P.T; w = max(0.0012, B.texel); fr, bk, ar = frontm(B, F), backm(B, F), armm(B)
        placket(B, F, 0.016 * F.s)
        B.seam(np.where(torm(B), (np.abs(C['th']) - 1.62) * 0.15, 1.0), w, 0.001, 0.0)
        B.seam(np.where(B.main & (C['ra'] < 0.14), (C['ta'] - 0.04) * 0.28, 1.0), w, 0.0008, 0.0)
        B.seam(np.where(bk, y - F.y(1.40), 1), w, 0.0012, 0.005, along=x)
        B.seam(np.where(ar & (C['ta'] > 1.35), (np.abs(C['aa']) - 2.6) * 0.045, 1), w, 0.001, 0.0)
        for sg in ((1, -1) if pockets else (1,)): pocket(B, sg * 0.095 * F.s, F.y(1.30), 0.11 * F.s, 0.12 * F.s, fr, 0.035 if pockets else 0)
    return p


def p_rings(F, n=3, t0=1.80, gap=0.075, w=0.022):
    """Rank rings round the cuffs, in the second colour."""
    return p_mask(lambda B: sum(inb(B.C['ta'], t0 - i * gap - w, t0 - i * gap + w, 0.006) for i in range(n)) * armm(B))


def p_check(F, per=0.07, w=0.22, k=0.8):
    """Bold windowpane check in the second colour."""
    def f(B):
        C = B.C; arm = C['arm'] > 0.5; leg = C['leg'] > 0.6
        u = np.where(arm, C['aa'] * 0.055, np.where(leg, C['al'] * 0.08, C['th'] * 0.16)); v = np.where(arm, C['ta'] * 0.28, B.P[:, 1])
        line = lambda t: ss(w, w * 0.7, np.abs((t / per) % 1 - 0.5) * 2)
        return np.clip(line(u) * 0.6 + line(v) * 0.6, 0, 1) * k
    return p_mask(f)


def p_vstripes(F, per=0.04, duty=0.3):
    def f(B):
        C = B.C; arm = C['arm'] > 0.5
        u = np.where(arm, C['aa'] * 0.06, C['th'] * 0.18)
        return ss(duty, duty - 0.1, np.abs((u / per) % 1 - 0.5) * 2)
    return p_mask(f)


def p_tie(F, per=0.035):
    """Diagonal stripes on a tie."""
    return lambda B: setattr(B, 'mask', np.maximum(B.mask, (B.slot == TIE) * inb(((B.P[:, 0] + B.P[:, 1]) / per) % 1, 0.3, 0.6, 0.05)))


def p_skirt(F, L, seed, folds=0.8, opened=True, seams=(-2.3, -1.6, -0.9, 0.9, 1.6, 2.3, np.pi)):
    return lambda B: skirt_paint(B, F, B.main, L, seed, folds, opened, seams)


def p_back(F, slotmask=True):
    """The satin back of a waistcoat."""
    return p_mask(lambda B: (B.P[:, 2] < zc(F) - 0.01) * 1.0)


# ------------------------------------------------------------------ tailored shells
def shell_top(F, hem=0.80, ease=0.018, sleeve=1.95, v=0.0, vw=0.075, open_=None, shoulder=0.010, seed=1, folds=0.6, tris=5500, fall=0.12, loose=0.7,
              waist=0.0, skirt_=0.0, flare=0.004, neck=None, field=None, arm=None):
    """Body of a tailored jacket. waist draws the cloth in at the waist; skirt_ lets it out over the hips."""
    def ex(C):
        a = ss(0.3, 0.7, C['arm'])
        e = shoulder * np.exp(-(C['ta'] / 0.3) ** 2) * ss(F.y(1.40), F.y(1.47), C['y']) + flare * ss(1.2, 2.0, C['ta']) * a
        e = e - waist * np.exp(-((C['y'] - F.y(1.10)) / 0.08) ** 2) * (1 - a) + skirt_ * ss(F.y(1.05), F.y(hem), C['y']) * (1 - a)
        return e
    ez = ease_fn(ease, (ease * 0.7 + 0.004) if arm is None else arm, extra=ex)
    g = top(F, hem, sleeve, ez, 1.0, loose, folds * 0.8, seed, 20000, field=allf(open_, field), fall=fall, v=v, vw=vw if v else None, **(neck or {'front': 0.005}))
    office.soft_shoulders(g, F, 0.008, 0.12, 0.9)
    return clear_neck(F, g).decimate(tris)


def jacket_collar(F, g, ease=0.018, slot=MAIN, **kw):
    return collar(F, g, **{'height': 0.036, 'off': ease * 0.5 + 0.016, 'flare': 0.012, 'gap': 0.7, 'fold': 0.038, 'slot': slot, **kw})


def row(g, F, ys, x=0.012, r=0.010, slot=BTN, double=0.0):
    pts = [(x * F.s, y) for y in ys] if not double else [(sg * double * F.s * (0.85 + 0.3 * (i / max(1, len(ys) - 1))), y) for i, y in enumerate(ys[::-1]) for sg in (1, -1)]
    return buttons(g, pts, r * F.s, slot) if pts else None


def v_bottom(F, v): return F.nk['c'][1] - v * F.s


# ------------------------------------------------------------------ uniforms
def service_dress(F, n, kind='uk', seed=21, folds=0.6, n_=1024, hem=0.78, ease=0.020, belt_=True, strap_=True, ribbons=True):
    """Officer's service dress tunic with shirt, tie and trousers.
    kind: uk (four pockets, Sam Browne), us (four pockets, cloth belt), navy (double-breasted reefer, cuff rings), ats (women's)."""
    s = F.s; O = Outfit(F, n, seed); v, vw = 0.17, 0.072; hw = halfw(F, 1.25); hw2 = halfw(F, 0.95)
    navy = kind == 'navy'; fem = kind == 'ats'
    g = shell_top(F, hem, ease, 1.95, v, vw, shoulder=0.012, seed=seed, folds=folds, waist=0.006 if belt_ else 0.003, skirt_=0.010, fall=0.2)
    yb = v_bottom(F, v) - 0.045 * s
    lap = lapels(F, g, 0.085 if navy else 0.072, 0.27, v, vw, 0.0, 0.8 if navy else 0.25)
    pt = [p_front(F, 0.06 * s if navy else 0.02 * s, inv_y(F, yb + 0.04))]
    if navy: pt += [p_rings(F, 3), p_pockets(F, [(hw2 / s * 0.6, 0.97, 0.15, 0.05), (-hw2 / s * 0.6, 0.97, 0.15, 0.05), (hw / s * 0.62, 1.33, 0.09, 0.015)], 0)]
    else: pt += [p_cuffs(F, 1.72, False)]
    O.add(g, *pt)
    O.add(jacket_collar(F, g, ease)); O.add(lap)
    O.add(shirt_front(F, g))
    S = surf(g)
    if navy: O.add(row(g, F, list(np.linspace(yb - 0.02, F.y(0.95), 4)), double=0.065, r=0.011))
    else:
        O.add(row(g, F, [y for y in np.linspace(yb, F.y(hem + 0.13), 4) if not (belt_ and abs(y - F.y(1.09)) < 0.04)], 0.008))
        for sg in (1, -1):
            O.add(pouch(F, g, sg * hw * 0.56, F.y(1.305), 0.115 * s, 0.135 * s, 0.008, S=S))
            O.add(pouch(F, g, sg * hw2 * 0.60, F.y(hem + 0.14), 0.15 * s, 0.17 * s, 0.016, S=S, pleat=False, point=0.15))
        O.add(epaulettes(F, g))
    if belt_: O.add(girdle(F, g, 1.09, 0.055 if kind == 'uk' else 0.05, BELT if kind == 'uk' else MAIN))
    if strap_ and kind == 'uk': O.add(cross_strap(F, g, 1.10, -1, 0.034, BELT, 0.016))
    if ribbons and not fem: O.add(box_on(g, hw * 0.56, F.y(1.305) + 0.09 * s, [0.07 * s, 0.012 * s, 0.006], ACC, r=0.002, tilt=False))
    if fem:
        sk, cl = hang_skirt(F, 0.98, 0.44, None, True, 0.014, 0.035, folds=8, famp=0.004, seed=seed, slot=LEGS, stiff=0.12, maxD=0.14)
        O.cloth = cl
        st = legs(F, 0.75, 1.97, 0.003, 0, 0.1, 0.1, 0, seed, 2200); st.set(TRIM); st.meta.update(fold=0, nohem=True)
        O.add(cut(st, F.y(0.62) - st.V[:, 1]))
        O.add(sk, p_skirt(F, F.y(0.98) - F.y(0.44), seed, 0.4, False, (-0.5, 0.5, -1.6, 1.6, np.pi)))
    else: O.add(trousers_under(F, g, top_=hem + 0.12), p_trousers(F))
    return O.done(n_, folds)


def battledress(F, n, seed=22, folds=0.9, n_=1024, armband=False, tie=False, webbing=False):
    """Waist-length battledress blouse with two breast pockets and full trousers."""
    s = F.s; O = Outfit(F, n, seed); hem = 1.0; hw = halfw(F, 1.25)
    ez = ease_fn(0.024, 0.020, extra=lambda C: 0.012 * ss(F.y(1.25), F.y(1.12), C['y']) * ss(F.y(1.0), F.y(1.08), C['y']) * (C['arm'] < 0.5) - 0.012 * ss(F.y(1.06), F.y(1.0), C['y']) * (C['arm'] < 0.5)
                 + 0.008 * ss(0.8, 1.6, C['ta']) * ss(0.3, 0.7, C['arm']) - 0.012 * ss(1.75, 1.88, C['ta']) * ss(0.3, 0.7, C['arm']))
    v = 0.10 if tie else 0.0
    g = clear_neck(F, top(F, hem, 1.95, ez, 1.0, 0.8, folds, seed, 5500, fall=0.1, front=0.005, v=v, vw=0.07 if v else None))
    O.add(g, p_front(F, 0.02 * s, 1.38 if tie else 2.0), p_yoke(F, 1.41), p_cuffs(F, 1.8, False))
    if tie:
        O.add(jacket_collar(F, g, 0.024, gap=0.6)); O.add(lapels(F, g, 0.06, 0.17, v, 0.07)); O.add(shirt_front(F, g))
    else: O.add(collar(F, g, 0.032, 0.014, 0.008, 0.05, 0.12, point=0.3, spread=0.6, thick=0.006))
    S = surf(g)
    for sg in (1, -1): O.add(pouch(F, g, sg * hw * 0.55, F.y(1.29), 0.13 * s, 0.15 * s, 0.010, S=S, point=0.0))
    O.add(epaulettes(F, g))
    O.add(girdle(F, g, hem + 0.03, 0.055, BELT if webbing else MAIN, BTN, 0.008))
    O.add([limb_over(F, g, sd, 'arm', 1.88, 0.04 * s, 0.004, MAIN) for sd in 'LR'])
    if armband: O.add(limb_over(F, g, 'L', 'arm', 0.45, 0.09 * s, 0.006, ACC, 0.004))
    tr = trousers_under(F, g, top_=hem + 0.06, ease=0.022, baggy=0.012, gaiter=True, length=1.9)
    O.add(tr, p_trousers(F, cuff=False, map_=True))
    O.add([limb_band(F, sd, 'leg', 1.80, 0.13 * s, 0.016, 0.006, 20, TRIM) for sd in 'LR'])
    return O.done(n_, folds, seams='top')


def long_coat(F, n, hem=0.40, ease=0.028, seed=23, folds=0.8, n_=1024, style='great', tris=5000, flare=0.08, scarf_=False, waist=1.08, boots=False):
    """Coats with moving skirts.
    great: double-breasted military greatcoat. over: civilian overcoat. trench: belted raincoat. lab: open white coat over a waistcoat."""
    s = F.s; O = Outfit(F, n, seed); hw = halfw(F, 1.25)
    v = {'great': 0.13, 'over': 0.17, 'trench': 0.15, 'lab': 0.16}[style]; vw = 0.08
    open_ = gapf(F, 0.06 * s, 0.085 * s, 1.45, waist) if style == 'lab' else None
    g = shell_top(F, waist, ease, 1.96, v, vw, open_, shoulder=0.012, seed=seed, folds=folds, tris=tris, fall=0.12, flare=0.008)
    level_hem(g, F, waist)
    yb = v_bottom(F, v) - 0.04 * s
    dbl = style in ('great', 'trench')
    pt = [] if open_ else [p_front(F, (0.075 if dbl else 0.02) * s, inv_y(F, yb + 0.04))]
    if style == 'great': pt.append(p_cuffs(F, 1.62, False))
    if style == 'lab': pt.append(p_pockets(F, [(0.13, 1.30, 0.09, 0.11)], 0))
    O.add(g, *pt)
    lap = {'great': 0.10, 'over': 0.09, 'trench': 0.09, 'lab': 0.065}[style]
    O.add(jacket_collar(F, g, ease, TRIM if style == 'great' else MAIN, height=0.045 if style == 'great' else 0.038, fold=0.05 if style == 'great' else 0.04, thick=0.006))
    O.add(lapels(F, g, lap, 0.25 if style == 'great' else 0.28, v, vw, 0.07 if open_ else 0.0, 0.9 if style in ('great', 'trench') else 0.3))
    if style == 'lab':
        for q, p in waistcoat_parts(F, g, seed): O.add(q, p)
    elif scarf_: O.add(scarf(F, 0.0, ACC, g), lambda B: ribbing(B, B.main, B.P[:, 0] + B.P[:, 2], 0.01))
    else: O.add(shirt_front(F, g))
    ys = list(np.linspace(yb, F.y(waist) + (0.07 if style in ('great', 'trench') else 0.03), 2 if style in ('great', 'trench') else 2))
    if dbl: O.add(row(g, F, ys, double=0.075, r=0.012))
    elif not open_: O.add(row(g, F, ys, 0.01, 0.012))
    if style in ('great', 'trench'): O.add(epaulettes(F, g, TRIM if style == 'great' else MAIN, BTN, 0.055 if style == 'great' else 0.04, style == 'great'))
    if style == 'great': O.add([limb_over(F, g, sd, 'arm', 1.78, 0.10 * s, 0.006, MAIN, 0.006) for sd in 'LR'])
    if style == 'trench': O.add([limb_over(F, g, sd, 'arm', 1.78, 0.035 * s, 0.005, MAIN) for sd in 'LR'])
    gt = 0.0
    if open_:
        tp = torso_pts(g, F); tp = tp[np.abs(tp[:, 1] - F.y(waist)) < 0.03]; gt = float(np.abs(np.arctan2(tp[:, 0], tp[:, 2])).min())
    gap = gt + 0.2 if open_ else 0.10
    L = F.y(waist) - F.y(hem)
    sk, cl = hang_skirt(F, waist, hem, g, True, ease + 0.004, flare, gap=gap, gap_top=gt if open_ else 0.004, folds=9, famp=0.010, seed=seed, cols=56, grid=(7, 16), opens=1, **({} if open_ else dict(stiff_rows=2)))
    O.cloth = cl
    if style in ('great', 'trench'):
        O.add(girdle(F, merge([g, sk]), waist + 0.005, 0.055, BELT if style == 'great' else MAIN, BTN, 0.010))
    if not open_:
        for yy in (waist - 0.09,):
            O.add(bind(row(sk, F, [F.y(yy)], 0.03, 0.012, BTN, 0.07 if dbl else 0.0), sk))
    def pk(B):
        x, y, z = B.P.T
        for sg in (1, -1):
            if style == 'lab': pocket(B, sg * 0.15 * s, F.y(waist - 0.2), 0.15 * s, 0.17 * s, B.main & (z > 0.0), 0, 0.002)
            else: pocket(B, sg * 0.14 * s, F.y(waist - 0.14), 0.16 * s, 0.06 * s, B.main & (z > 0.0), 0, 0.003)
    O.add(sk, p_skirt(F, L, seed, folds), pk)
    if boots: O.add(trousers_under(F, g, top_=0.98, ease=0.012, length=1.4, gaiter=True), p_trousers(F, cuff=False))
    else: O.add(trousers_under(F, g, top_=0.98, ease=0.012), p_trousers(F))
    return O.done(n_, folds)


def waistcoat_parts(F, outer=None, seed=25, ease=0.018, hem=0.96):
    """Shirt, tie and waistcoat, trimmed to what shows inside `outer`."""
    s = F.s; v = 0.17
    field = lambda C: C['y'] - (F.y(hem) - 0.05 * s * ss(0.10, 0.03, C['ax'] / s) * (C['z'] > zc(F)))
    w = top(F, hem - 0.06, -0.012, ease, 1.0, 0.6, 0.3, seed, 3000, field=field, fall=0.15, front=0.0, v=v, vw=0.08)
    hw = halfw(F, 1.05) / s
    pt = paints(p_front(F, 0.012), p_pockets(F, [(hw * 0.6, hem + 0.11, 0.1, 0.02), (-hw * 0.6, hem + 0.11, 0.1, 0.02), (hw * 0.6, 1.28, 0.08, 0.015)], 0))
    btn = buttons(w, [(0.0, y) for y in np.linspace(v_bottom(F, v) - 0.03, F.y(hem) + 0.04, 5)], 0.007, BTN)
    if outer is None:
        sh = shirt_body(F.name).copy(); col = shirt_collar(neck_of(F.name), sh).set(SHIRT)
        t = necktie(F, sh, inv_y(F, v_bottom(F, v) - 0.05), 0.045, off=0.005)
        cf = [office.cuff(F, sh, sd, slot=SHIRT, bslot=BTN) for sd in 'LR']
        sh = cull_under(under(sh, w, 0.006), w, 0.03); sh.set(SHIRT); sh.meta.update(fold=0.8, nohem=True)
        w.meta.update(fold=0.5, nohem=False)
        return [(sh, p_shirt(F)), (col, None), (t, None), (w, pt), (btn, None)] + [(c, None) for c in cf]
    parts = shirt_front(F, w)
    w = cull_under(under(w, outer, 0.008, 0.06), outer, 0.04, 0.1); w.set(ACC); w.meta.update(fold=0.4, nohem=False)
    return [(q, None) for q in parts] + [(w, pt), (btn, None)]


def suit(F, n, seed=26, folds=0.7, n_=1024, double=False, bow=False, check=False, waistcoat=False, lap=0.08, hem=0.80, ease=0.020, shoulder=0.014, baggy=0.004):
    """Lounge suit of the forties: broad shoulders, wide lapels, full trousers."""
    s = F.s; O = Outfit(F, n, seed); v, vw = (0.20 if double else 0.22), 0.078; hw = halfw(F, 1.0) / s
    g = shell_top(F, hem, ease, 1.95, v, vw, shoulder=shoulder, seed=seed, folds=folds, waist=0.004, skirt_=0.006, fall=0.15)
    yb = v_bottom(F, v) - 0.04 * s
    ck = p_check(F) if check else None
    O.add(g, p_front(F, (0.065 if double else 0.02) * s, inv_y(F, yb + 0.04)), p_pockets(F, [(hw * 0.62, hem + 0.17, 0.15, 0.05), (-hw * 0.62, hem + 0.17, 0.15, 0.05), (hw * 0.6, 1.33, 0.1, 0.015)], 0), ck)
    O.add(jacket_collar(F, g, ease), ck); O.add(lapels(F, g, lap, 0.31, v, vw, 0.0, 1.0 if double else 0.3), ck)
    if waistcoat:
        for q, p in waistcoat_parts(F, g, seed, 0.012): O.add(q, p)
    else: O.add(shirt_front(F, g, bow=bow, width=0.05))
    if double: O.add(row(g, F, list(np.linspace(yb, F.y(hem + 0.14), 3)), double=0.065))
    else: O.add(row(g, F, list(np.linspace(yb, F.y(hem + 0.16), 2)), 0.008))
    O.add(trousers_under(F, g, top_=hem + 0.12, baggy=baggy), p_trousers(F), ck)
    return O.done(n_, folds)


def braces(F, g, y0=1.06, slot=ACC, w=0.032):
    s = F.s; S = surf(g); a = F.J['upperArmL']; fz, bz = front_z(F, 1.3) + 0.04, back_z(F, 1.3) - 0.04; out = []
    for sg in (1, -1):
        x = sg * 0.10 * s
        out.append(strap(S, [[x, F.y(y0), fz], [x, F.y(1.25), fz], [x * 1.05, a[1] + 0.07, a[2] + 0.06], [x * 1.05, a[1] + 0.08, a[2] - 0.05], [sg * 0.01, F.y(1.30), bz], [-sg * 0.07 * s, F.y(y0), bz]], w * s, 0.006 + 0.002 * (sg > 0), 0.004, 40, slot, src=g))
    return merge(out)


def shirtsleeves(F, n, seed=27, n_=1024, outer=None, tie=False, vest=False, folds=0.9):
    """Shirt and trousers with braces, a waistcoat, or an open dressing gown over them."""
    s = F.s; O = Outfit(F, n, seed)
    if outer == 'gown':
        waist, bot, ease = 1.05, 0.38, 0.034
        ez = ease_fn(ease, ease * 0.75, extra=lambda C: 0.018 * ss(0.6, 1.9, C['ta']) * ss(0.3, 0.7, C['arm']))
        up = clear_neck(F, top(F, waist, 1.92, ez, 1.0, 0.8, 0.8, seed, 5000, field=gapf(F, 0.075 * s, 0.115 * s, 1.45, waist), fall=0.08, front=0.0))
        level_hem(up, F, waist)
        st = p_vstripes(F, 0.08, 0.18)
        O.add(up, st)
        nk = F.nk['c'][1]
        wid = lambda V: 0.075 * s * np.interp(V, [0, 0.2, 0.6, 1.0], [0.8, 1.0, 0.75, 0.4])
        O.add(front_band(F, up, wid, TRIM, 0.010, 0.009, nk - 0.02, F.y(waist) + 0.005, lift=0.009, n=20))
        O.add(collar(F, up, 0.03, 0.024, 0.012, 0.05, 0.8, thick=0.008, slot=TRIM, hug=0.4, spread=0.8))
        O.add([limb_over(F, up, sd, 'arm', 1.74, 0.08 * s, 0.006, TRIM) for sd in 'LR'])
        tp = torso_pts(up, F); tp = tp[np.abs(tp[:, 1] - F.y(waist)) < 0.03]; gt = float(np.abs(np.arctan2(tp[:, 0], tp[:, 2])).min())
        sk, cl = hang_skirt(F, waist, bot, up, True, ease, 0.06, gap=gt + 0.2, gap_top=gt, folds=9, famp=0.014, seed=seed, opens=1, grid=(7, 16))
        O.cloth = cl
        def pk(B):
            for sg in (1, -1): pocket(B, sg * 0.16 * s, F.y(waist - 0.2), 0.14 * s, 0.16 * s, B.main & (B.P[:, 2] > 0.0))
        O.add(sk, p_skirt(F, F.y(waist) - F.y(bot), seed, 1.0, True, ()), pk, st)
        sh = shirt_body(F.name, 0.0, 0.98, 0.008, 11, 3000).copy()
        col = shirt_collar(neck_of(F.name), sh, spread=0.5, gap=0.22).set(SHIRT)
        br = braces(F, sh)
        btn = buttons(sh, [(0, y) for y in np.arange(nk - 0.08, F.y(1.08), -0.09)], 0.005, BTN)
        sh = cull_under(under(sh, up, 0.008, 0.06), up, 0.05, 0.1); sh.set(SHIRT); sh.meta.update(fold=0.8, nohem=True)
        O.add(sh, p_shirt(F)); O.add(col); O.add(br); O.add(btn)
        O.add(trousers_under(F, up, top_=1.06, ease=0.014), p_trousers(F))
        return O.done(n_, folds, 0.007, 'top')
    if vest:
        parts = waistcoat_parts(F, None, seed)
        w = parts[3][0]; O.add(w, parts[3][1], p_back(F))
        for q, p in parts[:3] + parts[4:]: O.add(q, p)
        O.add(trousers_under(F, w, top_=1.03), p_trousers(F))
        return O.done(n_, folds)
    sh = shirt_body(F.name).copy(); sh.set(SHIRT); sh.meta.update(fold=1.0, nohem=True)
    O.add(sh, p_shirt(F, True)); O.add(shirt_collar(neck_of(F.name), sh).set(SHIRT))
    O.add([office.cuff(F, sh, sd, slot=SHIRT, bslot=BTN) for sd in 'LR'])
    if tie: O.add(necktie(F, sh, 1.08))
    else: O.add(buttons(sh, [(0, y) for y in np.arange(F.nk['c'][1] - 0.08, F.y(1.08), -0.09)], 0.005, BTN))
    O.add(braces(F, sh))
    O.add(trousers_under(F, None), p_trousers(F))
    return O.done(n_, folds, 0.004, 'none')


def flight_jacket(F, n, seed=28, n_=1024):
    """Leather flying jacket with a sheepskin collar, knitted cuffs and waistband."""
    s = F.s; O = Outfit(F, n, seed); hem = 0.97; ease = 0.030; hw = halfw(F, 1.15)
    ez = ease_fn(ease, ease * 0.75, extra=lambda C: -ease * 0.3 * ss(F.y(1.30), F.y(1.46), C['y']) - ease * 0.5 * ss(F.y(hem + 0.12), F.y(hem), C['y']) * (C['arm'] < 0.5)
                 + 0.010 * ss(0.8, 1.6, C['ta']) * ss(0.3, 0.7, C['arm']) - 0.016 * ss(1.72, 1.86, C['ta']) * ss(0.3, 0.7, C['arm']))
    g = clear_neck(F, top(F, hem, 1.95, ez, 1.0, 0.8, 1.1, seed, 5500, fall=0.08, front=0.005))
    O.add(g, p_zip(F, hem), p_yoke(F, 1.40), p_hem(F, hem, 0.06), p_cuffs(F, 1.78), p_mask(lambda B: ((torm(B) & (B.C['y'] < F.y(hem) + 0.06 * s)) | (armm(B) & (B.C['ta'] > 1.78))) * 1.0))
    c = collar(F, g, 0.05, 0.024, 0.016, 0.07, 0.3, thick=0.016, slot=TRIM, point=0.3, spread=0.6, hug=0.6)
    c.V = c.V + c.N * ((fbm3(c.V, 60, 2, 3) - 0.5) * 0.008)[:, None]
    O.add(c, lambda B: setattr(B, 'h', B.h + B.main * (fbm3(B.P, 150, 3, 4) - 0.5) * 0.008))
    S = surf(g)
    for sg in (1, -1): O.add(pouch(F, g, sg * hw * 0.58, F.y(hem + 0.17), 0.15 * s, 0.15 * s, 0.012, S=S, point=0.1, pleat=False))
    O.add(epaulettes(F, g))
    O.add(trousers_under(F, g, top_=hem + 0.06, ease=0.02, baggy=0.01), p_trousers(F, cuff=False))
    return O.done(n_, 1.2, 0.006, 'top')


def knitwear(F, n, seed=29, n_=512, cardigan=True, folds=1.0):
    """A worn cardigan or pullover over a shirt, with baggy trousers."""
    s = F.s; O = Outfit(F, n, seed); hem = 0.90; hw = halfw(F, 1.0) / s; v = 0.18 if cardigan else 0.12
    g = shell_top(F, hem, 0.024, 1.95, v, 0.08, shoulder=0.0, seed=seed, folds=folds, tris=4500, fall=0.08, loose=0.9, flare=0.0)
    O.add(g, p_hem(F, hem, 0.06), p_cuffs(F, 1.75), p_pockets(F, [(hw * 0.62, hem + 0.14, 0.13, 0.13), (-hw * 0.62, hem + 0.14, 0.13, 0.13)], 0) if cardigan else None, p_grime(0.15, seed))
    O.add(edge_trim(F, g, 0.028 * s, TRIM, where=lambda C: (C['arm'] < 0.3) & (C['y'] > F.y(hem) + 0.03)))
    O.add(shirt_front(F, g, tie=not cardigan))
    if cardigan: O.add(row(g, F, list(np.linspace(v_bottom(F, v) - 0.04, F.y(hem) + 0.05, 5)), 0.0, 0.009))
    O.add(trousers_under(F, g, top_=hem + 0.1, ease=0.02, baggy=0.008), p_trousers(F, cuff=False))
    return O.done(n_, folds, 0.007, 'top')


def scarf(F, ease=0.045, slot=0, over=None):
    """A knitted scarf wound round the neck, its ends hanging down the chest."""
    c = F.nk['c']; s = F.s; N = neck_of(F.name)
    A = np.linspace(0, 2 * np.pi, 48, endpoint=False); A = (A + np.pi) % (2 * np.pi) - np.pi
    b = N.base(A) - 0.006
    path = N.at(b, A, 0.024 * s)
    ring = tube(path, (0.024 + 0.003 * np.sin(A * 5)) * s, 12, closed=True, flat=1.2, up=N.up, slot=slot)
    ring.V = ring.V + ring.N * ((fbm3(ring.V, 40, 2, 5) - 0.5) * 0.008)[:, None]
    ring.W = collar_weights(F.weights(ring.V, 8), 0.3)
    S = surf(over) if over is not None else F.mS
    out = [ring]
    for x0, L, dz in ((0.04, 0.30, 0.024), (-0.035, 0.22, 0.016)):
        t = np.linspace(0, 1, 16); ys = c[1] - 0.03 - t * L * s; xs = x0 * s + np.sign(x0) * 0.02 * t
        zs = np.max([on_surface(S, np.stack([xs + d, ys], 1), 0.0)[0][:, 2] for d in (-0.04, 0, 0.04)], 0)
        zs = ndimage.gaussian_filter1d(ndimage.maximum_filter1d(zs, 5), 1.5, mode='nearest') + ease + dz
        for i in range(1, 16): zs[i] = max(zs[i], zs[i - 1] - 0.01)
        P = np.stack([xs, ys, zs], 1)
        root = path[np.argmin(np.abs(A - np.sign(x0) * 0.45))] + [0, -0.01, 0.005]
        P = lerp(root, P, ss(0.0, 0.2, t)[:, None])
        u = np.linspace(-1, 1, 7)
        q = grid(P[:, None] + u[None, :, None] * [0.034 * s, 0, 0] + (0.005 * np.cos(u * 5)[None, :, None]) * [0, 0, 1.], slot=slot)
        if fnormals(q.V, q.T)[:, 2].mean() < 0: q.flip()
        q = solidify(q, 0.008); q.W = smooth(collar_weights(F.weights(q.V)), q.A, 3); out.append(q)
    return merge(out)


def satchel(F, ease=0.05):
    """A camera bag on a strap across the body. slots: 0 leather, 1 buckle."""
    s = F.s; a = F.J['upperArmL']; hw = halfw(F, 0.98); fz, bz = front_z(F, 1.3) + 0.05, back_z(F, 1.3) - 0.05
    xs = -0.11 * s
    st = strap(F.mS, [[hw, F.y(1.02), 0.04], [0.0, F.y(1.25), fz], [xs, a[1] + 0.07, a[2] + 0.06], [xs, a[1] + 0.08, a[2] - 0.05], [0.0, F.y(1.25), bz], [hw, F.y(1.02), -0.04]], 0.03 * s, ease, 0.004, 44, 0, F=F)
    c = np.array([hw + ease + 0.03, F.y(0.95), 0.02])
    body_ = rbox(c, [0.075, 0.15, 0.19], 0.015, 2); flap = rbox(c + [0.006, 0.03, 0], [0.075, 0.10, 0.196], 0.012, 2)
    bk = rbox(c + [0.046, -0.01, 0], [0.008, 0.025, 0.03], 0.003, 1, slot=1)
    return merge([st, attach(merge([body_, flap, bk]), bone='hips')])


def cape(F, n, bot=0.30, seed=41):
    """An opera cape hanging from the shoulders, clasped at the throat. slots: 0 velvet, 1 clasp."""
    s = F.s
    sk, cl = hang_skirt(F, 1.45, bot, None, True, 0.06, 0.16, arc=(1.45, 2 * np.pi - 1.45), cols=40, rows=22, folds=8, famp=0.022, seed=seed, grid=(8, 12), follow=0.0)
    def W_(P):
        W = np.zeros((len(P), NBONE)); k = ss(F.y(1.35), F.y(1.0), P[:, 1])
        W[:, BI['upperChest']] = 1 - k; W[:, BI['hips']] = k * 0.6; W[:, BI['spine']] = k * 0.4
        return W
    # gather the top in toward the neck
    k = ss(0.08, 0.0, sk.va['gv']); c = F.nk['c']
    d = sk.V - c; d[:, 1] = 0; r = np.linalg.norm(d, axis=1)
    sk.V = sk.V - norm(d) * (np.maximum(r - 0.10 * s, 0) * k * 0.7)[:, None]; sk.V[:, 1] += 0.04 * k
    sk.W = W_(sk.V); cl['W'] = W_(cl['P'].reshape(-1, 3)).reshape(cl['W'].shape)
    cl.update(kind='cape', collide=['upperChest', 'spine', 'hips', 'thigh', 'shin'], arc=1, stiff=0.05, maxD=0.3, drag=2.5, pad=0.05)
    P, N = over_body(F, [[0, c[1] - 0.07 * s]], 0.05)
    clasp = attach(disc(P[0], N[0], 0.022, 0.008, 1, 14), bone='upperChest')
    top_ = sk.V[sk.va['gv'] < 0.01]; ends = {sg: top_[np.argmax(top_[:, 0] * sg)] for sg in (1, -1)}
    cords = [attach(tube(spline([P[0], lerp(P[0], ends[sg], 0.5) + [sg * 0.01, 0.03, 0.0], ends[sg]], 10), 0.006, 6, slot=1), bone='upperChest') for sg in (1, -1)]
    return finish(F, n, [sk, clasp] + cords, lambda B: skirt_paint(B, F, B.main, 1.1, seed, 1.0, True, ()), seed, 0.5, 512, 0.006, 'none') + (cl,)
