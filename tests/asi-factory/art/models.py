# blender -b --python tests/asi-factory/art/models.py -- <outdir> [only,names] [scale]
import sys, os, math, random, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import *

ONLY = set(ARGS[1].split(',')) if len(ARGS) > 1 and ARGS[1] != 'all' else None
SC = float(ARGS[2]) if len(ARGS) > 2 else 1.0
PPU = 96


def pal():
    global HULL, DARK, STEEL, BONE, BONE2, BRASS, COPPER, RUBBER, GLASS, TRIM
    HULL = mat('hull', '#565c78', 0.42, 0.5, grime=0.4, panel=2.2)
    DARK = mat('dark', '#2a2d42', 0.5, 0.4, grime=0.35, panel=3)
    STEEL = mat('steel', '#9aa2b8', 0.32, 0.8, grime=0.3)
    BONE = mat('bone', '#e2dccf', 0.38, 0.1, grime=0.25, panel=1.6)
    BONE2 = mat('bone2', '#aaa8ae', 0.42, 0.2, grime=0.3, panel=2.4)
    BRASS = mat('brass', '#d6a04a', 0.3, 1.0, grime=0.2)
    COPPER = mat('copper', '#c8703c', 0.32, 1.0, grime=0.25)
    RUBBER = mat('rubber', '#15161f', 0.7, 0.0)
    GLASS = mat('glass', '#101a33', 0.12, 0.6, coat=1.0)
    TRIM = mat('trim', '#e08a2e', 0.4, 0.3, grime=0.25)


def paint(c):
    return mat('p' + c, c, 0.4, 0.25, grime=0.3, panel=2.5)


def base(s, accent=None, c=0.28):
    w = s - 0.12
    slab(DARK, 0, 0, 0, w, w, 0.14, c, 0.03)
    slab(HULL, 0, 0, 0.14, w - 0.16, w - 0.16, 0.06, c * 0.8, 0.02)
    for sx in (-1, 1):
        for sy in (-1, 1):
            q = w / 2 - c * 0.75
            cyl(STEEL, sx * q, sy * q, 0.14, 0.06, 0.08, n=8, bevel=0.01)
    if accent:
        for a in range(4):
            g = group(rz=a * 90)
            box(glow(accent, 3), 0, -w / 2 + 0.01, 0.05, w * 0.3, 0.04, 0.04, 0, p=g)
    return 0.2


def vents(x, y, z, w, d, n=5, p=None, m=None, along='y'):
    box(RUBBER, x, y, z, w, d, 0.02, 0, p=p)
    for i in range(n):
        if along == 'y': box(m or STEEL, x, y - d / 2 + (i + 0.5) * d / n, z, w, d / n * 0.5, 0.05, 0.005, p=p)
        else: box(m or STEEL, x - w / 2 + (i + 0.5) * w / n, y, z, w / n * 0.5, d, 0.05, 0.005, p=p)


# ------------------------------------------------------------------ machines
# Anchor points for runtime animation are mirrored in games/asi-factory/js/art.js.

def miner():
    A = '#ffb02e'
    z = base(2, A)
    # four armoured feet and an open derrick around a central bore
    for i in range(4):
        g = group(rz=45 + i * 90)
        box(BONE, 0.78, 0, z, 0.42, 0.5, 0.34, 0.04, p=g, top=(0.6, 0.75))
        box(TRIM, 0.74, 0, z + 0.34, 0.2, 0.3, 0.05, 0.015, p=g)
        strut(STEEL, (0.72, 0, z + 0.3), (0.36, 0, 1.25), 0.055, p=g)
        strut(DARK, (0.8, 0.14, z + 0.2), (0.4, 0.1, 1.0), 0.03, p=g)
    cyl(RUBBER, 0, 0, z, 0.56, 0.03, bevel=0)
    ring(STEEL, 0, 0, z + 0.08, 0.58, 0.07, 0.08)
    ring(glow(A, 3), 0, 0, z + 0.05, 0.47, 0.025, 0.02)
    # motor housing on the back
    slab(HULL, 0, 0.68, z, 0.8, 0.36, 0.5, 0.08)
    vents(0, 0.68, z + 0.5, 0.6, 0.24, 6, along='x')
    pipe(COPPER, [(0.4, 0.68, 0.5), (0.62, 0.5, 0.55), (0.6, 0.2, 0.3)], 0.05)
    pipe(COPPER, [(-0.4, 0.68, 0.5), (-0.62, 0.5, 0.55), (-0.6, 0.2, 0.3)], 0.05)


def miner_top():
    ring(BONE, 0, 0, 1.25, 0.42, 0.09, 0.09, n=8)
    ring(TRIM, 0, 0, 1.36, 0.42, 0.05, 0.025, n=8)


def smelter():
    A = '#ff7a2e'
    z = base(2, A)
    # squat furnace body
    lathe(HULL, [(0, 0), (0.74, 0), (0.78, 0.1), (0.74, 0.62), (0.6, 0.86), (0.42, 0.92), (0.36, 0.92), (0.34, 0.7), (0, 0.7)], 0, 0.05, z, n=12, smooth=False)
    cyl(glow(A, 6), 0, 0.05, z + 0.7, 0.35, 0.04, bevel=0)
    ring(BRASS, 0, 0.05, z + 0.93, 0.4, 0.06, 0.04, n=24)
    for i in range(12):
        if i % 2: continue
        g = group((0, 0.05, 0), rz=i * 30 + 15)
        box(BONE, 0.76, 0, z + 0.08, 0.14, 0.36, 0.56, 0.03, p=g, top=(0.7, 0.85))
    for i in range(12):
        if i % 2 == 0: continue
        g = group((0, 0.05, 0), rz=i * 30 + 15)
        for k in range(3): box(glow(A, 5), 0.755, 0, z + 0.2 + k * 0.13, 0.04, 0.24, 0.06, 0, p=g)
    # twin stacks
    for sx in (-1, 1):
        cyl(DARK, sx * 0.66, 0.62, z, 0.17, 1.25, 0.13, n=16)
        cyl(STEEL, sx * 0.66, 0.62, z + 1.2, 0.17, 0.1, n=16)
        cyl(TRIM, sx * 0.66, 0.62, z + 0.9, 0.155, 0.1, n=16, bevel=0)
        cyl(glow(A, 3), sx * 0.66, 0.62, z + 1.29, 0.1, 0.02, n=12, bevel=0)
    # crucible lip at the front
    box(DARK, 0, -0.74, z, 0.6, 0.3, 0.22, 0.03)
    box(glow(A, 5), 0, -0.76, z + 0.22, 0.4, 0.16, 0.02, 0)


