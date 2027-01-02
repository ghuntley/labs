"""blender -b --python town.py -- [name ...]"""
import sys, os, math
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(__file__))
from kit import Model, run, arch, TAU
from mathutils import Vector

GOLD = 'm#d4a444'


def booth():
    # Puppet theatre. Faces +Z. Stage floor at y = 1.15, opening 1.4 wide x 1.3 tall at z = 0.65.
    m = Model('booth', 21); RED, RED2, WOOD = 'w#8a2a24', 'w#6a1e1c', 'w#5a3420'
    m.ao = lambda c, n: 0.8 + 0.2 * min(1, c.y / 1.5)
    m.box(RED, 0, 0.1, 0, 1.8, 1.05, 1.3, b=0.03)
    m.box(WOOD, 0, 0, 0, 1.9, 0.14, 1.4, b=0.03)
    for i in (-1, 1):
        m.box(GOLD, i * 0.42, 0.3, 0.655, 0.62, 0.62, 0.03, b=0.01); m.box(RED2, i * 0.42, 0.35, 0.665, 0.52, 0.52, 0.03, b=0.01)
        m.prism(GOLD, [(0, 0.16), (0.12, 0), (0, -0.16), (-0.12, 0)], 0.03, x=i * 0.42, y=0.61, z=0.69)
    m.box(WOOD, 0, 1.1, 0.1, 2.0, 0.08, 1.5, b=0.02)
    for i in (-1, 1):
        m.box(RED, i * 0.82, 1.15, 0, 0.2, 1.4, 1.3, b=0.02)
        m.lathe(GOLD, i * 0.82, 1.18, 0.7, [(0.08, 0), (0.05, 0.15), (0.08, 0.5), (0.05, 0.9), (0.06, 1.2), (0.09, 1.3)], n=10)
    m.box('c#2a2030', 0, 1.15, -0.6, 1.6, 1.4, 0.08)
    m.box(RED, 0, 2.45, 0, 2.0, 0.4, 1.45, b=0.03); m.box(GOLD, 0, 2.45, 0, 2.04, 0.05, 1.49, b=0.01); m.box(GOLD, 0, 2.82, 0, 2.1, 0.07, 1.55, b=0.01)
    for i in range(9): m.ball('c#b83a2a', -0.8 + i * 0.2, 2.45, 0.72, 0.11, 0.1, 0.04, n=1)
    m.prism(RED2, [(-1.0, 0), (1.0, 0), (0.6, 0.25), (0.25, 0.35), (0, 0.6), (-0.25, 0.35), (-0.6, 0.25)], 0.1, y=2.88, z=0.6, b=0.02)
    m.ball(GOLD, 0, 3.1, 0.67, 0.12, 0.12, 0.04, n=1); m.ball(GOLD, 0, 3.55, 0.6, 0.07, n=1)
    for i in (-1, 1): m.lathe(GOLD, i * 0.95, 2.88, 0.65, [(0.06, 0), (0.08, 0.08), (0.02, 0.2), (0, 0.35)], n=8)
    m.save()


