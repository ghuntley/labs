"""Finer modelling for the Anathem kit. Runs inside Blender, called from models.py.
TRIM adds silhouette detail to plain architecture and machinery: cornices, dentils,
battlements, finials, rooftop plant, rails and cables.
The remaining pieces are small clutter that core/dress.js scatters through each place."""
import math, random
from kit import *
from atlas import fol

STONE = (1, 0.97, 0.92); DARKW = (0.55, 0.45, 0.4); WARM = (1.0, 0.62, 0.3)
TRIM, NEW = {}, {}


def trim(name):
    def w(f): TRIM[name] = f; return f
    return w


def new(ao=0.3, ground=True):
    def w(f): NEW[f.__name__] = (f, ao, ground); return f
    return w


def register(REG):
    for n, extra in TRIM.items():
        f, ao, g = REG[n]
        REG[n] = ((lambda p, f=f, extra=extra: (f(p), extra(p, random.Random(p.name + '+')))), ao, g)
    REG.update(NEW)


def sag(a, b, drop, n=8):
    a, b = Vector(a), Vector(b)
    return [a.lerp(b, i / n) - Vector((0, drop * 4 * (i / n) * (1 - i / n), 0)) for i in range(n + 1)]


def finial(p, x, y, z, s=1.0, n=8):
    if n <= 6: return p.lathe([(r * s, h * s) for r, h in ((.16, 0), (.08, .16), (.14, .36), (.05, .55), (0, .9))], x, y, z, n)
    p.lathe([(r * s, h * s) for r, h in ((.16, 0), (.16, .08), (.08, .14), (.07, .22), (.14, .34), (.12, .44), (.04, .56), (.05, .62), (0, .9))], x, y, z, n)


def rail(p, pts, h=1.0, r=.03, gap=1.5):
    """A handrail along a polyline."""
    for a, b in zip(pts, pts[1:]):
        a, b = Vector(a), Vector(b); up = Vector((0, h, 0))
        p.tube([a + up, b + up], r, 4); p.tube([a + up * .5, b + up * .5], r * .7, 4)
        k = max(1, round((b - a).length / gap))
        for i in range(k + (1 if tuple(b) == tuple(pts[-1]) else 0)): q = a.lerp(b, i / k); p.tube([q, q + up], r, 4, cap=False)


def pebble(p, x, y, z, r, seed, s=(1, .6, 1), sub=1):
    p.rock(x, y, z, r, s, sub, .35, seed, ry=seed * 47, flat=-r * .3)


# ================================================================== silhouette detail on existing pieces
@trim('wall')
def _(p, R):
    p.use('ashlar', 1.0)
    for i in range(10): p.box(-1.8 + i * .4, 5.46, .15, .2, .14, .14)          # dentils under the cornice
    p.box(0, 5.3, .03, 4, .08, .08)
    p.use('block', 1.05); p.box(0, .9, .07, 4, .07, .16, bev=.02)               # plinth cap
    p.use('ashlar', 1.03); p.box(1.9, .97, .05, .2, 4.33, .1); p.box(-1.9, .97, .05, .2, 4.33, .1)  # pilaster strips at the joints
    p.box(1.86, 5.05, .1, .28, .25, .2); p.box(-1.86, 5.05, .1, .28, .25, .2)


@trim('wall_win')
def _(p, R):
    p.use('ashlar', 1.0)
    for i in range(10): p.box(-1.8 + i * .4, 5.46, .15, .2, .14, .14)
    p.use('block', 1.05); p.box(0, .9, .07, 4, .07, .16, bev=.02)
    p.use('marble', (1, .95, .9))
    for s in (-1, 1): p.box(s * .8, 1.2, .07, .16, .25, .16, taper=1.5); p.box(s * .98, 3.75, .03, .24, .1, .22, bev=.02)
    p.box(0, 5.0, .05, .22, .34, .2, bev=.02)


@trim('wall_door')
def _(p, R):
    p.use('ashlar', 1.0)
    for i in range(10): p.box(-1.8 + i * .4, 5.46, .15, .2, .14, .14)
    p.use('marble', (1, .95, .9))
    for s in (-1, 1): p.box(s * 1.1, 0, .02, .3, .4, .32, bev=.03); p.box(s * 1.1, 2.3, .02, .32, .14, .34, bev=.02)
    p.box(0, 3.75, .06, .26, .4, .24, bev=.03)
    p.use('metal', .3); p.torus(.6, 1.2, -.2, .09, .015, 10, 4, rx=90)


@trim('wall_glass')
def _(p, R):
    p.use('ashlar', 1.0)
    for i in range(8): p.box(-2.6 + i * .743, 3.1, .1, .26, .2, .2); p.box(-2.6 + i * .743, 13.25, .15, .28, .25, .3)
    p.use('marble', (1, .95, .9))
    for s in (-1, 1):
        p.box(s * 1.42, 9.4, 0, .4, .2, .4, bev=.03)
        p.cyl(s * 2.3, 3.55, .1, .12, 6.5, 6); finial(p, s * 2.3, 10.05, .1, 1.6)
    p.box(0, 11.3, .08, .4, .6, .4, bev=.04)


@trim('arcade')
def _(p, R):
    p.use('ashlar', .95)
    for i in range(8):
        for s in (-1, 1): p.box(-1.75 + i * .5, 5.05, s * .34, .22, .15, .12)
    p.use('marble', (1, .95, .88)); p.box(0, 4.95, .05, .3, .3, .86, bev=.03)


@trim('rampart')
def _(p, R):
    p.use('block', 1.1)
    for i in range(5):
        x = -3.2 + i * 1.6; p.box(x, 5.3, 0, .9, .8, 1.2)
    p.use('ashlar', .95)
    for i in range(5): p.box(-3.2 + i * 1.6, 6.1, 0, 1.0, .12, 1.3, taper=.8)
    for i in range(10): p.box(-3.6 + i * .8, 4.7, 0, .3, .3, 1.72)
    p.box(3.6, 4.2, .85, .6, .5, .45, taper=.3)
    p.use('block', 1.1); p.box(-.4, 0, .9, .8, 4.2, .6, taper=.7); p.use('ashlar', .95); p.box(-.4, 4.2, .85, .6, .5, .45, taper=.3)


@trim('lowwall')
def _(p, R):
    p.use('ashlar', .95); p.box(1.8, 0, 0, .44, 1.25, .8, bev=.03); p.box(1.8, 1.25, 0, .5, .1, .86, bev=.02)
    p.use('wall', 1.1)
    for i in range(6): p.rock(-1.7 + i * .6 + R.uniform(-.1, .1), R.uniform(.2, .8), R.choice((-.3, .3)), .14, (1.4, .8, .5), 1, .3, i)


@trim('balustrade')
def _(p, R):
    p.use('ashlar', STONE); p.box(1.85, 0, 0, .3, 1.15, .46, bev=.02); finial(p, 1.85, 1.15, 0, .8, 6)


