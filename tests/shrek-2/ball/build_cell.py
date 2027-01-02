"""Inside the prison tower. Layout mirrors stages/cell.js."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import kit as K
import parts as P
import dress as D
import masonry as Q
from mathutils import Vector
from kit import at, box, slab, cyl, ball, lathe, tube, rod, beam, prism, torus, PI, TAU, R, rnd, M

K.begin(52)
L = P.layout('cell'); C = L['CELL']; MK = L['marks']
RR, HH, G, SILL, BZ = C['r'], C['h'], C['grate'], C['sill'], C['back']; W0, W1 = C['win']
TOP = HH + 0.5

stone = M('stone_dark', '#4a4c4e', scale=1.1, grime=0.6)
stone2 = M('stone_dark', '#4e5054', scale=1.2, grime=0.6)
trim = Q.hewn('#5c5e60', 'trim', grime=0.5)
hewn = Q.hewn('#6c6e6e', 'hewn', grime=0.4, moss=0.1, wet=0.1, scale=0.35)
flags = Q.hewn('#5e5e5c', 'flags', grime=0.6, wet=0.3, scale=0.7)
iron = M('iron', '#4a4644')
rust = M('iron_rust', '#5a4034')
dark = M('paint', '#08090a', rough=1)
wood = M('wood_rough', '#4a3c32')

# ------------------------------------------------------------------ floor of laid flags
K.disc(dark, 0, -0.06, 0, RR + 0.5, 32)
F = Q.floor(flags, -0.03)
F.courses(-RR, RR, -RR, 4.8, (0.6, 1.0), (0.9, 1.8), (0.02, 0.045), skip=lambda u, v: math.hypot(u, v) > RR + 0.6 or math.hypot(u, v + 1.2) < 0.75, bev=0.05, rough=0.006, bulge=0.006, back=-0.05, gap=0.015)
F.done()
# drain
for i in range(10):
    a = TAU * i / 10
    with at(math.sin(a) * 0.85, -0.02, 1.2 + math.cos(a) * 0.85, a): box(trim, 0, 0, 0, 0.56, 0.08, 0.7, 0.03, K.jit(0.3))
torus(iron, 0, 0.0, 1.2, 0.5, 0.05, 20, 5)
for i in range(-3, 4):
    box(rust, i * 0.13, 0.0, 1.2, 0.035, 0.04, math.sqrt(max(0, 0.25 - (i * 0.13) ** 2)) * 2, 0.005)
box(rust, 0, 0.01, 1.2, 1.0, 0.04, 0.04, 0.005)

# ------------------------------------------------------------------ drum wall
GAP = 0.36  # half angle of the window opening
a_back = math.acos(BZ / RR)  # angle where the drum meets the back wall
DOME = 10.5


def drum(r, y0, y1, a0, a1, n=24, m=stone):
    lathe(m, [(r, y0), (r, y1)], 0, 0, 0, n, arc=a1 - a0, a0=a0, inside=True)


DOOR = 1.1
door_hole = Q.in_arch(DOOR * RR, -1, 1.8, 4, pad=0.1)
W = Q.drum(hewn, RR + 0.06)
for s in (1, -1):
    a0, a1 = (GAP, a_back) if s > 0 else (-a_back, -GAP)
    drum(RR + 0.16, 0, DOME, a0, a1)
    W.courses(a0 * RR, a1 * RR + 0.3 * (s > 0), 0, DOME, (0.5, 0.85), (1.1, 2.2), (0.03, 0.1), skip=door_hole, bev=0.05)
drum(RR + 0.16, 5.6, DOME, -GAP - 0.02, GAP + 0.02, 8)
W.courses(-GAP * RR, GAP * RR, 5.6, DOME, (0.4, 0.7), (1.0, 2.3), (0.02, 0.1), bev=0.06)
W.done()
# corbelled dome of laid rings up to the grate
prof = [(RR + (G + 0.25 - RR) * (1 - math.cos(t / 8 * PI / 2)) ** 0.9, DOME + (HH - DOME) * math.sin(t / 8 * PI / 2)) for t in range(9)]
lathe(stone, [(r + 0.12, y + 0.08) for r, y in prof], 0, 0, 0, 40, inside=True, sharp=80)


def dome_at(t):
    f = min(max(t, 0), 0.9999) * 8; i = int(f); k = f - i
    (r0, y0), (r1, y1) = prof[i], prof[i + 1]
    return r0 + (r1 - r0) * k, y0 + (y1 - y0) * k, (r1 - r0, y1 - y0)


NR = 10
for i in range(NR):
    t0, t1 = i / NR, (i + 1) / NR; rm, _, (dr, dy) = dome_at((t0 + t1) / 2); l = math.hypot(dr, dy); nr, ny = -dy / l, dr / l

    def mp(u, v, w, nr=nr, ny=ny):
        r, y, _ = dome_at(v / 6); a = u / RR
        return (math.sin(a) * (r + nr * w), y + ny * w, math.cos(a) * (r + nr * w))
    Dm = Q.Lay(hewn, mp, lambda u, v, nr=nr, ny=ny: (math.sin(u / RR) * nr, ny, math.cos(u / RR) * nr), flip=True)
    n = max(10, int(TAU * rm / 0.9)); off = rnd(0, 1)
    for j in range(n):
        u0 = (j + off) / n * TAU * RR; u1 = (j + 1 + off) / n * TAU * RR
        Dm.block(u0, t0 * 6, u1, t1 * 6, rnd(0.0, 0.1), bev=0.06, tone=rnd(0.75, 0.98))
    Dm.done()
lathe(trim, [(RR + 0.1, DOME - 0.35), (RR - 0.28, DOME - 0.25), (RR - 0.3, DOME + 0.05), (RR - 0.05, DOME + 0.2)], 0, 0, 0, 40, inside=True)
lathe(trim, [(G + 0.4, HH - 0.3), (G, HH - 0.3)], 0, 0, 0, 32, inside=True)
lathe(trim, [(G, HH - 0.3), (G, TOP + 0.06)], 0, 0, 0, 32, inside=True)
for i in range(12):
    a = TAU * i / 12
    # corbels under the dome
    with at(math.sin(a) * RR, DOME - 0.3, math.cos(a) * RR, a + PI):
        for k in range(3): box(trim, 0, -0.15 - k * 0.3, 0.25 - k * 0.08, 0.6 - k * 0.08, 0.3, 0.6 - k * 0.15, 0.04, K.jit(0.25))
    # round vents in the dome
    b = a + TAU / 24; r, y = prof[3]
    with at(math.sin(b) * (r - 0.12), y - 0.1, math.cos(b) * (r - 0.12), b + PI, rx=0.6):
        prism(dark, K.circle(0.32, 14), 0.08, 0.08)
        with at(rx=PI / 2):
            lathe(trim, [(0.55, -0.1), (0.52, 0.12), (0.42, 0.18), (0.32, 0.14), (0.3, 0.0)], 0, 0, 0, 16)
# sealed door and odd shackles on the side walls
with at(math.sin(DOOR) * RR, 0, math.cos(DOOR) * RR, DOOR + PI):
    prism(dark, K.arch(2.6, 3.6, 10), -0.1, -0.1)
    for k in range(7):
        x = -0.9 + (k + 0.5) * 1.8 / 7; top = 2.1 + math.sqrt(max(0, 0.81 - x * x))
        box(M('wood_worn', '#4a3c32'), x, top / 2, 0.0, 1.8 / 7 - 0.012, top, 0.1, 0.015, K.jit(0.35))
    A = Q.Lay(trim); A.arch(0, 2.1, 0.9, 0.5, n=9, out=(0.15, 0.22), back=-0.3)
    for q in (-1, 1):
        for k in range(5):
            x0, x1 = sorted((q * 0.9, q * (0.9 + (0.55 if k % 2 else 0.4)))); A.block(x0, k * 0.42, x1, (k + 1) * 0.42, rnd(0.14, 0.22), back=-0.3)
    A.done()
    for y in (0.5, 1.3, 2.2):
        box(rust, 0, y, 0.07, 1.8, 0.14, 0.04, 0.01)
        for k in range(7): ball(iron, -0.78 + k * 0.26, y, 0.1, 0.03, n=5)
    box(dark, 0, 1.8, 0.06, 0.4, 0.3, 0.02, 0)
    for q in (-0.12, 0, 0.12): box(iron, q, 1.8, 0.08, 0.03, 0.3, 0.03, 0)
    with at(0.6, 1.05, 0.12, rx=PI / 2): torus(iron, 0, 0, 0, 0.1, 0.02, 12, 4)
for a, y in ((1.8, 3.2), (-1.1, 2.8), (-1.75, 3.4), (0.62, 3.0), (-0.7, 3.6)):
    with at(math.sin(a) * (RR - 0.08), y, math.cos(a) * (RR - 0.08), a + PI):
        box(iron, 0, 0, 0.05, 0.3, 0.3, 0.14, 0.02); P.chain((0, 0, 0.14), (0.1, -1.3, 0.2), 0.14, rust)
        with at(0.1, -1.45, 0.2, rx=PI / 2): torus(rust, 0, 0, 0, 0.13, 0.035, 12, 5)
# spare chains slung high on the drum
for a0, a1, y in ((1.3, 2.1, 7.6), (-2.1, -1.2, 8.2), (-1.2, -0.55, 7.2)):
    P.chain((math.sin(a0) * (RR - 0.1), y, math.cos(a0) * (RR - 0.1)), (math.sin(a1) * (RR - 0.1), y + 0.3, math.cos(a1) * (RR - 0.1)), 0.22, rust, 1.2)

# ------------------------------------------------------------------ back wall in a great arch
bw = math.sqrt(RR ** 2 - BZ ** 2)
prism(stone, [(-bw - 0.6, 0), (bw + 0.6, 0), (bw + 0.6, DOME)] + [(math.cos(t / 12 * PI) * (bw + 0.6), DOME + 3.4 * math.sin(t / 12 * PI)) for t in range(1, 12)] + [(-bw - 0.6, DOME)], BZ - 1, BZ - 0.1, back=False)
with at(0, 0, BZ - 0.02):
    B = Q.Lay(hewn)
    B.courses(-bw - 0.4, bw + 0.4, 0, DOME + 3.2, (0.5, 0.9), (1.1, 2.3), (0.0, 0.08), whole=True, skip=lambda u, v: (v > DOME and ((u / (bw + 0.6)) ** 2 + ((v - DOME) / 3.6) ** 2) > 1), bev=0.05, split=0.2)
    B.done()
    A = Q.Lay(trim); r0 = bw - 0.45
    A.arch(0, 6.0, r0, 0.75, 3.6, 17, (0.35, 0.45), back=-0.2, bev=0.07)
    for q in (-1, 1):
        v = 0
        while v < 6.0 - 0.01:
            hh = min(rnd(0.5, 0.8), 6.0 - v)
            if 6.0 - v - hh < 0.3: hh = 6.0 - v
            x0, x1 = sorted((q * r0, q * (r0 + rnd(0.7, 0.95)))); A.block(x0, v, x1, v + hh, rnd(0.35, 0.45), back=-0.2, bev=0.07); v += hh
    A.done()
# the shackle rail
RAIL = 5.6
rod(iron, (-3.8, RAIL, BZ + 0.3), (3.9, RAIL, BZ + 0.3), 0.07, 8)
for x in (-3.7, -1.3, 1.3, 3.8):
    box(iron, x, RAIL, BZ + 0.15, 0.16, 0.3, 0.35, 0.02); box(rust, x, RAIL, BZ + 0.08, 0.4, 0.6, 0.08, 0.02)
    for q in (-1, 1): ball(iron, x, RAIL + q * 0.22, BZ + 0.13, 0.04, n=6)
    rod(iron, (x, RAIL - 0.1, BZ + 0.3), (x, RAIL - 0.5, BZ + 0.05), 0.03, 5)
    with at(x, RAIL, BZ + 0.3, rz=PI / 2): torus(iron, 0, 0, 0, 0.1, 0.03, 8, 4)
tube(iron, [(3.9, RAIL, BZ + 0.3), (4.0, RAIL - 0.3, BZ + 0.15), (3.9, 4.4, BZ + 0.1), (3.6, 3.9, BZ + 0.1)], 0.04, 5)

# chains for each prisoner: (mark, spread, wrist height, bar height)
HANGS = [('hang_c', 0.62, 2.05, 2.45), ('hang_w', 0.8, 1.75, 2.6), ('hang_e', 0.23, 0.62, 1.05)]
for i, (mk, sp, wy, by) in enumerate(HANGS):
    x, y, z, _ = MK[mk]
    with K.group(f'chain{i}', (x, RAIL, BZ + 0.3)):
        k = 0.6 if i == 2 else 1
        box(wood, x, y + by, z, 2 * sp + 0.4 * k, 0.11 * k, 0.09 * k, 0.02 * k)
        for s in (-1, 1):
            for o in (0.8, 1.0): box(iron, x + s * sp * o, y + by, z, 0.07 * k, 0.14 * k, 0.12 * k, 0.01)
            ball(iron, x + s * (sp + 0.2 * k), y + by, z, 0.06 * k, n=6)
            P.chain((x + s * sp * 0.8, RAIL, BZ + 0.3), (x + s * sp * 0.8, y + by, z), 0.16 * k, iron)
            P.chain((x + s * sp, y + by, z), (x + s * sp, y + wy + 0.08 * k, z + 0.05), 0.1 * k, iron)
            lathe(iron, [(0.075 * k, -0.04 * k), (0.1 * k, -0.04 * k), (0.105 * k, 0), (0.1 * k, 0.04 * k), (0.075 * k, 0.04 * k), (0.075 * k, -0.04 * k)], x + s * sp, y + wy, z + 0.05, 12)
            box(iron, x + s * sp, y + wy + 0.06 * k, z + 0.05, 0.04 * k, 0.06 * k, 0.04 * k, 0.005)
    with K.group(f'heap{i}', (x, 0, BZ + 0.6)):
        pts = [(x + math.sin(t * 0.9) * (0.45 - t * 0.02), 0.05 + t * 0.006, BZ + 0.7 + math.cos(t * 0.9) * (0.3 - t * 0.012)) for t in range(14)]
        for a, b in zip(pts, pts[1:]): P.chain(a, b, 0.14 * k, iron)
        P.chain((x - 0.3, 0.06, BZ + 0.7), (x + 0.6, 0.06, BZ + 1.3), 0.14 * k, iron)
        box(wood, x + 0.2, 0.08, BZ + 1.1, 2 * sp, 0.11 * k, 0.09 * k, 0.02, yaw=0.4)

# lock box
lx, ly, lz = L['props']['lockbox']['pos']
box(iron, lx, ly + 0.35, BZ + 0.1, 0.62, 0.72, 0.2, 0.03)
box(trim, lx, ly - 0.08, BZ + 0.2, 0.8, 0.16, 0.4, 0.03)
with K.group('lockplate', (lx - 0.28, ly + 0.35, BZ + 0.21)):
    box(M('brass', '#8a6c38'), lx, ly + 0.35, BZ + 0.23, 0.54, 0.62, 0.04, 0.015)
    K.frame(iron, K.rect(lx - 0.27, ly + 0.04, lx + 0.27, ly + 0.66), K.rect(lx - 0.23, ly + 0.08, lx + 0.23, ly + 0.62), BZ + 0.25, BZ + 0.262)
    K.frame(iron, K.circle(0.11, 16, lx, ly + 0.36, 0.16), K.circle(0.09, 16, lx, ly + 0.36, 0.14), BZ + 0.25, BZ + 0.265)
    for q in (0.15, 0.55): cyl(iron, lx - 0.28, ly + q - 0.06, BZ + 0.23, 0.025, 0.12, n=6)
    prism(dark, K.circle(0.05, 10, lx, ly + 0.4), BZ + 0.255, BZ + 0.255); prism(dark, [(lx - 0.02, ly + 0.4), (lx - 0.04, ly + 0.25), (lx + 0.04, ly + 0.25), (lx + 0.02, ly + 0.4)], BZ + 0.256, BZ + 0.256)
    for sx in (-1, 1):
        for sy in (-1, 1): ball(iron, lx + sx * 0.21, ly + 0.35 + sy * 0.25, BZ + 0.25, 0.025, n=6)
P.gear(rust, lx, ly + 0.4, BZ + 0.2, 0.16, 10, 0.03)

# ------------------------------------------------------------------ window bay
with at(0, 0, 0, PI):
    # local -z is world +z; build facing the room (+z local = toward room)
    z0, z1 = -W1, -W0 + 0.3
    op = K.arch(4, 3.4, 16, SILL, 0, 1.5)
    prism(stone, [(-3.4, -0.2), (3.4, -0.2), (3.4, 6.2), (-3.4, 6.2)], z0, z1 - 0.08, holes=[op])
    with at(0, 0, z1 - 0.02):
        B = Q.Lay(hewn); B.courses(-3.3, 3.3, 0, 6.0, (0.4, 0.7), (1.0, 2.2), (0.0, 0.1), skip=Q.in_arch(0, SILL - 0.2, 4, 3.6, 1.5, 0.1), bev=0.05); B.done()
        A = Q.Lay(trim); A.arch(0, SILL + 1.9, 2.0, 0.6, 1.5, 11, (0.18, 0.26), back=-0.3, bev=0.07)
        for q in (-1, 1):
            for k in range(4):
                x0, x1 = sorted((q * 2.0, q * (2.55 + 0.2 * (k % 2)))); A.block(x0, SILL + k * 0.475, x1, SILL + (k + 1) * 0.475, rnd(0.18, 0.26), back=-0.3, bev=0.07)
        A.done()
    # lining of the reveal
    for q in (-1, 1):
        with at(q * 2.06, 0, (z0 + z1) / 2, -q * PI / 2):
            B = Q.Lay(hewn); B.courses(-(z1 - z0) / 2, (z1 - z0) / 2, SILL, SILL + 1.9, (0.45, 0.65), (1.0, 1.8), (0.03, 0.08), bev=0.05); B.done()
    for k in range(3):
        zz = z0 + 0.25 + k * (z1 - z0 - 0.4) / 2.5
        with at(0, 0, zz):
            A = Q.Lay(hewn); A.arch(0, SILL + 1.9, 1.98, 0.4, 1.48, 11, (0.5, 0.56), back=-0.05, bev=0.05, rough=0.01); A.done()
    # sill slabs
    slab(trim, -2.5, SILL - 0.24, z0 - 0.2, 2.5, SILL - 0.01, z1 + 0.4, 0.03, 0.6)
    for k, (x0, x1) in enumerate(((-2.5, -1.1), (-1.1, 0.1), (0.1, 1.5), (1.5, 2.5))):
        slab(trim, x0 + 0.004, SILL - 0.24, z0 - 0.22, x1 - 0.004, SILL, z1 + 0.45 + rnd(-.04, .04), 0.012, K.jit(0.15))
    for q in (-1.5, 0, 1.5): box(trim, q, SILL - 0.45, z1 + 0.1, 0.4, 0.45, 0.4, 0.05)

# ------------------------------------------------------------------ clutter
hay = M('hay', '#4e4632')
cs = D.Cards()
for a in (1.5, 2.0, -1.6, -2.05):
    cx, cz = math.sin(a) * (RR - 0.8), math.cos(a) * (RR - 0.8)
    K.blob(hay, cx, 0.0, cz, 0.85, (1.3, 0.22, 1), 0.35, sub=2, under=0.6)
    for _ in range(26):
        d = Vector((R.gauss(0, 1), rnd(0.05, 0.5), R.gauss(0, 1))).normalized()
        cs.spray(Vector((cx + R.gauss(0, 0.4), 0.06, cz + R.gauss(0, 0.4))), d, rnd(0.5, 0.9), D.GRASS, D.tint('#8a7448'), lambda q: (D.UP, 0.7))
cs.done()
with at(5.2, 0, -1.5, -1.9):
    for k in range(4): box(wood, rnd(-.03, .03), 0.4, -0.3 + k * 0.2, 2 + rnd(-.05, .05), 0.06, 0.19, 0.015, K.jit(0.3))
    for sx in (-0.8, 0.8):
        box(wood, sx, 0.33, 0, 0.1, 0.08, 0.8, 0.01)
        for sz in (-0.33, 0.33): box(wood, sx, 0.17, sz, 0.09, 0.34, 0.09, 0.015)
        P.chain((sx, 0.45, -0.35), (sx, 1.6, -0.9), 0.1, rust)
    # a rumpled blanket
    K.grid(M('fabric', '#5e5040', double=True), lambda u, v: (-0.9 + u * 1.3, 0.46 + 0.05 * math.sin(u * 9 + v * 4) * math.sin(v * 7) + 0.04 * math.sin(u * 3) - max(0, v - 0.75) * 1.2, -0.4 + min(v, 0.75) * 1.1 + max(0, v - 0.75) * 0.1), 14, 10, uv=(1.3, 1.1))
    K.blob(hay, 0.7, 0.48, 0, 0.22, (0.8, 0.4, 1.3), 0.2, sub=1)
with at(-4.6, 0, -2.6):
    lathe(M('wood_worn'), [(0.18, 0), (0.24, 0.4), (0.22, 0.4), (0.17, 0.05), (0, 0.05)], n=14)
    for y, r in ((0.08, 0.195), (0.32, 0.23)): torus(iron, 0, y, 0, r, 0.015, 14, 3)
    tube(iron, [(math.cos(t / 8 * PI) * 0.24, 0.38 + math.sin(t / 8 * PI) * 0.2, 0.05) for t in range(9)], 0.01, 4)
    K.disc(M('water', '#1a2024', opacity=1.0), 0, 0.25, 0, 0.2, 12)
P.pot(4.3, 0, 3.6, 1.2, '#6a5040', 2); P.pot(4.6, 0, 3.3, 1.0, '#5a4a40', 0)
P.loaf(4.3, 0.08, 3.6, 0.8, 0.4, '#7a5a38')
P.barrel(-4.9, 0, 3.6, 0.35, 0.8, M('wood_worn', '#5a4a3c')); P.crate(-5.3, 0, 2.8, 0.6, 0.5)
for i in range(22):
    a = rnd(0.6, 2.2) * R.choice((-1, 1)); r = rnd(5.3, 6.3)
    P.rock(math.sin(a) * r, 0, math.cos(a) * r, rnd(0.06, 0.25), m=M('rock', '#5a5a5a'), sub=0)
# tally scratches on a flat slab
a = -1.2
with at(math.sin(a) * (RR - 0.1), 1.3, math.cos(a) * (RR - 0.1), a + PI):
    box(trim, 0, 0, 0, 2.0, 0.8, 0.2, 0.04)
    for i in range(23):
        with at(-0.8 + (i // 5) * 0.38 + (i % 5) * 0.06 - (0.12 if i % 5 == 4 else 0), 0, 0.1, rz=1.0 if i % 5 == 4 else rnd(-.08, .08)):
            box(M('paint', '#8a8a84', rough=1), 0, 0, 0.005, 0.014, 0.3, 0.01, 0)

# ------------------------------------------------------------------ grate and roof
with K.group('grate', (0, HH, 0)):
    y = TOP - 0.12
    torus(iron, 0, y, 0, G - 0.05, 0.08, 32, 6); torus(iron, 0, y, 0, G * 0.5, 0.04, 20, 4)
    for i in range(-4, 5):
        o = i * 0.34; l = math.sqrt(max(0, (G - 0.05) ** 2 - o * o))
        rod(iron, (o, y, -l), (o, y, l), 0.035, 6); rod(iron, (-l, y + 0.03, o), (l, y + 0.03, o), 0.035, 6)
with K.group('roof', noshadow=True):
    K.disc(M('flagstone', '#5a5c60'), 0, TOP, 0, 8, 40, r0=G)
    lathe(trim, [(G + 0.35, TOP), (G + 0.3, TOP + 0.06), (G, TOP + 0.06)], 0, 0, 0, 32)
    lathe(stone2, [(8, -30), (8, TOP + 1.1), (7.2, TOP + 1.1)], 0, 0, 0, 40)
    lathe(stone2, [(7.2, TOP), (7.2, TOP + 1.1)], 0, 0, 0, 40, inside=True)
    P.ring_merlons(stone2, 0, TOP + 1.1, 0, 7.6, 18, 1.2, 0.8)
    P.tower(stone2, M('roof_slate', '#34384a'), -14, -30, -16, 7, 75, trim, 22, 20, K.lamp('ember', 2.5), 8, 0.4, dark)
    P.tower(stone2, M('roof_slate', '#34384a'), 16, -30, -10, 4, 55, trim, 14, 14, K.lamp('ember', 2.5), 5, 0.4, dark)

# the kingdom across the water, set where the camera on the sill finds it
with K.group('far', noshadow=True):
    PX, PY, PZ = -30, -40, 330
    hill = M('rock', '#2a3040', noEdges=True, scale=8)
    D.palace(PX, PY, PZ, 1.4, PI, '#5a5c74', '#2c3458', 0.55, glow=1.6)
    K.blob(hill, PX, PY - 22, PZ + 20, 150, (1.9, 0.16, 0.6), 0.2, sub=2, under=1)
    slab(M('stone_castle', '#6a6a80', tag='far', noEdges=True, scale=5), PX - 60, PY - 12, PZ - 26, PX + 60, PY + 0.5, PZ + 30, 0)
    for i in range(90):
        x = PX + rnd(-230, 230); z = PZ - rnd(40, 90) + abs(x - PX) * 0.1
        P.far_house(x, PY - 14 + rnd(-3, 3), z, 8, 8, rnd(6, 12), PI + rnd(-.3, .3), '#5a5a6c', '#34344c', 0.5)
    for i in range(10):
        a = TAU * i / 10; K.blob(hill, math.sin(a) * 600, -40, math.cos(a) * 600, 150, (1.8, 0.4, 1), 0.3, sub=1, under=1)


def shade(Pp, N):
    y = Pp[:, 1]
    r = np.hypot(Pp[:, 0], Pp[:, 2])
    edge = np.where(N[:, 1] > 0.7, 1 - 0.4 * np.clip((r - 4) / 2.5, 0, 1), 0.6 + 0.4 * np.clip(y / 2.5, 0, 1))
    return edge * (1 - 0.3 * np.clip((y - 8) / 6, 0, 1))
K.S['shade'] = shade
K.finish('cell')
