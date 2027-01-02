"""blender -b -P sets.py -- [-p] [names]   Set dressing and clue props. Origin on the floor, front +Z."""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import effigy
from effigy import reach

REG = {}
def reg(f):
    def w(m): m.ground = True; f(m)
    REG[f.__name__] = w; return f

SCREEN = glow('#50e0a0', .7); AMBER = glow('#ffa040', .8); ICE = glow('#70c8ff', .7)


def candles(m, c, n, spread, s=1):
    for i in range(n):
        a = random.uniform(0, TAU); r = random.uniform(0, spread); h = random.uniform(.1, .35) * s; x, z = c[0] + math.cos(a) * r, c[2] + math.sin(a) * r
        m.cyl((x, c[1], z), (x, c[1] + h, z), .03 * s, .028 * s, WAX, 6)
        m.ball((x, c[1] + h + .04 * s, z), (.015 * s, .035 * s, .015 * s), glow('#ffb050', 1), 5, 3)


def weather(mat, f=2.0, k=.18, low=.25):
    return lambda p, n: shade(mat, 1 + k * noise.noise(Vector(p) * f) - low * sm(1.0, 0, p[1]))


def fluted(y, r, n=16, d=.07, top=None):
    out = []
    for i in range(n * 2):
        a = i / (n * 2) * TAU; rr = r * (1 - (d if i % 2 else 0))
        out.append((math.cos(a) * rr, y if top is None else top(a), math.sin(a) * rr))
    return out



@reg
def pillar(m):
    """Clustered gothic pier, 8 m."""
    W_ = weather(STONE, 1.5, .12, .3)
    m.box((0, .25, 0), (1.7, .5, 1.7), STONE, b=.06)
    m.lathe([(.88, .5), (.88, .7), (.8, .76), (.84, .84), (.72, 1.0)], STONE, 8, a0=22.5, flat=True)
    m.cyl((0, 1, 0), (0, 7.2, 0), .5, .5, W_, 12)
    for i in range(8):
        a = i / 8 * TAU; x, z, r = math.cos(a) * .52, math.sin(a) * .52, .14 if i % 2 else .18
        m.lathe([(r * 1.3, .95), (r * 1.3, 1.05), (r, 1.15), (r, 6.9), (r * 1.35, 7.1), (r * 1.35, 7.2)], weather(STONEL if i % 2 else STONE, 1.5, .12), 8, c=(x, 0, z), cap=False)
    for y in (3, 5.2): m.lathe([(.6, y - .06), (.76, y), (.76, y + .1), (.6, y + .16)], STONE, 12, cap=False)
    m.lathe([(.7, 7.1), (.8, 7.3), (.95, 7.6), (1.0, 7.7), (1.0, 8)], STONE, 8, a0=22.5, flat=True)


@reg
def cryopod(m):
    F = paint('#7a848c', .45, .6)
    m.box((0, .15, 0), (1.3, .3, 1.1), IRON, b=.04)
    m.box((0, 1.4, -.4), (1.2, 2.4, .3), F, b=.05)
    # frosted canopy, darker where the sleeper lies
    def frost(p, n):
        body = math.exp(-((p[0] / .2) ** 2)) * sm(.5, .9, p[1]) * sm(2.3, 2.0, p[1]) * sm(0, .3, p[2])
        c = np.array(hexc('#8fb4c8')) * (1 - .55 * body) * (1 + .1 * noise.noise(Vector(p) * 6))
        return (*c, .3, .2, CLS['ice'], 0)
    m.lathe([(.5, .3), (.52, .5), (.52, .9), (.52, 1.4), (.52, 1.9), (.52, 2.2), (.4, 2.5), (0, 2.6)], frost, 16, sz=.8)
    m.lathe([(.56, .3), (.56, .55), (.52, .58)], F, 16, sz=.85, cap=False); m.lathe([(.52, 2.08), (.56, 2.1), (.56, 2.3), (.48, 2.36)], F, 16, sz=.85, cap=False)
    m.lathe([(.565, .5), (.565, .54)], glow('#70c8ff', .5), 16, sz=.86, cap=False)
    for s in (-1, 1): m.box((s * .56, 1.3, 0), (.1, 2, .3), F, b=.02)
    m.box((0, .42, .47), (.3, .08, .04), glow('#60ff90', .8), b=0)
    m.tube([(.3, 2.5, -.3), (.3, 3, -.4), (0, 3.3, -.5)], .06, RUBBER, 6)


@reg
def generator(m):
    """Cryogenerator core."""
    R_ = paint('#7a2018', .5, .5)
    m.lathe([(3.2, 0), (3.2, .6), (2.6, .8), (2.6, 1.2)], IRON, 16, flat=True)
    m.lathe([(2.2, 1.2), (2.4, 2), (2.4, 6), (2, 7.5), (1, 8.5), (.8, 12)], R_, 20)
    for y in (2, 3.3, 4.6, 6): m.torus((0, y, 0), 2.45, .14, COPPER, 24, 6)
    for i in range(8):
        a = i / 8 * TAU; c, s = math.cos(a), math.sin(a)
        m.tube([(c * 2.3, 5.5, s * 2.3), (c * 3.2, 5.3, s * 3.2), (c * 3.5, 4, s * 3.5), (c * 3.5, 0, s * 3.5)], .18, COPPER, 8)
        with m.at(math.cos(a + .39) * 2.42, 3.95, math.sin(a + .39) * 2.42, ry=90 - math.degrees(a + .39)): m.box((0, 0, 0), (.5, .9, .1), AMBER, b=0)
    m.torus((0, 8, 0), 1.6, .2, BRASS, 20, 6)


@reg
def casket(m):
    """Claw-footed casket holding the Pontius crystal."""
    for sx in (-1, 1):
        for sz in (-1, 1): m.tube([(sx * .5, .5, sz * .3), (sx * .65, .25, sz * .4), (sx * .6, 0, sz * .38)], [.06, .05, .03], BRONZE, 6)
    m.box((0, .7, 0), (1.3, .5, .8), IRON, b=.04); m.box((0, .97, 0), (1.36, .06, .86), GOLD, b=.01)
    for i in range(7): m.box((-.5 + i * .166, .7, .41), (.08, .3, .03), BRASS, b=0)
    m.box((0, 1.0, 0), (.5, .04, .4), RED, b=0)
    m.rock((0, 1.2, 0), (.13, .17, .13), glow('#c080ff', 1), seed=2, sub=1, amp=.3, flat=True)
    for i in range(3):
        with m.at(0, 1.2, 0, rx=i * 60, rz=i * 30): m.torus((0, 0, 0), .19, .008, GOLD, 16, 4)


@reg
def altar(m):
    m.box((0, .1, 0), (3.4, .2, 2), STONED, b=.03); m.box((0, .3, 0), (2.8, .2, 1.6), STONED, b=.03)
    m.box((0, .9, 0), (2.2, 1, 1), OBSID, b=.04); m.box((0, 1.45, 0), (2.5, .12, 1.2), STONE, b=.03)
    m.box((0, 1.0, .51), (.6, 1.0, .02), RED, b=0); m.box((0, 1.515, 0), (.6, .02, 1.22), RED, b=0)
    m.skull((0, 1.7, -.1), .3)
    for s in (-1, 1):
        candles(m, (s * .85, 1.51, 0), 6, .22)
        m.cyl((s * 1.5, .2, -.7), (s * 1.5, 3.2, -.7), .08, .05, IRON, 6); m.spike((s * 1.5, 3.2, -.7), (s * 1.5, 3.8, -.7), .1, GOLD)


@reg
def throne(m):
    G2 = M('#a8843e', .38, 1, 'metal'); D = M('#3a3430', .6, 0, 'stone'); V = cloth('#5a1010')
    for i in range(3): m.box((0, .15 + i * .3, -i * .2), (4 - i * .8, .3, 3 - i * .5), weather(STONE, 2), b=.04)
    m.box((0, 1.2, -.4), (1.4, .6, 1.05), D, b=.05); m.box((0, 1.5, -.4), (1.46, .06, 1.1), G2, b=.02)
    for i in range(5): m.prism([((i - 2) * .26 - .09, .98), ((i - 2) * .26 + .09, .98), ((i - 2) * .26 + .09, 1.3), ((i - 2) * .26, 1.42), ((i - 2) * .26 - .09, 1.3)], .04, G2, z=.13)
    m.box((0, 1.59, -.35), (1.1, .14, .9), V, b=.05, seg=2)
    arch = lambda w, h, y0: [(-w / 2, y0), (w / 2, y0)] + [(x, y + y0 + h) for x, y in reversed(m.gothic(w, w * .9))]
    m.prism(arch(1.5, 2.4, 1.2), .3, D, z=-.95, b=.04)
    m.prism(arch(1.56, 2.4, 1.2), .12, G2, z=-.98, b=.03)
    m.prism(arch(1.05, 1.7, 1.65), .08, V, z=-.79, b=.02)
    m.tube([(x, y + 3.35, -.76) for x, y in [(-.56, -1.7), *m.gothic(1.12, 1.0), (.56, -1.7)]], .035, G2, 6)
    m.skull((0, 3.75, -.74), .3, G2)
    for s in (-1, 1):
        m.box((s * .72, 1.75, -.4), (.2, .5, 1.05), D, b=.04); m.box((s * .72, 2.02, -.38), (.26, .08, 1.12), G2, b=.03); m.skull((s * .72, 2.16, .1), .22)
        m.lathe([(.14, .9), (.12, 1.3), (.09, 1.4), (.09, 4.0), (.13, 4.1), (.13, 4.2), (0, 5.0)], G2, 8, c=(s * .85, 0, -.95))
        m.lathe([(.1, .9), (.08, 3.2), (.11, 3.3), (0, 3.9)], G2, 8, c=(s * 1.15, 0, -1.0))
        m.box((s * 1.0, 2.0, -1.0), (.3, 2.2, .15), D, b=.02)
    m.aquila((0, 5.0, -.95), 1.0, G2, .1)


