import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ship import *

k = Kit('neb-quarters', 21)
m = mats()
wall = L('metal_painted', 'cell', tint='#72705f', grime=0.8, macro=0.7, wear=0.6)
sheet = L('fabric', 'sheet', tint='#a8a496')
blanket = L('fabric', 'blanket', tint='#6a4a3a')
H = 2.6


def frame(w, h, y=0.1, d=0.06):
    o, i = rrect(w, h, 0.25), rrect(w - 0.16, h - 0.16, 0.18)
    R = lambda p, z: [(a, b + y + h / 2, z) for a, b in p]
    k.loft(m['dark'], [R(o, 0), R(o, d), R(i, d + 0.02), R(i, 0)], smooth=False, caps=False)
    for a, b in o[::2]: k.rod(m['steel'], (a * .96, b * .96 + y + h / 2, d), (a * .96, b * .96 + y + h / 2, d + .02), 0.014, 5)


def shellwall(l):
    k.box(wall, 0, H / 2, -0.05, l, H, 0.1)
    k.box(m['dark'], 0, 0.06, 0.02, l, 0.12, 0.05)
    k.rod(m['steel'], (-l / 2, H - 0.15, 0.1), (l / 2, H - 0.15, 0.1), 0.05, 10)
    k.rod(m['copper'], (-l / 2, H - 0.3, 0.06), (l / 2, H - 0.3, 0.06), 0.025, 8)


# ---- cell
k.span(m['plate'], -2.1, -0.1, -2.1, 2.1, 0, 2.2)
k.span(wall, -2.1, H, -2.1, 2.1, H + .1, 2.2)
for z in (-1.2, 0, 1.2): k.box(m['dark'], 0, H - 0.06, z, 4, 0.12, 0.1)
k.box(m['grate'], 0.4, 0.005, 0.2, 1.2, 0.01, 1.6)
with k.at(-2, 0, 0, PI / 2):  # behind the bunk; local +x = -z
    shellwall(4); 
    with k.at(0.5, 0, 0): frame(2.8, 2.1)
    # wire shelf
    for x in (-0.3, 1.2):
        k.box(m['dark'], x, 1.45, 0.15, 0.9, 0.02, 0.28)
        for i in range(10): k.rod(m['steel'], (x - .45 + i * .1, 1.45, 0.29), (x - .4 + i * .1, 1.75, 0.29), 0.005, 3, cap=False)
        k.rod(m['steel'], (x - .45, 1.75, 0.29), (x + .45, 1.75, 0.29), 0.01, 4)
        for s in (-1, 1): k.box(m['dark'], x + s * .45, 1.6, 0.15, 0.02, 0.3, 0.28)
        for i in range(3): k.rbox(k.pick([m['cloth'], m['cloth2'], blanket]), x - .28 + i * .28, 1.55, 0.14, 0.24, 0.18, 0.22, 0.05, 2)
    caged(k, m, -0.8, 1.75, 0.0, 0, m['warm'], 1.2)
with k.at(0, 0, -2):
    shellwall(4)
    with k.at(0.4, 0, 0): frame(1.6, 2.1)
    # cabinet
    k.blk(m['olive'], -0.45, 0, 0.22, 0.6, 1.3, 0.42, bev=0.015)
    for i in range(5): k.box(wall, -0.45, 0.18 + i * 0.24, 0.435, 0.52, 0.2, 0.02, 0.005); k.box(m['steel'], -0.45, 0.2 + i * 0.24, 0.455, 0.16, 0.02, 0.02)
    # IV bag
    k.rod(m['steel'], (-0.9, 0, 0.3), (-0.9, 2.0, 0.3), 0.012, 6); k.rod(m['steel'], (-1.05, 2.0, 0.3), (-0.75, 2.0, 0.3), 0.01, 4)
    k.rbox(M('ivbag', '#c8d0c0', 0.2), -1.02, 1.82, 0.3, 0.14, 0.22, 0.05, 0.02, 2)
    k.spline(m['cable2'], [(-1.02, 1.7, 0.3), (-1.0, 1.0, 0.4), (-1.2, 0.6, 0.7)], 0.005, 6, 3)
    # shelf with odds
    k.box(m['dark'], 0.4, 1.5, 0.14, 1.1, 0.03, 0.28)
    k.box(m['lamp'], 0.4, 1.48, 0.2, 0.8, 0.012, 0.04)
    for i in range(6):
        x = 0.0 + i * 0.16
        if i % 2: k.cyl(k.pick([m['steel'], m['copper']]), x, 1.515, 0.14, 0.04, k.rand(.1, .2), 10)
        else: k.blk(k.pick([m['cloth2'], blanket, m['olive']]), x, 1.515, 0.14, 0.1, k.rand(.15, .25), 0.18)
    k.pipe(m['dark'], [(1.6, 0, 0.1), (1.6, 1.2, 0.1), (1.3, 1.5, 0.1), (1.3, H, 0.1)], 0.04)
    valve(k, m['rust'], 1.6, 1.0, 0.2, 0.1)
