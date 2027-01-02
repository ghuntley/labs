"""Smaller Spaceball craft: the desert cruiser, an escape pod and an escort fighter."""
from shape import *
from hullkit import octo, sec, on, armour

SAND = paint('#b3a78e', .62, wear=.6, grime=.55, tile=1.5)
SAND2 = paint('#a69a80', .66, wear=.6, grime=.6, tile=1.5)
SAND3 = paint('#8c826c', .7, wear=.6, grime=.7, tile=1.5)
DK = dark('#1c1a18')
CHR = chrome('#c8c8c4', .25)
SEAT = Mat('leather', '#4e3e32', .55, wear=.2, grime=.3, tile=.5)
TREAD = Mat('tread', '#6a665e', .6, .5, wear=.4, grime=.7, tile=.6)


def solid(m, mt, pts, b=.02, **k):
    g = g_solid(pts)
    return m.add(g_bevel(g, b, 1) if m.hi and b else g, mt, **k)


def sym(pts):
    """Mirror (half width, y, z) points across x."""
    return [(s * w, y, z) for s in (-1, 1) for (w, y, z) in pts]


def dusty(y0, y1, col='#c8a878', k=.45):
    """Sand caked up the lower bodywork."""
    c = rgb(col)
    def f(P, N, C):
        t = np.clip((y1 - P[:, 1]) / (y1 - y0), 0, 1)[:, None] * k
        C = C.copy(); C[:, :3] = C[:, :3] * (1 - t) + np.minimum(C[:, :3] * 1.05, c) * t; return C
    return f


def bucket(m, p, w=.55, back=.6, mt=SEAT, floor=None):
    x, y, z = p
    with m.at(p):
        if floor is not None: m.box(DK, (0, (floor - y) / 2 - .05, 0), (w * .6, y - floor - .1, .36))
        cushion(m, mt, (0, -.065, .06), (w, .13, .52), .05)
        cushion(m, mt, (0, back / 2 - .06, -.3 - back * .08), (w, back, .12), .05, (-10, 0, 0))
        if m.hi:
            for i in range(3):
                t = .12 + i * back * .28
                m.box(mt.k(1.25), (0, t, -.235 - back * .08 - (t - back / 2 + .06) * .176), (w * .68, back * .22, .05), .015, (-10, 0, 0))
            for s in (-1, 1): m.box(mt.k(.85), (s * w * .46, .0, .06), (.08, .12, .46), .025)


def hatchplate(m, mt, w, h, t=.015, bolts=True):
    """Access panel in local XY facing +Z."""
    m.box(mt, (0, 0, t / 2 + .001), (w, h, t), .006, skip='-z')
    if bolts and m.hi:
        for sx in (-1, 1):
            for sy in (-1, 1): m.add(g_sphere(.012, 6, 2, True), mt.k(.8), T(sx * (w / 2 - .035), sy * (h / 2 - .035), t) @ RX(90))


