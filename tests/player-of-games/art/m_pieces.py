"""Azad pieces, board furniture and the pieces of Gurgeh's other games."""
import math
import numpy as np
from kit import *
from build import model, Mat, Sculpt, subsurf

GOLD = Mat('#c9a04e', 0.28, 1.0, d='metal')
BRONZE = Mat('#8a5a32', 0.35, 1.0, d='metal')
IRON = Mat('#3a3a40', 0.4, 0.9, d='metal')
OBSID = Mat('#1c1a20', 0.22, 0.2, d='stone')
IVORY = Mat('#e2d6bc', 0.4, d='stone', var=0.06)
TEAM = Mat('#d8d8d8', 0.32, 0.1, tint=1.0, d='skin', var=0.08)
TEAMG = Mat('#ffffff', 0.3, emit=2.2, tint=1.0)
FLESH = Mat('#b8a48c', 0.45, d='skin', var=0.12)
FLESH2 = Mat('#7c6a58', 0.5, d='skin', var=0.12)
BONE = Mat('#e8dcc4', 0.35, d='skin')
LEAF = Mat('#6f8a4a', 0.5, d='leaf', var=0.2)
STONE = Mat('#8d8578', 0.8, d='rock', var=0.15)
WOOD = Mat('#6a4630', 0.6, d='wood', var=0.1)
BARK = Mat('#5a4636', 0.9, d='bark', var=0.15)
GLOW = Mat('#ffd890', 0.3, emit=3.0)


def plinth(m, r=0.46):
    m.turn([(0, 0), (r, 0), (r, 0.05), (r - 0.03, 0.08), (r - 0.03, 0.13), (r - 0.08, 0.17), (0, 0.17)], OBSID, seg=6, a0=30, a1=390, smooth=20,
           mats=[OBSID, GOLD, GOLD, TEAM, GOLD, OBSID])
    m.turn([(r - 0.025, 0.095), (r - 0.02, 0.1), (r - 0.02, 0.11), (r - 0.025, 0.115)], TEAMG, seg=6, a0=30, a1=390, smooth=20)


def radial(m, n, off=0):
    for i in range(n):
        yield i, off + 360 * i / n


def petal(m, base, out, up, L, w, mat, curl=0.3, th=0.03):
    """A curved leaf from `base` growing along `out` and rising by `up`."""
    b, o = V(base), norm(out); side = norm(np.cross(o, V(0, 1, 0)))
    rings = []
    for i in range(7):
        t = i / 6
        c = b + o * L * t * (1 - curl * t) + V(0, up * L * (t ** 1.3), 0)
        ww = max(0.004, w * math.sin(math.pi * min(0.98, t * 0.9 + 0.1)))
        rings.append([c - side * ww, c + V(0, th, 0), c + side * ww, c - V(0, th * 0.6, 0)])
    m.loft(rings, mat, smooth=70)


@model('pieces', ao=0.35)
def premise(m):
    plinth(m, 0.56)
    # three twisting columns cradling a floating core
    m.turn([(0.4, 0.17), (0.36, 0.24), (0.26, 0.3), (0.2, 0.42), (0.24, 0.5), (0, 0.52)], IVORY, seg=18)
    for i, a in radial(m, 3):
        pts = []
        for k in range(9):
            t = k / 8; an = math.radians(a + t * 200); r = 0.2 + 0.2 * math.sin(t * math.pi) * (1 - 0.3 * t) - 0.12 * t
            pts.append((r * math.cos(an), 0.3 + t * 1.45, r * math.sin(an)))
        m.limb(pts, [0.09, 0.07, 0.06, 0.05, 0.015], TEAM if i == 0 else IVORY, seg=8, n=3)
        an = math.radians(a + 60)
        m.limb([(0.3 * math.cos(an), 0.2, 0.3 * math.sin(an)), (0.46 * math.cos(an), 0.5, 0.46 * math.sin(an)), (0.4 * math.cos(an), 0.85, 0.4 * math.sin(an))], [0.06, 0.04, 0.005], GOLD, seg=6)
    m.turn([(0, 1.68), (0.1, 1.74), (0.04, 1.84), (0, 2.05)], GOLD, seg=8, smooth=20)
    m.grp(1, (0, 1.05, 0))
    m.turn([(0, 0.82), (0.15, 1.05), (0, 1.3)], TEAMG, seg=6, smooth=10)
    with at(m, (0, 1.05, 0), rx=70): m.torus((0, 0, 0), 0.27, 0.018, GOLD, seg=28, n=6)
    with at(m, (0, 1.05, 0), rz=60, ry=40): m.torus((0, 0, 0), 0.22, 0.014, GOLD, seg=24, n=6)