@trim('house')
def _(p, R):
    p.use('block', 1.0); p.box(3, 11.5, 1, 1.2, .2, 1.2); p.box(-3.5, 8, -1, .9, 3.2, .9); p.box(-3.5, 11.2, -1, 1.1, .2, 1.1)
    p.use('ashlar', .95)
    for s in (-1, 1):
        p.box(0, 6.8, s * 3.6, 12.2, .25, .3)
        for i in range(6): finial(p, -6 + i * 2.4, 5.5, s * 3.7, 1.1, 6)
        finial(p, s * 6.3, 10.3, 0, 1.8, 6)
        # dormers
        for x in (-3.6, 0, 3.6) if s > 0 else (-1.2, 2.4):
            if s > 0 and x > 2: continue
            with p.at(x, 7.6, s * 2.7, ry=0 if s > 0 else 180):
                p.use('ashlar', STONE); p.box(0, 0, -.6, 1.3, 1.3, 1.6); p.use('dark'); p.box(0, .25, .2, .7, .85, .05)
                p.use('slate'); p.extrude([(-.85, 1.25), (.85, 1.25), (0, 2.1)], 2.2, 0, 0, -.7)
                p.use('ashlar', STONE)


@trim('tower')
def _(p, R):
    p.use('block', 1.05)
    for i in range(12):
        with p.at(ry=i * 30 + 15): p.box(0, 12.4, 2.95, .35, .9, .5)
    p.use('ashlar', STONE)
    for i in range(4):
        with p.at(ry=i * 90 + 30):
            p.box(0, 15.6, 2.9, 1.0, 1.4, 1.2); p.use('dark'); p.box(0, 15.9, 3.5, .5, .9, .05)
            p.use('slate'); p.cyl(0, 17, 2.9, .85, 1.6, 4, r2=0, phase=45); p.use('ashlar', STONE)
    p.use('block', 1.1); p.cyl(0, 7.6, 0, 2.98, .25, 12, r2=2.95)


@trim('shelf')
def _(p, R):
    p.use('wood', DARKW)
    for s in (-1.5, 0, 1.5): finial(p, s, 4.28, .2, .45, 6)
    for s in (-1.5, 0, 1.5): p.box(s, .3, .27, .14, 3.7, .04, bev=.01); p.box(s, 3.85, .29, .2, .15, .08)
    # a few books standing proud of the rows
    for i in range(9):
        row = R.randrange(8); x = R.choice((-1, 1)) * R.uniform(.2, 1.3); h = R.uniform(.24, .36); w = R.uniform(.04, .08)
        p.use('plain', R.choice([(.3, .09, .06), (.12, .17, .1), (.1, .12, .2), (.32, .22, .12)]))
        p.box(x, .34 + row * .46, .13, w, h, .2, rz=R.choice((0, 0, 8, -8)))


@trim('bench')
def _(p, R):
    p.use('wood', (.7, .6, .54)); p.box(0, .14, 0, 2.3, .06, .05)
    for x in (-1.1, 0, 1.1): p.box(x, 0, 0, .1, .06, .4, bev=.01)


@trim('chalkboard')
def _(p, R):
    p.use('wood', DARKW)
    for x in (-1.5, 1.5): finial(p, x, 2.8, 0, .35, 6)
    p.box(0, 2.7, 0, 3.2, .08, .12, bev=.01)
    p.use('plain', (.9, .9, .85))
    for i in range(4): p.box(R.uniform(-1.2, 1.2), .82, .1, .08, .015, .015, ry=R.uniform(-30, 30))
    p.use('cloth', (.5, .45, .4)); p.box(.8, .82, .1, .16, .05, .07)


@trim('plinth')
def _(p, R):
    p.use('marble', (.92, .9, .87)); p.box(0, .2, 0, 1.05, .08, 1.05, bev=.03); p.box(0, .92, 0, 1.05, .08, 1.05, bev=.03)
    for k in range(4):
        with p.at(ry=k * 90): p.box(0, .38, .48, .66, .44, .03, bev=.01)


@trim('frame')
def _(p, R):
    p.use('wood', DARKW); p.box(0, 2.5, .02, 2.3, .1, .14, bev=.02); p.box(0, .82, .03, 2.2, .08, .16, bev=.02)
    for x in (-1, 1): finial(p, x, 2.6, 0, .3, 6)


@trim('console')
def _(p, R):
    p.use('metal', (.3, .32, .34)); p.box(0, 0, 0, 1.5, .1, .78, bev=.02)
    for i in range(5): p.box(-.3, .3 + i * .08, .355, .5, .03, .03)
    p.box(.4, .25, .36, .35, .45, .04, bev=.01)
    p.use('metal', .2)
    for i in range(3): p.tube(sag((-.4 + i * .3, .5, -.35), (-.6 + i * .5, .02, -.9), .15, 5), .025, 4)
    p.use('metal', .5); p.cyl(.55, 1.6, -.3, .012, .5, 4)


@trim('lamp')
def _(p, R):
    p.use('metal', .25)
    for i in range(6):
        a = i * pi / 3; p.tube([(.15 * sin(a), 3.5, .15 * cos(a)), (.21 * sin(a), 3.9, .21 * cos(a))], .012, 3, cap=False)
    finial(p, 0, 4.1, 0, .35, 6); p.box(0, 3.1, 0, .6, .03, .03); p.cyl(0, 1.2, 0, .09, .06, 8)


@trim('banner')
def _(p, R):
    p.use('brass'); finial(p, 0, 5.0, 0, .45, 6); p.ball(1.25, 4.73, 0, .05, 6)


@trim('dome')
def _(p, R):
    p.use('metal', (.4, .6, .52))
    for i in range(1, 10):
        a = radians(i * 36)
        p.tube([(3.53 * cos(t * pi / 16) * sin(a), 3.3 + 3.53 * sin(t * pi / 16), 3.53 * cos(t * pi / 16) * cos(a)) for t in range(8)], .06, 4, cap=False)
    p.use('block', 1.05); p.cyl(0, 0, 0, 3.62, .5, 20, r2=3.55)
    for i in range(10):
        with p.at(ry=i * 36 + 18): p.box(0, .5, 3.5, .4, 2.5, .25)
    p.use('metal', .4); finial(p, 0, 6.7, 0, 1.2, 6)


@trim('fountain')
def _(p, R):
    p.use('marble', (.95, .93, .9))
    p.lathe([(3.0, 0), (3.12, 0), (3.12, .12), (3.0, .18)], n=8, smooth=False)
    p.lathe([(3.0, .5), (3.1, .55), (3.1, .66), (3.1, .66), (2.65, .66), (2.65, .66), (2.65, .58)], n=8, smooth=False)
    for i in range(8):
        a = i * pi / 4; finial(p, 2.9 * sin(a), .66, 2.9 * cos(a), .55, 6)


