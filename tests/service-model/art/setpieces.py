"""Joinery and hero set pieces: the courtroom, the bunker, Washburn's study."""
from body import *
import props
from props import prop, A, B, legs4, GOLD, STEEL, IRON, BLACK, MAHOG, OAK

WALNUT, WALNUT2, WALNUT3 = '#3e2618', '#4e3020', '#2e1c12'


def merge(gs):
    v, f, n = [], [], 0
    for g in gs:
        v.append(g.v); f += [tuple(i + n for i in q) for q in g.f]; n += len(g.v)
    return Geo(np.vstack(v), f)


def quad(a, b, c, d): return Geo([a, b, c, d], [(0, 1, 2, 3)])


def fielded(w, h, d=.02, inset=.06):
    """A raised and fielded panel facing +z, its back at z=0."""
    def ring(i, z): return [(-w / 2 + i, -h / 2 + i, z), (w / 2 - i, -h / 2 + i, z), (w / 2 - i, h / 2 - i, z), (-w / 2 + i, h / 2 - i, z)]
    R = [ring(0, 0), ring(0, d * .3), ring(inset * .25, d * .3), ring(inset, d)]
    g = grid(R, True)
    return Geo(g.v, g.f + [(12, 13, 14, 15)])


def frame(w, h, t, d):
    """A mitred moulding around a w x h opening, facing +z."""
    def ring(i, z): return [(-w / 2 - i, -h / 2 - i, z), (w / 2 + i, -h / 2 - i, z), (w / 2 + i, h / 2 + i, z), (-w / 2 - i, h / 2 + i, z)]
    return grid([ring(t, 0), ring(t, d * .6), ring(t * .7, d), ring(t * .3, d * .8), ring(0, d * .4), ring(0, 0)], True)


def panelling(m, L, y0, y1, n, z=0.0, c=WALNUT, c2=WALNUT2, stile=.1, d=.03):
    """A run of framed panels along x, facing +z."""
    h = y1 - y0; bay = (L - stile) / n
    A(m, box(L, h, .04, (0, (y0 + y1) / 2, z - .02)), c, 'wood')
    g = [box(L, stile, d, (0, y0 + stile / 2, z + d / 2)), box(L, stile, d, (0, y1 - stile / 2, z + d / 2))]
    for i in range(n + 1): g.append(box(stile, h - 2 * stile, d, (-L / 2 + stile / 2 + i * bay, (y0 + y1) / 2, z + d / 2)))
    A(m, merge(g), c, 'wood')
    pw, ph = bay - stile, h - 2 * stile
    A(m, merge([fielded(pw - .02, ph - .02, d * .9, min(.08, pw * .2, ph * .2)).move(-L / 2 + stile / 2 + (i + .5) * bay, (y0 + y1) / 2, z) for i in range(n)]), c2, 'wood')


def cornice(m, L, y, z, c=WALNUT, k=.1):
    prof = [(0, 0), (k * .3, 0), (k * .3, k * .2), (k * .6, k * .45), (k * .7, k * .7), (k, k * .8), (k, k), (-.05, k)]
    g = grid([[(x, y + py, z + o) for o, py in prof] for x in (L / 2, -L / 2)], False)
    A(m, g, c, 'wood', two=True)


def baluster(h, r=.028, n=6):
    return lathe([(r * 1.1, 0), (r * 1.4, h * .3), (r * .6, h * .75), (r * 1.1, h)], n)


def balustrade(m, L, y0, h, z=0.0, c=WALNUT, gap=.2):
    n = max(2, int(L / gap))
    A(m, merge([baluster(h - .1).move(-L / 2 + (i + .5) * L / n, y0 + .05, z) for i in range(n)]), c, 'wood', sharp=60)
    B(m, L + .04, .06, .12, 0, y0 + h - .03, z, WALNUT2, 'wood', .015); B(m, L, .05, .1, 0, y0 + .025, z, c, 'wood', 0)


def turned(h, r, n=10):
    return lathe([(r, 0), (r, h * .1), (r * .7, h * .14), (r * 1.1, h * .3), (r * .6, h * .7), (r * .8, h * .8), (r * .6, h * .86), (r, h * .92), (r, h)], n)


def pilaster(m, x, y0, h, z, w=.16, c=WALNUT2):
    B(m, w * 1.3, h * .1, w * .7, x, y0 + h * .05, z, c, 'wood', .01)
    B(m, w, h * .8, w * .5, x, y0 + h * .5, z, c, 'wood', .008)
    A(m, merge([box(w * .12, h * .7, .01, (x + (i - 1) * w * .28, y0 + h * .5, z + w * .25)) for i in range(3)]), WALNUT3, 'wood')
    B(m, w * 1.2, h * .04, w * .65, x, y0 + h * .92, z, c, 'wood', .008); B(m, w * 1.45, h * .06, w * .8, x, y0 + h * .97, z, c, 'wood', .01)


def scales(m, c, s=1.0, col_=GOLD):
    """The scales of justice in relief, facing +z."""
    with m.at(c, sc=s):
        A(m, rod((0, -.3, 0), (0, .28, 0), .022, .016, 8), col_, 'metal'); A(m, ball(.04, 10, 6, c=(0, .31, 0)), col_, 'metal')
        A(m, prism([(-.14, -.34), (.14, -.34), (.05, -.27), (-.05, -.27)], .04, .008, 1), col_, 'metal')
        A(m, tube([(-.3, .17, 0), (-.15, .22, 0), (0, .2, 0), (.15, .22, 0), (.3, .17, 0)], .016, 6, sub=3), col_, 'metal')
        for sx in (-1, 1):
            for dx in (-.1, .1): A(m, rod((sx * .3, .17, 0), (sx * .3 + dx, -.1, 0), .006, n=4), col_, 'metal')
            A(m, lathe([(.01, -.16), (.08, -.14), (.12, -.1)], 14).scale(1, 1, .4).move(sx * .3, 0, 0), col_, 'metal', two=True)


def arch_pts(w, h, n=10):
    r = w / 2; return [(-r, 0), (r, 0)] + [(math.cos(math.pi * i / n) * r, h - r + math.sin(math.pi * i / n) * r) for i in range(n + 1)]


