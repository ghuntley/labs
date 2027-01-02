"""Interrogation room, the wall of monitors and the tracking bug."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import props as pr
import clutter as cl

LY = layout('interrogation')['default']['layout']
b = B(88, micro=0.004, least=0.04, near=[(-3, -1, -6, 3, 4, 3)]); P = pr.pal()
R, H = 2.6, 3.0
pan, seam = L('paint', 'intpanel', tint='#c4d2b8', rough=0.5, grime=0.03, macro=0.08, bump=0.3), M('seam', '#5c6a58', 0.8)
flr = L('linoleum', 'intfloor', tint='#b4bcaa', rough=0.4, grime=0.08)
DX = 1.2
MX, MY, MZ = LY['mirror']; MW, MH = LY['mirrorSize']
W = b.room(seam, -R, -R, R, R, H, {'n': [(DX, 1.1, 0, 2.2)]}, floor=flr, ceil=L('paint', 'intceil', tint='#b8c4b0', grime=0.03))
# large wall panels with fine seams, cut around the door and the mirror
holes = {'n': [(DX + R - 0.55, DX + R + 0.55, 0, 2.2)], 'w': [(R - MZ - MW / 2, R - MZ + MW / 2, MY - MH / 2, MY + MH / 2)]}


def cut(rects, hole):
    hx0, hx1, hy0, hy1 = hole; out = []
    for (x0, x1, y0, y1) in rects:
        if hx1 <= x0 or hx0 >= x1 or hy1 <= y0 or hy0 >= y1: out.append((x0, x1, y0, y1)); continue
        if hx0 > x0: out.append((x0, hx0, y0, y1))
        if hx1 < x1: out.append((hx1, x1, y0, y1))
        a, c = max(x0, hx0), min(x1, hx1)
        if hy0 > y0: out.append((a, c, y0, hy0))
        if hy1 < y1: out.append((a, c, hy1, y1))
    return out


for k in 'nesw':
    with b.side(W, k):
        rects = [(i * 1.04, i * 1.04 + 1.04, y0, y1) for i in range(5) for (y0, y1) in ((0.08, 1.5), (1.5, 2.98))]
        rects.append((0, 5.2, 0, 0.08))
        for h in holes.get(k, []): rects = cut(rects, h)
        for (x0, x1, y0, y1) in rects:
            if x1 - x0 < 0.02 or y1 - y0 < 0.02: continue
            if y1 <= 0.08: b.bx(seam, x0, y0, 0, x1, y1, 0.018); continue
            b.bx(pan, x0 + 0.003, y0 + 0.003, 0, x1 - 0.003, y1 - 0.003, 0.014, 0.004)
with b.side(W, 'n', DX):
    b.frame(P['steel'], 1.1, 2.2, 0.05, 0.03, bottom=False, bev=0)
    for y in (0.3, 1.1, 1.9): b.cyl(P['chrome'], -0.55, y, 0.03, 0.012, 0.1, 8)
# one-way mirror in a steel frame
with b.side(W, 'w', MZ, MY - MH / 2):
    b.frame(P['steel'], MW, MH, 0.05, 0.04, bev=0.008)
    b.panel(L('mirror', 'oneway', color='#56625a'), 0, MH / 2, 0.012, MW, MH)
    b.bx(P['steel'], -MW / 2 - 0.05, -0.07, 0, MW / 2 + 0.05, -0.05, 0.09)
# recessed light box over the table
b.bx(P['steel'], -0.95, H - 0.05, -0.7, 0.95, H, 0.7)
b.flat(E('toplight', '#f0fff0', 3.0), 0, H - 0.052, 0, 1.8, 1.3, None, down=True)
for i in range(1, 12): b.box(P['steel'], -0.9 + i * 0.15, H - 0.07, 0, 0.008, 0.04, 1.3)
for i in range(1, 9): b.box(P['steel'], 0, H - 0.07, -0.65 + i * 0.144, 1.8, 0.04, 0.008)
# vent, intercom and camera
with b.side(W, 'e', -1.6):
    b.box(P['steel'], 0, 2.6, 0.02, 0.6, 0.28, 0.02)
    for i in range(7): b.box(seam, 0, 2.49 + i * 0.037, 0.032, 0.54, 0.016, 0.005)
    b.box(P['steel'], 0.2, 1.35, 0.02, 0.14, 0.2, 0.015)
    for i in range(5): b.box(seam, 0.2, 1.36 + i * 0.014, 0.029, 0.09, 0.006, 0.004)
    b.box(E('led_r', '#ff3010', 3), 0.2, 1.29, 0.03, 0.015, 0.015, 0.006)
with b.side(W, 's', 1.9):
    b.box(P['steel'], 0, 0.35, 0.02, 0.08, 0.12, 0.012)
cx_, cy_, cz_ = LY['cam']
with b.at(-2.5, 2.88, 2.5, 3 * PI / 4, rx=0.6):
    b.box(P['white'], 0, 0, -0.12, 0.09, 0.09, 0.2, 0.01)
    with b.at(0, 0, -0.02, rx=PI / 2): b.cyl(P['black'], 0, 0, 0, 0.03, 0.03, 10)
# corridor outside
b.room(L('paint', 'intceil', tint='#b8c4b0', grime=0.03), 0.2, -5.2, 2.2, -2.8, H, skip='s', floor=flr, ceil=pan)
b.flat(E('toplight', '#f0fff0', 3.0), 1.2, H - 0.01, -4.0, 0.3, 1.0, None, down=True)
# brushed steel table with a rolled edge
st = L('metal_brushed', 'inttable', rough=0.45, tint='#9aa29c')
b.rbox(st, 0, 0.742, 0, 2.0, 0.036, 1.0, 0.012, 2)
b.bx(st, -0.95, 0.66, -0.45, 0.95, 0.725, 0.45)
for sx in (-1, 1):
    for sz in (-1, 1): b.bx(st, sx * 0.91 - 0.025, 0, sz * 0.41 - 0.025, sx * 0.91 + 0.025, 0.7, sz * 0.41 + 0.025, 0.005)
b.bx(st, -0.91, 0.16, -0.015, 0.91, 0.19, 0.015)
for sx in (-1, 1): b.bx(st, sx * 0.91 - 0.015, 0.16, -0.41, sx * 0.91 + 0.015, 0.19, 0.41)

# A sterile room: joints in the floor and ceiling, fixings, and only the faintest scuffs.
joint = M('joint', '#8c9484', 0.8)
for i in range(1, 5):
    t = -R + i * 1.04
    b.flat(joint, t, 0.0015, 0, 0.006, 2 * R, None); b.flat(joint, 0, 0.0015, t, 2 * R, 0.006, None)
    b.flat(seam, t, H - 0.002, 0, 0.008, 2 * R, None, down=True); b.flat(seam, 0, H - 0.002, t, 2 * R, 0.008, None, down=True)
for k in 'nesw':
    with b.side(W, k):
        if k == 'n': b.bx(P['steel'], 0, 0.08, 0, DX + R - 0.6, 0.09, 0.022); b.bx(P['steel'], DX + R + 0.6, 0.08, 0, 2 * R, 0.09, 0.022)
        else: b.bx(P['steel'], 0, 0.08, 0, 2 * R, 0.09, 0.022)
        b.bx(P['steel'], 0, H - 0.02, 0, 2 * R, H, 0.02)
for sx in (-1, 1):
    for sz in (-1, 1): b.bx(st, sx * 0.91 - 0.06, 0, sz * 0.41 - 0.06, sx * 0.91 + 0.06, 0.012, sz * 0.41 + 0.06)
DECALS(0.35)
floor_decal(b, 'skid', 0.1, 0.003, 1.0, 0.7, 0.9, 0.2); floor_decal(b, 'dirt', 1.2, 0.003, -2.1, 1.0); floor_decal(b, 'skid', -0.1, 0.003, -1.0, 0.6, 0.8, 2.9)
with b.side(W, 'n', DX): decal(b, 'dirt', -0.8, 1.2, 0.016, 0.35, 0.5)
with b.side(W, 'e', -1.6): decal(b, 'drip', 0, 2.2, 0.016, 0.6, 0.5)
with b.side(W, 's', -0.5): decal(b, 'dirt', 0, 0.4, 0.016, 1.2, 0.5)
with b.extra(2), b.plain():
    C = cl.pal()
    for k in 'nesw':
        with b.side(W, k):
            pts = []
            for i in range(5):
                for (y0, y1) in ((0.08, 1.5), (1.5, 2.98)):
                    for (px, py) in ((i * 1.04 + 0.05, y0 + 0.05), (i * 1.04 + 0.99, y1 - 0.05)):
                        if not any(a - 0.08 < px < c + 0.08 and lo - 0.1 < py < hi + 0.08 for a, c, lo, hi in holes.get(k, [])): pts.append((px, py, 0.014))
            cl.bolts(b, C['tin'], pts, 0.008)
    with b.side(W, 'n', 0.3): cl.switch(b, C['white'], 0)
    with b.side(W, 's', -1.9): cl.vent(b, C['white'], C['grey'], 0, 0.4, 0.5, 0.25)
    with b.side(W, 'e', 1.5): cl.conduit(b, C['pale'], [(0, 0.1, 0.03), (0, 2.98, 0.03)], 0.012); cl.junction(b, C['pale'], 0, 1.4, 0.16, 0.2, 0.06)
    b.cyl(C['white'], 1.8, H - 0.04, -1.6, 0.06, 0.04, 10); b.cyl(C['tin'], -1.8, H - 0.05, -1.6, 0.015, 0.05, 6); b.cyl(C['tin'], -1.8, H - 0.055, -1.6, 0.03, 0.005, 8)
    S = cl.Scatter(b, 'interrogation', 88)
    S.put('wastebin', 2.35, 0, 2.35); S.put('extinguisher', 0.35, 0, -5.0)
    with b.at(2.2, H, -5.19): cl.vent(b, C['white'], C['grey'], -1.0, -0.5, 0.5, 0.25)

# ---------------------------------------------------------------- monitor wall
cx, cy, cz = LY['cctv']
bez = M('bezel', '#0b0d0d', 0.35, 0.2)
b.bx(M('void', '#020303', 1), cx - 8, -4, cz - 1, cx + 8, 8, cz - 0.5)
for i in range(-6, 7):
    for j in range(-4, 5):
        x, y = cx + i * 0.72, cy + j * 0.58
        with b.at(x, y, cz):
            # rounded bezel ring
            def rr(w, h, r, z, n=4):
                pts = []
                for (sx, sy, a0) in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
                    for k in range(n + 1):
                        a = math.radians(a0 + 90 * k / n); pts.append((sx * (w - r) + r * math.cos(a), sy * (h - r) + r * math.sin(a), z))
                return pts
            b.loft(bez, [rr(0.36, 0.29, 0.03, -0.5), rr(0.36, 0.29, 0.03, 0.0), rr(0.345, 0.275, 0.04, 0.03), rr(0.29, 0.225, 0.07, 0.035), rr(0.27, 0.205, 0.07, 0.0)], caps=False)
            if abs(i) <= 1 and abs(j) <= 1: b.box(E('led_g', '#30ff60', 4), 0.3, -0.255, 0.035, 0.012, 0.008, 0.005)

# ---------------------------------------------------------------- props
with b.group('chair'):
    seatm = L('plastic', 'intchair', tint='#b8bcb0', rough=0.4, grime=0.02)
    b.rbox(seatm, 0, 0.43, 0, 0.44, 0.04, 0.42, 0.015, 2)
    for sx in (-1, 1):
        b.tube(P['chrome'], [(sx * 0.2, 0, 0.2), (sx * 0.2, 0.41, 0.19), (sx * 0.2, 0.41, -0.19), (sx * 0.2, 0.85, -0.25)], 0.013, 8)
        b.rod(P['chrome'], (sx * 0.2, 0.41, -0.19), (sx * 0.2, 0, -0.23), 0.013, 8)
    with b.at(0, 0.74, -0.235, rx=-0.12): b.rbox(seatm, 0, 0, 0, 0.42, 0.24, 0.03, 0.012, 2)
with b.group('door'):
    b.box(P['steel'], 0, 2.21, 0, 1.1, 0.02, 0.2)
    with b.group('leafD', (-0.55, 0, 0), parent='door'):
        b.bx(pan, 0, 0, -0.025, 1.1, 2.2, 0.025, 0.005)
        for s in (-1, 1): b.box(P['steel'], 1.0, 1.05, s * 0.03, 0.08, 0.3, 0.01); b.box(P['chrome'], 0.95, 1.05, s * 0.07, 0.13, 0.025, 0.025); b.box(P['chrome'], 1.0, 1.05, s * 0.05, 0.025, 0.025, 0.05)
with b.group('dossier'):
    cov = L('leather_black', 'binder', tint='#1c462c', rough=0.45); pg = M('pages', '#d4d4c4', 0.9)
    b.bx(cov, -0.14, 0, -0.16, 0.14, 0.008, 0.16); b.bx(cov, -0.15, 0, -0.16, -0.14, 0.09, 0.16)
    b.bx(pg, -0.12, 0.008, -0.15, 0.13, 0.08, 0.15)
    for k in range(5): b.box([P['red'], P['blue'], M('taby', '#c8b040', 0.6)][k % 3], 0.14, 0.015 + k * 0.013, -0.12 + k * 0.06, 0.02, 0.002, 0.04)
    for z in (-0.1, 0, 0.1): b.tube(P['chrome'], [(-0.11 + 0.035 * math.cos(a / 8 * 2 * PI), 0.045 + 0.035 * math.sin(a / 8 * 2 * PI), z) for a in range(9)], 0.003, 5)
    b.flat(PAPER(), 0.01, 0.0805, 0, 0.22, 0.28, cell(6))
    with b.group('dossier_lid', (-0.145, 0.082, 0), parent='dossier'):
        b.bx(cov, 0.005, 0, -0.16, 0.285, 0.008, 0.16); b.flat(SURF('dossiercover', 'dossier'), 0.145, 0.0085, 0, 0.27, 0.31)
with b.group('case'):
    b.rbox(P['black'], 0, 0.02, 0, 0.1, 0.04, 0.2, 0.01, 2); b.bx(M('foam', '#303030', 1), -0.04, 0.04, -0.09, 0.04, 0.042, 0.09)
    with b.at(-0.05, 0.04, 0, rz=1.9): b.rbox(P['black'], 0.05, 0.008, 0, 0.1, 0.016, 0.2, 0.006, 1)

# ---------------------------------------------------------------- the bug. Head toward +Z, about 14 cm long.
shell, plate, core, dark = M('bugshell', '#6f7a72', 0.25, 0.8), M('bugplate', '#3a403c', 0.35, 0.9), E('bugcore', '#ff2a10', 4), M('bugdark', '#15171a', 0.4, 0.7)
glassy = M('bugglass', '#a8b8a8', 0.1, 0.3, alpha=0.45)


def seg(r, l, i):
    with b.at(0, 0, 0, rx=PI / 2, sc=(1.25, 1, 0.75)):
        b.lathe(shell if i % 2 else plate, [(r * 0.6, -l / 2), (r, -l * 0.2), (r * 0.95, l * 0.3), (r * 0.6, l / 2)], n=12, caps=True)
    b.box(dark, 0, r * 0.75, 0, r * 0.25, r * 0.3, l * 0.7)
    for s in (-1, 1): b.rod(plate, (s * r * 0.8, r * 0.3, 0), (s * r * 1.7, r * 0.9, -l * 0.6), 0.0012, 4, r2=0.0002)


with b.group('bug_head'):
    with b.at(0, 0, 0, rx=PI / 2, sc=(1.3, 1, 0.8)): b.lathe(shell, [(0.008, -0.012), (0.016, -0.004), (0.017, 0.008), (0.012, 0.02), (0.004, 0.028), (0.0005, 0.03)], n=16, caps=True)
    b.ball(glassy, 0, 0.008, 0.004, 0.013, 14, 0.7, 1.3); b.ball(core, 0, 0.009, 0.004, 0.006, 10, 0.8, 1.4)
    for s in (-1, 1):
        b.ball(core, s * 0.009, 0.004, 0.022, 0.0025, 8)
        b.tube(plate, [(s * 0.008, -0.004, 0.022), (s * 0.014, -0.006, 0.034), (s * 0.008, -0.008, 0.044), (s * 0.002, -0.008, 0.047)], 0.0025, 6, r2=0.0004)
        for k in range(3): b.rod(dark, (s * 0.016, 0, -0.006 + k * 0.008), (s * 0.026, 0.004, -0.01 + k * 0.008), 0.0015, 4, r2=0.0003)
for i in range(3):
    with b.group('bug_seg%d' % i): seg(0.012 - i * 0.003, 0.014, i)
with b.group('bug_sting'):
    b.tube(plate, [(0, 0, 0), (0, 0.006, -0.012), (0, 0.016, -0.018), (0, 0.026, -0.014)], 0.004, 8, r2=0.0004)
with b.group('bug_leg'):
    # extends along +X from the hip
    b.tube(plate, [(0, 0, 0), (0.014, 0.012, 0), (0.026, 0.01, 0), (0.036, -0.006, 0), (0.04, -0.02, 0)], 0.0016, 5, r2=0.0004)
    b.ball(shell, 0.014, 0.012, 0, 0.0024, 6)
b.export('interrogation')
