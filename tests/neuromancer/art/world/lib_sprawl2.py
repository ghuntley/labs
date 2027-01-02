# Hero props for the loft and Metro Holografix.
import math, random
import numpy as np
import scene
from scene import *
from kit import piece, family
import art, bl, sprawlart
from lib_sprawl import LK, L, lc, both, sx_, soft, ground, organic, blobform, folded


def front(g, x, y, z, w, h, i, c='#ffffff'): g.panel(art.M('sp_fronts', c), x, y, z, w, h, 0, art.sub(i, 2, 8))
def mag(g, i, w=0.22, d=0.28, M_=None, c='#ffffff'):
    g.add(art.M('sp_mags', c), quad((-w / 2, 0, d / 2), (w, 0, 0), (0, 0, -d), uv=art.sub(i)), M_)


def unit(g, R, w, h, d, i=None, c=None, knobs=True):
    """A chassis of rack equipment with a faceplate, handles and knobs."""
    c = c or R.choice(['#8a8678', '#3a3c40', '#6a6458', '#a8a294', '#2c2e30', '#5a645c', '#7a4a38'])
    g.cb(enamel(c), 0, 0, 0, w, h, d, min(0.012, h * 0.1))
    front(g, 0, h / 2, d / 2 + 0.003, w * 0.94, h * 0.88, R.randrange(16) if i is None else i)
    if knobs:
        for k in range(R.randint(1, 3)):
            r = min(h * 0.22, R.uniform(0.012, 0.03)); g.cyl(plastic('#1a1a1a', 0.4), R.uniform(-w * 0.4, w * 0.4), h * R.uniform(0.35, 0.65), d / 2, r, 0.02, 8, axis='z', caps='t')
        if w > 0.35 and R.random() < 0.3:
            for s in (-1, 1): g.pipe(chrome(r=0.3), [(s * w * 0.46, h * 0.2, d / 2), (s * w * 0.46, h * 0.2, d / 2 + 0.035), (s * w * 0.46, h * 0.8, d / 2 + 0.035), (s * w * 0.46, h * 0.8, d / 2)], 0.006, 0.01, 4)


def crt(g, w, h, d, body, screen=None, c='#ffffff', lo=False):
    """A deep cathode-ray monitor with a tapered back."""
    g.cb(body, 0, 0, d * 0.3, w, h, d * 0.4, 0.02, seg=1 if lo else 2)
    a = rrect(w * 0.92, h * 0.9, 0.04, 2, 0, h / 2); b = rrect(w * 0.45, h * 0.45, 0.02, 2, 0, h * 0.45)
    g.add(body, loft([np.c_[b, np.full(len(b), -d / 2)], np.c_[a, np.full(len(a), d * 0.12)]]))
    g.cc(plastic('#141414', 0.5), 0, h * 0.54, d / 2, w * 0.86, h * 0.78, 0.01, 0.004)
    m = art.scr(screen, 1.5, c=c, z=1.0) if screen else Mat('plain', '#1c2422', 0.12)
    u, v = np.meshgrid(np.linspace(-1, 1, 4 if lo else 7), np.linspace(-1, 1, 4 if lo else 6))
    P = np.stack([u * w * 0.38, h * 0.55 + v * h * 0.33, d / 2 + 0.006 + 0.015 * (1 - (u ** 2 + v ** 2) / 2)], -1)
    g.add(m, grid(P, np.stack([u / 2 + 0.5, v / 2 + 0.5], -1)))
    g.cyl(plastic('#888888'), w * 0.36, h * 0.07, d / 2, 0.012, 0.012, 8, axis='z')


# ------------------------------------------------------------------ the loft
@piece(cell=0.3)
def sp_bedslab(g):
    """Wide pink temperfoam slab with Molly's black silk sleeping bag. Head toward -z."""
    w, l, h = 2.1, 2.2, 0.24
    m = rbox(w, h, l, 0.05, 2, sub=0.3).copy(); m.P[:, 1] += h / 2
    top = m.P[:, 1] > h * 0.8
    dent = np.exp(-(((m.P[:, 0] - 0.4) / 0.35) ** 2 + ((m.P[:, 2] - 0.1) / 0.8) ** 2)) * 0.03
    m.P[top, 1] -= dent[top]; g.add(cloth('#c88a90', 'fabric'), resmooth(m))
    for s in (-1, 1): g.add(cloth('#b8b0a8'), pillow(0.7, 0.42, 0.15, 12), xf(s * 0.5, h + 0.06, -l / 2 + 0.3, s * 0.12))
    col_ = [rbox(w, h, l, 0.05, 1).xf(T(0, h / 2, 0)), ground(), sphere(0.25).xf(xf(-0.5, h - 0.12, 0.5, s=(1.6, 0.8, 1.0)))]
    c = bl.cloth(1.5, 1.7, (-0.55, h + 0.25, 0.35), col_, n=32, frames=50, ry=0.25, jitter=0.2, seed=31, stiff=3.0)
    both(g, Mat('leather', '#1a1a20', r=0.3), c)


