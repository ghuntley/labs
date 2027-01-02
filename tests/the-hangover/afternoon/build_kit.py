"""blender -b --python tests/the-hangover/afternoon/build_kit.py"""
import os, sys, math, random
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from model import *
from mathutils import Vector, noise

hgb.clear()
R = random.Random(4)

UP = S('upholstery', 'up'); WOOD = S('wood_dark', 'wood'); LEATHER = S('leather', 'up'); PIL = S('fabric', 'pillow', color='#c8a060')
GOLD = S('gold'); BRASS = S('brass'); SHADE = S('lampshade', double=1); STONE = S('limestone', 'stone'); IRON = S('iron')


def legs(m, w, d, h, r=0.03, mat=WOOD, inset=0.08):
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.lathe(mat, [(0, 0), (r * .6, 0), (r, h * .8), (r * 1.1, h), (0, h)], sx * (w / 2 - inset), 0, sz * (d / 2 - inset), seg=8)


def sofa(name, w, seats, mat=UP, tufted=False, d=0.95, h=0.88):
    m = Model(name); arm = 0.2
    legs(m, w, d, 0.1)
    m.cushion(mat, 0, 0.1, 0, w - 0.04, 0.2, d - 0.04, puff=0.03, n=3)
    m.cushion(mat, 0, 0.25, -d / 2 + 0.12, w - 0.1, h - 0.27, 0.24, puff=0.08, n=4)
    for s in (-1, 1):
        m.cushion(mat, s * (w / 2 - arm / 2), 0.1, 0, arm, 0.5, d, puff=0.06, n=3)
        if tufted: m.tube(mat, [(s * (w / 2 - arm / 2 + 0.02), 0.6, -d / 2 + 0.05), (s * (w / 2 - arm / 2 + 0.02), 0.6, d / 2 - 0.02)], 0.12, seg=12)
    iw = w - 2 * arm; cw = iw / seats
    for i in range(seats):
        x = -iw / 2 + cw * (i + .5)
        m.cushion(mat, x, 0.29, 0.1, cw - 0.01, 0.17, d - 0.24, puff=0.18, n=4)
        m.cushion(mat, x, 0.44, -d / 2 + 0.3, cw - 0.02, 0.42, 0.18, puff=0.3, n=4, rx=-0.18)
        if tufted:
            for a in range(3):
                for b in range(2): m.ball(mat, x + (a - 1) * cw * .28, 0.58 + b * 0.16, -d / 2 + 0.41 - b * 0.03, 0.018, sub=1)
    if seats > 1 and not tufted:
        for s in (-1, 1): m.cushion(PIL, s * (iw / 2 - 0.25), 0.46, -0.05, 0.42, 0.4, 0.13, puff=0.6, n=4, ry=-s * 0.4, rx=-0.25)
    return m.build()


sofa('sofa', 2.8, 3); sofa('armchair', 1.0, 1, d=0.9)
sofa('chesterfield', 3.6, 3, LEATHER, True, 1.05); sofa('clubchair', 1.05, 1, LEATHER, True, 1.0)

# coffee table
m = Model('ctable'); w, d, h = 1.3, 0.7, 0.42
m.prism(WOOD, rrect(w, d, 0.06), h - 0.05, 0.05, b=0.012, seg=2)
m.box(WOOD, 0, h - 0.13, 0, w - 0.14, 0.08, d - 0.14, 0.005)
m.box(WOOD, 0, 0.1, 0, w - 0.16, 0.025, d - 0.16, 0.005)
for sx in (-1, 1):
    for sz in (-1, 1): m.lathe(WOOD, [(0, 0), (.025, 0), (.035, .1), (.03, .2), (.045, .26), (.035, h - .05), (0, h - .05)], sx * (w / 2 - .08), 0, sz * (d / 2 - .08), seg=10)
m.build()

