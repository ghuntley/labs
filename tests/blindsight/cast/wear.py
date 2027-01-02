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
        self.seam(d, 0.0014, 0.0014, 0.006, along=self.x + self.y + self.z)
        return self.fill(ss(-0.0007, 0.0007, d), col, **k)

    def line(self, d, where=1.0, **k): self.seam(d, 0.0014, 0.0014, k.get('stitch', 0.006), where, along=self.x * 0.7 + self.y + self.z * 0.6)


REF = np.linspace(0, 2.2, 200)


def box(u, v, cu, cv, hu, hv, r=0.01):
    qu, qv = np.abs(u - cu) - hu + r, np.abs(v - cv) - hv + r
    return -(np.hypot(np.maximum(qu, 0), np.maximum(qv, 0)) + np.minimum(np.maximum(qu, qv), 0) - r)


def inside(d, w=0.0008): return ss(-w, w, d)


# ------------------------------------------------------------------ parts
def hands(F, col, glove=False, paint=None):
    k = (wsum(F.W, HANDS) > 0.3) | (np.abs(F.V[:, 0]) > F.J['handL'][0] - 0.03 * F.s)
    k[mh.NB:] = False; sel = k[F.T].all(1)
    g = G(F.V, F.T[sel], F.M.TUV[sel], 0, F.W).sub(np.ones(sel.sum(), bool))
    if glove:
        g.V = g.V + g.N * 0.0025 * F.s; g.decimate(1500)
        return Piece(g, col, 'leather', 0.55, paint=paint, density=0.8)
    g.decimate(2200)
    return Piece(g, col, 'skin', 0.5, paint=paint or hand_paint(col), density=1.0)


def hand_paint(col):
    def f(c):
        import skinlib as S
        uv = c.src_uv
        pic = sample(load_img(S.mh_skin('young_caucasian_male'), size=2048), uv).astype(float)
        nail = sample(load_img(f'{mh.DATA}/textures/mpfb_fingernails.jpg', 'L', 1024), uv)
        l = lum(pic); c.shade *= np.clip(l / np.median(l), 0.7, 1.2)
        rel = pic / np.median(pic, 0); c.col = c.col * np.clip(rel / np.maximum(l / np.median(l), 0.2)[:, None], 0.8, 1.2)
        c.h += (l - np.median(l)) * 0.002
        c.fill(nail * 0.6, c.col * [1.05, 1.1, 1.12], rough=0.28)
    return f


def boots(F, col='#1d1e21', top=0.30, bulk=0.012):
    g = shell(F, lambda C: np.where(C['arm'] > 0.5, -1, F.y(top) - C['y']), ease=bulk * F.s, relax=30, loose=0.6)
    # a flatter, broader sole
    y = g.V[:, 1]; low = ss(0.05 * F.s, 0.0, y)
    g.V[:, 1] = np.maximum(y - 0.012 * F.s * low, 0.0) 
    g.V = smooth(g.V, g.A, 4)
    g = unwrap(g.decimate(1000))
    def paint(c):
        sole = c.ry < 0.035
        c.panel(0.035 - c.ry, '#141414', rough=0.8, lift=0.002)
        c.h += sole * 0.001 * (np.sin(c.z * 500) > 0)
        for yy in (top - 0.06, top - 0.13):
            c.panel(0.012 - np.abs(c.ry - yy), hexc(col) * 1.5, rough=0.6, lift=0.002)
        c.panel(box(c.C['al'], c.ry, 0, 0.07, 0.9, 0.03), hexc(col) * 0.8, rough=0.35)
        c.h += (fbm3(c.P, 60, 2, 3) - 0.5) * 0.0015
    return Piece(g, col, 'leather', 0.45, paint=paint, density=0.7)


def zip_(c, d, along, where=1.0, w=0.004):
    """A zip along d == 0: tape, teeth and a darker gap."""
    a = np.abs(d)
    c.fill(inside(w * 2.6 - a) * where, c.col * 0.8, rough=0.7, lift=0.0006)
    c.line(np.where(where > 0, a - w * 2.6, 9), stitch=0)
    t = inside(w - a, 0.0008) * where
    tooth = 0.5 + 0.5 * np.sin(along * 2 * np.pi / 0.004 + np.sign(d) * 1.5)
    c.fill(t, np.array([0.24, 0.245, 0.25]) * (0.8 + 0.4 * tooth)[:, None], rough=0.4, metal=0.6, lift=0.001)
    c.h += t * tooth * 0.0006


