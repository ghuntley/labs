"""The Gutterballs dream: separate islands in one black void, far apart along X.
corridor x=0, shoe wall x=200, staircase x=400, stage x=600, lane x=800, void x=1000."""
from lk import *

NAMES = ['gutterballs']
X = dict(hall=0, shoes=200, stair=400, stage=600, lane=800, void=1000)
STAIR = dict(n=60, rise=.2, run=.36, w=5.0)
LANE = dict(len=360, half=2.2)


def shoe(m, x, y, z, ry=0, c='#c01818', k=1.):
    """A bowling shoe, toe toward +Z."""
    with m.at(x, y, z, ry=ry, sc=k):
        m.m('rubber', '#e8e4dc'); m.prism([(-.045, -.13), (.045, -.13), (.05, .06), (.03, .14), (-.03, .14), (-.05, .06)], 0, .022)
        m.m('leather', c); m.ball(0, .05, .01, .05, 8, sy=.75, sz=2.6); m.ball(0, .07, -.07, .048, 8, sy=1.0, sz=1.3)
        m.m('leather', '#e8e0d0'); m.ball(0, .062, .0, .051, 6, sy=.6, sz=.7)


def checker_disc(s, cx, cz, R, y=0, n=64):
    k = 1.2; vs = [(cx, y, cz)] + [(cx + R * math.cos(2 * PI * i / n), y, cz + R * math.sin(2 * PI * i / n)) for i in range(n)]
    t = [[0, 1 + (i + 1) % n, 1 + i] for i in range(n)]
    c, sn = math.cos(PI / 4), math.sin(PI / 4)
    uv = [(((v[0] - cx) * c - (v[2] - cz) * sn) / k, ((v[0] - cx) * sn + (v[2] - cz) * c) / k) for v in vs]
    s.m('late_checker'); s.add(vs, t, np.tile([0, 1., 0], (n + 1, 1)), uv)


def cq(s, pts, k=1.2, diag=True):
    c, sn = (math.cos(PI / 4), math.sin(PI / 4)) if diag else (1, 0)
    s.m('late_checker'); s.quad(*pts, uv=[((p[0] * c - p[2] * sn) / k, (p[0] * sn + p[2] * c + p[1]) / k) for p in pts], sub=0)


