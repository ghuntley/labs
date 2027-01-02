# Sledges, tents, landboats, boats and the starship. Front faces -Y.
from reg import *


def sledge_frame(m, L=2.6, W=.7, mat=WOOD):
    for s in (-1, 1):
        x = s * W / 2
        pts = curve([(x, L / 2, .03), (x, 0, .03), (x, -L / 2 + .3, .04), (x, -L / 2 - .15, .25), (x, -L / 2 - .1, .5), (x, -L / 2 + .2, .48)], 5)
        m.tube(mat, pts, .028, 6, flat=1.6, up=(0, 0, 1))
        m.tube(mat, [(x, L / 2, .3), (x, -L / 2 + .1, .3), (x, -L / 2 - .12, .42)], .022, 6)
        for i in range(5):
            y = L / 2 - .15 - i * (L - .6) / 4; m.rod(mat, (x, y, .04), (x, y, .3), .02, n=5)
        m.tube(mat, curve([(x, L / 2 - .1, .3), (x, L / 2 + .15, .7), (x, L / 2 + .3, .95)], 4), .022, 6)
    m.rod(mat, (-W / 2, L / 2 + .3, .95), (W / 2, L / 2 + .3, .95), .025)
    m.rod(HIDE, (-.2, L / 2 + .3, .95), (.2, L / 2 + .3, .95), .032)
    for i in range(6):
        y = L / 2 - .1 - i * (L - .5) / 5; m.box(mat, 0, y, .28, W + .06, .06, .03)
    for i in range(5): m.box(PLANK, (i - 2) * .13, .1, .31, .11, L - .3, .025)
    m.mark('tow', 0, -L / 2 - .1, .3); m.mark('push', 0, L / 2 + .75, 0)


@model(.6, False)
def sledge(m):
    sledge_frame(m)
    # load under a lashed tarpaulin
    m.loft(cloth('#7a5a3a'), [(-1.0, .2, .1, .45, 3), (-.85, .33, .24, .56, 3.5), (-.3, .35, .3, .62, 3.5), (.4, .35, .28, .6, 3.5), (1.0, .33, .25, .57, 3.5), (1.12, .2, .12, .46, 3)], 16)
    for y in (-.7, -.25, .2, .65, .95):
        m.tube(HIDE, [(-.37, y, .32), (-.37, y, .7), (-.25, y, .9), (.25, y, .9), (.37, y, .7), (.37, y, .32)], .012, 5)
    m.tube(fur('#b8ac98'), [(-.38, .55, 1.0), (.38, .55, 1.0)], .13, 12)
    m.tube(cloth('#8a3a2a'), [(0, -.9, .98), (0, .2, 1.02)], .11, 10)
    m.box(PLATE, .0, .95, .8, .3, .25, .22, .03)
    for s in (-1, 1): m.tube(HIDE, [(s * .3, -1.4, .3), (s * .1, -2.4, .5), (0, -3.2, .85)], .01, 4)


@model(.6, False)
def sledgeBare(m): sledge_frame(m, mat=TIMBER)
@model(.6, False)
def sledgeOld(m):
    sledge_frame(m, 2.2, .65, TIMBER); m.ball(cloth('#6a6050'), 0, .2, .55, .4, (.8, 1.5, .6), 2, jit=.15)


@model(0, False)
def ski(m):
    m.loft(M('wood', '#c09070'), [(.9, .04, .01, .01, 4), (-.7, .045, .012, .012, 4), (-.9, .04, .01, .05, 4), (-1.0, .02, .008, .13, 4)], 8)
    m.box(HIDE, 0, 0, .02, .1, .12, .05, .01)
@model(0, False)
def pole(m):
    m.rod(WOOD, (0, 0, 0), (0, 0, -1.25), .012, n=5); m.cyl(HIDE, 0, 0, -1.12, .06, .01, n=8); m.cyl(HIDE, 0, 0, -.12, .018, .14, n=6)


def tent_shell(m, mat, R=1.7, H=1.9, n=8, two=False):
    def f(u, v):
        a = u * 2 * math.pi; k = (u * n) % 1; sag = math.sin(k * math.pi) * .07 * math.sin(v * math.pi)
        r = R * (1 - v) ** .85 * (1 - sag) + .04
        return (r * math.cos(a), r * math.sin(a), H * v ** 1.05)
    m.sheet(mat, f, n * 4, 8, two=two, uvr=(0, 0, 10, 3))
    return f


