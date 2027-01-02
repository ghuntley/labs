import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ship import *

# Cramped galley and mess: x -4.8..4.8, z -3.6..3.6. Counter on -Z, hatch on +X at z = 2.2.
k = shipkit('neb-mess', 101, clear_=0.7)
m = wornmats(k, '#56625f', '#56605a', '#44484a')
wall = SC('hull', 'mess', tint='#3f6468', macro=0.7)
P_ = k.palette('metal_painted', 'messpaint', dict(w2='#4a7074', w3='#6c6e66', red='#6a342a', ochre='#7a6a44'), grime=1.0, macro=0.9, wear=0.9)
wall2, wall3, redp, ochre = P_['w2'], P_['w3'], P_['red'], P_['ochre']
tin = L('metal_brushed', 'tin', tint='#8e908c', rough=0.42, grime=0.45)
top = L('metal_brushed', 'tabletop', tint='#6e7474', rough=0.5, grime=0.8, macro=0.9, wear=0.6)
gruel = M('gruel', '#9a9a88', 0.3)
enamel = M('enamel', '#a4aaa4', 0.35)
cloth3 = L('fabric', 'messcloth', tint='#6a5a48')
cloth4 = L('fabric', 'messcloth2', tint='#4e6a6a')
glassj = M('jar', '#6a7a60', 0.15, 0.0)
board = T('board')
lampc = E('messlamp', '#f0f4f0', 4)
lampt = E('messcool', '#c8ecf4', 4)
lampw = E('galley', '#ffc890', 3.5)
X, Z, H = 4.8, 3.6, 3.0

# ---------------------------------------------------------------- shell
k.span(m['plate'], -X, -0.1, -Z, X, 0, Z); k.span(m['dark'], -X, H, -Z, X, H + .1, Z)
k.box(m['grate'], 0, 0.004, 0, 6.2, 0.008, 3.0)
for s in (-1, 1): k.box(m['dark'], 0, 0.008, s * 1.52, 6.3, 0.016, 0.06); k.box(m['dark'], s * 3.12, 0.008, 0, 0.06, 0.016, 3.1)
for x, z, l, yaw in ((0, -Z, 9.6, 0), (0, Z, 9.6, PI), (-X, 0, 7.2, PI / 2), (X, 0, 7.2, -PI / 2)):
    with k.at(x, 0, z, yaw):
        k.box(wall, 0, H / 2, -0.05, l, H, 0.1)
        n = int(round(l / 1.2))
        for i in range(n + 1):
            xx = -l / 2 + i * l / n; k.box(m['dark'], xx, H / 2, 0.07, 0.12, H, 0.14)
            k.beam(m['dark'], (xx, H - 0.5, 0.07), (xx, H, 0.57), 0.1, 0.1)
            if i < n:
                c = xx + l / n / 2
                k.box(k.pick([wall2, wall2, wall3, m['hull']]), c, 1.45, 0.02, l / n - 0.25, 1.7, 0.04, 0.01)
                rivets(k, m['steel'], (xx + .18, 0.68, 0.04), (xx + l / n - .18, 0.68, 0.04), 0.28); rivets(k, m['steel'], (xx + .18, 2.22, 0.04), (xx + l / n - .18, 2.22, 0.04), 0.28)
                decal(k, k.any(['leak', 'rust', 'grime', 'leak']), c, 1.75, 0.04, 0.9, 1.1, flip=k.q.random() < .5)
                decal(k, k.any(['grime', 'rust']), c + k.rnd(-.1, .1), 1.0, 0.04, 0.8, 0.7, flip=k.q.random() < .5, lift=0.008)
                plate(k, m['dark'], c, 0.2, 0.1, l / n - 0.3, 0.26, 0.01)
                for j in range(2): k.cable(k.pick([m['rubber'], m['cable'], m['cable2']]), (xx, 2.85, 0.3 + j * .05), (xx + l / n, 2.85, 0.3 + j * .05), k.rand(.1, .3), 0.015, 6, 4)
        k.box(m['dark'], 0, 0.2, 0.05, l, 0.4, 0.1)
        k.box(m['dark'], 0, 2.4, 0.05, l, 0.08, 0.1)
        k.rod(m['steel'], (-l / 2, 2.62, 0.22), (l / 2, 2.62, 0.22), 0.06, 8); k.rod(m['copper'], (-l / 2, 2.48, 0.18), (l / 2, 2.48, 0.18), 0.03, 6)
        for i in range(n): flange(k, m['dark'], (-l / 2 + (i + .5) * l / n, 2.62, 0.22), (1, 0, 0), 0.06)
