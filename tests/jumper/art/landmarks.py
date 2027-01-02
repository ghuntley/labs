# Buildings and landmarks seen from a distance or from the street.
from reg import *

FAC = M('facade')


def win(m, x, y, z, w, h, c=None, shop=False):
    """A window seen from outside; the shader paints the room behind it."""
    k = (2 if shop else 0) + 4 * (int(abs(x) * 7.3 + z * 3.1) % 16)
    quad(m, M('win', c or '#101418'), x, y, z, w, h, (k, 0, k + 1, 1))


def tower(m, x, y, z, w, d, h, c, cap=True):
    m.box(M('facade', c), x, y, z, w, d, h)
    if cap: m.box(plain(c), x, y, z + h, w * .6, d * .6, h * .04 + 2)


@model(0, False)
def empire(m):
    c = '#b8ac98'
    for z, w, d, h in ((0, 120, 60, 25), (25, 80, 50, 60), (85, 56, 40, 150), (235, 44, 34, 50), (285, 30, 26, 25), (310, 20, 18, 10)): tower(m, 0, 0, z, w, d, h, c, False)
    m.cyl(plain(c), 0, 0, 320, 8, 30, 5, 12); m.cyl(lamp('#ffe8c0'), 0, 0, 322, 8.2, 12, 7, 12); m.cyl(STEEL, 0, 0, 350, 2.5, 60, .4, 8)


@model(0, False)
def spire(m):
    c = '#a8a8a8'; tower(m, 0, 0, 0, 50, 50, 180, c, False)
    for i in range(6): m.cyl(CHROME, 0, 0, 180 + i * 12, 24 - i * 3.8, 14, 20 - i * 3.6, 4, rz=45, smooth=False)
    m.cyl(CHROME, 0, 0, 250, 2, 50, .2, 6)


def block(m, seed, n, H):
    r = random.Random(seed); x = -150
    for i in range(n):
        w = r.uniform(25, 50); h = r.uniform(.3, 1) * H; c = r.choice(['#8a8478', '#6a6e78', '#a09484', '#5a6068', '#7a6a5a', '#9098a0'])
        y = r.uniform(-40, 40); tower(m, x + w / 2, y, -10, w, w, h, c)
        if r.random() < .4: tower(m, x + w / 2, y, h - 10, w * .65, w * .65, h * .25, c)
        if r.random() < .2: m.cyl(STEEL, x + w / 2, y, h, 1, 30, .3, 5)
        x += w * r.uniform(.7, 1.1)


@model(0, False)
def skyline(m): block(m, 1, 10, 160)
@model(0, False)
def skyline2(m): block(m, 2, 12, 90)
@model(0, False)
def midrise(m): block(m, 3, 10, 40)


@model(0, False)
def skyscraper(m):
    """One close tower for the fall over the city."""
    tower(m, 0, 0, 0, 60, 60, 400, '#9aa0a8')
    for i in range(16):
        for s in (-1, 1): m.box(metal('#b8bcc4'), -30 + i * 4, s * 30.2, 0, .8, .8, 400); m.box(metal('#b8bcc4'), s * 30.2, -30 + i * 4, 0, .8, .8, 400)


@model(.6)
def arch(m):
    """Washington Square arch."""
    S = M('marble', '#e8e4dc')
    for s in (-1, 1):
        m.box(S, s * 7, 0, 0, 5, 5.5, 17); m.box(S, s * 7, 0, 0, 5.6, 6, 1.5); m.box(S, s * 7, 0, 9, 5.4, 5.9, .6)
        for t in (-1, 1): m.cyl(S, s * 7 + t * 1.6, -2.9, 1.5, .4, 7.5, n=12)
    m.arch(S, 0, 0, 9.6, 9, .01, 1, 5.5, 16, fill=7.4)
    m.box(S, 0, 0, 17, 20, 6.4, 1); m.box(S, 0, 0, 18, 18.5, 5.4, 4); m.box(S, 0, 0, 22, 19.5, 6, .8); m.box(S, 0, 0, 22.8, 8, 4, 1.2)


