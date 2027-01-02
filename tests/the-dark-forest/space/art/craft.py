# Fighters, shuttles and the other craft seen up close. Nose toward +z, in metres.
import math
import numpy as np
from yard import *
from yard import REG
from tex import ss, mix, h1, fbm

SMALL = dict(res=1024, ao=1.5, bevel=0.04, mid=3500, cell=(1.4, 0.8), scale=0.8, capital=False, grime=0.5, tilt=0.006, spec=dict(detail=0))


def cfg(**k): return {**SMALL, **k}


def twin_drive(m, x, y, z, r, L, **k):
    m.drive((x, y, z), r, L, **k)
    nm = f'eng{len(m.meta["eng"])}'; m.marks[nm] = [-x, y, z]; m.meta['eng'].append([-x, y, z, r]); m.meta['engn'][nm] = r


def chine(w, h, y=0, x=0, c=0.3):
    return np.array(sym([(0, h), (w * 0.5, h * 0.85), (w, h * 0.05), (w * 0.92, -h * 0.2), (w * 0.5, -h * 0.8), (0, -h * 0.85)])) + [x, y]


def canopy(m, keys, n=14):
    m.body(keys, 'glass', n=n, e=2.2, steps=12, low=0.3)


def stripe(g, c, mask, col, rough=0.4):
    k = np.asarray(mask, np.float32) * g.is_('paint', 'paint2', 'hull')
    c['alb'] = mix(c['alb'], np.array(col, np.float32) * (0.92 + 0.16 * c['r1'])[:, None], k); c['metal'] = mix(c['metal'], 0.1, k)


def band(x, a, b, e=0.01): return ss(a - e, a + e, x) * (1 - ss(b - e, b + e, x))