def suit_paint(base, dark, accent, style=0, wear=1.0):
    """Technical coverall: panelled in close tones, taped seams, zips and one small mark of colour."""
    base, dark, accent = hexc(base), hexc(dark), hexc(accent)
    mid = lerp(base, dark, 0.55); tape = dark * 0.75
    def f(c):
        C = c.C; F = c.F; arm = C['arm'] > 0.5; tor = ~arm
        ta, tl, aa, al = C['ta'], C['tl'], C['aa'], -C['al']
        x, y = c.x / F.s, c.ry; ax = np.abs(x); front = c.z > F.J['chest'][2]
        th = np.abs(C['th'])
        T = lambda d: np.where(tor, d, -1.0); A = lambda d: np.where(arm, d, -1.0)
        Fr = lambda d: np.where(tor & front, d, -1.0); Bk = lambda d: np.where(tor & ~front, d, -1.0)
        # shoulder yoke, carried onto the upper sleeve
        slope = (0.3, -0.25, 0.1)[style % 3]
        yoke = 1.385 + slope * np.minimum(ax, 0.16) + np.where(front, 0, -0.04)
        yk = np.where(arm, (0.3 - ta) * 0.28, y - yoke)
        c.panel(yk, mid, rough=0.72, lift=0.001)
        # quilted shoulder reinforcement
        q = inside(yk - 0.012) * (ax > 0.07)
        c.h -= q * 0.0012 * (np.abs(np.sin((c.z / F.s) * np.pi / 0.022)) < 0.25); c.shade *= 1 - 0.15 * q * (np.abs(np.sin((c.z / F.s) * np.pi / 0.022)) < 0.25)
        # epaulette tabs
        tab = T(box(ax, (c.z - F.J['uaL'][2]) / F.s, 0.13, 0.0, 0.045, 0.02, 0.005))
        c.panel(np.where(y > 1.4, tab, -1), dark, lift=0.002)
        c.fill(inside(np.where(y > 1.4, box(ax, (c.z - F.J['uaL'][2]) / F.s, 0.15, 0.0, 0.006, 0.016, 0.002), -1)), accent, rough=0.6)
        # stretch side panels
        hw = np.interp(y, [0.93, 1.06, 1.2, 1.36], [0.155, 0.13, 0.14, 0.155])
        sidep = T(np.minimum(ax - hw, np.minimum(y - 0.93, 1.38 - y)))
        c.panel(sidep, dark, rough=0.88)
        c.h += inside(sidep) * 0.0004 * np.sin(y * 2 * np.pi / 0.01)
        # princess seams
        c.line(np.where(tor & (y > 1.08) & (y < yoke), ax - 0.075 - (y - 1.2) * 0.12, 9))
        c.line(np.where(tor & ~front & (y > 1.08), x, 9))
        # main zip under a storm flap
        zx = x - (0.0 if style != 2 else 0.025)
        zz = (tor & front & (y > 0.86)).astype(float)
        c.panel(np.where(zz > 0, box(zx, y, 0.006, 1.2, 0.02, 0.34, 0.004), -1), base * 0.9, lift=0.0015)
        zip_(c, zx + 0.004, y, zz, 0.003)
        # chest: a zipped pocket on the left, a patch pocket on the right
        d = Fr(box(x, y, 0.095, 1.265, 0.042, 0.052, 0.008))
        c.panel(d, base * 0.95, lift=0.002)
        zip_(c, (y - 1.295) + (x - 0.095) * 0.25, x, (inside(d - 0.008) > 0.5).astype(float), 0.003)
        d = Fr(box(x, y, -0.095, 1.265, 0.042, 0.052, 0.008))
        c.panel(d, base * 0.95, lift=0.0025)
        c.panel(Fr(box(x, y, -0.095, 1.305, 0.044, 0.015, 0.005)), mid, lift=0.002)
        c.line(np.where(d > 0, x + 0.095, 9), where=y < 1.285, stitch=0)
        # name tape and a bar of colour
        c.fill(inside(Fr(box(x, y, -0.095, 1.345, 0.036, 0.011, 0.002))), tape, rough=0.9, lift=0.0012)
        bars = (np.sin(x * 2 * np.pi / 0.007) > -0.3) & (np.sin(x * 97) > -0.6)
        c.fill(inside(Fr(box(x, y, -0.095, 1.345, 0.026, 0.0035, 0.001))) * bars, '#a8a8a2')
        c.fill(inside(Fr(box(x, y, 0.095, 1.345, 0.03, 0.006, 0.002))), accent, rough=0.6, lift=0.001)
        # back panel
        c.panel(Bk(box(x, y, 0, 1.25, 0.06, 0.07, 0.015)), mid, rough=0.75, lift=0.0015)
        c.h += inside(Bk(box(x, y, 0, 1.25, 0.05, 0.06, 0.01))) * 0.001 * np.sin(y * 2 * np.pi / 0.015)
        # sleeves
        u = ta * 0.28; v = aa * 0.05
        c.panel(A(u - 1.8 * 0.28), dark, rough=0.9, lift=0.0015)
        c.h += (arm & (ta > 1.8)) * 0.0008 * np.sin(aa * 36)
        el = A(box(u, (np.abs(aa) - np.pi) * 0.05, 0.28, 0, 0.065, 0.06, 0.02))
        c.panel(el, dark, rough=0.62, lift=0.0025)
        c.h -= inside(el) * 0.0012 * (np.abs(np.sin(u * np.pi / 0.02)) < 0.2)
        c.line(np.where(arm & (ta < 1.8), v + 0.08, 9), stitch=0.006)
        c.line(np.where(arm & (ta > 0.3) & (ta < 1.8), v - 0.08, 9))
        # forearm reinforcement
        c.panel(A(box(u, v, 0.42, 0.06, 0.06, 0.035, 0.01)), lerp(base, dark, 0.3), rough=0.75, lift=0.0012)
        # mission patch on the right sleeve
        pd = A(np.where(c.x < 0, 0.03 - np.hypot(u - 0.15, v - 0.06), -1))
        c.fill(inside(pd), tape, rough=0.8, lift=0.0015); c.fill(inside(0.003 - np.abs(pd - 0.005)), accent)
        c.fill(inside(A(np.where(c.x < 0, 0.012 - np.hypot(u - 0.15, v - 0.06), -1))), accent * 0.8)
        if style % 2: c.fill(inside(A(np.where(c.x > 0, 0.008 - np.abs(u - 0.36), -1))), accent, rough=0.6)
        # legs
        leg = tor & (tl > 0.2)
        Lg = lambda d: np.where(leg, d, -1.0)
        lu, lv = tl * 0.43, al * 0.075
        c.panel(Lg(0.035 - np.abs(lv - 0.118)), dark, rough=0.85)
        kn = Lg(box(lv, lu, 0.0, 0.44, 0.065, 0.08, 0.025))
        c.panel(kn, dark, rough=0.62, lift=0.003)
        c.h -= inside(kn) * 0.0015 * (np.abs(np.sin(lu * np.pi / 0.025)) < 0.2); c.shade *= 1 - 0.2 * inside(kn) * (np.abs(np.sin(lu * np.pi / 0.025)) < 0.2)
        c.panel(Lg(box(lv, lu, 0.1, 0.2, 0.06, 0.085)), base * 0.94, lift=0.004)
        c.panel(Lg(box(lv, lu, 0.1, 0.135, 0.062, 0.022, 0.006)), mid, lift=0.002)
        c.panel(Lg(box(lv, lu, 0.02, 0.62, 0.04, 0.05)), base * 0.94, lift=0.002)
        c.line(np.where(leg, lv + 0.118, 9), stitch=0.006)
        c.line(np.where(leg, lu - 0.33, 9))
        # hip pocket zips
        zip_(c, (ax - 0.11 - (1.0 - y) * 0.5), y, (tor & front & (y > 0.9) & (y < 1.02)).astype(float), 0.003)
        # wear: faded at knees and elbows, mottled
        n1 = fbm3(c.P, 8, 3, 5) - 0.5; n2 = fbm3(c.P, 40, 2, 6) - 0.5
        rub = np.maximum(np.exp(-((tl - 1) / 0.15) ** 2) * leg, np.exp(-((ta - 1) / 0.15) ** 2) * arm)
        c.shade *= 1 + (n1 * 0.12 + n2 * 0.06 + rub * 0.08) * wear
        c.h += n2 * 0.0005
    return f


