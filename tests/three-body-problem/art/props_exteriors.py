"""Street furniture, machinery and country things for the outdoor sets. Built through models.py."""
import math, random
import numpy as np
from craft import at, fine, sweep, pipe, rod, revolve, circle, rect, spline, cushion, surf, bolts, planks, cloth

REG = {}
TAU = math.tau


def model(name=None, ao=.6):
    def deco(f):
        REG.setdefault('ext', []).append((name or 'ex' + f.__name__, ao, f)); return f
    return deco


def bx(m, mat, c, s, b=.01, **k): return m.box(mat, c, s, b, seg=1, **k)
def yc(m, mat, x, y, z, r, h, n=12, r2=None, **k): return m.cyl(mat, (x, y, z), (x, y + h, z), r, r2, n, **k)


def tyre(m, x, y, z, r, w, hub='dove', n=20):
    s = 1 if x >= 0 else -1; ax = 'x' if s > 0 else '-x'
    m.lathe('rubber', [(r * .55, -w / 2), (r * .9, -w / 2), (r, -w * .35), (r, w * .35), (r * .9, w / 2), (r * .55, w / 2)], (x, y, z), ax, n)
    m.lathe(hub, [(0, w * .2), (r * .2, w * .3), (r * .3, w * .1), (r * .5, w * .15), (r * .58, w * .4), (r * .58, -w * .3), (0, -w * .3)], (x, y, z), ax, n)


# ---------------------------------------------------------------- street
@model()
def lantern(m):
    """Cast-iron lantern post of the kind around old Beijing squares."""
    revolve(m, 'castiron', [(0, 0), (.24, 0), (.24, .08), (.2, .12), (.18, .5), (.2, .55), (.14, .65), (.1, .8), (.07, 1.0), (.055, 3.3), (.09, 3.35), (.09, 3.42), (.06, 3.5), (.12, 3.6), (0, 3.62)], n=16)
    with fine(m):
        for i in range(8):
            a = i / 8 * TAU; m.cyl('castiron', (math.sin(a) * .185, .14, math.cos(a) * .185), (math.sin(a) * .185, .48, math.cos(a) * .185), .015, n=5)
    revolve(m, 'warmlamp', [(.1, 3.62), (.2, 4.05), (.2, 4.1)], n=6, smooth=0)
    for i in range(6):
        a = i / 6 * TAU; m.cyl('castiron', (math.sin(a) * .105, 3.6, math.cos(a) * .105), (math.sin(a) * .21, 4.1, math.cos(a) * .21), .012, n=4)
    revolve(m, 'castiron', [(0, 4.1), (.27, 4.1), (.27, 4.13), (.12, 4.28), (.05, 4.32), (.06, 4.38), (0, 4.5)], n=6, smooth=0)


@model()
def huadeng(m):
    """Clustered globe lamp of the avenues."""
    revolve(m, 'marble', [(0, 0), (.5, 0), (.5, .2), (.42, .3), (.4, 1.0), (.46, 1.1), (.3, 1.3), (0, 1.3)], n=16)
    revolve(m, 'sheet', [(0, 1.3), (.16, 1.3), (.1, 7.5), (.14, 7.6), (0, 7.7)], n=12)
    for ring, (r, y, n) in enumerate(((1.3, 7.2, 6), (.7, 8.0, 4))):
        for i in range(n):
            a = i / n * TAU + ring * .4; c, s = math.cos(a), math.sin(a)
            pipe(m, 'sheet', [(0, y - .8, 0), (c * r * .6, y - .7, s * r * .6), (c * r, y - .2, s * r)], .035, 6)
            revolve(m, 'warmlamp', [(0, 0), (.12, .03), (.24, .2), (.22, .42), (.1, .52), (0, .54)], (c * r, y - .25, s * r), 10)
    revolve(m, 'warmlamp', [(0, 0), (.14, .03), (.28, .24), (.25, .5), (.1, .6), (0, .62)], (0, 8.5, 0), 10); yc(m, 'sheet', 0, 7.6, 0, .05, 1.0, 6)


@model()
def bin(m):
    """Twin sorting bins in stainless steel."""
    bx(m, 'dark', (0, .04, 0), (1.0, .08, .45))
    for i, col in enumerate(('green', 'blue')):
        x = -.25 + i * .5
        m.box('stainless', (x, .5, 0), (.46, .86, .42), .03)
        m.box(col, (x, .98, 0), (.48, .12, .44), .04); bx(m, 'void', (x, .8, .212), (.26, .1, .01), 0)
        bx(m, col, (x, .5, .212), (.3, .3, .006), 0)
    m.cyl('dark', (0, .95, -.1), (0, 1.08, -.1), .01, n=5)


@model()
def guardrail(m):
    """Three metres of white and blue pedestrian railing along x."""
    for x in (-1.5, 1.5):
        bx(m, 'concrete', (x, .1, 0), (.3, .2, .5), .03); yc(m, 'white', x, .2, 0, .04, 1.0, 8); m.ball('blue', (x, 1.22, 0), .06, 8)
    for y in (.35, 1.1): m.cyl('white', (-1.5, y, 0), (1.5, y, 0), .025, n=6)
    for i in range(19):
        x = -1.35 + i * .15; m.cyl('blue' if i % 6 == 3 else 'white', (x, .35, 0), (x, 1.1, 0), .012, n=4, cap=False)
    bx(m, 'blue', (0, .75, 0), (.8, .3, .04), .005)


