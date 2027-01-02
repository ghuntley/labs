"""Models the great shapes that frame the exteriors of the opening, and the coach of the elevated railway.
   blender -b --python masses.py [-- preview]
Buildings hang from y = 0, their eaves, and run far down; fronts face +Z. `shoulder` and `slab` keep
their inner edge on x = 0."""
import os, sys, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from common import WORK
from bl import *

DEEP = -90.   # how far walls run down


def rect(x0, x1, z0, z1): return [(x0, z1), (x1, z1), (x1, z0), (x0, z0)]


def _ccw(plan):
    """Orders a plan [(x, z)] so that walking it keeps the outside on the right when seen from above."""
    P = np.asarray(plan, float); q = np.roll(P, -1, 0)
    a = np.sum(P[:, 0] * q[:, 1] - q[:, 0] * P[:, 1])
    return P if a < 0 else P[::-1]     # (x0,z1)->(x1,z1)->(x1,z0): clockwise in (x, z)


def band(m, plan, prof, y=0., cap=False):
    """Runs a moulding [(out, up)] round a plan with mitred corners. `up` rises along the profile."""
    P = _ccw(plan); n = len(P)
    E = unit(np.roll(P, -1, 0) - P); N = np.c_[-E[:, 1], E[:, 0]]      # outward
    M = []
    for i in range(n):
        a, b = N[i - 1], N[i]; k = (a + b) / max(1 + np.dot(a, b), .3); M.append(k)
    M = np.array(M)
    G = [[(p[0] + k[0] * o, y + v, p[1] + k[1] * o) for p, k in zip(np.vstack([P, P[:1]]), np.vstack([M, M[:1]]))] for o, v in prof]
    m.grid(G)
    if cap:
        m.add(G[-1][:-1], [list(range(n))])


def cornice(h=1., o=.8, hi=True):
    if not hi: return [(-.2, -h), (o * .3, -h * .8), (o, -h * .3), (o, 0), (-.2, .05)]
    return [(-.2, -h), (o * .15, -h), (o * .22, -h * .92), (o * .22, -h * .62), (o * .4, -h * .55), (o * .62, -h * .42), (o * .86, -h * .34), (o * .86, -h * .16), (o, -h * .1), (o, 0), (-.2, .06)]


def ledge(h=.4, o=.3): return [(-.2, -h), (o * .7, -h), (o, -h * .6), (o, -h * .15), (o * .8, 0), (-.2, .04)]


def body(m, plan, y0, y1, step=6., top=True):
    """Walls round a plan, divided so that baked occlusion has somewhere to live."""
    P = _ccw(plan); n = len(P); ny = max(1, int(round((y1 - y0) / step)))
    ys = np.linspace(y0, y1, ny + 1)
    for i in range(n):
        a, b = P[i], P[(i + 1) % n]; k = max(1, int(round(np.linalg.norm(b - a) / step)))
        G = [[(a[0] + (b[0] - a[0]) * t, y, a[1] + (b[1] - a[1]) * t) for t in np.linspace(0, 1, k + 1)] for y in ys]
        m.grid(G)
    if top: m.add([(p[0], y1, p[1]) for p in P], [list(range(n))])


def box(m, x0, x1, y0, y1, z0, z1, step=6., top=True): body(m, rect(x0, x1, z0, z1), y0, y1, step, top)


def quad(m, x0, y0, x1, y1, z=0.): m.add([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)])


def arched(cx, y0, w, h, n=8):
    r = w / 2; return [(cx + r, y0), *[tuple(p) for p in arc(cx, y0 + h - r, r, 0, PI, n)], (cx - r, y0)]


def square(cx, y0, w, h): return [(cx - w / 2, y0), (cx + w / 2, y0), (cx + w / 2, y0 + h), (cx - w / 2, y0 + h)]


def front(m, x0, x1, y0, y1, holes, depth=.5, wall='wall', lit=(), hi=True):
    """A wall facing +Z at z = 0 with openings sunk into it. holes: outlines; lit: indices that glow."""
    m.use(wall)
    if hi: m.prism([(x0, y0), (x1, y0), (x1, y1), (x0, y1)], -depth, 0, holes=holes)
    else: quad(m, x0, y0, x1, y1, 0)
    for i, h in enumerate(holes):
        m.use('glow' if i in lit else 'dark')
        z = -depth + .02 if hi else .05
        m.add([(x, y, z) for x, y in h], [list(range(len(h)))])


