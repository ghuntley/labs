"""Vegetation, architecture and furnishings for the dioramas."""
import math
import numpy as np
from kit import *
from build import model, Mat, Sculpt, subsurf

BARK = Mat('#5e4a3a', 0.9, d='bark', var=0.2); WOOD = Mat('#7a5236', 0.6, d='wood', var=0.1); DWOOD = Mat('#3e2a1e', 0.5, d='wood', var=0.1)
PWOOD = Mat('#c8a878', 0.55, d='wood', var=0.08); STONE = Mat('#a09888', 0.85, d='stone', var=0.1); DSTONE = Mat('#6a6866', 0.85, d='brick', var=0.12)
MARBLE = Mat('#d8d2c6', 0.3, d='stone', var=0.05); GOLD = Mat('#c9a04e', 0.3, 1, d='metal'); IRON = Mat('#2e2e32', 0.5, 0.8, d='metal')
BRONZE = Mat('#7a5a3a', 0.4, 1, d='metal'); STEEL = Mat('#a0a4ac', 0.35, 0.9, d='metal'); WHITE = Mat('#dcdad4', 0.4, d='stone')
CLOTH = Mat('#e0e0e0', 0.9, tint=1, d='cloth', var=0.06); VELVET = Mat('#c0c0c0', 0.8, tint=1, d='cloth'); LAMP = Mat('#ffcf90', 0.4, emit=3)
GLOWT = Mat('#ffffff', 0.4, emit=1.6, tint=1); ROOF = Mat('#4a5a66', 0.6, 0.2, d='brick', var=0.1); COPPER = Mat('#5a8a7a', 0.5, 0.5, d='metal', var=0.1)
RUST = Mat('#7a4a30', 0.8, 0.4, d='rock', var=0.25); LEAFM = Mat('#3c5a2a', 0.9, d='leaf', var=0.3)


# ------------------------------------------------------------------ vegetation
def canopy(m, rng, ctr, R, n, cell=0, col=(1, 1, 1), sq=(1, 0.8, 1), core=True):
    ctr = V(ctr); sq = V(sq)
    base = {8: (120, 88, 28), 9: (96, 52, 24)}.get(cell, (44, 62, 30))
    if core: m.blob(ctr, R * 0.6, Mat('#%02x%02x%02x' % tuple(int(min(255, c * k)) for c, k in zip(base, col)), 0.95, d='leaf', var=0.3), sc=sq, amp=0.25, seed=int(rng.integers(99)), seg=8, rings=5)
    for k in range(n):
        d = norm(rng.normal(size=3) + V(0, 0.35, 0)); c = ctr + d * R * sq * rng.uniform(0.55, 0.95)
        rt = norm(np.cross(d, rng.normal(size=3))); up = np.cross(d, rt); s = R * rng.uniform(0.42, 0.6)
        g = 0.65 + 0.5 * (d[1] * 0.5 + 0.5)
        m.card(c, rt * s, up * s, cell, norm(d + V(0, 0.6, 0)), tuple(v * g for v in col))


def broadleaf(m, seed, h=6, spread=1.0, cell=0, col=(1, 1, 1), twist=0.3, bark=BARK, clumps=6):
    rng = np.random.default_rng(seed)
    top = V(rng.normal(0, twist), h * 0.45, rng.normal(0, twist))
    m.limb([(0, -0.2, 0), (0, h * 0.15, 0), top * 0.6 + V(twist * 0.5, 0, 0), top], [h * 0.06, h * 0.04, h * 0.033, h * 0.025], bark, seg=8, n=3)
    for k in range(clumps):
        a = k / clumps * 6.283 + rng.uniform(-0.4, 0.4); r = h * 0.24 * spread * rng.uniform(0.7, 1.2) if k else 0
        end = top + V(math.cos(a) * r, h * (0.3 if not k else rng.uniform(0.1, 0.25)), math.sin(a) * r)
        mid = (top + end) / 2 + rng.normal(0, twist * 0.6, 3)
        m.limb([top - V(0, h * 0.05, 0), mid, end], [h * 0.022, h * 0.015, h * 0.006], bark, seg=5, n=3)
        canopy(m, rng, end, h * 0.21 * rng.uniform(0.85, 1.15), 22, cell, col)


@model('world', ao=1.5)
def tree(m): broadleaf(m, 1)
@model('world', ao=1.5)
def tree2(m): broadleaf(m, 2, 7, 0.8, 0, (1.1, 1.05, 0.85))
@model('world', ao=1.5)
def tree_autumn(m): broadleaf(m, 3, 6, 1.0, 9)
@model('world', ao=1.5)
def tree_blossom(m): broadleaf(m, 4, 5, 1.1, 4, (1.1, 1.0, 1.0))
@model('world', ao=1.5)
def tree_twist(m): broadleaf(m, 5, 5.5, 1.3, 0, (0.8, 0.9, 0.8), twist=1.1, bark=Mat('#4a4038', 0.9, d='bark', var=0.2), clumps=5)
@model('world', ao=1.5)
def tree_alien(m): broadleaf(m, 6, 6, 1.0, 0, (1.5, 0.7, 1.6), twist=0.6, bark=Mat('#6a6070', 0.8, d='bark', var=0.2))


def conifer(m, seed, h=8, col=(1.1, 1.2, 1.1), snow=False):
    rng = np.random.default_rng(seed)
    m.cyl((0, -0.2, 0), (0, h, 0), h * 0.035, BARK, seg=7, r1=0.02, caps=False)
    m.turn([(h * 0.1, h * 0.22), (h * 0.05, h * 0.6), (0, h * 0.95)], Mat('#1c2c1e', 0.95, d='leaf'), seg=8)
    L = 12
    for k in range(L):
        t = k / L; r = h * 0.27 * (1 - t * 0.85); y = h * (0.2 + 0.75 * t); n = 9 if t < 0.6 else 6
        for j in range(n):
            a = j / n * 6.283 + k * 0.6 + rng.uniform(-0.2, 0.2); o = V(math.cos(a), 0, math.sin(a)); sd = V(-o[2], 0, o[0])
            up = norm(o + V(0, -0.45, 0)) * r * 0.62; c = V(0, y + r * 0.25, 0) + up
            tilt = V(0, r * 0.18, 0) * (1 if j % 2 else -1)
            g = 0.75 + 0.4 * t
            cc = tuple(v * g for v in col)
            m.card(c, sd * max(r * 0.42, 0.3) + tilt, up, 1, norm(o + V(0, 0.9, 0)), cc)
            if j % 2 == 0: m.card(c, V(0, max(r * 0.3, 0.25), 0), up, 1, norm(o + V(0, 0.9, 0)), cc)
            if snow and j % 3 == 0: m.card(c + V(0, 0.12, 0), sd * max(r * 0.36, 0.25), up * 0.9, 1, (0, 1, 0), (2, 2, 2))
    for j in range(2):
        a = j * 1.57; m.card((0, h * 0.93, 0), (math.cos(a) * h * 0.07, 0, math.sin(a) * h * 0.07), (0, h * 0.1, 0), 1, (0, 1, 0), col)


@model('world', ao=1.5)
def pine(m): conifer(m, 1)
@model('world', ao=1.5)
def pine_snow(m): conifer(m, 2, 8, (1.3, 1.4, 1.9), True)


@model('world', ao=1)
def deadtree(m):
    rng = np.random.default_rng(7); B = Mat('#2a2420', 0.95, d='bark', var=0.3)
    def br(p, d, L, r, k):
        e = p + d * L; m.limb([p, (p + e) / 2 + rng.normal(0, L * 0.08, 3), e], [r, r * 0.8, r * 0.6 if k else 0.01], B, seg=6 if k > 1 else 4, n=2)
        if k:
            for _ in range(2 if k < 3 else 3): br(e, norm(d + rng.normal(0, 0.7, 3) + V(0, 0.3, 0)), L * 0.68, r * 0.6, k - 1)
    br(V(0, -0.2, 0), V(0, 1, 0), 2.4, 0.22, 3)


