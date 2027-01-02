import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ship import *

k = Kit('tr-infirmary', 41)
m = mats()
red = L('linoleum', 'inf', tint='#70403a', grime=0.6, macro=0.6)


def shellroom(x0, z0, x1, z1, H, fl):
    k.span(fl, x0, -0.1, z0, x1, 0, z1); k.span(m['dark'], x0, H, z0, x1, H + .1, z1)
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    for x, z, l, yaw in ((cx, z0, x1 - x0, 0), (cx, z1, x1 - x0, PI), (x0, cz, z1 - z0, PI / 2), (x1, cz, z1 - z0, -PI / 2)):
        with k.at(x, 0, z, yaw):
            k.box(m['hull'], 0, H / 2, -0.05, l, H, 0.1)
            n = int(l / 1.6)
            for i in range(n + 1):
                xx = -l / 2 + i * l / n
                k.box(m['dark'], xx, H / 2, 0.08, 0.14, H, 0.16)
                if i < n:
                    k.box(k.pick([m['olive'], m['hull'], m['dark']]), xx + l / n / 2, 1.3, 0.02, l / n - 0.3, 2.0, 0.04, 0.01)
                    k.cable(m['rubber'], (xx, H - 0.3, 0.25), (xx + l / n, H - 0.3, 0.25), k.rand(.15, .4), 0.015, 6, 4)
            k.rod(m['steel'], (-l / 2, H - 0.5, 0.25), (l / 2, H - 0.5, 0.25), 0.06, 8)
            k.rod(m['copper'], (-l / 2, H - 0.7, 0.22), (l / 2, H - 0.7, 0.22), 0.03, 6)
    for i in range(int((x1 - x0) / 1.6)): k.box(m['dark'], x0 + 0.8 + i * 1.6, H - 0.1, cz, 0.15, 0.2, z1 - z0)


# ---------------- infirmary
shellroom(-4, -3.5, 4, 3.5, 3.4, red)
k.blk(m['dark'], 0, 0, 0, 0.5, 0.75, 1.0, bev=0.03); k.blk(m['dark'], 0, 0, 0, 0.9, 0.08, 1.6, bev=0.02)
k.blk(m['steel'], 0, 0.75, 0, 0.95, 0.08, 2.2, bev=0.02)
k.rbox(m['pad'], 0, 0.845, 0, 0.85, 0.11, 2.1, 0.04)
# gantry over the table
for s in (-1, 1):
    k.pipe(m['steel'], [(s * 1.6, 0, -1.6), (s * 1.6, 2.9, -1.6), (s * 1.6, 2.9, 1.6), (s * 1.6, 0, 1.6)], 0.04)
for z in (-1, -0.3, 0.4, 1.1):
    fluoro(k, m, 0, 2.85, z, 1.6)
    k.rod(m['steel'], (-1.6, 2.92, z), (1.6, 2.92, z), 0.025, 6)
for s in (-1, 1):
    fluoro(k, m, s * 1.45, 2.75, 0, 2.4, PI / 2, s * 0.5, em=m['lamp'] if s > 0 else None)
    crt(k, m, s * 1.75, 2.15, -1.75, 0.5, 0.38, 0.25, -s * 0.9, 0.2, cell=4 + (s > 0))
    k.rod(m['steel'], (s * 1.6, 2.15, -1.6), (s * 1.8, 2.15, -1.8), 0.03, 6)
    # light bars along the table's edge, as in the film
    k.rod(m['tube'], (s * 0.5, 0.8, -0.9), (s * 0.5, 0.8, 0.9), 0.014, 6)
    for i in range(4): k.cable(k.pick([m['rubber'], m['cable2']]), (s * 0.3, 0.5 + i * .05, -0.4), (s * 1.6, 0.1, -1.6 + i * .05), 0.3, 0.012, 8, 4)
# perimeter
for i in range(4): rack(k, m, -1.2 + i * 0.8, 0, -3.15, 0.75, 2.1, 0.5)
for x in (-2.6,):
    k.blk(m['steel'], x, 0, -3.1, 1.6, 0.9, 0.6, bev=0.01); k.box(m['steel'], x, 0.93, -3.05, 0.6, 0.04, 0.4)
    for i in range(14): k.rod(m['steel'], (x - .25 + i * .035, 0.96, -3.2), (x - .25 + i * .035, 0.96, -2.95), 0.004, 4); k.sphere(m['red'], x - .25 + i * .035, 0.96, -2.95, 0.01, 4, 3)