for i in range(8): k.box(m['dark'], -4.2 + i * 1.2, H - 0.08, 0, 0.12, 0.16, 7.2)
ceiling(k, [m['dark'], m['dark'], wall], -X, -Z, X, Z, H, cell=(1.2, 1.2), gap=0.02, stagger=0)


def porthole(x, y, z, yaw, r=0.32):
    with k.at(x, y, z, yaw, PI / 2):
        k.cyl(m['dark'], 0, 0, 0, r + 0.14, 0.06, 24); k.torus(m['steel'], 0, 0.08, 0, r + 0.03, 0.05, 24, 6)
        k.cyl(E('port', '#5a9ab8', 0.6), 0, 0.05, 0, r, 0.03, 24)
        for i in range(10): k.cyl(m['steel'], math.cos(i * TAU / 10) * (r + 0.1), 0.06, math.sin(i * TAU / 10) * (r + 0.1), 0.02, 0.03, 5)
        for o in (-0.12, 0.12): k.box(m['dark'], o, 0.1, 0, 0.02, 0.02, r * 1.9)
        k.box(m['dark'], r + 0.16, 0.08, 0, 0.1, 0.1, 0.2, 0.01); k.box(m['steel'], -r - 0.14, 0.1, 0, 0.12, 0.05, 0.06, 0.01)
    with k.at(x, y, z, yaw): decal(k, 'rust', 0, -r - 0.4, 0, 0.7, 0.6)


def bowl(x, y, z):
    o = rrect(0.2, 0.16, 0.04, 3); i_ = rrect(0.18, 0.14, 0.035, 3)
    R = lambda p, h, s=1: [(x + a * s, y + h, z - b * s) for a, b in p]
    k.loft(tin, [R(o, 0, .85), R(o, 0.06), R(i_, 0.06), R(i_, 0.01, .85)], smooth=False, caps=False)
    k.extrude(tin, [(x + a * .85, z - b * .85) for a, b in o], 0.005, y)
    k.grid(gruel, lambda u, v: (x + (u - .5) * 0.165, y + 0.045 + 0.004 * math.sin(u * 20 + v * 13), z - (v - .5) * 0.125), 6, 5)
    for i in range(8): k.sphere(gruel, x + k.rand(-.07, .07), y + 0.046, z + k.rand(-.05, .05), 0.008, 5, 3, (1, .5, 1))
    k.rod(tin, (x + 0.02, y + 0.045, z), (x + 0.14, y + 0.08, z + 0.03), 0.006, 4)


def mug(x, y, z, mat=None):
    mat = mat or k.pick([tin, enamel, enamel, redp])
    k.lathe(mat, [(0.035, 0), (0.04, 0.1), (0.036, 0.1), (0.03, 0.01), (0.001, 0.01)], x, y, z, 10)
    with k.at(x + 0.04, y + 0.05, z, k.rand(0, 3), PI / 2): k.torus(mat, 0, 0, 0, 0.025, 0.006, 8, 4)


def pot(x, y, z, r=0.2, h=0.3, lid=False, mat=None):
    mat = mat or tin
    k.lathe(mat, [(r * .9, 0), (r, 0.03), (r, h), (r + 0.015, h + 0.01), (r - 0.015, h + 0.01), (r - 0.015, h * .7)], x, y, z, 16)
    if lid: k.lathe(mat, [(r + 0.01, h + 0.01), (r * .6, h + 0.05), (0.02, h + 0.06), (0.03, h + 0.09), (0.001, h + 0.09)], x, y, z, 16)
    else: k.cyl(gruel, x, y + h * .75, z, r - 0.015, 0.01, 16)
    for s in (-1, 1): k.box(m['dark'], x + s * (r + 0.03), y + h * .8, z, 0.06, 0.02, 0.1)


def can(x, y, z, s=1):
    t = k.r.random()
    if t < 0.4: k.cyl(k.pick([tin, m['olive'], ochre, redp, enamel]), x, y, z, 0.06 * s, k.rand(.1, .2) * s, 10)
    elif t < 0.7: k.lathe(k.pick([glassj, m['copper'], enamel]), [(0.05 * s, 0), (0.06 * s, 0.12 * s), (0.025 * s, 0.18 * s), (0.025 * s, 0.24 * s), (0.001, 0.24 * s)], x, y, z, 10)
    else: k.blk(k.pick([m['olive'], m['hull'], cloth3, ochre]), x, y, z, 0.16 * s, k.rand(.1, .22) * s, 0.14 * s, bev=0.01, yaw=k.rand(-.3, .3))


