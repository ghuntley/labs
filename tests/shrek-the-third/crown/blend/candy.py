"""blender -b --python candy.py -- [name ...]
Hero props for Gingy's memories, built at four times life size (a cookie stands 1.2 m)."""
import sys, os, math
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(__file__))
from kit import Model, run, arch, TAU

GB, GB2, ICE, RED, CHOC = 'k#b0702e', 'k#8a5020', 'k#f8f0f0', 'g#d82838', 'g#4a2a1a'


def candy_cane(m, pts, r=0.06, turns=10, col=RED):
    m.tube(ICE, pts, r, n=8)
    from mathutils import Vector
    from kit import spline
    S = spline([Vector(p) for p in pts], turns * 10)
    helix = []
    up = Vector((0, 0, 1))
    for i, p in enumerate(S):
        t = (S[min(i + 1, len(S) - 1)] - S[max(i - 1, 0)]).normalized()
        if abs(t.dot(up)) > 0.95: up = Vector((1, 0, 0))
        n = up.cross(t).normalized(); b = t.cross(n); up = b
        a = i / 10 * TAU
        helix.append(tuple(p + (n * math.cos(a) + b * math.sin(a)) * r * 0.8))
    m.tube(col, helix, r * 0.36, n=5, steps=len(helix))


def peppermint(m, x, y, z, r, w, side=1):
    # wheel whose axle runs along X
    with m(x, y, z, rz=math.pi / 2):
        m.lathe(ICE, 0, -w / 2, 0, [(r * 0.8, 0), (r, w * 0.25), (r, w * 0.75), (r * 0.8, w)], n=24)
        for k in range(8):
            a = k / 8 * TAU
            pts = [(0, 0)] + [(math.cos(a + d) * r * 0.95, math.sin(a + d) * r * 0.95) for d in (0.25, 0.45, 0.62)]
            m.prism(RED, pts, w + 0.03, rx=math.pi / 2, b=0.005)
        m.cyl('g#f0c040', 0, -w / 2 - 0.05, 0, r * 0.25, w + 0.1, n=12)


def roadster():
    # Gingerbread roadster with peppermint wheels. Front +Z. Seat at y = 0.75, z = -0.5.
    m = Model('roadster', 61)
    m.group = 'body'
    # chassis
    m.box(CHOC, 0, 0.35, 0, 1.7, 0.2, 3.8, b=0.05)
    # long bonnet
    m.prism(GB, [(-0.75, 0), (0.75, 0), (0.7, 0.55), (0.45, 0.7), (-0.45, 0.7), (-0.7, 0.55)], 1.7, y=0.5, z=1.05, b=0.06)
    m.tube(ICE, [(0, 1.22, 0.25), (0, 1.23, 1.0), (0, 1.2, 1.85)], 0.04)
    for s in (-1, 1):
        m.tube(ICE, [(s * (0.74 + 0.0), 0.85 + 0.08 * math.sin(i * 1.6), 0.3 + i * 0.15) for i in range(11)], 0.03, n=6)
        m.tube(ICE, [(s * 0.72, 1.05, 0.25), (s * 0.72, 1.05, 1.85)], 0.035)
        # cockpit sides
        m.box(GB, s * 0.82, 0.5, -0.55, 0.14, 0.6, 1.6, b=0.04)
        m.tube(ICE, [(s * 0.82, 1.12, 0.25), (s * 0.82, 1.1, -0.5), (s * 0.82, 1.14, -1.3)], 0.05)
        # running board
        m.box(GB2, s * 1.05, 0.38, 0, 0.4, 0.08, 1.5, b=0.02)
        # fenders
        for z in (1.3, -1.3):
            m.grid(GB2, 2, 12, lambda u, v, s=s, z=z: (s * (0.85 + u * 0.5), 0.55 + math.sin(v * math.pi * 0.9 + 0.15) * 0.68, z + math.cos(v * math.pi * 0.9 + 0.15) * 0.68), thick=0.06)
        # gumdrop headlamps
        m.lathe('k#fff0c0', s * 0.55, 1.05, 1.95, [(0.2, 0), (0.2, 0.1), (0.14, 0.24), (0, 0.3)], n=14, rx=math.pi / 2)
    # grille
    m.prism(ICE, arch(1.0, 0.8, 8), 0.1, y=0.48, z=1.92, b=0.02)
    for i in range(7): m.box(CHOC, -0.36 + i * 0.12, 0.55, 1.98, 0.05, 0.5, 0.03, b=0)
    m.tube(ICE, [(-0.9, 0.42, 2.1), (0, 0.42, 2.2), (0.9, 0.42, 2.1)], 0.07)
    # tail
    m.prism(GB, [(0, 0), (0.8, 0), (0.8, 0.3), (0.3, 0.65), (0, 0.7)], 1.7, x=0, y=0.5, z=-1.3, ry=math.pi / 2, b=0.05)
    # seat
    m.box('c#a02838', 0, 0.55, -0.6, 1.5, 0.2, 0.8, b=0.07, seg=2)
    m.box('c#a02838', 0, 0.7, -1.1, 1.5, 0.6, 0.2, b=0.08, seg=2, rx=-0.15)
    # windscreen frame
    for s in (-1, 1): m.beam(ICE, (s * 0.75, 1.15, 0.25), (s * 0.7, 1.65, 0.1), 0.06)
    m.beam(ICE, (-0.72, 1.65, 0.1), (0.72, 1.65, 0.1), 0.06)
    m.box('t#c8e8ff', 0, 1.18, 0.25, 1.4, 0.48, 0.02, b=0, rx=-0.3)
    # wheel
    m.beam(CHOC, (0, 1.0, 0.2), (0, 1.3, -0.15), 0.06)
    m.torus(CHOC, 0, 1.32, -0.17, 0.24, 0.035, n=18, m=6, rx=-0.9)
    # antenna
    m.cyl(ICE, 0.7, 1.1, -1.4, 0.015, 1.3, n=5); m.ball('g#e83a6a', 0.7, 2.42, -1.4, 0.07, n=1)
    # spare
    with m(0, 0.9, -2.2, ry=math.pi / 2): peppermint(m, 0, 0, 0, 0.45, 0.22)
    m.group = 'wheel'
    peppermint(m, 0, 0, 0, 0.55, 0.34)
    m.save()


