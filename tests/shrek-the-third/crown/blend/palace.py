"""blender -b --python palace.py -- [name ...]"""
import sys, os, math
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(__file__))
from kit import Model, run, arch, TAU, spline
from mathutils import Vector

GOLD, WOOD, DARK = 'm#d4a444', 'w#6a3a22', 'w#4a2616'


def royalbed():
    # Four-poster. Head at -Z. Mattress top at y = 0.75, 3.0 wide, 3.2 long.
    m = Model('royalbed', 4); W, L = 3.0, 3.2
    m.box(WOOD, 0, 0.15, 0, W + 0.1, 0.35, L + 0.1, b=0.04)
    m.box('c#e8e0f0', 0, 0.5, 0, W - 0.05, 0.25, L - 0.1, b=0.08, seg=2)
    # gold quilt with soft folds, hanging over the sides
    def quilt(u, v):
        x = (u - 0.5) * (W + 0.9); z = -0.55 + v * (L / 2 + 0.55 + 0.45)
        ox = max(0, abs(x) - W / 2); oz = max(0, z - L / 2); o = max(ox, oz)
        X = math.copysign(min(abs(x), W / 2) + min(ox, 0.08) + ox * 0.12, x); Z = min(z, L / 2) + min(oz, 0.08) + oz * 0.12
        y = 0.8 - o * 1.1 + 0.025 * math.sin(x * 7 + z * 3) * math.cos(z * 6) + 0.04 * math.sin(x * 2.3 + z)
        return (X, y, Z)
    m.grid('d#d8a83a', 40, 36, lambda u, v: quilt(u, 1 - v), thick=0.03)
    m.grid('c#f0eaf4', 20, 4, lambda u, v: ((u - 0.5) * W, 0.83 + 0.04 * math.sin(v * 3.14), -0.45 - v * 0.3), thick=0.03)
    for s in (-1, 1):
        m.ball('c#f2eef6', s * 0.7, 0.9, -1.2, 0.55, 0.16, 0.3, n=2, rot=(0.25, 0, 0))
        m.ball('c#c8a0d0', s * 0.7, 1.0, -1.42, 0.5, 0.22, 0.14, n=2, rot=(-0.3, 0, 0))
    # headboard and footboard
    hb = [(-W / 2, 0), (W / 2, 0), (W / 2, 1.7)] + [(W / 2 * math.cos(a), 1.7 + 0.7 * math.sin(a) + 0.12 * math.sin(a * 5)) for a in [i * math.pi / 20 for i in range(1, 20)]] + [(-W / 2, 1.7)]
    m.prism(WOOD, hb, 0.14, z=-L / 2 - 0.05, b=0.03)
    m.prism('d#b88a3a', [(x * 0.85, 0.6 + y * 0.7) for x, y in hb], 0.1, z=-L / 2 + 0.03, b=0.03)
    m.tube(GOLD, [(x, y, -L / 2 + 0.03) for x, y in hb[2:]], 0.04, n=6, steps=60)
    m.ball(GOLD, 0, 2.55, -L / 2 - 0.05, 0.25, 0.2, 0.08); 
    for s in (-1, 1): m.tube(GOLD, [(0, 2.5, -1.6), (s * 0.5, 2.6, -1.6), (s * 0.7, 2.4, -1.6), (s * 0.55, 2.3, -1.6)], 0.035, n=6)
    fb = [(-W / 2, 0), (W / 2, 0), (W / 2, 1.0)] + [(W / 2 * math.cos(a), 1.0 + 0.25 * math.sin(a)) for a in [i * math.pi / 12 for i in range(1, 12)]] + [(-W / 2, 1.0)]
    m.prism(WOOD, fb, 0.12, z=L / 2 + 0.12, b=0.03)
    m.prism('d#b88a3a', [(x * 0.85, 0.25 + y * 0.65) for x, y in fb], 0.06, z=L / 2 + 0.19, b=0.02)
    m.tube(GOLD, [(x, y, L / 2 + 0.19) for x, y in fb[2:]], 0.035, n=6, steps=40)
    # posts and canopy
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * (W / 2 + 0.1), sz * (L / 2 + 0.1)
            m.lathe(WOOD, x, 0, z, [(0.12, 0), (0.12, 0.5), (0.08, 0.6), (0.11, 0.8), (0.07, 1.0), (0.09, 1.6), (0.06, 2.6), (0.08, 3.3), (0.1, 3.5)], n=12)
            m.lathe(GOLD, x, 3.8, z, [(0.1, 0), (0.13, 0.1), (0.05, 0.25), (0, 0.45)], n=10)
            if sz > 0: continue
            # tied-back curtain
            m.grid('c#d8cce8', 16, 14, lambda u, v, x=x, z=z, sx=sx: (x - sx * 0.12 + (u - 0.5) * (0.25 + 0.6 * abs(v - 0.4) ** 1.3 * 1.6) , 0.05 + v * 3.5, z + 0.06 * math.sin(u * 25) - (0.1 if z > 0 else -0.1)), thick=0.02)
            m.torus(GOLD, x - sx * 0.12, 1.45, z + (-0.1 if z > 0 else 0.1), 0.16, 0.03, n=12, m=6)
    m.box(WOOD, 0, 3.5, 0, W + 0.4, 0.3, L + 0.4, b=0.04)
    m.box(GOLD, 0, 3.62, 0, W + 0.46, 0.06, L + 0.46, b=0.01)
    for side in range(4):
        with m(ry=side * math.pi / 2):
            ln, dp = (W + 0.4, L / 2 + 0.22) if side % 2 == 0 else (L + 0.4, W / 2 + 0.22)
            m.grid('c#c8b8e0', 48, 6, lambda u, v: ((u - 0.5) * ln, 3.55 - v * (0.25 + 0.3 * abs(math.sin(u * math.pi * 4))), dp + 0.03 + 0.04 * math.sin(v * 3) * abs(math.sin(u * math.pi * 4))), thick=0.02)
    m.save()


