"""Props for the worlds of Three Body and Trisolaris, built through models.py into the pack `trisolaris`."""
import math, random
import numpy as np
from mathutils import Vector, Matrix, Euler

REG = {}
TAU = math.tau


def model(name=None, ao=.6):
    def deco(f):
        REG.setdefault('trisolaris', []).append(('tb_' + (name or f.__name__), ao, f)); return f
    return deco


def around(n, r, y=0, a0=0):
    return [(math.sin(a0 + i / n * TAU) * r, y, math.cos(a0 + i / n * TAU) * r) for i in range(n)]


def T(x=0, y=0, z=0, rx=0, ry=0, rz=0, s=1):
    return Matrix.Translation((x, y, z)) @ Euler([math.radians(a) for a in (rx, ry, rz)], 'YXZ').to_matrix().to_4x4() @ Matrix.Scale(s, 4)


def mark(m): return len(m.parts[m.cur])


def moved(m, start, mx):
    for ob, _ in m.parts[m.cur][start:]: ob.data.transform(mx); ob.data.update()


def body(prof, n=12, sx=1., sz=1., x=0, z=0, fold=0, k=8):
    """Rings for an upright lofted body: prof [(y, r)] or [(y, rx, rz)]."""
    out = []
    for p in prof:
        y, rx, rz = (p[0], p[1] * sx, p[1] * sz) if len(p) == 2 else p
        out.append([(x + math.sin(a) * rx * (1 + fold * math.sin(a * k)), y, z + math.cos(a) * rz * (1 + fold * math.sin(a * k))) for a in np.linspace(0, TAU, n, endpoint=False)])
    return out


def cloth(m, mat, x0, y0, w, h, z=0, nx=6, ny=8, amp=.05, tail=0., ph=0.):
    """A hanging sheet from its top left corner, with an optional swallow tail."""
    rings = []
    for i in range(nx + 1):
        u = i / nx; L = h * (1 - tail * (1 - abs(u * 2 - 1)))
        row = [(x0 + u * w, y0 - v * L, z + math.sin(v * 5 + u * 3 + ph) * amp * (.3 + v) + math.sin(u * 9 + ph) * amp * .5) for v in np.linspace(0, 1, ny + 1)]
        rings.append(row + [(a, b, c - .012) for a, b, c in row[::-1]])
    m.loft(mat, rings, smooth=80)


# ---------------------------------------------------------------- the army of Qin
@model(ao=0)
def qinman(m):  # one soldier among thousands: about sixty triangles
    m.loft('leather', body([(.0, .2, .13), (.75, .17, .12)], 4), cap=False, smooth=0)
    m.loft('iron', body([(.7, .24, .15), (1.15, .2, .14), (1.45, .27, .15)], 4), smooth=0)
    m.loft('bone2', body([(1.45, .09), (1.62, .12), (1.74, .07)], 4), cap=False, smooth=0)
    m.cyl('wood', (.32, .3, 0), (.32, 3.1, 0), .035, n=3, cap=False)
    m.loft('cloth', [[(.32, 3.05, 0), (1.25, 2.95, .08), (1.25, 2.35, .08), (.32, 2.3, 0)], [(.32, 3.05, .03), (1.25, 2.95, .11), (1.25, 2.35, .11), (.32, 2.3, .03)]], smooth=0)


@model(ao=.2)
def standard(m):  # a tall war standard with a swallow tail
    m.cyl('walnut', (0, 0, 0), (0, 6, 0), .07, .05, 6); m.cyl('bronze', (0, 6, 0), (0, 6.5, 0), .1, .01, 6)
    m.cyl('walnut', (-.1, 5.8, 0), (1.5, 5.8, 0), .04, n=5)
    cloth(m, 'cloth', .08, 5.78, 1.35, 3.4, 0, 5, 8, .08, .25)
    m.box('gold', (.75, 5.6, .03), (1.35, .14, .12), 0)
    m.ball('red', (0, 5.95, 0), (.16, .12, .16), 8)


# ---------------------------------------------------------------- the road
@model()
def hearth(m):  # a ring of blackened stones, crossed logs and a bed of coals
    rr = random.Random(4)
    for i, p in enumerate(around(11, .62)): m.rock('basalt' if i % 3 == 0 else 'concrete', (p[0], .07, p[2]), (.17, .12 + rr.random() * .05, .14), i, 2, .3)
    m.lathe('chitin', [(0, .06), (.5, .03), (.58, 0)], n=14)
    for i in range(16):
        a = rr.random() * TAU; r = rr.random() * .36; m.rock('ember' if i % 3 else 'hot', (math.cos(a) * r, .07, math.sin(a) * r), (.07, .04, .06), i, 1)
    for i in range(6):
        a = i * 1.05 + rr.random() * .3; c, s = math.cos(a), math.sin(a)
        m.cyl('bark', (c * .5, .06, s * .5), (c * .22, .3, s * .22), .06, .055, 7); m.cyl('chitin', (c * .23, .29, s * .23), (-c * .02, .52, -s * .02), .055, .035, 7)
    for i in range(3): m.cyl('bark', (.95 + i * .13, .06, -.4), (1.0 + i * .13, .06, .35), .06, n=7)
    m.cyl('bark', (1.05, .17, -.35), (1.1, .17, .3), .06, n=7)


@model()
def cairn(m):  # waymark of piled stones with a rag on a pole
    rr = random.Random(2); y = 0
    for i in range(7):
        r = .55 - i * .065; h = .16 - i * .008
        m.rock('concrete' if i % 2 else 'stone', (rr.uniform(-.04, .04), y + h * .7, rr.uniform(-.04, .04)), (r, h, r * .9), i + 3, 2, .22); y += h * 1.35
    m.limb('bark', [(.1, .5, 0), (.14, 1.8, .03), (.08, 3.0, 0)], [.04, .035, .025], 6)
    cloth(m, 'cloth', .1, 2.95, .7, .35, 0, 6, 3, .06, .3)


@model()
def waytent(m):  # a traveller's lean-to of hides on poles
    for s in (-1, 1):
        m.limb('bark', [(s * 1.3, 0, .8), (s * 1.2, 1.0, .6), (s * 1.1, 1.9, .45)], .045, 6)
        m.limb('bark', [(s * 1.15, 1.75, .5), (s * 1.3, 0, -1.3)], .035, 5)
    m.cyl('bark', (-1.4, 1.75, .48), (1.4, 1.75, .48), .04, n=6)
    rings = []
    for i in range(9):
        u = i / 8; x = -1.25 + u * 2.5; sag = math.sin(u * math.pi) * .18
        row = [(x * (1 + v * .1), 1.78 * (1 - v) - sag * math.sin(v * math.pi) - .05, .5 - v * 1.85) for v in np.linspace(0, 1, 7)]
        rings.append(row + [(a, b - .02, c) for a, b, c in row[::-1]])
    m.loft('husk', rings, smooth=80)
    for s in (-1, 1): m.extrude('leather', [(.5, 1.7), (.6, 0), (-1.3, 0)], .02, (s * 1.25, 0, 0), 'zy', 0)
    m.box('canvas', (0, .04, -.2), (1.6, .06, 1.2), .02)
    m.lathe('clay', [(0, 0), (.14, 0), (.24, .2), (.2, .4), (.1, .48), (.12, .55), (.09, .55)], (1.7, 0, .6), n=14)
    m.cyl('husk', (-.6, .18, .3), (.3, .18, .4), .13, n=10)


