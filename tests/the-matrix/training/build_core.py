import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ship import *

# The main deck. Other acts stage scenes all over it, so between r = 2 and the hull the floor up to
# about 3 m stays open, and overhead dressing keeps out of the sightlines recorded in sightlines.json.
k = shipkit('neb-core', 11)
k.micro_min = 0.06; k.micro_skip = {'wreck'}
m = deckmats(k)
HK = m['hanks']; k.hank = 0.6
H = 6.0
C = 6.5
OUTL = [(-C, -8.1), (C, -8.1), (8.1, -C), (8.1, C), (C, 8.1), (-C, 8.1), (-8.1, C), (-8.1, -C)]
CH = [(1.8, 3.12), (3.6, 0), (1.8, -3.12), (-1.8, -3.12), (-3.6, 0), (-1.8, 3.12), (0, 4.1)]
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sightlines.json')) as f: SIGHT = json.load(f)['neb-core']
CAMS = [(V(c[:3]), V(c[3:])) for c in SIGHT['cams']]
LAMPS = []   # practicals the view lights: [kind, x, y, z, tx, ty, tz]


def seen(p, pad=0.45):
    """Whether a point crowds one of the other acts' cameras or crosses its line of sight."""
    p = V(p)
    for a, b in CAMS:
        d = b - a; t = clampf((p - a).dot(d) / max(1e-6, d.length_squared))
        if (p - (a + d * t)).length < pad + 0.25 * (1 - t): return True
    return False


def path_clear(pts, pad=0.4): return not any(seen(p, pad) for p in pts)
def pol(a, r, y): return V((math.sin(a) * r, y, math.cos(a) * r))
def lamp(kind, p, t): LAMPS.append([kind, *[round(v, 2) for v in (*p, *t)]])


def hang(a, b, sag, n=5, spread=0.08, r=0.012, floor=3.0, **kw):
    """Overhead hank, kept above head height and out of sightlines."""
    for _ in range(3):
        pts = sagpts(a, b, sag * 1.3, 8)
        if min(p.y for p in pts) >= floor and path_clear(pts): swag(k, HK, a, b, sag, n, spread, r, **kw); return True
        sag *= 0.6
    return False


# ---------------------------------------------------------------- floor
k.extrude(m['plate'], OUTL, 0.1, -0.1, bev=0)
for i, x, z, a in k.ring_of(6, 5.9, PI / 6):
    with k.at(x, 0, z, a):
        cube(k, m['grate'], 0, 0.004, 0, 0.7, 0.012, 2.6)
        for s in (-1, 1): cube(k, m['dark'], s * 0.37, 0.008, 0, 0.04, 0.02, 2.6)
k.lathe(m['grate'], [(2.2, 0.012), (1.5, 0.012)], n=40, smooth=False)
k.lathe(m['dark'], [(2.3, 0), (2.3, 0.018), (2.2, 0.018), (2.2, 0)], n=40, smooth=False)

