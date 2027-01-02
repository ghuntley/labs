# Pieces for Freeside, Villa Straylight and the beach.
import math, random
import numpy as np
import scene
from scene import *
from kit import piece, family
import art, bl
from lib_hero import LK, L, lc, sideext, slope, ring, bolts, scanmesh
from lib_props import _books, _chair, _rtable


def hullsec(secs, n=16, e=0.5):
    """Rings for a lofted hull from [(z, half width, y0, y1)]."""
    out = []
    for z, w, y0, y1 in secs:
        a = np.linspace(0, TAU, n, endpoint=False); c, s = np.cos(a), np.sin(a)
        f = lambda v: np.sign(v) * np.abs(v) ** e
        out.append(np.c_[f(c) * w, (y0 + y1) / 2 + f(s) * (y1 - y0) / 2, np.full(n, z)])
    return out


@piece(cell=0.8, maxpts=300)
def tug(g):
    """A patched orbital tug, nose +z, about 9 m long."""
    body = Mat('hull', '#a8a090'); dark = Mat('hull2', '#6a645c'); acc = enamel('#a03a24'); acc2 = enamel('#c8a020')
    g.add(body, lathe([(0, -3.6), (1.5, -3.6), (1.7, -3.3), (1.7, 1.8), (1.5, 2.6), (0.9, 3.6), (0.5, 3.9), (0, 3.9)], 28), T(0, 2.0, 0) @ Rx(PI / 2))
    for z in (-2.6, -0.8, 1.0): g.torus(dark, 0, 2.0, z, 1.72, 0.09, 28, 6, axis='z')
    g.cyl(acc, 0, 2.0, -0.5, 1.715, 0.5, 28, axis='z', caps=''); g.cyl(enamel('#2a7a3a'), 0, 2.0, 0.0, 1.715, 0.3, 28, axis='z', caps=''); g.cyl(acc2, 0, 2.0, 0.3, 1.715, 0.3, 28, axis='z', caps='')
    g.add(Mat('plain', '#101820', 0.06, 0.6), lathe([(1.42, 2.75), (1.12, 3.25)], 28, 2.0, 4.28), T(0, 2.0, 0) @ Rx(PI / 2))
    for sx in (-1, 1):
        g.cyl(dark, sx * 2.0, 1.7, -3.2, 0.55, 3.6, 16, axis='z'); g.add(dark, sphere(0.55, 16, 8, t0=0), T(sx * 2.0, 1.7, 0.4) @ Rx(PI / 2))
        g.lathe(iron('#3a3634'), sx * 0.8, 2.0, -3.5, [(0.4, 0), (0.45, 0.3), (0.75, 1.2), (0.7, 1.2), (0.35, 0.3)], 20, axis='-z')
        g.beam(steel(), (sx * 1.2, 0.8, 1.5), (sx * 2.0, 0, 2.0), 0.15); g.beam(steel(), (sx * 1.2, 0.8, -2.2), (sx * 2.0, 0, -2.6), 0.15)
        for z in (2.0, -2.6): g.cyl(iron(), sx * 2.0, 0, z, 0.35, 0.1, 12)
        for i in range(3): g.rod(metal('#b87333'), (sx * (1.2 + i * 0.12), 3.3 - i * 0.1, -3), (sx * (1.2 + i * 0.12), 3.3 - i * 0.1, 1.6), 0.05, 6)
    g.cb(dark, 0, 3.6, -1.2, 1.4, 0.5, 2.4, 0.05); g.rod(steel(), (0.3, 4.1, -0.5), (0.3, 5.2, -0.5), 0.03); g.add(enamel('#c8c8c0'), lathe([(0, 0), (0.5, 0.2)], 16), xf(-0.3, 4.3, -1.8, rx=0.6))
    g.ball(Mat('plain', '#ff2010', e=8, mode='pulse', x=0.3, z=1.0), 0.3, 5.2, -0.5, 0.08, 8)
    n, ar = art.stencil('MARCUS GARVEY', '#e8e0c8'); g.panel(art.dec(n), 1.73, 2.2, -1.7, 0.3 * ar * 0.6, 0.18, E_)


