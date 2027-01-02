"""Shared hand props. Each stands on the origin facing +Z at the size of the stand-in it replaces."""
import math, random
import numpy as np
from geo import *

PI = math.pi
THINGS = {}


def thing(name, held=True, ao=True):
    def d(f): THINGS[name] = (f, held, ao); return f
    return d


def R(n): return RECTS['atlas'][n]
def sub(n, a, b, c, d):
    u0, v0, u1, v1 = R(n); return (u0 + (u1 - u0) * a, v0 + (v1 - v0) * b, u0 + (u1 - u0) * c, v0 + (v1 - v0) * d)
def front(m, n, x, y, z, w, h, tint=None):
    r = R(n) if isinstance(n, str) else n; m.m('look_atlas', tint); m.card(x, y - h / 2, z, w, h, r)
def back(m, n, x, y, z, w, h, tint=None):
    with m.at(x, y, z, ry=PI): front(m, n, 0, 0, 0, w, h, tint)
def topf(m, n, x, y, z, w, d, tint=None): flat(m, 'atlas', n, x, y, z, w, d, 'look', tint)
def wrap(m, n, prof, seg=24, a0=-PI / 2, tint=None):
    """A label round a lathe; labels drawn twice face +Z and -Z."""
    m.m('look_atlas', tint); lathe_uv(m, prof, seg, rect=R(n) if isinstance(n, str) else n, a0=a0, a1=a0 + TAU)
def rb(m, x, y, z, w, h, d, r=.005, seg=1): m.rbox(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, r, seg)
def sm(prof, n=3): return [tuple(p) for p in spline(prof, n)]
def uvq(r): u0, v0, u1, v1 = r; return [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]


def guv(r, rows, cols):
    u0, v0, u1, v1 = r
    U, Vv = np.meshgrid(np.linspace(u0, u1, cols), np.linspace(v0, v1, rows)); return np.stack([U, Vv], -1)


def soft(m, prof, seg=16, sx=1., sz=1., e=2., x=0, y=0, z=0, c=None):
    """A superelliptic lathe: prof [(r, y)], e=2 round, larger squarer."""
    A = np.linspace(0, TAU, seg + 1)[:-1]; ca, sa = np.cos(A), np.sin(A)
    ex = np.sign(ca) * np.abs(ca) ** (2 / e); ez = np.sign(sa) * np.abs(sa) ** (2 / e)
    rings = [np.c_[x + r * sx * ex, np.full(seg, y + h), z - r * sz * ez] for r, h in prof]
    cc = None if c is None else np.array([[c(i / (len(prof) - 1), j / seg) for j in range(seg)] for i in range(len(prof))])
    loft(m, rings, caps=(prof[0][0] > 1e-4, prof[-1][0] > 1e-4), c=cc)


def pillow(m, x, y, z, w, h, d, e=4, k=.5, seg=16, n=8):
    """A soft rounded block standing on y."""
    prof = []
    for i in range(n + 1):
        t = i / n; a = (t - .5) * PI
        prof.append((max(1e-3, abs(math.cos(a)) ** k), h * (.5 + .5 * math.copysign(abs(math.sin(a)) ** (k + .3), a))))
    soft(m, prof, seg, w / 2, d / 2, e, x, y, z)


def blade(m, path, widths, thick, side=(1, 0, 0), edge=0.):
    """A flat tapered strip along a path; `side` is the width direction. Diamond section."""
    P = np.asarray(path, float); S = nrm(side); T = nrm(np.gradient(P, axis=0)); N = nrm(np.cross(T, S))
    W = np.broadcast_to(widths, len(P)); K = np.broadcast_to(thick, len(P))
    rings = [[p + S * w, p + n * k + S * w * edge, p - S * w, p - n * k + S * w * edge] for p, n, w, k in zip(P, N, W, K)]
    rings = np.array(rings)
    for j in range(4):
        a, b = rings[:, j], rings[:, (j + 1) % 4]
        m.sheet(np.stack([a, b], 1), lambda c: c - P[np.argmin(((P[None] - c[:, None]) ** 2).sum(2), 1)])


def strap(m, path, w, t, up=(0, 0, 1)):
    sweep(m, path, [(-t / 2, -w / 2), (t / 2, -w / 2), (t / 2, w / 2), (-t / 2, w / 2)], up=up)


# ---------------------------------------------------------------- bowling
@thing('ball')
def _(m):
    r = .109; prof = [(r * math.sin(a), r - r * math.cos(a)) for a in np.linspace(0, PI, 17)]
    wrap(m, 'ball', prof, 28)
    m.m('matte', '#050505')
    for x, z, h in ((-.014, .028, .0115), (.014, .028, .0115), (0, -.03, .013)):
        d = nrm([x, math.sqrt(r * r - x * x - z * z), z])
        with m.at(d[0] * (r - .004), r + d[1] * (r - .004), d[2] * (r - .004), R=basis(d)): m.cyl(0, 0, 0, h, .0055, 12)


PIN = [(0, 2.03), (.75, 2.83), (1.5, 3.42), (2.25, 3.91), (3.375, 4.51), (4.5, 4.766), (5.875, 4.563), (7.25, 3.703), (8, 3), (8.625, 2.472), (9.375, 1.965), (10, 1.797), (10.875, 1.87), (11.75, 2.094), (12.625, 2.406), (13.5, 2.547), (14.1, 2.36), (14.6, 1.75), (14.9, .95), (15, 0)]


@thing('pin', False)
def _(m):
    P = np.array([(d / 2 * .0254, y * .0254) for y, d in PIN]); u0, v0, u1, v1 = R('pin')
    A = np.linspace(0, TAU, 21)
    G = np.stack([P[:, :1] * np.sin(A), np.broadcast_to(P[:, 1:], (len(P), 21)), P[:, :1] * np.cos(A)], -1)
    uv = np.stack([np.broadcast_to(u0 + (u1 - u0) * A / TAU, G.shape[:2]), np.broadcast_to((v0 + (v1 - v0) * P[:, 1] / .381)[:, None], G.shape[:2])], -1)
    m.m('look_atlas'); m.grid(G, uv)
    m.m('rubber', '#1c1a18'); m.lathe([(0, 0), (P[0, 0], 0)], 20)


# ---------------------------------------------------------------- drinks
def tumbler(m, r0, r1, h, base=.014, seg=20):
    m.m('clear'); m.lathe([(0, 0), (r0, 0), (r1, h), (r1 - .003, h), (r0 - .002, base), (0, base)], seg, smooth=False)
    m.m('ceramic', '#a8b4b8'); m.lathe([(r1, h - .001), (r1 - .0015, h + .0008), (r1 - .003, h - .001)], seg)
    m.lathe([(r0 + .0004, .0), (r0 + .0006, base * .3)], seg)


def ice(m, pts, s=.022, c='#dfe6e6'):
    m.m('ceramic', c)
    for i, (x, y, z) in enumerate(pts):
        with m.at(x, y, z, ry=i * 1.3, rx=.4 * (i - 1), rz=.3 * i): m.rbox(-s / 2, -s / 2, -s / 2, s / 2, s / 2, s / 2, .005)