def treadmill():
    # Candy treadmill. Runs along Z, console at +Z. Belt top at y = 0.3.
    m = Model('treadmill', 62)
    m.group = 'frame'
    cols = ['g#60b060', 'g#e8d040', 'g#8060c0', 'g#e06030', 'g#40a0a0']
    for i in range(6):
        z = -1.25 + i * 0.5
        m.cyl(cols[i % 5], 0.8, 0.18, z, 0.18, 1.6, n=14, rz=math.pi / 2)
    m.box('g#d02828', 0, 0.3, 0, 1.3, 0.06, 2.7, b=0.02)
    for s in (-1, 1):
        candy_cane(m, [(s * 0.85, 0.2, -1.3), (s * 0.85, 1.0, -1.2), (s * 0.85, 1.25, -0.3), (s * 0.85, 1.6, 1.2)], 0.06, 14)
        candy_cane(m, [(s * 0.85, 0.2, 1.2), (s * 0.85, 1.0, 1.25), (s * 0.85, 1.75, 1.25)], 0.06, 8)
        candy_cane(m, [(s * 0.85, 0.2, 0.0), (s * 0.85, 0.8, 0.0), (s * 0.85, 1.35, 0.0)], 0.05, 6)
    candy_cane(m, [(-0.85, 1.7, 1.25), (0, 1.75, 1.3), (0.85, 1.7, 1.25)], 0.06, 8)
    for x, c in ((-0.35, 'g#e84020'), (0.35, 'g#f0c020')):
        m.ball(c, x, 1.85, 1.3, 0.32, 0.36, 0.12, n=2)
    m.save()