with k.at(2, 0, 0, -PI / 2):
    shellwall(4)
    with k.at(0.3, 0, 0): frame(2.2, 2.1)
    # locker and hanging coat
    k.blk(m['olive'], 1.3, 0, 0.22, 0.8, 1.9, 0.42, bev=0.015)
    k.box(m['black'], 1.3, 0.95, 0.432, 0.01, 1.8, 0.01)
    for s in (-1, 1):
        for i in range(4): k.box(m['black'], 1.3 + s * .2, 1.6 + i * .05, 0.432, 0.25, 0.02, 0.01)
    k.rbox(m['cloth2'], 0.2, 1.3, 0.12, 0.5, 0.9, 0.12, 0.05, 2)
    k.rod(m['steel'], (0.2, 1.8, 0), (0.2, 1.8, 0.15), 0.015, 5)
    k.box(m['dark'], -0.5, 1.3, 0.05, 0.3, 0.4, 0.1, 0.01); k.box(m['green'], -0.5, 1.4, 0.105, 0.04, 0.04, 0.01)
    k.cable(m['rubber'], (-0.5, 1.1, 0.05), (-0.2, 0.1, 0.05), 0.1, 0.012)
# south wall with doorway x 0.25..1.35
k.span(wall, -2.1, 0, 2.0, 0.25, H, 2.2); k.span(wall, 1.35, 0, 2.0, 2.1, H, 2.2); k.span(wall, 0.25, 2.3, 2.0, 1.35, H, 2.2)
hatch(k, m, 0.8, 0.05, 2.0, 1.1, 2.2, PI, door=False); hatch(k, m, 0.8, 0.05, 2.2, 1.1, 2.2, 0, door=False)
with k.at(-1.0, 0, 2.0, PI):
    crate(k, m, 0.4, 0, 0.3, (0.8, 0.5, 0.5)); k.rbox(blanket, 0.4, 0.58, 0.3, 0.6, 0.16, 0.4, 0.06, 2)
    k.box(m['steel'], -0.5, 1.5, 0.02, 0.4, 0.55, 0.02)
# chair
with k.at(1.3, 0, -1.3, -0.6):
    k.box(m['dark'], 0, 0.43, 0, 0.45, 0.04, 0.45, 0.01)
    for sx in (-1, 1):
        for sz in (-1, 1): k.rod(m['steel'], (sx * .2, 0, sz * .2), (sx * .2, 0.43 if sz > 0 else 0.9, sz * .2), 0.015, 6)
    k.box(m['dark'], 0, 0.8, -0.2, 0.42, 0.18, 0.03, 0.01)