@model()
def snag(m):  # a tree killed by heat and frost, twisted and bleached
    rr = random.Random(8)
    def grow(p, d, L, r, depth):
        pts = [Vector(p)]; d = Vector(d)
        for i in range(4):
            d = (d + Vector((rr.uniform(-.35, .35), rr.uniform(-.1, .25), rr.uniform(-.35, .35)))).normalized(); pts.append(pts[-1] + d * L / 4)
        m.limb('bark' if depth == 0 else 'bone2', [tuple(q) for q in pts], [r * (1 - .15 * i) for i in range(5)], 7 if depth == 0 else 5, 2)
        if depth < 2:
            for k in range(3 if depth == 0 else 2):
                a = rr.random() * TAU; q = pts[2 + k % 3 if depth else 2 + k]
                grow(q, (math.cos(a), .7, math.sin(a)), L * .6, r * .5, depth + 1)
    grow((0, -.2, 0), (.1, 1, 0), 2.6, .2, 0)
    for p in around(5, .7): m.limb('bark', [(0, .4, 0), (p[0] * .5, .12, p[2] * .5), (p[0], -.05, p[2])], [.12, .08, .03], 5, 2)


# ---------------------------------------------------------------- Zhao Ge
@model(ao=.3)
def pendulum(m):  # two slender stone towers, a bridge, and a great rock on a thick rope; 40 m
    for s in (1, -1):
        x = s * 10
        m.box('stone', (x, 1, 0), (7, 2, 7), .15, seg=1)
        y = 2
        for i in range(8):
            w = 4.6 - i * .28; m.box('stone' if i % 2 else 'concrete', (x, y + 2.4, 0), (w, 4.8, w), .1, seg=1, taper=(.95, .95)); m.box('stone', (x, y + 4.8, 0), (w + .5, .5, w + .5), .08, seg=1); y += 4.8
        m.box('stone', (x, y + 1.5, 0), (3.4, 3, 3.4), .1, seg=1, taper=(.3, .3))
        for k in range(4): m.box('void', (x, 8 + k * 9, 2.25 - k * .26), (.7, 2.2, .3), 0)
    m.box('stone', (0, 38.5, 0), (22, 2.2, 3), .15, seg=1); m.box('walnut', (0, 37, 0), (20, .8, 1.6), .05, seg=1)
    for s in (1, -1): m.box('stone', (s * 7, 35.5, 0), (1.2, 6, 2), .05, rot=(0, 0, s * 45), seg=1)
    for i in range(9): m.box('stone', (-8 + i * 2, 40.1, 1.3), (1, 1, .4), 0); m.box('stone', (-8 + i * 2, 40.1, -1.3), (1, 1, .4), 0)
    m.part('bob', (0, 37, 0))
    for o in (-.25, .25): m.cyl('husk', (o, 37, 0), (o * 2, 11, 0), .22, n=6)
    m.rock('concrete', (0, 8, 0), (3.4, 4, 3.2), 3, 3, .18)
    for y, r in ((6.5, 3.3), (9.5, 3.3)): m.ring('bronze', (0, y, 0), r, .22, n=20, k=5)
    m.ring('iron', (0, 12.2, 0), .8, .25, 'z', 12, 5)
    for s in (1, -1):
        for z in (-1, 1): m.tube('husk', [(s * 3, 7, z), (s * 9, 3, z * 3), (s * 15, .8, z * 5)], .08, 4)


# ---------------------------------------------------------------- the halls
@model()
def firebowl(m):  # a bronze brazier on three beast legs; coals at 1.15
    m.lathe('bronze', [(0, .78), (.2, .8), (.36, .9), (.46, 1.08), (.5, 1.16), (.54, 1.2), (.47, 1.2), (.4, 1.08), (0, 1.0)], n=24)
    m.ring('patina', (0, 1.0, 0), .425, .025, n=24, k=5); m.ring('gold', (0, 1.13, 0), .49, .015, n=24, k=4)
    for i in range(12):
        a = i / 12 * TAU; m.ball('bronze', (math.sin(a) * .46, 1.07, math.cos(a) * .46), .03, 6)
    for i in range(3):
        a = i / 3 * TAU; c, s = math.sin(a), math.cos(a); P = lambda r, y: (c * r, y, s * r)
        m.limb('bronze', [P(.3, .92), P(.42, .7), P(.3, .4), P(.36, .12), P(.46, .03)], [.07, .075, .045, .04, .06], 8, 3)
        m.ball('bronze', P(.44, .74), .08, 8); m.ball('iron', P(.47, .04), (.09, .05, .09), 8)
    m.ring('bronze', (0, .4, 0), .3, .025, n=18, k=5)
    rr = random.Random(1)
    for i in range(22):
        a = rr.random() * TAU; r = rr.random() ** .7 * .38
        m.rock(['ember', 'chitin', 'hot', 'chitin'][i % 4], (math.cos(a) * r, 1.1 + (.38 - r) * .25, math.sin(a) * r), (.08, .06, .07), i, 1)


@model()
def ding(m):  # the great cauldron, hung high over its fire on a timber frame
    y = 1.3
    m.lathe('bronze', [(r, y + h) for r, h in ((0, 0), (.7, .04), (1.2, .3), (1.45, .8), (1.5, 1.4), (1.62, 1.6), (1.66, 1.7), (1.5, 1.7), (1.4, 1.4), (1.3, .8), (0, .5))], n=32)
    for h, r in ((.75, 1.44), (1.35, 1.5)): m.ring('patina', (0, y + h, 0), r, .05, n=32, k=5)
    for i in range(6):  # flanges
        a = i / 6 * TAU; m.box('bronze', (math.sin(a) * 1.5, y + 1.05, math.cos(a) * 1.5), (.08, .75, .22), .02, rot=(0, math.degrees(a), 0), seg=1)
        b = a + TAU / 12
        for s in (-1, 1):
            q = b + s * .16; m.ball('gold', (math.sin(q) * 1.48, y + 1.08, math.cos(q) * 1.48), (.1, .07, .1), 8)
        m.box('patina', (math.sin(b) * 1.49, y + 1.22, math.cos(b) * 1.49), (.7, .06, .06), 0, rot=(0, math.degrees(b), 0))
    for p in around(3, .85, 0, .5): m.lathe('bronze', [(0, -.55), (.2, -.55), (.15, -.35), (.17, -.1), (.26, .15), (0, .2)], (p[0], y, p[2]), n=12)
    for s in (1, -1):
        m.tube('bronze', [(s * 1.55, y + 1.6, -.4), (s * 1.68, y + 2.3, -.36), (s * 1.68, y + 2.3, .36), (s * 1.55, y + 1.6, .4)], .1, 8)
        m.cyl('iron', (s * 1.68, y + 2.3, 0), (s * 1.2, 5.2, 0), .04, n=5)
        for z in (-1, 1): m.cyl('walnut', (s * 2.3, 0, z * 1.3), (s * 2.1, 5.4, 0), .13, .1, 8)
    m.cyl('walnut', (-2.6, 5.25, 0), (2.6, 5.25, 0), .14, n=8)
    m.cyl('varnish', (0, y + 1.38, 0), (0, y + 1.42, 0), 1.4, n=24)
    for i, p in enumerate(around(12, 1.25)): m.rock('basalt', (p[0], .12, p[2]), (.3, .2, .25), i, 1)
    m.lathe('ember', [(0, .2), (.9, .08), (1.1, 0)], n=12)


