"""Fittings of the Hail Mary, Rocky's handiwork, Earth furniture and things worn."""
from common import *

P = 'gear'
FAB = Mat('#c9ccd0', 0.95, d='cloth', var=0.06)
PAD = Mat('#3a4250', 0.8, d='cloth', var=0.06)


# ------------------------------------------------------------------ aboard
@model(P, ao=0.4)
def bunk(m):
    """Oval hammock bed on pivots. Long axis x, mattress at 0.62."""
    m.stack([(0.42, 0.7, 0.25), (0.48, 0.95, 0.4), (0.6, 1.05, 0.46), (0.66, 1.06, 0.47), (0.66, 1.0, 0.42), (0.56, 0.95, 0.38)], PLASTIC, n=32, pw=2.6, smooth=60)
    rbox(m, (0, 0.6, 0), (1.9, 0.1, 0.74), FAB, 0.4, 20, 3)
    rbox(m, (-0.72, 0.68, 0), (0.32, 0.1, 0.5), CLOTH, 0.5, 14, 3)
    for s in (-1, 1):
        m.cyl((s * 1.12, 0, 0), (s * 1.12, 0.62, 0), 0.05, STEEL, seg=10)
        m.cyl((s * 1.02, 0.6, 0), (s * 1.18, 0.6, 0), 0.09, GREY, seg=14, bev=0.01)
        m.cyl((s * 1.12, 0, 0), (s * 1.12, 0.04, 0), 0.16, GREY, seg=14)
    for x in (-0.3, 0.35): m.box((x, 0.655, 0), (0.06, 0.012, 0.8), Mat('#4a5a78', 0.9, d='cloth'), bev=0)


@model(P, ao=0.3, ground=None)
def shroud(m):
    """A still form under a sheet."""
    S = Mat('#b8b4aa', 0.95, d='cloth', var=0.08)
    secs = [(-0.85, 0.05, 0.05), (-0.78, 0.12, 0.16), (-0.66, 0.13, 0.17), (-0.58, 0.1, 0.1), (-0.48, 0.26, 0.17), (-0.2, 0.25, 0.19), (0.05, 0.23, 0.16), (0.4, 0.19, 0.13), (0.7, 0.15, 0.1), (0.8, 0.14, 0.16), (0.88, 0.06, 0.05)]
    R = []
    for x, w, h in secs:
        a = np.linspace(0, math.pi, 13)
        R.append(np.column_stack([np.full(13, x), np.sin(a) * h, np.cos(a) * w * 1.15]))
    p = m.loft(R, S, smooth=80); crag(p, 0.012, 14, 2, (0, -0.2, 0))


@model(P, ao=0.15, ground=None)
def arm_base(m):
    m.turn([(0, -0.12), (0.16, -0.12), (0.2, -0.06), (0.3, -0.03), (0.3, 0)], STEEL, seg=20)
    m.torus((0, -0.1, 0), 0.17, 0.012, CYAN, seg=20, n=5)


@model(P, ao=0.1, ground=None)
def arm_seg(m):
    """Robot arm link, 0.8 long on +y."""
    m.cyl((-0.09, 0, 0), (0.09, 0, 0), 0.09, GREY, seg=16, bev=0.01)
    m.cyl((-0.1, 0, 0), (0.1, 0, 0), 0.05, DARK, seg=12)
    m.turn([(0, 0.05), (0.06, 0.06), (0.07, 0.15), (0.055, 0.65), (0.06, 0.75), (0, 0.78)], STEEL, seg=14)
    m.turn([(0.072, 0.3), (0.07, 0.36)], WHITE, seg=14)
    m.tube(bez([(0, 0.1, 0.07), (0.02, 0.4, 0.1), (0, 0.7, 0.06)], 4), 0.012, RUBBER, seg=5)


@model(P, ao=0.06, ground=None)
def arm_hand(m):
    m.sphere((0, 0, 0), 0.075, GREY, seg=12, rings=8)
    m.turn([(0, 0.04), (0.08, 0.06), (0.09, 0.12), (0.06, 0.15), (0, 0.15)], STEEL, seg=14)
    for i in range(6):
        a = i * math.pi / 3; c = V(math.cos(a) * 0.06, 0.13, math.sin(a) * 0.06); L = 0.08 + (i % 3) * 0.05
        m.cyl(c, c + V(math.cos(a) * 0.03, L, math.sin(a) * 0.03), 0.012, [STEEL, WHITE, DARK][i % 3], seg=6, r1=0.004)
    m.sphere((0, 0.16, 0), 0.02, RED, seg=8, rings=4)


@model(P, ao=0.15, ground=None)
def hatch(m):
    """Round hatch facing +z, centred on origin."""
    m.lathe([(-0.05, 0.62), (0.06, 0.62), (0.08, 0.58), (0.08, 0.5), (0.03, 0.48)], GREY, seg=32)
    m.lathe([(0.03, 0.49), (0.05, 0.45), (0.06, 0)], WHITE2, seg=32)
    m.torus((0, 0, 0.14), 0.22, 0.022, REDP, axis='z', seg=24, n=6)
    for i in range(4):
        a = i * math.pi / 2 + 0.4; m.cyl((0, 0, 0.14), (0.22 * math.cos(a), 0.22 * math.sin(a), 0.14), 0.015, STEEL, seg=6)
    m.cyl((0, 0, 0.05), (0, 0, 0.16), 0.05, STEEL, seg=10)
    for i in range(12):
        a = i * math.pi / 6; m.cyl((0.54 * math.cos(a), 0.54 * math.sin(a), 0.07), (0.54 * math.cos(a), 0.54 * math.sin(a), 0.1), 0.018, STEEL, seg=6)


