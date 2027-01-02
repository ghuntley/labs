"""Costumes: each returns a list of pieces that build.py bakes into one atlas."""
import numpy as np
from scipy import ndimage
from geo import *
from garment import *
from tailor import *

# surface kinds understood by js/gfx/cast/shade.js
KIND = dict(cloth=0, skin=1, leather=2, hard=3, metal=4, glow=5, knit=6, rubber=7, glass=8)


class Piece:
    def __init__(self, g, col='#808080', kind='cloth', rough=0.8, metal=0.0, paint=None, density=1.0, tex=None, nrm=None, folds=0.0, seed=0, occl=True, glow=0.0):
        self.g, self.col, self.kind, self.rough, self.metal, self.paint, self.density = g, hexc(col) if isinstance(col, str) else np.asarray(col, float), kind, rough, metal, paint, density
        self.tex, self.nrm, self.folds, self.seed, self.occl = tex, nrm, folds, seed, occl


class Canvas(Bake):
    def __init__(self, pc, F, n):
        super().__init__(pc.g, F, n); k = len(self.P)
        self.col = np.tile(pc.col, (k, 1)); self.rough = np.full(k, pc.rough); self.metal = np.full(k, pc.metal)
        self.x, self.y, self.z = self.P.T; self.ax = np.abs(self.x)
        self.ry = np.interp(self.y, [F.y(v) for v in REF], REF)  # height on the reference body

    def fill(self, m, col=None, rough=None, metal=None, lift=0.0):
        m = np.asarray(m, float)
        if col is not None: self.col = lerp(self.col, hexc(col) if isinstance(col, str) else np.asarray(col), m[:, None])
        if rough is not None: self.rough = lerp(self.rough, rough, m)
        if metal is not None: self.metal = lerp(self.metal, metal, m)
        if lift: self.h += m * lift
        return m

    def panel(self, d, col=None, **k):
        """d > 0 inside."""
        self.seam(d, 0.0018, 0.0012, 0.007, along=self.x + self.y + self.z)
        return self.fill(ss(-0.001, 0.001, d), col, **k)

    def line(self, d, where=1.0, **k): self.seam(d, 0.0018, 0.0012, k.get('stitch', 0.007), where, along=self.x * 0.7 + self.y + self.z * 0.6)


REF = np.linspace(0, 2.2, 200)


def box(u, v, cu, cv, hu, hv, r=0.01):
    qu, qv = np.abs(u - cu) - hu + r, np.abs(v - cv) - hv + r
    return -(np.hypot(np.maximum(qu, 0), np.maximum(qv, 0)) + np.minimum(np.maximum(qu, qv), 0) - r)


def inside(d, w=0.0015): return ss(-w, w, d)


# ------------------------------------------------------------------ parts
def hands(F, col, glove=False, paint=None):
    k = (wsum(F.W, HANDS) > 0.3) | (np.abs(F.V[:, 0]) > F.J['handL'][0] - 0.03 * F.s)
    k[mh.NB:] = False; sel = k[F.T].all(1)
    g = G(F.V, F.T[sel], F.M.TUV[sel], 0, F.W).sub(np.ones(sel.sum(), bool))
    if glove:
        g.V = g.V + g.N * 0.0025 * F.s; g.decimate(2400)
        return Piece(g, col, 'leather', 0.55, paint=paint, density=0.8)
    g.decimate(2600)
    return Piece(g, col, 'skin', 0.5, paint=paint or hand_paint(col), density=0.7)


def hand_paint(col):
    def f(c):
        import skinlib as S
        uv = c.src_uv
        pic = sample(load_img(S.mh_skin('young_caucasian_male'), size=2048), uv).astype(float)
        nail = sample(load_img(f'{mh.DATA}/textures/mpfb_fingernails.jpg', 'L', 1024), uv)
        l = lum(pic); c.shade *= np.clip(l / np.median(l), 0.75, 1.2)
        c.fill(nail * 0.5, c.col * [1.05, 1.08, 1.1], rough=0.3)
    return f


