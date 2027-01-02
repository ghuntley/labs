"""Drones, ships, vehicles and creatures. Forward is +z."""
import math
import numpy as np
from kit import *
from build import model, Mat, Sculpt, subsurf

AURA = Mat('#ffffff', 0.3, emit=2.5, tint=1)
GOLD = Mat('#c9a04e', 0.3, 1, d='metal'); BRASS = Mat('#a8783a', 0.35, 1, d='metal'); STEEL = Mat('#8a8e96', 0.35, 1, d='metal')
DARK = Mat('#24262c', 0.4, 0.7, d='metal'); GLASS = Mat('#101820', 0.08, 0.8); WHITE = Mat('#dcdcd8', 0.35, 0.1, d='panel')
HULL = Mat('#b8bcc4', 0.35, 0.6, d='panel', var=0.05); WOOD = Mat('#6a4630', 0.6, d='wood', var=0.1); CLOTH = Mat('#e8e0cc', 0.9, d='cloth', var=0.05)
TEAM = Mat('#d0d0d0', 0.4, 0.2, tint=1, d='metal'); LAMP = Mat('#ffd8a0', 0.3, emit=3); BLUE = Mat('#60a0ff', 0.3, emit=4); RED = Mat('#ff3020', 0.3, emit=3)


def rbox(m, c, size, mat, r=0.3, n=16):
    """Rounded box via superelliptic stack."""
    x, y, z = c; w, h, d = size[0] / 2, size[1] / 2, size[2] / 2; b = min(w, h, d) * r * 1.5
    secs = []
    prof = [(-h, b), (-h + b * 0.3, b * 0.3), (-h + b, 0), (h - b, 0), (h - b * 0.3, b * 0.3), (h, b)]
    return m.stack([(y + yy, w - i, d - i, x, z) for yy, i in prof], mat, n=n, pw=5, smooth=60)


# ------------------------------------------------------------------ drones (origin at centre)
@model('craft', ao=0.2, ground=None)
def chamlis(m):
    C = Mat('#8c8478', 0.75, 0.3, d='metal', var=0.12); C2 = Mat('#6e675e', 0.8, 0.3, d='metal', var=0.1)
    rbox(m, (0, 0, 0), (0.55, 1.5, 0.52), C, 0.25)
    rbox(m, (0, 0.42, 0), (0.565, 0.1, 0.535), GLASS, 0.2)
    m.box((0, 0.42, 0.268), (0.3, 0.025, 0.01), AURA, bev=0)
    for y in (-0.5, -0.1, 0.15): rbox(m, (0, y, 0), (0.558, 0.015, 0.528), C2, 0.1)
    rbox(m, (0, -0.28, 0.262), (0.3, 0.22, 0.01), C2, 0.1)
    for sx in (-1, 1): m.box((sx * 0.278, -0.2, 0), (0.01, 0.5, 0.03), AURA, bev=0)
    m.turn([(0.15, -0.76), (0, -0.77)][::-1], AURA, seg=12)


@model('craft', ao=0.08, ground=None)
def mawhrin(m):
    # an intricate old-fashioned spacecraft, enlarged a little for readability
    G = Mat('#a8a29a', 0.4, 0.5, d='panel'); B = Mat('#8a6040', 0.45, 0.5, d='metal')
    m.hull([(-0.2, 0.05, 0.04, 0), (-0.12, 0.08, 0.06, 0), (0.05, 0.075, 0.055, 0), (0.16, 0.04, 0.03, 0), (0.26, 0.004, 0.004, 0)], G, n=10, pw=3, smooth=40)
    m.sphere((0, 0.05, 0.06), 0.04, GLASS, seg=10, rings=6, sc=(1, 0.7, 1.8))
    s0 = len(m.parts)
    m.slab([(0.05, 0.05), (0.2, -0.12), (0.2, -0.18), (0.05, -0.14)], -0.008, 0.008, B, bev=0.003)
    m.cyl((0.11, -0.01, -0.22), (0.11, -0.01, 0.02), 0.028, G, seg=10, r1=0.015)
    m.cyl((0.11, -0.01, -0.225), (0.11, -0.01, -0.22), 0.022, AURA, seg=10)
    m.fin([(-0.2, 0), (-0.1, 0), (-0.22, 0.1)], 0.105, 0.115, B, bev=0)
    m.box((0.078, 0, -0.03), (0.012, 0.02, 0.14), AURA, bev=0); m.box((0.2, 0, -0.15), (0.012, 0.02, 0.06), AURA, bev=0)
    m.mirror_x(s0)
    m.fin([(-0.18, 0.04), (-0.02, 0.05), (-0.2, 0.14)], -0.006, 0.006, B, bev=0)
    m.cyl((0, 0, -0.21), (0, 0, -0.19), 0.035, AURA, seg=10)
    for k in range(4): m.box((0, -0.055, -0.1 + k * 0.05), (0.06, 0.02, 0.03), DARK, bev=0.004)