@model(.5, False)
def liberty(m):
    G = plain('#6a9a88')
    m.prism(STONE, ngon(30, 11), 8); m.box(STONE, 0, 0, 8, 16, 16, 30, top=.75)
    m.lathe(G, [(0, 38), (6, 38), (5, 50), (4, 62), (4.5, 68), (2, 71), (0, 71)], n=12, jit=.1)
    m.ball(G, 0, 0, 73, 2.6)
    for i in range(7): a = i / 6 * 3.14; m.spike(G, (0, 0, 74), (math.cos(a) * 6, 0, 74 + math.sin(a) * 6), .6)
    m.rod(G, (3.5, 0, 68), (6, 0, 84), 1.6, 1.1); m.cyl(G, 6, 0, 84, 1.6, 2, 2, 8); m.ball(glow('#ffc040'), 6, 0, 87.5, 1.6, (1, 1, 1.5))


@model(.4, False)
def bridgeTower(m):
    S = M('stone', '#b0a088')
    for x in (-16, 0, 16): m.box(S, x, 0, -20, 8 if x else 7, 14, 80, top=.9)
    for s in (-1, 1): m.arch(S, s * 8, 0, 20, 9, 18, 2, 13, 12, pointed=.6, fill=40)
    m.box(S, 0, 0, 60, 42, 15, 6); m.box(S, 0, 0, 66, 44, 16, 2)


@model(.3, False)
def clockTower(m):
    S = M('sandstone', '#d8c098')
    m.box(S, 0, 0, 0, 12, 12, 55)
    for i in range(5):
        for s in (-1, 1): m.box(M('sandstone', '#b8a080'), -6 + i * 3, s * 6, 0, .8, .8, 55); m.box(M('sandstone', '#b8a080'), s * 6, -6 + i * 3, 0, .8, .8, 55)
    m.box(S, 0, 0, 55, 13.5, 13.5, 12)
    for k in range(4):
        with m.at(rz=k * 90): m.cyl(lamp('#fff0d0'), 0, -6.7, 61, 3.6, .2, n=24, rx=90); m.box(BLACK, 0, -7, 61, .4, .1, 3); m.box(BLACK, 1, -7, 61, 2, .1, .4)
    m.box(S, 0, 0, 67, 11, 11, 8); m.box(M('roof', '#607068'), 0, 0, 75, 12, 12, 14, top=.3); m.box(M('roof', '#607068'), 0, 0, 89, 3.6, 3.6, 10, top=.02)


@model(.3, False)
def palace(m):
    S = M('sandstone', '#d0b890'); m.box(S, 0, 0, 0, 200, 30, 22); m.gable(M('roof', '#606870'), 0, 0, 22, 30, 200, 8, 0, .5, S, rz=90)
    for i in range(26): m.box(S, -100 + i * 8, -15, 0, 1.5, 1.5, 28, top=.5)
    for i in range(25): m.box(PANE, -96 + i * 8, -15.1, 6, 3, .3, 10)
    m.box(S, 95, 0, 0, 22, 22, 90); m.box(S, 95, 0, 90, 24, 24, 4)


@model(.3, False)
def monument(m):
    m.box(M('marble', '#f0ece4'), 0, 0, 0, 17, 17, 150, top=.62); m.box(M('marble', '#f0ece4'), 0, 0, 150, 10.5, 10.5, 17, top=.01)


@model(.3, False)
def capitol(m):
    S = M('marble', '#f0ece4'); m.box(S, 0, 0, 0, 220, 60, 22)
    for i in range(30): m.cyl(S, -100 + i * 6.9, -31, 4, 1, 14, n=8)
    m.cyl(S, 0, 0, 22, 22, 22, n=32)
    for i in range(32): m.cyl(S, math.cos(i * .196) * 23, math.sin(i * .196) * 23, 24, .8, 12, n=6)
    m.lathe(S, [(20, 44), (19, 54), (15, 64), (8, 71), (3, 73), (3, 80), (0, 84)], n=32)


