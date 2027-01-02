# Further modelled pieces.
import math, random
import numpy as np
import scene
from scene import *
from kit import piece, family
import art, bl
from lib_hero import LK, L, lc, sideext, slope, ring, bolts, scanmesh


def _kiosk(g, c, goods, text):
    """Street kiosk, 4.6 m long, counter toward +z."""
    m = enamel('#5a6068'); w = 4.6
    g.cb(m, 0, 0, 0.1, w, 0.95, 0.9, 0.02); g.cb(steel('#808488'), 0, 0.95, 0.1, w + 0.1, 0.05, 1.05, 0.01)
    for i in range(5): g.cb(m.k(0.8), -1.8 + i * 0.9, 0.15, 0.555, 0.75, 0.65, 0.02, 0.01)
    g.cb(m, 0, 0, -0.5, w, 2.4, 0.1, 0.01); g.panel(art.M(goods, e=0.25), 0, 1.7, -0.445, w - 0.3, 1.3)
    for sx in (-1, 1):
        g.cb(m, sx * (w / 2 - 0.03), 1.0, 0, 0.06, 1.4, 1.1, 0.01); g.cyl(steel(), sx * (w / 2 - 0.05), 1.0, 0.55, 0.03, 1.4, 8)
    g.cb(m, 0, 2.4, 0.1, w + 0.3, 0.12, 1.5, 0.02)
    q = quad((-w / 2 - 0.15, 2.15, 1.4), (w + 0.3, 0, 0), (0, 0.35, -0.6)); a = Mat('awning', c, mode='cloth'); g.add(a, q); g.add(a, q.flip())
    n, ar = art.sign(text, '#ffffff', c, 'cond', wear=0.3); sw = max(1.4, 0.44 * ar); g.cb(iron(), 0, 2.52, 0.6, sw + 0.1, 0.5, 0.1, 0.01); g.panel(art.lit(n, 1.2, z=1.0), 0, 2.77, 0.655, sw, 0.44)
    g.ceil(lampglow(lc(3000), 5), -2, 0.2, 2, 0.35, 2.395)
    R = random.Random(text)
    for i in range(16):
        x = -2.1 + i * 0.28; h = R.uniform(0.06, 0.2); k = R.randrange(16)
        g.cb(plastic(R.choice(['#c03030', '#3060c0', '#d0a020', '#30a060', '#d0d0d0'])), x, 1.0, 0.25 + R.uniform(-0.15, 0.15), 0.18, h, 0.14, 0.01)
    g.strip((-2, 2.2, 0.4), (2, 2.2, 0.4), 3000, 4 * LK, rng=10, d=(0, -1, 0.3))
family('kiosk', _kiosk, '#8a2020', 'mags', 'NEWS', cell=0.6); family('kiosk2', _kiosk, '#205080', 'softs', 'SOFTS', cell=0.6); family('kiosk3', _kiosk, '#a07020', 'cans', 'KRILL', cell=0.6)


@piece()
def trainseat(g):
    """Moulded metro bench seat."""
    f = cloth('#2a4a7a', 'tweed'); sh = plastic('#8a8c90', 0.4)
    g.cb(steel('#707478'), 0, 0, -0.05, 0.7, 0.36, 0.4, 0.01)
    g.cb(sh, 0, 0.36, 0, 0.86, 0.05, 0.52, 0.02); g.add(f, cushion(0.8, 0.08, 0.48, 0.2, 4), T(0, 0.39, 0.01))
    with g.at(0, 0.45, -0.24, rx=-0.15): g.cb(sh, 0, 0, -0.03, 0.86, 0.62, 0.05, 0.02); g.cb(f, 0, 0.04, 0.01, 0.78, 0.54, 0.06, 0.025, seg=2)
    g.mark('seat', 0, 0.47, 0)
