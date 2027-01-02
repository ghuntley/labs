# Hand-held equipment. Launchers point +z; blades run along +y; grip at the origin.
import math
import numpy as np
from kit import Model, spline

CFG = dict(size=1024, ao=0.12, bevel=0.004, scale=0.25, gap=0.5, margin=3)


def M(n, **k):
    return Model(n, **k)


def grip(m, mat='rubber'):
    m.box((0, -0.03, 0), (0.035, 0.12, 0.05), 0.01, r=(15, 0, 0), mat=mat)


def build():
    o = []
    m = M('launcher'); grip(m)
    m.cyl((0, 0.09, -0.3), (0, 0.09, 0.55), 0.05, n=14, mat='olive', bev=0.008)
    m.cyl((0, 0.09, 0.5), (0, 0.09, 0.6), 0.06, n=14, mat='gun', bev=0.008)
    m.cyl((0, 0.07, 0.08), (0, 0.07, 0.24), 0.1, n=12, mat='gun', bev=0.015)
    m.box((0, 0.06, -0.38), (0.05, 0.12, 0.22), 0.015, mat='dark'); m.box((0, 0.17, 0.1), (0.03, 0.05, 0.16), 0.008, mat='dark'); m.box((0, 0.175, 0.185), (0.02, 0.025, 0.01), mat='glowG')
    m.box((0, 0.0, 0.38), (0.035, 0.1, 0.04), 0.01, mat='rubber'); o.append(m)

    m = M('rocket'); grip(m)
    m.cyl((0, 0.14, -0.7), (0, 0.14, 0.8), 0.08, n=14, mat='grey', bev=0.01)
    for z in (-0.7, 0.75): m.cyl((0, 0.14, z), (0, 0.14, z + 0.1), 0.1, n=14, mat='dark', bev=0.01)
    for z in (-0.2, 0.1, 0.4): m.cyl((0, 0.14, z), (0, 0.14, z + 0.05), 0.09, n=14, mat='glowC' if z == 0.1 else 'gun')
    m.box((0.12, 0.16, 0.1), (0.06, 0.1, 0.25), 0.01, mat='dark'); o.append(m)

    m = M('rifle'); grip(m)  # fictional long emitter
    m.hull([(-0.15, 0.03, 0.05, 0, 0.07), (0.4, 0.03, 0.045, 0, 0.07), (0.5, 0.02, 0.03, 0, 0.07)], 'z', bev=0.006, mat='grey')
    m.hull([(-0.5, 0.025, 0.07, 0, 0.03), (-0.15, 0.02, 0.03, 0, 0.06)], 'z', bev=0.008, mat='dark')
    m.cyl((0, 0.075, 0.45), (0, 0.075, 0.95), 0.016, 0.013, 10, mat='gun')
    for i in range(5): m.cyl((0, 0.075, 0.55 + i * 0.06), (0, 0.075, 0.57 + i * 0.06), 0.026, n=10, mat='copper')
    m.cyl((0, 0.16, -0.05), (0, 0.16, 0.25), 0.025, 0.03, 12, mat='dark'); m.cyl((0, 0.16, 0.25), (0, 0.16, 0.255), 0.024, n=12, mat='glowG')
    m.box((0, 0.13, 0.1), (0.02, 0.04, 0.1), mat='dark'); m.box((0, 0.0, 0.2), (0.03, 0.1, 0.07), 0.008, mat='glowC'); o.append(m)

    m = M('pistol', uvs=1.5); grip(m, 'wood2')  # oversized fictional sidearm
    m.cyl((0, 0.07, 0.0), (0, 0.07, 0.1), 0.04, n=10, mat='steel', bev=0.006)
    m.cyl((0, 0.085, 0.1), (0, 0.085, 0.32), 0.024, n=10, mat='steel'); m.box((0, 0.06, 0.2), (0.025, 0.03, 0.18), 0.005, mat='gun')
    m.box((0, 0.07, -0.02), (0.03, 0.08, 0.06), 0.008, mat='gun'); m.box((0, 0.12, -0.04), (0.012, 0.03, 0.02), 0.003, r=(-30, 0, 0), mat='gun'); o.append(m)

    m = M('tgun'); grip(m, 'alien2')
    m.use(smooth=70); m.shell([(-0.3, 0.03, 0.05, 0, 0.08), (0, 0.06, 0.09, 0, 0.1), (0.4, 0.05, 0.06, 0, 0.1), (0.8, 0.02, 0.02, 0, 0.1)], 10, axis='z', mat='alien')
    for z in (0.1, 0.25, 0.4): m.torus((0, 0.1, z), 0.065, 0.012, 12, 4, r=(90, 0, 0), mat='glowO')
    o.append(m)

    m = M('sword')
    m.cyl((0, -0.1, 0), (0, 0.08, 0), 0.018, n=8, mat='leather'); m.ball((0, -0.12, 0), 0.028, 8, 6, mat='steel')
    m.box((0, 0.09, 0), (0.04, 0.03, 0.2), 0.008, mat='gun')
    dia = lambda w, d: [(w, 0), (0, d), (-w, 0), (0, -d)]
    m.hull([(0.1, 0.008, 0.035), (0.7, 0.007, 0.03), (0.85, 0.002, 0.002)], outline=dia, mat='steel'); o.append(m)

    m = M('epee'); m.cyl((0, -0.1, 0), (0, 0.08, 0), 0.016, n=8, mat='leather'); m.ball((0, 0.1, 0), (0.07, 0.04, 0.07), 12, 6, mat='gold')
    m.cyl((0, 0.1, 0), (0, 1.0, 0), 0.008, 0.003, 4, mat='steel'); m.torus((0, 0, 0.04), 0.08, 0.006, 10, 4, r=(0, 0, 90), arc=(-80, 80), mat='gold'); o.append(m)

    m = M('shield')
    m.use(smooth=60); m.shell([(-0.55, 0.3, 0.08, 0, -0.06), (0.4, 0.32, 0.08, 0, -0.06), (0.5, 0.26, 0.07, 0, -0.06)], 10, 2, arc=(20, 160), thick=0.03, mat='grey')
    m.use(smooth=30); m.box((0, 0.25, 0.025), (0.3, 0.05, 0.02), 0.005, mat='hazard'); m.box((0, -0.1, 0.03), (0.06, 0.5, 0.02), 0.005, mat='dark')
    for x in (-0.2, 0.2): m.cyl((x, -0.55, -0.02), (x, -0.7, -0.02), 0.02, 0.005, 6, mat='steel')
    o.append(m)

    m = M('bow')
    pts = [(0, y, -0.25 * (abs(y) / 0.75) ** 2 + 0.04 * math.sin(abs(y) * 8)) for y in np.linspace(-0.75, 0.75, 15)]
    m.tube(pts, [(0.02, 0.012 + 0.01 * (1 - abs(p[1]) / 0.75)) for p in pts], 6, mat='dark')
    m.cyl((0, -0.08, 0), (0, 0.08, 0), 0.025, n=8, mat='leather'); m.cyl(pts[0], pts[-1], 0.003, n=4, mat='white'); o.append(m)
    m = M('arrow', uvs=0.6); m.cyl((0, 0, -0.4), (0, 0, 0.4), 0.008, n=5, mat='wood'); m.cyl((0, 0, 0.4), (0, 0, 0.5), 0.02, 0.002, 4, mat='chrome')
    for k in range(3):
        with m.at((0, 0, 0), (0, 0, k * 120)): m.box((0, 0.02, -0.33), (0.003, 0.03, 0.1), mat='red')
    o.append(m)
    m = M('spear'); m.cyl((0, 0, -1), (0, 0, 1), 0.018, n=6, mat='wood'); m.hull([(1.0, 0.01, 0.04), (1.1, 0.012, 0.05), (1.3, 0.002, 0.002)], 'z', outline=dia, mat='steel'); o.append(m)
    m = M('staff'); m.cyl((0, -1, 0), (0, 1, 0), 0.02, n=8, mat='gun')
    for s in (1, -1): m.hull([(s * 0.95, 0.01, 0.04), (s * 1.25, 0.002, 0.002)], outline=dia, mat='steel')
    o.append(m)
    m = M('scimitar'); m.cyl((0, -0.1, 0), (0, 0.08, 0), 0.02, n=8, mat='alien2'); m.ball((0, 0.1, 0), (0.03, 0.03, 0.08), 8, 6, mat='brass')
    m.hull([(0.1 + i * 0.15, 0.008, 0.03 + 0.012 * math.sin(i / 7 * 3) + 0.004 * i if i < 7 else 0.003, 0, -0.02 * i * i * 0.4) for i in range(8)], outline=dia, mat='steel'); o.append(m)
    m = M('tshield'); m.use(smooth=70); m.lathe([(0.01, 0.1), (0.2, 0.07), (0.38, 0.0), (0.38, -0.02), (0.01, 0.06)], n=20, r=(90, 0, 0), mat='alien'); m.torus((0, 0, 0), 0.38, 0.02, 20, 4, r=(90, 0, 0), mat='brass'); o.append(m)
    m = M('chakram'); m.lathe([(0.1, -0.005), (0.16, 0), (0.1, 0.005)], n=20, mat='steel', cap=(False, False)); o.append(m)
    m = M('dart', uvs=0.5); m.cyl((0, 0, -0.25), (0, 0, 0.2), 0.012, n=5, mat='alien2'); m.cyl((0, 0, 0.2), (0, 0, 0.32), 0.025, 0.002, 5, mat='steel'); o.append(m)
    m = M('harpoon'); grip(m); m.cyl((0, 0.06, -0.3), (0, 0.06, 0.7), 0.025, n=8, mat='yellow'); m.cyl((0, 0.1, -0.1), (0, 0.1, 0.9), 0.01, n=6, mat='steel'); m.cyl((0, 0.1, 0.9), (0, 0.1, 1.05), 0.03, 0.003, 8, mat='red'); o.append(m)
    m = M('shovel'); m.cyl((0, -0.3, 0), (0, 0.4, 0), 0.018, n=6, mat='wood'); m.prism([(-0.1, 0.4), (0.1, 0.4), (0.1, 0.55), (0, 0.65), (-0.1, 0.55)], -0.005, 0.005, axis='z', mat='olive'); o.append(m)
    return o
