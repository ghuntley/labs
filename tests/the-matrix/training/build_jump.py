import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from city import *

k = Kit('tr-jump', 71)
m = cmats()
m['roof'] = L('roof_gravel', 'heroroof', tint='#a2a29c', grime=0.1, macro=0.4)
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
    # roof clutter along the edges
    for i in range(10):
        x = k.pick([-1, 1]) * k.rand(12.5, 14); z = cz + k.rand(-13, 13)
        k.blk(k.pick([m['metal'], m['dconc'], m['dmetal']]), x, 0, z, k.rand(.5, 1.2), k.rand(.3, 1.0), k.rand(.5, 1.5), bev=0.02)
    for s in (-1, 1):
        k.pipe(m['metal'], [(s * 13.8, 0.25, cz - 13), (s * 13.8, 0.25, cz + 13)], 0.1, 6)
        k.pipe(m['dmetal'], [(s * 13.5, 0.15, cz - 13), (s * 13.5, 0.15, cz + 13)], 0.06, 6)


hero_tower(-15, 1); hero_tower(55, -1)
# plant room at (-9, -20)
k.blk(m['conc'], -9, 0, -20, 4, 3, 5, bev=0.03); k.blk(m['dconc'], -9, 3, -20, 4.3, 0.2, 5.3)
k.box(m['dmetal'], -6.98, 1.05, -21, 0.06, 2.1, 1.0)
for i in range(12): k.box(m['metal'], -6.97, 0.8 + i * 0.14, -18.8, 0.08, 0.07, 1.6, roll=0.5)
k.pipe(m['red'], [(-6.85, 0, -22), (-6.85, 2.6, -22), (-6.85, 2.6, -17.3), (-11.2, 2.6, -17.3), (-11.2, 0, -17.3)], 0.08)
k.box(m['metal'], -8, 1.6, -17.42, 0.5, 0.6, 0.16)
hvac(k, m, 10, 0, -8)
k.box(m['metal'], 10, 0.4, -14, 0.8, 0.8, 9); k.box(m['metal'], 4, 0.4, -27.5, 12.8, 0.8, 0.8); k.box(m['metal'], 10, 0.4, -23, 0.8, 0.8, 9.8)
for x, z in ((-12, -6), (-11, -4), (12, -24), (6, -26)):
    k.cyl(m['metal'], x, 0, z, 0.25, 1.0, 10); k.cyl(m['metal'], x, 1.0, z, 0.4, 0.25, 10, 0.1)
hvac(k, m, -7, 0, 58, 4, 2, 3); hvac(k, m, 6, 0, 62, 4, 2, 3); k.blk(m['conc'], 8, 0, 52, 5, 4, 5)
k.rod(m['metal'], (8, 4, 52), (8, 16, 52), 0.15, 6, 0.05)
# More plant on the far roof, which backs most shots from the near one.
k.blk(m['dconc'], 8, 4, 52, 5.4, 0.3, 5.4)
for i in range(14): k.box(m['dmetal'], 8, 1.0 + i * 0.18, 49.47, 3.6, 0.08, 0.08, pitch=0.5)
hvac(k, m, -11, 0, 50, 3, 1.8, 4); hvac(k, m, 0, 0, 64, 5, 2.2, 3); hvac(k, m, 12, 0, 60, 2.5, 1.6, 5)
k.blk(m['conc'], -2, 0, 57, 3.5, 3.2, 4); k.blk(m['dconc'], -2, 3.2, 57, 3.8, 0.25, 4.3); k.box(m['dmetal'], -2, 1.05, 54.98, 1.1, 2.1, 0.06)
k.box(m['metal'], -4.5, 0.5, 60.5, 6, 0.8, 0.8); k.box(m['metal'], 3.5, 0.5, 63, 4, 0.8, 0.8); k.box(m['metal'], 12, 0.5, 55.5, 0.8, 0.8, 4)
for x, z in ((-12, 64), (-4, 66), (4, 57), (13, 48), (-13, 55)):
    k.cyl(m['metal'], x, 0, z, 0.3, 1.4, 10); k.cyl(m['metal'], x, 1.4, z, 0.5, 0.3, 10, 0.1)
for x, z, r_ in ((-9, 66, 1.6), (11, 67, 1.3)):
    k.cyl(m['dconc'], x, 0, z, r_, 3, 14); k.cyl(m['dmetal'], x, 3, z, r_ * 0.8, 0.1, 14)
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

k.export()