def fab():
    A = '#4fe08a'
    z = base(2, A)
    slab(BONE2, 0, 0, z, 1.6, 1.6, 0.3, 0.3, 0.04, top=0.96)
    # assembly well
    cyl(DARK, 0, 0, z + 0.3, 0.56, 0.04, n=8, rz=22.5)
    cyl(RUBBER, 0, 0, z + 0.33, 0.46, 0.02, n=32, bevel=0)
    ring(glow(A, 3), 0, 0, z + 0.35, 0.44, 0.018, 0.012)
    ring(STEEL, 0, 0, z + 0.36, 0.54, 0.05, 0.05, n=8, rz=22.5)
    # corner pods
    G = paint('#3f9e6a')
    for i, (sx, sy) in enumerate([(-1, -1), (1, -1), (1, 1), (-1, 1)]):
        h = 0.42 if sy > 0 else 0.26
        slab(BONE, sx * 0.56, sy * 0.56, z + 0.28, 0.46, 0.46, h, 0.12, 0.04, top=0.8)
        slab(G, sx * 0.56, sy * 0.56, z + 0.28 + h, 0.3, 0.3, 0.04, 0.08, 0.01)
        cyl(STEEL, sx * 0.56, sy * 0.56, z + 0.32 + h, 0.07, 0.06, n=12)
    vents(0, 0.68, z + 0.3, 0.5, 0.16, 6, along='x')
    box(DARK, 0, -0.7, z + 0.3, 0.5, 0.14, 0.08, 0.02)
    for i in range(4): box(glow(A, 4), -0.18 + i * 0.12, -0.7, z + 0.38, 0.07, 0.07, 0.02, 0)
    for sx in (-1, 1):
        pipe(RUBBER, [(sx * 0.7, -0.3, z + 0.36), (sx * 0.74, 0, z + 0.42), (sx * 0.7, 0.3, z + 0.36)], 0.04)


def burner():
    A = '#ffcf4a'
    z = base(2, A)
    # boiler lying on its side plus turbine and a hopper
    slab(HULL, -0.1, 0.1, z, 1.5, 1.4, 0.16, 0.2)
    o = cyl(paint('#b5532e'), -0.72, 0.3, z + 0.52, 0.4, 1.3, n=24, ry=90, bevel=0.05)
    for i in range(5): cyl(BRASS if i in (0, 4) else DARK, -0.66 + i * 0.28, 0.3, z + 0.52, 0.425, 0.07, n=24, ry=90, bevel=0.01)
    cyl(DARK, 0.6, 0.55, z, 0.2, 1.5, 0.15, n=16)
    for k in range(3): cyl(STEEL, 0.6, 0.55, z + 0.9 + k * 0.25, 0.2, 0.07, n=16)
    cyl(glow('#ff8a3a', 4), 0.6, 0.55, z + 1.5, 0.11, 0.02, bevel=0, n=12)
    # firebox
    slab(DARK, -0.35, -0.45, z + 0.1, 0.8, 0.6, 0.5, 0.1)
    slab(BONE, -0.35, -0.45, z + 0.6, 0.7, 0.5, 0.08, 0.1)
    for i in range(4): box(glow('#ff8a3a', 6), -0.59 + i * 0.16, -0.755, z + 0.22, 0.09, 0.03, 0.26, 0)
    vents(-0.35, -0.45, z + 0.68, 0.44, 0.3, 4, m=glow('#ffb04a', 3))
    # coil stack
    cyl(STEEL, 0.48, -0.42, z + 0.1, 0.26, 0.2, n=20)
    for k in range(5): torus(COPPER, 0.48, -0.42, z + 0.36 + k * 0.1, 0.17, 0.045, n=24)
    cyl(BONE, 0.48, -0.42, z + 0.3, 0.09, 0.62, n=12)
    ball(glow(A, 5), 0.48, -0.42, z + 0.98, 0.11)
    pipe(STEEL, [(0.1, 0.0, z + 0.6), (0.3, -0.1, z + 0.75), (0.45, -0.3, z + 0.3)], 0.06)


def pylon():
    A = '#7fd8ff'
    prism(DARK, ngon(0.36, 6), 0, 0.1, bevel=0.02)
    prism(HULL, ngon(0.26, 6), 0.1, 0.14, bevel=0.02, top=0.7)
    cyl(BONE, 0, 0, 0.2, 0.09, 1.25, 0.05, n=10)
    for k in range(3): cyl(STEEL if k != 1 else COPPER, 0, 0, 0.95 + k * 0.14, 0.2 - k * 0.03, 0.05, n=16, bevel=0.01)
    for i in range(3):
        a = rad(90 + i * 120)
        strut(DARK, (0.24 * math.cos(a), 0.24 * math.sin(a), 0.1), (0.05 * math.cos(a), 0.05 * math.sin(a), 0.8), 0.03)
    ball(glow(A, 5), 0, 0, 1.55, 0.11)


