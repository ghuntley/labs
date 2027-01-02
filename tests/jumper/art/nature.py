# Trees, desert plants and rock.
from reg import *


def broadleaf(m, seed, H=9, kind='broad', spread=.7, R=.35, leaf=1.4, n=12, tint='#ffffff', bark=BARK, trunk=.45):
    r = random.Random(seed); tips = []
    m.cyl(bark, 0, 0, -.3, R * 1.5, .9, R * .95, 9, cap=False)
    grow(m, r, (0, 0, -.4), (.1, 0, 1), H * trunk, R, 2, tips, spread, 3, bark, .3, 8)
    for t in tips: canopy(m, t, leaf * 1.25, n, kind, r, leaf, .7, tint)


@model(.5)
def oakTree(m): broadleaf(m, 3, 11, 'broad', .95, .5, 1.7, 14, trunk=.4)
@model(.5)
def elm(m): broadleaf(m, 8, 13, 'broad', .6, .42, 1.6, 13, '#e8f0d0', trunk=.55)
@model(.5)
def tree2(m): broadleaf(m, 12, 8, 'small', .8, .28, 1.3, 13)
@model(.5)
def autumn(m): broadleaf(m, 5, 9, 'broad', .8, .32, 1.4, 13, '#ff9a50')


@model(0)
def farTree(m):
    r = random.Random(1); m.cyl(BARK, 0, 0, -1, .35, 6, .25, 5, cap=False)
    canopy(m, (0, 0, 7), 3.2, 12, 'broad', r, 3.0, .8)


@model(.5)
def bareTree(m):
    r = random.Random(6); tips = []
    grow(m, r, (0, 0, -.4), (.15, 0, 1), 3.8, .32, 2, tips, .8, 3, M('bark', '#807870'), .3, 7)
    for t in tips:
        for j in range(3):
            a = r.uniform(0, 6.28); d = V((math.cos(a), math.sin(a), 0))
            m.card(M('leaf'), t + V((0, 0, .6)), d * 1.3, V((0, 0, 1.3)), LEAF['twig'], (0, 0, 3), .8, 1)


@model(.5)
def pine(m):
    r = random.Random(7); H = 14
    m.tube(BARK, [(0, 0, -.6), (0, 0, .6), (.08, 0, H * .4), (0, .08, H * .7), (0, 0, H)], [.6, .4, .3, .18, .03], 8, cap=False)
    z = 2.5
    while z < H - .3:
        u = (z - 2.5) / (H - 2.5); L = 2.8 * (1 - u) ** .9 + .5
        for i in range(6):
            a = i * 1.047 + z * 1.7 + r.uniform(-.25, .25); d = V((math.cos(a), math.sin(a), -.35 + u * .55)).normalized()
            side = V((-d.y, d.x, (.8 if i % 2 else -.8) * r.uniform(.3, 1))).normalized(); l = L * r.uniform(.8, 1.15)
            m.card(M('leaf'), V((0, 0, z)) + d * l * .55, d * l * .62, side * l * .7, LEAF['pine'], (0, 0, z - 1), .55, .8 + .2 * u)
        z += .6 * r.uniform(.8, 1.2)


def palmTree(m, seed, H, lean):
    r = random.Random(seed)
    pts = [V((lean * (i / 8) ** 1.6, 0, H * i / 8 - .3)) for i in range(9)]
    m.tube(M('palm'), pts, [.34, .24, .21, .2, .19, .18, .17, .17, .2], 9, cap=False)
    top = pts[-1]
    for i in range(13):
        a = i * 2.4; d = V((math.cos(a), math.sin(a), 0)); side = V((-d.y, d.x, 0))
        up = r.uniform(-.1, 1.0); L = r.uniform(2.6, 3.4)
        u0, v0, u1, v1 = LEAF['palm']
        def f(u, v, d=d, side=side, up=up, L=L):
            p = top + d * L * v * (1 - up * .3) + V((0, 0, L * (up * v - .75 * v * v)))
            w = (u - .5) * 1.7
            return p + side * w + V((0, 0, -abs(w) * .45))
        m.sheet(M('leaf'), f, 2, 5, two=False, uvr=(u0, v0, u1, v1), shade=lambda u, v: .6 + .4 * v)
    for i in range(4): m.ball(plain('#5a4a28'), top.x + math.cos(i * 1.6) * .25, top.y + math.sin(i * 1.6) * .25, top.z - .3, .13, sub=1)


