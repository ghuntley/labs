# Trees, undergrowth, boulders and drifting stone.
from reg import *
from scans import scan


def broadleaf(m, seed, H=9, kind='oak', spread=.7, R=.4, leaf=1.7, n=9, tint='#ffffff', sq=.7, bark=BARK):
    r = random.Random(seed); tips = []
    grow(m, r, (0, 0, -.3), (0, 0, 1), H * .55, R, 2, tips, spread, 4 if H > 8 else 3, bark, n=9)
    for i in range(5):
        a = i * 1.26; m.tube(bark, [(math.cos(a) * R * 2.2, math.sin(a) * R * 2.2, -.2), (math.cos(a) * R, math.sin(a) * R, .2), (0, 0, 1)], [R * .2, R * .4, R * .5], 5, cap=False)
    for t in tips: canopy(m, t, H * .2, n, kind, r, leaf, sq, tint)


@model(.6)
def oak(m): broadleaf(m, 3, 10, 'oak', .85, .55, 1.3, 16)
@model(.6)
def oak2(m): broadleaf(m, 14, 12, 'oak', .65, .5, 1.4, 14, sq=.8)
@model(.6)
def tree(m): broadleaf(m, 5, 5.5, 'small', .9, .25, 1.0, 12, sq=.6)
@model(.6)
def acacia(m):
    r = random.Random(4); tips = []
    grow(m, r, (0, 0, 0), (.1, 0, 1), 4, .3, 2, tips, 1.3, 3, up=.1)
    for t in tips: canopy(m, t + V((0, 0, .5)), 2.6, 10, 'small', r, 1.6, .18, '#e0d8a0', True)


@model(.6)
def jungle(m):
    r = random.Random(21); tips = []
    for i in range(6):
        d = pol(1, i * 1.05)
        m.tube(BARK, [d * 3.5 + V((0, 0, -.5)), d * 1.6 + V((0, 0, 1.5)), d * .6 + V((0, 0, 5))], [.3, .6, .7], 6, cap=False)
    grow(m, r, (0, 0, 0), (0, 0, 1), 13, 1.1, 2, tips, .9, 4, up=.15, n=10)
    for t in tips: canopy(m, t, 4.5, 13, 'oak', r, 2.4, .45)
    for i in range(12):
        t = r.choice(tips); L = r.uniform(5, 10); a = r.uniform(0, 3)
        m.card(M('leaf'), t - V((0, 0, L / 2)), pol(1.6, a), (0, 0, L / 2), LEAF['vine'], None, .5, .8)
        m.tube(M('bark', '#807060'), [t, t + V((.3, 0, -L / 2)), t + V((0, .3, -L * 1.3))], .05, 4, cap=False)


def fronds(m, top, r, n=13, L=3.8, kind='palm', w=2.4):
    u0, v0, u1, v1 = LEAF[kind]
    for i in range(n):
        a = i * 2.4; el = r.uniform(-.2, .9); d = pol(1, a); side = V((-d.y, d.x, 0)); l = L * r.uniform(.85, 1.1)
        f = lambda t: top + d * l * t + V((0, 0, l * (el * t - .9 * t * t)))
        for k in range(3):
            m.card(M('leaf'), f((k + .5) / 3), side * w, (f((k + 1) / 3) - f(k / 3)) / 2, (u0, v0 + (v1 - v0) * k / 3, u1, v0 + (v1 - v0) * (k + 1) / 3), top - V((0, 0, 2)), .7, 1)


@model(.4)
def palm(m):
    r = random.Random(6)
    pts = curve([(0, 0, -.3), (.4, 0, 3), (1.2, 0, 6), (1.6, 0, 8.5)], 4)
    m.tube(M('palm'), pts, taper(len(pts), .3, .2), 8)
    fronds(m, pts[-1], r)