@model('craft', ao=0.05, ground=None)
def flere(m):
    W = Mat('#f0f0ec', 0.25, 0.2)
    m.sphere((0, 0, 0), 0.05, W, seg=14, rings=8, sc=(1, 0.6, 1)); m.sphere((0, 0, 0.045), 0.015, AURA, seg=8, rings=5)
    for i, r in enumerate((0.08, 0.115, 0.15)):
        m.grp(i + 1)
        m.turn([(r - 0.012, -0.012), (r + 0.012, -0.012), (r + 0.014, 0), (r + 0.012, 0.012), (r - 0.012, 0.012), (r - 0.012, -0.012)], W if i != 1 else Mat('#c8d0d8', 0.3, 0.6), seg=28)
        for k in range(3):
            with at(m, ry=k * 120 + i * 40): m.box((r, 0.013, 0), (0.02, 0.006, 0.03), AURA if k < 2 else DARK, bev=0)


@model('craft', ao=0.12, ground=None)
def flere_case(m):
    # the clumsy disguise casing
    C = Mat('#6e6a60', 0.6, 0.5, d='panel', var=0.15)
    rbox(m, (0, 0, 0), (0.5, 0.36, 0.42), C, 0.15)
    m.box((0, 0.04, 0.215), (0.3, 0.1, 0.02), GLASS, bev=0.01); m.box((0.06, 0.04, 0.228), (0.06, 0.05, 0.01), Mat('#ffb040', emit=2.5), bev=0)
    for k in range(5): m.box((0, -0.06 - k * 0.0, 0.214), (0.3, 0.012, 0.01), DARK, bev=0) if k == 0 else m.box((-0.12 + k * 0.06, -0.11, 0.214), (0.03, 0.06, 0.01), DARK, bev=0)
    for sx in (-1, 1):
        m.cyl((sx * 0.25, 0, 0), (sx * 0.31, 0, 0), 0.1, DARK, seg=12); m.cyl((sx * 0.31, 0, 0), (sx * 0.32, 0, 0), 0.06, BRASS, seg=10)
        m.box((sx * 0.18, -0.2, 0), (0.06, 0.05, 0.36), DARK, bev=0.01)
    m.cyl((0.15, 0.18, -0.1), (0.2, 0.42, -0.14), 0.008, STEEL, seg=5); m.sphere((0.2, 0.42, -0.14), 0.02, RED, seg=6, rings=4)
    m.box((-0.08, 0.2, 0.02), (0.2, 0.05, 0.2), C(col='#5a564e'), bev=0.01)
    m.tube([(-0.2, 0.1, -0.21), (-0.1, 0.25, -0.25), (0.1, 0.22, -0.24), (0.2, 0.05, -0.21)], 0.015, DARK, seg=6)


@model('craft', ao=0.1, ground=None)
def worthil(m):
    C = Mat('#8a929c', 0.45, 0.4, d='metal')
    m.blob((0, 0, 0), 0.2, C, sc=(1, 0.7, 1.25), amp=0.02, seg=18, rings=10)
    m.torus((0, 0, 0), 0.2, 0.015, DARK, seg=24, n=6)
    m.sphere((0, 0.02, 0.23), 0.05, GLASS, seg=10, rings=6); m.sphere((0, 0.02, 0.275), 0.018, Mat('#80ff90', emit=2), seg=6, rings=4)


@model('craft', ao=0.1, ground=None)
def drone(m):
    rbox(m, (0, 0, 0), (0.6, 0.3, 0.4), Mat('#c8ccd0', 0.35, 0.4, d='metal'), 0.4)
    rbox(m, (0, 0, 0), (0.61, 0.04, 0.41), AURA, 0.2)
    m.box((0, 0.07, 0.2), (0.25, 0.04, 0.01), GLASS, bev=0)


@model('craft', ao=0.1, ground=None)
def remote(m):
    e = 0.2; C = [V(x, y, z) for x in (-e, e) for y in (-e, e) for z in (-e, e)]
    for i, a in enumerate(C):
        m.box(a, (0.06, 0.06, 0.06), STEEL, bev=0.01)
        for b in C[i + 1:]:
            if (a != b).sum() == 1: m.cyl(a, b, 0.018, Mat('#c8d0dc', 0.3, 0.5), seg=6)
    m.cyl(C[0], C[7], 0.008, DARK, seg=4); m.cyl(C[1], C[6], 0.008, DARK, seg=4)
    m.grp(1); m.sphere((0, 0, 0), 0.1, AURA, seg=12, rings=8); m.box((0.1, 0.05, 0), (0.08, 0.12, 0.1), DARK, bev=0.01); m.box((-0.08, -0.08, 0.06), (0.1, 0.06, 0.1), BRASS, bev=0.01)


@model('craft', ao=0.05, ground=None)
def tray(m):
    m.turn([(0, 0), (0.3, 0), (0.34, 0.04), (0.32, 0.04), (0.3, 0.015), (0, 0.015)], STEEL, seg=20)
    for k in range(3):
        a = k * 2.1; m.turn([(0, 0.015), (0.03, 0.015), (0.005, 0.03), (0.005, 0.1), (0.04, 0.14), (0.04, 0.2), (0, 0.2)], Mat('#c08040', 0.1, 0.3), c=(0.15 * math.cos(a), 0, 0.15 * math.sin(a)), seg=8)


