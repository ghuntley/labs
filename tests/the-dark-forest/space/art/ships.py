# The three stellar-class warships of the combined fleet. About 40 units long, nose toward +z.
import math
import numpy as np
from yard import *
from yard import REG

CAP = dict(ao=5.0, bevel=0.12, mid=5000, far=420, cell=(2.4, 1.2), scale=1.0, out2=1536)


def lens(R, H, n=10, r0=0.0, k=1.0):
    """Half profile of a lens from the rim inward: [(r, h)]."""
    return [(R * u, H * (1 - u ** 2) ** 0.8 * k) for u in np.linspace(1, r0, n)]


@ship('warship1', **CAP, pal='asia', farname='far1', proj={1: ('y', (0, 0, 7)), 2: ('z', (0, 0, 0))})
def natural():
    """Natural Selection: a vast mirrored disc carried ahead of a separate cylindrical drive."""
    m = Yard(11); C = (0, 0, 7.0); R = 12.5; S = 72
    with m.grp(1):
        # underside, rim and terraced crown
        prof = [(-3.0, 0, 'hull'), (-2.9, 2.5), (-2.5, 5.0, 'trench'), (-2.35, 5.2), (-2.2, 6.0, 'mirror')]
        for u in np.linspace(0.5, 0.97, 7): prof.append((-2.2 * (1 - ((u - 0.48) / 0.52) ** 1.6) - 0.35, R * u))
        prof += [(-0.42, R, 'grey'), (-0.3, R + 0.08, 'ports'), (0.3, R + 0.08, 'grey'), (0.42, R, 'mirror')]
        def crown(u): return 0.42 + 2.6 * (1 - u ** 1.8)
        for u in np.linspace(0.98, 0.72, 6): prof.append((crown(u), R * u))
        prof += [(crown(0.72), R * 0.72 - 0.05, 'trench'), (crown(0.72) - 0.25, R * 0.71), (crown(0.66) - 0.25, R * 0.67, 'ports'), (crown(0.66) + 0.25, R * 0.665, 'mirror')]
        for u in np.linspace(0.66, 0.36, 6): prof.append((crown(u) + 0.25, R * u))
        prof += [(crown(0.36) + 0.25, R * 0.355, 'ports'), (crown(0.36) + 0.6, R * 0.35, 'mirror')]
        for a in np.linspace(0, math.pi / 2, 7): prof.append((crown(0.36) + 0.6 + 1.3 * math.sin(a), R * 0.35 * math.cos(a)))
        prof[-1] = (prof[-1][0], 0)
        m.turn(prof, 'mirror', C, S, axis='y', smooth=35)
        # radial buttresses over the crown
        with m.around(8, 'y', C, 22.5):
            with m.at(C):
                pts = [(R * u, crown(u)) for u in (0.7, 0.8, 0.9, 1.0)]
                rings = [np.array([(r, y - 0.2, -0.5 + i * 0.08), (r, y + 0.28 - i * 0.05, -0.25), (r, y + 0.28 - i * 0.05, 0.25), (r, y - 0.2, 0.5 - i * 0.08)]) for i, (r, y) in enumerate(pts)]
                m.loft(rings, 'hull', smooth=20, capmat='dark')
                m.hull([(-0.9, 0.5, 0.55, 0, R), (0.9, 0.5, 0.55, 0, R)], 'grey', cap='dark')
                m.turret((R * 0.86, crown(0.86) + 0.1, 0), 0.4)
                with m.fine(0.4):
                    m.blk((R + 0.5, 0, 0), (0.1, 0.2, 0.3), 'lamp', bottom=True)
                    m.city(RT(rot('z', 180), (R * 0.62, -1.9, 0)), 2.5, 2.0, 0.35, 10, 3)
        with m.around(8, 'y', C, 0):
            with m.at(C):
                m.dome((R * 0.5, crown(0.5) + 0.2, 0), 0.55, mat='grey')
        m.mast((0, 4.6, 7), (0, 1, 0), 2.6, 0.08)
        m.turn([(-3.6, 0, 'dark'), (-3.6, 1.6, 'grey'), (-2.8, 2.4)], 'grey', C, 24, axis='y')
    # the neck: an open truss around a core, with the hangar beneath
    m.turn([(-6, 1.5, 'trench'), (-3, 1.3), (0, 1.6, 'grey'), (1, 2.0)], 'trench', seg=20)
    with m.around(4, 'z', a0=45):
        m.truss((2.6, 0, -6), (3.4, 0, -1.5), 0.9, 5, 0.07)
        m.beam((2.4, 0, -6.5), (2.4, 0, -5.5), 1.4, 1.4, 'grey', 1, up=(1, 0, 0))
    m.hull([(-1.5, 1.3, 0.6, -2.6), (3.5, 1.5, 0.7, -2.6), (4.5, 1.0, 0.4, -2.5)], 'grey', cap='bay')
    m.mark('hangar', (0, -3.2, 1.5))
    # the drive cylinder
    with m.grp(2):
        prof = [(-15.5, 2.6, 'dark'), (-15.2, 3.3, 'grey'), (-14.6, 3.6, 'hull'), (-11.5, 3.6, 'trench'), (-11.4, 3.3), (-10.2, 3.3, 'hull'), (-10.1, 3.6), (-7.5, 3.6, 'grey'), (-6.6, 3.2), (-5.8, 2.2, 'dark'), (-5.6, 1.4)]
        m.turn(prof, 'hull', seg=40, smooth=35)
        m.band(-13.2, 3.58, 0.5, 0.12, 'accent', seg=40)
        m.drive((0, 0, -20), 4.4, 5.2, 40, rings=4, ribs=12)
        with m.around(4, 'z', a0=45):
            m.radiator(3.4, 8.6, -14.5, -8.0, sweep=-2.5, taper=0.6, n=5)
        with m.around(4, 'z'):
            m.tank((4.5, 0, -10.5), 0.95, 6.5, 'mirror')
            with m.fine(0.4):
                for z in (-12.5, -8.5): m.beam((3.4, 0, z), (4.0, 0, z), 0.5, 0.6, 'dark')
                m.city(mul(RT(rot('z', -68)), T(0, 3.55, -8.8)), 1.2, 2.2, 0.3, 8, 5)
    return m