@piece()
def sp_nylonbag(g):
    """Identical black nylon bags from Paris."""
    n = cloth('#222428', 'weave'); g.add(n, displace(soft(0.7, 0.34, 0.36, 0.5, 18, 10), 0.012, 6, 1), T(0, 0.17, 0))
    g.cc(chrome(r=0.3), 0, 0.342, 0, 0.5, 0.006, 0.012, 0)
    for s in (-1, 1):
        g.add(cloth('#3a3c40'), soft(0.05, 0.35, 0.37, 0.5, 8, 10), T(s * 0.16, 0.17, 0))
        g.tube(cloth('#3a3c40'), spline([(-0.16, 0.3, s * 0.1), (0, 0.46, s * 0.04), (0.16, 0.3, s * 0.1)], 6), 0.012, 5)


@piece()
def sp_openbag(g):
    """An unpacked bag: green t-shirt, books, tapes, origami paper."""
    n = cloth('#222428', 'weave'); g.add(n, soft(0.7, 0.2, 0.4, 0.4, 16, 8), T(0, 0.1, 0))
    g.add(n, soft(0.68, 0.04, 0.38, 0.4, 12, 6), xf(0, 0.3, -0.3, rx=1.0))
    folded(g, -0.15, 0.17, 0, 0.3, 0.26, ['#2a2a2e', '#3c7a48'], 2)
    for i in range(3): g.cb(plastic(['#a03030', '#d0c8b0', '#305080'][i]), 0.15, 0.18 + i * 0.018, 0.05, 0.11, 0.017, 0.07, 0.002)
    g.cb(Mat('paper', '#c8b8d8'), 0.5, 0, 0.1, 0.16, 0.01, 0.16, 0); g.cb(cloth('#6a2a2a'), 0.15, 0.18, -0.1, 0.2, 0.04, 0.14, 0.004)


def _foam(g, seed):
    """Abstract white foam packing."""
    R = random.Random(seed); f = Mat('foam', '#e8e6e0')
    w, d = R.uniform(0.5, 0.7), R.uniform(0.35, 0.5)
    base = rbox(w, 0.16, d).xf(T(0, 0.08, 0))
    cuts = [rbox(w * 0.6, 0.2, d * 0.55).xf(T(R.uniform(-0.05, 0.05), 0.16, 0)), cyl(0.07, 0.3, 12).xf(T(w * 0.36, 0.04, d * 0.2)), rbox(0.12, 0.3, 0.2).xf(T(-w * 0.4, 0.1, -d * 0.3))]
    g.add(f, bl.cut(base, *cuts, bev=0.008, seg=1))
family('sp_foam0', _foam, 1); family('sp_foam1', _foam, 2)


@piece()
def sp_beads(g):
    R = random.Random(3); ms = []
    for _ in range(40):
        a, r = R.uniform(0, TAU), abs(R.gauss(0, 0.35)); ms.append(sphere(0.012, 5, 3).xf(T(math.cos(a) * r, 0.01, math.sin(a) * r)))
    g.add(Mat('foam', '#f0f0ec'), join(ms))


@piece()
def sp_film(g):
    """Crumpled plastic film."""
    c = bl.cloth(0.9, 0.7, (0, 0.2, 0), [ground(4), sphere(0.12).xf(xf(0.1, -0.05, 0, s=(2, 1, 1)))], n=16, frames=35, jitter=0.2, seed=41)
    g.add(glass('#e0e8f0', 0.35, 0.15), c)


@piece()
def sp_worktable(g):
    """Long worktable on steel trestles, 4.4 x 1.0, top at 0.8."""
    top = Mat('ply', '#c8b8a0'); st = painted('#3a4048', 0.45, 0.8)
    g.cb(top, 0, 0.75, 0, 4.4, 0.05, 1.0, 0.008, seg=2); g.cb(Mat('rubber', '#2a3a34', 0.7), -0.25, 0.8, 0.15, 1.3, 0.004, 0.55, 0)
    for x in (-1.9, 0, 1.9):
        for s in (-1, 1): g.beam(st, (x, 0, s * 0.42), (x, 0.75, s * 0.3), 0.05, 0.05)
        g.cb(st, x, 0.7, 0, 0.05, 0.05, 0.8, 0.005); g.cb(st, x, 0.2, 0, 0.04, 0.04, 0.78, 0.005)
    g.cb(st, 0, 0.2, 0, 3.8, 0.04, 0.04, 0.005); g.cb(top, 1.0, 0.24, 0, 1.6, 0.03, 0.7, 0.005)
    # power strip and cable gutter
    g.cb(st, 0, 0.62, -0.42, 3.6, 0.08, 0.1, 0.005)
    g.cb(plastic('#d8d4c8'), 0.6, 0.8, -0.42, 0.4, 0.04, 0.06, 0.006); g.cb(glow('#ff3020', 3, z=1.0), 0.77, 0.84, -0.42, 0.02, 0.005, 0.02, 0)


