import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from city import *

k = Kit('tr-jump', 71); k.micro = 0.02; k.micro_min = 0.1; k.micro_max = 14
keep_spots(k, 2.0)
m = cmats()
m['roof'] = L('roof_gravel', 'heroroof', tint='#a2a29c', grime=0.1, macro=0.4)
m['conc'] = L('concrete', 'hero', tint='#9a9c96', wear=0.4, grime=0.4)
m['metal'] = L('metal_brushed', 'hero', tint='#8a9090', grime=0.3, wear=0.3)
G = -120


def hero_tower(cz, face):
    # The facades below and the city around are generated at runtime (acts/training/city.js).
    k.blk(m['roof'], 0, -0.3, cz, 30, 0.3, 30)
    # slab seams
    for i in range(-2, 3):
        k.box(m['dconc'], i * 5, 0.003, cz, 0.04, 0.006, 29); k.box(m['dconc'], 0, 0.003, cz + i * 5, 29, 0.006, 0.04)
    # cornice and low parapet (kerb only on the jump edge)
    for s in (-1, 1):
        k.box(m['conc'], 0, -0.6, cz + s * 15.1, 30.6, 1.2, 0.4); k.box(m['conc'], s * 15.1, -0.6, cz, 0.4, 1.2, 30.6)
        k.blk(m['conc'], s * 14.8, 0, cz, 0.4, 1.0, 30, bev=0.03)
        k.blk(m['conc'], 0, 0, cz + s * 14.8, 30, 0.12 if s == face else 1.0, 0.4, bev=0.02)
        # coping stones with joints between them, and a stepped moulding under the cornice
        for i in range(15): k.blk(m['conc'], s * 14.8, 1.0, cz - 14 + i * 2, 0.56, 0.1, 1.97, bev=0.02)
        if s != face:
            for i in range(15): k.blk(m['conc'], -14 + i * 2, 1.0, cz + s * 14.8, 1.97, 0.1, 0.56, bev=0.02)
        k.box(m['conc'], 0, -0.1, cz + s * 15.3, 31.0, 0.2, 0.4); k.box(m['conc'], s * 15.3, -0.1, cz, 0.4, 0.2, 31.0)
        k.box(m['dconc'], 0, -1.4, cz + s * 15.1, 30.4, 0.4, 0.2); k.box(m['dconc'], s * 15.1, -1.4, cz, 0.2, 0.4, 30.4)
        with k.at(s * 14.6, 0, cz, -s * PI / 2):
            for i in range(6): decal(k, k.any(['damp', 'crack', 'stain']), -12 + i * 4.8 + k.rnd(-1, 1), 0.5, 0, 1.4, 0.95)
        for i in range(7): floor_decal(k, 'edge', s * 14.2, cz - 12 + i * 4, 4, 0.8, -s * PI / 2, 0.012)
    # roof clutter along the edges
    for i in range(10):
        x = k.pick([-1, 1]) * k.rand(12.5, 14); z = cz + k.rand(-13, 13)
        mt, w, h, d = k.pick([m['metal'], m['dconc'], m['dmetal']]), k.rand(.5, 1.2), k.rand(.3, 1.0), k.rand(.5, 1.5)
        k.blk(mt, x, 0, z, w, h, d, bev=0.02)
        k.blk(m['dmetal'], x, h, z, w + 0.06, 0.05, d + 0.06)
        with k.at(x - math.copysign(w / 2, x), 0, z, -math.copysign(PI / 2, x)):
            if h > 0.45 and d > 0.6: louvre(k, m['dmetal'], m['tar'], 0, h / 2, 0, d * .7, h * .6, 4)
    for s in (-1, 1):
        k.pipe(m['metal'], [(s * 13.8, 0.25, cz - 13), (s * 13.8, 0.25, cz + 13)], 0.1, 6)
        k.pipe(m['dmetal'], [(s * 13.5, 0.15, cz - 13), (s * 13.5, 0.15, cz + 13)], 0.06, 6)
        for i in range(9):
            z = cz - 12 + i * 3
            k.blk(m['dconc'], s * 13.65, 0, z, 0.7, 0.12, 0.25)
            clamp(k, m['dmetal'], (s * 13.8, 0.25, z), (0, 0, 1), 0.1)


