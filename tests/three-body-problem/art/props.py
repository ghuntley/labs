"""Props particular to The Three-Body Problem, modelled in Blender and built through models.py."""
import math, random
import numpy as np
from mathutils import Vector, Matrix, Euler

REG = {}
G = ['']
TAU = math.tau
BOOKS = ['book1', 'book2', 'book3', 'book4', 'book5']


def group(g): G[0] = g


def model(name=None, ao=.6):
    def deco(f):
        REG.setdefault(G[0], []).append((name or f.__name__, ao, f)); return f
    return deco


def legs4(m, mat, x, z, h, r=.025, sq=True):
    for sx in (1, -1):
        for sz in (1, -1):
            if sq: m.box(mat, (sx * x, h / 2, sz * z), (r * 2, h, r * 2), .004, seg=1)
            else: m.cyl(mat, (sx * x, 0, sz * z), (sx * x, h, sz * z), r, n=8)


def around(n, r, y=0, a0=0):
    return [(math.sin(a0 + i / n * TAU) * r, y, math.cos(a0 + i / n * TAU) * r) for i in range(n)]


def moved(m, start, mx):
    """Transform everything added to the current part since `start`."""
    for ob, _ in m.parts[m.cur][start:]:
        ob.data.transform(mx); ob.data.update()


def mark(m): return len(m.parts[m.cur])
def T(x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1):
    return Matrix.Translation((x, y, z)) @ Euler([math.radians(a) for a in (rx, ry, rz)], 'YXZ').to_matrix().to_4x4() @ Matrix.Scale(s, 4)


def dish(m, R, depth, mat='white', back='steel', n=32, ribs=12, feed=True, lo=False):
    """A parabolic reflector opening along +y with its vertex at the origin."""
    f = R * R / (4 * depth); y = lambda r: r * r / (4 * f)
    prof = [(R * t, y(R * t)) for t in np.linspace(0, 1, 6 if lo else 10)]
    th = R * .012
    m.lathe(mat, prof + [(r, h - th) for r, h in prof[::-1]], n=n, smooth=60)
    m.ring(back, (0, depth, 0), R, R * .012, n=n, k=4)
    if not lo:
        for k in (.4, .7): m.ring(back, (0, y(R * k) - R * .03, 0), R * k, R * .008, n=n, k=4)
    for i in range(ribs):
        a = i / ribs * TAU; c, s = math.cos(a), math.sin(a)
        P = lambda t, d=0: (c * R * t, y(R * t) - d, s * R * t)
        low = lambda t: P(t, R * .16 * (1 - t) + R * .02)
        w = R * .008
        m.cyl(back, low(.15), low(.98), w, n=4)
        if not lo:
            for t0, t1 in ((.15, .42), (.42, .7), (.7, .98)):
                m.cyl(back, low(t0), P(t1, th), w * .7, n=4); m.cyl(back, P(t0, th), low(t0), w * .7, n=4)
    if feed:
        F = (0, f, 0)
        for i in range(4):
            a = i / 4 * TAU + .78; r = R * .62
            m.cyl(back, (math.cos(a) * r, y(r), math.sin(a) * r), F, R * .01, n=5)
        m.cyl(back, (0, f - R * .08, 0), (0, f + R * .04, 0), R * .03, R * .07, 10)
        m.cyl('dark', (0, 0, 0), (0, R * .12, 0), R * .06, R * .04, 10)
    return f


# ================================================================ small things
group('hand')


@model(ao=0)
def pipe(m):
    m.lathe('walnut', [(0, 0), (.014, 0), (.02, .02), (.019, .045), (.013, .045), (0, .03)], (0, 0, .06), n=12)
    m.tube('ebony', [(0, .012, .05), (0, .015, 0), (0, .03, -.06)], [.008, .006, .004], 6)


@model(ao=.3)
def piperack(m):
    m.box('walnut', (0, .01, 0), (.3, .02, .1), .005); m.box('walnut', (0, .08, -.03), (.3, .14, .015), .004)
    for i in range(5): m.box('walnut', (-.12 + i * .06, .13, 0), (.012, .015, .06), 0)


@model(ao=0)
def camera(m):
    m.box('black', (0, .04, 0), (.14, .075, .04), .006); m.box('chrome', (0, .085, 0), (.14, .02, .04), .004)
    m.cyl('black', (0, .045, .02), (0, .045, .07), .03, n=16); m.cyl('glass', (0, .045, .07), (0, .045, .072), .022, n=16)


@model(ao=0)
def book(m):
    m.box('matte', (0, .018, 0), (.15, .036, .22), .004); m.box('paper', (.004, .018, 0), (.146, .028, .21), 0)


@model(ao=0)
def books(m):
    rr = random.Random(3); y = 0
    for i in range(6):
        h = rr.uniform(.03, .05); m.box(rr.choice(BOOKS), (rr.uniform(-.02, .02), y + h / 2, 0), (.2, h, .27), .003, rot=(0, rr.uniform(-15, 15), 0), seg=1); y += h


@model(ao=0)
def birchbook(m):
    m.box('birch', (0, .012, 0), (.16, .024, .22), .004)
    for i in range(6): m.box('bark', ((i % 3 - 1) * .045, .0245, -.08 + i * .03), (.04, .001, .006), 0)


@model(ao=0)
def thermos(m):
    m.lathe('red', [(0, 0), (.065, 0), (.065, .28), (.04, .33), (.035, .36), (0, .36)], n=16); m.cyl('chrome', (0, .36, 0), (0, .39, 0), .04, n=12)
    m.tube('chrome', [(.065, .25, 0), (.1, .22, 0), (.1, .1, 0), (.065, .07, 0)], .007, 5)


@model(ao=0)
def teapot(m):
    m.ball('porcelain', (0, .06, 0), (.08, .065, .08), 14); m.ball('porcelain', (0, .125, 0), .015, 8)
    m.tube('porcelain', [(.07, .05, 0), (.11, .08, 0), (.13, .11, 0)], [.018, .012, .008], 6)
    m.tube('porcelain', [(-.07, .09, 0), (-.12, .08, 0), (-.11, .04, 0), (-.07, .03, 0)], .008, 5)
    for x, z in ((.2, .12), (-.15, .16), (.05, .22)): m.lathe('porcelain', [(0, 0), (.022, 0), (.035, .045), (.03, .045), (0, .01)], (x, 0, z), n=12)


@model(ao=0)
def bottles(m):
    for i, (x, z, c) in enumerate(((0, 0, 'green'), (.1, .05, 'crystal'), (-.08, .08, 'varnish'))):
        m.lathe(c, [(0, 0), (.035, 0), (.037, .16), (.014, .22), (.013, .28), (0, .28)], (x, 0, z), n=10)
    m.lathe('varnish', [(0, 0), (.035, 0), (.037, .16), (.014, .22), (.013, .28), (0, .28)], (.05, .037, -.12), axis='x', n=10)


@model(ao=0)
def meal(m):
    for x, z in ((-.2, .1), (.2, -.08)):
        m.lathe('porcelain', [(0, 0), (.04, 0), (.08, .06), (.075, .06), (0, .015)], (x, 0, z), n=14); m.cyl('wood', (x, .03, z), (x + .01, .03, z), .07, n=12)
    m.lathe('porcelain', [(0, 0), (.08, 0), (.13, .02), (0, .01)], (0, 0, -.12), n=16)
    for i in range(6): m.ball('bone', (math.cos(i) * .06, .03, -.12 + math.sin(i) * .06), (.03, .018, .018), 8)
    m.lathe('crystal', [(0, 0), (.035, 0), (.037, .16), (.014, .22), (.013, .28), (0, .28)], (.05, 0, .15), n=10)
    for x in (-.1, .25): m.cyl('crystal', (x, 0, .2), (x, .05, .2), .02, .025, 8)


@model(ao=0)
def rotary(m):  # desk telephone
    m.box('black', (0, .04, 0), (.2, .08, .2), .02, taper=(.7, .6, -.03)); m.cyl('white', (0, .07, .06), (0, .085, .075), .05, n=14)
    m.tube('black', [(-.11, .1, -.04), (-.08, .13, -.04), (.08, .13, -.04), (.11, .1, -.04)], [.03, .018, .018, .03], 8)


@model(ao=0)
def oilamp(m):
    m.lathe('brass', [(0, 0), (.06, 0), (.07, .05), (.03, .1), (.03, .12)], n=14); m.lathe('warmlamp', [(.03, .12), (.05, .18), (.025, .28), (.025, .32), (0, .32)], n=14)