@ship('fighter', **cfg(res=1536, out2=1024, base={'paint': ((0.52, 0.54, 0.57), 0.36, 0.25, 1.0, 0.8), 'paint2': ((0.07, 0.08, 0.10), 0.4, 0.4, 1.0, 0.8)}))
def fighter():
    """A fleet fighter: a faceted lifting body between two drive nacelles."""
    m = Yard(3)
    m.hull([(-4.8, 0.9, 0.55, 0), (-3, 1.25, 0.75, 0), (0, 1.15, 0.7, 0), (2.5, 0.8, 0.5, -0.05), (4.8, 0.4, 0.26, -0.15), (6.5, 0.06, 0.05, -0.22)], 'paint', sec=chine, mats=lambda i, j: 'paint2' if 3 <= j <= 6 else 'paint', smooth=25)
    canopy(m, [(-1.2, 0.2, 0.05, 0.62), (0.2, 0.55, 0.42, 0.6), (1.8, 0.5, 0.4, 0.52), (3.4, 0.12, 0.05, 0.36)])
    m.tube(bez([(0, 0.7, -1.2), (0, 1.03, 0.2), (0, 0.93, 1.8), (0, 0.42, 3.4)], 5), 0.03, 'dark', 5)
    m.tube(bez([(-0.55, 0.6, 1.0), (-0.3, 0.92, 1.05), (0, 1.0, 1.07), (0.3, 0.92, 1.05), (0.55, 0.6, 1.0)], 4), 0.035, 'dark', 5)
    m.hull([(-4.6, 0.35, 0.2, 0.6), (-2, 0.4, 0.25, 0.72), (-1, 0.25, 0.12, 0.68)], 'paint2')
    with m.fine(0.6):
        for k in range(6): m.blk((0, 0.93 - max(0, k - 3) * 0.03, -2.2 - k * 0.35), (0.5, 0.06, 0.15), 'dark')
    m.hull([(-4, 0.5, 0.2, -0.65), (1, 0.5, 0.22, -0.62), (2.5, 0.2, 0.1, -0.5)], 'grey')
    with m.both():
        m.hull([(-5.3, 0.55, 0.55, -0.1, 1.75), (-4.5, 0.68, 0.66, -0.1, 1.75), (-1.5, 0.66, 0.62, -0.1, 1.75), (0.3, 0.5, 0.45, -0.1, 1.7), (0.9, 0.42, 0.36, -0.12, 1.68)], 'paint', cap='black')
        m.hull([(0.6, 0.55, 0.5, -0.1, 1.69), (0.95, 0.5, 0.44, -0.12, 1.68), (1.0, 0.4, 0.34, -0.12, 1.68)], 'grey', cap='black')
        twin_drive(m, 1.75, -0.1, -6.2, 0.6, 1.1, seg=20, rings=2, name='eng0')
        m.wingp((2.2, -0.1, 0.2, 4.6, 0.36), (4.7, -0.35, -2.4, 1.9, 0.14), 'paint', 3)
        m.wingp((0.7, -0.1, 3.6, 1.6, 0.14), (1.9, -0.2, 2.3, 0.6, 0.06), 'paint2')
        # wingtip rail
        m.hull([(-4.6, 0.14, 0.18, -0.35, 4.8), (-4.2, 0.2, 0.24, -0.35, 4.8), (-1.6, 0.18, 0.2, -0.35, 4.8), (-1.2, 0.1, 0.12, -0.35, 4.8)], 'paint2')
        for dy in (-0.07, 0.07): m.beam((4.8, -0.35 + dy, -1.4), (4.8, -0.35 + dy, 0.5), 0.1, 0.06, 'steel')
        m.blk((4.8, -0.1, -3.2), (0.08, 0.04, 1.4), 'blue')
        with m.at((1.9, 0.45, 0), rot('z', 62)): m.wingp((0, 0, -2.4, 2.6, 0.16), (1.7, 0, -4.3, 0.9, 0.07), 'paint')
        with m.at((1.9, -0.6, 0), rot('z', -55)): m.wingp((0, 0, -3.2, 1.6, 0.12), (0.6, 0, -4.2, 0.7, 0.06), 'paint2')
        m.city(T(1.75, 0.5, -1.0), 0.5, 1.6, 0.08, 8, 2, uvs=0.6)
        with m.fine(0.6):
            m.tank((3.3, -0.55, -2.6), 0.16, 2.4, 'grey', 10, 1); m.blk((3.3, -0.35, -2.6), (0.08, 0.25, 1.0), 'dark', bottom=True)
            m.blk((2.42, -0.1, -0.2), (0.08, 0.12, 0.3), 'lamp', bottom=True)
    m.mark('gunL', (4.8, -0.35, 0.5)); m.mark('gunR', (-4.8, -0.35, 0.5))
    return m


def mark_fighter(g, c):
    x, y, z = np.abs(g.p[:, 0]), g.p[:, 1], g.p[:, 2]
    stripe(g, c, band(x, 3.0, 3.5) + band(x, 3.65, 3.8), (0.5, 0.06, 0.03))
    stripe(g, c, band(z, 4.2, 9) * (x < 1), (0.06, 0.07, 0.08))
    stripe(g, c, band(z, -0.2, 0.1) * (x > 1.1) * (x < 2.5), (0.5, 0.06, 0.03))
    stripe(g, c, (y > 1.6), (0.5, 0.06, 0.03))
    # stencilled blocks
    st = band(z, -3.6, -2.6) * band(y, -0.2, 0.1) * (x > 2.3) * (x < 2.6) * (h1(np.floor(z * 12), np.floor(y * 14), 3) > 0.5)
    stripe(g, c, st, (0.05, 0.05, 0.05))