@piece()
def firstseat(g):
    """First-class armchair."""
    l = leather('#6a4a3a'); sh = Mat('dwood')
    g.cb(sh, 0, 0.05, 0, 0.8, 0.3, 0.8, 0.04, seg=2); g.add(l, cushion(0.6, 0.14, 0.66, 0.3), T(0, 0.33, 0.05))
    with g.at(0, 0.4, -0.3, rx=-0.2):
        g.cb(sh, 0, 0, -0.1, 0.84, 0.95, 0.08, 0.03, seg=2); g.cb(l, 0, 0, 0, 0.62, 0.9, 0.16, 0.06, seg=3); g.cb(cloth('#e8e4dc'), 0, 0.68, 0.085, 0.36, 0.2, 0.02, 0.005)
    for sx in (-1, 1): g.cb(l, sx * 0.37, 0.3, 0, 0.12, 0.36, 0.76, 0.04, seg=2); g.cb(gold(), sx * 0.37, 0.66, 0.2, 0.06, 0.01, 0.12, 0)
    g.mark('seat', 0, 0.47, 0)

@piece()
def toro(g):
    """Stone lantern."""
    st = Mat('rock', '#8a8a84')
    g.lathe(st, 0, 0, 0, [(0.3, 0), (0.3, 0.1), (0.12, 0.25), (0.1, 0.9), (0.3, 1.0), (0.3, 1.08), (0.18, 1.1)], 6, angle=20)
    g.cb(lampglow('#ffb060', 3), 0, 1.1, 0, 0.2, 0.25, 0.2, 0)
    for sx in (-1, 1):
        for sz in (-1, 1): g.cb(st, sx * 0.14, 1.1, sz * 0.14, 0.06, 0.28, 0.06, 0.01)
    g.lathe(st, 0, 1.38, 0, [(0, 0), (0.45, 0), (0.46, 0.05), (0.15, 0.25), (0.06, 0.3), (0.08, 0.38), (0, 0.45)], 6, angle=20)
    L(g, (0, 1.22, 0.3), 2200, 1.0, rng=6)

@piece()
def deer(g):
    """Cast-iron stag."""
    m = scanmesh('horse_statue_01', 5000); lo, hi = m.bounds(); k = 1.7 / (hi[1] - lo[1]); m = m.xf(Sc(k)); m = Mesh(m.P, m.N, boxuv(m.P, m.N), m.I)
    ir = iron('#4a3a30', 0.55); g.add(ir, m)
    top = m.P[m.P[:, 1].argmax()]
    for sx in (-1, 1):
        a = top + (0, -0.08, sx * 0.06); P = spline([a, a + (-0.1, 0.3, sx * 0.2), a + (-0.25, 0.55, sx * 0.35), a + (-0.2, 0.8, sx * 0.3)], 4)
        g.tube(ir, P, 0.025, 6, r2=0.008)
        for j in (3, 6, 9): g.tube(ir, [P[j], P[j] + (0.12, 0.1, 0), P[j] + (0.16, 0.25, sx * 0.03)], 0.015, 5, r2=0.005)

@piece()
def foamblob(g):
    """A mound of riot foam."""
    R = random.Random(3); ms = [sphere(R.uniform(0.3, 0.6), 12).xf(xf(R.uniform(-0.7, 0.7), 0.1, R.uniform(-0.6, 0.6), s=(1, 0.7, 1))) for _ in range(9)]
    g.add(Mat('foam', '#e8e8f0', r=0.6, x=0.8), bl.blob(ms, 0.06, 6, 0.3))

@piece()
def bathchair(g):
    w = Mat('wicker'); g.cb(w, 0, 0.3, 0, 0.6, 0.12, 0.6, 0.03)
    g.lathe(w, 0, 0.4, 0, [(0.32, 0), (0.36, 0.5), (0.34, 0.9), (0.2, 1.15), (0, 1.2)], 16, a0=PI * 0.5, a1=PI * 1.5); g.lathe(w, 0, 0.4, 0, [(0.31, 0), (0.35, 0.5), (0.33, 0.9), (0.19, 1.15), (0, 1.2)], 16, a0=PI * 0.5, a1=PI * 1.5, inside=True)
    g.add(cloth('#5a1a20', 'velvet'), cushion(0.55, 0.08, 0.55), T(0, 0.41, 0.03))
    for sx in (-1, 1): g.torus(iron(), sx * 0.38, 0.32, -0.05, 0.3, 0.02, 24, 6, axis='x')
    g.torus(iron(), 0, 0.12, 0.45, 0.11, 0.015, 16, 6, axis='x'); g.mark('seat', 0, 0.49, 0)

