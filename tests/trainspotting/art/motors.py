"""British traffic of the late eighties and early nineties. Nose points +Z; the driver sits on the right (-X).
Each builder returns (body, wheel positions). vehicles.car(kind=...) dispatches here."""
import math
import numpy as np
from shapes import *

GLASS = ('window', '#1a2026')
BLACK = ('rubber', '#1c1c1d')
DARK = ('rubber', '#0e0e0e')


def curve(pts):
    """Smooth interpolation through (x, y) keys."""
    P = np.array(sorted(pts), float)
    def f(x):
        i = int(np.clip(np.searchsorted(P[:, 0], x) - 1, 0, len(P) - 2)); (x0, y0), (x1, y1) = P[i], P[i + 1]
        t = min(1, max(0, (x - x0) / (x1 - x0)))
        def slope(j):
            if j <= 0 or j >= len(P) - 1: return 0.
            a = (P[j, 1] - P[j - 1, 1]) / (P[j, 0] - P[j - 1, 0]); b = (P[j + 1, 1] - P[j, 1]) / (P[j + 1, 0] - P[j, 0])
            return 0. if a * b <= 0 else 2 * a * b / (a + b)
        m0, m1, h = slope(i), slope(i + 1), x1 - x0
        return (2 * t ** 3 - 3 * t ** 2 + 1) * y0 + (t ** 3 - 2 * t ** 2 + t) * h * m0 + (3 * t ** 2 - 2 * t ** 3) * y1 + (t ** 3 - t ** 2) * h * m1
    return f


def panel(m, G, mask, mats, out):
    """Splits a grid into two materials by a per-quad mask, keeping normals continuous."""
    G = np.asarray(G, float); r, c, _ = G.shape; v = G.reshape(-1, 3); t = gridtri(r, c)
    f = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); tc = v[t].mean(1)
    o = out(tc) if callable(out) else np.broadcast_to(np.asarray(out, float), tc.shape)
    if (f * o).sum() < 0: t = t[:, ::-1]
    n = vnormals(v, t); mk = np.tile(np.asarray(mask).ravel(), 2); uv = np.stack([v[:, 2] + v[:, 0], v[:, 1]], 1)
    for i, mt in enumerate(mats):
        sel = t[mk == i]
        if not len(sel): continue
        u, inv = np.unique(sel, return_inverse=True)
        with m.use(*mt): m.add(v[u], inv.reshape(-1, 3), n[u], uv[u])


class Body:
    """The lower hull of a car."""
    def __init__(s, L, W, top, clear=.2, wr=.3, zf=1.3, zr=-1.2, nose=.12, tail=.1, tuck=.1, rnd=.06, crown=.03, crease=.62, flare=0., bulge=.0, lift=.1, arch=.05):
        s.L, s.W, s.hl, s.hw = L, W, L / 2, W / 2; s.topf = curve(top); s.clear, s.wr, s.zf, s.zr = clear, wr, zf, zr
        s.nose, s.tail, s.tuck, s.rnd, s.crown, s.crease, s.flare, s.bulge, s.lift, s.arch = nose, tail, tuck, rnd, crown, crease, flare, bulge, lift, arch

    def width(s, z):
        e = s.hl - abs(z); k = s.nose if z > 0 else s.tail
        w = s.hw * (1 - k * (1 - float(sstep(0, .7, e))) ** 1.5 * .6) - s.rnd * (1 - math.sqrt(max(0, 1 - (1 - min(1, e / s.rnd)) ** 2)))
        for wz in (s.zf, s.zr): w += s.flare * math.exp(-((z - wz) / .5) ** 2)
        return w

    def top(s, z):
        e = s.hl - abs(z); return s.topf(z) - s.rnd * .8 * (1 - math.sqrt(max(0, 1 - (1 - min(1, e / s.rnd)) ** 2)))

    def sill(s, z):
        e = s.hl - abs(z); return s.clear + s.lift * (1 - float(sstep(0, .6, e)))

    def bot(s, z):
        y = s.sill(z); R = s.wr + s.arch
        for wz in (s.zf, s.zr):
            d = abs(z - wz)
            if d < R: y = max(y, s.wr + math.sqrt(R * R - d * d))
        return y

    def prof(s, z):
        """Half section from sill to centre, ignoring arches: [(x, y)]."""
        w, t, b = s.width(z), s.top(z), s.sill(z); h = t - b; cr = b + h * s.crease; sh = .03 + s.tuck * .5
        return np.array([(w - .07, b), (w - .025, b + .04), (w - .008, b + h * .3), (w + s.bulge, cr), (w - .004, cr + .03), (w - sh * .35, t - .07), (w - sh * .7, t - .02), (w - sh, t), (w * .55, t + s.crown * .8), (0, t + s.crown)])

    def x(s, z, y):
        P = s.prof(z)[:8]; return float(np.interp(y, P[:, 1], P[:, 0]))

    def y(s, z, x):
        P = s.prof(z)[7:]; return float(np.interp(abs(x), P[::-1, 0], P[::-1, 1]))

    def zs(s, n=26):
        R = s.wr + s.arch; e = [s.hl - s.rnd * k for k in (0, .15, .4, .7, 1)]
        z = list(np.linspace(-s.hl, s.hl, n)) + e + [-q for q in e]
        for wz in (s.zf, s.zr): z += [wz + R * math.cos(a) for a in np.linspace(0, PI, 13)] + [wz - R - .01, wz + R + .01]
        z = sorted(set(round(q, 3) for q in z if -s.hl - 1e-3 <= q <= s.hl + 1e-3)); out = [z[0]]
        for q in z[1:]:
            if q - out[-1] > .008: out.append(q)
        out[-1] = s.hl; return out

    def build(s, m, paint):
        zs = s.zs(); S = []
        for z in zs:
            P = s.prof(z).copy(); b = s.bot(z)
            if b > P[0, 1] + 1e-4:
                xa = s.x(z, b); P[:6, 1] = np.maximum(P[:6, 1], b + np.arange(6) * .002); P[0] = (xa - .03, b); P[1] = (xa, b + .004)
                for i in range(2, 6): P[i, 0] = min(P[i, 0], max(xa, s.x(z, P[i, 1])))
            S.append(np.c_[P, np.full(len(P), z)])
        S = np.array(S); k = S.shape[1]
        m.m(*paint)
        # the flank and the deck are shaded apart so the shoulder stays crisp
        for sg in (1, -1):
            A = S * [sg, 1, 1]
            m.sheet(A[:, :4], (sg, 0, 0)); m.sheet(A[:, 3:8], (sg, .5, 0))
        D = np.concatenate([S[:, 7:], S[:, -2:6:-1] * [-1, 1, 1]], 1)
        m.sheet(D, (0, 1, 0))
        full = np.concatenate([S, S[:, -2::-1] * [-1, 1, 1]], 1)
        for i, sg in ((0, -1), (-1, 1)): m.face(full[i], (0, 0, sg))
        # wheel wells and floor
        m.m(*DARK); R = s.wr + s.arch
        for wz in (s.zf, s.zr):
            a = np.linspace(-.1, PI + .1, 13); w = s.width(wz)
            ring = lambda x: np.stack([np.full(13, x), s.wr + (R + .01) * np.sin(a), wz + (R + .01) * np.cos(a)], 1)
            for sg in (1, -1):
                m.sheet(np.array([ring(sg * (w - .02)), ring(sg * (w - .34))]), lambda c: np.array([0, s.wr, wz]) - c * [0, 1, 1] + c * [1, 0, 0])
                m.face(ring(sg * (w - .34)), (sg, 0, 0))
        m.box(-s.hw + .36, s.clear, -s.hl + .15, s.hw - .36, s.clear + .3, s.hl - .15, bev=-1)
        for za, zb in ((-s.hl + .1, s.zr - R), (s.zr + R, s.zf - R), (s.zf + R, s.hl - .1)):
            if zb > za: m.quad((-s.hw + .1, s.clear + .02, za), (s.hw - .1, s.clear + .02, za), (s.hw - .1, s.clear + .02, zb), (-s.hw + .1, s.clear + .02, zb))

    # ---- things laid on the hull
    def flank(s, m, z0, z1, y0, y1, off=.004, n=None, k=None, lit=False, sides=(1, -1), ny=2):
        """A strip or label following the flank."""
        n = n or max(2, int(abs(z1 - z0) / .15) + 2)
        for sg in sides:
            zz = np.linspace(z1, z0, n) if sg > 0 else np.linspace(z0, z1, n)
            G = np.array([[(sg * (s.x(z, y) + off), y, z) for z in zz] for y in np.linspace(y0, y1, ny)])
            if k:
                U, V_ = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 1, ny))
                with m.use('lit' if lit else 'labels'): m.sheet(G, (sg, 0, 0), luv(k, U, V_))
            else: m.sheet(G, (sg, 0, 0))

    def deck(s, m, z0, z1, x0, x1, off=.004, n=8, nx=6):
        G = np.array([[(x, s.y(z, x) + off, z) for x in np.linspace(x0, x1, nx)] for z in np.linspace(z0, z1, n)]); m.sheet(G, (0, 1, 0))

    def seam(s, m, pts, off=.002, r=.004):
        """Shut line on both flanks through (z, y)."""
        for sg in (1, -1):
            P = []
            for (za, ya), (zb, yb) in zip(pts, pts[1:]):
                for t in np.linspace(0, 1, 6)[(1 if P else 0):]: z, y = lerp(za, zb, t), lerp(ya, yb, t); P.append((sg * (s.x(z, y) + off), y, z))
            with m.use(*DARK): m.tube(P, r, 3)

    def lidseam(s, m, z0, z1, x):
        with m.use(*DARK):
            P = [(x, z) for z in np.linspace(z0, z1, 8)] + [(q, z1) for q in np.linspace(x, -x, 9)[1:]] + [(-x, z) for z in np.linspace(z1, z0, 8)[1:]]
            m.tube([(a, s.y(z, a) + .001, z) for a, z in P], .004, 3)

    def bumper(s, m, sg, y, h=.14, d=.07, back=.4, mat=BLACK):
        z = sg * s.hl; w = s.width(z - sg * .2); pts = []
        for q in np.linspace(back, .12, 4): pts.append((s.width(z - sg * q) + d * .3, y, z - sg * q))
        we = s.width(z - sg * .12) + d * .3
        for a in np.linspace(0, H90, 5)[1:]: pts.append((we - .14 + .14 * math.cos(a), y, z - sg * .12 + sg * (.12 + d * .5) * math.sin(a)))
        pts += [(we * .4, y, z + sg * (d * .5 + .012))]
        path = pts + [(-p[0], p[1], p[2]) for p in pts[::-1]]
        m.m(*mat); sweep(m, path, rrect(d, h, min(d, h) * .3, 2))

    def wheels(s, inset_=.12): return [(sx * (s.hw - inset_), s.wr, z) for z in (s.zf, s.zr) for sx in (1, -1)]