def _lifeboat(g, c, acc):
    """A small orbital launch, nose +z."""
    body = Mat('fiberglass', c, r=0.3)
    g.add(body, loft(hullsec([(-3.0, 1.1, 0.7, 2.3), (-2.6, 1.4, 0.5, 2.6), (0.5, 1.4, 0.5, 2.6), (2.0, 1.1, 0.7, 2.2), (3.0, 0.6, 1.0, 1.7), (3.4, 0.2, 1.2, 1.45)], 20, 0.6)))
    g.add(Mat('plain', '#0c1218', 0.05, 0.7), loft(hullsec([(0.6, 0.9, 2.0, 2.75), (1.6, 0.85, 1.9, 2.6), (2.6, 0.5, 1.5, 2.05)], 16, 0.7)))
    g.add(enamel(acc), loft(hullsec([(-1.6, 1.42, 0.48, 2.62), (-1.2, 1.42, 0.48, 2.62)], 20, 0.6), caps=False))
    for sx in (-1, 1):
        g.ext(body, [(sx * 1.2, 1.2), (sx * 2.6, 0.9), (sx * 2.6, 1.05), (sx * 1.2, 1.5)], 2.0, z=-2.6, bev=0.03)
        g.cyl(Mat('hull2', '#707478'), sx * 2.6, 1.0, -3.0, 0.35, 2.6, 14, bev=0.08, axis='z')
        g.lathe(iron('#3a3a3c'), sx * 2.6, 1.0, -3.0, [(0.25, 0), (0.35, 0.5), (0.3, 0.5), (0.2, 0.1)], 14, axis='-z')
        g.rod(steel(), (sx * 0.8, 0.7, -1.8), (sx * 1.2, 0.05, -2.0), 0.06); g.cyl(iron(), sx * 1.2, 0, -2.0, 0.25, 0.08, 10)
        g.panel(Mat('plain', '#0c1218', 0.05, 0.7), sx * 1.41, 1.9, -0.3, 1.2, 0.4, sx * PI / 2)
    g.rod(steel(), (0, 0.9, 2.0), (0, 0.05, 2.1), 0.06); g.cyl(iron(), 0, 0, 2.1, 0.22, 0.08, 10)
    g.lathe(iron('#3a3a3c'), 0, 1.5, -3.0, [(0.5, 0), (0.7, 0.7), (0.64, 0.7), (0.4, 0.1)], 18, axis='-z')
family('lifeboat', _lifeboat, '#d8d8d0', '#d05a20', cell=0.7); family('lifeboat2', _lifeboat, '#8a98a8', '#e0c040', cell=0.7)


@piece()
def diveboard(g):
    """High diving platform; the board reaches toward +z at 3.05 m."""
    c = chrome(r=0.25); w = Mat('concrete', '#b0b0b0')
    g.cb(w, 0, 0, -0.5, 1.3, 2.95, 1.3, 0.03); g.cb(Mat('fiberglass', '#d8dcd8'), 0, 2.97, 0.6, 0.6, 0.08, 3.6, 0.02)
    g.cb(w, 0, 2.85, -0.5, 1.5, 0.12, 1.5, 0.02)
    for sx in (-0.3, 0.3): g.rod(c, (sx, 0, -1.3), (sx, 3.9, -1.3), 0.025)
    for i in range(10): g.rod(c, (-0.3, 0.3 + i * 0.3, -1.3), (0.3, 0.3 + i * 0.3, -1.3), 0.015)
    for sx in (-0.7, 0.7): g.pipe(c, [(sx, 2.97, -1.2), (sx, 3.95, -1.2), (sx, 3.95, 0.2), (sx, 2.97, 0.2)], 0.025, 0.15)


@piece()
def pedestal(g):
    """Frosted glass plinth, 1.5 m."""
    g.lathe(Mat('bmarble', mode='std'), 0, 0, 0, [(0.5, 0), (0.5, 0.08), (0.42, 0.12), (0.4, 0.2), (0, 0.2)], 32, angle=30)
    g.cyl(Mat('plain', '#90b0c8', 0.35, 0, e=0.18, x=1.0), 0, 0.2, 0, 0.3, 1.2, 32, r2=0.26, caps='')
    for y in (0.2, 0.8, 1.38): g.torus(gold(), 0, y, 0, 0.3 - (y - 0.2) * 0.033, 0.015, 32, 6)
    g.lathe(gold(), 0, 1.4, 0, [(0.26, 0), (0.36, 0.05), (0.36, 0.1), (0, 0.1)], 32, angle=30)