hero_tower(-15, 1); hero_tower(55, -1)
# plant room at (-9, -20)
k.blk(m['conc'], -9, 0, -20, 4, 3, 5, bev=0.03); k.blk(m['dconc'], -9, 3, -20, 4.3, 0.2, 5.3)
k.box(m['dmetal'], -6.98, 1.05, -21, 0.06, 2.1, 1.0)
for i in range(12): k.box(m['metal'], -6.97, 0.8 + i * 0.14, -18.8, 0.08, 0.07, 1.6, roll=0.5)
k.pipe(m['red'], [(-6.85, 0, -22), (-6.85, 2.6, -22), (-6.85, 2.6, -17.3), (-11.2, 2.6, -17.3), (-11.2, 0, -17.3)], 0.08)
k.box(m['metal'], -8, 1.6, -17.42, 0.5, 0.6, 0.16)


def hut(x, z, w, h, d, door=None):
    """Formwork joints, a plinth, a coping and weathering on a plant room."""
    k.blk(m['dconc'], x, 0, z, w + 0.1, 0.25, d + 0.1)
    k.blk(m['conc'], x, h - 0.12, z, w + 0.12, 0.12, d + 0.12)
    for fx, fz, l, yaw in ((x, z + d / 2, w, 0), (x, z - d / 2, w, PI), (x + w / 2, z, d, PI / 2), (x - w / 2, z, d, -PI / 2)):
        with k.at(fx, 0, fz, yaw):
            n = round(l / 1.25)
            for i in range(1, n): plate(k, m['dconc'], -l / 2 + i * l / n, h / 2, 0, 0.03, h - 0.3, 0.006)
            plate(k, m['dconc'], 0, h * 0.55, 0, l - 0.1, 0.03, 0.006)
            for i in range(2): decal(k, k.any(['damp', 'damp', 'crack', 'stain']), k.rnd(-l / 3, l / 3), h - 0.8, 0.006, 1.3, 1.3, flip=i == 1)


def door(x, z, yaw):
    with k.at(x, 0, z, yaw):
        recess(k, m['metal'], 0, 1.08, 0, 1.24, 2.2, 0.08, 0.08)
        handle(k, m['metal'], 0.38, 1.05, 0.03, 0.16, 0.05, 0.012)
        plate(k, m['metal'], 0, 0.2, 0.03, 0.9, 0.25, 0.006)
        decal(k, 's_exit', 0, 1.6, 0.03, 0.6)
        k.box(m['dconc'], 0, 2.45, 0.3, 1.6, 0.08, 0.6, 0.02)
        k.box(m['dmetal'], 0, 2.3, 0.06, 0.3, 0.12, 0.12)
        k.blk(m['dconc'], 0, 0, 0.35, 1.5, 0.06, 0.6)


def duct(x, y, z, sx, sy, sz):
    k.box(m['metal'], x, y, z, sx, sy, sz)
    alongx = sx > sz; l = max(sx, sz); n = int(l / 1.5)
    for i in range(n + 1):
        o = -l / 2 + i * l / n
        px, pz = (x + o, z) if alongx else (x, z + o)
        k.box(m['dmetal'], px, y, pz, 0.05 if alongx else sx + 0.06, sy + 0.06, sz + 0.06 if alongx else 0.05)


def vent(x, z, r, h):
    k.blk(m['dconc'], x, 0, z, r * 3, 0.15, r * 3)
    k.cyl(m['metal'], x, 0.15, z, r, h - 0.15, 12); k.cyl(m['dmetal'], x, h * .6, z, r + 0.02, 0.05, 12, cap=False)
    k.lathe(m['metal'], [(r * .6, h - 0.05), (r * .6, h + 0.12), (r * 1.7, h + 0.1), (r * 1.7, h + 0.14), (r * .4, h + 0.38), (0.001, h + 0.4)], x, 0, z, 12)


hut(-9, -20, 4, 3, 5); door(-6.98, -21, PI / 2)
with k.at(-6.98, 0, -18.8, PI / 2): recess(k, m['dmetal'], 0, 1.57, -0.02, 1.76, 1.8, 0.08, 0.1)
decal(k, 's_roof', -10, 1.7, -17.5 + 0.006, 1.4)
with k.at(-8, 1.6, -17.34):
    recess(k, m['dmetal'], 0, 0, 0, 0.5, 0.6, 0.03, 0.015); handle(k, m['dmetal'], 0.17, 0, 0, 0.12, 0.03, 0.01, True)
