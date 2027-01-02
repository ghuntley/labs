# Ships, boats and creatures. Noses point to -Y (game +Z).
from reg import *


def hull(m, mat, L, W, H, z=0, n=12, sheer=.3, flat=.3, y0=0, deck=None, pointed_stern=False):
    """Open boat hull along y."""
    def sec(t, k=1.0):
        y = y0 - L / 2 + L * t
        w = W / 2 * (math.sin(min(1, t / .55) * math.pi / 2) ** .8) * (1 - (.9 if pointed_stern else .35) * max(0, (t - .6) / .4) ** 1.5) + .02
        top = z + H + sheer * H * (abs(t - .55) * 2) ** 2; bot = z + H * .5 * max(0, 1 - t / .25) ** 2
        return y, w * k, top, bot
    def ring(t, k=1):
        y, w, top, bot = sec(t, k); out = []
        for i in range(9):
            a = i / 8 * math.pi; c = math.cos(a); s = math.sin(a)
            out.append((c * w, y, top - (top - bot) * min(1, s ** (1 - flat * .6) * 1.05)))
        return out
    rings = [ring(i / n) for i in range(n + 1)]
    m.sheet(mat, lambda u, v: _bil(rings, v, u), n, 8, uvr=(0, 0, L / 2.5, W / 2))
    if not pointed_stern:
        r = rings[-1]; m.wall(mat, [(p[0], p[2]) for p in r], .1, 0, r[0][1], 0)
    if deck:
        m.sheet(deck, lambda u, v: (lambda s: ((u * 2 - 1) * s[1] * .97, s[0], z + H * .8))(sec(.04 + v * .95)), 2, n, uvr=(0, 0, W / 2.5, L / 2.5))
    return sec


def _bil(rings, u, v):
    fi = v * (len(rings) - 1); i = min(int(fi), len(rings) - 2); fj = u * (len(rings[0]) - 1); j = min(int(fj), len(rings[0]) - 2)
    a = V(rings[i][j]).lerp(V(rings[i][j + 1]), fj - j); b = V(rings[i + 1][j]).lerp(V(rings[i + 1][j + 1]), fj - j)
    return a.lerp(b, fi - i)


def sail(m, mat, x, y, z, w, h, belly=1.0):
    m.rod(WOOD, (x - w / 2 - .3, y, z + h), (x + w / 2 + .3, y, z + h), .12, n=6)
    m.sheet(mat, lambda u, v: (x + (u - .5) * w * (1 + .1 * (1 - v)), y - belly * math.sin(u * math.pi) * math.sin(v * math.pi * .9 + .2), z + v * h), 6, 5, uvr=(0, 0, w, h))


@model(.6, False)
def ship(m):
    """The Consul's ebony ship."""
    E = M('gloss', '#15161a'); T = metal('#6a6e78')
    m.loft(E, [(-20, .2, .2, 0), (-16, 2.2, 1.8, 0), (-10, 4.2, 3.6, .3), (-2, 5.4, 4.6, .5, 2.4), (8, 5.6, 4.8, .5, 2.6), (15, 5, 4.4, .4, 2.6), (18, 4.2, 3.8, .3, 2.4)], 28)
    m.loft(M('glass', '#202838'), [(-15, 1.2, .6, 1.5), (-11, 2.8, 1.4, 2.9), (-6, 3.2, 1.5, 3.9), (-3, 2, .8, 4.4)], 16)
    for s in (-1, 1):
        m.prism(E, [(s * 4, -6), (s * 13, 10), (s * 13.5, 16), (s * 4, 14)], 1.0, z=-1, b=.3)
        m.loft(E, [[(s * 9 + math.cos(a) * r, y, -1 + math.sin(a) * r) for a in [i * .5236 for i in range(12)]] for y, r in ((2, .3), (6, 1.5), (16, 1.7), (18, 1.4))])
        m.cyl(BLUE, s * 9, 18, -1, 1.1, .2, n=12, rx=-90)
        m.box(T, s * 5.5, 4, .5, .2, 16, .25)
        for k in range(6): m.box(glow('#c08040'), s * 5.62, -1 + k * 2.2, 1.6, .1, 1.2, .35)
    m.side(E, [(4, 4), (14, 11), (18, 11), (17, 3)], .8, b=.2)
    m.lathe(T, [(3.6, 0), (3.9, 1.5), (3.4, 3), (2.8, 3), (2.6, 1)], 0, 17.5, .3, rx=-90)
    m.cyl(BLUE, 0, 18.6, .3, 2.7, .2, n=20, rx=-90)
    m.mark('engine', 0, 20, .3)


