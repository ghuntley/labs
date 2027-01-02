"""Trees, drapery, flowers and furniture for the wedding garden and patio.
blender -b --python tests/the-hangover/homecoming/garden_models.py
Foliage, flowers, silk and lantern paper take their textures in js/story/homecoming/view/grove.js."""
import os, sys, math, random
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'afternoon'))
import pack
from model import Model, S, arc, rrect, circle, bez, hgb, PI, TAU
from mathutils import Vector, noise

pack.start()
M = pack.plain; T = pack.tiled; V = Vector
BARK = T('bark', 'jolcham_oak_bark_01', 1.6, to='#5a5046', rough=.95, contrast=1.5, bump=1.4, kind='bark')
LEAF = pack.outside('leaf'); FLORA = pack.outside('flora'); SILK = pack.outside('silk'); PAPER = pack.outside('paper')
CUSH = pack.outside('cush'); FLAME = S('emissive', 'flame', color='#ffb050', glowK=6)
WHITE = M('white', '#e6e2d8', .45); IVORY = M('ivory', '#d8d0c0', .6); GOLD = M('gold', '#c0a060', .35, 1); CHROME = M('chrome', '#c0c0c4', .25, 1)
IRON = M('iron', '#1c1c1e', .5, .8); BLACK = M('black', '#161618', .5); CORE = M('core', '#8a8a78', .9); MOSS = M('moss', '#2c3a20', .9)
WAX = M('wax', '#efe6d4', .5); GLASS = S('glass', 'glass')
LINEN = T('linen', 'rough_linen', .6, to='#e8e2d6', rough=.9, contrast=.5, bump=.8, kind='cloth', px=256, double=True)
WICKER = T('wicker', 'Wicker010A', .5, to='#3a3028', rough=.7, contrast=1.8, bump=1.6, kind='wood')
TEAK = T('teak', 'teak_veneer', 1.0, to='#6a4a32', rough=.5, contrast=1.2, kind='wood', px=256)
STONE = T('stone', 'Travertine009', 1.2, to='#b8ae9c', rough=.8, contrast=1.2, kind='stone', px=256)
PAINT = T('paint', 'white_planks_clean', 1.2, to='#dcd8cc', rough=.6, contrast=.6, bump=.6, kind='paint', px=256)

lc = lambda i: pack.cell(i, 4, 2)
fc = lambda i: pack.cell(i, 4, 3)
POM = pack.outside('pom')


def rnd(seed): return random.Random(seed)


def jit(q, k=1.0): return V((q.gauss(0, k), q.gauss(0, k), q.gauss(0, k)))