@model(.3)
def palm(m): palmTree(m, 1, 8, 1.6)
@model(.3)
def palm2(m): palmTree(m, 2, 6, -.8)


@model(.5)
def mesquite(m):
    r = random.Random(4); tips = []
    for i in range(3):
        a = i * 2.1
        grow(m, r, (0, 0, -.2), (math.cos(a) * .6, math.sin(a) * .6, 1), 1.8, .13, 1, tips, .9, 3, M('bark', '#6a5a50'), .1, 6)
    for t in tips: canopy(m, t, .9, 7, 'small', r, .8, .5, '#d8d8b0')


def tuft(m, kind, n, s, r, tint='#ffffff', h=None):
    h = h or s
    for i in range(n):
        a = i * math.pi / n + r.uniform(0, .5)
        m.card(M('leaf', tint), (0, 0, h * .95), (math.cos(a) * s, math.sin(a) * s, 0), (0, 0, h), LEAF[kind], None, .5, 1)


def fronds(m, z, n, L, kind='fern', r=None, lift=.5, w=.4):
    r = r or random.Random(3)
    for i in range(n):
        a = i * 2.4; d = V((math.cos(a), math.sin(a), lift * r.uniform(.6, 1.6))).normalized()
        m.card(M('leaf'), V((0, 0, z)) + d * L * .9, V((-d.y, d.x, 0)).normalized() * w, d * L, LEAF[kind], (0, 0, z - .6), .5, 1, bend=.08)


@model(0)
def tuftGrass(m): tuft(m, 'grass', 3, .6, random.Random(1), h=.4)
@model(0)
def dryGrass(m): tuft(m, 'grass', 3, .5, random.Random(2), '#ffd890', h=.35)
@model(0)
def reeds(m): tuft(m, 'grass', 4, .7, random.Random(3), h=.8)
@model(0)
def fern(m): fronds(m, .05, 9, .5)
@model(0)
def scrub(m): tuft(m, 'twig', 3, .8, random.Random(4), h=.7)
@model(0)
def bush(m): canopy(m, (0, 0, .7), .9, 16, 'broad', random.Random(5), .8)
@model(0)
def sage(m): canopy(m, (0, 0, .45), .6, 10, 'small', random.Random(6), .55, .7, '#d0c8a0')
@model(0)
def blooms(m): canopy(m, (0, 0, .5), .7, 12, 'bloom', random.Random(7), .6, .6, '#ffb0c0')
@model(0)
def hedge(m):
    r = random.Random(8)
    for i in range(6): canopy(m, (-2.5 + i, 0, .7), .6, 7, 'small', r, .65, .9, '#c8d8b8')


@model(.5)
def agave(m):
    r = random.Random(3)
    for i in range(22):
        a = i * 2.4; k = i / 22; d = V((math.cos(a), math.sin(a), .3 + k * 2.2)).normalized(); L = .9 - k * .3
        m.spike(plain('#6a8070') if i % 2 else plain('#5c7468'), (0, 0, .05), d * L, .11, 4, .35, bend=(0, 0, .15), smooth=True)


@model(.6)
def cactus(m):
    """Prickly pear."""
    r = random.Random(5); g = plain('#5e7a48')
    def pad(p, d, depth):
        d = d.normalized(); c = p + d * .2
        ang = math.degrees(math.atan2(d.y, d.x)); tilt = math.degrees(math.acos(max(-1, min(1, d.z))))
        m.ball(g, c.x, c.y, c.z, .22, (1, .22, 1.15), 2, rz=ang, ry=tilt)
        if depth:
            for s in (-1, 1):
                if r.random() < .8: pad(p + d * .36, d + V((s * .7, r.uniform(-.4, .4), .3)), depth - 1)
        elif r.random() < .6: m.ball(plain('#a02040'), *(p + d * .45), .04, sub=1)
    for i in range(4): pad(V((0, 0, 0)), V((math.cos(i * 1.7) * .7, math.sin(i * 1.7) * .5, 1)), 2)


