import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from mathutils import noise

k = Kit('tr-fields', 61)
soil = L('dirt', 'soil', tint='#1e2426', wet=0.4, scale=2)
stalk = M('stalk', '#1e2422', 0.45, 0.3)
sac = T('saclo')
fetus = M('fetus', '#c07868', 0.45, emit='#702018', emit_k=0.6)
metal = M('harvmetal', '#2a3234', 0.35, 0.8)
plate = L('metal_dark', 'harv', tint='#3a4446', metal=0.7, rough=0.4)
hose = M('harvhose', '#4a4c48', 0.5, 0.2)
eye = E('harveye', '#a0e0ff', 5)
vein = M('vein', '#7a1010', 0.4)


def h(x, z):
    return math.sin(x * 0.045) * 0.8 + math.sin(z * 0.037 + x * 0.02) * 0.8 - 1.0 + max(0, abs(x) - 200) * 0.12


k.grid(soil, lambda u, v: ((u - .5) * 800, h((u - .5) * 800, (v - .5) * 800), (v - .5) * 800), 60, 60, flip=True)

SAC = [(0.001, -1.0), (0.2, -0.95), (0.32, -0.8), (0.36, -0.6), (0.34, -0.4), (0.26, -0.2), (0.12, -0.05), (0.06, 0.02)]


def sacf(mat, x, y, z, s, n, prof=SAC):
    k.lathe(mat, [(r * s, q * s) for r, q in prof], x, y, z, n)


