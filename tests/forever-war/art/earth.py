# Vehicles and buildings of the changed Earth, and furniture for interiors.
import math
import numpy as np
from kit import Model, spline

CFG = dict(size=2048, out=1536, ao=1.0, bevel=0.03, scale=1.2, lod=0.4, gap=3, floor=0.0)


def wheel(m, x, y, z, r, w=0.25):
    s = 1 if x > 0 else -1
    m.lathe([(r * 0.6, -w / 2), (r * 0.95, -w / 2), (r, -w / 3), (r, w / 3), (r * 0.95, w / 2), (r * 0.6, w / 2)], (x, y, z), 16, r=(0, 0, 90), mat='tyre')
    m.cyl((x, y, z), (x + s * w * 0.45, y, z), r * 0.6, r * 0.5, 10, mat='steel')


def car(name, paint, armored=False):
    m = Model(name)
    m.hull([(-2.3, 0.85, 0.25, 0, 0.6), (-2.1, 0.95, 0.35, 0, 0.65), (1.2, 0.95, 0.35, 0, 0.65), (2.2, 0.88, 0.25, 0, 0.58), (2.35, 0.75, 0.15, 0, 0.55)], 'z', bev=0.06, seg=2, c=0.3, mat=paint)
    m.hull([(-1.7, 0.8, 0.05, 0, 1.0), (-1.0, 0.72, 0.28, 0, 1.22), (0.4, 0.72, 0.28, 0, 1.22), (1.2, 0.82, 0.05, 0, 1.0)], 'z', bev=0.04, c=0.3, mat='glass')
    m.box((0, 1.5, -0.3), (1.3, 0.06, 1.4), 0.03, mat=paint)
    with m.both():
        for z in (-1.45, 1.45): wheel(m, 0.88, 0.36, z, 0.36)
        m.box((0.6, 0.68, 2.3), (0.35, 0.1, 0.08), 0.02, mat='glowW'); m.box((0.6, 0.75, -2.3), (0.4, 0.1, 0.06), mat='glowR')
        m.box((0.78, 1.22, -0.3), (0.06, 0.5, 0.1), mat=paint)
        if armored:
            m.box((0.98, 0.7, 0), (0.08, 0.5, 2.0), 0.03, mat='gun')
            for i in range(4): m.box((0.8, 1.08 + i * 0.1, -0.3), (0.04, 0.03, 1.6), mat='gun')
    if armored:
        m.box((0, 0.5, 2.45), (1.8, 0.3, 0.15), 0.04, mat='gun'); m.box((0, 1.6, -0.3), (0.6, 0.15, 0.25), 0.03, mat='glowO')
    return m


def truck():
    m = Model('truck')
    m.box((0, 0.9, 0), (1.6, 0.3, 7.5), 0.05, mat='dark')
    m.hull([(1.8, 1.2, 1.0, 0, 2.0), (3.4, 1.2, 1.0, 0, 2.0), (3.9, 1.1, 0.6, 0, 1.6)], 'z', bev=0.08, c=0.2, mat='rust')
    m.box((0, 2.45, 3.62), (2.0, 0.7, 0.1), 0.02, r=(-25, 0, 0), mat='glass')
    m.box((0, 1.2, -1.1), (2.5, 0.2, 5.4), 0.04, mat='wood2')
    with m.both():
        m.box((1.22, 1.6, -1.1), (0.08, 0.7, 5.4), 0.02, mat='rust')
        for z in (-2.8, -1.6, 2.8): wheel(m, 1.1, 0.55, z, 0.55, 0.4)
        m.box((0.8, 1.4, 3.92), (0.4, 0.2, 0.05), mat='glowW')
        m.box((0.7, 2.2, -2.6), (0.8, 1.8, 0.7), 0.05, mat='white')  # looted refrigerators
        m.box((0.6, 1.7, 0.6), (0.9, 0.8, 0.9), 0.04, mat='wood')
    m.box((0, 1.1, 4.0), (2.4, 0.4, 0.2), 0.04, mat='gun')
    m.cyl((0, 1.3, -1.2), (0, 2.4, -1.2), 0.06, n=6, mat='gun'); m.box((0, 2.5, -1.0), (0.2, 0.25, 0.8), 0.03, mat='gun'); m.cyl((0, 2.5, -0.6), (0, 2.5, 0.4), 0.05, n=8, mat='gun')
    return m


