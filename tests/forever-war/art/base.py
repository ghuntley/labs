# UNEF field structures and Tauran architecture.
import math
import numpy as np
from kit import Model, spline
from ships import greeble

CFG = dict(size=2048, out=2048, ao=2.0, bevel=0.04, scale=1.5, lod=0.4, gap=4, floor=0.0)


def bunker():
    """Grey oblong, airlock blister, four windows."""
    m = Model('bunker', pivots={})
    m.span((-7, 0, -4.5), (7, 0.5, 4.5), 0.1, mat='dark')
    m.hull([(0.5, 6.5, 4), (3.4, 6.5, 4), (4.2, 5.8, 3.3)], bev=0.15, seg=2, c=0.12, mat='plast')
    for x in (-4.5, -2, 2, 4.5):
        m.box((x, 2.3, 4.0), (1.3, 0.7, 0.2), 0.05, mat='dark'); m.box((x, 2.3, 4.1), (1.1, 0.5, 0.05), mat='glowW')
    m.cyl((6.3, 1.7, 0), (8.3, 1.7, 0), 1.5, n=20, mat='grey', bev=0.15)
    m.cyl((8.3, 1.7, 0), (8.4, 1.7, 0), 1.1, n=20, mat='dark'); m.torus((8.4, 1.7, 0), 1.15, 0.08, 20, 6, r=(0, 0, 90), mat='hazard')
    m.box((8.45, 3.0, 0), (0.1, 0.15, 0.5), mat='glowG')
    m.span((8.3, 0, -1), (9.5, 0.5, 1), 0.05, mat='steel')
    for x in range(-6, 7, 3):
        m.box((x, 2, -4.1), (0.4, 3, 0.4), 0.05, mat='grey')
    m.cyl((0, 4.2, 0), (0, 4.8, 0), 1.6, 1.4, 16, mat='dark', bev=0.1)
    greeble(m, 10, ((-5, 4.2, -2.5), (-2.5, 4.2, 2.5)), (0.4, 1))
    m.mark('top', (0, 4.8, 0)); m.mark('door', (9.5, 0, 0))
    return m


def turret():
    """Gigawatt laser. Group 1 pitches about the origin of its pivot."""
    m = Model('turret', pivots={'1': [0, 1.6, 0]}, uvs=1.3)
    m.cyl((0, 0, 0), (0, 0.4, 0), 1.3, 1.1, 16, mat='dark', bev=0.08)
    with m.both(): m.prism([(-0.7, 0.4), (0.7, 0.4), (0.4, 1.9), (-0.4, 1.9)], 0.9, 1.15, bev=0.05, axis='x', mat='grey')
    m.use(grp=1)
    m.hull([(-1.6, 0.7, 0.55, 0, 1.6), (0.8, 0.75, 0.6, 0, 1.6), (1.4, 0.5, 0.45, 0, 1.6)], 'z', bev=0.08, mat='white')
    m.cyl((0, 1.6, 1.3), (0, 1.6, 5), 0.32, 0.26, 14, mat='gun')
    for i in range(6): m.cyl((0, 1.6, 1.7 + i * 0.5), (0, 1.6, 1.85 + i * 0.5), 0.45, n=14, mat='copper')
    m.cyl((0, 1.6, 4.8), (0, 1.6, 5.4), 0.4, 0.45, 14, mat='dark', bev=0.05)
    m.cyl((0, 1.6, 5.4), (0, 1.6, 5.42), 0.3, n=14, mat='glowR')
    for i in range(5): m.box((0, 2.3, -1.3 + i * 0.4), (1.0, 0.3, 0.06), mat='fin')
    m.mark('muzzle', (0, 1.6, 5.5))
    return m