@model('craft', ao=0.05, ground=None)
def missile(m):
    m.lathe([(-0.4, 0), (-0.4, 0.07), (0.2, 0.07), (0.35, 0.04), (0.45, 0)], WHITE, axis='z', seg=10)
    m.lathe([(0.05, 0.072), (0.12, 0.072)], RED, axis='z', seg=10)
    m.lathe([(-0.41, 0), (-0.41, 0.05)], Mat('#ff8030', emit=5), axis='z', seg=8)
    for k in range(4):
        with at(m, rz=45 + k * 90): m.slab([(0.05, -0.2), (0.18, -0.36), (0.18, -0.42), (0.05, -0.4)], -0.006, 0.006, DARK, bev=0)


# ------------------------------------------------------------------ ships
@model('craft', ao=1.5, ground=None)
def limiting(m):
    # GOU Limiting Factor, 30 units long: pointed nose, three long blisters, five fat waist blisters, blunt rear
    H = Mat('#c8ccd2', 0.32, 0.55, d='panel', var=0.04); H2 = Mat('#9aa0aa', 0.35, 0.55, d='panel'); BL = Mat('#2a3444', 0.12, 0.8)
    prof = [(-15, 0), (-15, 2.0), (-14.6, 2.3), (-8, 2.6), (0, 2.5), (6, 2.0), (11, 1.1), (15, 0.05), (15.2, 0)]
    m.lathe(prof, H, axis='z', seg=40, smooth=50)
    for z in (-12, -9.5, 3): m.lathe([(z, 2.56 if z < 0 else 2.3), (z + 0.15, 2.62 if z < 0 else 2.34), (z + 0.3, 2.56 if z < 0 else 2.26)], H2, axis='z', seg=40)
    for k in range(3):
        with at(m, rz=90 + k * 120):
            m.hull([(1.0, 0.1, 0.1, 0, 2.3), (3, 1.0, 1.1, 0, 2.6), (6, 1.05, 1.15, 0, 2.4), (9.5, 0.65, 0.75, 0, 1.7), (12.8, 0.05, 0.05, 0, 0.7)], BL, n=16, smooth=70)
            m.hull([(3.4, 0.06, 0.25, 0, 3.62), (6, 0.07, 0.3, 0, 3.43), (9, 0.05, 0.15, 0, 2.47)], Mat('#ffd8a0', emit=1.2), n=8)
    for k in range(5):
        with at(m, rz=k * 72 + 18):
            m.hull([(-9.5, 0.2, 0.2, 0, 2.4), (-8.5, 1.3, 1.3, 0, 3.0), (-6.5, 1.8, 1.7, 0, 3.4), (-4, 1.85, 1.75, 0, 3.45), (-1.8, 1.4, 1.4, 0, 3.1), (0.3, 0.2, 0.2, 0, 2.4)], H2, n=16, smooth=70)
            m.hull([(-7.5, 0.05, 0.12, 0, 4.75), (-5, 0.07, 0.16, 0, 5.28), (-2.5, 0.05, 0.12, 0, 4.85)], BLUE, n=6)
    m.lathe([(-15.05, 0), (-15.05, 1.6)], BLUE, axis='z', seg=32)
    m.torus((0, 0, -15), 1.8, 0.15, H2, seg=32, axis='z')
    for k in range(12):
        with at(m, rz=k * 30): m.box((2.45, 0, -12.5), (0.1, 0.25, 2.5), H2, bev=0.03)


@model('craft', ao=2, ground=None)
def cruiser(m):
    # Imperial battlecruiser: heavy, ornate, aggressive
    H = Mat('#4a4448', 0.45, 0.7, d='panel', var=0.08); H2 = Mat('#6a2a24', 0.45, 0.5, d='panel'); W = Mat('#ffb060', emit=2.5)
    m.hull([(-20, 3, 2.2, 0), (-16, 4.5, 3, 0), (-4, 4.5, 3, 0), (6, 3, 2.2, 0), (16, 1.6, 1.2, 0), (22, 0.3, 0.4, 0)], H, n=8, pw=4, smooth=20)
    m.hull([(-14, 2, 1, 3), (-6, 2.6, 1.6, 3.4), (4, 1.5, 1, 2.6), (10, 0.4, 0.3, 1.8)], H2, n=8, pw=4, smooth=20)
    m.box((0, 5.5, -9), (2.4, 2.5, 5), H, bev=0.2, top=0.7); m.box((0, 7.2, -9), (4.5, 1, 2.5), H2, bev=0.15); m.box((0, 7.2, -7.72), (3.6, 0.3, 0.1), W, bev=0)
    m.cyl((0, 7.5, -9.5), (0, 11, -10.5), 0.2, GOLD, seg=6, r1=0.03)
    s0 = len(m.parts)
    m.slab([(3, 2), (10, -10), (11, -18), (3, -16)], -0.6, 0.6, H, bev=0.2)
    m.slab([(4, -2), (9, -11), (9, -12), (4, -5)], 0.6, 0.7, GOLD, bev=0)
    m.hull([(-19, 1.2, 1.2, 0, 10.5), (-10, 1.4, 1.4, 0, 10.5), (-5, 0.2, 0.2, 0, 10.5)], H2, n=10)
    m.cyl((10.5, 0, -19.1), (10.5, 0, -18.9), 1.0, Mat('#ff7030', emit=4), seg=12)
    m.cyl((2.2, 0, -20.3), (2.2, 0, -19.5), 1.5, Mat('#ff7030', emit=4), seg=14)
    m.slab([(1.5, 14), (4, 20), (3.6, 21), (1, 17)], -0.2, 0.2, GOLD, bev=0.05)
    for k in range(10): m.box((4.52 if k < 6 else 4.5 - (k - 5) * 0.3, 0.6, -15 + k * 2), (0.1, 0.25, 1.2), W, bev=0)
    for k in range(4):
        m.cyl((6 + k, 0.6, -8 - k * 2), (6 + k, 1.3, -8 - k * 2), 0.6, H2, seg=8); m.cyl((6 + k, 1.1, -8 - k * 2), (6 + k, 1.2, -5 - k * 2), 0.12, DARK, seg=5)
    m.greeble(T(2.8, 2.8, -12), 2, 6, 0.6, [H, H2, DARK], n=14, seed=3, bev=0.05)
    m.mirror_x(s0)
    m.fin([(8, 1.5), (20, 0.4), (24, -0.5), (14, -1.5)], -0.2, 0.2, GOLD, bev=0.05)


