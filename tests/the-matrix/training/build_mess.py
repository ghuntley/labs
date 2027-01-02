import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ship import *

k = Kit('neb-mess', 101)
m = mats()
wall = L('metal_painted', 'mess', tint='#3e6a70', grime=0.7)
wall2 = L('metal_painted', 'mess2', tint='#4e7a78', grime=0.8)
tin = M('tin', '#8a9094', 0.35, 0.8)
gruel = M('gruel', '#a8a894', 0.25)
X, Z, H = 6, 4.5, 3.2
k.span(m['plate'], -X, -0.1, -Z, X, 0, Z); k.span(wall, -X, H, -Z, X, H + .1, Z)
for x, z, l, yaw in ((0, -Z, 12, 0), (0, Z, 12, PI), (-X, 0, 9, PI / 2), (X, 0, 9, -PI / 2)):
    with k.at(x, 0, z, yaw):
        k.box(wall, 0, H / 2, -0.05, l, H, 0.1)
        n = int(l / 1.5)
        for i in range(n + 1):
            xx = -l / 2 + i * l / n; k.box(m['dark'], xx, H / 2, 0.07, 0.14, H, 0.14)
            k.beam(m['dark'], (xx, H - 0.6, 0.07), (xx, H, 0.67), 0.12, 0.12)
            if i < n:
                k.box(k.pick([wall2, wall2, m['hull']]), xx + l / n / 2, 1.4, 0.02, l / n - 0.35, 1.6, 0.04, 0.01)
                rivets(k, m['steel'], (xx + .25, 0.68, 0.04), (xx + l / n - .25, 0.68, 0.04), 0.3); rivets(k, m['steel'], (xx + .25, 2.12, 0.04), (xx + l / n - .25, 2.12, 0.04), 0.3)
                k.cable(k.pick([m['rubber'], m['cable']]), (xx, 2.95, 0.35), (xx + l / n, 2.95, 0.35), k.rand(.1, .35), 0.018, 6, 4)
        k.box(m['dark'], 0, 0.2, 0.05, l, 0.4, 0.1)
        k.rod(m['steel'], (-l / 2, 2.75, 0.25), (l / 2, 2.75, 0.25), 0.07, 8); k.rod(m['copper'], (-l / 2, 2.55, 0.2), (l / 2, 2.55, 0.2), 0.035, 6)
for i in range(8): k.box(m['dark'], -5.25 + i * 1.5, H - 0.1, 0, 0.14, 0.2, 9)
# portholes
for x in (-3.75, -0.75, 2.25):
    with k.at(x, 1.7, Z - 0.05, PI, PI / 2):
        k.torus(m['steel'], 0, 0.05, 0, 0.4, 0.07, 20, 6); k.cyl(E('port', '#80c0d8', 0.7), 0, 0, 0, 0.38, 0.03, 20)
        for i in range(8): k.sphere(m['dark'], math.cos(i * TAU / 8) * 0.5, 0.03, math.sin(i * TAU / 8) * 0.5, 0.03, 5, 3)
# table and stools
k.blk(tin, 0, 0.71, 0, 4.4, 0.05, 1.2, bev=0.015)
for x in (-1.6, 0, 1.6): k.blk(m['dark'], x, 0, 0, 0.12, 0.71, 0.12); k.blk(m['dark'], x, 0, 0, 0.2, 0.05, 0.9)
seats = [(x, 0.95) for x in (-1.5, -0.5, 0.5, 1.5)] + [(x, -0.95) for x in (-1.5, -0.5, 0.5, 1.5)] + [(2.55, 0), (-2.55, 0)]


def bowl(x, y, z):
    o = rrect(0.2, 0.16, 0.04, 3); i_ = rrect(0.18, 0.14, 0.035, 3)
    R = lambda p, h, s=1: [(x + a * s, y + h, z - b * s) for a, b in p]
    k.loft(tin, [R(o, 0, .85), R(o, 0.06), R(i_, 0.06), R(i_, 0.01, .85)], smooth=False, caps=False)
    k.extrude(tin, [(x + a * .85, z - b * .85) for a, b in o], 0.005, y)
    k.grid(gruel, lambda u, v: (x + (u - .5) * 0.165, y + 0.045 + 0.004 * math.sin(u * 20 + v * 13), z - (v - .5) * 0.125), 6, 5)
    for i in range(8): k.sphere(gruel, x + k.rand(-.07, .07), y + 0.046, z + k.rand(-.05, .05), 0.008, 5, 3, (1, .5, 1))
    k.rod(tin, (x + 0.02, y + 0.045, z), (x + 0.14, y + 0.08, z + 0.03), 0.006, 4)


for i, (x, z) in enumerate(seats):
    k.cyl(m['dark'], x, 0, z, 0.05, 0.4, 8); k.cyl(m['dark'], x, 0, z, 0.18, 0.03, 12); k.cyl(tin, x, 0.4, z, 0.19, 0.05, 16, bev=0.01)
    if i == 9: continue
    bx, bz = (x, z * 0.4) if z else (x * 0.78, 0)
    if i != 1: bowl(bx, 0.76, bz)
    k.lathe(tin, [(0.035, 0), (0.04, 0.1), (0.036, 0.1), (0.03, 0.01)], bx + 0.2 if z else bx, 0.76, bz - 0.05 if z else 0.22, 10)
