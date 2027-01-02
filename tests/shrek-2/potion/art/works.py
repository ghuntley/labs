"""pot-works: the storybook cottage and the vast factory hidden behind it."""
from arch import *
from furn import *
from flora import *

DAUB = ('daub', '#e0cc9a'); TIM = ('timber', '#6a4c34'); TH = ('thatch', '#7e6a58'); ST = ('rubble', '#8a8478')


def thatch(m, cx, cz, w, d, eave, top, ry=0, hood=0.0, n=28):
    """A soft, rounded thatch cap over a w x d footprint. hood lifts the front eave over a door."""
    with m.at(cx, 0, cz, ry):
        rows = [(.93, -.25), (1.04, -.1), (1.06, .25), (1.0, .7), (.88, .3), (.7, .58), (.48, .8), (.25, .94), (.08, 1.0), (0, 1.01)]
        G, UV, C = [], [], []
        for i, (k, t) in enumerate(rows):
            y = eave + t if i < 4 else eave + .5 + (top - eave - .5) * t
            row, ru, rc = [], [], []
            for j in range(n + 1):
                a = 2 * pi * j / n; sx, sz = sin(a), cos(a)
                # superellipse
                e = .6; px = math.copysign(abs(sx) ** e, sx) * (w / 2 + .7); pz = math.copysign(abs(sz) ** e, sz) * (d / 2 + .7)
                lift = hood * math.exp(-(px / 1.6) ** 2) * (1 if sz > 0 else 0) * max(0, 1 - i / 7)
                wob = .12 * noise.noise(V((px * .6 + cx, y * .6, pz * .6)))
                row.append((px * k, y + lift + wob, pz * k)); ru.append((j / n * 14, i * .55))
                s = .45 if i == 0 else .7 + .3 * i / len(rows); rc.append((s, s, s))
            G.append(row); UV.append(ru); C.append(rc)
        m.use(*TH); m.grid(G, UV, C, wrap=True, sharp=90)


def cottage_win(m, x, y, w=.8, h=1.2, kind='round'):
    P = hole(x, y, w, h, kind, 10)
    m.use(*TIM); frame(m, P, .12, .12); m.box(x, y - .16, .1, w + .4, .1, .3)
    pane(m, P, .04, 'lattice', 'deco', (.55, .5, .45))
    m.use(*TIM); m.box(x, y, .07, .05, h, .05, bev=0); m.box(x, y + h * .45, .07, w, .05, .05, bev=0)


def flowerbox(m, x, y, w=1.1):
    m.use('wood', '#7a5a3a'); m.box(x, y - .3, .2, w, .25, .3)
    m.use('hedge'); m.blob(x, y - .02, .2, w * .45, (1.1, .4, .4), 1)
    for i in range(9):
        m.use('matte', m.r.choice(['#e04060', '#f4f0e8', '#f0c040', '#c070d0'])); m.ball(x + (i / 8 - .5) * w * .9, y + .05 + m.r.uniform(0, .1), .2 + m.r.uniform(-.1, .15), .07, 5)


