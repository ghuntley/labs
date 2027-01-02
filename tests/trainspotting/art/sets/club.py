"""The Volcano: a smoky dance floor, a blue lounge under a draped canopy to the west, the bar to the east,
an amber alcove in the south-east corner and the ladies' through a door in the north-west."""
from _north import *

DARK = ('plaster', '#2a2630')
BLACK = ('paint', '#17161c')


def canopy(s, cx, cz, rx, rz, top, edge, folds=22):
    """A tent of gathered cloth seen from below."""
    a, t = np.meshgrid(np.linspace(0, 2 * PI, folds * 6 + 1), np.linspace(.02, 1, 14))
    f = (np.abs(np.sin(a * folds / 2 + .3 * np.sin(a * 3))) * 2 - 1) * .7 + np.sin(a * 5 + t * 3) * .3
    amp = .13 * np.sin(np.minimum(1, t * 1.1) * PI * .8)
    ca, sa = np.cos(a), np.sin(a)
    sq = 1 / np.maximum(np.abs(ca), np.abs(sa)) ** .6  # pulled toward a square
    X = cx + ca * rx * t * sq; Z = cz + sa * rz * t * sq
    Y = top + (edge - top) * t ** .8 - .35 * np.sin(t * PI) + f * amp
    s.m('cloth', '#8a9ad0')
    c = s.tint * np.clip(.8 - .4 * f + .2 * (1 - t), .3, 1.4)[..., None]
    s.sheet(np.stack([X, Y, Z], -1), (0, -1, 0), c=c)
    # scalloped valance
    v = np.linspace(0, 1, 4)[:, None]; A_ = a[-1:]
    sc = .18 + .14 * np.abs(np.sin(A_ * folds / 4))
    G = np.stack([np.repeat(X[-1:], 4, 0), Y[-1:] - v * sc, np.repeat(Z[-1:], 4, 0)], -1)
    s.sheet(G, lambda p: p - np.array([cx, 0, cz]), c=s.tint * np.repeat((.7 + .3 * f[-1:])[..., None], 4, 0), both=True)
    s.m('cloth', '#5a6aa0'); s.ball(cx, top - .05, cz, .16, 10, sy=.6)


def stack(s, w=.9, h=.9, d=.7, n=2):
    """PA cabinets."""
    for i in range(n):
        y = i * h
        s.m('matte', '#161618'); rc(s, 0, y, 0, w, h - .01, d, .015)
        s.m('metal', '#6a6a70')
        for sx in (-1, 1):
            for sy in (0, 1): s.cbox(sx * (w / 2 - .03), y + sy * (h - .07), d / 2 - .02, .07, .07, .06, bev=-1)
        z = d / 2 + .004
        if i == 0 or n == 1:
            for sx in (-.21, .21):
                s.m('matte', '#2c2c30'); disc(s, sx * w, y + h * .45, z, w * .2, 16); s.m('matte', '#0c0c0c'); disc(s, sx * w, y + h * .45, z + .003, w * .15, 14)
                s.m('gloss', '#222226'); s.ball(sx * w, y + h * .45, z, w * .06, 8, sz=.5)
        else:
            s.m('matte', '#2c2c30'); disc(s, 0, y + h * .35, z, w * .28, 18); s.m('matte', '#0c0c0c'); disc(s, 0, y + h * .35, z + .003, w * .22, 16)
            s.m('gloss', '#222226'); s.ball(0, y + h * .35, z, w * .08, 8, sz=.5)
            s.m('matte', '#3a3a40'); flat(s, -w * .3, y + h * .72, w * .3, y + h * .9, z); s.m('matte', '#080808'); flat(s, -w * .1, y + h * .78, w * .1, y + h * .84, z + .003)
    solid(s, -w / 2, -d / 2, w / 2, d / 2, h * n)