def side(m, x, z, yaw): return m.at(chain(move(x, 0, z), rot('y', yaw)))


def bars(m, cx, y0, w, h, z, n=1, rows=1, t=.08):
    m.use('iron')
    for i in range(1, n + 1): x = cx - w / 2 + w * i / (n + 1); m.slab((x - t / 2, y0, z), (x + t / 2, y0 + h, z + .08))
    for i in range(1, rows + 1): y = y0 + h * i / (rows + 1); m.slab((cx - w / 2, y - t / 2, z), (cx + w / 2, y + t / 2, z + .08))


# ---------------------------------------------------------------- the descent
def shoulder(m, hi):
    """A vast slab whose top sweeps down toward +X. The curve springs at the origin."""
    w, d, r = 22., 26., 24.; n = 20 if hi else 8
    A = np.linspace(0, PI / 2, n)
    cur = [(-w * .75 + w * .75 * math.cos(a) ** .85, r * math.sin(a) ** 1.15) for a in A]
    m.use('wall'); m.prism([(-w, DEEP), (0, DEEP), *cur, (-w, r)], -d, 0)
    m.use('trim')
    # a few broad ribs following the curve and running on down the flank
    for z in ((-d + 1, -d * .5) if hi else (-d + 1,)):
        m.bar([(x + .15 * math.cos(a), y + .15 * math.sin(a), z) for (x, y), a in zip(cur, A)], .4, 1.2)
        m.slab((-.1, -50, z - .6), (.3, 0, z + .6))
    band(m, rect(-w, 0, -d, 0), ledge(.7, .5), -22)


def house(m, hi):
    """An ornate front 18 wide under a pediment, with tall round-headed windows in deep reveals."""
    w, d = 9., 14.; k = 8 if hi else 4
    m.use('wall'); box(m, -w, w, DEEP, 0, -d, -.6)
    xs = np.linspace(-w, w, 5); bays = (xs[:-1] + xs[1:]) / 2
    rows = [(-8.5, 2.2, 5.6), (-19, 2.0, 6.4), (-29, 2.0, 6.0)]
    holes = [arched(x, y, ww, hh, k) for y, ww, hh in rows for x in bays]
    lit = (1, 6)
    front(m, -w, w, -32, 0, holes, .6, lit=lit, hi=hi)
    m.use('wall'); quad(m, -w, DEEP, w, -32, 0)
    for s in (-1, 1): m.slab((s * w - .05, DEEP, -.6), (s * w + .05, 0, 0))
    m.use('trim')
    band(m, rect(-w, w, -d, 0), cornice(1.5, 1.1, hi), 0)
    for y in (-10.5, -21): band(m, rect(-w, w, -d, 0), ledge(.7, .5), y)
    for x in xs:
        x = min(max(x, -w + .45), w - .45)
        m.slab((x - .45, -32, -.1), (x + .45, -1.4, .35), .06 if hi else 0)
        if hi:
            for y in (-2.2, -11.8, -22.3): m.slab((x - .6, y, -.1), (x + .6, y + .6, .5), .05)
    for y, ww, hh in rows:
        for x in bays:
            m.use('trim'); m.slab((x - ww / 2 - .3, y - .35, -.2), (x + ww / 2 + .3, y, .45))
            if hi:
                m.bar(xy(arc(x, y + hh - ww / 2, ww / 2 + .15, 0, PI, 10), .1), .3, .3)
                m.slab((x - .2, y + hh - .1, 0), (x + .2, y + hh + .5, .35))
                bars(m, x, y, ww, hh - .3, -.55, 1, 2)
    # parapet, pediment and urns
    m.use('trim'); m.slab((-w, 0, -.6), (w, 1.3, -.1)); m.slab((-w - .1, 1.3, -.7), (w + .1, 1.5, 0))
    m.slab((-5.2, -1.5, -.6), (5.2, .6, .9))
    m.prism([(-5.6, .6), (5.6, .6), (0, 4.4)], -4, 1.0)
    m.bar([(-6.1, .4, 1.1), (0, 4.6, 1.1), (6.1, .4, 1.1)], .5, .8)
    m.slab((-6, .3, -4), (6, .8, 1.5))
    m.use('dark'); m.add([(-3.8, 1.1, 1.03), (3.8, 1.1, 1.03), (0, 3.7, 1.03)], [(0, 1, 2)])
    m.use('trim')
    for x, y, z in ((0, 4.6, .6), (-w + .5, 1.5, -.35), (w - .5, 1.5, -.35)):
        with m.at(move(x, y, z)): m.lathe([(.5, 0), (.5, .5), (.25, .6), (.55, 1.2), (.3, 1.8), (.1, 2.0), (0, 2.6)], 10 if hi else 6)
    for x in (-4.6, 4.6): m.slab((x - .6, -32, 0), (x + .6, -1.4, .8), .08 if hi else 0)


