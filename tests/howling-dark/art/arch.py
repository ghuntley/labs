# Architecture. Wall modules are 4 m wide with their back on y=0, facing -Y.
from reg import *

HULLD = M('hull', '#8a9098'); HULLM = M('hull', '#c0c4c8'); ONX = M('onyx', '#ffffff'); STONE = M('granite', '#b0b0b8'); PALE = M('white', '#f0ece4')


def column(m, x, y, z, h, r=.5, mat=MARBLE, flutes=True):
    m.box(mat, x, y, z, r * 2.8, r * 2.8, r * .6, r * .08)
    if flutes:
        n = 32; rings = []
        for t, k in ((0, 1), (.5, .97), (1, .84)):
            rings.append([(x + math.cos(a) * r * k * (1 if i % 2 else .9), y + math.sin(a) * r * k * (1 if i % 2 else .9), z + r * .6 + t * (h - r * 1.6)) for i, a in [(i, i * 2 * math.pi / n) for i in range(n)]])
        m.loft(mat, rings, sharp=80)
    else: m.cyl(mat, x, y, z + r * .6, r, h - r * 1.6, r * .85, 12)
    m.lathe(mat, [(r * .85, 0), (r * 1.3, r * .5), (r * 1.4, r * .6)], x, y, z + h - r, 12)
    m.box(mat, x, y, z + h - r * .4, r * 3, r * 3, r * .4)


def figure(m, mat, s=1.0, wings=False, arms='down', robe=True):
    """A carved robed figure, 2 m at s=1."""
    with m.at(s=s):
        if robe: m.lathe(mat, [(.42, 0), (.36, .3), (.27, .8), (.2, 1.1), (0, 1.15)], n=16, jit=.12, s=(1, .8, 1))
        else:
            for k in (-1, 1): m.tube(mat, [(k * .14, 0, 0), (k * .13, -.02, .5), (k * .1, 0, 1.0)], [.07, .09, .12], 8)
        m.loft(mat, [(.95, .2, .14, 0), (1.2, .19, .13, 0), (1.45, .25, .15, 0), (1.58, .24, .12, 0), (1.65, .08, .08, 0), (1.75, .07, .07, 0)], 12, axis='z')
        m.ball(mat, 0, -.01, 1.85, .12, (1, 1.1, 1.25), 2)
        for k in (-1, 1):
            if arms == 'up': pts = [(k * .24, 0, 1.52), (k * .5, -.05, 1.8), (k * .6, -.1, 2.2)]
            elif arms == 'fwd': pts = [(k * .24, 0, 1.52), (k * .3, -.25, 1.3), (k * .12, -.45, 1.3)]
            else: pts = [(k * .25, 0, 1.52), (k * .32, 0, 1.2), (k * .3, -.08, .92)]
            m.tube(mat, curve(pts, 3), taper(7, .08, .05), 8)
            if wings:
                for i in range(7):
                    a = rad(80 - i * 17); L = 1.5 - i * .12
                    o = V((k * .15, .15, 1.45)); d = V((k * math.cos(a), .25, math.sin(a))).normalized()
                    m.spike(mat, o, o + d * L, .16, 4, .25)


# ------------------------------------------------------------------ ship interiors
@model()
def bulkhead(m):
    m.box(HULLD, 0, -.1, 0, 4, .2, 4)
    m.side(HULLM, [(0, 0), (-.5, 0), (-.5, .3), (-.3, .6), (-.3, 3.0), (-.9, 4), (0, 4)], .5, x=-1.75, b=.03)
    m.box(HULLM, .25, -.22, .9, 3.0, .08, 1.9, .03)
    m.box(DARK, .25, -.27, 1.0, 2.6, .02, .5)
    for i in range(6): m.box(STEEL, .25, -.29, 1.05 + i * .075, 2.5, .02, .03)
    m.box(glow('#c8d8f0'), .25, -.27, 2.55, 2.4, .03, .08)
    m.rod(STEEL, (-1.5, -.3, 3.3), (2, -.3, 3.3), .07); m.rod(BRASS, (-1.5, -.3, 3.5), (2, -.3, 3.5), .04)


@model()
def blastdoor(m):
    for s in (-1, 1):
        m.wall(HULLM, [(s * 1.6, 0), (s * 2.3, 0), (s * 2.3, 4), (s * 1.2, 4), (s * 1.6, 3.0)][::s], .7, y=-.35, b=.04)
        m.box(M('metal', '#c0c0c0'), s * .8, -.15, 0, 1.58, .3, 3.2, .03)
        for i in range(3): m.box(plain('#b08a20'), s * .8, -.31, .4 + i * 1.0, 1.2, .02, .12)
    m.box(HULLM, 0, -.35, 3.2, 4.6, .7, .8, .04); m.box(glow('#e08030'), 0, -.71, 3.5, 1.4, .02, .15)
    m.box(DARK, 2.0, -.72, 1.2, .25, .05, .35); m.box(GREEN, 2.0, -.75, 1.3, .15, .02, .12)


@model()
def impwall(m):
    """Black and brass panelling of a Legion ship."""
    m.box(ONX, 0, -.1, 0, 4, .2, 6)
    m.box(EBONY, -1.8, -.3, 0, .4, .5, 6, .03)
    for z in (.5, 5.2): m.box(BRASS, -1.8, -.3, z, .5, .6, .2, .02)
    m.box(BRASS, .2, -.22, 0, 3.6, .06, .25); m.box(BRASS, .2, -.25, 5.5, 3.6, .2, .15)
    m.arch(BRASS, .2, -.24, .8, 2.2, 2.4, .08, .08, 12)
    m.box(M('velvet', '#701018'), .2, -.21, .8, 2.2, .03, 2.4)
    m.cyl(M('velvet', '#701018'), .2, -.2, 3.2, 1.1, .03, n=20, rx=90)
    m.cyl(GOLD, .2, -.24, 3.1, .4, .04, n=16, rx=90)
    for i in range(12):
        a = i * math.pi / 6; m.spike(GOLD, (.2 + math.cos(a) * .4, -.27, 3.1 + math.sin(a) * .4), (.2 + math.cos(a) * .8, -.27, 3.1 + math.sin(a) * .8), .07, 4, .4)
    m.box(WARM, -1.8, -.57, 2.2, .12, .04, .8)