@model(.3)
def treefern(m):
    r = random.Random(16)
    m.tube(M('bark', '#806850'), [(0, 0, -.2), (.1, 0, 1.5), (0, .1, 3)], [.2, .16, .18], 7)
    fronds(m, V((0, .1, 3)), r, 11, 2.6, 'fern', 1.5)


@model(.6)
def charred(m):
    r = random.Random(19); grow(m, r, (0, 0, -.3), (0, 0, 1), 6, .4, 2, [], .6, 4, M('bark', '#403830'), up=.5)


def tuft(m, kind, n, s, r, tint='#ffffff', h=None):
    for i in range(n):
        a = i * math.pi / n + r.uniform(-.2, .2); right = pol(1, a); hh = h or s
        m.card(M('leaf', tint), (0, 0, hh * .95), right * s, V((0, 0, hh)) + V((-right.y, right.x, 0)) * hh * .15, LEAF[kind], None, .5, 1)


@model(0)
def bush(m): canopy(m, (0, 0, .7), 1.0, 18, 'small', random.Random(1), .7, .7)
@model(0)
def fern(m):
    r = random.Random(2)
    for i in range(8):
        a = i * .785 + r.uniform(-.2, .2); d = V((math.cos(a), math.sin(a), 1.1 if i % 2 else .6)).normalized(); s = V((-d.y, d.x, .3)).normalized()
        m.card(M('leaf'), d * .7, s * 1.1, d * .75, LEAF['fern'], (0, 0, -.5), .5, 1)
@model(0)
def shrub(m): tuft(m, 'broad', 3, 1.1, random.Random(3))
@model(0)
def tufts(m): tuft(m, 'grass', 3, .7, random.Random(3), h=.6)
@model(0)
def drytuft(m): tuft(m, 'grass', 3, .7, random.Random(4), '#ffd890', .7)


@model(.5)
def flowers(m):
    r = random.Random(8)
    m.lathe(M('soil'), [(1.6, -.1), (1.5, .15), (0, .25)], n=14)
    ring(m, PALE, 1.6, .12, 20, 5, z=.1)
    canopy(m, (0, 0, .4), 1.2, 16, 'small', r, .5, .3)
    for i in range(40):
        p = pol(r.uniform(0, 1.3), r.uniform(0, 6.3), r.uniform(.55, .85))
        m.ball(plain(r.choice(['#e04060', '#f0c030', '#f08030', '#c060e0', '#f0f0f0'])), *p, .07, (1, 1, .6), 1)


@model(.5)
def vines(m):
    r = random.Random(12)
    for x in (-4, 0, 4): m.box(TIMBER, x, 0, 0, .1, .1, 1.8)
    for z in (.9, 1.5): m.rod(IRONM, (-4, 0, z), (4, 0, z), .01, n=3)
    for i in range(7):
        x = -3.6 + i * 1.2
        m.tube(BARK, [(x, 0, 0), (x + .05, 0, .5), (x, .03, 1)], [.05, .04, .03], 5)
        for k in range(4): canopy(m, (x + (k - 1.5) * .3, 0, 1.25), .35, 3, 'oak', r, .45, 1.1)
        for k in range(3): m.ball(gloss('#3a1840'), x + r.uniform(-.4, .4), r.choice((-.2, .2)), .95, .07, (1, 1, 1.6), 1)


@model(.8)
def log(m): m.tube(BARK, [(-3, 0, .35), (0, .1, .4), (3, 0, .3)], [.45, .4, .3], 10, jit=.1)


@model(1)
def mossrock(m): scan(m, 'rock_moss_set_01', 0, size=3)
@model(1)
def mossrock2(m): scan(m, 'rock_moss_set_01', 2, size=2.4)
@model(1)
def boulder(m): scan(m, 'boulder_01', size=3)
@model(1)
def redrock(m): scan(m, 'namaqualand_boulder_04', size=3)
@model(1)
def moonrock(m): scan(m, 'moon_rock_01', size=2.5, tris=900)
@model(1)
def moonrock2(m): scan(m, 'boulder_01', size=4, tint='#a0a0a0', tris=900)


