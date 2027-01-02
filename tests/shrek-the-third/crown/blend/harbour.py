"""blender -b --python harbour.py -- [name ...]"""
import sys, os, math
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(__file__))
from kit import Model, run, arch, TAU
from mathutils import Vector, noise

HULL, DARK, TRIM, GOLD = 'w#7a5232', 'w#4a3020', 'w#9a7044', 'm#c89a40'


def galleon():
    # Bow toward +Z. Main deck at y = 0, waterline near y = -3. 26 m long, 8 m beam.
    # Stern deck (quarterdeck) at y = 1.6 from z = -13 to z = -7.
    m = Model('galleon', 12); L0, L1 = -13.0, 13.0

    def half(z):  # half beam
        t = (z - L0) / (L1 - L0)
        if t < 0.5: return 3.0 + 1.0 * math.sin(t / 0.5 * math.pi / 2)
        return max(0.05, 4.0 * math.cos((t - 0.5) / 0.5 * math.pi / 2) ** 0.8)

    def sheer(z):
        t = (z - L0) / (L1 - L0)
        return 1.1 + 1.5 * min(1, max(0, (0.3 - t) / 0.12)) + 1.3 * max(0, (t - 0.7) / 0.3) ** 1.5

    def keel(z):
        t = (z - L0) / (L1 - L0); return -5.0 + 4.5 * max(0, (t - 0.75) / 0.25) ** 2 + 1.5 * max(0, (0.1 - t) / 0.1)

    def sec(z, v):  # v 0 keel .. 1 rail ; returns (x, y)
        k, s, w = keel(z), sheer(z), half(z)
        a = v * math.pi / 2
        x = w * (math.sin(a) ** 0.55) * (1 - 0.08 * max(0, v - 0.8) / 0.2)
        return x, k + (s - k) * (1 - math.cos(a)) * 0.6 + (s - k) * v * 0.4

    m.group = 'hull'
    for side in (-1, 1):
        f = lambda u, v, side=side: (lambda z: (side * sec(z, v)[0], sec(z, v)[1], z))(L0 + u * (L1 - L0))
        m.grid(HULL, 40, 12, f if side > 0 else (lambda u, v, f=f: f(u, 1 - v)), thick=0.15, uv=lambda c: (c.y * 1.0, c.z * 0.5))
        for v, r, c in ((1.0, 0.16, DARK), (0.82, 0.1, GOLD), (0.7, 0.12, DARK), (0.55, 0.1, DARK)):
            m.tube(c, [(side * sec(z, v)[0] * 1.01, sec(z, v)[1], z) for z in [L0 + i * (L1 - L0) / 20 for i in range(21)]], r, n=6, steps=40)
        # gun ports and ribs
        for i in range(7):
            z = -6 + i * 2.1; x, y = sec(z, 0.76)
            m.box('f#1a120c', side * (x + 0.02), y - 0.3, z, 0.2, 0.6, 0.6, b=0.02); m.box(TRIM, side * (x + 0.05), y + 0.3, z, 0.2, 0.1, 0.8, b=0.01)
        for i in range(12):
            z = -12 + i * 2; x, y = sec(z, 0.9); x2, y2 = sec(z, 1.0)
            m.beam(DARK, (side * (x + 0.05), y, z), (side * (x2 + 0.05), y2 + 0.15, z), 0.22, 0.22)
    # transom
    pts = [(sec(L0, v / 10)[0], sec(L0, v / 10)[1]) for v in range(11)]
    outline = pts + [(-x, y) for x, y in pts[::-1]][0:-1]
    m.prism(HULL, outline, 0.3, z=L0 + 0.1, b=0.03)
    top = sheer(L0)
    m.prism(TRIM, [(-2.9, top - 1.6), (2.9, top - 1.6), (2.7, top + 0.1), (0, top + 0.3), (-2.7, top + 0.1)], 0.2, z=L0 - 0.1, b=0.04)
    m.tube(GOLD, [(-2.9, top - 1.6, L0 - 0.22), (2.9, top - 1.6, L0 - 0.22)], 0.07, n=6)
    m.tube(GOLD, [(-2.7, top + 0.1, L0 - 0.22), (0, top + 0.3, L0 - 0.22), (2.7, top + 0.1, L0 - 0.22)], 0.08, n=6)
    m.prism('w#2a4a9a', [(-0.5, top + 0.2), (0.5, top + 0.2), (0.45, top - 0.6), (0, top - 1.1), (-0.45, top - 0.6)], 0.12, z=L0 - 0.25, b=0.03)
    m.prism(GOLD, [(-0.25, top - 0.5), (0.25, top - 0.5), (0.3, top - 0.1), (0.12, top - 0.25), (0, top), (-0.12, top - 0.25), (-0.3, top - 0.1)], 0.06, z=L0 - 0.33, b=0)
    for s in (-1, 1):
        for i in range(3):
            cx = s * (1.0 + i * 0.65)
            m.tube(GOLD, [(cx + math.cos(a) * (0.28 - a * 0.03), top - 0.7 + math.sin(a) * (0.28 - a * 0.03), L0 - 0.22) for a in [k * 0.6 for k in range(12)]], 0.04, n=5, steps=20)
        for i in range(2):
            m.prism('e#e8a850', arch(0.7, 0.9, 4), 0.1, x=s * (0.7 + i * 1.2), y=top - 2.9, z=L0 - 0.05, b=0)
        for i in range(6): m.box(DARK, s * (0.2 + i * 0.5), top - 3.3, L0 - 0.15, 0.14, 0.4, 0.3, b=0.02)
        # stern lanterns
        m.cyl(DARK, s * 2.6, top, L0 + 0.2, 0.06, 0.8, n=6); m.cyl('E#ffb050', s * 2.6, top + 0.8, L0 + 0.2, 0.2, 0.5, r2=0.26, n=6, smooth=False); m.cyl('m#2a2a2e', s * 2.6, top + 1.3, L0 + 0.2, 0.32, 0.35, r2=0, n=6, smooth=False)
    m.box(DARK, 0, top - 1.75, L0 - 0.2, 6.2, 0.18, 0.5)
    m.box(DARK, 0, -3.5, L0 - 0.3, 0.25, 4.5, 0.9)
    # decks
    def deck(z0, z1, y, n=16):
        m.grid('w#a07a50', 4, n, lambda u, v: (lambda z: ((u - 0.5) * 2 * sec(z, 0.95)[0] * 0.97, y, z))(z1 - v * (z1 - z0)), uv=lambda c: (c.x, c.z))
    deck(-7.2, 12.5, 0.0); deck(L0, -7, 1.6, 6)
    m.box(DARK, 0, 0, -7.1, 7.4, 1.6, 0.25)
    m.prism(TRIM, arch(1.3, 1.5, 5), 0.1, z=-6.95)
    for s in (-1, 1):
        for i in range(6): m.box(TRIM, s * 2.4, i * 0.27, -5.6 - i * 0.27, 1.1, 0.27, 0.3, b=0.02)
        m.beam(DARK, (s * 0.6, 2.6, -7.1), (s * 1.8, 2.6, -7.1), 0.12)
        for i in range(5): m.cyl(TRIM, s * (0.6 + i * 0.3), 1.6, -7.1, 0.04, 1.0, n=6)
    # helm, hatch, capstan, cargo
    m.box(DARK, 0, 1.6, -9, 0.3, 1.0, 0.3)
    m.torus(TRIM, 0, 2.7, -9.2, 0.6, 0.05, n=20, m=6, rx=math.pi / 2)
    for i in range(8):
        a = i * TAU / 8; m.beam(TRIM, (0, 2.7, -9.2), (math.cos(a) * 0.8, 2.7 + math.sin(a) * 0.8, -9.2), 0.06, bev=0)
    m.box(DARK, 0, 0, -2.5, 2.6, 0.3, 2.4)
    for i in range(8): m.box(TRIM, -1.1 + i * 0.31, 0.3, -2.5, 0.08, 0.05, 2.2, b=0)
    m.lathe(DARK, 0, 0, 6.5, [(0.5, 0), (0.35, 0.4), (0.35, 0.7), (0.5, 0.8), (0.5, 1.0)], n=10)
    for (x, z) in ((2.6, 4), (2.7, 4.9), (-2.6, -3.5)): m.lathe('w#8a5a34', x, 0, z, [(0.3, 0), (0.38, 0.5), (0.3, 1.0)], n=12)
    m.box('w#9a7044', -2.5, 0, 5, 1, 1, 1, ry=0.3)
    # bowsprit and figurehead
    m.tube(DARK, [(0, 1.8, 11), (0, 4.2, 19)], lambda u: 0.3 - 0.18 * u, n=8, steps=4)
    m.ball(GOLD, 0, 0.6, 13.2, 0.4, 0.6, 0.6, n=2)
    # masts and yards
    masts = [(1.5, 24, 13), (8.5, 17, 9)]
    for (z, h, w) in masts:
        m.cyl(DARK, 0, 0, z, 0.4 if h > 20 else 0.3, h, r2=0.15, n=10)
        for k in range(1, 8): m.cyl('m#2a2a2e', 0, k * h / 9, z, (0.42 if h > 20 else 0.32) - k * 0.025, 0.15, n=10)
        m.lathe(TRIM, 0, h * 0.68, z, [(0.4, 0), (1.3, 0.5), (1.3, 1.3), (1.2, 1.3), (1.2, 0.6)], n=12)
        for (yy, ww) in ((h * 0.62, w), (h * 0.9, w * 0.65)):
            m.tube(DARK, [(-ww / 2, yy, z + 0.4), (0, yy, z + 0.45), (ww / 2, yy, z + 0.4)], lambda u: 0.1 + 0.1 * math.sin(u * math.pi), n=6, steps=6)
        for s in (-1, 1):
            for k in range(4):
                a = (s * (half(z - 1 - k * 0.7) + 0.1), sheer(z) , z - 0.5 - k * 0.7); b = (s * 0.9, h * 0.68 + 0.4, z)
                m.tube('c#3a2c20', [a, b], 0.035, n=4)
            for r in range(1, 14):
                t = r / 15
                p = lambda k: Vector((s * (half(z) + 0.1), sheer(z), z - 0.5 - k * 0.7)).lerp(Vector((s * 0.9, h * 0.68 + 0.4, z)), t)
                m.tube('c#3a2c20', [p(0), p(3)], 0.02, n=3, cap=False)
        m.prism('c#b02a2a', [(0, 0), (0, 1.0), (-2.6, 0.5)], 0.03, y=h - 1.1, z=z, ry=math.pi / 2, b=0)
    m.tube('c#3a2c20', [(0, 22, 1.5), (0, 16, 8.5)], 0.04, n=4); m.tube('c#3a2c20', [(0, 16, 8.5), (0, 4.2, 19)], 0.04, n=4); m.tube('c#3a2c20', [(0, 22, 1.5), (0, 3.5, -12.5)], 0.04, n=4)
    m.group = 'sails'
    for (z, h, w) in masts:
        for (yy, ww, drop) in ((h * 0.62, w, h * 0.42), (h * 0.9, w * 0.65, h * 0.24)):
            m.grid('c#ece2c8', 16, 12, lambda u, v, z=z, yy=yy, ww=ww, drop=drop: ((u - 0.5) * ww * (0.95 + 0.1 * v), yy - v * drop + 0.6 * math.sin(u * math.pi) * v * v, z + 0.6 + math.sin(u * math.pi) * math.sin(min(1, v * 0.8 + 0.1) * math.pi) * ww * 0.13), thick=0.05)
    # emblem on the mainsail
    m.group = 'furled'
    for (z, h, w) in masts:
        for (yy, ww) in ((h * 0.62, w), (h * 0.9, w * 0.65)):
            m.tube('c#e0d4b8', [(-ww * 0.45, yy - 0.25, z + 0.5), (0, yy - 0.35, z + 0.55), (ww * 0.45, yy - 0.25, z + 0.5)], lambda u: 0.15 + 0.25 * math.sin(u * math.pi), n=8, steps=10, lump=0.2)
    m.save()