def lab():
    A = '#38d6ff'
    z = base(2, A)
    # rows of server monoliths around a coolant well
    slab(HULL, 0, 0, z, 1.64, 1.64, 0.12, 0.25)
    for sx in (-1, 1):
        for j in range(3):
            y = -0.52 + j * 0.52
            h = 0.62 + j * 0.16
            slab(BONE, sx * 0.52, y, z + 0.1, 0.46, 0.42, h, 0.07, 0.035, top=(0.86, 0.9))
            box(DARK, sx * 0.52, y, z + 0.1 + h, 0.3, 0.28, 0.03, 0.01)
            box(glow(A, 4), sx * 0.52, y, z + 0.13 + h, 0.06, 0.22, 0.02, 0)
            for k in range(4):
                box(glow(A if (k + j) % 3 else '#9fffe0', 4), sx * 0.52, y - 0.212 + k * 0.004, z + 0.2 + k * 0.12, 0.28, 0.02, 0.035, 0)
    box(DARK, 0, 0, z + 0.1, 0.44, 1.5, 0.14, 0.02)
    box(glow(A, 2.5), 0, 0, z + 0.24, 0.26, 1.36, 0.02, 0)
    for j in range(6): box(STEEL, 0, -0.6 + j * 0.24, z + 0.24, 0.4, 0.05, 0.06, 0.01)


def splitter():
    prism(DARK, ngon(0.5, 8), 0, 0.16, bevel=0.02)
    prism(BONE2, ngon(0.42, 8), 0.16, 0.1, bevel=0.02, top=0.9)
    cyl(RUBBER, 0, 0, 0.26, 0.26, 0.02, bevel=0)
    ring(BRASS, 0, 0, 0.28, 0.28, 0.035, 0.03)
    for i in range(4):
        g = group(rz=i * 90 + 45)
        box(TRIM, 0.36, 0, 0.2, 0.1, 0.16, 0.1, 0.02, p=g)


def solar():
    z = 0.0
    for sx in (-1, 1):
        for sy in (-1, 1): cyl(DARK, sx * 0.6, sy * 0.6, 0, 0.08, 0.3, n=8)
    cell = mat('cell', '#27306e', 0.2, 0.6, coat=1)
    cell2 = mat('cell2', '#34448f', 0.2, 0.6, coat=1)
    for j in range(2):
        g = group((0, -0.47 + j * 0.94, 0.36)); g.rotation_euler = (rad(14), 0, 0)
        box(BONE, 0, 0, 0, 1.86, 0.86, 0.05, 0.015, p=g)
        for a in range(6):
            for b in range(3):
                box(cell if (a + b) % 2 else cell2, -0.75 + a * 0.3, -0.26 + b * 0.26, 0.05, 0.27, 0.23, 0.015, 0, p=g)
        box(BRASS, 0, 0, 0.05, 0.03, 0.84, 0.03, 0, p=g)


def depot():
    A = '#b48cff'
    z = base(2, A)
    lathe(BONE, [(0, 0), (0.8, 0), (0.8, 0.14), (0.62, 0.3), (0.5, 0.3), (0.46, 0.2), (0, 0.2)], 0, 0, z, n=8, smooth=False, rz=22.5)
    cyl(DARK, 0, 0, z + 0.2, 0.47, 0.03, bevel=0)
    for r in (0.38, 0.24): ring(glow(A, 4), 0, 0, z + 0.24, r, 0.025, 0.012)
    cyl(glow('#e0ccff', 5), 0, 0, z + 0.23, 0.1, 0.03, bevel=0)
    for i in range(4):
        g = group(rz=45 + i * 90)
        box(HULL, 0.78, 0, z, 0.3, 0.36, 0.5, 0.04, p=g, top=0.7)
        o = box(BONE, 0.74, 0, z + 0.45, 0.16, 0.22, 0.75, 0.03, p=g, top=0.5, ry=-18)
        box(glow(A, 5), 0.66, 0, z + 0.6, 0.06, 0.08, 0.5, 0, p=g, ry=-18)
        ball(STEEL, 0.52, 0, z + 1.17, 0.07, p=g)


def forge():
    A = '#ff5fd2'
    z = base(3, A, 0.5)
    lathe(HULL, [(0, 0), (1.3, 0), (1.3, 0.2), (1.15, 0.42), (0.86, 0.5), (0.8, 0.36), (0, 0.36)], 0, 0, z, n=6, smooth=False, rz=30)
    lathe(BONE, [(1.16, 0.4), (1.2, 0.44), (0.95, 0.62), (0.84, 0.62), (0.84, 0.5)], 0, 0, z, n=6, smooth=False, rz=30)
    cyl(GLASS, 0, 0, z + 0.36, 0.82, 0.06, n=48)
    ring(BRASS, 0, 0, z + 0.62, 0.86, 0.05, 0.05)
    ring(glow(A, 4), 0, 0, z + 0.43, 0.7, 0.03, 0.015)
    ring(glow(A, 3), 0, 0, z + 0.43, 0.45, 0.02, 0.015, n=6)
    for i in range(6):
        g = group(rz=i * 60 + 30)
        box(DARK, 1.22, 0, z, 0.36, 0.5, 0.5, 0.05, p=g, top=0.8)
        box(BONE, 1.2, 0, z + 0.5, 0.26, 0.36, 0.5 if i in (0, 1, 2) else 0.3, 0.04, p=g, top=0.6)
        hh = 1.0 if i in (0, 1, 2) else 0.8
        shard(glow(A, 5), 1.2, 0, z + hh + 0.14, 0.08, 0.26, p=g)
        g2 = group(rz=i * 60)
        box(glow(A, 4), 1.13, 0, z + 0.08, 0.04, 0.6, 0.07, 0, p=g2)
        strut(glow('#ff9be6', 2.5), (0.7 * 1, 0, z + 0.44), (0.46, 0, z + 0.44), 0.015, p=g2)