# ---------------------------------------------------------------- hull walls
# Bays with light behind their louvres, by wall index and bay.
LIT = {(2, 4), (4, 5), (6, 4)}
for i in range(8):
    a, b = OUTL[i], OUTL[(i + 1) % 8]
    dx, dz = b[0] - a[0], b[1] - a[1]; l = math.hypot(dx, dz)
    yaw = math.atan2(-dz, dx)
    cx, cz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    W_ = lambda x, y, z: (cx + math.cos(yaw) * x + math.sin(yaw) * z, y, cz - math.sin(yaw) * x + math.cos(yaw) * z)
    with k.at(cx, 0, cz, yaw):
        quadz(k, m['skin'], 0, 2, -0.02, l + 0.2, 4)
        k.quad(m['skin'], (-l / 2 - .1, 4, 0), (l / 2 + .1, 4, 0), (l / 2 + .1, H, 1.6), (-l / 2 - .1, H, 1.6), uv=None)
        cube(k, m['dark'], 0, 0.12, 0.05, l, 0.24, 0.12)
        cube(k, m['dark'], 0, 2.62, 0.07, l, 0.14, 0.16)
        cube(k, m['dark'], 0, 4.0, 0.1, l, 0.22, 0.24)
        n = max(1, round(l / 2.2)); w = l / n
        for j in range(n + 1):
            x = -l / 2 + w * j
            # built-up rib: two flanges and a pierced web
            cube(k, m['dark'], x, 2, 0.3, 0.16, 4, 0.03)
            with k.at(x, 0, 0.15, PI / 2): pierced(k, m['dark'], 0, 2, 0, 0.3, 4, 1, 8, 0.6, 0.02, 8)
            strut(k, m['dark'], (x, 4, 0.2), (x, H, 1.8), 0.16, 0.3, (0, -0.6, 0.8))
            if j == n: continue
            xm = x + w / 2
            kind = (i * 3 + j * 2) % 4
            # lower bay
            if kind == 0: quadz(k, m['slat'], xm, 1.42, 0.03, w - 0.3, 2.2)
            elif kind == 1:
                plating(k, [m['hull'], m['dark'], m['hull']], xm - w / 2 + .12, 0.26, xm + w / 2 - .12, 2.54, 0, (1.0, 0.75), 0.015, 0.02)
                decal(k, k.any(['leak', 'rust', 'grime']), xm, 1.7, 0.03, 1.5, flip=k.q.random() < .5)
            elif kind == 2:
                pipes(k, m, (xm - w * .35, 0.2, 0.12), (xm - w * .35, 2.6, 0.12), 6, 0.035, 0.1, (1, 0, 0), every=1.1)
                plate(k, m['olive'], xm + w * .22, 1.4, 0, w * .36, 1.6, 0.05)
                decal(k, k.any(['s_core', 's_deck', 's_volt', 's_o2']), xm + w * .22, 1.9, 0.05, 0.5)
                decal(k, 'vent', xm + w * .22, 1.0, 0.05, 0.4)
            else:
                plate(k, m['dark'], xm, 1.4, 0, w - 0.3, 2.2, 0.03)
                greebles(k, [m['hull'], m['steel'], m['dark']], xm, 1.4, 0.03, w - 0.5, 2.0, 10, 0.08)
                decal(k, 'rust', xm, 1.8, 0.035, 1.3)
            # upper bay
            if (i, j) in LIT:
                backlit(k, m, xm, 3.3, 0.1, w - 0.5, 0.9)
                lamp('bay', W_(xm, 3.3, 0.6), W_(xm, 1.0, 3.5))
            else:
                quadz(k, m['slat'] if kind % 2 else m['dark'], xm, 3.3, 0.03, w - 0.3, 1.1)
                if kind % 2 == 0: greebles(k, [m['hull'], m['steel']], xm, 3.3, 0.03, w - 0.6, 0.9, 5, 0.1)
            with k.at(xm, 4, 0, pitch=math.atan2(1.6, 2.0)):
                if (i * 2 + j) % 5 == 0: backlit(k, m, 0, 1.2, 0.1, w - 0.6, 1.4, pitch=0.1)
                else: quadz(k, m['slat'], 0, 1.25, 0.03, w - 0.3, 2.2)
            # cable draped along the wall
            swag(k, HK, (x, 3.95, 0.4), (x + w, 3.95, 0.4), k.rnd(.3, .7), 3, 0.06)
            with k.detail(3): swag(k, HK, (x, 3.9, 0.45), (x + w, 3.85, 0.45), k.rnd(.4, .9), 4, 0.08, 0.01)
            wx, _, wz = W_(x, 0, 0)
            if k.q.random() < .5 and math.hypot(wx + 8.1, wz) > 1.6:
                run(k, HK, [(x + .15, 4.0, 0.4), (x + .2, 3.0, 0.42), (x + .18, 1.5, 0.36), (x + .25, 0.3, 0.36), (x + .5, 0.02, 0.6)], 4, 0.05)
        pipes(k, m, (-l / 2, 2.72, 0.42), (l / 2, 2.72, 0.42), 3, 0.045, 0.1, (0, 1, 0), every=2.2)
        stick(k, m['dark'], (-l / 2, 0.4, 0.42), (l / 2, 0.4, 0.42), 0.08, 8)

# ceiling
k.extrude(m['dark'], [(x * 0.85, z * 0.85) for x, z in OUTL], 0.1, H, bev=0)
for i in range(-3, 4):
    cube(k, m['dark'], i * 2.0, H - 0.25, 0, 0.14, 0.5, 13.5)
    cube(k, m['dark'], 0, H - 0.6, i * 2.0 + 1, 13.5, 0.2, 0.12)

# ---------------------------------------------------------------- the core: an open scaffold of frames, gear and cable
NP = 8; RC = 1.25
k.lathe(m['dark'], [(1.62, 0), (1.62, 0.18), (1.55, 0.24), (0.001, 0.24)], n=NP, a0=PI / NP, a1=TAU + PI / NP, smooth=False)
# spine: stacked transmitter cabinets wrapped in risers
y = 0.24
while y < H - 0.3:
    h = k.rnd(.5, .8); w = k.rnd(1.0, 1.2)
    with k.at(k.rnd(-.06, .06), y, k.rnd(-.06, .06), k.rnd(0, 1.5)):
        cube(k, m['dark'], 0, h / 2, 0, w, h - 0.03, w)
        if y < 4:
            for q in range(4):
                with k.at(0, 0, 0, q * PI / 2):
                    for s in (-1, 1): unit(k, m, s * w / 4, h / 2, w / 2 + 0.12, w / 2 - 0.04, h - 0.1, 0.14, k.any(['vent', 'card', 'knob', 'blank', 'led']))
    y += h
for i, x, z, a in k.ring_of(16, 0.8):
    rr = k.rnd(.025, .06); r2 = k.rnd(.95, 1.05)
    stick(k, k.any([m['dark'], m['steel'], m['rust'], m['dark'], m['copper']]), pol(a, r2, 0.2), pol(a, r2, H), rr, 8)