@model(.6, False)
def treeship(m):
    """The Yggdrasil, a kilometre of living tree."""
    r = random.Random(1); bk = M('bark', '#b09880', 12)
    m.lathe(bk, [(40, -300), (55, -250), (38, -150), (32, 0), (26, 150), (16, 300), (3, 420)], n=16, jit=.2)
    for i in range(44):
        u = i / 44; z = -160 + u * 540; a = i * 2.4; L = (230 * math.sin(min(1, u * 1.1 + .25) * math.pi * .95) + 40) * r.uniform(.8, 1.1)
        d = V((math.cos(a), math.sin(a), 0)); o = V((0, 0, z))
        pts = curve([o, o + d * L * .4 + V((0, 0, 10)), o + d * L * .8 + V((0, 0, 40)), o + d * L + V((0, 0, 80))], 3)
        m.tube(bk, pts, taper(len(pts), 14 * (1 - u * .6), 2), 6, cap=False)
        for k in (4, 7, 9):
            canopy(m, pts[k] + V((0, 0, 15)), 60 * (1 - u * .4), 9, 'oak', r, 60 * (1 - u * .3), .6, '#c0e0b0')
        if i % 2 == 0: m.ball(glow('#ffd890'), *(pts[5] - V((0, 0, 14))), 7, (1, 1, 1.3), 1)
        for k in range(3): m.ball(glow('#a0ffb0') if k % 2 else WARM, *(pts[3 + k * 2] + rv(r, 30)), 2.5, sub=1)
    canopy(m, (0, 0, 400), 70, 14, 'oak', r, 55, .8, '#c0e0b0')
    for i in range(9):
        a = i * .7; d = V((math.cos(a), math.sin(a), 0))
        c = d * 75 + V((0, 0, -250 - (i % 3) * 30)); m.ball(M('metal', '#8a8070', 8), *c, 34, sub=3)
        m.cyl(glow('#8060ff'), c.x, c.y, c.z - 36, 14, 6, n=12)
        pts = curve([d * 30 + V((0, 0, -280)), d * 70 + V((0, 0, -380)), d * 50 + V((0, 0, -520)), d * 90 + V((0, 0, -700))], 4)
        m.tube(glow('#3020a0') if i % 2 else glow('#1838a0'), pts, taper(len(pts), 7, .5), 5, cap=False)


@model(.5, False)
def warship(m):
    K = M('metal', '#40444c', 6)
    m.loft(K, [(-200, 2, 2, 0, 4), (-120, 22, 14, 0, 5), (60, 40, 26, 0, 5), (160, 46, 30, 0, 5), (190, 36, 24, 0, 5)], 16, False)
    for i in range(4):
        y = -80 + i * 60
        for s in (-1, 1):
            m.beam(K, (s * 20, y, 0), (s * 110, y + 20, 30 * (1 if i % 2 else -1)), 8, 10)
            m.box(K, s * 110, y + 20, 30 * (1 if i % 2 else -1) - 8, 14, 70, 16, 2)
            m.box(RED, s * 110, y - 16, 30 * (1 if i % 2 else -1), 4, 2, 4)
    m.box(K, 0, 80, 25, 20, 60, 30, 2, top=.7)
    for i in range(3): m.cyl(BLUE, (i - 1) * 24, 190, 0, 10, 4, n=12, rx=-90)
    for i in range(20): m.box(glow('#c0d0ff'), 0, -100 + i * 13, 0, 50 + i * 2.2, 3, 1.5)