def fusion():
    A = '#8fb8ff'
    z = base(3, A, 0.6)
    cyl(HULL, 0, 0, z, 1.3, 0.2, 1.2, n=32)
    torus(BONE, 0, 0, z + 0.5, 0.86, 0.31, n=48)
    torus(glow(A, 5), 0, 0, z + 0.79, 0.86, 0.075, n=48)
    for i in range(12):
        g = group(rz=i * 30)
        torus(BRASS if i % 3 == 0 else DARK, 0.86, 0, z + 0.52, 0.33, 0.06 if i % 3 else 0.08, p=g, rx=90, n=20)
        if i % 3 == 1: box(glow(A, 5), 0.86, 0.24, z + 0.8, 0.3, 0.16, 0.05, 0.01, p=g)
    cyl(DARK, 0, 0, z + 0.2, 0.42, 0.9, 0.34, n=24)
    for k in range(4): torus(COPPER, 0, 0, z + 0.5 + k * 0.14, 0.42 - k * 0.012, 0.04)
    cyl(BONE, 0, 0, z + 1.1, 0.36, 0.14, 0.24, n=24)
    ball(glow('#cfe0ff', 6), 0, 0, z + 1.36, 0.17)
    for i in range(4):
        g = group(rz=45 + i * 90)
        cyl(BONE2, 1.5, 0, z, 0.2, 0.6, n=16, p=g)
        ball(BONE, 1.5, 0, z + 0.6, 0.2, p=g, sz=0.6)
        cyl(glow(A, 4), 1.5, 0, z + 0.3, 0.205, 0.06, n=16, p=g, bevel=0)


def gate():
    A = '#c9a2ff'
    prism(DARK, ngon(0.48, 6, 0), 0, 0.12, bevel=0.02)
    prism(BONE, ngon(0.38, 6, 0), 0.12, 0.1, bevel=0.02, top=0.85)
    prism(glow(A, 4), ngon(0.24, 6, 0), 0.22, 0.02, bevel=0)
    for sx in (-1, 1):
        box(HULL, sx * 0.34, 0.05, 0.1, 0.14, 0.24, 0.7, 0.03, top=0.6)
        box(BRASS, sx * 0.34, 0.05, 0.8, 0.1, 0.16, 0.08, 0.02)
        box(glow(A, 5), sx * 0.27, 0.05, 0.3, 0.03, 0.1, 0.4, 0)


def yard():
    A = '#7dffb0'
    z = base(3, A, 0.4)
    slab(RUBBER, 0, 0, z, 1.7, 2.5, 0.04, 0.2, 0.01)
    for sx in (-1, 1):
        box(glow(A, 3), sx * 0.72, 0, z + 0.04, 0.04, 2.2, 0.02, 0)
        # side gantries
        slab(HULL, sx * 1.14, 0, z, 0.5, 2.6, 0.5, 0.1)
        slab(BONE, sx * 1.14, 0, z + 0.5, 0.44, 2.5, 0.16, 0.1, top=0.9)
        box(DARK, sx * 1.14, 0, z + 0.66, 0.14, 2.3, 0.04, 0.01)
        for j in range(5):
            box(TRIM if j % 2 == 0 else STEEL, sx * 1.14, -1.0 + j * 0.5, z + 0.66, 0.36, 0.12, 0.07, 0.015)
        for j in range(6): box(glow(A, 4), sx * 0.885, -1.0 + j * 0.4, z + 0.25, 0.02, 0.2, 0.06, 0)
    for j in range(5):
        prism(paint('#c9a23a'), [(-0.3, 0), (0, 0.22), (0.3, 0), (0.3, -0.1), (0, 0.12), (-0.3, -0.1)], z + 0.04, 0.015, 0, -0.9 + j * 0.45, 0)
    # control tower at the back left
    slab(BONE, -1.1, 1.05, z + 0.6, 0.56, 0.56, 0.7, 0.12, top=0.85)
    slab(GLASS, -1.1, 1.05, z + 1.3, 0.6, 0.6, 0.2, 0.14)
    slab(glow(A, 3), -1.1, 1.05, z + 1.36, 0.61, 0.61, 0.05, 0.14, 0)
    slab(HULL, -1.1, 1.05, z + 1.5, 0.5, 0.5, 0.08, 0.12)
    cyl(STEEL, -1.1, 1.05, z + 1.58, 0.025, 0.5, n=6, bevel=0)


# ------------------------------------------------------------------ the Core, four stages
ERA = ['#ffb02e', '#2ee6c8', '#ff4f9a', '#c9a2ff']


