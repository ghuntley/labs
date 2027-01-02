# Trees, rock and ice of Gethen.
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
def hemmen(m): conifer(m, 2, 15, 'hemmen', 3.6, 3.2, .6, .6, 7, -.25, bark=M('bark', '#a08880'))
@model(.5)
def hemmen2(m): conifer(m, 5, 11, 'hemmen', 3.2, 1.8, .45, .55, 6, -.2, '#f0d8d0', M('bark', '#a08880'))
@model(.5)
def vate(m): conifer(m, 7, 17, 'vate', 2.6, 2.5, .4, .55, 6, -.45, bark=M('bark', '#605850'))
@model(0)
def farTree(m):
    """Cheap distant conifer."""
    r = random.Random(1)
    for i in range(3):
        a = i * 1.047; d = V((math.cos(a), math.sin(a), 0))
        for j in range(4):
            z = 3 + j * 3.2; w = 3.6 - j * .8
            for s in (-1, 1): m.card(M('leaf', '#d0b0a8'), V((0, 0, z)) + d * s * w * .5, d * s * w * .6, V((0, 0, 2.4)), LEAF['hemmen'], (0, 0, z - 2), .6, .9)
    m.cyl(BARK, 0, 0, -1, .4, 6, .3, 5, cap=False)


@model(.5)
def thore(m):
    """Gnarled grey scrub conifer, ten or twelve feet high."""
    r = random.Random(4); tips = []
    for i in range(3):
        a = i * 2.1
        grow(m, r, (0, 0, -.2), (math.cos(a) * .5, math.sin(a) * .5, 1), 2.0, .16, 1, tips, .8, 3, M('bark', '#807870'), .1, 6)
    for t in tips:
        for j in range(5):
            a = r.uniform(0, 6.28); d = V((math.cos(a), math.sin(a), r.uniform(-.2, .5))).normalized()
            side = V((-d.y, d.x, r.uniform(-.8, .8))).normalized()
            m.card(M('leaf'), t + d * .4, d * .8, side * .8, LEAF['thore'], (0, 0, 1.2), .6, 1)


@model(.5)
def thore2(m): conifer(m, 9, 3.8, 'thore', 1.5, .5, .14, .32, 6, -.1, bark=M('bark', '#807870'))


def broadleaf(m, seed, H=8, kind='serem', spread=.7, R=.35, leaf=1.4, n=10, tint='#ffffff', bark=BARK):
    r = random.Random(seed); tips = []
    grow(m, r, (0, 0, -.4), (.1, 0, 1), H * .45, R, 2, tips, spread, 3, bark, .3, 8)
    c = sum(tips, V()) / len(tips)
    for t in tips: canopy(m, t, leaf * 1.3, n, kind, r, leaf, .7, tint)


@model(.5)
def serem(m): broadleaf(m, 3, 8, 'serem', .8, .35, 1.3, 12)
@model(.5)
def bare(m):
    r = random.Random(6); tips = []
    grow(m, r, (0, 0, -.4), (.15, 0, 1), 3.6, .32, 2, tips, .8, 3, M('bark', '#706860'), .3, 7)
    for t in tips:
        for j in range(3):
            a = r.uniform(0, 6.28); d = V((math.cos(a), math.sin(a), 0))
            m.card(M('leaf'), t + V((0, 0, .6)), d * 1.3, V((0, 0, 1.3)), LEAF['twig'], (0, 0, 3), .8, 1)
@model(.5)
def whiteTree(m): broadleaf(m, 12, 7, 'serem', .8, .3, 1.3, 12, bark=plain('#e8ecf2'))
@model(.5)
def greatHemmen(m): conifer(m, 21, 34, 'hemmen', 9, 5, 1.8, 1.1, 9, -.3, bark=M('bark', '#a08880', 2))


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
def bush(m): canopy(m, (0, 0, .7), .9, 14, 'serem', random.Random(5), .8)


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
@model()
def basalt2(m):
    """Columnar basalt, broken and leaning."""
    r = random.Random(3)
    for i in range(11):
        a = i * 2.4; d = 0 if i == 0 else .75 + .35 * (i > 6)
        h = max(1.2, 5.5 - d * 2.6 + r.uniform(-1, 1.2))
        with m.at(math.cos(a) * d, math.sin(a) * d, -.6, 0, r.uniform(-5, 5), r.uniform(-5, 5)):
            z = 0
            while z < h:
                seg = min(h - z, r.uniform(.8, 1.8))
                m.prism(BASALT, ngon(.46, 6, 15), seg - .02, r.uniform(-.02, .02), r.uniform(-.02, .02), z, .04, .97)
                z += seg
    for i in range(4): scan(m, 'rock_moss_set_01', i, math.cos(i * 1.7) * 2, math.sin(i * 1.7) * 2, 0, r.uniform(.8, 1.4), 200, i * 70, tint='#5c5c60')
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