@ship('shuttle', **cfg(base={'paint': ((0.55, 0.56, 0.58), 0.28, 0.1, 0.6, 0.3), 'paint2': ((0.08, 0.09, 0.11), 0.35, 0.5, 0.8, 0.5)}, cell=(2.0, 1.2), grime=0.3, vary=0.06))
def shuttle():
    """A smooth passenger shuttle of the fleets."""
    m = Yard(4)
    K = [(-6.8, 1.9, 1.0, 0), (-5, 2.4, 1.4, 0.05), (-1, 2.5, 1.55, 0.1), (2.5, 2.2, 1.35, 0), (5, 1.5, 0.85, -0.25), (6.6, 0.7, 0.4, -0.4), (7.1, 0.15, 0.1, -0.45)]
    n = 28
    def mats(i, j):
        a = (j + 0.5) / n * 360; a = 180 - a if 90 < a < 270 else a
        a = (a + 180) % 360 - 180
        if a < -25: return 'paint2'
        if 10 <= i <= 12 and 14 < a < 90: return 'glass'
        if 4 <= i <= 8 and 0 < a < 14: return 'glass'
        return 'paint'
    m.body(K, 'paint', n=n, e=2.6, steps=18, low=0.75, mats=mats)
    m.hull([(-6, 1.0, 0.2, -1.05), (2, 1.0, 0.2, -1.0), (4, 0.5, 0.1, -0.9)], 'grey')
    m.body([(-6.5, 0.3, 0.1, 1.1), (-4, 0.5, 0.3, 1.45), (-1, 0.2, 0.05, 1.6)], 'paint2', n=10, steps=8)
    m.mast((0, 1.6, -4.5), (0, 1, -0.6), 0.9, 0.04)
    with m.both():
        m.wingp((2.0, -0.5, -1.0, 5.2, 0.5), (4.0, -0.7, -4.6, 1.8, 0.2), 'paint', 3)
        with m.at((3.95, -0.7, 0), rot('z', 70)): m.wingp((0, 0, -4.6, 1.8, 0.18), (1.0, 0, -5.8, 0.8, 0.08), 'paint2')
        m.turn([(-7.0, 0.75), (-6.0, 0.85), (-5, 0.6)], 'grey', (1.05, -0.1, 0), 20)
        twin_drive(m, 1.05, -0.1, -7.7, 0.72, 1.0, seg=20, rings=1, name='eng0')
        m.blk((1.3, -0.45, 5.0), (0.3, 0.08, 0.3), 'lamp', bottom=True)
        m.blk((4.05, -0.7, -5.0), (0.1, 0.1, 0.3), 'blue', bottom=True)
    return m


def mark_shuttle(g, c):
    x, y, z = np.abs(g.p[:, 0]), g.p[:, 1], g.p[:, 2]
    stripe(g, c, band(y, -0.32, -0.2) * (x < 2.8), (0.08, 0.2, 0.45))
    gl = g.is_('glass') & (z < 3.2)
    mull = (np.abs((z / 0.9) % 1 - 0.5) > 0.44)
    c['E'][gl & ~mull] = np.array([1.0, 0.75, 0.45]) * 0.35
    c['alb'][g.is_('glass') & mull] = 0.5
    fr = g.is_('glass') & (z >= 3.2) & ((x < 0.05) | (np.abs(x - 1.1) < 0.05)); c['alb'][fr] = 0.5; c['rough'][fr] = 0.3