@model()
def impdoor(m):
    m.arch(BRASS, 0, -.3, 0, 3.2, 3.2, .4, .6, 14, pointed=.4)
    m.box(EBONY, 0, -.1, 0, 3.4, .2, 5.6); m.box(BRASS, 0, -.22, 0, .06, .04, 5)
    for s in (-1, 1):
        for i in range(3): m.box(BRASS, s * .8, -.22, .5 + i * 1.1, 1.0, .03, .05)


@model()
def gantry(m):
    """Hangar wall bay, 8 m wide and 16 tall."""
    m.box(HULLD, 0, -.2, 0, 8, .4, 16)
    m.box(M('metal', '#d0d0d0'), -3.6, -1, 0, .8, 2, 16, .05)
    for z in (5, 10):
        m.box(M('deck'), 0, -1.5, z, 8, 2.6, .2); m.rod(plain('#b08a20'), (-4, -2.75, z + 1.2), (4, -2.75, z + 1.2), .04, n=6)
        for i in range(5): m.cyl(DARK, -4 + i * 2, -2.75, z + .2, .03, 1, n=4)
        m.box(glow('#c0d0ff'), .4, -.5, z + 3.5, 5, .1, .2)
    m.beam(DARK, (-3.2, -.6, 5.2), (3.6, -.6, 10), .3); m.beam(DARK, (-3.2, -.6, 10.2), (3.6, -.6, 15), .3)
    m.box(plain('#a08020'), .4, -.42, 0, 6, .05, .4)


@model()
def truss(m):
    """Ceiling girder 20 m long."""
    for z in (0, 1.6): m.box(DARK, 0, 0, z, 20, .4, .3)
    for i in range(10): m.beam(DARK, (-10 + i * 2, 0, .2 if i % 2 else 1.7), (-8 + i * 2, 0, 1.7 if i % 2 else .2), .2)
    for x in (-6, 0, 6): m.box(glow('#d0dcff'), x, 0, -.15, 2, .5, .12)


@model()
def catwalk(m):
    m.box(M('deck'), 0, 0, -.2, 4, 12, .2)
    for s in (-1, 1):
        m.rod(STEEL, (s * 1.95, -6, 1.05), (s * 1.95, 6, 1.05), .04, n=6); m.rod(DARK, (s * 1.95, -6, .55), (s * 1.95, 6, .55), .025, n=4)
        for i in range(7): m.cyl(DARK, s * 1.95, -6 + i * 2, 0, .035, 1.05, n=6)
        m.box(DARK, s * 1.6, 0, -.8, .3, 12, .6)
        for i in range(3): m.box(glow('#ff8030'), s * 1.8, -4 + i * 4, 0, .1, .6, .03)


@model()
def cellbars(m):
    m.box(DARK, 0, 0, 0, 4, .15, .15); m.box(DARK, 0, 0, 3.4, 4, .15, .2)
    for i in range(17): m.cyl(STEEL, -2 + i * .25, 0, 0, .025, 3.5, n=6)


# ------------------------------------------------------------------ Kharn's works
@model()
def concwall(m):
    C = M('concrete', '#a8a8a4')
    m.box(C, 0, -.15, 0, 4, .3, 6)
    m.side(C, [(0, 0), (-1.1, 0), (-.6, 4.5), (-1.4, 6), (0, 6)], .7, x=-1.65, b=.04)
    m.box(M('concrete', '#8a8a88'), .35, -.32, 1, 2.6, .06, 3.4, .03)
    m.box(glow('#ffd8a0'), .35, -.36, 4.7, 1.6, .06, .1); m.box(DARK, .35, -.4, 4.8, 1.8, .2, .1)


@model()
def throne(m):
    """Kharn's seat on a stepped dais, fed by cables."""
    for i in range(4): m.cyl(ONX, 0, 0, i * .2, 4.2 - i * .6, .2, n=8)
    m.torus(GOLD, 0, 0, .8, 2.4, .04, 8, 4)
    with m.at(z=.8):
        m.box(ONX, 0, .08, 0, 1.2, .64, .42, .04); m.box(M('velvet', '#8a2a18'), 0, .06, .42, .96, .56, .08, .03)
        m.wall(ONX, [(-.7, 0), (.7, 0), (.8, 2.5), (0, 4.2), (-.8, 2.5)], .3, y=.5, b=.05)
        m.wall(BRONZE, [(-.56, .66), (.56, .66), (.61, 2.42), (0, 3.72), (-.61, 2.42)], .04, y=.34)
        m.wall(M('velvet', '#3a1410'), [(-.48, .74), (.48, .74), (.52, 2.38), (0, 3.5), (-.52, 2.38)], .04, y=.31)
        for s in (-1, 1): m.box(ONX, s * .6, .05, 0, .2, .8, .74, .04); m.ball(GOLD, s * .6, -.36, .78, .1)
        for i in range(9):
            a = rad(20 + i * 17.5); m.spike(GOLD, (math.cos(a) * .6, .6, 2.2 + math.sin(a) * .6), (math.cos(a) * 2.6, .7, 2.2 + math.sin(a) * 2.8), .12, 4, .4)
    r = random.Random(7)
    for i in range(12):
        a = rad(r.uniform(10, 170)); c, s = math.cos(a), math.sin(a)
        m.tube(gloss('#101012'), curve([(c * .5, .7, 1.5 + r.uniform(0, 2)), (c * 2, 1 + s * 1.5, 1.0), (c * 4.5, s * 4.5, .15), (c * 8, s * 8, .15), (c * 10, s * 10, 6), (c * 10, s * 10, 20)], 4), r.uniform(.06, .16), 6)


@model()
def relief(m):
    m.box(ONX, 0, 0, 0, 6, .6, 7, .05); m.box(BRONZE, 0, -.32, 1, 5, .1, 5)
    r = random.Random(3)
    for i in range(22): m.cbox(BRONZE, r.uniform(-2.2, 2.2), -.45, r.uniform(1.2, 2.6), r.uniform(.3, .9), .3, r.uniform(.2, .5), ry=r.uniform(-40, 40), b=.03)
    for i in range(4): m.torus(BRONZE, r.uniform(-2, 2), -.5, r.uniform(1.4, 2.4), .35, .08, 12, 4, rx=90)
    m.box(BRONZE, 0, -.5, 2.4, 1.4, .3, 2.6, .05)
    with m.at(0, -.7, 2.5, s=(1, .4, 1)): figure(m, GOLD, 1.1, arms='fwd')


