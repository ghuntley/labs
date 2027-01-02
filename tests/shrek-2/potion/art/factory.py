"""pot-factory: the great hall of the potion works."""
from arch import *
from furn import *

STONE = ('rubble', '#8c8c80'); TR = ('trim', '#a09a8a'); TIM = ('timber', '#7a5a3a'); PL = ('planks', '#9a7048')
WD = ('wood', '#8a6038'); IRON = ('metal', '#55504c'); COP = ('copper', '#c08058'); BRASS = ('gold', '#c8a050')
TEAL = '#50e0d0'


def staves(m, r, y0, y1, n=20, r2=None):
    """Wooden tank wall with raised stave joints."""
    r2 = r2 or r
    m.use('planks', '#a07040'); m.lathe([(r, y0), (r2, y1)], n=n)
    m.use(*WD)
    for i in range(0, n, 2):
        a = 2 * pi * i / n; m.beam((sin(a) * r, y0, cos(a) * r), (sin(a) * r2, y1, cos(a) * r2), .08, .05, bev=0, up=(sin(a), 0, cos(a)))
    m.use(*IRON)
    for t in (.08, .5, .92):
        rr = r + (r2 - r) * t + .04; y = y0 + (y1 - y0) * t; m.lathe([(rr, y - .12), (rr, y + .12)], n=n)


def still(m, r, h, i):
    """A staved brewing tank on a timber trestle, with a spout and a side wheel."""
    b0 = 3.0; b1 = h - 2.5
    m.use(*TIM)
    for k in range(6):
        a = k * pi / 3 + .5; x, z = cos(a) * r * .85, sin(a) * r * .85
        m.box(x, 0, z, .45, b0, .45, bev=.03)
        a2 = a + pi / 3; m.beam((x, .4, z), (cos(a2) * r * .85, b0 - .3, sin(a2) * r * .85), .2, .2, bev=0)
    m.use(*WD); m.cyl(0, b0 - .4, 0, r * 1.12, .4, 20, bev=.05)
    staves(m, r, b0, b1, 20, r * .95)
    m.use(*COP); m.lathe([(r * .95, b1), (r * .8, b1 + .8), (r * .4, b1 + 1.6), (r * .18, b1 + 2.1), (r * .15, h + .5)], n=20, sharp=60)
    m.use(*BRASS); m.torus(0, b1, 0, r * .96, .1, 20, 4)
    # spout and glowing gauge
    m.use(*WD); m.rod((0, b0 + 1.2, r - .2), (0, b0 + 1.0, r + 1.4), .3, 8, r2=.22)
    m.use(*BRASS); m.cyl(0, b0 + 3, r - .15, .55, .25, 14, rx=90)
    m.use('potion', POTC[i % 8]); m.cyl(0, b0 + 3, r + .08, .42, .05, 14, rx=90, bev=0)
    with m.at(-r * .7, b0 + 2, r * .72, -45): m.decal('gauge', 0, 0, .05, .8)
    with m.at(r * .4, b0 - .2, r * .5): barrel(m, .5, 1.3)
    with m.at(-.3, 0, r * .3): m.use('glow', '#ff7020'); m.cyl(0, 0, 0, .9, .15, 10, bev=0); m.use(*IRON); m.lathe([(1.1, 0), (1.2, .4), (1.0, .4), (1.0, .1)], n=12)


def vat(m, r, c):
    m.use('metal', '#5a5650'); m.lathe([(r * .8, 0), (r, .5), (r, 1.2), (r * 1.06, 1.25), (r * 1.06, 1.4), (r * .94, 1.4), (r * .94, .9)], n=32, sharp=50)
    m.use(*BRASS); m.lathe([(r + .04, .7), (r + .04, .9)], n=32)
    for i in range(16): a = i * pi / 8; m.ball(cos(a) * (r + .05), .8, sin(a) * (r + .05), .07, 5)
    m.rec('water', kind='potion', pos=(0, 1.15, 0), radius=r * .95, color=c, glow=1.2, reflect=False)
    m.light(0, 3, 0, c, 45, 16, kind='magic', priority=1.5)
    # feed pipe from the main and a falling stream
    px = -21 - m.world((0, 0, 0)).x
    pipe(m, [(px, 6.5, 0), (-r * .4, 6.5, 0), (-r * .4, 5.2, 0)], .3, COP, .6)
    m.use(*BRASS); m.lathe([(.45, 4.9), (.32, 5.4)], -r * .4, 0, 0, 10)
    m.use('flow', c); m.tube([(-r * .4, 5.0, 0), (-r * .4, 3, 0), (-r * .4, 1.1, 0)], [.28, .22, .3], 10, cap=False)
    m.use(*TIM)
    for s in (-1, 1): m.box(r * .3, 0, s * (r + .4), .3, 4.2, .3); m.beam((r * .3, 3, s * (r + .4)), (r * .3, 4, s * (r - .6)), .2, .2, bev=0)
    m.beam((r * .3, 4, -r - .7), (r * .3, 4, r + .7), .3, .35)