def boots(F, col='#1d1e21', top=0.30, bulk=0.012):
    g = shell(F, lambda C: np.where(C['arm'] > 0.5, -1, F.y(top) - C['y']), ease=bulk * F.s, relax=30, loose=0.6)
    # a flatter, broader sole
    y = g.V[:, 1]; low = ss(0.05 * F.s, 0.0, y)
    g.V[:, 1] = np.maximum(y - 0.012 * F.s * low, 0.0) 
    g.V = smooth(g.V, g.A, 4)
    g.decimate(1800)
    def paint(c):
        sole = c.ry < 0.035
        c.panel(0.035 - c.ry, '#141414', rough=0.8, lift=0.002)
        c.h += sole * 0.001 * (np.sin(c.z * 500) > 0)
        for yy in (top - 0.06, top - 0.13):
            c.panel(0.012 - np.abs(c.ry - yy), hexc(col) * 1.5, rough=0.6, lift=0.002)
        c.panel(box(c.C['al'], c.ry, 0, 0.07, 0.9, 0.03), hexc(col) * 0.8, rough=0.35)
        c.h += (fbm3(c.P, 60, 2, 3) - 0.5) * 0.0015
    return Piece(g, col, 'leather', 0.45, paint=paint, density=0.7)


def suit_paint(base, dark, accent, style=0, wear=1.0):
    base, dark, accent = hexc(base), hexc(dark), hexc(accent)
    def f(c):
        C = c.C; F = c.F; arm = C['arm'] > 0.5; tor = ~arm
        ta, tl, aa, al = C['ta'], C['tl'], C['aa'], -C['al']
        x, y = c.x / F.s, c.ry; ax = np.abs(x); front = c.z > F.J['chest'][2]
        fz = np.where(front, 1.0, -1.0)
        T = lambda d: np.where(tor, d, -1.0); A = lambda d: np.where(arm, d, -1.0)
        # yoke
        slope = (0.35, -0.3, 0.15)[style % 3]
        yoke = 1.37 + slope * ax
        c.panel(np.where(arm, (0.28 - ta) * 0.28, y - yoke), dark, lift=0.0008)
        c.fill(inside(np.where(arm, 0.006 - np.abs((0.28 - ta) * 0.28 - 0.012), 0.006 - np.abs(y - yoke - 0.012))), accent)
        # side panels
        sidep = T(np.minimum(ax - 0.125 + 0.02 * np.sin(y * 9), np.minimum(y - 0.95, yoke - 0.03 - y)))
        c.panel(sidep, dark * 1.25, rough=0.7)
        c.h += inside(sidep) * 0.0008 * np.sin(y * 900)
        # zip
        zx = x - (0.0 if style != 2 else 0.03 * (y - 1.2))
        zz = T(np.minimum(y - 0.86, 1.0)) * front
        zp = np.where(zz > 0, 0.014 - np.abs(zx), -1)
        c.panel(zp, base * 0.8, lift=0.0012)
        teeth_ = np.where(zz > 0, inside(0.004 - np.abs(zx)), 0)
        c.fill(teeth_, '#55575c', rough=0.4, metal=0.8, lift=0.001)
        c.h += teeth_ * 0.0006 * np.sin(y * 2200)
        # waist
        c.panel(T(0.022 - np.abs(y - 1.06)), dark * 0.8, rough=0.7, lift=0.0015)
        # chest pockets
        for sg in (1, -1):
            d = np.where(front & tor, box(x, y, sg * 0.085, 1.27, 0.045, 0.05), -1)
            c.panel(d, base * 0.93, lift=0.0025)
            c.panel(np.where(d > -0.01, box(x, y, sg * 0.085, 1.305, 0.047, 0.016, 0.006), -1), base * 1.08, lift=0.002)
        c.fill(np.where(front & tor, inside(box(x, y, 0.085, 1.345, 0.035, 0.009, 0.003)), 0), accent, rough=0.6, lift=0.001)
        # back seams
        c.line(np.where(~front & tor & (y > 1.08), x, 9))
        c.line(np.where(~front & tor, ax - 0.09 - (y - 1.2) * 0.2, 9), where=(y > 1.08) & (y < yoke))
        # sleeves
        c.panel(A((ta - 1.82) * 0.28), dark, rough=0.9, lift=0.001)
        c.h += (arm & (ta > 1.82)) * 0.0007 * np.sin(aa * 40)
        c.panel(A(box(ta * 0.28, np.abs(aa) * 0.05, 1.02 * 0.28, 0.14, 0.06, 0.06, 0.02)), dark, rough=0.6, lift=0.002)
        c.panel(A(np.where(c.x > 0, box(ta * 0.28, aa * 0.05, 0.55 * 0.28, 0.05, 0.05, 0.035), -1)), base * 0.9, lift=0.003)
        if style % 2: c.fill(inside(A(np.where(c.x < 0, 0.015 - np.abs((ta - 0.55) * 0.28), -1))), accent)
        c.line(np.where(arm, (aa + 1.57) * 0.05, 9), stitch=0)
        # legs
        leg = tor & (tl > 0.2)
        Lg = lambda d: np.where(leg, d, -1.0)
        c.panel(Lg(box(al * 0.07, tl * 0.43, 0.0, 0.44, 0.06, 0.075, 0.025)), dark, rough=0.6, lift=0.003)
        c.h += inside(Lg(box(al * 0.07, tl * 0.43, 0.0, 0.44, 0.05, 0.06, 0.02))) * 0.0012 * np.sin(tl * 0.43 * 400)
        c.panel(Lg(box(al * 0.08, tl * 0.43, 0.12, 0.2, 0.06, 0.08)), base * 0.92, lift=0.004)
        c.panel(Lg(box(al * 0.08, tl * 0.43, 0.12, 0.14, 0.062, 0.02, 0.006)), base * 1.06, lift=0.002)
        if style % 3 == 2: c.fill(inside(Lg(0.008 - np.abs(al * 0.08 - 0.2))), accent)
        c.line(np.where(leg, (al + 1.57) * 0.07, 9), stitch=0)
        # wear: faded at knees and elbows, mottled
        n1 = fbm3(c.P, 8, 3, 5) - 0.5; n2 = fbm3(c.P, 40, 2, 6) - 0.5
        rub = np.maximum(np.exp(-((tl - 1) / 0.15) ** 2) * leg, np.exp(-((ta - 1) / 0.15) ** 2) * arm)
        c.shade *= 1 + (n1 * 0.12 + n2 * 0.06 + rub * 0.08) * wear
        c.h += n2 * 0.0006
    return f


