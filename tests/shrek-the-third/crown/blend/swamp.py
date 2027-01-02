"""blender -b --python swamp.py -- [name ...]"""
import sys, os, math
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(__file__))
from kit import Model, run, arch, TAU
from mathutils import Vector, noise

BARK, MOSS, WOOD, DARK = 'b#7a6450', 'l#5e7a2e', 'w#6a4a30', 'w#3e2a1c'


def nz(x, y, z, f=1.0): return noise.noise(Vector((x * f, y * f, z * f)))


def stumphouse():
    # Shrek's house in a hollow stump. Door at (0, 0, 5.2) facing +Z.
    m = Model('stumphouse', 41); R = m.rnd
    def rad(a, y):
        base = 4.6 + 1.6 * math.exp(-y / 1.6) - 0.12 * y
        roots = max(0, math.cos(a * 7 + 0.4)) ** 3 * 2.6 * math.exp(-max(y, 0) / 1.8)
        if abs(math.atan2(math.sin(a), math.cos(a))) < 0.45: roots *= 0.1
        return base + roots + 0.35 * nz(math.cos(a) * 3, y * 0.5, math.sin(a) * 3) + 0.12 * math.sin(a * 40)
    def top(a): return 9 + 5 * max(0, math.cos(a - 2.6)) ** 2 + 1.2 * nz(math.cos(a) * 2, 0, math.sin(a) * 2) + 0.6 * math.sin(a * 13)
    def P(u, v, k=1.0):
        a = u * TAU; y = -0.5 + v * (top(a) + 0.5); r = rad(a, y) * k
        lean = max(0, y - 6) * 0.12
        return (math.sin(a) * r + lean, y, math.cos(a) * r)
    m.grid(BARK, 96, 28, P, close_u=True, uv=lambda c: (math.atan2(c.x, c.z) * 5, c.y))
    m.grid(DARK, 48, 6, lambda u, v: (lambda p: (p[0] * 0.9, p[1] - (1 - v) * 4, p[2] * 0.9))(P(1 - u, 1.0)), close_u=True)
    m.grid(WOOD, 48, 1, lambda u, v: P(u, 1.0, 1.0 - 0.1 * v), close_u=True)
    m.cyl(DARK, 0.4, 6, 0, 3.8, 0.2, n=16)
    # mossy shoulders
    for i in range(26):
        a = i / 26 * TAU + R.uniform(-0.1, 0.1); y = R.uniform(3.2, 5.5) if abs(math.atan2(math.sin(a), math.cos(a))) > 0.5 else R.uniform(4.6, 6)
        r = rad(a, y) * 0.98
        m.ball(MOSS if i % 3 else 'l#6e8a34', math.sin(a) * r, y, math.cos(a) * r, R.uniform(1.2, 2.0), R.uniform(0.6, 1.0), R.uniform(1.2, 2.0), n=2, lump=0.3)
    for i in range(14):
        a = R.uniform(0.7, TAU - 0.7); r = rad(a, 0.5)
        m.ball(MOSS, math.sin(a) * r, 0.6, math.cos(a) * r, 1.4, 0.8, 1.4, n=2, lump=0.3)
    # great roots
    for i in range(7):
        a = (i * TAU - 0.4) / 7
        if abs(math.atan2(math.sin(a), math.cos(a))) < 0.5: continue
        c, s = math.cos(a), math.sin(a); L = R.uniform(9, 12)
        m.tube(BARK, [(s * 4.5, 3.5, c * 4.5), (s * 6.5, 1.6, c * 6.5), (s * 8 + 0.6, 0.5, c * 8), (s * L, -0.4, c * L + 0.5)], lambda u: 1.1 * (1 - u) + 0.15, n=10, lump=0.15)
    # doorway
    m.prism(DARK, arch(3.4, 4.0, 10), 2.4, z=4.6, b=0.05)
    m.tube(BARK, [(-1.9, -0.2, 5.8), (-1.9, 2.2, 5.8), (-1.2, 3.6, 5.8), (0, 4.1, 5.8), (1.2, 3.6, 5.8), (1.9, 2.2, 5.8), (1.9, -0.2, 5.8)], 0.4, n=8, lump=0.2)
    for i in range(7):
        x = -1.2 + i * 0.4; h = 2.2 + math.sqrt(max(0, 1.4 ** 2 - x * x))
        m.box(WOOD if i % 2 else 'w#5e402a', x, 0, 5.82, 0.38, h, 0.1, b=0.02)
    for y in (0.7, 2.2): m.box('m#2a2a2e', 0, y, 5.9, 2.6, 0.14, 0.05)
    m.torus('m#8a7a50', 0.9, 1.4, 5.95, 0.13, 0.03, n=12, m=5, rx=math.pi / 2)
    m.box('s#7a7060', 0, -0.1, 6.6, 3.4, 0.25, 1.4, b=0.08)
    # windows
    for a, y in ((0.95, 2.2), (-1.0, 2.4), (2.3, 2.5)):
        r = rad(a, y)
        with m(math.sin(a) * r, y, math.cos(a) * r, ry=a):
            m.cyl(DARK, 0, 0, -0.6, 0.85, 1.0, n=14, rx=math.pi / 2); m.cyl('e#f0a040', 0, 0, -0.5, 0.62, 0.95, n=14, rx=math.pi / 2)
            m.box(DARK, 0, -0.65, 0.47, 0.08, 1.3, 0.06, b=0); m.box(DARK, 0, -0.04, 0.47, 1.3, 0.08, 0.06, b=0)
    # crooked chimney
    m.tube('s#6e665c', [(-3, 4, -2), (-3.6, 7, -2.2), (-3.3, 9.5, -2.4), (-3.8, 11.5, -2.3)], lambda u: 0.8 - u * 0.25, n=10, lump=0.12)
    m.cyl('s#5e564c', -3.8, 11.4, -2.3, 0.75, 0.4, n=10)
    # shelf fungi
    for i in range(10):
        a = R.uniform(0.6, 5.6); y = R.uniform(1, 7); r = rad(a, y)
        m.ball('k#c8a070', math.sin(a) * r, y, math.cos(a) * r, 0.5, 0.12, 0.5, n=1)
    m.save()


