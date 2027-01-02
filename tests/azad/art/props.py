"""Furniture of the game halls, the drones and the cinderbuds, modelled in Blender.
  blender -b --python props.py -- [preview.png]"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
from bl import *

GOLD = S(0xd4a650, 0.3, 1); BRASS = S(0xa87c40, 0.38, 1); IRON = S(0x34363c, 0.45, 0.9); BLACK = S(0x18181c, 0.35, 0.6)
WOOD = S(0x5a3824, 0.45); WOOD2 = S(0x7a5234, 0.5); MARBLE = S(0xe4ded2, 0.3); STONE = S(0x8a8680, 0.85); STONE2 = S(0x6e6a66, 0.9)
VELVET = S(0xffffff, 0.85, tint=1); CLOTHW = S(0xe8e0d0, 0.9); LAMP = S(0xffd8a0, 0.3, glow=1); COOL = S(0xa8d0ff, 0.3, glow=1)
GLOW = S(0xffffff, 0.3, tint=1, glow=1); WHITE = S(0xf0f0ee, 0.25, 0.2)

P = {}
def prop(ao=0.6, ground=True):
    def w(fn): P[fn.__name__] = (fn, ao, ground); return fn
    return w


@prop()
def stool(m):
    """The high stoolseat from which players overlook the board."""
    m.around(4, lambda i: m.curve([(0, 0, 0.42), (0, 0.6, 0.26), (0, 1.25, 0.2)], 0.03, 0.035, WOOD, seg=8, n=4), 45)
    m.torus((0, 0.5, 0), 0.29, 0.018, BRASS, seg=20, k=5)
    m.lathe([(0.24, 1.22), (0.3, 1.26), (0.3, 1.3)], WOOD, seg=20)
    m.lathe([(0.29, 1.3), (0.31, 1.35), (0.27, 1.4), (0, 1.41)], VELVET, seg=20, sm=70)
    m.torus((0, 1.72, 0), 0.3, 0.035, VELVET, seg=14, k=6, arc=160, a0=190, flat=3)
    for a in (200, 270, 340):
        r = math.radians(a); m.rod((math.cos(r) * 0.26, 1.3, math.sin(r) * 0.26), (math.cos(r) * 0.3, 1.7, math.sin(r) * 0.3), 0.02, BRASS, seg=6)
    m.box((0, 0.75, 0.36), (0.4, 0.04, 0.16), WOOD2)


@prop()
def lectern(m):
    """The Adjudicator's stand."""
    m.lathe([(0.45, 0), (0.45, 0.1), (0.3, 0.18), (0.16, 0.3), (0.12, 1.0), (0.25, 1.1)], WOOD, seg=8, sm=25)
    m.torus((0, 0.6, 0), 0.15, 0.025, GOLD, seg=12, k=5)
    with m.at((0, 1.18, 0), rx=18):
        m.box((0, 0, 0), (0.8, 0.06, 0.55), WOOD2, bev=0.015)
        m.box((0, 0.035, 0), (0.7, 0.01, 0.45), VELVET, bev=0)
        for i in range(3): m.box((-0.2 + i * 0.2, 0.05, 0), (0.12, 0.02, 0.17), S(0xe8dcc0, 0.6), bev=0)
    m.gem((0, 0.85, 0.16), 0.06, 0.1, GOLD, 4)


@prop(ao=1.5)
def column(m):
    """Fluted marble column, 9 m."""
    m.box((0, 0.25, 0), (1.5, 0.5, 1.5), MARBLE, bev=0.04)
    m.lathe([(0.7, 0.5), (0.72, 0.6), (0.6, 0.72), (0.64, 0.8), (0.55, 0.9)], MARBLE, seg=24)
    m.lathe([(0.55, 0.9), (0.54, 4), (0.47, 8)], MARBLE, seg=48, lobes=16, amp=0.05, sm=80)
    for y in (2.5, 6.5): m.torus((0, y, 0), 0.55 - (y - 2.5) * 0.012, 0.04, GOLD, seg=24, k=5)
    m.lathe([(0.47, 8), (0.52, 8.1), (0.55, 8.3), (0.78, 8.65), (0.8, 8.7)], GOLD, seg=24, lobes=8, amp=0.06)
    m.box((0, 8.85, 0), (1.7, 0.3, 1.7), MARBLE, bev=0.04)


