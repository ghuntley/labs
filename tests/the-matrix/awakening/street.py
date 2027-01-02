"""Downtown street with three hero frontages on the south side (z = 10)."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import props as pr
from city import *


def common():
    b = B(3); C = cm(); P = pr.pal()
    with b.at(0, -0.12, 0, PI / 2): roadway(b, C, 260, 6, 4.2)
    # north side faces +Z; south side faces -Z
    row(b, C, -45, 0, -10.2, 0, 90, (5, 9), detail=1, lit=0.14)
    row(b, C, 45, 0, 10.2, PI, 33, (5, 9), detail=1); row(b, C, -12, 0, 10.2, PI, 33, (5, 9), detail=1)
    far_row(b, -125, -10.2, 0, 80); far_row(b, 45, -10.2, 0, 80); far_row(b, 125, 10.2, PI, 80); far_row(b, -45, 10.2, PI, 80)
    for s in (-1, 1): far_row(b, s * 125, s * 40, -s * PI / 2, 80, (30, 70))
    for x in (-36, -18, 18, 36):
        with b.at(x, 0, 6.4, PI): pr.street_lamp(b, P)
        with b.at(x + 9, 0, -6.4): pr.street_lamp(b, P)
    with b.at(-14, 0, 6.7): pr.hydrant(b, M('hydrant', '#6a1c14', 0.5))
    with b.at(13, 0, 6.8): pr.bin_(b, C['iron'])
    with b.at(-24, 0, -9.3): pr.dumpster(b, M('dump', '#24382c', 0.6), P)
    for i in range(5):
        with b.at(-22 + b.rnd(-0.5, 1.5), 0, -9.4 + b.rnd(-0.3, 0.3)): pr.trash_bag(b, P, b.rnd(0.25, 0.35))
    for x in (-8, 9, 26):
        b.rod(C['iron'], (x, 0, 6.5), (x, 2.6, 6.5), 0.03); b.panel(SIGNS(), x, 2.5, 6.46, 0.8, 0.2, sign_uv('noparking'), PI)
    # street clutter
    for x in (-30, -5, 22, 40):
        with b.at(x, 0, -6.5): b.cyl(C['iron'], 0, 0, 0, 0.03, 1.1, 6); b.rbox(C['iron'], 0, 1.2, 0, 0.16, 0.26, 0.12, 0.04, 1)
    with b.at(-17, 0, 9.6): b.rbox(M('mailbox', '#1c2c50', 0.5), 0, 0.8, 0, 0.55, 0.9, 0.55, 0.12, 2); b.on(C['iron'], 0, 0, 0, 0.4, 0.4, 0.4)
    for x, c in ((-19, '#7a1a14'), (-19.6, '#a08020'), (15.5, '#1c4a2c')):
        with b.at(x, 0, 6.9, PI): b.on(M('news' + c, c, 0.5), 0, 0.35, 0, 0.48, 0.7, 0.42, 0.02); b.on(C['iron'], 0, 0, 0, 0.2, 0.35, 0.2); b.panel(PAPER(), 0, 0.8, 0.215, 0.36, 0.3, cell(1))
    for i in range(14):
        x = b.rnd(-40, 40); z = b.r.choice((-1, 1)) * b.rnd(5.4, 9.8)
        if abs(x) < 6: continue
        b.flat(PAPER(), x, 0.01 if abs(z) > 6 else -0.11, z, 0.25, 0.32, cell(b.r.randrange(8)), b.rnd(0, 6))
    for x in (-12, 16, 30): b.cyl(C['iron'], x, -0.12, b.rnd(-3, 3), 0.4, 0.012, 14)
    for x in (-28, 8, 34): b.box(C['iron'], x, -0.115, 5.8, 0.9, 0.012, 0.35)
    b.export('street')


def heart():
    """Heart O' the City Hotel. Local frame: x 0..24, outward +Z."""
    b = B(4); C = cm(); P = pr.pal()
    cream = L('brick_painted', 'cream', tint='#d8ccaa'); green = L('tile_green'); red = L('tile_white', 'oxblood', tint='#6a1a18')
    with b.at(12, 0, 10, PI):
        H = facade(b, C, 24, 8, cream, base=4.6, bay=3, lit=0.12, detail=2, shops=False, fire=False, style=0)
        with b.at(0, 0, 0.2): fire_escape(b, C['iron'], 20, 4.6, 6)
        # ground storey cladding
        for a, c in ((0, 10.6), (13.4, 24)):
            b.bx(red, a, 0, 0, c, 1.1, 0.08); b.bx(green, a, 1.1, 0, c, 1.5, 0.1); b.bx(cream, a, 1.5, 0, c, 4.5, 0.06)
            b.bx(green, a, 4.1, 0, c, 4.4, 0.12)
        # entrance recess
        b.bx(C['dstone'], 10.6, 3.0, -0.0, 13.4, 4.5, 0.1)
        for s in (10.6, 13.4): b.bx(green, s - 0.2, 0, 0, s + 0.2, 3.1, 0.3, 0.02)
        b.bx(C['iron'], 10.4, 3.0, 0, 13.6, 3.3, 1.6, 0.02); b.flat(E('canopy', '#ffe0b0', 2), 12, 2.99, 0.8, 2.6, 1.2, None, down=True)
        b.panel(M('scr_lobby', emit='tex', k=0.9, tex=tex('windows')), 12, 1.5, 0.02, 2.4, 3.0, cell(1, 4, 2, 0.02))
        for k in (-1, 1):
            with b.at(12 + (k - 1) * 0.6 + 0.0, 0, 0.08): pr.door_leaf(b, C['iron'], L('brass'), 1.2, 2.6, 0.06, glass=L('glass'))
        b.text(M('redpaint', '#a01818', 0.5), 'HOTEL', 12, 1.7, 0.13, 0.32, 0.005)
        # breeze-block lattice
        for lx, ly, nx, ny in ((17.8, 1.6, 6, 6), (8.6, 5.4, 4, 20)):
            z0 = 0.06 if ly < 4 else 0.2
            b.panel(E('lattice', '#58b8b0', 0.22), lx, ly + ny * 0.2, z0 + 0.01, nx * 0.4, ny * 0.4, None)
            for i in range(nx + 1): b.box(cream, lx - nx * 0.2 + i * 0.4, ly + ny * 0.2, z0 + 0.1, 0.06, ny * 0.4, 0.18)
            for j in range(ny + 1): b.box(cream, lx, ly + j * 0.4, z0 + 0.1, nx * 0.4, 0.06, 0.18)
            for i in range(nx):
                for j in range(ny):
                    cx, cy = lx - nx * 0.2 + 0.2 + i * 0.4, ly + 0.2 + j * 0.4
                    for k in range(4):
                        with b.at(cx, cy, z0 + 0.1, rz=k * PI / 2): b.slab(cream, [(0.17, 0.17), (0.02, 0.17), (0.1, 0.13), (0.13, 0.1), (0.17, 0.02)], -0.07, 0.07, caps=True)
        # neon board (world x = -3.4 -> local 15.4)
        b.box(M('signback', '#0b1212', 0.5), 15.4, 3.3, 0.14, 2.0, 1.6, 0.16, 0.02)
        b.panel(M('scr_neon', emit='tex', k=4, tex=tex('neon')), 15.4, 3.3, 0.225, 1.9, 1.42)
        # blade sign (world x = 5 -> local 7)
        with b.at(7, 0, 0):
            b.bx(C['iron'], -0.15, 5.0, 0.5, 0.15, 13.4, 2.3, 0.03)
            bl = M('scr_blade', emit='tex', k=1.3, tex=tex('blade'))
            for s in (-1, 1):
                b.panel(bl, s * 0.155, 9.2, 1.4, 1.6, 8.0, yaw=s * PI / 2)
                for z in (0.55, 2.25):
                    for i in range(27): b.ball(E('marquee', '#ffd890', 5), s * 0.17, 5.3 + i * 0.3, z, 0.035, 4)
                for i in range(1, 5): b.box(C['iron'], s * 0.165, 5.2 + i * 1.6, 1.4, 0.03, 0.05, 1.7)
                for i in range(5):
                    b.rod(C['iron'], (s * 0.15, 6.6 + i * 1.6, 2.2), (s * 0.6, 6.7 + i * 1.6, 2.0), 0.015); b.ball(E('marquee', '#ffd890', 5), s * 0.6, 6.62 + i * 1.6, 2.0, 0.07, 6)
            for y in (6, 9, 12.5): b.rod(C['iron'], (0, y, 0), (0, y, 0.6), 0.05)
        for x in (3.2, 7.6, 21.4):
            b.panel(M('scr_lobby2', emit='tex', k=0.5, tex=tex('windows')), x, 2.75, 0.08, 2.8, 1.9, cell(3 if x < 5 else 5, 4, 2, 0.02)); b.frame(cream, 2.8, 1.9, 0.1, 0.14, x, 1.8, 0.05)
            for i in range(1, 5): b.box(cream, x - 1.4 + i * 0.56, 2.75, 0.13, 0.05, 1.9, 0.05)
            for j in range(1, 3): b.box(cream, x, 1.8 + j * 0.63, 0.13, 2.8, 0.05, 0.05)
            b.bx(C['stone'], x - 1.6, 1.6, 0, x + 1.6, 1.72, 0.25, 0.02)
        for x in (10.0, 14.0):
            b.box(C['iron'], x, 2.5, 0.15, 0.12, 0.3, 0.2); b.ball(E('marquee', '#ffd890', 5), x, 2.75, 0.3, 0.13, 10)
    b.export('street_heart')