@model('craft', ao=3, ground=None)
def gsv(m):
    # Little Rascal: 53 x 22 x 4, a slab carrying a park on its back
    H = Mat('#a8acb4', 0.4, 0.6, d='panel'); G = Mat('#4a7a3a', 0.9, d='leaf', var=0.3); rng = np.random.default_rng(3)
    out = chamfer([(-11, -26), (11, -26), (11, 20), (6, 27), (-6, 27), (-11, 20)], 3, 3)
    m.slab(out, -2, 2, H, bev=0.6)
    m.slab(inset(np.array(out) if area2(out) > 0 else np.array(out)[::-1], 1.5), 2, 2.2, G, bev=0.1)
    m.slab(chamfer([(-9, -22), (9, -22), (9, 18), (-9, 18)], 3, 2), -3.2, -2, H(col='#80848c'), bev=0.4)
    for k in range(26):
        x, z = rng.uniform(-8, 8), rng.uniform(-22, 20); r = rng.uniform(0.8, 2.5)
        if k < 3: m.turn([(r * 1.3, 2.1), (r * 0.3, 2.1 + r * 1.2), (0, 2.1 + r)], Mat('#5a4a44', 0.9, d='rock'), c=(x, 0, z), seg=10); m.turn([(r * 0.25, 2.15 + r), (0, 2.2 + r)], Mat('#ff6020', emit=4), c=(x, 0, z), seg=8)
        elif k < 7: m.turn([(r * 1.4, 2.25), (0, 2.25)], Mat('#2a6a9a', 0.1, 0.3), c=(x, 0, z), seg=14, sx=1.6)
        else: m.blob((x, 2.2, z), r, G(col='#3a6a34') if k % 4 else Mat('#d8d8e0', 0.9, d='rock'), sc=(1, 0.35, 1), seed=k, seg=8, rings=5)
    for sx in (-1, 1):
        for k in range(20): m.box((sx * 11.02, rng.uniform(-1, 1), -22 + k * 2.1), (0.1, 0.2, 1.4), LAMP if k % 3 else BLUE, bev=0)
    m.box((0, 0, -26.05), (14, 1.2, 0.1), BLUE, bev=0)


@model('craft', ao=1, ground=None)
def module(m):
    # Culture accommodation module
    H = Mat('#d8d4cc', 0.3, 0.3, d='panel')
    m.hull([(-6, 2.5, 1.2, 2), (-5, 3.6, 2, 2.2), (3, 3.6, 2, 2.2), (5.5, 2.8, 1.5, 2), (6.5, 1, 0.6, 1.8)], H, n=24, pw=3.5, smooth=60)
    m.hull([(-4.2, 3.6, 0.4, 2.4), (-3.8, 3.72, 0.55, 2.4), (3, 3.72, 0.55, 2.4), (5.4, 3.0, 0.5, 2.2), (6.5, 1.4, 0.3, 2.0)], Mat('#6a5030', 0.1, 0.5, emit=0.5), n=24, pw=6)
    for sx in (-1, 1):
        for z in (-3.5, 3): m.cyl((sx * 2.2, 0, z), (sx * 2, 1, z), 0.25, DARK, seg=8); m.cyl((sx * 2.2, 0, z), (sx * 2.2, 0.1, z), 0.5, DARK, seg=10)
    m.box((0, 0.25, -6.8), (1.6, 0.1, 2.4), STEEL, bev=0.02, R=rot('x', -12))
    m.box((0, 2, -6.02), (1.5, 1.8, 0.05), LAMP, bev=0)


@model('craft', ao=0.6, ground=None)
def aircar(m):
    # Culture flier
    H = Mat('#e0e0e0', 0.2, 0.4, tint=1)
    m.hull([(-2.6, 0.5, 0.2, 0.6), (-1.8, 1.1, 0.45, 0.65), (0.5, 1.2, 0.5, 0.65), (2.2, 0.7, 0.3, 0.55), (2.9, 0.1, 0.08, 0.5)], H, n=18, smooth=70)
    m.hull([(-1, 0.5, 0.2, 0.95), (-0.2, 0.8, 0.45, 1.0), (0.9, 0.7, 0.4, 0.98), (1.7, 0.2, 0.1, 0.85)], GLASS, n=14, smooth=70)
    s0 = len(m.parts); m.slab([(1, 0), (2.2, -1.6), (2.2, -2.1), (0.8, -1.8)], 0.55, 0.65, H, bev=0.03); m.mirror_x(s0)
    m.box((0, 0.6, -2.62), (0.8, 0.12, 0.05), BLUE, bev=0)


