# Upcars, weather blimps, sky freighters and the stranger things that move through Feed.
# Vehicles face -Y (forward is +z in the game) with their origin at the centre of the hull.
from reg import *


def air(ao=.5): return model(ao, False)


def thruster(m, x, y, z, r=.32, c='#40c8ff', body=DARK):
    m.lathe(body, [(r * .7, -.12), (r, -.06), (r * 1.05, .05), (r * .8, .14), (0, .16)], x, y, z, 16)
    m.cyl(glow(c), x, y, z - .14, r * .72, .03, n=16); m.torus(CHROME, x, y, z - .1, r * .85, .03, 16, 5)


def upcar(m, L, W, H, col, cab=(0, 1), nose=.5, fin=0, c='#40c8ff', trim=CHROME, pods=True, sq=3.2):
    """A hovering car. cab is the centre and half length of the canopy."""
    P = paint(col); h = L / 2
    m.body(P, [(-h, W * .35, H * .25, -H * .2, 2.5), (-h * .85, W * .8, H * .6, -H * .1, sq), (-h * .4, W, H, 0, sq), (h * .4, W, H * 1.05, H * .05, sq), (h * .88, W * .88, H * .8, H * .1, sq), (h, W * .6, H * .5, H * .1, 2.5)], 24, 4)
    cy, cl = cab
    m.body(glass('#101820'), [(cy - cl, W * .6, .03, H * .75, 2.5), (cy - cl * .45, W * .74, H * 1.15, H * .8, 2.6), (cy + cl * .4, W * .72, H * 1.1, H * .8, 2.6), (cy + cl, W * .55, .03, H * .8, 2.5)], 20, 4)
    m.body(P, [(cy - cl * .4, W * .5, .03, H * 1.93, 3), (cy, W * .55, .05, H * 1.95, 3), (cy + cl * .4, W * .5, .03, H * 1.9, 3)], 12, 3)
    m.body(DARK, [(-h * .8, W * .6, .05, -H * .8, 3), (0, W * .85, H * .3, -H * .85, 3), (h * .8, W * .7, .05, -H * .7, 3)], 12, 3)
    for s in (-1, 1):
        m.tube(trim, [(s * W * .82, -h * .8, 0), (s * W * 1.0, -h * .4, .02), (s * W * 1.0, h * .4, .05), (s * W * .88, h * .85, .08)], .025, 5)
        m.tube(glow(c), [(s * W * .9, -h * .5, -H * .55), (s * W * .93, 0, -H * .55), (s * W * .9, h * .5, -H * .5)], .02, 4)
        m.ball(glow('#e8f4ff'), s * W * .5, -h * .93, -H * .05, .13, (1.6, .6, .45), 2)
        if pods:
            for y in (-h * .55, h * .55): thruster(m, s * W * .78, y, -H * .75, .3 * W, c)
        if fin: m.side(P, [(h * .3, H * .6), (h * 1.02, H * .5), (h * 1.08, H * .6 + fin), (h * .85, H * .6 + fin)], .06, s * W * .7, b=.02)
        m.cyl(DARK, s * W * .4, h * .97, H * .05, H * .32, .12, n=14, rx=-90); m.cyl(glow(c), s * W * .4, h * .97 + .12, H * .05, H * .24, .02, n=14, rx=-90)
    m.tube(glow('#ff2010'), [(-W * .6, h * .97, H * .45), (0, h * 1.01, H * .48), (W * .6, h * .97, H * .45)], .03, 5)


@air()
def gryphon(m): upcar(m, 5.2, 1.15, .42, '#b8401c', (.2, 1.6), fin=.45, sq=3.6)
@air()
def swarp(m):
    upcar(m, 4.6, 1.0, .28, '#e8ecf2', (.3, 1.0), c='#ff40a0', sq=2.4)
    for s in (-1, 1): m.prism(paint('#e8ecf2'), [(s * .8, -.2), (s * 1.7, 1.2), (s * 1.7, 1.7), (s * .8, 1.6)], .06, z=-.05)
    m.box(paint('#202028'), 0, 2.0, .55, 1.8, .35, .04, .01)
    for s in (-1, 1): m.box(DARK, s * .5, 2.0, .2, .04, .15, .36)