for y in (1.3, 2.7, 4.1): k.torus(m['dark'], 0, y, 0, 1.02, 0.04, 16, 4)
LV = [0.24, 1.15, 2.05, 2.95, 3.9, 4.9]
for i in range(NP):
    a = i * TAU / NP + PI / NP; a2 = a + TAU / NP
    p = pol(a, RC, 0)
    with k.at(p.x, 0, p.z, a):
        k.box(m['dark'], 0, H / 2, 0, 0.13, H, 0.13)
        cube(k, m['dark'], 0, 0.27, 0, 0.2, 0.06, 0.2)
    for li, y in enumerate(LV[1:]):
        strut(k, m['dark'], pol(a, RC, y), pol(a2, RC, y), 0.09, 0.12, caps=False)
        if (i + li) % 2 == 0: strut(k, m['dark'], pol(a, RC, y), pol(a, 0.5, y), 0.05)
        y0 = LV[li]
        mid = (a + a2) / 2; ap = RC * math.cos(PI / NP); bw = 2 * RC * math.sin(PI / NP)
        t = k.q.random()
        with k.at(0, 0, 0, mid):
            zf = ap
            if li == 0:
                # heavy plant at the foot
                if i % 3 == 0:
                    tank(k, m, -0.15, 0.24, zf - 0.25, 0.2, 0.7, m['hull']); unit(k, m, 0.25, 0.6, zf, 0.3, 0.5, 0.4)
                elif i % 3 == 1:
                    unit(k, m, 0, 0.5, zf + .05, bw - .15, 0.45, 0.5, 'vent', m['dark']); unit(k, m, -0.1, 0.9, zf, bw - .35, 0.25, 0.4, 'knob')
                else:
                    with k.at(0, 0.6, zf - 0.2, roll=PI / 2): k.lathe(m['olive'], [(0.001, -.4), (.25, -.4), (.28, -.35), (.28, .35), (.25, .4), (0.001, .4)], n=12)
                    for s in (-.25, .25): cube(k, m['dark'], s, 0.3, zf - 0.2, 0.06, 0.14, 0.4)
            elif li >= 4:
                if t < .5: strut(k, m['dark'], (-bw / 2, y0, zf), (bw / 2, y, zf), 0.04, 0.04, (0, 0, 1))
                else: unit(k, m, k.rnd(-.1, .1), (y0 + y) / 2, zf, bw * .7, 0.5, 0.4, k.any(['vent', 'blank']))
            elif t < 0.62:
                yy = y0 + 0.06; top = y - k.rnd(.05, .2)
                while yy < top - 0.1:
                    u = min(k.any([.1, .14, .2, .26]), top - yy)
                    unit(k, m, 0, yy + u / 2, zf + k.rnd(0, .06), bw - 0.16, u - 0.012, 0.42); yy += u
            elif t < 0.74:
                pierced(k, m['dark'], 0, (y0 + y) / 2, zf, bw - 0.1, y - y0 - 0.1, 2, 2, 0.72, 0.025, 8)
            elif t < 0.86:
                strut(k, m['steel'], (-bw / 2, y0, zf), (bw / 2, y, zf), 0.035, 0.02, (0, 0, 1)); strut(k, m['steel'], (bw / 2, y0, zf), (-bw / 2, y, zf), 0.035, 0.02, (0, 0, 1))
                unit(k, m, 0, (y0 + y) / 2, zf + 0.12, 0.4, 0.3, 0.2, k.any(['meter', 'knob', 'led']))
            else:
                for q in range(5): stick(k, k.any([m['steel'], m['dark'], m['copper']]), (-.36 + q * .18, y0, zf - .05), (-.36 + q * .18, y, zf - .05), k.rnd(.015, .04), 6)
                unit(k, m, 0.1, y0 + 0.3, zf + 0.1, 0.5, 0.35, 0.15, 'patch')
    # vertical cable down each post
    run(k, HK, [pol(a, RC + .1, 5.5), pol(a + .05, RC + .14, 3.6), pol(a - .04, RC + .12, 2.2), pol(a + .06, RC + .17, 1.0), pol(a + .1, 1.55, 0.25)], 5, 0.07, 0.018, 3)
    if i % 2: k.tube(m['rubber'], catmull([pol(a + .3, RC + .1, 4.6), pol(a + .45, RC + .25, 3.2), pol(a + .2, RC + .2, 1.8), pol(a + .4, RC + .25, 0.3)], 8), 0.045, 6, ribs=0.1)
    with k.detail(3): run(k, HK, [pol(a + .1, RC + .1, 5.0), pol(a + .2, RC + .2, 3.4), pol(a + .1, RC + .15, 2.0), pol(a + .25, RC + .2, 0.3)], 3, 0.06, 0.01, 3)