@thing('drink')
def _(m):
    tumbler(m, .038, .043, .1)
    wrap(m, 'cream', [(.0355, .014), (.0395, .078)], 20)
    m.m('wax', '#e6d6bc'); m.lathe([(.0395, .078), (.03, .0795), (0, .079)], 20)
    m.m('wax', '#b8926c')
    m.tube([((.006 + .0016 * i) * math.cos(i * .5), .0796, (.006 + .0016 * i) * math.sin(i * .5)) for i in range(16)], .0022, 4)
    ice(m, [(.014, .076, .01), (-.015, .078, .006), (.002, .075, -.017)], .02, '#d8ccb8')


@thing('soda')
def _(m):
    tumbler(m, .036, .045, .14, .01)
    m.m('gloss', '#2a1208'); m.lathe([(0, .01), (.033, .01), (.0405, .115), (0, .115)], 20, smooth=False)
    m.m('matte', '#8a6a50'); m.lathe([(.0405, .115), (.036, .117), (.03, .1155)], 20)
    ice(m, [(.015, .115, .008), (-.014, .117, .01), (0, .114, -.016)], .022, '#6a4a38')
    for i in range(8):
        m.m('plastic', '#e8e8e8' if i % 2 else '#c82020'); a = np.array([.0, .02, 0]); d = np.array([.035, .17, .01])
        m.rod(a + d * i / 8, a + d * (i + 1) / 8, .0035, 6, caps=i == 7)


def bottle(m, prof, glass, label, l0, l1, capc, neck=None, seg=18):
    m.m('gloss', glass); m.lathe(prof, seg)
    ys = [p[1] for p in prof[1:-1]]; rs = [p[0] for p in prof[1:-1]]
    r = lambda y: float(np.interp(y, ys, rs)) + .0008
    wrap(m, label, [(r(l0), l0), (r(l1), l1)], seg)
    top = prof[-1][1]; rt = prof[-2][0]
    if neck: wrap(m, sub(label, 0, 0, 1, .12), [(r(neck[0]), neck[0]), (r((neck[0] + neck[1]) / 2), (neck[0] + neck[1]) / 2), (r(neck[1]), neck[1])], seg)
    if capc: m.m(*capc); m.lathe([(rt + .0015, top - .012), (rt + .0015, top + .002), (rt * .8, top + .004), (0, top + .004)], seg, smooth=False)


@thing('beer')
def _(m):
    bottle(m, [(0, 0), (.028, 0), (.031, .006), (.031, .13), (.028, .148), (.018, .17), (.0135, .19), (.013, .222), (.0145, .224), (.0145, .23), (0, .23)], '#4a2208', 'beer', .035, .105, ('gold', '#c8a040'), (.185, .205))


@thing('sarsaparilla')
def _(m):
    bottle(m, [(0, 0), (.029, 0), (.032, .008), (.032, .12), (.03, .135), (.02, .158), (.014, .175), (.0135, .2), (.0155, .203), (.0155, .21), (.011, .21), (.011, .2)], '#1e0e08', 'sarsa', .03, .108, None, (.172, .19))


@thing('bottle_k')
def _(m):
    bottle(m, [(0, 0), (.038, 0), (.042, .01), (.042, .17), (.039, .19), (.026, .215), (.017, .232), (.016, .27), (0, .27)], '#1e0c06', 'kahlua', .04, .16, None, seg=22)
    m.m('plastic', '#b01c18'); m.lathe([(.0175, .235), (.0175, .282), (.015, .285), (0, .285)], 18, smooth=False)
    m.m('gold', '#c8a040'); m.cyl(0, .235, 0, .018, .008, 18, caps=False)


@thing('bottle_v')
def _(m):
    m.m('clear'); m.lathe([(0, 0), (.038, 0), (.041, .01), (.041, .19), (.037, .21), (.022, .232), (.016, .25), (.016, .29)], 22)
    m.m('ceramic', '#b8c8d0'); m.lathe([(0, .002), (.037, .002), (.039, .016), (0, .016)], 22)
    m.lathe([(.036, .2), (0, .2)], 22)
    wrap(m, 'vodka', [(.0418, .05), (.0418, .165)], 22)
    m.m('metal', '#c8c8c8'); m.lathe([(.0175, .255), (.0175, .3), (.015, .303), (0, .303)], 18, smooth=False)
    m.m('plastic', '#c01818'); m.cyl(0, .262, 0, .018, .012, 18, caps=False)


@thing('coffee')
def _(m):
    m.m('ceramic', '#ece6d8')
    m.lathe([(0, 0), (.03, 0), (.036, .006), (.041, .03), (.042, .088), (.0405, .092), (.038, .09), (.037, .03), (0, .012)], 22)
    m.tube(spline([(.04, .072, 0), (.062, .07, 0), (.068, .05, 0), (.058, .03, 0), (.039, .026, 0)], 4), .0065, 8)
    m.m('ceramic', '#3a6a4a'); m.cyl(0, .07, 0, .0423, .006, 22, caps=False)
    m.m('gloss', '#1e0e06'); m.lathe([(.038, .078), (0, .078)], 22)


@thing('carton')
def _(m):
    w, h = .035, .165
    m.m('matte', '#eeeeea'); m.box(-w + .001, 0, -w + .001, w - .001, h, w - .001, skip='t')
    for i in range(4):
        with m.at(ry=i * PI / 2): front(m, 'carton', 0, h / 2, w, 2 * w, h)
    m.m('plastic', '#eeeeea')
    m.face([(-w, h, w), (w, h, w), (w, h + .035, 0), (-w, h + .035, 0)], (0, 1, 1)); m.face([(-w, h, -w), (w, h, -w), (w, h + .035, 0), (-w, h + .035, 0)], (0, 1, -1))
    for s in (1, -1):
        m.face([(s * w, h, w), (s * w, h, -w), (s * .02, h + .015, 0)], (s, 1, 0))
        m.face([(s * w, h, w), (s * w, h + .035, 0), (s * .02, h + .015, 0)], (s, 0, -1)); m.face([(s * w, h, -w), (s * w, h + .035, 0), (s * .02, h + .015, 0)], (s, 0, 1))
    m.m('plastic', '#2a5ab0'); m.box(-w, h + .033, -.002, w, h + .048, .002)


# ---------------------------------------------------------------- bags and cases
@thing('bag')
def _(m):
    """A domed bowling bag in two-tone vinyl."""
    tan, dark = '#8a5a34', '#3a2416'
    # dome section in (x, y), extruded along z
    sec = [(-.13, 0), (.13, 0), (.14, .03), (.14, .13)] + [(.14 * math.cos(a), .13 + .13 * math.sin(a)) for a in np.linspace(.3, PI - .3, 9)] + [(-.14, .13), (-.14, .03)]
    sec = np.array(sec)
    m.m('vinyl', dark); slabz(m, sec, -.115, .115, .03, 3, True, True)
    m.m('vinyl', tan)
    inner = inset(sec, .022)
    for s in (1, -1):
        with m.at(ry=0 if s > 0 else PI):
            slabz(m, inner, .11, .119, .004, 1)
            m.m('look_atlas'); disc(m, 0, .12, .1205, .055, R('bagpatch')); m.m('vinyl', tan)
    m.m('vinyl', '#d8c8a8')
    for s in (1, -1): m.tube(np.c_[np.vstack([inner, inner[:1]]), np.full(len(inner) + 1, s * .117)], .004, 4)
    m.m('gold', '#b89850'); m.tube([(x * 1.01, y * 1.01 + .001, 0) for x, y in sec[3:-1]], .004, 4)
    m.m('leather', '#2a1a10')
    for s in (1, -1):
        strap(m, spline([(-.06, .2, s * .118), (-.05, .27, s * .07), (-.03, .315, s * .015), (.03, .315, s * .015), (.05, .27, s * .07), (.06, .2, s * .118)], 4), .022, .006)
        m.m('gold', '#b89850')
        for x in (-.06, .06): m.ball(x, .2, s * .121, .006, 6)
        m.m('leather', '#2a1a10')
    rb(m, 0, .305, 0, .08, .022, .04, .008)