@trim('shack')
def _(p, R):
    p.use('metal', .5)
    p.cyl(-1.2, 3.2, -1.2, .12, .9, 8); p.cyl(-1.2, 4.1, -1.2, .22, .15, 8, r2=.02)
    for i in range(3): p.box(-2.5, 4.4 + i * .3, -1, 1.0 - i * .25, .03, .03)
    with p.at(.5, 3.5, -1.3, rx=-50):
        p.use('plain', (.75, .75, .72)); pr = [(.45 * t / 4, .15 * (t / 4) ** 2) for t in range(5)]; p.lathe(pr[::-1], n=12); p.lathe([(r, y - .03) for r, y in pr], n=12)
    p.use('metal', .5); p.cyl(.5, 3.2, -1.3, .04, .35, 5)
    p.tube([(3.55, 3.1, 1.6), (3.58, .3, 1.6), (3.8, .1, 1.6)], .05, 6)
    p.use('rust', (.7, .8, .9)); p.box(-1.8, 2.55, 2.4, 1.8, .06, .9, rx=12)
    p.use('metal', .4)
    for s in (-2.6, -1.0): p.beam((s, 2.2, 2.0), (s, 2.5, 2.7), .04)
    p.use('metal', .6); p.box(3.7, .9, -.6, .4, .6, .9, bev=.03)
    for i in range(5): p.box(3.91, 1.0 + i * .09, -.6, .03, .03, .7)
    p.use('plain', (.5, .48, .44))
    for x in (-3.0, -.8, 1.2, 3.2): p.box(x, .45, 2.005, .05, 2.5, .03)
    for x in (.2, 2.2): p.box(x, 1.24, 2.06, 1.55, .07, .16, bev=.01)


@trim('blockhouse')
def _(p, R):
    for k, (w, d) in enumerate(((12, 5), (10, 6), (12, 5), (10, 6))):
        with p.at(ry=k * 90):
            p.use('concrete', .85)
            p.box(0, 8.9, d + .1, w + .2, .25, .3); p.box(0, 2.95, d + .08, w + .2, .2, .25)
            for x in (-w / 2, 0, w / 2): p.box(x, 3, d + .1, .35, 12, .3)
            p.use('metal', .5)
            for i in range(3): p.box(R.uniform(-w / 2 + 1, w / 2 - 1), R.choice((4.2, 7.2, 10.2, 13.2)), d + .25, .9, .6, .5)
            for i in range(5): p.box(-w / 2 + 1 + i * (w - 2) / 4, .2, d + .06, .12, 2.4, .12)
    # plant on the roof
    p.use('rust', (.8, .8, .8)); p.cyl(-3, 16.8, -2, 1.3, 2.6, 12); p.cyl(-3, 19.4, -2, 1.4, .8, 12, r2=.1)
    p.use('metal', .35)
    for sx in (-1, 1):
        for sz in (-1, 1): p.box(-3 + sx * .9, 15.5, -2 + sz * .9, .15, 1.4, .15)
    p.cyl(2, 17.6, 1, .06, 5, 5); p.cyl(4.5, 15.6, -3, .04, 3.5, 4)
    for i in range(3): p.box(2, 20 + i * .8, 1, 1.6 - i * .4, .05, .05)
    p.use('metal', .6); p.box(-2, 15.6, 2.5, 2.2, 1.1, 1.4, bev=.05); p.box(0, 15.6, 2.5, 2, .5, .5); p.box(-4.5, 15.6, 1, 1, .8, 1, bev=.04)
    p.use('glow', (1, .1, .05)); p.ball(2, 22.65, 1, .12, 6)


@trim('casino')
def _(p, R):
    p.use('metal', .35)
    for i in range(9): p.box(-7.6 + i * 1.9, 10, 5.8, .2, .6 + .5 * (1 - abs(i - 4) / 4), .3)
    p.box(0, 10, 0, 16.3, .3, 12.3, bev=.05)
    for s in (-1, 1):
        p.cyl(s * 3.2, 0, 8.8, .12, 2.9, 8)
        for i in range(6): p.box(s * 8.1, 0, -5 + i * 2, .3, 3.2, .3)
    p.use('metal', .55); p.box(-4, 10.3, -2, 3, 1.4, 2, bev=.05); p.box(3, 10.3, -3, 2, 1, 2, bev=.05); p.cyl(5, 10.3, 0, .5, 2, 10)
    p.use('glow', (1, .2, .5)); p.torus(0, 11.8, 5.8, 1.0, .08, 20, 4, rx=90)


@trim('mobe')
def _(p, R):
    p.use('plain', (.08, .08, .08))
    for s in (-1, 1): p.box(0, .4, s * 2.18, 1.8, .18, .14, bev=.04); p.box(s * 1.02, 1.15, .6, .16, .1, .1, bev=.02); p.box(s * .6, 1.68, -.2, .05, .05, 1.6)
    p.use('metal', .5); p.box(0, .7, 2.2, .7, .16, .05); p.cyl(.5, .35, -2.25, .04, .2, 6, rx=90)


@trim('fetch')
def _(p, R):
    p.use('plain', (.08, .08, .08))
    for s in (-1, 1): p.box(0, .4, s * 3.0, 2.2, .22, .16, bev=.04); p.box(s * 1.28, 1.6, 2.2, .08, .3, .16)
    p.use('metal', .35)
    for s in (-1, 1): p.box(s * .9, 3.25, -1.2, .05, .05, 3.2)
    p.use('wood', (.8, .7, .6))
    for i in range(5): p.box(0, 1.4, -2.8 + i * .8, 2.36, 1.6, .08)


@trim('drummon')
def _(p, R):
    p.use('metal', .6)
    for s in (-1, 1): p.cyl(s * 1.2, 1.0, 2.75, .1, 3.3, 8); p.box(s * 1.45, 2.0, 4.9, .08, .5, .2); p.cyl(s * 1.1, .7, 2.6, .3, 1.2, 10, rx=90)
    p.use('plain', (.08, .08, .08)); p.box(0, .4, 5.5, 2.6, .3, .2, bev=.05); p.box(0, 4.1, -1.4, 2.7, .08, 8.1)
    p.use('glow', (1, .6, .2))
    for i in range(5): p.box(-.8 + i * .4, 3.0, 5.0, .12, .08, .1)


@trim('machine')
def _(p, R):
    p.use('metal', (.22, .28, .27)); p.box(1.5, 5.0, -.8, 1.2, .6, .8, bev=.05); p.cyl(-1.5, 5.0, -.8, .3, .7, 12); p.box(2.8, 0, -.8, .6, 2.0, 1.2, bev=.04)
    p.use('metal', .2)
    p.tube(sag((1.2, 5.3, -.5), (.5, 4.4, -.1), .5), .06, 5); p.tube(sag((-1.3, 5.4, -.6), (.2, 4.4, -.2), .6), .05, 5)
    p.tube([(-2.5, .5, -1.5), (-2.8, .5, -1.5), (-2.8, 4.5, -1.5), (-2.4, 4.7, -1.2)], .08, 6)
    p.use('metal', .7)
    for i in range(6): p.box(-1.2 + i * .3, .3, 1.76, .15, .4, .04)
    p.box(0, 1.0, 1.6, 4.6, .12, .1)
    p.use('glow', (1, .6, .1)); p.cyl(2.1, 5.0, -.4, .08, .2, 8)