def jumpsuit(F, base, dark, accent, style=0, loose=0.3, glove=None, glove_paint=None, skin='#c09880', seed=1, neck=0.05, neckP=None):
    s = F.s
    field = lambda C: both(neckline(F, C, front=0.0, rise=0.0), sleeves(C, 1.97), np.where(C['leg'] > 0.3, (1.72 - C['tl']) * 0.42, 1.0))
    def ease(C):
        e = 0.008 + 0.012 * loose
        e = e + 0.010 * loose * ss(0.2, 0.8, C['tl']) + 0.004 * ss(0.3, 1.0, C['ta']) * C['arm']
        e = e - 0.006 * loose * np.exp(-((C['y'] - F.y(1.06)) / 0.03) ** 2) * (C['arm'] < 0.5)
        return e * s * (1 - 0.5 * ss(1.8, 1.97, C['ta']) * C['arm'])
    g = shell(F, field, ease=ease, relax=12, drape=0.5 + 0.4 * loose, fall=0.35 - 0.2 * loose, loose=0.3 + loose * 0.5, legs=0.6 + 0.3 * loose, leg_fall=0.12)
    g = subdivide(g); add_folds(g, F, 0.8 + loose, seed)
    raw = g.copy()
    g.decimate(14000)
    out = [Piece(hem(g, 0.004), base, 'cloth', 0.82, paint=suit_paint(base, dark, accent, style), folds=1.2 + loose, seed=seed)]
    col = stand_collar(F, neckP, F.J['neck'][1] - 0.012 * s, (neck + 0.012) * s, flare=0.02)
    def cpaint(c):
        gv = c.get(c.g.va['gv']); c.fill(inside(0.07 - np.abs(gv - 0.8)), accent); c.h += 0.0006 * np.sin(c.C['th'] * 90)
    out.append(Piece(col, dark, 'cloth', 0.85, paint=cpaint))
    # belt buckle and a couple of fittings
    S_ = surf(raw)
    p, n = on_surface(S_, np.array([[0, F.y(1.06), 0.3]]), 0.004)
    out.append(Piece(attach(rbox(p[0], [0.05 * s, 0.036 * s, 0.012], 0.004), raw), '#6a6c70', 'metal', 0.4, 0.9, density=0.5))
    for sg in (1, -1):
        p, n = on_surface(S_, np.array([[sg * 0.11 * s, F.y(1.06), 0.3]]), 0.012)
        out.append(Piece(attach(rbox(p[0], [0.05 * s, 0.06 * s, 0.025], 0.008, R=rot([0, 1, 0], sg * 0.5)), raw), dark, 'cloth', 0.8, density=0.6))
    out.append(boots(F))
    out.append(hands(F, glove or skin, bool(glove), glove_paint))
    return out