@model(.6, False)
def dropship(m):
    K = M('metal', '#7a7c78', 1.5)
    m.loft(K, [(-12, 1.5, 1, 3, 4), (-8, 3.5, 2.6, 4, 5), (6, 4, 3, 4.2, 5), (11, 3.2, 2.4, 4.5, 5)], 16, False)
    m.loft(M('glass', '#101820'), [(-11.5, 1.2, .5, 4), (-8.5, 2.6, 1, 6), (-6, 2.6, .8, 6.6)], 8, False)
    for s in (-1, 1):
        m.box(K, s * 6, 2, 4.5, 5, 8, 1, .2)
        m.cyl(K, s * 9, 2, 2.5, 2, 5, 1.7, 12); m.cyl(glow('#ff8040'), s * 9, 2, 2.4, 1.5, .2, n=12)
        for y in (-6, 7): m.beam(DARK, (s * 3, y, 2), (s * 5, y, 0), .5); m.box(DARK, s * 5, y, 0, 1.6, 2.4, .3)
        m.side(K, [(6, 6), (10, 11), (12, 11), (11, 6)], .5, s * 2.5)
    m.box(glow('#ff8040'), 0, 11.05, 3.5, 4, .2, 2)


@model(.5, False)
def squid(m):
    """Ouster boarding craft."""
    K = M('metal', '#6a7078'); r = random.Random(3)
    m.loft(K, [(-9, .3, .3, 0), (-5, 2.2, 1.8, 0), (0, 3.2, 2.8, 0), (5, 3, 2.6, 0), (8, 2, 1.8, 0)], 18)
    m.ball(M('glass', '#402010'), 0, -4.5, 1.3, 1.5, (1, 1.5, .7), 3)
    for i in range(8):
        a = i * .785; d = V((math.cos(a), 0, math.sin(a)))
        pts = curve([d * 2 + V((0, 6, 0)), d * 4 + V((0, 10, 0)), d * 3.2 + V((0, 15, 0)), d * 5 + V((0, 19 + r.uniform(0, 3), 0))], 4)
        m.tube(STEEL if i % 2 else K, pts, taper(len(pts), .6, .05), 6)
    for i in range(6): m.torus(DARK, 0, -3 + i * 1.8, 0, 2.75 + min(i, 2) * .25, .12, 20, 4, rx=90)
    m.cyl(glow('#ff6020'), 0, 8, 0, 1.5, .3, rx=-90)
    m.mark('engine', 0, 9, 0)


@model(.5, False)
def skimmer(m):
    K = M('gloss', '#8a8e88'); K2 = M('metal', '#5a6058')
    m.loft(K, [(-5, .8, .3, 0, 3), (-3.5, 1.8, .7, 0, 4), (0, 2.2, .9, .1, 4), (3.5, 2, .8, .1, 4), (4.5, 1.5, .5, .2, 4)], 20)
    m.loft(M('glass', '#182028'), [(-3.2, 1, .3, .6, 3), (-1.8, 1.6, .8, .9, 3), (1.5, 1.6, .8, .9, 3), (2.8, 1.2, .3, .7, 3)], 16)
    for s in (-1, 1):
        m.loft(K2, [[(s * 2.7 + math.cos(a) * r, y, -.1 + math.sin(a) * r * .8) for a in [i * .5236 for i in range(12)]] for y, r in ((-2.5, .2), (-1.5, .7), (3.5, .7), (4.6, .5))])
        m.box(K2, s * 2.3, 1, -.2, 1, 3, .3); m.cyl(CYAN, s * 2.7, 4.6, -.1, .4, .1, n=10, rx=-90)
        m.box(WHITE, s * 1, -4.9, 0, .6, .3, .12)
    m.cyl(GOLD, 0, 3.4, .85, .5, .05, n=6)
    m.mark('engine', 0, 4.6, 0)