@piece(cell=0.6, maxpts=400, ground=False)
def crystaltree(g):
    """The great chandelier of Straylight, hanging from y=0 down to y=-4."""
    gd = gold('#c8a050', 0.3); cr = Mat('plain', '#ffe8c8', 0.05, 0.3, e=0.7); R = random.Random(3)
    g.rod(gd, (0, 0, 0), (0, -3.6, 0), 0.04, 8)
    drop = lathe([(0, -0.12), (0.035, -0.04), (0, 0)], 4, angle=10)
    for t, (y, r, n) in enumerate(((-0.9, 0.7, 8), (-1.6, 1.3, 12), (-2.3, 1.9, 16), (-2.9, 1.4, 12), (-3.4, 0.7, 8))):
        g.torus(gd, 0, y, 0, r, 0.025, 32, 5)
        for i in range(n):
            a = i * TAU / n + t * 0.3; x, z = math.cos(a) * r, math.sin(a) * r
            g.tube(gd, spline([(0, y - 0.3, 0), (x * 0.5, y - 0.35, z * 0.5), (x, y, z), (x * 1.05, y + 0.15, z * 1.05)], 3), 0.015, 4, caps=False)
            g.cyl(Mat('plain', '#e8dcc0', 0.5), x * 1.05, y + 0.15, z * 1.05, 0.02, 0.14, 6); g.ball(lampglow('#ffc070', 10), x * 1.05, y + 0.32, z * 1.05, 0.025, 6, sy=1.6)
            for k in range(4):
                b = a + k * TAU / n / 4
                for j in range(4): g.add(cr, drop, T(math.cos(b) * r, y - 0.03 - j * 0.11 - 0.15 * math.sin(k / 4 * PI), math.sin(b) * r))
    g.ball(cr, 0, -3.8, 0, 0.12, 10, sy=1.6)


@piece()
def cryptdoor(g):
    """Round door of black glass trimmed in chrome, back at z=0."""
    g.cb(Mat('bmarble', mode='std'), 0, -0.7, 0.05, 1.4, 1.4, 0.1, 0.02)
    ring(g, chrome(r=0.15), 0, 0, 0.1, 0.5, 0.6, 0.1, 40, 0.02); g.add(Mat('plain', '#08090c', 0.05, 0.5), cap(circle(0.5, 40), 0.14))
    g.torus(glow('#60a0ff', 1.5, z=1.0), 0, 0, 0.15, 0.47, 0.008, 40, 4, axis='z'); g.cb(brass(), 0, -0.68, 0.11, 0.4, 0.06, 0.01, 0)


@piece()
def vitrine(g):
    """Museum case."""
    w = Mat('dwood'); b = brass(); R = random.Random(8)
    g.cb(w, 0, 0, 0, 1.6, 0.9, 0.6, 0.015); g.cb(w.k(0.7), 0, 0.15, 0.3, 1.3, 0.6, 0.02, 0.01); g.cb(cloth('#4a1018', 'velvet'), 0, 0.9, 0, 1.54, 0.02, 0.54, 0)
    for sx in (-1, 1):
        for sz in (-1, 1): g.cb(b, sx * 0.78, 0.9, sz * 0.28, 0.025, 0.8, 0.025, 0)
    g.cb(w, 0, 1.7, 0, 1.64, 0.08, 0.64, 0.01); g.ceil(lampglow('#ffe0b0', 3), -0.6, -0.05, 0.6, 0.05, 1.697)
    g.add(glass('#c0d0d8', 0.05), rbox(1.56, 0.8, 0.56, skip='yY'), T(0, 1.3, 0))
    g.lathe(ceramic('#a06040'), -0.5, 0.92, 0, [(0, 0), (0.08, 0), (0.16, 0.15), (0.12, 0.3), (0.06, 0.36), (0.08, 0.42), (0, 0.4)], 16)
    g.add(chrome('#c8ccd0', 0.3), sphere(0.13, 14, 10, t0=0), xf(0, 1.3, 0, rx=PI / 2, s=(0.8, 0.5, 1.1))); g.rod(b, (0, 0.92, 0), (0, 1.2, 0), 0.01)
    g.cb(wood('#4a3020'), 0.5, 0.92, 0, 0.16, 0.45, 0.12, 0.03); g.ball(wood('#4a3020'), 0.5, 1.45, 0, 0.1, 10)
    for _ in range(30):
        a = R.uniform(0, TAU); y = R.uniform(1.0, 1.35); d = A((math.cos(a), R.uniform(-0.3, 0.3), math.sin(a))); p = A((0.5, y, 0)) + d * 0.07; g.rod(Mat('rust'), p, p + d * 0.07, 0.005, 4)
    g.spot((0, 1.65, 0), (0, -1, 0), 3000, 0.8 * LK, 130, key=False, rng=4)