@prop(ao=1.5)
def pillar(m):
    """Clustered castle pier, 10 m."""
    m.lathe([(1.0, 0), (1.0, 0.6), (0.8, 0.9)], STONE2, seg=8, sm=20)
    m.lathe([(0.6, 0.9), (0.6, 9.2)], STONE, seg=8, sm=20)
    m.around(4, lambda i: m.rod((0.6, 0.9, 0), (0.6, 9.2, 0), 0.2, STONE, seg=10), 45)
    for y in (3.5, 6.5): m.lathe([(0.86, y), (0.86, y + 0.15)], STONE2, seg=8, sm=20, a0=22.5)
    m.lathe([(0.8, 9.2), (1.05, 9.7), (1.05, 10)], STONE2, seg=8, sm=20)


@prop(ao=0.5, ground=False)
def chandelier(m):
    m.rod((0, 0, 0), (0, 4, 0), 0.03, BRASS, seg=6)
    m.lathe([(0, -1.6), (0.15, -1.3), (0.25, -1.0), (0.1, -0.6), (0.18, -0.3), (0.05, 0)], GOLD, seg=12)
    for R, y, n in ((1.5, -1.1, 12), (0.95, -0.5, 8)):
        m.torus((0, y, 0), R, 0.04, GOLD, seg=32, k=5)
        def arm(i, R=R, y=y):
            m.curve([(0, y - 0.1, 0.1), (0, y - 0.35, R * 0.6), (0, y, R)], 0.025, 0.02, GOLD, seg=4, n=3)
            m.rod((0, y, R), (0, y + 0.25, R), 0.035, CLOTHW, seg=6); m.gem((0, y + 0.33, R), 0.04, 0.08, LAMP, 5)
            m.gem((0, y - 0.2, R), 0.04, 0.12, S(0xdde8ff, 0.1, 0.5, glow=0.2), 4)
        m.around(n, arm)


@prop(ao=0.5, ground=False)
def horn(m):
    """Black horn of the screening gear that hangs over the board."""
    m.rod((0, 0, 0), (0, 6, 0), 0.05, IRON, seg=6)
    m.box((0, -0.3, 0), (0.9, 0.7, 0.9), BLACK, bev=0.08)
    outer = [(0.25 + 1.5 * (t / 10) ** 2.6, -0.6 - 2.6 * t / 10) for t in range(11)]
    inner = [(r - 0.07, y) for r, y in outer]
    m.lathe(outer[::-1] + inner, BLACK, seg=28, sm=70, mats=[BLACK] * 11 + [S(0x0c0c0e, 0.6, 0.3)] * 10)
    m.torus((0, -3.2, 0), 1.75, 0.05, IRON, seg=32, k=6)
    for k in (3, 5, 7): m.torus((0, outer[k][1], 0), outer[k][0] + 0.02, 0.04, IRON, seg=24, k=5)
    m.around(6, lambda i: m.box((0, -0.3, 0.46), (0.08, 0.4, 0.04), S(0xff4030, 0.3, glow=1), bev=0))


@prop()
def bench(m):
    """A 4 m run of tiered seating."""
    m.box((0, 0.42, 0), (4, 0.08, 0.5), WOOD2, bev=0.015)
    m.box((0, 0.48, 0), (3.9, 0.06, 0.44), VELVET, bev=0.02)
    m.box((0, 0.8, -0.26), (4, 0.5, 0.06), WOOD, bev=0.015, rx=-8)
    for x in (-1.8, 0, 1.8): m.box((x, 0.2, 0), (0.08, 0.4, 0.44), WOOD, bev=0.01)


@prop(ao=0.3)
def spectator(m):
    """Seated onlooker for distant galleries."""
    skin = S(0xd8cfc8, 0.6); dark = S(0x2a2624, 0.8)
    m.lathe([(0.2, 0.5), (0.19, 0.75), (0.22, 1.0), (0.17, 1.1), (0.06, 1.15)], VELVET, seg=8, sz=0.65, sm=80)
    m.ball((0, 1.27, 0.02), 0.12, skin, 7, sc=(1.05, 1.1, 0.9), rings=4)
    m.ball((0, 1.32, -0.01), 0.125, dark, 7, sc=(1.08, 0.8, 0.95), rings=3)
    for sg in (1, -1):
        m.tube([(sg * 0.1, 0.58, 0), (sg * 0.11, 0.58, 0.4), (sg * 0.11, 0.05, 0.45)], [0.09, 0.07, 0.05], dark, seg=4, caps=False)
        m.tube([(sg * 0.22, 1.05, 0), (sg * 0.25, 0.8, 0.08), (sg * 0.14, 0.68, 0.3)], [0.06, 0.05, 0.04], VELVET, seg=4, caps=False)