def oven():
    # Domed brick bread oven. Mouth faces +Z, hearth floor at y = 0. Mouth 4 m wide.
    m = Model('oven', 63)
    B, B2 = 'lib_brick|#a8604a', 'r#8a6a58'
    m.box('r#7a6a60', 0, -3, -2.5, 9, 3, 6, b=0.08)
    m.box('r#9a8a80', 0, -0.25, -2.2, 9.4, 0.25, 6.8, b=0.05)
    # front wall with arch, built from voussoirs
    W, H = 2.0, 1.6
    for s in (-1, 1):
        m.box(B, s * 3.1, 0, -0.3, 2.2, 4.2, 0.8, b=0.03)
        pts = [(s * 2.0, 4.2), (s * 2.0, H)] + [(s * W * math.cos(a), H + W * math.sin(a)) for a in [i / 10 * math.pi / 2 for i in range(1, 11)]] + [(0, 4.2)]
        m.prism(B, pts if s > 0 else pts[::-1], 0.8, z=-0.3, b=0)
        for k in range(4): m.box(B2, s * 2.25, k * 0.4, 0.15, 0.55 if k % 2 else 0.7, 0.38, 0.3, b=0.04)
    for i in range(13):
        a = (i + 0.5) / 13 * math.pi
        m.box(B2 if i % 2 else 'r#a07a64', math.cos(a) * 2.05, H + math.sin(a) * 2.05, 0.15, 0.46, 0.6, 0.32, b=0.04, rz=a - math.pi / 2)
    # dome behind
    m.lathe(B, 0, 0, -2.8, [(4.0, 0), (4.0, 2.0), (3.6, 3.4), (2.6, 4.6), (1.2, 5.2), (0, 5.3)], n=24, sz=0.6, a0=math.pi / 2, a1=math.pi * 1.5, cap=False)
    m.box(B, 0, 4.2, -1.5, 8.6, 0.4, 3.2, b=0.05)
    m.box(B, 0, 4.6, -1.8, 2.4, 8, 2.0, b=0.04, taper=(0.7, 0.7))
    # dark interior
    m.box('f#1a100c', 0, 0, -4.2, 6, 4.2, 0.2, b=0)
    m.box('f#1a100c', 0, 4.0, -2.4, 6, 0.2, 3.8, b=0)
    for s in (-1, 1): m.box('f#24140c', s * 2.9, 0, -2.4, 0.2, 4.2, 3.8, b=0)
    m.box('e#ff5010', 0, 0.0, -3.6, 4.5, 0.15, 1.0, b=0)
    for i in range(14):
        x = m.rnd.uniform(-2.2, 2.2); z = m.rnd.uniform(-4.0, -3.2)
        m.ball('e#ff7020' if i % 2 else 'e#ffa030', x, 0.2, z, 0.25, 0.18, 0.2, n=1, lump=0.3)
    m.save()


def hand():
    # A giant pinching hand. Fingertips meet at the origin; the arm trails off toward +Y and +X.
    m = Model('bighand', 64)
    m.group = 'hand'
    SK = 'v#e8a888'
    m.meta(SK, [(0.9, 1.3, 0, 0.5, 1.0, 0.8, 0.55), ('cap', (1.2, 1.6, 0), (2.6, 3.2, 0), 0.38)], res=0.07)
    # index
    m.tube(SK, [(0.7, 1.5, 0.05), (0.2, 1.3, 0.05), (-0.1, 0.7, 0.03), (0.0, 0.15, 0.0)], lambda u: 0.17 - 0.04 * u, n=10)
    m.ball(SK, 0.0, 0.15, 0, 0.13, n=1)
    # thumb
    m.tube(SK, [(1.1, 1.0, 0.1), (0.9, 0.5, 0.12), (0.3, 0.12, 0.05)], lambda u: 0.2 - 0.06 * u, n=10)
    m.ball(SK, 0.3, 0.12, 0.05, 0.14, n=1)
    for i in range(3):
        o = i * 0.3
        m.tube(SK, [(0.9 + o, 1.5 - o * 0.5, -0.1 - i * 0.05), (0.5 + o, 1.2 - o * 0.6, -0.25), (0.75 + o, 0.95 - o * 0.6, -0.3)], 0.14, n=8)
        m.ball(SK, 0.75 + o, 0.95 - o * 0.6, -0.3, 0.14, n=1)
    m.group = 'cuff'
    m.tube('c#f4f0e8', [(2.2, 2.75, 0), (3.0, 3.65, 0), (5.5, 6.5, 0)], lambda u: 0.55 + 0.3 * u, n=14)
    m.save()


run({'roadster': roadster, 'treadmill': treadmill, 'oven': oven, 'bighand': hand})
