"""Builds assets/morning/kit.glb: furniture, fittings, ornament and plants shared by both acts.
blender -b --python tests/the-hangover/morning/art/build_kit.py
"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from mk import *
from mathutils import Vector, noise

hgb.clear(); random.seed(11)
R = random.uniform
PI = math.pi
out = []
todo = []
def model(f): todo.append(f); return f

# ------------------------------------------------------------ seating
def sofa_body(m, w, d=1.0, seats=3, arm=0.2, legs='wood'):
    for sx in (-1, 1):
        for sz in (-1, 1): m.box(legs, 0.06, 0.1, 0.06, sx * (w / 2 - 0.1), 0, sz * (d / 2 - 0.1), b=0.01)
    m.box('cloth', w, 0.22, d, 0, 0.08, 0, b=0.04, seg=3)
    for sx in (-1, 1): m.box('cloth', arm, 0.56, d, sx * (w / 2 - arm / 2), 0.08, 0, b=0.06, seg=3)
    m.box('cloth', w - 0.02, 0.72, 0.22, 0, 0.08, -d / 2 + 0.11, b=0.06, seg=3)
    iw = w - 2 * arm; cw = iw / seats
    for i in range(seats):
        x = -iw / 2 + cw * (i + 0.5)
        m.cushion('cloth', cw * 0.99, 0.2, d - 0.24, x, 0.28, 0.1, puff=0.1, wr=0.004)
        m.cushion('cloth', cw * 0.98, 0.2, 0.5, x, 0.42, -d / 2 + 0.42, puff=0.3, rx=-1.35, wr=0.006)

@model
def sofa(m):
    sofa_body(m, 3.3, 1.05, 3)
    for sx in (-1, 1):
        m.cushion('cloth2', 0.46, 0.16, 0.46, sx * 1.15, 0.5, -0.02, puff=0.4, pinch=0.7, rx=-1.2, ry=-sx * 0.4)

@model
def sofa2(m):
    sofa_body(m, 2.4, 0.95, 3)
    for sx in (-1, 1): m.cushion('cloth2', 0.42, 0.15, 0.42, sx * 0.72, 0.5, -0.02, puff=0.4, pinch=0.7, rx=-1.2, ry=-sx * 0.4)

@model
def armchair(m):
    for sx in (-1, 1):
        for sz in (-1, 1): m.cyl('wood', 0.02, 0.14, sx * 0.32, 0, sz * 0.3, r2=0.03, seg=8)
    m.box('cloth', 0.84, 0.2, 0.8, 0, 0.13, 0, b=0.04, seg=3)
    m.cushion('cloth', 0.62, 0.16, 0.64, 0, 0.3, 0.06, puff=0.15)
    m.box('cloth', 0.84, 0.62, 0.16, 0, 0.2, -0.34, b=0.06, seg=3, rx=-0.12)
    for sx in (-1, 1): m.box('cloth', 0.13, 0.42, 0.76, sx * 0.37, 0.2, 0, b=0.05, seg=3)
    m.cushion('cloth2', 0.4, 0.1, 0.2, 0, 0.47, -0.16, puff=0.3, pinch=0.5, rx=-1.3)

@model
def wingchair(m):
    for sx in (-1, 1):
        for sz in (-1, 1): m.lathe('wood', [(0.02, 0), (0.035, 0.1), (0.03, 0.16)], sx * 0.3, 0, sz * 0.3, seg=8)
    m.box('leather', 0.8, 0.24, 0.8, 0, 0.14, 0, b=0.04)
    m.cushion('leather', 0.56, 0.14, 0.62, 0, 0.34, 0.08)
    m.box('leather', 0.78, 0.95, 0.16, 0, 0.2, -0.33, b=0.07, seg=3, rx=-0.1)
    for sx in (-1, 1):
        m.box('leather', 0.14, 0.3, 0.74, sx * 0.34, 0.3, 0.02, b=0.05, seg=3)
        m.cyl('leather', 0.09, 0.74, sx * 0.36, 0.62, -0.35, rx=PI / 2, seg=12)
        m.box('leather', 0.12, 0.5, 0.3, sx * 0.35, 0.62, -0.22, b=0.05, seg=3)

@model
def dchair(m):
    for sx in (-1, 1):
        for sz in (-1, 1): m.box('wood', 0.04, 0.44, 0.04, sx * 0.2, 0, sz * 0.2, b=0.006, seg=1)
    m.cushion('cloth', 0.48, 0.1, 0.48, 0, 0.4, 0, puff=0.1, n=3)
    m.box('cloth', 0.48, 0.55, 0.08, 0, 0.42, -0.22, b=0.03, rx=-0.1)

@model
def stool(m):
    m.lathe('metal', [(0.2, 0), (0.2, 0.015), (0.03, 0.05), (0.025, 0.7)], seg=16)
    m.tube('metal', [(math.sin(a / 16 * TAU) * 0.17, 0.28, math.cos(a / 16 * TAU) * 0.17) for a in range(17)], 0.01, seg=5, cap=False)
    m.lathe('leather', [(0, 0.68), (0.17, 0.68), (0.2, 0.72), (0.18, 0.77), (0, 0.78)], seg=18)
    m.box('leather', 0.34, 0.2, 0.05, 0, 0.8, -0.19, b=0.02)

@model
def cchair(m):  # café chair
    for sx in (-1, 1):
        m.tube('iron', [(sx * 0.2, 0, 0.2), (sx * 0.19, 0.44, 0.18)], 0.014, seg=6)
        m.curve('iron', [(sx * 0.2, 0, -0.24), (sx * 0.19, 0.44, -0.18), (sx * 0.18, 0.9, -0.26)], 0.014, n=6, seg=6)
        m.curve('iron', [(sx * 0.21, 0.44, 0.16), (sx * 0.23, 0.64, 0.14), (sx * 0.2, 0.64, -0.2)], 0.012, n=6, seg=5)
    m.box('cloth', 0.44, 0.05, 0.42, 0, 0.42, 0, b=0.02)
    for i in range(5): m.box('cloth2', 0.38, 0.05, 0.02, 0, 0.56 + i * 0.075, -0.21 - i * 0.012, b=0.005, seg=1)

@model
def wchair(m):  # chiavari wedding chair
    for sx in (-1, 1):
        m.tube('white', [(sx * 0.19, 0, 0.19), (sx * 0.18, 0.45, 0.18)], 0.015, seg=5)
        m.tube('white', [(sx * 0.19, 0, -0.22), (sx * 0.18, 0.45, -0.18), (sx * 0.18, 0.92, -0.23)], 0.015, seg=5)
        m.tube('white', [(sx * 0.19, 0.18, 0.19), (sx * 0.19, 0.18, -0.2)], 0.01, seg=4, cap=False)
    m.box('linen', 0.42, 0.05, 0.42, 0, 0.43, 0, b=0.015, seg=1)
    for y in (0.62, 0.9): m.tube('white', [(-0.18, y, -0.2 - (y - 0.45) * 0.1), (0.18, y, -0.2 - (y - 0.45) * 0.1)], 0.014, seg=5, cap=False)
    for i in range(4): x = -0.1 + i * 0.067; m.tube('white', [(x, 0.62, -0.215), (x, 0.9, -0.245)], 0.008, seg=4, cap=False)
    m.tube('white', [(-0.19, 0.2, 0.19), (0.19, 0.2, 0.19)], 0.01, seg=4, cap=False)

@model
def ochair(m):  # office chair
    for i in range(5):
        a = i / 5 * TAU; m.tube('dark', [(0, 0.08, 0), (math.sin(a) * 0.3, 0.06, math.cos(a) * 0.3)], 0.02, seg=5); m.ball('dark', 0.03, math.sin(a) * 0.3, 0.03, math.cos(a) * 0.3, seg=6)
    m.cyl('metal', 0.025, 0.36, 0, 0.08, 0, seg=8)
    m.cushion('cloth', 0.5, 0.1, 0.48, 0, 0.42, 0, n=3)
    m.box('cloth', 0.46, 0.55, 0.08, 0, 0.55, -0.24, b=0.035, rx=-0.12)
    m.tube('dark', [(0, 0.44, -0.1), (0, 0.46, -0.27), (0, 0.7, -0.29)], 0.02, seg=5)

@model
def schair(m):  # school chair and desk
    for sx in (-1, 1):
        m.tube('metal', [(sx * 0.2, 0, 0.18), (sx * 0.2, 0.72, 0.15)], 0.013, seg=5)
        m.tube('metal', [(sx * 0.2, 0, -0.2), (sx * 0.2, 0.72, -0.18)], 0.013, seg=5)
    m.box('wood2', 0.66, 0.03, 0.48, 0, 0.72, 0, b=0.008, seg=1)
    m.box('accent', 0.56, 0.1, 0.38, 0, 0.62, 0.02, b=0.01, seg=1)
    m.push(0, 0, 0.55, ry=PI)
    for sx in (-1, 1):
        m.tube('metal', [(sx * 0.18, 0, 0.18), (sx * 0.18, 0.43, 0.17), (sx * 0.18, 0.43, -0.17), (sx * 0.18, 0, -0.2)], 0.012, seg=5)
        m.tube('metal', [(sx * 0.18, 0.43, -0.17), (sx * 0.18, 0.8, -0.22)], 0.012, seg=5)
    m.box('accent', 0.4, 0.025, 0.4, 0, 0.43, 0, b=0.01, seg=1); m.box('accent', 0.4, 0.2, 0.025, 0, 0.62, -0.21, b=0.01, seg=1, rx=-0.12)
    m.pop()

@model
def lounger(m):
    for sx in (-1, 1):
        m.tube('white', [(sx * 0.32, 0.3, -0.9), (sx * 0.32, 0.3, 0.95)], 0.025, seg=6)
        for z in (-0.7, 0.8): m.tube('white', [(sx * 0.32, 0, z), (sx * 0.32, 0.3, z)], 0.025, seg=6)
    m.cushion('linen', 0.64, 0.1, 1.3, 0, 0.3, 0.3, puff=0.05, n=4)
    m.box('linen', 0.64, 0.09, 0.7, 0, 0.52, -0.62, b=0.04, c=True, rx=0.75)

@model
def bench(m):
    m.cushion('cloth', 1.5, 0.2, 0.5, 0, 0.28, 0, puff=0.1)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box('wood', 0.05, 0.3, 0.05, sx * 0.68, 0, sz * 0.2, b=0.008, seg=1)

@model
def pew(m):
    L = 3.0
    prof = [(-0.28, 0), (0.25, 0), (0.25, 0.5), (0.2, 0.62), (-0.05, 0.62), (-0.15, 0.95), (-0.28, 0.98)]
    for sx in (-1, 1): m.ext('white', prof, 0.05, sx * L / 2, 0, 0, ry=-PI / 2, b=0.01)
    m.box('white', L, 0.05, 0.45, 0, 0.4, 0, b=0.01, seg=1)
    m.cushion('cloth', L - 0.1, 0.07, 0.42, 0, 0.44, 0.02, puff=0.05, n=3)
    m.box('white', L, 0.45, 0.04, 0, 0.45, -0.2, b=0.01, seg=1, rx=-0.15)

# ------------------------------------------------------------ tables and casegoods
@model
def ctable(m):  # villa coffee table 1.6 square
    m.box('wood', 1.6, 0.08, 1.6, 0, 0.37, 0, b=0.015)
    m.box('glass', 1.5, 0.012, 1.5, 0, 0.45, 0, b=0)
    m.box('wood', 1.4, 0.04, 1.4, 0, 0.1, 0, b=0.01)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box('metal', 0.06, 0.38, 0.06, sx * 0.72, 0, sz * 0.72, b=0.008, seg=1)

@model
def stable(m):
    m.box('wood', 0.55, 0.04, 0.55, 0, 0.56, 0, b=0.01)
    m.box('wood', 0.5, 0.03, 0.5, 0, 0.12, 0, b=0.008, seg=1)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box('metal', 0.03, 0.56, 0.03, sx * 0.25, 0, sz * 0.25, b=0.005, seg=1)

@model
def rtable(m):  # café table r .65
    m.lathe('iron', [(0.28, 0), (0.28, 0.02), (0.05, 0.08), (0.035, 0.72)], seg=14)
    m.lathe('stone', [(0, 0.72), (0.64, 0.72), (0.65, 0.735), (0.64, 0.76), (0, 0.76)], seg=32)

@model
def banquet(m):
    def f(u, v):
        a = u * TAU; r = 0.8 if v > 0.99 else 0.82 + (1 - v) * 0.08 + 0.025 * math.sin(a * 22) * (1 - v * 0.7)
        return (math.sin(a) * r, v * 0.76, math.cos(a) * r)
    m.sheet('linen', 88, 4, f)
    m.lathe('linen', [(0.8, 0.76), (0, 0.765)], seg=32, cap=False)

@model
def nstand(m):
    m.box('wood', 0.6, 0.5, 0.48, 0, 0.1, 0, b=0.012)
    m.box('dark', 0.52, 0.1, 0.4, 0, 0, 0, b=0)
    for i in range(2):
        m.box('wood', 0.54, 0.2, 0.02, 0, 0.14 + i * 0.22, 0.245, b=0.006, seg=1); m.box('metal', 0.16, 0.015, 0.03, 0, 0.24 + i * 0.22, 0.265, b=0.004, seg=1)

@model
def dresser(m):
    m.box('wood', 2.0, 0.72, 0.5, 0, 0.12, 0, b=0.012)
    m.box('stone', 2.02, 0.03, 0.52, 0, 0.84, 0, b=0.008, seg=1)
    for sx in (-1, 1): m.box('metal', 0.04, 0.12, 0.44, sx * 0.9, 0, 0, b=0)
    for i in range(3):
        for j in range(3):
            x = (i - 1) * 0.65; y = 0.16 + j * 0.225
            m.box('wood', 0.62, 0.2, 0.02, x, y, 0.255, b=0.006, seg=1); m.box('metal', 0.18, 0.014, 0.03, x, y + 0.1, 0.275, b=0, seg=1)

@model
def console(m):
    m.box('wood', 1.8, 0.06, 0.48, 0, 0.79, 0, b=0.012)
    m.box('wood', 1.7, 0.14, 0.42, 0, 0.65, 0, b=0.01, seg=1)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box('metal', 0.035, 0.8, 0.035, sx * 0.85, 0, sz * 0.2, b=0.005, seg=1)
    m.box('metal', 1.7, 0.025, 0.025, 0, 0.15, 0, b=0)

@model
def desk(m):
    m.box('wood', 2.0, 0.06, 0.95, 0, 0.73, 0, b=0.015)
    m.box('leather', 1.0, 0.006, 0.55, 0, 0.79, 0, b=0)
    for sx in (-1, 1):
        m.box('wood', 0.5, 0.73, 0.85, sx * 0.7, 0, 0, b=0.01, seg=1)
        for j in range(3):
            m.box('wood', 0.42, 0.18, 0.02, sx * 0.7, 0.1 + j * 0.2, 0.43, b=0.006, seg=1); m.ball('brass', 0.018, sx * 0.7, 0.19 + j * 0.2, 0.45, seg=6)
    m.box('wood', 0.9, 0.5, 0.04, 0, 0.22, -0.38, b=0.005, seg=1)

@model
def bed(m):  # king, head at -z. 2.2 wide (x), 2.4 long (z)
    m.box('wood', 2.1, 0.26, 2.3, 0, 0.06, 0.03, b=0.02)
    m.cushion('linen', 2.0, 0.3, 2.2, 0, 0.3, 0.03, puff=0.0, n=5)
    def duv(u, v):
        x = (u - 0.5) * 2.5; z = -0.45 + v * 1.85
        ex = max(0, abs(x) - 0.98); ez = max(0, z - 1.1); e = max(ex, ez)
        y = 0.64 - e * 1.3 + noise.noise(Vector((x * 2.5, z * 2.5, 0))) * 0.02
        return (math.copysign(min(abs(x), 0.98 + ex * 0.35), x), y, min(z, 1.1 + ez * 0.35))
    m.sheet('linen', 24, 18, lambda u, v: duv(u, 1 - v))
    m.sheet('cloth2', 24, 4, lambda u, v: (lambda p: (p[0] * 1.012, p[1] + 0.015, p[2]))(duv(u, 0.62 + (1 - v) * 0.22)))
    for sx in (-1, 1):
        m.cushion('linen', 0.8, 0.2, 0.5, sx * 0.48, 0.58, -0.82, puff=0.4, pinch=0.6, rx=0.35, n=5)
        m.cushion('linen', 0.75, 0.18, 0.45, sx * 0.48, 0.6, -0.62, puff=0.4, pinch=0.6, rx=0.5, n=5)
    m.cushion('cloth2', 0.6, 0.16, 0.3, 0, 0.62, -0.45, puff=0.4, pinch=0.6, rx=0.6, n=4)

@model
def bedframe(m):
    for sx in (-1, 1): m.box('wood', 0.08, 0.24, 2.3, sx * 1.01, 0.08, 0.03, b=0.015)
    for z in (-1.1, 1.16): m.box('wood', 2.1, 0.24, 0.08, 0, 0.08, z, b=0.015)
    for i in range(11):
        if i in (4, 7): m.box('wood2', 1.0, 0.025, 0.09, -0.4 + (i - 5) * 0.3, 0.02, -0.9 + i * 0.19, b=0, ry=0.5 * (i - 5.5), rz=0.1); continue
        m.box('wood2', 1.95, 0.025, 0.09, 0, 0.22, -0.95 + i * 0.19, b=0)

@model
def mess(m):  # rumpled duvet heap
    def f(u, v):
        x = (u - 0.5) * 2.2; z = (v - 0.5) * 1.8
        e = max(0, 1 - ((x / 1.1) ** 2 + (z / 0.9) ** 2))
        h = e ** 0.6 * 0.22 + abs(noise.noise(Vector((x * 2.2, z * 2.2, 3)))) * 0.25 * e + noise.noise(Vector((x * 7, z * 7, 1))) * 0.03 * e
        return (x, max(0.005, h), z)
    m.sheet('linen', 28, 24, lambda u, v: f(u, 1 - v))

@model
def pillow(m): m.cushion('linen', 0.7, 0.18, 0.45, puff=0.4, pinch=0.7, n=5, wr=0.01)

@model
def headboard(m):  # padded panels, 4.2 wide
    for i in range(4):
        for j in range(4):
            m.box('cloth', 1.03, 0.68, 0.1, (i - 1.5) * 1.05, j * 0.7 + 0.2, 0.05, b=0.04, seg=3)

# ------------------------------------------------------------ lamps
@model
def lamp(m):  # drum table lamp
    m.lathe('metal', [(0.1, 0), (0.1, 0.02), (0.03, 0.04), (0.05, 0.2), (0.015, 0.3), (0.012, 0.5)], seg=14)
    m.lathe('shade', [(0.2, 0.36), (0.2, 0.62), (0.19, 0.62), (0.19, 0.36), (0.2, 0.36)], seg=24, cap=False)

@model
def lamp2(m):  # classic pleated lamp
    m.lathe('brass', [(0.09, 0), (0.09, 0.02), (0.03, 0.05), (0.07, 0.18), (0.02, 0.32), (0.012, 0.45)], seg=14)
    m.lathe('shade', [(0.22, 0.36), (0.13, 0.6), (0.125, 0.6), (0.215, 0.36), (0.22, 0.36)], seg=48, flute=24, famp=0.05, cap=False)

@model
def flamp(m):
    m.lathe('metal', [(0.16, 0), (0.16, 0.02), (0.015, 0.04), (0.012, 1.4)], seg=14)
    m.lathe('shade', [(0.24, 1.3), (0.22, 1.65), (0.21, 1.65), (0.23, 1.3), (0.24, 1.3)], seg=24, cap=False)

@model
def sconce(m):
    m.box('brass', 0.1, 0.22, 0.02, 0, -0.11, 0.01, b=0.005, seg=1)
    m.tube('brass', [(0, 0, 0.02), (0, 0, 0.1)], 0.012, seg=6)
    m.lathe('shade', [(0.07, -0.1), (0.09, 0.14), (0.085, 0.14), (0.065, -0.1), (0.07, -0.1)], 0, 0, 0.13, seg=14, cap=False)

@model
def chandelier(m):  # hangs from origin downward ~1.4, r 0.8
    m.lathe('gold', [(0, -1.4), (0.06, -1.3), (0.03, -1.2), (0.12, -1.0), (0.05, -0.85), (0.08, -0.6), (0.02, -0.5), (0.015, 0)], seg=12)
    for tier, (r, y, n) in enumerate([(0.75, -1.0, 10), (0.45, -0.65, 6)]):
        for i in range(n):
            a = i / n * TAU + tier * 0.3; s, c = math.sin(a), math.cos(a)
            m.curve('gold', [(0, y, 0), (s * r * 0.5, y - 0.15, c * r * 0.5), (s * r, y + 0.02, c * r)], 0.014, n=6, seg=4)
            m.lathe('gold', [(0.01, 0), (0.05, 0.04), (0.02, 0.05)], s * r, y, c * r, seg=8)
            m.cyl('white', 0.015, 0.12, s * r, y + 0.04, c * r, seg=6)
            m.ball('shade', 0.03, s * r, y + 0.2, c * r, s=(1, 1.5, 1), seg=6)
            for k in range(2): m.ball('glass', 0.025, s * r * (0.5 + k * 0.3), y - 0.22 + k * 0.04, c * r * (0.5 + k * 0.3), s=(1, 2, 1), seg=5)
        m.tube('gold', [(math.sin(a / 24 * TAU) * r, y, math.cos(a / 24 * TAU) * r) for a in range(25)], 0.012, seg=4, cap=False)

@model
def pendant(m):
    m.cyl('metal', 0.006, 0.8, 0, -0.8, 0, seg=4)
    m.lathe('shade', [(0.45, -1.1), (0.45, -0.8), (0.44, -0.8), (0.44, -1.1), (0.45, -1.1)], seg=32, cap=False)
    for i in range(3): a = i / 3 * TAU; m.tube('metal', [(0, -0.8, 0), (math.sin(a) * 0.44, -0.85, math.cos(a) * 0.44)], 0.006, seg=4)

# ------------------------------------------------------------ decor and plants
@model
def vase(m): m.lathe('ceramic', [(0.06, 0), (0.12, 0.12), (0.1, 0.25), (0.05, 0.34), (0.07, 0.4), (0.06, 0.4), (0.04, 0.33)], seg=18)

def bloom(m, slot, x, y, z, r=0.05): m.ball(slot, r, x, y, z, s=(1, 0.75, 1), seg=7, lump=0.35)

@model
def flowers(m):  # arrangement in a vase, ~0.7 tall
    m.lathe('ceramic', [(0.07, 0), (0.11, 0.1), (0.08, 0.26), (0.1, 0.3)], seg=14)
    for i in range(16):
        a = R(0, TAU); d = R(0, 0.2); p = (math.sin(a) * d, 0.5 + R(0, 0.2) - d * 0.5, math.cos(a) * d)
        m.tube('leaf', [(0, 0.28, 0), p], 0.006, seg=3, cap=False); bloom(m, 'petal' if i % 3 else 'petal2', *p, r=R(0.04, 0.065))
    for i in range(8):
        a = i / 8 * TAU; leaf(m, 'leaf', (0, 0.3, 0), a, 0.28, 0.07, 0.3)

def leaf(m, slot, o, a, L, W, up=0.5, droop=0.6, n=4):
    s, c = math.sin(a), math.cos(a); o = Vector(o)
    def f(u, v):
        w = math.sin(min(1, v * 1.05) * PI) ** 0.8 * W * (u - 0.5) * 2
        d = v * L; y = (up * v - droop * v * v) * L + abs(u - 0.5) * W * 0.4
        return o + Vector((s * d + c * w, y, c * d - s * w))
    m.sheet(slot, 2, n, f)

@model
def orchid(m):
    m.lathe('ceramic', [(0.08, 0), (0.1, 0.16), (0.09, 0.16)], seg=14)
    for i in range(5): leaf(m, 'leaf', (0, 0.15, 0), i * 1.3, 0.22, 0.05, 0.5, 0.5)
    for k in (-1, 1):
        pts = spline([(0, 0.15, 0), (k * 0.03, 0.5, 0), (k * 0.15, 0.68, 0.02), (k * 0.3, 0.62, 0.03)], 8); m.tube('leaf', pts, 0.006, seg=4)
        for p in pts[4:]: m.ball('petal', 0.035, p.x, p.y - 0.02, p.z + 0.02, s=(1, 1, 0.4), seg=6)

@model
def plant(m):  # potted indoor palm ~1.8
    m.lathe('ceramic', [(0.18, 0), (0.26, 0.45), (0.27, 0.5), (0.24, 0.5), (0.23, 0.45)], seg=18)
    m.cyl('soil', 0.235, 0.01, 0, 0.45, 0, seg=14)
    for i in range(14):
        a = i * 2.4; h = R(0.9, 1.7); d = R(0.1, 0.4); top = (math.sin(a) * d, h, math.cos(a) * d)
        m.curve('leaf2', [(0, 0.45, 0), (top[0] * 0.4, h * 0.7, top[2] * 0.4), top], 0.012, n=4, seg=4)
        for k in range(5): leaf(m, 'leaf' if k % 2 else 'leaf2', top, a + (k - 2) * 0.5, R(0.4, 0.6), 0.04, 0.3, 0.8)

@model
def branches(m):  # tall vase with flowering branches
    m.lathe('dark', [(0.1, 0), (0.16, 0.3), (0.1, 0.7), (0.13, 0.8)], seg=16)
    for i in range(9):
        a = R(0, TAU); d = R(0.2, 0.6); top = Vector((math.sin(a) * d, R(1.6, 2.3), math.cos(a) * d))
        pts = spline([(0, 0.7, 0), (top.x * 0.3, 1.2, top.z * 0.3), top], 6); m.tube('wood', pts, 0.012, r1=0.004, seg=4)
        for p in pts[3:]:
            for _ in range(3): m.ball('petal2', 0.03, p.x + R(-.08, .08), p.y + R(-.08, .08), p.z + R(-.08, .08), seg=5)

@model
def urn(m):
    m.lathe('stone', [(0.3, 0), (0.3, 0.08), (0.18, 0.14), (0.12, 0.3), (0.3, 0.45), (0.45, 0.7), (0.42, 0.85), (0.5, 0.92), (0.5, 0.98), (0.42, 0.98), (0.4, 0.9)], seg=32, flute=16, famp=0.04)

@model
def topiary(m):
    m.lathe('stone', [(0.25, 0), (0.35, 0.6), (0.38, 0.62), (0.38, 0.7), (0.32, 0.7)], seg=16)
    m.cyl('wood', 0.03, 0.6, 0, 0.7, 0, seg=6)
    m.ball('leaf', 0.42, 0, 1.55, 0, seg=16, lump=0.12)

@model
def pomander(m):  # tall wedding centrepiece
    m.lathe('white', [(0.2, 0), (0.2, 0.04), (0.05, 0.15), (0.03, 1.5), (0.12, 1.7), (0.2, 1.85)], seg=12)
    m.ball('petal', 0.3, 0, 2.05, 0, seg=10, lump=0.1)
    for i in range(40):
        y = 1 - 2 * (i + 0.5) / 40; r = math.sqrt(1 - y * y); a = i * 2.4
        bloom(m, 'petal' if i % 5 else 'leaf2', math.sin(a) * r * 0.3, 2.05 + y * 0.3, math.cos(a) * r * 0.3, 0.08)

def frond(m, slot, o, a, L, up, droop, n=9, W=0.7):
    s, c = math.sin(a), math.cos(a); o = Vector(o); D = Vector((s, 0, c)); S = Vector((c, 0, -s))
    pt = lambda v: o + D * (v * L) + Vector((0, (up * v - droop * v * v) * L, 0))
    bm = bmesh.new()
    for i in range(n):
        v0, v1 = 0.1 + 0.9 * i / n, 0.1 + 0.9 * (i + 1) / n; p0, p1 = pt(v0), pt(v1)
        w = W * math.sin(min(1, (v0 + 0.1)) * PI) + 0.1
        for sg in (-1, 1):
            tip = p1 + S * sg * w + D * (w * 0.6) + Vector((0, -w * 0.55, 0))
            vs = [bm.verts.new(p) for p in (p0, p1 + (p1 - p0) * 0.2, tip)]
            bm.faces.new(vs if sg > 0 else vs[::-1])
    m.add(bm, slot)

@model
def palm(m):  # date palm ~9 m
    pts = [(0.25 * math.sin(i / 8 * 2), i / 8 * 8, 0) for i in range(9)]
    m.tube('bark', pts, 0.3, radii=[0.42, 0.32, 0.3, 0.29, 0.28, 0.28, 0.28, 0.32, 0.4], seg=10)
    top = Vector(pts[-1]); m.ball('bark', 0.45, top.x, top.y, 0, s=(1, 1.2, 1), seg=8, lump=0.2)
    for i in range(18):
        a = i * 2.4; k = i / 18
        frond(m, 'leaf' if i % 2 else 'leaf2', top + Vector((0, 0.3 - k * 0.4, 0)), a, R(3.2, 4.2), 1.3 - k * 1.1, 1.0)

@model
def palm2(m):  # tall skinny fan palm ~14 m
    pts = [(0.5 * (i / 8) ** 2, i / 8 * 13, 0) for i in range(9)]
    m.tube('bark', pts, 0.2, r1=0.14, seg=8)
    top = Vector(pts[-1]); m.lathe('wood', [(0.2, -1.6), (0.5, -0.8), (0.45, 0), (0.2, 0.3)], top.x, top.y, 0, seg=8)
    for i in range(16):
        a = i * 2.4; k = i / 16; frond(m, 'leaf' if i % 2 else 'leaf2', top, a, R(1.8, 2.4), 1.2 - k * 1.6, 0.7, n=5, W=0.8)

@model
def bush(m):
    for i in range(6): m.ball('leaf' if i % 2 else 'leaf2', R(0.35, 0.55), R(-0.4, 0.4), R(0.3, 0.55), R(-0.4, 0.4), s=(1, 0.8, 1), seg=9, lump=0.3)

@model
def tree(m):  # broadleaf ~7 m
    m.tube('wood', [(0, 0, 0), (0.1, 1.5, 0), (0, 3, 0.1)], 0.25, r1=0.16, seg=8)
    for i in range(5):
        a = i * 1.3; e = (math.sin(a) * 1.5, 4.5 + R(0, 1), math.cos(a) * 1.5)
        m.tube('wood', [(0, 2.6, 0), e], 0.12, r1=0.05, seg=5)
        m.ball('leaf' if i % 2 else 'leaf2', R(1.3, 1.8), *e, s=(1, 0.8, 1), seg=10, lump=0.3)
    m.ball('leaf', 1.9, 0, 5.8, 0, s=(1, 0.8, 1), seg=10, lump=0.3)

@model
def cypress(m):
    m.cyl('wood', 0.15, 1, seg=6)
    m.body('leaf', [(0.6 + i * 0.8, r, r) for i, r in enumerate([0.3, 0.7, 0.85, 0.85, 0.75, 0.6, 0.45, 0.25, 0.03])], seg=12, fold=5, famp=0.12)

@model
def scrub(m):
    for i in range(4): m.ball('leaf2', R(0.25, 0.4), R(-0.3, 0.3), 0.2, R(-0.3, 0.3), s=(1, 0.7, 1), seg=6, lump=0.4)

@model
def joshua(m):
    m.tube('bark', [(0, 0, 0), (0.1, 1.5, 0), (0, 2.4, 0)], 0.22, r1=0.16, seg=7)
    for i in range(4):
        a = i * 1.7; e = Vector((math.sin(a) * 1.1, 3.2 + R(0, 1.2), math.cos(a) * 1.1))
        m.curve('bark', [(0, 2.2, 0), (e.x * 0.8, 2.6, e.z * 0.8), e], 0.13, n=5, seg=6, r1=0.1)
        bm = bmesh.new()
        for k in range(22):
            y = R(-0.3, 1); t = R(0, TAU); d = Vector((math.cos(t) * (1 - abs(y) * 0.5), y, math.sin(t) * (1 - abs(y) * 0.5))).normalized()
            sd = d.cross(Vector((0, 1, 0.1))).normalized() * 0.05
            bm.faces.new([bm.verts.new(p) for p in (e - sd, e + sd, e + d * 0.5)])
        m.add(bm, 'leaf')

@model
def rock(m): m.ball('stone2', 1, 0, 0.3, 0, s=(1.3, 0.8, 1), seg=12, lump=0.35)

# ------------------------------------------------------------ classical
@model
def column(m):  # unit: 1 m diameter-ish (r .5), 8 m tall
    m.box('stone', 1.4, 0.25, 1.4, b=0.02, seg=1)
    m.lathe('stone', [(0.66, 0.25), (0.68, 0.33), (0.6, 0.42), (0.56, 0.46), (0.58, 0.52), (0.5, 0.6)], seg=24)
    m.lathe('stone', [(0.5, 0.6), (0.51, 2.5), (0.47, 5), (0.42, 7.0)], seg=60, flute=20, famp=0.07, cap=False)
    m.lathe('stone', [(0.42, 7.0), (0.47, 7.05), (0.43, 7.12), (0.48, 7.4), (0.62, 7.75)], seg=24)
    for i in range(8):
        a = i / 8 * TAU; m.push(math.sin(a) * 0.45, 7.1 + (i % 2) * 0.2, math.cos(a) * 0.45, ry=a)
        m.sheet('stone', 2, 4, lambda u, v: ((u - 0.5) * 0.3 * (1 - v * 0.5), v * 0.45, v * v * 0.2 + (0.5 - abs(u - 0.5)) * 0.08), two=True); m.pop()
    for i in range(4):
        a = i / 4 * TAU + PI / 4; m.ball('stone', 0.13, math.sin(a) * 0.68, 7.65, math.cos(a) * 0.68, seg=8)
    m.box('stone', 1.4, 0.25, 1.4, 0, 7.75, 0, b=0.03, seg=1)

@model
def baluster(m): m.lathe('stone', [(0.07, 0), (0.07, 0.06), (0.05, 0.08), (0.09, 0.22), (0.07, 0.32), (0.035, 0.48), (0.05, 0.54), (0.04, 0.58), (0.07, 0.62), (0.07, 0.7)], seg=10)

def figure(m, s='stone', arm_up=True, toga=True):
    """A robed classical figure, 1.8 m, facing +z, weight on one leg."""
    # legs
    for sx, dz in ((1, 0.0), (-1, 0.1)):
        m.tube(s, spline([(sx * 0.1, 0.95, 0), (sx * 0.12, 0.52, dz * 0.8 + 0.03), (sx * 0.13, 0.1, dz)], 8), 0.09, radii=[0.1, 0.095, 0.085, 0.07, 0.062, 0.064, 0.058, 0.045, 0.04], seg=12)
        m.ball(s, 0.06, sx * 0.13, 0.05, dz + 0.06, s=(0.8, 0.7, 1.9), seg=10)
    # torso
    m.body(s, [(0.86, 0.15, 0.1), (0.95, 0.175, 0.115), (1.08, 0.15, 0.105), (1.2, 0.165, 0.115, 0, 0.005), (1.32, 0.2, 0.125, 0, 0.01), (1.41, 0.215, 0.105), (1.47, 0.13, 0.08), (1.5, 0.07, 0.065)], seg=24)
    for sx in (-1, 1): m.ball(s, 0.08, sx * 0.085, 1.33, 0.075, s=(1.1, 0.8, 0.6), seg=10)
    # toga skirt with deep folds, hem above the knee on one side
    rings = []
    for j in range(9):
        t = j / 8; ring = []
        for i in range(40):
            a = i / 40 * TAU; hem = 0.42 + 0.16 * math.sin(a + 0.8)
            y = hem + (1.12 - hem) * t; f = (1 - t * 0.8) * 0.11 * math.sin(a * 11 + t * 2.5) + 0.03 * math.sin(a * 5)
            rx = (0.25 - 0.08 * t) * (1 + f); rz = (0.2 - 0.075 * t) * (1 + f)
            ring.append((math.sin(a) * rx, y, math.cos(a) * rz + 0.03 * (1 - t)))
        rings.append(ring)
    m.loft(s, rings)
    # drape across the chest and over the left shoulder, falling behind
    m.tube(s, spline([(0.17, 1.5, -0.02), (0.08, 1.36, 0.13), (-0.08, 1.18, 0.13), (-0.18, 1.05, 0.0), (-0.05, 1.2, -0.13), (0.12, 1.42, -0.1), (0.17, 1.5, -0.02)], 20), 0.075, seg=10, flat=0.45)
    m.tube(s, spline([(0.16, 1.48, -0.08), (0.2, 1.1, -0.16), (0.22, 0.6, -0.18), (0.2, 0.15, -0.2)], 10), 0.1, r1=0.13, seg=12, flat=0.5)
    m.tube(s, [(math.sin(i / 20 * TAU) * 0.175, 1.1, math.cos(i / 20 * TAU) * 0.13) for i in range(21)], 0.025, seg=6, cap=False)
    # head
    m.cyl(s, 0.058, 0.13, 0, 1.46, 0, r2=0.05, seg=12)
    m.push(0, 1.56, 0.01, ry=-0.35 if arm_up else 0.3)
    m.ball(s, 0.1, 0, 0.1, 0, s=(0.82, 1.1, 1.0), seg=18)
    m.ball(s, 0.068, 0, 0.04, 0.03, s=(0.95, 0.9, 1.05), seg=12)
    m.box(s, 0.022, 0.05, 0.035, 0, 0.07, 0.098, b=0.009, rx=-0.25)
    m.box(s, 0.1, 0.018, 0.03, 0, 0.125, 0.085, b=0.008)
    for sx in (-1, 1): m.ball(s, 0.02, sx * 0.083, 0.09, 0, s=(0.5, 1.4, 1), seg=6)
    m.ball(s, 0.106, 0, 0.135, -0.015, s=(0.88, 0.9, 1.0), seg=16, lump=0.1)
    for i in range(14):
        a = i / 14 * TAU; m.ball(s, 0.02, math.sin(a) * 0.094, 0.16, math.cos(a) * 0.108, s=(0.8, 0.6, 1.6), seg=5, ry=a + 1.2)
    m.pop()
    for sx in (-1, 1): m.ball(s, 0.07, sx * 0.215, 1.4, 0, seg=12)
    def arm(pts, hand, hs):
        m.tube(s, spline(pts, 8), 0.05, radii=[0.062, 0.058, 0.054, 0.048, 0.045, 0.046, 0.042, 0.036, 0.032], seg=10); m.ball(s, 0.042, *hand, s=hs, seg=10)
    arm([(0.22, 1.4, 0), (0.29, 1.14, 0.0), (0.25, 1.04, 0.22)], (0.24, 1.03, 0.27), (0.8, 1, 1.4))
    if arm_up: arm([(-0.22, 1.41, 0), (-0.38, 1.56, 0.08), (-0.42, 1.84, 0.14)], (-0.43, 1.92, 0.15), (0.9, 1.5, 0.6))
    else: arm([(-0.22, 1.4, 0), (-0.3, 1.15, 0.05), (-0.3, 1.2, 0.3)], (-0.3, 1.21, 0.35), (0.9, 0.8, 1.4))

@model
def emperor(m):
    m.box('stone', 0.7, 0.12, 0.6, b=0.02, seg=1); m.push(0, 0.12, 0); figure(m); m.pop()

@model
def muse(m):
    m.lathe('stone', [(0.4, 0), (0.4, 0.1), (0.32, 0.15)], seg=20); m.push(0, 0.15, 0); figure(m, arm_up=False)
    m.lathe('stone', [(0.05, 0), (0.12, 0.15), (0.06, 0.3), (0.08, 0.36)], -0.3, 1.2, 0.35, seg=12); m.pop()

@model
def bust(m):
    m.lathe('stone', [(0.1, 0), (0.1, 0.03), (0.05, 0.06), (0.06, 0.12)], seg=14)
    m.body('stone', [(0.12, 0.08, 0.06), (0.2, 0.2, 0.1), (0.28, 0.22, 0.1), (0.33, 0.08, 0.07)], seg=16)
    m.cyl('stone', 0.055, 0.1, 0, 0.32, 0, seg=10); m.ball('stone', 0.1, 0, 0.5, 0.01, s=(0.85, 1.12, 1), seg=14)
    m.ball('stone', 0.07, 0, 0.445, 0.04, s=(0.9, 0.9, 1), seg=10); m.box('stone', 0.025, 0.05, 0.04, 0, 0.47, 0.105, b=0.01, rx=-0.2)
    m.ball('stone', 0.108, 0, 0.535, -0.005, s=(0.9, 0.95, 1.02), seg=12, lump=0.08)

@model
def lion(m):  # small bronze lion head-ish ornament -> a crouching lion
    m.box('gold', 0.3, 0.04, 0.5, b=0.01, seg=1)
    m.ball('gold', 0.13, 0, 0.15, -0.03, s=(0.9, 0.85, 1.6), seg=12)
    m.ball('gold', 0.12, 0, 0.27, 0.14, seg=12, lump=0.2); m.ball('gold', 0.07, 0, 0.26, 0.23, s=(1, 1, 1.1), seg=10)
    for sx in (-1, 1): m.tube('gold', [(sx * 0.07, 0.08, 0.1), (sx * 0.07, 0.07, 0.26)], 0.035, seg=6)

# ------------------------------------------------------------ villa specifics
@model
def piano(m):  # grand, keyboard at +z. 1.5 x 2.0
    out_ = [(-0.75, 0.75), (0.75, 0.75), (0.75, 0.2)] + [(p.x, p.y) for p in spline([(0.75, 0.2), (0.55, -0.3), (0.2, -0.6), (0.05, -1.0), (-0.3, -1.2), (-0.65, -1.05), (-0.75, -0.6)], 16)][1:]
    m.ext('dark', out_, 0.32, 0, 0.82, 0, rx=PI / 2, b=0.01)
    inner = [(x * 0.93, y * 0.95) for x, y in out_]
    m.ext('gold', inner, 0.01, 0, 0.985, 0, rx=PI / 2)
    m.push(-0.75, 0.99, 0, rz=0.6); m.ext('dark', out_, 0.025, 0.75, 0, 0, rx=PI / 2); m.pop()
    m.tube('dark', [(0.6, 0.98, 0.2), (0.45, 1.85, 0.2)], 0.012, seg=5)
    m.box('dark', 1.5, 0.12, 0.3, 0, 0.6, 0.88, b=0.01, seg=1)
    m.box('white', 1.3, 0.03, 0.16, 0, 0.72, 0.93, b=0)
    for i in range(36):
        if i % 7 in (2, 6): continue
        m.box('dark', 0.014, 0.02, 0.1, -0.63 + i * 0.036 + 0.018, 0.745, 0.9, b=0)
    m.box('dark', 0.8, 0.25, 0.02, 0, 1.0, 0.55, b=0.005, seg=1, rx=-0.25)
    for x, z in ((-0.62, 0.7), (0.62, 0.7), (-0.35, -0.95)): m.lathe('dark', [(0.04, 0.05), (0.07, 0.66)], x, 0, z, seg=8); m.ball('brass', 0.04, x, 0.04, z, seg=6)
    m.box('dark', 0.25, 0.5, 0.05, 0, 0.15, 0.6, b=0.01, seg=1); m.box('brass', 0.2, 0.02, 0.1, 0, 0.12, 0.66, b=0)

@model
def pbench(m):
    m.cushion('dark', 0.8, 0.1, 0.36, 0, 0.42, 0, puff=0.05, n=3)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box('dark', 0.05, 0.43, 0.05, sx * 0.35, 0, sz * 0.14, b=0.008, seg=1)

@model
def tub(m):  # freestanding oval tub 1.0 x 2.0
    prof = [(0, 0.02), (0.36, 0.02), (0.44, 0.15), (0.5, 0.6), (0.47, 0.62), (0.44, 0.58), (0.38, 0.2), (0.3, 0.12), (0, 0.12)]
    m.lathe('ceramic', prof, seg=40, s=(1, 1, 2.0))
    m.curve('metal', [(0.6, 0, 0), (0.6, 0.8, 0), (0.55, 0.95, 0), (0.4, 0.9, 0)], 0.02, n=10)

@model
def toilet(m):
    m.lathe('ceramic', [(0.12, 0), (0.11, 0.2), (0.19, 0.36), (0.19, 0.42), (0, 0.43)], 0, 0, 0.08, seg=18, s=(1, 1, 1.3))
    m.box('ceramic', 0.42, 0.4, 0.2, 0, 0.4, -0.22, b=0.03)

@model
def bucket(m):  # champagne bucket
    m.lathe('metal', [(0.09, 0), (0.12, 0.22), (0.125, 0.23), (0.115, 0.23), (0.085, 0.02)], seg=18)

@model
def bottle(m): m.lathe('accent', [(0.04, 0), (0.042, 0.18), (0.016, 0.25), (0.015, 0.32), (0, 0.32)], seg=10); m.cyl('white', 0.0435, 0.08, 0, 0.06, 0, seg=10, cap=False)

@model
def bottle2(m): m.box('accent', 0.09, 0.18, 0.06, b=0.012, seg=1); m.cyl('accent', 0.016, 0.08, 0, 0.18, 0, seg=8); m.cyl('gold', 0.018, 0.03, 0, 0.25, 0, seg=8); m.box('white', 0.07, 0.08, 0.004, 0, 0.05, 0.031, b=0)

@model
def can(m): m.lathe('accent', [(0.028, 0), (0.033, 0.01), (0.033, 0.11), (0.027, 0.122), (0, 0.122)], seg=10)

@model
def glassw(m): m.lathe('glass', [(0.035, 0), (0.004, 0.01), (0.004, 0.09), (0.04, 0.13), (0.035, 0.21)], seg=10, cap=False)

@model
def swing(m):  # twisted sheet swing hanging 3.4 m
    for sx in (-1, 1):
        pts = [(sx * 0.35 + 0.02 * math.sin(i), 3.4 - i * 0.24, 0.02 * math.cos(i * 1.3)) for i in range(13)]
        m.tube('linen', pts, 0.05, radii=[0.04 + 0.02 * ((i * 7) % 3) / 2 for i in range(13)], seg=7)
    m.curve('linen', [(-0.35, 0.55, 0), (0, 0.42, 0), (0.35, 0.55, 0)], 0.06, n=8, flat=2.0)
    m.curve('accent', [(0.3, 0.6, 0.02), (0.1, 0.5, 0.1), (-0.1, 0.2, 0.12), (-0.15, 0.02, 0.2)], 0.05, n=8, flat=0.3)

@model
def robe(m):  # hanging on a hook at origin height 1.8, back to wall at z=0
    m.body('linen', [(0.6, 0.26, 0.07, 0, 0.08), (1.0, 0.22, 0.08, 0, 0.09), (1.2, 0.2, 0.08, 0, 0.09), (1.55, 0.25, 0.08, 0, 0.09), (1.7, 0.12, 0.06, 0, 0.07), (1.8, 0.04, 0.03, 0, 0.04)], seg=18, fold=7, famp=0.1)
    for sx in (-1, 1): m.tube('linen', [(sx * 0.2, 1.58, 0.09), (sx * 0.3, 1.3, 0.1), (sx * 0.3, 1.0, 0.12)], 0.07, seg=8)

@model
def towel(m): m.cushion('linen', 0.4, 0.08, 0.3, puff=0.05, n=3, wr=0.005)

@model
def garment(m):  # clothes dropped on the floor
    m.sheet('cloth', 12, 12, lambda u, v: ((u - 0.5) * 0.8 * (0.8 + 0.2 * math.sin(v * 9)), 0.01 + abs(noise.noise(Vector((u * 4, v * 4, 0)))) * 0.12 * math.sin(u * PI) * math.sin(v * PI), (0.5 - v) * 0.7))

@model
def suit(m):  # on a hanger, hook at origin
    m.tube('metal', [(0, 0, 0), (0, -0.08, 0)], 0.005, seg=4); m.tube('wood', [(-0.2, -0.16, 0), (0, -0.08, 0), (0.2, -0.16, 0)], 0.012, seg=5)
    m.body('cloth', [(-0.9, 0.24, 0.05), (-0.5, 0.21, 0.06), (-0.2, 0.24, 0.06), (-0.12, 0.1, 0.04)], seg=14)
    for sx in (-1, 1): m.tube('cloth', [(sx * 0.22, -0.2, 0), (sx * 0.27, -0.5, 0), (sx * 0.27, -0.8, 0.02)], 0.05, seg=7)
    m.ext('white', [(-0.07, -0.13), (0.07, -0.13), (0, -0.4)], 0.01, 0, 0, 0.058)

@model
def mirror3(m):  # three-way fitting mirror handled in JS; this is a cheval mirror
    for sx in (-1, 1): m.box('wood', 0.05, 1.7, 0.05, sx * 0.42, 0, 0); m.box('wood', 0.06, 0.05, 0.5, sx * 0.42, 0, 0)
    m.box('gold', 0.76, 1.5, 0.04, 0, 0.25, 0, b=0.015)

# ------------------------------------------------------------ service and street
@model
def gurney(m):  # along x, 2.0 x 0.8
    m.box('metal', 1.9, 0.05, 0.7, 0, 0.68, 0, b=0.01, seg=1); m.cushion('accent', 1.9, 0.12, 0.7, 0, 0.72, 0, puff=0.05, n=4)
    m.cushion('linen', 0.4, 0.1, 0.55, -0.7, 0.82, 0, puff=0.3, pinch=0.5, n=3)
    for sx in (-1, 1):
        for sz in (-1, 1): m.tube('metal', [(sx * 0.8, 0.12, sz * 0.3), (sx * 0.8, 0.7, sz * 0.3)], 0.018, seg=6); m.cyl('dark', 0.06, 0.04, sx * 0.8, 0.06, sz * 0.3 - 0.02, rx=PI / 2, seg=10)
        m.tube('metal', [(sx * 0.8, 0.2, -0.3), (sx * 0.8, 0.2, 0.3)], 0.018, seg=6)
    for sz in (-1, 1):
        m.tube('metal', [(-0.8, 0.2, sz * 0.3), (0.8, 0.2, sz * 0.3)], 0.018, seg=6)
        m.tube('metal', [(-0.5, 0.72, sz * 0.37), (-0.5, 1.0, sz * 0.37), (0.5, 1.0, sz * 0.37), (0.5, 0.72, sz * 0.37)], 0.012, seg=5)

@model
def hbed(m):  # hospital bed, head -z, 1.0 x 2.1, top 0.72
    m.box('white', 0.95, 0.1, 2.0, 0, 0.48, 0, b=0.02, seg=1); m.cushion('linen', 0.9, 0.16, 1.95, 0, 0.56, 0, puff=0.02, n=4)
    m.cushion('accent2', 0.96, 0.06, 1.2, 0, 0.69, 0.38, puff=0.05, n=4, wr=0.01)
    m.cushion('linen', 0.6, 0.12, 0.4, 0, 0.7, -0.72, puff=0.3, pinch=0.5, n=4)
    m.box('accent', 1.0, 0.6, 0.05, 0, 0.5, -1.04, b=0.02); m.box('accent', 1.0, 0.45, 0.05, 0, 0.45, 1.04, b=0.02)
    for sx in (-1, 1):
        m.box('white', 0.03, 0.22, 0.8, sx * 0.5, 0.68, -0.4, b=0.012, seg=1)
        for sz in (-1, 1): m.box('metal', 0.05, 0.4, 0.05, sx * 0.38, 0.1, sz * 0.8, b=0); m.cyl('dark', 0.06, 0.04, sx * 0.38, 0.06, sz * 0.8, rz=PI / 2, seg=10)

@model
def ivpole(m):
    for i in range(5): a = i / 5 * TAU; m.tube('metal', [(0, 0.08, 0), (math.sin(a) * 0.28, 0.04, math.cos(a) * 0.28)], 0.012, seg=4)
    m.cyl('metal', 0.012, 1.9, 0, 0.06, 0, seg=6); m.tube('metal', [(-0.15, 1.95, 0), (0.15, 1.95, 0)], 0.008, seg=4)
    m.cushion('glass', 0.12, 0.2, 0.04, 0.12, 1.7, 0, n=2)

@model
def wheelchair(m):
    for sx in (-1, 1):
        m.tube('dark', [(sx * 0.3, 0.32 + math.sin(a / 20 * TAU) * 0.3, -0.1 + math.cos(a / 20 * TAU) * 0.3) for a in range(21)], 0.02, seg=5, cap=False)
        for k in range(4): a = k / 4 * PI; m.tube('metal', [(sx * 0.3, 0.32 + math.sin(a) * 0.3, -0.1 + math.cos(a) * 0.3), (sx * 0.3, 0.32 - math.sin(a) * 0.3, -0.1 - math.cos(a) * 0.3)], 0.005, seg=3, cap=False)
        m.tube('metal', [(sx * 0.25, 0.95, -0.4), (sx * 0.25, 0.95, -0.28), (sx * 0.25, 0.5, -0.22), (sx * 0.25, 0.5, 0.22), (sx * 0.25, 0.12, 0.25)], 0.013, seg=5)
        m.tube('metal', [(sx * 0.25, 0.5, -0.22), (sx * 0.25, 0.25, -0.2), (sx * 0.25, 0.25, 0.24)], 0.013, seg=5)
        m.tube('metal', [(sx * 0.25, 0.5, 0.15), (sx * 0.25, 0.72, 0.15), (sx * 0.25, 0.72, -0.25)], 0.013, seg=5)
        m.cyl('dark', 0.08, 0.03, sx * 0.25, 0.08, 0.25, rz=PI / 2, seg=10)
    m.box('cloth', 0.48, 0.03, 0.44, 0, 0.48, 0, b=0.01, seg=1); m.box('cloth', 0.48, 0.4, 0.03, 0, 0.52, -0.24, b=0.01, seg=1, rx=-0.12)

@model
def cart(m):  # wire utility cart 1.2 x 0.6 x 1.6 along x
    for sx in (-1, 1):
        for sz in (-1, 1): m.cyl('metal', 0.014, 1.5, sx * 0.6, 0.1, sz * 0.3, seg=6); m.ball('dark', 0.05, sx * 0.6, 0.05, sz * 0.3, seg=6)
    for j in range(4):
        y = 0.2 + j * 0.45; m.box('metal', 1.22, 0.02, 0.62, 0, y, 0, b=0)
        if j < 3:
            for i in range(3):
                if random.random() < 0.8: m.box(random.choice(['white', 'accent', 'accent2', 'linen']), 0.34, R(0.15, 0.32), 0.45, -0.4 + i * 0.4, y + 0.02, 0, b=0.015, seg=1)

@model
def laundry(m):  # 1.2 x 0.8
    m.box('cloth', 1.1, 0.75, 0.7, 0, 0.2, 0, b=0.05)
    for sx in (-1, 1):
        for sz in (-1, 1): m.cyl('metal', 0.015, 0.9, sx * 0.57, 0.1, sz * 0.37, seg=6); m.ball('dark', 0.05, sx * 0.55, 0.05, sz * 0.35, seg=6)
    for i in range(7): m.ball('linen', 0.2, R(-0.35, 0.35), 0.95, R(-0.15, 0.15), s=(1.2, 0.6, 1), seg=8, lump=0.3)

@model
def crate(m):
    m.box('wood2', 1, 1, 1, b=0.01, seg=1)
    for y in (0.02, 0.86):
        m.box('wood2', 1.03, 0.12, 1.03, 0, y, 0, b=0.005, seg=1)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box('wood2', 0.12, 1.0, 0.12, sx * 0.455, 0, sz * 0.455, b=0.005, seg=1)

@model
def pump(m):  # fuel dispenser facing +-x, 0.6 x 1.0 footprint
    m.box('white', 0.5, 1.9, 1.0, b=0.03); m.box('accent', 0.54, 0.35, 1.04, 0, 1.9, 0, b=0.03); m.box('accent2', 0.52, 0.5, 1.02, 0, 0.05, 0, b=0.01, seg=1)
    for sx in (-1, 1):
        m.box('dark', 0.02, 0.6, 0.8, sx * 0.255, 1.05, 0, b=0)
        m.box('shade', 0.02, 0.16, 0.4, sx * 0.265, 1.42, 0, b=0)
        for i in range(3): m.box(['accent', 'accent2', 'gold'][i], 0.03, 0.08, 0.14, sx * 0.265, 1.15, -0.25 + i * 0.25, b=0.005, seg=1)
        m.box('dark', 0.08, 0.25, 0.1, sx * 0.29, 0.75, 0.35, b=0.02, seg=1)
        m.curve('dark', [(sx * 0.26, 1.7, 0.45), (sx * 0.4, 0.9, 0.7), (sx * 0.4, 0.25, 0.6), (sx * 0.3, 0.75, 0.36)], 0.018, n=12, seg=5)

@model
def umbrella(m):
    m.cyl('wood2', 0.025, 2.6, seg=8); m.lathe('iron', [(0.25, 0), (0.25, 0.05), (0.05, 0.08)], seg=12)
    n = 8
    for i in range(n):
        a0, a1 = i / n * TAU, (i + 1) / n * TAU
        def f(u, v, a0=a0, a1=a1):
            p0 = Vector((math.sin(a0), 0, math.cos(a0))); p1 = Vector((math.sin(a1), 0, math.cos(a1))); d = p0.lerp(p1, u) * 1.5 * v
            return (d.x, 2.6 - 0.5 * v ** 1.2 - math.sin(u * PI) * 0.06 * v, d.z)
        m.sheet('cloth' if i % 2 else 'cloth2', 3, 4, lambda u, v: f(u, v))
        m.sheet('cloth' if i % 2 else 'cloth2', 3, 1, lambda u, v: (lambda p: (p[0], p[1] - (1 - v) * 0.15, p[2]))(f(u, 1)))

@model
def streetlamp(m):
    m.lathe('iron', [(0.16, 0), (0.14, 0.6), (0.08, 0.8), (0.06, 7)], seg=10)
    m.curve('iron', [(0, 6.8, 0), (0, 7.4, 0.6), (0, 7.5, 2.0)], 0.05, n=6, seg=6)
    m.box('iron', 0.35, 0.12, 0.7, 0, 7.42, 2.2, b=0.04, seg=1); m.box('shade', 0.28, 0.03, 0.6, 0, 7.4, 2.2, b=0)

@model
def postlamp(m):  # ornamental
    m.lathe('iron', [(0.18, 0), (0.16, 0.5), (0.08, 0.7), (0.05, 3.2), (0.1, 3.3)], seg=10)
    m.ball('shade', 0.22, 0, 3.5, 0, seg=12)

@model
def podium(m):  # valet stand
    m.box('wood', 0.9, 1.05, 0.55, b=0.02); m.box('gold', 0.94, 0.04, 0.6, 0, 1.05, 0, b=0.01, seg=1)
    m.box('wood', 0.9, 0.05, 0.5, 0, 1.12, 0, rx=0.25, b=0.01, seg=1); m.box('gold', 0.6, 0.5, 0.02, 0, 0.35, 0.28, b=0.005, seg=1)

@model
def goat(m):
    m.ball('fur', 0.25, 0, 0.62, 0, s=(0.8, 0.9, 1.7), seg=12, lump=0.05)
    for sx in (-1, 1):
        for sz in (-1, 1): m.tube('fur', [(sx * 0.11, 0.55, sz * 0.28), (sx * 0.11, 0.25, sz * 0.28), (sx * 0.11, 0.03, sz * 0.3)], 0.05, r1=0.03, seg=6); m.cyl('dark', 0.035, 0.05, sx * 0.11, 0, sz * 0.3, seg=6)
    m.tube('fur', [(0, 0.68, 0.32), (0, 0.95, 0.48)], 0.11, r1=0.08, seg=8)
    m.ball('fur', 0.1, 0, 1.0, 0.55, s=(0.85, 0.9, 1.5), seg=10, rx=0.4)
    for sx in (-1, 1):
        m.curve('wood2', [(sx * 0.05, 1.07, 0.5), (sx * 0.08, 1.2, 0.42), (sx * 0.1, 1.22, 0.32)], 0.025, r1=0.008, n=5, seg=5)
        m.ball('fur', 0.06, sx * 0.13, 1.02, 0.48, s=(1.4, 0.4, 0.7), seg=6); m.ball('dark', 0.015, sx * 0.075, 1.03, 0.58, seg=5)
        m.ext('accent', [(0, 0), (sx * 0.09, 0.05), (sx * 0.09, -0.05)], 0.03, 0, 0.78, 0.52)
    m.ball('fur', 0.04, 0, 0.86, 0.62, s=(0.7, 1.6, 0.7), seg=6); m.ball('fur', 0.05, 0, 0.78, -0.42, seg=6)

@model
def hvacfan(m):
    m.cyl('dark', 0.08, 0.08, seg=10)
    for i in range(5): m.push(ry=i / 5 * TAU); m.box('steel', 0.18, 0.01, 0.45, 0, 0.04, 0.28, b=0, rz=0.4); m.pop()

@model
def monitor(m):
    m.box('dark', 0.55, 0.34, 0.03, 0, 0.12, 0, b=0.008, seg=1); m.box('dark', 0.05, 0.14, 0.03, 0, 0, -0.03, b=0); m.box('dark', 0.2, 0.015, 0.16, 0, 0, -0.02, b=0.005, seg=1)

for f in todo:
    m = Model(f.__name__); f(m); out.append(m.finish())

hgb.export('morning/kit.glb', out, export_yup=True)
print(len(out), 'models', sum(len(o.data.polygons) for o in out), 'faces')
