"""Models the ironwork of the opening in Blender: the arched scaffold, the wrought gates and their portal,
the elevated railway and the hanging lamp.
   blender -b --python works.py [-- preview]
Measurements agree with L in js/acts/act6/reel.js."""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from common import WORK
from bl import *

DOOR_W, DOOR_H = 4.2, 5.6
RAIL_Y = 17.


def column(m, hi, h=8., r=.13):
    """Fluted cast-iron column with a moulded foot and capital."""
    m.use('iron'); k = 16 if hi else 8
    m.slab((-.24, 0, -.24), (.24, .16, .24), .02)
    m.lathe([(.21, .16), (.21, .22), (.18, .26), (.17, .55), (.2, .6), (.2, .64), (r, .74)], k)
    if hi: m.lathe([(r, .74), (r * .97, h * .5), (r * .9, h - .6)], 48, mod=lambda R, H, a: R * (1 - .1 * np.maximum(np.cos(a * 12), 0)))
    else: m.lathe([(r, .74), (r * .9, h - .6)], 8)
    for y in np.arange(2.2, h - 1, 2.0):
        q = r * (1 - .1 * y / h); m.lathe([(q, y), (q * 1.25, y + .03), (q * 1.25, y + .1), (q, y + .13)], k)
    m.lathe([(r * .9, h - .6), (r * 1.2, h - .56), (r * 1.2, h - .5), (r, h - .46), (r * 1.1, h - .3), (r * 1.7, h - .14), (r * 1.8, h - .1)], k)
    m.slab((-.26, h - .1, -.26), (.26, h, .26), .015)
    if hi:
        for sx in (-1, 1):
            for sz in (-1, 1): m.stud((sx * .19, .16, sz * .19), (0, 1, 0), .025)


def arch(m, hi, R=3.0, n=3, gap=.34, rise=.7):
    """Nested riveted arches springing from the floor."""
    m.use('iron'); seg = 40 if hi else 16
    path = lambda r: xy([(r, 0), *arc(0, rise, r, 0, PI, seg), (-r, 0)])
    for i in range(n):
        r = R - i * gap; w = .16 if i == 0 else .08
        m.bar(path(r), w, .03 if i else .04, c=.006 if hi else 0)
        if i == 0 or hi: m.bar(path(r - w / 2), .025, .16 if i == 0 else .09)
    spokes = 16 if hi else 8
    r1 = R - (n - 1) * gap
    for i in range(spokes + 1):
        a = i / spokes * PI; c, s = math.cos(a), math.sin(a)
        m.beam((c * r1, rise + s * r1, 0), (c * R, rise + s * R, 0), .04, .05, up=(0, 0, 1))
        if hi:
            with m.at(chain(move(c * R, rise + s * R, 0), rot('z', a))): m.slab((-.1, -.07, -.03), (.1, .07, .03), .005)
            for j in range(3):
                b = a + (j + .5) / 3 * PI / spokes
                if i < spokes: m.stud((math.cos(b) * R, rise + math.sin(b) * R, .02), r=.014)
    for s in (-1, 1): m.slab((s * (r1 - .1), 0, -.14), (s * (R + .14), .12, .14), .01)


def lattice(m, hi, h=8., w=.5):
    """A laced stanchion of two channels."""
    m.use('iron')
    for s in (-1, 1):
        with m.at(chain(move(s * w / 2, 0, 0), rot('x', -PI / 2))):
            d = .09; t = .02; x = .16
            pr = [(0, -x), (d, -x), (d, -x + t), (t, -x + t), (t, x - t), (d, x - t), (d, x), (0, x)]
            m.section([(-s * a, b) for a, b in pr], h)
    n = int(h / .5)
    for z in (-.16, .16):
        for i in range(n):
            if not hi and i % 2: continue
            y0, y1 = i * .5, i * .5 + (.5 if hi else 1.)
            m.beam((-w / 2, y0, z), (w / 2, y1, z), .05, .012, up=(0, 0, 1), caps=False)
            if hi: m.beam((w / 2, y0, z * 1.05), (-w / 2, y1, z * 1.05), .05, .012, up=(0, 0, 1), caps=False)
    m.slab((-.36, 0, -.26), (.36, .1, .26), .01)
    for y in (.1, h - .6): m.slab((-w / 2, y, -.18), (w / 2, y + .5, .18))