@model(P, ao=0.3)
def seat(m):
    """Pilot's couch facing +z, cushion at 0.48."""
    m.turn([(0, 0), (0.28, 0), (0.26, 0.05), (0.08, 0.1), (0.07, 0.36), (0, 0.36)], STEEL, seg=16)
    m.box((0, 0.38, 0), (0.56, 0.08, 0.56), GREY, bev=0.02)
    rbox(m, (0, 0.46, 0.02), (0.5, 0.1, 0.52), PAD, 0.4)
    with at(m, (0, 0.45, -0.26), rx=-12):
        m.box((0, 0.42, -0.05), (0.56, 0.9, 0.07), GREY, bev=0.02); rbox(m, (0, 0.4, 0.02), (0.46, 0.72, 0.1), PAD, 0.4)
        rbox(m, (0, 0.95, 0.03), (0.28, 0.2, 0.12), PAD, 0.4)
        for s in (-1, 1): rbox(m, (s * 0.27, 0.35, 0.05), (0.08, 0.6, 0.18), PAD, 0.4); m.box((s * 0.12, 0.5, 0.075), (0.05, 0.55, 0.01), ORANGE, bev=0)
    for s in (-1, 1):
        m.box((s * 0.33, 0.66, 0.02), (0.08, 0.05, 0.42), DARK, bev=0.015); m.box((s * 0.33, 0.54, -0.1), (0.04, 0.24, 0.06), GREY, bev=0.01)
    m.cyl((0.33, 0.68, 0.18), (0.33, 0.8, 0.2), 0.018, BLACK, seg=8); m.sphere((0.33, 0.81, 0.2), 0.03, REDP, seg=8, rings=5)


@model(P, ao=0.3)
def console(m):
    """Sloped control desk, 1.4 wide, operator at +z."""
    m.fin([(-0.35, 0), (0.2, 0), (0.2, 0.7), (0.4, 0.78), (0.4, 0.84), (-0.05, 1.05), (-0.2, 1.6), (-0.35, 1.6)], -0.7, 0.7, WHITE2, bev=0.02)
    with at(m, (0, 0.95, 0.17), rx=-65):
        m.box((0, 0, 0.005), (1.3, 0.42, 0.02), DARK, bev=0.005)
        rng = np.random.default_rng(3)
        for i in range(14):
            for j in range(4):
                c = [GREENL, AMBER, PLASTIC, PLASTIC, REDP, GREY][rng.integers(6)]
                m.box((-0.58 + i * 0.089, -0.14 + j * 0.09, 0.02), (0.05, 0.04, 0.02), c, bev=0)
    with at(m, (0, 1.32, -0.12), rx=-15):
        for s in (-1, 1): m.box((s * 0.34, 0, 0.01), (0.62, 0.42, 0.03), BLACK, bev=0.01); m.box((s * 0.34, 0, 0.027), (0.56, 0.36, 0.005), SCREEN, bev=0)


@model(P, ao=0.3)
def labtable(m):
    m.box((0, 0.89, 0), (2.0, 0.05, 0.9), Mat('#3c4046', 0.35, 0.2), bev=0.01)
    m.box((0, 0.85, 0), (1.96, 0.04, 0.86), STEEL, bev=0.01)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box((sx * 0.9, 0.42, sz * 0.36), (0.06, 0.84, 0.06), STEEL, bev=0.01); m.box((sx * 0.9, 0.01, sz * 0.36), (0.14, 0.02, 0.14), GREY, bev=0)
    m.box((0.55, 0.6, 0), (0.6, 0.46, 0.7), WHITE2, bev=0.01)
    for i in range(3): m.box((0.55, 0.45 + i * 0.15, 0.355), (0.54, 0.13, 0.02), WHITE, bev=0.005); m.box((0.55, 0.47 + i * 0.15, 0.37), (0.16, 0.02, 0.02), STEEL, bev=0)
    m.box((-0.4, 0.2, 0), (1.0, 0.03, 0.7), GREY, bev=0.005)


@model(P, ao=0.3)
def sem(m):
    """Scanning electron microscope."""
    m.box((0, 0.45, 0), (1.1, 0.9, 0.7), WHITE, bev=0.02); m.box((0, 0.92, 0), (1.14, 0.04, 0.74), DARK, bev=0.01)
    m.box((-0.2, 1.12, -0.05), (0.42, 0.36, 0.42), STEEL, bev=0.03)
    m.turn([(0, 1.3), (0.13, 1.3), (0.13, 1.5), (0.09, 1.55), (0.09, 1.8), (0.12, 1.82), (0.12, 1.95), (0, 2.0)], ALU, c=(-0.2, 0, -0.05), seg=18)
    for a in (0.3, 2.2, 4): m.cyl((-0.2 + math.cos(a) * 0.2, 1.15, -0.05 + math.sin(a) * 0.2), (-0.2 + math.cos(a) * 0.36, 1.25, -0.05 + math.sin(a) * 0.36), 0.04, GREY, seg=10)
    m.box((0.32, 1.2, -0.15), (0.4, 0.3, 0.03), BLACK, bev=0.01); m.box((0.32, 1.2, -0.133), (0.36, 0.26, 0.005), SCREEN, bev=0); m.box((0.32, 1.0, -0.17), (0.05, 0.14, 0.05), GREY, bev=0)
    m.box((0, 0.6, 0.352), (0.9, 0.04, 0.01), BLUEP, bev=0)


@model(P, ao=0.25)
def printer(m):
    m.box((0, 0.4, 0), (0.7, 0.8, 0.6), WHITE2, bev=0.02)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box((sx * 0.32, 1.15, sz * 0.27), (0.04, 0.7, 0.04), DARK, bev=0.005)
    m.box((0, 1.52, 0), (0.7, 0.06, 0.6), WHITE2, bev=0.01)
    m.box((0, 0.9, 0), (0.45, 0.02, 0.4), DARK, bev=0); m.box((0, 1.3, 0), (0.62, 0.03, 0.03), STEEL, bev=0); m.box((0.05, 1.28, 0.03), (0.08, 0.1, 0.07), ORANGE, bev=0.01)
    m.turn([(0, 0.91), (0.07, 0.91), (0.05, 1.0), (0.07, 1.08), (0, 1.08)], ORANGE, seg=12)
    m.box((0.2, 0.65, 0.302), (0.16, 0.1, 0.01), SCREEN, bev=0)