@model('pieces', ao=0.3)
def troop(m):
    plinth(m, 0.42)
    # armoured husk: three squat infantrymen in a knot
    for i, (x, z, s) in enumerate([(0, 0.14, 1.0), (-0.17, -0.12, 0.85), (0.17, -0.12, 0.85)]):
        with at(m, (x, 0.17, z), s=s):
            m.turn([(0, 0), (0.13, 0), (0.15, 0.12), (0.12, 0.3), (0.16, 0.45), (0.13, 0.56), (0.06, 0.62), (0, 0.63)], FLESH, seg=12, smooth=60,
                   mats=[FLESH2, FLESH2, FLESH2, TEAM, TEAM, FLESH, FLESH])
            m.turn([(0.165, 0.4), (0.18, 0.44), (0.14, 0.56), (0.1, 0.6)], TEAM, seg=12, a0=-20, a1=200)
            m.sphere((0, 0.7, 0.01), 0.1, BONE, seg=10, rings=6, sc=(0.9, 1.1, 1))
            m.fin([(-0.12, 0.72), (0.1, 0.76), (0.02, 0.9), (-0.14, 0.86)], -0.015, 0.015, TEAM, bev=0.005)
            m.box((0, 0.71, 0.1), (0.1, 0.025, 0.03), TEAMG, bev=0)
            # shield and spear
            with at(m, (0.05, 0.36, 0.17), rx=-8):
                m.prism(chamfer([(-0.13, 0.16), (0.13, 0.16), (0.12, -0.05), (0, -0.2), (-0.12, -0.05)], 0.03), 0.035, TEAM, bev=0.012)
                m.sphere((0, 0.03, 0.04), 0.035, GOLD, seg=8, rings=4)
            m.cyl((-0.17, 0.0, 0.05), (-0.17, 1.0, 0.08), 0.014, WOOD, seg=5)
            m.cyl((-0.17, 0.98, 0.08), (-0.17, 1.14, 0.085), 0.035, GOLD, seg=5, r1=0.002)


@model('pieces', ao=0.35)
def heavy(m):
    plinth(m, 0.56)
    # dreadnought: a plated, horned beast on six legs
    sc = Sculpt(0.035)
    sc.ell((0, 0.62, 0), (0.3, 0.24, 0.4)).ell((0, 0.6, 0.4), (0.2, 0.17, 0.18)).ell((0, 0.66, -0.3), (0.26, 0.22, 0.2))
    for sx in (-1, 1):
        for z in (-0.28, 0.0, 0.26):
            sc.cap((sx * 0.2, 0.58, z), (sx * 0.36, 0.42, z * 1.1), 0.1, 0.09).cap((sx * 0.36, 0.42, z * 1.1), (sx * 0.34, 0.2, z * 1.15), 0.09, 0.08)
    sc.mesh(m, FLESH2, 1400)
    for k in range(5):
        z = -0.36 + k * 0.16; w = 0.3 + 0.1 * math.sin((k + 0.5) / 5 * math.pi); y = 0.66 + 0.05 * math.sin((k + 0.5) / 5 * math.pi)
        with at(m, (0, y, z), rx=-12):
            m.lathe([(-0.1, w * 0.98), (0.0, w * 1.06), (0.1, w * 1.0), (0.1, w * 0.9)], TEAM if k % 2 == 0 else BRONZE, axis='z', seg=12, a0=-10, a1=190, sy=0.95, capside=True)
        m.cyl((0, y + w * 0.95, z), (0, y + w * 0.95 + 0.16, z - 0.08), 0.05, BONE, seg=6, r1=0.003)
    m.sphere((0, 0.68, 0.46), 0.2, TEAM, seg=12, rings=6, sc=(1.05, 0.8, 1.0), a0=0)
    for sx in (-1, 1):
        m.limb([(sx * 0.14, 0.68, 0.45), (sx * 0.3, 0.72, 0.55), (sx * 0.3, 0.9, 0.72)], [0.06, 0.04, 0.004], BONE, seg=6)
        m.sphere((sx * 0.12, 0.62, 0.58), 0.03, TEAMG, seg=6, rings=4)
    m.limb([(0, 0.6, -0.4), (0, 0.5, -0.6), (0.1, 0.35, -0.68)], [0.12, 0.07, 0.02], FLESH2, seg=8)