@prop(ao=0.3)
def stander(m):
    skin = S(0xd8cfc8, 0.6); dark = S(0x2a2624, 0.8)
    m.lathe([(0.26, 0.05), (0.2, 0.8), (0.22, 1.3), (0.17, 1.42), (0.06, 1.47)], VELVET, seg=8, sz=0.7, sm=80)
    m.ball((0, 1.58, 0), 0.12, skin, 8, sc=(1.05, 1.1, 0.9)); m.ball((0, 1.63, -0.03), 0.125, dark, 8, sc=(1.08, 0.8, 0.95))
    for sg in (1, -1): m.tube([(sg * 0.22, 1.36, 0), (sg * 0.27, 1.05, 0.02), (sg * 0.24, 0.8, 0.08)], [0.06, 0.05, 0.04], VELVET, seg=4, caps=False)


@prop(ao=0.4, ground=False)
def banner(m):
    m.rod((-0.9, 0, 0), (0.9, 0, 0), 0.04, GOLD, seg=6)
    for sg in (1, -1): m.ball((sg * 0.95, 0, 0), 0.08, GOLD, 8)
    rows = []
    for i in range(9):
        y = -i * 0.6; w = 0.8 if i < 8 else 0.02
        rows.append([(x * w, y, 0.06 * math.sin(x * 5 + i * 0.7)) for x in (-1, -0.5, 0, 0.5, 1)] + [(x * w, y, 0.06 * math.sin(x * 5 + i * 0.7) - 0.02) for x in (1, 0.5, 0, -0.5, -1)])
    m.skin(rows, VELVET, sm=80)
    with m.at((0, -1.6, 0.1), rx=90): m.torus((0, 0, 0), 0.42, 0.05, GOLD, seg=20, k=4)
    m.plate([(0, -1.25), (0.2, -1.6), (0, -1.95), (-0.2, -1.6)], 0.04, GOLD, z=0.1)
    m.box((0, -0.4, 0.07), (1.6, 0.08, 0.03), GOLD, bev=0)


@prop()
def brazier(m):
    m.around(3, lambda i: m.curve([(0, 0, 0.5), (0, 0.5, 0.25), (0, 1.1, 0.3)], 0.04, 0.04, IRON, seg=6, n=3))
    m.lathe([(0.1, 0.95), (0.4, 1.05), (0.6, 1.3), (0.62, 1.36), (0.55, 1.36), (0.3, 1.2), (0, 1.18)], BRASS, seg=18)
    m.ball((0, 1.25, 0), 0.45, S(0xff7020, 0.5, glow=1), 10, sc=(1, 0.3, 1))
    m.mark('fire', (0, 1.4, 0))


@prop()
def lamp(m):
    m.lathe([(0.3, 0), (0.28, 0.08), (0.08, 0.2), (0.05, 2.6), (0.1, 2.7)], IRON, seg=10)
    m.ball((0, 2.95, 0), 0.26, LAMP, 14)
    m.torus((0, 2.95, 0), 0.3, 0.02, BRASS, seg=18, k=4)
    m.lathe([(0.2, 3.15), (0, 3.35)], BRASS, seg=10)


@prop(ao=0.3, ground=False)
def sconce(m):
    m.box((0, 0, 0.03), (0.2, 0.5, 0.06), IRON)
    m.curve([(0, -0.1, 0.05), (0, -0.15, 0.3), (0, 0.05, 0.4)], 0.025, 0.025, IRON, seg=5, n=3)
    m.lathe([(0.04, 0.05), (0.14, 0.2), (0.12, 0.22)], BRASS, (0, 0, 0.4), seg=10)
    m.gem((0, 0.36, 0.4), 0.08, 0.16, LAMP, 6)