def frond(m, base, o, L, W, lift, droop, cell, col, n=3):
    """An arching frond built from a strip of cards."""
    if not hasattr(m, 'cards'): m.cards = []
    sd = norm(V(-o[2], 0, o[0])); pts = [V(base) + o * L * t + V(0, L * (lift * t - droop * t * t), 0) for t in np.linspace(0, 1, n + 1)]
    for i in range(n):
        a, b = pts[i], pts[i + 1]; up = (b - a) / 2
        q = np.array([a - sd * W, a + sd * W, b + sd * W, b - sd * W])
        m.cards.append((apply(m.M, q), norm(o * 0.6 + V(0, 1, 0)), cell, col, (i / n, (i + 1) / n)))


def cinder(m, seed, h=12, far=False):
    # tall trunk on an armoured base, branching into a golden crown with pods hanging beneath
    rng = np.random.default_rng(seed); S = Mat('#6e5444', 0.8, d='bark', var=0.15); A = Mat('#3e3430', 0.7, 0.1, d='rock', var=0.2)
    lean = V(rng.normal(0, 0.3), 0, rng.normal(0, 0.3)); top = V(0, h * 0.78, 0) + lean
    m.limb([(0, -0.3, 0), (0.1, h * 0.3, 0), top * 0.65, top], [0.42, 0.27, 0.22, 0.16], S, seg=5 if far else 8, n=2 if far else 4)
    if not far:
        for k in range(5):
            y = k * 0.42; r = 0.8 - k * 0.1
            m.turn([(r, y - 0.2), (r * 1.05, y), (r * 0.62, y + 0.5)], A, seg=10, smooth=30)
        for k in range(5):
            a = k * 1.256 + 0.3; m.limb([(math.cos(a) * 0.4, 0.6, math.sin(a) * 0.4), (math.cos(a) * 1.1, 0.25, math.sin(a) * 1.1), (math.cos(a) * 1.7, -0.2, math.sin(a) * 1.7)], [0.16, 0.12, 0.05], A, seg=5, n=2)
    n = 5
    for k in range(n + 1):
        a = k / n * 6.283 + rng.uniform(-0.3, 0.3); r = h * 0.2 * rng.uniform(0.8, 1.15) if k < n else 0
        end = top + V(math.cos(a) * r, h * (0.16 if k < n else 0.24) * rng.uniform(0.8, 1.2), math.sin(a) * r)
        if not far and k < n: m.limb([top - V(0, h * 0.08, 0), (top + end) / 2 + V(0, 0.3, 0), end], [0.13, 0.09, 0.04], S, seg=5, n=2)
        canopy(m, rng, end, h * 0.15, 7 if far else 14, 8, (1, 1, 1), sq=(1.15, 0.6, 1.15), core=not far or k == n)
        if not far and k < n:
            p = (top + end) / 2 + V(0, -0.1, 0)
            m.cyl(p + V(0, 0.3, 0), p - V(0, 0.3, 0), 0.02, S, seg=4, caps=False)
            m.turn([(0, -1.3), (0.16, -1.15), (0.26, -0.8), (0.2, -0.45), (0.04, -0.25)], Mat('#b8642a', 0.45, emit=0.12, d='skin', var=0.2), c=p, seg=8, smooth=70)


@model('world', ao=1.5)
def cinderbud(m): cinder(m, 8)
@model('world', ao=1.5)
def cinderbud2(m): cinder(m, 18, 14)
@model('world', ao=0)
def cinderfar(m): cinder(m, 28, 13, True)


@model('world', ao=1)
def palm(m):
    m.limb([(0, -0.2, 0), (0.3, 2, 0), (0.8, 4, 0.1), (1.0, 5.5, 0.1)], [0.27, 0.18, 0.15, 0.16], Mat('#8a7458', 0.9, d='bark', var=0.15), seg=8)
    rng = np.random.default_rng(5)
    for k in range(14):
        a = k * 2.4; o = V(math.cos(a), 0, math.sin(a)); g = rng.uniform(0.85, 1.15)
        frond(m, (1.0, 5.5, 0.1), o, rng.uniform(2.6, 3.3), 0.75, 0.9 - (k % 4) * 0.25, 1.1, 6, (g, g, g))
    for k in range(4): m.sphere((1.0 + 0.2 * math.cos(k * 1.6), 5.3, 0.1 + 0.2 * math.sin(k * 1.6)), 0.13, Mat('#5a4a2a', 0.7), seg=6, rings=4)


@model('world', ao=0.6)
def bush(m): canopy(m, np.random.default_rng(11), (0, 0.55, 0), 0.85, 24)
@model('world', ao=0.6)
def bush_flower(m): canopy(m, np.random.default_rng(12), (0, 0.5, 0), 0.75, 16, 4)
@model('world', ao=0.6)
def hedge(m):
    rng = np.random.default_rng(13)
    m.box((0, 0.5, 0), (2.0, 1.0, 0.7), LEAFM, bev=0.15)
    for k in range(22):
        c = V(rng.uniform(-1, 1), rng.uniform(0.2, 1.05), rng.uniform(-0.38, 0.38)); d = norm(c - V(c[0] * 0.8, 0.4, 0) + V(0, 0.01, 0))
        rt = norm(np.cross(d, V(0.3, 0.1, 0.9))); m.card(c, rt * 0.35, np.cross(d, rt) * 0.35, 0, norm(d + V(0, 0.5, 0)), (0.9, 1, 0.9))


def tuft(m, cell, s=0.5, col=(1, 1, 1), n=3):
    for k in range(n):
        a = k * math.pi / n; m.card((0, s * 0.95, 0), (math.cos(a) * s, 0, math.sin(a) * s), (0, s, 0), cell, (0, 1, 0), col)


@model('world')
def grass(m): tuft(m, 2, 0.4)
@model('world')
def drygrass(m): tuft(m, 11, 0.45)
@model('world')
def wildflowers(m): tuft(m, 10, 0.4)
@model('world')
def fern(m): tuft(m, 3, 0.6)
@model('world')
def scrub(m): tuft(m, 5, 0.7)
@model('world')
def fronds(m): tuft(m, 7, 0.8)
@model('world')
def tinder(m): tuft(m, 7, 0.6, (1.3, 1.1, 0.6))
@model('world', ao=0.6)
def goldbush(m): canopy(m, np.random.default_rng(14), (0, 0.5, 0), 0.8, 16, 8, (0.9, 0.85, 0.8))
@model('world', ao=0)
def treefar(m):
    rng = np.random.default_rng(15); m.cyl((0, -0.5, 0), (0, 3, 0), 0.3, BARK, seg=5, caps=False)
    canopy(m, rng, (0, 4.2, 0), 2.4, 14); canopy(m, rng, (1.2, 3.4, 0.5), 1.6, 6, core=False)
@model('world', ao=0.5)
def potplant(m):
    rng = np.random.default_rng(16)
    m.turn([(0, 0), (0.22, 0), (0.3, 0.1), (0.34, 0.5), (0.3, 0.52), (0, 0.48)], WHITE, seg=16, smooth=60)
    for k in range(11):
        a = k * 2.4; frond(m, (0, 0.45, 0), V(math.cos(a), 0, math.sin(a)), rng.uniform(0.6, 1.0), 0.28, 1.9 - (k % 4) * 0.3, 1.2, 6, (0.9, 1, 0.9))


@model('world', ao=0.5)
def topiary(m):
    m.turn([(0, 0), (0.3, 0), (0.4, 0.5), (0.45, 0.55), (0.45, 0.62), (0, 0.62)], STONE, seg=12)
    m.cyl((0, 0.6, 0), (0, 1.2, 0), 0.05, BARK, seg=5)
    m.blob((0, 1.5, 0), 0.5, LEAFM, amp=0.08, seg=12, rings=8); m.blob((0, 2.2, 0), 0.3, LEAFM, amp=0.08, seg=10, rings=6, seed=2)


@model('world', ao=0.5)
def flowers(m):
    rng = np.random.default_rng(3)
    m.box((0, 0.2, 0), (2, 0.4, 0.8), STONE, bev=0.04); m.box((0, 0.41, 0), (1.8, 0.04, 0.6), Mat('#3a2a20', 1), bev=0)
    for k in range(8): canopy(m, rng, (-0.8 + k * 0.23, 0.6, rng.uniform(-0.15, 0.15)), 0.3, 5, 4, core=False)