def asteroid_mesh(m, seed, sub, s=(1.3, 1, .9), R=10):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    r = random.Random(seed); o = V((seed * 3.1, seed * 1.7, 0))
    craters = [(rv(r).normalized(), r.uniform(.08, .4) ** 1.3 + .04) for _ in range(46)]
    for v in bm.verts:
        d = v.co.normalized()
        h = 1 + .22 * noise.fractal(d * 1.1 + o, .9, 2.1, 5) + .03 * noise.fractal(d * 7 + o, .8, 2, 2)
        for c, cr in craters:
            q = (d - c).length / cr
            if q < 1.5: h += cr * (-.35 * (1 - q * q) if q < 1 else 0) + cr * .1 * math.exp(-((q - 1) / .18) ** 2)
        v.co = V((d.x * s[0], d.y * s[1], d.z * s[2])) * h * R
    m.add(bm, M('asteroid', '#b0a498'), True, sharp=180)


@model(1, False)
def asteroid(m): asteroid_mesh(m, 3, 6)
@model(.6, False)
def asteroid2(m): asteroid_mesh(m, 7, 4, (1, 1, 1.15))
@model(.5, False)
def debris(m): m.rock(M('asteroid', '#a09890'), 0, 0, 0, 2, (1.3, 1, .8), 31, 3, rough=.45)


@model(1.5)
def mesa(m):
    """A wind-cut stack of Swift's desert."""
    r = random.Random(4); prof = [(9, -2)]
    for i in range(12): prof.append((7.5 - i * .25 + (.8 if i % 4 == 0 else 0) + r.uniform(-.3, .3), i * 2.4))
    m.lathe(M('crag', '#e08060'), prof + [(3.5, 28), (0, 28.5)], n=18, jit=.45, seed=3, sharp=60)


@model(1, False)
def isle(m):
    """Orlando's flying island: turf above, torn rock below. Top is flat at z=0."""
    r = random.Random(5); R = 22
    edge = lambda a: R * (1 + .08 * math.sin(a * 3 + 1) + .05 * math.sin(a * 7))
    bm = bmesh.new(); N = 64; rings = []
    prof = [(0, 0), (.5, 0), (.9, 0), (1, -.15), (1.02, -1), (.95, -3), (.8, -7), (.6, -12), (.4, -17), (.2, -22), (.02, -27)]
    for k, (f, z) in enumerate(prof):
        rr = []
        for i in range(N):
            a = i / N * TAU; e = edge(a) * f
            j = 1 + (.25 * noise.fractal(V((math.cos(a) * 2, math.sin(a) * 2, z * .15)), .9, 2, 4) if k > 4 else 0)
            rr.append(bm.verts.new((math.cos(a) * e * j, math.sin(a) * e * j, z + (noise.noise(V((i * .3, k, 0))) * 1.5 if k > 4 else 0))))
        rings.append(rr)
    top = bmesh.new(); tv = [[top.verts.new(v.co) for v in rr] for rr in rings[:5]]
    for A, B in zip(tv, tv[1:]):
        for i in range(N): top.faces.new((A[i], B[i], B[(i + 1) % N], A[(i + 1) % N]))
    for A, B in zip(rings[4:], rings[5:]):
        for i in range(N): bm.faces.new((A[i], B[i], B[(i + 1) % N], A[(i + 1) % N]))
    bmesh.ops.remove_doubles(top, verts=top.verts, dist=1e-4)
    m.add(top, M('grass'), True, keep=True, sharp=180); m.add(bm, CRAG, True, keep=True, sharp=60)
    for i in range(14):
        a = r.uniform(0, TAU); p = pol(edge(a) * r.uniform(.5, .9), a, -3)
        m.tube(BARK, curve([p, p + V((0, 0, -4)), p + rv(r, 2) + V((0, 0, -9))], 3), taper(7, .3, .03), 5)
