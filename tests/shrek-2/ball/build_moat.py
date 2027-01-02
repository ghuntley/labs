"""The outer wall, moat and drawbridge. Layout mirrors stages/moat.js."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import kit as K
import parts as P
from kit import at, box, slab, cyl, ball, lathe, tube, rod, beam, prism, torus, PI, TAU, R, rnd, M

K.begin(31)
L = P.layout('moat'); H = L['h']
WH, WD, GW, GH, SPAN = 20, 10, 10, 15, 16

wall = M('stone_castle', '#8f8c8c', scale=1.8, grime=0.5, moss=0.12)
wall2 = M('stone_wall', '#7c7a7a', scale=1.6, grime=0.5, moss=0.25)
trim = M('stone_castle', '#9a968f', tag='trim', scale=0.7, pom=0.012)
wet = M('stone_dark', '#5a5c58', scale=1.5, wet=0.6, moss=0.4)
pave = M('cobble', '#7a7470', scale=1.3)
flag = M('flagstone', '#807a74', scale=1.3)
roof = M('roof_slate', '#3e4a6a', scale=1.6)
wood = M('wood_worn', '#6e5440', scale=1.5)
beamw = M('wood_rough', '#5a4636', scale=1.5)
iron = M('iron', '#3e3c3c', scale=2)
win = P.painted('window', 0.3, emit=2.2, kind='glass')
dark = M('paint', '#15161a', rough=0.9)
crest = P.painted('crest', 0.9, kind='cloth')

# ------------------------------------------------------------------ curtain wall
for s in (-1, 1):
    x0, x1 = sorted((s * 5, s * 120))
    slab(wall, x0, -2, -WD, x1, WH - 0.3, 0, 0.1)
    slab(flag, x0, WH - 0.3, -WD, x1, WH, 0, 0.05)
    # battered plinth
    with at(0, 0, 0, -PI / 2):
        prism(wet, [(-WD, -10), (1.6, -10), (1.6, -6), (0, -1.5), (-WD, -1.5)], -x1, -x0)
    K.moulding(trim, [(x0, -1.8, 0), (x1, -1.8, 0)], 0.7, 0.4, kind='round')
    K.moulding(trim, [(x0, 9, 0), (x1, 9, 0)], 0.5, 0.25, kind='flat')
    # machicolated parapet
    K.moulding(trim, [(x0, WH - 1.6, 0), (x1, WH - 1.6, 0)], 1.6, 0.9)
    for i in range(int((x1 - x0) / 1.6)):
        cx = x0 + 0.8 + i * 1.6
        with at(cx, WH - 1.4, 0, -PI / 2):
            prism(trim, [(-0.1, 0), (-0.1, -2.2), (0.3, -1.9), (0.45, -1.1), (0.85, -0.7), (0.85, 0)], -0.25, 0.25)
    slab(wall, x0, WH, -0.8, x1, WH + 1.1, 0.9, 0.06)
    P.merlons(wall, (x0, WH + 1.1, 0.4), (x1, WH + 1.1, 0.4), 1.3, 1.7, 1.1, 1.0)
    slab(wall, x0, WH, -WD, x1, WH + 1.0, -WD + 0.6, 0.06)
    # buttresses, slits, banners
    for i in range(8):
        bx = s * (17 + i * 13.5)
        if abs(abs(bx) - 52) < 8 or abs(abs(bx) - 11) < 6:
            continue
        with at(bx, 0, 0, -PI / 2):
            prism(wall2, [(-0.2, -6), (2.4, -6), (2.4, 2), (1.2, 12), (-0.2, 15)], -1.3, 1.3)
        cx = bx + s * 6.7
        if abs(abs(cx) - 52) > 8:
            for yy in (4, 12):
                with at(cx + (2 if yy > 8 else -2), yy, 0):
                    P.window(trim, 0, 0, 0.7, 2.6, 0, win if R.random() < 0.6 else dark, 0.3, 0.3, False, True, n=6)
            if i % 2 == 0:
                P.banner(crest, cx - 1.5 * s, 17, 0.5, 3.2, 9.5)
slab(flag, -5, WH - 0.3, -WD, 5, WH, 0, 0.05)

# ------------------------------------------------------------------ gatehouse
gate = K.arch(GW, GH, 16, 0, 0, 4.5)
outer = [(-7, -10), (7, -10), (7, WH - 0.3), (-7, WH - 0.3)]
prism(wall, outer, -WD, -0.6, holes=[K.arch(GW, GH, 16, 0.001, 0, 4.5)])
# recess that receives the raised leaf
for s in (-1, 1):
    slab(wall, s * 5.2, -10, -0.6, s * 7, WH - 0.3, 0.2, 0.05)
slab(wall, -5.2, 16.6, -0.6, 5.2, WH - 0.3, 0.2, 0.05)
slab(wet, -5.2, -10, -0.6, 5.2, -0.9, 0.2, 0.05)
K.archband(trim, GW, GH, 0.5, -0.6, -0.25, 0, 0, 16, rise=4.5)
K.archband(trim, GW - 0.6, GH - 0.3, 0.5, -WD - 0.4, -WD + 0.2, 0, 0, 16, rise=4.3)
for z in (-3.5, -7):
    K.archband(trim, GW - 0.5, GH - 0.25, 0.4, z - 0.4, z + 0.4, 0, 0, 16, rise=4.3)
slab(pave, -5.2, -1, -WD - 1, 5.2, 0, 0, 0.03)
# raised portcullis teeth
for i in range(11):
    x = -4.5 + i * 0.9; top = 10.5 + 4.5 * math.sqrt(max(0, 1 - (x / 5) ** 2))
    box(iron, x, top, -2.2, 0.18, 3.2, 0.18, 0.02); lathe(iron, [(0, -0.5), (0.13, 0)], x, top - 1.6, -2.2, 4)
box(iron, 0, 13.2, -2.2, 8, 0.18, 0.2, 0.02)
# parapet over the gate, open in the middle for the vat
for s in (-1, 1):
    x0, x1 = sorted((s * 3, s * 7))
    K.moulding(trim, [(x0, WH - 1.6, 0.2), (x1, WH - 1.6, 0.2)], 1.6, 0.7)
    slab(wall, x0, WH, -0.8, x1, WH + 1.1, 0.9, 0.06); P.merlons(wall, (x0, WH + 1.1, 0.4), (x1, WH + 1.1, 0.4), 1.3, 1.4, 0.8, 1.0)
    # chain ports
    box(dark, s * 4.3, 17.6, 0.21, 0.8, 1.4, 0.05, 0); K.frame(trim, K.rect(s * 4.3 - 0.7, 16.7, s * 4.3 + 0.7, 18.6), K.rect(s * 4.3 - 0.4, 16.9, s * 4.3 + 0.4, 18.3), 0.2, 0.5)
slab(trim, -3, WH - 0.5, -0.8, 3, WH + 0.15, 1.0, 0.06)
prism(P.gold(), [(-1.1, 19.2), (1.1, 19.2), (1.1, 18), (0, 16.9), (-1.1, 18)], 0.2, 0.4)
prism(M('paint', '#8a1a24'), [(-0.85, 19), (0.85, 19), (0.85, 18.1), (0, 17.2), (-0.85, 18.1)], 0.4, 0.45)
prism(P.gold(), K.star(0.5, 0.22, 6, 0, 18.3), 0.45, 0.5)
for s in (-1, 1):
    for z in (-2.5, -8.5):
        P.torch(s * 4.95, 4, z, -s * PI / 2, 1.6)

# towers
for (x, z, r) in L['TOWERS']:
    big = r > 5.8; h = 30 if not big else 27
    lathe(wet, [(r * 1.25, -10), (r * 1.25, -6), (r * 1.05, -1)], x, 0, z, 28)
    P.tower(wall, roof, x, -1.5, z, r, h + 1.5, trim, r * 2.8, 28, win, 9, 0.65, dark)
    P.flag(M('fabric', '#8a1c2a', double=True), x, h + r * 0.25 + r * 2.8, z, 5, 6, yaw=0.3)
    if not big:
        s = 1 if x > 0 else -1
        # a bartizan on the outer shoulder
        a = s * 0.8; bx, bz = x + math.sin(a) * (r + 0.4), z + math.cos(a) * (r + 0.4)
        lathe(trim, [(0.1, 15), (0.8, 16), (1.5, 17.5), (1.7, 18)], bx, 0, bz, 12); cyl(wall, bx, 18, bz, 1.6, 7, n=12); P.spire(roof, bx, 25, bz, 1.7, 6.5, 12, P.gold())
        with at(bx, 21, bz, a):
            P.window(trim, 0, 0, 0.6, 1.8, 1.5, win, 0.2, 0.15, False, False, n=5, key=False)
        with at(x, 0, z, -s * 0.15):
            P.banner(crest, 0, 22, r + 0.35, 3.4, 10)
        a = math.atan2(s * 6.5 - x, 1.8 - z)
        P.torch(x + math.sin(a) * r, 5.2, z + math.cos(a) * r, a, 2.2)
        P.brazier(s * 4.6, WH, -8.5, 1.3)

# ------------------------------------------------------------------ drawbridge (built lowered; the view raises it)
with K.group('bridge', (0, 0, 0)):
    n = 32
    for i in range(n):
        z = (i + 0.5) * SPAN / n
        box(wood, rnd(-.03, .03), -0.15, z, GW - 0.1 + rnd(-.05, .05), 0.3, SPAN / n - 0.03, 0.03, K.jit(0.25))
    for x in (-4.6, -2.3, 0, 2.3, 4.6):
        box(beamw, x, -0.6, SPAN / 2, 0.6, 0.6, SPAN, 0.05)
    for z in (0.4, 4, 8, 12, 15.6):
        box(beamw, 0, -0.62, z, GW, 0.55, 0.55, 0.05)
    for k in range(4):
        for q in (-1, 1):
            beam(beamw, (q * 4.4, -0.62, 0.6 + k * 3.9), (q * 0.2, -0.62, 3.9 + k * 3.9), 0.4, 0.4)
            beam(beamw, (q * 0.2, -0.62, 0.6 + k * 3.9), (q * 4.4, -0.62, 3.9 + k * 3.9), 0.35, 0.35)
    for z in (2, 6, 10, 14):
        box(iron, 0, 0.01, z, GW - 0.2, 0.05, 0.3, 0.01)
        for i in range(10):
            K.bulb(iron, -4.5 + i, 0.04, z, 0.07)
    for q in (-1, 1):
        box(iron, q * 4.3, 0.1, 15, 0.7, 0.25, 0.7, 0.04)
        with at(q * 4.3, 0.4, 15, rz=PI / 2):
            torus(iron, 0, 0, 0, 0.3, 0.08, 10, 5)
    with at(0, -0.4, 0.2, rz=PI / 2):
        cyl(iron, 0, -5.2, 0, 0.3, 10.4, n=10, bot=True)

# ------------------------------------------------------------------ far bank
for s in (-1, 1):
    x0, x1 = sorted((s * 6.5, s * 130))
    with at(0, 0, 0, -PI / 2):
        prism(wet, [(SPAN - 1.2, -10), (SPAN + 3, -10), (SPAN + 3, -0.4), (SPAN + 0.2, -0.4), (SPAN, -1.2)], -x1, -x0)
    slab(trim, x0, -0.5, SPAN - 0.1, x1, 0.12, SPAN + 1.0, 0.06)
    # abutment posts
    box(wall2, s * 6.5, -4.5, SPAN + 1, 2.4, 11, 3, 0.08); box(trim, s * 6.5, 1.1, SPAN + 1, 2.8, 0.4, 3.4, 0.06)
    box(wall2, s * 6.5, 2.6, SPAN + 1, 1.6, 2.8, 1.6, 0.08); box(trim, s * 6.5, 4.1, SPAN + 1, 2.0, 0.3, 2.0, 0.05)
    P.brazier(s * 6.5, 4.25, SPAN + 1, 1.5)
    for i in range(14):
        P.rock(s * rnd(9, 90), -5.6, SPAN - rnd(0.5, 1.6), rnd(0.8, 1.8), m=M('rock_mossy', scale=1), sub=1)
slab(wall2, -5.4, -10, SPAN, 5.4, -1.0, SPAN + 3, 0.05); slab(pave, -5.4, -1.0, SPAN + 0.02, 5.4, 0.02, SPAN + 2.5, 0.03)
slab(wet, -130, -10, -2, 130, -9, SPAN + 1, 0)

# ------------------------------------------------------------------ inner yard
slab(pave, -30, -0.5, -44, 30, 0, -WD, 0)
for s in (-1, 1):
    slab(wall, s * 28, 0, -46, s * 32, 12, -WD, 0.1); P.merlons(wall, (s * 28.4, 12, -WD), (s * 28.4, 12, -44), 1.1, 1.4, 1, 0.8)
    with at(s * 28, 0, -26, -s * PI / 2):
        for i in range(4):
            cx = -12 + i * 8
            K.archband(trim, 5, 7, 0.5, 0, 0.5, cx, 0, 10); prism(wall2, K.arch(5, 7, 10, 0, cx), 0.02, 0.02)
            if i % 2:
                prism(wood, K.arch(2.4, 4, 8, 0, cx), 0, 0.15, back=False)
            else:
                P.window(trim, cx, 2.5, 1.4, 2.8, 0.02, win, 0.25, 0.25, True, True, n=6)
            P.torch(cx + 4, 4, 0.05, 0, 1.5)
# inner gate toward the palace
with at(0, 0, -42):
    prism(wall, K.rect(-32, 0, 32, 14), -4, 0, holes=[K.arch(9, 10, 12, 0.001, 0, 4)])
    K.archband(trim, 9, 10, 0.8, 0, 0.6, 0, 0, 12, rise=4); K.archband(wall2, 10.6, 10.8, 0.6, 0, 0.3, 0, 0, 12, rise=4.6)
    P.merlons(wall, (-32, 14, -0.4), (32, 14, -0.4), 1.2, 1.5, 1, 0.8)
    slab(pave, -6, -0.5, -30, 6, 0, 0, 0)
    for s in (-1, 1):
        P.tower(wall, roof, s * 9, 0, -2, 3.5, 20, trim, 10, 18, win, 5, 0.8, dark)
        P.banner(crest, s * 17, 12.5, 0.4, 3, 8); P.banner(crest, s * 23, 12.5, 0.4, 3, 8)
        P.brazier(s * 6, 0, 3, 1.4)
        # festive awning glimpsed beyond
        for k in range(3):
            P.festoon((s * 5, 9, -6 - k * 6), (-s * 5, 9, -9 - k * 6), 1.5, r=0.15)
# winch frame
with at(9, 0, -16):
    for s in (-1, 1):
        box(beamw, s * 1.5, 0.15, 0, 0.4, 0.3, 2.4, 0.04)
        beam(beamw, (s * 1.5, 0.2, -1), (s * 1.5, 1.6, 0), 0.3); beam(beamw, (s * 1.5, 0.2, 1), (s * 1.5, 1.6, 0), 0.3)
        box(iron, s * 1.5, 1.4, 0, 0.45, 0.5, 0.5, 0.04)
with K.group('winch', (9, 1.4, -16)):
    with at(9, 1.4, -16, rz=PI / 2):
        cyl(beamw, 0, -1.3, 0, 0.55, 2.6, n=14, bot=True); cyl(iron, 0, -2.1, 0, 0.12, 4.2, n=8, bot=True)
        for i in range(12):
            torus(iron, 0, -1.1 + i * 0.2, 0, 0.62, 0.09, 14, 5)
        for s in (-1, 1):
            cyl(iron, 0, s * 1.25 - 0.05, 0, 0.85, 0.1, n=14, bot=True)
            for i in range(6):
                a = TAU * i / 6; rod(beamw, (0, s * 1.95, 0), (math.sin(a) * 1.3, s * 1.95, math.cos(a) * 1.3), 0.07, 6)
    P.gear(iron, 9 + 1.85 - 0.1, 1.4, -16, 1.0, 14, 0.12, PI / 2)
# chain from the winch to the wall head
box(beamw, 4, 14.3, -10.6, 1.2, 0.6, 1.6, 0.05)
with at(4, 14, -11, rz=PI / 2):
    torus(iron, 0, 0, 0, 0.5, 0.12, 12, 5)
tube(iron, K.sag((4, 14, -11), (9, 2, -16), 0.4, 8), 0.09, 5)
# yard clutter
for i in range(16):
    s = R.choice((-1, 1)); x = s * rnd(20, 26.5); z = rnd(-39, -13)
    k = R.random()
    if k < 0.4: P.barrel(x, 0, z, 0.5, 1.2)
    elif k < 0.75: P.crate(x, 0, z, rnd(1, 1.5), rnd(0, 1))
    else: P.sack(x, 0, z, 1.3, rnd(0, 3))
for s in (-1, 1):
    with at(s * 16, 0, -11):
        box(beamw, 0, 1.6, 0, 4, 0.15, 0.2); [box(beamw, q * 1.9, 0.9, 0, 0.2, 1.8, 0.2) for q in (-1, 1)]
        for i in range(8):
            rod(wood, (-1.6 + i * 0.45, 0, -0.5), (-1.6 + i * 0.45, 3.2, 0.1), 0.03, 4); lathe(M('steel'), [(0.06, 0), (0, 0.4)], -1.6 + i * 0.45, 3.2, 0.1, 4)
    P.brazier(s * 14, 0, -26, 1.4)

# ------------------------------------------------------------------ wall-walk clutter
for s in (-1, 1):
    for i in range(10):
        x = s * rnd(18, 46); z = rnd(-9, -8.3)
        if R.random() < 0.5: P.barrel(x, WH, z, 0.5, 1.2)
        else: P.crate(x, WH, z, 1.1, rnd(0, 0.5))
    for (cx, cy, cz) in L['CATAPULTS']:
        if cx * s < 0: continue
        for k in range(6):
            ball(M('rock', '#4a4448'), cx - s * 3.4 + (k % 3) * 0.7 - 0.7, WH + 0.35 + (k // 3) * 0.55, cz - 2.5 + (k // 3) * 0.2, 0.4, n=8)
        P.brazier(cx + s * 5, WH, -8, 1.2)

# ------------------------------------------------------------------ catapult
with K.group('catapult'):
    for s in (-1, 1):
        box(beamw, s * 1.4, 0.9, 0, 0.4, 0.45, 5.6, 0.04)
        beam(beamw, (s * 1.4, 1, 1.2), (s * 1.4, 4.2, 0.6), 0.38); beam(beamw, (s * 1.4, 1, -1.4), (s * 1.4, 3.6, 0.65), 0.3); beam(beamw, (s * 1.4, 1, 2.6), (s * 1.4, 3.2, 0.8), 0.3)
        for z in (-2, 2):
            P.wheel(wood, s * 1.85, 0.8, z, 0.8, 0.25, 8, 0, iron)
        box(iron, s * 1.4, 4.2, 0.6, 0.5, 0.5, 0.5, 0.04)
    for z in (-2.6, -0.6, 1.2, 2.6):
        box(beamw, 0, 0.9, z, 3.2, 0.4, 0.4, 0.04)
    box(beamw, 0, 4.2, 0.6, 3.4, 0.45, 0.45, 0.04); box(M('leather'), 0, 4.2, 0.35, 1, 0.6, 0.3, 0.08)
    with at(0, 1.3, -0.6, rz=PI / 2):
        cyl(K.M('rope', scale=3), 0, -1.3, 0, 0.35, 2.6, n=10)
    with at(0, 1.3, -2.6, rz=PI / 2):
        cyl(beamw, 0, -1.5, 0, 0.2, 3, n=8)
with K.group('catarm', (0, 1.3, -0.6)):
    # arm lies back toward -Z at rest
    with at(0, 1.3, -0.6, rx=-1.35):
        box(beamw, 0, 2.2, 0, 0.4, 4.8, 0.4, 0.05)
        for y in (0.8, 2.2, 3.6):
            box(iron, 0, y, 0, 0.48, 0.2, 0.48, 0.02)
        with at(0, 4.6, 0.2, rx=PI / 2):
            lathe(iron, [(0, -0.3), (0.5, -0.2), (0.8, 0.2), (0.85, 0.35), (0.75, 0.35), (0.4, 0), (0, -0.1)], n=12)
            K.blob(K.lamp('ammo', 5), 0, 0.35, 0, 0.55, amp=0.2, sub=2, col='#9060ff', under=1)

# ------------------------------------------------------------------ milk vat
with K.group('vatframe', (0, WH, -2)):
    for s in (-1, 1):
        beam(beamw, (s * 2.9, WH, -3.6), (s * 2.9, WH + 2.6, -2), 0.35); beam(beamw, (s * 2.9, WH, -0.6), (s * 2.9, WH + 2.6, -2), 0.35)
        box(iron, s * 2.9, WH + 2.5, -2, 0.5, 0.6, 0.6, 0.04)
    K.blob(K.lamp('flame', 6), 0, WH + 0.1, -2, 1.4, (1.3, 0.2, 0.9), 0.3, sub=1, col='#ff6010', under=1)
with K.group('vat', (0, WH + 2.5, -2)):
    with at(0, WH + 2.5, -2, s=(1.25, 1, 0.85)):
        cu = M('copper', '#8a6a58', scale=2, tag='vat', rough=0.45)
        lathe(cu, [(0, -2.1), (1.0, -2.0), (1.7, -1.4), (2.0, -0.4), (1.95, 0.8), (2.1, 1.2), (2.15, 1.4), (1.9, 1.4), (1.8, 0.8), (1.8, -0.5)], n=28)
        for y in (-0.9, 0.4):
            torus(iron, 0, y, 0, 2.0 if y > 0 else 1.93, 0.08, 28, 5)
        K.disc(M('icing', '#fbf8f0', rough=0.2), 0, 1.0, 0, 1.86, 24)
        for i in range(14):
            a = rnd(0, TAU); r = rnd(0, 1.5); ball(M('icing', '#fbf8f0', rough=0.2), math.sin(a) * r, 1.0, math.cos(a) * r, rnd(0.15, 0.35), (1, 0.6, 1), 8)
    with at(0, WH + 2.5, -2, rz=PI / 2):
        cyl(iron, 0, -3.1, 0, 0.18, 6.2, n=8, bot=True)

# ------------------------------------------------------------------ the palace beyond and the country around
with K.group('far', noshadow=True):
    P.far_castle(0, 6, -150, 2.4, 0, lit=0.85)
    K.blob(M('grass', '#3a4a2a', noEdges=True), 0, -10, -150, 90, (1.3, 0.25, 0.8), 0.1, sub=2, under=1)
    P.far_castle(-120, 0, -120, 1.2, 0.5, lit=0.6, seed=5); P.far_castle(120, 0, -130, 1.3, -0.5, lit=0.6, seed=8)
    slab(M('grass', '#3a4a2a', noEdges=True), -400, -1, -400, 400, -0.05, -8, 0)
    for i in range(40):
        x = rnd(-160, 160); z = rnd(-110, -55)
        if abs(x) < 14: continue
        P.far_house(x, 0, z, rnd(7, 12), rnd(7, 10), rnd(6, 12), rnd(-.3, .3), R.choice(['#a8a098', '#b0a090', '#9898a0']), R.choice(['#4a5470', '#6a4a48']), 0.8)
    for s in (-1, 1):
        for i in range(3):
            x = s * (125 + i * 45); z = -10 - i * 25
            with at(x, 0, z, s * 0.5):
                box(wall, 0, 5, 0, 60, 30, 8, 0); P.merlons(wall, (-30, 20, 3.6), (30, 20, 3.6), 1.3, 1.7, 1.1, 1)
            cyl(wall, x + s * 25, -10, z - 14, 6, 40, n=12); P.spire(roof, x + s * 25, 30, z - 14, 6.5, 16, 12)

for (x, z, r) in L['ROCKS']:
    P.rock(x, 0, z, r * 1.05, (1.1, 0.9, 1), sub=3); P.rock(x + r, 0, z + r * 0.5, r * 0.5); P.rock(x - r * 0.8, 0, z - r * 0.6, r * 0.4, sub=1)
# inner face of the curtain wall
with at(0, 0, -WD, PI):
    for s in (-1, 1):
        for i in (1, 2):
            cx = s * (12 + i * 6.5)
            K.archband(trim, 4.5, 8, 0.5, 0, 0.5, cx, 0, 10); prism(wall2, K.arch(4.5, 8, 10, 0, cx), 0.02, 0.02)
            P.window(trim, cx, 11, 1.2, 3, 0, win, 0.3, 0.3, True, True, n=6)
        P.banner(crest, s * 9.5, 18, 0.5, 2.6, 7)
        P.torch(s * 7, 4.5, 0.05, 0, 1.6)
    K.moulding(trim, [(-28, 17.8, 0), (28, 17.8, 0)], 1.0, 0.5)
# broken field walls and fences out on the verges
for s in (-1, 1):
    for i in range(16):
        z = 26 + i * 11; x = s * (50 + 2 * math.sin(i))
        if R.random() < 0.8:
            box(wall2, x, H(x, z) + 0.5, z, 1.2, 1.8, 10.5, 0.15, yaw=0.1 * math.cos(i))
# tree prototypes for instancing
with K.group('oak'):
    P.tree(0, 0, 0, 14, 6, '#6a8a48', 70, 0)
with K.group('oak2'):
    P.tree(0, 0, 0, 11, 5.5, '#7a8a40', 60, 0)
with K.group('pine'):
    P.pine(0, 0, 0, 16, '#4a7a58', 9)
with K.group('shrub'):
    P.bush(0, 0, 0, 1.6, '#6a8a48', 16)
with K.group('boulder'):
    P.rock(0, 0, 0, 2, sub=2)


def shade(Pp, N):
    y = Pp[:, 1]
    g = np.where(y < 0, 0.55 + 0.45 * np.clip((y + 6) / 6, 0, 1), 1.0)
    g = g * np.where((Pp[:, 2] < -WD) & (y < 3), 0.75 + 0.25 * np.clip(y / 3, 0, 1), 1)
    return g * (1 - 0.1 * (0.5 + 0.5 * np.sin(Pp[:, 0] * 0.21 + y * 0.3)))
K.S['shade'] = shade
K.finish('moat')