@model(.5)
def fort(m):
    S = M('sandstone', '#e0c8a0')
    m.box(S, 0, 0, -3, 60, 40, 13); m.box(S, 0, 5, 10, 26, 22, 18)
    for x in (-13, 13):
        for y in (-6, 16): m.cyl(S, x, y, 10, 4, 22, 3.8, 16); m.cyl(S, x, y, 32, 4.4, 2, n=16)
    m.cyl(S, 30, -20, -3, 8, 20, 7.5, 20)
    for i in range(20): m.box(S, -29 + i * 3, -19.6, 10, 1.6, .8, 1.5)
    for i in range(8): m.box(S, -10.5 + i * 3, -5.7, 10 + 18, 1.6, .8, 1.5)
    for i in range(5): m.box(BLACK, -8 + i * 4, -6.05, 18, 1.2, .2, 3)


@model(.3, False)
def pyramids(m):
    for x, y, s in ((0, 0, 220), (260, 150, 200), (420, 260, 100)): m.box(M('sandstone', '#e0c090', 6), x, y, -5, s, s, s * .64, top=.01)


@model(.3, False)
def crater(m):
    """Diamond Head."""
    from mathutils import noise
    def f(u, v):
        x = (u - .5) * 1400; y = (v - .5) * 500; e = math.sin(u * math.pi) ** .7 * math.sin(v * math.pi)
        prof = .55 + .6 * math.exp(-((u - .3) / .12) ** 2) + .3 * math.exp(-((u - .7) / .15) ** 2)
        return (x, y, -20 + e * 200 * prof * (1 + .25 * noise.noise(V((x / 60, y / 200, 1)))))
    m.sheet(M('crag', '#a8b088'), f, 70, 16, two=False)


@model(.3, False)
def hills(m):
    from mathutils import noise
    def f(u, v):
        x = (u - .5) * 1600; y = (v - .5) * 500; e = math.sin(u * math.pi) ** .5 * math.sin(v * math.pi)
        return (x, y, -20 + e * (80 + 70 * noise.fractal(V((x / 300, y / 300, 2)), 1, 2, 4)))
    m.sheet(M('crag', '#90a878'), f, 60, 16, two=False)


def window(m, x, y, z, w=1.1, h=1.6, trim=WHITE, lit=False, shutters=None):
    m.box(trim, x, y - .03, z - .08, w + .16, .08, h + .16)
    win(m, x, y - .085, z, w, h, '#c89050' if lit else None)
    m.box(trim, x, y - .09, z + h / 2 - .03, w, .03, .06); m.box(trim, x, y - .09, z, .05, .03, h)
    m.box(trim, x, y - .1, z - .14, w + .3, .2, .08)
    if shutters:
        for s in (-1, 1): m.box(plain(shutters), x + s * (w / 2 + .3), y - .04, z, .4, .05, h)


def house(m, wall, roof, seed, w=10, d=8, floors=2, shut='#2a3a30'):
    r = random.Random(seed); H = 3 * floors + .4; y = -d / 2
    m.box(CONC, 0, 0, -.5, w + .1, d + .1, .9); m.box(wall, 0, 0, .4, w, d, H - .4)
    m.gable(roof, 0, 0, H, d, w, 3, .5, .18, wall, rz=90)
    m.box(BRICK, w * .3, 1, H, .9, .9, 4)
    for f in range(floors):
        for i in range(3):
            x = (i - 1) * w / 3.2
            if f == 0 and i == 1: continue
            window(m, x, y, 1.2 + f * 3, lit=r.random() < .3, shutters=shut)
    m.box(WHITE, 0, y - .03, .4, 1.2, .08, 2.3); m.box(gloss(shut), 0, y - .07, .4, 1.0, .04, 2.2)
    m.box(PLANK, 0, y - 1.1, 0, 4, 2.2, .4); m.box(roof, 0, y - 1.2, 3.0, 4.4, 2.6, .15)
    for s in (-1.8, 1.8): m.box(WHITE, s, y - 2.1, .4, .15, .15, 2.6)


