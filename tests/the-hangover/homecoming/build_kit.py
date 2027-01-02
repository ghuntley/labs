"""Hero models for the casino, lakebed and wedding. blender -b --python tests/the-hangover/homecoming/build_kit.py"""
import os, sys, math, random
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'afternoon'))
from model import *
import bmesh
from mathutils import Vector, noise

hgb.clear()
R = random.Random(18)

GOLD = S('gold'); BRASS = S('brass'); CHROME = S('chrome'); WOOD = S('wood_dark', 'wood'); BLACK = S('leather_black', 'pad')
LACQ = S('lacquer', 'body', color='#1c1416'); GLOW = S('emissive', 'glow', color='#ffc070', glowK=3)
CRYSTAL = S('emissive', 'crystal', color='#ffd9a0', glowK=1.4); BULB = S('emissive', 'bulb', color='#ffc070', glowK=6)
WHITE = S('plastic', 'white', color='#ece8de', rough=.45); CLOTH = S('linen', 'cloth', color='#f2ece0', double=1)
DRAPE = S('linen', 'drape', color='#e8d6c0', double=1, scatter=.8, trans=.8)
PETAL = S('foliage', 'petal'); CORE = S('linen', 'core', color='#d8d0c4', wear=0, dirt=0)
CHIPS = [S('plastic', f'chip{i}', color=c, rough=.4) for i, c in enumerate(['#a82020', '#1e6a40', '#202024', '#e0b020', '#5a3a90', '#d8d4c8'])]


def ring(r, y=0, n=24, rz=None):
    rz = r if rz is None else rz
    return [(math.cos(TAU * i / n) * r, y, math.sin(TAU * i / n) * rz) for i in range(n)]


def gem(m, mat, x, y, z, r, h):
    m.lathe(mat, [(0, -h), (r, -h * .4), (0, 0)], x, y, z, seg=4, angle=10)


def stack(m, x, y, z, n, c=None, r=.022):
    mat = CHIPS[R.randrange(5) if c is None else c]; h = .004 * n
    m.lathe(mat, [(r, 0), (r, h), (0, h)], x, y, z, seg=10)
    for i in range(1, n, 4): m.lathe(CHIPS[5], [(r + .0008, i * .004), (r + .0008, i * .004 + .004)], x, y, z, seg=10)


# =================================================================== casino
# Blackjack table 2.6 x 1.4, dealer at -Z, players at +Z.
def half(rx, rz, z0, n=24, inset=0):
    return [(math.cos(PI * i / n) * (rx - inset), z0 + math.sin(PI * i / n) * (rz - inset)) for i in range(n + 1)]


m = Model('bjtable'); Z0 = -.7; H = .95
m.prism(WOOD, half(1.3, 1.4, Z0, inset=.12), .72, .2, b=.02)
m.prism(WOOD, half(1.3, 1.4, Z0, inset=.45), .08, .66, b=.02)
m.prism(BLACK, half(1.3, 1.4, Z0, inset=.5), 0, .1)
m.sweep(GOLD, [(x, .76, z) for x, z in half(1.3, 1.4, Z0, inset=.12)], circle(.012, 5))
m.sweep(GOLD, [(x, .2, z) for x, z in half(1.3, 1.4, Z0, inset=.25)], circle(.02, 6))
for a in (.3, 1.57, 2.84): m.tube(GOLD, [(math.cos(a) * .85, .2, Z0 + math.sin(a) * .95), (math.cos(a) * 1.05, .2, Z0 + math.sin(a) * 1.15)], .015, seg=5)
FELT = m.fit(S('felt', 'bjfelt', color='#c8a878'), -1.2, Z0, 1.2, Z0 + 1.3)
m.prism(FELT, half(1.2, 1.3, Z0), H - .04, .04)
pad = [(-.07, -.05), (-.08, 0), (-.06, .04), (0, .06), (.06, .04), (.08, 0), (.07, -.05)]
m.sweep(BLACK, [(x, H, z) for x, z in half(1.23, 1.33, Z0 + .02, 32)], pad)
m.box(WOOD, 0, H - .05, Z0 + .01, 2.6, .06, .05, .01)
# chip tray
m.box(S('brushed_metal'), 0, H - .01, Z0 + .2, .8, .03, .3, .008)
for i in range(10):
    m.tube(CHIPS[i % 6], [(-.34 + i * .075, H + .03, Z0 + .08), (-.34 + i * .075, H + .03, Z0 + .2 + R.random() * .12)], .022, seg=8)