@model()
def demwall(m):
    """Gothic black wall of the Demiurge, 6 m wide, 14 tall."""
    S = M('granite', '#707078')
    m.box(S, 0, -.2, 0, 6, .4, 14)
    for x in (-2.8, -2.4): m.cyl(S, x, -.7, 0, .3 if x < -2.5 else .18, 14, n=10, smooth=True)
    m.box(S, -2.6, -.7, 0, 1.2, 1.2, 1, .05)
    m.arch(S, .3, -.6, 0, 3.6, 7, .4, .6, 12, pointed=.8)
    m.box(ONX, .3, -.42, 0, 3.6, .05, 8)
    with m.at(.3, -.9, 2.5): figure(m, M('granite', '#a0a0a8'), 2.2, wings=True, arms='fwd')
    m.box(S, .3, -.9, 1.8, 1.6, 1.2, .7, .05, top=1.2)
    m.box(glow('#3050c0'), .3, -.46, 8.5, .15, .05, 2.5)
    for s in (-1, 1): m.box(S, .3 + s * 1.2, -.6, 11.5, .4, .4, 3, top=.1)


@model()
def dempillar(m):
    S = M('granite', '#80808a')
    m.cyl(S, 0, 0, 0, 1.6, 1.2, 1.3, 8); m.cyl(S, 0, 0, 1.2, .8, 20, n=12)
    for i in range(8): a = i * .785; m.cyl(S, math.cos(a) * .9, math.sin(a) * .9, 1.2, .25, 20, n=8, smooth=True)
    for z in (6, 12): m.cyl(BRASS, 0, 0, z, 1.25, .2, n=16)
    m.cyl(S, 0, 0, 21, 1.1, 1.5, 1.8, 8)


@model()
def demarch(m):
    S = M('granite', '#80808a')
    m.arch(S, 0, 0, 0, 8, 8, 1.4, 2, 14, pointed=.9, fill=18)
    for s in (-1, 1):
        m.box(S, s * 4.7, -1.2, 0, 1.2, .8, 12, top=.7); m.box(S, s * 4.7, -1.2, 12, .84, .56, 5, top=.05)
        with m.at(s * 4.7, -1.8, 4): figure(m, M('granite', '#b0b0b8'), 1.6, wings=True)
    m.cyl(glow('#4060ff'), 0, -1.0, 16.3, .7, .1, n=16, rx=90); m.torus(BRASS, 0, -1.05, 16.3, .8, .12, 20, 6, rx=90)


@model()
def angel(m):
    m.box(ONX, 0, 0, 0, 2, 2, 1.4, .06); m.box(BRASS, 0, 0, 1.4, 2.1, 2.1, .1)
    with m.at(z=1.5): figure(m, M('marble', '#c8c8d0'), 1.8, wings=True, arms='up')


@model()
def idol(m):
    m.cyl(ONX, 0, 0, 0, 1.3, 1.2, 1.1, 8)
    with m.at(z=1.2): figure(m, M('granite', '#c0c0c8'), 2.2, arms='fwd')
    m.torus(GOLD, 0, .3, 1.2 + 4.1, .6, .05, 24, 4, rx=90)


@model()
def bust(m):
    P = M('marble', '#a04050')
    m.box(ONX, 0, 0, 0, .6, .6, 1.2, .03)
    m.loft(P, [(1.2, .12, .1, 0), (1.3, .1, .08, 0), (1.4, .28, .14, 0), (1.55, .26, .13, 0), (1.62, .08, .08, 0), (1.72, .07, .07, 0)], 14, axis='z')
    m.ball(P, 0, -.02, 1.85, .13, (.9, 1.05, 1.2), 3)


@model()
def pillar(m): column(m, 0, 0, 0, 9, .6, MARBLE)


@model()
def blackpillar(m):
    column(m, 0, 0, 0, 12, .7, ONX)
    for z in (1, 10.5): m.cyl(GOLD, 0, 0, z, .78, .15, n=20)


@model()
def colonnade(m):
    for i in range(5): column(m, -8 + i * 4, 0, 0, 8, .5, MARBLE, False)
    m.box(MARBLE, 0, 0, 8, 18.4, 1.6, 1.2, .05); m.box(MARBLE, 0, 0, 9.2, 19, 2, .4, .05)


@model()
def arcade(m):
    S = M('old', '#e0d4c0')
    for i in range(4): m.arch(S, -7.5 + i * 5, 0, 0, 4, 4, 1, 1.2, 10, fill=7.5)
    m.box(S, 0, 0, 7.5, 21, 1.6, .5, .05)


@model()
def chandelier(m):
    m.rod(BRASS, (0, 0, 0), (0, 0, -2.5), .04)
    for r_, z, n in ((1.6, -2.2, 12), (1.0, -1.5, 8)):
        m.torus(BRASS, 0, 0, z, r_, .05, 32, 6)
        for i in range(n):
            a = i * 2 * math.pi / n; x, y = math.cos(a) * r_, math.sin(a) * r_
            m.cyl(plain('#e8e0d0'), x, y, z, .03, .25, n=6); m.ball(WARM, x, y, z + .32, .06, (1, 1, 1.5), 1)
            if i % 3 == 0: m.rod(BRASS, (0, 0, z - .3), (x, y, z), .02, n=4)
    m.ball(BRASS, 0, 0, -2.6, .2)


@model()
def drape(m):
    m.sheet(M('sail', '#801820'), lambda u, v: ((u - .5) * 2.4 * (1 - .3 * math.exp(-((v - .35) * 5) ** 2)), -.2 + .1 * math.sin(u * 30), v * 7), 24, 8, uvr=(0, 0, 2.4, 7))
    m.rod(GOLD, (-1.4, -.2, 7), (1.4, -.2, 7), .05)


@model()
def pyramid(m):
    """The inverted pyramid that houses Kharn's throne, hanging point down."""
    S = M('concrete', '#707478', 4)
    for i in range(10):
        w = 8 + i * 9; m.box(S, 0, 0, i * 7, w, w, 7.2, top=(w + 9) / w)
        if i % 2: m.box(glow('#806040'), 0, 0, i * 7 + 3, w + 4.6, w + 4.6, .5)
    m.box(S, 0, 0, -8, .5, .5, 8, top=16)