def cottage(B, m, C):
    cx, cz, w, d = C['x'], C['z'], C['w'], C['d']; fz = cz + d / 2
    # main body behind a gabled porch
    m.use(*ST); m.box(cx, -.3, cz - .8, w + .3, 1.1, d - 1.3, bev=.08)
    m.use(*DAUB); m.box(cx, .6, cz - .8, w, 2.8, d - 1.6, bev=.15, taper=(.97, .97))
    thatch(m, cx, cz - .8, w, d - 1.6, 3.0, 7.4)
    # porch wing
    pw, pd = 4.4, 3.4; pz = fz - pd / 2
    m.use(*ST); m.box(cx, -.3, pz, pw + .3, 1.0, pd + .2, bev=.08)
    m.use(*DAUB); m.box(cx, .6, pz, pw, 2.6, pd, bev=.12)
    m.extrude([(-pw / 2, 3.1), (pw / 2, 3.1), (pw * .3, 4.6), (0, 5.8), (-pw * .3, 4.6)], pd, cx, 0, pz)
    # hooded roof over the porch
    G, UV, Cc = [], [], []
    prof = [(-3.0, 2.7), (-2.9, 3.3), (-2.2, 4.4), (-1.2, 5.6), (0, 6.5), (1.2, 5.6), (2.2, 4.4), (2.9, 3.3), (3.0, 2.7)]
    prof = [tuple(p)[:2] for p in spline([(a, b, 0) for a, b in prof], 3)]
    zs = [fz + 1.0, fz + .9, fz + .5, fz - 1, fz - 3, fz - 5]
    for i, z in enumerate(zs):
        k = [.86, .97, 1.03, 1.02, 1.0, .95][i]
        G.append([(cx + a * k, 3 + (b - 3) * k + (b > 3) * .0 - (.3 if i == 0 else 0) + i * .06, z + (.4 * max(0, (b - 3) / 3.5) if i < 3 else 0)) for a, b in prof])
        UV.append([(j * .35, i * .6) for j in range(len(prof))]); Cc.append([((.6 if i == 0 else .95),) * 3] * len(prof))
    m.use(*TH); m.grid(G, UV, Cc, sharp=90)
    m.grid([[(cx + a * .95, 3 + (b - 3) * .9 - .25, z) for a, b in prof] for z in zs[::2]], C=[[(.4,) * 3] * len(prof)] * 3, flip=True)
    m.tube([(cx + a * 1.0, 3 + (b - 3) + .1, fz + .75 + .4 * max(0, (b - 3) / 3.5)) for a, b in prof], .34, 8, rough=.1)
    # timbering and door
    with m.at(cx, 0, fz):
        D = hole(0, 0, 1.5, 2.5, 'round'); pane(m, D, .14, mat='lamp', tint='#c08050')
        m.use(*ST); voussoirs(m, 0, 1.65, .78, .3, .3, 9)
        for s in (-1, 1):
            for i in range(4): m.box(s * .93, i * .41, .15, .32 + (i % 2) * .1, .4, .3, bev=.03)
        m.box(0, -.1, .5, 2.4, .22, .9, bev=.05)
        m.use(*TIM)
        for s in (-1, 1): m.box(s * 2.05, .6, .05, .25, 2.8, .2); m.beam((s * 2.0, 3.3, .08), (0, 5.6, .08), .2, .15, up=(0, 0, 1))
        m.box(0, 3.0, .06, 4.3, .22, .18)
        P = circle(.42, 16, 0, 4.1); frame(m, P, .12, .12); pane(m, P, .05, 'rose', 'decolit', .8)
        with m.at(1.5, 2.0, .1): m.use('metal', '#2e2c2a'); m.rod((0, .5, 0), (0, .5, .35), .02, 4)
        with m.at(1.5, 2.05, .45): lantern(m, .9, '#ffc070', 6)
        with m.at(-1.55, 1.3, .02): cottage_win(m, 0, 0, .5, .8); flowerbox(m, 0, -.2, .8)
    doors(B, 'door', 1.5, 2.4, False, -100, kind='round', style='plank', t=.1, mat=('planks', '#a06a40'))
    for s in (-1, 1):
        with m.at(cx + s * 3.35, 0, fz - 1.6):
            cottage_win(m, 0, 1.3, .9, 1.3); flowerbox(m, 0, 1.1, 1.2)
            m.use(*TIM); m.box(s * 1.05, .6, .03, .25, 2.6, .2)
        with m.at(cx + s * w / 2, 0, cz - .8, 90 * s):
            cottage_win(m, -1.2, 1.3, .9, 1.3); cottage_win(m, 1.2, 1.3, .9, 1.3); flowerbox(m, -1.2, 1.1)
    # crooked chimney
    m.use(*ST); m.box(cx + 2.8, 3, cz - 2.5, 1.0, 4.6, 1.0, bev=.05, rz=-4); m.box(cx + 3.1, 7.5, cz - 2.5, 1.3, .3, 1.3, bev=.05)
    m.use('matte', '#a05a40'); m.cyl(cx + 3.1, 7.8, cz - 2.5, .25, .6, 8, r2=.2)
    # ivy
    m.use('leaf')
    for x, y, z, ry in ((-4.2, 2.2, fz - 1.45, 0), (4.3, 1.8, fz - 1.45, 0), (-2.1, 2.6, fz + .2, 0), (2.2, 1.5, fz + .2, 0)):
        m.card((cx + x, y, z), (.8, 0, 0), (0, 1.0, 0), 'ivy', nfix=(0, .3, 1), shade=.9)