# ================================================================== trees
def tree(name, seed, H=10, spread=5, trunk=3.0, r=.45, limbs=5, clumps=150, kinds=(4, 7), sprays=(0, 3), lo=False, lean=(0, 0)):
    q = rnd(seed); m = Model(name); seg = 6 if lo else 12
    top = V((lean[0], trunk, lean[1]))
    path = [V((0, -.3, 0)).lerp(top, t) + V((math.sin(t * 3 + seed) * .12, 0, math.cos(t * 2.3 + seed) * .1)) for t in [i / 6 for i in range(7)]]
    if lo: path = path[::3]
    n = len(path); m.limb(BARK, path, [r * (1.6 if i == 0 else 1.2 - .4 * i / (n - 1)) for i in range(n)], seg=seg, wobble=0 if lo else .18, seed=seed)
    if not lo:
        for i in range(5):  # root flare
            a = i / 5 * TAU + q.random(); d = V((math.cos(a), 0, math.sin(a)))
            m.limb(BARK, [d * r * .3 + V((0, .9, 0)), d * r * 1.1 + V((0, .25, 0)), d * r * 2.0 + V((0, -.1, 0))], [r * .5, r * .4, r * .15], seg=6)
    blobs = []; tips = []
    for i in range(limbs):
        a = i / limbs * TAU + q.uniform(-.4, .4); d = V((math.cos(a), 0, math.sin(a)))
        reach = spread * q.uniform(.55, .85); hgt = q.uniform(H * .62, H * .85)
        s = top - V((0, q.uniform(0, .5), 0)); e = V((top.x, hgt, top.z)) + d * reach
        c1 = s + d * reach * .25 + V((0, (hgt - trunk) * .55, 0)); c2 = s + d * reach * .7 + V((0, (hgt - trunk) * .6, 0))
        P = [V(p) for p in bez(s, c1, c2, e, 4 if lo else 8)]
        m.limb(BARK, P, [r * (.55 - .48 * j / (len(P) - 1)) for j in range(len(P))], seg=4 if lo else 8, wobble=0 if lo else .12, seed=i)
        blobs.append((e + V((0, .4, 0)), spread * .42))
        for j in range(3):
            b = P[int(len(P) * (.4 + j * .2))]; a2 = a + (j - 1) * .9 + q.uniform(-.3, .3)
            t2 = b + V((math.cos(a2) * spread * .4, q.uniform(.8, 2.2), math.sin(a2) * spread * .4)); t2.y = min(t2.y, H - .8)
            if not lo or j == 1:
                Q = [V(p) for p in bez(b, b.lerp(t2, .5) + V((0, .5, 0)), t2, n=2 if lo else 4)]
                m.limb(BARK, Q, [r * (.25 - .2 * k / (len(Q) - 1)) for k in range(len(Q))], seg=3 if lo else 5)
            blobs.append((t2, spread * .3)); tips.append(t2)
    crown = V((top.x, H - spread * .35, top.z))
    m.limb(BARK, [top, top.lerp(crown, .5) + V((.3, 0, .2)), crown], [r * .5, r * .3, r * .08], seg=4 if lo else 7)
    blobs.append((crown, spread * .45))
    mid = sum((b[0] for b in blobs), V((0, 0, 0))) / len(blobs)
    per = max(3, clumps // len(blobs))
    for c, R in blobs:
        for k in range(per):
            u = 1 - 1.7 * (k + .5) / per; a = k * 2.4 + q.random(); s = math.sqrt(max(0, 1 - u * u)); d = V((math.cos(a) * s, u, math.sin(a) * s))
            p = c + V((d.x * R, d.y * R * .75, d.z * R)) * q.uniform(.55, .95)
            out = (p - mid); depth = min(1, V((out.x / spread, out.y / (spread * .7), out.z / spread)).length)
            sh = (.5 + .5 * depth) * (.8 + .25 * (u * .5 + .5)) * q.uniform(.9, 1.05)
            tint = (sh * q.uniform(.95, 1.05), sh, sh * q.uniform(.85, 1.0))
            size = R * (1.9 if lo else 1.25) * q.uniform(.85, 1.2)
            pack.leafcard(m, LEAF, lc(q.choice(kinds)), p, d + jit(q, .45), size, spin=q.uniform(-1.2, 1.2), shade=tint, flip=q.random() < .5)
            if not lo and k % 2 == 0:  # sprays break up the outline
                pack.leafcard(m, LEAF, lc(q.choice(sprays)), p + d * R * .45, d + jit(q, .7), size * .6, spin=q.uniform(-3, 3), shade=tint, flip=q.random() < .5)
    o = m.build(); pack.mass(o, [(tuple(c), (R, R * .8, R)) for c, R in blobs], k=.9, lift=.25, only=[LEAF])
    return pack.keep(o)


tree('oak', 3, H=11, spread=6.5, trunk=3.2, r=.55, limbs=6, clumps=420)
tree('oak_lo', 3, H=11, spread=6.5, trunk=3.2, r=.6, limbs=5, clumps=70, lo=True)
tree('tree1', 8, H=10, spread=4.2, trunk=3.4, r=.36, limbs=5, clumps=260, kinds=(5, 7), sprays=(2, 3), lean=(.4, .2))
tree('tree1_lo', 8, H=10, spread=4.2, trunk=3.4, r=.36, limbs=4, clumps=50, kinds=(5, 7), lo=True, lean=(.4, .2))
tree('tree2', 21, H=8, spread=3.6, trunk=2.6, r=.3, limbs=4, clumps=200, kinds=(7, 4, 6), sprays=(1, 3), lean=(-.5, .3))
tree('tree2_lo', 21, H=8, spread=3.6, trunk=2.6, r=.3, limbs=4, clumps=44, kinds=(7, 4), lo=True, lean=(-.5, .3))


def shrub(name, seed, R=1.0, n=26, kinds=(7, 3, 4), lo=False, sy=.85):
    """A rounded mass of leaves standing on the ground."""
    q = rnd(seed); m = Model(name); c = V((0, R * sy * .8, 0))
    m.ball(MOSS, c.x, c.y, c.z, R * .62, (1, sy, 1), sub=1)
    for k in range(n):
        u = 1 - 1.5 * (k + .5) / n; a = k * 2.4; s = math.sqrt(max(0, 1 - u * u)); d = V((math.cos(a) * s, u, math.sin(a) * s))
        p = c + V((d.x * R, d.y * R * sy, d.z * R)) * q.uniform(.7, .9)
        sh = (.55 + .45 * (u * .5 + .5)) * q.uniform(.9, 1.05)
        pack.leafcard(m, LEAF, lc(q.choice(kinds)), p, d + jit(q, .4), R * (1.5 if lo else 1.05) * q.uniform(.85, 1.15), spin=q.uniform(-3, 3), shade=sh, flip=k % 2)
    o = m.build(); pack.mass(o, [(tuple(c), (R, R * sy, R))], k=.9, lift=.3, only=[LEAF]); return pack.keep(o)


shrub('shrub', 1); shrub('shrub_lo', 1, n=10, lo=True)


# ================================================================== flowers
def bloom(m, q, c, R, n, kinds=(4, 5, 7), lo=-1.0, size=None, core=True, sy=1.0, leaves=0):
    c = V(c); size = size or R * 1.15
    if core: m.ball(CORE, c.x, c.y, c.z, R * .72, (1, sy, 1), sub=1 if R < .25 else 2)
    for k in range(n):
        u = 1 - (1 - lo) * (k + .5) / n; a = k * 2.4 + q.random() * .5; s = math.sqrt(max(0, 1 - u * u)); d = V((math.cos(a) * s, u, math.sin(a) * s))
        p = c + V((d.x * R, d.y * R * sy, d.z * R)) * q.uniform(.78, .92)
        sh = (.68 + .32 * (u * .5 + .5)) * q.uniform(.93, 1.03)
        pack.leafcard(m, FLORA, fc(q.choice(kinds)), p, d + jit(q, .25), size * q.uniform(.85, 1.15), spin=q.uniform(-3, 3), shade=sh, flip=k % 2)
    for k in range(leaves):
        a = q.random() * TAU; d = V((math.cos(a), q.uniform(-.6, .3), math.sin(a))).normalized()
        pack.leafcard(m, LEAF, lc(3), c + d * R * .95, d + jit(q, .5), R * .9, spin=q.uniform(-3, 3), shade=.8)


def finish(m, blobs, **kw):
    o = m.build(); pack.mass(o, blobs, k=.85, lift=.3, only=[FLORA, LEAF]); return pack.keep(o)


def pomander(m, c, R, lo=False, seed=0):
    """A ball of tightly packed roses."""
    c = V(c); n, k = (10, 6) if lo else (24, 16)
    def f(u, v):
        a = u * TAU; e = (v - .5) * PI; d = V((math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e)))
        return c + d * R * (1 + (0 if lo else .07 * noise.noise(d * 4 + V((seed, 0, 0)))))
    m.skin(POM, n, k, f, lambda u, v: .7 + .3 * min(1, v * 1.4), (0, 0, 3, 1.5), closed=True)


def roseball(name, R=.3, lo=False):
    m = Model(name); pomander(m, (0, 0, 0), R, lo); return pack.keep(m.build())


roseball('ball'); roseball('ball_lo', lo=True)


def bow(m, c, s=1.0, mat=None):
    """A ribbon bow facing +Z with two tails."""
    mat = mat or SILK; c = V(c)
    for d in (-1, 1):
        m.skin(mat, 8, 2, lambda u, v, d=d: c + V((d * math.sin(u * PI) * .16 * s, (v - .5) * (.03 + .1 * math.sin(u * PI)) * s + .02 * s * math.sin(u * PI), math.sin(u * TAU) * .04 * s)), lambda u, v: .75 + .25 * math.sin(u * PI), (0, 0, .3, .1))
        m.skin(mat, 2, 6, lambda u, v, d=d: c + V((d * (.02 + .08 * v) * s + (u - .5) * .05 * s, -v * .3 * s, .02 * s + .02 * math.sin(v * 6) * s)), lambda u, v: .9 - .15 * v, (0, 0, .1, .4))
    m.ball(IVORY, c.x, c.y, c.z, .03 * s, sub=1)


def stand(name, h=1.4, R=.25, lo=False):
    """A tall slim stand carrying a ball of roses, with a bow beneath."""
    m = Model(name); n = 6 if lo else 12
    m.lathe(WHITE, [(0, 0), (.14, 0), (.13, .02), (.04, .05), (.016, .1), (.014, h - .2), (.04, h - .1), (.1, h - .03), (.11, h), (0, h)] if not lo else [(.13, 0), (.025, .06), (.016, h - .15), (.1, h), (0, h)], seg=n)
    if not lo: m.lathe(WHITE, [(.016, h * .45), (.028, h * .47), (.016, h * .5)], seg=n)
    pomander(m, (0, h + R * .85, 0), R, lo, 2)
    bow(m, (0, h - .08, .07), 1.0)
    return pack.keep(m.build())