def mast():
    m = Model('mast', uvs=0.8, meta={'scale': 3}); m.M = np.diag([1 / 3, 1 / 3, 1 / 3, 1.0])
    H = 60
    for k in range(3):
        a = k * 2.094; b = a + 2.094
        P = lambda a, y: (math.cos(a) * (2.2 - 1.8 * y / H), y, math.sin(a) * (2.2 - 1.8 * y / H))
        m.cyl(P(a, 0), P(a, H), 0.15, 0.08, 6, mat='steel')
        for y in range(0, H, 5):
            m.cyl(P(a, y), P(b, y + 5), 0.06, n=4, mat='grey'); m.cyl(P(a, y), P(b, y), 0.06, n=4, mat='grey')
    for y in (30, 45, 58):
        m.cyl((0, y, 0), (0, y + 0.3, 0), 2.5 - y / 40, n=12, mat='white')
    m.ball((0, H + 0.5, 0), 0.5, 8, 6, mat='glowR')
    m.cyl((0, 0, 0), (0, 1, 0), 3, 2.8, 12, mat='concrete')
    return m


def hut():
    m = Model('hut')
    m.hull([(0, 5, 3.5), (3, 5, 3.5), (3.6, 4.6, 3.1)], bev=0.12, c=0.1, mat='plast')
    m.box((0, 1.3, 3.7), (2.4, 2.6, 0.8), 0.1, mat='grey'); m.box((0, 1.2, 4.12), (1.4, 2.2, 0.08), 0.03, mat='dark')
    m.box((0, 2.5, 4.15), (0.8, 0.12, 0.1), mat='glowW')
    for x in (-3, 3): m.box((x, 1.9, 3.52), (1.4, 0.6, 0.1), 0.03, mat='glass')
    greeble(m, 8, ((-4, 3.6, -2.5), (4, 3.6, 2.5)), (0.5, 1.2))
    m.cyl((3.5, 3.6, -2), (3.5, 8, -2), 0.06, 0.03, 6, mat='steel')
    for x in (-5.1, 5.1):
        for z in (-2, 0, 2): m.box((x, 1.5, z), (0.3, 3, 0.3), 0.04, mat='grey')
    return m


def hall():
    """Miami Base main building."""
    m = Model('hall', uvs=0.6)
    m.hull([(0, 14, 9), (7, 14, 9), (8, 13, 8)], bev=0.3, c=0.08, mat='plast')
    m.hull([(8, 6, 5), (11, 6, 5), (11.5, 5.5, 4.5)], bev=0.2, c=0.1, mat='grey')
    for x in range(-12, 13, 4):
        m.box((x, 3.5, 9.1), (0.6, 7, 0.6), 0.08, mat='grey'); m.box((x, 3.5, -9.1), (0.6, 7, 0.6), 0.08, mat='grey')
        if x < 12 and x not in (-4, 0): m.box((x + 2, 4.5, 9.02), (2.4, 0.8, 0.1), mat='glowW')
    m.box((0, 2, 10), (5, 4, 2.5), 0.2, mat='grey'); m.box((0, 1.7, 11.27), (3, 3.2, 0.1), 0.05, mat='hazard'); m.box((0, 1.6, 11.33), (2.6, 3, 0.05), mat='dark')
    m.box((0, 3.7, 11.3), (3, 0.2, 0.2), mat='glowW')
    for x in (-4, -2, 0, 2, 4): m.box((x, 9.8, 5.02), (1.5, 0.8, 0.1), mat='glowC')
    greeble(m, 20, ((-12, 8, -7), (-7, 8, 7)), (0.8, 2)); greeble(m, 20, ((7, 8, -7), (12, 8, 7)), (0.8, 2))
    m.lathe([(0.3, 0), (2, 0.5), (3.5, 1.6), (3.4, 1.7), (0.3, 0.3)], (9, 11, 0), 20, r=(30, 0, 20), mat='white')
    m.cyl((9, 8, 0), (9, 11, 0), 0.4, n=8, mat='steel')
    return m