def bridge(m):
    """Arched footbridge over the stream at z=8."""
    z0, z1 = 4.2, 11.8; f = lambda t: .05 + .3 * sin(pi * t) ** .5
    m.use('planks', '#8a6a4a'); n = 26
    for i in range(n):
        t = (i + .5) / n; m.box(0, f(t) - .08, z0 + (z1 - z0) * t, 2.6, .08, (z1 - z0) / n - .03, bev=.01)
    m.use(*TIM)
    for s in (-1, 1):
        P = [(s * 1.25, f(i / 12) - .18, z0 + (z1 - z0) * i / 12) for i in range(13)]
        m.sweep([(-.08, -.12), (.08, -.12), (.08, .12), (-.08, .12)], P)
        Q = [(s * 1.35, f(i / 12) + .95 + .25 * sin(pi * i / 12), z0 + (z1 - z0) * i / 12) for i in range(13)]
        m.tube(Q, .06, 6)
        for i in range(0, 13, 2):
            t = i / 12; z = z0 + (z1 - z0) * t; m.box(s * 1.35, f(t) - .3, z, .12, 1.25 + .25 * sin(pi * t), .12, bev=.01)
            if i < 12: m.beam((s * 1.35, f(t), z), (s * 1.35, Q[i + 2][1] - .1, Q[i + 2][2]), .05, .05, bev=0)


def mill(B, m, x, z):
    w = B.spinner('mill', (x, 1.5, z), 'z', .8, 90); waterwheel(w, 1.7, .9, 9, ('wood', '#7a5a3c'))
    m.use(*ST); m.box(x, -.4, z, 1.8, .7, 4.4, bev=.08)
    m.use('gloss', '#3a5a5a'); m.box(x, .3, z, 1.4, .02, 4.0, bev=0)
    m.use(*TIM)
    for s in (-1, 1):
        for q in (-1, 1): m.beam((x + s * .7, .2, z + q * 1.2), (x + s * .7, 1.7, z), .16)
    m.rod((x - 2, 1.5, z), (x + .9, 1.5, z), .1, 8)


def works(m, F, stacks):
    """The factory, seen from afar."""
    x0, x1, z, h = F['x0'], F['x1'], F['z'], F['h']
    WALL = ('wall', '#b0a48c'); ROOF = ('rooftile', '#6e4c48'); TRM = ('trim', '#c0b49c')
    r = random.Random(5)

    def hall(cx, cz, w, d, hh, ry=0, rh=7):
        with m.at(cx, 0, cz, ry):
            m.use(*WALL); m.box(0, -2, -d / 2, w, hh + 2, d, bev=0, skip='y')
            m.use(*TRM); m.box(0, hh - 1, .2, w + .6, 1, .8, bev=0); m.box(0, hh * .5, .1, w, .5, .4, bev=0)
            n = int(w / 8)
            for i in range(n + 1):
                x = -w / 2 + w * i / n; m.use(*TRM); m.box(x, 0, .4, 1.4, hh, 1.0, bev=0, taper=(.8, .6))
                if i < n:
                    for y in (hh * .18, hh * .6): m.decal('win', x + w / n / 2, y + 2.5, .08, 2.2, 5.5, tint=(.25, .28, .32))
            gable(m, 0, hh, -d / 2, d, w, rh, .8, .4, 90, WALL, ROOF)

    hall(0, z, x1 - x0, 26, h)
    hall(-78, z - 18, 40, 24, h + 8, 15)
    hall(74, z - 14, 34, 22, h - 4, -20)
    hall(10, z - 50, 90, 30, h + 6)
    # keep-like towers on the left
    for x, zz, s, hh in ((-62, z - 30, 14, 52), (-48, z - 44, 10, 46), (-84, z - 40, 12, 42), (58, z - 40, 10, 40)):
        m.use(*WALL); m.box(x, -2, zz, s, hh + 2, s, bev=0, skip='y', taper=.92)
        m.use(*TRM); m.box(x, hh, zz, s + 1.5, 2, s + 1.5, bev=0)
        for i in range(5):
            for k in (-1, 1): m.box(x - s / 2 + s * i / 4, hh + 2, zz + k * s / 2, 1.4, 1.6, 1.2, bev=0); m.box(x + k * s / 2, hh + 2, zz - s / 2 + s * i / 4, 1.2, 1.6, 1.4, bev=0)
        for y in (hh - 10, hh - 20):
            for k in (-1, 1): m.decal('win', x + k * s * .2, y, zz + s * .49, 1.8, 5, tint=(.25, .28, .32))
    # stacks
    for x, y, zz, c in stacks:
        m.use('brick', '#9a8070'); m.lathe([(3.4, 10), (2.6, 30), (2.0, y - 2), (2.5, y - 1.2), (2.5, y), (1.8, y), (1.8, y - 3)], x, 0, zz, 14, cols=[1, 1, .8, .6, .4, .3, .2])
        m.use(*TRM)
        for t in (.6, .8): rr = 2.6 - .6 * ((y * t - 30) / (y - 32)) + .2; m.lathe([(rr, y * t), (rr, y * t + .8)], x, 0, zz, 14)
        m.use('glow', c); m.lathe([(1.9, y - .5), (0, y - .5)], x, 0, zz, 12)
    # dormers and pipes
    for i in range(8):
        x = x0 + 10 + i * 14; m.use(*WALL); m.box(x, h + 1, z - 4, 4, 4, 5, bev=0); gable(m, x, h + 5, z - 4, 4, 5, 2.5, .3, .2, 0, WALL, ROOF)
        m.decal('win', x, h + 3.3, z - 1.4, 1.6, 2.6, tint=(.25, .28, .32))
    pipe(m, [(60, 12, z - 10), (66, 12, z - 10), (66, 20, z - 20)], 1.2, ('copper', None), 3, 0, 8)


