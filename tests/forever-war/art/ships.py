# Spacecraft. Nose points +z, up is +y.
import math
import numpy as np
from kit import Model, R, spline

CFG = dict(size=2048, out=2048, ao=6, bevel=0.15, scale=6, lod=0.35, gap=20, margin=3)


def greeble(m, n, box, s=(0.5, 2.0), mats=('grey', 'dark', 'steel'), axis=1, sign=1):
    """Scatter small boxes over a face region box=((x0,y0,z0),(x1,y1,z1))."""
    (x0, y0, z0), (x1, y1, z1) = box; r = m.rng
    for _ in range(n):
        a, b, c = r.uniform(*s), r.uniform(*s) * 0.5, r.uniform(*s) * 1.6
        p = [r.uniform(x0, x1), r.uniform(y0, y1), r.uniform(z0, z1)]
        size = [a, b, c] if axis == 1 else [b, a, c]
        p[axis] += sign * b / 2 * 0.8
        m.use(lod=True, uvs=0.5); m.box(p, size, min(a, b) * 0.15, mat=r.choice(mats)); m.use(lod=False, uvs=1)


def engine(m, c, r, L, glow='glowB', n=16):
    x, y, z = c
    m.lathe([(r * 0.55, 0), (r * 0.6, L * 0.2), (r, L), (r * 0.92, L), (r * 0.5, L * 0.3)], (x, y, z), n, r=(-90, 0, 0), mat='gun', cap=(False, False))
    m.cyl((x, y, z - L * 0.3), (x, y, z - L * 0.35), r * 0.52, n=n, mat=glow)


def hope():
    """Earth's Hope: a converted colony transport, spidery and delicate."""
    m = Model('hope')
    m.cyl((0, 0, -60), (0, 0, 60), 2.2, n=8, mat='steel')
    for k in range(4):
        a = k * math.pi / 2 + 0.78; o = np.array([math.cos(a) * 5, math.sin(a) * 5, 0])
        m.cyl(o + [0, 0, -55], o + [0, 0, 50], 0.5, n=6, mat='grey')
        for z in range(-50, 50, 10):
            b = a + math.pi / 2; o2 = np.array([math.cos(b) * 5, math.sin(b) * 5, 0])
            m.use(lod=True); m.cyl(o + [0, 0, z], o2 + [0, 0, z + 10], 0.25, n=4, mat='steel'); m.use(lod=False)
    # command module
    m.lathe([(3, 50), (8, 54), (9, 62), (7, 70), (3, 76), (0.5, 80)], n=20, r=(90, 0, 0), mat='white')
    m.lathe([(9.1, 60), (9.1, 61.5)], n=20, r=(90, 0, 0), mat='glass', cap=(False, False))
    m.cyl((0, 0, 80), (0, 0, 95), 0.4, 0.1, 6, mat='steel')
    # habitat ring
    m.torus((0, 0, 30), 26, 4, 40, 10, r=(90, 0, 0), mat='white')
    m.torus((0, 0, 30), 30, 0.6, 40, 4, r=(90, 0, 0), mat='glowW')
    for k in range(6):
        a = k * math.pi / 3; m.cyl((0, 0, 30), (math.cos(a) * 24, math.sin(a) * 24, 30), 1.2, n=8, mat='grey')
    m.cyl((0, 0, 24), (0, 0, 36), 7, n=16, mat='grey', bev=1)
    # cargo and tanks
    for i, z in enumerate(range(-30, 20, 12)):
        for k in range(4):
            a = k * math.pi / 2 + i * 0.78
            p = (math.cos(a) * 11, math.sin(a) * 11, z)
            if i % 2: m.ball(p, 5.5, 14, 10, mat='foil' if k % 2 else 'white')
            else: m.box(p, (8, 8, 10), 0.6, r=(0, 0, math.degrees(a)), mat=['orange', 'grey', 'white', 'olive'][k])
    # radiators
    for s in (1, -1):
        m.box((s * 22, 0, -42), (30, 0.4, 14), mat='white'); m.box((0, s * 18, -44), (0.4, 22, 10), mat='dark')
    m.cyl((0, 0, -52), (0, 0, -62), 10, 12, 20, mat='dark', bev=1)
    for k in range(3):
        a = k * 2.094; engine(m, (math.cos(a) * 6, math.sin(a) * 6, -62), 5, 12)
    m.mark('engine', (0, 0, -74))
    return m