def arcade(m, hi):
    """A plain block 20 wide crowned by a row of tall narrow arches."""
    w, d = 10., 16.
    m.use('wall'); box(m, -w, w, DEEP, 0, -d, -.7)
    xs = np.linspace(-8, 8, 7)
    front(m, -w, w, -16, 0, [arched(x, -14, 1.5, 11.5, 6 if hi else 3) for x in xs], .7, lit=(4,), hi=hi)
    m.use('wall'); quad(m, -w, DEEP, w, -16, 0)
    for s in (-1, 1): m.slab((s * w - .05, DEEP, -.7), (s * w + .05, 0, 0))
    m.use('trim'); band(m, rect(-w, w, -d, 0), cornice(.9, .6, hi), 0); band(m, rect(-w, w, -d, 0), ledge(.8, .6), -15.5)
    m.slab((-w, 0, -.5), (w, 1.0, 0))
    if hi:
        for x in xs: m.slab((x - .75, -7, -.7), (x + .75, -6.8, -.4))


def slab(m, hi):
    """A tall slab reaching toward +X from x = 0. Its pale flank runs back under two heavy ledges;
    a darker pier closes the front and a taller stage rises behind. A temple may stand at (6, 0, -12)."""
    w, d = 20., 26.
    plan = rect(0, w, -d, 0)
    m.use('wall'); body(m, plan, DEEP, -3, top=False)
    m.prism([(0, -3), (w, -3), (w, 0), (2.5, 0)], -d, 0)
    m.use('pale')
    G = [[(-.05, y, z) for z in np.linspace(-d + 1, -1.5, 6)] for y in np.linspace(-40, -6, 10)]
    m.grid(G)
    m.use('trim')
    for y in (-5, -12): band(m, plan, cornice(2.0, 1.6, hi), y)
    band(m, plan, cornice(1.6, 1.2, hi), -40)
    m.slab((-.4, -40, -1.6), (.6, -3, .2))
    # the pier before it and the stage behind
    m.use('wall'); box(m, 7, w + 4, DEEP, 8, -6, 3)
    m.prism([(7, 8), (w + 4, 8), (w + 4, 14), (11, 14)], -6, 3)
    box(m, 13, w + 8, DEEP, 60, -d, -6)
    m.use('trim')
    band(m, rect(7, w + 4, -6, 3), cornice(1.6, 1.2, hi), 8); band(m, rect(7, w + 4, -6, 3), cornice(1.6, 1.0, hi), -40)
    m.slab((6.8, -40, 2.7), (7.4, 7, 3.2))
    if hi:
        for z in np.arange(-d + 2, -7, 4): m.slab((12.6, 0, z - .4), (13.1, 60, z + .4))


def temple(m, hi):
    """An open ring of columns under a dome, 3.2 in radius, standing on y = 0."""
    k = 24 if hi else 12; n = 10 if hi else 8
    m.use('trim'); m.lathe([(4.0, 0), (4.0, 1.2), (4.2, 1.3), (4.2, 1.6), (3.7, 1.7), (0, 1.7)], k)
    for i in range(n):
        a = (i + .5) / n * TAU
        with m.at(move(3.2 * math.cos(a), 1.7, 3.2 * math.sin(a))):
            m.lathe([(.42, 0), (.42, .3), (.3, .4), (.26, 4.2), (.42, 4.5), (.45, 4.7)], 8 if hi else 5)
    m.lathe([(0, 6.4), (3.6, 6.4), (3.6, 7.1), (3.95, 7.3), (3.95, 7.6), (3.5, 7.7)], k)
    m.use('roof')
    prof = [(3.5 * math.cos(a), 7.7 + 3.8 * math.sin(a)) for a in np.linspace(0, PI / 2 * .92, 10 if hi else 5)]
    m.lathe(prof, k)
    if hi:
        for i in range(n):
            a = i / n * TAU; m.tube([(math.cos(a) * r * 1.01, y, math.sin(a) * r * 1.01) for r, y in prof], .09, 4)
    m.lathe([(.6, 11.3), (.6, 12.3), (.8, 12.4), (.5, 12.8), (.12, 13.2), (.04, 15.5), (0, 15.6)], 8)


