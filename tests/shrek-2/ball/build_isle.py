"""The island prison. Layout mirrors stages/isle.js."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import kit as K
import parts as P
from kit import at, box, slab, cyl, ball, lathe, tube, rod, beam, prism, torus, PI, TAU, R, rnd, M

K.begin(44)
L = P.layout('isle'); H = L['h']
TX, TZ, TR = L['ISLE']['tower']; RF = L['ISLE']['roof']; NX, NZ = L['ISLE']['net']

stone = M('stone_dark', '#5e5c60', scale=1.6, grime=0.6, moss=0.2)
stone2 = M('stone_wall', '#66625e', scale=1.4, grime=0.6, moss=0.3)
trim = M('stone_dark', '#74727a', tag='trim', scale=0.8)
rockm = M('rock', '#55555a', scale=1.5)
pave = M('cobble', '#6a6664', grime=0.6, wet=0.3)
flag = M('flagstone', '#6e6a68', wet=0.25)
wood = M('wood_worn', '#5e4c40')
rough = M('wood_rough', '#4e4036')
iron = M('iron', '#3a3838')
rust = M('iron_rust')
roof = M('roof_slate', '#34384a')
ember = K.lamp('ember', 2.5)
dark = M('paint', '#0c0c10', rough=1)

# ------------------------------------------------------------------ island plinth and yard
K.floor(pave, K.rect(-17.5, -30.5, 17.5, 27.5), -0.4, 0.01)
edge = [(-17.5, 0, 27.5), (17.5, 0, 27.5), (17.5, 0, -30.5), (-17.5, 0, -30.5)]
for i in range(4):
    a, b = edge[i], edge[(i + 1) % 4]
    K.sweep(stone2, [(-0.6, -9), (1.2, -9), (0.3, -1), (0.3, 0.0), (-0.6, 0.0)], [a, b])
    ln = math.dist(a, b)
    for k in range(int(ln / 3.2)):
        t = (k + 0.5) / int(ln / 3.2); x, z = a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t
        if abs(x) < 5 and z > 20: continue
        ox, oz = (0, 1) if i == 0 else (1, 0) if i == 1 else (0, -1) if i == 2 else (-1, 0)
        P.rock(x + ox * rnd(1.5, 4), -6, z + oz * rnd(1.5, 4), rnd(2, 4), (1.2, 1.1, 1.2), rockm, 1)
# low parapet around the yard
def parapet(a, b, h=0.9):
    K.sweep(stone2, [(-0.35, 0), (0.35, 0), (0.35, h), (-0.35, h)], [a, b]); K.sweep(trim, [(-0.45, h), (0.45, h), (0.45, h + 0.15), (-0.45, h + 0.15)], [a, b])
parapet((-17.3, 0, 27.3), (-5, 0, 27.3)); parapet((5, 0, 27.3), (17.3, 0, 27.3))
parapet((17.3, 0, 27.3), (17.3, 0, -30.3)); parapet((-17.3, 0, -30.3), (-17.3, 0, 27.3)); parapet((17.3, 0, -30.3), (-17.3, 0, -30.3))
for x, z in ((-17.3, 27.3), (17.3, 27.3), (-17.3, -30.3), (17.3, -30.3), (-17.3, 10), (17.3, 10), (-11, 27.3), (11, 27.3)):
    box(stone, x, 0.9, z, 1.2, 1.8, 1.2, 0.06); lathe(iron, [(0.4, 1.8), (0, 2.8)], x, 0, z, 4, a0=PI / 4)

# ------------------------------------------------------------------ causeway
slab(flag, -3, -1.2, 27, 3, 0.01, 59, 0.05)
with at(0, 0, 0, -PI / 2):
    holes = [K.arch(6, 7, 10, -9.5, 32 + i * 8.5, 3) for i in range(3)]
    prism(stone2, [(27, -10), (60, -10), (60, -1.2), (27, -1.2)], -2.6, 2.6, holes=holes)
for s in (-1, 1):
    parapet((s * 2.75, 0, 27.5), (s * 2.75, 0, 58), 0.85)
    for z in (36, 44.5, 53):
        box(stone, s * 2.8, 0.8, z, 0.9, 1.6, 0.9, 0.05)
        if (z > 40) == (s > 0) or z == 44.5:
            rod(iron, (s * 2.8, 1.6, z), (s * 2.8, 3.2, z), 0.05, 5); P.lantern(s * 2.8, 3.2, z, 1.3, '#ffa040')
    box(stone, s * 3.4, 1.5, 59, 1.6, 3, 1.6, 0.08); lathe(trim, [(1.2, 3), (0, 4.2)], s * 3.4, 0, 59, 4, a0=PI / 4)
    P.brazier(s * 5.5, 0, 61, 1.1)

# ------------------------------------------------------------------ gate
for s in (-1, 1):
    box(stone, s * 4, 3, 26, 2, 6, 2, 0.08); box(trim, s * 4, 6.1, 26, 2.4, 0.4, 2.4, 0.06); box(trim, s * 4, 0.4, 26, 2.3, 0.8, 2.3, 0.06)
    lathe(roof, [(1.6, 6.3), (0.9, 7.2), (0, 9.5)], s * 4, 0, 26, 4, a0=PI / 4); rod(iron, (s * 4, 9.3, 26), (s * 4, 10.5, 26), 0.05, 4)
    P.torch(s * 4, 3.9, 27, 0, 1.4)
    # open iron leaves
    with at(s * 3, 0, 25.6, s * 1.35):
        for i in range(8):
            x = -s * (0.15 + i * 0.36); rod(iron, (x, 0.1, 0), (x, 4.6 - i * 0.08, 0), 0.04, 5); lathe(iron, [(0.08, 0), (0, 0.3)], x, 4.6 - i * 0.08, 0, 4)
        for y in (0.5, 2.2, 3.8):
            box(iron, -s * 1.4, y, 0, 2.8, 0.1, 0.08, 0.01)
K.archband(stone, 6, 7.4, 0.9, 25.3, 26.7, 0, 0, 14, legs=False, rise=2.2)
box(rough, 0, 6.6, 26.9, 4.4, 1.2, 0.15, 0.03); K.panel(P.painted('sign_jail', 0.8), -2.1, 6.08, 2.1, 7.12, 26.99)
for i in range(9):
    x = -2.6 + i * 0.65; y = 5.2 + 2.2 * math.sqrt(max(0, 1 - (x / 3) ** 2)); lathe(iron, [(0, -0.7), (0.07, 0.1)], x, y, 26, 4)

# ------------------------------------------------------------------ the great tower
TH = 52
prof = [(TR * 1.25, -1), (TR * 1.12, 3), (TR, 7), (TR * 0.95, 20), (TR * 0.86, 36), (TR * 0.8, TH)]
lathe(stone, prof, TX, 0, TZ, 40)
rad = lambda y: float(np.interp(y, [p[1] for p in prof], [p[0] for p in prof]))
for y in (7, 20, 36):
    r = rad(y); lathe(trim, [(r - 0.1, y - 0.4), (r + 0.4, y - 0.2), (r + 0.4, y + 0.3), (r - 0.1, y + 0.5)], TX, 0, TZ, 40)
# buttress fins
for i in range(10):
    a = TAU * (i + 0.5) / 10
    with at(TX, 0, TZ, a - PI / 2):
        prism(stone2, [(TR * 0.7, -1), (TR + 3.2, -1), (TR + 3.0, 4), (TR + 1.4, 10), (TR + 0.9, 24), (TR * 0.86 + 0.6, 34), (TR * 0.7, 40)], -0.7, 0.7)
        lathe(trim, [(0.9, 0), (0, 3)], TR + 2.3, 5.5, 0, 4, a0=PI / 4)
# crown
r = rad(TH)
lathe(trim, [(r - 0.1, TH - 3), (r + 0.8, TH - 1.5), (r + 1.6, TH), (r + 1.6, TH + 1.6), (r + 0.8, TH + 1.6), (r + 0.8, TH + 0.5), (0, TH + 0.5)], TX, 0, TZ, 40)
P.corbels(trim, TX, TH - 0.2, TZ, r, 28, 1.4, 3)
P.ring_merlons(stone, TX, TH + 1.6, TZ, r + 1.2, 20, 1.6, 0.8)
lathe(stone, [(r * 0.6, TH), (r * 0.55, TH + 9), (r * 0.65, TH + 10), (r * 0.65, TH + 11)], TX, 0, TZ, 20)
P.spire(roof, TX, TH + 11, TZ, r * 0.68, 16, 20, iron)
for i in range(4):
    a = TAU * i / 4 + 0.6; bx, bz = TX + math.sin(a) * (r + 1), TZ + math.cos(a) * (r + 1)
    lathe(trim, [(0.1, TH - 6), (1.8, TH - 1), (1.8, TH)], bx, 0, bz, 10); cyl(stone, bx, TH, bz, 1.7, 7, n=10); P.spire(roof, bx, TH + 7, bz, 1.9, 8, 10, iron)
# slit windows, a few glowing
for i in range(46):
    a = (i % 10) / 10 * TAU + rnd(-0.08, 0.08); y = rnd(9, TH - 6); r = rad(y + 1)
    with at(TX + math.sin(a) * r, y, TZ + math.cos(a) * r, a):
        lit = R.random() < 0.3
        K.frame(trim, K.arch(1.5, 3.4, 6, -0.3), K.arch(0.8, 2.8, 6), -0.3, 0.25)
        prism(ember if lit else dark, K.arch(0.8, 2.8, 6), 0.05, 0.05, col=R.choice(['#ff7030', '#ff9040', '#e04a20']) if lit else None)
        for q in (-0.15, 0.15):
            box(iron, q, 1.3, 0.15, 0.06, 2.6, 0.06, 0)
# great door
with at(TX, 0, TZ + TR + 1.6):
    prism(stone2, [(-4.5, -0.5), (4.5, -0.5), (4.5, 8), (0, 11.5), (-4.5, 8)], -5, 0.6, holes=[K.gothic(5, 7.5, 8, 0.001)])
    prism(wood, K.gothic(5, 7.5, 8), -0.4, -0.2)
    K.frame(trim, K.gothic(6.4, 8.6, 8, -0.01), K.gothic(5, 7.5, 8, 0.01), 0.6, 1.0)
    for y in (1.2, 2.8, 4.4):
        box(iron, 0, y, -0.15, 5, 0.25, 0.1, 0.02)
    box(iron, 0, 3.7, -0.15, 0.15, 7.4, 0.12, 0.02)
    for s in (-1, 1):
        with at(s * 0.6, 2, -0.05, rx=PI / 2):
            torus(iron, 0, 0, 0, 0.25, 0.05, 10, 5)
        P.brazier(s * 3.8, 0, 1.8, 1.3)
        P.chain((s * 4.6, 7, 0.7), (s * 4.6, 3, 0.9), 0.3, rust)
# lesser spires crowding the base
for (x, z, r, h) in ((-12, -24, 3.2, 26), (-13.5, -13, 2.4, 17), (8, -27, 3, 32), (-4, -28, 2.6, 22), (13.5, -21, 2.2, 19)):
    P.tower(stone, roof, x, -1, z, r, h, trim, r * 3.4, 14, ember, 5, 0.4, dark)

# ------------------------------------------------------------------ annex with the climbing net
slab(stone2, 4, 0, -24, 16, RF - 0.3, NZ, 0.08)
slab(flag, 3.9, RF - 0.3, -24.1, 16.1, RF, NZ + 0.1, 0.05)
K.moulding(trim, [(8, RF - 1.0, NZ), (16, RF - 1.0, NZ), (16, RF - 1.0, -24)], 0.75, 0.35)
P.merlons(stone2, (15.7, RF, NZ - 0.5), (15.7, RF, -23.5), 1.0, 1.2, 0.8, 0.6); P.merlons(stone2, (15.5, RF, -23.7), (8, RF, -23.7), 1.0, 1.2, 0.8, 0.6)
for x in (9.0, 15.2):
    box(stone, x, RF / 2, NZ + 0.3, 1.0, RF, 0.8, 0.06)
rope = M('rope', '#8a7658', scale=2)
for i in range(13):
    x = NX - 1.8 + i * 0.3; tube(rope, [(x, RF + 0.1, NZ - 0.3), (x, RF + 0.05, NZ + 0.2), (x + rnd(-.03, .03), RF / 2, NZ + 0.24), (x, 0.05, NZ + 0.3)], 0.022, 4)
for j in range(30):
    y = 0.2 + j * 0.3; tube(rope, K.sag((NX - 1.8, y, NZ + 0.25), (NX + 1.8, y, NZ + 0.25), 0.06, 6), 0.018, 4)
rod(rough, (NX - 2.1, RF + 0.15, NZ - 0.3), (NX + 2.1, RF + 0.15, NZ - 0.3), 0.12, 8)
for q in (-1, 1):
    box(rough, NX + q * 2.1, RF + 0.5, NZ - 0.3, 0.25, 1.2, 0.25, 0.03)
    P.barrel(NX + q * 2.6, 0, NZ + 0.9, 0.4, 1.0)
P.torch(15.2, 5, NZ + 0.7, 0, 1.1); P.torch(9.0, 6.5, NZ + 0.7, 0, 1.1)
# hoist beam over the net
beam(rough, (NX, RF + 3, NZ - 2), (NX, RF + 3, NZ + 1.5), 0.25); beam(rough, (NX, RF, NZ - 1.8), (NX, RF + 3, NZ - 1.8), 0.3); beam(rough, (NX, RF + 1.5, NZ - 1.8), (NX, RF + 3, NZ - 0.3), 0.18)
for i in range(3):
    with at(16, 4, -9 - i * 5, PI / 2):
        P.window(trim, 0, 0, 0.9, 2, 0, ember if i == 1 else dark, 0.25, 0.25, False, True, n=6)
        for q in (-0.2, 0.2): box(iron, q, 1, 0.15, 0.06, 2, 0.06, 0)
# hatch
hx, hy, hz = L['props']['hatch']['pos']
lathe(trim, [(1.7, 0), (1.7, 0.12), (1.3, 0.12), (1.3, 0)], hx, hy, hz, 24); K.disc(dark, hx, hy + 0.02, hz, 1.3, 24)
with K.group('hatch', (hx, hy, hz)):
    torus(iron, hx, hy + 0.1, hz, 1.25, 0.07, 24, 5)
    for i in range(-3, 4):
        o = i * 0.33; l = math.sqrt(1.25 ** 2 - o ** 2); rod(iron, (hx + o, hy + 0.1, hz - l), (hx + o, hy + 0.1, hz + l), 0.035, 5); rod(iron, (hx - l, hy + 0.12, hz + o), (hx + l, hy + 0.12, hz + o), 0.035, 5)

# ------------------------------------------------------------------ guard hut
with at(-13, 0, -0.5):
    box(stone2, 0, 0.6, 0, 6, 1.2, 7, 0.05); box(wood, 0, 2.6, 0, 5.8, 2.8, 6.8, 0.03)
    for sx in (-1, 1):
        for sz in (-1, 0, 1):
            box(rough, sx * 2.92, 2.6, sz * 3.4, 0.25, 2.9, 0.25, 0.03)
        box(rough, sx * 2.92, 3.95, 0, 0.28, 0.25, 7.1, 0.03); box(rough, 0, 3.95, sx * 3.42, 6.1, 0.25, 0.28, 0.03)
    P.roof_uv_gable(M('roof_shingle', '#4a4040'), 6, 7, 2.8, 4, 0.6, wall=wood, sagk=0.15)
    box(stone, -1.5, 5.5, -1.5, 1, 4, 1, 0.05); box(trim, -1.5, 7.5, -1.5, 1.3, 0.3, 1.3, 0.04)
    win = P.painted('window', 0.3, emit=1.8, kind='glass')
    with at(2.92, 0, 0, PI / 2):
        box(rough, 0, 1.2, 0.03, 1.4, 2.4, 0.1, 0.02); box(iron, 0, 0.7, 0.1, 1.3, 0.1, 0.04, 0); box(iron, 0, 1.8, 0.1, 1.3, 0.1, 0.04, 0)
        for q in (-2.2, 2.2):
            P.window(rough, q, 1.7, 1.0, 1.1, 0, win, 0.12, 0.12, True, True, 'rect')
        P.lantern(1.1, 2.3, 0.4, 1.0); rod(iron, (1.1, 2.95, 0), (1.1, 2.95, 0.4), 0.02, 4)
    with at(0, 0, 3.42):
        P.window(rough, -1.4, 1.7, 1.0, 1.1, 0, win, 0.12, 0.12, True, True, 'rect')
        # lean-to over the stash
        K.quad(rough, (-0.2, 2.2, 1.6), (2.6, 2.2, 1.6), (2.6, 2.9, 0), (-0.2, 2.9, 0)); K.quad(rough, (-0.2, 2.9, 0), (2.6, 2.9, 0), (2.6, 2.2, 1.6), (-0.2, 2.2, 1.6))
        for q in (-0.1, 2.5): box(rough, q, 1.1, 1.5, 0.14, 2.2, 0.14, 0.02)
        P.crate(2.0, 0, 0.45, 0.7, 0.2); K.panel(P.painted('sign_tnt'), 1.75, 0.1, 2.25, 0.6, 0.9)
        P.barrel(0.1, 0, 0.5, 0.35, 0.9)

# ------------------------------------------------------------------ yard
for i, (x, z, s) in enumerate(L['CRATES']):
    P.crate(x, 0, z, s, 0)
    if i % 2 == 0: P.crate(x + s * 0.1, s, z - s * 0.1, s * 0.55, 0.4)
    else: P.sack(x, s, z, 1.0, i, '#7a6a50', lying=True)
# well
lathe(stone2, [(1.05, 0), (1.05, 0.8), (1.15, 0.85), (1.15, 1.0), (0.8, 1.0), (0.8, 0.3)], -13, 0, 20, 16); K.disc(dark, -13, 0.4, 20, 0.8, 16)
for s in (-1, 1): box(rough, -13 + s * 0.95, 1.6, 20, 0.16, 1.8, 0.16, 0.02)
rod(rough, (-14, 2.1, 20), (-12, 2.1, 20), 0.08, 6)
with at(-13, 0, 20, PI / 2):
    P.roof_uv_gable(M('roof_shingle', '#4a4040'), 1.8, 2.4, 0.8, 2.5, 0.15, wall=None)
lathe(wood, [(0.15, 0), (0.2, 0.3), (0.18, 0.3), (0, 0.05)], -13, 1.3, 20, 8); rod(rope, (-13, 1.6, 20), (-13, 2.1, 20), 0.015, 3)
# clutter along the edges
for i in range(26):
    s = R.choice((-1, 1)); x = s * rnd(15.6, 16.4); z = rnd(-4, 25)
    if 20 < z < 24 and s > 0: continue
    k = R.random()
    if k < 0.35: P.barrel(x, 0, z, 0.4, 1.0)
    elif k < 0.6: P.crate(x, 0, z, rnd(0.7, 1.1), rnd(-.3, .3))
    elif k < 0.8: P.sack(x, 0, z, 1.1, rnd(0, 3), '#8a7a60')
    else: torus(rope, x, 0.08, z, 0.35, 0.08, 10, 5); torus(rope, x, 0.2, z, 0.3, 0.08, 10, 5)
# gibbet cages and a handcart
with at(15.5, 0, 14):
    box(rough, 0, 2.5, 0, 0.3, 5, 0.3, 0.03); box(rough, -1, 4.8, 0, 2.4, 0.25, 0.25, 0.03); beam(rough, (0, 3.6, 0), (-1, 4.7, 0), 0.18)
    rod(iron, (-1.9, 4.7, 0), (-1.9, 4.0, 0), 0.03, 4)
    for i in range(8):
        a = TAU * i / 8; tube(rust, [(-1.9, 4.0, 0), (-1.9 + math.sin(a) * 0.5, 3.5, math.cos(a) * 0.5), (-1.9 + math.sin(a) * 0.5, 2.2, math.cos(a) * 0.5), (-1.9, 2.0, 0)], 0.025, 4)
    for y in (2.3, 2.9, 3.5): torus(rust, -1.9, y, 0, 0.5, 0.03, 12, 4)
with at(-14.5, 0, 12, 0.3):
    box(wood, 0, 0.8, 0, 1.4, 0.1, 2.2, 0.02)
    for s in (-1, 1):
        box(wood, s * 0.7, 1.05, 0, 0.06, 0.5, 2.2, 0.01); P.wheel(rough, s * 0.85, 0.55, 0, 0.55, 0.1, 8, 0, iron); beam(rough, (s * 0.5, 0.8, 1), (s * 0.5, 0.5, 2.4), 0.08)
    K.blob(M('hay'), 0, 1.1, 0, 0.8, (0.8, 0.5, 1.2), 0.2, sub=2, under=1)
for (x, z) in ((-9, -6.5), (6.5, -6.8)):
    P.brazier(x, 0, z, 1.1)

# ------------------------------------------------------------------ shore
for i in range(34):
    x = rnd(-70, 70); z = rnd(64, 130)
    if abs(x) < 8 and z < 85 or (x > -5 and x < 45 and z < 100): continue
    if i % 3: P.dead_tree(x, H(x, z), z, rnd(7, 13), depth=2)
    else: P.pine(x, H(x, z), z, rnd(10, 16), '#3e5a50', 7)
for i in range(30):
    x = rnd(-70, 70)
    if abs(x) < 6: continue
    P.rock(x, -4, rnd(52, 57), rnd(1.5, 4), m=rockm, sub=1)
for i in range(8):
    s = 1 if i % 2 else -1; P.rock(s * rnd(10, 28), 0, rnd(62, 78), rnd(0.8, 2), m=rockm)
# jetty and rowing boat
with at(-14, -3.0, 55):
    for i in range(16): box(wood, 0, 0, -i * 0.5, 2.2, 0.08, 0.45, 0.01, K.jit(0.3))
    for i in range(0, 16, 5):
        for s in (-1, 1): cyl(rough, s * 1.1, -4, -i * 0.5, 0.12, 4.8, n=6)
    with at(3, -0.7, -5, 0.3):
        rings = []
        for k in range(9):
            t = k / 8; w = 0.8 * math.sin(PI * (0.08 + 0.9 * t)) + 0.02
            rings.append([(math.cos(PI + PI * j / 8) * w, 0.5 + math.sin(PI + PI * j / 8) * 0.6 * (0.5 + w), -2 + 4 * t) for j in range(9)])
        K.loft(wood, rings, closed=False, flip=True); K.loft(wood, rings, closed=False)
        for z in (-0.8, 0.3): box(rough, 0, 0.35, z, 1.4, 0.05, 0.3, 0.01)

with K.group('far', noshadow=True):
    P.far_castle(160, 0, -420, 2.2, -0.4, lit=0.9)
    for i in range(18):
        a = TAU * i / 18 + 0.2; d = rnd(380, 520)
        K.blob(M('rock', '#3a4050', noEdges=True, scale=8), math.sin(a) * d, -20, math.cos(a) * d, rnd(80, 140), (1.6, rnd(0.3, 0.6), 1), 0.3, sub=2, under=1)
    for i in range(6):
        a = rnd(-2.5, 2.5); d = rnd(70, 160); x, z = math.sin(a) * d, -abs(math.cos(a)) * d - 20
        P.rock(x, -8, z, rnd(6, 14), (1, 1.6, 1), rockm, 2)


def shade(Pp, N):
    y = Pp[:, 1]
    return np.where(N[:, 1] > 0.7, 1.0, 0.7 + 0.3 * np.clip(y / 3, 0, 1)) * np.where(y < -1, 0.7, 1.0)
K.S['shade'] = shade
K.finish('isle')
