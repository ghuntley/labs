"""Inside Shrek's house: the hollow heart of a giant stump, ribbed with living wood."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from homely import *
from house import ang

R0, H, DOME = 6.7, 3.3, 3.0
DAUB = lit('plaster', (.78, .72, .66), var=0, uv=.7, weather=.7, pom=2.5, bump=1.5)
RIB = lit('bark', (1.7, 1.5, 1.35), var=.05, uv=.7, pom=1.2)
TIMBER = lit('wood_beam', (1.45, 1.35, 1.25), var=.1, wear=.6)
PLANKW = lit('wood_rough', (1.35, 1.3, 1.25), var=.12, wear=.6)
FLOOR = lit('flagstone', (1.0, .95, .9), var=0, uv=.8, pom=1.5, wear=.4)
FIELD = lit('rock', (.85, .82, .8), var=.22, uv=1.4)
SOOT = M('scorched')
TEX = tex('textiles', n=1, rough=.95, kind='cloth', two=1)
NIGHT = tex('outlook', glow=1.1)
DAY = tex('outlook', glow=1.6)
EARWAX = gloss('#d8a040', rough=.4, sss=.6)
CLAY = [gloss(c, rough=.5) for c in ('#8a5a3a', '#6a6a58', '#a07a50', '#5a6a70', '#7a4a30')]
PEWTER = metal('#8a8a88', rough=.45)
WINDOWS = (.8, -2.45, 1.95)


def tcell(i):
    x, y = i % 2, i // 2; e = .004
    return (x / 2 + e, .5 - y / 2 + e, (x + 1) / 2 - e, 1 - y / 2 - e)


def shell(a, v, inset=0.0):
    """Point on the inside of the hollow. v 0..1 runs from the floor to the crown."""
    if v < .45: r, y = R0, lerp(-.1, H, v / .45); r += .15 * math.sin(v / .45 * PI)
    else:
        t = (v - .45) / .55 * PI / 2; r, y = R0 * math.cos(t) ** .85, H + DOME * math.sin(t)
    r += .25 * nz(math.cos(a) * 1.5, y * .4, math.sin(a) * 1.5) * (1 - v * .5)
    r = max(0, r - inset)
    return V((math.sin(a) * r, y, math.cos(a) * r))


def hollow(s):
    # floor of worn flags
    skin(s, FLOOR, lambda u, v: V((math.sin(u * TAU) * (R0 + .6) * v, .012 * nz(u * 20, v * 5), math.cos(u * TAU) * (R0 + .6) * v)), 48, 10,
         lambda p, n, u, v: .95 - .35 * smooth((v - .7) / .3), flip=True)
    def wallc(p, n, u, v):
        k = .62 + .38 * smooth(v / .25) - .3 * smooth((v - .5) / .5)
        return k * (.85 + .2 * nz(p.x * .7, p.y * .7, p.z * .7))
    skin(s, DAUB, lambda u, v: shell(u * TAU, v), 72, 22, wallc, flip=True)
    for i in range(18):
        a = (i + .5) / 18 * TAU
        s.solid(math.sin(a) * (R0 + .2), 0, math.cos(a) * (R0 + .2), TAU * R0 / 18 + .5, H + 1, .5, yaw=a)
    s.solid(0, H + 1.1, 0, 14, .5, 14, tag='ceiling')
    # great ribs of living wood twisting up into the crown
    ribs = [.42, 1.18, 1.55, 2.4, 2.72, -2.85, -2.08, -1.6, -1.05, -.45]
    for i, a in enumerate(ribs):
        tw = .5 + jit(.2)
        pts = [shell(a + tw * smooth((v - .2) / .8) + .04 * math.sin(v * 9 + i), v, .12) for v in [k / 10 * .93 for k in range(11)]]
        pts[0].y = -.4
        gnarl(s, RIB, pts, .42, .16, n=12, depth=.18, flutes=5, twist=.8, flare=.5, step=.45, col=lambda t, up, p: .8 + .2 * math.sin(t * 3))
        # a fork
        j = 4 + i % 2; sg = 1 if i % 2 else -1
        b = [pts[j]] + [shell(a + tw * smooth((v - .2) / .8) + sg * .32 * (k / 4), v, .1) for k, v in [(k, lerp(j / 10 * .93, .9, k / 4)) for k in range(1, 5)]]
        gnarl(s, RIB, b, .2, .07, n=8, depth=.14, flutes=4, step=.45)
        # roots spreading over the floor
        for sg in (-1, 1):
            o = shell(a, .06, .2); e = shell(a + sg * .16, 0, .5)
            gnarl(s, RIB, [o, o.lerp(e, .5) - UP * .25, e - UP * .1], .2, .06, n=7, step=.3)
    # the knot where they meet
    s.blob(RIB, 0, H + DOME - .25, 0, .9, (1.2, .6, 1.2), sub=3, rough=.3)
    for i in range(9):
        d = ring(i * .7); o = d * .6 + UP * (H + DOME - .5)
        gnarl(s, RIB, [o, o + d * .3 - UP * .5, o + d * .2 + rv(.2) - UP * rnd(.8, 1.3)], .08, .015, n=5, step=.3)
    # fine rootlets hanging between the ribs
    for i in range(34):
        a = rnd(0, TAU); v = rnd(.55, .85); o = shell(a, v, .05); L = rnd(.4, 1.3)
        s.limb(STICK, [o, o + V((jit(.15), -L * .5, jit(.15))), o + V((jit(.25), -L, jit(.25)))], .03, .006, n=4, k=2)
    # stones bedded in the foot of the wall
    for i in range(70):
        a = rnd(0, TAU)
        if abs(ang(a)) < .3 or abs(ang(a - 3.05)) < .3: continue
        y = rnd(0, .5) if i < 50 else rnd(.6, 2.8); p = shell(a, y / H * .45, .02)
        s.blob(FIELD, p.x, y, p.z, rnd(.18, .4), (1.3, .8, .6), sub=1, rough=.2, yaw=a, cuts=3)


def door(s):
    with onring(s, 0, R0 - .3):
        # plank front wall
        hewnwall(s, PLANKW, -2.3, 2.3, -.1, 3.6, -.15, w=.34, t=.12, holes=[(-1.1, 1.1, 0, 3.0)], seg=5, col=lambda v, u: .7 + .3 * v)
        s.extrude(BLACK, arch_pts(2.3, 2.0, 10), .05, z=-.25, b=0)
        with s.part('not_alone__doorway'): s.extrude(glow('#1c2a48', .8), arch_pts(2.2, 2.0, 10), .02, z=-.2, b=0)
        with s.part('only_alone__doorway'): s.extrude(glow('#a8b4c0', 1.2), arch_pts(2.2, 2.0, 10), .02, z=-.2, b=0)
        arch = [(-1.25, -.2, .05), (-1.2, 1.2, .08)] + [(math.cos(PI - PI * i / 8) * 1.22, 2.0 + math.sin(PI * i / 8) * 1.2, .08) for i in range(9)] + [(1.2, 1.2, .08), (1.25, -.2, .05)]
        gnarl(s, RIB, arch, .24, .22, n=10, depth=.16, step=.35, flare=.4)
        for sg in (-1, 1): gnarl(s, RIB, [(sg * 2.4, -.2, 0), (sg * 2.3, 2, .05), (sg * 1.9, 3.6, .3)], .3, .2, n=9, step=.4, flare=.4)
        gnarl(s, RIB, [(-2.4, 3.45, .1), (0, 3.6, .15), (2.4, 3.45, .1)], .2, .18, n=9, step=.4)
        with s.prop('door', 0, 0, 0, size=(2.1, 3, .15), pivot=(-1.05, 0, 0), hinge=-1.6):
            top = lambda x: 2.0 + math.sqrt(max(0, 1.05 ** 2 - x * x))
            n = 7
            for i in range(n):
                bw = 2.1 / n; cx = -1.05 + (i + .5) * bw
                hewn(s, PLANKW, cx, 0, 0, bw - .012, 3, .12, 1, top=lambda u, cx=cx, bw=bw: top(cx + u * bw / 2), seg=5, bow=.004)
            for y in (.6, 2.0):
                spar(s, TIMBER, (-.95, y, .1), (.95, y + .03, .1), .2, .08)
                for x in (-.8, -.3, .3, .8): peg(s, x, y, .14, .03)
            gnarl(s, STICK, [(-.85, .7, .12), (0, 1.35, .13), (.85, 1.9, .12)], .07, .06, n=7, step=.3)
            s.box(IRON, .75, 1.2, .1, .12, .16, .06, b=.01); s.torus(IRON, .75, 1.12, .15, .1, .02, n=12, k=5, rx=PI / 2)
        # mat and a coat peg
        s.box(lit('straw', (1, .95, .9)), 0, 0, .9, 1.9, .04, 1.0, b=.015)
        for x in (1.7, 2.05):
            stick(s, (x, 2.0, -.1), (x, 2.15, .2), .03)
        s.lathe(lit('straw', (1.1, 1, .8)), [(.05, 0), (.16, -.02), (.18, .12), (.3, .14), (.3, .16)], 1.7, 2.05, .12, n=12, rx=-1.3)


def window(s, a, w=1.2, h=1.0, y=1.3, curtain=True):
    with onring(s, a, R0 - .22, y):
        pts = arch_pts(w, h, 10, .35); top = max(p[1] for p in pts)
        uv = [((p[0] / w + .5) * .5, p[1] / top) for p in pts]
        with s.part('not_alone__win'): s.mesh(NIGHT, [(p[0], p[1], .02) for p in pts], [list(range(len(pts)))], [uv])
        with s.part('only_alone__win'): s.mesh(DAY, [(p[0], p[1], .02) for p in pts], [list(range(len(pts)))], [[(u + .5, v) for u, v in uv]])
        fr = [(-w / 2 - .05, -.05, .08)] + [(p[0] * 1.08, p[1] * 1.03, .1) for p in pts[2:][::-1]] + [(w / 2 + .05, -.05, .08)]
        gnarl(s, RIB, fr, .14, .13, n=8, depth=.15, step=.25)
        gnarl(s, RIB, [(-w / 2 - .3, -.1, .15), (0, -.08, .2), (w / 2 + .3, -.1, .15)], .12, .11, n=8, step=.3)
        s.limb(STICK, [(0, 0, .06), (.04, h * .6, .06), (0, top, .06)], .035, .03, n=5, k=2)
        stick(s, (-w / 2, h * .8, .06), (w / 2, h * .85, .06), .03)
        if curtain:
            stick(s, (-w / 2 - .5, top + .25, .25), (w / 2 + .5, top + .28, .25), .03)
            for sg in (-1, 1):
                def f(u, v, sg=sg):
                    pinch = 1 - .45 * math.exp(-((v - .4) ** 2) / .04)
                    return (sg * (w / 2 + .4 - u * .55 * pinch), lerp(-.3, top + .25, v), .28 + .05 * math.sin(u * 18) * (1.3 - v * .5))
                s.grid(DRAPE, f, 10, 8, uv=(0, 0, .9, top + .5), cols=lambda u, v: .7 + .3 * (.5 + .5 * math.sin(u * 18)))
                lash(s, (sg * (w / 2 + .25), lerp(-.3, top + .25, .4), .28), UP, .14, 2, .015)


def hearth(s):
    with s.at(.6, 0, -6.5):
        W, D, OW, OH = 3.4, 1.3, 1.9, 1.55
        # firebox
        s.box(SOOT, 0, 0, .1, OW + .2, OH + .3, .3, b=0)
        for sg in (-1, 1): s.box(SOOT, sg * (OW / 2 + .35), 0, D / 2 - .05, .7, OH + .4, D - .1, b=0)
        s.box(SOOT, 0, OH + .1, D / 2 - .1, W - .2, .5, D - .2, b=0)
        s.box(SOOT, 0, 2.0, .45, W * .7, 3.6, .8, b=0, taper=(.6, .8))
        # coursed fieldstones in mortar
        def course(x0, x1, y, z, hgt=.3, k=1.0, soot=0.0):
            x = x0
            while x < x1 - .08:
                w = min(rnd(.28, .7), x1 - x)
                if x1 - x - w < .2: w = x1 - x
                cx = x + w / 2; kk = k * (1 - soot * math.exp(-(cx / .9) ** 2))
                block(s, FIELD.k(kk), cx, y, z, w - .03, hgt - .03, .3)
                x += w
        for sg in (-1, 1): s.box(MORTAR, sg * (OW / 2 + .37), 0, D / 2, .76, OH + .5, D, b=0)
        s.box(MORTAR, 0, OH + .15, D / 2, W, .4, D, b=0)
        s.box(MORTAR, 0, 2.0, .45, W * .78, 3.6, .95, b=0, taper=(.62, .8))
        y = 0
        while y < OH + .1:
            hg = rnd(.2, .34)
            for sg in (-1, 1):
                a, b = sorted((sg * OW / 2, sg * (W / 2 + .05))); course(a, b, y, D - .08, hg)
                with s.at(sg * (W / 2 - .05), 0, 0, sg * PI / 2): course(-D if sg > 0 else 0, 0 if sg > 0 else D, y, 0, hg)
            y += hg
        # voussoirs over the opening
        for i in range(11):
            t = (i + .5) / 11; a = lerp(.2, PI - .2, t)
            with s.at(math.cos(a) * OW * .55, OH - .3 + math.sin(a) * .5, D - .05, rz=a - PI / 2): block(s, FIELD.k(.6 + .4 * abs(t - .5) * 2), 0, -.12, 0, .24, .4, .34)
        for sg in (-1, 1):
            a, b = sorted((sg * .9, sg * (W / 2 + .05))); course(a, b, y, D - .1, max(.15, 2.0 - y))
        s.box(MORTAR, 0, OH + .1, D / 2 - .05, 2.2, .5, D - .1, b=0)
        # chimney breast
        y = 2.25
        while y < 5.4:
            t = (y - 2.2) / 3.4; hw = W * .39 * lerp(1, .62, t); z = .45 + .475 * lerp(1, .8, t); hg = rnd(.22, .36)
            course(-hw, hw, y, z - .08, hg, soot=.35 * (1 - t))
            for sg in (-1, 1):
                with s.at(sg * (hw - .08), 0, z - .45, sg * PI / 2): course(-.45, .45, y, 0, hg)
            y += hg
        # mantel bough
        gnarl(s, RIB, [(-W / 2 - .3, 2.15, D + .05), (0, 2.2, D + .15), (W / 2 + .3, 2.12, D + .05)], .17, .15, n=10, step=.35, flat=.8)
        for sg in (-1, 1): gnarl(s, RIB, [(sg * 1.4, 1.6, D), (sg * 1.45, 1.9, D + .2), (sg * 1.5, 2.1, D + .2)], .08, .06, n=6)
        # hearthstone
        for i in range(7): flag(s, FIELD, -1.6 + i * .53, .1, D + .3 + jit(.05), .36, .12)
        s.box(SOOT, 0, 0, D / 2, OW, .1, D, b=0)
        # fire and pot
        for i in range(4):
            a = i * .8; s.tube(SOOT, [(-math.cos(a) * .5, .18 + i * .05, .7 - math.sin(a) * .2), (math.cos(a) * .5, .24 + i * .05, .7 + math.sin(a) * .2)], .08, 7, wob=.1)
        for i in range(10): s.blob(EMBER, jit(.45), .14, .7 + jit(.2), rnd(.05, .1), sub=1)
        s.fx('hearth', 0, .2, .7, 1.1, light=False)
        s.rod(IRON, (-OW / 2, OH - .05, .7), (OW / 2, OH - .05, .7), .025, n=6)
        chain(s, (0, OH - .05, .7), (0, 1.25, .7), .1)
        with s.at(0, .62, .7): kettle(s, .36)
        # things on the mantel
        for x, k in ((-1.3, 0), (-1.0, 1), (.9, 2), (1.25, 0)):
            with s.at(x, 2.3, D + .12): crock(s, .09, rnd(.16, .26), k)
        for x in (-.6, .55):
            with s.at(x, 2.32, D + .15): wax(s, .16, .04)
        # fire irons and a basket of kindling
        for i in range(2): s.rod(IRON, (1.95 + i * .12, 0, D + .2), (1.8 + i * .1, 1.1, D), .015, n=5)
        s.solid(0, 0, .7, W, 4, 1.5, surface='stone')


MORTAR = lit('plaster', (.4, .38, .36), var=0)


def block(s, m, x, y, z, w, h, d):
    """A rough-dressed, chipped building stone standing on (x, y, z)."""
    c = min(w, h) * .22; j = lambda: rnd(.3, 1.3) * c
    pts = [(-w / 2 + j(), 0), (w / 2 - j(), jit(.01)), (w / 2, j()), (w / 2 + jit(.01), h - j()), (w / 2 - j(), h), (-w / 2 + j(), h + jit(.01)), (-w / 2, h - j()), (-w / 2 + jit(.01), j())]
    s.extrude(m, pts, d * rnd(.85, 1.1), x, y, z + jit(.025), rz=jit(.03), yaw=jit(.05), b=min(.04, c), seg=2)


def kettle(s, r):
    s.lathe(lit('iron', (1.3, 1.3, 1.3), wear=.6), [(0, 0), (r * .55, r * .06), (r * .95, r * .4), (r, r * .7), (r * .85, r * 1.1), (r * .95, r * 1.2), (r * .82, r * 1.2), (r * .8, r)], n=20, sharp=70)
    s.torus(IRON, 0, r * .7, 0, r * 1.0, r * .04, n=20, k=4)
    s.cyl(gloss('#6a7a2a', rough=.2), 0, r * 1.02, 0, r * .8, .01, n=16, b=0)
    s.tube(IRON, [(-r * .92 + r * 1.84 * i / 10, r * 1.1 + math.sin(PI * i / 10) * r * .7, 0) for i in range(11)], .018, 5)


def crock(s, r=.1, h=.22, k=0, m=None):
    m = m or pick(CLAY)
    P = [[(0, 0), (.65, 0), (.95, .3), (1, .5), (.8, .8), (.55, .9), (.65, 1), (.5, 1), (.45, .85)],
         [(0, 0), (.75, 0), (1, .25), (1, .7), (.8, .85), (.85, .9), (.6, 1), (0, 1.02)],
         [(0, 0), (.5, 0), (1, .4), (.8, .65), (.35, .8), (.32, .95), (.45, 1), (0, 1)],
         [(0, 0), (.5, 0), (.8, .3), (1, 1), (.92, 1), (.7, .35), (0, .15)]][k % 4]
    s.lathe(m, [(a * r, b * h) for a, b in P], n=14, sharp=75)
    if k % 4 == 1: s.ball(m, 0, h * 1.05, 0, r * .15, n=6)


def wax(s, h=.2, r=.04, on=True):
    s.lathe(EARWAX, [(0, 0), (r * 1.5, 0), (r * 1.05, h * .15), (r, h * .6), (r * .95, h), (r * .5, h * .97), (0, h * .93)], n=10, sharp=90, rfn=lambda a, y, rr: rr * (1 + .1 * math.sin(a * 3 + y * 30)))
    if on: s.lathe(glow('#ffb347', 5), [(0, 0), (r * .4, r * .5), (0, r * 2.2)], 0, h, 0, n=6, sharp=180)


def armchair(s):
    """Overstuffed chair in a frame of bent branches. Seat at .58, facing +Z."""
    for sx in (-1, 1):
        gnarl(s, STICK, [(sx * .62, -.05, .55), (sx * .66, .5, .55), (sx * .64, 1.0, .6), (sx * .66, 1.05, 0), (sx * .62, 1.02, -.55)], .08, .07, n=8, step=.25)
        gnarl(s, STICK, [(sx * .62, -.05, -.55), (sx * .62, .8, -.55), (sx * .66, 1.6, -.68), (sx * .4, 2.1, -.75), (0, 2.22, -.78)], .09, .07, n=8, step=.25)
        gnarl(s, STICK, [(sx * .62, .3, -.55), (sx * .64, .3, .55)], .06, .06, n=6, step=.4)
        for i in range(5): stick(s, (sx * .63, .3, -.4 + i * .2), (sx * .66, 1.02, -.35 + i * .2 + jit(.05)), .025, n=5)
        lash(s, (sx * .64, .95, .58), UP, .08, 3, .018)
        cushion(s, M('cloth', '#8a7a58'), sx * .66, 1.1, .05, .24, .1, .9, puff=.3, n=4)
    gnarl(s, STICK, [(-.62, .3, .55), (.62, .3, .55)], .06, .06, n=6, step=.4)
    for i in range(7):
        x = -.45 + i * .15; stick(s, (x, .3, -.58), (x * .9, 2.18 - abs(x) * .5, -.78), .03, n=5)
    u0, v0, u1, v1 = tcell(1)
    # quilted cushions
    def quilted(c, w, h, d, rx=0, sag=0):
        with s.at(*c, rx=rx):
            def f(u, v, sg):
                e = min(u, 1 - u, v, 1 - v); puff = d / 2 * (.35 + .65 * smooth(e * 4)) - sag * d * math.exp(-((u - .5) ** 2 + (v - .5) ** 2) * 8) * (sg > 0)
                return ((u - .5) * w, (v - .5) * h, sg * puff)
            for sg in (1, -1): s.grid(TEX, lambda u, v, sg=sg: f(u, v, sg), 8, 8, uv=(u0, v0, lerp(u0, u1, .5), lerp(v0, v1, .5)), flip=sg < 0)
    quilted((0, .5, .05), 1.15, 1.05, .22, -PI / 2, .4)
    quilted((0, 1.25, -.5), 1.1, 1.4, .26, -.14)
    s.box(WICKER, 0, .3, 0, 1.2, .12, 1.1, b=.02)


def floorlamp(s):
    for i in range(3):
        d = ring(i * 2.1); gnarl(s, STICK, [d * .35, d * .1 + UP * .3, UP * .6], .05, .05, n=6, step=.2)
    gnarl(s, STICK, [(0, .5, 0), (.08, 1.2, 0), (-.06, 1.8, .03), (.05, 2.3, .1), (.25, 2.5, .25), (.4, 2.4, .35)], .06, .035, n=7, step=.2)
    gnarl(s, STICK, [(.05, 1.3, 0), (-.25, 1.6, 0), (-.3, 1.9, .05)], .035, .015, n=5, step=.2)
    # a pierced shade of hide
    with s.at(.4, 1.9, .35):
        s.rod(ROPE, (0, .42, 0), (0, .52, 0), .008, n=4)
        rad = lambda v: .2 + .08 * math.sin(v * PI * .9 + .3) - .06 * v
        s.grid(SHADE, lambda u, v: (math.sin(u * TAU) * rad(v), v * .42, math.cos(u * TAU) * rad(v)), 20, 6, uv=(0, 0, 1, 1))
        for i in range(6):
            d = ring(i / 6 * TAU); s.tube(STICK, [d * (rad(v) + .008) + UP * v * .42 for v in (0, .25, .5, .75, 1)], .01, 4)
        for v in (0, 1): s.torus(STICK, 0, v * .42, 0, rad(v), .016, n=16, k=4)
        for i in range(14):
            d = ring(i / 14 * TAU) * rad(0); s.rod(M('cloth', '#a86a30'), d, d - UP * .08, .008, .004, n=3)


def slabtable(s, w=2.8, d=1.4, h=1.0):
    """A heavy table of thick split slabs on trestle legs."""
    n = 4
    for i in range(n):
        z = -d / 2 + (i + .5) * d / n; L = w / 2 + jit(.06)
        with s.at(0, h - .07, z, rx=-PI / 2, rz=0):
            with s.at(rz=-PI / 2): hewn(s, TIMBER, 0, -L, 0, d / n - .012, 2 * L, .14, 1.2, seg=6, bow=.003, top=lambda u, L=L: 2 * L - abs(u) * .04)
    for sx in (-1, 1):
        x = sx * (w / 2 - .45)
        spar(s, TIMBER, (x, h - .2, -d / 2 + .1), (x, h - .2, d / 2 - .1), .16, .14)
        spar(s, TIMBER, (x, .08, -d / 2 + .05), (x, .08, d / 2 - .05), .2, .16)
        for sz in (-1, 1): spar(s, TIMBER, (x, .1, sz * .4), (x, h - .2, sz * .15), .14, .14)
        spar(s, TIMBER, (x, .35, 0), (x - sx * .6, h - .16, 0), .1, .1)
    spar(s, TIMBER, (-w / 2 + .25, .4, 0), (w / 2 - .25, .4, 0), .14, .16)
    for sx in (-1, 1): s.box(TIMBER, sx * (w / 2 - .32), .28, 0, .05, .24, .06, b=.01)


def stoolchair(s, h=.58):
    """Stout dining chair of lashed poles, facing +Z."""
    for sx in (-1, 1):
        stick(s, (sx * .38, 0, .36), (sx * .35, h, .33), .055, bend=.02)
        gnarl(s, STICK, [(sx * .38, 0, -.38), (sx * .35, h, -.33), (sx * .37, 1.2, -.42), (sx * .3, 1.6, -.48)], .06, .045, n=7, step=.3)
        stick(s, (sx * .37, .22, -.36), (sx * .37, .22, .35), .03)
        lash(s, (sx * .36, h - .1, .33), UP, .055, 3, .014)
    s.box(TIMBER, 0, h - .09, 0, .86, .09, .8, b=.025)
    gnarl(s, STICK, [(-.42, 1.5, -.47), (0, 1.56, -.5), (.42, 1.5, -.47)], .05, .05, n=6, step=.3)
    for i in range(4): stick(s, (-.22 + i * .15, h, -.36), (-.2 + i * .135, 1.52, -.48), .025, n=5)


def rugq(s, x, z, w, d, i=2, yaw=0, y=.025):
    with s.at(x, y, z, yaw):
        s.grid(TEX, lambda u, v: ((u - .5) * w, .008 * nz(u * 6, v * 6), (.5 - v) * d), 6, 6, uv=tcell(i))
        for sg in (-1, 1):
            for k in range(int(w / .08)):
                fx = -w / 2 + .04 + k * .08; s.grid(M('linen', '#b8a888'), lambda u, v, fx=fx, sg=sg: (fx + u * .03, 0, sg * (d / 2 + v * .1)), 1, 1)


def ovalrug(s, x, z, rx, rz, yaw=0, y=.03):
    u0, v0, u1, v1 = tcell(0)
    with s.at(x, y, z, yaw):
        n = 40; vs = [(0, .01, 0)] + [(math.cos(TAU * k / n) * rx, 0, math.sin(TAU * k / n) * rz) for k in range(n)]
        uv = [((u0 + u1) / 2, (v0 + v1) / 2)] + [(lerp(u0, u1, .5 + .49 * math.cos(TAU * k / n)), lerp(v0, v1, .5 + .49 * math.sin(TAU * k / n))) for k in range(n)]
        F = [(0, 1 + (k + 1) % n, 1 + k) for k in range(n)]
        s.mesh(TEX, vs, F, [[uv[j] for j in f] for f in F], True)


def bednook(s):
    w, l, h = 1.9, 2.7, .68
    for sx in (-1, 1):
        for sz in (-1, 1):
            top = 1.5 if sz < 0 else .95
            gnarl(s, RIB, [(sx * w / 2, 0, sz * l / 2), (sx * w / 2, top * .5, sz * l / 2), (sx * (w / 2 + .03), top, sz * l / 2)], .11, .09, n=8, step=.3)
            s.ball(RIB, sx * (w / 2 + .03), top, sz * l / 2, .1, n=8)
        gnarl(s, RIB, [(sx * w / 2, .35, -l / 2), (sx * w / 2, .35, l / 2)], .1, .1, n=8, step=.5)
    gnarl(s, RIB, [(-w / 2, 1.3, -l / 2), (0, 1.5, -l / 2), (w / 2, 1.3, -l / 2)], .08, .08, n=7, step=.3)
    gnarl(s, RIB, [(-w / 2, .8, l / 2), (0, .85, l / 2), (w / 2, .8, l / 2)], .07, .07, n=7, step=.3)
    for i in range(8):
        x = -.8 + i * .23; stick(s, (x, .4, -l / 2), (x, 1.45 - abs(x) * .15, -l / 2), .03, n=5); stick(s, (x, .3, l / 2), (x, .82, l / 2), .03, n=5)
    s.box(PLANKW, 0, .3, 0, w, .1, l)
    cushion(s, M('linen', '#c8b898'), 0, .54, 0, w - .05, .28, l - .1, puff=.05, n=6)
    # quilt thrown over
    def q(u, v):
        X = (u - .5) * (w + .7); Z = lerp(l / 2 + .25, -l * .15, v)
        ox = max(0, abs(X) - w / 2 + .05); oz = max(0, Z - l / 2 + .1)
        drop = math.hypot(ox, oz)
        px = math.copysign(min(abs(X), w / 2 - .05) + ox * .35, X); pz = min(Z, l / 2 - .1) + oz * .3
        return (px, h + .03 - drop * 1.1 + .025 * nz(u * 7, v * 7) + .03 * math.sin(u * 13 + v * 5), pz)
    s.grid(TEX, q, 18, 14, uv=tcell(1))
    s.tube(M('linen', '#d0c0a0'), [(-w / 2, h + .04, -l * .15), (0, h + .07, -l * .14), (w / 2, h + .04, -l * .15)], .06, 8, flat=.6)
    for sx in (-1, 1): cushion(s, M('linen', '#d8ccb0'), sx * .45, h + .1, -l / 2 + .38, .8, .22, .5, puff=.4, rx=.25, yaw=sx * .1)
    s.solid(0, 0, 0, w + .1, h, l + .1, nocam=True)
    # an arch of branches hung with strands of twigs and beads
    arch = [(-1.6, -.1, 1.7), (-1.65, 1.8, 1.72), (-1.3, 2.9, 1.72), (0, 3.3, 1.7), (1.3, 2.9, 1.72), (1.65, 1.8, 1.72), (1.6, -.1, 1.7)]
    gnarl(s, RIB, arch, .14, .13, n=9, step=.35)
    for sg in (-1, 1):
        x0, x1 = sorted((sg * .55, sg * 1.6)); curtain(s, x0, x1, 3.0, .02, 1.8, 6, .06, tie=(.38, sg))
        for i in range(5):
            x = sg * (.5 + i * .07); top = 3.28 - (abs(x) / 1.6) ** 2 * .6; L = rnd(.5, 1.0)
            s.rod(ROPE, (x, top, 1.72), (x, top - L, 1.72), .006, n=3, cap=False)
            for k in range(int(L / .14)): s.ball(CLAY[(k + i) % 5], x, top - .12 - k * .14, 1.72, .025, n=6)
    # a valance across the arch
    s.grid(DRAPE, lambda u, v: ((u - .5) * 2.8, 3.15 - .25 * abs(u - .5) * 2 - (1 - v) * (.35 + .25 * abs(math.sin(u * PI * 3))), 1.9 + .04 * math.sin(u * 50)), 30, 4, cols=lambda u, v: .6 + .4 * v)


def dresser(s, w=2.2, h=2.5, d=.5, n=4, fill='mix'):
    for sx in (-1, 1): gnarl(s, STICK, [(sx * w / 2, 0, d / 2 - .05), (sx * w / 2 + .02, h / 2, d / 2 - .05), (sx * w / 2, h + .1, d / 2 - .05)], .06, .05, n=7, step=.5)
    hewnwall(s, PLANKW.k(.8), -w / 2, w / 2, 0, h, -d / 2, w=.3, t=.05, seg=2)
    for i in range(n + 1):
        y = .1 + i * (h - .15) / n
        s.box(TIMBER, 0, y, 0, w + .1, .07, d, b=.015)
        if i < n: stock(s, w * .9, y + .07, fill, (h / n) * .72)


def stock(s, w, y, kind='mix', hmax=.35, z=0.0):
    x = -w / 2 + .1
    while x < w / 2 - .1:
        k = pick(['crock', 'crock', 'bottle', 'books', 'bowls', 'jar']) if kind == 'mix' else kind
        with s.at(x, y, z + jit(.05), rnd(0, 3) if k != 'books' else 0):
            if k == 'books':
                bw = min(.5, w / 2 - x)
                if bw < .15: break
                with s.at(bw / 2): books(s, bw)
                x += bw + .05; continue
            if k == 'bottle': bottle(s, min(hmax, rnd(.22, .34)), pick(['#3a5a3a', '#6a3a2a', '#3a4a6a', '#8a7a3a'])); x += .15
            elif k == 'bowls':
                m = pick(CLAY)
                for j in range(3):
                    with s.at(0, j * .035): crock(s, .13, .08, 3, m)
                x += .3
            elif k == 'jar':
                hh = min(hmax, .24); s.cyl(glass('#b8c8a8'), 0, 0, 0, .08, hh, n=10, b=0); s.cyl(gloss(pick(['#7a8a3a', '#a04a30', '#c0a060'])), 0, .01, 0, .065, hh * .7, n=8, b=0); s.cyl(TIMBER, 0, hh, 0, .085, .03, n=10, b=0); x += .22
            else:
                r = rnd(.08, .13); crock(s, r, min(hmax, r * rnd(1.4, 2.6)), R.randrange(3)); x += r * 2.4
        x += rnd(.02, .1)


def bundle(s, p, L=.5, kind=0):
    """Something drying from a hook."""
    p = V(p); s.rod(ROPE, p, p - UP * L, .008, n=3, cap=False); e = p - UP * L
    if kind == 0:
        for i in range(7):
            d = ring(i * .9) * .08; s.tube(paint(pick(['#6a6a30', '#7a6a40', '#5a6a3a']), var=.15), [e, e + d * .6 - UP * .2, e + d - UP * .38], [.01, .03, .005], 4)
    elif kind == 1:
        for i in range(6): s.ball(gloss('#c8a060', rough=.4), e.x + .05 * math.cos(i * 2), e.y - i * .08, e.z + .05 * math.sin(i * 2), .05, (1, .9, 1), n=7)
    else:
        for i in range(3): s.tube(gloss('#7a3a2a', rough=.35), [e + V((i * .06 - .06, 0, 0)), e + V((i * .07 - .07, -.15, .01)), e + V((i * .06 - .06, -.3, 0))], [.02, .035, .02], 6)


DRAPE = tex('drape', n=1, rough=.95, kind='cloth', two=1, uv=1.1)
SHADE = tex('shade', glow=1.6, two=1)
EYE = gloss('#e8e2cc', rough=.15, sss=.3)


def curtain(s, x0, x1, top, bot, z=0.0, folds=7, amp=.07, tie=None, m=DRAPE, pool=.08):
    """Heavy gathered cloth hanging in the XY plane. tie = (height 0..1, side -1|1) draws it aside."""
    sd = rnd(0, 20); w = x1 - x0
    def f(u, v):
        y = lerp(bot, top, v); k = 1.0; ax = x0
        if tie:
            th, sg = tie; ax = x0 if sg < 0 else x1
            k = 1 - .68 * (math.exp(-((v - th) / .28) ** 2) if v > th else lerp(.55, 1, smooth(v / th)))
        x = ax + (x0 + u * w - ax) * k
        ph = u * folds * TAU + .6 * nz(u * 3 + sd, v * 2)
        a = amp * (.6 + .6 * (1 - v)) * (1 + (1 - k) * 1.5)
        dz = a * (math.sin(ph) + .35 * math.sin(ph * 2.3 + sd)) + pool * (1 - smooth(v * 8))
        return (x, y + .03 * math.sin(ph) * (1 - v), z + dz)
    s.grid(m, f, folds * 5, 12, uv=(0, 0, w * 1.5 * m.uvs, (top - bot) * m.uvs), cols=lambda u, v: (.55 + .45 * (.5 + .5 * math.sin(u * folds * TAU + .6 * nz(u * 3 + sd, v * 2)))) * (.7 + .3 * smooth(v * 4)))
    if tie:
        th, sg = tie; ax = x0 if sg < 0 else x1
        lash(s, (ax - sg * w * .16, lerp(bot, top, th), z), UP, w * .17, 3, .02)


def eyeball(s, x, y, z, r=.035, d=None):
    d = V(d or (jit(1), jit(.6), jit(1))).normalized(); c = V((x, y, z))
    s.ball(EYE, x, y, z, r, n=8)
    i = c + d * r * .82; s.ball(gloss(pick(['#4a7a9a', '#6a8a3a', '#8a5a2a']), rough=.15), i.x, i.y, i.z, r * .5, n=6)
    p = c + d * r * 1.18; s.ball(gloss('#100c0a', rough=.1), p.x, p.y, p.z, r * .24, n=5)


def eyejar(s, r=.13, h=.42):
    for row in range(int(h / .062) - 1):
        n = 7
        for i in range(n):
            a = i / n * TAU + row * .45; d = ring(a)
            eyeball(s, d.x * (r - .04), .04 + row * .06, d.z * (r - .04), .034, d + rv(.7))
    s.cyl(gloss('#8a9070', rough=.3), 0, .01, 0, r * .6, h * .8, n=8, b=0)
    s.lathe(glass('#c8d8c0'), [(0, 0), (r * .9, 0), (r, .03), (r, h * .85), (r * .8, h * .93), (r * .82, h)], n=16, sharp=70)
    s.cyl(TIMBER, 0, h * .97, 0, r * .8, .05, n=12)


def gourd(s, r=.22, c='#b86a24'):
    m = gloss(c, rough=.45, sss=.2)
    s.lathe(m, [(0, .01), (r * .6, 0), (r * .95, r * .3), (r, r * .65), (r * .8, r * 1.05), (r * .3, r * 1.2), (0, r * 1.1)], n=24, sharp=90, rfn=lambda a, y, rr: rr * (1 + .09 * math.cos(a * 8)))
    s.limb(STICK, [(0, r * 1.05, 0), (.02, r * 1.35, 0), (.07, r * 1.45, .02)], .03, .02, n=6, k=2)


def tureen(s):
    """A lidded pot with a pierced lid."""
    m = gloss('#b8b0a0', rough=.35)
    s.lathe(m, [(0, 0), (.1, 0), (.1, .03), (.2, .1), (.23, .22), (.21, .26), (.22, .27)], n=20, sharp=70)
    s.lathe(m, [(.22, .27), (.2, .32), (.12, .39), (.04, .41), (.05, .45), (0, .47)], n=20, sharp=70)
    for i in range(12):
        d = ring(i / 12 * TAU); s.ball(BLACK, d.x * .165, .355, d.z * .165, .016, n=5)
    s.torus(gloss('#5a6a80'), 0, .22, 0, .232, .008, n=20, k=4)
    for sg in (-1, 1): s.torus(m, sg * .24, .2, 0, .04, .012, n=10, k=4, rx=PI / 2)


def platter(s):
    s.lathe(TIMBER, [(0, 0), (.3, 0), (.36, .04), (.34, .05), (.28, .02), (0, .02)], n=20, s=(1.3, 1, .9))
    from handprops import carp
    for i, (z, yaw) in enumerate(((-.1, 1.5), (.1, 1.7))):
        with s.at(jit(.04), .07, z, yaw, rz=PI / 2): carp(s, .5, (.3, .2, .1), (.9, .7, .45), gloss('#b08a58', rough=.4))
    for i in range(10):
        a = i / 10 * TAU; s.ball(gloss(pick(['#7a1a2a', '#6a8a2a', '#c08a30']), rough=.3), math.cos(a) * .36, .06, math.sin(a) * .24, .03, n=6)


def supper(s):
    """The laden end of the table. The near end stays clear for the candle."""
    with s.at(0, 1.0, -.36):
        crock(s, .26, .1, 3, TIMBER); s.cyl(gloss('#6a7a2a', rough=.2), 0, .07, 0, .22, .01, n=16, b=0)
        for i in range(3): eyeball(s, jit(.1), .09, jit(.1), .035, (jit(.5), 1, jit(.5)))
        s.rod(PEWTER, (.3, .01, -.1), (.32, .01, .12), .012, n=5)
    with s.at(.55, 1.0, .05, .2): platter(s)
    with s.at(.95, 1.0, -.38): tureen(s)
    with s.at(-.3, 1.0, -.55): eyejar(s)
    with s.at(-.4, 1.0, .42): gourd(s, .17)
    with s.at(.42, 1.0, -.5, 2): tankard(s)
    with s.at(.1, 1.0, .35):
        crock(s, .2, .14, 3, CLAY[2])
        for i in range(7):
            d = ring(i * 2.4) * (.1 if i < 6 else 0); s.ball(gloss(pick(['#8a2a20', '#7a8a2a', '#c8a040']), rough=.35), d.x, .13 + (i == 6) * .07, d.z, .055, n=8)
    with s.at(1.1, 1.0, .4):
        crock(s, .14, .32, 2, CLAY[3])
        for i in range(9):
            e = V((jit(.35), rnd(.75, 1.15), jit(.35))); s.limb(STICK, [(0, .28, 0), (e.x * .4, .6, e.z * .4), e], .012, .005, n=4, k=2)
            s.ball(paint(pick(['#a86a30', '#8a5a2a', '#b8a060'])), e.x, e.y, e.z, .035, (1, 1.6, 1), n=6)
    with s.at(-.05, 1.0, .05, .4):
        s.box(TIMBER, 0, 0, 0, .4, .035, .26, b=.01); s.blob(paint('#a87840'), 0, .1, 0, .13, (1.3, .7, .8), sub=2, rough=.12)


def lone_supper(s):
    with s.at(0, 1.0, -.36):
        crock(s, .26, .08, 3, TIMBER); s.cyl(gloss('#5a5a30', rough=.3), 0, .05, 0, .18, .01, n=14, b=0)
    with s.at(.45, 1.0, -.45, 2): tankard(s)


def bough(s, a, b, sag=.25, n=7):
    """A crooked beam slung across the room, hung with drying stores."""
    a, b = V(a), V(b)
    P = gnarl(s, RIB, [a, a.lerp(b, .3) - UP * sag + rv(.15), a.lerp(b, .7) - UP * sag + rv(.15), b], .13, .1, n=8, step=.5)
    for i in range(n):
        p = P[int(lerp(.12, .88, (i + rnd(.2, .8)) / n) * (len(P) - 1))]
        k = R.randrange(5)
        if k < 3: bundle(s, p, rnd(.15, .45), k)
        elif k == 3:
            # a copper pan
            e = p - UP * rnd(.3, .5); s.rod(ROPE, p, e, .008, n=3, cap=False)
            with s.at(e.x, e.y - .45, e.z, rnd(0, 3)):
                s.rod(IRON, (0, .3, 0), (0, .48, 0), .015, n=5)
                s.lathe(lit('copper', (1.1, 1, 1), wear=.5), [(0, 0), (.14, 0), (.17, .06), (.16, .06), (.13, .015), (0, .015)], 0, .15, 0, n=14, rx=PI / 2)
        else:
            e = p - UP * .3; s.rod(ROPE, p, e, .008, n=3, cap=False)
            for j in range(5):
                d = ring(j * 1.3) * .05; s.tube(gloss('#6a7a30', rough=.5), [e, e + d - UP * .15, e + d * 1.5 - UP * .32], [.012, .02, .006], 4)


def wallshelf(s, w=1.4):
    s.box(TIMBER, 0, 0, .15, w, .07, .34, b=.015)
    for sg in (-1, 1): gnarl(s, STICK, [(sg * w * .35, -.4, 0), (sg * w * .35, -.15, .12), (sg * w * .35, 0, .28)], .04, .03, n=5, step=.2)
    with s.at(0, 0, .17): stock(s, w * .9, .07, 'mix', .32)


def build():
    s = Scene('hut', reach=1.8)
    hollow(s); door(s); hearth(s)
    for a in WINDOWS: window(s, a)
    # armchair corner
    with s.at(-3.0, 0, -2.6, .75):
        ovalrug(s, 0, 1.0, 1.7, 1.5); armchair(s)
    with s.at(-2.25, 0, -3.75, 2.6): floorlamp(s)
    with s.at(-4.3, 0, -3.6, 1.0):
        slabtable(s, 1.2, .6, .8); stock(s, 1.0, .8, 'books')
        with s.at(.4, .8, .15): wax(s, .18)
    with s.at(-1.55, 0, -3.35, .75):
        slabtable(s, .8, .6, .75); s.solid(0, 0, 0, .8, .75, .6, nocam=True)
        for i in range(3): s.box(M('leather', pick(['#8a3a2a', '#3a5a3a', '#7a5a2a'])), -.1, .75 + i * .07, 0, .34 - i * .04, .065, .26, b=.008, yaw=jit(.3))
        with s.at(.25, .75, .1): tankard(s, .9)
    with s.at(-4.6, 0, -1.5, 1.2):
        # footstool and a basket of logs
        cushion(s, M('cloth', '#7a5a40'), 0, .25, 0, .8, .4, .6, puff=.3, n=5)
        s.box(WICKER, 0, 0, 0, .7, .12, .5)
    with s.at(-1.6, 0, -5.4, .3):
        dresser(s, 1.2, 1.8, .45, 3, 'crock'); s.solid(0, 0, 0, 1.2, 1.8, .5, nocam=True)
    with s.at(2.75, 0, -5.35, -.5): woodstack(s, 4, 4)
    # dining table
    rugq(s, 3.3, .4, 3.6, 4.4, 2)
    with s.at(3.4, 0, .4):
        slabtable(s); s.solid(0, 0, 0, 2.8, 1.0, 1.4, nocam=True)
        for z, yaw in ((-1.55, 0), (1.55, PI)):
            with s.at(0, 0, z, yaw): stoolchair(s)
        with s.part('only_base__table'): supper(s)
        with s.part('only_alone__table'): lone_supper(s)
        with s.at(1.15, 1.0, -.1):
            s.cyl(IRON, 0, 0, 0, .1, .02, n=12); wax(s, .26, .05)
    # bed
    with s.at(-4.6, 0, 2.2, 1.95):
        bednook(s)
        with s.at(1.45, 0, -1.0):
            stump(s, .28, .6, roots=3, m=RIB)
            with s.at(0, .6): wax(s, .15)
    # kitchen wall
    with s.at(4.6, 0, -3.6, -.9):
        dresser(s, 2.2, 2.6, .5, 4, 'mix'); s.solid(0, 0, 0, 2.2, 2.6, .6, nocam=True)
    with s.at(5.9, 0, .6, -PI / 2):
        slabtable(s, 2.0, .7, 1.0); s.solid(0, 0, 0, 2.0, 1.0, .7, nocam=True); stock(s, 1.8, 1.0, 'mix', .4)
        gnarl(s, STICK, [(-1.2, 3.0, 0), (0, 3.05, 0), (1.2, 3.0, 0)], .05, .05, n=6, step=.5)
        for i in range(7): bundle(s, (-.9 + i * .3, 3.0, 0), rnd(.2, .5), i % 3)
        for sg in (-1, 1): s.rod(ROPE, (sg, 3.0, 0), (sg, 4.2, -.3), .01, n=3)
    with s.at(5.6, 0, 2.9): barrel(s, .45, 1.1, PLANKW, 16); s.post(0, 0, 0, .45, 1.1, nocam=True)
    with s.at(-2.2, 0, 5.6, 2.7):
        chest(s, 1.3, .7, .8, PLANKW); s.solid(0, 0, 0, 1.3, 1, .8, nocam=True)
    with s.at(-3.5, 0, 5.0): sack(s, .4)
    with s.at(-3.0, 0, 5.4, 1): sack(s, .3)
    with s.at(2.0, 0, 5.7): stave_bucket(s, .28, .45)
    with s.at(2.6, 0, 5.5, 2.6):
        # boots by the door
        for dx in (0, .25):
            L = M('leather', '#7a5a40'); s.box(L, dx, 0, .06, .18, .14, .4, b=.04); s.cyl(L, dx, .08, -.04, .1, .4, .11, n=10)
    ovalrug(s, -.5, 2.2, 1.4, 1.4)
    # a hoop of candles hung from the crown
    with s.at(0, 3.9, 0):
        s.tube(STICK, [ring(i / 16 * TAU) * (1.0 + .04 * math.sin(i * 2)) + UP * .03 * math.sin(i * 3) for i in range(17)], .05, 6, cap=False)
        for i in range(3): s.rod(ROPE, ring(i * TAU / 3), UP * 1.8, .012, n=3)
        for i in range(7):
            d = ring(i / 7 * TAU + .4)
            with s.at(d.x, .04, d.z): wax(s, rnd(.1, .2), .035)
    # stores drying overhead and hangings on the walls
    bough(s, (1.2, 3.9, -5.6), (5.8, 3.7, -1.6), .3, 9)
    bough(s, (-5.6, 3.8, -2.6), (-1.4, 4.0, -5.6), .25, 6)
    bough(s, (2.2, 3.75, 5.4), (6.0, 3.6, 1.6), .3, 6)
    with onring(s, 1.36, R0 - .45):
        gnarl(s, STICK, [(-.9, 3.3, .1), (0, 3.35, .12), (.9, 3.3, .1)], .04, .04, n=6, step=.5)
        curtain(s, -.8, .8, 3.3, .9, .12, 8, .05)
    with onring(s, -1.32, R0 - .4):
        gnarl(s, STICK, [(-1.0, 3.3, .1), (0, 3.35, .12), (1.0, 3.3, .1)], .04, .04, n=6, step=.5)
        curtain(s, -.9, .9, 3.3, .05, .12, 9, .06)
    with onring(s, -.75, R0 - .3, 1.7): wallshelf(s, 1.5)
    with onring(s, -.75, R0 - .3, 2.4): wallshelf(s, 1.2)
    with onring(s, 1.75, R0 - .3, 2.0): wallshelf(s, 1.0)
    with s.at(5.0, 0, -1.6, .4):
        s.lathe(WICKER, [(0, 0), (.3, 0), (.4, .45), (.37, .45), (.28, .05), (0, .05)], n=14)
        for i in range(5):
            d = ring(i * 1.3) * .15
            with s.at(d.x, .3, d.z): gourd(s, rnd(.1, .14), pick(['#b86a24', '#8a8a30', '#c8a050']))
    with s.at(3.6, 0, 4.9): crock(s, .35, .8, 0, CLAY[0]); s.post(0, 0, 0, .35, .8, nocam=True)
    with s.at(4.1, 0, 4.5): crock(s, .25, .55, 1, CLAY[2])
    # clutter left by uninvited guests
    with s.part('only_guests'):
        for i in range(12):
            a = rnd(0, TAU); d = rnd(1.2, 4)
            x, z = math.sin(a) * d, math.cos(a) * d
            if x > 1.5 and -1.8 < z < 2.6: continue
            with s.at(x, 0, z, rnd(0, 3)):
                if i % 3 == 0: sack(s, .25)
                elif i % 3 == 1: s.tube(M('cloth', pick(['#a05040', '#5070a0', '#c0a050'])), [(-.4, .13, 0), (.4, .13, 0)], .13, 10)
                else: crock(s, .15, .25, i)
    s.export('assets/swamp/hut.glb')


if __name__ == '__main__':
    run({'hut': build})