# shoe and discard
m.box(LACQ, .75, H, Z0 + .22, .14, .1, .3, .01, ry=-.5); m.box(S('paper'), .72, H + .06, Z0 + .28, .09, .06, .14, 0, ry=-.5)
m.box(S('plastic', 'red', color='#8a1a1a'), -.75, H, Z0 + .2, .12, .06, .16, .01, ry=.4)
m.box(GOLD, 1.0, H, Z0 + .12, .12, .08, .03, .005)
m.build()

# chips and cards to scatter on a table
m = Model('chipset')
for i, (x, z) in enumerate(((0, 0), (.046, .01), (-.04, .025), (.01, -.047), (-.03, -.035))): stack(m, x, 0, z, R.randint(6, 22), i)
m.build()
m = Model('cards')
for i in range(3):
    with m.push(i * .04, .002 + i * .002, -i * .02, ry=R.uniform(-.3, .3)):
        m.box(S('paper'), 0, 0, 0, .064, .001, .089, 0); m.box(CHIPS[i % 2 * 2], 0, .001, 0, .02, .0005, .026, 0)
m.build()

# stool, seat at .6
m = Model('stool'); SEAT = S('leather', 'seat', color='#6a1a1c')
m.lathe(CHROME, [(0, 0), (.22, 0), (.21, .02), (.05, .06), (.03, .12), (.03, .52), (0, .52)], seg=16)
m.sweep(CHROME, ring(.18, .25, 16), circle(.012, 5), closed=True)
for i in range(3): a = TAU * i / 3; m.tube(CHROME, [(0, .25, 0), (math.cos(a) * .18, .25, math.sin(a) * .18)], .01, seg=4, caps=False)
m.lathe(SEAT, [(0, .5), (.2, .5), (.23, .54), (.22, .6), (.17, .62), (0, .625)], seg=18)
m.lathe(SEAT, [(.25, .62), (.27, .7), (.27, .88), (.24, .9), (.22, .88), (.22, .62), (.25, .62)], seg=12, a0=PI * .62, a1=PI * 1.38)
m.tube(CHROME, [(0, .52, -.15), (0, .66, -.25)], .015, seg=5)
m.build()

m = Model('stool_lo')
m.lathe(CHROME, [(.2, 0), (.04, .08), (.03, .52)], seg=8)
m.lathe(SEAT, [(.2, .5), (.23, .55), (.21, .62), (0, .62)], seg=10)
m.lathe(SEAT, [(.26, .62), (.26, .88), (.23, .88), (.23, .62)], seg=5, a0=PI * .65, a1=PI * 1.35)
m.build()