stand('stand'); stand('stand_lo', lo=True)


def mound(name, R=.6, n=18, lo=False):
    q = rnd(9); m = Model(name); c = (0, R * .25, 0)
    bloom(m, q, c, R, n, kinds=(4, 5, 7, 11), lo=-.1, size=R * (1.3 if lo else .9), sy=.75, leaves=0 if lo else 8)
    for a in ((0, 2.1, 4.2) if not lo else (0, 1.57)):
        pack.leafcard(m, FLORA, fc(2), (0, R * .5, 0), (math.sin(a), 0, math.cos(a)), R * 2.3, shade=.95)
    return finish(m, [(c, R)])


mound('mound'); mound('mound_lo', n=6, lo=True)


def cluster(name, seed, R=.25, n=8, kinds=(4, 5, 11)):
    q = rnd(seed); m = Model(name); bloom(m, q, (0, 0, 0), R, n, kinds=kinds, size=R * 1.6, core=False, leaves=3)
    return finish(m, [((0, 0, 0), R)])


cluster('posy', 2, .16, 6); cluster('bunch', 5, .3, 10)


def cascade(name, h=1.2, cell=3):
    m = Model(name)
    for i, a in enumerate((0, 1.1, -1.1)):
        pack.leafcard(m, FLORA, fc(cell), (0, -h / 2, 0), (math.sin(a), 0, math.cos(a)), h * .8 if i else h, h, shade=lambda u, v: .8 + .2 * v, flip=i == 1)
    return finish(m, [((0, -h / 2, 0), h / 2)])


cascade('cascade'); cascade('orchid', .8, 6)


def arch(name, lo=False):
    """A floral arch: posts at x +-2.75, crown at 4.3 m. Heavier on the left shoulder."""
    q = rnd(12); m = Model(name); W = 2.75; spring = 2.3; rise = 1.9
    def at(t):  # 0 left foot .. 1 right foot
        L1 = spring; L2 = PI * (W + rise) / 2; s = t * (2 * L1 + L2)
        if s < L1: return V((-W, s, 0))
        if s > L1 + L2: return V((W, 2 * L1 + L2 - s, 0))
        a = PI - (s - L1) / L2 * PI; return V((math.cos(a) * W, spring + math.sin(a) * rise, 0))
    for z in (-.12, .12):
        m.limb(M('frame', '#3a4030', .7), [at(i / 30) + V((0, 0, z)) for i in range(31)], [.05] * 31, seg=4)
    N = 30 if lo else 64; blobs = []
    for i in range(N):
        t = (i + .5) / N; p = at(t); tan = (at(min(1, t + .01)) - at(max(0, t - .01))).normalized()
        full = .36 + .3 * math.exp(-((t - .3) / .12) ** 2) + .2 * math.exp(-((t - .86) / .08) ** 2) + .1 * math.exp(-((t - .55) / .1) ** 2)
        if i % 4 == 0: blobs.append((tuple(p), full * 1.6))
        spin = math.atan2(tan.y, tan.x)
        for k in range(2 if lo else 3):
            d = jit(q, 1).normalized(); d.z *= .7
            pack.leafcard(m, LEAF, lc(q.choice((3, 3, 1))), p + d * full * .6, d + V((0, 0, .7 * (1 if k % 2 else -1))), full * 2.4, spin=q.uniform(-3, 3), shade=q.uniform(.6, .9))
        for k in range(1 if lo else 3):
            face = 1 if k != 1 else -1
            if k < 2:  # garland lengths laid along the arch
                nrm = V((q.uniform(-.4, .4), q.uniform(-.2, .4), face)); s2 = (spin if face > 0 else PI - spin) + q.uniform(-.3, .3)
                pack.leafcard(m, FLORA, fc(8), p + V((0, 0, face * full * .55)) + jit(q, .06), nrm, full * 3.4, full * 3.0, spin=s2, shade=q.uniform(.88, 1), flip=q.random() < .5)
            else:
                d = (jit(q, .8) + V((0, .2, .8))).normalized()
                pack.leafcard(m, FLORA, fc(q.choice((4, 5, 11))), p + d * full * .8, d, full * q.uniform(1.4, 1.9), spin=q.uniform(-3, 3), shade=q.uniform(.88, 1))
    for t in (.24, .3, .36, .62, .78):  # trailing orchids
        p = at(t); h = q.uniform(.6, 1.0)
        for a in (0, 1.3): pack.leafcard(m, FLORA, fc(6), p + V((.1, -h * .5 - .1, .2)), (math.sin(a), 0, math.cos(a)), h * .8, h, shade=.95)
    for s in (-1, 1):
        c = (s * W, .3, .15); bloom(m, q, c, .6, 6 if lo else 16, lo=-.1, sy=.8, size=.8 if lo else .55, leaves=0 if lo else 6); blobs.append((c, .6))
    return finish(m, blobs)


arch('arch'); arch('arch_lo', True)


# ================================================================== cloth
def folds(seed, n):
    """Irregular pleats across u: returns f(u, v) in -1..1."""
    q = rnd(seed); ph = [q.uniform(0, 6) for _ in range(6)]
    def f(u, v):
        w = u * n + .5 * math.sin(u * 5 + ph[0]) + .3 * math.sin(u * 11 + ph[1]) + .3 * math.sin(v * 2.5 + u * 4 + ph[2])
        amp = .6 + .4 * math.sin(u * 9 + ph[3] + v * 2)
        return amp * (math.sin(w * TAU) * .8 + .25 * math.sin(w * TAU * 2.3 + ph[4]))
    return f


def great(name, top=5.6, tie=1.35, w=3.6, n=8, nu=88, nv=40, seed=1, back=0.0, lean=0.0):
    """A great curtain hung from a beam, gathered into a tie at x = 0. +X points away from the opening."""
    F = folds(seed, n); neck = .17
    def shape(v):
        y = top * v
        if y >= tie:
            t = (y - tie) / (top - tie)
            belly = 1 - (1 - t) ** 2.4
            return y, -neck - (w * .62 - neck) * belly - lean * t, neck + (w * .38 - neck) * (1 - (1 - t) ** 1.7), .3 + .7 * min(1, t * 2.5), t
        t = 1 - y / tie
        return y, -neck - .5 * t ** 1.5, neck + .38 * t ** 1.5, .3 + .6 * t, -t
    def pos(u, v):
        y, a, b, full, t = shape(v); f = F(u, v)
        x = a + (b - a) * u
        amp = (.03 + .07 * full) * (1 if t > 0 else 1.3)
        bulge = math.sin(u * PI) * .38 * full * (math.sin(min(1, max(t, 0)) * PI * .9) if t > 0 else .5)
        wrap = (abs(u - .5) * 2) ** 2 * .25 * (1 - full)  # the cloth wraps round itself at the tie
        pool = max(0, .18 - y) / .18
        x += (u - .5) * pool * .5
        # the inner edge sags under its own weight
        sag = (1 - u) * math.sin(max(t, 0) * PI) * .25
        return (x, max(.01, y - sag) if v > 0 else .01, f * amp + bulge - wrap + back + pool * (.25 + .15 * f))
    def shade(u, v):
        y, a, b, full, t = shape(v); f = F(u, v)
        return (.78 + .22 * (f * .5 + .5)) * (.8 + .2 * min(1, abs(y - tie) / .8)) * (.88 + .12 * min(1, y / .6))
    m = Model(name); m.skin(SILK, nu, nv, pos, shade, (0, 0, 1.6, 1.6)); return m


