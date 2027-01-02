"""Small things scattered through the halls and over the board, modelled in Blender.
  blender -b --python clutter.py -- [preview.png]"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
from bl import *

GOLD = S(0xd4a650, 0.3, 1); BRASS = S(0xa87c40, 0.38, 1); IRON = S(0x34363c, 0.45, 0.9)
WOOD = S(0x5a3824, 0.5); WOOD2 = S(0x7a5234, 0.55); MARBLE = S(0xe4ded2, 0.35); STONE = S(0x8a8680, 0.88); STONE2 = S(0x6e6a66, 0.9)
TINT = S(0xffffff, 0.8, tint=1); PAPER = S(0xe6dcc4, 0.8); LAMP = S(0xffd8a0, 0.3, glow=1); COOL = S(0xa8d0ff, 0.3, glow=1)
GLOW = S(0xffffff, 0.3, tint=1, glow=1); WHITE = S(0xe8e8e6, 0.3, 0.2); GREY = S(0x5c636b, 0.5, 0.6)

P = {}
def prop(ao=0.4, ground=True):
    def w(fn): P[fn.__name__] = (fn, ao, ground); return fn
    return w


def rock(m, c, r, mat, flat=0.6, k=7):
    """A chipped stone: a jittered hull of three rings."""
    R = m.rng; rings = []
    for y, s in ((-0.2, 0.8), (0.35, 1.0), (0.8, 0.6)):
        rings.append([(c[0] + math.cos(a) * r * s * R.uniform(0.75, 1.2), c[1] + r * flat * (y + R.uniform(-0.12, 0.12)), c[2] + math.sin(a) * r * s * R.uniform(0.75, 1.2))
                      for a in (i * 2 * math.pi / k + y for i in range(k))])
    m.skin(rings, mat, sm=25)


# ------------------------------------------------------------ halls
@prop()
def urn(m):
    m.lathe([(0.16, 0), (0.18, 0.05), (0.1, 0.12), (0.26, 0.4), (0.3, 0.6), (0.2, 0.85), (0.13, 0.95), (0.2, 1.05), (0.17, 1.06), (0.1, 0.95)], TINT, seg=16, sm=60)
    m.torus((0, 0.6, 0), 0.3, 0.018, GOLD, seg=16, k=4); m.torus((0, 0.95, 0), 0.135, 0.015, GOLD, seg=12, k=4)
    for sg in (1, -1): m.curve([(sg * 0.15, 0.92, 0), (sg * 0.36, 0.95, 0), (sg * 0.29, 0.65, 0)], 0.025, 0.025, GOLD, seg=5, n=3)


@prop()
def amphora(m):
    c = S(0x9a5a3a, 0.8)
    m.lathe([(0.08, 0), (0.2, 0.2), (0.27, 0.5), (0.22, 0.72), (0.09, 0.85), (0.09, 1.0), (0.13, 1.04), (0.07, 1.0)], c, seg=12, sm=60)
    m.torus((0, 0.52, 0), 0.27, 0.02, S(0x3a2a22, 0.8), seg=12, k=3, flat=2)
    for sg in (1, -1): m.curve([(sg * 0.09, 0.95, 0), (sg * 0.25, 0.95, 0), (sg * 0.22, 0.7, 0)], 0.025, 0.025, c, seg=5, n=2)


@prop()
def barrel(m):
    m.lathe([(0.3, 0), (0.36, 0.25), (0.38, 0.5), (0.36, 0.75), (0.3, 1.0)], WOOD2, seg=14, sm=40)
    for y, r in ((0.12, 0.335), (0.35, 0.375), (0.65, 0.375), (0.88, 0.335)): m.torus((0, y, 0), r, 0.012, IRON, seg=14, k=3, flat=3)


@prop()
def chest(m):
    m.box((0, 0.28, 0), (1.1, 0.56, 0.6), WOOD, bev=0.02)
    m.box((0, 0.62, 0), (1.14, 0.14, 0.64), WOOD2, bev=0.04)
    for x in (-0.4, 0.4): m.box((x, 0.35, 0), (0.07, 0.71, 0.66), IRON, bev=0.01)
    m.box((0, 0.5, 0.31), (0.14, 0.16, 0.04), BRASS, bev=0.01)


@prop(0.2)
def books(m):
    cols = [0x6a2020, 0x2a3a5a, 0x3a4a2a, 0x6a4a2a, 0x4a2a4a]
    y = 0
    for i in range(5):
        h = m.rng.uniform(0.04, 0.08); w = m.rng.uniform(0.26, 0.36); d = w * 0.72
        with m.at((m.rng.uniform(-.03, .03), y, m.rng.uniform(-.03, .03)), ry=m.rng.uniform(-25, 25)):
            c = S(cols[i], 0.6)
            m.box((0, h / 2, 0), (w, h, d), c, bev=0.006); m.box((0.008, h / 2, 0), (w - 0.01, h * 0.7, d + 0.004), PAPER, bev=0)
        y += h
    m.box((0.36, 0.03, 0.05), (0.3, 0.06, 0.22), S(cols[1], 0.6), bev=0.006, ry=30)


@prop(0.2)
def scrolls(m):
    for i, (x, y, z, a) in enumerate(((0, 0.05, 0, 0), (0.02, 0.05, 0.11, 6), (-0.03, 0.05, -0.11, -8), (0, 0.135, 0.05, 4), (0.01, 0.135, -0.06, -3), (0.3, 0.05, 0.3, 60))):
        with m.at((x, y, z), ry=a):
            m.rod((-0.25, 0, 0), (0.25, 0, 0), 0.05, PAPER, seg=8); m.rod((-0.02, 0, 0), (0.02, 0, 0), 0.054, S(0x8a1a1a, 0.6), seg=8)
            for sg in (1, -1): m.rod((sg * 0.25, 0, 0), (sg * 0.29, 0, 0), 0.018, WOOD, seg=5)


@prop(0.15)
def cards(m):
    """A hand of strategy cards left on the floor."""
    for i in range(9):
        a = m.rng.uniform(0, 6.28); d = m.rng.uniform(0, 0.45)
        with m.at((math.cos(a) * d, 0.004 + i * 0.003, math.sin(a) * d), ry=m.rng.uniform(0, 180)):
            m.box((0, 0, 0), (0.11, 0.004, 0.16), PAPER if i % 3 else S(0x7a1a24, 0.5), bev=0)
            if i % 3: m.box((0, 0.003, 0), (0.05, 0.002, 0.05), S((0x2a5a8a, 0xa83a2a, 0x3a7a4a)[i % 3], 0.6), bev=0, ry=45)


@prop(0.3)
def cushion(m):
    m.lathe([(0.3, 0), (0.42, 0.06), (0.44, 0.12), (0.38, 0.2), (0.15, 0.24), (0, 0.22)], TINT, seg=16, sm=80, lobes=4, amp=0.12)
    m.ball((0, 0.225, 0), 0.03, GOLD, 6)


@prop(0.5)
def statue(m):
    """A robed figure of a former champion on a plinth."""
    m.box((0, 0.5, 0), (0.9, 1.0, 0.9), MARBLE, bev=0.03); m.box((0, 1.05, 0), (1.05, 0.12, 1.05), MARBLE, bev=0.03); m.box((0, 0.08, 0), (1.1, 0.16, 1.1), MARBLE, bev=0.03)
    with m.at((0, 1.11, 0)):
        m.lathe([(0.36, 0), (0.3, 0.5), (0.22, 1.0), (0.25, 1.35), (0.2, 1.48), (0.07, 1.55)], MARBLE, seg=16, sz=0.75, lobes=7, amp=0.07, sm=80)
        m.ball((0, 1.7, 0), 0.13, MARBLE, 12, sc=(1.1, 1.15, 0.95))
        m.curve([(0.22, 1.42, 0), (0.36, 1.2, 0.15), (0.3, 1.35, 0.45)], 0.07, 0.05, MARBLE, seg=7, n=3)
        m.curve([(-0.22, 1.42, 0), (-0.3, 1.1, 0.05), (-0.2, 0.95, 0.2)], 0.07, 0.05, MARBLE, seg=7, n=3)
        m.gem((0.3, 1.5, 0.47), 0.08, 0.13, GOLD, 6)
        m.torus((0, 1.8, 0), 0.13, 0.02, GOLD, seg=12, k=4)


@prop(0.5)
def standard(m):
    """A standing pennant."""
    m.lathe([(0.3, 0), (0.28, 0.06), (0.1, 0.15), (0.04, 0.3)], BRASS, seg=10)
    m.rod((0, 0.2, 0), (0, 3.6, 0), 0.03, WOOD, seg=6); m.gem((0, 3.75, 0), 0.08, 0.18, GOLD, 6)
    m.rod((-0.5, 3.4, 0.05), (0.5, 3.4, 0.05), 0.02, GOLD, seg=5)
    rows = []
    for i in range(7):
        y = 3.38 - i * 0.3; w = 0.45 if i < 6 else 0.02
        f = lambda x: 0.06 + 0.04 * math.sin(x * 6 + i)
        rows.append([(x * w, y, f(x)) for x in (-1, -0.33, 0.33, 1)] + [(x * w, y, f(x) - 0.015) for x in (1, 0.33, -0.33, -1)])
    m.skin(rows, TINT, sm=80)
    m.plate([(0, 3.0), (0.14, 2.75), (0, 2.5), (-0.14, 2.75)], 0.03, GOLD, z=0.11)


@prop(0.3)
def candelabra(m):
    m.lathe([(0.25, 0), (0.22, 0.05), (0.05, 0.15), (0.03, 1.4), (0.07, 1.5)], BRASS, seg=10)
    for i in range(5):
        a = i * 1.2566; x, z = (math.cos(a) * 0.3, math.sin(a) * 0.3) if i else (0, 0)
        if i: m.curve([(0, 1.4, 0), (x * 0.7, 1.38, z * 0.7), (x, 1.55, z)], 0.018, 0.018, BRASS, seg=5, n=2)
        m.rod((x, 1.5, z), (x, 1.75, z), 0.025, PAPER, seg=6); m.gem((x, 1.81, z), 0.022, 0.05, LAMP, 4)


@prop(0.3)
def goblets(m):
    """Side table with a jug and cups."""
    m.lathe([(0.25, 0), (0.05, 0.1), (0.04, 0.7), (0.4, 0.74), (0.4, 0.78)], WOOD, seg=14)
    m.lathe([(0.07, 0.78), (0.11, 0.9), (0.05, 1.05), (0.07, 1.12)], GOLD, seg=10)
    for i in range(3):
        a = i * 2.1 + 0.4; m.lathe([(0.04, 0.78), (0.01, 0.8), (0.01, 0.87), (0.05, 0.92), (0.05, 0.98)], GOLD, (math.cos(a) * 0.25, 0, math.sin(a) * 0.25), seg=8)


@prop(0.4)
def case(m):
    """A travelling case for a set of pieces."""
    m.box((0, 0.2, 0), (0.8, 0.4, 0.5), TINT, bev=0.03)
    for x in (-0.38, 0.38):
        for z in (-0.23, 0.23): m.box((x, 0.2, z), (0.08, 0.42, 0.08), BRASS, bev=0.01)
    m.box((0, 0.3, 0), (0.82, 0.02, 0.52), BRASS, bev=0)
    m.curve([(-0.12, 0.4, 0), (0, 0.48, 0), (0.12, 0.4, 0)], 0.015, 0.015, WOOD, seg=5, n=2)


@prop(0.4)
def pod(m):
    """Culture storage pod."""
    m.lathe([(0.3, 0), (0.42, 0.1), (0.45, 0.5), (0.42, 0.9), (0.3, 1.0)], WHITE, seg=18, sm=70)
    m.torus((0, 0.5, 0), 0.452, 0.012, COOL, seg=18, k=3)
    m.lathe([(0.2, 1.0), (0.18, 1.03)], GREY, seg=12)


@prop(0.4)
def rack(m):
    """Equipment rack with lit bays."""
    m.box((0, 1.0, 0), (0.9, 2.0, 0.7), GREY, bev=0.03)
    for i in range(7):
        y = 0.3 + i * 0.24
        m.box((0, y, 0.355), (0.74, 0.18, 0.03), IRON, bev=0.008)
        for k in range(3):
            if m.rng.random() < 0.7: m.box((-0.25 + k * 0.12, y, 0.372), (0.06, 0.025, 0.01), COOL if k else S(0xffa040, 0.3, glow=1), bev=0)
    m.curve([(0.45, 1.6, 0), (0.7, 1.0, 0.1), (0.8, 0.03, 0.3), (1.4, 0.03, 0.5)], 0.03, 0.03, IRON, seg=5, n=3)


@prop(0.4)
def kiosk(m):
    """A betting terminal."""
    m.lathe([(0.35, 0), (0.3, 0.08), (0.12, 0.2), (0.1, 1.0)], GREY, seg=8, sm=30)
    with m.at((0, 1.2, 0), rx=-35):
        m.box((0, 0, 0), (0.7, 0.5, 0.06), IRON, bev=0.02); m.box((0, 0, 0.032), (0.6, 0.4, 0.01), GLOW, bev=0)


@prop(0.2)
def rope(m):
    """Stanchions and a velvet rope, 2.4 m."""
    for x in (-1.2, 1.2):
        m.lathe([(0.16, 0), (0.15, 0.03), (0.03, 0.08), (0.025, 0.9)], BRASS, (x, 0, 0), seg=8); m.ball((x, 0.95, 0), 0.05, BRASS, 8)
    m.curve([(-1.2, 0.88, 0), (0, 0.62, 0), (1.2, 0.88, 0)], 0.022, 0.022, TINT, seg=5, n=5)


@prop(0.5)
def broken(m):
    """A fallen drum of a column."""
    with m.at((0, 0.42, 0), rz=84): m.lathe([(0.45, -0.5), (0.46, -0.45), (0.46, 0.4), (0.4, 0.5)], STONE, seg=16, lobes=8, amp=0.04, sm=40)
    for i in range(6): rock(m, (m.rng.uniform(-1, 1), 0, m.rng.uniform(0.5, 1.1) * (1 if i % 2 else -1)), m.rng.uniform(0.1, 0.25), STONE2)


@prop(0.5)
def beam(m):
    """Charred timbers."""
    ch = S(0x2a2422, 0.95)
    m.box((0, 0.15, 0), (4, 0.3, 0.3), ch, bev=0.04, ry=10)
    m.box((0.5, 0.45, 0.2), (3, 0.25, 0.25), S(0x3a302a, 0.95), bev=0.04, ry=-50, rz=12)
    for i in range(5): m.box((m.rng.uniform(-1.5, 1.5), 0.06, m.rng.uniform(-0.8, 0.8)), (m.rng.uniform(0.3, 0.8), 0.1, 0.12), ch, bev=0.02, ry=m.rng.uniform(0, 180))


@prop(0.3)
def bush(m):
    g = [S(0x4c6e34, 0.85), S(0x5d7f3a, 0.85), S(0x3f5f30, 0.85)]
    m.blob([((0, 0.5, 0), 0.55), ((0.45, 0.35, 0.1), 0.4), ((-0.4, 0.35, -0.1), 0.42), ((0.1, 0.35, 0.45), 0.35)], g[0], res=0.12, target=260, warp=0.12, freq=3, mats=lambda p: g[int(abs(noise.noise(p * 2)) * 9) % 3])


@prop(0.1)
def tuft(m):
    for i in range(9):
        a = i * 2.4; L = m.rng.uniform(0.25, 0.5); c, s = math.cos(a), math.sin(a)
        m.leaf([(c * 0.04, 0, s * 0.04), (c * 0.1, L * 0.6, s * 0.1), (c * 0.22, L, s * 0.22)], 0.025, S((0x5d7f3a, 0x6f8a3a, 0x4a6a30)[i % 3], 0.8), n=2)


@prop(0.3)
def sack(m):
    c = S(0xa08a64, 0.95)
    m.blob([((0, 0.3, 0), (0.3, 0.32, 0.26)), ((0, 0.62, 0), 0.1)], c, res=0.06, target=200, warp=0.03, freq=6)
    m.torus((0, 0.56, 0), 0.09, 0.015, WOOD, seg=8, k=3)
    m.blob([((0.55, 0.16, 0.1), (0.35, 0.17, 0.25))], S(0x8a7654, 0.95), res=0.06, target=140, warp=0.03, freq=6)


@prop(0.3, False)
def finial(m):
    m.lathe([(0.2, 0), (0.2, 0.1), (0.12, 0.18), (0.18, 0.4), (0.1, 0.6), (0.05, 0.9), (0, 1.3)], TINT, seg=8, sm=40)


@prop(0.3, False)
def corbel(m):
    """Bracket under a ledge; the wall is at z=0."""
    m.fin([(0, 0), (0.7, 0), (0.7, -0.12), (0.5, -0.18), (0.35, -0.35), (0.2, -0.6), (0.12, -0.9), (0, -0.9)], 0.3, TINT, bev=0.02)


@prop(0.2, False)
def lantern(m):
    m.rod((0, 0, 0), (0, -1.0, 0), 0.012, IRON, seg=4)
    m.lathe([(0.22, -1.15), (0.05, -1.0)], IRON, seg=6, sm=20); m.lathe([(0.05, -1.75), (0.18, -1.6)], IRON, seg=6, sm=20)
    m.lathe([(0.14, -1.6), (0.18, -1.15)], LAMP, seg=6, sm=20)
    m.around(6, lambda i: m.rod((0.17, -1.6, 0), (0.21, -1.15, 0), 0.012, IRON, seg=4))


# ------------------------------------------------------------ board
@prop(0.1)
def pebbles(m):
    for i in range(7):
        a = i * 2.4; d = 0.04 + i * 0.035
        rock(m, (math.cos(a) * d, 0, math.sin(a) * d), m.rng.uniform(0.03, 0.08) * (1.4 if i == 0 else 1), S(0xffffff if i % 2 else 0xc8c0b8, 0.85, tint=1), k=6)


@prop(0.1)
def crag(m):
    for i, (x, z, r, h) in enumerate(((0, 0, 0.14, 0.42), (0.14, 0.05, 0.09, 0.24), (-0.1, 0.1, 0.08, 0.18))):
        R = m.rng; k = 6; ring = lambda y, s: [(x + math.cos(j * 6.283 / k) * r * s * R.uniform(.8, 1.2) + y * 0.1, y, z + math.sin(j * 6.283 / k) * r * s * R.uniform(.8, 1.2)) for j in range(k)]
        m.skin([ring(-0.02, 1.1), ring(h * 0.5, 0.85), ring(h * 0.85, 0.45), ring(h, 0.1)], S(0xffffff, 0.8, tint=1), sm=25)


@prop(0.05)
def grass(m):
    for i in range(10):
        a = i * 2.4; L = m.rng.uniform(0.1, 0.22); c, s = math.cos(a), math.sin(a); o = 0.02 + (i % 3) * 0.03
        m.leaf([(c * o, 0, s * o), (c * (o + 0.03), L * 0.6, s * (o + 0.03)), (c * (o + 0.09), L, s * (o + 0.09))], 0.016, S((0xffffff, 0xd0d8b0, 0xb0c090)[i % 3], 0.8, tint=1), n=2)


@prop(0.05)
def shrooms(m):
    for i in range(4):
        a = i * 2.2; x, z = math.cos(a) * 0.08 * (i > 0), math.sin(a) * 0.08 * (i > 0); h = 0.16 - i * 0.03
        m.rod((x, 0, z), (x, h, z), 0.015, PAPER, seg=5); m.lathe([(h * 0.45, h * 0.9), (h * 0.35, h * 1.1), (0, h * 1.25)], S(0xffffff, 0.5, tint=1, glow=0.25), (x, 0, z), seg=8)


@prop(0.1)
def obelisk(m):
    m.box((0, 0.03, 0), (0.2, 0.06, 0.2), S(0xd0d0d0, 0.6, tint=1), bev=0.01)
    m.box((0, 0.24, 0), (0.12, 0.36, 0.12), S(0xffffff, 0.5, tint=1), bev=0.008, top=0.7)
    m.gem((0, 0.46, 0), 0.05, 0.06, GOLD, 4)


@prop(0.1)
def ruin(m):
    c = S(0xffffff, 0.85, tint=1)
    m.lathe([(0.07, 0), (0.06, 0.3), (0.04, 0.34)], c, seg=8, sm=30); m.lathe([(0.07, 0), (0.065, 0.14)], c, (0.2, 0, 0.05), seg=8, sm=30)
    m.rod((-0.05, 0.05, 0.18), (0.18, 0.05, 0.24), 0.055, c, seg=8)
    m.box((0.1, 0.02, 0.02), (0.4, 0.04, 0.16), c, bev=0.01)


@prop(0.02)
def lily(m):
    for i, (x, z, r) in enumerate(((0, 0, 0.12), (0.2, 0.1, 0.08), (-0.1, 0.2, 0.07))):
        m.prism([(x + math.cos(a) * r, z + math.sin(a) * r) for a in [i + 0.3 + j * 0.7 for j in range(9)]] + [(x, z)], 0, 0.012, S(0x4a8a4a, 0.4), bev=0)
    m.gem((0, 0.05, 0), 0.04, 0.04, S(0xf0c0d0, 0.5), 6)


@prop(0.1)
def spires(m):
    for i in range(5):
        with m.at((math.cos(i * 1.7) * 0.07, 0, math.sin(i * 1.7) * 0.07), rx=math.cos(i * 1.7) * 25 * (i > 0), rz=math.sin(i * 1.7) * 25 * (i > 0)):
            h = 0.3 if i == 0 else m.rng.uniform(0.12, 0.2)
            m.lathe([(0.04, 0), (0.045, h * 0.7), (0, h)], S(0xffffff, 0.15, tint=1, glow=0.3), seg=6, sm=10)


@prop(0.1)
def antenna(m):
    m.box((0, 0.05, 0), (0.16, 0.1, 0.16), GREY, bev=0.01); m.rod((0, 0.1, 0), (0, 0.45, 0), 0.012, IRON, seg=5)
    m.ball((0, 0.46, 0), 0.025, COOL, 6); m.box((0.14, 0.03, 0.05), (0.1, 0.06, 0.14), IRON, bev=0.008)


@prop(0.2)
def bollard(m):
    """Stud on the rim of the board."""
    m.lathe([(0.12, 0), (0.12, 0.04), (0.07, 0.08), (0.05, 0.22), (0.08, 0.26), (0.06, 0.3)], BRASS, seg=8, sm=40)
    m.gem((0, 0.38, 0), 0.05, 0.08, S(0xffe0a0, 0.2, glow=0.6), 6)


if __name__ == '__main__':
    reset()
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    out = []
    for name, (fn, ao, gr) in P.items():
        m = Model(name); fn(m); md = m.finish(ao, gr, 10); out.append(md)
        print(f'{name:12s} {len(md["tri"]):6d}', flush=True)
    if args and args[0].endswith('.png'):
        import preview, numpy as np
        for md in out:
            c = (md['pos'].min(0) + md['pos'].max(0)) / 2; c[1] = md['pos'][:, 1].min(); md['pos'] = (md['pos'] - c) / np.ptp(md['pos'], 0).max()
        preview.sheet(out, args[0], cols=9, tint=(0.5, 0.08, 0.1), res=200)
    else: save(out, 'clutter.bin')
