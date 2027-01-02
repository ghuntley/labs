# Wagons, motor cars, an early aeroplane and starships. Front faces -Y.
from reg import *
from props import barrel, crate, sack


def spoked(m, x, y, z, r, w=.07, n=12, wood=None, tyre=IRONM):
    wood = wood or M('raw', '#b08860')
    with m.at(x, y, z, ry=90):
        m.lathe(wood, [(r - .07, -w / 2), (r - .01, -w / 2), (r - .01, w / 2), (r - .07, w / 2), (r - .07, -w / 2)], n=28, sharp=40)
        m.lathe(tyre, [(r - .012, -w / 2 - .003), (r + .005, -w / 2 - .003), (r + .005, w / 2 + .003), (r - .012, w / 2 + .003)], n=28, sharp=40)
        m.lathe(wood, [(0, -.14), (.06, -.14), (.1, -.05), (.1, .05), (.06, .14), (0, .14)], n=12)
        for k in (-.08, .08): m.torus(IRONM, 0, 0, k, .09, .012, 12, 4)
        for i in range(n):
            a = i / n * 2 * math.pi
            m.rod(wood, (math.cos(a) * .08, math.sin(a) * .08, 0), (math.cos(a) * (r - .06), math.sin(a) * (r - .06), 0), .022, .016, 5)


WHEELS = [(-.95, -1.25, .55), (.95, -1.25, .55), (-.95, 1.25, .7), (.95, 1.25, .7)]


@model(.6, False)
def wheel(m): spoked(m, 0, 0, 0, .7)


def wagon_body(m, canvas='#d8ccb0', paint_='#4a6a7a', wheels=True, tongue=True):
    body = M('planks', paint_); L, W, Z = 3.8, 1.4, .95
    m.box(PLANK, 0, 0, Z, W, L, .08)
    for s in (-1, 1):
        m.box(body, s * W / 2, 0, Z, .06, L, .65)
        m.box(body, 0, s * L / 2, Z, W, .06, .6)
        for k in range(6): m.box(TIMBER, s * (W / 2 + .04), -L / 2 + .1 + k * (L - .2) / 5, Z - .02, .05, .08, .7)
        m.box(TIMBER, s * (W / 2 + .02), 0, Z + .63, .1, L + .05, .05)
        m.box(TIMBER, s * .4, 0, Z - .15, .12, L, .15)
    for y, r in ((-1.25, .55), (1.25, .7)):
        m.box(TIMBER, 0, y, r - .06, 1.9, .12, .12); m.box(TIMBER, 0, y, r + .06, 1.2, .14, Z - r - .2)
    m.beam(TIMBER, (0, -1.25, .6), (0, 1.25, .72), .1)
    if wheels:
        for x, y, r in WHEELS: spoked(m, x, y, r, r)
    # bows and canvas
    bows = [-1.5 + i * .62 for i in range(6)]
    def arch(a, y, k=1.0):
        t = (a - .5) * math.pi * 1.15
        return (math.sin(t) * .82 * k, y, Z + .95 + math.cos(t) * 1.15 * k if abs(t) < 1.57 else Z + .95 - (abs(t) - 1.57) * 1.4)
    for y in bows: m.tube(RAW, [arch(i / 12, y, .98) for i in range(13)], .02, 5, cap=False)
    def f(u, v):
        y = -1.95 + v * 3.9
        flare = max(0, abs(v - .5) * 2 - .75) * 4
        sag = .035 * abs(math.sin((y + 1.5) / .62 * math.pi))
        wr = .012 * noise.noise(V((u * 8, v * 12, 0)))
        p = V(arch(u, y, 1.02 - sag + wr + flare * .06))
        p.y += (v - .5) * .5 * flare * math.sin(u * math.pi)
        return p
    m.sheet(sail(canvas), f, 20, 30, two=False, uvr=(0, 0, 3, 4))
    # gathered ends
    for s in (-1, 1):
        def g(u, v, s=s):
            a = u * 2 * math.pi; rr = 1 - v * .55
            return (math.cos(a) * .78 * rr, s * (1.6 + v * .12) + .03 * math.sin(a * 14) * v, Z + 1.15 + math.sin(a) * .9 * rr)
        m.sheet(sail(canvas), g, 28, 3, two=False, uvr=(0, 0, 4, 1))
    # driver's bench and footboard
    m.box(PLANK, 0, -2.15, Z + .5, 1.3, .4, .06); m.box(PLANK, 0, -1.95, Z + .55, 1.3, .05, .3)
    m.box(PLANK, 0, -2.55, Z + .05, 1.3, .5, .05, rx=-20)
    for s in (-1, 1): m.beam(TIMBER, (s * .6, -1.9, Z), (s * .6, -2.7, Z + .1), .06); m.box(IRONM, s * .55, -2.15, Z + .05, .04, .3, .45)
    # cargo and fittings
    crate(m, -.2, .6, Z + .08, .8); sack(m, .1, -.6, Z + .08); sack(m, 0, 1.3, Z + .5, 40)
    with m.at(W / 2 + .3, .1, Z - .1): barrel(m, 0, 0, 0, .7)
    m.box(body, -W / 2 - .15, -.2, Z + .1, .25, .9, .35, .01)
    m.lathe(IRONM, [(0, 0), (.12, 0), (.15, .25), (0, .22)], .3, 2.1, Z - .4, 10)
    m.rod(IRONM, (.75, -1.7, Z), (.8, -2.0, Z + 1.0), .02, n=5)
    # tie-down ropes, iron straps, a shovel and a coil of rope along the sides
    rope = plain('#8a7450')
    for s in (-1, 1):
        for y in bows:
            p = V(arch(.02 if s < 0 else .98, y, 1.02)); m.rod(rope, p, (s * (W / 2 + .07), y + .1, Z + .3), .008, n=3)
            m.box(IRONM, s * (W / 2 + .07), y + .1, Z + .25, .03, .05, .12, -1)
        for y in (-L / 2 + .1, L / 2 - .1): m.box(IRONM, s * (W / 2 + .07), y, Z + .4, .02, .12, .2, -1)
    m.rod(RAW, (-W / 2 - .1, .4, Z + .5), (-W / 2 - .1, 1.5, Z + .55), .018, n=5); m.box(IRONM, -W / 2 - .1, 1.6, Z + .45, .02, .25, .2)
    for k in range(3): m.torus(rope, -W / 2 - .1 - k * .02, -1.1, Z + .35, .16 - k * .02, .015, 12, 4, ry=90)
    m.rod(IRONM, (.3, 2.1, Z - .18), (.3, 1.95, Z), .01, n=3)
    if tongue:
        m.beam(TIMBER, (0, -1.3, .55), (0, -5.2, .85), .1)
        m.beam(TIMBER, (-.8, -2.9, .68), (.8, -2.9, .68), .08)
        for s in (-1, 1): m.beam(IRONM, (s * .5, -1.9, .6), (0, -3.2, .7), .03)