# outriggers: boxes and shelves bolted to the outside of the frame, breaking up its outline
for i in range(14):
    a = i * TAU / 14 + k.rnd(-.15, .15); y = k.rnd(1.0, 3.6); w, h, d = k.rnd(.25, .5), k.rnd(.18, .45), k.rnd(.15, .3)
    with k.at(0, 0, 0, a):
        zf = RC + d + 0.02
        if seen(pol(a, zf, y), 0.25): continue
        unit(k, m, 0, y, zf, w, h, d)
        for s in (-1, 1): strut(k, m['dark'], (s * w * .4, y - h / 2 - .02, RC - .1), (s * w * .4, y - h / 2 - .02, zf), 0.03)
        if k.q.random() < .6: k.tube(k.any(HK), catmull([(0, y - h / 2, zf - d / 2), (0.05, y - h / 2 - .3, zf - .05), (0.2, y - h / 2 - .5, RC), (0.3, y - .2, RC - .1)], 3), 0.012, 3)
# heavy collars and diagonal braces
for y in (2.95, 3.9):
    k.lathe(m['dark'], [(1.2, y - .08), (1.5, y - .08), (1.5, y + .08), (1.2, y + .08)], n=NP, a0=PI / NP, a1=TAU + PI / NP, smooth=False)
for i in range(NP):
    a = i * TAU / NP + PI / NP
    strut(k, m['dark'], pol(a, RC, 2.3), pol(a, 1.9, 3.0), 0.06, 0.06)
    strut(k, m['dark'], pol(a, 1.9, 3.0), pol(a, 1.45, 3.0), 0.06, 0.1)
# swags around the scaffold
for i in range(30):
    a = k.rnd(0, TAU); a2 = a + k.rnd(.5, 1.3); y = k.rnd(1.6, 4.6)
    swag(k, HK, pol(a, RC + .1, y), pol(a2, RC + .15, y + k.rnd(-.3, .3)), k.rnd(.25, .6), 4, 0.08, 0.016)
with k.detail(3):
    for i in range(24):
        a = k.rnd(0, TAU); a2 = a + k.rnd(.4, 1.4); y = k.rnd(1.4, 4.8)
        swag(k, HK, pol(a, RC + .1, y), pol(a2, RC + .15, y + k.rnd(-.4, .4)), k.rnd(.3, .8), 3, 0.08, 0.01)
# monitors on arms, in loose clusters
MON = [(0.3, 1.8, .4, 0), (0.62, 2.25, .34, 5), (1.5, 1.6, .38, 9), (2.4, 2.2, .42, 1), (2.75, 1.75, .36, 11), (3.6, 2.3, .4, 6),
       (4.4, 1.75, .4, 2), (4.75, 2.2, .34, 13), (5.6, 2.0, .4, 15), (1.0, 3.25, .46, 8), (3.1, 3.2, .46, 3), (5.1, 3.3, .46, 10)]
for a, y, w, c in MON:
    r = 1.72 if y < 3 else 1.9
    p = pol(a, r, y)
    if seen(p, 0.3): p = pol(a, 1.5, y)
    b = monitor(k, m, p.x, p.y, p.z, w, w * .72, a + k.rnd(-.35, .35), 0.1 if y < 2 else 0.3, c, deep=k.q.random() < .3)
    arm(k, m, pol(a + .15, RC, y + .1), b)
    k.tube(k.any(HK), sagpts(b, pol(a - .1, RC, y + .5), 0.25, 6), 0.008, 3)
# cantilevered booms above head height
for i in range(6):
    a = i * TAU / 6 + 0.5; y = 3.55 + (i % 2) * 0.25
    e = pol(a, 2.7, y)
    if not path_clear([pol(a, 2, y), e]): continue
    truss(k, m['dark'], pol(a, RC, y), e, 0.2, 0.2, 0.4, 0.03)
    strut(k, m['dark'], pol(a, RC, y + .8), e, 0.03)
    if i % 3 == 0:
        b = monitor(k, m, e.x, y - 0.4, e.z, 0.46, 0.33, a + .3, 0.4, 7 + i); stick(k, m['steel'], e, b, 0.015)
    else:
        with k.at(e.x, y - 0.25, e.z, a): unit(k, m, 0, 0, 0.1, 0.4, 0.25, 0.25, 'vent')
# floor feeds to each chair
for x, z in CH:
    d = math.hypot(x, z); ux, uz = x / d, z / d
    for o in (-0.07, 0, 0.07):
        k.spline(m['rubber'] if o else m['cable'], [(ux * 1.55 - uz * o, 0.15, uz * 1.55 + ux * o), (ux * 1.9 - uz * o * 1.5, 0.03, uz * 1.9 + ux * o * 1.5), (ux * (d - 1.2) - uz * o, 0.03, uz * (d - 1.2) + ux * o), (ux * (d - 0.3), 0.08, uz * (d - 0.3))], 0.025, 4, 5)

