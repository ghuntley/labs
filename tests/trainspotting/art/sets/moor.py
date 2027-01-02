"""Corrour halt on Rannoch Moor: a lone timber platform on the West Highland line, and a rough path
over bog, burn and footbridge toward the hills. The ranges beyond are drawn by js/acts/mates/moor.js."""
from _north import *

RAIL = -3.4          # centre of the track
TOP = 1.2            # platform surface
X0, X1 = -18., 26.   # ends of the platform
EDGE, BACK = -1.85, 2.3
WY = -.55            # water lies at one level across the moor
CROSS = -27.
BRIDGE = (6., -84.)
DECK = .42
ROUTE = [(CROSS, 0), (CROSS, -8), (-25, -16), (-19, -25), (-12, -33), (-6, -41), (-8, -50), (-14, -58), (-10, -67), (-1, -72), (5, -76), (6, -80), (6, -88), (8, -100), (14, -116), (22, -140), (30, -170)]
BURN1 = [(-140, -30), (-80, -36), (-50, -33), (-25, -40), (-9, -37), (10, -40), (30, -34), (55, -38), (80, -30), (140, -34)]
BURN2 = [(-140, -98), (-90, -88), (-50, -92), (-20, -82), (0, -84), (12, -84), (30, -88), (60, -80), (100, -88), (140, -84)]
LOCHANS = [(-50, -50, 14, 6), (40, -50, 10, 4), (-40, -112, 26, 10), (62, -112, 18, 8), (56, 34, 20, 8), (-72, 42, 22, 10), (30, -20, 6, 2.5), (-55, -18, 7, 3), (95, -115, 22, 12), (-95, -125, 26, 12), (30, -128, 9, 4)]
BOG = (-12, -62)
KNOLL = (-19, -25)


def granite(m, x, y, z, r, seed=0, flat_=.65, n=12, moss=True):
    """A lichen-spotted erratic, half sunk in the peat."""
    boulder(m, x, y, z, r, r * flat_, r * .8, seed, ('gravel', '#6e6c66'), n, .45, '#55583e' if moss else None, seed * 1.7)


def cairn(m, seed=1, h=1.1):
    r = random.Random(seed); y = 0; k = 0
    while y < h:
        R = .55 * (1 - y / h * .8); n = max(1, int(R * 9))
        for i in range(n):
            a = i / n * 6.283 + k
            granite(m, math.cos(a) * R * .7, y + .06, math.sin(a) * R * .7, r.uniform(.13, .2), seed * 31 + k * 7 + i, .6, 6, False)
        y += .14; k += 1


def post(m, x, z, h=1.3, r=.07, y=0, lean=0):
    m.m('planks', '#6a6258'); m.rod((x, y - .4, z), (x + lean, y + h, z + lean * .5), r, 6, r * .85)


def wirefence(s, pts, gap=3., h=1.1, solid=False):
    """Post and wire stock fence following the ground."""
    r = s.rng
    for (ax, az), (bx_, bz) in zip(pts, pts[1:]):
        L = math.hypot(bx_ - ax, bz - az); n = max(1, round(L / gap)); prev = None
        for i in range(n + 1):
            x, z = ax + (bx_ - ax) * i / n, az + (bz - az) * i / n; y = s.h(x, z); hh = h + r.uniform(-.08, .08)
            post(s, x, z, hh, .06, y, r.uniform(-.08, .08))
            if prev:
                s.m('metal', '#55565a')
                for f in (.3, .55, .78, .97): strip(s, (prev[0], prev[1] + h * f, prev[2]), (x, y + h * f, z), .012)
            prev = (x, y, z)
        if solid:
            with s.at((ax + bx_) / 2, 0, (az + bz) / 2, ry=math.atan2(bx_ - ax, bz - az)): s.solid(-.1, -L / 2, .1, L / 2, h)


