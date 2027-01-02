import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dress import *

k = Kit('tr-restaurant', 91); k.micro = 0.01; k.micro_min = 0.035; k.micro_max = 21
wood = L('wood_dark', 'rest', tint='#3e2418', rough=0.35, wear=0.3)
carpet = L('carpet', 'rest', tint='#2e2a26')
wall = L('wallpaper', 'rest', tint='#34443a')
cloth = L('fabric', 'linen', tint='#a8a294')
uph = L('fabric', 'uph', tint='#8a7458')
china = M('china', '#c8c6c0', 0.15)
silver = M('silver', '#c0c0c0', 0.25, 1)
gold = L('brass', 'rest', tint='#b08c48')
glass = M('wineglass', '#c8d0d0', 0.05, 0.0, alpha=0.25)
wine = M('wine', '#4a0810', 0.1)
meat = M('steak', '#3a1c10', 0.45); rare = M('rare', '#9a3030', 0.3); green = M('parsley', '#2e5a1c', 0.6)
bottle = M('bottle', '#1e3018', 0.1, 0.0)
drape_ = L('curtain', 'rest', tint='#5a2a24', double=True, sss=0.6)
leaf = T('leaf')
shade = E('shade', '#ffd8a0', 1.6); flame = E('flame', '#ffb050', 5)
H = 5
k.span(carpet, -10, -0.1, -9, 10, 0, 9); k.span(wall, -10, H, -9, 10, H + .1, 9)
for x in range(-8, 9, 4): k.box(wood, x, H - 0.2, 0, 0.4, 0.4, 18)
for z in range(-6, 7, 4): k.box(wood, 0, H - 0.2, z, 20, 0.4, 0.4)
# coffers between the beams
with k.detail(2):
    for x in (-6, -2, 2, 6):
        for z in (-4, 0, 4):
            with k.at(x, H, z, pitch=PI / 2):
                recess(k, wood, 0, 0, 0, 3.0, 3.0, 0.08, 0.05); recess(k, gold, 0, 0, 0, 2.6, 2.6, 0.03, 0.02)


def wallrun(l, windows, bare=0):
    k.box(wall, 0, H / 2, -0.05, l, H, 0.1)
    k.box(wood, 0, 0.55, 0.03, l, 1.1, 0.06); k.box(wood, 0, 1.12, 0.06, l, 0.06, 0.12); k.box(wood, 0, H - 0.5, 0.1, l, 0.2, 0.2)
    moulding(k, wood, -l / 2, l / 2, 0, 0.06, SKIRT)
    moulding(k, wood, -l / 2, l / 2, 1.05, 0.06, RAIL)
    moulding(k, wood, -l / 2, l / 2, H - 0.4, 0, [(d * 2, h * 2) for d, h in CORNICE])
    n = int(l / 3)
    for i in range(n):
        x = -l / 2 + (i + .5) * l / n
        k.box(wood, x, 0.55, 0.07, l / n - 0.5, 0.7, 0.03, 0.01)
        for q in (-1, 0, 1):
            w = (l / n - 0.6) / 3
            recess(k, wood, x + q * w, 0.58, 0.085, w - 0.1, 0.56, 0.04, 0.02)
            plate(k, wood, x + q * w, 0.58, 0.085, w - 0.3, 0.36, 0.018)
        if windows:
            recess(k, wood, x, 2.8, 0, 2.3, 3.3, 0.12, 0.14)
            k.box(wood, x, 1.24, 0.14, 2.5, 0.06, 0.28, 0.015)
            for y in (2.0, 2.7): k.box(wood, x, y, 0.04, 2.0, 0.04, 0.05)
            for q in (-0.5, 0.5): k.box(wood, x + q, 2.8, 0.04, 0.04, 3.0, 0.05)
            # pelmet over the curtains
            k.box(wood, x, 4.5, 0.2, 2.8, 0.25, 0.3, 0.02); k.box(gold, x, 4.4, 0.355, 2.8, 0.025, 0.01)
            k.panel(T('night'), x, 2.8, 0.02, 2.0, 3.0, uv=[(i * .37, 0), (i * .37 + .5, 0), (i * .37 + .5, 1), (i * .37, 1)])
            for s in (-1, 0, 1): k.box(wood, x + s, 2.8, 0.06, 0.08, 3.1, 0.1)
            for y in (1.3, 3.4, 4.3): k.box(wood, x, y, 0.06, 2.1, 0.08, 0.1)
            for s in (-1, 1):
                k.grid(drape_, lambda u, v: (x + s * (1.25 - u * 0.5), 0.1 + v * 4.4, 0.18 + 0.05 * math.sin(u * 18)), 12, 1, flip=s < 0)
        elif abs(x) < bare: pass
        else:
            recess(k, wood, x, 2.7, 0, l / n - 0.7, 2.6, 0.05, 0.025)
            recess(k, gold, x, 2.6, 0.065, 1.3, 1.6, 0.1, 0.03)
            k.box(gold, x, 2.6, 0.04, 1.3, 1.6, 0.05, 0.02); k.panel(T('art'), x, 2.6, 0.07, 1.1, 1.4, uv=[((i % 2) * .5, 0), ((i % 2) * .5 + .5, 0), ((i % 2) * .5 + .5, 1), ((i % 2) * .5, 1)])
        if i and abs(x - l / n / 2) >= bare:
            xx = x - l / n / 2; k.box(gold, xx, 2.4, 0.08, 0.08, 0.3, 0.12); k.cyl(shade, xx, 2.5, 0.2, 0.12, 0.2, 10, 0.08)
            plate(k, gold, xx, 2.4, 0.02, 0.16, 0.4, 0.02)
            if not windows:
                k.blk(wood, xx, 1.15, 0.06, 0.3, 3.25, 0.12, bev=0.015); k.blk(wood, xx, 4.2, 0.08, 0.42, 0.2, 0.18, bev=0.02)