@piece()
def candelabra(g):
    b = brass(); g.lathe(b, 0, 0, 0, [(0, 0), (0.1, 0), (0.08, 0.03), (0.02, 0.08), (0.015, 0.3), (0.03, 0.33), (0.015, 0.4)], 12)
    for i in (-2, -1, 0, 1, 2):
        x = i * 0.1; y = 0.4 - abs(i) * 0.04
        if i: g.tube(b, spline([(0, 0.25, 0), (x * 0.7, 0.24, 0), (x, y, 0)], 4), 0.008, 5)
        g.cyl(b, x, y, 0, 0.025, 0.02, 8); g.cyl(Mat('plain', '#e8dcc0', 0.5, x=0.8), x, y + 0.02, 0, 0.012, 0.14, 8); g.ball(lampglow('#ffa040', 12), x, y + 0.18, 0, 0.008, 6, sy=2.2)
    L(g, (0, 0.7, 0), 1900, 0.8, rng=6, rad=0.1)

@piece()
def armor(g):
    """A suit of plate on a stand."""
    st = steel('#a8acb4', 0.3); g.cb(Mat('dwood'), 0, 0, 0, 0.6, 0.1, 0.5, 0.01)
    for sx in (-1, 1):
        g.add(st, superellipsoid(0.12, 0.1, 0.26, 0.6, n=10, m=6), T(sx * 0.13, 0.15, 0.05))
        g.lathe(st, sx * 0.13, 0.18, 0, [(0.05, 0), (0.07, 0.25), (0.06, 0.4), (0.075, 0.45), (0.07, 0.5), (0.1, 0.8)], 12)
        g.ball(st, sx * 0.25, 1.5, 0, 0.12, 12, sy=0.8); g.rod(st, (sx * 0.27, 1.48, 0), (sx * 0.3, 1.2, 0.03), 0.06, 10, 0.05); g.ball(st, sx * 0.3, 1.2, 0.03, 0.06, 8)
        g.rod(st, (sx * 0.3, 1.2, 0.03), (sx * 0.12, 1.08, 0.22), 0.05, 10, 0.04); g.ball(st, sx * 0.1, 1.07, 0.24, 0.05, 8)
    g.add(st, lathe([(0.2, 0.9), (0.17, 1.1), (0.22, 1.35), (0.2, 1.5), (0.08, 1.58)], 16), Sc(1, 1, 0.7))
    g.add(st, lathe([(0.08, 1.58), (0.12, 1.65), (0.13, 1.78), (0.1, 1.88), (0, 1.92)], 16), Sc(1, 1, 1.15)); g.cb(paint('#050505'), 0, 1.75, 0.14, 0.16, 0.02, 0.02, 0)
    g.cb(chrome(r=0.2), 0, 0.12, 0.26, 0.05, 0.95, 0.01, 0); g.cb(gold(), 0, 1.05, 0.26, 0.25, 0.03, 0.03, 0.005)

@piece()
def urn(g):
    st = Mat('marble', mode='std'); g.cb(st, 0, 0, 0, 0.5, 0.8, 0.5, 0.02)
    g.lathe(st, 0, 0.8, 0, [(0.15, 0), (0.15, 0.05), (0.07, 0.1), (0.06, 0.18), (0.22, 0.3), (0.26, 0.5), (0.2, 0.65), (0.14, 0.7), (0.2, 0.78), (0.17, 0.78), (0, 0.7)], 20)

@piece()
def orb(g):
    w = Mat('dwood'); g.lathe(w, 0, 0, 0, [(0.25, 0), (0.25, 0.04), (0.04, 0.1), (0.03, 0.6), (0.05, 0.7)], 12); g.torus(w, 0, 0.95, 0, 0.3, 0.025, 24, 6)
    g.add(art.M('art2', '#d8c8a0', r=0.3), lathe([(0.25 * math.cos(a), 0.25 * math.sin(a)) for a in np.linspace(-PI / 2, PI / 2, 13)], 24, uvfit=True), T(0, 0.95, 0) @ Rz(0.4))
    g.torus(brass(), 0, 0.95, 0, 0.27, 0.01, 24, 4, axis='z')

