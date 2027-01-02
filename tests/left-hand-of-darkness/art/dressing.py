# Set pieces for particular moments: the parade, the burning village, broken ice, the border and the creation myth.
from reg import *
from props import banner
from nature import ice_mass, snowcap


@model(0, False)
def bunting(m):
    """Pennants strung across a street 18 m wide."""
    r = random.Random(4); cols = ['#c8a020', '#a02a20', '#2e5a8a', '#3a7a3a', '#d8d0c0']
    f = lambda t: (-9 + 18 * t, 0, 9 - 2.2 * math.sin(t * math.pi))
    m.tube(plain('#3a3028'), [f(i / 16) for i in range(17)], .02, 4, cap=False)
    for i in range(30):
        x, _, z = f((i + .5) / 30); c = cols[(i + r.randint(0, 1)) % 5]
        m.sheet(M('banner', c), lambda u, v, x=x, z=z: (x + (u - .5) * .5 * (1 - v * .95), 0, z - v * .7), 1, 2, two=False)


@model(0, False)
def standardHand(m):
    """A banner carried in procession; grip at the origin."""
    m.cyl(WOOD, 0, 0, -1, .025, 4.2, .02, 6); m.ball(GOLD, 0, 0, 3.25, .07, sub=1)
    banner(m, 0, -.05, 3.0, .8, 1.5, '#a02a20', '#e8c060')


