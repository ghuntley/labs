"""The refugee camp that overruns Shrek's yard, and what is left of it afterwards."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from homely import *
from hut import tcell, TEX
from house import FZ

CANVAS = tex('canvas', lamp=1.5, two=1, rough=.9, uv=.4, n=1)
DULL = tex('canvas', '#a8a090', two=1, rough=.95, kind='cloth', uv=.4, n=1)
WARM = (1.0, .56, .2)
TINTS = [(1, 1, 1), (1, .85, .7), (.95, .95, .9), (1, .75, .6), (.9, 1, .8)]
SOOTY = lit('iron', (1.1, 1.05, 1.0), wear=.5, weather=.6, var=.05)
CHAR = lit('bark', (.45, .4, .38), var=.1, uv=1.5)
ASH = lit('scorched', (1, 1, 1), var=0)
STRAW = lit('straw', (1.1, 1.0, .85), var=.1)
SOIL = lit('dirt', (1.2, 1.1, 1.0), var=0, pom=1.5)
CLAY = lit('terracotta', (1, .95, .9), var=.15, weather=.5)
SACKING = lit('burlap', (1.1, 1.05, 1), var=.12, weather=.4)
TIMBER = lit('wood_rough', (1.3, 1.2, 1.1), var=.14, wear=.6, weather=.6)
HIDE = lit('leather', (1, .9, .8), var=.15, wear=.7)
CLOTHS = ['#7a4034', '#44546e', '#5e6a44', '#94764a', '#6a4a5a']
LAMPGLOW = glow('#ffb060', 4)
HEARTHVIEW = tex('hearthview', lamp=.8, view=1, rough=1)


def lamplit(src, k=1.0, tint=(1, 1, 1), reach=2.4, seams=None):
    """Light falling on canvas from a lamp inside. `seams(p)` darkens where poles and doubled hems block it."""
    src = V(src); sd = rnd(0, 20)
    def f(p):
        p = V(p); d = (p - src).length
        g = k * (.06 + .94 / (1 + (d / reach) ** 2 * 1.8))
        g *= .88 + .2 * nz(p.x * 1.1 + sd, p.y * 1.1, p.z * 1.1)
        g *= .35 + .65 * smooth(p.y / .7)          # mud and bedding along the foot
        if seams: g *= seams(p)
        return tuple(min(1, w * t * g) for w, t in zip(WARM, tint))
    return f


def sheet(s, m, f, nu, nv, light=None, k=1.0):
    """Canvas panel with UVs in metres and lamplight per vertex."""
    G = [[V(f(i / nu, j / nv)) for i in range(nu + 1)] for j in range(nv + 1)]
    lu = (G[nv // 2][-1] - G[nv // 2][0]).length * m.uvs; lv = (G[-1][nu // 2] - G[0][nu // 2]).length * m.uvs
    ou, ov = rnd(0, 3), rnd(0, 3)
    verts = [p for r in G for p in r]; cl = [light(p) if light else k for p in verts]
    F, U = [], []
    for j in range(nv):
        for i in range(nu):
            q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            F.append([b * (nu + 1) + a for a, b in q]); U.append([(ou + a / nu * lu, ov + b / nv * lv) for a, b in q])
    s.mesh(m, verts, F, U, True, cl)


def guy(s, a, b):
    s.rope(ROPE, a, b, .04, .012, 3, 3); b = V(b); s.rod(STICK, b - UP * .1, b + UP * .22 + V((jit(.05), 0, jit(.05))), .025, n=4)


def folds(u, v, sd, n=7):
    """Tension wrinkles fanning out from the tie points of a stretched sheet."""
    a = math.sin((u * n + v * 2.5) * TAU + sd) * math.exp(-u * 3)
    b = math.sin(((1 - u) * n + v * 2.2) * TAU + sd * 2) * math.exp(-(1 - u) * 3)
    return (a + b) * math.sin(v * PI) + .6 * nz(u * 4 + sd, v * 4) * math.sin(v * PI)


def lamp(s, x, y, z, k=1.0):
    with s.at(x, y, z): lantern(s, k)


def ridge_tent(s, w=3.4, d=4.0, h=2.9, k=1.0, tint=(1, 1, 1), m=CANVAS, solid=True, fine=True):
    sd = rnd(0, 9); Q = 1.3 if fine else .6
    hem = lambda p: (.55 if abs(abs(p.z) - d / 2) < .12 else 1) * (.7 if abs(p.z) < .1 else 1) * (.6 + .4 * smooth((h - .3 - p.y) / .5))
    L = lamplit((.3, 1.1, -.3), k, tint, 2.8, hem) if m is CANVAS else None
    ridge = lambda z: h - .25 * math.sin((z / d + .5) * PI)
    for sg in (-1, 1):
        def f(u, v, sg=sg):
            z = (u - .5) * d; top = ridge(z)
            sag = .32 * math.sin(v * PI) * (.5 + .5 * math.sin(u * PI))
            wr = .05 * folds(u, v, sd + sg)
            return (sg * (w / 2 * (1 - v) - sag * .7 + wr), lerp(-.05, top, v) - sag * .5 + wr * .5, z)
        sheet(s, m, f, int(12 * Q), int(8 * Q), L)
        for z in (-d / 2, 0, d / 2):
            if z == 0 and not fine: continue
            guy(s, (sg * w * .25, h * .5, z), (sg * (w / 2 + .9), 0, z * 1.25))
    sheet(s, m, lambda u, v: ((u - .5) * w * (1 - v), v * h, -d / 2 + .18 * math.sin(u * PI) * math.sin(v * PI) + .03 * folds(u, v, sd)), int(8 * Q), int(8 * Q), L)
    # front flaps gathered and tied back
    for sg in (-1, 1):
        def flap(u, v, sg=sg):
            gather = math.exp(-((v - .35) / .18) ** 2)
            width = (.5 + .35 * v) * (1 - .55 * gather)
            return (sg * w / 2 * (1 - v) * (1 - u * width), v * h, d / 2 + .07 * math.sin(u * 14 + sd) * (1 - v) + u * .12)
        sheet(s, m, flap, int(8 * Q), int(10 * Q), L)
        if fine: lash(s, (sg * w / 2 * .6, h * .35, d / 2 + .05), UP, .07, 2, .015)
    for z in (-d / 2, d / 2): stick(s, (0, -.2, z), (0, h + .35, z), .05, bend=.01)
    stick(s, (0, h - .05, -d / 2 - .3), (0, h - .05, d / 2 + .3), .04, bend=.01)
    if L and fine:
        s.box(SACKING, 0, 0, 0, w * .7, .03, d * .9, b=0)
        bedroll(s, -.6, -.3)
        with s.at(.5, 0, -.8): crate(s, .42, m=TIMBER)
        lamp(s, .5, .42, -.8, .8)
    if solid: s.solid(0, 0, 0, w * .75, h * .7, d * .95, nocam=True)


def bell_tent(s, r=2.3, h=3.6, k=1.0, tint=(1, 1, 1), m=CANVAS, n=12, solid=True, fine=True):
    L = m is CANVAS; wall = 1.1; sd = rnd(0, 9)
    for i in range(n):
        a0, a1 = (i + .5) / n * TAU, (i + 1.5) / n * TAU
        t2 = tint if i % 2 else mulc(tint, .72)
        mid = (a0 + a1) / 2
        seam = lambda p, mid=mid: .55 + .45 * smooth((PI / n - abs(math.atan2(math.sin(math.atan2(p.x, p.z) - mid), math.cos(math.atan2(p.x, p.z) - mid)))) / (PI / n) * 3) * (.6 if abs(p.y - wall) < .06 else 1)
        LL = lamplit((.2, 1.3, 0), k, t2, 2.6, seam) if L else None
        def f(u, v, a0=a0, a1=a1, i=i):
            a = lerp(a0, a1, u); pinch = math.sin(u * PI)
            if v < .3: rr, y = r - .1 * pinch + .03 * math.sin(u * 12 + i), v / .3 * wall - .05
            else:
                t = (v - .3) / .7; rr = r * (1 - t) ** 1.5 * (1 - .1 * pinch) + .05 + .03 * folds(u, t, sd + i); y = wall + (h - wall) * t
            return (math.sin(a) * rr, y, math.cos(a) * rr)
        nu, nv = (5, 14) if fine else (2, 7)
        if i != n - 1: sheet(s, m, f, nu, nv, LL, .85 if i % 2 else 1)
        else: sheet(s, m, lambda u, v: f(u, .3 + v * .7), nu, nv - 3, LL)
        # scalloped valance
        if fine: sheet(s, m, lambda u, v, a0=a0, a1=a1: (math.sin(lerp(a0, a1, u)) * (r + .04), wall + .03 - v * (.12 + .14 * math.sin(u * PI)), math.cos(lerp(a0, a1, u)) * (r + .04)), 5, 1, lamplit((0, 1.3, 0), k * .5, mulc(t2, .8), 2.6) if L else None, .7)
        d = ring(a0)
        if fine or i % 2: guy(s, d * r + UP * wall, d * (r + .9))
    s.rod(STICK, (0, 0, 0), (0, h + .6, 0), .05, n=6)
    s.ball(OAK, 0, h + .05, 0, .09, n=8)
    s.grid(M('cloth', '#8a3428'), lambda u, v: (u * .8, h + .25 + v * .32 * (1 - u) - u * .1, .07 * math.sin(u * 7)), 6, 2, two=True)
    if L and fine:
        s.cyl(SACKING, 0, 0, 0, r * .9, .03, n=12, b=0); lamp(s, .25, 1.5, 0, .9); s.rod(ROPE, (0, 2.2, 0), (.25, 1.9, 0), .01, n=3)
        with s.at(-.6, 0, -.6, .6): bedroll(s, 0, 0)
    if solid: s.post(0, 0, 0, r * .9, h * .7, nocam=True)


def leanto(s, w=3.2, d=2.6, h=2.3, k=1.0, tint=(1, 1, 1), m=CANVAS, solid=True, fine=True):
    sd = rnd(0, 9)
    L = lamplit((0, 1.4, .8), k * .8, tint, 2.0) if m is CANVAS else None
    sheet(s, m, lambda u, v: ((u - .5) * w, lerp(.1, h, v) - .28 * math.sin(u * PI) * math.sin(v * PI) - .1 * math.sin(u * PI) + .04 * folds(u, v, sd), lerp(-d / 2, d / 2, v)), 14 if fine else 6, 10 if fine else 4, L)
    for sg in (-1, 1):
        stick(s, (sg * w / 2, -.2, d / 2), (sg * w / 2, h + .2, d / 2), .05, bend=.01); guy(s, (sg * w / 2, h, d / 2), (sg * (w / 2 + .5), 0, d / 2 + 1.2))
    stick(s, (-w / 2 - .2, h, d / 2), (w / 2 + .2, h, d / 2), .04, bend=.01)
    if fine: bedroll(s, -.7, -.2); bedroll(s, .6, -.1)
    if L: lamp(s, 0, h - .75, d / 2, .9); s.rod(ROPE, (0, h, d / 2), (0, h - .35, d / 2), .01, n=3)
    if solid: s.solid(0, 0, -.4, w, 1.2, d * .6, nocam=True)


def blanket(s, x, y, z, w, d, i=None, yaw=0, lift=0.0):
    """A woven blanket thrown down, rumpled."""
    sd = rnd(0, 9); uv = tcell(R.randrange(4) if i is None else i)
    with s.at(x, y, z, yaw):
        s.grid(TEX, lambda u, v: ((u - .5) * w, .03 + lift * math.sin(u * PI) + .04 * (nz(u * 5 + sd, v * 5) + .5), (v - .5) * d), 8, 10, uv=uv)


def bedroll(s, x, z, c=None):
    m = M('cloth', c or pick(CLOTHS), var=.1)
    cushion(s, m, x, .08, z, .8, .14, 1.8, puff=.2, n=3)
    blanket(s, x, .12, z + .25, .85, 1.2, lift=.06)
    cushion(s, M('linen', '#b8a890'), x, .2, z - .7, .5, .14, .3, n=2)


def firepit(s, on=True, k=1.0, light=True, fx=True):
    with s.at(s=k):
        for i in range(12):
            d = ring(i / 12 * TAU + jit(.1)) * .78; stone(s, ROCK, d.x, .08, d.z, rnd(.15, .24), sub=1, cuts=4)
        s.lathe(ASH, [(.75, 0), (.5, .06), (0, .1)], n=14, wob=.1)
        for i in range(7):
            d = ring(i / 7 * TAU + jit(.2))
            if on: gnarl(s, CHAR, [d * .55 + UP * .05, d * .3 + UP * .4, d * .05 + UP * rnd(.65, .85)], .075, .05, n=7, step=.3, depth=.15)
            else: s.tube(CHAR, [d * .5 + UP * .08, -d * .2 + UP * .12], .06, 6)
        if on:
            for i in range(10): s.blob(EMBER, jit(.35), .1, jit(.35), rnd(.05, .1), sub=1)
    if on:
        if fx: s.fx('campfire', 0, .15 * k, 0, 1.1 * k)
        if light: s.light(0, 1.5, 0, '#ffa860', 24 * k, 14, flicker=1)


def logseat(s, L=2.2):
    gnarl(s, ROOT, [(-L / 2, .24, 0), (0, .26, .05), (L / 2, .24, 0)], .27, .25, n=12, step=.5, depth=.1, col=mossy(amt=.5))
    for sg in (-1, 1): s.rod(HEART, (sg * L / 2, .24, 0), (sg * (L / 2 + .03), .24, 0), .23, n=12)


def pot_iron(s, r=.45, brew=None):
    """A round-bellied cauldron on three stubby feet."""
    s.lathe(SOOTY, [(0, .1 * r), (r * .5, r * .14), (r * .85, r * .35), (r, r * .7), (r * .95, r), (r * .8, r * 1.2), (r * .86, r * 1.28), (r * .9, r * 1.34), (r * .8, r * 1.36), (r * .74, r * 1.25), (r * .85, r * .9)], n=24, sharp=70)
    s.torus(SOOTY, 0, r * .75, 0, r * 1.0, r * .035, n=24, k=5)
    for i in range(3):
        d = ring(i * TAU / 3); s.tube(SOOTY, [d * r * .5 + UP * r * .25, d * r * .7 + UP * r * .1, d * r * .75 - UP * r * .05], [r * .1, r * .07, r * .08], 6)
    for sg in (-1, 1): s.torus(SOOTY, sg * r * .92, r * 1.15, 0, r * .14, r * .03, n=10, k=4, rz=PI / 2)
    s.cyl(brew or gloss('#5a6a2a', rough=.15), 0, r * 1.15, 0, r * .78, .01, n=20, b=0)


def tripod(s, brew=None, fire=True):
    for i in range(3):
        d = ring(i * TAU / 3); stick(s, d * 1.0 - UP * .1, -d * .15 + UP * 2.4, .05, bend=.02)
    lash(s, (0, 2.1, 0), UP, .1, 3, .02)
    chain(s, (0, 2.05, 0), (0, 1.45, 0), .12)
    with s.at(0, .6, 0):
        pot_iron(s, .4, brew)
        s.tube(SOOTY, [(-.36 + .72 * i / 10, .46 + math.sin(PI * i / 10) * .4, 0) for i in range(11)], .015, 5)
    if fire: firepit(s, True, .75, False)


def crock(s, r=.2, h=.4, k=0):
    pot(s, r, h, CLAY, k % 3)


def bundle(s, r=.35):
    """A tied sack, slumped and creased."""
    sd = rnd(0, 20)
    prof = [(0, 0), (.8, 0), (1, .25), (1.02, .7), (.9, 1.2), (.6, 1.6), (.25, 1.85), (.22, 1.95), (.4, 2.2), (.3, 2.3), (0, 2.2)]
    s.lathe(SACKING, [(a * r, b * r) for a, b in prof], n=14, s=(1, 1, .8), sharp=80,
            rfn=lambda a, y, rr: rr * (1 + .1 * nz(math.cos(a) * 1.5 + sd, y * 4, math.sin(a) * 1.5) + .08 * math.sin(a * 9) * smooth((y / r - 1) / .8)))
    s.torus(ROPE, 0, r * 1.9, 0, r * .25, .018, n=10, k=4)


def trunk_box(s, w=.9, h=.5, d=.55):
    chest(s, w, h, d, HIDE)


def handcart(s):
    with s.at(0, .75, 0, rx=.12):
        for i in range(5): s.box(TIMBER, -.64 + i * .32, jit(.01), jit(.03), .3, .07, 2.4, b=.012)
        for sg in (-1, 1):
            for y in (.18, .42): spar(s, OAK, (sg * .8, y, -1.2), (sg * .8, y + jit(.03), 1.2), .13, .05)
            for z in (-1.1, 0, 1.1): s.box(OAK, sg * .83, 0, z, .07, .58, .07, b=.01)
            stick(s, (sg * .6, 0, 1.1), (sg * .5, -.1, 2.6), .045, bend=.01)
        with s.at(.3, .07, -.5): bundle(s, .33)
        with s.at(-.35, .07, -.6, .3): crate(s, .6, m=TIMBER)
        with s.at(-.2, .07, .4): barrel(s, .3, .7, TIMBER)
        with s.at(.35, .07, .5, .2): trunk_box(s, .6, .32, .4)
        with s.at(-.3, .67, -.6): crock(s, .15, .3, 0)
        blanket(s, .3, .55, -.5, .8, .9, lift=.1)
    for sg in (-1, 1):
        with s.at(sg * .95, .6, -.1, PI / 2):
            wheel(s, .6, OAK, 12); s.torus(SOOTY, 0, 0, 0, .6, .015, n=24, k=4, rx=PI / 2)
    s.rod(SOOTY, (-1, .6, -.1), (1, .6, -.1), .04, n=6)


def luggage(s, n=4):
    for i in range(n):
        d = ring(i * 2.3) * (.55 + .3 * (i % 2)) if i else V()
        with s.at(d.x, 0, d.z, rnd(0, 6)):
            k = R.randrange(7)
            if k == 0: crate(s, rnd(.5, .8), m=TIMBER)
            elif k == 1: barrel(s, .32, .85, TIMBER)
            elif k == 2: bundle(s, rnd(.28, .38))
            elif k == 3: trunk_box(s)
            elif k == 4:
                s.tube(M('cloth', pick(CLOTHS)), [(-.45, .15, 0), (0, .16, 0), (.45, .15, 0)], [.14, .16, .14], 12)
                for x in (-.25, .25): s.torus(HIDE, x, .155, 0, .155, .015, n=12, k=3, rz=PI / 2)
            elif k == 5:
                with s.at(0, 0, 0): stave_bucket(s, .22, .35, 10, handle=False)
            else: crock(s, .22, .45, R.randrange(3))


def lanternpost(s, h=2.6):
    stick(s, (0, -.3, 0), (0, h, 0), .06, bend=.01); stick(s, (0, h - .1, 0), (.6, h, 0), .04, bend=.01)
    stick(s, (0, h - .5, 0), (.35, h - .05, 0), .025, bend=.01)
    lamp(s, .55, h - .6, 0, 1.2)
    s.rod(ROPE, (.55, h, 0), (.55, h - .1, 0), .01, n=3)


def torchpost(s, h=1.9):
    stick(s, (0, -.3, 0), (0, h, 0), .045, bend=.01)
    s.lathe(SACKING.k(.5), [(.05, h - .25), (.08, h - .15), (.08, h), (.04, h + .05)], n=8)
    s.fx('torch', 0, h + .05, 0, .8, light=False)


def washing(s, a, b):
    a, b = V(a), V(b); P = sagline(a, b, .5, 12); s.tube(ROPE, P, .012, 3, cap=False)
    for e in (a, b): stick(s, (e.x, e.y - 3, e.z), e + UP * .1, .05, bend=.01)
    T = (b - a).normalized(); N = T.cross(UP).normalized()
    for i in range(1, 11, 2):
        p, q = P[i], P[i + 1].lerp(P[i + 2], .6); L = rnd(.5, 1.0); sd = rnd(0, 9)
        f = lambda u, v, p=p, q=q, L=L, sd=sd: p.lerp(q, u) - UP * (v * L) + N * (.07 * math.sin(u * 9 + sd) + .1 * v) * v
        if i % 4 == 1: s.grid(TEX, f, 8, 6, uv=tcell(R.randrange(4)))
        else: s.grid(M('cloth', pick(CLOTHS + ['#b8a890'])), f, 8, 6, two=True)


def sheaf(s, h=1.1, r=.16):
    """A bound bundle of straw with loose ends."""
    sd = rnd(0, 9)
    s.lathe(STRAW, [(r * 1.3, 0), (r, h * .3), (r * .7, h * .5), (r, h * .75), (r * 1.4, h), (0, h * .95)], n=10, sharp=80, rfn=lambda a, y, rr: rr * (1 + .15 * nz(math.cos(a) * 3 + sd, y * 2, math.sin(a) * 3)))
    s.torus(ROPE, 0, h * .5, 0, r * .72, .015, n=10, k=3)
    for _ in range(10):
        d = ring(rnd(0, TAU)); o = d * r * .6 + UP * h * .6
        blades(s, o, 1, h * .55, .012, '#a08040', '#d8c080', lean=.5, seg=2, spread=.05)


def witchery(s):
    """The witches' cauldron over a low fire, with their stores about it. The rim is at 1.14."""
    firepit(s, True, .7, False, fx=False)
    s.fx('fire', 0, .1, 0, .55, light=False)
    with s.at(0, .3, 0): pot_iron(s, .62, gloss('#2a4a1a', rough=.12))
    # a trestle of jars behind
    with s.at(-1.3, 0, -1.1, .7):
        low_table(s, .45, .6)
        for i in range(5):
            d = ring(i * 1.3) * .26
            with s.at(d.x, .6, d.z):
                if i % 2: bottle(s, rnd(.2, .3), pick(['#3a6a3a', '#5a3a6a', '#6a4a2a']))
                else: crock(s, .08, .16, i)
    with s.at(.2, 0, -1.6): bundle(s, .3)
    with s.at(.8, 0, -1.5, .4): crate(s, .5, m=TIMBER)
    # herbs drying on a rack
    with s.at(-.4, 0, -2.3):
        for sg in (-1, 1): stick(s, (sg * .8, -.2, 0), (sg * .75, 1.9, 0), .04, bend=.01)
        stick(s, (-.95, 1.8, 0), (.95, 1.82, 0), .03, bend=.01)
        for i in range(6):
            x = -.6 + i * .24
            s.rod(ROPE, (x, 1.8, 0), (x, 1.65, 0), .008, n=3)
            for k in range(5):
                d = ring(k * 1.3) * .07
                s.rod(paint(pick(['#4a5a2a', '#6a6a3a', '#5a4a5a']), var=.2), (x, 1.66, 0), (x + d.x, 1.3 + jit(.05), d.z), .012, .03, n=4)