def serac(m, seed, n=5, H=6):
    r = random.Random(seed)
    for i in range(n):
        w = r.uniform(1.8, 3.0); h = H * r.uniform(.45, .95)
        ice_mass(m, r.uniform(-2.4, 2.4) if i else 0, r.uniform(-1.2, 1.2), -.8, w, w * r.uniform(.5, .8), h, seed * 31 + i, r.uniform(0, 180), (r.uniform(-.12, .12), r.uniform(-.1, .1)), r.uniform(.6, .95), 3, rough=.16, cuts=6)
    for i in range(4): snowcap(m, r.uniform(-4, 4), r.uniform(-2.5, 2.5), -.2, 2.4, (1.4, 1, .35), seed + i)


@model()
def serac1(m): serac(m, 1)
@model()
def serac2(m): serac(m, 2, 4, 10)
@model()
def ridge(m):
    """Pressure ridge of tilted slabs."""
    r = random.Random(5)
    for i in range(8):
        ice_mass(m, i * 1.8 - 6.3, r.uniform(-.8, .8), -.5, r.uniform(1.1, 1.7), r.uniform(.4, .7), r.uniform(1.8, 3.6), 50 + i, r.uniform(-30, 30), (r.uniform(-.2, .2), r.uniform(-.5, .5)), .75, 3, rough=.12, cuts=5)
    for i in range(5): snowcap(m, i * 3 - 6, r.uniform(-1.5, 1.5), -.3, 1.9, (1.5, 1, .45), i)
@model()
def iceBlock(m):
    ice_mass(m, 0, 0, -.3, 1.0, .8, 1.6, 3, 10, (.1, 0), .7, 3, rough=.14, cuts=6)
    ice_mass(m, 1.2, .4, -.25, .6, .5, 1.0, 4, 40, (0, .1), .7, 3, rough=.14, cuts=6)
    snowcap(m, .2, .4, -.15, 1.1, (1.3, 1, .35), 2)
@model(.5)
def iceWall(m):
    """A stretch of glacier front, 80 m wide: fluted, undercut, capped with snow."""
    o = V((8.1, 2.2, 0)); r = random.Random(8)
    def top(x): return 36 + 5 * noise.noise(V((x / 22, 0, 3)) + o) + 2 * noise.noise(V((x / 6, 1, 3)) + o)
    def face(x, v):
        # vertical fluting and buttresses
        b = noise.fractal(V((x / 20, 0, v * .6)) + o, 1, 2, 3) * 12
        fl = (1 - abs(noise.noise(V((x / 7, 5, v * .8)) + o)) * 2.2) * 3
        fine = noise.fractal(V((x / 5, 9, v * 6)) + o, 1, 2, 3) * .8
        q = v * 4 + b * .04; step = (math.floor(q) + min(1, (q % 1) * 4)) * 1.2
        return b + fl + fine + step + v * 3
    def f(u, v):
        x = (u - .5) * 96
        edge = max(0, (abs(x) - 38) / 10) ** 2 * 22
        if v <= .8:
            t = v / .8; return (x, face(x, t) + edge, -5 + (top(x) + 5) * t)
        t = (v - .8) / .2
        return (x, face(x, 1) + edge + t * 40 + 1.5 * math.sin(t * 3), top(x) + 2.5 * math.sin(min(1, t * 4) * 1.57) + t * 6)
    m.sheet(M('ice', '#ffffff', 4), f, 150, 36, two=False, uvr=(0, 0, 8, 4))
    for i in range(12):
        ice_mass(m, r.uniform(-40, 40), -8 - r.uniform(0, 10), -1.5, r.uniform(2, 4.5), r.uniform(1.5, 3), r.uniform(3, 8), 90 + i, r.uniform(0, 180), (r.uniform(-.2, .2), r.uniform(-.2, .2)), .6, 3)
    for i in range(10): snowcap(m, -40 + i * 9, -6 - r.uniform(0, 4), -.5, 7, (1.4, 1, .4), i)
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
@model(0)
def sastruga(m):
    """Wind-carved ridges of hard snow: a sharp crest, a steep windward nose and a long tail that melts into the ground."""
    r = random.Random(2)
    for i in range(6):
        L = r.uniform(3, 6); w = r.uniform(.45, .8); h = r.uniform(.14, .3); lean = r.uniform(-.25, .25); ph = r.uniform(0, 6)
        def f(u, v, L=L, w=w, h=h, lean=lean, ph=ph):
            t = v; x = (u - .5) * 2
            prof = (t / .78) ** 1.4 if t < .78 else max(0, 1 - ((t - .78) / .22) ** 1.8)
            prof *= .85 + .15 * math.sin(t * 9 + ph)
            ww = w * (.35 + .65 * math.sin(min(1, t * 1.1) * 1.5708)) * (1 - .5 * max(0, (t - .85) / .15))
            q = max(-1, min(1, x + lean * (1 - abs(x))))
            crest = max(0, 1 - abs(q)) ** 1.6
            flute = .06 * math.sin(q * 9 + t * 5 + ph) * crest
            nose = .35 * prof * crest * max(0, (t - .6) / .4)
            return (x * ww + .18 * math.sin(t * 3 + ph), (t - .5) * L + nose, -.1 + (h + .1) * prof * (crest + flute) - .02)
        with m.at(r.uniform(-2.4, 2.4), r.uniform(-2.8, 2.8), 0, r.uniform(-7, 7)):
            m.sheet(SNOW, f, 10, 14, two=False, uvr=(0, 0, .5, 1.2))