with k.group('prop_bed', origin=(-1.3, 0, -0.5)):
    with k.at(-1.3, 0, -0.5):
        k.blk(m['dark'], -0.05, 0, 0, 0.9, 0.3, 2.0)
        k.blk(m['steel'], 0, 0.3, 0, 1.0, 0.1, 2.15, bev=0.015)
        for i in range(12): k.rod(m['black'], (0.5, 0.35, -0.95 + i * .17), (0.505, 0.35, -0.95 + i * .17), 0.02, 8)
        k.rbox(sheet, 0, 0.45, 0, 0.94, 0.11, 2.05, 0.04)
        k.rbox(sheet, 0, 0.56, -0.78, 0.6, 0.13, 0.36, 0.06)
        k.grid(blanket, lambda u, v: (-0.47 + u * 0.97 + max(0, u - .9) * 0.3, 0.515 + 0.03 * math.sin(u * 9 + v * 5) * math.sin(v * PI) + 0.02 - max(0, u - .9) * 2.5, 0.15 + v * 0.85), 14, 10)
with k.group('prop_door', origin=(0.8, 0, 2.1)):
    with k.at(0.8, 0.05, 2.1): hatch_door(k, m, 1.1, 2.2)

# ---- corridor
k.span(m['grate'], -10.1, -0.1, 2.2, 10.1, 0, 4.3)
k.span(m['hull'], -10.1, H, 2.2, 10.1, H + .1, 4.3)
k.span(m['hull'], -10.1, 0, 4.2, 10.1, H, 4.3)
k.span(m['hull'], -10.1, 0, 2.1, -2.1, H, 2.2); k.span(m['hull'], 2.1, 0, 2.1, 10.1, H, 2.2)
for s in (-1, 1):
    k.span(m['hull'], s * 10, 0, 2.2, s * 10.1, H, 4.2)
    hatch(k, m, s * 10, 0, 3.2, 1.1, 2.1, -s * PI / 2)
for i in range(11):
    x = -10 + i * 2 + (0.0 if i != 5 else -0.6)
    if abs(x - 0.8) < 0.9: continue
    for z, d in ((2.2, 1), (4.2, -1)):
        k.box(m['dark'], x, H / 2, z + d * 0.06, 0.16, H, 0.14)
        k.beam(m['dark'], (x, H - 0.5, z + d * .06), (x, H - 0.06, z + d * .5), 0.14, 0.12)
    k.box(m['dark'], x, H - 0.07, 3.2, 0.16, 0.14, 2)
for x in (-7, -3, 5, 9):
    hatch(k, m, x, 0, 2.2, 1.0, 2.1, 0)
for x in (-5, 1, 7): hatch(k, m, x, 0, 4.2, 1.0, 2.1, PI)
for z, y, r, mt in ((2.75, 2.4, 0.07, m['steel']), (2.95, 2.42, 0.04, m['copper']), (3.6, 2.4, 0.09, m['rust']), (4.1, 0.3, 0.05, m['dark'])):
    k.rod(mt, (-10, y, z), (10, y, z), r, 10, cap=False)
    for i in range(7): flange(k, m['dark'], (-9 + i * 3, y, z), (1, 0, 0), r)
for i in range(10):
    for c in range(2): k.cable(k.pick([m['rubber'], m['cable']]), (-10 + i * 2, 2.45, 3.3 + c * .1), (-8 + i * 2, 2.45, 3.3 + c * .1), k.rand(.1, .25), 0.015, 6, 4)
for x in (-8, -4, 0, 4, 8): caged(k, m, x, 2.0, 4.2, PI, m['warm'] if abs(x) == 4 else m['tube'])
for x in (-1.0 - 4, 3.0):
    k.box(m['dark'], x, 1.3, 2.26, 0.5, 0.7, 0.12, 0.01); k.box(m['red'], x + .15, 1.55, 2.325, 0.04, 0.04, 0.01)
    k.pipe(m['steel'], [(x, 1.65, 2.26), (x, 2.3, 2.26), (x, 2.4, 2.7)], 0.02, 6)
for x in (-9, -1, 3, 9):
    with k.at(x, 0, 4.2, PI):
        k.box(m['olive'], 0, 1.3, 0.02, 1.2, 1.4, 0.04, 0.01)
        for i in range(8): k.box(m['black'], 0, 0.9 + i * 0.1, 0.045, 0.8, 0.04, 0.01)
k.export()