def shelf(x, y, z, w, yaw=0, d=0.32, fill=True):
    with k.at(x, y, z, yaw):
        k.box(m['dark'], 0, 0, d / 2, w, 0.03, d); k.box(m['steel'], 0, 0.05, d, w, 0.015, 0.015)
        for s in (-1, 1): k.beam(m['dark'], (s * (w / 2 - .1), -0.25, 0.02), (s * (w / 2 - .1), 0, d - .03), 0.03)
        if fill:
            c = -w / 2 + 0.12
            while c < w / 2 - 0.1:
                can(c, 0.015, d / 2 + k.rand(-.04, .04), k.rand(.8, 1.3)); c += k.rand(.14, .26)


def locker(x, z, yaw, n=3):
    with k.at(x, 0, z, yaw):
        for i in range(n):
            c = (i - (n - 1) / 2) * 0.5
            k.blk(m['dark'], c, 0, 0.22, 0.5, 1.95, 0.44)
            k.box(k.pick([wall3, m['olive'], m['hull'], wall2]), c, 1.0, 0.45, 0.44, 1.8, 0.03, 0.01)
            for j in range(5): k.box(m['black'], c, 1.6 + j * 0.05, 0.467, 0.25, 0.02, 0.01)
            handle(k, m['steel'], c + 0.15, 1.05, 0.465, 0.15, 0.03, 0.009, True)
            decal(k, 'label', c, 1.4, 0.465, 0.16, 0.09, lift=0.003)
            decal(k, 'vent', c, 0.4, 0.465, 0.26)
            if k.q.random() < .5: decal(k, k.any(['note', 'tape', 's_num', 'scuff']), c - 0.05, 1.0, 0.465, 0.2, roll=k.rnd(-.2, .2))
            for y in (0.4, 1.6): k.box(m['steel'], c - 0.22, y, 0.465, 0.02, 0.08, 0.03)
        k.blk(m['dark'], 0, 1.95, 0.22, n * 0.5 + 0.04, 0.04, 0.48, bev=0.01)
        with k.detail(2):
            for i in range(n):
                c = (i - (n - 1) / 2) * 0.5
                if k.q.random() < .5: carton(k, k.any([cloth3, m['olive'], ochre]), c, 1.99, 0.22, (0.36, k.rnd(.15, .25), 0.3), k.rnd(-.1, .1))
                else: k.rbox(k.any([cloth3, cloth4]), c, 2.06, 0.22, 0.38, 0.14, 0.3, 0.04, 1)


def gauges(x, y, z, yaw=0):
    with k.at(x, y, z, yaw):
        k.box(m['dark'], 0, 0, 0.06, 0.7, 0.5, 0.12, 0.01)
        for i in range(3):
            with k.at(-0.22 + i * 0.22, 0.1, 0.12, 0, PI / 2):
                k.cyl(m['copper'], 0, 0, 0, 0.08, 0.03, 14)
            decal(k, 'gauge', -0.22 + i * 0.22, 0.1, 0.15, 0.15, roll=i * 0.7 - 0.7, lift=0.003)
        recess(k, m['steel'], 0, 0, 0.12, 0.7, 0.5, 0.025, 0.01)
        for i in range(6): k.box(k.pick([m['green'], m['warm'], m['red'], m['cyan']]), -0.25 + i * 0.1, -0.12, 0.125, 0.04, 0.03, 0.01)


# ---------------------------------------------------------------- table and stools
k.blk(top, 0, 0.71, 0, 4.4, 0.05, 1.2, bev=0.015)
k.blk(m['dark'], 0, 0.64, 0, 4.2, 0.07, 1.0)
for x in (-1.6, 0, 1.6):
    k.blk(m['dark'], x, 0, 0, 0.12, 0.66, 0.12); k.blk(m['dark'], x, 0, 0, 0.2, 0.05, 0.9)
    for s in (-1, 1):
        gusset(k, m['dark'], x, 0.64, s * 0.06, 0.25, 0.03, 0 if s > 0 else PI, True)
        gusset(k, m['dark'], x, 0.05, s * 0.06, 0.18, 0.03, 0 if s > 0 else PI)
        for q in (-1, 1): k.cyl(m['steel'], x + q * 0.06, 0.05, s * 0.38, 0.015, 0.015, 6)