for o in (-0.12, 0, 0.12): k.rod(m['dmetal'], (-8 + o, 0, -17.44), (-8 + o, 1.3, -17.44), 0.02, 6, cap=False)
for z in (-21.5, -19.5, -17.8): clamp(k, m['dmetal'], (-6.85, 2.6, z), (0, 0, 1), 0.08, (-7.0, 2.6, z))
# plant on the hut roof breaks up its outline
vent_y = 3.2
k.cyl(m['metal'], -10, vent_y, -21.3, 0.35, 1.2, 12); k.lathe(m['metal'], [(0.6, 0), (0.6, 0.05), (0.001, 0.35)], -10, vent_y + 1.3, -21.3, 12)
k.cyl(m['dmetal'], -10, vent_y + 1.2, -21.3, 0.2, 0.12, 8)
k.blk(m['metal'], -8.2, vent_y, -19, 1.2, 0.7, 1.4, bev=0.03); k.cyl(m['dmetal'], -8.2, vent_y + 0.7, -19, 0.4, 0.1, 12)
k.rod(m['dmetal'], (-10.6, vent_y, -18), (-10.6, vent_y + 4, -18), 0.04, 5, 0.015)
for y in (2.8, 3.4): k.box(m['dmetal'], -10.6, vent_y + y, -18, 0.9, 0.03, 0.03)
with k.at(-11.05, 0, -20.5, -PI / 2):
    for s in (-1, 1): k.rod(m['dmetal'], (s * 0.25, 0, 0.2), (s * 0.25, 3.9, 0.2), 0.02, 6)
    for i in range(12): k.rod(m['dmetal'], (-0.25, 0.3 + i * 0.3, 0.2), (0.25, 0.3 + i * 0.3, 0.2), 0.014, 4, cap=False)

hvac(k, m, 10, 0, -8)
duct(10, 0.4, -14, 0.8, 0.8, 9); duct(4, 0.4, -27.5, 12.8, 0.8, 0.8); duct(10, 0.4, -23, 0.8, 0.8, 9.8)
for x, z in ((-12, -6), (-11, -4), (12, -24), (6, -26)): vent(x, z, 0.25, 1.0)
hvac(k, m, -7, 0, 58, 4, 2, 3, False); hvac(k, m, 6, 0, 62, 4, 2, 3, False); k.blk(m['conc'], 8, 0, 52, 5, 4, 5)
hut(8, 52, 5, 4, 5)
k.rod(m['metal'], (8, 4, 52), (8, 16, 52), 0.15, 6, 0.05)
# More plant on the far roof, which backs most shots from the near one.
k.blk(m['dconc'], 8, 4, 52, 5.4, 0.3, 5.4)
for i in range(14): k.box(m['dmetal'], 8, 1.0 + i * 0.18, 49.47, 3.6, 0.08, 0.08, pitch=0.5)
hvac(k, m, -11, 0, 50, 3, 1.8, 4, False); hvac(k, m, 0, 0, 64, 5, 2.2, 3, False); hvac(k, m, 12, 0, 60, 2.5, 1.6, 5, False)
k.blk(m['conc'], -2, 0, 57, 3.5, 3.2, 4); k.blk(m['dconc'], -2, 3.2, 57, 3.8, 0.25, 4.3); k.box(m['dmetal'], -2, 1.05, 54.98, 1.1, 2.1, 0.06)
hut(-2, 57, 3.5, 3.2, 4); door(-2, 54.98, PI)
duct(-4.5, 0.5, 60.5, 6, 0.8, 0.8); duct(3.5, 0.5, 63, 4, 0.8, 0.8); duct(12, 0.5, 55.5, 0.8, 0.8, 4)
for x, z in ((-12, 64), (-4, 66), (4, 57), (13, 48), (-13, 55)):
    vent(x, z, 0.3, 1.4)
for x, z, r_ in ((-9, 66, 1.6), (11, 67, 1.3)):
    k.cyl(m['dconc'], x, 0, z, r_, 3, 14); k.cyl(m['dmetal'], x, 3, z, r_ * 0.8, 0.1, 14)
    for y in (0.8, 1.6, 2.4): k.cyl(m['dmetal'], x, y, z, r_ + 0.03, 0.08, 14, cap=False)
