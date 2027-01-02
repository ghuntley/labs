import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ship import *

k = shipkit('tr-infirmary', 41, clear_=0.7)
m = wornmats(k, '#5c6266', '#5a605c')
red = L('linoleum', 'inf', tint='#5a3a38', grime=0.8, macro=0.8)


def shellroom(x0, z0, x1, z1, H, fl, marks, busy=()):
    k.span(fl, x0, -0.1, z0, x1, 0, z1); k.span(m['dark'], x0, H, z0, x1, H + .1, z1)
    cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
    for x, z, l, yaw in ((cx, z0, x1 - x0, 0), (cx, z1, x1 - x0, PI), (x0, cz, z1 - z0, PI / 2), (x1, cz, z1 - z0, -PI / 2)):
        with k.at(x, 0, z, yaw):
            k.box(m['skin'], 0, H / 2, -0.05, l, H, 0.1)
            n = int(l / 1.6)
            for i in range(n + 1):
                xx = -l / 2 + i * l / n
                k.box(m['dark'], xx, H / 2, 0.08, 0.14, H, 0.16)
                if i < n:
                    k.box(k.pick([m['olive'], m['hull'], m['dark']]), xx + l / n / 2, 1.3, 0.02, l / n - 0.3, 2.0, 0.04, 0.01)
                    k.cable(m['rubber'], (xx, H - 0.3, 0.25), (xx + l / n, H - 0.3, 0.25), k.rand(.15, .4), 0.015, 6, 4)
                    c, w = xx + l / n / 2, l / n - 0.3
                    wx, wz = x + math.cos(yaw) * c, z - math.sin(yaw) * c
                    if any(math.hypot(wx - a, wz - b) < r for a, b, r in busy): decal(k, k.any(['leak', 'rust', 'grime']), c, 1.7, 0.04, min(1.1, w * .9))
                    else:
                        plate(k, m['dark'], c, 1.2, 0.04, w, 0.03, 0.01)
                        wallkit(k, m, c, 1.75, 0.04, w - 0.1, 1.0, marks)
                        if k.q.random() < .5: wallkit(k, m, c, 0.75, 0.04, w - 0.1, 0.8, marks)
                        else: decal(k, k.any(['grime', 'scuff']), c, 0.75, 0.04, 0.6)
                    if H - 0.8 > 2.8: quadz(k, m['slat'] if i % 2 else m['dark'], xx + l / n / 2, (2.45 + H - 0.85) / 2, 0.02, l / n - 0.2, H - 3.3)
                    swag(k, m['hanks'], (xx, H - 0.25, 0.32), (xx + l / n, H - 0.25, 0.32), k.rnd(.2, .4), 3, 0.04, 0.011)
                    clamp(k, m['dark'], (c, H - 0.5, 0.25), (1, 0, 0), 0.06, (c, H - 0.5, 0))
                gusset(k, m['dark'], xx, H - 0.02, 0.16, 0.4, 0.03, flip=True)
            k.box(m['dark'], 0, 0.12, 0.04, l, 0.24, 0.08)
            k.rod(m['steel'], (-l / 2, H - 0.5, 0.25), (l / 2, H - 0.5, 0.25), 0.06, 8)
            k.rod(m['copper'], (-l / 2, H - 0.7, 0.22), (l / 2, H - 0.7, 0.22), 0.03, 6)
    for i in range(int((x1 - x0) / 1.6)): k.box(m['dark'], x0 + 0.8 + i * 1.6, H - 0.1, cz, 0.15, 0.2, z1 - z0)
    ceiling(k, [m['dark'], m['hull']], x0, z0, x1, z1, H, cell=(1.6, 1.4), gap=0.02, stagger=0)


# ---------------- infirmary
shellroom(-4, -3.5, 4, 3.5, 3.4, red, ('s_o2', 's_deck', 's_cross'),
          [(0, -3.5, 1.7), (-2.6, -3.5, 0.9), (2.6, -3.5, 0.5), (4, -1.3, 1.2), (-4, 0.1, 1.6), (1.5, 3.5, 0.8), (2.6, 3.5, 0.5), (-1.5, 3.5, 0.5)])