def monolith(m, hi):
    """A plain tower 16 square, banded near the top and crowned by a small turret."""
    w = 8.
    m.use('wall'); box(m, -w, w, DEEP - 30, 0, -w, w, 8)
    m.use('trim')
    band(m, rect(-w, w, -w, w), ledge(.5, .3), 0)
    band(m, rect(-w, w, -w, w), cornice(1.2, .7, hi), -9)
    band(m, rect(-w, w, -w, w), ledge(.8, .4), -24)
    band(m, rect(-w, w, -w, w), ledge(.8, .4), -40)
    for yaw in (0, PI / 2, -PI / 2):
        with side(m, math.sin(yaw) * w, math.cos(yaw) * w, yaw):
            for i, x in enumerate((-5, -1.7, 1.7, 5)):
                m.use('dark')
                for y0, y1 in ((-22.5, -11.5), (-38.5, -26), (-70, -42)): quad(m, x - .4, y0, x + .4, y1, .04)
                if hi:
                    m.use('trim')
                    for y in np.arange(-21, -12, 3.5): m.slab((x - .45, y, 0), (x + .45, y + .5, .12))
            m.use('glow')
            for x, y in ((-5, -13.6), (1.7, -47)): quad(m, x - .4, y, x + .4, y + 1.8, .07)
    m.use('wall'); box(m, -1.8, 1.8, 0, 8, -1.8, 1.8)
    m.prism([(-1.8, 8), (1.8, 8), (.9, 10), (-.9, 10)], -1.8, 1.8)
    m.use('trim'); band(m, rect(-1.8, 1.8, -1.8, 1.8), ledge(.5, .35), 7.6)
    m.slab((-.8, 9.5, -.8), (.8, 11.5, .8)); m.cyl((0, 11.5, 0), (0, 15, 0), .5, 8, .08)


def far(m, hi):
    """A stepped tower for the distance, 20 square."""
    m.use('wall')
    box(m, -10, 10, DEEP - 40, -30, -10, 10, 30); box(m, -7, 7, -30, -10, -7, 7, 30); box(m, -4, 4, -10, 0, -4, 4, 30)
    m.use('roof')
    band(m, rect(-4, 4, -4, 4), [(0, 0), (-3.6, 9)], 0, cap=True)
    m.cyl((0, 8, 0), (0, 16, 0), .4, 5, .05)