@trim('tent')
def _(p, R):
    p.use('cloth', (.6, .55, .45))
    for z in (-2, 2):
        p.tube([(0, 2.5, z), (0, 0, z * 1.6)], .012, 3, cap=False)
        for s in (-1, 1): p.tube([(s * .9, 1.2, z * .8), (s * 2.5, 0, z * .9)], .012, 3, cap=False)
    p.use('wood', DARKW); p.cyl(0, 2.42, -2.2, .035, 4.4, 5, rx=90)


@trim('warehouse')
def _(p, R):
    p.use('brick', (.75, .7, .68))
    for s in (-1, 1):
        for i in range(6): p.box(s * 5.05, 0, -7 + i * 2.8, .4, 7, .6)
        p.box(s * 5.05, 6.7, 0, .5, .3, 14.2)
        for i in range(5):
            p.use('dark'); p.box(s * 5.0, 3.8, -5.6 + i * 2.8, .08, 1.6, 1.1); p.use('ashlar'); p.box(s * 5.06, 3.65, -5.6 + i * 2.8, .2, .15, 1.4); p.use('brick', (.75, .7, .68))
    p.box(2.5, 8, -3, 1, 3.4, 1); p.box(2.5, 11.4, -3, 1.2, .2, 1.2)
    p.use('ashlar', .9); p.box(0, 4, 7.05, 4, .35, .3); p.box(0, 0, 0, 10.2, .6, 14.2)
    p.use('wood', DARKW); p.box(0, 8.2, 7.6, .25, .25, 1.6); p.box(0, 5.2, 7, 1.6, 2.2, .12)
    for x in (-1.2, 0, 1.2): p.box(x, 0, 7.08, .12, 4, .06)
    p.use('metal', .3); p.cyl(0, 6.6, 8.2, .02, 1.6, 4); p.box(0, 6.4, 8.2, .15, .2, .15)
    p.use('metal', .4); p.cyl(-2.5, 8.4, 2, .3, 1.6, 8); p.cyl(-2.5, 10, 2, .45, .3, 8, r2=0)


@trim('kelx')
def _(p, R):
    p.use('concrete', (.8, .76, .72))
    for i in range(5): p.extrude([(-6.25, 0), (6.25, 0), (0, 11.4)], .3, 0, 0, -4.8 + i * 2.4)
    p.use('brass'); finial(p, 0, 11.3, 4.8, 2.0, 6)


@trim('gcolumn')
def _(p, R):
    p.use('marble', (1, .96, .9)); p.lathe([(.78, 0), (.78, .12), (.66, .2), (.7, .28), (.6, .38)], n=20)
    p.lathe([(.48, 6.85), (.54, 6.9), (.54, 6.97), (.48, 7.0)], n=20)


@trim('monastery')
def _(p, R):
    p.use('plaster', (1.0, .86, .68))
    for i in range(12): p.box(-6.6 + i * 1.0, 6, 3.8, .6, .5, .4)
    for i in range(5): p.box(-11.2 + i * 1.1, 4, 7.8, .6, .45, .4)
    for i in range(8): p.box(-11.3, 4, -1.6 + i * 1.2, .4, .45, .6)
    p.box(0, 5.7, 0, 14.3, .3, 8.3); p.box(6, 11.7, 3, 3.3, .3, 3.3)
    p.use('wood', DARKW)
    for i in range(10): p.box(-6.5 + i * 1.2, 5.2, 4.2, .15, .15, .5)


@trim('bulkhead')
def _(p, R):
    p.use('metal', (.4, .42, .45))
    for y in (.5, .8): p.cyl(-2.6, y + 4.4, .2, .1, 5.2, 8, rz=-90)
    for x in (-1.5, 1.5): p.box(x, 4.75, .15, .15, .7, .3)
    for i in range(4): p.box(R.uniform(-2, 2), R.choice((1.0, 2.6, 6.2, 7.0)), .12, R.uniform(.5, 1.2), R.uniform(.3, .7), .25, bev=.04)
    p.box(0, 0, .2, 5.2, .35, .4, bev=.05)
    p.use('metal', .25); p.tube(sag((-2.5, 7.6, .3), (2.5, 7.4, .3), .9), .04, 4); p.tube(sag((-2.5, 7.3, .4), (2.5, 7.7, .4), .7), .03, 4)


@trim('trussdeck')
def _(p, R):
    p.use('metal', (.45, .47, .5))
    for i in range(5): p.box(R.uniform(-3, 3), -.8, R.uniform(-3, 3), R.uniform(.6, 1.4), .5, R.uniform(.6, 1.4), bev=.05)
    for s in (-1, 1):
        for t in (-1, 1): p.box(s * 3.8, 0, t * 3.8, .3, .2, .3, bev=.03)


@trim('pod')
def _(p, R):
    p.use('metal', .4)
    for i in range(4):
        with p.at(rz=i * 90 + 45): p.box(0, .62, .5, .25, .15, .3, bev=.03); p.cyl(0, .7, -.6, .06, .2, 6)
    p.cyl(0, 0, 1.0, .02, .6, 4, rx=90); p.cyl(0, 0, -1.25, .35, .25, 10, r2=.2, rx=90)


@trim('boat')
def _(p, R):
    p.use('wood', DARKW)
    for s in (-1, 1):
        pts = [(s * w, 1.6 + (i / 12) ** 3, -6 + i) for i, w in ((i, max(2.2 * sin(pi * min(1, .25 + i / 12 * .75)) if i else 1.6, .05)) for i in range(0, 13, 2))]
        rail(p, pts, .7, .03, 2)
        p.use('metal', .3); p.tube([(0, 9, 2), (0, 2.6, 5.8)], .015, 3, cap=False); p.tube([(0, 8.5, 2), (s * 1.9, 1.6, 1.5)], .015, 3, cap=False); p.use('wood', DARKW)
    p.box(0, 8, 2, 2.4, .1, .1); p.use('glass'); p.box(0, 2.3, -2, 2.45, .6, 2)


@trim('pier_w')
def _(p, R):
    p.use('wood', DARKW)
    for x in (-2.05, 2.05): p.box(x, -.45, 0, .15, .3, 12)
    for z in (-6, 0, 6): p.beam((-1.9, -2, z), (1.9, -.3, z), .12)


@trim('crawler')
def _(p, R):
    p.use('metal', .35)
    for x in (-5, 0, 5): p.cyl(x, 27, -8, 1.7, 1, 12)
    for i in range(8): p.box(0, 6, -13 + i * 3.7, 22.6, 10, .5)
    rail(p, [(-10.5, 16, -14.5), (10.5, 16, -14.5), (10.5, 16, 0)], 1.5, .1, 3)
    p.cyl(4, 23, 8, .15, 8, 5); p.box(4, 28, 8, 5, .2, .2); p.box(-3, 23, 5, 4, 2, 4)


@trim('ibeam')
def _(p, R):
    p.use('rust', (.6, .6, .65)); p.box(0, 0, 0, .8, .06, .7); p.box(0, 8.5, .4, .3, .3, .5); p.beam((0, 7.8, .2), (0, 8.6, .6), .12)


