# Trees and crops the borrowed kit lacks.
from reg import *


@model(0)
def farOak(m):
    r = random.Random(1)
    m.cyl(BARK, 0, 0, -1, .5, 6, .3, 5, cap=False)
    m.ball(plain('#2e3a1a'), 0, 0, 8, 3.2, (1.2, 1.2, .9), 1)
    canopy(m, (0, 0, 8), 4.5, 14, 'oak', r, 3.2, .7)


@model(0)
def farFir(m):
    r = random.Random(2)
    m.cyl(BARK, 0, 0, -1, .4, 5, .3, 5, cap=False)
    m.cyl(plain('#1e2e1a'), 0, 0, 3, 2.6, 13, 0, 6, smooth=False, cap=False)
    for k in range(3):
        a = k * 1.047; m.card(M('leaf'), (0, 0, 9), V((math.cos(a), math.sin(a), 0)) * 4.5, V((0, 0, 7)), LEAF['pine'], (0, 0, 6))


@model()
def gormtree(m):
    """A Tertius gormtree: a pale twisting trunk under a broad crown."""
    r = random.Random(5); B = M('bark', '#e0d0c0')
    pts = curve([(0, 0, -1), (.6, 0, 4), (-.4, .5, 9), (.3, 0, 14)], 5)
    m.tube(B, pts, taper(len(pts), 1.1, .45), 12, jit=.1)
    for k in range(5):
        a = k * 1.256; m.tube(B, [(math.cos(a) * 2.2, math.sin(a) * 2.2, -.5), (math.cos(a), math.sin(a), 1), (0, 0, 3)], [.3, .5, .5], 7)
    tips = []
    for k in range(6):
        a = k * 1.047 + r.random() * .5
        grow(m, r, pts[-1 - (k % 3) * 2], (math.cos(a), math.sin(a), .6), 6, .4, 2, tips, .7, 3, B)
    for t in tips: canopy(m, t, 2.6, 5, 'broad', r, 2.2, .5, '#d8f0c0')
    canopy(m, (0, 0, 19), 6, 30, 'oak', r, 3, .4, '#e0f0b0')


def stalk(m, r, x, y, H, n=6):
    """One corn plant: a stem, arching blades and a tassel."""
    G = M('frond', r.choice(['#5a7a2a', '#4e6e26', '#66802e']))
    m.tube(G, [(x, y, -.05), (x + .02, y, H * .5), (x, y + .02, H)], [.03, .025, .012], 3, cap=False)
    for k in range(n):
        a = k * 2.6 + r.uniform(-.4, .4); z = H * (.25 + .65 * k / n); L = r.uniform(.6, .9) * (1.1 - k / n * .4)
        d = V((math.cos(a), math.sin(a), 0)); s = V((-d.y, d.x, 0)); o = V((x, y, z))
        def f(u, v, d=d, s=s, o=o, L=L):
            w = .1 * math.sin(min(1, v * 1.1 + .08) * 3.14) * (u * 2 - 1)
            return o + d * (v * L) + s * w + V((0, 0, L * (.9 * v - 1.0 * v * v)))
        m.sheet(G, f, 1, 2, shade=lambda u, v: .6 + .5 * v)
    m.tube(M('frond', '#c8b070'), [(x, y + .02, H - .05), (x, y + .02, H + .3)], [.04, .005], 3, cap=False)
    if r.random() < .6: m.tube(M('frond', '#a8b060'), [(x, y, H * .45), (x + .1, y, H * .45 + .22)], [.045, .01], 4, cap=False)


@model(0)
def cornfield(m):
    r = random.Random(3)
    for i in range(10):
        for j in range(18): stalk(m, r, -4.5 + i * 1.0 + r.uniform(-.08, .08), -5.4 + j * .63 + r.uniform(-.1, .1), r.uniform(1.8, 2.3), 6)


@model()
def island(m):
    """A low green island for the flying circuit."""
    r = random.Random(4)
    m.ball(M('sand'), 0, 0, -6, 120, (1.4, 1, .12), 4, jit=.15, seed=2)
    m.ball(M('turf', '#90a870'), 0, 0, -4, 100, (1.4, 1, .22), 4, jit=.2, seed=3)
    for i in range(40):
        a = r.uniform(0, 6.28); d = r.uniform(0, 70); x, y = math.cos(a) * d * 1.3, math.sin(a) * d
        z = -4 + 22 * math.sqrt(max(0, 1 - (d / 100) ** 2))
        m.cyl(plain('#2a3a20'), x, y, z - 3, 5, 14, 0, 6, smooth=False, cap=False)


def cragrock(m, mat, x, y, z, r, s, seed, sub=4, rz=0):
    """A weathered boulder: broad fracture planes, ledges along the bedding and a chipped outline."""
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    o = V((seed * 13.1, seed * 7.7, seed * 3.1)); rnd = random.Random(seed)
    cuts = [(V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-.2, 1))).normalized(), rnd.uniform(.62, .88)) for _ in range(9)]
    bed = V((rnd.uniform(-.3, .3), rnd.uniform(-.3, .3), 1)).normalized()
    for v in bm.verts:
        d = v.co.normalized(); p = d * (1 + .22 * noise.fractal(d * 1.1 + o, .8, 2.1, 4))
        for n, c in cuts:
            e = p.dot(n) - c
            if e > 0: p -= n * e * .85
        t = p.dot(bed) * 5 + noise.noise(d * 2 + o) * .8
        p *= 1 + .035 * (t - math.floor(t) - .5)
        p += d * .05 * (abs(noise.noise(d * 4 + o)) - .2) + d * .015 * noise.noise(d * 11 + o)
        v.co = V((p.x * s[0] * r, p.y * s[1] * r, max(p.z, -.35) * s[2] * r))
    with m.at(x, y, z, rz): m.add(bm, mat, True, sharp=55)


@model()
def rock1(m): cragrock(m, M('stone', '#d8d0c8', .6), 0, 0, .5, 1.9, (1.1, .9, .8), 11)
@model()
def rock2(m):
    cragrock(m, M('stone', '#c8c0b8', .6), 0, 0, .6, 1.8, (.9, .8, 1.15), 12); cragrock(m, M('stone', '#c8c0b8', .6), 1.3, .5, .2, .9, (1, 1, .8), 13, 3)
@model()
def rock3(m): cragrock(m, M('rock', '#e0d8d0', .7), 0, 0, .3, 2.6, (1.2, 1, .5), 14)
@model()
def rock4(m):
    cragrock(m, M('stone', '#e0d0c0', .6), -.5, 0, .5, 1.6, (1, 1, .9), 15); cragrock(m, M('stone', '#d0c0b0', .6), 1.0, -.4, .3, 1.2, (1, .9, 1), 16, 3, 40)
@model()
def stones(m):
    r = random.Random(17)
    for i in range(9):
        a, d = r.uniform(0, 6.28), r.uniform(0, 1.6); k = r.uniform(.12, .4)
        cragrock(m, M('stone', '#d0c8c0', .3), math.cos(a) * d, math.sin(a) * d, k * .2, k, (1.2, 1, .7), 20 + i, 2, r.uniform(0, 360))
