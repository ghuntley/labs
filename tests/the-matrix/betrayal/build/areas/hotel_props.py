"""Surfaces, scanned props and fittings of the derelict Lafayette."""
import math
import numpy as np
import mats, craft, scans, arch, decay
from mats import surf, M, E
from craft import lod_item, lods, rrect, circle, spline, fillet
from props import P, item, pi
from geo import hexc

surf('hotel_wall', 'plaster', 2.6, '#d8d4bc', k='m', pom=0.01)
surf('hotel_rubble', 'concrete', 1.2, k='m')
surf('hotel_join', 'painted', 1.4, '#c8c6b0')
surf('hotel_floor', 'stone', 1.5, '#c8c4b4', k='p', pom=0.004, shadow=0.5)
M('htrim3', 'hotel_wall', 2.6, '#c4c0a8'); M('hjoin2', 'hotel_join', 1.4, '#9a9a84', 's'); M('hjoin3', 'hotel_join', 1.4, '#7a6a58', 's'); M('hpale', 'hotel_join', 1.4, '#e4e6d0', 's'); M('hrail', 'hotel_join', 1.4, '#8a8070', 's')
M('hstone', 'plaster', 1.5, '#b4ae98', 'g'); M('hstone2', 'plaster', 1.5, '#a09a84', 'g')
M('hcarpet', 'carpet2', 1.6, '#a08078')
E('hsky', '#dfe4d0', 1.6)

K = {}