def webbing(col):
    col = hexc(col) if isinstance(col, str) else np.asarray(col)
    def f(c):
        c.h += 0.0005 * np.sin((c.x + c.y + c.z) * 2 * np.pi / 0.004)
        if 'gu' in c.g.va:
            u, v = c.get(c.g.va['gu']), c.get(c.g.va['gv'])
            e = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
            c.shade *= 0.75 + 0.25 * ss(0.0, 0.12, e)
    return f


def fitting(c0, n, size, r=0.003, up=(0, 1, 0), k=1):
    """A box seated on a surface point, facing along n."""
    z = norm(n); x = norm(np.cross(up, z)); y = np.cross(z, x)
    return rbox(c0, size, r, k, R=np.stack([x, y, z], 1))


def wrist(F, raw, out, hard, web, Ac):
    J = F.J
    w = lerp(J['faL'], J['handL'], 0.68); q = raw.V[np.abs(raw.V[:, 0] - w[0]) < 0.01]
    top_ = q[:, 1].max(); cen = np.array([w[0], (q[:, 1].max() + q[:, 1].min()) / 2, (q[:, 2].max() + q[:, 2].min()) / 2])
    ry, rz = np.ptp(q[:, 1]) / 2 + 0.004, np.ptp(q[:, 2]) / 2 + 0.004
    a = np.linspace(0, 2 * np.pi, 16, endpoint=False)
    ring = np.array([cen + np.stack([0 * a + o, np.cos(a) * ry, np.sin(a) * rz], 1) for o in (-0.015, 0.015)])
    out.append(Piece(attach(solidify(orient(grid(ring, True), cen), 0.003), bone='faL'), web, 'rubber', 0.6, density=0.6))
    hard.append(attach(rbox([w[0], top_ + 0.008, cen[2]], [0.045, 0.012, 0.036], 0.004, 1), bone='faL'))
    out.append(Piece(attach(rbox([w[0], top_ + 0.0145, cen[2]], [0.03, 0.002, 0.022], 0.0008, 1), bone='faL'), Ac * 0.6 + 0.05, 'glow', density=0.4))