@model()
def seat(m):  # King Zhou's throne of black stone under a particoloured hide
    m.box('basalt', (0, .15, 0), (3.4, .3, 2.4), .05); m.box('bluestone', (0, .38, -.05), (2.8, .16, 2.0), .04)
    m.box('basalt', (0, .75, 0), (1.7, .6, 1.1), .05)
    m.extrude('basalt', [(-1.0, .9), (1.0, .9), (1.0, 2.6), (.6, 3.0), (.25, 3.0), (0, 3.5), (-.25, 3.0), (-.6, 3.0), (-1.0, 2.6)], .3, (0, 0, -.6), 'xy', .04)
    m.extrude('bronze', [(-.7, 1.3), (.7, 1.3), (.7, 2.5), (0, 3.0), (-.7, 2.5)], .04, (0, 0, -.44), 'xy', .01)
    m.cyl('gold', (0, 2.2, -.43), (0, 2.2, -.39), .32, n=24)
    for i in range(12):
        a = i / 12 * TAU; m.box('gold', (math.cos(a) * .45, 2.2 + math.sin(a) * .45, -.41), (.16, .05, .03), 0, rot=(0, 0, math.degrees(a)))
    for s in (1, -1):
        m.box('basalt', (s * .95, 1.0, 0), (.3, 1.1, 1.2), .05); m.ball('bronze', (s * .95, 1.62, .5), (.17, .15, .22), 10)
        m.limb('bone', [(s * .9, 2.6, -.6), (s * 1.4, 3.0, -.6), (s * 1.5, 3.6, -.5), (s * 1.3, 3.9, -.4)], [.12, .1, .06, .01], 8)
    for i, (mat, x) in enumerate((('husk', -.45), ('leather', 0), ('bone2', .45))):
        path = [(-.42, 1.9 - abs(x)), (-.4, 1.3), (-.3, 1.08), (.5, 1.08), (.6, .95), (.62, .5)]
        m.loft(mat, [[(x - .26, h, z), (x + .26, h + .01, z), (x + .26, h - .04, z - .03), (x - .26, h - .04, z - .03)] for z, h in path], smooth=70)


@model()
def dragonseat(m):  # the black and gold throne of Qin
    for i in range(2): m.box('ebony', (0, .12 + i * .24, 0), (3.6 - i * .6, .24, 2.6 - i * .5), .03); m.box('gold', (0, .2 + i * .24, 1.3 - i * .25), (3.6 - i * .6, .04, .02), 0)
    m.box('lacquer', (0, .75, 0), (1.8, .5, 1.1), .04); m.box('velvet', (0, 1.04, .03), (1.6, .1, .95), .04)
    m.box('ebony', (0, 2.0, -.55), (1.9, 2.4, .16), .03); m.box('lacquer', (0, 2.05, -.46), (1.5, 1.8, .04), .01)
    m.extrude('ebony', [(-1.3, 3.1), (1.3, 3.1), (1.5, 3.5), (.8, 3.35), (0, 3.7), (-.8, 3.35), (-1.5, 3.5)], .2, (0, 0, -.55), 'xy', .03)
    m.cyl('gold', (0, 2.4, -.45), (0, 2.4, -.41), .4, n=28); m.ring('gold', (0, 2.4, -.42), .52, .03, 'z', 28, 5)
    for s in (1, -1):
        m.box('ebony', (s * .95, 1.2, 0), (.18, .6, 1.15), .03)
        m.limb('gold', [(s * .95, 1.5, .6), (s * .95, 1.55, 0), (s * 1.0, 1.7, -.5), (s * 1.08, 2.4, -.5), (s * 1.02, 3.0, -.5), (s * 1.3, 3.45, -.45)], [.09, .07, .08, .09, .08, .1], 8)
        m.ball('gold', (s * 1.36, 3.5, -.42), (.16, .11, .13), 10); m.ball('gold', (s * .95, 1.52, .66), (.11, .1, .14), 10)


@model()
def jars(m):
    def jar(x, z, s, mat):
        m.lathe(mat, [(r * s, h * s) for r, h in ((0, 0), (.16, 0), (.3, .25), (.34, .5), (.26, .75), (.14, .85), (.17, .95), (.13, .95), (.1, .85))], (x, 0, z), n=16)
        m.ring('bronze' if mat != 'clay' else 'leather', (x, .55 * s, z), .335 * s, .015 * s, n=16, k=4)
    jar(0, 0, 1.2, 'clay'); jar(.7, .15, .9, 'husk'); jar(.3, -.6, 1.0, 'bronze'); jar(-.55, .3, .7, 'clay')


@model()
def stonetable(m):
    m.box('stone', (0, .72, 0), (1.8, .14, .9), .03)
    for s in (1, -1): m.box('stone', (s * .6, .33, 0), (.3, .66, .7), .03, taper=(.8, .8))
    m.lathe('clay', [(0, 0), (.1, 0), (.17, .1), (.15, .2), (.17, .23), (.14, .23), (0, .12)], (-.4, .79, 0), n=14)
    for i in range(3): m.lathe('bronze', [(0, 0), (.05, 0), (.02, .05), (.06, .14), (0, .1)], (.2 + i * .2, .79, .15 - i % 2 * .2), n=10)