@ship('mantis', **cfg(res=1536, out2=1024, mid=5000, ao=2.5, bevel=0.06, grime=1.2, chips=1.2, drive=(1.0, 0.6, 0.3), emit={'glow': (1.0, 0.65, 0.35)}, base={'paint': ((0.42, 0.40, 0.36), 0.5, 0.1, 1.0, 1.0)}, cell=(1.8, 1.2)))
def mantis():
    """Mantis: an unmanned mining tug of exposed frames, tanks and hydraulics around a capture bay."""
    m = Yard(21)
    # the bay: a hollow octagonal shell open at the front
    o, i_ = octo(3.2, 2.7, 0.3), octo(2.7, 2.2, 0.3)
    m.loft([R3(octo(2.6, 2.2), -6.5), R3(o, -5.5), R3(o, 3.6), R3(i_, 3.6), R3(i_, -3.5)], 'paint', mats=lambda i, j: ['paint', 'paint', 'hazard', 'trench'][i], capmat='dark', smooth=20)
    m.loft([R3(octo(3.35, 2.85), 2.6), R3(octo(3.4, 2.9), 2.7), R3(octo(3.4, 2.9), 3.7), R3(octo(2.65, 2.15), 3.7)], 'hazard', cap0=False, cap1=False, smooth=20)
    for z in (-4.5, -2, 0.5): m.loft([R3(octo(3.18, 2.68), z - 0.2), R3(octo(3.35, 2.85), z - 0.12), R3(octo(3.35, 2.85), z + 0.12), R3(octo(3.18, 2.68), z + 0.2)], 'grey', cap0=False, cap1=False)
    for z in (-2.5, -0.5, 1.5): m.blk((0, 2.2, z), (2.5, 0.08, 0.3), 'lamp', R=rot('z', 180))
    m.hull([(-8.8, 2.2, 1.3, 0), (-8.2, 2.7, 1.6, 0), (-6.2, 2.7, 1.8, 0)], 'grey')
    # sensor house
    m.hull([(-5, 1.3, 0.6, 3.2), (-4.5, 1.6, 0.8, 3.4), (-1.5, 1.6, 0.8, 3.4), (-0.8, 1.2, 0.5, 3.2)], 'hazard', cap='glass')
    m.mast((1, 4.1, -4), (0, 1, 0), 3.0, 0.06)
    m.cyl((-0.8, 4.1, -3), (-0.8, 4.8, -3), 0.1, 'steel', 6)
    with m.at((-0.8, 4.8, -3), rot('x', -50)): m.turn([(0, 0), (0.05, 0.5), (0.3, 1.0), (0.36, 1.0), (0.12, 0.5), (0.08, 0)], 'paint', seg=18, axis='y')
    m.city(RT(rot('z', 180), (0, -2.7, -1.5)), 3.6, 7, 0.5, 40, 3)
    m.city(T(0, 2.7, 1.0), 3.4, 2.6, 0.4, 18, 4)
    with m.both():
        m.tank((4.5, 0.2, -2.6), 1.15, 7, 'paint', 20, 3)
        for z in (-4.5, -0.8): m.beam((3.1, 0.2, z), (3.6, 0.2, z), 0.6, 1.2, 'dark')
        m.truss((2.6, 2.5, -6), (2.6, 2.5, 2.5), 0.7, 9, 0.06, 'hazard')
        with m.fine(0.5):
            for k, mt in enumerate(('copper', 'steel', 'accent')): m.tube(bez([(3.25, -1.2 - k * 0.25 + 0.0, -5.5), (3.3, -1.2 - k * 0.25, -1), (3.3, -1.1 - k * 0.25, 2.4)], 4), 0.08, mt, 6)
        # folded manipulator arms
        A, B, C, D = V(2.8, -2.0, 2.0), V(4.6, -3.6, 4.0), V(4.2, -2.6, 6.6), V(3.4, -1.6, 7.4)
        for p in (A, B, C): m.cyl(p - [0.35, 0, 0], p + [0.35, 0, 0], 0.45, 'hazard', 12, bev=0.05)
        m.beam(A, B, 0.45, 0.55, 'hazard', 1); m.beam(B, C, 0.35, 0.45, 'grey', 1)
        m.cyl(A + [0, 0.8, -0.5], (A + B) / 2 + [0, 0.4, 0], 0.14, 'dark', 8); m.cyl((A + B) / 2 + [0, 0.4, 0], B + [0, 0.4, -0.3], 0.08, 'mirror', 8)
        m.cyl(B + [0, -0.4, 0.3], C + [0, -0.4, -0.4], 0.09, 'mirror', 8)
        for s in (-1, 1): m.beam(C, D + [s * 0.35, 0, 0], 0.15, 0.3, 'steel', 1, taper=0.5)
        twin_drive(m, 1.5, 0, -10.5, 1.1, 1.9, seg=20, rings=2, name='eng0')
        m.box((2.6, 2.3, 3.9), (0.7, 0.5, 0.5), 'dark', 0.05); m.blk((2.6, 2.3, 4.16), (0.5, 0.3, 0.04), 'lamp', bottom=True)
        with m.at((4.5, 1.3, -2.6), rot('z', 90)): m.radiator(0, 1.6, -2.5, 2.0, n=4, t=0.06)
        m.box((2.9, 1.2, -7.5), (0.5, 0.6, 0.6), 'dark', 0.05)
    m.mark('bay', (0, 0, 4))
    return m