@model('craft', ao=0.6)
def groundcar(m):
    # long imperial groundcar
    H = Mat('#1c1c22', 0.25, 0.5, tint=0.6)
    m.hull([(-3, 0.9, 0.35, 0.75), (-2.6, 1.05, 0.45, 0.8), (2.4, 1.05, 0.42, 0.78), (3.1, 0.85, 0.3, 0.7)], H, n=16, pw=5, smooth=50)
    m.hull([(-2.2, 0.8, 0.2, 1.2), (-1.8, 0.9, 0.42, 1.35), (0.6, 0.9, 0.42, 1.35), (1.3, 0.85, 0.15, 1.2)], GLASS, n=16, pw=5)
    m.box((0, 1.78, -0.6), (1.5, 0.06, 2.3), H, bev=0.02)
    for sx in (-1, 1):
        for z in (-1.9, 1.9): m.cyl((sx * 0.85, 0.4, z), (sx * 1.12, 0.4, z), 0.4, Mat('#151515', 0.8), seg=14); m.cyl((sx * 1.12, 0.4, z), (sx * 1.14, 0.4, z), 0.22, GOLD, seg=10)
        m.box((sx * 1.06, 0.85, 0), (0.03, 0.05, 5), GOLD, bev=0); m.box((sx * 0.6, 0.8, 3.1), (0.35, 0.15, 0.05), LAMP, bev=0); m.box((sx * 0.6, 0.85, -3.02), (0.35, 0.12, 0.05), RED, bev=0)
        m.cyl((sx * 0.8, 1.1, 2.6), (sx * 0.8, 1.7, 2.6), 0.015, GOLD, seg=4); m.box((sx * 0.8, 1.6, 2.45), (0.01, 0.2, 0.3), Mat('#a01818', 0.8), bev=0)
    m.box((0, 0.75, 3.12), (0.7, 0.35, 0.05), GOLD, bev=0.01)


@model('craft', ao=0.6, ground=None)
def airvan(m):
    H = Mat('#d8d8d8', 0.45, 0.3, tint=1, d='panel')
    rbox(m, (0, 1.2, 0), (2.4, 2.0, 5), H, 0.3)
    m.box((0, 1.5, 2.5), (2.0, 0.7, 0.06), GLASS, bev=0.02); m.box((0, 2.3, 1), (1.4, 0.2, 0.4), RED, bev=0.03)
    for sx in (-1, 1):
        for z in (-1.6, 1.6): m.cyl((sx * 1.6, 0.6, z), (sx * 1.6, 1.1, z), 0.55, DARK, seg=14); m.turn([(0.4, 0.58), (0, 0.58)][::-1], Mat('#ff9040', emit=3), c=(sx * 1.6, 0, z), seg=12)
        m.box((sx * 1.21, 1.0, 0), (0.03, 0.25, 4.4), WHITE, bev=0)


@model('craft', ao=0.5, ground=None)
def plane(m):
    H = Mat('#e0e0e0', 0.35, 0.2, tint=1)
    m.hull([(-3.5, 0.08, 0.15, 0.2), (-1, 0.4, 0.45, 0), (1.5, 0.5, 0.5, 0), (2.2, 0.4, 0.4, 0)], H, n=12, smooth=60)
    m.sphere((0, 0.45, 0.2), 0.4, GLASS, seg=10, rings=6, sc=(0.8, 0.7, 1.8))
    m.slab(chamfer([(-5, 0.3), (5, 0.3), (5, 1.2), (0, 1.6), (-5, 1.2)], 0.3), -0.25, -0.12, H, bev=0.04)
    m.slab([(-1.7, -3.5), (1.7, -3.5), (1.2, -2.8), (-1.2, -2.8)], 0.2, 0.28, WHITE, bev=0.02)
    m.fin([(-3.5, 0.2), (-2.6, 0.2), (-3.3, 1.3), (-3.6, 1.3)], -0.04, 0.04, WHITE, bev=0.01)
    m.grp(1, (0, 0, 2.3)); m.box((0, 0, 2.3), (2.2, 0.14, 0.04), DARK, bev=0.01); m.cyl((0, 0, 2.2), (0, 0, 2.6), 0.2, STEEL, seg=8, r1=0.02)


@model('craft', ao=0.5, ground=None)
def glider(m):
    m.hull([(-3.5, 0.05, 0.1, 0.1), (0, 0.3, 0.35, 0), (1.8, 0.28, 0.3, 0), (2.6, 0.05, 0.05, -0.05)], WHITE, n=10, smooth=60)
    m.slab([(-8, -0.2), (8, -0.2), (8, 0.2), (0, 0.9)], 0.15, 0.22, TEAM, bev=0.02)
    m.fin([(-3.5, 0.1), (-2.9, 0.1), (-3.4, 1.1), (-3.7, 1.1)], -0.03, 0.03, TEAM, bev=0); m.box((0, 1.1, -3.5), (2.4, 0.05, 0.5), WHITE, bev=0.01)