@model()
def cone(m):
    bx(m, 'rubber', (0, .02, 0), (.38, .04, .38), .01)
    for (a, b, mat) in ((0, .3, 'orange'), (.3, .45, 'white'), (.45, .6, 'orange'), (.6, .75, 'white'), (.75, 1, 'orange')):
        R = lambda t: .14 - .11 * t
        yc(m, mat, 0, .04 + a * .66, 0, R(a), (b - a) * .66, 14, R(b), cap=b == 1)


@model()
def jersey(m):
    """Concrete road barrier, 3 m along x."""
    sec = [(-.3, 0), (.3, 0), (.3, .08), (.16, .32), (.09, .85), (-.09, .85), (-.16, .32), (-.3, .08)]
    m.extrude('concrete', sec, 2.96, plane='zy', bevel=.02)
    for s, f in ((1, '+z'), (-1, '-z')):
        for x in (-1, 0, 1): m.decal('hazard', (x, .6, s * .124), .6, .3, f, rot=(-7.5, 0, 0))


@model()
def planter(m):
    revolve(m, 'concrete', [(0, 0), (.45, 0), (.6, .5), (.65, .52), (.65, .62), (.56, .62), (.54, .55), (0, .55)], n=20)
    R = random.Random(3)
    for i in range(16):
        a = R.random() * TAU; r = R.random() * .4
        m.rock('leaf' if i % 2 else 'leaf2', (math.cos(a) * r, .7 + R.random() * .25, math.sin(a) * r), (.22, .18, .22), i, 1, .4)
    with fine(m):
        for i in range(24):
            a = R.random() * TAU; r = R.random() * .5; m.ball(R.choice(['signal', 'mustard', 'signal']), (math.cos(a) * r, .95 + .2 * (1 - r * 2) + R.random() * .08, math.sin(a) * r), .045, 6)


@model()
def cabinet(m):
    """Street-side electrical cabinet."""
    bx(m, 'concrete', (0, .1, 0), (1.4, .2, .7), .02); m.box('dove', (0, .95, 0), (1.2, 1.5, .55), .02); bx(m, 'dove', (0, 1.73, 0), (1.3, .06, .65))
    for s in (-1, 1):
        bx(m, 'dove', (s * .29, .95, .28), (.56, 1.4, .02), .005); m.decal('vent', (s * .29, .5, .291), .36, .24)
        bx(m, 'dark', (s * .06, 1.0, .3), (.02, .14, .03), .003)
    m.decal('warn', (.29, 1.3, .291), .2, .2); m.decal('stencil', (-.29, 1.3, .291), .3, .15)


@model()
def signal(m):
    """Traffic signal on a cantilever reaching along +x."""
    yc(m, 'concrete', 0, 0, 0, .3, .3, 10); yc(m, 'sheet2', 0, .3, 0, .14, 6.2, 10, .1)
    m.cyl('sheet2', (0, 6, 0), (6, 6.2, 0), .08, .05, 8); m.cyl('sheet2', (0, 6.5, 0), (3.5, 6.1, 0), .02, n=4)
    for x in (3.2, 5.4):
        bx(m, 'trim', (x, 5.5, .1), (.4, 1.1, .3), .03)
        for i, c in enumerate(('lred', 'amberlens', 'taillens')):
            y = 5.85 - i * .35; m.cyl(c if i == 0 else 'taillens', (x, y, .25), (x, y, .27), .13, n=12); bx(m, 'trim', (x, y + .15, .35), (.32, .02, .2), 0)


@model()
def bricks(m):
    """A pallet of stacked bricks with a few spilled."""
    R = random.Random(5)
    planks(m, 'timber', (0, .1, 0), 1.2, 1.0, .03, 6)
    for x in (-.5, 0, .5): bx(m, 'timber2', (x, .045, 0), (.08, .09, 1.0), .005)
    for j in range(9):
        for i in range(5):
            for k in range(2):
                if j > 6 and R.random() < .4: continue
                o = bx(m, 'terracotta', (-.48 + i * .24, .15 + j * .065, -.24 + k * .48), (.23, .06, .46), .004, rot=(0, R.uniform(-1, 1), 0))
                m.tint(o, R.uniform(.75, 1.15))
    for i in range(7): m.tint(bx(m, 'terracotta', (R.uniform(.7, 1.3), .03, R.uniform(-.6, .6)), (.24, .06, .115), .005, rot=(0, R.uniform(0, 180), 0)), R.uniform(.7, 1.1))


@model()
def pipes(m):
    """Stacked concrete culvert pipes."""
    for i, (x, y) in enumerate(((-1.25, .62), (0, .62), (1.25, .62), (-.62, 1.68), (.62, 1.68))):
        m.lathe('concrete', [(.5, -1.2), (.62, -1.2), (.62, 1.0), (.68, 1.05), (.68, 1.2), (.56, 1.2), (.56, 1.05), (.5, 1.0), (.5, -1.2)], (x, y, (i % 2) * .15), 'z', 20)
    for s in (-1, 1): m.extrude('timber', [(s * 1.7, 0), (s * 2.0, 0), (s * 1.85, .2)], .6, plane='xy')


