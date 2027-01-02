# Trees, rock and snow of the Institute valley.
from reg import *
from scans import scan


def conifer(m, seed, H, kind, spread, base=2.5, R=.45, step=.55, k=7, droop=-.3, tint='#ffffff', bark=BARK):
    r = random.Random(seed)
    m.tube(bark, [(0, 0, -.6), (0, 0, .6), (.08, 0, H * .4), (0, .08, H * .7), (0, 0, H)], [R * 1.5, R, R * .75, R * .45, .03], 9, cap=False)
    z = base
    while z < H - .3:
        u = (z - base) / (H - base); L = spread * (1 - u) ** .9 * min(1, .6 + u * 4) + .5; n = k if u < .6 else max(4, k - 2)
        for i in range(n):
            a = i * 6.283 / n + z * 1.7 + r.uniform(-.25, .25); d = V((math.cos(a), math.sin(a), droop + u * .55)).normalized()
            side = V((-d.y, d.x, (.8 if i % 2 else -.8) * r.uniform(.3, 1))).normalized()
            l = L * r.uniform(.8, 1.15)
            m.card(M('leaf', tint), V((0, 0, z)) + d * l * .55, d * l * .62, side * l * .7, LEAF[kind], (0, 0, z - 1), .55, .8 + .2 * u)
        z += step * r.uniform(.8, 1.2)


@model(.5)
def fir(m): conifer(m, 2, 15, 'fir', 3.6, 3.0, .5, .65, 7, -.25)
@model(.5)
def spruce(m): conifer(m, 7, 17, 'spruce', 2.6, 2.5, .4, .55, 6, -.45, bark=M('bark', '#605850'))
@model(0)
def farTree(m):
    """Cheap distant conifer."""
    r = random.Random(1)
    for i in range(3):
        a = i * 1.047; d = V((math.cos(a), math.sin(a), 0))
        for j in range(4):
            z = 3 + j * 3.2; w = 3.6 - j * .8
            for s in (-1, 1): m.card(M('leaf', '#d0d8c8'), V((0, 0, z)) + d * s * w * .5, d * s * w * .6, V((0, 0, 2.4)), LEAF['fir'], (0, 0, z - 2), .6, .9)
    m.cyl(BARK, 0, 0, -1, .4, 6, .3, 5, cap=False)


@model(.5)
def pine(m):
    """Gnarled highland pine."""
    r = random.Random(4); tips = []
    for i in range(3):
        a = i * 2.1
        grow(m, r, (0, 0, -.2), (math.cos(a) * .5, math.sin(a) * .5, 1), 2.0, .16, 1, tips, .8, 3, M('bark', '#807870'), .1, 6)
    for t in tips:
        for j in range(5):
            a = r.uniform(0, 6.28); d = V((math.cos(a), math.sin(a), r.uniform(-.2, .5))).normalized()
            side = V((-d.y, d.x, r.uniform(-.8, .8))).normalized()
            m.card(M('leaf'), t + d * .4, d * .8, side * .8, LEAF['pine'], (0, 0, 1.2), .6, 1)


@model(.5)
def pine2(m): conifer(m, 9, 3.8, 'pine', 1.5, .5, .14, .32, 6, -.1, bark=M('bark', '#807870'))


def broadleaf(m, seed, H=8, kind='oak', spread=.7, R=.35, leaf=1.4, n=10, tint='#ffffff', bark=BARK):
    r = random.Random(seed); tips = []
    grow(m, r, (0, 0, -.4), (.1, 0, 1), H * .45, R, 2, tips, spread, 3, bark, .3, 8)
    c = sum(tips, V()) / len(tips)
    for t in tips: canopy(m, t, leaf * 1.3, n, kind, r, leaf, .7, tint)