def crawler():
    m = Model('crawler')
    m.hull([(-4, 1.8, 1.1, 0, 2.2), (3, 1.8, 1.1, 0, 2.2), (4.2, 1.5, 0.7, 0, 1.9)], 'z', bev=0.15, c=0.3, mat='orange')
    m.box((0, 2.6, 3.6), (2.6, 0.7, 0.8), 0.1, r=(35, 0, 0), mat='glass')
    with m.both():
        m.hull([(-4, 0.45, 0.4, 1.9, 0.6), (-3.5, 0.45, 0.6, 1.9, 0.6), (3.3, 0.45, 0.6, 1.9, 0.6), (3.9, 0.45, 0.35, 1.9, 0.7)], 'z', bev=0.08, c=0.2, mat='tyre')
        for z in (-3, -1.5, 0, 1.5, 3): m.cyl((2.3, 0.55, z), (2.4, 0.55, z), 0.4, n=12, mat='steel')
        m.box((1.82, 2.5, -0.5), (0.06, 0.5, 3.5), mat='glass'); m.box((1.2, 1.7, 4.22), (0.4, 0.2, 0.05), mat='glowW')
        # rear lamps, tanks, ribs and tread guards
        m.box((1.25, 2.0, -4.03), (0.35, 0.22, 0.08), 0.02, mat='glowR')
        m.cyl((1.25, 2.75, -4.12), (1.25, 2.75, -3.95), 0.22, n=12, mat='steel')
        m.box((1.9, 1.28, 0), (1.05, 0.1, 7.6), 0.03, mat='dark')
        for z in (-3.2, -2.4, 1.6, 2.6): m.box((1.83, 2.2, z), (0.1, 1.5, 0.14), 0.02, mat='grey')
        for z in (-1.6, -0.5, 0.6): m.box((1.85, 2.5, z), (0.06, 0.56, 0.1), mat='dark')
        m.cyl((1.35, 3.45, -3.2), (1.35, 3.45, 0.2), 0.24, n=12, mat='white')
        m.box((1.9, 0.75, -4.05), (0.95, 0.9, 0.06), mat='rubber')
        m.cyl((0.85, 1.2, -4.15), (0.85, 3.0, -4.15), 0.04, n=6, mat='steel')
    m.box((0, 3.5, -1.5), (2, 0.5, 3), 0.1, mat='grey')
    for i in range(6): m.box((0, 3.77, -2.7 + i * 0.45), (1.6, 0.06, 0.2), mat='dark')
    m.box((0, 2.1, -4.05), (1.5, 1.8, 0.16), 0.05, mat='hazard'); m.box((0, 2.1, -4.14), (1.25, 1.55, 0.06), 0.03, mat='grey')
    m.box((0, 2.5, -4.18), (0.7, 0.35, 0.04), mat='glass'); m.box((0, 3.1, -4.08), (1.0, 0.1, 0.1), mat='glowW')
    m.box((0, 1.15, -4.15), (3.0, 0.25, 0.3), 0.04, mat='dark')
    m.box((0, 3.4, 1.6), (2.2, 0.2, 1.2), 0.05, mat='dark'); m.box((0, 3.45, 2.22), (1.8, 0.1, 0.05), mat='glowW')
    m.cyl((-0.7, 3.7, -2.6), (-0.7, 4.6, -2.6), 0.04, 0.02, 6, mat='steel'); m.ball((0.6, 3.85, 0.4), 0.14, 8, 6, mat='glowO')
    return m


def robot():
    """Training bunker with a robot defender."""
    m = Model('robot', pivots={'1': [0, 2.6, 0]})
    m.lathe([(4.5, 0), (4.2, 1.2), (3, 2.2), (1.2, 2.5)], n=8, mat='concrete', bev=0.1)
    m.box((0, 1.2, 4.0), (2.5, 0.4, 0.6), 0.05, r=(-15, 0, 0), mat='black')
    m.use(grp=1)
    m.cyl((0, 2.4, 0), (0, 2.9, 0), 0.8, n=12, mat='dark')
    m.hull([(-1, 0.8, 0.5, 0, 3.3), (0.8, 0.8, 0.5, 0, 3.3), (1.2, 0.5, 0.35, 0, 3.3)], 'z', bev=0.08, mat='hazard')
    with m.both(): m.cyl((1.0, 3.3, -0.3), (1.0, 3.3, 2.4), 0.15, 0.12, 10, mat='gun')
    m.ball((0, 3.3, 1.2), 0.25, 10, 6, mat='glowR')
    m.mark('muzzle', (0, 3.3, 2.5))
    return m