@model(.5)
def tent(m):
    f = tent_shell(m, M('tent', '#b8643a'))
    for i in range(8):
        m.tube(WOOD, [f(i / 8, v / 6) for v in range(7)], .018, 5)
        a = i / 8 * 6.283; p = V(f(i / 8, .5))
        m.rod(plain('#c8b898'), p, (math.cos(a) * 2.8, math.sin(a) * 2.8, 0), .008, n=4)
        m.ball(SNOW, math.cos(a + .4) * 1.75, math.sin(a + .4) * 1.75, -.05, .5, (1.4, 1, .4), 1, rz=math.degrees(a) + 110)
    m.torus(DARK, 0, -1.25, .65, .38, .04, 16, 6, rx=55)
    m.cyl(glow('#c86a30'), 0, -1.27, .65, .36, .02, n=16, rx=55)
    m.cyl(DARK, 0, 0, 1.85, .08, .15, n=8)


def chabe(m, x=0, y=0, z=0):
    with m.at(x, y, z):
        m.lathe(DARK, [(0, 0), (.16, 0), (.17, .03), (.15, .08), (.13, .1)], n=20)
        m.cyl(glow('#ff7a30'), 0, 0, .1, .1, .16, n=16)
        for i in range(10):
            a = i * .628; m.rod(BRONZE, (math.cos(a) * .125, math.sin(a) * .125, .09), (math.cos(a) * .125, math.sin(a) * .125, .28), .008, n=4)
        m.lathe(BRONZE, [(.14, .27), (.14, .3), (.08, .33), (0, .33)], n=20)
        m.torus(STEEL, 0, 0, .3, .15, .01, 20, 5)


@model(.5)
def stove(m): chabe(m)


def tracks(m, x, L, H=.9):
    for s in (-1, 1):
        with m.at(s * x): m.loft(plain('#1c1c1e'), [(-L / 2, .3, .15, H * .6, 4), (-L / 2 + .5, .32, H / 2, H / 2, 5), (L / 2 - .5, .32, H / 2, H / 2, 5), (L / 2, .3, .15, H * .6, 4)], 12)
        for i in range(6):
            y = -L / 2 + .7 + i * (L - 1.4) / 5
            m.cyl(IRONM, s * (x + .3), y, H * .45, H * .36, .08, n=12, ry=s * 90)
            m.cyl(BRONZE, s * (x + .36), y, H * .45, .1, .06, n=8, ry=s * 90)


@model()
def landboat(m):
    """Karhidish tracked freighter, shaped like a river barge."""
    tracks(m, 1.35, 8)
    hull = M('planks', '#8a5a48')
    m.loft(hull, [(-5.6, .5, .3, 2.0, 3), (-4.8, 1.4, .6, 1.8, 4), (-3.5, 1.8, .7, 1.7, 5), (4.2, 1.8, .7, 1.7, 5), (5.2, 1.5, .6, 1.8, 4)], 20)
    m.box(IRONM, 0, .3, 2.38, 3.7, 8.6, .12)
    # cab
    m.box(M('wood', '#d0a080'), 0, -3.2, 2.4, 3.0, 2.2, 1.7, .15, top=(.92, .9), seg=2)
    m.box(PANE, 0, -4.28, 3.1, 2.4, .08, .7, rx=-5)
    for s in (-1, 1):
        m.box(PANE, s * 1.47, -3.2, 3.1, .06, 1.5, .65); m.cyl(WARM, s * 1.0, -5.0, 2.0, .18, .1, n=12, rx=90); m.torus(BRONZE, s, -5.05, 2.0, .2, .04, 12, 5, rx=90)
    m.gable(SLATE, 0, -3.2, 4.1, 3.2, 2.4, .6, .2, .1, WOOD)
    # cargo house
    m.box(M('planks', '#a08870'), 0, 1.4, 2.5, 3.3, 6.2, 1.9, .05)
    for i in range(7): m.box(IRONM, 0, -1.6 + i, 2.5, 3.4, .1, 1.9)
    m.loft(cloth('#6a5a48'), [(-1.8, 1.7, .1, 4.4, 4), (-1.6, 1.75, .55, 4.5, 3), (4.4, 1.75, .55, 4.5, 3), (4.6, 1.7, .1, 4.4, 4)], 16)
    m.cyl(IRONM, 1.1, -2.3, 4, .12, 1.2, n=8); m.cyl(IRONM, 1.1, -2.3, 5.2, .2, .15, .22, 8)
    for s in (-1, 1):
        m.rod(BRONZE, (s * 1.85, -4, 3.0), (s * 1.85, -2.2, 3.0), .03, n=5)
        for y in (-4, -3.1, -2.2): m.rod(IRONM, (s * 1.85, y, 2.45), (s * 1.85, y, 3.0), .025, n=4)
        for k in range(4): m.box(IRONM, s * 1.9, -3.2, 1.2 + k * .35, .06, .5, .04)
    m.cyl(BRONZE, 0, -5.5, 2.2, .06, .8, .03, 6)
    m.mark('seat', .6, -3.2, 2.6)