with k.at(0, 0, -9): wallrun(20, False)
with k.at(0, 0, 9, PI): wallrun(20, True)
with k.at(-10, 0, 0, PI / 2): wallrun(18, True)
with k.at(10, 0, 0, -PI / 2): wallrun(18, False, 3.2)
for x in (-4, 4, -8, 8):
    for z in (-6, -2, 2, 6):
        if abs(x) == 4 and z in (2, -2): continue
        k.blk(wood, x * 0.75 if abs(x) == 4 else x, 0, z, 0.5, H, 0.5, bev=0.03)
        for y in (0, 1.1, H - 0.7): k.blk(wood, x * 0.75 if abs(x) == 4 else x, y, z, 0.62, 0.2, 0.62, bev=0.03)
        cx = x * 0.75 if abs(x) == 4 else x
        k.blk(wood, cx, H - 0.5, z, 0.74, 0.12, 0.74, bev=0.03); k.blk(gold, cx, 1.3, z, 0.54, 0.03, 0.54)
        for q in range(4):
            with k.at(cx, 0, z, q * PI / 2):
                recess(k, wood, 0, 2.8, 0.25, 0.36, 2.6, 0.04, 0.02); recess(k, wood, 0, 0.65, 0.25, 0.36, 0.7, 0.04, 0.02)


def wglass(x, z, full=True):
    k.lathe(glass, [(0.035, 0), (0.035, 0.005), (0.004, 0.01), (0.004, 0.09), (0.03, 0.11), (0.042, 0.15), (0.035, 0.21)], x, 0.76, z, 12)
    if full: k.lathe(wine, [(0.001, 0.1), (0.028, 0.112), (0.038, 0.145), (0.001, 0.145)], x, 0.76, z, 12)


def dish(x, z):
    k.lathe(china, [(0.07, 0), (0.09, 0.005), (0.135, 0.02), (0.13, 0.022), (0.085, 0.01), (0.001, 0.01)], x, 0.76, z, 20)


def table(hero=False):
    # draped cloth with folds
    def drape(u, v):
        a = u * TAU; f = math.sin(a * 14) * 0.025 * (1 - v)
        r = 0.7 + 0.08 * (1 - v) + f
        return (math.sin(a) * r, 0.22 + v * 0.53, math.cos(a) * r)
    k.grid(cloth, drape, 56 if hero else 28, 4 if hero else 2)
    k.lathe(cloth, [(0.7, 0.75), (0.68, 0.76), (0.001, 0.76)], n=32 if hero else 18)
    k.lathe(gold, [(0.05, 0), (0.05, 0.01), (0.012, 0.04), (0.008, 0.2)], 0, 0.76, 0.12 if hero else 0, 10)
    k.lathe(shade, [(0.075, 0), (0.07, 0.05), (0.045, 0.11)], 0, 0.93, 0.12 if hero else 0, 14)
    for s in (-1, 1):
        dish(0, s * 0.42); wglass(s * 0.2, s * 0.3); wglass(-s * 0.22, s * 0.25, False)
        for q in (-1, 1): k.box(silver, q * 0.18, 0.765, s * 0.45, 0.015, 0.005, 0.18)
        if hero:
            k.torus(gold, 0, 0.782, s * 0.42, 0.128, 0.002, 24, 3)
            k.box(silver, 0, 0.765, s * 0.25, 0.14, 0.005, 0.012)
            # bread plate
            k.lathe(china, [(0.04, 0), (0.075, 0.012), (0.072, 0.014), (0.001, 0.006)], s * 0.36, 0.76, s * 0.42, 16)
            k.sphere(M('potato', '#b08040', 0.5), s * 0.36, 0.785, s * 0.42, 0.035, 10, 6, (1.2, 0.7, 1))
    k.torus(gold, 0, 0.93, 0.12 if hero else 0, 0.075, 0.005, 14, 3)


