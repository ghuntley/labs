# Pieces modelled for the hotel suites, the loft and Metro Holografix.
import math, random
import numpy as np
import scene
from scene import *
from kit import piece, family
import art, bl, sprawlart

LK = 6.0
def L(g, p, c=3000, i=3, **k): g.point(p, c, i * LK, **k)
def lc(c): return tuple(float(v) for v in lin2srgb(kelvin(c))) if isinstance(c, (int, float)) else hexc(c)
def both(g, m, mesh, M_=None): g.add(m, mesh, M_); g.add(m, mesh.flip(), M_)
def sx_(g, mat, prof, w, x=0.0, **k): return g.ext(mat, [(-a, b) for a, b in prof], w, x=x - w / 2, axis='x', **k)
def soft(w, h, d, e=0.3, n=16, m=10): return superellipsoid(w, h, d, e, n=n, m=m)
def ground(s=8): return rbox(s, 0.1, s).xf(T(0, -0.05, 0))


def organic(w, d, n=40, k=0.08, seed=0, e=0.6):
    """A soft pebble outline in (x, z)."""
    a = np.linspace(0, TAU, n, endpoint=False); f = lambda v: np.sign(v) * np.abs(v) ** e
    r = 1 + k * np.sin(2 * a + seed) + k * 0.6 * np.sin(3 * a + seed * 2.3)
    return np.c_[f(np.cos(a)) * w / 2 * r, f(np.sin(a)) * d / 2 * r]


def rings(prof, outline):
    """Loft rings from an outline scaled through [(scale, y)]."""
    o = A(outline)
    if area2(o) > 0: o = o[::-1]
    return [np.c_[o[:, 0] * s, np.full(len(o), y), o[:, 1] * s] for s, y in prof]


def blobform(outline, prof): return loft(rings(prof, outline))


def folded(g, x, y, z, w, d, c, n=3, tex='fabric', ry=0.0):
    """A neat stack of folded clothes."""
    with g.at(x, y, z, ry):
        for i in range(n):
            g.add(cloth(c if isinstance(c, str) else c[i % len(c)], tex), soft(w, 0.05, d, 0.35, 12, 6), xf(0.005 * i, 0.024 + i * 0.045, 0, 0.04 * (i % 2)))


# ------------------------------------------------------------------ beds and seating
def _temper(g, w, l, h, c, base, throw, seed, tex='boucle'):
    """A temperfoam bedslab on a floating plinth. Head toward -z."""
    o = rrect(w, l, 0.35, 6)
    g.add(base, blobform(rrect(w + 0.24, l + 0.2, 0.45, 6), [(0.9, 0.0), (0.9, 0.1), (1.0, 0.14), (1.0, 0.2), (0.97, 0.22)]))
    m = blobform(o, [(0.96, 0.2), (1.0, 0.25), (1.0, h - 0.08), (0.985, h - 0.03), (0.95, h), (0.7, h + 0.015), (0.3, h + 0.02)])
    g.add(cloth(c, tex), m)
    pc = cloth(c, tex)
    for sx in (-1, 1):
        g.add(pc, pillow(w / 2 - 0.15, 0.5, 0.2, 12), xf(sx * w / 4, h + 0.2, -l / 2 + 0.22, sx * 0.05, rx=0.9))
        g.add(pc, pillow(w / 2 - 0.2, 0.42, 0.17, 12), xf(sx * w / 4, h + 0.08, -l / 2 + 0.5, -sx * 0.1, rx=0.2))
    col_ = [rbox(w, h, l, 0.08, 1).xf(T(0, h / 2, 0)), rbox(w + 0.2, 0.22, l + 0.2).xf(T(0, 0.11, 0))]
    t = bl.cloth(w + 0.8, 0.75, (0, h + 0.12, l / 2 - 0.45), col_, n=34, frames=40, ry=0.06, jitter=0.08, seed=seed)
    both(g, cloth(throw, 'weave'), t)
family('sp_bed_free', _temper, 2.0, 2.2, 0.55, '#c8b090', Mat('walnut'), '#8a5a44', 3)
family('sp_bed_hyatt', _temper, 2.0, 2.2, 0.55, '#26262a', wood('#2a2018'), '#5a1c20', 5, 'satin')