@model(.5, False)
def airship(m):
    S = M('cloth', '#d8ccb0', 4)
    prof = [(.5, -40), (5, -36), (9, -28), (11.5, -15), (12, 0), (11, 15), (8, 28), (4, 37), (.5, 42)]
    m.lathe(S, prof, 0, 0, 0, 28, rx=-90)
    for y, rr in ((-28, 9), (-15, 11.5), (0, 12), (15, 11), (28, 8)): m.torus(M('cloth', '#8a5a40'), 0, y, 0, rr + .05, .25, 28, 4, rx=90)
    for k in range(4):
        with m.at(ry=k * 90 + 45): m.side(M('cloth', '#8a3a2a', 3), [(24, 8), (36, 17), (42, 17), (40, 3)], .5)
    with m.at(z=-17):
        hull(m, M('planks', '#a08060'), 22, 5, 3, deck=DECK)
        m.box(WOOD, 0, 0, 2.4, 4, 12, 2.6, .1)
        for i in range(6): m.box(WARM, 0, -5 + i * 2, 3.3, 4.1, 1.2, .9)
        m.box(M('planks'), 0, 0, 5, 4.6, 13, .3)
    for y in (-8, -2, 4, 8):
        for s in (-1, 1): m.rod(DARK, (s * 2, y, -14), (s * 7, y * 1.6, -9), .08, n=4)
    for s in (-1, 1):
        m.rod(WOOD, (s * 2, 6, -14), (s * 6, 6, -14), .2); m.cyl(BRONZE, s * 6, 5, -14, .8, 3, rx=-90)
        m.box(WOOD, s * 6, 8.2, -16.5, .4, .1, 5); m.box(WOOD, s * 6, 8.2, -14.2, 5, .1, .4)


@model(.8, False)
def barge(m):
    """The Emporotic Girandole: a tug lashed among five barges."""
    for x, y in ((0, 0), (-5, 1), (5, 1), (-5, 14), (5, 14), (0, -13)):
        m.box(M('planks', '#8a7058'), x, y, -.6, 4.6, 12.5, 1.6, .15, top=(1.05, 1.04))
        m.box(DECK, x, y, 1, 4.4, 12.4, .1)
        if (x, y) != (0, 0):
            r = random.Random(int(x * 7 + y))
            for i in range(5): m.box(M('planks', r.choice(['#c0a080', '#a08868', '#907860'])), r.uniform(-1.2, 1.2), y + r.uniform(-4.5, 4.5), 1.1, 1.3, 1.3, 1.1, .04, rz=r.uniform(0, 40))
            m.ball(M('cloth', '#8a8060'), 0 + x, y + 3, 1.1, 1.8, (1, 1.3, .6), 2, flat=0)
    m.box(M('planks', '#c8b890'), 0, 1, 1.1, 3.6, 7, 2.6, .05)
    m.box(IRON, 0, 1, 3.7, 4.4, 8, .15, rx=3)
    for i in range(4): m.box(BLACK, 0, -1.5 + i * 1.7, 2.3, 3.7, 1, .8)
    m.cyl(RUST, 1, 3, 3.7, .35, 3.5); m.mark('stack', 1, 3, 7.3)


def _benares(m, full=True):
    W2 = M('wood', '#c08868'); sec = hull(m, W2, 44, 11, 4, -1.5, 16, .25, .8, deck=M('deck', '#e0c0a0'))
    for s in (-1, 1):
        pts = [(lambda q: (s * q[1], q[0], q[2]))(sec(i / 16)) for i in range(17)]
        m.tube(GOLD, pts, .12, 5); m.tube(W2, [V(p) + V((0, 0, 1)) for p in pts[2:]], .07, 5)
        for p in pts[2:]: m.rod(GOLD, p, V(p) + V((0, 0, 1)), .05, n=4)
    # stern pavilion
    m.box(W2, 0, 15, 1.7, 7, 8, 3.2, .1); m.box(GOLD, 0, 15, 4.9, 7.8, 8.8, .3, .1)
    m.lathe(M('gloss', '#a02020'), [(3.6, 5.2), (3.4, 6.2), (2.2, 7.6), (.6, 8.6), (.05, 10)], 0, 15, 0, 16)
    for i in range(4): m.box(WARM, 0, 12 + i * 2, 2.8, 7.1, 1.1, 1.4)
    m.box(WARM, 0, 10.95, 2.2, 2, .1, 2.2)
    # scarlet and gold awning
    for x in (-4, 4):
        for y in (-8, -1, 6): m.rod(GOLD, (x, y, 1.7), (x, y, 5.6), .09, n=6)
    for i in range(8):
        mat = M('sail', '#b02020' if i % 2 else '#d8a040')
        m.sheet(mat, lambda u, v, i=i: (-4.2 + (i + u) * 1.05, -8.5 + v * 15, 5.6 + 1.2 * math.cos((-4.2 + (i + u) * 1.05) / 4.2 * 1.57) - .25 * abs(math.sin(v * math.pi * 2))), 1, 8, uvr=(0, 0, 1, 12))
    m.spike(GOLD, (0, -21, 3), (0, -27, 7), .5, 6, bend=(0, 0, -1.5))


