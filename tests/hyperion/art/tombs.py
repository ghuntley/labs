from reg import *

SAND = M('pale', '#e0d0b8', 1.5)
SAND2 = M('blocks', '#d0b898', 1.5)


@model(1.5)
def sphinx(m):
    """The Sphinx: a crouching mass with swept wings. Faces -Y."""
    S = M('pale', '#c8b098', 2)
    m.box(SAND2, 0, 0, -2, 34, 78, 5, .4)
    m.box(SAND2, 0, 0, 3, 30, 72, 2, .3)
    m.stairs(SAND2, 0, -46, 0, 12, 10, .5, .9)
    # body
    m.loft(S, [(-24, 9, 9, 13, 3), (-16, 11.5, 12, 16, 3), (-4, 11, 10, 14, 3), (12, 10.5, 9, 13, 3), (24, 11.5, 10, 13.5, 3), (31, 8, 7, 11, 2.5), (34, 3, 3, 9)], 24)
    for s in (-1, 1):
        m.loft(S, [[(s * 9 + x, y, 5 + z) for x, z in ((-3.5, 0), (3.5, 0), (3.2, h * .7), (1.5, h), (-1.5, h), (-3.2, h * .7))] for y, h in ((-37, 2.5), (-34, 4), (-24, 5), (-16, 9), (-10, 14))], smooth=True)
        for k in range(4): m.ball(S, s * 9 - 2.4 + k * 1.6, -37, 6.3, 1.1, (0.8, 1.4, 1.1), 2)
        m.ball(S, s * 10, 22, 12, 8, (.5, 1.3, 1), 3)
    # neck and an alien, neither human nor leonine head
    m.loft(S, [[(math.cos(a) * w, y + math.sin(a) * d, z) for a in [i * .314 for i in range(20)]] for z, y, w, d in ((18, -18, 9.5, 8), (25, -20, 7.5, 7), (30, -22, 6, 6.5))])
    for k in range(5): m.torus(SAND2, 0, -19.5 - k * .5, 22 + k * 1.8, 8.6 - k * .55, .6, 20, 5)
    m.loft(S, [(-38, .8, 1.2, 31, 3), (-33, 3.6, 3.6, 32.5, 3.5), (-27, 6.2, 6, 34.5, 3.5), (-20, 6.8, 6.5, 35, 3), (-13, 4, 4.5, 34)], 16, smooth=False)
    m.loft(SAND2, [(-36, .6, .6, 28.6, 3), (-30, 3.4, 1.6, 29, 3), (-24, 5, 2.5, 29.5, 3)], 8, smooth=False)
    for s in (-1, 1):
        m.cbox(BLACK, s * 4.3, -31.5, 35.2, 1.2, 5, 1.1, rz=s * 28, rx=12)
        m.cbox(glow('#a06020'), s * 4.75, -31.7, 35.2, .6, 3, .35, rz=s * 28, rx=12)
        m.cbox(SAND2, s * 4.6, -31, 36.6, 2.4, 7, 1.2, b=.3, rz=s * 28, rx=14)
        for k in range(4):  # swept crest blades
            m.spike(S if k % 2 else SAND2, (s * (3 + k), -24 + k * 2, 39 - k * 2.5), (s * (8 + k * 3), -6 + k * 2, 50 - k * 6), 2.2, 4, .4, bend=(s * 2, 0, 3))
        m.wall(SAND2, [(s * 5.5, 36), (s * 8, 35), (s * 11, 22), (s * 7, 21)], 5, 0, -22, 0, .4)
    m.spike(SAND2, (0, -30, 38), (0, -14, 50), 2.4, 4, .4, bend=(0, -2, 4))
    # entrance
    m.wall(BLACK, [(-3.5, 5), (3.5, 5), (2.2, 14), (-2.2, 14)], 2, 0, -24.3, 0)
    m.wall(glow('#1a0c04'), [(-2.6, 5), (2.6, 5), (1.6, 12.8), (-1.6, 12.8)], .2, 0, -25.35, 0)
    for s in (-1, 1): m.wall(SAND2, [(s * 3.5, 5), (s * 6, 5), (s * 4.5, 16), (s * 2.2, 14)], 4, 0, -25, 0, .2)
    m.box(SAND2, 0, -25, 14, 10, 4.4, 2.4, .3)
    # wings: layered blades sweeping up and back
    for s in (-1, 1):
        root = V((s * 9, -10, 22))
        lead = curve([root, (s * 20, -8, 34), (s * 30, 4, 44), (s * 36, 22, 52), (s * 38, 40, 56)], 5)
        m.tube(S, lead, taper(len(lead), 3.2, .3), 10, flat=.8)
        N = 15
        def fdir(t): return V((s * (.15 + .5 * t), 1, -.75 + .75 * t)).normalized()
        def flen(t): return 16 + 26 * math.sin(t * 2.6 + .3)
        def fat(t): return lead[min(len(lead) - 1, int(2 + t * (len(lead) - 4)))]
        m.sheet(S, lambda u, v: fat(u) + fdir(u) * flen(u) * .7 * v + V((0, 0, 3 * v * (1 - v))), 14, 4, uvr=(0, 0, 6, 3))
        for i in range(N):
            t = i / (N - 1); a = lead[int(2 + t * (len(lead) - 4))]
            L = 16 + 26 * math.sin(t * 2.6 + .3)
            d = V((s * (.15 + .5 * t), 1, -.75 + .75 * t)).normalized()
            for layer in range(2):
                LL = L * (1 if layer == 0 else .55); o = a + V((s * .8 * layer, 0, 1.2 * layer))
                mid = o + d * LL * .5 + V((0, 0, 2))
                pts = curve([o, mid, o + d * LL], 3)
                m.tube(S if layer == 0 else SAND2, pts, [w * (1 + t * .4) for w in (2.6, 3.8, 4, 3.8, 3, 1.8, .1)], 6, flat=.25, up=(s, 0, .6), smooth=False)
    m.mark('door', 0, -27, 5)