# low stalk cluster (instanced many times)
with k.group('stalks', noshadow=1, nogi=1):
    for i in range(3):
        x, z = (i % 3) * 1.5 - 1.5 + k.rand(-.4, .4), (i // 3) * 1.6 + k.rand(-.4, .4); H = k.rand(1.8, 3.2); b = k.rand(-.3, .3)
        k.tube(stalk, [(x, -1.5, z), (x + b, H, z), (x + b + .5, H - .2, z)], lambda u: 0.09 - u * 0.05, 3)
        sacf(sac, x + b + .5, H - .2, z, 0.7, 6, [(0.001, -1.0), (0.26, -0.88), (0.36, -0.6), (0.25, -0.25), (0.001, 0)])


def fetus_in(x, y, z, s=1):
    k.sphere(fetus, x + .04 * s, y - .36 * s, z, .15 * s, 8, 5, (1, 1.05, .95))
    k.sphere(fetus, x - .06 * s, y - .6 * s, z, .15 * s, 8, 5, (.9, 1.25, .9))
    for q in (-1, 1):
        k.spline(fetus, [(x - .04 * s, y - .74 * s, z + q * .08 * s), (x + .12 * s, y - .64 * s, z + q * .1 * s), (x + .06 * s, y - .8 * s, z + q * .07 * s)], .045 * s, 2, 5)
        k.spline(fetus, [(x - .04 * s, y - .52 * s, z + q * .12 * s), (x + .06 * s, y - .6 * s, z + q * .14 * s), (x + .12 * s, y - .5 * s, z + q * .08 * s)], .03 * s, 2, 4)
    k.spline(vein, [(x, y, z), (x - .15 * s, y - .3 * s, z + .1 * s), (x + .1 * s, y - .55 * s, z + .18 * s), (x + .05 * s, y - .65 * s, z)], .015 * s, 3, 3)


# hero stalk with several hanging sacs
with k.group('stalk', nogi=1):
    main = [(0, -1.5, 0), (0.15, 0.5, 0.05), (-0.05, 1.5, 0), (0.1, 2.6, -0.05), (0.4, 3.1, 0), (0.8, 3.0, 0), (0.95, 2.7, 0)]
    k.spline(stalk, main, lambda u: 0.16 - u * 0.12, 4, 7, ribs=0.12)
    for i in range(3):
        a = i * 2.1
        k.spline(stalk, [(math.cos(a + j * 1.3) * 0.14 + 0.05, -0.5 + j * 0.7, math.sin(a + j * 1.3) * 0.14) for j in range(5)], 0.04, 3, 4)
    for i in range(8):
        y = 0.2 + i * 0.3; a = i * 2.4
        k.rod(stalk, (0.05, y, 0), (math.cos(a) * 0.4, y + 0.2, math.sin(a) * 0.4), 0.03, 4, 0.003)
    for (bx, by, bz, s_) in ((0.95, 2.7, 0, 1.0), (-0.6, 2.0, 0.4, 0.8), (0.2, 1.6, -0.7, 0.7)):
        if s_ < 1: k.spline(stalk, [(0.05, by - 0.3, 0), (bx * .6, by + .25, bz * .6), (bx, by, bz)], lambda u: 0.07 - u * 0.04, 4, 5)
        k.lathe(stalk, [(0.14 * s_, -0.08), (0.1 * s_, 0.02), (0.03, 0.08)], bx, by, bz, 10)
        sacf(T('sac'), bx, by, bz, s_, 12)
        fetus_in(bx, by, bz, s_)

# tall growth column bristling with sacs
with k.group('column'):
    k.spline(stalk, [(0, -2, 0), (0.6, 5, 0.3), (-0.4, 11, -0.3), (0.5, 17, 0.2), (0, 24, 0)], lambda u: 1.3 - u * 1.1, 6, 10, ribs=0.1)
    for i in range(6):
        a0 = i * TAU / 6
        k.spline(stalk, [(math.cos(a0 + j * .8) * (1.3 - j * .15), j * 3, math.sin(a0 + j * .8) * (1.3 - j * .15)) for j in range(8)], 0.22, 3, 5)
    for i in range(24):
        y = 2 + i * 0.85; a = i * 2.4; r = 2.6 - y * 0.06
        ex, ez = math.cos(a) * r, math.sin(a) * r
        k.tube(stalk, [(0, y - 0.8, 0), (ex * .6, y + .4, ez * .6), (ex, y, ez)], lambda u: 0.12 - u * 0.07, 4)
        sacf(sac, ex, y, ez, 1.4, 6, [(0.001, -1.0), (0.28, -0.85), (0.36, -0.55), (0.24, -0.2), (0.001, 0)])

# harvester, origin at body centre, +Z forward
with k.group('harvester'):
    k.sphere(metal, 0, 0, 0, 3, 16, 10, (1, 0.7, 1.6))
    for i in range(7):
        z = -4 + i * 1.3; r = 3.1 * math.sqrt(max(0.1, 1 - (z / 4.9) ** 2))
        with k.at(0, 0, z, pitch=PI / 2): k.lathe(plate, [(r * .95, -0.5), (r * 1.08, 0), (r, 0.6)], n=16, a0=-PI * 0.6 + PI, a1=PI * 0.6 + PI, sz=0.72)
    k.sphere(metal, 0, -0.8, 4.6, 1.6, 14, 8, (1, 0.8, 1.1))
    for i in range(7):
        a = (i - 3) * 0.35; k.sphere(eye, math.sin(a) * 1.4, -0.7 + (i % 2) * 0.4, 4.6 + math.cos(a) * 1.6, 0.18 + (i == 3) * 0.15, 8, 6)
    for s in (-1, 1):
        # ribbed engine pods on stalks
        k.spline(metal, [(s * 2, 0.5, -1), (s * 4.5, 1.5, -1.5), (s * 6, 1, -1)], 0.35, 5, 6)
        with k.at(s * 6.3, 1, -1, pitch=PI / 2):
            k.lathe(plate, [(0.3, -2)] + [(1.3 + (0.25 if j % 2 else 0), -1.6 + j * 0.32) for j in range(11)] + [(0.3, 2)], n=14)
            k.cyl(eye, 0, 1.75, 0, 0.5, 0.1, 10)
        for i in range(4):
            z = 2.5 - i * 1.6
            k.spline(hose, [(s * 1.2, -1.5, z), (s * 2.2, -4, z + .5), (s * 1.8 + k.rand(-1, 1), -7, z - 1), (s * 2.5, -11, z - 3)], lambda u: 0.28 - u * 0.15, 6, 6, ribs=0.1)
        for i in range(2):
            z = 3 - i * 4
            k.tube(metal, [(s * 2.5, -0.5, z), (s * 5, 0.5, z + 1), (s * 6, -4, z + 2), (s * 5, -7, z + 2.5)], lambda u: 0.25 - u * 0.2, 6)
            k.sphere(plate, s * 5, 0.5, z + 1, 0.45, 8, 6)
    for i in range(5): k.rod(metal, (0, 1.8, -3 + i * 1.4), (0, 3.5 - abs(i - 2) * .4, -3.8 + i * 1.4), 0.2, 5, 0.02)
    for i in range(10):
        a = i * 0.63
        k.spline(hose, [(math.cos(a) * 2.6, math.sin(a) * 1.8, 3), (math.cos(a + .3) * 3.4, math.sin(a + .3) * 2.4, 0), (math.cos(a) * 2, math.sin(a) * 1.4, -4.5)], 0.12, 5, 5, ribs=0.15)
    for s in (-1, 1):
        k.spline(metal, [(s * 0.8, -1.5, 5.5), (s * 1.6, -2.2, 7), (s * 0.6, -2.8, 8)], lambda u: 0.25 - u * 0.22, 5, 6)
# distant processing towers
with k.group('spire'):
    k.lathe(metal, [(16, -5), (12, 20), (8, 50), (10, 60), (9, 66), (5, 80), (3, 110), (0.5, 150)], n=12)
    for y, r in ((20, 12.5), (50, 8.5), (63, 10), (80, 5.5)):
        k.torus(plate, 0, y, 0, r, 1.2, 16, 4); k.torus(eye, 0, y - 1.5, 0, r, 0.3, 16, 3)
    for i in range(8):
        a = i * TAU / 8
        k.spline(metal, [(math.cos(a) * 30, -5, math.sin(a) * 30), (math.cos(a) * 18, 15, math.sin(a) * 18), (math.cos(a) * 9, 45, math.sin(a) * 9)], lambda u: 2.5 - u * 1.5, 4, 5)
# colossal curved shell of the enclosure
with k.group('shell', noshadow=1, nogi=1):
    def sh(u, v):
        a = (u - .5) * 1.6; t = v * 1.3
        r = 420 - (1 - math.cos(t)) * 260
        return (math.sin(a) * r, math.sin(t) * 260 - 20, math.cos(a) * r)
    k.grid(plate, sh, 24, 10, flip=True)
    for i in range(13): k.tube(metal, [sh(i / 12, j / 10) for j in range(11)], 4, 5)
    for j in (2, 4, 6, 8): k.tube(metal, [sh(i / 24, j / 10) for i in range(25)], 3, 5)
k.export()