# ------------------------------------------------------------ the courtroom
@prop(.8, rays=16, lod=.4)
def judgebench(m):
    """The judge's pulpit: a bowed, panelled front on a stepped dais."""
    # dais
    for i, (w, d, z) in enumerate(((7.6, 4.2, -.7), (7.0, 3.8, -.85), (6.4, 3.4, -1.0))):
        B(m, w, .22, d, 0, .11 + i * .22, z, WALNUT3 if i % 2 else WALNUT, 'wood', .02)
    B(m, 1.6, .01, 3.4, 0, .665, -1.0, '#5a1a1a', 'cloth', 0)
    Y = .66
    # wings
    for sx in (-1, 1):
        with m.at((sx * 2.15, Y, -.1)):
            B(m, 1.9, 1.25, .7, 0, .625, -.35, WALNUT, 'wood', .01)
            panelling(m, 1.9, .12, 1.1, 2)
            B(m, 1.94, .12, .1, 0, .06, .02, WALNUT3, 'wood', .01)
            cornice(m, 1.95, 1.1, .02, WALNUT2, .12)
            B(m, 2.0, .05, .95, 0, 1.245, -.3, WALNUT2, 'wood', .015)
            pilaster(m, sx * .95, 0, 1.12, 0)
            A(m, lathe([(.08, 0), (.08, .04), (.03, .08), (.07, .16), (.01, .26)], 12).move(sx * .95, 1.27, -.05), GOLD, 'metal')
    # the central prominence, bowed outward
    R = 1.5; zc = -.75
    def arc(r, a): return V(math.sin(a) * r, 0, zc + math.cos(a) * r)
    A(m, lathe([(R, Y), (R, Y + 1.5)], 20, arc=(0, 180)).move(0, 0, zc), WALNUT, 'wood')
    A(m, lathe([(R + .08, Y), (R + .08, Y + .14), (R + .03, Y + .18), (R, Y + .18)], 24, arc=(0, 180)).move(0, 0, zc), WALNUT3, 'wood')
    A(m, lathe([(R, Y + 1.36), (R + .05, Y + 1.38), (R + .06, Y + 1.42), (R + .12, Y + 1.48), (R + .16, Y + 1.5), (R + .16, Y + 1.58), (R - .5, Y + 1.58), (R - .5, Y + 1.5)], 28, arc=(0, 180)).move(0, 0, zc), WALNUT2, 'wood', two=True)
    A(m, lathe([(R + .165, Y + 1.525), (R + .165, Y + 1.55)], 28, arc=(0, 180)).move(0, 0, zc), GOLD, 'metal')
    n = 7
    for i in range(n):
        a = math.radians(-72 + i * 24); p = arc(R - .02, a)
        with m.at((p[0], Y, p[2]), (0, math.degrees(a), 0)):
            if i == 3:
                A(m, prism(arch_pts(.9, 1.12), .06, .01, 1).move(0, .2, 0), '#5a1a1a', 'cloth')
                A(m, tube([(x, y + .2, .06) for x, y in arch_pts(.92, 1.14) + [(-.46, 0)]], .025, 6), GOLD, 'metal')
                scales(m, (0, .72, .1), 1.05)
            else:
                A(m, fielded(.4, .9, .04, .07).move(0, .77, .02), WALNUT2, 'wood')
                A(m, frame(.42, .92, .03, .05).move(0, .77, .02), WALNUT2, 'wood')
                A(m, cap((0, .77, .06), .07, (0, 0, 1), .03, 12), GOLD, 'metal')
        if i < n - 1 and i not in (2, 3):
            q = arc(R + .03, a + math.radians(12)); A(m, turned(1.18, .05).move(q[0], Y + .18, q[2]), WALNUT2, 'wood')
    for sx in (-1, 1):
        q = arc(R + .05, sx * math.radians(17)); A(m, turned(1.18, .06).move(q[0], Y + .18, q[2]), WALNUT2, 'wood')
        q = arc(R + .02, sx * 1.5); pilaster(m, q[0], Y, 1.4, q[2], .2)
        # returns
        B(m, .1, 1.5, 1.2, sx * (R - .05), Y + .75, zc - .6, WALNUT, 'wood', .01)
    # dentils
    A(m, merge([box(.05, .06, .05).rot(0, -85 + i * 5).move(arc(R + .03, math.radians(-85 + i * 5)) + V(0, Y + 1.33, 0)) for i in range(35)]), WALNUT2, 'wood')
    # things left on the bench
    with m.at((-.75, Y + 1.58, .25), (0, 30, 0)):
        A(m, cyl(.09, .03, 14), WALNUT3, 'wood'); A(m, rod((-.1, .06, .05), (.12, .06, -.02), .012, n=6), WALNUT3, 'wood'); A(m, hinge((.12, .07, -.02), .04, .13, (0, 0, 1), 10), WALNUT3, 'wood')
    for i in range(3): A(m, box(.3, .06, .4).rot(0, i * 12 - 20).move(.8, Y + 1.61 + i * .06, .2), ['#5a1e1e', '#1e3a2a', '#3a2a20'][i], 'leather')


@prop(.4, lod=.4)
def pew(m):
    """A gallery pew with shaped ends. Seats face +z."""
    L = 4.4
    end = [(-.3, 0), (-.12, 0), (-.08, .1), (.1, .1), (.14, 0), (.28, 0), (.28, .5), (.24, .62), (.1, .66), (-.05, .7), (-.14, .85), (-.18, 1.02), (-.26, 1.1), (-.34, 1.04), (-.32, .6)]
    for x in (-L / 2, L / 2, 0):
        A(m, prism(end, .07, .012, 1).rot(0, -90).move(x, 0, 0), WALNUT, 'wood')
        if x: A(m, cap((x + math.copysign(.035, x), .3, 0), .11, (math.copysign(1, x), 0, 0), .02, 12), WALNUT2, 'wood')
    B(m, L, .05, .46, 0, .45, .02, WALNUT2, 'wood', .012)
    B(m, L, .08, .03, 0, .39, .2, WALNUT, 'wood', 0)
    with m.at((0, .45, -.2), (-10, 0, 0)):
        B(m, L, .55, .04, 0, .3, 0, WALNUT, 'wood', 0)
        B(m, L, .06, .08, 0, .6, 0, WALNUT2, 'wood', .015)
        A(m, merge([fielded(.6, .34, .015, .05).move(-1.8 + i * .72, .3, .02) for i in range(6)]), WALNUT2, 'wood')
        A(m, merge([fielded(.6, .34, .015, .05).rot(0, 180).move(-1.8 + i * .72, .3, -.02) for i in range(6)]), WALNUT2, 'wood')
        B(m, L - .1, .03, .12, 0, .25, -.08, WALNUT, 'wood', 0)