def lowtable(s, r=.4, h=.5):
    s.m('gloss', '#1a1a22'); s.lathe([(0, h - .04), (r, h - .04), (r, h), (0, h)], 20, smooth=False)
    s.m('chrome', '#888890'); s.lathe([(.25, 0), (.24, .02), (.04, .05), (.035, h - .04)], 10)
    s.post(0, 0, r * .9, h)


def clutter(s, x, y, z, n=5, r=.25):
    R = s.rng
    for i in range(n):
        a = i / n * 6.28 + R.uniform(-.3, .3); px, pz = x + math.cos(a) * r * R.uniform(.5, 1), z + math.sin(a) * r * R.uniform(.5, 1)
        if R.random() < .5: bottle(s, px, y, pz, R.choice(['#3a2410', '#1e4a24', '#8a8a80']), h=.23, r=.03)
        else: pint(s, px, y, pz, R.choice([1, .6, .3, 0]), R.choice(['#c88a20', '#b86a14', '#3a1a10']))
    ashtray(s, x, y, z)


def parcan(s, x, y, z, c, ry=0, tilt=.6):
    with s.at(x, y, z, ry=ry):
        s.m('metal', '#222226'); s.tube([(-.14, -.15, 0), (-.14, 0, 0), (.14, 0, 0), (.14, -.15, 0)], .012, 4)
        with s.at(0, -.15, 0, rx=PI - tilt):
            s.m('metal', '#1a1a1e'); s.cyl(0, -.15, 0, .11, .3, 10)
            s.m('glow', c); s.lathe([(.09, .152), (0, .152)], 10)


def trussbar(s, a, b):
    a, b = V(a), V(b); d = b - a; L = np.linalg.norm(d); side = nrm(np.cross(d, V(0, 1, 0))) * .15; up = V(0, .15, 0)
    s.m('metal', '#7a7c84')
    C = [side + up, -side + up, -side - up, side - up]
    for c in C: s.rod(a + c, b + c, .022, 5, caps=False)
    n = int(L / .5)
    for i in range(n):
        p, q = a + d * i / n, a + d * (i + 1) / n
        for k in range(4): s.rod(p + C[k], q + C[(k + 1) % 4], .01, 3, caps=False)


