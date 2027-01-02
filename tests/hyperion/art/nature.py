from reg import *


def broadleaf(m, seed, H=9, kind='oak', spread=.7, R=.4, leaf=1.7, n=9, tint='#ffffff', sq=.7, bark=BARK):
    r = random.Random(seed); tips = []
    grow(m, r, (0, 0, -.3), (0, 0, 1), H * .55, R, 2, tips, spread, 4 if H > 8 else 3, bark, n=9)
    for i in range(5):
        a = i * 1.26; m.tube(bark, [(math.cos(a) * R * 2.2, math.sin(a) * R * 2.2, -.2), (math.cos(a) * R, math.sin(a) * R, .2), (0, 0, 1)], [R * .2, R * .4, R * .5], 5, cap=False)
    for t in tips: canopy(m, t, H * .2, n, kind, r, leaf, sq, tint)


@model(.6)
def oak(m): broadleaf(m, 3, 10, 'oak', .8, .5, 1.25, 16)
@model(.6)
def elm(m): broadleaf(m, 8, 12, 'small', .5, .42, 1.4, 14, sq=.9)
@model(.6)
def olive(m): broadleaf(m, 5, 5, 'small', 1.0, .3, 1.1, 10, tint='#c8d0b0', sq=.6)
@model(.6)
def acacia(m):
    r = random.Random(4); tips = []
    grow(m, r, (0, 0, 0), (.1, 0, 1), 4, .3, 2, tips, 1.3, 3, up=.1)
    for t in tips: canopy(m, t + V((0, 0, .5)), 2.6, 9, 'small', r, 1.6, .18, '#e0d8a0', True)


@model(.5)
def pine(m):
    r = random.Random(2); H = 16
    m.tube(BARK, [(0, 0, -.5), (.1, 0, 6), (0, .1, 11), (0, 0, H)], [.45, .32, .2, .03], 8, cap=False)
    z = 3.5
    while z < H - .5:
        u = (z - 3.5) / (H - 3.5); L = 3.8 * (1 - u) + .8; k = 8 if u < .6 else 6
        for i in range(k):
            a = i * 6.283 / k + z * 1.7 + r.uniform(-.2, .2); d = V((math.cos(a), math.sin(a), -.35 + u * .5)).normalized()
            side = V((-d.y, d.x, (.9 if i % 2 else -.9) * r.uniform(.4, 1))).normalized()
            c = V((0, 0, z)) + d * L * .55
            m.card(M('leaf'), c, d * L * .62, side * L * .75, LEAF['pine'], (0, 0, z - 1), .6, .8 + .2 * u)
        z += .6


@model(.6)
def redwood(m):
    """Giant gymnosperm."""
    r = random.Random(11); H = 60
    m.lathe(M('bark', '#c8a090', 2), [(5, -2), (3.6, 3), (3, 10), (2.5, 30), (1.6, 48), (.3, H)], n=14, jit=.12)
    for i in range(40):
        z = 20 + i * 1.0; u = i / 40; a = i * 2.4; L = 13 * (1 - u * .8) * r.uniform(.8, 1.1)
        d = V((math.cos(a), math.sin(a), 0)); o = V((0, 0, z))
        e = o + d * L + V((0, 0, -1.5)); m.tube(BARK, [o, o + d * L * .5, e], [1 - u * .6, .5, .1], 5, cap=False)
        side = V((-d.y, d.x, 0))
        for k in range(5):
            c = o + d * L * (.3 + k * .18) + V((0, 0, -.5)) + side * r.uniform(-2, 2)
            s = 5.5 * (1 - u * .5)
            m.card(M('leaf', '#b0c0b0'), c, d * s, (side + V((0, 0, r.uniform(-1.5, 1.5)))).normalized() * s, LEAF['pine'], (0, 0, z - 4), .6, 1)


@model(.6)
def jungle(m):
    r = random.Random(21); tips = []
    for i in range(6):
        a = i * 1.05; d = V((math.cos(a), math.sin(a), 0))
        m.tube(BARK, [d * 3.5 + V((0, 0, -.5)), d * 1.6 + V((0, 0, 1.5)), d * .6 + V((0, 0, 5))], [.3, .6, .7], 6, flat=1, cap=False)
    grow(m, r, (0, 0, 0), (0, 0, 1), 14, 1.2, 2, tips, .9, 4, up=.15, n=10)
    for t in tips: canopy(m, t, 4.5, 14, 'oak', r, 2.4, .45)
    for i in range(10):
        t = r.choice(tips); L = r.uniform(5, 11)
        m.tube(M('bark', '#807060'), [t, t + V((.3, 0, -L / 2)), t + V((0, .3, -L))], .05, 4, cap=False)