def trike():
    m = Model('trike', uvs=1.5)
    m.use(smooth=60)
    m.shell([(-1.3, 0.4, 0.3, 0, 0.7), (-0.8, 0.6, 0.5, 0, 0.85), (0.4, 0.55, 0.5, 0, 0.85), (1.2, 0.3, 0.3, 0, 0.7), (1.5, 0.1, 0.1, 0, 0.65)], 14, 2.4, axis='z', mat='carpaint')
    m.shell([(-0.7, 0.45, 0.3, 0, 1.2), (0, 0.5, 0.42, 0, 1.25), (0.7, 0.35, 0.25, 0, 1.15), (1.0, 0.1, 0.1, 0, 1.0)], 12, 2.2, axis='z', mat='glass')
    wheel(m, 0.001, 0.32, 1.1, 0.32, 0.2)
    for s in (1, -1): wheel(m, s * 0.65, 0.32, -0.8, 0.32, 0.2)
    m.ball((0, 0.75, 1.42), (0.15, 0.06, 0.08), 8, 6, mat='glowW')
    return m


def bike():
    m = Model('bike', uvs=2)
    for z in (-0.55, 0.55): m.torus((0, 0.35, z), 0.33, 0.025, 20, 5, r=(0, 0, 90), mat='tyre'); m.torus((0, 0.35, z), 0.3, 0.01, 16, 3, r=(0, 0, 90), mat='steel')
    P = [(0, 0.35, -0.55), (0, 0.35, 0), (0, 0.85, -0.15), (0, 0.85, 0.4), (0, 0.35, 0.55)]
    for a, b in ((0, 1), (1, 2), (0, 2), (2, 3), (1, 3), (3, 4)): m.cyl(P[a], P[b], 0.02, n=6, mat='red')
    m.box((0, 0.93, -0.18), (0.14, 0.05, 0.26), 0.02, mat='leather'); m.cyl((0, 0.85, 0.4), (0, 1.02, 0.38), 0.02, n=6, mat='steel'); m.cyl((-0.28, 1.02, 0.38), (0.28, 1.02, 0.38), 0.018, n=6, mat='steel')
    return m


def plow():
    m = Model('plow', uvs=1.5)
    m.box((0, 0.7, 0), (0.5, 0.45, 0.8), 0.08, mat='orange'); m.cyl((0, 0.9, 0), (0, 1.15, 0), 0.15, n=10, mat='steel', bev=0.03); m.cyl((0, 1.15, 0), (0, 1.17, 0), 0.1, n=10, mat='glowC')
    for s in (1, -1):
        wheel(m, s * 0.35, 0.35, 0.1, 0.35, 0.18); m.tube([(s * 0.2, 0.8, -0.3), (s * 0.3, 1.05, -1.1)], 0.02, 6, mat='steel'); m.cyl((s * 0.3, 1.05, -1.05), (s * 0.31, 1.06, -1.2), 0.03, n=6, mat='rubber')
    m.prism([(0.2, 0.5), (0.6, 0.5), (0.9, 0.0), (0.3, 0.05)], -0.2, 0.2, bev=0.03, axis='x', mat='steel')
    return m


def tower():
    m = Model('tower')
    for x in (-1.4, 1.4):
        for z in (-1.4, 1.4): m.cyl((x * 1.2, 0, z * 1.2), (x, 6.5, z), 0.12, n=8, mat='wood2')
    for s in (-1, 1):
        m.cyl((-1.6, 0.5, s * 1.6), (1.45, 3.8, s * 1.45), 0.06, n=6, mat='wood'); m.cyl((s * 1.6, 0.5, 1.6), (s * 1.45, 3.8, -1.45), 0.06, n=6, mat='wood')
    m.box((0, 4, 0), (3.4, 0.15, 3.4), 0.03, mat='wood')
    m.use(smooth=70)
    for row in range(4):
        for k in range(4):
            with m.at((0, 4.2 + row * 0.24, 0), (0, k * 90, 0)):
                for i in range(5): m.ball((-1.3 + i * 0.65 + (row % 2) * 0.2 - 0.1, 0, 1.5), (0.36, 0.14, 0.22), 8, 5, mat='canvas')
    m.use(smooth=30)
    m.lathe([(2.6, 6.4), (0.1, 7.4)], n=4, phase=math.pi / 4, mat='rust')
    for i in range(12): m.cyl((-0.25, 0.3 + i * 0.32, 0), (0.25, 0.3 + i * 0.32, 0), 0.02, n=4, mat='wood')
    for x in (-0.25, 0.25): m.cyl((x, 0, 0), (x, 4, 0), 0.015, n=4, mat='canvas')
    return m


