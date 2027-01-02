"""Set dressing modelled with the same kit as props.py, which builds these too."""
import math
from mathutils import Vector
from bkit import mat

S, C, PI = math.sin, math.cos, math.pi


def register(P):
    prop, legs4, ring, barrel_, dumbbell, jug_ = P.prop, P.legs4, P.ring, P.barrel_, P.dumbbell, P.jug_
    for a in [('wax', '#d8ccb0', 0.6), ('sack', '#8a7454', 0.95, 0, 0, 0.2), ('rope', '#9a845c', 0.95), ('moss', '#3c5a2c', 0.95, 0, 0, 0.3), ('root', '#3a2c20', 0.9, 0, 0, 0.25),
              ('shroom', '#50c0a0', 0.5, 0, 0.5), ('shroom2', '#e08030', 0.5, 0, 0.5), ('brickc', '#54443c', 0.9, 0, 0, 0.2), ('hearths', '#6e665c', 0.9, 0, 0, 0.12), ('hearths2', '#625a52', 0.9, 0, 0, 0.12), ('conc', '#7c7a76', 0.9, 0, 0, 0.15),
              ('enamel', '#c8c8c0', 0.3), ('steelk', '#8c9096', 0.4, 0.8), ('vinylb', '#ffffff', 0.4, 0, 0, 0.05, 1), ('curtain', '#7c9a94', 0.95, 0, 0, 0.1),
              ('tube', '#e8f4ff', 0.3, 0, 1), ('exitg', '#30ff70', 0.3, 0, 1), ('mirror', '#a8b4c0', 0.06, 1), ('navy', '#1c2c5a', 0.9), ('velvetb', '#24388a', 0.95, 0, 0, 0.12),
              ('amber', '#c07a20', 0.2, 0, 0.15), ('bottle', '#2a5a30', 0.2, 0.2), ('quilt1', '#8a4a4a', 0.95, 0, 0, 0.2), ('quilt2', '#5a7a6a', 0.95, 0, 0, 0.2), ('quilt3', '#a08a5a', 0.95, 0, 0, 0.2),
              ('quilt4', '#6a5a8a', 0.95, 0, 0, 0.2), ('throner', '#7a0c14', 0.9), ('podw', '#1e5a66', 0.1, 0.2, 0.2), ('holo', '#40a0ff', 0.3, 0, 0.7), ('kibble', '#7a4a28', 0.9, 0, 0, 0.3),
              ('slate', '#1e2422', 0.9), ('chalk', '#c8c8c0', 0.9), ('plant', '#2e5a2a', 0.7, 0, 0, 0.3), ('terracotta', '#9a5030', 0.85), ('fridge', '#d0d4d8', 0.3, 0.2),
              ('cool', '#a0d0ff', 0.3, 0, 0.6), ('soot', '#151312', 0.95, 0, 0, 0.3), ('web', '#b8b0a0', 0.9), ('goo2', '#7a8a40', 0.3, 0, 0.15), ('flesh', '#8a6a5a', 0.5, 0, 0, 0.2)]:
        mat(*a)

    # ------------------------------------------------------------ dungeon
    @prop(0.15)
    def candles(m):
        r = m.rng
        for i in range(7):
            a = i * 2.4; d = 0.0 if i == 0 else r.uniform(0.1, 0.28); h = r.uniform(0.1, 0.38) * (1.3 if i == 0 else 1); x, z = S(a) * d, C(a) * d
            m.cyl((x, 0, z), (x, h, z), 0.035, n=6, m='wax'); m.cyl((x, 0, z), (x, 0.015, z), 0.07, 0.05, n=7, m='wax')
            m.ball((x, h + 0.035, z), (0.014, 0.035, 0.014), n=5, m='fire')
        m.mark('fire', (0, 0.45, 0))

    @prop(0.2, False)
    def chain(m):  # hangs down from the origin
        for i in range(16): m.torus((0, -0.07 - i * 0.13, 0), 0.06, 0.014, rot=(90, 90 * (i % 2), 0), n=8, k=3, m='iron')
        m.tube([(0, -2.1, 0), (0, -2.3, 0), (0.08, -2.4, 0), (0.18, -2.36, 0), (0.2, -2.25, 0)], [0.025, 0.025, 0.022, 0.018, 0.005], n=5, m='iron')

    @prop(0.2, False)
    def hangcage(m):
        m.cyl((0, 0, 0), (0, -1.2, 0), 0.015, n=4, m='iron')
        for y, rr in ((-1.5, 0.3), (-2.2, 0.45), (-3.0, 0.4), (-3.3, 0.25)): m.torus((0, y, 0), rr, 0.02, n=12, k=3, m='rust2')
        for i in range(8):
            a = i * PI / 4; m.tube([(0, -1.2, 0), (S(a) * 0.3, -1.5, C(a) * 0.3), (S(a) * 0.45, -2.2, C(a) * 0.45), (S(a) * 0.4, -3.0, C(a) * 0.4), (S(a) * 0.25, -3.3, C(a) * 0.25)], 0.016, n=3, m='rust2')
        m.cyl((0, -3.32, 0), (0, -3.28, 0), 0.26, n=10, m='rust2'); m.ball((0.05, -3.15, 0), 0.12, n=7, m='bone')
        for i in range(4): m.cyl((-0.2, -3.25 + i * 0.03, -0.1 + i * 0.07), (0.2, -3.2, 0.1 - i * 0.05), 0.02, n=4, m='bone')

    @prop(0.3, False)
    def banner(m):  # hangs on a wall at z=0, origin at the rod
        m.cyl((-0.7, 0, 0.12), (0.7, 0, 0.12), 0.025, n=6, m='iron')
        for s in (-1, 1): m.cyl((s * 0.6, 0, 0), (s * 0.6, 0, 0.12), 0.02, n=4, m='iron'); m.ball((s * 0.72, 0, 0.12), 0.05, n=6, m='brass')
        n = 8
        for i in range(n):
            x0, x1 = -0.55 + i * 1.1 / n, -0.55 + (i + 1) * 1.1 / n; z = 0.13 + (0.025 if i % 2 else 0)
            L = 2.0 - abs((x0 + x1) / 2) * 0.7 + m.rng.uniform(-0.08, 0.12)
            m.box(((x0 + x1) / 2, -L / 2, z), (1.1 / n + 0.005, L, 0.02), m='paint')
        m.box((0, -0.12, 0.17), (1.1, 0.06, 0.01), m='gold')
        m.prism([(0, 0.3), (0.22, 0), (0, -0.3), (-0.22, 0)], 0.01, c=(0, -0.85, 0.175), m='gold')
        m.prism([(0, 0.14), (0.1, 0), (0, -0.14), (-0.1, 0)], 0.01, c=(0, -0.85, 0.185), m='black')

    @prop(0.3)
    def sacks(m):
        r = m.rng
        for i, (x, y, z) in enumerate(((0, 0.16, 0), (0.6, 0.15, 0.1), (0.25, 0.42, 0.05), (-0.5, 0.3, -0.1))):
            if i == 3: m.ball((x, y, z), (0.24, 0.32, 0.22), n=9, m='sack', jit=0.02); m.cyl((x, 0.58, z), (x, 0.7, z), 0.06, 0.1, n=6, m='sack')
            else: m.ball((x, y, z), (0.36, 0.17, 0.25), n=9, m='sack', jit=0.02)

    @prop(0.3)
    def urns(m):
        for x, z, s in ((0, 0, 1), (0.5, 0.15, 0.7), (0.2, 0.5, 0.55)):
            with m.at((x, 0, z), s=s): m.lathe([(0, 0), (0.14, 0), (0.26, 0.3), (0.25, 0.5), (0.12, 0.68), (0.1, 0.8), (0.14, 0.85), (0.1, 0.85), (0.08, 0.75), (0, 0.75)], n=12, m='terracotta', sharp=70)

    @prop(0.3)
    def weaponrack(m):
        for s in (-1, 1): m.box((s * 0.8, 0.7, 0), (0.08, 1.4, 0.08), m='wood2'); m.box((s * 0.8, 0.04, 0), (0.1, 0.08, 0.6), m='wood2')
        for y in (0.3, 1.2): m.box((0, y, 0), (1.7, 0.08, 0.06), m='wood')
        for i in range(4):
            x = -0.55 + i * 0.37
            with m.at((x, 0.05, 0.25), (-12, 0, (i - 1.5) * 3)):
                if i % 2: m.cyl((0, 0, 0), (0, 1.9, 0), 0.02, n=5, m='wood3'); m.spike((0, 1.9, 0), (0, 1, 0), 0.3, 0.045, n=4, m='steel')
                else: m.box((0, 0.6, 0), (0.07, 1.0, 0.015), m='steel'); m.box((0, 1.1, 0), (0.25, 0.04, 0.05), m='iron'); m.cyl((0, 1.1, 0), (0, 1.3, 0), 0.02, n=5, m='leather')
        m.cyl((0.95, 0.4, 0.3), (1.0, 0.45, 0.36), 0.38, n=12, m='wood'); m.ball((1.0, 0.45, 0.37), 0.08, n=6, m='iron')

    @prop(0.2)
    def shrooms(m):
        r = m.rng
        for i in range(9):
            a = r.uniform(0, 6.3); d = r.uniform(0, 0.5); h = r.uniform(0.08, 0.4); x, z = S(a) * d, C(a) * d; w = h * 0.5
            m.cyl((x, 0, z), (x, h, z), w * 0.2, w * 0.15, n=5, m='cream'); m.lathe([(0, h * 0.95), (w, h * 0.95), (w * 0.7, h + w * 0.4), (0, h + w * 0.55)], c=(x, 0, z), n=8, m='tierglow')

    @prop(0.3, False)
    def roots(m):  # hang from the origin
        r = m.rng
        for i in range(7):
            x, z = r.uniform(-0.8, 0.8), r.uniform(-0.8, 0.8); L = r.uniform(0.6, 1.8); pts = [(x, 0.1, z)]
            for k in range(4): x += r.uniform(-0.12, 0.12); z += r.uniform(-0.12, 0.12); pts.append((x, -L * (k + 1) / 4, z))
            m.tube(pts, [0.05, 0.035, 0.025, 0.015, 0.004], n=4, m='root')

    @prop(0.3)
    def debris(m):  # low scatter that can lie anywhere
        r = m.rng
        for i in range(14):
            a = r.uniform(0, 6.3); d = r.uniform(0, 1.3); s = r.uniform(0.04, 0.13)
            m.rock((S(a) * d, s * 0.3, C(a) * d), (s * 1.3, s * 0.7, s), m='stone2' if i % 3 else 'brickc')
        for i in range(2): m.box((r.uniform(-0.6, 0.6), 0.03, r.uniform(-0.6, 0.6)), (r.uniform(0.5, 1.0), 0.04, 0.12), rot=(0, r.uniform(0, 180), r.uniform(-4, 4)), m='wood2')

    @prop(0.2, False)
    def grate(m):
        m.box((0, 0.005, 0), (1.0, 0.02, 0.6), m='black')
        for i in range(9): m.box((-0.44 + i * 0.11, 0.02, 0), (0.04, 0.02, 0.6), m='iron')
        for s in (-1, 1): m.box((0, 0.02, s * 0.3), (1.06, 0.03, 0.06), m='iron'); m.box((s * 0.5, 0.02, 0), (0.06, 0.03, 0.6), m='iron')

    @prop(0.2, False)
    def shackles(m):
        for s in (-1, 1):
            m.box((s * 0.5, 0, 0.02), (0.12, 0.12, 0.04), m='iron')
            for i in range(6): m.torus((s * 0.5 - s * i * 0.02, -0.1 - i * 0.1, 0.06), 0.045, 0.012, rot=(90, 90 * (i % 2), 0), n=6, k=3, m='iron')
            m.torus((s * 0.38, -0.75, 0.07), 0.08, 0.02, rot=(90, 0, 0), n=10, k=4, m='iron')

    @prop(0.3)
    def bucket(m):
        m.lathe([(0, 0), (0.15, 0), (0.2, 0.35), (0.18, 0.35), (0.14, 0.05), (0, 0.05)], n=10, m='wood'); m.torus((0, 0.25, 0), 0.19, 0.012, n=10, k=3, m='iron')
        m.tube([(-0.2, 0.33, 0), (-0.1, 0.5, 0), (0.1, 0.5, 0), (0.2, 0.33, 0)], 0.01, n=3, m='iron')

    @prop(0.4)
    def planks(m):
        r = m.rng
        for i in range(8): m.box((r.uniform(-0.3, 0.3), 0.04 + i * 0.05, r.uniform(-0.3, 0.3)), (1.6, 0.05, 0.2), rot=(r.uniform(-5, 5), r.uniform(-40, 40), r.uniform(-6, 6)), m=r.choice(['wood', 'wood2', 'wood3']))

    @prop(0.4)
    def charred(m):
        r = m.rng
        for i in range(9): m.box((r.uniform(-0.5, 0.5), 0.1 + i * 0.06, r.uniform(-0.5, 0.5)), (r.uniform(1, 2.2), 0.14, 0.16), rot=(r.uniform(-10, 10), r.uniform(0, 180), r.uniform(-15, 15)), m='char')
        for i in range(6): m.rock((r.uniform(-0.7, 0.7), 0.08, r.uniform(-0.7, 0.7)), 0.1, m='ember')

    @prop(0.8)
    def boulder(m):
        r = m.rng
        m.rock((0, 0.5, 0), (1.3, 0.9, 1.0), jit=0.18, sub=2, m='stone2', sharp=35)
        for i in range(5): m.rock((r.uniform(-1.3, 1.3), 0.2, r.uniform(-1, 1)), r.uniform(0.2, 0.5), m='conc')

    # floor two: utility clutter
    @prop(0.2, False)
    def cagelamp(m):  # wall at z=0
        m.box((0, 0, 0.03), (0.24, 0.34, 0.06), m='dark', bev=0.01); m.ball((0, 0, 0.14), (0.08, 0.12, 0.08), n=8, m='lamp')
        for y in (-0.08, 0, 0.08): m.torus((0, y, 0.14), 0.11, 0.008, n=8, k=3, m='iron')
        m.cyl((0, 0.17, 0.04), (0, 3.0, 0.04), 0.02, n=4, m='grey'); m.mark('light', (0, 0, 0.2))

    @prop(0.3)
    def cone(m):
        m.box((0, 0.02, 0), (0.4, 0.04, 0.4), m='orange'); m.cyl((0, 0.04, 0), (0, 0.7, 0), 0.15, 0.03, n=10, m='orange'); m.cyl((0, 0.35, 0), (0, 0.47, 0), 0.098, 0.077, n=10, m='white')

    @prop(0.3)
    def pallet(m):
        for i in range(6): m.box((-0.5 + i * 0.2, 0.13, 0), (0.14, 0.025, 1.0), m='wood3')
        for z in (-0.45, 0, 0.45): m.box((0, 0.06, z), (1.15, 0.11, 0.1), m='wood')

    @prop(0.4)
    def boxes(m):
        pallet(m); r = m.rng
        for i, (x, y, z, s) in enumerate(((-0.27, 0.4, -0.2, 0.5), (0.28, 0.4, -0.2, 0.5), (-0.25, 0.35, 0.28, 0.42), (0.25, 0.37, 0.27, 0.45), (0, 0.85, -0.15, 0.45))):
            rot = (0, r.uniform(-8, 8), 0); m.box((x, y, z), (s, s, s * 0.9), rot=rot, m='card', bev=0.01); m.box((x, y + s / 2, z), (0.07, 0.01, s * 0.9), rot=rot, m='khaki')

    @prop(0.3, False)
    def fusebox(m):
        m.box((0, 0, 0.12), (0.6, 0.8, 0.24), m='grey', bev=0.02); m.prism([(-0.1, -0.08), (0.1, -0.08), (0, 0.1)], 0.01, c=(0, 0.1, 0.245), m='yellow')
        for x in (-0.15, 0, 0.15): m.cyl((x, 0.4, 0.08), (x, 3.5, 0.08), 0.025, n=5, m='steelk')
        m.box((0.33, 0, 0.15), (0.05, 0.2, 0.05), m='red')

    @prop(0.2, False)
    def vent(m):
        m.box((0, 0, 0.03), (1.0, 0.6, 0.06), m='grey', bev=0.01); m.box((0, 0, 0.062), (0.88, 0.48, 0.01), m='black')
        for i in range(6): m.box((0, -0.2 + i * 0.08, 0.08), (0.88, 0.05, 0.01), rot=(40, 0, 0), m='steelk')

    @prop(0.3)
    def mopbucket(m):
        m.box((0, 0.25, 0), (0.4, 0.35, 0.55), m='yellow', bev=0.04); m.box((0, 0.5, -0.15), (0.3, 0.2, 0.2), m='grey')
        for sx in (-1, 1):
            for sz in (-1, 1): m.ball((sx * 0.15, 0.04, sz * 0.2), 0.04, n=5, m='black')
        m.cyl((0, 0.3, 0.1), (0.2, 1.6, 0.0), 0.015, n=5, m='wood3')
        with m.at((0.7, 0, 0.2), (0, 30, 0)):
            for s in (-1, 1): m.box((0, 0.3, s * 0.1), (0.3, 0.62, 0.02), rot=(-s * 14, 0, 0), m='yellow')

    @prop(0.3)
    def oildrum(m):
        m.cyl((0, 0, 0), (0, 0.9, 0), 0.3, n=14, m='paintm', bev=0.01)
        for y in (0.3, 0.6): m.torus((0, y, 0), 0.3, 0.015, n=14, k=3, m='paintm')
        m.cyl((0.15, 0.9, 0), (0.15, 0.92, 0), 0.04, n=6, m='dark')

    @prop(0.2, False)
    def striplight(m):  # origin at the tube
        m.box((0, 0.06, 0), (1.4, 0.07, 0.24), m='enamel', bev=0.01)
        for z in (-0.06, 0.06): m.cyl((-0.62, 0.0, z), (0.62, 0.0, z), 0.022, n=6, m='tube')
        for x in (-0.5, 0.5): m.cyl((x, 0.1, 0), (x, 4, 0), 0.008, n=3, m='dark')

    @prop(0.1, False)
    def exitsign(m):
        m.box((0, 0, 0.04), (0.5, 0.22, 0.08), m='white'); m.box((0, 0, 0.082), (0.44, 0.17, 0.01), m='exitg')
        m.prism([(-0.12, -0.02), (0.03, -0.02), (0.03, -0.06), (0.13, 0), (0.03, 0.06), (0.03, 0.02), (-0.12, 0.02)], 0.01, c=(0, 0, 0.09), m='white')

    # ------------------------------------------------------------ guild
    @prop(0.5)
    def bed(m):
        m.box((0, 0.3, 0), (1.2, 0.2, 2.1), m='wood2', bev=0.02); m.box((0, 0.5, 0), (1.1, 0.22, 2.0), m='cream', bev=0.06)
        m.box((0, 0.56, 0.35), (1.18, 0.2, 1.4), m='quilt1', bev=0.07); m.box((0.02, 0.67, -0.25), (1.16, 0.08, 0.3), rot=(0, 4, 0), m='quilt3', bev=0.03)
        m.box((0, 0.68, -0.72), (0.7, 0.16, 0.4), m='white', bev=0.07)
        for sx in (-1, 1):
            m.box((sx * 0.6, 0.6, -1.05), (0.1, 1.2, 0.1), m='wood2'); m.box((sx * 0.6, 0.35, 1.05), (0.1, 0.7, 0.1), m='wood2')
            m.ball((sx * 0.6, 1.25, -1.05), 0.07, n=6, m='wood2'); m.ball((sx * 0.6, 0.74, 1.05), 0.07, n=6, m='wood2')
        m.box((0, 0.85, -1.05), (1.1, 0.5, 0.05), m='wood'); m.box((0, 0.5, 1.05), (1.1, 0.25, 0.05), m='wood')

    @prop(0.4)
    def curios(m):  # shelves of oddments
        r = m.rng
        for s in (-1, 1): m.box((s * 0.8, 1.1, 0), (0.06, 2.2, 0.4), m='wood2')
        m.box((0, 1.1, -0.19), (1.6, 2.2, 0.03), m='wood2'); m.box((0, 2.22, 0.02), (1.76, 0.08, 0.46), m='wood2', bev=0.02)
        for k in range(5):
            y = 0.1 + k * 0.52; m.box((0, y, 0), (1.6, 0.05, 0.4), m='wood')
            if k == 4: break
            y += 0.025; x = -0.65
            while x < 0.6:
                t = r.randrange(7)
                if t == 0:
                    for i in range(3): m.box((x + 0.12, y + 0.03 + i * 0.06, 0), (0.26, 0.055, 0.2), rot=(0, r.uniform(-15, 15), 0), m=r.choice(['book1', 'book2', 'book3']))
                    x += 0.3
                elif t == 1: jug_(m, x + 0.1, y, 0, 0.8); x += 0.26
                elif t == 2: m.ball((x + 0.1, y + 0.1, 0.02), (0.09, 0.1, 0.11), n=8, m='bone'); [m.ball((x + 0.1 + s * 0.035, y + 0.11, 0.12), 0.025, n=5, m='black') for s in (-1, 1)]; x += 0.24
                elif t == 3: m.box((x + 0.1, y + 0.13, 0), (0.2, 0.26, 0.03), rot=(-10, 0, 0), m='gold'); m.box((x + 0.1, y + 0.13, 0.018), (0.15, 0.2, 0.01), rot=(-10, 0, 0), m='book2'); m.ball((x + 0.1, y + 0.14, 0.03), (0.04, 0.05, 0.01), n=6, m='cream'); x += 0.26
                elif t == 4: m.cyl((x + 0.08, y, 0), (x + 0.08, y + 0.03, 0), 0.07, n=8, m='brass'); m.ball((x + 0.08, y + 0.13, 0), 0.1, n=10, m='magic'); x += 0.22
                elif t == 5:
                    for i in range(4): m.cyl((x + 0.04, y + 0.04 + (i // 2) * 0.07, -0.12), (x + 0.04 + 0, y + 0.04 + (i // 2) * 0.07, 0.12), 0.035, n=6, m='paper'); x += 0.075 if i % 2 else 0
                    x += 0.08
                else: m.spike((x + 0.08, y, 0), (0.1, 1, 0), 0.25, 0.06, n=5, m='goo'); m.spike((x + 0.14, y, 0.03), (0.5, 1, 0), 0.15, 0.04, n=5, m='goo'); x += 0.24

    @prop(0.4)
    def cabinet(m):  # low sideboard, top at 1.15
        m.box((0, 0.6, 0), (1.5, 1.0, 0.8), m='wood2', bev=0.02); m.box((0, 1.12, 0), (1.6, 0.06, 0.9), m='wood', bev=0.015)
        for s in (-1, 1):
            m.box((s * 0.37, 0.55, 0.405), (0.66, 0.7, 0.03), m='wood', bev=0.01); m.ball((s * 0.1, 0.6, 0.44), 0.03, n=6, m='brass')
            for z in (-0.33, 0.33): m.box((s * 0.68, 0.05, z), (0.1, 0.1, 0.1), m='wood2')
        m.box((0, 0.99, 0.405), (1.4, 0.14, 0.03), m='wood')

    @prop(0.3)
    def schooldesk(m):  # classroom chair with a writing arm
        m.box((0, 0.45, 0), (0.42, 0.04, 0.42), m='wood3', bev=0.01); m.box((0, 0.78, -0.22), (0.42, 0.2, 0.03), rot=(-8, 0, 0), m='wood3', bev=0.01)
        for sx in (-1, 1):
            m.tube([(sx * 0.19, 0, 0.2), (sx * 0.19, 0.44, 0.18), (sx * 0.19, 0.44, -0.18), (sx * 0.19, 0.85, -0.24)], 0.014, n=4, m='steelk'); m.cyl((sx * 0.19, 0, -0.22), (sx * 0.19, 0.44, -0.18), 0.014, n=4, m='steelk')
        m.cyl((0.21, 0.44, -0.1), (0.25, 0.7, 0.0), 0.014, n=4, m='steelk'); m.box((0.12, 0.71, 0.18), (0.36, 0.025, 0.4), m='wood3', bev=0.01)

    @prop(0.3)
    def logs(m):
        for i, (x, y) in enumerate(((-0.2, 0.1), (0, 0.1), (0.2, 0.1), (-0.1, 0.27), (0.1, 0.27), (0, 0.44))):
            m.cyl((x, y, -0.3), (x, y, 0.3 + (i % 2) * 0.05), 0.1, n=7, m='bark'); m.cyl((x, y, 0.3 + (i % 2) * 0.05), (x, y, 0.31 + (i % 2) * 0.05), 0.08, n=7, m='wood3')

    @prop(0.2)
    def books(m):
        r = m.rng
        for i in range(5): m.box((r.uniform(-0.02, 0.02), 0.035 + i * 0.07, 0), (0.3, 0.065, 0.22), rot=(0, r.uniform(-20, 20), 0), m=r.choice(['book1', 'book2', 'book3', 'leather']), bev=0.008)
        m.box((0.35, 0.03, 0.1), (0.28, 0.06, 0.2), rot=(0, 40, 0), m='book1')

    @prop(0.2, False)
    def chandelier(m):  # origin at the ring
        m.torus((0, 0, 0), 0.6, 0.03, n=20, k=4, m='iron'); m.cyl((0, 0.8, 0), (0, 3, 0), 0.015, n=4, m='iron')
        for x, _, z in ring(3, 0.6): m.cyl((x, 0, z), (0, 0.8, 0), 0.01, n=3, m='iron')
        for x, _, z in ring(8, 0.6): m.cyl((x, 0, z), (x, 0.18, z), 0.03, n=6, m='wax'); m.ball((x, 0.22, z), (0.016, 0.04, 0.016), n=5, m='fire')

    @prop(0.3)
    def armchair(m):
        m.box((0, 0.3, 0), (0.8, 0.3, 0.8), m='leather', bev=0.06); m.box((0, 0.75, -0.35), (0.8, 0.8, 0.18), rot=(-8, 0, 0), m='leather', bev=0.07)
        for s in (-1, 1): m.box((s * 0.42, 0.5, 0), (0.16, 0.4, 0.8), m='leather', bev=0.06)
        legs4(m, 0.7, 0.7, 0.16, 0.03)

    @prop(0.3, False)
    def chalkboard(m):
        m.box((0, 0, 0.03), (2.2, 1.2, 0.05), m='wood2', bev=0.01); m.box((0, 0, 0.058), (2.06, 1.06, 0.01), m='slate'); m.box((0, -0.62, 0.08), (2.2, 0.04, 0.12), m='wood')
        r = m.rng
        for i in range(18):  # eighteen floors, narrowing
            w = 0.8 * (1 - i / 19); m.box((-0.5, 0.42 - i * 0.05, 0.065), (w, 0.015, 0.005), m='chalk')
        for i in range(7): m.box((0.2 + r.uniform(0, 0.2), 0.38 - i * 0.12, 0.065), (r.uniform(0.3, 0.6), 0.02, 0.005), m='chalk')

    @prop(0.2)
    def globe(m):
        m.cyl((0, 0, 0), (0, 0.05, 0), 0.25, 0.2, n=10, m='wood2'); m.cyl((0, 0, 0), (0, 0.8, 0), 0.03, n=6, m='wood2')
        m.ball((0, 1.05, 0), 0.25, n=14, m='book2'); m.torus((0, 1.05, 0), 0.29, 0.015, rot=(90, 0, 20), n=16, k=3, m='brass')
        for i in range(5): a = i * 1.7; m.ball((S(a) * 0.2, 1.05 + (i % 3 - 1) * 0.1, C(a) * 0.2), (0.08, 0.1, 0.08), n=6, m='khaki')

    # ------------------------------------------------------------ safe rooms
    @prop(0.5)
    def booth2(m):
        m.box((0, 0.75, 0), (0.8, 0.05, 1.3), m='enamel', bev=0.015); m.box((0, 0.75, 0), (0.82, 0.025, 1.32), m='chrome')
        m.cyl((0, 0, 0), (0, 0.73, 0), 0.05, n=8, m='chrome'); m.cyl((0, 0, 0), (0, 0.04, 0), 0.3, n=10, m='chrome')
        for s in (-1, 1):
            m.box((s * 0.8, 0.2, 0), (0.48, 0.4, 1.26), m='dark')
            for k in range(3): m.box((s * 0.8, 0.47, -0.43 + k * 0.43), (0.52, 0.13, 0.42), m='vinylb', bev=0.04)
            for k in range(4): m.box((s * 1.06, 0.85, -0.48 + k * 0.32), (0.14, 0.8, 0.31), rot=(0, 0, -s * 8), m='vinylb', bev=0.04)
        m.box((0, 0.84, -0.5), (0.14, 0.13, 0.1), m='chrome'); m.cyl((0.12, 0.775, -0.5), (0.12, 0.95, -0.5), 0.03, 0.025, n=6, m='red'); m.cyl((-0.12, 0.775, -0.5), (-0.12, 0.95, -0.5), 0.03, 0.025, n=6, m='yellow')

    @prop(0.4)
    def kitchenline(m):  # fryers and griddle behind the counter
        m.box((0, 0.45, 0), (3.6, 0.9, 0.7), m='steelk', bev=0.02); m.box((-0.9, 0.92, 0), (1.4, 0.04, 0.6), m='dark')
        for i in range(3): m.box((0.4 + i * 0.45, 0.92, 0), (0.38, 0.05, 0.5), m='dark'); m.box((0.4 + i * 0.45, 1.02, 0.05), (0.25, 0.15, 0.3), m='steel'); m.cyl((0.4 + i * 0.45, 1.08, 0.2), (0.4 + i * 0.45, 1.15, 0.45), 0.015, n=4, m='black')
        for i in range(6): m.cyl((-1.6 + i * 0.6, 0.75, 0.35), (-1.6 + i * 0.6, 0.75, 0.39), 0.035, n=6, m='black')
        for i in range(5): m.cyl((-1.4 + i * 0.25, 0.94, (i % 2) * 0.2 - 0.1), (-1.4 + i * 0.25, 0.97, (i % 2) * 0.2 - 0.1), 0.07, n=8, m='food')
        m.box((0, 1.3, -0.33), (3.6, 0.8, 0.04), m='steelk')
        m.prism([(-0.45, 0), (0.45, 0), (0.3, 0.5), (-0.45, 0.5)], 3.7, c=(0, 2.0, 0.1), rot=(0, -90, 0), m='steelk')

    @prop(0.3)
    def drinks(m):
        m.box((0, 0.45, 0), (1.2, 0.9, 0.6), m='paint', bev=0.02); m.box((0, 1.3, -0.1), (1.0, 0.8, 0.4), m='steelk', bev=0.02); m.box((0, 1.55, 0.105), (0.9, 0.25, 0.01), m='screen')
        for i in range(5): m.box((-0.36 + i * 0.18, 1.3, 0.14), (0.06, 0.12, 0.08), m=('red', 'orange', 'green', 'black', 'blue')[i])
        for i in range(3): m.cyl((0.3 + i * 0.1 - 0.6, 0.9, 0.2), (0.3 + i * 0.1 - 0.6, 1.2, 0.2), 0.04, 0.05, n=8, m='white')

    @prop(0.3)
    def trashbin(m):
        m.box((0, 0.55, 0), (0.6, 1.1, 0.6), m='paint', bev=0.03); m.box((0, 0.9, 0.305), (0.4, 0.2, 0.02), m='dark'); m.box((0, 1.12, 0), (0.5, 0.04, 0.4), m='red')

    @prop(0.3)
    def plantpot(m):
        r = m.rng
        m.lathe([(0, 0), (0.18, 0), (0.25, 0.45), (0.27, 0.45), (0.27, 0.5), (0, 0.46)], n=12, m='terracotta')
        for i in range(12):
            a = i * 2.4; L = r.uniform(0.5, 1.1); o = r.uniform(0.2, 0.5)
            m.tube([(0, 0.45, 0), (S(a) * o * 0.4, 0.45 + L * 0.7, C(a) * o * 0.4), (S(a) * o, 0.45 + L, C(a) * o), (S(a) * o * 1.4, 0.45 + L * 0.85, C(a) * o * 1.4)], [0.02, 0.06, 0.05, 0.005], n=3, m='plant')

    @prop(0.4)
    def waitchairs(m):  # a row of linked waiting-room seats
        m.box((0, 0.36, 0), (2.8, 0.06, 0.08), m='steelk')
        for x in (-1.2, 1.2): m.box((x, 0.18, 0), (0.06, 0.36, 0.06), m='steelk'); m.box((x, 0.02, 0), (0.06, 0.04, 0.55), m='steelk')
        for i in range(5):
            x = -1.12 + i * 0.56; m.box((x, 0.44, 0.03), (0.48, 0.06, 0.45), m='paint', bev=0.02); m.box((x, 0.75, -0.22), (0.48, 0.42, 0.05), rot=(-10, 0, 0), m='paint', bev=0.02)

    @prop(0.3)
    def curtain(m):  # privacy curtain on a rail, running along z
        m.cyl((0, 2.1, -1.1), (0, 2.1, 1.1), 0.015, n=5, m='chrome')
        for z in (-1.1, 1.1): m.cyl((0, 0, z), (0, 2.1, z), 0.018, n=5, m='chrome'); m.box((0, 0.02, z), (0.4, 0.04, 0.05), m='chrome')
        for i in range(14): m.box((0.03 if i % 2 else -0.03, 1.2, -1.0 + i * 0.12), (0.015, 1.7, 0.15), rot=(0, 30 if i % 2 else -30, 0), m='curtain')

    @prop(0.3, False)
    def fountain(m):
        m.box((0, 0.9, 0.22), (0.45, 0.3, 0.44), m='steelk', bev=0.04); m.box((0, 1.052, 0.24), (0.32, 0.01, 0.3), m='dark'); m.cyl((0.1, 1.05, 0.35), (0.1, 1.1, 0.35), 0.02, n=6, m='chrome')
        m.box((0, 0.5, 0.12), (0.3, 0.6, 0.24), m='steelk')

    @prop(0.3, False)
    def sink(m):
        m.box((0, 0.85, 0.25), (0.6, 0.15, 0.45), m='enamel', bev=0.04); m.box((0, 0.926, 0.27), (0.42, 0.01, 0.3), m='grey'); m.cyl((0, 0.3, 0.1), (0, 0.8, 0.1), 0.03, n=6, m='chrome')
        m.tube([(0, 0.92, 0.08), (0, 1.05, 0.08), (0, 1.05, 0.2)], 0.015, n=5, m='chrome'); m.box((0, 1.6, 0.02), (0.55, 0.7, 0.03), m='mirror')

    @prop(0.1, False)
    def wallclock(m):
        m.cyl((0, 0, 0), (0, 0, 0.05), 0.22, n=16, m='dark'); m.cyl((0, 0, 0.05), (0, 0, 0.055), 0.19, n=16, m='white')
        m.box((0.04, 0.03, 0.06), (0.015, 0.12, 0.005), rot=(0, 0, -50), m='black'); m.box((-0.03, 0.06, 0.06), (0.01, 0.16, 0.005), rot=(0, 0, 25), m='black')

    @prop(0.3)
    def prep(m):  # stainless prep table
        m.box((0, 0.9, 0), (2.0, 0.05, 0.8), m='steelk', bev=0.01); m.box((0, 0.25, 0), (1.9, 0.03, 0.7), m='steelk'); legs4(m, 1.9, 0.7, 0.9, 0.022, 'steelk')

    @prop(0.3)
    def wirerack(m):
        legs4(m, 1.2, 0.45, 1.9, 0.015, 'chrome')
        for k in range(5): m.box((0, 0.15 + k * 0.42, 0), (1.22, 0.02, 0.47), m='steelk')
        m.cyl((-0.3, 0.58, 0), (-0.3, 0.8, 0), 0.16, n=10, m='steelk'); m.box((0.3, 1.1, 0), (0.3, 0.2, 0.3), m='card')

    @prop(0.1)
    def toastertop(m):  # sits on a counter
        m.box((0, 0.13, 0), (0.36, 0.26, 0.22), m='chrome', bev=0.05)
        for z in (-0.05, 0.05): m.box((0, 0.262, z), (0.24, 0.01, 0.04), m='black'); m.box((0, 0.3, z), (0.16, 0.12, 0.025), m='mana')
        m.box((0.19, 0.15, 0), (0.04, 0.03, 0.06), m='black')
        for i in range(10): m.box((m.rng.uniform(-0.35, 0.35), 0.005, m.rng.uniform(-0.2, 0.25)), (0.015, 0.01, 0.015), m='cookie')

    # ------------------------------------------------------------ green room and studios
    @prop(0.5)
    def bar(m):
        m.box((0, 0.52, 0), (3.0, 1.04, 0.6), m='wood2', bev=0.02); m.box((0, 1.07, 0.05), (3.2, 0.06, 0.8), m='enamel', bev=0.02)
        for i in range(6): m.box((-1.25 + i * 0.5, 0.55, 0.305), (0.42, 0.8, 0.02), m='velvetb', bev=0.01)
        m.cyl((-1.5, 0.2, 0.42), (1.5, 0.2, 0.42), 0.025, n=6, m='brass'); m.box((0, 1.0, 0.33), (3.0, 0.03, 0.02), m='gold')

    @prop(0.3, False)
    def backbar(m):
        r = m.rng
        m.box((0, 0.6, 0.02), (2.8, 1.3, 0.04), m='mirror')
        for y in (0.1, 0.6):
            m.box((0, y, 0.15), (2.8, 0.04, 0.26), m='wood2')
            for i in range(14):
                x = -1.25 + i * 0.19; h = r.uniform(0.22, 0.34)
                m.lathe([(0, 0), (0.045, 0), (0.045, h * 0.65), (0.015, h * 0.8), (0.015, h), (0, h)], c=(x, y + 0.02, 0.15), n=6, m=r.choice(['amber', 'bottle', 'glass', 'book1']))

    @prop(0.2, False)
    def rounddoor(m):
        m.cyl((0, 1.2, 0), (0, 1.2, 0.12), 1.2, n=28, m='brass'); m.cyl((0, 1.2, 0.12), (0, 1.2, 0.16), 1.05, n=28, m='navy')
        m.torus((0, 1.2, 0.17), 0.8, 0.03, rot=(90, 0, 0), n=24, k=4, m='tierglow'); m.torus((0, 1.2, 0.25), 0.25, 0.03, rot=(90, 0, 0), n=12, k=4, m='gold')
        for i in range(4): a = i * PI / 2; m.cyl((0, 1.2, 0.25), (S(a) * 0.25, 1.2 + C(a) * 0.25, 0.25), 0.02, n=4, m='gold')

    @prop(0.3)
    def treats(m):
        P.sidetable(m, mm='gold')
        m.lathe([(0, 0.8), (0.12, 0.8), (0.02, 0.84), (0.02, 1.0), (0.2, 1.08), (0.22, 1.14), (0.2, 1.14), (0, 1.1)], n=14, m='glass')
        m.ball((0, 1.12, 0), (0.18, 0.06, 0.18), n=8, m='kibble', jit=0.01)
        m.box((0.28, 0.93, 0.12), (0.16, 0.26, 0.08), rot=(0, -20, 0), m='pink', bev=0.02); m.ball((0.265, 0.94, 0.165), (0.05, 0.05, 0.01), n=6, m='white')

    @prop(0.3)
    def coffeetable(m):
        m.cyl((0, 0.4, 0), (0, 0.44, 0), 0.55, n=20, m='enamel', bev=0.01); m.torus((0, 0.42, 0), 0.56, 0.02, n=20, k=4, m='gold'); m.cyl((0, 0, 0), (0, 0.4, 0), 0.3, 0.15, n=12, m='gold')

    @prop(0.3, False)
    def seaview(m):  # porthole onto moonlit water
        m.torus((0, 0, 0), 0.45, 0.07, rot=(90, 0, 0), n=24, m='brass'); m.cyl((0, 0, -0.03), (0, 0, 0.0), 0.42, n=24, m='navy')
        m.prism([(C(a) * 0.41, -S(a) * 0.41) for a in [0.15 + i / 10 * (PI - 0.3) for i in range(11)]], 0.005, c=(0, 0, 0.004), m='book2')
        m.cyl((0.12, 0.18, 0.0), (0.12, 0.18, 0.01), 0.07, n=12, m='gloww')
        for i in range(6): m.box((0.12 + (i % 2) * 0.03, -0.1 - i * 0.045, 0.01), (0.16 - i * 0.015, 0.012, 0.005), m='cool')
        for i in range(9): m.box((m.rng.uniform(-0.3, 0.25), m.rng.uniform(0.02, 0.3), 0.005), (0.012, 0.012, 0.005), m='gloww')
        for i in range(8): m.ball((S(i * PI / 4) * 0.45, C(i * PI / 4) * 0.45, 0.07), 0.025, n=5, m='gold')

    @prop(0.5)
    def throne(m):  # the Maestro's chair
        m.box((0, 0.5, 0), (1.0, 0.15, 0.9), m='wood2', bev=0.03); m.box((0, 0.63, 0.02), (0.86, 0.14, 0.8), m='throner', bev=0.05)
        m.prism([(-0.55, 0), (0.55, 0), (0.6, 1.5), (0.3, 1.9), (0, 2.3), (-0.3, 1.9), (-0.6, 1.5)], 0.14, c=(0, 0.5, -0.45), m='wood2', bev=0.03)
        m.prism([(-0.4, 0.1), (0.4, 0.1), (0.42, 1.4), (0, 1.9), (-0.42, 1.4)], 0.06, c=(0, 0.55, -0.36), m='throner')
        legs4(m, 0.85, 0.75, 0.45, 0.06)
        for s in (-1, 1):
            m.box((s * 0.52, 0.85, 0), (0.14, 0.1, 0.8), m='wood2', bev=0.02); m.box((s * 0.52, 0.7, 0.3), (0.1, 0.3, 0.1), m='wood2')
            m.ball((s * 0.52, 0.95, 0.45), (0.11, 0.11, 0.13), n=8, m='bone'); m.cyl((s * 0.52, 0.92, 0.55), (s * 0.52, 0.9, 0.68), 0.06, 0.05, n=8, m='bone')
            for k in (-1, 1): m.ball((s * 0.52 + k * 0.05, 0.98, 0.56), 0.025, n=5, m='black'); m.spike((s * 0.52 + k * 0.06, 0.88, 0.62), (k * 0.4, 1, 0.3), 0.1, 0.02, m='bone')
            m.spike((s * 0.55, 2.0, -0.45), (s * 0.5, 1, 0), 0.4, 0.06, m='bone')

    @prop(0.5)
    def pod(m):  # water-filled viewing pod
        m.cyl((0, 0, 0), (0, 0.3, 0), 0.8, 0.75, n=14, m='dark'); m.cyl((0, 0.3, 0), (0, 2.0, 0), 0.68, n=14, m='podw', caps=False)
        m.lathe([(0.68, 2.0), (0.6, 2.3), (0.35, 2.55), (0, 2.62)], n=14, m='podw', sharp=70); m.torus((0, 0.32, 0), 0.7, 0.05, n=14, k=4, m='brass'); m.torus((0, 2.0, 0), 0.7, 0.04, n=14, k=4, m='brass')
        m.ball((0, 1.3, 0.66), (0.22, 0.4, 0.05), n=8, m='navy'); m.prism([(-0.2, -0.3), (0.2, -0.3), (0, 0)], 0.02, c=(0, 0.95, 0.69), m='navy')

    @prop(0.3)
    def trailerchair(m):
        m.box((0, 0.45, 0), (0.5, 0.08, 0.5), m='grey', bev=0.02); m.box((0, 0.85, -0.24), (0.5, 0.6, 0.06), m='grey', bev=0.02)
        m.cyl((0, 0, 0), (0, 0.42, 0), 0.05, n=8, m='steelk'); m.cyl((0, 0, 0), (0, 0.03, 0), 0.25, n=10, m='steelk')

    @prop(0.3, False)
    def console(m):
        m.box((0, 1.2, 0.15), (1.6, 0.9, 0.3), m='dark', bev=0.03); m.box((0, 1.3, 0.305), (1.3, 0.5, 0.01), m='holo')
        for i in range(10): m.box((-0.6 + i * 0.13, 0.9, 0.31), (0.07, 0.05, 0.02), m=('exitg', 'potion', 'lamp')[i % 3])

    # ------------------------------------------------------------ camp
    @prop(0.3)
    def blankets(m):
        r = m.rng
        for i in range(6): m.ball((r.uniform(-0.5, 0.5), 0.08 + i * 0.05, r.uniform(-0.4, 0.4)), (r.uniform(0.4, 0.7), 0.12, r.uniform(0.35, 0.55)), n=8, m=r.choice(['quilt1', 'quilt2', 'quilt3', 'quilt4', 'blanket']), jit=0.04)
        m.box((0.7, 0.1, 0.3), (0.5, 0.14, 0.35), rot=(0, 30, 0), m='cream', bev=0.06)

    @prop(0.3)
    def mattress(m):
        m.box((0, 0.1, 0), (0.95, 0.2, 1.95), m='cream', bev=0.06); m.box((0.03, 0.22, 0.3), (1.0, 0.08, 1.3), rot=(0, 5, 0), m='paint', bev=0.04); m.box((0, 0.26, -0.7), (0.55, 0.13, 0.35), m='white', bev=0.06)

    @prop(0.2)
    def walker(m):
        for s in (-1, 1):
            m.tube([(s * 0.28, 0, 0.25), (s * 0.26, 0.85, 0.2), (s * 0.26, 0.85, -0.2), (s * 0.28, 0, -0.25)], 0.015, n=4, m='chrome'); m.cyl((s * 0.26, 0.86, -0.15), (s * 0.26, 0.86, 0.05), 0.022, n=5, m='black')
            m.ball((s * 0.28, 0.04, -0.25), 0.04, n=6, m='pine')
        m.cyl((-0.26, 0.75, 0.21), (0.26, 0.75, 0.21), 0.015, n=4, m='chrome'); m.cyl((-0.27, 0.5, 0.22), (0.27, 0.5, 0.22), 0.015, n=4, m='chrome')

    @prop(0.3)
    def luggage(m):
        m.box((0, 0.35, 0), (0.5, 0.7, 0.28), m='quilt4', bev=0.04); m.box((0, 0.75, 0), (0.2, 0.1, 0.03), m='black')
        m.box((0.55, 0.14, 0.1), (0.6, 0.28, 0.42), rot=(0, 20, 0), m='quilt2', bev=0.04); m.cyl((-0.6, 0.18, -0.2), (-0.4, 0.18, 0.4), 0.18, n=10, m='quilt1')

    @prop(0.1)
    def lantern(m):
        m.cyl((0, 0, 0), (0, 0.05, 0), 0.1, n=8, m='dark'); m.cyl((0, 0.05, 0), (0, 0.25, 0), 0.07, n=8, m='lamp'); m.cyl((0, 0.25, 0), (0, 0.32, 0), 0.1, 0.04, n=8, m='dark')
        m.tube([(-0.08, 0.28, 0), (0, 0.42, 0), (0.08, 0.28, 0)], 0.008, n=3, m='iron')

    # ------------------------------------------------------------ workshop, gym, rave
    @prop(0.4)
    def tyres(m):
        for i in range(5): m.torus((0.03 * (i % 2), 0.1 + i * 0.19, 0), 0.3, 0.1, n=14, k=6, m='rubber')
        m.torus((0.6, 0.36, 0.1), 0.3, 0.1, rot=(75, 30, 0), n=14, k=6, m='rubber')

    @prop(0.3)
    def spools(m):
        for x, z, s in ((0, 0, 1), (0.75, 0.2, 0.7)):
            with m.at((x, 0, z), s=s):
                for y in (0, 0.5): m.cyl((0, y, 0), (0, y + 0.05, 0), 0.4, n=14, m='wood3')
                m.cyl((0, 0.05, 0), (0, 0.5, 0), 0.3, n=14, m='rope')

    @prop(0.4)
    def scrap(m):
        r = m.rng
        for i in range(16):
            p = (r.uniform(-0.8, 0.8), r.uniform(0.05, 0.5), r.uniform(-0.6, 0.6)); rot = (r.uniform(-40, 40), r.uniform(0, 180), r.uniform(-40, 40))
            if i % 3 == 0: m.box(p, (0.8, 0.03, 0.5), rot=rot, m=r.choice(['rust', 'rust2', 'iron']))
            elif i % 3 == 1: m.cyl(p, (p[0] + r.uniform(-0.8, 0.8), p[1] + r.uniform(-0.1, 0.5), p[2] + r.uniform(-0.8, 0.8)), 0.05, n=6, m=r.choice(['copper', 'iron', 'rust']))
            else: m.torus(p, 0.2, 0.05, rot=rot, n=10, k=4, m='brass')

    @prop(0.4, False)
    def gear(m):  # wall gear, origin at hub
        m.torus((0, 0, 0.1), 1.0, 0.12, rot=(90, 0, 0), n=24, k=4, m='rust'); m.cyl((0, 0, 0), (0, 0, 0.25), 0.25, n=10, m='iron')
        for i in range(16): a = i / 16 * 2 * PI; m.box((S(a) * 1.15, C(a) * 1.15, 0.1), (0.18, 0.22, 0.16), rot=(0, 0, -math.degrees(a)), m='rust')
        for i in range(3): m.box((0, 0, 0.1), (0.12, 2.0, 0.1), rot=(0, 0, i * 60), m='rust2')

    @prop(0.5)
    def squat(m):  # power cage
        for sx in (-1, 1):
            for sz in (-1, 1): m.box((sx * 0.65, 1.2, sz * 0.6), (0.08, 2.4, 0.08), m='dark')
            m.box((sx * 0.65, 2.4, 0), (0.08, 0.08, 1.28), m='dark'); m.box((sx * 0.65, 0.04, 0), (0.08, 0.08, 1.5), m='dark'); m.box((sx * 0.65, 0.8, 0), (0.05, 0.05, 1.2), m='red')
            for k in range(3): m.cyl((sx * (0.85 + k * 0.07), 1.45, 0.7), (sx * (0.91 + k * 0.07), 1.45, 0.7), 0.23, n=14, m=('dark', 'red', 'dark')[k])
        m.box((0, 2.4, -0.6), (1.38, 0.08, 0.08), m='dark'); m.cyl((-0.65, 2.35, 0.7), (0.65, 2.35, 0.7), 0.02, n=6, m='chrome'); m.cyl((-1.15, 1.45, 0.7), (1.15, 1.45, 0.7), 0.02, n=6, m='chrome')

    @prop(0.5)
    def cables(m):  # cable crossover machine
        for s in (-1, 1):
            m.box((s * 1.4, 1.2, 0), (0.1, 2.4, 0.5), m='grey'); m.box((s * 1.25, 0.5, 0), (0.2, 0.8, 0.3), m='dark'); m.box((s * 1.4, 0.04, 0), (0.3, 0.08, 1.0), m='grey')
            m.cyl((s * 1.3, 2.0, 0.2), (s * 0.9, 1.3, 0.4), 0.01, n=3, m='black'); m.torus((s * 0.9, 1.25, 0.4), 0.07, 0.015, rot=(90, 0, 0), n=8, k=3, m='black')
        m.box((0, 2.4, 0), (2.9, 0.12, 0.2), m='red')

    @prop(0.3, False)
    def punchbag(m):
        m.cyl((0, 0, 0), (0, -1.0, 0), 0.015, n=4, m='iron'); m.cyl((0, -2.4, 0), (0, -1.1, 0), 0.22, n=12, m='vinyl', bev=0.05)
        for x, _, z in ring(3, 0.18, -1.1): m.cyl((x, -1.1, z), (0, -0.9, 0), 0.01, n=3, m='iron')

    @prop(0.3)
    def kettles(m):
        for i in range(5):
            x = -0.6 + i * 0.3; s = 0.8 + i * 0.1; m.ball((x, 0.12 * s, (i % 2) * 0.1), 0.13 * s, n=8, m='dark'); m.torus((x, 0.26 * s, (i % 2) * 0.1), 0.07 * s, 0.02, rot=(90, 0, 0), n=8, k=4, m='dark')
        m.ball((0.2, 0.3, -0.6), 0.3, n=12, m='blue'); m.ball((-0.5, 0.25, -0.6), 0.25, n=12, m='purple')

    @prop(0.4)
    def lockers(m):
        for i in range(6):
            x = -1.25 + i * 0.5; m.box((x, 0.95, 0), (0.49, 1.9, 0.5), m='paint', bev=0.01)
            for k in range(3): m.box((x, 1.6 + k * 0.06, 0.252), (0.25, 0.02, 0.01), m='black')
            m.box((x + 0.17, 1.0, 0.26), (0.03, 0.12, 0.02), m='chrome')

    @prop(0.3)
    def turnstile(m):
        m.box((0, 0.5, 0), (0.25, 1.0, 0.9), m='steelk', bev=0.03)
        for i in range(3): a = i * 2.094; m.cyl((0.12, 0.9, 0), (0.6, 0.9 - 0.3 + S(a) * 0.3, C(a) * 0.3), 0.02, n=5, m='chrome')

    @prop(0.3, False)
    def truss(m):  # 6 m lighting truss along x
        for y in (-0.2, 0.2):
            for z in (-0.2, 0.2): m.cyl((-3, y, z), (3, y, z), 0.03, n=5, m='steelk')
        for i in range(12):
            x = -3 + i * 0.5
            for z in (-0.2, 0.2): m.cyl((x, -0.2 if i % 2 else 0.2, z), (x + 0.5, 0.2 if i % 2 else -0.2, z), 0.015, n=3, m='steelk')
        for i in range(4):
            x = -2.2 + i * 1.47; m.cyl((x, -0.25, 0), (x, -0.6, 0.15), 0.16, 0.18, n=10, m='black'); m.cyl((x, -0.6, 0.15), (x, -0.62, 0.16), 0.14, n=10, m='tierglow')

    # ------------------------------------------------------------ shelter, distillery, kennel, barn
    @prop(0.4)
    def bunk(m):
        legs4(m, 0.9, 2.0, 1.8, 0.03, 'steelk')
        for y in (0.4, 1.4): m.box((0, y, 0), (0.9, 0.06, 2.0), m='steelk'); m.box((0, y + 0.1, 0), (0.85, 0.14, 1.95), m='canvas', bev=0.04); m.box((0, y + 0.2, -0.7), (0.5, 0.1, 0.3), m='cream', bev=0.04)

    @prop(0.3)
    def watercans(m):
        for i in range(6): x, z = (i % 3) * 0.35 - 0.35, (i // 3) * 0.3; m.box((x, 0.25, z), (0.3, 0.5, 0.25), m='blue', bev=0.04); m.cyl((x + 0.08, 0.5, z), (x + 0.08, 0.55, z), 0.04, n=6, m='white')
        m.box((0, 0.72, 0.15), (0.7, 0.4, 0.5), m='card', bev=0.01); m.box((0, 0.72, 0.405), (0.2, 0.06, 0.01), m='red'); m.box((0, 0.72, 0.405), (0.06, 0.2, 0.01), m='red')

    @prop(0.5)
    def casks(m):  # rack of barrels on their sides
        for z in (-0.4, 0.4): m.box((0, 0.1, z), (3.0, 0.2, 0.15), m='wood2')
        for x, y in ((-0.95, 0.6), (0, 0.6), (0.95, 0.6), (-0.47, 1.4), (0.47, 1.4)):
            with m.at((x, y, -0.55), (90, 0, 0)): barrel_(m, 0, 0, 0, 1.15)

    @prop(0.2)
    def haybale(m):
        m.box((0, 0.3, 0), (1.2, 0.6, 0.6), m='hay', bev=0.05, jit=0.01)
        for x in (-0.3, 0.3): m.box((x, 0.3, 0), (0.03, 0.62, 0.62), m='rope')

    @prop(0.6)
    def barndoor(m):
        for s in (-1, 1):
            for i in range(8): m.box((s * (0.19 + i * 0.37), 2.6, 0), (0.36, 5.2, 0.15), m='barnred2' if i % 2 else 'barnred')
            for y in (0.3, 2.6, 4.9): m.box((s * 1.5, y, 0.1), (2.9, 0.25, 0.06), m='barnwhite')
            for x in (0.15, 2.85): m.box((s * x, 2.6, 0.1), (0.25, 5.2, 0.06), m='barnwhite')
            for y in (1.45, 3.75):
                for k in (-1, 1): m.box((s * 1.5, y, 0.1), (3.3, 0.2, 0.05), rot=(0, 0, k * 39), m='barnwhite')
            m.box((s * 3.2, 2.8, 0), (0.4, 5.6, 0.4), m='wood2')
        m.box((0, 5.5, 0.1), (7.2, 0.3, 0.3), m='iron'); m.box((0, 2.6, 0.09), (0.05, 5.1, 0.03), m='ember')

    @prop(0.3)
    def trough(m):
        m.box((0, 0.35, 0), (1.8, 0.5, 0.6), m='steelk', bev=0.03); m.box((0, 0.6, 0), (1.65, 0.02, 0.45), m='book2'); legs4(m, 1.6, 0.45, 0.12, 0.03, 'dark')

    @prop(0.3)
    def foldchair(m):
        m.box((0, 0.45, 0), (0.42, 0.03, 0.4), m='grey'); m.box((0, 0.8, -0.22), (0.42, 0.18, 0.03), rot=(-10, 0, 0), m='grey')
        for s in (-1, 1): m.cyl((s * 0.21, 0, 0.22), (s * 0.21, 0.9, -0.24), 0.014, n=4, m='steelk'); m.cyl((s * 0.21, 0, -0.22), (s * 0.21, 0.45, 0.15), 0.014, n=4, m='steelk')

    @prop(0.2)
    def litter(m):
        r = m.rng
        for i in range(16):
            a = r.uniform(0, 6.3); d = r.uniform(0, 1.4); x, z = S(a) * d, C(a) * d
            if i % 4 == 0: m.cyl((x, 0.04, z), (x + 0.12, 0.04, z + 0.05), 0.04, n=6, m=r.choice(['steel', 'red', 'green']))
            elif i % 4 == 1: m.rock((x, 0.06, z), 0.1, m=r.choice(['trash2', 'paper', 'bag']))
            else: m.box((x, 0.01 + i * 0.002, z), (r.uniform(0.15, 0.4), 0.01, r.uniform(0.15, 0.3)), rot=(0, r.uniform(0, 180), 0), m=r.choice(['paper', 'card', 'trash3']))

    @prop(0.6)
    def junk(m):  # a heap of discarded furniture
        m.box((0, 0.9, 0), (0.8, 1.8, 0.7), rot=(0, 20, 12), m='fridge', bev=0.04)
        m.box((0.9, 0.5, 0.2), (1.0, 0.2, 1.9), rot=(0, -30, 50), m='cream', bev=0.06)
        m.box((-0.9, 0.35, 0.3), (0.8, 0.7, 0.6), rot=(0, 40, 0), m='wood2', bev=0.03); m.box((-0.7, 0.38, 0.54), (0.55, 0.45, 0.02), rot=(0, 40, 0), m='glass')
        for i in range(3): m.torus((0.2 + i * 0.1, 0.12 + i * 0.2, 1.0), 0.32, 0.12, rot=(i * 8, 0, 0), n=12, k=5, m='rubber')

    @prop(0.4)
    def cocoon(m):
        m.ball((0, 0.7, 0), (0.45, 0.8, 0.45), n=10, m='web', jit=0.03)
        for i in range(5): m.torus((0, 0.3 + i * 0.22, 0), 0.45 * math.sqrt(max(0.05, 1 - ((0.3 + i * 0.22 - 0.7) / 0.8) ** 2)), 0.03, rot=(10 * (i % 2), 0, 8), n=10, k=3, m='flesh')
        for i in range(5): a = i * 1.3; m.cyl((S(a) * 0.3, 0.6, C(a) * 0.3), (S(a) * 1.0, 0, C(a) * 1.0), 0.02, n=3, m='web')

    @prop(0.3)
    def eggs(m):
        r = m.rng
        for i in range(9): a = i * 2.4; d = 0.15 + i * 0.07; s = r.uniform(0.15, 0.3); m.ball((S(a) * d, s * 0.8, C(a) * d), (s, s * 1.2, s), n=8, m='goo2' if i % 3 else 'flesh')

    @prop(0.2)
    def parkmeter(m):
        m.cyl((0, 0, 0), (0, 1.1, 0), 0.035, n=6, m='dark'); m.box((0, 1.25, 0), (0.2, 0.3, 0.16), m='grey', bev=0.04); m.box((0, 1.3, 0.082), (0.12, 0.08, 0.01), m='glass'); m.box((0, 1.42, 0), (0.18, 0.04, 0.14), m='snow2')

    @prop(0.3)
    def cask(m): barrel_(m)

    @prop(0.4)
    def caskstack(m):
        barrel_(m, 0, 0, 0); barrel_(m, 0.75, 0, 0.1); barrel_(m, 0.35, 0, -0.6); barrel_(m, 0.37, 0.9, -0.17, 0.9)

    @prop(1.0)
    def heap(m):  # a cheaper mountain of refuse for the back rows
        r = m.rng
        m.rock((0, 0.3, 0), (2.5, 2.0, 2.2), jit=0.12, sub=2, m='trash1', sharp=60)
        for i in range(60):
            a = r.uniform(0, 6.3); h = r.uniform(0, 1); rr = max(0, 1 - h * h) ** 0.5
            p = (S(a) * 2.4 * rr, max(0.2, 0.3 + h * 1.9), C(a) * 2.1 * rr); s = r.uniform(0.25, 0.5); rot = (r.uniform(-60, 60), r.uniform(0, 180), r.uniform(-60, 60))
            if i % 3 == 0: m.rock(p, (s * 1.2, s, s), m=r.choice(['bag', 'trash2', 'trash3']), sharp=70)
            elif i % 3 == 1: m.box(p, (s * 1.5, s, s * 1.2), rot=rot, m=r.choice(['card', 'trash3', 'rust2', 'grey']))
            else: m.box(p, (s * 3, 0.06, s * 0.6), rot=rot, m=r.choice(['wood', 'wood3', 'rust']))
