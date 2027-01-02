import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ship import *

k = shipkit('neb-quarters', 21, clear_=0.6)
m = wornmats(k, '#5e625e', '#5a5e54')
wall = SC('hull', 'cell', tint='#6a6a60', macro=0.6, scale=0.8)
sheet = L('fabric', 'sheet', tint='#8a887e', grime=0.4)
blanket = L('fabric', 'blanket', tint='#5a4638', grime=0.3)
H = 2.6


def frame(w, h, y=0.1, d=0.06):
    o, i = rrect(w, h, 0.25), rrect(w - 0.16, h - 0.16, 0.18)
    R = lambda p, z: [(a, b + y + h / 2, z) for a, b in p]
    o2 = rrect(w - 0.03, h - 0.03, 0.24)
    k.loft(m['dark'], [R(o, 0), R(o, d - 0.015), R(o2, d), R(i, d + 0.02), R(i, 0)], smooth=False, caps=False)
    # the field inside the frame is split into plates
    for a, b in o[::2]: k.rod(m['steel'], (a * .96, b * .96 + y + h / 2, d), (a * .96, b * .96 + y + h / 2, d + .02), 0.014, 5)


def shellwall(l):
    k.box(wall, 0, H / 2, -0.05, l, H, 0.1)
    k.box(m['dark'], 0, 0.06, 0.02, l, 0.12, 0.05)
    k.rod(m['steel'], (-l / 2, H - 0.15, 0.1), (l / 2, H - 0.15, 0.1), 0.05, 10)
    k.rod(m['copper'], (-l / 2, H - 0.3, 0.06), (l / 2, H - 0.3, 0.06), 0.025, 8)
    for x in (-1.5, 0, 1.5):
        clamp(k, m['dark'], (x, H - 0.15, 0.1), (1, 0, 0), 0.05, (x, H - 0.15, 0))
        clamp(k, m['dark'], (x + .4, H - 0.3, 0.06), (1, 0, 0), 0.025, (x + .4, H - 0.3, 0))
    for s in (-1, 1): gusset(k, m['dark'], s * (l / 2 - 0.05), H, 0, 0.25, 0.03, flip=True)
    stains(k, -l / 2 + .4, l / 2 - .4, 0.5, 2.0, 0, 4)
    swag(k, m['hanks'], (-l / 2 + .2, H - .2, 0.14), (-0.2, H - .2, 0.14), 0.18, 3, 0.03, 0.009)


# ---- cell
k.span(m['plate'], -2.1, -0.1, -2.1, 2.1, 0, 2.2)
k.span(wall, -2.1, H, -2.1, 2.1, H + .1, 2.2)
for z in (-1.2, 0, 1.2): k.box(m['dark'], 0, H - 0.06, z, 4, 0.12, 0.1)
k.box(m['grate'], 0.4, 0.005, 0.2, 1.2, 0.01, 1.6)
for s in (-1, 1):
    k.box(m['dark'], 0.4 + s * 0.62, 0.008, 0.2, 0.04, 0.016, 1.68); k.box(m['dark'], 0.4, 0.008, 0.2 + s * 0.82, 1.2, 0.016, 0.04)
overhead(k, m, -1.9, -1.9, 1.9, 1.9, H - 0.1, 5, 0.14)
for z in (-1.2, 0, 1.2):
    for s in (-1, 1): gusset(k, m['dark'], s * 2, H - 0.1, z, 0.3, 0.03, -s * PI / 2, True)