def jumpsuit(F, base, dark, accent, style=0, loose=0.3, glove=None, glove_paint=None, skin='#c09880', seed=1, neck=0.042, neckP=None, kit=1):
    s = F.s; J = F.J
    field = lambda C: both(neckline(F, C, front=0.0, rise=0.01), sleeves(C, 1.97), np.where(C['leg'] > 0.3, (1.72 - C['tl']) * 0.42, 1.0))
    def ease(C):
        e = 0.008 + 0.012 * loose
        e = e + 0.010 * loose * ss(0.2, 0.8, C['tl']) + 0.004 * ss(0.3, 1.0, C['ta']) * C['arm']
        e = e - 0.006 * loose * np.exp(-((C['y'] - F.y(1.06)) / 0.03) ** 2) * (C['arm'] < 0.5)
        return e * s * (1 - 0.5 * ss(1.8, 1.97, C['ta']) * C['arm'])
    g = shell(F, field, ease=ease, relax=12, drape=0.5 + 0.4 * loose, fall=0.35 - 0.2 * loose, loose=0.3 + loose * 0.5, legs=0.6 + 0.3 * loose, leg_fall=0.12)
    g = subdivide(g); add_folds(g, F, 0.8 + loose, seed)
    raw = g.copy()
    g = unwrap(g.decimate(8000), F)
    out = [Piece(hem(g, 0.004), base, 'cloth', 0.8, paint=suit_paint(base, dark, accent, style), folds=1.2 + loose, seed=seed, density=1.25)]
    B, D, Ac = hexc(base), hexc(dark), hexc(accent)
    col = stand_collar(F, neckP, J['neck'][1] - 0.012 * s, (neck + 0.012) * s, flare=0.014, off=0.006, gap=0.05)
    def cpaint(c):
        gv = c.get(c.g.va['gv']); gu = c.get(c.g.va['gu'])
        c.h += 0.0006 * np.sin(c.C['th'] * 110)
        c.fill(inside(0.04 - np.abs(gv - 0.86), 0.02), Ac * 0.8, rough=0.6)
        c.shade *= 1 - 0.3 * np.exp(-((gv - 0.12) / 0.04) ** 2)
        c.fill(inside(0.012 - np.minimum(gu, 1 - gu), 0.004), '#55575a', rough=0.4, metal=0.7)
    out.append(Piece(col, lerp(B, D, 0.7), 'knit', 0.85, paint=cpaint, density=1.4))
    # a yoke that closes the gap between collar and shoulders
    out.append(Piece(yoke_fill(F, col, raw), lerp(B, D, 0.55), 'cloth', 0.75, density=0.6))
    S_ = surf(raw); web = D * 0.6 + 0.03
    metal, hard, soft = [], [], []
    def seat(x, y, off=0.004, d=(0, 0, -1.0)):
        p, n = on_surface(S_, np.array([[x * s, F.y(y), 0]]), off, d); return p[0], n[0]
    # belt with a buckle and loops
    tor = raw.V[np.abs(raw.V[:, 0]) < 0.25 * s]; zc = J['spine'][2]
    belt = band(F, 1.06, 0.042 * s, 0.006, 0.005, 40, extra=tor, zc=zc)
    out.append(Piece(belt, web, 'cloth', 0.75, paint=webbing(web), density=0.8))
    def on_belt(a, off=0.0):
        d = np.array([np.sin(a), 0, np.cos(a)]); o = np.array([0, F.y(1.06), zc])
        q = belt.V - o; k = (q @ d) / (np.linalg.norm(q, axis=1) + 1e-9) > 0.99
        return o + d * ((q[k] @ d).max() + off), d
    p, d = on_belt(0, 0.003)
    hard.append(attach(fitting(p, d, [0.062 * s, 0.046 * s, 0.012], 0.004), raw)); metal.append(attach(fitting(p + d * 0.006, d, [0.036 * s, 0.026 * s, 0.006], 0.002), raw))
    for a in (-2.4, -0.9, 0.9, 2.4):
        p, d = on_belt(a, 0.002); soft.append(attach(fitting(p, d, [0.016, 0.056 * s, 0.006], 0.002), raw))
    if kit:
        for a in (1.35, -1.5):
            p, d = on_belt(a, 0.014); soft.append(attach(fitting(p - [0, 0.012, 0], d, [0.07 * s, 0.085 * s, 0.03], 0.008), raw))
            hard.append(attach(fitting(p + d * 0.016 + [0, 0.005, 0], d, [0.02, 0.025, 0.005], 0.002), raw))
        # chest module with a status light
        p, n = seat(0.095, 1.24, 0.004)
        hard.append(attach(fitting(p, n, [0.046 * s, 0.032 * s, 0.012], 0.004), raw))
        metal.append(attach(fitting(p + n * 0.007 + [-0.012, 0, 0], n, [0.014, 0.02, 0.004], 0.0015), raw))
        out.append(Piece(attach(fitting(p + n * 0.0075 + [0.012, 0.006, 0], n, [0.012, 0.005, 0.003], 0.001), raw), np.minimum(Ac * 1.1 + 0.1, 1), 'glow', density=0.4))
        # wrist unit on the left forearm
        if not glove: wrist(F, raw, out, hard, web, Ac)
    # zip pull
    p, n = seat(0.0 if style != 2 else 0.025, 1.40, 0.006)
    metal.append(attach(fitting(p, n, [0.01, 0.022, 0.004], 0.0015), raw))
    out.append(Piece(merge(metal), '#8a8c8e', 'metal', 0.35, 1.0, density=0.5))
    out.append(Piece(merge(hard), '#26272a', 'hard', 0.45, 0.2, density=0.5))
    out.append(Piece(merge(soft), lerp(B, D, 0.8), 'cloth', 0.8, paint=webbing(D), density=0.6))
    out.append(boots(F))
    out.append(hands(F, glove or skin, bool(glove), glove_paint))
    return out