def stock(G, name, which):
    A = scans.Atlas(G, name, px=1024, kind='wood')
    K.clear()
    dust = dict(sat=0.55, gain=0.8)
    def g(n, ident, px=256, tris=1500, lo=None, **kw):
        if n in which: kw.setdefault('grade', dust); K[n] = A.get(ident, px=px, tris=tris, lo=lo or tris // 3, **kw)
    g('frame', 'fancy_picture_frame_02', 384, 3000, 900, grade=dict(sat=0.7, gain=0.85))
    g('case', 'vintage_suitcase', 256, 900, 300, part='suitcase_01', grade=dict(sat=0.6, gain=1.3))
    g('bag', 'cement_bag', 192, 500, 200, grade=dict(sat=0.25, gain=0.75))
    g('ladder', 'wooden_ladder', 256, 1500, 500)
    g('toolbox', 'metal_toolbox', 192, 900, 300)
    g('chand', 'Chandelier_03', 256, 4000, 1200, origin='top', glass=None, grade=dict(sat=0.5, gain=0.45))
    g('fallen', 'Chandelier_02', 256, 3500, 1000, origin='centre', glass=None, grade=dict(sat=0.5, gain=0.8))
    g('chair', 'painted_wooden_chair_02', 192, 1200, 400)
    g('chest', 'wooden_crate_01', 192, 800, 300)
    g('can', 'can_rusted', 96, 300, 100)
    g('hammer', 'sledgehammer_01', 96, 400, 150, grade=dict(sat=0.3, gain=0.6))
    g('jerry', 'metal_jerrycan', 128, 600, 200, grade=dict(sat=0.4, gain=0.6))
    return A


def put(n, x=0, y=0, z=0, **kw): return K[n].put(x, y, z, **kw)


def panel(G, m, x, y, w, h, z=0.0, col=None, b=0.035, dp=0.022):
    """An applied moulding around a wall panel, centred on x and standing on y."""
    n = G.q(2, 1); cy = y + h / 2
    R = lambda i, d: (lambda Q: np.column_stack([Q, np.full(len(Q), z + d)]))(rrect(w - 2 * i, h - 2 * i, 0.004, n, x, cy))
    if G.hi: G.loft(m, [R(0, 0), R(0.004, dp * 0.6), R(b * 0.4, dp), R(b * 0.7, dp * 0.7), R(b, dp * 0.5), R(b * 1.05, 0)], col)
    else: G.loft(m, [R(0, 0), R(b * 0.4, dp), R(b, 0)], col)


def architrave(G, m, w, h, col=None, wd=0.16, dp=0.05):
    """Moulded door surround with plinth blocks, centred on x=0."""
    prof = [(0, 0), (0, dp * 0.5), (wd * 0.15, dp * 0.6), (wd * 0.3, dp * 0.5), (wd * 0.6, dp * 0.75), (wd * 0.75, dp), (wd * 0.92, dp), (wd, dp * 0.6), (wd, 0)]
    if not G.hi: prof = [prof[0], prof[1], prof[5], prof[6], prof[8]]
    for s in (-1, 1):
        rings = [np.array([(s * (w / 2 + o), y, d) for o, d in prof]) for y in (0.25, h)]
        G.loft(m, rings, col, closed=False, flip=s > 0)
        G.bx(m, s * (w / 2 + wd / 2), 0, dp * 0.6, wd + 0.02, 0.26, dp * 1.2, col, r=0.008, skip='nb')
    rings = [np.array([(x, h + o, d) for o, d in prof]) for x in (-w / 2 - wd, w / 2 + wd)]
    G.loft(m, rings, col, closed=False)


def column(G, h=3.4, r=0.2, m='htrim3'):
    """Engaged column on a square plinth, fluted on high tiers."""
    G.bx(m, 0, 0, 0, r * 2.7, 0.42, r * 2.7, r=0.012); G.bx(m, 0, 0.42, 0, r * 2.9, 0.05, r * 2.9, r=0.012)
    G.turn(m, 0, 0.47, 0, [(r * 1.3, 0), (r * 1.35, 0.04), (r * 1.15, 0.08), (r * 1.2, 0.12), (r * 1.02, 0.17)], n=G.q(32, 14), smooth=G.q(3, 1), cap=False)
    L = h - 0.47 - 0.17 - 0.4; n = G.q(80, 14)
    def f(u, v):
        a = -u * math.tau; rr = r * (1 - 0.12 * v ** 1.5) * (1 - (0.07 * np.clip(np.cos(a * 20) * 1.6, 0, 1) if G.hi else 0))
        return np.cos(a) * rr, 0.64 + v * L, np.sin(a) * rr
    G.surf(m, f, n, G.q(4, 1))
    G.turn(m, 0, 0.64 + L, 0, [(r * .88, 0), (r * .95, 0.03), (r * .9, 0.06), (r * 1.05, 0.2), (r * 1.35, 0.3)], n=G.q(32, 14), smooth=G.q(3, 1), cap=False)
    G.bx(m, 0, h - 0.1, 0, r * 2.9, 0.1, r * 2.9, r=0.01)


def scaffold(G, w, h, d, col='#8a8a80'):
    """Tube scaffold with couplers, braces and boards."""
    n = G.q(8, 5); xs = (-w / 2, w / 2); zs = (-d / 2, d / 2); lv = [0.25, 1.25, h - 0.1]
    for x in xs:
        for z in zs:
            G.rod('galv', (x, 0, z), (x, h, z), 0.024, col, n=n); G.box('iron', x, 0, z, 0.14, 0.01, 0.14)
            for y in lv:
                if G.hi: G.box('iron', x, y - 0.04, z, 0.07, 0.08, 0.07, bev=0.01)
        G.rod('galv', (x, 0.3, -d / 2), (x, h - 0.2, d / 2), 0.02, col, n=n)
        for y in lv: G.rod('galv', (x, y + 0.05, -d / 2 - 0.05), (x, y + 0.05, d / 2 + 0.05), 0.022, col, n=n)
    for y in lv:
        for z in zs: G.rod('galv', (-w / 2 - 0.08, y, z), (w / 2 + 0.08, y, z), 0.022, col, n=n)
    G.rod('galv', (-w / 2, 0.3, d / 2 + 0.04), (w / 2, 1.2, d / 2 + 0.04), 0.02, col, n=n)
    k = max(2, round(d / 0.22))
    for i in range(k): G.box('planks', G.r(-.05, .05), 1.32, -d / 2 + (i + .5) * d / k, w + 0.3, 0.04, d / k - 0.01, G.r(0.6, 0.9))


def paintcan(G, x, y, z, col='#8a8a80', s=1.0):
    n = G.q(18, 8); r, h = 0.085 * s, 0.19 * s
    G.lathe('galv', x, y, z, [(r, 0), (r, h), (r * .95, h), (r * .95, h - 0.01), (0, h - 0.01)], col, n=n)
    G.cyl('paper', x, y + h * 0.2, z, r * 1.01, h * 0.55, G.pick(['#7a6a50', '#5a6a70', '#8a5a48']), n=n, cap=False)
    if G.hi: G.tube('iron', [(x + math.cos(t) * r, y + h * 0.8 + math.sin(t) * r * 0.9, z + math.sin(t) * 0.03) for t in np.linspace(0, pi, 9)], 0.003, n=4)


TURNED = [(0.034, 0), (0.036, 0.03), (0.024, 0.06), (0.03, 0.09), (0.043, 0.17), (0.04, 0.24), (0.026, 0.36), (0.017, 0.5), (0.016, 0.56), (0.026, 0.58), (0.026, 0.6), (0.018, 0.62), (0.022, 0.66), (0.032, 0.69), (0.032, 0.72)]
RAILP = [(-0.035, -0.03), (0.035, -0.03), (0.05, -0.01), (0.055, 0.015), (0.04, 0.035), (0, 0.042), (-0.04, 0.035), (-0.055, 0.015), (-0.05, -0.01)]


def _baluster(g, n, prof):
    g.box('hotel_join', 0, -0.06, 0, 0.08, 0.18, 0.08, skip='b')
    g.lathe('hotel_join', 0, 0.12, 0, prof, n=n, cap=False, sharp=60)
    g.box('hotel_join', 0, 0.84, 0, 0.07, 0.06, 0.07, skip='tb')


def balustrade(G, a, b, hgt=0.95, lod=False, gap=0.16):
    """Painted turned balusters under a moulded handrail."""
    a, b = np.array(a, float), np.array(b, float); L = np.linalg.norm(b - a); n = max(2, int(L / (gap * (2 if lod else 1))))
    for i in range(n + 1):
        p = a + (b - a) * i / n
        if lod: G.box('paint', p[0], p[1], p[2], 0.04, hgt - 0.1, 0.04, '#a8a490', skip='tb'); continue
        with G.at(*p, sc=(1, hgt / 0.92, 1)):
            with G.tier('hi'): craft.instance(G, 'bal', lambda g: _baluster(g, 8, TURNED), G.r(0.7, 0.85))
            with G.tier('lo'): craft.instance(G, 'balL', lambda g: _baluster(g, 7, TURNED[::2]), G.r(0.7, 0.85))
    up = np.array([0, hgt, 0])
    if lod: G.tube('hjoin2', [a + up, b + up], 0.045, n=6)
    else: G.sweep('hrail', RAILP, [a + up, b + up])
    G.sweep('hotel_join', [(-0.06, -0.04), (0.06, -0.04), (0.06, 0.02), (0.04, 0.04), (-0.04, 0.04), (-0.06, 0.02)], [a, b])


def newel(G, p):
    x, y, z = p
    G.box('hotel_join', x, y, z, 0.2, 1.08, 0.2, bev=0.015); G.box('hotel_join', x, y, z, 0.25, 0.22, 0.25, bev=0.015)
    G.box('hpale', x, y + 1.08, z, 0.27, 0.06, 0.27, bev=0.015); G.box('hotel_join', x, y + 1.02, z, 0.23, 0.06, 0.23, bev=0.01)
    G.lathe('hpale', x, y + 1.14, z, [(0.07, 0), (0.04, 0.04), (0.08, 0.1), (0.07, 0.16), (0.02, 0.2), (0, 0.21)], n=12, cap=False)
    for k in range(4):
        with G.at(x, y, z, ry=k * pi / 2): G.box('hjoin2', 0, 0.32, 0.1, 0.12, 0.62, 0.012, skip='n')


def flight(G, S):
    """A flight with a deep plastered stringer on the well side, banded with mouldings."""
    (x, y, z), (w, rise, L) = S['p'], S['s']
    _flight(G, S)
    with G.at(x, y, z, ry=S['r']):
        sx = 1 if abs(G.world((1, 0, 0))[0]) < abs(x) else -1; X = sx * (w / 2 - 0.08)
        a, b = np.array([X + sx * 0.07, 0, -L / 2]), np.array([X + sx * 0.07, rise, L / 2])
        G.side2d('htrim3', [(-L / 2, -0.75), (L / 2, rise - 0.75), (L / 2, rise - 0.3), (-L / 2, -0.3)], X - 0.07, X + 0.07)
        if S.get('lod'): return
        for dy, prof in ((0.1, [(0, -0.05), (0.03, -0.04), (0.04, 0), (0.02, 0.03), (0, 0.03)]), (-0.3, [(0, -0.03), (0.025, -0.02), (0.025, 0.02), (0, 0.03)]), (-0.72, [(0, -0.04), (0.04, -0.03), (0.05, 0.01), (0.02, 0.05), (0, 0.06)])):
            G.sweep('hpale' if dy > 0 else 'hotel_join', [(o * sx, u) for o, u in (prof if sx > 0 else prof[::-1])], [a + [0, dy, 0], b + [0, dy, 0]], caps=False)


def _newel(G, p): newel(G, p)


_flight = arch.stairs
arch.balustrade = balustrade; arch.newel = _newel; arch.stairs = flight
M('marble', 'plaster', 1.5, '#b0aa94', 'g'); M('carpet_red', 'carpet', 1.5, '#4a3a30')


def tangle(G, w, h, d, col='#7a7464', th=0.035, loops=9, seed=0, m='cloth'):
    """A heap of heavy hose or rope dropped in loops."""
    g = np.random.default_rng(seed); n = G.q(16, 8) * loops; t = np.linspace(0, loops * math.tau, n); p = g.random(5) * 6
    R = 0.6 + 0.4 * np.sin(t * 0.37 + p[0]); lift = (np.sin(t / loops * 0.5) ** 2)
    X = np.cos(t) * R * w / 2 + 0.12 * w * np.sin(t * 0.23 + p[1]); Z = np.sin(t * 1.0 + 0.8 * np.sin(t * 0.5 + p[2])) * R * d / 2
    Y = th + h * lift * (0.55 + 0.45 * np.sin(t * 1.3 + p[3])) * (1.1 - 0.5 * np.hypot(X / (w / 2), Z / (d / 2)).clip(0, 1))
    P = np.stack([X, Y, Z], 1)
    G.tube(m, P, th, col, n=G.q(8, 5), cap=True)
    G.ball(m, 0, h * 0.3, 0, w * 0.22, 0.25, n=8, sy=h / w * 1.2, sz=d / w)


def rack(G, w=0.7, h=2.2, d=0.5):
    """A dark equipment stand crowded with hanging leads."""
    n = G.q(8, 5)
    for x in (-w / 2, w / 2):
        for z in (-d / 2, d / 2): G.box('iron', x, 0, z, 0.04, h, 0.04, skip='tb')
    for y in (0.15, 0.75, 1.35, 1.95):
        G.box('iron', 0, y, 0, w, 0.03, d)
        if y < 1.9:
            for i in range(2): G.bx('satin', -w / 4 + i * w / 2, y + 0.03, 0, w * 0.42, G.r(0.18, 0.4), d * 0.8, G.pick(['#2a2c2a', '#3a3a34', '#4a463c']), r=0.01)
    for k in range(G.q(12, 6)):
        c = ['#8a8478', '#2e2e2a', '#a8481e', '#6a665c', '#9a8a60', '#3a3a36'][k % 6]; x0 = G.r(-w / 2, w / 2); y0 = G.r(1.2, 2.2); lo = G.r(0.05, 0.8); x1 = x0 + G.r(-0.4, 0.4); zf = d / 2 + G.r(0.03, 0.12)
        decay.cord(G, [(x0, y0, 0), (x0, y0 - 0.05, zf), ((x0 + x1) / 2, lo, zf + 0.05), (x1, y0 - 0.3, zf), (x1, y0 - 0.25, 0)], G.r(0.007, 0.013), c, wob=0.01, seed=k)
    for k in range(G.q(5, 3)):
        x0 = -w / 2 + G.r(-0.05, 0.1); z0 = G.r(-d / 2, d / 2)
        decay.cord(G, [(x0 + 0.1, 2.0, z0), (x0 - 0.04, 1.9, z0), (x0 - 0.06, 1.0, z0 + 0.05), (x0 - 0.12, 0.1, z0 + 0.1), (x0 - 0.4, 0.015, z0 + 0.3)], 0.01, ['#8a8478', '#a8481e', '#2e2e2a'][k % 3], wob=0.015, seed=20 + k)


@lod_item('rubble')
def _(G, w, h, d, o): decay.heap(G, w, h, d, n=int(14 + w * d * 16), bricks=0.2, laths=3, seed=G.rng.randrange(99))


def sofa_sheet(g):
    decay.sheet(g, 2, 0.55, 1, '#b0a898', 2)
    with g.at(0, 0, -0.3): decay.sheet(g, 1.92, 1, 0.42, '#b0a898', 3, pool=0.05)


@item('sheeted')
def _(G, w, h, d, o):
    c = G.r(0.85, 1.0); low = w > 1.5 and h < 1.5
    make = sofa_sheet if low else (lambda g: decay.sheet(g, 1, 1, 1, '#b0a898', 4))
    with G.at(sc=(w / 2, h, d) if low else (w, h, d)):
        with G.tier('hi'): craft.instance(G, 'sheetL' if low else 'sheetT', make, c)
        with G.tier('lo'), G.tint(c): make(G)


@lod_item('scaffold')
def _(G, w, h, d, o): scaffold(G, w, h, d)


@lod_item('cables')
def _(G, w, h, d, o):
    for k, c in enumerate(['#a8481e', '#a88a50', '#3a3a36']):
        with G.at(k * 0.12 - 0.12, k * 0.01, 0): decay.coil(G, 0.26 - k * 0.03, 4, c, 0.012, k, [(0.5, 0.015, 0.25 + k * .08), (0.9, 0.015, 0.1 * k)])


@lod_item('toppled')
def _(G, w, h, d, o):
    if 'chair' in K:
        with G.at(0, 0.3, 0, rz=pi / 2 - 0.08): put('chair', 0, -0.5, 0, h=1.0)
    else:
        with G.at(0, 0.22, 0, rz=pi / 2 - 0.1), G.at(0, -0.45, 0): P['chair'](G, 0.45, 0.9, 0.45, {})
    with G.at(0.4, 0, 0.3, ry=1): G.box('planks', 0, 0, 0, 0.9, 0.04, 0.15)
    decay.lath(G, (-0.5, 0.01, 0.4), (0.2, 0.03, 0.6))


def drape(G, x, h, w, col, seed=0, z=0.16, drop=0.0):
    """A heavy curtain hanging in deep, uneven folds, pooling a little at the floor. `drop` lets one corner slip its rings."""
    base = np.array(hexc(col)); sd = int(abs(seed) * 10) + 1
    def ph(u, v): return u * w * 6 * math.tau + 4.5 * craft.noise3(np.stack([u * 2.5, v * 1.2, u * 0], -1), sd) + 1.2 * craft.noise3(np.stack([u * 7, v * 3, u * 0], -1), sd + 1)
    def f(u, v):
        p = ph(u, v); amp = 0.08 * (0.6 + 0.6 * (1 - v)) * (0.7 + 0.6 * (0.5 + craft.noise3(np.stack([u * 4, v * 0.8, u * 0], -1), sd + 2)))
        slip = drop * u ** 1.6
        return x + (u - 0.5) * w * (1 + 0.12 * (1 - v) ** 3) - slip * 0.3 * v, 0.02 + v * (h - slip), z + amp * (np.sin(p) + 0.35 * np.sin(p * 2.1 + 1) + 0.2 * np.sin(p * 3.3 + v * 9)) + 0.08 * np.maximum(0, 0.08 - v) / 0.08
    def shade(u, v):
        stain = 1 + 0.25 * craft.fbm(np.stack([u * w * 3, v * h * 2, u * 0], -1), sd)
        return base * ((0.6 + 0.4 * (0.5 + 0.5 * np.sin(ph(u, v)))) * (0.75 + 0.25 * np.clip(v * 4, 0, 1)) * stain)[..., None]
    G.surf('cloth2', f, G.q(int(w * 60), int(w * 24)), G.q(20, 6), shade, uv=(w * 1.6, h))