@prop()
def candles(m):
    """Gilded scaffold of entrants' candles."""
    for k in range(6):
        y, z = 0.6 + k * 0.55, -k * 0.3
        m.box((0, y, z), (5, 0.05, 0.3), GOLD, bev=0.01)
        for i in range(16):
            x = -2.35 + i * 0.313; h = 0.18 + 0.1 * m.rng.random()
            m.rod((x, y, z), (x, y + h, z), 0.03, CLOTHW, seg=5); m.gem((x, y + h + 0.06, z), 0.025, 0.06, LAMP, 4)
    for x in (-2.5, 0, 2.5):
        m.rod((x, 0, 0.1), (x, 3.6, -1.6), 0.04, GOLD, seg=6); m.rod((x, 0, -1.6), (x, 3.8, -1.6), 0.04, GOLD, seg=6)
        m.gem((x, 3.95, -1.6), 0.08, 0.18, GOLD, 4)


@prop(ao=0.1, ground=False)
def drone(m):
    """Flere-Imsaho in its clumsy disguise."""
    g, b = S(0x77736c, 0.5, 0.6), S(0x6a5444, 0.55, 0.4)
    m.box((0, 0, 0), (0.5, 0.26, 0.36), g, bev=0.05)
    m.box((0, 0, 0.18), (0.4, 0.18, 0.06), b, bev=0.025)
    m.box((0, 0.02, 0.215), (0.22, 0.04, 0.02), GLOW, bev=0)
    for sg in (1, -1):
        with m.at((sg * 0.27, 0, 0), rz=90): m.lathe([(0.09, -0.03), (0.1, 0), (0.09, 0.03)], IRON, seg=12)
        for k in range(4): m.box((sg * 0.12, 0.135, -0.1 + k * 0.06), (0.14, 0.015, 0.025), IRON, bev=0)
    m.rod((0.15, 0.12, -0.1), (0.2, 0.3, -0.14), 0.008, IRON, seg=4); m.ball((0.2, 0.3, -0.14), 0.018, GLOW, 6)
    for x in (-0.17, 0.17):
        for y in (-0.06, 0.06): m.ball((x, y, 0.212), 0.012, BRASS, 5)


@prop(ao=0.05, ground=False)
def disc(m):
    """Flere-Imsaho unmasked."""
    m.lathe([(0, -0.03), (0.1, -0.028), (0.14, -0.01), (0.14, 0.01), (0.1, 0.028), (0, 0.035)], WHITE, seg=28, sm=70)
    m.torus((0, 0, 0), 0.145, 0.008, GLOW, seg=28, k=4)
    m.torus((0, 0.03, 0), 0.07, 0.006, S(0x9aa0a8, 0.3, 1), seg=20, k=4)


@prop(ao=0.15, ground=False)
def remote(m):
    """The ship's skeletal remote drone."""
    e = 0.25; fr = S(0x8a9098, 0.35, 1)
    for a in (-e, e):
        for b in (-e, e):
            m.rod((a, b, -e), (a, b, e), 0.012, fr, seg=5); m.rod((a, -e, b), (a, e, b), 0.012, fr, seg=5); m.rod((-e, a, b), (e, a, b), 0.012, fr, seg=5)
    for i in range(14):
        r = m.rng; m.box((r.uniform(-.15, .15), r.uniform(-.15, .15), r.uniform(-.15, .15)), (r.uniform(.05, .16), r.uniform(.04, .14), r.uniform(.05, .16)), (IRON, fr, BRASS, S(0x30363e, 0.5, 0.5))[i % 4], bev=0.008)
    m.ball((0, 0, 0.2), 0.06, COOL, 10)