k.blk(m['dark'], 0, 0, 0, 0.5, 0.75, 1.0, bev=0.03); k.blk(m['dark'], 0, 0, 0, 0.9, 0.08, 1.6, bev=0.02)
k.blk(m['steel'], 0, 0.75, 0, 0.95, 0.08, 2.2, bev=0.02)
k.rbox(m['pad'], 0, 0.845, 0, 0.85, 0.11, 2.1, 0.04)
for s in (-1, 1):
    with k.at(s * 0.25, 0, 0, s * PI / 2):
        recess(k, m['steel'], 0, 0.42, 0, 0.8, 0.5, 0.03, 0.012)
        louvre(k, m['steel'], m['black'], -0.18, 0.42, 0, 0.3, 0.34, 5); decal(k, 's_cross', 0.18, 0.45, 0, 0.2)
    for z in (-0.7, 0.7): k.cyl(m['steel'], s * 0.38, 0.08, z, 0.02, 0.02, 6)
    for z in (-0.9, 0, 0.9): k.box(m['dark'], s * 0.49, 0.8, z, 0.05, 0.05, 0.04)
    for z in (-1.6, 1.6):
        k.cyl(m['dark'], s * 1.6, 0, z, 0.1, 0.04, 12); k.cyl(m['dark'], s * 1.6, 1.2, z, 0.055, 0.08, 10)
        k.beam(m['steel'], (s * 1.6, 2.5, z), (s * 1.6, 2.9, z * 0.75), 0.03)
    # instrument rail along the gantry
    k.box(m['dark'], s * 1.6, 2.98, 0, 0.1, 0.06, 2.6)
    with k.detail(2):
        for z in (-1.0, -0.3, 0.4, 1.1): k.box(m['dark'], s * 1.6, 2.92, z, 0.12, 0.1, 0.1)
        k.spline(m['rubber'], [(s * 1.6, 3.02, -1.3), (s * 1.62, 3.05, 0), (s * 1.6, 3.02, 1.3), (s * 1.66, 2.0, 1.66), (s * 1.66, 0.05, 1.66)], 0.015, 5, 5)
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
for i in range(4): openrack(k, m, -1.2 + i * 0.8, 0, -3.15, 0.72, 2.1, 0.5)
overhead(k, m, -3.8, -3.3, 3.8, 3.3, 3.2, 10, 0.25)
for s in (-1, 1):
    for i in range(3): swag(k, m['hanks'], (s * 1.6, 2.9, -1.5 + i), (s * 1.6, 2.9, -0.5 + i), 0.3, 4, 0.04, 0.01)
    run(k, m['hanks'], [(s * 1.65, 2.9, -1.6), (s * 1.68, 1.5, -1.62), (s * 1.7, 0.1, -1.7), (s * 1.3, 0.02, -2.8)], 4, 0.03, 0.01)