# ------------------------------------------------------------------ architecture
@model('world', ao=1.5)
def turret(m):
    # Ikroh turret with cupola
    W = Mat('#b8a890', 0.8, d='stone', var=0.06)
    m.turn([(0, 0), (2.2, 0), (2.0, 0.6), (2.0, 7), (2.3, 7.2), (2.3, 7.6), (0, 7.6)], W, seg=20)
    for k in range(6):
        with at(m, ry=k * 60):
            for y in (2.2, 5): m.box((2.0, y, 0), (0.08, 1.3, 0.6), LAMP(emit=1.2), bev=0); m.box((2.02, y - 0.72, 0), (0.2, 0.12, 0.8), STONE, bev=0.02)
    for k in range(8):
        a = k * math.pi / 4; m.cyl((1.8 * math.cos(a), 7.6, 1.8 * math.sin(a)), (1.8 * math.cos(a), 9.2, 1.8 * math.sin(a)), 0.12, W, seg=6)
    m.turn([(1.2, 7.6), (1.2, 9.2), (0, 9.2)], LAMP(emit=0.8), seg=12)
    m.turn([(2.2, 9.2), (2.2, 9.4), (1.9, 9.6), (1.8, 10.4), (1.3, 11.2), (0.5, 11.8), (0.15, 12.4), (0, 13.5)], COPPER, seg=20, smooth=60)


@model('world', ao=2)
def spire(m):
    # imperial palace spire
    S = Mat('#b8a888', 0.7, d='stone', var=0.08)
    m.turn([(0, 0), (3, 0), (2.6, 8), (3, 8.3), (3, 8.8), (2.2, 9), (1.9, 15), (2.3, 15.3), (2.3, 15.7), (1.6, 16), (0, 16)], S, seg=8, smooth=20)
    m.turn([(1.7, 16), (2.0, 17), (1.6, 18.5), (0.7, 20.5), (0.25, 23), (0, 27)], GOLD, seg=16, smooth=60)
    for k in range(8):
        with at(m, ry=k * 45 + 22.5):
            m.box((2.62, 4.5, 0), (0.1, 3, 0.6), LAMP(emit=1.5), bev=0); m.box((1.95, 12, 0), (0.1, 2.6, 0.45), LAMP(emit=1.5), bev=0)
            m.cyl((2.8, 8.8, 0), (2.8, 10.5, 0), 0.2, GOLD, seg=5, r1=0.02); m.cyl((2.15, 15.7, 0), (2.15, 17, 0), 0.15, GOLD, seg=5, r1=0.02)


@model('world', ao=2)
def dome(m):
    S = Mat('#c8b898', 0.7, d='stone', var=0.06)
    m.turn([(0, 0), (6, 0), (6, 5), (6.4, 5.2), (6.4, 5.6), (5.6, 5.6)], S, seg=28)
    prof = [(5.6 * math.cos(a), 5.6 + 5.2 * math.sin(a)) for a in np.linspace(0, math.pi / 2, 10)]
    m.turn(prof, GOLD(col='#b89048', rough=0.4), seg=28, smooth=60)
    for k in range(14):
        a = k / 14 * 6.283
        m.tube([(r * 1.01 * math.cos(a), y, r * 1.01 * math.sin(a)) for r, y in prof[:-1]], 0.1, S, seg=4)
        with at(m, ry=-math.degrees(a) + 12): m.box((6.0, 2.6, 0), (0.1, 2.4, 0.9), LAMP(emit=1.2), bev=0)
    m.turn([(0.8, 10.6), (0.8, 12), (1, 12.1), (0, 14)], S, seg=10)


@model('world', ao=2)
def keep(m):
    # Castle Klaff tower
    m.turn([(0, 0), (3.4, 0), (3, 2), (3, 11), (3.5, 11.6), (3.5, 12.6), (3.0, 12.6), (3.0, 12.2), (0, 12.2)], DSTONE, seg=16, smooth=30)
    for k in range(12):
        with at(m, ry=k * 30): m.box((3.25, 13, 0), (0.5, 0.9, 0.9), DSTONE, bev=0.05)
    for k in range(6):
        with at(m, ry=k * 60 + 15): m.box((3.0, 7 + (k % 2) * 2, 0), (0.1, 1.4, 0.3), Mat('#ff9030', emit=2), bev=0)
    m.turn([(2.4, 12.2), (2.6, 12.4), (1.6, 14.5), (0, 18)], Mat('#3a3a40', 0.6, 0.2, d='brick'), seg=16)
    m.cyl((0, 17.5, 0), (0, 21, 0), 0.06, IRON, seg=5); m.box((0.8, 20.4, 0), (1.6, 0.9, 0.04), Mat('#8a1018', 0.9, d='cloth'), bev=0)


@model('world', ao=2)
def tower(m):
    # slender Culture tower
    W = Mat('#d8dce0', 0.4, d='stone')
    m.stack([(0, 3, 3), (6, 2.2, 2.2), (14, 2.0, 2.0), (20, 2.6, 2.6), (22, 1.5, 1.5), (26, 0.1, 0.1)], W, n=16, smooth=60)
    for y, r in ((6, 3.4), (11, 3.0), (16, 3.2), (20, 3.8)):
        m.turn([(2, y - 0.4), (r, y), (r, y + 0.3), (2, y + 0.4)], W, seg=20)
        m.turn([(2.25 if y < 18 else 2.6, y + 0.5), (2.2 if y < 18 else 2.4, y + 1.8)], LAMP(emit=1.0), seg=16)
        m.torus((0, y + 0.5, 0), r - 0.3, 0.3, LEAFM, seg=20, n=5)


def block(m, seed, w, d, h, col):
    rng = np.random.default_rng(seed); C = Mat(col, 0.85, d='stone', var=0.1); Wn = Mat('#ffc070', emit=1.4); Dk = Mat('#1a1c22', 0.3, 0.5)
    m.box((0, h / 2, 0), (w, h, d), C, bev=0.1, bottom=False); m.box((0, h + 0.2, 0), (w + 0.3, 0.4, d + 0.3), C(col='#4a4644'), bev=0.05)
    for f in range(4):
        L, o = (w, d / 2) if f % 2 == 0 else (d, w / 2)
        with at(m, ry=f * 90):
            for y in np.arange(1.8, h - 1, 3):
                for x in np.arange(-L / 2 + 1.2, L / 2 - 0.8, 2):
                    m.quad([(x - 0.5, y - 0.7, o + 0.03), (x + 0.5, y - 0.7, o + 0.03), (x + 0.5, y + 0.7, o + 0.03), (x - 0.5, y + 0.7, o + 0.03)], Wn if rng.random() < 0.35 else Dk)
    m.box((w * 0.15, h + 1.2, 0), (w * 0.3, 2, d * 0.3), C, bev=0.05); m.cyl((-w * 0.25, h, d * 0.2), (-w * 0.25, h + 2.5, d * 0.2), 0.8, RUST, seg=10)


@model('world', ao=2)
def block1(m): block(m, 1, 8, 8, 16, '#6e665e')
@model('world', ao=2)
def block2(m): block(m, 2, 10, 7, 10, '#7a6a5a')
@model('world', ao=2)
def block3(m): block(m, 3, 7, 7, 24, '#5a5c62')


@model('world', ao=1)
def shack(m):
    rng = np.random.default_rng(4); T1 = Mat('#7a6a58', 0.9, d='wood', var=0.2); C = Mat('#8a8a88', 0.6, 0.5, d='metal', var=0.2)
    m.box((0, 1.2, 0), (3.2, 2.4, 2.6), T1, bev=0.03, bottom=False)
    m.box((0, 2.6, 0), (3.8, 0.08, 3.3), RUST, bev=0, R=rot('x', 10))
    for k in range(9): m.box((-1.7 + k * 0.42, 2.66, 0), (0.08, 0.06, 3.3), C if k % 3 else RUST, bev=0, R=rot('x', 10))
    m.box((-0.6, 1.0, 1.31), (0.9, 2.0, 0.05), Mat('#4a5a6a', 0.8, d='wood'), bev=0); m.box((0.8, 1.5, 1.31), (0.7, 0.6, 0.05), LAMP(emit=1.0), bev=0)
    m.box((1.62, 1.3, 0.2), (0.05, 1.4, 1.6), C, bev=0, R=rot('x', 6)); m.cyl((1, 2.6, -0.8), (1, 3.6, -0.8), 0.1, IRON, seg=6)
    m.box((0, 2.1, 1.9), (2.6, 0.04, 1.2), CLOTH, bev=0, R=rot('x', 15))
    for x in (-1.2, 1.2): m.cyl((x, 0, 2.45), (x, 1.95, 2.45), 0.04, WOOD, seg=5)