with k.group('bowl'): bowl(0, 0, 0)
k.lathe(tin, [(0.07, 0), (0.09, 0.15), (0.05, 0.25), (0.06, 0.3)], 0.3, 0.76, 0, 12)
# galley counter
k.blk(m['steel'], 0, 0, -4.1, 6, 0.95, 0.8, bev=0.02); k.blk(tin, 0, 0.95, -4.1, 6.1, 0.05, 0.85)
for i in range(6): k.box(m['hull'], -2.5 + i, 0.5, -3.69, 0.9, 0.7, 0.03, 0.01); k.box(tin, -2.5 + i, 0.75, -3.66, 0.3, 0.03, 0.03)
for x in (-2, -1.2):
    k.lathe(tin, [(0.25, 0), (0.28, 0.05), (0.28, 0.4), (0.3, 0.42), (0.26, 0.42), (0.26, 0.3)], x, 1.0, -4.1, 16); k.cyl(gruel, x, 1.3, -4.1, 0.26, 0.02, 16)
    k.pipe(m['copper'], [(x, 2.55, -4.3), (x, 1.8, -4.3), (x, 1.8, -4.1), (x, 1.6, -4.1)], 0.03, 6)
for i in range(8): k.cyl(tin, 0.5 + (i % 4) * 0.25, 1.0 + (i // 4) * 0.0, -4.2 + (i // 4) * 0.25, 0.1, 0.05 + (i % 3) * 0.06, 10)
k.box(m['dark'], 1, 1.8, -4.3, 3.5, 0.04, 0.35)
for i in range(12): k.cyl(k.pick([tin, m['olive'], m['copper']]), -0.6 + i * 0.29, 1.82, -4.3, 0.08, k.rand(.15, .3), 8)
k.box(m['dark'], 0, 2.3, -4.0, 6, 0.3, 1.0)
# protein vat
k.lathe(m['steel'], [(0.6, 0), (0.8, 0.3), (0.8, 2.0), (0.5, 2.4), (0.1, 2.5)], -5.0, 0, -3.5, 20)
for y in (0.6, 1.6): k.cyl(m['dark'], -5.0, y, -3.5, 0.82, 0.08, 20, cap=False)
k.pipe(m['steel'], [(-5, 2.4, -3.5), (-5, 2.9, -3.5), (-2, 2.9, -4.2)], 0.08)
with k.at(-4.45, 1.2, -2.95, PI / 4, PI / 2): k.torus(m['dark'], 0, 0, 0, 0.18, 0.04, 14, 5); k.cyl(E('vat', '#c8d0a0', 0.8), 0, 0, 0, 0.16, 0.01, 14)
hatch(k, m, X, 0, 3, 1.2, 2.2, -PI / 2)
for z in (-3, -2, -1): rack(k, m, 5.65, 0, z, 0.9, 2.0, 0.5, -PI / 2)
for z in (0.5, 1.5, 2.5, 3.5): crate(k, m, -5.5, 0, z, (0.8, 0.7, 0.7), PI / 2); crate(k, m, -5.5, 0.7, z, (0.6, 0.5, 0.6), 1.4, m['dark']) if z > 2 else None
for x in (-1.2, 1.2):
    fluoro(k, m, x, 2.5, 0, 1.6)
    for s in (-0.7, 0.7): k.rod(m['dark'], (x + s, 2.55, 0), (x + s, H, 0), 0.01, 4)
# overhead ducting and clutter
k.rod(m['steel'], (-X, 2.95, 2.2), (X, 2.95, 2.2), 0.16, 12); k.rod(m['rust'], (-X, 3.0, -2.2), (X, 3.0, -2.2), 0.1, 10)
for x in range(-5, 6, 2): flange(k, m['dark'], (x, 2.95, 2.2), (1, 0, 0), 0.16)
bundle(k, m, [(-X, 3.1, 1.2), (-2, 2.85, 1.3), (2, 2.9, 1.1), (X, 3.1, 1.2)], 5)
for x in (-2.25, 0.75, 3.75):
    k.pipe(m['steel'], [(x, 0, Z - 0.2), (x, 2.75, Z - 0.2)], 0.06); valve(k, m['copper'], x, 1.3, Z - 0.32, 0.12, PI)
for x in (-5.2, 4.4): tank(k, m, x, 0, -1.2 if x < 0 else 4.1, 0.25, 1.6, m['rust'])
crt(k, m, 3.9, 1.7, -4.3, 0.6, 0.45, 0.2, 0, 0, cell=10)
for i in range(6): k.rod(tin, (-2.6 + i * 0.12, 1.6, -4.35), (-2.6 + i * 0.12, 1.9 + (i % 2) * .1, -4.35), 0.01, 4); k.sphere(tin, -2.6 + i * 0.12, 1.58, -4.35, 0.04, 6, 4, (1, 1, .5))
k.box(m['dark'], -2.3, 2.0, -4.4, 0.9, 0.04, 0.08)
k.export()