def _curvesofa(g, w, c, base, tex='boucle'):
    """A low sculpted sofa with a wrapped back. Seat at 0.46."""
    g.mark('seat', 0, 0.46, 0.05); m = cloth(c, tex)
    g.slab(base, rrect(w - 0.2, 0.7, 0.3, 5), 0.1, bev=0.01)
    g.add(m, blobform(rrect(w, 0.92, 0.4, 6), [(0.94, 0.08), (1.0, 0.14), (1.0, 0.36), (0.97, 0.44), (0.9, 0.47)]))
    # back and arms in one sweep
    hw = w / 2 - 0.12
    P = spline([(-hw, 0.42, 0.32), (-hw - 0.02, 0.46, -0.1), (-hw + 0.2, 0.55, -0.34), (0, 0.58, -0.37), (hw - 0.2, 0.55, -0.34), (hw + 0.02, 0.46, -0.1), (hw, 0.42, 0.32)], 6)
    q = np.linspace(0, TAU, 16, endpoint=False); f = lambda v: np.sign(v) * np.abs(v) ** 0.7
    prof = np.c_[f(np.cos(q)) * 0.12, f(np.sin(q)) * 0.3]
    k = np.linspace(0, 1, len(P)); sc = 0.7 + 0.3 * np.sin(k * PI) ** 0.5
    g.add(m, sweep(prof, P, closed=True, scale=sc, angle=100))
    for e in (P[0], P[-1]): g.ball(m, e[0], e[1], e[2], 0.1, 12, sc=(0.85, 2.1, 0.8))
    if w > 1.5:
        for s in (-1, 1): g.add(cloth('#b8643c' if s < 0 else '#3c6a6a', 'velvet'), pillow(0.36, 0.36, 0.14), xf(s * (hw - 0.22), 0.62, -0.12, -s * 0.7, rx=1.25))
family('sp_sofa_free', _curvesofa, 2.1, '#d8ccb8', brass('#a07848', 0.35))
family('sp_chair_free', _curvesofa, 1.05, '#b06a48', brass('#a07848', 0.35), 'velvet')


@piece()
def sp_pebble(g):
    """Sculptural low table: travertine top on a turned foot."""
    g.add(Mat('travertine'), blobform(organic(1.3, 0.8, 40, 0.07, 1.0, 0.8), [(0.96, 0.44), (1.0, 0.46), (1.0, 0.5), (0.97, 0.52)]))
    g.add(Mat('walnut'), blobform(organic(0.7, 0.45, 28, 0.1, 2.0, 1.0), [(1.0, 0), (0.8, 0.1), (0.6, 0.25), (0.8, 0.4), (1.0, 0.45)]))
    g.mark('top', 0, 0.52, 0)


@piece()
def sp_drum(g):
    """Round bedside drum."""
    g.lathe(Mat('walnut'), 0, 0, 0, [(0.16, 0), (0.16, 0.08), (0.24, 0.12), (0.25, 0.2), (0.25, 0.46), (0.23, 0.5), (0, 0.5)], 28)
    g.cyl(Mat('travertine'), 0, 0.5, 0, 0.26, 0.03, 28, bev=0.01); g.torus(brass(), 0, 0.3, 0, 0.252, 0.006, 28, 4)


@piece()
def sp_mushroom(g):
    """Opal glass table lamp."""
    g.lathe(brass('#b08850'), 0, 0, 0, [(0.1, 0), (0.1, 0.015), (0.03, 0.05), (0.025, 0.25)], 16)
    g.add(lampglow(lc(2600), 2.2), sphere(0.17, 20, 6, 0.8, 0, PI / 2), T(0, 0.22, 0)); g.add(lampglow(lc(2600), 4), disc(0.17, 20).flip(), T(0, 0.22, 0))
    L(g, (0, 0.3, 0), 2600, 1.2, rad=0.12)


@piece()
def sp_arclamp(g):
    """Arcing floor lamp reaching toward +z."""
    g.cyl(Mat('travertine'), 0, 0, 0, 0.2, 0.3, 20, bev=0.02)
    P = spline([(0, 0.3, 0), (0, 1.4, 0.05), (0, 2.05, 0.5), (0, 2.0, 1.2), (0, 1.8, 1.5)], 8); g.tube(brass('#b08850'), P, 0.014, 8)
    g.add(brass('#b08850'), sphere(0.22, 20, 6, 0.75, 0, PI / 2), T(0, 1.66, 1.5)); g.add(lampglow(lc(2700), 5), disc(0.2, 20).flip(), T(0, 1.665, 1.5))
    g.spot((0, 1.6, 1.5), (0, -1, 0), 2700, 4 * LK, 110, 50, rad=0.1)