def lighthouse():
    m = Model('lighthouse', 3)
    m.lathe('s#c8a888', 0, -3, 0, [(4.6, 0), (4.0, 3), (3.4, 5), (3.0, 9), (2.8, 13), (3.3, 13.6), (3.3, 14.2)], n=24, wob=0.03)
    m.lathe('p#b89878', 0, 9.6, 0, [(2.85, 0), (3.4, 0.8), (3.4, 1.6), (3.0, 1.6)], n=24, cap=False)
    for i in range(16):
        a = i * TAU / 16; m.box('p#b89878', math.sin(a) * 3.0, 9.4, math.cos(a) * 3.0, 0.35, 0.9, 0.5, ry=a)
    m.torus('w#6a4a30', 0, 12.2, 0, 3.2, 0.08, n=24, m=5)
    for i in range(16):
        a = i * TAU / 16; m.cyl('w#6a4a30', math.sin(a) * 3.2, 11.2, math.cos(a) * 3.2, 0.06, 1.0, n=5)
    for i in range(8):
        a = i * TAU / 8; m.cyl('w#5a3a24', math.sin(a) * 2.7, 11.2, math.cos(a) * 2.7, 0.14, 3.2, n=6)
    m.lathe('h#a8483a', 0, 14.2, 0, [(3.9, 0), (3.0, 0.5), (1.6, 1.6), (0.5, 2.8), (0, 3.6)], n=16)
    m.cyl(GOLD, 0, 17.6, 0, 0.06, 1.4, n=6); m.ball(GOLD, 0, 18.0, 0, 0.2, n=1)
    m.lathe('m#3a3430', 0, 11.2, 0, [(0.8, 0), (0.5, 0.6), (1.0, 1.2)], n=10); m.ball('E#ffb040', 0, 12.8, 0, 0.7, 0.8, 0.7, n=2)
    m.prism('w#5a3a24', arch(1.5, 2.6, 6), 0.6, z=3.75)
    m.tube('p#b89878', [(x, y, 4.0) for x, y in [arch(1.7, 2.7, 6)[0]] + arch(1.7, 2.7, 6)[:1:-1]], 0.18, n=6, steps=30)
    for (a, y) in ((1.2, 5), (3.5, 7), (5, 4)):
        with m(ry=a): m.prism('f#2a2020', arch(0.6, 1.1, 4), 0.4, y=y, z=3.25 - y * 0.06)
    m.save()


run({'galleon': galleon, 'lighthouse': lighthouse})