# seams between the sheets of the top, and the rings and scratches years of meals leave
for x in (-1.0, 1.0): floor_decal(k, 'seam', x, 0, 1.14, 0.08, PI / 2, 0.76, lift=0.002)
for i in range(6): floor_decal(k, 'grime' if i % 2 else 'oil', -1.8 + i * 0.72, k.rnd(-.2, .2), 0.8, 0.7, yaw=k.rnd(0, 6), y=0.76, lift=0.0025)
for i in range(12): floor_decal(k, 'spill' if i % 2 else 'scuff', k.rnd(-1.9, 1.9), k.rnd(-.4, .4), k.rnd(.2, .35) if i % 2 else 0.4, yaw=k.rnd(0, 6), y=0.76, lift=0.003)
k.box(m['dark'], 0, 0.2, 0, 3.2, 0.06, 0.06)
seats = [(x, 0.95) for x in (-1.5, -0.5, 0.5, 1.5)] + [(x, -0.95) for x in (-1.5, -0.5, 0.5, 1.5)] + [(2.55, 0), (-2.55, 0)]
for i, (x, z) in enumerate(seats):
    k.cyl(m['dark'], x, 0, z, 0.05, 0.4, 8); k.cyl(m['dark'], x, 0, z, 0.18, 0.03, 12); k.cyl(tin, x, 0.38, z, 0.19, 0.03, 16); k.cyl(m['pad'], x, 0.41, z, 0.18, 0.04, 16, bev=0.01)
    if i == 9: continue
    bx, bz = (x, z * 0.4) if z else (x * 0.78, 0)
    if i != 1: bowl(bx, 0.76, bz)
    mug(bx + 0.22 if z else bx, 0.76, bz - 0.08 * (1 if z > 0 else -1) if z else 0.24)
with k.group('bowl'): bowl(0, 0, 0)
# clutter down the middle of the table
k.lathe(tin, [(0.07, 0), (0.09, 0.15), (0.05, 0.25), (0.06, 0.3), (0.05, 0.3)], 0.3, 0.76, 0, 12)
pot(-0.9, 0.76, 0, 0.13, 0.16, True)
k.lathe(glassj, [(0.04, 0), (0.045, 0.16), (0.015, 0.22), (0.015, 0.28), (0.001, 0.28)], 1.1, 0.76, 0.03, 10)
k.lathe(m['copper'], [(0.035, 0), (0.04, 0.12), (0.015, 0.18), (0.001, 0.22)], 1.22, 0.76, -0.05, 10)
for i in range(3): k.blk(tin, -0.1, 0.76 + i * 0.03, 0, 0.2, 0.028, 0.16, bev=0.008)
k.box(cloth3, -1.6, 0.765, 0.02, 0.3, 0.01, 0.2, yaw=0.3)
can(0.75, 0.76, 0, 0.7); can(-0.45, 0.76, -0.02, 0.6)

# ---------------------------------------------------------------- galley on -Z
CZ = -Z + 0.4
k.blk(m['steel'], 0.2, 0, CZ, 5.2, 0.92, 0.7, bev=0.02); k.blk(top, 0.2, 0.92, CZ, 5.3, 0.05, 0.78, bev=0.01)
for i in range(7):
    x = -2.03 + i * 0.743
    k.box(k.pick([m['hull'], wall3, m['olive']]), x, 0.45, CZ + 0.36, 0.68, 0.6, 0.03, 0.01); handle(k, tin, x, 0.68, CZ + 0.375, 0.3, 0.03, 0.01)
    k.box(m['dark'], x, 0.84, CZ + 0.36, 0.68, 0.1, 0.03)
    if i < 2: knobs(k, m['steel'], x, 0.84, CZ + 0.375, 4, 0.14)
    else: handle(k, tin, x, 0.84, CZ + 0.375, 0.16, 0.02)
    recess(k, m['dark'], x, 0.4, CZ + 0.375, 0.56, 0.4, 0.02, 0.008)
    if i in (1, 4): decal(k, 'leak', x, 0.45, CZ + 0.375, 0.5)
    elif i == 5: decal(k, 'label', x, 0.5, CZ + 0.375, 0.16, 0.1)
