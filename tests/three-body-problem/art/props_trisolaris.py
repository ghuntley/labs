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