@air()
def familyCar(m): upcar(m, 5.0, 1.1, .48, '#3a6a8a', (0, 1.7), sq=4, c='#80ffd0')
@air()
def trafficCar(m): upcar(m, 4.6, 1.0, .36, '#d0d4dc', (.1, 1.3), pods=False)
@air(0)
def farCar(m):
    m.loft(paint('#c8ccd4'), [(-2.3, .5, .15, 0), (-1, 1, .4, 0), (1.2, 1, .4, 0), (2.3, .7, .25, 0)], 8)
    m.loft(PANE, [(-1, .6, .05, .35), (0, .7, .45, .35), (1.3, .6, .05, .35)], 8)
    m.box(glow('#ff2010'), 0, 2.3, 0, 1.2, .1, .1); m.box(glow('#e0f0ff'), 0, -2.3, -.1, 1, .1, .1)


@air(.3)
def blimp(m):
    """A weather blimp, 60 m long, with cloud seeders slung beneath."""
    secs = [(-30 + 60 * t, 9 * math.sin(math.pi * min(.999, max(.001, t))) ** .55 * (1.1 - .3 * t), 0) for t in [i / 16 for i in range(17)]]
    m.loft(gloss('#e4e0d8'), [(y, max(r, .05), max(r, .05), 0) for y, r, _ in secs], 28, sharp=80)
    for y0, c in ((-8, '#e0503a'), (-4, '#f0b030'), (10, '#3a80c0')):
        r0 = 9 * math.sin(math.pi * (y0 + 30) / 60) ** .55 * (1.1 - .3 * (y0 + 30) / 60) + .08; r1 = 9 * math.sin(math.pi * (y0 + 33) / 60) ** .55 * (1.1 - .3 * (y0 + 33) / 60) + .08
        m.loft(gloss(c), [(y0, r0, r0, 0), (y0 + 3, r1, r1, 0)], 28, cap=False)
    for i in range(4):
        with m.at(ry=45 + i * 90): m.side(gloss('#d0ccc4'), [(16, 5), (29, 2), (31, 11), (25, 11)], .5)
    m.body(DARK, [(-8, .5, .4, -9.5), (-5, 1.8, 1.4, -10), (4, 1.8, 1.4, -10), (7, .6, .5, -9.6)], 12, 3)
    m.box(WARM, 0, -1, -10.3, 3.7, 6, .5)
    for s in (-1, 1):
        m.rod(STEEL, (s * 6, 6, -5), (s * 11, 6, -7), .3); m.cyl(STEEL, s * 11, 4, -7, 1.3, 4, 1.0, 12, rx=-90)
        for k in range(4): m.cyl(STEEL, s * 3, -14 + k * 8, -11, .25, 3, n=6)
    m.ball(glow('#ff3020'), 0, 0, 9.3, .5)


@air(.4)
def freighter(m):
    """A sky freighter stacked with containers."""
    r = random.Random(3)
    m.body(M('hullp', '#6a7078'), [(-60, 4, 4, 2, 3), (-45, 12, 7, 0, 4), (40, 13, 7, 0, 4), (58, 10, 6, 1, 4)], 16, 3)
    for i in range(10):
        for j in range(3):
            for k in range(r.randint(1, 3)): m.box(M('iron', r.choice(['#a04030', '#30608a', '#c08a30', '#40704a', '#8a8a90'])), (j - 1) * 7.5, -36 + i * 8, 6.5 + k * 5, 7, 7.4, 4.8)
    m.box(HULL, 0, 48, 6, 16, 10, 14, .5); m.box(glow('#ffd890'), 0, 42.9, 16, 13, .3, 1.6)
    for s in (-1, 1):
        for y in (-30, 0, 30):
            m.box(DARK, s * 15, y, -3, 6, 4, 3); m.cyl(DARK, s * 20, y, -6, 5, 6, 4.5, 14); m.cyl(glow('#60b0ff'), s * 20, y, -6.3, 4, .4, n=14)
    for x in (-6, 0, 6): m.cyl(glow('#ff9040'), x, 58, 1, 2.6, .6, n=12, rx=-90)


@air(.3)
def needle(m):
    m.body(CHROME, [(-50, .05, .05, 0), (-25, 1.6, 1.6, 0), (20, 2.6, 2.4, 0), (40, 2, 2, 0)], 12, 4)
    m.prism(CHROME, [(0, 0), (14, 34), (0, 30), (-14, 34)], .4, z=-.2); m.side(CHROME, [(22, 2), (40, 2), (42, 10)], .4)
    m.cyl(glow('#80c0ff'), 0, 40, 0, 1.7, 1, n=12, rx=-90); m.box(glow('#c0e0ff'), 0, 0, .6, 4.9, 30, .25)


