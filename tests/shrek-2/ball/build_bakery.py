"""The Muffin Man's bakery. Layout mirrors stages/bakery.js."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import kit as K
import parts as P
import dress as D
import masonry as Q
import craft as C
from mathutils import Vector
from kit import at, box, slab, cyl, ball, lathe, tube, rod, beam, prism, torus, PI, TAU, R, rnd, M

K.begin(77)
L = P.layout('bakery')['BAKE']
VX, VZ, VR, VH = L['vat']
OZ, TZ, BACK, BH, SX, GZ = L['oven'], L['tray'], L['back'], L['h'], L['shop'], L['gate']
BX, BZ = L['bellows']

brick = M('brick', '#7e5444', scale=1.3, grime=0.6)
brick2 = M('brick', '#5a3c34', scale=1.2, grime=0.8)
stone = M('stone_wall', '#74706a', grime=0.5)
hewn = Q.hewn('#7c766c', 'hewn', grime=0.5, scale=0.6)
flags = M('flagstone', '#6e645a', grime=0.6, scale=1.2)
timber = M('wood_dark', '#44302a', scale=1.5)
plank = M('wood_worn', '#6e5440')
pine = M('wood_light', '#a07c58')
boards = M('wood_floor', '#6a5440')
plaster = M('plaster_rough', '#8e8a84', grime=0.7)
plaster_in = M('plaster', '#c8b078')
shingle = M('roof_shingle', '#4e4440', scale=1.2, moss=0.25)
iron = M('iron', '#44403e', scale=1.5)
copper = M('copper'); brass = M('brass')
win = P.painted('window', 0.3, emit=1.1, kind='glass')
darkwin = M('glass', '#141a28', opacity=1.0, rough=0.1)
food = P.stuff('food'); matte = P.stuff('matte'); gloss = P.stuff('gloss')
BREAD = C.BREAD
SPICE = ['#c0802a', '#a85a1a', '#7a4222', '#8a3020', '#c8a858', '#5e6a30']
baguette, bun, muffin = C.baguette, C.bun, C.muffin
stave = M('wood_worn', '#6e5440', tag='stave', vc=True, noEdges=True)


def gumdrop(m, x, y, z, r, col=None, n=14):
    lathe(m, [(r, 0), (r, r * 0.2), (r * 0.85, r * 0.9), (r * 0.6, r * 1.35), (r * 0.3, r * 1.55), (0, r * 1.6)], x, y, z, n, col, sharp=70)


def jar(x, y, z, s=1, col='#c08030'): C.jar(x, y, z, s, col)


def shelf_goods(x0, x1, y, z, kind):
    x = x0 + 0.2
    while x < x1 - 0.2:
        if R.random() < 0.08: x += 0.3; continue
        if kind == 0: C.loaf(x + 0.08, y, z, rnd(1.0, 1.25), rnd(-.3, .3)); x += 0.46
        elif kind == 1:
            for k in range(3): bun(x, y + (k == 2) * 0.08, z + (k % 2 - 0.5) * 0.15 * (k < 2))
            x += 0.2
        elif kind == 2: baguette(x, y + 0.27, z, 0, 1.35 + rnd(-.15, .15)); x += 0.13
        elif kind == 3: jar(x, y, z, rnd(0.8, 1.2), R.choice(['#b07830', '#903c20', '#d0c098', '#5e7a40', '#6a422a'])); x += 0.3
        elif kind == 4: muffin(x, y, z - 0.08, 1.2); muffin(x, y, z + 0.08, 1.2); x += 0.18
        else: C.basket(x + 0.1, y, z, 0.22, 0.14, R.choice(('buns', 'loaves'))); x += 0.55


def shelving(w, h, rows=4, d=0.5, k0=0, m=plank):
    for s in (-1, 1): box(m, s * w / 2, h / 2, d / 2, 0.08, h, d, 0.015)
    box(m, 0, h / 2, 0.02, w, h, 0.04, 0)
    for i in range(rows):
        y = 0.3 + i * (h - 0.3) / rows; box(m, 0, y, d / 2, w, 0.05, d, 0.01)
        shelf_goods(-w / 2, w / 2, y + 0.025, d / 2, (k0 + i * 2 + (i // 3)) % 6)
        box(m, 0, y + 0.05, d - 0.01, w, 0.06, 0.03, 0.005)


def timber_frame(w, h, posts=4, braces=True, mid=True, t=0.22):
    for i in range(posts + 1):
        box(timber, -w / 2 + i * w / posts, h / 2, 0.04, t, h, 0.14, 0.02)
    for y in ((t / 2, h - t / 2, h * 0.5) if mid else (t / 2, h - t / 2)):
        box(timber, 0, y, 0.05, w, t, 0.14, 0.02)
    if braces:
        for i in range(posts):
            x0 = -w / 2 + i * w / posts; x1 = x0 + w / posts
            if i % 2 == 0: beam(timber, (x0 + 0.1, 0.2, 0.04), (x1 - 0.1, h * (0.5 if mid else 1) - 0.1, 0.04), t * 0.7, 0.1)


def gable_frame(w, h, t=0.22):
    """Timbers on a triangular gable of width w and height h."""
    top = lambda x: h * (1 - abs(x) / (w / 2))
    box(timber, 0, t / 2, 0.05, w, t, 0.14, 0.02)
    for f in (-0.5, -0.25, 0, 0.25, 0.5):
        x = f * w / 2 * 1.2; hh = top(x) - 0.2; box(timber, x, hh / 2, 0.04, t * 0.9, hh, 0.13, 0.02)
    y = h * 0.5; box(timber, 0, y, 0.05, w * 0.5, t, 0.14, 0.02)
    for s in (-1, 1):
        beam(timber, (s * w * 0.42, 0.15, 0.04), (s * w * 0.3, h * 0.3, 0.04), t * 0.7, 0.1)
        beam(timber, (s * w / 2, 0, 0.06), (0, h, 0.06), t, 0.16)


def chimney(x, y0, z, w, y1, m=brick):
    slab(m, x - w / 2, y0, z - w / 2, x + w / 2, y1, z + w / 2, 0.04)
    slab(stone, x - w * 0.62, y1 - w * 0.5, z - w * 0.62, x + w * 0.62, y1 - w * 0.25, z + w * 0.62, 0.04)
    slab(stone, x - w * 0.6, y1, z - w * 0.6, x + w * 0.6, y1 + w * 0.2, z + w * 0.6, 0.04)
    for q in (-0.22, 0.22): cyl(M('brick', '#8a5040'), x + q * w, y1 + w * 0.2, z, w * 0.15, w * 0.6, w * 0.12, 8)


# ================================================================== the cottage shop
SH = 4.2
D1 = K.arch(2.2, 3.0, 10, 0.001, 0, 0.5); D2 = K.arch(3.4, 3.6, 10, 0.001, 0, 0.6)
K.floor(boards, K.rect(-SX, -4.4, SX, 6.3), -0.05, 0.005)
for (x, z, yaw, w, holes) in ((0, 6, PI, SX * 2, [D1]), (0, -4, 0, SX * 2, [D2]), (-SX, 1, PI / 2, 10, []), (SX, 1, -PI / 2, 10, [])):
    with at(x, 0, z, yaw):
        prism(plaster_in, K.rect(-w / 2 - 0.3, 0, w / 2 + 0.3, SH), -0.15, 0, holes=holes, back=False)
        if z != -4:
            with at(0, 0, -0.3, PI):
                prism(plaster, K.rect(-w / 2 - 0.3, 0, w / 2 + 0.3, SH), -0.15, 0, holes=holes, back=False)
                for a, b in (((-w / 2 - 0.35, -1.3), (1.3, w / 2 + 0.35)) if holes else ((-w / 2 - 0.35, w / 2 + 0.35),)):
                    slab(stone, a, 0, -0.1, b, 0.6, 0.02, 0.0)
                    B_ = Q.Lay(hewn); B_.courses(a, b, -0.05, 0.62, (0.28, 0.36), (1.2, 2.2), (0.06, 0.1), bev=0.04, split=0); B_.done()
        if not holes: slab(plank, -w / 2, 0, 0, w / 2, 1.0, 0.04, 0.01)

RH = 8.5
with at(0, 0, 6.3):
    for x in (-SX - 0.2, -1.3, 1.3, SX + 0.2): box(timber, x, SH / 2, 0.05, 0.28, SH, 0.18, 0.02)
    box(timber, 0, SH - 0.1, 0.08, SX * 2 + 0.8, 0.3, 0.24, 0.02)
    K.archband(timber, 2.2, 3.0, 0.2, -0.35, 0.12, 0, 0, 10, rise=0.5)
    slab(stone, -1.6, 0, 0, 1.6, 0.06, 1.0, 0.02)
    for s in (-1, 1):
        cx = s * 2.85
        P.window(timber, cx, 1.2, 1.5, 1.9, 0.0, win, 0.18, 0.13, True, True, 'rect')
        for q in (-0.37, 0.37): box(timber, cx + q, 2.15, 0.07, 0.04, 1.9, 0.05, 0)
        for q in (1.75, 2.75): box(timber, cx, q, 0.07, 1.5, 0.04, 0.05, 0)
        box(plank, cx, 0.85, 0.3, 1.9, 0.3, 0.4, 0.02)
        cs = D.Cards()
        for k in range(5): D.shrub(cx - 0.75 + k * 0.375, 1.08, 0.3, 0.2, '#5e7a40', 7, (1.1, 0.8, 1), ('#c04050', '#e0b040', '#e0e0e0'), cs)
        cs.done()
    P.lantern(1.65, 2.5, 0.5, 1.1); rod(iron, (1.65, 3.2, 0), (1.65, 3.2, 0.5), 0.025, 4)
    with at(1.65, 0, 0, -PI / 2): C.scroll(iron, 0.2, 3.0, 0, 0.16, 1.3, PI / 2)
    with at(0, SH, 0):
        gable_frame(SX * 2 + 0.6, RH)
        for q in (-1.98, 1.98): P.window(timber, q, 0.8, 0.8, 1.5, 0.1, win if q > 0 else darkwin, 0.15, 0.11, True, True, 'rect')
        box(timber, 0, 1.6, 0.14, 1.9, 1.3, 0.08, 0.02); K.panel(P.painted('sign_muffin', 0.7), -0.9, 1.0, 0.9, 2.2, 0.185)
        with at(0, 5.4, 0.12, rx=PI / 2):
            torus(timber, 0, 0.1, 0, 0.55, 0.1, 16, 5); K.disc(darkwin, 0, 0.08, 0, 0.55, 16, uvfit=True)
P.roof_uv_gable(shingle, SX * 2 + 0.6, 10.6, RH, SH, 0.8, 0, 1, plaster, 0.3, 0.3)
for s in (-1, 1):
    with at(s * (SX + 0.3), 0, 1, s * PI / 2):
        timber_frame(10.4, SH, 4)
        for q in (-3.9, 1.3): P.window(timber, q, 1.3, 1.2, 1.6, 0.12, win if q > 0 else darkwin, 0.15, 0.12, True, True, 'rect')
# cross gable on the east side
with at(SX - 1.2, 0, 0, PI / 2):
    slab(plaster, -2.6, SH, -2, 2.6, SH + 3, 1.8, 0.03)
    P.roof_uv_gable(shingle, 5.2, 3.8, 4, SH + 3, 0.5, 0, -0.1, plaster, 0.25)
    with at(0, SH, 1.8):
        timber_frame(5.2, 3, 2, False, False)
        for q in (-1.3, 1.3): P.window(timber, q, 0.8, 1.0, 1.5, 0.1, win, 0.15, 0.11, True, True, 'rect')
        with at(0, 3, 0): gable_frame(5.2, 4, 0.18)
    for q in (-2.2, 0, 2.2): beam(timber, (q, SH - 1.2, 1.2), (q, SH, 1.75), 0.18)
chimney(-2.2, 6, -1.5, 1.1, 13.5)

# shop interior
with K.group('shopceiling', noshadow=True):
    K.quad(plank, (-SX, SH, -4), (SX, SH, -4), (SX, SH, 6), (-SX, SH, 6))
    for i in range(6): box(timber, 0, SH - 0.15, -3.3 + i * 1.75, SX * 2, 0.3, 0.25, 0.03)
with at(SX, 0, 0.75, -PI / 2):
    for i in range(3):
        with at(-2.8 + i * 2.8, 0, 0): shelving(2.7, 3.1, 4, 0.55, i * 2)
with at(-SX, 0, 0.75, PI / 2):
    for i in range(3):
        with at(-2.8 + i * 2.8, 0, 0): shelving(2.7, 3.1, 4, 0.45, i + 1)
with at(-2.6, 0, 0.5, PI / 2):
    box(plank, 0, 0.47, 0, 4.3, 0.94, 0.8, 0.02); box(pine, 0, 0.97, 0, 4.5, 0.07, 0.95, 0.02)
    for i in range(4): box(M('wood_painted', '#7a9a6a'), -1.6 + i * 1.07, 0.47, 0.41, 0.9, 0.7, 0.04, 0.015)
    P.cake(-1.6, 1.0, 0, 0.4, 2); P.cake(1.7, 1.0, 0.05, 0.35, 2, '#f0c0d0', '#ffffff')
    C.basket(0.9, 1.0, -0.1, 0.3, 0.2); C.basket(0.1, 1.0, -0.1, 0.28, 0.18, 'loaves')
    K.grid(M('fabric', '#a04a40', double=True), lambda u, v: (-0.4 + u * 1.8, 1.012 - max(0, v - 0.6) * 1.0, -0.3 + min(v, 0.6) * 1.3 + max(0, v - 0.6) * 0.05 + 0.01 * math.sin(u * 20)), 12, 6, uv=(1.8, 1), flip=True)
    lathe(brass, [(0.06, 0), (0.05, 0.05), (0, 0.08)], -0.8, 1.0, 0.25, 8)
with at(0, 0, -4):
    K.archband(timber, 3.4, 3.6, 0.2, -0.4, 0.1, 0, 0, 10, rise=0.6)
    for s in (-1, 1):
        with at(s * 3.0, 0, 0): shelving(1.8, 2.4, 3, 0.4, 3 if s > 0 else 1)
        box(M('wood_painted', '#c8a040'), s * 3.0, 3.2, 0.22, 1.9, 0.9, 0.44, 0.03)
        for q in (-0.15, 0.15): ball(brass, s * 3.0 + q, 3.1, 0.46, 0.04, n=6)
for z in (-1.5, 3): P.lantern(0.5, 3.1, z, 1.1, hang=0.5)

for s, nm in ((-1, 'door_l'), (1, 'door_r')):
    with K.group(nm, (s * 1.1, 0, 6.15)):
        with at(s * 1.1, 0, 6.15, s=(-s, 1, 1)):
            top = lambda x: 2.5 + 0.5 * math.sqrt(max(0, 1 - ((1.1 - x) / 1.1) ** 2))
            dw = M('wood_worn', '#56524e', tag='door', vc=True)
            C.planks(dw, 0, 1.1, 0, 3, 0, 0.22, 0.1, top)
            for y in (0.6, 2.2):
                prism(iron, [(0, y - 0.05), (0.7, y - 0.03), (0.85, y - 0.08), (0.95, y), (0.85, y + 0.08), (0.7, y + 0.03), (0, y + 0.05)], 0.05, 0.07)
                for k in range(5): ball(iron, 0.1 + k * 0.18, y, 0.075, 0.018, n=5)
            with at(0.8, 1.4, 0.06, rx=PI / 2):
                lathe(iron, [(0.16, 0), (0.14, 0.02), (0.05, 0.03), (0, 0.05)], n=16)
                for k in range(12): ball(iron, math.sin(k * TAU / 12) * 0.13, 0.02, math.cos(k * TAU / 12) * 0.13, 0.015, n=4)
                torus(iron, 0, 0.05, 0.08, 0.1, 0.018, 16, 5)

# ================================================================== the lane
with at(-6.2, 0, 21, -0.2):
    beam(timber, (0, -0.1, 0), (0.05, 4.1, 0), 0.26, 0.26, bev=0.03); lathe(timber, [(0.2, 4.1), (0, 4.35)], 0.05, 0, 0, 4, a0=PI / 4)
    rod(iron, (0, 3.8, 0), (2.4, 3.8, 0), 0.04, 6); C.scroll(iron, 2.4, 3.66, 0, 0.14, 1.4, PI / 2, -1, 0.03)
    tube(iron, K.spline([(0.1, 3.0, 0), (0.3, 3.4, 0), (0.7, 3.7, 0), (1.0, 3.8, 0)], 4), 0.025, 4)
    C.scroll(iron, 0.3, 3.62, 0, 0.14, 1.5, 0, 1, 0.018); C.scroll(iron, 1.35, 3.95, 0, 0.14, 1.3, -PI / 2, 1, 0.018); C.scroll(iron, 1.65, 3.95, 0, 0.14, 1.3, -PI / 2, -1, 0.018)
    sh = [(-0.7, 0.6), (0.7, 0.6), (0.75, 0.2), (0.72, -0.2), (0.55, -0.45), (0.2, -0.6), (0, -0.85), (-0.2, -0.6), (-0.55, -0.45), (-0.72, -0.2), (-0.75, 0.2)]
    with at(1.35, 2.95, 0):
        prism(timber, sh, -0.04, 0.04)
        sg = P.painted('sign_lane', 0.8)
        inner = [(x * 0.93, y * 0.93) for x, y in sh]
        prism(sg, inner, 0.045, 0.045, uvfit=(-0.8, -0.85, 0.8, 0.68))
        with at(yaw=PI): prism(sg, inner, 0.045, 0.045, uvfit=(-0.8, -0.85, 0.8, 0.68))
        for q in (-0.45, 0.45): P.chain((q, 0.6, 0), (q, 0.85, 0), 0.08, iron)
        tube(timber, [(x, y, 0.04) for x, y in sh], 0.03, 4, closed=True)

# gate: stone piers and a wrought arch
with at(0, 0, GZ):
    for s in (-1, 1):
        for k in range(7):
            w = 0.9 - k * 0.02; box(hewn, s * 2.3 + rnd(-.03, .03), 0.2 + k * 0.4, rnd(-.03, .03), w, 0.39, w, 0.05, K.jit(0.25), yaw=rnd(-.05, .05))
        box(hewn, s * 2.3, 2.9, 0, 1.05, 0.2, 1.05, 0.05)
    arc = lambda r, n=20: [(math.cos(PI * i / n) * r, 3.0 + math.sin(PI * i / n) * r, 0) for i in range(n + 1)]
    tube(iron, arc(2.5), 0.06, 6); tube(iron, arc(1.85), 0.05, 6)
    for i in range(13):
        a = PI * i / 12; c, sn = math.cos(a), math.sin(a)
        rod(iron, (c * 1.85, 3 + sn * 1.85, 0), (c * 2.75, 3 + sn * 2.75, 0), 0.03, 4, r2=0.01)
        if i < 12:
            b = PI * (i + 0.5) / 12
            with at(math.cos(b) * 2.17, 3 + math.sin(b) * 2.17, 0, rx=PI / 2): torus(iron, 0, 0, 0, 0.2, 0.022, 10, 3)


def fence(a, b, h=1.1):
    """Crooked split-rail fence."""
    L_ = math.dist(a, b); yaw = math.atan2(b[0] - a[0], b[2] - a[2]); n = max(1, round(L_ / 2.4))
    with at(a[0], 0, a[2], yaw):
        tops = []
        for i in range(n + 1):
            z = i * L_ / n; hh = h * rnd(0.9, 1.2); tx = rnd(-.1, .1)
            beam(M('wood_rough', '#6a5a4a'), (0, -0.1, z), (tx, hh, z + rnd(-.08, .08)), 0.16, 0.16); tops.append((tx, hh, z))
        for (x0, h0, z0), (x1, h1, z1) in zip(tops, tops[1:]):
            for f in (0.4, 0.8):
                beam(M('wood_rough', '#6a5a4a'), (x0 * f + 0.08, h0 * f, z0 - 0.15), (x1 * f + 0.08, h1 * f + rnd(-.05, .05), z1 + 0.15), 0.07, 0.12)


for s in (-1, 1):
    fence((s * 2.8, 0, GZ), (s * 11, 0, GZ + 1.5)); fence((s * 11.2, 0, 6.3), (s * 11.2, 0, 34.2)); fence((s * (SX + 0.5), 0, 6.2), (s * 11.2, 0, 6.2), 1.4)
    cs = D.Cards()
    for k in range(12): D.shrub(s * rnd(10.3, 11.4), 0.4, 8 + k * 2.2 + rnd(-.5, .5), rnd(0.6, 1.1), '#4e6c40', 16, (1.1, 0.8, 1.1), ('#c8c0d8', '#a888c0') if k % 4 == 0 else None, cs)
    for k in range(6): D.shrub(s * (3.6 + k * 1.3), 0.3, GZ - 0.6 + k * 0.22, rnd(0.45, 0.65), '#56743e', 12, (1.1, 0.8, 1.1), ('#d8b860', '#c87070', '#d8d8d8') if k % 2 else None, cs)
    for k in range(5): D.shrub(s * (5.2 + k * 1.3), 0.5, 5.4, rnd(0.7, 1.0), '#4e6c40', 14, (1.1, 0.85, 1), None, cs)
    for k in range(70):
        px, pz = s * rnd(1.7, 11), rnd(7, 34)
        if k < 30: px = s * rnd(1.6, 2.4)
        cs.spray(Vector((px, -0.05, pz)), Vector((rnd(-.2, .2), 1, rnd(-.2, .2))), rnd(0.5, 1.0), D.GRASS if k % 5 else D.FERN, D.tint('#6a7a48'), lambda q: (D.UP, 0.8), Vector((rnd(-1, 1), 0, rnd(-1, 1))))
    cs.done()
fence((-11.2, 0, 34.2), (-2, 0, 34.2)); fence((2, 0, 34.2), (11.2, 0, 34.2))
with at(-7.8, 0, 12.5, PI / 2):
    box(plank, 0, 0.45, 0, 1.2, 0.9, 0.9, 0.03)
    with at(0, 0.98, 0, rx=-0.25): box(timber, 0, 0, 0, 1.3, 0.08, 1.0, 0.02)
    baguette(0.3, 1.1, 0.4, 0, 1.2); baguette(-0.2, 1.08, 0.42, 0.3, 1.0)
# yard clutter beyond the fence
for (x, z) in ((-6.5, 3.5), (-7.7, 4), (-6.8, 2.2), (7.5, 4), (8.8, 3.6)):
    C.cask(x, 0, z, 0.5, 1.2, stave) if x < 0 else P.crate(x, 0, z, 1.1, rnd(0, 1))
C.woodpile(-9.5, 0, 3.5, 2.6, 1.3, 1.4)

# ================================================================== the mill behind the cottage, seen from the lane
with K.group('mill', shade=True):
    # passage behind the shop, closed by a glowing hearth
    slab(brick, -2.2, 0, -9, -1.9, 4.5, -4.2, 0.02); slab(brick, 1.9, 0, -9, 2.2, 4.5, -4.2, 0.02); slab(timber, -2.2, 4, -9, 2.2, 4.3, -4.2, 0.02)
    K.panel(brick2, -2, 0, 2, 4.2, -8.8); K.floor(flags, K.rect(-2, -9, 2, -4.3), 0, 0.005)
    hm = K.lamp('hearth', 2.5); prism(hm, K.arch(2, 1.8, 10, 0.6), -8.75, -8.75, col='#401408')
    for k in range(8): K.blob(hm, rnd(-0.7, 0.7), 0.65, -8.6, 0.18, (1.3, 0.6, 0.6), 0.3, sub=1, col='#ff7020', under=1)
    K.archband(stone, 2, 1.8, 0.3, -8.8, -8.5, 0, 0.6, 10)
    slab(stone, -1.5, 0, -8.8, 1.5, 0.6, -8.3, 0.03)
    # main block, set askew behind and to the right
    def wing(x, z, w, d, h, rh, yaw=0, lit=0.35):
        with at(x, 0, z, yaw):
            slab(stone, -w / 2, -0.5, -d / 2, w / 2, 4, d / 2, 0.05)
            slab(plaster, -w / 2 - 0.3, 4, -d / 2 - 0.3, w / 2 + 0.3, h, d / 2 + 0.3, 0.03)
            P.roof_uv_gable(shingle, w + 0.6, d + 0.6, rh, h, 0.7, 0, 0, plaster, 0.3, 0.3)
            for k, (fx, fz, fw) in enumerate(((0, d / 2, w), (w / 2, 0, d), (0, -d / 2, w), (-w / 2, 0, d))):
                with at(fx, 0, fz, k * PI / 2):
                    n = max(2, round(fw / 2.6))
                    with at(0, 4, 0.3):
                        timber_frame(fw + 0.6, h - 4, n, False, False, 0.26)
                        box(timber, 0, 0, 0.05, fw + 0.8, 0.35, 0.3, 0.03)
                        for i in range(n):
                            px = -(fw + 0.6) / 2 + (i + 0.5) * (fw + 0.6) / n
                            if R.random() < 0.7: P.window(timber, px, 0.9, 1.0, 1.6, 0.08, win if R.random() < lit else darkwin, 0.15, 0.12, True, True, 'rect')
                            else: beam(timber, (px - 1, 0.2, 0.04), (px + 1, h - 4.2, 0.04), 0.18, 0.1)
                        if k % 2 == 0:
                            with at(0, h - 4, 0):
                                gable_frame(fw + 0.6, rh, 0.24)
                                P.window(timber, 0, 0.6, 0.9, 1.4, 0.12, win, 0.15, 0.12, True, True, 'rect')
                    for i in range(n):
                        if R.random() < lit * 0.7: P.window(stone, -fw / 2 + (i + 0.5) * fw / n, 1.2, 1.0, 1.7, 0, win, 0.2, 0.18, True, True, 'rect')
    wing(0, -13.5, 9, 9, 8, 7.5)
    wing(7.5, -8, 7, 9, 7.5, 6.5, 0.35)
    wing(-6.5, -9, 6, 7, 6.5, 5.5, -0.3, 0.25)
    slab(plaster, -4.4, 4.2, -9.2, 4.4, 8, -4.3, 0.03)
    for s in (-1, 1): slab(stone, s * 2.2, 0, -9.2, s * 4.4, 4.2, -4.3, 0.03)
    P.roof_uv_gable(shingle, 8.8, 5, 6, 8, 0.5, 0, -6.8, plaster, 0.3)
    for (x, y, z) in L['stacks']: chimney(x, 6, z, 1.5, y - 1.2)
    MX, MY, MZ = L['mill']
    lathe(stone, [(3.2, -1), (2.7, 5), (2.1, MY - 1)], MX, 0, MZ - 3, 14)
    lathe(timber, [(2.0, MY - 1.2), (2.6, MY - 1), (2.6, MY - 0.6), (2.1, MY - 0.5)], MX, 0, MZ - 3, 14)
    lathe(shingle, [(2.5, MY - 0.6), (2.3, MY + 1), (1.5, MY + 2.5), (0.5, MY + 3.5), (0, MY + 3.9)], MX, 0, MZ - 3, 14)
    rod(timber, (MX, MY, MZ - 1.5), (MX, MY, MZ + 0.3), 0.3, 8)
    for y, r in ((4, 2.8), (8.5, 2.45)):
        with at(MX, y, MZ - 3 + r): P.window(timber, 0, 0, 0.9, 1.5, -0.1, win, 0.25, 0.15, True, True, 'rect')
    for k in range(16):
        a = rnd(-2.2, 2.2); r = rnd(11, 15); D.shrub(math.sin(a) * r * 0.9, 0.6, -10 - math.cos(a) * r * 0.6 if abs(a) < 1.6 else 2 + rnd(0, 3), rnd(1.0, 1.7), '#4e6c40', 18, cell=D.CLUSTER) if abs(math.sin(a) * r * 0.9) > 6 else None
with K.group('sails', tuple(L['mill'])):
    with at(*L['mill'], s=0.75):
        ball(iron, 0, 0, 0.2, 0.7, n=10)
        for i in range(4):
            with at(rz=i * PI / 2):
                box(timber, 0, 5, 0, 0.35, 10, 0.3, 0.03)
                for k in range(8): box(plank, 1.1, 3 + k * 0.95, 0.05, 2.2, 0.1, 0.1, 0)
                for q in (1.1, 2.2): box(plank, q, 6.3, 0.05, 0.1, 6.8, 0.1, 0)
                K.grid(M('linen', '#8a8478'), lambda u, v: (0.2 + u * 1.9, 3 + v * 6.6, 0.12 + 0.1 * math.sin(v * 20)), 2, 12, uv=(2, 6), two=True)

# Everything up to the trees belongs to the great hall, seen only from inside.
K.S['cur'] = 'hall'; K.S['groups']['hall'] = {}; K.S['meta']['hall'] = ((0, 0, 0), {'shade': True})
# ================================================================== the bakehouse shell
X0, X1, ZC, LEN = -14, 14, (BACK - 4.3) / 2, -4.3 - BACK
ROOF = 11
K.floor(flags, K.rect(X0, BACK, X1, -4.3), 0, 0.005)
moon = K.lamp('moonwin', 0.6)
for (x, z, yaw, w, holes) in ((0, -4.3, PI, 28, [D2]), (0, BACK, 0, 28, []), (X0, ZC, PI / 2, LEN, []), (X1, ZC, -PI / 2, LEN, [])):
    with at(x, 0, z, yaw):
        prism(brick, K.rect(-w / 2 - 0.5, 0, w / 2 + 0.5, BH), -0.6, 0, holes=holes)
        n = 5 if w == 28 else 6
        for i in range(n + 1):
            px = -w / 2 + i * w / n
            if z != BACK or abs(px) > 9:
                box(stone, px, BH / 2, 0.2, 0.9, BH, 0.5, 0.05)
                v = 0
                while v < 7.6:
                    hh = rnd(0.6, 0.9); ww = 1.3 if int(v * 1.3) % 2 else 1.05
                    box(hewn, px, v + hh / 2, 0.28, ww, hh - 0.03, 0.62, 0.05, K.jit(0.25)); v += hh
            if i < n and z != BACK:
                with at(px + w / n / 2, 8.6, 0):
                    K.grid(moon, lambda u, v: ((u - 0.5) * 2.2, v * 3.1, 0.03), 2, 4, cfn=lambda u, v: (0.1 + 0.12 * v, 0.16 + 0.16 * v, 0.36 + 0.3 * v))
                    prism(moon, [(math.cos(PI * k / 10) * 1.1, 3.1 + math.sin(PI * k / 10) * 1.1) for k in range(11)], 0.03, 0.03, col=(0.22, 0.32, 0.66))
                    P.window(stone, 0, 0, 2.2, 4.2, 0, None, 0.4, 0.35, True, True, bars=iron)
                    for q in (-0.55, 0.55): box(iron, q, 2.0, 0.08, 0.05, 4.0, 0.05, 0)
                    for q in (0.8, 2.3): box(iron, 0, q, 0.08, 2.2, 0.05, 0.05, 0)
        K.moulding(stone, [(-w / 2, 7.6, 0), (w / 2, 7.6, 0)], 0.5, 0.3)
        if z != BACK:
            B_ = Q.Lay(hewn); B_.courses(-w / 2, w / 2, 0, 1.6, (0.45, 0.6), (1.2, 2.2), (0.05, 0.12), skip=Q.in_arch(0, -1, 3.4, 4.6, 0.6, 0.3) if holes else None, bev=0.05, split=0); B_.done()
with at(0, 0, -4.3, PI): K.archband(stone, 3.4, 3.6, 0.4, 0, 0.3, 0, 0, 10, rise=0.6)

# roof and trusses
with K.group('ceiling', noshadow=True):
    P.roof_uv_gable(plank, 29.2, LEN + 1.2, ROOF, BH, 0.2, 0, ZC, brick, 0.4)
    for i in range(6):
        z = -6.5 - i * 5
        if z < OZ + 1: continue
        box(timber, 0, BH - 0.3, z, 28, 0.6, 0.5, 0.05); box(timber, 0, BH + ROOF / 2 - 0.5, z, 0.5, ROOF, 0.5, 0.04)
        for s in (-1, 1):
            beam(timber, (s * 14, BH, z), (0, BH + ROOF - 0.6, z), 0.5); beam(timber, (0, BH, z), (s * 6.5, BH + 5.4, z), 0.35)
            beam(timber, (s * 13.6, BH - 3.5, z), (s * 10.5, BH - 0.5, z), 0.4)

for (x, z) in ((-7, -11.5), (7, -11.5), (-7.5, -21.5), (7.5, -21.5)):
    C.wheel_light(x, 8.5, z, 1.5, BH - 0.3, 10)

# ================================================================== the great oven
MW, MH, MR = 12, 10.5, 4.5
mouth = K.arch(MW, MH, 18, 0.001, 0, MR)
hot = K.lamp('oven', 2.2)
with at(0, 0, OZ):
    face = [(-9, 0), (9, 0), (9, 10), (6.5, 13.5), (3.5, 15), (-3.5, 15), (-6.5, 13.5), (-9, 10)]
    prism(brick, face, -1.2, 0, holes=[mouth])
    A = Q.Lay(hewn); A.arch(0, MH - MR, MW / 2, 1.3, MR, 19, (0.4, 0.55), back=-0.2, bev=0.1, rough=0.02, gap=0.02)
    for q in (-1, 1):
        v = 0; k = 0
        while v < MH - MR - 0.01:
            hh = min(rnd(0.7, 1.1), MH - MR - v)
            if MH - MR - v - hh < 0.4: hh = MH - MR - v
            x0, x1 = sorted((q * MW / 2, q * (MW / 2 + (1.5 if k % 2 else 1.15)))); A.block(x0, v, x1, v + hh, rnd(0.4, 0.55), back=-0.2, bev=0.1, rough=0.02, gap=0.02); v += hh; k += 1
    A.done()
    K.archband(brick2, MW + 2.4, MH + 1.2, 0.5, -0.2, 0.25, 0, 0, 18, rise=MR + 1.2, legs=False)
    prism(brass, K.circle(0.4, 16, 0, MH + 0.8), 0.55, 0.7)
    slab(brick2, -9, 0, -7, -6.2, 11, -1.2, 0.05); slab(brick2, 6.2, 0, -7, 9, 11, -1.2, 0.05)
    K.archband(brick2, MW + 0.3, MH + 0.1, 3, -7, -1.2, 0, 0, 18, legs=False, rise=MR + 0.1)
    slab(brick2, -4, 12, -7, 4, BH + 6, -1.5, 0.1)
    slab(stone, -7, 0, -0.1, 7, 0.04, 0.5, 0.01)
    # glowing heart, hottest at the floor
    def ember(u, v):
        n = 0.6 + 0.4 * math.sin(u * 23 + v * 9) * math.sin(v * 17 - u * 7); f = (1 - v) ** 2.2 * (1.1 - abs(u - 0.5) * 1.2) * n
        return (0.12 + 0.88 * min(1, f * 1.3), 0.01 + 0.4 * f * f, 0.01 + 0.06 * f ** 3)
    K.grid(hot, lambda u, v: ((u - 0.5) * 12.6, v * 11, -6.9), 16, 12, cfn=ember)
    for s in (-1, 1):
        K.grid(hot, lambda u, v, s=s: (s * 6.15, v * 6, -1.2 - u * 5.8), 4, 4, two=True, cfn=lambda u, v: (0.1 + 0.5 * u * (1 - v), 0.01 + 0.15 * (1 - v) * u, 0.01))
    for i in range(70):
        s = 1 if i % 2 else -1
        K.blob(hot, s * rnd(5.0, 5.9) if i < 44 else rnd(-5, 5), 0.1, rnd(-6.6, -2) if i < 44 else -6.6, rnd(0.2, 0.5), (1, 0.6, 1.2), 0.4, sub=1, col=R.choice(['#ff4010', '#ff8020', '#c03008', '#ffb040']), under=1)
    for s in (-1, 1):
        for k in range(5): rod(M('scorched', '#2a201c'), (s * 5.6, 0.3, -2.2 - k), (s * 5.3 + rnd(-.3, .3), 0.5, -3.6 - k * 0.6), 0.16, 6)
        for y in (2, 5, 8): box(iron, s * 8.2, y, 0.05, 1.6, 0.3, 0.15, 0.02)
        with at(s * 8.2, 6.5, 0.1, rx=PI / 2):
            cyl(brass, 0, 0, 0, 0.7, 0.3, n=16); K.disc(M('paint', '#a89c84'), 0, 0.31, 0, 0.56, 16); box(iron, 0.12, 0.33, -0.12, 0.06, 0.02, 0.5, 0, yaw=-0.8)
        tube(copper, K.spline([(s * 9, 4, -3), (s * 11, 4.5, -4), (s * 12, 8, -5), (s * 12, 12, -5), (s * 13.9, 13, -5)], 5), 0.35, 10)
        tube(copper, K.spline([(s * 4, 14, -3), (s * 7, 16, -2), (s * 9, 17, 2), (s * 9, 18.5, 6)], 5), 0.5, 10)
        P.gear(brass, s * 4.6, 12.9, 0.2, 1.0, 12, 0.25)
        box(iron, s * 3, 0.03, 3.2, 0.2, 0.06, 6.4, 0.01)

for s, nm in ((-1, 'oven_l'), (1, 'oven_r')):
    with K.group(nm, (s * 6, 0, OZ - 0.4)):
        with at(s * 6, 0, OZ - 0.4, s=(-s, 1, 1)):
            sp = MH - MR
            o = [(0, 0), (6, 0), (6, MH)] + [(6 - 6 * math.sin(PI / 2 * i / 12), sp + MR * math.cos(PI / 2 * i / 12)) for i in range(1, 13)]
            prism(iron, o, -0.15, 0.15)
            rust = M('iron_rust')
            for y, x0 in ((1.0, 0), (3.6, 0), (6.0, 0), (8.4, 1.6)):
                box(rust, (x0 + 6) / 2, y, 0.2, 6 - x0, 0.4, 0.12, 0.03)
                for k in range(8):
                    if x0 + 0.4 + k * 0.75 < 5.9: ball(brass, x0 + 0.4 + k * 0.75, y, 0.27, 0.1, n=6)
            for k in range(4):
                prism(hot, K.arch(0.55, 1.5, 6, 1.6, 1.2 + k * 1.2), 0.16, 0.16, col='#e05a18')
                K.archband(iron, 0.55, 1.5, 0.1, 0.15, 0.24, 1.2 + k * 1.2, 1.6, 6)
                for q in (-0.12, 0.12): box(iron, 1.2 + k * 1.2 + q, 2.3, 0.2, 0.05, 1.4, 0.05, 0)
            for k in range(3): box(rust, 1.5 + k * 1.8, 4.8, 0.18, 0.2, 2.2, 0.08, 0.02)
            with at(3.6, 7.2, 0.16, rx=PI / 2):
                K.disc(hot, 0, 0.01, 0, 0.7, 20, '#f08030'); torus(brass, 0, 0.03, 0, 0.75, 0.12, 20, 6)
                for q in range(4): box(iron, 0, 0.04, 0, 1.4, 0.04, 0.05, 0, yaw=q * PI / 4)
            box(brass, 5.5, 4.8, 0.4, 0.2, 1.4, 0.2, 0.05)

# bellows
shape = [(math.sin(a) * (0.9 if math.cos(a) > 0 else 0.9 * (1 + 0.6 * math.cos(a))), math.cos(a) * 1.2) for a in [TAU * i / 16 for i in range(16)]]
with at(BX, 0, BZ, 0.5):
    for sx in (-0.6, 0.6):
        for sz in (-0.5, 0.6): box(timber, sx, 0.3, sz, 0.15, 0.6, 0.15, 0.02)
    K.floor(plank, shape, 0.55, 0.65)
    rod(brass, (0, 0.8, -1.1), (0, 0.8, -2.6), 0.18, 8, r2=0.1)
with K.group('bellows', (BX, 0.65, BZ)):
    with at(BX, 0.65, BZ, 0.5):
        for k in range(5):
            f0, f1 = (1.0, 0.9) if k % 2 == 0 else (0.9, 1.0)
            K.loft(M('leather', '#6a4028'), [[(x * f0, k * 0.16, z * f0) for x, z in shape], [(x * f1, (k + 1) * 0.16, z * f1) for x, z in shape]], flat=True)
        K.floor(plank, shape, 0.8, 0.9); beam(timber, (0, 0.88, 1.0), (0, 1.0, 1.8), 0.12)

# ================================================================== mixing vat
VP = [(2.5, 0.2), (2.9, 0.5), (3.12, 0.9), (VR, 1.2), (VR, VH)]
lathe(plank, [(VR - 0.03, VH - 0.02), (VR - 0.25, VH), (VR - 0.3, 1.1), (2.6, 0.6), (0, 0.55)], VX, 0, VZ, 40)
lathe(timber, [(r - 0.04, h) for r, h in VP], VX, 0, VZ, 40)
for i in range(44):
    a = TAU * i / 44; g = rnd(0.65, 1.0); dh = rnd(-0.02, 0.02)
    lathe(stave, [(r, h + (dh if h == VH else 0)) for r, h in VP] + [(VR - 0.26, VH + dh + 0.01), (VR - 0.27, VH - 0.1)], VX, 0, VZ, 2, g, arc=TAU / 44 - 0.008, a0=a)
for y, r in ((0.55, 2.95), (1.0, 3.16), (1.42, VR + 0.01)):
    lathe(iron, [(r - 0.03, y - 0.08), (r + 0.04, y - 0.07), (r + 0.04, y + 0.07), (r - 0.03, y + 0.08)], VX, 0, VZ, 48)
    for i in range(22):
        a = TAU * i / 22; ball(iron, VX + math.sin(a) * (r + 0.05), y, VZ + math.cos(a) * (r + 0.05), 0.035, n=5)
for i in range(8):
    a = TAU * i / 8; box(timber, VX + math.sin(a) * 2.6, 0.2, VZ + math.cos(a) * 2.6, 0.5, 0.4, 0.5, 0.04, yaw=a)
with at(VX, 0, VZ):
    box(timber, 0, 12, 0, 28, 0.7, 0.7, 0.05)
    for s in (-1, 1): beam(timber, (s * 13.5, 9.5, 0), (s * 10.5, 12, 0), 0.4)
    cyl(iron, 0, 10.2, 0, 0.6, 1.5, n=12, bot=True); P.gear(brass, 0, 11, 0.7, 1.1, 12, 0.2); P.gear(iron, 1.65, 11.4, 0.7, 0.65, 9, 0.2)
    cyl(iron, 0, 6.4, 0, 0.16, 4, n=8)
with K.group('spoon', (VX, 1.2, VZ)):
    with at(VX, 1.2, VZ):
        cyl(iron, 0, 4.2, 0, 0.3, 1.1, n=10, bot=True); box(iron, 0.8, 4.3, 0, 2.0, 0.3, 0.4, 0.04)
        with at(1.7, -0.4, 0, rz=0.06):
            lathe(pine, [(0.16, 1.1), (0.12, 1.6), (0.13, 3.5), (0.16, 4.8)], n=12)
            with at(0, 0.6, 0, s=(1, 1.4, 0.4)): lathe(pine, [(0, -0.5), (0.3, -0.42), (0.48, -0.15), (0.5, 0.1), (0.38, 0.38), (0.15, 0.52)], n=18, sharp=80)
            torus(iron, 0, 1.7, 0, 0.14, 0.04, 10, 4)
        with at(-1.2, -0.2, 0.8):
            cyl(pine, 0, 0.8, 0, 0.1, 3.8, n=8); box(pine, 0, 0.5, 0, 0.8, 1.0, 0.12, 0.04)
        beam(iron, (0, 4.3, 0), (-1.3, 4.3, 0.87), 0.25)
with K.group('dough', (VX, 0.6, VZ)):
    dm = M('icing', '#ffffff', tag='dough', rough=0.55)
    rings = []
    for k in range(11):
        t = k / 10; r = 2.98 * (1 - t) + 0.001
        rings.append([(VX + math.sin(TAU * i / 48) * r, 1.35 + 0.3 * t + 0.1 * math.sin(TAU * i / 48 * 3 + t * 10) * (1 - t * 0.6), VZ + math.cos(TAU * i / 48) * r) for i in range(48)])
    K.loft(dm, rings)

# ================================================================== tray and gingerbread man
TD = 2.9
with K.group('tray', (0, 0, TZ)):
    with at(0, 0, TZ):
        tin = M('steel', '#6a6664', rough=0.55, scale=2, grime=0.6)
        slab(tin, -5, 0.3, -TD, 5, 0.45, TD, 0.04)
        for s in (-1, 1):
            box(tin, 0, 0.55, s * TD, 10.1, 0.3, 0.12, 0.04); box(tin, s * 5, 0.55, 0, 0.12, 0.3, TD * 2 + 0.1, 0.04)
            for q in (-1, 1):
                with at(s * 3, 0.17, q * 2, rx=PI / 2): cyl(iron, 0, -0.1, 0, 0.17, 0.2, n=10, bot=True)

GS, GH = 4.2, 0.6
with K.group('man', (0, 0.45, TZ)):
    gm = M('gingerbread', '#b87a44', scale=3, rough=0.7, wear=0)
    with at(0, 0.45, TZ, PI / 2):      # head toward -X
        with at(s=(GS, 1, GS)):
            P.pillow(gm, P.ginger_sdf, (-0.72, -1.06, 0.72, 1.06), GH, 0.022, 0.09)
        ice = M('icing'); y = GH + 0.01
        pt = lambda x, z: (x * GS, y, -z * GS)
        for s in (-1, 1):
            tube(ice, [pt(s * (0.05 + k * 0.03), 0.8 + 0.025 * math.sin(k / 4 * PI)) for k in range(5)], 0.06, 5, cap=True)
            ball(ice, *pt(s * 0.11, 0.72), 0.15, (1, 0.5, 1), 8)
            tube(ice, [pt(s * (0.17 + k * 0.04), -0.74 + 0.04 * (k % 2)) for k in range(6)], 0.06, 5, cap=True)
            tube(ice, [pt(s * (0.44 + 0.035 * (k % 2)), 0.22 + k * 0.035) for k in range(6)], 0.06, 5, cap=True)
        tube(M('icing', '#e03040'), [pt(-0.14 + 0.28 * k / 8, 0.6 - 0.06 * math.sin(PI * k / 8)) for k in range(9)], 0.08, 5, cap=True)
for k, x in enumerate(L['drops']):
    with K.group(f'drop{k}', (x, 0.45 + GH, TZ)):
        gumdrop(M('wax', '#a050e0', tag='gum', emissive='#40106a', glow=0.6, rough=0.35), x, 0.4 + GH, TZ, 0.36, n=18)

# ================================================================== stores
labels = P.painted('stores', 0.7)
for s in (-1, 1):
    with at(s * 14, 0, -16, -s * PI / 2):
        lx = lambda z: s * (z + 16)
        for i in range(4):
            cx = -6 + i * 4
            for q in (-1, 1):
                for d in (0.2, 1.3): box(timber, cx + q * 1.9, 2.5, d, 0.2, 5, 0.2, 0.02)
            for y in (0.3, 1.9, 3.5, 5):
                box(plank, cx, y, 0.75, 4, 0.12, 1.3, 0.02)
            wz = -16 + s * cx
            for row, y in enumerate((0.36, 1.96, 3.56)):
                x = cx - 1.75
                while x < cx + 1.3:
                    q = R.random()
                    if (s < 0) == (wz > -16):
                        col = R.choice(('#b8aa8c', '#a89878', '#c4b698')) if s < 0 else R.choice(('#cfc8b8', '#c0b8a8', '#d4ccbc'))
                        if q < 0.3 and x < cx + 0.6:
                            for j in range(2 + (row == 0)): C.sack(x + 0.6 + rnd(-.05, .05), y + j * 0.42, 0.8, 1.15, rnd(-.15, .15) + (PI if j % 2 else 0), col, True)
                            x += 1.25
                        else: C.sack(x + 0.45, y, 0.8 + rnd(-.1, .1), rnd(1.1, 1.35), rnd(-.5, .5), col); x += 0.92
                    elif s < 0:
                        if q < 0.25: P.crate(x + 0.5, y, 0.8, 0.95, rnd(-.1, .1)); x += 1.1
                        else: C.cask(x + 0.55, y, 0.8, 0.5, rnd(1.1, 1.3), M('wood_light', '#b08c58', tag='keg', vc=True, noEdges=True)); x += 1.15
                    else:
                        if q < 0.15 and x < cx + 0.8: P.crate(x + 0.4, y, 0.8, 0.8, rnd(-.2, .2), sy=0.6); [jar(x + 0.2 + j * 0.4, y + 0.6, 0.8, 1.3, R.choice(SPICE)) for j in range(2)]; x += 0.95
                        else: k_ = rnd(1.6, 2.8); jar(x + 0.14 * k_, y, 0.85 + rnd(-.15, .15), k_, R.choice(SPICE)); x += 0.3 * k_ + 0.08
        for wz, k in (((-12, 0), (-20, 1)) if s < 0 else ((-12, 2), (-20, 3))):
            x = lx(wz); u, v = (k % 2) * 0.5, 0.5 - (k // 2) * 0.5
            box(timber, x, 6.2, 1.3, 3.4, 1.8, 0.12, 0.03)
            K.panel(labels, x - 1.6, 5.4, x + 1.6, 7.0, 1.37, (u + 0.005, v + 0.01, u + 0.495, v + 0.49))
            for q in (-1.4, 1.4): box(timber, x + q, 5.2, 1.3, 0.15, 0.5, 0.15, 0.01)

# benches
for s in (-1, 1):
    with at(s * 8, 0, -9):
        P.table(pine, 0, 0, 0, 4, 1.6, 1.0, 0, 0.12); box(plank, 0, 0.3, 0, 3.6, 0.06, 1.2, 0.01)
        C.sack(-1.1, 0.33, 0, 0.9, 0.2, lying=True); C.basket(0.3, 0.33, 0.1, 0.35, 0.25); P.pot(1.3, 0.33, 0, 1.8, '#a0603c', 2)
        if s > 0:
            for k in range(9): gumdrop(gloss, -1.5 + (k % 5) * 0.7 + (k // 5) * 0.3, 1.0, -0.35 + (k // 5) * 0.7, 0.25, ['#a050e0', '#e04050', '#50c060', '#f0a030', '#a050e0'][k % 5], 10)
        else:
            with K.along((-1.8, 1.08, 0.3), (-0.6, 1.08, 0.5)) as l_: lathe(pine, [(0, 0), (0.03, 0.02), (0.03, 0.2), (0.08, 0.24), (0.08, l_ - 0.24), (0.03, l_ - 0.2), (0.03, l_ - 0.02), (0, l_)], n=10)
            C.basket(0.0, 1.0, 0.4, 0.25, 0.16, 'loaves'); jar(-0.1, 1.0, -0.5, 1.0, '#d8c8a0')
            K.blob(M('icing', '#f0e0c0'), -1.0, 1.02, -0.25, 0.4, (1.2, 0.4, 1), 0.15, sub=2, under=1)
            for k in range(4): bun(-0.25 + (k % 2) * 0.22, 1.0, -0.2 + (k // 2) * 0.22, 1.3)
# hanging pans
for s in (-1, 1):
    for q in (-0.4, 0.4): rod(iron, (s * 6, 6, -9 + q), (s * 10, 6, -9 + q), 0.04, 5)
    for q in range(5): rod(iron, (s * (6 + q), 6, -9.4), (s * (6 + q), 6, -8.6), 0.03, 4)
    for q in (6.2, 9.8): rod(iron, (s * q, 6, -9), (s * q, BH + 2, -9), 0.025, 3)
    for k in range(9):
        C.pan(s * (6.3 + k * 0.43), 6, -9 + (0.4 if k % 2 else -0.4), rnd(0.2, 0.34), k % 3, copper if k % 4 else iron)
# firewood and peels
C.woodpile(-12.7, 0, -31.2, 4.6, 2.2, 2.0, PI / 2, 0.22)
for k in range(3):
    with at(-10.8 + k * 0.7, 0, -29.5, rx=-0.15):
        rod(pine, (0, 0, 0), (0, 5, 0), 0.06, 6); box(pine, 0, 5.6, 0, 1.0, 1.3, 0.06, 0.02)
box(timber, -10.2, 4, -30.2, 2.4, 0.2, 0.2, 0.02)
for q in (-11.3, -9.2): box(timber, q, 2, -30.2, 0.2, 4, 0.2, 0.02)
for k in range(9):
    P.crate(10 + (k % 3) * 1.4, (k // 6) * 1.3, -30 - (k // 3 % 2) * 1.5, 1.3, rnd(-.15, .15))
for (x, z) in ((-13.2, -5.2), (-12.1, -5.1), (13.2, -5.2), (13.2, -6.4), (-4.5, -5.0), (4.5, -5.0)):
    if x > 0: C.cask(x, 0, z, 0.5, 1.2, stave)
    else: C.sack(x, 0, z, 1.3, rnd(0, 3))
# cooling racks and a ladder against the south wall
for s in (-1, 1):
    with at(s * 8.5, 0, -4.3, PI):
        shelving(4.5, 4.2, 5, 0.7, 0 if s > 0 else 2)
with at(-12.4, 0, -17.9, PI / 2, rx=-0.2):
    for q in (-0.35, 0.35): box(pine, q, 2.6, 0, 0.08, 5.2, 0.1, 0.01)
    for k in range(11): rod(pine, (-0.35, 0.4 + k * 0.45, 0), (0.35, 0.4 + k * 0.45, 0), 0.03, 5)
# giant rolling pin over the door
with at(0, 5.6, -4.3, PI, rz=PI / 2):
    lathe(pine, [(0, -3.9), (0.2, -3.8), (0.22, -3.3), (0.16, -2.7), (0.45, -2.55), (0.5, -2.4), (0.5, 2.4), (0.45, 2.55), (0.16, 2.7), (0.22, 3.3), (0.2, 3.8), (0, 3.9)], 0, 0, 0.6, 20)
for q in (-1.8, 1.8): box(iron, q, 5.6, -4.6, 0.2, 1.2, 0.7, 0.02)

K.S['cur'] = 'static'

# trees for instancing
with K.group('oak'): D.oak(0, 0, 0, 12, 5.5, '#4e6a44', 90, 0.55, lo=True)
with K.group('oak2'): D.oak(0, 0, 0, 12, 5.5, '#4e6a44', 320, 0.55)
with K.group('fir'): P.pine(0, 0, 0, 14, '#4a6a58', 7)

K.ground_shade(0, 1.5, 0.7, 0.06)
K.finish('bakery')