@model()
def wagon(m): wagon_body(m)

@model()
def wagon2(m): wagon_body(m, '#b8a888', '#8a4a3a')

@model()
def wagonBody(m):
    """The driven wagon; its wheels turn separately."""
    wagon_body(m, wheels=False)

@model()
def wagonOpen(m):
    """A farm wagon heaped with hay."""
    m.box(PLANK, 0, 0, .9, 1.6, 3.6, .1)
    for s in (-1, 1):
        for k in range(5): m.beam(TIMBER, (s * .8, -1.6 + k * .8, .95), (s * 1.1, -1.6 + k * .8, 1.8), .07)
        for z in (1.3, 1.7): m.beam(TIMBER, (s * (.8 + (z - .95) * .35), -1.8, z), (s * (.8 + (z - .95) * .35), 1.8, z), .06)
    for x, y, r in WHEELS: spoked(m, x * 1.05, y, r, r, n=10)
    for y, r in ((-1.25, .55), (1.25, .7)): m.box(TIMBER, 0, y, r - .05, 2, .12, .95 - r)
    m.ball(M('stubble', '#e0c080'), 0, 0, 1.5, 1, (1.05, 1.9, .9), 3, jit=.15)
    r = random.Random(2)
    for i in range(40):
        a, e = r.uniform(0, 6.28), r.uniform(-.1, 1.3); d = V((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
        p = V((d.x * 1.0, d.y * 1.8, 1.5 + d.z * .85)); m.spike(plain('#c8a860'), p, p + (d + rv(r, .6)).normalized() * .3, .02, 3)
    m.beam(TIMBER, (0, -1.8, .7), (0, -4, .3), .1)


# ---------------------------------------------------------------- motor cars
def carwheel(m, x, y, z, r=.38, c='#c8b890'):
    with m.at(x, y, z, ry=90):
        m.torus(plain('#1c1c1c'), 0, 0, 0, r - .045, .05, 24, 8)
        m.torus(gloss(c), 0, 0, 0, r - .1, .025, 24, 5)
        m.cyl(gloss(c), 0, 0, -.08, .07, .16, n=10); m.cyl(BRONZE, 0, 0, -.1, .04, .2, n=8)
        for i in range(12):
            a = i / 12 * 6.283; m.rod(gloss(c), (math.cos(a) * .06, math.sin(a) * .06, 0), (math.cos(a) * (r - .1), math.sin(a) * (r - .1), 0), .018, .014, 5)


def motorcar(m, c='#14161a', top=True, box=False, wheels=True):
    P = gloss(c); L = M('leather', '#2a201a')
    for s in (-1, 1):
        m.box(IRONM, s * .4, 0, .5, .06, 3.2, .1)
        if wheels:
            carwheel(m, s * .72, -1.25, .38); carwheel(m, s * .72, 1.25, .38)
        # mudguards and running board
        for y in (-1.25, 1.25):
            m.sheet(P, lambda u, v, s=s, y=y: (s * (.6 + u * .26), y + math.sin((v - .5) * 2.8) * .48, .4 + math.cos((v - .5) * 2.8) * .48 - (u - .5) ** 2 * .1), 4, 14)
        m.box(IRONM, s * .72, 0, .42, .26, 1.6, .03)
        m.cyl(BRONZE, s * .38, -1.55, 1.05, .1, .16, n=14, rx=90); m.cyl(glow('#ffe0a0'), s * .38, -1.71, 1.05, .085, .01, n=14, rx=90)
    for y in (-1.25, 1.25): m.rod(IRONM, (-.72, y, .38), (.72, y, .38), .03, n=6)
    # radiator and bonnet
    m.side(BRONZE, [(-1.62, .62), (-1.52, .62), (-1.52, 1.25), (-1.62, 1.25)], .62, b=.02)
    m.box(IRONM, 0, -1.63, .68, .5, .02, .5)
    for k in range(8): m.box(DARK, -.21 + k * .06, -1.645, .7, .015, .01, .46)
    m.cyl(BRONZE, 0, -1.57, 1.25, .03, .06, n=8)
    m.loft(P, [(-1.52, .3, .3, .93, 3), (-1.1, .33, .31, .94, 3), (-.7, .38, .33, .95, 3.5)], 16)
    m.loft(P, [(-.72, .4, .34, .95, 3.5), (-.5, .58, .36, .95, 4)], 16)
    m.rod(IRONM, (0, -1.62, .6), (0, -1.8, .6), .015, n=5); m.rod(IRONM, (0, -1.8, .6), (.12, -1.8, .5), .015, n=5)
    # tub
    end = .55 if box else 1.6
    mid = (end - .5) / 2; ln = end + .5
    m.box(P, 0, mid, .58, 1.2, ln, .1)
    for s in (-1, 1): m.box(P, s * .6, mid, .6, .05, ln, .62, .02)
    m.box(P, 0, end, .6, 1.24, .06, .7, .02)
    seats = [.15] if box else [.15, 1.2]
    for y in seats:
        m.box(L, 0, y, .68, 1.1, .5, .25, .06, seg=2); m.box(L, 0, y + .28, .85, 1.1, .14, .55, .06, rx=-10, seg=2)
    # windscreen and wheel
    for s in (-1, 1): m.rod(IRONM, (s * .55, -.5, 1.25), (s * .55, -.45, 1.8), .015, n=5)
    m.rod(IRONM, (-.55, -.45, 1.8), (.55, -.45, 1.8), .015, n=5); m.rod(IRONM, (-.55, -.48, 1.5), (.55, -.48, 1.5), .01, n=4)
    m.rod(IRONM, (.3, -.5, .9), (.3, -.2, 1.35), .02, n=6); m.torus(WOOD, .3, -.2, 1.35, .19, .015, 20, 5, rx=-35)
    m.tube(BRONZE, [(-.62, -.4, 1.2), (-.66, -.6, 1.25), (-.68, -.75, 1.27)], [.015, .02, .07], 8, cap=False)
    if box:
        m.box(PLANK, 0, 1.15, .7, 1.3, 1.1, .08)
        for s in (-1, 1): m.box(PLANK, s * .65, 1.15, .75, .05, 1.1, .4); m.box(PLANK, 0, 1.15 + s * .55, .75, 1.3, .05, .4)
        crate(m, .2, 1.2, .78, .5, 10)
    elif top:
        T = M('cloth', '#2a2826')
        m.sheet(T, lambda u, v: ((u - .5) * 1.4, -.5 + v * 2.2, 2.0 + .1 * math.sin(u * math.pi) - .08 * abs(math.sin(v * math.pi * 3)) * .5), 8, 12, uvr=(0, 0, 2, 3))
        m.sheet(T, lambda u, v: ((u - .5) * 1.3, 1.7 - v * .1, 2.0 - v * .75), 6, 3)
        for s in (-1, 1):
            for y in (-.45, .6, 1.6): m.rod(IRONM, (s * .62, y, 1.2), (s * .66, y, 2.0), .012, n=4)
    with m.at(0, 1.75 if not box else 1.8, 1.0, 90): carwheel(m, 0, 0, 0, .34)
    m.ball(glow('#c02010'), -.5, 1.72, .8, .05, sub=1)
    # door seams, handles, bonnet louvres and a toolbox
    for s in (-1, 1):
        for y in seats:
            for e in (-.3, .3): m.box(BLACK, s * .626, y - .15 + e, .66, .006, .012, .52)
            m.box(BRONZE, s * .635, y - .35, 1.12, .02, .1, .02)
        for k in range(6): m.box(BLACK, s * (.335 + k * .008), -1.3 + k * .08, .95, .02, .03, .16)
        m.rod(BRONZE, (0, -1.5, 1.235), (0, -.75, 1.28), .008, n=4)
    m.box(IRONM, .72, .3, .45, .2, .5, .18, .015)


@model()
def maxwell(m): motorcar(m, '#1e2a3a', wheels=False)
@model()
def modelT(m): motorcar(m, '#121214', box=True)
@model()
def tourer(m): motorcar(m, '#3a1414')
@model(.5, False)
def carWheel(m): carwheel(m, 0, 0, 0)


# ---------------------------------------------------------------- aeroplane
def airfoil(m, mat, span, chord, x0, y, z, t=.12, dihedral=0, side=1):
    def sec(s):
        k = 1 - max(0, s - .85) * 3
        c = chord * k; x = side * (x0 + s * span); zz = z + s * span * dihedral
        return [(x, y + (u - .3) * c + (1 - k) * .3, zz + h * t * k) for u, h in ((0, 0), (.08, .6), (.3, 1), (.65, .6), (1, 0), (.65, -.1), (.3, -.15), (.08, -.2))]
    m.loft(mat, [sec(s) for s in (0, .3, .6, .85, .95, 1)], 8)


@model(.6, False)
def biplane(m):
    """A trainer of cloth and wire. Origin at the centre of the fuselage."""
    F = M('cloth', '#c8b070'); R = gloss('#8a2a20'); D = M('cloth', '#a89868')
    m.loft(F, [(-2.6, .42, .45, 0, 2.5), (-1.6, .45, .5, 0, 3.5), (0, .42, .5, 0, 4), (1.5, .3, .4, .05, 4), (3.2, .12, .25, .15, 3), (4.2, .03, .15, .2, 2)], 16)
    m.loft(STEEL, [(-3.0, .2, .2, 0), (-2.9, .42, .44, 0), (-2.5, .46, .48, 0)], 16)
    for y in (-.9, .3):
        m.cyl(BLACK, 0, y, .49, .3, .03, n=14); m.torus(HIDE, 0, y, .52, .31, .04, 16, 5)
        m.box(PANE, 0, y - .36, .5, .4, .02, .2, rx=-30)
    # pilot
    m.ball(M('leather', '#5a3a24'), 0, .35, .72, .14, (1, 1.1, 1.1), 2); m.box(BRONZE, 0, .21, .74, .2, .04, .05)
    m.ball(M('leather', '#5a3a24'), 0, .4, .52, .22, (1, .8, .6), 2)
    m.sheet(M('banner', '#e8e8e0'), lambda u, v: (.05 + .05 * math.sin(u * 8), .45 + u * .9, .6 + v * .1 - u * .05), 8, 1, two=False)
    for s in (-1, 1):
        airfoil(m, F, 4.6, 1.6, .3, -1.0, -.35, .14, .03, s); airfoil(m, F, 5.0, 1.6, 0, -1.3, 1.35, .14, .01, s)
        for x in (2.2, 4.2):
            for dy in (-.2, .8): m.rod(RAW, (s * x, -1.0 + dy, -.3 + x * .03), (s * x, -1.3 + dy, 1.38), .035, n=6, flat=.5)
            m.rod(DARK, (s * (x - 2), -1.1, -.3), (s * x, -1.4, 1.35), .008, n=3); m.rod(DARK, (s * x, -1.1, -.25), (s * (x - 2), -1.4, 1.35), .008, n=3)
        for dy in (-.2, .7): m.rod(STEEL, (s * .35, -1.2 + dy, .4), (s * .6, -1.4 + dy, 1.35), .025, n=5)
        # roundels
        for r, c, dz in ((.55, '#20306a', 0), (.37, '#e8e8e0', .005), (.18, '#a02020', .01)):
            m.cyl(plain(c), s * 3.6, -1.25, 1.515 + dz, r, .01, n=20)
        airfoil(m, F, 1.7, 1.0, 0, 3.6, .2, .07, 0, s)
        # undercarriage
        m.rod(STEEL, (s * .35, -1.9, -.4), (s * .9, -1.5, -1.3), .03, n=6); m.rod(STEEL, (s * .35, -1.0, -.4), (s * .9, -1.5, -1.3), .03, n=6)
        m.torus(plain('#1a1a1a'), s * .95, -1.5, -1.3, .3, .08, 18, 6, ry=90); m.cyl(F, s * .9, -1.5, -1.3, .28, .1, n=14, ry=90)
        for k in range(4): m.rod(IRONM, (s * .4, -2.5 + k * .2, .2), (s * .6, -2.4 + k * .2, .25), .03, n=5)
    m.rod(STEEL, (-.95, -1.5, -1.3), (.95, -1.5, -1.3), .03, n=6)
    m.side(F, [(3.0, .3), (3.8, 1.4), (4.3, 1.4), (4.4, .2)], .06)
    for k, c in enumerate(('#a02020', '#e8e8e0', '#20306a')): m.box(plain(c), 0, 4.45 + k * .15, .2, .05, .15, 1.1 - k * .1)
    m.rod(RAW, (0, 3.4, -.1), (0, 3.9, -.6), .03, n=5)


@model(0, False)
def propeller(m):
    m.lathe(STEEL, [(.15, 0), (.1, .15), (0, .25)], n=12, rx=90)
    for s in (-1, 1):
        with m.at(ry=0 if s > 0 else 180): m.loft(M('raw', '#8a5a30'), [[(w * math.cos(a), w * .4 * math.sin(a) + .02 * math.cos(a), z) for a in (0, 1.57, 3.14, 4.71)] for z, w in ((0, .06), (.4, .11), (.9, .1), (1.3, .04))])


# ---------------------------------------------------------------- starships
def hull(c): return M('hull', c)


def nozzle(m, x, y, z, r, c='#60b0ff', plume=True):
    with m.at(x, y, z, rx=-90):
        m.lathe(DARK, [(r * .8, -.5), (r * .7, 0), (r, r * 1.2), (r * .9, r * 1.2), (r * .6, .1)], n=20)
        m.cyl(glow(c), 0, 0, .2, r * .65, .05, n=16)
        if plume: m.lathe(M('thrust', c), [(r * .7, r), (r * .5, r * 3), (0, r * 7)], n=12)


def legs(m, pts, h):
    for x, y in pts:
        m.rod(STEEL, (x * .7, y, 0), (x, y, -h), .15, n=8); m.cyl(DARK, x, y, -h - .1, .5, .15, n=12)


def scout(m, parked=False):
    """The Libby: a lean one-man trader."""
    W, A = hull('#c8ccd0'), hull('#a8442a')
    m.loft(W, [(-9, .1, .1, -.2), (-7.5, .8, .5, -.1), (-5, 1.5, 1.0, 0, 2.4), (-1, 2.0, 1.4, .1, 2.6), (3, 2.2, 1.5, .1, 2.8), (6, 2.0, 1.3, .1, 2.8), (7, 1.7, 1.1, .1, 2.6)], 24)
    m.loft(PANE, [(-6.6, .3, .1, .55), (-5.5, .8, .45, .8), (-4, .95, .6, 1.0), (-2.5, .7, .4, 1.2), (-2, .2, .1, 1.3)], 16)
    m.loft(A, [(-1.2, 2.02, 1.42, .1, 2.6), (-.4, 2.06, 1.45, .1, 2.6)], 24, cap=False)
    m.loft(A, [(0, .5, .2, 1.5), (2, .7, .5, 1.6, 3), (6, .6, .4, 1.4, 3)], 12)
    for s in (-1, 1):
        m.prism(W, [(s * 1.5, -2), (s * 6.5, 3.5), (s * 6.5, 5.5), (s * 1.5, 5.5)][::s], .35, 0, 0, -.5, .08)
        m.prism(A, [(s * 5.2, 2.1), (s * 6.5, 3.5), (s * 6.5, 5.5), (s * 5.2, 5.5)][::s], .4, 0, 0, -.52, .05)
        with m.at(s * 3.2, 0, -.1):
            m.loft(W, [(-1.5, .3, .3, 0), (-.5, .85, .85, 0), (2, 1.0, 1.0, 0), (6.5, .95, .95, 0)], 18)
            m.loft(A, [(-.6, .86, .86, 0), (0, .92, .92, 0)], 18, cap=False)
            m.cyl(DARK, 0, -1.45, 0, .35, .1, n=14, rx=90)
        nozzle(m, s * 3.2, 6.5, -.1, .85, plume=not parked)
        with m.at(s * 6.4, 0, -.3, ry=s * 15): m.side(W, [(3.5, 0), (5, 2.2), (6, 2.2), (5.8, -.8)], .15)
        m.ball(glow('#ff3020' if s < 0 else '#30ff60'), s * 6.6, 4, -.3, .12, sub=1)
        for k in range(5): m.box(glow('#ffd8a0'), s * 2.08, .3 + k * .6, .5, .1, .35, .15)
    nozzle(m, 0, 7, .1, 1.0, plume=not parked)
    r = random.Random(3)
    for i in range(14): m.box(r.choice([DARK, STEEL, W]), r.uniform(-1.2, 1.2), r.uniform(1, 6), 1.35, r.uniform(.2, .6), r.uniform(.3, 1), r.uniform(.1, .35), .03)
    m.rod(STEEL, (.5, 3, 1.8), (.5, 4, 3.2), .03, n=4)
    m.rod(STEEL, (-.4, 4.5, 1.8), (-.4, 5.2, 2.7), .025, n=4); m.rod(STEEL, (0, -8.8, -.2), (0, -10, -.2), .03, .01, 4)
    for s in (-1, 1):
        m.tube(STEEL, [(s * 2.1, 3.4, -.3), (s * 2.3, 4.5, -.3), (s * 2.0, 6, -.3)], .08, 6)
        for k in range(4): m.box(DARK, s * 3.2, 3 + k * .5, .86, .7, .2, .06)
        m.box(DARK, s * 4.6, 4.6, -.16, .8, 1.2, .05); m.box(W, s * 1.9, -3, -.6, .3, 1.2, .3, .05)
    if parked: legs(m, [(0.01, -5), (-3.5, 3), (3.5, 3)], 2.6)


@model(.8, False)
def libby(m): scout(m)
@model()
def libbyParked(m):
    with m.at(0, 0, 2.7): scout(m, True)
    m.beam(STEEL, (1.5, 0, 1.6), (4.5, -1, 0), 1.2, .1)


def yacht_(m, parked=False):
    """Lazarus's yacht: long, pale and a little vain."""
    W, G = hull('#d8d4c8'), hull('#b08a40')
    m.loft(W, [(-16, .2, .15, 0), (-13, 1.6, 1.0, 0), (-8, 3.0, 2.0, .2, 2.3), (0, 3.8, 2.6, .3, 2.6), (8, 3.8, 2.6, .3, 2.8), (13, 3.2, 2.2, .3, 2.8), (14, 2.8, 1.9, .3, 2.6)], 28)
    m.loft(G, [(-8.2, 3.0, 2.02, .2, 2.3), (-7.6, 3.08, 2.07, .2, 2.3)], 28, cap=False)
    m.loft(PANE, [(-12, .8, .3, .9), (-10, 1.8, .8, 1.4), (-7, 2.0, .9, 1.9), (-5, 1.0, .4, 2.3)], 16)
    m.loft(W, [(-4, 1, .3, 2.6), (0, 1.8, 1.2, 2.8, 3), (9, 1.6, 1.0, 2.8, 3), (12, .8, .4, 2.4)], 16)
    for s in (-1, 1):
        m.prism(W, [(s * 3, -4), (s * 10, 8), (s * 10, 12), (s * 3, 12)][::s], .6, 0, 0, -.8, .15)
        with m.at(s * 10, 0, -.5):
            m.loft(W, [(2, .2, .2, 0), (4, 1.1, 1.1, 0), (13, 1.2, 1.2, 0)], 18); m.loft(G, [(5, 1.13, 1.13, 0), (6, 1.15, 1.15, 0)], 18, cap=False)
        nozzle(m, s * 10, 13, -.5, 1.05, '#80c0ff', not parked); nozzle(m, s * 1.4, 14, .3, 1.2, '#80c0ff', not parked)
        for k in range(12): m.box(glow('#ffe0b0'), s * 3.78, -3 + k * 1.0, .9, .12, .6, .25)
    m.side(G, [(6, 3.5), (12, 7), (14, 7), (13, 2.5)], .3)
    r = random.Random(8)
    for i in range(16): m.box(r.choice([DARK, STEEL, W]), r.uniform(-1, 1), r.uniform(0, 6), 3.75, r.uniform(.3, .8), r.uniform(.4, 1.4), r.uniform(.15, .4), .04)
    m.rod(STEEL, (.6, 2, 3.8), (.6, 3, 5.6), .04, n=4)
    for s in (-1, 1):
        with m.at(s * 3.7, 0, 0): m.loft(W, [(-3, .1, .1, -.5), (-1, .45, .5, -.5), (9, .45, .5, -.5), (11, .2, .2, -.5)], 10)
        for k in range(5): m.box(DARK, s * 6.5, 6 + k * .8, -.21, 1.4, .3, .06)
    if parked: legs(m, [(-2, -8), (2, -8), (-5, 8), (5, 8)], 4)


@model(.8, False)
def yacht(m): yacht_(m)
@model()
def yachtParked(m):
    with m.at(0, 0, 4.1): yacht_(m, True)


@model(.8, False)
def lander(m):
    """The Andy J.'s landing boat, standing on its tail."""
    W = hull('#b8b0a0'); A = hull('#3a5a7a')
    m.lathe(W, [(0, 3), (2.6, 3), (3.4, 5), (3.6, 10), (3.2, 16), (2.2, 21), (1, 24), (0, 25.5)], n=32)
    m.lathe(A, [(3.62, 9), (3.62, 10.5)], n=32); m.lathe(A, [(3.0, 17.2), (2.75, 18.4)], n=32)
    for k in range(10):
        a = k / 10 * 6.283; m.ball(glow('#ffd8a0'), math.cos(a) * 3.3, math.sin(a) * 3.3, 14.5, .3, sub=1)
    for k in range(4):
        with m.at(rz=k * 90 + 45):
            m.wall(A, [(3, 4), (7, 0), (7.5, 0), (6, 6), (3.4, 12)], .4, b=.08)
            m.cyl(DARK, 7.2, 0, 0, .9, .3, n=12)
            m.tube(STEEL, [(3.5, .5, 5), (3.75, .5, 8), (3.7, .5, 11.5)], .12, 6)
            with m.at(rz=45): m.box(W, 3.5, 0, 6, .6, 1.2, 2.2, .1); m.box(DARK, 3.82, 0, 6.5, .05, .8, 1)
    m.rod(STEEL, (0, 0, 25.3), (0, 0, 27.5), .08, .02, 5)
    for k in range(3):
        a = k * 2.09
        with m.at(math.cos(a) * 1.3, math.sin(a) * 1.3, 3.2, rx=180):
            m.lathe(DARK, [(.6, 0), (1.1, 1.6), (1.0, 1.6), (.5, .2)], n=16); m.cyl(glow('#ffb070'), 0, 0, .3, .6, .05, n=12)
            m.lathe(M('thrust', '#ffb070'), [(1, 1.5), (.8, 6), (0, 16)], n=12)


@model(.5, False)
def capsule(m):
    """Libby's long-orbiting capsule."""
    m.lathe(hull('#8a8478'), [(0, -2.2), (.5, -2), (.8, -1.2), (.85, 1.2), (.5, 2), (0, 2.2)], n=20, rx=90)
    for y in (-1, 0, 1): m.torus(BRONZE, 0, y, 0, .86, .05, 20, 5, rx=90)
    for k in range(4):
        with m.at(ry=k * 90): m.rod(STEEL, (0, 1.5, .6), (0, 2.5, 2.2), .02, n=4)
    m.ball(glow('#ffb050'), 0, -2.2, 0, .18, sub=2)


@model(0, False)
def jumpGate(m):
    for r, t, c in ((40, 1.5, '#3a4048'), (37, .5, None)):
        m.torus(hull(c) if c else glow('#60a0ff'), 0, 0, 0, r, t, 64, 8, rx=90)
    for k in range(12):
        with m.at(ry=k * 30): m.box(hull('#5a6068'), 0, 0, 38, 4, 6, 6, .5); m.box(glow('#ffb060'), 0, -3.05, 40, 2, .1, 1)


@model(.5, False)
def debrisRock(m):
    m.ball(STONE, 0, 0, 0, 5, (1.2, 1, .85), 3, jit=.45, seed=3, freq=1.1)

@model(.5, False)
def debrisRock2(m):
    m.ball(M('stone', '#c0a898'), 0, 0, 0, 5, (1, 1.3, .7), 3, jit=.5, seed=8, freq=1.3)

@model(.5, False)
def hulk(m):
    """A drifting container."""
    m.box(RUST, 0, 0, -2, 4, 9, 4, .1)
    for k in range(9): m.box(IRONM, 0, -4 + k, -2.05, 4.1, .15, 4.1)
    m.box(glow('#ff4020'), 0, -4.55, 1.2, 1, .1, .3)
    m.box(PLATE, .5, 1, 2, 2, 3, .5, .08); m.box(PLATE, 2.1, -2, -1, .3, 2, 1.5, .05)
    m.rod(STEEL, (-1, -3, 2), (-1.5, -3.5, 4), .05, n=4)
    with m.at(-2, 3, 0, ry=-30): m.box(RUST, 0, 0, 0, .1, 2.5, 2.5)


# ---------------------------------------------------------------- rail
@model()
def loco(m):
    K = gloss('#16161a')
    m.cyl(K, 0, 3, 2.6, 1.1, 8, n=24, rx=90)
    for k in range(5): m.torus(BRONZE, 0, -4 + k * 1.6, 2.6, 1.11, .04, 24, 4, rx=90)
    m.cyl(IRONM, 0, -5, 2.6, 1.15, .4, n=24, rx=90)
    m.lathe(K, [(.35, 3.5), (.3, 4.5), (.5, 5.2), (.4, 5.2)], 0, -4, n=14)
    m.lathe(BRONZE, [(.5, 3.5), (.45, 4.1), (0, 4.4)], 0, -1, n=14); m.lathe(K, [(.45, 3.5), (.4, 4.0), (0, 4.2)], 0, 1, n=14)
    m.box(K, 0, -5.2, 3.7, .6, .6, .6); m.cyl(glow('#ffe0a0'), 0, -5.5, 4.0, .25, .05, n=14, rx=90)
    m.box(gloss('#5a1a14'), 0, 4.3, 1.4, 3, 2.8, 1.6); m.box(K, 0, 4.3, 4.2, 3.4, 3.4, .2)
    for sx in (-1, 1):
        for sy in (-1, 1): m.box(gloss('#5a1a14'), sx * 1.4, 4.3 + sy * 1.3, 3, .15, .15, 1.2)
        for k in range(3):
            with m.at(sx * 1.0, -1.5 + k * 1.9, .9, ry=90): m.cyl(gloss('#7a1a14'), 0, 0, -.06, .9, .12, n=20); m.torus(STEEL, 0, 0, 0, .9, .06, 20, 4)
        m.box(STEEL, sx * 1.15, .4, .6, .06, 4, .12)
        m.cyl(K, sx * 1.1, -3.5, 1.2, .4, 1.2, n=12, rx=90)
    m.box(IRONM, 0, 0, 1.2, 2, 11, .4)
    m.prism(gloss('#7a1a14'), [(-1.3, -5.4), (1.3, -5.4), (0, -6.8)], .9, 0, 0, .2, top=.6)
    m.mark('stack', 0, -4, 5.3)
    m.lathe(BRONZE, [(.2, 3.7), (.12, 3.95), (0, 4.0)], 0, -2.5, n=10); m.cyl(BRONZE, .4, 2.2, 3.6, .06, .5, n=6)
    for s in (-1, 1):
        m.rod(BRONZE, (s * 1.15, -4.5, 3.0), (s * 1.15, 2.8, 3.0), .025, n=4); m.box(IRONM, s * 1.2, -1, 1.9, .4, 8, .05)
        m.tube(STEEL, [(s * .3, -1, 3.7), (s * 1.0, -1.2, 3.0), (s * 1.1, -1.4, 1.0)], .04, 5)

@model()
def boxcar(m):
    m.box(M('planks', '#a04a34'), 0, 0, 1.2, 3, 11, 3); m.box(M('planks', '#8a3a2a'), 0, 0, 1.4, 3.1, 2.4, 2.6)
    m.gable(IRONM, 0, 0, 4.2, 3.1, 11.1, .3, .1, .08, end=IRONM); m.box(IRONM, 0, 0, .9, 2.6, 11, .3)
    for y in (-4, -2.8, 2.8, 4):
        for s in (-1, 1): m.cyl(IRONM, s * .8 - .06, y, .5, .5, .12, n=14, ry=90)
    m.box(PLANK, 0, 0, 4.58, .5, 11, .05)
    for s in (-1, 1):
        m.box(IRONM, s * 1.56, 1, 4.0, .05, 5, .08)
        for k in range(7): m.box(IRONM, s * 1.55, -5, 1.5 + k * .4, .04, .5, .04, -1)
        for y in (-5.4, -3, 3, 5.4): m.box(M('planks', '#7a3024'), s * 1.52, y, 1.2, .06, .15, 3)

@model(0)
def track(m):
    for s in (-1, 1): m.box(STEEL, s * .75, 0, .1, .08, 20, .14)
    for k in range(28): m.box(TIMBER, 0, -9.7 + k * .72, 0, 2.5, .25, .12)
    m.box(M('gravel'), 0, 0, -.4, 4.4, 20, .45, top=(.75, 1))