@model(.5)
def oak(m): broadleaf(m, 3, 8, 'oak', .8, .35, 1.3, 12)
@model(.5)
def oak2(m): broadleaf(m, 8, 11, 'oak', .9, .5, 1.7, 12, '#f0f0d8')
@model(.5)
def olive(m): broadleaf(m, 14, 5, 'oak', 1.1, .3, 1.0, 10, '#c8d8c0', M('bark', '#b0a898'))
@model(.5)
def autumn(m): broadleaf(m, 17, 9, 'oak', .8, .4, 1.4, 12, '#ff9a50')
@model(.5)
def godtree(m):
    """One of the giants of the Greatwoods."""
    r = random.Random(31); tips = []; bk = M('bark', '#c0a890', 2.5)
    m.tube(bk, [(0, 0, -1), (0, 0, 2), (.3, 0, 12), (0, .4, 24), (.2, 0, 34)], [3.4, 2.2, 1.7, 1.3, .8], 14, cap=False, jit=.08)
    for i in range(7):
        a = i * .9 + r.uniform(-.2, .2); c, s = math.cos(a), math.sin(a)
        m.tube(bk, [(c * 1.2, s * 1.2, 3), (c * 2.8, s * 2.8, .8), (c * 4.6, s * 4.6, -.3)], [1.0, .7, .2], 7, cap=False)
    for i in range(6):
        a = i * 1.05 + r.uniform(-.3, .3)
        grow(m, r, (0, 0, 20 + i * 2.4), (math.cos(a), math.sin(a), .7), 9, .8, 1, tips, .7, 3, bk, .3, 8)
    for t in tips: canopy(m, t, 4.5, 9, 'oak', r, 4.0, .6, '#e0f0d0')
    canopy(m, (0, 0, 38), 7, 20, 'oak', r, 5, .6)
@model(.5)
def bare(m):
    r = random.Random(6); tips = []
    grow(m, r, (0, 0, -.4), (.15, 0, 1), 3.6, .32, 2, tips, .8, 3, M('bark', '#706860'), .3, 7)
    for t in tips:
        for j in range(3):
            a = r.uniform(0, 6.28); d = V((math.cos(a), math.sin(a), 0))
            m.card(M('leaf'), t + V((0, 0, .6)), d * 1.3, V((0, 0, 1.3)), LEAF['twig'], (0, 0, 3), .8, 1)
@model(.5)
def greatFir(m): conifer(m, 21, 34, 'fir', 8, 7, 1.8, 1.2, 8, -.3, bark=M('bark', '#c0a088', 2))


def tuft(m, kind, n, s, r, tint='#ffffff', h=None):
    h = h or s
    for i in range(n):
        a = i * math.pi / n + r.uniform(0, .5)
        m.card(M('leaf', tint), (0, 0, h * .95), (math.cos(a) * s, math.sin(a) * s, 0), (0, 0, h), LEAF[kind], None, .5, 1)


@model(0)
def tuftGrass(m): tuft(m, 'grass', 3, .6, random.Random(1), h=.45)
@model(0)
def grain(m): tuft(m, 'grain', 3, .8, random.Random(2), h=.6)
@model(0)
def fern(m):
    r = random.Random(3)
    for i in range(7):
        a = i * .9; d = V((math.cos(a), math.sin(a), .5)).normalized()
        m.card(M('leaf'), d * .5 + V((0, 0, .1)), V((-d.y, d.x, 0)).normalized() * .4, d * .55, LEAF['fern'], (0, 0, -.5), .5, 1)
@model(0)
def scrub(m): tuft(m, 'twig', 3, .8, random.Random(4), h=.7)
@model(0)
def bush(m): canopy(m, (0, 0, .7), .9, 14, 'oak', random.Random(5), .8)


@model()
def rock1(m): scan(m, 'rock_moss_set_01', 0, size=3.6, tris=1200, s=(1, 1, 1.15))
@model()
def rock2(m): scan(m, 'boulder_01', size=3.4, tris=1600, s=(1, 1, 1.2)); scan(m, 'rock_moss_set_01', 2, 1.7, .6, 0, 1.5, 500, 40)
@model()
def rock3(m): scan(m, 'rock_moss_set_01', 4, size=5.5, tris=1200, s=(1, 1, .9))
@model()
def rock4(m): scan(m, 'namaqualand_boulder_04', size=3.6, tris=1600)
@model()
def stones(m):
    r = random.Random(4)
    for i in range(7): scan(m, 'rock_moss_set_01', i % 6, r.uniform(-2.5, 2.5), r.uniform(-2.5, 2.5), 0, r.uniform(.3, .9), 120, r.uniform(0, 360), sink=.25)