@model(.6)
def house1(m): house(m, M('siding', '#c8c0a8'), M('roof'), 1)
@model(.6)
def house2(m): house(m, M('siding', '#8a9aa8'), M('roof', '#a08070'), 2, 12, 8, 2, '#e8e8e8')
@model(.6)
def house3(m): house(m, BRICK, M('roof'), 3, 11, 8, 1, '#e0d8c8')


@model(.6)
def ranch(m):
    """A low Florida house."""
    W = M('stucco', '#e8d8c0'); m.box(W, 0, 0, -.3, 14, 9, 3.4); m.gable(M('clay'), 0, 0, 3.1, 9, 14, 1.8, .7, .2, W, rz=90)
    for x in (-5, -2.5, 3.5): window(m, x, -4.5, 1.0, 1.8, 1.4)
    m.box(gloss('#3a7a7a'), .5, -4.55, 0, 1.0, .06, 2.2)


@model(.6)
def barn(m):
    R = M('siding', '#8a2a20'); m.box(R, 0, 0, -.5, 12, 16, 6)
    m.wall(R, [(-6, 5.5), (6, 5.5), (4.5, 8.5), (0, 10.5), (-4.5, 8.5)], 16)
    for s in (-1, 1):
        m.wall(M('roof'), [(s * 6.5, 5.2), (s * 4.6, 8.7), (s * 4.4, 8.5), (s * 6.1, 5.2)], 17); m.wall(M('roof'), [(s * 4.6, 8.7), (0, 10.7), (0, 10.45), (s * 4.4, 8.5)], 17)
    m.box(WHITE, 0, -8.05, 0, 4.4, .1, 4.4); m.box(R, 0, -8.1, 0, 4, .1, 4.2)
    for s in (-1, 1): m.beam(WHITE, (-2 * s, -8.17, .1), (2 * s, -8.17, 4.1), .2, .05)
    m.cyl(CONC, 9, 3, -.5, 2.5, 14, n=18); m.ball(STEEL, 9, 3, 13.5, 2.5, flat=0)


def storefront(m, seed, wall, awn, floors=2, w=9):
    r = random.Random(seed); H = 4 + 3.2 * (floors - 1); d = 10; y = -d / 2
    m.box(wall, 0, 0, -.3, w, d, H + .3); m.box(STONE, 0, y - .1, H - .3, w + .2, .5, .5); m.box(STONE, 0, y - .05, 3.9, w, .3, .25)
    m.box(plain('#2a2a28'), 0, y - .05, 0, w - .6, .15, 3.2)
    win(m, -1, y - .14, .6, w - 3.6, 2.3, r.choice(['#d8a868', '#e0c090', '#c8d0d8']), True); m.box(PANE, w / 2 - 1.4, y - .13, 0, 1.2, .02, 2.6)
    for i in range(4): m.box(plain('#2a2a28'), -1 - (w - 3.6) / 2 + i * (w - 3.6) / 3, y - .15, .6, .08, .05, 2.3)
    m.box(gloss(awn), 0, y - .15, 3.2, w - .8, .12, .65)
    m.box(lamp('#e8d8b0'), 0, y - .22, 3.5, w * .45, .02, .05)
    n = int(w / .6)
    for i in range(n):
        x = -w / 2 + .3 + i * (w - .6) / n; ww = (w - .6) / n
        m.sheet(M('tent', awn if i % 2 else '#e8e0d0'), lambda u, v, x=x: (x + u * ww, y - .1 - 1.5 * v, 3.15 - .7 * v), 1, 1)
    for f in range(1, floors):
        for i in range(3): window(m, (i - 1) * w / 3.3, y, 4.9 + (f - 1) * 3.2, 1.2, 1.8, M('stone'), r.random() < .25)