def bombe():
    # Bulging rococo chest of drawers, 1.8 wide.
    m = Model('bombe', 6)
    def prof(v): return 1 + 0.1 * math.sin(v * math.pi) - 0.04 * v
    def body(u, v):
        a = u * TAU; c, s = math.cos(a), math.sin(a); k = prof(v)
        sq = lambda t: math.copysign(abs(t) ** 0.35, t)
        return (sq(s) * 0.85 * k, 0.25 + v * 0.85, sq(c) * 0.36 * k)
    m.grid(WOOD, 40, 10, body, close_u=True)
    m.box('p#e8e0d8', 0, 1.1, 0, 1.75, 0.06, 0.78, b=0.02)
    for i in range(3):
        y = 0.3 + i * 0.27; k = prof((y + 0.1 - 0.25) / 0.85)
        m.box('w#7a4428', 0, y, 0.36 * k - 0.02, 1.3, 0.22, 0.08, b=0.02)
        for s in (-1, 1): m.torus(GOLD, s * 0.38, y + 0.11, 0.36 * k + 0.04, 0.05, 0.012, n=10, m=4, rx=math.pi / 2)
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.tube(WOOD, [(sx * 0.7, 0.3, sz * 0.25), (sx * 0.78, 0.15, sz * 0.28), (sx * 0.74, 0, sz * 0.27)], lambda u: 0.07 - 0.03 * u, n=8)
            m.ball(GOLD, sx * 0.74, 0.03, sz * 0.27, 0.05, n=1)
    m.tube(GOLD, [(-0.6, 0.27, 0.36), (0, 0.2, 0.4), (0.6, 0.27, 0.36)], 0.025, n=6)
    m.save()