# ------------------------------------------------------------------ cruiser
def cruiser(m):
    """An open-topped hover staff car in desert drab. Each seat mark is the top of its cushion."""
    m.minfeat = .1
    drv, st, bk = (.52, .95, .45), (-.52, .95, .45), (0, 1.2, -.95)
    FL = .5
    m.shade = dusty(.2, .9)
    # belly pan and skirt
    solid(m, SAND2, sym(((1.0, .2, 2.75), (1.05, .2, -2.45), (1.18, .38, 2.9), (1.2, .38, -2.6), (1.18, FL, 2.9), (1.2, FL, -2.6))))
    m.box(DK, (0, .19, .1), (1.8, .04, 4.9))
    m.box(TREAD, (0, FL + .005, -.3), (2.2, .02, 2.9), skip='-y')
    # long sloping nose
    solid(m, SAND, sym(((1.12, FL, 2.75), (1.14, FL, 1.15), (1.06, 1.02, 2.7), (1.1, 1.3, 1.15), (1.1, 1.3, 1.3))))
    solid(m, SAND2, sym(((.62, .95, 2.8), (.62, 1.2, 1.2), (.55, 1.1, 2.72), (.55, 1.38, 1.25), (.5, 1.36, 1.5))), .03)
    with on(m, (0, 1.25, 2.1), (0, 1, .21)):
        with m.at((0, 0, 0), (-90, 0, 0)): louvers(m, SAND3, SAND3.k(.5), .6, .5, 6, .03)
        m.box(SAND3, (0, .01, -.5), (.9, .03, .05))
    # prow block and grille
    m.box(SAND2, (0, .62, 2.85), (1.3, .42, .3), .03)
    m.box(SAND3, (0, .5, 3.02), (.9, .22, .12), .02)
    with m.at((0, .72, 3.0)): louvers(m, SAND3, DK, .7, .14, 3, .03)
    # tail block
    solid(m, SAND, sym(((1.16, FL, -1.65), (1.16, FL, -2.55), (1.12, 1.36, -1.65), (1.1, 1.36, -2.3), (1.1, 1.12, -2.55))))
    for s in m.mirror():
        # cabin side
        m.ext(SAND, [(1.2, FL - .02), (1.2, 1.3), (-1.7, 1.36), (-1.7, FL - .02)], .1, (1.08, 0, 0), plane='zy', b=.015)
        m.box(SAND3, (1.075, .9, -.25), (.02, .75, 2.8))
        m.box(CHR, (1.13, 1.34, -.25), (.13, .03, 2.9), .01, rot=(1.2, 0, 0))
        m.box(SAND2, (1.21, .44, .0), (.08, .08, 2.5), .015)
        # two car doors, borrowed straight off a saloon
        for z0, z1 in ((1.08, -.02), (-.14, -1.3)):
            door = [(z0, 1.26), (z0, .85), (z0 - .28, .52), (z1, .52), (z1, 1.29)]
            m.ext(SAND.k(1.04), door, .012, (1.18, 0, 0), plane='zy', b=.004)
            seam(m, DK, [(1.183, y, z) for z, y in door + door[:1]], .008)
            m.box(SAND3, (1.195, 1.14, z1 + .2), (.02, .06, .24), .008)
            m.box(CHR, (1.215, 1.14, z1 + .2), (.035, .03, .2), .01)
            seam(m, DK, [(1.194, .72, z0 - .25), (1.194, .72, z1 + .1)], .005)
        # forward slab fender
        solid(m, SAND2, [(1.05, .22, 2.95), (1.4, .26, 2.85), (1.4, .82, 2.8), (1.28, .94, 2.75), (1.05, 1.0, 2.8),
                         (1.05, .22, 1.25), (1.4, .26, 1.3), (1.4, 1.0, 1.3), (1.28, 1.14, 1.3), (1.05, 1.26, 1.2), (1.1, 1.3, 1.35)])
        with m.at((1.4, .62, 2.25), (0, 90, 0)): hatchplate(m, SAND, .55, .36)
        with m.at((1.4, .66, 1.68), (0, 90, 0)): hatchplate(m, SAND, .26, .44)
        for i in range(5): m.box(SAND3, (1.22, .4 + i * .09, 2.9), (.3, .04, .08), rot=(0, 0, 0))
        # aft slab fender
        solid(m, SAND2, [(1.1, .22, -1.2), (1.42, .26, -1.25), (1.42, .95, -1.65), (1.3, 1.08, -1.75), (1.1, 1.15, -1.75),
                         (1.1, .22, -2.6), (1.42, .26, -2.6), (1.42, .92, -2.55), (1.3, 1.04, -2.5), (1.1, 1.12, -2.5)])
        with m.at((1.42, .6, -2.2), (0, 90, 0)): hatchplate(m, SAND, .55, .4)
        with m.at((1.42, .6, -1.72), (0, 90, 0)): hatchplate(m, SAND, .22, .4)
        for i in range(2): m.box(SAND3, (1.15, 1.2 + i * .07, -2.0), (.05, .03, .5))
        # exposed engine plumbing at the stern
        for i in range(3):
            y = .42 + i * .17
            m.pipe(SAND3, [(1.3, y, -2.55), (1.3, y, -2.85 - i * .03), (1.3, y, -3.0 + i * .06)], .045)
            m.cyl(SAND2, (1.3, y, -2.95 + i * .06), .065, .08, 10, axis='-z')
        m.pipe(SAND3, [(1.2, .95, -2.55), (1.1, 1.15, -2.7), (.8, 1.2, -2.75)], .035)
        for i in range(3): m.rod(DK, (1.1 + i * .05, .3, -2.55), (1.1 + i * .05, .3, -2.95), .02, n=5)
        # headlamp
        m.cyl(SAND3, (.85, .85, 2.7), .13, .14, 14, axis='z', b=.02)
        m.cyl(glow('#fff0d0', 2.5, chan=3), (.85, .85, 2.83), .1, .02, 14, axis='z')
        m.lamp((.85, .85, 2.9), '#fff0d0', .22, 3, (0, 0, 1), k=.3)
        m.box(glow('#ff3020', 2.2, chan=3), (1.26, .8, -2.6), (.2, .07, .04))
        # hover pads
        for z in (2.0, -1.9):
            m.cyl(DK, (.75, .14, z), .32, .08, 14); m.add(g_disc(.26, 14), glow('#ffc890', 2, chan=1), T(.75, .135, z) @ RX(180))
        # mirror
        m.rod(CHR, (1.15, 1.3, 1.05), (1.32, 1.38, 1.08), .012, n=5); m.cyl(CHR, (1.34, 1.4, 1.1), .06, .03, 12, axis='-z')
        with on(m, (.85, 1.17, 2.0), (.1, 1, .2)): armour(m, SAND2, .3, .9, .03)
        # bonnet rail
        m.rod(CHR, (.75, 1.27, 1.5), (.75, 1.08, 2.5), .018, n=6)
        # rear thrusters
        m.box(SAND3, (.62, .78, -2.7), (.62, .5, .35), .03)
        for i in range(2): nozzle(m, (.48 + i * .28, .78, -2.98), .115, .14, steel('#6a6660'), '#ffb070', 1, .45, 5, 12)
    for s in (-1, 1):
        m.decal('num', (s * 1.195, .95, .62), .5, .3, (s, 0, 0))
        m.decal('crest', (s * 1.195, .95, -.72), .34, .34, (s, 0, 0))
    # engine cluster at the stern
    m.cyl(SAND3, (0, .8, -2.5), .3, .4, 16, axis='-z', b=.04)
    m.ball(SAND2, (0, 1.15, -2.68), .2, n=14)
    m.cyl(SAND2, (-.35, 1.12, -2.62), .1, .7, 10, axis='x', b=.02)
    for s in (-1, 1):
        m.pipe(SAND3, [(s * .15, 1.2, -2.7), (s * .4, 1.1, -2.85), (s * .4, .95, -2.8)], .03)
        m.cyl(DK, (s * .2, .55, -2.9), .07, .06, 10, axis='-z')
    m.decal('plate', (0, .8, -2.905), .4, .2, (0, 0, -1))
    # a low lip where a windscreen would be
    m.box(SAND3, (0, 1.33, 1.16), (2.2, .04, .08), .01)
    # dashboard and wheel
    m.box(DK, (0, 1.2, 1.1), (2.14, .24, .14), .02)
    m.box(SAND3, (0, .8, 1.12), (2.14, .6, .06))
    for i in range(5):
        m.cyl(CHR, (-.75 + i * .16, 1.2, 1.04), .05, .02, 10, axis='-z'); m.cyl(glow(['#ffb040', '#ff4020', '#60e080'][i % 3], 1.6, chan=3), (-.75 + i * .16, 1.2, 1.025), .035, .01, 10, axis='-z')
    with m.at((drv[0], drv[1] + .41, drv[2] + .4), (-22, 180, 0)):
        m.torus(DK, (0, 0, 0), .18, .02, 20, 6, axis='z'); m.box(CHR, (0, 0, 0), (.36, .03, .02)); m.cyl(CHR, (0, 0, -.02), .05, .05, 10, axis='z')
        m.cyl(DK, (0, 0, -.4), .03, .4, 8, axis='z')
    bucket(m, drv, floor=FL); bucket(m, st, floor=FL)
    m.box(DK, (0, .72, .5), (.3, .44, .9), .02); m.rod(CHR, (0, .94, .6), (0, 1.14, .65), .012, n=5); m.ball(paint('#a02020'), (0, 1.15, .65), .035, n=8)
    # the commander's raised throne
    m.box(SAND3, (0, (FL + bk[1] - .12) / 2, -1.15), (1.0, bk[1] - .12 - FL, .8), .02)
    m.box(TREAD, (0, bk[1] - .42, -.6), (.7, .05, .4), .01)
    bucket(m, bk, .72, .62, Mat('leather', '#3a1e1c', .45, wear=.2, tile=.5))
    for s in (-1, 1):
        cushion(m, SEAT, (s * .43, bk[1] + .2, -.95), (.1, .07, .45), .03); m.box(CHR, (s * .43, bk[1] + .02, -.8), (.04, .3, .04))
        # lockers either side
        m.box(SAND3, (s * .8, .72, -1.25), (.5, .44, .7), .02); m.box(CHR, (s * .8, .95, -1.25), (.15, .03, .04))
    # stowage on the tail deck
    with m.at((0, 1.36, -2.0)):
        for s in (-1, 1):
            m.box(paint('#6e6a50', .7, wear=.6), (s * .85, .17, 0), (.16, .34, .3), .02); m.box(DK, (s * .85, .36, 0), (.03, .04, .16))
        m.cyl(cloth('#8a7a5a'), (-.55, .11, -.1), .11, 1.1, 10, axis='x', b=.03)
        for x in (-.3, .3): m.torus(SEAT, (x, .11, -.1), .115, .015, 10, 4, axis='x')
    m.shade = None
    m.rod(DK, (-1.05, 1.3, -2.3), (-1.1, 2.7, -2.55), .012, .005, 4)
    with m.part('flag', (-1.1, 2.6, -2.53), solo=True):
        m.add(g_poly([(-1.1, 2.68, -2.55), (-1.095, 2.46, -2.51), (-1.1, 2.56, -3.0)], (1, 0, 0)).two(), cloth('#8a1a1a'))
    m.mark('driver', drv); m.mark('seat', st); m.mark('back', bk)
    m.mark('nose', (0, .7, 3.08)); m.mark('tail', (0, .8, -3.0)); m.mark('jetL', (.62, .78, -3.0)); m.mark('jetR', (-.62, .78, -3.0)); m.mark('door', (1.7, 0, .5))