@model(P, ao=0.3)
def mill(m):
    m.box((0, 0.5, 0), (1.2, 1.0, 0.8), Mat('#5a6a78', 0.5, 0.3, d='panel'), bev=0.03)
    m.box((0, 1.45, -0.3), (1.2, 0.9, 0.2), WHITE2, bev=0.02)
    for s in (-1, 1): m.box((s * 0.57, 1.45, 0), (0.06, 0.9, 0.8), WHITE2, bev=0.01)
    m.box((0, 1.93, 0), (1.2, 0.08, 0.8), WHITE2, bev=0.02)
    m.turn([(0, 1.0), (0.22, 1.0), (0.22, 1.1), (0, 1.1)], STEEL, seg=18); m.box((0, 1.15, 0), (0.16, 0.1, 0.12), ALU, bev=0.01)
    m.box((0, 1.7, -0.1), (1.1, 0.12, 0.14), GREY, bev=0.01); m.cyl((0.1, 1.4, 0), (0.1, 1.75, 0), 0.08, DARK, seg=12); m.cyl((0.1, 1.28, 0), (0.1, 1.4, 0), 0.015, STEEL, seg=6)
    m.box((0.45, 0.8, 0.41), (0.2, 0.25, 0.03), DARK, bev=0.01); m.sphere((0.45, 0.85, 0.43), 0.03, RED, seg=8, rings=4)
    m.box((0, 0.98, 0.405), (1.2, 0.04, 0.01), YELLOW, bev=0)


@model(P, ao=0.2)
def autoclave(m):
    m.box((0, 0.3, 0), (0.6, 0.6, 0.6), WHITE, bev=0.03)
    m.cyl((0, 0.32, 0.3), (0, 0.32, 0.36), 0.22, STEEL, seg=20, bev=0.02); m.torus((0, 0.32, 0.4), 0.1, 0.015, DARK, axis='z', seg=16, n=5)
    m.box((0.2, 0.55, 0.302), (0.12, 0.05, 0.01), GREENL, bev=0)


@model(P, ao=0.2)
def chamber(m):
    """Vacuum chamber on a stand."""
    m.box((0, 0.35, 0), (0.7, 0.7, 0.6), GREY, bev=0.02)
    m.sphere((0, 1.05, 0), 0.3, STEEL, seg=20, rings=12)
    for d in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, 0, 1)):
        c = V(0, 1.05, 0); d = V(d); m.cyl(c + d * 0.25, c + d * 0.42, 0.1, STEEL, seg=14); m.cyl(c + d * 0.42, c + d * 0.46, 0.14, ALU, seg=14)
    m.cyl((0, 1.05, 0.46), (0, 1.05, 0.47), 0.09, Mat('#80c0ff', 0.1, emit=0.8), seg=14)
    m.tube(bez([(0.3, 0.9, -0.1), (0.5, 0.7, -0.2), (0.36, 0.3, -0.1)], 4), 0.03, DARK, seg=6)


@model(P, ao=0.15)
def locker(m):
    m.box((0, 0.9, 0), (0.9, 1.8, 0.5), WHITE, bev=0.02)
    for i in range(3):
        y = 0.32 + i * 0.58
        m.box((0, y, 0.252), (0.82, 0.52, 0.02), WHITE2, bev=0.01); m.box((0.28, y, 0.27), (0.04, 0.14, 0.03), GREY, bev=0.005); m.box((-0.2, y + 0.15, 0.264), (0.2, 0.06, 0.005), [BLUEP, ORANGE, Mat('#3a8a5a')][i], bev=0)


@model(P, ao=0.2)
def stowage(m):
    """Soft white cargo cubes."""
    rng = np.random.default_rng(4)
    for i, (x, y, z) in enumerate([(-0.26, 0, 0), (0.26, 0, 0.02), (0, 0.42, 0)]):
        with at(m, (x, y, z), ry=rng.uniform(-6, 6)):
            rbox(m, (0, 0.21, 0), (0.5, 0.42, 0.45), FAB, 0.25)
            for s in (-0.13, 0.13): rbox(m, (s, 0.21, 0), (0.04, 0.43, 0.46), Mat('#8a8e96', 0.9, d='cloth'), 0.2, 8)
            m.box((0, 0.25, 0.228), (0.14, 0.08, 0.01), Mat('#c8b890'), bev=0)


@model(P, ao=0.2)
def duffel(m):
    C = Mat('#7a6a50', 0.95, d='cloth', var=0.2, tint=0.5)
    p = m.hull([(-0.45, 0.05, 0.05, 0.18), (-0.4, 0.2, 0.17, 0.18), (0, 0.23, 0.2, 0.2), (0.4, 0.2, 0.17, 0.18), (0.45, 0.05, 0.05, 0.18)], C, n=14, smooth=70); crag(p, 0.02, 12, 1)
    for z in (-0.2, 0.2): m.torus((0, 0.19, z), 0.215, 0.015, XENO3, axis='z', seg=14, n=4)


@model(P, ao=0.1)
def laptop2(m):
    """Two laptops taped back to back."""
    for s in (1, -1):
        with at(m, ry=0 if s > 0 else 180):
            m.box((0, 0.012, 0.13), (0.34, 0.022, 0.24), GREY, bev=0.005); m.box((0, 0.024, 0.1), (0.28, 0.004, 0.1), BLACK, bev=0)
            m.box((0, 0.13, 0.012), (0.34, 0.23, 0.015), GREY, bev=0.004); m.box((0, 0.135, 0.021), (0.31, 0.19, 0.004), SCREEN if s > 0 else Mat('#e0a040', emit=1.4), bev=0)
    for x in (-0.12, 0.12): m.box((x, 0.2, 0), (0.05, 0.1, 0.05), Mat('#9a9a98', 0.6), bev=0)


@model(P, ao=0.15)
def btank(m):
    """Breeder tank frame; the glass and fluid are added in the game."""
    m.turn([(0, 0), (0.2, 0), (0.2, 0.1), (0.17, 0.12), (0, 0.12)], XENO2, seg=6, smooth=10)
    m.turn([(0, 0.62), (0.17, 0.62), (0.2, 0.64), (0.2, 0.7), (0.08, 0.76), (0, 0.76)], XENO2, seg=6, smooth=10)
    for i in range(3):
        a = i * 2.094; m.cyl((0.18 * math.cos(a), 0.1, 0.18 * math.sin(a)), (0.18 * math.cos(a), 0.64, 0.18 * math.sin(a)), 0.012, XENO3, seg=5)
    m.cyl((0, 0.76, 0), (0, 0.86, 0), 0.025, STEEL, seg=8); m.torus((0, 0.87, 0), 0.05, 0.01, REDP, seg=10, n=4)
    m.box((0, 0.05, 0.18), (0.1, 0.04, 0.02), Mat('#ffffff', emit=2, tint=1), bev=0)


