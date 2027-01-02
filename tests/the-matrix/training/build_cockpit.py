import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ship import *

k = shipkit('neb-cockpit', 31, 0.006, 0.5); k.micro_skip = {'vista'}
m = mats(lived=False)
H = 2.4
k.span(m['grate'], -1.9, -0.1, -2.6, 1.9, 0, 2.2)
k.span(m['hull'], -1.9, H, -2.6, 1.9, H + .1, 1.6)
k.span(m['hull'], -1.9, 0, -2.6, 1.9, H, -2.5)
hatch(k, m, 0, 0, -2.5, 1.0, 2.05, 0)
for s in (-1, 1):
    with k.at(s * 1.8, 0, -0.3, -s * PI / 2):
        k.box(m['hull'], 0, H / 2, -0.05, 4.6, H, 0.1)
        for i in range(5):
            x = -2.2 + i * 1.1
            k.box(m['dark'], x, H / 2, 0.06, 0.12, H, 0.14)
            k.beam(m['dark'], (x, H - 0.6, 0.06), (x, H, 0.6), 0.1, 0.1)
        k.rod(m['copper'], (-2.2, 2.0, 0.18), (2.2, 2.0, 0.18), 0.03, 6)
        k.rod(m['steel'], (-2.2, 0.25, 0.18), (2.2, 0.25, 0.18), 0.05, 8)
        for i in range(4): k.cable(m['rubber'], (-2.2 + i * 1.1, 2.2, 0.2), (-1.1 + i * 1.1, 2.2, 0.2), 0.25, 0.015, 6, 4)
        for i in range(4):
            x = -1.65 + i * 1.1
            plating(k, [m['hull'], m['hull'], m['dark']], x - 0.48, 0.35, x + 0.48, 1.9, 0, (0.96, 0.78), 0.012, 0.01, 0)
            clamp(k, m['dark'], (x, 2.0, 0.18), (1, 0, 0), 0.03, (x, 2.0, 0))
            clamp(k, m['dark'], (x, 0.25, 0.18), (1, 0, 0), 0.05, (x, 0.25, 0))
            decal(k, k.any(['leak', 'grime', 'rust']), x, 1.5, 0.014, 0.7)
        # the gap between the racks and the side console
        gx = -0.2 * s
        junction(k, m, gx, 1.3, 0.014, 0.24, 0.32, 0.4)
        decal(k, 'note', gx, 0.85, 0.014, 0.2, roll=0.1 * s)
    for z in (-1.9, -1.1):
        rack(k, m, s * 1.6, 0, z, 0.7, 1.9, 0.35, -s * PI / 2)
    # side consoles
    k.blk(m['dark'], s * 1.55, 0, 0.6, 0.5, 0.85, 1.8, bev=0.02)
    for i in range(3): crt(k, m, s * 1.6, 1.45 + (i % 2) * 0.3, -0.1 + i * 0.6, 0.4, 0.3, 0.2, -s * PI / 2, 0.15, cell=8 + i)
    for i in range(24): k.box(k.pick([m['cyan'], m['red'], m['green'], m['cable2'], m['black']]), s * (1.4 + (i % 3) * .1), 0.86, -0.2 + (i // 3) * 0.2, 0.05, 0.02, 0.08)
    with k.at(s * 1.3, 0, 0.6, -s * PI / 2):
        for j in range(3):
            x = -0.58 + j * 0.58
            plate(k, m['hull'], x, 0.45, 0, 0.54, 0.62, 0.012)
            if j == 1: louvre(k, m['dark'], m['black'], x, 0.45, 0.012, 0.4, 0.4)
            else:
                recess(k, m['dark'], x, 0.45, 0.012, 0.46, 0.54, 0.025, 0.008)
                decal(k, 'switches' if j else 'label', x, 0.58, 0.012, 0.3 if j else 0.16, None if j else 0.1)
                knobs(k, m['black'], x, 0.36, 0.012, 3, 0.1)
        k.rod(m['steel'], (-0.85, 0.82, 0.03), (0.85, 0.82, 0.03), 0.015, 8)
    with k.at(s * 1.5, 0.85, 0.6, -s * PI / 2, -PI / 2):
        for j in range(7): toggles(k, m['hull'], m['steel'], -0.7 + j * 0.2, 0, 0, 2, 0.05) if j % 2 else knobs(k, m['steel'], -0.7 + j * 0.2, 0, 0, 1)
    for i in range(3): k.rod(m['steel'], (s * 1.72, 0.85, -0.1 + i * 0.6), (s * 1.72, 1.4 + (i % 2) * 0.3, -0.1 + i * 0.6), 0.02, 6)
# windshield frame
for x in (-1.8, -0.9, 0, 0.9, 1.8):
    k.beam(m['dark'], (x, 0.95, 2.15), (x * 0.9, H, 1.5), 0.1 if x else 0.14, 0.14, 0.01)
k.box(m['dark'], 0, 1.0, 2.15, 3.7, 0.14, 0.2); k.box(m['dark'], 0, H, 1.5, 3.7, 0.16, 0.2)
k.box(m['dark'], 0, 1.75, 1.83, 3.5, 0.06, 0.08)
for x in (-1.8, -0.9, 0, 0.9, 1.8):
    k.box(m['steel'], x * 0.945, 1.75, 1.8, 0.16, 0.12, 0.06, 0.01, pitch=-0.42)
    k.box(m['dark'], x, 1.1, 2.08, 0.2, 0.12, 0.2, 0.015)
k.span(m['dark'], -1.9, 0, 2.1, 1.9, 1.0, 2.3)
# dashboard
k.side(m['dark'], [(2.15, 0), (1.45, 0), (1.45, 0.8), (1.3, 0.9), (1.35, 1.0), (1.9, 1.12), (2.15, 1.05)], 3.6)
for s in (-1, 1):
    for i in range(3):
        crt(k, m, s * (0.45 + i * 0.36), 1.02, 1.5 + 0.0, 0.28, 0.2, 0.15, PI, 0.9, cell=(8 + i + (s > 0) * 4) % 16)
    # yoke
    k.rod(m['steel'], (s * 0.7, 0.7, 1.45), (s * 0.7, 0.85, 1.08), 0.025, 8)
    k.spline(m['rubber'], [(s * .7 - .17, 0.95, 1.06), (s * .7 - .15, 0.83, 1.08), (s * .7 + .15, 0.83, 1.08), (s * .7 + .17, 0.95, 1.06)], 0.02, 5, 6)
    for i in range(10): k.box(k.pick([m['cyan'], m['warm'], m['red'], m['cable2']]), s * (0.35 + i * 0.12), 0.95, 1.31, 0.05, 0.03, 0.03)
    # gauges and switch banks along the top of the dash, panels and pedals below
    with k.at(s * 0.95, 1.085, 1.74, PI, -PI / 2 + 0.215):
        plate(k, m['hull'], 0, 0, 0, 1.0, 0.26, 0.01)
        for j in range(3): gauge(k, m, -0.36 + j * 0.16, 0, 0.01, 0.06)
        toggles(k, m['dark'], m['steel'], 0.27, 0.05, 0.01, 6, 0.05); knobs(k, m['black'], 0.27, -0.06, 0.01, 4, 0.08, 0.018)
    with k.at(s * 0.8, 0, 1.45, PI):
        recess(k, m['hull'], 0, 0.45, 0, 0.9, 0.6, 0.03, 0.015, m['black'])
        for q in (-1, 1):
            k.box(m['rubber'], q * 0.15 - 0.1 * s, 0.2, 0.15, 0.1, 0.16, 0.02, 0.005, pitch=-0.7)
            k.beam(m['dark'], (q * 0.15 - 0.1 * s, 0.2, 0.0), (q * 0.15 - 0.1 * s, 0.2, 0.15), 0.03)
        with k.detail(2):
            for j in range(4): k.spline(k.any([m['rubber'], m['cable'], m['cable2']]), [(-0.35 + j * .2, 0.74, 0.02), (-0.3 + j * .2, 0.5, 0.06), (-0.4 + j * .25, 0.3, 0.02)], 0.01, 4, 4)
    k.rod(m['rubber'], (s * 0.7, 0.7, 1.46), (s * 0.7, 0.74, 1.36), 0.06, 10, 0.03)
    k.box(m['dark'], s * 0.7, 0.85, 1.08, 0.1, 0.08, 0.06, 0.01)
    for q in (-1, 1): k.box(m['red'] if q > 0 else m['steel'], s * .7 + q * .17, 0.965, 1.06, 0.02, 0.015, 0.02)
# coaming along the top of the dash
k.rod(m['rubber'], (-1.8, 1.125, 1.9), (1.8, 1.125, 1.9), 0.025, 8)
# centre pedestal
k.blk(m['dark'], 0, 0, 1.2, 0.4, 0.75, 0.6, bev=0.02)
for i in range(3): k.rod(m['steel'], (-0.1 + i * .1, 0.75, 1.1), (-0.1 + i * .1, 0.9, 1.05), 0.01, 5); k.sphere(m['black'], -0.1 + i * .1, 0.9, 1.05, 0.025, 6, 4)
k.box(m['red'], 0.1, 0.77, 1.3, 0.08, 0.04, 0.08)
with k.at(0, 0.75, 1.2, PI, -PI / 2):
    plate(k, m['hull'], 0, 0, 0, 0.36, 0.54, 0.008)
    for i in range(3): plate(k, m['black'], -0.1 + i * .1, -0.1, 0.008, 0.02, 0.16, 0.004)
    toggles(k, m['dark'], m['steel'], 0, -0.23, 0.008, 5, 0.055)
    knobs(k, m['black'], 0.08, 0.1, 0.008, 2, 0.08)
    decal(k, 's_emp', 0, 0.21, 0.008, 0.2, 0.08)
with k.at(0, 0, 0.9, PI):
    louvre(k, m['hull'], m['black'], 0, 0.45, 0, 0.3, 0.3); decal(k, 'warn', 0, 0.18, 0, 0.14)
# overhead switch panel
with k.at(0, 2.25, 0.9, pitch=-0.25):
    k.box(m['dark'], 0, 0, 0, 1.6, 0.12, 0.9, 0.02)
    for i in range(60):
        x, z = -0.7 + (i % 12) * 0.127, -0.36 + (i // 12) * 0.18
        if k.r.random() < .5: k.box(k.pick([m['cyan'], m['warm'], m['red'], m['green']]), x, -0.065, z, 0.05, 0.01, 0.04)
        else: k.rod(m['steel'], (x, -0.06, z), (x, -0.11, z + .02), 0.008, 4)
    with k.at(0, -0.06, 0, pitch=PI / 2):
        recess(k, m['steel'], 0, 0, 0, 1.56, 0.88, 0.025, 0.015)
        for x in (-0.255, 0.253): plate(k, m['steel'], x, 0, 0, 0.02, 0.84, 0.012)
    for s in (-1, 1):
        with k.at(s * 0.8, 0, 0, s * PI / 2): handle(k, m['steel'], 0, 0, 0, 0.4, 0.05, 0.012)
for i in range(8): k.cable(k.pick([m['rubber'], m['cable']]), (k.rand(-1.6, 1.6), H, -2.4), (k.rand(-1, 1), H, 0.6), k.rand(.1, .3), 0.015, 8, 4)
fluoro(k, m, 0, H - 0.08, -1.3, 1.0)
ceiling(k, [m['hull'], m['dark']], -1.8, -2.5, 1.8, 1.5, H, cell=(0.9, 1.0), stagger=0)
for z in (-1.9, -0.7, 0.3): k.box(m['dark'], 0, H - 0.03, z, 3.6, 0.06, 0.1)
for s in (-1, 1):
    with k.at(s * 1.2, 0, -2.5):
        plating(k, m['hull'], -0.5, 0.1, 0.5, 2.3, 0, (1.0, 0.75), 0.012, 0.01, 0)
        if s < 0: wallkit(k, m, 0, 1.2, 0.014, 0.8, 1.2, ('s_deck', 's_emp'))
        else:
            decal(k, 's_deck', 0, 1.9, 0.014, 0.6); louvre(k, m['dark'], m['black'], 0, 0.5, 0.014, 0.5, 0.35)
            for j in range(3): decal(k, 'note', -0.25 + j * 0.25, 1.4 + (j % 2) * 0.08, 0.014, 0.2, roll=k.rnd(-.15, .15))
    k.box(m['dark'], s * 0.7, 0.01, 0.6, 0.06, 0.02, 1.0)
strip(k, 'hazard', (-0.6, -2.2), (0.6, -2.2), 0.12)
floormarks(k, 5, (-0.9, -1.8, 0.9, 0.6), 0.004, ('scuff', 'oil', 'grime'), (0.6, 1.0))
with k.detail(2, name='clutter'):
    coil(k, m['rubber'], -1.15, 0, -2.25, 0.16)
    toolbox(k, m['olive'], m['steel'], 1.15, 0, -2.32, 0.05, 0.8)
    offcuts(k, [m['steel'], m['dark']], 1.2, 0, -0.55, 3, 0.08)

with k.group('seat'):
    k.cyl(m['dark'], 0, 0, 0, 0.2, 0.05, 12); k.cyl(m['steel'], 0, 0.05, 0, 0.06, 0.3, 8)
    k.box(m['dark'], 0, 0.36, 0, 0.5, 0.06, 0.5, 0.01)
    k.rbox(m['pad'], 0, 0.42, 0.02, 0.48, 0.08, 0.48, 0.03)
    with k.at(0, 0.42, -0.24, pitch=-0.15):
        k.rbox(m['pad'], 0, 0.38, 0, 0.46, 0.76, 0.1, 0.04)
        k.box(m['dark'], 0, 0.4, -0.07, 0.5, 0.85, 0.05, 0.01)
        k.rbox(m['pad'], 0, 0.92, 0.02, 0.26, 0.2, 0.1, 0.04)
        for s in (-1, 1): k.rod(m['steel'], (s * .26, 0, -0.08), (s * .2, 1.05, -0.08), 0.02, 6)
        for y in (0.25, 0.5): k.box(m['dark'], 0, y, 0.05, 0.38, 0.006, 0.004)
        with k.at(0, 0, -0.095, PI):
            recess(k, m['steel'], 0, 0.4, 0, 0.4, 0.7, 0.025, 0.012)
            for y in (0.25, 0.55): plate(k, m['dark'], 0, y, 0, 0.3, 0.2, 0.02)
    for s in (-1, 1): k.rbox(m['pad'], s * 0.3, 0.64, 0, 0.07, 0.05, 0.36, 0.02, 2); k.rod(m['steel'], (s * .3, 0.38, -0.1), (s * .3, 0.62, -0.1), 0.015, 5)
with k.group('radar'):
    k.lathe(m['dark'], [(0.3, -0.1), (0.32, 0.05), (0.28, 0.1), (0.25, 0.06), (0.001, 0.06)], n=24)
    k.torus(m['cyan'], 0, 0.08, 0, 0.26, 0.012, 24, 4)
    for i, x, z, a in k.ring_of(6, 0.31): k.box(m['steel'], x, 0, z, 0.06, 0.16, 0.06, yaw=a)
    for i, x, z, a in k.ring_of(12, 0.295, 0.26): k.cyl(m['steel'], x, 0.07, z, 0.01, 0.015, 6)

# tunnel vista outside
with k.group('vista', noshadow=1):
    rock = L('concrete_dark', 'tunnel', tint='#3c4a52', grime=0.8)
    def tun(u, v):
        a = u * TAU; z = -20 + v * 320
        r = 34 + 3 * math.sin(z * 0.05) + 1.5 * math.sin(a * 5 + z * 0.1)
        return (math.cos(a) * r + 8 * math.sin(z * 0.012), math.sin(a) * r * 0.8 + 8, z)
    k.grid(rock, tun, 28, 40, flip=True)
    for i in range(16):
        z = 10 + i * 20; cx = 8 * math.sin(z * 0.012); r = 33 + 3 * math.sin(z * 0.05)
        k.tube(m['rust'], [(cx + math.cos(a) * r, 8 + math.sin(a) * r * 0.8, z) for a in [TAU * j / 24 for j in range(25)]], 1.0, 5)
    for i in range(30):
        a = k.rand(0.3, 2.8); z = k.rand(10, 250); r = 30
        x, y = 8 * math.sin(z * 0.012) + math.cos(a) * r, 8 + math.sin(a) * r * 0.8
        k.rod(rock, (x, y + 4, z), (x, y - k.rand(4, 12), z), k.rand(1, 2.5), 6, 0.1)
    for a in (3.6, 3.9, 5.6):
        k.tube(m['dark'], [(8 * math.sin(z * 0.012) + math.cos(a) * 29, 8 + math.sin(a) * 23, z) for z in range(-20, 300, 20)], 2.2, 8)
k.export()
