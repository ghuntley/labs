"""Interrogation room, the wall of monitors and the tracking bug."""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import props as pr

LY = layout('interrogation')['default']['layout']
b = B(88); P = pr.pal()
R, H = 2.6, 3.0
pan, seam = M('panelgreen', '#8fa58c', 0.6), M('seam', '#3c4a3c', 0.8)
flr = L('terrazzo', 'intfloor', tint='#b4bcae', rough=0.5)
W = b.room(seam, -R, -R, R, R, H, {'e': [(1.2, 1.1, 0, 2.2)]}, floor=flr, ceil=M('intceil', '#9aa898', 0.8))
# large wall panels with fine seams
for k in 'nesw':
    with b.side(W, k):
        for i in range(4):
            x0 = i * 1.3
            for (y0, y1) in ((0.06, 1.5), (1.5, 2.98)):
                if k == 'e' and x0 + 1.3 > 3.25 and x0 < 4.35:
                    for a, c in ((x0, 3.25), (4.35, x0 + 1.3)):
                        if c - a > 0.02: b.bx(pan, a + 0.004, y0 + 0.004, 0, c - 0.004, y1 - 0.004, 0.012, 0.004)
                    if y1 > 2.2: b.bx(pan, max(x0, 3.25), 2.2, 0, min(x0 + 1.3, 4.35), y1, 0.012)
                    continue
                b.bx(pan, x0 + 0.004, y0 + 0.004, 0, x0 + 1.296, y1 - 0.004, 0.012, 0.004)
        if k != 'e': b.bx(seam, 0, 0, 0, 5.2, 0.06, 0.02)
with b.side(W, 'e', 1.2): b.frame(P['steel'], 1.1, 2.2, 0.04, 0.025, bottom=False, bev=0)
# light panel in the ceiling
b.bx(P['steel'], -1.3, H - 0.04, -0.9, 1.3, H, 0.9); b.flat(E('toplight', '#f0fff0', 2.5), 0, H - 0.045, 0, 2.5, 1.7, None, down=True)
for i in range(1, 5): b.box(P['steel'], -1.25 + i * 0.5, H - 0.05, 0, 0.02, 0.01, 1.7)
for i in range(1, 3): b.box(P['steel'], 0, H - 0.05, -0.85 + i * 0.566, 2.5, 0.01, 0.02)
# vent and camera
with b.side(W, 'n', 1.9):
    b.box(P['steel'], 0, 2.6, 0.02, 0.5, 0.25, 0.02)
    for i in range(6): b.box(seam, 0, 2.5 + i * 0.04, 0.032, 0.44, 0.015, 0.005)
with b.at(2.5, 2.85, -2.5, -PI / 4, rx=0.5):
    b.box(P['white'], 0, 0, 0, 0.1, 0.1, 0.22, 0.01)
    with b.at(0, 0, 0.11, rx=PI / 2): b.cyl(P['black'], 0, 0, 0, 0.035, 0.04, 10)
# corridor outside
b.room(M('hallwall', '#5c6a5c', 0.7), 2.8, 0.2, 5, 2.2, H, skip='w', floor=flr, ceil=seam)
b.flat(E('toplight', '#f0fff0', 2.5), 4, H - 0.01, 1.2, 1.0, 0.3, None, down=True)
# brushed steel table
st = L('metal_brushed')
b.bx(st, -0.95, 0.72, -0.48, 0.95, 0.76, 0.48, 0.008)
b.bx(st, -0.9, 0.66, -0.43, 0.9, 0.72, 0.43)
for sx in (-1, 1):
    for sz in (-1, 1): b.bx(st, sx * 0.86 - 0.025, 0, sz * 0.4 - 0.025, sx * 0.86 + 0.025, 0.7, sz * 0.4 + 0.025, 0.005)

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
    seatm = M('chairwhite', '#b8bcb0', 0.4)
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
    cov = M('binder', '#1c462c', 0.45); pg = M('pages', '#d4d4c4', 0.9)
    b.bx(cov, -0.14, 0, -0.16, 0.14, 0.008, 0.16); b.bx(cov, -0.15, 0, -0.16, -0.14, 0.09, 0.16)
    b.bx(pg, -0.12, 0.008, -0.15, 0.13, 0.08, 0.15)
    for k in range(5): b.box([P['red'], P['blue'], M('taby', '#c8b040', 0.6)][k % 3], 0.14, 0.015 + k * 0.013, -0.12 + k * 0.06, 0.02, 0.002, 0.04)
    for z in (-0.1, 0, 0.1): b.tube(P['chrome'], [(-0.11 + 0.035 * math.cos(a / 8 * 2 * PI), 0.045 + 0.035 * math.sin(a / 8 * 2 * PI), z) for a in range(9)], 0.003, 5)
    b.flat(PAPER(), 0.01, 0.0805, 0, 0.22, 0.28, cell(6))
    b.flat(PAPER(), 0.05, 0.081, -0.07, 0.08, 0.1, cell(14))
    with b.group('dossier_lid', (-0.145, 0.082, 0), parent='dossier'):
        b.bx(cov, 0.005, 0, -0.16, 0.285, 0.008, 0.16); b.flat(M('dossiercover', tex=tex('dossier'), rough=0.5), 0.145, 0.0085, 0, 0.27, 0.31)
        b.flat(PAPER(), 0.15, -0.0005, 0, 0.22, 0.28, cell(7), down=True)
with b.group('case'):
    b.rbox(P['black'], 0, 0.02, 0, 0.1, 0.04, 0.2, 0.01, 2); b.bx(M('foam', '#303030', 1), -0.04, 0.04, -0.09, 0.04, 0.042, 0.09)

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