@piece()
def drone(g):
    """Braun microdrone."""
    g.add(chrome('#c0c4c8', 0.25), superellipsoid(0.16, 0.08, 0.2, 0.6), T(0, 0.1, 0))
    for sx in (-1, 1):
        for i in range(3): z = -0.06 + i * 0.06; g.tube(steel(), [(sx * 0.06, 0.1, z), (sx * 0.13, 0.14, z * 1.6), (sx * 0.15, 0, z * 2)], 0.006, 5)
    g.ball(glow('#ff2010', 5), 0, 0.11, 0.1, 0.015, 8)

@piece()
def villa(g):
    """Distant white house with a tiled roof."""
    w = Mat('stucco', '#e8e0d0'); g.box(w, -5, -6, -4, 5, 6, 4, 0, skip='y'); g.box(w, -2, 6, -3, 4, 9, 3, 0, skip='y')
    for (x0, x1, z0, z1, y) in ((-5.3, 5.3, -4.3, 4.3, 6), (-2.3, 4.3, -3.3, 3.3, 9)):
        cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
        g.mesh(Mat('croof'), [(x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0), (cx - 1.5, y + 1.8, cz), (cx + 1.5, y + 1.8, cz)], [(0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4)], 10)
    for i in range(4):
        for j in range(2):
            for sz in (-1, 1): g.panel(Mat('plain', '#ffc890', e=1.5, mode='win', x=0.5, y=0, z=0.3, uv='keep'), -3.6 + i * 2.4, 1.6 + j * 3, sz * 4.03, 1.1, 1.5, 0 if sz > 0 else PI, (i, j, i + 1, j + 1))

@piece()
def brazier(g):
    ir = iron('#2a2622'); g.lathe(ir, 0, 0.8, 0, [(0, 0), (0.2, 0.02), (0.4, 0.2), (0.42, 0.3), (0.38, 0.3), (0, 0.1)], 16)
    for i in range(3): a = i * TAU / 3; g.tube(ir, spline([(math.cos(a) * 0.3, 0.95, math.sin(a) * 0.3), (math.cos(a) * 0.15, 0.5, math.sin(a) * 0.15), (math.cos(a) * 0.35, 0, math.sin(a) * 0.35)], 4), 0.02, 6)
    g.add(glow('#ff5010', 4), disc(0.33, 12), T(0, 1.05, 0))

@piece()
def rugpile(g):
    R = random.Random(2)
    for i in range(8):
        with g.at(R.uniform(-0.05, 0.05), i * 0.06, R.uniform(-0.05, 0.05), R.uniform(-0.1, 0.1)):
            g.cb(cloth(R.choice(['#7a2a20', '#2a3a6a', '#8a6a40'])), 0, 0, 0, 1.4, 0.06, 0.9, 0.02, skip='Y' if i == 7 else '')
            if i == 7: g.floor(art.M('rug1', mode='cloth'), -0.7, -0.45, 0.7, 0.45, 0.06, uv=(0, 0, 1, 1))
    for i in range(4): g.cyl(cloth(R.choice(['#7a2a20', '#2a3a6a', '#8a6a40', '#3a5a40']), 'tweed'), 0.9 + (i % 2) * 0.22, 0, -0.2 + (i // 2) * 0.25, 0.11, 1.6 + R.random() * 0.4, 12)

@piece()
def lampcluster(g):
    """A bunch of mosaic lamps hanging from y=0."""
    from lib_hero import _mosaiclamp
    R = random.Random(5); g.torus(brass(), 0, -0.3, 0, 0.5, 0.02, 20, 5); g.rod(brass(), (0, 0, 0), (0, -0.3, 0), 0.01)
    for i in range(7):
        a = i * TAU / 6; r = 0 if i == 6 else 0.5; d = 0.9 if i == 6 else R.uniform(0.3, 0.7)
        g.rod(brass(), (math.cos(a) * r, -0.3, math.sin(a) * r), (math.cos(a) * r, -d, math.sin(a) * r), 0.005, 4)
        with g.at(math.cos(a) * r, -d + 0.3, math.sin(a) * r, sc=0.8): _mosaiclamp(g, ['#ffffff', '#ffc080', '#80c0ff', '#ff8080', '#a0ffb0'][i % 5])