# a grille in the ceiling lets a little light down
with k.at(0.8, H - 0.016, -0.6, pitch=PI / 2):
    recess(k, m['dark'], 0, 0, 0, 0.8, 0.7, 0.05, 0.04, E('grille', '#b4d4dc', 0.8))
    for i in range(7): k.box(m['dark'], -0.3 + i * 0.1, 0, 0.02, 0.03, 0.62, 0.03)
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
    decal(k, 'note', 0.45, 1.15, 0.012, 0.24, roll=0.08); decal(k, 'note', 0.75, 1.2, 0.012, 0.2, roll=-0.1)
    decal(k, 'leak', 1.3, 1.0, 0.012, 0.8); decal(k, 'tape', -0.2, 1.05, 0.012, 0.25)
    louvre(k, m['dark'], m['black'], -1.45, 0.5, 0, 0.6, 0.4)
    decal(k, 'rust', -1.45, 1.6, 0, 0.9)
with k.at(0, 0, -2):
    shellwall(4)
    with k.at(0.4, 0, 0): frame(1.6, 2.1)
    # cabinet
    k.blk(m['olive'], -0.45, 0, 0.22, 0.6, 1.3, 0.42, bev=0.015)
    for i in range(5):
        k.box(wall, -0.45, 0.18 + i * 0.24, 0.435, 0.52, 0.2, 0.02, 0.005); handle(k, m['steel'], -0.45, 0.17 + i * 0.24, 0.445, 0.16, 0.025)
        decal(k, 'label', -0.45, 0.235 + i * 0.24, 0.445, 0.1, 0.05, lift=0.003)
    k.blk(m['dark'], -0.45, 1.3, 0.22, 0.64, 0.025, 0.46, bev=0.006)
    decal(k, 's_cross', -0.45, 1.75, 0, 0.3)
    with k.at(-0.15, 0, 0.22, PI / 2): recess(k, m['dark'], 0, 0.65, 0, 0.32, 1.0, 0.025, 0.008)
    with k.detail(2):
        k.lathe(m['steel'], [(0.035, 0), (0.04, 0.1), (0.036, 0.1), (0.001, 0.08)], -0.6, 1.325, 0.25, 10)
        k.blk(m['cloth'], -0.35, 1.325, 0.2, 0.2, 0.05, 0.26, yaw=0.2); k.blk(blanket, -0.35, 1.375, 0.2, 0.17, 0.04, 0.22, yaw=-0.1)
        for i in range(4):
            a = i * PI / 2 + .4; k.rod(m['steel'], (-0.9, 0.08, 0.3), (-0.9 + math.cos(a) * .18, 0.02, 0.3 + math.sin(a) * .18), 0.01, 5)
    # IV bag
    k.rod(m['steel'], (-0.9, 0, 0.3), (-0.9, 2.0, 0.3), 0.012, 6); k.rod(m['steel'], (-1.05, 2.0, 0.3), (-0.75, 2.0, 0.3), 0.01, 4)
    k.rbox(M('ivbag', '#c8d0c0', 0.2), -1.02, 1.82, 0.3, 0.14, 0.22, 0.05, 0.02, 2)
    k.spline(m['cable2'], [(-1.02, 1.7, 0.3), (-1.0, 1.0, 0.4), (-1.2, 0.6, 0.7)], 0.005, 6, 3)
    # shelf with odds
    k.box(m['dark'], 0.4, 1.5, 0.14, 1.1, 0.03, 0.28)
    k.box(m['lamp'], 0.4, 1.48, 0.2, 0.8, 0.012, 0.04)
    for x in (0.0, 0.8): gusset(k, m['dark'], x, 1.485, 0.012, 0.2, 0.02, flip=True)
    decal(k, 'access', 0.15, 0.75, 0.012, 0.4); decal(k, 'note', 0.75, 1.15, 0.012, 0.24, roll=-0.06)
    decal(k, 'grime', 0.6, 0.6, 0.012, 0.6)
    for y in (0.4, 2.0): clamp(k, m['steel'], (1.6 if y < 1 else 1.3, y, 0.1), (0, 1, 0), 0.04, (1.6 if y < 1 else 1.3, y, 0))
    gauge(k, m, 1.8, 1.3, 0.0, 0.07)
    decal(k, 'leak', -1.4, 1.8, 0, 0.9)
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
    for s in (-1, 1):
        handle(k, m['steel'], 1.3 + s * .06, 1.0, 0.43, 0.16, 0.03, 0.008, True)
        decal(k, 'vent', 1.3 + s * .2, 0.35, 0.43, 0.22)
    decal(k, 's_num', 1.1, 1.3, 0.43, 0.16); decal(k, 'label', 1.5, 1.35, 0.43, 0.12)
    k.blk(m['dark'], 1.3, 1.9, 0.22, 0.84, 0.03, 0.46, bev=0.008)
    # a coat slumping off its hook
    with k.at(0.2, 1.8, 0.1, pitch=PI / 2):
        cushion(k, m['cloth2'], [(0, .06, -.03, .03), (.06, .16, -.06, .06), (.18, .24, -.07, .08), (.5, .23, -.07, .09), (.95, .26, -.06, .08), (1.0, .25, -.04, .05)], 14, 2.5)
        for s in (-1, 1):
            with k.at(s * .25, 0, .15, yaw=s * .06): cushion(k, m['cloth2'], [(0, .05, -.05, .05), (.1, .065, -.06, .06), (.6, .05, -.05, .05), (.64, .04, -.04, .04)], 8, 2.2)
    plate(k, m['dark'], 0.2, 1.8, 0.012, 0.8, 0.07, 0.015)
    decal(k, 'switches', -0.5, 1.24, 0.1, 0.22); decal(k, 'warn', -0.5, 1.7, 0.012, 0.16)
    junction(k, m, -1.4, 1.4, 0, 0.3, 0.4, 0.6)
    decal(k, 'rust', -1.4, 0.8, 0, 0.7)
    k.rod(m['steel'], (0.2, 1.8, 0), (0.2, 1.8, 0.15), 0.015, 5)
    k.box(m['dark'], -0.5, 1.3, 0.05, 0.3, 0.4, 0.1, 0.01); k.box(m['green'], -0.5, 1.4, 0.105, 0.04, 0.04, 0.01)
    k.cable(m['rubber'], (-0.5, 1.1, 0.05), (-0.2, 0.1, 0.05), 0.1, 0.012)