m = Model('sidetable')
m.lathe(WOOD, [(0, 0), (.18, 0), (.18, .03), (.06, .08), (.035, .2), (.06, .3), (.03, .42), (.05, .55), (.25, .56), (.26, .58), (.25, .6), (0, .6)], seg=20)
m.build()

m = Model('lamp')
m.lathe(S('ceramic', 'base', color='#3a6a70'), [(0, 0), (.08, 0), (.09, .02), (.13, .12), (.11, .22), (.04, .3), (.03, .34), (0, .34)], seg=16)
m.cyl(BRASS, 0, .34, 0, .012, .2, seg=6)
m.lathe(SHADE, [(.2, .36), (.14, .62)], seg=20)
m.build()

m = Model('floorlamp')
m.lathe(BRASS, [(0, 0), (.16, 0), (.15, .03), (.03, .08), (.015, .2), (.015, 1.4), (0, 1.4)], seg=12)
m.lathe(SHADE, [(.26, 1.3), (.19, 1.65)], seg=20)
m.build()

# round foyer table
m = Model('roundtable')
m.lathe(WOOD, [(0, 0), (.4, 0), (.4, .06), (.2, .12), (.12, .3), (.2, .45), (.1, .65), (.3, .78), (0, .78)], seg=20, flutes=10, depth=.08)
m.lathe(S('marble', 'top'), [(0, .78), (.68, .78), (.71, .81), (.68, .85), (0, .85)], seg=32)
m.build()

# urn and planters
m = Model('urn')
m.box(STONE, 0, 0, 0, .6, .5, .6, .02)
m.box(STONE, 0, .5, 0, .7, .08, .7, .02)
m.lathe(STONE, [(0, .58), (.2, .58), (.2, .63), (.1, .7), (.1, .78), (.3, .9), (.42, 1.1), (.4, 1.25), (.46, 1.32), (.46, 1.38), (.38, 1.38), (.36, 1.3), (0, 1.3)], seg=32, flutes=16, depth=.06)
m.build()

m = Model('pot')
m.lathe(S('ceramic', 'pot', color='#b86a44'), [(0, 0), (.17, 0), (.25, .4), (.27, .41), (.27, .48), (.23, .48), (.22, .42), (0, .42)], seg=18)
m.build()

m = Model('vase')
m.lathe(S('ceramic', 'vase', color='#e8e4dc'), [(0, 0), (.08, 0), (.14, .15), (.1, .3), (.06, .36), (.09, .42), (.07, .42), (0, .38)], seg=16)
m.build()

# tiered fountain, radius 3.5
m = Model('fountain')
m.lathe(STONE, [(3.5, 0), (3.5, .12), (3.42, .16), (3.42, .55), (3.55, .6), (3.55, .7), (3.48, .75), (3.2, .75), (3.15, .7), (3.15, .1), (0, .1)], seg=48)
m.lathe(STONE, [(0, .1), (.8, .1), (.8, .7), (.6, .8), (.4, 1.0), (.5, 1.2), (.35, 1.5), (1.2, 1.75), (1.7, 2.0), (1.75, 2.12), (1.6, 2.12), (1.2, 1.95), (.3, 1.95), (.25, 2.3), (.32, 2.45), (.2, 2.7), (.8, 2.9), (.95, 3.1), (.85, 3.12), (.6, 3.0), (.15, 3.0), (.12, 3.3), (.2, 3.45), (.1, 3.6), (0, 3.75)], seg=48, flutes=12, depth=.07)
for i in range(8):
    a = TAU * i / 8
    m.ball(STONE, math.sin(a) * 3.36, .85, math.cos(a) * 3.36, .14, sub=2)
m.build()

m = Model('baluster')
m.box(STONE, 0, 0, 0, .2, .08, .2, .01)
m.lathe(STONE, [(.08, .08), (.09, .12), (.06, .16), (.1, .3), (.08, .42), (.045, .55), (.07, .6), (.06, .64)], seg=10)
m.box(STONE, 0, .64, 0, .2, .06, .2, .01)
m.build()