@model('pieces', ao=0.3)
def raider(m):
    plinth(m, 0.42)
    # light attacker: a swept raptor on a single arc
    m.limb([(0, 0.17, -0.15), (0, 0.4, -0.2), (0, 0.62, -0.05)], [0.08, 0.04, 0.05], GOLD, seg=8)
    m.grp(1, (0, 0.7, 0))
    with at(m, (0, 0.72, 0), rx=-10):
        m.hull([(-0.6, 0.005, 0.005, 0.05), (-0.3, 0.07, 0.07, 0), (0.0, 0.13, 0.13, 0), (0.22, 0.11, 0.12, 0.03), (0.38, 0.07, 0.08, 0.06), (0.62, 0.004, 0.004, 0.02)], FLESH, n=12, smooth=70,
               mats=lambda i, j: TEAM if j < 6 and i < 4 else (BONE if i >= 4 else FLESH))
        s0 = len(m.parts)
        m.slab(chamfer([(0.08, 0.15), (0.3, 0.12), (0.62, -0.35), (0.5, -0.38), (0.3, -0.12), (0.1, -0.15)], 0.03), -0.015, 0.02, TEAM, bev=0.01)
        m.slab([(0.12, -0.05), (0.3, -0.05), (0.42, -0.42), (0.2, -0.25)], -0.04, -0.015, BONE, bev=0.005)
        m.limb([(0.1, 0.02, 0.14), (0.32, 0.04, 0.12), (0.66, 0.03, -0.4)], [0.03, 0.025, 0.004], GOLD, seg=5)
        m.sphere((0.07, 0.08, 0.36), 0.025, TEAMG, seg=6, rings=4)
        m.mirror_x(s0)
        m.fin([(-0.1, 0.1), (0.15, 0.12), (-0.3, 0.32)], -0.012, 0.012, TEAM, bev=0.005)


@model('pieces', ao=0.3)
def scout(m):
    plinth(m, 0.4)
    # observer: a tall stalk bearing an eye
    pts = [(0.06 * math.sin(t * 5), 0.17 + t * 1.0, 0.05 * math.cos(t * 4)) for t in np.linspace(0, 1, 7)]
    m.limb(pts, [0.13, 0.07, 0.05, 0.045, 0.07], FLESH, seg=10)
    for i, a in radial(m, 5):
        an = math.radians(a); o = (math.cos(an), 0, math.sin(an))
        petal(m, (o[0] * 0.05, 0.25, o[2] * 0.05), o, 0.9, 0.36, 0.1, TEAM if i % 2 else LEAF)
    for i, a in radial(m, 4, 45):
        an = math.radians(a); c, s = math.cos(an), math.sin(an)
        m.limb([(0, 1.1, 0), (c * 0.2, 1.2, s * 0.2), (c * 0.22, 1.4, s * 0.22), (c * 0.12, 1.56, s * 0.12)], [0.04, 0.03, 0.02, 0.004], GOLD, seg=6)
    m.grp(1, (0, 1.34, 0))
    m.sphere((0, 1.34, 0), 0.16, IVORY, seg=16, rings=10)
    m.sphere((0, 1.34, 0.1), 0.1, TEAM, seg=14, rings=8, sc=(1, 1, 0.8))
    m.sphere((0, 1.34, 0.16), 0.05, TEAMG, seg=10, rings=6)
    m.sphere((0, 1.36, -0.02), 0.175, TEAM, seg=14, rings=5, a0=25)