def cruiser():
    """Anniversary / Sangre y Victoria class: heavier, armoured."""
    m = Model('cruiser')
    m.hull([(-70, 10, 8), (-55, 16, 11), (10, 15, 10), (50, 9, 7), (80, 3, 3), (88, 1, 1)], 'z', bev=0.8, c=0.4, mat='grey')
    m.hull([(-50, 9, 4, 0, 11), (0, 8, 4, 0, 11), (30, 4, 2, 0, 9)], 'z', bev=0.5, mat='white')
    m.hull([(-20, 4, 4, 0, 17), (-5, 4, 4, 0, 17), (5, 3, 2, 0, 16)], 'z', bev=0.4, mat='dark')
    m.box((0, 18, 0.5), (7, 1, 4), r=(20, 0, 0), mat='glowC')
    with m.both():
        m.hull([(-68, 6, 6, 20, -2), (-30, 6, 6, 20, -2), (-15, 3, 3, 17, -2)], 'z', bev=0.6, mat='white')
        m.box((16, -2, -45), (10, 4, 20), 0.5, mat='dark')
        m.prism([(14, 20), (34, -10), (34, -22), (14, -18)], -0.6, 0.6, bev=0.3, mat='dark')
        for z in (0, 15, 30):
            m.cyl((13, 2, z), (13, 5, z), 2.5, 2, 10, mat='dark'); m.cyl((13, 4.5, z), (13, 4.5, z + 8), 0.5, n=6, mat='gun')
        m.box((15.6, 0, -10), (0.5, 1, 30), mat='glowW')
        engine(m, (20, -2, -68), 5.5, 10)
        engine(m, (6, 0, -70), 6, 12)
        greeble(m, 30, ((2, 9.5, -50), (10, 9.5, 20)), (1, 3))
        greeble(m, 16, ((15, -5, -10), (15, 5, 10)), (1, 2.5), axis=0)
    m.hull([(40, 10, 7.6), (46, 9.6, 7.4)], 'z', mat='orange')
    m.mark('engine', (0, 0, -82))
    return m


def masaryk():
    """Masaryk II: stolid, heavy, obsidian. Modelled at 1:5."""
    m = Model('masaryk', meta={'scale': 5})
    m.hull([(-100, 26, 18), (-85, 32, 22), (40, 32, 22), (85, 22, 15), (104, 12, 8)], 'z', bev=1.5, seg=2, c=0.3, mat='black')
    for z in range(-80, 40, 24):
        m.hull([(z, 33.5, 23.5), (z + 6, 33.5, 23.5)], 'z', bev=0.6, c=0.3, mat='dark')
    m.hull([(-70, 16, 6, 0, 26), (20, 16, 6, 0, 26), (40, 10, 3, 0, 23)], 'z', bev=1, mat='dark')
    m.hull([(-60, 14, 5, 0, -25), (30, 14, 5, 0, -25), (45, 8, 2, 0, -22)], 'z', bev=1, mat='dark')
    m.box((0, -30.2, -10), (16, 0.5, 40), mat='glowO')
    with m.both():
        m.box((32.3, 4, -20), (0.6, 8, 70), mat='blue')
        m.box((32.4, -8, -20), (0.6, 0.8, 100), mat='glowB')
        for y in (-9, 9):
            for x in (8, 20): engine(m, (x, y, -100), 5.5, 12)
        greeble(m, 40, ((17, 22, -80), (22, 22, 40)), (1.5, 4), ('dark', 'gun', 'black'))
        for z in (-50, -10, 30):
            m.cyl((10, 31, z), (10, 35, z), 4, 3, 10, mat='gun'); m.cyl((10, 34, z), (10, 34, z + 14), 0.8, n=6, mat='gun')
    m.ball((0, 6, 96), (4, 3, 4), 12, 8, mat='glass')
    m.mark('engine', (0, 0, -112))
    return m