def build(B):
    L = B.layout('works'); r = random.Random(8)
    m = B.mesh('main', ao=1.8, rays=10)
    cottage(B, m, L.COTTAGE); bridge(m); mill(B, m, *L.WHEEL)
    with m.at(L.WILLOW[0], 0, L.WILLOW[1], 30): willow(m, 21, 10, .9)
    # the great tree over the cottage
    with m.at(3, 0, -21, 40): broadleaf(m, 91, H=17, R=1.3, kind='oak', spread=1.25, leaf=2.0, per=12, limbs=6, split=.4)
    # garden bits
    with m.at(-7.5, 0, -6): stump(m, 4, .5, .7)
    with m.at(-10.6, .0, -8.2): bottle(m, 0, 0, 0, .35, '#ffd060', 3, 10)
    with m.at(5.2, 0, -16.5): barrel(m)
    with m.at(-5.3, 0, -15.5, 20): crate(m, .8, mark=False)
    with m.at(-5.4, .8, -15.5): plant(m, .8)
    fence(m, [(-16, -3), (-9, -1.5)], .9, 1.8, ('timber', '#8a7058')); fence(m, [(9, -4), (15, -6)], .9, 1.8, ('timber', '#8a7058'))
    m.use('rock', 1.0)
    for i in range(9):  # stepping stones
        z = 3.4 - i * 1.35; m.rock(r.uniform(-.3, .3), -.05, z, r.uniform(.55, .7), (1.3, .25, 1), sub=1, top=.1, seed=i, cuts=2)
    m.rock(5, -.2, 1.5, 1.6, (1.5, .4, 1.1), sub=2, seed=3); m.rock(-4.5, -.1, 2.8, .8, (1.3, .6, 1), sub=2, seed=5)
    for x, z in L.stream:
        if abs(x) < 3 or abs(x) > 40: continue
        for k in range(2):
            s = r.choice((-1, 1)); q = r.uniform(.15, .5); zz = z + s * r.uniform(1.3, 2.6)
            m.rock(x + r.uniform(-1, 1), L.h(x, zz), zz, q, (1.3, .7, 1), sub=1, seed=r.random() * 99)
    f = B.mesh('far', ao=0, ground=None, static=False, noshadow=True, noEdges=True)
    works(f, L.FACTORY, L.STACKS)