@model('pieces', ao=0.3)
def snare(m):
    plinth(m, 0.44)
    # trip-piece: a low knot of barbed tendrils
    m.blob((0, 0.36, 0), 0.24, FLESH2, sc=(1, 0.75, 1), amp=0.15, seed=3)
    m.sphere((0, 0.5, 0), 0.1, TEAMG, seg=10, rings=6)
    for i, a in radial(m, 6):
        an = math.radians(a); c, s = math.cos(an), math.sin(an)
        P = lambda r, y, tw=0: (r * math.cos(an + tw), y, r * math.sin(an + tw))
        pts = [P(0.12, 0.35), P(0.34, 0.5, 0.2), P(0.46, 0.78, 0.45), P(0.3, 0.98, 0.7)]
        m.limb(pts, [0.07, 0.055, 0.035, 0.005], TEAM if i % 2 else FLESH, seg=7)
        for k in (1, 2):
            b = V(pts[k]); m.cyl(b, b + V(c * 0.12, 0.1, s * 0.12), 0.025, BONE, seg=5, r1=0.002)
    for i, a in radial(m, 6, 30):
        an = math.radians(a); c, s = math.cos(an), math.sin(an)
        m.limb([(c * 0.15, 0.3, s * 0.15), (c * 0.4, 0.24, s * 0.4), (c * 0.62, 0.12, s * 0.62)], [0.04, 0.025, 0.005], FLESH2, seg=5)


