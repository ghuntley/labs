import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dress import *
from mathutils import noise

k = Kit('tr-desert', 51); k.micro = 0.04; k.micro_min = 0.2; k.micro_max = 14
keep_spots(k, 1.8)
ground = L('scorched', 'waste', tint='#3e4448', scale=1.5)
rock = L('rock', 'waste', tint='#3c4246', scale=2)
conc = L('concrete_dark', 'ruin', tint='#56626a', scale=4, grime=1)
conc2 = L('concrete_rough', 'ruin', tint='#6a7880', scale=4, grime=1)
dark = M('ruinwin', '#15181a', 0.9)
near = L('concrete_rough', 'near', tint='#5a6268', grime=0.8, wear=0.4)
asph = L('asphalt', 'near', tint='#2c3032', grime=0.8)
iron = L('metal_rust', 'ruin', tint='#3e3a38', scale=2)


def fbm(x, z, o=4):
    return noise.fractal(V((x, z, 0.5)), 1.0, 2.0, o)


def height(x, z):
    # flat ledge around origin, falling into a chasm toward +z, rising to the city shelf
    d = max(abs(x) - 18, z - 13, -z - 14)
    n = fbm(x * 0.02, z * 0.02)
    if d <= 0: return 0.0 if max(abs(x) - 16.5, abs(z) - 12.5) < 0 else -0.2 * d - 0.1
    if z < 13:
        # craggy wall rising behind the ledge
        back = max(0, -z - 14); flank = max(0, abs(x) - 18)
        crag = abs(fbm(x * 0.05, z * 0.05 + 3, 4))
        return min(0, -d * 0.1) + n * min(d, 20) * 0.25 + min(60, back * 1.3) + min(25, flank * 0.5) * max(0, min(1, (10 - z) / 20)) + crag * min(18, d * 0.8)
    fall = min(1, max(0, (z - 13) / 25)) if abs(x) < 60 else 1
    h = -70 * fall + n * 10 * fall
    if z > 110: h += min(45, (z - 110) * 0.6)
    ridge = abs(fbm(x * 0.008 + 9, z * 0.008, 3))
    return h + ridge * 30 * fall * min(1, 0.3 + abs(x) / 120)


def terr(u, v):
    # denser near the origin
    f = lambda t: math.copysign(abs(t) ** 2.2, t) * 700
    x, z = f(u * 2 - 1), f(v * 2 - 1)
    return (x, height(x, z), z)
with k.group('ground', noshadow=1): k.grid(ground, terr, 96, 96, flip=True)

# rubble on and around the ledge
for i in range(70):
    x, z = k.rand(-22, 22), k.rand(-16, 15)
    if abs(x) < 15 and abs(z) < 11.5 and not (abs(x) > 12 or z < -8): continue
    if abs(x + 10) < 2 and abs(z - 2) < 2: continue
    r = k.rand(0.2, 1.2) if abs(x) < 17 and abs(z) < 13 else k.rand(1, 3)
    k.rock(rock, x, height(x, z), z, r, (1.3, 0.7, 1), 1, 0.35)
for i in range(14):
    x, z = k.rand(-20, 20), k.rand(-15, -9)
    w, t, d, a, p = k.rand(1, 3), k.rand(.3, .8), k.rand(1, 2), k.rand(0, 3), k.rand(-.4, .4)
    slab(k, near, x, height(x, z) + 0.3, z, w, d, t, a, p, rebar=iron)
    k.tube(iron, [(x, 0, z), (x + .3, 1.5, z), (x + .8, 2.2, z + .3)], 0.03, 4)