@model()
def sandglass(m):  # the great hourglass two soldiers turn
    for s in (1, -1):
        m.box('walnut', (s * .75, 1.1, 0), (.14, 2.2, .16), .02); m.box('walnut', (s * .75, .07, 0), (.24, .14, 1.1), .02)
        m.cyl('bronze', (s * .5, 1.3, 0), (s * .85, 1.3, 0), .06, n=8)
    for y in (.55, 2.05): m.cyl('bronze', (0, y - .05, 0), (0, y + .05, 0), .45, n=6, smooth=0)
    for p in around(3, .4, 0, .5): m.cyl('bronze', (p[0], .55, p[2]), (p[0], 2.05, p[2]), .025, n=6)
    m.lathe('crystal', [(.05, .6), (.3, .68), (.33, .9), (.05, 1.28), (.05, 1.32), (.33, 1.7), (.3, 1.92), (.05, 2.0)], n=18)
    m.lathe('straw', [(0, .62), (.31, .68), (.32, .8), (0, 1.0)], n=18); m.lathe('straw', [(.06, 1.36), (.3, 1.66), (0, 1.62)], n=18)


@model()
def sconce(m):  # wall torch; flame at y = .55, z = .35
    m.box('iron', (0, 0, .02), (.16, .4, .04), .01); m.tube('iron', [(0, -.1, .03), (0, -.05, .25), (0, .1, .33)], .02, 5)
    m.cyl('walnut', (0, -.15, .3), (0, .4, .35), .03, .045, 6); m.lathe('iron', [(.04, .3), (.1, .45), (.11, .52), (.08, .5)], (0, 0, .35), n=8); m.ball('ember', (0, .5, .35), (.08, .05, .08), 6)


@model()
def guardian(m):  # a colossal seated guardian of stone, hands on knees; 4 m
    m.box('stone', (0, .3, 0), (2.2, .6, 2.4), .05); m.box('stone', (0, 1.2, -.5), (1.7, 1.2, 1.2), .05); m.box('stone', (0, 2.6, -1.0), (1.5, 4, .3), .04)
    m.loft('stone', body([(1.75, .62, .45), (2.3, .55, .4), (2.9, .72, .42), (3.15, .7, .36), (3.3, .25, .22)], 14, z=-.45))
    m.ball('stone', (0, 3.62, -.4), (.3, .38, .33), 14); m.box('stone', (0, 3.6, -.08), (.08, .2, .1), .02)
    m.loft('concrete', body([(3.75, .36, .38), (4.0, .4, .4), (4.5, .22, .25), (4.7, .05, .05)], 12, z=-.45))
    for s in (1, -1):
        m.box('concrete', (s * .36, 3.4, -.45), (.14, .8, .4), .03)
        m.limb('stone', [(s * .68, 3.0, -.45), (s * .78, 2.3, -.35), (s * .5, 2.15, .35)], [.2, .17, .14], 8); m.ball('stone', (s * .45, 2.15, .5), (.15, .1, .2), 8)
        m.limb('stone', [(s * .35, 1.95, -.4), (s * .38, 1.95, .55), (s * .38, .7, .65)], [.28, .24, .18], 8); m.box('stone', (s * .38, .7, .85), (.32, .2, .6), .06)
    m.box('concrete', (0, 1.5, .62), (.5, 1.2, .12), .03)


@model()
def bells(m):  # a rack of bronze chime bells
    for s in (1, -1):
        m.box('lacquer', (s * 1.9, 1.3, 0), (.18, 2.6, .18), .02); m.box('bronze', (s * 1.9, .2, 0), (.5, .4, .7), .06)
    for y, n, k in ((2.5, 7, .8), (1.5, 5, 1.25)):
        m.box('lacquer', (0, y, 0), (4.4, .16, .16), .02)
        for s in (1, -1): m.ball('gold', (s * 2.25, y, 0), (.14, .14, .14), 8)
        for i in range(n):
            x = -1.5 + i * 3 / (n - 1); h = (.62 - i * .04) * k; r = h * .36
            m.cyl('iron', (x, y, 0), (x, y - .2, 0), .02, n=4)
            m.loft('bronze' if i % 2 else 'patina', body([(y - .2 - h, r, r * .7), (y - .2 - h * .5, r * .85, r * .6), (y - .2, r * .65, r * .45)], 10, x=x))
            m.loft('gold', body([(y - .2 - h * .55, r * .9, r * .64), (y - .2 - h * .45, r * .88, r * .62)], 10, x=x))


@model()
def colossus(m):  # one of the bronze giants cast from the weapons of the six states; 5 m
    m.box('basalt', (0, .4, 0), (2, .8, 1.6), .05); m.box('bronze', (0, .85, 0), (1.7, .1, 1.3), .02)
    m.loft('bronze', body([(.9, .72, .55), (1.6, .62, .48), (2.6, .5, .4), (3.4, .62, .42), (3.75, .6, .36), (3.95, .2, .2)], 20, fold=.05, k=10))
    m.loft('patina', body([(2.55, .54, .44), (2.75, .54, .44)], 16)); m.loft('patina', body([(3.3, .66, .46), (3.7, .68, .42), (3.85, .4, .3)], 16))
    m.ball('bronze', (0, 4.25, .02), (.24, .31, .27), 14); m.box('bronze', (0, 4.62, 0), (.7, .06, .8), .02, rot=(8, 0, 0)); m.cyl('bronze', (0, 4.4, 0), (0, 4.6, 0), .2, n=10)
    m.limb('bronze', [(0, 4.05, .22), (0, 3.8, .3)], [.1, .02], 6)
    for s in (1, -1): m.limb('bronze', [(s * .6, 3.6, 0), (s * .72, 2.9, .15), (s * .12, 2.85, .6)], [.2, .2, .17], 10)
    m.ball('bronze', (0, 2.9, .68), .15, 8); m.box('gold', (0, 2.72, .7), (.6, .07, .1), .02); m.box('patina', (0, 1.85, .7), (.14, 1.7, .05), .01)


@model()
def torchbearer(m):  # a smoke-blackened god of Olympus holding up a torch; flame at (.75, 3.75, .2)
    m.lathe('concrete', [(0, 0), (.6, 0), (.6, .15), (.48, .25), (.45, .9), (.58, 1.0), (.58, 1.1), (0, 1.1)], n=8, smooth=0)
    y = 1.1
    m.loft('stone', body([(y, .36, .28), (y + .5, .3, .24), (y + 1.0, .25, .19), (y + 1.3, .27, .18), (y + 1.6, .33, .2), (y + 1.72, .3, .17), (y + 1.82, .1, .1)], 18, fold=.07, k=9))
    m.ball('stone', (0, y + 2.0, .02), (.14, .18, .16), 14); m.ball('concrete', (0, y + 2.07, -.02), (.155, .15, .165), 10); m.limb('concrete', [(0, y + 1.92, .12), (0, y + 1.76, .15)], [.09, .03], 6)
    m.limb('concrete', [(-.3, y + 1.7, .05), (0, y + 1.35, .2), (.27, y + 1.0, .05)], [.09, .12, .08], 8)
    m.limb('stone', [(.3, y + 1.65, 0), (.6, y + 1.85, .1), (.72, y + 2.25, .2)], [.09, .07, .055], 8)
    m.limb('stone', [(-.32, y + 1.65, 0), (-.42, y + 1.25, .05), (-.3, y + 1.05, .3)], [.09, .07, .055], 8)
    m.cyl('bronze', (.72, y + 2.1, .2), (.75, y + 2.55, .2), .03, .05, 6); m.lathe('bronze', [(.04, 0), (.14, .12), (.12, .13)], (.75, y + 2.52, .2), n=10)