@model(.8, False)
def benares(m): _benares(m)


@model(.3, False)
def manta(m):
    S = M('gloss', '#2a3440')
    secs = []
    for i in range(17):
        x = i / 8 - 1; ax = abs(x); ch = 3.2 * (1 - ax) ** .8 + .15; th = .7 * (1 - ax) ** 2.5 + .03; yc = ax ** 1.3 * 2.2; zc = ax ** 2 * 1.0
        secs.append([(x * 7, yc + math.cos(a) * ch, zc + math.sin(a) * th) for a in [k * math.pi / 5 for k in range(10)]])
    m.loft(S, secs)
    m.tube(S, [(0, 3.5, 0), (0, 8, .2), (0, 13, 0)], [.25, .1, .01], 5)
    for s in (-1, 1): m.spike(S, (s * 1.2, -1.5, .1), (s * 1.4, -3.5, -.2), .3, 5)


@model(.8, False)
def windwagon(m):
    """A wooden galleon riding one gigantic wheel."""
    W2 = M('planks', '#b08860')
    sec = hull(m, W2, 40, 10, 6, 12, 16, .5, .5, deck=DECK)
    m.box(W2, 0, 14, 16.5, 8, 9, 4, .1); m.box(DECK, 0, 14, 20.5, 8.6, 9.6, .3)
    m.box(W2, 0, -13, 16.5, 6, 6, 2.5, .1)
    for i in range(5): m.box(WARM, 0, 10.5 + i * 1.7, 18, 8.1, .9, 1.2)
    for i in range(4): m.box(WARM, -2.7 + i * 1.8, 18.55, 18, 1, .1, 1.3)
    # the great wheel
    with m.at(0, 0, 8):
        m.torus(IRONM, 0, 0, 0, 8, .7, 48, 6, ry=90)
        for s in (-1, 1):
            m.torus(WOOD, s * 1.2, 0, 0, 7.6, .5, 40, 6, ry=90); m.torus(WOOD, s * 1.2, 0, 0, 4, .3, 24, 5, ry=90)
            for k in range(16):
                a = k * math.pi / 8; m.beam(WOOD, (s * 1.2, 0, 0), (s * 1.2, math.cos(a) * 7.6, math.sin(a) * 7.6), .35, .5)
            m.beam(IRONM, (s * 2, 0, 0), (s * 4, -5, 6), .6); m.beam(IRONM, (s * 2, 0, 0), (s * 4, 5, 6), .6)
        m.cyl(BRONZE, -2.4, 0, 0, 1.3, 4.8, ry=90)
        for k in range(32):
            a = k * math.pi / 16; m.cbox(WOOD, 0, math.cos(a) * 8, math.sin(a) * 8, 3, 1.2, .4, rx=math.degrees(a) + 90)
    for s in (-1, 1):  # outriggers
        m.beam(WOOD, (s * 4, 6, 14), (s * 14, 8, 2), .6); m.torus(IRONM, s * 14, 8, 2, 2, .3, 20, 5, ry=90)
    for y, h in ((-9, 30), (2, 36)):
        m.cyl(WOOD, 0, y, 16, .6, h, .25, 8)
        for k in range(3): sail(m, M('sail', '#f0e8d8'), 0, y - .8, 22 + k * h * .27, 18 - k * 4, h * .24, 2.2)
        for s in (-1, 1):
            for j in range(3): m.rod(plain('#302820'), (0, y, 16 + h * .8), (s * 4.8, y + j * 2 - 1, 18), .05, n=3)
    m.rod(WOOD, (0, -19, 19), (0, -30, 24), .4, .15)
    m.sheet(M('sail', '#f0e8d8'), lambda u, v: (math.sin(u * 3.14) * (1 - v), -29 + 19 * u * (1 - v) + 19 * v * .95, 24 + (1 - v) * 0 + v * 18 - u * 2 * (1 - v)), 4, 4, uvr=(0, 0, 8, 8))