def railway(s, x0, x1, z, near=(-70, 70)):
    """Ballast, sleepers and rail along X; rail head at y=.3."""
    s.m('gravel', '#5e564e')
    G = np.array([[(x, y, z + o) for o, y in ((-2.6, -.1), (-1.6, .14), (1.6, .14), (2.6, -.1))] for x in np.arange(x0, x1 + 1, 20.)])
    n = fbm(G[..., 0], G[..., 2], .2, 2, 4)
    s.sheet(G, (0, 1, 0), np.stack([G[..., 0], G[..., 2]], -1) / 1.2, s.tint * (.8 + .4 * n)[..., None])
    r = s.rng; base = tintfor('blackwood', '#4a4038'); s.m('blackwood')
    for x in np.arange(near[0], near[1], .68):
        s.tint = base * r.uniform(.7, 1.2); s.box(x - .13, .06, z - 1.3, x + .13, .16, z + 1.3, skip='d', bev=-1)
    s.m('matte', '#3a322c')
    for x in list(np.arange(x0, near[0], 1.4)) + list(np.arange(near[1], x1, 1.4)):
        if abs(x) < 400: ground(s, x - .2, z - 1.3, x + .2, z + 1.3, .155)
    for o in (-.72, .72):
        for a in np.arange(x0, x1, 100.):
            b = min(x1, a + 100)
            s.m('rust', '#5a4034'); s.box(a, .16, z + o - .06, b, .18, z + o + .06, skip='dlr', bev=-1); s.box(a, .18, z + o - .012, b, .26, z + o + .012, skip='dtlr', bev=-1)
            s.m('metal', '#a8a8a8'); s.box(a, .26, z + o - .036, b, .3, z + o + .036, skip='dlr', bev=-1)


def platform(s):
    r = s.rng
    # retaining face of old sleepers held by lengths of rail
    base = tintfor('planks', '#5c544a'); s.m('planks')
    s.tint = base * .5; s.box(X0, -.3, EDGE + .06, X1, TOP - .1, BACK, skip='dt', bev=-1)
    for j in range(5):
        x = X0; y = -.05 + j * .24
        while x < X1 - .1:
            L = min(X1 - x, r.uniform(2.2, 3.2) if x > X0 else r.uniform(1, 3))
            s.tint = base * r.uniform(.65, 1.15); s.box(x + .01, y, EDGE + r.uniform(0, .03), x + L - .01, y + .225, EDGE + .2, skip='b', bev=-1 if abs(x) > 14 else 0); x += L
    for x in np.arange(X0 + .2, X1, 2.6):
        s.m('rust', '#4a3a30'); s.box(x - .05, -.3, EDGE - .08, x + .05, TOP - .08, EDGE + .02, skip='d', bev=-1); s.box(x - .015, -.3, EDGE - .14, x + .015, TOP - .08, EDGE - .08, skip='d', bev=-1)
    # coping slabs
    cb = tintfor('concrete', '#7c786f'); s.m('concrete')
    for x in np.arange(X0, X1, 1.0):
        s.tint = cb * r.uniform(.8, 1.1); s.box(x + .005, TOP - .12, EDGE - .12, x + .995, TOP + .005, EDGE + .5, bev=-1 if abs(x) > 12 else 0)
    s.m('matte', '#c8c4b8'); ground(s, X0, EDGE + .02, X1, EDGE + .1, TOP + .012)
    # pink gravel
    s.m('gravel', '#8a7064')
    gx, gz = np.meshgrid(np.linspace(X0, X1, 45), np.linspace(EDGE + .45, BACK, 6))
    G = np.stack([gx, TOP + .01 * np.sin(gx * 1.3 + gz), gz], -1); n = fbm(gx, gz, .5, 3, 2)
    s.sheet(G, (0, 1, 0), np.stack([gx, gz], -1) / 1.0, s.tint * (.75 + .5 * n)[..., None])
    s.floor(X0, EDGE, X1, BACK, TOP)
    # ramps at both ends
    for xe, sg, L in ((X0, -1, 7.), (X1, 1, 6.)):
        xf = xe + sg * L
        s.m('gravel', '#8a7064'); s.face([(xe, TOP, EDGE + .3), (xe, TOP, BACK - .3), (xf, .02, BACK - .5), (xf, .02, EDGE + .5)], (0, 1, 0))
        s.m('planks', '#5c544a')
        for zz, zf, o in ((EDGE + .3, EDGE + .5, -1), (BACK - .3, BACK - .5, 1)): s.face([(xe, -.3, zz), (xf, -.3, zf), (xf, .02, zf), (xe, TOP, zz)], (0, 0, o))
        s.face([(xe, -.3, EDGE + .06), (xe, -.3, EDGE + .3), (xe, TOP, EDGE + .3), (xe, TOP, EDGE + .06)], (sg, 0, 0))
        s.face([(xe, -.3, BACK - .3), (xe, -.3, BACK), (xe, TOP, BACK), (xe, TOP, BACK - .3)], (sg, 0, 0))
        with s.at((xe + xf) / 2, 0, (EDGE + BACK) / 2, ry=sg * PI / 2): s.floor(-1.9, -L / 2, 1.9, L / 2, TOP, .02)
    # grass bank behind
    s.m('meadow', '#56602e')
    gx, gz = np.meshgrid(np.linspace(X0 - 6, X1 + 5, 56), np.linspace(BACK - .05, BACK + 5, 8))
    fall = np.clip(np.minimum((gx - (X0 - 6)) / 6, ((X1 + 5) - gx) / 5), 0, 1)
    u = (gz - BACK) / 5
    G = np.stack([gx, (TOP - .04) * (1 - sstep(0, 1, u)) * fall - .1 * u + .08 * (fbm(gx, gz, .6, 2, 3) - .5), gz], -1)
    s.sheet(G, (0, 1, 0), np.stack([gx, gz], -1) / 4)
    s.floor(X0, BACK, X1, BACK + 4.5, TOP - .05, 0)
    s.meta.setdefault('nograss', []).append([X0 - 7, RAIL - 2.6, X1 + 6, BACK + 4])