def small():
    out = []
    m = Model('girder', uvs=1.2)  # permaplast stringer, 6 m along x
    for y in (0.03, 0.37): m.box((0, y, 0), (6, 0.06, 0.3), 0.01, mat='plast')
    m.box((0, 0.2, 0), (6, 0.3, 0.05), mat='plast')
    for x in np.arange(-2.75, 3, 0.5): m.box((x, 0.2, 0), (0.04, 0.3, 0.26), mat='grey')
    out.append(m)
    m = Model('slab', uvs=1); m.box((0, 0.08, 0), (2.4, 0.16, 1.2), 0.03, mat='plast')
    for x in (-0.8, 0, 0.8): m.box((x, 0.165, 0), (0.08, 0.02, 1.1), mat='grey')
    out.append(m)
    m = Model('crate', uvs=1.5); m.box((0, 0.4, 0), (1.2, 0.8, 0.8), 0.05, mat='olive')
    for x in (-0.45, 0.45): m.box((x, 0.4, 0), (0.08, 0.84, 0.84), 0.02, mat='dark')
    m.box((0, 0.5, 0.41), (0.3, 0.12, 0.02), mat='yellow'); out.append(m)
    m = Model('crate2', uvs=1.2); m.box((0, 0.6, 0), (1.2, 1.2, 1.2), 0.06, mat='grey')
    m.box((0, 0.6, 0), (1.24, 0.2, 1.24), 0.02, mat='orange'); m.box((0, 1.21, 0), (0.8, 0.04, 0.8), 0.01, mat='dark'); out.append(m)
    m = Model('barrel', uvs=1.5); m.lathe([(0.28, 0), (0.3, 0.03), (0.3, 0.87), (0.28, 0.9)], n=16, mat='blue')
    for y in (0.3, 0.6): m.torus((0, y, 0), 0.3, 0.015, 16, 4, mat='steel')
    out.append(m)
    m = Model('lsu', uvs=1.3); m.box((0, 0.7, 0), (1.6, 1.4, 1.0), 0.08, mat='white')
    for x in (-0.5, 0, 0.5): m.cyl((x, 0.1, -0.7), (x, 1.5, -0.7), 0.2, n=12, mat='steel', bev=0.05)
    m.box((0, 1.0, 0.51), (0.6, 0.35, 0.04), mat='screen'); m.cyl((0.8, 0.5, 0), (1.1, 0.5, 0), 0.12, n=10, mat='dark')
    for i in range(5): m.box((-0.5 + i * 0.25, 0.4, 0.51), (0.15, 0.3, 0.03), mat='dark')
    out.append(m)
    m = Model('charge', uvs=3); m.cyl((0, 0, 0), (0, 0.3, 0), 0.1, n=12, mat='hazard', bev=0.02); m.cyl((0, 0.3, 0), (0, 0.36, 0), 0.06, n=10, mat='dark'); m.ball((0, 0.37, 0), 0.03, 8, 6, mat='glowR'); out.append(m)
    m = Model('lamp', uvs=1); m.cyl((0, 0, 0), (0, 5, 0), 0.08, 0.06, 8, mat='steel'); m.cyl((0, 0, 0), (0, 0.3, 0), 0.3, 0.2, 8, mat='dark')
    m.box((0, 5, 0.2), (1.2, 0.4, 0.4), 0.05, r=(25, 0, 0), mat='dark'); m.box((0, 4.93, 0.4), (1.05, 0.28, 0.04), r=(25, 0, 0), mat='glowW'); out.append(m)
    m = Model('barrier', uvs=1); m.prism([(-0.4, 0), (0.4, 0), (0.15, 0.5), (0.12, 1.2), (-0.12, 1.2), (-0.15, 0.5)], -1.5, 1.5, bev=0.04, axis='x', mat='concrete')
    m.box((0, 1.0, 0), (3.02, 0.15, 0.27), mat='hazard'); out.append(m)
    m = Model('target', uvs=2); m.cyl((0, 0, 0), (0, 1.2, 0), 0.04, n=6, mat='steel'); m.cyl((0, 0, 0), (0, 0.08, 0), 0.35, n=10, mat='dark')
    m.cyl((0, 1.5, -0.03), (0, 1.5, 0.03), 0.45, n=20, mat='white'); m.cyl((0, 1.5, 0.03), (0, 1.5, 0.04), 0.3, n=20, mat='red'); m.cyl((0, 1.5, 0.04), (0, 1.5, 0.05), 0.14, n=16, mat='white'); out.append(m)
    m = Model('cache', uvs=2.5); m.box((0, 0.2, 0), (0.6, 0.4, 0.4), 0.04, mat='white'); m.box((0, 0.2, 0), (0.62, 0.08, 0.42), 0.01, mat='glowG'); m.box((0, 0.42, 0), (0.25, 0.05, 0.06), 0.01, mat='dark'); out.append(m)
    m = Model('beacon', uvs=2); m.cyl((0, 0, 0), (0, 0.5, 0), 0.25, 0.12, 8, mat='dark'); m.cyl((0, 0.5, 0), (0, 1.3, 0), 0.04, n=6, mat='steel'); m.ball((0, 1.38, 0), 0.1, 10, 8, mat='glowC'); out.append(m)
    m = Model('gen', uvs=1.2)  # stasis generator
    m.cyl((0, 0.3, 0), (0, 1.3, 0), 0.9, 0.8, 16, mat='dark', bev=0.08); m.ball((0, 1.4, 0), (0.6, 0.5, 0.6), 16, 10, mat='chrome')
    for y in (0.5, 0.8, 1.1): m.torus((0, y, 0), 0.9, 0.05, 20, 6, mat='copper')
    m.torus((0, 1.35, 0), 0.7, 0.04, 20, 6, mat='glowV')
    for k in range(4):
        with m.at((0, 0, 0), (0, k * 90 + 45, 0)):
            m.cyl((0.7, 0.6, 0), (1.1, 0, 0), 0.08, n=6, mat='steel'); m.cyl((0.8, 1.0, -0.3), (1.5, 1.0, -0.3), 0.04, n=6, mat='yellow'); m.cyl((0.8, 1.0, 0.3), (1.5, 1.0, 0.3), 0.04, n=6, mat='yellow'); m.cyl((1.5, 1.0, -0.3), (1.5, 1.0, 0.3), 0.04, n=6, mat='yellow')
    out.append(m)
    m = Model('nova', uvs=1.5)
    m.lathe([(0.3, -1.4), (0.5, -1.0), (0.55, 0.4), (0.4, 1.1), (0.1, 1.5)], (0, 0.6, 0), 16, r=(90, 0, 0), mat='dark')
    for z in (-0.6, 0, 0.5): m.torus((0, 0.6, z), 0.55, 0.04, 16, 6, r=(90, 0, 0), mat='glowV' if z == 0 else 'hazard')
    for k in range(4):
        with m.at((0, 0.6, 0), (0, 0, 45 + k * 90)): m.prism([(-1.5, 0.3), (-0.9, 0.4), (-1.3, 0.8), (-1.6, 0.8)], -0.03, 0.03, axis='x', mat='grey')
    out.append(m)
    m = Model('rack', uvs=1.5)
    for x in (-1, 1): m.box((x, 0.7, 0), (0.08, 1.4, 0.5), 0.02, mat='wood2')
    for y in (0.3, 1.2): m.box((0, y, 0), (2.1, 0.08, 0.12), 0.01, mat='wood')
    for i in range(6): m.cyl((-0.8 + i * 0.32, 0.1, 0.1), (-0.8 + i * 0.32, 2.2, -0.05), 0.02, n=6, mat='wood'); m.cyl((-0.8 + i * 0.32, 2.2, -0.05), (-0.8 + i * 0.32, 2.5, -0.07), 0.04, 0.005, 6, mat='steel')
    out.append(m)
    m = Model('oxybin', uvs=0.8)
    for s in (-1, 1): m.box((s * 2, 0.6, 0), (0.2, 1.2, 4), 0.03, mat='blue'); m.box((0, 0.6, s * 2), (4, 1.2, 0.2), 0.03, mat='blue')
    m.rock((0, 0.8, 0), (1.9, 1.3, 1.9), 3, 3, 0.15, mat='white', flat=-0.7); out.append(m)
    m = Model('hatch'); m.cyl((0, 0, 0), (0, 0.6, 0), 3, 2.6, 8, mat='concrete', bev=0.1); m.cyl((0, 0.6, 0), (0, 0.8, 0), 1.8, n=16, mat='dark', bev=0.05)
    m.torus((0, 0.8, 0), 1.5, 0.08, 20, 4, mat='hazard'); m.box((2.2, 1.2, 0), (0.4, 1.2, 0.6), 0.05, mat='grey'); m.box((2.42, 1.5, 0), (0.05, 0.3, 0.4), mat='screen'); out.append(m)
    m = Model('pylon'); m.cyl((0, 0, 0), (0, 1, 0), 2.4, 2, 8, mat='concrete', bev=0.1); m.cyl((0, 1, 0), (0, 6, 0), 1.1, 0.9, 8, mat='grey', bev=0.1)
    for k in range(4):
        with m.at((0, 0, 0), (0, k * 90, 0)): m.prism([(0.8, 1), (2.2, 1), (0.9, 4)], -0.15, 0.15, bev=0.05, axis='z', mat='dark')
    m.mark('top', (0, 6, 0)); out.append(m)
    m = Model('bridge', uvs=0.8)  # one 6 m span along z
    for x in (-1.6, 1.6):
        m.box((x, 0, 0), (0.3, 0.4, 6), 0.03, mat='plast'); m.box((x, 1.6, 0), (0.2, 0.2, 6), 0.03, mat='plast')
        for z in (-3, -1, 1): m.cyl((x, 0, z), (x, 1.6, z + 1), 0.07, n=6, mat='grey'); m.cyl((x, 1.6, z + 1), (x, 0, z + 2), 0.07, n=6, mat='grey')
    for i in range(6): m.box((0, 0.25, -2.5 + i), (3.2, 0.1, 0.95), 0.02, mat='grey')
    out.append(m)
    return out