@model(P, ao=0.05, ground=None)
def minifarm(m):
    m.lathe([(-0.16, 0), (-0.15, 0.05), (-0.12, 0.07), (0.12, 0.07), (0.15, 0.05), (0.16, 0)], STEEL, seg=14)
    for z in (-0.08, 0.08): m.lathe([(z, 0.073), (z + 0.02, 0.073)], COPPER, seg=14)


@model(P, ao=0.2)
def glovebox(m):
    m.box((0, 0.05, 0), (1.0, 0.1, 0.6), XENO2, bev=0.02); m.box((0, 0.68, 0), (1.0, 0.06, 0.6), XENO2, bev=0.02)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box((sx * 0.48, 0.37, sz * 0.28), (0.04, 0.6, 0.04), XENO3, bev=0.01)
        m.torus((sx * 0.2, 0.36, 0.3), 0.1, 0.02, XENO3, axis='z', seg=16, n=6)
        for k in range(5): m.cyl((sx * 0.2, 0.36 - k * 0.02, 0.28 - k * 0.06), (sx * 0.2, 0.34 - k * 0.02, 0.23 - k * 0.06), 0.07 - k * 0.006, Mat('#6a6058', 0.6, 0.3), seg=10)


@model(P, ao=0.2)
def drillbox(m):
    m.box((0, 0.25, 0), (0.5, 0.5, 0.4), STEEL, bev=0.02)
    m.cyl((0, 0.25, 0.2), (0, 0.25, 0.5), 0.02, ALU, seg=8); m.cyl((0, 0.25, 0.5), (0, 0.25, 0.56), 0.025, XENO3, seg=6, r1=0.002)
    m.cyl((-0.15, 0.5, 0), (-0.15, 0.75, 0), 0.1, REDP, seg=14, bev=0.02)
    m.tube(bez([(-0.15, 0.75, 0), (0, 0.9, 0), (0.15, 0.5, 0)], 5), 0.02, RUBBER, seg=6)
    for i in range(3): m.cyl((-0.12 + i * 0.12, 0.3, -0.2), (-0.12 + i * 0.12, 0.42, -0.34), 0.012, STEEL, seg=6); m.sphere((-0.12 + i * 0.12, 0.42, -0.34), 0.03, [REDP, YELLOW, BLUEP][i], seg=8, rings=5)


@model(P, ao=0.2)
def supplybin(m):
    rbox(m, (0, 0.35, 0), (0.8, 0.7, 0.55), Mat('#c8c0a8', 0.5), 0.15)
    rbox(m, (0, 0.72, 0), (0.84, 0.08, 0.59), Mat('#8a8470', 0.5), 0.2)
    m.box((0, 0.4, 0.278), (0.4, 0.16, 0.01), BLACK, bev=0); m.box((0, 0.4, 0.284), (0.3, 0.03, 0.005), RED, bev=0)


@model(P, ao=0.05)
def alarmbox(m):
    m.box((0, 0.08, 0), (0.24, 0.16, 0.14), GREY, bev=0.01); m.box((0, 0.2, 0), (0.1, 0.1, 0.01), BLACK, bev=0)
    m.sphere((0.07, 0.17, 0.03), 0.025, RED, seg=8, rings=5); m.box((-0.04, 0.08, 0.072), (0.1, 0.06, 0.005), LAMP, bev=0)


@model(P, ao=0.05)
def valve(m):
    m.cyl((0, 0, -0.1), (0, 0, 0.05), 0.03, STEEL, seg=8); m.torus((0, 0, 0.06), 0.12, 0.016, REDP, axis='z', seg=18, n=6)
    for i in range(3): a = i * 2.094; m.cyl((0, 0, 0.06), (0.12 * math.cos(a), 0.12 * math.sin(a), 0.06), 0.01, REDP, seg=5)


@model(P, ao=0.2)
def winch(m):
    m.box((0, 0.05, 0), (0.9, 0.1, 0.6), GREY, bev=0.02)
    for s in (-1, 1): m.fin([(-0.25, 0.1), (0.25, 0.1), (0.08, 0.6), (-0.08, 0.6)], s * 0.35 - 0.03, s * 0.35 + 0.03, YELLOW, bev=0.01)
    m.grp(1, (0, 0.5, 0)); m.cyl((-0.3, 0.5, 0), (0.3, 0.5, 0), 0.16, XENO3, seg=14)
    for i in range(8): m.torus((-0.26 + i * 0.075, 0.5, 0), 0.17, 0.025, XENO, axis='x', seg=12, n=5)


@model(P, ao=0.1)
def sampler(m):
    m.turn([(0, 0), (0.1, 0), (0.12, 0.03), (0.12, 0.3), (0.08, 0.36), (0.02, 0.38), (0, 0.38)], STEEL, seg=16)
    m.turn([(0.123, 0.12), (0.123, 0.18)], XENO3, seg=16); m.torus((0, 0.42, 0), 0.04, 0.01, XENO3, axis='z', seg=10, n=5)
    m.cyl((0, 0.24, 0.11), (0, 0.24, 0.13), 0.035, PLASTIC, seg=10)


@model(P, ao=0.03, ground=None)
def link(m):
    p = m.torus((0, 0, 0), 0.05, 0.012, XENO3, axis='z', seg=12, n=5); p.v[:, 1] *= 1.6


# ------------------------------------------------------------------ Eridian make
@model(P, ao=0.05)
def eclock(m):
    m.box((0, 0.07, 0), (0.42, 0.14, 0.12), XENO2, bev=0.02)
    for i in range(5):
        x = -0.15 + i * 0.075; m.cyl((x - 0.03, 0.1, 0.03), (x + 0.03, 0.1, 0.03), 0.065, XENO3, seg=6)
        m.box((x, 0.1, 0.095), (0.012, 0.05, 0.012), Mat('#e0d0b0', 0.5), bev=0)