def core(stage):
    A = ERA[stage]
    G1 = glow(A, 4)
    # foundation
    slab(DARK, 0, 0, 0, 5.96, 5.96, 0.2, 0.7, 0.05)
    prism(HULL, ngon(2.95, 8), 0.2, 0.18, bevel=0.04, top=0.97)
    for i in range(4):
        g = group(rz=i * 90)
        # a full-width intake dock so a belt on any edge tile lands somewhere
        box(HULL, 2.72, 0, 0.2, 0.44, 4.9, 0.1, 0.03, p=g)
        for k in range(6):
            yy = -2.5 + k
            if abs(yy) > 2.4: yy *= 0.93
            box(RUBBER, 2.76, yy, 0.3, 0.34, 0.62, 0.02, 0, p=g)
            box(G1, 2.56, yy, 0.3, 0.05, 0.5, 0.03, 0, p=g)
        for k in range(7): box(STEEL, 2.76, (-3 + k) * 0.82, 0.3, 0.4, 0.08, 0.06, 0.01, p=g)
    for i in range(8):
        g = group(rz=i * 45)
        if i % 2 == 0:
            box(STEEL, 2.45, 0, 0.36, 0.3, 1.6, 0.14, 0.03, p=g)
            box(G1, 2.45, 0, 0.5, 0.06, 1.3, 0.03, 0, p=g)
        else:
            slab(DARK, 3.25, 0, 0.2, 0.7, 0.9, 0.3, 0.15, p=g, top=0.8)
            cyl(G1, 3.25, 0, 0.5, 0.14, 0.04, n=12, p=g, bevel=0)
            box(BONE2, 2.45, 0, 0.36, 0.5, 1.3, 0.22, 0.05, p=g, top=0.85)
            for k in range(4): box(DARK if k % 2 else G1, 2.45, -0.36 + k * 0.24, 0.58, 0.26, 0.12, 0.04, 0.01, p=g)
    z = 0.38
    # conduits to the centre
    for i in range(8):
        g = group(rz=i * 45 + 22.5)
        box(DARK, 1.9, 0, z, 1.3, 0.22, 0.06, 0.01, p=g)
        box(glow(A, 2 + stage), 1.9, 0, z + 0.06, 1.3, 0.06, 0.02, 0, p=g)
    # central dais
    lathe(BONE2, [(0, 0), (1.75, 0), (1.75, 0.15), (1.5, 0.4), (0, 0.4)], 0, 0, z, n=8, smooth=False, rz=22.5)
    lathe(DARK, [(0, 0.4), (1.3, 0.4), (1.2, 0.55), (0, 0.55)], 0, 0, z, n=48)
    ring(G1, 0, 0, z + 0.56, 1.08, 0.04, 0.02)
    ring(BRASS if stage >= 2 else STEEL, 0, 0, z + 0.42, 1.42, 0.07, 0.05, n=8, rz=22.5)

    # petals / buttresses grow with each stage
    n = [4, 4, 6, 8][stage]
    hgt = [1.0, 1.7, 2.4, 3.2][stage]
    for i in range(n):
        a = i * 360 / n + (45 if n == 4 else 22.5 if n == 8 else 0)
        g = group(rz=a)
        back = math.sin(rad(a))  # keep the front petals lower so the heart stays visible
        h = hgt * (0.55 + 0.45 * (back * 0.5 + 0.5)) if stage else hgt
        box(HULL, 1.75, 0, z, 0.6, 0.62, 0.5, 0.06, p=g, top=0.8)
        def at(t, off=0.0):
            bulge, lean = [(0.2, 0.5), (0.55, 0.9), (0.5, 0.7), (0.75, 0.55)][stage]
            r0 = 1.8 + bulge * math.sin(t * 2.6) - lean * t ** 1.8
            return (r0 + off, 0, z + 0.4 + t * h)
        N_ = 10
        ts = [k / N_ for k in range(N_ + 1)]
        W0 = [0.26, 0.36, 0.34, 0.3][stage]
        wd = [W0 * (1 - t) ** 0.8 + 0.03 for t in ts]
        horn(BONE, [at(t) for t in ts], wd, p=g, flat=1.25, n=6)
        horn(DARK, [at(t, 0.12 * (1 - t)) for t in ts[:8]], [w * 0.8 for w in wd[:8]], p=g, flat=0.7, n=6)
        horn(G1, [at(t, -w * 0.95) for t, w in zip(ts[1:9], wd[1:9])], [0.045] * 8, p=g, flat=1.6, n=4)
        if stage >= 2:
            for t in (0.25, 0.5):
                c0 = at(t); w = W0 * (1 - t) ** 0.8 + 0.08
                horn(BRASS, [(c0[0], 0, c0[2] - 0.05), (c0[0], 0, c0[2] + 0.06)], [w, w], p=g, flat=1.25)
        if stage >= 3:
            tip = at(1.0); shard(G1, tip[0], 0, tip[2] + 0.35, 0.1, 0.45, p=g)
    # heart pedestal
    lathe(HULL, [(0, 0.5), (0.7, 0.5), (0.5, 0.8), (0.36, 1.0 + stage * 0.15), (0.55, 1.15 + stage * 0.15), (0, 1.1 + stage * 0.15)], 0, 0, z, n=32)
    for k in range(2 + stage):
        torus(COPPER if stage < 2 else BRASS, 0, 0, z + 0.72 + k * 0.09, 0.56 - k * 0.035, 0.035)
    if stage == 0:
        # scaffolding crates of the landing kit
        for (x, y, r) in [(-1.9, -1.2, 20), (2.0, 1.0, -15), (1.6, -1.7, 40)]:
            box(TRIM, x, y, z, 0.4, 0.4, 0.32, 0.04, rz=r)
            box(DARK, x, y, z + 0.32, 0.3, 0.3, 0.03, 0.01, rz=r)
        cyl(STEEL, -1.5, 1.6, z, 0.04, 2.0, n=8)
        ball(glow('#ff5040', 6), -1.5, 1.6, z + 2.02, 0.07)
        lathe(BONE, [(0, 0), (0.4, 0.18), (0.42, 0.22), (0, 0.06)], -1.5, 1.6, z + 1.5, n=20, rx=35, ry=-20)
    if stage >= 2:
        for i in range(4):
            g = group(rz=i * 90 + 45)
            for k in (-1, 1):
                box(BONE, 2.2, k * 0.95, z, 0.3, 0.3, 0.4 + 0.25 * stage, 0.04, p=g, top=0.7)
                box(G1, 2.2, k * 0.95, z + 0.4 + 0.25 * stage, 0.14, 0.14, 0.05, 0, p=g)
    if stage == 1:
        for i in range(4):
            g = group(rz=i * 90)
            for k in (-1, 0, 1):
                box(BONE, 2.05, k * 0.42, z, 0.34, 0.32, 0.5 + (k == 0) * 0.3, 0.03, p=g, top=0.85)
                box(G1, 2.05, k * 0.42, z + 0.5 + (k == 0) * 0.3, 0.08, 0.22, 0.04, 0, p=g)
    if stage >= 2:
        for i in range(n):
            g = group(rz=i * 360 / n + (30 if n == 6 else 0))
            crystal(glow(A, 3), 2.25, 0, z, 0.13, 0.5 + 0.3 * (stage - 2), ry=15, p=g)
    if stage >= 3:
        ring(BRASS, 0, 0, z + 0.02, 2.62, 0.05, 0.03, n=8, rz=22.5)
        for i in range(4):
            g = group(rz=i * 90 + 45)
            horn(BRASS, [(3.25, 0, 0.5), (3.3, 0, 1.2), (3.0, 0, 2.0), (2.6, 0, 2.5)], [0.16, 0.13, 0.08, 0.02], p=g)


