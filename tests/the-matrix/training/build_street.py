import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from city import *

k = Kit('tr-street', 81); k.micro = 0.015; k.micro_min = 0.08; k.micro_max = 8
keep_spots(k, 2.0)
m = cmats()
m['leaf'] = L('foliage', 'plaza', tint='#343c30', sss=0.25)
m['pave'] = L('pavement', 'far', tint='#625e5b')
stone = L('granite', 'plaza', tint='#5e5a58', rough=0.5, wear=0.3)
leaf = T('leaf')
soil = L('dirt', 'bed', tint='#3a3028')
NEAR = lambda z: -75 < z < 50
floor = L('pavement', 'plaza', tint='#4e4b4a', rough=0.65, scale=1.0)
water = T('falls')
# plaza
k.blk(floor, 0, -0.3, 0, 16, 0.3, 260)
for z in range(-120, 121, 12): k.box(stone, 0, 0.004, z, 16, 0.008, 0.4)
for x in (-7.2, 7.2): k.box(stone, x, 0.004, 0, 0.5, 0.008, 260)
k.blk(floor, 9.6, -0.3, 0, 3.2, 0.3, 260)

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
        if NEAR(zz):
            # plinth, capital and a sunk panel on each pier
            k.blk(m['dconc'], 8.6, 0, zz, 1.36, 0.4, 1.36, bev=0.03); k.blk(stone, 8.6, 5.3, zz, 1.4, 0.3, 1.4, bev=0.03)
            with k.at(8.0, 0, zz, -PI / 2):
                recess(k, stone, 0, 3.5, 0, 0.9, 1.1, 0.08, 0.03)
                if (j + i) % 3 == 0: decal(k, k.any(['poster', 'poster2']), 0, 2.1, 0, 0.8)
                elif (j + i) % 3 == 1: decal(k, 'damp', 0, 4.9, 0, 1.1, 1.1)
                else: plate(k, m['dmetal'], 0, 2.1, 0, 0.6, 0.8, 0.03); decal(k, 'sign', 0, 2.1, 0.03, 0.5)
        if j < 6:
            if NEAR(zz + 3) and abs(zz + 3 - cz) > 4:
                k.blk(m['dmetal'], 10.85, 0, zz + 3, 0.2, 0.35, 4.8)
                k.box(m['dmetal'], 10.86, 2.3, zz + 3, 0.12, 0.06, 4.8)
                with k.at(10.85, 0, zz + 3, -PI / 2):
                    for q in (-1.5, 0, 1.5):
                        if k.q.random() < 0.35: decal(k, k.any(['poster', 'poster2']), q, 1.5, 0.05, 0.9)
            for q in (1.5, 3, 4.5): k.box(m['dmetal'], 10.88, 2.8, zz + q, 0.1, 5.6, 0.08)
            k.box(m['dmetal'], 10.88, 3, zz + 3, 0.1, 0.1, 6)
            k.box(E('lobby', '#ffe8c0', 1.2), 9.8, 5.58, zz + 3, 0.6, 0.03, 0.6)
    for j in range(13): k.blk(m['conc'] if i % 2 else stone, 9.9, 6.8, z + 2 + j * 3, 0.5, h - 1, 0.4)
    for y in range(10, 40, 4 if i % 2 else 8): k.box(stone if i % 2 == 0 else m['conc'], 9.85, y, cz, 0.5, 0.7, 38)
    # entrance canopy and lobby glow
    k.box(m['dmetal'], 8.6, 4.2, cz, 2.6, 0.25, 7, 0.03); k.box(E('lobby', '#ffe8c0', 1.2), 8.4, 4.06, cz, 1.6, 0.03, 6)
    for q in (-1, 1): k.box(m['metal'], 10.85, 1.3, cz + q * 1.2, 0.12, 2.6, 0.1)
    k.box(E('shop', '#c8d8c0', 0.35), 10.89, 4.3, cz - 12, 0.02, 1.6, 8); k.box(E('shop', '#c8d8c0', 0.35), 10.89, 4.3, cz + 12, 0.02, 1.6, 8)
    # cornice mouldings, a name over the door and door furniture
    for y, o, t in ((5.62, 0.1, 0.12), (6.86, 0.25, 0.16), (7.0, 0.4, 0.12)): k.box(stone, 9.6 - o / 2, y, cz, 3.4 + o, t, 38.4 + o)
    if NEAR(cz):
        with k.at(7.9, 0, cz, -PI / 2):
            for q in range(-9, 10): plate(k, m['dconc'], q * 2.0, 6.24, 0, 0.03, 1.0, 0.008)
            decal(k, 'shop' if i % 2 else 'shop2', 0, 6.24, 0.01, 4.4, 1.0)
        for q in (-1, 1):
            k.rod(m['metal'], (7.5, 4.3, cz + q * 3), (8.0, 5.6, cz + q * 3), 0.03, 6)
            with k.at(10.85, 0, cz + q * 0.6, -PI / 2):
                recess(k, m['metal'], 0, 1.3, 0, 1.15, 2.6, 0.08, 0.06)
                handle(k, m['metal'], -q * 0.4, 1.1, 0.06, 0.6, 0.06, 0.015, True)
        k.box(m['metal'], 10.85, 2.65, cz, 0.14, 0.12, 2.6)
        floor_decal(k, 'wear', 9.5, cz, 3, 3, y=0.0)

