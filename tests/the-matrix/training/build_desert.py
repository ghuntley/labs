import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from mathutils import noise

k = Kit('tr-desert', 51)
ground = L('scorched', 'waste', tint='#3e4448', scale=1.5)
rock = L('rock', 'waste', tint='#464c50', scale=2)
conc = L('concrete_dark', 'ruin', tint='#3c4448', scale=4, grime=1)
conc2 = L('concrete_rough', 'ruin', tint='#4a5256', scale=4, grime=1)
dark = M('ruinwin', '#15181a', 0.9)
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
    k.box(conc, x, height(x, z) + 0.3, z, k.rand(1, 3), k.rand(.3, .8), k.rand(1, 2), yaw=k.rand(0, 3), pitch=k.rand(-.4, .4))
    k.tube(iron, [(x, 0, z), (x + .3, 1.5, z), (x + .8, 2.2, z + .3)], 0.03, 4)
# broken overpass on the left
for i in range(6):
    x, z = -40 - i * 6, 20 + i * 22
    k.blk(conc, x, -70, z, 5, 60 + k.rand(-10, 5), 5)
    if i % 2 == 0: k.box(conc2, x, -8, z + 8, 12, 1.5, 26, yaw=-0.27, pitch=k.rand(-.2, .3), roll=k.rand(-.2, .2))
# relic sign
with k.at(-11.2, 0, 2.3, 1.9, 0.15):
    k.rod(iron, (0, -0.2, 0), (0, 2.2, 0), 0.04, 6)
    k.box(iron, 0.2, 2.1, 0, 1.1, 0.28, 0.03, roll=0.2)
    k.front(iron, [(math.cos(a) * .35, 1.5 + math.sin(a) * .35) for a in [TAU * i / 8 + .4 for i in range(8)]], 0.03, 0.05)
    k.rock(rock, 0, 0, 0, 0.6, (1.4, 0.6, 1.2))


# boulders framing the ledge
for i in range(26):
    a = PI * 0.55 + i / 25 * PI * 0.9
    x, z = math.sin(a) * k.rand(24, 34), math.cos(a) * k.rand(19, 26)
    k.rock(rock, x, height(x, z) + 1, z, k.rand(3, 7), (1.2, 1.1, 1), 2, 0.18, True)
# fallen girders and a toppled slab at the edges
for i in range(10):
    x, z = k.pick([-1, 1]) * k.rand(17, 24), k.rand(-12, 10)
    k.beam(iron, (x, height(x, z) - 1, z), (x + k.rand(-4, 4), height(x, z) + k.rand(3, 9), z + k.rand(-4, 4)), 0.4, 0.6)
for i in range(40):
    x, z = k.rand(-15, 15), k.rand(-11, 11)
    if abs(x) < 3 and -2 < z < 11: continue
    k.rock(rock, x, 0, z, k.rand(0.05, 0.18), (1.3, 0.6, 1), 1, 0.3)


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
    with k.group(f'ruin{i}'):
        ruin(w, d, h, conc2 if i % 2 else conc, i)
        if i == 2:
            k.cyl(conc, 0, h * 0.75, 0, 6, 50, 8, 2); k.rod(iron, (0, h * .75 + 50, 0), (2, h + 40, 0), 0.6, 5, 0.2)
with k.group('ribs'):
    for i in range(8):
        k.tube(iron, [(math.cos(a) * 20, math.sin(a) * 30, i * 8) for a in [PI * j / 10 * k.rand(.95, 1) for j in range(k.r.randint(5, 11))]], 1.2, 5)
    for j in (2, 4, 6): k.rod(iron, (math.cos(PI * j / 10) * 20, math.sin(PI * j / 10) * 30, 0), (math.cos(PI * j / 10) * 20, math.sin(PI * j / 10) * 30, 40), 0.7, 4)
k.export()