# ------------------------------------------------------------------ ships (top-down, nose along +x)
def hull_pts(pts):
    return pts + [(x, -y) for x, y in reversed(pts) if y != 0]


def ship(kind, enemy=False):
    body = mat('ebody', '#3a2f45', 0.4, 0.6, grime=0.3) if enemy else BONE
    dark = mat('edark', '#1c1624', 0.5, 0.6) if enemy else HULL
    acc = mat('eacc', '#a3203c', 0.4, 0.4) if enemy else paint({'swarm': '#3fbf7f', 'frigate': '#3f7fe0', 'colossus': '#d6a04a'}[kind])
    G1 = glow('#ff3050' if enemy else {'swarm': '#7dffb0', 'frigate': '#6fb8ff', 'colossus': '#ffcf5a'}[kind], 6)
    if kind == 'swarm':
        if enemy:
            prism(body, hull_pts([(0.5, 0), (0.0, 0.18), (0.3, 0.45), (-0.35, 0.3), (-0.25, 0)]), 0, 0.12, bevel=0.02, top=0.8)
        else:
            prism(body, hull_pts([(0.5, 0), (-0.1, 0.16), (-0.35, 0.42), (-0.3, 0.1), (-0.38, 0)]), 0, 0.12, bevel=0.02, top=0.8)
        prism(acc, hull_pts([(0.25, 0), (-0.2, 0.12), (-0.25, 0)]), 0.1, 0.08, bevel=0.01, top=0.7)
        ball(G1, -0.36, 0, 0.07, 0.09)
    elif kind == 'frigate':
        if enemy:
            prism(dark, hull_pts([(0.5, 0), (0.95, 0.3), (0.2, 0.42), (-0.6, 0.62), (-0.8, 0.2), (-0.7, 0)]), 0, 0.16, bevel=0.03, top=0.92)
            prism(body, hull_pts([(0.6, 0), (0.1, 0.25), (-0.65, 0.3), (-0.75, 0)]), 0.12, 0.16, bevel=0.03, top=0.8)
            for s in (-1, 1): prism(acc, [(0.9, 0.3 * s), (0.2, 0.36 * s), (0.3, 0.26 * s)], 0.14, 0.06, bevel=0)
        else:
            prism(dark, hull_pts([(1.0, 0), (0.3, 0.2), (-0.2, 0.55), (-0.7, 0.55), (-0.6, 0.25), (-0.8, 0)]), 0, 0.14, bevel=0.03, top=0.94)
            prism(body, hull_pts([(0.95, 0), (0.4, 0.17), (-0.6, 0.24), (-0.75, 0)]), 0.1, 0.16, bevel=0.03, top=0.8)
            for s in (-1, 1):
                box(body, -0.4, s * 0.48, 0.05, 0.7, 0.16, 0.18, 0.04, top=0.8)
                box(acc, -0.3, s * 0.48, 0.23, 0.4, 0.08, 0.03, 0.01)
                cyl(STEEL, -0.1, s * 0.48, 0.14, 0.03, 0.6, n=8, ry=90, bevel=0)
        box(acc, -0.25, 0, 0.26, 0.5, 0.14, 0.08, 0.03, top=0.7)
        box(G1, 0.15, 0, 0.26, 0.16, 0.08, 0.03, 0)
        for s in (-1, 1): ball(G1, -0.8, s * 0.13, 0.1, 0.09)
    else:
        if enemy:
            prism(dark, hull_pts([(1.5, 0), (0.6, 0.35), (1.1, 0.8), (0.0, 0.7), (-0.6, 1.15), (-1.2, 0.7), (-1.3, 0)]), 0, 0.26, bevel=0.05, top=0.93)
            prism(body, hull_pts([(1.2, 0), (0.3, 0.4), (-0.5, 0.75), (-1.15, 0.4), (-1.2, 0)]), 0.22, 0.24, bevel=0.05, top=0.8)
            for s in (-1, 1):
                for k in range(3): prism(acc, [(0.5 - k * 0.5, s * 0.5), (0.1 - k * 0.5, s * (0.75 + k * 0.12)), (0.0 - k * 0.5, s * 0.5)], 0.26, 0.12, bevel=0.02, top=0.6)
            ring(acc, -0.3, 0, 0.5, 0.3, 0.07, 0.08, n=6)
            ball(G1, -0.3, 0, 0.52, 0.2)
        else:
            prism(dark, hull_pts([(1.6, 0), (1.2, 0.22), (0.4, 0.42), (0.0, 0.95), (-1.0, 1.05), (-1.3, 0.6), (-1.35, 0)]), 0, 0.26, bevel=0.05, top=0.95)
            prism(body, hull_pts([(1.5, 0), (1.0, 0.2), (0.2, 0.36), (-1.1, 0.5), (-1.25, 0)]), 0.22, 0.22, bevel=0.05, top=0.85)
            for s in (-1, 1):
                prism(body, [(0.25, s * 0.5), (-0.1, s * 0.92), (-0.95, s * 0.98), (-1.1, s * 0.55)], 0.2, 0.16, bevel=0.04)
                box(acc, -0.55, s * 0.74, 0.36, 0.7, 0.12, 0.04, 0.01)
                for k in range(3):
                    cyl(dark, 0.5 - k * 0.5, s * (0.3 + k * 0.04), 0.4, 0.11, 0.1, n=12)
                    cyl(STEEL, 0.5 - k * 0.5, s * (0.3 + k * 0.04), 0.46, 0.025, 0.3, n=6, ry=90, bevel=0)
                box(G1, 0.75, s * 0.3, 0.26, 0.6, 0.04, 0.03, 0, rz=-s * 14)
            prism(acc, hull_pts([(0.3, 0), (-0.2, 0.2), (-0.9, 0.22), (-1.0, 0)]), 0.42, 0.16, bevel=0.03, top=0.75)
            box(body, -0.6, 0, 0.56, 0.4, 0.26, 0.16, 0.04, top=0.7)
            box(G1, -0.42, 0, 0.62, 0.06, 0.2, 0.05, 0)
        r = random.Random(4)
        for _ in range(26):
            box(r.choice([dark, body, STEEL if not enemy else dark]), r.uniform(-1.1, 0.6), r.uniform(-0.5, 0.5), 0.25, r.uniform(0.06, 0.2), r.uniform(0.05, 0.12), r.uniform(0.04, 0.1), 0.01)
        for s in (-1, 0, 1): ball(G1, -1.36, s * 0.36, 0.14, 0.14, sx=0.6)