@model(.6, False)
def tramcar(m):
    K = M('rust', '#c08060'); P = M('metal', '#a04030')
    m.box(P, 0, 0, 0, 4, 12, 1.4, .15); m.box(P, 0, 0, 3.2, 4.2, 12.2, .5, .2)
    m.box(M('glass', '#1a2028'), 0, 0, 1.4, 3.8, 11.8, 1.8)
    for i in range(7):
        for s in (-1, 1): m.box(P, s * 1.95, -5.9 + i * 1.966, 1.4, .15, .2, 1.8)
    for i in range(6): m.box(glow('#a06830'), 0, -4.9 + i * 1.966, 2.6, 3.84, 1.5, .4)
    m.tube(K, curve([(0, -2, 3.6), (0, -1, 6), (0, 0, 8)], 4), .25, 6); m.tube(K, curve([(0, 2, 3.6), (0, 1, 6), (0, 0, 8)], 4), .25, 6)
    m.box(K, 0, 0, 7.8, 1, 6, .8, .1)
    for i in range(4): m.cyl(DARK, -.6, -2.2 + i * 1.5, 8.9, .5, 1.2, n=10, ry=90)
    m.mark('cable', 0, 0, 9.3)


@model(.6)
def pylon(m):
    K = M('rust', '#907060', 2); H = 80
    for sx in (-1, 1):
        for sy in (-1, 1): m.beam(K, (sx * 10, sy * 10, -5), (sx * 2, sy * 2, H), 1.2)
    for i in range(10):
        z0, z1 = i * 8, i * 8 + 8; w0, w1 = 9.5 - i * .75, 9.5 - (i + 1) * .75
        for k in range(4):
            with m.at(rz=k * 90):
                m.beam(K, (-w0, -w0, z0), (w1, -w1, z1), .4); m.beam(K, (w0, -w0, z0), (-w1, -w1, z1), .4); m.beam(K, (-w1, -w1, z1), (w1, -w1, z1), .5)
    m.box(K, 0, 0, H, 30, 3, 3); m.ball(RED, 0, 0, H + 5, 1, sub=1)


@model(.3, False)
def mat(m):
    """Hawking mat."""
    def f(u, v): return ((u - .5) * 1.6, (v - .5) * 2.6, .04 * math.sin(v * 6) + .05 * (abs(u - .5) * 2) ** 2)
    m.sheet(M('cloth', '#a02828', .5), f, 6, 10, uvr=(0, 0, 3, 5))
    for i in range(5):
        for j in range(8):
            if (i + j) % 2 == 0: m.sheet(M('cloth', '#e0b050' if (i * j) % 3 else '#3050a0', .5), lambda u, v, i=i, j=j: V(f(.1 + (i + .5 + (u - .5) * (1 - abs(v - .5) * 2) * .9) * .16, .06 + (j + v) * .11)) + V((0, 0, .012)), 1, 2, False)
    for s in (0, 1):
        m.tube(glow('#ff7030'), [V(f(s, k / 10)) for k in range(11)], .012, 4)
        m.tube(glow('#ff7030'), [V(f(k / 6, s)) for k in range(7)], .012, 4)
        for k in range(12): m.rod(plain('#e0d0b0'), f(k / 11, s), V(f(k / 11, s)) + V((0, .12 if s else -.12, -.02)), .01, n=3)


