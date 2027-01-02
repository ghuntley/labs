import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from city import *

k = Kit('tr-street', 81)
m = cmats()
stone = L('granite', 'plaza', tint='#7a6a64', rough=0.5)
water = T('falls')
# plaza
k.blk(m['pave'], 0, -0.3, 0, 16, 0.3, 260)
for z in range(-120, 121, 6): k.box(m['dconc'], 0, 0.004, z, 16, 0.008, 0.25)
for x in (-4, 0, 4): k.box(m['dconc'], x, 0.004, 0, 0.2, 0.008, 260)

# east side: office frontage at x = 8
for i, z in enumerate(range(-120, 120, 40)):
    cz = z + 20; h = [70, 110, 50, 90, 60, 100][i]; mat = [m['f3'], m['f1'], m['f2'], m['f3'], m['f1'], m['f4']][i]
    k.blk(mat, 24, 6, cz, 28, h, 38)
    k.blk(m['dconc'], 24, 0, cz, 26, 6, 38)
    k.box(stone, 9.6, 6.2, cz, 3.4, 1.2, 38.4, 0.05)
    k.box(m['glass'], 10.95, 2.8, cz, 0.1, 5.6, 37)
    for j in range(7):
        zz = z + 2 + j * 6
        k.blk(stone, 8.6, 0, zz, 1.2, 5.6, 1.2, bev=0.05)
        for y in (1.4, 2.8, 4.2): k.box(m['dmetal'], 8.6, y, zz, 1.24, 0.06, 1.24)
        if j < 6:
            for q in (1.5, 3, 4.5): k.box(m['dmetal'], 10.88, 2.8, zz + q, 0.1, 5.6, 0.08)
            k.box(m['dmetal'], 10.88, 3, zz + 3, 0.1, 0.1, 6)
            k.box(E('lobby', '#ffe8c0', 1.2), 9.8, 5.58, zz + 3, 0.6, 0.03, 0.6)
    for j in range(13): k.blk(m['conc'] if i % 2 else stone, 9.9, 6.8, z + 2 + j * 3, 0.5, h - 1, 0.4)

# west side: fountain wall, then road and far frontage
k.blk(m['pave'], -14, -0.3, 0, 12, 0.3, 260)
for z0, z1 in ((-60, -24), (-16, 16), (24, 60)):
    cz, l = (z0 + z1) / 2, z1 - z0
    k.blk(stone, -9.5, 0, cz, 3, 0.6, l, bev=0.04)
    k.box(T('pool'), -9.5, 0.61, cz, 2.4, 0.02, l - 0.6)
    k.blk(stone, -11.6, 0, cz, 1.2, 4.5, l, bev=0.05)
    k.blk(m['dconc'], -11.4, 4.5, cz, 1.8, 0.3, l + 0.2)
    k.grid(water, lambda u, v: (-10.95 + 0.25 * (1 - v) ** 0.5, 0.6 + v * 3.9, z0 + 0.5 + u * (l - 1)), 8, 6, uv=lambda u, v: (u * l / 4, v), flip=True)
for z in (-20, 20):
    k.cyl(stone, -6.5, 0, z, 0.3, 1.0, 12); k.cyl(m['dmetal'], -6.5, 1.0, z, 0.08, 4, 8); k.sphere(E('lobby', '#ffe8c0', 1.2), -6.5, 5.1, z, 0.3, 10, 6)
    k.blk(stone, -13, 0, z, 4, 0.5, 4); tree(k, m, -13, 0.5, z, 1.2)
for z in (-70, -45, 45, 70, -5):
    with k.at(6.9, 0, z, -PI / 2):
        k.box(m['dmetal'], 0, 0.45, 0, 2, 0.06, 0.5); k.box(m['dmetal'], 0, 0.75, -0.25, 2, 0.4, 0.05)
        for s in (-0.8, 0.8): k.blk(m['dmetal'], s, 0, 0, 0.08, 0.45, 0.45)
k.blk(m['asph'], -28, -0.4, 0, 16, 0.3, 400)
for z in range(-190, 190, 8): k.box(m['white'], -28, -0.09, z, 0.15, 0.02, 4)
k.blk(m['pave'], -40, -0.3, 0, 8, 0.3, 400)
for i, z in enumerate(range(-180, 180, 45)): tower(k, m, -60, z, 30, 38, k.rand(40, 130), 0)
for s in (-1, 1):
    for x in (-20, 20, 60): tower(k, m, x, s * 160, 34, 30, k.rand(60, 140), 0)
    k.blk(m['asph'], 0, -0.4, s * 137, 200, 0.3, 14)
k.blk(m['dconc'], 0, -1.5, 0, 1200, 1, 1200)
skyline(k, m, 0, 110, 450, 90, 50, 180, 0, skip=lambda x, z: abs(x) < 100 and abs(z) < 200)
# steps up at the north end
for i in range(8): k.blk(stone, 0, 0, 84 + i * 0.5, 16, 0.18 * (i + 1), 0.5)
k.blk(stone, 0, 0, 100, 16, 1.44, 24)
with k.group('car'): car(k, m, M('carpaint', '#3c4448', 0.3, 0.5))
k.export()