def gate():
    # Town gate arch spanning 13 m, with flanking towers at x = ±9. Faces +Z.
    m = Model('gate', 22); ST, TR = 'lib_castle_stone', 'p#cbb898'
    m.jitter = 0.03
    W, Hh, D = 13, 9.5, 2.2
    # arch ring and spandrels
    inner = arch(11, 8.5, 10)
    right = [p for p in inner[2:] if p[0] >= -1e-6]
    for s in (-1, 1):
        pts = [(s * 5.5, 0), (s * 7.2, 0), (s * 7.2, 11.5), (0, 11.5)] + [(s * x, y) for x, y in reversed(right)]
        m.prism(ST, pts, D, b=0.04)
        for k in range(len(right) - 1):
            (x0, y0), (x1, y1) = right[k], right[k + 1]
            cx, cy = 0, 3.0
            o = lambda x, y, f: (s * (cx + (x - cx) * f), cy + (y - cy) * f)
            if k % 2 == 0: m.prism(TR, [o(x0, y0, 1), o(x1, y1, 1), o(x1, y1, 1.13), o(x0, y0, 1.13)], D + 0.3, b=0.03)
            else: m.prism(TR, [o(x0, y0, 1), o(x1, y1, 1), o(x1, y1, 1.1), o(x0, y0, 1.1)], D + 0.2, b=0.03)
        for z in (-1, 1):
            m.lathe(TR, s * 6.2, 0, z * 1.2, [(0.45, 0), (0.45, 0.5), (0.3, 0.7), (0.28, 4.6), (0.45, 5.0), (0.45, 5.3)], n=10)
        # tower
        x = s * 9.2
        m.lathe(ST, x, 0, 0, [(2.7, 0), (2.4, 2), (2.3, 12)], n=20)
        m.lathe(TR, x, 11.5, 0, [(2.3, 0), (2.8, 0.8), (2.8, 1.6), (2.4, 1.6)], n=20)
        for k in range(16):
            a = k / 16 * TAU; m.box(TR, x + math.sin(a) * 2.45, 11.2, math.cos(a) * 2.45, 0.35, 0.8, 0.5, ry=a, taper=(1, 1.6))
        m.lathe('h#8a4a3a', x, 13.1, 0, [(2.9, 0), (2.3, 1.0), (1.5, 2.8), (0.8, 4.8), (0.3, 6.5), (0, 7.6)], n=20)
        m.cyl(GOLD, x, 20.4, 0, 0.06, 1.6, n=6); m.ball(GOLD, x, 20.8, 0, 0.2, n=1)
        m.prism('c#a02a30', [(0, 0), (1.4, 0.3), (0, 0.6)], 0.03, x=x, y=21.3, b=0)
        for k in range(4):
            a = k * TAU / 4 + 0.4
            with m(x, 8, 0, ry=a):
                m.prism(TR, arch(1.1, 2.2, 6), 0.3, z=2.25); m.prism('f#2a2430', arch(0.7, 1.8, 6), 0.3, y=0.15, z=2.3)
        m.cyl(TR, x, 5.5, 0, 2.5, 0.3, n=20)
    m.box(TR, 0, 11.5, 0, 14.6, 0.5, D + 0.6, b=0.06)
    for k in range(11): m.box(ST, -6.5 + k * 1.3, 12, 0, 0.75, 0.9, D + 0.2, b=0.05)
    for z in (-1, 1):
        m.prism(GOLD, [(-0.8, 1.0), (0.8, 1.0), (0.8, 0.2), (0, -0.6), (-0.8, 0.2)], 0.2, y=9.9, z=z * 1.2, b=0.04)
        m.prism('w#8a1c28', [(-0.62, 0.85), (0.62, 0.85), (0.62, 0.25), (0, -0.4), (-0.62, 0.25)], 0.26, y=9.9, z=z * 1.2)
    m.save()


