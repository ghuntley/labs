import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
from mathutils import noise

k = Kit('tr-fields', 61)
soil = L('organic', 'soil', tint='#24282a', wet=0.3, scale=2)
stalk = M('stalk', '#1e2422', 0.45, 0.3)
sac = M('sac', '#8a4a44', 0.3, 0, emit='#c04030', emit_k=0.35)
fetus = M('fetus', '#d8a090', 0.4, emit='#602018', emit_k=0.5)
metal = M('harvmetal', '#2a3234', 0.35, 0.8)
plate = L('metal_dark', 'harv', tint='#3a4446', metal=0.7, rough=0.4)
hose = M('harvhose', '#6a6e6a', 0.5, 0.1)
eye = E('harveye', '#a0e0ff', 5)
vein = M('vein', '#7a1010', 0.4)


def h(x, z):
    return noise.fractal(V((x * 0.01, z * 0.01, 2.0)), 1, 2, 3) * 2.5 - 1.5 + 0.25 * math.sin(x * 1.6)


k.grid(soil, lambda u, v: ((u - .5) * 700, h((u - .5) * 700, (v - .5) * 700), (v - .5) * 700), 70, 70, flip=True)

# low stalk cluster (instanced many times)
with k.group('stalks'):
    for i in range(4):
        x, z = (i % 2) * 1.6 - .8 + k.rand(-.3, .3), (i // 2) * 1.6 + k.rand(-.3, .3); H = k.rand(1.8, 3.0); b = k.rand(-.4, .4)
        k.tube(stalk, [(x, -1.5, z), (x + b, H, z), (x + b + .45, H - .15, z)], lambda u: 0.08 - u * 0.04, 3)
        k.lathe(sac, [(0.001, -0.5), (0.15, -0.36), (0.14, -0.14), (0.001, 0)], x + b + .45, H - .15, z, 5)
# hero stalk
with k.group('stalk'):
    k.spline(stalk, [(0, -1, 0), (0.1, 0.8, 0), (0, 1.8, 0.05), (0.2, 2.5, 0), (0.6, 2.6, 0), (0.75, 2.3, 0)], lambda u: 0.09 - u * 0.05, 4, 6)
    for i in range(6):
        y = 0.3 + i * 0.35; a = i * 2.4
        k.rod(stalk, (0.05, y, 0), (math.cos(a) * 0.3, y + 0.15, math.sin(a) * 0.3), 0.02, 4, 0.002)
    k.lathe(stalk, [(0.12, 0), (0.08, 0.1), (0.03, 0.15)], 0.75, 2.2, 0, 10)
    k.lathe(T('sac'), [(0.001, -0.75), (0.15, -0.68), (0.25, -0.5), (0.27, -0.32), (0.2, -0.12), (0.08, 0)], 0.75, 2.22, 0, 10)
    k.sphere(fetus, 0.78, 1.95, 0, 0.11, 12, 8); k.sphere(fetus, 0.72, 1.75, 0, 0.12, 12, 8, (0.9, 1.2, 0.9)); k.sphere(fetus, 0.8, 1.66, 0, 0.07, 8, 6)
    k.spline(vein, [(0.75, 2.2, 0), (0.65, 2.0, 0.05), (0.8, 1.85, 0.08), (0.78, 1.75, 0)], 0.012, 5, 4)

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
# distant processing towers
with k.group('spire'):
    k.lathe(metal, [(14, -5), (10, 30), (6, 60), (8, 70), (3, 90), (0.5, 130)], n=10)
    for y in (30, 70): k.torus(eye, 0, y, 0, 10.5 if y == 30 else 8.3, 0.4, 16, 3)
k.export()