@prop(.5, lod=.4)
def dock(m):
    """The defendant's enclosure."""
    W, D, Y = 2.4, 1.8, .36
    B(m, W, Y, D, 0, Y / 2, 0, WALNUT3, 'wood', .015); B(m, 1.0, Y / 2, .3, 0, Y / 4, -D / 2 - .15, WALNUT3, 'wood', .01)
    with m.at((0, Y, D / 2 - .05)):
        panelling(m, W, 0, .7, 3); balustrade(m, W - .1, .7, .4, -.02)
    for sx in (-1, 1):
        with m.at((sx * (W / 2 - .05), Y, 0), (0, 90 * sx, 0)):
            panelling(m, D, 0, .7, 2); balustrade(m, D - .1, .7, .4, -.02)
        with m.at((sx * .85, Y, -D / 2 + .05), (0, 180, 0)):
            panelling(m, .7, 0, .7, 1); balustrade(m, .6, .7, .4, -.02)
        for sz in (-1, 1):
            B(m, .14, 1.18, .14, sx * (W / 2 - .05), Y + .59, sz * (D / 2 - .05), WALNUT2, 'wood', .015)
            A(m, lathe([(.07, 0), (.04, .05), (.07, .12), (.01, .2)], 10).move(sx * (W / 2 - .05), Y + 1.18, sz * (D / 2 - .05)), WALNUT2, 'wood')
    B(m, 1.8, .05, .35, 0, Y + .45, -.4, WALNUT2, 'wood', .01)


@prop(.4, lod=.4)
def counsel(m):
    """A counsel's table with a modesty panel, ledgers and two chairs. Faces +z."""
    B(m, 2.6, .06, 1.0, 0, .77, 0, WALNUT2, 'wood', .015); B(m, 2.2, .005, .7, 0, .802, 0, '#2c4a34', 'leather', 0)
    with m.at((0, 0, .44)): panelling(m, 2.4, .12, .74, 3, stile=.08)
    for sx in (-1, 1):
        with m.at((sx * 1.2, 0, 0), (0, 90 * sx, 0)): panelling(m, .88, .12, .74, 1, stile=.08)
        for sz in (-1, 1): B(m, .1, .74, .1, sx * 1.2, .37, sz * .42, WALNUT, 'wood', .01)
    R = random.Random(4)
    for i in range(5): A(m, box(.26, .05, .34).rot(0, R.uniform(-15, 15)).move(-.8, .83 + i * .05, .1), R.choice(['#5a1e1e', '#1e3a2a', '#3a2a20', '#2a2e4a']), 'leather')
    for i in range(4): A(m, box(.21, .004, .3).rot(0, R.uniform(-30, 30)).move(.2 + i * .18, .808 + i * .004, R.uniform(-.15, .15)), '#cfc8b4', 'cloth')
    # banker's lamp
    A(m, lathe([(.08, .8), (.08, .82), (.015, .85), (.015, 1.15)], 10).move(.95, 0, .25), GOLD, 'metal')
    A(m, along_x([(-.14, .05, .07), (.14, .05, .07)], (.95, 1.16, .2), n=10), '#1e5a3a', 'plastic')
    for x in (-.6, .6):
        with m.at((x, 0, -.85), (0, R.uniform(-12, 12), 0)):
            B(m, .46, .06, .44, 0, .46, 0, '#4a1c1c', 'leather', .015); legs4(m, .4, .38, .44, .022, WALNUT, 'wood', False)
            for sx in (-1, 1): B(m, .04, .55, .04, sx * .2, .75, -.2, WALNUT, 'wood', 0)
            B(m, .44, .1, .04, 0, .98, -.2, WALNUT, 'wood', .01); B(m, .3, .3, .03, 0, .75, -.2, '#4a1c1c', 'leather', .01)


@prop(.4, lod=.4)
def bar(m):
    """Four metres of the rail dividing the well of the court from the gallery."""
    panelling(m, 4, 0, .55, 5, .04, stile=.08); B(m, 4, .55, .08, 0, .275, 0, WALNUT, 'wood', 0)
    balustrade(m, 3.8, .55, .45)
    for sx in (-1, 1):
        B(m, .16, 1.08, .16, sx * 1.95, .54, 0, WALNUT2, 'wood', .015)
        A(m, lathe([(.07, 0), (.04, .05), (.08, .13), (.01, .22)], 10).move(sx * 1.95, 1.08, 0), WALNUT2, 'wood')


def slotted(w, h, t, nx, ny, hole=.6):
    """A plate in xy pierced by a grid of slots."""
    g = []; cw, ch = w / nx, h / ny; bw, bh = cw * (1 - hole), ch * (1 - hole)
    for j in range(ny + 1): g.append(box(w + bw, bh, t, (0, -h / 2 + j * ch, 0)))
    for i in range(nx + 1): g.append(box(bw, h, t * .98, (-w / 2 + i * cw, 0, 0)))
    return merge(g)


@prop(.3, lod=.5)
def exhibit(m):
    """Exhibit A: a seat designed so that nobody can rest on it."""
    for sx in (-1, 1):
        x = sx * .36
        B(m, .22, .03, .5, x, .015, 0, '#7a7c7e', 'satin', .01)
        for dz in (-.19, .19): A(m, cap((x, .03, dz), .025, (0, 1, 0), .004, 8), '#6a3a20', 'rust')
        A(m, slotted(.36, .7, .05, 2, 5, .62).rot(0, 90).move(x, .38, 0).warp(lambda p: V(p[0], min(p[1], .8 - p[2] * .75), p[2])), '#7a7c7e', 'satin')
    with m.at((0, .82, 0), (0, 0, 8)):
        A(m, slotted(1.0, .5, .05, 8, 3, .55).rot(90 + 37), '#c98a84', 'satin', .8)
        A(m, rod((-.53, 0, 0), (.53, 0, 0), .035, n=8).move(0, -.16, .21), '#c98a84', 'satin'); A(m, rod((-.53, 0, 0), (.53, 0, 0), .035, n=8).move(0, .16, -.21), '#c98a84', 'satin')


@prop(.4, lod=.5)
def slider(m):
    """The slider of justice, made physical."""
    A(m, lathe([(.45, 0), (.45, .06), (.3, .12), (.16, .3), (.12, .8), (.25, .95)], 20), '#4a4c50', 'metal')
    A(m, torus(.3, .015, 24, 5).move(0, .13, 0), GOLD, 'metal')
    with m.at((0, 1.02, 0), (28, 0, 0)):
        B(m, 1.8, .1, .5, 0, 0, 0, '#2a2c30', 'metal', .03); B(m, 1.84, .03, .54, 0, -.03, 0, GOLD, 'metal', .01)
        B(m, 1.5, .02, .05, 0, .05, .05, '#080808', 'rubber', 0)
        for i in range(21):
            t = i / 20; c = col('#40c070') * (1 - t) + col('#e04030') * t
            B(m, .03, .02, .14 if i % 5 == 0 else .08, -.75 + i * .075, .055, -.1, c, 'glow', 0, .5)
        B(m, .1, .12, .2, .25, .1, .05, '#d8d0c0', 'chrome', .02); B(m, .02, .125, .21, .25, .1, .05, '#ffd080', 'glow', 0, .8)