def dome():
    m = Model('dome')
    m.use(smooth=80)
    m.lathe([(4 * math.cos(a), 3.6 * math.sin(a)) for a in np.linspace(0, 1.55, 9)], n=24, mat='plastic')
    m.use(smooth=30)
    m.box((0, 1.2, 3.6), (1.8, 2.4, 1.4), 0.1, mat='plastic'); m.box((0, 1.05, 4.32), (1.1, 2.1, 0.08), 0.02, mat='wood2')
    for a in (60, 130, 220, 300):
        with m.at((0, 0, 0), (0, a, 0)): m.cyl((0, 1.6, 3.4), (0, 1.75, 3.75), 0.45, n=14, mat='glass')
    m.cyl((0, 0, 0), (0, 0.25, 0), 4.15, n=24, mat='concrete')
    return m


def sodhouse():
    m = Model('sodhouse')
    m.span((-4, 0, -3), (4, 2.8, 3), 0.15, mat='soil')
    m.span((-4.4, 2.8, -3.4), (4.4, 3.1, 3.4), 0.05, mat='wood2'); m.rock((0, 3.1, 0), (4.3, 0.5, 3.3), 2, 3, 0.1, mat='sod', flat=0)
    m.box((0, 1.05, 3.02), (1.1, 2.1, 0.15), 0.02, mat='wood')
    for x in (-2.4, 2.4): m.box((x, 1.6, 3.02), (1.2, 0.9, 0.15), 0.02, mat='wood'); m.box((x, 1.6, 3.1), (1.0, 0.7, 0.04), mat='glowO')
    m.box((2.5, 3.8, -1.5), (0.6, 1.6, 0.6), 0.05, mat='stone')
    return m


def farmhouse():
    m = Model('farmhouse', uvs=0.8)
    m.span((-5, 0, -3.5), (5, 3.2, 3.5), 0.05, mat='fabricW')
    m.prism([(-4.1, 3.1), (4.1, 3.1), (0, 5.8)], -5.5, 5.5, bev=0.05, axis='x', mat='clothR')
    m.prism([(-3.5, 3.2), (3.5, 3.2), (0, 5.5)], -5.52, 5.52, axis='x', mat='fabricW')
    m.prism([(-4.3, 3.0), (0, 5.75), (4.3, 3.0), (4.3, 3.2), (0, 6.0), (-4.3, 3.2)], -5.6, 5.6, axis='x', mat='dark')
    m.span((-5, 0, 3.5), (5, 0.4, 5.8), 0.03, mat='wood'); m.box((0, 2.9, 4.7), (10.4, 0.12, 2.6), 0.02, r=(8, 0, 0), mat='dark')
    for x in (-4.8, -1.6, 1.6, 4.8): m.box((x, 1.6, 5.6), (0.15, 2.6, 0.15), 0.02, mat='fabricW')
    m.box((0, 1.45, 3.52), (1.1, 2.1, 0.1), 0.02, mat='wood2')
    for x in (-3.2, 3.2):
        for z in (3.52, -3.52): m.box((x, 1.8, z), (1.3, 1.4, 0.1), 0.02, mat='wood2'); m.box((x, 1.8, z * 1.015), (1.1, 1.2, 0.06), mat='glowO')
    m.box((-3, 5.2, -1), (0.8, 2.4, 0.8), 0.04, mat='stone')
    return m


def greenhouse():
    m = Model('greenhouse', uvs=0.6)
    for z in range(-8, 9, 2): m.torus((0, 0, z), 4, 0.06, 16, 4, r=(-90, 0, 0), arc=(0, 180), mat='white')
    for a in (30, 60, 90, 120, 150):
        t = math.radians(a); m.cyl((4 * math.cos(t), 4 * math.sin(t), -8), (4 * math.cos(t), 4 * math.sin(t), 8), 0.04, n=4, mat='white')
    m.shell([(-8, 3.98, 3.98), (8, 3.98, 3.98)], 16, 2, axis='z', arc=(0, 180), thick=0.03, mat='ceramic2')
    m.box((0, 1.2, 8), (1.6, 2.4, 0.1), mat='wood')
    return m