@model(ao=0)
def vsuit(m):  # gaming helmet
    m.ball('gloss', (0, .13, 0), (.12, .13, .14), 18); m.ball('cyan', (0, .14, .06), (.105, .04, .09), 14); m.ring('dark', (0, .04, 0), .1, .02, n=18, k=6)


@model(ao=0)
def goggles(m):
    m.box('black', (0, .02, 0), (.3, .04, .2), .01)
    for s in (1, -1): m.cyl('dark', (s * .04, .07, -.03), (s * .04, .07, .06), .035, .04, 12); m.cyl('lred', (s * .04, .07, .06), (s * .04, .07, .063), .03, n=12)


@model(ao=0)
def basket(m):
    m.lathe('straw', [(0, 0), (.15, 0), (.22, .22), (.21, .22), (.14, .02), (0, .02)], n=16)
    m.tube('straw', [(math.cos(a) * .2, .2 + math.sin(a) * .2, 0) for a in np.linspace(0, math.pi, 9)], .012, 5)
    for i, c in enumerate(('leaf2', 'red', 'leaf', 'orange', 'leaf2')): m.ball(c, (math.cos(i * 1.3) * .1, .2, math.sin(i * 1.3) * .1), .07, 8)


@model(ao=0)
def casings(m):
    rr = random.Random(2)
    for i in range(7):
        x, z, a = rr.uniform(-.4, .4), rr.uniform(-.3, .3), rr.uniform(0, 6)
        m.cyl('brass', (x, .008, z), (x + math.cos(a) * .03, .008, z + math.sin(a) * .03), .008, n=6)
    for x, z in ((.5, .2), (-.4, -.4)): m.box('yellow', (x, .05, z), (.08, .1, .02), 0, taper=(1, .2))


@model(ao=0)
def hourglass(m):
    for y in (0, .5): m.cyl('wood', (0, y, 0), (0, y + .03, 0), .14, n=14)
    for p in around(3, .12): m.cyl('wood', p, (p[0], .5, p[2]), .012, n=6)
    m.lathe('straw', [(0, .03), (.1, .05), (.1, .12), (.015, .265), (.06, .33), (.1, .39), (.1, .48), (0, .5)], n=14)


@model(ao=0)
def scroll(m):
    m.box('manila', (0, .004, 0), (.5, .006, .3), 0)
    for s in (1, -1): m.cyl('wood', (s * .26, .02, -.18), (s * .26, .02, .18), .02, n=8)


@model(ao=0)
def flag(m):  # a signal flag on a short staff; origin at the grip
    m.cyl('wood', (0, -.2, 0), (0, .9, 0), .012, n=5); m.box('cloth', (.25, .72, 0), (.5, .34, .01), 0)


@model(ao=0)
def cue(m): m.cyl('oak', (0, 0, -.7), (0, 0, .7), .015, .006, 8); m.cyl('ebony', (0, 0, -.7), (0, 0, -.3), .016, .013, 8)


@model(ao=0)
def poolball(m): m.ball('paint', (0, 0, 0), .04, 16)


# ================================================================ rooms
group('home')


@model()
def piano(m):
    m.box('ebony', (0, .65, -.1), (1.5, 1.3, .4), .015); m.box('ebony', (0, 1.31, -.08), (1.56, .04, .46), .01)
    m.box('ebony', (0, .68, .22), (1.5, .1, .3), .01); m.box('porcelain', (0, .745, .25), (1.3, .03, .16), .003)
    for i in range(36):
        if i % 7 not in (2, 6): m.box('ebony', (-.63 + i * .036, .765, .21), (.018, .02, .09), 0)
    for s in (1, -1): m.box('ebony', (s * .7, .32, .3), (.07, .64, .07), .01); m.box('walnut', (s * .35, 1.0, .105), (.5, .36, .01), .005)
    m.box('ebony', (0, .48, .75), (.7, .06, .34), .01); legs = [(sx * .3, .75 + sz * .13) for sx in (1, -1) for sz in (1, -1)]
    for x, z in legs: m.box('ebony', (x, .23, z), (.04, .46, .04), .005, seg=1)


@model()
def pooltable(m):  # cloth at y = .8, 2.2 x 1.1 inside the cushions
    m.box('walnut', (0, .68, 0), (2.5, .2, 1.4), .03); m.box('felt', (0, .79, 0), (2.24, .02, 1.14), 0)
    for s in (1, -1):
        m.box('walnut', (0, .81, s * .64), (2.52, .08, .14), .02); m.box('walnut', (s * 1.19, .81, 0), (.14, .08, 1.42), .02)
        m.box('felt', (0, .815, s * .565), (2.1, .04, .03), .005, seg=1); m.box('felt', (s * 1.115, .815, 0), (.03, .04, 1.0), .005, seg=1)
        for x in (-1.1, 0, 1.1): m.cyl('void', (x, .79, s * .56), (x, .852, s * .56), .075, n=14)
    for x in (-1.0, 0, 1.0):
        for s in (1, -1): m.lathe('walnut', [(0, 0), (.07, 0), (.09, .1), (.06, .3), (.1, .5), (.1, .6)], (x, 0, s * .5), n=10)


@model()
def stove(m):  # cast-iron stove with a flue
    m.lathe('iron', [(0, .15), (.22, .15), (.28, .4), (.24, .7), (.26, .74), (0, .76)], n=16)
    for p in around(3, .18): m.cyl('iron', p, (p[0], .2, p[2]), .025, n=6)
    m.box('ember', (0, .42, .265), (.16, .1, .02), 0); m.cyl('iron', (0, .74, 0), (0, 3.2, 0), .07, n=10)
    for y in (1.4, 2.2): m.ring('iron', (0, y, 0), .075, .012, n=12, k=4)


@model()
def woodtable(m):
    m.box('wood', (0, .75, 0), (1.3, .05, .8), .01); legs4(m, 'wood', .58, .33, .73, .03)
    for s in (1, -1): m.box('wood', (0, .66, s * .33), (1.16, .12, .03), 0); m.box('wood', (s * .58, .2, 0), (.03, .04, .66), 0)


@model()
def wooddesk(m):
    m.box('wood', (0, .76, 0), (1.4, .05, .7), .01); legs4(m, 'wood', .64, .3, .74, .03)
    m.box('wood', (.4, .55, 0), (.45, .38, .62), .01)
    for y in (.46, .64): m.box('wood2', (.4, y, .315), (.4, .15, .02), .005, seg=1); m.ball('brass', (.4, y, .33), .015, 6)
    m.box('wood', (-.2, .68, 0), (.8, .1, .62), .005, seg=1)


@model()
def stool(m):
    m.cyl('wood', (0, .42, 0), (0, .46, 0), .18, n=14)
    for p in around(4, .16, 0, .78): m.cyl('wood', p, (p[0] * .6, .43, p[2] * .6), .018, n=6)


@model()
def woodchair(m):
    m.box('wood', (0, .45, 0), (.44, .04, .42), .008); legs4(m, 'wood', .19, .18, .44, .02)
    for s in (1, -1): m.box('wood', (s * .19, .7, -.19), (.04, .5, .04), .005, seg=1)
    for y in (.7, .88): m.box('wood', (0, y, -.19), (.4, .09, .025), .005, seg=1)


@model()
def plankbed(m):
    m.box('wood', (0, .4, 0), (.95, .08, 2.0), .01); legs4(m, 'wood', .43, .95, .4, .04)
    m.box('canvas', (0, .48, 0), (.9, .1, 1.95), .04); m.rough(m.box('cloth', (0, .56, .25), (.92, .1, 1.4), .04, seg=3), .015, .3, 3)
    m.box('linen', (0, .58, -.75), (.55, .12, .3), .05, seg=3)


@model()
def bunk(m):
    for y in (.4, 1.4):
        m.box('iron', (0, y, 0), (.9, .05, 1.95), .01); m.box('canvas', (0, y + .07, 0), (.86, .1, 1.9), .03); m.box('cloth', (0, y + .14, .3), (.86, .08, 1.2), .03)
    legs4(m, 'iron', .45, .97, 1.8, .02, False)