k.box(m['black'], 0.2, 0.06, CZ + 0.352, 5.1, 0.12, 0.01)
k.box(tin, 0.2, 1.3, -Z + 0.06, 5.3, 0.7, 0.02)
for i in range(1, 5): plate(k, m['steel'], -2.45 + i * 1.06, 1.3, -Z + 0.07, 0.03, 0.7, 0.008)
decal(k, 'soot', -1.5, 1.32, -Z + 0.07, 1.6, 0.64)
decal(k, 's_galley', -1.5, 1.95, -Z + 0.04, 0.5, 0.22)
# towel over a cupboard handle
k.grid(cloth4, lambda u, v: (0.85 + u * 0.25, 0.7 - v * 0.35, CZ + 0.42 + 0.015 * math.sin(u * 12) + v * 0.01), 8, 4, flip=True)
# hob and stock pots
k.blk(m['dark'], -1.5, 0.97, CZ, 1.5, 0.06, 0.6)
for x in (-1.85, -1.15):
    k.torus(E('hob', '#ff6020', 2), x, 1.035, CZ, 0.2, 0.02, 16, 4)
    pot(x, 1.05, CZ, 0.24, 0.36)
    k.pipe(m['copper'], [(x, 2.48, -Z + 0.18), (x, 1.75, -Z + 0.18), (x, 1.75, CZ), (x, 1.6, CZ)], 0.025, 6)
    valve(k, redp, x + 0.0, 1.95, -Z + 0.26, 0.07, 0)
k.rod(tin, (-1.15, 1.3, CZ), (-1.0, 1.7, CZ + 0.1), 0.01, 5)
# extractor hood with a work light
k.box(m['steel'], -1.5, 2.25, CZ, 1.8, 0.25, 0.8, 0.02); k.blk(m['dark'], -1.5, 2.37, CZ - 0.1, 0.6, 0.7, 0.4)
k.box(lampw, -1.5, 2.12, CZ + 0.1, 1.4, 0.02, 0.1)
for i in range(3): louvre(k, m['dark'], m['black'], -2.05 + i * 0.55, 2.25, CZ + 0.4, 0.45, 0.16, 3)
k.box(m['dark'], -1.5, 2.6, CZ - 0.1, 0.66, 0.05, 0.46)
for s in (-1, 1): k.box(m['dark'], -1.5 + s * 0.9, 2.12, CZ, 0.04, 0.06, 0.82)
# sink
with k.at(0.3, 0.97, CZ, pitch=-PI / 2): recess(k, tin, 0, 0, 0, 0.78, 0.53, 0.04, 0.02)
for s in (-1, 1): k.cyl(tin, 0.3 + s * 0.12, 0.97, CZ - 0.3, 0.02, 0.06, 8); k.box(redp if s < 0 else wall, 0.3 + s * 0.12, 1.04, CZ - 0.3, 0.07, 0.015, 0.02)
k.blk(m['black'], 0.3, 0.972, CZ, 0.7, 0.005, 0.45); k.pipe(tin, [(0.3, 0.97, CZ - 0.3), (0.3, 1.3, CZ - 0.3), (0.3, 1.3, CZ - 0.1), (0.3, 1.22, CZ - 0.1)], 0.015, 6)
# dispenser
with k.at(2.2, 0.97, CZ - 0.05):
    k.blk(m['olive'], 0, 0, 0, 0.6, 0.7, 0.45, bev=0.03); k.box(m['black'], 0, 0.2, 0.23, 0.4, 0.3, 0.02)
    for s in (-0.1, 0.1): k.cyl(tin, s, 0.28, 0.27, 0.02, 0.08, 8)
    k.box(m['green'], -0.15, 0.55, 0.23, 0.12, 0.05, 0.01); k.box(m['warm'], 0.1, 0.55, 0.23, 0.05, 0.05, 0.01)
    k.cyl(E('vat', '#c8d0a0', 0.8), 0, 0.7, 0, 0.15, 0.3, 14); k.cyl(m['dark'], 0, 1.0, 0, 0.17, 0.05, 14)
    recess(k, tin, 0, 0.2, 0.225, 0.46, 0.36, 0.03, 0.03)
    k.box(tin, 0, 0.04, 0.3, 0.4, 0.02, 0.14)
    gauge(k, m, 0.0, 0.45, 0.225, 0.045); decal(k, 'label', 0.18, 0.45, 0.225, 0.12, 0.07)
    for i, x, z, a in k.ring_of(4, 0.16, 0.7): k.rod(m['dark'], (x, 0.7, z), (x, 1.0, z), 0.01, 4)
    k.pipe(m['copper'], [(0, 1.05, 0), (0, 1.2, 0), (0, 1.2, -0.3)], 0.02, 6)