# south wall with doorway x 0.25..1.35
k.span(wall, -2.1, 0, 2.0, 0.25, H, 2.2); k.span(wall, 1.35, 0, 2.0, 2.1, H, 2.2); k.span(wall, 0.25, 2.3, 2.0, 1.35, H, 2.2)
hatch(k, m, 0.8, 0.05, 2.0, 1.1, 2.2, PI, door=False); hatch(k, m, 0.8, 0.05, 2.2, 1.1, 2.2, 0, door=False)
with k.at(-1.0, 0, 2.0, PI):
    crate(k, m, 0.4, 0, 0.3, (0.8, 0.5, 0.5)); k.rbox(blanket, 0.4, 0.58, 0.3, 0.6, 0.16, 0.4, 0.06, 2)
    k.box(m['steel'], -0.5, 1.5, 0.02, 0.4, 0.55, 0.02)
    recess(k, m['dark'], -0.5, 1.5, 0, 0.48, 0.63, 0.04, 0.04)
    stains(k, -0.7, 0.7, 0.6, 2.0, 0, 2)
    decal(k, 'leak', 0.5, 1.9, 0.012, 0.9); decal(k, 'note', 0.1, 1.3, 0.012, 0.25, roll=0.1)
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
        pillow(k, sheet, 0, 0.56, -0.78, 0.38, 0.14, 0.62, 0.9, 12, 6, yaw=PI / 2)
        with k.at(0.4, 0, 0, PI / 2):
            for i in range(3):
                plate(k, m['olive'], -0.62 + i * 0.62, 0.15, 0, 0.56, 0.22, 0.012)
                handle(k, m['steel'], -0.62 + i * 0.62, 0.17, 0.012, 0.14, 0.02)
        k.grid(blanket, lambda u, v: (-0.47 + u * 0.97 + max(0, u - .9) * 0.3, 0.52 + (0.035 + 0.05 * n3(u * 3, v * 3, 1.7)) * math.sin(v * PI) * (1 - sstep(.8, .95, u)) + 0.01 - max(0, u - .9) * 2.5, 0.15 + v * 0.85), 22, 18)