def coach(m, hi):
    """A wooden coach of the elevated line, 15 long, running along X on y = 0. Narrow windows with lights above."""
    L, W, F = 6.6, 1.4, 1.1
    m.use('iron'); m.slab((-7.4, F - .3, -W), (7.4, F, W))
    m.slab((-7.6, -.4, -W + .2), (7.6, F - .3, W - .2)); m.slab((-7.7, F, -.9), (7.7, F + 2.6, .9))
    m.slab((-2.5, .45, -.9), (2.5, F - .3, .9))
    for s in (-1, 1):
        m.slab((s * 4.8 - 1.3, .3, -1.0), (s * 4.8 + 1.3, F - .3, 1.0))
        for dx in (-.9, .9): m.cyl((s * 4.8 + dx, .42, -1.05), (s * 4.8 + dx, .42, 1.05), .42, 10 if hi else 6)
        # end platform and gate
        for z in (-W + .05, W - .05):
            m.slab((s * 7.35 - .04, F, z - .04), (s * 7.35 + .04, F + 2.4, z + .04))
            m.slab((s * L, F + .95, z - .03), (s * 7.35, F + 1.02, z + .03))
            if hi:
                for i in range(4): x = s * (L + .15 + i * .18); m.slab((x - .015, F, z - .015), (x + .015, F + .95, z + .015))
    n = 14; pitch = 2 * L / n
    for s in (1, -1):
        with m.at(chain(move(0, 0, s * W), rot('y', 0 if s > 0 else PI))):
            holes, lit = [], []
            for i in range(n):
                x = -L + (i + .5) * pitch
                holes += [square(x, F + 1.05, .42, .85), square(x, F + 2.1, .42, .26)]
                h = (i * 2654435761 + (s > 0) * 977) % 1000 / 1000
                if h < .6: lit.append(2 * i)
                if h > .3: lit.append(2 * i + 1)
                if hi and h < .3: m.use('wood'); m.slab((x - .21, F + 1.6 + h, -.08), (x + .21, F + 1.9, -.04))
            front(m, -L, L, F, F + 2.6, holes, .12, 'wood', lit, hi)
            m.use('wood'); m.slab((-L, F + .9, 0), (L, F + 1.0, .06))
            if hi:
                for i in range(n + 1): x = -L + i * pitch; m.slab((x - .05, F, 0), (x + .05, F + 2.6, .04))
    m.use('wood')
    for s in (-1, 1): m.slab((s * L - .05, F, -W), (s * L + .05, F + 2.6, W))
    # roof with a clerestory
    m.use('roof')
    prof = [(-W - .12, F + 2.6), (W + .12, F + 2.6), (W + .12, F + 2.7), (W * .8, F + 2.85), (.75, F + 2.95), (.75, F + 3.3), (.85, F + 3.32), (.5, F + 3.45), (0, F + 3.5),
            (-.5, F + 3.45), (-.85, F + 3.32), (-.75, F + 3.3), (-.75, F + 2.95), (-W * .8, F + 2.85), (-W - .12, F + 2.7)]
    with m.at(rot('y', PI / 2)): m.prism(prof, -7.5, 7.5)


def trestle(m, hi):
    """Heavy framing under the line: two massive piers 10 apart under a deep head beam. The gap is centred on x = 0."""
    g, top = 5., 19.
    for s in (-1, 1):
        with m.at(scale(s, 1, 1)):
            m.use('wall'); box(m, g, g + 10, -10, top + 1, -1.5, 1.5, 3)
            m.use('trim')
            m.slab((g - .2, -10, -1.7), (g + .6, top, 1.7), .05 if hi else 0)
            for y in (5, 16.5): band(m, rect(g - .2, g + 10, -1.7, 1.7), ledge(.5, .25), y)
            m.prism([(g, top - 1.4), (g, top), (g - 1.2, top)], -.8, .8)
            if hi:
                m.use('iron')
                for y in np.arange(4, top - 1, .7): m.stud((g + .2, y, 1.7), r=.07)
    m.use('wall'); m.slab((-g - 10, top, -1.6), (g + 10, top + 2, 1.6))
    m.use('iron'); m.ibeam((-g - 1, top - .2, 1.2), (g + 1, top - .2, 1.2), .5, .7, .08)


def board(m, hi):
    """The bare frame of a rooftop hoarding on a low house, 12 wide, standing on y = 0."""
    m.use('wall'); box(m, -7, 7, DEEP, 0, -10, 0)
    m.use('trim')
    for x in np.linspace(-6, 6, 7): m.slab((x - .35, -30, -.1), (x + .35, -1, .4))
    band(m, rect(-7, 7, -10, 0), cornice(1.0, .6, hi), 0)
    m.use('pale'); m.slab((-6, 1.5, -1.2), (6, 6.5, -1.0))
    m.use('iron')
    for x in np.linspace(-6, 6, 4): m.slab((x - .12, 0, -1.3), (x + .12, 6.7, -.9))
    for y in (1.5, 6.5): m.slab((-6.1, y - .12, -1.3), (6.1, y + .12, -.9))
    # lattice rising above
    xs = np.linspace(-5, 5, 6 if hi else 4)
    for x in xs:
        m.beam((x, 6.5, -1.2), (x, 11.5, -1.2), .15, .15, caps=False); m.beam((x, 0, -6), (x, 11.5, -1.2), .15, .15, caps=False)
    for y in (8.2, 9.9, 11.5): m.beam((-5, y, -1.2), (5, y, -1.2), .13, .13, caps=False)
    if hi:
        for a, b in zip(xs[:-1], xs[1:]):
            m.beam((a, 6.6, -1.2), (b, 11.5, -1.2), .09, .09, caps=False); m.beam((b, 6.6, -1.25), (a, 11.5, -1.25), .09, .09, caps=False)
    for x in (-3.5, 0, 3.5):
        m.use('iron'); m.beam((x, 6.6, -1), (x, 7.4, .4), .08, .08)
        m.use('glow'); m.ball((x, 7.3, .45), .22, 6)