def cage(m):
    m.use(*TIM); m.box(0, 0, 0, 2.6, .4, 2.6, bev=.04)
    m.use(*BRASS)
    for s in (-1, 1):
        for i in range(13):
            t = -1.2 + i * .2; m.rod((t, .4, s * 1.2), (t, 2.8, s * 1.2), .02, 4, cap=False); m.rod((s * 1.2, .4, t), (s * 1.2, 2.8, t), .02, 4, cap=False)
        for q in (-1, 1): m.box(s * 1.2, .4, q * 1.2, .1, 2.4, .1, bev=0)
        m.box(0, 2.8, s * 1.2, 2.5, .1, .1, bev=0); m.box(s * 1.2, 2.8, 0, .1, .1, 2.5, bev=0)
        m.box(0, 1.6, s * 1.2, 2.4, .05, .05, bev=0); m.box(s * 1.2, 1.6, 0, .05, .05, 2.4, bev=0)
    m.lathe([(1.8, 2.85), (1.2, 3.3), (.4, 3.6), (0, 3.65)], n=4, phase=45, smooth=False); m.ball(0, 3.8, 0, .15, 8)
    m.use('hay'); m.blob(0, .4, 0, 1, (1, .15, 1), 1)
    m.use('glow', '#ffb040'); m.ball(0, 1.4, 0, .35, 10, sc=(1, 1.3, 1))
    for s in (-1, 1): m.ball(s * .45, 1.6, 0, .3, 6, sc=(1, .6, .15))
    m.light(0, 1.8, 0, '#ffa040', 14, 9, kind='magic')


def conveyor(m, x, z0, z1, y=1.0, w=1.2):
    L = z1 - z0; zc = (z0 + z1) / 2
    m.use(*PL); m.box(x, .1, zc, w - .1, y - .25, L, bev=.02)
    m.use('wood', '#a07a50'); m.box(x, y - .15, zc, w, .15, L, bev=.02)
    m.use(*TIM)
    for z in np.arange(z0, z1 + .1, 2.5):
        for s in (-1, 1): m.box(x + s * (w / 2 - .03), 0, z, .16, y - .1, .22, bev=0)
    for s in (-1, 1): m.box(x + s * w / 2, y - .05, zc, .08, .14, L, bev=0)


def ramp(m, x, y, z0, z1, rise, w=4):
    """Plank ramp climbing from (z0,y) to (z1,y+rise)."""
    m.use(*PL); m.beam((x, y - .1, z0), (x, y + rise - .1, z1), w, .2, bev=0)
    m.use(*TIM); n = int(abs(z1 - z0) / .8)
    for i in range(n):
        t = (i + .5) / n; m.box(x, y + rise * t - .02, z0 + (z1 - z0) * t, w, .05, .12, bev=0)
    for s in (-1, 1):
        m.use(*TIM); m.beam((x + s * w / 2, y - .2, z0), (x + s * w / 2, y + rise - .2, z1), .25, .5)
        for t in (.4, .8): m.box(x + s * (w / 2 - .2), 0, z0 + (z1 - z0) * t, .3, y + rise * t - .2, .3, bev=0)
        m.use(*WD); railing(m, (x + s * w / 2, y, z0), (x + s * w / 2, y + rise, z1), 1.0, 2.5, .06, 1, sq=True)


def scaffold(m, x0, z0, x1, z1, y, step=5):
    m.use(*PL); m.span(x0, y - .3, z0, x1, y, z1, bev=.02, seg=6)
    m.use(*TIM)
    nx, nz = max(1, round((x1 - x0) / step)), max(1, round((z1 - z0) / step))
    X = [x0 + .2 + (x1 - x0 - .4) * i / nx for i in range(nx + 1)]; Z = [z0 + .2 + (z1 - z0 - .4) * j / nz for j in range(nz + 1)]
    for i, x in enumerate(X):
        for j, z in enumerate(Z):
            if 0 < i < nx and 0 < j < nz: continue
            m.box(x, 0, z, .4, y - .3, .4, bev=.03)
            if i in (0, nx) and j < nz: m.beam((x, .3, z), (x, y - .5, Z[j + 1]), .2, .2, bev=0); m.beam((x, y - .5, z), (x, .3, Z[j + 1]), .2, .2, bev=0)
            if j in (0, nz) and i < nx: m.beam((x, .3, z), (X[i + 1], y - .5, z), .2, .2, bev=0); m.beam((x, y - .5, z), (X[i + 1], .3, z), .2, .2, bev=0)
    for x in (x0 + .2, x1 - .2): m.box(x, y - .7, (z0 + z1) / 2, .35, .4, z1 - z0, bev=0)
    for z in (z0 + .2, z1 - .2): m.box((x0 + x1) / 2, y - .7, z, x1 - x0, .4, .35, bev=0)
    m.use('boards', '#4a3a2c'); m.span(x0 + .6, 0, z0 + .6, x1 - .6, y - .3, z1 - .6, bev=0, skip='yY')


def wisp(m, light=0):
    """Teal wall lamp."""
    m.use(*IRON); m.box(0, -.2, .03, .2, .4, .06, bev=0); m.rod((0, 0, 0), (0, .1, .4), .03, 5)
    m.use('glow', TEAL); m.ball(0, .3, .45, .2, 8, sc=(1, 1.3, 1))
    if light: m.light(0, .8, 1.5, TEAL, light * 1.3, 16, kind='magic', haze=1.2)