def frogstatue():
    # Monument to King Harold: a crowned frog with a sceptre on a rock. Faces +Z, about 6 m tall.
    m = Model('frogstatue', 8); ST = 'p#b8b4ac'; ST2 = 'p#a8a49c'
    m.ao = lambda c, n: 0.75 + 0.25 * max(0, min(1, n.y * 0.5 + 0.6))
    m.lathe(ST2, 0, 0, 0, [(2.6, 0), (2.6, 0.4), (2.3, 0.5), (2.3, 1.3), (2.5, 1.4), (2.5, 1.6)], n=8, smooth=False)
    m.ball('r#a09c94', 0, 1.9, 0, 2.0, 0.9, 1.8, n=3, lump=0.18)
    y = 2.3
    m.meta(ST, [(0, y + 1.3, 0, 1.0, 1.0, 1.15, 0.9), (0, y + 1.0, 0.35, 0.85), (0, y + 2.6, 0.15, 0.8, 1.35, 0.8, 1.05), (0, y + 2.45, 0.7, 0.55, 1.3, 0.6, 1.0),
                (0.6, y + 3.05, 0.35, 0.36), (-0.6, y + 3.05, 0.35, 0.36),
                ('cap', (0.8, y + 0.7, 0.1), (1.3, y + 0.9, 0.9), 0.42), ('cap', (-0.8, y + 0.7, 0.1), (-1.3, y + 0.9, 0.9), 0.42),
                ('cap', (1.3, y + 0.9, 0.9), (1.0, y + 0.2, 0.6), 0.28), ('cap', (-1.3, y + 0.9, 0.9), (-1.0, y + 0.2, 0.6), 0.28),
                ('cap', (-0.85, y + 1.9, 0.2), (-1.35, y + 1.5, 0.8), 0.22), ('cap', (-1.35, y + 1.5, 0.8), (-1.5, y + 1.9, 1.1), 0.2),
                ('cap', (0.85, y + 1.9, 0.2), (1.1, y + 1.3, 0.7), 0.22), ('cap', (1.1, y + 1.3, 0.7), (0.6, y + 1.2, 1.05), 0.2)], res=0.09, dec=0.5)
    for s in (-1, 1):
        m.ball(ST2, s * 0.62, y + 3.1, 0.62, 0.2, 0.2, 0.12, n=2)
        m.ball(ST, s * 1.05, y + 0.15, 1.0, 0.4, 0.12, 0.6, n=2)
        for k in (-1, 0, 1): m.ball(ST, s * 1.05 + k * 0.25, y + 0.15, 1.55, 0.12, n=1)
    m.tube(ST2, [(-0.9, y + 2.45, 0.75), (-0.5, y + 2.35, 1.15), (0, y + 2.33, 1.27), (0.5, y + 2.35, 1.15), (0.9, y + 2.45, 0.75)], 0.05, n=6)
    # crown, cape, sceptre
    m.lathe(ST2, 0, y + 3.15, 0.05, [(0.42, 0), (0.5, 0.35), (0.44, 0.35), (0.38, 0.05)], n=16, cap=False)
    for i in range(7):
        a = i / 7 * TAU; m.cyl(ST2, math.sin(a) * 0.47, y + 3.48, 0.05 + math.cos(a) * 0.47, 0.1, 0.3, r2=0, n=6); m.ball(ST2, math.sin(a) * 0.47, y + 3.8, 0.05 + math.cos(a) * 0.47, 0.06, n=1)
    m.grid(ST2, 24, 12, lambda u, v: (math.sin((u - 0.5) * 3.4) * (0.9 + v * 0.9), y + 2.1 - v * 2.0, -math.cos((u - 0.5) * 3.4) * (0.75 + v * 0.8) - 0.1 + 0.08 * math.sin(u * 40) * v), thick=0.08)
    m.cyl(ST2, -1.5, y + 0.2, 1.1, 0.07, 3.6, n=8)
    m.lathe(ST2, -1.5, y + 3.7, 1.1, [(0.08, 0), (0.25, 0.2), (0.28, 0.4), (0.15, 0.6), (0, 0.9)], n=10)
    m.save()


def throne():
    m = Model('throne', 9)
    m.box(GOLD, 0, 0, 0, 1.3, 0.45, 1.0, b=0.05)
    m.box('c#9a1a2a', 0, 0.45, 0.05, 1.05, 0.16, 0.9, b=0.06, seg=2)
    back = arch(1.3, 2.9, 8, True)
    m.prism(GOLD, back, 0.16, z=-0.48, b=0.04)
    m.prism('c#9a1a2a', arch(1.0, 2.0, 8, True), 0.1, y=0.6, z=-0.38, b=0.04)
    for i in range(4):
        for j in range(3): m.ball(GOLD, (j - 1) * 0.28 + (i % 2) * 0.0, 0.9 + i * 0.3, -0.32, 0.03, n=0)
    for s in (-1, 1):
        m.tube(GOLD, [(s * 0.62, 0.9, -0.45), (s * 0.66, 0.85, 0.1), (s * 0.66, 0.9, 0.45), (s * 0.64, 0.75, 0.55), (s * 0.62, 0.7, 0.42)], 0.07, n=8)
        m.lathe(GOLD, s * 0.6, 0.4, 0.4, [(0.07, 0), (0.05, 0.2), (0.08, 0.3), (0.05, 0.45)], n=8)
        m.lathe(GOLD, s * 0.68, 0, -0.48, [(0.08, 0), (0.06, 1.9), (0.11, 2.0), (0.04, 2.15), (0, 2.4)], n=8)
    m.lathe(GOLD, 0, 2.85, -0.48, [(0.15, 0), (0.22, 0.2), (0.1, 0.3), (0, 0.5)], n=8)
    m.save()


run({'royalbed': royalbed, 'bombe': bombe, 'frogstatue': frogstatue, 'throne': throne})
