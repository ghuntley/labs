# Cars, buses, aircraft and boats. Every vehicle faces +x.
from reg import *


def wheel(m, x, y, r=.34, w=.22):
    s = 1 if y > 0 else -1
    m.cyl(RUBBER, x, y + w / 2, r, r, w, n=18, rx=90, b=.05)
    m.cyl(CHROME, x, y + s * (w / 2 - .01) + (.02 if s > 0 else 0), r, r * .6, .02, n=12, rx=90)


def car(m, body, L=4.8, W=1.85, cab=(-1.3, .9), H=1.42, belt=.92, kind='sedan'):
    h = L / 2; p = gloss(body)
    m.loft(p, [(-h, W * .44, .2, .62, 4), (-h + .12, W * .49, .28, .62, 5), (-h + .6, W / 2, .3, belt - .3, 6), (h - .9, W / 2, .3, belt - .3, 6),
               (h - .15, W * .48, .25, belt - .36, 5), (h, W * .43, .18, .58, 4)], 20, axis='x', sharp=50)
    a, b = cab
    m.loft(PANE, [(a - .35, W * .42, .02, belt - .02, 4), (a, W * .38, (H - belt) / 2, (H + belt) / 2 - .02, 5), (b - .3, W * .38, (H - belt) / 2, (H + belt) / 2 - .02, 5), (b + .35, W * .43, .02, belt - .02, 4)], 16, axis='x')
    m.box(p, (a + b - .3) / 2, 0, H - .07, b - a - .25, W * .74, .07, .03, seg=2)
    for s in (-1, 1):
        y = s * W * .37
        m.beam(p, (a - .3, s * W * .41, belt), (a + .03, y, H - .04), .12, .06); m.beam(p, (b + .3, s * W * .41, belt), (b - .32, y, H - .04), .07, .06)
        m.beam(p, ((a + b) / 2 - .1, s * W * .41, belt), ((a + b) / 2 - .1, y, H - .04), .08, .06)
        for x in (-h + .95, h - .95): wheel(m, x, s * (W / 2 - .1))
        m.box(lamp('#fff4e0'), h - .01, s * .6, .6, .04, .36, .14); m.box(lamp('#c01810'), -h + .01, s * .62, .66, .04, .36, .14)
        m.box(p, b + .1, s * (W / 2 + .06), belt, .1, .14, .1, .02)
        m.box(CHROME, 0, s * (W / 2), .62, L - 2.6, .02, .03)
    for s in (-1, 1): m.box(CHROME, s * (h - .02), 0, .36, .16, W * .96, .14, .04)
    m.box(DARK, h, 0, .6, .03, .7, .14)
    if kind == 'cab': m.box(lamp('#ffe080'), -.3, 0, H, .25, .6, .16, .02); [m.box(BLACK, -1.2 + i * .2, s * (W / 2 + .005), .72, .1, .01, .08) for i in range(12) for s in (-1, 1)]
    if kind == 'cop':
        m.box(gloss('#f0f0f0'), -.2, 0, .36, 1.9, W + .02, .5, .05); m.box(glow('#ff1010'), -.3, -.3, H, .25, .55, .12); m.box(glow('#1040ff'), -.3, .3, H, .25, .55, .12)


@model()
def sedan(m): car(m, '#6a1c1c')
@model()
def sedan2(m): car(m, '#3a4a5a', 4.5, 1.8, (-1.4, .8), 1.45)
@model()
def sedan3(m): car(m, '#c8c0b0', 5.2, 1.95, (-1.4, .8), 1.4)
@model()
def wagon(m): car(m, '#6a5a40', 5.0, 1.9, (-2.1, .9), 1.5)
@model()
def taxi(m): car(m, '#e8b018', kind='cab')
@model()
def copCar(m): car(m, '#18203a', kind='cop')
@model()
def limo(m): car(m, '#101012', 7.2, 1.95, (-2.6, 2.0), 1.45)