# ---------------------------------------------------------------- overhead
# Radial girders and a ring carry the canopy, bringing the ceiling down visually.
GY = 4.15
for i in range(8):
    a = i * TAU / 8
    p, q = pol(a, RC, GY), pol(a, 7.6 if i % 2 == 0 else 8.6, GY + 0.2)
    truss(k, m['dark'], p, q, 0.25, 0.3, 0.6, 0.04)
    run(k, HK, [p + V((0, -.18, 0)), p.lerp(q, .3) + V((0, -.4, 0)), p.lerp(q, .55) + V((0, -.18, 0)), p.lerp(q, .8) + V((0, -.45, 0)), q + V((0, -.2, 0))], 3, 0.07, 0.015, 4)
    a2 = a + TAU / 8
    for R in (3.4, 5.6): strut(k, m['dark'], pol(a, R, GY - .1), pol(a2, R, GY - .1), 0.08, 0.14)
    for _ in range(2): hang(pol(a, k.rnd(2.5, 6), GY - .15), pol(a2, k.rnd(2.5, 6), GY - .15), k.rnd(.4, .8), 5, 0.1, 0.016)
    for _ in range(2): hang(pol(a + k.rnd(0, .7), RC, k.rnd(3.0, 3.9)), pol(a + k.rnd(0, .8), k.rnd(3.0, 5.6), GY - .15), k.rnd(.3, .6), 6, 0.1, 0.016, floor=2.75)
    with k.detail(3):
        for _ in range(3): hang(pol(a, k.rnd(2.2, 6.5), GY - .15), pol(a2, k.rnd(2.2, 6.5), GY - .1), k.rnd(.4, .9), 4, 0.1, 0.01)
        hang(pol(a + .2, RC, 4.8), pol(a + .5, 5, H - .6), 0.6, 4)
for i in range(16):
    a0 = k.rnd(0, TAU); hang(pol(a0, k.rnd(1.5, 6), H - .6), pol(a0 + k.rnd(.4, 1.2), k.rnd(2, 6.5), H - .6), k.rnd(.4, 1.0), 2, 0.05, 0.02)
# ducts
for s in (-1, 1):
    cube(k, m['hull'], s * 3.3, 5.0, 0, 0.7, 0.5, 13)
    for j in range(-6, 7, 2): cube(k, m['dark'], s * 3.3, 5.0, j, 0.76, 0.56, 0.05)
stick(k, m['rust'], (-6.8, 4.75, 1.2), (6.8, 4.75, 1.2), 0.16, 10); stick(k, m['steel'], (-6.8, 4.7, -2.4), (6.8, 4.7, -2.4), 0.1, 8)

# Practicals: a few battens over the places people gather. view/neb-core.js lights the same spots.
for (x, y, z, yaw, roll, tx, tz) in ((1.2, 3.5, 4.6, 0.3, 0.08, 1.4, 3.2), (5.0, 3.5, 0.6, 1.4, -0.1, 4.2, 0.2), (-4.6, 3.5, 0.4, 1.7, 0.06, -3.8, 0.6),
                                    (1.6, 3.45, -4.3, -0.4, 0.1, 0.6, -5.0), (-2.6, 3.5, -3.8, 0.7, -0.08, -2.4, -3.4), (5.4, 3.6, 4.4, -0.8, 0.12, 5.0, 3.6), (-4.8, 3.6, 4.6, 0.8, 0, -4.4, 4.0)):
    striplight(k, m, x, y, z, 1.3, yaw, roll, hang=GY - y)
    lamp('key', (x, y - 0.05, z), (tx, 0, tz))
for (x, y, z, yaw, roll) in ((-6.6, 3.0, -3.6, 1.57, 0.5), (6.7, 3.1, 2.8, 1.57, -0.4), (-3.6, 3.2, 6.8, 0, 0.3), (4.4, 3.1, -6.9, 0, -0.25)):
    striplight(k, m, x, y, z, 1.0, yaw, roll, em=m['lamp'], twin=False, hang=max(0.3, GY - y))