@model(.4)
def palm(m):
    r = random.Random(6)
    pts = curve([(0, 0, -.3), (.4, 0, 3), (1.2, 0, 6), (1.6, 0, 8.5)], 4)
    m.tube(M('bark', '#d0c0a0', .5), pts, taper(len(pts), .32, .2), 8)
    top = pts[-1]
    for i in range(13):
        a = i * 2.4; el = r.uniform(-.2, .9); d = V((math.cos(a), math.sin(a), 0)); side = V((-d.y, d.x, 0)); L = r.uniform(3.2, 4.2)
        prev = None
        for k in range(3):
            def f(u, k=k):
                t = (k + u) / 3; return top + d * L * t + V((0, 0, L * (el * t - .9 * t * t)))
            c = f(.5); fw = (f(1) - f(0)) / 2
            u0, v0, u1, v1 = LEAF['palm']
            m.card(M('leaf'), c, side * 2.4, fw, (u0, v0 + (v1 - v0) * k / 3, u1, v0 + (v1 - v0) * (k + 1) / 3), top - V((0, 0, 2)), .7, 1)


@model(.6)
def deadtree(m):
    r = random.Random(9); grow(m, r, (0, 0, -.3), (0, 0, 1), 5, .35, 3, [], .8, 3, M('bark', '#908880'), up=.3)
@model(.6)
def charred(m):
    r = random.Random(19); grow(m, r, (0, 0, -.3), (0, 0, 1), 6, .4, 2, [], .6, 4, M('bark', '#403830'), up=.5)


@model(.6)
def tesla(m):
    """Tesla tree with its onion-shaped accumulator gall and halo vines."""
    r = random.Random(7); bk = M('bark', '#6a5048', 1.5)
    m.lathe(bk, [(2.6, -1), (1.6, 2), (1.2, 8), (1.0, 16), (1.3, 20)], n=12, jit=.15)
    m.lathe(M('gloss', '#5a3a50'), [(1.2, 19.5), (3.2, 21), (4.2, 23.5), (3.8, 26), (2.2, 28.5), (.8, 31), (.1, 35)], n=20)
    for i in range(10):
        a = i * .628; d = V((math.cos(a), math.sin(a), 0))
        m.tube(glow('#8090ff'), [d * (rr * 1.01) + V((0, 0, z)) for rr, z in ((1.4, 19.8), (3.2, 21), (4.2, 23.5), (3.8, 26), (2.2, 28.5), (.8, 31))], .06, 4)
    for i in range(3): m.torus(CHROME, 0, 0, 22 + i * 2.6, 6.5 - i * .8, .09, 40, 5, rx=8 * (i - 1), ry=6)
    for i in range(9):
        a = i * .7; d = V((math.cos(a), math.sin(a), 0)); z = 10 + i * 1.1
        e = d * r.uniform(5, 8) + V((0, 0, z + 4)); m.tube(bk, curve([(0, 0, z), d * 3 + V((0, 0, z + .5)), e], 3), taper(7, .5, .05), 6)
        m.tube(CHROME, [e, e + V((0, 0, -3)), e + d * .5 + V((0, 0, -6))], [.05, .04, .01], 4)
        m.ball(glow('#8090ff'), *e, .3, sub=1)
    m.mark('top', 0, 0, 24)


@model(.5)
def bestos(m):
    r = random.Random(12); w = M('plaster', '#e8e4dc')
    for i in range(5):
        a = i * 1.3; grow(m, r, (0, 0, 0), (math.cos(a) * .4, math.sin(a) * .4, 1), 3.5, .18, 1, [], .7, 3, w, .5)


def tuft(m, kind, n, s, r, tint='#ffffff', h=None):
    for i in range(n):
        a = i * math.pi / n + r.uniform(-.2, .2); right = V((math.cos(a), math.sin(a), 0)); hh = h or s
        m.card(M('leaf', tint), (0, 0, hh * .95), right * s, V((0, 0, hh)) + V((-right.y, right.x, 0)) * hh * .15, LEAF[kind], None, .5, 1)

@model(0)
def bush(m):
    r = random.Random(1); canopy(m, (0, 0, .7), 1.0, 18, 'small', r, .7, .7)
@model(0)
def fern(m):
    r = random.Random(2)
    for i in range(8):
        a = i * .785 + r.uniform(-.2, .2); d = V((math.cos(a), math.sin(a), 1.1 if i % 2 else .6)).normalized(); s = V((-d.y, d.x, .3)).normalized()
        m.card(M('leaf'), d * .7, s * 1.1, d * .75, LEAF['fern'], (0, 0, -.5), .5, 1)