@model(.6)
def store1(m): storefront(m, 1, BRICK, '#2a5a3a')
@model(.6)
def store2(m): storefront(m, 2, M('brick2'), '#8a2020', 3, 10)
@model(.6)
def store3(m): storefront(m, 3, M('stucco', '#d8c8a8'), '#2a4a7a', 2, 8)
@model(.6)
def store4(m): storefront(m, 4, M('brick', '#c8b0a0'), '#c88a20', 3, 9)


@model(.6)
def cinema(m):
    W = M('stucco', '#c8b8a0'); m.box(W, 0, 0, -.3, 14, 12, 10); m.box(W, 0, -6, 9.7, 6, .6, 2.5, top=(.7, 1))
    m.box(gloss('#7a1a1a'), 0, -7.2, 3.6, 10, 2.6, 1.6, .05); m.box(lamp('#f0e0c0'), 0, -8.52, 3.8, 9.4, .02, 1.2)
    for i in range(3): m.box(BLACK, 0, -8.54, 4.0 + i * .32, 6 - i, .02, .16)
    m.box(gloss('#7a1a1a'), 0, -6.8, 5.2, .6, 1.6, 7); [m.box(glow('#ffb050'), 0, -7.62, 5.6 + i * 1.1, .4, .04, .8) for i in range(6)]
    for i in range(4): m.box(PLY, -4.5 + i * 3, -6.05, 0, 2.4, .1, 3)


def tenement(m, seed, wall, floors, w=12, shop=True):
    r = random.Random(seed); H = floors * 3.2 + 1; d = 12; y = -d / 2
    m.box(wall, 0, 0, -.3, w, d, H + .3); m.box(M('stone', '#a09888'), 0, y - .2, H - .6, w + .3, .8, .7); m.box(wall, 0, 0, H, w, d, .6)
    cols = int(w / 2.6)
    for f in range(1 if shop else 0, floors):
        for i in range(cols):
            x = (i - (cols - 1) / 2) * (w / cols); z = f * 3.2 + 1.2
            win(m, x, y - .04, z, 1.2, 1.8, r.choice(['#d8a060', '#c08850', '#8090b0', '#e0b070']) if r.random() < .3 else None)
            m.box(M('stone', '#b0a898'), x, y - .06, z + 1.8, 1.5, .14, .22); m.box(M('stone', '#b0a898'), x, y - .08, z - .12, 1.4, .18, .12)
            m.box(DARK, x, y - .05, z + .9, 1.2, .04, .06)
    if shop:
        m.box(plain('#1e2224'), 0, y - .05, 0, w - .4, .15, 3.6)
        win(m, -1.2, y - .14, .5, w - 4, 2.3, r.choice(['#e0b070', '#b0c0d0', '#d09060']), True)
        for i in range(1, 4): m.box(DARK, -1.2 - (w - 4) / 2 + i * (w - 4) / 4, y - .16, .5, .08, .05, 2.3)
        m.box(gloss(r.choice(['#7a2020', '#204a6a', '#2a5a3a', '#3a3a3a'])), 0, y - .6, 3.0, w - .4, 1.3, .6)
        m.box(PANE, w / 2 - 1.5, y - .13, 0, 1.3, .02, 2.6)


@model(.5)
def tenement1(m): tenement(m, 1, BRICK, 5)
@model(.5)
def tenement2(m): tenement(m, 2, M('brick2'), 6, 14)
@model(.5)
def tenement3(m): tenement(m, 3, M('stone', '#a08870'), 4, 10)
@model(.5)
def tenement4(m): tenement(m, 4, M('brick', '#b0a0a0'), 7, 13)


@model(.5)
def brownstone(m):
    W = M('sandstone', '#8a6450'); r = random.Random(5)
    for k in range(3):
        x = (k - 1) * 6.5; m.box(W, x, 0, -.3, 6.5, 10, 13.5); m.box(DARKW, x, -5.2, 12.8, 6.6, .8, .6)
        for f in range(4):
            for i in range(3):
                if f == 0 and i == 0: continue
                win(m, x - 2 + i * 2, -5.04, 1.8 + f * 2.9, 1.1, 2, '#d8a060' if r.random() < .3 else None); m.box(DARK, x - 2 + i * 2, -5.06, 2.8 + f * 2.9, 1.1, .03, .06); m.box(W, x - 2 + i * 2, -5.1, 3.85 + f * 2.9, 1.5, .25, .25)
        m.box(DARKW, x - 2, -5.03, 1.5, 1.3, .06, 2.6); m.stairs(W, x - 2, -7.4, 0, 1.8, 8, .19, .3)