@prop(.3, lod=.5)
def remains(m):
    """What is left of the usher, in a drab grey suit."""
    S, Bn = '#5c5c5a', '#a89c84'
    A(m, mod(along_z([(-.1, .17, .08), (.1, .16, .09), (.4, .2, .1), (.52, .16, .07), (.56, .06, .04)], (0, .09, 0), n=12, e=3, sub=1), ('disp', .03, .15)), S, 'cloth', 1)
    A(m, prism([(-.07, .5), (.07, .5), (0, .28)], .02).rot(90).move(0, .185, 0), '#a8a498', 'cloth')
    A(m, ball(1, 12, 8, (.075, .09, .1), (.02, .1, .7)), Bn, 'stone')
    for sx in (-1, 1): A(m, ball(.02, 6, 4, c=(.02 + sx * .03, .18, .72)), '#2a241c', 'rubber')
    for sx, k in ((-1, .1), (1, -.05)):
        A(m, tube([(sx * .1, .08, -.05), (sx * (.14 + k), .08, -.5), (sx * (.16 + k), .06, -.95)], .075, 8, .055, sub=2), S, 'cloth', 1)
        A(m, rbox(.1, .2, .12, .04, (sx * (.16 + k), .12, -1.02), 2), '#1e1a18', 'leather')
    A(m, tube([(.2, .1, .45), (.4, .06, .25), (.45, .05, -.05)], .05, 8, .04, sub=2), S, 'cloth', 1); A(m, ball(.04, 6, 4, (1, .5, 1.4), (.46, .04, -.12)), Bn, 'stone')
    A(m, tube([(-.2, .1, .45), (-.3, .08, .2), (-.08, .19, .15)], .05, 8, .04, sub=2), S, 'cloth', 1); A(m, ball(.04, 6, 4, (1.4, .5, 1), (-.02, .2, .14)), Bn, 'stone')


@prop(.8, False, lod=.4)
def reredos(m):
    """The carved surround through which God's machinery enters the court. Back at z=0."""
    W = 11
    for sx in (-1, 1):
        with m.at((sx * 4.4, 0, .3)):
            B(m, 2.2, 9, .6, 0, 4.5, -.3, WALNUT3, 'wood', 0)
            for j in range(4): panelling(m, 1.8, .4 + j * 2.1, 2.5 + j * 2.1, 1, stile=.14, d=.06)
            pilaster(m, sx * 1.1, 0, 9, 0, .4); pilaster(m, -sx * 1.1, 0, 9, 0, .4)
            A(m, cap((0, 7.7, .08), .4, (0, 0, 1), .08, 20), GOLD, 'metal')
    B(m, 12, .8, .8, 0, 9.4, .1, WALNUT, 'wood', .03); cornice(m, 12.2, 9.8, .45, WALNUT2, .4)
    A(m, prism([(-4.5, 0), (4.5, 0), (0, 1.8)], .5, .04, 1).move(0, 10.2, .2), WALNUT, 'wood')
    A(m, cap((0, 10.85, .45), .5, (0, 0, 1), .08, 24), GOLD, 'metal')
    for i in range(16):
        a = i / 16 * 6.283; A(m, prism([(-.04, 0), (.04, 0), (0, .5 if i % 2 else .3)], .03).rot(0, 0, math.degrees(a) - 90).move(math.cos(a) * .55, 10.85 + math.sin(a) * .55, .5), GOLD, 'metal')
    # the socket the armature comes out of
    A(m, torus(1.6, .18, 32, 8).rot(90).move(0, 5.2, .2), '#55585c', 'metal')
    A(m, torus(1.3, .06, 32, 6).rot(90).move(0, 5.2, .3), '#ffc870', 'glow', .5)
    A(m, cap((0, 5.2, .1), 1.5, (0, 0, 1), .05, 32), '#141416', 'metal')
    for i in range(12):
        a = i / 12 * 6.283; A(m, cap((math.cos(a) * 1.6, 5.2 + math.sin(a) * 1.6, .37), .07, (0, 0, 1), .05, 6), STEEL, 'metal')
    R = random.Random(7)
    for i in range(14):  # ducts fanning out over the wall
        a = R.uniform(-.3, 3.4); d = V(math.cos(a), math.sin(a), 0); p0 = V(0, 5.2, .15) + d * 1.7
        p1 = p0 + d * R.uniform(.8, 1.6) + V(0, 0, .3); p2 = V(np.clip(p1[0] + d[0] * 2, -3.2, 3.2), np.clip(p1[1] + d[1] * 3 - 1, .2, 8.9), .2)
        A(m, tube([p0, p1, p2], R.uniform(.05, .13), 7, sub=4), R.choice(['#1e1e20', '#4a4c50', '#5a3a2a', '#6a5a3a']), R.choice(['rubber', 'metal']))


# ------------------------------------------------------------ the bunker
def _closet(m, shut):
    """A linen press."""
    C, C2 = '#4e3626', '#5e4230'; W, H, D = 1.8, 2.4, .8
    B(m, W, H, .05, 0, H / 2, -D / 2, '#3a2a1e', 'wood', 0)
    for sx in (-1, 1): B(m, .06, H, D, sx * W / 2, H / 2, 0, C, 'wood', .01)
    B(m, W + .16, .12, D + .1, 0, H + .04, .03, C2, 'wood', .02); B(m, W, .06, D, 0, .03, 0, C, 'wood', 0)
    if not shut:
        B(m, .04, H, D - .05, .3, H / 2, 0, C, 'wood', 0)
        R = random.Random(2)
        for j in range(5):
            y = .3 + j * .42; B(m, .58, .03, D - .08, .6, y, 0, C, 'wood', 0)
            for k in range(R.randint(2, 4)): A(m, rbox(.46, .08, .5, .03, (.6 + R.uniform(-.02, .02), y + .06 + k * .085, .05), 1), R.choice(['#d8d4ca', '#c8c4b8', '#bcc0c4', '#ccc0ac']), 'cloth')
        B(m, 1.14, .03, D - .08, -.3, 2.0, 0, C, 'wood', 0)
        for k in range(2): A(m, rbox(.45, .1, .5, .04, (-.55 + k * .5, 2.07, .05), 1), '#d8d4ca', 'cloth')
    for sx in (-1, 1):
        with m.at((sx * W / 2, 0, D / 2), (0, 0 if shut else sx * 125, 0)):
            cx = -sx * W / 4
            B(m, W / 2 - .01, H - .1, .04, cx, H / 2, 0, C, 'wood', .008)
            for y, h in ((.65, .9), (1.7, .9)):
                A(m, fielded(.6, h, .02).move(cx, y, .02), C2, 'wood'); A(m, fielded(.6, h, .02).rot(0, 180).move(cx, y, -.02), C2, 'wood')
            A(m, ball(.025, 8, 6, c=(-sx * (W / 2 - .1), 1.15, .05)), GOLD, 'metal')


@prop(.4, lod=.4)
def closet(m): _closet(m, False)
@prop(.4, lod=.4)
def closetshut(m): _closet(m, True)


