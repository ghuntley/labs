"""Loose props for act 3. Each group is one model from lib/models.js, origin at its base centre, facing +Z."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import kit as K
import parts as P
from kit import at, box, slab, cyl, ball, lathe, tube, rod, beam, prism, torus, disc, PI, TAU, R, rnd, M

K.begin(99)
gold, iron, brass = P.gold(), P.iron(), P.brass()
steel = M('steel', '#b8bcc4', rough=0.3)
silver = M('silver')
wood = M('wood_worn', '#7a5a40'); dark = M('wood_dark', '#4a3020'); light = M('wood_light', '#c09868'); rough = M('wood_rough', '#6e5c48')
china = M('ceramic', '#f4f0e8'); blue = M('ceramic', '#3a5aa8')
matte, gloss, cloth, food = P.stuff('matte'), P.stuff('gloss'), P.stuff('cloth'), P.stuff('food')
rope = M('rope')
velvet = M('velvet', '#8a1420')
ginger = M('gingerbread', '#a8602a', scale=3)
win = P.painted('window', 0.3, emit=1.4, kind='glass')


def prop(name, **kw): return K.group(name, (0, 0, 0), **kw)


def wrap(m, prof, n=32, col=None):
    """Lathe with 0..1 UVs; u=0.5 faces +Z."""
    ys = [p[1] for p in prof]; y0, y1 = min(ys), max(ys)
    def f(u, v):
        t = v * (len(prof) - 1); i = min(int(t), len(prof) - 2); k = t - i
        r = prof[i][0] + (prof[i + 1][0] - prof[i][0]) * k; y = prof[i][1] + (prof[i + 1][1] - prof[i][1]) * k; a = (u - 0.5) * TAU
        return (math.sin(a) * r, y, math.cos(a) * r)
    K.grid(m, f, n, len(prof) - 1, col)


def heart(s=1.0, n=32):
    out = []
    for i in range(n):
        t = TAU * i / n; x = 16 * math.sin(t) ** 3; y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        out.append((x / 16 * s, (y + 2) / 16 * s))
    return out


def handle(m, x, y, r, t, a0=-1.6, a1=1.6):
    tube(m, [(x + math.cos(a0 + (a1 - a0) * i / 10) * r, y + math.sin(a0 + (a1 - a0) * i / 10) * r, 0) for i in range(11)], t, 6)


# ------------------------------------------------------------------ tableware
with prop('milkjug'):
    lathe(china, [(0, 0), (0.06, 0), (0.09, 0.06), (0.095, 0.12), (0.065, 0.22), (0.07, 0.28), (0.062, 0.28), (0.058, 0.22)], n=18)
    lathe(blue, [(0.0965, 0.1), (0.0965, 0.13)], n=18); disc(M('icing'), 0, 0.25, 0, 0.062, 14)
    handle(china, 0.07, 0.16, 0.06, 0.012)
with prop('vial'):
    pink = M('candy', '#ff3a80', tag='potion', emissive='#ff2060', glow=1.2)
    with at(0, 0.075, 0):
        o = heart(0.06, 28)
        K.loft(pink, [[(x * f, y * f, z) for x, y in o][::-1] for f, z in ((0.01, -0.03), (0.6, -0.027), (0.9, -0.016), (1, 0), (0.9, 0.016), (0.6, 0.027), (0.01, 0.03))])
    cyl(M('glass'), 0, 0.1, 0, 0.014, 0.07, n=10); torus(gold, 0, 0.165, 0, 0.016, 0.005, 10, 4); cyl(light, 0, 0.17, 0, 0.011, 0.03, 0.014, 8)
    ball(gold, 0, 0.21, 0, 0.014, n=8)
with prop('teacup'):
    lathe(china, [(0, 0), (0.04, 0), (0.08, 0.014), (0.078, 0.017), (0.04, 0.008), (0, 0.008)], n=20)
    torus(blue, 0, 0.0135, 0, 0.066, 0.003, 20, 4)
    lathe(china, [(0.022, 0.008), (0.024, 0.016), (0.036, 0.03), (0.046, 0.06), (0.048, 0.085), (0.044, 0.085), (0.042, 0.06), (0.03, 0.03), (0, 0.022)], n=20)
    lathe(blue, [(0.0468, 0.066), (0.0484, 0.078)], n=20); torus(gold, 0, 0.085, 0, 0.046, 0.0022, 20, 4)
    handle(china, 0.044, 0.055, 0.02, 0.005)
with prop('teatray'):
    with at(s=(1, 1, 0.66)):
        lathe(silver, [(0, 0.01), (0.26, 0.01), (0.3, 0.04), (0.305, 0.05), (0.295, 0.05), (0.26, 0.025), (0, 0.025)], n=32)
    for s in (-1, 1):
        with at(s * 0.3, 0.045, 0, s * PI / 2): tube(silver, [(-0.06, 0, 0), (-0.05, 0.01, 0.04), (0.05, 0.01, 0.04), (0.06, 0, 0)], 0.006, 5)
    for i in range(4):
        a = PI / 4 + i * PI / 2; ball(silver, math.sin(a) * 0.22, 0.008, math.cos(a) * 0.14, 0.012, n=6)
with prop('teapot'):
    # spout toward -X, the way the pot tips
    lathe(china, [(0, 0), (0.06, 0), (0.065, 0.015), (0.1, 0.05), (0.11, 0.1), (0.095, 0.15), (0.06, 0.175), (0.062, 0.185), (0.04, 0.205), (0, 0.215)], n=22)
    lathe(blue, [(0.1115, 0.09), (0.1105, 0.115)], n=22); ball(gold, 0, 0.225, 0, 0.016, n=8); torus(gold, 0, 0.183, 0, 0.062, 0.004, 20, 4)
    tube(china, K.spline([(-0.09, 0.07, 0), (-0.14, 0.1, 0), (-0.16, 0.15, 0), (-0.19, 0.18, 0)], 4), [0.03 - 0.018 * i / 12 for i in range(13)], 8)
    handle(china, 0.1, 0.11, 0.05, 0.01)

# ------------------------------------------------------------------ street and gala
with prop('roadblock'):
    # 4 m section
    for x in (-1.5, 1.5):
        for s in (-1, 1): beam(rough, (x, 0, s * 0.45), (x, 1.25, -s * 0.1), 0.12, 0.1)
        box(rough, x, 0.45, 0, 0.08, 0.1, 0.7, 0.01)
    for y in (0.75, 1.15):
        box(M('wood_painted', '#e0d8c0'), 0, y, 0, 4, 0.26, 0.08, 0.015)
        for i in range(8):
            x = -2 + i * 0.5
            for z in (0.042, -0.042):
                with at(0, 0, z, 0 if z > 0 else PI): prism(matte, [(x, y - 0.12), (x + 0.2, y - 0.12), (x + 0.4, y + 0.12), (x + 0.2, y + 0.12)], 0, 0, '#b01c1c')
    for x in (-1.5, 1.5): P.lantern(x, 1.28, 0, 0.6, '#ff5030')
with prop('stopsign'):
    box(dark, 0, 0, 0, 3.1, 0.66, 0.06, 0.01); sg = P.painted('sign_stop', 0.7)
    K.panel(sg, -1.5, -0.28, 1.5, 0.28, 0.032)
    with at(yaw=PI): K.panel(sg, -1.5, -0.28, 1.5, 0.28, 0.032)

with prop('rope_line'):
    for z in (-3, 0, 3):
        lathe(gold, [(0.16, 0), (0.16, 0.03), (0.06, 0.08), (0.03, 0.12), (0.025, 0.9), (0.04, 0.92), (0.03, 0.95)], 0, 0, z, 10); ball(gold, 0, 0.99, z, 0.05, n=8)
    for z in (-3, 0): tube(velvet, K.sag((0, 0.92, z), (0, 0.92, z + 3), 0.3, 12), 0.025, 6)

with prop('grandstand'):
    # 12 wide, rising toward -Z
    for i in range(5):
        z = 1.6 - i * 0.8; y = 0.5 + i * 0.55
        slab(wood, -6, 0, z - 0.4, 6, y, z + 0.4, 0.02)
        box(M('wood_painted', '#2a3a7a'), 0, y + 0.42, z - 0.15, 11.8, 0.06, 0.35, 0.01)
        for k in range(7): box(dark, -5.7 + k * 1.9, y + 0.2, z - 0.15, 0.08, 0.4, 0.3, 0)
        for k in range(9):
            if R.random() < 0.75:   # seated onlookers, kept simple for the distance
                x = -5.2 + k * 1.3 + rnd(-.2, .2); c = R.choice(['#8a2a3a', '#2a5a8a', '#c8a040', '#5a8a4a', '#7a4a8a', '#d8d0c0'])
                lathe(cloth, [(0.24, 0), (0.2, 0.4), (0.22, 0.55), (0.08, 0.65)], x, y + 0.45, z - 0.15, 7, c)
                ball(matte, x, y + 1.25, z - 0.15, 0.14, n=7, col=R.choice(['#e0b090', '#c08860', '#8a5a40']))
                if R.random() < 0.5: lathe(cloth, [(0.2, 0), (0.12, 0.02), (0.1, 0.18), (0, 0.2)], x, y + 1.34, z - 0.15, 7, R.choice(['#202020', '#a02030', '#e0c060']))
    for k in range(4):
        x = -6 + k * 4; rod(gold, (x, 0, -2), (x, 6, -2), 0.07, 6); ball(gold, x, 6.05, -2, 0.12, n=6)
        if k < 3:
            P.swag(velvet, (x, 5.8, -2), (x + 4, 5.8, -2), 0.5, 0.6); P.festoon((x, 5.9, -2), (x + 4, 5.9, -2), 0.4, 8)
            P.banner(P.painted('crest', 0.9), x + 2, 5.6, -2.05, 1.2, 2.4, pole=False)
    K.panel(velvet, -6, 0, 6, 0.5, 2.01)
    for k in range(6): P.swag(M('silk', '#d8b050'), (-6 + k * 2, 0.5, 2.03), (-4 + k * 2, 0.5, 2.03), 0.15, 0.2, out=0.03)

with prop('crumbs', noshadow=True):
    for i in range(16):
        a, r = rnd(0, TAU), rnd(0, 0.45); K.blob(food, math.sin(a) * r, 0.02, math.cos(a) * r, rnd(0.02, 0.05), (1.2, 0.7, 1), 0.3, sub=1, col=R.choice(['#c89050', '#e0c080', '#a06830']), flat=True)

with prop('litter'):
    for s in (-1, 1):
        rod(dark, (s * 0.42, 0.1, -1.7), (s * 0.42, 0.1, 1.7), 0.035, 8)
        for e in (-1, 1): ball(gold, s * 0.42, 0.1, e * 1.72, 0.05, n=6)
    box(dark, 0, 0.1, 0, 0.86, 0.06, 2.1, 0.01)
    K.loft(M('silk', '#e8a0c0'), [K.rrect(0.8, 2.0, 0.1, 3, 0.12), K.rrect(0.84, 2.04, 0.12, 3, 0.17), K.rrect(0.76, 1.96, 0.1, 3, 0.22)], cap1=True)
    ball(M('silk', '#f4e8f0'), 0, 0.27, -0.8, 0.2, (1.6, 0.5, 0.9), 10)
    for s in (-1, 1):
        for e in (-1, 1): ball(gold, s * 0.42, 0.2, e * 1.0, 0.05, n=6); cyl(gold, s * 0.42, 0.0, e * 1.0, 0.04, 0.15, n=6)

with prop('balloon'):
    prof = [(1.3, 4.5), (1.8, 5.5), (2.8, 7), (3.9, 8.6), (4.7, 10.2), (5.0, 11.6), (4.9, 12.8), (4.4, 14), (3.5, 15), (2.2, 15.7), (0.9, 16), (0.01, 16.05)]
    wrap(P.painted('balloon', 0.8, kind='cloth'), prof, 32)
    lathe(M('wicker'), [(0, 0), (1.0, 0), (1.15, 1.3), (1.05, 1.3), (0.95, 0.2)], n=8); torus(dark, 0, 1.3, 0, 1.12, 0.1, 8, 4)
    for i in range(8):
        a = TAU * i / 8; rod(rope, (math.sin(a) * 1.1, 1.3, math.cos(a) * 1.1), (math.sin(a) * 1.4, 4.7, math.cos(a) * 1.4), 0.04, 3, cap=False)
    torus(iron, 0, 4.6, 0, 1.35, 0.08, 16, 4)
    lathe(K.lamp('flame', 6.0), [(0.3, 3.2), (0.4, 3.8), (0, 5)], n=8, col='#ff9030')
    for i in range(4):
        a = TAU * i / 4 + 0.4; P.sack(math.sin(a) * 1.3, 0.3, math.cos(a) * 1.3, 0.7, a)
    # searchlight under the basket
    cyl(iron, 0, -0.5, 0, 0.4, 0.5, 0.3, 10); disc(K.lamp('search', 5), 0, -0.51, 0, 0.36, 10, '#fff0d0', down=True)

# ------------------------------------------------------------------ swamp house and arrest
def wing(x, y, z, yaw, tilt=0):
    with at(x, y, z, yaw, rz=tilt):
        ball(food, 0, 0, 0, 0.025, (1.6, 1, 1), 7, '#c0501a'); rod(food, (0.03, 0, 0), (0.07, 0, 0), 0.008, 5, '#e8d8c0')


with prop('wings'):
    lathe(wood, [(0, 0), (0.2, 0), (0.25, 0.03), (0.24, 0.035), (0.2, 0.012), (0, 0.012)], n=18)
    for i in range(12):
        a = i * 2.4; r = 0.15 * (1 - i / 14); wing(math.sin(a) * r, 0.04 + i * 0.008, math.cos(a) * r, a, rnd(-.3, .3))
with prop('snack'): wing(0, 0.03, 0, 0)

with prop('net', noshadow=True):
    n = 12
    pt = lambda i, j: (lambda a, t: (math.sin(a) * (0.62 * math.cos(t * 1.45) + 0.02) * (1 + 0.08 * math.sin(i * 2.1 + j)), 1.15 * math.sin(t * 1.5) + 0.02, math.cos(a) * (0.62 * math.cos(t * 1.45) + 0.02)))(TAU * (i + 0.5 * (j % 2)) / n, j / 7)
    for j in range(7):
        for i in range(n):
            for k in ((i, i - 1) if j % 2 == 0 else (i, i + 1)):
                rod(rope, pt(i, j), pt(k, j + 1), 0.008, 3, cap=False)
    for i in range(0, n, 2): ball(iron, *pt(i, 0), 0.035, n=6)

with prop('cage'):
    for x in (-1, 1): box(iron, x, 1.2, 0, 0.1, 2.4, 0.1, 0.015)
    for y in (0.05, 0.9, 2.35): box(iron, 0, y, 0, 2.1, 0.1, 0.1, 0.015)
    for i in range(1, 8): rod(iron, (-1 + i * 0.25, 0.05, 0), (-1 + i * 0.25, 2.35, 0), 0.022, 6, cap=False)

# ------------------------------------------------------------------ prison
with prop('dynamite'):
    red = M('paint', '#b02a20', rough=0.6)
    for i, (x, y) in enumerate(((-0.1, 0.05), (0, 0.05), (0.1, 0.05), (-0.05, 0.135), (0.05, 0.135), (0, 0.22))):
        rod(red, (x, y, -0.2), (x, y, 0.2), 0.05, 10)
    for z in (-0.1, 0.1): tube(rope, [(-0.16, 0.04, z), (0, 0.28, z), (0.16, 0.04, z), (0.12, 0.0, z), (-0.12, 0.0, z)], 0.012, 4, closed=True)
    tube(matte, K.spline([(0, 0.22, 0.2), (0.03, 0.3, 0.28), (0.1, 0.32, 0.3)], 4), 0.008, 4, '#3a3028')
    ball(K.lamp('fuse', 6), 0.1, 0.32, 0.3, 0.02, n=6, col='#ffb040')
with prop('beam'):
    # unit length along X; stretched to fit
    box(rough, 0, 0.15, 0, 1, 0.28, 0.28, 0.03)
    for x in (-0.4, 0.4): box(iron, x, 0.15, 0, 0.06, 0.31, 0.31, 0.01)
    for i in range(5):
        with at(-0.3 + i * 0.15, 0.02, 0, rx=PI): cyl(iron, 0, 0, 0, 0.03, 0.12, 0, 5)

# ------------------------------------------------------------------ bakery
def labelled_sack(name, col):
    with prop(name):
        prof = [(0, 0), (0.28, 0.02), (0.36, 0.2), (0.35, 0.36), (0.33, 0.5), (0.2, 0.7), (0.07, 0.78), (0.12, 0.9), (0, 0.88)]
        with at(s=(1, 1, 0.7)):
            lathe(cloth, prof, n=20, col=col, sharp=80); torus(rope, 0, 0.78, 0, 0.08, 0.02, 10, 4)
            m = P.painted('sack_' + name[:-4], 0.9)
            for yaw in (0, PI):
                with at(yaw=yaw):
                    def f(u, v):
                        a, y = (u - 0.5) * 1.7, 0.2 + v * 0.36; r = np.interp(y, [p[1] for p in prof], [p[0] for p in prof]) + 0.006
                        return (math.sin(a) * r, y, math.cos(a) * r)
                    K.grid(m, f, 8, 6)


labelled_sack('floursack', '#c8b088'); labelled_sack('sugarsack', '#c8b088')
with prop('butterkeg'):
    P.barrel(0, 0, 0, 0.4, 1.0, M('wood_light', '#c8a060'), 16)
    lathe(food, [(0.32, 0.97), (0.3, 1.03), (0.15, 1.08), (0, 1.1)], n=14, col='#f4dc80')
    lathe(matte, [(0.405, 0.42), (0.405, 0.58)], n=16, col='#e8c040')
with prop('gumdrop'):
    gm = M('wax', '#a050e0', tag='gum', emissive='#40106a', glow=0.6, rough=0.35, scale=3)
    lathe(gm, [(0, 0), (1.4, 0), (1.5, 0.15), (1.5, 0.4), (1.3, 1.3), (0.95, 1.95), (0.5, 2.3), (0, 2.4)], n=24, sharp=70)
    for i in range(90):
        a, t = rnd(0, TAU), rnd(0.05, 0.95); y = 0.4 + t * 1.9; r = np.interp(y, [0.4, 1.3, 1.95, 2.3], [1.5, 1.3, 0.95, 0.5])
        K.bulb(matte, math.sin(a) * r, y, math.cos(a) * r, 0.04, '#e0c8ff')

# ------------------------------------------------------------------ rampage
with prop('cafetable'):
    lathe(iron, [(0.3, 0), (0.3, 0.03), (0.06, 0.1), (0.035, 0.7), (0.2, 0.74)], n=12)
    cyl(M('wood_dark', '#6a4028'), 0, 0.74, 0, 0.55, 0.04, n=24, b=0.01, bot=True)
    for e in (-1, 1):
        P.chair(iron, 0, 0, e * 1.0, PI if e > 0 else 0, M('wicker'), h=0.45)
    for x in (-0.25, 0.25):
        with at(x + 0.12, 0.785, 0.05 * (1 if x > 0 else -1), 0.3): box(silver, 0, 0, 0, 0.012, 0.005, 0.12, 0); ball(silver, 0, 0.002, 0.07, 0.015, (1, 0.3, 1.4), 6)

with prop('bigcup'):
    white = M('ceramic', '#f2ece0', scale=4)
    wrap(P.painted('cupwrap', 0.5), [(2.9, 0), (4.0, 7.0)], 40)
    disc(white, 0, 0, 0, 2.9, 24, down=True)
    lathe(white, [(3.95, 6.9), (4.25, 7.0), (4.25, 7.4), (3.9, 7.5), (3.8, 7.9), (3.6, 8.1), (2.8, 8.1), (2.7, 7.9), (0, 7.9)], n=40)
    with at(0, 7.95, 3.2): box(matte, 0, 0.16, 0, 1.2, 0.05, 0.4, 0.02, '#2a1a10')

with prop('cafe'):
    # 14 wide, 12 deep, flat roof at 9
    wall = M('plaster', '#d8c8a8'); green = M('wood_painted', '#1e5a44'); trim = M('stone_castle', '#c8bca8')
    slab(wall, -7, 0, -6, 7, 9, 6, 0.08)
    slab(trim, -7.2, 8.6, -6.2, 7.2, 9, 6.2, 0.06); slab(trim, -7.1, 0, -6.1, 7.1, 0.6, 6.1, 0.05)
    for k, (fx, fz, fw) in enumerate(((0, 6, 14), (7, 0, 12), (-7, 0, 12), (0, -6, 14))):
        with at(fx, 0, fz, k * PI / 2):
            box(green, 0, 5.4, 0.1, fw, 1.0, 0.3, 0.04); box(gold, 0, 5.95, 0.15, fw, 0.12, 0.35, 0.02); box(gold, 0, 4.85, 0.15, fw, 0.12, 0.35, 0.02)
            for i in (-1, 0, 1):
                x = i * fw / 3.2
                if i == 0 and k == 0:
                    prism(green, K.arch(2.4, 3.8, 10), 0, 0.12); prism(win, K.arch(1.8, 2.2, 10, 1.3), 0.13, 0.13, uvfit=(-0.9, 1.3, 0.9, 3.5))
                else:
                    P.window(green, x, 1.2, fw / 4.2, 3.0, 0, win, 0.25, 0.22, True, True, 'rect')
                with at(x, 4.8, 0.2, rx=0.45):
                    w = fw / 3.6; K.grid(P.painted('stripe_g', 0.9, double=True), lambda u, v, w=w: ((u - 0.5) * w, 0, v * 2.0), 1, 1, uv=(1.5, 1), flip=True)
            with at(0, 7.3, 0.1, rx=PI / 2):
                cyl(gold, 0, 0, 0, 1.25, 0.2, n=24); disc(P.painted('cafesign', 0.5, emit=0.5), 0, 0.21, 0, 1.15, 24, uvfit=True)
    for s in (-1, 1):
        for e in (-1, 1): box(trim, s * 7, 4.5, e * 6, 0.7, 9, 0.7, 0.05)
    # rooftop cradle for the cup and a hanging sign
    cyl(green, 0, 9, 2, 3.6, 0.3, n=24); torus(gold, 0, 9.3, 2, 3.6, 0.12, 24, 4)
    rod(iron, (7, 7.1, 6), (9.2, 7.1, 8.8), 0.08, 5); rod(iron, (8.3, 6.7, 7.7), (8.3, 7.1, 7.7), 0.05, 4)
    with at(8.3, 5.6, 7.7, 0.64):
        with at(rx=PI / 2):
            cyl(gold, 0, -0.1, 0, 1.2, 0.2, n=24, bot=True); sg = P.painted('cafesign', 0.5, emit=0.5)
            disc(sg, 0, 0.11, 0, 1.1, 24, uvfit=True); disc(sg, 0, -0.11, 0, 1.1, 24, uvfit=True, down=True)


def coach(name, body, trim):
    with prop(name):
        for s in (-1, 1):
            P.wheel(trim, s * 1.0, 0.75, -1.1, 0.75, 0.1, 12, tyre=iron); P.wheel(trim, s * 1.0, 0.55, 1.3, 0.55, 0.1, 10, tyre=iron)
        for z, y in ((-1.1, 0.75), (1.3, 0.55)): rod(iron, (-1, y, z), (1, y, z), 0.05, 6)
        box(dark, 0, 0.75, 0.1, 0.3, 0.15, 3, 0.02)
        rings = [K.rrect(w, d, 0.25, 3, y) for w, d, y in ((1.1, 1.3, 0.8), (1.5, 1.9, 1.1), (1.7, 2.3, 1.6), (1.7, 2.4, 2.5), (1.6, 2.3, 2.65))]
        K.loft(body, rings, cap0=True, cap1=True)
        K.loft(trim, [K.rrect(1.74, 2.36, 0.26, 3, 1.58), K.rrect(1.74, 2.38, 0.26, 3, 1.66)])
        K.loft(trim, [K.rrect(1.8, 2.5, 0.28, 3, 2.6), K.rrect(1.8, 2.5, 0.28, 3, 2.7), K.rrect(1.2, 1.8, 0.3, 3, 2.85)], cap1=True)
        lathe(trim, [(0.2, 2.85), (0.25, 3.0), (0.1, 3.05), (0, 3.25)], n=8)
        for k in range(4):
            w = 0.86 if k % 2 else 1.2
            with at(0, 0, 0, k * PI / 2):
                ww = 1.2 if k % 2 else 1.0
                prism(M('glass', '#202838', tag='coachglass', rough=0.1), K.arch(ww, 0.75, 8, 1.75, 0, 0.2), w, w)
                K.archband(trim, ww, 0.75, 0.06, w - 0.05, w + 0.03, 0, 1.75, 8, rise=0.2)
                if k % 2: prism(trim, K.star(0.16, 0.08, 8, 0, 1.3), w - 0.12, w - 0.02)
        box(dark, 0, 1.5, 1.6, 1.3, 0.12, 0.5, 0.02); box(velvet, 0, 1.6, 1.6, 1.2, 0.1, 0.45, 0.03); box(dark, 0, 1.2, 1.95, 1.2, 0.08, 0.4, 0.02)
        for s in (-1, 1): P.lantern(s * 0.95, 2.0, 1.25, 0.6); rod(dark, (s * 0.4, 0.8, 1.5), (s * 0.4, 0.9, 3.2), 0.04, 5)


coach('coach', M('paint', '#7a1a24', rough=0.35), gold)
coach('coach_gold', M('gold', tag='coachgold', rough=0.2), M('paint', '#f4f0e8', rough=0.3))

with prop('stall'):
    box(wood, 0, 0.5, 0.6, 3.2, 1.0, 0.9, 0.03); box(light, 0, 1.03, 0.6, 3.4, 0.06, 1.05, 0.02)
    for x in (-1.6, 1.6):
        box(dark, x, 1.3, 1.1, 0.1, 2.6, 0.1, 0.01); box(dark, x, 1.5, -1.1, 0.1, 3.0, 0.1, 0.01)
    st = P.painted('stripe_r', 0.9, double=True)
    K.grid(st, lambda u, v: ((u - 0.5) * 3.6, 3.05 - v * 0.5 - 0.06 * math.sin(v * PI), -1.3 + v * 2.7), 4, 4, uv=(2, 1), flip=True)
    for i in range(12):
        x = -1.8 + i * 0.3; prism(cloth, [(x, 2.56), (x + 0.3, 2.56), (x + 0.15, 2.3)], 1.39, 1.41, '#b02a2a' if i % 2 == 0 else '#f0e6d0')
    for k, c in enumerate(('#c02a20', '#e8a020', '#6aa030', '#7a3a8a')):
        x = -1.2 + k * 0.8; box(wood, x, 1.12, 0.6, 0.7, 0.12, 0.7, 0.01)
        for i in range(9): ball(food, x + (i % 3 - 1) * 0.2, 1.24 + (i == 4) * 0.12, 0.6 + (i // 3 - 1) * 0.2, 0.1, n=6, col=c)
    P.crate(-1.0, 0, -0.6, 0.8, 0.2); P.barrel(1.0, 0, -0.6, 0.4, 0.9); P.sack(0, 0, -0.6, 0.9)

with prop('crates'):
    for (x, y, z, s, a) in ((-0.6, 0, -0.5, 1.1, 0.1), (0.6, 0, -0.4, 1.0, -0.2), (-0.4, 0, 0.65, 0.9, 0.3), (-0.5, 1.1, -0.4, 0.9, 0.5), (0.6, 1.0, -0.4, 0.7, 0.1)):
        P.crate(x, y, z, s, a)
    P.barrel(0.7, 0, 0.7, 0.42, 1.05); P.sack(-0.1, 0.9, 0.6, 0.8, 1, lying=True)

with prop('float'):
    for s in (-1, 1):
        for z in (-2.4, 2.4): P.wheel(gold, s * 1.7, 0.5, z, 0.5, 0.15, 8)
    slab(wood, -1.9, 0.8, -3.4, 1.9, 1.1, 3.4, 0.04)
    skirt = M('fabric', '#c04a8a')
    for (a, b) in (((-2, 3.5), (2, 3.5)), ((2, 3.5), (2, -3.5)), ((2, -3.5), (-2, -3.5)), ((-2, -3.5), (-2, 3.5))):
        L_ = math.dist(a, b)
        with at((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2, math.atan2(-(b[1] - a[1]), b[0] - a[0])):
            P.drape(skirt, -L_ / 2, L_ / 2, 0.25, 1.15, 0, int(L_ * 3), 0.06)
            P.festoon((-L_ / 2, 1.15, 0.08), (L_ / 2, 1.15, 0.08), 0.2, int(L_ * 2.5), ('#ffc070', '#ff80c0', '#80c0ff'), 0.08)
    lathe(M('paint', '#f0e0f0'), [(1.8, 1.1), (1.8, 1.6), (1.3, 1.6), (1.3, 2.1), (0, 2.1)], n=20)
    # a giant storybook crown
    lathe(gold, [(1.0, 2.1), (1.1, 2.9), (1.0, 2.9), (0.9, 2.2)], n=20)
    ball(velvet, 0, 2.8, 0, 0.95, (1, 0.8, 1), 14)
    for i in range(8):
        a = TAU * i / 8; x, z = math.sin(a) * 1.08, math.cos(a) * 1.08
        cyl(gold, x, 2.85, z, 0.25, 1.1, 0.02, 6); ball(gloss, x, 4.0, z, 0.13, n=8, col='#f8f8ff')
        ball(gloss, math.sin(a) * 1.06, 2.5, math.cos(a) * 1.06, 0.15, n=8, col=['#e02040', '#2060e0', '#20a060'][i % 3])
    for s in (-1, 1):
        for e in (-1, 1):
            P.bouquet(s * 1.4, 1.4, e * 2.8, 0.5, n=14); rod(gold, (s * 1.8, 1.1, e * 3.3), (s * 1.8, 3.2, e * 3.3), 0.05, 6)
            prism(gold, K.star(0.35, None, 5, s * 1.8, 3.4), e * 3.3 - 0.04, e * 3.3 + 0.04)

# ------------------------------------------------------------------ siege
with prop('rose'):
    tube(matte, [(0, 0.01, -0.2), (0.01, 0.015, 0), (0, 0.04, 0.14)], 0.006, 4, '#3a6a2a')
    for s, z in ((1, -0.08), (-1, 0.0)):
        with at(0.01, 0.015, z, s * 0.9): ball(matte, 0, 0, 0.03, 0.02, (0.8, 0.15, 1.6), 6, '#3a7a2a')
    with at(0, 0.045, 0.14, rx=1.3):
        red = M('velvet', '#c0102a')
        ball(red, 0, 0.03, 0, 0.025, (1, 1.2, 1), 8)
        for k in range(3):
            for i in range(5):
                with at(0, 0.01 * (2 - k), 0, i * TAU / 5 + k, rx=0.3 + k * 0.35): ball(red, 0, 0.03, 0.015 + k * 0.006, 0.025, (1, 1.1, 0.3), 6)

with prop('arm'):
    # broken gingerbread arm lying along Z, hand toward +Z
    with at(0, 1.6, 0, s=(1, 0.8, 1)):
        tube(ginger, [(0, 0, -5.2), (0.1, 0, -2), (0, 0, 2), (0, 0, 3.6)], [1.7, 1.9, 1.95, 2.0], 16, cap=True)
        ball(ginger, 0, 0, 3.6, 2.0, n=16)
        for i in range(7):
            a = TAU * i / 7; K.blob(M('gingerbread', '#c89058', scale=2, tag='crumb'), math.sin(a) * 1.1, math.cos(a) * 1.1, -5.2, 0.8, (1, 1, 0.7), 0.4, sub=1, flat=True)
        for sy in (-1, 1):
            tube(M('icing'), [((k - 3) * 0.5, sy * math.sqrt(max(0, 3.9 - ((k - 3) * 0.5) ** 2)), 2.2 + 0.4 * (k % 2)) for k in range(7)], 0.16, 6, cap=True)

# ------------------------------------------------------------------ showdown and after
with prop('wand'):
    rod(silver, (0, 0.03, -0.3), (0, 0.03, 0.22), 0.012, 6, r2=0.008)
    ball(gold, 0, 0.03, -0.3, 0.02, n=6)
    with at(0, 0.03, 0.27, rx=-PI / 2): prism(K.lamp('wand', 4), K.star(0.075, 0.035), -0.012, 0.012, '#ffe8a0')
with prop('glasses'):
    fr = M('paint', '#c8a0e0', rough=0.3)
    for s in (-1, 1):
        o = [(s * (0.045 + 0.035 * math.cos(TAU * i / 16) * (1 + 0.3 * max(0, math.cos(TAU * i / 16) * math.sin(TAU * i / 16)))), 0.03 + 0.024 * math.sin(TAU * i / 16) + 0.01 * max(0, math.cos(TAU * i / 16)), 0.06) for i in range(16)]
        tube(fr, o, 0.005, 5, closed=True); rod(fr, (s * 0.082, 0.04, 0.06), (s * 0.08, 0.01, -0.07), 0.004, 4)
        prism(M('glass'), [(p[0], p[1]) for p in o], 0.06, 0.06)
    rod(fr, (-0.012, 0.035, 0.06), (0.012, 0.035, 0.06), 0.004, 4)
with prop('armor'):
    # an empty suit slumped on a crimson cloak
    cape = M('velvet', '#7a1020')
    K.grid(cape, lambda u, v: (lambda a, r: (math.sin(a) * r * 0.75, 0.02 + 0.05 * (1 - v) + 0.03 * math.sin(a * 7) * v, math.cos(a) * r * 0.85))(u * TAU, 0.1 + 0.9 * v), 24, 4, uv=(3, 1), two=True)
    with at(0, 0.16, 0, 0.2, rx=-PI / 2 + 0.15, s=(1.15, 1, 0.7)):
        lathe(steel, [(0.17, -0.25), (0.16, -0.12), (0.21, 0.05), (0.22, 0.15), (0.16, 0.24), (0.08, 0.27)], n=16)
        lathe(steel, [(0.17, -0.25), (0.16, -0.12), (0.21, 0.05), (0.22, 0.15), (0.16, 0.24), (0.08, 0.27)], n=16, inside=True)
        for y, r in ((-0.25, 0.17), (0.26, 0.1)): torus(gold, 0, y, 0, r, 0.012, 16, 4)
        prism(gold, K.star(0.07, 0.03, 8, 0, 0.08), 0.2, 0.235)
    for s in (-1, 1):
        with at(s * 0.36, 0.08, -0.25 + s * 0.05, s * 0.5, rz=-s * 0.5):
            for k in range(3): lathe(steel, [(0.14 - k * 0.01, -k * 0.05), (0.13 - k * 0.01, 0.05 - k * 0.05), (0.07, 0.12 - k * 0.05), (0, 0.14 - k * 0.05)] if k == 0 else [(0.15, -k * 0.05), (0.135, -k * 0.05 + 0.05)], n=12)
        with at(s * 0.42, 0.07, 0.15, s * 0.6, rx=PI / 2):
            lathe(steel, [(0.07, -0.15), (0.055, 0.05), (0.05, 0.12), (0.06, 0.16), (0, 0.24)], n=10); torus(gold, 0, -0.14, 0, 0.07, 0.01, 10, 4)
        with at(s * 0.18, 0.09, 0.5, s * 0.25, rx=PI / 2):
            lathe(steel, [(0.09, -0.2), (0.07, 0), (0.075, 0.1), (0.055, 0.25)], n=10); ball(steel, 0, 0.28, 0.04, 0.07, (1, 1, 1.6), 8); ball(gold, 0, 0, 0.07, 0.04, n=6)
    with at(0.1, 0.14, -0.55, 0.8, rz=1.2):
        lathe(steel, [(0.12, -0.12), (0.14, 0), (0.12, 0.1), (0.06, 0.16), (0, 0.17)], n=14); torus(gold, 0, -0.1, 0, 0.125, 0.012, 14, 4)
        box(matte, 0, 0.0, 0.135, 0.14, 0.02, 0.02, 0, '#101010')
        tube(cloth, K.spline([(0, 0.16, 0.05), (0, 0.26, -0.02), (0, 0.22, -0.18), (0, 0.1, -0.24)], 4), [0.02 + 0.03 * math.sin(i / 12 * PI) for i in range(13)], 6, '#c02030')
with prop('mic'):
    lathe(iron, [(0.18, 0), (0.18, 0.02), (0.04, 0.05), (0.015, 0.08)], n=14); rod(silver, (0, 0.05, 0), (0, 1.4, 0), 0.012, 6)
    with at(0, 1.42, 0, rx=0.5):
        ball(silver, 0, 0.05, 0, 0.045, (1, 1.4, 0.8), 10)
        for k in range(4): torus(iron, 0, 0.02 + k * 0.02, 0, 0.043 - abs(k - 1.5) * 0.004, 0.004, 10, 3)
with prop('confetti', noshadow=True):
    for i in range(160):
        a, r = rnd(0, TAU), 1.5 * math.sqrt(R.random()); x, z = math.sin(a) * r, math.cos(a) * r; b = rnd(0, TAU); c, s = math.cos(b) * 0.035, math.sin(b) * 0.035
        K.quad(matte, (x - c + s * 0.6, 0.005, z - s - c * 0.6), (x - c - s * 0.6, 0.005, z - s + c * 0.6), (x + c - s * 0.6, 0.005, z + s + c * 0.6), (x + c + s * 0.6, 0.005, z + s - c * 0.6), col=R.choice(['#ff4a6a', '#ffd040', '#40c0ff', '#80e060', '#c070ff', '#ffffff']))
with prop('cake'):
    top = P.cake(0, 0, 0, 1.2, 3, '#f8f0e8', '#f080a0')
    with at(0, top + 0.15, 0): prism(M('candy', '#e02040'), heart(0.14, 20), -0.03, 0.03)

# ------------------------------------------------------------------ vehicles and the mirror
with prop('mirror'):
    # oval glass centred at y=1.5
    frame_m = M('wood_dark', '#3a2a1c')
    ell = lambda rx, ry, n=40: K.circle(rx, n, 0, 1.5, ry)
    K.frame(frame_m, ell(0.8, 1.0), ell(0.6, 0.8), -0.08, 0.08, back=True)
    K.frame(gold, ell(0.66, 0.86), ell(0.6, 0.8), 0.06, 0.12)
    K.frame(gold, ell(0.82, 1.02), ell(0.77, 0.97), 0.06, 0.11)
    prism(frame_m, ell(0.62, 0.82), -0.08, -0.02)
    for i in range(20):
        a = TAU * i / 20; ball(gold, math.cos(a) * 0.715, 1.5 + math.sin(a) * 0.915, 0.09, 0.025, n=6)
    for s in (-1, 1):
        tube(gold, K.spline([(0, 2.5, 0.05), (s * 0.2, 2.62, 0.05), (s * 0.38, 2.55, 0.05), (s * 0.36, 2.45, 0.05)], 5), 0.03, 6)
        tube(gold, K.spline([(s * 0.8, 1.7, 0.03), (s * 0.95, 1.6, 0.03), (s * 0.95, 1.4, 0.03), (s * 0.8, 1.3, 0.03)], 5), 0.03, 6)
        beam(frame_m, (s * 0.45, 0.9, -0.05), (s * 0.6, 0.05, 0.15), 0.1); box(frame_m, s * 0.6, 0.05, 0, 0.14, 0.1, 0.7, 0.02)
    beam(frame_m, (0, 1.5, -0.08), (0, 0, -0.6), 0.08)
    ball(gold, 0, 2.56, 0.05, 0.08, n=8)
with prop('mirrorglass', noshadow=True):
    prism(P.painted('mirrorface', 0.2, emit=1.2, kind='glass', tag='face'), K.circle(0.61, 40, 0, 1.5, 0.81), 0.03, 0.03, uvfit=(-0.61, 0.69, 0.61, 2.31))

with prop('wagon'):
    # prison wagon: hollow box from z=-2.2 to 1.4, floor at 0.5, open at the back
    body = M('wood_dark', '#3a3430'); W2, F, T = 1.15, 0.5, 2.9
    slab(body, -W2, F - 0.12, -2.2, W2, F, 1.4, 0.02); slab(body, -W2 - 0.1, T, -2.3, W2 + 0.1, T + 0.15, 1.5, 0.04)
    slab(body, -W2, F, 1.3, W2, T, 1.4, 0.02)
    for s in (-1, 1):
        slab(body, s * W2 - 0.05, F, -2.2, s * W2 + 0.05, 1.9, 1.4, 0.02); slab(body, s * W2 - 0.05, 2.5, -2.2, s * W2 + 0.05, T, 1.4, 0.02)
        for z in (-2.15, -1.0, 0.2, 1.35): box(iron, s * W2, (F + T) / 2, z, 0.14, T - F, 0.14, 0.02)
        for k in range(11): rod(iron, (s * W2, 1.9, -2.0 + k * 0.3), (s * W2, 2.5, -2.0 + k * 0.3), 0.02, 5, cap=False)
        for y in (0.9, 1.5): box(iron, s * (W2 + 0.06), y, -0.4, 0.03, 0.1, 3.6, 0.005)
        P.wheel(dark, s * 1.3, 0.7, -1.4, 0.7, 0.12, 10, tyre=iron); P.wheel(dark, s * 1.3, 0.55, 1.0, 0.55, 0.12, 10, tyre=iron)
        rod(dark, (s * 0.45, 0.6, 1.4), (s * 0.45, 0.8, 3.6), 0.05, 5)
        box(body, s * 0.85, F + 0.4, -0.4, 0.4, 0.06, 3.2, 0.01)
    box(dark, 0, 1.5, 1.75, 1.8, 0.12, 0.6, 0.02); box(dark, 0, 0.9, 2.1, 1.8, 0.08, 0.5, 0.02)
    box(iron, 0, F - 0.06, -2.25, 2.4, 0.14, 0.14, 0.02)
    P.lantern(0, T + 0.15, 1.2, 0.8, '#ff4030')

K.finish('props')