def endface(m, sg, z, x=0, y=0):
    """Frame on the nose (sg=1) or tail (sg=-1); local +X is the viewer's right."""
    return m.at(x, y, z, ry=0 if sg > 0 else PI)


def plates(m, zf, yf, zr, yr, two=False):
    for sg, z, y, k in ((1, zf, yf, 'platef'), (-1, zr, yr, 'plater')):
        with endface(m, sg, z, 0, y):
            m.m(*DARK); bx(m, 0, -.06, -.01, .53, .12, .02); label(m, k + ('2' if two else ''), 0, 0, .002, .52, .11)


def lampbox(m, x, y, z, w, h, k='lamp', d=.06, glow=None, flip=False):
    """A lamp set into a face looking +Z."""
    m.m(*DARK); bx(m, x, y - h / 2 - .01, z - d / 2, w + .02, h + .02, d)
    label(m, k, x, y, z + .002, w, h, flip=flip)
    if glow:
        m.m('headlamp', glow); Q(m, x - w * .36, y - h * .3, x + w * .36, y + h * .3, z + .004)


def roundlamp(m, x, y, z, r, rim=('chrome', '#c8c8c8'), glow='#fff2d8', k='roundlamp'):
    with m.at(x, y, z, rx=H90):
        m.m(*rim); m.lathe([(r * 1.12, -.08), (r * 1.15, 0), (r * 1.05, .02), (r, .01)], 16)
    disc(m, x, y, z + .012, r, 16, k)
    if glow: m.m('headlamp', glow); disc(m, x, y, z + .015, r * .55, 10)


class Cabin:
    """Greenhouse: zf/zr at the belt, tf/tr at the roof."""
    def __init__(s, B, zf, zr, tf, tr, H, inset_=.07, lean=.16, bow=.08, crown=.04, rbow=.04, base=None):
        s.B, s.zf, s.zr, s.tf, s.tr, s.H, s.bow, s.crown, s.rbow, s.lean = B, zf, zr, tf, tr, H, bow, crown, rbow, lean
        s.w = B.prof((zf + zr) / 2)[7, 0] - inset_ + .03; s.base = base

    def y0(s, z): return (s.base if s.base is not None else s.B.top(z)) - .01

    def pt(s, u, v, sg=1, off=0.):
        """u 0 (rear) .. 1 (front) along the side, v 0..1 up."""
        z = lerp(lerp(s.zr, s.zf, u), lerp(s.tr, s.tf, u), v); y = lerp(s.y0(lerp(s.zr, s.zf, u)), s.H, v)
        x = s.w - s.lean * v + .015 * math.sin(v * PI) + off
        return (sg * x, y, z)

    def at_z(s, z, v):
        return (z - lerp(s.zr, s.tr, v)) / (lerp(s.zf, s.tf, v) - lerp(s.zr, s.tr, v))

    def screen(s, a, v, front=True, off=0.):
        """a -1..1 across."""
        x, y, z = s.pt(1 if front else 0, v); b = (s.bow if front else s.rbow) * (1 - a * a) * (1 if front else -1)
        return (a * x, y + s.crown * (1 - a * a) * v, z + b + (off if front else -off))

    def build(s, m, paint, wins, glass=GLASS, trim=BLACK, rear=True, front=(.06, .95), back=(.08, .93)):
        """wins: [(z0, z1)] of side glass measured at mid height; None ends run to the pillars."""
        # side: columns in u
        spans = []
        for z0, z1 in wins:
            u0 = .04 if z0 is None else s.at_z(z0, .5); u1 = .965 if z1 is None else s.at_z(z1, .5)
            # keep pillars upright-ish: blend between constant u and constant z
            spans.append((u0, u1, z0, z1))
        vs = [0, .06, .1, .5, .88, .93, 1.]
        def U(sp, end, v):
            u, z = (sp[0], sp[2]) if end == 0 else (sp[1], sp[3])
            return u if z is None else lerp(u, s.at_z(z, v), .75)
        cols = [lambda v: 0.]
        kinds = []
        for sp in sorted(spans):
            cols.append(lambda v, sp=sp: U(sp, 0, v)); kinds.append(0)
            cols.append(lambda v, sp=sp: (U(sp, 0, v) + U(sp, 1, v)) / 2); kinds.append(1)
            cols.append(lambda v, sp=sp: U(sp, 1, v)); kinds.append(1)
        cols.append(lambda v: 1.); kinds.append(0)
        mask = np.array([[k if 2 <= j <= 3 else 0 for k in kinds] for j in range(len(vs) - 1)])
        for sg in (1, -1):
            G = np.array([[s.pt(c(v), v, sg) for c in cols] for v in vs])
            panel(m, G, mask, [paint, glass], (sg, 0, 0))
            if trim:
                with m.use(*trim):
                    for sp in spans:
                        ring = [s.pt(U(sp, 0, .1), .1, sg, .004), s.pt(U(sp, 1, .1), .1, sg, .004), s.pt(U(sp, 1, .88), .88, sg, .004), s.pt(U(sp, 0, .88), .88, sg, .004)]
                        m.tube(ring + ring[:1], .011, 4)
        A = np.r_[-1, -.93, np.linspace(-.8, .8, 7), .93, 1]
        for fr, (v0, v1), on in ((True, front, True), (False, back, rear)):
            vv = [0, v0, (v0 + v1) / 2, v1, 1.]
            G = np.array([[s.screen(a, v, fr) for a in A] for v in vv]); mk = np.zeros((4, len(A) - 1), int)
            if on: mk[1:3, 1:-1] = 1
            panel(m, G, mk, [paint, glass], (0, .5, 1 if fr else -1))
        # roof
        m.m(*paint); R = []
        for t in np.linspace(0, 1, 7):
            R.append([tuple(np.add(np.multiply(s.screen(a, 1, False), 1 - t), np.multiply(s.screen(a, 1, True), t))) for a in A])
        R = np.array(R); R[..., 1] += .015 * np.sin(np.linspace(0, PI, 7))[:, None]
        m.sheet(R, (0, 1, 0))
        # wipers
        m.m(*DARK)
        for a in (-.75, .05): m.tube([s.screen(a, .08, True, .012), s.screen(a + .35, .16, True, .015), s.screen(a + .7, .2, True, .012)], .008, 4)

    def roofy(s, x=0): return s.H + s.crown * (1 - (x / (s.w - s.lean)) ** 2) + .012


def mirrors(m, C, paint, z=None):
    z = C.zf - .22 if z is None else z
    for sg in (1, -1):
        x, y, _ = C.pt(C.at_z(z, .1), .1, sg)
        m.m(*DARK); m.beam((x, y, z), (x + sg * .1, y + .03, z), .04)
        m.m(*paint); rc(m, x + sg * .16, y - .01, z, .16, .1, .07, .025)
        with m.at(x + sg * .16, y + .04, z - .037, ry=PI): m.m('chrome', '#a0a8b0'); Q(m, -.065, -.035, .065, .035)