@model()
def pickup(m):
    p = gloss('#3a5a7a')
    m.box(p, 0, 0, .45, 5.2, 1.95, .7, .08, seg=2); m.box(p, .3, 0, 1.1, 1.5, 1.8, .7, .1, top=(.8, .9), seg=2)
    m.box(PANE, .3, 0, 1.2, 1.42, 1.76, .5, .05, top=(.82, .93)); m.box(DARK, -1.5, 0, 1.14, 2.0, 1.7, .03)
    for x in (-1.6, 1.6):
        for s in (-1, 1): wheel(m, x, s * .9, .4, .26)
    for s in (-1, 1): m.box(lamp('#fff4e0'), 2.6, s * .7, .8, .03, .3, .18)
    m.box(CHROME, 2.62, 0, .45, .15, 2, .18, .03)


def coach(m, body, stripe, L=12, H=3.4):
    h = L / 2
    m.box(gloss(body), 0, 0, .4, L, 2.55, H - .4, .18, seg=3)
    m.box(PANE, -.2, 0, 1.75, L - 1.2, 2.58, 1.05, .05)
    m.box(PANE, h - .05, 0, 1.5, .14, 2.3, 1.4, .04)
    for i in range(8): m.box(gloss(body), -h + 1.2 + i * (L - 2.4) / 7, 0, 1.75, .1, 2.6, 1.05)
    m.box(gloss(stripe), 0, 0, 1.3, L + .02, 2.58, .25); m.box(gloss('#2a4a8a'), 0, 0, 1.1, L + .02, 2.58, .12)
    m.box(lamp('#ffb040'), h, 0, 3.0, .04, 1.6, .22)
    for x in (-h + 2.5, -h + 3.7, h - 2.3):
        for s in (-1, 1): wheel(m, x, s * 1.15, .52, .32)
    for s in (-1, 1): m.box(lamp('#fff4e0'), h, s * .9, .8, .04, .4, .2); m.box(lamp('#c01810'), -h, s * 1.0, 1.0, .04, .2, .4)
    m.box(DARK, h, 0, .4, .2, 2.5, .25, .05)


@model()
def bus(m): coach(m, '#c8ccd0', '#b02020')


@model()
def truck(m):
    m.box(gloss('#8a1a1a'), 5.5, 0, .8, 2.6, 2.5, 2.6, .15, seg=2); m.box(gloss('#8a1a1a'), 7.5, 0, .8, 1.8, 2.0, 1.3, .15, seg=2)
    m.box(PANE, 6.2, 0, 2.3, 1.25, 2.53, .8); m.box(CHROME, 8.4, 0, .9, .1, 1.4, 1.0); m.box(CHROME, 8.45, 0, .5, .25, 2.5, .3)
    for s in (-1, 1): m.cyl(CHROME, 4.4, s * 1.2, 1.5, .09, 2.8, n=8)
    m.box(metal('#c8ccd0'), -2, 0, 1.2, 12, 2.6, 2.9, .05); m.box(DARK, 0, 0, .8, 15, 1.2, .4)
    for x in (-7, -5.8, 3.2, 4.4, 7.4):
        for s in (-1, 1): wheel(m, x, s * 1.1, .55, .4)
    for s in (-1, 1): m.box(glow('#fff4e0'), 8.42, s * .85, 1.1, .04, .25, .2)


@model()
def van(m):
    m.box(gloss('#d8d8d4'), -.4, 0, .4, 4.4, 2.0, 2.0, .12, seg=2); m.box(gloss('#d8d8d4'), 2.2, 0, .4, 1.0, 2.0, .9, .1)
    m.box(PANE, 1.6, 0, 1.3, .8, 2.02, .7, .05)
    for x in (-1.6, 1.8):
        for s in (-1, 1): wheel(m, x, s * .92, .38)