@piece()
def sp_mobile(g):
    """Hanging kinetic mobile; origin at the hook."""
    b = brass('#c09858', 0.3)
    def arm(p, L_, a, lvl):
        p = A(p); d = A((math.cos(a), 0, math.sin(a))) * L_ / 2
        g.tube(b, [p - d + (0, -0.05, 0), p, p + d + (0, -0.05, 0)], 0.005, 4)
        for s in (-1, 1):
            q = p + d * s + (0, -0.05, 0); r = q + (0, -0.18, 0); g.rod(b, q, r, 0.003, 3, caps=False)
            if lvl: arm(r, L_ * 0.6, a + 1.3 * s, lvl - 1)
            else:
                c = ['#c8643c', '#2c6a70', '#e0c8a0', '#d8a040'][int(abs(r[0] * 7 + r[2] * 3)) % 4]
                with g.at(*r, ry=a, rx=PI / 2): g.add(paint(c, 0.35), slab(organic(0.3, 0.2, 16, 0.15, r[0] * 3, 1.0), 0.012))
    g.rod(b, (0, 0, 0), (0, -0.2, 0), 0.004, 4); arm((0, -0.2, 0), 1.4, 0.3, 2)


@piece()
def sp_sculpture(g):
    """Twisted bronze form."""
    secs = []
    for t in np.linspace(0, 1, 24):
        a = t * 3.0; r = 0.05 + 0.07 * math.sin(t * PI); q = np.linspace(0, TAU, 12, endpoint=False)
        x, z = np.cos(q) * r * 1.6, np.sin(q) * r * 0.5
        secs.append(np.c_[x * math.cos(a) - z * math.sin(a) + 0.06 * math.sin(t * 5), np.full(12, 0.08 + t * 0.8), -(x * math.sin(a) + z * math.cos(a))])
    g.add(brass('#a07040', 0.3), loft(secs)); g.cyl(Mat('bmarble', mode='std'), 0, 0, 0, 0.14, 0.1, 20, bev=0.01)


@piece()
def sp_flowers(g):
    """Low bowl of tropical flowers."""
    R = random.Random(4); g.lathe(ceramic('#e8e0d0'), 0, 0, 0, [(0, 0), (0.08, 0), (0.16, 0.08), (0.15, 0.09), (0.07, 0.02), (0, 0.02)], 20)
    for i in range(9):
        a = i * 2.4; r = 0.05 + 0.1 * (i / 9); p = (math.cos(a) * r * 1.3, 0.2 + R.uniform(0, 0.2), math.sin(a) * r * 1.3)
        g.rod(paint('#3a5a28'), (0, 0.05, 0), p, 0.005, 4)
        c = R.choice(['#e8507a', '#f08a30', '#f4e8e0', '#d83a50'])
        for k in range(5):
            with g.at(*p, ry=k * TAU / 5, rx=-0.5): g.ball(Mat('plain', c, 0.6, x=0.6), 0, 0, 0.035, 0.035, 6, sc=(0.7, 0.2, 1.2))
    for i in range(6):
        with g.at(0, 0.08, 0, i * 1.05, rx=-0.6): g.ball(Mat('plain', '#3c6a30', 0.5, x=0.5), 0, 0, 0.14, 0.12, 8, sc=(0.35, 0.06, 1.2))


@piece()
def sp_coffee(g):
    """White Braun coffee maker."""
    w = plastic('#ecebe6', 0.35)
    g.cb(w, 0, 0, 0, 0.2, 0.05, 0.26, 0.012, seg=2); g.cyl(w, 0, 0.04, -0.07, 0.065, 0.3, 20, bev=0.01); g.cb(w, 0, 0.27, 0.0, 0.15, 0.08, 0.26, 0.02, seg=2)
    g.lathe(glass('#c0c8c8', 0.25), 0, 0.05, 0.06, [(0.05, 0), (0.065, 0.03), (0.06, 0.12), (0.045, 0.16)], 16)
    g.cyl(Mat('plain', '#2a1408', 0.1), 0, 0.055, 0.06, 0.058, 0.07, 16); g.cyl(plastic('#e8c020'), 0.07, 0.05, 0.1, 0.012, 0.01, 8)
    g.tube(plastic('#202020'), [(0.06, 0.19, 0.06), (0.1, 0.18, 0.06), (0.1, 0.09, 0.06), (0.06, 0.08, 0.06)], 0.008, 5)


