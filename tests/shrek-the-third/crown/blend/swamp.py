"""blender -b --python swamp.py -- [name ...]"""
import sys, os, math
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(__file__))
from kit import Model, run, arch, TAU
from mathutils import Vector, noise

BARK, MOSS, WOOD, DARK = 'b#7a6450', 'l#5e7a2e', 'w#6a4a30', 'w#3e2a1c'


def nz(x, y, z, f=1.0): return noise.noise(Vector((x * f, y * f, z * f)))


def stumphouse():
    # Shrek's house in a hollow stump: a broad mossy mound under a tall, leaning, splintered spire.
    # Door at (0, 0, 5.6) facing +Z.
    m = Model('stumphouse', 41); R = m.rnd
    m.ao = lambda c, n: 0.62 + 0.38 * min(1, max(0, c.y / 5)) + 0.1 * max(0, n.y)
    def wrap(a): return abs(math.atan2(math.sin(a), math.cos(a)))
    def rad(a, y):
        base = max(0.5, 4.9 - 0.24 * max(y, 0) - 0.004 * max(y, 0) ** 2) + 1.3 * math.exp(-max(y, 0) / 1.5)
        roots = max(0, math.cos(a * 7 + 0.4)) ** 3 * 2.2 * math.exp(-max(y, 0) / 2.0)
        if wrap(a) < 0.6: roots *= max(0, (wrap(a) - 0.35) / 0.25)
        return base + roots + 0.3 * nz(math.cos(a) * 3, y * 0.4, math.sin(a) * 3) + 0.1 * math.sin(a * 36 + y * 0.3)
    def top(a): return 11 + 6.5 * (0.5 + 0.5 * math.cos(a - 2.2)) ** 1.3 + 0.6 * nz(math.cos(a) * 2.5, 0, math.sin(a) * 2.5) + 0.35 * math.sin(a * 9)
    def lean(y): t = max(0, y - 5); return (0.16 * t + 0.3 * math.sin(t * 0.4), -0.05 * t)
    def P(u, v, k=1.0, dy=0):
        a = u * TAU; y = -0.5 + v * (top(a) + 0.5); r = rad(a, y) * k; lx, lz = lean(y)
        return (math.sin(a) * r + lx, y + dy, math.cos(a) * r + lz)
    m.grid(BARK, 120, 40, P, close_u=True, uv=lambda c: (math.atan2(c.x, c.z) * 4, c.y))
    m.grid(DARK, 60, 4, lambda u, v: P(1 - u, 1.0, 0.82, -(1 - v) * 4), close_u=True)
    m.grid(WOOD, 60, 1, lambda u, v: P(u, 1.0, 1.0 - 0.18 * v), close_u=True)
    lx, lz = lean(8); m.cyl(DARK, lx, 7.5, lz, 2.4, 0.2, n=16)
    # mossy mantle over the shoulders
    def mantle(u, v):
        a = u * TAU; front = max(0, 1 - wrap(a) / 0.7)
        y0 = 2.6 + 1.9 * front + 0.5 * nz(math.cos(a) * 2, 3, math.sin(a) * 2)
        y1 = 7.2 + 1.8 * nz(math.cos(a) * 1.5, 7, math.sin(a) * 1.5)
        y = y0 + (y1 - y0) * v
        bulge = math.sin(math.pi * min(1, v * 1.05 + 0.02)) ** 0.7 * (1.9 - 0.9 * front) + 0.35 * nz(math.cos(a) * 4, y, math.sin(a) * 4)
        r = rad(a, y) + max(-0.1, bulge); lx, lz = lean(y)
        return (math.sin(a) * r + lx, y, math.cos(a) * r + lz)
    m.grid(MOSS, 90, 12, mantle, close_u=True)
    for i in range(30):
        a = i / 30 * TAU + R.uniform(-0.1, 0.1); p = mantle(a / TAU, R.uniform(0.15, 0.6))
        m.ball(MOSS if i % 3 else 'l#708a36', p[0] * 0.97, p[1], p[2] * 0.97, R.uniform(0.9, 1.6), R.uniform(0.5, 0.9), R.uniform(0.9, 1.6), n=2, lump=0.3)
    for i in range(16):
        a = R.uniform(0.75, TAU - 0.75); r = rad(a, 0.5) + 0.2
        m.ball(MOSS, math.sin(a) * r, 0.5, math.cos(a) * r, 1.5, 0.9, 1.5, n=2, lump=0.3)
    # great roots and arched prop roots
    for i in range(7):
        a = (i * TAU - 0.4) / 7
        if wrap(a) < 0.6: continue
        c, s = math.cos(a), math.sin(a); L = R.uniform(10, 12.5)
        m.tube(BARK, [(s * 4.2, 3.2, c * 4.2), (s * 6.5, 1.5, c * 6.5), (s * 8.5 + 0.6, 0.5, c * 8.5), (s * L, -0.4, c * L + 0.5)], lambda u: 1.0 * (1 - u) + 0.15, n=10, lump=0.15)
    for a, L, h in ((0.62, 8.6, 3.4), (-0.66, 8.4, 3.2), (1.5, 9.5, 3.0), (-1.6, 9.2, 3.3), (2.6, 9, 3)):
        c, s = math.cos(a), math.sin(a)
        m.tube(BARK, [(s * 3.6, h, c * 3.6), (s * (L * 0.7), h + 0.1, c * (L * 0.7)), (s * (L * 0.9), h * 0.6, c * (L * 0.9)), (s * L, -0.4, c * L)], lambda u: 0.55 - u * 0.25, n=9, lump=0.15)
        m.tube(BARK, [(s * (L * 0.8), h * 0.85, c * (L * 0.8)), (s * (L * 0.8) + c * 1.0, h * 0.5, c * (L * 0.8) - s * 1.0), (s * (L * 0.85) + c * 1.6, -0.3, c * (L * 0.85) - s * 1.6)], lambda u: 0.25 - u * 0.1, n=7, lump=0.15)
        m.ball(MOSS, s * (L * 0.68), h + 0.35, c * (L * 0.68), 1.3, 0.6, 1.3, n=2, lump=0.3)
    # doorway
    m.prism(BARK, arch(3.4, 4.0, 10), 2.6, z=4.3, b=0.1)
    m.tube(BARK, [(-1.8, -0.2, 5.6), (-1.85, 2.2, 5.6), (-1.2, 3.5, 5.6), (0, 4.0, 5.6), (1.2, 3.5, 5.6), (1.85, 2.2, 5.6), (1.8, -0.2, 5.6)], 0.38, n=9, lump=0.2)
    for i in range(7):
        x = -1.2 + i * 0.4; h = 2.2 + math.sqrt(max(0, 1.4 ** 2 - x * x))
        m.box(WOOD if i % 2 else 'w#5e402a', x, 0, 5.62, 0.38, h, 0.1, b=0.02)
    for y in (0.7, 2.2): m.box('m#2a2a2e', 0, y, 5.7, 2.6, 0.14, 0.05)
    m.torus('m#8a7a50', 0.9, 1.4, 5.75, 0.13, 0.03, n=12, m=5, rx=math.pi / 2)
    for i in range(6): m.box(WOOD if i % 2 else 'w#5e402a', R.uniform(-0.1, 0.1), -0.05, 6.0 + i * 0.36, 3.6 - i * 0.1, 0.16, 0.33, b=0.02)
    # windows
    for a, y in ((1.05, 1.9), (-1.1, 2.0), (2.3, 2.2)):
        r = rad(a, y)
        with m(math.sin(a) * r, y, math.cos(a) * r, ry=a):
            m.cyl(DARK, 0, 0, -0.8, 0.85, 1.2, n=14, rx=math.pi / 2); m.cyl('e#f0a040', 0, 0, -0.5, 0.62, 0.95, n=14, rx=math.pi / 2)
            m.box(DARK, 0, -0.65, 0.47, 0.08, 1.3, 0.06, b=0); m.box(DARK, 0, -0.04, 0.47, 1.3, 0.08, 0.06, b=0)
    # crooked chimney
    m.tube('s#6e665c', [(-3, 4, -1.5), (-3.6, 7, -1.7), (-3.3, 9, -1.9), (-3.8, 10.5, -1.8)], lambda u: 0.8 - u * 0.25, n=10, lump=0.12)
    m.cyl('s#5e564c', -3.8, 10.4, -1.8, 0.75, 0.4, n=10)
    for i in range(10):
        a = R.uniform(0.6, 5.6); y = R.uniform(7, 10); r = rad(a, y); lx, lz = lean(y)
        m.ball('k#c8a070', math.sin(a) * r + lx, y, math.cos(a) * r + lz, 0.45, 0.1, 0.45, n=1)
    m.save()