def girder(m, hi, L=8., h=.5, w=.26):
    """A riveted plate girder along X, centred."""
    m.use('iron')
    m.ibeam((-L / 2, 0, 0), (L / 2, 0, 0), w, h, .03)
    n = int(L / 1.)
    for i in range(n + 1):
        x = -L / 2 + .05 + i * (L - .1) / n
        m.slab((x - .012, -h / 2 + .03, -w / 2 + .01), (x + .012, h / 2 - .03, w / 2 - .01))
        if hi:
            for j in range(4):
                for s in (-1, 1): m.stud((x + .06, -h / 2 + .1 + j * (h - .2) / 3, s * .015), (0, 0, s), .014)


def railing(m, hi, L=3., h=1.05):
    m.use('iron')
    m.cyl((-L / 2, h, 0), (L / 2, h, 0), .025, 8 if hi else 5)
    m.cyl((-L / 2, h * .55, 0), (L / 2, h * .55, 0), .016, 6 if hi else 4)
    m.slab((-L / 2, 0, -.01), (L / 2, .1, .01), axis=0)
    n = int(L / .75)
    for i in range(n + 1):
        x = -L / 2 + i * L / n
        m.cyl((x, 0, 0), (x, h, 0), .02, 6 if hi else 4, caps=False)
        if hi:
            m.ball((x, h, 0), .035, 8); m.ball((x, h * .55, 0), .03, 8)
            with m.at(move(x, 0, 0)): m.lathe([(.06, 0), (.06, .02), (.025, .06)], 8)


def vent(m, hi):
    """A steam main with a flanged riser, a valve and a gauge. Steam leaves at (0, .8, 0)."""
    m.use('iron'); k = 14 if hi else 8
    m.tube(fillet([(-3, .3, 0), (0, .3, 0), (0, .7, 0)], .15, 4 if hi else 2), .07, k)
    m.tube(fillet([(-.9, .3, 0), (-.9, .3, -.5), (-.9, 6, -.5)], .2, 4 if hi else 2), .11, k)
    m.lathe([(.07, .62), (.11, .7), (.13, .8), (.11, .8), (.07, .72)], k)
    for x in (-2.4, -1.6, -.4):
        with m.at(chain(move(x, .3, 0), rot('z', PI / 2))): m.lathe([(.07, -.03), (.12, -.03), (.12, .03), (.07, .03)], k)
    for y in (1.2, 2.8, 4.4):
        with m.at(move(-.9, y, -.5)): m.lathe([(.11, -.04), (.17, -.04), (.17, .04), (.11, .04)], k)
    with m.at(move(-.9, 1.5, -.5)):
        m.lathe([(.11, -.2), (.16, -.1), (.17, 0), (.16, .1), (.11, .2)], k)
        m.cyl((0, 0, .1), (0, 0, .4), .03, 6)
        m.use('red')
        m.tube(xy(arc(0, 0, .17, 0, TAU, 20 if hi else 10)[:-1], .4), .018, 6 if hi else 4, closed=True)
        for i in range(4): a = i * PI / 2; m.cyl((0, 0, .4), (.17 * math.cos(a), .17 * math.sin(a), .4), .012, 4, caps=False)
    m.use('iron'); m.cyl((-1.6, .3, 0), (-1.6, .75, 0), .015, 6)
    m.use('brass')
    with m.at(chain(move(-1.6, .85, 0), rot('x', PI / 2))):
        m.lathe([(0, -.04), (.1, -.04), (.11, .03), (.095, .04), (.09, .02)], k)
        m.use('dial'); m.lathe([(.09, .02), (0, .02)], k)


def lamp(m, hi):
    """Enamel shade on a rod, hanging from the origin."""
    k = 24 if hi else 10
    m.use('iron'); m.cyl((0, 0, 0), (0, -.9, 0), .012, 6, caps=False)
    m.lathe([(.05, -1.0), (.05, -.92), (.02, -.88)], 10)
    with m.at(move(0, -1.16, 0)):
        m.use('shade'); m.lathe([(.3, 0), (.3, .015), (.27, .03), (.14, .1), (.07, .16), (.05, .2)], k)
        m.use('glow'); m.lathe([(.04, .17), (.13, .09), (.26, .02), (.295, .005)], k); m.ball((0, .03, 0), .055, 10)