@model(P, ao=0.2)
def ebench(m):
    m.slab(ngon(5, 0.7, 90), 0.3, 0.38, XENO, bev=0.02)
    for i in range(5):
        a = math.radians(90 + i * 72); m.cyl((0.6 * math.cos(a), 0, 0.6 * math.sin(a)), (0.5 * math.cos(a), 0.32, 0.5 * math.sin(a)), 0.04, XENO2, seg=5)
    rng = np.random.default_rng(8)
    for i in range(9):
        a, r = rng.uniform(0, 6.28), rng.uniform(0.1, 0.5); c = (r * math.cos(a), 0.38, r * math.sin(a))
        if i % 3 == 0: m.turn([(0, 0), (0.05, 0), (0.06, 0.12), (0.03, 0.18), (0, 0.18)], [COPPER, XENO3, BRASS][(i // 3) % 3], c=c, seg=8)
        elif i % 3 == 1: m.box((c[0], 0.42, c[2]), (0.14, 0.08, 0.1), XENO3, bev=0.01, R=rot('y', i * 40))
        else: m.torus((c[0], 0.4, c[2]), 0.06, 0.015, STEEL, seg=10, n=5)


@model(P, ao=0.1)
def egadget(m):
    m.slab(ngon(5, 0.16), 0, 0.12, XENO, bev=0.02, top=0.7)
    for i in range(5):
        with at(m, ry=i * 72): m.cyl((0.08, 0.1, 0), (0.14, 0.26, 0), 0.015, XENO3, seg=5); m.sphere((0.14, 0.27, 0), 0.025, BRASS, seg=6, rings=4)
    m.sphere((0, 0.14, 0), 0.05, Mat('#ffb060', emit=1.5), seg=8, rings=6)


@model(P, ao=0.05)
def texturepad(m):
    """Rocky's camera and its bed of pins."""
    m.box((0, 0.03, 0), (0.4, 0.06, 0.3), XENO2, bev=0.015)
    for i in range(10):
        for j in range(7):
            h = 0.01 + 0.04 * max(0, 1 - math.hypot(i - 4.5, j - 3) / 4)
            m.box((-0.16 + i * 0.0355, 0.06 + h / 2, -0.105 + j * 0.035), (0.028, h, 0.028), XENO3, bev=0, bottom=False)
    m.cyl((0.25, 0.05, 0), (0.25, 0.05, -0.15), 0.04, XENO, seg=6)


@model(P, ao=0.3)
def epylon(m):
    """A piece of Eridian furnishing: faceted and grown for the ear."""
    m.slab(ngon(5, 0.4), 0, 1.6, XENO, bev=0.05, top=0.6); m.slab(ngon(5, 0.3, 36), 1.6, 2.2, XENO3, bev=0.04, top=0.2)
    for i in range(5):
        with at(m, ry=-(36 + i * 72)):
            for k in range(5): m.box((0.3 - k * 0.012, 0.4 + k * 0.22, 0), (0.06, 0.05, 0.2), XENO2, bev=0)


@model(P, ao=0.3)
def organ(m):
    """Keyboard for speaking Eridian. Player sits at +z."""
    m.slab([(-0.9, -0.3), (0.9, -0.3), (1.0, 0.2), (0.5, 0.35), (-0.5, 0.35), (-1.0, 0.2)], 0.62, 0.74, DWOOD, bev=0.02)
    for s in (-1, 1): m.box((s * 0.75, 0.31, 0), (0.1, 0.62, 0.5), DWOOD, bev=0.02)
    for row in range(2):
        for i in range(18):
            m.box((-0.68 + i * 0.08, 0.76 + row * 0.07, 0.18 - row * 0.2), (0.07, 0.03, 0.18), Mat('#e8e0cc', 0.4) if i % 3 else Mat(['#c06040', '#d0a040', '#60a070', '#5080b0', '#9060a0', '#c0c0c0'][(i // 3) % 6], 0.4), bev=0.005)
        m.box((0, 0.75 + row * 0.07 - 0.02, 0.18 - row * 0.2), (1.5, 0.03, 0.2), DWOOD, bev=0)
    for i in range(9):
        h = 0.5 + 0.5 * math.sin(i / 8 * math.pi); m.cyl((-0.8 + i * 0.2, 0.74, -0.24), (-0.8 + i * 0.2, 0.74 + h, -0.24), 0.05, BRASS if i % 2 else XENO3, seg=10)


# ------------------------------------------------------------------ worn
@model(P, ao=0.1, ground=None)
def helmet(m):
    """Orlan-style helmet centred on the head."""
    W = Mat('#d8d6d0', 0.5, 0.1)
    m.sphere((0, 0.02, -0.03), 0.19, W, seg=20, rings=12, sc=(0.95, 1.05, 1.0), a0=-50, a1=90)
    m.sphere((0, 0.0, 0.06), 0.155, Mat('#c89030', 0.12, 1.0), seg=20, rings=12, sc=(0.95, 0.85, 0.85))
    m.turn([(0.15, -0.17), (0.17, -0.15), (0.17, -0.11), (0.14, -0.1)], STEEL, seg=20)
    for s in (-1, 1): m.box((s * 0.19, 0.08, 0.02), (0.05, 0.06, 0.1), W, bev=0.01); m.box((s * 0.19, 0.08, 0.072), (0.035, 0.04, 0.005), LAMP, bev=0)


@model(P, ao=0.15, ground=None)
def evashell(m):
    """Hard torso and life-support pack, origin at the chest bone."""
    W = Mat('#d6d2c8', 0.6, 0.05, d='cloth', var=0.04)
    rbox(m, (0, -0.02, 0.0), (0.46, 0.5, 0.34), W, 0.35, 20, 3.5)
    rbox(m, (0, 0.0, -0.24), (0.5, 0.68, 0.22), Mat('#c8c6c0', 0.5, 0.1, d='panel'), 0.2)
    m.box((0, -0.08, 0.19), (0.24, 0.14, 0.08), GREY, bev=0.015)
    for i in range(3): m.box((-0.07 + i * 0.07, -0.06, 0.232), (0.04, 0.03, 0.01), [GREENL, AMBER, REDP][i], bev=0)
    for s in (-1, 1): m.box((s * 0.232, 0.05, 0), (0.01, 0.3, 0.06), ORANGE, bev=0); m.sphere((s * 0.24, 0.1, 0), 0.1, W, seg=12, rings=8)
    m.box((0, 0.12, 0.172), (0.3, 0.04, 0.01), ORANGE, bev=0)


@model(P, ao=0.05, ground=None)
def hood(m):
    """Hazmat hood with a face window."""
    Y = Mat('#d8b020', 0.6, d='cloth', var=0.06)
    p = m.sphere((0, 0.02, -0.02), 0.17, Y, seg=18, rings=12, sc=(0.95, 1.1, 1.05))
    def window(c): return c[2] > 0.08 and abs(c[0]) < 0.1 and -0.08 < c[1] < 0.1
    p.f = [f for f in p.f if not window(p.v[list(f)].mean(0))]; p.mat = [Y] * len(p.f)
    q = Part(p.v * 0.97, [f[::-1] for f in p.f], Y(col='#8a7010'), 80); m.add(q)
    m.turn([(0.2, -0.24), (0.16, -0.16), (0.12, -0.1)], Y, seg=16)
    m.cyl((0.1, -0.1, 0.1), (0.15, -0.13, 0.16), 0.04, DARK, seg=10)


@model(P, ao=0.05, ground=None)
def parka(m):
    F = Mat('#cfc4b0', 0.95, d='cloth', var=0.2)
    p = m.torus((0, -0.02, 0.02), 0.14, 0.05, F, axis='z', seg=18, n=8); crag(p, 0.012, 40, 1); p.v[:, 1] *= 1.15
    m.sphere((0, 0.0, -0.05), 0.165, TINT(d='cloth', rough=0.9), seg=16, rings=10, a0=-90, a1=25, axis='z')


@model(P, ao=0, ground=None)
def cane(m):
    m.cyl((0, -0.9, 0), (0, 0, 0), 0.014, DWOOD, seg=8); m.tube(bez([(0, 0, 0), (0, 0.05, 0.02), (0, 0.05, 0.1), (0, 0.0, 0.12)], 4), 0.015, DWOOD, seg=8)


@model(P, ao=0.1, ground=None)
def toga(m):
    """A bedsheet slung over one shoulder; origin at the chest."""
    S = Mat('#e4e2dc', 0.95, d='cloth', var=0.05)
    R = []
    for i in range(9):
        t = i / 8; y = -0.75 + t * 0.95
        a = np.linspace(0, 2 * math.pi, 28, endpoint=False)
        rx = 0.25 - 0.05 * math.sin(t * 3); rz = 0.18 - 0.02 * t
        f = 1 + 0.06 * np.sin(a * 9 + t * 4)
        yy = y + (np.cos(a) * 0.16 * max(0, t - 0.5) * 2)
        R.append(np.column_stack([rx * f * np.cos(a), yy, rz * f * np.sin(a) + 0.02]))
    p = m.loft(R, S, cap0=False, cap1=False, smooth=80)
    m.add(Part(p.v * V(0.98, 1, 0.98), [f[::-1] for f in p.f], S, 80))


# ------------------------------------------------------------------ Earth
@model(P, ao=0.3)
def booth(m):
    L = Mat('#9a2420', 0.45, d='cloth')
    m.box((0, 0.2, 0), (1.3, 0.4, 0.55), DWOOD, bev=0.01); rbox(m, (0, 0.45, 0.02), (1.3, 0.14, 0.56), L, 0.4)
    for i in range(6): rbox(m, (-0.54 + i * 0.216, 0.85, -0.24), (0.22, 0.75, 0.14), L, 0.5, 10)
    m.box((0, 1.24, -0.26), (1.34, 0.04, 0.14), ALU, bev=0.01)


@model(P, ao=0.2)
def dtable(m):
    m.box((0, 0.75, 0), (1.2, 0.04, 0.75), Mat('#d8d0b8', 0.3), bev=0.01); m.box((0, 0.745, 0), (1.22, 0.025, 0.77), ALU, bev=0)
    m.cyl((0, 0, 0), (0, 0.73, 0), 0.05, ALU, seg=10); m.cyl((0, 0, 0), (0, 0.03, 0), 0.25, ALU, seg=16)
    m.turn([(0, 0.77), (0.1, 0.77), (0.13, 0.79), (0, 0.785)], PLASTIC, c=(0.1, 0, 0.15), seg=16)
    for dx in (-0.04, 0.03): m.cyl((0.1 + dx, 0.785, 0.15), (0.1 + dx, 0.795, 0.15), 0.04, Mat('#f4f0e0', 0.4), seg=10); m.sphere((0.1 + dx, 0.795, 0.15), 0.015, Mat('#f0a020', 0.3), seg=8, rings=4)
    m.box((0.12, 0.795, 0.22), (0.12, 0.01, 0.025), Mat('#7a2a18', 0.5), bev=0)
    m.turn([(0, 0.77), (0.04, 0.77), (0.045, 0.87), (0.04, 0.87), (0, 0.86)], PLASTIC, c=(-0.3, 0, 0.1), seg=12)
    m.box((-0.4, 0.83, -0.25), (0.14, 0.12, 0.08), ALU, bev=0.01); m.cyl((-0.25, 0.77, -0.27), (-0.25, 0.95, -0.27), 0.03, REDP, seg=8)


@model(P, ao=0.3)
def ochair(m):
    for i in range(5):
        with at(m, ry=i * 72): m.box((0.16, 0.08, 0), (0.32, 0.03, 0.04), DARK, bev=0.005); m.sphere((0.3, 0.035, 0), 0.035, BLACK, seg=6, rings=4)
    m.cyl((0, 0.08, 0), (0, 0.42, 0), 0.025, STEEL, seg=8)
    rbox(m, (0, 0.46, 0), (0.48, 0.08, 0.46), PAD, 0.4); rbox(m, (0, 0.8, -0.24), (0.44, 0.5, 0.07), PAD, 0.4); m.box((0, 0.55, -0.26), (0.06, 0.25, 0.03), DARK, bev=0)


@model(P, ao=0.3)
def ctable(m):
    """Conference table, 3.2 x 1.2."""
    m.stack([(0.72, 1.6, 0.6), (0.77, 1.6, 0.6)], DWOOD, n=32, pw=6)
    for s in (-1, 1): m.box((s * 0.9, 0.36, 0), (0.1, 0.72, 0.7), DARK, bev=0.01)
    for i, x in enumerate((-1, -0.2, 0.8)): m.box((x, 0.775, 0.3 * (1 if i % 2 else -1)), (0.22, 0.01, 0.3), PLASTIC, bev=0, R=rot('y', i * 13))


@model(P, ao=0.2)
def tv(m):
    m.box((0, 0.25, 0), (1.4, 0.5, 0.4), WOOD, bev=0.01)
    for s in (-1, 1): m.box((s * 0.35, 0.27, 0.202), (0.64, 0.36, 0.01), DWOOD, bev=0)
    m.box((0, 0.55, 0), (0.3, 0.1, 0.15), BLACK, bev=0.01); m.box((0, 0.98, 0), (1.3, 0.78, 0.06), BLACK, bev=0.01)


@model(P, ao=0.1)
def jacob(m):
    m.box((0, 0.15, 0), (0.4, 0.3, 0.3), DARK, bev=0.02)
    for s in (-1, 1): m.cyl((s * 0.03, 0.3, 0), (s * 0.18, 1.2, 0), 0.008, COPPER, seg=6); m.cyl((s * 0.03, 0.3, 0), (s * 0.03, 0.36, 0), 0.025, PLASTIC, seg=8)


@model(P, ao=0.05)
def jars(m):
    for i, c in enumerate(('#8aa060', '#b09050', '#70908a', '#a07060')):
        x = -0.3 + i * 0.2; h = 0.18 + (i % 2) * 0.08
        m.turn([(0, 0), (0.07, 0), (0.07, h), (0.05, h + 0.03), (0, h + 0.03)], Mat(c, 0.15, 0.2), c=(x, 0, 0), seg=12)
        m.cyl((x, h + 0.03, 0), (x, h + 0.06, 0), 0.055, DARK, seg=12); m.blob((x, h * 0.5, 0.05), 0.035, Mat('#d8c8b0', 0.5), sc=(1, 1.5, 0.7), seed=i, seg=8, rings=5)


@model(P, ao=0, ground=None)
def orrery(m):
    """Hanging classroom solar system."""
    m.sphere((0, 0, 0), 0.22, Mat('#ffb030', 0.5, emit=1.2), seg=16, rings=10); m.cyl((0, 0.2, 0), (0, 1.2, 0), 0.005, DARK, seg=4)
    for i, (r, s, c) in enumerate([(0.45, 0.04, '#999088'), (0.65, 0.07, '#d8b070'), (0.88, 0.075, '#3a70c0'), (1.1, 0.055, '#c05030'), (1.45, 0.15, '#c8a080'), (1.8, 0.12, '#d8c090')]):
        a = i * 2.3; p = (r * math.cos(a), -0.1 * (i % 3), r * math.sin(a))
        m.sphere(p, s, Mat(c, 0.6), seg=12, rings=8); m.cyl((p[0], p[1], p[2]), (p[0], 0.5, p[2]), 0.003, DARK, seg=3, caps=False); m.cyl((0, 0.5, 0), (p[0], 0.5, p[2]), 0.006, STEEL, seg=4, caps=False)
        if i == 5: m.turn([(0.16, -0.005), (0.24, 0), (0.16, 0.005)], Mat('#c8b890'), c=p, seg=20)


@model(P, ao=0.8)
def spindrive(m):
    """Test stand for the triangular rotor."""
    m.box((0, 0.1, 0), (3, 0.2, 1.6), DARK, bev=0.03)
    for s in (-1, 1): m.box((0, 0.9, s * 0.65), (0.3, 1.6, 0.15), GREY, bev=0.03)
    m.box((-1.1, 0.9, 0), (0.6, 1.4, 1.0), Mat('#7a2a24', 0.5, 0.3, d='panel'), bev=0.04)
    m.box((-0.75, 1.5, 0), (0.2, 0.5, 0.8), Mat('#ff5030', emit=1.5), bev=0.02)
    m.box((0, 2.5, 0), (0.8, 0.3, 1.0), GREY, bev=0.03); m.box((0, 2.1, 0.65), (0.1, 0.8, 0.1), GREY, bev=0); m.box((0, 2.1, -0.65), (0.1, 0.8, 0.1), GREY, bev=0)
    for i in range(3): m.tube(bez([(-1.3, 1.2 - i * 0.3, 0.5), (-1.8, 0.4, 0.9 + i * 0.1), (-2.6, 0.05, 1.2 + i * 0.2)], 5), 0.04, RUBBER, seg=6)
    m.grp(1, (0, 1.5, 0))
    m.prism(ngon(3, 0.7, 90), 0.9, Mat('#a8c8d8', 0.1, 0.6), M=T(0, 1.5, -0.45), bev=0.03)
    m.cyl((0, 1.5, -0.6), (0, 1.5, 0.6), 0.08, STEEL, seg=10)
    with at(m, (0, 1.5, 0), rz=30): m.box((0.36, 0, 0), (0.02, 1.0, 0.8), Mat('#100808', 0.3), bev=0)


@model(P, ao=0.3)
def cot(m):
    m.box((0, 0.4, 0), (2.0, 0.06, 0.85), GREY, bev=0.01); rbox(m, (0, 0.49, 0), (1.95, 0.12, 0.8), Mat('#7a8070', 0.95, d='cloth'), 0.3)
    rbox(m, (-0.75, 0.58, 0), (0.35, 0.1, 0.55), CLOTH, 0.5, 12)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box((sx * 0.95, 0.2, sz * 0.38), (0.05, 0.4, 0.05), GREY, bev=0)


@model(P, ao=0.4)
def bench_j(m):
    """Judge's bench."""
    m.box((0, 0.7, 0), (3.2, 1.4, 1.0), DWOOD, bev=0.03); m.box((0, 1.43, 0.03), (3.4, 0.07, 1.15), WOOD, bev=0.02)
    for i in range(4): m.box((-1.2 + i * 0.8, 0.7, 0.51), (0.6, 0.9, 0.03), WOOD, bev=0.02)
    m.box((0.6, 1.5, 0.2), (0.2, 0.06, 0.06), DWOOD, bev=0.02)


@model(P, ao=0.3)
def gurney(m):
    m.box((0, 0.75, 0), (2.0, 0.08, 0.8), STEEL, bev=0.02); rbox(m, (0, 0.84, 0), (1.95, 0.12, 0.76), Mat('#a8c8d0', 0.9, d='cloth'), 0.3)
    for sx in (-1, 1):
        for sz in (-1, 1): m.cyl((sx * 0.85, 0.1, sz * 0.32), (sx * 0.85, 0.72, sz * 0.32), 0.025, STEEL, seg=8); m.sphere((sx * 0.85, 0.06, sz * 0.32), 0.06, RUBBER, seg=8, rings=5)
    m.cyl((1.2, 0, -0.4), (1.2, 1.9, -0.4), 0.015, STEEL, seg=6); rbox(m, (1.2, 1.7, -0.33), (0.12, 0.2, 0.05), Mat('#d0e0e8', 0.2), 0.4, 8)
    m.box((-1.3, 1.3, -0.3), (0.4, 0.3, 0.1), PLASTIC, bev=0.02); m.box((-1.3, 1.3, -0.248), (0.34, 0.24, 0.005), Mat('#40e0a0', emit=1.2), bev=0); m.cyl((-1.3, 0, -0.3), (-1.3, 1.2, -0.3), 0.02, STEEL, seg=6)


@model(P, ao=0.3)
def fumehood(m):
    m.box((0, 0.45, 0), (1.5, 0.9, 0.8), WHITE, bev=0.02); m.box((0, 0.92, 0), (1.5, 0.04, 0.8), DARK, bev=0)
    m.box((0, 1.5, -0.37), (1.5, 1.2, 0.06), WHITE2, bev=0)
    for s in (-1, 1): m.box((s * 0.72, 1.5, 0), (0.06, 1.2, 0.8), WHITE, bev=0.01)
    m.box((0, 2.2, 0), (1.5, 0.4, 0.8), WHITE, bev=0.02); m.box((0, 1.99, 0), (1.2, 0.02, 0.3), LAMP, bev=0)
    m.box((0, 1.75, 0.38), (1.4, 0.5, 0.02), Mat('#90a8b0', 0.1, 0.6), bev=0); m.cyl((0, 2.4, -0.1), (0, 3.4, -0.1), 0.15, STEEL, seg=12)


@model(P, ao=0.1)
def bottles(m):
    rng = np.random.default_rng(2)
    for i in range(8):
        c = Mat(['#3a6a3a', '#8a5a20', '#a0b0b8', '#6a2a20', '#c8a040'][i % 5], 0.12, 0.3); h = rng.uniform(0.24, 0.34)
        m.turn([(0, 0), (0.04, 0), (0.04, h * 0.6), (0.015, h * 0.8), (0.015, h), (0, h)], c, c=(-0.5 + i * 0.14, 0, rng.uniform(-0.03, 0.03)), seg=10)


@model(P, ao=0.05)
def tumbler(m):
    for x in (0, 0.12): m.turn([(0, 0), (0.035, 0), (0.04, 0.09), (0.036, 0.09), (0.034, 0.05), (0, 0.05)], Mat('#c8a060', 0.1, 0.3), c=(x, 0, 0), seg=12, mats=[GLASS, Mat('#b8b0a0', 0.1, 0.4), GLASS, GLASS, Mat('#b06a18', 0.1, emit=0.2)])


@model(P, ao=0.3)
def filing(m):
    m.box((0, 0.66, 0), (0.47, 1.32, 0.62), Mat('#7d8478', 0.5, 0.4, d='metal'), bev=0.01)
    for i in range(4): m.box((0, 0.18 + i * 0.32, 0.315), (0.42, 0.29, 0.015), Mat('#868d80', 0.5, 0.4), bev=0.005); m.box((0, 0.22 + i * 0.32, 0.33), (0.14, 0.025, 0.02), STEEL, bev=0)


@model(P, ao=0.1)
def monitor(m):
    m.box((0, 0.01, 0), (0.22, 0.02, 0.16), DARK, bev=0.005); m.box((0, 0.12, -0.03), (0.04, 0.22, 0.03), DARK, bev=0)
    m.box((0, 0.36, 0), (0.6, 0.36, 0.03), BLACK, bev=0.008); m.box((0, 0.36, 0.016), (0.56, 0.32, 0.004), SCREEN, bev=0)
    m.box((0, 0.01, 0.25), (0.42, 0.02, 0.14), DARK, bev=0.005)


@model(P, ao=1.0)
def trailer(m):
    W = Mat('#c8c4b4', 0.6, 0.2, d='panel', var=0.06)
    m.box((0, 2.0, 0), (8, 2.8, 3), W, bev=0.05); m.box((0, 3.45, 0), (8.2, 0.12, 3.2), GREY, bev=0.02); m.box((0, 1.2, 1.51), (8, 0.2, 0.02), BLUEP, bev=0)
    for x in (-3, 0, 3): m.box((x, 0.3, 0), (0.4, 0.6, 2.4), DARK, bev=0)
    m.box((1.5, 1.65, 1.52), (0.9, 2.0, 0.05), GREY, bev=0.01)
    for x in (-2.2, -0.4): m.box((x, 2.2, 1.52), (1.2, 0.8, 0.05), Mat('#ffc880', emit=1.6), bev=0)
    for i in range(3): m.box((1.5, 0.1 + i * 0.2, 2.3 - i * 0.28), (1.1, 0.2 + 0.0, 0.3), STEEL, bev=0.01)


@model(P, ao=0.2)
def briefcase(m):
    m.box((0, 0.16, 0), (0.44, 0.32, 0.1), Mat('#1e1a18', 0.4), bev=0.015); m.torus((0, 0.32, 0), 0.05, 0.01, BLACK, axis='z', a0=0, a1=180, seg=8, n=4)


@model(P, ao=0.05)
def mug(m):
    m.turn([(0, 0), (0.04, 0), (0.042, 0.1), (0.037, 0.1), (0.036, 0.08), (0, 0.08)], Mat('#e0e0e0', 0.3, tint=1), seg=12); m.torus((0.045, 0.05, 0), 0.025, 0.007, Mat('#e0e0e0', 0.3, tint=1), axis='z', seg=8, n=4)
