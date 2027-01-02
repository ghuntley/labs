"""Inside the prison tower. Layout mirrors stages/cell.js."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import kit as K
import parts as P
from kit import at, box, slab, cyl, ball, lathe, tube, rod, beam, prism, torus, PI, TAU, R, rnd, M

K.begin(52)
L = P.layout('cell'); C = L['CELL']; MK = L['marks']
RR, HH, G, SILL, BZ = C['r'], C['h'], C['grate'], C['sill'], C['back']; W0, W1 = C['win']
TOP = HH + 0.5

stone = M('stone_wall', '#62666a', scale=1.1, grime=0.6, moss=0.08, wet=0.2, pom=0.06)
stone2 = M('stone_dark', '#5a5c5e', scale=1.2, grime=0.6)
trim = M('stone_castle', '#62656a', tag='trim', scale=0.6, grime=0.5)
floor = M('flagstone', '#5e5e5c', wet=0.35, grime=0.6)
iron = M('iron', '#4a4644')
rust = M('iron_rust', '#5a4034')
dark = M('paint', '#08090a', rough=1)

# ------------------------------------------------------------------ floor
K.disc(floor, 0, 0, 0, RR + 0.3, 48)
K.disc(dark, 0, 0.01, 1.2, 0.45, 16); torus(iron, 0, 0.02, 1.2, 0.46, 0.04, 16, 4)
for i in range(-2, 3):
    box(iron, i * 0.16, 0.02, 1.2, 0.04, 0.03, 0.85 - abs(i) * 0.12, 0)

# ------------------------------------------------------------------ drum wall
GAP = 0.36  # half angle of the window opening
a_back = math.acos(BZ / RR)  # angle where the drum meets the back wall
DOME = 10.5


def drum(r, y0, y1, a0, a1, n=24, m=stone):
    lathe(m, [(r, y0), (r, y1)], 0, 0, 0, n, arc=a1 - a0, a0=a0, inside=True)


for s in (1, -1):
    a0, a1 = (GAP, a_back) if s > 0 else (-a_back, -GAP)
    drum(RR, 0, DOME, a0, a1)
drum(RR, 6.0, DOME, -GAP - 0.02, GAP + 0.02, 8)
# string courses
for y in (0, 6.8):
    for s in (1, -1):
        a0, a1 = (GAP + 0.05, a_back) if s > 0 else (-a_back, -GAP - 0.05)
        lathe(trim, [(RR, y), (RR - 0.18, y + 0.05), (RR - 0.18, y + 0.35), (RR, y + 0.45)] if y else [(RR - 0.2, 0), (RR - 0.2, 0.4), (RR, 0.5)], 0, 0, 0, 24, arc=a1 - a0, a0=a0, inside=True)
# corbelled dome up to the grate
prof = [(RR + (G + 0.25 - RR) * (1 - math.cos(t / 8 * PI / 2)) ** 0.9, DOME + (HH - DOME) * math.sin(t / 8 * PI / 2)) for t in range(9)]
lathe(stone2, prof, 0, 0, 0, 40, inside=True, sharp=80)
lathe(trim, [(RR, DOME - 0.3), (RR - 0.3, DOME - 0.2), (RR - 0.3, DOME + 0.1), (RR - 0.05, DOME + 0.25)], 0, 0, 0, 40, inside=True)
lathe(trim, [(G + 0.4, HH - 0.3), (G, HH - 0.3)], 0, 0, 0, 32, inside=True)
lathe(trim, [(G, HH - 0.3), (G, TOP + 0.06)], 0, 0, 0, 32, inside=True)
for i in range(12):
    a = TAU * i / 12
    tube(trim, [(math.sin(a) * (r - 0.08), y - 0.08, math.cos(a) * (r - 0.08)) for r, y in prof], 0.14, 5)
    # round vents in the dome
    b = a + TAU / 24; r, y = prof[3]
    with at(math.sin(b) * (r - 0.12), y - 0.1, math.cos(b) * (r - 0.12), b + PI, rx=0.6):
        prism(dark, K.circle(0.32, 12), 0.05, 0.05)
        with at(rx=PI / 2):
            torus(trim, 0, 0.05, 0, 0.38, 0.1, 14, 5)
# pilasters
for a in (0.75, 1.45, 2.15):
    for s in (1, -1):
        with at(math.sin(a * s) * RR, 0, math.cos(a * s) * RR, a * s + PI):
            box(trim, 0, DOME / 2, 0.1, 0.8, DOME, 0.4, 0.05); box(trim, 0, 0.4, 0.15, 1.1, 0.8, 0.6, 0.05); box(trim, 0, DOME - 0.5, 0.2, 1.1, 0.5, 0.7, 0.05)
# sealed door and odd shackles on the side walls
with at(math.sin(1.1) * RR, 0, math.cos(1.1) * RR, 1.1 + PI):
    prism(M('wood_worn', '#4a3c32'), K.arch(1.8, 3, 10), 0, 0.2, back=False); K.archband(trim, 1.8, 3, 0.35, -0.2, 0.4)
    for y in (0.6, 1.5, 2.3): box(iron, 0, y, 0.23, 1.8, 0.14, 0.05, 0.01)
    box(dark, 0, 1.95, 0.21, 0.4, 0.3, 0.02, 0)
    for q in (-0.1, 0, 0.1): box(iron, q, 1.95, 0.23, 0.03, 0.3, 0.03, 0)
for a, y in ((1.8, 3.2), (-1.1, 2.8), (-1.75, 3.4)):
    with at(math.sin(a) * RR, y, math.cos(a) * RR, a + PI):
        box(iron, 0, 0, 0.05, 0.3, 0.3, 0.1, 0.02); P.chain((0, 0, 0.12), (0.1, -1.3, 0.2), 0.14, rust)
        with at(0.1, -1.45, 0.2, rx=PI / 2): torus(rust, 0, 0, 0, 0.13, 0.03, 10, 4)

# ------------------------------------------------------------------ back wall in a great arch
bw = math.sqrt(RR ** 2 - BZ ** 2)
prism(stone, [(-bw - 0.5, 0), (bw + 0.5, 0), (bw + 0.5, DOME)] + [(math.cos(t / 12 * PI) * (bw + 0.5), DOME + 3.2 * math.sin(t / 12 * PI)) for t in range(1, 12)] + [(-bw - 0.5, DOME)], BZ - 1, BZ, back=False)
K.archband(trim, bw * 2 - 0.9, 9.6, 0.7, BZ - 0.1, BZ + 0.45, 0, 0, 20, rise=3.6)
K.archband(stone2, bw * 2 - 1.5, 9.3, 0.3, BZ - 0.1, BZ + 0.2, 0, 0, 20, rise=3.4)
K.moulding(trim, [(-bw, 0, BZ), (bw, 0, BZ)], 0.45, 0.15, kind='base')
# the shackle rail
RAIL = 5.6
rod(iron, (-3.8, RAIL, BZ + 0.3), (3.9, RAIL, BZ + 0.3), 0.07, 8)
for x in (-3.7, -1.3, 1.3, 3.8):
    box(iron, x, RAIL, BZ + 0.15, 0.16, 0.3, 0.35, 0.02)
    with at(x, RAIL, BZ + 0.3, rz=PI / 2): torus(iron, 0, 0, 0, 0.1, 0.03, 8, 4)
tube(iron, [(3.9, RAIL, BZ + 0.3), (4.0, RAIL - 0.3, BZ + 0.15), (3.9, 4.4, BZ + 0.1), (3.6, 3.9, BZ + 0.1)], 0.04, 5)

# chains for each prisoner: (mark, spread, wrist height, bar height)
HANGS = [('hang_c', 0.62, 2.05, 2.45), ('hang_w', 0.45, 1.75, 2.3), ('hang_e', 0.23, 0.62, 1.05)]
for i, (mk, sp, wy, by) in enumerate(HANGS):
    x, y, z, _ = MK[mk]
    with K.group(f'chain{i}', (x, RAIL, BZ + 0.3)):
        k = 0.6 if i == 2 else 1
        rod(iron, (x - sp - 0.2 * k, y + by, z), (x + sp + 0.2 * k, y + by, z), 0.04 * k, 6)
        for s in (-1, 1):
            P.chain((x + s * sp * 0.8, RAIL, BZ + 0.3), (x + s * sp * 0.8, y + by, z), 0.16 * k, iron)
            P.chain((x + s * sp, y + by, z), (x + s * sp, y + wy + 0.08 * k, z + 0.05), 0.1 * k, iron)
            torus(iron, x + s * sp, y + wy, z + 0.05, 0.08 * k, 0.03 * k, 10, 5)
    with K.group(f'heap{i}', (x, 0, BZ + 0.6)):
        for j in range(5):
            torus(iron, x + rnd(-.4, .4), 0.04 + j * 0.03, BZ + 0.6 + rnd(-.2, .2), rnd(0.15, 0.3), 0.035, 10, 4)
        P.chain((x - 0.3, 0.05, BZ + 0.7), (x + 0.6, 0.05, BZ + 1.3), 0.14, iron)

# lock box
lx, ly, lz = L['props']['lockbox']['pos']
box(iron, lx, ly + 0.35, BZ + 0.1, 0.62, 0.72, 0.2, 0.03)
box(trim, lx, ly - 0.08, BZ + 0.2, 0.8, 0.16, 0.4, 0.03)
with K.group('lockplate', (lx - 0.28, ly + 0.35, BZ + 0.21)):
    box(M('brass', '#a08040'), lx, ly + 0.35, BZ + 0.23, 0.54, 0.62, 0.04, 0.015)
    prism(dark, K.circle(0.05, 10, lx, ly + 0.4), BZ + 0.255, BZ + 0.255); prism(dark, [(lx - 0.02, ly + 0.4), (lx - 0.04, ly + 0.25), (lx + 0.04, ly + 0.25), (lx + 0.02, ly + 0.4)], BZ + 0.256, BZ + 0.256)
    for sx in (-1, 1):
        for sy in (-1, 1): ball(iron, lx + sx * 0.21, ly + 0.35 + sy * 0.25, BZ + 0.25, 0.025, n=6)
P.gear(rust, lx, ly + 0.4, BZ + 0.2, 0.16, 10, 0.03)

# ------------------------------------------------------------------ window bay
with at(0, 0, 0, PI):
    # local -z is world +z; build facing the room (+z local = toward room)
    z0, z1 = -W1, -W0 + 0.3
    op = K.arch(4, 3.4, 16, SILL, 0, 1.5)
    prism(stone, [(-3.4, -0.2), (3.4, -0.2), (3.4, 6.2), (-3.4, 6.2)], z0, z1, holes=[op])
    K.moulding(trim, [(-3.4, 6.0, z1), (3.4, 6.0, z1)], 0.4, 0.3)
    K.archband(trim, 4, 3.4, 0.45, z1, z1 + 0.25, 0, SILL, 16, rise=1.5)
    K.archband(trim, 3.7, 3.25, 0.2, z0 + 0.5, z0 + 0.9, 0, SILL, 16, rise=1.4)
    slab(trim, -2.5, SILL - 0.2, z0 - 0.2, 2.5, SILL, z1 + 0.35, 0.04)
    # broken stubs of old bars

# ------------------------------------------------------------------ clutter
hay = M('hay', '#8a7a50')
for a in (1.5, 2.0, -1.6, -2.05):
    K.blob(hay, math.sin(a) * (RR - 0.7), 0.05, math.cos(a) * (RR - 0.7), 0.9, (1.3, 0.3, 1), 0.3, sub=2, under=0.7)
with at(5.2, 0, -1.5, -1.9):
    box(M('wood_rough', '#4a3c32'), 0, 0.4, 0, 2, 0.08, 0.8, 0.02)
    for sx in (-0.9, 0.9):
        for sz in (-0.33, 0.33): box(M('wood_rough', '#4a3c32'), sx, 0.2, sz, 0.08, 0.4, 0.08, 0.01)
        P.chain((sx, 0.45, -0.35), (sx, 1.6, -0.75), 0.1, rust)
    K.blob(M('fabric', '#6a5a48'), -0.5, 0.5, 0, 0.35, (1.2, 0.3, 0.9), 0.3, sub=1)
lathe(M('wood_worn'), [(0.18, 0), (0.24, 0.4), (0.22, 0.4), (0.17, 0.05), (0, 0.05)], -4.6, 0, -2.6, 10); torus(iron, -4.6, 0.3, -2.6, 0.225, 0.015, 10, 3)
P.pot(4.3, 0, 3.6, 1.2, '#6a5040', 2); P.pot(4.6, 0, 3.3, 1.0, '#5a4a40', 0)
for i in range(14):
    a = rnd(0.6, 2.2) * R.choice((-1, 1)); r = rnd(5.4, 6.2)
    P.rock(math.sin(a) * r, 0, math.cos(a) * r, rnd(0.1, 0.3), m=M('rock', '#5a5a5a'), sub=0)
# tally scratches
for i in range(23):
    a = -1.32 + (i // 5) * 0.07 + (i % 5) * 0.011
    with at(math.sin(a) * (RR - 0.01), 1.3, math.cos(a) * (RR - 0.01), a + PI, rz=1.0 if i % 5 == 4 else rnd(-.08, .08)):
        box(M('paint', '#a8a8a0', rough=1), 0, 0, 0.01, 0.015, 0.3, 0.01, 0)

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

# the kingdom across the water
with K.group('far', noshadow=True):
    P.far_castle(14, -22, 420, 1.7, PI, lit=0.95)
    K.blob(M('rock', '#2a3040', noEdges=True, scale=8), 10, -40, 430, 160, (1.8, 0.16, 0.6), 0.2, sub=2, under=1)
    for i in range(50):
        x = rnd(-200, 220); P.far_house(x, -24 + rnd(-2, 2), rnd(360, 400), 8, 8, rnd(6, 12), PI, '#6a6a78', '#3a3a50', 1)
    for i in range(10):
        a = TAU * i / 10; K.blob(M('rock', '#2a3040', noEdges=True, scale=8), math.sin(a) * 600, -40, math.cos(a) * 600, 150, (1.8, 0.4, 1), 0.3, sub=1, under=1)


def shade(Pp, N):
    y = Pp[:, 1]
    return np.where(N[:, 1] > 0.7, 1.0, 0.65 + 0.35 * np.clip(y / 2.5, 0, 1)) * (1 - 0.25 * np.clip((y - 9) / 5, 0, 1))
K.S['shade'] = shade
K.finish('cell')