@piece()
def sp_redmug(g):
    r = ceramic('#c81e18'); g.lathe(r, 0, 0, 0, [(0, 0), (0.04, 0), (0.042, 0.1), (0.037, 0.1), (0.036, 0.01), (0, 0.01)], 16)
    g.add(Mat('plain', '#2a1408', 0.1), disc(0.037, 16), T(0, 0.085, 0)); g.torus(r, 0.045, 0.05, 0, 0.025, 0.007, 10, 5, axis='z', a0=0, a1=PI)


@piece()
def sp_lowtable(g):
    """Japanese low table in dark cedar."""
    w = wood('#4a3020'); g.cb(w, 0, 0.36, 0, 1.3, 0.05, 0.75, 0.012, seg=2); g.cb(w, 0, 0.3, 0, 1.1, 0.06, 0.55, 0.005)
    for sx in (-1, 1):
        for sz in (-1, 1): g.cb(w, sx * 0.55, 0, sz * 0.28, 0.07, 0.36, 0.07, 0.008)


@piece()
def sp_andon(g):
    """Paper floor lantern."""
    w = wood('#2a1c14')
    for sx in (-1, 1):
        for sz in (-1, 1): g.cb(w, sx * 0.15, 0, sz * 0.15, 0.025, 1.1, 0.025, 0.003)
    g.add(Mat('paper', '#ffd8a8', e=1.6, mode='emit', z=1.0), rbox(0.28, 0.85, 0.28, skip='yY'), T(0, 0.62, 0))
    for y in np.arange(0.2, 1.06, 0.17):
        for s in (-1, 1): g.cc(w, 0, y, s * 0.145, 0.3, 0.012, 0.012, 0); g.cc(w, s * 0.145, y, 0, 0.012, 0.012, 0.3, 0)
    L(g, (0, 0.7, 0), 2500, 1.2, rad=0.15)


@piece()
def sp_ikebana(g):
    R = random.Random(7); g.lathe(ceramic('#2a3034'), 0, 0, 0, [(0, 0), (0.06, 0), (0.1, 0.1), (0.07, 0.22), (0.04, 0.26), (0.045, 0.28)], 18)
    for i in range(4):
        a = i * 1.7; p = A((0, 0.25, 0)); pts = [p]
        for k in range(5): p = p + (math.cos(a) * 0.07 * (1 + i * 0.3) + R.uniform(-0.03, 0.03), 0.11, math.sin(a) * 0.05); pts.append(p)
        g.tube(wood('#3a2a20'), pts, 0.008, 4, r2=0.003)
        for q in pts[2:]: g.ball(Mat('plain', '#f0c0c8' if i % 2 else '#f4f0e8', 0.7, x=0.6), *(q + (0.02, 0.01, 0)), 0.022, 6)


@piece()
def sp_bench(g):
    """Slatted hinoki bench."""
    w = Mat('hinoki', '#c8b090')
    for i in range(6): g.cb(w, 0, 0.4, -0.2 + i * 0.08, 1.5, 0.035, 0.065, 0.005)
    for sx in (-1, 1): g.cb(wood('#2a2018'), sx * 0.6, 0, 0, 0.05, 0.4, 0.44, 0.005)


@piece()
def sp_teaset(g):
    """Black tray, three tiny cups of coffee and three sweets."""
    g.cb(Mat('plain', '#101012', 0.2), 0, 0, 0, 0.5, 0.02, 0.34, 0.008)
    for s in (-1, 1): g.cb(Mat('plain', '#101012', 0.2), 0, 0.02, s * 0.165, 0.5, 0.015, 0.01, 0); g.cb(Mat('plain', '#101012', 0.2), s * 0.245, 0.02, 0, 0.01, 0.015, 0.34, 0)
    for i in range(3):
        x = -0.15 + i * 0.15
        g.cyl(ceramic(), x, 0.02, -0.07, 0.05, 0.008, 14); g.lathe(ceramic('#f0ece0'), x, 0.028, -0.07, [(0.018, 0), (0.028, 0.02), (0.03, 0.055)], 12)
        g.add(Mat('plain', '#1a0c06', 0.2), disc(0.028, 12), T(x, 0.078, -0.07)); g.torus(gold(), x, 0.08, -0.07, 0.03, 0.003, 12, 3)
        g.cb(Mat('plain', '#d8b060', 0.5, x=0.4), x, 0.02, 0.08, 0.06, 0.035, 0.05, 0.008)