@trim('hearth')
def _(p, R):
    p.use('block', 1.0); p.box(0, 0, .75, 4, .08, .6, bev=.02); p.box(0, 4.5, -.3, 2.8, .2, 1.0, bev=.03)


@trim('stove')
def _(p, R):
    p.use('metal', .3); p.cyl(-1.2, 1.95, .55, .02, 2.4, 5, rz=-90)
    for i in range(4):
        x = -.9 + i * .6; p.cyl(x, 1.6, .55, .01, .35, 3); p.cyl(x, 1.45, .53, .1, .03, 10, rx=90)


@trim('pavilion')
def _(p, R):
    p.use('metal', .9)
    for i in range(6):
        a, b = radians(i * 60 + 30), radians(i * 60 + 90)
        A, B = Vector((4.8 * sin(a), 4, 4.8 * cos(a))), Vector((4.8 * sin(b), 4, 4.8 * cos(b)))
        p.tube([A, B], .07, 4); p.tube([A, Vector((2 * sin(a), 5.5, 2 * cos(a))), Vector((0, 6, 0))], .06, 4)
    finial(p, 0, 5.95, 0, 1.5, 6)


@trim('obelisk')
def _(p, R):
    p.use('basalt', 1.1); p.box(0, .4, 0, 1.1, .15, 1.1, bev=.03)


@trim('oven')
def _(p, R):
    p.use('brick', (1, .85, .75)); p.cyl(0, 2.8, -.6, .33, .12, 8); p.ring(0, .85, 1.45, .36, .3, .12, .2, 'round', n=8)


# ================================================================== clutter
def tome(p, x, y, z, R, ry=0, w=.2, d=.27, h=.05, rx=0, rz=0):
    c = R.choice([(.3, .09, .06), (.13, .18, .11), (.1, .12, .22), (.36, .25, .13), (.22, .14, .1)])
    with p.at(x, y, z, ry=ry, rx=rx, rz=rz):
        p.use('plain', c); p.box(0, 0, 0, w, h, d, bev=.006)
        p.use('plain', (.78, .72, .58)); p.box(.006, h * .15, 0, w * .99, h * .7, d * .94)


def roll(p, x, y, z, ry, L=.32, r=.03):
    with p.at(x, y + r, z, ry=ry):
        p.use('plain', (.8, .72, .55)); p.cyl(-L / 2, 0, 0, r, L, 8, rz=-90)
        p.use('plain', (.45, .1, .08)); p.cyl(-.01, 0, 0, r * 1.08, .02, 8, rz=-90)


@new(.2)
def tomes(p):
    """Books left in a heap."""
    R = random.Random(1)
    for i in range(4): tome(p, R.uniform(-.02, .02), i * .055, 0, R, R.uniform(-20, 20), h=.055)
    for i in range(2): tome(p, .3, i * .06, .05, R, R.uniform(0, 90), h=.06)
    tome(p, .12, .0, .3, R, 40); tome(p, -.2, .13, .02, R, 10, rz=72)


@new(.2)
def rolls(p):
    """A bundle of scrolls."""
    R = random.Random(2)
    for i, (z, y) in enumerate(((-.07, 0), (0, 0), (.07, 0), (-.035, .055), (.035, .055), (0, .11))): roll(p, R.uniform(-.03, .03), y, z, R.uniform(-6, 6))
    roll(p, .1, 0, .25, 50); roll(p, -.25, 0, .15, 100)


@new(0)
def papers(p):
    """Loose leaves on the floor."""
    R = random.Random(3)
    for i in range(4):
        a, d = R.uniform(0, 6.3), R.uniform(0, .4)
        with p.at(cos(a) * d, .004 + i * .002, sin(a) * d, ry=R.uniform(0, 360)):
            p.dec('page', (0, 0, 0), .2, .27, rx=-90, sub=(.5 * (i % 2), 0, .5 * (i % 2) + .5, .7))


@new(.15)
def inkwell(p):
    p.use('plain', (.05, .06, .08)); p.lathe([(.035, 0), (.045, .03), (.02, .06), (.022, .075), (0, .07)], n=10)
    p.use('plain', (.9, .88, .82)); p.tube([(0, .05, 0), (.05, .16, .01), (.12, .26, .02)], [.003, .012, .002], 4)
    p.use('brass'); p.box(.12, 0, .08, .16, .008, .025, ry=20)


@new(.15)
def jug(p):
    p.use('plain', (.5, .3, .18)); p.lathe([(.06, 0), (.1, .08), (.1, .14), (.05, .22), (.06, .28), (.05, .28), (.04, .22), (0, .2)], n=12)
    p.tube([(.05, .24, 0), (.12, .24, 0), (.14, .18, 0), (.1, .12, 0)], .012, 5)
    p.use('plain', (.42, .3, .2))
    for x, z in ((.2, .08), (.12, -.17)): p.lathe([(.03, 0), (.042, .1), (.036, .1), (0, .02)], x, 0, z, 10)


@new(.15)
def bread(p):
    p.use('wood', (1.1, .95, .8)); p.box(0, 0, 0, .42, .02, .26, bev=.005)
    p.use('plain', (.55, .33, .15)); p.ball(-.05, .06, 0, .1, 10, s=(1.4, .6, .8))
    p.use('plain', (.75, .6, .25)); p.cyl(.14, .02, .02, .06, .05, 10, a0=0, a1=270)


@new(.15)
def stubs(p):
    """Burnt-down candles."""
    for i, (x, z, h) in enumerate(((0, 0, .12), (.07, .04, .07), (-.03, .08, .04))):
        p.use('plain', (.85, .8, .65)); p.lathe([(.04, 0), (.025, .012), (.025, h), (0, h)], x, 0, z, 7)
        if i < 2: p.use('glow', WARM); p.lathe([(0, 0), (.014, .015), (0, .05)], x, h, z, 5)


@new(.3)
def stool(p):
    p.use('wood', (.8, .7, .6)); p.cyl(0, .42, 0, .18, .04, 12)
    for i in range(3):
        a = i * 2.09; p.tube([(cos(a) * .2, 0, sin(a) * .2), (cos(a) * .11, .43, sin(a) * .11)], .022, 5)


@new(.3)
def chest(p):
    p.use('wood', (.7, .6, .52)); p.box(0, 0, 0, .9, .4, .5, bev=.015); p.box(0, .4, 0, .94, .1, .54, bev=.03)
    p.use('metal', .3)
    for x in (-.3, .3): p.box(x, 0, 0, .05, .51, .55)
    p.use('brass'); p.box(0, .3, .26, .08, .1, .03)


@new(.3)
def sacks(p):
    R = random.Random(4)
    for i, (x, y, z) in enumerate(((0, .14, 0), (.5, .14, .1), (.25, .38, .05))):
        p.use('cloth', (1.1 * R.uniform(.85, 1.1), .95, .72)); p.rock(x, y, z, .3, (1.3, .55, .9), 2, .12, i, ry=R.uniform(-30, 30), flat=-.14)