def stand_collar(F, P, y0, h, off=0.008, flare=0.012, gap=0.08, tilt=0.25, thick=0.005, drop=0.012, n=40):
    """A standing collar measured from the neck surface P."""
    s = F.s; q = P[(np.abs(P[:, 1] - (y0 + h * 0.5)) < 0.01 * s) & (np.abs(P[:, 0]) < 0.1 * s)]
    zc = (q[:, 2].min() + q[:, 2].max()) / 2
    T = np.linspace(gap, 2 * np.pi - gap, n) if gap else np.linspace(0, 2 * np.pi, n, endpoint=False)
    D = np.stack([np.sin(T), 0 * T, np.cos(T)], 1)
    def ring(y):
        yy = y - tilt * D[:, 2] * 0.06 * s
        Q = P[(np.abs(P[:, 0]) < 0.13 * s)]
        hh = Q[:, 1] + tilt * (Q[:, 2] - zc); k = np.abs(hh - y) < 0.012 * s; Q = Q[k]
        a = np.arctan2(Q[:, 0], Q[:, 2] - zc) % (2 * np.pi); r = np.hypot(Q[:, 0], Q[:, 2] - zc)
        R = np.array([r[np.abs((a - t + np.pi) % (2 * np.pi) - np.pi) < 0.25].max(initial=0.05 * s) for t in T])
        return ndimage.gaussian_filter1d(np.minimum(R, 0.1 * s), 1.5, mode='nearest' if gap else 'wrap'), yy
    r0, _ = ring(y0); r1, _ = ring(y0 + h)
    u = np.linspace(0, 1, n); e = ss(0.15, 0, np.minimum(u, 1 - u)) if gap else 0 * u
    rows = []
    for t in np.linspace(0, 1, 6):
        r = lerp(r0 + off + flare, r1 + off, t ** 0.7) + 0.002 * np.sin(t * np.pi)
        y = y0 + (h - drop * np.maximum(D[:, 2], 0) * 1.0 - drop * e) * t - tilt * D[:, 2] * r
        rows.append(np.stack([D[:, 0] * r, y, zc + D[:, 2] * r], 1))
    rows = np.array(rows); g = grid(rows, not gap)
    g = orient(g, np.stack([0 * g.V[:, 0], g.V[:, 1], 0 * g.V[:, 0] + zc], 1))
    g = solidify(g, thick)
    W = np.zeros((len(g.V), NBONE)); k = g.va['gv'] * 0.4; W[:, BI['neck']] = k; W[:, BI['chest2']] = 1 - k; g.W = W
    return g