for i in range(3):
    for j in range(4 - i): k.blk(tin, 1.1 + i * 0.26, 0.97 + j * 0.035, CZ + 0.1, 0.2, 0.03, 0.16, bev=0.008)
for i in range(5): mug(-0.4 + (i % 3) * 0.12, 0.97, CZ - 0.15 + (i // 3) * 0.14)
pot(1.4, 0.97, CZ - 0.15, 0.12, 0.14, True, m['copper'])
shelf(0.6, 1.55, -Z + 0.05, 2.2); shelf(0.6, 2.0, -Z + 0.05, 2.2)
k.box(lampw, 0.6, 1.53, -Z + 0.25, 1.8, 0.015, 0.05)
# hanging pans
k.rod(m['steel'], (-2.6, 2.45, -2.5), (-0.4, 2.45, -2.5), 0.015, 6)
for x in (-2.5, -0.5): k.rod(m['dark'], (x, 2.45, -2.5), (x, H, -2.5), 0.01, 4)
for i in range(6):
    x = -2.4 + i * 0.36; l = k.rand(.1, .2)
    k.rod(m['dark'], (x, 2.45, -2.5), (x, 2.45 - l, -2.5), 0.012, 4)
    with k.at(x, 2.45 - l - 0.1, -2.5, k.rand(-.5, .5), PI / 2): k.lathe(k.pick([tin, m['copper'], m['dark']]), [(0.001, 0), (0.1, 0), (0.12, 0.05), (0.11, 0.05), (0.09, 0.01), (0.001, 0.01)], n=14)

# protein vat in the -X -Z corner
VX, VZ = -3.9, -2.7
k.lathe(m['steel'], [(0.5, 0), (0.7, 0.3), (0.7, 1.9), (0.45, 2.3), (0.1, 2.4)], VX, 0, VZ, 20)
for y in (0.5, 1.6): k.cyl(m['dark'], VX, y, VZ, 0.72, 0.08, 20, cap=False)
k.pipe(m['steel'], [(VX, 2.3, VZ), (VX, 2.75, VZ), (-1.8, 2.75, -3.2)], 0.07)
k.pipe(m['copper'], [(VX + 0.6, 0.4, VZ - 0.3), (-2.4, 0.4, VZ - 0.5)], 0.04)
with k.at(VX + 0.5, 1.1, VZ + 0.5, PI / 4, PI / 2): k.torus(m['dark'], 0, 0, 0, 0.2, 0.045, 16, 5); k.cyl(E('vat', '#c8d0a0', 0.8), 0, 0, 0, 0.18, 0.01, 16)
k.box(E('vat', '#c8d0a0', 0.8), VX + 0.71, 1.05, VZ - 0.1, 0.03, 0.8, 0.06)
valve(k, redp, VX + 0.1, 0.7, VZ + 0.78, 0.1, 0)
for a in (-0.5, 1.25, 2.2): wrap_decal(k, 'rust', VX, VZ, 0.7, 1.25, a, 0.5, 0.6)
wrap_decal(k, 's_num2', VX, VZ, 0.7, 1.78, 0.6, 0.2)
wrap_decal(k, 'hazard', VX, VZ, 0.7, 0.4, 0.8, 1.0, 0.14)
for i, x, z, a in k.ring_of(6, 0.62, cx=VX, cz=VZ): k.blk(m['dark'], x, 0, z, 0.1, 0.25, 0.1, yaw=a)
with k.detail(2):
    for i, x, z, a in k.ring_of(16, 0.72, cx=VX, cz=VZ):
        for y in (0.54, 1.64): k.rod(m['steel'], (x, y, z), (x + math.sin(a) * .02, y, z + math.cos(a) * .02), 0.015, 5)
with k.at(VX, 0, VZ, 0.0): gauge(k, m, -0.15, 1.3, 0.68, 0.08)
flange(k, m['dark'], (VX, 2.5, VZ), (0, 1, 0), 0.07)
gauges(-3.0, 1.6, -Z + 0.04)

# ---------------------------------------------------------------- +X wall: hatch, racks, notice board
hatch(k, m, X, 0, 2.2, 1.2, 2.2, -PI / 2)
caged(k, m, X - 0.05, 2.3, 1.2, -PI / 2, lampw)
for z in (-2.9, -2.1): openrack(k, m, X - 0.3, 0, z, 0.7, 2.0, 0.5, -PI / 2)
with k.at(X - 0.05, 1.5, -0.4, -PI / 2):
    k.box(m['dark'], 0, 0, 0.02, 1.9, 1.2, 0.04, 0.01); k.panel(board, 0, 0, 0.045, 1.8, 1.1)
    recess(k, m['steel'], 0, 0, 0.04, 1.9, 1.2, 0.05, 0.02)
with k.at(X - 0.55, 0, -0.4, -PI / 2):
    for i in range(3):
        plate(k, m['hull'], -0.58 + i * 0.58, 0.42, 0, 0.54, 0.62, 0.012); handle(k, tin, -0.58 + i * 0.58, 0.64, 0.012, 0.18, 0.025)
crt(k, m, X - 0.3, 1.6, 0.95, 0.5, 0.38, 0.25, -PI / 2, 0.1, cell=10)
k.blk(m['olive'], X - 0.3, 0, -0.4, 0.5, 0.8, 1.8, bev=0.02)
for i in range(6): can(X - 0.3, 0.8, -1.1 + i * 0.28, 1.2)
k.cyl(redp, X - 0.2, 0.6, 0.95, 0.08, 0.45, 10); k.cyl(m['black'], X - 0.2, 1.05, 0.95, 0.03, 0.08, 6)

# ---------------------------------------------------------------- +Z wall: portholes, lockers, bench, pipes
for x in (-1.8, 0.6): porthole(x, 1.65, Z - 0.04, PI)
locker(-3.9, Z - 0.05, PI, 3)
locker(3.0, Z - 0.05, PI, 3)
# bench under the portholes with folded blankets
k.blk(m['dark'], -0.6, 0, Z - 0.3, 3.6, 0.42, 0.45, bev=0.02); k.rbox(m['pad'], -0.6, 0.46, Z - 0.3, 3.5, 0.08, 0.42, 0.03)
with k.at(-0.6, 0, Z - 0.525, PI):
    for i in range(5):
        plate(k, wall3 if i % 2 else m['hull'], -1.4 + i * 0.7, 0.21, 0, 0.64, 0.3, 0.012); handle(k, tin, -1.4 + i * 0.7, 0.26, 0.012, 0.16, 0.02)
with k.at(-0.6, 0, Z - 0.04, PI):
    decal(k, 'note', 0.25, 1.1, 0, 0.22, roll=0.1); decal(k, 'note', -0.2, 1.05, 0, 0.2, roll=-0.12)
for i, x in enumerate((-2.0, -1.5, 0.8)): k.rbox(k.pick([cloth3, cloth4, m['cloth']]), x, 0.56 + (i % 2) * 0.0, Z - 0.3, 0.4, 0.12, 0.32, 0.03, yaw=k.rand(-.2, .2))
k.rbox(cloth4, -2.0, 0.67, Z - 0.3, 0.36, 0.1, 0.3, 0.03, yaw=0.2)
for x in (1.7, -2.9):
    k.pipe(m['steel'], [(x, 0, Z - 0.15), (x, 2.62, Z - 0.15), (x, 2.62, Z - 0.22)], 0.05)
    valve(k, k.pick([m['copper'], redp]), x, 1.3, Z - 0.26, 0.11, PI)
gauges(-0.6, 1.65, Z - 0.04, PI)
# coats on hooks
for i, x in enumerate((4.2, 4.5)):
    k.rbox(k.pick([cloth3, cloth4, m['cloth2']]), x, 1.3, Z - 0.18, 0.3, 0.9, 0.14, 0.06)
    k.rod(m['steel'], (x, 1.8, Z), (x, 1.8, Z - 0.2), 0.015, 5)
caged(k, m, -0.6, 2.2, Z - 0.05, PI, lampw, 0.8)

# ---------------------------------------------------------------- -X wall: stores
for y in (0.5, 1.05, 1.6, 2.1): shelf(-X + 0.05, y, 0.6, 2.6, PI / 2, 0.4)
for z in (-0.7, 1.9): k.blk(m['dark'], -X + 0.45, 0, z, 0.04, 2.3, 0.04)
for z in (-0.3, 0.5, 1.4): crate(k, m, -X + 0.3, 0, z, (0.7, 0.4, 0.45), PI / 2)
tank(k, m, -X + 0.4, 0, -1.3, 0.25, 1.7, m['rust']); tank(k, m, -X + 0.95, 0, -1.5, 0.2, 1.3, ochre)
crate(k, m, -4.3, 0, 2.5, (0.7, 0.6, 0.6), 0.1); crate(k, m, -4.3, 0.6, 2.5, (0.55, 0.4, 0.45), 0.3, m['dark'])
crt(k, m, 3.7, 1.7, -Z + 0.3, 0.6, 0.45, 0.25, 0, 0.1, cell=6)
rack(k, m, 3.7, 0, -Z + 0.3, 0.8, 1.2, 0.5)
caged(k, m, -X + 0.05, 2.3, -1.3, PI / 2, lampw)

# ---------------------------------------------------------------- overhead
for x in (-1.2, 1.2):
    fluoro(k, m, x, 2.45, 0, 1.6, em=lampc)
    k.box(m['dark'], x, 2.53, 0, 1.8, 0.04, 0.4)
    for s in (-0.7, 0.7): k.rod(m['dark'], (x + s, 2.53, 0), (x + s, H, 0), 0.01, 4)
fluoro(k, m, 3.6, 2.75, 0.5, 1.2, PI / 2, em=lampt); fluoro(k, m, -3.6, 2.75, 0.6, 1.2, PI / 2, em=lampt)
k.rod(m['steel'], (-X, 2.8, 1.9), (X, 2.8, 1.9), 0.13, 12); k.rod(m['rust'], (-X, 2.82, -1.7), (X, 2.82, -1.7), 0.09, 10)
k.rod(m['copper'], (-X, 2.85, -1.45), (X, 2.85, -1.45), 0.04, 6)
for x in range(-4, 5, 2): flange(k, m['dark'], (x, 2.8, 1.9), (1, 0, 0), 0.13)
bundle(k, m, [(-X, 2.9, 1.1), (-2, 2.72, 1.2), (2, 2.75, 1.0), (X, 2.9, 1.1)], 5)
bundle(k, m, [(-X, 2.9, -1.0), (-1, 2.75, -1.1), (X, 2.9, -0.9)], 4)
for i in range(6):
    x = k.rand(-4, 4); k.cable(m['rubber'], (x, 2.9, -1.7), (x + k.rand(-1, 1), 2.9, 1.9), k.rand(.1, .25), 0.012, 8, 4)
for x in range(-3, 4, 2): flange(k, m['dark'], (x, 2.82, -1.7), (1, 0, 0), 0.09)
for x in (-3.6, 3.6):
    for s in (-0.5, 0.5): k.rod(m['dark'], (x, 2.8, 0.55 + s), (x, H, 0.55 + s), 0.01, 4)

overhead(k, m, -4.4, -3.2, 4.4, 3.2, H - 0.14, 12, 0.22)

# ---------------------------------------------------------------- wear and stores on the floor
floormarks(k, 22, (-3.8, -2.5, 3.8, 2.8), 0.016, ('grime', 'scuff', 'spill', 'oil', 'grime'), (0.6, 1.6))
floor_decal(k, 'oil', -1.5, -2.6, 1.2, 0.7); floor_decal(k, 'grime', -3.3, -2.0, 1.4)
with k.detail(2, name='clutter'):
    sack(k, cloth3, -3.75, 0, 2.75, 0.26, 0.4); sack(k, m['cloth'], -3.95, 0, 2.2, 0.22, 1.3)
    jerrycan(k, wall3, 3.07, 0, -3.3, 1.5)
    bucket(k, tin, -2.7, 0, -3.3)
    carton(k, cloth3, 3.95, 0, 3.3, (0.3, 0.3, 0.3), 0.2)
    gasbottle(k, redp, m['copper'], -4.55, 0, -1.85, 0.1, 1.1)
    coil(k, m['rubber'], 4.0, 0, -2.6, 0.18)
with k.detail(2):
    for i in range(2): mug(-0.4 + i * 0.13, 0.97, CZ + 0.22, tin)
    for i in range(3): k.lathe(tin, [(0.04, 0), (0.08, 0.05), (0.075, 0.05), (0.001, 0.01)], 1.6, 0.76 + i * 0.02, 0.0, 10)
    k.box(cloth4, 0.55, 0.765, -0.12, 0.16, 0.01, 0.12, yaw=-0.4)
k.export()