@model()
def fireTruck(m):
    m.box(gloss('#b01818'), 0, 0, .6, 9, 2.6, 2.4, .15, seg=2); m.box(PANE, 4.2, 0, 1.9, .7, 2.62, .8)
    m.box(WHITE, 0, 0, 1.4, 9.02, 2.62, .2); m.box(glow('#ff2010'), 3.5, 0, 3.0, .4, 1.8, .2)
    for x in (-3, -1.6, 3):
        for s in (-1, 1): wheel(m, x, s * 1.2, .6, .4)


@model()
def trainCar(m):
    L = 22
    m.loft(metal('#b8bcc0'), [(-L / 2, 1.5, 1.5, 2.6, 6), (-L / 2 + .3, 1.6, 1.6, 2.6, 6), (L / 2 - .3, 1.6, 1.6, 2.6, 6), (L / 2, 1.5, 1.5, 2.6, 6)], 20, axis='x')
    for i in range(12): m.box(lamp('#ffd8a0'), -8.8 + i * 1.6, 0, 2.5, 1.1, 3.22, .8)
    m.box(gloss('#2a3a7a'), 0, 0, 2.1, L - .5, 3.23, .2); m.box(DARK, 0, 0, .6, L - 2, 2.4, .5)
    for x in (-8, -6, 6, 8):
        for s in (-1, 1): m.cyl(DARK, x, s * .8 + .06, .48, .48, .12, n=14, rx=90)


def wing(m, mat, root, tip, c0, c1, t0, t1, mirror=True):
    """A tapered lifting surface from root to tip (leading edge points)."""
    for s in ((1, -1) if mirror else (1,)):
        rings = []
        for k in range(5):
            u = k / 4; p = V(root).lerp(V(tip), u); c = c0 + (c1 - c0) * u; t = t0 + (t1 - t0) * u
            prof = [(0, 0), (.08, .6), (.3, 1), (.65, .6), (1, 0), (.65, -.3), (.3, -.5), (.08, -.35)]
            vertical = abs(tip[2] - root[2]) > abs(tip[1] - root[1])
            rings.append([(p.x - a * c, s * p.y + (b * t if vertical else 0), p.z + (0 if vertical else b * t)) for a, b in prof])
        m.loft(mat, rings, sharp=60)


@model(.6)
def airliner(m):
    """A three-engined narrow-body jet of the period, about 40 m long."""
    W = gloss('#e8eaec'); B = gloss('#1e3a78'); R = 1.9; z = 4.2
    secs = [(-20, .25, .3, z + 1.3), (-17, .9, 1.0, z + .8), (-12, 1.7, 1.75, z + .15), (-8, R, R, z), (12, R, R, z), (15, 1.8, 1.8, z - .05), (17.5, 1.35, 1.35, z - .3), (19.2, .7, .7, z - .55), (20, .1, .1, z - .65)]
    m.loft(W, secs, 28, axis='x')
    m.loft(metal('#a8acb0'), [(-8, R + .01, R * .55, z - R * .46), (12, R + .01, R * .55, z - R * .46)], 28, axis='x')
    for s in (-1, 1):
        m.box(B, 2, s * (R - .02), z - .25, 24, .06, .22)
        for i in range(40): m.box(PANE, -8 + i * .52, s * (R - .07), z + .35, .26, .1, .36)
        m.box(PANE, 17.3, s * .75, z + .35, 1.3, .9, .4, .1, rz=-s * 28)
        m.box(DARK, 13.6, s * (R - .12), z - .9, 1.0, .2, 1.9)
        with m.at(0, s * 3.0, 0):
            m.loft(W, [(-15.5, .45, .45, z + .6), (-14, .72, .72, z + .6), (-10.6, .78, .78, z + .6), (-10.3, .7, .7, z + .6)], 16, axis='x')
            m.cyl(DARK, -10.32, 0, z + .6, .6, .05, n=16, ry=90)
        m.box(W, -12.5, s * 2.2, z + .5, 3, 1.2, .25)
        m.rod(STEEL, (-1.5, s * 2.8, .6), (-1.5, s * 2.8, z - 1.2), .12)
        for d in (-.3, .3): m.cyl(RUBBER, -1.5, s * 2.8 + d + .15, .58, .58, .3, n=16, rx=90)
    m.rod(STEEL, (15, 0, .4), (15, 0, z - 1.5), .1)
    for d in (-.25, .25): m.cyl(RUBBER, 15, d + .1, .4, .4, .2, n=14, rx=90)
    wing(m, gloss('#c8ccd0'), (4, 1.5, z - 1.2), (-5, 16, z - .2), 8, 2.2, .7, .2)
    wing(m, B, (-12.5, 0, z + 1.2), (-18, 0, z + 6.5), 6.5, 3.2, .3, .15, False)
    wing(m, W, (-17.6, .1, z + 6.4), (-20.5, 5.5, z + 6.3), 3.2, 1.4, .2, .1)
    m.mark('door', 13.6, -2.2, z - .9); m.mark('wing', 0, -6, z - .6)


