import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from mathutils import noise

k = Kit('tr-desert', 51)
ground = L('scorched', 'waste', tint='#3e3c3a', scale=1.5)
rock = L('rock', 'waste', tint='#3a3a3a', scale=2)
conc = L('concrete_dark', 'ruin', tint='#55585a', scale=4, grime=1)
conc2 = L('concrete_rough', 'ruin', tint='#6a6a68', scale=4, grime=1)
dark = M('ruinwin', '#15181a', 0.9)
iron = L('metal_rust', 'ruin', tint='#3e3a38', scale=2)


def fbm(x, z, o=4):
    return noise.fractal(V((x, z, 0.5)), 1.0, 2.0, o)


def height(x, z):
    # flat ledge around origin, falling into a chasm toward +z, rising to the city shelf
    d = max(abs(x) - 18, z - 13, -z - 14)
    n = fbm(x * 0.02, z * 0.02)
    if d <= 0: return 0.0 if max(abs(x) - 16.5, abs(z) - 12.5) < 0 else -0.2 * d - 0.1
    if z < 13 and z > -60:
        return min(0, -d * 0.1) + n * min(d, 20) * 0.25 + (max(0, -z - 14) * 0.15)
    if z <= -60: return 7 + n * 10
    fall = min(1, max(0, (z - 13) / 25)) if abs(x) < 60 else 1
    h = -70 * fall + n * 10 * fall
    if z > 110: h += min(45, (z - 110) * 0.6)
    ridge = abs(fbm(x * 0.008 + 9, z * 0.008, 3))
    return h + ridge * 30 * fall


def terr(u, v):
    # denser near the origin
    f = lambda t: math.copysign(abs(t) ** 2.2, t) * 700
    x, z = f(u * 2 - 1), f(v * 2 - 1)
    return (x, height(x, z), z)
k.grid(ground, terr, 110, 110, flip=True)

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


def ruin(w, d, h, mat):
    """Shattered tower: jagged crown, exposed floor plates and ribs."""
    n = 5
    for side in range(4):
        L_ = w if side % 2 == 0 else d; D_ = d if side % 2 == 0 else w
        with k.at(0, 0, 0, side * PI / 2):
            for i in range(n):
                x = -L_ / 2 + (i + .5) * L_ / n
                hh = h * (0.72 + 0.2 * math.sin(i * 0.9 + side * 2 + w)) * k.rand(0.93, 1.05)
                k.blk(mat, x, 0, D_ / 2 - 1, L_ / n + 0.05, hh, 2)
                if k.r.random() < 0.35:
                    k.front(mat, [(x - L_ / n / 2, hh), (x + L_ / n / 2, hh), (x + k.rand(-1, 1) * L_ / n / 2, hh + k.rand(2, 6))], 2, D_ / 2 - 1)
                if i % 2 == 0: k.blk(conc, x - L_ / n / 2, 0, D_ / 2 + 0.3, 1.4, hh + k.rand(0, 5), 1.2)
            for y in range(10, int(h * 0.6), 5):
                if k.r.random() < 0.7: k.box(dark, k.rand(-L_ * .1, L_ * .1), y, D_ / 2 + 0.05, L_ * k.rand(.5, .9), 2.2, 0.3)
    k.blk(conc, 0, 0, 0, w * 0.6, h * 0.7, d * 0.6)
    for y in range(int(h * 0.6), int(h * 0.85), 6):
        k.box(conc, k.rand(-2, 2), y, k.rand(-2, 2), w * k.rand(.5, .9), 0.8, d * k.rand(.5, .9), yaw=k.rand(-.2, .2), roll=k.rand(-.15, .15))


for i, (w, d, h) in enumerate(((24, 24, 120), (30, 20, 80), (18, 18, 160), (40, 30, 60))):
    with k.group(f'ruin{i}'):
        ruin(w, d, h, conc2 if i % 2 else conc)
        if i == 2:
            k.blk(conc, 0, h * 0.7, 0, 10, 30, 10); k.rod(iron, (0, h * .7 + 30, 0), (2, h + 30, 0), 0.6, 5, 0.2)
with k.group('ribs'):
    for i in range(8):
        k.tube(iron, [(math.cos(a) * 20, math.sin(a) * 30, i * 8) for a in [PI * j / 10 * k.rand(.95, 1) for j in range(k.r.randint(5, 11))]], 1.0, 5)
k.export()
