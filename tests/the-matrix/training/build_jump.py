import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from city import *

k = Kit('tr-jump', 71)
m = cmats()
G = -120


def hero_tower(cz, face):
    k.blk(m['f2'] if face < 0 else m['f1'], 0, G, cz, 30, 119.7, 30)
    k.blk(m['roof'], 0, -0.3, cz, 30, 0.3, 30)
    # slab seams
    for i in range(-2, 3):
        k.box(m['dconc'], i * 5, 0.003, cz, 0.04, 0.006, 29); k.box(m['dconc'], 0, 0.003, cz + i * 5, 29, 0.006, 0.04)
    # cornice and low parapet (kerb only on the jump edge)
    for s in (-1, 1):
        k.box(m['conc'], 0, -0.6, cz + s * 15.1, 30.6, 1.2, 0.4); k.box(m['conc'], s * 15.1, -0.6, cz, 0.4, 1.2, 30.6)
        k.blk(m['conc'], s * 14.8, 0, cz, 0.4, 1.0, 30, bev=0.03)
        k.blk(m['conc'], 0, 0, cz + s * 14.8, 30, 0.12 if s == face else 1.0, 0.4, bev=0.02)
    # mullions and spandrels on every face
    for q in range(4):
        with k.at(0, 0, cz, q * PI / 2):
            for i in range(11): k.blk(m['conc'], -15 + i * 3, G, 15.1, 0.4, 119, 0.5)
            for y in range(0, 120, 8): k.box(m['dconc'], 0, G + y, 15.1, 30.4, 0.8, 0.4)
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

# street canyon along X between z 0..40
for z, d in ((4, 8), (36, 8)): k.blk(m['pave'], 0, G - 0.2, z, 600, 0.35, d)
for s in (-1, 1):
    k.blk(m['asph'], s * 165, G - 0.3, 20, 270, 0.3, 24)
k.blk(m['asph'], 0, G - 12, 0, 1600, 1, 1600)
for i in range(-40, 41):
    if abs(i * 6) > 32:
        for z in (12, 16, 20, 24, 28): k.box(m['white'], i * 6, G + 0.01, z, 3, 0.02, 0.2)
# zebra crossings either side of the elastic stretch, and kerbs
for s in (-1, 1):
    for i in range(20): k.box(m['white'], s * 32, G + 0.01, 8.8 + i * 1.18, 3.5, 0.02, 0.6)
    k.box(m['conc'], 0, G + 0.08, 20 + s * 12.1, 600, 0.2, 0.3)
# ground fill under neighbouring blocks
for s in (-1, 1): k.blk(m['dconc'], 0, G - 12, 20 + s * 420, 1600, 11.9, 800)
k.blk(m['dconc'], 0, G - 12, 20, 60, 4, 24)
roofs = [m['tar'], m['roof'], L('concrete', 'roofw', tint='#b4b2a8'), L('roof_tar', 'roofb', tint='#6e6258'), L('concrete_dark', 'roofg', tint='#70787a')]


def crown(x, z, w, d, top):
    """Rooftop clutter that reads from high above."""
    k.blk(k.pick(roofs), x, top + 0.05, z, w - 1, 0.1, d - 1)
    for i in range(k.r.randint(3, 7)):
        sx, sz = k.rand(1.5, 6), k.rand(1.5, 5)
        k.blk(k.pick([m['metal'], m['conc'], m['dconc'], m['white'], m['dmetal']]), x + k.rand(-.38, .38) * w, top, z + k.rand(-.38, .38) * d, sx, k.rand(.8, 3), sz)
    if k.r.random() < 0.3: k.cyl(m['conc'], x + w * .2, top, z - d * .2, 2.2, 5, 10)
    if k.r.random() < 0.25: k.cyl(m['white'], x, top + 0.15, z, min(w, d) * .3, 0.05, 20); k.cyl(m['tar'], x, top + 0.2, z, min(w, d) * .27, 0.03, 20)


for i in range(-6, 7):
    if i == 0: continue
    for cz in (-15, 55):
        h = k.rand(40, 100) if abs(i) < 3 else k.rand(50, 160)
        tower(k, m, i * 42, cz, 30, 30, h, G); crown(i * 42, cz, 30, 30, G + h)
# dense blocks around the two towers, kept below them so the drop opens onto a patchwork of roofs
for i in range(-7, 8):
    for j in range(-7, 8):
        x, z = i * 36, 20 + j * 36
        if -40 < z < 80 or math.hypot(x, z - 20) > 230: continue
        w, d = k.rand(20, 28), k.rand(20, 28); h = k.rand(30, 110) if math.hypot(x, z - 20) < 150 else k.rand(40, 150)
        tower(k, m, x, z, w, d, h, G, detail=1 if math.hypot(x, z - 20) < 160 else 0)
        if math.hypot(x, z - 20) < 170: crown(x, z, w, d, G + h)
skyline(k, m, G, 230, 700, 220, 40, 150, 20, skip=lambda x, z: -40 < z < 80 or math.hypot(x - 60, z - 260) < 40)
# cross streets
for i in range(-6, 6):
    k.box(m['asph'], i * 36 + 18, G - 0.05, -150, 7, 0.1, 220); k.box(m['asph'], i * 36 + 18, G - 0.05, 190, 7, 0.1, 220)
# markings on the hero roofs
for cz in (-15, 55):
    for i in range(8):
        x, z = k.pick([-1, 1]) * k.rand(5, 11), cz + k.rand(-12, 12)
        if abs(x + 9) < 4 and abs(z + 20) < 4.5: continue
        k.box(k.pick([m['tar'], m['dconc']]), x, 0.006, z, k.rand(1.5, 4), 0.01, k.rand(1.5, 4))

# landmark spire behind the far roof
with k.at(60, G, 260):
    for i, (w, h0, h1) in enumerate(((40, 0, 90), (32, 90, 150), (24, 150, 190), (14, 190, 215))):
        k.blk(m['f3'], 0, h0, 0, w, h1 - h0, w); k.blk(m['conc'], 0, h1, 0, w + 1.5, 2, w + 1.5)
        for q in range(4):
            with k.at(0, 0, 0, q * PI / 2):
                for j in range(5): k.blk(m['conc'], (j - 2) * w / 5, h0, w / 2, 1, h1 - h0, 1)
    k.cyl(m['metal'], 0, 215, 0, 7, 20, 8, 2); k.cyl(m['metal'], 0, 235, 0, 1.5, 45, 6, 0.2)
with k.group('car'): car(k, m, M('carpaint', '#a8acac', 0.3, 0.5))
k.export()