@model(.6)
def propPlane(m):
    W = gloss('#e8e8e4'); z = 2.0
    m.loft(W, [(-8, .15, .2, z + .8), (-5, .7, .8, z + .3), (-2, 1.0, 1.1, z), (4, 1.0, 1.1, z), (6, .7, .7, z - .2), (7.2, .1, .1, z - .4)], 18, axis='x')
    m.box(gloss('#b03020'), 1, 0, z - .3, 6.5, 2.03, .2)
    for i in range(8): m.box(PANE, -2 + i * .75, 0, z + .2, .4, 1.98, .35)
    m.box(PANE, 4.6, 0, z + .3, 1.0, 1.5, .4, .1)
    wing(m, W, (1.5, .8, z + .9), (.8, 10, z + 1.1), 2.4, 1.4, .3, .15)
    wing(m, gloss('#b03020'), (-5.5, 0, z + .8), (-7.5, 0, z + 3.6), 2.4, 1.3, .15, .08, False)
    wing(m, W, (-7.3, .1, z + 3.5), (-8, 3, z + 3.5), 1.4, .8, .1, .06)
    for s in (-1, 1):
        with m.at(0, s * 3.2, 0):
            m.loft(W, [(-1, .2, .2, z + .7), (0, .45, .5, z + .7), (2.4, .4, .45, z + .7), (2.9, .05, .05, z + .7)], 12, axis='x')
            for k in range(3): m.cbox(DARK, 2.7, 0, z + .7, .04, .14, 2.6, rx=k * 60)
        m.rod(STEEL, (.5, s * 1.3, .35), (.5, s * .8, z - .6), .06); m.cyl(RUBBER, .5, s * 1.3 + .1, .35, .35, .2, n=12, rx=90)
    m.rod(STEEL, (5, 0, .3), (5, 0, z - .6), .05); m.cyl(RUBBER, 5, .08, .28, .28, .16, n=12, rx=90)