def tcruiser():
    m = Model('tcruiser', uvs=1)
    m.use(smooth=70)
    m.shell([(-70, 2, 2), (-55, 12, 9), (-30, 20, 13), (0, 18, 12), (30, 10, 8), (60, 4, 4), (80, 0.5, 0.5)], 20, 2.2, axis='z', mat='alien')
    for i in range(9):
        z = -50 + i * 11; k = 1 - abs(z + 25) / 70
        m.torus((0, 0, z), 8 + 13 * k, 1.6, 24, 6, r=(90, 0, 0), sc=(1, 0.68), mat='alien2')
    for k in range(5):
        a = k * 1.2566 + 0.3; d = np.array([math.cos(a), math.sin(a) * 0.7, 0])
        m.tube(spline([d * 14 + [0, 0, -30], d * 30 + [0, 0, -20], d * 34 + [0, 0, 10], d * 22 + [0, 0, 50]], 10), [(4 - i * 0.4, 2 - i * 0.18) for i in range(10)], 8, mat='alien2', hint=tuple(d))
        m.ball(d * 19 + [0, 0, -25], 2.2, 8, 6, mat='glowO')
    m.ball((0, 0, -66), (6, 5, 6), 12, 8, mat='glowO')
    m.ball((0, 11, -10), (6, 4, 14), 12, 8, mat='glowV')
    m.mark('engine', (0, 0, -70))
    return m


def capital():
    return [hope(), cruiser(), masaryk(), tcruiser()]


# ------------------------------------------------------------------ small craft
def scout():
    """Delta-winged scoutship for twelve."""
    m = Model('scout')
    m.shell([(-9, 2.2, 1.3, 0, 2.2), (-6, 2.8, 1.7, 0, 2.3), (2, 2.6, 1.6, 0, 2.2), (7, 1.5, 1.0, 0, 1.9), (11, 0.3, 0.25, 0, 1.6)], 16, 2.6, axis='z', mat='white')
    m.shell([(-8.5, 2.3, 0.7, 0, 1.5), (2, 2.5, 0.7, 0, 1.4), (8, 1.2, 0.5, 0, 1.4), (10.8, 0.3, 0.2, 0, 1.5)], 12, 2.6, axis='z', mat='ablative')
    m.shell([(4, 1.3, 0.6, 0, 3.2), (6, 1.1, 0.6, 0, 3.0), (8, 0.6, 0.3, 0, 2.5)], 10, 2.2, axis='z', mat='glass')
    m.prism([(-9, 3.5), (-5, 3.8), (-8, 6.5), (-10, 6.5)], -0.15, 0.15, bev=0.08, axis='x', mat='white')
    with m.both():
        m.prism([(2, 5), (9, -6), (9, -8.5), (2, -8.5)], 1.5, 1.9, bev=0.15, mat='grey')
        m.prism([(8.6, -5.5), (9.2, -6), (9.2, -8.5), (8.6, -8.5)], 1.45, 1.95, mat='orange')
        engine(m, (1.3, 2.3, -8.8), 1.0, 1.8, 'glowO', 12)
        m.box((3.2, 0.1, -1), (0.3, 0.2, 9), 0.05, mat='steel')
        for z in (-4, 2): m.cyl((2, 1.5, z), (3.2, 0.15, z), 0.12, n=6, mat='steel')
        m.box((2.72, 2.4, -2), (0.1, 0.9, 3), 0.03, mat='dark')
    m.mark('engine', (0, 2.3, -10.6))
    return m