# ------------------------------------------------------------------ pod
G1 = Mat('hull', '#9a9da2', .55, .15, wear=.5, grime=.6, tile=4)
G2 = paint('#8e9196', .55, wear=.6, grime=.6)
G3 = paint('#64676c', .6, wear=.6, grime=.6)
GRB = Mat('greeble', '#7c7f84', .6, .2, wear=.4, grime=.7, tile=1.5)
ORANGE = paint('#a8602a', .55, wear=.6, grime=.6)
GUN = steel('#55585c', .45)


def pod(m):
    """A one-person escape capsule with a real cabin behind its side hatch."""
    m.minfeat = .08
    R_ = 1.12; n = 28 if m.hi else 12
    prof = [(0, -1.55), (.75, -1.55), (1.02, -1.3), (R_, -.75), (R_, .75), (1.0, 1.25), (.72, 1.68), (.4, 1.92), (0, 2.0)]
    body = g_lathe(prof, n, sharp=35).xf(RX(90))
    out = rrect(1.12, 1.5, .4, 4 if m.hi else 2); inn = rrect(.94, 1.32, .32, 4 if m.hi else 2)
    cut = g_extrude(inn, 1.5).xf(X((.2, 0, 0), (0, 90, 0)) @ PL['xy'])
    cav = g_cyl(.98, 1.7, 16).xf(T(0, 0, -.85) @ RX(90))
    shellg = g_bool(g_bool(body, cut), cav)
    m.add(shellg, G1)
    # cabin
    m.add(g_cyl(.97, 1.68, 16, caps=False).flip(), paint('#70747a', .6, wear=.2), T(0, 0, -.84) @ RX(90))
    m.add(g_disc(.97, 16), paint('#60646a', .6), T(0, 0, -.83) @ RX(90)); m.add(g_disc(.97, 16), paint('#60646a', .6), T(0, 0, .83) @ RX(-90))
    m.box(TREAD, (0, -.68, 0), (1.4, .04, 1.66))
    with m.at((-.45, -.3, 0), (0, 90, 0)): bucket(m, (0, 0, 0), .6, .8, Mat('leather', '#8a2a20', .5, tile=.5), -.38)
    m.box(glow('#ffe8d0', 1.5, chan=4), (0, .93, 0), (.4, .04, 1.0))
    for i in range(6): m.box(glow(['#ffb040', '#ff4020', '#60e080'][i % 3], 2, chan=4), (-.4 + i * .16, .1, .81), (.1, .06, .03))
    for z, r in ((-1.28, 1.03), (-.75, R_), (.75, R_)): m.torus(G3, (0, 0, z), r, .045, n, 6, axis='z')
    m.lathe(ORANGE, [(1.115, .82), (1.085, .94)], (0, 0, 0), n, axis='z')
    # nose window
    m.lathe(G3, [(.64, 1.74), (.62, 1.83), (.52, 1.9)], (0, 0, 0), 20, axis='z'); m.lathe(glass('#101820'), [(.52, 1.89), (.3, 1.99), (0, 2.03)], (0, 0, 0), 20, axis='z')
    # hatch collar
    with m.at((1.0, 0, 0), (0, 90, 0)):
        m.ext(G3, out, .42, (0, 0, -.3), plane='xy', holes=[inn], b=.02)
        with m.part('door', (-.5, 0, .14), solo=True):
            m.ext(G2, rrect(.98, 1.36, .34, 4 if m.hi else 2), .08, (0, 0, .1), plane='xy', b=.02)
            m.cyl(CHR, (0, .3, .18), .18, .03, 16, axis='z'); m.cyl(glass('#101820'), (0, .3, .2), .14, .02, 16, axis='z')
            m.torus(ORANGE, (0, -.15, .22), .13, .02, 12, 4, axis='z'); m.box(ORANGE, (0, -.15, .21), (.26, .03, .02)); m.box(ORANGE, (0, -.15, .21), (.03, .26, .02))
            m.decal('haz', (0, -.45, .185), .56, .09)
            for y in (-.35, .35): m.cyl(GUN, (-.5, y - .08, .14), .035, .16, 8)
    # number board on the far flank
    with m.at((-1.1, 0, 0), (0, -90, 0)):
        m.box(G2, (0, 0, -.02), (1.1, .7, .12), .02); m.decal('num', (0, 0, .045), 1.0, .6)
    # fins, thrusters, kit
    for i in range(4):
        with m.at((0, 0, 0), (0, 0, 45 + i * 90)):
            m.ext(G2, [(-1.5, .9), (-.7, 1.08), (-1.3, 1.45), (-1.75, 1.45)], .06, plane='zy', mid=True, b=.015)
            m.cyl(G3, (0, 1.16, -1.0), .1, .45, 8, axis='z', b=.02); m.ball(glow('#ff3020' if i % 2 else '#40ff80', 3, kind='blink'), (0, 1.46, -1.6), .05, n=6)
            m.cyl(G3, (0, 1.1, 1.0), .07, .3, 8, axis='z')
    for i in (1, 3):
        with m.at((0, 0, 0), (0, 0, i * 90)):
            with m.at((0, 1.07, -1.02), (-8, 0, 0)): greebles(m, [G2, G3], .8, .45, 14, .12, i, smin=.07)
            with m.at((0, 1.06, 0)): armour(m, GRB, .8, 1.2, .09)
            m.pipe(GUN, [(.5, .98, -.7), (.52, 1.04, -.5), (.52, 1.04, .5), (.5, .98, .7)], .035)
    nozzle(m, (0, 0, -1.95), .48, .45, GUN, '#ffb060', 1, .55, 5, 20)
    for i in range(3):
        a = i * TAU / 3 + .5; nozzle(m, (math.cos(a) * .72, math.sin(a) * .72, -1.7), .12, .25, GUN, '#ffb060', 1, .35, 4, 10)
    m.rod(G3, (0, 1.0, 1.1), (0, 1.5, .95), .015, n=4); m.lamp((0, 1.5, .95), '#ff4020', .25, 3, blink=1.2)
    m.mark('door', (1.25, 0, 0)); m.mark('nose', (0, 0, 2.03)); m.mark('tail', (0, 0, -1.95)); m.mark('engine', (0, 0, -1.95))