# chandelier hanging from origin
def chandelier(name, r, tiers, arms):
    m = Model(name); CR = S('emissive', 'crystal', color='#ffd9a0', glowK=1.6); BULB = S('emissive', 'bulb', color='#ffc070', glowK=6)
    drop = r * 1.1
    m.cyl(GOLD, 0, -drop * .3, 0, .02, drop * .3, seg=6)
    m.lathe(GOLD, [(0, -drop * 1.15), (.05 * r, -drop * 1.05), (.12 * r, -drop * .9), (.06 * r, -drop * .7), (.1 * r, -drop * .55), (.04 * r, -drop * .35), (0, -drop * .28)], seg=12)
    for t in range(tiers):
        rr = r * (1 - t * .32); y = -drop * (.85 - t * .25); n = arms - t * 2
        m.sweep(GOLD, [(math.cos(TAU * i / 24) * rr, y, math.sin(TAU * i / 24) * rr) for i in range(24)], circle(.02 * r + .005, 5), closed=True)
        for i in range(n):
            a = TAU * (i + t * .5) / n; c, s = math.cos(a), math.sin(a)
            m.tube(GOLD, bez((0, y + .05 * r, 0), (c * rr * .5, y - .2 * r, s * rr * .5), (c * rr, y, s * rr), n=6), .015 * r + .004, seg=5, caps=False)
            m.lathe(GOLD, [(0, 0), (.06 * r, .03 * r), (.02 * r, .04 * r)], c * rr, y, s * rr, seg=8)
            m.cyl(S('wax'), c * rr, y + .03 * r, s * rr, .018 * r + .005, .12 * r, seg=6)
            m.ball(BULB, c * rr, y + .19 * r, s * rr, .035 * r + .01, (1, 1.5, 1), sub=1)
        k = n * 3
        for i in range(k):
            a = TAU * i / k; L = r * (.12 + .1 * (i % 2))
            m.lathe(CR, [(0, -L - .08 * r), (.025 * r, -L - .03 * r), (0, -L + .02 * r)], math.cos(a) * rr, y, math.sin(a) * rr, seg=4, angle=10)
            m.lathe(CR, [(0, -L), (.012 * r, -L * .5), (0, 0)], math.cos(a) * rr, y, math.sin(a) * rr, seg=4, angle=10)
    return m.build()

chandelier('chandelier', 0.8, 2, 10)

m = Model('sconce')
m.box(BRASS, 0, -.12, .01, .12, .26, .03, .01)
m.tube(BRASS, bez((0, 0, .02), (0, -.1, .18), (0, .05, .2), n=6), .012, seg=6)
m.lathe(SHADE, [(.11, .05), (.07, .24)], 0, 0, .2, seg=14)
m.build()

m = Model('lantern')
m.box(IRON, 0, -.2, .02, .14, .4, .04)
m.tube(IRON, [(0, .1, 0), (0, .15, .25)], .02)
m.lathe(IRON, [(0, -.3), (.06, -.25), (.12, -.2), (.12, -.18), (0, -.18)], 0, 0, .25, seg=6)
m.lathe(S('emissive', 'bulb', color='#ffb860', glowK=3), [(.1, -.18), (.14, .12)], 0, 0, .25, seg=6, angle=10)
m.lathe(IRON, [(0, .12), (.18, .12), (.05, .26), (0, .32)], 0, 0, .25, seg=6, angle=10)
m.build()

# trophy
m = Model('trophy')
m.box(WOOD, 0, 0, 0, .18, .1, .18, .01)
m.lathe(GOLD, [(0, .1), (.07, .1), (.02, .16), (.03, .2), (.02, .24), (.1, .32), (.12, .46), (.11, .46), (0, .36)], seg=14)
for s in (-1, 1): m.tube(GOLD, bez((s * .1, .43, 0), (s * .2, .42, 0), (s * .07, .3, 0), n=6), .01, seg=5)
m.build()

