"""The underground club."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import props as pr
import clutter as cl

LY = layout('club')['default']['layout']
b = B(66, micro=0.012, least=0.3, most=10, near=[(-12, -1, -9, 15, 3.5, 13)]); b.minbev = 0.06; P = pr.pal()
conc, dark, brick, iron = L('concrete_dark'), L('concrete_rough', 'clubwall', tint='#55504a'), L('brick_dark'), L('metal_dark')
H = 5.5
b.room(dark, -12, -9, 12, 9, H, {'e': [(1, 3.2, 0, 3)], 's': [(-2, 2.4, 0, 3)]}, floor=L('concrete_dark', 'clubfloor', rough=0.35, wet=0.4), ceil=conc)
b.room(L('plaster_dirty', 'alcove', tint='#7a8078'), 12.2, -0.6, 14.4, 2.6, 3, skip='w', floor=conc, ceil=conc)
b.room(brick, -3.2, 9.2, -0.8, 12.5, 3, skip='ns', floor=conc, ceil=conc)
# stair rising out of the entrance
b.room(brick, -3.2, 12.5, -0.8, 16, 5.5, skip='n', ceil=conc)
for i in range(11): b.bx(conc, -3.2, 0, 12.5 + i * 0.3, -0.8, 0.2 * (i + 1), 16, skip='yZ')
b.panel(E('exitglow', '#ff5030', 2), -2, 3.6, 15.98, 1.6, 2.2, None, PI)
for x in (-3.1, -0.9): b.rod(iron, (x, 1.0, 12.4), (x, 3.2, 15.8), 0.025)
b.bx(brick, -12, 0, -9, 12, H, -8.9)
for i in range(6):
    x = -10 + i * 4
    b.bx(conc, x - 0.3, 0, -9, x + 0.3, H, -8.5); b.bx(conc, x - 0.3, 0, 8.6, x + 0.3, H, 9) if abs(x + 2) > 1.5 else None
    b.bx(conc, x - 0.25, H - 0.6, -9, x + 0.25, H, 9)
for i in range(10): stain(b, -11 + i * 2.4, 3.5, -8.89, 3, 3.5, 1)
graffiti(b, 6, 2.2, 8.98, 6, 3, yaw=PI)
graffiti(b, -11.98, 2.4, 6.5, 4, 2, yaw=PI / 2)
graffiti(b, -7, 2.4, 8.98, 4, 2, yaw=PI)

# I-beam columns. The two nearest the quiet corner are cased in old plaster.
plaster = L('plaster_peeling', 'clubplaster', tint='#8a8c80')
for x, z in LY['pillars']:
    if (x, z) == (5, 4) or (x, z) == (5, -3):
        b.on(plaster, x, 0, z, 0.9, H, 0.9); b.on(conc, x, 0, z, 1.0, 0.4, 1.0); b.on(conc, x, 3.6, z, 1.05, 0.25, 1.05)
        for k in range(4):
            with b.at(x, 0, z, k * PI / 2): decal(b, ['drip', 'crack2', 'damp', 'rust'][k], 0, 1.8 + (k % 2) * 0.8, 0.455, 0.8, 1.6)
        continue
    b.bx(iron, x - 0.25, 0, z - 0.25, x + 0.25, H, z - 0.2); b.bx(iron, x - 0.25, 0, z + 0.2, x + 0.25, H, z + 0.25); b.bx(iron, x - 0.03, 0, z - 0.2, x + 0.03, H, z + 0.2)
    b.bx(iron, x - 0.35, 0, z - 0.35, x + 0.35, 0.05, z + 0.35)
    for y in (1.2, 2.4, 3.6): b.bx(iron, x - 0.27, y, z - 0.27, x + 0.27, y + 0.1, z + 0.27)
# trusses and pipes
def truss(a, c, s=0.3):
    A, Cc = Vector(a), Vector(c); d = (Cc - A); n = int(d.length / 0.6); side = d.cross(Vector((0, 1, 0))).normalized() * s / 2; up = Vector((0, s / 2, 0))
    off = [side + up, side - up, -side - up, -side + up]
    for o in off: b.rod(P['steel'], A + o, Cc + o, 0.025, 4)
    for i in range(n):
        p, q = A + d * (i / n), A + d * ((i + 1) / n)
        for k in range(4): b.rod(P['steel'], p + off[k], q + off[(k + 1) % 4], 0.012, 3)
for z in (-4, 0, 4): truss((-7, 4.3, z), (8, 4.3, z))
for x in (-7, 8): truss((x, 4.3, -4), (x, 4.3, 4))
for i in range(5): b.rod(L('metal_rust') if i % 2 else iron, (-12, 4.9 + (i % 2) * 0.2, -7 + i * 3.3), (12, 4.9 + (i % 2) * 0.2, -7 + i * 3.3), 0.08 + 0.04 * (i % 3), 8)
b.bx(L('metal_brushed', 'duct', tint='#666666'), -12, 4.5, 6, 12, 5.1, 7)
for i in range(12): b.cable(P['rubber'], (b.rnd(-7, 8), 4.2, b.r.choice([-4, 0, 4])), (b.rnd(-7, 8), 4.2, b.r.choice([-4, 0, 4])), b.rnd(0.3, 0.9), 0.015, 8, 3)
# light fixtures
for z in (-4, 0, 4):
    for i in range(6):
        x = -5.5 + i * 2.4
        with b.at(x, 4.0, z, rx=0.3 * (1 if z < 0 else -1)), b.plain():
            b.cyl(iron, 0, -0.15, 0, 0.14, 0.3, 10, 0.11); b.cyl(E('lens', '#ffffff', 3), 0, -0.16, 0, 0.11, 0.01, 10)
# cages
for x, z in LY['cages']:
    b.on(iron, x, 0, z, 1.6, 0.5, 1.6, 0.02); b.on(L('metal_diamond'), x, 0.5, z, 1.62, 0.02, 1.62)
    for s in (-1, 1):
        for t in (-1, 1): b.bx(iron, x + s * 0.78 - 0.03, 0.5, z + t * 0.78 - 0.03, x + s * 0.78 + 0.03, 2.9, z + t * 0.78 + 0.03)
        for k in range(1, 10):
            o = -0.78 + k * 0.156; b.rod(iron, (x + o, 0.5, z + s * 0.78), (x + o, 2.9, z + s * 0.78), 0.01, 3); b.rod(iron, (x + s * 0.78, 0.5, z + o), (x + s * 0.78, 2.9, z + o), 0.01, 3)
        for y in (1.3, 2.1, 2.9): b.box(iron, x, y, z + s * 0.78, 1.6, 0.03, 0.03); b.box(iron, x + s * 0.78, y, z, 0.03, 0.03, 1.6)
# stage, speakers, DJ desk
b.bx(iron, -4, 0, -9, 4, 0.8, -7.4, 0.02); b.bx(L('metal_diamond'), -4, 0.8, -9, 4, 0.82, -7.4)
with b.at(0, 0.82, -7.9):
    b.on(L('plastic', 'cab', tint='#18191a', rough=0.5), 0, 0, 0, 2.2, 0.95, 0.7, 0.02)
    for k in (-0.55, 0, 0.55): b.box(iron, k, 0.48, 0.352, 0.02, 0.9, 0.01)
    with b.at(0, 0.95, 0, PI): pr.mixer(b, P, 0.6)
    for s in (-1, 1): b.on(P['grey'], s * 0.7, 0.95, 0, 0.45, 0.1, 0.36); b.cyl(P['black'], s * 0.7, 1.05, 0, 0.15, 0.01, 16)
for s in (-1, 1):
    for j in range(3):
        with b.at(s * 4.9, j * 1.0, -8.1):
            b.on(L('plastic', 'cab', tint='#18191a', rough=0.5), 0, 0, 0, 1.3, 0.98, 0.9, 0.02)
            for kx in (-0.62, 0.62):
                for ky in (0.04, 0.94): b.box(iron, kx, ky, 0.43, 0.08, 0.08, 0.08)
            b.box(iron, 0, 0.1, 0.455, 0.5, 0.06, 0.01)
            for k in (-0.3, 0.3):
                with b.at(k, 0.5, 0.45, rx=PI / 2): b.lathe(P['rubber'], [(0.27, 0.01), (0.24, 0.03), (0.08, -0.0), (0.001, 0.02)], n=14)
# backlit mesh wall behind the stage
amber, teal = E('club_amber', '#ff7a40', 0.22), E('club_teal', '#30e0b0', 0.3)
for i in range(8):
    x = -10.5 + i * 3
    x = -8 + i * 4 if i < 5 else 0
    if i >= 5: break
    # Only the middle bays glow; the outer ones stay dark brick behind their mesh.
    if i in (1, 2, 3):
        for k in range(6): b.panel(teal, x - 1.35 + k * 0.54, 2.9, -8.85, 0.4, 2.6 - (k % 2) * 0.5, None)
    for k in range(17): b.box(iron, x - 1.6 + k * 0.2, 2.6, -8.7, 0.03, 3.6, 0.03)
    for k in range(10): b.box(iron, x, 0.8 + k * 0.4, -8.68, 3.2, 0.03, 0.03)
for i, z in enumerate((-6.0, -2.8)):
    b.panel(amber if i == 0 else teal, 11.97, 2.2, z, 1.6, 1.8, None, -PI / 2)
    for k in range(14): b.box(iron, 11.85, 1.9, z - 1.3 + k * 0.2, 0.03, 3.6, 0.03)
    for k in range(9): b.box(iron, 11.83, 0.3 + k * 0.4, z, 0.03, 0.03, 2.6)
# free-standing brick pier beside the corner where Neo waits
px, pz = LY['pier']
b.on(brick, px, 0, pz, 0.7, H, 0.7); b.on(conc, px, 0, pz, 0.8, 0.3, 0.8); b.on(conc, px, 3.0, pz, 0.84, 0.2, 0.84)
b.rod(L('metal_rust'), (px - 0.42, 0, pz + 0.42), (px - 0.42, H, pz + 0.42), 0.05, 8)
# A tall panel of scratched, backlit glass set into the pier beside Neo.
etch = M('scr_etch', emit='tex', k=0.22, tex=tex('etch'), rough=0.2)
for k, (ox, oz, yw) in enumerate(((0, -0.356, PI), (-0.356, 0, -PI / 2))):
    with b.at(px + ox, 0, pz + oz, yw):
        b.panel(etch, 0, 1.75, 0.004, 0.42, 2.3)
        b.frame(iron, 0.42, 2.3, 0.05, 0.04, 0, 0.6, 0)

# bar
b.bx(iron, -10, 0, -4, -9.3, 1.05, 4); b.bx(L('wood_dark'), -10.1, 1.05, -4.1, -9.1, 1.12, 4.1, 0.02)
b.bx(L('metal_diamond'), -9.3, 0.15, -3.9, -9.27, 0.95, 3.9)
b.rod(P['brass'], (-9.1, 0.2, -4), (-9.1, 0.2, 4), 0.025)
b.box(E('barstrip', '#ff9a50', 3), -9.25, 1.02, 0, 0.03, 0.03, 8)
b.panel(L('leather_red', 'barback', tint='#5a2a20'), -11.97, 2.2, 0, 7.5, 2.6, None, PI / 2)
for i in range(25):
    for j in range(8):
        if (i + j) % 2: b.ball(E('barpin', '#ffd0a0', 5), -11.95, 1.1 + j * 0.32, -3.6 + i * 0.3, 0.025, 4)
glassm = [M('btl%d' % i, c, 0.1, 0.3) for i, c in enumerate(['#3a1a08', '#0e2a14', '#8a9090', '#4a3008', '#101830'])]
for j in range(3):
    y = 1.1 + j * 0.55; b.bx(iron, -12, y - 0.03, -3.8, -11.65, y, 3.8)
    z = -3.7
    while z < 3.7:
        with b.at(-11.8 + b.rnd(-0.05, 0.05), y, z): pr.bottle(b, b.r.choice(glassm), b.rnd(0.24, 0.34), b.rnd(0.03, 0.045))
        z += b.rnd(0.13, 0.22)
for i in range(6):
    z = -3.2 + i * 1.3
    if -2.8 < z < 1.6: continue
    b.cyl(iron, -8.7, 0, z, 0.03, 0.72, 6); b.cyl(iron, -8.7, 0, z, 0.2, 0.02, 10); b.cyl(L('leather_black'), -8.7, 0.72, z, 0.18, 0.07, 12)
for i in range(8):
    with b.at(-9.6 + b.rnd(-0.2, 0.2), 1.12, b.rnd(-3.5, 3.5)): pr.bottle(b, glassm[i % 2], 0.22, 0.03)
# chains and hanging scrap
for i in range(14):
    x, z = b.rnd(-8, 10), b.rnd(-7, 7); b.rod(iron, (x, H, z), (x, b.rnd(3.0, 4.2), z), 0.012, 3)
# lounge blocks along the south wall
for x in (3.5, 7.5):
    b.rbox(L('leather_black'), x, 0.22, 8.4, 2.4, 0.44, 0.8, 0.08, 2); b.rbox(L('leather_black'), x, 0.65, 8.75, 2.4, 0.6, 0.25, 0.08, 2)
# alcove details
b.rod(L('metal_rust'), (14.3, 0, -0.4), (14.3, 3, -0.4), 0.05, 8); b.rod(L('metal_rust'), (14.3, 2.7, -0.6), (14.3, 2.7, 2.6), 0.04, 8)
b.box(iron, 13.3, 2.95, 1, 0.3, 0.1, 0.3); b.box(E('alcovelamp', '#c8e8e0', 3), 13.3, 2.89, 1, 0.22, 0.02, 0.22)
for z in (-0.6, 2.6): b.bx(iron, 11.95, 0, z - 0.06, 12.25, 3.06, z + 0.06)
b.bx(iron, 11.95, 3.0, -0.66, 12.25, 3.12, 2.66)
b.panel(SIGNS(1.2), -2, 3.3, 8.97, 1.0, 0.25, sign_uv('exit'), PI)
# a few more stained patches and floor grime
for i in range(6): stain(b, 14.39, 1.2 + (i % 3) * 0.7, -0.1 + (i // 3) * 1.8 + b.rnd(-0.2, 0.2), 1.6, 1.6, i % 4, -PI / 2)
for i in range(12): floor_stain(b, b.rnd(-8, 10), 0.005 + i * 0.0005, b.rnd(-6, 8), b.rnd(2, 4), i % 4, b.rnd(0, 6))
# hanging strip lights over the bar
for z in (-3, -1, 1, 3):
    b.rod(iron, (-9.6, H, z), (-9.6, 2.6, z), 0.01, 3); b.cyl(iron, -9.6, 2.4, z, 0.18, 0.2, 10, 0.05); b.ball(E('barlamp', '#ffa860', 4), -9.6, 2.4, z, 0.07, 8)
# oil drums
from scanmesh import Kit
SK = Kit('kit_street')
for x, z in ((11.4, -8.3), (10.7, -8.4), (11.4, 8.4), (-11.4, 8.3), (-11.4, -8.3)):
    with b.rich(): SK.put(b, 'drum', x, 0, z, x)
    with b.cheap():
        b.cyl(L('metal_rust'), x, 0, z, 0.3, 0.9, 12)
        for y in (0.3, 0.6): b.cyl(L('metal_rust'), x, y, z, 0.315, 0.03, 12)
# brick arcade along the east wall, framing the corner where Neo waits
from city import archway
with b.at(11.5, 0, -9, -PI / 2):
    for c in (3.0, 6.2, 13.2, 16.4): archway(b, brick, 3.2, H, 1.25, 2.3, 0.5, 12, c)
    b.bx(brick, 7.8, 3.2, -0.5, 11.6, H, 0)
    # voussoirs picked out around each arch
    for c in (3.0, 6.2, 13.2, 16.4):
        for k in range(15):
            a = PI * (k + 0.5) / 15
            with b.at(c + 1.38 * math.cos(a), 2.3 + 1.38 * math.sin(a), 0.02, rz=a): b.box(conc, 0, 0, 0, 0.26, 0.24, 0.06, -1)
# strings of small bulbs criss-crossing the room
bulbs = [E('pin_b', '#60a0ff', 3), E('pin_g', '#60ffc0', 3), E('pin_w', '#ffe0b0', 3)]
for i in range(2):
    a = (b.rnd(-8, 11), 4.1, b.r.choice([-4, 0, 4])); c = (b.rnd(-8, 11.5), b.rnd(3.2, 4.1), b.rnd(-8, 8)); sag = b.rnd(0.4, 0.9)
    b.cable(P['rubber'], a, c, sag, 0.008, 10, 3)
    for k in range(1, 16):
        u = k / 16; b.box(bulbs[i % 3], a[0] + (c[0] - a[0]) * u, a[1] + (c[1] - a[1]) * u - sag * 4 * u * (1 - u) - 0.04, a[2] + (c[2] - a[2]) * u, 0.05, 0.06, 0.05)
# hanging fabric strips and neon tubes on the columns
fab = CLOTH('clubfab', '#20302e', finish=dict(sss=0.7))
for i in range(10):
    with b.at(b.rnd(-7, 9), 2.9, b.r.choice([-4, 0, 4]) + 0.2, b.rnd(-0.5, 0.5)): pr.drape(b, fab, b.rnd(0.4, 1.0), 1.3, 3, 0.05, 0, i)
# a row of blinders over the stage
for i in range(8):
    x = -3.5 + i
    with b.at(x, 4.4, -7.6, rx=PI / 2 - 0.3): b.cyl(iron, 0, -0.2, 0, 0.2, 0.3, 10); b.cyl(E('lens', '#ffffff', 3), 0, 0.1, 0, 0.17, 0.01, 10)
truss((-4.5, 4.7, -7.6), (4.5, 4.7, -7.6))
# flyers pasted on the walls
for i in range(12):
    fx = b.r.choice([b.rnd(-11, -3.6), b.rnd(-0.4, 10.5)])
    with b.at(fx, b.rnd(1.2, 2.6), 8.97 - i * 0.0005, PI, rz=b.rnd(-0.2, 0.2)):
        b.panel(PAPER(), 0, 0, 0, 0.3, 0.4, cell(b.r.choice([9, 0, 3, 4, 12])))

# A screen of dark timber posts and a lintel that the opening shot tracks past.
timber = L('wood_dark', 'clubpost', tint='#2a2420')
for x, z in LY['posts']:
    b.on(timber, x, 0, z, 0.5, 3.4, 0.5); b.on(iron, x, 0, z, 0.56, 0.2, 0.56)
(ax, az), (cx, cz) = LY['posts'][0], LY['posts'][-1]
b.box(timber, (ax + cx) / 2, 3.5, (az + cz) / 2, math.hypot(cx - ax, cz - az) + 0.6, 0.35, 0.5, yaw=-math.atan2(cz - az, cx - ax))
# A cluster of green-shaded pendants over the middle of the floor.
gx, gz = LY['pendants']
b.cyl(iron, gx, 3.5, gz, 0.9, 0.05, 16); b.rod(iron, (gx, 3.5, gz), (gx, H, gz), 0.03)
for i in range(7):
    a = i * 2 * PI / 6; r = 0.75 if i < 6 else 0; x, z, y = gx + math.cos(a) * r, gz + math.sin(a) * r, 3.0 + (i % 2) * 0.15 - (0.2 if i == 6 else 0)
    b.rod(iron, (x, y + 0.2, z), (x, 3.5, z), 0.008, 3)
    b.lathe(E('club_teal', '#30e0b0', 0.3), [(0.24, 0), (0.2, 0.1), (0.08, 0.2), (0.03, 0.24)], x, y, z, 14)
    b.ball(E('lens', '#ffffff', 3), x, y + 0.02, z, 0.08, 8)

# ---- construction joints, fixings, wear and litter
import random
R = random.Random(7)
for i in range(16): b.bx(iron, -11.5 + i * 1.5, 4.47, 5.97, -11.44 + i * 1.5, 5.13, 7.03, skip='Y')
for x in (-8, -3, 3, 8):
    with b.at(x, 4.47, 6.5, rx=PI / 2): cl.vent(b, iron, conc, 0, 0, 0.8, 0.5)
for i in (1, 3):
    for x in (-6, 2, 8):
        with b.at(x, 4.9 + (i % 2) * 0.2, -7 + i * 3.3, rz=PI / 2): b.cyl(iron, 0, 0, 0, 0.12 + 0.04 * (i % 3), 0.06, 8)
for i in range(1, 8): b.bx(iron, -9.28, 0.15, -4 + i - 0.03, -9.25, 0.95, -4 + i + 0.03)
for i in range(1, 6): b.bx(conc, -4 + i * 1.33, 0.05, -7.405, -4 + i * 1.33 + 0.02, 0.75, -7.39)
for i in range(1, 12): b.flat(M('joint', '#0c0c0c', 0.9), -12 + i * 2, 0.003, 0, 0.02, 18, None)
for i in range(1, 9): b.flat(M('joint', '#0c0c0c', 0.9), 0, 0.003, -9 + i * 2, 24, 0.02, None)
for x in (3.5, 7.5):
    for k in (-0.4, 0.4): b.box(P['black'], x + k, 0.445, 8.4, 0.015, 0.01, 0.7); b.box(P['black'], x + k, 0.65, 8.622, 0.015, 0.5, 0.01)
    b.cyl(iron, x, 0, 7.55, 0.3, 0.03, 12); b.cyl(iron, x, 0, 7.55, 0.04, 0.5, 6); b.cyl(iron, x, 0.5, 7.55, 0.35, 0.03, 14)
# walls
for i, x in enumerate((-11.1, -8, -4.4, 0.3, 4, 8, 11.1)): decal(b, ['drip', 'rust', 'crack2', 'drip'][i % 4], x, 3.9, 8.985, 1.8, 1.8, PI)
for i, z in enumerate((-7.5, -5.2, 5, 8)): decal(b, ['drip', 'crack', 'rust', 'damp'][i], -11.985, 4.0 if i % 2 == 0 else 1.2, z, 1.8, 2.0, PI / 2)
for i, z in enumerate((4.2, 7.4)):
    decal(b, 'drip', 11.985, 3.0, z, 2.0, 1.6, -PI / 2); decal(b, 'tag2' if i else 'poster', 11.98, 1.5, z - 0.3, 1.5 if i else 0.7, 1.2 if i else 0.9, -PI / 2)
    decal(b, 'crack2', 11.98, 1.0, z + 0.6, 1.0, yaw=-PI / 2)
for i, z in enumerate((-4.4, -1.1, 2.6 + 0.0, 5.8)):
    if i != 2: decal(b, ['rust', 'drip', 'drip', 'poster'][i], 11.49, [1.6, 4.4, 0, 1.5][i], z, 0.5, 1.4 if i < 3 else 0.65, -PI / 2)
decal(b, 'drip', 11.49, 4.4, 1, 3, 2, -PI / 2); decal(b, 'crack', 11.49, 4.6, 6, 1.6, yaw=-PI / 2)
decal(b, 'poster', px, 1.6, pz + 0.356, 0.5, 0.65)
for i in range(14): floor_decal(b, ['oil', 'crack', 'damp', 'gum', 'crack2', 'patch'][i % 6], R.uniform(-8, 11), 0.012 + i * 0.0003, R.uniform(-6, 8), R.uniform(1.2, 2.4), yaw=R.uniform(0, 6))
floor_decal(b, 'gum', -8.6, 0.013, 0, 1.2, 6); floor_decal(b, 'dirt', -2, 0.013, 10.5, 2.2, 3)
decal(b, 'poster', -3.19, 1.6, 10.4, 0.7, 0.9, PI / 2); decal(b, 'poster', -3.19, 1.7, 11.3, 0.7, 0.9, PI / 2, 0.06); decal(b, 'tag', -0.81, 1.6, 10.8, 2, 1.5, -PI / 2)
decal(b, 'crack', 13.3, 1.8, -0.59, 1.4); decal(b, 'damp', 13.3, 1.4, 2.59, 1.6, yaw=PI)

S = cl.Scatter(b, 'club', 66, 1.0).keep(8.96, 5.72, 1.6).path([(2.5, 1.5), (8.5, 5.4)], 0.8).path([(-2, 9), (-1, 2)], 1.0).block(-5.7, -9, 5.7, -7.3).block(2.2, 7.1, 8.8, 9)
for x, z in ((11.4, -8.3), (10.7, -8.4), (11.4, 8.4), (-11.4, 8.3), (-11.4, -8.3)): S.keep(x, z, 0.4)
with b.extra(2):
    S.fill('backstage', 8, -11.9, -8.5, -5.8, -7.4); S.fill('backstage', 5, 5.8, -8.5, 10.5, -7.6)
    S.fill('club', 16, -9.2, -4.5, -8.3, 4.5); S.fill('club', 20, -11.8, 7.6, 11, 8.55, cluster=6); S.fill('club', 8, -11.9, 4.3, -10.8, 8.5)
    S.fill('club', 6, 11.55, 3.4, 11.95, 5.0, loose=True); S.fill('club', 6, 11.55, 6.6, 11.95, 8.0, loose=True); S.fill('club', 8, 12.4, -0.5, 14.3, 2.5, edge=0.4)
    S.fill([('bottle', 2), ('glass_', 3)], 10, -9.95, -3.8, -9.3, 3.8, 1.12, loose=True)
    for x in (3.5, 7.5): S.fill([('bottle', 2), ('glass_', 2)], 4, x - 0.25, 7.3, x + 0.25, 7.8, 0.53, loose=True)
    K = S.C
    with b.plain():
        with b.at(-12, 0, -6.5, PI / 2): cl.junction(b, K['grey'], 0, 1.6, 0.6, 0.8, 0.2); cl.conduit(b, K['iron'], [(0, 2.0, 0.05), (0, 4.6, 0.05), (2, 4.6, 0.05)], 0.025)
        with b.at(0.4, 0, 9, PI): cl.junction(b, K['grey'], 0, 1.5); cl.conduit(b, K['iron'], [(0, 1.7, 0.04), (0, 4.4, 0.04)], 0.02)
        S.put('extinguisher', -3.6, 0, 8.85)
        for x, z in LY['pillars']:
            for sx in (-0.3, 0.3):
                for sz in (-0.3, 0.3): b.cyl(K['tin'], x + sx, 0.05, z + sz, 0.02, 0.03, 6)
b.export('club')