# broken overpass on the left
for i in range(6):
    x, z = -40 - i * 6, 20 + i * 22
    h = 60 + k.rand(-10, 5)
    k.blk(conc, x, -70, z, 5, h, 5)
    k.blk(conc, x, -70 + h - 3, z, 9, 2, 4, yaw=-0.27)
    for j in range(4): k.tube(iron, [(x + j - 1.5, -70 + h, z), (x + j - 1.5, -68 + h, z + .3), (x + j - 1 + k.rnd(-1, 1), -66 + h, z + k.rnd(-1, 1))], 0.12, 3)
    if i % 2 == 0:
        p, r = k.rand(-.2, .3), k.rand(-.2, .2)
        with k.at(x, -8, z + 8, -0.27, p, r):
            k.box(conc2, 0, 0, 0, 12, 1.5, 26)
            for s in (-1, 1):
                k.box(conc, s * 5.7, 1.3, -3 * s, 0.5, 1.1, 18)
                for j in range(5): k.rod(iron, (s * (1 + j), 0, 13), (s * (1 + j) + k.rnd(-.5, .5), k.rnd(-2, 1), 15 + k.rnd(0, 2)), 0.1, 3, cap=False)
# relic sign
with k.at(-11.2, 0, 2.3, 1.9, 0.15):
    k.rod(iron, (0, -0.2, 0), (0, 2.2, 0), 0.04, 6)
    k.box(iron, 0.2, 2.1, 0, 1.1, 0.28, 0.03, roll=0.2)
    k.front(iron, [(math.cos(a) * .35, 1.5 + math.sin(a) * .35) for a in [TAU * i / 8 + .4 for i in range(8)]], 0.03, 0.05)
    k.rock(rock, 0, 0, 0, 0.6, (1.4, 0.6, 1.2))
    decal(k, 's_exit', 0.2, 2.1, 0.015, 0.6, 0.24, roll=0.2)
    for y in (1.4, 1.6): k.box(iron, 0, y, 0.03, 0.12, 0.04, 0.06)


# boulders framing the ledge
for i in range(26):
    a = PI * 0.55 + i / 25 * PI * 0.9
    x, z = math.sin(a) * k.rand(24, 34), math.cos(a) * k.rand(19, 26)
    k.rock(rock, x, height(x, z) + 1, z, k.rand(3, 7), (1.2, 1.1, 1), 2, 0.18, True)
# fallen girders and a toppled slab at the edges
for i in range(10):
    x, z = k.pick([-1, 1]) * k.rand(17, 24), k.rand(-12, 10)
    with k.along((x, height(x, z) - 1, z), (x + k.rand(-4, 4), height(x, z) + k.rand(3, 9), z + k.rand(-4, 4))) as l:
        k.box(iron, 0, l / 2, 0, 0.06, l, 0.6)
        for s in (-1, 1): k.box(iron, 0, l / 2, s * 0.3, 0.4, l, 0.06)
        for j in range(1, int(l / 1.5)): k.box(iron, 0, j * 1.5, 0, 0.36, 0.04, 0.56)
for i in range(40):
    x, z = k.rand(-15, 15), k.rand(-11, 11)
    if abs(x) < 3 and -2 < z < 11: continue
    k.rock(rock, x, 0, z, k.rand(0.05, 0.18), (1.3, 0.6, 1), 1, 0.3)


# ---------------------------------------------------------------- what is left of a street on the ledge
keep_box(k, -4.5, -5, 4.5, 13); keep_lane(k, (-2, 1), (-10, 2), 1.3); keep_lane(k, (0, 5), (5, 9.5), 1.3); keep_lane(k, (0, 5), (-6, 9), 1.3)
# broken road surfacing, flush enough to walk over
for x, z, w, d, a in ((7, -3, 5, 3.5, 0.3), (9, 3, 4, 3, 0.5), (-7, -5, 5, 3, -0.2), (5.5, 6, 2.5, 2, 0.9), (-6, 5.5, 3, 2.2, 0.2)):
    with k.at(x, 0, z, a):
        P = []
        for i in range(14):
            t = TAU * i / 14; c, s = math.cos(t), math.sin(t); q = max(abs(c), abs(s)); j = k.rnd(.75, 1)
            P.append((c / q * w / 2 * j, s / q * d / 2 * j))
        k.extrude(asph, P, 0.03, -0.01, bev=0.01)
        if w > 4: strip(k, 'line', (-w * .25, 0), (w * .1, 0), 0.22, 0.02)
        floor_decal(k, 'crack', w * .1, d * .1, min(w, d) * .6, yaw=1, y=0.02)
