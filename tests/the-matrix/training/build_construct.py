import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dress import *

k = Kit('construct', 3); k.micro = 0.006; k.micro_min = 0.02; k.micro_skip = {'rack'}
lea = L('leather_red', 'chester', tint='#5e1a12', rough=0.42, wear=0.35)
lea2 = L('leather_red', 'tuft', tint='#3e100c', rough=0.5)
wood = L('wood_dark', 'con', tint='#3a2214', rough=0.35)
wood2 = L('wood_dark', 'tv', tint='#6a4024', rough=0.35, wear=0.3)
brass = L('brass', 'con', tint='#b09050')
cloth = L('fabric', 'tv', tint='#8a7a5a')
black = M('bakelite', '#151312', 0.3)


def armchair(k):
    for sx in (-1, 1):
        for sz in (-1, 1): k.lathe(wood, [(0.03, 0), (0.045, 0.06), (0.035, 0.1), (0.05, 0.12)], sx * 0.38, 0, sz * 0.36, 10)
    k.rbox(lea, 0, 0.22, 0, 0.92, 0.22, 0.88, 0.05)
    k.rbox(lea, 0, 0.39, 0.08, 0.6, 0.14, 0.7, 0.06)
    # piping around the cushion and a row of studs along the apron
    for y in (0.345, 0.435): k.tube(lea2, [(a, y, 0.08 + b) for a, b in rrect(0.585, 0.685, 0.06, 3) + rrect(0.585, 0.685, 0.06, 3)[:1]], 0.007, 4)
    for i in range(13): k.sphere(brass, -0.3 + i * 0.05, 0.16, 0.442, 0.008, 5, 3)
    # back
    with k.at(0, 0.3, -0.33, pitch=-0.14):
        k.rbox(lea, 0, 0.42, 0, 0.9, 0.86, 0.2, 0.08)
        k.rod(lea, (-0.42, 0.84, 0), (0.42, 0.84, 0), 0.1, 12)
        for s in (-1, 1): k.sphere(lea, s * 0.42, 0.84, 0, 0.1, 10, 6)
        # tufting
        def tuft(u, v):
            a, b = u * 5, v * 5
            d = max(abs(math.sin(PI * (a + b) / 2)), abs(math.sin(PI * (a - b) / 2))) * min(1, 8 * min(u, 1 - u, v, 1 - v))
            return ((u - .5) * 0.62, 0.15 + v * 0.66, 0.095 + 0.035 * d)
        k.grid(lea, tuft, 20, 20)
        for i in range(1, 5):
            for j in range(1, 5):
                if (i + j) % 2 == 0: k.sphere(lea2, (i / 5 - .5) * 0.62, 0.15 + j / 5 * 0.66, 0.1, 0.012, 6, 3)
    for s in (-1, 1):
        k.rbox(lea, s * 0.38, 0.45, 0.02, 0.18, 0.36, 0.86, 0.06)
        k.rod(lea, (s * 0.41, 0.64, -0.38), (s * 0.41, 0.64, 0.44), 0.12, 14)
        k.sphere(lea, s * 0.41, 0.64, 0.44, 0.12, 12, 6, (1, 1, 0.4))
        # wing
        k.rbox(lea, s * 0.4, 0.86, -0.25, 0.12, 0.42, 0.34, 0.05, yaw=s * 0.15)
        for i in range(9):
            a = -PI / 2 + i * PI * 1.5 / 8
            k.sphere(brass, s * 0.41 + math.cos(a) * 0.09 * s, 0.64 + math.sin(a) * 0.09, 0.475, 0.008, 5, 3)
        for i in range(7): k.sphere(brass, s * 0.41, 0.2 + i * 0.05, 0.455, 0.008, 5, 3)
        with k.at(s * 0.41, 0.64, 0.485, pitch=PI / 2): k.torus(lea2, 0, 0, 0, 0.06, 0.006, 16, 4)
        k.tube(lea2, [(s * 0.471, 0.3, -0.36), (s * 0.471, 0.3, 0.4)], 0.006, 4)


with k.group('armchair'):
    armchair(k)