def swampcypress():
    # Buttressed swamp cypress trunk; foliage is added in the set.
    m = Model('swampcypress', 45); R = m.rnd
    m.ao = lambda c, n: 0.6 + 0.4 * min(1, max(0, c.y / 4))
    def P(u, v):
        a = u * TAU; y = -1 + v * 17
        r = 0.55 + 0.5 * (1 - v) + 1.6 * math.exp(-max(y + 1, 0) / 2.2) + max(0, math.cos(a * 6)) ** 4 * 1.4 * math.exp(-max(y + 1, 0) / 2.5)
        r += 0.12 * nz(math.cos(a) * 2, y * 0.5, math.sin(a) * 2)
        return (math.sin(a) * r + 0.6 * math.sin(y * 0.25), y, math.cos(a) * r)
    m.grid('b#6a5e54', 36, 16, P, close_u=True, uv=lambda c: (math.atan2(c.x, c.z) * 1.5, c.y))
    for i in range(6):
        a = i * 1.05 + R.uniform(-0.3, 0.3); y = 8 + i * 1.4; L = R.uniform(4, 6.5); x0 = 0.6 * math.sin(y * 0.25)
        c, s = math.cos(a), math.sin(a)
        m.tube('b#6a5e54', [(x0, y, 0), (x0 + s * L * 0.5, y + 1.2, c * L * 0.5), (x0 + s * L, y + 1.8 + R.uniform(-0.5, 0.8), c * L)], lambda u: 0.4 * (1 - u) + 0.06, n=6, steps=6)
    for i in range(4):
        a = R.uniform(0, TAU); d = R.uniform(3, 5)
        m.lathe('b#6a5e54', math.sin(a) * d, -1, math.cos(a) * d, [(0.4, 0), (0.25, 1.0), (0.12, 1.6 + R.random() * 0.6), (0, 2.0)], n=7)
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


run({'swampcypress': swampcypress, 'stumphouse': stumphouse, 'outhouse': outhouse, 'ogrechair': ogrechair, 'ogrebed': ogrebed})
