"""The royal ballroom courtyard. Layout mirrors games/shrek-2/acts/ball/stages/court.js."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import kit as K
import parts as P
import dress as D
from kit import at, box, slab, cyl, ball, lathe, tube, rod, beam, prism, torus, PI, TAU, R, rnd, M

K.begin(26)
TOP, FZ, SY = 3.2, -32.0, 1.4
TREES = [(-22, -12), (-23, 4), (-22, 13), (22, -12), (23, -3), (23, 6), (22, 14)]
TABLES = [(17.5, -9), (18, 0), (17.5, 9), (-17.5, 10)]
CAND = [(-6.2, -17.5), (6.2, -17.5), (-13, -19), (13, -19), (-20, -19), (20, -19)]

stone = M('stone_castle', '#8e8478', tag='wall', grime=0.3)
trim = M('plaster', '#a39888', tag='trim', grime=0.25, wear=0.3)
trim2 = M('sandstone', '#857a6e', tag='trim2', scale=0.6, pom=0.01)
step = M('plaster_rough', '#6e665e', tag='step', rough=0.6, seam=1.6, grime=0.1, wear=0.25, macro=0.3)
roof = M('roof_slate', '#3e4a68')
wood = M('wood_dark')
gold = P.gold()
win = P.painted('window', 0.3, emit=1.6, kind='glass', tag='win')
darkwin = M('glass', '#1a2030', opacity=1.0, rough=0.1)
ivy = '#4f7034'

# The paving itself is drawn by view/paving.js; only the ground beyond the hedges is modelled.
with K.group('ground', noshadow=True):
    K.floor(M('grass', '#3a4a2a', noEdges=True), K.rect(-60, 25, 60, 70), -0.02, -0.02)

# ------------------------------------------------------------------ stairs and terrace
N_ST = 16
P.stairs(step, 10, TOP, 8, N_ST, 0, 0, -18)
slab(step, -5, TOP - 0.3, FZ - 14, 5, TOP, -26, 0.02)
# little lights along the treads
for i in range(0, N_ST, 2):
    for s in (-1, 1):
        y = (i + 1) * TOP / N_ST; z = -18 - i * 0.5 - 0.25
        lathe(K.lamp('steps', 4.0), [(0.05, 0), (0.06, 0.1), (0, 0.1)], s * 4.8, y, z, 6, '#ffb860')
for s in (-1, 1):
    x = s * 5.4
    # sloped cheek wall with balustrade
    with at(x, 0, 0, -PI / 2):
        prism(stone, [(-26, 0), (-18.4, 0), (-18.4, 0.3), (-26, TOP)], -0.4, 0.4)
    P.balustrade(trim, (x, 0.3, -18.6), (x, TOP, -26), 0.95, 0.4, 0.34, 0)
    P.balustrade(trim, (x, TOP, -26), (x, TOP, -28), 0.95, 0.4, 0.34, 0)
    for (yy, zz) in ((0, -18.5), (TOP, -26)):
        box(trim, x, yy + 0.7, zz, 0.95, 1.4 if yy == 0 else 1.4, 0.95, 0.04); box(trim, x, yy + 1.45, zz, 1.1, 0.14, 1.1, 0.03); box(trim, x, yy + 0.12, zz, 1.1, 0.24, 1.1, 0.03)
        D.planter(trim, x, yy + 1.52, zz, 0.95, ('#b81c30', '#d84860', '#f0e4d8', '#a01828'))
    # terrace
    x0, x1 = sorted((s * 5.8, s * 30))
    slab(stone, x0, 0, FZ, x1, TOP - 0.2, -22, 0.03, skip='b')
    slab(step, x0, TOP - 0.2, FZ, x1, TOP, -21.85, 0.03)
    K.moulding(trim, [(x0, TOP - 0.6, -22), (x1, TOP - 0.6, -22)], 0.42, 0.22)
    K.moulding(trim, [(x0, 0, -22), (x1, 0, -22)], 0.5, 0.15, kind='base')
    P.balustrade(trim, (s * 5.8, TOP, -22.3), (s * 26, TOP, -22.3), 1.0, 0.42, 0.32, 4.04)
    for i in range(5):
        cx = s * (7.82 + i * 4.04)
        with at(cx, 0, -22):
            K.archband(trim, 2.6, 2.3, 0.18, 0, 0.12, y0=0.4, rise=0.7)
            prism(trim2, K.arch(2.6, 2.3, 10, 0.4, 0, 0.7), 0.01, 0.01)
        D.planter(trim, s * (9.84 + i * 4.04), TOP + 1.11, -22.3, 0.6, None, 'cone' if i % 2 else 'flowers')
        with D.fine():
            D.garland((cx - 1.8, TOP + 0.95, -22.05), (cx + 1.8, TOP + 0.95, -22.05), 0.55, D.ROSES, size=0.55)
            for k in range(4): D.votive(cx - 1.2 + k * 0.8, TOP + 1.01, -22.3, 1.4)
    # side wall of the terrace toward the stairs
    for i in range(3):
        D.cypress(s * (9 + i * 6), TOP, -25, 3.6, 0.75)

# ------------------------------------------------------------------ facade
def arch_open(w, h, x=0, y=0, n=14): return K.arch(w, h, n, y, x)


def recess_window(x, y, w, h, glass=win, z=0, depth=0.5, pair=False):
    """Romanesque window with layered orders."""
    P.window(trim, x, y, w, h, z, glass, depth, 0.3, mull=not pair, bars=wood, n=12)
    K.archband(trim2, w + 0.6, h + 0.3, 0.22, z, z + depth * 0.55, x, y - 0.3 + 0.3, 12)
    for s in (-1, 1):
        P.column(trim, x + s * (w / 2 + 0.75), y - 0.3, z + 0.3, 0.14, h - w / 2 + 0.3, 8)
    if pair:
        for s in (-1, 1):
            K.archband(trim, w / 2 - 0.15, h - w * 0.3, 0.12, z, z + 0.2, x + s * w / 4, y, 8)
        prism(trim, K.circle(w * 0.11, 12, x, y + h - w * 0.24), z, z + 0.15)


with at(0, 0, FZ):
    # central block
    CW, CH = 8.5, 24.5
    door = arch_open(6, 7, 0, TOP)
    outer = [(-CW, 0), (CW, 0), (CW, CH), (-CW, CH)]
    prism(stone, outer, -14, 0, holes=[door], back=False)
    # receding orders around the portal
    for i in range(5):
        t = 0.45; w = 6 + i * 0.9; h = 7 + i * 0.45
        K.archband(trim if i % 2 == 0 else trim2, w, h, t, 0, 1.6 - (4 - i) * 0.32, 0, TOP, 18)
        for s in (-1, 1):
            P.column(trim, s * (w / 2 + 0.22), TOP, 1.6 - (4 - i) * 0.32 + 0.05, 0.17, h - w / 2, 8, gold if i == 4 else trim)
    # porch mass
    prism(stone, [(-5.6, TOP), (5.6, TOP), (5.6, TOP + 9.6), (0, TOP + 10.6), (-5.6, TOP + 9.6)], 0, 0.3, holes=[arch_open(6.2, 7.1, 0, TOP + 0.01)], back=False)
    # vestibule
    slab(M('wallpaper', '#5a3430', accent='#a08050'), -3.3, TOP, -14, -3, TOP + 7, -0.3, 0); slab(M('wallpaper', '#5a3430', accent='#a08050'), 3, TOP, -14, 3.3, TOP + 7, -0.3, 0)
    slab(M('wallpaper', '#5a3430', accent='#a08050'), -3, TOP, -14, 3, TOP + 7, -13.5, 0)
    K.archband(trim, 6, 7, 0.4, -13.5, -0.3, 0, TOP, 14, legs=False)
    slab(M('carpet_red'), -1.6, TOP, -13.5, 1.6, TOP + 0.02, -0.4, 0)
    D.crystal(0, TOP + 5.0, -5, 1.0, TOP + 7); D.crystal(0, TOP + 5.0, -10.5, 1.0, TOP + 7)
    P.painting(0, TOP + 3.2, -13.5, 2.2, 2.9, 0)
    for s in (-1, 1):
        for z in (-3, -7.5, -12):
            P.column(trim, s * 2.9, TOP, z, 0.22, 4, 8)
        P.painting(s * 2.98, TOP + 2.6, -5.2, 1.3, 1.7, 1 if s < 0 else 2, -s * PI / 2)
        P.painting(s * 2.98, TOP + 2.6, -9.8, 1.3, 1.7, 3, -s * PI / 2)
    # string courses and cornice
    for y, hh, d in ((TOP + 10.4, 0.5, 0.4), (CH - 0.6, 0.9, 0.7)):
        K.moulding(trim, [(-CW, y, 0), (CW, y, 0)], hh, d)
    for i in range(17):
        box(trim, -8 + i, CH - 0.9, 0.2, 0.4, 0.6, 0.4, 0.04)
    P.balustrade(trim, (-CW, CH + 0.3, -0.2), (CW, CH + 0.3, -0.2), 1.1, 0.5, 0.36, 4.25)
    slab(stone, -CW, CH, -14, CW, CH + 0.3, 0.6, 0.05)
    for s in (-1, 1):
        # corner pilasters
        box(trim, s * (CW - 0.5), CH / 2, 0.25, 1.2, CH, 0.6, 0.05)
        for y in (TOP + 10.4, CH - 1.4):
            box(trim, s * (CW - 0.5), y, 0.35, 1.6, 0.5, 0.9, 0.05)
        recess_window(s * 5.9, 16.2, 1.3, 3.2, win, 0, 0.3)
        P.banner(P.painted('crest', 0.9, kind='cloth'), s * 7.0, TOP + 9.8, 0.75, 1.5, 4.6)
    # clock surround
    cy = 17.6
    with at(0, cy, 0.1, rx=PI / 2):
        lathe(trim, [(4.4, 0), (4.4, 0.3), (4.1, 0.45), (3.9, 0.7), (3.5, 0.75), (3.4, 0.5)], n=48)
        lathe(gold, [(3.55, 0.6), (3.5, 0.85), (3.3, 0.85), (3.25, 0.55)], n=48)
        K.disc(P.painted('clock', 0.5, emit=0.45), 0, 0.58, 0, 3.3, 48, uvfit=True)
        for i in range(24):
            a = TAU * i / 24; ball(gold, math.sin(a) * 4.15, 0.5, math.cos(a) * 4.15, 0.13, n=6)
    # pediment over the clock
    prism(trim, [(-5, 21.6), (5, 21.6), (0, 23.6)], 0, 0.5, back=False)
    prism(trim2, [(-3.8, 21.9), (3.8, 21.9), (0, 23.2)], 0.5, 0.55, back=False)
    prism(gold, K.star(0.5, 0.22, 8, 0, 22.45), 0.55, 0.65)

    # wings of the facade
    for s in (-1, 1):
        x0, x1 = sorted((s * CW, s * 40)); WZ = -1.5; WH = 21
        # open balcony window at x=+-11, y=9
        bx = s * 11.5; hole = arch_open(2.6, 4.2, bx, 9)
        prism(stone, K.rect(x0, 0, x1, WH), -14, WZ, holes=[hole], back=False)
        with at(0, 0, WZ):
            K.archband(trim, 2.6, 4.2, 0.35, 0, 0.4, bx, 9, 12); K.archband(trim2, 3.3, 4.55, 0.25, 0, 0.2, bx, 9, 12)
            # lit room behind
            room = K.lamp('room', 0.9)
            slab(room, bx - 2, 9, -3.2, bx + 2, 14, -3, 0, '#c88a50'); slab(room, bx - 2, 8.8, -3.2, bx + 2, 9, 0, 0, '#6a4028')
            for q in (-1, 1):
                slab(room, bx + q * 1.9, 9, -3.2, bx + q * 2.1, 14, -0.2, 0, '#a06a40')
                P.drape(M('velvet', '#8a1c2a'), bx + q * 1.3 - (0.7 if q > 0 else 0), bx + q * 1.3 + (0.7 if q < 0 else 0), 9, 13.2, -0.5, 4, 0.08, tie=(0.35, q), two=False)
            slab(room, bx - 2, 13.8, -3.2, bx + 2, 14, -0.2, 0, '#7a5030')
            # balcony
            slab(trim, bx - 2.2, 8.6, 0, bx + 2.2, 9, 2.4, 0.05)
            for q in (-1.5, 0, 1.5):
                with at(bx + q, 8.6, 0, -PI / 2):
                    prism(trim, [(0, 0), (0, -1.4), (0.6, -1.1), (1.0, -0.6), (2.0, -0.3), (2.1, 0)], -0.2, 0.2)
            P.balustrade(trim, (bx - 2.05, 9, 0.1), (bx - 2.05, 9, 2.25), 0.9, 0.36, 0.26, 0)
            P.balustrade(trim, (bx - 2.05, 9, 2.25), (bx + 2.05, 9, 2.25), 0.9, 0.36, 0.26, 4.1)
            P.balustrade(trim, (bx + 2.05, 9, 2.25), (bx + 2.05, 9, 0.1), 0.9, 0.36, 0.26, 0)
            for y, hh, d in ((7.6, 0.4, 0.3), (14.6, 0.5, 0.4), (WH - 0.5, 0.8, 0.6)):
                K.moulding(trim, [(x0, y, 0), (x1, y, 0)], hh, d)
            for i in range(4):
                cx = s * (11.5 + i * 6.2)
                recess_window(cx, TOP + 0.3, 3.0, 3.9, win if i != 2 else darkwin, 0, 0.4, True)
                if i:
                    recess_window(cx, 9.2, 2.6, 4.2, win if (i + (s > 0)) % 3 else darkwin, 0, 0.45, True)
                    slab(trim, cx - 2, 8.7, 0, cx + 2, 8.95, 0.9, 0.04); P.balustrade(trim, (cx - 1.9, 8.95, 0.75), (cx + 1.9, 8.95, 0.75), 0.8, 0.4, 0.22, 0, 5)
                recess_window(cx, 16, 2.0, 3.4, win if (i + (s < 0)) % 2 else darkwin, 0, 0.35)
                px = cx + s * 3.1
                box(trim, px, WH / 2 + 1.5, 0.2, 0.9, WH - 3.5, 0.5, 0.04)
                # ivy climbing the pilasters
                if (i + (s > 0)) % 2 == 0: D.ivy(px, TOP, 0.45, rnd(7, 12), 1.8, 0, ivy, 60)
            P.balustrade(trim, (x0, WH + 0.3, -0.2), (x1, WH + 0.3, -0.2), 1.0, 0.55, 0.34, 6.2, 5)
            slab(stone, x0, WH, -12, x1, WH + 0.3, 0.5, 0.04)
            P.hip_roof(roof, x1 - x0 - 2, 9, 6, WH + 0.3, 0.2, (x0 + x1) / 2, -6.5)
            for i in range(3):
                cx = s * (14.6 + i * 6.2)
                box(stone, cx, WH + 2, -3.2, 2.2, 3, 2, 0.05); P.window(trim, cx, WH + 1, 1.1, 1.9, -2.2, win, 0.2, 0.18, False, False, n=6, key=False)
                P.gable_roof(roof, 2.2, 2, 1.6, WH + 3.5, 0.2, 0.12, stone, cx, -3.2)

# upper works and towers
with K.group('skyline', noshadow=True):
    slab(stone, -7, 24, FZ - 16, 7, 31, FZ - 4, 0.1)
    with at(0, 0, FZ - 4):
        for i in (-1, 0, 1):
            P.window(trim, i * 4, 26, 1.8, 3.6, 0, win, 0.3, 0.25, True, True, n=8)
        K.moulding(trim, [(-7, 30.4, 0), (7, 30.4, 0)], 0.7, 0.5)
    P.hip_roof(roof, 14, 12, 9, 31, 0.6, 0, FZ - 10)
    P.tower(stone, roof, 0, 30, FZ - 10, 3.2, 12, trim, 13, 16, win, 5, 0.8)
    P.flag(M('fabric', '#a01c2a'), 0, 55.5, FZ - 10, 4, 4)
    for s in (-1, 1):
        P.tower(stone, roof, s * 10.5, 14, FZ - 5, 2.6, 18, trim, 10, 16, win, 4, 0.8)
        P.tower(stone, roof, s * 31, 0, FZ - 2, 5, 30, trim, 16, 20, win, 8, 0.7, darkwin)
        P.tower(stone, roof, s * 20, 10, FZ - 26, 4.5, 30, trim, 15, 16, win, 6, 0.7, darkwin)
        P.flag(M('fabric', '#2a3a8a'), s * 31, 47, FZ - 2, 4, 4, yaw=0.4)
    P.tower(stone, roof, -6, 10, FZ - 40, 6, 42, trim, 20, 16, win, 8, 0.7, darkwin)

# clock hands and doors
with K.group('hand_m', (0, 17.6, FZ + 0.85), noshadow=True):
    with at(0, 17.6, FZ + 0.85):
        prism(P.iron(), [(-0.1, -0.7), (0.1, -0.7), (0.14, 1.8), (0.35, 2.1), (0, 2.95), (-0.35, 2.1), (-0.14, 1.8)], -0.03, 0.03)
        prism(gold, K.circle(0.28, 12), 0, 0.12)
with K.group('hand_h', (0, 17.6, FZ + 0.78), noshadow=True):
    with at(0, 17.6, FZ + 0.78):
        prism(P.iron(), [(-0.14, -0.4), (0.14, -0.4), (0.18, 1.1), (0.45, 1.4), (0, 2.1), (-0.45, 1.4), (-0.18, 1.1)], -0.03, 0.03)

for s, nm in ((-1, 'door_l'), (1, 'door_r')):
    with K.group(nm, (s * 3, TOP, FZ - 0.25)):
        with at(s * 3, TOP, FZ - 0.25, s=(-s, 1, 1)):
            o = [(0, 0), (3, 0), (3, 7)] + [(3 - math.sin(PI / 2 * i / 10) * 3, 4 + math.cos(PI / 2 * i / 10) * 3) for i in range(1, 11)]
            prism(wood, o, -0.12, 0.12)
            for zz in (0.12, -0.16):
                for (px, py, pw, ph) in ((0.4, 0.5, 2.2, 1.6), (0.4, 2.5, 2.2, 1.6)):
                    K.frame(gold, K.rect(px, py, px + pw, py + ph), K.rect(px + 0.08, py + 0.08, px + pw - 0.08, py + ph - 0.08), zz, zz + 0.04)
                    box(M('wood_dark', '#6a3a20'), px + pw / 2, py + ph / 2, zz + 0.01, pw - 0.4, ph - 0.4, 0.06, 0.03)
                prism(gold, K.star(0.45, 0.2, 8, 1.9, 5.0), zz, zz + 0.04)
            for zz in (0.2, -0.2):
                with at(2.65, 2.2, zz, rx=PI / 2):
                    torus(gold, 0, 0, 0, 0.16, 0.03, 12, 5)

# wedding banner
bm = P.painted('banner', 0.85, kind='cloth', double=True)
with K.group('banner'):
    K.grid(bm, lambda u, v: (-7.6 + 15.2 * u, 12.55 + v * 1.9 - 0.35 * math.sin(u * PI), FZ + 2.3 + 0.05 * math.sin(u * 40)), 24, 2)
    for s in (-1, 1):
        rod(K.M('rope'), (s * 7.6, 14.45, FZ + 2.3), (s * 8, 14.6, FZ + 0.5), 0.03, 4)
        lathe(gold, [(0, -0.5), (0.1, -0.3), (0.05, 0)], s * 7.6, 12.55, FZ + 2.3, 6)

# ------------------------------------------------------------------ side wings
for s in (-1, 1):
    with at(s * 26, 0, 0, -s * PI / 2):
        # local x runs along the wing; local +z faces the court
        L0, L1 = (-30, 34) if s > 0 else (-34, 30)
        slab(stone, L0, 0, -8, L1, 13, -1.2, 0.05, skip='b')
        n = 10; bay = (L1 - L0) / n
        holes = [K.arch(bay - 1.6, 6.2, 10, 0.6, L0 + bay * (i + 0.5)) for i in range(n)]
        prism(stone, K.rect(L0, 0, L1, 7.4), -1.2, 0, holes=holes, back=False)
        slab(stone, L0, 7.4, -1.2, L1, 13, -0.6, 0.03)
        for i in range(n):
            cx = L0 + bay * (i + 0.5)
            K.archband(trim, bay - 1.6, 6.2, 0.3, 0, 0.2, cx, 0.6, 10)
            P.window(trim, cx, 1.4, 2.2, 4.2, -1.2, win if (i * 7 + (s > 0)) % 4 else darkwin, 0.2, 0.2, True, True, bars=wood, n=8, key=False)
            P.column(trim, L0 + bay * i, 0.6, 0.15, 0.3, 3.8, 10)
            box(trim, L0 + bay * i, 0.3, 0.1, 1.0, 0.6, 0.8, 0.04)
            recess_window(cx, 8.6, 1.8, 3.2, win if (i + (s > 0) * 2) % 3 else darkwin, -0.6, 0.3)
            if i % 2 == 0:
                P.lantern(L0 + bay * i, 3.0, 0.75, 1.3); rod(P.iron(), (L0 + bay * i, 3.9, 0.3), (L0 + bay * i, 3.9, 0.75), 0.03, 4); rod(P.iron(), (L0 + bay * i, 3.75, 0.75), (L0 + bay * i, 3.9, 0.75), 0.02, 4)
            else:
                P.banner(P.painted('crest', 0.9, kind='cloth'), L0 + bay * i, 7.0, 0.6, 1.2, 3.4)
            if (i * 3 + (s > 0)) % 4 < 2: D.ivy(L0 + bay * i + rnd(-1, 1), 7.9, 0.5, rnd(2.5, 4.5), 2.6, 0, ivy, 40, hang=True)
        K.moulding(trim, [(L0, 7.2, 0), (L1, 7.2, 0)], 0.6, 0.45)
        K.moulding(trim, [(L0, 12.5, -0.6), (L1, 12.5, -0.6)], 0.7, 0.5)
        P.balustrade(trim, (L0, 13.2, -0.6), (L1, 13.2, -0.6), 1.0, 0.7, 0.34, bay, 5)
        slab(stone, L0, 13, -8, L1, 13.2, -0.2, 0.03)
        with K.group('skyline', noshadow=True):
            P.hip_roof(roof, L1 - L0, 7, 5, 13.2, 0.2, (L0 + L1) / 2, -5)
            P.tower(stone, roof, L0 if s > 0 else L1, 0, -4, 4, 20, trim, 12, 16, win, 5, 0.7, darkwin)

# ------------------------------------------------------------------ royal dais
with at(-18.5, 0, -4.5, PI / 2):
    # local +z faces the court (east); local x runs north
    slab(wood, -3.5, 0, -2.5, 3.5, 0.28, 2.5, 0.03)
    slab(M('carpet_red', '#8a1820'), -3.4, 0.28, -2.4, 3.4, 0.3, 2.4, 0.005)
    for (a, b, c, d) in ((-3.4, 2.25, 3.4, 2.4), (-3.4, -2.4, -3.25, 2.4), (3.25, -2.4, 3.4, 2.4)):
        slab(gold, a, 0.3, b, c, 0.305, d, 0)
    # folding screen
    teal = M('wallpaper', '#2a5452', accent='#6a7a60', accentMix=0.5, scale=0.8)
    for i, (px, pz, ang) in enumerate(((-2.6, -2.3, 0.45), (0, -2.65, 0), (2.6, -2.3, -0.45))):
        w = 3.6 if i == 1 else 2.0
        with at(px, 0.3, pz, ang):
            o = [(-w / 2, 0), (w / 2, 0), (w / 2, 3.6)] + [(w / 2 - w * k / 10, 3.6 + 0.5 * math.sin(k / 10 * PI)) for k in range(1, 10)] + [(-w / 2, 3.6)]
            prism(teal, o, -0.06, 0.06)
            tube(gold, [(x, y, 0.07) for x, y in o[1:]] + [(o[0][0], 0, 0.07)], 0.06, 6)
            prism(gold, K.star(0.4 if i == 1 else 0.25, 0.15, 8, 0, 3.0), 0.06, 0.1)
    for px, pz in ((-3.55, -1.85), (-1.8, -2.65), (1.8, -2.65), (3.55, -1.85)):
        cyl(gold, px, 0.3, pz, 0.08, 4.2, n=8); P.spire(gold, px, 4.5, pz, 0.12, 0.6, 8, finial=False); ball(gold, px, 4.5, pz, 0.16, n=8)

    def throne(x):
        with at(x, 0.3, -1.0):
            red = M('velvet', '#9a1424')
            box(gold, 0, 0.22, 0, 0.9, 0.44, 0.8, 0.04); box(red, 0, 0.47, 0.03, 0.8, 0.1, 0.74, 0.04)
            o = [(-0.48, 0.3), (0.48, 0.3), (0.48, 1.9), (0.3, 2.15), (0.12, 2.2), (0, 2.5), (-0.12, 2.2), (-0.3, 2.15), (-0.48, 1.9)]
            prism(gold, o, -0.48, -0.36)
            prism(red, [(-0.36, 0.55), (0.36, 0.55), (0.36, 1.8), (0, 2.1), (-0.36, 1.8)], -0.37, -0.3)
            for q in (-1, 1):
                # barley-twist posts
                tube(gold, [(q * 0.5 + 0.03 * math.cos(k), 0.1 * k, -0.42 + 0.03 * math.sin(k)) for k in range(22)], 0.06, 6)
                ball(gold, q * 0.5, 2.2, -0.42, 0.1, n=8)
                box(gold, q * 0.47, 0.75, 0, 0.1, 0.08, 0.8, 0.03); cyl(gold, q * 0.47, 0, 0.36, 0.05, 0.75, n=6); ball(gold, q * 0.47, 0.82, 0.38, 0.07, n=6)
    throne(1.1); throne(-1.1)
    for q in (-1, 1):
        D.planter(gold, q * 3.0, 0.3, 1.9, 0.7); D.torchere(q * 2.9, 0.3, -1.2, 2.6, 0.9, 6)

# ------------------------------------------------------------------ greenery and tables
L = P.layout('court')
CHAND = L['CHANDELIERS']
RED = ('#b81c30', '#d84860', '#f0e4d8'); BLUSH = ('#f0e4d8', '#e890a0', '#d8607a'); GOLDEN = ('#f0e0c0', '#e8b060', '#f0e8e0')
for i, (x, z) in enumerate(TREES):
    s = math.copysign(1, x)
    lathe(trim, [(1.75, 0), (1.75, 0.1), (1.68, 0.14), (1.68, 0.45), (1.8, 0.5), (1.8, 0.6), (1.5, 0.6), (1.5, 0.5)], x, 0, z, 24)
    K.disc(M('dirt'), x, 0.52, z, 1.52, 20)
    mine = CHAND[i * 2:i * 2 + 2]
    boughs = [(cx, cy + cr * 1.9, cz) for cx, cy, cz, cr in mine]
    D.oak(x, 0.5, z, 13 + (i % 3) * 0.8, 6.2, ('#7c9a48', '#8c9c48', '#70944a')[i % 3], 560, 0.55, 0.36, lights=260, ribbon='#7a4a30', reach=(-s, 0), boughs=boughs)
    cs = D.Cards()
    for k in range(9):
        a = TAU * k / 9; D.shrub(x + math.sin(a) * 1.15, 0.75, z + math.cos(a) * 1.15, 0.42, '#5e8438', 10, (1.1, 0.8, 1.1), BLUSH if i % 2 else RED, cs)
    cs.done()
    D.crystal(*mine[0], boughs[0][1])
    with D.fine(): D.crystal(*mine[1], boughs[1][1])
    with D.fine():
        for k in range(8):
            a = TAU * k / 8 + 0.2; D.votive(x + math.sin(a) * 1.65, 0.6, z + math.cos(a) * 1.65, 1.2)

cloth = M('fabric', '#cfc6b8', tag='linen', grime=0, wear=0, macro=0.1); over = M('velvet', '#6a3c78', tag='over'); seat = M('velvet', '#6a2a6a')
for i, (x, z) in enumerate(TABLES):
    D.banquet(x, 0, z, 1.2, cloth, over, seat, 5, i, BLUSH if i % 2 else RED)
for (x, z) in CAND:
    D.torchere(x, 0, z, 3.4, 1.15, 10)
for i, (x, z, l, yaw) in enumerate(L['BUFFETS']):
    D.buffet(x, 0, z, l, yaw, cloth, over, i)
for i, (a, b, c, d) in enumerate(L['BEDS']):
    D.bed(a, b, c, d, 0, 0.45, trim, (RED, BLUSH, GOLDEN)[i % 3], 0.8)
for (a, b, c, d) in L['RAILS']:
    D.candle_rail(trim, (a, 0, b), (c, 0, d), 0.8, 0.8)
    with D.fine():
        for (px, pz) in ((a, b), (c, d)):
            D.planter(trim, px, 0.91, pz, 0.42, RED if a > 0 else BLUSH, trail=0)
# a hedge closes the garden behind the thrones
D.hedge_run(-23, -9, -21.6, 0, 3.0, dens=0.8)
for z in (-9.6, 0.6):
    D.cypress(-22.2, 0, z, 4.2, 0.8)
for k in range(5):
    D.garland((-21.5, 3.0, -9 + k * 1.8), (-21.5, 3.0, -7.2 + k * 1.8), 0.5, BLUSH)

# festoons between trees
for s in (-1, 1):
    T = sorted([t for t in TREES if t[0] * s > 0], key=lambda t: t[1])
    pts = [(s * 20, 9, -22)] + [(x, 8.0, z) for x, z in T] + [(s * 15, 10, 21)]
    for a, b in zip(pts, pts[1:]):
        P.festoon(a, b, 1.4, r=0.06)

# south hedges and garden
for s in (-1, 1):
    x0, x1 = sorted((s * 16, s * 26))
    D.hedge_run(x0, 24, x1, 26, 3, col='#6a8c48', dens=0.8)
    for k in range(4):
        D.cypress(s * (17.5 + k * 2.4), 2.8, 25, 2.6, 0.6)
    with K.group('skyline', noshadow=True):
        for k in range(5):
            D.oak(s * (19 + k * 5.5), 0, 33 + (k % 2) * 8, 17 + (k % 3) * 2, 7, '#5e7c40', 110, 0.7, lights=24, lo=True)

# ------------------------------------------------------------------ the stage
deck = M('wood_parquet', '#5c5048', scale=1.2, rough=0.5)
shell = M('plaster', '#96929c', tag='shell', grime=0.15, wear=0.2)
shell2 = M('paint', '#565a78', tag='shell2', rough=0.45)
skirt = M('paint', '#6e6c7c', rough=0.55)
# deck with chamfered front corners kept inside the collision box
slab(skirt, -14, 0, 19.05, 14, SY - 0.1, 31, 0.03, skip='b')
slab(deck, -14.1, SY - 0.12, 18.9, 14.1, SY, 31, 0.03)
P.stairs(deck, 6, SY, 4, 7, 0, 0, 15, PI)
for s in (-1, 1):
    with at(s * 3.2, 0, 0, -PI / 2):
        prism(skirt, [(15, 0), (19, 0), (19, SY + 0.3), (15, 0.4)], -0.2, 0.2)
    for i in range(6):
        cx = s * (4.4 + i * 1.75)
        with at(cx, 0, 19.05, PI):
            K.archband(gold, 1.2, 0.95, 0.06, 0, 0.05, 0, 0.15, 8)
            prism(shell2, K.arch(1.2, 0.95, 8, 0.15), 0.01, 0.01)
    K.moulding(gold, [(s * 14.1, SY - 0.2, 18.9), (s * 3.4, SY - 0.2, 18.9)][:: (1 if s > 0 else -1)], 0.08, 0.05, kind='flat')
    # footlights
    for i in range(9):
        x = s * (3.9 + i * 1.2)
        lathe(gold, [(0.16, 0), (0.16, 0.05), (0.1, 0.16), (0, 0.2)], x, SY, 19.25, 8, arc=PI, a0=PI / 2)
        K.bulb(K.lamp('foot', 5), x, SY + 0.08, 19.3, 0.07, '#ffd8a0')

# riser with a curved front
RZ = 27.0
riser = [(-9.5, 31), (9.5, 31), (9.5, RZ + 0.6)] + [(9.5 * math.cos(PI * i / 20), RZ + 0.6 - 0.6 * math.sin(PI * i / 20)) for i in range(1, 20)] + [(-9.5, RZ + 0.6)]
K.floor(skirt, riser, SY, SY + 0.8)
K.floor(M('carpet', '#4a4a78'), [(x * 0.99, z) for x, z in riser], SY + 0.8, SY + 0.81)
for i in range(13):
    a = PI * (i + 0.5) / 13; x, z = 9.5 * math.cos(a), RZ + 0.6 - 0.6 * math.sin(a)
    with at(x, SY, z, PI + (a - PI / 2) * 0.12):
        K.archband(gold, 1.0, 0.6, 0.05, -0.05, 0.06, 0, 0.08, 6)
        K.bulb(K.lamp('foot', 5), 0, 0.3, 0.08, 0.08, '#ffe0b0')

# band shell: concentric receding arches
def shell_ring(m, r, t, z0, z1, y0=0, sq=1.0, n=40):
    """Half-elliptic arch band in XY, extruded along z."""
    def ring(rr, z): return [(math.cos(PI * i / n) * rr, y0 + math.sin(PI * i / n) * rr * sq, z) for i in range(n + 1)]
    # inner surface (facing inward), outer, front
    K.loft(m, [ring(r, z1), ring(r, z0)], closed=False)
    K.loft(m, [ring(r + t, z0), ring(r + t, z1)], closed=False)
    K.loft(m, [ring(r + t, z0), ring(r, z0)], closed=False, flip=True, flat=True)


SQ = 1.0
SH = [(14.4, 1.8, 22.0, 25.5), (13.6, 1.2, 25.0, 28.0), (12.8, 1.2, 27.5, 30.0), (12.0, 1.2, 29.5, 32.0)]
for i, (r, t, z0, z1) in enumerate(SH):
    shell_ring(shell if i % 2 == 0 else shell2, r, t, z0, z1, 0, SQ)
    tube(gold, [(math.cos(PI * k / 40) * r, math.sin(PI * k / 40) * r * SQ, z0) for k in range(41)], 0.12, 6)
    # glow strip washing the inside of each arch
    tube(K.lamp('shellglow', 2.5), [(math.cos(PI * k / 40) * (r - 0.05), math.sin(PI * k / 40) * (r - 0.05) * SQ, z1 - 0.7) for k in range(2, 39)], 0.07, 4, '#8090ff')
for s in (-1, 1):
    box(shell, s * 15.2, 1.0, 27, 2.6, 2.0, 10.6, 0.08); box(trim, s * 15.2, 2.1, 27, 2.9, 0.25, 10.9, 0.05)
    D.planter(trim, s * 15.4, 2.2, 22.4, 1.3)
# outer skin and back
K.loft(shell, [[(math.cos(PI * i / 30) * rr, math.sin(PI * i / 30) * rr * SQ, z) for i in range(31)] for rr, z in ((16, 25.5), (15.5, 29), (13.5, 33), (8, 36), (0.1, 37))], closed=False)
back = [(math.cos(PI * i / 30) * 12.2, math.sin(PI * i / 30) * 12.2 * SQ) for i in range(31)]
with at(0, 0, 32, PI):
    prism(M('paint', '#2a2c50', rough=0.8), back, 0, 0)

# pastoral backdrop for the quiet ball
with K.group('pastoral', noshadow=True):
    bd = P.painted('backdrop', 0.9, emit=1.0, kind='cloth', grime=0, wear=0)
    with at(0, 0, 31.6, PI):
        prism(bd, back, 0, 0, uvfit=(-11.6, 1.2, 11.6, 12.8))
    for s in (-1, 1):
        D.oak(s * 11.2, SY, 30.2, 7.0, 2.3, '#a8b868', 180, 0.22, 0.4, reach=(-s * 0.4, -0.5))
        cs = D.Cards()
        for k in range(6):
            D.shrub(s * (10.0 + (k % 2) * 1.5 + rnd(-.2, .2)), SY + 0.5, 27.6 + k * 0.6, rnd(0.7, 1.0), '#6a8a44', 22, (1.1, 0.85, 1.1), BLUSH, cs)
        cs.done()

# show set: lotus petals, speaker towers, bulbs
with K.group('showset', (0, SY + 0.8, 30.5)):
    petal = M('silk', '#a898d8', tag='petal', emissive='#4030a0', glow=0.4, double=True)
    bulbs = K.lamp('bulbs', 5.0)
    for i, ang in enumerate((-70, -36, 0, 36, 70)):
        L = (10.4, 10.4, 9.8, 10.4, 10.4)[i]; Wd = 3.2 - abs(i - 2) * 0.3
        with at((i - 2) * 0.8, SY + 0.4, 30.9 - abs(i - 2) * 0.3, rz=math.radians(ang)):
            wid = lambda v: Wd * math.sin(PI * min(1, v) ** 0.8) ** 0.8 + 0.05
            K.grid(petal, lambda u, v: ((u - 0.5) * 2 * wid(v), v * L, -0.5 * math.sin(u * PI) * math.sin(v * PI)), 8, 12, uv=(4, 8), flip=True)
            for q in (-1, 1):
                edge = [(q * wid(k / 16), k / 16 * L, -0.05) for k in range(17)]
                tube(P.gold(), edge, 0.06, 5)
                for k in range(1, 32):
                    v = k / 32; K.bulb(bulbs, q * wid(v) * 0.9, v * L, -0.14, 0.1, '#fff0ff')
    spk = M('paint', '#d8d4e4', rough=0.3); cone = M('brass', '#c8b080', rough=0.3)
    for s in (-1, 1):
        with at(s * 11.3, SY, 27.5, PI + s * 0.35):
            box(spk, 0, 3.2, 0, 2.4, 6.4, 1.4, 0.12)
            for j, (yy, rr) in enumerate(((1.3, 0.95), (3.4, 0.8), (5.2, 0.6))):
                with at(0, yy, 0.7, rx=PI / 2):
                    lathe(cone, [(rr, 0.1), (rr * 0.9, 0.12), (rr * 0.3, 0.03), (0, 0.03)], n=20)
                    torus(gold, 0, 0.1, 0, rr, 0.07, 20, 5); ball(gold, 0, 0.05, 0, rr * 0.25, n=8)
            prism(gold, K.star(0.7, 0.3, 5, 0, 7.1), -0.08, 0.08)

# instruments on the riser
RY = SY + 0.8
with at(-1.7, RY, 27.9):
    drum = M('paint', '#b02a4a', rough=0.25); skin = M('linen', '#f0e8e0')
    with at(0, 0.4, 0, rx=PI / 2):
        cyl(drum, 0, -0.25, 0, 0.4, 0.5, n=16, bot=True); K.disc(skin, 0, -0.26, 0, 0.38, 16, down=True); torus(gold, 0, -0.25, 0, 0.4, 0.03, 16, 4)
    for (dx, dy, dz, r) in ((-0.6, 0.7, 0.2, 0.22), (0.6, 0.6, 0.2, 0.26), (0.25, 0.95, 0, 0.18)):
        cyl(drum, dx, dy, dz, r, 0.2, n=12, bot=True); K.disc(skin, dx, dy + 0.205, dz, r, 12); rod(P.iron(), (dx, 0, dz), (dx, dy, dz), 0.015, 4)
    for (dx, dz) in ((-0.8, -0.1), (0.8, 0)):
        rod(P.iron(), (dx, 0, dz), (dx, 1.3, dz), 0.015, 4); lathe(gold, [(0.3, 1.3), (0.05, 1.36), (0, 1.37)], dx, 0, dz, 12)
with at(5, RY, 27.9):
    for dx in (-0.3, 0.3):
        lathe(M('wood_light', '#a0603a'), [(0.14, 0.1), (0.22, 0.6), (0.2, 0.85)], dx, 0, 0, 12); K.disc(M('linen'), dx, 0.85, 0, 0.2, 12)
for x in (-5, 1.7):
    rod(P.iron(), (x + 0.6, RY, 27.8), (x + 0.6, RY + 1.1, 27.8), 0.015, 4)
    with at(x + 0.6, RY + 1.15, 27.8, rx=0.5):
        box(P.iron(), 0, 0, 0, 0.5, 0.35, 0.02, 0)
# double bass resting
with at(7.6, RY, 29, 0.4, rz=0.15):
    ball(wood, 0, 0.6, 0, 0.35, (1, 1.1, 0.5), 10); ball(wood, 0, 1.1, 0, 0.26, (1, 1, 0.5), 10); box(wood, 0, 1.6, 0.1, 0.07, 0.8, 0.07, 0.01)

# grand piano: keyboard on the north side
with at(-8, SY, 23.5):
    lac = M('paint', '#14141a', tag='lacquer', rough=0.12, wear=0.1, grime=0.05)
    o = [(-0.8, -0.75), (0.8, -0.75), (0.8, -0.1)] + [(0.8 - 1.0 * (1 - math.cos(t / 8 * PI / 2)) * 0.9, -0.1 + 1.3 * math.sin(t / 8 * PI / 2)) for t in range(1, 9)] + [(-0.5, 1.3), (-0.75, 1.15), (-0.8, 0.8)]
    o = [(x * 1.05, z) for x, z in o]
    K.floor(lac, o, 0.72, 1.08)
    with at(0, 0.72, 0, rx=PI / 2):
        prism(lac, o, 0, 0)
    K.floor(gold, [(x * 1.07, z * 1.01) for x, z in o], 0.98, 1.02)
    for (lx, lz) in ((-0.7, -0.6), (0.7, -0.6), (-0.5, 1.0)):
        lathe(gold, [(0.04, 0), (0.07, 0.1), (0.05, 0.3), (0.1, 0.6), (0.08, 0.72)], lx, 0, lz, 8)
    box(lac, 0, 0.72, -0.9, 1.68, 0.1, 0.32, 0.02)
    K.quad(P.painted('keys', 0.3), (-0.75, 0.775, -0.78), (-0.75, 0.775, -1.04), (0.75, 0.775, -1.04), (0.75, 0.775, -0.78), [(0, 1), (0, 0), (1, 0), (1, 1)])
    for q in (-1, 1):
        box(lac, q * 0.8, 0.78, -0.9, 0.1, 0.14, 0.32, 0.02)
    box(lac, 0, 0.46, -1.35, 0.9, 0.08, 0.4, 0.02)
    for q in (-1, 1):
        for w in (-1, 1):
            box(gold, q * 0.4, 0.22, -1.35 + w * 0.15, 0.05, 0.44, 0.05, 0)

K.ground_shade(0, 2.0, 0.72, 0.06)
K.finish('court', quality=80)