m = Model('belt')
m.grid(S('leather', 'strap', color='#7a1018'), 16, 1, lambda u, v: ((u - .5) * 1.1, (v - .5) * (.12 + .14 * math.exp(-((u - .5) * 4) ** 2)), 0))
m.lathe(GOLD, [(0, 0), (.17, 0), (.16, .02), (.1, .03), (0, .04)], 0, 0, .005, seg=20, rx=PI / 2, sz=.8)
for s in (-1, 1):
    for k in (1, 2): m.lathe(GOLD, [(0, 0), (.06, 0), (.05, .02), (0, .025)], s * (.14 + k * .13), 0, .005, seg=10, rx=PI / 2)
m.build()

# lounger
m = Model('lounger'); TEAK = S('wood_light', 'frame'); CUSH = S('fabric', 'up', color='#e8dcc0')
for s in (-1, 1):
    m.box(TEAK, s * .36, .22, 0, .05, .1, 2.0, .01)
    for z in (-.85, .85): m.box(TEAK, s * .34, 0, z, .06, .25, .06, .01)
m.box(TEAK, 0, .26, 0, .7, .04, 1.95, .005)
m.cushion(CUSH, 0, .3, .32, .7, .1, 1.3, puff=.2, n=3)
m.cushion(CUSH, 0, .5, -.62, .7, .1, .75, puff=.2, n=3, rx=.75)
m.box(TEAK, 0, .5, -.7, .66, .03, .75, .005, rx=.75)
m.build()

# crib
m = Model('crib'); W = S('plastic', 'paint', color='#f0ece4', rough=.5)
for sx in (-1, 1):
    for sz in (-1, 1):
        m.box(W, sx * .68, 0, sz * .38, .06, 1.0, .06, .01); m.ball(W, sx * .68, 1.03, sz * .38, .04, sub=1)
    m.box(W, sx * .68, .3, 0, .03, .65, .74, .01)
for sz in (-1, 1):
    m.box(W, 0, .92, sz * .38, 1.36, .05, .04, .01); m.box(W, 0, .3, sz * .38, 1.36, .06, .04, .01)
    for i in range(13): m.cyl(W, -.6 + i * .1, .35, sz * .38, .012, .58, seg=6)
m.cushion(S('linen', 'sheet', color='#bcd8e8'), 0, .36, 0, 1.3, .14, .7, puff=.05, n=2)
m.build()

# baby swing
m = Model('swing'); FR = S('plastic', 'paint', color='#e8e8e8')
for s in (-1, 1):
    m.tube(FR, bez((s * .33, .02, .38), (s * .33, 1.9, 0), (s * .33, .02, -.38), n=10), .018, seg=6)
m.tube(FR, [(-.33, .95, 0), (.33, .95, 0)], .02)
for s in (-1, 1): m.tube(FR, [(s * .25, .95, 0), (s * .22, .4, 0)], .012, seg=5)
m.cushion(S('fabric', 'up', color='#8ac0a8'), 0, .3, .02, .44, .1, .4, puff=.3, n=3)
m.cushion(S('fabric', 'up', color='#8ac0a8'), 0, .36, -.16, .44, .4, .1, puff=.3, n=3, rx=-.4)
m.build()

# office chair
m = Model('chair'); SEAT = S('plastic', 'seat', color='#2c4a6a')
for sx in (-1, 1):
    m.tube('chrome', [(sx * .2, 0, .2), (sx * .2, .43, .18), (sx * .2, .43, -.18), (sx * .2, 0, -.22)], .012, seg=6)
    m.tube('chrome', [(sx * .2, .43, -.18), (sx * .19, .8, -.24)], .012, seg=6)