@model()
def truck(m):
    """Orgota prison transport."""
    tracks(m, 1.3, 7)
    g = M('metal', '#9aa0a0')
    m.box(M('iron', '#7c8084'), 0, 1.0, 1.0, 3.0, 6.4, 2.9, .08)
    for i in range(9): m.box(g, 0, -2.1 + i * .78, 1.0, 3.1, .12, 2.9)
    m.box(g, 0, -3.4, 1.0, 2.8, 2.2, 2.3, .2, top=(.95, .85), seg=2)
    m.box(PANE, 0, -4.42, 2.3, 2.2, .1, .6, rx=-8)
    m.box(BLACK, 0, 4.22, 2.8, 1.2, .05, .2)
    for s in (-1, 1): m.cyl(COLD, s * .9, -4.5, 1.6, .16, .08, n=10, rx=90)
    with m.detail():
        # bumper, exhaust stack, roof hatches, door seams and steps
        m.box(IRONM, 0, -4.6, .9, 3.0, .25, .3, .04); m.box(BLACK, 0, -4.52, 1.4, 1.1, .06, .5)
        m.cyl(IRONM, 1.5, -2.3, 1.5, .09, 3.0, n=8)
        for y in (0, 2.6): m.box(g, 0, y, 3.88, 1.2, 1.0, .15, .04)
        for s in (-1, 1):
            m.box(IRONM, s * 1.5, -3.4, .95, .3, .8, .05)
            m.rod(IRONM, (s * 1.35, -4.2, 2.6), (s * 1.75, -4.3, 2.7), .02, n=4); m.box(IRONM, s * 1.78, -4.3, 2.5, .06, .15, .35)
        m.box(BLACK, 0, 4.21, 1.1, .03, .03, 2.6)
        for s in (-1, 1):
            for z in (1.5, 3.2): m.box(IRONM, s * 1.2, 4.23, z, .3, .05, .1)


@model()
def car(m):
    """A small, quiet electric car."""
    body = gloss('#16181c')
    m.loft(body, [(-2.0, .5, .2, .6, 3), (-1.8, .8, .32, .65, 3.5), (-.8, .88, .38, .7, 4), (.9, .88, .4, .72, 4), (1.8, .8, .32, .7, 3.5), (2.0, .55, .2, .7, 3)], 20)
    m.loft(PANE, [(-.9, .7, .05, 1.05, 3), (-.4, .72, .5, 1.1, 3.5), (.8, .72, .5, 1.1, 3.5), (1.4, .7, .05, 1.05, 3)], 16)
    m.loft(body, [(-.45, .6, .04, 1.58, 3), (-.2, .7, .08, 1.6, 3), (.7, .7, .08, 1.6, 3), (.95, .6, .04, 1.56, 3)], 12)
    for s in (-1, 1):
        for y in (-1.25, 1.25):
            m.cyl(plain('#111111'), s * .72, y, .36, .36, .24, n=16, ry=s * 90, b=.05); m.cyl(STEEL, s * .95, y, .36, .2, .03, n=12, ry=s * 90)
        m.ball(WARM, s * .55, -1.95, .75, .1)
        m.box(glow('#ff2010'), s * .6, 2.0, .75, .2, .04, .08)
        m.box(STEEL, s * .89, 0, .8, .02, 3, .03)
        for y in (-.7, .1, .8): m.box(BLACK, s * .878, y, .5, .012, .015, .42)
        m.box(STEEL, s * .895, -.05, .95, .03, .14, .025); m.box(body, s * .95, -.6, 1.08, .14, .08, .09, .02)
    for y in (-2.02, 2.02): m.box(STEEL, 0, y, .45, 1.3, .1, .1, .03)


