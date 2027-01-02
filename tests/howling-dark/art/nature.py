# Trees, undergrowth and rock, after tests/hyperion/art/nature.py.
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
def deadtree(m):
    r = random.Random(9); grow(m, r, (0, 0, -.3), (0, 0, 1), 5, .35, 3, [], .8, 3, M('bark', '#908880'), up=.3)

@model(.6)
def charred(m):
    r = random.Random(19); grow(m, r, (0, 0, -.3), (0, 0, 1), 6, .4, 2, [], .6, 4, M('bark', '#403830'), up=.5)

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

@model(.8)
def log(m): m.tube(BARK, [(-3, 0, .35), (0, .1, .4), (3, 0, .3)], [.45, .4, .3], 10, jit=.1)

@model(.6)
def greattree(m):
    """The ancient tree at the heart of Kharn's garden."""
    r = random.Random(21); tips = []
    m.lathe(BARK, [(3.2, -.5), (2.0, .6), (1.5, 2), (1.3, 5), (1.2, 8), (.6, 11), (0, 12)], n=18, jit=.25, seed=4)
    for i in range(9):
        a = i * .7 + r.uniform(-.2, .2); c, s = math.cos(a), math.sin(a)
        m.tube(BARK, curve([(c * 1, s * 1, 2.5), (c * 2.2, s * 2.2, .6), (c * 4, s * 4 + .5, .1), (c * 6.5, s * 6.5, -.4)], 4), taper(13, .7, .1), 8, cap=False)
    for i in range(7):
        a = i * .9
        grow(m, r, (0, 0, 7 + i * .5), (math.cos(a), math.sin(a), .8), 11, .75, 2, tips, .8, 3, BARK, up=.1, n=9)
    for t in tips: canopy(m, t, 4, 12, 'oak', r, 2.6, .6)