@piece()
def quiltshape(g):
    """A quilt over a still shape on the floor."""
    col_ = [rbox(6, 0.1, 6).xf(T(0, -0.05, 0)), sphere(0.2).xf(xf(-0.2, 0.08, 0, s=(2.2, 0.8, 1.1))), sphere(0.13).xf(T(-0.8, 0.08, 0.02)), sphere(0.12).xf(xf(0.55, 0.05, 0.05, s=(3.2, 0.8, 1.4)))]
    c = bl.cloth(2.4, 1.4, (0, 0.4, 0), col_, n=40, frames=50, ry=0.08, jitter=0.08, seed=4); m = cloth('#8a7a60', 'jacquard'); g.add(m, c); g.add(m, c.flip())


@piece(cell=0.4)
def fourposter(g):
    """Canopied bed, head toward -z."""
    w = Mat('dwood'); v = cloth('#5a1018', 'velvet'); W, Ln = 2.1, 2.6
    g.cb(w, 0, 0.15, 0, W, 0.3, Ln, 0.02); g.add(cloth('#c8bca8'), rbox(W - 0.1, 0.25, Ln - 0.1, 0.06, 2), T(0, 0.55, 0))
    g.cb(w, 0, 0.4, -Ln / 2, W, 1.5, 0.1, 0.02); g.cb(Mat('tufted', '#5a1018'), 0, 0.8, -Ln / 2 + 0.06, W - 0.4, 0.9, 0.05, 0.02)
    for sx in (-1, 1):
        for sz in (-1, 1):
            g.lathe(w, sx * W / 2, 0, sz * Ln / 2, [(0.09, 0), (0.09, 0.6), (0.06, 0.7), (0.1, 0.9), (0.05, 1.3), (0.05, 3.0), (0.08, 3.1), (0.08, 3.3), (0.03, 3.4), (0.06, 3.5), (0, 3.6)], 12)
            d = drape(0.6, 2.9, 5, 0.05, seed=sx * 3 + sz); M_ = xf(sx * (W / 2 - 0.25), 0.05, sz * Ln / 2); g.add(v, d, M_); g.add(v, d.flip(), M_)
        g.cb(v, sx * W / 2, 2.9, 0, 0.05, 0.4, Ln, 0.01); g.cb(v, 0, 2.9, sx * Ln / 2, W, 0.4, 0.05, 0.01); g.cb(gold(), 0, 2.9, sx * (Ln / 2 + 0.03), W, 0.04, 0.01, 0)
        g.add(cloth('#c8bca8'), pillow(0.8, 0.45, 0.18), xf(sx * 0.5, 0.76, -0.95, rx=0.2))
    g.cb(v, 0, 3.25, 0, W, 0.04, Ln, 0)
    c = bl.cloth(W + 0.8, 2.2, (0, 0.8, 0.45), [rbox(W, 0.68, Ln, 0.05).xf(T(0, 0.34, 0))], n=36, frames=45, jitter=0.12, seed=6)
    m = cloth('#7a5a30', 'damask'); g.add(m, c); g.add(m, c.flip())


@piece()
def ration(g):
    """A case of emergency rations."""
    g.cb(Mat('cardboard', '#b0a880'), 0, 0, 0, 0.5, 0.3, 0.36, 0.01)
    n, ar = art.sign('EMERG. RATION', '#1a1a14', '#b0a880', 'stencil', sub='HI-PRO TYPE AG-8', border=False, wear=0.4, ar=1.6)
    g.panel(art.M(n), 0, 0.15, 0.182, 0.44, 0.275)