def mark_mantis(g, c):
    x, y, z = g.p[:, 0], g.p[:, 1], g.p[:, 2]
    hz = g.is_('hazard') & (z > 3.65) & (((x + y) / 0.8) % 1 < 0.5); c['alb'][hz] = 0.04
    stripe(g, c, band(z, -3.2, -2.2) * (np.abs(x) > 3.4), (0.5, 0.12, 0.03))


@ship('claw', **cfg(ao=0.8, bevel=0.02, mid=2500, cell=(0.6, 0.4), scale=0.4, grime=1.1, chips=1.2))
def claw():
    """The six-fingered grapple of Mantis, reaching toward +z around the origin."""
    m = Yard(6)
    m.cyl((0, 0, -9), (0, 0, -2.6), 0.28, 'steel', 12)
    m.truss((0, 0, -9), (0, 0, -3.2), 0.85, 8, 0.05, 'hazard')
    m.turn([(-3.4, 0.3, 'grey'), (-3.3, 0.6, 'hazard'), (-2.7, 0.95), (-2.3, 0.95, 'dark'), (-2.1, 0.7, 'grey'), (-2.0, 0.3, 'blue'), (-2.0, 0)], 'hazard', seg=24)
    for z in (-7, -5): m.band(z, 0.28, 0.3, 0.12, 'hazard', seg=12)
    with m.around(6):
        P = [V(0.8, 0, -2.5), V(1.5, 0, -1.3), V(1.35, 0, 0.3), V(0.8, 0, 1.1)]
        for k, p in enumerate(P[:3]): m.cyl(p - [0, 0.16, 0], p + [0, 0.16, 0], 0.17 - k * 0.02, 'hazard', 12, bev=0.02)
        m.beam(P[0], P[1], 0.2, 0.22, 'steel', 1); m.beam(P[1], P[2], 0.18, 0.2, 'steel', 1, taper=0.8); m.beam(P[2], P[3], 0.16, 0.16, 'steel', 1, taper=0.5)
        m.box(P[3] - [0.04, 0, 0.02], (0.1, 0.2, 0.22), 'dark', 0.02)
        a, b = V(0.6, 0.2, -3.2), V(1.45, 0.2, -1.5)
        m.cyl(a, (a + b) / 2, 0.07, 'hazard', 8); m.cyl((a + b) / 2, b, 0.04, 'mirror', 8)
        m.cyl(P[1] + [0.15, 0, 0.1], P[2] + [0.12, 0, -0.2], 0.04, 'mirror', 6)
    return m


@ship('lifeboat', **cfg(res=512, mid=1200, ao=0.8, cell=(0.8, 0.6), scale=0.5, proj={1: ('z', (0, 0, 0))}))
def lifeboat():
    m = Yard(8)
    with m.grp(1):
        m.turn([(-2.2, 0, 'dark'), (-2.15, 0.8, 'grey'), (-1.9, 1.25, 'paint'), (-1.2, 1.5), (-0.4, 1.5, 'accent'), (0.3, 1.5, 'paint'), (0.9, 1.48, 'green'), (1.0, 1.47, 'paint'), (1.6, 1.25), (2.1, 0.8, 'grey'), (2.3, 0.4, 'glass'), (2.4, 0)], 'paint', seg=28)
        m.band(-1.2, 1.49, 0.12, 0.05, 'grey', seg=28)
    with m.around(4, a0=45):
        m.box((1.45, 0, -1.4), (0.35, 0.45, 0.8), 'grey', 0.05)
        m.beam((1.5, 0, -0.9), (1.5, 0, 0.8), 0.06, 0.12, 'dark')
    m.sphere((0, 0, 2.45), 0.18, 'green', 10, 6)
    return m