for x in (-2.6,):
    k.blk(m['steel'], x, 0, -3.1, 1.6, 0.9, 0.6, bev=0.01); k.box(m['steel'], x, 0.93, -3.05, 0.6, 0.04, 0.4)
    for i in range(14): k.rod(m['steel'], (x - .25 + i * .035, 0.96, -3.2), (x - .25 + i * .035, 0.96, -2.95), 0.004, 4); k.sphere(m['red'], x - .25 + i * .035, 0.96, -2.95, 0.01, 4, 3)
    for j in range(2):
        for r_ in range(3):
            cx, cy = x - 0.38 + j * 0.76, 0.2 + r_ * 0.26
            plate(k, m['hull'], cx, cy, -2.8, 0.7, 0.23, 0.012); handle(k, m['steel'], cx, cy + 0.03, -2.788, 0.2, 0.025)
            decal(k, 'label', cx - 0.22, cy - 0.04, -2.788, 0.1, 0.06, lift=0.003)
    # wall cabinet over the tray
    k.box(m['hull'], x, 1.55, -3.36, 1.4, 0.6, 0.2, 0.012)
    for s in (-1, 1):
        plate(k, m['olive'], x + s * 0.34, 1.55, -3.26, 0.64, 0.52, 0.01); handle(k, m['dark'], x + s * 0.08, 1.5, -3.25, 0.12, 0.025, 0.007, True)
    decal(k, 's_cross', x - 0.36, 1.58, -3.25, 0.24); decal(k, 'note', x + 0.36, 1.58, -3.25, 0.24, roll=0.05)
    with k.detail(2):
        for j in range(5):
            bx, bz = x + 0.45 + (j % 3) * 0.1, -3.25 + (j // 3) * 0.12
            k.lathe(k.any([m['copper'], m['steel'], m['cloth']]), [(0.035, 0), (0.035, 0.12), (0.015, 0.16), (0.015, 0.2), (0.001, 0.2)], bx, 0.9, bz, 8)
        k.lathe(m['steel'], [(0.05, 0), (0.1, 0.06), (0.095, 0.06), (0.001, 0.01)], x - 0.55, 0.9, -3.05, 12)
        k.rbox(m['cloth'], x - 0.55, 0.93, -3.25, 0.25, 0.06, 0.18, 0.02, 1)
for i in range(3):
    tank(k, m, 3.6, 0, -2 + i * 0.7, 0.25, 1.6)
    wrap_decal(k, 's_o2', 3.6, -2 + i * 0.7, 0.25, 1.0, -PI / 2, 0.34)
    k.pipe(m['copper'], [(3.6, 1.7, -2 + i * 0.7), (3.6, 2.0, -2 + i * 0.7), (3.85, 2.0, -2 + i * 0.7)], 0.025, 6)
    with k.at(3.6, 0, -2 + i * 0.7, -PI / 2): gauge(k, m, 0, 0.65, 0.245, 0.06)
k.rod(m['copper'], (3.85, 2.0, -2.2), (3.85, 2.0, -0.4), 0.03, 6)
for i in range(3): crt(k, m, -3.75, 1.7, -0.8 + i * 0.9, 0.7, 0.5, 0.2, PI / 2, 0, cell=5 + i)
k.blk(m['olive'], -3.7, 0, 0.1, 0.5, 1.0, 3, bev=0.02)
k.blk(m['steel'], -3.68, 1.0, 0.1, 0.56, 0.04, 3.06, bev=0.01)
with k.at(-3.45, 0, 0.1, PI / 2):
    for j in range(5):
        cx = -1.16 + j * 0.58
        plate(k, m['hull'], cx, 0.52, 0, 0.54, 0.8, 0.012)
        if j % 2: louvre(k, m['dark'], m['black'], cx, 0.5, 0.012, 0.36, 0.5)
        else: handle(k, m['steel'], cx + 0.2, 0.7, 0.012, 0.14, 0.025, 0.008, True); decal(k, k.any(['label', 's_cross', 'warn']), cx - 0.05, 0.7, 0.012, 0.16)
with k.at(-3.62, 1.04, 0.1, PI / 2, -PI / 2):
    for j in range(3):
        cx = -0.9 + j * 0.9
        plate(k, m['dark'], cx, 0, 0, 0.7, 0.3, 0.02)
        toggles(k, m['hull'], m['steel'], cx - 0.12, 0.05, 0.02, 5, 0.05); knobs(k, m['black'], cx + 0.2, 0.05, 0.02, 2, 0.08)
        decal(k, 'switches', cx, -0.07, 0.02, 0.3, 0.1)
hatch(k, m, 1.5, 0, 3.5, 1.1, 2.1, PI)
# Warm work lamps over the instrument tray, the tanks and the hatch.
fluoro(k, m, -2.6, 2.0, -3.3, 1.2, em=m['lamp']); k.box(m['dark'], -2.6, 2.05, -3.4, 0.1, 0.05, 0.2)
for x, y, z, a in ((3.95, 2.3, -1.3, -PI / 2), (2.6, 2.2, 3.45, PI), (-1.5, 2.2, 3.45, PI), (2.6, 2.2, -3.45, 0)): caged(k, m, x, y, z, a, m['warm'], 1.2)
crate(k, m, -2.5, 0, 3.0); crate(k, m, 3.4, 0, 2.8, yaw=1.2)
# privacy curtain drawn back in the corner
curt = L('curtain', 'inf', tint='#7a8a84', sss=0.6, pom=False)
k.rod(m['steel'], (-3.9, 2.5, 2.0), (-1.6, 2.5, 2.0), 0.015, 6); k.rod(m['steel'], (-1.6, 2.5, 2.0), (-1.6, 3.4, 2.0), 0.01, 4)
k.grid(curt, lambda u, v: (-3.85 + u * 0.8 * (0.8 + 0.2 * v), 0.25 + v * 2.22, 2.0 + 0.06 * math.sin(u * TAU * 6)), 36, 4)
for i in range(7): k.box(m['steel'], -3.85 + i * 0.13, 2.48, 2.0, 0.01, 0.05, 0.04)
floormarks(k, 12, (-3, -2.5, 3, 2.8), 0, ('scuff', 'grime', 'scuff', 'spill'), (0.5, 1.3))
strip(k, 'hazard', (0.9, 3.1), (2.1, 3.1), 0.12)
keep_box(k, -2.3, -2.6, 2.3, 2.4); keep_box(k, 0.7, 2.2, 2.3, 3.6); keep_box(k, -4, -3.5, 1.7, -2.6); keep_box(k, -4, -1.5, -3.3, 1.7); keep_box(k, 3.2, -2.4, 4, -0.2)
keep_clear(k, (-2.5, 3.0, 0.5), (3.4, 2.8, 0.5))
def medjunk(x, y, z):
    r = k.q.random()
    if r < .3: gasbottle(k, m['hull'], m['copper'], x, y, z, 0.1, 1.1)
    elif r < .55: carton(k, m['cloth'], x, y, z, (0.4, 0.3, 0.3), k.rnd(0, 3)); carton(k, m['cloth'], x, y + .3, z, (0.3, 0.2, 0.25), k.rnd(0, 3))
    elif r < .75: bucket(k, m['steel'], x, y, z)
    else: sack(k, m['cloth'], x, y, z, 0.25, k.rnd(0, 3))
scatter(k, 7, lambda: k.any([along_wall(k, (3.6, 3.45), (-3.6, 3.45), 0.3, 0.25), along_wall(k, (3.95, 3.2), (3.95, -3.2), 0.3, 0.25)])(), medjunk, 0.1, 0.6)
with k.group('needles'):
    for i in range(70):
        z = k.rand(-0.45, 0.85); w = 0.2 if z < 0.2 else 0.14
        x = k.rand(-w, w) if z < 0.2 else k.pick([-1, 1]) * k.rand(0.05, 0.16)
        y = 1.08 if z < 0.2 else 1.02
        d = V((x * 2, 1, k.rand(-.2, .2))).normalized() * 0.12
        p = V((x, y, z)); k.rod(m['steel'], p, p + d, 0.003, 3, cap=False); k.box(E('needle', '#ff5030', 3), *(p + d), 0.012, 0.012, 0.012)

# ---------------- winch bay
shellroom(6, -4, 14, 4, 5, m['grate'], ('s_bay', 's_deck', 's_volt'), [(8, -4, .5), (12, -4, .6), (10, -4, .5), (14, 0, .5), (8, 4, .5), (12, 4, .5)])
k.lathe(m['dark'], [(1.6, 0), (1.6, 0.12), (1.4, 0.12), (1.4, 0.01)], 10, 0, 0, 32)
k.cyl(m['black'], 10, 0, 0, 1.4, 0.01, 32)
for s in (-1, 1): ibeam(k, m['dark'], (6, 4.6, s * 0.8), (14, 4.6, s * 0.8), 0.25, 0.4)
overhead(k, m, 6.3, -3.7, 13.7, 3.7, 4.7, 12, 0.6, (1.5, 3))
for i, x, z, a in k.ring_of(16, 1.5, cx=10): k.cyl(m['steel'], x, 0.12, z, 0.025, 0.025, 6)
# winch carriage and motor
for s in (-1, 1):
    k.box(m['olive'], 10 + s * 0.85, 4.2, 0, 0.1, 0.9, 1.9, 0.02)
    for z in (-0.8, 0.8): k.rod(m['steel'], (10 + s * 0.75, 4.35, z), (10 + s * 0.95, 4.35, z), 0.12, 12)
k.rod(m['olive'], (10.9, 4.1, 0), (11.6, 4.1, 0), 0.3, 16)
for i in range(6): k.rod(m['dark'], (11.0 + i * 0.1, 4.1, 0), (11.04 + i * 0.1, 4.1, 0), 0.33, 16, cap=False)
k.box(m['dark'], 10, 4.75, 0, 2.0, 0.12, 1.9)
# control stand by the wall
with k.at(13.5, 0, 1.8, -PI / 2):
    k.blk(m['dark'], 0, 0, 0, 0.8, 1.0, 0.5, bev=0.02)
    with k.at(0, 1.0, 0, pitch=-PI / 2):
        plate(k, m['hull'], 0, 0, 0, 0.7, 0.42, 0.015); gauge(k, m, -0.2, 0.05, 0.015, 0.08); toggles(k, m['dark'], m['steel'], 0.12, 0.08, 0.015, 5)
        k.rod(m['steel'], (0.1, -0.1, 0), (0.1, -0.05, 0.25), 0.012, 6); k.sphere(m['black'], 0.1, -0.05, 0.26, 0.035, 8, 5)
        bolt(k, m['red'], -0.2, -0.12, 0.015, 0.04)
    decal(k, 'hazard', 0, 0.8, 0.25, 0.7); decal(k, 's_bay', 0, 0.5, 0.25, 0.5)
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
for i in range(14):
    a, r = k.rnd(0, TAU), k.rnd(2.6, 3.4)
    floor_decal(k, k.any(['oil', 'grime', 'scuff']), 10 + math.cos(a) * r, math.sin(a) * r, k.rnd(0.9, 1.3), yaw=a, y=0.004)
keep_clear(k, (10, 0, 2.9), (7, -3.4, .7), (13, -3.4, .7), (7, 3.4, .7), (8, -3.6, .4), (12, -3.6, .4), (13.5, 1.8, .6))
scatter(k, 12, (6.4, -3.6, 13.6, 3.6), lambda x, y, z: shipjunk(k, m, x, y, z), 0.1, 0.6)
scatter(k, 6, (6.4, -3.6, 13.6, 3.6), lambda x, y, z: shipjunk(k, m, x, y, z, False), 0.0, 0.5, tier=3)
for x, z in ((8, 2), (12, -2), (12, 2.5)): caged(k, m, x if x else 0, 3, 4 if z > 0 else -4, PI if z > 0 else 0, m['tube'] if x == 8 else m['warm'], 1.5)
caged(k, m, 10, 2.6, -3.95, 0, m['warm'], 1.5); caged(k, m, 13.95, 2.6, 0, -PI / 2, m['warm'], 1.5)
with k.group('harness'):
    k.torus(m['steel'], 0, 0, 0, 0.35, 0.05, 16, 6); k.cyl(m['dark'], 0, 1.0, 0, 0.2, 0.4, 10)
    for i in range(4):
        a = i * PI / 2; k.rod(m['steel'], (math.cos(a) * .35, 0, math.sin(a) * .35), (math.cos(a) * .15, 1.0, math.sin(a) * .15), 0.03, 6)
    k.cyl(m['rubber'], 0, 1.4, 0, 0.03, 5, 6)
k.export()