with k.group('prop_door', origin=(0.8, 0, 2.1)):
    with k.at(0.8, 0.05, 2.1): hatch_door(k, m, 1.1, 2.2)

# ---- corridor
k.span(m['grate'], -10.1, -0.1, 2.2, 10.1, 0, 4.3)
k.span(m['hull'], -10.1, H, 2.2, 10.1, H + .1, 4.3)
k.span(m['skin'], -10.1, 0, 4.2, 10.1, H, 4.3)
k.span(m['skin'], -10.1, 0, 2.1, -2.1, H, 2.2); k.span(m['skin'], 2.1, 0, 2.1, 10.1, H, 2.2)
for s in (-1, 1):
    k.span(m['hull'], s * 10, 0, 2.2, s * 10.1, H, 4.2)
    hatch(k, m, s * 10, 0, 3.2, 1.1, 2.1, -s * PI / 2)
for i in range(11):
    x = -10 + i * 2 + (0.0 if i != 5 else -0.6)
    if abs(x - 0.8) < 0.9: continue
    for z, d in ((2.2, 1), (4.2, -1)):
        k.box(m['dark'], x, H / 2, z + d * 0.06, 0.16, H, 0.14)
        k.beam(m['dark'], (x, H - 0.5, z + d * .06), (x, H - 0.06, z + d * .5), 0.14, 0.12)
        k.box(m['dark'], x, 0.1, z + d * 0.08, 0.24, 0.2, 0.18)
        with k.at(x, 0, z + d * 0.13, 0 if d > 0 else PI), k.detail(2):
            for y in (0.6, 1.0, 1.4, 1.8): bolt(k, m['steel'], 0, y, 0, 0.016)
    k.box(m['dark'], x, H - 0.07, 3.2, 0.16, 0.14, 2)
for x in (-7, -3, 5, 9):
    hatch(k, m, x, 0, 2.2, 1.0, 2.1, 0)
for x in (-5, 1, 7): hatch(k, m, x, 0, 4.2, 1.0, 2.1, PI)
for z, y, r, mt in ((2.75, 2.4, 0.07, m['steel']), (2.95, 2.42, 0.04, m['copper']), (3.6, 2.4, 0.09, m['rust']), (4.1, 0.3, 0.05, m['dark'])):
    k.rod(mt, (-10, y, z), (10, y, z), r, 10, cap=False)
    for i in range(7): flange(k, m['dark'], (-9 + i * 3, y, z), (1, 0, 0), r)
for i in range(10):
    for c in range(2): k.cable(k.pick([m['rubber'], m['cable']]), (-10 + i * 2, 2.45, 3.3 + c * .1), (-8 + i * 2, 2.45, 3.3 + c * .1), k.rand(.1, .25), 0.015, 6, 4)
for x in (-8, -4, 0, 4, 8): caged(k, m, x, 2.0, 4.2, PI, m['tube'])
for i in range(10):
    x = -10 + i * 2
    swag(k, m['hanks'], (x, 2.46, 2.45), (x + 2, 2.46, 2.5), k.rnd(.12, .25), 4, 0.05, 0.011)
    swag(k, m['hanks'], (x, 2.46, 3.95), (x + 2, 2.46, 3.9), k.rnd(.12, .25), 4, 0.05, 0.011)