for i in range(3): tank(k, m, 3.6, 0, -2 + i * 0.7, 0.25, 1.6)
for i in range(3): crt(k, m, -3.75, 1.7, -0.8 + i * 0.9, 0.7, 0.5, 0.2, PI / 2, 0, cell=5 + i)
k.blk(m['olive'], -3.7, 0, 0.1, 0.5, 1.0, 3, bev=0.02)
hatch(k, m, 1.5, 0, 3.5, 1.1, 2.1, PI)
# Warm work lamps over the instrument tray, the tanks and the hatch.
fluoro(k, m, -2.6, 2.0, -3.3, 1.2, em=m['lamp']); k.box(m['dark'], -2.6, 2.05, -3.4, 0.1, 0.05, 0.2)
for x, y, z, a in ((3.95, 2.3, -1.3, -PI / 2), (2.6, 2.2, 3.45, PI), (-1.5, 2.2, 3.45, PI), (2.6, 2.2, -3.45, 0)): caged(k, m, x, y, z, a, m['warm'], 1.2)
crate(k, m, -2.5, 0, 3.0); crate(k, m, 3.4, 0, 2.8, yaw=1.2)
with k.group('needles'):
    for i in range(70):
        z = k.rand(-0.45, 0.85); w = 0.2 if z < 0.2 else 0.14
        x = k.rand(-w, w) if z < 0.2 else k.pick([-1, 1]) * k.rand(0.05, 0.16)
        y = 1.08 if z < 0.2 else 1.02
        d = V((x * 2, 1, k.rand(-.2, .2))).normalized() * 0.12
        p = V((x, y, z)); k.rod(m['steel'], p, p + d, 0.003, 3, cap=False); k.box(E('needle', '#ff5030', 3), *(p + d), 0.012, 0.012, 0.012)

# ---------------- winch bay
shellroom(6, -4, 14, 4, 5, m['grate'])
k.lathe(m['dark'], [(1.6, 0), (1.6, 0.12), (1.4, 0.12), (1.4, 0.01)], 10, 0, 0, 32)
k.cyl(m['black'], 10, 0, 0, 1.4, 0.01, 32)
for s in (-1, 1): ibeam(k, m['dark'], (6, 4.6, s * 0.8), (14, 4.6, s * 0.8), 0.25, 0.4)
with k.at(10, 4.1, 0, roll=PI / 2):
    k.cyl(m['steel'], 0, -0.7, 0, 0.4, 1.4, 20)
    for y in (-0.75, 0.7): k.cyl(m['dark'], 0, y, 0, 0.55, 0.06, 20)
    for i in range(14): k.torus(m['rubber'], 0, -0.65 + i * 0.1, 0, 0.41, 0.04, 16, 4)
for i in range(16):
    a = i * TAU / 16; r = k.rand(2.6, 3.6)
    x, z = 10 + math.cos(a) * r, math.sin(a) * r
    k.spline(k.pick([m['rubber'], m['cable'], m['rust']]), [(x, 5, z), (x + .1, 3.5, z), (x - .1, k.rand(1.8, 3), z + .1)], k.rand(.02, .06), 6, 5)
for x, z in ((7, -3.4), (13, -3.4), (7, 3.4)): crate(k, m, x, 0, z, (1, 0.8, 0.8), k.rand(0, 1))
for x in (8, 12): tank(k, m, x, 0, -3.6, 0.3, 2, m['rust'])
for x, z in ((8, 2), (12, -2), (12, 2.5)): caged(k, m, x if x else 0, 3, 4 if z > 0 else -4, PI if z > 0 else 0, m['tube'] if x == 8 else m['warm'], 1.5)
caged(k, m, 10, 2.6, -3.95, 0, m['warm'], 1.5); caged(k, m, 13.95, 2.6, 0, -PI / 2, m['warm'], 1.5)
with k.group('harness'):
    k.torus(m['steel'], 0, 0, 0, 0.35, 0.05, 16, 6); k.cyl(m['dark'], 0, 1.0, 0, 0.2, 0.4, 10)
    for i in range(4):
        a = i * PI / 2; k.rod(m['steel'], (math.cos(a) * .35, 0, math.sin(a) * .35), (math.cos(a) * .15, 1.0, math.sin(a) * .15), 0.03, 6)
    k.cyl(m['rubber'], 0, 1.4, 0, 0.03, 5, 6)
k.export()