def build():
    return [bunker(), turret(), mast(), hut(), hall(), crawler(), robot()] + small()


# ------------------------------------------------------------------ Tauran base
def egg():
    m = Model('egg')
    m.use(smooth=80)
    m.lathe([(4.2, -0.5), (4.5, 1), (4.2, 3), (3.3, 5), (2, 6.5), (0.8, 7.3), (0.05, 7.5)], n=28, mat='ceramic', sc=(1, 1.25))
    m.torus((0, 0.3, 0), 4.45, 0.25, 28, 6, sc=(1, 1.25), mat='ceramic2')
    m.ball((0, 1.6, 5.35), (0.9, 1.5, 0.4), 14, 10, mat='alien2')
    m.torus((0, 1.6, 5.4), 1.0, 0.12, 20, 6, r=(90, 0, 0), sc=(0.95, 1.55), mat='ceramic2')
    for k in range(6):
        a = k * 1.047 + 0.52
        m.tube([(math.cos(a) * r * 1.01, y, math.sin(a) * r * 1.26) for r, y in ((4.5, 1), (4.2, 3), (3.3, 5), (2, 6.5), (0.8, 7.3))], [0.12, 0.12, 0.1, 0.08, 0.04], 6, mat='ceramic2')
    return m


def flower():
    m = Model('flower', uvs=0.7)
    m.use(smooth=80)
    m.lathe([(9, -0.5), (9.5, 2), (8, 6), (5, 9), (3.5, 12), (4.5, 15), (6, 17), (5.5, 17.2), (3.5, 15.5), (2, 13)], n=28, mat='ceramic')
    m.cyl((0, 13, 0), (0, 14.5, 0), 2.6, n=20, mat='glowV')
    for k in range(7):
        with m.at((0, 0, 0), (0, k * 360 / 7, 0)):
            pts = spline([(0, 3, 6), (0, 4, 12), (0, 7, 17), (0, 12, 20), (0, 16, 20.5)], 12)
            rad = [(1.5 + 4.5 * math.sin(math.pi * min(1, (i + 1) / 12)) ** 0.8, 1.6 - i * 0.11) for i in range(12)]
            m.tube(pts, rad, 12, mat='ceramic', hint=(0, 1, -0.3))
            m.tube([p + [0, 1.3 - i * 0.09, -0.3] for i, p in enumerate(pts[1:11])], [0.25] * 9 + [0.05], 6, mat='glowC')
            m.tube(spline([(0, 0, 8), (0, 1.5, 13), (0, 0, 19)], 6), [2.2, 2, 1.7, 1.3, 0.9, 0.4], 10, mat='ceramic2')
    for k in range(7):
        with m.at((0, 0, 0), (0, k * 360 / 7 + 25, 0)):
            m.tube(spline([(0, 12, 3), (0, 18, 5), (0, 22, 8)], 6), [0.4, 0.35, 0.3, 0.25, 0.2, 0.15], 6, mat='ceramic2'); m.ball((0, 22.3, 8.1), 0.7, 10, 8, mat='glowV')
    m.ball((0, 2.5, 9.2), (1.6, 2.6, 0.6), 14, 10, r=(0, 0, 0), mat='alien2')
    m.mark('top', (0, 17, 0))
    return m