@piece()
def sp_sony(g):
    """Broadcast monitor showing the rainbow maze."""
    g.cb(plastic('#2a2a2c'), 0, 0, 0, 0.3, 0.06, 0.3, 0.01)
    with g.at(0, 0.06, 0): crt(g, 0.56, 0.48, 0.5, plastic('#4a4a48', 0.45), 'sp_maze')
    L(g, (0, 0.32, 0.5), '#c080ff', 0.5, rad=0.2, vol=0)


@piece()
def sp_crtmap(g):
    crt(g, 0.44, 0.4, 0.42, plastic('#b8b0a0', 0.45), 'sp_libmap'); L(g, (0, 0.22, 0.45), '#4080ff', 0.4, rad=0.15, vol=0)


def _rackunit(g, seed, n):
    R = random.Random(seed); y = 0
    for i in range(n):
        w, h, d = R.uniform(0.42, 0.5), R.choice([0.09, 0.13, 0.18]), 0.36
        with g.at(R.uniform(-0.02, 0.02), y, R.uniform(-0.02, 0.02), R.uniform(-0.05, 0.05)): unit(g, R, w, h, d)
        g.cb(glow(R.choice(['#ff3020', '#30ff60', '#ffb020']), 3, z=1.0), w * 0.38, y + h * 0.7, d / 2 + 0.02, 0.01, 0.01, 0.01, 0)
        y += h
for i, n in enumerate((1, 2, 4, 7)): family(f'sp_unit{i}', _rackunit, 50 + i, n)