def handles(m, B, zs, y, mat=BLACK):
    m.m(*mat)
    for z in zs:
        for sg in (1, -1): x = B.x(z, y); m.box(sg * (x - .005), y - .015, z - .07, sg * (x + .015), y + .015, z + .07, bev=-1)


def finish(m, dirt=.35):
    grime(m, dirt * .6, .6, (.6, .55, .48), mats=('carpaint',))
    return m


def motor(L=4.0, W=1.66, H=1.38, belt=.9, hood=1.05, boot=.3, rake=.62, rear=.5, paint='#a01c18', wr=.29, wb=None, doors=4, drop=.14, rnd=.06, lean=.17,
          bump=BLACK, stripe=None, spoiler=False, two=False, cpil=.0, trim=BLACK, rails=False, extra=None, fog=False, nose=.14, tail=.1, over=0., glass=GLASS, flare=0.):
    """A family car: hatchback, saloon or estate."""
    m = Mesh(); P = ('carpaint', paint); hl = L / 2; wb = wb or L * .62; zf, zr = wb / 2 + .04 + over, -wb / 2 + .04 + over
    cf, cr = hl - hood, -hl + boot
    B = Body(L, W, [(-hl, belt - .03), (cr, belt + .01), (cf, belt - .03), (hl, belt - drop)], .19, wr, zf, zr, nose, tail, rnd=rnd, flare=flare)
    B.build(m, P)
    tf, tr = cf - rake, cr + rear
    C = Cabin(B, cf, cr, tf, tr, H - .04, lean=lean)
    zm = (tf + tr) / 2 + (.12 if doors == 4 else -.12)
    if boot < .3 and rear < .35: wins = [(cr + .12, zr + .25), (zr + .33, zm - .05), (zm + .05, None)]
    elif doors == 4: wins = [(max(cr + .1, tr - .05) + cpil * .3 if cpil else None, zm - .05), (zm + .05, None)]
    else: wins = [(tr + .02 + cpil, zm - .05), (zm + .05, None)]
    C.build(m, P, wins, glass, trim)
    # doors
    lo, hi = B.clear + .07, belt - .06
    B.seam(m, [(cf - .06, hi), (cf - .04, lo), (zm, lo), (zm, hi)])
    hz = [zm + .14]
    if doors == 4:
        zd = max(zr + wr + .1, cr + .15); B.seam(m, [(zm, lo), (zd, lo), (zd - .02, .62), (zd - .12, hi)]); hz.append(zd + .06)
    handles(m, B, hz, belt - .13)
    B.lidseam(m, cf + .08, hl - .1, B.hw - .16)
    if boot > .5: B.lidseam(m, cr - .06, -hl + .1, B.hw - .16)
    m.m(*BLACK); B.flank(m, zr + wr + .1, zf - wr - .1, .5, .545, .008)
    if stripe: m.m('carpaint', stripe); B.flank(m, -hl + .08, hl - .08, belt - .3, belt - .2, .004, 40)
    mirrors(m, C, P if rnd > .08 else BLACK)
    # ends
    yb = .4
    for sg in (1, -1): B.bumper(m, sg, yb, .15, .08, .35, bump)
    plates(m, hl + .085, yb, -hl - .006, max(belt - .2, yb + .15), two)
    yt = B.top(hl - .06); we = B.width(hl - .03); ly = (yt + yb + .08) / 2; lh = min(.15, yt - yb - .12)
    with endface(m, 1, hl + .004):
        lw = we * .5
        for sx in (1, -1):
            lampbox(m, sx * (we - lw / 2 - .02), ly, 0, lw, lh, glow='#fff2d8')
            m.m('carpaint', '#d87a10'); bx(m, sx * (we - .03), ly - lh / 2, -.1, .05, lh, .1)
            if fog: roundlamp(m, sx * we * .6, yb - .13, -.02, .045, BLACK, None)
        gw = 2 * (we - lw - .05); label(m, 'grille', 0, ly, .004, gw, lh)
        m.m(*DARK); Q(m, -we * .5, B.sill(hl) + .01, we * .5, yb - .09, .0)
    yr = B.top(-hl + .06); wr_ = B.width(-hl + .03)
    with endface(m, -1, -hl - .004):
        th = min(.16, yr - yb - .14); ty = yr - .05 - th / 2
        tw = min(.34, wr_ - .3)
        for sx in (1, -1): lampbox(m, sx * (wr_ - tw / 2 - .02), ty, 0, tw, th, 'tail', glow='#c01008', flip=sx < 0)
        m.m(*DARK); Q(m, -wr_ + .37, ty + th / 2 - .03, wr_ - .37, ty + th / 2, 0)
    m.m('chrome', '#8a8a8a'); m.rod((B.hw * .55, .24, -hl + .4), (B.hw * .55, .24, -hl - .05), .025, 8)
    if boot < .5:
        m.m(*DARK); m.tube([C.screen(0, .12, False, .012), C.screen(.5, .3, False, .012)], .008, 4)
    if spoiler:
        m.m(*P); y = C.H
        with m.at(0, y, tr - .02, rx=-.12): rc(m, 0, -.03, -.08, 2 * (C.w - lean) + .02, .04, .2, .015)
    if rails:
        m.m(*BLACK)
        for sx in (1, -1):
            x = sx * (C.w - lean - .08); m.tube([(x, C.H, tr + .1), (x, C.H + .07, tr + .2), (x, C.H + .07, tf - .2), (x, C.H, tf - .1)], .015, 5)
    m.m(*DARK); m.rod((.25, C.H, tf - .25), (.25, C.H + .25, tf - .45), .004, 3, .002)
    if extra: extra(m, B, C, P)
    return finish(m), B.wheels()


def _police(m, B, C, P):
    m.m('carpaint', '#e8501a'); B.flank(m, -B.hl + .1, B.hl - .1, .56, .72, .005, 48)
    m.m('carpaint', '#f0c020'); B.flank(m, -B.hl + .1, B.hl - .1, .72, .75, .005, 48)
    B.flank(m, -.1, .5, .575, .705, .009, 6, 'police')
    m.m('carpaint', '#e8501a'); B.deck(m, C.zf + .25, B.hl - .2, -.5, .5, .004)
    z = (C.tf + C.tr) / 2 + .1; y = C.roofy() - .01
    m.m(*BLACK); rc(m, 0, y, z, 1.15, .05, .26, .015)
    for sx in (1, -1):
        m.m('beacon', '#2050ff'); rc(m, sx * .4, y + .04, z, .34, .12, .24, .04, 2)
    m.m('carpaint', '#1c48c8'); rc(m, 0, y + .04, z, .46, .12, .22, .01)
    for sg in (1, -1):
        with endface(m, sg, z + sg * .112, 0, y + .1): label(m, 'policebox', 0, 0, 0, .42, .1, lit=True)
        m.m('beacon', '#2050ff'); bx(m, sg * .16, B.top(B.hl - .06) - .12, B.hl + .012, .1, .04, .01)