def diggings(s):
    """Where the dwarves have started a mine. The shaft is open toward +Z."""
    s.lathe(SOIL, [(.75, .05), (.6, .04), (.35, .03), (0, .03)], n=16, cols=[.5, .25, .06, .03])
    def rim(u, v):
        a = u * TAU; front = smooth((math.cos(a) - .3) / .6)
        rr = lerp(.62, 1.6, v) * (1 + .1 * nz(math.cos(a) * 2, math.sin(a) * 2))
        h = .42 * (1 - .55 * front) * math.sin(v * PI) ** 1.3 * (.8 + .4 * nz(math.cos(a) * 3, math.sin(a) * 3, 4))
        return (math.sin(a) * rr, h - .03, math.cos(a) * rr)
    skin(s, SOIL, rim, 32, 7, lambda p, n, u, v: .45 + .55 * smooth(v * 2.5), wrap=True, flip=True)
    # planks shoring the shaft
    for i in range(7):
        a = lerp(1.9, TAU - 1.9, i / 6) + jit(.08); d = ring(a) * .68
        with s.at(d.x, -.05, d.z, a + PI + jit(.15), rx=-.3 + jit(.1)): hewn(s, TIMBER.k(.7), 0, 0, 0, rnd(.16, .24), rnd(.3, .5), .05, seg=2, col=lambda v, u: .3 + .7 * v)
    for i in range(14):
        a = rnd(0, TAU); d = ring(a) * rnd(.9, 1.6); s.blob(SOIL, d.x, .12, d.z, rnd(.08, .2), (1.2, .7, 1), sub=1, rough=.3)
    # timber frame behind the shaft
    for sg in (-1, 1):
        spar(s, OAK, (sg * 1.05, -.1, -.7), (sg * .95, 2.0, -.7), .14)
        spar(s, OAK, (sg * 1.0, 1.6, -.7), (sg * .6, 2.0, -.7), .08)
    spar(s, OAK, (-1.2, 2.02, -.7), (1.2, 2.04, -.7), .14)
    s.blob(SOIL, 1.9, 0, -1.3, 1.0, (1.2, .6, 1), sub=3, rough=.25)
    for i in range(12): stone(s, ROCK, 1.9 + jit(.9), .3, -1.3 + jit(.8), rnd(.08, .18), sub=1)
    with s.at(-1.7, 0, -1.0, .5): crate(s, .55, m=TIMBER)
    with s.at(-1.7, .55, -1.0): lamp(s, 0, 0, 0, .9)
    with s.at(1.75, 0, -.1): stave_bucket(s, .18, .28, 10, fill=SOIL)
    # a pick left in the spoil
    with s.at(1.8, .5, -1.1, .6, rz=.5): pickaxe(s)