@model()
def kang(m):  # heated brick bed
    m.box('clay', (0, .3, 0), (3.0, .6, 2.0), .02); m.box('wood', (0, .6, 1.0), (3.04, .08, .1), .01); m.box('straw', (0, .615, 0), (2.9, .03, 1.9), 0)
    for i, c in enumerate(('red', 'book2', 'book4')): m.box(c, (-1.0, .7 + i * .14, -.6), (.8, .14, .55), .05, seg=2)
    m.rough(m.box('red', (.5, .68, .1), (1.4, .1, 1.5), .04, seg=3), .02, .4, 3)
    m.box('wood', (.9, .78, -.5), (.6, .03, .4), .005)
    for sx in (1, -1):
        for sz in (1, -1): m.box('wood', (.9 + sx * .26, .7, -.5 + sz * .16), (.04, .15, .04), 0)
    m.box('void', (-1.0, .2, 1.005), (.3, .25, .01), 0)


@model()
def stumpdesk(m):
    for x, z, r in ((-.45, 0, .28), (.1, -.05, .32), (.6, .05, .25)):
        m.rough(m.cyl('bark', (x, 0, z), (x, .74, z), r * 1.15, r, 14), .02, .2, 2); m.cyl('log', (x, .74, z), (x, .76, z), r, n=16)
        m.ring('wood2', (x, .761, z), r * .6, .006, n=16, k=3); m.ring('wood2', (x, .761, z), r * .3, .006, n=12, k=3)


@model()
def stumpstool(m): m.rough(m.cyl('bark', (0, 0, 0), (0, .44, 0), .24, .2, 12), .015, .2); m.cyl('log', (0, .44, 0), (0, .455, 0), .2, n=14)


@model()
def roundtable(m):
    m.cyl('walnut', (0, .72, 0), (0, .76, 0), .6, n=28, bevel=.01); m.lathe('walnut', [(0, 0), (.3, 0), (.25, .05), (.06, .12), (.05, .6), (.15, .72)], n=14)


@model()
def chest(m):
    m.box('lacquer', (0, .3, 0), (1.1, .6, .55), .015); m.box('lacquer', (0, .62, 0), (1.14, .06, .58), .01); m.cyl('brass', (0, .5, .275), (0, .5, .285), .08, n=14)
    for s in (1, -1): m.box('brass', (s * .5, .3, .278), (.06, .6, .01), 0)


@model()
def wardrobe(m):
    m.box('wood', (0, 1.0, 0), (1.2, 2.0, .6), .015)
    for s in (1, -1): m.box('wood2', (s * .29, 1.05, .305), (.54, 1.7, .02), .008, seg=1); m.box('brass', (s * .05, 1.05, .325), (.02, .14, .02), 0)


@model()
def darkbench(m):  # enlarger and trays
    m.box('wood', (0, .88, 0), (1.8, .05, .7), .01); legs4(m, 'wood', .85, .3, .86, .025)
    m.box('black', (-.5, .92, 0), (.45, .03, .5), .005); m.cyl('chrome', (-.5, .92, -.2), (-.5, 1.7, -.2), .02, n=8)
    m.box('black', (-.5, 1.45, -.02), (.16, .22, .18), .02); m.cyl('black', (-.5, 1.34, -.02), (-.5, 1.26, -.02), .04, n=12)
    for i, c in enumerate(('white', 'red', 'beige')): m.box(c, (.05 + i * .3, .93, .05), (.26, .05, .34), .005, seg=1); m.box('glass', (.05 + i * .3, .956, .05), (.22, .005, .3), 0)
    m.cyl('lred', (.7, 1.5, -.3), (.7, 1.5, -.2), .07, n=12)


@model()
def counter(m):  # diner counter
    m.box('tileg', (0, .5, 0), (3.0, 1.0, .6), .02); m.box('steel', (0, 1.02, 0), (3.1, .05, .7), .01)
    for i in range(3):
        for j in range(3 - i % 2): m.cyl('bamboo', (-1 + i * .5, 1.05 + j * .12, 0), (-1 + i * .5, 1.16 + j * .12, 0), .22, n=16)
    m.lathe('steel', [(0, 1.05), (.25, 1.05), (.27, 1.4), (.25, 1.4), (0, 1.35)], (.8, 0, 0), n=16)


@model()
def bucket(m): m.lathe('steel', [(0, 0), (.12, 0), (.16, .3), (.15, .3), (.11, .01), (0, .01)], n=14); m.tube('steel', [(math.cos(a) * .16, .3 + math.sin(a) * .14, 0) for a in np.linspace(0, math.pi, 7)], .005, 4)


@model()
def blackboard(m):
    for s in (1, -1): m.box('wood', (s * 1.25, 1.0, 0), (.06, 2.0, .06), .005); m.box('wood', (s * 1.25, .03, 0), (.08, .06, .6), .005)
    m.box('wood', (0, 1.45, 0), (2.5, 1.25, .05), .01); m.box('wood', (0, .82, .06), (2.4, .03, .1), 0)


# ================================================================ Red Coast and the laboratories
group('base')


def dials(m, rr, x0, x1, y0, y1, z, n=8):
    for i in range(n):
        x, y = rr.uniform(x0, x1), rr.uniform(y0, y1); q = rr.random()
        if q < .35: m.cyl('black', (x, y, z), (x, y, z + .02), .045, n=12); m.cyl('paper', (x, y, z + .02), (x, y, z + .023), .036, n=12)
        elif q < .7: m.cyl('black', (x, y, z), (x, y, z + .03), .02, .016, 8)
        else: m.box(rr.choice(['lred', 'lgreen', 'amber']), (x, y, z + .008), (.025, .025, .016), 0)