floor_decal(k, 'manhole', 7.2, -2.2, 0.8, y=0.022)
for i in range(30):
    kind = k.any(['scorch', 'crack', 'crack', 'stain', 'scorch'])
    floor_decal(k, kind, k.rnd(-14, 14), k.rnd(-11, 11), k.rnd(1.5, 4), yaw=k.rnd(0, 6), y=0.012)
# a kerb and the stump of a wall at the back
for i in range(8):
    if i in (3, 6): continue
    k.blk(near, -10 + i * 2.6, -0.05, -7.5 + k.rnd(-.1, .1), 2.4, k.rnd(.15, .3), 0.35, bev=0.03, yaw=k.rnd(-.08, .08), roll=k.rnd(-.05, .05))
with k.at(11.5, 0, -6, -0.6):
    P = [(-2.5, -0.2), (2.5, -0.2), (2.5, 0.8), (1.8, 1.1), (1.5, 1.9), (0.6, 1.7), (0.3, 2.6), (-0.8, 2.9), (-1.2, 2.2), (-2.0, 2.4), (-2.5, 1.5)]
    k.front(near, P, 0.4, bev=0.04)
    decal(k, 'scorch', -0.8, 1.0, 0.2, 1.8); decal(k, 'crack', 1.0, 0.8, 0.2, 1.2); decal(k, 'shop2', -0.6, 1.9, 0.2, 1.4, 0.35, roll=0.05)
    for px, py in P[4:10]: k.tube(iron, [(px, py - .1, 0), (px + .05, py + .3, .05), (px + k.rnd(-.3, .3), py + k.rnd(.4, .8), k.rnd(-.2, .2))], 0.015, 4)
keep_clear(k, (11.5, -6, 2.6))


def wreck(x, y, z):
    r = k.q.random(); a = k.rnd(0, TAU)
    if r < .3: rubble(k, k.any([near, rock]), x, y, z, k.rnd(.5, 1.1), 12, 0.16)
    elif r < .5: slab(k, near, x, y + 0.15, z, k.rnd(.8, 1.8), k.rnd(.6, 1.2), k.rnd(.15, .3), a, k.rnd(-.3, .3), k.rnd(-.2, .2), rebar=iron)
    elif r < .6:
        with k.at(x, y + 0.28, z, a, PI / 2): drum(k, iron, iron, 0, -0.4, 0)
    elif r < .85:
        for i in range(3):
            b = a + k.rnd(-.4, .4); l = k.rnd(1, 2.5)
            k.tube(iron, [(x, y + .04, z), (x + math.cos(b) * l * .5, y + k.rnd(.05, .3), z + math.sin(b) * l * .5), (x + math.cos(b) * l, y + .04, z + math.sin(b) * l)], 0.04, 5)
    else:
        for i in range(5): k.box(near, x + k.rnd(-.4, .4), y + 0.08, z + k.rnd(-.4, .4), 0.4, 0.18, 0.2, 0.015, k.rnd(0, 3), k.rnd(-.2, .2))


scatter(k, 26, (-15, -11.5, 15, 10), wreck, 0.5, 1.6)
scatter(k, 60, (-15, -11.5, 15, 11.5), lambda x, y, z: rubble(k, k.any([rock, near]), x, y, z, 0.4, 5, 0.06), 0.0, 0.6)
k.keepout = []
keep_spots(k, 1.2); keep_clear(k, (0, 0, 3.2))
scatter(k, 70, (-15, -11.5, 15, 11.5), lambda x, y, z: rubble(k, rock, x, y, z, 0.5, 4, 0.04), 0.0, 0.5, tier=3)


