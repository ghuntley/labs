import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ship import *

k = shipkit('neb-core', 11)
k.micro_min = 0.035; k.micro_skip = {'wreck'}
m = mats()
H = 6.0
# octagonal hull outline
C = 6.5
OUTL = [(-C, -8.1), (C, -8.1), (8.1, -C), (8.1, C), (C, 8.1), (-C, 8.1), (-8.1, C), (-8.1, -C)]
# Wall bays left open by the machinery along the hull.
OPEN = [(8.1, -5.4), (8.1, 5.4), (-8.1, 5.4), (-8.1, -1.1), (5.4, 8.1), (-3.25, 8.1)]

# ---------------------------------------------------------------- floor
k.extrude(m['plate'], OUTL, 0.1, -0.1)
# radial grating channels and rings
for i, x, z, a in k.ring_of(12, 5.6, PI / 12):
    with k.at(x, 0, z, a):
        k.box(m['grate'], 0, 0.004, 0, 0.9, 0.012, 3.2)
        for s in (-1, 1): k.box(m['dark'], s * 0.47, 0.008, 0, 0.05, 0.02, 3.2)
for R in (2.3, 5.0):
    k.lathe(m['dark'], [(R + 0.08, 0), (R + 0.08, 0.015), (R - 0.08, 0.015), (R - 0.08, 0)], n=48, smooth=False)
k.lathe(m['grate'], [(2.25, 0.01), (1.5, 0.01)], n=40, smooth=False)
for i in range(40):
    x, z = k.rand(-7, 7), k.rand(-7, 7)
    if math.hypot(x, z) < 2.5 or abs(x) + abs(z) > 13: continue
    k.box(k.pick([m['dark'], m['rust'], m['hull']]), x, 0.003, z, k.rand(.4, 1.4), 0.008, k.rand(.4, 1.4), yaw=k.pick([0, PI / 2]))

# ---------------------------------------------------------------- hull walls
for i in range(8):
    a, b = OUTL[i], OUTL[(i + 1) % 8]
    dx, dz = b[0] - a[0], b[1] - a[1]; l = math.hypot(dx, dz)
    yaw = math.atan2(-dz, dx)  # local +Z points inward
    cx, cz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    with k.at(cx, 0, cz, yaw):
        k.box(m['hull'], 0, 2, -0.1, l + 0.2, 4, 0.2)
        # sloped upper hull
        k.quad(m['hull'], (-l / 2 - .1, 4, 0), (l / 2 + .1, 4, 0), (l / 2 + .1, H, 1.6), (-l / 2 - .1, H, 1.6), uv=None)
        k.box(m['dark'], 0, 0.15, 0.05, l, 0.3, 0.12)
        k.box(m['dark'], 0, 2.6, 0.06, l, 0.12, 0.14)
        k.box(m['dark'], 0, 4.0, 0.08, l, 0.2, 0.2)
        n = max(1, round(l / 2.2))
        for j in range(n + 1):
            x = -l / 2 + l * j / n
            ibeam(k, m['dark'], (x, 0, 0.15), (x, 4, 0.15), 0.18, 0.25)
            ibeam(k, m['dark'], (x, 4, 0.15), (x, H, 1.75), 0.18, 0.25)
            if j < n:
                xm, w = x + l / n / 2, l / n
                k.box(k.pick([m['olive'], m['hull'], m['dark'], m['rust']]), xm, 1.45, 0.02, w - 0.5, 1.8, 0.04, 0.015)
                k.box(m['dark'], xm, 3.3, 0.02, w - 0.5, 1.0, 0.04)
                for v in range(6): k.box(m['black'], xm, 3.0 + v * 0.12, 0.045, w * 0.5, 0.05, 0.02)
                rivets(k, m['steel'], (xm - w / 2 + .32, 0.62, 0.04), (xm + w / 2 - .32, 0.62, 0.04), 0.4)
                rivets(k, m['steel'], (xm - w / 2 + .32, 2.28, 0.04), (xm + w / 2 - .32, 2.28, 0.04), 0.4)
                # seamed plating on the sloped hull and fittings in the open bays
                with k.at(xm, 4, 0, pitch=math.atan2(1.6, 2.0)):
                    plating(k, [m['hull'], m['hull'], m['dark']], -w / 2 + .12, 0.15, w / 2 - .12, 2.45, 0, (1.0, 1.1), 0.02, 0.015, 0)
                wx, wz = cx + math.cos(yaw) * xm, cz - math.sin(yaw) * xm
                if any(math.hypot(wx - a, wz - b) < 1.0 for a, b in OPEN): wallkit(k, m, xm, 1.45, 0.04, w - 0.6, 1.5, ('s_core', 's_deck', 's_volt', 's_o2'))
                else: decal(k, k.any(['leak', 'rust', 'grime']), xm, 1.6, 0.04, 1.4, flip=k.q.random() < .5)
                gusset(k, m['dark'], x, 0.3, 0.28, 0.3, 0.03)
        # pipe runs
        for yy, r, mt in ((2.85, 0.09, m['steel']), (3.1, 0.06, m['copper']), (3.75, 0.14, m['rust']), (0.45, 0.07, m['dark'])):
            k.rod(mt, (-l / 2, yy, 0.42), (l / 2, yy, 0.42), r, 10, cap=False)
            for j in range(n): flange(k, m['dark'], (-l / 2 + l * (j + .5) / n, yy, 0.42), (1, 0, 0), r)
        for j in range(n):
            x0 = -l / 2 + l * j / n
            for c in range(2):
                k.cable(k.pick([m['rubber'], m['cable'], m['cable2']]), (x0, 3.9, 0.5 + c * .05), (x0 + l / n, 3.9, 0.5 + c * .05), k.rand(.2, .6), 0.018, 7, 4)