for nm, nu, nv in (('great', 88, 44), ('great_lo', 36, 16)):
    m = great(nm, nu=nu, nv=nv)
    m.lathe(GOLD, [(.2, 1.3), (.23, 1.33), (.23, 1.38), (.2, 1.41)], 0, 0, .05, seg=16, sz=1.1)
    pack.keep(m.build())
pack.keep(great('great2', w=3.3, n=7, nu=54, nv=28, seed=7, back=-.25, lean=.4).build())


def swag(name, L=3.0, sag=.35, depth=.6, nu=32, nv=16, seed=2):
    """A swag hung between (-L/2, 0, 0) and (L/2, 0, 0)."""
    F = folds(seed, 5); m = Model(name)
    def pos(u, v):
        s = math.sin(PI * u) ** .8; f = F(v, u)
        drop = sag * s + depth * (.15 + .85 * s) * v
        return ((u - .5) * L, -drop, f * .05 * (.3 + s) + .12 * math.sin(v * PI) * s + .04)
    m.skin(SILK, nu, nv, pos, lambda u, v: (.65 + .35 * (F(v, u) * .5 + .5)) * (.8 + .2 * math.sin(PI * u)), (0, 0, L / 2, depth / 2))
    return pack.keep(m.build())


swag('swag'); swag('swag_lo', nu=12, nv=6)


def tied(name, top=4.2, tie=1.4, w=1.5, nu=36, nv=28, seed=3):
    """A curtain hanging from (0..w, top), gathered at x = 0."""
    F = folds(seed, 6); m = Model(name)
    def g(y): return math.exp(-((y - tie) / 1.2) ** 2) if y > tie else max(.5, 1 - (tie - y) * .38)
    def pos(u, v):
        y = top * v; k = g(y); ww = w * (1 - .85 * k); f = F(u, v)
        return (u * ww - .1 * k, y - (u * .15 * math.sin(min(1, max(0, (y - tie) / (top - tie))) * PI)), f * (.07 - .03 * k) + .1 * math.sin(u * PI) * (1 - k))
    m.skin(SILK, nu, nv, pos, lambda u, v: (.65 + .35 * (F(u, v) * .5 + .5)) * (1 - .2 * g(top * v)), (0, 0, 1, 1.5))
    return pack.keep(m.build())


tied('tied'); tied('tied_lo', nu=16, nv=12)


def curtain(name, w=3.0, h=3.2, nu=48, nv=8, seed=4):
    F = folds(seed, 9); m = Model(name)
    m.skin(SILK, nu, nv, lambda u, v: ((u - .5) * w, v * h, F(u, v) * .08), lambda u, v: (.62 + .38 * (F(u, v) * .5 + .5)) * (.8 + .2 * v), (0, 0, w / 2, h / 2))
    return pack.keep(m.build())


curtain('curtain')


# ================================================================== ceremony and reception furniture
def chair(name, lo=False):
    """A chiavari chair, seat at .46."""
    m = Model(name); sg = 3 if lo else 5
    def rod(a, b, r=.013, knots=0):
        a, b = V(a), V(b)
        if lo or not knots: m.tube(WHITE, [a, b], r, seg=sg, caps=False); return
        P, R = [a], [r]
        for i in range(knots):
            t = (i + 1) / (knots + 1); P += [a.lerp(b, t - .03), a.lerp(b, t), a.lerp(b, t + .03)]; R += [r, r * 1.45, r]
        m.tube(WHITE, P + [b], r, seg=sg, caps=False, radii=R + [r])
    for s in (-1, 1):
        rod((s * .2, 0, .2), (s * .19, .44, .18), knots=1); rod((s * .2, 0, -.23), (s * .19, .44, -.18), knots=1); rod((s * .19, .44, -.18), (s * .18, .94, -.25), knots=1)
        rod((s * .195, .2, .19), (s * .195, .2, -.2), .008)
        if not lo: m.ball(WHITE, s * .18, .95, -.25, .018, sub=1)
    rod((-.195, .26, .19), (.195, .26, .19), .008)
    if not lo: rod((-.195, .28, -.205), (.195, .28, -.205), .008)
    z = lambda y: -.18 - (y - .44) * .14
    for y in ((.6, .92) if lo else (.6, .84, .92)): rod((-.185, y, z(y)), (.185, y, z(y)), .012)
    for i in range(3 if lo else 5):
        x = (-.1 + i * .1) if lo else (-.12 + i * .06); rod((x, .6, z(.6)), (x, .92 if lo else .84, z(.92 if lo else .84)), .007)
    m.box(WHITE, 0, .41, 0, .42, .03, .4, 0)
    if lo: m.box(IVORY, 0, .44, 0, .4, .04, .38, 0)
    else: m.cushion(IVORY, 0, .435, 0, .41, .045, .39, puff=.2, n=1)
    return pack.keep(m.build())


chair('chair'); chair('chair_lo', True)


def lantern(name, lo=False):
    m = Model(name); n = 8 if lo else 14; k = 5 if lo else 8
    def f(u, v):
        a = u * TAU; e = (v - .5) * PI * .92; r = .2 * math.cos(e)
        return (math.sin(a) * r, .19 * math.sin(e), math.cos(a) * r)
    m.skin(PAPER, n, k, f, None, (0, 0, 1, 1), closed=True)
    return pack.keep(m.build())


lantern('lantern'); lantern('lantern_lo', True)