@air(.4)
def shuttle(m):
    m.body(gloss('#e6e6e2'), [(-22, .5, .5, -1), (-15, 4, 3.2, 0, 3), (10, 5, 4, 0, 3.5), (20, 4.5, 3.6, 0, 3.5)], 20, 4)
    m.prism(gloss('#d8d8d4'), [(0, -8), (16, 14), (16, 19), (-16, 19), (-16, 14)], .8, z=-2.5)
    m.side(gloss('#d04030'), [(8, 3), (20, 3), (22, 13), (18, 13)], .7)
    m.body(PANE, [(-18, 1.5, .3, .8), (-15, 2.8, 1.2, 2.4), (-12, 2, .3, 3)], 10, 2)
    for x, z in ((-2.2, -1), (2.2, -1), (0, 1.6)): m.cyl(DARK, x, 19.5, z, 1.2, 3, 1.8, 14, rx=-90)


@air(.3)
def drone(m):
    m.ball(WHITE, 0, 0, 0, .5, (1, 1.3, .5), 2)
    for i in range(4):
        a = .785 + i * 1.571; x, y = math.cos(a) * .9, math.sin(a) * .9
        m.rod(DARK, (0, 0, 0), (x, y, .05), .05, n=5); m.torus(DARK, x, y, .08, .35, .04, 14, 4)
    m.box(plain('#b08a58'), 0, 0, -.75, .6, .6, .5, .02); m.ball(glow('#ff3030'), 0, -.62, 0, .07, sub=1)


@air(0)
def gull(m):
    m.body(plain('#f0f0f0'), [(-.3, .01, .01, 0), (-.15, .06, .06, 0), (.1, .07, .06, 0), (.3, .03, .01, 0)], 6, 2)
    for s in (-1, 1):
        m.sheet(plain('#d8dce0'), lambda u, v, s=s: (s * u * .7, (v - .5) * (.22 - .15 * u) + u * u * .1, math.sin(u * 2.6) * .14), 4, 1)


@air(0)
def bird(m):
    """The metal toy bird everyone carried that spring."""
    m.body(CHROME, [(-.07, .004, .004, .01), (-.04, .025, .025, .01), (.01, .03, .03, 0), (.07, .004, .004, .01)], 10, 3)
    m.spike(GOLD, (0, -.065, .012), (0, -.1, .008), .008, 6)
    for s in (-1, 1):
        m.prism(chrome('#c0d0ff'), [(s * .02, -.02), (s * .12, .0), (s * .11, .04), (s * .02, .03)], .004, z=.01)
        m.ball(glow('#40c0ff'), s * .018, -.045, .022, .005, sub=1)


@air(.4)
def protein(m):
    """A giant rideable protein: knotted ribbons of beads."""
    r = random.Random(4); cols = ['#e86a8a', '#f0b040', '#60c0a0', '#7080e0']
    for k in range(4):
        pts = []; p = V((0, 0, 0)); d = rv(r).normalized()
        for i in range(22):
            d = (d + rv(r, .7) - p * .12).normalized(); p = p + d * 1.1; pts.append(p.copy())
        c = curve(pts, 3); mat = gloss(cols[k])
        m.tube(mat, c, [.45 + .2 * math.sin(i * .8) for i in range(len(c))], 8)
        for i in range(0, len(c), 5): m.ball(mat, *c[i], .7, sub=2)
    m.rbox(hide('#5a3020'), 0, 0, 3.2, 1.2, 1.6, .4, .15)


@air(.4)
def whale(m):
    """A polymer-coated whale for corporate team building."""
    skin = gloss('#3c4a5c')
    m.body(skin, [(-9, .6, .8, 0, 2.5), (-7.5, 1.7, 1.9, .1, 3), (-3, 2.2, 2.3, 0, 2.4), (3, 1.6, 1.7, 0), (8, .5, .7, .2), (10.5, .3, .3, .3)], 20, 4)
    for s in (-1, 1):
        m.prism(skin, [(0, 10), (s * 3.6, 12.4), (s * 3.2, 13), (0, 11.8)], .25, z=.2, b=.1)
        m.prism(skin, [(s * 1.8, -3), (s * 4.2, -.8), (s * 4, -.3), (s * 1.8, -1.8)], .2, z=-1, b=.08)
        m.ball(BLACK, s * 1.95, -4.5, -.4, .15, sub=1)
    for i in range(7):
        y = -6 + i * 2; w = [1.95, 2.2, 2.2, 2.05, 1.8, 1.5, 1.15][i]
        m.loft(chrome('#8098b0'), [(y, w + .04, w * 1.05 + .04, .05, 2.3), (y + .25, w + .04, w * 1.05 + .04, .05, 2.3)], 20, cap=False)
    m.side(skin, [(3, 1.5), (5, 1.2), (5.2, 2.4)], .3)