@piece()
def woodstove(g):
    """Rusted iron stove with an open firebox toward +z."""
    r = Mat('rust2', '#a09088', sc=0.5); k = iron('#2a2420')
    g.cb(r, 0, 0.2, 0, 0.9, 0.08, 0.6, 0.01); g.cb(r, 0, 0.85, 0, 1.0, 0.08, 0.7, 0.015); g.cb(r, 0, 0.28, -0.27, 0.9, 0.57, 0.06, 0.01)
    for sx in (-1, 1):
        g.cb(r, sx * 0.42, 0.28, 0, 0.06, 0.57, 0.6, 0.01)
        for sz in (-1, 1): g.cyl(k, sx * 0.38, 0, sz * 0.24, 0.04, 0.2, 8)
    g.cb(r, 0, 0.72, 0.27, 0.9, 0.13, 0.06, 0.01)
    with g.at(-0.4, 0.3, 0.32, -1.9): g.cb(r, 0.38, 0, 0, 0.76, 0.42, 0.04, 0.01)
    g.cyl(k, 0, 0.93, -0.1, 0.1, 2.0, 12, caps=''); g.cyl(k, 0, 1.4, -0.1, 0.115, 0.06, 12)
    g.cb(glow('#ff5010', 5, z=1.0), 0, 0.28, 0, 0.7, 0.04, 0.4, 0)
    for i in range(4): g.rod(Mat('bark', '#807870'), (-0.3, 0.34 + (i % 2) * 0.06, -0.12 + i * 0.08), (0.3, 0.36, 0.1 - i * 0.07), 0.04, 6)


@piece()
def driftpile(g):
    R = random.Random(5); m = Mat('bark2', '#a8a49c')
    for j in range(4):
        for i in range(5 - j):
            z = (i - (4 - j) / 2) * 0.13; y = 0.06 + j * 0.11; o = R.uniform(-0.15, 0.15)
            g.tube(m, [(-0.6 + o, y, z), (o, y + 0.02, z + R.uniform(-0.03, 0.03)), (0.6 + o, y, z)], R.uniform(0.045, 0.065), 7, r2=0.04)


@piece()
def blanketnest(g):
    """A nest of blankets on the floor."""
    g.add(cloth('#5a5048', 'tweed'), cushion(1.8, 0.12, 2.2, 0.2, 6, 0.05))
    col_ = [rbox(1.8, 0.12, 2.2, 0.04).xf(T(0, 0.06, 0)), rbox(6, 0.1, 6).xf(T(0, -0.05, 0)), sphere(0.25).xf(xf(-0.4, 0.08, 0.5, s=(1.6, 0.5, 1.0)))]
    c = bl.cloth(1.9, 1.3, (0, 0.4, 0.55), col_, n=32, frames=45, ry=0.15, jitter=0.2, seed=11); m = cloth('#6a3a30', 'tweed'); g.add(m, c); g.add(m, c.flip())
    for sx in (-1, 1): g.add(cloth('#8a8478'), pillow(0.65, 0.4, 0.15), xf(sx * 0.42, 0.19, -0.8, sx * 0.15))
    g.cyl(Mat('circuit', '#c0a0a0', sc=0.3), 0.6, 0.18, -0.2, 0.06, 0.4, 10, axis='x')


@piece()
def crab2(g):
    """Striped robot gardener."""
    m = enamel('#d8b020'); k = enamel('#1c1c1c')
    g.add(m, superellipsoid(0.6, 0.28, 0.48, 0.6), T(0, 0.36, 0))
    for x in (-0.15, 0, 0.15): g.add(k, superellipsoid(0.07, 0.29, 0.49 if x == 0 else 0.46, 0.6, n=8), T(x, 0.36, 0))
    for sx in (-1, 1):
        for i in range(3):
            z = -0.14 + i * 0.14; g.tube(k, [(sx * 0.24, 0.36, z), (sx * 0.45, 0.5, z * 1.5), (sx * 0.55, 0, z * 2)], 0.025, 6, r2=0.01)
        g.tube(k, [(sx * 0.15, 0.36, 0.2), (sx * 0.25, 0.42, 0.4)], 0.025); g.ball(m, sx * 0.25, 0.42, 0.45, 0.07, 8, sc=(1, 0.7, 1.5)); g.ball(glow('#ff3020', 4), sx * 0.1, 0.44, 0.23, 0.025, 8)