@model('craft', ao=1.5, ground=None)
def dirigible(m):
    R = Mat('#b02820', 0.6, d='cloth', var=0.08)
    prof = [(z, 4 * math.sqrt(max(0, 1 - (z / 14) ** 2)) * (1 + 0.1 * z / 14)) for z in np.linspace(-14, 14, 16)]
    m.lathe(prof, R, axis='z', seg=24, smooth=70, mats=[R if i % 4 else GOLD for i in range(15)])
    for k in range(4):
        with at(m, rz=45 + 90 * k): m.slab([(2, -8), (5.5, -12), (5.5, -14), (1, -13)], -0.1, 0.1, CLOTH, bev=0.03)
    rbox(m, (0, -4.6, 1), (2, 1.4, 6), WOOD, 0.3); m.box((0, -4.5, 1), (2.05, 0.4, 5), LAMP, bev=0)


def sail(m, a, b, c, mat=CLOTH, bulge=0.4):
    a, b, c = V(a), V(b), V(c); n = 5; P = {}
    nrm = norm(np.cross(b - a, c - a))
    for i in range(n + 1):
        for j in range(n + 1 - i):
            u, v = i / n, j / n; w = 1 - u - v
            P[i, j] = a * w + b * u + c * v + nrm * bulge * 27 * u * v * w
    for i in range(n):
        for j in range(n - i):
            m.quad([P[i, j], P[i + 1, j], P[i, j + 1]], mat, True)
            if i + j < n - 1: m.quad([P[i + 1, j], P[i + 1, j + 1], P[i, j + 1]], mat, True)


@model('craft', ao=0.6, ground=None)
def sailboat(m):
    m.hull([(-3, 0.7, 0.4, 0.3), (-1, 1.2, 0.7, 0.2), (1.5, 1.0, 0.65, 0.25), (3.4, 0.05, 0.4, 0.5)], Mat('#e8e4dc', 0.4, tint=0.7), n=12, smooth=60)
    m.box((0, 0.85, -0.3), (1.6, 0.1, 4), WOOD, bev=0.03); m.box((0, 1.1, 0), (1, 0.4, 1.6), WHITE, bev=0.08)
    m.cyl((0, 0.8, 0.6), (0, 8, 0.6), 0.07, WOOD, seg=6)
    sail(m, (0, 1.8, 0.5), (0, 7.8, 0.5), (0, 1.8, -2.6)); sail(m, (0, 1.2, 3.2), (0, 6.8, 0.8), (0, 1.6, 1.0), bulge=0.3)


@model('craft', ao=1, ground=None)
def clipper(m):
    H = Mat('#3a2a20', 0.6, d='wood')
    m.hull([(-10, 1.8, 1.2, 0.8), (-6, 3, 1.8, 0.6), (4, 3, 1.8, 0.6), (9, 1.5, 1.5, 1), (12, 0.1, 0.8, 1.8)], H, n=14, smooth=60)
    m.box((0, 2.3, -0.5), (4.6, 0.2, 15), Mat('#a08060', 0.7, d='wood'), bev=0.05); m.box((0, 1.6, 0), (6.05, 0.25, 10), GOLD, bev=0)
    m.cyl((0, 2.5, 11), (0, 4, 16), 0.15, WOOD, seg=6)
    for z, h in ((-6, 13), (0, 16), (6, 14)):
        m.cyl((0, 2, z), (0, h, z), 0.2, WOOD, seg=6, r1=0.1)
        for k in range(3):
            y0 = 4 + k * (h - 5) / 3; y1 = y0 + (h - 5) / 3 - 0.4; w = 4 - k * 0.8
            m.cyl((-w, y1, z), (w, y1, z), 0.08, WOOD, seg=5)
            sail(m, (-w, y1, z), (w, y1, z), (w * 1.05, y0, z + 0.3), bulge=0.5); sail(m, (-w, y1, z), (w * 1.05, y0, z + 0.3), (-w * 1.05, y0, z + 0.3), bulge=0.5)


@model('craft', ao=0.8)
def train(m):
    # one carriage of the antique maglev
    H = Mat('#5a1e1e', 0.35, 0.3); C = Mat('#d8c8a0', 0.4)
    rbox(m, (0, 1.9, 0), (3, 2.8, 12), H, 0.15)
    m.hull([(-6.1, 1.5, 0.5, 3.3), (6.1, 1.5, 0.5, 3.3)], Mat('#3a3a40', 0.5, 0.4), n=16)
    for sx in (-1, 1):
        m.box((sx * 1.51, 2.2, 0), (0.02, 1.0, 11.4), C, bev=0); m.box((sx * 1.52, 1.5, 0), (0.03, 0.08, 11.6), GOLD, bev=0)
        for k in range(7): m.box((sx * 1.53, 2.25, -4.8 + k * 1.6), (0.03, 0.75, 1.1), Mat('#ffcf90', 0.2, emit=1.2), bev=0)
    m.box((0, 0.35, 0), (2.2, 0.4, 10), DARK, bev=0.05); m.box((0, 0.14, 0), (1.6, 0.04, 9), BLUE, bev=0)


@model('craft', ao=0.8)
def transit(m):
    m.hull([(-5, 0.3, 0.3, 1.4), (-4, 1.4, 1.3, 1.5), (4, 1.4, 1.3, 1.5), (5, 0.3, 0.3, 1.4)], WHITE, n=20, smooth=70)
    m.hull([(-3.5, 1.43, 0.4, 1.8), (3.5, 1.43, 0.4, 1.8)], Mat('#ffe0b0', 0.2, emit=1.0), n=20)