@model('world', ao=1)
def house(m):
    # village house
    W = Mat('#d8ccb4', 0.85, d='stone', var=0.06); R = Mat('#9a5a40', 0.8, d='brick', var=0.1)
    m.box((0, 2, 0), (6, 4, 5), W, bev=0.05, bottom=False)
    m.fin([(-3, 3.9), (3, 3.9), (0, 6.2)], -3.4, 3.4, R, bev=0.05)
    m.box((1.8, 5.6, -1), (0.7, 2, 0.7), STONE, bev=0.03)
    m.box((0, 1.1, 2.52), (1.1, 2.2, 0.08), DWOOD, bev=0.02)
    for x in (-2, 2):
        for z in (-2.52, 2.52): m.box((x, 2.3, z), (1, 1.3, 0.08), LAMP(emit=0.9), bev=0); m.box((x, 1.6, z), (1.2, 0.1, 0.25), STONE, bev=0)
    for x in (-3.02, 3.02): m.box((x, 2.3, 0), (0.08, 1.3, 1), LAMP(emit=0.9), bev=0)


@model('world', ao=1)
def stall(m):
    m.box((0, 0.5, 0), (2.6, 1.0, 1.0), WOOD, bev=0.03)
    for x in (-1.3, 1.3):
        for z in (-0.6, 0.6): m.cyl((x, 0, z), (x, 2.5 if z < 0 else 2.2, z), 0.05, WOOD, seg=5)
    for k in range(8): m.box((-1.31 + k * 0.375, 2.38, 0.1), (0.375, 0.04, 1.8), CLOTH if k % 2 else Mat('#e8e0d0', 0.9, d='cloth'), bev=0, R=rot('x', 14))
    rng = np.random.default_rng(2)
    for k in range(14): m.sphere((rng.uniform(-1.1, 1.1), 1.08, rng.uniform(-0.35, 0.35)), rng.uniform(0.08, 0.14), Mat(['#c04030', '#e0a030', '#60a040', '#8040a0'][k % 4], 0.5), seg=6, rings=4)


@model('world', ao=1.5)
def marquee(m):
    # open-sided pavilion tent, 10 x 8
    C = Mat('#e8e0cc', 0.9, d='cloth', var=0.04)
    for x in (-5, 0, 5):
        for z in (-4, 4): m.cyl((x, 0, z), (x, 3.2, z), 0.08, PWOOD, seg=6)
    def R4(y, w, d): return [(w, y, d), (-w, y, d), (-w, y, -d), (w, y, -d)]
    m.loft([R4(3.2, 5.5, 4.5), R4(3.7, 4.6, 3.6), R4(4.6, 3.2, 2.0), R4(5.8, 2.0, 0.05)], C, cap0=False, smooth=20)
    m.loft([R4(3.19, 5.5, 4.5), R4(3.69, 4.6, 3.6), R4(4.59, 3.2, 2.0), R4(5.79, 2.0, 0.05)], C(col='#b8b0a0'), cap0=False, cap1=False, smooth=20, flip=True)
    m.loft([R4(2.85, 5.5, 4.5), R4(3.2, 5.5, 4.5)], CLOTH, cap0=False, cap1=False, smooth=10)
    for x in (-2, 2): m.cyl((x, 5.7, 0), (x, 6.8, 0), 0.04, GOLD, seg=5); m.quad([(x, 6.8, 0), (x, 6.4, 0), (x + 0.8, 6.6, 0)], CLOTH, True)


@model('world', ao=1.5)
def pavilion(m):
    for k in range(8):
        a = k * math.pi / 4; x, z = 3 * math.cos(a), 3 * math.sin(a)
        m.cyl((x, 0.3, z), (x, 3.4, z), 0.14, MARBLE, seg=8)
    m.turn([(0, 0), (3.6, 0), (3.6, 0.3), (0, 0.3)], STONE, seg=8, smooth=10)
    m.turn([(3.5, 3.4), (3.6, 3.6), (2.5, 4.2), (1.2, 5.0), (0.2, 5.8), (0, 6.4)], Mat('#8a4a3a', 0.7, d='brick', var=0.1), seg=8, smooth=10)
    m.turn([(0, 3.4), (3.5, 3.4)], DWOOD, seg=8)


@model('world', ao=1)
def pergola(m):
    rng = np.random.default_rng(5)
    for x in (-2.5, 2.5):
        for z in (-1.8, 1.8): m.box((x, 1.4, z), (0.2, 2.8, 0.2), PWOOD, bev=0.02)
        m.box((x, 2.85, 0), (0.15, 0.2, 4.4), PWOOD, bev=0.02)
    for k in range(9): m.box((0, 3.0, -2 + k * 0.5), (6, 0.12, 0.08), PWOOD, bev=0.01)
    for k in range(7): canopy(m, rng, (rng.uniform(-2.5, 2.5), 3.15, rng.uniform(-1.8, 1.8)), 0.9, 8, 4 if k % 2 else 0, sq=(1, 0.35, 1), core=False)


@model('world', ao=1)
def fountain(m):
    m.turn([(0, 0), (2.4, 0), (2.4, 0.6), (2.5, 0.65), (2.5, 0.75), (2.2, 0.75), (2.2, 0.3), (0, 0.3)], MARBLE, seg=28)
    m.turn([(2.2, 0.6), (0, 0.6)], Mat('#2a6a80', 0.05, 0.4), seg=28)
    m.turn([(0.5, 0.3), (0.3, 1.0), (0.25, 1.6), (1.2, 1.9), (1.25, 2.05), (1.1, 2.05), (0.2, 1.95), (0.15, 2.7), (0.5, 2.9), (0.5, 3.0), (0.1, 3.0), (0.08, 3.4), (0, 3.5)], MARBLE, seg=20)
    m.turn([(1.1, 2.02), (0, 2.02)], Mat('#2a6a80', 0.05, 0.4), seg=20)


@model('world', ao=1.5)
def gate(m):
    # jewelled palace gate
    for sx in (-1, 1):
        m.box((sx * 3.4, 3.5, 0), (1.4, 7, 1.4), MARBLE, bev=0.08); m.box((sx * 3.4, 7.2, 0), (1.8, 0.5, 1.8), GOLD, bev=0.08)
        m.turn([(0.6, 7.4), (0.7, 8), (0, 9.5)], GOLD, c=(sx * 3.4, 0, 0), seg=10)
    m.torus((0, 6, 0), 3.0, 0.3, GOLD, seg=20, n=8, a0=0, a1=180, axis='z')
    rng = np.random.default_rng(1)
    for k in range(13):
        a = k / 12 * math.pi; m.sphere((3 * math.cos(a), 6 + 3 * math.sin(a), 0.3), 0.16, Mat(['#ff2040', '#20e080', '#4080ff'][k % 3], 0.1, emit=1.5), seg=8, rings=5)
    for k in range(-6, 7):
        x = k * 0.42; top = 6 + math.sqrt(max(0, 9 - x * x))
        if abs(k) > 3: m.cyl((x, 0, 0), (x, top, 0), 0.05, GOLD, seg=5)


@model('world', ao=1)
def portcullis(m):
    for k in range(-5, 6): m.box((k * 0.5, 2.5, 0), (0.12, 5, 0.12), IRON, bev=0.01); m.cyl((k * 0.5, 0, 0), (k * 0.5, -0.3, 0), 0.07, IRON, seg=4, r1=0.01)
    for y in (0.6, 1.6, 2.6, 3.6, 4.6): m.box((0, y, 0), (5.4, 0.12, 0.16), IRON, bev=0.01)


@model('world', ao=1.5)
def gasometer(m):
    R, H = 6, 10
    m.turn([(0, 0), (R - 0.6, 0), (R - 0.6, H * 0.7), (R * 0.6, H * 0.78), (0, H * 0.8)], Mat('#6a5a50', 0.7, 0.5, d='panel', var=0.15), seg=28)
    for k in range(12):
        a = k / 12 * 6.283; m.cyl((R * math.cos(a), 0, R * math.sin(a)), (R * math.cos(a), H, R * math.sin(a)), 0.15, RUST, seg=5)
        b = (k + 1) / 12 * 6.283
        for y in (0, H / 2): m.cyl((R * math.cos(a), y, R * math.sin(a)), (R * math.cos(b), y + H / 2, R * math.sin(b)), 0.05, RUST, seg=4, caps=False)
    for y in (H / 2, H): m.torus((0, y, 0), R, 0.12, RUST, seg=28, n=4)