@prop(ao=4)
def cinderbud(m):
    """A cinderbud tree, 40 m, with its armoured foot and heavy crown."""
    bark, arm, y1, y2, pod = S(0x9a7a52, 0.85), S(0x4a3a30, 0.8), S(0xd8b030, 0.7), S(0xc08a20, 0.7), S(0xb8642a, 0.5)
    m.lathe([(4.5, 0), (3.2, 3), (2.2, 7), (1.9, 9)], arm, seg=10, lobes=5, amp=0.12, sm=40)
    m.curve([(0, 8, 0), (0.8, 18, 0.3), (-0.5, 28, 0), (0, 34, 0)], 1.9, 1.1, bark, seg=9, n=4)
    for i in range(7):
        a = i * 137.5; L = 10 + (i % 3) * 2; y = 31 + (i % 4) * 1.2
        with m.at(ry=a): m.leaf([(0, y, 0), (0, y + 5, L * 0.45), (0, y + 4.5, L * 0.85), (0, y + 1.5, L * 1.1)], 3.6, y1 if i % 2 else y2, n=2, fold=0.3)
    y3 = S(0xe6c848, 0.7)
    m.blob([((0, 36, 0), (7, 4.5, 7))] + [((math.cos(i * 1.26) * 6, 34.5, math.sin(i * 1.26) * 6), 3.6) for i in range(5)], y1, res=1.6, target=420, warp=1.2, freq=0.25,
           mats=lambda p: y3 if p.y > 38.5 else y2 if p.y < 33.5 else y1)
    for i in range(5):
        a = i * 1.26; m.ball((math.cos(a) * 4, 30.5, math.sin(a) * 4), 1.0, pod, 6, sc=(1, 1.5, 1))


@prop(ao=2)
def tree(m):
    bark = S(0x5a4636, 0.9)
    m.curve([(0, 0, 0), (0.2, 2.5, 0), (0, 5, 0.2)], 0.4, 0.22, bark, seg=8, n=3)
    for i in range(4):
        a = i * 1.7; m.curve([(0, 3.5, 0), (math.cos(a) * 1.2, 4.8, math.sin(a) * 1.2), (math.cos(a) * 2, 6, math.sin(a) * 2)], 0.18, 0.08, bark, seg=5, n=2)
    bl = [((0, 7, 0), 2.4)] + [((math.cos(i * 1.3) * 2.2, 6 + (i % 2), math.sin(i * 1.3) * 2.2), 1.7) for i in range(5)] + [((0.5, 8.6, 0.3), 1.6)]
    g = [S(0x4c6e34, 0.9), S(0x5d7f3a, 0.9), S(0x3f5f30, 0.9)]
    m.blob(bl, g[0], res=0.45, target=700, warp=0.5, freq=0.9, mats=lambda p: g[int(abs(noise.noise(p * 0.7)) * 9) % 3])


@prop()
def table(m):
    """Card table for the lesser games."""
    m.lathe([(0.4, 0), (0.38, 0.05), (0.1, 0.12), (0.07, 0.6), (0.2, 0.72)], WOOD, seg=16)
    m.lathe([(0.75, 0.72), (0.78, 0.75), (0.78, 0.78), (0.74, 0.8)], WOOD2, seg=32)
    m.lathe([(0.68, 0.8), (0.68, 0.805)], S(0x2c4a40, 0.95), seg=32)
    m.torus((0, 0.765, 0), 0.785, 0.012, GOLD, seg=32, k=4)


@prop()
def chair(m):
    for x in (-0.2, 0.2):
        for z in (-0.2, 0.2): m.rod((x, 0, z), (x, 0.45 if z > 0 else 1.05, z), 0.025, WOOD, seg=6)
    m.box((0, 0.46, 0), (0.48, 0.07, 0.48), VELVET, bev=0.02); m.box((0, 0.85, -0.21), (0.44, 0.36, 0.05), VELVET, bev=0.015)


@prop(ao=1)
def planter(m):
    m.lathe([(0.4, 0), (0.5, 0.1), (0.45, 0.2), (0.65, 0.7), (0.75, 0.8), (0.7, 0.9), (0, 0.85)], MARBLE, seg=18)
    for i in range(11):
        with m.at((0, 0.85, 0), ry=i * 137.5): L = 1 + (i % 3) * 0.4; m.leaf([(0, 0, 0), (0, L, 0.3), (0, L * 1.3, 0.9), (0, L * 1.1, 1.4)], 0.22, S(0x3e6e3a if i % 2 else 0x55803e, 0.6), n=3)


@prop(ao=1)
def console(m):
    """Scoreboard pylon."""
    m.box((0, 0.15, 0), (3.4, 0.3, 0.8), IRON, bev=0.04)
    for x in (-1.5, 1.5): m.box((x, 2.2, 0), (0.16, 4.2, 0.2), BRASS, bev=0.03)
    m.box((0, 3.2, 0), (3.0, 2.0, 0.12), BLACK, bev=0.03)
    m.box((0, 4.3, 0), (3.4, 0.14, 0.26), BRASS, bev=0.03); m.box((0, 2.15, 0), (3.3, 0.1, 0.24), BRASS, bev=0.02)
    m.gem((0, 4.65, 0), 0.18, 0.3, GOLD, 4)