@piece()
def braun(g):
    """Braun microdrone: a matte black daddy longlegs."""
    k = Mat('plastic', '#18181a', 0.7); g.ball(k, 0, 0.16, 0, 0.05, 12, sc=(1, 0.8, 1.3))
    for sx in (-1, 1):
        for i in range(4):
            a = -1.0 + i * 0.66; d = A((sx * math.cos(a), 0, math.sin(a)))
            g.tube(k, [d * 0.03 + (0, 0.16, 0), d * 0.14 + (0, 0.27, 0), d * 0.24], 0.006, 4, r2=0.003)
    g.ball(glow('#ff2010', 6, z=1.0), 0, 0.18, 0.06, 0.014, 8)


@piece(cell=0.3)
def stackbay(g):
    """One bay of tall library shelving with modelled books, back at z=-0.18."""
    w = Mat('dwood'); R = random.Random(21); H = 3.4
    for sx in (-1, 1): g.cb(w, sx * 0.6, 0, 0, 0.06, H, 0.36, 0.008)
    g.cb(w.k(0.5), 0, 0, -0.17, 1.2, H, 0.02, 0); g.cb(w, 0, H - 0.12, 0.03, 1.3, 0.14, 0.44, 0.02); g.cb(w, 0, 0, 0.01, 1.26, 0.3, 0.4, 0.01)
    for i in range(7):
        y = 0.3 + i * 0.425
        if i: g.cb(w, 0, y - 0.03, 0, 1.16, 0.03, 0.34, 0)
        x = -0.56
        while x < 0.4:
            ww = min(R.uniform(0.3, 0.6), 0.56 - x)
            if R.random() < 0.92:
                with g.at(x + ww / 2, y, 0.03): _books(g, R.randrange(999), ww, 0.34)
            x += ww
    g.rod(brass(), (-0.63, 2.9, 0.26), (0.63, 2.9, 0.26), 0.015)


@piece()
def libladder(g):
    w = Mat('dwood')
    for sx in (-0.22, 0.22): g.beam(w, (sx, 0, 0.9), (sx, 3.0, 0), 0.04, 0.07)
    for i in range(1, 10): t = i / 10; g.cb(w, 0, t * 3.0, 0.9 * (1 - t), 0.44, 0.03, 0.1, 0.005)


family('cafechair', _chair, wood('#b08a60'), iron('#202020'), 'bent')
family('poolchair', _chair, cloth('#e8e4dc', 'weave'), chrome(r=0.25), 'club')
family('giltchair', _chair, cloth('#7a1a24', 'velvet'), gold('#b08a40', 0.35))
family('irontable', _rtable, 0.75, 0.75, paint('#e8e8e0', 0.4), paint('#e8e8e0', 0.4))


@piece()
def breakfast(g):
    """Breakfast laid for four on a 0.75 m round table."""
    from lib_props import plate, cup, teapot
    for i in range(4):
        a = i * PI / 2; x, z = math.sin(a) * 0.5, math.cos(a) * 0.5
        with g.at(x, 0, z): plate(g); g.ball(Mat('plain', '#c88840', 0.6), 0, 0.03, 0, 0.04, 8, sc=(1.4, 0.7, 0.8))
        with g.at(x * 0.9 - z * 0.45, 0, z * 0.9 + x * 0.45): cup(g)
        g.cyl(glass('#ffc080', 0.3), x * 0.75 + z * 0.4, 0, z * 0.75 - x * 0.4, 0.03, 0.13, 10); g.cyl(Mat('plain', '#f09020', 0.3), x * 0.75 + z * 0.4, 0.005, z * 0.75 - x * 0.4, 0.026, 0.09, 10)
    with g.at(0.1, 0, 0.05): teapot(g)
    g.lathe(ceramic('#e0e8f0'), -0.15, 0, -0.1, [(0, 0), (0.04, 0), (0.05, 0.1), (0.03, 0.16)], 10)
    for i in range(5): g.ball(Mat('plain', ['#e04060', '#f0d040', '#f0f0f0'][i % 3], 0.7), -0.15 + math.cos(i * 1.3) * 0.04, 0.22 + (i % 2) * 0.03, -0.1 + math.sin(i * 1.3) * 0.04, 0.03, 6)