# ---------------------------------------------------------------- round the hotel
def chimney(m, hi, x=0., y=0., z=0., h=6., w=.8):
    m.use('wall'); m.slab((x - w, y - 2, z - w * .7), (x + w, y + h, z + w * .7), .05 if hi else 0)
    m.use('trim'); band(m, rect(x - w, x + w, z - w * .7, z + w * .7), cornice(.7, .35, hi), y + h)
    m.use('dark'); m.slab((x - w * .6, y + h - .1, z - w * .4), (x + w * .6, y + h + .08, z + w * .4))


def eaves(m, hi):
    """A dark house 16 wide under a great overhanging cornice, with deep shadowed openings."""
    w, d = 8., 14.
    m.use('wall'); box(m, -w, w, DEEP, 0, -d, -1.2)
    xs = (-5, 0, 5)
    holes = [square(x, y, 3.0, 4.2) for y in (-8, -15, -22) for x in xs]
    front(m, -w, w, -26, 0, holes, 1.2, lit=(4,), hi=hi)
    m.use('wall'); quad(m, -w, DEEP, w, -26, 0)
    for s in (-1, 1): m.slab((s * w - .1, DEEP, -1.2), (s * w + .1, 0, 0))
    m.use('trim')
    band(m, rect(-w, w, -d, 0), [(-.3, -2.4), (.3, -2.4), (.4, -2.2), (.4, -1.6), (1.6, -1.2), (2.0, -1.0), (2.0, -.3), (2.3, -.2), (2.3, .2), (-.3, .3)], 0)
    for y in (-9.5, -16.5, -23.5): band(m, rect(-w, w, -d, 0), ledge(.8, .7), y)
    for x in (-7.5, -2.5, 2.5, 7.5):
        m.slab((x - .5, -26, -.1), (x + .5, -2.3, .5), .06 if hi else 0)
        if hi: m.slab((x - .3, -3.6, 0), (x + .3, -1.3, 1.3))
    m.use('roof'); band(m, rect(-w, w, -d, 0), [(0, .2), (-4, 3.5)], 0, cap=True)


def barrel(m, hi):
    """A house 14 wide with a ribbed mansard, a barrel vault over it and tall chimneys at its corners."""
    w, d = 7., 12.
    m.use('wall'); box(m, -w, w, DEEP, 0, -d, -.5)
    holes = [square(x, y, 1.8, 3.4) for y in (-6, -12, -18) for x in (-4, 0, 4)]
    front(m, -w, w, -22, 0, holes, .5, lit=(5,), hi=hi)
    m.use('wall'); quad(m, -w, DEEP, w, -22, 0)
    for s in (-1, 1): m.slab((s * w - .1, DEEP, -.5), (s * w + .1, 0, 0))
    m.use('trim'); band(m, rect(-w, w, -d, 0), cornice(1.2, .9, hi), 0)
    for x in (-6, -2, 2, 6): m.slab((x - .35, -22, -.1), (x + .35, -1.2, .3))
    for y in (-7.5, -13.5): band(m, rect(-w, w, -d, 0), ledge(.5, .4), y)
    # mansard
    m.use('roof'); band(m, rect(-w + .2, w - .2, -d + .2, -.2), [(0, 0), (-2.2, 5)], 0, cap=True)
    if hi:
        for x in np.arange(-w + 2.6, w - 2.5, .9): m.beam((x, 0, -.15), (x, 5, -2.35), .12, .16, caps=False)
        for z in np.arange(-d + 2.6, -2.5, .9):
            for s in (-1, 1): m.beam((s * (w - .15), 0, z), (s * (w - 2.35), 5, z), .12, .16, caps=False)
    m.use('trim'); band(m, rect(-w + 2.4, w - 2.4, -d + 2.4, -2.4), ledge(.5, .4), 5.2)
    # barrel vault running along X
    R = (d - 4.8) / 2; n = 14 if hi else 6
    prof = [(R * math.cos(a), 5.2 + R * .8 * math.sin(a)) for a in np.linspace(0, PI, n + 1)]
    m.use('roof')
    with m.at(chain(move(0, 0, -d / 2), rot('y', PI / 2))):
        m.prism(prof, -w + 2.4, w - 2.4)
        if hi:
            for z in np.linspace(-w + 2.6, w - 2.6, 7): m.bar(xy([(a * 1.02, 5.2 + (b - 5.2) * 1.02) for a, b in prof], z), .14, .2)
    chimney(m, hi, w - .6, 0, -.8, 9, .9); chimney(m, hi, -w + .6, 0, -.8, 7, .9); chimney(m, hi, w - .6, 0, -d + 1, 8, .8)