def frame_ship():
    """Throwaway assault frame: open truss with clamps."""
    m = Model('frame')
    for x in (-1.6, 1.6):
        for y in (-0.8, 0.8): m.cyl((x, y, -8), (x, y, 8), 0.1, n=6, mat='steel')
    for z in range(-8, 9, 2):
        for y in (-0.8, 0.8): m.cyl((-1.6, y, z), (1.6, y, z), 0.07, n=5, mat='grey')
        for x in (-1.6, 1.6):
            m.cyl((x, -0.8, z), (x, 0.8, z), 0.07, n=5, mat='grey')
            if z < 8: m.cyl((x, -0.8, z), (x, 0.8, z + 2), 0.05, n=4, mat='grey')
    for z in (-5, -3, -1, 1, 3, 5):
        for s in (1, -1):
            m.box((s * 2.0, 0, z), (0.7, 0.15, 0.8), 0.03, mat='dark'); m.torus((s * 2.5, 0, z), 0.35, 0.05, 10, 4, r=(90, 0, 0), arc=(0, 270), mat='yellow')
    for z, s in ((8.5, 1), (-8.5, -1)):
        m.ball((0, 0.6, z), 0.8, 12, 8, mat='dark'); m.cyl((0, 0.6, z), (0, 0.6, z + s * 2.5), 0.15, 0.1, 8, mat='gun')
        m.cyl((0, -0.8, z - 1), (0, -0.8, z + 1), 0.7, n=12, mat='grey', bev=0.1)
        m.cyl((0, -0.8, z + s), (0, -0.8, z + s * 1.1), 0.5, n=12, mat='glowC')
    m.mark('engine', (0, -0.8, -9.6))
    return m


def fighter():
    m = Model('fighter')
    m.hull([(-10, 2.2, 1.4, 0, 2.6), (-4, 3, 1.9, 0, 2.8), (4, 2.4, 1.6, 0, 2.7), (11, 0.8, 0.6, 0, 2.3), (13, 0.2, 0.2, 0, 2.2)], 'z', bev=0.15, c=0.5, mat='grey')
    m.hull([(2, 1.1, 0.6, 0, 4.3), (5, 1.0, 0.6, 0, 4.2), (8, 0.5, 0.2, 0, 3.5)], 'z', bev=0.08, mat='glass')
    m.hull([(-9, 1.2, 0.6, 0, 4.6), (1, 1.0, 0.5, 0, 4.6)], 'z', bev=0.1, mat='dark')
    with m.both():
        m.prism([(2.5, 3), (9, -5), (9.5, -9), (2.5, -9)], 2.4, 2.9, bev=0.15, mat='dark')
        m.prism([(-9.5, 2.6), (-5, 2.6), (-8, 6), (-10.5, 6)], 8.8, 9.1, bev=0.08, axis='x', mat='grey')
        m.prism([(-9, 2.6), (-6, 2.6), (-8.5, 0), (-10, 0)], 6, 6.3, bev=0.08, axis='x', mat='grey')
        m.cyl((6, 2.3, -6), (6, 2.3, 4), 0.25, 0.18, 8, mat='gun')
        m.hull([(-10, 1.1, 1.1, 3.4, 2.6), (-3, 1.0, 1.0, 3.4, 2.6), (-1, 0.6, 0.6, 3.2, 2.6)], 'z', bev=0.1, mat='white')
        engine(m, (3.4, 2.6, -10), 1.0, 1.6, 'glowB', 12)
        m.box((1.5, 4.45, -4), (0.3, 0.1, 6), mat='orange')
    m.prism([(10, 2.2), (8, 2.2), (9, 0), (10, 0)], -0.15, 0.15, axis='x', mat='steel')
    m.mark('engine', (0, 2.6, -11.6))
    return m


def drone():
    m = Model('drone', uvs=2)
    m.lathe([(0.5, -2.5), (0.7, -1.5), (0.7, 0.5), (0.4, 1.8), (0.05, 2.8)], n=10, r=(90, 0, 0), mat='white')
    m.lathe([(0.72, 0.2), (0.72, 0.5)], n=10, r=(90, 0, 0), mat='red', cap=(False, False))
    for k in range(4):
        with m.at((0, 0, 0), (0, 0, 45 + k * 90)):
            m.prism([(-2.4, 0.5), (-0.8, 0.5), (-2.2, 1.6), (-2.7, 1.6)], -0.04, 0.04, axis='x', mat='dark')
    m.cyl((0, 0, -2.5), (0, 0, -2.6), 0.4, n=10, mat='glowB')
    return m