@model(1)
def jadetomb(m):
    J = M('crystal', '#1f7a52'); J2 = M('gloss', '#1d5a44')
    m.prism(SAND2, ngon(17, 6, 0, 1.5), 4, z=-2, b=.3)
    m.prism(J2, ngon(14, 6, 0, 1.5), 3, z=2, b=.3, top=.95)
    m.prism(J, ngon(11, 6, 0, 1.5), 12, z=5, top=.8)
    m.prism(J2, ngon(9.6, 6, 0, 1.5), 1.5, z=17)
    m.prism(J, ngon(8.5, 6, 0, 1.5), 9, z=18.5, top=.45)
    m.prism(J, ngon(3.8, 6, 0, 1.5), 12, z=27.5, top=.02)
    for i, (x, y) in enumerate(ngon(11, 6, 0, 1.5)):
        m.prism(J2, ngon(1.3, 6), 16, x, y, 4, top=.6)
        m.prism(J, ngon(.9, 6), 6, x, y, 20, top=.02)
        m.beam(J2, (x * 1.25, y * 1.2, 2), (x * .85, y * .85, 17), 1.4, 2)
    for k in range(5): m.prism(J2, ngon(11.2 - k * .42, 6, 0, 1.5), .35, z=7 + k * 2.2)
    m.wall(BLACK, [(-2.5, 5), (2.5, 5), (2.5, 10), (0, 13), (-2.5, 10)], 3, 0, -13.5, 0)
    m.stairs(SAND2, 0, -30, 0, 8, 10, .5, .8)


@model(1)
def obelisk(m):
    O = M('marble', '#3a3c48', 3); G = glow('#a0c0ff')
    for i in range(4): m.box(SAND2, 0, 0, -2 + i * 1.5 if i else -2, 22 - i * 4, 22 - i * 4, 3.5 if i == 0 else 1.5, .2)
    m.box(O, 0, 0, 4, 9, 9, 46, .3, top=.62)
    m.box(M('crystal', '#8090c0'), 0, 0, 50, 5.6, 5.6, 9, top=.02)
    for k in range(4):
        with m.at(rz=k * 90):
            for j in range(14):
                z = 8 + j * 3; w = 4.5 - (z - 4) / 46 * 1.71
                m.box(G, 0, -w - .02, z, .25 + (j % 3) * .5, .1, 1.6 if j % 2 else .5)
            m.wall(BLACK, [(-1.6, 4), (1.6, 4), (1.6, 9), (0, 10.5), (-1.6, 9)], .4, 0, -4.45, 0)