m.cushion(SEAT, 0, .43, 0, .44, .05, .42, puff=.1, n=2)
m.cushion(SEAT, 0, .62, -.24, .42, .26, .04, puff=.2, n=2, rx=-.12)
m.build()

# bench slats are procedural; lectern
m = Model('lectern')
m.box(WOOD, 0, 0, 0, .6, .06, .5, .01)
m.box(WOOD, 0, .06, .05, .5, .95, .3, .01, taper=1.1)
m.box(WOOD, 0, 1.05, 0, .72, .05, .55, .01, rx=-.25)
m.box(WOOD, 0, 1.0, .2, .66, .12, .04, .01)
m.lathe(GOLD, [(0, 0), (.12, 0), (.11, .02), (0, .03)], 0, .7, .21, seg=16, rx=PI / 2)
m.build()

# rocks
for i in range(3):
    m = Model(f'rock{i}'); m.rock(S('rock', 'rock'), 0, .3, 0, 1, .7 + i * .15, .8, seed=i + 1, sub=3, rough=.35, flat=.5, strata=.03 * i); m.build()

# palm: trunk 10 m, crown separate fronds
def palm(name, H, lean, seed):
    rnd = random.Random(seed); m = Model(name)
    pts = [(lean * (i / 12) ** 2, H * i / 12, 0) for i in range(13)]
    m.tube(S('palm_bark'), pts, .25, seg=10, radii=[.42 - .2 * min(1, i / 3) - .04 * i / 12 for i in range(13)], caps=False)
    top = Vector(pts[-1])
    m.ball(S('bark', 'skirt', color='#6a5a40'), top.x, top.y - .5, 0, .55, (1, 1.5, 1), sub=2)
    LEAF = S('hedge', 'frondleaf', color='#4a6a2a', relief=False, double=1)
    for k in range(16):
        a = k * 2.4; up = .9 - (k / 16) * 1.3; L = rnd.uniform(3.0, 3.8)
        d = Vector((math.cos(a), 0, math.sin(a))); side = Vector((-d.z, 0, d.x))
        def at(t): return top + d * (L * t * (1 - .3 * max(up, 0))) + Vector((0, L * (up * t - .75 * t * t), 0))
        n = 9
        for i in range(n):
            t0, t1 = i / n, (i + 1) / n; p0, p1 = at(t0), at(t1)
            w0 = .75 * math.sin(PI * min(.98, t0 * .9 + .08)); w1 = .75 * math.sin(PI * min(.99, t1 * .9 + .08))
            for s in (-1, 1):
                for q in range(2):
                    b0 = p0.lerp(p1, q / 2); b1 = p0.lerp(p1, q / 2 + .4)
                    tip = p1 + side * s * (w0 + w1) / 2 + Vector((0, -.35, 0)) + d * .3
                    m.grid(LEAF, 1, 1, lambda u, v, b0=b0, b1=b1, tip=tip: tuple((b0.lerp(b1, u)).lerp(tip + (b1 - b0) * (u - .5) * .2, v)))
    return m.build()

palm('palm0', 9, .6, 1); palm('palm1', 12, -.8, 2)

# cheap palm for long roads
m = Model('palm_lo'); rnd = random.Random(3); LEAF = S('hedge', 'frondleaf', color='#4a6a2a', relief=False, double=1)
m.tube(S('palm_bark'), [(0, 0, 0), (.1, 5, 0), (.4, 10, 0)], .25, seg=6, radii=[.38, .24, .2], caps=False)
m.ball(S('bark', 'skirt', color='#6a5a40'), .4, 9.6, 0, .5, (1, 1.4, 1), sub=1)
top = Vector((.4, 10, 0))
for k in range(11):
    a = k * 2.4; up = .8 - (k / 11) * 1.1; d = Vector((math.cos(a), 0, math.sin(a))); side = Vector((-d.z, 0, d.x))
    def f(u, v, d=d, side=side, up=up):
        w = .6 * math.sin(PI * min(.97, v * .9 + .07)); q = (u - .5) * 2
        return tuple(top + d * 3.3 * v + Vector((0, 3.3 * (up * v - .75 * v * v) - abs(q) * .3, 0)) + side * q * w)
    m.grid(LEAF, 2, 4, f)