@model('pieces', ao=0.25)
def seed(m):
    plinth(m, 0.38)
    m.grp(1, (0, 0.17, 0))
    # biotech: a ribbed pod half open
    R = []
    for k in range(11):
        t = k / 10; r = 0.25 * math.sin(math.pi * (0.08 + 0.9 * t)) ** 0.8 * (1.1 - 0.4 * t)
        a = np.linspace(0, 2 * math.pi, 30, endpoint=False); rr = r * (1 + 0.1 * np.cos(a * 6 + t * 2))
        R.append(np.column_stack([rr * np.cos(a), np.full(30, 0.17 + t * 0.62), rr * np.sin(a)]))
    m.loft(R, TEAM, smooth=80, mats=lambda i, j: TEAM if (j // 5) % 2 else LEAF)
    for i, a in radial(m, 5):
        an = math.radians(a); petal(m, (0, 0.2, 0), (math.cos(an), 0, math.sin(an)), 1.1, 0.34, 0.12, LEAF, curl=0.2)
    m.sphere((0, 0.8, 0), 0.05, TEAMG, seg=8, rings=5)


# ------------------------------------------------------------------ board furniture
@model('pieces', ao=0.3)
def crux(m):
    # a ring of standing stones around an inlaid sigil; the centre stays clear for a piece
    m.turn([(0.62, 0), (0.62, 0.03), (0.5, 0.03), (0.5, 0)], GOLD, seg=6, a0=30, a1=390, smooth=10)
    m.turn([(0.5, 0.012), (0, 0.012)], Mat('#3a2c50', 0.3, 0.3, d='stone'), seg=6, a0=30, a1=390)
    m.turn([(0.36, 0.016), (0.3, 0.016)], GLOW, seg=24)
    for i, a in radial(m, 6, 30):
        an = math.radians(a)
        with at(m, (0.8 * math.cos(an), 0, 0.8 * math.sin(an)), ry=-a):
            h = 0.55 if i % 2 else 0.8
            m.box((0, h / 2, 0), (0.12, h, 0.16), IVORY, bev=0.02, top=0.6)
            m.box((0, h + 0.06, 0), (0.08, 0.12, 0.1), GOLD, bev=0.005, top=0.05)
            m.box((-0.055, h * 0.5, 0), (0.02, h * 0.5, 0.03), GLOW, bev=0)


@model('pieces', ao=0.3)
def well(m):
    CY = Mat('#50c8ff', 0.2, emit=1.6)
    m.turn([(0.72, 0), (0.72, 0.1), (0.66, 0.14), (0.58, 0.14), (0.56, 0.02)], STONE, seg=24)
    m.turn([(0.57, 0.06), (0, 0.06)], Mat('#1a6a90', 0.1, emit=0.6), seg=24)
    rng = np.random.default_rng(4)
    for i, a in radial(m, 7):
        an = math.radians(a + rng.uniform(-10, 10)); h = rng.uniform(0.25, 0.6)
        b = V(0.68 * math.cos(an), 0.05, 0.68 * math.sin(an)); d = norm(V(math.cos(an) * 0.4, 1, math.sin(an) * 0.4))
        m.cyl(b, b + d * h, 0.07, CY, seg=5, r1=0.05); m.cyl(b + d * h, b + d * (h + 0.12), 0.05, CY, seg=5, r1=0.002)


def mini_tree(m, x, z, h, seed, kind=0, col=(1, 1, 1), cell=None):
    rng = np.random.default_rng(seed)
    if kind == 0:  # conifer
        m.cyl((x, 0, z), (x, h * 0.8, z), h * 0.05, BARK, seg=5, r1=h * 0.01, caps=False)
        m.turn([(h * 0.16, h * 0.25), (0, h * 0.95)], Mat('#1e3020', 0.9, d='leaf'), c=(x, 0, z), seg=6)
        for k in range(5):
            t = k / 5; r = h * (0.34 - 0.24 * t); y = h * (0.3 + 0.6 * t)
            for j in range(5):
                a = j * 1.2566 + k * 0.7 + seed; o = V(math.cos(a), 0, math.sin(a)); sd = V(-o[2], 0, o[0])
                up = norm(o + V(0, -0.55, 0)) * r * 0.75
                c = V(x, y + r * 0.3, z) + up * 0.8
                m.card(c, sd * r * 0.6 + V(0, r * 0.15 * (j % 2 - 0.5), 0), up, 1, norm(o + V(0, 0.8, 0)), tuple(v * (0.8 + 0.4 * t) for v in col))
        for j in range(2):
            a = j * 1.57 + seed; m.card((x, h * 0.85, z), (math.cos(a) * h * 0.14, 0, math.sin(a) * h * 0.14), (0, h * 0.18, 0), 1, (0, 1, 0), col)
    else:
        m.limb([(x, 0, z), (x + 0.03 * h, h * 0.3, z), (x, h * 0.6, z + 0.02)], [h * 0.06, h * 0.045, h * 0.02], BARK, seg=5, n=2)
        ctr = V(x, h * 0.68, z); R = h * 0.3
        m.blob(ctr, R * 0.6, Mat('#%02x%02x%02x' % tuple(int(min(255, c * cc)) for c, cc in zip((40, 58, 26), col)), 0.9, d='leaf'), amp=0.2, seed=seed, seg=6, rings=4)
        for k in range(14):
            d = norm(rng.normal(size=3) + V(0, 0.4, 0)); c = ctr + d * R * rng.uniform(0.5, 0.85)
            rt = norm(np.cross(d, rng.normal(size=3))); up = np.cross(d, rt)
            g = 0.75 + 0.4 * (d[1] * 0.5 + 0.5)
            m.card(c, rt * R * 0.62, up * R * 0.62, cell if cell is not None else 0, norm(d + V(0, 0.5, 0)), tuple(v * g for v in col))


def grove(m, seed, kind, col=(1, 1, 1), cell=None):
    rng = np.random.default_rng(seed)
    for k in range(7):
        a = math.radians(k * 51 + rng.uniform(-12, 12)); r = rng.uniform(0.6, 0.74)
        mini_tree(m, r * math.cos(a), r * math.sin(a), rng.uniform(0.6, 1.0), seed * 10 + k, kind if kind < 2 else k % 2, col, cell)


@model('pieces', ao=0.3)
def grove_a(m): grove(m, 1, 0, (1.2, 1.25, 1.1))
@model('pieces', ao=0.3)
def grove_b(m): grove(m, 2, 1)
@model('pieces', ao=0.3)
def grove_c(m): grove(m, 3, 2, (1.7, 1.0, 0.5))
@model('pieces', ao=0.3)
def grove_d(m): grove(m, 4, 1, (1.0, 1.0, 1.6), 4)


@model('pieces', ao=0.3)
def crags(m):
    rng = np.random.default_rng(8)
    for k in range(7):
        a = math.radians(k * 51 + rng.uniform(-10, 10)); r = rng.uniform(0.66, 0.78); h = rng.uniform(0.15, 0.5)
        with at(m, (r * math.cos(a), -0.02, r * math.sin(a)), ry=rng.uniform(0, 360), rx=rng.uniform(-10, 10)):
            n = 5; ang = np.linspace(0, 6.28, n, endpoint=False); rr = rng.uniform(0.1, 0.17, n)
            P = np.column_stack([rr * np.cos(ang), rr * np.sin(ang)])
            m.slab(P, 0, h, STONE, bev=0.03, top=rng.uniform(0.3, 0.7), bottom=False)


@model('pieces', ao=0.2)
def reeds(m):
    rng = np.random.default_rng(5); R = Mat('#8a8a4a', 0.8, var=0.3)
    for k in range(26):
        a = rng.uniform(0, 6.28); r = rng.uniform(0.5, 0.82); x, z = r * math.cos(a), r * math.sin(a); h = rng.uniform(0.2, 0.45)
        m.cyl((x, -0.05, z), (x + rng.uniform(-0.08, 0.08), h, z + rng.uniform(-0.08, 0.08)), 0.018, R, seg=3, r1=0.002, caps=False)
    for k in range(3):
        a = rng.uniform(0, 6.28); m.blob((0.6 * math.cos(a), 0, 0.6 * math.sin(a)), 0.16, Mat('#4a5a2a', 0.9, d='leaf', var=0.3), sc=(1.3, 0.5, 1), seed=k, seg=8, rings=5)


@model('pieces', ao=0.2)
def stumps(m):
    rng = np.random.default_rng(6); C = Mat('#1e1a18', 0.95, d='bark', var=0.3)
    for k in range(5):
        a = math.radians(k * 72); r = 0.68; x, z = r * math.cos(a), r * math.sin(a); h = rng.uniform(0.3, 0.7)
        m.limb([(x, 0, z), (x + 0.03, h * 0.5, z), (x - 0.02, h, z + 0.04)], [0.06, 0.04, 0.01], C, seg=5, n=2)
        m.cyl((x, h * 0.5, z), (x + 0.15 * math.cos(a + 1), h * 0.8, z + 0.15 * math.sin(a + 1)), 0.025, C, seg=4, r1=0.005)
        m.blob((x, 0.01, z), 0.1, Mat('#ff5a10', 0.9, emit=1.5), sc=(1, 0.2, 1), seg=6, rings=4, seed=k)


@model('pieces', ao=0.2)
def tufts(m):
    rng = np.random.default_rng(9)
    for k in range(4):
        a = rng.uniform(0, 6.28); r = rng.uniform(0.6, 0.78)
        m.blob((r * math.cos(a), 0.02, r * math.sin(a)), rng.uniform(0.06, 0.12), STONE if k % 2 else Mat('#5d7a36', 0.9, d='leaf', var=0.3), sc=(1.2, 0.7, 1), amp=0.3, seed=k, seg=7, rings=5)


@model('pieces', ao=0.2)
def lilies(m):
    rng = np.random.default_rng(11)
    for k in range(5):
        a = rng.uniform(0, 6.28); r = rng.uniform(0.45, 0.75)
        m.turn([(0.1, 0.01), (0, 0.015)], Mat('#4f7a3a', 0.5, d='leaf'), c=(r * math.cos(a), 0, r * math.sin(a)), seg=8, a0=0, a1=320)
    m.blob((0.6, 0, -0.3), 0.14, STONE, sc=(1.2, 0.8, 1), seed=2, seg=8, rings=5)


@model('pieces', ao=0.2)
def trap(m):
    # a deposited card, face down, sealed
    with at(m, (0, 0.02, 0), ry=20):
        m.box((0, 0, 0), (0.42, 0.02, 0.6), Mat('#2a1830', 0.5), bev=0.005)
        m.box((0, 0.012, 0), (0.34, 0.01, 0.52), GOLD, bev=0)
        m.box((0, 0.016, 0), (0.3, 0.01, 0.48), Mat('#2a1830', 0.5), bev=0)
        m.turn([(0.09, 0.02), (0.08, 0.04), (0, 0.045)], TEAMG, seg=10)


@model('pieces', ao=0.4)
def pylon(m):
    # corner post of the great board
    m.turn([(0, -1.2), (0.7, -1.2), (0.7, 0.1), (0.55, 0.25), (0.45, 0.3), (0.4, 1.2), (0.5, 1.3), (0.5, 1.4), (0.3, 1.5), (0, 1.5)], OBSID, seg=6, smooth=20,
           mats=[OBSID, OBSID, GOLD, OBSID, OBSID, GOLD, GOLD, OBSID, OBSID])
    m.grp(1, (0, 2.1, 0))
    m.turn([(0, 1.7), (0.25, 2.1), (0, 2.6)], GLOW, seg=6, smooth=10)
    with at(m, (0, 2.1, 0), rx=75): m.torus((0, 0, 0), 0.45, 0.03, GOLD, seg=28, n=6)


@model('pieces', ao=0.3)
def die(m):
    # an elemental die
    m.box((0, 0, 0), (0.5, 0.5, 0.5), IVORY, bev=0.08)
    for ax in range(3):
        for sg in (-1, 1):
            p = [0, 0, 0]; p[ax] = 0.25 * sg; sc = [1, 1, 1]; sc[ax] = 0.3
            m.sphere(p, 0.09, TEAMG, seg=10, rings=5, sc=sc)


# ------------------------------------------------------------------ other games
@model('pieces', ao=0.3)
def pyramid(m):
    # Four-Colours: a point-hinged pyramid, each face its own colour. Origin at the hinge.
    r, h = 0.62, 0.8
    C = [(r * math.cos(math.radians(45 + 90 * i)), h, r * math.sin(math.radians(45 + 90 * i))) for i in range(4)]
    for i in range(4):
        a, b = V(C[i]), V(C[(i + 1) % 4]); o = V(0, 0.04, 0)
        mid = (a + b + o) / 3; n = norm(np.cross(b - o, a - o))
        if n.dot(mid - V(0, h * 0.7, 0)) < 0: a, b = b, a; n = -n
        m.quad([o, b, a], Mat('#e8e8e8', 0.3, 0.1, tint=0.85))
        m.cyl(o, a, 0.025, GOLD, seg=5)
        m.cyl(a, b, 0.025, GOLD, seg=5)
    top = V(0, h + 0.22, 0)
    for i in range(4):
        a, b = V(C[i]), V(C[(i + 1) % 4])
        n = norm(np.cross(b - a, top - a))
        if n[1] < 0: a, b = b, a
        m.quad([a, b, top], Mat('#ffffff', 0.25, 0.1, tint=1.0))
        m.cyl(a, top, 0.02, GOLD, seg=5)
    m.sphere((0, 0.04, 0), 0.07, GOLD, seg=8, rings=5)


@model('pieces', ao=0.25)
def deploy(m):
    m.turn([(0, 0), (0.5, 0), (0.5, 0.1), (0.42, 0.16), (0.3, 0.2), (0.22, 0.5), (0.3, 0.62), (0.2, 0.72), (0, 0.74)], Mat('#e0d8c8', 0.35, tint=1, d='wood'), seg=6, smooth=30)
    m.turn([(0.235, 0.44), (0.26, 0.46), (0.25, 0.5)], GOLD, seg=6, smooth=30)


@model('pieces', ao=0.25)
def deploy_block(m):
    m.turn([(0, 0), (0.55, 0), (0.55, 0.15), (0.45, 0.22), (0.45, 0.7), (0.52, 0.75), (0.52, 0.9), (0, 0.9)], Mat('#e0d8c8', 0.35, tint=1, d='wood'), seg=6, smooth=30)
    for i, a in radial(m, 6):
        an = math.radians(a)
        with at(m, (0.42 * math.cos(an), 0.98, 0.42 * math.sin(an)), ry=-a): m.box((0, 0, 0), (0.16, 0.18, 0.22), Mat('#e0d8c8', 0.35, tint=1, d='wood'), bev=0.02)
    m.turn([(0.46, 0.4), (0.48, 0.42), (0.48, 0.5), (0.46, 0.52)], GOLD, seg=6, smooth=30)


@model('pieces', ao=0.25)
def stone(m):
    m.turn([(0, 0), (0.36, 0), (0.44, 0.08), (0.44, 0.16), (0.36, 0.26), (0.2, 0.3), (0, 0.31)], Mat('#e8e8e8', 0.2, 0.1, tint=1), seg=20, smooth=60)
    m.turn([(0.2, 0.305), (0.14, 0.315)], GOLD, seg=16)


@model('pieces', ao=0.25)
def heart(m):
    m.turn([(0, 0), (0.45, 0), (0.45, 0.1), (0.3, 0.2), (0.15, 0.3), (0, 0.32)], GOLD, seg=20)
    m.grp(1, (0, 0.7, 0))
    R = Mat('#e01830', 0.15, 0.1, emit=1.2)
    for sx in (-1, 1): m.sphere((sx * 0.14, 0.82, 0), 0.2, R, seg=14, rings=8, sc=(1, 1, 0.75))
    m.turn([(0, 0.4), (0.2, 0.62), (0.3, 0.8), (0, 0.85)], R, seg=16, sx=0.5)
    with at(m, (0, 0.72, 0), rx=80): m.torus((0, 0, 0), 0.45, 0.02, TEAMG, seg=28, n=6)


@model('pieces', ao=0.2)
def mine(m):
    m.turn([(0, 0), (0.3, 0), (0.26, 0.1), (0, 0.16)], IRON, seg=12)
    m.sphere((0, 0.17, 0), 0.07, Mat('#ff4020', 0.3, emit=3), seg=8, rings=5)
    for i, a in radial(m, 6):
        an = math.radians(a); m.cyl((0.2 * math.cos(an), 0.08, 0.2 * math.sin(an)), (0.36 * math.cos(an), 0.2, 0.36 * math.sin(an)), 0.04, IRON, seg=4, r1=0.003)


@model('pieces', ao=0.2)
def wafer(m):
    m.turn([(0, 0), (0.4, 0), (0.42, 0.02), (0.4, 0.04), (0, 0.04)], IVORY, seg=28)
    m.turn([(0.3, 0.042), (0.27, 0.042)], OBSID, seg=28); m.turn([(0.16, 0.043), (0.13, 0.043)], GOLD, seg=20)
    for i, a in radial(m, 12):
        with at(m, (0, 0.043, 0), ry=a): m.box((0.34, 0, 0), (0.06, 0.006, 0.012), OBSID, bev=0)


@model('pieces', ao=0)
def globe(m):
    m.sphere((0, 0, 0), 0.3, Mat('#e8e0d0', 0.25, 0.1, tint=0.8), seg=18, rings=10)
    m.torus((0, 0, 0), 0.3, 0.025, GOLD, seg=24, n=6)
    m.torus((0, 0, 0), 0.3, 0.018, GOLD, seg=24, n=6, axis='x')


@model('pieces', ao=0.3)
def webframe(m):
    # Stricken: an ivory cube frame, 6 units a side, origin at the centre
    e = 3.2
    C = [V(x, y, z) for x in (-e, e) for y in (-e, e) for z in (-e, e)]
    for i, a in enumerate(C):
        m.sphere(a, 0.22, GOLD, seg=12, rings=8)
        for b in C[i + 1:]:
            if (a != b).sum() == 1: m.cyl(a, b, 0.08, IVORY, seg=8)
    m.turn([(0, -e - 0.9), (2.6, -e - 0.9), (2.6, -e - 0.6), (2.2, -e - 0.45), (0.6, -e - 0.4), (0.4, -e - 0.1), (0, -e - 0.1)], WOOD, seg=32)
    for x in (-1, 1):
        for z in (-1, 1): m.limb([(x * 1.8, -e - 0.5, z * 1.8), (x * 2.6, -e - 0.4, z * 2.6), (x * e, -e, z * e)], [0.12, 0.08, 0.08], GOLD, seg=8)


@model('pieces', ao=0.2)
def card(m):
    m.slab(chamfer([(-0.6, -0.9), (0.6, -0.9), (0.6, 0.9), (-0.6, 0.9)], 0.1, 2), 0, 0.03, Mat('#efe6d2', 0.5), bev=0.008)
    m.box((0, 0.032, 0), (1.0, 0.006, 1.6), Mat('#ffffff', 0.4, tint=1), bev=0)
    m.box((0, 0.036, 0), (0.9, 0.006, 1.5), Mat('#efe6d2', 0.5), bev=0)
    m.turn([(0.3, 0.04), (0, 0.045)], Mat('#ffffff', 0.3, 0.3, tint=1), seg=4, sx=1.5, smooth=10)


@model('pieces', ao=0.3)
def token(m):
    # generic marker for tactics objectives
    m.turn([(0, 0), (0.3, 0), (0.25, 0.1), (0, 0.12)], IRON, seg=12)
    m.grp(1, (0, 0.8, 0))
    m.turn([(0, 0.5), (0.2, 0.8), (0, 1.1)], TEAMG, seg=4, smooth=10)
