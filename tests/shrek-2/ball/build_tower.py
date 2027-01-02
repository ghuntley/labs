"""The king's study, gallery and high window room. Layout mirrors stages/tower.js."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import kit as K
import parts as P
from kit import at, box, slab, cyl, ball, lathe, tube, rod, beam, prism, torus, PI, TAU, R, rnd, M

K.begin(61)
DROP, SILL = -22, 0.95

ash = M('stone_castle', '#b0a08a', scale=1.3, grime=0.15, macro=0.25)
ash2 = M('stone_castle', '#8e8478', scale=1.0, grime=0.4, tag='b')
trim = M('plaster', '#b0a28c', tag='trim', grime=0.3)
oak = M('wood_dark')
oak2 = M('wood_worn', '#6a4a32')
boards = M('wood_floor', '#7a5638')
flags = M('flagstone', '#8a8076', scale=0.8)
gold = P.gold(); iron = P.iron()
teal = M('velvet', '#1f4a52'); red = M('velvet', '#7a1c24')
plaster = M('plaster_rough', '#8a8078')


def wallrun(m, x, z, yaw, w, h, holes=(), t=0.3):
    """Wall whose inner face is the local plane z=0, facing +z, spanning x -w/2..w/2."""
    with at(x, 0, z, yaw):
        prism(m, K.rect(-w / 2, 0, w / 2, h), -t, 0, holes=list(holes), back=False)


def wainscot(w, h=1.2, x0=None):
    x0 = -w / 2 if x0 is None else x0
    slab(oak, x0, 0, 0, x0 + w, h, 0.05, 0.01)
    K.moulding(oak, [(x0, h, 0), (x0 + w, h, 0)], 0.08, 0.1); K.moulding(oak, [(x0, 0, 0.04), (x0 + w, 0, 0.04)], 0.16, 0.04, kind='base')
    n = max(1, int(w / 0.9))
    for i in range(n):
        cx = x0 + (i + 0.5) * w / n; pw = w / n - 0.2
        box(oak, cx, h / 2 + 0.06, 0.06, pw, h - 0.4, 0.04, 0.018)


def sconce(x, y):
    box(gold, x, y, 0.03, 0.14, 0.3, 0.05, 0.02)
    tube(gold, [(x, y - 0.05, 0.05), (x, y - 0.12, 0.18), (x, y - 0.02, 0.28)], 0.018, 5)
    lathe(gold, [(0.01, 0), (0.07, 0.04), (0.02, 0.05)], x, y - 0.03, 0.28, 8); P.candle(x, y + 0.01, 0.28, 0.2, 0.025)


def doorway(w=2, h=3.2, m=trim):
    K.archband(m, w, h, 0.25, 0, 0.12, 0, 0, 12, rise=0.7)


def tapestry(x, y, w, h):
    t = P.painted('tapestry', 0.95, kind='cloth')
    K.grid(t, lambda u, v: (x + (u - 0.5) * w, y + v * h, 0.08 + 0.02 * math.sin(u * 14)), 12, 2)
    rod(gold, (x - w / 2 - 0.15, y + h + 0.05, 0.1), (x + w / 2 + 0.15, y + h + 0.05, 0.1), 0.03, 6)
    for s in (-1, 1): ball(gold, x + s * (w / 2 + 0.17), y + h + 0.05, 0.1, 0.06, n=6)


DOOR = K.arch(2, 3.2, 12, 0.001, 0, 0.7)

# ------------------------------------------------------------------ study  x -5..5, z 8..18, h 5
K.floor(boards, K.rect(-5, 7.7, 5, 18), 0, 0)
slab(M('carpet', '#6a2a2a'), -3.2, 0, 10.5, 3.2, 0.015, 17.2, 0); slab(M('rug', scale=1.3), -2.9, 0, 10.8, 2.9, 0.02, 16.9, 0)
paper = M('wallpaper', '#34485a', accent='#8a7a58')
wallrun(paper, 0, 8, 0, 10, 5, [DOOR]); wallrun(paper, 0, 18, PI, 10, 5); wallrun(paper, -5, 13, PI / 2, 10, 5); wallrun(paper, 5, 13, -PI / 2, 10, 5)
for (x, z, yaw, side) in ((0, 8, 0, 'n'), (0, 18, PI, 's'), (-5, 13, PI / 2, 'w'), (5, 13, -PI / 2, 'e')):
    with at(x, 0, z, yaw):
        K.moulding(oak, [(-5, 4.6, 0), (5, 4.6, 0)], 0.4, 0.3)
        if side == 'n':
            wainscot(3.7, x0=-5); wainscot(3.7, x0=1.3); doorway()
            P.painting(-3.1, 2.7, 0.02, 1.3, 1.7, 1); P.painting(3.1, 2.7, 0.02, 1.3, 1.7, 3)
            sconce(-1.8, 2.3); sconce(1.8, 2.3)
        elif side == 's':
            wainscot(10)
            for q in (-2.6, 2.6):
                P.window(oak, q, 1.5, 1.5, 2.7, 0, M('glass_stained', glow=0.5), 0.15, 0.15, True, True, 'gothic')
                for s in (-1, 1):
                    P.drape(teal, q + s * 1.05 - 0.3, q + s * 1.05 + 0.3, 0.3, 4.5, 0.3, 4, 0.07, tie=(0.35, s), two=False)
                box(oak, q, 4.5, 0.3, 2.9, 0.3, 0.3, 0.03)
            # dresser of crockery
            box(oak, 0, 0.5, 0.3, 2.2, 1.0, 0.6, 0.02); box(oak, 0, 1.9, 0.05, 2.2, 1.8, 0.1, 0.01)
            for k in range(3):
                box(oak, 0, 1.5 + k * 0.55, 0.18, 2.2, 0.04, 0.3, 0.01)
                for j in range(5):
                    with at(-0.8 + j * 0.4, 1.7 + k * 0.55, 0.14, rx=1.3):
                        lathe(P.stuff('gloss'), [(0.1, 0), (0.17, 0.03), (0, 0.02)], n=12, col='#e8ecf4'); torus(P.stuff('gloss'), 0, 0.03, 0, 0.14, 0.012, 12, 3, '#2a4a9a')
            P.pot(-0.6, 1.0, 0.35, 0.9, '#d8dce8', 1); P.pot(0.5, 1.0, 0.35, 1.0, '#b08a50', 0)
        elif side == 'w':
            wainscot(2.9, x0=-5); wainscot(2.9, x0=2.1)
            P.painting(-3.5, 2.7, 0.02, 1.1, 1.5, 2); sconce(3.5, 2.3)
            # hearth
            slab(ash2, -2, 0, 0, -1.0, 1.8, 0.8, 0.03); slab(ash2, 1.0, 0, 0, 2, 1.8, 0.8, 0.03); slab(ash2, -2, 1.5, 0, 2, 1.9, 0.8, 0.03)
            K.archband(trim, 2.0, 1.6, 0.2, 0.8, 0.88, 0, 0, 10, rise=0.4)
            slab(M('brick', '#4a3a34', grime=0.9), -1, 0, 0, 1, 1.6, 0.15, 0); slab(M('scorched'), -1, 0, 0, 1, 0.03, 0.9, 0)
            slab(oak, -2.2, 1.9, 0, 2.2, 2.08, 1.0, 0.03); slab(ash2, -1.7, 2.08, 0, 1.7, 5, 0.55, 0.03)
            slab(flags, -2.2, 0, 0.8, 2.2, 0.05, 1.4, 0.01)
            for k in range(4):
                rod(M('bark'), (-0.6 + k * 0.1, 0.15 + (k % 2) * 0.15, 0.4 + k * 0.08), (0.6 - k * 0.1, 0.18 + (k % 2) * 0.15, 0.6 - k * 0.06), 0.09, 7)
            K.blob(K.lamp('flame', 6), 0, 0.1, 0.5, 0.5, (1.3, 0.25, 0.5), 0.3, sub=1, col='#ff5010', under=1)
            for k in range(7):
                lathe(P.flame(), [(0.12, 0), (0.13, 0.15), (0.06, 0.4), (0, rnd(0.5, 0.8))], -0.5 + k * 0.17, 0.2, 0.5 + rnd(-.1, .1), 6, R.choice(['#ff8020', '#ffa030', '#ff6010']))
            for s in (-1, 1):
                box(iron, s * 0.6, 0.25, 0.6, 0.06, 0.5, 0.5, 0.01); ball(P.brass(), s * 0.6, 0.55, 0.85, 0.06, n=6)
                P.candelabra(s * 1.6, 2.08, 0.75, 1.0, arms=3, s=0.5)
            with at(0, 0, 0.56):
                P.painting(0, 3.3, 0, 1.4, 1.8, 0)
        else:
            wainscot(1.9, x0=-5); wainscot(1.9, x0=3.1)
            for q in (-2, 0, 2):
                P.bookcase(oak, q, 0, 0.3, 1.95, 3.5, 0, 0.5, 6)
            sconce(4, 2.3); sconce(-4, 2.3)
# coffered ceiling
with K.group('ceiling', noshadow=True):
    K.quad(oak2, (-5, 5, 8), (5, 5, 8), (5, 5, 18), (-5, 5, 18))
    for i in range(1, 5):
        box(oak, -5 + i * 2, 4.85, 13, 0.25, 0.3, 10, 0.03); box(oak, 0, 4.87, 8 + i * 2, 10, 0.26, 0.25, 0.03)
P.chandelier(0, 3.9, 12.5, 0.8, 1.1, k=8, tiers=1)

# desk
with at(0, 0, 14.5):
    box(oak, 0, 0.81, 0, 3.0, 0.08, 1.4, 0.025); box(oak, 0, 0.72, 0, 2.8, 0.1, 1.25, 0.02)
    for s in (-1, 1):
        box(oak, s * 1.05, 0.36, 0, 0.7, 0.66, 1.2, 0.02); box(oak, s * 1.05, 0.04, 0, 0.78, 0.08, 1.28, 0.02)
        for k in range(3):
            box(oak, s * 1.05, 0.18 + k * 0.2, 0.61, 0.58, 0.16, 0.03, 0.012); ball(gold, s * 1.05, 0.18 + k * 0.2, 0.64, 0.022, n=6)
        for k in (-1, 1):
            box(oak, s * 1.05 + k * 0.16, 0.38, -0.61, 0.26, 0.5, 0.03, 0.012)
    box(oak, 0, 0.45, -0.55, 1.5, 0.5, 0.05, 0.01)
    # papers, inkwell, candle, books at the ends
    pm = M('parchment')
    for k in range(5):
        with at(-1.2 + rnd(-.05, .05), 0.852 + k * 0.004, 0.1 + rnd(-.1, .1), rnd(-.4, .4)):
            box(pm, 0, 0, 0, 0.24, 0.003, 0.32, 0)
    rod(pm, (1.05, 0.88, 0.4), (1.35, 0.88, 0.3), 0.03, 8)
    lathe(P.stuff('gloss'), [(0.04, 0), (0.045, 0.05), (0.02, 0.07), (0, 0.07)], 1.2, 0.85, -0.1, 8, '#1a2030')
    rod(P.stuff('matte'), (1.2, 0.9, -0.1), (1.3, 1.15, -0.15), 0.008, 4, '#f0f0f0', 0.02)
    for k, c in enumerate(('#7a1e1e', '#1e4a3a', '#2a3a6a')):
        box(P.stuff('matte'), 1.22, 0.875 + k * 0.05, -0.42, 0.3 - k * 0.03, 0.05, 0.22, 0.008, c, yaw=k * 0.2)
    lathe(gold, [(0.07, 0), (0.02, 0.04), (0.015, 0.2), (0.04, 0.23), (0, 0.23)], -1.25, 0.85, -0.4, 8); P.candle(-1.25, 1.08, -0.4, 0.18, 0.022)
    P.pot(-1.0, 0.85, 0.5, 0.6, '#6a7a6a', 2)
    for k in range(4): ball(P.stuff('food'), -1.03 + (k % 2) * 0.07, 0.93 + (k // 3) * 0.04, 0.47 + (k // 2 % 2) * 0.06, 0.04, n=6, col=['#c03020', '#e0a030', '#80a030', '#c03020'][k])
# high-backed chair pushed aside
with at(1.9, 0, 16.6, -2.4):
    P.chair(oak, 0, 0, 0, 0, red, h=0.48); box(red, 0, 1.2, -0.2, 0.4, 0.5, 0.06, 0.02); box(oak, 0, 1.48, -0.2, 0.52, 0.08, 0.08, 0.02)
# armchairs by the fire, globe, side table
for z, yaw in ((10.3, 0.5), (16.2, 2.6)):
    with at(-3.3, 0, z, yaw):
        box(teal, 0, 0.3, 0, 0.9, 0.3, 0.85, 0.08); box(teal, 0, 0.8, -0.38, 0.9, 1.0, 0.2, 0.08)
        for s in (-1, 1):
            box(teal, s * 0.45, 0.5, 0, 0.18, 0.4, 0.85, 0.07)
            for q in (-1, 1): cyl(oak, s * 0.38, 0, q * 0.35, 0.04, 0.16, n=6)
with at(3.6, 0, 9.2):
    lathe(oak, [(0.25, 0), (0.05, 0.15), (0.04, 0.7), (0.1, 0.8)], n=8); ball(P.stuff('gloss'), 0, 1.1, 0, 0.3, n=16, col='#b8a070')
    K.blob(P.stuff('matte'), 0, 1.1, 0, 0.29, amp=0.12, freq=2.5, sub=2, col='#6a7a48', under=1)
    with at(0, 1.1, 0, rz=1.2): torus(gold, 0, 0, 0, 0.36, 0.015, 20, 4)
P.urn(P.stuff('gloss'), -4.3, 0, 8.8, 0.8)

# ------------------------------------------------------------------ gallery x -2..2, z -1.7..7.7, h 4.5
K.floor(flags, K.rect(-2, -2, 2, 8), 0, 0)
slab(M('carpet_red', '#7a1a20'), -0.9, 0, -1.6, 0.9, 0.015, 7.6, 0)
for s in (-1, 1): slab(gold, s * 0.85 - 0.03, 0, -1.6, s * 0.85 + 0.03, 0.018, 7.6, 0)
for s in (-1, 1):
    wallrun(ash2, s * 2, 3, -s * PI / 2, 10, 4.5)
    with at(s * 2, 0, 3, -s * PI / 2):
        # local x = s*(z-3)
        lx = lambda z: s * (z - 3)
        wainscot(9.4, 1.0)
        if s > 0:
            P.painting(lx(1), 2.1, 0.03, 1.25, 1.65, 0); sconce(lx(-0.4), 2.2); sconce(lx(2.4), 2.2)
            tapestry(lx(5.4), 1.3, 1.6, 2.4)
        else:
            P.painting(lx(0.5), 2.2, 0.03, 1.1, 1.5, 1); tapestry(lx(5.2), 1.3, 1.6, 2.4); sconce(lx(3), 2.3); sconce(lx(6.9), 2.2)
        for z in (-1.5, 3.9 if s > 0 else 3.8, 7.5):
            box(trim, lx(z), 2, 0.08, 0.4, 4, 0.2, 0.03)
with at(0, 0, 7.7, PI): doorway()
with at(0, 0, -1.7, 0):
    doorway()
with K.group('ceiling', noshadow=True):
    vault = [(math.cos(PI * i / 12) * 2, 3.6 + math.sin(PI * i / 12) * 0.9) for i in range(13)]
    K.loft(plaster, [[(x, y, 8) for x, y in vault], [(x, y, -2) for x, y in vault]], closed=False)
    for z in (-1.5, 1.2, 3.85, 6.2):
        tube(trim, [(x * 0.97, y - 0.05, z) for x, y in vault], 0.1, 6)
for (x, z) in ((-1.6, 3), (1.6, 5.5)):
    box(trim, x, 0.55, z, 0.45, 1.0, 0.45, 0.03); box(trim, x, 0.06, z, 0.6, 0.12, 0.6, 0.02); box(trim, x, 1.07, z, 0.58, 0.08, 0.58, 0.02)
    if x < 0: P.urn(gold, x, 1.11, z, 0.5)
    else:
        # a marble bust, abstracted
        mb = M('marble', '#d8d0c4', seam=0)
        lathe(mb, [(0.12, 0), (0.06, 0.08), (0.08, 0.14)], x, 1.11, z, 10); ball(mb, x, 1.36, z, 0.2, (0.7, 0.6, 1.2), 12); cyl(mb, x, 1.4, z, 0.06, 0.15, n=8); ball(mb, x, 1.66, z, 0.12, (1, 1.2, 0.9), 12)
        lathe(gold, [(0.1, 0), (0.12, 0.08), (0.1, 0.08)], x, 1.77, z, 8)
P.lantern(0, 3.5, 3, 1.0, hang=0.5)

# ------------------------------------------------------------------ window room x -5..5, z -10..-2, h 5.5
K.floor(flags, K.rect(-5, -10.8, 5, -1.7), 0, 0)
WIN = K.arch(3, 3.3, 16, SILL, 0, 1.5)
wallrun(ash, 0, -10, 0, 10.6, 5.5, [WIN], 0.8)
wallrun(ash, 0, -2, PI, 10, 5.5, [DOOR]); wallrun(ash, -5, -6, PI / 2, 8, 5.5); wallrun(ash, 5, -6, -PI / 2, 8, 5.5)
with at(0, 0, -10):
    K.archband(trim, 3, 3.3, 0.3, 0, 0.15, 0, SILL, 16); K.archband(ash2, 3.6, 3.6, 0.25, 0, 0.08, 0, SILL - 0.1, 16)
    K.archband(trim, 2.8, 3.2, 0.12, -0.75, -0.6, 0, SILL, 16)
    slab(trim, -1.9, SILL - 0.14, -0.9, 1.9, SILL, 0.22, 0.03)
    for s in (-1, 1):
        P.column(trim, s * 2.25, 0, 0.2, 0.13, 2.75, 10)
        box(trim, s * 1.5, SILL - 0.3, 0.1, 0.2, 0.3, 0.2, 0.03)
with at(0, 0, -2, PI):
    doorway(); sconce(-1.9, 2.3); sconce(1.9, 2.3); tapestry(3.5, 1.2, 1.8, 2.7)
with at(-5, 0, -6, PI / 2):
    tapestry(1.6, 1.3, 2.6, 3.2); sconce(-0.6, 2.4); sconce(-3.2, 2.4)
    P.painting(-1.9, 2.5, 0.02, 1.2, 1.6, 3, frame=oak)
with at(5, 0, -6, -PI / 2):
    tapestry(-1.5, 1.4, 2.2, 3.0); sconce(0.6, 2.4); sconce(-3.3, 2.4)
    P.painting(2.2, 2.6, 0.02, 1.3, 1.7, 1, frame=oak)
for (x, z, yaw, w) in ((-5, -6, PI / 2, 8), (5, -6, -PI / 2, 8)):
    with at(x, 0, z, yaw): K.moulding(trim, [(-w / 2, 0, 0), (w / 2, 0, 0)], 0.3, 0.1, kind='base')
with K.group('ceiling', noshadow=True):
    K.quad(oak2, (-5, 5.5, -10), (5, 5.5, -10), (5, 5.5, -2), (-5, 5.5, -2))
    for i in range(5):
        z = -9.2 + i * 1.6; box(oak, 0, 5.3, z, 10, 0.4, 0.3, 0.04)
        for s in (-1, 1): box(trim, s * 4.85, 4.95, z, 0.3, 0.35, 0.36, 0.04)
slab(M('carpet', '#3e4a6a'), -2, 0, -7.6, 2, 0.012, -3.6, 0); slab(M('rug', '#8a7a80'), -1.75, 0, -7.35, 1.75, 0.016, -3.85, 0)
# chest
with at(3.8, 0, -8.6, -0.15):
    box(oak2, 0, 0.25, 0, 1.5, 0.5, 0.8, 0.03)
    lid = [(math.cos(PI * i / 10) * 0.4, math.sin(PI * i / 10) * 0.16) for i in range(11)]
    with at(0, 0.5, 0, PI / 2):
        prism(oak2, lid, -0.75, 0.75)
        for q in (-0.55, 0, 0.55): prism(iron, [(x * 1.03, y * 1.08) for x, y in lid], q - 0.04, q + 0.04)
    for q in (-0.55, 0, 0.55): box(iron, q, 0.25, 0, 0.08, 0.5, 0.83, 0.005)
    box(gold, 0, 0.42, 0.42, 0.12, 0.16, 0.04, 0.01)
# settle
with at(-4.3, 0, -4, PI / 2):
    box(oak, 0, 0.42, 0, 2.0, 0.08, 0.6, 0.02); box(oak, 0, 0.95, -0.3, 2.0, 1.1, 0.07, 0.02); box(oak, 0, 1.52, -0.3, 2.15, 0.1, 0.14, 0.03)
    for i in range(4): box(oak, -0.72 + i * 0.48, 1.0, -0.26, 0.36, 0.7, 0.04, 0.015)
    for s in (-1, 1): box(oak, s * 1.0, 0.4, 0, 0.08, 0.8, 0.62, 0.02)
    box(red, 0, 0.5, 0.02, 1.9, 0.09, 0.52, 0.04); box(oak, 0, 0.2, 0.25, 1.95, 0.4, 0.05, 0.01)
    K.blob(M('silk', '#b08a40'), 0.6, 0.7, -0.15, 0.2, (1, 1, 0.5), 0.1, sub=1, under=1)
# draped easel and odds in the corners
with at(3.6, 0, -3.2, -2.4):
    for s in (-1, 1): beam(oak2, (s * 0.4, 0, 0.2), (0, 2.1, -0.1), 0.05)
    beam(oak2, (0, 0, -0.6), (0, 2.0, -0.1), 0.05)
    lathe(M('linen', '#b8ac98', double=True), [(0.62, 0.5), (0.55, 1.0), (0.45, 1.6), (0.15, 2.05), (0, 2.15)], 0, 0, 0, 18, wob=0.12)
with at(-4.4, 0, -7.0):
    lathe(oak, [(0.25, 0), (0.05, 0.2), (0.05, 0.7), (0.4, 0.75), (0.4, 0.8), (0, 0.8)], n=12); P.pot(0, 0.8, 0, 1.0, '#3a5a7a', 1); P.bouquet(0, 1.45, 0, 0.22, ('#f0f0e8', '#e8c0d0', '#c8a0d8'))
P.candelabra(4.3, 0, -5.5, 1.8, arms=5, s=0.9)
for i in range(3):
    with at(-3.2 + i * 0.12, 0.6 - i * 0.1, -9.85 + i * 0.1, rx=-0.15):
        box(oak, 0, 0, 0, 1.0 - i * 0.2, 1.2 - i * 0.2, 0.05, 0.01); box(M('linen', '#a89878'), 0, 0, 0.03, 0.9 - i * 0.2, 1.1 - i * 0.2, 0.01, 0)

# ------------------------------------------------------------------ door leaves
for s, nm in ((-1, 'door_l'), (1, 'door_r')):
    with K.group(nm, (s * 1.0, 0, -1.85)):
        with at(s * 1.0, 0, -1.85, s=(-s, 1, 1)):
            o = [(0, 0), (1, 0), (1, 3.2)] + [(1 - math.sin(PI / 2 * i / 8), 2.5 + 0.7 * math.cos(PI / 2 * i / 8)) for i in range(1, 9)]
            prism(M('wood_worn', '#5a4030'), o, -0.05, 0.05)
            for zz in (0.055, -0.055):
                for y in (0.5, 1.4, 2.3):
                    box(iron, 0.45, y, zz, 0.9, 0.09, 0.02, 0.005)
                    for k in range(5): K.bulb(iron, 0.1 + k * 0.18, y + 0.3 if y < 2 else y - 0.3, zz, 0.025)
                with at(0.82, 1.15, zz * 1.6, rx=PI / 2): torus(iron, 0, 0, 0, 0.08, 0.015, 10, 4)

# ------------------------------------------------------------------ the world below
with K.group('below', noshadow=True):
    ext = M('stone_castle', '#9a9088', scale=1.5, noEdges=True); rf = M('roof_slate', '#46527a', scale=1.5, noEdges=True)
    win = P.painted('window', 0.3, emit=1.5, kind='glass')
    # our own tower's outer face
    with at(0, 0, -10.8, PI):
        prism(ext, K.rect(-9, DROP, 9, 14), -0.2, 0.05, holes=[K.arch(3, 3.3, 16, SILL, 0, 1.5)], back=False)
        for x in (-6, 6):
            for y in (-16, -9, 0, 8): P.window(ext, x, y, 1.4, 2.8, 0.05, win, 0.2, 0.2, False, False, n=6, key=False)
        for y in (-16, -9, 8): P.window(ext, 0, y, 1.6, 3, 0.05, win, 0.2, 0.2, False, False, n=6, key=False)
    K.floor(M('flagstone', '#7a7480', scale=1.5, noEdges=True), K.rect(-200, -260, 200, -10), DROP, DROP)
    slab(M('carpet_red', '#8a1a20', noEdges=True, macro=0.1, scale=2), -60, DROP, -37, 60, DROP + 0.03, -31, 0)
    # flower beds and topiary between tower and carpet
    for i in range(-2, 3):
        x = i * 8
        box(ext, x, DROP + 0.3, -18, 6, 0.6, 5, 0.05); box(M('foliage', '#3e5a2a', noEdges=True), x, DROP + 0.8, -18, 5.4, 0.6, 4.4, 0.2)
        P.topiary(x, DROP + 1, -18, 3.5, 0, '#5a7a48')
        for k in range(14): K.bulb(P.stuff('matte'), x + rnd(-2.5, 2.5), DROP + 1.12, -18 + rnd(-2, 2), 0.18, R.choice(['#e05070', '#f0e0e0', '#f0c050']))
    for z in (-37, -31): slab(gold, -60, DROP, z - 0.1, 60, DROP + 0.04, z + 0.1, 0)
    for i in range(-10, 11):
        x = i * 3.0
        for z in (-37.4, -30.6):
            cyl(gold, x, DROP, z, 0.05, 1.0, n=5); ball(gold, x, DROP + 1.05, z, 0.09, n=5)
            tube(red, K.sag((x, DROP + 0.95, z), (x + 3, DROP + 0.95, z), 0.3, 5), 0.03, 4)
        if i % 3 == 0:
            for z in (-45.5, -24.5):
                cyl(iron, x, DROP, z, 0.12, 4.5, 0.08, 6); P.lantern(x, DROP + 4.5, z, 1.8)
    # striped grandstands beyond the carpet
    for i, st in enumerate(('stripe_r', 'stripe_b', 'stripe_g', 'stripe_r', 'stripe_b')):
        x = -32 + i * 16
        sm = P.painted(st, 0.9, kind='cloth', double=True)
        for k in range(5): box(oak2, x, DROP + (0.5 + k * 0.75) / 2, -47 - k * 1.2, 14, 0.5 + k * 0.75, 1.2, 0)
        for q in (-7, 0, 7):
            for z in (-46.5, -52.5): cyl(oak2, x + q, DROP, z, 0.12, 7 if z > -50 else 8.5, n=6)
        K.grid(sm, lambda u, v: (x - 7.5 + 15 * u, DROP + 7 + 1.5 * v, -46 - 7 * v), 4, 1, uv=(3, 1), flip=True)
        K.grid(sm, lambda u, v: (x - 7.5 + 15 * u, DROP + 6.2 + 0.8 * v + 0.2 * abs(math.sin(u * 30)) * (1 - v), -46), 30, 1, uv=(3, 0.2))
        for k in range(40):
            r_ = R.randrange(5); px = x + rnd(-6.5, 6.5); py = DROP + 0.5 + r_ * 0.75; pz = -47 - r_ * 1.2
            c = R.choice(['#a03a4a', '#3a5a9a', '#c8a040', '#4a8a5a', '#8a4a8a', '#d8d0c0'])
            lathe(P.stuff('matte'), [(0.28, 0), (0.2, 1.0), (0, 1.1)], px, py, pz, 5, c); K.bulb(P.stuff('matte'), px, py + 1.25, pz, 0.16, '#e0b090')
    # palace wings and town
    for s in (-1, 1):
        box(ext, s * 45, DROP + 12, -20, 50, 24, 16, 0); P.hip_roof(rf, 50, 16, 8, DROP + 24, 0.5, s * 45, -20)
        with at(s * 45, DROP, -28, PI):
            for i in range(7):
                for y in (4, 13): P.window(ext, -21 + i * 7, y, 2, 4.5, 0, win, 0.3, 0.3, False, False, n=6, key=False)
        P.tower(ext, rf, s * 72, DROP, -24, 6, 36, ext, 20, 16, win, 8, 0.8)
        P.tower(ext, rf, s * 40, DROP, -75, 5, 34, ext, 18, 14, win, 6, 0.8)
    for i in range(70):
        x = rnd(-160, 160); z = rnd(-240, -70)
        P.far_house(x, DROP, z, rnd(8, 14), rnd(8, 12), rnd(8, 18), rnd(-.4, .4), R.choice(['#b0a8b0', '#c0b0a0', '#a0a0b8']), R.choice(['#4a5478', '#6a5060', '#3e4a6a']), 0.9)
    for i in range(8):
        P.tower(ext, rf, rnd(-120, 120), DROP, rnd(-220, -110), rnd(3, 5), rnd(25, 45), ext, None, 10, win, 4, 0.8)
    for i in range(9):
        K.blob(M('grass', '#3a4a5a', noEdges=True, scale=10), -500 + i * 125, DROP - 10, -420 - rnd(0, 80), 130, (1.3, rnd(0.35, 0.6), 0.7), 0.25, sub=2, under=1)

K.ground_shade(0, 1.2, 0.7, 0.05)
K.finish('tower')