# ---------------------------------------------------------------- operator station
# An open steel desk. Cameras of other acts sit just above it at z = -6.6..-6.8, so the screens stand behind that.
with k.at(0, 0, -6.6):
    k.box(m['dark'], 0, 0.86, 0.0, 3.0, 0.05, 1.0)
    k.box(m['steel'], 0, 0.86, 0.51, 3.02, 0.04, 0.03)
    for s in (-1, 1):
        for zz in (-0.45, 0.42): strut(k, m['dark'], (s * 1.45, 0, zz), (s * 1.45, 0.84, zz), 0.05)
        strut(k, m['dark'], (s * 0.6, 0, -0.45), (s * 0.6, 0.84, -0.45), 0.05)
        strut(k, m['dark'], (s * 1.45, 0.12, -0.45), (s * 1.45, 0.12, 0.42), 0.04)
        cube(k, m['dark'], s * 1.02, 0.12, 0, 0.86, 0.03, 0.9)
        unit(k, m, s * 1.02, 0.3, 0.4, 0.7, 0.3, 0.7, 'vent' if s > 0 else 'card')
        unit(k, m, s * 1.02, 0.6, 0.38, 0.7, 0.24, 0.6, 'patch' if s > 0 else 'knob')
        # sloped key panel
        with k.at(s * 0.95, 0.95, 0.2, pitch=0.25):
            k.box(m['hull'], 0, 0, 0, 0.8, 0.06, 0.4)
            with k.at(0, 0.03, 0, pitch=-PI / 2):
                quadz(k, m['black'], -0.12, 0, 0.003, 0.48, 0.3)
                for r_ in range(4):
                    for c in range(8):
                        mt = k.any([m['cyan'], m['green'], m['warm']]) if k.q.random() < 0.08 else m['cable2']
                        plate(k, mt, -0.32 + c * 0.057, -0.1 + r_ * 0.065, 0.003, 0.04, 0.04, 0.01, 0.003)
                knobs(k, m['black'], 0.26, 0.08, 0, 2, 0.08); toggles(k, m['dark'], m['steel'], 0.26, -0.08, 0, 3, 0.045)
    # keyboard and desk clutter
    k.box(m['black'], 0, 0.9, 0.25, 0.5, 0.03, 0.18)
    with k.detail(2):
        with k.at(0, 0.915, 0.25, pitch=-PI / 2):
            for r_ in range(5):
                for c in range(14): plate(k, m['cable2'], -0.215 + c * 0.033, -0.065 + r_ * 0.032, 0, 0.026, 0.026, 0.008, 0.003)
        floor_decal(k, 'note', 0.4, 0.1, 0.2, yaw=0.3, y=0.885, lift=0.004)
        k.lathe(m['steel'], [(0.035, 0), (0.04, 0.1), (0.036, 0.1), (0.001, 0.08)], -0.4, 0.885, 0.3, 10)
    unit(k, m, 0, 0.98, -0.15, 0.7, 0.18, 0.3, 'meter')
    swag(k, HK, (-0.6, 0.8, -0.3), (0.6, 0.8, -0.3), 0.5, 6, 0.06)
    run(k, HK, [(-0.3, 0.8, -0.4), (-0.2, 0.3, -0.45), (0.1, 0.03, -0.5), (0.8, 0.03, -0.9), (1.2, 0.03, -1.3)], 5, 0.06)
    # gantry behind the screens
    for s in (-1, 1):
        for xx in (0.55, 1.7): strut(k, m['dark'], (s * xx, 0, -0.75), (s * xx, 3.4, -0.75), 0.07)
        strut(k, m['dark'], (s * 1.7, 2.8, -0.75), (s * 1.7, 3.8, -1.4), 0.06)
        strut(k, m['dark'], (s * 0.55, 0.2, -0.8), (s * 1.7, 3.0, -0.8), 0.04, 0.02, (0, 0, 1))
    for yy in (1.2, 1.9, 2.6, 3.3): strut(k, m['dark'], (-1.9, yy, -0.75), (1.9, yy, -0.75), 0.06)
    truss(k, m['dark'], (-2.0, 3.45, -0.6), (2.0, 3.45, -0.6), 0.3, 0.25, 0.5, 0.035)
    for xx in (-1.5, -0.5, 0.6, 1.5): swag(k, HK, (xx - .5, 3.35, -0.55), (xx + .5, 3.35, -0.6), k.rnd(.25, .5), 4, 0.06)
    for s in (-1, 1): run(k, HK, [(s * 1.75, 4.5, -0.9), (s * 1.8, 3.2, -0.7), (s * 1.82, 1.6, -0.65), (s * 1.8, 0.2, -0.6), (s * 1.5, 0.03, -0.3)], 5, 0.05)
# EMP pedestal
with k.at(2.2, 0, -6.9):
    k.blk(m['dark'], 0, 0, 0, 0.5, 1.0, 0.5, bev=0.03)
    k.box(m['steel'], 0, 1.03, 0, 0.6, 0.06, 0.6, 0.01)
    k.cyl(m['red'], 0, 1.06, 0, 0.07, 0.06, 12)
    for s in (-1, 1): k.box(m['copper'], s * 0.15, 1.12, 0, 0.02, 0.14, 0.3)
    decal(k, 'hazard', 0, 0.7, 0.25, 0.4, 0.1)
    decal(k, 's_emp', 0, 0.45, 0.25, 0.4)
    k.blk(m['dark'], 0, 0, 0, 0.6, 0.08, 0.6, bev=0.015)
    k.torus(m['steel'], 0, 1.07, 0, 0.1, 0.015, 16, 5)
    for i in (-1, 1):
        for j in (-1, 1): k.cyl(m['dark'], i * 0.25, 1.06, j * 0.25, 0.012, 0.012, 6)
        with k.at(i * 0.25, 0, 0, i * PI / 2): louvre(k, m['hull'], m['black'], 0, 0.5, 0, 0.34, 0.5)
    strip(k, 'hazard', (-0.5, 0.45), (0.5, 0.45), 0.14, 0.012)