@model()
def tram(m):
    m.loft(M('hull', '#c0b8a0'), [(-6, 1.2, 1.0, 1.8, 4), (-5, 1.7, 1.6, 2, 5), (5, 1.7, 1.6, 2, 5), (6, 1.2, 1.0, 1.8, 4)], 20)
    for i in range(5): m.box(glow('#c09050'), 0, -3.6 + i * 1.8, 2.1, 3.45, 1.3, .8)
    m.box(DARK, 0, 0, 0, 2, 10, .5); m.box(STEEL, 0, 0, -.3, .6, 60, .3)


# ------------------------------------------------------------------ gardens and the deep
@model()
def torii(m):
    R = gloss('#a02018')
    for s in (-1, 1): m.cyl(R, s * 2.4, 0, 0, .25, 5, .2, 12); m.cyl(EBONY, s * 2.4, 0, 0, .32, .6, n=12)
    m.box(R, 0, 0, 3.9, 6.4, .25, .35); m.box(R, 0, 0, 4.2, .3, .25, .6)
    m.tube(R, [(-3.8, 0, 5.2), (-2, 0, 4.95), (0, 0, 4.9), (2, 0, 4.95), (3.8, 0, 5.2)], .25, 4, False, 1.2)
    m.tube(EBONY, [(-4.1, 0, 5.5), (-2, 0, 5.22), (0, 0, 5.17), (2, 0, 5.22), (4.1, 0, 5.5)], .28, 4, False, .6)
    r = random.Random(2)
    for i in range(8): m.box(M('wood', '#f0d0a0'), -2 + i * .57, -.2, 3.5 - r.uniform(0, .1), .18, .02, .28)


@model()
def stonelamp(m):
    S = M('rock', '#b0b0a8', .3)
    m.cyl(S, 0, 0, 0, .4, .25, .3, 6); m.cyl(S, 0, 0, .25, .15, 1.0, n=6); m.cyl(S, 0, 0, 1.25, .2, .2, .4, 6)
    m.cyl(WARM, 0, 0, 1.45, .2, .4, n=6)
    for i in range(6): a = i * 1.047; m.cyl(S, math.cos(a) * .25, math.sin(a) * .25, 1.45, .04, .4, n=4)
    m.cyl(S, 0, 0, 1.85, .6, .35, .1, 6); m.ball(S, 0, 0, 2.25, .1, sub=1)


@model()
def serpdoor(m):
    """The sealed serpent door at the foot of the Orchid Stair."""
    S = M('old', '#a0a098')
    m.box(S, 0, .5, 0, 12, 2, 10, .1); m.arch(S, 0, -.8, 0, 5, 4, 1, 1, 14, fill=9)
    m.box(BRONZE, 0, -.55, 0, 5, .2, 6.6)
    for s in (-1, 1):
        pts = [(s * (1.2 + .7 * math.sin(t * .7)), -.75, .4 + t * .4) for t in range(14)]
        c = curve(pts, 3); m.tube(GOLD, c, taper(len(c), .08, .2), 8); m.ball(GOLD, *pts[-1], .3, (1, .7, 1.2))
    m.cyl(glow('#40a0ff'), 0, -.7, 3, .25, .1, n=16, rx=90)


@model()
def terrace(m):
    """Retaining wall 16 m wide, 3 m tall, with planting on top."""
    S = M('old', '#c0b8a8'); r = random.Random(5)
    m.box(S, 0, 2, -1, 16, 4, 4, .05); m.box(S, 0, .1, 3, 16.2, .6, .25, .03)
    for i in range(8): canopy(m, (-7 + i * 2, .6, 3.6), .9, 7, 'small', r, .8)
    for i in range(30): m.ball(plain(r.choice(['#e0a0e0', '#f0f0ff', '#c060c0', '#f0c060'])), r.uniform(-8, 8), r.uniform(-.3, .4), r.uniform(2.2, 4.2), .09, sub=1)


@model()
def pavilion(m):
    """Open pavilion of striped black and cloth-of-gold, 14 m across."""
    m.cyl(M('flag', '#c0b8a8'), 0, 0, -.6, 8, .66, n=32)
    m.cyl(M('velvet', '#802028', 3), 0, 0, .06, 5.5, .01, n=32)
    for i in range(8):
        a = rad(i * 45 + 22.5); x, y = math.cos(a) * 7, math.sin(a) * 7
        m.cyl(WOOD, x, y, 0, .14, 5.5, .11, 10); m.cyl(GOLD, x, y, 5.3, .2, .3, n=10); m.spike(GOLD, (x, y, 5.6), (x, y, 6.6), .12, 6)
    for i in range(24):
        a0, a1 = i * math.pi / 12, (i + 1) * math.pi / 12
        mat = M('sail', '#d0a040' if i % 2 else '#18181c')
        def f(u, v, a0=a0, a1=a1):
            a = a0 + (a1 - a0) * u; r_ = .2 + v * 7.8
            return (math.cos(a) * r_, math.sin(a) * r_, 10.5 - 5.2 * (1 - (1 - v) ** 1.8))
        m.sheet(mat, f, 2, 8, uvr=(0, 0, 1.5, 8))
        m.sheet(mat, lambda u, v, a0=a0, a1=a1: (math.cos(a0 + (a1 - a0) * u) * 8, math.sin(a0 + (a1 - a0) * u) * 8, 5.3 - v * (.5 + .4 * math.sin(u * math.pi))), 4, 1, uvr=(0, 0, 2, 1))
    m.cyl(GOLD, 0, 0, 10.3, .3, 1.8, .02, 8)


@model()
def brokenarch(m):
    """The Quiet's broken arch over the sunless sea."""
    S = M('granite', '#505058', 3)
    m.box(S, -9, 0, -6, 5, 5, 26, .2, top=.8)
    pts = [(-9 + 9 - 9 * math.cos(t), 0, 20 + 12 * math.sin(t)) for t in [i * .2 for i in range(11)]]
    m.tube(S, pts, taper(11, 2.3, 1.6), 6, False, 1.1, jit=.08)
    m.box(S, 9, 0, -6, 5, 5, 14, .2, top=.85); m.rock(S, 9, 0, 8, 2.5, (1, 1, 1), 3)
    for i in range(5): m.rock(S, 6 + i * 2, -4 + (i % 2) * 7, -1, 1.5 + i % 3, seed=i + 4, sub=2)