def tank():
    m = Model('tank')
    m.use(smooth=80)
    m.lathe([(3.6, -0.3), (3.8, 0.5), (3.5, 2), (3.5, 12), (3.2, 14), (2.2, 16), (0.8, 17.5), (0.05, 18)], n=24, mat='ceramic')
    for y in (4, 8, 12): m.torus((0, y, 0), 3.52, 0.12, 24, 6, mat='ceramic2')
    m.box((0, 1.3, 3.55), (1.4, 2.4, 0.4), 0.15, mat='alien2'); m.box((0, 2.7, 3.6), (1.6, 0.15, 0.3), mat='glowO')
    for k in range(3):
        a = k * 2.094 + 2.6; m.tube([(math.cos(a) * 3.3, 6, math.sin(a) * 3.3), (math.cos(a) * 5, 2, math.sin(a) * 5), (math.cos(a) * 5.5, -0.2, math.sin(a) * 5.5)], [0.5, 0.4, 0.5], 8, mat='ceramic2')
    m.mark('door', (0, 1.3, 3.8))
    return m


def dish():
    m = Model('dish', pivots={'1': [0, 7, 0]})
    m.use(smooth=80)
    m.lathe([(5, -0.3), (5, 2), (4, 4.5), (1.5, 6), (1, 7)], n=24, mat='ceramic')
    m.use(grp=1)
    with m.at((0, 8, 0), (40, 0, 0)):
        prof = [(r, r * r / 14) for r in np.linspace(0.2, 7, 8)]
        m.lathe(prof + [(r, y - 0.3) for r, y in prof[::-1]], n=28, mat='ceramic2')
        for k in range(3):
            a = k * 2.094; m.cyl((math.cos(a) * 5, 1.8, math.sin(a) * 5), (0, 5, 0), 0.1, n=6, mat='alien2')
        m.ball((0, 5, 0), 0.6, 10, 8, mat='glowO')
    m.ball((0, 7.5, 0), 1.3, 12, 8, mat='alien2')
    return m


