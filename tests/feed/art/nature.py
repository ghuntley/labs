# Trees, shrubs and rock.
from reg import *
from scans import scan


def conifer(m, seed, H, spread, base=2.0, R=.4, step=.6, k=6, droop=-.3, tint='#ffffff'):
    r = random.Random(seed)
    m.tube(BARK, [(0, 0, -.6), (0, 0, .6), (.08, 0, H * .4), (0, .08, H * .7), (0, 0, H)], [R * 1.5, R, R * .75, R * .45, .03], 8, cap=False)
    z = base
    while z < H - .3:
        u = (z - base) / (H - base); L = spread * (1 - u) ** .9 * min(1, .6 + u * 4) + .5; n = k if u < .6 else max(4, k - 2)
        for i in range(n):
            a = i * 6.283 / n + z * 1.7 + r.uniform(-.25, .25); d = V((math.cos(a), math.sin(a), droop + u * .55)).normalized()
            side = V((-d.y, d.x, (.8 if i % 2 else -.8) * r.uniform(.3, 1))).normalized()
            l = L * r.uniform(.8, 1.15)
            m.card(M('leaf', tint), V((0, 0, z)) + d * l * .55, d * l * .62, side * l * .7, LEAF['pine'], (0, 0, z - 1), .55, .8 + .2 * u)
        z += step * r.uniform(.8, 1.2)


@model(.5)
def pine(m): conifer(m, 2, 14, 3.2, 2.4, .45)
@model(.5)
def pine2(m): conifer(m, 7, 10, 2.6, 1.4, .35, .55, 6, -.4, '#e0f0d8')
@model(0)
def farPine(m):
    for i in range(3):
        a = i * 1.047; d = V((math.cos(a), math.sin(a), 0))
        for j in range(4):
            z = 3 + j * 3.0; w = 3.4 - j * .8
            for s in (-1, 1): m.card(M('leaf'), V((0, 0, z)) + d * s * w * .5, d * s * w * .6, V((0, 0, 2.3)), LEAF['pine'], (0, 0, z - 2), .6, .9)
    m.cyl(BARK, 0, 0, -1, .4, 6, .3, 5, cap=False)


def broadleaf(m, seed, H=7, kind='oak', spread=.75, R=.3, leaf=1.3, n=10, tint='#ffffff', bark=BARK):
    r = random.Random(seed); tips = []
    grow(m, r, (0, 0, -.4), (.05, 0, 1), H * .45, R, 2, tips, spread, 3, bark, .3, 8)
    for t in tips: canopy(m, t, leaf * 1.3, n, kind, r, leaf, .7, tint)


@model(.5)
def oak(m): broadleaf(m, 3)
@model(.5)
def oak2(m): broadleaf(m, 11, 6, 'oak', .9, .26, 1.2, 10, '#f0ffd0')
@model(.5)
def maple(m): broadleaf(m, 5, 7, 'maple', .7, .28, 1.3, 10)
@model(0)
def farTree(m):
    r = random.Random(2); m.cyl(BARK, 0, 0, -1, .35, 5, .25, 5, cap=False); canopy(m, (0, 0, 5.5), 2.6, 12, 'oak', r, 2.6)
@model(.5)
def bare(m):
    r = random.Random(6); tips = []
    grow(m, r, (0, 0, -.4), (.15, 0, 1), 3.4, .3, 2, tips, .8, 3, M('bark', '#807870'), .3, 7)
    for t in tips:
        for j in range(3):
            a = r.uniform(0, 6.28); d = V((math.cos(a), math.sin(a), 0))
            m.card(M('leaf'), t + V((0, 0, .6)), d * 1.3, V((0, 0, 1.3)), LEAF['twig'], (0, 0, 3), .8, 1)


def palm_tree(m, x=0, y=0, z=0, H=6, seed=1, s=1):
    r = random.Random(seed)
    with m.at(x, y, z, r.uniform(0, 360), s=s):
        pts = [V((.12 * H * (i / 8) ** 2, 0, H * i / 8)) for i in range(9)]
        m.tube(M('bark', '#c8b8a0'), pts, taper(9, .24, .14), 8, cap=False)
        top = pts[-1]
        for i in range(11):
            a = i * 2.4; up = .7 - (i / 11) * 1.0
            d = V((math.cos(a), math.sin(a), up)).normalized(); side = V((-math.sin(a), math.cos(a), 0))
            L = 1.5
            m.card(M('leaf'), top + d * L, side * .8, d * L, LEAF['palm'], top - V((0, 0, 1)), .6, 1, bend=.35)


@model(.5)
def palm(m): palm_tree(m)


def tuft(m, kind, n, s, r, tint='#ffffff', h=None):
    h = h or s
    for i in range(n):
        a = i * math.pi / n + r.uniform(0, .5)
        m.card(M('leaf', tint), (0, 0, h * .95), (math.cos(a) * s, math.sin(a) * s, 0), (0, 0, h), LEAF[kind], None, .5, 1)


@model(0)
def tuftGrass(m): tuft(m, 'grass', 3, .6, random.Random(1), h=.45)
@model(0)
def flowers(m): tuft(m, 'bloom', 4, .6, random.Random(2), h=.4)
@model(0)
def scrub(m): tuft(m, 'twig', 3, .8, random.Random(4), h=.7)
@model(0)
def bush(m): canopy(m, (0, 0, .6), .8, 16, 'hedge', random.Random(5), .7)
@model(.5)
def hedge(m):
    r = random.Random(8); m.box(plain('#1c3010'), 0, 0, 0, 3.8, .7, 1.1, .2)
    for i in range(46):
        p = V((r.uniform(-2, 2), r.uniform(-.5, .5), r.uniform(.2, 1.25))); a = r.uniform(0, 6.28)
        m.card(M('leaf'), p, V((math.cos(a), math.sin(a), 0)) * .5, V((0, 0, .5)), LEAF['hedge'], (p.x * .8, 0, .3), .6, 1)


@model()
def moonRock(m): scan(m, 'moon_rock_01', size=4, tris=1200)
@model()
def moonRock2(m): scan(m, 'moon_rock_01', size=5, tris=1200, rz=130, s=(1.3, 1, .7))
@model()
def rock1(m): scan(m, 'rock_moss_set_01', 0, size=3.6, tris=1000)
@model()
def rock2(m): scan(m, 'namaqualand_boulder_04', size=3.6, tris=1200)
@model()
def stones(m):
    r = random.Random(4)
    for i in range(6): scan(m, 'rock_moss_set_01', i % 6, r.uniform(-2.5, 2.5), r.uniform(-2.5, 2.5), 0, r.uniform(.3, .9), 100, r.uniform(0, 360), sink=.25)