def build(B):
    L = B.layout('factory'); X, Z, H = 26, 44, 26; WY, DY, BY = L.WALK_Y, L.DECK_Y, L.BELT_Y
    r = random.Random(11)
    m = B.mesh('main', ao=2.5, ground=0, rays=8); sh = B.mesh('shell', ao=3, rays=6); hi = B.mesh('roof', ao=0, ground=None, noEdges=True)
    # ---------------- shell
    sh.use('flag', '#8a8884'); floor(sh, -X, -Z, X, Z, 0, 4)
    m.flags = NO_AO | NO_OCC
    m.use('flag', '#a8a49c')
    for a, b in ((-Z, -24), (-6, Z)): m.span(-2.2, 0, a, 2.2, .015, b, bev=0, skip='yxXzZ')
    m.use('flag', '#6a6864')
    for s in (-1, 1):
        for a, b in ((-Z, -24), (-6, Z)): m.span(s * 2.2, 0, a, s * 2.6, .02, b, bev=0, skip='yxXzZ')
    m.flags = 0
    S = sides(-X, -Z, X, Z)
    ew = [(z, 14, 4, 8) for z in range(-38, 40, 11)]
    sw_ = (10, 7, 7, 9)  # south wall: local x = -world x
    for k, f in S.items():
        hs = [hole(*w) for w in ew] if k == 'e' else [hole(*sw_)] if k == 's' else []
        with on(sh, f): sh.use(*STONE); wall(sh, f[4] + 2, H, 1.0, hs, seg=8)
        with on(m, f):
            hw = f[4] / 2; m.use(*TR)
            gaps = [(-3, 3)] if k == 'n' else []
            runs(m, prof_base(1.0, .25), -hw, hw, 0, gaps); runs(m, prof_band(.5, .35), -hw, hw, 12.6, [(6, 14)] if k == 's' else [])
            n = int(f[4] / 11)
            for i in range(n + 1):
                x = -hw + f[4] * i / n
                if k == 'n' and abs(x) < 6: continue
                if k == 's' and abs(x - 10) < 5: continue
                m.use(*TIM); m.box(x, 0, .3, .8, H, .6, bev=.04, skip='z')
                for s in (-1, 1):
                    if abs(x + s * 3) < hw: m.beam((x, 10, .3), (x + s * 2.8, 12.6, .3), .35, .35, bev=0)
            m.use(*TIM); runs(m, [(0, 0), (.5, 0), (.5, .6), (0, .6)], -hw, hw, 12.0, [(6, 14)] if k == 's' else [])
    with on(m, S['e']):
        for w in ew: window(m, *w, 'round', TR, IRON, 'glass', None, 3, 5, .5, fw=.4)
    for w in ew[1::2]: m.rec('volumes', kind='shaft', pos=(X, 18, w[0]), to=(X - 13, -2, w[0] - 7.8), radius=2.2, radius2=3.2, density=.35, tag='sun')
    with on(m, S['s']): window(m, *sw_, 'round', TR, IRON, 'glass', None, 4, 4, .5, fw=.5)
    with on(m, S['w']):
        for z in range(-38, 40, 11):
            O = hole(z, 14.5, 3.5, 7.5); m.use(*TR); frame(m, O, .4, .3); pane(m, O, .05, 'lattice', 'decolit', (.5, .65, .65))
    with on(m, S['n']):
        for x in (-18, -10, 10, 18):
            O = hole(x, 15, 3.5, 7); m.use(*TR); frame(m, O, .4, .3); pane(m, O, .05, 'lattice', 'decolit', (.5, .65, .65))

    # roof
    hi.use('boards', '#5a4634')
    for s in (-1, 1): hi.grid([[(s * X, H, -Z), (s * X, H, Z)], [(0, H + 9, -Z), (0, H + 9, Z)]], smooth=False, flip=s < 0)
    sh.use(*STONE)
    for s in (-1, 1): sh.extrude([(-X, H), (X, H), (0, H + 9)], 1, z=s * (Z + .5))
    for z in range(-33, 40, 11):
        truss(hi, 52, 22.5, 12, z, .6, TIM)
        hi.use(*TIM)
        for s in (-1, 1): hi.beam((s * 25.5, 17.5, z), (s * 20, 22.5, z), .45); hi.beam((s * 13, 22.5, z), (s * 13, 28.5, z), .35, bev=0)
    hi.use(*TIM)
    for x in (-18, -9, 0, 9, 18): hi.box(x, H + 9 * (1 - abs(x) / 26) - .8, 0, .5, .5, 88, bev=0)
    for x in (-13, 13): hi.box(x, 22.8, 0, .5, .5, 88, bev=0)
    # hanging lamps, kept clear of the pulley line
    for i, z in enumerate(range(-33, 40, 11)):
        x = 13 if i % 2 else -13
        if x == 13 and z < -20: x = -13
        with hi.at(x, 11, z): lantern(hi, 3, '#ffc070', 0, 10.5)
        m.light(x * .6, 10, z, '#ffd0a0', 110, 34, kind='lamp', flicker=.03, tag='hall')
    # sacks hanging from the trusses
    sk = B.part('hangsack', ao=0, ground=None, noshadow=True)
    sk.use('cloth', '#b8ac98'); sk.lathe([(0, 0), (.3, .08), (.5, .4), (.55, 1.0), (.45, 1.6), (.15, 2.1), (.12, 2.3), (.2, 2.5)], n=10, sharp=80, wob=.15, cols=[.6, .7, .85, 1, 1, .8, .8, .8])
    sk.rod((0, 2.2, 0), (0, 14, 0), .03, 4, cap=False)
    for x, y, z in ((-10, 6.5, 33), (-8, 9, 0), (-10, 7.5, -11), (10, 8, 11), (20.5, 9, 0), (9, 9, 33)):
        m.put('hangsack', x, y, round(z / 11) * 11, r.uniform(0, 360), round(r.uniform(1, 1.4), 2))

    m.rec('volumes', kind='cone', pos=(15, 6 + 6.2, -32), to=(15, 6 + 16, -32), radius=2.8, radius2=4.5, color='#c060ff', density=.4, intensity=.8, tag='brew')
    # ---------------- catwalk
    m.use(*PL); m.span(-26, WY - .3, -44, -22, WY, 38.2, bev=.02, seg=8); m.span(-22, WY - .3, -44, -8, WY, -40, bev=.02)
    m.use(*TIM); m.span(-22.4, WY - .8, -40, -22, WY - .3, 38.2, bev=0); m.span(-22, WY - .8, -40.4, -8, WY, -40, bev=0)
    for z in range(-38, 40, 6):
        m.beam((-26, WY - 4, z), (-22.4, WY - .6, z), .3); m.beam((-26, WY - .6, z), (-22, WY - .6, z), .3, .4, bev=0); m.box(-22.3, 0, z, .4, WY - .8, .4, bev=.03)
    for x in (-18, -13, -8.3): m.box(x, 0, -40.3, .4, WY - .8, .4, bev=.03); m.beam((x, WY - 3.5, -44), (x, WY - .6, -40.5), .3)
    m.use('wood', '#8a6440')
    for a, b in (((-22.1, WY, 38), (-22.1, WY, -40.1)), ((-22.1, WY, -40.1), (-8.1, WY, -40.1)), ((-8.1, WY, -40.1), (-8.1, WY, -44)), ((-26, WY, 38.1), (-22.1, WY, 38.1))):
        railing(m, a, b, 1.1, 2, .06, 2, sq=True)
    with m.at(-26, WY + 1.2, -19, 90): m.use(*PL); m.box(0, -.2, .05, 2.8, 2.2, .1); m.decal('chart', -.65, .9, .11, 1.2); m.decal('hazard', .7, 1.3, .11, 1.0); m.decal('paper', .7, .3, .11, .5)

    def door(name, x, y, z, ry, w, h, glow, mat):
        with m.at(x, y, z, ry):
            D = hole(0, 0, w, h, 'round'); pane(m, D, .02, mat='lamp', tint=glow)
            with m.at(z=.25):
                m.use(*TR); wall(m, w + 1.4, h + .6, .25, [D]); voussoirs(m, 0, h - w / 2, w / 2, .45, .15, 11)
                for s in (-1, 1):
                    for i in range(int((h - w / 2) / .5)): m.box(s * (w / 2 + .22), i * .5, .06, .45 + (i % 2) * .15, .48, .16, bev=.02)
        doors(B, name, w, h, w > 2.5, -95, kind='round', style='plank', t=.12, mat=mat)
    door('staff_door', -26, WY, 36, 90, 2, 3, '#a08870', ('planks', '#9a4034'))
    door('study_door', -11, WY, -44, 0, 2.2, 3.2, '#ff60c0', ('planks', '#7a4a6a'))
    door('vault_door', 0, 0, -44, 0, 3.2, 4.2, '#5040a0', ('planks', '#7a5230'))
    m.light(-11, WY + 2, -42.5, '#ff60c0', 16, 10, kind='magic')
    with m.at(0, 0, -44):
        m.use('wood', '#3a1a3a'); m.box(0, 4.7, 1.3, 4.4, 1.05, .3); m.decal('potionroom', 0, 5.22, 1.46, 4.2, .9, mat='decolit')
        m.light(0, 4.5, 3, '#ff70e0', 30, 14, kind='magic', priority=1.5)
        # the great tree that grows around the door
        m.use('bark', '#6e5c48')
        P = spline([(0, 5.6, -1.2), (.4, 9, -1.0), (-.5, 14, -1.2), (.6, 20, -1.3), (0, 27, -1.5)], 5)
        m.tube(P, [3.4 - 1.3 * (i / 20) ** .6 for i in range(21)], 16, rough=.16, flat=.75, twist=.03)
        for s in (-1, 1):
            for k, (ex, ez, w0) in enumerate(((7.5, 1.2, 1.7), (5.6, 3.0, 1.2), (9.5, .4, 1.0))):
                P = spline([(s * (1.2 + k * .5), 8 - k, -.6), (s * (3.0 + k * .3), 5.2 - k, .3), (s * (3.7 + k * .4), 2.4 - k * .5, .6 + k * .3), (s * (ex * .8), .4, ez * .8), (s * ex, -.7, ez)], 4)
                m.tube(P, [w0 * (1 - .7 * i / 16) for i in range(17)], 10, rough=.18, twist=.05)
            for k, (a, b) in enumerate(((13, 20), (17.5, 23))):
                P = spline([(s * 1, a, -.8), (s * 5, a + 3, .8), (s * 10, b, 2.5), (s * 16, b + 3, 5)], 4); m.tube(P, [1.2 - .08 * i for i in range(13)], 8, rough=.18)
        for s in (-1, 1):
            with m.at(s * 13 if s < 0 else s * 6.5, 6.5, 0): wisp(m, 60)

    # teal lamps along the walls
    for i, z in enumerate(range(-38, 40, 11)):
        with m.at(-26, WY + 2.4, z + 2.5, 90): wisp(m, 10 if i % 2 == 0 else 0)
        with m.at(-26, 3.8, z + 2.5, 90): wisp(m, 25 if i % 2 else 0)
        with m.at(26, 4.5 if z > -20 else 10, z, -90): wisp(m, 30 if i % 2 else 0)
    for x in (-20, -2, 20):
        with m.at(x, 6.5, 44, 180): wisp(m, 25)

    # ---------------- machinery
    for i, (x, z, rr, c) in enumerate(L.VATS):
        with m.at(x, 0, z): vat(m, rr, c)
        sp = B.spinner(f'stir{i}', (x + rr * .3, 0, z), 'y', .8 + i * .2)
        sp.use(*WD); sp.rod((0, 1, 0), (0, 4.3, 0), .1, 6)
        for k in range(3):
            with sp.at(ry=k * 120): sp.box(.8, 1.0, 0, 1.6, .5, .08, bev=0)
        with sp.at(0, 4.3, 0, rx=90): gear(sp, .6, 12, .15, WD, 4)
    for i, (x, z, rr, h) in enumerate(L.STILLS):
        with m.at(x, 0, z, 90 if x < 0 else -90): still(m, rr, h, i)
        if z < -30: pipe(m, [(x, h + .3, z), (x, h + .8, z), (-21, h + .8, z), (-21, 6.5, z)], .3, COP, .5, 4, 8)
        elif x < 0: pipe(m, [(x, h + .3, z), (x, h + 1.8, z), (-21.2, h + 1.8, z - 1), (-21.2, 6.5, z - 1)], .3, COP, 1.0, 4, 8)
        else: pipe(m, [(x, h + .3, z), (x, h + 1.5, z), (25.2, h + 1.5, z - 4), (25.2, 3, z - 4)], .3, COP, 1.0, 4, 8)
        if i % 2 == 0: g = B.spinner(f'sw{i}', (x, 4.5, z + rr + .9), 'z', .7 if i % 4 else -.7); gear(g, 1.8, 14, .3, WD, 5)
        else:
            with m.at(x, 4.5, z + rr + .9): gear(m, 1.8, 14, .3, WD, 5)
        m.use(*IRON); m.rod((x, 4.5, z + rr - .2), (x, 4.5, z + rr + 1.3), .15, 6)
        m.use(*TIM); m.box(x, 0, z + rr + 1.4, .35, 4.8, .35)
    pipe(m, [(-21, 6.5, -40), (-21, 6.5, 38)], .4, IRON, 1, 8, 8)
    pipe(m, [(25.2, 3, -20), (25.2, 3, 40)], .4, IRON, 1, 8, 8); pipe(m, [(25.3, 4.2, -20), (25.3, 4.2, 40)], .25, COP, 1, 8, 8)
    # coloured glass risers
    for k, c in enumerate(('#ff4030', '#40e070', '#8060ff')):
        for x, z in ((-25.4, 12 + k * .45), (-25.4, -10 + k * .45), (25.4, 24 + k * .45)):
            m.use('flow', c); m.tube([(x, 0, z), (x, 7.6 if x < 0 else 12, z)], .15, 8, cap=False)
    cx0, cz0, cx1, cz1 = L.CONVEYOR; cxm = (cx0 + cx1) / 2; conveyor(m, cxm, cz0, cz1, 1.05)
    for z in (cz0 - 1, cz1 + 1):
        m.use(*PL); m.box(cxm, 0, z, 2.2, 2.6, 2.2, bev=.06); m.use(*COP); m.cyl(cxm, 2.6, z, .9, 1.2, 12, r2=.3)
        m.use(*TIM)
        for s in (-1, 1):
            for q in (-1, 1): m.box(cxm + s * 1.1, 0, z + q * 1.1, .25, 2.7, .25, bev=0)
        for k, c in enumerate(('#ff4030', '#40e070', '#8060ff')): m.use('flow', c); m.tube([(cxm, 3.7, z - .35 + k * .35), (cxm, 5.5, z - .35 + k * .35)], .13, 6, cap=False)
        m.use(*COP); m.cyl(cxm, 5.5, z, .8, 1.3, 12, bev=.1); pipe(m, [(cxm, 6.7, z), (cxm, 7.6, z), (-21, 7.6, z), (-21, 6.5, z)], .25, COP, .6, 5, 8)
    for k in range(2):
        b = B.part(f'vial{k}', ao=0, ground=None, noshadow=True); bottle(b, 0, 0, 0, .45, '#ffffff', (3, 0, 1)[k], 7)
    for x, z in L.CAGES:
        with m.at(x, 0, z): cage(m)

    # ---------------- course
    bx0, bx1, bz0, bz1 = L.BELT['x0'], L.BELT['x1'], L.BELT['z0'], L.BELT['z1']
    ramp(m, 16, 0, 24, 14, BY); ramp(m, 16, BY, -12, -22, DY - BY); scaffold(m, 14.2, -22, 17.8, -12, BY - .2, 5)
    scaffold(m, bx0, bz0, bx1, bz1, BY - .05, 6.5)
    m.use('leather', '#3a2c24'); m.span(bx0 + .2, BY - .06, bz0, bx1 - .2, BY, bz1, bev=0, skip='y')
    m.use(*TIM)
    for x in (bx0, bx1): m.span(x - .12, BY - .3, bz0, x + .12, BY + .15, bz1, bev=.02)
    m.use(*WD); railing(m, (bx0, BY, bz1), (bx0, BY, bz0), 1.0, 3.25, .06, 1, sq=True); railing(m, (bx1, BY, bz1), (bx1, BY, bz0), 1.0, 3.25, .06, 1, sq=True)
    sl = B.part('slat', ao=0, ground=None, noshadow=True); sl.use('wood', '#8a6440'); sl.box(0, 0, 0, 3.5, .025, .5, bev=0)
    G = [((12.8, 4.5, 8), 3.0, .5), ((12.8, 8.6, 4.6), 2.0, -.75), ((19.3, 5, -3), 3.2, -.4), ((12.8, 5, -14), 2.6, .6), ((12.8, 8.8, -16.6), 1.8, -.87)]
    for i, (p, R_, w) in enumerate(G):
        g = B.spinner(f'gear{i}', p, 'z', w, 90); gear(g, R_, int(R_ * 7), .4, WD if i % 2 == 0 else BRASS, 6)
        m.use(*IRON); m.rod((p[0] - .6, p[1], p[2]), (p[0] + .6, p[1], p[2]), .25, 8)
        m.use(*TIM); o = -.7 if p[0] < 16 else .7; m.box(p[0] + o, 0, p[2], .5, p[1] + .5, .5)
    for i, (wz, sp_) in enumerate(((17, .5), (-4, -.5))):
        wx = 23 if i == 0 else 23.2
        ww = B.spinner(f'wheel{i}', (wx, 5, wz), 'z', sp_, 90); waterwheel(ww, 4.5, 1.6, 10, WD)
        m.use(*TIM)
        for x in (wx - 1.2, wx + 1.2): m.beam((x, 0, wz - 3), (x, 5.3, wz), .4); m.beam((x, 0, wz + 3), (x, 5.3, wz), .4)
        m.use(*TR); m.box(wx, 0, wz, 3, .8, 10, bev=.05)
        c = '#40c0e0' if i == 0 else '#60e080'
        m.use('flow', c); m.tube([(wx, 12, wz - 4), (wx, 11.5, wz - 2.5), (wx, 9.4, wz - 1.5)], .45, 8, cap=False)
        pipe(m, [(25.8, 12, wz - 7), (wx, 12, wz - 7), (wx, 12, wz - 4)], .5, COP, 1)

    # ---------------- deck and cauldron
    x0, z0, x1, z1 = L.DECK; scaffold(m, x0, z0, x1, z1, DY, 5.5)
    m.use('wood', '#8a6440')
    for a, b in (((8.1, z1 - .1), (14, z1 - .1)), ((18, z1 - .1), (24.9, z1 - .1)), ((8.1, z0 + .1), (8.1, z1 - .1)), ((8.1, z0 + .1), (24.9, z0 + .1)), ((24.9, z0 + .1), (24.9, z1 - .1))):
        railing(m, (a[0], DY, a[1]), (b[0], DY, b[1]), 1.1, 2, .06, 2, sq=True)
    cx, _, cz, cr = L.CAULDRON
    # The great vat tips toward local +Z (west).
    root = B.prop('cauldron', ao=0)
    root.use(*IRON); root.cyl(0, 0, 0, 2.8, .3, 24, bev=.05); root.use('glow', '#ff6020'); root.cyl(0, .3, 0, 2.0, .08, 16, bev=0)
    root.use(*TIM)
    for s in (-1, 1):
        root.beam((s * 3.8, 0, -1.8), (s * 3.8, 3.3, 0), .45); root.beam((s * 3.8, 0, 1.8), (s * 3.8, 3.3, 0), .45)
    root.use(*IRON)
    for s in (-1, 1): root.rod((s * 3.0, 3.2, 0), (s * 4.2, 3.2, 0), .3, 10)
    pot = B.sub(root, 'pot', (0, 3.2, 0), 1.0)
    with pot.at(0, -2.7, 0):
        staves(pot, 2.8, 0, 5.8, 28, 3.3)
        pot.use(*WD); pot.lathe([(0, -.3), (1.8, -.25), (2.8, 0)], n=28, sharp=60); pot.use(*IRON); pot.lathe([(1.6, -.3), (1.9, -.27)], n=28); pot.lathe([(2.6, -.12), (2.9, .05), (2.9, .3)], n=28); pot.use(*WD); pot.lathe([(3.3, 5.8), (3.05, 5.8), (2.65, .4), (0, .4)], n=28)
        pot.use(*IRON); pot.lathe([(3.38, 5.6), (3.38, 5.9), (3.0, 5.9), (3.0, 5.7)], n=28)
        for i in range(20): a = i * pi / 10; pot.ball(cos(a) * 3.12, 2.9, sin(a) * 3.12, .1, 5)
        pot.use(*COP); pot.rod((0, 1.2, -2.8), (0, 1.2, -3.7), .25, 8); pot.rod((-.8, 1.2, -3.7), (.8, 1.2, -3.7), .12, 6)
    liq = B.sub(root, 'brew', (0, 3.2, 0), 0); liq.use('flow', '#c040ff')
    G_ = [[(3.05 * (i / 6) * cos(j / 32 * 2 * pi), 2.7, 3.05 * (i / 6) * sin(j / 32 * 2 * pi)) for j in range(33)] for i in range(7)]
    liq.grid(G_, [[(j / 32 * 6, i / 6 * 3) for j in range(33)] for i in range(7)], wrap=True)
    pour = B.sub(root, 'pour', (0, 0, 0), 0); pour.use('flow', '#c040ff')
    path = spline([(0, 1.4, 3.2), (0, 1.1, 5.5), (0, .3, 7.4), (0, -2.5, 8.8), (0, -6.2, 9.6)], 5)
    G_, UV = [], []
    for i, p in enumerate(path):
        t = i / (len(path) - 1); w = 2.0 + 2.5 * t
        G_.append([(p.x + (j / 8 - .5) * 2 * w, p.y + .4 * cos((j / 8 - .5) * pi), p.z + .5 * cos((j / 8 - .5) * pi)) for j in range(9)]); UV.append([(j / 8, t * 12) for j in range(9)])
    pour.grid(G_, UV, flip=True)
    pour.grid([[(x * .8, y + .5 + .3 * sin(i * 1.3 + j), z + .6) for j, (x, y, z) in enumerate(row)] for i, row in enumerate(G_)], [[(u, v + 3) for u, v in row] for row in UV], flip=True)
    m.light(cx, DY + 8.5, cz, '#c060ff', 90, 28, kind='magic', priority=2, tag='brew')
    # hoist and cable
    A, Zp = V(L.LINE[0]), V(L.LINE[1])
    hi.use(*IRON); hi.rod(A, Zp, .05, 5, cap=False)
    m.use(*TIM); m.box(A.x + .8, DY, A.z - 1.6, .5, A.y - DY + 1.5, .5); m.beam((A.x + .8, A.y + 1, A.z - 1.6), (A.x - .2, A.y + 1, A.z + .4), .4); m.beam((A.x + .8, A.y - 1.5, A.z - 1.6), (A.x, A.y + 1, A.z), .25)
    m.use(*IRON); m.rod(A, A + V((0, 1, 0)), .06, 5); m.rod((10.5, DY + 3.5, -26), (10.5, A.y + 1, -26.3), .03, 4, cap=False)
    with m.at(A.x, A.y + .3, A.z, 74): wheel(m, .4, .15, 6, IRON, None)
    m.use(*IRON); m.rod(Zp, (Zp.x, 16, Zp.z), .06, 5)

    # ---------------- clutter
    for k, s in enumerate((1.0, 1.4)):
        c = B.part(f'crate{k}', ao=.4); crate(c, s)
    b = B.part('barrel', ao=.4); barrel(b)
    s_ = B.part('sack', ao=.3); sack(s_)
    for x, z, sx, sy, sz in L.CRATES:
        nx, ny, nz = max(1, round(sx / 1.1)), max(1, round(sy / 1.1)), max(1, round(sz / 1.1)); q = [sx / nx, sy / ny, sz / nz]
        for i in range(nx):
            for j in range(ny):
                for k in range(nz):
                    if j == ny - 1 and ny > 1 and r.random() < .2 and (i + k) % 2: continue
                    m.put('crate0', x - sx / 2 + q[0] * (i + .5), q[1] * j, z - sz / 2 + q[2] * (k + .5), r.choice((0, 90, 180, 270)) + r.uniform(-3, 3), [round(v, 3) for v in q])

    def pile(x, z, n=6, rad=1.5, y=0):
        for i in range(n):
            a = r.uniform(0, 6.3); d = r.uniform(0, rad); kind = r.choice(('barrel', 'barrel', 'crate0', 'crate1', 'sack'))
            m.put(kind, x + cos(a) * d, y, z + sin(a) * d, r.uniform(0, 360), round(r.uniform(.9, 1.3), 2))
    for x, z in ((-24, 30), (-24, 17), (-24, -4), (-24, -24), (-24, 41), (-11, 42), (-6, 42.5), (24, 26), (24.5, -19), (11, -43), (-9, -42.8), (19.5, 42), (13, -20)):
        pile(x, z, 7, 1.0)
    pile(23.5, -40.5, 4, .6, DY); pile(9.5, -40.8, 3, .5, DY)
    # workbenches under the catwalk
    for z in (25, 7, -17, -29):
        with m.at(-24.8, 0, z, 90):
            table(m, 3, 1, .95, PL); bottle_row(m, -1.3, 1.3, .95, 0, .35, (.2, .35))
            for y in (1.8, 2.6):
                with m.at(0, 0, -1.0): shelf(m, 3, .4, y, PL); flat_books(m, -1.4, 1.4, y, 0, .6, ('pots0', 'pots1'))
    for x in (-17, 3, 13):
        with m.at(x, 0, 43.7, 180):
            m.use(*TIM); m.box(0, 0, 0, 5, 4.6, .2, bev=0)
            for y in (.5, 1.5, 2.5, 3.5, 4.5):
                m.use(*TIM); m.box(0, y, .4, 5, .1, .8, bev=0)
                if y < 4: flat_books(m, -2.4, 2.4, y + .1, .5, .85, ('pots0', 'pots1'))
            for s in (-1, 1): m.use(*TIM); m.box(s * 2.5, 0, .4, .15, 4.6, .8, bev=0)
    with m.at(-11.5, 1.3, -43.9): m.decal('employee', 0, .8, .05, 1.4)
    with m.at(10.98, 1.2, 33.2, -90): m.decal('hazard', 0, .3, 0, 1.2)
    with m.at(25.9, 6, 30, -90): m.decal('chart', 0, .5, .05, 2.4)
    with m.at(13.1, 0, 33.2, 90):  # uniforms on pegs
        m.use(*PL); m.box(0, 1.9, 0, 2.0, .2, .1)
        for i in range(3): m.use('cloth', '#e8e8e0'); m.cushion(-.65 + i * .65, .7, .15, .5, 1.1, .2, .3, 2); m.ball(-.65 + i * .65, 1.9, .15, .18, 8)
    for i in range(40):
        x, z = r.uniform(-20, 12), r.uniform(-40, 40)
        m.stain(r.choice(('stain', 'grime', 'cracks')), x, .02, z, r.uniform(2.5, 5), opacity=.6)
    for x, z, rr, c in L.VATS:
        for i in range(3): a = r.uniform(-1, 1); m.stain('splat', x + cos(a) * (rr + 1), .02, z + sin(a) * (rr + 1), r.uniform(1.2, 2.2), color=c, opacity=.35)

    # ---------------- work islands east of the aisle
    for i, (x, z, rr, c) in enumerate(L.TUBS):
        with m.at(x, 0, z):
            staves(m, rr, 0, 1.2, 16, rr * 1.05); m.use(*WD); m.lathe([(rr * 1.05, 1.2), (rr * .95, 1.2), (rr * .95, .9)], n=16)
            m.use('flow', c); G_ = [[(rr * .96 * (a / 3) * cos(j / 16 * 2 * pi), 1.05, rr * .96 * (a / 3) * sin(j / 16 * 2 * pi)) for j in range(17)] for a in range(4)]
            m.grid(G_, [[(j / 16 * 4, a / 3 * 2) for j in range(17)] for a in range(4)], wrap=True)
            m.use(*TIM)
            for s in (-1, 1): m.box(s * (rr + .15), 0, 0, .25, 3.2, .25)
            m.box(0, 3.0, 0, rr * 2 + .8, .3, .3); m.use(*WD); m.rod((.3, .8, 0), (-.2, 3.6, .2), .07, 6)
            with m.at(0, 3.3, 0): m.use(*COP); m.lathe([(0, 0), (.5, .1), (.6, .6), (.2, 1.1), (.1, 1.6), (0, 1.6)], n=12, sharp=60)
        m.light(x, 2.5, z, c, 18, 9, kind='magic')
    for x, z, ry in L.BENCHES:
        with m.at(x, 0, z, ry):
            m.use(*PL); m.box(0, .85, 0, 3.2, .12, 1.2, bev=.02); m.box(0, .25, 0, 3.0, .08, 1.0, bev=0)
            m.use(*TIM)
            for s in (-1, 1):
                for q in (-1, 1): m.box(s * 1.45, 0, q * .5, .16, .9, .16, bev=0)
                m.box(s * 1.45, .9, -.5, .12, 1.4, .12, bev=0)
            m.use(*PL); m.box(0, 1.7, -.45, 3.0, .06, .35, bev=0)
            bottle_row(m, -1.4, 1.4, .97, .1, .4, (.22, .4)); bottle_row(m, -1.4, 1.4, 1.76, -.45, .35, (.25, .4))
            for k in range(3):
                with m.at(-1 + k, .33, 0): crate(m, .45, mark=False)
    for x, z in ((10.5, 15.5), (10.8, -10), (-9.5, 32), (-17, 40)): pile(x, z, 5, .8)


    # ---------------- aftermath
    w = B.mesh('wreck', ao=0, only='wrecked', noshadow=True)
    for i in range(40): w.stain('splat', r.uniform(-5, 7.5), .03, r.uniform(-38, 0), r.uniform(2, 6), color='#9050b8', opacity=.6, only='wrecked')
    w.use('matte', '#f4f4f0')
    for i in range(120): w.box(r.uniform(-5, 7), .03, r.uniform(-32, 2), .16, .01, .05, bev=0, ry=r.uniform(0, 180))
    w.use(*WD)
    for i in range(24): w.box(r.uniform(-5, 7), .03, r.uniform(-34, -14), r.uniform(.6, 1.6), .06, .2, bev=0, ry=r.uniform(0, 180))