def tdrone():
    m = Model('tdrone', uvs=2)
    m.use(smooth=80)
    m.lathe([(0.3, -3), (0.8, -1.5), (0.9, 0), (0.6, 1.8), (0.05, 3.2)], n=16, r=(90, 0, 0), mat='mirror')
    m.ball((0, 0.55, 1.5), (0.25, 0.15, 0.35), 10, 6, mat='glass')
    for k in range(3):
        with m.at((0, 0, 0), (0, 0, k * 120)):
            m.tube(spline([(0, 0.7, -0.5), (0, 1.5, -1.8), (0, 1.7, -3.2)], 6), [0.2, 0.18, 0.15, 0.12, 0.08, 0.03], 6, mat='alien2')
    m.ball((0, 0, -3), 0.35, 10, 6, mat='glowO')
    return m


def tcarrier():
    m = Model('tcarrier')
    m.use(smooth=70)
    m.shell([(-12, 1, 1, 0, 4), (-9, 4.5, 3.2, 0, 4.2), (-2, 6, 4, 0, 4.5), (5, 5, 3.4, 0, 4.2), (10, 2.5, 1.8, 0, 3.6), (13, 0.3, 0.3, 0, 3.2)], 20, 2.3, axis='z', mat='alien')
    for i in range(7):
        z = -8 + i * 2.6; k = 1 - (abs(z + 1) / 13) ** 2
        m.torus((0, 4.4, z), 6.1 * k, 0.3, 24, 6, r=(90, 0, 0), sc=(1, 0.68), mat='alien2')
    with m.both():
        m.box((5.6, 3.2, -1), (0.8, 2.6, 5), 0.3, mat='glowO')
        for z in (-6, 0, 6): m.tube(spline([(3.5, 2.5, z), (6.5, 2, z), (7.5, 0, z + 0.5)], 6), [0.6, 0.5, 0.45, 0.4, 0.3, 0.25], 8, mat='alien2')
        m.ball((2.5, 4.5, -10.5), (1.2, 1.2, 1), 10, 8, mat='glowO')
    return m


def broom():
    m = Model('broom', uvs=3)
    m.use(smooth=80)
    m.cyl((0, 0, -2.2), (0, 0, 2.2), 0.05, 0.04, 8, mat='alien')
    m.ball((0, 0.05, -0.2), (0.3, 0.08, 0.4), 12, 6, mat='alien2')
    for k in range(7):
        a = k * 0.9; m.cyl((0, 0, -1.6), (math.cos(a) * 0.3, math.sin(a) * 0.3, -2.8), 0.03, 0.01, 5, mat='alien2')
    m.ball((0, 0, 2.2), 0.1, 8, 6, mat='glowV')
    m.torus((0, 0, 1.2), 0.25, 0.03, 12, 4, r=(90, 0, 0), mat='alien')
    return m


def flyer():
    """Black skid-landing flyer / Heaven runabout."""
    m = Model('flyer')
    m.shell([(-6, 1.2, 0.8, 0, 1.8), (-3, 2, 1.3, 0, 2), (2, 1.9, 1.2, 0, 1.9), (5, 1.1, 0.7, 0, 1.6), (6.5, 0.3, 0.2, 0, 1.4)], 16, 2.8, axis='z', mat='black')
    m.shell([(1.5, 1.4, 0.7, 0, 2.6), (3.5, 1.2, 0.6, 0, 2.4), (5, 0.6, 0.3, 0, 2.0)], 12, 2.4, axis='z', mat='glass')
    with m.both():
        m.prism([(1.5, 1), (5, -2), (5, -4), (1.5, -4.5)], 1.7, 2.0, bev=0.1, mat='dark')
        m.cyl((5, 1.9, -4.5), (5, 1.9, -1), 0.6, 0.5, 12, mat='gun', bev=0.1)
        m.cyl((5, 1.9, -4.5), (5, 1.9, -4.6), 0.45, n=12, mat='glowC')
        m.tube([(1.8, 0.1, -4), (1.8, 0.1, 3), (1.8, 0.4, 4)], 0.1, 6, mat='steel')
        for z in (-2.5, 1.5): m.cyl((1.2, 1, z), (1.8, 0.1, z), 0.08, n=6, mat='steel')
    return m


def craft():
    ms = [scout(), frame_ship(), fighter(), drone(), tdrone(), tcarrier(), broom(), flyer()]
    return ms


CRAFT = dict(size=2048, out=1536, ao=1.5, bevel=0.04, scale=1.5, lod=0.35, gap=4)