@model(.6, False)
def helicopter(m):
    B = gloss('#e8e8e4'); A = gloss('#c83a20')
    m.loft(B, [(-2.2, .5, .6, 1.6), (-1.4, 1.15, 1.15, 1.5, 2.6), (.8, 1.25, 1.2, 1.5, 2.6), (2.0, 1.0, .9, 1.3, 2.4), (2.8, .5, .45, 1.1), (3.1, .1, .1, 1.0)], 20, axis='x')
    m.loft(PANE, [(1.0, 1.27, .75, 1.85, 2.6), (2.0, 1.03, .7, 1.55, 2.4), (2.75, .55, .4, 1.25)], 20, axis='x')
    m.box(PANE, -.2, 0, 1.4, 1.6, 2.5, .8, .1); m.box(A, -.2, 0, 1.05, 3.4, 2.52, .2)
    m.loft(B, [(-8, .15, .2, 2.1), (-2, .45, .55, 1.8)], 12, axis='x'); m.loft(A, [(-6, .26, .33, 2.0), (-5, .31, .39, 1.95)], 12, axis='x')
    m.wall(A, [(-8.6, 3.4), (-8.0, 3.4), (-7.2, 2.0), (-8.2, 1.4)], .1); m.box(B, -6.5, 0, 2.0, .6, 2.6, .06)
    m.box(B, -.6, 0, 2.5, 2.2, 1.2, .6, .2, seg=2); m.cyl(DARK, -.3, 0, 3.0, .12, .6, n=8)
    for s in (-1, 1):
        m.tube(DARK, curve([(-1.8, s * 1.3, .05), (2, s * 1.3, .05), (2.6, s * 1.3, .4)], 4), .06, 6)
        for x in (-1, 1): m.rod(DARK, (x, s * 1.3, .05), (x, s * .8, .6), .05)
    m.cbox(DARK, -8.2, .2, 2.6, .15, .03, 1.8); m.cbox(DARK, -8.2, .2, 2.6, 1.8, .03, .15)
    m.mark('rotor', -.3, 0, 3.6)


@model(0, False)
def rotor(m):
    m.cyl(DARK, 0, 0, -.1, .3, .2, n=10)
    for i in range(4):
        with m.at(rz=i * 90): m.box(DARK, 3.2, 0, -.02, 6, .35, .04)


def hull(m, mat, L, W, D, sheer=.5, n=16):
    rings = []
    for i in range(n + 1):
        u = i / n; x = (u - .5) * L
        w = W / 2 * (min(1, .75 + u * 2) if u < .6 else max(.01, math.cos((u - .6) / .4 * 1.5708)) ** .8)
        top = D + sheer * max(0, u - .5) * 2 * D * .3; keel = -D * .6 * (1 - max(0, u - .8) * 4) * (.6 + .4 * min(1, u * 5))
        prof = [(-1, top), (-1, D * .3), (-.85, keel * .6), (-.4, keel), (0, keel * 1.05), (.4, keel), (.85, keel * .6), (1, D * .3), (1, top)]
        rings.append([(x + (u - .8) * 5 * (zz - keel) * .5 * (u > .8), yy * w, zz) for yy, zz in prof])
    m.loft(mat, rings, sharp=50)


@model(.5, False)
def cruiseShip(m):
    """The Argos: white hull, blue funnel. Waterline at z=0."""
    W = gloss('#eeeeea'); hull(m, W, 100, 16, 7, 1.5, 24); m.box(gloss('#1a2a50'), -8, 0, 2.6, 70, 16.1, .5)
    for k, (x0, x1, w) in enumerate([(-44, 34, 15), (-40, 30, 14), (-32, 26, 12.5), (-14, 22, 11)]):
        z = 7 + k * 3
        m.prism(W, [(x0, -w / 2), (x1 - 6, -w / 2), (x1, -w / 4), (x1, w / 4), (x1 - 6, w / 2), (x0, w / 2)], 3, 0, 0, z)
        m.prism(PANE, [(x0 + 1, -w / 2 - .05), (x1 - 6, -w / 2 - .05), (x1 + .05, -w / 4), (x1 + .05, w / 4), (x1 - 6, w / 2 + .05), (x0 + 1, w / 2 + .05)], 1.1, 0, 0, z + 1.2)
        m.prism(W, [(x0 - .5, -w / 2 - .5), (x1 - 6, -w / 2 - .5), (x1 + .5, -w / 4), (x1 + .5, w / 4), (x1 - 6, w / 2 + .5), (x0 - .5, w / 2 + .5)], .25, 0, 0, z + 2.9)
    for i in range(30): m.box(PANE, -40 + i * 2.4, 0, 4.5, 1.0, 16.1, .7)
    m.loft(gloss('#1e4a9a'), [[(-6 - 4 * math.cos(a / 10 * 6.283) * s - zz * .3, 2.6 * math.sin(a / 10 * 6.283) * s, 18.5 + zz) for a in range(20)] for s, zz in ((1.2, 0), (1, 9))], cap=True)
    m.loft(DARK, [[(-6 - 4 * math.cos(a / 10 * 6.283) * 1.01 - zz * .3, 2.62 * math.sin(a / 10 * 6.283), 18.5 + zz) for a in range(20)] for zz in (8, 9.2)])
    m.rod(W, (14, 0, 19), (12, 0, 28), .3, .15); m.box(W, 13, 0, 25, .4, 6, .3); m.ball(W, 4, 0, 20.5, 1.6)
    for i in range(5):
        for s in (-1, 1): m.box(gloss('#f06a18'), -26 + i * 9, s * 7.6, 13.2, 7, 2.2, 1.8, .6, seg=2)
    m.mark('stack', -14, 0, 16)