# ------------------------------------------------------------------ scenery
def rocks(i):
    r = random.Random(10 + i * 3)
    m1 = mat('rock', '#55536e', 0.75, 0.0, grime=0.55)
    m2 = mat('rock2', '#6c6884', 0.75, 0.0, grime=0.5)
    m3 = mat('rock3', '#403e58', 0.8, 0.0, grime=0.5)
    vein = glow(['#4ff0d0', '#b48cff', '#4ff0d0'][i], 2.5)
    # basalt columns on a hex lattice, tallest off-centre
    px, py = r.uniform(-0.3, 0.3), r.uniform(0, 0.4)
    R0 = 0.3
    for q in range(-4, 5):
        for w in range(-4, 5):
            x = R0 * 1.75 * (q + w / 2); y = R0 * 1.52 * w
            d = math.hypot(x - px, y - py); dc = math.hypot(x, y)
            if dc > 1.2 + r.uniform(-0.25, 0.1): continue
            h = max(0.12, (1.9 - d * 1.35) * r.uniform(0.7, 1.15))
            o = lathe(r.choice([m1, m1, m2, m3]), [(R0, -0.05), (R0, h - 0.06), (R0 * 0.82, h), (0, h + 0.02)], x, y, 0, n=6, rz=30, rx=r.uniform(-4, 4), ry=r.uniform(-4, 4), smooth=False)
            if r.random() < 0.12: crystal(vein, x, y, h, 0.06, 0.25, rx=r.uniform(-20, 20), ry=r.uniform(-20, 20))
    for k in range(7):
        a = r.uniform(0, 6.28)
        ball(m3, math.cos(a) * 1.35, math.sin(a) * 1.35, 0.05, r.uniform(0.08, 0.18), sub=1, smooth=False, jitter=0.25, seed=k, sz=0.7)


ORES = {'iron': ('#7f93b8', '#c5d6f5', 0.8), 'copper': ('#b8602e', '#ffab6a', 0.9), 'carbon': ('#34303f', '#8a80b0', 0.4),
        'quartz': ('#a8dcf5', '#e8fbff', 0.1), 'star': ('#ffcf5a', '#fff3c0', 0.5)}


def ore(kind, i):
    c1, c2, me = ORES[kind]
    r = random.Random(sum(map(ord, kind)) + i * 7)
    if kind in ('quartz', 'star'):
        m = mat('o' + kind, c1, 0.15, me, emit=0.5 if kind == 'quartz' else 1.6, coat=1)
        m2 = mat('p' + kind, c2, 0.15, me, emit=0.7 if kind == 'quartz' else 2.2)
        for k in range(6 if kind == 'quartz' else 5):
            a = r.uniform(0, 6.28); d = r.uniform(0, 0.28) if k else 0
            h = r.uniform(0.45, 0.7) if k == 0 else r.uniform(0.2, 0.42)
            crystal(m if k % 2 else m2, math.cos(a) * d, math.sin(a) * d, 0, h * 0.24, h, rx=-math.sin(a) * 35 * (k > 0), ry=math.cos(a) * 35 * (k > 0), rz=r.uniform(0, 60))
        if kind == 'star':
            ball(mat('vb', '#2a2038', 0.6, 0.3, grime=0.4), 0, 0, 0, 0.36, sz=0.3, sub=1, smooth=False, jitter=0.2, seed=i)
        return
    m = mat('o' + kind, c1, 0.38 if kind != 'carbon' else 0.3, me, grime=0.45)
    m2 = mat('q' + kind, c2, 0.25, me, grime=0.2)
    for k in range(9):
        a = r.uniform(0, 6.28); d = r.uniform(0.05, 0.38)
        s = r.uniform(0.11, 0.22) * (1.25 if k == 0 else 1)
        o = ball(m if k % 3 else m2, math.cos(a) * d, math.sin(a) * d, s * 0.3, s, sub=1, smooth=False, jitter=0.3, seed=k + i * 10, sz=r.uniform(0.6, 1.1))
        o.rotation_euler = (r.uniform(0, 1), r.uniform(0, 1), r.uniform(0, 3))