@model(.5)
def yucca(m):
    r = random.Random(9)
    m.tube(M('bark', '#8a7a68'), [(0, 0, -.1), (.05, 0, .8), (0, .05, 1.5)], [.18, .14, .13], 7)
    for i in range(40):
        a = i * 2.4; d = V((math.cos(a), math.sin(a), r.uniform(-.5, 1.2))).normalized()
        m.spike(plain('#6e7c50') if d.z > 0 else plain('#8a7a58'), (0, .05, 1.5), V((0, .05, 1.5)) + d * .7, .035, 3, .4)


@model(.5)
def ocotillo(m):
    r = random.Random(10)
    for i in range(12):
        a = i * 2.4; s = r.uniform(.3, 1.1); H = r.uniform(2.2, 3.4)
        pts = [V((math.cos(a) * s * (k / 4) ** 1.3, math.sin(a) * s * (k / 4) ** 1.3, H * k / 4)) for k in range(5)]
        m.tube(plain('#5a5040'), pts, taper(5, .04, .012), 4, cap=False)
        m.spike(plain('#c03a20'), pts[-1], pts[-1] + V((0, 0, .2)), .04, 4)


@model()
def houseplant(m):
    m.lathe(plain('#a85a3a'), [(0, 0), (.14, 0), (.2, .32), (.22, .32), (.22, .38), (.19, .38), (.18, .34), (0, .34)], n=14)
    fronds(m, .34, 14, .42, 'fern', random.Random(2), .7, .3)


@model()
def ficus(m):
    r = random.Random(4); tips = []
    m.lathe(gloss('#d8d0c0'), [(0, 0), (.16, 0), (.24, .4), (.22, .4), (0, .36)], n=14)
    grow(m, r, (0, 0, .3), (0, 0, 1), .9, .03, 1, tips, .6, 3, BARK, .4, 5)
    for t in tips: canopy(m, t, .3, 8, 'broad', r, .28, .9)


@model()
def stones(m):
    r = random.Random(4)
    for i in range(8): m.rock(ROCK, r.uniform(-1.5, 1.5), r.uniform(-1, 1), 0, r.uniform(.12, .4), (1, .8, .6), i, 1)


@model()
def hoodoo(m):
    """A weathered pillar of layered rock."""
    prof = [(3.2, -1), (2.6, 1), (1.9, 3), (1.7, 5), (2.0, 6), (1.5, 7.5), (1.4, 9), (2.1, 9.6), (2.0, 10.4), (0, 10.8)]
    m.lathe(M('strata', '#e0c0a0'), prof, n=14, jit=.25, seed=3)


@model(.4, False)
def mesa(m):
    """A flat-topped desert mountain for the horizon."""
    r = random.Random(11); N = 40; rings = []
    base = [1 + .25 * math.sin(i * .47) + .12 * math.sin(i * 1.3 + 1) + r.uniform(-.04, .04) for i in range(N)]
    for k, (s, z) in enumerate([(1.5, -20), (1.25, 20), (1.08, 50), (1.0, 62), (.97, 95), (.95, 100), (.9, 104), (.86, 140), (.84, 150), (.5, 152), (.01, 153)]):
        rings.append([(math.cos(i / N * 6.283) * 260 * s * base[i] * (1 + r.uniform(-.02, .02)), math.sin(i / N * 6.283) * 160 * s * base[i], z + r.uniform(-2, 2)) for i in range(N)])
    m.loft(M('crag', '#e8c8b0'), rings, cap=False, sharp=50)


@model(.3, False)
def ridge(m):
    """A long ridge of hills."""
    from mathutils import noise
    def f(u, v):
        x = (u - .5) * 1600; y = (v - .5) * 500
        e = math.sin(u * math.pi) ** .6 * math.sin(v * math.pi)
        h = noise.ridged_multi_fractal(V((x / 400, y / 400, 3.3)), 1, 2.1, 5, 1, 2) if hasattr(noise, 'ridged_multi_fractal') else 1
        return (x, y, -30 + e * (90 + 110 * h))
    m.sheet(M('crag'), f, 80, 24, two=False)