@model(.6, False)
def boat(m):
    """The Ginnie Paul."""
    sec = hull(m, M('planks', '#d8d0c0'), 11, 3.6, 1.8, -.7, 12, .4, .4, deck=DECK, pointed_stern=True)
    m.tube(M('plain', '#2a4a7a'), [(lambda q: (q[1], q[0], q[2]))(sec(i / 12)) for i in range(13)] + [(lambda q: (-q[1], q[0], q[2]))(sec(i / 12)) for i in range(12, -1, -1)], .08, 4)
    m.box(M('planks', '#c0a080'), 0, 1, .7, 2, 2.6, 1.3, .08); m.box(WARM, 0, 1, 1.4, 2.05, 1.6, .35)
    m.cyl(WOOD, 0, -1.2, .7, .14, 11, .07, 8); m.rod(WOOD, (0, -1.2, 2.6), (0, 4.5, 2.8), .08)
    m.sheet(M('sail', '#d8c0a0'), lambda u, v: (.7 * math.sin(u * 3.14) * (1 - v * .7), -1.1 + u * 5.4 * (1 - v * .75), 2.8 + v * 8), 5, 6, uvr=(0, 0, 5, 8))
    m.sheet(M('sail', '#b06040'), lambda u, v: (.5 * math.sin(u * 3.14) * (1 - v), -5.3 + u * 3.6 * (1 - v) + v * 3.8, 1.8 + v * 8), 4, 5, uvr=(0, 0, 3, 8))


@model(.5, False)
def catamaran(m):
    for s in (-1, 1):
        with m.at(s * 2, 0, 0): hull(m, plain('#e8e4dc'), 8, 1, 1, -.4, 8, pointed_stern=True)
    m.box(DECK, 0, 0, .6, 4.4, 4, .15); m.cyl(WOOD, 0, -.5, .6, .1, 10, .05)
    m.sheet(M('sail', '#f0f0e8'), lambda u, v: (.5 * math.sin(u * 3.14) * (1 - v), -.4 + u * 3.5 * (1 - v), 1.8 + v * 8.5), 4, 5)


@model(.2, False)
def dolphin(m):
    S = M('gloss', '#5a6878'); B = M('gloss', '#b8c0c8')
    m.loft(S, [(-1.5, .03, .03, -.05), (-1.25, .07, .06, -.05), (-1.1, .16, .16, 0), (-.7, .27, .3, .02), (-.1, .3, .34, .03), (.6, .2, .25, .02), (1.1, .08, .13, 0), (1.35, .04, .05, 0)], 16)
    m.loft(B, [(-1.1, .1, .08, -.08), (-.6, .24, .2, -.1), (0, .26, .22, -.11), (.6, .14, .14, -.08)], 12)
    m.side(S, [(-.2, .3), (.25, .72), (.35, .7), (.3, .3)], .05, b=.02)
    for s in (-1, 1):
        m.prism(S, [(s * .2, -.6), (s * .6, -.25), (s * .55, -.15), (s * .2, -.35)], .04, z=-.15, b=.015)
        m.prism(S, [(0, 1.25), (s * .45, 1.55), (s * .4, 1.65), (0, 1.5)], .04, z=-.02, b=.015)


@model(.2, False)
def hawk(m):
    S = M('plain', '#5a4030')
    m.ball(S, 0, 0, 0, .3, (.6, 1.6, .6), 2)
    for s in (-1, 1): m.prism(S, [(0, -.25), (s * .7, -.3), (s * 1.3, .1), (s * .7, .25), (0, .25)], .03, z=0, ry=s * -10)
    m.prism(S, [(-.1, .3), (.1, .3), (.25, .8), (-.25, .8)], .03)


@model(.5, False)
def saurian(m):
    S = M('rock', '#5a7a58', .5)
    secs = [(-11, .4, .35, 9), (-10, .8, .7, 9.1), (-9, .7, .8, 8.8), (-7.5, .9, 1.1, 7), (-5.5, 1.5, 1.8, 5.2), (-3, 2.6, 2.7, 4.6), (0, 3, 3, 4.8), (3, 2.6, 2.6, 4.6), (6, 1.5, 1.6, 3.8), (10, .7, .7, 2.6), (14, .1, .1, 1.6)]
    c = curve([(y, w, h) for y, w, h, z in secs], 3); cz = curve([(y, z, 0) for y, w, h, z in secs], 3)
    m.loft(S, [(p.x, max(p.y, .05), max(p.z, .05), q.y) for p, q in zip(c, cz)], 14)
    for s in (-1, 1):
        for y in (-2.8, 2.8): m.tube(S, curve([(s * 1.8, y, 4.5), (s * 2.5, y, 2.2), (s * 2.5, y - .2, -.5)], 3), taper(7, 1.2, .8), 8)
        m.ball(glow('#c0ff40'), s * .75, -10, 9.4, .12, sub=1)
    for p, q in list(zip(c, cz))[6:-3:2]: m.spike(M('plain', '#8a8060'), (0, p.x, q.y + p.z - .2), (0, p.x + .4, q.y + p.z + .3 + p.z * .3), .15 + p.z * .15, 4, .5)