@model(.6, False)
def yacht(m):
    W = gloss('#f0f0ec'); hull(m, W, 30, 7, 2.6, 1.2)
    m.prism(W, [(-11, -3), (6, -3), (10, 0), (6, 3), (-11, 3)], 2.2, 0, 0, 2.6, top=.92); m.prism(PANE, [(-9, -2.95), (5, -2.95), (8.8, 0), (5, 2.95), (-9, 2.95)], .8, 0, 0, 3.4, top=.97)
    m.prism(W, [(-7, -2.3), (3, -2.3), (6, 0), (3, 2.3), (-7, 2.3)], 2, 0, 0, 4.8, top=.85); m.prism(PANE, [(-5, -2.2), (2.5, -2.2), (5.2, 0), (2.5, 2.2), (-5, 2.2)], .7, 0, 0, 5.6, top=.95)
    m.cyl(gloss('#1e4a9a'), -4, 0, 6.8, 1.0, 2, .8, 14); m.rod(W, (0, 0, 6.8), (0, 0, 10), .1)


@model(.6, False)
def sailboat(m):
    hull(m, gloss('#e8e8e4'), 10, 3.2, 1.0, 1, 12); m.box(gloss('#e8e8e4'), -.5, 0, 1.0, 3, 1.8, .6, .15)
    m.rod(CHROME, (.5, 0, 1), (.5, 0, 14), .08, .05); m.rod(CHROME, (.5, 0, 2.4), (-4, 0, 2.4), .06)
    m.sheet(M('tent', '#f4f0e8'), lambda u, v: (.4 - u * 4.2 * (1 - v), .3 * math.sin(u * 3.14) * (1 - v), 2.5 + v * 11), 4, 4)
    m.sheet(M('tent', '#e8e0d0'), lambda u, v: (4.8 - v * 4.2 - u * 3.4 * (1 - v), .3 * math.sin(u * 3.14) * (1 - v), 1.6 + v * 10.5), 4, 4)


@model(.6, False)
def fishingBoat(m):
    m.box(gloss('#e8e4d8'), -1, 0, 1.0, 2, 1.8, 1.8, .05); m.box(PANE, -1, 0, 2.0, 2.03, 1.83, .5); m.box(gloss('#b03a20'), -1, 0, 2.8, 2.4, 2.1, .12)
    m.rod(PLANK, (1.5, 0, 1), (1.5, 0, 6), .08, .05)


@model(.6)
def gondola(m):
    m.box(gloss('#c02020'), 0, 0, 0, 5, 3, 1.2, .2, seg=2); m.box(PANE, 0, 0, 1.1, 4.9, 2.9, 1.3, .1); m.box(gloss('#c02020'), 0, 0, 2.4, 5, 3, .4, .15)
    for x in (-2.4, -.8, .8, 2.4): m.box(WHITE, x, 0, 1.1, .12, 3.0, 1.4)
    m.beam(STEEL, (0, 0, 2.8), (0, 0, 6), .3); m.box(STEEL, 0, 0, 6, 3, .5, .5)


