"""Wells and Lake: rusticated stone, the viaduct and the phone booth."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import props as pr
from city import *

LY = layout('booth')['default']['layout']
b = B(31); C = cm(); P = pr.pal()
stone = L('concrete_rough', 'rubble', tint='#8a7a6a'); ash = L('concrete', 'ashlar', tint='#8c8478')
alu = L('metal_brushed'); gl = M('boothglass', '#9ab8b8', 0.05, 0.2, alpha=0.22, double=True)

with b.at(-3, -0.12, 80): roadway(b, C, 280, 8, 4.2)


# east frontage, facing -X. local x -> world z
with b.at(9.2, 0, -40, -PI / 2):
    # rusticated block around the doorway at world z = 0 (local 40)
    archway(b, ash, 60, 14, 1.6, 2.6, 3, cx=40)
    for j in range(12):
        y = j * 0.6; x = 10 + (j % 2) * 0.6
        while x < 69:
            w = b.rnd(1.0, 1.8)
            if not (37.9 - w < x < 42.1 and y < 4.6) and x + w < 70 and not (2.4 < y < 6.3 and any(c - 0.9 - w < x < c + 0.9 for c in (22, 30, 50, 58, 66))): b.bx(stone, x + 0.03, y + 0.03, 0, x + w - 0.03, y + 0.57, 0.12 + b.rnd(0, 0.08), 0.05 if 25 < x < 60 and j < 7 else 0, skip='z')
            x += w
    for i in range(11):
        a0, a1 = PI * i / 11 + 0.01, PI * (i + 1) / 11 - 0.01
        b.slab(stone, [(40 + 1.6 * math.cos(a0), 2.6 + 1.6 * math.sin(a0)), (40 + 2.3 * math.cos(a0), 2.6 + 2.3 * math.sin(a0)), (40 + 2.3 * math.cos(a1), 2.6 + 2.3 * math.sin(a1)), (40 + 1.6 * math.cos(a1), 2.6 + 1.6 * math.sin(a1))], 0, 0.25)
    for s in (-1, 1):
        for j in range(4): b.bx(stone, 40 + s * 1.6, j * 0.65, 0, 40 + s * 2.2, j * 0.65 + 0.62, 0.22, 0.04)
    b.bx(ash, 38, 0, -3.2, 42, 5, -3)
    with b.at(39.3, 0, -2.95): pr.door_leaf(b, P['wood'], P['brass'], 1.4, 2.6)
    b.ball(E('stairglow', '#ffc890', 4), 40, 3.3, -1.5, 0.1, 8)
    for j in range(4): b.bx(ash, 38.4, 0, -3, 41.6, 0.15 * (4 - j), -2.6 + j * 0.35)
    for x in (22, 30, 50, 58, 66):
        b.bx(ash, x - 0.9, 3.0, 0, x + 0.9, 6.2, 0.24); window(b, C, x, 4.6, 0.25, 1.4, 2.8, 0.2)
        for k in range(5): b.box(C['iron'], x - 0.6 + k * 0.3, 4.6, 0.3, 0.03, 2.8, 0.03)
    with b.at(10, 14, 0): facade(b, C, 60, 5, C['stone'], base=0.5, shops=False, lit=0.1)
    b.panel(M('graffiti', tex=tex('graffiti'), alpha='tex', rough=0.8), 54, 1.5, 0.24, 4, 2)
    # brick warehouse behind the booth
    with b.at(70): facade(b, C, 50, 5, C['dbrick'], base=5, shops=False, lit=0.08, fire=True)
    b.bx(C['dbrick'], 70, 0, 0, 120, 5, 0.05)
    for x in (80, 112): b.bx(L('corrugated'), x, 0, 0.05, x + 4, 3.6, 0.1)
    b.panel(M('graffiti', tex=tex('graffiti'), alpha='tex', rough=0.8), 92, 1.8, 0.07, 6, 3)
    for x in (82, 102, 114): b.rod(C['iron'], (x, 4.4, 0), (x, 4.5, 0.7), 0.03); b.ball(E('walllamp', '#ffd8a0', 6), x, 4.4, 0.7, 0.12, 8)
    for x in (76, 88, 97, 107): b.bx(C['dbrick'], x - 0.4, 0, 0, x + 0.4, 5, 0.3)
    for x in (86, 105): stain(b, x, 3, 0.07, 3, 4, 1)
    b.bx(C['dbrick'], -20, 0, -10, 10, 16, 0)
far_row(b, 9.2, 80, -PI / 2, 140)
row(b, C, -15.2, 0, 78, PI / 2, 110, (4, 8), lit=0.12)
far_row(b, -15.2, 220, PI / 2, 140); far_row(b, -40, 225, PI, 80, (30, 60)); far_row(b, 40, -60, 0, 80, (30, 60))

# railway viaduct crossing at z = 84
vz = LY['viaduct']
with b.at(-3, 0, vz + 5):
    archway(b, ash, 22, 13, 9, 5, 10, 18, 0, 4.5)
    for s in (-1, 1):
        archway(b, ash, 16, 13, 5, 5, 10, 12, s * 19, 4)
        b.bx(ash, s * 27, 0, -10, s * 80, 13, 0)
    for z, yw in ((0, 0), (-10, PI)):
        with b.at(0, 0, z, yw):
            with b.at(-30): cornice(b, ash, 60, 12.2, 1.2, False)
            b.bx(ash, -80, 13, -0.5, 80, 14.2, 0)
            for i in range(18):
                a0, a1 = PI * i / 18 + 0.005, PI * (i + 1) / 18 - 0.005
                b.slab(stone, [(9 * math.cos(a0), 5 + 4.5 * math.sin(a0)), (10 * math.cos(a0), 5 + 5.5 * math.sin(a0)), (10 * math.cos(a1), 5 + 5.5 * math.sin(a1)), (9 * math.cos(a1), 5 + 4.5 * math.sin(a1))], 0, 0.2)
            b.panel(M('graffiti', tex=tex('graffiti'), alpha='tex', rough=0.8), -11.5, 2.2, 0.03, 4, 2)
            b.panel(M('graffiti', tex=tex('graffiti'), alpha='tex', rough=0.8), 12, 2.5, 0.03, 4, 2)
            for x in range(-28, 30, 4): stain(b, x, 10.5, 0.03, 3, 3.5, 1)
            for s in (-1, 1): b.bx(stone, s * 11 - 1.2, 0, 0, s * 11 + 1.2, 12.2, 0.4)
    for x in (-5, 0, 5): b.box(E('underpass', '#80e0e0', 5), x, 8.6 if x else 9.3, -5, 0.3, 0.1, 2)

for z in LY['lamps']:
    with b.at(5.3, 0, z, -PI / 2): pr.street_lamp(b, P)
for x, z, sx, sy, sz, k in LY['obst']:
    with b.at(x, 0, z):
        if k == 'bin':
            with b.at(yaw=PI / 2): pr.dumpster(b, M('dump', '#24382c', 0.6), P, sz)
        elif k == 'barrier':
            hz = M('barrier', '#b85a14', 0.6)
            for y in (0.55, 0.9): b.box(hz, 0, y, 0, sx, 0.2, 0.05)
            for i in range(int(sx / 0.42)): b.box(P['white'], -sx / 2 + 0.25 + i * 0.42, 0.9, 0, 0.18, 0.205, 0.055)
            b.ball(E('warnlamp', '#ffa020', 6), sx * 0.4, 1.1, 0, 0.08, 6)
            for s in (-1, 1):
                for t in (-1, 1): b.rod(C['iron'], (s * sx * 0.4, 1.0, 0), (s * sx * 0.4, 0, t * 0.25), 0.025, 4)
        else:
            for i, (dx, dz) in enumerate(((-0.4, -0.2), (0.4, 0.1))):
                with b.at(dx, 0, dz, i * 0.3): pr.crate(b, P['worn'], 0.75)
            with b.at(0, 0.75, 0, 0.5): pr.cardboard(b, P, 0.6, 0.3, 0.5)
for i in range(8):
    with b.at(8.7, 0, b.rnd(5, 55)): pr.trash_bag(b, P, b.rnd(0.22, 0.32))
with b.at(5.6, 0, 26): pr.hydrant(b, M('hydrant', '#6a1c14', 0.5))
# street sign
with b.at(5.4, 0, 58.5):
    b.rod(C['iron'], (0, 0, 0), (0, 3.4, 0), 0.035)
    for nm, y, yw in (('wells', 3.3, 0), ('lake', 3.05, PI / 2)):
        with b.at(0, y, 0, yw):
            b.box(C['iron'], 0, 0, 0, 1.0, 0.24, 0.02)
            for s in (0, PI): b.panel(SIGNS(), 0, 0, 0.012 if s == 0 else -0.012, 0.98, 0.23, sign_uv(nm), s)


def payphone(b):
    b.box(alu, 0, 0, 0, 0.26, 0.55, 0.14, 0.01); b.box(P['black'], 0, 0.12, 0.072, 0.2, 0.12, 0.01)
    for i in range(3):
        for j in range(4): b.box(P['chrome'], 0.02 + i * 0.025, 0.0 - j * 0.025, 0.075, 0.018, 0.018, 0.01)
    b.box(P['paper'], 0.04, -0.17, 0.072, 0.12, 0.1, 0.005)


def handset(b):
    b.tube(P['black'], [(0, -0.1, 0), (0, -0.05, -0.02), (0, 0.05, -0.02), (0, 0.1, 0)], 0.016, 8)
    for s in (-1, 1):
        with b.at(0, s * 0.1, -0.01, rx=PI / 2): b.cyl(P['black'], 0, 0, 0, 0.03, 0.035, 12, 0.032)


with b.group('booth'):
    w = 0.5
    for sx in (-1, 1):
        for sz in (-1, 1): b.bx(alu, sx * w - 0.04, 0, sz * w - 0.04, sx * w + 0.04, 2.2, sz * w + 0.04)
    b.bx(alu, -0.56, 2.2, -0.56, 0.56, 2.5, 0.56, 0.02); b.bx(alu, -0.52, 0, -0.52, 0.52, 0.05, 0.52)
    b.flat(E('boothlight', '#e0f4ff', 4), 0, 2.19, 0, 0.8, 0.8, None, down=True)
    for i in range(4):
        with b.at(yaw=i * PI / 2):
            b.panel(SIGNS(1.2), 0, 2.35, 0.565, 1.05, 0.26, sign_uv('phone'))
            if i: 
                b.panel(gl, 0, 1.2, w, 0.92, 1.9, None); b.box(alu, 0, 0.15, w, 0.95, 0.2, 0.04); b.box(alu, 0, 1.0, w, 0.95, 0.04, 0.04)
    b.box(alu, 0, 1.3, -0.46, 0.6, 1.0, 0.04); b.box(alu, 0, 0.95, -0.35, 0.6, 0.03, 0.25)
    with b.at(0, 1.4, -0.37): payphone(b)
    with b.at(-0.08, 1.42, -0.27, PI): handset(b)
    b.cable(alu, (-0.08, 1.3, -0.27), (-0.1, 1.2, -0.32), 0.4, 0.006)

with b.group('wreck'):
    pr.rubble(b, C['dbrick'], 60, 1.6, 0.14); pr.rubble(b, L('concrete_rough'), 25, 1.8, 0.2)
    for i in range(14):
        with b.at(b.rnd(-1.5, 1.5), b.rnd(0.05, 0.5), b.rnd(-1.8, 1.8), b.rnd(0, 6), b.rnd(-0.6, 0.6), b.rnd(-0.4, 0.4)): b.box(alu, 0, 0, 0, 0.07, 0.07, b.rnd(0.6, 2))
    for i in range(40):
        with b.at(b.rnd(-2.2, 1.5), 0.02, b.rnd(-2.5, 2.5), b.rnd(0, 6)): b.prism(gl, [(0, 0), (b.rnd(0.05, 0.25), 0), (0.05, b.rnd(0.05, 0.2))], 0, 0.01)
    with b.at(0.3, 0.3, 0.5, 0.7, 0.3):
        b.box(alu, 0, 0, 0, 1.1, 0.3, 1.1); b.panel(SIGNS(), 0, 0, 0.56, 1.05, 0.26, sign_uv('phone'))
    with b.at(-0.6, 0.1, -0.8, 1, -1.4): payphone(b)
with b.group('handset'):
    with b.at(0, 0.035, 0, rx=-PI / 2): handset(b)
    b.tube(alu, [(math.sin(i * 0.5) * 0.15 - i * 0.03, 0.01, 0.12 + i * 0.03) for i in range(20)], 0.006, 4)
b.export('booth')