# ------------------------------------------------------------------ creatures
def legs(m, spec, mat, r, hoof=None):
    """spec: [(x, y, z, phase)] -> groups 1..n pivoting at the hip."""
    for i, (x, y, z) in enumerate(spec):
        m.grp(i + 1, (x, y, z)); sx = 1 if x > 0 else -1
        m.limb([(x, y + r * 0.5, z), (x + sx * r * 0.3, y * 0.55, z + r * 0.6), (x + sx * r * 0.2, y * 0.2, z - r * 0.2), (x + sx * r * 0.2, r * 0.5, z + r * 0.3)], [r * 1.25, r * 0.85, r * 0.6, r * 0.65], mat, seg=8, n=3)
        m.sphere((x + sx * r * 0.2, r * 0.4, z + r * 0.6), r * 0.75, hoof or mat, seg=8, rings=5, sc=(1, 0.6, 1.3))
    m.grp(0)


@model('craft', ao=0.5)
def troshae(m):
    # six-legged carnivore, golden with black stripes
    F = Mat('#c8902e', 0.7, d='stripe', var=0.1); D = Mat('#2a2018', 0.7, d='skin'); Bn = Mat('#e8dcc0', 0.4)
    sc = Sculpt(0.06)
    sc.ell((0, 1.2, 0.75), (0.55, 0.6, 0.65)).ell((0, 1.15, 0), (0.48, 0.48, 0.6)).ell((0, 1.18, -0.8), (0.52, 0.52, 0.55))
    sc.cap((0, 1.3, 1.2), (0, 1.5, 1.6), 0.42, 0.36).ell((0, 1.55, 1.9), (0.4, 0.36, 0.42)).cap((0, 1.45, 2.15), (0, 1.38, 2.5), 0.26, 0.2)
    sc.mesh(m, F, 2000)
    for k in range(9):
        z = -1.0 + k * 0.3; y = 1.62 + (0.14 if 0.3 < z < 1.3 else 0.05 if z < -0.4 else 0)
        m.cyl((0, y - 0.1, z), (0, y + 0.22, z - 0.18), 0.09, D, seg=5, r1=0.01)
    for sx in (-1, 1):
        m.cyl((sx * 0.25, 1.8, 1.75), (sx * 0.42, 2.15, 1.6), 0.12, D, seg=6, r1=0.01)
        m.sphere((sx * 0.24, 1.66, 2.22), 0.06, Mat('#ffe040', emit=2), seg=6, rings=4)
        m.cyl((sx * 0.14, 1.28, 2.5), (sx * 0.14, 1.05, 2.54), 0.04, Bn, seg=5, r1=0.003)
    m.sphere((0, 1.45, 2.68), 0.1, D, seg=8, rings=5)
    m.grp(7, (0, 1.3, -1.15)); m.limb([(0, 1.3, -1.1), (0, 1.2, -1.8), (0.1, 0.8, -2.4), (0.2, 0.9, -2.9)], [0.2, 0.14, 0.1, 0.05], F, seg=8)
    m.sphere((0.2, 0.9, -2.9), 0.1, D, seg=8, rings=5); m.grp(0)
    legs(m, [(sx * 0.36, 1.1, z) for z in (0.9, 0, -0.9) for sx in (-1, 1)], F, 0.19, D)
    m.extra = {'legs': 6}


@model('craft', ao=0.3)
def enumerator(m):
    # Styglian enumerator: slim, three-limbed, blond, waist-high, headless, with meaningful bulges
    F = Mat('#d8c088', 0.8, d='cloth', var=0.12)
    sc = Sculpt(0.03)
    sc.ell((0, 0.75, 0), (0.16, 0.24, 0.16)).ball((0.1, 0.9, 0.06), 0.09).ball((-0.09, 0.82, -0.08), 0.1).ball((0.02, 0.62, 0.13), 0.08).ball((-0.05, 0.98, 0.05), 0.07)
    sc.mesh(m, F, 900)
    legs(m, [(0.1 * math.cos(a), 0.62, 0.1 * math.sin(a)) for a in (0.5, 2.6, 4.7)], F, 0.045)
    m.extra = {'legs': 3}


@model('craft', ao=0.4)
def feyl(m):
    F = Mat('#b4b49a', 0.7, d='skin', var=0.15)
    sc = Sculpt(0.04); sc.ell((0, 0.95, 0), (0.28, 0.32, 0.6)).cap((0, 1.05, 0.45), (0, 1.5, 0.7), 0.17, 0.11).ell((0, 1.55, 0.85), (0.13, 0.14, 0.22))
    sc.mesh(m, F, 800)
    for sx in (-1, 1): m.limb([(sx * 0.05, 1.62, 0.7), (sx * 0.2, 1.9, 0.6), (sx * 0.3, 2.1, 0.4)], [0.02, 0.015, 0.004], Mat('#d8d0b0', 0.5), seg=5)
    legs(m, [(sx * 0.13, 0.9, z) for z in (0.35, -0.35) for sx in (-1, 1)], F, 0.075)
    m.extra = {'legs': 4}