@ship('turret', **cfg(res=1536, out2=1024, mid=4000, ao=1.5, cell=(1.2, 0.8), base={'hull': ((0.36, 0.38, 0.41), 0.4, 0.6, 1.0, 0.8)}))
def turret():
    """A twin railgun battery seen from behind its mount."""
    m = Yard(10)
    m.turn([(-3, 3.0, 'dark'), (-2.2, 3.0, 'grey'), (-1.9, 2.6, 'hull'), (-1.8, 2.2, 'dark'), (-1.2, 1.9), (-1.0, 1.6)], 'grey', seg=32, axis='y')
    m.hull([(-2.3, 1.2, 0.7, 0), (-1.8, 1.7, 1.05, 0), (1.2, 1.7, 1.05, 0), (2.3, 1.3, 0.7, 0)], 'hull', c=0.4)
    m.hull([(-1.4, 0.45, 0.25, 1.2), (0.2, 0.5, 0.28, 1.2), (0.6, 0.35, 0.2, 1.15)], 'grey', cap='glass')
    m.blk((0, 1.15, 0.61), (0.3, 0.1, 0.03), 'red', bottom=True)
    m.city(T(0, 1.04, -1.6), 1.6, 0.5, 0.12, 8, 5)
    with m.both():
        x = 0.8
        m.hull([(1.8, 0.42, 0.45, 0, x), (3.2, 0.4, 0.42, 0, x), (3.6, 0.3, 0.32, 0, x)], 'grey')
        for s in (-1, 1): m.beam((x, s * 0.2, 3), (x, s * 0.17, 9.1), 0.34, 0.14, 'steel', 1, taper=0.8)
        m.beam((x, 0, 3), (x, 0, 8.6), 0.08, 0.08, 'blue')
        for k in range(7):
            z = 3.9 + k * 0.75; w = 0.36 - k * 0.012
            m.hull([(z, w, w, 0, x), (z + 0.22, w, w, 0, x)], 'copper' if k % 2 else 'dark', cap='dark')
        m.hull([(8.7, 0.3, 0.34, 0, x), (9.1, 0.26, 0.3, 0, x)], 'grey', cap='black')
        m.cyl((x + 0.3, 0, 3), (x + 0.28, 0, 8.5), 0.05, 'steel', 6)
        # capacitor banks
        m.hull([(-1.9, 0.4, 0.6, 0, 2.1), (-1.6, 0.5, 0.75, 0, 2.15), (1.0, 0.5, 0.75, 0, 2.15), (1.4, 0.35, 0.5, 0, 2.1)], 'grey')
        with m.fine(0.6):
            for k in range(6): m.blk((2.66, 0, -1.3 + k * 0.42), (0.1, 1.0, 0.12), 'dark', bottom=True)
            m.blk((2.15, 0.76, -0.3), (0.1, 0.04, 1.8), 'blue')
            m.tube(bez([(2.1, -0.6, -1.8), (1.8, -1.2, -2.3), (1.2, -1.8, -1.6)], 5), 0.1, 'dark', 6)
    m.mark('gunL', (0.8, 0, 9.2)); m.mark('gunR', (-0.8, 0, 9.2))
    return m


def mark_turret(g, c):
    stripe(g, c, band(g.p[:, 2], 0.6, 0.9), (0.55, 0.3, 0.03))