@new(.3)
def amphora(p):
    for i, (x, z, s, c) in enumerate(((0, 0, 1, (.55, .28, .15)), (.42, .12, .75, (.6, .4, .25)), (.15, .4, .55, (.4, .25, .18)))):
        p.use('plain', c); p.lathe([(r * s, h * s) for r, h in ((.1, 0), (.2, .15), (.23, .35), (.17, .52), (.08, .6), (.1, .7), (.08, .7), (.06, .6), (0, .58))], x, 0, z, 10)
        for k in (-1, 1): p.tube([(x + k * .08 * s, .64 * s, z), (x + k * .2 * s, .64 * s, z), (x + k * .2 * s, .46 * s, z)], .018 * s, 4)


@new(.3)
def basket(p):
    p.use('cloth', (1.0, .78, .45)); p.lathe([(.2, 0), (.28, .3), (.26, .3), (.19, .03), (0, .03)], n=12); p.torus(0, .3, 0, .27, .02, 12, 4)
    R = random.Random(5)
    for i in range(7):
        p.use('plain', R.choice([(.6, .12, .06), (.7, .45, .1), (.35, .45, .1)])); a = i * 2.4; d = .14 if i else 0
        p.ball(cos(a) * d, .26 + (.06 if not i else 0), sin(a) * d, .07, 6)


@new(.3)
def logs(p):
    R = random.Random(6)
    for row, n in enumerate((4, 3, 2)):
        for i in range(n):
            r = R.uniform(.07, .09); z = (i - (n - 1) / 2) * .17
            with p.at(-.4 + R.uniform(-.05, .05), .08 + row * .14, z):
                p.use('bark', .9); p.lathe([(r, 0), (r, .8)], n=7, rz=-90); p.use('wood', (1.1, 1.0, .9)); p.lathe([(0, 0), (r, 0)], n=7, rz=-90, smooth=False); p.lathe([(r, .8), (0, .8)], n=7, rz=-90, smooth=False)


@new(.2)
def coil(p):
    p.use('cloth', (.75, .62, .45))
    for k, (r, y) in enumerate(((.14, .03), (.2, .03), (.26, .03), (.17, .08), (.23, .08))): p.torus(k * .01, y, 0, r, .03, 12, 4)


@new(.3)
def ladder(p):
    """Leans toward -z; its foot stands at the origin."""
    p.use('wood', (.9, .78, .65))
    with p.at(rx=-14):
        for s in (-.22, .22): p.box(s, 0, 0, .05, 3.2, .07, bev=.01)
        for i in range(9): p.cyl(-.22, .3 + i * .33, 0, .018, .44, 5, rz=-90)


@new(.3)
def broom(p):
    with p.at(rx=-12):
        p.use('wood', (1, .85, .7)); p.cyl(0, .3, 0, .015, 1.2, 5)
        p.use('cloth', (.8, .65, .4)); p.cyl(0, 0, 0, .11, .34, 8, r2=.03)


@new(.2)
def bottles(p):
    R = random.Random(7)
    for i in range(5):
        a = i * 2.4; d = .1 + .04 * i; s = R.uniform(.8, 1.2)
        p.use('plain', R.choice([(.06, .12, .06), (.12, .07, .03), (.08, .1, .08)]))
        p.lathe([(r * s, h * s) for r, h in ((.04, 0), (.04, .2), (.015, .26), (.015, .33), (0, .33))], cos(a) * d, 0, sin(a) * d, 8)


@new(.3)
def urn(p):
    """A planted stone urn."""
    p.use('marble', (.95, .93, .9)); p.lathe([(.2, 0), (.2, .06), (.1, .12), (.08, .25), (.28, .4), (.32, .6), (.34, .62), (.3, .62), (0, .56)], n=12)
    R = random.Random(8)
    for i in range(6): p.card('ivy' if i % 2 else 'bloom', (R.uniform(-.1, .1), .55, R.uniform(-.1, .1)), .7, .6, ry=i * 60, rx=R.uniform(-25, 25), base=True)


@new(.3)
def votive(p):
    p.use('metal', .3); p.box(0, .7, 0, .8, .04, .3); p.box(0, .85, -.2, .8, .04, .2)
    for x in (-.36, .36): p.box(x, 0, 0, .03, .72, .3); p.box(x, .7, -.25, .03, .17, .03)
    R = random.Random(9)
    for i in range(12):
        x, y, z = -.33 + (i % 6) * .13, .74 if i < 6 else .89, R.uniform(-.08, .08) if i < 6 else -.2; h = R.uniform(.05, .14)
        p.use('plain', (.88, .82, .68)); p.lathe([(.02, 0), (.02, h), (0, h)], x, y, z, 5)
        if R.random() < .7: p.use('glow', WARM); p.lathe([(0, 0), (.014, .015), (0, .05)], x, y + h, z, 4)


# ---- nature
def stones(seed, n=9, r=.12, mat='rock', spread=.7):
    def f(p):
        R = random.Random(seed); p.use(mat)
        for i in range(n):
            a, d = R.uniform(0, 6.3), spread * R.random() ** .7; k = r * R.uniform(.4, 1.3) * (1.2 - d / spread * .6)
            pebble(p, cos(a) * d, k * .15, sin(a) * d, k, seed * 10 + i, (R.uniform(.8, 1.4), R.uniform(.5, .8), R.uniform(.8, 1.2)), 2 if k > .14 else 1)
        p.sharp = 60
    return f
NEW['pebbles'] = (stones(1), 0, True); NEW['pebbles2'] = (stones(2, 6, .2, 'rock', .6), .3, True); NEW['scree'] = (stones(3, 10, .14, 'basalt', .8), 0, True)


@new(.3)
def debris(p):
    """Fallen masonry."""
    R = random.Random(10)
    for i in range(8):
        a, d = R.uniform(0, 6.3), R.uniform(0, .7); k = R.uniform(.1, .28)
        p.use('ashlar', R.uniform(.8, 1.05)); p.box(cos(a) * d, -.02, sin(a) * d, k * 1.5, k * .8, k, bev=.02 if k > .2 else 0, ry=R.uniform(0, 180), rx=R.uniform(-15, 15), rz=R.uniform(-15, 15))
    p.use('rubble'); pebble(p, 0, 0, 0, .35, 3, (1.2, .4, 1), 2)


@new(.2)
def branch(p):
    R = random.Random(11); p.use('bark', .9)
    pts = [Vector((-1 + i * .4, .06 + .02 * sin(i), .1 * sin(i * 1.3))) for i in range(6)]
    p.tube(pts, [.07, .065, .055, .045, .03, .015], 6)
    for i in (1, 2, 3, 4):
        s = 1 if i % 2 else -1; o = pts[i]; p.tube([o, o + Vector((.25, .05, s * .25)), o + Vector((.5, .03, s * .4))], [.03, .02, .008], 4, cap=False)