@model(0)
def shrub(m): tuft(m, 'broad', 3, 1.1, random.Random(3))
@model(0)
def reeds(m): tuft(m, 'grass', 3, .8, random.Random(3), h=1.1)
@model(0)
def flameplant(m): tuft(m, 'flame', 3, .9, random.Random(3), h=1.2)
@model(0)
def corn(m): tuft(m, 'grass', 3, .7, random.Random(3), '#e8d890', 1.2)


@model(1)
def rock1(m): m.rock(ROCK, 0, 0, .3, 1.5, (1.3, 1, .8), 1)
@model(1)
def rock2(m): m.rock(ROCK, 0, 0, .5, 1.5, (1, .9, 1.3), 2); m.rock(ROCK, 1.4, .5, .1, .8, seed=3, sub=2)
@model(1)
def rock3(m): m.rock(ROCK, 0, 0, .1, 2, (1.6, 1.2, .45), 5)
@model(1)
def spire(m):
    r = random.Random(4)
    m.lathe(M('cliff'), [(7, -2)] + [(6 - i * .38 + (1 if i % 4 == 0 else 0) + r.uniform(-.3, .3), i * 2.2) for i in range(13)] + [(.5, 29)], n=14, jit=.5, seed=3, sharp=60)
@model(1.5)
def crag(m):
    r = random.Random(8)
    for i in range(6): m.rock(M('cliff'), i * 9 - 22, r.uniform(-3, 3), 6, 11, (1, .7, r.uniform(1.2, 2)), 20 + i, 3)
@model(1, False)
def asteroid(m): m.rock(M('rock', '#a09890'), 0, 0, 0, 10, (1.3, 1, .9), 31, 4, rough=.4)
@model(1, False)
def asteroid2(m): m.rock(M('rock', '#908880'), 0, 0, 0, 10, (1, 1, 1.1), 37, 3, rough=.45)
@model(.8)
def log(m): m.tube(BARK, [(-3, 0, .35), (0, .1, .4), (3, 0, .3)], [.45, .4, .3], 10, jit=.1)
@model(.8)
def anthill(m):
    m.lathe(M('adobe', '#d09060'), [(2.6, -.5), (2, 1.5), (1.4, 4), (1.1, 6), (.6, 8.5), (.15, 10)], n=12, jit=.35, seed=2)
    m.lathe(M('adobe', '#c08050'), [(1.2, 0), (.8, 3), (.2, 5.5)], 1.6, .5, 0, n=8, jit=.3, seed=5)


@model(1, False)
def isle(m):
    """A motile isle of Maui-Covenant: treesails above, keelroots below."""
    r = random.Random(5)
    m.ball(M('dirt', '#a08060'), 0, 0, 0, 20, (1, .8, .22), 4, jit=.15, seed=2)
    m.ball(M('grass', '#c0a070'), 0, 0, 1.5, 17, (1, .8, .2), 3, jit=.12, seed=3)
    for i in range(7):
        a = i * .9; d = 0 if i == 0 else r.uniform(6, 12); x, y = math.cos(a) * d, math.sin(a) * d * .8; H = r.uniform(16, 28) if i else 34
        m.tube(BARK, [(x, y, 2), (x + .5, y, H * .5), (x, y + .5, H)], [1.3, .8, .3], 8)
        for k in range(3):
            b = a + k * 2.1 + .4; dd = V((math.cos(b), math.sin(b), 0)); nn = V((-dd.y, dd.x, 0)); o = V((x, y, H * .35)); w = H * .28
            m.sheet(M('sail', '#e8e0c8' if k else '#d8c0a0'), lambda u, v: o + dd * (w * u * (1 - v * .8)) + V((0, 0, H * .62 * v - 2 * u)) + nn * math.sin(u * 3.14) * 1.5 * (1 - v), 5, 5, uvr=(0, 0, 4, 6))
            m.rod(BARK, o, o + dd * w + V((0, 0, -2)), .25, .1, 5)
    for i in range(16):
        a = r.uniform(0, 6.28); d = r.uniform(3, 16); o = V((math.cos(a) * d, math.sin(a) * d * .8, -1)); L = r.uniform(10, 40)
        m.tube(M('plain', '#3a3060'), curve([o, o + V((2, 3, -L * .4)), o + V((-2, 8, -L * .7)), o + V((1, 14, -L))], 3), taper(10, .7, .05), 5)
    for i in range(14):
        a = i * .45; m.ball(WARM, math.cos(a) * 15, math.sin(a) * 12, 5 + (i % 3), .35, sub=1)