@model()
def basalt1(m): scan(m, 'namaqualand_boulder_04', size=3.8, tris=1600, rz=120, tint='#5c5c60', s=(1, 1, 1.1))
def ice_mass(m, x, y, z, w, d, h, seed=0, rz=0, lean=(0, 0), top=.55, sub=4, mat=None, rough=.22, cuts=9, strata=.05, mat2=None):
    """A fractured block of glacier ice: sheared faces, eroded edges, faint bedding."""
    r = random.Random(seed); o = V((seed * 5.3, seed * 2.9, seed * 1.3))
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    planes = [(V((math.cos(a), math.sin(a), r.uniform(-.1, .3))).normalized(), r.uniform(.6, .8)) for a in [i * 6.283 / cuts + r.uniform(-.3, .3) for i in range(cuts)]]
    planes.append((V((r.uniform(-.35, .35), r.uniform(-.35, .35), 1)).normalized(), r.uniform(.55, .75)))
    for v in bm.verts:
        p = v.co.copy()
        # start from something boxier than a ball
        p = p / (max(abs(p.x), abs(p.y), abs(p.z)) * .6 + .4)
        for n, dd in planes:
            e = p.dot(n) - dd
            if e > 0: p -= n * e
        q = p * 1.6 + o
        ridge = 1 - abs(noise.noise(V((q.x * 1.8, q.y * 1.8, q.z * .5)))) * 2
        n1 = noise.fractal(q, .9, 2.1, 4)
        p = p * (1 + rough * n1 + rough * .35 * ridge)
        u = (p.z + 1) / 2
        k = 1 + (top - 1) * max(0, u) ** 1.3 + strata * math.sin(u * 23 + n1 * 4)
        zz = max(p.z, -.85)
        v.co = V((p.x * w * k + lean[0] * u * h, p.y * d * k + lean[1] * u * h, (zz + .7) / 1.5 * h))
    with m.at(x, y, z, rz): m.add(bm, mat or ICE, True, sharp=55)


def snowcap(m, x, y, z, r, s=(1.3, 1, .35), seed=0, sub=2):
    m.ball(SNOW, x, y, z, r, s, sub, jit=.18, seed=seed, freq=1.2, flat=-r * s[2] * .3)


@model(.6)
def crag(m): nunatak(m, 1)
@model(.6)
def crag2(m): nunatak(m, 7, 1.7, 70)


def nunatak(m, seed, sx=1.3, H=100):
    """The drowned summit of a mountain: sharp aretes, couloirs, a skirt of drifted snow."""
    o = V((seed * 3.3, seed * 1.1, .4)); r = random.Random(seed)
    peaks = [(0, 0, 1, 1)] + [(r.uniform(-45, 45) * sx, r.uniform(-25, 25), r.uniform(.45, .8), r.uniform(.5, .8)) for _ in range(3)]
    S = 110
    def hgt(px, py):
        best = 0
        for cx, cy, k, w in peaks:
            dx, dy = (px - cx) / (70 * sx * w), (py - cy) / (55 * w)
            a = math.atan2(dy, dx); dist = math.hypot(dx, dy)
            sp = 1 + .28 * noise.noise(V((math.cos(a) * 1.6, math.sin(a) * 1.6, cx)) + o)
            best = max(best, k * max(0, 1 - dist / sp) ** 1.25)
        q = V((px / 45, py / 45, 0)) + o
        rid = noise.ridged_multi_fractal(q, .9, 2.1, 5, 1.0, 2.0) * .5
        return best * H * (.72 + .4 * rid) + (best > 0) * 6 * rid * min(1, best * 6)
    def f(u, v):
        px, py = (u - .5) * 2 * S * sx, (v - .5) * 2 * S * .8
        return (px, py, hgt(px, py) - 8)
    m.sheet(M('peak'), f, 96, 64, two=False, uvr=(0, 0, 1, 1))


@model()
def spire(m): scan(m, 'namaqualand_boulder_04', size=16, tris=1800, s=(1, 1, 2.6), tint='#707478')


@model(.4)
def drift(m):
    """A wind-laid drift: long windward slope, short lee."""
    def f(u, v):
        a = u * 6.283; rr = 1 - v
        x, y = math.cos(a) * rr * 3, math.sin(a) * rr * 6
        t = (y + 6) / 12
        prof = math.sin(min(1, t / .75) * 1.5708) ** 1.5 if t < .75 else math.cos((t - .75) / .25 * 1.5708)
        return (x, y, -.25 + 1.25 * prof * max(0, 1 - rr * rr) ** .8 + .08 * noise.noise(V((x * .5, y * .3, 1))))
    m.sheet(SNOW, f, 28, 10, two=False, uvr=(0, 0, 3, 3))