@piece()
def sp_brochures(g):
    for i in range(4):
        with g.at(i * 0.05 - 0.08, i * 0.004, (i % 2) * 0.04, i * 0.35 - 0.4):
            g.cb(paint('#e0e0e0'), 0, 0, 0, 0.15, 0.004, 0.21, 0); g.floor(art.M('sp_brochure'), -0.075, -0.105, 0.075, 0.105, 0.0045, uv=(0, 0, 1, 1))


@piece()
def sp_divan(g):
    """Ottoman divan heaped with cushions. Seat at 0.46."""
    g.mark('seat', 0, 0.46, 0.05); w = Mat('dwood'); v = cloth('#7a2420', 'velvet')
    g.cb(w, 0, 0.05, 0, 2.1, 0.27, 0.9, 0.015); g.cb(gold('#a08040'), 0, 0.26, 0.452, 2.0, 0.02, 0.01, 0)
    g.add(v, cushion(2.06, 0.15, 0.88, 0.15, 6, 0.05), T(0, 0.31, 0))
    for i, x in enumerate((-0.75, -0.25, 0.25, 0.75)):
        g.add(cloth(['#2a3a6a', '#b08030', '#2a3a6a', '#b08030'][i], 'jacquard'), pillow(0.5, 0.45, 0.2), xf(x, 0.68, -0.32, 0.1 * (i - 1.5), rx=1.25))
    for s in (-1, 1): g.cyl(cloth('#b08030', 'velvet'), s * 0.93, 0.56, -0.4, 0.1, 0.75, 14, bev=0.04, axis='z')


@piece()
def sp_traytable(g):
    """Hammered brass tray on a folding stand."""
    w = Mat('dwood')
    for i in range(3):
        with g.at(ry=i * PI / 3): g.ext(w, [(-0.3, 0), (-0.12, 0), (0, 0.2), (0.12, 0), (0.3, 0), (0.3, 0.55), (-0.3, 0.55)], 0.025, z=-0.012)
    g.lathe(brass('#c09048', 0.35), 0, 0.55, 0, [(0, 0), (0.42, 0), (0.46, 0.04), (0.45, 0.045), (0.41, 0.012), (0, 0.012)], 36)
    g.torus(brass('#a07838'), 0, 0.565, 0, 0.3, 0.005, 32, 4)


@piece()
def sp_calfbag(g):
    """Expensive calfskin holdall."""
    l = Mat('bleather', '#c8a080')
    g.add(l, soft(0.6, 0.32, 0.3, 0.45, 18, 10), T(0, 0.16, 0))
    for s in (-1, 1):
        g.add(leather('#3a2014'), soft(0.04, 0.335, 0.315, 0.45, 8, 10), T(s * 0.15, 0.16, 0))
        g.tube(leather('#3a2014'), spline([(-0.15, 0.3, s * 0.08), (0, 0.45, s * 0.03), (0.15, 0.3, s * 0.08)], 6), 0.012, 6)
    g.cc(brass(), 0, 0.322, 0, 0.4, 0.008, 0.012, 0)


@piece()
def sp_clothes(g):
    """Clothes sorted by type."""
    folded(g, -0.4, 0, 0, 0.34, 0.28, '#2a3448', 3, 'denim'); folded(g, 0, 0, 0.02, 0.3, 0.26, ['#1c1c1e', '#3a3a3c', '#1c1c1e'], 4, ry=0.05)
    folded(g, 0.38, 0, -0.02, 0.26, 0.22, ['#b8b4ac', '#6a6a70'], 3, ry=-0.06)


def _heap(g, c, tex, seed):
    col_ = [ground(4), sphere(0.15).xf(xf(0, 0, 0, s=(1.3, 0.6, 1))), sphere(0.1).xf(T(0.2, 0, 0.1))]
    both(g, cloth(c, tex), bl.cloth(0.8, 0.7, (0.05, 0.25, 0), col_, n=18, frames=40, ry=0.4, jitter=0.15, seed=seed))
family('sp_heap0', _heap, '#e8e8e8', 'fabric', 21); family('sp_heap1', _heap, '#d8d8d8', 'weave', 22)


@piece()
def sp_beanbag(g):
    m = displace(superellipsoid(0.95, 0.7, 0.95, 0.8, n=20, m=12), 0.04, 3, 2).copy(); m.P[:, 1] += 0.3
    top = m.P[:, 1] > 0.35; r = np.hypot(m.P[:, 0], m.P[:, 2] - 0.1); m.P[top, 1] -= 0.18 * np.clip(1 - r[top] / 0.35, 0, 1)
    m.P[:, 1] = np.maximum(m.P[:, 1], 0); g.add(leather('#e0e0e0'), resmooth(m))