def outhouse():
    m = Model('outhouse', 42); m.jitter = 0.12
    for i in range(6):
        x = -0.75 + i * 0.3
        m.box(WOOD, x, 0, -0.8, 0.28, 2.6, 0.08, b=0.01)
        m.box(WOOD, -0.85, 0, -0.7 + i * 0.28, 0.08, 2.7 + i * 0.06, 0.27, b=0.01); m.box(WOOD, 0.85, 0, -0.7 + i * 0.28, 0.08, 2.7 + i * 0.06, 0.27, b=0.01)
        m.box('w#7a5a3a' if 0 < i < 5 else WOOD, x, 0, 0.8, 0.28, 2.95, 0.08, b=0.01)
    m.box(DARK, 0, 2.85, 0, 2.2, 0.12, 2.3, rx=-0.2)
    m.cyl('f#120c08', 0, 2.2, 0.83, 0.2, 0.03, n=14, rx=math.pi / 2); m.cyl('w#7a5a3a', 0.08, 2.24, 0.85, 0.17, 0.03, n=14, rx=math.pi / 2)
    m.ball('m#3a3a3a', 0.4, 1.3, 0.88, 0.05, n=1)
    m.save()


def ogrechair():
    m = Model('ogrechair', 43)
    m.lathe(BARK, 0, 0, 0, [(0.75, 0), (0.6, 0.25), (0.62, 0.5)], n=14, wob=0.08)
    m.ball('c#7a5a3a', 0, 0.55, 0.05, 0.6, 0.14, 0.55, n=2)
    m.grid(BARK, 14, 8, lambda u, v: (math.sin((u - 0.5) * 3.6) * (0.65 + 0.1 * v), 0.4 + v * (1.5 - abs(u - 0.5) * 1.6), -math.cos((u - 0.5) * 3.6) * (0.6 + 0.2 * v)), thick=0.14)
    m.ball('c#6a4a30', 0, 1.1, -0.5, 0.45, 0.5, 0.12, n=2)
    m.save()


def ogrebed():
    m = Model('ogrebed', 44)
    m.box(DARK, 0, 0.1, 0, 3.0, 0.35, 3.0, b=0.06)
    for i in (-1, 1):
        for j in (-1, 1): m.tube(BARK, [(i * 1.5, 0, j * 1.5), (i * 1.55, 0.8, j * 1.5), (i * 1.5, 1.9 if j < 0 else 1.1, j * 1.52)], lambda u: 0.2 - u * 0.08, n=8, lump=0.15)
    m.prism(WOOD, [(-1.5, 0), (1.5, 0), (1.5, 1.0), (0.6, 1.4), (0, 1.5), (-0.6, 1.4), (-1.5, 1.0)], 0.15, y=0.4, z=-1.5, b=0.04)
    m.ball('c#c8b898', 0, 0.55, 0, 1.5, 0.22, 1.5, n=3, lump=0.03)
    m.grid('c#6a7a4a', 16, 12, lambda u, v: ((u - 0.5) * 3.3, 0.82 - max(0, abs(u - 0.5) - 0.38) * 3 - max(0, v - 0.85) * 2.5 + 0.04 * math.sin(u * 20 + v * 9), -0.5 + v * 2.1), thick=0.06)
    for s in (-0.7, 0.7): m.ball('c#e0d4b8', s, 0.82, -1.0, 0.55, 0.16, 0.32, n=2)
    m.save()


run({'stumphouse': stumphouse, 'outhouse': outhouse, 'ogrechair': ogrechair, 'ogrebed': ogrebed})