@model(.3)
def sastruga(m):
    """Wind-carved ridges of hard snow, undercut on the windward end."""
    r = random.Random(2)
    for i in range(5):
        L = r.uniform(2.5, 5); w = r.uniform(.35, .7); h = r.uniform(.25, .55)
        def f(u, v, L=L, w=w, h=h, i=i):
            t = v; a = (u - .5) * math.pi
            prof = math.sin(min(1, t / .8) * 1.5708) ** 1.3 if t < .8 else max(0, 1 - ((t - .8) / .2) ** 1.5)
            ww = w * (.25 + .75 * prof) + .02
            hook = .25 * prof * math.cos(a) * (1 if t > .7 else 0)
            return (math.sin(a) * ww + .15 * math.sin(t * 4 + i), (t - .5) * L + hook, -.12 + (h + .12) * prof * math.cos(a) ** .7)
        with m.at(r.uniform(-2.2, 2.2), r.uniform(-2.5, 2.5), 0, r.uniform(-10, 10)):
            m.sheet(SNOW, f, 8, 12, two=False, uvr=(0, 0, 1, 1))


@model()
def log(m): m.tube(BARK, [(-2.5, 0, .3), (0, .1, .35), (2.5, 0, .28)], [.38, .34, .28], 10, jit=.08)
@model()
def stump(m): m.cyl(BARK, 0, 0, -.2, .45, .75, .32, 10); m.cyl(RAW, 0, 0, .55, .3, .01, n=10)
@model()
def cairn(m):
    for i in range(6): scan(m, 'rock_moss_set_01', i, 0, 0, i * .27, 1.4 - i * .18, 160, i * 77, (1, 1, .8), sink=.1)
@model(0)
def farPine(m):
    """Cheap distant dark conifer."""
    for i in range(3):
        a = i * 1.047; d = V((math.cos(a), math.sin(a), 0))
        for j in range(5):
            z = 3 + j * 2.8; w = 3.0 - j * .55
            for s in (-1, 1): m.card(M('leaf', '#c0c8c0'), V((0, 0, z)) + d * s * w * .5, d * s * w * .6, V((0, 0, 2.2)), LEAF['spruce'], (0, 0, z - 2), .6, .9)
    m.cyl(BARK, 0, 0, -1, .35, 6, .3, 5, cap=False)
@model(.5)
def fir2(m): conifer(m, 5, 11, 'fir', 3.0, 2.0, .4, .6, 6, -.2, '#e8f0e0')
@model()
def redrock1(m): scan(m, 'namaqualand_boulder_04', size=3.6, tris=1400, tint='#ff9a70')
@model()
def redrock2(m): scan(m, 'boulder_01', size=3.6, tris=1400, s=(1, 1, 1.3), tint='#ff8a60')
@model()
def mesa(m):
    """A butte of red Martian rock."""
    ice_mass(m, 0, 0, -6, 40, 30, 70, 11, 0, (0, 0), .8, 5, M('cliff', '#ff9a78', 3), .25, 8, .06)
    ice_mass(m, 38, 10, -6, 22, 20, 40, 12, 30, (0, 0), .7, 4, M('cliff', '#ff9a78', 3), .25, 7, .06)
@model()
def outcrop(m):
    ice_mass(m, 0, 0, -1, 5, 3.5, 7, 21, 0, (.1, 0), .6, 4, M('rock', '#d0c0b0'), .25, 7, .05)
    ice_mass(m, 4.5, 1, -1, 3, 2.5, 4, 22, 40, (0, 0), .6, 3, M('rock', '#d0c0b0'), .25, 6, .05)
@model(0)
def flowers(m):
    r = random.Random(9)
    tuft(m, 'grass', 3, .5, r, h=.35)
    for i in range(9):
        x, y, z = r.uniform(-.45, .45), r.uniform(-.45, .45), r.uniform(.3, .6)
        m.ball(plain(r.choice(['#e8d040', '#f0f0f0', '#a070d0', '#e86a40'])), x, y, z, .045, (1, 1, .5), 1)
@model(0)
def haemanthus(m):
    """The blood blossom: a brush of red stamens over broad leaves."""
    r = random.Random(3)
    for i in range(5):
        x, y = r.uniform(-.3, .3), r.uniform(-.3, .3); h = r.uniform(.3, .5)
        m.rod(plain('#3a5a20'), (x, y, 0), (x, y, h), .012, n=4)
        m.ball(plain('#c01810'), x, y, h + .04, .07, (1, 1, .8), 1)
        for k in range(10):
            a = k * .63; m.spike(plain('#ff3020'), (x, y, h + .04), (x + math.cos(a) * .1, y + math.sin(a) * .1, h + .12 + (k % 2) * .04), .012, 3)
        for k in range(3):
            a = k * 2.1 + i; m.spike(plain('#2e4a1a'), (x, y, .02), (x + math.cos(a) * .22, y + math.sin(a) * .22, .12), .05, 4, .2)
@model(0)
def reeds(m): tuft(m, 'grass', 4, .7, random.Random(6), '#c0b080', 1.0)
