"""Equipment and furniture of Red Coast Base, 1969-1979. Built through models.py."""
import math, random
import numpy as np
from mathutils import Vector, Matrix, Euler

REG = {}
G = ['rcin']
TAU = math.tau


def model(name=None, ao=.6):
    def deco(f):
        REG.setdefault(G[0], []).append((name or 'rc' + f.__name__, ao, f)); return f
    return deco


def mark(m): return len(m.parts[m.cur])


def moved(m, start, x=0, y=0, z=0, rx=0, ry=0, rz=0):
    mx = Matrix.Translation((x, y, z)) @ Euler([math.radians(a) for a in (rx, ry, rz)], 'YXZ').to_matrix().to_4x4()
    for ob, _ in m.parts[m.cur][start:]: ob.data.transform(mx); ob.data.update()


def bx(m, mat, c, s, b=.006, **k): return m.box(mat, c, s, b, seg=1, **k)
def zc(m, mat, x, y, z, r, d, n=12, r2=None): return m.cyl(mat, (x, y, z), (x, y, z + d), r, r2, n)
def yc(m, mat, x, y, z, r, h, n=12, r2=None): return m.cyl(mat, (x, y, z), (x, y + h, z), r, r2, n)
def xc(m, mat, x, y, z, r, d, n=12, r2=None): return m.cyl(mat, (x, y, z), (x + d, y, z), r, r2, n)


def gauge(m, x, y, z, r=.05, R=None):
    zc(m, 'black', x, y, z, r, .02, 14); zc(m, 'paper', x, y, z + .02, r * .82, .003, 14)
    a = (R.uniform(-60, 60) if R else 20); t = math.radians(a)
    m.box('black', (x + math.sin(t) * r * .3, y + math.cos(t) * r * .3, z + .025), (r * .08, r * .65, .003), 0, rot=(0, 0, -a))
    m.box('red', (x + r * .45, y + r * .4, z + .024), (r * .3, r * .1, .002), 0, rot=(0, 0, -45))


def vu(m, x, y, z, w=.12, R=None):
    bx(m, 'black', (x, y, z + .012), (w, w * .8, .024), .004); m.box('paper', (x, y + w * .08, z + .025), (w * .84, w * .5, .003), 0)
    m.box('black', (x, y + w * .22, z + .027), (w * .6, w * .03, .002), 0)
    a = R.uniform(-35, 35) if R else 10; m.box('black', (x, y + w * .05, z + .028), (w * .03, w * .4, .002), 0, rot=(0, 0, a))


def knob(m, x, y, z, r=.022, mat='black'):
    zc(m, 'steel', x, y, z, r * 1.25, .006, 10); zc(m, mat, x, y, z + .006, r, r * 1.1, 10, r * .85)
    m.box('white', (x, y + r * .4, z + .007 + r * 1.1), (r * .2, r * .7, .002), 0)


def toggle(m, x, y, z, up=True):
    zc(m, 'steel', x, y, z, .012, .008, 6); m.cyl('chrome', (x, y, z + .008), (x, y + (.018 if up else -.018), z + .04), .005, .007, 5)


def lamp(m, mat, x, y, z, r=.014): zc(m, 'chrome', x, y, z, r * 1.3, .008, 8); zc(m, mat, x, y, z + .008, r, .012, 8, r * .7)


def crt(m, x, y, z, r=.12, mat='phosphor'):
    m.lathe('black', [(r * 1.25, 0), (r * 1.25, .05), (r * 1.05, .09), (r, .09), (r, .03)], (x, y, z), 'z', n=20)
    zc(m, mat, x, y, z + .03, r, .004, 20)
    for i in (-1, 0, 1):
        m.box('green', (x + i * r * .45, y, z + .036), (.004, r * 1.7 * (1 - abs(i) * .2), .002), 0); m.box('green', (x, y + i * r * .45, z + .036), (r * 1.7 * (1 - abs(i) * .2), .004, .002), 0)


def handle(m, x, y, z, h=.14): m.tube('chrome', [(x, y - h / 2, z), (x, y - h / 2 + .01, z + .035), (x, y + h / 2 - .01, z + .035), (x, y + h / 2, z)], .007, 5)


def vents(m, x, y, z, w, n=5, gap=.025):
    for i in range(n): m.box('trim', (x, y + i * gap, z + .002), (w, gap * .45, .004), 0)


def label(m, x, y, z, w=.06): m.box('trim', (x, y, z + .002), (w, .018, .004), 0); m.box('paper', (x, y, z + .0045), (w * .7, .005, .001), 0)