@new(.4)
def stump(p):
    p.use('bark'); p.lathe([(.45, -.05), (.32, .15), (.28, .45), (.28, .45)], n=10)
    p.use('wood', (1.1, 1.0, .9)); p.cyl(0, .44, 0, .27, .02, 10)
    p.use('bark')
    for i in range(5):
        a = i * 1.26; p.tube([(cos(a) * .25, .2, sin(a) * .25), (cos(a) * .5, .05, sin(a) * .5), (cos(a) * .75, -.05, sin(a) * .75)], [.1, .07, .03], 5, cap=False)


@new(.3)
def roots(p):
    """Roots spreading from the foot of a trunk."""
    R = random.Random(12); p.use('bark', .95)
    for i in range(5):
        a = i * 1.26 + R.uniform(-.4, .4); L = R.uniform(.6, .95); b = a + R.uniform(-.3, .3)
        p.tube([(cos(a) * .15, .3, sin(a) * .15), (cos(a) * .4, .1, sin(a) * .4), (cos(b) * L * .75, .03, sin(b) * L * .75), (cos(b) * L, -.08, sin(b) * L)], [.16, .12, .07, .03], 6, cap=False)


@new(.1)
def shrooms(p):
    R = random.Random(13)
    for i in range(5):
        a, d, s = R.uniform(0, 6.3), R.uniform(0, .3), R.uniform(.8, 1.6); x, z = cos(a) * d, sin(a) * d
        p.use('plain', (.8, .75, .65)); p.lathe([(.018 * s, 0), (.014 * s, .08 * s)], x, 0, z, 5)
        p.use('plain', (.5, .25, .12) if i % 3 else (.6, .15, .08)); p.lathe([(0, .07 * s), (.06 * s, .07 * s), (.05 * s, .1 * s), (0, .12 * s)], x, 0, z, 7)


@new(0)
def fern(p):
    R = random.Random(14); u0, v0, u1, v1 = fol('frond')
    for i in range(7):
        a = i / 7 * 2 * pi + R.uniform(-.3, .3); L = R.uniform(.6, .9); d = Vector((cos(a), 0, sin(a))); sd = Vector((-sin(a), 0, cos(a))); G, U = [], []
        for k in range(4):
            t = k / 3; c = d * L * t + Vector((0, L * (1.3 * t - 1.1 * t * t), 0)); w = .22
            G.append([c - sd * w, c + sd * w]); v = v0 + (v1 - v0) * t; U.append([(u0, v), (u1, v)])
        p.use('leaf', (.8, 1.0, .7)); p.grid(G, uvs=U)
    p.nrm = lambda P, N, mat: np.broadcast_to(np.array([0, 1., 0]), P.shape).copy()


@new(0)
def ivy(p):
    """Ivy climbing a wall whose face is at z=0."""
    R = random.Random(15)
    for i in range(20):
        t = R.random(); y = .4 + t * 3.0; x = R.gauss(0, .9 * (1 - t * .7))
        s = R.uniform(.8, 1.3) * (1 - t * .4); k = R.uniform(.7, 1.05)
        p.card('ivy', (x, y, .06 + R.uniform(0, .1)), s, s, ry=R.uniform(-20, 20), rx=R.uniform(-10, 15), rz=R.uniform(0, 360), tint=(k, k, k))
    p.nrm = lambda P, N, mat: np.broadcast_to(np.array([0, .45, .89]), P.shape).copy()


@new(0)
def reeds(p):
    R = random.Random(16)
    for i in range(4): p.card('tuft', (R.uniform(-.2, .2), -.05, R.uniform(-.2, .2)), .7, R.uniform(1.0, 1.4), ry=i * 45, base=True)
    p.nrm = lambda P, N, mat: np.broadcast_to(np.array([0, 1., 0]), P.shape).copy()


@new(0)
def shards(p):
    R = random.Random(17); p.use('ice')
    for i in range(7):
        a, d, k = R.uniform(0, 6.3), R.uniform(0, .6), R.uniform(.08, .25)
        p.cyl(cos(a) * d, -.03, sin(a) * d, k, k * R.uniform(1, 2.5), 5, r2=k * .2, rx=R.uniform(-30, 30), rz=R.uniform(-30, 30), smooth=False)


@new(0)
def drift(p):
    """A low drift of snow or sand."""
    p.use('snow'); p.rock(0, -.1, 0, 1.0, (1.5, .3, .8), 2, .12, 5, flat=-.2); p.sharp = 89


@new(.3)
def cairn(p):
    R = random.Random(18); p.use('rock'); y = .05
    for i in range(5):
        k = .3 - i * .045; pebble(p, R.uniform(-.03, .03), y, R.uniform(-.03, .03), k, 20 + i, (1.1, .45, 1), 2 if i < 3 else 1); y += k * .75


# ---- works and streets
@new(.3)
def pallet(p):
    p.use('wood', (1.0, .9, .8))
    for i in range(6): p.box(0, .11, -.5 + i * .2, 1.2, .025, .14)
    for x in (-.55, 0, .55): p.box(x, 0, 0, .1, .11, 1.15)


@new(.3)
def scrap(p):
    R = random.Random(19)
    for i in range(9):
        a, d = R.uniform(0, 6.3), R.uniform(0, .6); x, z = cos(a) * d, sin(a) * d
        p.use('rust' if i % 2 else 'metal', R.uniform(.5, .9))
        if i % 3 == 0: p.box(x, 0, z, R.uniform(.3, .6), .02, R.uniform(.2, .4), ry=R.uniform(0, 180), rx=R.uniform(-20, 20))
        elif i % 3 == 1: p.cyl(x, .05, z, .05, R.uniform(.4, .9), 6, rz=-90, ry=R.uniform(0, 180))
        else: p.box(x, 0, z, .2, .15, .15, bev=.02, ry=R.uniform(0, 90), rz=R.uniform(-10, 10))


@new(.3)
def spool(p):
    p.use('wood', (1.1, .95, .8))
    for x in (-.25, .21): p.cyl(x, .4, 0, .4, .04, 14, rz=-90)
    p.use('plain', (.05, .05, .05)); p.cyl(-.21, .4, 0, .26, .42, 14, rz=-90)
    p.tube(sag((0, .6, .2), (.3, .02, 1.0), .2, 5) + [Vector((.8, .02, 1.3))], .02, 4)


@new(.3)
def gas(p):
    for i, c in enumerate(((.15, .3, .2), (.4, .12, .1), (.2, .25, .35))):
        x = (i - 1) * .27; p.use('plain', c); p.lathe([(.12, 0), (.12, 1.1), (.09, 1.2), (.03, 1.25), (0, 1.25)], x, 0, 0, 10)
        p.use('brass'); p.cyl(x, 1.25, 0, .025, .1, 6)
    p.use('metal', .3); p.box(0, .9, -.13, .9, .04, .03)


@new(.2)
def toolbox(p):
    p.use('plain', (.5, .1, .07)); p.box(0, 0, 0, .5, .22, .22, bev=.015); p.use('metal', .5); p.tube([(-.1, .22, 0), (-.1, .27, 0), (.1, .27, 0), (.1, .22, 0)], .012, 4)
    p.box(.4, 0, .1, .25, .015, .04, ry=30); p.use('wood'); p.box(-.1, 0, .3, .3, .03, .03, ry=-20); p.use('metal', .4); p.box(.04, 0, .35, .05, .05, .12, ry=-20)