with k.group('table'): table()
table(True)
# steak dinner on Cypher's side (-Z)
with k.at(0, 0.772, -0.42):
    k.lathe(M('jus', '#2e140a', 0.08), [(0.085, 0), (0.06, 0.002), (0.001, 0.003)], n=20)
    def steak(u, v):
        a = u * TAU; t = v
        r = (0.05 + 0.008 * math.sin(a * 3)) * (1 - max(0, t - .7) * 3.3)
        return (-0.02 + math.cos(a) * r * 1.2, 0.045 * min(1, t * 1.4) + 0.003 * math.sin(a * 9 + t * 7), -math.sin(a) * r * 0.8)
    k.grid(meat, steak, 24, 6)
    for i in range(4): k.box(M('char', '#140a06', 0.7), -0.045 + i * 0.016, 0.047, 0, 0.004, 0.003, 0.05, yaw=0.5)
    for i in range(3):
        with k.at(0.05 + i * 0.014, 0.014, -0.02 + 0.015 * i, 0.3 + i * 0.25, 0, 1.2):
            k.sphere(meat, 0, 0, 0, 0.03, 10, 6, (0.25, 0.7, 1)); k.sphere(rare, 0, 0, 0, 0.026, 10, 6, (0.3, 0.6, 0.95))
    for i in range(16):
        a = 2 + i * 0.2; k.rock(green, math.cos(a) * 0.07, 0.008, math.sin(a) * 0.07, 0.008, (1.3, .5, 1), 1)
    for i in range(3): k.sphere(M('potato', '#b08040', 0.5), -0.06 + i * 0.02, 0.012, -0.06 + (i % 2) * 0.01, 0.014, 8, 5)
k.lathe(bottle, [(0.035, 0), (0.037, 0.2), (0.014, 0.26), (0.014, 0.32), (0.001, 0.32)], -0.3, 0.76, 0.0, 12)
for s in (-1, 1): k.cyl(silver, 0.3, 0.76, s * 0.05, 0.015, 0.07, 8, 0.012)
k.cyl(cloth, -0.3, 0.81, 0.0, 0.0375, 0.09, 12, cap=False); k.cyl(wine, -0.3, 1.03, 0.0, 0.0155, 0.055, 10)
floor_decal(k, 'wine', -0.27, -0.2, 0.12, yaw=0.6, y=0.76, lift=0.002)
floor_decal(k, 'wine', 0.26, -0.36, 0.1, yaw=2.0, y=0.76, lift=0.002)
floor_decal(k, 'menu', 0.47, -0.05, 0.22, yaw=1.5, y=0.76, lift=0.003)
floor_decal(k, 'rug', 0, 0, 4.2, 4.2)

with k.group('chair'):
    k.rbox(uph, 0, 0.41, 0, 0.5, 0.1, 0.5, 0.03, 2)
    k.rbox(uph, 0, 0.72, -0.24, 0.48, 0.62, 0.08, 0.035, 2, pitch=-0.1)
    k.box(wood, 0, 0.35, 0, 0.48, 0.04, 0.48)
    for sx in (-1, 1):
        for sz in (-1, 1): k.rod(wood, (sx * .21, 0, sz * .21), (sx * .21, 0.38, sz * .21), 0.018, 6, 0.025)
        k.box(wood, sx * .21, 0.15, 0, 0.02, 0.025, 0.42)
    k.box(wood, 0, 1.03, -0.275, 0.5, 0.04, 0.07, 0.01)