def dagger(w, h, y=0, x=0, c=0.3):
    """A faceted armoured section with a trench along each flank."""
    P = [(0, h), (w * 0.45, h), (w * 0.92, h * 0.35), (w, h * 0.22), (w * 0.9, h * 0.16), (w * 0.9, -h * 0.16), (w, -h * 0.22), (w * 0.92, -h * 0.35), (w * 0.5, -h * 0.9), (0, -h)]
    return np.array(sym(P)) + [x, y]


DAG = ['hull', 'mirror', 'grey', 'dark', 'trench', 'dark', 'grey', 'hull', 'grey']


def dagmat(i, j): return DAG[j if j < 9 else 17 - j]


@ship('warship2', **CAP, pal='europe', farname='far2', proj={1: ('y', (0, 0.8, 0.5))})
def quantum():
    """Quantum: a long armoured blade of stepped decks around a spherical command core."""
    m = Yard(5)
    K = [(-15.5, 3.6, 2.8, 0), (-13, 4.4, 3.3, 0), (-6, 4.4, 3.3, 0), (-3, 3.8, 2.9, 0), (6, 3.0, 2.2, 0), (13, 2.0, 1.5, -0.1), (18, 1.1, 0.8, -0.2), (21, 0.35, 0.3, -0.3)]
    m.hull(K, 'hull', sec=dagger, mats=dagmat, smooth=20)
    at = lambda z: interp(K, z)
    # command sphere
    with m.grp(1):
        m.sphere((0, 0.8, 0.5), 4.3, 'mirror', 48, 24, axis='y')
        m.turn([(-0.5, 4.2, 'grey'), (-0.4, 4.6), (-0.25, 4.65, 'ports'), (0.25, 4.65, 'grey'), (0.4, 4.6), (0.5, 4.2)], 'grey', (0, 0.8, 0.5), 48, axis='y')
        m.turn([(3.6, 2.4, 'grey'), (4.0, 2.3, 'hull'), (4.5, 1.2), (4.6, 0)], 'grey', (0, 0.8, 0.5), 24, axis='y')
    m.mast((0, 5.3, 0.5), (0, 1, 0), 2.8, 0.08)
    # dorsal terraces aft
    m.hull([(-14.5, 2.2, 0.6, 3.4), (-13.5, 2.6, 0.8, 3.6), (-6.5, 2.4, 0.8, 3.6), (-4.5, 1.6, 0.4, 3.2)], 'hull', sec=lambda w, h, y, x: np.array(sym([(0, h), (w * 0.7, h), (w, h * 0.3), (w, -h * 0.3), (w, -h)])) + [x, y], mats=lambda i, j: 'ports' if j in (2, 5) else 'hull')
    m.hull([(-13.5, 1.2, 0.6, 4.7), (-12.8, 1.5, 0.8, 4.9), (-9, 1.3, 0.7, 4.9), (-7.5, 0.8, 0.3, 4.5)], 'mirror')
    m.hull([(-12.5, 0.6, 0.5, 6.0), (-10.5, 0.7, 0.6, 6.1), (-9.8, 0.4, 0.3, 5.9)], 'grey')
    m.mast((0.3, 6.5, -11.8), (0, 1, -0.1), 2.6, 0.07); m.mast((-0.4, 6.5, -11), (-0.2, 1, 0), 1.6, 0.05, None)
    # forward spine and keel
    m.hull([(4, 0.9, 0.5, 2.5), (12, 0.6, 0.4, 1.8), (17, 0.25, 0.15, 0.9)], 'grey')
    m.hull([(-14, 1.2, 0.8, -3.4), (-5, 1.3, 0.9, -3.4), (8, 0.7, 0.5, -2.2), (12, 0.3, 0.2, -1.6)], 'grey', cap='bay')
    for z in (7, 10.5, 14):
        w, h, y = at(z); m.turret((0, h + y + 0.45 - (z - 7) * 0.02, z), 0.5 - (z - 7) * 0.025)
    m.turret((0, -4.2, -9), 0.6, (0, -1, 0)); m.turret((0, -3.3, 3), 0.5, (0, -1, 0))
    # drives
    m.turn([(-16.5, 2.4), (-15.4, 3.0)], 'dark', seg=28)
    m.drive((0, 0, -20), 3.1, 4.2, 32, rings=3, ribs=8)
    with m.both():
        # outrigger drive pods
        m.hull([(-15.5, 1.5, 1.6, 0, 5.6), (-14, 1.9, 2.0, 0, 5.6), (-7, 1.8, 1.9, 0, 5.6), (-3.5, 1.0, 1.1, 0, 5.2), (-2, 0.4, 0.5, 0, 5.0)], 'hull', sec=dagger, mats=dagmat)
        m.drive((5.6, 0, -18.8), 1.8, 3.6, 24, rings=2, mark=False)
        m.slab([(4, -13), (4.5, -13), (4.5, -6), (4, -6)], -1, 1, 'trench', bev=0)
        with m.at((6.8, 1.2, 0), rot('z', 28)): m.radiator(0, 3.6, -14, -8, sweep=-2.2, taper=0.55, n=4)
        with m.at((6.8, -1.2, 0), rot('z', -28)): m.radiator(0, 2.6, -13, -9, sweep=-1.5, taper=0.6, n=3)
        # layered armour along the shoulders
        for i, z in enumerate((5.5, 9, 12.5)):
            w, h, y = at(z); w2, h2, _ = at(z + 3)
            m.hull([(z, 0.35, 0.5, y + h * 0.55, w * 0.72), (z + 0.4, 0.5, 0.6, y + h * 0.55, w * 0.72), (z + 3, 0.3, 0.35, y + h2 * 0.5, w2 * 0.72)], 'hull' if i % 2 else 'mirror', cap='dark')
        m.beam((1.3, -1.3, 8), (1.1, -1.0, 22), 0.3, 0.4, 'steel', 1, taper=0.5)
        m.turret((5.6, 1.9, -9), 0.5); m.dome((5.6, 1.9, -12), 0.6, mat='grey')
        m.city(T(1.9, 4.35, -8), 0.8, 3, 0.3, 8, 7)
        m.city(RT(rot('z', 180), (1.9, -3.0, -10)), 1.0, 8, 0.4, 24, 8)
        m.city(RT(rot('z', -90), (3.95, 0, -10)), 0.9, 7, 0.35, 20, 9)
        with m.fine(0.4):
            for z in range(-14, -5, 2): m.beam((4.3, 1.1, z), (2.0, 3.35, z), 0.25, 0.2, 'grey')
            m.blk((7.6, 0, -10), (0.15, 0.2, 0.4), 'lamp', bottom=True)
    m.marks['eng1'] = [-5.6, 0, -18.8]; m.marks['eng2'] = [5.6, 0, -18.8]
    for x, n in ((-5.6, 'eng1'), (5.6, 'eng2')): m.meta['eng'].append([x, 0, -18.8, 1.8]); m.meta['engn'][n] = 1.8
    return m