@prop(.5)
def bunkerdoor(m):
    A(m, hinge((0, 1.8, 0), 1.8, .5, (0, 0, 1), 32), '#6a6e70', 'metal', .8)
    A(m, torus(1.85, .15, 32, 8).rot(90).move(0, 1.8, .1), '#44484c', 'metal')
    A(m, torus(1.2, .04, 28, 5).rot(90).move(0, 1.8, .26), '#55595c', 'metal')
    A(m, torus(.6, .05, 24, 6).rot(90).move(0, 1.8, .45), '#c8a020', 'paint')
    for i in range(6):
        a = i * 1.047; d = V(math.cos(a), math.sin(a), 0); c = V(0, 1.8, .45)
        A(m, rod(c, c + d * .6, .04, n=6), '#c8a020', 'paint'); A(m, rod(V(0, 1.8, .3) + d * 1.2, V(0, 1.8, .3) + d * 1.75, .08, n=6), STEEL, 'metal')
    A(m, hinge((0, 1.8, .35), .2, .3, (0, 0, 1)), STEEL, 'metal')
    for y in (1.0, 2.6): B(m, .5, .25, .3, -1.9, y, .2, '#44484c', 'metal', .02)


# ------------------------------------------------------------ furniture
@prop(.4, lod=.4)
def bigdesk(m):
    """An executive desk. Its owner sits at -z; visitors face +z."""
    W, D = 2.4, 1.1
    B(m, W, .06, D, 0, .76, 0, MAHOG, 'wood', .02); B(m, W - .06, .03, D - .06, 0, .72, 0, WALNUT3, 'wood', .01)
    B(m, W - .3, .006, D - .25, 0, .792, 0, '#2a4a32', 'leather', 0); B(m, W - .26, .004, D - .21, 0, .791, 0, GOLD, 'metal', 0)
    with m.at((0, 0, D / 2 - .08)): panelling(m, W - .16, .1, .71, 3, c=MAHOG, c2='#5a2c1c', stile=.07)
    for sx in (-1, 1):
        x = sx * (W / 2 - .38)
        B(m, .6, .64, D - .16, x, .4, 0, MAHOG, 'wood', .01); B(m, .64, .1, D - .12, x, .05, 0, WALNUT3, 'wood', .01)
        with m.at((sx * (W / 2 - .08), 0, 0), (0, 90 * sx, 0)): panelling(m, D - .2, .1, .71, 1, c=MAHOG, c2='#5a2c1c', stile=.07)
        for y in (.22, .42, .61):
            B(m, .52, .17, .02, x, y, -D / 2 + .07, '#5a2c1c', 'wood', .005); B(m, .12, .015, .02, x, y, -D / 2 + .05, GOLD, 'metal', 0)
        B(m, .08, .64, .08, sx * (W / 2 - .08), .4, D / 2 - .08, '#5a2c1c', 'wood', .01)


@prop(.3, lod=.4)
def execchair(m):
    C = '#4a1e1a'
    A(m, rbox(.62, .14, .58, .06, (0, .42, 0), 2), C, 'leather')
    A(m, rbox(.62, .95, .16, .07, (0, .95, -.3), 2).rot(-8, about=(0, .45, -.3)), C, 'leather')
    for i in range(3):
        for j in range(4): A(m, ball(.012, 6, 4, c=((i - 1) * .17 + (j % 2) * .05, .7 + j * .17, -.215 - j * .024)), '#2a100e', 'leather')
    for sx in (-1, 1): A(m, rbox(.1, .08, .5, .035, (sx * .35, .66, -.02), 2), C, 'leather'); B(m, .05, .22, .06, sx * .35, .52, .15, MAHOG, 'wood', .01)
    A(m, cyl(.04, .3, 8, y0=.1), GOLD, 'metal')
    for i in range(5): a = i * 1.2566; A(m, rod((0, .12, 0), (math.cos(a) * .33, .04, math.sin(a) * .33), .025, .018, 6), MAHOG, 'wood')


@prop(.3, lod=.4)
def parkbench(m):
    """A slatted bench on cast-iron ends. Faces +z."""
    for i in range(4): B(m, 1.8, .035, .09, 0, .45, -.15 + i * .105, '#7a5a3a', 'wood', .008)
    for i in range(3): A(m, box(1.8, .09, .03, (0, .62 + i * .13, -.22 - i * .03), .008, 1).rot(-12, about=(0, .62 + i * .13, -.22 - i * .03)), '#7a5a3a', 'wood')
    for x in (-.8, .8):
        A(m, tube([(x, 0, .25), (x, .25, .2), (x, .43, .22), (x, .43, -.18), (x, .6, -.25), (x, .95, -.33)], .025, 6, sub=2), '#1e2420', 'metal')
        A(m, tube([(x, .43, -.15), (x, .2, -.2), (x, 0, -.28)], .025, 6, sub=2), '#1e2420', 'metal')
        A(m, tube([(x, .68, -.26), (x, .68, .15), (x, .6, .25), (x, .45, .2)], .022, 6, sub=2), '#1e2420', 'metal')


@prop(.3, lod=.4)
def cafetable(m):
    A(m, cyl(.45, .03, 24, b=.01, y0=.72), '#d8d2c6', 'stone'); A(m, torus(.45, .012, 24, 4).move(0, .735, 0), GOLD, 'metal')
    A(m, lathe([(.25, 0), (.25, .02), (.05, .08), (.03, .4), (.05, .72)], 12), '#1e2420', 'metal')


@prop(.3, lod=.4)
def lowtable(m):
    B(m, 1.2, .05, .65, 0, .42, 0, MAHOG, 'wood', .015); B(m, 1.05, .03, .5, 0, .15, 0, MAHOG, 'wood', 0)
    legs4(m, 1.05, .5, .4, .03)
    A(m, box(.3, .04, .22).rot(0, 12).move(-.25, .465, 0), '#2a2e4a', 'leather'); A(m, box(.26, .04, .2).rot(0, -8).move(-.25, .505, 0), '#6a1e1e', 'leather')
    A(m, lathe([(.05, .445), (.14, .5), (.15, .52), (.01, .46)], 16).move(.28, 0, .02), '#d0d4d8', 'chrome')