@model(1.5)
def monolith(m):
    """The Crystal Monolith."""
    C = M('crystal', '#6a58a0'); C2 = M('glass', '#4a4068')
    m.box(SAND2, 0, 0, -2, 30, 22, 4, .3)
    m.prism(C, [(-9, -5), (9, -5), (11, 0), (9, 5), (-9, 5), (-11, 0)], 70, z=2, top=.86)
    m.prism(C2, [(-7.7, -4.3), (7.7, -4.3), (9.5, 0), (7.7, 4.3), (-7.7, 4.3), (-9.5, 0)], 10, z=72, top=.3)
    r = random.Random(3)
    for i in range(18):
        a = r.uniform(0, 6.28); d = r.uniform(11, 17); h = r.uniform(4, 16)
        with m.at(math.cos(a) * d, math.sin(a) * d * .7, 0, math.degrees(a), 0, r.uniform(10, 35)):
            m.prism(C if i % 2 else C2, ngon(h * .16, 6), h, top=.8); m.prism(C, ngon(h * .128, 6), h * .3, z=h, top=.02)
    for k in range(8): m.box(C2, 0, 0, 10 + k * 8, 22.5 - k * .33, 1, .6)
    m.box(BLACK, 0, -5, 2, 5, .6, 9)


@model(1.5)
def palace(m):
    """The Shrike Palace: a cathedral of blades and flying buttresses."""
    D = M('castle', '#6a6468', 1.5); K = metal('#4a4448'); G = glow('#801008')
    m.box(D, 0, 0, -2, 40, 70, 5, .3)
    m.box(D, 0, 0, 3, 16, 56, 26, .3)
    m.gable(K, 0, 0, 29, 16, 56, 14, .5, .8, D)
    for i in range(8):
        y = -26 + i * 7.4
        for s in (-1, 1):
            m.box(D, s * 16, y, 3, 3, 3, 20, .2, top=.7)
            m.spike(K, (s * 16, y, 23), (s * 16, y, 34), 1.2, 4)
            m.tube(D, curve([(s * 16, y, 18), (s * 13, y, 25), (s * 8, y, 27)], 4), 1.0, 6, flat=1.6)
            m.tube(K, curve([(s * 16, y, 12), (s * 12, y, 17), (s * 8, y, 18)], 3), .6, 5)
            m.spike(K, (s * 8, y, 28), (s * 13, y, 40), .9, 4, bend=(s * 2, 0, -2))
            if i < 7: m.wall(G, [(-1.2, 0), (1.2, 0), (1.2, 10), (0, 14), (-1.2, 10)], .3, s * 8.05, y + 3.7, 10, rz=90)
        m.spike(K, (0, y, 42), (0, y + 2, 50 + (i % 2) * 5), .8, 4)
    for s in (-1, 1):
        m.box(D, s * 10, -30, 3, 8, 8, 44, .3, top=.75)
        m.cyl(K, s * 10, -30, 47, 4, 26, .05, 4, rz=45)
        for k in range(4):
            a = k * 1.5708 + .785; m.spike(K, (s * 10 + math.cos(a) * 4, -30 + math.sin(a) * 4, 40), (s * 10 + math.cos(a) * 8, -30 + math.sin(a) * 8, 54), .8)
        for k in range(3): m.box(G, s * 10, -34 + k * .3, 14 + k * 11, 1.2, .4, 7)
    m.cyl(K, 0, 8, 36, 5, 40, .05, 8)
    for k in range(8):
        a = k * .785; m.spike(K, (math.cos(a) * 4, 8 + math.sin(a) * 4, 44), (math.cos(a) * 11, 8 + math.sin(a) * 11, 58), .9, bend=(0, 0, -3))
    m.wall(D, [(-8, 3), (8, 3), (8, 30), (0, 46), (-8, 30)], 3, 0, -29, 0)
    m.arch(K, 0, -31, 3, 7, 9, 1.4, 2, 12, pointed=.8)
    m.wall(G, [(-3.5, 3), (3.5, 3), (3.5, 12), (0, 18), (-3.5, 12)], .3, 0, -30.6, 0)
    m.cyl(G, 0, -30.4, 25, 3.5, .4, n=16, rx=90)
    m.torus(K, 0, -30.8, 25, 3.6, .5, 24, 6, rx=90)