def stair(m, hi, n=14):
    """An iron stair climbing toward -Z."""
    m.use('iron'); rise, run = .28, .3
    for i in range(n):
        y, z = (i + 1) * rise, -i * run
        m.slab((-.55, y - .04, z - .16), (.55, y, z + .16), .008 if hi else 0, axis=0)
    top = V(0, n * rise, -n * run)
    for s in (-1, 1):
        m.beam((s * .58, 0, .3), (s * .58, top[1], top[2] + .3), .05, .3, c=.01 if hi else 0)
        m.cyl((s * .58, 1., .3), (s * .58, top[1] + 1, top[2] + .3), .025, 6)
        for i in range(0, n + 1, 4 if hi else 7): m.cyl((s * .58, i * rise, .3 - i * run), (s * .58, i * rise + 1, .3 - i * run), .018, 5, caps=False)


def brace(m, hi, L=6.):
    """A pair of angles back to back, along Y from the origin."""
    m.use('iron')
    for s in (-1, 1):
        with m.at(rot('x', -PI / 2)): m.section([(s * .01, -.08), (s * .03, -.08), (s * .03, .06), (s * .14, .06), (s * .14, .08), (s * .01, .08)], L)
    for y in np.arange(.8, L - .5, 1.5): m.slab((-.05, y, -.1), (.05, y + .2, .1))