def block(m, hi):
    """A plain rendered block 12 wide with a parapet, vents and a hood on its roof."""
    w, d = 6., 14.
    m.use('stone'); box(m, -w, w, DEEP, 0, -d, 0, 4)
    m.use('trim'); band(m, rect(-w, w, -d, 0), cornice(.9, .6, hi), 0); band(m, rect(-w, w, -d, 0), ledge(.4, .25), -9)
    m.use('stone')
    for a, b in (((-w, 0, -.4), (w, 1.0, 0)), ((-w, 0, -d), (w, 1.0, -d + .4)), ((-w, 0, -d), (-w + .4, 1.0, 0)), ((w - .4, 0, -d), (w, 1.0, 0))): m.slab(a, b)
    m.slab((-3, 0, -10), (1.5, 3.2, -6))
    m.use('trim'); band(m, rect(-3, 1.5, -10, -6), ledge(.4, .3), 3.2)
    m.use('iron')
    for x, z in ((3.5, -3), (-3.5, -3.5), (3.5, -9)):
        m.tube(fillet([(x, 0, z), (x, 2.6, z), (x + 1.0, 2.6, z), (x + 1.0, 2.1, z)], .5, 4 if hi else 2), .35, 10 if hi else 6)
    m.slab((-1, 0, -4), (1.2, 1.4, -2.5))
    for i, (x, y) in enumerate(((-3, -5), (3, -5), (-3, -13), (3, -13))):
        m.use('glow' if i == 2 else 'dark'); quad(m, x - .7, y, x + .7, y + 2.6, .04)
        m.use('trim'); m.slab((x - .9, y - .25, 0), (x + .9, y, .25))


def loggia(m, hi):
    """A house 18 wide crowned by an open loggia of round arches, with ball-topped posts."""
    w, d = 9., 14.; k = 10 if hi else 5
    m.use('wall'); box(m, -w, w, DEEP, 0, -d, -.5)
    holes = [arched(x, y, 2.0, 4.0, 6 if hi else 3) for y in (-7, -14, -21) for x in (-6, -2, 2, 6)]
    front(m, -w, w, -25, 0, holes, .5, lit=(2, 7), hi=hi)
    m.use('wall'); quad(m, -w, DEEP, w, -25, 0)
    for s in (-1, 1): m.slab((s * w - .1, DEEP, -.5), (s * w + .1, 0, 0))
    m.use('trim'); band(m, rect(-w, w, -d, 0), cornice(1.4, 1.0, hi), 0)
    for y in (-8.5, -15.5): band(m, rect(-w, w, -d, 0), ledge(.5, .4), y)
    # the loggia
    m.use('wall'); box(m, -w + 3, w - 3, 0, 6, -d + 3, -3)
    arches = [arched(x, .8, 2.8, 4.4, k) for x in (-6.3, -2.1, 2.1, 6.3)]
    m.use('trim'); m.prism([(-w + .3, 0), (w - .3, 0), (w - .3, 6), (-w + .3, 6)], -1.0, -.3, holes=arches)
    for s in (-1, 1):
        with side(m, s * (w - .3), -d / 2, s * PI / 2): m.prism([(-d / 2 + .3, 0), (d / 2 - .3, 0), (d / 2 - .3, 6), (-d / 2 + .3, 6)], -.7, 0, holes=[arched(x, .8, 2.8, 4.4, k) for x in (-4.2, 0, 4.2)])
    m.use('glow'); quad(m, -3.2, 1, -1.0, 4.6, -2.95)
    m.use('trim'); band(m, rect(-w + .3, w - .3, -d + .3, -.3), cornice(.8, .6, hi), 6.6, cap=True)
    m.use('roof'); band(m, rect(-w + .6, w - .6, -d + .6, -.6), [(0, 0), (-1.2, 1.8), (-3, 3), (-5.5, 3.6)], 6.6, cap=True)
    m.use('trim')
    for x in (-w + .6, w - .6):
        for z in (-.6, -d + .6):
            m.slab((x - .6, 0, z - .6), (x + .6, 8, z + .6)); m.ball((x, 8.6, z), .7, 12 if hi else 6)