k.rod(m['metal'], (-2, 3.4, 57), (-2, 9, 57), 0.08, 5, 0.03)
for y in (6, 7.5): k.box(m['metal'], -2, y, 57, 1.6, 0.06, 0.06)

# street canyon along X between z 0..40
for z, d in ((4, 8), (36, 8)): k.blk(m['pave'], 0, G - 0.2, z, 600, 0.35, d)
for s in (-1, 1):
    k.blk(m['asph'], s * 165, G - 0.3, 20, 270, 0.3, 24)
for i in range(-40, 41):
    if abs(i * 6) > 32:
        for z in (12, 16, 20, 24, 28): k.box(m['white'], i * 6, G + 0.01, z, 3, 0.02, 0.2)
# zebra crossings either side of the elastic stretch, and kerbs
for s in (-1, 1):
    for i in range(20): k.box(m['white'], s * 32, G + 0.01, 8.8 + i * 1.18, 3.5, 0.02, 0.6)
    k.box(m['conc'], 0, G + 0.08, 20 + s * 12.1, 600, 0.2, 0.3)
k.blk(m['dconc'], 0, G - 12, 20, 60, 4, 24)
# markings on the hero roofs
for cz in (-15, 55):
    for i in range(8):
        x, z = k.pick([-1, 1]) * k.rand(5, 11), cz + k.rand(-12, 12)
        if abs(x + 9) < 4 and abs(z + 20) < 4.5: continue
        k.box(k.pick([m['tar'], m['dconc']]), x, 0.006, z, k.rand(1.5, 4), 0.01, k.rand(1.5, 4))

# ---------------------------------------------------------------- weathering and odds left by maintenance
for cz, n in ((-15, 26), (55, 10)):
    for i in range(n):
        kind = k.any(['stain', 'stain', 'patch', 'crack', 'stain', 'crack'])
        s = k.rnd(1.5, 3.5)
        floor_decal(k, kind, k.rnd(-12, 12), cz + k.rnd(-12, 12), s, yaw=k.rnd(0, 6) if kind != 'patch' else k.any([0, PI / 2]), y=0.012)
for x, z in ((-5, -12), (5, -12), (-5, -26), (6, -4)): floor_decal(k, 'drain', x, z, 0.6, y=0.014)
floor_decal(k, 'stain', -6, -20.5, 3, y=0.013)
strip(k, 'line', (-6.2, -22.5), (-6.2, -17.5), 0.25, 0.013)
# The run-up and the landing stay clear.
keep_box(k, -4.5, -31, 4.5, 1); keep_box(k, -11.5, -23, -6, -17); keep_box(k, 8, -10, 12, -6); keep_box(k, 9.3, -28.5, 10.7, -9); keep_box(k, -3, -28.2, 11, -26.8)
keep_clear(k, (-12, -6, .6), (-11, -4, .6), (12, -24, .6), (6, -26, .6))
def roofjunk(x, y, z):
    r = k.q.random(); a = k.rnd(0, TAU)
    if r < .25: drum(k, k.any([m['red'], m['dmetal'], m['metal']]), m['dmetal'], x, y, z)
    elif r < .45:
        for i in range(k.q.randint(2, 6)): k.box(m['conc'], x, y + 0.03 + i * 0.06, z, 0.6, 0.055, 0.6, yaw=a + k.rnd(-.05, .05))
    elif r < .6: bucket(k, m['metal'], x, y, z, 0.16, 0.35)
    elif r < .75: coil(k, m['dmetal'], x, y, z, 0.3, 0.02)
    elif r < .9: rubble(k, m['dconc'], x, y, z, 0.5, 8, 0.1)
    else: toolbox(k, m['red'], m['metal'], x, y, z, a)
edge = lambda: (k.any([-1, 1]) * k.rnd(7.5, 12.8), k.rnd(-28.5, -6))
scatter(k, 14, edge, roofjunk, 0.3, 1.2)
scatter(k, 10, edge, lambda x, y, z: rubble(k, m['dconc'], x, y, z, 0.4, 6, 0.06), 0.2, 1.0, tier=3)
k.export()