@model(.6, False)
def heliOpen(m):
    """A helicopter with its near side cut away. Cabin floor at z=0."""
    B = gloss('#e8e8e4'); A = gloss('#c83a20'); I = plain('#3a3c40')
    secs = [(-3.6, .5, .6, 1.0), (-3.0, 1.2, 1.25, .95), (-2.2, 1.45, 1.4, .95), (1.8, 1.45, 1.4, .95), (2.8, 1.3, 1.15, .75), (3.8, .9, .7, .4), (4.4, .4, .35, .2), (4.6, .05, .05, .15)]

    def at(x):
        for a, b in zip(secs, secs[1:]):
            if a[0] <= x <= b[0]:
                t = (x - a[0]) / (b[0] - a[0]); return [a[i] + (b[i] - a[i]) * t for i in (1, 2, 3)]
        return list(secs[-1][1:])

    def skin(mat, x0, x1, a0, a1, k=1.0, n=16):
        def f(u, v):
            x = x0 + (x1 - x0) * u; w, h, zo = at(x); a = math.radians(a0 + (a1 - a0) * v); c, s = math.cos(a), math.sin(a)
            return (x, math.copysign(abs(c) ** .7, c) * w * k, zo + math.copysign(abs(s) ** .7, s) * h * k)
        m.sheet(mat, f, n, 16)
    # angle 0 is the far side, 90 the roof, 180 the near side
    skin(B, -3.6, 4.6, -150, 110); skin(B, -3.6, -2.6, 110, 210, n=4); skin(B, 3.0, 4.6, 110, 210, n=6)
    skin(I, -2.8, 2.6, -40, 100, .97); skin(A, -3.5, 4.4, -25, -12, 1.01)
    skin(M('clear', '#80a0b8'), 2.2, 3.9, 15, 165, 1.01, 6)
    m.box(I, .1, 0, -.12, 5.6, 2.5, .12); m.box(I, -2.75, 0, 0, .1, 2.4, 2.0)
    m.loft(B, [(-12, .18, .22, 1.5), (-3.4, .5, .65, 1.1)], 14, axis='x'); m.loft(A, [(-9, .3, .36, 1.36), (-8, .34, .41, 1.31)], 14, axis='x')
    m.wall(A, [(-12.6, 3.2), (-11.9, 3.2), (-11, 1.5), (-12.2, .6)], .12); m.box(B, -10, 0, 1.4, .7, 3, .07)
    m.loft(B, [(-3, .3, .2, 2.3), (-2.2, .8, .5, 2.5), (.6, .8, .5, 2.5), (1.4, .4, .2, 2.3)], 14, axis='x')
    m.cyl(DARK, -.6, 0, 2.8, .14, .7, n=10)
    for s in (-1, 1):
        m.tube(DARK, curve([(-2.8, s * 1.5, -1.0), (2.6, s * 1.5, -1.0), (3.3, s * 1.5, -.6)], 4), .07, 6)
        for x in (-1.6, 1.6): m.rod(DARK, (x, s * 1.5, -1.0), (x, s * .9, -.3), .06)
    m.cbox(DARK, -12.2, -.2, 2.2, .18, .03, 2.2); m.cbox(DARK, -12.2, -.2, 2.2, 2.2, .03, .18)
    m.box(DARK, 2.9, 0, 0, .5, 2.0, .95, .05)
    for i in range(8): m.box(lamp('#40ff80' if i % 2 else '#ffb030'), 2.64, -.8 + i * .22, .7 + (i % 2) * .1, .02, .12, .08)
    for x, y in ((1.9, .5), (.3, 0), (-1.5, .4)):
        m.box(hide('#4a4038'), x, y, .3, .55, .55, .14, .04); m.box(hide('#4a4038'), x - .3, y, .4, .14, .55, .8, .04, ry=-8); m.box(DARK, x, y, 0, .3, .3, .3)
    m.mark('rotor', -.6, 0, 3.5)