def handle(m, y, w=.12, h=.035, spec=('plastic', '#151515'), mount=('chrome', '#c0c0c0')):
    m.m(*spec); sweep(m, spline([(-w / 2, y, 0), (-w / 2 + .005, y + h * .8, 0), (-w / 4, y + h, 0), (w / 4, y + h, 0), (w / 2 - .005, y + h * .8, 0), (w / 2, y, 0)], 4), rrect(.012, .022, .005, 1), up=(0, 0, 1))
    m.m(*mount)
    for s in (1, -1): rb(m, s * w / 2, y - .004, 0, .025, .014, .03, .003)


@thing('case')
def _(m):
    """Brushed aluminium attaché case."""
    W, H, D = .46, .34, .11
    m.m('carpaint', '#a4a6a8'); rb(m, 0, 0, 0, W, H, D, .012, 2)
    front(m, 'alu', 0, H / 2, D / 2 + .001, W - .04, H - .04); back(m, 'alu', 0, H / 2, D / 2 * -1 - .001, W - .04, H - .04)
    m.m('chrome', '#d0d0d0'); m.box(-W / 2 - .003, -.0, -.008, W / 2 + .003, H + .003, .008)
    m.m('matte', '#111111'); m.box(-W / 2 - .004, 0, -.0015, W / 2 + .004, H + .004, .0015, bev=-1)
    m.m('chrome', '#c8c8c8')
    for sx in (1, -1):
        for y in (0, H - .04):
            for sz in (1, -1): m.rbox(min(sx * (W / 2 - .04), sx * (W / 2 + .003)), y - .002, min(sz * (D / 2 - .03), sz * (D / 2 + .003)), max(sx * (W / 2 - .04), sx * (W / 2 + .003)), y + .042, max(sz * (D / 2 - .03), sz * (D / 2 + .003)), .01)
        rb(m, sx * .15, H - .002, 0, .05, .012, .04, .003)
        m.m('matte', '#222222')
        for i in range(3): m.box(sx * .15 - .015 + i * .011, H + .008, -.008, sx * .15 - .008 + i * .011, H + .013, .008, bev=-1)
        m.m('chrome', '#c8c8c8')
    handle(m, H)


@thing('ringer')
def _(m):
    """Walter's scuffed brown leather briefcase."""
    W, H, D = .46, .34, .13
    m.m('leather', '#6e4a2c'); rb(m, 0, 0, 0, W, H, D, .02, 2)
    m.m('leather', '#4a3020')
    for s in (1, -1):
        P = rrect(W - .05, H - .05, .02, 3, 0, H / 2); m.tube(np.c_[np.vstack([P, P[:1]]), np.full(len(P) + 1, s * D / 2)], .003, 4)
        for x in (-.13, .13):
            m.box(x - .018, .02, s * D / 2 - .002, x + .018, H - .01, s * D / 2 + .004)
            m.m('gold', '#a88a48'); m.box(x - .022, H - .09, s * D / 2, x + .022, H - .05, s * (D / 2 + .009)); m.m('leather', '#4a3020')
    m.m('gold', '#a88a48'); m.box(-W / 2 - .002, .01, -.004, W / 2 + .002, H + .002, .004)
    rb(m, 0, H - .03, D / 2, .05, .035, .012, .004)
    handle(m, H, spec=('leather', '#3a2618'), mount=('gold', '#a88a48'))