m.build()

# distant car
m = Model('car_lo'); P = S('car_paint', 'paint'); G = S('lacquer', 'glass', color='#10161c', rough=.08)
m.box(P, 0, .25, 0, 1.84, .68, 4.6, 0); m.box(G, 0, .93, -.2, 1.6, .48, 2.4, 0, taper=.8); m.box('rubber', 0, 0, 0, 1.7, .3, 3.6, 0)
m.build()

# desert shrub / yucca
m = Model('yucca'); YL = S('hedge', 'frondleaf', color='#4a6a2a', relief=False, double=1)
m.tube('bark', [(0, 0, 0), (.05, .8, 0), (0, 1.4, .05)], .12, seg=7, radii=[.16, .12, .1])
for i in range(40):
    a = i * 2.4; e = -.6 + 2 * (i / 40); d = Vector((math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)))
    s = d.cross(Vector((0, 1, 0))).normalized() * .04; b = Vector((0, 1.4, 0))
    m.grid(YL, 1, 1, lambda u, v, d=d, s=s, b=b: tuple(b + d * v * .7 + s * (u - .5) * 2 * (1 - v * .95)))
m.build()

# broadleaf tree
def canopy(m, LEAF, rnd, c, rad, n, size, sy=.8):
    for j in range(n):
        d = Vector((rnd.gauss(0, 1), rnd.gauss(.25, 1), rnd.gauss(0, 1))).normalized()
        q = rad * rnd.uniform(.45, 1.05)
        p = c + Vector((d.x * q, d.y * q * sy, d.z * q))
        jit = Vector((rnd.gauss(0, .5), rnd.gauss(.4, .5), rnd.gauss(0, .5)))
        m.leafcard(LEAF, p, d + jit, size * rnd.uniform(.8, 1.25), rnd.uniform(0, 6))


def tree(name, seed, H=7, spread=3.2, n=60):
    rnd = random.Random(seed); m = Model(name); LEAF = S('foliage')
    trunk = [(0, -.2, 0), (.1, H * .2, 0), (0, H * .42, .1)]
    m.tube('bark', trunk, .3, seg=10, radii=[.42, .3, .24], caps=False)
    top = Vector(trunk[-1])
    for i in range(8):
        a = i * 2.4 + seed; r = spread * (rnd.uniform(.5, .9) if i else .1); c = Vector((math.cos(a) * r, H * (rnd.uniform(.6, .85) if i else .95), math.sin(a) * r))
        m.tube('bark', bez(top, top.lerp(c, .5) + Vector((0, .3, 0)), c, n=4), .12, seg=6, radii=[.18, .14, .1, .07, .04], caps=False)
        canopy(m, LEAF, rnd, c, 1.8, n, 1.05)
    return m.build()

tree('tree0', 1); tree('tree1', 5, 8.5, 3.6)

# tall cypress
m = Model('cypress'); rnd = random.Random(8)
m.tube('bark', [(0, 0, 0), (0, 3, 0)], .15, seg=6, caps=False)
for i in range(9):
    t = i / 8; rad = .75 * math.sin(PI * (.15 + t * .8)) + .1
    canopy(m, S('foliage'), rnd, Vector((0, 1.0 + t * 6.5, 0)), rad, 12, .9 + rad * .5, 1.2)
m.build()

m = Model('bush'); LEAF = S('foliage')
canopy(m, LEAF, R, Vector((0, .5, 0)), .7, 34, .75)
m.build()