@reg
def candelabra(m):
    m.lathe([(.25, 0), (.2, .08), (.04, .2), (.03, 1.5), (.06, 1.55)], BRASS, 8)
    for i in range(5):
        x = (i - 2) * .18; y = 1.55 + (.1 if i == 2 else 0)
        m.tube([(0, 1.3, 0), (x * .7, 1.35, 0), (x, y, 0)], .015, BRASS, 4)
        m.cyl((x, y, 0), (x, y + .25, 0), .025, .025, WAX, 6); m.ball((x, y + .3, 0), (.015, .035, .015), glow('#ffb050', 1), 5, 3)


@reg
def candlepile(m):
    m.ao = 0; candles(m, (0, 0, 0), 14, .4, 1.3)


@reg
def brazier(m):
    for i in range(3):
        a = i / 3 * TAU; m.tube([(math.cos(a) * .45, 0, math.sin(a) * .45), (math.cos(a) * .15, .6, math.sin(a) * .15), (math.cos(a) * .35, 1, math.sin(a) * .35)], .035, IRON, 5)
    m.lathe([(.1, .85), (.45, 1.0), (.55, 1.25), (.5, 1.25), (.4, 1.1), (0, 1.1)], IRON, 12)
    m.rock((0, 1.15, 0), (.4, .12, .4), glow('#ff6010', 1), sub=2, amp=.3)


@reg
def pylon(m):
    """Cadian pylon, 40 m, smooth black stone."""
    S_ = M('#15171a', .25, .3, 'stone')
    secs = [(0, 5, 3), (4, 4.2, 2.6), (20, 2.6, 1.8), (34, 1.4, 1.1), (40, .2, .3)]
    m.loft([[(w, y, 0), (w * .5, y, d), (-w * .5, y, d), (-w, y, 0), (-w * .5, y, -d), (w * .5, y, -d)] for y, w, d in secs], S_, flat=True)
    for i in range(10):
        y = 4 + i * 3; d = 2.6 - (y - 4) / 30 * 1.5
        for s in (-1, 1): m.box((0, y, s * (d + .02)), (.25, 1.6, .1), glow('#50ff90', .8), b=0)
    for s in (-1, 1): m.loft([[(s * 5, 0, 1), (s * 9, 0, 0), (s * 5, 0, -1)], [(s * 4, 9, .3), (s * 4.6, 9, 0), (s * 4, 9, -.3)]], S_, flat=True)


@reg
def xenoarch(m):
    """Saruthi tetrascape arch: no right angles."""
    W_ = M('#b0ab96', .5, 0, 'bone')
    col = lambda p, n: shade(W_, .6 + .5 * sm(0, 7, p[1]) + .12 * noise.noise(Vector(p) * .8))
    for k, (sc, off, ph) in enumerate(((1, 0, 0), (.86, .5, 2))):
        ts = np.linspace(0, 1, 34); pts = []
        for t in ts:
            a = t * math.pi; pts.append((math.cos(a) * 5 * sc + math.sin(t * 5 + ph) * .6, math.sin(a) * 8 * sc * (1 + .15 * math.sin(t * 3 + ph)) - .3, math.sin(t * TAU + ph) * 1.5 + off * math.sin(t * 9)))
        m.tube(pts, [(.95 - .55 * math.sin(t * math.pi) + .08 * math.sin(t * 50)) * (1 if not k else .45) for t in ts], col, 12 if not k else 7, sq=.65)


@reg
def xenospire(m):
    W_ = M('#a9a48f', .5, 0, 'bone')
    rings = []
    for j in range(22):
        t = j / 21; r = 1.7 * (1 - t) ** .8 + .05
        r *= 1 + .07 * math.sin(t * 40)
        rings.append([(math.cos(a + t * 2.4) * r * (1 + .3 * math.sin(a * 3) + .08 * math.sin(a * 7)) + t * t * 2, t * 10, math.sin(a + t * 2.4) * r * (1 + .3 * math.sin(a * 3) + .08 * math.sin(a * 7))) for a in np.linspace(0, TAU, 17)[:-1]])
    m.loft(rings, lambda p, n: shade(W_, .6 + .5 * sm(0, 8, p[1]) + .1 * math.sin(p[1] * 4)), smooth=180)


@reg
def monolith(m):
    S_ = M('#8a8678', .6, 0, 'rock')
    m.crag((0, 2.6, 0), (1.7, 5.2, 1.3), weather(S_, 1, .2), seed=11, sub=3, cuts=10, amp=.07, taper=.25, floor=-.2, smooth=30)
    g = m.parts[-1]; bvh = BVHTree.FromPolygons(g['P'].tolist(), g['I'].tolist())
    for i in range(4):
        a = i / 4 * TAU + .6; d = Vector((math.sin(a), 0, math.cos(a))); side = Vector((d.z, 0, -d.x)); pts = []
        for k in range(7):
            o = d * 5 + side * (.18 * math.sin(k * 2.1 + i)) + Vector((0, .8 + k * .5, 0)); hit = bvh.ray_cast(o, -d)[0]
            if hit is not None: pts.append(tuple(hit))
        if len(pts) > 2: m.tube(pts, [.03 + .06 * math.sin(k / (len(pts) - 1) * 3.14) for k in range(len(pts))], TINTG, 4)


@reg
def obelisk(m):
    """Ghul's green keystone."""
    G_ = M('#1e3a2c', .2, .2, 'stone')
    m.box((0, 6, 0), (3, 12, 3), G_, b=.15, taper=(.8, .8))
    pts = [(math.cos(t * 30) * (1.75 - t * .3) * 1.0, t * 11 + .5, math.sin(t * 30) * (1.75 - t * .3)) for t in np.linspace(0, 1, 160)]
    pts = [(max(-1, min(1, x / 1.2)) * (1.55 - (y / 12) * .3) if abs(x) > abs(z) else x, y, max(-1, min(1, z / 1.2)) * (1.55 - (y / 12) * .3) if abs(z) >= abs(x) else z) for x, y, z in pts]
    m.tube(pts, .05, glow('#60ffa0', .9), 4)