@model()
def packer(m):
    tracks(m, 1.4, 5, 1.1)
    m.cyl(IRONM, -1.9, -3.6, .8, .8, 3.8, n=20, ry=90)
    for s in (-1, 1): m.beam(IRONM, (s * 1.9, -3.6, .8), (s * 1.2, -2, 1.4), .2)
    m.box(M('planks', '#a04030'), 0, 0, 1.1, 3, 4.6, 1.0, .1)
    m.box(WOOD, 0, -.6, 2.1, 2.4, 2.2, 1.6, .1); m.box(PANE, 0, -1.72, 2.7, 2, .06, .7)
    m.gable(SLATE, 0, -.6, 3.7, 2.6, 2.4, .6, .2, .1, WOOD)
    with m.detail():
        m.cyl(IRONM, .9, 1.2, 2.1, .12, 2.2, n=8); m.cyl(IRONM, .9, 1.2, 4.3, .2, .12, n=8)
        for k in range(8):
            a = k * .785; m.box(STEEL, 0, -3.6 + math.cos(a) * .8, .8 + math.sin(a) * .8 - .04, 3.7, .08, .08)
        for s in (-1, 1): m.box(PANE, s * 1.21, -.6, 2.7, .05, 1.4, .7); m.cyl(WARM, s * .8, -2.32, 1.7, .15, .08, n=10, rx=90)


def hull(m, mat, L, W, D, inner=None):
    def f(u, v):
        t = v * 2 - 1; w = W * max(.02, (1 - abs(t) ** (2.2 if t < 0 else 3)) ** .6)
        a = (u - .5) * math.pi; sheer = D + .25 * D * abs(t) ** 2
        return (math.sin(a) * w, t * L / 2, sheer - math.cos(a) * D * (1 - .5 * abs(t) ** 3))
    m.sheet(mat, f, 12, 16, two=True, uvr=(0, 0, 2, L / 2))
    for u in (0, 1): m.tube(inner or WOOD, [f(u, i / 16) for i in range(17)], .04 * W + .02, 6)
    return f


@model(.6, False)
def rowboat(m):
    hull(m, M('planks', '#b09880'), 4.2, .75, .6)
    for y in (-1, 0, 1.1): m.box(PLANK, 0, y, .42, 1.3 if abs(y) < 1.05 else 1.0, .28, .04)
    m.box(PLANK, 0, 0, .12, .6, 2.6, .04)
    m.mark('seat', 0, 0, .3)
@model(0, False)
def oar(m):
    m.rod(RAW, (-.5, 0, 0), (1.6, 0, 0), .025, n=6); m.box(RAW, 1.9, 0, -.01, .7, .16, .02, .005)


@model(.6, False)
def launch(m):
    hull(m, M('planks', '#6a7a88'), 11, 1.9, 1.6)
    m.prism(PLANK, [(0, -5.3), (1.3, -3), (1.85, 0), (1.5, 4), (.8, 5.3), (-.8, 5.3), (-1.5, 4), (-1.85, 0), (-1.3, -3)], .1, z=1.3)
    m.box(M('planks', '#d8d0c0'), 0, .3, 1.4, 2.2, 3.2, 1.9, .08); m.box(WARM, 0, -1.32, 2.4, 1.6, .05, .5)
    for s in (-1, 1): m.box(WARM, s * 1.11, .3, 2.4, .05, 2, .45)
    m.box(WOOD, 0, .3, 3.3, 2.6, 3.6, .15, .05)
    m.rod(WOOD, (0, -2.5, 1.4), (0, -2.5, 8), .1, .06); m.rod(WOOD, (0, -2.5, 3), (0, 4, 4.5), .06)
    m.ball(WARM, 0, -2.5, 8.1, .15); m.mark('lamp', 0, -1, 3.7)