@new(.2)
def ingots(p):
    for j in range(3):
        for i in range(4 - j):
            p.use('metal', (.9, .8, .7) if j % 2 else (.8, .8, .85)); p.box((i - (3 - j) / 2) * .16, j * .08, 0, .15, .08, .5, taper=.85)


@new(.3)
def dustbin(p):
    p.use('metal', (.45, .55, .5)); p.lathe([(.25, 0), (.3, .8), (.32, .8), (.32, .84), (.1, .9), (0, .9)], n=12)
    for y in (.25, .55): p.torus(0, y, 0, .27 + y * .06, .012, 12, 3)


@new(.1)
def cone(p):
    p.use('plain', (.8, .25, .05)); p.box(0, 0, 0, .36, .03, .36, bev=.01); p.cyl(0, .03, 0, .14, .55, 10, r2=.03)
    p.use('plain', (.85, .85, .8)); p.cyl(0, .28, 0, .095, .1, 10, r2=.075)


@new(.3)
def boxes(p):
    R = random.Random(20)
    for x, y, z, w, h, d in ((0, 0, 0, .6, .4, .45), (.55, 0, .1, .45, .35, .4), (.05, .4, 0, .45, .3, .35)):
        with p.at(x, y, z, ry=R.uniform(-15, 15)):
            p.use('plain', (.4 * R.uniform(.85, 1.1), .29, .18)); p.box(0, 0, 0, w, h, d, bev=.01); p.use('plain', (.6, .5, .35)); p.box(0, h, 0, w, .004, .06)


@new(0)
def litter(p):
    R = random.Random(21)
    for i in range(8):
        a, d = R.uniform(0, 6.3), R.uniform(0, .8); x, z = cos(a) * d, sin(a) * d
        p.use('plain', R.choice([(.7, .7, .65), (.5, .15, .1), (.2, .3, .5), (.6, .55, .4)]))
        if i % 2: p.cyl(x, .033, z, .033, .12, 6, rz=-90, ry=R.uniform(0, 360))
        else: p.rock(x, .03, z, .05, (1, .7, 1), 1, .4, i)


@new(.3)
def cargo(p):
    """A sealed freight case."""
    p.use('plain', (.3, .32, .35)); p.box(0, .05, 0, .9, .55, .6, bev=.04)
    p.use('metal', .35); p.box(0, 0, 0, .95, .08, .65, bev=.02); p.box(0, .4, 0, .93, .05, .63, bev=.01)
    for x in (-.3, .3): p.box(x, .05, 0, .06, .57, .63, bev=.01)
    p.use('glow', (.3, .8, 1.2)); p.box(0, .25, .305, .2, .04, .01)


@new(.3)
def canister(p):
    for x, z in ((0, 0), (.4, .15)):
        p.use('plain', (.4, .4, .4)); p.lathe([(.16, 0), (.18, .05), (.18, .8), (.12, .9), (0, .92)], x, 0, z, 10)
        p.use('metal', .35)
        for y in (.2, .6): p.lathe([(.19, y), (.19, y + .05)], x, 0, z, 10)
        p.use('glow', (1, .6, .2)); p.lathe([(.185, .4), (.185, .43)], x, 0, z, 10)


@new(0)
def cable(p):
    """A cable snaking over the floor."""
    for k in range(2):
        p.use('plain', (.03, .03, .03) if k else (.12, .08, .03)); p.tube([(-1.4 + i * .2, .02, .18 * sin(i * .5 + k * .7) + k * .07) for i in range(15)], .02, 5)
    p.use('metal', .4)
    for s in (-1, 1): p.box(s * 1.45, 0, .05 if s > 0 else .03, .2, .1, .24, bev=.02)


@new(.3, False)
def vent(p):
    """A louvred vent for a wall whose face is at z=0."""
    p.use('metal', .5); p.box(0, 0, .04, 1.0, .7, .08, bev=.015); p.use('dark'); p.box(0, .06, .08, .88, .58, .01)
    p.use('metal', .45)
    for i in range(6): p.box(0, .1 + i * .09, .1, .88, .02, .08, rx=35)


@new(.3, False)
def conduit(p):
    """Pipes running 4 m along a wall whose face is at z=0."""
    for i, (y, r, c) in enumerate(((0, .07, (.8, .55, .4)), (.2, .05, (.6, .65, .7)), (.34, .035, (.7, .4, .3)))):
        p.use('rust', c); p.cyl(-2, y, .14, r, 4, 8, rz=-90); p.cyl(-.05, y, .14, r * 1.35, .1, 8, rz=-90)
    p.use('metal', .3)
    for x in (-1.3, 1.3): p.box(x, -.12, .1, .06, .56, .2)


@new(.3, False)
def sconce(p):
    p.use('metal', .3); p.box(0, -.2, .02, .14, .4, .04, bev=.01); p.tube([(0, -.1, .03), (0, -.08, .2), (0, .05, .28)], .015, 4)
    p.lathe([(.02, .05), (.07, .08), (.07, .1), (0, .1)], 0, 0, .28, 8)
    p.use('plain', (.9, .85, .7)); p.cyl(0, .1, .28, .03, .18, 6); p.use('glow', WARM); p.ball(0, .32, .28, .025, 5, s=(1, 1.8, 1))


@new(.3)
def spirelet(p):
    """A small stone pinnacle to crown a roofline."""
    p.use('ashlar', STONE); p.box(0, 0, 0, .5, .8, .5, bev=.03); p.box(0, .8, 0, .6, .1, .6, bev=.02); p.cyl(0, .9, 0, .3, 1.3, 4, r2=0, phase=45, smooth=False)
    p.ball(0, 2.2, 0, .07, 6)


@new(.3)
def greeble(p):
    """A cluster of fittings for a hull or deck."""
    R = random.Random(22)
    for i in range(7):
        p.use('metal', R.uniform(.4, .8)); x, z = R.uniform(-.8, .8), R.uniform(-.8, .8)
        if i % 3: p.box(x, 0, z, R.uniform(.2, .7), R.uniform(.1, .5), R.uniform(.2, .7))
        else: p.cyl(x, 0, z, R.uniform(.1, .25), R.uniform(.2, .6), 10)
    p.use('metal', .5); p.cyl(.3, 0, .3, .02, 1.6, 4); p.cyl(-.9, .12, -.5, .06, 1.8, 6, rz=-90)


@new(0, False)
def flotsam(p):
    R = random.Random(23)
    for i in range(6):
        p.use('metal' if i % 2 else 'plain', R.uniform(.4, .8) if i % 2 else (.7, .7, .68))
        with p.at(R.uniform(-1, 1), R.uniform(-1, 1), R.uniform(-1, 1), ry=R.uniform(0, 360), rx=R.uniform(0, 360)):
            if i % 3: p.box(0, 0, 0, R.uniform(.1, .4), .03, R.uniform(.1, .3))
            else: p.cyl(0, 0, 0, .06, .3, 6)