@model('world', ao=1.5)
def viaduct(m):
    # one 12 m span along x, deck at y=12
    S = Mat('#8a8070', 0.9, d='brick', var=0.1)
    m.box((0, 11.5, 0), (12, 1, 4), S, bev=0.05)
    for sx in (-1, 1):
        m.box((sx * 5.4, 5.5, 0), (1.2, 11, 3.6), S, bev=0.05, bottom=False)
        pts = [(sx * 4.8, 11)] + [(sx * 4.8 * math.cos(a), 6.5 + 4.3 * math.sin(a)) for a in np.linspace(0, math.pi / 2, 8)]
        m.prism(pts, 3.4, S, h0=-1.7, bev=0)
    for sz in (-1, 1): m.box((0, 12.4, sz * 1.85), (12, 0.8, 0.3), S, bev=0.03)
    m.box((0, 12.02, 0), (12, 0.04, 2.6), Mat('#2a5a70', 0.05, 0.4), bev=0)


@model('world', ao=1)
def cistern(m):
    m.turn([(0, 0), (3, 0), (3, 4), (3.2, 4.1), (3.2, 4.4), (0, 5.2)], DSTONE, seg=20)
    for y in (1, 3): m.torus((0, y, 0), 3.02, 0.08, IRON, seg=24, n=4)


@model('world', ao=1)
def stand(m):
    # hunting stand
    for x in (-2, 2):
        for z in (-1.5, 1.5): m.cyl((x, 0, z), (x, 6, z), 0.12, WOOD, seg=6)
    m.box((0, 3, 0), (4.6, 0.2, 3.6), WOOD, bev=0.03)
    for z in (-1.7, 1.7): m.box((0, 4, z), (4.6, 0.1, 0.1), WOOD, bev=0)
    for x in (-2.2, 2.2): m.box((x, 4, 0), (0.1, 0.1, 3.6), WOOD, bev=0)
    for x in np.linspace(-2.2, 2.2, 9): m.box((x, 3.5, 1.7), (0.06, 1, 0.06), WOOD, bev=0)
    m.fin([(-2.2, 5.9), (2.2, 5.9), (0, 7)], -2.6, 2.6, CLOTH, bev=0.02)
    for k in range(10): m.box((3.2 - (0.3 + k * 0.3) * 0.29, 0.3 + k * 0.3, 0), (0.05, 0.05, 0.8), WOOD, bev=0)
    for z in (-0.4, 0.4): m.cyl((3.2, 0, z), (2.3, 3.1, z), 0.05, WOOD, seg=5)


@model('world', ao=0.5)
def fence(m):
    for x in (-1.5, 0, 1.5): m.cyl((x, 0, 0), (x, 1.8, 0), 0.09, WOOD, seg=6, r1=0.06)
    for y in (0.6, 1.1, 1.6): m.box((0, y, 0.08), (3.1, 0.12, 0.06), WOOD, bev=0.01)


@model('world', ao=0.8)
def palanquin(m):
    m.box((0, 0.9, 0), (1.6, 0.2, 2.2), DWOOD, bev=0.03); m.box((0, 1.15, 0), (1.3, 0.3, 1.8), VELVET, bev=0.1)
    for x in (-0.75, 0.75):
        m.cyl((x * 1.2, 0.9, -2.6), (x * 1.2, 0.9, 2.6), 0.05, GOLD, seg=6)
        for z in (-1, 1): m.cyl((x, 1, z), (x, 2.6, z), 0.05, GOLD, seg=6)
    m.stack([(2.6, 1.0, 1.3), (2.8, 0.9, 1.2), (3.3, 0.2, 0.3)], CLOTH, n=12, pw=4)


# ------------------------------------------------------------------ furnishings
@model('world', ao=0.8)
def throne(m):
    m.box((0, 0.15, 0), (2.4, 0.3, 2), DSTONE, bev=0.04); m.box((0, 0.45, -0.1), (1.8, 0.3, 1.5), DSTONE, bev=0.04)
    m.box((0, 0.85, -0.2), (1.0, 0.5, 0.8), IRON, bev=0.04); m.box((0, 1.14, -0.15), (0.8, 0.1, 0.65), Mat('#7a0c14', 0.8, d='cloth'), bev=0.03)
    m.prism([(-0.5, 0.6), (0.5, 0.6), (0.55, 2.4), (0.3, 2.8), (0, 3.4), (-0.3, 2.8), (-0.55, 2.4)], 0.15, IRON, h0=-0.65, bev=0.03)
    m.prism([(-0.35, 1.2), (0.35, 1.2), (0.38, 2.3), (0, 2.9), (-0.38, 2.3)], 0.04, Mat('#7a0c14', 0.8, d='cloth'), h0=-0.5, bev=0.01)
    for sx in (-1, 1): m.box((sx * 0.5, 1.35, -0.2), (0.12, 0.1, 0.8), GOLD, bev=0.02); m.cyl((sx * 0.5, 1.0, 0.15), (sx * 0.5, 1.35, 0.15), 0.05, GOLD, seg=6); m.cyl((sx * 0.55, 2.3, -0.58), (sx * 0.7, 3.1, -0.58), 0.06, GOLD, seg=5, r1=0.005)


@model('world', ao=0.5)
def highseat(m):
    # the high stoolseat of an Azad player
    for k in range(4):
        a = k * math.pi / 2 + 0.78; m.cyl((0.45 * math.cos(a), 0, 0.45 * math.sin(a)), (0.25 * math.cos(a), 1.1, 0.25 * math.sin(a)), 0.035, DWOOD, seg=6)
    m.torus((0, 0.6, 0), 0.36, 0.02, GOLD, seg=16, n=5)
    m.turn([(0, 1.08), (0.32, 1.08), (0.34, 1.14), (0.3, 1.2), (0, 1.2)], VELVET, seg=16)
    m.turn([(0.33, 1.15), (0.36, 1.9)], DWOOD, seg=10, a0=120, a1=240); m.turn([(0.34, 1.9), (0.31, 1.15)], VELVET, seg=10, a0=120, a1=240)


@model('world', ao=0.5)
def gametable(m):
    m.turn([(0, 0), (0.4, 0), (0.35, 0.06), (0.1, 0.15), (0.08, 0.6), (0.3, 0.7), (0.75, 0.72), (0.75, 0.78), (0, 0.78)], DWOOD, seg=20)
    m.turn([(0.55, 0.785), (0, 0.785)], Mat('#c8b088', 0.5, d='wood'), seg=6)
    rng = np.random.default_rng(3)
    for k in range(12):
        a, r = rng.uniform(0, 6.28), rng.uniform(0, 0.42)
        m.turn([(0.035, 0.785), (0.02, 0.86), (0, 0.9)], Mat('#202020' if k % 2 else '#e8e0d0', 0.3), c=(r * math.cos(a), 0, r * math.sin(a)), seg=6)


@model('world', ao=0.5)
def cardtable(m):
    m.box((0, 0.75, 0), (1.8, 0.06, 1.1), DWOOD, bev=0.02); m.box((0, 0.785, 0), (1.6, 0.01, 0.9), Mat('#2a5a40', 0.9, d='cloth'), bev=0)
    for x in (-0.8, 0.8):
        for z in (-0.45, 0.45): m.cyl((x, 0, z), (x, 0.73, z), 0.04, DWOOD, seg=6)
    rng = np.random.default_rng(8)
    for k in range(14): m.box((rng.uniform(-0.7, 0.7), 0.795 + k * 0.001, rng.uniform(-0.35, 0.35)), (0.09, 0.004, 0.13), Mat('#f0e8d8' if k % 3 else '#a02030', 0.5), bev=0, R=rot('y', rng.uniform(0, 180)))