# ---------------------------------------------------------------- the gates
def leaf(m, hi):
    """One leaf of the wrought gates, hinged on x = 0 and reaching to +X."""
    w, h = DOOR_W / 2 - .01, DOOR_H; st = .13; t = .06
    m.use('gate'); c = .012 if hi else 0
    for x in (st / 2, w - st / 2):
        m.slab((x - st / 2, .04, -t), (x + st / 2, h, t), c)
        if hi:
            m.slab((x - .02, .04, t), (x + .02, h, t + .025)); m.slab((x - .02, .04, -t - .025), (x + .02, h, -t))
    x0, x1 = st, w - st; cx = w / 2; iw = x1 - x0
    rails = (.04, 1.25, 3.55, h - st)
    for y in rails: m.slab((x0, y, -t * .8), (x1, y + st, t * .8), c, axis=0)
    seg = 24 if hi else 10; ts = 6 if hi else 4
    # below: crossed bracing in bays, with rings
    nb = 3
    for i in range(nb):
        a = x0 + iw * i / nb; b = a + iw / nb; y0, y1 = .04 + st, 1.25
        m.beam((a, y0, .015), (b, y1, .015), .045, .025, up=(0, 0, 1)); m.beam((b, y0, -.015), (a, y1, -.015), .045, .025, up=(0, 0, 1))
        if i: m.slab((a - .025, y0, -.03), (a + .025, y1, .03))
        if hi: m.tube(xy(arc((a + b) / 2, (y0 + y1) / 2, .1, 0, TAU, 14)[:-1]), .016, ts, closed=True)
    # the middle: three round heads one inside another
    spring = 2.45; R0 = iw / 2 - .08
    for i in range(3):
        r = R0 - i * .2
        m.bar(xy([(cx + r, 1.25 + st), *arc(cx, spring, r, 0, PI, seg), (cx - r, 1.25 + st)]), .06, .05, c=.008 if hi else 0)
    m.bar(xy([(cx - R0 + .4, 1.9), (cx + R0 - .4, 1.9)]), .04, .04)
    for i in range(1, 4):
        x = cx - R0 + .4 + (R0 - .4) * 2 * i / 4; m.beam((x, 1.25 + st, 0), (x, 1.9, 0), .03, .03)
    # long diagonals crossing the whole leaf
    m.beam((x0, 1.25 + st, .05), (x1, h - st, .05), .07, .03, up=(0, 0, 1), c=.006 if hi else 0)
    m.beam((x1, 1.25 + st, -.05), (x0, h - st, -.05), .07, .03, up=(0, 0, 1), c=.006 if hi else 0)
    # above: uprights, a second tier of arches and scrolls
    n = 8 if hi else 5
    for i in range(1, n):
        x = x0 + iw * i / n; m.beam((x, 3.55 + st, 0), (x, h - st, 0), .03, .03, caps=False)
    for i in range(2):
        r = iw / 4 - .05; q = x0 + iw * (i * 2 + 1) / 4
        m.bar(xy([(q + r, 3.55 + st), *arc(q, 4.5, r, 0, PI, seg // 2 + 2), (q - r, 3.55 + st)], .0), .05, .05)
    m.slab((x0, 5.05, -.03), (x1, 5.1, .03), axis=0)
    if hi:
        for s in (-1, 1):
            m.tube(xy(scroll(cx + s * (iw / 2 - .2), 3.33, .17, PI if s > 0 else 0, 1.6, s, 28)), .014, 5)
            m.tube(xy(scroll(cx + s * .25, 3.4, .1, 0 if s > 0 else PI, 1.4, -s, 20)), .012, 5)
        for i in range(6):
            q = x0 + iw * (i + .5) / 6; m.tube(xy(arc(q, 5.28, .12, 0, TAU, 12)[:-1]), .012, 4, closed=True)
        for y in np.arange(.3, h - .2, .35):
            for x in (st / 2 + .04, w - st / 2 - .04): m.stud((x, y, t), r=.016)
    for y in (.6, 2.8, 5.0): m.cyl((0, y, 0), (0, y + .3, 0), .06, 10 if hi else 6)
    # brass bosses, studs and the pull
    m.use('brass')
    def boss(x, y, r=.08):
        for s in (-1, 1):
            with m.at(frame((x, y, s * .05), (0, 0, s))): m.lathe([(r, 0), (r, .02), (r * .7, .04), (r * .4, .07), (0, .08)], 14 if hi else 6)
    boss(cx, (1.25 + st + h - st) / 2, .12); boss(cx, spring + R0, .07); boss(x0 + iw / 4, 5.07, .07); boss(x1 - iw / 4, 5.07, .07)
    for i in range(nb): boss(x0 + iw * (i + .5) / nb, (.04 + st + 1.25) / 2, .05)
    for i in range(6): m.slab((w - .1, 1.9 + i * .2, t), (w - .03, 2.02 + i * .2, t + .03))
    m.cyl((w - .25, 1.0, .16), (w - .25, 1.7, .16), .025, 8)
    for y in (1.08, 1.62): m.cyl((w - .25, y, 0), (w - .25, y, .16), .018, 6)


def portal(m, hi):
    """The stepped iron surround of the gates. The opening is centred on x = 0, its face toward +Z."""
    hw = DOOR_W / 2; m.use('gate'); k = 12 if hi else 6
    for i in range(5):
        o = .02 + i * .26; z = .1 + i * .16; top = DOOR_H + .05 + o
        for s in (-1, 1):
            m.slab((s * (hw + o), 0, -.8), (s * (hw + o + .26), top, z), .02 if hi else 0)
            # a colonnette in each step
            with m.at(move(s * (hw + o + .13), 0, z + .02)):
                m.lathe([(.13, 0), (.13, .3), (.1, .36), (.09, .5)], k)
                if hi: m.lathe([(.085, .5), (.085, top - .3)], 24, mod=lambda R, H, a: R * (1 - .12 * np.maximum(np.cos(a * 8), 0)))
                else: m.lathe([(.085, .5), (.085, top - .3)], 6)
                m.lathe([(.085, top - .3), (.12, top - .2), (.14, top)], k)
        m.slab((-hw - o - .26, top, -.8), (hw + o + .26, top + .26, z), .02 if hi else 0, axis=0)
        if hi: m.cyl((-hw - o, top + .13, z + .03), (hw + o, top + .13, z + .03), .06, 8)
    m.slab((-hw - .2, 0, -.5), (hw + .2, .04, .9), .01, axis=0)
    # a crest over the head
    top = DOOR_H + 1.6
    m.bar(xy(arc(0, top - .2, 1.6, 0, PI, 24 if hi else 10, 1.0), .7), .12, .1)
    for i in range(1, 10):
        a = i / 10 * PI; m.beam((0, top - .2, .7), (1.6 * math.cos(a), top - .2 + math.sin(a), .7), .05, .05)
    m.use('brass')
    with m.at(frame((0, top - .1, .75), (0, 0, 1))): m.lathe([(.3, 0), (.3, .05), (.2, .12), (0, .16)], 16)


def passage(m, hi):
    """One bay of the hall within, 3 m deep, running toward -Z."""
    m.use('gate'); hw = 3.0
    for s in (-1, 1):
        m.slab((s * hw - .25, 0, -.25), (s * hw + .25, 5.2, .25), .03 if hi else 0)
        m.slab((s * hw - .35, 0, -.35), (s * hw + .35, .6, .35), .03 if hi else 0)
        m.slab((s * hw - .33, 5.0, -.33), (s * hw + .33, 5.3, .33), .03 if hi else 0)
        m.ibeam((s * hw, 5.4, 0), (s * hw, 5.4, -3), .3, .4)
    m.bar(xy(arc(0, 5.2, hw, 0, PI, 24 if hi else 10, 1.6)), .4, .4, c=.03 if hi else 0)
    if hi: m.bar(xy(arc(0, 5.2, hw - .5, 0, PI, 20, 1.3)), .08, .08)
    m.use('glow')
    for s in (-1, 1):
        with m.at(move(s * (hw - .3), 3.0, 0)): m.lathe([(0, -.25), (.08, -.2), (.1, 0), (.08, .2), (0, .25)], 10)


# ---------------------------------------------------------------- the elevated railway
def bent(m, hi):
    """A bent of the elevated line. Track runs along X at y = RAIL_Y; columns stand at z = +-3.6."""
    Y = RAIL_Y; m.use('iron')
    m.ibeam((0, Y - 2.4, -4.4), (0, Y - 2.4, 4.4), .5, 1.3, .06)
    for s in (-1, 1):
        z = s * 3.6
        m.ibeam((0, 0, z), (0, Y - 3, z), .7, .7, .07, up=(0, 0, 1))
        m.slab((-.6, 0, z - .6), (.6, 1.0, z + .6), .05)
        m.slab((-.45, Y - 3.6, z - .45), (.45, Y - 3.0, z + .45), .03)
        # curved knee braces along the line
        for d in (-1, 1):
            pts = [(d * (.3 + 3.4 * (1 - math.cos(a))), Y - 6.4 + 4.6 * math.sin(a), z) for a in np.linspace(0, PI / 2, 12 if hi else 5)]
            m.bar(pts, .28, .3, c=.03 if hi else 0)
            if hi:
                for a in (.5, .9, 1.25):
                    p = (d * (.3 + 3.4 * (1 - math.cos(a))), Y - 6.4 + 4.6 * math.sin(a), z); m.beam(p, (p[0], Y - 1.7, z), .14, .14)
        m.beam((0, Y - 7, z), (0, Y - 3, z - s * 2.6), .3, .3)
        if hi:
            for y in np.arange(2, Y - 4, 1.5): m.slab((-.38, y, z - .38), (.38, y + .25, z + .38))


def span(m, hi, L=14.):
    """Fourteen metres of deck, from x = 0 to x = L."""
    Y = RAIL_Y; m.use('iron')
    for s in (-1, 1):
        z = s * 3.4
        m.ibeam((0, Y - .9, z), (L, Y - .9, z), .5, 1.8, .06, caps=False)
        for x in np.arange(.7, L, 1.4 if hi else 2.8): m.slab((x - .04, Y - 1.75, z - .22), (x + .04, Y - .05, z + .22))
        if hi:
            for x in np.arange(.2, L, .35):
                for y in (Y - .2, Y - 1.6): m.stud((x, y, z + s * .03), (0, 0, s), .035)
        # handrail
        m.beam((0, Y + 1.1, z + s * .3), (L, Y + 1.1, z + s * .3), .06, .06, caps=False)
        m.beam((0, Y + .55, z + s * .3), (L, Y + .55, z + s * .3), .04, .04, caps=False)
        for x in np.arange(0, L, 1.75): m.beam((x, Y, z + s * .3), (x, Y + 1.1, z + s * .3), .06, .06, caps=False)
    for z in (-2.3, -.9, .9, 2.3): m.ibeam((0, Y - .75, z), (L, Y - .75, z), .3, 1.0, .04, caps=False)
    for x in np.arange(1.75, L, 3.5):
        m.beam((x, Y - 1.0, -3.4), (x, Y - 1.0, 3.4), .2, .4, caps=False)
        if hi: m.beam((x - 1.7, Y - 1.3, -3.3), (x + 1.7, Y - 1.3, 3.3), .12, .05, caps=False)
    m.use('wood')
    for x in np.arange(.3, L, .6 if hi else 1.2): m.slab((x - .12, Y - .25, -3.1), (x + .12, Y, 3.1), axis=2)
    m.use('steel')
    for c in (-1.6, 1.6):
        for s in (-.72, .72): m.slab((0, Y, c + s - .04), (L, Y + .15, c + s + .04), axis=0)


def stack(m, hi):
    """A banded exhaust stack with a cowl; steam leaves at y = 7."""
    m.use('steel'); k = 16 if hi else 8
    m.lathe([(.3, 0), (.3, 6.6)], k)
    for y in np.arange(.8, 6.5, 1.1): m.lathe([(.3, y), (.36, y + .03), (.36, y + .14), (.3, y + .17)], k)
    m.lathe([(.3, 6.6), (.4, 6.8), (.4, 7.0), (.34, 7.0), (.3, 6.8)], k)
    m.use('iron')
    for y in (2.5, 5.2): m.beam((0, y, 0), (-1.5, y, 0), .08, .08)


def post(m, hi):
    """A heavy riveted stanchion, 6 m along Y."""
    m.use('iron'); m.ibeam((0, 0, 0), (0, 6, 0), .5, .6, .05, up=(0, 0, 1))
    if hi:
        for y in np.arange(.4, 6, .8):
            for s in (-1, 1): m.slab((s * .02, y, -.26), (s * .23, y + .04, .26))


def cupola(m, hi):
    """A round temple with a dome, 3 m in radius, standing on y = 0."""
    k = 24 if hi else 10
    m.use('stone')
    m.lathe([(3.6, 0), (3.6, 1.0), (3.8, 1.1), (3.8, 1.3), (3.2, 1.4), (0, 1.4)], k)
    n = 8
    for i in range(n):
        a = i / n * TAU
        with m.at(move(2.7 * math.cos(a), 1.4, 2.7 * math.sin(a))):
            m.lathe([(.4, 0), (.4, .25), (.3, .35), (.26, 3.6), (.4, 3.9), (.42, 4.1)], 10 if hi else 6)
    m.lathe([(2.2, 1.4), (2.2, 5.5)], k)
    m.lathe([(2.2, 5.5), (3.1, 5.5), (3.1, 6.1), (3.4, 6.3), (3.4, 6.5), (3.0, 6.6)], k)
    m.use('roof')
    prof = [(3.0 * math.cos(a), 6.6 + 3.4 * math.sin(a)) for a in np.linspace(0, PI / 2 * .9, 10 if hi else 5)]
    m.lathe(prof, k)
    if hi:
        for i in range(n):
            a = i / n * TAU; m.tube([(math.cos(a) * r * 1.01, y, math.sin(a) * r * 1.01) for r, y in prof], .08, 4)
    m.lathe([(.6, 9.8), (.6, 10.8), (.75, 10.9), (.5, 11.2), (.15, 11.6), (.05, 13.5), (0, 13.6)], 10)
    m.use('glow')
    for i in range(0, n, 3):
        a = (i + .5) / n * TAU
        with m.at(chain(move(2.2 * math.cos(a), 2.4, 2.2 * math.sin(a)), rot('y', PI / 2 - a))): m.slab((-.4, 0, -.05), (.4, 2.2, .05))


def main():
    reset()
    K = Kit(['iron', 'gate', 'brass', 'red', 'dial', 'shade', 'glow', 'wood', 'steel', 'stone', 'roof'])
    K.piece('column', column, .5, ground=0)
    K.piece('arch', arch, .5, ground=0)
    K.piece('arch2', lambda m, hi: arch(m, hi, 3.6, 2, .4, 1.2), .5, ground=0)
    K.piece('arch3', lambda m, hi: arch(m, hi, 4.4, 2, .45, 2.2), .5)
    K.piece('lattice', lattice, .5, ground=0)
    K.piece('girder', girder, .4)
    K.piece('railing', railing, .3, ground=0)
    K.piece('vent', vent, .4, ground=0)
    K.piece('lamp', lamp, .3)
    K.piece('stair', stair, .5)
    K.piece('brace', brace, .3)
    K.piece('leaf', leaf, .4)
    K.piece('portal', portal, .8, ground=0)
    K.piece('passage', passage, .8, ground=0)
    K.piece('bent', bent, 2.5, 12)
    K.piece('span', span, 2., 12)
    K.piece('stack', stack, .8)
    K.piece('post', post, .8)
    K.piece('cupola', cupola, 2.5, ground=0)
    K.save('works')
    if 'preview' in sys.argv:
        show = {'leaf': (0, 0, 0), 'portal': (0, 0, 0), 'arch': (9, 0, 0), 'vent': (9, 0, 1), 'column': (5, 0, 1)}
        for o in K.objs:
            if o.name in show: o.location = show[o.name]
            else: o.hide_render = True
        preview(f'{WORK}/works_prev.png', (6, 3, 16), (4, 3.5, 0), 35, (1000, 560), 12)


main()