@model()
def monolith(m):
    m.box(ONX, 0, 0, 0, 6, 2, 24, .15, top=(.8, .9))
    m.ball(RED, 0, -1.0, 16, 1.0, (1.4, .3, .8), 3); m.torus(BRASS, 0, -1.0, 16, 1.8, .12, 32, 6, rx=90)


@model()
def podtree(m):
    """Branching arches of the clone nursery."""
    S = M('hull', '#a0a0a8'); r = random.Random(11)
    m.lathe(S, [(3, 0), (1.8, 2), (1.4, 8), (1.6, 14), (3, 22), (6, 26)], n=16)
    for z in (3, 7, 11): m.torus(glow('#ff9040'), 0, 0, z, 1.55, .06, 24, 4)
    for i in range(8):
        a = i * .785; c, s = math.cos(a), math.sin(a)
        pts = curve([(c, s, 12 + (i % 2) * 3), (c * 6, s * 6, 16), (c * 12, s * 12, 14), (c * 16, s * 16, 8)], 4)
        m.tube(S, pts, taper(len(pts), .6, .15), 8)
        for k in (5, 8, 11):
            p = pts[k]; L = r.uniform(1, 5)
            m.rod(DARK, p, p - V((0, 0, L)), .04, n=4)
            with m.at(p.x, p.y, p.z - L):
                m.lathe(STEEL, [(0, 0), (.55, -.4), (0, -.4)], n=10); m.lathe(STEEL, [(0, -2.2), (.55, -2.2), (0, -2.6)], n=10)
                m.lathe(M('fluid', '#e09050'), [(.5, -2.2), (.62, -1.3), (.5, -.4)], n=12)


@model()
def engine(m):
    """One of the seventy-two sleeping engines of the Mericanii. Hangs from the origin."""
    S = M('metal', '#c0c0c8', 4); r = random.Random(72)
    m.rod(DARK, (0, 0, 0), (0, 0, -10), 1.2, n=8)
    m.lathe(S, [(0, -70), (3, -60), (7, -45), (9, -30), (8, -18), (5, -10), (0, -9)], n=12, smooth=False)
    for z, rr in ((-20, 11), (-32, 13), (-44, 10)):
        m.torus(DARK, 0, 0, z, rr, 1.0, 24, 6); m.torus(glow('#ff3010'), 0, 0, z - 1.3, rr - 2.5, .25, 24, 4)
    for i in range(6):
        a = i * 1.047; c, s = math.cos(a), math.sin(a)
        m.spike(S, (c * 8, s * 8, -25), (c * 14, s * 14, -62), 2.2, 4, .5, bend=(c * 4, s * 4, 0))
        m.rod(DARK, (c * 5, s * 5, -12), (c * 12, s * 12, 5), .4, n=5)


@model()
def bones(m):
    r = random.Random(8); B = plain('#cfc6b0')
    for i in range(14):
        x, y, a = r.uniform(-2, 2), r.uniform(-2, 2), r.uniform(0, 6.3); L = r.uniform(.3, .9)
        m.rod(B, (x, y, .05), (x + math.cos(a) * L, y + math.sin(a) * L, .08), .04, .03, 5)
    for i in range(6):
        y = i * .5; m.tube(B, curve([(-1.4, y, -.2), (-1.2, y, 1.2), (0, y, 2 - i * .15), (1.2, y, 1.2)], 3), taper(10, .08, .03), 5)
    m.rod(B, (0, -.5, 2), (0, 3, 1.2), .12, .08, 6)


@model()
def stonepier(m):
    S = M('granite', '#909098')
    m.box(S, 0, 0, -.6, 5, 12, .6, .04)
    for s in (-1, 1):
        m.box(S, s * 2.4, 0, 0, .3, 12, .25, .03)
        for y in (-4, 4): m.box(S, s * 2, y, -8, .8, .8, 7.5)
        m.box(S, s * 2.4, 0, .25, .4, .4, 1.2, .03); m.ball(glow('#4070ff'), s * 2.4, 0, 1.65, .15, sub=1)


# ------------------------------------------------------------------ cities
def hulkhouse(m, seed, w, d, h):
    r = random.Random(seed); H = M('rust', r.choice(['#ffffff', '#c0b0a0', '#a0a8b0'])); P = M('hull', '#b0a898')
    m.loft(H, [[(x, math.cos(a) * d / 2, h * .45 + math.sin(a) * h * .55) for a in [i * .3927 for i in range(16)]] for x in (-w / 2, w / 2)], smooth=False)
    for i in range(4): m.box(DARK, -w / 2 + .3 + i * (w - .6) / 3, 0, 0, .3, d * 1.02, h * .5)
    m.box(P, 0, -d / 2 + .3, 0, w * .8, 1.2, 3.2, .05)
    m.box(BLACK, -w * .2, -d / 2 - .32, 0, 1.6, .05, 2.4); m.box(WARM, -w * .2, -d / 2 - .4, 2.6, 1.2, .1, .1)
    for i in range(3):
        x = w * .05 + i * 1.3
        if x < w * .38: m.box(glow(r.choice(['#c08040', '#a06030', '#608090'])), x, -d / 2 - .32, 1.2, .9, .05, .8)
    for i in range(5): m.box(glow('#d09050') if r.random() < .6 else BLACK, -w * .4 + i * w * .2, -d / 2 + .02, h * .5, .8, .1, .5)
    m.box(M('container', '#c0a080'), r.uniform(-1, 1), 0, h * .9, w * .5, d * .5, 2.4, .05)
    m.sheet(M('sail', r.choice(['#a05030', '#507080', '#b09050'])), lambda u, v: ((u - .5) * w * .8, -d / 2 - .2 - v * 2, 3.3 - v * .6 - .1 * math.sin(u * 12)), 10, 2, uvr=(0, 0, 6, 2))
    m.rod(STEEL, (w * .3, 0, h * .9), (w * .3, 0, h + 4), .08, n=5); m.ball(RED, w * .3, 0, h + 4, .15, sub=1)
    m.tube(STEEL, curve([(-w * .4, -d / 2 - .4, 0), (-w * .4, -d / 2 - .4, 4), (-w * .3, -d / 2 + .5, h * .8)], 3), .12, 6)
    q = random.Random(seed + 20)
    for i in range(3):  # stacks, vents and guy wires along the crown
        x = -w * .4 + i * w * .38 + q.uniform(-.5, .5); y = q.uniform(-1, 1.5); t = q.uniform(1.5, 3.5)
        m.cyl(H, x, y, h * .85, .3, t + h * .15, .25, 8); m.cyl(DARK, x, y, h + t + .2, .5, .3, .05, 8)
    for i in range(4): m.box(P, q.uniform(-w * .2, w * .2), q.uniform(-d * .2, d * .2), h * .9 + 2.4, q.uniform(.6, 1.4), q.uniform(.6, 1.2), q.uniform(.3, .8))
    for s in (-1, 1):
        m.rod(DARK, (w * .3, 0, h + 3), (w * .3 + s * 2.5, s * 1.5, h * .9), .015, n=3)
        m.side(H, [(0, 0), (1.5, 0), (0, 3)], .15, x=s * w / 2, z=h * .3)