def hull(m, mat, L, W, D, inner=None):
    def f(u, v):
        t = v * 2 - 1; w = W * max(.02, (1 - abs(t) ** (2.2 if t < 0 else 2.6)) ** .6)
        a = (u - .5) * math.pi; sheer = D + .35 * D * abs(t) ** 2
        return (math.sin(a) * w, t * L / 2, sheer - math.cos(a) * D * (1 - .5 * abs(t) ** 3))
    m.sheet(mat, f, 12, 18, two=True, uvr=(0, 0, 2, L / 2))
    for u in (0, 1): m.tube(inner or WOOD, [f(u, i / 18) for i in range(19)], .05, 6)
    return f


@air(.6)
def whaleboat(m):
    """Deck at z = 0."""
    with m.at(0, 0, -.5):
        hull(m, M('siding', '#e8e4d8', .6), 9, 1.3, 1.1)
        m.prism(M('deck'), [(0, -4), (.8, -2.6), (1.1, 0), (.8, 2.6), (0, 4), (-.8, 2.6), (-1.1, 0), (-.8, -2.6)], .05, z=.45)
        for y in (-2.4, -1.2, 1.2, 2.4): m.box(WOOD, 0, y, .78, 2.2 if abs(y) < 2 else 1.7, .3, .05)
        m.cyl(WOOD, 0, 3.0, .5, .2, .5, n=10); m.torus(plain('#b0a080'), 0, -3.1, .6, .3, .1, 12, 6)
        m.box(gloss('#2050a0'), 0, 0, .95, 2.66, 3, .08)


@air(0)
def oar(m):
    m.rod(RAW, (-.6, 0, 0), (2.4, 0, 0), .03, n=6); m.box(RAW, 2.8, 0, -.012, .9, .2, .025, .005)


@model()
def beetle(m):
    """Beetle Bob, the prize machine."""
    shell = paint('#30b060')
    m.cyl(DARK, 0, 0, 0, 1.3, .4, 1.2, 20, b=.05)
    m.ball(shell, 0, .2, 1.9, 1.3, (1, 1.1, 1.2), 3)
    m.tube(DARK, [(0, .2 - 1.44 * math.cos(a), 1.9 + 1.57 * math.sin(a)) for a in [i / 12 * math.pi for i in range(13)]], .04, 5)
    for i in range(6):
        a = i * 1.05; m.ball(GOLD, math.cos(a) * 1.15, .2 + math.sin(a) * 1.25, 2.3 + (i % 2) * .4, .22, (1, 1, 1), 2)
    m.ball(EBONY, 0, -1.0, 2.6, .75, sub=3)
    for s in (-1, 1):
        m.ball(WHITE, s * .32, -1.6, 2.8, .24, sub=2); m.ball(BLACK, s * .32, -1.82, 2.8, .11, sub=1)
        m.tube(DARK, curve([(s * .3, -1.1, 3.2), (s * .6, -1.3, 3.9), (s * 1.0, -1.6, 4.1)], 4), .04, 6); m.ball(glow('#ff40a0'), s * 1.0, -1.6, 4.1, .14, sub=2)
        for k in range(3): m.tube(DARK, [(s * 1.0, -.5 + k * .7, 1.4), (s * 1.7, -.6 + k * .8, 1.5), (s * 1.8, -.7 + k * .9, 0)], .08, 6)
    m.tube(glow('#ffe040'), [(math.sin(a) * .35, -1.72 + abs(a) * .1, 2.45 - math.cos(a) * .15) for a in [-1.2 + i * .3 for i in range(9)]], .04, 5)
    m.box(CHROME, 0, -1.25, .5, 1.0, .3, .8, .05); m.box(glow('#ff8020'), 0, -1.41, .65, .7, .03, .4)
    r = random.Random(2)
    for i in range(8): m.ball(gloss(r.choice(NEON)), r.uniform(-.8, .8), -1.5 - r.uniform(0, .5), .12, .12, sub=1)