def cab(L=4.58, W=1.74, wr=.33, paint='#0d0e11'):
    """The London black cab."""
    m = Mesh(); P = ('carpaint', paint); CH = ('chrome', '#c8c8c8'); hl = L / 2; zf, zr = 1.45, -1.36
    B = Body(L, W, [(-hl, .9), (-1.9, 1.02), (-1.2, 1.04), (.9, 1.03), (1.7, .97), (hl, .84)], .2, wr, zf, zr, nose=.34, tail=.26, rnd=.2, tuck=.2, crown=.07, crease=.55, flare=.03, bulge=.015, lift=.16)
    B.build(m, P)
    # raised bonnet between the wings
    zs = np.linspace(.95, hl - .06, 12); rings = []
    for z in zs:
        t = (z - .95) / (hl - 1.01); w = lerp(.58, .34, t); y = B.top(z); h = lerp(.04, .13, t) * (1 - float(sstep(.8, 1, t)) * .7)
        rings.append([(w * a, y - .03 + (h + .03) * b + .02 * (1 - a * a), z) for a, b in ((1, 0), (.97, .5), (.88, .9), (.6, 1), (0, 1.05), (-.6, 1), (-.88, .9), (-.97, .5), (-1, 0))])
    m.m(*P); skin(m, rings, closed=False, out=(0, 1, 0))
    C = Cabin(B, 1.0, -1.9, .72, -1.45, 1.70, inset_=.05, lean=.14, bow=.08, crown=.09, rbow=.08)
    C.build(m, P, [(-1.62, -1.2), (-1.12, -.2), (-.1, None)], trim=CH, back=(.3, .9))
    lo = B.clear + .08
    B.seam(m, [(.95, .98), (.93, lo), (-.15, lo), (-.15, .98)]); B.seam(m, [(-.15, lo), (-.95, lo), (-.98, .7), (-1.16, .98)])
    handles(m, B, [0, -.95], .9, CH)
    m.m(*CH); B.flank(m, -hl + .2, hl - .25, .8, .815, .006, 40)
    mirrors(m, C, CH, .85)
    for sg in (1, -1): B.bumper(m, sg, .42, .13, .08, .4, CH)
    m.m(*CH)
    for sx in (-.4, .4):
        for sg in (1, -1): rc(m, sx, .36, sg * (hl + .07), .07, .2, .07, .02)
    plates(m, hl + .09, .42, -hl - .01, .66)
    with endface(m, 1, hl + .01):
        g = roundpoly([(-.27, .52), (.27, .52), (.25, .88), (0, .95), (-.25, .88)], .07)
        m.m(*CH); slabz(m, g, -.1, .02, .015)
        m.m(*DARK); m.face([(x, y, .022) for x, y in inset(g, .035)], (0, 0, 1))
        m.m(*CH)
        for i in range(-5, 6): bx(m, i * .04, .56, .025, .014, .28 + .04 * (1 - abs(i) / 5), .012)
        for sx in (1, -1):
            roundlamp(m, sx * .54, .72, -.05, .1)
            m.m('carpaint', '#e07a10'); m.ball(sx * .56, .56, -.03, .04, 8, sz=.5)
    with endface(m, -1, -hl - .005):
        for sx in (1, -1):
            m.m(*CH); rc(m, sx * .6, .58, -.06, .13, .3, .1, .03)
            m.m('headlamp', '#c01008'); rc(m, sx * .6, .6, -.012, .1, .17, .02, .01)
            m.m('carpaint', '#e07a10'); rc(m, sx * .6, .78, -.012, .1, .08, .02, .01)
        m.m(*CH); bx(m, 0, .76, 0, .3, .03, .03)
    # roof sign
    y = C.roofy() - .02; z = .5
    m.m('carpaint', '#e8a010'); slabz(m, roundpoly([(-.2, y), (.2, y), (.17, y + .15), (-.17, y + .15)], .03), z - .06, z + .06, .015)
    with endface(m, 1, z + .063, 0, y + .08): label(m, 'taxi', 0, 0, 0, .3, .1, lit=True)
    with endface(m, -1, z - .063, 0, y + .08): label(m, 'taxi', 0, 0, 0, .3, .1, lit=True)
    return finish(m, .25), B.wheels()