def castle():
    # The palace of Far Far Away, seen from town. Front faces +Z, about 90 m wide and 95 m tall.
    m = Model('castle', 23); ST, TR, RF, WN = 'p#d8ccbc', 'p#c4b6a4', 'h#7a4a58', 'f#3a3444'
    m.ao = lambda c, n: 0.72 + 0.28 * min(1, max(0, c.y / 40))
    def tower(x, z, r, h, sp=3.4, y=0):
        m.cyl(ST, x, y, z, r * 1.08, h, r2=r, n=14, cap=False)
        m.lathe(TR, x, y + h - r * 0.5, z, [(r, 0), (r * 1.2, r * 0.4), (r * 1.2, r * 0.7)], n=14)
        m.cyl(TR, x, y + h * 0.6, z, r * 1.1, r * 0.15, n=14)
        H = r * sp
        m.lathe(RF, x, y + h + r * 0.2, z, [(r * 1.3, 0), (r * 1.0, H * 0.12), (r * 0.68, H * 0.32), (r * 0.4, H * 0.56), (r * 0.16, H * 0.8), (0, H)], n=14)
        m.cyl(GOLD, x, y + h + H, z, 0.15, 3, n=5); m.ball(GOLD, x, y + h + H + 0.8, z, 0.45, n=0)
        for k in range(5):
            a = (k - 2) * 0.9
            for lv in (0.72, 0.4):
                if lv < 0.5 and k % 2: continue
                with m(x, y + h * lv, z, ry=a): m.prism(WN, arch(r * 0.35, r * 0.8, 3), 0.4, z=r * 1.0, b=0)
    def hall(x, z, w, h, d, roof=8):
        m.box(ST, x, 0, z, w, h, d, b=0.2)
        m.box(TR, x, h - 1, z, w + 1, 1.2, d + 1, b=0.1)
        m.prism(RF, [(-d / 2 - 0.6, 0), (d / 2 + 0.6, 0), (0, roof)], w + 0.6, x=x, y=h, z=z, ry=math.pi / 2, b=0)
        n = int(w / 4)
        for i in range(n):
            for lv in range(int((h - 6) / 8)):
                m.prism(WN, arch(1.6, 4.5, 3, True), 0.4, x=x - w / 2 + (i + 0.5) * w / n, y=5 + lv * 8, z=z + d / 2, b=0)
            if i % 2 == 0: m.box(TR, x - w / 2 + i * w / n, 0, z + d / 2 + 0.4, 0.8, h - 1, 1.2, b=0, taper=(1, 0.4))
    hall(0, 0, 50, 24, 18, 10); hall(0, -14, 26, 44, 18, 12); hall(-32, -6, 18, 18, 14, 7); hall(32, -6, 18, 18, 14, 7)
    m.box(ST, 0, 0, 10, 16, 30, 6, b=0.2); m.prism(ST, [(-8, 0), (8, 0), (0, 10)], 6, y=30, z=10, b=0.1)
    m.prism(RF, [(-3.6, 0), (3.6, 0), (0, 0.1)], 1, y=0) if False else None
    for s in (-1, 1): m.beam(RF, (s * 8.6, 29.8, 10), (0, 40.4, 10), 0.8, 7, bev=0)
    m.prism(TR, arch(9, 15, 6, True), 0.8, y=0, z=13); m.prism('w#4a2a1a', arch(7, 13, 6, True), 1.0, y=0, z=13.1)
    m.cyl(TR, 0, 23, 12.8, 3.6, 0.6, n=16, rx=math.pi / 2); m.cyl('g#6a5a9a', 0, 23, 13.0, 3.0, 0.6, n=16, rx=math.pi / 2)
    for s in (-1, 1):
        tower(s * 9, 12, 3, 36); tower(s * 25, 8, 5, 38); tower(s * 13, -8, 4.5, 56); tower(s * 41, 0, 3.6, 28); tower(s * 18, -20, 3.5, 50)
        tower(s * 6, -6, 2.2, 20, y=40); tower(s * 27.5, 12, 1.6, 10, y=30)
    tower(0, -14, 6, 66, 4.2); tower(4, -4, 2.5, 24, y=42); tower(-5, -22, 3, 60)
    m.save()


def fountain():
    m = Model('fountain', 24); ST = 'p#cfc6b8'
    m.lathe(ST, 0, 0, 0, [(4.2, 0), (4.2, 0.2), (3.8, 0.25), (3.7, 0.7), (3.9, 0.8), (3.9, 0.95), (3.5, 0.95), (3.4, 0.3), (0, 0.3)], n=32, cap=False)
    m.lathe(ST, 0, 0.3, 0, [(0.9, 0), (0.6, 0.4), (0.4, 1.2), (0.6, 1.6), (1.9, 2.1), (2.0, 2.3), (1.8, 2.3), (0.5, 2.1), (0.35, 2.4), (0.25, 3.0), (1.0, 3.4), (1.05, 3.55), (0.9, 3.55), (0.2, 3.45), (0.15, 3.9), (0.3, 4.1), (0, 4.6)], n=24)
    m.cyl('g#4a6a78', 0, 0.75, 0, 3.45, 0.02, n=32); m.cyl('g#4a6a78', 0, 2.52, 0, 1.75, 0.02, n=24); m.cyl('g#4a6a78', 0, 3.8, 0, 0.9, 0.02, n=16)
    for k in range(8):
        a = k / 8 * TAU; m.ball(ST, math.sin(a) * 3.75, 0.5, math.cos(a) * 3.75, 0.25, 0.2, 0.25, n=1)
    m.save()


run({'booth': booth, 'gate': gate, 'castle': castle, 'fountain': fountain})