@model(.3, False)
def avatar(m):
    """Datumplane presence."""
    G = M('crystal', '#30a0c0')
    m.loft(G, [(-2, .02, .02, 0), (0, .6, .3, 0), (1, .3, .2, 0)], 4, False)
    for s in (-1, 1): m.prism(G, [(s * .4, -.2), (s * 2.2, 1.2), (s * .4, .8)], .06)
    m.torus(glow('#ffd040'), 0, .6, 0, 1, .04, 24, 4, rx=90)


@model(.3, False)
def phage(m):
    K = M('gloss', '#101014')
    m.ball(K, 0, 0, 0, 1.5, sub=1, smooth=False)
    for i in range(14):
        z = 1 - 2 * (i + .5) / 14; a = i * 2.4; r = math.sqrt(1 - z * z); d = V((r * math.cos(a), r * math.sin(a), z))
        m.spike(K, d, d * 3.6, .5, 4)
    m.ball(RED, 0, -1.3, 0, .6, sub=2)


@model(.5, False)
def swarmcity(m):
    """Ouster globular city."""
    r = random.Random(4)
    for k in range(6): m.torus(STEEL, 0, 0, 0, 60, 1.5, 48, 5, rx=k * 30, ry=k * 55)
    m.torus(M('metal', '#a0a0a0', 5), 0, 0, 0, 90, 5, 64, 8, rx=70)
    m.ball(glow('#ffd8a0'), 0, 0, 0, 14, sub=3)
    for i in range(60):
        d = rv(r).normalized() * 60; m.ball(glow(r.choice(['#ffd090', '#90ffc0', '#a0c0ff'])), *d, r.uniform(1.5, 4), sub=1)
    for i in range(8):
        d = rv(r).normalized(); m.rod(STEEL, d * 14, d * 60, 1, n=5); canopy(m, d * 40, 14, 6, 'oak', r, 12, 1)


@model(.5, False)
def farcaster(m):
    """The orbital farcaster containment sphere."""
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=1, radius=60)
    es = [(e.verts[0].co.copy(), e.verts[1].co.copy()) for e in bm.edges]; vs = [v.co.copy() for v in bm.verts]; bm.free()
    for a, b in es: m.rod(STEEL, a, b, 2.5, n=6)
    for v in vs: m.ball(DARK, *v, 6, sub=1); m.ball(RED, *(v * 1.1), 2, sub=1)
    m.ball(M('crystal', '#6040c0'), 0, 0, 0, 30, sub=3)
    m.torus(GOLD, 0, 0, 0, 80, 3, 64, 6, rx=80)


@model(.6)
def tank(m):
    K = M('metal', '#6a6a58')
    m.loft(K, [(-4, 1.8, .3, 1, 6), (-2.5, 2.2, .8, 1.3, 6), (3, 2.2, .8, 1.3, 6), (3.8, 2, .5, 1.4, 6)], 12, False)
    m.loft(K, [(-1.2, .8, .3, 2.5, 5), (-.4, 1.4, .55, 2.6, 5), (1.8, 1.4, .55, 2.6, 5), (2.3, 1, .4, 2.6, 5)], 12, False)
    m.rod(DARK, (0, -1, 2.7), (0, -6, 2.8), .18, .13)
    for s in (-1, 1): m.box(DARK, s * 2.3, .3, .3, .9, 6.5, 1.1, .3); m.box(CYAN, s * 2.3, .3, .25, .6, 5.5, .1)