@model()
def snowWall(m):
    for j in range(3):
        for i in range(6):
            a = rad(-50 + i * 20 + (j % 2) * 8); m.box(SNOW, math.sin(a) * 2.2, math.cos(a) * 2.2, j * .38, .72, .4, .37, .04, -math.degrees(a))
@model()
def floe(m):
    pts = [(math.cos(a) * 3 * (1 + .25 * noise.noise(V((math.cos(a) * 1.5, math.sin(a) * 1.5, 2)))), math.sin(a) * 2.2 * (1 + .25 * noise.noise(V((math.cos(a) * 2, math.sin(a) * 2, 5))))) for a in [k * .3927 for k in range(16)]]
    m.prism(ICE, pts, .7, z=-.4, b=.12); m.prism(SNOW, [(x * .9, y * .9) for x, y in pts], .12, z=.28, b=.05, top=.9)
    ice_mass(m, .8, .3, .1, .9, .6, .8, 12, 30, (.2, 0), .7, 3)


def cinder(R0, R1, H, seed, pw=1.5, gullies=22):
    """Radius of a gullied volcanic cone at angle a and height fraction u."""
    o = V((seed * 3.1, seed * 1.7, 0))
    def gully(a, u):
        c, s_ = math.cos(a), math.sin(a)
        big = noise.fractal(V((c * 1.3, s_ * 1.3, u * 1.5)) + o, 1, 2, 3)
        g = 1 - abs(noise.noise(V((c * gullies / 6 + big * .8, s_ * gullies / 6, u * 1.6)) + o)) * 2.2
        fine = noise.fractal(V((c * 9, s_ * 9, u * 9)) + o, 1, 2, 3)
        return big, g, fine
    def rad_(a, u):
        big, g, fine = gully(a, u); k = math.sin(min(1, u * 1.15) * math.pi) * .8 + .2
        return (R0 * (1 - u) ** pw + R1) * (1 + .22 * big + .1 * g * k + .04 * fine)
    def rim(a, u): return H * .07 * noise.noise(V((math.cos(a) * 1.4, math.sin(a) * 1.4, 7)) + o) * u ** 3
    def shade(s_, u):
        big, g, fine = gully(s_ * 2 * math.pi, u); v = max(.35, min(1, .7 + .35 * g + .3 * big))
        return (v, v * .95, v * .93)
    return rad_, rim, shade


@model(0)
def volcano(m):
    """A cinder cone 400 m high with lava running down its flanks."""
    r = random.Random(4)
    rad_, rim, shade = cinder(520, 60, 420, 1)
    def f(s, u):
        a = s * 2 * math.pi; R = rad_(a, u); return (R * math.cos(a), R * math.sin(a), -20 + 420 * u + rim(a, u))
    m.sheet(M('cinder', '#ffffff'), f, 128, 32, two=False, uvr=(0, 0, 1, 1), shade=shade)
    m.cyl(M('lava'), 0, 0, 380, 62, 4, n=20)
    for k in range(5):
        a0 = k * 1.25 + r.uniform(-.3, .3); end = r.uniform(.2, .55)
        def g(s, u, a0=a0, end=end, k=k):
            t = .99 - u * (1 - end); a = a0 + .1 * math.sin(u * 7 + k) + .04 * math.sin(u * 19 + k * 2) + (s - .5) * (.035 + .02 * math.sin(u * 11)) * (1 + u * 1.5)
            R = rad_(a, t) + 7; return (R * math.cos(a), R * math.sin(a), -20 + 420 * t + rim(a, t) + 3)
        m.sheet(M('lava'), g, 2, 40, two=True)
    m.mark('top', 0, 0, 400)
@model(0)
def cone(m):
    rad_, rim, shade = cinder(430, 38, 330, 5, 1.35, 18)
    def f(s, u):
        a = s * 2 * math.pi; R = rad_(a, u); return (R * math.cos(a), R * math.sin(a), -20 + 330 * u + rim(a, u))
    m.sheet(M('cinder'), f, 112, 28, two=False, uvr=(0, 0, 1, 1), shade=shade)
    m.cyl(M('cinder', '#303030'), 0, 0, 290, 44, 2, n=16)


@model()
def vent(m):
    m.lathe(M('basalt', '#c8b080'), [(2.2, -.3), (1.4, .5), (.7, 1.1), (.4, 1.0), (.3, .2)], n=12, jit=.2)
    m.cyl(EMBER, 0, 0, .3, .35, .1, n=8); m.mark('top', 0, 0, 1.2)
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
            for s in (-1, 1): m.card(M('leaf', '#c0c8c0'), V((0, 0, z)) + d * s * w * .5, d * s * w * .6, V((0, 0, 2.2)), LEAF['vate'], (0, 0, z - 2), .6, .9)
    m.cyl(BARK, 0, 0, -1, .35, 6, .3, 5, cap=False)
