import sys, os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ship import *

k = Kit('props', 7); k.micro = 0.006; k.micro_min = 0.02; k.micro_skip = {'neb', 'sentinel'}
m = mats(lived=False)
with k.group('stool'):
    k.cyl(m['dark'], 0, 0, 0, 0.28, 0.05, 12); k.cyl(m['steel'], 0, 0.05, 0, 0.04, 0.45, 8)
    k.rbox(m['pad'], 0, 0.51, 0, 0.5, 0.08, 0.48, 0.03, 2); k.rbox(m['pad'], 0, 0.85, -0.25, 0.46, 0.5, 0.07, 0.03, 2)
    k.rod(m['steel'], (0, 0.5, -0.25), (0, 0.7, -0.27), 0.02, 6)
    k.torus(m['steel'], 0, 0.22, 0, 0.2, 0.012, 16, 4); k.box(m['dark'], 0, 0.46, 0, 0.4, 0.03, 0.4)
    for i, x, z, a in k.ring_of(3, 0.2): k.rod(m['steel'], (0, 0.22, 0), (x, 0.22, z), 0.01, 4)
with k.group('tray'):
    k.blk(m['steel'], 0, 0, 0, 0.4, 0.02, 0.3, bev=0.005)
    k.cyl(m['steel'], -0.07, 0.02, 0, 0.08, 0.05, 12, 0.1); k.cyl(M('gruel', '#b8b4a0', 0.3), -0.07, 0.06, 0, 0.09, 0.012, 12)
    k.cyl(m['steel'], 0.11, 0.02, 0.03, 0.035, 0.1, 10)
# stand-ins used only when the shared neb and sentinel models are missing
with k.group('neb'):
    k.sphere(m['dark'], 0, 0, 0, 6, 16, 10, (1.1, 0.9, 3.3))
    for i in range(4):
        for s in (-1, 1):
            with k.at(s * 7, -2, -12 + i * 8, roll=PI / 2): k.cyl(m['steel'], 0, -0.5, 0, 2.5, 1, 14); k.cyl(m['cyan'], 0, -0.6, 0, 2, 1.2, 14)
with k.group('sentinel'):
    k.sphere(m['dark'], 0, 0, 0, 1.2, 14, 10, (1, 0.9, 1.4))
    for i in range(9): a = i * 2.4; r = 0.2 + i * 0.08; k.sphere(m['red'], math.cos(a) * r, math.sin(a) * r, 1.6 - r * .5, 0.1, 6, 4)
    for i in range(8):
        a = i * TAU / 8; k.spline(m['dark'], [(math.cos(a) * .7, math.sin(a) * .7, -1), (math.cos(a) * 1.5, math.sin(a) * 1.5, -4), (math.cos(a + 1) * 1, math.sin(a + 1), -9)], lambda u: 0.15 - u * 0.13, 5, 5)
k.export()