@prop(.3, lod=.4)
def sideboard(m):
    B(m, 1.9, .7, .5, 0, .5, 0, MAHOG, 'wood', .01); B(m, 2.0, .05, .56, 0, .875, 0, '#5a2c1c', 'wood', .015)
    with m.at((0, 0, .25)): panelling(m, 1.86, .18, .82, 4, c=MAHOG, c2='#5a2c1c', stile=.06, d=.02)
    for i in range(4): A(m, ball(.018, 6, 4, c=(-.68 + i * .45 + (.15 if i % 2 == 0 else -.15), .55, .29)), GOLD, 'metal')
    legs4(m, 1.8, .4, .16, .04)
    for x in (-.7, .7):
        A(m, lathe([(.06, .9), (.06, .92), (.015, .96), (.015, 1.15), (.03, 1.17)], 10).move(x, 0, 0), '#d0d4d8', 'chrome'); A(m, cyl(.012, .18, 6, y0=1.17).move(x, 0, 0), '#f0ece0', 'satin')
    A(m, lathe([(.08, .9), (.1, .92), (.03, .98), (.2, 1.05), (.22, 1.12), (.01, 1.04)], 18), '#d0d4d8', 'chrome', two=True)


@prop(.3, lod=.4)
def floorlamp(m):
    A(m, lathe([(.16, 0), (.16, .03), (.03, .08), (.015, .2), (.015, 1.4)], 12), GOLD, 'metal')
    A(m, lathe([(.24, 1.3), (.15, 1.62)], 20), '#ffd49a', 'glow', .5, two=True)
    A(m, torus(.24, .008, 20, 4).move(0, 1.3, 0), GOLD, 'metal'); A(m, torus(.15, .008, 20, 4).move(0, 1.62, 0), GOLD, 'metal')


@prop(.3, lod=.4)
def chesterfield(m):
    """A buttoned leather sofa."""
    C = '#5a2a1e'
    A(m, rbox(2.1, .3, .9, .06, (0, .27, 0), 2), C, 'leather')
    A(m, rbox(2.1, .5, .24, .1, (0, .62, -.34), 2), C, 'leather')
    A(m, along_x([(-1.08, .08, .1), (-1.05, .11, .13), (1.05, .11, .13), (1.08, .08, .1)], (0, .84, -.34), n=10), C, 'leather')
    for i in (-1, 0, 1): A(m, rbox(.56, .14, .62, .06, (i * .57, .47, .1), 2), '#62301f', 'leather')
    for sx in (-1, 1):
        A(m, rbox(.22, .5, .9, .06, (sx * .97, .5, 0), 2), C, 'leather')
        A(m, along_z([(-.45, .1, .1), (.42, .13, .12), (.46, .1, .1)], (sx * 1.0, .76, 0), n=10), C, 'leather')
        for sz in (-1, 1): A(m, ball(.05, 8, 4, c=(sx * .95, .06, sz * .36)), MAHOG, 'wood')
    A(m, merge([ball(.014, 5, 3, c=(-.75 + i * .15 + (j % 2) * .07, .62 + j * .12, -.218)) for i in range(11) for j in range(2)]), '#3a1a12', 'leather')


@prop(.3, lod=.4)
def wingchair(m):
    C = '#3e4a3a'
    A(m, rbox(.8, .28, .8, .06, (0, .3, 0), 2), C, 'cloth'); A(m, rbox(.56, .13, .62, .05, (0, .49, .07), 2), '#46543f', 'cloth')
    A(m, rbox(.8, .85, .2, .08, (0, .82, -.32), 2).rot(-8, about=(0, .4, -.32)), C, 'cloth')
    for sx in (-1, 1):
        A(m, rbox(.16, .3, .78, .07, (sx * .36, .55, 0), 2), C, 'cloth')
        A(m, rbox(.1, .5, .35, .05, (sx * .37, .92, -.2), 2), C, 'cloth')
    legs4(m, .66, .64, .17, .03)


@prop(.3, lod=.4)
def tallplant(m):
    A(m, lathe([(.16, 0), (.24, .4), (.26, .42), (.26, .48), (.22, .48), (.01, .44)], 16), '#8a5a40', 'stone')
    R = random.Random(3)
    for i in range(7):
        a = i * 2.4; h = R.uniform(1.0, 1.7); d = V(math.cos(a), 0, math.sin(a)); top = d * R.uniform(.1, .35) + V(0, h, 0)
        A(m, tube([V(0, .44, 0), d * .08 + V(0, h * .6, 0), top], .012, 4, .006, sub=2), '#4a3a2a', 'wood')
        for k in range(7):
            t = .55 + k * .07; p = d * .08 * (1 - t) + top * t; b = a + k * 2.1; e = V(math.cos(b), R.uniform(-.3, .4), math.sin(b)); s = unit(np.cross(e, V(0, 1, 0)))
            L = .24; A(m, grid([[p, p, p], [p + e * L * .4 - s * .08, p + e * L * .4 + V(0, .02, 0), p + e * L * .4 + s * .08], [p + e * L - V(0, .06, 0)] * 3], False), R.choice(['#3e6a2e', '#4a7a34', '#355e2a']), 'satin', two=True)


@prop(.3, lod=.4)
def island(m):
    """A kitchen island with a butcher's block top."""
    B(m, 3.2, .82, 1.0, 0, .45, 0, '#5a6a60', 'paint', .01); B(m, 3.1, .1, .9, 0, .05, 0, '#2a2e2c', 'paint', 0)
    B(m, 3.4, .07, 1.2, 0, .895, 0, '#9a7448', 'wood', .012)
    for r in (0, 180):
        with m.at((0, 0, .5 if r == 0 else -.5), (0, r, 0)): panelling(m, 3.1, .12, .84, 5, c='#5a6a60', c2='#647468', stile=.07, d=.02)
    for i in range(5): A(m, ball(.018, 6, 4, c=(-1.22 + i * .61, .72, .55)), GOLD, 'metal')
    B(m, .5, .03, .35, -.6, .945, .1, '#b08a58', 'wood', .005)
    A(m, lathe([(.08, .93), (.18, 1.02), (.19, 1.05), (.01, .95)], 16).move(.7, 0, -.1), '#e8e4dc', 'plastic')
    for i in range(4): A(m, ball(.05, 8, 6, c=(.7 + math.cos(i * 1.6) * .07, 1.02, -.1 + math.sin(i * 1.6) * .07)), ['#a02a20', '#c8a030', '#6a8a30', '#a02a20'][i], 'satin')
    A(m, lathe([(.14, .93), (.15, 1.12), (.14, 1.12), (.13, .95)], 16).move(-1.2, 0, -.2), '#c87a50', 'metal', two=True)


@prop(.3, lod=.4)
def fridge(m):
    B(m, 1.2, 2.1, .8, 0, 1.05, 0, '#a8acb0', 'metal', .03)
    for sx in (-1, 1): B(m, .58, 1.9, .05, sx * .3, 1.1, .42, '#b8bcc0', 'metal', .015); A(m, rod((sx * .08, .8, .5), (sx * .08, 1.5, .5), .015, n=6), '#d0d4d8', 'chrome')
    B(m, 1.1, .1, .02, 0, .08, .4, '#222222', 'metal', 0)