@model()
def longtable(m):  # marble council table with two silver candelabra; 5 m along z
    m.box('porcelain', (0, .86, 0), (1.5, .1, 5), .02); m.box('concrete', (0, .78, 0), (1.3, .08, 4.8), .02)
    for z in (-1.8, 0, 1.8): m.box('concrete', (0, .4, z), (.9, .8, .3), .04, taper=(.6, 1)); m.box('concrete', (0, .06, z), (1.2, .12, .5), .03)
    m.box('velvet', (0, .915, 0), (.5, .01, 5.04), 0)
    for z in (-1.3, 1.3):
        m.lathe('chrome', [(0, .91), (.14, .91), (.03, 1.0), (.025, 1.4), (.05, 1.45), (0, 1.46)], (0, 0, z), n=10)
        for s in (-1, 0, 1):
            if s: m.tube('chrome', [(0, 1.2, z), (0, 1.22, z + s * .2), (0, 1.38, z + s * .25)], .015, 5)
            t = 1.46 if not s else 1.38; m.cyl('bone', (0, t, z + s * .25), (0, t + .22, z + s * .25), .025, n=6); m.ball('warmlamp', (0, t + .27, z + s * .25), (.02, .045, .02), 6)
    rr = random.Random(3)
    for i in range(7): m.box('paper', (rr.choice((-1, 1)) * .48, .915 + i * .002, rr.uniform(-2.2, 2.2)), (.22, .005, .3), 0, rot=(0, rr.uniform(-30, 30), 0))
    for z in (-2, -.4, .6, 2.1): m.lathe('gold', [(0, 0), (.05, 0), (.01, .06), (.05, .16), (0, .12)], (.45 if z > 0 else -.45, .91, z), n=8)


@model()
def pew(m):
    m.box('walnut', (0, .45, 0), (3, .06, .45), .01); m.box('walnut', (0, .8, -.24), (3, .5, .05), .01, rot=(-8, 0, 0)); m.box('oak', (0, 1.06, -.28), (3.05, .06, .1), .02)
    m.box('walnut', (0, .15, .4), (2.9, .08, .16), .01)
    for s in (-1.5, 0, 1.5):
        if s: m.extrude('walnut', [(-.32, 0), (.3, 0), (.3, .6), (.15, .7), (-.1, .72), (-.2, 1.15), (-.32, 1.2)], .07, (s, 0, 0), 'zy', .015, seg=1); m.ball('oak', (s, 1.25, -.27), .06, 8)
        else: m.box('walnut', (0, .22, 0), (.06, .44, .4), .01)


@model()
def corona(m):  # hanging ring of candles; origin at the ring, chain rises 8 m
    m.ring('iron', (0, 0, 0), 1.3, .04, n=32, k=5); m.ring('brass', (0, .18, 0), 1.3, .025, n=32, k=4); m.ring('iron', (0, .9, 0), .5, .03, n=16, k=4)
    for i, p in enumerate(around(12, 1.3)):
        m.cyl('iron', p, (p[0], .18, p[2]), .015, n=4); m.cyl('bone', (p[0], .18, p[2]), (p[0], .42, p[2]), .035, n=6); m.ball('warmlamp', (p[0], .48, p[2]), (.025, .05, .025), 6)
        if i % 3 == 0: m.cyl('iron', (p[0], .18, p[2]), (p[0] * .38, .9, p[2] * .38), .015, n=4); m.cyl('iron', (p[0] * .38, .9, p[2] * .38), (0, 2.2, 0), .015, n=4)
    m.cyl('iron', (0, 2.2, 0), (0, 12, 0), .025, n=4)


@model()
def reredos(m):  # gilded Gothic altar screen, 7 m wide
    m.box('walnut', (0, 1.6, 0), (7, 3.2, .4), .04)
    for i in range(7):
        x = (i - 3) * .95; h = 3.4 + (3 - abs(i - 3)) * .7
        m.extrude('navy' if i % 2 else 'velvet', [(x - .36, .8), (x + .36, .8), (x + .36, h - .9), (x, h - .3), (x - .36, h - .9)], .1, (0, 0, .2), 'xy', 0)
        m.extrude('walnut', [(x - .47, 3), (x + .47, 3), (x + .47, h - .8), (x, h), (x - .47, h - .8)], .3, (0, 0, 0), 'xy', .02, seg=1)
        m.tube('gold', [(x - .38, .8, .27), (x - .38, h - .9, .27), (x, h - .25, .27), (x + .38, h - .9, .27), (x + .38, .8, .27)], .04, 5)
        m.lathe('gold', [(0, 0), (.16, 0), (.1, .7), (.12, .9), (0, 1.0)], (x, 1.0, .35), n=8); m.ball('gold', (x, 2.1, .35), .1, 8)
        m.cyl('gold', (x, h, 0), (x, h + .9, 0), .12, .01, 6)
    m.box('gold', (0, .7, .22), (7.1, .12, .1), .02)


# ---------------------------------------------------------------- observatory
@model()
def greatscope(m):  # a telescope several metres tall on a timber mount, aimed up toward +z
    m.lathe('stone', [(0, 0), (1.5, 0), (1.5, .25), (1.3, .3), (0, .3)], n=8, smooth=0)
    for p in around(4, 1.1, .3, .78): m.cyl('walnut', p, (p[0] * .25, 2.6, p[2] * .25), .09, .07, 6)
    m.cyl('bronze', (0, 2.5, 0), (0, 2.8, 0), .4, n=12)
    for s in (1, -1): m.box('bronze', (s * .42, 3.1, 0), (.08, .8, .3), .02)
    k = mark(m)
    m.cyl('brass', (0, 0, -2.4), (0, 0, 2.6), .16, .3, 18); m.cyl('walnut', (0, 0, -.8), (0, 0, 1.2), .25, .29, 18)
    for z in (-2.4, -1.6, -.8, 0, 1.2, 2.0, 2.6): r = .16 + (z + 2.4) / 5 * .14 + .05; m.cyl('bronze', (0, 0, z - .05), (0, 0, z + .05), r, n=18)
    m.cyl('glass', (0, 0, 2.6), (0, 0, 2.66), .28, n=18); m.cyl('brass', (0, 0, -2.9), (0, 0, -2.4), .05, .08, 8); m.cyl('iron', (-.5, 0, 0), (.5, 0, 0), .06, n=8)
    m.cyl('brass', (.3, .25, -1), (.3, .25, .6), .05, n=8)
    moved(m, k, T(0, 3.3, 0, rx=-28))
    m.tube('bronze', [(0, 3.3 - math.sin(a) * 1.3, -math.cos(a) * 1.3) for a in np.linspace(.1, 1.5, 10)], .04, 5)