# harp
with k.at(-6.3, 0, 5.4, 2.4):
    k.blk(gold, 0, 0, 0, 0.3, 0.15, 0.5)
    k.rod(gold, (0, 0.1, 0.25), (0, 1.8, 0.3), 0.035, 8)
    k.beam(wood, (0, 0.15, 0.2), (0, 1.3, -0.55), 0.08, 0.14)
    k.spline(gold, [(0, 1.8, 0.3), (0, 1.6, 0.0), (0, 1.35, -0.3), (0, 1.3, -0.55)], 0.04, 6, 6)
    nk = catmull([(0, 1.8, 0.3), (0, 1.6, 0.0), (0, 1.35, -0.3), (0, 1.3, -0.55)], 6)
    for p in nk[2:-1]:
        y = 0.15 + max(0, (0.2 - p.z) / 0.75) * 1.15
        if y > p.y - 0.05: continue
        k.rod(silver, (0, y, p.z), p, 0.003, 3, cap=False)
# bar
with k.at(8.8, 0, 0, -PI / 2):
    k.blk(wood, 0, 0, 0.6, 6, 1.1, 0.6, bev=0.03); k.blk(L('marble_dark', 'rest', tint='#2a2a28'), 0, 1.1, 0.6, 6.2, 0.06, 0.75)
    for y in (1.5, 2.0, 2.5):
        k.box(wood, 0, y, -1.0, 6, 0.04, 0.3); k.box(shade, 0, y - 0.03, -1.0, 5.8, 0.01, 0.05)
        for i in range(24): k.lathe(k.pick([bottle, wine, gold]), [(0.04, 0), (0.04, 0.2), (0.015, 0.26), (0.015, 0.32)], -2.8 + i * 0.24, y + 0.02, -1.0, 6)
    for i in range(6):
        recess(k, wood, -2.5 + i, 0.6, 0.9, 0.86, 0.7, 0.05, 0.025); plate(k, wood, -2.5 + i, 0.6, 0.9, 0.6, 0.44, 0.02)
    k.rod(gold, (-3, 0.2, 1.08), (3, 0.2, 1.08), 0.025, 8)
    for i in range(5): k.rod(gold, (-2.8 + i * 1.4, 0.2, 0.9), (-2.8 + i * 1.4, 0.2, 1.08), 0.015, 5)
    for x in (-3.05, -1.0, 1.0, 3.05): k.blk(wood, x, 1.1, -1.0, 0.1, 2.0, 0.34, bev=0.015)
    k.box(wood, 0, 3.15, -0.98, 6.4, 0.2, 0.42, 0.02); moulding(k, wood, -3.2, 3.2, 3.25, -0.9, CORNICE)
    for i in range(5):
        x = -2.4 + i * 1.2
        k.lathe(gold, [(0.2, 0), (0.2, 0.02), (0.04, 0.06), (0.03, 0.7), (0.001, 0.7)], x, 0, 1.45, 10)
        k.torus(gold, x, 0.3, 1.45, 0.17, 0.012, 14, 4)
        k.lathe(L('leather_red', 'stool', tint='#4a1a16'), [(0.001, 0), (0.19, 0), (0.2, 0.04), (0.17, 0.08), (0.001, 0.085)], x, 0.7, 1.45, 14)
    with k.detail(2), k.at(0, 0.4, 0):
        for i in range(6): wglass(-2.2 + i * 0.85 + k.rnd(-.1, .1), 0.55 + k.rnd(-.1, .1), i % 2 == 0)
        for x in (-1.3, 1.6): k.lathe(bottle, [(0.035, 0), (0.037, 0.2), (0.014, 0.26), (0.014, 0.32), (0.001, 0.32)], x, 0.76, 0.45, 10)
# chandeliers and greenery
for x, z in ((-5, 0), (5, 0), (0, 5), (0, -5)):
    k.rod(gold, (x, H, z), (x, 3.9, z), 0.015, 5); k.torus(gold, x, 3.8, z, 0.5, 0.02, 20, 4); k.torus(gold, x, 4.05, z, 0.28, 0.015, 14, 4)
    for i, cx, cz, a in k.ring_of(8, 0.5, cx=x, cz=z):
        k.cyl(gold, cx, 3.79, cz, 0.035, 0.015, 8)
        k.cyl(china, cx, 3.8, cz, 0.015, 0.1, 5); k.sphere(flame, cx, 3.93, cz, 0.02, 6, 4, (1, 1.5, 1)); k.rod(gold, (x, 3.9, z), (cx, 3.8, cz), 0.008, 3)
    k.lathe(gold, [(0.001, -0.3), (0.05, -0.2), (0.03, -0.1), (0.08, 0), (0.03, 0.1), (0.001, 0.3)], x, 3.9, z, 10)