@model('world', ao=0.8)
def hearth(m):
    S = Mat('#8a8074', 0.85, d='stone', var=0.12)
    for sx in (-1, 1): m.box((sx * 1.1, 0.8, 0), (0.5, 1.6, 0.8), S, bev=0.04)
    m.box((0, 1.75, 0), (2.9, 0.35, 0.9), S, bev=0.05); m.cyl((-1.55, 2.0, 0.42), (1.55, 2.0, 0.42), 0.1, S, seg=8); m.box((0, 2.0, 0), (3.1, 0.16, 1.0), S, bev=0.03)
    m.box((0, 3.6, -0.1), (2.4, 3.1, 0.6), S, bev=0.04, top=0.8)
    m.box((0, 0.8, -0.3), (1.8, 1.6, 0.2), Mat('#1a1614', 1, d='brick'), bev=0); m.box((0, 0.05, 0.5), (3.2, 0.1, 1.4), S, bev=0.02)
    for k in range(3): m.cyl((-0.5, 0.22 + (k == 2) * 0.15, -0.05 + k * 0.12 - (k == 2) * 0.18), (0.5, 0.25 + (k == 2) * 0.15, 0.05 + k * 0.1 - (k == 2) * 0.15), 0.09, BARK, seg=6)
    m.box((0, 0.13, 0.05), (1.1, 0.06, 0.4), Mat('#ff5010', emit=2.5), bev=0)


@model('world', ao=0.4)
def brazier(m):
    for k in range(3):
        a = k * 2.094; m.limb([(0.4 * math.cos(a), 0, 0.4 * math.sin(a)), (0.15 * math.cos(a), 0.5, 0.15 * math.sin(a)), (0.3 * math.cos(a), 0.95, 0.3 * math.sin(a))], [0.03, 0.03, 0.03], IRON, seg=5)
    m.turn([(0, 0.85), (0.25, 0.88), (0.45, 1.1), (0.47, 1.15), (0.42, 1.15), (0.3, 1.05), (0, 1.05)], IRON, seg=14)
    m.blob((0, 1.08, 0), 0.33, Mat('#ff5a10', emit=3), sc=(1, 0.3, 1), seg=8, rings=4)


@model('world', ao=0.3)
def candelabra(m):
    m.turn([(0, 0), (0.25, 0), (0.2, 0.05), (0.04, 0.2), (0.03, 1.5), (0.08, 1.55), (0, 1.6)], GOLD, seg=10)
    for k in range(5):
        a = k * 1.2566; x, z = (0.3 * math.cos(a), 0.3 * math.sin(a)) if k else (0, 0); y = 1.6 if k else 1.75
        if k: m.limb([(0, 1.4, 0), (x * 0.7, 1.42, z * 0.7), (x, y, z)], [0.015, 0.015], GOLD, seg=4, n=2)
        m.cyl((x, y, z), (x, y + 0.2, z), 0.025, Mat('#f0e8d0', 0.5), seg=6); m.sphere((x, y + 0.25, z), 0.03, Mat('#ffb050', emit=5), seg=6, rings=4, sc=(1, 1.6, 1))


@model('world', ao=0, ground=None)
def paperlamp(m):
    m.turn([(0, -0.25), (0.14, -0.22), (0.22, -0.05), (0.22, 0.05), (0.14, 0.22), (0, 0.25)], Mat('#ffffff', 0.8, emit=1.3, tint=1), seg=10, smooth=70)
    for y in (-0.25, 0.25): m.cyl((0, y - 0.02, 0), (0, y + 0.02, 0), 0.1, DWOOD, seg=8)


@model('world', ao=0.3)
def banner(m):
    # standing pole banner
    m.cyl((0, 0, 0), (0, 5, 0), 0.05, IRON, seg=6); m.cyl((-0.7, 4.7, 0.06), (0.7, 4.7, 0.06), 0.03, GOLD, seg=5); m.sphere((0, 5.08, 0), 0.1, GOLD, seg=8, rings=5)
    flag(m, 4.7, 0.08, 1.2, 3.0)


def flag(m, top, z, w, h):
    n, k = 6, 10
    P = lambda i, j: V(-w / 2 + w * i / n, top - h * j / k + (0.4 * (1 - abs(i / n * 2 - 1)) if j == k else 0), z + 0.06 * math.sin(i * 1.3 + j * 0.5) * (j / k + 0.2))
    for i in range(n):
        for j in range(k):
            mat = GOLD(metal=0.5, rough=0.5) if j in (1, k - 2) or (abs(i - 2.5) < 1 and 4 <= j <= 5) else CLOTH
            m.quad([P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), P(i, j)], mat, True)


@model('world', ao=0)
def wallbanner(m):
    m.cyl((-0.9, 4, 0.05), (0.9, 4, 0.05), 0.04, GOLD, seg=6); flag(m, 4, 0.06, 1.6, 4)








def cushion(m, c, size, mat, r=0.12):
    """A soft rounded block."""
    sx, sy, sz = size; r = min(r, sy * 0.45)
    secs = []
    for t, k in ((0, 0.9), (0.15, 0.98), (0.5, 1.0), (0.85, 0.98), (1, 0.9)):
        secs.append((c[1] - sy / 2 + sy * t, sx / 2 * k, sz / 2 * k, c[0], c[2]))
    return m.stack(secs, mat, n=20, pw=5, smooth=70)


@model('world', ao=0.5)
def couch(m):
    # deep modern couch
    C = VELVET(col='#d0d0d0', rough=0.85)
    cushion(m, (0, 0.24, 0), (2.6, 0.26, 1.0), C); cushion(m, (0, 0.62, -0.4), (2.6, 0.62, 0.24), C)
    for sx in (-1, 1):
        cushion(m, (sx * 1.2, 0.42, 0), (0.26, 0.56, 1.0), C); cushion(m, (sx * 0.54, 0.45, 0.08), (1.06, 0.18, 0.8), C); cushion(m, (sx * 0.54, 0.72, -0.24), (1.0, 0.42, 0.16), C)
        for sz in (-1, 1): m.cyl((sx * 1.1, 0, sz * 0.38), (sx * 1.1, 0.12, sz * 0.38), 0.03, DWOOD, seg=6)
    with at(m, (0.85, 0.68, -0.08), rz=-15, rx=-15): cushion(m, (0, 0, 0), (0.4, 0.36, 0.14), Mat('#b89a6a', 0.9, d='cloth'))


@model('world', ao=0.5)
def desk(m):
    m.box((0, 0.76, 0), (1.8, 0.06, 0.9), WOOD, bev=0.02)
    for sx in (-1, 1): m.box((sx * 0.65, 0.37, 0), (0.45, 0.74, 0.8), WOOD, bev=0.02)
    m.box((0, 0.795, 0.05), (0.7, 0.01, 0.4), Mat('#60a0ff', emit=1.2), bev=0)
    for k in range(4): m.box((0.6, 0.82 + k * 0.05, -0.2), (0.3, 0.045, 0.22), Mat(['#7a2a2a', '#2a4a6a', '#4a6a3a', '#8a6a3a'][k], 0.7), bev=0.005, R=rot('y', k * 9))


@model('world', ao=0.5)
def bed2(m):
    m.box((0, 0.2, 0), (1.8, 0.4, 2.3), DWOOD, bev=0.04); m.box((0, 0.5, 0), (1.7, 0.22, 2.2), Mat('#e8e4dc', 0.9, d='cloth'), bev=0.08)
    m.box((0, 0.56, 0.35), (1.78, 0.2, 1.55), CLOTH, bev=0.08); m.box((0, 0.6, -1.15), (1.9, 1.2, 0.1), DWOOD, bev=0.03)
    for sx in (-1, 1): m.box((sx * 0.42, 0.68, -0.8), (0.7, 0.16, 0.4), Mat('#f0ece4', 0.9, d='cloth'), bev=0.07)


@model('world', ao=0.5)
def bookcase(m):
    rng = np.random.default_rng(5)
    m.box((0, 1.2, -0.18), (2, 2.4, 0.04), DWOOD, bev=0)
    for sx in (-1, 1): m.box((sx * 1, 1.2, 0), (0.06, 2.4, 0.4), DWOOD, bev=0.01)
    cols = [Mat(c, 0.7) for c in ('#6a2a24', '#2a3e5a', '#3a5a3a', '#8a6a3a', '#4a3a4a', '#a89878')]
    for s in range(6):
        y = 0.05 + s * 0.46; m.box((0, y, 0), (2, 0.04, 0.4), DWOOD, bev=0)
        if s == 5: break
        x = -0.95
        while x < 0.85:
            w = rng.uniform(0.05, 0.12); h = rng.uniform(0.25, 0.38)
            if rng.random() > 0.1: m.box((x + w / 2, y + 0.02 + h / 2, 0.02), (w * 0.95, h, 0.26), cols[rng.integers(6)], bev=0)
            x += w


