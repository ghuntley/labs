"""blender -b --python library.py -- [name ...]"""
import sys, os, math
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(__file__))
from kit import Model, run, arch, TAU

WOOD, WOOD2, PINK, STONE, STONE2 = 'w#8a5a34', 'w#6a4024', 'c#d88a90', 's#b8a890', 'w#7a5a40'


def twist(m, spec, x, y, z, r, h, turns=5):
    def f(u, v):
        a = u * TAU; rr = r * (1 + 0.22 * math.sin(a * 3 + v * turns * TAU))
        return (x + math.sin(a) * rr, y + v * h, z + math.cos(a) * rr)
    m.grid(spec, 12, int(turns * 8), f, close_u=True)


def tuftchair():
    # Tall tufted armchair. Seat at 0.55.
    m = Model('tuftchair', 51)
    for i in (-1, 1):
        for j in (-1, 1):
            x, z = i * 0.55, j * 0.45
            twist(m, WOOD, x, 0.08, z, 0.06, 0.85 if j > 0 else 2.3)
            m.box(WOOD2, x, 0, z, 0.16, 0.1, 0.16); m.box(WOOD2, x, 0.4, z, 0.17, 0.14, 0.17); m.box(WOOD2, x, 0.9, z, 0.17, 0.12, 0.17)
            m.lathe(WOOD, x, 1.02 if j > 0 else 2.38, z, [(0.08, 0), (0.1, 0.06), (0.05, 0.12), (0.07, 0.18), (0, 0.3)], n=10)
        m.box(WOOD, i * 0.55, 0.88, 0, 0.14, 0.08, 0.95, b=0.03)
        m.box(PINK, i * 0.55, 0.96, 0.05, 0.13, 0.06, 0.6, b=0.025)
    m.box(WOOD2, 0, 0.38, 0, 1.1, 0.12, 0.95)
    m.box(PINK, 0, 0.48, 0.02, 1.0, 0.14, 0.9, b=0.05, seg=2)
    m.prism(WOOD, [(-0.55, 0), (0.55, 0), (0.55, 1.9), (0.3, 2.1), (-0.3, 2.1), (-0.55, 1.9)], 0.1, y=0.45, z=-0.47, b=0.02)
    def tuft(u, v):
        x, y = (u - 0.5) * 0.9, 0.65 + v * 1.55
        a, b = (x + y) * 5, (x - y) * 5
        d = (abs(math.sin(a * math.pi)) * abs(math.sin(b * math.pi))) ** 0.5
        return (x, y, -0.42 + 0.07 * d)
    m.grid(PINK, 36, 60, tuft)
    m.box(WOOD2, 0, 2.25, -0.45, 1.2, 0.12, 0.16)
    for k in range(5):
        a = (k - 2) * 0.35
        m.ball(PINK if k % 2 == 0 else WOOD, math.sin(a) * 0.2, 2.5 + math.cos(a) * 0.15, -0.45, 0.06, 0.2, 0.04, n=1, rot=(0, 0, -a))
    m.save()


def hearth():
    # Carved fireplace that hides the passage. Back at z = 0, front at z = 1.2, 5 m wide.
    m = Model('hearth', 52)
    for s in (-1, 1):
        m.box(STONE2, s * 1.9, 0, 0.6, 1.1, 2.6, 1.2, b=0.04)
        m.box(WOOD2, s * 1.9, 0, 0.65, 1.3, 0.35, 1.35, b=0.04)
        m.prism(WOOD2, arch(0.6, 1.6, 6, True), 0.06, x=s * 1.9, y=0.6, z=1.21)
        for k in (-1, 1): m.cyl(STONE2, s * 1.9 + k * 0.45, 0.35, 1.22, 0.08, 2.2, n=8)
    m.box('f#1a1412', 0, 0, 0.1, 2.8, 2.6, 0.2, b=0)
    m.box(STONE2, 0, 2.3, 0.6, 2.8, 0.3, 1.2)
    # arch spandrels
    for s in (-1, 1):
        pts = [(s * 1.36, 2.35), (s * 1.36, 1.5)] + [(s * 1.36 * math.cos(a), 1.5 + 0.8 * math.sin(a)) for a in [i / 8 * math.pi / 2 for i in range(1, 9)]]
        m.prism(STONE2, pts if s > 0 else pts[::-1], 1.1, z=0.6, b=0.02)
    # frieze with quatrefoils
    m.box(WOOD2, 0, 2.6, 0.7, 5.2, 0.6, 1.4, b=0.03)
    for i in range(11):
        x = -2.3 + i * 0.46
        for a in range(4): m.ball(STONE2, x + math.cos(a * 1.5708) * 0.09, 2.9 + math.sin(a * 1.5708) * 0.09, 1.41, 0.09, 0.09, 0.04, n=1)
    m.box(STONE2, 0, 3.2, 0.75, 5.6, 0.18, 1.6, b=0.04)
    for i in range(7): m.box(STONE2, -2.4 + i * 0.8, 3.38, 1.3, 0.45, 0.3, 0.3, b=0.03)
    # gabled overmantel
    m.prism(STONE2, [(-2.0, 0), (2.0, 0), (2.0, 0.6), (0, 2.4), (-2.0, 0.6)], 0.8, y=3.38, z=0.4, b=0.04)
    m.prism(WOOD2, arch(1.6, 1.6, 8, True), 0.08, y=3.55, z=0.82)
    m.prism('m#c89838', [(-0.35, 0.8), (0.35, 0.8), (0.35, 0.4), (0, 0), (-0.35, 0.4)], 0.1, y=3.8, z=0.88, b=0.02)
    for s in (-1, 1):
        m.beam(WOOD2, (s * 2.1, 3.95, 0.85), (0, 5.85, 0.85), 0.16)
        for k in range(5): t = (k + 0.5) / 5; m.ball(STONE2, s * 2.1 * (1 - t), 4.1 + 1.9 * t, 0.85, 0.1, n=1)
        m.lathe(STONE2, s * 2.3, 3.38, 0.6, [(0.2, 0), (0.2, 1.0), (0.26, 1.05), (0, 2.0)], n=8)
    m.lathe(STONE2, 0, 5.75, 0.5, [(0.12, 0), (0.15, 0.2), (0, 0.7)], n=8)
    m.save()


def globe():
    m = Model('globe', 53)
    for i in range(3):
        a = i * TAU / 3
        m.tube(WOOD, [(math.sin(a) * 0.5, 0, math.cos(a) * 0.5), (math.sin(a) * 0.35, 0.5, math.cos(a) * 0.35), (math.sin(a) * 0.6, 1.1, math.cos(a) * 0.6)], 0.05)
    m.lathe(WOOD, 0, 1.08, 0, [(0.55, 0), (0.7, 0), (0.7, 0.05), (0.55, 0.05), (0.55, 0)], n=28, cap=False)
    m.torus('m#c89838', 0, 1.1, 0, 0.53, 0.02, n=28, m=5, rx=math.pi / 2)
    m.ball('g#4a7a9a', 0, 1.1, 0, 0.48, n=3)
    for i in range(7):
        a, e = i * 2.4, math.sin(i * 1.3) * 0.8
        m.ball('k#c8b080', math.cos(a) * math.cos(e) * 0.44, 1.1 + math.sin(e) * 0.44, math.sin(a) * math.cos(e) * 0.44, 0.16, 0.14, 0.16, n=1, lump=0.4)
    m.save()


run({'tuftchair': tuftchair, 'hearth': hearth, 'globe': globe})