# ceiling
k.extrude(m['dark'], [(x * 0.85, z * 0.85) for x, z in OUTL], 0.1, H)
for i, x, z, a in k.ring_of(16, 4.3):
    with k.at(x, 0, z, a):
        k.box(m['dark'], 0, H - 0.2, 0, 0.16, 0.4, 5.4)
        k.box(m['steel'], 0, H - 0.42, 0, 0.3, 0.04, 5.4)
for R in (3.2, 5.2):
    k.torus(m['rust'], 0, H - 0.6, 0, R, 0.12, 40, 8)
    k.torus(m['copper'], 0, H - 0.75, 0, R + 0.3, 0.05, 40, 6)
for i in range(30):
    a0 = k.rand(0, TAU); a1 = a0 + k.rand(0.4, 1.2); r0, r1 = k.rand(1.5, 6.5), k.rand(2, 6.8)
    k.cable(k.pick([m['rubber'], m['cable'], m['cable2']]), (math.sin(a0) * r0, H - 0.4, math.cos(a0) * r0), (math.sin(a1) * r1, H - 0.4, math.cos(a1) * r1), k.rand(.3, 1.3), k.rand(.012, .035), 9, 4, 0.1)

# ---------------------------------------------------------------- the core
k.lathe(m['dark'], [(1.75, 0), (1.75, 0.25), (1.6, 0.35), (1.5, 0.35), (1.5, 0.9), (1.2, 1.0)], n=32, smooth=False)
k.cyl(m['black'], 0, 0.9, 0, 0.95, 5.1, 24)
for y in (1.0, 2.4, 3.6, 4.8):
    k.lathe(m['steel'], [(0.9, y), (1.45, y), (1.5, y + 0.05), (1.5, y + 0.15), (1.45, y + 0.2), (0.9, y + 0.2)], n=32)