@prop(ao=1)
def rail(m):
    for i in range(9): m.lathe([(0.05, 0.1), (0.07, 0.3), (0.035, 0.6), (0.05, 0.9)], MARBLE, (-1.8 + i * 0.45, 0, 0), seg=8)
    m.box((0, 0.95, 0), (4, 0.1, 0.24), MARBLE, bev=0.02); m.box((0, 0.06, 0), (4, 0.12, 0.26), MARBLE, bev=0.02)


@prop(ao=1)
def arch(m):
    """Pointed stone arch spanning 8 m along x, springing at y=0."""
    for sg in (1, -1):
        pts = [(sg * (4 - 4 * (1 - math.cos(t / 8 * 1.2)) / (1 - math.cos(1.2))), 5.2 * math.sin(t / 8 * 1.2) / math.sin(1.2), 0) for t in range(9)]
        m.tube(pts, 0.4, STONE, seg=4, sm=30, up=(0, 0, 1))
        m.tube([(x * 0.97, y - 0.35, z) for x, y, z in pts], 0.16, STONE2, seg=6)


@prop(ao=1)
def throne(m):
    m.box((0, 0.2, 0), (3, 0.4, 2.4), MARBLE, bev=0.04); m.box((0, 0.55, -0.2), (2.2, 0.3, 1.8), MARBLE, bev=0.04)
    m.box((0, 1.0, -0.3), (1.0, 0.6, 0.8), GOLD, bev=0.05); m.box((0, 1.34, -0.28), (0.9, 0.1, 0.72), VELVET, bev=0.03)
    m.plate([(-0.55, 1.2), (0.55, 1.2), (0.6, 2.8), (0, 3.6), (-0.6, 2.8)], 0.14, GOLD, z=-0.7, bev=0.03)
    m.plate([(-0.4, 1.4), (0.4, 1.4), (0.42, 2.7), (0, 3.2), (-0.42, 2.7)], 0.06, VELVET, z=-0.62)
    for sg in (1, -1): m.box((sg * 0.55, 1.55, -0.3), (0.12, 0.12, 0.8), GOLD, bev=0.03); m.gem((sg * 0.6, 3.0, -0.7), 0.08, 0.2, GOLD, 4)


@prop(ao=1)
def rubble(m):
    for i in range(9):
        a = i * 2.4; d = 0.3 + i * 0.22; s = 0.9 - i * 0.07
        m.box((math.cos(a) * d, s * 0.3, math.sin(a) * d), (s * 1.3, s * 0.7, s), S(0x4a4644, 0.95) if i % 2 else S(0x35312f, 0.95), bev=0.06, rx=m.rng.uniform(-25, 25), ry=i * 50, rz=m.rng.uniform(-20, 20))


@prop(ao=0.5)
def crate(m):
    g = S(0x5c636b, 0.5, 0.6)
    m.box((0, 0.5, 0), (1.6, 1.0, 1.0), g, bev=0.06)
    for x in (-0.5, 0.5): m.box((x, 0.5, 0), (0.1, 1.04, 1.04), IRON, bev=0.02)
    m.box((0, 0.7, 0.51), (0.4, 0.05, 0.02), COOL, bev=0)


if __name__ == '__main__':
    reset()
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    only = [a for a in args if not a.endswith('.png')]
    out = []
    for name, (fn, ao, gr) in P.items():
        if only and name not in only: continue
        m = Model(name); fn(m); md = m.finish(ao, gr, 14); out.append(md)
        print(f'{name:12s} {len(md["tri"]):6d}', flush=True)
    if args and args[0].endswith('.png'):
        import preview, numpy as np
        for md in out:
            c = (md['pos'].min(0) + md['pos'].max(0)) / 2; c[1] = md['pos'][:, 1].min(); md['pos'] = (md['pos'] - c) / np.ptp(md['pos'], 0).max()
        preview.sheet(out, args[0], cols=7, tint=(0.5, 0.08, 0.1), res=240)
    else: save(out, 'props.bin')