def board(s, x, z, ry, w, h, y, text, bg='#f0f0ea', fg='#1a1a1a', posts=2, base=0):
    with s.at(x, base, z, ry=ry):
        s.m('metal', '#8a8c8e')
        for i in range(posts):
            px = 0 if posts == 1 else (i / (posts - 1) - .5) * (w - .3)
            s.cyl(px, -.3, -.05, .035, y + h / 2 + .35, 6)
        s.m('matte', bg); s.box(-w / 2, y - h / 2, -.02, w / 2, y + h / 2, .02, bev=-1)
        sign(s, text, 0, y, .03, 0, w, h, bg, fg)


def stopsign(s, x, z, ry):
    """The red disc that warns walkers at the crossing."""
    with s.at(x, s.h(x, z), z, ry=ry):
        s.m('metal', '#8a8c8e')
        for px in (-.3, .3): s.cyl(px, -.3, -.05, .035, 2.9, 6)
        s.m('matte', '#e8e8e2'); s.box(-.42, 1.25, -.02, .42, 2.5, .02, bev=-1)
        s.m('matte', '#c01c1c'); disc(s, 0, 2.12, .025, .3, 20)
        s.m('matte', '#141414'); letters(s, 'STOP', 0, 1.52, .2, .026, .04)
        for i in range(3): flat(s, -.3, 1.42 - i * .06, .3 - (i % 2) * .15, 1.445 - i * .06, .026)
        s.m('matte', '#d8a818'); s.box(-.42, .95, -.02, .42, 1.22, .02, bev=-1)
        s.m('matte', '#141414')
        for i in range(2): flat(s, -.32, 1.12 - i * .09, .32, 1.15 - i * .09, .026)
        s.post(0, 0, .3)