@model(1.5)
def cavetombs(m):
    r = random.Random(2)
    for i in range(9): m.rock(M('cliff', '#d0a888'), -40 + i * 10, 8 + r.uniform(0, 4), 10, 12, (1, .8, 1.8), 40 + i)
    for i, x in enumerate((-16, 0, 16)):
        m.box(SAND2, x, -3, -1, 11, 8, 13, .4)
        m.wall(BLACK, [(-2.5, 0), (2.5, 0), (2, 6), (0, 8), (-2, 6)], 1, x, -7, 0)
        m.wall(glow('#184040'), [(-1.8, 0), (1.8, 0), (1.4, 5.5), (0, 7), (-1.4, 5.5)], .2, x, -7.55, 0)
        for s in (-1, 1): m.cyl(SAND, x + s * 4, -7.5, 0, .9, 10, .7, 10)
        m.box(SAND, x, -7, 10, 12, 3, 1.6, .2)


@model(.5, False)
def thornTree(m):
    """The Tree of Pain, two hundred metres of steel thorns."""
    r = random.Random(13); S = M('chrome', '#8a8c94')
    for i in range(7):
        a = i * .9
        pts = [V((math.cos(a + k * .5) * (9 - k * 1.1), math.sin(a + k * .5) * (9 - k * 1.1), k * 22 - 5)) for k in range(9)]
        c = curve(pts, 3); m.tube(S, c, taper(len(c), 6, .3), 6, smooth=False)
    def limb(p, d, L, R, depth):
        pts = [p]; d = d.normalized()
        for k in range(4):
            d = (d + rv(r, .18) + V((0, 0, .1))).normalized(); pts.append(pts[-1] + d * L / 4)
        m.tube(S, pts, taper(5, R, .05), 5 if depth else 4, cap=False, smooth=False)
        for k in range(1, 4):
            for j in range(3):
                o = pts[k].lerp(pts[k + 1], j / 3); t = (d * .6 + rv(r, 1.2)).normalized()
                m.tube(S, [o, o + t * (R * 5 + 5)], [max(R * .45, .5), .02], 3, False, cap=False)
        if depth:
            for k in range(3): limb(pts[1 + k], d + rv(r, .8) + V((0, 0, .2)), L * .55, R * .55, depth - 1)
    for i in range(14):
        a = i * 2.4; z = 45 + i * 9; L = 80 - abs(i - 4) * 5
        limb(V((0, 0, z)), V((math.cos(a), math.sin(a), .3 + i * .05)), L, 4 - i * .18, 2 if i % 2 == 0 else 1)


@model(1.5)
def keep(m):
    """Chronos Keep."""
    D = M('castle', '#8a8088', 2); K = M('slate', '#606068', 2); r = random.Random(1)
    m.rock(M('cliff', '#807880', 2), 0, 10, -10, 60, (1.3, 1, .8), 3, 4)
    m.box(D, 0, 0, 20, 90, 50, 50, 1)
    m.box(D, 0, 5, 70, 50, 36, 40, 1)
    m.gable(K, 0, 5, 110, 36, 50, 22, 1, 1.5, D, rz=90)
    for x, y, h, rr in ((-45, -25, 110, 10), (45, -25, 95, 10), (-45, 25, 90, 9), (45, 25, 120, 9), (0, 10, 150, 11), (-22, -26, 80, 6), (22, -26, 80, 6)):
        m.cyl(D, x, y, 10, rr, h, rr * .9, 16); m.cyl(D, x, y, 10 + h, rr * 1.15, 5, n=16); m.cyl(K, x, y, 15 + h, rr * 1.2, rr * 3.2, .2, 16)
        for k in range(int(h / 16)):
            m.box(WARM if r.random() < .5 else BLACK, x, y - rr * .93, 40 + k * 16, 1.6, 1, 6)
    for i in range(9):
        x = -36 + i * 9; m.box(D, x, -27, 20, 3, 6, 46, top=(1, .3))
        if i < 8: m.wall(glow('#c06030') if i % 3 == 0 else BLACK, [(-2, 0), (2, 0), (2, 14), (0, 19), (-2, 14)], 1, x + 4.5, -25.2, 42)
    for i in range(5): m.wall(glow('#8060c0'), [(-2.5, 0), (2.5, 0), (2.5, 20), (0, 27), (-2.5, 20)], 1, -16 + i * 8, -13.2, 78)
    for i in range(30): m.box(D, -43.5 + i * 3, -24.5, 70, 1.6, 1.5, 2.5)