@piece()
def sp_board(g):
    """A skim board leaning on a wall behind it."""
    o = organic(0.55, 1.9, 32, 0.0, 0, 0.9)
    with g.at(0, 0.95, 0, rx=PI / 2 - 0.18):
        g.add(plastic('#20b0c0', 0.25), blobform(o, [(0.95, -0.03), (1, 0), (0.95, 0.03)]))
        g.cb(plastic('#ff4080', 0.3), 0, 0.028, 0, 0.08, 0.005, 1.6, 0); g.cb(plastic('#ffd020', 0.3), 0.1, 0.028, 0.1, 0.04, 0.005, 1.2, 0)


@piece()
def sp_medcart(g):
    """Hospital monitor cart."""
    e = enamel('#b8bcb4'); g.cb(e, 0, 0.1, 0, 0.55, 0.75, 0.45, 0.015)
    for i in range(4): g.cb(e.k(0.9), 0, 0.15 + i * 0.17, 0.228, 0.48, 0.15, 0.015, 0.004); g.cb(chrome(r=0.3), 0, 0.25 + i * 0.17, 0.245, 0.2, 0.015, 0.02, 0)
    for sx in (-1, 1):
        for sz in (-1, 1): g.cyl(rubber(), sx * 0.22, 0.05, sz * 0.18, 0.05, 0.03, 10, axis='x')
    g.cb(steel(), 0, 0.85, 0, 0.6, 0.03, 0.5, 0.005)
    g.cb(plastic('#c8c4b4'), 0, 0.88, -0.05, 0.46, 0.36, 0.34, 0.02); g.panel(art.scr('sp_vitals', 1.6, z=1.0), -0.02, 1.07, 0.123, 0.36, 0.24)
    for i in range(3): g.cyl(plastic('#303030'), 0.2, 0.98 + i * 0.07, 0.12, 0.015, 0.02, 8, axis='z')
    g.tube(rubber('#202020'), spline([(0.2, 0.9, 0.1), (0.4, 0.6, 0.2), (0.35, 0.3, 0.25), (0.28, 0.5, 0.1)], 5), 0.006, 4)


@piece()
def sp_o2(g):
    for i, c in enumerate(('#3a6a48', '#3a6a48', '#2a2a2a')):
        x = (i - 1) * 0.24; g.lathe(enamel(c), x, 0, 0, [(0.1, 0), (0.1, 1.1), (0.07, 1.2), (0.03, 1.24)], 14); g.cyl(brass(), x, 1.24, 0, 0.02, 0.1, 8); g.cyl(chrome(), x, 1.3, 0.02, 0.03, 0.02, 10, axis='z')
    g.cc(steel(), 0, 0.9, 0.11, 0.75, 0.03, 0.01, 0)


@piece()
def sp_overbed(g):
    f = chrome(r=0.3); g.cb(f, -0.35, 0.05, 0, 0.05, 0.04, 0.5, 0.005); g.cb(f, -0.1, 0.05, 0.23, 0.55, 0.04, 0.04, 0); g.cb(f, -0.1, 0.05, -0.23, 0.55, 0.04, 0.04, 0)
    g.cb(f, -0.35, 0.05, 0, 0.04, 0.85, 0.06, 0.005); g.cb(Mat('laminate', mode='std'), 0, 0.9, 0, 0.8, 0.03, 0.4, 0.008)


@piece()
def sp_luggage(g):
    """Folding luggage rack with a case."""
    c = chrome(r=0.25)
    for s in (-1, 1): g.rod(c, (s * 0.3, 0, -0.22), (s * 0.3, 0.5, 0.22), 0.012); g.rod(c, (s * 0.3, 0, 0.22), (s * 0.3, 0.5, -0.22), 0.012)
    for z in (-0.22, 0.22): g.rod(c, (-0.3, 0.5, z), (0.3, 0.5, z), 0.012)
    for x in (-0.2, 0, 0.2): g.cc(leather('#1a1a1a'), x, 0.5, 0, 0.05, 0.005, 0.44, 0)
    g.cb(leather('#4a2c1c'), 0, 0.51, 0, 0.7, 0.22, 0.46, 0.03, seg=2); g.cb(brass(), 0, 0.61, 0, 0.705, 0.012, 0.465, 0)