def salami():
    m = Model('salami')
    m.use(smooth=80)
    m.shell([(-14, 0.5, 0.5, 0, 3), (-12, 3, 3, 0, 3.2), (-6, 4, 4, 0, 3.5), (6, 4, 4, 0, 3.5), (12, 3, 3, 0, 3.2), (14, 0.5, 0.5, 0, 3)], 20, 2, axis='z', mat='ceramic')
    for z in range(-10, 11, 4): m.torus((0, 3.45, z), 4.05 - max(0, abs(z) - 6) * 0.17, 0.18, 24, 6, r=(90, 0, 0), mat='ceramic2')
    return m


def spire():
    m = Model('spire')
    m.use(smooth=80)
    pts = [(math.sin(i * 0.5) * 1.5, i * 2.5, math.cos(i * 0.5) * 1.5 * (i > 0)) for i in range(11)]
    m.tube(spline(pts, 20), [3.5 * (1 - i / 20) ** 1.3 + 0.1 for i in range(20)], 14, mat='ceramic')
    for i, y in enumerate((6, 11, 16)): m.torus((math.sin(y / 5) * 1.5, y, math.cos(y / 5) * 1.5), 4 - i, 0.3, 24, 6, r=(10 * i, 0, 8), mat='ceramic2')
    return m