@prop(.3, lod=.4)
def trophy(m):
    """A cabinet of modest trophies."""
    B(m, 1.4, .8, .45, 0, .4, 0, MAHOG, 'wood', .01)
    with m.at((0, 0, .225)): panelling(m, 1.36, .08, .76, 2, c=MAHOG, c2='#5a2c1c', stile=.06, d=.02)
    B(m, 1.4, 1.3, .04, 0, 1.45, -.2, '#2a3a2e', 'cloth', 0)
    for sx in (-1, 1): B(m, .05, 1.3, .45, sx * .68, 1.45, 0, MAHOG, 'wood', 0)
    B(m, 1.5, .1, .5, 0, 2.15, 0, MAHOG, 'wood', .02); B(m, 1.32, .03, .4, 0, 1.45, 0, MAHOG, 'wood', 0)
    R = random.Random(5)
    for j, y in enumerate((.8, 1.465)):
        for i in range(4):
            x = -.48 + i * .32; s = R.uniform(.8, 1.3); c = R.choice([GOLD, '#c0c4c8', '#a8703a'])
            with m.at((x, y, 0), sc=s):
                B(m, .12, .06, .12, 0, .03, 0, BLACK, 'satin', .005)
                A(m, lathe([(.04, .06), (.012, .1), (.012, .16), (.07, .22), (.08, .32), (.07, .32), (.01, .22)], 12), c, 'metal')
                for sx in (-1, 1): A(m, torus(.035, .007, 8, 4, 180).rot(90).rot(0, 0, -90 * sx).move(sx * .075, .26, 0), c, 'metal')


@prop(.3, lod=.4)
def throne(m):
    """A high-backed library chair."""
    B(m, 1.0, .4, .8, 0, .25, 0, WALNUT, 'wood', .02); A(m, rbox(.8, .12, .66, .05, (0, .5, .04), 2), '#5a1a1a', 'cloth')
    A(m, prism(arch_pts(1.0, 2.6), .12, .02, 1).move(0, 0, -.4), WALNUT, 'wood')
    A(m, prism(arch_pts(.7, 1.7), .05, .02, 1).move(0, .6, -.32), '#5a1a1a', 'cloth')
    for sx in (-1, 1):
        B(m, .12, .35, .8, sx * .46, .62, 0, WALNUT2, 'wood', .02); A(m, turned(2.2, .07).move(sx * .52, 0, -.4), WALNUT2, 'wood')
        A(m, lathe([(.06, 2.2), (.08, 2.3), (.01, 2.6)], 8).move(sx * .52, 0, -.4), GOLD, 'metal')
    A(m, lathe([(.08, 2.58), (.1, 2.7), (.01, 3.0)], 8).move(0, 0, -.4), GOLD, 'metal')


@prop(.3, lod=.4)
def sarcophagus(m):
    S = '#7e786e'
    B(m, 1.1, .12, 2.3, 0, .06, 0, S, 'stone', .02); B(m, .95, .6, 2.15, 0, .42, 0, S, 'stone', .02); B(m, 1.1, .14, 2.3, 0, .79, 0, '#8e887c', 'stone', .03)
    for sx in (-1, 1):
        with m.at((sx * .475, 0, 0), (0, 90 * sx, 0)):
            A(m, merge([prism(arch_pts(.36, .42, 6), .03).move(-.72 + i * .48, .2, 0) for i in range(4)]), '#6a645a', 'stone')
    B(m, .5, .02, .3, 0, .87, .5, GOLD, 'metal', 0)


@prop(.2, lod=.5)
def skull(m):
    Bn = '#b8ac90'
    A(m, ball(1, 12, 8, (.075, .08, .095), (0, .12, -.01)), Bn, 'stone'); A(m, rbox(.1, .07, .08, .025, (0, .07, .05), 1), Bn, 'stone')
    A(m, rbox(.08, .025, .07, .01, (0, .015, .05), 1), '#a89c80', 'stone')
    for sx in (-1, 1): A(m, ball(.02, 6, 4, (1, 1, .6), (sx * .03, .105, .078)), '#1a1612', 'rubber')
    A(m, ball(.01, 6, 4, (1, 1.4, .6), (0, .075, .09)), '#1a1612', 'rubber')
    for i in range(3): A(m, rod((-.4, .03 + i * .02, -.05 + i * .05), (-.12, .04, .0 + i * .04), .018, n=6), '#a89c80', 'stone'); A(m, rod((.14, .03, -.08 + i * .07), (.42, .03 + i * .01, -.02 + i * .05), .018, n=6), '#a89c80', 'stone')


@prop(.1, False)
def paperstack(m):
    R = random.Random(5); y = 0
    for i in range(14):
        h = R.uniform(.008, .03); A(m, box(.21, h, .29).rot(0, R.uniform(-8, 8)).move(R.uniform(-.01, .01), y + h / 2, R.uniform(-.01, .01)), R.choice(['#d8d4c4', '#c8bc98', '#b8a070', '#d0d0c8', '#8a6a48']), 'cloth'); y += h


@prop(.6, lod=.4)
def tent(m):
    """A patched canvas ridge tent."""
    R = random.Random(1); G = []
    for i in range(11):
        z = -1.5 + i * .3; sag = .14 * math.sin(i / 10 * math.pi); row = []
        for j in range(13):
            u = j / 6 - 1; x = u * 1.35; y = (1.85 - sag) * (1 - abs(u)) ** 1.25 + .03 * math.sin(i * 1.7 + j * 2.3) * abs(u)
            row.append((x, max(0, y), z))
        G.append(row)
    A(m, grid(G, False), '#c8c8c8', 'tint', 1, two=True, sharp=80)
    A(m, Geo([(-1.35, 0, -1.5), (1.35, 0, -1.5), (0, 1.85, -1.5)], [(0, 1, 2)]), '#3a342c', 'cloth', 1, two=True)
    for sx in (-1, 1): A(m, Geo([(sx * 1.35, 0, 1.5), (sx * .5, 0, 1.6), (0, 1.85, 1.5)], [(0, 1, 2)]), '#c8c8c8', 'tint', 1, two=True)
    for k in range(4):
        i, j = R.randint(1, 8), R.choice([2, 3, 8, 9]); q = [V(G[i][j]), V(G[i + 1][j]), V(G[i + 1][j + 1]), V(G[i][j + 1])]
        A(m, quad(*[p + V(0, .02, 0) for p in q]), R.choice(['#6a4a3a', '#4a5a5a', '#8a7a5a']), 'cloth', 1, two=True)
    for z in (-1.5, 1.5):
        A(m, rod((0, 0, z), (0, 2.05, z), .03, n=6), '#5a4a3a', 'wood')
        for sx in (-1, 1): A(m, rod((0, 1.95, z), (sx * .9, 0, z * 1.5), .008, n=3), '#a89878', 'cloth')