# west side: fountain wall, then road and far frontage
k.blk(m['pave'], -14, -0.3, 0, 12, 0.3, 260)
for z0, z1 in ((-60, -24), (-16, 16), (24, 60)):
    cz, l = (z0 + z1) / 2, z1 - z0
    k.blk(stone, -9.5, 0, cz, 3, 0.6, l, bev=0.04)
    k.box(T('pool'), -9.5, 0.61, cz, 2.4, 0.02, l - 0.6)
    k.blk(stone, -11.6, 0, cz, 1.2, 4.5, l, bev=0.05)
    k.blk(m['dconc'], -11.4, 4.5, cz, 1.8, 0.3, l + 0.2)
    k.grid(water, lambda u, v: (-10.95 + 0.25 * (1 - v) ** 0.5, 0.6 + v * 3.9, z0 + 0.5 + u * (l - 1)), 8, 6, uv=lambda u, v: (u * l / 4, v), flip=True)
    for j in range(int(l / 4) + 1): k.blk(stone, -11.0, 0.6, z0 + 0.3 + j * (l - 0.6) / int(l / 4), 0.5, 3.9, 0.5)
    k.box(E('foam', '#d8ecec', 0.5), -10.6, 0.63, cz, 0.5, 0.02, l - 1)
    n = int(l / 2)
    for j in range(n): k.blk(stone, -8.15, 0.6, z0 + (j + .5) * l / n, 0.4, 0.06, l / n - 0.02, bev=0.015)
    k.blk(m['dconc'], -8.0, 0, cz, 0.08, 0.12, l)
    k.box(stone, -11.4, 4.86, cz, 2.0, 0.12, l + 0.4)
    with k.at(-8.0, 0, cz, PI / 2):
        for j in range(1, n): plate(k, m['dconc'], -l / 2 + j * l / n, 0.35, 0, 0.025, 0.46, 0.006)
        for j in range(int(l / 6)): decal(k, k.any(['damp', 'stain']), k.rnd(-l / 2 + 1, l / 2 - 1), 0.36, 0.006, 0.9, 0.45)
    for j in range(int(l / 4)): floor_decal(k, 'edge', -7.6, z0 + 2 + j * 4, 4, 0.8, PI / 2, 0.01)
    for j in range(int(l / 4) + 1): k.blk(stone, -11.0, 4.3, z0 + 0.3 + j * (l - 0.6) / int(l / 4), 0.62, 0.2, 0.62)
for z in (-20, 20):
    k.lathe(stone, [(0.36, 0), (0.36, 0.15), (0.3, 0.2), (0.28, 0.9), (0.33, 0.95), (0.33, 1.0), (0.001, 1.0)], -6.5, 0, z, 14)
    k.cyl(m['dmetal'], -6.5, 1.0, z, 0.08, 4, 8); k.sphere(E('lobby', '#ffe8c0', 1.2), -6.5, 5.1, z, 0.3, 10, 6)
    for y in (1.0, 1.6, 4.75): k.cyl(m['dmetal'], -6.5, y, z, 0.12, 0.1, 10)
    k.lathe(m['dmetal'], [(0.001, 0), (0.2, 0.05), (0.001, 0.15)], -6.5, 5.36, z, 10)


def bed(z):
    k.blk(stone, -13, 0, z, 4, 0.5, 4); tree(k, m, -13, 0.5, z, 1.2, NEAR(z))
    k.box(soil, -13, 0.505, z, 3.5, 0.012, 3.5)
    for s in (-1, 1): k.blk(stone, -13 + s * 1.9, 0.5, z, 0.3, 0.06, 4.1); k.blk(stone, -13, 0.5, z + s * 1.9, 3.5, 0.06, 0.3)
    if NEAR(z):
        with k.detail(1):
            for i in range(10):
                a = i * TAU / 10 + k.rnd(-.2, .2); r = k.rnd(1.0, 1.5)
                leafspray(k, leaf, -13 + math.cos(a) * r, 0.5, z + math.sin(a) * r, 7, k.rnd(.5, .8), 0.07, 1.0, 0.7, 4)
        for i in range(6): floor_decal(k, 'leaves', k.rnd(-10.8, -8), z + k.rnd(-3.5, 3.5), k.rnd(.8, 1.4), yaw=k.rnd(0, 6), y=0.01)