def hut(s):
    """A small timber waiting shelter, open toward +Z."""
    W_, D, H = 4., 2.4, 2.5
    s.m('planks', '#5a4a3c')
    s.box(-W_ / 2, 0, -D / 2, W_ / 2, H, -D / 2 + .1, skip='d')
    for sg in (-1, 1): s.box(sg * W_ / 2 - .05, 0, -D / 2, sg * W_ / 2 + .05, H, D / 2, skip='d')
    for sg in (-1, 1): s.box(sg * 1.0, 0, D / 2 - .1, sg * W_ / 2, H, D / 2, skip='d')
    s.m('paint', '#2c4a3a')
    for sg in (-1, 1):
        for zz in (-D / 2, D / 2): s.cbox(sg * W_ / 2, 0, zz, .16, H, .16)
        s.cbox(sg * 1.0, 0, D / 2 - .05, .12, H, .16)
    s.box(-W_ / 2, H - .3, D / 2 - .12, W_ / 2, H, D / 2 + .02)
    roof(s, W_, D, H, .6, .3, ('slate', None), ('planks', '#5a4a3c'))
    s.m('planks', '#7a6a58'); s.box(-1.8, .42, -1.1, 1.8, .48, -.7)
    for x in (-1.5, 0, 1.5): s.box(x - .04, 0, -1.05, x + .04, .42, -.75)
    s.m('matte', '#d8d4c4'); flat(s, -.5, 1.2, .5, 1.9, -1.09)
    s.m('matte', '#333333')
    for i in range(8): flat(s, -.42, 1.28 + i * .07, .42, 1.3 + i * .07, -1.085)
    s.solid(-W_ / 2, -D / 2, W_ / 2, D / 2, 3)


def footbridge(s, L=8., W_=3.2):
    """A flat deck of weathered planks on timber bearers, running along Z. Deck top at DECK."""
    r = random.Random(7); base = tintfor('planks', '#77746c')
    s.m('planks')
    for x in (-1.2, -.4, .4, 1.2):
        s.tint = base * .6; s.box(x - .08, DECK - .36, -L / 2, x + .08, DECK - .07, L / 2)
    for z in (-L / 2 + .3, -1.3, 1.3, L / 2 - .3):
        s.tint = base * .55; s.box(-W_ / 2 - .1, DECK - .55, z - .1, W_ / 2 + .1, DECK - .36, z + .1)
        for x in (-1.4, 0, 1.4): s.box(x - .1, -2, z - .1, x + .1, DECK - .5, z + .1, skip='d')
    z = -L / 2
    while z < L / 2 - .1:
        w = r.uniform(.2, .26); o = r.uniform(-.05, .05); y = DECK + r.uniform(-.006, .006)
        s.tint = base * r.uniform(.75, 1.15)
        u0, v0 = r.random() * 3, r.random() * 3
        x0, x1 = -W_ / 2 + o, W_ / 2 + o + r.uniform(-.04, .04)
        # grain runs along the plank
        s.quad((x0, y, z + w), (x1, y, z + w), (x1, y, z), (x0, y, z), [(u0, v0), (u0, v0 + 1.6), (u0 + .12, v0 + 1.6), (u0 + .12, v0)])
        s.box(x0, y - .07, z, x1, y, z + w, skip='t', bev=-1)
        s.m('metal', '#3a3a3a')
        for x in (-1.2, -.4, .4, 1.2):
            for dz in (.06, w - .06): ground(s, x - .012, z + dz - .012, x + .012, z + dz + .012, y + .003)
        s.m('planks'); z += w + .018
    # kerb timbers along both edges, broken where people sit
    s.tint = base * .8
    for sg in (-1, 1):
        for a, b in ((-L / 2, 1.6),) if sg < 0 else ((-L / 2, L / 2),):
            s.box(sg * (W_ / 2 - .1) - .07, DECK + .02, a, sg * (W_ / 2 - .1) + .07, DECK + .16, b)
            for zz in np.arange(a + .3, b, 1.2): s.box(sg * (W_ / 2 - .1) - .06, DECK, zz - .1, sg * (W_ / 2 - .1) + .06, DECK + .02, zz + .1, bev=-1)
    # stone abutments under each end
    for sg in (-1, 1):
        s.m('drystone', .8); s.box(-W_ / 2 - .3, -1.5, sg * 2.6, W_ / 2 + .3, DECK - .36, sg * (L / 2), skip='d')
        for i in range(10): granite(s, r.uniform(-2.6, 2.6), WY + r.uniform(0, .3), sg * r.uniform(2.3, 2.9), r.uniform(.25, .45), 500 + i + sg * 20, .7, 8)
    s.floor(-W_ / 2, -L / 2, W_ / 2, L / 2, DECK)