@model()
def rebar(m):
    R = random.Random(2)
    for z in (-2, 0, 2): bx(m, 'timber', (0, .06, z), (1.4, .12, .12))
    for i in range(40):
        x = R.uniform(-.5, .5); y = .14 + R.random() * .2 * (1 - abs(x)); o = R.uniform(-.3, .3)
        m.cyl('rust', (x, y, -3 + o), (x + R.uniform(-.05, .05), y, 3 + o), .014, n=4)


@model()
def hoarding(m):
    """Six metres of blue site hoarding along x."""
    n = 60; u = np.linspace(0, 1, n * 2 + 1)
    P = np.array([[((t - .5) * 6, y, .02 if (i // 1) % 4 < 2 else -.02) for i, t in enumerate(u)] for y in (.15, 2.4)])
    surf(m, 'blue', P, two=True, smooth=0)
    for y in (.15, 2.4): bx(m, 'white', (0, y, 0), (6, .1, .08), .005)
    for x in (-3, 0, 3): bx(m, 'white', (x, 1.25, 0), (.1, 2.5, .1), .005); bx(m, 'concrete', (x, .15, -.3), (.4, .3, .8)); rod(m, 'zinc', (x, 1.8, -.05), (x, .3, -.65), .05)
    bx(m, 'white', (0, 1.5, .03), (6, .5, .01), 0)


@model()
def cabin(m):
    """Prefabricated site office."""
    bx(m, 'sheet', (0, 1.4, 0), (6, 2.6, 3), .02)
    for y in (.15, 2.7): bx(m, 'blue', (0, y, 0), (6.1, .15, 3.1))
    for x in (-3, 3):
        for z in (-1.5, 1.5): bx(m, 'blue', (x, 1.4, z), (.12, 2.6, .12))
    with fine(m):
        for i in range(24):
            for z in (-1.505, 1.505): m.box('sheet', (-2.9 + i * .25, 1.4, z), (.05, 2.4, .02), 0)
    for x in (-1.8, 1.8):
        bx(m, 'alu', (x, 1.6, 1.52), (1.5, 1.1, .04), .005); bx(m, 'carglass', (x, 1.6, 1.545), (1.4, 1.0, .01), 0); bx(m, 'alu', (x, 1.6, 1.55), (.04, 1.0, .02), 0)
    bx(m, 'blue', (0, 1.2, 1.52), (.95, 2.05, .05), .005); bx(m, 'concrete', (0, .1, 1.9), (1.4, .2, .6))
    bx(m, 'sheet', (3.2, 2.0, .5), (.35, .55, .8)); m.decal('vent', (3.38, 2.0, .5), .6, .45, '+x')


@model()
def tricycle(m):
    """Pedicab with a load of flattened cardboard."""
    def wheel(x, z):
        m.ring('rubber', (x, .33, z), .31, .025, 'x', 20, 5); m.ring('chrome', (x, .33, z), .285, .01, 'x', 20, 4)
        with fine(m):
            for i in range(8): a = i / 8 * math.pi; m.cyl('chrome', (x, .33 + math.cos(a) * .28, z + math.sin(a) * .28), (x, .33 - math.cos(a) * .28, z - math.sin(a) * .28), .003, n=3)
    wheel(0, .9); wheel(-.5, -.6); wheel(.5, -.6)
    m.cyl('dark', (-.5, .33, -.6), (.5, .33, -.6), .02, n=6)
    pipe(m, 'slate', [(0, .33, .9), (0, .95, .7)], .02); pipe(m, 'slate', [(0, .8, .75), (0, .35, .3), (0, .8, .15)], .022); pipe(m, 'slate', [(0, .8, .75), (0, .75, .17)], .02); pipe(m, 'slate', [(0, .35, .3), (0, .45, -.1)], .025)
    pipe(m, 'chrome', [(-.3, 1.0, .6), (-.15, 1.02, .7), (.15, 1.02, .7), (.3, 1.0, .6)], .012)
    cushion(m, 'leather', (0, .86, .13), (.18, .07, .26), .03)
    planks(m, 'timber', (0, .5, -.6), .9, 1.2, .03, 5)
    for s in (-1, 1): bx(m, 'slate', (s * .45, .65, -.6), (.03, .3, 1.2), .005); bx(m, 'slate', (0, .65, -.6 + s * .6), (.9, .3, .03), .005)
    R = random.Random(4)
    for i in range(9): m.tint(bx(m, 'kraft', (R.uniform(-.05, .05), .56 + i * .07, -.6 + R.uniform(-.05, .05)), (.85, .065, 1.1), .01, rot=(0, R.uniform(-6, 6), 0)), R.uniform(.8, 1.1))
    for z in (-.9, -.3): pipe(m, 'rope', [(-.46, .6, z), (-.44, 1.17, z), (.44, 1.17, z), (.46, .6, z)], .008, 4)


@model()
def bus(m):
    """City bus, 11 m, nose toward +z."""
    L, W = 11, 2.5
    m.hull('carpaint2', [(-5.5, 1.15, .45, 2.9, 6), (-5.4, 1.25, .35, 3.05, 8), (5.3, 1.25, .35, 3.05, 8), (5.5, 1.18, .4, 2.95, 6)], n=24)
    bx(m, 'white', (0, 2.95, 0), (2.3, .3, 10.4), .1); bx(m, 'white', (0, 3.2, -1), (1.6, .25, 3), .08)
    for s in (-1, 1):
        bx(m, 'carglass', (s * 1.255, 2.05, 0), (.02, 1.15, 10.0), 0)
        for i in range(8): bx(m, 'trim', (s * 1.265, 2.05, -5 + i * 1.43), (.02, 1.15, .08), 0)
        bx(m, 'white', (s * 1.258, 1.1, 0), (.02, .25, 10.4), 0)
        for z in (3.2, -2.8): tyre(m, s * 1.12, .5, z, .5, .32)
        m.decal('headlamp', (s * .85, .8, 5.51), .45, .2); bx(m, 'taillens', (s * 1.0, 1.0, -5.51), (.2, .5, .02), 0)
    for z in (4.4, 0): bx(m, 'carglass', (-1.27, 1.5, z), (.02, 2.2, 1.2), 0); bx(m, 'trim', (-1.28, 1.5, z), (.02, 2.2, .05), 0)
    bx(m, 'carglass', (0, 1.95, 5.5), (2.2, 1.5, .03), .01); bx(m, 'dimamber', (0, 2.85, 5.5), (1.6, .22, .03), 0)
    bx(m, 'carglass', (0, 2.2, -5.5), (2.0, .9, .03), .01); bx(m, 'trim', (0, .5, 5.5), (2.4, .25, .15), .03); bx(m, 'trim', (0, .5, -5.5), (2.4, .25, .15), .03)


@model()
def taxi(m):
    """A light stand-in saloon for distant traffic."""
    m.hull('carpaint2', [(-2.2, .7, .35, .85), (-2.0, .85, .28, .95), (0, .87, .28, .95), (1.9, .84, .28, .85), (2.2, .7, .35, .7)], n=12, p=4)
    m.hull('carglass', [(-1.4, .7, .9, .95), (-.8, .68, .9, 1.42), (.4, .68, .9, 1.42), (1.1, .72, .9, .95)], n=10, p=4)
    bx(m, 'carpaint2', (0, 1.42, -.2), (1.1, .04, 1.1), .01)
    for s in (-1, 1):
        for z in (1.35, -1.35): m.cyl('rubber', (s * .7, .32, z), (s * .9, .32, z), .32, n=10)
        bx(m, 'lamp', (s * .55, .68, 2.19), (.35, .12, .04), 0); bx(m, 'tail', (s * .55, .78, -2.2), (.35, .12, .04), 0)


# ---------------------------------------------------------------- compound and campus
@model()
def gate(m):
    """Retractable scissor gate, 6 m along x."""
    bx(m, 'stainless', (3.2, .75, 0), (.6, 1.5, .5), .04); bx(m, 'signal', (3.2, 1.2, .255), (.4, .3, .01), 0); m.ball('amber', (3.2, 1.58, 0), .08, 8)
    for i in range(13):
        x = -3 + i * .5
        for z in (-.2, .2): m.cyl('stainless', (x, .1, z), (x, 1.5, z), .02, n=6)
        pipe(m, 'stainless', [(x, 1.5, -.2), (x, 1.62, 0), (x, 1.5, .2)], .02, 6)
        m.cyl('rubber', (x, .06, -.05), (x, .06, .05), .06, n=8)
        if i < 12:
            for z in (-.2, .2):
                for y in (.3, .9): m.cyl('stainless', (x, y, z), (x + .5, y + .5, z), .012, n=4); m.cyl('stainless', (x, y + .5, z), (x + .5, y, z), .012, n=4)


@model()
def goal(m):
    """Football goal with a sagging net, mouth toward +z."""
    W, H, D = 3.66, 2.44, 1.8
    for s in (-1, 1):
        yc(m, 'white', s * W, 0, 0, .06, H, 10)
        pipe(m, 'white', [(s * W, H, 0), (s * W, H, -.8), (s * W, .03, -D), (s * W, .03, 0)], .025, 6)
    m.cyl('white', (-W, H, 0), (W, H, 0), .06, n=10); m.cyl('white', (-W, .03, -D), (W, .03, -D), .025, n=6)
    def back(u, v):
        x = (u - .5) * 2 * W; y = H * (1 - v); z = -(.8 + (D - .8) * v) if v > 0 else -.8
        return np.array([x, y - .12 * math.sin(u * math.pi) * (1 - v), z - .15 * math.sin(u * math.pi) * math.sin(v * math.pi)])
    with fine(m):
        for i in range(37):
            u = i / 36; pts = [((u - .5) * 2 * W, H, 0)] + [back(u, v) for v in np.linspace(0, 1, 6)]; m.tube('linen', pts, .008, 3)
        for j in range(13): m.tube('linen', [back(u, j / 12) for u in np.linspace(0, 1, 9)], .008, 3)
        for s in (0, 1):
            for j in range(1, 12): v = j / 12; p = back(s, v); m.cyl('linen', (p[0], p[1], 0), p, .008, n=3)
            for j in range(1, 8): z = -D * j / 8; top = H if z > -.8 else H * (1 - (-z - .8) / (D - .8)); m.cyl('linen', ((s - .5) * 2 * W, 0, z), ((s - .5) * 2 * W, top, z), .008, n=3)


@model()
def hoop(m):
    """Basketball stand of the 1970s, board facing +z."""
    bx(m, 'concrete', (0, .1, -1.2), (1.2, .2, 1.2), .03)
    for s in (-1, 1):
        pipe(m, 'slate', [(s * .4, .2, -1.2), (s * .4, 2.6, -1.2), (s * .4, 3.3, -.05)], .05); pipe(m, 'slate', [(s * .4, 2.0, -1.2), (s * .4, 3.0, -.05)], .035)
        pipe(m, 'slate', [(s * .4, .2, -1.7), (s * .4, 1.6, -1.2)], .035)
    m.cyl('slate', (-.4, 1.2, -1.2), (.4, 1.2, -1.2), .03, n=6)
    bx(m, 'white', (0, 3.4, 0), (1.8, 1.05, .04), .005)
    for (x, y, w, h) in ((0, 3.6, .59, .05), (0, 3.15, .59, .05), (-.27, 3.375, .05, .45), (.27, 3.375, .05, .45)): bx(m, 'trim', (x, y, .022), (w, h, .005), 0)
    m.ring('orange', (0, 3.05, .38), .23, .012, 'y', 20, 5); bx(m, 'orange', (0, 3.05, .08), (.1, .03, .14), 0)
    with fine(m):
        for i in range(12):
            a = i / 12 * TAU; b = a + .5
            m.cyl('linen', (math.cos(a) * .23, 3.05, .38 + math.sin(a) * .23), (math.cos(b) * .14, 2.65, .38 + math.sin(b) * .14), .005, n=3)
            m.cyl('linen', (math.cos(a) * .23, 3.05, .38 + math.sin(a) * .23), (math.cos(a - .5) * .14, 2.65, .38 + math.sin(a - .5) * .14), .005, n=3)


@model()
def noticeboard(m):
    for x in (-1.3, 1.3): bx(m, 'green', (x, 1.2, 0), (.08, 2.4, .08))
    bx(m, 'green', (0, 1.6, 0), (2.7, 1.3, .1)); bx(m, 'green', (0, 2.35, .05), (3.0, .06, .5))
    R = random.Random(8)
    for i in range(6):
        for j in range(2): m.decal(R.choice(['news', 'doc', 'doc2', 'manuscript']), (-1.05 + i * .42, 1.9 - j * .58, .052), .36, .5, rot=(0, 0, R.uniform(-3, 3)))


@model()
def lion(m):
    """Guardian lion on a plinth."""
    bx(m, 'marble', (0, .1, 0), (1.0, .2, 1.5), .02); bx(m, 'marble', (0, .5, 0), (.8, .6, 1.3), .02); bx(m, 'marble', (0, .88, 0), (1.0, .16, 1.5), .03)
    for s, f in ((1, '+x'), (-1, '-x')): m.decal('carving', (s * .401, .5, 0), 1.1, .45, f)
    y = .96
    m.blob('marble', [((0, y + .35, -.25), (.3, .35, .35)), ((0, y + .7, .1), (.28, .42, .28)), ((0, y + 1.15, .25), (.3, .28, .28)), ((0, y + 1.08, .5), (.17, .12, .14)),
                      ((.17, y + .35, .35), (.1, .38, .11)), ((-.17, y + .35, .35), (.1, .38, .11)), ((.17, y + .07, .45), (.12, .08, .14)), ((-.17, y + .07, .45), (.12, .08, .14)),
                      ((.25, y + .25, -.2), (.14, .25, .3)), ((-.25, y + .25, -.2), (.14, .25, .3)), ((0, y + 1.0, .55), (.12, .03, .12), True)], .035, 3500)
    for i in range(22):
        a = i * 2.4; t = i / 22; el = -.3 + t * 1.6
        m.ball('marble', (math.cos(a) * math.cos(el) * .3, y + 1.12 + math.sin(el) * .3, .18 - abs(math.sin(a)) * .2 * math.cos(el)), .075, 8)
    for s in (-1, 1): m.ball('marble', (s * .12, y + 1.22, .48), .05, 8); m.ball('marble', (s * .24, y + 1.36, .2), (.06, .08, .04), 8)
    m.ring('marble', (0, y + .9, .15), .27, .03, 'y', 16, 5); m.ball('marble', (.2, y + .14, .62), .14, 12)


# ---------------------------------------------------------------- country
@model()
def sheaves(m):
    """Stook of bound wheat."""
    R = random.Random(1)
    for i in range(7):
        a = i / 7 * TAU
        with at(m, math.cos(a) * .45, 0, math.sin(a) * .45, ry=-math.degrees(a) + 90, rx=-18):
            revolve(m, 'stalk', [(0, 0), (.17, 0), (.09, .5), (.14, .8), (0, .85)], n=10, wob=lambda A, T: 1 + .12 * np.sin(A * 9))
            revolve(m, 'ear', [(.1, .75), (.2, .95), (.16, 1.15), (0, 1.2)], n=10, wob=lambda A, T: 1 + .2 * np.sin(A * 7 + T * 5))
            m.ring('rope', (0, .5, 0), .095, .015, 'y', 10, 4)


@model()
def scarecrow(m):
    yc(m, 'timber', 0, 0, 0, .035, 1.9, 6); m.cyl('timber', (-.8, 1.45, 0), (.8, 1.45, 0), .03, n=6)
    cushion(m, 'wool', (0, 1.2, 0), (.45, .65, .2), .08, crease=.02, taper=.1)
    for s in (-1, 1): m.limb('wool', [(s * .15, 1.45, 0), (s * .45, 1.44, 0), (s * .68, 1.4, .02)], [.1, .08, .07], 8)
    m.ball('canvas', (0, 1.72, 0), (.14, .16, .14), 12)
    revolve(m, 'straw', [(0, 2.0), (.12, 1.93), (.38, 1.8), (.37, 1.78), (0, 1.95)], n=16)
    R = random.Random(2)
    for s in (-1, 1):
        for i in range(8): m.cyl('straw', (s * .66, 1.4, 0), (s * .85, 1.4 + R.uniform(-.12, .05), R.uniform(-.08, .08)), .008, .002, 3)
    for i in range(14): a = i / 14 * TAU; m.cyl('straw', (math.cos(a) * .15, .9, math.sin(a) * .07), (math.cos(a) * .22, .7 + R.random() * .08, math.sin(a) * .12), .01, .003, 3)


@model()
def tractor(m):
    """Two-wheeled walking tractor with a trailer."""
    for s in (-1, 1):
        tyre(m, s * .45, .42, .8, .42, .2, 'signal')
        with fine(m):
            for i in range(14): a = i / 14 * TAU; bx(m, 'rubber', (s * .45, .42 + math.cos(a) * .42, .8 + math.sin(a) * .42), (.2, .04, .05), 0, rot=(math.degrees(a), 0, 0))
        pipe(m, 'slate', [(s * .15, .7, .6), (s * .3, 1.0, -.1), (s * .32, 1.05, -.5)], .025)
        tyre(m, s * .7, .36, -1.6, .36, .2, 'slate')
        for j in range(3): bx(m, 'slate', (s * .65, .7 + j * .16, -1.6), (.04, .14, 1.9), .005)
    bx(m, 'signal', (0, .75, 1.15), (.4, .45, .7), .04); bx(m, 'dark', (0, .6, .75), (.35, .4, .5), .03); bx(m, 'signal', (0, 1.05, 1.2), (.35, .15, .4), .03)
    m.cyl('dark', (.22, .7, 1.2), (.3, .7, 1.2), .2, n=14); pipe(m, 'dark', [(-.1, .95, 1.4), (-.1, 1.5, 1.4)], .025); m.cyl('lampoff', (0, 1.2, 1.3), (0, 1.2, 1.4), .08, n=10)
    rod(m, 'dark', (0, .55, .6), (0, .55, -.7), .08)
    bx(m, 'timber', (0, .6, -1.6), (1.3, .05, 1.9))
    for z in (-.65, -2.55):
        for j in range(3): bx(m, 'slate', (0, .7 + j * .16, z), (1.3, .14, .04), .005)
    cushion(m, 'leather', (0, .95, -.55), (.4, .08, .3), .03)
    for i in range(3): cushion(m, 'canvas', (-.3 + (i % 2) * .6 - (i // 2) * -.3, .78 + (i // 2) * .28, -1.7), (.55, .3, .9), .12, seed=i, rot=(0, i * 7, 0))


@model()
def millstone(m):
    revolve(m, 'fieldstone', [(0, 0), (.5, 0), (.55, .5), (1.0, .55), (1.05, .62), (1.05, .72), (.95, .75), (0, .75)], n=24)
    m.lathe('fieldstone', [(0, -.3), (.3, -.3), (.33, -.27), (.33, .27), (.3, .3), (0, .3)], (.5, 1.08, 0), 'x', 18)
    yc(m, 'timber', 0, .75, 0, .05, .5, 8); m.cyl('timber', (0, 1.08, 0), (1.6, 1.08, 0), .04, n=6)
    for z in (-.4, .4): rod(m, 'timber', (.9, 1.08, z), (.9, 1.08, 0), .06)


@model()
def vat(m):
    """Glazed water vat with a wooden lid."""
    revolve(m, 'chitin2', [(0, 0), (.28, 0), (.42, .35), (.46, .65), (.44, .8), (.47, .82), (.47, .86), (.42, .86), (.4, .8), (0, .78)], n=24, smooth=70)
    with at(m, .08, .88, 0, rz=3):
        yc(m, 'timber', 0, 0, 0, .46, .03, 20); bx(m, 'timber2', (0, .05, 0), (.6, .04, .06))


@model()
def tools(m):
    """Hoe, shovel and carrying pole with baskets, leaning toward -z."""
    m.cyl('timber', (-.5, 0, .2), (-.45, 1.6, -.2), .018, n=6); m.extrude('castiron', [(0, 0), (.2, -.02), (.22, .12), (0, .1)], .01, (-.45, 1.55, -.2), 'zy', .003, rot=(0, 0, 0))
    m.cyl('timber', (-.2, .3, .12), (-.15, 1.5, -.2), .018, n=6); bx(m, 'castiron', (-.2, .16, .16), (.24, .32, .015), .005, rot=(-14, 0, 0))
    for s in (0, 1):
        x = .3 + s * .9
        revolve(m, 'wicker', [(0, 0), (.2, 0), (.3, .4), (.31, .42), (.29, .42), (.19, .03), (0, .03)], (x, 0, .3), 16, wob=lambda A, T: 1 + .02 * np.sin(A * 16 + T * 30))
        for i in range(3): a = i / 3 * TAU; m.cyl('rope', (x + math.cos(a) * .3, .4, .3 + math.sin(a) * .3), (x, 1.0, .3), .006, n=3)
    sweep(m, 'bamboo', spline([(.1, .98, .3), (.75, 1.04, .3), (1.4, .98, .3)]), rect(.06, .025, .008))


@model()
def sawhorse(m):
    for x in (-.7, .7):
        for s in (-1, 1): m.cyl('timber', (x, 0, s * .4), (x, 1.1, -s * .2), .04, n=6)
    m.cyl('bark', (-1.4, .95, 0), (1.4, .95, 0), .16, .14, 12)
    for s in (-1, 1): m.decal('endgrain', (s * 1.401, .95, 0), .3 if s < 0 else .27, .3 if s < 0 else .27, '+x' if s > 0 else '-x', n=12)
    m.extrude('steel', [(-.6, 0), (.6, 0), (.5, .14), (0, .2), (-.5, .14)], .006, (.3, 1.0, 0), 'xy', 0)
    for s in (-1, 1): m.cyl('timber', (.3 + s * .6, .95, 0), (.3 + s * .62, 1.25, 0), .02, n=6)


@model()
def tent(m):
    """Canvas ridge tent of a forestry crew, 4 m deep."""
    def f(u, v):
        s = (u - .5) * 2; a = np.abs(s); sag = .08 * np.sin(v * math.pi * 2) ** 2
        return np.stack([s * 1.6, 2.3 * (1 - a) ** 1.15 - sag * (1 - a) + .02 * np.sin(v * 40) * a, (v - .5) * 4], -1)
    m.tint(cloth(m, 'canvas', f, 16, 16), (.62, .62, .48))
    m.tint(m.mesh('canvas', [(-1.6, 0, -2), (1.6, 0, -2), (0, 2.3, -2)], [(0, 1, 2)], two=True, smooth=0), (.55, .55, .42))
    m.tint(m.mesh('canvas', [(-1.6, 0, 2), (-.3, 0, 2), (0, 2.3, 2)], [(0, 1, 2)], two=True, smooth=0), (.58, .58, .45))
    m.tint(m.mesh('canvas', [(1.6, 0, 2), (.9, 0, 2.5), (0, 2.3, 2)], [(0, 1, 2)], two=True, smooth=0), (.58, .58, .45))
    m.mesh('soot', [(-1.5, .01, 1.9), (1.5, .01, 1.9), (1.5, .01, -1.9), (-1.5, .01, -1.9)], [(0, 1, 2, 3)], smooth=0)
    for z in (-2, 2): yc(m, 'timber', 0, 0, z, .04, 2.45, 6); m.cyl('rope', (0, 2.35, z), (0, 0, z * 1.7), .008, n=3)
    m.cyl('timber', (0, 2.3, -2.1), (0, 2.3, 2.1), .035, n=6)
    pipe(m, 'castiron', [(.6, 1.2, -1), (.6, 2.6, -1)], .06); yc(m, 'castiron', .6, 2.65, -1, .12, .1, 8, .01)


# ---------------------------------------------------------------- canal works
@model()
def excavator(m):
    """Tracked excavator, arm toward +z."""
    for s in (-1, 1):
        path = [(s * 1.3, .5 + math.sin(a) * .45, (1.8 if math.cos(a) > 0 else -1.8) + math.cos(a) * .45) for a in np.linspace(-math.pi / 2 + .01, math.pi * 1.5 - .01, 16)]
        sweep(m, 'castiron', path, rect(.7, .14), closed=True, up=(1, 0, 0))
        bx(m, 'dark', (s * 1.3, .5, 0), (.5, .6, 3.6), .05)
        for z in np.linspace(-1.8, 1.8, 6): m.cyl('dark', (s * 1.0, .45, z), (s * 1.6, .45, z), .38 if abs(z) > 1.7 else .2, n=10)
    bx(m, 'dark', (0, .8, 0), (2.2, .5, 1.6), .05); yc(m, 'dark', 0, 1.0, 0, .9, .25, 16)
    m.box('mustard', (0, 1.8, -.4), (2.9, 1.2, 3.6), .08); m.box('mustard', (0, 1.8, -2.3), (2.9, 1.3, .8), .3, seg=3)
    m.decal('grille', (1.455, 1.9, -.8), 1.4, .6, '+x'); m.decal('hazard', (0, 1.6, -2.71), 2.0, .4, '-z')
    bx(m, 'mustard', (-.85, 2.3, 1.0), (1.0, 2.0, 1.6), .05); bx(m, 'carglass', (-.85, 2.6, 1.81), (.85, 1.2, .02), 0); bx(m, 'carglass', (-1.36, 2.6, 1.0), (.02, 1.1, 1.3), 0)
    yc(m, 'dark', .8, 2.4, -1.2, .07, .7, 8)
    sweep(m, 'mustard', spline([(.3, 1.8, 1.0), (.3, 3.6, 2.4), (.3, 4.6, 3.8), (.3, 4.3, 5.6)]), rect(.5, .7, .06), scale=np.linspace(1.1, .7, 13))
    sweep(m, 'mustard', [(.3, 4.9, 5.3), (.3, 4.3, 5.6), (.3, 1.4, 6.4)], rect(.4, .5, .05), scale=[.7, 1, .6])
    for s in (-.05, .65): m.cyl('mustard', (s, 1.6, 1.6), (s, 2.8, 2.5), .1, n=8); m.cyl('chrome', (s, 2.8, 2.5), (s, 3.7, 3.2), .06, n=8)
    m.cyl('mustard', (.3, 4.9, 3.6), (.3, 4.95, 5.2), .09, n=8)
    m.extrude('castiron', [(6.2, 1.6), (6.9, 1.5), (7.1, .8), (6.6, .2), (5.7, .2), (6.3, .7)], 1.3, (.3, 0, 0), 'zy', .03)


@model()
def dumper(m):
    """Articulated dump truck."""
    for z in (2.6, -1.2, -3.0):
        for s in (-1, 1): tyre(m, s * 1.25, .9, z, .9, .7, 'mustard', 16)
    bx(m, 'dark', (0, 1.1, 0), (1.2, .6, 7.5), .05)
    m.box('mustard', (0, 1.9, 3.3), (2.2, 1.3, 2.0), .1); m.decal('cargrille', (0, 1.9, 4.31), 1.6, .8)
    bx(m, 'mustard', (0, 2.9, 2.0), (1.8, 1.5, 1.5), .06); bx(m, 'carglass', (0, 3.05, 2.76), (1.6, 1.0, .02), 0)
    for s in (-1, 1): bx(m, 'carglass', (s * .91, 3.05, 2.0), (.02, 1.0, 1.2), 0)
    m.extrude('mustard', [(1.0, 3.4), (.6, 1.5), (-3.6, 1.5), (-4.6, 2.6), (-4.6, 3.0), (0, 3.0), (.6, 3.6)], 3.2, (0, 0, 0), 'zy', .06)
    m.rough(m.ball('soil', (0, 3.0, -2.2), (1.4, .7, 2.2), 12), .15, .8)


@model()
def tug(m):
    """Canal tugboat, 28 m, bow toward +z. Waterline at y = 0."""
    secs = [(-14, 4.5, -1.5, 2.2), (-12, 5.6, -2.5, 2.3), (-4, 6, -3, 2.5), (5, 6, -3, 2.9), (10, 4.8, -2.5, 3.5), (13, 2.5, -1.5, 3.9), (14.2, .4, .5, 4.1)]
    m.hull('hullp', [(*s, 3.5) for s in secs], n=20)
    m.hull('keelp', [(z, w * 1.01, a - .02, .3, 3.5) for z, w, a, b in secs[:-1]], n=20)
    for s in (-1, 1): sweep(m, 'rubber', spline([(s * w, b - .3, z) for z, w, a, b in secs]), circle(.45, 8))
    m.ball('rubber', (0, 2.6, 13.6), (2.2, 1.4, 1.4), 12)
    m.box('shipw', (0, 4.0, 2), (7, 3, 10), .3); m.box('shipw', (0, 6.8, 3.5), (5.5, 2.8, 5.5), .4, seg=3); bx(m, 'carglass', (0, 7.2, 3.5), (5.6, 1.2, 5.0), .2); bx(m, 'carglass', (0, 7.2, 3.5), (4.6, 1.2, 5.6), .2)
    bx(m, 'shipw', (0, 8.35, 3.5), (6.2, .3, 6.2), .1)
    for s in (-1, 1):
        m.box('signal', (s * 2.6, 6.5, -1.5), (1.2, 4, 2.2), .2, taper=(.8, .8)); bx(m, 'trim', (s * 2.6, 8.6, -1.5), (1.0, .5, 1.8), .1)
        for i in range(5): bx(m, 'carglass', (s * 3.51, 4.4, -1.5 + i * 1.8), (.04, .8, 1.0), 0)
    yc(m, 'shipw', 0, 8.5, 3, .2, 6, 8, .1); bx(m, 'shipw', (0, 12.5, 3), (4, .15, .15)); bx(m, 'dark', (0, 13.5, 3.3), (2.4, .2, .3)); m.ball('lamp', (0, 14.6, 3), .2, 8)
    m.cyl('dark', (-1.5, 3.6, 9), (1.5, 3.6, 9), .8, n=14); m.cyl('rope', (-1.2, 3.6, 9), (1.2, 3.6, 9), .95, n=14)
    for s in (-1, 1): yc(m, 'dark', s * 3.5, 2.2, -10, .35, .8, 10)


@model()
def beacon(m):
    """Channel marker tower."""
    bx(m, 'concrete', (0, 0, 0), (4, 3, 4), .1)
    for i in range(4):
        a, b = i / 4, (i + 1) / 4
        m.box('white' if i % 2 else 'signal', (0, 1.5 + (a + .125) * 14, 0), (2.6 - a * 1.4, 3.5, 2.6 - a * 1.4), .03, taper=((2.6 - b * 1.4) / (2.6 - a * 1.4),) * 2)
    bx(m, 'dark', (0, 15.6, 0), (2.4, .2, 2.4)); yc(m, 'lgreen', 0, 15.7, 0, .4, 1.0, 10); yc(m, 'dark', 0, 16.7, 0, .5, .4, 10, .05)
    for s in (-1, 1):
        for t in (-1, 1): yc(m, 'dark', s * 1.1, 15.7, t * 1.1, .03, 1, 4)
        bx(m, 'dark', (0, 16.7, s * 1.1), (2.2, .05, .05), 0); bx(m, 'dark', (s * 1.1, 16.7, 0), (.05, .05, 2.2), 0)