# craps table 1.8 x 4
m = Model('craps'); w, d = 1.8, 4.0
m.prism(WOOD, rrect(w - .1, d - .1, .4, 6), .55, .3, b=.02)
m.prism(WOOD, rrect(w - .6, d - .8, .3, 4), 0, .56, b=.02)
CF = m.fit(S('felt', 'craps', color='#1f6a44'), -.8, -1.9, .8, 1.9)
m.prism(CF, rrect(1.6, 3.8, .35, 6), .84, .02)
path = [(x, .86, z) for x, z in rrect(1.68, 3.88, .38, 6)]
m.sweep(BLACK, path, [(-.05, 0), (-.05, .2), (.05, .2), (.05, 0)], closed=True)
m.sweep(WOOD, [(x, 1.06, z) for x, _, z in path], [(-.1, 0), (-.1, .03), (-.06, .03), (-.05, .01), (.05, .01), (.06, .03), (.1, .03), (.1, 0)], closed=True)
m.sweep(GOLD, [(x, .6, z) for x, z in rrect(w - .1, d - .1, .4, 6)], circle(.015, 5), closed=True)
for i in range(14): stack(m, -.55 + (i % 3) * .05, .86, -.5 + (i // 3) * .06, R.randint(8, 20), i % 5)
for i in range(10): stack(m, R.uniform(-.3, .5), .86, R.choice((-1, 1)) * R.uniform(.6, 1.5), R.randint(2, 8), i % 5)
m.tube(WOOD, [(-.7, 1.1, .2), (.3, .88, 1.2)], .008, seg=4)
m.build()

# roulette 3.2 x 1.6
m = Model('roulette')
m.prism(WOOD, rrect(3.2, 1.6, .3, 5), .7, .22, b=.02)
m.prism(WOOD, rrect(2.4, .9, .2, 3), 0, .7, b=.02)
RF = m.fit(S('felt', 'roulfelt', color='#1f6a44'), -.5, -.7, 1.5, .7)
m.prism(RF, rrect(2.0, 1.4, .2, 4), .92, .02, x=.5)
m.sweep(BLACK, [(x, .95, z) for x, z in rrect(3.14, 1.54, .28, 5)], pad, closed=True)
m.lathe(WOOD, [(0, .9), (.55, .9), (.56, 1.02), (.5, 1.05), (.42, .98), (0, .98)], -1.0, 0, 0, seg=32)
m.build()
m = Model('wheel')
m.lathe(GOLD, [(0, 0), (.4, 0), (.4, .02), (.28, .03), (.12, .1), (.04, .12), (.03, .25), (.05, .28), (0, .32)], seg=24)
for i in range(24):
    a = TAU * i / 24
    m.box(CHIPS[0] if i % 2 else CHIPS[2], math.cos(a) * .33, .025, math.sin(a) * .33, .1, .012, .075, 0, ry=-a)
for i in range(4): a = TAU * i / 4; m.tube(GOLD, [(0, .2, 0), (math.cos(a) * .14, .22, math.sin(a) * .14)], .01, seg=4); m.ball(GOLD, math.cos(a) * .14, .22, math.sin(a) * .14, .02, sub=1)
m.build()

# slot machine, .72 wide. Screens are added in the view.
m = Model('slot')
m.box(LACQ, 0, 0, -.05, .7, .78, .55, 0)
m.box(CHROME, 0, .02, .23, .66, .1, .02, 0)
with m.push(ry=-PI / 2):
    m.slab(LACQ, [(-.33, .78), (.3, .78), (.36, .86), (.36, .9), (.12, .98), (.08, 1.55), (.14, 1.6), (.14, 1.95), (-.33, 1.95)], 0, .68, b=.012)
    for s in (-1, 1): m.tube(GLOW, [(.37, .88, s * .345), (.13, .99, s * .345), (.09, 1.55, s * .345), (.15, 1.6, s * .345), (.15, 1.96, s * .345)], .012, seg=3, caps=False)
m.box(CHROME, 0, .9, .25, .6, .03, .18, 0, rx=.3)
for i in range(4): m.box(GLOW, -.2 + i * .13, .93, .26, .08, .03, .05, 0, rx=.3)
m.lathe(GLOW, [(0, 0), (.06, 0), (.06, .08), (.04, .14), (0, .15)], 0, 1.95, -.1, seg=8)
m.build()

# casino column, 5.4 m
m = Model('column'); MARB = S('marble', 'col', color='#d8c0a0')
m.lathe(S('marble_dark'), [(0, 0), (.62, 0), (.62, .5), (.56, .56), (.56, .9), (0, .9)], seg=24)
m.lathe(GOLD, [(.56, .9), (.58, .95), (.5, 1.05), (.46, 1.1)], seg=24)
m.lathe(MARB, [(.46, 1.1), (.46, 4.3)], seg=48, flutes=16, depth=.06)
m.lathe(GOLD, [(.46, 4.3), (.52, 4.36), (.5, 4.42), (.6, 4.7), (.75, 4.85), (.75, 4.95), (0, 4.95)], seg=24)
for i in range(12):
    a = TAU * i / 12; m.ball(GLOW, math.cos(a) * .62, 4.72, math.sin(a) * .62, .03, sub=1)
m.build()

# tiered crystal chandelier hanging from the origin
def tiered(name, r, tiers, dens=1.0):
    m = Model(name)
    m.cyl(GOLD, 0, -.3, 0, r * .5, .3, seg=12)
    y = -.3
    for t in range(tiers):
        rr = r * (1 - t / (tiers + .6)); h = r * .32
        m.lathe(GOLD, [(rr, y - .06), (rr * 1.02, y - .03), (rr, y), (0, y)], seg=28)
        m.lathe(CRYSTAL, [(rr * .8, y - h), (rr * .85, y - .05)], seg=16)
        n = int(rr * 34 * dens)
        for i in range(n):
            a = TAU * i / n; L = h * (1.0 + .25 * (i % 2))
            x, z = math.cos(a) * rr, math.sin(a) * rr
            m.lathe(CRYSTAL, [(0, -L), (.018, -L * .85), (.012, -L * .5), (.016, -L * .3), (0, 0)], x, y - .05, z, seg=3, angle=10)
            if i % 3 == 0: m.ball(BULB, x * 1.02, y - .02, z * 1.02, .025, sub=1)
        y -= h
    gem(m, CRYSTAL, 0, y, 0, .08, .4)
    return m.build()

tiered('grand', 1.8, 4); tiered('tiered', 0.8, 3, .8)

# pit podium
m = Model('podium')
m.prism(WOOD, rrect(1.0, .7, .08), 0, 1.05, b=.02)
m.prism(S('marble_dark'), rrect(1.1, .8, .1), 1.05, .05, b=.01)
m.box(GOLD, 0, .2, .355, .7, .7, .01, .004); m.box(WOOD, 0, .25, .36, .6, .6, .01, .004)
m.box(LACQ, .2, 1.1, -.1, .4, .28, .04, .01, rx=-.2)
m.cyl(BRASS, -.3, 1.1, 0, .015, .35, seg=6); m.lathe(S('lampshade', double=1), [(.12, 1.38), (.08, 1.52)], -.3, 0, 0, seg=12)
m.build()

# stanchion
m = Model('stanchion')
m.lathe(BRASS, [(0, 0), (.17, 0), (.16, .03), (.04, .08), (.025, .15), (.025, .9), (.05, .95), (.03, 1.0), (0, 1.02)], seg=12)
m.build()

# =================================================================== lakebed
def boulder(m, mat, c, s, seed, sub=5, rough=.25, cuts=7, strata=.02):
    rnd = random.Random(seed); t = bmesh.new(); bmesh.ops.create_icosphere(t, subdivisions=sub, radius=1)
    o = Vector((seed * 7.3, seed * 3.1, seed * 5.7))
    planes = [(Vector((rnd.uniform(-1, 1), rnd.uniform(-.2, 1), rnd.uniform(-1, 1))).normalized(), rnd.uniform(.62, .85)) for _ in range(cuts)]
    for v in t.verts:
        p = v.co.copy()
        k = 1 + rough * noise.fractal(p * 1.2 + o, 1.0, 2.1, 5)
        k += rough * .25 * (noise.ridged_multi_fractal(p * 2.5 + o, 1, 2.2, 4, 1, 2) - 1)
        q = p * k
        for n, dd in planes:
            e = q.dot(n) - dd
            if e > 0: q -= n * e * .85
        q += p * (.03 * noise.noise(p * 9 + o) + strata * math.sin(q.y * 22 + noise.noise(p * 3 + o) * 3))
        v.co = Vector((q.x * s[0] + c[0], q.y * s[1] + c[1], q.z * s[2] + c[2]))
    bmesh.ops.delete(t, geom=[v for v in t.verts if v.co.y < -4], context='VERTS')
    m.raw(t, mat, smooth=True, angle=38)


ROCK = S('rock', 'big', color='#8a7464', scale=3)


def butte(m, mat, R0, H, seed, na=160, nh=48, stretch=1.35):
    """A weathered desert butte: talus skirt, stepped cliffs, vertical joints."""
    o = Vector((seed * 3.3, seed * 1.7, 0)); t = bmesh.new(); rings = []
    for j in range(nh + 1):
        v = j / nh; ring = []
        for i in range(na):
            a = TAU * i / na; d = Vector((math.cos(a), math.sin(a), 0))
            outline = 1 + .35 * noise.fractal(d * 1.1 + o, 1, 2, 3)
            # profile: wide skirt, steep cliff, shoulder, upper cliff, crown
            if v < .3: prof = 1.35 - v * 1.3
            elif v < .62: prof = .96 - (v - .3) * .25
            elif v < .7: prof = .88 - (v - .62) * 3
            elif v < .9: prof = .64 - (v - .7) * .5
            else: prof = .54 * (1 - (v - .9) / .1)
            q = Vector((d.x * 2.2, d.y * 2.2, v * 1.6)) + o
            joint = noise.ridged_multi_fractal(Vector((d.x * 4, d.y * 4, v * .8)) + o, 1, 2, 3, 1, 2) - 1
            ph = v * 7 + noise.noise(q * .7) * .8; ledge = .035 * (ph - math.floor(ph))
            fade = min(1, (1 - v) * 6)
            rr = R0 * prof * outline * (1 + .2 * noise.fractal(q, 1, 2.1, 5) + .1 * joint * (1 if v > .25 else .3) - (ledge if v > .3 else 0) * fade)
            rr = max(rr, .05)
            px, pz = d.x * rr / R0, d.y * rr / R0
            top = H * (1 + .3 * noise.noise(Vector((px * .8, pz * .8, 0)) + o * 2) * min(1, v * 1.5))
            y = -2 + (top + 2) * v + (noise.fractal(Vector((px * 3, pz * 3, v * 3)) + o, 1, 2, 3) * H * .06 if v > .2 else 0)
            ring.append(t.verts.new((d.x * rr * stretch + v * R0 * .15, y, d.y * rr)))
        rings.append(ring)
    for A, B in zip(rings, rings[1:]):
        for i in range(na): t.faces.new((A[i], B[i], B[(i + 1) % na], A[(i + 1) % na]))
    bmesh.ops.remove_doubles(t, verts=t.verts, dist=.01)
    bmesh.ops.recalc_face_normals(t, faces=t.faces)
    t.normal_update()
    if sum(f.normal.y for f in t.faces) < 0: bmesh.ops.reverse_faces(t, faces=t.faces)
    m.raw(t, mat, smooth=True, angle=50)


m = Model('bigrock')
butte(m, ROCK, 16, 32, 4, 200, 56)
with m.push(16, 0, 6, ry=1.2): butte(m, ROCK, 8, 15, 9, 80, 28, 1.1)
with m.push(-17, 0, -4, ry=2.5): butte(m, ROCK, 7, 11, 12, 80, 24, 1.2)
for i in range(18):
    a = R.uniform(0, TAU); d = R.uniform(19, 27); s = R.uniform(.5, 2.2)
    boulder(m, ROCK, (math.cos(a) * d * 1.3, s * .2, math.sin(a) * d), (s, s * .75, s * .9), 20 + i, 2, cuts=4, strata=0)
m.build()
m = Model('butte_lo'); butte(m, ROCK, 15, 30, 7, 64, 20, 1.6); m.build()

for i in range(2):
    m = Model(f'crag{i}'); boulder(m, S('rock', 'crag'), (0, .3, 0), (1.3, 1.0, 1.0), 40 + i, 3, cuts=6, strata=0); m.build()

# creosote bush
for i in range(2):
    m = Model(f'scrub{i}'); rnd = random.Random(i + 3); TW = S('bark', 'twig', color='#6a5a48', relief=False); SL = S('hedge', 'scrub', color='#6e6a48', relief=False, double=1)
    for j in range(16):
        a = rnd.uniform(0, TAU); e = rnd.uniform(.5, 1.4); L = rnd.uniform(.6, 1.2)
        d = Vector((math.cos(a) * math.cos(e), math.sin(e), math.sin(a) * math.cos(e)))
        mid = d * L * .5 + Vector((0, .1, 0)); tip = d * L
        m.tube(TW, [(0, 0, 0), tuple(mid), tuple(tip)], .012, seg=3, caps=False, radii=[.015, .01, .004])
        for q in range(5):
            p = mid.lerp(tip, q / 4) + Vector((rnd.uniform(-.1, .1), rnd.uniform(-.05, .1), rnd.uniform(-.1, .1)))
            n = Vector((rnd.uniform(-1, 1), rnd.uniform(0, 1), rnd.uniform(-1, 1))).normalized(); s1 = n.orthogonal().normalized() * .09; s2 = n.cross(s1)
            m.grid(SL, 1, 1, lambda u, v, p=p, s1=s1, s2=s2: tuple(p + s1 * (u - .5) * 2 + s2 * (v - .5) * 2 * (1 - u * .7)))
    m.build()

m = Model('fencepost'); FW = S('wood_dark', 'post', color='#4a3a2e', wear=2, dirt=1.5)
m.tube(FW, [(0, -.2, 0), (.02, .5, 0), (-.01, 1.0, .02), (.03, 1.45, .01)], .1, seg=7, radii=[.12, .11, .1, .09])
m.build()

# =================================================================== wedding
# chiavari chair
m = Model('chiavari')
for sx in (-1, 1):
    m.tube(WHITE, [(sx * .19, 0, .19), (sx * .19, .45, .18)], .014, seg=5, caps=False)
    m.tube(WHITE, [(sx * .19, 0, -.22), (sx * .19, .45, -.18), (sx * .18, .95, -.25)], .014, seg=5, caps=False)
    m.tube(WHITE, [(sx * .19, .2, .19), (sx * .19, .2, -.2)], .008, seg=4, caps=False)
m.tube(WHITE, [(-.19, .25, .19), (.19, .25, .19)], .008, seg=4, caps=False)
for y, z in ((.62, -.205), (.93, -.247), (.86, -.237)): m.tube(WHITE, [(-.185, y, z), (.185, y, z)], .012, seg=5, caps=False)
for i in range(5): m.tube(WHITE, [(-.12 + i * .06, .62, -.205), (-.12 + i * .06, .86, -.237)], .007, seg=4, caps=False)
m.box(WHITE, 0, .42, 0, .42, .03, .4, 0)
m.box(CLOTH, 0, .45, 0, .4, .04, .38, .015)
m.build()


def roseball(m, c, r, n, seed=0, lo=-1.0, size=None):
    """A ball of roses: a soft core under overlapping cards that the view paints with blooms."""
    rnd = random.Random(seed)
    m.ball(CORE, c[0], c[1], c[2], r * .8, sub=1 if r < .3 else 2)
    n = max(6, int(n * .75)); card = max(r * .75, (size or r * .3) * 2.6)
    for i in range(n):
        u = 1 - (1 - lo) * (i + .5) / n; a = i * 2.4; s = math.sqrt(max(0, 1 - u * u))
        d = Vector((math.cos(a) * s, u, math.sin(a) * s))
        jit = Vector((rnd.gauss(0, .35), rnd.gauss(0, .35), rnd.gauss(0, .35)))
        m.leafcard(PETAL, Vector(c) + d * r * rnd.uniform(.82, .95), d + jit, card * rnd.uniform(.85, 1.15), rnd.uniform(0, 6))


m = Model('roseball'); roseball(m, (0, 0, 0), .3, 46, 1, size=.085); m.build()
m = Model('rosedome'); roseball(m, (0, 0, 0), .22, 22, 2, lo=-.1, size=.075); m.build()
m = Model('posy'); roseball(m, (0, 0, 0), .12, 9, 3, lo=-.5, size=.06); m.build()

m = Model('flowerstand')
m.lathe(WHITE, [(0, 0), (.2, 0), (.2, .04), (.08, .1), (.04, .3), (.06, .6), (.03, .9), (.03, 1.3), (.12, 1.45), (.2, 1.55), (.18, 1.58), (0, 1.55)], seg=14)
roseball(m, (0, 1.82, 0), .34, 54, 4, size=.09)
m.build()

# banquet table with pleated cloth
m = Model('banquet')
m.lathe(CLOTH, [(.98, .02, 1), (.95, .4, .7), (.93, .74, .2), (.91, .78, 0), (0, .78, 0)], seg=64, flutes=16, depth=.05, angle=80)
m.build()

# tall centrepiece
m = Model('centre')
m.lathe(GOLD, [(0, 0), (.12, 0), (.1, .03), (.02, .1), (.015, .55), (.05, .62), (.16, .7), (0, .7)], seg=12)
roseball(m, (0, .86, 0), .24, 30, 5, size=.08)
m.build()

# place setting
m = Model('setting')
m.lathe(GOLD, [(0, 0), (.16, 0), (.17, .01), (0, .008)], seg=16)
m.lathe(S('ceramic'), [(0, .01), (.12, .01), (.135, .025), (0, .015)], seg=16)
m.box(S('linen', 'napkin', color='#c8b090'), 0, .02, 0, .1, .02, .16, .008)
m.lathe(S('glass'), [(0, 0), (.035, 0), (.005, .01), (.005, .1), (.04, .15), (.035, .22)], .17, 0, .12, seg=8)
m.build()


def swag(m, mat, a, b, sag, depth, n=16, folds=5):
    a, b = Vector(a), Vector(b); d = (b - a); side = Vector((-d.z, 0, d.x)).normalized()
    def f(u, v):
        k = math.sin(PI * u); p = a.lerp(b, u)
        return tuple(p + Vector((0, -sag * k - depth * (.25 + .75 * k) * v, 0)) + side * (.04 * math.sin(v * folds * TAU) + .08 * math.sin(v * PI)))
    m.grid(mat, n, folds * 2, f)


def tied(m, mat, x, z, top, w, inward, tie=1.2, n=18):
    """A curtain hanging from `top`, gathered at `tie` toward the post at x."""
    def f(u, v):
        y = top * (1 - v)
        g = math.exp(-((y - tie) / .9) ** 2) if y > tie else max(.45, 1 - (tie - y) * .5)
        ww = w * (1 - .85 * g)
        return (x + inward * u * ww, y, z + .07 * (1 - g * .5) * math.sin(u * 6 * TAU) + .05 * g)
    m.grid(mat, 24, n, f)


# arbor: posts at x +-2.2
m = Model('arbor'); top = 3.5
for s in (-1, 1):
    m.box(WHITE, s * 2.2, 0, 0, .5, .5, .5, .02)
    m.lathe(WHITE, [(.2, .5), (.2, .56), (.15, .62), (.13, top - .2), (.2, top - .1), (.2, top)], s * 2.2, 0, 0, seg=16)
    tied(m, DRAPE, s * 2.2 - s * .1, .2, top, 1.3, -s, 1.3)
    roseball(m, (s * 2.0, top - .05, .25), .42, 50, 6 + s, size=.11)
    roseball(m, (s * 2.1, 1.35, .32), .2, 18, 8 + s, size=.08)
    roseball(m, (s * 2.2, .7, .4), .36, 30, 10 + s, lo=-.3, size=.11)
m.box(WHITE, 0, top, 0, 5.2, .22, .4, .02)
m.box(WHITE, 0, top + .22, 0, 5.5, .1, .55, .02)
swag(m, DRAPE, (-2.2, top + .1, .3), (0, top + .1, .3), .25, .45)
swag(m, DRAPE, (0, top + .1, .3), (2.2, top + .1, .3), .25, .45)
roseball(m, (0, top + .05, .38), .32, 34, 12, size=.1)
for i in range(14):
    x = -2 + i * 4 / 13; roseball(m, (x, top + .3 + R.uniform(-.05, .1), .25), .13, 7, 30 + i, lo=-.6, size=.07)
m.build()

# wedding cake
m = Model('cake'); ICE = S('wax', 'icing', color='#f8f4ec', wear=0, dirt=0, imperfections=0)
m.lathe(CHROME, [(0, 0), (.2, 0), (.05, .05), (.05, .12), (.36, .14), (.36, .16), (0, .16)], seg=24)
y = .16
for i, r in enumerate((.32, .26, .2, .15, .1)):
    h = .17 - i * .012
    m.lathe(ICE, [(r, y), (r, y + h - .01), (r - .01, y + h), (0, y + h)], seg=28)
    m.lathe(GOLD, [(r + .004, y), (r + .004, y + .02)], seg=28)
    for j in range(3): a = i * 1.3 + j * .35; roseball(m, (math.cos(a) * r, y + h, math.sin(a) * r), .05, 4, i * 3 + j, lo=-.6, size=.04)
    y += h
roseball(m, (0, y + .05, 0), .1, 10, 50, lo=-.4, size=.05)
m.build()

# paper lantern
m = Model('globe')
m.lathe(S('lampshade', 'lantern'), [(0, -.2), (.1, -.18), (.18, -.1), (.2, 0), (.18, .1), (.1, .18), (0, .2)], seg=12, angle=80)
m.build()

# drum kit
m = Model('drums'); SH = S('lacquer', 'shell', color='#e8e0d0')
m.cyl(SH, 0, .3, 0, .28, .45, seg=18, rx=PI / 2); m.cyl(WHITE, 0, .3, .45, .27, .01, seg=18, rx=PI / 2)
m.cyl(SH, -.4, .55, -.3, .18, .15, seg=14); m.cyl(SH, .45, .3, -.3, .2, .35, seg=14)
for x in (-.17, .17): m.cyl(SH, x, .65, .05, .14, .2, seg=12, rx=-.4)
for x, y, z in ((-.6, 1.2, .1), (.65, 1.3, .2), (-.7, .9, -.4)):
    m.tube(CHROME, [(x, 0, z), (x, y, z)], .01, seg=4); m.lathe(BRASS, [(.02, .04), (.25, 0)], x, y, z, seg=14)
m.cyl(BLACK, 0, .45, -.8, .18, .08, seg=10); m.tube(CHROME, [(0, 0, -.8), (0, .45, -.8)], .02, seg=4)
m.build()
m = Model('amp'); m.box(BLACK, 0, 0, 0, .7, .6, .35, .02); m.box(S('fabric', 'grille', color='#8a8070'), 0, .06, .175, .6, .4, .01, 0); m.build()
m = Model('mic'); m.cyl(CHROME, 0, 0, 0, .14, .02, seg=10); m.tube(CHROME, [(0, 0, 0), (0, 1.45, 0), (0, 1.55, -.2)], .01, seg=4); m.ball(BLACK, 0, 1.56, -.22, .03, sub=1); m.build()
m = Model('keys'); m.box(LACQ, 0, .9, 0, 1.3, .1, .35, .01); m.box(WHITE, 0, 1.0, -.08, 1.1, .01, .14, 0)
for s in (-1, 1): m.tube(CHROME, [(s * .4, 0, 0), (-s * .4, .9, 0)], .015, seg=4)
m.build()

# wicker patio chair and fire bowl
m = Model('firebowl')
m.lathe(S('concrete', 'bowl', color='#6a645c', seams=False), [(0, 0), (.4, 0), (.42, .1), (.6, .25), (.66, .42), (.62, .46), (.52, .46), (.45, .36), (0, .36)], seg=32)
for i in range(26): a = R.uniform(0, TAU); d = R.uniform(0, .42); m.ball(S('rock', 'lava', color='#2a2624', relief=False), math.cos(a) * d, .38, math.sin(a) * d, .05, sub=1)
m.build()

m = Model('wicker'); WK = S('fabric', 'wicker', color='#3a3028', scale=2); CU = S('fabric', 'cush', color='#c8bca8')
m.box(WK, 0, .05, 0, 1.0, .25, .9, .03)
m.box(WK, 0, .05, -.4, 1.0, .8, .12, .03)
for s in (-1, 1): m.box(WK, s * .45, .05, 0, .12, .58, .9, .03)
m.cushion(CU, 0, .3, .05, .78, .16, .76, puff=.15, n=3)
m.cushion(CU, 0, .44, -.26, .76, .5, .16, puff=.3, n=3, rx=-.15)
m.build()

# desk chair for the study
m = Model('deskchair'); DL = S('leather', 'ox', color='#4a1814')
m.cushion(DL, 0, .36, 0, .62, .14, .58, puff=.15, n=3)
m.cushion(DL, 0, .45, -.28, .62, .8, .12, puff=.3, n=4, rx=-.1)
for s in (-1, 1): m.cushion(DL, s * .32, .4, -.05, .1, .28, .5, puff=.1, n=2)
m.cyl(WOOD, 0, .1, 0, .04, .28, seg=8)
for i in range(5): a = TAU * i / 5; m.tube(WOOD, [(0, .14, 0), (math.cos(a) * .32, .04, math.sin(a) * .32)], .025, seg=5)
m.build()

export('homecoming/kit.glb')