def _casino(g, seed, kind=0):
    """A distant white resort building."""
    R = random.Random(seed); w = Mat('stucco', '#c8c0b0', sc=3); gl = Mat('plain', '#3a5060', 0.15, 0.5); pool = Mat('plain', '#20c0d8', 0.1, e=0.3)
    if kind == 0:  # stepped terraces
        for i in range(5):
            ww = 36 - i * 5; d = 24 - i * 4; y = i * 5
            g.box(w, -ww / 2, y, -12, ww / 2, y + 5, -12 + d, 0, skip='y'); g.panel(gl, 0, y + 2.5, -12 + d + 0.05, ww - 2, 2.6)
        g.floor(pool, -8, 8, 8, 11, 5.1)
    elif kind == 1:  # domed casino
        g.cyl(w, 0, 0, 0, 22, 8, 24, caps='t'); g.cyl(gl, 0, 2, 0, 22.1, 4, 24, caps=''); g.cyl(w, 0, 8, 0, 14, 6, 24, caps='t')
        g.add(w, sphere(13, 24, 12, 0.7, t0=0), T(0, 14, 0)); g.cyl(w, 0, 22, 0, 1, 10, 8, r2=0.1)
        for i in range(4): a = i * PI / 2 + 0.78; g.cyl(w, math.cos(a) * 22, 0, math.sin(a) * 22, 3, 16, 10); g.add(w, sphere(3, 10, 6, t0=0), T(math.cos(a) * 22, 16, math.sin(a) * 22))
    else:  # curved hotel slab
        for i in range(10):
            g.lathe(w, 0, i * 3.6, 0, [(30, 0), (30, 1.2), (28.5, 1.2)], 16, a0=-0.6, a1=0.6, angle=20); g.lathe(gl, 0, i * 3.6, 0, [(28.5, 1.2), (28.5, 3.6)], 16, a0=-0.6, a1=0.6)
        g.lathe(w, 0, 0, 0, [(20, 0), (20, 36)], 16, a0=-0.6, a1=0.6, inside=True); g.lathe(w, 0, 36, 0, [(30, 0), (20, 0)], 16, a0=-0.6, a1=0.6)
        for a in (-0.6, 0.6):
            with g.at(0, 0, 0, a): g.box(w, -0.5, 0, 20, 0.5, 36, 30, 0)
family('casino', _casino, 1, 0, lit='p'); family('casino2', _casino, 2, 1, lit='p'); family('casino3', _casino, 3, 2, lit='p')


@piece(lit='p', nolod=1)
def barge(g):
    """Another floating restaurant seen across the lake."""
    g.cb(Mat('dwood'), 0, -1, 0, 18, 2, 10, 0)
    for i in range(4):
        a = i * PI / 2; L_ = 16 if i % 2 == 0 else 8; d = 4 if i % 2 == 0 else 8
        g.panel(Mat('plain', '#ffc080', e=1.6, mode='win', x=1.0, y=28 / 255, z=0.4, uv='keep'), math.sin(a) * d, 2.6, math.cos(a) * d, L_, 3.2, a, (0, 0, round(L_ / 4), 1))
    g.cb(paint('#3a2a28'), 0, 4.2, 0, 18, 0.6, 10, 0)
    g.mesh(paint('#4a2028'), [(-9, 4.8, 5), (9, 4.8, 5), (9, 4.8, -5), (-9, 4.8, -5), (-4, 7.5, 0), (4, 7.5, 0)], [(0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4)], 10)
    for i in range(18):
        for sz in (-1, 1): g.cb(glow('#ffc070', 8, z=1.0), -8.5 + i, 4.0, sz * 5.05, 0.15, 0.15, 0.15, 0)