def pickaxe(s):
    s.rod(OAK, (0, -.2, 0), (0, .6, 0), .022, n=6)
    s.tube(SOOTY, [(0, .52, -.3), (0, .58, -.15), (0, .6, 0), (0, .58, .15), (0, .52, .3)], [.006, .022, .035, .022, .006], 6)


def strawbed(s):
    """Loose straw trodden round the pig's building site."""
    for i in range(3):
        d = ring(2.3 + i * .8) * 1.9
        with s.at(d.x, 0, d.z, rx=jit(.2), rz=jit(.2)): sheaf(s, rnd(.9, 1.2))
    with s.at(-1.7, .2, -.6, .4, rz=PI / 2): sheaf(s, 1.0)
    for i in range(70):
        d = ring(rnd(0, TAU)) * rnd(.6, 2.4); e = ring(rnd(0, TAU)) * rnd(.12, .3)
        s.rod(paint(pick(['#b89a50', '#a08040', '#c8aa60']), var=.1), d + UP * .02, d + e + UP * rnd(.02, .06), .008, n=3, cap=False)


def stage(s):
    """The piper's stump, 0.45 high, with a rug and his pack."""
    stump(s, .5, .45, roots=5)
    blanket(s, -.2, .0, -.9, 1.8, 1.4, 2, .3)
    with s.at(-1.0, 0, -1.0): bundle(s, .28)
    with s.at(1.1, 0, -.9, .3): trunk_box(s, .7, .4, .45)