@reg
def console(m):
    F = paint('#3c4044', .5, .5)
    m.box((0, .45, 0), (1.6, .9, .7), F, b=.04); m.box((0, .06, 0), (1.66, .12, .76), DARK, b=.02)
    for s in (-1, 1):
        m.box((s * .4, .5, .355), (.6, .55, .02), shade(F, .75), b=.01)
        for k in range(4): m.box((s * .4, .36 + k * .09, .37), (.4, .03, .02), DARK, b=0)
    m.side([(-.35, .9), (.42, .9), (.42, 1.0), (-.1, 1.25), (-.35, 1.25)], 1.6, F, b=.02)
    m.box((0, 1.62, -.25), (1.5, .8, .2), F, b=.04); m.prism([(-.75, 2.0), (.75, 2.0), (.5, 2.12), (-.5, 2.12)], .18, BRASS, z=-.25)
    for i in range(3):
        x = (i - 1) * .48; c = '#40c890' if i != 1 else '#f09030'
        m.box((x, 1.62, -.145), (.42, .54, .02), glow(c, .12), b=0)
        for k in range(7):
            w = random.uniform(.1, .32); m.box((x - .16 + w / 2, 1.82 - k * .065, -.133), (w, .022, .005), glow(c, .7), b=0)
    with m.at(0, 1.125, .15, rx=25.6):
        m.box((0, .005, 0), (1.45, .01, .5), DARK, b=0)
        for i in range(18): m.box((-.62 + (i % 9) * .155, .02, -.1 + (i // 9) * .14), (.07, .03, .06), glow(['#ff4030', '#40ff80', '#ffb030'][i % 3], .6) if i % 4 else STEEL, b=0)
    m.skull((0, 2.2, -.25), .2, BRASS)
    for s in (-1, 1): m.tube([(.6 * s, .3, -.35), (.7 * s, .1, -.5), (.9 * s, .03, -.7)], .04, RUBBER, 6)


@reg
def lectern(m):
    m.lathe([(.35, 0), (.3, .1), (.1, .2), (.08, 1.0), (.15, 1.1)], WOOD, 8)
    with m.at(0, 1.15, 0, rx=25):
        m.box((0, 0, 0), (.7, .05, .5), WOOD, b=.01)
        for s in (-1, 1):
            with m.at(s * .14, .05, 0, rz=s * 6): m.box((0, 0, 0), (.27, .05, .36), PAPER, b=.01)


@reg
def desk(m):
    m.box((0, .78, 0), (1.8, .07, .9), WOOD, b=.015)
    for s in (-1, 1):
        m.box((s * .65, .38, 0), (.45, .76, .8), WOOD, b=.015)
        for i in range(3): m.box((s * .65, .15 + i * .23, .41), (.36, .18, .02), shade(WOOD, 1.3), b=0); m.ball((s * .65, .15 + i * .23, .43), .02, BRASS, 6, 4)
    m.box((0, .82, 0), (.8, .01, .5), M('#1e3a2a', .6, 0, 'leather'), b=0)
    m.cyl((.65, .81, -.25), (.65, 1.2, -.25), .015, .015, BRASS, 6); m.lathe([(.16, 1.15), (.08, 1.3), (0, 1.32)], M('#1e5a3a', .2, .2, 'glass'), 10, c=(.65, 0, -.25))
    m.ball((.65, 1.15, -.25), .05, glow('#ffd090', 1), 6, 4)


@reg
def bookcase(m):
    m.box((0, 1.5, -.2), (2, 3, .06), WOOD, b=0)
    for s in (-1, 1): m.box((s * 1, 1.5, 0), (.08, 3, .45), WOOD, b=.01)
    m.box((0, 3.05, 0), (2.2, .14, .55), WOOD, b=.02)
    cols = ['#5a1e16', '#2e3a22', '#46301c', '#28283c', '#6e5432', '#3c1814']
    for r in range(6):
        y = .1 + r * .48; m.box((0, y, 0), (2, .04, .44), WOOD, b=0); x = -.94
        while x < .88:
            w = random.uniform(.04, .09); h = random.uniform(.28, .4)
            if random.random() > .06: m.box((x + w / 2, y + .02 + h / 2, .02), (w * .95, h, .28), M(random.choice(cols), .6, 0, 'leather'), b=0)
            x += w


@reg
def banquet(m):
    m.box((0, .8, 0), (5, .08, 1.4), WOOD, b=.02); m.box((0, .845, 0), (5.04, .01, .7), CREAM, b=0)
    for x in (-2.2, 0, 2.2): m.box((x, .4, 0), (.15, .8, 1.1), WOOD, b=.02)
    for i in range(6):
        x = -2 + i * .8
        for s in (-1, 1):
            m.cyl((x, .85, s * .45), (x, .87, s * .45), .14, .16, M('#d8d8d0', .2), 10)
            m.lathe([(0.04, 0), (.01, .03), (.01, .1), (.045, .14), (.05, .22)], GOLD, 8, c=(x + .2, .85, s * .25))
        if i % 2 == 0: candles(m, (x + .4, .85, 0), 3, .06)
        else: m.ball((x + .4, .93, 0), (.18, .09, .13), M('#7a4020', .5), 8, 6)


@reg
def banner(m):
    m.ground = False; m.ao = 0
    m.cyl((-.8, 0, 0), (.8, 0, 0), .04, .04, GOLD, 6)
    for s in (-1, 1): m.ball((s * .82, 0, 0), .07, GOLD, 6, 4)
    def f(u, v):
        x = (u - .5) * 1.4; y = -v * 4 + (max(0, v - .85) / .15) * (1 - abs(u - .5) * 2) * .6
        return (x, y, math.sin(u * 9) * .04 * (.3 + v))
    m.grid(f, 10, 10, TINTC)
    m.grid(lambda u, v: ((u - .5) * 1.4, -.3 - v * .12, .06), 6, 1, GOLD)
    with m.at(0, -1.5, .07): m.aquila((0, 0, 0), .55, GOLD, .05)


@reg
def cage(m):
    m.cyl((0, 0, 0), (0, .1, 0), .9, .9, IRON, 12); m.lathe([(.9, 2.4), (.6, 2.9), (.1, 3.1), (0, 3.1)], IRON, 12)
    for i in range(14):
        a = i / 14 * TAU; m.cyl((math.cos(a) * .88, 0, math.sin(a) * .88), (math.cos(a) * .88, 2.4, math.sin(a) * .88), .025, .025, IRON, 4)
    for y in (.8, 1.6, 2.4): m.torus((0, y, 0), .88, .03, IRON, 16, 4)
    m.skull((.2, .2, .1), .25)


@reg
def chains(m):
    m.ground = False; m.ao = 0
    for i in range(40):
        with m.at(0, -i * .14, 0, ry=90 * (i % 2)):
            with m.at(rx=90, s=1, sy=1, sz=1.5): m.torus((0, 0, 0), .06, .018, IRON, 8, 4)
    m.tube([(0, -5.6, 0), (0, -5.9, 0), (.2, -6.05, 0), (.35, -5.85, 0)], [.04, .04, .03, .005], IRON, 6)


@reg
def grave(m):
    m.prism([(-.4, 0), (.4, 0), (.4, .9), (.25, 1.15), (0, 1.25), (-.25, 1.15), (-.4, .9)], .18, STONE, b=.03)
    m.box((0, .08, .9), (.9, .16, 1.7), STONED, b=.04)
    m.box((0, .75, .1), (.06, .4, .02), STONED, b=0); m.box((0, .85, .1), (.25, .06, .02), STONED, b=0)


@reg
def sarcophagus(m):
    S_ = weather(STONE, 2.5); L_ = weather(M('#a39b8a', .75, 0, 'stone'), 2.5)
    m.box((0, .1, 0), (1.5, .2, 2.8), STONED, b=.04); m.box((0, .55, 0), (1.25, .75, 2.55), S_, b=.04)
    m.box((0, .98, 0), (1.45, .16, 2.75), L_, b=.05); m.box((0, 1.08, 0), (1.25, .06, 2.55), L_, b=.02)
    for s in (-1, 1):
        for i in range(4):
            with m.at(s * .63, .3, -.9 + i * .6, ry=90): m.prism([(-.2, 0), (.2, 0), (.2, .35), (0, .52), (-.2, .35)], .04, shade(STONE, .6))
        for e in (-1, 1): m.cyl((s * .63, .2, e * 1.28), (s * .63, .9, e * 1.28), .08, .08, L_, 8)
    # effigy
    f = effigy.Figure('m1', 'idle', 0.5)
    reach(f, 'L', (.05, 1.15, .25)); reach(f, 'R', (-.05, 1.2, .25))
    f.wear('robe', keep=[4, 5, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17])
    P, N, I = f.mesh(); P = P - [f.T[0][0], 0, 0]
    with m.at(0, 1.2, 1.05, rx=-90, s=1.15, sy=1.15, sz=.7): m.raw(P, N, I, M('#a39b8a', .75, 0, 'stone'), target=900, weld=3e-3)


@reg
def pew(m):
    m.box((0, .45, 0), (3, .07, .5), WOOD, b=.01); m.box((0, .8, -.25), (3, .6, .06), WOOD, b=.01)
    for x in (-1.5, 0, 1.5): m.side([(-.3, 0), (.3, 0), (.3, .7), (-.1, .7), (-.2, 1.2), (-.3, 1.2)], .08, WOOD, x=x)


def pedestal(m):
    D, S_ = STONED, STONE
    m.box((0, .12, 0), (2.1, .24, 2.1), D, b=.04); m.box((0, .3, 0), (1.9, .14, 1.9), S_, b=.03)
    m.box((0, .75, 0), (1.6, .8, 1.6), D, b=.04)
    for k in range(4):
        with m.at(ry=k * 90):
            m.box((0, .75, .8), (1.1, .5, .04), shade(D, .7), b=.01)
            if k == 0: m.box((0, .75, .825), (.8, .3, .02), BRASS, b=.005)
            for s in (-1, 1): m.cyl((s * .78, .37, .78), (s * .78, 1.12, .78), .09, .09, S_, 8)
    m.box((0, 1.16, 0), (1.8, .1, 1.8), S_, b=.03); m.box((0, 1.26, 0), (2.0, .12, 2.0), S_, b=.03)


def carve(m, f, y, s, tris=3600, mat=None):
    """Turn a posed figure to weathered stone."""
    mat = mat or M('#a8a294', .7, 0, 'stone')
    P, N, I = f.mesh(); P = P - [f.T[0][0], 0, f.T[0][2]]
    def col(p, n):
        k = .82 + .3 * noise.noise(Vector(p) * 1.7) + .12 * max(0, n[1]) - .15 * sm(y + 1.2, y, p[1])
        return shade(mat, k)
    with m.at(0, y, 0, s=s): m.raw(P, N, I, col, target=tris, weld=2e-3)


@reg
def statue(m):
    """Robed Imperial saint on a plinth, 5 m, hands resting on a grounded sword."""
    pedestal(m)
    f = effigy.Figure('m1', 'idle', 1.0)
    for s, L in ((1, 'L'), (-1, 'R')): reach(f, L, (s * .06, 1.1 + (.04 if s > 0 else -.02), .4))
    f.rot('head', (1, 0, 0), 12)
    f.wear('robe', 'hood', 'cape', keep=[4, 5, 7, 8, 9, 10, 11, 13, 14, 15, 16, 17])
    f.hold('greatsword', effigy.axis((1, 0, 0), 90) @ effigy.axis((0, 0, 1), 90), np.array([0, 1.24, .44]), .98)
    carve(m, f, 1.3, 1.95)
    with m.at(0, 1.3 + 1.74 * 1.95, -.4, rx=90):
        m.torus((0, 0, 0), .46, .03, GOLD, 28, 5)
        for i in range(16):
            a = i / 16 * TAU; L = .72 if i % 2 else .6
            m.spike((math.cos(a) * .46, 0, math.sin(a) * .46), (math.cos(a) * L, 0, math.sin(a) * L), .03, GOLD, 4)


@reg
def statue2(m):
    """Armoured champion with a raised blade."""
    pedestal(m)
    f = effigy.Figure('m3', 'idle', 2.0)
    reach(f, 'R', (-.55, 1.9, .3)); reach(f, 'L', (.4, 1.05, .2))
    f.rot('head', (1, 0, 0), -8)
    f.wear('warplate', 'cape', 'visorhelm', keep=[])
    h = f.at('handR') + [-.02, .08, .02]
    f.hold('greatsword', effigy.axis((0, 0, 1), 18) @ effigy.axis((1, 0, 0), -70) @ effigy.axis((0, 0, 1), 90), h, .8)
    carve(m, f, 1.3, 1.9, 4200)


@reg
def aquila(m):
    m.ground = False; m.ao = .3; m.aquila((0, 0, 0), 2, GOLD, .1); m.skull((0, 0, .2), .5, GOLD)


@reg
def tank(m):
    F = paint('#4c5248', .5, .6)
    m.lathe([(1.2, .6), (1.5, 1), (1.5, 4.5), (1.2, 5.2), (.4, 5.6), (0, 5.6)], F, 18)
    for y in (1.2, 2.8, 4.4): m.torus((0, y, 0), 1.52, .06, IRON, 20, 4)
    for i in range(4):
        a = i / 4 * TAU + .78; m.box((math.cos(a) * 1.2, .6, math.sin(a) * 1.2), (.2, 1.2, .2), IRON, b=0)
    m.box((0, 2.8, 1.5), (.15, 2, .06), TINTG, b=0)
    m.tube([(1.4, 3.5, 0), (2.2, 3.5, 0), (2.4, 3.2, 0), (2.4, 0, 0)], .15, RUST, 8)
    with m.at(2.4, 1.5, .25, rx=90): m.torus((0, 0, 0), .25, .03, paint('#8a1a10'), 12, 4)


@reg
def pipes(m):
    for i, (x, r) in enumerate(((-.6, .25), (0, .18), (.45, .12), (.8, .2))):
        mat = [RUST, IRON, COPPER, paint('#5a5040')][i]
        m.cyl((x, 0, 0), (x, 8, 0), r, r, mat, 10)
        for y in (1, 3.5, 6): m.cyl((x, y, 0), (x, y + .15, 0), r * 1.3, r * 1.3, IRON, 10)
    m.box((.1, 2.2, -.1), (2.2, .15, .5), DARK, b=0)


@reg
def container(m):
    m.box((0, 1.3, 0), (6, 2.6, 2.5), TINT, b=.05)
    for i in range(14):
        for s in (-1, 1): m.box((-2.7 + i * .415, 1.3, s * 1.26), (.18, 2.3, .06), shade(TINT, .85), b=0)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box((sx * 2.95, 1.3, sz * 1.22), (.18, 2.64, .18), IRON, b=0)


@reg
def barricade(m):
    for r in range(4):
        for i in range(6 - (r % 2)):
            x = -1.5 + i * .6 + (r % 2) * .3
            m.ball((x, .15 + r * .24, random.uniform(-.03, .03)), (.34, .15, .24), M('#7a6c50', .95, 0, 'cloth'), 8, 5)


@reg
def barrier(m):
    m.side([(-.4, 0), (.4, 0), (.15, .4), (.12, 1.1), (-.12, 1.1), (-.15, .4)], 3, M('#7c7a74', .9, 0, 'stone'), b=.03)
    for i in range(5): m.box((-1.2 + i * .6, .8, .145), (.3, .2, .02), paint('#b08a20'), b=0)


@reg
def lamppost(m):
    m.lathe([(.25, 0), (.22, .3), (.1, .6), (.07, 4), (.12, 4.1)], IRON, 8)
    for s in (-1, 1):
        m.tube([(0, 3.6, 0), (s * .4, 3.9, 0), (s * .7, 3.8, 0)], .03, IRON, 5)
        m.lathe([(0, 3.2), (.15, 3.3), (.18, 3.65), (0, 3.8)], glow('#ffc880', 1), 6, c=(s * .7, 0, 0))
        m.lathe([(.22, 3.65), (0, 3.9)], IRON, 6, c=(s * .7, 0, 0))
    m.spike((0, 4.1, 0), (0, 4.6, 0), .08, IRON)


@reg
def spire(m):
    """Distant gothic tower, 60 m."""
    m.ground = False; m.ao = .5
    D = M('#3a3a3e', .9, 0, 'stone')
    y = 0
    for w, h in ((14, 22), (10, 16), (7, 12)):
        m.box((0, y + h / 2, 0), (w, h, w), D, b=0)
        for sx in (-1, 1):
            for sz in (-1, 1):
                m.box((sx * w / 2, y + h / 2 + 2, sz * w / 2), (1.6, h + 4, 1.6), D, b=0); m.cyl((sx * w / 2, y + h + 4, sz * w / 2), (sx * w / 2, y + h + 10, sz * w / 2), 1.1, 0, D, 4)
        for k in range(4):
            with m.at(ry=k * 90):
                for i in range(3):
                    for j in range(int(h // 6)):
                        if random.random() < .55: m.box(((i - 1) * w * .28, y + 4 + j * 6, w / 2 + .05), (w * .1, 3.5, .1), glow('#ffb060', .7), b=0)
        y += h
    m.cyl((0, y, 0), (0, y + 22, 0), 4.5, 0, D, 8)


@reg
def hab(m):
    """Distant hive block."""
    m.ground = False; m.ao = .3
    D = M('#34363a', .9, 0, 'stone')
    m.box((0, 20, 0), (20, 40, 16), D, b=0); m.box((2, 48, 0), (12, 16, 10), D, b=0); m.cyl((2, 56, 0), (4, 75, 0), .6, .1, IRON, 4)
    m.ball((4, 75, 0), .8, glow('#ff2010', 1), 6, 4)
    for k in range(4):
        d, w = (8, 20) if k % 2 == 0 else (10, 16)
        with m.at(ry=k * 90):
            for j in range(9):
                x = -w / 2 + 1
                while x < w / 2 - 2:
                    L = random.uniform(1, 5)
                    if random.random() < .45: m.box((x + L / 2, 4 + j * 4, d + .05), (min(L, w / 2 - x), 1.2, .1), glow(random.choice(['#ffb060', '#ffd090', '#90c0ff']), .6), b=0)
                    x += L + 1


@reg
def deadtree(m):
    W_ = M('#4a4038', .9, 0, 'bark')
    def br(p, d, L, r, depth):
        pts = [Vector(p)]; d = Vector(d)
        for i in range(4):
            d = (d + Vector((random.uniform(-.3, .3), random.uniform(-.1, .25), random.uniform(-.3, .3)))).normalized(); pts.append(pts[-1] + d * L / 4)
        m.tube(pts, [r * (1 - i / 5) for i in range(5)], W_, 6 if depth else 4)
        if depth < 3:
            for k in range(3 if depth == 0 else 2):
                q = pts[2 + k % 3]; nd = (d + Vector((random.uniform(-1, 1), random.uniform(0, .6), random.uniform(-1, 1)))).normalized()
                br(q, nd, L * .62, r * .55, depth + 1)
    br((0, -.2, 0), (0, 1, 0), 4.5, .35, 0)


@reg
def trunk(m):
    """Broadleaf trunk; the engine adds leaf cards at the marks."""
    W_ = M('#5a4a3c', .9, 0, 'bark')
    m.tube([(0, -.3, 0), (.1, 1.5, 0), (0, 3, .1), (.2, 4.5, 0)], [.45, .3, .26, .18], W_, 8)
    for i in range(6):
        a = i / 6 * TAU + random.random(); e = (math.cos(a) * 2.2, 5.5 + random.random() * 1.5, math.sin(a) * 2.2)
        m.tube([(.1, 3 + i * .25, 0), (e[0] * .5, e[1] - 1.2, e[2] * .5), e], [.16, .1, .03], W_, 5); m.marks[f'c{i}'] = list(e)
    m.marks['c6'] = [0, 7.2, 0]


@reg
def balltree(m):
    m.tube(curve([(0, -.2, 0), (.2, 2, 0), (0, 4, .1)], 8), [.3 - .18 * t for t in np.linspace(0, 1, 8)], M('#5a4a40', .9, 0, 'bark'), 8)
    for i in range(7):
        a = i * 2.4; d = 0 if not i else 1.0; m.rock((math.cos(a) * d, 5 + (i % 3 - 1) * .5, math.sin(a) * d), (1.2, 1.1, 1.2), M('#5e5e40', .95, 0, 'fur'), seed=5 + i, sub=2, amp=.3, smooth=180)


@reg
def xenoplant(m):
    for i in range(7):
        a = i * 2.4; h = random.uniform(1, 3); d = random.uniform(.3, 1.2)
        pts = [(math.cos(a) * d * t * t, h * t, math.sin(a) * d * t * t) for t in np.linspace(0, 1, 6)]
        m.tube(pts, [.08, .07, .06, .05, .05, .04], M('#6a8a70', .5, 0, 'flesh'), 5); m.ball(pts[-1], (.22, .3, .22), TINTG, 8, 6)


@reg
def crystals(m):
    m.crag((0, 0, 0), (.9, .45, .8), M('#3a3634', .85, 0, 'rock'), seed=7, sub=2, cuts=5, floor=-.1)
    for i in range(11):
        a = i * 2.4; r = .1 + i * .065; h = random.uniform(1.0, 2.6) * (1.25 - r * .9)
        with m.at(math.cos(a) * r, 0, math.sin(a) * r, rx=math.sin(a) * r * 55, rz=-math.cos(a) * r * 55, ry=i * 40):
            w = h * .11
            m.lathe([(w * .8, 0), (w, h * .3), (w * .92, h * .78), (0, h)], lambda p, n: (*[min(1, .25 + p[1] * .4)] * 3, .2, 0, CLS['tintg'], min(1, .15 + p[1] * .4)), 6, flat=True)


@reg
def stalag(m):
    """Flowstone spires."""
    S_ = M('#5e564e', .75, 0, 'rock')
    for i in range(4):
        h = random.uniform(1.4, 3.6) if i else 5; a0 = i * 2.1; d = random.uniform(.7, 1.0) if i else 0
        x, z = math.cos(a0) * d, math.sin(a0) * d; n = 12 if not i else 8; rows = 14 if not i else 8; rings = []
        for t in np.linspace(0, 1, rows):
            r = h * .24 * (1 - t) ** 1.25 + h * .012 + h * .05 * math.exp(-t * 8)
            r *= 1 + .08 * math.sin(t * 17 + i)
            ring = []
            for k in range(n):
                a = k / n * TAU; q = 1 + .22 * noise.noise(Vector((math.cos(a) * 1.5 + i * 9, t * 3, math.sin(a) * 1.5))) + .08 * math.sin(a * 5 + i)
                ring.append((x + math.cos(a) * r * q + t * t * .2, t * h - .2, z + math.sin(a) * r * q))
            rings.append(ring)
        m.loft(rings, lambda p, nn: shade(S_, .75 + .5 * sm(0, 4.5, p[1]) + .15 * math.sin(p[1] * 9)), smooth=70)


@reg
def icespike(m):
    """A serac: heaved, fractured slabs of glacier ice."""
    deep, pale = np.array(hexc('#3f6f8c')), np.array(hexc('#a9c6d6'))
    def ice(p, n):
        t = min(1, max(0, p[1] / 4.5 * .8 + .25 * noise.noise(Vector(p) * .9) + .15 * n[1])); c = deep + (pale - deep) * t
        return (*c, .28, 0, CLS['ice'], 0)
    for i, (x, z, w, h, d, lean) in enumerate(((0, 0, 1.3, 3.0, 1.0, 8), (1.0, .5, 1.0, 2.0, .8, -16), (-.9, -.3, 1.0, 2.3, .8, 18), (.2, -1.0, 1.0, 1.5, .8, 12), (-.4, 1.0, .9, 1.1, .7, -10))):
        with m.at(x, h * .45, z, rx=lean * .6, ry=i * 70, rz=lean): m.crag((0, 0, 0), (w, h, d), ice, seed=i * 5 + 1, sub=3 if i < 3 else 2, cuts=9, amp=.08, taper=.3, smooth=25)
    m.rock((0, -.5, 0), (2.0, 1.1, 1.9), M('#c8d4e0', .8, 0, 'plain'), seed=3, sub=3, amp=.15, smooth=180)
    for i in range(6):
        a = i * 1.1; s = random.uniform(.25, .45); m.crag((math.cos(a) * 1.6, s * .3, math.sin(a) * 1.5), (s * 1.3, s * .7, s), ice, seed=40 + i, sub=2, cuts=5)


@reg
def rubble(m):
    S_ = M('#857e72', .9, 0, 'rock')
    m.rock((0, -.15, 0), (1.25, .6, 1.15), shade(S_, .7), seed=4, sub=3, amp=.3, smooth=60)
    for i in range(13):
        a = random.uniform(0, TAU); r = random.uniform(.1, 1.25); s = random.uniform(.16, .42) * (1.2 - r * .4)
        y = max(s * .4, (1 - r / 1.4) * .5 + s * .3)
        if i % 3 == 0:
            with m.at(math.cos(a) * r, y, math.sin(a) * r, rx=random.uniform(-30, 30), ry=random.uniform(0, 90), rz=random.uniform(-25, 25)): m.box((0, 0, 0), (s * 1.6, s * .8, s), shade(STONE, random.uniform(.75, 1)), b=.05)
        else: m.crag((math.cos(a) * r, y, math.sin(a) * r), (s * 1.2, s * .8, s), shade(S_, random.uniform(.8, 1.2)), seed=i, sub=2, cuts=6)


@reg
def ruinpillar(m):
    """Broken fluted column."""
    S_ = M('#8e8678', .85, 0, 'stone'); W_ = weather(S_, 2.2, .2, .3)
    m.box((0, .2, 0), (1.5, .4, 1.5), weather(shade(S_, .85), 3, .2), b=.06)
    m.lathe([(.72, .4), (.74, .5), (.66, .58), (.68, .66), (.58, .74)], W_, 16, cap=False)
    brk = lambda a: 2.45 + .4 * math.cos(a - .7) + .12 * noise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, 3)))
    m.loft([fluted(.72, .58), fluted(1.3, .575), fluted(1.32, .55), fluted(1.34, .573), fluted(1.95, .565)], W_, cap=False, smooth=50)
    m.loft([fluted(1.95, .565), fluted(0, .56, top=brk)], W_, cap=False, smooth=50)
    top = fluted(0, .56, top=brk); mid = [(x * .55, y + .06 * noise.noise(Vector((x * 5, 1, z * 5))) - .03, z * .55) for x, y, z in top]
    m.loft([top, mid, [(0, 2.47, 0)] * len(top)], shade(S_, 1.08), cap=False, flat=True)
    for i in range(5):
        a = i * 1.3 + .4; s = random.uniform(.14, .3)
        m.crag((math.cos(a) * .85, s * .5, math.sin(a) * .85), (s * 1.2, s * .8, s), shade(S_, .9), seed=i + 3, sub=2, cuts=6)


@reg
def tent(m):
    for i in range(12):
        def f(u, v, i=i, top=False):
            a = math.radians(i * 30 + u * 30); sag = math.sin(u * math.pi) * .08
            if top: r = 3.15 * (1 - v) ** 1.3; y = 2.15 + v * 2.5 - sag * (1 - v) * 2
            else: r = 3 - sag * math.sin(v * 3.14); y = v * 2.2
            return (math.sin(a) * r, y, math.cos(a) * r)
        c = TINTC if i % 2 else CREAM
        m.grid(f, 3, 3, c); m.grid(lambda u, v, f=f: f(u, v, top=True), 3, 5, c)
        m.grid(lambda u, v, i=i: (math.sin(math.radians(i * 30 + u * 30)) * 3.16, 2.15 - v * (.3 + .12 * abs(math.sin(u * 9.4))), math.cos(math.radians(i * 30 + u * 30)) * 3.16), 6, 1, shade(c, .8))
    m.cyl((0, 4.4, 0), (0, 5.6, 0), .05, .03, WOOD, 5); m.prism([(0, 5.6), (.8, 5.4), (0, 5.2)], .02, RED)
    m.prism([(-.7, 0), (.7, 0), (.5, 1.6), (0, 2.05), (-.5, 1.6)], .05, M('#100c0a', 1), z=3.02)


@reg
def dish(m):
    m.cyl((0, 0, 0), (0, 4, 0), 1, .6, IRON, 8)
    with m.at(0, 4.5, 0, rx=40):
        m.lathe([(0, 0), (1.5, .2), (3, .8), (4, 1.6), (3.9, 1.65), (2.9, .9), (1.4, .3), (0, .12)], paint('#9a9c98'), 20)
        for i in range(3):
            a = i / 3 * TAU; m.cyl((math.cos(a) * 3, .9, math.sin(a) * 3), (0, 3.5, 0), .05, .05, IRON, 4)
        m.ball((0, 3.5, 0), .25, glow('#ff3020', 1), 6, 4)


@reg
def harvester(m):
    Y = paint('#8a6a20', .6, .4)
    m.box((0, 4, 0), (8, 4, 12), Y, b=.3); m.box((0, 7.5, 2), (4, 3, 4), Y, b=.2); m.box((0, 8, 4.02), (3.4, 1.2, .1), AMBER, b=0)
    for s in (-1, 1):
        m.box((s * 4.5, 1.5, 0), (2, 3, 13), RUBBER, b=.6, seg=2); m.cyl((s * 2, 6, -4), (s * 2, 11, -4), .5, .4, RUST, 8)
    with m.at(0, 1.8, 8, rz=90):
        m.cyl((0, -7, 0), (0, 7, 0), 1.2, 1.2, IRON, 10)
        for i in range(40):
            a = i * 2.4; y = -6.5 + i * .33; m.spike((math.cos(a), y, math.sin(a)), (math.cos(a) * 2, y, math.sin(a) * 2), .2, STEEL, 4)


@reg
def fountain(m):
    m.lathe([(3, 0), (3.1, .7), (2.8, .7), (2.7, .3), (0, .3)], STONEL, 20)
    m.cyl((0, .3, 0), (0, .55, 0), 2.75, 2.75, M('#2a4a55', .05, .5, 'glass'), 20)
    m.lathe([(.5, .5), (.3, 1.5), (1.4, 2), (1.4, 2.15), (.2, 2.1), (.15, 3), (.6, 3.3), (0, 3.4)], STONEL, 14)
    m.ball((0, 3.7, 0), .3, GOLD, 10, 8)


@reg
def loco(m):
    """Trans-Atenate locomotive."""
    C = M('#b8bcc4', .25, 1, 'metal'); Bl = paint('#1e3a6a', .35, .4)
    m.hull([(-9, 1.7, 2, 2.6), (5, 1.7, 2, 2.6), (8, 1.4, 1.6, 2.3), (10, .6, .8, 1.8)], C, 12, 4, smooth=40)
    m.box((0, 2.2, -2), (3.5, .7, 14), Bl, b=.05); m.box((0, 3.6, 7.2), (2.4, .6, 1.5), GLASS, b=.1)
    m.side([(8, .2), (11.5, .2), (9.5, 1.8), (8, 1.8)], 3.2, IRON)
    m.ball((0, 2.6, 9.6), .35, glow('#fff0c0', 1), 8, 6)
    for i in range(8):
        for s in (-1, 1): m.cyl((s * 1.3, .6, -8 + i * 2.2), (s * 1.6, .6, -8 + i * 2.2), .6, .6, DARK, 10)
    m.cyl((0, 4.4, 3), (0, 5.4, 3), .5, .6, DARK, 10)


@reg
def lith(m):
    m.ao = 0
    m.rock((0, 3, 0), (2, 3.2, 2), M('#3a6a4a', .2, .3, 'glass'), seed=8, sub=2, amp=.35, flat=True)
    m.rock((0, 3, 0), (1.6, 2.8, 2.15), glow('#50ff90', .8), seed=9, sub=1, amp=.3, flat=True)


@reg
def barque(m):
    """The daemon-king's war barque, glimpsed in the gulf."""
    m.ground = False
    D = M('#1a1614', .4, .5, 'stone')
    m.hull([(-60, 4, 6, 10), (-30, 16, 10, 0), (20, 18, 10, 0), (50, 8, 8, 6), (75, 1, 3, 22)], D, 10, 3, smooth=30)
    for i in range(12):
        z = -40 + i * 8; h = 15 + 25 * math.sin(i / 11 * math.pi)
        for s in (-1, 1): m.tube([(s * 12, 5, z), (s * 24, 5 + h * .5, z - 3), (s * 14, 5 + h, z - 8)], [2.5, 1.6, .1], BONE if i % 3 == 0 else D, 6)
        m.spike((0, 8, z), (0, 15 + h, z - 5), 3, D, 5)
        m.box((0, 0, z), (37 - abs(i - 6) * 2, 1, 2), glow('#50ff90', 1), b=0)


@reg
def cellbars(m):
    for i in range(13): m.cyl((-1.5 + i * .25, 0, 0), (-1.5 + i * .25, 3, 0), .025, .025, IRON, 5)
    for y in (.1, 1.2, 2.9): m.box((0, y, 0), (3.1, .08, .08), IRON, b=0)


@reg
def gurney(m):
    m.box((0, .9, 0), (.9, .08, 2.1), STEEL, b=.02)
    for sx in (-1, 1):
        for sz in (-1, 1): m.cyl((sx * .4, 0, sz * .95), (sx * .4, .9, sz * .95), .025, .025, STEEL, 5)


@reg
def bed(m):
    m.box((0, .3, 0), (1, .1, 2.1), IRON, b=.01); m.box((0, .42, 0), (.95, .16, 2), cloth('#6a6458'), b=.05)
    m.box((0, .52, .3), (1, .08, 1.3), cloth('#4a2a24'), b=.03); m.box((0, .55, -.75), (.6, .12, .35), CREAM, b=.05)
    for sx in (-1, 1):
        for sz in (-1, 1): m.cyl((sx * .48, 0, sz * 1.03), (sx * .48, .9 if sz < 0 else .6, sz * 1.03), .03, .03, IRON, 5)


@reg
def chair(m):
    m.box((0, .46, 0), (.5, .06, .5), WOOD, b=.01); m.box((0, .85, -.23), (.5, .7, .05), WOOD, b=.01); m.box((0, .85, -.2), (.36, .45, .03), RED, b=0)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box((sx * .22, .23, sz * .22), (.05, .46, .05), WOOD, b=0)


@reg
def ichair(m):
    """Interrogation chair."""
    m.box((0, .5, 0), (.6, .1, .6), IRON, b=.02); m.box((0, 1.0, -.3), (.6, 1.1, .08), IRON, b=.02)
    m.cyl((0, 0, 0), (0, .5, 0), .12, .08, IRON, 8); m.cyl((0, 0, 0), (0, .05, 0), .4, .4, IRON, 8)
    for s in (-1, 1): m.box((s * .33, .75, 0), (.08, .06, .6), IRON, b=.01); m.box((s * .33, .8, .15), (.12, .06, .08), LEATH, b=0)


@reg
def table(m):
    m.box((0, .78, 0), (1.4, .06, .9), WOODL, b=.015)
    m.box((0, .7, 0), (1.26, .1, .78), WOOD, b=.01)
    for sx in (-1, 1):
        for sz in (-1, 1): m.lathe([(.03, 0), (.045, .08), (.03, .2), (.05, .4), (.035, .6), (.045, .75)], WOOD, 8, c=(sx * .6, 0, sz * .36))
        m.box((sx * .6, .2, 0), (.04, .05, .72), WOOD, b=0)
    m.box((0, .2, 0), (1.2, .04, .05), WOOD, b=0)


@reg
def mtable(m):
    m.box((0, .85, 0), (1.4, .06, .8), STEEL, b=.015); m.box((0, .25, 0), (1.3, .03, .7), IRON, b=0)
    m.box((0, .76, 0), (1.3, .12, .72), paint('#3c4044'), b=.01)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box((sx * .64, .42, sz * .34), (.05, .84, .05), IRON, b=0)


@reg
def plinth(m):
    m.box((0, .06, 0), (.76, .12, .76), STONED, b=.02); m.box((0, .16, 0), (.66, .08, .66), STONE, b=.02)
    m.box((0, .56, 0), (.54, .74, .54), weather(STONE, 4, .15), b=.02)
    for k in range(4):
        with m.at(ry=k * 90): m.box((0, .56, .27), (.36, .52, .02), shade(STONE, .75), b=.008)
    m.box((0, .96, 0), (.64, .08, .64), STONE, b=.02); m.box((0, 1.035, 0), (.74, .07, .74), STONEL, b=.02)


@reg
def holotable(m):
    H = glow('#3aa8e8', .16)
    m.lathe([(.85, 0), (.85, .1), (.6, .22), (.5, .65), (1.25, .88), (1.32, .95), (1.32, 1.02), (1.15, 1.04), (1.1, .98), (0, .98)], IRON, 24)
    for i in range(8):
        a = i / 8 * TAU; m.tube([(math.cos(a) * .7, .1, math.sin(a) * .7), (math.cos(a) * .55, .6, math.sin(a) * .55), (math.cos(a) * 1.2, .88, math.sin(a) * 1.2)], .05, BRASS, 6)
    m.torus((0, 1.03, 0), 1.24, .035, BRASS, 32, 5)
    m.cyl((0, .98, 0), (0, 1.0, 0), 1.1, 1.1, glow('#1c6a90', .12), 24)
    for r in (.5, .95): m.torus((0, 1.005, 0), r, .008, glow('#50c8ff', .5), 24, 3)
    m.ball((0, 1.65, 0), .3, H, 16, 10)
    for i in range(3):
        with m.at(0, 1.65, 0, rx=90, ry=i * 60): m.torus((0, 0, 0), .305, .006, glow('#80d8ff', .6), 24, 3)
    for y in (-.15, 0, .15): m.torus((0, 1.65 + y, 0), math.sqrt(.305 ** 2 - y * y), .006, glow('#80d8ff', .6), 24, 3)
    with m.at(0, 1.65, 0, rx=20):
        m.torus((0, 0, 0), .6, .008, glow('#80d8ff', .7), 32, 3); m.ball((.6, 0, 0), .04, glow('#ffc060', .8), 8, 5)


@reg
def fireplace(m):
    for s in (-1, 1): m.box((s * 1, .8, 0), (.5, 1.6, .7), STONE, b=.03)
    m.box((0, 1.75, .05), (2.8, .3, .9), STONEL, b=.04); m.box((0, 3, -.15), (2.2, 2.4, .5), STONE, b=.03)
    m.box((0, .8, -.3), (1.6, 1.6, .1), M('#0c0a0a', 1), b=0)
    for i in range(3): m.cyl((-.5, .15 + i * .05, -.1 + i * .1), (.5, .2, .1 - i * .1), .08, .08, WOOD, 6)
    m.rock((0, .15, 0), (.5, .1, .2), glow('#ff5010', 1), sub=1)


@reg
def stall(m):
    m.box((0, .5, 0), (2.6, 1, 1), WOODL, b=.02)
    for sx in (-1, 1):
        for sz in (-1, 1): m.cyl((sx * 1.3, 0, sz * .6), (sx * 1.3, 2.6 if sz < 0 else 2.2, sz * .6), .05, .05, WOOD, 5)
    for i in range(6):
        x = -1.5 + i * .5; m.grid(lambda u, v: (x + u * .5, 2.65 - v * .5 - math.sin(v * 3.14) * .08, -.8 + v * 1.8), 1, 4, TINTC if i % 2 else CREAM)
    for i in range(10): m.ball((random.uniform(-1.1, 1.1), 1.08, random.uniform(-.3, .3)), .1, M(random.choice(['#a03020', '#c09030', '#507030']), .5), 6, 4)


@reg
def shelfstack(m):
    for sx in (-1, 1):
        for sz in (-1, 1): m.box((sx * 1.2, 1.5, sz * .4), (.08, 3, .08), IRON, b=0)
    for j in range(4):
        y = .2 + j * .9; m.box((0, y, 0), (2.5, .05, .9), IRON, b=0)
        if j < 3:
            for i in range(3):
                if random.random() < .8: m.box((-.8 + i * .8, y + .3, 0), (.65, .55, .7), random.choice([WOODL, paint('#4a5040'), paint('#5a3a2a')]), b=.03)


@reg
def ammo(m):
    for i, (x, y, z, r) in enumerate(((0, 0, 0, 0), (1.05, 0, .1, 8), (.4, .6, 0, -12))):
        with m.at(x, y + .3, z, ry=r):
            m.box((0, 0, 0), (1, .6, .7), paint('#454c38'), b=.04); m.box((0, 0, .355), (.4, .15, .01), paint('#b0a070'), b=0)
            for s in (-1, 1): m.box((s * .35, 0, 0), (.06, .63, .73), IRON, b=0)


# ------------------------------------------------------------------ clue props
@reg
def c_doc(m):
    for i in range(4):
        with m.at(random.uniform(-.05, .05), .005 + i * .006, random.uniform(-.05, .05), ry=random.uniform(-25, 25)):
            m.box((0, 0, 0), (.24, .004, .32), PAPER, b=0)
            for k in range(6): m.box((0, .003, -.1 + k * .04), (.16, .002, .012), M('#3a3028', 1), b=0)
    m.cyl((.08, .03, .1), (.08, .04, .1), .03, .03, SEAL, 8)


@reg
def c_slate(m):
    with m.at(0, .03, 0, rx=-10):
        m.box((0, 0, 0), (.26, .03, .34), IRON, b=.01); m.box((0, .017, 0), (.21, .005, .27), SCREEN, b=0)


@reg
def c_book(m):
    for i in range(3):
        with m.at(0, .04 + i * .075, 0, ry=i * 17):
            m.box((0, 0, 0), (.26, .07, .34), M(['#5a1e16', '#2e3a22', '#3a2a1a'][i], .6, 0, 'leather'), b=.008); m.box((.01, 0, 0), (.25, .05, .345), PAPER, b=0)


@reg
def c_relic(m):
    m.box((0, .03, 0), (.36, .06, .36), RED, b=.02)
    m.rock((0, .2, 0), (.1, .14, .1), glow('#ffc060', .8), seed=4, sub=1, amp=.3, flat=True)
    with m.at(0, .2, 0, rx=70): m.torus((0, 0, 0), .16, .012, GOLD, 16, 4)


@reg
def c_device(m):
    m.box((0, .15, 0), (.45, .3, .32), BRASS, b=.03); m.cyl((-.08, .17, .16), (-.08, .17, .18), .09, .09, AMBER, 12)
    for i in range(3): m.cyl((.08 + i * .05, .3, 0), (.08 + i * .05, .45, 0), .02, .02, glow('#80d0ff', .8), 6)
    m.tube([(.22, .1, 0), (.4, .02, .1), (.5, .02, .3)], .015, RUBBER, 4)


@reg
def c_weapon(m):
    with m.at(0, .03, 0, rz=90, rx=30):
        m.box((0, .07, .07), (.045, .075, .26), DARK, b=.008); m.box((0, 0, -.02), (.035, .12, .05), LEATH, b=.005); m.box((0, .11, .07), (.03, .01, .2), GOLD, b=0)


@reg
def c_bottle(m):
    G_ = M('#2a4a2a', .1, .3, 'glass')
    m.lathe([(0, 0), (.06, 0), (.065, .2), (.02, .28), (.02, .36), (0, .36)], G_, 10)
    m.lathe([(.067, .07), (.067, .15)], PAPER, 10, cap=False)
    m.lathe([(.04, 0), (.005, .02), (.005, .1), (.04, .13), (.045, .2)], M('#a0b0b0', .1, .5, 'glass'), 8, c=(.15, 0, .05))


@reg
def c_gear(m):
    m.box((0, .18, 0), (.5, .36, .32), cloth('#4a4636'), b=.08, seg=2); m.box((0, .2, .17), (.3, .2, .06), cloth('#3a3628'), b=.02)
    with m.at(0, .42, 0, rz=90): m.cyl((0, -.28, 0), (0, .28, 0), .08, .08, cloth('#5a2a20'), 8)


@reg
def c_mark(m):
    m.ao = 0
    for i in range(7):
        a = i * 2.4; r = .05 + i * .08; s = .16 + .14 * random.random()
        with m.at(math.cos(a) * r, .012 + i * .001, math.sin(a) * r, ry=i * 50):
            pts = [(math.cos(t) * s * (1 + .4 * noise.noise(Vector((math.cos(t) * 1.5, math.sin(t) * 1.5, i)))), 0, math.sin(t) * s * .7 * (1 + .4 * noise.noise(Vector((math.cos(t), math.sin(t), i + 9))))) for t in np.linspace(0, TAU, 13)[:-1]]
            m.add([(0, 0, 0)] + pts, [(0, 1 + (k + 1) % 12, 1 + k) for k in range(12)], M('#24100c', .35))


@reg
def c_body(m):
    """A shrouded form."""
    S_ = cloth('#8a8478')
    m.blob([(0, .12, -.75, .13, .12, .14), (0, .14, -.35, .26, .15, .3), (0, .12, .1, .2, .13, .25), ('c', (.1, .1, .2), (.12, .08, .85), .1, .08), ('c', (-.1, .1, .2), (-.12, .08, .85), .1, .08)], S_, res=.05, target=700, disp=.015, freq=8)
    m.grid(lambda u, v: ((u - .5) * 1.0, .02 + .01 * math.sin(u * 20 + v * 9), (v - .5) * 2.1), 6, 8, shade(S_, .8))


@reg
def c_window(m):
    """A free-standing casement, set in a fragment of wall."""
    W_ = weather(STONE, 3)
    for s in (-1, 1): m.box((s * .85, 1.4, 0), (.4, 2.8, .4), W_, b=.04)
    m.box((0, .35, 0), (2.1, .7, .4), W_, b=.04); m.box((0, .74, .05), (1.7, .1, .55), STONEL, b=.02)
    m.prism([(-1.05, 2.8), (1.05, 2.8), (1.05, 3.0), (0, 3.5), (-1.05, 3.0)], .4, W_, b=.03)
    m.prism([(-.66, .78), (.66, .78), (.66, 2.8), (0, 3.2), (-.66, 2.8)], .04, glow('#7f9cba', .3))
    for x in (-.33, 0, .33): m.box((x, 1.9, .03), (.04, 2.3, .05), IRON, b=0)
    for y in (1.3, 1.8, 2.3, 2.8): m.box((0, y, .03), (1.3, .04, .05), IRON, b=0)


@reg
def c_scorch(m):
    """Blast scar with debris."""
    m.ao = 0
    pts = [(math.cos(t) * (.8 + .35 * noise.noise(Vector((math.cos(t) * 2, math.sin(t) * 2, 1)))), .012, math.sin(t) * (.8 + .35 * noise.noise(Vector((math.cos(t) * 2, math.sin(t) * 2, 1))))) for t in np.linspace(0, TAU, 21)[:-1]]
    m.add([(0, .015, 0)] + pts, [(0, 1 + (k + 1) % 20, 1 + k) for k in range(20)], lambda p, n: M('#0c0a09' if abs(p[0]) + abs(p[2]) < .01 else '#2a2420', .95))
    for i in range(9):
        a = i * 2.4; r = .2 + i * .08; s = random.uniform(.05, .14)
        m.crag((math.cos(a) * r, s * .4, math.sin(a) * r), (s * 1.3, s * .7, s), M('#3a3430', .9, 0, 'rock'), seed=i, sub=1, cuts=4)


@reg
def c_glyph(m):
    """A sign cut or chalked into the ground."""
    m.ao = 0; G_ = (*TINTG[:6], .35)
    m.torus((0, .015, 0), .7, .025, G_, 32, 3); m.torus((0, .015, 0), .52, .015, G_, 28, 3)
    for i in range(8):
        a = i / 8 * TAU; L = .5 if i % 2 else .95
        with m.at(ry=math.degrees(a)):
            m.box((0, .015, L / 2 + .1), (.035, .01, L - .1), G_, b=0)
            if i % 2 == 0: m.top([(-.08, L), (.08, L), (0, L + .14)], .01, G_, y=.015)
            m.box((.12, .015, .61), (.08, .01, .03), G_, b=0)


@reg
def c_hatch(m):
    """A forced floor hatch."""
    m.box((0, .04, 0), (1.5, .08, 1.5), IRON, b=.02); m.box((0, .082, 0), (1.2, .005, 1.2), M('#050505', 1), b=0)
    m.box((0, .086, 0), (1.0, .004, 1.0), (*TINTG[:6], .12), b=0)
    with m.at(.9, .06, -.9, ry=-30, rz=6): m.box((0, 0, .62), (1.24, .07, 1.24), paint('#4a4e50'), b=.02); m.box((0, .05, .62), (.9, .04, .1), IRON, b=0); m.box((0, .05, .62), (.1, .04, .9), IRON, b=0)
    for i in range(3): m.cyl((.5 + i * .12, .08, .5 - i * .2), (.5 + i * .12, .1, .5 - i * .2), .06, .06, SEAL, 8)


@reg
def c_tracks(m):
    """Footprints and drag marks."""
    m.ao = 0
    for i in range(8):
        x = (.13 if i % 2 else -.13) + .05 * math.sin(i); z = -1.2 + i * .34
        with m.at(x, .012, z, ry=8 if i % 2 else -8):
            m.lathe([(.06, 0), (0, .003)], M('#1c1814', .6), 8, sz=1.7, c=(0, 0, .06)); m.lathe([(.045, 0), (0, .003)], M('#1c1814', .6), 8, sz=1.2, c=(0, 0, -.1))


@reg
def icecar(m):
    """Hubris ice-car: twenty metres of rust-red arrowhead on runners and spiked tracks."""
    H = M('#7a3420', .6, .35, 'hull'); H2 = M('#4a2a20', .6, .4, 'hull')
    m.hull([(-9, 2.2, 1.4, 2.6), (-7, 2.8, 1.8, 2.8), (2, 2.8, 1.8, 2.8), (6, 2.0, 1.2, 2.3), (10, .3, .3, 1.5)], H, 12, 4, smooth=35)
    m.hull([(-6, 1.8, .8, 4.8), (0, 1.8, .9, 4.9), (3, 1.2, .5, 4.5)], H2, 10, 4, smooth=35)
    m.hull([(1.2, 1.75, .35, 5.0), (2.6, 1.4, .3, 4.75)], glow('#ffb060', .5), 10, 4)
    m.side([(5, 1.0), (11.5, .6), (9, 2.0), (5, 2.2)], .5, IRON, b=.05)
    for s in (-1, 1):
        # track pod
        m.side([(-8.5, .2), (-1, .2), (-.2, 1.0), (-1, 1.9), (-8.5, 1.9), (-9.3, 1.0)], 1.3, RUBBER, x=s * 2.9, b=.1)
        for i in range(10):
            z = -8.4 + i * .8; m.box((s * 2.9, 1.95, z), (1.4, .12, .2), IRON, b=0); m.box((s * 2.9, .12, z), (1.4, .12, .2), IRON, b=0)
        for i in range(5): m.cyl((s * 3.5, 1.0, -8 + i * 1.65), (s * 3.65, 1.0, -8 + i * 1.65), .6, .55, IRON, 10)
        m.box((s * 2.95, 2.25, -4.7), (1.6, .2, 9.4), H2, b=.05)
        # runner
        m.tube([(s * 1.8, .1, 2), (s * 1.8, .1, 7), (s * 1.7, .4, 8.5), (s * 1.5, 1.2, 9.3)], .16, STEEL, 6, sq=.4)
        for z in (3.5, 6.5): m.cyl((s * 1.8, .15, z), (s * 1.5, 1.6, z), .14, .14, IRON, 6)
        for i in range(6): m.box((s * 2.82, 3.3, -6 + i * 1.4), (.08, .5, .9), glow('#ffb060', .6), b=0)
        m.cyl((s * 1.2, 4.5, -6.5), (s * 1.2, 7, -7), .35, .3, IRON, 8)
        m.ball((s * 1.3, 2.6, 7.6), .3, glow('#fff0c8', 1), 8, 6)
    m.cyl((0, 5.6, -3), (0, 8.5, -3.5), .06, .03, IRON, 4); m.ball((0, 8.5, -3.5), .12, glow('#ff3020', 1), 6, 4)


@reg
def onlooker(m):
    """A distant spectator, cheap enough to repeat."""
    m.ao = 0
    f = effigy.Figure('m5', 'idle', 1.5); f.wear(keep=None)
    P, N, I = f.mesh(); P = P - [f.T[0][0], 0, f.T[0][2]]
    m.raw(P, N, I, lambda p, n: M('#8a6a58', .8) if p[1] > 1.56 else TINTC, target=260, weld=5e-3)


@reg
def bale(m):
    """Round straw bale."""
    S_ = M('#a88a50', .95, 0, 'cloth')
    col = lambda p, n: shade(S_, .85 + .25 * noise.noise(Vector(p) * 4) + .08 * math.sin(math.hypot(p[1] - .9, p[2]) * 30))
    with m.at(0, .9, 0, rz=90):
        prof = [(0, -.8), (.2, -.81), (.4, -.82), (.6, -.81), (.8, -.8), (.9, -.7), (.92, -.3), (.93, 0), (.92, .3), (.9, .7), (.8, .8), (.6, .81), (.4, .82), (.2, .81), (0, .8)]
        m.lathe(prof, col, 20, smooth=60)
        for y in (-.4, .4): m.torus((0, y, 0), .925, .015, M('#5a4028', .9), 20, 3)


@reg
def pebbles(m):
    m.ao = 0
    for i in range(6):
        a = i * 2.4; r = .15 + i * .12; s = random.uniform(.06, .16) * (1.4 - i * .12)
        m.crag((math.cos(a) * r, s * .2, math.sin(a) * r), (s * 1.3, s * .8, s), M('#6e6a64', .9, 0, 'rock'), seed=i + 20, sub=1, cuts=4, smooth=50)


run(REG, 'sets.bin')