@air(.5)
def mutant(m):
    """A swamp mutant from the hallway game."""
    g = gloss('#4a8a2a')
    m.ball(g, 0, 0, 0, .4, (1, .8, 1.1), 3, jit=.2, seed=2)
    for i in range(3): m.ball(glow('#ffe020'), (i - 1) * .16, -.3, .15 + (i % 2) * .1, .08, sub=2); m.ball(BLACK, (i - 1) * .16, -.37, .15 + (i % 2) * .1, .035, sub=1)
    m.ball(plain('#300808'), 0, -.3, -.12, .16, (1.3, .4, .6), 2)
    for i in range(6): m.spike(WHITE, ((i - 2.5) * .06, -.36, -.06), ((i - 2.5) * .06, -.37, -.13), .02)
    for i in range(5):
        a = i * 1.257; m.tube(g, curve([(math.cos(a) * .2, math.sin(a) * .2, -.3), (math.cos(a) * .45, math.sin(a) * .45, -.5), (math.cos(a + .5) * .5, math.sin(a + .5) * .5, -.8)], 3), taper(7, .09, .01), 6)


@air(.5)
def lizard(m):
    g = gloss('#50c040')
    m.body(g, [(-.3, .01, .01, 0), (-.24, .06, .045, .01), (-.17, .04, .04, 0), (-.05, .08, .055, 0), (.1, .06, .045, 0), (.4, .005, .005, 0)], 10, 3)
    m.torus(glow('#ff3080'), 0, -.17, 0, .05, .012, 12, 5, rx=90)
    for s in (-1, 1):
        m.ball(BLACK, s * .045, -.25, .035, .015, sub=1)
        for y in (-.1, .08): m.tube(g, [(s * .05, y, 0), (s * .13, y - .02, 0), (s * .15, y - .05, -.06)], .018, 5)


@model()
def wheel(m):
    """A hospital transport wheel."""
    m.torus(WHITE, 0, 0, 1.5, 1.4, .12, 40, 8, rx=90); m.torus(glow('#60d0ff'), 0, -.12, 1.5, 1.4, .025, 40, 4, rx=90)
    m.torus(STEEL, 0, 0, 1.5, 1.2, .04, 32, 5, rx=90)
    for i in range(6):
        a = i * 1.047; m.rod(STEEL, (math.cos(a) * .3, .1, 1.5 + math.sin(a) * .3), (math.cos(a) * 1.3, .1, 1.5 + math.sin(a) * 1.3), .03, n=5)
    m.rbox(cloth('#8ab0c8'), 0, 0, .7, .6, .15, 1.6, .06)
    m.rbox(WHITE, 0, 0, 0, 1.2, .8, .2, .08)


@air(.5)
def gurney(m):
    m.rbox(WHITE, 0, 0, .7, .8, 2.0, .12, .05); m.rbox(cloth('#a8c8d8'), 0, 0, .82, .7, 1.9, .1, .04)
    m.body(cloth('#d8e4ec'), [(-.8, .15, .08, .95), (-.3, .25, .14, .98), (.4, .27, .15, 1.0), (.55, .15, .08, .95)], 12, 3)
    m.ball(plain('#d8b098'), 0, .7, 1.02, .1, sub=2); m.box(glow('#60d0ff'), 0, 0, .67, .5, 1.5, .03)


@model()
def captain(m):
    """An inflatable pool in the shape of a cartoon captain's head."""
    m.lathe(gloss('#f0c090'), [(0, .05), (3.6, .05), (3.7, .1)], n=40)
    m.torus(gloss('#f0c090'), 0, 0, .5, 4, .55, 48, 12)
    m.cyl(M('pool', '#30b0e0'), 0, 0, .6, 3.6, .02, n=40)
    for s in (-1, 1):
        m.ball(gloss('#f0c090'), s * 4.5, 0, .6, .6, (.6, 1, 1), 2)
        m.ball(WHITE, s * 1.2, 4.1, 1.3, .7, (1, .6, 1.1), 3); m.ball(EBONY, s * 1.2, 3.72, 1.35, .3, (1, .5, 1.2), 2)
    m.torus(gloss('#d02030'), 0, -4.3, .6, .9, .12, 20, 6, rx=90, arc=180, a0=180)
    with m.at(0, 5.2, 0, rx=12):
        m.cyl(gloss('#203a90'), 0, 0, 0, 2.6, 1.6, 3.2, 28, b=.2); m.cyl(EBONY, 0, -1.2, .1, 2.6, .2, n=24, b=.08); m.cyl(GOLD, 0, 0, .3, 2.75, .3, 2.85, 28)
        m.ball(GOLD, 0, -2.95, 1.1, .4, (1, .4, 1), 2)