for x, z in ((-9.2, -8.2), (9.2, -8.2), (9.2, 8.2), (-9.2, 8.2), (3.5, 8.3), (-3.5, -8.3)):
    k.lathe(wood, [(0.2, 0), (0.3, 0.5), (0.32, 0.55), (0.28, 0.55), (0.001, 0.5)], x, 0, z, 12)
    k.torus(gold, x, 0.45, z, 0.292, 0.012, 12, 3)
    leafspray(k, leaf, x, 0.5, z, 14, 1.3, 0.1, 1.5, 0.8, 6)


def sideboard(x, z, yaw, w=1.8):
    with k.at(x, 0, z, yaw):
        k.blk(wood, 0, 0.1, 0.25, w, 0.8, 0.5, bev=0.015); k.blk(L('marble_dark', 'rest'), 0, 0.9, 0.26, w + 0.06, 0.04, 0.55, bev=0.01)
        for s in (-1, 1):
            for q in (0.05, 0.45): k.blk(wood, s * (w / 2 - 0.05), 0, q, 0.06, 0.1, 0.06)
        for i in range(3):
            c = (i - 1) * w / 3; recess(k, wood, c, 0.5, 0.5, w / 3 - 0.1, 0.64, 0.04, 0.02); bolt(k, gold, c + w / 3 * 0.3, 0.55, 0.5, 0.02)
        for i in range(6): k.cyl(china, -0.5, 0.94 + i * 0.018, 0.25, 0.12, 0.014, 14)
        for i in range(3): k.lathe(bottle, [(0.035, 0), (0.037, 0.2), (0.014, 0.26), (0.014, 0.32), (0.001, 0.32)], 0.3 + i * 0.12, 0.94, 0.2 + (i % 2) * 0.1, 10)
        k.lathe(gold, [(0.05, 0), (0.08, 0.1), (0.04, 0.22), (0.06, 0.28)], -0.05, 0.94, 0.22, 10)
        leafspray(k, leaf, -0.05, 1.2, 0.22, 8, 0.4, 0.04, 1.3, 0.6, 4)


with k.detail(1, name='clutter'):
    sideboard(-6.67, -8.9, 0); sideboard(6.67, -8.9, 0); sideboard(9.9, 6.0, -PI / 2)
# a waiter's trolley and a wine stand near the bar
with k.detail(2, name='clutter'):
    with k.at(7.6, 0, -4.6, 0.3):
        for y in (0.25, 0.8): k.blk(wood, 0, y, 0, 0.8, 0.03, 0.5, bev=0.008)
        for s in (-1, 1):
            for q in (-1, 1): k.rod(gold, (s * .38, 0.08, q * .23), (s * .38, 0.95, q * .23), 0.012, 5); k.rod(wood, (s * .36, 0.05, q * .23), (s * .4, 0.05, q * .23), 0.05, 8)
        k.rod(gold, (-0.38, 0.95, -0.23), (-0.38, 0.95, 0.23), 0.012, 5)
        for i in range(4): k.lathe(bottle, [(0.035, 0), (0.037, 0.2), (0.014, 0.26), (0.014, 0.32), (0.001, 0.32)], -0.2 + i * 0.13, 0.83, (i % 2) * 0.12 - 0.06, 8)
        k.lathe(silver, [(0.16, 0), (0.14, 0.08), (0.08, 0.14), (0.001, 0.16)], 0, 0.28, 0, 14)
    for x, z in ((4.5, 1.9), (-4.5, -4.6), (-5, 1.6)):
        k.lathe(silver, [(0.1, 0), (0.13, 0.22), (0.12, 0.22), (0.001, 0.15)], x, 0.6, z, 12)
        for i, a, b, _ in k.ring_of(3, 0.15, cx=x, cz=z): k.rod(gold, (a, 0, b), (x + (a - x) * .6, 0.62, z + (b - z) * .6), 0.01, 4)
        with k.at(x, 0.7, z, roll=0.3): k.lathe(bottle, [(0.035, 0), (0.037, 0.2), (0.014, 0.26), (0.014, 0.32), (0.001, 0.32)], n=8)
for x, z in ((-7, -6.5), (0, 6.5), (1.5, -6.5), (-7.5, -1.5), (4.5, 3), (-4.5, -3.5)): floor_decal(k, 'rug', x, z, 3.4, 3.4, PI / 2 if abs(x) == 4.5 else 0)
for i in range(10): floor_decal(k, 'edge', -9 + i * 2, -8.65, 2, 0.5, 0)
k.export()