def gutterballs():
    s = Set('gutterballs', 17); s.sub = 0; s.chamfer = 0
    s.meta.update(bounds=[-50, -500, 1100, 200], H=60, bare=1, neglect=0)
    # ---- stone corridor
    x = X['hall']; r = random.Random(2)
    s.m('late_rock', '#8a8078'); flat(s, x - 3, -40, x + 3, 10)
    for sg in (-1, 1):
        G = [[(x + sg * (3 + (float(fbm(np.array(j * .7), np.array(i * .9), .8, 3, sg + 3)) - .5) * 1.6), i * 1.5 - .5, 10 - j * 1.25) for j in range(41)] for i in range(12)]
        s.m('late_rock', '#9a9088'); s.sheet(G, (-sg, 0, 0))
    bx(s, 'late_concrete', '#6a6660', x - .5, 0, 4, x + 6, 16, 5)
    s.m('glow', '#8a8478'); wallq(s, x - 4, x + 4, 0, 16, -40)
    s.solid(x - 4, -40, x - 2.6, 10); s.solid(x + 2.6, -40, x + 4, 10)
    A(s, 'start', x + .5, -30, ry=0); A(s, 'hallend', x, -12, ry=0)
    cam(s, 'hall', (x - 1.5, 1.2, 2), (x + .3, 2.5, -30), 40)
    # ---- the wall of shoes, leaning back like a pyramid face
    x = X['shoes']; lean = .5
    with s.at(x, 0, 0, rx=-lean):
        rows = 90
        for i in range(0, rows, 6):
            y0, y1 = i * .35, (i + 6) * .35; w0, w1 = 14 * (1 - i / rows) + .3, 14 * (1 - (i + 6) / rows) + .3
            s.m('late_shoewall'); s.quad((-w0, y0, 0), (w0, y0, 0), (w1, y1, 0), (-w1, y1, 0), [(-w0 / 1.4, y0 / 1.4), (w0 / 1.4, y0 / 1.4), (w1 / 1.4, y1 / 1.4), (-w1 / 1.4, y1 / 1.4)])
        for sg in (-1, 1): s.m('glow', '#a0a0a0'); s.beam((sg * 14.3, 0, 0), (sg * .3, rows * .35, 0), .12)
    # near cubbies with real shoes, upright behind the counter
    bx(s, 'matte', '#08080a', x - 6, 0, .6, x + 6, 4.4, .7)
    for j in range(12):
        y = .2 + j * .35; bx(s, 'paint', '#d8d4cc', x - 6, y, .7, x + 6, y + .025, 1.05)
        for i in range(34):
            cx = x - 5.8 + i * .35
            if abs(cx - x) < 3.2 and j < 9:
                shoe(s, cx - .065, y + .025, .88); shoe(s, cx + .065, y + .025, .88)
    for i in range(35): bx(s, 'paint', '#5a5a60', x - 5.975 + i * .35 - .01, .2, .7, x - 5.975 + i * .35 + .01, 4.05, 1.05)
    for sg in (-1, 1):
        a, b = sorted((x + sg * 3.3, x + sg * 6)); s.m('late_shoewall'); s.quad((a, .2, 1.06), (b, .2, 1.06), (b, 4.05, 1.06), (a, 4.05, 1.06), [(0, 0), (2.7 / 1.4, 0), (2.7 / 1.4, 3.85 / 1.4), (0, 3.85 / 1.4)])
    s.m('late_shoewall'); s.quad((x - 3.3, 3.35, 1.06), (x + 3.3, 3.35, 1.06), (x + 3.3, 4.05, 1.06), (x - 3.3, 4.05, 1.06), [(0, 0), (6.6 / 1.4, 0), (6.6 / 1.4, .5), (0, .5)])
    bx(s, 'gloss', '#e8e4dc', x - 6, 0, 2.2, x + 6, 1.0, 2.8); bx(s, 'gloss', '#b01818', x - 6, .7, 2.8, x + 6, .85, 2.81)
    s.m('matte', '#1a1a1e'); flat(s, x - 20, -5, x + 20, 30)
    A(s, 'clerk', x, 1.7, ry=0); A(s, 'guest', x + .2, 3.5, ry=N)
    cam(s, 'pyramid', (x, 3, 34), (x, 13, -8), 50)
    cam(s, 'clerk', (x + .3, 1.6, 3.6), (x, 1.55, 1.7), 38)
    cam(s, 'counter', (x + 1.6, 1.7, 6), (x, 1.6, 1.5), 45)
    # ---- staircase
    x = X['stair']; n, rise, run, w = STAIR['n'], STAIR['rise'], STAIR['run'], STAIR['w']
    for i in range(n):
        y, z = i * rise, -i * run
        cq(s, [(x - w / 2, y + rise, z), (x + w / 2, y + rise, z), (x + w / 2, y + rise, z - run), (x - w / 2, y + rise, z - run)])
        cq(s, [(x - w / 2, y, z), (x + w / 2, y, z), (x + w / 2, y + rise, z), (x - w / 2, y + rise, z)], diag=False)
        for sg in (-1, 1):
            bx(s, 'glow', '#d8d8e0', x + sg * w / 2, y, z - run, x + sg * (w / 2 + .25), y + rise + .06, z)
    cq(s, [(x - w / 2, 0, 8), (x + w / 2, 0, 8), (x + w / 2, 0, 0), (x - w / 2, 0, 0)])
    # the stair goes on for ever beyond reach
    y, z = n * rise, -n * run
    for i in range(40):
        L = 4; y1, z1 = y + L * rise / run, z - L; w0 = w / 2 * (1 - i / 44); w1 = w / 2 * (1 - (i + 1) / 44)
        cq(s, [(x - w0, y, z), (x + w0, y, z), (x + w1, y1, z1), (x - w1, y1, z1)])
        for sg in (-1, 1): s.m('glow', '#d8d8e0'); s.beam((x + sg * w0, y + .05, z), (x + sg * w1, y1 + .05, z1), .25)
        y, z = y1, z1
    s.floor(x - w / 2, 0, x + w / 2, -n * run, 0, n * rise)
    A(s, 'stair0', x, 3, ry=N); A(s, 'stair1', x, -12, ry=N, y=12 / run * rise)
    s.extra['stair'] = dict(x=x, **STAIR)
    # ---- stage
    x = X['stage']; R = 16
    checker_disc(s, x, 0, R)
    s.m('glow', '#c8c8d8'); s.lathe([(R, -.3), (R + .15, -.3), (R + .15, .02), (R, .02)], 64, x, 0, 0)
    s.m('gloss', '#101014'); s.cyl(x, -3, 0, R, 2.7, 48, caps=False)
    # throne dais and the great golden arch
    for i in range(3):
        s.m('gloss', '#e8e4dc' if i % 2 == 0 else '#141418'); s.cyl(x, i * .2, -9, 3.2 - i * .6, .2, 32)
    s.floor(x - 1.6, -10.6, x + 1.6, -7.4, .6)
    with s.at(x, .6, -9.6):
        s.m('gold', '#c8a040'); s.cbox(0, 0, 0, 1.0, .45, .8); s.extrude([(-.6, 0), (.6, 0), (.6, 2.2), (0, 3.4), (-.6, 2.2)], -.5, -.35)
        for sg in (-1, 1): s.cbox(sg * .55, 0, 0, .12, .75, .8)
        s.m('velvet', '#7a1020'); s.cbox(0, .45, .02, .9, .08, .7); s.extrude([(-.45, .5), (.45, .5), (.45, 2.1), (0, 3.0), (-.45, 2.1)], -.35, -.3)
    with s.at(x, 0, -12):
        s.m('gold', '#c8a040')
        for k in range(3): s.tube([((5 - k * .8) * math.cos(a), 11 * math.sin(a) * (1 - k * .12), -k * .3) for a in np.linspace(0, PI, 25)], .25 - k * .05, 8)
        for i in range(17):
            a = PI * i / 16; s.rod((5 * math.cos(a), 11 * math.sin(a), -.2), (8 * math.cos(a), 15 * math.sin(a) + .5, -.4), .18, 6, .02)
    A(s, 'stage', x, 2, ry=N); A(s, 'throne', x, -9.4, ry=0, y=.6); A(s, 'queen', x, -5.5, ry=0); A(s, 'pair1', x - .5, 0, ry=E); A(s, 'pair2', x + .5, 0, ry=W_)
    A(s, 'bowl', x, 4, ry=N)
    s.extra['stage'] = dict(x=x, z=0, r=R)
    cam(s, 'stage', (x, 3.5, 17), (x, 1.5, -4), 50)
    cam(s, 'top', (x, 26, .5), (x, 0, 0), 55)
    # ---- lane, running toward -Z
    x = X['lane']; L, h = LANE['len'], LANE['half']
    for z in range(20, -L - 40, -20):
        cq(s, [(x - h, 0, z), (x + h, 0, z), (x + h, 0, z - 20), (x - h, 0, z - 20)], 1.1)
    for sg in (-1, 1):
        bx(s, 'gloss', '#5a0c18', x + sg * h, -.25, -L - 40, x + sg * (h + .7), -.2, 20)
        bx(s, 'gloss', '#5a0c18', x + sg * (h + .7), -.25, -L - 40, x + sg * (h + 6), 0, 20)
        bx(s, 'glow', '#d0c0a0', x + sg * (h + .7), 0, -L - 40, x + sg * (h + .78), .04, 20)
    A(s, 'lane0', x, 0, ry=N); A(s, 'pins', x, -L, ry=0)
    s.extra['lane'] = dict(x=x, **LANE)
    # ---- the void of the chase
    x = X['void']
    s.m('gloss', '#0a0a0e'); flat(s, x - 30, -320, x + 30, 40, -.02)
    A(s, 'void0', x, 0, ry=N); A(s, 'foe1', x, -5, ry=0); A(s, 'foe2', x - 1.8, -6, x, 0); A(s, 'foe3', x + 1.8, -6, x, 0)
    s.extra['void'] = dict(x=x)
    s.extra['isles'] = X
    return s