def build():
    H = 5.0
    s = shell('club', (-9, -13, 9, 9), H, seed=81, view=None, neglect=.35); del s.meta['view']
    r = s.rng
    ops = {'n': [D_(-6.5, 1.0, 2.1, '#3a2a3a', d=dict(frame='#2a2030')), D_(-4.6, 1.0, 2.1, '#2a2a3a', d=dict(frame='#2a2030'))],
           's': [D_(0, 1.8, 2.4, '#1a1418', d=dict(panels=False, frame='#222222'))]}
    R = subroom(s, -9, -9, 9, 9, H, {'w': ('plaster', '#1c2a5a'), 'n': DARK, 'e': ('plaster', '#3a2a2a'), 's': ('plaster', '#3a2e24')}, ('tweed', '#2a2430'), ops,
                ceil=('plaster', '#1a1820'), skirt=None, cornice=False)

    # ---- dance floor
    s.m('parquet', (.45, .38, .34)); ground(s, -4, -5, 4.5, 4.5, .008, sub=1)
    s.m('chrome', '#707078')
    for a in ((-4.05, -5.05, 4.55, -5), (-4.05, 4.5, 4.55, 4.55), (-4.05, -5, -4, 4.5), (4.5, -5, 4.55, 4.5)): s.box(a[0], 0, a[1], a[2], .015, a[3], skip='d', bev=-1)
    A(s, 'floor', .3, 0, ry=S_)

    # ---- the blue lounge under the canopy
    with s.at(-9, 0, 5.5, ry=E):
        s.m(*BLACK); s.box(0, 0, 0, 11, 1.25, .35, skip='bd')
        s.m('glow', '#1a50c0'); s.box(0, 1.25, .02, 11, 1.28, .06, bev=-1)
        with s.at(0, 0, .35): banquette(s, 11, '#1a1e34', 'velvet', BLACK, 1.15)
        for x in (1.2, 9.8):
            s.m('glow', '#3a3020'); s.ball(x, 1.4, .2, .22, 10, sy=.7, sz=.6)
    for k, z in (('seat1', .35), ('seat2', -.35), ('seat3', 1.3), ('seat4', -1.4)): A(s, k, -8.25, z, ry=E)
    for i, z in enumerate((3.6, 4.4, -3.4, -4.2)): A(s, f'l{i}', -8.25, z, ry=E)
    for z in (4.0, -3.8, 2.2):
        with s.at(-7.1, 0, z): lowtable(s)
        clutter(s, -7.1, .5, z, 6)
    canopy(s, -6.6, 0, 2.6, 3.4, 4.6, 3.2)
    canopy(s, -6.8, 6.6, 2.2, 2.2, 4.3, 3.1, 16); canopy(s, -6.8, -6.8, 2.2, 2.0, 4.3, 3.1, 16)
    for z in (-3.5, 3.5):
        s.light(-7.6, 1.8, z, '#3060ff', 1.6, 8, ch=0)
        s.light(-6.0, 2.6, z * .5, '#4060ff', 1.2, 8, 'fill', ch=0)
    s.light(-6.5, 2.4, 0, '#5070ff', 1.4, 7, ch=0)
    A(s, 'lounge', -6.2, 0, ry=W_); A(s, 'lounge2', -6.6, .6, ry=W_); A(s, 'lounge3', -6.6, -.6, ry=W_)
    # pillars marking the lounge
    for z in (-5.8, 5.8):
        s.m(*BLACK); s.cbox(-4.8, 0, z, .4, H, .4, skip='td'); s.solid(-5, z - .2, -4.6, z + .2, H)
        s.m('glow', '#203a90'); s.cbox(-4.8, 2.2, z, .42, .04, .42, bev=-1)

    # ---- toilets
    for x, t in ((-6.5, 'LADIES'), (-4.6, 'GENTS')):
        with wallat(s, 'n', x):
            s.m('glow', '#a04070' if x < -5 else '#4060a0'); letters(s, t, 0, 2.3, .14, .02, .025, tube=True)
            s.m('chrome', '#999999'); flat(s, -.35, 1.3, -.25, 1.6, -.095)
    A(s, 'loos', -6.5, -8.2, ry=N)

    # ---- DJ booth and the volcano behind it
    dais(s, -2.2, -9, 2.8, -7.2, .5, ('paint', '#1a1418')); s.solid(-2.2, -7.3, 2.8, -7.2, .5)
    with s.at(.3, .5, -7.6):
        s.m(*BLACK); rc(s, 0, 0, 0, 2.6, 1.0, .7, .02)
        s.m('glow', '#c03010'); letters(s, 'VOLCANO', 0, .35, .3, .36, .045, tube=True)
        for x in (-.7, .7):
            s.m('metal', '#8a8a90'); rc(s, x, 1.0, 0, .46, .1, .36, .01); s.m('gloss', '#0a0a0a'); s.cyl(x - .03, 1.1, 0, .15, .015, 18); s.m('matte', '#d8a020'); s.cyl(x - .03, 1.115, 0, .05, .003, 10)
        s.m('matte', '#26262a'); s.cbox(0, 1.0, 0, .34, .1, .36)
        for i in range(8): s.m('glow', '#30c060' if i < 6 else '#e03020'); ground(s, -.12 + i * .03, -.05, -.105 + i * .03, .05, 1.103)
    A(s, 'dj', .3, -8.3, ry=S_, y=.5)
    for sx in (-1, 1):
        for i in range(2):
            with s.at(.3 + sx * (3.1 + i * .95), 0, -8.4, ry=-sx * .25): stack(s, .9, 1.0, .7, 3 - i)
    A(s, 'loners', 5.0, -7.3, ry=-.5)
    with wallat(s, 'n', .3):
        # a painted volcano with a glowing crater
        s.m('glow', '#3a0c06'); flat(s, -2.6, 1.6, 2.6, 4.6, .01)
        s.m('matte', '#1a1010'); s.face([(-2.6, 1.6, .02), (2.6, 1.6, .02), (.5, 3.6, .02), (-.5, 3.6, .02)], (0, 0, 1))
        s.m('glow', '#e05010')
        for k in range(6):
            x0 = -.4 + k * .16; P = [(x0, 3.6, .03)]
            for j in range(1, 7): P.append((x0 * (1 + j * .5) + r.uniform(-.08, .08), 3.6 - j * .3, .03))
            s.tube(P, np.linspace(.04, .015, 7), 4)
        s.m('glow', '#ff8020'); s.face([(-.5, 3.6, .03), (.5, 3.6, .03), (.3, 3.75, .03), (0, 3.7, .03), (-.3, 3.78, .03)], (0, 0, 1))
        for i in range(14):
            a = r.uniform(.6, 2.5); d = r.uniform(.3, .9); s.m('glow', r.choice(['#ff6010', '#ffa020', '#c02010'])); disc(s, math.cos(a) * d, 3.65 + math.sin(a) * d, .03, r.uniform(.02, .06), 6)
    s.light(.3, 3.0, -7.0, '#ff5020', 1.4, 8, ch=1)

    # ---- lighting rig
    trussbar(s, (-4, 4.3, -5), (4.5, 4.3, -5)); trussbar(s, (-4, 4.3, 4.5), (4.5, 4.3, 4.5)); trussbar(s, (-4, 4.3, -5), (-4, 4.3, 4.5)); trussbar(s, (4.5, 4.3, -5), (4.5, 4.3, 4.5))
    cols = ['#e02030', '#20c050', '#e0a020', '#3060e0', '#c020a0']
    for i in range(6):
        parcan(s, -3.2 + i * 1.4, 4.15, -5, cols[i % 5], 0); parcan(s, -3.2 + i * 1.4, 4.15, 4.5, cols[(i + 2) % 5], PI)
    for i in range(4): parcan(s, -4, 4.15, -3.5 + i * 2.2, cols[(i + 1) % 5], E); parcan(s, 4.5, 4.15, -3.5 + i * 2.2, cols[(i + 3) % 5], W_)
    s.m('metal', '#333333'); s.rod((.3, 3.9, -.2), (.3, H, -.2), .01, 4)
    for x, z in ((-4, -5), (4.5, -5), (-4, 4.5), (4.5, 4.5)): s.rod((x, 4.4, z), (x, H, z), .02, 4)
    s.m('chrome', '#c0c0c8'); s.lathe([(.38 * math.sin(a), -.38 * math.cos(a)) for a in np.linspace(0, PI, 13)], 24, .3, 3.55, -.2, smooth=False)
    s.light(.3, 3.2, -.2, '#8060ff', 1.3, 10, 'fill', ch=0); s.light(-1.5, 3.0, 2, '#ffb060', .9, 9, 'fill', ch=1); s.light(2.5, 3.0, -2, '#ffb060', .9, 9, 'fill', ch=1)
    s.m('metal', '#4a4a50'); s.rod((-3, 4.7, -9), (-3, 4.7, 9), .22, 10)

    # ---- the bar
    with s.at(7.2, 0, -5, ry=W_):
        bar(s, 8, ('paint', '#2a1a1e'), ('gloss', '#141416'), 1.08, .6, 2, False)
        s.m('glow', '#c02040'); s.box(0, .96, -.03, 8, 1.0, -.01, bev=-1); s.box(0, .08, -.06, 8, .12, -.04, bev=-1)
        for x in (1.0, 1.3, 3.1, 5.2, 6.6, 6.8): pint(s, x, 1.08, -.15, r.choice([1, .5, 0]))
        bottle(s, 2.4, 1.08, -.2, '#1e4a24'); ashtray(s, 4.6, 1.08, -.1)
    with s.at(9, 0, -5, ry=W_):
        backbar(s, 3.2, ('paint', '#1e1a20'), '#a04060', 2.4)
        with s.at(4.8, 0, 0): backbar(s, 3.2, ('paint', '#1e1a20'), '#a04060', 2.4)
        # chalkboard of prices
        s.m('wood', '#5a3a20'); s.box(3.3, 1.3, 0, 4.7, 2.7, .03, skip='b'); s.m('matte', '#141414'); flat(s, 3.35, 1.35, 4.65, 2.65, .032)
        s.m('matte', '#d8d4c8')
        for i, t in enumerate(('LAGER 1.50', 'VODKA 1.80', 'GIN 1.80', 'RUM 1.90', 'COLA .60', 'WATER FREE')): letters(s, t, 4.0, 2.4 - i * .19, .09, .035, jit=.08)
        s.m('paint', '#1e1a20'); s.box(3.2, 0, 0, 4.8, 1.0, .5, skip='bd')
        s.m('matte', '#2a2a2a'); s.cbox(4.0, 1.0, .25, .4, .2, .35)
    with s.at(8.1, 0, -5.05): s.m('paint', '#2a1a1e'); s.box(-.9, 0, -.1, .9, 1.08, .05); s.solid(-.9, -.1, .9, .05, 1.1)
    with s.at(8.1, 0, 3.05): s.m('paint', '#2a1a1e'); s.box(-.9, 0, -.05, .9, 1.08, .1); s.solid(-.9, -.05, .9, .1, 1.1)
    for z in (-3.5, -1, 1.5): shade(s, 7.5, 2.6, z, H, '#a05030', 0, kind='cone')
    s.light(7.6, 2.4, -2.5, '#ff9060', 1.5, 7); s.light(7.6, 2.4, 1.2, '#ff9060', 1.5, 7)
    with s.at(9, 0, -5.8, ry=W_): drape(s, -.6, .6, 0, 3.4, '#8a1018', 'velvet', .15)
    with s.at(9, 0, 3.7, ry=W_): drape(s, -.5, .5, 0, 3.4, '#8a1018', 'velvet', .15)
    A(s, 'bar', 6.7, -1.0, ry=E); A(s, 'keeper', 8.15, -1.0, ry=W_); A(s, 'bar2', 6.7, 1.6, ry=E); A(s, 'bar3', 6.7, -3.6, ry=E)
    for i, z in enumerate((-4.4, 2.5)):
        with s.at(6.8, 0, z): stool(s, .75, '#3a1a20')

    # ---- the amber alcove
    with s.at(9, 0, 9, ry=PI):
        s.m('plaster', '#b08a50'); s.quad((0, 0, .01), (5, 0, .01), (5, 3.2, .01), (0, 3.2, .01), sub=.5)
    with s.at(9, 0, 4.6, ry=W_):
        s.m('plaster', '#b08a50'); s.quad((0, 0, .01), (4.4, 0, .01), (4.4, 3.2, .01), (0, 3.2, .01), sub=.5)
        with s.at(.4, 0, .02): banquette(s, 3.9, '#2a2018', 'velvet', ('wood', '#2a1a10'), 1.1)
    with s.at(8.3, 0, 9, ry=PI): banquette(s, 3.6, '#2a2018', 'velvet', ('wood', '#2a1a10'), 1.1)
    with s.at(7.3, 0, 6.6): lowtable(s, .45)
    clutter(s, 7.3, .5, 6.6, 7, .3)
    # slatted screen
    s.m('wood', '#3a2618')
    for i in range(8): s.cbox(4.4, 0, 6.6 + i * .32, .06, 2.6, .16)
    s.box(4.35, 2.6, 6.5, 4.45, 2.7, 9); s.solid(4.35, 6.5, 4.45, 9, 2.6)
    s.m('plaster', '#2a2018'); s.box(4.4, 3.2, 4.6, 9, 3.3, 9)
    for i, (x, z, ry) in enumerate(((8.62, 6.2, W_), (8.62, 7.0, W_), (7.2, 8.62, N), (6.3, 8.62, N), (5.4, 8.62, N))): A(s, f'a{i}', x, z, ry=ry)
    A(s, 'edge', 5.2, 5.6, ry=-2.4)
    s.light(6.8, 2.6, 7.0, '#ffa040', 1.8, 6)
    shade(s, 7.3, 2.3, 6.6, 3.2, '#c08030', 0, kind='ball', rad=.18)

    # ---- entrance and cloakroom
    with wallat(s, 's', 0):
        s.m('glow', '#1a8a3a'); s.box(-.25, 2.6, 0, .25, 2.8, .05, skip='b', bev=-1); s.m('matte', '#f0f0f0'); letters(s, 'EXIT', 0, 2.65, .1, .052)
        s.m('chrome', '#999999'); s.box(-.7, 1.0, -.1, .7, 1.05, -.05)
    A(s, 'start', 0, 7.6, ry=N); A(s, 'door', 0, 8.4, ry=S_); A(s, 'exit', 0, 8.2, ry=S_)
    with s.at(2.7, 0, 9, ry=PI):
        s.m('paint', '#3a2a2a'); s.box(-1.2, 0, 1.3, 1.2, 1.05, 1.5); s.box(-1.2, 0, 0, -1.1, 1.05, 1.3, skip='bd'); s.box(1.1, 0, 0, 1.2, 1.05, 1.3, skip='bd'); s.box(-1.2, 2.2, 0, 1.2, 3.0, 1.5, skip='b')
        for sx in (-1.2, 1.1): s.box(sx, 1.05, 0, sx + .1, 2.2, 1.5)
        s.m('wood', '#6a4a30'); s.box(-1.25, 1.05, 1.2, 1.25, 1.1, 1.65)
        s.m('glow', '#c08040'); letters(s, 'COATS', 0, 2.45, .25, 1.51, .035, tube=True)
        s.m('chrome', '#999999'); s.rod((-1.1, 1.9, .25), (1.1, 1.9, .25), .015, 5)
        for i in range(11):
            s.m('cloth', r.choice(['#1a1a22', '#5a3a2a', '#2a3a5a', '#6a6a60', '#7a1a1a'])); heapof(s, -1 + i * .2, 1.5, .25, .14, .8, .4, seed=i, sq=.6)
        s.solid(-1.2, 0, 1.2, 1.6, 3)
    A(s, 'cloak', 2.7, 8.1, ry=N); A(s, 'cloakq', 2.7, 6.9, ry=S_)
    s.light(2.7, 2.0, 7.9, '#ffc080', .8, 4); s.light(0, 2.6, 7.5, '#ff6040', .8, 6, 'fill')
    with wallat(s, 's', -2.6):
        for i, k in enumerate(('clubnight', 'rave', 'band', 'gig')): art(s, k, -1.2 + i * .8, 1.8, 1.0, tilt=r.uniform(-.04, .04))
    with wallat(s, 'e', -7.6): art(s, 'clubnight', 0, 2.0, 1.4, tape=False)
    with wallat(s, 'n', 7.4): art(s, 'rave', 0, 2.0, 1.4, tape=False)
    # high tables round the floor
    for i, (x, z) in enumerate(((-3.4, 6.6), (5.6, 3.6), (-2.2, 7.8))):
        with s.at(x, 0, z): lowtable(s, .32, 1.05)
        clutter(s, x, 1.05, z, 4, .18); A(s, f'h{i}', x + .6, z, x, z)
    litter(s, -7, -7, 6.5, 7, 18, ('can', 'slip', 'bottle'), avoid=((.3, 0, 4.5),))

    # ---- the ladies'
    s.R_ = R
    MAUVE = ('plaster', '#5e3e58')
    L = subroom(s, -9, -13, -4.4, -9.3, 2.8, MAUVE, ('lino', '#4a4448'), {'s': [D_(-5.4, .9, 2.05, '#3a2a3a', d=dict(frame='#3a2a3a'))]}, ceil=('plaster', '#3a2a38'), skirt='#2a1a28', cornice=False)
    with wallat(s, 'n', -6.7):
        s.m('formica', '#2a2a30'); s.box(-1.6, .8, 0, 1.6, .86, .55, skip='b'); s.box(-1.6, .6, .5, 1.6, .8, .55)
        s.m('wood', '#6a4a30'); s.box(-1.6, .86, 0, 1.6, .98, .03, skip='b')
        for x in (-.6, .6):
            with s.at(x, .86, .3, sc=(1.3, 1, 1)):
                s.m('ceramic', '#e8e4e0'); s.lathe([(.2, 0), (.2, .02), (.17, .02)], 18); s.m('ceramic', '#b8b4b0'); s.lathe([(.17, .021), (0, .012)], 18)
            s.m('chrome', '#c0c0c0')
            for k in (-.08, .08): s.cyl(x + k, .86, .08, .018, .08, 6); s.rod((x + k, .92, .08), (x + k, .91, .16), .01, 5)
            mirror(s, x, 1.6, .5, .65, ('gold', '#b08a40')); s.m('shine', '#4a4048'); flat(s, x - .25, 1.275, x + .25, 1.925, .034)
        s.m('gloss', '#e8e0e0'); s.cbox(0, .86, .3, .12, .06, .08)
        s.solid(-1.6, 0, 1.6, .55, .9)
        for x in (-.6, .6):
            s.m('glow', '#c09060'); s.ball(x, 2.25, .12, .07, 8)
    # cubicles on the west wall
    for i in range(2):
        z = -11.6 + i * 1.1
        s.m('paint', '#3a2a3a'); s.box(-9, .15, z - .55, -7.8, 2.1, z - .52); s.box(-7.82, .15, z - .5, -7.79, 2.1, z + .5)
        s.m('chrome', '#aaaaaa'); s.cbox(-7.78, 1.0, z + .4, .03, .05, .06, bev=-1)
    s.solid(-9, -12.15, -7.78, -9.9, 2.1)
    with wallat(s, 'e', -11.5):
        s.m('gloss', '#e0dcd4'); rc(s, 0, 1.1, .12, .3, .28, .24, .03)
        framed(s, 'flowers', 1.0, 1.6, .45, frame='gold', fc='#b08a40')
    s.light(-6.7, 2.3, -12.2, '#ffc8a0', 1.3, 5); s.light(-6.5, 2.3, -10.3, '#ffc8a0', .7, 5, 'fill')
    for x in (-7.8, -6.0): s.m('glow', '#a08060'); s.cyl(x, 2.78, -11, .06, .02, 8)
    A(s, 'w1', -7.2, -12.0, ry=N); A(s, 'w2', -6.1, -12.0, ry=N); A(s, 'w3', -5.0, -10.6, ry=-2.2)
    s.R_ = R

    A(s, 'mid', -.3, 0, ry=E); A(s, 'mid2', .9, 0, ry=W_)
    for i in range(6):
        a = i / 6 * 2 * PI; A(s, f's{i}', .3 + math.sin(a) * 1.6, math.cos(a) * 1.6, .3, 0)
    s.effect('motes', .3, 0, 0, r=4)
    wash(s, (-8.5, 1.8, 0), '#2050ff', 7, .6); wash(s, (7.5, 1.5, 7.5), '#ff9030', 5, .5); wash(s, (.3, 2.5, -8.5), '#ff4010', 5, .5)
    grime(s, .3, seed=5, low=.6, high=.3)
    return planned(s)