@model()
def hulk1(m): hulkhouse(m, 1, 12, 8, 7)
@model()
def hulk2(m): hulkhouse(m, 2, 9, 8, 9)


def towerblock(m, seed, w, d, h, neon):
    r = random.Random(seed); C = M('concrete', '#8a8c90')
    m.box(M('facade'), 0, 0, 4, w, d, h - 4); m.box(C, 0, 0, 0, w + .4, d + .4, 4, .05)
    m.box(BLACK, 0, -d / 2 - .22, 0, w * .6, .05, 3)
    lit = glow(r.choice(['#6a4a2c', '#34506a', '#5a3a50'])); n = int(w * .5 / 1.2)
    for i in range(n):
        x = (i - (n - 1) / 2) * 1.2
        m.box(lit if r.random() > .25 else M('glass', '#202830'), x, -d / 2 - .25, .5, 1.05, .03, 2.0)
        m.box(DARK, x, -d / 2 - .28, 1.9, 1.05, .04, .06)
        for k in range(3): m.box(BLACK, x + r.uniform(-.35, .35), -d / 2 - .28, .5, r.uniform(.15, .3), .03, r.uniform(.3, .9))
    m.box(DARK, 0, -d / 2 - 1, 3.3, w * .8, 2, .25, .03); m.box(glow(neon), 0, -d / 2 - 2, 3.35, w * .8, .05, .12)
    for z in range(8, int(h), 8): m.box(C, 0, 0, z, w + .6, d + .6, .5)
    for s in (-1, 1): m.box(C, s * w / 2, -d / 2, 0, .8, .8, h + 1)
    m.box(DARK, w * .3, -d / 2 - .8, 6, .3, 1.4, 6)
    for k in range(7): m.box(glow(neon), w * .3, -d / 2 - .8, 6.4 + k * .75, .36, r.uniform(.4, .9), .4)
    for i in range(4): m.box(HULLD, r.uniform(-w * .4, w * .4), -d / 2 - .4, r.uniform(5, h - 4), 1.4, .8, 1)
    m.box(C, 0, 0, h, w * .5, d * .5, 3); m.rod(DARK, (0, 0, h), (0, 0, h + 10), .15, n=5); m.ball(RED, 0, 0, h + 10, .3, sub=1)
    # plant, masts and balconies break up the outline
    q = random.Random(seed + 50)
    for s in (-1, 1): m.box(C, 0, s * d / 2, h, w + .6, .4, 1.1); m.box(C, s * w / 2, 0, h, .4, d + .6, 1.1)
    m.cyl(HULLD, -w * .36, d * .2, h + 1.5, 1.1, 2.6, n=10); m.cyl(DARK, -w * .36, d * .2, h + 4.1, 1.2, .8, .1, 10)
    for a in range(4): m.rod(DARK, (-w * .36 + math.cos(a * 1.57) * .9, d * .2 + math.sin(a * 1.57) * .9, h), (-w * .36 + math.cos(a * 1.57) * .9, d * .2 + math.sin(a * 1.57) * .9, h + 1.6), .08, n=4)
    for i in range(3):
        x, y, t = q.uniform(-w * .2, w * .2), q.uniform(-d * .2, d * .2), q.uniform(3, 7)
        m.rod(STEEL, (x, y, h + 3), (x, y, h + 3 + t), .06, .02, 4); m.rod(STEEL, (x - .7, y, h + 2 + t), (x + .7, y, h + 2 + t), .03, n=4)
    m.lathe(STEEL, [(0, 0), (.8, .2), (1.3, .7)], w * .36, -d * .2, h + 1.6, 12, rx=50); m.rod(DARK, (w * .36, -d * .2, h), (w * .36, -d * .2, h + 1.7), .1, n=5)
    for z in range(9, int(h) - 3, 4):
        for s in (-1, 1):
            if q.random() < .55:
                y = q.uniform(-d * .3, d * .3); m.box(C, s * (w / 2 + .6), y, z, 1.2, 3, .2); m.box(DARK, s * (w / 2 + 1.15), y, z + .2, .06, 3, 1)
                for k in (-1, 1): m.box(DARK, s * (w / 2 + .6), y + k * 1.47, z + .2, 1.2, .06, 1)
    for s in (-1, 1): m.rod(DARK, (s * (w / 2 + .25), d * .35, 4), (s * (w / 2 + .25), d * .35, h), .18, n=6)


@model()
def block1(m): towerblock(m, 1, 12, 10, 36, '#ff3070')
@model()
def block2(m): towerblock(m, 2, 10, 10, 24, '#30d0ff')
@model()
def block3(m): towerblock(m, 3, 14, 12, 52, '#ffa030')


@model(.3)
def skyline(m):
    r = random.Random(4)
    for i in range(14):
        w = r.uniform(14, 30); h = r.uniform(40, 160); x = i * 26 - 180 + r.uniform(-8, 8); y = r.uniform(-30, 40)
        m.box(M('facade'), x, y, 0, w, w, h)
        m.box(DARK, x, y, h, w * .6, w * .6, h * .12, top=.5); m.ball(RED, x, y, h * 1.13, 1.2, sub=1)
        q = random.Random(100 + i)
        m.box(M('facade'), x + w * .55, y, 0, w * .5, w * .7, h * q.uniform(.3, .6))
        for k in (.35, .7): m.box(DARK, x, y, h * k, w * 1.12, w * 1.12, 2.5)
        m.rod(DARK, (x + w * .3, y, h), (x + w * .3, y, h + q.uniform(12, 35)), .8, .2, 4)
        if q.random() < .5: m.box(DARK, x - w * .5, y, h * .8, w * .5, w * .4, 5)