@model()
def universe(m):  # Mozi's copper sphere on its bed of gears; the sphere turns on part 'spin'
    m.box('stone', (0, .15, 0), (2.2, .3, 2.2), .04); m.box('walnut', (0, .65, 0), (1.5, .7, 1.5), .03)
    for s in range(4):
        k = mark(m)
        for x, y, r in ((-.35, .65, .3), (.15, .72, .22), (.5, .55, .16)):
            pts = [(x + math.cos(a) * r * (1 if i % 2 else .85), y + math.sin(a) * r * (1 if i % 2 else .85)) for i, a in enumerate(np.linspace(0, TAU, 28, endpoint=False))]
            m.extrude('brass' if r < .25 else 'bronze', pts, .06, (0, 0, .79), 'xy', 0); m.cyl('iron', (x, y, .75), (x, y, .86), .05, n=6)
        moved(m, k, T(ry=s * 90))
    m.lathe('bronze', [(0, 1.0), (.6, 1.0), (.5, 1.1), (.2, 1.25), (.18, 1.5), (.4, 1.62), (0, 1.62)], n=16)
    c = (0, 2.55, 0)
    m.ring('bronze', c, 1.22, .05, 'y', 40, 6); m.ring('bronze', c, 1.22, .05, 'x', 40, 6)
    for p in around(4, 1.22, 0, .78): m.limb('bronze', [(p[0] * .5, 1.0, p[2] * .5), (p[0] * .9, 1.6, p[2] * .9), (p[0], 2.55, p[2])], [.06, .05, .05], 6)
    m.part('spin', c)
    m.ball('copper', c, .95, 32)
    for r in ((65, 0, 0), (-55, 50, 0), (23, 0, 0)): m.ring('brass', c, 1.08, .03, n=40, k=5, rot=r)
    m.ring('patina', c, .955, .02, n=40, k=4); m.ring('patina', c, .955, .02, 'z', 40, 4)
    rr = random.Random(3)
    for i in range(70):
        v = Vector((rr.gauss(0, 1), rr.gauss(0, 1), rr.gauss(0, 1))).normalized() * .95; m.ball('cool' if i % 3 else 'warmlamp', (v.x, 2.55 + v.y, v.z), .018 + (i % 5 == 0) * .012, 4)
    m.ball('hot', (.45, 2.8, .8), .11, 10)


@model()
def quadrant(m):  # a mural quadrant in bronze
    m.box('stone', (0, .2, 0), (2.4, .4, .8), .04)
    for s in (-1, 1): m.box('stone', (s * .9, 1.0, 0), (.25, 1.4, .4), .03)
    arc = [(-1 + math.cos(a) * 2, 2.6 - math.sin(a) * 2) for a in np.linspace(0, math.pi / 2, 16)]
    inner = [(-1 + math.cos(a) * 1.75, 2.6 - math.sin(a) * 1.75) for a in np.linspace(math.pi / 2, 0, 16)]
    m.extrude('brass', arc + inner, .06, plane='xy', bevel=0)
    m.box('bronze', (-1, 1.6, 0), (.1, 2.1, .08), .01); m.box('bronze', (0, 2.6, 0), (2.1, .1, .08), .01)
    for a in (.5, 1.05): m.cyl('bronze', (-1, 2.6, 0), (-1 + math.cos(a) * 1.8, 2.6 - math.sin(a) * 1.8, 0), .03, n=5)
    for i in range(19): a = i / 18 * math.pi / 2; m.box('ebony', (-1 + math.cos(a) * 1.88, 2.6 - math.sin(a) * 1.88, .035), (.14 if i % 3 == 0 else .07, .015, .01), 0, rot=(0, 0, -math.degrees(a)))
    m.cyl('iron', (-1.2, 2.75, .08), (-1 + 2.1 * .8, 2.6 - 2.1 * .6, .08), .035, n=6)


@model()
def gnomon(m):  # armillary instrument on a stone drum
    m.lathe('stone', [(0, 0), (.6, 0), (.6, .2), (.4, .3), (.35, .9), (.5, 1.0), (0, 1.0)], n=12)
    c = (0, 1.75, 0); m.cyl('bronze', (0, 1, 0), (0, 1.15, 0), .08, n=8)
    for r, R in (((0, 0, 0), .62), ((90, 0, 0), .62), ((90, 90, 0), .6), ((40, 30, 0), .55), ((-50, 60, 0), .5)): m.ring('brass', c, R, .025, n=32, k=4, rot=r)
    m.ball('patina', c, .14, 12); m.cyl('iron', (0, 1.05, -.3), (0, 2.45, .3), .015, n=4)


