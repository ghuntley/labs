"""Wells and Lake: rusticated stone, the viaduct and the phone booth."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import props as pr
from city import *
import clutter as cl

LY = layout('booth')['default']['layout']
b = B(31, micro=0.012, least=0.15, most=6, near=[(4, -1, -5, 10, 5, 75)]); b.minbev = 0.06; C = cm(); P = pr.pal()
stone = L('concrete_rough', 'rubble', tint='#7c766c'); ash = L('concrete', 'ashlar', tint='#807e76')
alu = L('metal_brushed'); gl = M('boothglass', '#9ab8b8', 0.05, 0.2, alpha=0.22, double=True)

from scanmesh import Kit
K = Kit('kit_street')
with b.at(-3, -0.12, 80): roadway(b, C, 280, 8, 4.2, wet=True, dress=100, at=-40)
# Ground beyond the pavements, so the backdrop never shows through.
b.quad(L('concrete_dark'), (-120, -0.14, 230), (120, -0.14, 230), (120, -0.14, -70), (-120, -0.14, -70))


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
    b.ball(E('stairglow', '#90d8c0', 4), 40, 3.3, -1.5, 0.1, 8)
    for j in range(4): b.bx(ash, 38.4, 0, -3, 41.6, 0.15 * (4 - j), -2.6 + j * 0.35)
    for x in (22, 30, 50, 58, 66):
        b.bx(ash, x - 0.9, 3.0, 0, x + 0.9, 6.2, 0.24); window(b, C, x, 4.6, 0.25, 1.4, 2.8, 0.2)
        for k in range(5): b.box(C['iron'], x - 0.6 + k * 0.3, 4.6, 0.3, 0.03, 2.8, 0.03)
    with b.at(10, 14, 0): facade(b, C, 60, 5, C['stone'], base=0.5, shops=False, lit=0.1, dress=True)
    with b.at(10): cornice(b, ash, 60, 7.2, 0.8, False); cornice(b, ash, 60, 13.4, 1.0, False)
    for x in range(12, 70, 4):
        if abs(x - 40) > 3: b.bx(ash, x - 1, 9, 0, x + 1, 12.4, 0.15, skip='z'); b.panel(C['win'], x, 10.7, 0.16, 1.5, 2.8, None); b.bx(ash, x - 1.15, 8.85, 0, x + 1.15, 9.05, 0.3, skip='z')
    graffiti(b, 54, 1.5, 0.24, 4, 2)
    # brick warehouse behind the booth
    with b.at(70): facade(b, C, 50, 5, C['dbrick'], base=5, shops=False, lit=0.08, fire=True, dress=True)
    b.bx(C['dbrick'], 70, 0, 0, 120, 5, 0.05)
    for x in (80, 112): b.bx(L('corrugated'), x, 0, 0.05, x + 4, 3.6, 0.1)
    graffiti(b, 92, 1.8, 0.07, 6, 3)
    for x in (82, 102, 114): b.rod(C['iron'], (x, 4.4, 0), (x, 4.5, 0.7), 0.03); b.ball(E('walllamp', '#ffd8a0', 6), x, 4.4, 0.7, 0.12, 8)
    for x in (76, 88, 97, 107): b.bx(C['dbrick'], x - 0.4, 0, 0, x + 0.4, 5, 0.3)
    for x in (86, 105): stain(b, x, 3, 0.07, 3, 4, 1)
    b.bx(C['dbrick'], -20, 0, -10, 10, 16, 0)
    R = random.Random(31)
    for x in (22, 30, 50, 58, 66):
        b.bx(ash, x - 1.05, 2.85, 0, x + 1.05, 3.05, 0.4); b.bx(ash, x - 1.05, 6.2, 0, x + 1.05, 6.45, 0.35); decal(b, 'drip', x, 2.0, 0.215, 1.8, 1.6)
        for y in (3.8, 5.4): b.box(C['iron'], x, y, 0.31, 1.4, 0.03, 0.03)
    for x in (35, 45, 62): decal(b, R.choice(['dirt', 'damp', 'crack2']), x, 1.0, 0.215, 2.2, 1.6)
    for x in (80, 112):
        b.bx(C['iron'], x - 0.1, 3.6, 0, x + 4.1, 3.95, 0.4)
        for e in (x, x + 4): b.bx(C['iron'], e - 0.06, 0, 0, e + 0.06, 3.6, 0.16)
        decal(b, 'rust', x + 1.2, 2.8, 0.11, 2, 1.5); decal(b, 'tag2' if x == 80 else 'tag', x + 2.4, 1.4, 0.112, 2.4, 1.8)
    for x in (76, 88, 97, 107):
        b.bx(ash, x - 0.48, 0, 0, x + 0.48, 0.5, 0.38); b.bx(ash, x - 0.46, 4.6, 0, x + 0.46, 4.85, 0.38); decal(b, 'poster', x, 1.7, 0.305, 0.6, 0.75, roll=R.uniform(-0.06, 0.06))
    for x in (82, 102, 114): b.lathe(C['iron'], [(0.3, -0.05), (0.08, 0.12), (0.001, 0.14)], x, 4.45, 0.7, 10); decal(b, 'soot', x, 4.3, 0.065, 1.4, 1.0)
    for i, x in enumerate((73, 78.3, 85.5, 95, 99.5, 104.5, 109.5, 118)):
        decal(b, ['dirt', 'crack2', 'drip', 'rust', 'damp', 'crack', 'poster', 'drip'][i], x, 0.9 if i % 2 == 0 else 3.4, 0.062, 2.2 if i != 6 else 0.8, 1.6 if i != 6 else 1.0)
    for k, x in enumerate((98.6, 99.4, 104.2)): decal(b, 'notice' if k == 1 else 'poster', x, 1.6 + R.uniform(-0.15, 0.15), 0.058 + k * 0.002, 0.65, 0.8, roll=R.uniform(-0.1, 0.1))
    with b.plain():
        cl.conduit(b, C['iron'], [(70.5, 4.75, 0.4), (119, 4.75, 0.4)], 0.04, 3); cl.conduit(b, C['iron'], [(106, 4.75, 0.12), (106, 2.0, 0.12)], 0.03)
        cl.junction(b, C['iron'], 106, 1.6, 0.6, 0.8, 0.25); cl.vent(b, C['iron'], C['dstone'], 74, 3.2, 1.0, 0.7)
        b.rod(C['iron'], (89, 0, 0.15), (89, 22, 0.15), 0.08, 6); b.rod(C['iron'], (110.5, 0, 0.15), (110.5, 22, 0.15), 0.08, 6)
far_row(b, 9.2, 80, -PI / 2, 140)
row(b, C, -15.2, 0, 78, PI / 2, 110, (4, 8), lit=0.12, dress=True)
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
            graffiti(b, -11.5, 2.2, 0.03, 4, 2)
            graffiti(b, 12, 2.5, 0.03, 4, 2)
            for x in range(-28, 30, 4): stain(b, x, 10.5, 0.03, 3, 3.5, 1)
            for s in (-1, 1): b.bx(stone, s * 11 - 1.2, 0, 0, s * 11 + 1.2, 12.2, 0.4)
            for s in (-1, 1):
                decal(b, 'drip', s * 11, 9, 0.41, 2.2, 5); decal(b, 'dirt', s * 11, 1, 0.41, 2.2, 1.8); decal(b, 'poster', s * 11, 2.2, 0.415, 0.9, 1.1)
                b.bx(stone, s * 11 - 1.4, 0, 0, s * 11 + 1.4, 0.8, 0.55); b.bx(stone, s * 11 - 1.4, 11.6, 0, s * 11 + 1.4, 12.1, 0.55)
            with b.plain():
                b.rod(C['iron'], (-80, 15.2, -0.25), (80, 15.2, -0.25), 0.05, 4); b.rod(C['iron'], (-80, 14.7, -0.25), (80, 14.7, -0.25), 0.03, 4)
                for i in range(-20, 21): b.box(C['iron'], i * 3, 14.7, -0.25, 0.08, 1.0, 0.08)
                b.rod(C['iron'], (-60, 11.9, 0.3), (60, 11.9, 0.3), 0.12, 6)
    for x in (-5, 0, 5): b.box(E('underpass', '#80e0e0', 5), x, 8.6 if x else 9.3, -5, 0.3, 0.1, 2)
    for x in (-20, 0, 25):
        b.rod(C['iron'], (x, 13, -5), (x, 20, -5), 0.15, 5); b.rod(C['iron'], (x - 4, 19.5, -5), (x + 4, 19.5, -5), 0.1, 4)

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
    z, r = b.rnd(5, 55), b.rnd(0.22, 0.32)
    with b.rich(): K.put(b, 'bag', 8.75, -0.02, z, i * 1.7, h=r * 2.1)
    with b.cheap(), b.at(8.7, 0, z): pr.trash_bag(b, P, r)
with b.extra(3):
    for z, n, yw in ((19, 'bin', 0.4), (28.5, 'util2', -PI / 2), (47, 'drum', 0), (47.7, 'drum', 2), (71, 'bin', 1)): K.put(b, n, 8.8, 0, z, yw)
    for z in (16, 36, 56): K.put(b, 'ac', 9.0, 5.6, z, -PI / 2, sc=1.2)
with b.at(5.6, 0, 26): pr.hydrant(b, M('hydrant', '#6a1c14', 0.5))
# street sign
with b.at(5.4, 0, 58.5):
    b.rod(C['iron'], (0, 0, 0), (0, 3.4, 0), 0.035)
    for nm, y, yw in (('wells', 3.3, 0), ('lake', 3.05, PI / 2)):
        with b.at(0, y, 0, yw):
            b.box(C['iron'], 0, 0, 0, 1.0, 0.24, 0.02)
            for s in (0, PI): b.panel(SIGNS(), 0, 0, 0.012 if s == 0 else -0.012, 0.98, 0.23, sign_uv(nm), s)


S = cl.Scatter(b, 'booth', 31, 1.2).path([(7, -2), (7, 62)], 1.3).block(0, 54, 9.2, 70).block(6, -3, 9.2, 4)
with b.extra(2):
    S.fill([('sheet', 4), ('newspaper', 2), ('leaves', 3), ('butt', 3), ('can', 1.5), ('cup', 1.5), ('bottle', 1)], 32, 5.2, -8, 9.1, 78, cluster=10)
    S.fill([('bag', 3), ('box', 2), ('flatbox', 2), ('milkcrate', 1), ('bottle', 2), ('bricks', 1), ('bucket', 0.5)], 12, 8.4, -8, 9.15, 78, cluster=6)
    S.fill('street', 16, 4.2, -8, 4.95, 78, -0.12, cluster=6)
    S.fill('alley', 6, -15, 0, -14, 70, cluster=4)
    S.put('cone', 8.8, 0, 25); S.put('cone', 8.8, 0, 45)


def payphone(b):
    b.box(alu, 0, 0, 0, 0.26, 0.55, 0.14, 0.01); b.box(P['black'], 0, 0.12, 0.072, 0.2, 0.12, 0.01)
    for i in range(3):
        for j in range(4): b.box(P['chrome'], 0.02 + i * 0.025, 0.0 - j * 0.025, 0.075, 0.018, 0.018, 0.01)
    b.box(P['paper'], 0.04, -0.17, 0.072, 0.12, 0.1, 0.005)
    b.box(P['black'], 0, -0.08, 0.071, 0.24, 0.006, 0.004); b.box(P['chrome'], 0.08, 0.22, 0.075, 0.05, 0.06, 0.015); b.box(P['black'], 0.08, 0.22, 0.084, 0.006, 0.03, 0.004)
    b.box(P['chrome'], -0.07, -0.2, 0.08, 0.07, 0.06, 0.02); b.box(P['black'], -0.07, -0.2, 0.091, 0.05, 0.04, 0.004)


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
                b.box(alu, 0, 1.75, w, 0.95, 0.03, 0.03); b.box(alu, 0, 2.17, w, 0.95, 0.05, 0.04); b.box(alu, 0, 0.62, w, 0.03, 0.75, 0.03)
                decal(b, 'dirt', 0, 0.5, w + 0.004, 0.9, 0.5); decal(b, 'notice', 0.25 * (i - 2), 1.35, w + 0.005, 0.2, 0.25, roll=0.1 * (i - 2))
    b.box(alu, 0, 1.3, -0.46, 0.6, 1.0, 0.04); b.box(alu, 0, 0.95, -0.35, 0.6, 0.03, 0.25)
    with b.at(0, 1.4, -0.37): payphone(b)
    with b.at(-0.08, 1.42, -0.27, PI): handset(b)
    b.cable(alu, (-0.08, 1.3, -0.27), (-0.1, 1.2, -0.32), 0.4, 0.006)
    b.bx(alu, -0.6, 2.5, -0.6, 0.6, 2.54, 0.6); b.bx(alu, -0.4, 2.54, -0.4, 0.4, 2.6, 0.4)
    b.box(P['black'], 0.15, 0.8, -0.36, 0.22, 0.26, 0.06); b.box(M('dirpage', '#b0a060', 0.8), 0.15, 0.8, -0.36, 0.2, 0.24, 0.065)

with b.group('wreck'):
    pr.rubble(b, C['dbrick'], 60, 1.6, 0.14); pr.rubble(b, L('concrete_rough'), 25, 1.8, 0.2)
    for i in range(14):
        with b.at(b.rnd(-1.5, 1.5), b.rnd(0.05, 0.5), b.rnd(-1.8, 1.8), b.rnd(0, 6), b.rnd(-0.6, 0.6), b.rnd(-0.4, 0.4)): b.box(alu, 0, 0, 0, 0.07, 0.07, b.rnd(0.6, 2))
    for i in range(40):
        with b.at(b.rnd(-2.2, 1.5), 0.02, b.rnd(-2.5, 2.5), b.rnd(0, 6)): b.prism(gl, [(0, 0), (b.rnd(0.05, 0.25), 0), (0.05, b.rnd(0.05, 0.2))], 0, 0.01)
    with b.at(0.3, 0.3, 0.5, 0.7, 0.3):
        b.box(alu, 0, 0, 0, 1.1, 0.3, 1.1); b.panel(SIGNS(), 0, 0, 0.56, 1.05, 0.26, sign_uv('phone'))
    with b.at(-0.6, 0.1, -0.8, 1, -1.4): payphone(b)
    floor_decal(b, 'crack2', 0, 0.008, 0, 3.5); floor_decal(b, 'dirt', 0.3, 0.01, 0.4, 3.6); floor_decal(b, 'oil', -1.2, 0.012, -1, 1.6)
with b.group('handset'):
    with b.at(0, 0.035, 0, rx=-PI / 2): handset(b)
    b.tube(alu, [(math.sin(i * 0.5) * 0.15 - i * 0.03, 0.01, 0.12 + i * 0.03) for i in range(20)], 0.006, 4)
b.export('booth')