def thorn():
    """Thorned stalk with a cone of vine and one green flower."""
    m = Model('thorn', uvs=1.2); r = m.rng
    m.use(smooth=80)
    pts = spline([(0, -0.3, 0), (0.3, 2.5, 0.1), (-0.2, 5, 0.3), (0.4, 7.5, 0), (0.2, 9.5, 0.2)], 14)
    m.tube(pts, [0.55 * (1 - i / 14) + 0.08 for i in range(14)], 10, mat='bark')
    for i in range(2, 13):
        for k in range(3):
            a = r.uniform(0, 6.28); d = np.array([math.cos(a), 0.4, math.sin(a)]); rad = 0.55 * (1 - i / 14) + 0.08
            m.use(lod=True); m.cyl(pts[i] + d * rad * 0.8, pts[i] + d * (rad + 0.45), 0.06, 0.005, 5, mat='thorn'); m.use(lod=False)
    for k in range(4):
        a = k * 1.57 + r.uniform(0, 1); o = pts[7 + k]; d = np.array([math.cos(a), 0.8, math.sin(a)])
        br = spline([o, o + d * 1.2, o + d * 2 + [0, 0.8, 0]], 5); m.tube(br, [0.15, 0.12, 0.09, 0.06, 0.02], 6, mat='bark')
        m.cyl(br[2], br[2] + d * 0.2 + [0.3, 0, 0.3], 0.04, 0.005, 4, mat='thorn')
    for k in range(16):
        a = k * 0.39 + r.uniform(-0.1, 0.1); L = r.uniform(3.5, 5)
        v = [(math.cos(a + 0.3 * math.sin(t * 5 + k)) * L * t, 1.6 * (1 - t) ** 1.5 + 0.08 * math.sin(t * 12 + k), math.sin(a + 0.3 * math.sin(t * 5 + k)) * L * t) for t in np.linspace(0.08, 1, 8)]
        m.tube(v, [0.16 - 0.017 * i for i in range(8)], 5, mat='vine')
    m.rock((0, 0, 0), (3.2, 1.0, 3.2), 5, 2, 0.25, mat='vine', flat=-0.2)
    top = pts[-1]
    for k in range(7):
        a = k * 0.9; d = np.array([math.cos(a), 0, math.sin(a)])
        m.tube([top, top + d * 0.3 + [0, 0.15, 0], top + d * 0.5 + [0, 0.45, 0]], [(0.05, 0.02), (0.16, 0.03), (0.02, 0.01)], 6, mat='petal', hint=(0, 1, 0))
    m.ball(top + [0, 0.2, 0], 0.12, 8, 6, mat='glowG')
    return m


def bramble():
    m = Model('bramble', uvs=1.5); r = m.rng
    m.use(smooth=80)
    for k in range(9):
        a = r.uniform(0, 6.28); L = r.uniform(1.8, 3.4); d = np.array([math.cos(a), 0, math.sin(a)])
        pts = spline([d * 0.1, d * 0.4 + [0, L * 0.4, 0] + np.array([r.uniform(-.3, .3), 0, r.uniform(-.3, .3)]), d * 0.9 + [0, L * 0.8, 0], d * 1.3 + [0, L, 0]], 7)
        m.tube(pts, np.linspace(0.05, 0.008, 7), 5, mat='vine')
        for i in (2, 4, 5):
            e = pts[i] + np.array([r.uniform(-.6, .6), r.uniform(.2, .6), r.uniform(-.6, .6)])
            m.tube([pts[i], (pts[i] + e) / 2 + [0, 0.1, 0], e], [0.025, 0.015, 0.004], 4, mat='bark')
    return m


def toutpost():
    """Later Tauran war works."""
    m = Model('toutpost')
    m.use(smooth=70)
    m.lathe([(8, -0.5), (8, 1.5), (6, 4), (3, 6), (0.5, 7)], n=20, mat='alien')
    for k in range(8):
        with m.at((0, 0, 0), (0, k * 45, 0)):
            m.tube(spline([(0, 0, 10), (0, 4, 8), (0, 8, 4), (0, 11, 3)], 8), np.linspace(1.0, 0.1, 8), 8, mat='alien2')
            m.ball((0, 2.5, 7.4), (0.8, 0.4, 0.4), 8, 6, mat='glowO')
    m.ball((0, 7.5, 0), 1.5, 12, 8, mat='glowO')
    return m


def alien():
    return [egg(), flower(), tank(), dish(), salami(), spire(), thorn(), bramble(), toutpost()]


ALIEN = dict(size=2048, out=1536, ao=4, bevel=0, scale=3, lod=0.35, gap=6, floor=0.0)
