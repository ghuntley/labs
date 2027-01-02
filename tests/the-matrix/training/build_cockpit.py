import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ship import *

k = Kit('neb-cockpit', 31)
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
    for z in (-1.9, -1.1):
        rack(k, m, s * 1.6, 0, z, 0.7, 1.9, 0.35, -s * PI / 2)
    # side consoles
    k.blk(m['dark'], s * 1.55, 0, 0.6, 0.5, 0.85, 1.8, bev=0.02)
    for i in range(3): crt(k, m, s * 1.6, 1.45 + (i % 2) * 0.3, -0.1 + i * 0.6, 0.4, 0.3, 0.2, -s * PI / 2, 0.15, cell=8 + i)
    for i in range(24): k.box(k.pick([m['cyan'], m['red'], m['green'], m['cable2'], m['black']]), s * (1.4 + (i % 3) * .1), 0.86, -0.2 + (i // 3) * 0.2, 0.05, 0.02, 0.08)
# windshield frame
for x in (-1.8, -0.9, 0, 0.9, 1.8):
    k.beam(m['dark'], (x, 0.95, 2.15), (x * 0.9, H, 1.5), 0.1 if x else 0.14, 0.14, 0.01)
k.box(m['dark'], 0, 1.0, 2.15, 3.7, 0.14, 0.2); k.box(m['dark'], 0, H, 1.5, 3.7, 0.16, 0.2)
k.box(m['dark'], 0, 1.75, 1.83, 3.5, 0.06, 0.08)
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
# centre pedestal
k.blk(m['dark'], 0, 0, 1.2, 0.4, 0.75, 0.6, bev=0.02)
for i in range(3): k.rod(m['steel'], (-0.1 + i * .1, 0.75, 1.1), (-0.1 + i * .1, 0.9, 1.05), 0.01, 5); k.sphere(m['black'], -0.1 + i * .1, 0.9, 1.05, 0.025, 6, 4)
k.box(m['red'], 0.1, 0.77, 1.3, 0.08, 0.04, 0.08)
# overhead switch panel
with k.at(0, 2.25, 0.9, pitch=-0.25):
    k.box(m['dark'], 0, 0, 0, 1.6, 0.12, 0.9, 0.02)
    for i in range(60):
        x, z = -0.7 + (i % 12) * 0.127, -0.36 + (i // 12) * 0.18
        if k.r.random() < .5: k.box(k.pick([m['cyan'], m['warm'], m['red'], m['green']]), x, -0.065, z, 0.05, 0.01, 0.04)
        else: k.rod(m['steel'], (x, -0.06, z), (x, -0.11, z + .02), 0.008, 4)
for i in range(8): k.cable(k.pick([m['rubber'], m['cable']]), (k.rand(-1.6, 1.6), H, -2.4), (k.rand(-1, 1), H, 0.6), k.rand(.1, .3), 0.015, 8, 4)
fluoro(k, m, 0, H - 0.08, -1.3, 1.0)

with k.group('seat'):
    k.cyl(m['dark'], 0, 0, 0, 0.2, 0.05, 12); k.cyl(m['steel'], 0, 0.05, 0, 0.06, 0.3, 8)
    k.box(m['dark'], 0, 0.36, 0, 0.5, 0.06, 0.5, 0.01)
    k.rbox(m['pad'], 0, 0.42, 0.02, 0.48, 0.08, 0.48, 0.03)
    with k.at(0, 0.42, -0.24, pitch=-0.15):
        k.rbox(m['pad'], 0, 0.38, 0, 0.46, 0.76, 0.1, 0.04)
        k.box(m['dark'], 0, 0.4, -0.07, 0.5, 0.85, 0.05, 0.01)
        k.rbox(m['pad'], 0, 0.92, 0.02, 0.26, 0.2, 0.1, 0.04)
        for s in (-1, 1): k.rod(m['steel'], (s * .26, 0, -0.08), (s * .2, 1.05, -0.08), 0.02, 6)
    for s in (-1, 1): k.rbox(m['pad'], s * 0.3, 0.64, 0, 0.07, 0.05, 0.36, 0.02, 2); k.rod(m['steel'], (s * .3, 0.38, -0.1), (s * .3, 0.62, -0.1), 0.015, 5)
with k.group('radar'):
    k.lathe(m['dark'], [(0.3, -0.1), (0.32, 0.05), (0.28, 0.1), (0.25, 0.06), (0.001, 0.06)], n=24)
    k.torus(m['cyan'], 0, 0.08, 0, 0.26, 0.012, 24, 4)
    for i, x, z, a in k.ring_of(6, 0.31): k.box(m['steel'], x, 0, z, 0.06, 0.16, 0.06, yaw=a)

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