@model('craft', ao=0.4)
def tzile(m):
    # jet black, sprawled asleep, with a thin trunk
    F = Mat('#18181c', 0.5, d='skin')
    sc = Sculpt(0.05); sc.ell((0, 0.35, 0), (0.4, 0.32, 0.7)).ell((0, 0.35, 0.8), (0.28, 0.26, 0.3))
    for sx in (-1, 1): sc.cap((sx * 0.3, 0.3, 0.4), (sx * 0.75, 0.12, 0.7), 0.12, 0.09).cap((sx * 0.3, 0.3, -0.45), (sx * 0.7, 0.12, -0.8), 0.13, 0.09)
    sc.mesh(m, F, 1000)
    m.limb([(0, 0.35, 1.05), (0.05, 0.2, 1.4), (0.3, 0.1, 1.6), (0.45, 0.12, 1.45)], [0.08, 0.06, 0.04, 0.03], F, seg=8)
    m.limb([(0, 0.35, -0.65), (0.2, 0.15, -1.2), (0.6, 0.08, -1.4)], [0.07, 0.04, 0.02], F, seg=6)
    for sx in (-1, 1):
        m.sphere((sx * 0.35, 0.45, 0.7), 0.22, F, seg=10, rings=6, sc=(1, 1, 0.2)); m.torus((sx * 0.5, 0.3, 0.72), 0.05, 0.012, GOLD, seg=10, n=4, axis='z')
        m.torus((sx * 0.62, 0.18, 0.62), 0.11, 0.02, GOLD, seg=12, n=4, axis='x')
    m.torus((0, 0.36, 0.58), 0.27, 0.03, Mat('#40c0ff', emit=1.5), seg=16, n=5, axis='z')


@model('craft', ao=0, ground=None)
def bird(m):
    F = Mat('#e0e0e0', 0.7, tint=1)
    m.hull([(-0.25, 0.01, 0.01, 0), (0, 0.06, 0.06, 0), (0.15, 0.04, 0.04, 0.02), (0.22, 0.005, 0.005, 0.02)], F, n=6)
    for i, sx in enumerate((-1, 1)):
        m.grp(i + 1, (0, 0, 0)); m.quad([(0, 0, 0.08), (sx * 0.4, 0.02, 0.0), (sx * 0.3, 0, -0.1), (0, 0, -0.08)], F, True)


@model('craft', ao=0, ground=None)
def fish(m):
    F = Mat('#c0d0e0', 0.15, 1, tint=0.6)
    m.hull([(-0.2, 0.01, 0.02, 0), (0, 0.04, 0.08, 0), (0.15, 0.02, 0.04, 0), (0.2, 0.005, 0.005, 0)], F, n=8)
    m.quad([(0, 0, -0.18), (0, 0.1, -0.32), (0, -0.1, -0.32)], F, True)


@model('craft', ao=0.5)
def exo(m):
    # the empty exoskeleton, still walking
    E = Mat('#5c6066', 0.38, 0.85, d='metal')
    m.torus((0, 1.0, 0), 0.2, 0.04, E, seg=14); m.torus((0, 1.4, 0), 0.22, 0.035, E, seg=14)
    m.box((0, 1.25, -0.2), (0.12, 0.6, 0.08), E, bev=0.02); m.box((0, 1.3, -0.28), (0.3, 0.35, 0.12), DARK, bev=0.03); m.box((0, 1.35, -0.345), (0.1, 0.05, 0.02), RED, bev=0)
    m.torus((0, 1.68, 0.02), 0.12, 0.02, E, seg=12, a0=0, a1=300)
    for sx in (-1, 1):
        m.cyl((sx * 0.25, 1.45, 0), (sx * 0.32, 1.15, 0.05), 0.03, E, seg=6); m.cyl((sx * 0.32, 1.15, 0.05), (sx * 0.3, 0.95, 0.3), 0.025, E, seg=6); m.sphere((sx * 0.32, 1.15, 0.05), 0.05, DARK, seg=8, rings=5)
    legs(m, [(-0.14, 0.98, 0), (0.14, 0.98, 0)], E, 0.05, DARK)
    m.extra = {'legs': 2}


# ------------------------------------------------------------------ hand props (grip at origin, pointing +z)
@model('craft', ao=0.05, ground=None)
def sword(m):
    m.cyl((0, 0, -0.12), (0, 0, 0.08), 0.018, Mat('#2a1a14', 0.6), seg=6); m.box((0, 0, 0.09), (0.2, 0.03, 0.03), GOLD, bev=0.008)
    m.loft([[(0.03 * w, 0, z), (0, 0.008, z), (-0.03 * w, 0, z), (0, -0.008, z)] for z, w in ((0.1, 1), (0.8, 0.8), (0.95, 0.05))], Mat('#d0d4dc', 0.2, 1), smooth=10)
    m.sphere((0, 0, -0.13), 0.028, GOLD, seg=8, rings=5)


@model('craft', ao=0.05, ground=None)
def gun(m):
    m.box((0, 0.06, 0.12), (0.05, 0.08, 0.4), DARK, bev=0.01); m.box((0, -0.02, 0), (0.04, 0.12, 0.06), DARK, bev=0.01)
    m.cyl((0, 0.07, 0.3), (0, 0.07, 0.55), 0.018, STEEL, seg=8); m.box((0, 0.105, 0.12), (0.02, 0.012, 0.2), RED, bev=0)
    m.box((0, 0.04, -0.2), (0.04, 0.1, 0.25), Mat('#5a5f66', 0.5, 0.3), bev=0.01)