# ---------------------------------------------------------------- perimeter dressing (kept outside the walkable ring)
for x in (-5.6, -4.8, -4.0, 3.2, 4.0, 4.8, 5.6): openrack(k, m, x, 0, -7.62, 0.7, k.any([2.0, 2.2, 2.4]), 0.55, 0, k.rnd(.6, .9))
for z in (-5.5, -4.7, 1.6, 2.4, 3.2, 4.0): openrack(k, m, -7.62, 0, z, 0.7, k.any([2.0, 2.3]), 0.55, PI / 2, k.rnd(.6, .9))
for z in (-3.6, -2.8, -2.0, 0.6, 1.4): openrack(k, m, 7.62, 0, z, 0.7, k.any([1.9, 2.2]), 0.55, -PI / 2, k.rnd(.6, .9))
for x in (-5.5, -4.8, -4.1, 3.5, 4.2):
    tank(k, m, x, 0, 7.7, 0.28, 1.8, k.any([m['hull'], m['rust'], m['olive']]))
    k.pipe(m['steel'], [(x, 1.9, 7.7), (x, 2.5, 7.7), (x, 2.8, 7.68)], 0.04, 6)
    wrap_decal(k, 's_o2' if x < 0 else 's_num', x, 7.7, 0.28, 1.05, PI, 0.36 if x < 0 else 0.2)
    with k.at(x, 0, 7.7, PI):
        k.rod(m['copper'], (0, 0.7, 0.27), (0, 0.7, 0.33), 0.015, 6); gauge(k, m, 0, 0.7, 0.32, 0.06)
# workbench on +Z wall
with k.at(-0.5, 0, 7.65, PI):
    k.box(m['steel'], 0, 0.92, 0, 3.6, 0.06, 0.7, 0.01)
    for s in (-1.6, 0, 1.6):
        for zz in (-0.3, 0.3): strut(k, m['dark'], (s, 0, zz), (s, 0.9, zz), 0.05)
    cube(k, m['dark'], 0, 0.25, 0, 3.5, 0.04, 0.6)
    cube(k, m['olive'], 0, 1.7, -0.33, 3.4, 1.1, 0.04)
    recess(k, m['dark'], 0, 1.7, -0.31, 3.4, 1.1, 0.04, 0.02)
    for i in range(18): cube(k, k.any([m['steel'], m['dark'], m['black']]), -1.5 + i * 0.17, 1.75 + k.rnd(-.15, .15), -0.29, 0.035, k.rnd(.15, .4), 0.03)
    for i in range(6):
        w = k.rnd(.25, .45); h = k.rnd(.12, .3)
        with k.at(-1.4 + i * 0.52, 0.95, 0.05, k.rnd(-.3, .3)): unit(k, m, 0, h / 2, 0.15, w, h, 0.3)
    for i in range(4): crate(k, m, -1.2 + i * 0.8, 0.27, 0, (0.6, 0.4, 0.45))
    striplight(k, m, 0, 2.4, 0.1, 1.6, em=m['lamp'])
    cube(k, m['dark'], 0, 2.28, -0.2, 3.5, 0.03, 0.3)
    for s in (-1.5, 0, 1.5): gusset(k, m['dark'], s, 2.265, -0.31, 0.2, 0.02, flip=True)
    with k.detail(2):
        for i in range(6): wrench(k, m['steel'], -1.3 + i * 0.5, 0.95, 0.28, k.rnd(-.4, .4), 0.2)
        for i in range(7):
            x = -1.5 + i * 0.5
            if i % 2: k.cyl(m['steel'], x, 2.295, -0.2, 0.06, 0.1, 10)
            else: carton(k, m['olive'], x, 2.295, -0.2, (0.3, 0.1, 0.2))
        floor_decal(k, 'oil', 0.6, 0.05, 0.5, y=0.95, lift=0.003)
# builder's plaque on a cast mounting block
k.box(m['dark'], -7.95, 1.55, 0, 0.3, 0.5, 0.7)
with k.at(-7.78, 1.55, 0, PI / 2):
    k.box(m['dark'], 0, 0, 0, 0.92, 0.62, 0.06, 0.02)
    k.box(m['steel'], 0, 0, 0.035, 0.84, 0.54, 0.02, 0.008)
    k.panel(T('plaque'), 0, 0, 0.047, 0.8, 0.5)
    bolts(k, m['steel'], 0, 0, 0.03, 0.88, 0.58, 0.014)
    for s in (-1, 1): pipes(k, m, (s * 0.62 - 0.1, 0.24 - 1.55, -0.15), (s * 0.62 - 0.1, 1.1, -0.15), 3, 0.03, 0.08, (1, 0, 0), every=1.0)
striplight(k, m, -7.6, 2.05, 0, 0.7, PI / 2, em=m['lamp'], twin=False)
strut(k, m['dark'], (-8.05, 2.1, 0), (-7.6, 2.1, 0), 0.03)
# ladders
ladder(k, m, -7.75, 0, -2.6, 5.0, PI / 2)
with k.at(7.15, 0, 7.15, -3 * PI / 4):
    ladder(k, m, 0, 0, -0.05, 4.6)
    cube(k, m['black'], 0, 0.01, 0.3, 0.9, 0.02, 0.7)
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
for x, z in ((-7.0, -7.0), (7.0, 7.0), (-7.0, 7.0), (7.0, -7.0)):
    with k.group('beacons'):
        k.sphere(E('beacon', '#ff2010', 4), x * 0.97, 3.6, z * 0.97, 0.1, 10, 6)
    k.cyl(m['dark'], x * 0.97, 3.44, z * 0.97, 0.12, 0.1, 10)
    stick(k, m['dark'], (x * 0.97, 3.45, z * 0.97), (x * 1.04, 3.45, z * 1.04), 0.03)