for i, x, z, a in k.ring_of(12, 1.3):
    k.rod(m['steel'] if i % 2 else m['copper'], (x, 0.3, z), (x, H, z), 0.07 if i % 2 else 0.045, 8, cap=False)
    with k.at(0, 0, 0, a + PI / 12):
        # stacked modules
        y = 1.22
        while y < 4.6:
            if 2.3 < y < 2.62 or 3.5 < y < 3.82: y += 0.32; continue
            h = k.pick([0.18, 0.25, 0.35])
            k.box(k.pick([m['hull'], m['dark'], m['olive'], m['steel']]), 0, y + h / 2, 1.12, 0.48, h - 0.02, 0.4, 0.01)
            t = k.r.random()
            if t < 0.4:
                for q in range(5): k.box(k.pick([m['green'], m['cyan'], m['warm'], m['red']]), -0.16 + q * 0.08, y + h / 2, 1.325, 0.03, 0.02, 0.01)
            elif t < 0.6:
                c = k.r.randrange(16); cu, cv = (c % 4) / 4, (c // 4) / 4
                k.panel(m['screen'], 0, y + h / 2, 1.325, 0.36, h - 0.08, uv=[(cu, cv), (cu + .25, cv), (cu + .25, cv + .25), (cu, cv + .25)])
            else:
                for q in range(3): k.box(m['black'], 0, y + 0.05 + q * 0.05, 1.325, 0.36, 0.02, 0.01)
                if h > .3: decal(k, k.any(['label', 'warn']), 0.13, y + h - 0.09, 1.32, 0.1)
            y += h
        k.box(m['warm'] if i % 2 else m['cyan'], 0, 0.6, 1.5, 0.4, 0.04, 0.02)
        recess(k, m['steel'], 0, 0.6, 1.49, 0.52, 0.16, 0.025, 0.03)
        with k.detail(2):
            for s in (-1, 1): bolt(k, m['steel'], s * 0.2, 0.8, 1.495, 0.016)
# hanging monitors around the core
for i, x, z, a in k.ring_of(6, 1.75, 0):
    crt(k, m, x, 2.15 + (i % 2) * 0.25, z, 0.55, 0.42, 0.35, a, 0.25, cell=i)
    k.rod(m['steel'], (x * .75, 2.5, z * .75), (x * .9, 2.3, z * .9), 0.03)
for i, x, z, a in k.ring_of(8, 1.7, 0.3):
    crt(k, m, x, 3.2, z, 0.45, 0.34, 0.3, a, 0.4)
# cable canopy from core to ceiling
for i in range(40):
    a = k.rand(0, TAU); r1 = k.rand(3, 6.5); y0 = k.rand(2.6, 4.8)
    k.cable(k.pick([m['rubber'], m['cable3'], m['cable'], m['cable2']]), (math.sin(a) * 1.4, y0, math.cos(a) * 1.4), (math.sin(a + .2) * r1, H - 0.3, math.cos(a + .2) * r1), k.rand(.2, .8), k.rand(.012, .04), 9, 4)
for i in range(18):
    a = k.rand(0, TAU)
    k.spline(m['rubber'], [(math.sin(a) * 1.5, 0.3, math.cos(a) * 1.5), (math.sin(a + .1) * 1.62, 1.5, math.cos(a + .1) * 1.62), (math.sin(a - .1) * 1.6, 3, math.cos(a - .1) * 1.6), (math.sin(a) * 1.55, 5, math.cos(a) * 1.55)], k.rand(.02, .05), 5, 6)
# floor feeds to each chair
CH = [(1.8, 3.12), (3.6, 0), (1.8, -3.12), (-1.8, -3.12), (-3.6, 0), (-1.8, 3.12), (0, 4.1)]
for x, z in CH:
    d = math.hypot(x, z); ux, uz = x / d, z / d
    for o in (-0.08, 0, 0.08):
        k.spline(m['rubber'] if o else m['cable'], [(ux * 1.7 - uz * o, 0.2, uz * 1.7 + ux * o), (ux * 2.0 - uz * o * 1.5, 0.04, uz * 2.0 + ux * o * 1.5), (ux * (d - 1.2) - uz * o, 0.04, uz * (d - 1.2) + ux * o), (ux * (d - 0.3), 0.1, uz * (d - 0.3))], 0.03, 4, 6)

# overhead truss ring with hanging monitor clusters
for R, y in ((3.0, 3.3), (3.0, 3.7), (6.2, 3.5)):
    k.torus(m['steel'], 0, y, 0, R, 0.04, 36, 5)
for i, x, z, a in k.ring_of(36, 3.0):
    a2 = a + TAU / 36
    k.rod(m['steel'], (x, 3.3 if i % 2 else 3.7, z), (math.sin(a2) * 3, 3.7 if i % 2 else 3.3, math.cos(a2) * 3), 0.02, 4, cap=False)
for i, x, z, a in k.ring_of(6, 4.6, PI / 6):
    with k.at(x, 3.5, z, a):
        for s_ in (-0.15, 0.15): k.rod(m['steel'], (s_, 0, -1.6), (s_, 0, 1.6), 0.03, 5, cap=False)
        for j in range(8): k.rod(m['steel'], (-0.15, 0, -1.6 + j * .4), (0.15, 0, -1.2 + j * .4), 0.015, 4, cap=False)
        bundle(k, m, [(0, 0.06, -1.6), (0, -0.1, 0), (0, 0.06, 1.6)], 3, 0.08, 0.02)
for i, x, z, a in k.ring_of(10, 3.0, 0.2):
    y = 2.75 + (i % 3) * 0.12
    k.rod(m['dark'], (x, y, z), (x, 3.3, z), 0.025, 5)
    crt(k, m, x * 1.05, y, z * 1.05, 0.5, 0.38, 0.3, a + k.rand(-.4, .4), 0.35)
    k.cable(m['rubber'], (x, y + .2, z), (x * .5, 3.8, z * .5), 0.3, 0.015, 7, 4)
for i, x, z, a in k.ring_of(12, 6.2, 0.1):
    k.rod(m['dark'], (x, 3.5, z), (x, H - .3, z), 0.02, 4, cap=False)
    if i % 2: crt(k, m, x * .98, 3.05, z * .98, 0.55, 0.4, 0.3, a + PI, 0.3); k.rod(m['dark'], (x, 3.2, z), (x, 3.5, z), 0.025, 5)
# satellite dish
with k.at(5.6, 3.0, -6.6, -0.7, 0.9):
    k.lathe(m['dark'], [(0.001, 0), (0.4, 0.06), (0.8, 0.25), (0.8, 0.27), (0.4, 0.09), (0.001, 0.03)], n=16)
    k.rod(m['steel'], (0, 0, 0), (0, 0.6, 0), 0.02, 5)

# ---------------------------------------------------------------- operator station
with k.at(0, 0, -6.6):
    k.side(m['dark'], [(-0.5, 0), (0.35, 0), (0.35, 0.75), (0.55, 0.85), (0.55, 0.95), (0.1, 1.1), (-0.5, 1.1)], 3.0)
    k.box(m['steel'], 0, 0.9, 0.56, 3.04, 0.06, 0.04, 0.01)
    with k.at(0, 1.03, 0.32, pitch=0.32):
        for s in (-1, 0, 1):
            k.box(m['black'], s * 0.95, 0, 0, 0.8, 0.03, 0.36)
            for r_ in range(4):
                for c in range(10):
                    mt = k.pick([m['cyan'], m['green'], m['red'], m['warm']]) if k.r.random() < 0.18 else m['cable2']
                    k.box(mt, s * 0.95 - 0.33 + c * 0.073, 0.02, -0.12 + r_ * 0.08, 0.05, 0.015, 0.05)
    for s in (-1, 1):
        k.box(m['hull'], s * 0.9, 0.4, 0.36, 0.9, 0.55, 0.03, 0.01)
        # drawers and a vent in each pedestal, cheeks and a cable run on the ends
        for j in range(3):
            plate(k, m['hull'], s * 1.1, 0.23 + j * 0.17, 0.375, 0.42, 0.15, 0.012)
            handle(k, m['steel'], s * 1.1, 0.25 + j * 0.17, 0.387, 0.14, 0.025)
        louvre(k, m['dark'], m['black'], s * 0.66, 0.4, 0.375, 0.32, 0.42, 7)
        k.side(m['hull'], [(-0.52, 0), (0.4, 0), (0.4, 0.72), (0.6, 0.84), (0.6, 0.97), (0.1, 1.14), (-0.52, 1.14)], 0.05, s * 1.52)
        with k.at(s * 1.545, 0, 0, s * PI / 2):
            recess(k, m['dark'], 0.05 * s, 0.45, 0, 0.7, 0.6, 0.03, 0.012)
            decal(k, 's_core' if s > 0 else 's_volt', 0.05 * s, 0.55, 0, 0.5)
            decal(k, 'vent', 0.05 * s, 0.3, 0, 0.2)
        # toggle banks and gauges on the flat top
        with k.at(s * 0.95, 1.1, -0.12, pitch=-PI / 2):
            toggles(k, m['hull'], m['steel'], -0.15, 0, 0, 6, 0.05); knobs(k, m['black'], 0.22, 0, 0, 3, 0.08)
        with k.at(s * 0.475, 1.03, 0.32, pitch=0.32 - PI / 2):
            plate(k, m['steel'], 0, 0, 0, 0.1, 0.36, 0.012)
            for j in range(4): bolt(k, m['red'] if j == 0 else m['black'], 0, -0.12 + j * 0.08, 0.012, 0.02)
    # kneehole with patch cables
    recess(k, m['steel'], 0, 0.42, 0.35, 0.8, 0.6, 0.03, 0.02, m['black'])
    with k.detail(2):
        for i in range(5): k.spline(k.any([m['rubber'], m['cable3'], m['cable']]), [(-0.3 + i * .13, 0.7, 0.37), (-0.28 + i * .13, 0.4, 0.4), (-0.2 + i * .1, 0.03, 0.42), (-0.25 + i * .12, 0.02, 0.5)], 0.01, 4, 4)
        floor_decal(k, 'note', 0.0, -0.15, 0.2, yaw=0.3, y=1.1, lift=0.004)
        k.lathe(m['steel'], [(0.035, 0), (0.04, 0.1), (0.036, 0.1), (0.001, 0.08)], 0.3, 1.1, -0.05, 10)
    k.box(m['dark'], 0, 2.0, -0.6, 3.6, 2.4, 0.3)
    for s in (-1, 1):
        k.box(m['dark'], s * 1.75, 1.6, -0.45, 0.15, 3.2, 0.3)
        with k.detail(2):
            for j in range(10): bolt(k, m['steel'], s * 1.75, 0.3 + j * 0.3, -0.3, 0.014)
        k.beam(m['dark'], (s * 1.75, 2.6, -0.6), (s * 1.75, 3.6, -1.4), 0.1, 0.1)
    # hood over the screen bank
    k.side(m['dark'], [(-0.8, 3.2), (-0.8, 3.0), (0.2, 3.05), (0.35, 2.95), (0.38, 3.0), (0.25, 3.12)], 3.7)
    k.box(m['cyan'], 0, 3.03, 0.1, 2.6, 0.012, 0.03)
# EMP pedestal
with k.at(2.2, 0, -6.9):
    k.blk(m['dark'], 0, 0, 0, 0.5, 1.0, 0.5, bev=0.03)
    k.box(m['steel'], 0, 1.03, 0, 0.6, 0.06, 0.6, 0.01)
    k.cyl(m['red'], 0, 1.06, 0, 0.07, 0.06, 12)
    for s in (-1, 1): k.box(m['copper'], s * 0.15, 1.12, 0, 0.02, 0.14, 0.3)
    k.box(E('hazard', '#c8a020', 0.3), 0, 0.7, 0.255, 0.4, 0.1, 0.01)
    decal(k, 's_emp', 0, 0.45, 0.25, 0.4)
    k.blk(m['dark'], 0, 0, 0, 0.6, 0.08, 0.6, bev=0.015)
    k.torus(m['steel'], 0, 1.07, 0, 0.1, 0.015, 16, 5)
    for i in (-1, 1):
        for j in (-1, 1): k.cyl(m['dark'], i * 0.25, 1.06, j * 0.25, 0.012, 0.012, 6)
        with k.at(i * 0.25, 0, 0, i * PI / 2): louvre(k, m['hull'], m['black'], 0, 0.5, 0, 0.34, 0.5)
    strip(k, 'hazard', (-0.5, 0.45), (0.5, 0.45), 0.14, 0.012)

# ---------------------------------------------------------------- perimeter dressing (kept outside the walkable ring)
for i, x in enumerate((-5.6, -4.8, -4.0, 3.2, 4.0, 4.8, 5.6)):
    rack(k, m, x, 0, -7.65, 0.75, k.pick([2.0, 2.2, 2.4]), 0.6)
for i, z in enumerate((-5.5, -4.7, 1.6, 2.4, 3.2, 4.0)):
    rack(k, m, -7.65, 0, z, 0.75, 2.2, 0.6, PI / 2)
for i, z in enumerate((-3.6, -2.8, -2.0, 0.6, 1.4)):
    rack(k, m, 7.65, 0, z, 0.75, 2.1, 0.6, -PI / 2)
for x in (-5.5, -4.8, -4.1, 3.5, 4.2):
    tank(k, m, x, 0, 7.7, 0.28, 1.8, k.pick([m['hull'], m['rust'], m['olive']]))
    k.pipe(m['copper'], [(x, 1.9, 7.7), (x, 2.5, 7.7), (x, 2.85, 7.68)], 0.04)
    wrap_decal(k, 's_o2' if x < 0 else 's_num', x, 7.7, 0.28, 1.05, PI, 0.36 if x < 0 else 0.2)
    with k.at(x, 0, 7.7, PI):
        k.rod(m['copper'], (0, 0.7, 0.27), (0, 0.7, 0.33), 0.015, 6); gauge(k, m, 0, 0.7, 0.32, 0.06)
# workbench on +Z wall
with k.at(-0.5, 0, 7.65, PI):
    k.box(m['steel'], 0, 0.92, 0, 3.6, 0.06, 0.7, 0.01)
    for s in (-1.6, 0, 1.6): k.blk(m['dark'], s, 0, 0, 0.08, 0.9, 0.6)
    k.box(m['dark'], 0, 0.25, 0, 3.5, 0.04, 0.6)
    k.box(m['olive'], 0, 1.7, -0.33, 3.4, 1.1, 0.04)
    for i in range(22):
        k.box(k.pick([m['steel'], m['dark'], m['copper'], m['black']]), -1.5 + i * 0.14, 1.7 + k.rand(-.2, .2), -0.29, 0.04, k.rand(.15, .4), 0.03)
    for i in range(9):
        s = k.rand(.1, .3); k.blk(k.pick([m['dark'], m['hull'], m['steel'], m['olive']]), -1.5 + i * 0.37, 0.95, k.rand(-.1, .15), s, s * k.rand(.5, 1.3), s, bev=0.01, yaw=k.rand(0, 1))
    for i in range(4): crate(k, m, -1.2 + i * 0.8, 0.27, 0, (0.6, 0.4, 0.45))
    fluoro(k, m, 0, 2.45, 0.1, 2.4, em=m['lamp'])
    # vice, shelf over the tool board and tools left out
    recess(k, m['dark'], 0, 1.7, -0.31, 3.4, 1.1, 0.04, 0.02)
    k.box(m['dark'], 0, 2.28, -0.2, 3.5, 0.03, 0.3)
    for s in (-1.5, 0, 1.5): gusset(k, m['dark'], s, 2.265, -0.31, 0.2, 0.02, flip=True)
    with k.at(1.65, 0.95, 0.2):
        k.cyl(m['dark'], 0, 0, 0, 0.08, 0.05, 10); k.blk(m['olive'], 0, 0.05, 0, 0.12, 0.1, 0.24, bev=0.01)
        for z in (0.06, 0.14): k.blk(m['steel'], 0, 0.13, z, 0.16, 0.05, 0.03)
        k.rod(m['steel'], (0, 0.1, 0.1), (0, 0.1, 0.25), 0.012, 6); k.rod(m['steel'], (-0.08, 0.05, 0.25), (0.08, 0.15, 0.25), 0.007, 5)
    with k.detail(2):
        for i in range(6): wrench(k, m['steel'], -1.3 + i * 0.37, 0.95, 0.27, k.rnd(-.4, .4), 0.2)
        for i in range(7):
            x = -1.5 + i * 0.5
            if i % 2: k.cyl(m['steel'], x, 2.295, -0.2, 0.06, 0.1, 10)
            else: carton(k, m['olive'], x, 2.295, -0.2, (0.3, 0.1, 0.2))
        floor_decal(k, 'oil', 0.6, 0.05, 0.5, y=0.95, lift=0.003)
# builder's plaque
k.box(m['dark'], -7.95, 1.55, 0, 0.3, 0.5, 0.7)
with k.at(-7.78, 1.55, 0, PI / 2):
    k.box(m['dark'], 0, 0, 0, 1.0, 0.7, 0.06, 0.02)
    k.box(L('brass', 'plaque', tint='#b09a60'), 0, 0, 0.035, 0.86, 0.56, 0.02, 0.01)
    k.panel(T('plaque'), 0, 0, 0.047, 0.8, 0.5)
caged(k, m, -7.82, 2.2, 0, PI / 2, m['warm'])
# ladders
ladder(k, m, -7.75, 0, -2.6, 5.0, PI / 2)
with k.at(7.15, 0, 7.15, -3 * PI / 4):
    ladder(k, m, 0, 0, -0.05, 4.6)
    k.box(m['black'], 0, 0.01, 0.3, 0.9, 0.02, 0.7)
    for s in (-1, 1): k.box(E('hazard', '#c8a020', 0.3), s * 0.47, 0.015, 0.3, 0.05, 0.02, 0.74)
# hatches
hatch(k, m, 8.05, 0, -0.7, 1.1, 2.1, -PI / 2)
hatch(k, m, 2.2, 0, 8.05, 1.1, 2.1, PI)
hatch(k, m, -7.3, 0, -7.3, 1.0, 2.1, PI / 4)
# stashes
for sx, sz, a in ((-7.25, 7.25, 3 * PI / 4), (7.25, -7.25, -PI / 4)):
    with k.at(sx, 0, sz, a):
        k.blk(m['olive'], -0.6, 0, 0.05, 0.6, 2.0, 0.45, bev=0.02)
        k.box(m['dark'], -0.6, 1.1, 0.28, 0.5, 1.7, 0.02)
        handle(k, m['steel'], -0.42, 1.1, 0.29, 0.2, 0.03, 0.01, True)
        decal(k, 'vent', -0.6, 1.65, 0.29, 0.3); decal(k, 's_num2', -0.6, 1.25, 0.29, 0.18)
        crate(k, m, 0.55, 0, 0.1, (0.7, 0.5, 0.5)); crate(k, m, 0.55, 0.5, 0.1, (0.5, 0.35, 0.4), 0.2, m['dark'])
for x, z, a in ((-3.0, 7.6, 0.1), (7.6, 2.6, 1.4), (7.6, 3.5, 1.7), (-7.6, -1.3, 1.5), (-2.6, -7.6, 0)):
    crate(k, m, x, 0, z, (0.8, 0.6, 0.6), a, k.pick([m['olive'], m['dark'], m['rust']]))
    if k.r.random() < .6: crate(k, m, x, 0.6, z, (0.6, 0.4, 0.5), a + .3)

# ---------------------------------------------------------------- lights
for i, x, z, a in k.ring_of(8, 4.6, PI / 8):
    # Alternate warm work light and cool tubes; view/neb-core.js lights them to match.
    fluoro(k, m, x, 3.9, z, 1.4, a + PI / 2, em=m['tube'] if i % 2 else m['lamp'])
    for s in (-0.6, 0.6):
        k.rod(m['dark'], (x + math.cos(a + PI / 2) * s, 3.95, z - math.sin(a + PI / 2) * s), (x + math.cos(a + PI / 2) * s, H, z - math.sin(a + PI / 2) * s), 0.008, 4, cap=False)
# Warm bulkhead lamps over the hatches and along the walls.
for x, y, z, a in ((8.0, 2.45, -0.7, -PI / 2), (2.2, 2.45, 8.0, PI), (-7.27, 2.45, -7.27, PI / 4), (8.0, 2.45, 4.4, -PI / 2), (-4.8, 2.45, 8.0, PI), (6.3, 2.4, -8.0, 0), (-2.6, 2.3, -8.0, 0), (8.0, 2.45, -5.4, -PI / 2)):
    caged(k, m, x, y, z, a, m['warm'], 1.3)
for x, z, a in ((-7.0, -7.0, PI / 4), (7.0, 7.0, -3 * PI / 4), (-7.0, 7.0, 3 * PI / 4), (7.0, -7.0, -PI / 4)):
    with k.group('beacons'):
        k.sphere(E('beacon', '#ff2010', 4), x * 0.97, 3.6, z * 0.97, 0.12, 10, 6)
    k.cyl(m['dark'], x * 0.97, 3.42, z * 0.97, 0.14, 0.1, 10)

# ---------------------------------------------------------------- wear and loose gear
ring_decal(k, 'hazard', 0, 0, 2.42, 2.54, 30, 0.01)
for x, z, a in ((8.0, -0.7, -PI / 2), (2.2, 8.0, PI), (-7.25, -7.25, PI / 4)):
    with k.at(x, 0, z, a): strip(k, 'hazard', (-0.7, 0.75), (0.7, 0.75), 0.16, 0.012)
for i in range(34):
    a, r = k.rnd(0, TAU), k.rnd(2.8, 7.0)
    floor_decal(k, k.any(['oil', 'scuff', 'grime', 'oil', 'scuff']), math.sin(a) * r, math.cos(a) * r, k.rnd(0.9, 2.0), yaw=k.rnd(0, TAU), y=0.02)
for x, z in CH: floor_decal(k, 'oil', x * 1.05 + .3, z * 1.05 - .2, 1.5, yaw=x * 2, y=0.02)
for i in range(12):
    a = i * TAU / 12
    floor_decal(k, 'seam', math.sin(a) * 3.6, math.cos(a) * 3.6, 2.4, 0.3, a + PI / 2, 0.008)
# Loose gear hugs the hull, clear of anchors, stashes and the ring people walk in.
keep_clear(k, (0, 0, 6.6))
def hullspot():
    i = k.q.choice((0, 2, 4, 6)); a, b = OUTL[i], OUTL[i + 1]
    t, d = k.rnd(.05, .95), k.rnd(0.86, 0.92); x, z = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
    return x * d if a[0] == b[0] else x, z * d if a[1] == b[1] else z
for x0, z0, x1, z1 in ((-6.2, -8.2, -3.5, -7.2), (2.7, -8.2, 6.2, -7.2), (-8.2, -6, -7.2, -4.2), (-8.2, 1.1, -7.2, 4.5), (7.2, -4.1, 8.2, -1.5), (7.2, 0.1, 8.2, 1.9),
                       (-2.5, 7.1, 1.5, 8.2), (-6, 7.2, -3.7, 8.2), (3.1, 7.2, 4.6, 8.2), (-2.6, -8.2, 2.7, -6), (7.4, -1.5, 8.2, 0.1), (1.5, 7.0, 2.9, 8.2)):
    keep_box(k, x0, z0, x1, z1)
scatter(k, 16, hullspot, lambda x, y, z: shipjunk(k, m, x, y, z), 0.1, 0.55)
scatter(k, 8, hullspot, lambda x, y, z: shipjunk(k, m, x, y, z, False), 0.0, 0.4, tier=3)

# ---------------------------------------------------------------- props
with k.group('jackchair'):
    jackchair(k, m)
with k.group('prop_screens'):
    for r_ in range(3):
        for c in range(5):
            x = (c - 2) * 0.66; y = 0.3 + r_ * 0.55
            crt(k, m, x, y, 0.1 + abs(c - 2) * 0.08, 0.56, 0.42, 0.3, -(c - 2) * 0.12, 0.05 * r_, cell=(r_ * 5 + c) % 16 if r_ else c % 4)
    k.box(m['dark'], 0, 0.85, -0.25, 3.4, 1.8, 0.1)
    for r_ in range(4): k.box(m['dark'], 0, 0.025 + r_ * 0.55, -0.15, 3.4, 0.03, 0.12)

# ---------------------------------------------------------------- wreckage
with k.group('wreck'):
    bx, bz = -4, 2
    k.cyl(m['black'], bx, H - 0.5, bz, 1.5, 0.05, 14)
    for i, x, z, a in k.ring_of(14, 1.5, cx=bx, cz=bz):
        with k.at(x, H - 0.5, z, a):
            l = k.rand(.4, 1.1)
            k.front(m['rust'], [(-0.35, 0), (0.35, 0), (k.rand(-.2, .2), -l)], 0.05)
    for i in range(12):
        a = k.rand(0, TAU); x, z = bx + math.sin(a) * 1.3, bz + math.cos(a) * 1.3
        k.spline(k.pick([m['rubber'], m['cable']]), [(x, H - .5, z), (x + .2, H - 1.5, z), (x - .1, H - k.rand(2, 3.2), z + .2)], 0.02, 5, 5)
    k.cyl(E('breach', '#ff6a30', 2.5), bx, H - 0.52, bz, 0.9, 0.02, 12)
    for i in range(45):
        a = k.rand(0, TAU); r = k.rand(1.8, 7)
        x, z = math.sin(a) * r, math.cos(a) * r
        if i < 18: x, z = bx + k.rand(-1.8, 1.8), bz + k.rand(-1.8, 1.8)
        k.box(k.pick([m['dark'], m['rust'], m['hull'], m['steel']]), x, 0.05, z, k.rand(.1, .7), k.rand(.03, .12), k.rand(.1, .5), yaw=k.rand(0, 3), pitch=k.rand(-.2, .2))
    ibeam(k, m['dark'], (-6.5, 0.1, 0.5), (-5.2, 0.3, 3.5))
    crt(k, m, -3.2, 0.2, -4.6, 0.5, 0.4, 0.3, 1, -1.3)
    for x, z, s in ((-4, 2, 4.5), (-6.4, -0.5, 3), (3, -4.5, 2.5), (4.5, 3.5, 2.5), (-1, 6, 2.2)): floor_decal(k, 'soot', x, z, s, yaw=x, y=0.02)

k.export()