@model('world', ao=0.5)
def bar(m):
    m.box((0, 0.55, 0), (4, 1.1, 0.7), DWOOD, bev=0.03); m.box((0, 1.13, 0.05), (4.2, 0.07, 0.9), MARBLE(col='#3a3a40'), bev=0.02)
    m.box((0, 0.15, 0.37), (4, 0.05, 0.03), GLOWT, bev=0)
    rng = np.random.default_rng(1)
    for k in range(10):
        c = (rng.uniform(-1.8, 1.8), 1.165, rng.uniform(-0.2, 0.2)); m.turn([(0.04, 0), (0.04, 0.2), (0.015, 0.26), (0.015, 0.32), (0, 0.32)], Mat(['#40c080', '#c06020', '#c02060', '#4080ff'][k % 4], 0.1, 0.3, emit=0.5), c=c, seg=6)


@model('world', ao=0.5)
def tank(m):
    m.box((0, 0.4, 0), (1.8, 0.8, 0.6), DWOOD, bev=0.02); m.box((0, 1.2, 0), (1.7, 0.8, 0.5), Mat('#1a5a70', 0.05, 0.3, emit=0.25), bev=0.01); m.box((0, 1.63, 0), (1.8, 0.06, 0.6), DWOOD, bev=0.01)


@model('world', ao=0.5)
def console2(m):
    # a slender pedestal console
    H = Mat('#c8ccd2', 0.35, 0.2)
    m.stack([(0, 0.5, 0.3), (0.05, 0.45, 0.26), (0.3, 0.2, 0.12), (0.8, 0.22, 0.12), (0.95, 0.7, 0.3), (1.02, 0.75, 0.32)], H, n=20, pw=3, smooth=70)
    with at(m, (0, 1.03, 0), rx=8): m.box((0, 0, 0), (1.2, 0.02, 0.4), GLOWT(emit=0.9), bev=0)


@model('world', ao=0.4)
def floorlamp(m):
    m.turn([(0, 0), (0.2, 0), (0.18, 0.04), (0.03, 0.08), (0.02, 1.4)], BRONZE, seg=12)
    m.turn([(0.26, 1.35), (0.17, 1.7), (0, 1.7)], Mat('#ffd8a0', 0.8, emit=1.6), seg=16); m.turn([(0, 1.35), (0.26, 1.35)], Mat('#ffd8a0', 0.8, emit=2), seg=16)


@model('world', ao=0.4)
def sconce(m):
    m.box((0, 0, 0.02), (0.14, 0.3, 0.04), BRONZE, bev=0.01); m.limb([(0, -0.05, 0.03), (0, -0.08, 0.18), (0, 0.05, 0.24)], [0.015, 0.015], BRONZE, seg=5)
    m.turn([(0.03, 0.05), (0.09, 0.12), (0.1, 0.26), (0.06, 0.3)], Mat('#ffd090', 0.5, emit=2.2), c=(0, 0, 0.24), seg=10)


@model('world', ao=0.4)
def sidetable(m):
    m.turn([(0, 0), (0.22, 0), (0.05, 0.08), (0.04, 0.55), (0.32, 0.58), (0.32, 0.62), (0, 0.62)], DWOOD, seg=16)
    m.turn([(0.06, 0.62), (0.09, 0.75), (0.03, 0.9)], Mat('#5a7a8a', 0.3), seg=10); m.turn([(0.16, 0.88), (0.1, 1.08), (0, 1.08)], Mat('#ffd8a0', 0.8, emit=1.5), seg=12)


@model('world', ao=0.3)
def books(m):
    for k in range(5): m.box((0, 0.025 + k * 0.05, 0), (0.3 - k * 0.01, 0.048, 0.22), Mat(['#7a2a2a', '#2a4a6a', '#4a6a3a', '#8a6a3a', '#5a3a5a'][k], 0.7), bev=0.005, R=rot('y', k * 13))


@model('world', ao=0.6)
def lounger(m):
    # a curved Culture recliner
    C = VELVET(col='#d8d8d8', rough=0.7)
    m.stack([(0, 0.35, 0.35), (0.04, 0.33, 0.33), (0.25, 0.1, 0.1), (0.32, 0.3, 0.3)], STEEL, n=16, smooth=60)
    R = []
    for t in np.linspace(0, 1, 12):
        a = -0.2 + t * 1.9; cy, cz = 0.4 + (1 - math.cos(max(a, 0))) * 0.6, 0.45 - math.sin(a) * 0.75
        w = 0.42 + 0.1 * math.sin(t * 3.14); nrm = V(0, math.cos(a), math.sin(a))
        R.append([V(math.cos(b) * w, cy, cz) + nrm * math.sin(b) * 0.09 + nrm * 0.12 * (math.cos(b) ** 2) for b in np.linspace(0, 6.283, 14, endpoint=False)])
    m.loft(R, C, smooth=80)


@model('world', ao=0.4)
def lowtable(m):
    m.stack([(0, 0.3, 0.3), (0.3, 0.15, 0.15), (0.38, 0.7, 0.5), (0.42, 0.7, 0.5)], Mat('#d8d4cc', 0.3), n=24, smooth=60)
    m.turn([(0.04, 0.42), (0.05, 0.55), (0, 0.55)], Mat('#c08040', 0.2, emit=0.3), c=(0.2, 0, 0.1), seg=8)


@model('world', ao=0.3)
def holo(m):
    m.turn([(0, 0), (0.8, 0), (0.8, 0.15), (0.6, 0.25), (0, 0.25)], STEEL, seg=20); m.turn([(0.5, 0.255), (0, 0.255)], GLOWT, seg=20)


@model('world', ao=0.5)
def pillar(m):
    # ornate palace column, 8 m
    m.box((0, 0.3, 0), (1.3, 0.6, 1.3), MARBLE, bev=0.05)
    R = []
    a = np.linspace(0, 2 * math.pi, 48, endpoint=False)
    for y, r in ((0.6, 0.5), (4, 0.47), (7.2, 0.42)):
        rr = r * (1 + 0.04 * np.cos(a * 16)); R.append(np.column_stack([rr * np.cos(a), np.full(48, y), rr * np.sin(a)]))
    m.loft(R, MARBLE, False, False, smooth=50)
    m.turn([(0.6, 0.6), (0.6, 0.75), (0.5, 0.9)], GOLD, seg=16); m.turn([(0.42, 7.0), (0.5, 7.1), (0.48, 7.2), (0.7, 7.7)], GOLD, seg=16)
    m.box((0, 7.85, 0), (1.5, 0.3, 1.5), MARBLE, bev=0.04)


@model('world', ao=0.5)
def lampost(m):
    m.turn([(0, 0), (0.2, 0), (0.15, 0.3), (0.06, 0.5), (0.05, 3.4), (0, 3.4)], IRON, seg=8)
    m.limb([(0, 3.3, 0), (0, 3.8, 0.2), (0, 3.8, 0.7)], [0.04, 0.03], IRON, seg=5)
    m.sphere((0, 3.6, 0.7), 0.2, LAMP, seg=10, rings=6)


@model('world', ao=0.5)
def crates(m):
    W = Mat('#8a6a48', 0.8, d='wood', var=0.15)
    for x, y, z, s, r in ((0, 0, 0, 1, 0), (1.1, 0, 0.1, 0.9, 12), (0.4, 1, 0, 0.8, -15), (0.2, 0, 1.05, 0.7, 30)):
        with at(m, (x, y, z), ry=r):
            m.box((0, s / 2, 0), (s, s, s), W, bev=0.03)
            for e in (0.1, 0.9): m.box((0, s * e, 0), (s * 1.03, s * 0.1, s * 1.03), DWOOD, bev=0)


@model('world', ao=0.5)
def barricade(m):
    C = Mat('#8a8a84', 0.9, d='stone', var=0.1)
    m.fin([(-0.4, 0), (0.4, 0), (0.15, 0.4), (0.12, 1.0), (-0.12, 1.0), (-0.15, 0.4)], -1.2, 1.2, C, bev=0.03)
    for k in range(4): m.box((-0.9 + k * 0.6, 0.8, 0.135), (0.3, 0.2, 0.02), Mat('#d0a020', 0.6), bev=0)