# ---------------------------------------------------------------- wear and loose gear
for i in range(40):
    a, r = k.rnd(0, TAU), k.rnd(2.6, 7.2)
    floor_decal(k, k.any(['oil', 'scuff', 'grime', 'oil', 'grime']), math.sin(a) * r, math.cos(a) * r, k.rnd(1.0, 2.6), yaw=k.rnd(0, TAU), y=0.02)
for x, z in CH: floor_decal(k, 'oil', x * 1.05 + .3, z * 1.05 - .2, 1.6, yaw=x * 2, y=0.02)
# cable snaking over the deck, low enough to walk over
for i in range(6):
    a = 0.9 + i * 1.05 + k.rnd(-.2, .2); p = pol(a, 1.6, 0); q = pol(a + k.rnd(-.4, .4), k.rnd(5, 7.4), 0)
    with k.detail(3 if i > 2 else 0): snake(k, k.any([m['rubber'], m['cable']]), (p.x, p.z), (q.x, q.z), k.rnd(.012, .018), 0.4, 6)
keep_clear(k, (0, 0, 6.6))
for x, z in SIGHT['floor']: keep_clear(k, (x, z, 0.9))
def hullspot():
    i = k.q.choice((0, 2, 4, 6)); a, b = OUTL[i], OUTL[i + 1]
    t, d = k.rnd(.05, .95), k.rnd(0.86, 0.92); x, z = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
    return x * d if a[0] == b[0] else x, z * d if a[1] == b[1] else z
    return x * d if a[0] == b[0] else x, z * d if a[1] == b[1] else z
for x0, z0, x1, z1 in ((-6.2, -8.2, -3.5, -7.2), (2.7, -8.2, 6.2, -7.2), (-8.2, -6, -7.2, -4.2), (-8.2, 1.1, -7.2, 4.5), (7.2, -4.1, 8.2, -1.5), (7.2, 0.1, 8.2, 1.9),
                       (-2.5, 7.1, 1.5, 8.2), (-6, 7.2, -3.7, 8.2), (3.1, 7.2, 4.6, 8.2), (-2.6, -8.2, 2.7, -6), (7.4, -1.5, 8.2, 0.1), (1.5, 7.0, 2.9, 8.2)):
    keep_box(k, x0, z0, x1, z1)
scatter(k, 16, hullspot, lambda x, y, z: shipjunk(k, m, x, y, z), 0.1, 0.55)
scatter(k, 8, hullspot, lambda x, y, z: shipjunk(k, m, x, y, z, False), 0.0, 0.4, tier=3)

# ---------------------------------------------------------------- props
with k.group('jackchair'):
    k.micro_min = 0.03
    dental(k, m)
    k.micro_min = 0.06
# Screens hang in loose clusters on arms. Local origin is (0, 1.1, -7); nothing reaches past local z = 0.1 in the middle.
with k.group('prop_screens'):
    SCR = [(-0.36, 0.42, 0.0, .62, 0), (0.36, 0.45, 0.02, .62, 1), (0.0, 1.0, -0.02, .7, 2), (-0.75, 1.05, 0.0, .44, 6), (0.78, 1.02, 0.03, .44, 5),
           (-1.12, 0.3, 0.1, .4, 8), (-1.15, 0.68, 0.08, .4, 10), (-1.6, 0.42, 0.2, .4, 9), (-1.58, 0.82, 0.18, .4, 12), (-1.3, 1.3, 0.1, .42, 4),
           (1.12, 0.32, 0.1, .4, 11), (1.16, 0.7, 0.1, .4, 13), (1.6, 0.4, 0.2, .4, 14), (1.6, 0.8, 0.2, .4, 15), (1.32, 1.28, 0.12, .42, 7),
           (-0.5, 1.6, -0.05, .46, 4), (0.55, 1.62, -0.05, .46, 3)]
    for x, y, z, w, c in SCR:
        b = monitor(k, m, x, y, z, w, w * .72, -x * 0.22 + k.rnd(-.06, .06), 0.05 + max(0, y - 0.6) * 0.25, c, deep=abs(x) > 1.5 and y < 1)
        arm(k, m, (x * .95, y + 0.05, -0.35), b, 0.014, 0.05)
        k.tube(k.any(HK), sagpts(b, (x * .8, y - 0.5 if y > .6 else -0.2, -0.33), 0.2, 6), 0.008, 3)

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

k.extra["tr_lamps"] = json.dumps(LAMPS)
k.export()