def airship():
    m = Model('airship', uvs=1.5, meta={'scale': 5})
    m.M = np.diag([0.2, 0.2, 0.2, 1.0]); m.M[1, 3] = 6
    m.use(smooth=80)
    prof = [(max(0.3, 16 * math.sin(math.pi * t) ** 0.6 * (0.8 + 0.3 * t)), -70 + 140 * t) for t in np.linspace(0, 1, 22)]
    m.lathe(prof, n=28, r=(90, 0, 0), mat='fabricW')
    m.lathe([(r + 0.1, z) for r, z in prof if 20 < z < 40], n=28, r=(90, 0, 0), mat='clothR', cap=(False, False))
    m.use(smooth=30)
    for k in range(4):
        with m.at((0, 0, 0), (0, 0, k * 90 + 45)): m.prism([(-68, 4), (-40, 12), (-55, 26), (-68, 26)], -0.4, 0.4, bev=0.2, axis='x', mat='clothR')
    m.hull([(-25, 4, 2, 0, -17), (-18, 6, 3.5, 0, -18), (18, 6, 3.5, 0, -18), (28, 3, 2, 0, -17)], 'z', bev=0.5, mat='white')
    m.box((0, -17.5, 0), (12.2, 1.4, 34), mat='glowW')
    for s in (1, -1):
        for z in (-30, 10): m.cyl((s * 20, -8, z - 4), (s * 20, -8, z + 4), 2, 1.6, 12, mat='grey'); m.cyl((s * 14, -6, z), (s * 20, -8, z), 0.5, n=6, mat='grey')
    return m


def misc():
    o = []
    m = Model('sandbags'); m.use(smooth=70)
    for row in range(4):
        for i in range(5 - row % 2):
            x = -1.3 + i * 0.65 + (row % 2) * 0.32; m.ball((x, 0.14 + row * 0.24, 0.05 * math.sin(i * 3 + row)), (0.37, 0.15, 0.24), 8, 5, mat='canvas')
    o.append(m)
    m = Model('fence')
    for x in (-1.5, 0, 1.5): m.box((x, 0.6, 0), (0.12, 1.2, 0.12), 0.02, mat='wood2')
    for y in (0.5, 1.0): m.box((0, y, 0.07), (3.1, 0.12, 0.04), 0.01, mat='wood')
    o.append(m)
    m = Model('grave', uvs=2); m.prism([(-0.3, 0), (0.3, 0), (0.3, 0.7), (0.2, 0.85), (0, 0.9), (-0.2, 0.85), (-0.3, 0.7)], -0.07, 0.07, bev=0.02, axis='z', mat='stone')
    m.rock((0, 0, 0.9), (0.4, 0.15, 0.8), 1, 2, 0.1, mat='soil', flat=0); o.append(m)
    m = Model('streetlamp'); m.cyl((0, 0, 0), (0, 6, 0), 0.1, 0.07, 8, mat='dark'); m.cyl((0, 0, 0), (0, 0.8, 0), 0.2, 0.14, 8, mat='dark')
    m.tube(spline([(0, 5.9, 0), (0, 6.4, 0.5), (0, 6.4, 1.6)], 6), 0.06, 6, mat='dark'); m.box((0, 6.35, 1.8), (0.35, 0.15, 0.7), 0.04, mat='dark'); m.box((0, 6.27, 1.8), (0.28, 0.03, 0.6), mat='glowO'); o.append(m)
    m = Model('dumpster'); m.hull([(0.15, 0.9, 0.6), (1.3, 1.0, 0.7)], bev=0.03, c=0.05, mat='olive'); m.box((0, 1.35, 0), (2.05, 0.08, 1.45), 0.02, r=(5, 0, 0), mat='plasticD'); o.append(m)
    m = Model('kiosk'); m.box((0, 1.2, 0), (2.4, 2.4, 1.8), 0.08, mat='grey'); m.box((0, 1.4, 0.91), (1.8, 0.9, 0.05), mat='glowW'); m.box((0, 2.6, 0.6), (2.8, 0.3, 1.2), 0.04, mat='red'); m.box((0, 2.6, 1.21), (2.2, 0.18, 0.03), mat='glowC'); o.append(m)
    m = Model('tent'); m.prism([(-1.5, 0), (1.5, 0), (0, 2.2)], -2, 2, axis='z', mat='canvasG'); m.prism([(-0.5, 0), (0.5, 0), (0, 1.5)], 2.0, 2.02, axis='z', mat='black')
    for z in (-2, 2): m.cyl((0, 0, z), (0, 2.4, z), 0.04, n=6, mat='wood')
    o.append(m)
    m = Model('crop', uvs=2); r = m.rng; m.use(smooth=80)
    for i in range(7):
        a = i * 0.9; d = np.array([math.cos(a), 0, math.sin(a)]); h = r.uniform(0.35, 0.6)
        m.tube([d * 0.02, d * 0.12 + [0, h * 0.7, 0], d * 0.3 + [0, h, 0]], [(0.01, 0.01), (0.09, 0.015), (0.01, 0.005)], 4, mat='leaf', hint=(0, 1, 0))
    o.append(m)
    m = Model('hay'); m.cyl((-0.6, 0.7, 0), (0.6, 0.7, 0), 0.7, n=16, mat='canvas', bev=0.08); o.append(m)
    m = Model('well'); m.lathe([(1, 0), (1, 0.9), (0.8, 0.9), (0.8, 0.3)], n=14, mat='stone')
    for x in (-0.9, 0.9): m.box((x, 1.5, 0), (0.1, 1.6, 0.1), mat='wood2')
    m.prism([(-0.8, 2.2), (0.8, 2.2), (0, 2.7)], -1.2, 1.2, axis='x', mat='wood'); o.append(m)
    m = Model('bench'); m.box((0, 0.45, 0), (1.8, 0.06, 0.45), 0.01, mat='wood'); m.box((0, 0.75, -0.22), (1.8, 0.3, 0.05), 0.01, r=(-10, 0, 0), mat='wood')
    for x in (-0.8, 0.8): m.box((x, 0.22, 0), (0.06, 0.45, 0.4), mat='dark')
    o.append(m)
    m = Model('monorail', uvs=0.5, meta={'scale': 2}); m.M = np.diag([0.5, 0.5, 0.5, 1.0]); m.hull([(-12, 1.4, 1.3, 0, 1.8), (10, 1.5, 1.5, 0, 1.8), (14, 1.0, 0.8, 0, 1.3)], 'z', bev=0.2, c=0.4, mat='white')
    m.box((0, 2.2, -1), (3.04, 0.8, 21), mat='glass'); m.box((0, 1.2, -1), (3.05, 0.25, 22), mat='orange'); o.append(m)
    return o