def hallway(s):
    """The lit room glimpsed through Shrek's open door. Authored in the house's frame, inside its passage."""
    z0 = FZ - .02; back = z0 - 2.0; W, H = 2.36, 2.95
    # the far room, bowed a little so it keeps its shape from either side
    s.grid(HEARTHVIEW, lambda u, v: ((u - .5) * W, v * H - .02, back + .25 * (2 * u - 1) ** 2), 10, 6, uv=(0, 0, 1, 1),
           cols=lambda u, v: .55 + .45 * smooth(min(u, 1 - u, (1 - v) * 1.2) * 5))
    # boards lining the passage, catching the firelight from within
    for sg in (-1, 1):
        with s.at(sg * 1.16, 0, z0 - 1.0, -sg * PI / 2):
            hewnwall(s, TIMBER, -1.0, 1.0, -.05, 3.0, 0, w=.28, t=.05, seg=3)
    for i in range(7): s.box(TIMBER, -1.02 + i * .34, -.04, z0 - 1.0, .33, .06, 2.0, b=0)
    # an inner arch of roots frames the room
    arch = [(-1.08, -.1, back + .45), (-1.1, 1.4, back + .45), (-.95, 2.3, back + .42), (-.4, 2.75, back + .4), (.4, 2.72, back + .4), (.95, 2.3, back + .42), (1.1, 1.4, back + .45), (1.08, -.1, back + .45)]
    gnarl(s, STICK, arch, .13, .11, n=8, step=.3, depth=.12)
    spar(s, OAK, (-1.15, 2.85, z0 - .9), (1.15, 2.8, z0 - .95), .16)
    # a stool and a crock just inside, dark against the glow
    with s.at(.72, 0, back + .75, .4):
        low_table(s, .26, .5)
        with s.at(0, .5, 0): crock(s, .13, .3, 1)
    with s.at(-.8, 0, back + .9): barrel(s, .28, .75, TIMBER, n=10)
    s.light(0, 1.6, back + .9, '#ffb070', 8, 5, flicker=.5, halo=0)