def hull(m, L, W, y0, y1, bands, r=.2, rf=None, rb=None, roof=.15, arches=(), wr=.5, nose=0., z0=None, z1=None, step=1., dome=.05, roofc=None, bottom=True, n=4):
    """A tall box body (bus, van) painted in horizontal bands: [(y_top, colour)] from the bottom up.
    Wheel arches are cut into the flanks below the top of the first band."""
    z0 = -L / 2 if z0 is None else z0; z1 = L / 2 if z1 is None else z1; rf = rf or r; rb = rb or r; hw = W / 2
    ys = [y0] + [b[0] for b in bands[:-1]] + [y1 - roof]
    use = lambda c: m.m(*(c if isinstance(c, tuple) else ('carpaint', c)))
    def outline(y, d=0.):
        k = (y - y0) / (y1 - y0); f = z1 - nose * k - d; b = z0 + d; w = hw - d
        a, c = max(rf - d, .02), max(rb - d, .02)
        pts = [(0, b)] + [(w - c + c * math.cos(t), b + c + c * math.sin(t)) for t in np.linspace(-H90, 0, n + 1)]
        pts += [(w, min(max(q, b + c), f - a)) for q in np.linspace(z0 + rb, z1 - rf, max(2, int((z1 - z0) / step)))[1:-1]]
        pts += [(w - a + a * math.cos(t), f - a + a * math.sin(t)) for t in np.linspace(0, H90, n + 1)] + [(0, f)]
        return np.array(pts + [(-x, z) for x, z in pts[-2:0:-1]])
    ring = lambda y, d=0.: (lambda o: np.stack([o[:, 0], np.full(len(o), y), o[:, 1]], 1))(outline(y, d))
    R_ = wr + .07; cut = ys[1] if arches else y0
    for i, ((ya, yb), (_, c)) in enumerate(zip(zip(ys, ys[1:]), bands)):
        use(c); mid = [ya, (ya + yb) / 2, yb] if yb - ya > .5 else [ya, yb]
        if i == 0 and arches:
            # ends only; the flanks are cut round the wheels
            O = np.array([ring(y) for y in mid]); N = O.shape[1]; q = n + 2
            skin(m, np.concatenate([O[:, N - q + 1:], O[:, :q]], 1), closed=False, out=(0, 0, -1))
            skin(m, O[:, N // 2 - q + 1:N // 2 + q], closed=False, out=(0, 0, 1))
            za, zb = z0 + rb, z1 - rf; edge = [(za, y0)]
            for wz in sorted(arches):
                a0 = math.asin(max(-1, min(1, (y0 - wr) / R_)))
                edge += [(wz - R_ * math.cos(t), max(y0, wr + R_ * math.sin(t))) for t in np.linspace(a0, PI - a0, 15)]
            edge.append((zb, y0))
            for sg in (1, -1):
                G = np.array([[(sg * hw, y, z) for z, y in edge], [(sg * hw, yb, z) for z, y in edge]]); m.sheet(G, (sg, 0, 0))
            continue
        skin(m, [ring(y) for y in mid])
    m.m('carpaint', roofc or (bands[-1][1] if isinstance(bands[-1][1], str) else '#888888'))
    yt = y1 - roof; zc = (z0 + z1) / 2; R = [ring(yt + roof * math.sin(a), roof * (1 - math.cos(a))) for a in np.linspace(0, H90, 5)]
    skin(m, R, out=lambda c: (c - [0, 0, zc]) * [1, 0, .2] + [0, 1, 0])
    top = R[-1]
    inner = top.copy(); inner[:, 0] *= .5; inner[:, 2] = zc + (inner[:, 2] - zc) * .9; inner[:, 1] += dome
    core = top.copy(); core[:, 0] = 0; core[:, 2] = zc + (core[:, 2] - zc) * .8; core[:, 1] += dome * 1.2
    skin(m, [top, inner, core], out=(0, 1, 0))
    m.m(*DARK)
    if bottom: m.face(ring(cut if arches else y0), (0, -1, 0))
    for wz in arches:
        a0 = math.asin(max(-1, min(1, (y0 - wr) / R_))); T = np.linspace(a0, PI - a0, 15)
        for sg in (1, -1):
            arc_ = lambda x, e=0.: np.array([(sg * x, max(y0, wr + (R_ + e) * math.sin(t)), wz - (R_ + e) * math.cos(t)) for t in T])
            m.m(*DARK); m.sheet(np.array([arc_(hw), arc_(hw - .5)]), lambda c: (np.array([0, wr, wz]) - c) * [0, 1, 1]); m.face(arc_(hw - .5), (sg, 0, 0))
            m.m(*BLACK); m.tube(arc_(hw, .01), .022, 4)
    if arches: m.m(*DARK); m.box(-hw + .5, y0, z0 + .3, hw - .5, cut, z1 - .3, bev=-1, skip='t')


def wrapglass(m, W, z, r, y0, y1, k='cabwin', sg=1, turn=1.2, split=True, tint=None, off=.012):
    """Glazing that runs across an end and round its corners."""
    hw = W / 2; c = hw - r
    def path(o):
        P = [(c + (r + o) * math.sin(t), z - sg * (r - (r + o) * math.cos(t))) for t in np.linspace(turn, 0, 6)]
        P += [(x, z + sg * o) for x in np.linspace(c, -c, 7)[1:-1]]
        return P + [(-x, q) for x, q in P[:6][::-1]]
    P = path(.006); m.m(*BLACK); m.sheet(np.array([[(x, y, q) for x, q in P] for y in (y0 - .04, y1 + .04)]), (0, 0, sg))
    P = path(off); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; U = d / d[-1]
    if sg > 0: U = 1 - U
    G = np.array([[(x, y, q) for x, q in P] for y in (y0, y1)])
    with m.use('labels', tint): m.sheet(G, (0, 0, sg), luv(k, np.array([U, U]), np.array([U * 0, U * 0 + 1])))
    if split:
        m.m(*BLACK)
        with endface(m, sg, z + sg * (off + .006)): Q(m, -.025, y0, .025, y1)


def window(m, x0, y0, x1, y1, z=0., r=.08, k=None, frame=BLACK, fw=.035, bar=None, tint=None, lit=False):
    """A framed pane on a flat face looking +Z."""
    w, h, cx, cy = x1 - x0, y1 - y0, (x0 + x1) / 2, (y0 + y1) / 2
    if frame:
        with m.use(*frame): m.face([(x, y, z + .006) for x, y in rrect(w + 2 * fw, h + 2 * fw, r + fw, 3, cx, cy)], (0, 0, 1))
    O = rrect(w, h, r, 3, cx, cy); P = np.c_[O, np.full(len(O), z + .012)]
    if k:
        with m.use('lit' if lit else 'labels', tint): m.face(P, (0, 0, 1), luv(k, (O[:, 0] - x0) / w, (O[:, 1] - y0) / h))
    else:
        with m.use(*GLASS): m.face(P, (0, 0, 1))
    if bar:
        with m.use(*(frame or BLACK)): Q(m, x0, y0 + h * bar - .015, x1, y0 + h * bar + .015, z + .018)


def flankwin(m, sg, hw, z0, z1, y0, y1, **k):
    """Window on a flank between z0 and z1."""
    with side(m, sg, hw):
        a, b = sorted((-sg * z0, -sg * z1)); window(m, a, y0, b, y1, **k)


def flanklabel(m, sg, hw, z, y, w, h=None, k='', **kw):
    with side(m, sg, hw + .008, y, z): label(m, k, 0, 0, 0, w, h, **kw)


def flankq(m, sg, hw, z0, z1, y0, y1, off=.006):
    with side(m, sg, hw + off):
        a, b = sorted((-sg * z0, -sg * z1)); Q(m, a, y0, b, y1)


def bigmirror(m, hw, y, z):
    for sg in (1, -1):
        m.m(*BLACK); pipe(m, [(sg * (hw - .1), y + .3, z - .1), (sg * (hw + .15), y + .35, z + .1), (sg * (hw + .2), y + .2, z + .15)], .015, 5)
        rc(m, sg * (hw + .2), y - .15, z + .15, .16, .36, .06, .02)


def ambulance(L=5.6, W=2.1, wr=.36):
    m = Mesh(); WH = '#e8e8e4'; P = ('carpaint', WH); hl = L / 2; zf, zr = 1.85, -1.5; OR = '#e8541a'
    # box body
    zb = 1.05
    hull(m, L, W, .5, 2.75, [(1.0, WH), (1.22, OR), (1.26, WH), (1.3, OR), (9, WH)], r=.12, roof=.14, z0=-hl, z1=zb, arches=(zr,), wr=wr)
    hw = W / 2
    # cab
    B = Body(2.3, W - .12, [(-1.15, 1.2), (.4, 1.18), (1.15, 1.02)], .36, wr, zf - (hl - 1.15), -9, nose=.12, rnd=.1, lift=.05)
    with m.at(0, 0, hl - 1.15):
        _build_front(m, B, P)
        C = Cabin(B, .45, -1.1, -.05, -1.1, 2.12, inset_=.05, lean=.1, crown=.03)
        C.build(m, P, [(-.85, None)], rear=False)
        B.seam(m, [(.4, 1.15), (.38, .85), (.0, .45), (-.9, .45), (-.9, 1.15)]); handles(m, B, [-.75], 1.05)
        m.m('carpaint', OR); B.flank(m, -1.15, 1.0, 1.0, 1.1, .005, 16)
        B.bumper(m, 1, .5, .18, .1, .3); mirrors(m, C, BLACK)
        with endface(m, 1, 1.155):
            label(m, 'grille', 0, .76, .004, .8, .2)
            for sx in (1, -1): lampbox(m, sx * .66, .76, 0, .36, .17, glow='#fff2d8'); m.m('beacon', '#2050ff'); bx(m, sx * .25, .74, .01, .14, .06, .02)
    plates(m, hl + .11, .5, -hl - .01, .62)
    for sg in (1, -1):
        flanklabel(m, sg, hw, -1.0, 1.47, 2.4, .3, 'ambulance')
        flanklabel(m, sg, hw, .55, 1.95, .5, .5, 'star')
        flankwin(m, sg, hw, -2.3, -1.3, 1.75, 2.3, k=None); flankwin(m, sg, hw, -1.1, -.1, 1.75, 2.3)
        m.m(*DARK)
        for z in (.1, .98): flankq(m, sg, hw, z, z + .012, .55, 2.45)
        flankq(m, sg, hw, .1, .99, 2.45, 2.462)
        m.m('beacon', '#2050ff'); rc(m, sg * (hw - .02), 2.45, -hl + .25, .08, .12, .25, .02); rc(m, sg * (hw - .02), 2.45, zb - .25, .08, .12, .25, .02)
        m.m(*BLACK); bx(m, sg * (hw - .05), .3, .2, .2, .05, 1.2)
    with endface(m, 1, zb + .004):
        label(m, 'ambulancem', 0, 2.4, .006, 1.5, .22)
        for sx in (1, -1): m.m('beacon', '#2050ff'); rc(m, sx * .8, 2.5, .03, .22, .12, .08, .02)
    with endface(m, -1, -hl - .004):
        label(m, 'chevron', 0, 1.05, .006, 1.8, .6)
        for sx in (1, -1):
            window(m, sx * .45 - .32, 1.6, sx * .45 + .32, 2.25)
            lampbox(m, sx * .95, .85, .0, .1, .4, 'tail', glow='#c01008')
            m.m('beacon', '#2050ff'); rc(m, sx * .75, 2.45, .03, .25, .12, .08, .02)
        m.m(*DARK); Q(m, -.008, .55, .008, 2.5, .012); Q(m, -.9, 2.4, .9, 2.412, .012)
        for sx in (-.9, .9): Q(m, sx - .006, .55, sx + .006, 2.4, .012)
        m.m(*BLACK); bx(m, -.08, 1.4, .01, .04, .14, .03); bx(m, 0, .36, .1, 1.6, .06, .25)
    m.m(*P); rc(m, 0, 2.75, -.8, .8, .14, 1.0, .05)
    m.m(*DARK); m.box(-.7, .3, -hl + .3, .7, .55, hl - .4, bev=-1)
    return finish(m, .3), [(sx * (hw - .15), wr, z) for z in (zf, zr) for sx in (1, -1)]


def _build_front(m, B, P):
    B.zr = B.zf  # one axle only
    B.build(m, P)


def buslamps(m, hl, y, w):
    with endface(m, 1, hl + .005):
        for sx in (1, -1):
            lampbox(m, sx * w, y, .0, .36, .16, glow='#fff2d8'); m.m('carpaint', '#e07a10'); bx(m, sx * (w + .24), y - .07, -.01, .08, .14, .03)
    with endface(m, -1, -hl - .005):
        for sx in (1, -1):
            lampbox(m, sx * w, y + .1, 0, .16, .36, 'tail'); m.m('headlamp', '#c01008'); Q(m, sx * w - .06, y + .12, sx * w + .06, y + .26, .005)


def wipers(m, z, y, w=.9):
    m.m(*DARK)
    for sx in (-.5, .4): m.beam((sx * w, y, z + .03), (sx * w + .35, y + .45, z + .03), .02)


def bus(L=9.6, W=2.5, wr=.5):
    """Edinburgh double-decker in madder and white."""
    m = Mesh(); hl, hw = L / 2, W / 2; R, WH = '#7a1c26', '#e6e0d2'; zf, zr = 2.3, -2.6
    hull(m, L, W, .35, 4.35, [(1.15, R), (2.25, WH), (2.75, R), (9, WH)], rf=.35, rb=.3, roof=.22, arches=(zf, zr), wr=wr, roofc='#cfc8ba', step=1.2)
    bays = np.linspace(-hl + .4, hl - .45, 7)
    for sg in (1, -1):
        for i, (a, b) in enumerate(zip(bays, bays[1:])):
            flankwin(m, sg, hw, a + .07, b - .07, 2.9, 3.85, k='seats2' if (i + sg) % 2 else 'seats', bar=.75)
            if sg > 0 and i == 5:  # entrance on the kerb side
                flankwin(m, sg, hw, a + .1, b - .05, .42, 2.15, r=.04, fw=.04)
                m.m(*BLACK); flankq(m, sg, hw, (a + b) / 2, (a + b) / 2 + .05, .42, 2.15, .02); flankq(m, sg, hw, a + .1, b - .05, 1.2, 1.26, .02)
                continue
            if sg > 0 and i == 2:
                flankwin(m, sg, hw, a + .15, b - .15, .42, 2.15, r=.04, fw=.04)
                m.m(*BLACK); flankq(m, sg, hw, (a + b) / 2 - .025, (a + b) / 2 + .025, .42, 2.15, .02); continue
            flankwin(m, sg, hw, a + .07, b - .07, 1.28, 2.15, k='seats' if i % 2 else 'seats2', bar=.75)
        flanklabel(m, sg, hw, -.3 if sg < 0 else -2.6, 2.5, 3.0 if sg < 0 else 2.6, .42, 'busad1' if sg < 0 else 'busad2')
        flanklabel(m, sg, hw, -.2, .85, 1.6, .33, 'lothian')
        m.m(*DARK)
        for z in (-1.6, -.4, .8): flankq(m, sg, hw, z, z + .012, .4, 1.12)
        m.m('carpaint', '#c8a040'); flankq(m, sg, hw, -hl + .3, hl - .35, 2.25, 2.28); flankq(m, sg, hw, -hl + .3, hl - .35, 2.72, 2.75)
    with endface(m, 1, hl):
        m.m(*BLACK); rc(m, 0, 2.3, 0, 1.8, .4, .04, .01); label(m, 'dest1', 0, 2.5, .025, 1.7, .3, lit=True, tint=.8)
        label(m, 'vent', 0, .85, .008, .7, .3, tint=.5); wipers(m, 0, 1.22)
        m.m(*BLACK); rc(m, 0, .36, -.02, 2.1, .2, .16, .05)
    with endface(m, -1, -hl):
        window(m, -.8, 1.4, .8, 2.15, k='seats2'); window(m, -.85, 2.95, .85, 3.8, k='seats', r=.1)
        label(m, 'vent', 0, .9, .008, 1.2, .5, tint=.45); label(m, 'route', .6, 2.5, .01, .36, .36, lit=True, tint=.8)
        m.m(*BLACK); rc(m, 0, .36, -.02, 2.1, .2, .16, .05)
    wrapglass(m, W, hl, .35, 1.22, 2.15); wrapglass(m, W, hl, .35, 2.92, 3.85, 'seats')
    buslamps(m, hl, .75, .68); plates(m, hl + .07, .46, -hl - .07, .46)
    bigmirror(m, hw - .1, 1.9, hl - .25)
    return finish(m, .35), [(sx * (hw - .2), wr, z) for z in (zf, zr) for sx in (1, -1)]


def redbus(L=8.4, W=2.44, wr=.5, open_top=False):
    """Half-cab London double-decker with an open rear platform."""
    m = Mesh(); hl, hw = L / 2, W / 2; R, CR = '#b3121a', '#e8dcc0'; P = ('carpaint', R); zf, zr = hl - 1.25, -hl + 2.3
    zc = hl - 1.15; zp = -hl + 1.25  # front bulkhead, platform bulkhead
    top = 3.25 if open_top else 4.38
    # main saloon between platform and cab
    hull(m, L, W, .4, 2.3, [(2.12, R), (9, CR)], r=.08, roof=.02, z0=zp, z1=zc, arches=(zr,), wr=wr, dome=0, step=1.2)
    # upper deck overhangs both ends
    if open_top:
        hull(m, L, W, 2.25, top, [(9, R)], rf=.5, rb=.4, roof=.03, dome=0, step=1.2, bottom=True)
    else:
        hull(m, L, W, 2.25, top, [(2.85, R), (2.95, CR), (9, R)], rf=.55, rb=.45, roof=.4, dome=.06, step=1.2)
    # half cab on the right, bonnet beside it
    with m.at(-hw / 2 + .02, 0, (zc + hl) / 2 - .05):
        hull(m, 1.1, hw - .04, .4, 2.3, [(9, R)], rf=.3, rb=.05, roof=.05, dome=0, arches=(), wr=wr)
    m.m(*P); slabx(m, roundpoly([(zc - .05, .75), (hl - .02, .75), (hl - .02, 1.35), (hl - .2, 1.5), (zc - .05, 1.62)], [0, .05, .15, .2, 0]), -.1, hw - .42, .08)
    m.m(*P)
    for sg in (1, -1):  # front wings
        a = np.linspace(.15, PI - .1, 12); x0, x1 = (hw - .45, hw) if sg > 0 else (-hw - .01, -hw + .4)
        G = np.array([[(x, wr + (.6 + e) * math.sin(t), zf + (.6 + e) * math.cos(t)) for t in a] for x, e in ((x0, -.02), (x0 + .04, .02), (x1 - .04, .02), (x1, -.02))])
        m.m(*P); m.sheet(G, lambda c: (c - [0, wr, zf]) * [0, 1, 1], both=True)
        if sg < 0:
            m.m(*DARK); m.face([(-hw - .012, wr + .58 * math.sin(t), zf + .58 * math.cos(t)) for t in np.linspace(-.15, PI + .15, 14)], (-1, 0, 0))
    m.m(*DARK); m.box(-.8, .35, zc, .8, .8, hl - .2, bev=-1)
    with endface(m, 1, hl - .02, .36):
        m.m('chrome', '#c0c0c0'); slabz(m, rrect(.78, .62, .1, 3, 0, 1.08), -.05, .03, .015); label(m, 'grille', 0, 1.08, .035, .66, .5)
    with endface(m, 1, hl - .1):
        window(m, -1.0, 1.45, -.25, 2.1, k='cabwin', r=.06); m.m(*DARK); m.beam((-.7, 1.47, .03), (-.45, 1.9, .03), .02)
        roundlamp(m, -.85, 1.05, 0, .11); roundlamp(m, 1.0, 1.12, -.25, .11)
        m.m(*P); m.ball(1.0, 1.12, -.36, .13, 10, sz=1.3)
        m.m('chrome', '#c0c0c0'); rc(m, 0, .5, .08, 2.2, .14, .1, .04)
    with endface(m, 1, zc): window(m, .1, 1.65, 1.05, 2.1, r=.04)
    flankwin(m, -1, hw - .0, zc + .15, hl - .45, 1.45, 2.1, k='cabwin', r=.06)
    # platform
    m.m('rubber', '#4a3a30'); m.box(-hw + .05, .36, -hl + .08, hw - .05, .45, zp)
    m.m(*P); m.box(-hw, .4, -hl + .1, -hw + .06, 2.3, zp); m.box(-hw, .4, -hl + .05, .2, 2.3, -hl + .12)
    m.box(.2, .4, -hl + .05, hw - .1, 1.3, -hl + .12); m.box(-hw, 2.1, -hl + .05, hw - .05, 2.3, zp)
    m.m('carpaint', '#d8ccb0'); m.box(-hw + .06, .45, -hl + .12, -hw + .08, 2.1, zp, bev=-1)
    m.m('rubber', '#4a3a30')
    for i in range(5): m.box(-hw + .1, .45, zp - 1.1 + i * .22, -.4, .75 + i * .3, zp, bev=-1)
    m.m('chrome', '#d8d8d8'); m.rod((hw - .12, .45, -hl + .2), (hw - .12, 2.1, -hl + .2), .025, 8); m.rod((hw - .1, 1.0, zp - .05), (hw - .1, 1.7, zp - .05), .02, 6)
    m.rod((.2, 1.3, -hl + .09), (hw - .12, 1.3, -hl + .2), .02, 6)
    # glazing
    bays = np.linspace(zp + .1, zc - .1, 5); ub = np.linspace(-hl + .5, hl - .6, 6)
    for sg in (1, -1):
        for i, (a, b) in enumerate(zip(bays, bays[1:])): flankwin(m, sg, hw, a + .08, b - .08, 1.25, 2.05, k='seats' if i % 2 else 'seats2', bar=.78, r=.1)
        if not open_top:
            for i, (a, b) in enumerate(zip(ub, ub[1:])): flankwin(m, sg, hw, a + .08, b - .08, 3.05, 3.85, k='seats2' if i % 2 else 'seats', bar=.78, r=.1)
            flanklabel(m, sg, hw, 0, 2.57, 3.4, .5, 'busad2' if sg > 0 else 'busad1')
        else: flanklabel(m, sg, hw, 0, 2.78, 5.6, .78, 'tour')
        m.m('carpaint', '#c8a040'); flankq(m, sg, hw, zp + .1, zc - .1, 1.1, 1.13)
    with endface(m, 1, hl):
        m.m(*BLACK); rc(m, 0, 2.3, -.0, 1.3, .5, .06, .02); label(m, 'dest2', -.2, 2.55, .035, .85, .3, lit=True, tint=.8); label(m, 'route', .43, 2.55, .035, .34, .34, lit=True, tint=.8)
        if not open_top:
            for sx in (1, -1): window(m, min(sx * .04, sx * .66), 3.05, max(sx * .04, sx * .66), 3.8, k='seats', r=.12)
    with endface(m, -1, -hl):
        if not open_top: window(m, -.6, 3.05, .6, 3.8, k='seats2', r=.12)
        label(m, 'route', 0, 2.58, .01, .36, .36, lit=True, tint=.8)
    with endface(m, -1, -hl + .05):
        for sx in (1, -1): m.m('headlamp', '#c01008'); disc(m, sx * 1.0, .9, .01, .07, 10); m.m('carpaint', '#e07a10'); disc(m, sx * 1.0, 1.1, .01, .06, 10)
        window(m, .1, 1.3, 1.0, 2.0, z=.0, k='seats')
    if open_top:
        m.m('rubber', '#3a3a3a'); F(m, -hw + .1, -hl + .3, hw - .1, hl - .4, top + .005)
        for i in range(8):
            z = -hl + .8 + i * .9
            for sx in (1, -1):
                m.m('carpaint', '#2a4a8a'); m.box(sx * .62 - .42, top + .3, z - .2, sx * .62 + .42, top + .4, z + .2); m.box(sx * .62 - .42, top + .35, z - .26, sx * .62 + .42, top + .85, z - .18)
                m.m(*BLACK); bx(m, sx * .62, top, z, .6, .3, .3)
        m.m('chrome', '#c8c8c8'); O = rrect(W - .1, L - .2, .45, 4); path = [(x, top + .75, z) for x, z in O]
        m.tube(path + path[:1], .025, 6)
        for x, z in O[::3]: m.rod((x, top, z), (x, top + .75, z), .018, 5)
        for sg in (1, -1):
            for z in np.linspace(-3, 3, 7): m.rod((sg * (hw - .05), top, z), (sg * (hw - .05), top + .75, z), .018, 5)
    plates(m, hl + .04, .57, -hl + .04, .65, True)
    bigmirror(m, hw - .05, 1.9, hl - .5)
    return finish(m, .3), [(sx * (hw - .2), wr, z) for z in (zf, zr) for sx in (1, -1)]


def coach(L=12, W=2.5, wr=.52):
    m = Mesh(); hl, hw = L / 2, W / 2; WH, NV, RD = '#e8e8e6', '#1a3a8a', '#d0201a'; zf, zr = 3.3, -2.9
    hull(m, L, W, .38, 3.6, [(1.14, NV), (1.2, RD), (9, WH)], rf=.4, rb=.3, roof=.25, arches=(zf, zr), wr=wr, step=1.5, roofc=WH)
    for sg in (1, -1):
        m.m(*DARK); flankq(m, sg, hw, -hl + .5, hl - .6, 1.85, 3.2)
        bays = np.linspace(-hl + .55, hl - 1.75, 7)
        for i, (a, b) in enumerate(zip(bays, bays[1:])): flankwin(m, sg, hw, a + .04, b - .04, 1.9, 3.15, k='seats' if i % 2 else 'seats2', frame=None, r=.05, tint=(.55, .6, .7))
        if sg > 0:
            flankwin(m, sg, hw, hl - 1.65, hl - .65, .45, 3.15, r=.04); m.m(*BLACK); flankq(m, sg, hw, hl - 1.65, hl - .65, 1.5, 1.6, .02)
        else: flankwin(m, sg, hw, hl - 1.65, hl - .65, 1.5, 3.15, k='cabwin', r=.05)
        flanklabel(m, sg, hw, .2, 1.52, 3.6, .52, 'coachname')
        m.m(*DARK)
        for z in np.linspace(-2.1, 2.5, 5): flankq(m, sg, hw, z, z + .015, .45, 1.22)
        flankq(m, sg, hw, -2.1, 2.5, 1.22, 1.235)
        flanklabel(m, sg, hw, -4.6, .75, 1.0, .4, 'vent', tint=.5)
        # swept flash at the tail
        with side(m, sg, hw + .005):
            for c, o, w in ((NV, 0, .7), (RD, .85, .25)):
                m.m('carpaint', c); f = lambda z, y: (-sg * z, y, 0)
                m.face([f(-5.6 + o, 1.2), f(-5.6 + o + w, 1.2), f(-4.6 + o + w, 1.85), f(-4.6 + o, 1.85)], (0, 0, 1))
    with endface(m, 1, hl):
        label(m, 'dest3', 0, 3.17, .012, 1.4, .26, lit=True)
        label(m, 'grille', 0, .95, .01, .8, .22); wipers(m, 0, 1.4)
        m.m(*BLACK); rc(m, 0, .38, -.03, 2.1, .25, .16, .06)
    with endface(m, -1, -hl):
        window(m, -.8, 2.4, .8, 3.15, r=.1); label(m, 'vent', 0, .95, .01, 1.3, .6, tint=.5); label(m, 'coachname', 0, 1.8, .01, 1.6, .24)
        m.m(*BLACK); rc(m, 0, .38, -.03, 2.1, .25, .16, .06)
    wrapglass(m, W, hl, .4, 1.35, 3.0, split=False)
    buslamps(m, hl, .85, .66); plates(m, hl + .06, .5, -hl - .06, .5, True)
    m.m('carpaint', WH); rc(m, 0, 3.6, 0, 1.6, .22, 2.6, .1, 2)
    for sg in (1, -1):  # stalk mirrors
        m.m(*BLACK); pipe(m, [(sg * 1.1, 3.0, hl - .3), (sg * 1.4, 3.05, hl + .2), (sg * 1.42, 2.7, hl + .3)], .03, 6); rc(m, sg * 1.42, 2.3, hl + .3, .2, .42, .1, .04)
    return finish(m, .3), [(sx * (hw - .2), wr, z) for z in (zf, zr) for sx in (1, -1)]


def van(L=4.9, W=1.96, wr=.33, paint='#e4e4e0', sign=True):
    """Panel van."""
    m = Mesh(); P = ('carpaint', paint); hl = L / 2; zf, zr = 1.6, -1.4
    B = Body(L, W, [(-hl, 1.15), (1.5, 1.15), (hl, .98)], .3, wr, zf, zr, nose=.12, tail=.03, rnd=.08, tuck=.06, lift=.08)
    B.build(m, P)
    C = Cabin(B, 1.6, -hl + .06, 1.0, -hl + .12, 2.02, inset_=.04, lean=.1, bow=.08, crown=.05, rbow=.01)
    C.build(m, P, [(.25, None)], rear=False)
    B.seam(m, [(1.5, 1.1), (1.2, .75), (1.15, .4), (.15, .4), (.15, 1.1)]); handles(m, B, [.32, -.1], 1.0)
    B.seam(m, [(-1.0, .4), (-1.0, 1.1)])
    for sg in (1, -1):
        m.m(*DARK); m.tube([C.pt(C.at_z(-1.0, v), v, sg, .003) for v in (0, .5, .95)], .005, 3)
        m.tube([C.pt(C.at_z(z, .5), .5, sg, .003) for z in np.linspace(-hl + .2, -1.0, 5)], .012, 4)
        if sign:
            G = np.array([[C.pt(C.at_z(z, v), v, sg, .006) for z in (np.linspace(-.3, -2.1, 6) if sg > 0 else np.linspace(-2.1, -.3, 6))] for v in (.12, .5, .85)])
            U, V_ = np.meshgrid(np.linspace(0, 1, 6), [0, .52, 1])
            with m.use('labels'): m.sheet(G, (sg, 0, 0), luv('vansign', U, V_))
        x, y, z = C.screen(.5 * sg, .6, False, .006)
        with endface(m, -1, z - .004, x, y):
            with m.at(rx=-.07): window(m, -.3, -.2, .3, .2, r=.05)
    m.m(*DARK); m.tube([C.screen(0, v, False, .006) for v in (0, 1)], .008, 3); bx(m, 0, .55, -hl - .004, .012, .55, .01)
    mirrors(m, C, BLACK)
    for sg in (1, -1): B.bumper(m, sg, .45, .18, .1, .3)
    m.m(*BLACK); B.flank(m, zr + .45, zf - .45, .6, .68, .01)
    with endface(m, 1, hl + .004):
        label(m, 'grille', 0, .76, .004, .8, .18)
        for sx in (1, -1): lampbox(m, sx * .64, .76, 0, .34, .18, glow='#fff2d8')
    with endface(m, -1, -hl - .004):
        for sx in (1, -1): lampbox(m, sx * .8, .8, 0, .12, .4, 'tail'); m.m('headlamp', '#c01008'); Q(m, sx * .8 - .04, .82, sx * .8 + .04, .98, .005)
    plates(m, hl + .11, .45, -hl - .005, .7, True)
    return finish(m, .5), B.wheels(.13)


def train(m, L=20., cab_end=True):
    """Two-tone blue and grey diesel unit. Wheels stand on y=0 (rail head)."""
    W = 2.8; hw = W / 2; hl = L / 2; G1, G2, B1, B2, Y = '#d8d8d2', '#8e9296', '#1c4a9a', '#3a90d0', '#e8b810'
    # section with tumblehome
    sec = [(.93, 1.05), (.97, 1.3), (1.0, 1.75), (1.0, 1.95), (1.0, 2.0), (.995, 2.85), (.985, 3.0), (.95, 3.3), (.85, 3.55), (.65, 3.72), (.35, 3.8), (0, 3.82)]
    cols = [G2, G2, B2, G1, B1, G1, G1, '#5a5c5e', '#5a5c5e', '#5a5c5e', '#5a5c5e']
    zf = hl - (1.0 if cab_end else 0)
    zs = np.linspace(-hl, zf, 14)
    def ring(z, k=1., dy=0.):
        h = [(hw * a * k, y - dy * (y - 1.05) / 2.8, z) for a, y in sec]; return h + [(-x, y, z) for x, y, _ in h[-2::-1]]
    R = np.array([ring(z) for z in zs]); n = len(sec) - 1
    for i, c in enumerate(cols):
        m.m('carpaint', c); m.sheet(R[:, i:i + 2], (1, .3 if i > 6 else 0, 0)); j = R.shape[1] - 2 - i; m.sheet(R[:, j:j + 2], (-1, .3 if i > 6 else 0, 0))
    xat = lambda y: hw * float(np.interp(y, [s[1] for s in sec], [s[0] for s in sec]))
    def gang(sg, z):
        m.m('carpaint', G2); m.face(ring(z), (0, 0, sg))
        with endface(m, sg, z):
            m.m(*BLACK); rc(m, 0, 1.2, .2, 1.3, 2.2, .45, .08)
            for i in range(4): bx(m, 0, 1.25, .05 + i * .1, 1.36, 2.1, .03)
            for sx in (1, -1): m.m(*DARK); m.rod((sx * .88, 1.05, -.1), (sx * .88, 1.05, .4), .12, 10); m.rod((sx * .88, 1.05, .4), (sx * .88, 1.05, .45), .2, 12)
    gang(-1, -hl)
    if cab_end:
        # raked cab
        def nose(t):
            out = []
            for x, y, _ in ring(zf):
                h = (y - 1.05) / 2.77; reach = 1.0 - .55 * float(sstep(2.1, 3.6, y)) - .25 * float(sstep(3.5, 3.82, y))
                e = t ** 3; out.append((x * (1 - .1 * e), y - (.12 * e + .1 * t) * h ** 2 + .08 * e * (1 - h), zf + reach * t - .12 * e * (abs(x) / hw) ** 4))
            return out
        N = np.array([nose(t) for t in (0, .3, .6, .85, 1.)])
        mk = np.zeros((4, N.shape[1] - 1), int)
        for i in range(N.shape[1] - 1):
            j = i if i < n else 2 * n - 1 - i
            mk[:, i] = 2 if j >= 7 else 3 if j < 3 else 0
            if j == 4: mk[0:2, i] = 1
        panel(m, N, mk, [('carpaint', G1), ('carpaint', B1), ('carpaint', '#5a5c5e'), ('carpaint', Y)], lambda c: c - [0, 2, zf - 1])
        E = N[-1]
        # face: rows across the end so that the screen follows the rake
        def frow(y, k=1., o=0.):
            half = E[:n + 1]; x = float(np.interp(y, half[:, 1], half[:, 0])); zz = float(np.interp(y, half[:, 1], half[:, 2]))
            return [(x * k * a, y, zz + o + .1 * (1 - (a * k) ** 2)) for a in np.linspace(-1, 1, 9)]
        ytop = E[n, 1]; ybot = E[0, 1]
        rows = [ybot, 1.5, 2.0, 2.25, 2.35, 2.9, 3.3, 3.38, ytop - .03]
        G = np.array([frow(y) for y in rows]); mk = np.zeros((8, 8), int); mk[4:6, 1:7] = 1; mk[6, :] = 2; mk[3, :] = 2; mk[4:6, [0, 7]] = 2
        panel(m, G, mk, [('carpaint', Y), GLASS, DARK], (0, .3, 1))
        m.m('carpaint', '#5a5c5e'); m.face(list(G[-1]) + [tuple(E[n])], (0, 1, 1))
        hl_ = float(G[1, 4, 2])
        with endface(m, 1, hl_ - .03):
            for sx in (1, -1):
                m.m(*DARK); rc(m, sx * .75, 1.45, 0, .5, .26, .06, .03); roundlamp(m, sx * .85, 1.58, .03, .08, BLACK); m.m('headlamp', '#c01008'); disc(m, sx * .63, 1.58, .035, .06, 10)
            m.m(*DARK); bx(m, 0, 1.0, .15, .4, .3, .4)
        m.m(*DARK); m.beam(G[4, 4] + [0, 0, .01], G[6, 4] + [0, 0, .01], .1, .04)
        for q in (2, 5): m.beam(G[4, q] + [0, .03, .03], G[5, q + 1] + [0, 0, .03], .025)
    else: gang(1, hl)
    # sides
    doors = (-hl + 3.2, zf - 3.2) if cab_end else (-hl + 5, hl - 5)
    for sg in (1, -1):
        for d in doors:
            m.m(*DARK); flankq(m, sg, hw, d - .72, d + .72, 1.3, 3.08, .004)
            m.m('carpaint', G1); flankq(m, sg, hw, d - .7, d - .01, 1.32, 3.06, .008); flankq(m, sg, hw, d + .01, d + .7, 1.32, 3.06, .008)
            with side(m, sg, hw + .01):
                for o in (-.35, .35): window(m, -sg * d + o - .2, 2.0, -sg * d + o + .2, 2.85, k='trainwin', r=.08, fw=.03)
            m.m('carpaint', '#e0a010'); flankq(m, sg, hw, d + .85, d + .95, 1.9, 2.0, .01)
        spans = [(doors[0] + 1.1, doors[1] - 1.1), (-hl + .5, doors[0] - 1.1), (doors[1] + 1.1, zf - (1.6 if cab_end else .5))]
        for a, b in spans:
            k = max(1, round((b - a) / 1.9)); e = np.linspace(a, b, k + 1)
            for p, q in zip(e, e[1:]):
                if q - p > .7: flankwin(m, sg, hw, p + .15, q - .15, 2.08, 2.8, k='trainwin', r=.12, fw=.04, bar=.78, lit=False)
        if cab_end: flankwin(m, sg, hw, zf - 1.2, zf - .3, 2.1, 2.85, r=.08)
        for k, z, w, h in (('rail', 0, 1.3, .32), ('railnum', -hl + 1.4, .6, .2)):
            zz = [z + w / 2, z - w / 2] if sg > 0 else [z - w / 2, z + w / 2]
            G = np.array([[(sg * (xat(y) + .008), y, q) for q in zz] for y in (1.54 - h / 2, 1.54 + h / 2)])
            with m.use('labels'): m.sheet(G, (sg, 0, 0), luv(k, np.array([[0, 1], [0, 1]]), np.array([[0, 0], [1, 1]])))
        m.m(*DARK); flankq(m, sg, hw * .93, -hl, zf, .98, 1.06, 0)
    # underframe and bogies
    m.m(*DARK); m.box(-1.25, .95, -hl, 1.25, 1.06, hl - .3, bev=-1)
    for z, l, h in ((-3, 1.6, .5), (-.8, 2.2, .55), (1.8, 1.4, .45), (3.6, 1.2, .4)): m.m('rubber', '#2a2826'); rc(m, 0, .95 - h, z, 2.2, h, l, .04)
    for bz in (-hl + 3.2, hl - 3.2):
        for sg in (1, -1):
            m.m('rubber', '#2a2624'); slabx(m, [(bz - 1.7, .75), (bz + 1.7, .75), (bz + 1.6, .5), (bz + .6, .35), (bz - .6, .35), (bz - 1.6, .5)], *sorted((sg * .95, sg * 1.1)), .02, 1)
            for o in (-.25, .25): m.cyl(sg * 1.02, .75, bz + o, .13, .22, 8)
            for o in (-1.3, 1.3):
                m.m('rubber', '#4a4440'); m.rod((sg * .68, .42, bz + o), (sg * .8, .42, bz + o), .42, 16); m.m('rubber', '#2a2624'); rc(m, sg * 1.1, .3, bz + o, .12, .26, .3, .03)
        for o in (-1.3, 1.3): m.m(*DARK); m.rod((-.7, .42, bz + o), (.7, .42, bz + o), .08, 6)
    m.m('rubber', '#3a3a3a')
    for z in (-6, -2, 2, 6): rc(m, 0, 3.78, z, .7, .1, .9, .04)
    grime(m, .35, 2.0, (.6, .55, .5), mats=('carpaint',))


def track(m, L=10.):
    """A length of standard-gauge track along Z; rail head at y=.3."""
    m.m('gravel', '#6a645e')
    G = np.array([[(x, y, z) for x, y in ((-2.2, -.05), (-1.6, .14), (1.6, .14), (2.2, -.05))] for z in np.linspace(-L / 2, L / 2, 6)]); m.sheet(G, (0, 1, 0))
    m.m('concrete', '#8a8680')
    for z in np.arange(-L / 2 + .33, L / 2, .66): m.box(-1.25, .08, z - .13, 1.25, .16, z + .13, skip='d', bev=-1)
    for sx in (-.72, .72):
        m.m('rust', '#5a4034'); m.box(sx - .06, .16, -L / 2, sx + .06, .18, L / 2, skip='d', bev=-1); m.box(sx - .012, .18, -L / 2, sx + .012, .26, L / 2, skip='dt', bev=-1)
        m.m('metal', '#a8a8a8'); m.box(sx - .036, .26, -L / 2, sx + .036, .3, L / 2, bev=-1)


def tyre(m, r=1., w=.64, seg=18):
    """Road wheel of unit radius, axle along X."""
    h = w / 2
    with m.at(R=rotZ(H90)):
        m.m('rubber', '#1e1e1f'); m.lathe([(r * .64, -h), (r * .9, -h), (r * .98, -h * .8), (r, -h * .4), (r, h * .4), (r * .98, h * .8), (r * .9, h), (r * .64, h)], seg)
    for sg in (1, -1):
        with side(m, sg, h * .8): disc(m, 0, 0, 0, r * .68, seg, 'hub')


KINDS = dict(motor=motor, cab=cab, ambulance=ambulance, bus=bus, redbus=redbus, coach=coach, van=van,
             police=lambda **k: motor(extra=_police, **k))