@model(.5)
def office(m):
    """A slab government block."""
    m.box(M('facade', '#a8a498'), 0, 0, 0, 40, 20, 32)
    for i in range(21): m.box(CONC, -20 + i * 2, -10.2, 4, .5, .6, 28)
    m.box(CONC, 0, 0, 32, 41, 21, 1.5); m.box(CONC, 0, -11, 4, 42, 3, 1); m.box(PANE, 0, -10.1, 0, 36, .2, 4)
    for i in range(6): m.box(CONC, -18 + i * 7.2, -12, 0, 1, 1, 4)


@model(.5)
def campusHall(m):
    m.box(BRICK, 0, 0, -.3, 36, 14, 13); m.gable(M('roof'), 0, 0, 12.7, 14, 36, 4, .5, .3, BRICK, rz=90)
    r = random.Random(3)
    for f in range(3):
        for i in range(12):
            x = -16 + i * 2.9
            if abs(x) > 5: window(m, x, -7, 1.2 + f * 3.8, 1.3, 2.4, WHITE, r.random() < .2)
    for i in range(6): m.cyl(WHITE, -5 + i * 2, -10, 1, .45, 9, .4, 14)
    m.box(STONE, 0, -8.8, 0, 13, 4, 1); m.box(WHITE, 0, -8.8, 10, 13, 4, 1.2); m.gable(M('roof'), 0, -8, 11.2, 13, 5.6, 3, .3, .3, WHITE)
    m.box(DARKW, 0, -7.05, 1, 2.4, .1, 3.4); m.stairs(STONE, 0, -12.8, 0, 8, 5, .2, .4)
    m.cyl(WHITE, 0, 0, 15, 2, 4, n=8, smooth=False); m.lathe(plain('#6a8a7a'), [(2.2, 19), (1.8, 20.5), (0, 22)], n=12)


@model(.5)
def church(m):
    W = M('siding'); m.box(W, 0, 0, -.3, 10, 18, 6.3); m.gable(M('roof'), 0, 0, 6, 10, 18, 5, .4, .2, W)
    m.box(W, 0, -10, -.3, 4, 4, 12.3); m.box(M('roof'), 0, -10, 12, 4.2, 4.2, 9, top=.02); m.box(DARKW, 0, -12.05, 0, 1.8, .1, 3)
    for i in range(5):
        for s in (-1, 1): m.box(lamp('#c8a0d0'), s * 5.02, -6 + i * 3, 1.8, .05, 1.2, 3)


@model(.5)
def medHouse(m):
    """Whitewashed coastal houses."""
    r = random.Random(8)
    for i in range(6):
        w = r.uniform(5, 8); h = r.uniform(4, 9); x = i * 6.5 - 16; y = r.uniform(-2, 3); c = r.choice(['#f0ece4', '#e8dcc8', '#f4f0e8', '#e0c8a8'])
        m.box(M('stucco', c), x, y, -2, w, 7, h + 2); m.box(M('stucco', c), x, y, h, w + .2, 7.2, .4)
        if r.random() < .4: m.ball(M('stucco', c), x, y, h, w * .3, flat=0)
        for k in range(int(h / 3)):
            for s in (-1.3, 1.3):
                m.box(plain(r.choice(['#2a5a9a', '#3a7a6a', '#2a4a7a'])), x + s, y - 3.53, 1 + k * 3, 1.0, .08, 1.5)
        m.arch(M('stucco', c), x, y - 3.6, 0, 1.3, 1.6, .2, .3, 8); m.box(plain('#5a3a20'), x, y - 3.52, 0, 1.3, .06, 2.2)