def _ruin(g, seed):
    """A broken tower far down the shore."""
    R = random.Random(seed); m = Mat('concrete', '#606064', sc=4); w = R.uniform(12, 20); h = R.uniform(40, 90)
    g.box(m, -w / 2, 0, -w / 2, w / 2, h * 0.6, w / 2, 0, skip='y')
    for q in range(16):
        a, b = -w / 2 + (q % 4) * w / 4, -w / 2 + (q // 4) * w / 4
        g.box(m, a, h * 0.6, b, a + w / 4, h * (0.62 + 0.3 * (q % 4) / 3 * R.uniform(0.5, 1.2)), b + w / 4, 0, skip='y')
    for y in np.arange(6, h * 0.6, 8): g.box(m.k(0.7), -w / 2 - 0.4, y, -w / 2 - 0.4, w / 2 + 0.4, y + 1, w / 2 + 0.4, 0)
    x = R.uniform(-w / 3, w / 3); g.rod(m, (x, h * 0.6, 0), (x + R.uniform(-3, 3), h * 1.05, R.uniform(-3, 3)), 0.5, 4)
family('ruin', _ruin, 1, lit='p'); family('ruin2', _ruin, 2, lit='p'); family('ruin3', _ruin, 3, lit='p')


def crag(seed=0, n=24, m=14, amp=0.3, f=1.2):
    """A unit rock with fractured faces."""
    g = sphere(1, n, m); idx, inv = weld(g.P, 1e-4); P = g.P[idx]
    R = np.random.default_rng(seed); d = np.ones(len(P))
    for _ in range(9):
        nn = norm(R.normal(size=3)); k = P @ nn; cut = R.uniform(0.6, 0.85); d = np.minimum(d, np.where(k > 0.05, cut / np.maximum(k, 0.05), 9))
    d = d * (1 + (fbm(P * f * 1.5 + seed, 4, seed) - 0.5) * 2 * amp)
    return soup(P * d[:, None], inv[g.I], 55)
def _crag(g, seed, c='#909090', tex='rock'):
    m = crag(seed, 28, 18).xf(T(0, 0.35, 0) @ Sc(1, 0.8, 0.85)); g.add(Mat(tex, c), m)
family('crag', _crag, 1); family('crag2', _crag, 2); family('crag3', _crag, 7)


@piece()
def holoemitter(g):
    g.lathe(iron('#30343a'), 0, 0, 0, [(0.3, 0), (0.3, 0.04), (0.2, 0.1), (0.12, 0.1), (0.1, 0.08), (0, 0.08)], 20); g.add(glow('#ff80c0', 4, z=1.0), disc(0.1, 16), T(0, 0.085, 0))


@piece()
def worklight(g):
    """Floodlight on a tripod."""
    y = enamel('#c8a020')
    for i in range(3): a = i * TAU / 3; g.rod(iron(), (0, 0.8, 0), (math.cos(a) * 0.5, 0, math.sin(a) * 0.5), 0.015)
    g.rod(iron(), (0, 0.7, 0), (0, 1.9, 0), 0.02); g.cc(y, 0, 2.0, 0, 0.45, 0.3, 0.15, 0.02); g.panel(lampglow('#ffd8a0', 12), 0, 2.0, 0.078, 0.38, 0.24)
    g.spot((0, 2.0, 0.2), (0, -0.4, 1), 3600, 10 * LK, 100, 50, rng=20)


@piece()
def scaffold(g):
    m = steel('#8a8c90')
    for sx in (-1.2, 1.2):
        for sz in (-0.5, 0.5): g.rod(m, (sx, 0, sz), (sx, 4, sz), 0.025, 6)
        g.rod(m, (sx, 0.2, -0.5), (sx, 2, 0.5), 0.02, 6); g.rod(m, (sx, 2, 0.5), (sx, 3.8, -0.5), 0.02, 6)
    for y in (1.0, 2.0, 3.0, 4.0):
        for sz in (-0.5, 0.5): g.rod(m, (-1.2, y, sz), (1.2, y, sz), 0.02, 6)
    g.cb(Mat('planks'), 0, 2.0, 0, 2.4, 0.05, 1.0, 0); g.cb(Mat('planks'), 0, 3.0, 0, 2.4, 0.05, 1.0, 0)
    g.rod(m, (-1.2, 0.2, -0.5), (1.2, 2.0, -0.5), 0.02, 6)