TORCHES = ((-3.6, -3.4), (3.4, -3.6), (-2.4, 12.4), (2.6, 10.6), (-3.4, 16.8), (3.6, 17.6), (-9.2, 3.0), (9.4, 9.0))


def camp(s, G, L):
    on = lambda x, z: G(x, z)
    gags = L['gags']
    def site(k):
        x, z, yaw = gags[k]; return s.at(x, on(x, z), z, yaw)
    hx, hz = L['house']
    with s.at(hx, 0, hz): hallway(s)
    # lights first in importance: the view keeps only so many
    with site('cauldron'):
        witchery(s)
        s.post(0, 0, 0, .7, 1.1, nocam=True)
    for i, (x, z) in enumerate(L['fires']):
        with s.at(x, on(x, z), z):
            if i == 2: tripod(s); s.light(0, 1.5, 0, '#ffa860', 20, 13, flicker=1)
            else: firepit(s, True, 1.1 if i < 4 else .9, i < 4)
            s.post(0, 0, 0, .8, .8, nocam=True)
            if i < 4:
                a = math.atan2(-x, 6 - z) + PI
                for da in (-.9, .9):
                    d = ring(a + da) * 2.1
                    with s.at(d.x, 0, d.z, a + da): logseat(s, 1.9)
    with site('dig'):
        diggings(s); s.post(0, 0, -.1, .75, 1.0, nocam=True)
    with site('straw'): strawbed(s)
    with site('piper'):
        stage(s); s.post(0, 0, 0, .5, .9, nocam=True)
    for i, (x, z, yaw, kind) in enumerate(L['tents']):
        far = i >= 10; k = rnd(.8, 1.1) if i % 7 != 6 else .45; t = TINTS[i % 5]
        with s.at(x, on(x, z), z, yaw):
            if kind == 0: ridge_tent(s, rnd(3.6, 4.2), rnd(4.0, 4.6), rnd(3.2, 3.7), k, t, solid=not far, fine=not far)
            elif kind == 1: bell_tent(s, rnd(2.2, 2.5), rnd(3.6, 4.2), k, t, solid=not far, fine=not far)
            else: leanto(s, k=k, tint=t, solid=not far, fine=not far)
            if not far:
                with s.at(2.8 if i % 2 else -2.8, 0, .4): luggage(s, 3)
                if i < 6: s.light(0, 1.6, 3.4, '#ffb070', 9, 9, min=1 if i < 2 else 2, halo=0)
    for (x, z, yaw) in L['carts']:
        with s.at(x, on(x, z), z, yaw): handcart(s); s.solid(0, 0, 0, 1.8, 1.5, 2.6, nocam=True)
    # torches staking out the muster ground and the lane
    for (x, z) in TORCHES:
        with s.at(x, on(x, z), z): torchpost(s)
    for (x, z) in ((-4.0, 24.6), (4.2, 25.6)):
        with s.at(x, on(x, z), z, PI if x > 0 else 0): lanternpost(s)
        s.light(x * .85, 2.2, z, '#ffb060', 10, 10, min=2)
    washing(s, (-13.8, 2.6, -1.5), (-14.4, 2.6, 2.5)); washing(s, (-8.6, 3.0, 12.6), (-9.6, 3.0, 15.0))
    washing(s, (7.6, 3.0, 11.0), (8.6, 3.0, 13.6))
    # bedrolls and bundles left about the edges
    for (x, z, yaw) in ((-8.4, -5.4, 1.2), (-4.6, 17.2, 2.0), (4.8, 17.2, -.6), (-9.6, 5.8, .3)):
        with s.at(x, on(x, z), z, yaw): bedroll(s, 0, 0)
        with s.at(x + .9, on(x + .9, z), z + .3): bundle(s, .28)
    # stakes and reeds along the road out
    for i in range(16):
        z = 33.5 + i * .5; x = (z - 30) * .28 - 3.2 + jit(.1)
        stake(s, x, z, rnd(1.0, 1.5), .07, on(x, z))
    for (x, z) in ((-28, 4), (-26, 26), (-12, 42), (16, 44), (24, -22), (-30, -12)):
        s.ball(glow('#ff9a40', 5), x, on(x, z) + .6, z, .3, (1, 1.3, 1), n=6)