with k.at(0, 0, 4.2, PI): stains(k, -9.5, 9.5, 0.6, 1.9, 0, 12)
with k.at(-6, 0, 2.2): stains(k, -3.5, 3.5, 0.6, 1.9, 0, 5)
with k.at(6, 0, 2.2): stains(k, -3.5, 3.5, 0.6, 1.9, 0, 5)
for x in (-1.0 - 4, 3.0):
    k.box(m['dark'], x, 1.3, 2.26, 0.5, 0.7, 0.12, 0.01); k.box(m['red'], x + .15, 1.55, 2.325, 0.04, 0.04, 0.01)
    k.pipe(m['steel'], [(x, 1.65, 2.26), (x, 2.3, 2.26), (x, 2.4, 2.7)], 0.02, 6)
for x in (-9, -1, 3, 9):
    with k.at(x, 0, 4.2, PI):
        k.box(m['olive'], 0, 1.3, 0.02, 1.2, 1.4, 0.04, 0.01)
        for i in range(8): k.box(m['black'], 0, 0.9 + i * 0.1, 0.045, 0.8, 0.04, 0.01)
        recess(k, m['dark'], 0, 1.25, 0.04, 0.92, 0.86, 0.04, 0.02)
        decal(k, k.any(['s_deck', 's_o2', 's_volt']), 0, 1.84, 0.04, 0.5)
        decal(k, 'grime', 0, 0.3, 0, 1.2, 0.5)
for x in (-5, 3):
    decal(k, 'switches', x - 0.05, 1.2, 2.32, 0.3); decal(k, 'warn', x - 0.1, 1.5, 2.32, 0.16)
    with k.at(x, 0, 2.2): decal(k, 'leak', 0.55, 1.7, 0, 0.6, 1.0); decal(k, 's_volt', 0, 0.65, 0, 0.6)
# open bays of the corridor; the one west of the cell stays bare for the sliding door
for x, z, yaw in ((7, 2.2, 0), (-7, 4.2, PI), (-3, 4.2, PI), (5, 4.2, PI)):
    with k.at(x, 0, z, yaw):
        hullwall(k, m, 1.8, 0.4, 2.3, [m['hull'], m['hull'], m['olive']], ('s_deck', 's_o2', 's_core', 's_bay'), (0.9, 0.95), 0.8)
for x in (-7, -3, 5, 9):
    for s in (-1, 1): decal(k, k.any(['leak', 'rust']), x + s * 0.78, 1.6, 2.2, 0.3, 1.2)
for x in (-5, 1, 7):
    with k.at(x, 0, 4.2, PI):
        for s in (-1, 1): decal(k, k.any(['leak', 'rust']), s * 0.78, 1.6, 0, 0.3, 1.2)
ceiling(k, [m['hull'], m['dark']], -10, 2.2, 10, 4.2, H, cell=(2.0, 1.0), stagger=0)
for i in range(-9, 10, 2): k.box(m['dark'], i, 0.006, 3.2, 0.05, 0.012, 2.0)
floormarks(k, 14, (-9, 2.7, 9, 3.7), 0.012, size=(0.7, 1.2))
floormarks(k, 5, (-0.4, -1.2, 1.4, 1.4), 0.012, ('scuff', 'grime'), (0.6, 1.1))
# loose gear in the corners
with k.detail(2, name='clutter'):
    coil(k, m['rubber'], -1.65, 0, 1.0, 0.18)
    sack(k, m['cloth2'], 1.78, 0, 0.55, 0.2, 1.2)
    toolbox(k, m['rust'], m['steel'], -0.6, 0, 1.82, 0.1, 0.9)
    for x, z in ((7.3, 2.45), (-9.3, 3.95), (-6.8, 3.95), (5.3, 3.95), (-5.3, 2.45), (9.4, 3.95)):
        k.any([lambda: toolbox(k, m['olive'], m['steel'], x, 0, z, k.rnd(-.2, .2)), lambda: coil(k, m['rubber'], x, 0, z, 0.18),
               lambda: jerrycan(k, m['rust'], x, 0, z, 0.1), lambda: bucket(k, m['steel'], x, 0, z, 0.13)])()
k.export()
