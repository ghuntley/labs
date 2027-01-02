"""Metacortex: one floor of cubicles, the boss's office, the corner office and the tower outside."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import props as pr
import clutter as cl

LY = layout('office')['default']['layout']
b = B(77, micro=0.006, least=0.25, most=4, near=[(-20, -0.5, -12, 20, 3, 12)]); b.minbev = 0.06; P = pr.pal(); b.lod = 0.8
PH, DROP, LG = LY['partH'], LY['drop'], LY['ledge']
H = 3.0
carpet, ceil, wall = L('carpet', 'office', tint='#6c7472'), L('ceiling_tile'), L('plaster', 'officewall', tint='#a9b0aa')
fab, trim, lam = L('fabric_office', 'cubicle', tint='#4f7470'), M('alu', '#8d9292', 0.4, 0.7), L('plastic', 'laminate', tint='#b4b2a6', rough=0.45, grime=0.03)
dark, glass = L('metal_dark'), L('glass')
oxblood, tealw = L('plaster', 'oxblood', tint='#4a1a16', rough=0.6), L('plaster', 'tealwall', tint='#24403f', rough=0.7)
tube = E('troffer', '#e8fff6', 2.2)
BK = [M('bind%d' % i, c, 0.5) for i, c in enumerate(['#1c2a4a', '#1a1a1a', '#6a1c1a', '#b8b8b0'])]
steelg = L('metal_painted', 'steelgrey', tint='#6e7472', rough=0.5, grime=0.05)
leaf = L('foliage', 'officeleaf', finish=dict(kind='organic', sss=0.6))

# ---------------------------------------------------------------- shell
b.quad(carpet, (-20, 0, 12), (20, 0, 12), (20, 0, -12), (-20, 0, -12))
b.quad(ceil, (-20, H, -12), (20, H, -12), (20, H, 12), (-20, H, 12))
for i in range(13):
    for j in range(8):
        x, z = -18 + i * 3, -10.5 + j * 3
        if z > 9 and abs(x) > 6: continue
        b.flat(tube, x, H - 0.01, z, 1.2, 0.6, None, down=True)
        b.flat(trim, x, H - 0.005, z, 1.26, 0.66, None, down=True)
        for k in (-0.3, 0, 0.3): b.flat(trim, x + k, H - 0.012, z, 0.02, 0.6, None, down=True)
        if (i + j) % 3 == 0:
            b.flat(steelg, x + 1.5, H - 0.008, z + 1.2, 0.5, 0.5, None, down=True)
            for k in range(5): b.flat(dark, x + 1.5, H - 0.01, z + 1.04 + k * 0.08, 0.42, 0.03, None, down=True)
        elif (i * 5 + j) % 7 == 0: b.cyl(P['white'], x + 1.5, H - 0.04, z + 1.2, 0.07, 0.04, 8)
# south wall
b.wall(wall, 20, 12, -20, 12, H)


blind = M('blindslat', '#b4b2a6', 0.45)


def curtain(length, sill=0.6, bay=1.5, hole=None, drawn=()):
    """Glazed wall along local +X, inside toward +Z."""
    n = round(length / bay); bw = length / n
    b.bx(wall, 0, 0, -0.2, length, sill, 0.0)
    b.bx(trim, 0, sill, -0.2, length, sill + 0.04, 0.08)
    if sill > 0.4:
        b.bx(steelg, 0, 0.1, 0, length, min(sill - 0.1, 0.5), 0.12)
        with b.plain():
            for i in range(n):
                b.panel(dark, i * bw + 0.01, 0.3, 0.123, 0.015, 0.4, None)
                for k in range(3): b.flat(dark, (i + 0.5) * bw, 0.502, 0.03 + k * 0.03, bw - 0.4, 0.012, None)
    b.bx(dark, 0, H - 0.15, -0.2, length, H, 0.02)
    for i in range(n + 1): b.box(dark, i * bw, H / 2, -0.1, 0.07, H, 0.16)
    for i in range(n):
        x = (i + 0.5) * bw
        if hole is not None and abs(x - hole) < bw / 2: continue
        b.panel(glass, x, (sill + H) / 2, -0.1, bw, H - sill, None)
        if sill > 0.4 and b.rnd() < 0.35 or i in drawn:
            hh = b.rnd(0.3, 1.2) if i not in drawn else 1.9
            for k in range(int(hh / 0.08)): b.box(blind, x, H - 0.2 - k * 0.08, 0.03, bw - 0.1, 0.012, 0.06)
            b.box(blind, x, H - 0.17, 0.03, bw - 0.08, 0.05, 0.07); b.rod(dark, (x + bw * 0.4, H - 0.2, 0.07), (x + bw * 0.4, 1.2, 0.07), 0.004, 3)


with b.at(-20, 0, -12): curtain(8, 0.12, 2.0)
with b.at(-12, 0, -12): curtain(32, 0.6, 2.0, drawn=(2, 6))   # the view slants light through these two
with b.at(-20, 0, 12, PI / 2): curtain(16, 0.6, 2.0)
with b.at(-20, 0, -4, PI / 2): curtain(8, 0.12, 2.0)
# east face: local x = z + 12. Opening centred at z = -9.
with b.at(20, 0, -12, -PI / 2):
    curtain(2.4, 0.7, 2.4)
    b.bx(wall, 2.4, 0, -0.2, 3.6, 0.7, 0); b.bx(trim, 2.4, 0.68, -0.25, 3.6, 0.72, 0.1); b.bx(wall, 2.4, 2.4, -0.2, 3.6, H, 0)
    b.frame(dark, 1.2, 1.7, 0.06, 0.04, 3.0, 0.7, 0, bev=0)
    with b.at(3.6): curtain(20.4, 0.7, 1.7, drawn=(5,))
# structural columns
for x in (-12, -4, 4, 12):
    b.bx(wall, x - 0.3, 0, -12, x + 0.3, H, -11.75)
for z in (-5, 3):
    for x in (-8, 0, 8): b.on(wall, x, 0, z, 0.5, H, 0.5); b.on(dark, x, 0, z, 0.52, 0.1, 0.52)

# ---------------------------------------------------------------- cubicle partitions
for zc in (-5, 3):
    for x0 in (-11, -3, 5):
        segs = [(x0, zc - 0.04, x0 + 6, zc + 0.04)] + [(x - 0.04, zc - 3, x + 0.04, zc + 3) for x in (x0, x0 + 3, x0 + 6)]
        for a, c, d, e in segs:
            b.bx(fab, a, 0.08, c, d, PH - 0.03, e, skip='y')
            b.bx(trim, a - 0.005, PH - 0.03, c - 0.005, d + 0.005, PH, e + 0.005)
            b.bx(dark, a + 0.005, 0, c + 0.005, d - 0.005, 0.08, e - 0.005, skip='yY')
        for x in (x0, x0 + 3, x0 + 6):
            for z in (zc - 3, zc - 1.5, zc, zc + 1.5, zc + 3): b.on(trim, x, 0, z, 0.09, PH, 0.05)
        for x in (x0 + 1.5, x0 + 4.5): b.on(trim, x, 0, zc, 0.04, PH, 0.09)


def cheap_crt(scr, uv):
    w, h = 0.4, 0.34
    b.on(P['beige'], 0, 0, -0.1, 0.24, 0.06, 0.22)
    b.box(P['beige'], 0, 0.06 + h / 2, -0.04, w, h, 0.08)
    ring = lambda k, z: [(-w / 2 * k, 0.23 - h / 2 * k, z), (w / 2 * k, 0.23 - h / 2 * k, z), (w / 2 * k, 0.23 + h / 2 * k, z), (-w / 2 * k, 0.23 + h / 2 * k, z)]
    b.loft(P['beige'], [ring(0.5, -0.38), ring(0.95, -0.08)], smooth=False)
    b.panel(scr, 0, 0.24, 0.004, 0.32, 0.25, uv)


def cheap_chair():
    f = L('fabric_dark')
    for i in range(5):
        a = i * 1.2566; b.rod(P['black'], (0, 0.1, 0), (math.cos(a) * 0.3, 0.05, math.sin(a) * 0.3), 0.02, 4)
    b.cyl(P['black'], 0, 0.08, 0, 0.025, 0.3, 6, caps=False)
    b.box(f, 0, 0.41, 0, 0.48, 0.08, 0.46, 0.02)
    with b.at(0, 0.75, -0.26, rx=-0.12): b.box(f, 0, 0, 0, 0.44, 0.5, 0.07, 0.02)
    b.box(P['black'], 0, 0.5, -0.28, 0.06, 0.25, 0.03)


def cubicle(v, hero=False):
    """Template: cell centred on the origin, opening toward +Z, desk at the back (-Z)."""
    Y = 0.75
    b.bx(lam, -1.45, Y - 0.03, -1.45, 1.45, Y, -0.75, 0.005)
    s = 1 if v % 2 else -1
    # return leg of the L
    b.bx(lam, s * 1.45, Y - 0.03, -0.75, s * 0.95, Y, 0.5, 0.005); b.bx(steelg, s * 1.44, 0, 0.4, s * 1.0, Y - 0.03, 0.44)
    b.bx(steelg, -s * 1.44, 0, -1.44, -s * 1.4, Y - 0.03, -0.8)
    # pedestal
    with b.at(-s * 1.1, 0, -1.1):
        b.on(steelg, 0, 0.02, 0, 0.4, 0.66, 0.6)
        for k in range(3): b.box(dark, 0, 0.22 + k * 0.2, 0.302, 0.38, 0.01, 0.005); b.box(P['black'], 0, 0.15 + k * 0.2, 0.31, 0.12, 0.02, 0.02)
    # overhead bin
    b.bx(lam, -1.45, 1.12, -1.45, 1.45, PH, -1.1, 0.005); b.bx(dark, -0.005, 1.14, -1.1, 0.005, PH - 0.02, -1.095)
    for k in (-0.7, 0.7): b.box(dark, k, 1.17, -1.095, 0.15, 0.02, 0.01)
    b.flat(E('task', '#f0fff4', 1.2), 0, 1.115, -1.3, 1.2, 0.08, None, down=True)
    mx = 0.25 if hero else 0
    with b.at(mx, Y, -1.05): cheap_crt(SCR(1.0), cell(8 + (v * 3) % 8))
    with b.at(mx, Y, -0.88):
        b.box(P['beige'], 0, 0.012, 0, 0.45, 0.025, 0.16); b.box(P['grey'], -0.05, 0.027, 0, 0.3, 0.006, 0.12)
        b.box(P['black'], 0.36, 0.002, 0, 0.22, 0.004, 0.18); b.box(P['beige'], 0.36, 0.018, 0, 0.06, 0.03, 0.1)
    with b.at(s * 1.2, Y, -0.2, -s * PI / 2):
        b.on(P['beige'], 0, 0, 0, 0.2, 0.07, 0.22); b.box(P['beige'], -0.06, 0.09, 0, 0.05, 0.04, 0.22); b.box(P['grey'], 0.04, 0.072, 0.03, 0.08, 0.005, 0.1)
    with b.at(s * 1.2, Y, 0.25):
        for k in range(2): b.on(P['black'], 0, k * 0.08, 0, 0.26, 0.01, 0.33); b.on(P['paper'], 0, k * 0.08 + 0.01, 0, 0.21, 0.03, 0.29)
    with b.at(s * 1.3, Y, -1.2, -s * 0.6):
        for k in range(4 + v % 3): b.on(BK[(k + v) % 4], -0.15 + k * 0.07, 0, 0, 0.06, 0.3, 0.26)
    b.cyl(P['white'] if v % 2 else BK[2], mx + 0.6 if hero else 0.6, Y, -0.95, 0.04, 0.1, 8)
    b.cyl(P['black'], -s * 0.8 if not hero else -0.9, Y, -1.3, 0.035, 0.1, 6)
    for k in range(3): b.rod(BK[k], ((-s * 0.8 if not hero else -0.9) + k * 0.01, Y + 0.1, -1.3), ((-s * 0.8 if not hero else -0.9) + (k - 1) * 0.03, Y + 0.16, -1.3), 0.005, 3)
    if not hero:
        b.flat(PAPER(), -s * 0.75, Y + 0.003, -1.0, 0.21, 0.29, cell(6 + v % 3), 0.2)
        if v == 2: b.on(P['paper'], -s * 1.1, Y, -1.2, 0.22, 0.12, 0.3)
        if v == 1:
            with b.at(-s * 1.25, Y, -1.25):
                b.cyl(M('pot', '#7a4a34', 0.8), 0, 0, 0, 0.07, 0.12, 8, 0.09); b.ball(leaf, 0, 0.2, 0, 0.12, 8, 0.8)
    # pinned notes
    for k in range(3):
        with b.at(-s * 1.455, 1.1 + (k % 2) * 0.08, -0.4 + k * 0.35, s * PI / 2): b.panel(PAPER(), 0, 0, 0, 0.2, 0.26, cell([6, 11, 13, 7, 12][(k + v) % 5]))
    for k in range(4):
        if (k + v) % 3: b.panel(M('sticky', '#d8c850', 0.9), -1.1 + k * 0.6 + v * 0.05, 1.3 + (k % 2) * 0.05, -1.095, 0.07, 0.07, None)
    b.cyl(P['black'], -s * 0.7, 0, -1.1, 0.13, 0.35, 8, 0.16)
    b.bx(dark, -1.45, Y - 0.032, -0.752, 1.45, Y - 0.012, -0.746, skip='z')   # edge band
    b.on(P['beige'], 0.3 * s, 0, -1.2, 0.2, 0.42, 0.42); b.box(dark, 0.3 * s, 0.34, -0.988, 0.15, 0.04, 0.005)
    if not hero:
        with b.at(0, 0, -0.35, PI): cheap_chair()
        S = cl.Scatter(b, None, 70 + v)
        with b.extra(2):
            S.fill('worktop', 2, min(s * 1.0, s * 1.4), -0.7, max(s * 1.0, s * 1.4), -0.36, Y, loose=True)
            S.fill('worktop', 2, min(-s * 0.35, -s * 1.0), -1.4, max(-s * 0.35, -s * 1.0), -1.15, Y, loose=True)
            S.put(['briefcase', 'box', 'files'][v], -s * 1.15, 0, 0.2, 0.3 * v)


for v in range(3):
    with b.group('cub%d' % v), b.plain(): cubicle(v)
for i in LY['empty']:
    c = LY['cells'][i]
    with b.at(c['x'], 0, c['z'], PI if c['open'] == 'n' else 0): cubicle(0, True)
    if i != LY['neo']:
        with b.at(c['x'], 0, c['z'], PI if c['open'] == 'n' else 0), b.at(0.7, 0, -0.4, 2.4): cheap_chair()
    else:
        with b.at(c['x'], 0, c['z']):
            b.bx(fab, -1.5, 0.08, 1.46, -0.35, PH - 0.03, 1.54, skip='y'); b.bx(trim, -1.5, PH - 0.03, 1.455, -0.35, PH, 1.545); b.bx(dark, -1.5, 0, 1.465, -0.35, 0.08, 1.535, skip='yY')
            b.on(trim, -0.35, 0, 1.5, 0.05, PH, 0.09)
            # a little more life on his desk
            with b.at(0.95, 0.75, -1.2, -0.3):
                b.on(P['black'], 0, 0, 0, 0.26, 0.012, 0.33); b.on(P['paper'], 0, 0.012, 0, 0.21, 0.05, 0.29); b.on(BK[0], 0.01, 0.062, 0, 0.23, 0.03, 0.3)
            with b.at(-1.2, 0.75, -0.75):
                b.cyl(P['black'], 0, 0, 0, 0.07, 0.02, 10); b.rod(P['chrome'], (0, 0, 0), (0.05, 0.3, 0), 0.008, 5); b.lathe(P['chrome'], [(0.07, 0.26), (0.03, 0.33), (0.001, 0.34)], 0.08, 0, 0, 10)
            for k in range(5): b.panel(M('sticky', '#d8c850', 0.9), 0.5 + (k % 2) * 0.09, 1.22 + (k // 2) * 0.08, -1.094, 0.07, 0.07, None)
            # finer hardware where the camera comes close
            Y = 0.75
            for r in range(4): b.box(P['beige'], 0.2, Y + 0.032, -0.925 + r * 0.03, 0.3, 0.006, 0.022, 0.003)
            b.box(dark, 0.25 + 0.15, Y + 0.085, -1.048, 0.03, 0.012, 0.006); b.box(E('task', '#f0fff4', 1.2), 0.25 + 0.11, Y + 0.085, -1.048, 0.008, 0.008, 0.006)
            for k in range(6): b.box(dark, 0.25, Y + 0.402, -1.12 + k * 0.012, 0.3, 0.004, 0.005)
            b.cable(P['black'], (0.61, Y + 0.01, -0.93), (0.5, Y + 0.01, -1.4), -0.0, 0.004, 5, 3); b.cable(P['black'], (0.2, Y + 0.01, -0.96), (0.1, Y + 0.01, -1.4), 0, 0.004, 5, 3)
            with b.extra(2):
                S = cl.Scatter(b, None, 5)
                for it, x, z in (('floppies', -1.2, -0.5), ('pens', 0.75, -1.0), ('files', 1.25, -0.95), ('cup', -0.6, -1.0)): S.put(it, c['x'] + x, Y, c['z'] + z)

# ---------------------------------------------------------------- boss office
b.wall(oxblood, -12, -4, -20, -4, H, both=False)
b.wall(wall, -20, -3.8, -11.8, -3.8, H)
b.wall(oxblood, -12, -12, -12, -4, H, [(2.5, 1.4, 0, 2.3)])
b.wall(wall, -11.8, -3.8, -11.8, -12, H, [(5.7, 1.4, 0, 2.3)])
b.flat(L('wood_floor', 'bossfloor', tint='#5a4030'), -16, 0.004, -8, 8, 8, None)
b.flat(L('carpet', 'bossrug', tint='#4a4440'), -16, 0.01, -8.6, 4.4, 3.6, None)
with b.at(-16, 0, -9.2):
    wd = L('wood_dark')
    b.bx(wd, -1.2, 0.71, -0.55, 1.2, 0.76, 0.55, 0.01)
    for s in (-1, 1):
        b.bx(wd, s * 1.15, 0, -0.5, s * 0.65, 0.71, 0.5, 0.01)
        for k in range(3): b.box(wd, s * 0.9, 0.15 + k * 0.21, -0.505, 0.44, 0.19, 0.015); b.box(P['brass'], s * 0.9, 0.15 + k * 0.21, -0.52, 0.12, 0.015, 0.015)
        with b.at(s * 0.9, 0, 0.5): b.frame(wd, 0.34, 0.5, 0.03, 0.012, 0, 0.1, 0, bev=0)
    b.frame(wd, 1.1, 0.34, 0.03, 0.012, 0, 0.28, 0.47, bev=0)
    b.bx(wd, -0.65, 0.2, 0.42, 0.65, 0.71, 0.47)
    b.bx(L('leather_black'), -0.4, 0.76, -0.4, 0.4, 0.768, 0.05)
    b.flat(PAPER(), 0.05, 0.77, -0.2, 0.21, 0.29, cell(6), PI + 0.1)
    with b.at(0.8, 0.76, -0.15, PI - 0.4): pr.desk_phone(b, P['black'], P)
    with b.at(-0.95, 0.76, -0.25, PI / 2 + 0.5): cheap_crt(SCR(1.0), cell(8))
    with b.at(1.0, 0.76, 0.3, PI): pr.desk_lamp(b, P)
    with b.at(-0.6, 0.76, 0.3, 0.1):
        for k in range(3): b.on(P['black'], 0, k * 0.07, 0, 0.26, 0.012, 0.34); b.on(P['paper'], 0, k * 0.07 + 0.012, 0, 0.21, 0.03, 0.29)
    b.box(P['brass'], 0.3, 0.79, 0.42, 0.25, 0.05, 0.04)
with b.at(-16, 0, -4.3, PI):
    pr.cabinet(b, L('wood_dark'), P['brass'], 2.6, 0.8, 0.5, 2, 4)
    with b.at(-0.8, 0.8, 0): pr.stack(b, P, 4, mats=BK)
    with b.at(0.9, 0.8, 0): b.lathe(P['brass'], [(0.001, 0), (0.06, 0), (0.02, 0.1), (0.08, 0.25), (0.07, 0.26), (0.001, 0.15)], n=12)
    for x in (-0.9, 0.9):
        b.box(P['brass'], x, 1.75, -0.28, 0.8, 1.0, 0.04); b.panel(M('matboard', '#b8b4a4', 0.9), x, 1.75, -0.258, 0.74, 0.94, None); b.panel(PAPER(), x, 1.75, -0.255, 0.5, 0.66, cell(15 if x < 0 else 13))
    for x in (-3.2, -2.2, 2.2, 3.2): b.frame(L('wood_dark'), 0.8, 1.9, 0.04, 0.02, x, 0.5, -0.3, bev=0)
    b.bx(L('wood_dark'), -4, 0, -0.3, 4, 0.14, -0.27); b.bx(L('wood_dark'), -4, H - 0.12, -0.3, 4, H, -0.22)
with b.at(-12.3, 0, -6.3, -PI / 2):
    ys = pr.shelf(b, L('wood_dark'), 2.4, 2.2, 0.4, 5)
    for y in ys[:-1]:
        with b.at(0, y, 0): pr.books(b, 2.3, BK, 0.32, 0.26)


def plant(x, z, h=1.6):
    with b.at(x, 0, z):
        b.lathe(dark, [(0.001, 0), (0.2, 0), (0.26, 0.45), (0.23, 0.45), (0.001, 0.4)], n=12)
        b.rod(L('wood_dark'), (0, 0.4, 0), (0, h * 0.8, 0), 0.025, 5)
        for i in range(9):
            a = i * 2.4; y = h * (0.5 + 0.5 * i / 9); r = 0.28 * (1 - i / 14)
            b.ball(leaf, math.cos(a) * r, y, math.sin(a) * r, 0.2, 8, 0.7)


plant(-19.4, -4.6, 1.8)
with b.at(-19.3, 0, -7.5, PI / 2):
    lb = L('leather_black'); b.rbox(lb, 0, 0.3, 0, 2.0, 0.3, 0.8, 0.06, 2); b.rbox(lb, 0, 0.65, -0.32, 2.0, 0.5, 0.2, 0.06, 2)
    for s in (-1, 1): b.rbox(lb, s * 0.95, 0.45, 0, 0.2, 0.4, 0.8, 0.05, 2)
with b.at(-18, 0, -7.5): pr.table(b, L('wood_dark'), P['chrome'], 0.6, 1.0, 0.42)

# ---------------------------------------------------------------- corner office
b.wall(tealw, 20, -6, 14.5, -6, H); b.wall(wall, 14.3, -5.8, 20, -5.8, H)
b.wall(tealw, 14.5, -6, 14.5, -12, H, [(3.5, 1.4, 0, 2.3)]); b.wall(wall, 14.3, -12, 14.3, -5.8, H, [(2.5, 1.4, 0, 2.3)])
for x, yaw in ((14.5, PI / 2), (14.3, -PI / 2), (-12, -PI / 2), (-11.8, PI / 2)):
    with b.at(x, 0, -9.5, yaw): b.frame(L('wood_dark'), 1.4, 2.3, 0.08, 0.03, bottom=False, bev=0)
for i, (x, y, s) in enumerate(((15.9, 1.75, 0.5), (16.7, 1.85, 0.6), (17.6, 1.7, 0.5), (18.4, 1.85, 0.6), (19.2, 1.7, 0.45))):
    b.box(dark, x, y, -6.02, s, s * 1.2, 0.04); b.panel(M('matboard', '#b8b4a4', 0.9), x, y, -6.043, s - 0.06, s * 1.2 - 0.06, None, PI); b.panel(PAPER(), x, y, -6.046, s * 0.6, s * 0.75, cell(12 + i % 4), PI)
b.bx(L('wood_dark'), 14.5, 0, -6.03, 20, 0.12, -6)
with b.at(17, 0, -7.2, PI):
    pr.table(b, L('wood_dark'), L('wood_dark'), 1.8, 0.9, 0.76); b.bx(L('wood_dark'), -0.85, 0.3, -0.42, 0.85, 0.72, -0.38)
    with b.at(0.4, 0.76, -0.05, -0.3): cheap_crt(P['screen'], (0, 0, 1, 1))
    with b.at(-0.4, 0.76, 0.1): pr.papers(b, P, 5, 0.15)
    with b.at(-0.65, 0.76, -0.2): pr.desk_phone(b, P['black'], P)
with b.at(17, 0, -6.5, PI): cheap_chair()
with b.at(14.85, 0, -11.3, PI / 2): pr.cabinet(b, steelg, P['chrome'], 0.9, 1.3, 0.6, 4, 2)
plant(19.5, -11.5)

# ---------------------------------------------------------------- core and south offices
for x0, x1 in ((-20, -6), (6, 20)):
    b.bx(wall, x0, 0, 9, x1, H, 12, skip='yYZ')
    for k in range(4):
        x = x0 + 2 + k * 3.4
        with b.at(x, 0, 8.97, PI):
            b.frame(L('wood_dark'), 1.0, 2.2, 0.08, 0.04, bottom=False, bev=0)
            with b.at(-0.5): pr.door_leaf(b, L('wood_dark'), P['chrome'], 1.0, 2.2, panels=False)
            b.box(trim, 0.8, 1.5, 0.01, 0.25, 0.1, 0.02)
        if k < 3: b.panel(M('frost', '#56625e', 0.3), x + 1.7, 1.6, 8.99, 1.4, 1.2, None, PI)
    b.bx(dark, x0, 0, 8.98, x1, 0.1, 9)
b.flat(L('terrazzo'), 0, 0.004, 10.5, 12, 3, None)
b.bx(L('granite'), -6, 0, 11.9, 6, H, 12)
for x in (-3.6, -1.2, 1.2, 3.6):
    with b.at(x, 0, 11.9, PI):
        b.frame(P['steel'], 1.3, 2.3, 0.12, 0.06, bottom=False, bev=0)
        for s in (-1, 1): b.bx(P['steel'], s * 0.005, 0, 0, s * 0.65, 2.3, 0.02)
        b.box(E('liftind', '#ffb040', 2), 0, 2.6, 0.02, 0.4, 0.1, 0.03); b.box(E('liftind', '#ffb040', 2), 0.95, 1.15, 0.02, 0.04, 0.1, 0.03)
b.panel(SIGNS(), -6.01 + 0.02, 1.7, 10.5, 2.4, 0.6, sign_uv('metacortex'), PI / 2)
for x, z in ((-5.4, 8.6), (5.4, 8.6), (-12.5, -3.3), (13.8, -5.3)): plant(x, z)
for x, z in ((0, 8.8), (13, -1), (-13, -1)):
    b.box(dark, x, 2.75, z, 0.5, 0.16, 0.05); b.rod(dark, (x, 2.8, z), (x, 3, z), 0.01, 4)
    for s in (0, 1): b.panel(SIGNS(1.2), x, 2.75, z + (0.03 if s else -0.03), 0.46, 0.12, sign_uv('exit'), 0 if s else PI)
# copier
with b.at(16.5, 0, 2, -PI / 2):
    b.on(lam, 0, 0, 0, 1.3, 0.95, 0.8, 0.02); b.on(steelg, 0, 0.95, -0.05, 1.1, 0.12, 0.65, 0.02)
    for k in range(3): b.box(dark, 0, 0.2 + k * 0.18, 0.402, 1.1, 0.01, 0.005)
    b.box(steelg, 0.8, 0.7, 0, 0.35, 0.03, 0.4); b.flat(P['paper'], 0.8, 0.72, 0, 0.21, 0.29, None)
    b.box(E('copier', '#60ff90', 1.5), 0.3, 0.96, 0.34, 0.2, 0.02, 0.08)
    b.on(lam, -0.85, 0, 0, 0.3, 1.15, 0.6)
# west side: filing and a meeting area
for k in range(6):
    with b.at(-19.6, 0, -2 + k * 0.5, PI / 2): pr.cabinet(b, steelg, P['chrome'], 0.48, 1.3, 0.6, 4, 1)
with b.at(-16, 0, 4):
    b.cyl(L('wood_light'), 0, 0.72, 0, 1.0, 0.04, 20); b.cyl(dark, 0, 0, 0, 0.08, 0.72, 8); b.cyl(dark, 0, 0, 0, 0.4, 0.03, 12)
    for k in range(5):
        a = k * 1.2566
        with b.at(math.sin(a) * 1.3, 0, math.cos(a) * 1.3, a + PI): cheap_chair()
with b.at(18.5, 0, 6.5, -PI / 2):
    pr.cabinet(b, lam, P['chrome'], 2.4, 0.9, 0.6, 1, 4)
    with b.at(0.5, 0.9, 0): b.on(P['black'], 0, 0, 0, 0.3, 0.4, 0.3)
with b.at(19.5, 0, 4.6): b.on(lam, 0, 0, 0, 0.32, 1.0, 0.32); b.cyl(M('waterblue', '#7aa8c0', 0.1, 0.2), 0, 1.0, 0, 0.13, 0.4, 10)

# ---------------------------------------------------------------- wear and dressing
R = random.Random(12); DECALS(0.6)
for i in range(14): floor_decal(b, 'dirt' if i % 3 else 'damp', R.uniform(-12, 14), 0.004, R.choice([-1, 7.5, -9.8]) + R.uniform(-0.6, 0.6), R.uniform(1.2, 2.2), yaw=R.uniform(0, 6))
floor_decal(b, 'dirt', 0, 0.008, 10.6, 5, 2); floor_decal(b, 'damp', 18.9, 0.005, 4.6, 0.9); floor_decal(b, 'dirt', 15.6, 0.005, 2, 1.4)
for i in range(8): ceil_decal(b, 'damp', -16.5 + R.randrange(12) * 3, H - 0.004, -9 + R.randrange(6) * 3, 1.1, 0.6, 0)
for x0 in (-20, 6):
    for k in range(3):
        x = x0 + 2 + k * 3.4
        with b.at(x + 1.7, 0, 9, PI): b.frame(trim, 1.4, 1.2, 0.04, 0.03, 0, 1.0, 0, bev=0); b.box(trim, 0, 1.6, 0.015, 0.03, 1.2, 0.03)
        decal(b, 'notice', x - 0.9, 1.6, 8.995, 0.28, 0.34, PI, R.uniform(-0.05, 0.05)); decal(b, 'dirt', x + 1.7, 0.45, 8.995, 1.6, 0.6, PI)
    b.bx(trim, x0, H - 0.06, 8.97, x0 + 14, H, 9)
for x in (-2.4, 0, 2.4, -4.8, 4.8): b.panel(dark, x, 1.5, 11.897, 0.012, 3, None, PI)
b.panel(dark, 0, 2.8, 11.897, 12, 0.012, None, PI)
with b.at(-20, 0, -3.8):
    b.bx(dark, 0, 0, 0, 8.2, 0.1, 0.02); b.box(M('cork', '#8a6c4a', 0.9), 3, 1.5, 0.015, 1.6, 1.0, 0.03); b.frame(trim, 1.6, 1.0, 0.04, 0.04, 3, 1.0, 0, bev=0)
    for k in range(9): b.panel(PAPER(), 2.4 + (k % 5) * 0.3, 1.72 - (k // 5) * 0.42, 0.033, 0.2, 0.27, cell([6, 7, 8, 11, 12, 13][k % 6]))
with b.at(17, 0, -5.8): b.bx(dark, -2.7, 0, 0, 3, 0.1, 0.02); decal(b, 'notice', 0, 1.6, 0.005, 0.4, 0.5); decal(b, 'dirt', 1, 0.4, 0.005, 2, 0.6)
# Sheer drapes at the corners of the boss's glazing.
sheer = CLOTH('sheer', '#b8b4a8', finish=dict(sss=0.9))
for x, z, yw in ((-19.6, -11.8, 0), (-12.5, -11.8, 0), (-19.8, -11.4, PI / 2), (-19.8, -4.5, PI / 2)):
    with b.at(x, 0.02, z, yw): pr.drape(b, sheer, 0.7, 2.8, 4, 0.04, 0, x)
b.rod(trim, (-20, 2.84, -11.8), (-12, 2.84, -11.8), 0.015, 4); b.rod(trim, (-19.8, 2.84, -12), (-19.8, 2.84, -4), 0.015, 4)

S = cl.Scatter(b, 'office', 77, 1.2)
for x, z in ((-5.4, 8.6), (5.4, 8.6), (-12.5, -3.3), (13.8, -5.3), (-19.4, -4.6), (19.5, -11.5), (15.3, 2), (18.6, 4.6), (19.5, 4.6)): S.keep(x, z, 0.7)
S.block(18.1, 5.2, 18.9, 7.8).block(14.5, -11.8, 15.2, -10.8).keep(-16, 4, 1.8)
with b.extra(2):
    # Only against outer walls and furniture, well off every route.
    S.fill('office', 5, -11, -11.85, 11, -11.35)
    S.fill('office', 5, 17.3, -5.6, 19.8, -5.1); S.fill('office', 4, 17.1, 0.5, 17.8, 3.6); S.fill('office', 4, 19.1, -4, 19.8, 3.8)
    S.fill('office', 5, -19.2, -2.2, -18.6, 0.8); S.fill('office', 5, -19.8, 1.5, -19.2, 8.5); S.fill('office', 4, -19, -3.75, -14, -3.3)
    S.fill([('box', 2), ('files', 2), ('binders', 1), ('plant', 0.5)], 5, -19.85, -2.2, -19.35, 0.7, 1.3, loose=True)
    S.fill([('mug', 3), ('cup', 2), ('files', 1)], 6, 18.3, 5.4, 18.7, 6.6, 0.9, loose=True)
    S.fill([('files', 3), ('mug', 1), ('pens', 2), ('cup', 1)], 7, -16.6, 3.4, -15.4, 4.6, 0.76, loose=True)
    S.fill([('binders', 1), ('books', 1), ('vase', 1)], 2, -16.4, -4.5, -15.5, -4.1, 0.8, loose=True)
    S.fill([('books', 1), ('mug', 1)], 2, -18.25, -7.9, -17.75, -7.1, 0.42, loose=True)
    S.fill([('box', 2), ('files', 2), ('wastebin', 1)], 4, 18.3, -6.8, 19.8, -6.1); S.fill([('box', 1), ('files', 1)], 2, 14.6, -11.7, 15.1, -10.9, 1.3, loose=True)
    S.put('wastebin', -17.5, 0, -9.6); S.put('briefcase', -14.6, 0, -9.4, 0.3)
    K = S.C
    with b.plain():
        with b.at(-11.8, 0, -8.4, PI / 2): cl.switch(b, K['white'], 0)
        with b.at(14.5, 0, -8.4, PI / 2): cl.switch(b, K['white'], 0)
        for x in (-12, -4, 4, 12):
            with b.at(x, 0, -11.75): cl.outlet(b, K['white'], K['black'], 0, 0.35); b.box(K['red'], 0, 1.3, 0.02, 0.1, 0.13, 0.04)
        S.put('extinguisher', 12.4, 0, -11.7); S.put('extinguisher', -11.6, 0, -6)

# ---------------------------------------------------------------- tower exterior
skin, rib, band_ = L('facade_glass', 'tower', tint='#2c3a3c', bay=[2, 4]), M('towerrib', '#2a2e2e', 0.5, 0.5), L('granite', 'ledge', tint='#7c807a', grime=0.3)
X0, X1, Z0, Z1 = -20.25, 20.25, -12.25, 12.25
TOP = 40
b.bx(skin, X0, DROP, Z0, X1, -0.02, Z1, skip='y'); b.bx(skin, X0, H + 0.02, Z0, X1, TOP, Z1)
b.bx(rib, X0 + 4, TOP, Z0 + 4, X1 - 4, TOP + 8, Z1 - 4); b.cyl(rib, 0, TOP + 8, 0, 0.4, 30, 6, 0.1)
for i in range(21):
    x = -20 + i * 2
    for z in (Z0, Z1):
        b.bx(rib, x - 0.12, DROP, z - 0.3, x + 0.12, 0 if z == Z0 else TOP, z + 0.3, skip='yY')
        if z == Z0: b.bx(rib, x - 0.12, H, z - 0.3, x + 0.12, TOP, z + 0.3, skip='yY')
for i in range(13):
    z = -12 + i * 2
    for x in (X0, X1):
        b.bx(rib, x - 0.3, DROP, z - 0.12, x + 0.3, 0, z + 0.12, skip='yY'); b.bx(rib, x - 0.3, H, z - 0.12, x + 0.3, TOP, z + 0.12, skip='yY')
        if not (x == X1 and z in (-10, -8)) and not (x == X0 and z < -4): b.bx(rib, x - 0.15, 0, z - 0.1, x + 0.15, H, z + 0.1, skip='yY')
for f in range(-30, 10):
    y = f * 4 - 0.6
    if f == 0: continue
    b.bx(rib, X0 - 0.12, y, Z0 - 0.12, X1 + 0.12, y + 0.9, Z1 + 0.12)
# the ledge Neo edges along
b.bx(band_, X1 - 0.1, LG['y'] - 0.35, Z0 - 0.8, LG['x'] + 0.22, LG['y'], Z1 + 0.8, 0.02)
b.bx(band_, X1 - 0.1, LG['y'] - 0.6, Z0 - 0.8, LG['x'] - 0.1, LG['y'] - 0.35, Z1 + 0.8)
for z in range(-12, 13, 2): b.bx(dark, X1, LG['y'], z - 0.01, LG['x'] + 0.22, LG['y'] + 0.004, z + 0.01)
# granite piers Neo clings to
for z in (-10.6, -6.0, -2.0, 2.0):
    b.bx(band_, X1 - 0.1, -8, z - 0.3, X1 + 0.2, 8, z + 0.3, 0.02)
    for k in range(-2, 5):
        y = 0.2 + k * 1.2; b.bx(dark, X1 - 0.1, y, z - 0.303, X1 + 0.203, y + 0.012, z + 0.303, skip='xyY')
    decal(b, 'drip', X1 + 0.205, 2.4, z, 0.55, 1.1, PI / 2); decal(b, 'dirt', X1 + 0.205, 0.9, z, 0.55, 0.6, PI / 2)
for i in range(12):
    z = -11 + i * 2 + R.uniform(-0.5, 0.5)
    floor_decal(b, ['dirt', 'crack', 'damp', 'gum'][i % 4], LG['x'] - 0.1, LG['y'] + 0.006, z, 0.6, 1.0)
    decal(b, 'drip' if i % 2 else 'rust', LG['x'] + 0.225, LG['y'] - 0.18, z, 1.2, 0.3, PI / 2)
    decal(b, 'drip', X1 + 0.505, H + 0.25, z + 0.7, 1.0, 0.45, PI / 2)
b.bx(rib, X1 - 0.1, -0.5, Z0, X1 + 0.1, LG['y'] - 0.3, Z1)
b.bx(band_, X0 - 0.8, -0.5, Z0 - 0.8, X1 + 0.8, -0.05, Z0 + 0.1)
b.bx(band_, X1 - 0.1, H, Z0 - 0.8, X1 + 0.5, H + 0.5, Z1 + 0.8)
# street canyon below
road = L('asphalt')
b.quad(road, (-600, DROP, 600), (600, DROP, 600), (600, DROP, -600), (-600, DROP, -600))
b.bx(L('pavement'), -26, DROP, -18, 26, DROP + 0.2, 18, skip='y')
paintw = M('roadpaint', '#a8a48c', 0.7)
for i in range(80): b.flat(paintw, 36, DROP + 0.05, -400 + i * 10, 0.3, 5, None); b.flat(paintw, -400 + i * 10, DROP + 0.05, -28, 5, 0.3, None)
cars = [M('car%d' % i, c, 0.4) for i, c in enumerate(['#c8a020', '#202224', '#8a8c8c', '#6a1a18'])]
for i in range(24):
    b.on(b.r.choice(cars), b.r.choice([27.2, 44.8]), DROP, b.rnd(-250, 250), 1.9, 1.5, 4.5)
for i in range(10): b.flat(paintw, 28 + i * 1.8, DROP + 0.05, -16, 0.9, 4, None); b.flat(paintw, 28 + i * 1.8, DROP + 0.05, -40, 0.9, 4, None)
# neighbouring towers
FM = [L('facade_office'), L('facade_glass'), L('facade_old'), L('facade_glass', 'pale', tint='#8a9a9c')]
spots = [(70, -30, 36, 40, 190), (75, 30, 40, 44, 150), (72, 90, 36, 40, 100), (80, -100, 40, 40, 150), (-10, -110, 40, 40, 165), (-80, -120, 40, 44, 150), (40, -170, 40, 40, 190), (-30, -62, 50, 30, 100),
         (-90, 0, 40, 40, 130), (-75, 60, 40, 40, 110), (0, 75, 50, 40, 130), (-150, -200, 40, 40, 200), (-140, -50, 40, 40, 140), (140, -40, 50, 50, 220), (140, 60, 50, 50, 180), (-60, -260, 50, 50, 220), (100, -190, 50, 50, 200), (-190, -90, 50, 50, 190)]
for i, (x, z, w, d, h) in enumerate(spots):
    m = FM[i % 4]; b.bx(m, x - w / 2, DROP, z - d / 2, x + w / 2, DROP + h, z + d / 2, skip='y')
    if i % 2 == 0: b.bx(m, x - w / 3, DROP + h, z - d / 3, x + w / 3, DROP + h + 25, z + d / 3, skip='y')
    b.bx(rib, x - w / 2 - 0.5, DROP + h, z - d / 2 - 0.5, x + w / 2 + 0.5, DROP + h + 2, z + d / 2 + 0.5)
    if i % 2: b.on(rib, x + 4, DROP + h, z, w * 0.3, 6, d * 0.3); b.on(steelg, x - 8, DROP + h, z + 5, 5, 4, 5)
    with b.plain():
        top = DROP + h + (25 if i % 2 == 0 else 2)
        if i % 3 == 0: b.cyl(rib, x, top, z, 0.8, 30, 5, 0.1)
        if i % 2 == 0: b.bx(rib, x - w / 3 - 0.4, top, z - d / 3 - 0.4, x + w / 3 + 0.4, top + 1.5, z + d / 3 + 0.4)
        else:
            b.cyl(rib, x - 6, top + 4, z - 6, 3, 6, 8); b.cyl(rib, x - 6, top + 10, z - 6, 3.2, 2, 8, 0.2); b.on(rib, x - 6, top, z - 6, 3, 4, 3)
        if math.hypot(x, z) < 130:
            b.bx(m, x - w / 2 - 4, DROP, z - d / 2 - 4, x + w / 2 + 4, DROP + 16, z + d / 2 + 4, skip='y')
            for sx in (-1, 1):
                for sz in (-1, 1): b.bx(rib, x + sx * w / 2 - 1, DROP, z + sz * d / 2 - 1, x + sx * w / 2 + 1, DROP + h + 4, z + sz * d / 2 + 1, skip='y')
    if x == 70 or x == 75:
        for k in range(int(d / 4) + 1): b.bx(rib, x - w / 2 - 0.8, DROP, z - d / 2 + k * 4 - 0.3, x - w / 2, DROP + h, z - d / 2 + k * 4 + 0.3, skip='yY')

# ---------------------------------------------------------------- props
with b.group('chair'): pr.office_chair(b, P)
with b.group('bosschair'): pr.office_chair(b, P, L('leather_black'), True)
with b.group('envelope'):
    env = M('envelope', '#d8d6cc', 0.7); b.rbox(env, 0, 0.015, 0, 0.25, 0.03, 0.32, 0.01, 1)
    b.flat(M('envstripe', '#3a2a7a', 0.6), 0, 0.031, 0.08, 0.25, 0.06, None); b.flat(M('envstripe2', '#e06a10', 0.6), 0, 0.031, 0.13, 0.25, 0.03, None)
    b.flat(PAPER(), 0.02, 0.032, -0.04, 0.12, 0.1, cell(7))
    b.flat(M('envinside', '#6a6a64', 0.9), 0, 0.0315, -0.135, 0.23, 0.045, None)
    with b.group('env_flap', (-0.125, 0.03, -0.135), parent='envelope'):
        b.bx(env, 0, 0, -0.026, 0.25, 0.005, 0.026); b.flat(M('envstripe', '#3a2a7a', 0.6), 0.125, 0.006, 0, 0.25, 0.012, None)
with b.group('cell'):
    nk = M('nokia', '#1c2430', 0.35)
    b.rbox(nk, 0, 0.011, 0, 0.048, 0.022, 0.13, 0.009, 2)
    b.box(P['black'], 0, 0.0222, -0.025, 0.038, 0.001, 0.034)
    b.flat(E('lcd', '#80e070', 1.5), 0, 0.023, -0.025, 0.032, 0.026, None)
    for k in range(3): b.box(P['black'], 0, 0.0222, -0.052 + k * 0.003, 0.014, 0.001, 0.0015)
    b.box(P['chrome'], 0, 0.023, 0.0, 0.016, 0.003, 0.006)
    for i in range(3):
        for j in range(4): b.box(P['grey'], (i - 1) * 0.012, 0.023, 0.012 + j * 0.011, 0.009, 0.003, 0.007)
    with b.at(0.014, 0.011, -0.064, rx=-PI / 2): b.cyl(P['black'], 0, 0, 0, 0.005, 0.02, 8)
with b.group('window'):
    b.box(dark, 0, 0.01, 0, 1.2, 0.02, 0.06)
    with b.group('leafW', (-0.6, 0, 0), parent='window'):
        b.frame(dark, 1.08, 1.58, 0.06, 0.05, 0.6, 0.06, -0.025, bev=0); b.bx(glass, 0.06, 0.06, -0.005, 1.14, 1.64, 0.005); b.box(P['chrome'], 1.15, 0.8, 0.05, 0.02, 0.12, 0.04)
with b.group('officedoor'):
    b.box(L('wood_dark'), 0, 2.31, 0, 1.4, 0.02, 0.2)
    with b.group('leafO', (-0.7, 0, 0), parent='officedoor'): pr.door_leaf(b, L('wood_dark'), P['chrome'], 1.4, 2.3, panels=False)


def gantry(w, d, h, truss=False):
    al = L('metal_brushed')
    b.bx(L('metal_diamond'), -w / 2, -0.08, -d / 2, w / 2, 0, d / 2)
    for z in (-d / 2, d / 2):
        for y in (0.5, 1.05): b.rod(al, (-w / 2, y, z), (w / 2, y, z), 0.02, 5)
        n = int(w)
        for i in range(n + 1): b.rod(al, (-w / 2 + i * w / n, 0, z), (-w / 2 + i * w / n, 1.05, z), 0.02, 5)
        b.bx(al, -w / 2, 0, z - 0.01, w / 2, 0.12, z + 0.01)
    for s in (-1, 1):
        x = s * w / 2
        for z in (-d / 2, d / 2): b.rod(al, (x, 0, z), (x, h, 0), 0.025, 5)
        b.rod(al, (x, 1.05, -d / 2), (x, 1.05, d / 2), 0.02, 5)
        b.on(M('hoist', '#b08a20', 0.5), x - s * 0.1, h - 0.5, 0, 0.25, 0.4, 0.3)
        for o in (-0.05, 0.05): b.rod(dark, (x + o, h, 0), (x + o, 45, 0), 0.012, 3)
    if truss:
        for z in (-d / 2, d / 2):
            b.rod(al, (-w / 2, -0.5, z), (w / 2, -0.5, z), 0.03, 5)
            for i in range(8): b.rod(al, (-w / 2 + i * w / 8, -0.5 if i % 2 else -0.08, z), (-w / 2 + (i + 1) * w / 8, -0.08 if i % 2 else -0.5, z), 0.02, 4)
        # lattice mast running down the facade
        yel = M('hoist', '#b08a20', 0.5); mx, mz, e = -w / 2 - 0.5, 0.2, 0.35
        C4 = [(mx - e, mz - e), (mx + e, mz - e), (mx + e, mz + e), (mx - e, mz + e)]
        for x, z in C4: b.rod(yel, (x, -60, z), (x, 30, z), 0.04, 4)
        for j in range(-20, 30):
            for k in range(4):
                (xa, za), (xb, zb) = C4[k], C4[(k + 1) % 4]
                b.rod(yel, (xa, j, za), (xb, j + 1, zb), 0.02, 3); b.rod(yel, (xa, j, za), (xb, j, zb), 0.02, 3)
        for y in (-8, 6): b.rod(yel, (mx, y, mz), (mx, y, -1.6), 0.05, 4)
    b.cyl(M('bucket', '#a03020', 0.5), 0.3, 0, -0.1, 0.13, 0.3, 10, 0.16)


with b.group('gondola'): gantry(4, 0.9, 2.2)
with b.group('scaffold'): gantry(4, 1.4, 2.8, True)
b.export('office')