@model()
def mainframe(m):  # tape cabinet
    m.box('enamel', (0, 1.0, 0), (.9, 2.0, .7), .015); m.box('dark', (0, 1.45, .352), (.78, .8, .01), 0)
    for s in (1, -1):
        m.part('reel' + ('l' if s > 0 else 'r'), (s * .19, 1.55, .37))
        m.cyl('alloy2', (s * .19, 1.55, .36), (s * .19, 1.55, .38), .16, n=20); m.cyl('leather', (s * .19, 1.55, .38), (s * .19, 1.55, .385), .11, n=16)
        for i in range(3): m.box('dark', (s * .19, 1.55, .388), (.2, .03, .005), 0, rot=(0, 0, i * 60))
    m.part('body'); rr = random.Random(5)
    for i in range(16): m.box(rr.choice(['amber', 'lred', 'white', 'lgreen']), (-.3 + (i % 8) * .085, .95 - (i // 8) * .06, .355), (.05, .03, .01), 0)
    for i in range(6): m.box('dark', (0, .2 + i * .06, .352), (.6, .02, .01), 0)


@model()
def rcconsole(m):  # 1970s control desk
    rr = random.Random(8)
    m.extrude('enamel', [(-.45, 0), (.2, 0), (.2, .7), (.45, .74), (.45, .8), (.05, .95), (-.05, 1.5), (-.45, 1.5)], 2.0, bevel=.02)
    m.box('dark', (0, 1.22, -.005), (1.8, .46, .02), 0, rot=(-10, 0, 0))
    for x in (-.6, 0):
        m.cyl('black', (x, 1.22, -.02), (x, 1.22, .04), .17, n=20); m.cyl('phosphor', (x, 1.22, .04), (x, 1.22, .045), .14, n=20)
    dials(m, rr, .3, .85, 1.05, 1.4, .0, 12)
    for i in range(20): m.box(rr.choice(['black', 'black', 'red', 'white', 'amber']), (-.85 + i * .09, .885, .24), (.05, .04, .08), 0, rot=(20, 0, 0))
    for i in range(10): m.cyl('chrome', (-.8 + i * .18, .84, .36), (-.8 + i * .18, .89, .38), .008, n=5)


@model()
def redkey(m):  # the transmit key under its cover
    m.box('enamel', (0, .45, 0), (.6, .9, .5), .02); m.box('dark', (0, .92, 0), (.5, .04, .4), .01)
    m.cyl('yellow', (0, .94, 0), (0, .96, 0), .1, n=20); m.lathe('lred', [(0, .96), (.06, .96), (.065, .99), (.04, 1.02), (0, 1.025)], n=18)
    m.box('steel', (0, 1.06, -.14), (.26, .2, .015), .003, rot=(-20, 0, 0))
    for i in range(4): m.box('black', (-.2 + i * .13, .945, .16), (.08, .01, .04), 0, rot=(0, 30, 0))


@model()
def radiocab(m):
    rr = random.Random(12); m.box('enamel', (0, 1.0, 0), (1.0, 2.0, .6), .015)
    for j in range(5):
        y = .3 + j * .36; m.box('alloy2' if j % 2 else 'grey', (0, y, .305), (.88, .32, .02), .005, seg=1); dials(m, rr, -.38, .38, y - .1, y + .1, .315, 6)
        for s in (1, -1): m.box('chrome', (s * .42, y, .33), (.015, .2, .03), 0)


@model()
def dewar(m):
    m.lathe('steel', [(0, .1), (.25, .1), (.32, .25), (.32, 1.1), (.12, 1.35), (.1, 1.5), (0, 1.5)], n=20)
    for y in (.4, .9): m.ring('copper', (0, y, 0), .325, .015, n=20, k=4)
    m.tube('copper', [(0, 1.5, 0), (0, 1.8, 0), (.3, 1.9, 0), (.7, 1.9, 0)], .03, 6); m.ring('red', (.15, 1.6, 0), .07, .01, n=12, k=4)
    for p in around(3, .22): m.cyl('dark', p, (p[0], .15, p[2]), .03, n=6)


@model()
def teletype(m):
    m.box('grey', (0, .35, 0), (.5, .7, .45), .02); m.box('beige', (0, .85, 0), (.7, .3, .6), .04); m.box('black', (0, .9, .33), (.5, .06, .2), .01, rot=(15, 0, 0))
    m.box('paper', (0, 1.1, -.15), (.4, .3, .01), 0, rot=(-20, 0, 0))


@model()
def reactor(m):  # nanofilament reaction chamber
    m.lathe('steel', [(0, .3), (1.1, .3), (1.3, .6), (1.3, 2.6), (1.0, 3.1), (.4, 3.3), (0, 3.3)], n=32)
    m.cyl('dark', (0, 0, 0), (0, .35, 0), 1.5, 1.4, 32)
    for y in (.8, 2.4): m.ring('dark', (0, y, 0), 1.32, .06, n=32, k=6)
    for i in range(6):
        a = i / 6 * TAU; c, s = math.sin(a), math.cos(a)
        m.cyl('dark', (c * 1.2, 1.6, s * 1.2), (c * 1.5, 1.6, s * 1.5), .32, n=18); m.cyl('cyan', (c * 1.5, 1.6, s * 1.5), (c * 1.51, 1.6, s * 1.51), .24, n=18)
        b = a + TAU / 12; c, s = math.sin(b), math.cos(b)
        m.tube('copper', [(c * .8, 3.1, s * .8), (c * 1.2, 3.6, s * 1.2), (c * 1.8, 3.4, s * 1.8), (c * 1.9, 0, s * 1.9)], .05, 6)
    m.cyl('steel', (0, 3.3, 0), (0, 4.2, 0), .3, n=16)
    for i in range(8): m.ring('copper', (0, 3.4 + i * .1, 0), .34, .03, n=16, k=4)


@model()
def orrery(m):  # plinth; the spheres are separate
    m.lathe('dark', [(0, 0), (.7, 0), (.7, .1), (.4, .3), (.3, .9), (.6, 1.05), (.6, 1.1), (0, 1.1)], n=28); m.ring('amber', (0, 1.1, 0), .5, .015, n=28, k=4)


@model(ao=0)
def orb(m): m.ball('chrome', (0, 0, 0), .2, 24)


@model()
def groundcab(m):
    m.box('concrete', (0, .1, 0), (1.0, .2, .7), .02); m.box('enamel', (0, .85, 0), (.8, 1.3, .5), .02); m.box('grey', (0, .85, .26), (.7, 1.2, .03), .01)
    m.box('yellow', (0, 1.2, .28), (.2, .16, .01), 0); m.tube('copper', [(.3, .3, .26), (.4, .1, .5), (.5, .02, 1.2)], .015, 5)


@model()
def ironpost(m):
    m.cyl('iron', (0, 0, 0), (0, 1.0, 0), .07, n=10); m.cyl('iron', (0, 1.0, 0), (0, 1.05, 0), .1, n=10)
    for i in range(4): m.ring('canvas', (0, .7 + i * .03, 0), .09, .018, n=12, k=4)


# ================================================================ the great machines
group('giant')


def antenna(m, R, lo=False):
    """Alt-azimuth radio telescope. The dish turns on part 'dish'."""
    H = R * .95
    m.cyl('concrete', (0, 0, 0), (0, R * .12, 0), R * .5, R * .45, 16 if lo else 32)
    m.ring('dark', (0, R * .13, 0), R * .42, R * .02, n=16 if lo else 32, k=4)
    m.cyl('white', (0, R * .12, 0), (0, R * .4, 0), R * .22, R * .18, 12 if lo else 20)
    for s in (1, -1):
        x = s * R * .3
        m.box('white', (x, R * .62, 0), (R * .08, R * .7, R * .3), R * .01, taper=(1, .4), seg=1)
        if not lo:
            for z in (-1, 1): m.cyl('steel', (x, R * .14, z * R * .3), (x, H, 0), R * .02, n=6)
    m.box('white', (0, R * .42, 0), (R * .7, R * .08, R * .3), R * .01, seg=1)
    m.part('dish', (0, H, 0)); k = mark(m)
    dish(m, R, R * .32, n=20 if lo else 48, ribs=8 if lo else 20, lo=lo)
    m.cyl('steel', (-R * .3, -R * .12, 0), (R * .3, -R * .12, 0), R * .04, n=8)
    m.box('grey', (0, -R * .3, 0), (R * .3, R * .25, R * .3), R * .01, seg=1)
    if not lo: m.box('dark', (0, -R * .5, 0), (R * .2, R * .15, R * .2), R * .01, seg=1)
    moved(m, k, T(0, H + R * .12, 0))
    moved(m, k, T(0, H, 0, rx=40) @ T(0, -H, 0))
    m.part('body')


@model(ao=.5)
def bigdish(m): antenna(m, 20)


@model(ao=0)
def midish(m): antenna(m, 4.5, True)


@model(ao=.4)
def dishbase(m):  # what is left of the footing
    m.cyl('concrete', (0, -.5, 0), (0, .6, 0), 5, 4.6, 24)
    m.ring('rust', (0, .65, 0), 4.0, .12, n=32, k=5)
    rr = random.Random(4)
    for p in around(14, 4.0, .6):
        h = rr.uniform(.3, 2.2); m.cyl('rust', p, (p[0] * .97, .6 + h, p[2] * .97), .08, n=6)
    for i in range(5): m.box('rust', (rr.uniform(-2, 2), .8, rr.uniform(-2, 2)), (rr.uniform(1, 3), .2, .25), .02, rot=(0, rr.uniform(0, 180), rr.uniform(-10, 10)))


def tanker_sec(z, L=200, W=30):
    t = (z + L / 2) / L
    w = W / 2 * (.75 + .25 * min(1, t / .12)) if t < .8 else W / 2 * max(.03, 1 - ((t - .8) / .2) ** 2)
    return w


def hull_ring(z, y0=-8, y1=10, out=0):
    w = tanker_sec(z) + out
    return [(-w * .9, y0, z), (w * .9, y0, z), (w, y0 + min(3, (y1 - y0) / 2), z), (w, y1, z), (-w, y1, z), (-w, y0 + min(3, (y1 - y0) / 2), z)]


def tanker(m):
    """Judgment Day. js/world/slices.js cuts this hull along the same measures."""
    zs = list(np.linspace(-100, 100, 41))
    m.loft('hullc', [hull_ring(z, 2.4, 10) for z in zs], smooth=35); m.loft('keel', [hull_ring(z, -8, 2.4) for z in zs], smooth=35)
    m.loft('white', [hull_ring(z, 8.6, 9.1, .06) for z in zs[1:-1]], smooth=35)
    outline = lambda k, y: [(tanker_sec(z) * k, z) for z in zs] + [(-tanker_sec(z) * k, z) for z in zs[::-1]]
    m.extrude('keel', outline(.95, 10), .2, c=(0, 10.1, 0), plane='xz', bevel=0)
    # forecastle, bulwark and anchors
    bow = [z for z in zs if z >= 75]
    m.loft('hullc', [hull_ring(z, 10, 12.5) for z in bow], smooth=35)
    m.extrude('keel', [(tanker_sec(z) * .93, z) for z in bow[:-1]] + [(-tanker_sec(z) * .93, z) for z in bow[-2::-1]], .2, c=(0, 12.6, 0), plane='xz', bevel=0)
    for s in (1, -1):
        m.box('black', (s * 9.3, 6.5, 84), (1.2, 3, 3), 0, rot=(0, s * 30, 0))
        for z in (-60, -30, 0, 30, 55): m.box('dark', (s * 13, 10.7, z), (1.6, 1.2, 1.2), 0)
        m.cyl('white', (s * 14.4, 11.2, -70), (s * 14.4, 11.2, 60), .1, n=4)
        for z in range(-70, 61, 10): m.cyl('white', (s * 14.4, 10, z), (s * 14.4, 11.2, z), .08, n=4)
        # hatches and vents
        for z in range(-55, 70, 16):
            m.cyl('grey', (s * 8, 10.2, z), (s * 8, 11, z), 1.6, n=10); m.cyl('red', (s * 5, 10.2, z + 6), (s * 5, 13, z + 6), .3, n=6)
    for x in (-3, -1.8, 1.8, 3): m.cyl('grey', (x, 11, -68), (x, 11, 75), .5, n=8)
    for z in range(-60, 75, 20): m.cyl('grey', (-11, 10.8, z), (11, 10.8, z), .35, n=6)
    m.box('white', (0, 12.5, 3), (2, .3, 142), 0)
    for z in range(-65, 75, 10): m.box('grey', (0, 11.2, z), (.4, 2.5, .4), 0)
    # midship manifold and crane
    m.box('grey', (0, 11.5, -20), (22, 1.5, 5), 0)
    m.cyl('yellow', (-9, 10, -26), (-9, 17, -26), .8, n=8); m.box('yellow', (-9, 17.5, -18), (1, 1, 18), 0)
    # bridge aft
    for i in range(5):
        w, d = 24 - i * 2.5, 16 - i
        m.box('white', (0, 11.7 + i * 3.4, -78), (w, 3.4, d), 0)
        m.box('grey', (0, 13.3 + i * 3.4, -78), (w + .8, .2, d + .8), 0)
        for k in range(int(w // 3)):
            x = (k - (int(w // 3) - 1) / 2) * 3
            m.box('glass' if (k + i) % 4 else 'warmlamp', (x, 12.1 + i * 3.4, -78 + d / 2), (2.2 if i == 4 else 1.4, 1.2, .2), 0)
        for s in (1, -1):
            for k in range(4): m.box('glass', (s * w / 2, 12.1 + i * 3.4, -78 - d / 2 + (k + .5) * d / 4), (.2, 1.2, 1.4), 0)
    m.box('white', (0, 25.5, -74), (32, 1, 4), 0)
    for s in (1, -1): m.box('orange', (s * 13, 15, -78), (3, 2.4, 9), .8, seg=1)
    m.cyl('hullc', (0, 10, -90), (0, 32, -90), 3.5, 3, 14); m.cyl('red', (0, 28, -90), (0, 30, -90), 3.25, 3.15, 14)
    m.cyl('white', (0, 27, -80), (0, 34, -80), .5, .25, 8); m.box('white', (0, 31, -80), (7, .4, .4), 0)
    m.cyl('white', (0, 12, 85), (0, 27, 85), .7, .3, 8); m.box('white', (0, 22, 85), (6, .4, .4), 0); m.ball('warmlamp', (0, 27.2, 85), .5, 8)
    # the second Red Coast
    m.cyl('white', (0, 10, 20), (0, 22, 20), 5, 4, 16)
    m.cyl('grey', (0, 10, 20), (0, 12, 20), 7, 7, 16)
    for s in (1, -1):
        m.box('white', (s * 8, 12, 40), (5, 4, 10), 0); m.ball('white', (s * 8, 14, 40), 2.2, 12)
        m.box('white', (s * 3.6, 23, 20), (1.2, 5, 3), 0)
    k = mark(m); dish(m, 16, 5, n=32, ribs=12); moved(m, k, T(0, 24, 20, rx=35))


@model('tanker', ao=.3)
def tanker_(m): tanker(m)


@model(ao=.3)
def pillar(m):  # one post of the zither, 24 m
    m.box('concrete', (0, .6, 0), (4, 1.2, 4), .1); m.cyl('steel', (0, 1, 0), (0, 24, 0), .7, .45, 14)
    for y in range(3, 24, 3): m.ring('dark', (0, y, 0), .72 - y * .01, .08, n=14, k=4)
    for i in range(40): m.box('dark', (.6 - i * .006, 2 + i * .5, 0), (.5, .08, .3), 0)
    for s in (1, -1): m.cyl('dark', (-.5, 16, 0), (-8, 0, s * 5), .05, n=4)


@model(ao=.3)
def starship(m):  # a Trisolaran vessel, 60 long, nose +z
    m.lathe('alien2', [(0, 30), (2, 24), (4.5, 10), (5, -5), (4, -20), (3, -26), (0, -26)], axis='z', n=16)
    for i in range(3):
        a = i / 3 * 360; m.extrude('alien', [(-24, 3), (5, 4), (-18, 13), (-26, 12)], .8, rot=(0, 0, a), bevel=.1, seg=1)
    for z in (-12, -4, 4): m.ring('alien', (0, 0, z), 5.1, .5, 'z', n=16, k=4)
    m.cyl('cyan', (0, 0, -26), (0, 0, -26.5), 2.6, n=14)


@model(ao=0)
def etcher(m):  # small craft that draws the circuits
    m.lathe('chrome', [(0, 3), (.5, 1.5), (.9, 0), (.7, -1.5), (0, -2)], axis='z', n=14)
    m.ring('alien', (0, 0, -.3), 1.5, .12, 'z', n=20, k=5)
    for i in range(3): a = i / 3 * TAU; m.cyl('alien', (0, 0, -.3), (math.cos(a) * 1.5, math.sin(a) * 1.5, -.3), .06, n=4)
    m.ball('cyan', (0, 0, -2), .35, 10)


@model(ao=.3)
def monument(m):  # the Pendulum Monument: two towers 150 tall, bob on part 'bob'
    for s in (1, -1):
        m.box('alien', (s * 40, 75, 0), (14, 150, 18), .8, taper=(.5, .6), seg=1)
        for y in range(15, 150, 15): m.box('alien2', (s * 40, y, 0), (14.6 - y * .047, 1.2, 18.6 - y * .048), .2, seg=1)
        m.cyl('cyan', (s * 32.9, 10, 0), (s * 35.6, 130, 0), .35, n=4)
    m.box('alien', (0, 150, 0), (90, 8, 10), .8, seg=1)
    m.part('bob', (0, 146, 0))
    m.cyl('steel', (0, 146, 0), (0, 50, 0), .3, n=6)
    m.lathe('chrome', [(0, 12), (4, 16), (9, 26), (10, 32), (8, 40), (3, 48), (0, 52)], n=32)


@model(ao=.3)
def swing(m):  # a stone pendulum of Zhao Ge, 40 tall
    for s in (1, -1):
        for z in (1, -1): m.cyl('stone', (s * 9, 0, z * 8), (s * 7, 40, 0), 1.3, .8, 8)
    m.box('stone', (0, 40.5, 0), (18, 2, 2.4), .2, seg=1)
    m.part('bob', (0, 40, 0)); m.cyl('bark', (0, 40, 0), (0, 9, 0), .2, n=5); m.rock('stone', (0, 7, 0), (3, 3.6, 3), 3, 2, .2)


@model(ao=.3)
def collider(m):  # one arc segment of an accelerator, 12 long
    m.cyl('blue', (0, 0, -6), (0, 0, 6), 1.0, n=16)
    for z in (-5.5, 0, 5.5): m.cyl('steel', (0, 0, z - .3), (0, 0, z + .3), 1.15, n=16)
    m.box('dark', (0, -1.4, 0), (1.2, 1, 1), .05, seg=1)


# ================================================================ the ancient world
group('old')


@model()
def throne(m):
    m.box('basalt', (0, .2, 0), (3.2, .4, 2.4), .05); m.box('basalt', (0, .5, -.1), (2.4, .2, 1.8), .04)
    m.box('lacquer', (0, .82, 0), (1.4, .44, .9), .03); m.box('velvet', (0, 1.07, .02), (1.2, .08, .8), .03)
    m.box('lacquer', (0, 1.9, -.45), (1.5, 2.2, .14), .03); m.box('gold', (0, 2.0, -.37), (1.0, 1.3, .03), .01)
    for s in (1, -1):
        m.box('lacquer', (s * .68, 1.25, 0), (.12, .4, .9), .03); m.ball('gold', (s * .68, 1.5, .42), .1, 10)
        m.cyl('gold', (s * .78, 1.0, -.45), (s * .78, 3.2, -.45), .07, n=8); m.ball('gold', (s * .78, 3.25, -.45), .12, 10)
    m.cyl('gold', (0, 2.5, -.36), (0, 2.5, -.33), .3, n=20)


@model()
def cauldron(m):  # a great bronze ding
    m.lathe('bronze', [(0, .9), (.8, .95), (1.4, 1.3), (1.6, 2.0), (1.7, 2.6), (1.75, 2.7), (1.6, 2.7), (1.5, 2.0), (1.2, 1.4), (0, 1.2)], n=28)
    for p in around(3, 1.0): m.cyl('bronze', (p[0] * 1.1, 0, p[2] * 1.1), (p[0], 1.3, p[2]), .16, .24, 10)
    for y, r in ((1.9, 1.59), (2.3, 1.66)): m.ring('patina', (0, y, 0), r, .05, n=28, k=4)
    for s in (1, -1): m.tube('bronze', [(s * 1.65, 2.6, -.4), (s * 1.75, 3.3, -.35), (s * 1.75, 3.3, .35), (s * 1.65, 2.6, .4)], .09, 6)
    for p in around(16, 1.64, 2.1): m.ball('patina', p, .08, 6)
    m.cyl('varnish', (0, 2.3, 0), (0, 2.35, 0), 1.55, n=24)


@model()
def brazier(m):
    for p in around(3, .4): m.cyl('iron', p, (p[0] * .5, 1.0, p[2] * .5), .03, n=6)
    m.lathe('bronze', [(0, .9), (.3, .95), (.45, 1.2), (.42, 1.2), (0, 1.0)], n=16); m.ball('ember', (0, 1.12, 0), (.36, .12, .36), 10)


@model()
def campfire(m):
    for i, p in enumerate(around(9, .6)): m.rock('stone', (p[0], .08, p[2]), (.16, .12, .14), i, 1)
    for i in range(5): a = i * 1.26; m.cyl('bark', (math.cos(a) * .45, .05, math.sin(a) * .45), (0, .45, 0), .06, .04, 6)
    m.ball('ember', (0, .1, 0), (.35, .12, .35), 10)


@model()
def husk(m):  # a dehydrated body, flat as leather
    o = m.blob('husk', [((0, .08, .05), (.2, .07, .3)), ((0, .08, .25), (.24, .07, .12)), ((0, .09, .55), (.11, .08, .13)), ((0, .08, .4), (.06, .06, .08)), ((.32, .07, .0), (.07, .06, .3)), ((-.32, .07, .0), (.07, .06, .3)), ((.11, .07, -.6), (.09, .06, .42)), ((-.11, .07, -.6), (.09, .06, .42))], .025, 1200)
    m.rough(o, .012, .1)


@model()
def huskroll(m):
    m.cyl('husk', (-.4, .13, 0), (.4, .13, 0), .13, n=14)
    for x in (-.2, .2): m.ring('leather', (x, .13, 0), .135, .015, 'x', n=14, k=4)


@model()
def huskpile(m):
    for j in range(3):
        for i in range(4 - j): m.cyl('husk', (-.5, .14 + j * .24, (i - (3 - j) / 2) * .28), (.5, .14 + j * .24, (i - (3 - j) / 2) * .28), .14, n=10)


def gear(m, mat, c, R, n=16, th=.1, axis='z'):
    pts = []
    for i in range(n):
        for f, r in ((0, .88), (.15, 1), (.5, 1), (.65, .88)): a = (i + f) / n * TAU; pts.append((math.cos(a) * R * r, math.sin(a) * R * r))
    m.extrude(mat, pts, th, c, plane='xy' if axis == 'z' else 'xz', bevel=0)
    ax = (0, 0, th) if axis == 'z' else (0, th, 0)
    m.cyl('iron', (c[0] - ax[0], c[1] - ax[1], c[2] - ax[2]), (c[0] + ax[0], c[1] + ax[1], c[2] + ax[2]), R * .2, n=10)
    for i in range(4):
        a = i / 4 * TAU + .4; o = (math.cos(a) * R * .55, math.sin(a) * R * .55)
        p = (c[0] + o[0], c[1] + o[1], c[2]) if axis == 'z' else (c[0] + o[0], c[1], c[2] + o[1])
        m.cyl('void', (p[0] - ax[0] * .52, p[1] - ax[1] * .52, p[2] - ax[2] * .52), (p[0] + ax[0] * .52, p[1] + ax[1] * .52, p[2] + ax[2] * .52), R * .17, n=8)


@model()
def gears(m):
    for s in (1, -1): m.box('wood', (s * 1.5, 1.3, -.2), (.2, 2.6, .3), .02)
    m.box('wood', (0, 2.6, -.2), (3.3, .2, .3), .02); m.box('wood', (0, .1, -.2), (3.3, .2, .5), .02)
    for i, (x, y, r, n) in enumerate(((-.6, 1.2, .8, 20), (.55, 1.75, .5, 13), (.95, .95, .42, 11), (.1, 2.2, .3, 9))):
        m.part(f'g{i}', (x, y, 0)); gear(m, 'bronze' if i % 2 else 'copper', (x, y, 0), r, n)
    m.part('body')


@model()
def armillary(m):  # Mozi's copper universe
    m.lathe('bronze', [(0, 0), (.6, 0), (.5, .15), (.15, .4), (.12, 1.0), (.3, 1.1)], n=16)
    c = (0, 1.9, 0)
    m.ring('copper', c, .85, .04, 'y', 36, 6); m.ring('copper', c, .85, .04, 'z', 36, 6)
    m.part('spin', c)
    m.ball('copper', c, .62, 28)
    for r in ((60, 0, 0), (-50, 40, 0)): m.ring('brass', c, .75, .03, n=32, k=5, rot=r)
    rr = random.Random(3)
    for i in range(40):
        v = Vector((rr.gauss(0, 1), rr.gauss(0, 1), rr.gauss(0, 1))).normalized() * .62; m.ball('warmlamp', (v.x, 1.9 + v.y, v.z), .02, 6)
    m.ball('hot', (.3, 2.1, .52), .07, 10)


@model()
def oldscope(m):
    for p in around(3, .5): m.cyl('wood', p, (0, 1.3, 0), .03, n=6)
    m.cyl('brass', (0, 1.2, -.6), (0, 1.55, .8), .05, .1, 14)
    for t in (.2, .6, .95): m.cyl('bronze', (0, 1.2 + .35 * t, -.6 + 1.4 * t), (0, 1.2 + .35 * (t + .04), -.6 + 1.4 * (t + .04)), .065 + .05 * t, n=14)


@model()
def altar(m):
    m.box('stone', (0, .5, 0), (2.6, 1.0, 1.0), .04); m.box('stone', (0, 1.05, 0), (2.8, .1, 1.15), .03); m.box('velvet', (0, .75, .51), (.8, .7, .02), 0)
    for s in (1, -1): m.cyl('gold', (s * 1.0, 1.1, 0), (s * 1.0, 1.4, 0), .05, .03, 8); m.cyl('bone', (s * 1.0, 1.4, 0), (s * 1.0, 1.7, 0), .03, n=8); m.ball('warmlamp', (s * 1.0, 1.75, 0), (.02, .04, .02), 6)


@model()
def candles(m):
    m.lathe('iron', [(0, 0), (.25, 0), (.04, .1), (.03, 1.3), (.3, 1.4)], n=10)
    for p in around(6, .25, 1.4): m.cyl('bone', p, (p[0], 1.65, p[2]), .025, n=6); m.ball('warmlamp', (p[0], 1.69, p[2]), (.018, .035, .018), 6)


@model()
def censer(m):
    m.lathe('bronze', [(0, .4), (.4, .42), (.6, .7), (.55, 1.0), (.62, 1.05), (.5, 1.05), (0, .95)], n=20)
    for p in around(3, .38): m.cyl('bronze', p, (p[0], .5, p[2]), .07, .1, 8)
    for s in (1, -1): m.ring('bronze', (s * .6, 1.15, 0), .12, .03, 'z', 12, 5)
    for i in range(5): m.cyl('red', ((i - 2) * .06, .95, 0), ((i - 2) * .09, 1.4, 0), .008, n=4)


@model()
def buddha(m):
    m.lathe('stone', [(0, 0), (1.3, 0), (1.2, .5), (1.0, .6), (1.25, .9), (1.1, 1.0), (0, 1.0)], n=24)
    for p in around(16, 1.15, .85): m.ball('gold', p, (.2, .14, .2), 8)
    m.blob('gold', [((0, 1.3, .1), (.95, .32, .6)), ((0, 1.95, -.05), (.46, .6, .32)), ((0, 2.4, -.05), (.55, .24, .3)), ((0, 2.7, 0), (.14, .15, .14)),
                    ((.52, 2.05, .05), (.15, .4, .17)), ((-.52, 2.05, .05), (.15, .4, .17)), ((.3, 1.68, .32), (.3, .12, .14)), ((-.3, 1.68, .32), (.3, .12, .14)), ((0, 1.62, .42), (.25, .1, .15))], .05, 3000)
    m.ball('gold', (0, 3.02, .02), (.25, .31, .27), 20); m.ball('chitin', (0, 3.14, -.02), (.265, .25, .275), 16); m.ball('chitin', (0, 3.4, -.02), (.13, .12, .13), 12)
    for s in (1, -1): m.ball('gold', (s * .26, 2.95, 0), (.04, .14, .06), 8); m.box('chitin', (s * .09, 3.0, .275), (.08, .015, .02), 0)
    m.ball('gold', (0, 2.95, .29), (.035, .06, .04), 8)
    m.ring('gold', (0, 3.0, -.4), .62, .04, 'z', 32, 5); m.ring('gold', (0, 2.2, -.5), 1.15, .05, 'z', 36, 5)
    m.tube('lacquer', [(.45, 2.55, .1), (.1, 2.2, .3), (-.4, 1.75, .25)], .05, 6)


@model()
def stonelantern(m):
    m.cyl('stone', (0, 0, 0), (0, .2, 0), .35, .3, 6); m.cyl('stone', (0, .2, 0), (0, 1.0, 0), .12, n=8); m.cyl('stone', (0, 1.0, 0), (0, 1.1, 0), .2, .32, 6)
    m.cyl('warmlamp', (0, 1.1, 0), (0, 1.4, 0), .16, n=6)
    for p in around(6, .2, 1.1): m.cyl('stone', p, (p[0], 1.4, p[2]), .03, n=4)
    m.cyl('stone', (0, 1.4, 0), (0, 1.7, 0), .45, .05, 6, smooth=0)


@model()
def drum(m):
    m.lathe('lacquer', [(.5, -.4), (.62, 0), (.5, .4)], (0, 1.3, 0), 'z', n=20)
    for s in (1, -1): m.cyl('bone', (0, 1.3, s * .4), (0, 1.3, s * .41), .5, n=20); m.box('wood', (s * .7, .8, 0), (.1, 1.6, .12), .01); m.box('wood', (s * .7, .05, 0), (.14, .1, 1.0), .01)


@model()
def banner(m):
    m.cyl('wood', (0, 0, 0), (0, 5, 0), .05, n=6); m.cyl('wood', (0, 4.8, 0), (1.3, 4.8, 0), .03, n=5)
    rings = [[(.1 + u * 1.1, 4.8 - v * 2.6, math.sin(v * 7 + u * 2) * .06 * v) for u in np.linspace(0, 1, 5)] for v in np.linspace(0, 1, 9)]
    m.loft('cloth', [r + [(x, y, z + .015) for x, y, z in r[::-1]] for r in rings])
    m.cyl('stone', (0, 0, 0), (0, .3, 0), .25, .2, 8)


@model()
def weaponrack(m):
    for s in (1, -1): m.box('wood', (s * .8, .8, 0), (.08, 1.6, .08), .01); m.box('wood', (s * .8, .04, 0), (.1, .08, .6), .01)
    m.box('wood', (0, 1.4, 0), (1.7, .08, .1), .01)
    for i in range(6): x = -.6 + i * .24; m.cyl('wood', (x, 0, .05), (x, 2.3, .05), .018, n=5); m.cyl('bronze', (x, 2.3, .05), (x, 2.6, .05), .04, .002, 4)


@model()
def lowtable(m):
    m.box('lacquer', (0, .4, 0), (1.6, .06, .7), .015); legs4(m, 'lacquer', .7, .28, .38, .04)
    m.box('gold', (0, .36, .34), (1.5, .03, .02), 0)


@model('screenwall')
def screen_(m):
    for i in range(5):
        x = (i - 2) * .62; a = 15 if i % 2 else -15
        m.box('lacquer', (x, 1.1, 0), (.62, 2.2, .05), .01, rot=(0, a, 0)); m.box('gold', (x, 1.2, 0), (.46, 1.5, .06), 0, rot=(0, a, 0))


@model(ao=0)
def soldier(m):  # one of thirty million, seen from afar
    m.cyl('matte', (0, 0, 0), (0, .9, 0), .26, .19, 5, cap=False); m.cyl('matte', (0, .9, 0), (0, 1.42, 0), .19, .24, 5); m.cyl('bone2', (0, 1.45, 0), (0, 1.7, 0), .1, .11, 5); m.cyl('black', (0, 1.66, 0), (0, 1.85, 0), .12, .04, 5)


@model(ao=0)
def flagman(m):  # a soldier of Qin One with a flag raised
    m.cyl('matte', (0, 0, 0), (0, .9, 0), .26, .19, 5, cap=False); m.cyl('matte', (0, .9, 0), (0, 1.42, 0), .19, .24, 5); m.cyl('bone2', (0, 1.45, 0), (0, 1.7, 0), .1, .11, 5); m.cyl('black', (0, 1.66, 0), (0, 1.85, 0), .12, .04, 5)
    m.cyl('wood', (.3, .6, 0), (.3, 3.0, 0), .03, n=3, cap=False); m.box('matte', (.65, 2.7, 0), (.7, .55, .03), 0)


@model(ao=.4)
def hewn(m):  # a block torn out of the pyramid
    ob = m.box('stone', (0, 0, 0), (1.4, .9, 1.0), 0, smooth=30)
    m.rough(ob, .07, .5, cuts=3)


@model(ao=0)
def person(m):  # a figure in a distant crowd
    for s in (1, -1): m.cyl('black', (s * .1, 0, 0), (s * .1, .9, 0), .06, .09, 5, cap=False)
    m.hull('cloth', [(-.11, .15, .85, 1.45, 3), (0, .21, .82, 1.5, 3), (.11, .15, .85, 1.45, 3)], n=8)
    m.cyl('bone2', (0, 1.45, 0), (0, 1.55, 0), .05, n=5, cap=False); m.ball('bone2', (0, 1.62, 0), (.1, .125, .11), 8); m.ball('black', (0, 1.67, -.025), (.108, .1, .115), 8)
    for s in (1, -1): m.cyl('cloth', (s * .22, 1.42, 0), (s * .26, .85, .03), .06, .045, 5)


@model(ao=0)
def cheerer(m):
    for s in (1, -1): m.cyl('black', (s * .1, 0, 0), (s * .1, .9, 0), .06, .09, 5, cap=False)
    m.hull('cloth', [(-.11, .15, .85, 1.45, 3), (0, .21, .82, 1.5, 3), (.11, .15, .85, 1.45, 3)], n=8)
    m.ball('bone2', (0, 1.62, 0), (.1, .125, .11), 8); m.ball('black', (0, 1.67, -.025), (.108, .1, .115), 8)
    for s in (1, -1): m.cyl('cloth', (s * .2, 1.42, 0), (s * .38, 1.95, .05), .06, .045, 5); m.ball('bone2', (s * .4, 2.0, .05), .05, 6)


# ================================================================ countryside
group('land')


@model()
def stump(m):
    m.rough(m.cyl('bark', (0, -.1, 0), (0, .6, 0), .55, .4, 14), .04, .3, 2); m.cyl('log', (0, .6, 0), (0, .62, 0), .39, n=16)
    for r in (.12, .22, .3): m.ring('wood2', (0, .621, 0), r, .006, n=16, k=3)
    for p in around(5, .38, .3): m.limb('bark', [p, (p[0] * 1.4, .08, p[2] * 1.4), (p[0] * 1.8, -.08, p[2] * 1.8)], [.13, .08, .04], 6, 2)


@model()
def logpile(m):
    for j in range(4):
        for i in range(6 - j):
            x = (i - (5 - j) / 2) * .42; y = .2 + j * .36
            m.cyl('bark', (x, y, -2.5), (x, y, 2.5), .21, .2, 10)
            for s in (1, -1): m.cyl('log', (x, y, s * 2.5), (x, y, s * 2.51), .19, n=10)


@model()
def trunk(m):  # a felled larch lying along z
    m.cyl('bark', (0, .4, -8), (0, .15, 8), .42, .12, 12); m.cyl('log', (0, .4, -8.01), (0, .4, -8), .4, n=14)
    rr = random.Random(6)
    for i in range(26):
        z = rr.uniform(-1, 7.5); a = rr.uniform(-1.8, 1.8); L = rr.uniform(1, 2.2) * (1 - z / 12); r = .4 - (z + 8) / 16 * .28
        e = (math.sin(a) * L, max(.05, r + math.cos(a) * L), z + .6)
        m.cyl('bark', (0, r, z), e, .04, .01, 4); m.ball('book4' if i % 3 else 'leaf2', e, (.45, .22, .55), 8)


@model()
def cart(m):
    m.box('wood', (0, .8, 0), (1.4, .08, 2.2), .01)
    for s in (1, -1):
        m.box('wood', (s * .7, 1.0, 0), (.05, .35, 2.2), .01); m.cyl('wood', (s * .5, .8, 1), (s * .4, .5, 2.8), .04, n=6)
        m.ring('wood', (s * .85, .55, 0), .52, .05, 'x', 20, 5)
        for i in range(4): m.box('wood', (s * .85, .55, 0), (.04, 1.0, .04), 0, rot=(i * 45, 0, 0))


@model()
def haystack(m): m.rough(m.lathe('straw', [(0, 0), (1.3, 0), (1.5, .8), (1.2, 1.8), (.5, 2.6), (0, 2.9)], n=16), .1, .5, 1)


@model()
def well(m):
    m.lathe('stone', [(.7, 0), (.9, 0), (.9, .8), (.7, .8), (.7, 0)], n=16)
    for s in (1, -1): m.box('wood', (s * .9, 1.1, 0), (.12, 2.2, .12), .01)
    m.cyl('wood', (-.9, 1.5, 0), (.9, 1.5, 0), .1, n=8); m.cyl('void', (0, .3, 0), (0, .31, 0), .7, n=14)
    for s in (1, -1): m.box('wood2', (0, 2.35, s * .4), (2.3, .05, 1.0), .01, rot=(s * 30, 0, 0))


@model()
def tabletstone(m):
    m.box('concrete', (0, .1, 0), (1.0, .2, .5), .03); m.rough(m.box('stone', (0, .6, 0), (.7, .85, .16), .06, seg=3), .01, .2)


@model(ao=0)
def bird(m):
    m.ball('black', (0, 0, 0), (.05, .05, .16), 8); m.extrude('black', [(-.05, -.1), (.05, -.1), (.08, -.3), (0, -.22), (-.08, -.3)], .01, plane='xz', bevel=0)
    for s, n in ((1, 'wl'), (-1, 'wr')):
        m.part(n, (s * .03, .02, 0)); m.extrude('black', [(s * .03, .08), (s * .2, .05), (s * .38, -.12), (s * .18, -.06), (s * .03, -.06)], .01, (0, .02, 0), plane='xz', bevel=0)


@model(ao=0)
def redflag(m):
    m.cyl('wood', (0, 0, 0), (0, 6, 0), .05, n=6)
    rings = [[(u * 2.2, 5.9 - v * 1.4, math.sin(u * 6) * .15 * u) for u in np.linspace(0, 1, 9)] for v in np.linspace(0, 1, 4)]
    m.loft('cloth', [r + [(x, y, z + .015) for x, y, z in r[::-1]] for r in rings])


@model()
def watchtower(m):
    for sx in (1, -1):
        for sz in (1, -1): m.cyl('wood', (sx * 1.8, 0, sz * 1.8), (sx * 1.2, 7, sz * 1.2), .12, n=6)
    for y in (2, 4.5):
        k = 1.8 - y / 7 * .6
        for s in (1, -1): m.cyl('wood', (-k, y, s * k), (k, y + 2, s * (k - .17)), .06, n=5); m.cyl('wood', (s * k, y, -k), (s * (k - .17), y + 2, k), .06, n=5)
    m.box('wood', (0, 7, 0), (3, .15, 3), .02); m.box('wood2', (0, 7.5, 0), (2.8, 1, 2.8), .02)
    for sx in (1, -1):
        for sz in (1, -1): m.box('wood', (sx * 1.35, 8.2, sz * 1.35), (.1, 2.4, .1), 0)
    m.cyl('olive', (0, 9.3, 0), (0, 10.4, 0), 2.5, .1, 4, smooth=0)


@model()
def loudspeaker(m):
    m.cyl('wood', (0, 0, 0), (0, 6, 0), .1, .08, 8)
    for s in (1, -1): m.lathe('grey', [(.06, 0), (.08, .3), (.3, .8), (.28, .8), (.05, .3)], (s * .1, 5.5, 0), 'x' if s > 0 else '-x', n=14)


@model()
def sapling(m):
    m.cyl('bark', (0, 0, 0), (0, 1.8, 0), .05, .02, 6); rr = random.Random(1)
    for i in range(7):
        a = i * 2.4; y = 1.1 + i * .12; e = (math.cos(a) * .4, y + .45, math.sin(a) * .4)
        m.cyl('bark', (0, y, 0), e, .02, .01, 4)
        for j in range(3): m.ball('leaf2' if (i + j) % 2 else 'leaf', (e[0] + rr.uniform(-.15, .15), e[1] + rr.uniform(-.05, .2), e[2] + rr.uniform(-.15, .15)), (.2, .13, .2), 7)


@model()
def wheat(m):  # a clump of ripe wheat
    rr = random.Random(9)
    for i in range(14):
        x, z, h = rr.uniform(-.4, .4), rr.uniform(-.4, .4), rr.uniform(.75, 1.0); dx, dz = rr.uniform(-.1, .1), rr.uniform(-.1, .1)
        m.cyl('straw', (x, 0, z), (x + dx, h, z + dz), .008, .005, 3, cap=False); m.cyl('book4', (x + dx, h - .02, z + dz), (x + dx * 1.3, h + .12, z + dz * 1.3), .018, .006, 4)


# ================================================================ Trisolaris
group('alien')


@model()
def aliencon(m):
    rings = []
    for a in np.linspace(-1.1, 1.1, 13):
        c, s = math.sin(a), -math.cos(a)
        rings.append([(c * r, y, s * r + 1.0) for r, y in ((1.0, 0), (1.5, 0), (1.7, 1.6), (1.55, 1.7), (1.35, 1.15), (.95, 1.0))])
    m.loft('alien', rings, smooth=40)
    for i, a in enumerate(np.linspace(-.9, .9, 7)):
        c, s = math.sin(a), -math.cos(a)
        m.box('cyan' if i % 2 else 'lblue', (c * 1.44, 1.42, s * 1.44 + 1.0), (.36, .3, .02), 0, rot=(-20, -math.degrees(a), 0))
        m.box('amber' if i == 3 else 'cyan', (c * 1.15, 1.09, s * 1.15 + 1.0), (.2, .02, .12), 0, rot=(20, -math.degrees(a), 0))


@model()
def alienseat(m):
    m.lathe('alien', [(0, 0), (.3, 0), (.1, .2), (.12, .4), (.3, .48), (0, .5)], n=16); m.ball('alien2', (0, .95, -.28), (.26, .5, .06), 14)


@model()
def alienthrone(m):
    for i in range(3): m.cyl('alien', (0, i * .25, 0), (0, i * .25 + .25, 0), 3 - i * .6, 2.9 - i * .6, 6, smooth=0)
    m.cyl('amber', (0, .75, 0), (0, .77, 0), 1.5, n=6, smooth=0); m.cyl('alien', (0, .77, 0), (0, .79, 0), 1.4, n=6, smooth=0)
    for i in range(7):
        a = (i - 3) * .28; h = 5 - abs(i - 3) * .7
        m.cyl('alien2', (math.sin(a) * 1.2, .7, -math.cos(a) * 1.2), (math.sin(a) * 2.4, h, -math.cos(a) * 1.8), .25, .02, 4, smooth=0)


@model()
def pylon(m):
    m.cyl('alien', (0, 0, 0), (0, 8, 0), .8, .3, 6, smooth=0); m.cyl('cyan', (0, 1, .72), (0, 7, .36), .05, n=4)
    for y in (2, 4, 6): m.cyl('alien2', (0, y, 0), (0, y + .3, 0), .95 - y * .06, .9 - y * .06, 6, smooth=0)


@model()
def holo(m):
    m.lathe('alien', [(0, 0), (.8, 0), (.5, .3), (.4, .8), (1.0, 1.0), (1.0, 1.05), (0, 1.0)], n=24); m.ring('cyan', (0, 1.05, 0), .9, .02, n=28, k=4)


@model(ao=0)
def sophon(m):
    m.ball('chrome', (0, 0, 0), .3, 28)