@model()
def litter(m):
    """The royal litter, crusted with yellow sapphires."""
    m.box(GOLD, 0, 0, 1.0, 1.3, 1.8, .25, .05)
    for sx in (-1, 1):
        m.rod(WOOD, (sx * .75, -3, 1.1), (sx * .75, 3, 1.1), .05)
        for sy in (-1, 1): m.cyl(GOLD, sx * .58, sy * .82, 1.2, .05, 1.5, n=8)
    m.lathe(GOLD, [(1.1, 2.7), (1.0, 2.85), (.5, 3.2), (.1, 3.6), (0, 3.9)], n=4, rz=45, smooth=False, s=(1, 1.3, 1))
    m.box(M('brocade', '#e0b040'), 0, .5, 1.25, 1, .5, .9, .05)
    r = random.Random(1)
    for i in range(40): m.ball(gloss('#f0c020'), r.choice((-.66, .66)), r.uniform(-.85, .85), r.uniform(1.03, 1.22), .035, sub=1)


@model(.4, False)
def starship(m):
    """A NAFAL ship standing on its tail like a great fish. 90 m tall."""
    H = M('hull', '#b8c0cc')
    prof = [(0, 6), (4, 7), (7, 12), (9.5, 22), (11, 36), (10.5, 50), (8.5, 64), (5.5, 76), (2.5, 85), (.4, 92), (0, 93)]
    m.lathe(H, prof, n=48, s=(1, .72, 1))
    for z, r in ((22, 9.6), (36, 11.1), (50, 10.6), (64, 8.6)): m.lathe(DARK, [(r, z), (r + .15, z + .3), (r, z + .6)], n=48, s=(1, .72, 1))
    m.lathe(glow('#9ac8ff'), [(10.75, 44), (10.8, 44.6)], n=48, s=(1, .72, 1))
    for i in range(4):
        with m.at(rz=45 + i * 90):
            m.wall(H, [(8, 40), (10, 14), (22, 0), (24, 0), (20, 10), (12, 30)], 1.4, b=.4)
            m.cyl(DARK, 22.5, 0, 0, 3, 1, 2.4, 16)
            m.cyl(M('thrust', '#ff8040'), 5, 0, 5, 2.2, 3, 1.4, 16)
    m.box(glow('#ffe8c0'), 0, -7.3, 16, 3, .6, 4.5)
    with m.detail():
        # sensor spines, strakes and vents along the hull
        def rad_at(z):
            for (r0, z0), (r1, z1) in zip(prof, prof[1:]):
                if z0 <= z <= z1: return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
            return 0
        for i in range(8):
            a = i * .785 + .39
            if i % 2:  # strakes following the hull
                m.tube(DARK, [(math.cos(a) * rad_at(z), math.sin(a) * rad_at(z) * .72, z) for z in (24, 30, 36, 42)], [.1, .35, .35, .1], 5)
            if i % 2 == 0:
                R = rad_at(70); m.rod(DARK, (math.cos(a) * R * .9, math.sin(a) * R * .65, 70), (math.cos(a) * (R + 3), math.sin(a) * (R + 3) * .72, 76), .18, .04, 5)
            R = rad_at(16); m.box(DARK, math.cos(a) * R, math.sin(a) * R * .72, 14, 1.6, 1.2, 5, .2, rz=math.degrees(a) + 90)
        m.rod(DARK, (0, 0, 92), (0, 0, 101), .25, .03, 6)
    # the curved exitway
    pts = curve([(0, -7, 16), (0, -12, 14), (0, -20, 7), (0, -28, 1), (0, -32, 0)], 6)
    m.tube(H, pts, 1.8, 8, flat=.15, up=(0, 0, 1))
    m.mark('foot', 0, -33, 0); m.mark('port', 0, -8, 16)


@model()
def beacon(m):
    for i in range(3):
        a = i * 2.09; m.rod(IRONM, (math.cos(a) * 1.5, math.sin(a) * 1.5, 0), (0, 0, 9), .06)
    for z in (2, 4, 6): m.torus(IRONM, 0, 0, z, 1.5 * (1 - z / 9), .04, 3, 4)
    m.ball(glow('#ff3020'), 0, 0, 9.2, .25); m.box(PLATE, 1.5, 1, 0, 1, .7, .8, .05)