def ruin(w, d, h, mat, kind):
    """Shattered tower: tiers, jagged crown, exposed floor plates and ribs."""
    tiers = [(1, 0, .55), (.78, .55, .8), (.55, .8, 1)] if kind % 2 == 0 else [(1, 0, 1)]
    lean = k.rand(-1, 1)
    for ti, (sc, a0, a1) in enumerate(tiers):
        W, D, y0, y1 = w * sc, d * sc, h * a0, h * a1
        last = ti == len(tiers) - 1
        n = 6
        for side in range(4):
            L_ = W if side % 2 == 0 else D; D_ = D if side % 2 == 0 else W
            with k.at(0, 0, 0, side * PI / 2):
                for i in range(n):
                    x = -L_ / 2 + (i + .5) * L_ / n
                    hh = y1 - y0
                    if last: hh *= max(0.25, 0.7 + 0.25 * math.sin(i * 0.8 + side * 2 + w) + lean * (i / n - .5) * 0.6) * k.rand(0.9, 1.08)
                    if last and k.r.random() < 0.15: hh *= 0.5
                    k.blk(mat, x, y0, D_ / 2 - 1, L_ / n + 0.05, hh, 2)
                    if last and k.r.random() < 0.5:
                        k.front(mat, [(x - L_ / n / 2, y0 + hh), (x + L_ / n / 2, y0 + hh), (x + k.rand(-1, 1) * L_ / n / 2, y0 + hh + k.rand(2, 9))], 2, D_ / 2 - 1)
                    k.blk(conc, x - L_ / n / 2, y0, D_ / 2 + 0.3, 1.0, hh + (k.rand(0, 8) if last else 0), 1.2)
                    if last and k.r.random() < 0.4: k.rod(iron, (x, y0 + hh, D_ / 2), (x + k.rand(-2, 2), y0 + hh + k.rand(5, 14), D_ / 2), 0.3, 3, cap=False)
                    for y in range(int(y0) + 6, int(y0 + hh) - 4, 6):
                        if k.r.random() < 0.75: k.panel(dark, x, y, D_ / 2 + 0.15, L_ / n * 0.6, 3)
        if not last: k.blk(conc2, 0, y1 - 1, 0, W + 2, 2, D + 2)
        k.blk(conc, 0, y0, 0, W * 0.7, (y1 - y0) * (0.5 if last else 1), D * 0.7)
        if last:
            for y in range(int(y0 + (y1 - y0) * 0.5), int(y0 + (y1 - y0) * 0.85), 6):
                k.box(conc, k.rand(-2, 2), y, k.rand(-2, 2), W * k.rand(.5, .9), 0.8, D * k.rand(.5, .9), yaw=k.rand(-.2, .2), roll=k.rand(-.15, .15))
    for i in range(6): k.rock(conc, k.rand(-w, w) * .6, 5, k.rand(-d, d) * .6, k.rand(6, 12), (1.4, .8, 1.2))


for i, (w, d, h) in enumerate(((26, 26, 150), (30, 20, 90), (22, 22, 190), (40, 30, 70))):
    k.micro_skip.add(f'ruin{i}')
    with k.group(f'ruin{i}'):
        ruin(w, d, h, conc2 if i % 2 else conc, i)
        if i == 2:
            k.cyl(conc, 0, h * 0.75, 0, 6, 50, 8, 2); k.rod(iron, (0, h * .75 + 50, 0), (2, h + 40, 0), 0.6, 5, 0.2)
with k.group('ribs'):
    for i in range(8):
        k.tube(iron, [(math.cos(a) * 20, math.sin(a) * 30, i * 8) for a in [PI * j / 10 * k.rand(.95, 1) for j in range(k.r.randint(5, 11))]], 1.2, 5)
    for j in (2, 4, 6): k.rod(iron, (math.cos(PI * j / 10) * 20, math.sin(PI * j / 10) * 30, 0), (math.cos(PI * j / 10) * 20, math.sin(PI * j / 10) * 30, 40), 0.7, 4)
k.export()