def flora(i):
    r = random.Random(50 + i)
    stem = mat('stem', '#3d5a6e', 0.6, 0, grime=0.3)
    tipc = ['#4ff0d0', '#b48cff', '#ff8ac8', '#6fb8ff'][i % 4]
    tip = glow(tipc, 2.2)
    cap = mat('cap' + tipc, tipc, 0.4, 0, emit=0.35)
    if i == 0:  # glow bulbs
        ball(mat('moss', '#2f5a5a', 0.9, 0, grime=0.5), 0, 0, 0, 0.4, sz=0.25, sub=2, jitter=0.15)
        for k in range(9):
            a = r.uniform(0, 6.28); d = r.uniform(0.1, 0.45); h = r.uniform(0.3, 0.85)
            x, y = math.cos(a) * d, math.sin(a) * d
            pipe(stem, [(x * 0.3, y * 0.3, 0), (x * 0.6, y * 0.6, h * 0.6), (x, y, h)], 0.025)
            ball(tip, x, y, h, r.uniform(0.07, 0.12), sub=2)
    elif i == 1:  # shelf fungus
        for k in range(5):
            a = r.uniform(0, 6.28); d = r.uniform(0, 0.35); h = r.uniform(0.15, 0.55); s = r.uniform(0.14, 0.26)
            x, y = math.cos(a) * d, math.sin(a) * d
            cyl(stem, x, y, 0, 0.04, h, n=8, bevel=0)
            ball(cap, x, y, h, s, sz=0.4)
            ball(tip, x, y, h - 0.03, s * 0.8, sz=0.3, sub=2)
    elif i == 2:  # coral fan
        for k in range(9):
            a = k / 9 * 6.28; h = r.uniform(0.3, 0.7)
            x, y = math.cos(a) * 0.4, math.sin(a) * 0.4
            pipe(cap, [(0, 0, 0), (x * 0.5, y * 0.5, h * 0.5), (x, y, h)], 0.035)
            ball(tip, x, y, h, 0.045, sub=1)
    else:  # ruin fragment of the Quiet
        m = mat('ruin', '#6d6a80', 0.7, 0.2, grime=0.5)
        ring(m, 0, 0, 0.1, 0.7, 0.12, 0.14, n=8, arc=250, rz=30)
        box(m, 0.1, 0.1, 0, 0.34, 0.34, 1.3, 0.04, top=0.6, ry=8)
        box(glow('#ff3050', 3), 0.19, -0.06, 0.6, 0.05, 0.04, 0.4, 0, ry=8)
        box(m, -0.5, -0.3, 0, 0.5, 0.3, 0.2, 0.04, rz=30)


# name: (fn, footprint tiles, headroom tiles)
SPEC = {
    'miner': (miner, 2, 1.2), 'miner_top': (miner_top, 2, 1.2), 'smelter': (smelter, 2, 1.3), 'fab': (fab, 2, 1.0),
    'burner': (burner, 2, 1.4), 'pylon': (pylon, 1, 1.3), 'lab': (lab, 2, 1.1), 'splitter': (splitter, 1, 0.5),
    'solar': (solar, 2, 0.7), 'depot': (depot, 2, 1.2), 'forge': (forge, 3, 1.3), 'fusion': (fusion, 3, 1.4),
    'gate': (gate, 1, 0.9), 'yard': (yard, 3, 1.6),
}
for s in range(4): SPEC[f'core{s}'] = ((lambda s=s: core(s)), 6, 3.2)
for i in range(3): SPEC[f'rock{i}'] = ((lambda i=i: rocks(i)), 3, 1.6)
for i in range(4): SPEC[f'flora{i}'] = ((lambda i=i: flora(i)), 2 if i == 3 else 1.4, 1.0)
for k in ORES:
    for i in range(3): SPEC[f'ore_{k}{i}'] = ((lambda k=k, i=i: ore(k, i)), 1.2, 0.6)

meta = {}
mp = os.path.join(OUT, 'meta.json')
if os.path.exists(mp): meta = json.load(open(mp))

reset(int(40 if SC >= 1 else 16)); pal(); rig()
for name, (fn, s, head) in SPEC.items():
    if ONLY and name not in ONLY and not any(name.startswith(o[:-1]) for o in ONLY if o.endswith('*')): continue
    clear(); fn()
    ppu = PPU * SC * (0.75 if s >= 6 else 1)
    if name.startswith('ore'): ppu *= 0.75
    padR, padB, padL = 0.4 + head * 0.8, 0.3 + head * 0.6, 0.25
    w, h = s + padL + padR, s + head + padB
    cx, cy = (padR - padL) / 2, (head - padB) / 2
    if name == 'miner_top':
        bpy.data.objects['floor'].hide_render = True
    shoot(name, w, h, ppu, cx, cy)
    bpy.data.objects['floor'].hide_render = False
    # anchor = footprint centre in pixels
    meta[name] = {'ppu': ppu, 'ax': (w / 2 - cx) * ppu, 'ay': (h / 2 + cy) * ppu, 's': s}
    json.dump(meta, open(mp, 'w'))

# ships straight down
SH = {'swarm': 1.3, 'frigate': 2.4, 'colossus': 3.6}
if not ONLY or 'ships' in ONLY:
    reset(32); pal()
    k = light('SUN', 3.5, (35, -25, 0), (1, 0.96, 0.9)); light('SUN', 1.0, (-50, 40, 0), (0.6, 0.7, 1))
    kit.ROOT = None
    for kind, s in SH.items():
        for en in (False, True):
            clear(); ship(kind, en)
            name = ('foe_' if en else 'ship_') + kind
            sc = bpy.context.scene
            cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cd.ortho_scale = s
            cam = bpy.data.objects.new('c', cd); sc.collection.objects.link(cam); sc.camera = cam; cam.location = (0, 0, 20)
            px = int({'swarm': 64, 'frigate': 128, 'colossus': 224}[kind] * SC)
            sc.render.resolution_x = sc.render.resolution_y = px
            sc.render.filepath = os.path.join(OUT, name + '.png'); bpy.ops.render.render(write_still=True)
            meta[name] = {'ppu': px / s, 'ax': px / 2, 'ay': px / 2, 's': s, 'ship': 1}
    json.dump(meta, open(mp, 'w'))