def remains(s, G, L):
    for i, (x, z, yaw, kind) in enumerate(L['tents'][:8]):
        with s.at(x, G(x, z), z, yaw):
            if i % 3 == 0:
                # half fallen
                sheet(s, DULL, lambda u, v: ((u - .5) * 3.4, max(.03, 1.8 * (1 - abs(u - .5) * 2) * (1 - v) ** 1.5 + .08 * nz(u * 5, v * 5, i)), (v - .5) * 4), 8, 8)
                stick(s, (0, -.1, -2), (.2, 1.9, -1.9), .05); stick(s, (.2, 1.8, -1.9), (.6, .05, 1.5), .04)
            else:
                sheet(s, DULL, lambda u, v: ((u - .5) * 3.2, .04 + .45 * max(0, 1 - math.hypot(u - .6, v - .5) * 2.5) + .08 * nz(u * 6, v * 6, i), (v - .5) * 3.4), 10, 10)
                stick(s, (-1.2, .05, -1), (1, .1, 1.4), .05); stick(s, (-.8, .05, 1.2), (1.2, .5, -.4), .05)
            with s.at(2.4, 0, .5): luggage(s, 2)
    for (x, z) in L['fires']:
        with s.at(x, G(x, z), z): firepit(s, False); s.fx('smoke', 0, .2, 0, .4)
        with s.at(x + 2, G(x + 2, z), z, 1.3): logseat(s, 1.8)
    x, z, yaw = L["carts"][0]
    with s.at(x, 0, z, yaw, rz=.25): handcart(s)
    for i in range(14):
        x, z = rnd(-10, 10), rnd(0, 24)
        with s.at(x, G(x, z), z, rnd(0, 6)):
            k = i % 4
            if k == 0:
                with s.at(0, .32, 0, rz=PI / 2): barrel(s, .32, .85, TIMBER)
            elif k == 1: s.blob(STRAW, 0, 0, 0, .6, (1.2, .35, 1), sub=1)
            elif k == 2: crock(s, .18, .35, i)
            else: s.box(TIMBER, 0, 0, 0, 1.6, .06, .25)


def build():
    G = Ground('swamp-home', -60, -50, 60, 70, 1)
    s = Scene('camp', reach=1.5)
    with s.part('only_camp'): camp(s, G, G.L)
    with s.part('only_empty'): remains(s, G, G.L)
    s.per_part = True
    s.export('assets/swamp/camp.glb', rays=6)


if __name__ == '__main__':
    run({'camp': build})