@prop(1.0, lod=.4)
def shack(m):
    R = random.Random(5)
    def sheet(w, h):
        n = int(w / .08); return grid([[(-w / 2 + w * i / n, y, .02 * (i % 2)) for i in range(n + 1)] for y in (0, h)], False)
    pal = ['#7a5a44', '#6a6e70', '#5a6a60', '#8a6a50', '#6a4a3a']
    for (cx, cz, ry, w) in ((0, -1.5, 0, 4), (-2, 0, 90, 3), (2, 0, 90, 3), (-1.3, 1.5, 0, 1.4), (1.3, 1.5, 0, 1.4)):
        with m.at((cx, 0, cz), (0, ry, 0)):
            n = max(1, round(w))
            for i in range(n):
                x = -w / 2 + (i + .5) * w / n; h = 2.5 + R.uniform(-.1, .15)
                if R.random() < .6: A(m, sheet(w / n + .1, h).rot(0, 0, R.uniform(-2, 2)).move(x, 0, R.uniform(-.03, .03)), R.choice(pal), 'rust', 1, two=True)
                else: A(m, merge([box(.16, h + R.uniform(-.1, .1), .04, (x - w / n / 2 + .08 + k * .17, h / 2, 0)) for k in range(int(w / n / .17))]), '#6a5440', 'wood', 1)
            B(m, w, .1, .1, 0, 1.2, -.06, '#4a3a2c', 'wood', 0)
    for sx in (-1, 1):
        for sz in (-1, 1): B(m, .12, 2.7, .12, sx * 2, 1.35, sz * 1.5, '#4a3a2c', 'wood', 0)
    for i in range(4): A(m, sheet(1.3, 3.7).rot(-84).move(-1.7 + i * 1.15, 2.5 + (i % 2) * .03, 1.85), R.choice(pal), 'rust', 1, two=True)
    B(m, 1.2, .5, .06, 0, 2.25, 1.5, '#5a4a3a', 'wood'); B(m, 3.9, 2.4, .05, 0, 1.2, -1.4, '#1a1612', 'rubber', 0)
    A(m, cyl(.1, 1.4, 8, y0=2.4).move(1.2, 0, -.8), '#444444', 'rust'); A(m, cyl(.2, .12, 8, .02, y0=3.85).move(1.2, 0, -.8), '#444444', 'rust')


@prop(.5, lod=.35)
def wreck(m):
    """A burnt-out car shell."""
    C = '#4e4038'
    body = along_z([(-2.1, .78, (.22, .2)), (-1.95, .88, (.3, .28)), (-1.2, .9, (.32, .3)), (.9, .9, (.3, .3)), (1.9, .86, (.22, .26)), (2.1, .74, (.12, .18))], (0, .62, 0), n=16, e=4, sub=1)
    A(m, mod(body, ('disp', .06, .7)), C, 'rust', 1, sharp=50)
    for sx in (-1, 1):
        for z0, z1 in ((.95, .35), (-1.35, -.85), (-.25, -.25)): A(m, rod((sx * .8, .9, z0), (sx * .64, 1.4, z1), .045, n=5), C, 'rust')
        for z in (-1.3, 1.3):
            A(m, hinge((sx * .84, .3, z), .3, .2, n=12), '#24211f', 'rubber'); A(m, cap((sx * .945, .3, z), .17, (sx, 0, 0), .02, 10), '#55504a', 'rust')
            A(m, torus(.36, .05, 10, 4, 180).rot(-90).rot(0, 90).move(sx * .88, .34, z), '#3a2c24', 'rust')
        B(m, .02, .02, 1.8, sx * .905, .7, -.1, '#2a201a', 'rust', 0)
    A(m, mod(along_z([(-.9, .62, .03), (-.7, .68, .06), (.2, .68, .06), (.4, .62, .03)], (0, 1.42, 0), n=12, e=3, sub=1), ('disp', .08, .5)), C, 'rust', 1)
    B(m, 1.4, .04, 2.0, 0, .93, -.2, '#141210', 'rubber', 0)
    for x in (-.38, .38): B(m, .45, .4, .1, x, 1.1, -.3, '#1e1a18', 'rubber', .03)
    B(m, 1.7, .12, .15, 0, .45, 2.1, '#4a4440', 'rust', .03); B(m, 1.7, .12, .15, 0, .45, -2.12, '#4a4440', 'rust', .03)
    B(m, .8, .14, .04, 0, .68, 2.1, '#141210', 'rubber', 0)
    for sx in (-1, 1): A(m, cap((sx * .58, .7, 2.08), .09, (0, 0, 1), .03, 10), '#2a2a28', 'lens', 0)


# ------------------------------------------------------------ ceremony and the evening after
@prop(.4, lod=.4)
def standard(m):
    """A ceremonial standard: a long hanging banner on a weighted pole."""
    A(m, lathe([(.32, 0), (.32, .06), (.2, .12), (.08, .2), (.05, .4), (.04, .5)], 16), '#3a3430', 'metal')
    A(m, cyl(.04, 5.2, 10, .03, y0=.4), '#4a3a2a', 'wood')
    A(m, rod((-.75, 5.1, .08), (.75, 5.1, .08), .03, n=8), GOLD, 'metal')
    A(m, lathe([(.04, 5.55), (.08, 5.65), (.04, 5.75), (.07, 5.85), (.001, 6.15)], 12), GOLD, 'metal')
    for sx in (-1, 1): A(m, ball(.06, 10, 6, c=(sx * .78, 5.1, .08)), GOLD, 'metal')
    R = random.Random(11); n, rows = 16, 18
    tear = [R.uniform(0, .25) for _ in range(n + 1)]
    def P(i, j, dz=0):
        u = i / n; v = j / rows; x = (u - .5) * 1.3
        L = 3.1 - .45 * (1 - abs(u - .5) * 2) - tear[i]
        return (x, 5.08 - v * L, .1 + .05 * math.sin(u * 14) * (.4 + v) + .06 * v * v + dz)
    A(m, grid([[P(i, j) for i in range(n + 1)] for j in range(rows + 1)], False), '#6a1c20', 'cloth', 1, two=True, sharp=80)
    for i0 in (1, n - 2):
        A(m, grid([[P(i, j, .012) for i in (i0, i0 + 1)] for j in range(rows)], False), '#b08a40', 'cloth', .5, two=True, sharp=80)
    A(m, grid([[P(i, j, .012) for i in range(1, n)] for j in (1, 2)], False), '#b08a40', 'cloth', .5, two=True, sharp=80)
    scales(m, (0, 4.1, .2), 1.1)


@prop(.1, False)
def aircup(m):
    """A cup of air."""
    props._cup(m, tea=props.CHINA)


@prop(.1, False)
def airtray(m): props._tray(m); props._pot(m, (-.08, .012, 0))


MODELS = props.MODELS