# houseplant
m = Model('houseplant'); HL = S('hedge', 'frondleaf', color='#4a6a2a', relief=False, double=1)
for i in range(14):
    a = i * 2.4; L = R.uniform(.7, 1.2); d = Vector((math.cos(a), 0, math.sin(a))); s = Vector((-d.z, 0, d.x))
    m.grid(HL, 2, 6, lambda u, v, d=d, s=s, L=L: tuple(d * (.55 * v * v * L) + Vector((0, .4 + L * (v * 1.3 - .6 * v * v), 0)) + s * (u - .5) * .28 * math.sin(PI * min(.97, v * .95 + .03)) + Vector((0, abs(u - .5) * .05, 0))))
m.build()

# simple parked car body for distant lots, 1.85 x 4.6
def car(name, kind):
    m = Model(name); P = S('car_paint', 'paint'); G = S('lacquer', 'glass', color='#10161c', rough=.08)
    L, W, base, belt, roof = {'sedan': (4.6, 1.84, .25, .92, 1.42), 'suv': (4.8, 1.96, .35, 1.18, 1.82), 'pickup': (5.4, 2.0, .4, 1.25, 1.88)}[kind]
    h = L / 2
    with m.push(ry=-PI / 2):  # local x -> +z
        m.slab(P, [(-h + .05, base + .12), (-h + .2, base), (h - .2, base), (h, base + .18), (h - .03, belt - .28), (h - .35, belt - .1), (h * .42, belt), (-h + .1, belt + .03), (-h, belt - .15)], 0, W, b=.09)
        cab = {'sedan': [(h * .45, belt - .02), (h * .12, roof), (-h * .38, roof), (-h * .72, belt)], 'suv': [(h * .45, belt - .02), (h * .2, roof), (-h + .2, roof), (-h + .08, belt)], 'pickup': [(h * .45, belt - .02), (h * .22, roof), (-h * .25, roof), (-h * .28, belt)]}[kind]
        m.slab(G, cab, 0, W - .26, b=.06)
        x0, x1 = cab[2][0], cab[1][0]
        m.box(P, (x0 + x1) / 2, roof - .04, 0, x1 - x0 + .05, .08, W - .3, .03)
        for s in (-1, 1): m.box(P, (x0 + x1) / 2, belt, s * (W / 2 - .14), .1, roof - belt, .04, .01)
        if kind == 'pickup': m.box('rubber', -h * .64, belt + .02, 0, h * .62, .03, W - .3, 0)
        for s in (-1, 1):
            m.box(S('chrome'), h - .04, belt - .32, s * (W / 2 - .3), .06, .12, .36, .02)
            m.box(S('plastic', 'tail', color='#a01818'), -h + .01, belt - .25, s * (W / 2 - .25), .06, .14, .34, .02)
            for x in (-h * .62, h * .62):
                r = .33 if kind == 'sedan' else .4
                m.lathe('rubber', [(0, -.12), (r * .9, -.12), (r, -.08), (r, .08), (r * .9, .12), (0, .12)], x, r, s * (W / 2 - .1), seg=14, rx=PI / 2)
                m.lathe('steel', [(0, 0), (r * .6, 0), (r * .5, .02), (0, .03)], x, r, s * (W / 2 + .015), seg=10, rx=s * PI / 2)
        m.box('chrome', h - .02, base + .15, 0, .08, .1, W * .8, .02)
    return m.build()

for k in ('sedan', 'suv', 'pickup'): car('car_' + k, k)

# vet kit
m = Model('vetkit'); RED = S('plastic', 'red', color='#b8281e'); WH = S('plastic', 'white', color='#f4f4f0')
m.box(RED, 0, 0, 0, .4, .26, .15, .02, seg=2)
m.tube(RED, [(-.08, .26, 0), (-.07, .31, 0), (.07, .31, 0), (.08, .26, 0)], .012)
for s in (-1, 1):
    m.box(WH, 0, .07, s * .076, .05, .13, .006, 0); m.box(WH, 0, .11, s * .076, .13, .05, .006, 0)
m.build()

export('afternoon/kit.glb')