@model(.5)
def throng(m):
    """A rank of onlookers, cheap enough to line a whole street."""
    r = random.Random(7); cols = ['#7a2a24', '#2e4a6a', '#3a5a3a', '#8a6a30', '#5a3a5a', '#6a5038', '#4a4a50', '#8a8478']
    for i in range(14):
        row = i % 2; x = (i // 2 - 3) * .75 + row * .35 + r.uniform(-.1, .1); y = row * .7 + r.uniform(-.1, .1); h = r.uniform(.88, 1.05)
        c = cloth(r.choice(cols)); skin = plain(r.choice(['#8a5a40', '#7a4e38', '#9a6a4c']))
        with m.at(x, y, 0, r.uniform(-20, 20), s=h):
            m.lathe(c, [(.26, .25), (.24, .6), (.17, .95), (.2, 1.25), (.17, 1.38), (.07, 1.45)], n=8, s=(1, .7, 1))
            for s in (-1, 1): m.cyl(plain('#2a2420'), s * .1, 0, 0, .06, .3, n=5)
            m.ball(skin, 0, 0, 1.56, .11, (.9, 1, 1.15), 1); m.ball(plain('#1e1612'), 0, .03, 1.6, .12, (.95, 1, 1.1), 1)
            m.torus(fur('#6a5a48'), 0, 0, 1.42, .13, .05, 8, 4)
            up = r.random() < .35
            for s in (-1, 1):
                if up and s > 0: m.tube(c, [(.18, 0, 1.33), (.3, -.05, 1.6), (.32, -.1, 1.9)], .05, 5); m.ball(skin, .32, -.1, 1.95, .045, sub=1)
                else: m.tube(c, [(s * .19, 0, 1.33), (s * .25, -.02, 1.05), (s * .24, -.1, .82)], .05, 5)


@model()
def ruin(m):
    """A cottage with its roof fallen in and fire in the shell."""
    r = random.Random(3); W, D = 6, 8; stone = M('rubble', '#6a625c'); char = M('timber', '#2a2420')
    def wallrun(x0, y0, x1, y1, n):
        for i in range(n):
            t0, t1 = i / n, (i + 1) / n
            ax, ay, bx, by = x0 + (x1 - x0) * t0, y0 + (y1 - y0) * t0, x0 + (x1 - x0) * t1, y0 + (y1 - y0) * t1
            h = 1.2 + 2.6 * (noise.noise(V((ax * .4, ay * .4, 1))) + .5)
            L = math.hypot(bx - ax, by - ay)
            m.box(stone, (ax + bx) / 2, (ay + by) / 2, -.5, L + .05, .6, h + .5, rz=math.degrees(math.atan2(by - ay, bx - ax)), top=(.9, .9))
    wallrun(-W / 2, -D / 2, -1, -D / 2, 2); wallrun(1, -D / 2, W / 2, -D / 2, 2)
    wallrun(W / 2, -D / 2, W / 2, D / 2, 6); wallrun(W / 2, D / 2, -W / 2, D / 2, 5); wallrun(-W / 2, D / 2, -W / 2, -D / 2, 6)
    m.wall(stone, [(-W / 2, 0), (W / 2, 0), (W / 2, 3.5), (.6, 6.5), (-.4, 5.2), (-W / 2, 3)], .6, 0, D / 2, -.3)
    for i in range(5):
        y = -3 + i * 1.5
        for s in (-1, 1):
            if r.random() < .7: m.beam(char, (s * W / 2, y, 3), (s * r.uniform(.2, 1.5), y + r.uniform(-.3, .3), r.uniform(4.5, 6.5)), .2)
    for i in range(8): m.beam(char, (r.uniform(-2.5, 2.5), r.uniform(-3, 3), .1), (r.uniform(-2.5, 2.5), r.uniform(-3, 3), r.uniform(.5, 2.5)), .22)
    m.box(M('lava'), 0, 0, -.2, W - .6, D - .6, .5)
    for i in range(10): m.rock(stone, r.uniform(-4.5, 4.5), r.uniform(-5.5, 5.5), 0, r.uniform(.3, .7), (1.2, 1, .7), i, 1)


@model()
def pyre(m):
    """Burning wreckage in the road."""
    r = random.Random(8); char = M('timber', '#302820')
    for i in range(9):
        a = r.uniform(0, 6.28); L = r.uniform(1, 1.8)
        m.beam(char, (math.cos(a) * L, math.sin(a) * L, 0), (math.cos(a + 2.5) * .4, math.sin(a + 2.5) * .4, r.uniform(.4, 1.3)), r.uniform(.12, .22))
    m.ball(M('lava'), 0, 0, 0, 1.1, (1, 1, .3), 2, jit=.2)


@model(.5)
def iceHole(m):
    """Black water where the lake ice has broken, ringed with tilted shards."""
    r = random.Random(5)
    edge = lambda a: 1.25 * (1 + .3 * noise.noise(V((math.cos(a) * 1.3, math.sin(a) * 1.3, 4))))
    pts = [(math.cos(a) * edge(a), math.sin(a) * edge(a) * 1.2) for a in [k / 20 * 6.283 for k in range(20)]]
    m.prism(M('pool'), pts, .05, z=.02)
    for k in range(20):
        a = k / 20 * 6.283; e = edge(a) + .25
        x, y = math.cos(a) * e, math.sin(a) * e * 1.2
        sh = [(-.4, -.25), (.35, -.3), (.45, .2), (0, .4), (-.35, .25)]
        k = r.uniform(.5, 1.1); m.prism(M('ice', '#e0ecf8'), [(p * k, q * k) for p, q in sh], .1, x, y, -.03, .02, rz=math.degrees(a) + 90 + r.uniform(-30, 30), rx=r.uniform(-10, 14))
        if k % 3 == 0: m.ball(SNOW, x * 1.4, y * 1.4, 0, .4, (1.3, 1, .25), 1, jit=.2, seed=k)
    for k in range(7):
        a = r.uniform(0, 6.28); d = r.uniform(.7, 1.0)
        m.prism(ICE, [(-.2, -.15), (.25, -.1), (.1, .2), (-.15, .15)], .06, math.cos(a) * d, math.sin(a) * d * 1.2, .05, rz=r.uniform(0, 360))
    # cracks running out
    for k in range(9):
        a = k * .7 + r.uniform(0, .4); p = V((math.cos(a) * 1.6, math.sin(a) * 1.9, .04))
        for j in range(4):
            a += r.uniform(-.5, .5); q = p + V((math.cos(a), math.sin(a), 0)) * r.uniform(.6, 1.2)
            m.tube(plain('#1a2a38'), [p, q], [.018 - j * .004, .014 - j * .003], 3, flat=.2, up=(0, 0, 1)); p = q


@model()
def wallRun(m):
    """Twelve metres of garden wall."""
    m.box(RED, 0, 0, -.5, 12, .8, 3.6); m.box(ASHLAR, 0, 0, 3.1, 12.2, 1.1, .2, .03); m.box(ASHLAR, 0, 0, -.2, 12.1, 1.0, .6)
    for x in (-6, -2, 2, 6): m.box(RED, x, 0, -.5, .7, 1.15, 3.9); m.box(ASHLAR, x, 0, 3.4, .9, 1.35, .25, .04); m.ball(ASHLAR, x, 0, 3.85, .25, sub=1)


@model()
def hedge(m):
    r = random.Random(2)
    m.box(plain('#1e2a18'), 0, 0, 0, 3.8, .8, 1.0, .2)
    for i in range(40):
        p = V((r.uniform(-2, 2), r.uniform(-.5, .5), r.uniform(.3, 1.15))); a = r.uniform(0, 6.28)
        m.card(M('leaf', '#a0b090'), p, (math.cos(a) * .5, math.sin(a) * .5, 0), (0, .2, .5), LEAF['serem'], (p.x, 0, .3), .5, .9)


@model()
def borderGate(m):
    """The guards' post on the border."""
    m.box(PLANK, 0, 0, -.5, 4, 3.5, 3.3); m.gable(SLATE, 0, 0, 2.8, 4, 3.5, 1.6, .4, .15, PLANK)
    m.box(WARM, -.8, -1.78, 1.3, .9, .05, .8); m.box(TIMBER, .9, -1.78, 0, 1, .08, 2.1)
    m.cyl(TIMBER, 4, -1, 0, .08, 7, .06, 6); banner(m, 4.6, -1, 6.8, 1.1, 1.6, '#8a1a1a', '#c8a040')
    for i in range(4):
        x = -4 - i * 1.6
        m.beam(TIMBER, (x - .6, -2.5, -.2), (x + .6, -1.5, 1.5), .12); m.beam(TIMBER, (x + .6, -2.5, -.2), (x - .6, -1.5, 1.5), .12)
    m.beam(TIMBER, (-3.5, -2, .7), (-9.5, -2, .7), .14)


@model(.6)
def iceGiant(m):
    """One of the three shapes in the wall of the first cleft: a bowed, shrouded column of ice 30 m tall."""
    I = M('ice', '#e8f2ff'); o = V((3.3, 1.1, 0))
    prof = [(0, 6.5), (.2, 5.6), (.45, 4.6), (.62, 5.4), (.72, 6.2), (.78, 4.2), (.82, 2.2), (.88, 2.7), (.95, 2.4), (1, .3)]
    def rad_(v):
        for (a, ra), (b, rb) in zip(prof, prof[1:]):
            if v <= b: t = (v - a) / (b - a); t = t * t * (3 - 2 * t); return ra + (rb - ra) * t
        return .3
    def f(u, v):
        a = u * 6.283; r = rad_(v); c, s_ = math.cos(a), math.sin(a)
        fold = (1 - abs(noise.noise(V((c * 2.2, s_ * 2.2, v * 1.5)) + o))) * 1.3 * (1 - v * .6)
        r = r + fold - .6 + .5 * noise.fractal(V((c * 3, s_ * 3, v * 8)) + o, 1, 2, 3)
        bow = max(0, v - .5) ** 2 * 22
        return (c * r * 1.15, s_ * r * .75 - bow, -3 + v * 34)
    m.sheet(I, f, 64, 48, two=False, uvr=(0, 0, 6, 6))
    r = random.Random(3)
    for i in range(18):
        u = r.uniform(.55, .95); p = V(f(u, .74))
        m.spike(I, p, p - V((0, 0, r.uniform(2, 6))), r.uniform(.2, .4), 5, smooth=True)


@model()
def hearthRing(m):
    r = random.Random(1)
    for i in range(10):
        a = i * .628; m.rock(ROCK, math.cos(a) * .7, math.sin(a) * .7, .05, .22, (1.2, 1, .8), i, 1, i * 40)
    for i in range(5):
        a = i * 1.257; m.rod(M('bark', '#403830'), (math.cos(a) * .5, math.sin(a) * .5, .05), (0, 0, .6), .06, .04, 6)
    for i in range(12): m.ball(glow(r.choice(['#a02808', '#c84010'])), r.uniform(-.3, .3), r.uniform(-.3, .3), .06, .06, (1.3, 1, .6), 1)


@model()
def kiosk(m):
    """A street kiosk in Mishnory."""
    m.box(gloss('#5a6a70'), 0, 0, 0, 2.6, 2, 2.6, .05); m.box(CONC, 0, 0, 2.6, 3.2, 2.6, .25, .05)
    m.box(glow('#c8a878'), 0, -1.01, 1.1, 2, .04, 1.0); m.box(STEEL, 0, -1.2, 1.0, 2.4, .4, .06)
    for i in range(4): m.box(plain(['#8a3a2a', '#c8b890', '#3a5a7a', '#6a7a4a'][i]), -.8 + i * .5, -1.2, 1.06, .35, .25, .08)
    m.box(glow('#d8c890'), 0, -1.31, 2.65, 2.4, .04, .15)
    with m.detail():
        m.box(DARK, 0, 0, 0, 2.66, 2.06, .15, .02); m.box(PLATE, .5, .3, 2.85, .9, .7, .4, .03); m.rod(IRONM, (-1, .6, 2.85), (-1, .6, 4.2), .025, .01, 5)
        m.box(gloss('#7a3a2a'), 0, -1.6, 2.35, 2.6, .8, .05, .01, rx=15)
        for s in (-1, 1): m.box(STEEL, s * 1.31, 0, .3, .03, 1.2, 1.9, .01); m.box(DARK, s * 1.03, -1.03, 1.05, .06, .06, 1.1)


@model()
def planter(m):
    r = random.Random(6)
    m.box(CONC, 0, 0, 0, 3, 1.2, .7, .05); m.box(M('mud'), 0, 0, .7, 2.7, .9, .02)
    for i in range(3): canopy(m, (i - 1, 0, 1.2), .6, 10, 'serem', r, .6)
    with m.detail():
        m.box(M('concrete', '#909090'), 0, 0, 0, 3.08, 1.28, .12, .02)
        for i in (-1, 0, 1):
            for s in (-1, 1): m.box(M('concrete', '#b0b0b0'), i * .95, s * .605, .2, .8, .04, .38, .01)


@model()
def bench(m):
    for i in range(3): m.box(PLANK, 0, -.15 + i * .15, .45, 2, .12, .05)
    for i in range(2): m.box(PLANK, 0, .25, .65 + i * .18, 2, .04, .12)
    for s in (-1, 1): m.box(IRONM, s * .8, 0, 0, .06, .45, .45); m.box(IRONM, s * .8, .27, .4, .06, .05, .55)


@model()
def boneHouse(m):
    """Edondurath's house, suggested by leaning ribs of ice over a wall of stacked slabs."""
    r = random.Random(3); R = 6.5
    for i in range(16):
        a = i / 16 * 6.283 + .2
        if abs(math.atan2(math.sin(a + 1.5708), math.cos(a + 1.5708))) < .3: continue
        x, y = math.cos(a) * R, math.sin(a) * R
        pts = curve([(x, y, -.5), (x * 1.02, y * 1.02, 2.5), (x * .8, y * .8, 5.2), (x * .4, y * .4, 7), (x * .08, y * .08, 7.6)], 5)
        m.tube(M('ice', '#d0d8e0'), pts, taper(len(pts), .42, .12), 8, jit=.15)
        for j in range(4):
            b = a + .2 + (j % 2) * .1
            if abs(math.atan2(math.sin(b + 1.5708), math.cos(b + 1.5708))) < .4: continue
            ice_mass(m, math.cos(b) * (R - j * .3), math.sin(b) * (R - j * .3), j * .6 - .1, 1.6, .45, .8, i * 4 + j, math.degrees(b) + 90 + r.uniform(-8, 8), (0, 0), .9, 2, M('ice', '#b8c4d0'), rough=.12, cuts=5)
    m.torus(M('ice', '#d0d8e0'), 0, 0, 7.4, .8, .25, 16, 6)
    for i in range(10): snowcap(m, math.cos(i * .63) * 7.3, math.sin(i * .63) * 7.3, -.3, 2, (1.4, 1, .4), i)