@thing('groceries')
def _(m):
    w, d, h = .14, .09, .36
    def ring(y, k=1., j=0.):
        P = [(-w, -d), (0, -d - j), (w, -d), (w - .02, 0), (w, d), (0, d + j), (-w, d), (-w + .02, 0)]
        return np.array([(x * k, y, z * k) for x, z in P])
    rings = [ring(0, .97), ring(.02), ring(.15, 1.02, .012), ring(.28, 1.03, .014), ring(h, 1.04, .01)]
    m.m('matte', '#b08a5a')
    R_ = np.array(rings)
    for j in range(8):
        G = np.stack([R_[:, j], R_[:, (j + 1) % 8]], 1)
        if j in (0, 1, 4, 5): continue
        m.sheet(G, lambda c: c * [1, 0, 1], both=True)
    for a, b, s in ((4, 6, 1), (0, 2, -1)):
        G = R_[:, [a, a + 1, b]]
        if s < 0: G = G[:, ::-1]
        m.m('look_atlas'); m.sheet(G, (0, 0, s), guv(R('grocery'), len(G), 3))
        m.m('matte', '#8a6a44'); m.sheet(G - [0, 0, s * .002], (0, 0, -s))
    m.m('matte', '#a07c50'); m.face(R_[0], (0, -1, 0))
    m.m('matte', '#3a2a1a'); m.face(R_[2] * [.95, 1, .95], (0, 1, 0))
    # contents
    with m.at(-.06, .2, -.03, rz=.12):
        m.m('plastic', '#d8502a'); rb(m, 0, 0, 0, .13, .25, .05, .003); front(m, 'cereal', 0, .16, .026, .125, .17); back(m, 'cereal', 0, .16, -.026, .125, .17)
    with m.at(.07, .25, .02, rz=-.3):
        m.m('matte', '#c89050'); m.lathe([(0, 0), (.03, .02), (.032, .2), (.02, .25), (0, .26)], 10)
        m.m('matte', '#e0c090')
        for i in range(4):
            with m.at(0, .13 + i * .03, .028, rz=.6): m.box(-.015, -.004, -.004, .015, .004, .004, bev=-1)
    m.m('matte', '#5a8a3a')
    for i in range(5): m.rod((.02 + i * .012, .25, -.05), (.0 + i * .02, .45 + (i % 2) * .03, -.06), .008, 5)
    m.m('matte', '#3e6a2a')
    for i in range(6): m.ball(.0 + (i % 3) * .04, .46 + (i // 3) * .02, -.06 + (i % 2) * .02, .025, 6)


@thing('parcel')
def _(m):
    """A long bundle wrapped in brown paper and tape."""
    m.m('matte', '#a8845a'); pillow(m, 0, 0, 0, .15, .15, .45, 5, .35, 20, 10)
    m.m('plastic', '#c8b088')
    for z in (-.14, .0, .14):
        P = rrect(.153, .153, .03, 3, 0, .075)
        G = np.array([[(x, y, z + o) for x, y in np.vstack([P, P[:1]])] for o in (-.022, .022)])
        m.sheet(G, lambda c: c - [0, .075, z])
    m.m('matte', '#8a6a44')
    for s in (1, -1): m.tube([(-.05, .03, s * .222), (0, .075, s * .227), (.05, .03, s * .222)], .003, 4)


@thing('carrier', False)
def _(m):
    """Pet carrier, door toward +Z."""
    W, H, L = .2, .36, .3
    m.m('plastic', '#6a5a48'); slabx(m, rrect(2 * W, 2 * L, .04), 0, .17, .015, 2, True)
    m.m('plastic', '#cfc2a8')
    # upper shell as walls around an opening
    slabx(m, rrect(2 * W + .02, 2 * L + .02, .045), .16, .185, .008, 1, True)
    rings = []
    for y, k in ((.185, 1), (.3, .95), (H, .85)):
        P = rrect(2 * W * k, 2 * L * (k * .5 + .5), .04); rings.append(np.c_[P[:, 0], np.full(len(P), y), -P[:, 1]])
    loft(m, rings, caps=(False, True))
    m.m('matte', '#0c0a08'); m.box(-.14, .04, L - .01, .14, .3, L + .004, bev=-1)
    for s in (1, -1):
        for i in range(7):
            z = -.18 + i * .06; m.box(s * (W - .02), .22, z - .012, s * (W - .004), .29, z + .012, bev=-1)
    m.m('chrome', '#b8b8b8')
    for x in np.linspace(-.13, .13, 8): m.rod((x, .045, L + .01), (x, .295, L + .01), .003, 4, caps=False)
    for y in (.05, .13, .21, .29): m.rod((-.135, y, L + .01), (.135, y, L + .01), .003, 4, caps=False)
    m.m('plastic', '#3a3a3a')
    for s in (1, -1):
        for z in (-.2, .2): rb(m, s * (W + .01), .15, z, .02, .045, .04, .005)
    handle(m, H - .005, .14, .04, ('plastic', '#3a3a3a'), ('plastic', '#3a3a3a'))


# ---------------------------------------------------------------- gadgets
@thing('cellphone')
def _(m):
    """Brick phone."""
    m.m('plastic', '#3a3a3c'); rb(m, 0, 0, 0, .062, .21, .042, .006, 2)
    rb(m, 0, .15, .012, .058, .06, .03, .008, 2)
    rb(m, 0, 0, .012, .058, .035, .026, .006)
    front(m, 'keys', 0, .093, .0215, .054, .112)
    m.m('matte', '#0a0a0a')
    for i in range(4): m.box(-.012, .17 + i * .006, .026, .012, .173 + i * .006, .028, bev=-1); m.box(-.01, .01 + i * .005, .024, .01, .012 + i * .005, .026, bev=-1)
    m.m('rubber', '#151515'); m.lathe([(.008, .2), (.007, .23), (.005, .235), (.0045, .3), (.006, .305), (0, .31)], 8, .018, 0, -.005)
    m.m('plastic', '#2a2a2c'); rb(m, 0, .01, -.024, .056, .13, .012, .004)


@thing('beeper')
def _(m):
    m.m('plastic', '#1c1c1e'); rb(m, 0, 0, 0, .052, .07, .018, .005, 2)
    front(m, 'beeper', 0, .035, .0095, .044, .058)
    m.m('plastic', '#2c2c30'); rb(m, 0, .012, -.012, .03, .05, .005, .002)
    m.m('dimglow', '#ff2010'); m.ball(.018, .066, .009, .002, 6)


@thing('handset')
def _(m):
    """Classic telephone handset; ear and mouth pieces face +Z."""
    m.m('plastic', '#cbbd9c')
    path = spline([(0, .03, .0), (0, .07, -.018), (0, .11, -.022), (0, .15, -.018), (0, .19, .0)], 4)
    sweep(m, path, circle(1, 12, ry=.7), up=(0, 0, 1), scale=[.02 - .006 * math.sin(PI * i / (len(path) - 1)) for i in range(len(path))])
    for y, a in ((.03, .25), (.19, -.25)):
        with m.at(0, y, -.005, rx=PI / 2 + a):
            m.m('plastic', '#cbbd9c'); m.lathe([(0, -.015), (.02, -.012), (.03, .005), (.031, .025), (.028, .03), (0, .03)], 18)
            m.m('matte', '#3a342a')
            for i in range(7):
                t = i * TAU / 6; r = .01 if i < 6 else 0; m.cyl(r * math.cos(t), .0295, r * math.sin(t), .0025, .0012, 6)
    m.m('plastic', '#b8aa8a')
    m.tube([(.008 * math.cos(i * 1.2), .012 - i * .0012, -.01 + .008 * math.sin(i * 1.2)) for i in range(30)], .0025, 4)


@thing('remote')
def _(m):
    m.m('plastic', '#1e1e20'); rb(m, 0, 0, 0, .052, .02, .18, .007, 2)
    topf(m, 'remote', 0, .0205, 0, .044, .16)
    m.m('gloss', '#400808'); m.box(-.015, .006, -.0915, .015, .014, -.089, bev=-1)


@thing('tape')
def _(m):
    m.m('plastic', '#262628'); rb(m, 0, 0, 0, .1, .064, .012, .002)
    m.extrude([(-.035, 0), (.035, 0), (.03, .013), (-.03, .013)], -.0075, .0075)
    front(m, 'tape', 0, .032, .0065, .096, .06); back(m, 'tape', 0, .032, -.0065, .096, .06)


@thing('boombox')
def _(m):
    W, H, D = .52, .24, .12
    m.m('plastic', '#2a2a2e'); rb(m, 0, .01, 0, W, H, D, .012, 2)
    front(m, 'boom', 0, .01 + H / 2, D / 2 + .001, W - .03, H - .03)
    for s in (1, -1):
        with m.at(s * .165, .1, D / 2, rx=PI / 2):
            m.m('chrome', '#b0b0b0'); m.lathe([(.078, 0), (.078, .008), (.072, .012), (.068, .006)], 24)
        m.m('look_atlas'); disc(m, s * .165, .1, D / 2 + .007, .07, R('speaker'))
        m.m('plastic', '#111111'); m.ball(s * .165, .1, D / 2 + .004, .02, 10, sz=.5)
        rb(m, s * .2, 0, 0, .05, .012, .08, .003)
    m.m('chrome', '#b8b8b8')
    for i in range(6): rb(m, -.07 + i * .028, H + .008, .02, .024, .012, .03, .002)
    for x in (-.2, .2): m.cyl(x, H + .008, .02, .015, .015, 12)
    m.m('plastic', '#1a1a1c')
    for s in (1, -1): rb(m, s * .24, H - .02, -.02, .02, .08, .03, .005)
    rb(m, 0, H + .05, -.02, .5, .022, .03, .008)
    m.m('chrome', '#c0c0c0'); m.rod((-.22, H + .02, -.05), (.2, H + .02, -.05), .004, 5)


# ---------------------------------------------------------------- paper
def paper(m, n, w, h, curl=.01, backc='#e8e4d8', y=0, z=0, nx=5, ny=7):
    G = np.array([[((i / (nx - 1) - .5) * w, y + j / (ny - 1) * h, z + curl * ((i / (nx - 1) - .5) ** 2 * 4 - .3) + curl * .5 * math.sin(j / (ny - 1) * 3)) for i in range(nx)] for j in range(ny)])
    m.m('look_atlas'); m.sheet(G, (0, 0, 1), guv(R(n), ny, nx))
    m.m('matte', backc); m.sheet(G - [0, 0, .0006], (0, 0, -1))


@thing('sheet', ao=False)
def _(m): paper(m, 'sheet', .21, .28, .012)


@thing('photo', ao=False)
def _(m): paper(m, 'photo', .1, .14, .004, '#f0ece4', nx=3, ny=4)


@thing('envelope')
def _(m):
    m.m('matte', '#c8a870'); pillow(m, 0, 0, 0, .24, .3, .022, 8, .15, 24, 8)
    front(m, 'envelope', 0, .15, .0115, .225, .285)


@thing('clipboard')
def _(m):
    m.m('wood', '#8a6440'); slabz(m, rrect(.23, .32, .012, 3, 0, .16), -.004, .004, .002, 1, True, True)
    paper(m, 'form', .2, .265, .001, y=.015, z=.006, nx=2, ny=2)
    m.m('chrome', '#c0c0c0'); rb(m, 0, .27, .01, .1, .035, .012, .004); m.rod((-.05, .305, .012), (.05, .305, .012), .007, 8)
    m.tube([(-.03, .31, .01), (-.02, .335, .008), (.02, .335, .008), (.03, .31, .01)], .003, 4)


@thing('record')
def _(m):
    m.m('matte', '#1a1a1a'); m.box(-.155, 0, -.003, .155, .31, .003)
    front(m, 'record', 0, .155, .0035, .31, .31); back(m, 'record', 0, .155, -.0035, .31, .31)


@thing('menu')
def _(m):
    m.m('vinyl', '#7a201c'); rb(m, 0, 0, 0, .24, .34, .01, .003)
    front(m, 'menu', 0, .17, .0055, .232, .33); back(m, 'menu', 0, .17, -.0055, .232, .33)


@thing('notepad', False)
def _(m):
    m.m('matte', '#3a3a3a'); m.box(-.061, 0, -.091, .061, .003, .091)
    m.m('matte', '#eee8d0'); m.box(-.06, .003, -.09, .06, .014, .09)
    topf(m, 'notepad', 0, .0145, 0, .12, .18)
    m.m('vinyl', '#6a1a1a'); m.box(-.061, .002, -.092, .061, .016, -.075)


@thing('cash')
def _(m):
    for i in range(6):
        with m.at(0, i * .0018, 0, ry=(i % 3 - 1) * .05):
            m.m('matte', '#b8c0a4'); m.box(-.078, 0, -.033, .078, .0016, .033, skip='t' if i == 5 else '')
            if i == 5: topf(m, 'cash', 0, .0016, 0, .156, .066)


@thing('wallet')
def _(m):
    m.m('leather', '#4a3222'); rb(m, 0, 0, 0, .11, .09, .02, .006, 2)
    m.m('matte', '#a08060')
    P = rrect(.1, .08, .006, 2, 0, .045)
    for s in (1, -1): m.tube(np.c_[np.vstack([P, P[:1]]), np.full(len(P) + 1, s * .0102)], .0008, 3)
    m.m('matte', '#b8c0a4'); m.box(-.045, .085, -.002, .04, .096, .002, bev=-1)


# ---------------------------------------------------------------- tools and weapons
@thing('pistol')
def _(m):
    """A 1911-style pistol: barrel along +Z."""
    steel = ('metal', '#3a3c40')
    m.m(*steel)
    slabside(m, [(-.05, .088), (.14, .088), (.14, .112), (.135, .118), (-.045, .118), (-.05, .112)], -.012, .012, .004, 1)
    slabside(m, [(-.06, .082), (-.045, .09), (.12, .09), (.12, .078), (.05, .076), (.0, .074), (-.012, .0), (-.058, .0), (-.042, .07)], -.011, .011, .003, 1)
    m.tube([(0, .076, .045), (0, .055, .045), (0, .05, .03), (0, .052, -.002)], .004, 5)
    m.box(-.003, .058, .012, .003, .076, .018)
    m.box(-.003, .118, .125, .003, .124, .135); m.box(-.008, .118, -.04, .008, .124, -.03)
    m.beam((0, .1, -.05), (0, .112, -.064), .007, .008)
    m.m('matte', '#050505'); m.rod((0, .104, .139), (0, .104, .1415), .006, 10)
    for i in range(6): m.box(-.0125, .094, -.04 + i * .005, .0125, .112, -.038 + i * .005, bev=-1)
    m.m('wood', '#5a2e18'); slabside(m, [(-.052, .008), (-.016, .008), (-.004, .07), (-.038, .07)], -.015, .015, .002, 1)


@thing('crowbar')
def _(m):
    m.m('enamel', '#7a2418')
    path = [(0, -.08, 0), (0, .3, 0), (0, .66, 0)] + [(0, .66 + .06 * math.sin(a), .06 - .06 * math.cos(a)) for a in np.linspace(.3, PI * .95, 8)]
    m.tube(path, .011, 6, caps=True)
    m.m('metal', '#8a8a8a')
    blade(m, [(0, .67, .12), (0, .64, .118), (0, .62, .11)], [.012, .014, .014], [.01, .005, .002])
    blade(m, [(0, -.07, 0), (0, -.11, -.005), (0, -.14, -.02)], [.011, .014, .015], [.01, .005, .002])


@thing('bat')
def _(m):
    """Cricket bat."""
    m.m('rubber', '#1e2a5a'); m.lathe([(0, -.06), (.018, -.058), (.017, -.04)] + [(.0165 + .001 * (i % 2), -.03 + i * .02) for i in range(12)] + [(.016, .22)], 10)
    # blade: flat face toward +Z, ridged spine behind
    def sec(y, w, d): return np.array([(-w, y, .012), (w, y, .012), (w, y, -.012), (w * .5, y, -d * .7), (0, y, -d), (-w * .5, y, -d * .7), (-w, y, -.012)])
    S = [sec(.2, .018, .02), sec(.25, .05, .03), sec(.3, .054, .04), sec(.6, .054, .055), sec(.7, .054, .05), sec(.8, .052, .03), sec(.82, .04, .02)]
    m.m('oak', '#d8c098')
    S = np.array(S)
    for j in range(7): m.sheet(np.stack([S[:, j], S[:, (j + 1) % 7]], 1), lambda c: (c - [0, 0, -.01]) * [1, 0, 1])
    m.face(S[-1], (0, 1, 0))
    m.m('enamel', '#a01c1c'); m.box(-.03, .3, .012, .03, .4, .0135, bev=-1)
    m.m('enamel', '#e8e0c8'); m.box(-.02, .33, .013, .02, .37, .0145, bev=-1)


@thing('sword')
def _(m):
    """A curved sabre."""
    P = [(0, .14 + t * .74, -.08 * t * t) for t in np.linspace(0, 1, 12)]
    m.m('chrome', '#d0d4d8'); blade(m, P, [.017] * 9 + [.015, .01, .001], [.004] * 11 + [.001], side=(0, 0, 1), edge=-.4)
    m.m('leather', '#1a1412'); m.lathe([(.014, -.06)] + [(.016 + .0015 * (i % 2), -.05 + i * .015) for i in range(12)] + [(.015, .13)], 10)
    m.m('gold', '#c0a050')
    m.ball(0, -.07, 0, .02, 10)
    m.rbox(-.012, .125, -.06, .012, .142, .06, .006)
    m.tube(spline([(0, .135, .055), (0, .08, .075), (0, 0, .07), (0, -.06, .04), (0, -.07, .01)], 4), .006, 6)


@thing('shears')
def _(m):
    for s in (1, -1):
        with m.at(0, .25, s * .006, rz=s * .16):
            m.m('chrome', '#d0d4d8')
            blade(m, [(0, -.05, 0), (0, .3, 0), (0, .6, 0), (0, .78, 0)], [.035, .032, .022, .002], [.006, .006, .005, .002], edge=s * .6)
            m.m('enamel', '#c01818')
            m.rod((0, -.03, 0), (0, -.3, 0), .018, 8)
            m.tube([(.075 * math.cos(a), -.4 + .1 * math.sin(a), 0) for a in np.linspace(0, TAU, 21)], .018, 8)
    m.m('gold', '#c0a050'); m.rod((0, .25, -.02), (0, .25, .02), .02, 10)


@thing('mallet')
def _(m):
    """Claw hammer."""
    m.m('oak', '#b88a58'); soft(m, [(.001, -.06), (.9, -.058), (1, -.04), (.85, .1), (.75, .2), (.85, .29)], 10, .013, .018)
    m.m('rubber', '#1a1a1a'); soft(m, [(.001, -.062), (1.05, -.06), (1.1, -.04), (.98, .08), (.8, .09)], 10, .013, .018)
    m.m('metal', '#7a7c80')
    rb(m, 0, .275, 0, .03, .04, .04, .005)
    with m.at(0, .295, .015, rx=PI / 2): m.lathe([(.014, 0), (.012, .02), (.017, .035), (.017, .048), (0, .048)], 12, smooth=False)
    for s in (1, -1): blade(m, [(s * .008, .3, -.015), (s * .008, .295, -.05), (s * .007, .275, -.08)], [.012, .008, .002], .006, side=(0, 1, 0))


@thing('trident')
def _(m):
    m.m('gold', '#c8a040')
    m.lathe([(0, -.82), (.02, -.78), (.014, -.74), (.014, .95), (.025, .97), (.02, 1.0), (0, 1.0)], 10)
    for y in (.2, .3, .4): torus(m, 0, y, 0, .016, .005, 10, 4)
    m.tube(spline([(-.13, 1.12), (-.12, 1.02), (0, .99), (.12, 1.02), (.13, 1.12)], 5) @ np.array([[1, 0, 0], [0, 1, 0.]]), .012, 8)
    for x, h in ((-.13, 1.3), (0, 1.38), (.13, 1.3)):
        y0 = 1.1 if x else .99
        m.rod((x, y0, 0), (x, h - .08, 0), .011, 8)
        blade(m, [(x, h - .12, 0), (x, h - .1, 0), (x, h - .06, 0), (x, h + .02, 0)], [.035, .03, .018, .001], [.006, .01, .008, .001])


@thing('pencil')
def _(m):
    m.m('rubber', '#d88080'); m.cyl(0, 0, 0, .004, .01, 8)
    m.m('metal', '#b0a080'); m.cyl(0, .01, 0, .0044, .012, 8)
    m.m('enamel', '#e0a820'); m.lathe([(.0042, .022), (.0042, .157)], 6, smooth=False)
    m.m('matte', '#d8b088'); m.lathe([(.0042, .157), (.0013, .171)], 6)
    m.m('matte', '#222222'); m.lathe([(.0013, .171), (0, .177)], 6)


@thing('brush')
def _(m):
    m.m('enamel', '#7a1a14'); m.lathe([(0, 0), (.004, .005), (.008, .15), (.009, .19)], 8)
    m.m('chrome', '#c0c0c0'); soft(m, [(1, .185), (1.1, .21), (1.3, .235)], 10, .012, .007, 3)
    m.m('matte', '#d8c8a0'); soft(m, [(1.25, .235), (1.35, .255)], 10, .012, .007, 3)
    m.m('gloss', '#c02060'); soft(m, [(1.36, .255), (1.3, .275), (.9, .29), (.01, .295)], 10, .012, .007, 3)


@thing('plank', False)
def _(m):
    m.m('oak', '#c8a878'); rb(m, 0, 0, 0, .9, .04, .09, .004)
    m.m('metal', '#888888')
    for x in (-.38, .38):
        for z in (-.02, .02): m.cyl(x, .039, z, .005, .002, 6)


# ---------------------------------------------------------------- keepsakes
@thing('coffeecan')
def _(m):
    wrap(m, 'can', [(.078, .008), (.078, .165)], 28)
    m.m('chrome', '#b8b8b8')
    m.lathe([(0, .002), (.076, 0), (.08, .003), (.08, .008), (.078, .01)], 28)
    m.lathe([(.078, .163), (.0805, .166), (.0805, .172), (.077, .173)], 28)
    m.m('enamel', '#2a4a9a'); m.lathe([(.081, .168), (.082, .172), (.081, .182), (.074, .183), (.07, .179), (0, .179)], 28)


@thing('urn')
def _(m):
    m.m('gold', '#b08c50')
    m.lathe([(0, 0), (.07, 0), (.072, .012), (.06, .02)] + sm([(.045, .03), (.04, .05), (.07, .08), (.1, .14), (.095, .19), (.06, .235), (.05, .25)], 3) + [(.062, .255), (.062, .265), (.05, .268)], 28)
    m.lathe(sm([(.058, .266), (.055, .28), (.03, .3), (.012, .31)], 3) + [(.018, .325), (.012, .338), (0, .342)], 28)
    m.m('gold', '#6a5030')
    for y, r in ((.14, .1), (.19, .095)): torus(m, 0, y, 0, r, .004, 28, 5)
    for s in (1, -1): m.tube(spline([(s * .055, .24, 0), (s * .11, .26, 0), (s * .125, .21, 0), (s * .095, .18, 0)], 4), .007, 6)


@thing('shades')
def _(m):
    for s in (1, -1):
        P = np.array([(s * (.033 + .028 * math.cos(a)), .022 + (.02 if math.sin(a) > 0 else .024) * math.sin(a)) for a in np.linspace(0, TAU, 17)[:-1]])
        m.m('window', '#1a1208'); m.face(np.c_[P, np.zeros(16)], (0, 0, 1)); m.face(np.c_[P, np.full(16, -.001)], (0, 0, -1))
        m.m('enamel', '#4a2a12'); m.tube(np.c_[np.vstack([P, P[:1]]), np.zeros(17)], .0028, 5)
        m.tube([(s * .06, .03, 0), (s * .07, .03, -.01), (s * .072, .028, -.11), (s * .068, .005, -.135)], .0025, 4)
    m.tube([(-.008, .03, 0), (0, .034, .002), (.008, .03, 0)], .0025, 4)


@thing('phones')
def _(m):
    m.m('chrome', '#c0c0c0')
    for z in (-.006, .006): m.tube([(.092 * math.cos(a), .01 + .115 * math.sin(a), z) for a in np.linspace(0, PI, 17)], .0025, 4)
    for s in (1, -1):
        with m.at(s * .09, 0, 0, rz=s * PI / 2):
            m.m('matte', '#e07a20'); m.lathe([(.0, .012), (.026, .012), (.032, .004), (.03, -.006), (0, -.006)], 16)
            m.m('plastic', '#222222'); m.lathe([(0, -.015), (.022, -.014), (.026, -.006), (.02, -.004)], 16)


# ---------------------------------------------------------------- food
@thing('burger')
def _(m):
    bun = '#c8883e'
    m.m('matte', bun); m.lathe([(0, 0), (.045, 0), (.054, .008), (.054, .018), (.05, .022), (0, .022)], 18)
    m.m('matte', '#4a2a18'); m.lathe([(0, .022), (.055, .023), (.058, .032), (.055, .041), (0, .042)], 14)
    m.m('wax', '#f0b020')
    with m.at(ry=.4): m.box(-.046, .041, -.046, .046, .044, .046, bev=-1)
    m.m('wax', '#c02a1a'); m.cyl(.005, .044, 0, .045, .008, 14)
    m.m('matte', '#6aa040')
    A = np.linspace(0, TAU, 29); G = np.array([[(r * np.cos(a), .054 + (.004 * math.sin(a * 9) if r > .05 else 0), r * np.sin(a)) for a in A] for r in (.03, .062)])
    m.sheet(G, (0, 1, 0), both=True)
    m.m('enamel', bun); m.lathe([(0, .056), (.054, .056)] + sm([(.057, .062), (.05, .078), (.03, .09), (0, .094)], 2), 18)
    m.m('matte', '#f0e0b0'); r = random.Random(2)
    for i in range(14):
        a, d = r.uniform(0, TAU), r.uniform(0, .04); y = .094 - (d / .05) ** 2 * .016
        m.ball(d * math.cos(a), y, d * math.sin(a), .0025, 4, sy=.6)


@thing('pancakes', False)
def _(m):
    m.m('ceramic', '#f0ece2'); m.lathe([(0, .004), (.07, 0), (.08, .004), (.13, .016), (.132, .02), (.09, .01), (0, .009)], 28)
    m.m('ceramic', '#8a3a2a'); m.lathe([(.124, .0192), (.116, .0172)], 28)
    r = random.Random(4)
    for i in range(4):
        x, z, y = r.uniform(-.006, .006), r.uniform(-.006, .006), .01 + i * .017
        m.m('matte', '#d8a860'); m.lathe([(.08, y), (.09, y + .005), (.09, y + .012), (.082, y + .017)], 22, x, 0, z)
        with m.at(x, y + .017, z, rx=-PI / 2): m.m('look_atlas'); disc(m, 0, 0, 0, .083, R('cake'), 22)
    m.m('gloss', '#7a3a0a'); m.lathe([(.06, .0785), (.04, .081), (0, .081)], 18)
    for a in (.3, 1.9, 3.5, 5.):
        m.tube([(.05 * math.cos(a), .08, .05 * math.sin(a)), (.088 * math.cos(a), .078, .088 * math.sin(a)), (.094 * math.cos(a), .05, .094 * math.sin(a)), (.095 * math.cos(a), .015, .095 * math.sin(a))], [.006, .007, .005, .006], 5)
    m.lathe([(.11, .014), (.09, .013)], 20)
    m.m('wax', '#f8e8a0')
    with m.at(0, .08, 0, ry=.5): rb(m, 0, 0, 0, .035, .012, .03, .004)


# ---------------------------------------------------------------- rugs
def rug(m, surf, w, l, t, fringe, wave=0., seed=1):
    r = np.random.default_rng(seed); nx, nz = 13, 17
    X, Z = np.meshgrid(np.linspace(-w, w, nx), np.linspace(l, -l, nz))
    Y = t + wave * (np.sin(X * 3.1 + seed) * np.sin(Z * 2.3) * .5 + .5) * (np.abs(X) < w) * (np.abs(Z) < l)
    if wave: Y = Y + wave * 3 * np.exp(-((X - w) ** 2 + (Z - l * .6) ** 2) / .05)
    G = np.stack([X, Y, Z], -1)
    m.m(surf); m.sheet(G, (0, 1, 0), guv((0, 0, 1, 1), nz, nx))
    edge = np.concatenate([G[0], G[1:, -1], G[-1, -2::-1], G[-2::-1, 0]])
    m.m('carpet', '#5a2a20'); m.sheet(np.array([edge * [1, 0, 1], edge]), lambda c: c * [1, 0, 1])
    m.face([(-w, .002, -l), (w, .002, -l), (w, .002, l), (-w, .002, l)], (0, -1, 0))
    m.m('cloth', '#d8ccb0'); V_, T_ = [], []
    n = int(2 * w / .018)
    for s in (1, -1):
        for i in range(n):
            x = -w + .01 + i * (2 * w - .02) / (n - 1); L = fringe * r.uniform(.85, 1.1); dx = r.uniform(-.012, .012); o = len(V_)
            V_ += [(x - .005, t * .6, s * l), (x + .005, t * .6, s * l), (x + dx + .004, .003, s * (l + L)), (x + dx - .004, .003, s * (l + L))]
            T_ += [(o, o + 2, o + 1), (o, o + 3, o + 2)] if s > 0 else [(o, o + 1, o + 2), (o, o + 2, o + 3)]
    V_ = np.array(V_); m.add(V_, T_, np.tile([0, 1., 0], (len(V_), 1)))


@thing('rug', False, ao=False)
def _(m): rug(m, 'look_rug', 1.2, 1.6, .012, .07, .004)


@thing('rug2', False, ao=False)
def _(m): rug(m, 'look_rug2', 1.4, 1.9, .012, .1)


@thing('rugroll')
def _(m):
    """The finer rug rolled up along Z."""
    n = 60; A = np.linspace(0, TAU * 3.2, n); Rr = .05 + .11 * A / A[-1]
    sp = np.c_[Rr * np.cos(A), Rr * np.sin(A)]
    zs = np.linspace(-1.1, 1.1, 6)
    G = np.array([[(x, y, z) for x, y in sp] for z in zs])
    m.m('look_rug2'); m.sheet(G, lambda c: c * [1, 1, 0], guv((0, 0, 1, 1), 6, n))
    G2 = G * [.93, .93, 1]
    m.m('carpet', '#6a2a24'); m.sheet(G2, lambda c: -c * [1, 1, 0])
    for z, s in ((-1.1, -1), (1.1, 1)):
        m.sheet(np.array([np.c_[sp, np.full(n, z)], np.c_[sp * .93, np.full(n, z)]]), (0, 0, s))
    m.m('cloth', '#c8b890')
    for z in (-.6, .6):
        with m.at(0, 0, z, rx=PI / 2): torus(m, 0, 0, 0, .158, .008, 20, 4)


# ---------------------------------------------------------------- odds
@thing('tumbleweed', False)
def _(m):
    r = random.Random(3); C = np.array([0, .4, 0.])
    rv = lambda: np.array([r.uniform(-1, 1) for _ in range(3)])
    def keep(q):
        c = q - C; n = np.linalg.norm(c); return C + c / n * min(n, .4)
    def branch(p, d, L, rad, depth):
        pts = [p]
        for i in range(3):
            d = nrm(d + rv() * .7); c = pts[-1] - C
            if np.linalg.norm(c) > .3: d = nrm(d - nrm(c) * .8)
            pts.append(keep(pts[-1] + d * L / 3))
        m.tube(pts, np.linspace(rad, rad * .55, 4), 3)
        if depth:
            for i in (1, 2, 3): branch(pts[i], nrm(d + rv()), L * .65, rad * .65, depth - 1)
    for i in range(12):
        m.m('matte', r.choice(['#9a8058', '#8a7048', '#a89068', '#7a6444']))
        branch(np.array([0, .05, 0.]), nrm(rv() * [1, .3, 1] + [0, .8, 0]), .5, .01, 2)
    for i in range(40):  # tangled outer twigs
        a = nrm(rv()); t = nrm(np.cross(a, rv())); rr = r.uniform(.25, .39)
        m.m('matte', r.choice(['#9a8058', '#a89068', '#8a7048']))
        m.tube([keep(C + nrm(a * math.cos(u) + t * math.sin(u)) * rr + rv() * .03) for u in np.linspace(0, r.uniform(1, 2.2), 6)], .005, 3)


@thing('marmot')
def _(m):
    """A ferret, stretched along Z."""
    fur, pale, dark = col('#b8a080'), col('#e0d4bc'), col('#4a3a2c')
    path = spline([(0, .05, -.2), (0, .075, -.12), (0, .085, -.02), (0, .075, .08), (0, .09, .15), (0, .1, .19)], 4)
    rad = np.interp(np.linspace(0, 1, len(path)), [0, .1, .3, .6, .8, 1], [.02, .042, .048, .045, .034, .032])
    m.m('fleece', 1.)
    k = mark(m); m.tube(path, rad, 12, caps=True)
    recolor(m, lambda v, n, c: np.where((n[:, 1] > .2)[:, None], fur * .8, pale), k)
    m.m('fleece', 1.)
    k = mark(m)
    with m.at(0, .1, .2):
        m.ball(0, 0, 0, .036, 12, sy=.85, sz=1.25); m.ball(0, -.008, .04, .02, 10, sz=1.3)
    recolor(m, lambda v, n, c: np.where(((v[:, 2] > .215) & (v[:, 2] < .235) & (v[:, 1] > .095))[:, None], dark, pale), k)
    m.m('gloss', '#d89090'); m.ball(0, .094, .266, .007, 6)
    m.m('gloss', '#080808')
    for s in (1, -1): m.ball(s * .022, .108, .228, .006, 6)
    k = mark(m); m.m('fleece', 1.)
    for s in (1, -1):
        m.ball(s * .028, .128, .185, .013, 8, sz=.5)
    recolor(m, lambda v, n, c: np.broadcast_to(pale * .9, v.shape), k)
    k = mark(m)
    for s in (1, -1):
        for z in (-.12, .1): m.tube([(s * .025, .06, z), (s * .03, .025, z + .01), (s * .03, .008, z + .025)], [.016, .012, .011], 6, caps=True)
    m.tube(spline([(0, .05, -.19), (0, .04, -.24), (.015, .03, -.28), (.03, .03, -.31)], 3), np.linspace(.02, .006, 10), 8, caps=True)
    recolor(m, lambda v, n, c: np.broadcast_to(dark * 1.3, v.shape), k)


@thing('powerchair', False)
def _(m):
    """Motorised wheelchair. Seat at 0.5 m, armrests at 0.72, joystick under the right hand."""
    hide, frame = ('leather', '#2a2422'), ('chrome', '#c4c4c4')
    m.m(*hide)
    rb(m, 0, .41, .02, .5, .1, .5, .04, 2)
    with m.at(0, .46, -.22, rx=-.12):
        rb(m, 0, 0, -.05, .5, .62, .1, .04, 2)
        for i in range(4): rb(m, 0, .08 + i * .13, -.01, .42, .12, .03, .014)
        rb(m, 0, .66, -.04, .28, .16, .09, .04, 2)
        m.m(*frame)
        for s in (1, -1):
            m.rod((s * .06, .6, -.05), (s * .06, .68, -.05), .008, 6)
            m.tube([(s * .25, -.1, -.08), (s * .25, .6, -.08), (s * .25, .64, -.12), (s * .25, .64, -.24)], .013, 8)
            m.m('rubber', '#151515'); m.rod((s * .25, .64, -.14), (s * .25, .64, -.26), .018, 8); m.m(*frame)
    for s in (1, -1):
        x = s * .285
        m.m(*hide); rb(m, x, .69, .0, .07, .045, .42, .02, 2)
        m.m(*frame)
        m.tube([(x, .3, -.2), (x, .69, -.18), (x, .69, .16), (x, .66, .2), (x, .38, .22), (x, .38, -.22)], .013, 8)
        m.tube([(s * .2, .4, .24), (s * .18, .3, .36), (s * .15, .12, .46)], .013, 8)
        m.m('metal', '#3a3a3c')
        with m.at(s * .12, .1, .5, rx=-.15): rb(m, 0, 0, 0, .16, .015, .16, .005)
        # drive wheel
        with m.at(s * .33, .17, -.12, rz=-s * PI / 2):
            m.m('rubber', '#1a1a1a'); m.lathe([(.11, -.035), (.15, -.035), (.17, -.015), (.17, .015), (.15, .035), (.11, .035)], 24)
            m.m('metal', '#9a9a9a'); m.lathe([(.115, .03), (.08, .02), (.04, .035), (0, .04)], 24); m.lathe([(0, -.03), (.115, -.03)], 24)
        with m.at(s * .24, .09, .3, rz=-s * PI / 2):
            m.m('rubber', '#1a1a1a'); m.lathe([(.05, -.02), (.085, -.02), (.09, 0), (.085, .02), (.05, .02)], 16)
            m.m('metal', '#9a9a9a'); m.lathe([(.055, .02), (0, .025)], 16); m.lathe([(0, -.02), (.055, -.02)], 16)
        m.m(*frame); m.rod((s * .24, .09, .3), (s * .24, .24, .27), .012, 6); m.rod((s * .24, .24, .27), (s * .27, .38, .2), .012, 6)
    m.m('enamel', '#3a3e48'); rb(m, 0, .16, -.05, .46, .2, .46, .03, 2)
    m.m('metal', '#2a2a2a'); rb(m, 0, .36, 0, .5, .05, .48, .01)
    m.m('plastic', '#1a1a1a'); rb(m, -.285, .7, .24, .07, .05, .1, .012)
    m.m(*frame); m.rod((-.285, .69, .18), (-.285, .71, .22), .01, 6)
    m.m('rubber', '#111111'); m.rod((-.285, .75, .24), (-.285, .79, .245), .006, 6); m.ball(-.285, .795, .245, .014, 8)
    m.m('dimglow', '#30ff40'); m.ball(-.265, .751, .27, .005, 6)