def stackhouse(m, hi):
    """A low roof crowded with chimneys and a water tank, 14 wide."""
    w, d = 7., 12.
    m.use('wall'); box(m, -w, w, DEEP, 0, -d, 0)
    m.use('trim'); band(m, rect(-w, w, -d, 0), cornice(1.0, .7, hi), 0)
    m.use('wall'); m.slab((-w, 0, -.5), (w, 1.2, 0)); m.slab((w - .5, 0, -d), (w, 1.2, 0)); m.slab((-w, 0, -d), (-w + .5, 1.2, 0))
    for i, x in enumerate((-4.5, -1.5, 1.5, 4.5)):
        for j, y in enumerate((-5.5, -11.5)):
            m.use('glow' if (i, j) == (1, 1) else 'dark'); quad(m, x - .8, y, x + .8, y + 3, .04)
            m.use('trim'); m.slab((x - 1, y - .3, 0), (x + 1, y, .3))
    chimney(m, hi, 5.5, 0, -1.5, 5, 1.0); chimney(m, hi, -5, 0, -9, 6.5, 1.1); chimney(m, hi, 5.5, 0, -9.5, 4, .8)
    m.use('iron')
    for sx in (-1, 1):
        for sz in (-1, 1): m.beam((-1 + sx * 1.6, 0, -6 + sz * 1.6), (-1 + sx * 1.4, 3, -6 + sz * 1.4), .2, .2)
    with m.at(move(-1, 3, -6)):
        m.use('wood'); m.lathe([(0, 0), (2.3, 0), (2.2, 3.6)], 16 if hi else 8)
        m.use('roof'); m.lathe([(2.5, 3.6), (0, 5.2)], 16 if hi else 8)
        if hi:
            m.use('iron')
            for y in (.6, 1.8, 3.0): m.lathe([(2.33, y), (2.33, y + .1)], 16)


def mast(m, hi):
    """A tapering lattice mast 30 high."""
    m.use('iron'); H, n = 30., 10 if hi else 6
    P = lambda i, k: V((1 if k in (0, 1) else -1), 0, (1 if k in (0, 3) else -1)) * (3.2 - 2.6 * i / n) + V(0, H * i / n, 0)
    for k in range(4):
        m.beam(P(0, k), P(n, k), .25, .25, caps=False)
        for i in range(n):
            m.beam(P(i, k), P(i + 1, (k + 1) % 4), .12, .12, caps=False); m.beam(P(i + 1, k), P(i + 1, (k + 1) % 4), .12, .12, caps=False)
            if hi: m.beam(P(i, (k + 1) % 4), P(i + 1, k), .12, .12, caps=False)
    m.cyl((0, H, 0), (0, H + 7, 0), .14, 6, .04)


PIECES = [(shoulder, 5), (house, 3), (arcade, 3), (slab, 5), (temple, 2.5), (monolith, 4), (far, 5), (coach, .8), (trestle, 2), (board, 2.5),
          (eaves, 3), (barrel, 3), (block, 3), (loggia, 3), (stackhouse, 3), (mast, 1)]


def main():
    reset()
    K = Kit(['wall', 'trim', 'pale', 'stone', 'roof', 'dark', 'glow', 'iron', 'wood'])
    for f, dist in PIECES: K.piece(f.__name__, f, dist, 12, sharp=35)
    K.save('masses')
    if 'preview' in sys.argv:
        x = 0
        for o in K.objs:
            v = verts(o); lo, hi = v.min(0), v.max(0); o.location = (x - lo[0], 0, 0); x += hi[0] - lo[0] + 4
        preview(f'{WORK}/masses_prev.png', (x / 2 + 60, 30, 260), (x / 2, -5, 0), 35, (1600, 600), 8)


main()