def build():
    return [car('cab', 'yellow', True), car('car', 'carpaint2'), car('car2', 'carpaint'), truck(), trike(), bike(), plow(), tower(), dome(), sodhouse(), farmhouse(), greenhouse(), airship()] + misc()


# ------------------------------------------------------------------ interiors
def interior():
    o = []
    def M(n, **k):
        m = Model(n, **k); o.append(m); return m
    m = M('desk'); m.box((0, 0.74, 0), (1.4, 0.05, 0.7), 0.01, mat='grey')
    for x in (-0.65, 0.65): m.box((x, 0.36, 0), (0.05, 0.72, 0.6), 0.01, mat='dark')
    m.box((0, 0.5, -0.3), (1.3, 0.4, 0.03), mat='dark')
    m = M('chair', uvs=1.5); m.box((0, 0.45, 0), (0.45, 0.06, 0.45), 0.02, mat='plasticD'); m.box((0, 0.75, -0.22), (0.42, 0.4, 0.05), 0.02, r=(-8, 0, 0), mat='plasticD')
    for x in (-0.19, 0.19):
        for z in (-0.19, 0.19): m.cyl((x, 0, z), (x, 0.45, z), 0.018, n=6, mat='steel')
    m = M('table'); m.box((0, 0.75, 0), (2.4, 0.06, 1.0), 0.02, mat='plastic')
    for x in (-0.9, 0.9): m.box((x, 0.37, 0), (0.08, 0.74, 0.7), 0.01, mat='steel')
    m = M('rtable'); m.cyl((0, 0.72, 0), (0, 0.77, 0), 0.6, n=20, mat='wood2', bev=0.01); m.cyl((0, 0, 0), (0, 0.72, 0), 0.05, n=8, mat='brass'); m.cyl((0, 0, 0), (0, 0.04, 0), 0.3, 0.25, 14, mat='brass')
    m = M('stool', uvs=1.5); m.cyl((0, 0.7, 0), (0, 0.78, 0), 0.2, n=14, mat='leather', bev=0.02); m.cyl((0, 0, 0), (0, 0.7, 0), 0.03, n=8, mat='chrome'); m.cyl((0, 0, 0), (0, 0.03, 0), 0.2, n=14, mat='chrome')
    m = M('bunk')
    for x in (-0.5, 0.5):
        for z in (-1, 1): m.box((x, 0.9, z), (0.06, 1.8, 0.06), 0.01, mat='steel')
    for y in (0.4, 1.4): m.box((0, y, 0), (1.0, 0.06, 2.0), 0.01, mat='dark'); m.box((0, y + 0.1, 0), (0.92, 0.14, 1.92), 0.04, 2, mat='canvasG'); m.box((0, y + 0.21, -0.7), (0.6, 0.1, 0.35), 0.04, 2, mat='cloth')
    m = M('bed'); m.box((0, 0.2, 0), (1.5, 0.3, 2.1), 0.03, mat='wood2'); m.box((0, 0.45, 0), (1.4, 0.22, 2.0), 0.06, 2, mat='cloth'); m.box((0, 0.5, 0.35), (1.46, 0.2, 1.35), 0.06, 2, mat='clothB')
    m.box((0, 0.6, -1.05), (1.5, 1.0, 0.08), 0.02, mat='wood2'); m.box((0, 0.62, -0.7), (0.8, 0.14, 0.4), 0.05, 2, mat='fabricW')
    m = M('medbed'); m.box((0, 0.35, 0), (0.5, 0.7, 1.2), 0.05, mat='plastic'); m.box((0, 0.75, 0), (0.95, 0.12, 2.1), 0.03, mat='white'); m.box((0, 0.86, 0), (0.85, 0.12, 2.0), 0.04, 2, mat='clothB')
    m.cyl((0.6, 0, -0.9), (0.6, 1.6, -0.9), 0.03, n=6, mat='steel'); m.box((0.6, 1.6, -0.9), (0.5, 0.36, 0.08), 0.02, mat='plastic'); m.box((0.6, 1.6, -0.855), (0.42, 0.28, 0.02), mat='screen')
    m = M('couch')  # acceleration shell
    m.box((0, 0.25, 0), (0.8, 0.5, 2.0), 0.06, mat='dark'); m.box((0, 0.55, 0.2), (0.7, 0.14, 1.5), 0.05, 2, mat='canvasG'); m.box((0, 0.7, -0.75), (0.7, 0.14, 0.6), 0.05, 2, r=(30, 0, 0), mat='canvasG')
    for x in (-0.42, 0.42): m.box((x, 0.65, 0), (0.08, 0.3, 2.0), 0.03, mat='grey')
    m.tube(spline([(0, 0.8, -1.0), (0.2, 1.4, -1.2), (0.1, 2.2, -1.1), (0, 3.2, -1.2)], 8), 0.05, 6, mat='olive'); m.box((0.47, 0.6, 0.6), (0.03, 0.1, 0.3), mat='glowG')
    m = M('console'); m.prism([(-0.4, 0), (0.3, 0), (0.3, 0.8), (0.5, 0.9), (0.5, 1.0), (-0.1, 1.15), (-0.25, 1.7), (-0.4, 1.7)], -0.8, 0.8, bev=0.03, axis='x', mat='grey')
    m.box((0, 1.42, -0.16), (1.3, 0.45, 0.03), r=(-15, 0, 0), mat='screen'); m.box((0, 1.08, 0.22), (1.3, 0.03, 0.4), r=(14, 0, 0), mat='screenA')
    m = M('holo'); m.cyl((0, 0, 0), (0, 0.9, 0), 0.7, 0.5, 16, mat='dark', bev=0.05); m.cyl((0, 0.9, 0), (0, 1.0, 0), 1.2, n=24, mat='grey', bev=0.03); m.cyl((0, 1.0, 0), (0, 1.01, 0), 1.05, n=24, mat='glowC')
    m = M('locker')
    for i in range(3):
        x = -0.5 + i * 0.5; m.box((x, 0.95, 0), (0.48, 1.9, 0.5), 0.015, mat='blue')
        for k in range(4): m.box((x, 1.6 + k * 0.05, 0.255), (0.3, 0.02, 0.01), mat='dark')
        m.box((x + 0.15, 1.0, 0.26), (0.03, 0.15, 0.03), mat='steel')
    m = M('sofa'); m.box((0, 0.25, 0), (2.1, 0.3, 0.9), 0.06, 2, mat='clothR'); m.box((0, 0.65, -0.35), (2.1, 0.6, 0.22), 0.08, 2, mat='clothR')
    for x in (-1.0, 1.0): m.box((x, 0.5, 0), (0.22, 0.4, 0.9), 0.07, 2, mat='clothR')
    for x in (-0.45, 0.45): m.box((x, 0.46, 0.08), (0.88, 0.16, 0.7), 0.06, 2, mat='clothR')
    m = M('bar'); m.box((0, 0.52, 0), (4, 1.04, 0.7), 0.03, mat='wood2'); m.box((0, 1.08, 0.05), (4.2, 0.08, 0.9), 0.02, mat='wood'); m.box((0, 0.95, 0.36), (4, 0.04, 0.02), mat='glowO')
    m.cyl((-2, 0.2, 0.5), (2, 0.2, 0.5), 0.025, n=8, mat='brass')
    m = M('bottles'); m.box((0, 1.1, -0.15), (3, 2.2, 0.05), mat='wood2'); r = m.rng
    for y in (1.0, 1.45, 1.9):
        m.box((0, y, 0), (3, 0.04, 0.3), mat='wood'); m.box((0, y - 0.03, 0.1), (2.9, 0.02, 0.03), mat='glowO')
        for i in range(14):
            x = -1.35 + i * 0.2 + r.uniform(-0.03, 0.03); h = r.uniform(0.22, 0.34)
            m.lathe([(0.04, 0), (0.04, h * 0.6), (0.015, h * 0.8), (0.015, h)], (x, y + 0.02, 0), 8, mat=r.choice(['amber', 'green', 'glass', 'liquid', 'red']))
    m = M('shelf')
    for x in (-1, 1): m.box((x, 1, 0), (0.05, 2, 0.5), mat='steel')
    r = m.rng
    for y in (0.1, 0.7, 1.3, 1.9):
        m.box((0, y, 0), (2, 0.04, 0.5), mat='grey')
        if y < 1.9:
            x = -0.9
            while x < 0.6:
                w, h = r.uniform(0.2, 0.45), r.uniform(0.2, 0.45); m.box((x + w / 2, y + 0.02 + h / 2, 0), (w, h, 0.4), 0.01, mat=r.choice(['canvas', 'olive', 'white', 'red', 'blue', 'orange'])); x += w + 0.04
    m = M('books'); m.box((0, 1, -0.15), (1.6, 2, 0.04), mat='wood2'); r = m.rng
    for x in (-0.8, 0.8): m.box((x, 1, 0), (0.04, 2, 0.34), mat='wood2')
    for y in (0.05, 0.5, 0.95, 1.4, 1.98):
        m.box((0, y, 0), (1.6, 0.04, 0.34), mat='wood2')
        if y < 1.9:
            x = -0.76
            while x < 0.7:
                w, h = r.uniform(0.04, 0.09), r.uniform(0.24, 0.36); m.box((x + w / 2, y + 0.02 + h / 2, 0), (w, h, 0.24), mat=r.choice(['clothR', 'clothB', 'canvasG', 'leather', 'paper', 'canvas'])); x += w + 0.005
    m = M('podium'); m.hull([(0, 0.3, 0.25), (1.05, 0.35, 0.28)], bev=0.02, c=0.2, mat='wood2'); m.box((0, 1.1, 0), (0.8, 0.06, 0.6), 0.02, r=(-12, 0, 0), mat='wood'); m.box((0, 0.7, 0.28), (0.3, 0.3, 0.02), mat='gold')
    m = M('gtank'); m.cyl((0, 0, 0), (0, 0.4, 0), 1.6, 1.5, 20, mat='dark', bev=0.05); m.cyl((0, 0.4, 0), (0, 3.2, 0), 1.3, n=20, mat='liquid'); m.cyl((0, 3.2, 0), (0, 3.6, 0), 1.5, 1.4, 20, mat='dark', bev=0.05)
    for k in range(6):
        a = k * 1.047; m.cyl((math.cos(a) * 1.38, 0.4, math.sin(a) * 1.38), (math.cos(a) * 1.38, 3.2, math.sin(a) * 1.38), 0.07, n=6, mat='steel')
    m = M('server'); m.box((0, 1.1, 0), (0.8, 2.2, 1.0), 0.03, mat='black')
    for i in range(10): m.box((0, 0.3 + i * 0.18, 0.505), (0.65, 0.12, 0.02), mat='dark'); m.box((-0.2 + (i % 3) * 0.15, 0.3 + i * 0.18, 0.52), (0.15, 0.03, 0.01), mat=['glowG', 'glowC', 'glowO'][i % 3])
    m = M('vending'); m.box((0, 0.95, 0), (1.0, 1.9, 0.8), 0.04, mat='red'); m.box((-0.1, 1.2, 0.41), (0.6, 1.0, 0.03), mat='glowW'); m.box((0.35, 1.2, 0.41), (0.15, 0.4, 0.03), mat='screen'); m.box((-0.1, 0.35, 0.41), (0.6, 0.2, 0.03), mat='black')
    m = M('counter'); m.box((0, 0.45, 0), (2.4, 0.9, 0.65), 0.02, mat='white'); m.box((0, 0.92, 0), (2.45, 0.05, 0.7), 0.01, mat='stone'); m.box((0.6, 0.96, 0), (0.6, 0.03, 0.45), mat='steel')
    for x in (-0.9, -0.3, 0.3, 0.9): m.box((x, 0.75, 0.33), (0.2, 0.02, 0.03), mat='steel')
    m = M('phone', uvs=2); m.cyl((0, 0, 0), (0, 1.0, 0), 0.2, 0.08, 10, mat='dark'); m.cyl((0, 1.0, 0), (0, 1.05, 0), 0.25, n=14, mat='chrome'); m.box((0, 1.3, 0), (0.36, 0.36, 0.36), 0.02, mat='glowC')
    m = M('planter'); m.cyl((0, 0, 0), (0, 0.5, 0), 0.25, 0.32, 12, mat='stone'); r = m.rng; m.use(smooth=80)
    for i in range(12):
        a = i * 2.4; d = np.array([math.cos(a), 0, math.sin(a)]); h = r.uniform(0.6, 1.3)
        m.tube([np.array([0, 0.45, 0]), d * 0.15 + [0, 0.45 + h * 0.7, 0], d * 0.5 + [0, 0.45 + h, 0], d * 0.7 + [0, 0.45 + h * 0.85, 0]], [(0.01, 0.01), (0.08, 0.01), (0.1, 0.01), (0.01, 0.005)], 4, mat='leaf', hint=(0, 1, 0))
    m = M('floorlamp'); m.cyl((0, 0, 0), (0, 0.04, 0), 0.18, n=12, mat='brass'); m.cyl((0, 0, 0), (0, 1.5, 0), 0.015, n=6, mat='brass'); m.cyl((0, 1.4, 0), (0, 1.7, 0), 0.25, 0.16, 14, mat='glowO')
    m = M('still'); m.cyl((0, 0, 0), (0, 0.9, 0), 0.4, n=16, mat='copper', bev=0.05); m.ball((0, 0.9, 0), (0.38, 0.25, 0.38), 14, 8, mat='copper'); m.cyl((0.9, 0, 0), (0.9, 0.8, 0), 0.3, n=14, mat='steel', bev=0.04)
    m.tube(spline([(0, 1.1, 0), (0, 1.5, 0), (0.5, 1.6, 0), (0.9, 1.3, 0), (0.9, 0.8, 0)], 10), 0.04, 6, mat='copper')
    m = M('pillar'); m.box((0, 2, 0), (0.6, 4, 0.6), 0.06, mat='grey'); m.box((0, 0.2, 0), (0.8, 0.4, 0.8), 0.05, mat='dark'); m.box((0, 2, 0.31), (0.1, 2.5, 0.03), mat='glowW'); m.box((0, 2, -0.31), (0.1, 2.5, 0.03), mat='glowW')
    m = M('door'); m.box((0, 1.3, 0), (2.2, 2.6, 0.3), 0.05, mat='dark'); m.box((0, 1.2, 0.05), (1.7, 2.35, 0.25), 0.03, mat='grey'); m.box((0, 1.2, 0.18), (0.04, 2.3, 0.02), mat='black'); m.box((0, 2.5, 0.16), (0.8, 0.08, 0.03), mat='glowG'); m.box((1.3, 1.3, 0.05), (0.2, 0.3, 0.08), 0.01, mat='screen')
    m = M('rackw'); m.box((0, 1, -0.2), (2, 2, 0.06), mat='dark')
    for y in (0.5, 1.0, 1.5):
        for x in (-0.5, 0.5): m.box((x, y, -0.1), (0.8, 0.1, 0.06), 0.01, mat='gun'); m.box((x - 0.3, y - 0.05, -0.1), (0.25, 0.14, 0.05), 0.01, mat='olive')
    m = M('screenwall'); m.box((0, 1.8, 0), (4, 2.4, 0.15), 0.04, mat='black'); m.box((0, 1.8, 0.08), (3.8, 2.2, 0.02), mat='screen')
    for x in (-1.5, 1.5): m.box((x, 0.3, 0), (0.1, 0.6, 0.5), mat='dark')
    m = M('casino'); m.cyl((0, 0, 0), (0, 0.8, 0), 0.5, 0.4, 12, mat='wood2'); m.lathe([(1.3, 0.8), (1.3, 0.9)], n=24, sc=(1.3, 0.8), mat='gold'); m.lathe([(1.2, 0.9), (1.2, 0.91)], n=24, sc=(1.3, 0.8), mat='canvasG'); m.cyl((0, 0.9, 0), (0, 1.0, 0), 0.35, 0.3, 16, mat='wood'); m.ball((0, 1.05, 0), 0.06, 8, 6, mat='gold')
    return o


INTERIOR = dict(size=2048, out=1536, ao=0.5, bevel=0.012, scale=0.6, lod=0.4, gap=1.5, floor=0.0)