@model('world', ao=0.5)
def sandbags(m):
    S = Mat('#a89870', 0.95, d='cloth', var=0.12)
    for r in range(3):
        for k in range(4 - (r == 2)):
            m.blob((-0.9 + k * 0.6 + (r % 2) * 0.3 - (0.15 if r == 1 else 0) + (0.3 if r == 2 else 0), 0.15 + r * 0.26, 0), 0.3, S, sc=(1.1, 0.5, 0.75), amp=0.08, seed=r * 5 + k, seg=8, rings=5)


def stone(m, seed, c, r, sc, col='#8a8078', seg=20, rings=12):
    rng = np.random.default_rng(seed)
    p = m.blob(c, r, Mat(col, 0.9, d='rock', var=0.18, grad=lambda v, cc: cc * (0.65 + 0.4 * min(1, max(0, v[1] / (r * sc[1] * 1.5))))), sc=sc, amp=0.28, freq=2.2, seed=seed, seg=seg, rings=rings)
    # cleave a few faces
    ctr = V(c)
    for _ in range(6):
        n = norm(rng.normal(size=3) + V(0, 0.4, 0)); d = r * rng.uniform(0.7, 0.95) * np.linalg.norm(n * V(sc))
        q = (p.v - ctr) @ n - d; p.v = p.v - np.maximum(q, 0)[:, None] * n * 0.85
    p.v[:, 1] = np.maximum(p.v[:, 1], -0.2); p.smooth = 50
    return p


@model('world', ao=0.8)
def rock(m):
    stone(m, 4, (0, 0.5, 0), 1.0, (1.2, 0.9, 1)); stone(m, 5, (1.0, 0.2, 0.5), 0.45, (1, 0.8, 1), seg=12, rings=8)


@model('world', ao=0.8)
def spire_rock(m):
    rng = np.random.default_rng(3); R = []; n = 20
    a = np.linspace(0, 6.283, n, endpoint=False); base = 1 + 0.15 * np.sin(a * 3 + 1) + 0.1 * np.sin(a * 5)
    S = Mat('#a88464', 0.9, d='rock', var=0.15, grad=lambda v, cc: cc * (0.8 + 0.25 * math.sin(v[1] * 3.1) * 0.6 + 0.1))
    for k in range(25):
        t = k / 24; ledge = 0.08 * (math.sin(t * 22) > 0.3)
        r = (1.5 - 0.75 * t + 0.5 * max(0, 0.2 - t) * 5 * 0.6 + 0.18 * math.sin(t * 8) + ledge) * (0.55 if k == 24 else 1)
        rr = r * base * (1 + 0.08 * np.sin(a * 4 + t * 9)) * rng.uniform(0.96, 1.04, n)
        R.append(np.column_stack([rr * np.cos(a) + 0.2 * math.sin(t * 3), np.full(n, t * 7 - 0.3), rr * np.sin(a) * 0.85]))
    m.loft(R, S, smooth=60)
    stone(m, 8, (1.4, 0.3, 0.8), 0.7, (1.1, 0.8, 1), '#a08060', 12, 8); stone(m, 9, (-1.2, 0.2, 1.0), 0.5, (1, 0.8, 1), '#a08060', 12, 8)


@model('world', ao=0.5)
def obelisk(m):
    m.box((0, 0.25, 0), (1.4, 0.5, 1.4), STONE, bev=0.05); m.box((0, 2.5, 0), (0.8, 4, 0.8), STONE, bev=0.03, top=0.6); m.box((0, 4.8, 0), (0.48, 0.6, 0.48), GOLD, bev=0, top=0.02)


@model('world', ao=0.5)
def horn(m):
    # black screening horn
    B = Mat('#141418', 0.3, 0.6)
    m.turn([(0, 0), (0.4, 0), (0.3, 0.2), (0.1, 0.4), (0.08, 1.6)], B, seg=10)
    m.limb([(0, 1.5, 0), (0, 2.2, 0.1), (0, 2.7, 0.5), (0, 2.9, 1.0)], [0.08, 0.12, 0.25, 0.55], B, seg=12)


@model('world', ao=0.5)
def tripod(m):
    for k in range(3):
        a = k * 2.094; m.cyl((0.4 * math.cos(a), 0, 0.4 * math.sin(a)), (0, 1.2, 0), 0.02, IRON, seg=5)
    m.box((0, 1.28, 0.1), (0.07, 0.1, 0.7), WOOD, bev=0.01); m.cyl((0, 1.31, 0.4), (0, 1.31, 1.1), 0.02, IRON, seg=6)


@model('world', ao=0.5)
def instrument(m):
    # an unsettling tall stringed instrument of bone and dark wood
    B = Mat('#d8ccb0', 0.5)
    m.blob((0, 0.6, 0), 0.4, DWOOD, sc=(0.8, 1.3, 0.4), amp=0.1, seg=10, rings=8)
    m.limb([(0, 1.0, 0), (0.05, 1.8, 0), (0, 2.4, 0.1), (0.1, 2.6, 0.3)], [0.06, 0.05, 0.04, 0.06], B, seg=6)
    for k in range(5): m.torus((0, 0.4 + k * 0.12, 0.05), 0.3 - abs(k - 2) * 0.03, 0.015, B, seg=10, n=4, a0=20, a1=160)


@model('world', ao=0.3)
def sign(m):
    # protest placard / holo sign
    m.cyl((0, 0, 0), (0, 2.2, 0), 0.03, WOOD, seg=5); m.box((0, 2.3, 0), (1.3, 0.7, 0.04), Mat('#d8d0c0', 0.8), bev=0.01)
    for k in range(3): m.box((0, 2.48 - k * 0.18, 0.025), (1.0 - k * 0.2, 0.09, 0.01), Mat('#a01818', 0.8), bev=0)


@model('world', ao=0)
def neon(m):
    m.box((0, 1.5, 0), (1.2, 3, 0.15), IRON, bev=0.03)
    rng = np.random.default_rng(9)
    for k in range(6):
        y = 0.4 + k * 0.45; m.box((0, y, 0.09), (rng.uniform(0.4, 0.9), 0.08, 0.03), GLOWT, bev=0); m.box((rng.uniform(-0.3, 0.3), y + 0.12, 0.09), (0.08, 0.3, 0.03), GLOWT, bev=0)


@model('world', ao=0.5)
def cage(m):
    for k in range(12):
        a = k / 12 * 6.283; m.cyl((math.cos(a), 0, math.sin(a)), (math.cos(a), 2.4, math.sin(a)), 0.03, IRON, seg=4)
    for y in (0.05, 1.2, 2.4): m.torus((0, y, 0), 1, 0.05, IRON, seg=16, n=4)


@model('world', ao=0.5)
def well2(m):
    m.turn([(1, 0), (1, 0.9), (0.8, 0.9), (0.8, 0.2), (0, 0.2)], DSTONE, seg=14)
    for sx in (-1, 1): m.box((sx * 0.95, 1.2, 0), (0.12, 2.4, 0.12), WOOD, bev=0.01)
    m.fin([(-1, 2.3), (1, 2.3), (0, 3)], -1.3, 1.3, WOOD, bev=0.02)


@model('world', ao=1.5)
def island(m):
    # floating magnetic island
    rng = np.random.default_rng(6); a = np.linspace(0, 6.283, 14, endpoint=False); base = rng.uniform(0.8, 1.15, 14); R = []
    for y, r in ((-5, 0.2), (-4.2, 0.9), (-3.5, 1.5), (-2.7, 2.2), (-2, 2.8), (-1.4, 3.4), (-0.8, 3.8), (-0.3, 4.05), (0, 4)):
        rr = r * base * rng.uniform(0.9, 1.1, 14); R.append(np.column_stack([rr * np.cos(a), np.full(14, y), rr * np.sin(a)]))
    m.loft(R, Mat('#6a6058', 0.9, d='rock', var=0.2), smooth=60, capmat=Mat('#5a7a3a', 0.9, d='leaf'))
    canopy(m, rng, (1, 1.8, 0.5), 1.3, 12); m.cyl((1, 0, 0.5), (1, 1.5, 0.5), 0.15, BARK, seg=5)


@model('world', ao=2)
def asteroid(m):
    m.blob((0, 0, 0), 3, Mat('#6a6460', 0.95, d='rock', var=0.25), sc=(1.3, 0.9, 1), amp=0.3, freq=2.2, seed=9, seg=28, rings=18)