@ship('warship3', **CAP, pal='america', farname='far3', proj={1: ('z', (0, 0, 0))})
def bronze():
    """Bronze Age: twin heavy hulls flanking a stack of habitat drums and an open coil drive."""
    m = Yard(9)
    # core
    m.turn([(-14, 2.2, 'grey'), (-12, 2.6, 'hull'), (-8, 2.6, 'trench'), (-7.8, 1.8), (12, 1.6, 'grey'), (13, 2.2)], 'hull', seg=28)
    m.coil((0, 0, -19.5), 3.2, 5.8, 4, 32)
    with m.grp(1):
        for i, z in enumerate((-4.5, 1.5, 7.5)):
            r = 5.6 - i * 0.5; L = 2.2
            prof = [(z - L, 1.6, 'trench'), (z - L, r * 0.6, 'hull'), (z - L * 0.9, r * 0.85, 'mirror'), (z - L * 0.6, r * 0.98), (z - L * 0.35, r, 'ports'), (z - L * 0.12, r, 'grey'), (z + L * 0.12, r, 'ports'), (z + L * 0.35, r, 'mirror'), (z + L * 0.6, r * 0.98), (z + L * 0.9, r * 0.85, 'hull'), (z + L, r * 0.6, 'trench'), (z + L, 1.6)]
            m.turn(prof, 'hull', seg=48, smooth=35)
            with m.around(6, 'z', a0=30 * i):
                m.hull([(z - L * 0.8, 0.5, 0.3, r * 0.97), (z - L * 0.5, 0.7, 0.4, r), (z + L * 0.5, 0.7, 0.4, r), (z + L * 0.8, 0.5, 0.3, r * 0.97)], 'grey', cap='dark')
        # prow
        m.turn([(12.5, 1.8, 'grey'), (13, 3.0, 'mirror'), (14.5, 3.3), (16.5, 2.8), (18.5, 1.9), (20, 1.0, 'grey'), (21, 0.3), (21.2, 0)], 'mirror', seg=36, sy=0.8)
        m.turn([(14.0, 3.2), (14.0, 3.36), (14.5, 3.4), (14.5, 3.25)], 'accent', seg=36, sy=0.8)
    m.marks['eng0'] = [-8.5, 0, -20]; m.marks['eng1'] = [8.5, 0, -20]
    for x, n in ((-8.5, 'eng0'), (8.5, 'eng1')): m.meta['eng'].append([x, 0, -20, 2.1]); m.meta['engn'][n] = 2.1
    with m.both():
        K = [(-16, 1.7, 2.2, 0, 8.5), (-14, 2.0, 2.8, 0, 8.5), (-4, 2.0, 2.8, 0, 8.5), (4, 1.7, 2.2, 0, 8.3), (12, 1.2, 1.5, 0, 8.0), (16, 0.6, 0.8, 0, 7.8), (17.5, 0.2, 0.3, 0, 7.7)]
        m.hull(K, 'hull', sec=dagger, mats=dagmat, smooth=20)
        m.drive((8.5, 0, -20), 2.1, 4.2, 24, rings=3, ribs=6, mark=False)
        # bridges to the core
        m.hull([(-13, 2.6, 0.9, 0, 4.6), (-12, 2.8, 1.1, 0, 4.6), (-9.5, 2.8, 1.1, 0, 4.6), (-8.5, 2.6, 0.7, 0, 4.6)], 'grey', cap='trench')
        m.beam((1.5, 0, 11), (7.5, 0, 9.5), 1.4, 0.8, 'grey', 1)
        m.beam((1.5, 0, -1.5), (7, 0, -1.5), 1.0, 0.7, 'dark', 1)
        m.truss((2.4, 1.5, -8.5), (7, 1.8, -6.5), 0.6, 5)
        # dorsal works
        m.hull([(-13, 1.0, 0.5, 3.0, 8.5), (-12, 1.2, 0.7, 3.2, 8.5), (-6, 1.1, 0.7, 3.2, 8.5), (-4.5, 0.7, 0.3, 2.9, 8.5)], 'mirror')
        m.fin([(-13, 3.5), (-12.5, 6.2), (-11, 6.2), (-8, 3.5)], 8.35, 8.65, 'hull', bev=0.05)
        m.fin([(-13, -2.5), (-12.5, -5.5), (-11, -5.5), (-7, -2.5)], 8.35, 8.65, 'grey', bev=0.05)
        m.mast((8.5, 6.1, -12), (0, 1, 0), 1.2, 0.06)
        for z, y in ((-1, 2.5), (3, 2.2), (7, 1.9)): m.turret((8.3, y, z), 0.45)
        m.tank((10.6, -1.6, -9), 0.8, 7, 'grey')
        m.city(T(4.6, 1.05, -10.8), 3.5, 3, 0.4, 20, 4)
        m.city(RT(rot('z', 180), (8.5, -2.6, -5)), 1.6, 6, 0.4, 18, 6)
        m.city(RT(rot('z', -90), (10.3, 0, -10)), 0.8, 7, 0.3, 18, 12)
    for a in (90, 270):
        with m.at(R=rot('z', a)): m.radiator(2.5, 6.8, -13.5, -8.5, sweep=-2, taper=0.6, n=4)
    return m