def fingerpost(s):
    s.m('planks', '#6a5c4c'); s.cbox(0, -.4, 0, .14, 2.7, .14); s.cyl(0, 2.3, 0, .1, .1, 4, 0)
    for y, a, t in ((2.05, 0, 'RANNOCH 14'), (1.75, PI, 'CORROUR')):
        with s.at(0, y, 0, ry=a):
            s.m('planks', '#7a6c5a'); s.extrude([(.05, -.12), (1.15, -.12), (1.3, 0), (1.15, .12), (.05, .12)], -.025, .025)
            s.m('matte', '#e8e0c8')
            letters(s, t, .6, -.06, .12, .03, .018)
            with s.at(0, 0, 0, ry=PI): letters(s, t, -.6, -.06, .12, .03, .018)
    s.post(0, 0, .15)


def build():
    s = Land('moor', 256, 129, ('meadow', 'path', 'grass', 'mud'), 1894, 0, -40)
    s.meta.update(bounds=[-70, -125, 70, 14], season='summer', grass=1, grassH=1.0, hills=40, gtint=[1.0, .92, .85], neglect=.5, sun=[34, 125])
    s.clear = []; r = s.rng
    P = spline(ROUTE, 6); dP = pdist(s.X, s.Z, P)
    B1, B2 = spline(BURN1, 6), spline(BURN2, 6)
    d1, d2 = pdist(s.X, s.Z, B1), pdist(s.X, s.Z, B2)

    def shape(x, z):
        h = .35 + (fbm(x, z, .025, 4, 11) - .5) * 5 + (fbm(x, z, .09, 2, 5) - .5) * .9
        h = h + 1.6 * np.exp(-((x - KNOLL[0]) ** 2 + (z - KNOLL[1]) ** 2) / 90)
        h = h + 4 * sstep(-110, -170, z) + 3 * sstep(30, 90, z) + 3 * sstep(85, 130, abs(x))
        return h
    s.shape(shape)
    H = np.maximum(s.Hm, WY + .45 + (s.Hm - WY) * .3)
    # gentle going along the path
    B = H.copy()
    for _ in range(10): B[1:-1, 1:-1] = (B[:-2, 1:-1] + B[2:, 1:-1] + B[1:-1, :-2] + B[1:-1, 2:] + B[1:-1, 1:-1]) / 5
    k = 1 - sstep(3, 12, dP); H = H * (1 - k) + B * k
    H = np.maximum(H, WY + .5)
    # banks come down to the water
    for d, w in ((d1, 1.4), (d2, 1.8)):
        t = sstep(w * .5, w + 7, d); H = np.minimum(H, WY + .5 + t * 8)
        t = sstep(w * .4, w + 1.6, d); H = (WY - .45) * (1 - t) + H * t
    for x, z, rx, rz in LOCHANS:
        if x > 50 and z > 0: continue
        wx, wz = s.X + (fbm(s.X, s.Z, .08, 3, int(x) & 255) - .5) * rx * 1.6, s.Z + (fbm(s.X, s.Z, .08, 3, int(z) & 255) - .5) * rz * 2.2
        d = np.hypot((wx - x) / rx, (wz - z) / rz) + (fbm(s.X, s.Z, .25, 2, 3) - .5) * .5
        H = np.minimum(H, WY + .5 + sstep(1, 2.2, d) * 8)
        t = sstep(.6, 1.15, d); H = np.minimum(H, (WY - .8) * (1 - t) + H * t)
    # the bog
    db = np.hypot((s.X - BOG[0]) / 7, (s.Z - BOG[1]) / 5) + (fbm(s.X, s.Z, .3, 2, 8) - .5) * .8
    t = sstep(.5, 1.4, db); H = (WY + .12) * (1 - t) + H * t
    # level ground at the bridge
    dbr = np.hypot(np.maximum(abs(s.X - BRIDGE[0]) - 5, 0), np.maximum(abs(s.Z - BRIDGE[1]) - 8, 0))
    t = 1 - sstep(0, 8, dbr); bank = sstep(.3, 2.2, d2)
    H = H * (1 - t) + ((WY - .5) * (1 - bank) + (DECK - .3) * bank) * t
    # the railway on its embankment
    t = 1 - sstep(4, 16, abs(s.Z - RAIL + .5)); H = H * (1 - t) + 0 * t
    s.Hm = H

    # ground cover
    n1, n2 = fbm(s.X, s.Z, .05, 4, 21), fbm(s.X, s.Z, .15, 2, 22)
    s.paint('grass', sstep(.45, .62, n1 + (n2 - .5) * .3) * .7)
    wet = 1 - sstep(WY + .05, WY + .4, s.Hm + (n2 - .5) * .3)
    s.paint('mud', wet * .9); s.paint('mud', 1 - sstep(.6, 1.2, db))
    s.paint('path', (1 - sstep(.5, 1.8, dP + (n2 - .5) * 1.6)) * .95 * sstep(-170, -120, s.Z) * (1 - sstep(-8, -6, s.Z)))
    s.paint('mud', (1 - sstep(2., 3.5, abs(s.Z - RAIL))) * .8)
    s.water.append(dict(r=[-128, -168, 128, 88], y=WY, c='#2a2014', wave=.1, flow=[.5, .1]))

    # ---- the halt
    railway(s, -500, 500, RAIL, (-70, 130))
    platform(s)
    board(s, 11.5, 1.9, PI, 2.4, .6, 2.0, 'CORROUR', '#f2f2ee', '#141414', base=TOP)
    with s.at(17, TOP, 1.0, ry=PI): hut(s)
    for x in (23,):
        s.m('metal', '#6a6e70'); s.cyl(x, TOP, 2.0, .05, 4.2, 6, .04); s.beam((x, TOP + 4.15, 2.0), (x, TOP + 4.3, 1.2), .05)
        s.m('metal', '#55585a'); s.cbox(x, TOP + 4.22, 1.1, .25, .1, .5); s.m('lamp', '#ffd8a0'); s.cbox(x, TOP + 4.2, 1.1, .2, .03, .4)
    # the blue cabinet seen behind the boys
    with s.at(21.5, TOP, 1.9, ry=PI):
        s.m('paint', '#2a8a9a'); s.cbox(0, 0, 0, .12, 1.0, .12); s.cbox(0, 1.0, 0, .45, .6, .3); s.m('matte', '#c8c8c0'); flat(s, -.15, 1.15, .15, 1.45, .155)
    s.prop('bench', 7.5, TOP, 1.7, PI, solid=False)
    # crossing boards and its warnings
    s.m('planks', '#5a5048')
    for o in (-1.1, -.4, 0, .4, 1.1): s.box(CROSS - 1.3, .14, RAIL + o - .18, CROSS + 1.3, .29, RAIL + o + .18, skip='d')
    s.floor(CROSS - 1.3, RAIL - 1.4, CROSS + 1.3, RAIL + 1.4, .29)
    stopsign(s, CROSS - 2.2, -.6, PI / 2 + .3); stopsign(s, CROSS - 2.4, -6.6, PI - .3)
    wirefence(s, [(-60, -8), (CROSS - 3, -8)]); wirefence(s, [(CROSS + 4, -8), (-12, -8.5)]); wirefence(s, [(14, -8.5), (50, -8)])
    wirefence(s, [(-60, 10), (-10, 10)]); wirefence(s, [(16, 10), (50, 10)])
    # lineside cabinet and a stack of sleepers
    s.m('metal', '#7a807c'); s.cbox(-36, -.1, 1.5, 1.2, 1.6, .6)
    s.m('blackwood', '#4a4038')
    for i in range(6): s.box(36 + (i % 3) * .3, (i // 3) * .14, -9, 36.26 + (i % 3) * .3, (i // 3) * .14 + .13, -6.5, bev=-1)
    # the trees that shelter the halt
    for x, z, k, sc in ((9, 16, 'birch', .8), (13, 19, 'rowan', 1.2), (11, 24, 'birch', .95), (17, 15, 'birch', .7), (24, 20, 'ash', .7), (30, 16, 'birch', .9), (-24, 26, 'rowan', 1.1), (-30, 30, 'birch', .9)):
        s.tree(k, x, z, sc)
    for i in range(14): s.tree(r.choice(['bush', 'fern', 'bramble']), r.uniform(6, 32), r.uniform(12, 24), r.uniform(.5, .9))

    # ---- along the path
    with s.on(-23.2, -15, -1.9): fingerpost(s)
    A(s, 'sign', -24.6, -14.6, -23.2, -15)
    with s.on(KNOLL[0] - 3.5, KNOLL[1] - 1): cairn(s, 3, 1.2)
    s.post(KNOLL[0] - 3.5, KNOLL[1] - 1, .5, 1)
    A(s, 'vista', KNOLL[0], KNOLL[1], ry=PI - .3)
    # stepping stones over the first burn
    i1 = int(np.argmin(pdist(P[:, 0], P[:, 1], B1))); fx, fz = P[i1]
    _, fa = along(P, i1, 0); ux, uz = math.sin(fa), math.cos(fa)
    for i in range(-4, 5):
        x, z = fx + ux * i * .75 + r.uniform(-.1, .1), fz + uz * i * .75
        granite(s, x, WY - .12, z, .42, 40 + i, .55, 10, False)
    with s.at(fx, 0, fz, ry=fa): s.floor(-.6, -3.4, .6, 3.4, WY + .1)
    A(s, 'ford', fx - ux * 4.5, fz - uz * 4.5, ry=fa)
    for i in range(40):
        j = r.randrange(len(B1)); x, z = B1[j]
        if abs(x - fx) < 3 or abs(x) > 70: continue
        z += r.uniform(-2, 2); granite(s, x, WY - .1, z, r.uniform(.2, .6), 100 + i, .6, 8)
    # duckboards, half sunk, across the bog
    base = tintfor('planks', '#6e685e'); s.m('planks')
    for j in range(len(P) - 1):
        x, z = P[j]
        if math.hypot((x - BOG[0]) / 7, (z - BOG[1]) / 5) < 1.1:
            _, a = along(P, j, 0); y = s.h(x, z)
            with s.at(x, y, z, ry=a + r.uniform(-.1, .1)):
                for o in (-.4, 0, .4):
                    if r.random() < .8: s.tint = base * r.uniform(.7, 1.1); s.box(-.6, -.03, o - .12, .6, .05, o + .12, skip='d', bev=-1)
    A(s, 'bog', BOG[0], BOG[1], ry=2.8)
    # the bridge
    with s.at(BRIDGE[0], 0, BRIDGE[1]): footbridge(s)
    bx0, bz0 = BRIDGE
    A(s, 'halt', bx0, bz0 + 5.5, ry=N); A(s, 'bridge', bx0, bz0, ry=N, y=DECK)
    A(s, 'seat', bx0 - 1.45, bz0 + 3.3, ry=W_, y=DECK); A(s, 'b0', bx0 - .3, bz0 + 1.4, ry=W_ - .5, y=DECK); A(s, 'b1', bx0 + .6, bz0 + 2.8, ry=W_ + .2, y=DECK)
    A(s, 'south', bx0, bz0 + 4, ry=S_, y=DECK); A(s, 'north', bx0, bz0 - 4, ry=N, y=DECK)
    A(s, 'speech', bx0 - 1, bz0 - 17, bx0, bz0)
    s.meta['nograss'].append([bx0 - 1.7, bz0 - 4, bx0 + 1.7, bz0 + 4]); s.meta['nograss'].append([bx0 - 3.5, bz0 + 2, bx0 - 1.6, bz0 + 5])
    for i in range(50):
        j = r.randrange(len(B2)); x, z = B2[j]
        if abs(x - bx0) < 4 or abs(x) > 80: continue
        granite(s, x, WY - .1, z + r.uniform(-2.6, 2.6), r.uniform(.25, .8), 200 + i, .6, 8)
            
    # erratics scattered over the moor
    def off(x, z, d=4): return float(pdist(x, z, P[::2])) > d and abs(z - RAIL) > 8 and s.h(x, z) > WY + .2 and math.hypot(x - bx0, z - bz0) > 9
    n = 0
    while n < 70:
        x, z = r.uniform(-100, 100), r.uniform(-150, 70)
        if not off(x, z, 5): continue
        R = r.uniform(.3, 1.3) if n % 6 else r.uniform(1.6, 2.6)
        granite(s, x, s.h(x, z) + R * .1, z, R, 300 + n, r.uniform(.5, .8), 12 if R > 1 else 8)
        if R > .9: s.post(x, z, R * .8, R * .7)
        n += 1
    for x, z, R in ((-23, -30, .9), (-13.5, -26, .6), (13, -77, .8), (-3, -92, 1.0), (14, -93, 1.4), (-31, -12, .7)):
        granite(s, x, s.h(x, z) + .1, z, R, int(x * 7 + z), .6, 14)

    # rushes in the wet ground, bracken on the drier knolls, cotton grass in the bog
    def near_path(lo, hi):
        j = r.randrange(len(P) - 20); (x, z), _ = along(P, j, r.choice((-1, 1)) * r.uniform(lo, hi)); return float(x), float(z)
    for i in range(260):
        x, z = near_path(2.2, 22)
        if abs(z - RAIL) < 6 or math.hypot(x - bx0, z - bz0) < 8: continue
        y = s.h(x, z)
        if y < WY + .7: s.tree('reeds', x, z, r.uniform(.25, .42))
        elif s.layer_at(x, z, 'grass') > .4: s.tree('fern', x, z, r.uniform(.4, .7))
    for B_ in (B1, B2):
        for i in range(120):
            (x, z), _ = along(B_, r.randrange(len(B_)), r.choice((-1, 1)) * r.uniform(2, 4.5))
            if abs(x) < 110 and off(x, z, 3) or (abs(x) < 110 and WY - .1 < s.h(x, z) < WY + .2 and float(pdist(x, z, P[::3])) > 4): s.tree('reeds', float(x), float(z), r.uniform(.25, .45))
    for i in range(50):
        a, d = r.uniform(0, 6.3), r.uniform(1.0, 1.8); x, z = BOG[0] + math.cos(a) * 7 * d, BOG[1] + math.sin(a) * 5 * d
        if float(pdist(x, z, P[::2])) > 1.5: s.tree('flowers', x, z, r.uniform(.3, .45), col=[.6, .6, .56])
    for i in range(40):
        x, z = near_path(3, 20)
        if off(x, z, 3): s.tree('flowers', x, z, r.uniform(.3, .45), col=r.choice([[.6, .6, .56], [.45, .25, .45], [.6, .5, .15]]))
    for x, z in ((48, -28), (-75, -20), (70, 20)): s.tree(r.choice(['rowan', 'birch']), x, z, r.uniform(.5, .8))
    # a far plantation of spruce
    for i in range(60):
        x, z = r.uniform(90, 125), r.uniform(50, 85); s.tree('fir', x, z, r.uniform(.7, 1.1), solid=False)

    # ---- anchors
    A(s, 'start', 0, 0, ry=N, y=TOP)
    for i in range(4): A(s, f't{i}', -1.35 + i * .9, -.6, ry=N, y=TOP)
    A(s, 'ramp', X0 + 1, .2, ry=W_, y=TOP); A(s, 'cross', CROSS, 0, ry=N); A(s, 'over', CROSS, -9, ry=N)
    A(s, 'far', 12, -111, ry=N)
    A(s, 'door', 0, -1, ry=N, y=TOP); A(s, 'mid', -.6, 0, ry=E, y=TOP); A(s, 'mid2', .6, 0, ry=W_, y=TOP)
    for i in range(6):
        a = i / 6 * 2 * PI; A(s, f's{i}', math.sin(a) * 1.4, math.cos(a) * 1.4, ry=math.atan2(-math.sin(a), -math.cos(a)), y=TOP)
    s.paths['walk'] = [[round(float(a), 1), round(float(b), 1)] for a, b in P[::3] if b > -125]
    s.paths['burn1'] = [[round(float(a), 1), round(float(b), 1)] for a, b in B1[::3]]
    s.paths['burn2'] = [[round(float(a), 1), round(float(b), 1)] for a, b in B2[::3]]
    return planned(s)
