import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *

k = Kit('tr-drain', 12)
slime = L('concrete_dark', 'slime', tint='#3a4a48', wet=1, grime=1)
rust = L('metal_dark', 'drain', tint='#3a4448', wet=0.8, grime=1)
dark = L('metal_dark', 'drain', tint='#2a3236', wet=0.5)
steel = L('metal_brushed', 'drain', tint='#70787c')
gunk = L('organic', 'gunk', tint='#2a342e', rough=0.4, metal=0, wet=0.8, scale=1.5)
black = M('void', '#000000', 1)
lampm = E('search', '#d8ecff', 8)
hatchm = E('hatch', '#e0f0ff', 6)
glint = E('glint', '#7cc8ff', 3)
red = E('pipered', '#ff3a30', 2.5)
bore = L('metal_dark', 'bore', tint='#3a4448', wet=0.6, grime=0.7, scale=1.5)
rib = L('metal_brushed', 'ribs', tint='#4c565a', wet=0.5, grime=0.6)


def path(u):
    return V((math.sin(u * 7) * 6, 60 - u * 60, u * 130 + math.cos(u * 5) * 3))


# pipe: radius 3.2, inward faces
N, M_ = 120, 20
rings, frames = [], []
for i in range(N + 1):
    u = -0.05 + 1.1 * i / N; p = path(u); t = (path(u + 0.005) - p).normalized()
    a = t.cross(V((0, 1, 0))).normalized(); b = a.cross(t)
    if b.y < 0: b = -b
    frames.append((p, a, b, t))
    r = 3.4 + (0.25 if i % 6 == 0 else 0)
    rings.append([p + (a * math.cos(TAU * j / M_) + b * math.sin(TAU * j / M_)) * r for j in range(M_)])
    if i % 6 == 0:
        k.tube(rib, [p + (a * math.cos(TAU * j / M_) + b * math.sin(TAU * j / M_)) * 3.3 for j in range(M_ + 1)], 0.2, 6)
        for s in (-1, 1):
            d = (a * s * 0.8 + b * 0.6).normalized()
            k.box(rib, *(p + d * 3.15), 0.5, 0.3, 0.5)
            k.sphere(red if (i // 6) % 3 == 2 else glint, *(p + d * 2.9), 0.13, 8, 4)
# conduits running the length of the bore
for ang, rr in ((0.15, 0.12), (0.3, 0.08), (PI - 0.2, 0.14), (PI * 0.45, 0.1), (PI * 0.56, 0.07)):
    k.tube(rib, [p + (a * math.cos(ang) + b * math.sin(ang)) * 3.2 for p, a, b, t in frames[::2]], rr, 5)
# choose winding so faces point inward
r0 = rings[0]; n = (r0[1] - r0[0]).cross(rings[1][0] - r0[0])
if n.dot(path(-0.05) - r0[0]) < 0: rings = [r[::-1] for r in rings]
with k.group('bore', noshadow=1, nogi=1):
    k.loft(bore, [r + [r[0]] for r in rings], closed=False, uv=[(j / M_ * 21, i * 1.45) for i in range(N + 1) for j in range(M_ + 1)])

with k.group('junk'):
    k.rock(L('metal_rust', 'junk', tint='#a08068', grime=0.4), 0, 0, 0, 0.55, (1.2, 0.8, 1), 1, 0.35)
    k.rod(steel, (-0.9, -0.3, 0), (0.9, 0.4, 0.2), 0.08, 6)
    k.rod(steel, (0, -0.8, 0.2), (0.2, 0.8, -0.2), 0.06, 6)
    k.box(rib, 0.2, 0.1, -0.3, 0.9, 0.08, 0.6, yaw=0.5, pitch=0.4)
    k.sphere(red, 0, 0.1, -0.55, 0.13, 6, 4); k.sphere(red, 0.3, 0.4, -0.2, 0.08, 6, 4)

# sump basin around (0, 0, 200)
CZ = 200
def wall(u, v):
    a = u * TAU; y = -8 + v * 40
    r = 16 + 1.2 * math.sin(a * 7 + y * 0.3) + 0.6 * math.sin(a * 17 - y * 0.7) + max(0, y - 18) * 0.8
    return (math.cos(a) * r, y, CZ + math.sin(a) * r)
k.grid(slime, wall, 64, 24, flip=True)
# outflow mouth at (0, 9, 186)
with k.at(0, 9, 185, pitch=PI / 2):
    k.lathe(rust, [(3.6, -3), (3.6, 1.5), (3.2, 1.8), (2.8, 1.6), (2.8, -3)], n=24)
    k.cyl(black, 0, -1, 0, 2.9, 0.1, 20)
for i in range(26):
    x = k.rand(-4, 4); l = k.rand(3, 10)
    k.tube(gunk, [(x, 6.5 - abs(x) * .3, 185.5), (x * 1.1, 3, 186.3 + k.rand(0, .6)), (x * 1.3, 6.5 - l - 3, 187)], lambda u: 0.35 * (1 - u * 0.6), 5)
for i in range(5):
    a = 0.6 + i * 1.1
    with k.at(math.cos(a) * 15, k.rand(4, 14), CZ + math.sin(a) * 15, math.atan2(-math.cos(a), -math.sin(a)), PI / 2):
        k.lathe(rust, [(1.6, -2), (1.6, 1), (1.3, 1.1), (1.3, -2)], n=14); k.cyl(black, 0, 0, 0, 1.35, 0.1, 12)
for i in range(60):
    a = k.rand(0, TAU); y = k.rand(2, 22); r = 16 + 1.2 * math.sin(a * 7 + y * 0.3) - 0.6
    k.tube(gunk, [(math.cos(a) * r, y, CZ + math.sin(a) * r), (math.cos(a) * (r - .5), y - 3, CZ + math.sin(a) * (r - .5)), (math.cos(a) * (r - .3), -1, CZ + math.sin(a) * (r - .3))], k.rand(.15, .5), 5)

# underside of the ship with the square hatch
with k.group('belly'):
    y = 17
    for sx, sz, w, d in ((-8, 0, 12, 30), (8, 0, 12, 30), (0, -8.5, 4, 13), (0, 8.5, 4, 13)):
        k.box(dark, sx, y + 1, CZ + sz, w, 2, d)
    k.box(hatchm, 0, y + 3, CZ, 4, 0.1, 4)
    for s in (-1, 1):
        k.box(steel, s * 2.1, y + 1.5, CZ, 0.2, 3, 4.4); k.box(steel, 0, y + 1.5, CZ + s * 2.1, 4.4, 3, 0.2)
    for i in range(12): k.box(steel, 0, y - 0.1, CZ - 14 + i * 2.5, 28 if abs(i * 2.5 - 14) > 3 else 0.1, 0.3, 0.3)
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.cyl(steel, sx * 4, y - 0.6, CZ + sz * 4, 0.5, 0.6, 12); k.cyl(lampm, sx * 4, y - 0.65, CZ + sz * 4, 0.4, 0.05, 12)

with k.group('claw'):
    k.lathe(dark, [(0.2, 0.6), (0.45, 0.8), (0.4, 1.4), (0.15, 1.7), (0.001, 1.7)], n=12)
    k.torus(steel, 0, 0.7, 0, 0.4, 0.06, 16, 6)
with k.group('finger'):
    k.tube(steel, [(0, 0, 0), (0.5, -0.5, 0), (0.55, -1.3, 0), (0.2, -1.9, 0)], lambda u: 0.08 - u * 0.04, 6)
    for y, x in ((-0.5, 0.5), (-1.3, 0.55)): k.sphere(dark, x, y, 0, 0.11, 8, 6)
k.export()