@model(.5)
def terminalBldg(m):
    m.box(CONC, 0, 0, 0, 80, 24, 12); m.box(PANE, 0, -12.05, 3, 76, .2, 7); [win(m, -38 + i * 4, -12.2, 3, 3.4, 7, '#a89878', True) for i in range(20)]
    for i in range(21): m.box(CONC, -40 + i * 4, -12.3, 0, .6, .8, 12)
    m.box(plain('#d8d8d4'), 0, -2, 12, 84, 30, 1.2)
    for x in (-20, 20): m.box(plain('#c8c8c4'), x, -22, 4, 3, 20, 3); m.box(DARK, x, -30, 0, 1, 1, 4)


@model(.5)
def controlTower(m):
    m.cyl(CONC, 0, 0, 0, 3.5, 30, 3, 12); m.cyl(CONC, 0, 0, 30, 3, 3, 6, 12); m.cyl(PANE, 0, 0, 33, 6, 4, 7, 12, smooth=False); m.cyl(WHITE, 0, 0, 37, 7.5, 1, n=12)
    m.rod(STEEL, (0, 0, 38), (0, 0, 46), .2); m.ball(glow('#ff2010'), 0, 0, 46, .5, sub=1)


@model(.5)
def hangar(m):
    m.sheet(IRON, lambda u, v: (math.cos(u * math.pi) * 15, (v - .5) * 30, math.sin(u * math.pi) * 11), 16, 1, uvr=(0, 0, 18, 12))
    m.wall(M('iron', '#c0c0c0'), [(math.cos(i / 16 * math.pi) * 15, math.sin(i / 16 * math.pi) * 11) for i in range(17)], .3, 0, -15)
    m.box(DARK, 0, -15.2, 0, 18, .2, 7)


@model(.5)
def diner(m):
    m.box(M('planks', '#8a6040'), 0, 0, -.3, 18, 10, 4.3); m.gable(M('roof', '#806050'), 0, 0, 4, 10, 18, 3.5, .8, .25, M('planks', '#8a6040'), rz=90)
    for i in range(5):
        if i != 2: window(m, -7 + i * 3.5, -5, 1, 2.4, 1.8, DARKW)
    m.box(PANE, 0, -5.05, 0, 2, .1, 2.6)
    m.rod(DARK, (12, -4, 0), (12, -4, 9), .25); m.box(gloss('#7a1a1a'), 12, -4, 8, 6, .6, 2.6, .1); m.box(lamp('#ffcf80'), 12, -4.32, 8.3, 5.4, .02, 2)
    for i in range(5): m.box(gloss('#7a1a1a'), 10 + i, -4.35, 8.8, .6, .03, 1)


@model(.5)
def lodge(m):
    W = M('stucco', '#c8a080'); m.box(W, 0, 0, -.3, 16, 9, 4); m.box(W, 3, 1, 3.7, 7, 6, 3)
    for i in range(14): m.cyl(BARK, -7.5 + i * 1.15, -4.4, 3.3, .12, .6, n=6, rx=90)
    for x in (-6, -3, 3, 6): window(m, x, -4.5, 1.1, 1.4, 1.5, M('wood'), True)
    m.box(WOOD, 0, -4.55, 0, 1.4, .1, 2.4); m.box(PLANK, 0, -6, 3, 8, 3, .2)
    for x in (-3.8, 3.8): m.box(PLANK, x, -7.3, 0, .25, .25, 3)


@model(.5)
def gasStation(m):
    m.box(WHITE, 0, 0, 5, 14, 8, .8); m.box(gloss('#c02020'), 0, 0, 5.2, 14.05, 8.05, .4)
    for x in (-4, 4): m.box(WHITE, x, 0, 0, .4, .4, 5); m.box(lamp('#ffffff'), x, 0, 4.95, 3, 5, .05); m.box(CONC, x, 0, 0, 1.2, 4, .2)


@model(.5)
def apartments(m): tenement(m, 9, M('brick2', '#d8c0a8'), 3, 20, False)