def corp():
    b = B(6); C = cm(); P = pr.pal()
    dark = L('concrete_dark', 'corp', tint='#55595c'); gl = L('facade_glass')
    with b.at(12, 0, 10, PI):
        b.bx(gl, 0, 6, -30, 24, 160, -1, skip='y')
        for i in range(13): b.bx(dark, i * 2 - 0.15, 6, -1.2, i * 2 + 0.15, 160, -0.6)
        b.bx(dark, 0, 5, -3, 24, 6.2, 1.5, 0.03)
        b.panel(SIGNS(), 12, 5.6, 1.52, 4.4, 1.1, sign_uv('metacortex'))
        b.bx(dark, 0, 0, -6, 24, 5, -3)
        b.panel(E('corplobby', '#b8d0c8', 0.35), 12, 2.5, -2.95, 22, 5, None)
        b.bx(L('marble_dark'), 14.5, 0, -2.6, 19, 1.1, -1.9, 0.02); b.bx(L('marble'), 14.4, 1.1, -2.7, 19.1, 1.16, -1.8)
        for x in (4, 8, 20): b.bx(L('granite'), x - 0.4, 0, -2.9, x + 0.4, 5, -2.2, 0.03)
        for x in range(2, 24, 3): b.box(E('corplamp', '#e8fff8', 3), x, 4.9, -1.6, 1.6, 0.05, 0.3)
        b.flat(dark, 12, 4.98, -1.5, 24, 3, None, down=True)
        for x in (4, 20):
            b.on(dark, x, 0, 0.9, 2.2, 0.6, 0.8, 0.03)
            for i in range(5): b.ball(L('foliage'), x - 0.8 + i * 0.4, 0.8, 0.9, 0.32, 8, 0.8)
        for x in (9, 15): b.cyl(L('chrome'), x, 0, 2.6, 0.1, 0.9, 10)
        b.panel(L('glass'), 12, 2.5, -0.5, 24, 5, None)
        for i in range(13): b.bx(C['iron'], i * 2 - 0.05, 0, -0.56, i * 2 + 0.05, 5, -0.44)
        for x in (1, 7, 17, 23): b.bx(dark, x - 0.5, 0, -0.5, x + 0.5, 5, 0.5, 0.03)
        b.lathe(L('metal_brushed'), [(1.6, 0), (1.6, 0.05)], 12, 0, -0.5, 20); b.cyl(dark, 12, 2.8, -0.5, 1.7, 0.4, 20)
        for a in range(4):
            with b.at(12, 0, -0.5, a * PI / 2 + 0.4): b.bx(L('glass'), 0, 0, -0.01, 1.5, 2.8, 0.01); b.bx(C['iron'], 1.45, 0, -0.03, 1.52, 2.8, 0.03)
        b.quad(L('stone_tile'), (0, 0.01, -0.0), (24, 0.01, 0), (24, 0.01, -3), (0, 0.01, -3))
    b.export('street_corp')