@piece()
def sp_takeout(g):
    """Cartons of rice and foam trays of sushi."""
    R = random.Random(8); wh = Mat('paper', '#e8e4dc')
    for i, (x, z) in enumerate(((0, 0), (0.14, 0.05), (0.05, 0.15), (-0.1, 0.12))):
        with g.at(x, 0, z, R.uniform(0, 3)):
            g.add(wh, cyl(0.05, 0.11, 4, r2=0.07).xf(Ry(PI / 4)))
            g.cyl(Mat('plain', '#a02020', 0.7), 0, 0.04, 0, 0.058, 0.03, 4, r2=0.063, caps='')
            for s in (-1, 1):
                with g.at(0, 0.11, s * 0.05, rx=s * 0.5): g.cc(wh, 0, 0.025, 0, 0.09, 0.05, 0.003, 0)
    for s in (-1, 1): g.rod(wood('#c8a878'), (0.0 + s * 0.01, 0.08, 0), (0.05 + s * 0.015, 0.28, 0.03), 0.004, 4)
    with g.at(0.4, 0, 0.05, 0.3):
        g.cb(plastic('#181818', 0.4), 0, 0, 0, 0.24, 0.025, 0.16, 0.006)
        for i in range(5):
            x = -0.08 + (i % 3) * 0.07; z = -0.035 + (i // 3) * 0.07
            g.add(Mat('plain', '#f0ece0', 0.7), soft(0.05, 0.025, 0.03, 0.6, 8, 6), T(x, 0.037, z)); g.add(Mat('plain', ['#e87040', '#b02a30'][i % 2], 0.4), soft(0.058, 0.01, 0.034, 0.6, 8, 4), T(x, 0.052, z))


@piece()
def sp_bikebottle(g):
    g.lathe(plastic('#d8c020', 0.4), 0, 0, 0, [(0, 0), (0.035, 0), (0.037, 0.08), (0.032, 0.1), (0.037, 0.12), (0.037, 0.18), (0.03, 0.2)], 14)
    g.lathe(plastic('#202020'), 0, 0.2, 0, [(0.032, 0), (0.03, 0.02), (0.01, 0.03), (0.008, 0.05), (0, 0.05)], 12)


@piece()
def sp_disks(g):
    """A dozen disks of corporate ice."""
    g.cb(plastic('#202024', 0.3), 0, 0, 0, 0.26, 0.03, 0.12, 0.005)
    for i in range(12):
        c = ['#c02020', '#2060c0', '#d0a020', '#20a060', '#e0e0e0', '#8030a0'][i % 6]
        with g.at(-0.11 + i * 0.02, 0.02, 0, rz=0.0, rx=-0.15): g.cb(plastic(c, 0.3), 0, 0, 0, 0.006, 0.09, 0.09, 0)


@piece()
def sp_inducer(g):
    """Transdermal inducer with fine red leads, beside a clear cast."""
    g.cb(plastic('#c8c8c0', 0.4), 0, 0, 0, 0.24, 0.08, 0.16, 0.012, seg=2); g.floor(art.scr('data3', 1.2, z=1.0), -0.09, -0.05, 0.03, 0.05, 0.082, uv=(0, 0, 1, 1))
    for i in range(3): g.cyl(plastic('#303030'), 0.07, 0.08, -0.04 + i * 0.04, 0.012, 0.012, 8)
    g.add(glass('#c8e0f0', 0.3), lathe([(0.07, 0), (0.065, 0.2), (0.08, 0.4), (0.1, 0.6)], 14, -2.2, 2.2), xf(0.3, 0.08, 0.1, 0.4, rz=-PI / 2))
    for i in range(4): g.tube(rubber('#c01818'), spline([(0.12, 0.04, -0.04 + i * 0.025), (0.2, 0.01, i * 0.04), (0.3, 0.01, 0.1 + i * 0.03), (0.4 + i * 0.06, 0.12, 0.05)], 5), 0.003, 4)


@piece()
def sp_punchbag(g):
    """Heavy bag; origin at the hook."""
    l = leather('#5a1c18'); g.lathe(l, 0, -1.9, 0, [(0, 0), (0.15, 0.01), (0.19, 0.08), (0.19, 1.1), (0.16, 1.18), (0, 1.2)], 20)
    for y in (-1.7, -0.9): g.cyl(leather('#1a1a1a'), 0, y, 0, 0.195, 0.06, 20, caps='')
    for i in range(4): a = i * TAU / 4; g.rod(steel(), (math.cos(a) * 0.17, -0.75, math.sin(a) * 0.17), (0, -0.35, 0), 0.008, 4)
    g.rod(steel(), (0, -0.35, 0), (0, 0, 0), 0.01, 4)


@piece()
def sp_target(g):
    """Throwing board on an easel, studded with stars."""
    w = wood('#6a5038')
    for s in (-1, 1): g.beam(w, (s * 0.4, 0, 0.1), (s * 0.15, 1.9, -0.1), 0.05)
    g.beam(w, (0, 0, -0.6), (0, 1.8, -0.1), 0.05)
    g.cyl(wood('#8a6a48'), 0, 1.35, -0.08, 0.45, 0.1, 28, axis='z')
    m = cap(circle(0.44, 28), 0.023); m.UV = m.P[:, :2] / 0.88 + 0.5; g.add(art.M('sp_target'), m, T(0, 1.35, 0))
    R = random.Random(4)
    star = [((0.06 if i % 2 == 0 else 0.022) * math.cos(i * PI / 5), (0.06 if i % 2 == 0 else 0.022) * math.sin(i * PI / 5)) for i in range(10)]
    for _ in range(5):
        with g.at(R.gauss(0, 0.12), 1.35 + R.gauss(0, 0.12), 0.06, R.uniform(1.2, 1.9), rz=R.uniform(0, 3)): g.ext(chrome(r=0.2), star, 0.004)


@piece()
def sp_rail(g):
    """Pipe clothes rail hung with dark jackets."""
    R = random.Random(6); p = iron('#2a2a2c')
    g.pipe(p, [(-0.8, 0, 0), (-0.8, 1.75, 0), (0.8, 1.75, 0), (0.8, 0, 0)], 0.018, 0.08)
    for s in (-1, 1): g.rod(p, (s * 0.8, 0.02, -0.25), (s * 0.8, 0.02, 0.25), 0.018)
    for i in range(7):
        x = -0.6 + i * 0.19 + R.uniform(-0.03, 0.03); L_ = R.uniform(0.65, 1.15)
        m = R.choice([leather('#1a1a1c'), leather('#3a2420'), cloth('#3a4030', 'tweed'), cloth('#5a1a24'), cloth('#2a3040', 'tweed')])
        with g.at(x, 1.68, 0, R.uniform(-0.25, 0.25)):
            secs = []
            for t, hw, th in ((0, 0.08, 0.03), (0.08, 0.24, 0.05), (0.3, 0.23, 0.06), (0.7, 0.21, 0.06), (1.0, 0.24, 0.07)):
                q = np.linspace(0, TAU, 12, endpoint=False); secs.append(np.c_[np.cos(q) * th, np.full(12, -t * L_), -np.sin(q) * hw][::1])
            g.add(m, displace(loft(secs[::-1]), 0.015, 8, i))
            for s in (-1, 1): g.tube(m, [(0, -0.08, s * 0.22), (0.01, -0.35, s * 0.27), (0.03, -0.62, s * 0.26)], [0.05, 0.045, 0.04], 8)
            g.rod(chrome(r=0.3), (0, 0, 0), (0, 0.07, 0), 0.004, 4)


@piece()
def sp_weights(g):
    """Bench and dumbbells."""
    g.add(leather('#1c1c1c'), cushion(1.2, 0.08, 0.32, 0.2), T(0, 0.4, 0))
    for s in (-1, 1): g.cb(iron(), s * 0.45, 0, 0, 0.05, 0.4, 0.05, 0.005); g.cb(iron(), s * 0.45, 0, 0, 0.05, 0.04, 0.4, 0.005)
    for i in range(3):
        with g.at(-0.4 + i * 0.4, 0.08, 0.45, i * 0.7):
            g.rod(chrome(r=0.3), (-0.15, 0, 0), (0.15, 0, 0), 0.015)
            for s in (-1, 1): g.cyl(iron('#202020'), s * 0.12 - 0.03, 0, 0, 0.08, 0.06, 8, axis='x', bev=0.01)


@piece()
def sp_mat(g):
    g.cb(rubber('#2c3440', 0.8), 0, 0, 0, 2.4, 0.03, 1.8, 0.01); g.floor(rubber('#3a4454', 0.8), -0.01, -0.9, 0.01, 0.9, 0.031)


@piece()
def sp_spooltable(g):
    """Cable drum used as a table, top at 0.76."""
    w = wood('#9a7a58')
    g.cyl(w, 0, 0, 0, 0.55, 0.06, 32, bev=0.01); g.cyl(w, 0, 0.7, 0, 0.58, 0.06, 32, bev=0.01); g.cyl(w.k(0.8), 0, 0.06, 0, 0.28, 0.64, 20, caps='')
    for i in range(6): g.torus(rubber('#a04020' if i % 3 == 0 else '#1a1a1a'), 0, 0.15 + i * 0.07, 0, 0.31, 0.035, 20, 6)
    g.cyl(iron(), 0, 0.76, 0, 0.06, 0.004, 12)
    for i in range(6): a = i * TAU / 6; g.cyl(steel(), math.cos(a) * 0.22, 0.76, math.sin(a) * 0.22, 0.015, 0.01, 6)


@piece()
def sp_fan(g):
    """Ceiling fan; origin at the hub."""
    g.cyl(iron(), 0, -0.1, 0, 0.14, 0.16, 16, bev=0.03)
    for i in range(4):
        with g.at(ry=i * PI / 2):
            with g.at(0.65, 0, 0, rx=0.2): g.cc(wood('#5a4030'), 0, 0, 0, 1.0, 0.015, 0.2, 0.005)


@piece()
def sp_coil(g):
    """Loose coil of cable on the floor."""
    t = np.linspace(0, 5 * TAU, 90); r = 0.25 + 0.05 * np.sin(t * 0.37) + t * 0.004
    g.tube(rubber('#c06018', 0.5), np.c_[np.cos(t) * r, 0.015 + t * 0.0012, np.sin(t) * r * 0.9], 0.014, 5, caps=False)


@piece()
def sp_printout(g):
    """A run of fanfold printout spilling to the floor."""
    n = 14; t = np.linspace(0, 1, n + 1)
    for i in range(n):
        a, b = t[i], t[i + 1]; ya, yb = (0.005, 0.03) if i % 2 else (0.03, 0.005)
        g.add(art.M('sp_printout'), quad((-0.18, ya, a * 1.6), (0.36, 0, 0), (0, yb - ya, (b - a) * 1.6), uv=(0, (i % 4) / 4, 1, (i % 4 + 1) / 4)).flip())
    g.cb(Mat('paper', '#d8d8c8'), 0, 0, -0.15, 0.36, 0.08, 0.28, 0.003)


# ------------------------------------------------------------------ Metro Holografix
def valves(g, R, n, w, d, y):
    for _ in range(n):
        x, z, h = R.uniform(-w / 2, w / 2), R.uniform(-d / 2, d / 2), R.uniform(0.06, 0.14); r = h * 0.22
        g.cyl(plastic('#201810'), x, y, z, r * 1.05, h * 0.25, 8, caps='')
        g.lathe(Mat('plain', '#8a8478', 0.1, 0.6), x, y + h * 0.25, z, [(r, 0), (r, h * 0.55), (0, h * 0.75)], 6)


def _heapwall(g, seed):
    """A grown mass of impacted scrap, 2.4 m wide, backing onto z=-0.6, leaning out overhead."""
    R = random.Random(100 + seed)
    # irregular core
    u, v = np.meshgrid(np.linspace(-1.3, 1.3, 14), np.linspace(0, 3.3, 16))
    lean = 0.25 * np.clip((v - 1.8) / 1.4, 0, 1) ** 1.5 + 0.25 * np.clip(1 - v / 0.8, 0, 1)
    z = -0.45 + lean + (fbm(np.stack([u * 1.5, v * 1.5, u * 0 + seed], -1), 3, seed) - 0.5) * 0.5
    g.add(art.M('sp_scrap', '#a09890'), grid(np.stack([u, v, z], -1), np.stack([(u + 1.3) / 2.6, v / 3.3], -1)))
    def at(x, y): return -0.45 + 0.25 * min(1, max(0, (y - 1.8) / 1.4)) ** 1.5 + 0.25 * max(0, 1 - y / 0.8)
    y = 0.0
    while y < 3.0:
        x = -1.2 + R.uniform(-0.1, 0.1); rowh = R.uniform(0.22, 0.55)
        while x < 1.1:
            t = R.random(); w = R.uniform(0.25, 0.75); h = rowh * R.uniform(0.6, 1.15); d = R.uniform(0.3, 0.5)
            zz = at(x, y) + d / 2 - 0.12 + R.uniform(0, 0.12)
            with g.at(x + w / 2, y + R.uniform(-0.03, 0.03), zz, R.uniform(-0.4, 0.4), rx=R.uniform(-0.12, 0.12), rz=R.uniform(-0.15, 0.15)):
                if t < 0.34: unit(g, R, w, min(h, 0.3), d, knobs=R.random() < 0.5)
                elif t < 0.5: crt(g, min(w, 0.55), min(h, 0.5), d, R.choice([wood('#6a4a30'), plastic('#a89c80', 0.5), plastic('#2a2a2a', 0.5)]), 'static' if R.random() < 0.25 else None, '#8090a0', True)
                elif t < 0.62:
                    g.cb(steel('#8a8478'), 0, 0, 0, w, 0.06, d, 0.005); valves(g, R, 4, w * 0.8, d * 0.7, 0.06); g.cb(iron(), w * 0.25, 0.06, 0, 0.1, 0.1, 0.1, 0.005)
                elif t < 0.72:
                    g.cb(wood('#5a4030'), 0, 0, 0, w * 0.8, h, d, 0.01); g.panel(art.M('speaker', '#a0a0a0'), 0, h / 2, d / 2 + 0.003, min(w * 0.7, h * 0.9), min(w * 0.7, h * 0.9))
                elif t < 0.8:
                    for k in range(3): g.cyl(R.choice([steel('#8a8070'), metal('#a06838', 0.5), Mat('rust')]), R.uniform(-0.15, 0.15), 0.06 + k * 0.05, -0.2, R.uniform(0.03, 0.07), R.uniform(0.4, 0.7), 10, axis='z', caps='')
                elif t < 0.88:
                    g.cb(Mat('cardboard', '#b0a090'), 0, 0, 0, w * 0.8, h * 0.9, d, 0.01)
                elif t < 0.94:
                    for k in range(4):
                        with g.at(0, 0.1 + k * 0.02, 0, R.uniform(-0.3, 0.3), rx=1.2 + k * 0.1): g.cc(Mat('circuit', sc=0.4), 0, 0, 0, 0.3, 0.01, 0.25, 0)
                else:
                    for k in range(3): g.torus(rubber(R.choice(['#151515', '#7a2018', '#a08020', '#203860'])), 0, h / 2, k * 0.03, 0.14, 0.015, 10, 4, axis='z')
            x += w * R.uniform(0.95, 1.3)
        y += rowh * 1.1
    # bent struts and hanging looms
    for _ in range(4):
        x0 = R.uniform(-1, 1); y0 = R.uniform(0.5, 2.8)
        g.tube(steel('#7a7068'), [(x0, y0, -0.4), (x0 + 0.2, y0 + 0.2, 0.1), (x0 + R.uniform(-0.5, 0.5), y0 + R.uniform(-0.3, 0.4), 0.3)], 0.015, 5)
    for _ in range(7):
        a = (R.uniform(-1.1, 1.1), R.uniform(1.8, 3.0), 0.15); b = (R.uniform(-1.1, 1.1), R.uniform(0.8, 2.6), 0.15)
        g.cable(rubber(R.choice(['#151515', '#151515', '#802020', '#b09020', '#204080', '#606060'])), a, b, R.uniform(0.2, 0.6), R.uniform(0.008, 0.018), 8)
for i in range(3): family(f'sp_scrap{i}', _heapwall, i, cell=0.35, maxpts=300)


@piece()
def sp_dish(g):
    """Crumpled dish antenna."""
    pr = [(r, r * r * 0.5) for r in np.linspace(0.02, 0.7, 8)]
    m = displace(lathe(pr, 24), 0.09, 2.5, 7)
    with g.at(0, 0.7, 0, rx=1.1, rz=0.3):
        both(g, enamel('#a8a498'), m); g.rod(steel(), (0, 0, 0), (0, 0.5, 0), 0.015)
        for i in range(3): a = i * 2.1; g.rod(steel(), (math.cos(a) * 0.6, 0.18, math.sin(a) * 0.6), (0, 0.5, 0), 0.008, 4)
        g.cb(iron(), 0, 0.48, 0, 0.08, 0.1, 0.08, 0.01)
    g.rod(steel('#6a6460'), (0, 0, -0.1), (0, 0.7, -0.05), 0.03)


@piece()
def sp_tubebin(g):
    """Brown fibre canister stuffed with corroded alloy tubing."""
    R = random.Random(2); f = Mat('cardboard', '#8a6a48')
    g.lathe(f, 0, 0, 0, [(0, 0), (0.25, 0), (0.26, 0.7), (0.25, 0.7), (0.24, 0.05)], 20); g.torus(steel('#6a6058'), 0, 0.7, 0, 0.26, 0.012, 20, 4)
    for _ in range(14):
        a, r = R.uniform(0, TAU), R.uniform(0, 0.18); L_ = R.uniform(1.0, 1.9); s = R.uniform(0.05, 0.3)
        g.rod(R.choice([steel('#8a8478'), metal('#9a6a40', 0.6), Mat('rust'), Mat('patina')]), (math.cos(a) * r, 0.1, math.sin(a) * r), (math.cos(a) * (r + s), L_, math.sin(a) * (r + s)), R.uniform(0.012, 0.035), 6, caps=False)


def _magpile(g, seed, n, H):
    """A landslide of old magazines."""
    R = random.Random(seed); edge = Mat('paper', '#b8a888')
    for k in range(n):
        cx, cz = R.uniform(-0.5, 0.5), R.uniform(-0.2, 0.2); h = R.uniform(0.3, 1.0) * H; y = 0; a = R.uniform(0, 3)
        while y < h:
            t = R.uniform(0.03, 0.08); a += R.uniform(-0.15, 0.15)
            M_ = xf(cx + R.uniform(-0.02, 0.02), y + t / 2, cz + R.uniform(-0.02, 0.02), a); g.add(edge, rbox(0.22, t, 0.28), M_); y += t
        mag(g, R.randrange(16), M_=xf(cx, y + 0.004, cz, a))
    for k in range(n * 4):
        x, z = R.uniform(-0.8, 0.8), R.uniform(0.1, 0.6)
        M_ = xf(x, 0.01 + k * 0.002, z, R.uniform(0, 6), rx=R.uniform(-0.05, 0.15)); mag(g, R.randrange(16), M_=M_)
        g.add(edge, rbox(0.22, 0.008, 0.28), M_ @ T(0, -0.005, 0))
family('sp_mags0', _magpile, 1, 6, 0.9); family('sp_mags1', _magpile, 2, 4, 0.5)


@piece()
def sp_valvetv(g):
    """Gutted television studded with vacuum tubes."""
    R = random.Random(5); w = wood('#5a3a24')
    g.cb(w, 0, 0, 0, 0.8, 0.04, 0.55, 0.005); g.cb(w, 0, 0.6, 0, 0.8, 0.04, 0.55, 0.005)
    for s in (-1, 1): g.cb(w, s * 0.38, 0, 0, 0.04, 0.62, 0.55, 0.005)
    g.cb(steel('#7a7468'), 0, 0.04, 0, 0.7, 0.07, 0.45, 0.005); valves(g, R, 12, 0.6, 0.35, 0.11)
    g.lathe(Mat('plain', '#2a302e', 0.1, 0.3), 0, 0.38, -0.2, [(0.03, 0), (0.03, 0.15), (0.2, 0.38), (0.2, 0.42), (0, 0.45)], 16, axis='z')


@piece()
def sp_pylon(g):
    """Fragile-looking stand studded with sensors."""
    w = enamel('#d8d8d4'); c = chrome(r=0.25)
    for i in range(3): a = i * TAU / 3; g.rod(c, (0, 0.5, 0), (math.cos(a) * 0.3, 0, math.sin(a) * 0.3), 0.01, 6)
    g.cyl(c, 0, 0.4, 0, 0.015, 1.8, 8)
    for i in range(9):
        y = 0.6 + i * 0.19; a = (i % 3 - 1) * 0.5
        with g.at(0, y, 0, a):
            g.rod(c, (0, 0, 0), (0, 0, 0.12), 0.006, 4); g.cc(w, 0, 0, 0.15, 0.1, 0.07, 0.08, 0.01)
            g.cyl(Mat('plain', '#101418', 0.1), 0, 0, 0.19, 0.025, 0.015, 12, axis='z'); g.ball(glow('#40c0ff' if i % 2 else '#ff4030', 4, z=1.0), 0.035, 0.02, 0.192, 0.006, 6)
    g.tube(rubber('#303030'), spline([(0.02, 2.1, 0), (0.03, 1.2, 0.02), (0.02, 0.5, 0), (0.2, 0.01, -0.3), (0.6, 0.01, -0.6)], 5), 0.008, 4)
    g.torus(w, 0, 2.22, 0, 0.12, 0.015, 20, 6)


@piece()
def sp_slab(g):
    """Screening slab: a sandwich of circuitry in white plastic."""
    with g.at(0, 0, 0, rx=-0.12):
        g.cb(plastic('#e4e4e0', 0.4), 0, 0, 0, 1.1, 2.1, 0.03, 0.005)
        g.cc(Mat('circuit', '#c0d0c0', sc=0.5), 0, 1.05, 0.016, 0.8, 1.7, 0.004, 0)
        for s in (-1, 1): g.cc(cloth('#f0f0f0'), s * 0.5, 1.05, 0.018, 0.06, 2.0, 0.006, 0); g.cc(cloth('#f0f0f0'), 0, 1.05 + s * 1.0, 0.018, 1.06, 0.06, 0.006, 0)


@piece()
def sp_whitetable(g):
    w = paint('#e6e6e2', 0.45, y=0.8); g.cb(w, 0, 0.72, 0, 1.15, 0.04, 1.15, 0.008, seg=2); g.cb(w, 0, 0.62, 0, 1.0, 0.1, 1.0, 0.005)
    for sx in (-1, 1):
        for sz in (-1, 1): g.cb(w, sx * 0.5, 0, sz * 0.5, 0.06, 0.72, 0.06, 0.006)


@piece()
def sp_foldchair(g):
    """White folding chair."""
    g.mark('seat', 0, 0.46, 0); w = painted('#e8e8e4', 0.4, 0.7)
    g.cb(w, 0, 0.44, 0, 0.42, 0.025, 0.4, 0.01, seg=2)
    for s in (-1, 1):
        g.rod(w, (s * 0.22, 0, 0.24), (s * 0.22, 0.86, -0.2), 0.012, 8); g.rod(w, (s * 0.2, 0, -0.24), (s * 0.2, 0.44, 0.14), 0.011, 8)
    g.rod(w, (-0.22, 0.12, 0.18), (0.22, 0.12, 0.18), 0.01, 6); g.rod(w, (-0.2, 0.12, -0.16), (0.2, 0.12, -0.16), 0.01, 6)
    u, v = np.meshgrid(np.linspace(-1, 1, 9), [0, 1])
    P = np.stack([u * 0.22, 0.68 + v * 0.17, -0.11 - v * 0.085 - 0.03 * (1 - u ** 2)], -1); both(g, w, grid(P))


@piece()
def sp_lunch(g):
    """Pickled herring, flatbread and a tin ashtray."""
    g.lathe(glass('#d8e0c0', 0.3), 0, 0, 0, [(0.06, 0), (0.065, 0.01), (0.065, 0.15), (0.05, 0.18)], 16)
    g.cyl(Mat('plain', '#b8b080', 0.3, x=0.6), 0, 0.005, 0, 0.058, 0.1, 14)
    for i in range(6): a = i * 1.1; g.add(Mat('plain', '#a8a8a0', 0.3, 0.4), soft(0.03, 0.09, 0.015, 0.7, 8, 6), xf(math.cos(a) * 0.035, 0.08, math.sin(a) * 0.035, a, rz=0.2))
    g.cyl(metal('#c0a040'), 0.13, 0, 0.08, 0.052, 0.015, 14)
    with g.at(-0.25, 0, 0.05, 0.4):
        g.add(plastic('#c83a2a', 0.3), soft(0.24, 0.05, 0.15, 0.4, 10, 6), T(0, 0.025, 0))
        for i in range(5): g.add(Mat('plain', '#c8a870', 0.8), rbox(0.1, 0.008, 0.12), xf(0.14 + i * 0.03, 0.006 + i * 0.008, 0.02 * (i % 2), i * 0.3))
    g.lathe(steel('#a0a0a0', 0.4), 0.05, 0, -0.25, [(0, 0), (0.07, 0), (0.08, 0.03), (0.075, 0.03), (0.065, 0.005), (0, 0.005)], 16)
    R = random.Random(1)
    for _ in range(9): g.add(Mat('plain', '#5a3a20', 0.8), cyl(0.009, 0.04, 6), xf(R.uniform(-0.04, 0.04), 0.015 + R.uniform(0, 0.02), -0.25 + R.uniform(-0.04, 0.04), R.uniform(0, 6), rz=1.4))


@piece()
def sp_blanket(g):
    """Old army blanket dragged to one side of a doorway and tied back; origin at the top left."""
    u, v = np.meshgrid(np.linspace(0, 1, 31), np.linspace(0, 1, 25))
    t = 1 - v                                   # 0 at the top
    pinch = np.exp(-((t - 0.55) / 0.22) ** 2)
    w = 1.5 - 1.15 * pinch - 0.75 * np.clip((t - 0.55) * 4, 0, 1) * (1 - pinch)
    x = u * w + 0.05 * np.sin(t * 3)
    z = np.sin(u * 9 * TAU / 1.5) * (0.025 + 0.05 * t + 0.03 * pinch) + (fbm(np.stack([u * 4, t * 4, u * 0], -1), 2, 3) - 0.5) * 0.06
    y = -t * 2.35 + 0.12 * u * pinch
    m = grid(np.stack([x, y, z], -1), np.stack([u * 2.0, v * 2.3], -1))
    both(g, cloth('#5a5840', 'tweed'), m)
    g.torus(cloth('#8a7a58', 'tweed'), 0.18, -1.27, 0, 0.17, 0.015, 14, 4)