def yoke_fill(F, col, raw):
    s = F.s; P = col.V[col.va['gv'] < 0.01][:40]; c = P.mean(0)
    S_ = surf(raw); rows = []
    d = norm((P - c) * [1, 0, 1])
    out_ = P + d * 0.05 * s - [0, 0.03 * s, 0]
    ti, bw, _ = S_.closest(out_); q = S_.point(ti, bw) - norm(S_.interp(S_.N, ti, bw)) * 0.004
    for t in np.linspace(0, 1, 4): rows.append(lerp(P - [0, 0.004, 0], q, t) + [0, 0.006 * np.sin(np.pi * t), 0])
    g = orient(grid(np.array(rows)), c - [0, 0.1, 0])
    g.W = F.weights(g.V); return g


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
    for t in np.linspace(0, 1, 5):
        r = lerp(r0 + off + flare, r1 + off, t ** 0.7) + 0.002 * np.sin(t * np.pi)
        y = y0 + (h - drop * np.maximum(D[:, 2], 0) * 1.0 - drop * e) * t - tilt * D[:, 2] * r
        rows.append(np.stack([D[:, 0] * r, y, zc + D[:, 2] * r], 1))
    rows = np.array(rows); g = grid(rows, not gap)
    g = orient(g, np.stack([0 * g.V[:, 0], g.V[:, 1], 0 * g.V[:, 0] + zc], 1))
    g = solidify(g, thick)
    W = np.zeros((len(g.V), NBONE)); k = g.va['gv'] * 0.4; W[:, BI['neck']] = k; W[:, BI['chest2']] = 1 - k; g.W = W
    return g