def laf():
    b = B(8); C = cm(); P = pr.pal()
    with b.at(12, 0, 10, PI):
        facade(b, C, 24, 13, L('brick_dark', 'laf', tint='#4a3a34'), base=5, bay=3, lit=0.05, detail=2, shops=False, trim=L('concrete', 'stone2', tint='#8a8272'), style=1)
        for f in (2, 6, 10):
            with b.at(0, 0, 0.36): cornice(b, C['stone'], 24, 5 + f * 3.4, 0.8, False)
        for x in (0.6, 23.4):
            for i in range(40): b.box(C['stone'], x, 5.5 + i * 1.05, 0.3, 1.2 if i % 2 else 0.8, 0.5, 0.3)
        b.bx(C['dstone'], 0, 0, 0, 24, 5, 0.2)
        for x in (4, 8, 16, 20):
            b.panel(C['win'], x, 2.4, 0.22, 2.2, 3.2, None); b.frame(C['stone'], 2.2, 3.2, 0.25, 0.35, x, 0.8, 0.1)
        b.panel(M('scr_lobby', emit='tex', k=0.7, tex=tex('windows')), 12, 1.8, 0.22, 3, 3.6, cell(4, 4, 2, 0.02)); b.frame(C['stone'], 3, 3.6, 0.35, 0.5, 12, 0, 0.1, bottom=False)
        for k in (-0.75, 0, 0.75): b.box(L('brass'), 12 + k, 1.8, 0.26, 0.08, 3.6, 0.08)
        # marquee
        b.bx(C['iron'], 8, 4.0, 0, 16, 5.4, 3.2, 0.04)
        b.panel(SIGNS(1.2), 12, 4.7, 3.22, 5.2, 1.3, sign_uv('lafayette'))
        for s, x in ((-1, 7.98), (1, 16.02)): b.panel(SIGNS(1.2), x, 4.7, 1.6, 3.0, 0.75, sign_uv('lafayette'), s * PI / 2)
        bulb = E('marquee', '#ffd890', 5)
        for i in range(10):
            for j in range(4): b.ball(bulb, 8.5 + i * 0.78, 3.97, 0.5 + j * 0.75, 0.06, 4)
        for s in (8.5, 15.5): b.rod(C['iron'], (s, 5.4, 3), (s, 8, 0), 0.03)
    b.export('street_laf')


common(); heart(); corp(); laf()