with k.group('tv'):
    for sx in (-1, 1):
        for sz in (-1, 1):
            k.rod(wood, (sx * 0.42, 0, sz * 0.25), (sx * 0.38, 0.3, sz * 0.22), 0.018, 8, 0.035)
            k.rod(brass, (sx * 0.42, 0, sz * 0.25), (sx * 0.412, 0.06, sz * 0.244), 0.02, 8, 0.024)
    k.blk(wood2, 0, 0.28, 0, 1.05, 0.95, 0.62, bev=0.04)
    k.blk(wood, 0, 1.23, 0, 1.1, 0.05, 0.66, bev=0.015)
    k.blk(wood, 0, 0.26, 0, 1.08, 0.05, 0.64, bev=0.015)
    # bezel
    o = rrect(0.86, 0.64, 0.08); i_ = rrect(0.72, 0.52, 0.12)
    R = lambda pts, z: [(p[0], p[1] + 0.86, z) for p in pts]
    k.loft(wood, [R(o, 0.3), R(o, 0.33), R(rrect(0.84, 0.62, 0.075), 0.343), R(rrect(0.78, 0.57, 0.1), 0.343), R(i_, 0.352), R(i_, 0.31)], smooth=False, caps=False)
    k.loft(brass, [R(rrect(0.74, 0.54, 0.13), 0.352), R(rrect(0.71, 0.51, 0.12), 0.352)], smooth=False, caps=False)
    k.grid(T('tv'), lambda u, v: ((u - .5) * 0.74, 0.86 + (v - .5) * 0.54, 0.315 + 0.03 * math.sin(u * PI) * math.sin(v * PI)), 8, 6, uv=lambda u, v: (u, v))
    k.box(cloth, -0.15, 0.43, 0.312, 0.6, 0.16, 0.01)
    for i in range(6): k.box(wood, -0.15, 0.365 + i * 0.026, 0.32, 0.6, 0.01, 0.01)
    recess(k, wood, -0.15, 0.43, 0.31, 0.64, 0.2, 0.02, 0.018)
    plate(k, wood, 0.325, 0.43, 0.31, 0.27, 0.2, 0.01)
    for i in range(2):
        with k.at(0.26 + i * 0.13, 0.44, 0.32, pitch=PI / 2): k.lathe(brass, [(0.045, 0), (0.045, 0.006), (0.034, 0.01), (0.03, 0.035), (0.001, 0.038)], n=14)
        k.box(black, 0.26 + i * 0.13, 0.455, 0.358, 0.006, 0.025, 0.004)
    for i in range(3): plate(k, brass, 0.27 + i * 0.055, 0.365, 0.32, 0.035, 0.018, 0.01)
    plate(k, brass, 0, 1.205, 0.31, 0.14, 0.02, 0.006)
    for s in (-1, 1):
        with k.at(s * 0.525, 0, 0, s * PI / 2): recess(k, wood, 0, 0.77, 0, 0.48, 0.76, 0.03, 0.012)
    k.box(black, 0, 0.8, -0.36, 0.6, 0.5, 0.15, 0.05)
    for i in range(10): k.box(black, -0.4 + i * 0.09, 1.14, -0.312, 0.05, 0.1, 0.01)
    k.rod(black, (0, 0.8, -0.43), (0, 0.8, -0.5), 0.12, 14, 0.08); k.rod(brass, (0, 0.8, -0.5), (0, 0.8, -0.52), 0.05, 12)
    for s in (-1, 1): k.beam(brass, (s * 0.45, 1.05, -0.315), (s * 0.1, 0.4, -0.315), 0.02, 0.02)
    k.box(wood, 0, 0.75, -0.312, 0.95, 0.02, 0.01)
    with k.at(0, 0, -0.435, PI):
        decal(k, 'label', 0.18, 0.95, 0, 0.14, 0.1); decal(k, 'warn', -0.19, 0.66, 0, 0.08)
        for i in (-1, 1):
            for j in (-1, 1): bolt(k, brass, i * 0.23, 0.8 + j * 0.19, 0, 0.008)
    k.spline(black, [(0.2, 0.6, -0.43), (0.25, 0.3, -0.5), (0.3, 0.01, -0.6), (0.6, 0.01, -0.8)], 0.006, 6, 4)

# gun racks: one bay prototype, instanced by the view
with k.group('rack'):
    st = L('metal_brushed', 'rack', tint='#8a8e92'); gm = M('gunmetal', '#1c1d1f', 0.4, 0.7)
    for sx in (-1, 1):
        for sz in (-1, 1): k.blk(st, sx * 1.2, 0, sz * 0.25, 0.05, 2.4, 0.05)
    for y in (0.2, 0.8, 1.4, 2.0, 2.38): k.box(st, 0, y, 0, 2.45, 0.03, 0.55, 0.006)
    for sx in (-1, 1):
        k.beam(st, (sx * 1.2, 0.2, -0.25), (sx * 1.2, 1.4, 0.25), 0.02); k.beam(st, (sx * 1.2, 1.4, 0.25), (sx * 1.2, 2.38, -0.25), 0.02)
    for r, y in enumerate((0.22, 0.82, 1.42)):
        for i in range(9):
            x = -1.05 + i * 0.26
            k.box(gm, x, y + 0.25, 0, 0.04, 0.5, 0.1); k.box(gm, x, y + 0.2, 0.08, 0.03, 0.12, 0.08, pitch=0.3); k.box(gm, x, y + 0.08, -0.02, 0.04, 0.16, 0.16)
            k.box(gm, x, y + 0.54, 0, 0.02, 0.08, 0.02); k.box(gm, x, y + 0.32, -0.07, 0.03, 0.14, 0.04)
    for i in range(5): k.blk(gm, -0.95 + i * 0.47, 2.02, 0, 0.38, 0.22, 0.3, bev=0.01)
k.export()