@model()
def scrollrack(m):
    for s in (-1, 1): m.box('walnut', (s * .9, .9, 0), (.08, 1.8, .5), .01)
    rr = random.Random(6)
    for j in range(4):
        y = .15 + j * .52; m.box('walnut', (0, y, 0), (1.9, .05, .5), .01)
        if j < 3:
            for i in range(9):
                x = -.72 + (i % 6) * .28 + (i // 6) * .14; yy = y + .1 + (i // 6) * .14
                if rr.random() < .85: m.cyl(rr.choice(['paper', 'manila', 'bamboo']), (x, yy, -.24), (x, yy, .24), .075, n=8); m.cyl('lacquer', (x, yy, .24), (x, yy, .28), .03, n=6)


@model()
def bigscroll(m):  # the operating system of Qin I, unrolled on a stand
    for s in (-1, 1): m.box('lacquer', (s * 1.3, .9, 0), (.1, 1.8, .1), .02); m.box('lacquer', (s * 1.3, .05, 0), (.16, .1, .8), .02)
    m.box('paper', (0, 1.15, 0), (2.4, 1.2, .02), 0)
    for y in (.53, 1.77): m.cyl('walnut', (-1.3, y, 0), (1.3, y, 0), .05, n=8)
    rr = random.Random(1)
    for i in range(22):
        for j in range(12):
            if rr.random() < .7: m.box('ebony' if rr.random() < .9 else 'red', (-1.05 + i * .1, .68 + j * .085, .012), (.05, .04, .005), 0)


# ---------------------------------------------------------------- the modern age and Trisolaris
def tri(r, y, a0=0, n=3, k=1.):
    return [(math.sin(a0 + i / n * TAU) * r, y, math.cos(a0 + i / n * TAU) * r * k) for i in range(n)]


@model(ao=.25)
def monument(m):  # the Pendulum Monument: lattice towers 170 m tall and a mirror weight on a nearly invisible line
    for s in (1, -1):
        X = s * 46
        def sec(y):  # half width and lean of the tower at height y
            t = y / 170; return 11 * (1 - t) ** 1.3 + 2.2, X - s * 8 * t ** 1.5
        m.loft('basalt', [[(X + a * r, y, b * r) for a, b in ((1, .6), (.6, 1), (-.6, 1), (-1, .6), (-1, -.6), (-.6, -1), (.6, -1), (1, -.6))] for r, y in ((17, 0), (17, 3), (14, 5), (13, 8))], smooth=0)
        ys = [8 + i * 13.5 for i in range(13)]
        C = lambda y, i, k=1.: (lambda w, x: (x + (1 if i in (0, 1) else -1) * w * k, y, (1 if i in (0, 3) else -1) * w * k))(*sec(y))
        for i in range(4):
            m.tube('alloy2', [C(y, i) for y in ys], [1.5 - j * .09 for j in range(13)], 6)
            for j in range(12):
                a, b = ys[j], ys[j + 1]; n = (i + 1) % 4
                m.cyl('steel', C(a, i), C(a, n), .45, n=4, cap=False)
                m.cyl('steel', C(a, i), C(b, n), .35, n=4, cap=False); m.cyl('steel', C(a, n), C(b, i), .35, n=4, cap=False)
        m.loft('alien', [[C(y, i, .45) for i in range(4)] for y in ys], smooth=0)
        for j in (3, 7, 11):
            y = ys[j]; m.loft('alien2', [[C(y + d, i, k) for i in range(4)] for d, k in ((-1, 1.25), (1.5, 1.25), (2.5, 1.0))], smooth=0)
            m.loft('cool', [[C(y + d, i, 1.27) for i in range(4)] for d in (.1, .5)], smooth=0, cap=False)
        w, x = sec(170); m.cyl('alloy', (x, 170, 0), (x, 200, 0), 2.2, .1, 8); m.ball('lred', (x, 200, 0), .8, 6)
    # the arch that carries the pivot
    for z in (-3, 3):
        top = [(x, 158 + 16 * (1 - (x / 40) ** 2), z) for x in np.linspace(-40, 40, 17)]; low = [(x, 150 + 12 * (1 - (x / 40) ** 2), z) for x in np.linspace(-40, 40, 17)]
        m.tube('alloy2', top, .9, 6); m.tube('alloy2', low, .9, 6)
        for i in range(16): m.cyl('steel', top[i], low[i + (i % 2)], .3, n=4, cap=False); m.cyl('steel', low[i], top[i], .25, n=4, cap=False)
    m.loft('alien', [tri(r, y, 0, 6) for r, y in ((1, 150), (5, 156), (6, 166), (3, 176), (.2, 184))], smooth=0)
    # the elevated winch that draws the weight aside
    m.cyl('alien2', (95, 0, 0), (88, 60, 0), 5, 2, 6, smooth=0); m.cyl('steel', (88, 62, -4), (88, 62, 4), 4, n=14); m.box('alien', (95, 3, 0), (16, 6, 16), .5, seg=1)
    m.part('bob', (0, 152, 0))
    m.cyl('steel', (0, 152, 0), (0, 62, 0), .12, n=4, cap=False)
    prof = [(0, 14)] + [(13 * math.sin(t * math.pi) ** (.8 if t < .5 else 1.1) * (1 - .25 * t), 14 + t * 50) for t in np.linspace(.04, .97, 26)] + [(0, 64)]
    m.lathe('chrome', prof, n=48, smooth=80)
    m.ring('alien', (0, 36, 0), 11.6, .35, n=48, k=6)


@model()
def console(m):  # a crescent listening desk
    def sweep(mat, prof, a0=-1.05, a1=1.05, n=16, **k):
        m.loft(mat, [[(math.sin(a) * r, y, -math.cos(a) * r + 1.0) for r, y in prof] for a in np.linspace(a0, a1, n)], **k)
    sweep('alien', [(1.25, 0), (1.5, 0), (1.62, .9), (1.7, 1.75), (1.6, 1.8), (1.42, 1.12), (.95, .98), (.95, .9), (1.3, .8)], smooth=35)
    sweep('alloy2', [(.93, .9), (.97, .9), (.97, 1.0), (.93, .99)], smooth=35); sweep('grey', [(1.58, 1.78), (1.72, 1.74), (1.72, 1.8), (1.6, 1.84)])
    sweep('cyan', [(1.3, .74), (1.32, .74), (1.32, .78), (1.3, .78)])
    for i, a in enumerate(np.linspace(-.78, .78, 5)):
        c, s = math.sin(a), -math.cos(a); d = -math.degrees(a)
        m.box('gloss', (c * 1.49, 1.45, s * 1.49 + 1.0), (.5, .42, .02), 0, rot=(-15, d, 0))
        k = mark(m); lit = 'dimg' if i == 2 else 'screen'
        if i % 2: m.tube(lit, [(-.2 + j * .025, math.sin(j * (1.1 + i * .3)) * .08 * math.sin(j / 5), 0) for j in range(17)], .008, 3)
        else:
            for j in range(9): hh = .05 + .22 * abs(math.sin(j * 1.7 + i)); m.box(lit, (-.19 + j * .047, -.15 + hh / 2, 0), (.03, hh, .005), 0)
        for j in range(3): m.box(lit, (-.12 + j * .01, .17 - j * .03, 0), (.16 - j * .04, .012, .005), 0)
        moved(m, k, Matrix.Translation((c * 1.475, 1.45, s * 1.475 + 1.0)) @ Matrix.Rotation(-a, 4, 'Y') @ Matrix.Rotation(math.radians(-15), 4, 'X'))
        m.box('glass', (c * 1.18, 1.065, s * 1.18 + 1.0), (.4, .02, .3), 0, rot=(17, d, 0))
        for j in range(4): m.box('amber' if (i + j) % 5 == 0 else 'cyan', (c * (1.08 + j * .06) + math.cos(a) * .1, 1.05 + j * .018, s * (1.08 + j * .06) + 1.0 + math.sin(a) * .1), (.12 - j * .02, .012, .025), 0, rot=(17, d, 0))
    for a in np.linspace(-1.05, 1.05, 6): m.tube('grey', [(math.sin(a) * r, y, -math.cos(a) * r + 1) for r, y in ((1.52, 0), (1.64, .9), (1.72, 1.78))], .035, 5)


@model()
def cradle(m):  # a seat grown for a long vigil
    m.loft('alien', [tri(r, y, 0, 3) for r, y in ((.45, 0), (.4, .06), (.1, .2), (.1, .4))], smooth=0)
    path = [(.35, .5), (.1, .46), (-.15, .48), (-.3, .7), (-.36, 1.1), (-.32, 1.5), (-.25, 1.7)]
    m.loft('alloy', [[(x * w, y + abs(x) * .08, z + abs(x) * .1) for x in np.linspace(-1, 1, 7)] + [(x * w, y - .05 + abs(x) * .08, z - .04 + abs(x) * .1) for x in np.linspace(1, -1, 7)] for (z, y), w in zip(path, (.24, .3, .3, .28, .3, .24, .12))])
    m.limb('alien2', [(0, .3, 0), (0, .45, -.3), (0, 1.0, -.45), (0, 1.6, -.36)], [.06, .05, .04, .02], 6)


@model()
def dais3(m):  # the princeps' dais; standing height .79
    for i in range(3):
        r = 3.1 - i * .55; y = i * .26
        m.loft('alien' if i != 1 else 'alien2', [tri(r, y, 0, 6), tri(r, y + .2, 0, 6), tri(r - .08, y + .26, 0, 6)], smooth=0)
        m.loft('amber', [tri(r + .01, y + .08, 0, 6), tri(r + .01, y + .11, 0, 6)], smooth=0, cap=False)
    m.loft('alloy', [tri(1.9, .78, 0, 6), tri(1.85, .79, 0, 6)], smooth=0)
    for i in range(9):  # a fan of blades behind
        a = (i - 4) * .3; h = 4.6 - abs(i - 4) * .45; c, s = math.sin(a), -math.cos(a)
        secs = []
        for t, w in ((0, .22), (.3, .3), (.7, .2), (1, .01)):
            r = 1.5 + t * 1.3 + math.sin(t * 3) * .2; y = .6 + t * h; px, pz = -s * w, c * w
            secs.append([(c * r + px, y, s * r + pz), (c * (r + .12), y, s * (r + .12)), (c * r - px, y, s * r - pz), (c * (r - .1), y, s * (r - .1))])
        m.loft('alloy2' if i % 2 else 'alien', secs, smooth=0)
        if i % 2 == 0: m.cyl('amber', (c * 1.42, 1.2, s * 1.42), (c * 2.05, .6 + h * .6, s * 2.05), .025, n=4)


@model()
def emitter(m):  # projector table; top at 1.05
    m.loft('alien', [tri(r, y, 0, 6) for r, y in ((.9, 0), (.9, .08), (.5, .2), (.38, .7), (1.0, .95), (1.0, 1.02))], smooth=0)
    m.lathe('grey', [(1.0, 1.0), (1.02, 1.05), (.9, 1.07), (.85, 1.03), (0, 1.03)], n=36); m.lathe('glass', [(0, 1.04), (.8, 1.04)], n=36)
    m.ring('cyan', (0, 1.06, 0), .86, .015, n=36, k=4); m.ring('cyan', (0, 1.05, 0), .4, .01, n=24, k=4)
    for i in range(3):
        a = i / 3 * TAU; c, s = math.sin(a), math.cos(a)
        m.limb('alien2', [(c * .8, .05, s * .8), (c * .55, .5, s * .55), (c * 1.05, 1.0, s * 1.05), (c * 1.0, 1.3, s * 1.0)], [.07, .05, .05, .015], 6)


@model()
def keystone(m):  # the transmit key on a slim three-sided post; key at 1.0
    m.loft('alien', [tri(r, y) for r, y in ((.34, 0), (.3, .08), (.12, .3), (.14, .8), (.3, .95), (.28, 1.0))], smooth=20)
    m.loft('alloy', [tri(.29, .99), tri(.2, 1.03)], smooth=0); m.cyl('lred', (0, 1.02, 0), (0, 1.08, 0), .08, .07, 16); m.ring('chrome', (0, 1.04, 0), .11, .015, n=20, k=5)


@model()
def stack(m):  # a tall memory stack
    m.loft('alien', [tri(r, y, .5) for r, y in ((.7, 0), (.7, .2), (.55, .3), (.55, 3.0), (.3, 3.4))], smooth=0)
    for j in range(12):
        y = .45 + j * .21; m.loft('alloy2' if j % 4 == 0 else 'alien2', [tri(.6, y, .5), tri(.6, y + .12, .5)], smooth=0)
        if j % 3 == 1: m.loft('cyan' if j != 7 else 'amber', [tri(.565, y + .14, .5), tri(.565, y + .17, .5)], smooth=0, cap=False)


@model()
def pod(m):  # a life-support vessel
    m.lathe('alien', [(0, 0), (.5, 0), (.5, .15), (.35, .3), (0, .3)], n=18); m.lathe('alien', [(0, 2.0), (.35, 2.0), (.45, 2.15), (.2, 2.4), (0, 2.4)], n=18)
    m.cyl('dimg', (0, .5, 0), (0, 1.8, 0), .2, .2, 12)
    for y in (.6, .9, 1.2, 1.5): m.ring('alien', (0, y, 0), .365, .06, n=18, k=4)
    for p in around(3, .42): m.cyl('alloy2', (p[0], .1, p[2]), (p[0], 2.2, p[2]), .03, n=5)
    for y in (.8, 1.5): m.ring('alloy2', (0, y, 0), .37, .02, n=18, k=4)


@model()
def tophat(m):
    m.lathe('trim', [(0, .16), (.09, .16), (.085, .02), (.15, .015), (.15, 0), (0, 0)], n=18); m.cyl('velvet', (0, .02, 0), (0, .05, 0), .088, n=18)
    for i in range(5): m.cyl('brass', (.2 + i * .05, 0, (i % 2) * .08 - .1), (.2 + i * .05, .006, (i % 2) * .08 - .1), .018, n=8)


@model()
def lumen(m):  # a slender plaza light, 5 m; lamp at 4.6
    m.loft('alien', [tri(r, y) for r, y in ((.25, 0), (.2, .3), (.07, 1.0), (.05, 4.2))], smooth=0)
    m.loft('cool', [tri(r, y) for r, y in ((.04, 4.2), (.13, 4.6), (.02, 5.1))], smooth=0)
    for p in around(3, .16, 4.6): m.tube('alloy2', [(p[0] * .3, 4.1, p[2] * .3), p, (p[0] * .2, 5.2, p[2] * .2)], .015, 4)


@model(ao=.3)
def battery(m):  # an emplacement of the planetary defence; aimed up and toward +z
    m.loft('alien', [tri(r, y, 0, 6) for r, y in ((11, 0), (11, 3), (8, 5), (7, 10), (5, 12))], smooth=0)
    for i in range(6): a = i / 6 * TAU + TAU / 12; m.box('alien2', (math.sin(a) * 9, 5, math.cos(a) * 9), (1.5, 10, 5), .2, rot=(0, math.degrees(a), 0), seg=1, taper=(1, .4))
    k = mark(m)
    m.cyl('alloy2', (0, 0, -4), (0, 0, 24), 1.8, 1.0, 12)
    for z in range(0, 24, 4): m.cyl('alien', (0, 0, z), (0, 0, z + 1), 2.4 - z * .04, n=12)
    for i in range(3): a = i / 3 * TAU; m.cyl('steel', (math.cos(a) * 2.6, math.sin(a) * 2.6, -2), (math.cos(a) * 1.4, math.sin(a) * 1.4, 20), .4, n=6)
    m.cyl('cyan', (0, 0, 24), (0, 0, 24.5), .9, n=10)
    moved(m, k, T(0, 13, 0, rx=-58))