def tablecloth(m, R, h, seed, n=72, rows=8, mat=LINEN):
    F = folds(seed, 16)
    def f(u, v):
        a = u * TAU; y = h * v; k = (1 - v) ** 1.2
        r = R + .01 + k * .07 + F(u, v * .3) * .045 * (.15 + k)
        return (math.sin(a) * r, y + .005, math.cos(a) * r)
    m.skin(mat, n, rows, f, lambda u, v: (.78 + .22 * (F(u, v * .3) * .5 + .5)) * (.8 + .2 * v) if v < .98 else 1, (0, 0, TAU * R, h), closed=True)
    m.lathe(mat, [(R + .015, h - .01), (R, h + .008), (0, h + .01)], seg=n // 2)


def banquet(name, lo=False):
    m = Model(name); tablecloth(m, .92, .77, 5, 32 if lo else 80, 3 if lo else 8); return pack.keep(m.build())


banquet('banquet'); banquet('banquet_lo', True)


def candle(m, x, y, z, h=.15, r=.035, glass=True, seg=8):
    m.lathe(WAX, [(r, 0), (r, h), (0, h - .005)], x, y, z, seg=seg)
    m.lathe(FLAME, [(0, 0), (.008, .01), (0, .035)], x, y + h + .005, z, seg=4, angle=180)
    if glass: m.lathe(GLASS, [(r * 1.6, 0), (r * 1.6, h + .1)], x, y, z, seg=seg)


def centre(name, lo=False):
    q = rnd(15); m = Model(name)
    m.lathe(GOLD, [(0, 0), (.13, 0), (.12, .02), (.03, .06), (.018, .5), (.04, .56), (.16, .62), (0, .62)], seg=6 if lo else 14)
    bloom(m, q, (0, .78, 0), .27, 6 if lo else 14, kinds=(4, 5, 11, 7), size=.42 if lo else .32, leaves=0 if lo else 4)
    if not lo:
        for i in range(3):
            a = i * 2.1; pack.leafcard(m, FLORA, fc(6), (math.cos(a) * .22, .5, math.sin(a) * .22), (math.cos(a), 0, math.sin(a)), .4, .45)
    for i in range(5):
        a = i / 5 * TAU; candle(m, math.sin(a) * .3, 0, math.cos(a) * .3, .08 + (i % 3) * .05, .03, not lo, 6)
    return finish(m, [((0, .78, 0), .27)])


centre('centre'); centre('centre_lo', True)


def wineglass(m, x, y, z, fill=None, seg=8):
    m.lathe(GLASS, [(.035, 0), (.004, .01), (.004, .1), (.04, .14), (.034, .22)], x, y, z, seg=seg)
    if fill: m.lathe(fill, [(0, .105), (.036, .14), (.037, .165), (0, .165)], x, y, z, seg=seg)


RED = M('red', '#4a0c14', .2); FIZZ = M('fizz', '#d8b860', .2); CHINA = M('china', '#eeeae2', .25)


def setting():
    m = Model('setting')
    m.lathe(GOLD, [(.16, 0), (.17, .012), (0, .008)], seg=14)
    m.lathe(CHINA, [(.12, .01), (.135, .026), (0, .016)], seg=14)
    m.cushion(M('napkin', '#c8b498', .9), 0, .02, 0, .1, .025, .17, puff=.2, n=1)
    for s in (-1, 1): m.box(CHROME, s * .2, 0, 0, .015, .006, .18, 0)
    wineglass(m, .17, 0, .17, RED, 6); wineglass(m, .08, 0, .22, None, 6)
    return pack.keep(m.build())


setting()


def bottle(m, x, y, z, col='#1c2a18', foil=GOLD, seg=8, s=1.0):
    B = M('b' + col, col, .2)
    m.lathe(B, [(r * s, h * s) for r, h in ((.038, 0), (.04, .18), (.016, .25), (.014, .31))], x, y, z, seg=seg)
    m.lathe(foil, [(.016 * s, .25 * s), (.015 * s, .315 * s), (0, .315 * s)], x, y, z, seg=seg)
    m.lathe(M('label', '#d8d0b8', .7), [(.041 * s, .06 * s), (.041 * s, .14 * s)], x, y, z, seg=seg)


def cocktail():
    m = Model('cocktail'); F = folds(8, 10)
    def f(u, v):
        a = u * TAU; y = 1.08 * v; k = abs(y - .75) / (.75 if y < .75 else .33)
        r = .07 + (.3 if y < .75 else .31) * min(1, k) ** (1.3 if y < .75 else 2) + F(u, v) * .02
        return (math.sin(a) * r, y, math.cos(a) * r)
    m.skin(LINEN, 40, 10, f, lambda u, v: .75 + .25 * (F(u, v) * .5 + .5), (0, 0, 2, 1), closed=True)
    m.lathe(LINEN, [(.39, 1.08), (0, 1.085)], seg=20)
    m.lathe(GLASS, [(.05, 0), (.06, .12)], 0, 1.085, 0, seg=8)
    q = rnd(3); bloom(m, q, (0, 1.27, 0), .1, 5, size=.18, core=False)
    wineglass(m, .22, 1.085, .1, FIZZ, 6); wineglass(m, -.2, 1.085, -.12, RED, 6)
    return finish(m, [((0, 1.27, 0), .1)])


cocktail()


def cake():
    q = rnd(20); m = Model('cake'); ICE = M('icing', '#f2ece0', .6)
    m.lathe(CHROME, [(0, 0), (.18, 0), (.05, .05), (.05, .12), (.38, .14), (.38, .16), (0, .16)], seg=24)
    y = .16
    for i, r in enumerate((.33, .27, .21, .16, .11)):
        h = .17 - i * .012
        m.lathe(ICE, [(r, y), (r, y + h - .012), (r - .012, y + h), (0, y + h)], seg=28)
        m.lathe(GOLD, [(r + .003, y), (r + .003, y + .015)], seg=28)
        for j in range(int(r * 90)):
            a = j / int(r * 90) * TAU; m.lathe(ICE, [(0, 0), (.008, .006), (0, .014)], math.cos(a) * (r + .004), y + .016, math.sin(a) * (r + .004), seg=4)
        for j in range(3):
            a = i * 1.1 + j * .4; d = V((math.cos(a), .5, math.sin(a)))
            pack.leafcard(m, FLORA, fc(4 + j % 2), (math.cos(a) * r, y + h * (.9 - j * .3), math.sin(a) * r), d, .15 - i * .012, spin=q.random() * 6)
        y += h
    bloom(m, q, (0, y + .05, 0), .09, 6, size=.16, core=False)
    return pack.keep(m.build())


cake()


def gifts():
    q = rnd(22); m = Model('gifts'); w, h, d = 2.4, .8, .9
    F = folds(11, 22)
    def f(u, v):
        # around a rectangle
        per = 2 * (w + d); s = u * per
        if s < w: x, z, nx, nz = -w / 2 + s, d / 2, 0, 1
        elif s < w + d: x, z, nx, nz = w / 2, d / 2 - (s - w), 1, 0
        elif s < 2 * w + d: x, z, nx, nz = w / 2 - (s - w - d), -d / 2, 0, -1
        else: x, z, nx, nz = -w / 2, -d / 2 + (s - 2 * w - d), -1, 0
        o = .01 + (F(u, v) * .5 + .5) * .04 * (1 - v * .8); return (x + nx * o, v * h, z + nz * o)
    m.skin(LINEN, 96, 4, f, lambda u, v: .75 + .25 * (F(u, v) * .5 + .5), (0, 0, 6, 1), closed=True)
    m.box(LINEN, 0, h - .01, 0, w + .02, .015, d + .02, 0)
    cols = ['#e8e4dc', '#b8bcc4', '#c8b898', '#98a8b8', '#d8c8c0']
    for i in range(11):
        s = q.uniform(.22, .4); hh = q.uniform(.15, .32); x = -.95 + (i % 6) * .38 + q.uniform(-.05, .05); y = h + (.24 if i > 5 else 0)
        if i > 5: x += .2; s *= .8
        with m.push(x, y, q.uniform(-.15, .15), ry=q.uniform(-.4, .4)):
            m.box(M('g' + cols[i % 5], cols[i % 5], .5), 0, 0, 0, s, hh, s, .005)
            R = GOLD if i % 2 else CHINA
            m.box(R, 0, -.002, 0, s + .008, hh + .008, .035, 0); m.box(R, 0, -.002, 0, .035, hh + .008, s + .008, 0)
            for t in (-1, 1): m.ball(R, t * .04, hh + .02, 0, .04, (1.2, .6, .7), sub=1)
    return pack.done(m.build(), reach=.2, rays=8)


gifts()


def bar():
    """A panelled bar 5 m wide with a back shelf."""
    q = rnd(30); m = Model('bar'); w, h, d = 5, 1.1, .9
    m.box(PAINT, 0, 0, 0, w, h - .05, d - .1, .01); m.box(STONE, 0, h - .05, 0, w + .12, .05, d + .05, .012)
    m.box(PAINT, 0, 0, .02, w + .04, .12, d - .04, .01)
    for i in range(6):
        x = -w / 2 + (i + .5) * w / 6
        for dx in (-.33, .33): m.box(PAINT, x + dx, .22, d / 2 - .04, .04, .7, .03, .008)
        for y in (.22, .88): m.box(PAINT, x, y, d / 2 - .04, .7, .04, .03, .008)
    m.tube(GOLD, [(-w / 2 + .1, .2, d / 2 + .12), (w / 2 - .1, .2, d / 2 + .12)], .02, seg=8)
    # back bar
    m.box(PAINT, 0, 0, -1.25, w, .95, .5, .01); m.box(STONE, 0, .95, -1.25, w + .06, .04, .56, .01)
    for s in (-1, 0, 1): m.box(GOLD, s * (w / 2 - .1), .99, -1.4, .04, 1.5, .04, .005)
    cols = ['#1c2a18', '#5a3410', '#8a9a90', '#2a1a10', '#a8b0a0']
    for j in range(3):
        y = .99 + j * .48
        if j: m.box(GLASS, 0, y - .02, -1.3, w - .2, .02, .3, 0)
        x = -w / 2 + .25
        while x < w / 2 - .25:
            bottle(m, x, y, -1.3 + q.uniform(-.05, .05), q.choice(cols), GOLD if q.random() < .6 else BLACK, 6, q.uniform(.9, 1.15)); x += q.uniform(.13, .22)
    for i in range(10): wineglass(m, -1.8 + (i % 5) * .12 + (i // 5) * 2.6, h, .05 + (i % 2) * .12, FIZZ if i % 3 else RED, 6)
    for x in (-2.2, 2.2):
        c = (x, h + .25, 0); m.lathe(GOLD, [(.08, 0), (.1, .2)], x, h, 0, seg=10); bloom(m, q, c, .2, 8, size=.26)
    return pack.done(m.build(), reach=.3, rays=8)


bar()


# ---- the band
def drumkit():
    m = Model('drumkit'); SH = M('shell', '#d8ccb0', .3, .3); HEAD = M('head', '#e4e0d6', .6)
    def drum(x, y, z, r, h, rx=0, rz=0):
        with m.push(x, y, z, rx=rx, rz=rz):
            m.lathe(SH, [(r, -h / 2), (r, h / 2)], seg=20); m.lathe(HEAD, [(r * .98, h / 2 - .005), (0, h / 2 - .005)], seg=20); m.lathe(HEAD, [(0, -h / 2 + .005), (r * .98, -h / 2 + .005)], seg=20)
            for e in (-1, 1): m.lathe(CHROME, [(r + .008, e * h / 2 - .015), (r + .012, e * h / 2), (r + .008, e * h / 2 + .015)], seg=20)
            for i in range(8): a = i / 8 * TAU; m.box(CHROME, math.cos(a) * (r + .01), -.03, math.sin(a) * (r + .01), .02, .06, .02, 0, ry=-a)
    def tripod(x, z, h):
        m.tube(CHROME, [(x, .2, z), (x, h, z)], .011, seg=5, caps=False)
        for i in range(3): a = i * 2.1; m.tube(CHROME, [(x, .3, z), (x + math.cos(a) * .25, 0, z + math.sin(a) * .25)], .01, seg=4, caps=False)
    drum(0, .3, .1, .28, .42, rx=PI / 2)
    drum(-.42, .66, -.35, .18, .14); tripod(-.42, -.35, .6)
    drum(.5, .45, -.3, .2, .38)
    for i in range(3): a = i * 2.1; m.tube(CHROME, [(.5 + math.cos(a) * .2, .45, -.3 + math.sin(a) * .2), (.5 + math.cos(a) * .27, 0, -.3 + math.sin(a) * .27)], .008, seg=4)
    drum(-.17, .74, .08, .13, .2, rx=-.35); drum(.17, .74, .08, .15, .22, rx=-.35); m.tube(CHROME, [(0, .55, .1), (0, .75, .1)], .015, seg=5)
    for x, y, z in ((-.75, 1.25, .05), (.75, 1.3, .1), (-.75, .92, -.45), (.2, 1.4, .3)):
        tripod(x, z, y); m.lathe(GOLD, [(.03, .03), (.08, .015), (.24, -.01), (.08, .01)], x, y, z, seg=18, rx=-.15)
    m.lathe(GOLD, [(.03, .0), (.18, .02)], -.75, .89, -.45, seg=14)
    m.lathe(BLACK, [(0, 0), (.18, 0), (.18, .07), (0, .08)], 0, .45, -.8, seg=12); tripod(0, -.8, .45)
    return pack.done(m.build(), reach=.2, rays=8)


def amp():
    m = Model('amp'); G = T('grille', 'Fabric045', .3, to='#8a8070', rough=.95, contrast=1.5, kind='cloth', px=256)
    m.box(BLACK, 0, .04, 0, .7, .6, .32, .02); m.box(G, 0, .1, .155, .6, .38, .02, 0); m.box(GOLD, 0, .51, .16, .6, .08, .01, 0)
    for i in range(7): m.cyl(BLACK, -.22 + i * .07, .55, .16, .014, .02, seg=6, rx=PI / 2)
    m.box(BLACK, 0, .64, 0, .2, .03, .04, .005)
    for s in (-1, 1): m.cyl(BLACK, s * .28, 0, 0, .03, .04, seg=6)
    return pack.done(m.build(), reach=.1, rays=6)


def speaker():
    m = Model('speaker')
    m.tube(BLACK, [(0, .4, 0), (0, 1.5, 0)], .018, seg=6)
    for i in range(3): a = i * 2.1; m.tube(BLACK, [(0, .6, 0), (math.cos(a) * .45, 0, math.sin(a) * .45)], .014, seg=4)
    m.box(BLACK, 0, 1.45, 0, .4, .62, .34, .03); m.box(M('mesh', '#2a2a2c', .6, .6), 0, 1.49, .165, .34, .54, .02, 0)
    return pack.keep(m.build())


def mic():
    m = Model('mic')
    for i in range(3): a = i * 2.1 + .5; m.tube(BLACK, [(0, .25, 0), (math.cos(a) * .3, 0, math.sin(a) * .3)], .01, seg=4)
    m.tube(BLACK, [(0, .2, 0), (0, 1.35, 0)], .011, seg=5); m.tube(BLACK, [(0, 1.28, .15), (0, 1.52, -.3)], .009, seg=5)
    m.tube(CHROME, [(0, 1.52, -.3), (0, 1.56, -.42)], .016, seg=6); m.ball(CHROME, 0, 1.565, -.44, .026, sub=1)
    return pack.keep(m.build())


def keys():
    m = Model('keys'); m.box(BLACK, 0, .9, 0, 1.3, .09, .36, .015)
    m.box(CHINA, 0, .95, -.12, 1.15, .05, .14, 0)
    for i in range(36):
        if i % 7 not in (2, 6): m.box(BLACK, -.56 + i * .032, 1.0, -.09, .014, .012, .08, 0)
    for s in (-1, 1): m.tube(BLACK, [(s * .4, 0, 0), (-s * .35, .9, 0)], .018, seg=5); m.tube(BLACK, [(s * .4, .02, -.2), (s * .4, .02, .2)], .018, seg=5)
    m.box(BLACK, 0, 1.0, .15, .4, .25, .01, 0, rx=.3)
    return pack.keep(m.build())


def wedge():
    m = Model('wedge')
    with m.push(ry=-PI / 2): m.slab(BLACK, [(-.25, 0), (.25, 0), (.25, .12), (-.1, .35), (-.25, .35)], 0, .55, b=.01)
    return pack.keep(m.build())


for f in (drumkit, amp, speaker, mic, keys, wedge): f()


def stage():
    """A low stage 9 x 4 x .5 with a skirted front and steps."""
    m = Model('stage'); w, h, d = 9, .5, 4; F = folds(14, 60)
    SK = M('skirt', '#1e1c1c', .95)
    DECK = T('deck', 'wood_floor', 2.0, to='#6a5440', rough=.45, contrast=1.0, kind='floor')
    m.box(DECK, 0, h - .04, 0, w, .04, d, .005)
    def f(u, v):
        per = 2 * (w + d); s = u * per
        if s < w: x, z, nx, nz = -w / 2 + s, d / 2, 0, 1
        elif s < w + d: x, z, nx, nz = w / 2, d / 2 - (s - w), 1, 0
        elif s < 2 * w + d: x, z, nx, nz = w / 2 - (s - w - d), -d / 2, 0, -1
        else: x, z, nx, nz = -w / 2, -d / 2 + (s - 2 * w - d), -1, 0
        o = .01 + (F(u, v) * .5 + .5) * .04; return (x + nx * o, v * (h - .03), z + nz * o)
    m.skin(SK, 240, 1, f, lambda u, v: .6 + .4 * (F(u, v) * .5 + .5), closed=True)
    for i in range(2): m.box(DECK, 0, 0, d / 2 + .17 + i * .34, 3, .33 - i * .165, .34, .008)
    return pack.keep(m.build())


stage()


def easel():
    m = Model('easel')
    for s in (-1, 1): m.tube(TEAK, [(s * .45, 0, .15), (s * .12, 2.1, -.1)], .02, seg=5)
    m.tube(TEAK, [(0, 0, -.7), (0, 2.0, -.1)], .02, seg=5); m.box(TEAK, 0, .75, .1, .95, .04, .1, .005)
    m.box(GOLD, 0, .79, .04, .86, 1.13, .03, .008, rx=-.1)
    return pack.keep(m.build())


easel()


# ================================================================== patio
def pillow(m, mat, x, y, z, w, h, t, seed, rx=0, ry=0, rz=0, n=8):
    """A stuffed cushion with pinched seams, standing on y, facing +Z."""
    q = rnd(seed); ph = q.uniform(0, 6)
    with m.push(x, y + h / 2, z, ry=ry, rx=rx, rz=rz):
        for s in (1, -1):
            def f(u, v, s=s):
                a, b = u * 2 - 1, v * 2 - 1
                puff = max(0, (1 - abs(a) ** 2.5) * (1 - abs(b) ** 2.5)) ** .6
                wr = .08 * math.sin(a * 9 + ph + b * 3) * (1 - puff)
                pinch = 1 - .06 * (1 - abs(b)) * abs(a), 1 - .06 * (1 - abs(a)) * abs(b)
                return (a * w / 2 * pinch[0], b * h / 2 * pinch[1], s * t / 2 * (puff + wr * puff * 3 + .04))
            m.skin(mat, n, n, f, lambda u, v: .7 + .3 * min(1, math.sin(u * PI) * math.sin(v * PI) * 2.5), (0, 0, w * 2.4, h * 2.4), flip=s < 0)


def sofa(name, w, seats, seed, lo=False):
    """A wicker sofa with rolled arms. Seat top at .46."""
    q = rnd(seed); m = Model(name); d = .9; n = 4 if lo else 8
    m.box(WICKER, 0, .08, 0, w - .1, .26, d - .06, .03, seg=1 if lo else 2)
    for sx in (-1, 1):
        for sz in (-1, 1): m.cyl(WICKER, sx * (w / 2 - .1), 0, sz * (d / 2 - .1), .05, .1, seg=6, rt=.06)
        # rolled arm
        with m.push(sx * (w / 2 - .11), 0, 0):
            m.box(WICKER, 0, .08, 0, .16, .5, d - .04, .03, seg=1 if lo else 2)
            m.limb(WICKER, [(sx * .02, .6, -d / 2 + .02), (sx * .02, .6, d / 2 - .02)], [.11, .11], seg=6 if lo else 12, caps=True)
    m.box(WICKER, 0, .08, -d / 2 + .08, w - .1, .78, .14, .03, seg=1 if lo else 2, rx=-.08)
    m.limb(WICKER, [(-w / 2 + .1, .86, -d / 2 + .05), (w / 2 - .1, .86, -d / 2 + .05)], [.08, .08], seg=6 if lo else 10, caps=True)
    inner = w - .4; cw = inner / seats
    for i in range(seats):
        x = -inner / 2 + (i + .5) * cw
        m.cushion(CUSH, x, .32, .06, cw - .01, .15, d - .18, puff=.12, n=2 if lo else 4)
        pillow(m, CUSH, x, .42, -.24, cw + .02, .56, .2, seed + i, rx=-.2, n=n)
    for s in (-1, 1):
        if seats > 1 or s > 0: pillow(m, LINEN if s > 0 else CUSH, s * (inner / 2 - .2), .46, -.08, .42, .42, .16, seed + 9 + s, rx=-.3, ry=-s * .5, rz=s * .15, n=n)
    return pack.shaded(m.build(), reach=.3, rays=10, k=.7)


sofa('sofa3', 2.5, 3, 1); sofa('sofa3_lo', 2.5, 3, 1, True)
sofa('sofa1', 1.25, 1, 5); sofa('sofa1_lo', 1.25, 1, 5, True)


def lowtable():
    q = rnd(40); m = Model('lowtable')
    m.box(WICKER, 0, .06, 0, 1.3, .3, .75, .03, seg=2); m.box(TEAK, 0, .36, 0, 1.36, .04, .8, .01)
    for sx in (-1, 1):
        for sz in (-1, 1): m.cyl(WICKER, sx * .58, 0, sz * .3, .04, .07, seg=6)
    y = .4
    m.lathe(GOLD, [(0, 0), (.22, 0), (.24, .03), (.23, .03), (.21, .01), (0, .01)], 0, y, 0, seg=20)
    for i, (x, z, h) in enumerate(((0, 0, .16), (.11, .06, .11), (-.1, .07, .09), (.02, -.12, .12))): candle(m, x, y + .01, z, h, .035)
    bottle(m, -.45, y, -.15); wineglass(m, .45, y, .15, RED); wineglass(m, .5, y, -.12, RED); wineglass(m, -.4, y, .18, FIZZ)
    return pack.done(m.build(), reach=.15, rays=8)


lowtable()


def sidetable():
    m = Model('sidetable')
    m.lathe(WICKER, [(.24, 0), (.26, .05), (.2, .28), (.26, .52), (.27, .55)], seg=16); m.lathe(TEAK, [(0, .55), (.3, .55), (.3, .58), (0, .58)], seg=20)
    candle(m, .05, .58, 0, .14, .04); wineglass(m, -.14, .58, .08, RED)
    return pack.done(m.build(), reach=.15, rays=8)


sidetable()


def urn(name, lo=False):
    """A classical stone urn on a plinth, planted."""
    q = rnd(50); m = Model(name); n = 10 if lo else 24
    m.box(STONE, 0, 0, 0, .7, .12, .7, .015); m.box(STONE, 0, .12, 0, .56, .6, .56, .01); m.box(STONE, 0, .72, 0, .68, .08, .68, .015)
    prof = [(0, 0), (.24, 0), (.24, .05), (.12, .12), (.1, .2), (.16, .26), (.34, .36), (.44, .52), (.46, .66), (.5, .7), (.5, .75), (.43, .75), (.4, .68), (0, .68)]
    m.lathe(STONE, prof, 0, .8, 0, seg=n, flutes=0 if lo else 12, depth=.06)
    c = (0, 1.62, 0); bloom(m, q, c, .42, 6 if lo else 14, lo=-.2, sy=.8, size=.6 if lo else .42, leaves=0 if lo else 8)
    if not lo:
        for i in range(5): a = i * 1.26; pack.leafcard(m, LEAF, lc(6), (math.cos(a) * .48, 1.3, math.sin(a) * .48), (math.cos(a), 0, math.sin(a)), .5, .6, shade=.8)
    o = m.build(); pack.mass(o, [(c, .42)], only=[FLORA, LEAF]); return pack.shaded(o, reach=.3, rays=8, k=.6)


urn('urn'); urn('urn_lo', True)


def ginger():
    """A blue and white garden jar."""
    return pack.scan('ginger', 'antique_ceramic_vase_01', tris=1200, tex=512, height=.8, kind='polish')


ginger()
pack.scan('fern', 'fern_02', only='_b', tris=1200, tex=512, size=1.1, kind='foliage', nor=False, orm=False, extra={'cut': .4})


def hurricane():
    """A floor lantern of black iron."""
    m = Model('hurricane'); s = .16
    m.box(IRON, 0, 0, 0, s * 2 + .04, .04, s * 2 + .04, .005)
    for x in (-1, 1):
        for z in (-1, 1): m.box(IRON, x * s, .04, z * s, .02, .5, .02, 0)
    m.box(GLASS, 0, .04, 0, s * 2 - .01, .5, s * 2 - .01, 0)
    m.lathe(IRON, [(s * 1.5, 0), (.04, .16), (0, .18)], 0, .54, 0, seg=4, ry=PI / 4, angle=10)
    m.tube(IRON, [(-.06, .7, 0), (0, .8, 0), (.06, .7, 0)], .008, seg=4)
    candle(m, 0, .04, 0, .22, .05, False)
    return pack.keep(m.build())


hurricane()


def sconce():
    m = Model('sconce')
    m.box(IRON, 0, -.15, .01, .12, .3, .02, .005); m.tube(IRON, [(0, 0, 0), (0, .05, .15), (0, .2, .2)], .012, seg=5)
    m.lathe(IRON, [(.12, 0), (.02, .12), (0, .14)], 0, .12, .2, seg=6, angle=10); m.lathe(IRON, [(0, -.2), (.08, -.18), (.1, -.16)], 0, .12, .2, seg=6)
    m.lathe(GLASS, [(.08, -.17), (.11, 0)], 0, .12, .2, seg=6, angle=10)
    for i in range(6): a = i / 6 * TAU; m.tube(IRON, [(math.sin(a) * .08, -.05, .2 + math.cos(a) * .08), (math.sin(a) * .11, .12, .2 + math.cos(a) * .11)], .006, seg=3, caps=False)
    candle(m, 0, -.05, .2, .08, .02, False)
    return pack.keep(m.build())


sconce()


def rail():
    """Two metres of wrought iron railing along X."""
    m = Model('rail')
    m.box(IRON, 0, .98, 0, 2, .04, .06, .008); m.box(IRON, 0, .1, 0, 2, .025, .03, 0); m.box(IRON, 0, .86, 0, 2, .02, .025, 0)
    for i in range(16): m.box(IRON, -.9375 + i * .125, 0 if i % 8 == 0 else .1, 0, .035 if i % 8 == 0 else .016, 1.0 if i % 8 == 0 else .88, .035 if i % 8 == 0 else .016, 0)
    return pack.keep(m.build())


rail()


pack.export('homecoming/garden.glb', 78)