def manor(m, seed, w, d, h, roof):
    r = random.Random(seed); S = M('castle', '#a8a8b4'); T = M('granite', '#c0c0c8')
    m.box(S, 0, 0, 0, w, d, h, .05); m.box(T, 0, 0, h, w + .6, d + .6, .5, .05); m.box(T, 0, 0, 0, w + .4, d + .4, 1)
    n = int(w // 3)
    for f in range(int(h // 4.5)):
        for i in range(n):
            x = (i - (n - 1) / 2) * 3; z = 1.5 + f * 4.5
            lit = r.random() < .3
            m.wall(glow('#b08040') if lit else BLACK, [(-.6, 0), (.6, 0), (.6, 2), (0, 2.9), (-.6, 2)], .1, x, -d / 2 - .02, z)
            m.box(T, x, -d / 2 - .15, z - .2, 1.6, .3, .2)
    m.arch(T, 0, -d / 2 - .3, 0, 2.4, 2.6, .4, .6, 10, pointed=.6); m.box(BLACK, 0, -d / 2 - .25, 0, 2.4, .1, 4.2)
    if roof == 0: m.gable(M('granite', '#606068'), 0, 0, h + .5, d, w, 5, .3, .3, S, rz=90)
    else:
        m.box(S, w / 2 - 2, -d / 2 + 2, 0, 4.4, 4.4, h + 8); m.cyl(M('granite', '#606068'), w / 2 - 2, -d / 2 + 2, h + 8, 3.2, 9, .05, 4, rz=45)
        m.gable(M('granite', '#606068'), 0, 0, h + .5, w, d, 4, .3, .3, S)
        m.spike(DARK, (w / 2 - 2, -d / 2 + 2, h + 16.5), (w / 2 - 2, -d / 2 + 2, h + 19.5), .12)
        for a in (-1, 1):
            for c in (-1, 1): m.cyl(T, w / 2 - 2 + a * 2.1, -d / 2 + 2 + c * 2.1, h + 7, .35, 3.5, .03, 6)
    # buttresses, pinnacles, chimneys and cresting
    for s in (-1, 1):
        m.box(T, s * (w / 2 + .3), -d / 2 + .4, 0, 1.0, 1.2, h * .7, top=.5); m.cyl(T, s * w / 2, -d / 2, h + .5, .4, 3.2, .03, 6)
        m.box(S, s * w * .28, d * .15, h + 1, 1.1, 1.1, 5.5); m.box(T, s * w * .28, d * .15, h + 6.5, 1.4, 1.4, .3)
        for k in (-.25, .25): m.cyl(DARK, s * w * .28 + k, d * .15, h + 6.8, .16, .6, n=6)
    for i in range(int(w)):
        x = -w / 2 + .5 + i
        if roof == 0: m.spike(DARK, (x, 0, h + 5.4), (x, 0, h + 6.3), .08)
        m.box(T, x, -d / 2 - .25, h - .5, .3, .5, .5, top=1.3)


@model()
def manor1(m): manor(m, 1, 13, 10, 14, 0)
@model()
def manor2(m): manor(m, 2, 10, 10, 18, 1)


@model(.5)
def darkspire(m):
    S = M('granite', '#707078', 4)
    m.cyl(S, 0, 0, 0, 14, 60, 11, 8); m.cyl(S, 0, 0, 60, 10, 50, 7, 8); m.cyl(S, 0, 0, 110, 8, 70, .3, 8)
    for i in range(8):
        a = i * .785; m.cyl(S, math.cos(a) * 13, math.sin(a) * 13, 50, 2, 30, .1, 6)
        for k in range(4): m.box(glow('#a07040'), math.cos(a + .39) * 12.2, math.sin(a + .39) * 12.2, 12 + k * 11, 1.5, 1.5, 6)
        c, s = math.cos(a), math.sin(a)
        m.beam(S, (c * 22, s * 22, 0), (c * 12, s * 12, 45), 2.5, 4); m.cyl(S, c * 9.5, s * 9.5, 105, 1.2, 22, .1, 5)
        m.spike(S, (c * 6, s * 6, 125), (c * 13, s * 13, 140), 1.2)


@model()
def obelisk(m):
    m.box(PALE, 0, 0, 0, 5, 5, 1.5, .1); m.box(PALE, 0, 0, 1.5, 3, 3, 24, top=.6); m.box(GOLD, 0, 0, 25.5, 1.8, 1.8, 2.5, top=.02)


@model()
def fountain(m):
    S = M('marble', '#c8c8d0')
    m.lathe(S, [(0, .1), (4, .1), (4.2, 0), (4.4, .8), (4, .9), (3.8, .3), (0, .3)], n=32)
    m.lathe(S, [(.8, .3), (.5, 1.5), (1.8, 2.2), (1.9, 2.5), (.4, 2.4), (.3, 3.4), (.9, 3.8), (0, 3.9)], n=20)
    m.cyl(M('glass', '#203038'), 0, 0, .55, 3.9, .05, n=32)


@model()
def ruinwall(m):
    r = random.Random(3); S = M('old', '#b0b0b8')
    pts = [(-6, -1), (6, -1), (6, 2)] + [(6 - i * 1.2, 2 + 4 * math.sin(i / 10 * 3) * r.uniform(.6, 1.1) + .5) for i in range(1, 10)] + [(-6, 3)]
    top = pts[2:]
    for (x0, za), (x1, zb) in zip(top, top[1:]):  # laid in courses, each block stepping down from the last
        m.wall(S, [(x1, -1), (x0, -1), (x0, za), (x1, zb)], 1)
    for i in range(7):
        x, z = top[2 + i]; m.cbox(S, x - .3, r.uniform(-.15, .15), z, r.uniform(.5, .9), r.uniform(.6, .9), r.uniform(.3, .5), rz=r.uniform(-12, 12))
    for i in range(8): m.cbox(S, r.uniform(-6, 6), r.uniform(-3, -1), .2, r.uniform(.5, 1.2), .6, .5, b=.05, rz=r.uniform(0, 90), rx=r.uniform(-15, 15))


@model()
def stump(m):
    m.box(MARBLE, 0, 0, 0, 1.6, 1.6, .35, .05); m.lathe(M('marble', '#c8c8d0'), [(.55, .3), (.54, 2), (.52, 3.2), (.3, 3.7), (0, 3.5)], n=14, jit=.05)


@model()
def teahut(m):
    """Lacquered tea house wing."""
    R = gloss('#7a1814'); W = M('wood', '#c0a080')
    m.box(W, 0, 0, 0, 10, 6, .4, .03); m.box(glow('#a07040'), 0, .5, .4, 9, 4.5, 3.2)
    for i in range(7):
        x = -4.8 + i * 1.6; m.cyl(R, x, -2.6, .4, .15, 3.4, n=10); m.box(W, x * .94, -1.78, .4, .08, .08, 3.2)
    for z in (1.4, 2.5): m.box(W, 0, -1.78, z, 9, .06, .06)
    m.box(R, 0, -2.6, 3.6, 10.2, .3, .4)
    m.loft(M('tiles', '#505860'), [[(sx * a, sy * b, z) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))] for a, b, z in ((6.5, 4.5, 4.0), (5, 3.2, 4.5), (3.5, 1.5, 5.6), (2.5, .1, 6.6))], smooth=False)
    m.box(W, 0, 0, 3.9, 12, 8, .12)
    for i in range(6): m.ball(glow('#ff6030'), -4 + i * 1.6, -3.4, 3.4, .22, (1, 1, 1.25), 2)


@model()
def booth(m):
    m.box(HULLM, 0, 0, 0, 1.4, 1.2, .15); m.box(HULLM, 0, 0, 2.5, 1.5, 1.3, .3, .04); m.box(HULLD, 0, .55, 0, 1.4, .1, 2.5)
    for s in (-1, 1): m.box(DARK, s * .68, -.55, 0, .08, .08, 2.5); m.box(M('glass', '#405060'), s * .68, 0, .3, .03, 1.0, 2.1)
    m.box(glow('#40a0ff'), 0, .48, 1.2, .5, .04, .4); m.box(glow('#e0a040'), 0, -.66, 2.58, 1.0, .02, .14)


@model()
def barrier(m):
    m.wall(M('concrete', '#b0b0b0'), [(-.4, 0), (.4, 0), (.15, .5), (.12, 1.1), (-.12, 1.1), (-.15, .5)], 3, rz=90, b=.03)
    m.box(plain('#b08020'), 0, 0, .7, 3.02, .3, .15)


@model()
def scaffold(m):
    for x in (-3, 0, 3):
        for y in (-1, 1): m.cyl(STEEL, x, y, 0, .05, 9, n=6)
    for z in (3, 6, 9):
        m.box(WOOD, 0, 0, z, 6.2, 2.1, .08); m.rod(STEEL, (-3, -1, z + 1), (3, -1, z + 1), .03, n=4)
        m.rod(STEEL, (-3, -1, z - 3), (0, -1, z), .03, n=4)


@model()
def lift(m):
    """Freight lift tower."""
    for x in (-4, 4):
        for y in (-4, 4): m.box(M('metal', '#e0c080'), x, y, 0, .8, .8, 40)
    for z in range(0, 40, 8):
        for s in (-1, 1):
            m.beam(DARK, (-4, s * 4, z), (4, s * 4, z + 8), .3); m.beam(DARK, (s * 4, -4, z + 8), (s * 4, 4, z), .3)
            m.box(DARK, 0, s * 4, z + 8, 8.4, .4, .4); m.box(DARK, s * 4, 0, z + 8, .4, 8.4, .4)
    m.box(M('container', '#d0a060'), 0, 0, 12, 6.5, 6.5, 4, .1); m.box(glow('#ffa030'), 0, -3.3, 13, 5, .1, .3)


@model()
def masks(m):
    """Eudoran masks crowding a wall."""
    r = random.Random(9)
    for i in range(12):
        x = (i % 4 - 1.5) * .6 + r.uniform(-.1, .1); z = 1.2 + (i // 4) * .6 + r.uniform(-.1, .1)
        m.ball(gloss(r.choice(['#c02020', '#e0b020', '#2060c0', '#e8e8e0', '#20a060'])), x, -.05, z, .18, (1, .5, 1.3), 2)
        for s in (-1, 1): m.ball(BLACK, x + s * .07, -.13, z + .05, .035, (1.3, .5, .7), 1)
        m.ball(BLACK, x, -.13, z - .1, .04, (1.6, .5, .6), 1)


@model()
def monitors(m):
    r = random.Random(1); m.box(DARK, 0, -.1, 1, 5, .2, 2.6, .03)
    for i in range(4):
        for j in range(3):
            x, z = -1.8 + i * 1.2, 1.15 + j * .8; c = glow(r.choice(['#2a6a90', '#2a6a90', '#3a8a70', '#a06020']))
            m.box(glow('#081018'), x, -.21, z, 1.1, .02, .7)
            kind = r.randrange(3)
            if kind == 0:
                for k, w in enumerate([r.uniform(.2, .9) for _ in range(7)]): m.box(c, x - .45 + w / 2, -.225, z + .6 - k * .08, w, .01, .03)
            elif kind == 1:
                for k in range(10): m.box(c, x - .45 + k * .1, -.225, z + .08, .06, .01, r.uniform(.1, .55))
            else:
                m.torus(c, x, -.225, z + .35, .25, .012, 20, 3, rx=90); m.torus(c, x, -.225, z + .35, .12, .01, 14, 3, rx=90)
                m.box(c, x + .1, -.23, z + .4, .05, .01, .05)


@model()
def cage(m):
    m.cyl(BRASS, 0, 0, 0, .5, 1, .1, 8); m.cyl(BRASS, 0, 0, 1, .5, .05, n=16)
    for i in range(12): a = i * .5236; m.tube(BRASS, [(math.cos(a) * .5, math.sin(a) * .5, 1), (math.cos(a) * .5, math.sin(a) * .5, 1.9), (0, 0, 2.4)], .012, 4)
    m.ball(M('cloth', '#f0f0f0'), 0, 0, 1.4, .2, (1, .9, 1.3), 2); m.ball(M('cloth', '#f0f0f0'), 0, 0, 1.72, .15, sub=2)
    for s in (-1, 1): m.ball(glow('#ffa020'), s * .06, -.13, 1.74, .03, sub=1)