# ------------------------------------------------------------------ fighter
def fighter(m):
    """A Spaceball escort: a blunt arrowhead with a heavy jaw, in the family style of Spaceball One."""
    m.minfeat = .14
    def S_(z, w, top, bot, mid=0., e=.08):
        return [(0, top, z), (w * .5, lerp(mid, top, .7), z), (w, mid + e, z), (w, mid - e, z), (w * .6, bot, z), (-w * .6, bot, z), (-w, mid - e, z), (-w, mid + e, z), (-w * .5, lerp(mid, top, .7), z)]
    hull = Mat('hull', '#94979c', .55, .15, wear=.5, grime=.7, tile=7)
    hull2 = Mat('hull', '#7c7f84', .6, .15, wear=.5, grime=.7, tile=5)
    REDP = paint('#8a2418', .5, wear=.7, grime=.6)
    m.loft(hull, [S_(4.5, .3, .08, -.15), S_(3.3, .85, .4, -.38), S_(1.2, 1.3, .8, -.58), S_(-1.5, 1.45, .9, -.62), S_(-3.7, 1.25, .75, -.58), S_(-4.1, 1.05, .6, -.48)], flat=True)
    # lower jaw, split like the flagship's
    for s in (-1, 1):
        solid(m, hull2, [(s * x, y, z) for x, y, z in ((.12, -.3, 3.9), (.4, -.3, 3.7), (.12, -.5, 3.8), (.35, -.5, 3.6), (.1, -.35, 1.8), (.85, -.4, 1.8), (.1, -.85, 1.8), (.6, -.85, 1.8),
                                                       (.1, -.5, -3.2), (.85, -.5, -3.2), (.1, -.85, -3.0), (.6, -.85, -3.0))], .03)
        m.rod(GUN, (s * .26, -.4, 3.7), (s * .26, -.4, 4.6), .06, n=8); m.cyl(G3, (s * .26, -.4, 4.3), .09, .2, 8, axis='z')
    m.box(DK, (0, -.6, 1.0), (.25, .3, 5.0))
    # cockpit
    m.loft(glass('#0c1218'), [S_(2.5, .2, .65, .4, .55, .03), S_(1.5, .58, 1.25, .5, .8, .03), S_(.3, .62, 1.35, .6, .9, .03), S_(-.5, .5, 1.05, .6, .9, .03)], flat=True)
    for z, w, t, mid in ((1.5, .59, 1.26, .8), (.3, .63, 1.36, .9)):
        m.tube(G3, [(-w, mid, z), (-w * .5, lerp(mid, t, .7) + .01, z), (0, t + .01, z), (w * .5, lerp(mid, t, .7) + .01, z), (w, mid, z)], .04, 5)
    m.tube(G3, [(0, .66, 2.5), (0, 1.27, 1.5), (0, 1.37, .3), (0, 1.07, -.5)], .035, 5)
    # spine and sensor dome
    solid(m, G2, sym(((.55, .7, -.3), (.6, .6, -3.9), (.32, 1.2, -.8), (.32, 1.1, -3.6))), .03)
    with m.at((0, 1.15, -2.0), (-2, 0, 0)): greebles(m, [G2, G3], .55, 1.8, 26, .16, 3, smin=.08)
    m.cyl(G3, (0, 1.15, -1.0), .25, .1, 12); m.ball(G2, (0, 1.25, -1.0), .22, n=12, half=True)
    m.ext(G2, [(-2.6, 1.05), (-3.8, 1.0), (-4.4, 1.95), (-3.7, 1.95)], .12, plane='zy', mid=True, b=.02)
    m.ext(REDP, [(-3.55, 1.82), (-4.32, 1.82), (-4.4, 1.95), (-3.7, 1.95)], .14, plane='zy', mid=True)
    m.lamp((0, 2.0, -4.1), '#ff3020', .4, 3, blink=1)
    for s in m.mirror():
        # swept, drooping wing
        with m.at((1.2, -.05, -.8), (0, 0, -12)):
            wing = [(-.2, 1.8), (2.6, -1.1), (2.6, -2.4), (-.2, -2.9)]
            m.ext(hull, wing, .18, plane='top', mid=True, b=.04)
            m.ext(G2, [(.2, .7), (2.0, -1.2), (2.0, -2.1), (.2, -2.4)], .06, (0, .08, 0), plane='top', b=.02)
            m.ext(REDP, [(1.55, -.72), (1.8, -.99), (1.8, -2.13), (1.55, -2.17)], .02, (0, .135, 0), plane='top')
            m.beam(G3, (0, 0, 1.62), (2.6, 0, -1.1), .12, .22, .02)
            with m.at((1.0, .14, -1.5)): greebles(m, [G2, G3], .7, 1.2, 16, .1, 7, smin=.08)
            # wingtip cannon pod
            with m.at((2.65, 0, -1.6)):
                m.lathe(G2, [(0, -1.3), (.2, -1.2), (.27, -.6), (.27, .8), (.17, 1.4), (.1, 1.5)], (0, 0, 0), 12, axis='z')
                m.torus(G3, (0, 0, .6), .27, .03, 12, 4, axis='z'); m.torus(G3, (0, 0, -.5), .27, .03, 12, 4, axis='z')
                m.cyl(GUN, (0, 0, 1.4), .07, 1.7, 8, axis='z'); m.cyl(G3, (0, 0, 2.9), .11, .3, 8, axis='z')
                if m.hi:
                    for i in range(4): m.torus(G3, (0, 0, 1.75 + i * .22), .1, .025, 10, 4, axis='z')
                m.ext(G3, [(-1.2, 0), (.5, 0), (-.6, .9), (-1.4, .9)], .07, (0, .2, 0), plane='zy', mid=True)
                m.ext(G3, [(-1.2, 0), (.3, 0), (-.8, -.7), (-1.4, -.7)], .07, (0, -.2, 0), plane='zy', mid=True)
                m.lamp((0, 1.12, -1.1), '#ff3020' if s > 0 else '#40ff80', .35, 3)
                m.mark('gunL' if s > 0 else 'gunR', (0, 0, 3.25))
        # engine nacelle
        with m.at((1.6, .05, -2.6)):
            m.loft(G2, [sec(-1.7, octo(.55, .5)), sec(-1.4, octo(.62, .56)), sec(1.2, octo(.62, .56)), sec(1.8, octo(.48, .42))], flat=True)
            with m.at((0, 0, 1.81)): louvers(m, G3, DK, .62, .5, 5, .06)
            with m.at((0, .56, -.1)): armour(m, GRB, .75, 2.2, .05)
            with m.at((0, .6, -1.0)): greebles(m, [G2, G3], .6, .5, 8, .1, 5, smin=.08)
            m.box(REDP, (0, .565, 1.1), (.8, .02, .15))
            nozzle(m, (0, 0, -2.1), .46, .5, GUN, '#6aa8ff', 1, .6, 6, 18)
            if m.hi:
                for i in range(8):
                    with m.at((0, 0, -1.85), (0, 0, i * 45)): m.box(G3, (0, .45, 0), (.05, .06, .4), rot=(-10, 0, 0))
            m.mark('jetL' if s > 0 else 'jetR', (0, 0, -2.1))
        # flank plating
        with on(m, (.95, .42, 1.5), (.75, 1, .12)):
            armour(m, G2, .55, 2.2, .05)
            with m.at((0, .05, -.3)): greebles(m, [G3, G2], .35, 1.3, 12, .08, 2, smin=.06)
        with on(m, (.5, .5, 2.9), (.4, 1, .18)): armour(m, G2, .4, 1.1, .04)
        with on(m, (.75, .82, -1.6), (.3, 1, 0)): greebles(m, [G2, G3], .3, 2.0, 12, .1, 9, smin=.07)
    m.decal('num', (.065, 1.45, -3.65), .62, .36, (1, 0, 0)); m.decal('num', (-.065, 1.45, -3.65), .62, .36, (-1, 0, 0))
    nozzle(m, (0, .05, -4.45), .42, .4, GUN, '#6aa8ff', 1, .5, 5, 16)
    m.mark('gun', (0, -.4, 4.65)); m.mark('nose', (0, 0, 4.5)); m.mark('tail', (0, 0, -4.7)); m.mark('cab', (0, 1.1, .9))


def build_cruiser(): export(cruiser, 'cruiser', ground=True, reach=.8)
def build_pod(): export(pod, 'pod', reach=.6)
def build_fighter(): export(fighter, 'fighter', reach=1.0)