# ---------------------------------------------------------------- control rooms
def unit(m, R, kind, y, h, w=.62, z=.3):
    """One rack-mounted instrument."""
    face = R.choice(['grey', 'alloy2', 'navy', 'beige', 'enamel'])
    bx(m, face, (0, y, z), (w, h - .012, .03), .005)
    for s in (1, -1): handle(m, s * (w / 2 - .03), y, z + .015, min(.16, h * .6))
    f = z + .015; L = w / 2 - .08
    if kind == 0:
        n = 3
        for i in range(n): vu(m, -L + .07 + i * (2 * L - .14) / (n - 1), y + h * .12, f, min(.12, h * .6), R); knob(m, -L + .07 + i * (2 * L - .14) / (n - 1), y - h * .3, f, .016)
    elif kind == 1:
        crt(m, -L + .1, y, f, min(.09, h * .36)); 
        for i in range(3):
            for j in range(2): knob(m, .02 + i * .08, y + (j - .5) * h * .4, f, .018)
    elif kind == 2:
        bx(m, 'black', (-.06, y + h * .15, f + .005), (.3, h * .3, .012), .003); m.box('warmlamp', (-.06, y + h * .15, f + .012), (.27, h * .2, .003), 0)
        for i in range(12): m.box('black', (-.18 + i * .022, y + h * .12, f + .014), (.003, h * (.1 if i % 3 == 0 else .05), .002), 0)
        m.box('red', (-.02, y + h * .15, f + .015), (.005, h * .2, .002), 0)
        knob(m, .17, y + h * .1, f, .04)
        for i in range(5): knob(m, -L + .03 + i * .07, y - h * .25, f, .014)
    elif kind == 3:
        rows = max(1, int(h / .08))
        for j in range(rows):
            for i in range(9):
                x = -L + .02 + i * (2 * L - .04) / 8; yy = y + (j - (rows - 1) / 2) * .075
                if j % 2: toggle(m, x, yy, f, R.random() < .6)
                else: lamp(m, R.choice(['amber', 'amber', 'lred', 'lamp', 'trim', 'trim', 'lgreen']), x, yy, f, .012)
    elif kind == 4:
        for i in range(2): gauge(m, -L + .08 + i * .17, y, f, min(.07, h * .38), R)
        for i in range(3): toggle(m, .14 + (i % 2) * .06, y + (i // 2 - .5) * .08, f, i % 2)
        lamp(m, 'lred', .2, y + .04, f)
    elif kind == 5:
        vents(m, -.08, y - h * .3, f, .28, max(3, int(h * .6 / .025))); knob(m, .16, y, f, .03); lamp(m, 'amber', .16, y + h * .3, f)
    elif kind == 6:  # plug-in modules
        for i in range(6):
            x = -L + .035 + i * (2 * L - .07) / 5; bx(m, 'alloy2' if i % 2 else 'grey', (x, y, f + .01), (.068, h * .85, .02), .003)
            lamp(m, R.choice(['lgreen', 'amber', 'trim']), x, y + h * .28, f + .02, .01); knob(m, x, y, f + .02, .015); m.box('chrome', (x, y - h * .28, f + .03), (.01, .04, .02), 0)
    else:  # patch bay
        bx(m, 'trim', (0, y, f + .004), (w - .14, h * .7, .008), .002)
        P = [(-L + .03 + i * .052, y + (j - .5) * h * .35) for i in range(9) for j in range(2)]
        for x, yy in P: zc(m, 'brass', x, yy, f + .008, .011, .006, 6)
        for _ in range(5):
            (x0, y0), (x1, y1) = R.sample(P, 2); sag = R.uniform(.08, .2)
            m.tube(R.choice(['red', 'black', 'yellow', 'blue', 'black']), [(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - math.sin(t * math.pi) * sag, f + .01 + math.sin(t * math.pi) * .06) for t in np.linspace(0, 1, 9)], .006, 4)


def rack(m, seed, kinds):
    R = random.Random(seed)
    bx(m, 'paint', (0, 1.05, -.02), (.72, 2.0, .6), .012); bx(m, 'dark', (0, .04, -.02), (.7, .08, .56), .005)
    m.box('trim', (0, 1.08, .281), (.64, 1.86, .01), 0)
    for s in (1, -1): bx(m, 'paint2', (s * .34, 1.08, .3), (.04, 1.92, .05), .005)
    bx(m, 'paint2', (0, 2.07, -.02), (.74, .05, .62), .008)
    hs = [R.choice([.18, .24, .3, .36]) for _ in kinds]; k = 1.84 / sum(hs); y = .16
    for kd, h in zip(kinds, hs): h *= k; unit(m, R, kd, y + h / 2, h); y += h
    # cable gland on top
    yc(m, 'dark', .15, 2.09, -.15, .06, .06, 8)


@model()
def rack1(m): rack(m, 1, [5, 3, 0, 1, 2, 6])
@model()
def rack2(m): rack(m, 2, [5, 4, 7, 6, 3, 0, 5])
@model()
def rack3(m): rack(m, 3, [6, 2, 1, 4, 7, 3])


@model()
def desk(m):
    """Operator's console: knee space, sloped switch deck, upright instrument face."""
    R = random.Random(11)
    for s in (1, -1):
        bx(m, 'paint', (s * .78, .37, -.05), (.42, .74, .7), .012)
        for j in range(3): bx(m, 'paint2', (s * .78, .14 + j * .22, .305), (.36, .19, .02), .005); bx(m, 'chrome', (s * .78, .19 + j * .22, .325), (.12, .015, .02), .003)
    bx(m, 'paint', (0, .4, -.3), (1.2, .7, .2), .01)
    bx(m, 'walnut', (0, .76, .08), (2.02, .04, .74), .01)
    m.extrude('paint', [(-.45, .78), (.12, .78), (.12, .8), (-.12, .98), (-.16, 1.5), (-.45, 1.5)], 2.0, bevel=.015, seg=1)
    bx(m, 'paint2', (0, 1.52, -.29), (2.04, .04, .36), .008)
    # upright face
    k = mark(m)
    bx(m, 'navy', (0, 0, 0), (1.9, .48, .02), .004)
    for x in (-.62, -.18):
        bx(m, 'grey', (x, .02, .015), (.4, .4, .02), .006); crt(m, x, .04, .025, .13, 'trim')
        for i in range(4): knob(m, x - .13 + i * .087, -.15, .025, .012)
    bx(m, 'beige', (.5, .1, .015), (.84, .22, .02), .005)
    for i in range(5): vu(m, .18 + i * .16, .1, .025, .13, R)
    bx(m, 'trim', (.5, -.12, .015), (.84, .18, .02), .004)
    for i in range(14):
        for j in range(3): m.box(R.choice(['amber', 'amber', 'lred', 'lamp', 'grey', 'grey', 'lgreen']), (.13 + i * .057, -.07 - j * .05, .03), (.036, .03, .012), 0)
    moved(m, k, 0, 1.24, -.135, rx=-4.4)
    # sloped deck
    k = mark(m)
    bx(m, 'grey', (0, 0, 0), (1.9, .28, .015), .004)
    for g in range(4):
        x0 = -.72 + g * .48; bx(m, 'alloy2' if g % 2 else 'beige', (x0, 0, .01), (.44, .24, .012), .003)
        for i in range(6):
            toggle(m, x0 - .17 + i * .068, .05, .016, R.random() < .5)
            if g % 2: bx(m, R.choice(['black', 'black', 'red', 'white']), (x0 - .17 + i * .068, -.06, .03), (.045, .06, .03), .005)
            elif i % 2 == 0: knob(m, x0 - .14 + i * .068, -.06, .016, .024)
    moved(m, k, 0, .895, 0, rx=-53)
    # handset and logbook
    bx(m, 'black', (.78, .8, .28), (.16, .05, .2), .01); m.tube('black', [(.78, .83, .17), (.78, .87, .22), (.78, .87, .34), (.78, .83, .39)], .025, 8)
    bx(m, 'book1', (-.6, .795, .28), (.3, .03, .22), .004, rot=(0, 12, 0)); bx(m, 'paper', (-.6, .812, .28), (.28, .006, .2), 0, rot=(0, 12, 0))


@model()
def chair(m):
    """Swivel operator's chair of bent steel tube."""
    for i in range(4):
        a = i / 4 * TAU + .78; c, s = math.cos(a), math.sin(a)
        m.cyl('dark', (0, .12, 0), (c * .28, .05, s * .28), .018, .014, 6); m.ball('rubber', (c * .28, .03, s * .28), .03, 8)
    yc(m, 'chrome', 0, .1, 0, .025, .3, 10); yc(m, 'dark', 0, .1, 0, .04, .12, 10)
    m.box('leather', (0, .44, 0), (.44, .08, .42), .035, seg=2)
    m.tube('chrome', [(0, .4, -.1), (0, .42, -.24), (0, .55, -.27), (0, .75, -.25)], .016, 6)
    m.box('leather', (0, .76, -.22), (.4, .26, .07), .03, rot=(-8, 0, 0), seg=2)
    for s in (1, -1):
        m.tube('chrome', [(s * .2, .41, .1), (s * .25, .6, .12), (s * .25, .62, -.15), (s * .2, .45, -.18)], .012, 5); bx(m, 'wood', (s * .25, .635, -.01), (.05, .025, .24), .008)


@model()
def typer(m):
    """Teleprinter on a stand, with a paper-tape punch and a fan of printout."""
    for sx in (1, -1):
        for sz in (1, -1): bx(m, 'dark', (sx * .3, .34, sz * .22), (.04, .68, .04), .004)
    bx(m, 'dark', (0, .15, 0), (.62, .02, .46), .004); bx(m, 'dark', (0, .69, 0), (.72, .03, .56), .005)
    for i in range(8): m.box('paper' if i % 2 else 'linen', (-.1, .17 + i * .012, 0), (.36, .011, .28), 0, rot=(0, i * 2 - 6, 0))
    m.extrude('paint', [(-.26, .705), (.3, .705), (.3, .78), (.12, .84), (.06, .96), (-.26, .98)], .62, bevel=.02, seg=2)
    k = mark(m); bx(m, 'trim', (0, 0, 0), (.46, .17, .01), .002)
    for j in range(4):
        for i in range(11): zc(m, 'beige' if (i + j) % 7 else 'red', -.2 + i * .04 + (j % 2) * .01, .06 - j * .04, .005, .014, .015, 8)
    moved(m, k, 0, .815, .21, rx=-71)
    bx(m, 'trim', (0, .975, -.08), (.46, .02, .14), .004); xc(m, 'rubber', -.22, .99, -.1, .035, .44, 12)
    for s in (1, -1): xc(m, 'black', s * .31, .99, -.1, .03, s * .03, 10)
    m.loft('paper', [[(-.19, y, z), (.19, y, z), (.19, y, z - .004), (-.19, y, z - .004)] for y, z in ((1.0, -.12), (1.15, -.16), (1.22, -.24), (1.1, -.3), (.6, -.32), (.2, -.33))])
    for i in range(6): m.box('grey', (-.05 + (i % 3) * .03, 1.03 + i * .02, -.125 - i * .0053), (.2, .006, .002), 0, rot=(-15, 0, 0))
    # punch unit and its tape
    bx(m, 'paint2', (-.4, .8, .05), (.16, .18, .34), .015); bx(m, 'trim', (-.4, .9, .1), (.08, .03, .1), .005)
    xc(m, 'manila', -.46, 1.0, -.12, .1, .03, 16); xc(m, 'steel', -.47, 1.0, -.12, .03, .05, 8)
    pts = [(-.4 + .1 * math.sin(t * 9) * t, max(.006, .9 - t * 1.6), .16 + t * .5 + .05 * math.cos(t * 7)) for t in np.linspace(0, 1, 24)]
    m.loft('manila', [[(x - .013, y, z), (x + .013, y, z), (x + .013, y + .003, z + .002), (x - .013, y + .003, z + .002)] for x, y, z in pts])


@model()
def computer(m):
    """A DJS-class computer: lamp matrix, key rows and a pull-out shelf."""
    R = random.Random(21)
    bx(m, 'paint', (0, .95, 0), (1.3, 1.8, .7), .015); bx(m, 'dark', (0, .04, 0), (1.26, .08, .66), .005)
    bx(m, 'trim', (0, 1.42, .355), (1.14, .62, .02), .005)
    for j in range(8):
        for i in range(24):
            on = R.random() < .4; m.box(('amber' if j < 6 else 'lred') if on else ('rust' if j < 6 else 'book1'), (-.5 + i * .0435, 1.66 - j * .068, .368), (.026, .026, .01), 0)
        if j % 2 == 0: m.box('paper', (0, 1.626 - j * .068, .366), (1.06, .004, .002), 0)
    k = mark(m); bx(m, 'paint2', (0, 0, 0), (1.2, .26, .05), .01)
    for i in range(24): bx(m, 'white' if (i // 3) % 2 else 'red', (-.5 + i * .0435, .02, .04), (.03, .08, .04), .005, rot=(20 if R.random() < .5 else -20, 0, 0))
    for i in range(6): knob(m, -.45 + i * .18, -.08, .025, .018)
    moved(m, k, 0, .98, .42, rx=-50)
    bx(m, 'paint2', (0, .86, .5), (1.2, .03, .32), .006)
    for s in (1, -1):
        bx(m, 'paint2', (s * .31, .45, .355), (.58, .66, .02), .006); vents(m, s * .31, .2, .365, .4, 8, .03); handle(m, s * .06, .6, .365)
    m.box('red', (0, 1.79, .352), (.4, .06, .01), 0)


@model()
def punch(m):
    """Photoelectric paper-tape reader with spools."""
    bx(m, 'paint', (0, .45, 0), (.7, .9, .55), .015); bx(m, 'paint2', (0, 1.15, -.1), (.7, .5, .35), .015)
    for s in (1, -1):
        zc(m, 'alloy2', s * .17, 1.18, .075, .14, .01, 20); zc(m, 'manila' if s > 0 else 'book5', s * .17, 1.18, .085, .1 if s > 0 else .06, .03, 18); zc(m, 'steel', s * .17, 1.18, .115, .025, .02, 8)
        for i in range(3): m.box('dark', (s * .17, 1.18, .117), (.24, .02, .004), 0, rot=(0, 0, i * 60 + 15))
    m.box('manila', (0, 1.04, .1), (.4, .004, .026), 0); bx(m, 'black', (0, 1.04, .12), (.1, .06, .1), .008); lamp(m, 'lgreen', .28, .98, .075)
    vents(m, 0, .2, .275, .5, 10, .03); bx(m, 'trim', (0, .75, .28), (.4, .1, .01), .003)
    for i in range(6): lamp(m, ['amber', 'lred', 'lamp'][i % 3], -.15 + i * .06, .75, .285)


@model()
def klystron(m):
    """High-power transmitter stage: oil tank, tube, magnet coils and waveguide."""
    bx(m, 'paint', (0, .45, 0), (1.3, .9, 1.0), .02)
    for i in range(12): m.box('paint2', (-.6 + i * .109, .45, .53), (.02, .7, .08), 0)
    for i in range(8): m.box('paint2', (.68, .45, -.42 + i * .12), (.08, .7, .02), 0)
    yc(m, 'steel', 0, .9, 0, .3, .08, 20)
    yc(m, 'porcelain', 0, .98, 0, .13, .3, 16)
    for i in range(5): yc(m, 'porcelain', 0, 1.0 + i * .055, 0, .17, .02, 16)
    yc(m, 'copper', 0, 1.28, 0, .11, 1.1, 16)
    for i in range(4):
        y = 1.36 + i * .22; yc(m, 'dark', 0, y, 0, .27, .14, 20); yc(m, 'copper', 0, y + .03, 0, .28, .08, 20)
    for a in range(4):
        c, s = math.cos(a * TAU / 4 + .78), math.sin(a * TAU / 4 + .78); yc(m, 'steel', c * .3, .98, s * .3, .02, 1.25, 6)
    yc(m, 'steel', 0, 2.3, 0, .2, .4, 16)
    for i in range(10): yc(m, 'alloy2', 0, 2.33 + i * .035, 0, .24, .012, 16)
    # waveguide leaving sideways
    bx(m, 'brass', (.45, 1.7, 0), (.7, .1, .2), .005)
    for x in (.25, .6, .8): bx(m, 'brass', (x, 1.7, 0), (.03, .18, .28), .004)
    bx(m, 'brass', (.85, 2.3, 0), (.1, 1.3, .2), .005)
    for y in (2.0, 2.5, 2.95): bx(m, 'brass', (.85, y, 0), (.18, .03, .28), .004)
    for i, c in enumerate(['blue', 'red']): m.tube(c, [(-.25, 1.5 + i * .5, .1), (-.5, 1.5 + i * .4, .2), (-.6, 1.1, .3), (-.5, .9, .3)], .025, 6)
    for i in range(3):
        x = -.45 + i * .0; z = -.3 + i * .0
    for i in range(3):
        z = -.35 + i * .2; yc(m, 'book1', -.5, .9, z, .04, .35, 8)
        for j in range(5): yc(m, 'book1', -.5, .95 + j * .06, z, .07, .02, 10)
    gauge(m, -.45, .7, .57, .08); bx(m, 'yellow', (.4, .7, .575), (.2, .14, .01), .002)


@model()
def switchgear(m):
    """Power distribution board with knife switches."""
    R = random.Random(31)
    bx(m, 'paint', (0, 1.05, 0), (1.0, 2.1, .5), .012); bx(m, 'basalt', (0, 1.35, .26), (.9, 1.3, .03), .005)
    for i in range(3): gauge(m, -.28 + i * .28, 1.78, .275, .1, R); lamp(m, ['lred', 'lgreen', 'amber'][i], -.28 + i * .28, 1.6, .275, .02)
    for i in range(3):
        x = -.28 + i * .28; bx(m, 'porcelain', (x, 1.25, .29), (.2, .36, .03), .006)
        for s in (-.05, .05):
            bx(m, 'copper', (x + s, 1.25, .34), (.012, .3, .03), .002, rot=(8, 0, 0))
            for y in (1.12, 1.38): bx(m, 'brass', (x + s, y, .32), (.04, .05, .04), .004)
        bx(m, 'black', (x, 1.42, .38), (.18, .04, .04), .01)
        for j in range(2): zc(m, 'porcelain', x - .05 + j * .1, .92, .275, .035, .07, 10); zc(m, 'brass', x - .05 + j * .1, .92, .345, .015, .01, 8)
    for s in (1, -1): bx(m, 'paint2', (s * .24, .36, .255), (.44, .56, .02), .005); vents(m, s * .24, .2, .265, .3, 6, .03)
    bx(m, 'red', (.53, 1.2, .1), (.05, .3, .12), .01); m.cyl('steel', (.55, 1.2, .1), (.62, 1.45, .2), .012, n=6); m.ball('red', (.62, 1.46, .2), .035, 10)
    for i in range(3): m.box('copper', (-.3 + i * .3, 2.3, -.1), (.06, .4, .012), 0)


@model()
def recorder(m):
    """Pen chart recorder on a trolley."""
    for sx in (1, -1):
        for sz in (1, -1): bx(m, 'steel', (sx * .33, .4, sz * .22), (.03, .7, .03), .003); m.ball('rubber', (sx * .33, .04, sz * .22), .04, 8)
    bx(m, 'paint', (0, .2, 0), (.7, .03, .5), .005); bx(m, 'paint', (0, .76, 0), (.74, .03, .52), .005); bx(m, 'grey', (0, .4, 0), (.5, .36, .4), .01)
    bx(m, 'paint2', (0, .9, 0), (.7, .26, .46), .015)
    k = mark(m); bx(m, 'trim', (-.08, 0, 0), (.46, .34, .01), .003); m.box('paper', (-.08, 0, .007), (.4, .3, .004), 0)
    for i in range(9): m.box('manila', (-.26 + i * .045, 0, .0095), (.003, .3, .001), 0)
    m.tube('book2', [(-.08 + .08 * math.sin(t * 20) * math.sin(t * 3), -.14 + t * .2, .011) for t in np.linspace(0, 1, 30)], .003, 3)
    bx(m, 'chrome', (-.08, .07, .02), (.44, .015, .015), .002); bx(m, 'red', (-.05, .07, .03), (.03, .04, .03), .004)
    for i in range(3): knob(m, .25, .1 - i * .1, 0, .025)
    moved(m, k, 0, 1.06, .02, rx=-65)
    m.loft('paper', [[(-.28, y, z), (.12, y, z), (.12, y, z + .004), (-.28, y, z + .004)] for y, z in ((.99, .2), (.95, .27), (.7, .29), (.4, .3), (.25, .36))])


@model()
def bench(m):
    """Repair bench with an oscilloscope, valve tester and tool board."""
    R = random.Random(41)
    bx(m, 'oak', (0, .86, 0), (1.8, .05, .75), .008)
    for sx in (1, -1):
        for sz in (1, -1): bx(m, 'paint', (sx * .85, .42, sz * .33), (.05, .84, .05), .005)
        bx(m, 'paint', (sx * .85, 1.4, -.35), (.04, 1.1, .04), .004)
    bx(m, 'paint', (.6, .55, 0), (.45, .56, .66), .008)
    for j in range(4): bx(m, 'paint2', (.6, .35 + j * .13, .335), (.4, .11, .015), .003); m.box('chrome', (.6, .37 + j * .13, .35), (.1, .012, .02), 0)
    bx(m, 'paint', (-.2, .2, 0), (1.3, .03, .6), .004); bx(m, 'olive', (-.5, .35, 0), (.5, .26, .35), .01); bx(m, 'card', (.05, .32, 0), (.4, .2, .35), .005)
    bx(m, 'wood2', (0, 1.5, -.36), (1.7, .8, .02), .003); bx(m, 'oak', (0, 1.62, -.26), (1.7, .03, .2), .004)
    for i in range(9):
        x = -.75 + i * .12; bx(m, R.choice(['grey', 'book2', 'olive', 'manila']), (x, 1.7, -.26), (.1, .13, .14), .004)
    for i in range(10):
        x = -.7 + i * .15; L = R.uniform(.12, .25); m.box('steel', (x, 1.45 - L / 2, -.34), (.02, L, .01), 0); m.box(R.choice(['red', 'wood', 'black', 'yellow']), (x, 1.45 - L, -.335), (.035, .1, .025), 0)
    # scope
    bx(m, 'navy', (-.5, 1.06, -.08), (.36, .34, .46), .015); crt(m, -.55, 1.1, .15, .09)
    for i in range(4): knob(m, -.39, 1.17 - i * .07, .15, .016)
    for i in range(3): knob(m, -.62 + i * .07, .95, .15, .016)
    bx(m, 'beige', (.05, 1.0, -.12), (.4, .22, .3), .012); vu(m, -.04, 1.02, .03, .14, R); knob(m, .14, 1.0, .03, .035)
    # open chassis with valves
    bx(m, 'alloy2', (.55, .93, .08), (.42, .09, .3), .005)
    for i in range(6):
        x, z = .4 + (i % 3) * .1, .0 + (i // 3) * .14; yc(m, 'black', x, .975, z, .022, .02, 8); yc(m, 'crystal', x, .995, z, .018, .08, 8, .014); yc(m, 'amber', x, 1.01, z, .006, .03, 5)
    bx(m, 'dark', (.7, 1.03, .1), (.08, .1, .1), .005)
    m.box('book3', (-.1, .89, .2), (.5, .01, .28), 0)
    m.tube('red', [(-.4, .95, .17), (-.3, .9, .3), (-.1, .9, .25), (.0, .9, .15)], .005, 4)


@model()
def tapetrolley(m):
    """Trolley of magnetic tape reels and boxed printout."""
    R = random.Random(51)
    for sx in (1, -1):
        for sz in (1, -1): bx(m, 'steel', (sx * .4, .5, sz * .22), (.025, .9, .025), .003); m.ball('rubber', (sx * .4, .04, sz * .22), .04, 8)
    for y in (.15, .55, .92): bx(m, 'paint', (0, y, 0), (.84, .025, .48), .004)
    for i in range(11):
        x = -.35 + i * .068; xc(m, R.choice(['book2', 'grey', 'white', 'book1', 'book2']), x, .73, 0, .16, .035, 16); xc(m, 'paper', x - .002, .73, 0, .06, .04, 8)
    for i in range(3): bx(m, 'paper', (-.2 + (i % 2) * .4, .2 + (i // 2) * .08, 0), (.36, .075, .28), .003, rot=(0, R.uniform(-6, 6), 0))
    for i in range(4): yc(m, R.choice(['book2', 'grey', 'alloy2']), -.2, .935 + i * .04, 0, .16, .035, 16)
    bx(m, 'manila', (.2, .97, 0), (.26, .07, .32), .004, rot=(0, 10, 0))


@model()
def periscope(m):
    """Optical sighting column for laying the antenna by eye."""
    yc(m, 'paint', 0, 0, 0, .28, .08, 16, .24); yc(m, 'paint', 0, .08, 0, .14, 1.0, 16, .11)
    yc(m, 'brass', 0, 1.08, 0, .2, .05, 20); bx(m, 'paint2', (0, 1.32, 0), (.34, .44, .36), .03)
    yc(m, 'paint', 0, 1.54, -.05, .09, 2.6, 14)
    for y in (1.8, 2.6, 3.4): yc(m, 'dark', 0, y, -.05, .12, .06, 14)
    for s in (1, -1):
        m.cyl('black', (s * .04, 1.38, .17), (s * .04, 1.44, .32), .025, .03, 10); m.cyl('rubber', (s * .04, 1.44, .32), (s * .04, 1.455, .36), .035, n=10)
        m.cyl('steel', (s * .17, 1.25, .05), (s * .32, 1.25, .12), .015, n=6); m.cyl('rubber', (s * .32, 1.18, .12), (s * .32, 1.32, .12), .022, n=8)
        m.ring('chrome', (s * .24, 1.0, 0), .12, .012, 'x', n=16, k=4); xc(m, 'steel', s * .12, 1.0, 0, .02, s * .12, 6)
    gauge(m, 0, 1.2, .18, .05)


@model()
def keydesk(m):
    """The transmit pedestal. The key sits at y = 1.0."""
    m.extrude('paint', [(-.25, 0), (.22, 0), (.18, .7), (.26, .86), (.26, .92), (-.25, .92)], .56, bevel=.015, seg=1)
    bx(m, 'dark', (0, .03, 0), (.62, .06, .54), .008); bx(m, 'alloy2', (0, .93, 0), (.58, .025, .52), .006)
    for i in range(10):
        a = i / 10 * TAU; m.box('yellow' if i % 2 else 'black', (math.cos(a) * .15, .945, math.sin(a) * .15), (.09, .006, .05), 0, rot=(0, -math.degrees(a) + 90, 0))
    yc(m, 'black', 0, .94, 0, .1, .02, 20)
    m.lathe('lred', [(0, .96), (.065, .96), (.07, .99), (.05, 1.02), (0, 1.028)], n=20)
    # hinged guard thrown back
    bx(m, 'red', (0, 1.06, -.17), (.26, .24, .015), .004, rot=(-15, 0, 0))
    for s in (1, -1): bx(m, 'red', (s * .125, 1.06, -.13), (.012, .24, .09), .003, rot=(-15, 0, 0))
    xc(m, 'steel', -.14, .95, -.14, .012, .28, 6)
    for s in (1, -1):
        yc(m, 'chrome', s * .22, .94, .17, .02, .015, 8); yc(m, 'amber' if s > 0 else 'lgreen', s * .22, .955, .17, .015, .015, 8)
        yc(m, 'brass', s * .22, .94, -.15, .018, .02, 8); m.box('brass', (s * .22, .975, -.15), (.004, .03, .025), 0)
    bx(m, 'trim', (0, .45, .205), (.3, .2, .01), .003, rot=(-3, 0, 0)); m.box('red', (0, .47, .213), (.22, .05, .004), 0, rot=(-3, 0, 0))


@model()
def headset(m):
    m.tube('black', [(math.cos(a) * .09, .02 + math.sin(a) * .02, math.sin(a) * .1) for a in np.linspace(0, math.pi, 10)], .01, 5)
    for s in (1, -1): yc(m, 'leather', s * .09, 0, -.01, .045, .035, 12); yc(m, 'dark', s * .09, .035, -.01, .03, .015, 10)


@model()
def extinguisher(m):
    """Foam extinguisher of the period, on a bracket."""
    m.lathe('red', [(0, .05), (.08, .05), (.09, .08), (.09, .55), (.05, .63), (.03, .65), (0, .65)], n=14)
    yc(m, 'brass', 0, .64, 0, .03, .05, 8); yc(m, 'paper', 0, .25, 0, .092, .16, 14); m.tube('rubber', [(.03, .66, 0), (.12, .6, 0), (.12, .3, 0)], .01, 5)


# ---------------------------------------------------------------- outdoors
G[0] = 'rcout'


@model()
def trunks(m):
    """Stack of green iron cargo trunks."""
    R = random.Random(61)
    def one(x, y, z, r):
        k = mark(m); bx(m, 'olive', (0, .25, 0), (1.0, .5, .6), .015); bx(m, 'olive', (0, .44, 0), (1.03, .1, .63), .012)
        for s in (-.32, .32):
            m.box('dark', (s, .25, 0), (.05, .51, .615), 0); bx(m, 'steel', (s, .38, .315), (.06, .1, .02), .004)
        for s in (1, -1):
            m.box('dark', (s * .51, .28, 0), (.03, .03, .2), 0)
            for t in (1, -1): m.box('dark', (s * .48, .05, t * .28), (.07, .1, .07), 0); m.box('dark', (s * .48, .46, t * .28), (.08, .08, .08), 0)
        m.box('beige', (0, .24, .302), (.3, .1, .004), 0); m.box('olive', (0, .24, .305), (.24, .02, .002), 0)
        moved(m, k, x, y, z, ry=r)
    one(-.55, 0, 0, 2); one(.55, 0, .05, -3); one(-.5, 0, -.68, 0); one(.58, 0, -.66, 4); one(-.3, .5, -.2, 8); one(.6, .5, -.5, -12); one(0, 1.0, -.3, 20)


@model()
def drum(m):
    """Wooden cable drum."""
    for s in (-.4, .4):
        xc(m, 'wood2', s - .04, .8, 0, .8, .08, 24)
        for i in range(-3, 4):
            h = math.sqrt(.78 ** 2 - (i * .22) ** 2); m.box('wood', (s + (.042 if s > 0 else -.042), .8, i * .22), (.005, h * 2, .012), 0)
        xc(m, 'iron', s + (.04 if s > 0 else -.06), .8, 0, .14, .02, 8)
    xc(m, 'rubber', -.36, .8, 0, .55, .72, 20)
    for i in range(12): m.ring('rubber', (-.33 + i * .06, .8, 0), .55, .03, 'x', n=20, k=4)
    m.tube('rubber', [(0, .3, .5), (.1, .05, .9), (.5, .04, 1.5), (1.2, .04, 1.8)], .035, 6)
    for s in (-.4, .4): m.box('wood', (s, .06, .45), (.12, .12, .2), 0)


@model()
def sandbags(m):
    R = random.Random(62)
    for j in range(5):
        for i in range(6 - (j == 4)):
            x = (i - 2.5 + (j % 2) * .5) * .46; a = x * .25
            m.ball('canvas' if R.random() < .7 else 'bone2', (math.sin(a) * 4, .1 + j * .16, math.cos(a) * 4 - 4), (.32, .13, .21), 10, rot=(0, math.degrees(a) + R.uniform(-6, 6), R.uniform(-4, 4)))


@model()
def searchlight(m):
    for i in range(3):
        a = i / 3 * TAU; m.cyl('olive', (0, .9, 0), (math.cos(a) * .7, 0, math.sin(a) * .7), .035, n=6)
    yc(m, 'olive', 0, .8, 0, .08, .4, 10); bx(m, 'olive', (0, 1.2, 0), (1.0, .06, .12), .01)
    for s in (1, -1): bx(m, 'olive', (s * .5, 1.45, 0), (.05, .55, .12), .01)
    k = mark(m)
    m.lathe('olive', [(0, -.45), (.25, -.42), (.42, -.25), (.45, .3), (.48, .32), (.48, .38), (.42, .38)], axis='z', n=20)
    zc(m, 'lamp', 0, 0, .3, .42, .02, 20)
    for i in range(6): m.ring('dark', (0, 0, -.2 + i * .08), .445, .012, 'z', n=20, k=3)
    moved(m, k, 0, 1.7, 0, rx=-25)


@model()
def transformer(m):
    bx(m, 'concrete', (0, .15, 0), (2.6, .3, 1.8), .03); bx(m, 'grey', (0, 1.15, 0), (1.6, 1.6, 1.0), .03); bx(m, 'grey', (0, 1.98, 0), (1.7, .08, 1.1), .02)
    for i in range(14):
        for s in (1, -1): m.box('grey', (-.72 + i * .111, 1.15, s * .68), (.025, 1.3, .36), 0)
    xc(m, 'grey', -.7, 2.5, -.4, .25, 1.4, 14)
    for s in (-.5, .5): m.box('dark', (s, 2.15, -.4), (.06, .3, .06), 0)
    for i in range(3):
        x = -.5 + i * .5; yc(m, 'book1', x, 2.0, .2, .06, .7, 8)
        for j in range(7): yc(m, 'book1', x, 2.08 + j * .085, .2, .12, .03, 10, .08)
        yc(m, 'brass', x, 2.7, .2, .03, .12, 6)
    bx(m, 'navy', (.95, 1.2, 0), (.3, .8, .6), .01)


@model()
def pole(m):
    """Timber power pole with crossarms and insulators."""
    yc(m, 'bark', 0, -.5, 0, .16, 9.5, 8, .11)
    for y, w in ((8.4, 2.4), (7.5, 1.8)):
        bx(m, 'wood', (0, y, .14), (w, .12, .1), .01)
        for s in (1, -1):
            m.cyl('iron', (0, y - .5, .14), (s * w * .3, y - .05, .14), .015, n=4)
            for f in (.25, .45):
                x = s * w * f; yc(m, 'porcelain', x, y + .06, .14, .05, .16, 8, .035); yc(m, 'porcelain', x, y + .1, .14, .07, .03, 8)
    for i in range(10): xc(m, 'iron', (.12 if i % 2 else -.12), 2.5 + i * .45, 0, .012, .18 if i % 2 else -.18, 4)
    yc(m, 'grey', .4, 5.6, 0, .28, .8, 12); bx(m, 'iron', (.2, 6.0, 0), (.3, .05, .3), 0)


@model()
def postlamp(m):
    """Yard lamp on a timber post; the head reaches toward +z."""
    yc(m, 'concrete', 0, -.3, 0, .22, .7, 8, .18); yc(m, 'bark', 0, .3, 0, .12, 5.6, 8, .09)
    m.tube('iron', [(0, 5.3, 0), (0, 5.8, .2), (0, 6.0, .7), (0, 6.0, 1.2)], .03, 6); m.cyl('iron', (0, 5.0, .05), (0, 5.95, .7), .015, n=4)
    m.lathe('green', [(.05, 6.02), (.08, 5.95), (.32, 5.8), (.31, 5.79), (.06, 5.93)], (0, 0, 1.2), n=14); m.ball('warmlamp', (0, 5.82, 1.2), .08, 8)
    bx(m, 'grey', (0, 2.6, .15), (.25, .35, .15), .01)


@model()
def sentry(m):
    """Sentry box."""
    bx(m, 'concrete', (0, .1, 0), (1.8, .2, 1.8), .02)
    bx(m, 'paint', (0, 1.35, -.7), (1.5, 2.3, .08), .01)
    for s in (1, -1):
        bx(m, 'paint', (s * .71, .7, 0), (.08, 1.0, 1.5), .01); bx(m, 'paint', (s * .71, 2.3, 0), (.08, .4, 1.5), .01)
        for t in (1, -1): bx(m, 'paint', (s * .71, 1.65, t * .55), (.08, .9, .4), .01)
        m.box('glass', (s * .71, 1.65, 0), (.02, .9, .7), 0); bx(m, 'paint', (s * .58, 1.35, .71), (.34, 2.3, .08), .01)
    bx(m, 'paint', (0, 2.35, .71), (1.0, .3, .08), .01); m.box('red', (0, 1.05, -.7), (1.52, .12, .1), 0)
    for s in (1, -1): m.box('red', (s * .71, 1.05, 0), (.1, .12, 1.52), 0); m.box('red', (s * .58, 1.05, .71), (.35, .12, .1), 0)
    m.box('concrete', (0, 2.68, 0), (2.0, .36, 2.0), .02, taper=(.3, .3), seg=1); m.ball('warmlamp', (0, 2.4, 0), .07, 8)


@model()
def barrier(m):
    bx(m, 'concrete', (0, .5, 0), (.4, 1.0, .4), .02)
    for i in range(10): bx(m, 'red' if i % 2 else 'white', (.5 + i * .5 - .25 + .1, 1.0, .25), (.5, .1, .08), .005)
    bx(m, 'iron', (-.6, 1.0, .25), (.5, .25, .2), .02); bx(m, 'iron', (-.3, 1.0, .25), (.6, .08, .06), 0)


@model()
def yagi(m):
    """Monitoring aerial on a lattice stub."""
    for i in range(3):
        a = i / 3 * TAU; b = a + TAU / 3
        m.cyl('steel', (math.cos(a) * .5, 0, math.sin(a) * .5), (math.cos(a) * .15, 6, math.sin(a) * .15), .03, n=5)
        for j in range(8):
            r0, r1 = .5 - .35 * j / 8, .5 - .35 * (j + 1) / 8
            m.cyl('steel', (math.cos(a) * r0, j * .75, math.sin(a) * r0), (math.cos(b) * r1, (j + 1) * .75, math.sin(b) * r1), .015, n=4)
    yc(m, 'steel', 0, 6, 0, .04, 2.5, 6)
    for y, r, L in ((7.2, 0, 3.0), (8.2, 70, 2.2)):
        k = mark(m); m.cyl('alloy2', (0, 0, -L / 2), (0, 0, L / 2), .025, n=5)
        for i in range(9): w = .7 - i * .04; m.cyl('alloy2', (-w, 0, -L / 2 + i * L / 8), (w, 0, -L / 2 + i * L / 8), .012, n=4)
        moved(m, k, 0, y, 0, rx=-15, ry=r)


@model()
def hut(m):
    """Equipment shelter for the receiver's front end, its door open."""
    bx(m, 'concrete', (0, .1, 0), (3.0, .2, 2.4), .03)
    bx(m, 'paint', (0, 1.35, -1.0), (2.6, 2.3, .1), .01)
    for s in (1, -1): bx(m, 'paint', (s * 1.25, 1.35, 0), (.1, 2.3, 2.1), .01)
    for i in range(12):
        for s in (1, -1): m.box('paint2', (s * 1.31, 1.35, -.95 + i * .172), (.03, 2.2, .06), 0)
    bx(m, 'paint', (-.85, 1.35, 1.0), (.8, 2.3, .1), .01); bx(m, 'paint', (.85, 1.35, 1.0), (.8, 2.3, .1), .01); bx(m, 'paint', (0, 2.35, 1.0), (1.0, .3, .1), .01)
    bx(m, 'grey', (0, 2.56, .1), (3.0, .12, 2.7), .02, rot=(-4, 0, 0))
    bx(m, 'paint2', (-.72, 1.2, 1.42), (.06, 1.95, .9), .01, rot=(0, -35, 0))
    bx(m, 'enamel', (0, 1.15, -.6), (1.4, 1.9, .6), .01); R = random.Random(71)
    for j in range(4):
        bx(m, 'grey' if j % 2 else 'alloy2', (0, .55 + j * .42, -.29), (1.2, .38, .03), .005)
        for i in range(3): gauge(m, -.4 + i * .25, .58 + j * .42, -.275, .07, R)
        lamp(m, 'lred' if j == 1 else 'lgreen', .45, .6 + j * .42, -.275, .025); knob(m, .4, .48 + j * .42, -.275, .03)
    m.ball('warmlamp', (0, 2.4, .2), .06, 8)
    for i in range(3): m.tube('rubber', [(.6 + i * .1, 2.0, -.6), (.7 + i * .1, 2.3, -.4), (1.2, 2.3, -.3 + i * .1), (1.45, 2.2, -.3 + i * .1), (1.5, .0, -.3 + i * .1)], .035, 6)
    bx(m, 'copper', (1.34, .5, .5), (.03, .08, .5), .003)


@model()
def toolbox(m):
    bx(m, 'red', (0, .12, 0), (.5, .24, .24), .01); bx(m, 'red', (0, .3, -.16), (.5, .2, .03), .008, rot=(-20, 0, 0))
    m.box('trim', (0, .242, 0), (.46, .005, .2), 0)
    for i in range(4): m.box(['steel', 'wood', 'yellow', 'steel'][i], (-.15 + i * .1, .26, 0), (.03, .03, .18), 0, rot=(0, i * 9, 0))
    m.box('steel', (.4, .01, .15), (.03, .015, .25), 0, rot=(0, 40, 0))
    m.ring('copper', (-.5, .03, .1), .16, .025, n=14, k=4); m.ring('copper', (-.5, .07, .1), .15, .025, n=14, k=4)


@model()
def coil(m):
    """A coil of hemp rope."""
    pts = [(math.cos(t) * (.25 + .04 * math.sin(t * .37)), .025 + t / TAU * .022, math.sin(t) * (.2 + .03 * math.cos(t * .51))) for t in np.linspace(0, TAU * 6, 110)]
    m.tube('canvas', pts, .022, 5)


@model()
def winch(m):
    """Hand winch on a timber skid."""
    for s in (1, -1): bx(m, 'wood', (s * .5, .08, 0), (.15, .16, 1.4), .01); m.extrude('olive', [(-.4, .16), (.4, .16), (.08, .8), (-.08, .8)], .05, c=(s * .45, 0, 0))
    xc(m, 'canvas', -.4, .7, 0, .2, .8, 14)
    for i in range(14): m.ring('canvas', (-.37 + i * .057, .7, 0), .2, .028, 'x', n=14, k=4)
    for s in (-.42, .4): xc(m, 'iron', s, .7, 0, .3, .03, 16)
    xc(m, 'iron', .48, .7, 0, .22, .04, 12); m.box('iron', (.62, .55, 0), (.03, .35, .05), 0); xc(m, 'iron', .5, .7, 0, .03, .14, 6); xc(m, 'wood', .62, .4, 0, .025, .2, 6)


@model()
def fuel(m):
    """Horizontal fuel tank on saddles."""
    m.lathe('paint', [(0, -2.2), (.6, -2.1), (.95, -1.9), (1.0, -1.7), (1.0, 1.7), (.95, 1.9), (.6, 2.1), (0, 2.2)], (0, 1.5, 0), 'x', n=20)
    for x in (-1.2, 1.2): bx(m, 'concrete', (x, .4, 0), (.4, .8, 1.8), .03)
    for x in (-1.6, -.5, .5, 1.6): m.ring('dark', (x, 1.5, 0), 1.0, .025, 'x', n=20, k=4)
    yc(m, 'dark', .3, 2.45, 0, .3, .2, 12)
    for s in (-.2, .2): m.cyl('iron', (-.6 + s, 0, 1.15), (-.6 + s, 2.6, 1.0), .02, n=5)
    for i in range(8): xc(m, 'iron', -.8, .3 + i * .3, 1.13 - i * .017, .015, .4, 4)
    m.tube('rust', [(2.1, 1.2, 0), (2.5, 1.2, 0), (2.5, 0, 0)], .06, 6)


@model()
def jeep(m):
    """A BJ212-style field car with a canvas top."""
    m.hull('paint', [(-1.9, .82, .5, 1.15, 8), (-1.8, .88, .45, 1.2, 8), (.5, .88, .45, 1.2, 8), (.6, .8, .45, 1.2, 8), (1.8, .72, .55, 1.12, 6), (1.9, .68, .6, 1.08, 6)], n=20)
    m.hull('canvas', [(-1.88, .84, 1.15, 1.8, 6), (-1.7, .86, 1.15, 1.9, 6), (.3, .86, 1.15, 1.9, 6), (.5, .82, 1.15, 1.25, 6)], n=16)
    bx(m, 'glass', (0, 1.55, .42), (1.5, .5, .03), .005, rot=(-17, 0, 0))
    for s in (1, -1):
        m.box('glass', (s * .865, 1.52, -.2), (.02, .4, .7), 0); m.box('glass', (s * .865, 1.52, -1.2), (.02, .35, .6), 0)
        bx(m, 'paint', (s * .82, 1.0, 1.2), (.3, .08, 1.1), .03); zc(m, 'lamp', s * .5, .92, 1.88, .1, .05, 12)
        for z in (-1.2, 1.2):
            xc(m, 'rubber', s * .72, .4, z, .4, s * .26, 16); xc(m, 'olive', s * .97, .4, z, .22, s * .02, 10)
        m.box('trim', (s * .885, .85, -.55), (.01, .6, .02), 0); m.box('trim', (s * .885, .85, .4), (.01, .6, .02), 0)
    for i in range(7): m.box('trim', (-.3 + i * .1, .85, 1.905), (.05, .3, .02), 0)
    bx(m, 'dark', (0, .55, 2.0), (1.7, .14, .12), .02); zc(m, 'rubber', 0, 1.0, -2.15, .38, .25, 14)


@model(ao=.3)
def mast(m):
    """Guyed lattice mast, 30 m."""
    H, n = 30, 15
    P = lambda i, y: (math.cos(i / 3 * TAU) * .7, y, math.sin(i / 3 * TAU) * .7)
    for j in range(n):
        y0, y1 = j * 2, j * 2 + 2; c = 'red' if (j // 3) % 2 == 0 else 'white'
        for i in range(3):
            m.cyl(c, P(i, y0), P(i, y1), .06, n=5); m.cyl(c, P(i, y0), P(i + 1, y1), .03, n=4); m.cyl(c, P(i, y1), P(i + 1, y1), .03, n=4)
    for i in range(3):
        for y in (12, 24):
            a = i / 3 * TAU; m.cyl('dark', P(i, y), (math.cos(a) * 11, 0, math.sin(a) * 11), .025, n=3)
        a = i / 3 * TAU; bx(m, 'concrete', (math.cos(a) * 11, .2, math.sin(a) * 11), (.8, .6, .8), .05)
        m.cyl('white', (math.cos(a) * 1.0, 25, math.sin(a) * 1.0), (math.cos(a) * 1.0, 28, math.sin(a) * 1.0), .08, n=5)
    yc(m, 'steel', 0, 30, 0, .05, 4, 5); m.ball('lred', (0, 34, 0), .25, 8); m.ball('lred', (.7, 16, 0), .2, 8)
    bx(m, 'concrete', (0, .2, 0), (2, .6, 2), .05)


@model(ao=.4)
def footing(m):
    """What is left of the antenna's pedestal: a torn iron drum on a concrete ring."""
    R = random.Random(81)
    m.rough(m.lathe('concrete', [(5.2, -.6), (5.0, .5), (4.7, .7), (3.2, .7), (3.0, .5), (0, .5)], n=28), .12, 1.5)
    # the drum, its top edge torn unevenly
    N = 28; top = [2.6 + 1.1 * math.sin(i / N * TAU + 1) + .5 * math.sin(i * .9) + R.uniform(-.25, .25) - (1.2 if 8 < i < 12 else 0) for i in range(N)]
    top = [max(.9, t) for t in top]
    for i in range(N):
        a0, a1 = i / N * TAU, (i + 1) / N * TAU; t0, t1 = top[i], top[(i + 1) % N]
        P = lambda a, r, y: (math.cos(a) * r, y, math.sin(a) * r)
        m.loft('rust' if i % 5 else 'iron', [[P(a0, 3.0, .5), P(a1, 3.0, .5), P(a1, 2.85, .5), P(a0, 2.85, .5)], [P(a0, 2.8, t0 + .5), P(a1, 2.8, t1 + .5), P(a1, 2.66, t1 + .5), P(a0, 2.66, t0 + .5)]], smooth=20)
        if i % 2 == 0: m.cyl('iron', P(a0, 3.05, .6), P(a0, 2.86, t0 + .4), .07, n=4)
    m.ring('iron', (0, 1.3, 0), 2.98, .1, n=28, k=4); m.ring('rust', (0, .8, 0), 4.0, .1, n=32, k=4)
    for i in range(40):
        a = i / 40 * TAU; m.box('iron', (math.cos(a) * 4.0, .95, math.sin(a) * 4.0), (.12, .2, .2), 0, rot=(0, -math.degrees(a), 0))
    for i in range(16):
        a = i / 16 * TAU; yc(m, 'rust', math.cos(a) * 4.5, .7, math.sin(a) * 4.5, .05, R.uniform(.2, .6), 5)
    # a fallen girder and a bent ladder
    k = mark(m)
    for s in (-.4, .4): m.box('rust', (0, 0, s), (7, .12, .12), 0); m.box('rust', (0, .7, s), (7, .12, .12), 0)
    for i in range(7):
        for s in (-.4, .4): m.cyl('rust', (-3.5 + i, 0 if i % 2 else .7, s), (-2.5 + i, .7 if i % 2 else 0, s), .04, n=4)
    moved(m, k, 1.5, .9, 1.0, ry=30, rz=14)
    for i in range(6): m.cyl('rust', (R.uniform(-2, 2), .5, R.uniform(-2, 2)), (R.uniform(-2.5, 2.5), R.uniform(2, 4.5), R.uniform(-2.5, 2.5)), .06, n=5)


# ---------------------------------------------------------------- office, archive and reading room
G[0] = 'rcoffice'
BOOKS = ['book1', 'book2', 'book3', 'book4', 'book5', 'manila', 'beige']


def bookrow(m, R, x0, x1, y, z, depth=.2, hmax=.3, lean=True):
    x = x0
    while x < x1 - .03:
        if R.random() < .06 and x < x1 - .3:  # a few lying flat
            for i in range(R.randint(2, 5)): m.box(R.choice(BOOKS), (x + .13, y + .02 + i * .04, z), (.24, .038, depth * .9), 0, rot=(0, R.uniform(-5, 5), 0))
            x += .28; continue
        t = R.uniform(.025, .06); h = hmax * R.uniform(.72, 1); c = R.choice(BOOKS); d = depth * R.uniform(.8, 1)
        if R.random() < .15:  # a run of one series
            for i in range(R.randint(3, 7)):
                if x > x1 - t: break
                m.box(c, (x + t / 2, y + h / 2, z), (t * .94, h, d), 0); m.box('gold', (x + t / 2, y + h * .8, z + d / 2), (t * .7, .012, .004), 0); x += t
            continue
        m.box(c, (x + t / 2, y + h / 2, z), (t * .94, h, d), 0)
        if R.random() < .5: m.box('paper', (x + t / 2, y + h * .25, z + d / 2), (t * .6, h * .15, .004), 0)
        x += t + (.004 if R.random() < .9 else .05)


@model()
def bookstack(m):
    """Tall double-sided library shelving in varnished wood."""
    R = random.Random(91); W, H, D = 2.0, 2.5, .56
    for s in (-1, 0, 1): bx(m, 'wood', (s * W / 2, H / 2, 0), (.04, H, D), .006)
    bx(m, 'wood', (0, H, 0), (W + .08, .05, D + .06), .008); bx(m, 'wood', (0, .06, 0), (W, .12, D), .005); m.box('walnut', (0, H / 2, 0), (W, H, .02), 0)
    for j in range(6):
        y = .12 + j * .39
        if j: m.box('wood', (0, y - .015, 0), (W, .03, D), 0)
        for s in (1, -1):
            k = mark(m)
            for h in (-1, 0): bookrow(m, R, h * 1.0 + .03, h * 1.0 + .97, y, .14, .22, .32)
            if s < 0: moved(m, k, ry=180)


@model()
def bookwall(m):
    R = random.Random(92); W, H, D = 1.6, 2.6, .34
    for s in (-1, 1): bx(m, 'walnut', (s * W / 2, H / 2, 0), (.05, H, D), .006)
    bx(m, 'walnut', (0, H, .01), (W + .12, .08, D + .05), .01); m.box('walnut', (0, H / 2, -D / 2 + .01), (W, H, .02), 0)
    bx(m, 'wood', (0, .4, 0), (W, .8, D), .006)
    for s in (-1, 1): bx(m, 'wood2', (s * .39, .42, D / 2), (.72, .62, .02), .008); m.ball('brass', (s * .08, .5, D / 2 + .02), .018, 8)
    for j in range(5):
        y = .8 + j * .355
        if j: m.box('wood', (0, y - .015, 0), (W, .03, D), 0)
        bookrow(m, R, -.77, .77, y, .02, .24, .3)


@model()
def fileshelf(m):
    """Steel archive shelving packed with kraft boxes and tied bundles."""
    R = random.Random(93); W, H, D = 1.8, 2.4, .5
    for sx in (-1, 1):
        for sz in (-1, 1): m.box('grey', (sx * W / 2, H / 2, sz * D / 2), (.04, H, .04), 0)
        m.cyl('grey', (sx * W / 2, .1, -D / 2), (sx * W / 2, H - .1, D / 2), .008, n=4); m.cyl('grey', (sx * W / 2, .1, D / 2), (sx * W / 2, H - .1, -D / 2), .008, n=4)
    for j in range(6):
        y = .12 + j * .44; m.box('grey', (0, y, 0), (W, .03, D), 0)
        if j == 5: break
        x = -W / 2 + .05; kind = R.random()
        while x < W / 2 - .15:
            q = R.random() if kind > .5 else kind
            if q < .55:
                t = .075; n = R.randint(4, 10); c = R.choice(['card', 'manila', 'card', 'book4'])
                for i in range(n):
                    if x > W / 2 - .12: break
                    m.box(c, (x + t / 2, y + .015 + .16, 0), (t * .93, .32, .26), 0); m.box('paper', (x + t / 2, y + .2, .131), (.05, .14, .003), 0); m.box('paper', (x + t / 2, y + .2, -.131), (.05, .14, .003), 0)
                    m.box('red' if R.random() < .3 else 'black', (x + t / 2, y + .24, .133), (.03, .015, .002), 0); x += t
                x += .03
            elif q < .85:
                if x > W / 2 - .4: break
                h = 0
                for i in range(R.randint(2, 4)):
                    t = R.uniform(.06, .1); m.box(R.choice(['manila', 'paper', 'card', 'beige']), (x + .17, y + .015 + h + t / 2, 0), (.32, t * .95, .25), 0, rot=(0, R.uniform(-6, 6), 0)); h += t
                m.box('linen', (x + .17, y + .015 + h / 2, 0), (.012, h + .006, .262), 0); m.box('linen', (x + .17, y + .015 + h / 2, 0), (.335, h + .006, .012), 0); x += .37
            else:
                if x > W / 2 - .5: break
                bx(m, 'olive', (x + .22, y + .16, 0), (.42, .28, .36), .01); m.box('paper', (x + .22, y + .18, .181), (.14, .08, .003), 0); m.box('steel', (x + .22, y + .26, .185), (.04, .05, .01), 0); x += .46


@model()
def safe(m):
    bx(m, 'paint', (0, .75, 0), (.8, 1.3, .7), .03); bx(m, 'dark', (0, .05, 0), (.7, .1, .6), .01); bx(m, 'paint2', (0, .75, .36), (.62, 1.1, .04), .015)
    zc(m, 'brass', 0, .95, .38, .08, .03, 18); zc(m, 'black', 0, .95, .41, .05, .03, 14)
    zc(m, 'chrome', 0, .65, .38, .03, .06, 10)
    for i in range(3): m.box('chrome', (0, .65, .44), (.26, .025, .025), 0, rot=(0, 0, i * 60))
    for y in (.4, 1.1): yc(m, 'steel', -.32, y, .37, .02, .14, 8)
    m.box('brass', (0, 1.2, .382), (.24, .06, .005), 0)


@model()
def cmddesk(m):
    """Commander's desk with a glass top over photographs and a bank of telephones."""
    W, D, H = 1.8, .9, .8
    bx(m, 'walnut', (0, H - .025, 0), (W, .05, D), .01)
    for s in (1, -1):
        bx(m, 'wood', (s * .65, .38, 0), (.46, .76, D - .08), .008)
        for j in range(3): bx(m, 'wood2', (s * .65, .16 + j * .22, -D / 2 + .035), (.4, .19, .02), .005); m.box('brass', (s * .65, .18 + j * .22, -D / 2 + .02), (.1, .015, .02), 0)
        bx(m, 'wood2', (s * .65, .4, D / 2 - .035), (.36, .56, .02), .008)
    bx(m, 'wood', (0, .45, D / 2 - .08), (.9, .6, .03), .005); bx(m, 'wood2', (0, .45, D / 2 - .06), (.7, .4, .02), .006)
    m.box('felt', (0, H + .002, 0), (W - .1, .004, D - .1), 0)


@model()
def phones(m):
    """Three desk telephones: black, red and a field set."""
    for i, (c, x) in enumerate((('black', -.17), ('red', .13))):
        m.box(c, (x, .04, 0), (.2, .08, .22), .02, taper=(.7, .7), seg=1); m.cyl('white', (x, .07, .06), (x, .085, .075), .045, n=14); m.cyl(c, (x, .08, .07), (x, .09, .08), .015, n=8)
        m.tube(c, [(x - .11, .1, -.03), (x - .07, .14, -.03), (x + .07, .14, -.03), (x + .11, .1, -.03)], [.03, .018, .018, .03], 8)
    bx(m, 'leather', (.42, .07, 0), (.24, .14, .16), .015); m.tube('black', [(.32, .16, 0), (.36, .19, 0), (.48, .19, 0), (.52, .16, 0)], .02, 6); xc(m, 'steel', .54, .08, 0, .008, .05, 5)


@model()
def armchair(m):
    """Wooden-armed easy chair with crocheted covers, as in every cadre's office."""
    for s in (1, -1):
        for z in (-.28, .28): bx(m, 'wood', (s * .32, .3, z), (.045, .6, .045), .006)
        bx(m, 'wood', (s * .32, .6, 0), (.07, .035, .68), .01)
    bx(m, 'wood', (0, .26, 0), (.62, .06, .6), .008); m.box('cloth', (0, .36, .02), (.58, .15, .58), .05, seg=2); m.box('cloth', (0, .68, -.25), (.58, .6, .14), .05, rot=(-12, 0, 0), seg=2)
    m.box('linen', (0, .86, -.165), (.34, .26, .012), 0, rot=(-12, 0, 0))
    for s in (1, -1): m.box('linen', (s * .32, .622, .08), (.09, .008, .3), 0)


@model()
def teatable(m):
    bx(m, 'wood', (0, .5, 0), (.6, .03, .5), .006); bx(m, 'wood', (0, .15, 0), (.54, .02, .44), .004)
    for sx in (1, -1):
        for sz in (1, -1): bx(m, 'wood', (sx * .26, .25, sz * .21), (.035, .5, .035), .004)
    m.lathe('porcelain', [(0, .515), (.07, .515), (.09, .58), (.06, .65), (.02, .67), (0, .69)], (-.1, 0, 0), n=14); m.tube('porcelain', [(-.02, .57, 0), (.03, .6, 0), (.06, .65, 0)], .014, 6)
    for x, z in ((.12, .1), (.15, -.1)): m.lathe('porcelain', [(0, .515), (.03, .515), (.04, .6), (.036, .6), (0, .53)], (x, 0, z), n=10); yc(m, 'blue', x, .585, z, .0405, .008, 10)


@model()
def coatrack(m):
    yc(m, 'wood', 0, 0, 0, .02, 1.8, 8)
    for i in range(4):
        a = i / 4 * TAU; m.cyl('wood', (0, .25, 0), (math.cos(a) * .28, 0, math.sin(a) * .28), .015, n=5); m.cyl('wood', (0, 1.6, 0), (math.cos(a) * .15, 1.72, math.sin(a) * .15), .01, n=5)
    # greatcoat and cap
    m.loft('olive', [[(.13 + math.cos(a) * rx, y, math.sin(a) * rz) for a in np.linspace(0, TAU, 12, endpoint=False)] for y, rx, rz in ((.55, .13, .27), (.9, .12, .24), (1.3, .11, .22), (1.5, .09, .2), (1.6, .05, .08))])
    m.ring('husk', (.13, 1.56, 0), .09, .04, n=12, k=6)
    m.lathe('olive', [(0, 1.86), (.1, 1.85), (.13, 1.78), (.12, 1.72), (0, 1.72)], (-.08, 0, .1), n=12); m.ball('red', (-.08, 1.79, .225), .015, 6)


@model()
def washstand(m):
    for i in range(4):
        a = i / 4 * TAU + .78; m.cyl('red', (math.cos(a) * .2, 0, math.sin(a) * .2), (math.cos(a) * .17, .75 if i > 1 else 1.5, math.sin(a) * .17), .012, n=5)
    xc(m, 'red', -.13, 1.45, -.13, .012, .26, 5); m.box('linen', (0, 1.25, -.13), (.24, .42, .02), 0); m.box('red', (0, 1.1, -.119), (.24, .03, .003), 0)
    m.lathe('porcelain', [(0, .66), (.12, .66), (.19, .76), (.2, .77), (.18, .77), (.11, .68), (0, .68)], n=18); m.ring('red', (0, .765, 0), .195, .008, n=18, k=4)
    m.lathe('red', [(0, 0), (.07, 0), (.075, .3), (.04, .36), (.03, .4), (0, .4)], (.35, 0, 0), n=12); yc(m, 'steel', .35, .4, 0, .03, .03, 8)


@model()
def mapboard(m):
    """Standing map easel; the sheet goes on at y = 1.5."""
    for s in (1, -1): bx(m, 'wood', (s * .95, 1.05, 0), (.06, 2.1, .06), .006); bx(m, 'wood', (s * .95, .04, 0), (.08, .08, .7), .008)
    bx(m, 'wood2', (0, 1.5, 0), (1.86, 1.2, .03), .005)


@model()
def catalog(m):
    """Card catalogue."""
    for sx in (1, -1):
        for sz in (1, -1): bx(m, 'wood', (sx * .5, .3, sz * .2), (.05, .6, .05), .005)
    bx(m, 'oak', (0, 1.0, 0), (1.1, .84, .48), .01); R = random.Random(94)
    for i in range(6):
        for j in range(6):
            x, y = -.45 + i * .18, .67 + j * .132; out = .22 if (i, j) == (2, 3) else 0
            bx(m, 'wood2', (x, y, .245 + out / 2), (.165, .118, .02 + out), .004); m.box('paper', (x, y + .02, .257 + out), (.08, .035, .003), 0); m.box('brass', (x, y - .03, .262 + out), (.04, .012, .012), 0)
            if out:
                for q in range(10): m.box('paper', (x, y + .06, .27 + q * .02), (.13, .03, .004), 0)


@model()
def readtable(m):
    """Long reading table."""
    bx(m, 'wood', (0, .755, 0), (3.2, .05, 1.1), .01); bx(m, 'walnut', (0, .68, 0), (3.0, .1, .95), .005)
    for x in (-1.45, 0, 1.45):
        for z in (-.42, .42): bx(m, 'walnut', (x, .36, z), (.08, .72, .08), .008)
    bx(m, 'walnut', (0, .2, 0), (2.9, .05, .05), .005)


@model()
def readlamp(m):
    """Green-shaded reading lamp."""
    m.lathe('brass', [(0, 0), (.09, 0), (.08, .02), (.02, .04), (.012, .05), (.012, .36), (0, .36)], n=14)
    k = mark(m); m.lathe('green', [(.0, -.16), (.07, -.15), (.075, .15), (0, .16)], axis='x', n=14); moved(m, k, 0, .37, .06)
    m.box('warmlamp', (0, .305, .06), (.26, .01, .08), 0)


@model()
def globe(m):
    m.lathe('walnut', [(0, 0), (.25, 0), (.22, .05), (.05, .1), (.035, .7), (.08, .78), (0, .8)], n=14)
    m.ring('walnut', (0, 1.08, 0), .36, .025, n=28, k=4)
    for i in range(3):
        a = i / 3 * TAU; m.cyl('walnut', (0, .75, 0), (math.cos(a) * .35, 1.08, math.sin(a) * .35), .015, n=5)
    m.ball('book4', (0, 1.08, 0), .28, 20); m.ring('brass', (0, 1.08, 0), .31, .01, 'z', n=28, k=4)
    R = random.Random(5)
    for i in range(9):
        a, b = R.uniform(0, TAU), R.uniform(-.8, 1); d = Vector((math.cos(a) * math.cos(b), math.sin(b), math.sin(a) * math.cos(b)))
        m.ball(R.choice(['book3', 'clay', 'book1']), d * .2 + Vector((0, 1.08, 0)), R.uniform(.1, .14), 8)


@model()
def sunmodel(m):
    """Cutaway teaching model of the sun on a stand."""
    m.lathe('walnut', [(0, 0), (.16, 0), (.14, .03), (.03, .06), (.02, .2), (0, .2)], n=16)
    for r, c in ((.3, 'orange'), (.22, 'yellow'), (.15, 'amber'), (.08, 'lamp')):
        k = mark(m); ob = m.ball(c, (0, 0, 0), r, 20)
        import bmesh
        bm = bmesh.new(); bm.from_mesh(ob.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.x > .01 and v.co.z > .01], context='VERTS'); bm.to_mesh(ob.data); bm.free()
        e = (.3 - r) * .02
        m.extrude(c, [(0, -r)] + [(math.sin(t) * r, -math.cos(t) * r) for t in np.linspace(.2, math.pi - .2, 10)] + [(0, r)], .004, c=(0, 0, e), plane='xy', bevel=0)
        m.extrude(c, [(0, -r)] + [(math.sin(t) * r, -math.cos(t) * r) for t in np.linspace(.2, math.pi - .2, 10)] + [(0, r)], .004, c=(e, 0, 0), plane='zy', bevel=0)
        moved(m, k, 0, .48, 0)


@model()
def journals(m):
    """Sloped rack of periodicals."""
    R = random.Random(95)
    for s in (1, -1): m.extrude('wood', [(-.25, 0), (.25, 0), (.25, .5), (-.15, 1.7), (-.25, 1.7)], .04, c=(s * .6, 0, 0))
    for j in range(5):
        y, z = .55 + j * .24, .2 - j * .08; m.box('wood2', (0, y + .12, z - .05), (1.18, .34, .015), 0, rot=(-18, 0, 0)); m.box('wood', (0, y, z + .02), (1.18, .05, .06), 0)
        for i in range(5):
            if R.random() < .85: m.box(R.choice(BOOKS + ['red', 'blue']), (-.46 + i * .23, y + .14, z - .02), (.2, .27, .015), 0, rot=(-18, 0, R.uniform(-3, 3))); m.box('paper', (-.46 + i * .23, y + .21, z - .035), (.15, .04, .004), 0, rot=(-18, 0, 0))
    m.box('wood', (0, .25, -.23), (1.18, .5, .03), 0)


@model()
def openbook(m):
    m.box('book2', (0, .006, 0), (.36, .012, .25), 0)
    for s in (1, -1): m.loft('paper', [[(s * x, y + d, z) for x, y in ((.005, .015), (.06, .035), (.17, .025))] + [(s * .17, .012, z), (s * .005, .012, z)] for z, d in ((-.115, 0), (.115, 0))])


@model()
def abacus(m):
    for s in (1, -1): m.box('walnut', (0, .012, s * .07), (.32, .024, .015), 0); m.box('walnut', (s * .155, .012, 0), (.015, .024, .15), 0)
    m.box('walnut', (0, .012, -.025), (.3, .02, .008), 0); R = random.Random(3)
    for i in range(11):
        x = -.13 + i * .026
        for j in range(5): m.ball('wood', (x, .012, .055 - j * .013 - (.015 if j > 2 and R.random() < .5 else 0)), (.011, .009, .006), 6)
        m.ball('wood', (x, .012, -.05), (.011, .009, .006), 6)


@model()
def stove(m):
    """Pot-bellied coal stove with flue and kettle."""
    m.lathe('iron', [(0, .15), (.2, .15), (.26, .35), (.27, .55), (.2, .75), (.22, .78), (.22, .81), (0, .81)], n=16)
    for i in range(3):
        a = i / 3 * TAU; m.cyl('iron', (math.cos(a) * .15, .2, math.sin(a) * .15), (math.cos(a) * .24, 0, math.sin(a) * .24), .025, n=5)
    bx(m, 'iron', (0, .42, .26), (.18, .16, .05), .01); m.box('ember', (0, .42, .287), (.12, .02, .005), 0); m.box('ember', (0, .46, .287), (.12, .02, .005), 0)
    m.tube('dark', [(0, .8, -.1), (0, 2.2, -.1), (0, 2.5, -.2), (0, 2.6, -.5), (0, 2.6, -.9)], .065, 10)
    m.lathe('alloy2', [(0, .81), (.1, .81), (.12, .88), (.08, .96), (0, .97)], (.05, 0, .08), n=12); m.tube('alloy2', [(.15, .86, .08), (.22, .93, .08)], .015, 5)
    m.lathe('dark', [(0, 0), (.16, 0), (.2, .3), (.19, .3), (0, .05)], (.5, 0, .1), n=12)
    for i in range(6): m.rock('basalt', (.5 + math.cos(i) * .08, .28, .1 + math.sin(i * 2) * .08), (.06, .05, .06), i, 1)


@model()
def ladder(m):
    for s in (1, -1): m.box('wood2', (s * .22, 1.1, 0), (.04, 2.3, .07), 0, rot=(-14, 0, 0))
    for i in range(7): y = .25 + i * .3; xc(m, 'wood', -.22, y, -(y - 1.1) * .249, .018, .44, 6)


@model()
def microfilm(m):
    """Microfilm reader."""
    bx(m, 'paint', (0, .72, 0), (.8, .04, .6), .008)
    for sx in (1, -1):
        for sz in (1, -1): bx(m, 'dark', (sx * .36, .36, sz * .26), (.04, .72, .04), .004)
    m.extrude('paint', [(-.25, .74), (.2, .74), (.2, .9), (.1, .95), (.22, 1.4), (-.1, 1.5), (-.25, 1.3)], .56, bevel=.02, seg=1)
    m.box('cool', (0, 1.17, .165), (.44, .38, .01), 0, rot=(15, 0, 0))
    for i in range(9): m.box('grey', (-.03, 1.31 - i * .035, .208 - i * .0094), (.3 - (i % 3) * .06, .01, .004), 0, rot=(15, 0, 0))
    for s in (1, -1): xc(m, 'black', s * .3 - .01, .95, 0, .09, .02, 14)