for z in (-20, 20): bed(z)
for z in (-70, -45, 45, 70, -5):
    with k.at(6.9, 0, z, -PI / 2):
        for i in range(4): k.box(m['dmetal'], 0, 0.45, -0.19 + i * 0.125, 2, 0.04, 0.1, 0.008)
        for i in range(3): k.box(m['dmetal'], 0, 0.62 + i * 0.13, -0.25 - i * 0.02, 2, 0.1, 0.04, 0.008)
        for s in (-0.8, 0.8):
            k.blk(m['dmetal'], s, 0, 0, 0.08, 0.43, 0.45)
            k.beam(m['dmetal'], (s, 0.43, -0.22), (s, 0.95, -0.32), 0.06, 0.05)
            k.tube(m['dmetal'], [(s, 0.45, 0.2), (s, 0.65, 0.22), (s, 0.67, 0.1), (s, 0.67, -0.26)], 0.02, 5)
    # litter bin beside each bench
    k.lathe(m['dmetal'], [(0.25, 0), (0.28, 0.85), (0.3, 0.87), (0.3, 0.92), (0.2, 1.0), (0.12, 1.0), (0.001, 0.9)], 7.0, 0, z + 1.7, 14)
    for y in (0.2, 0.65): k.cyl(m['metal'], 7.0, y, z + 1.7, 0.275, 0.04, 14, cap=False)
for z in (-80, -66, 66, 80, -100, 100): bed(z)
for z in range(-110, 111, 30):
    k.cyl(m['dmetal'], -19.5, 0, z, 0.1, 8, 8); k.pipe(m['dmetal'], [(-19.5, 8, z), (-19.5, 8.5, z), (-22, 8.5, z)], 0.07, 6); k.box(m['dmetal'], -22.3, 8.5, z, 1, 0.2, 0.4)
k.blk(m['asph'], -28, -0.4, 0, 16, 0.3, 400)
k.box(m['conc'], -20, -0.05, 0, 0.3, 0.14, 260)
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
for s in (-1, 1):
    k.blk(stone, s * 8.3, 0, 98, 0.6, 2.2, 28)
    # signal gantry over the cross street
    k.cyl(m['dmetal'], s * 9, 0, 128, 0.15, 6, 8); k.rod(m['dmetal'], (s * 9, 5.8, 128), (s * 3, 5.8, 128), 0.1, 6)
    k.box(m['dmetal'], s * 4, 5.3, 128, 0.4, 1.1, 0.4); k.sphere(E('signal', '#40ff90', 3), s * 4, 5.0, 127.8, 0.12, 8, 4)
for i in range(12): k.box(m['white'], -7 + i * 1.3, -0.09, 137, 0.6, 0.02, 8)
# ---------------------------------------------------------------- street wear
for i in range(70):
    kind = k.any(['gum', 'gum', 'stain', 'stain', 'crack', 'stain', 'paper'])
    s = {'gum': 1.2, 'paper': 0.4, 'crack': 2.2}.get(kind, k.rnd(1.2, 2.6))
    floor_decal(k, kind, k.rnd(-7, 7), k.rnd(-70, 45), s, yaw=k.rnd(0, 6), y=0.01)
for z in range(-66, 46, 24): floor_decal(k, 'manhole', 3.5 if z % 48 else -3.0, z + 3, 0.9, y=0.011)
for z in range(-64, 46, 16): floor_decal(k, 'drain', 6.6, z + 1.5, 0.6, 0.45, PI / 2, 0.011)
for i in range(24):
    kind = k.any(['patch', 'crack', 'stain', 'tyre', 'manhole'])
    floor_decal(k, kind, k.rnd(-34, -21.5), k.rnd(-70, 50), 0.9 if kind == 'manhole' else 5 if kind == 'tyre' else 2.5, yaw=PI / 2 if kind == 'tyre' else k.rnd(0, 6), y=-0.09)
for z in range(-60, 50, 20): floor_decal(k, 'drain', -20.5, z, 0.8, 0.5, PI / 2, -0.09)
# Planters under the colonnade and litter at the edges, out of the crowd's way.
for i, z in enumerate(range(-120, 120, 40)):
    for j in range(7):
        zz = z + 2 + j * 6
        if NEAR(zz) and j % 2 and abs(zz - z - 20) > 5:
            with k.detail(1, name='clutter'):
                k.lathe(m['dconc'], [(0.35, 0), (0.45, 0.6), (0.48, 0.62), (0.48, 0.7), (0.4, 0.7), (0.001, 0.64)], 9.9, 0, zz, 14)
                leafspray(k, leaf, 9.9, 0.64, zz, 12, 1.0, 0.09, 1.3, 0.7, 5)
for z in (-70, -45, 45, 70, -5): keep_box(k, 6.5, z - 1.1, 7.3, z + 2.1)
edges = lambda: (k.any([k.rnd(7.5, 7.9), k.rnd(-7.9, -7.6), k.rnd(9.4, 10.6)]), k.rnd(-65, 40))
scatter(k, 40, edges, lambda x, y, z: litter(k, k.any([m['white'], m['white'], m['metal'], m['red']]), x, y, z), 0.1, 1.0)
scatter(k, 30, edges, lambda x, y, z: litter(k, m['white'], x, y, z), 0.1, 1.0, tier=3)
with k.group('car'): car(k, m, M('carpaint', '#b0b4b4', 0.3, 0.5, finish={'kind': 'painted'}))
k.export()
