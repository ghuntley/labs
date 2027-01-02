"""Shared set props. Built by tests/shrek/nature/build_props.py."""
import math, random
import numpy as np
from propkit import *

PROPS = {}
WOOD, DARK, ROUGH, FINE = 'wood_beam', 'wood_dark', 'wood_rough', 'wood_dark'
IRON, GOLD, BRASS = 'iron', 'gold', 'brass'
RED, BLUE, CREAM, GREEN = '#9a2028', '#2c4488', '#e8dcc0', '#3e6a34'


def prop(name, **meta):
    def d(f): PROPS[name] = (f, meta); return f
    return d


def pol(a, r, y=0.): return V(math.cos(a) * r, y, math.sin(a) * r)


def rivet(p, c, r=.012, m=IRON):
    if p.detail: p.ball(m, c, r, n=5)


# ------------------------------------------------------------------ containers
def barrel(p, H=1.0, R=.36, n=16):
    prof = lambda t: R * (.82 + .18 * math.sin(math.pi * t))
    for i in range(n):
        a0, a1 = i / n * 2 * math.pi + .006, (i + 1) / n * 2 * math.pi - .006; k = p.r.uniform(.995, 1.008); top = H + p.r.uniform(-.006, .006)
        ts = np.linspace(0, 1, 7); c = p.col((1, .95, .9), .18)
        out = [(prof(t) * k, t * top) for t in ts]
        p.lathe(WOOD, out + [(prof(1) * k - .03, top), (prof(.95) * k - .03, top - .05)], col=c, n=2, a0=a0, a1=a1, j=0)
        for a, sg in ((a0, 1), (a1, -1)):  # stave edges
            G = np.array([[[math.cos(a) * (r - d), y, -math.sin(a) * (r - d)] for d in ((.02, 0) if sg > 0 else (0, .02))] for r, y in out])
            p.grid(WOOD, G, c * .7)
    p.cyl(WOOD, (0, H - .08, 0), (0, H - .05, 0), prof(.95) - .025, n=n, col=(.85, .8, .75))
    p.cyl(WOOD, (0, .03, 0), (0, .05, 0), prof(.05) - .01, n=n)
    for t in (.1, .28, .72, .9):
        y0, y1 = (t - .03) * H, (t + .03) * H; r0, r1 = prof(t - .03) + .004, prof(t + .03) + .004
        p.lathe(IRON, [(r0 - .004, y0), (r0 + .008, y0 + .004), (r1 + .008, y1 - .004), (r1 - .004, y1)], n=n + 8, wear=.5)
    with p.at((0, H * .5, R - .005), rx=math.pi / 2): p.lathe(WOOD, [(.035, 0), (.03, .02), (0, .02)], col=(.7, .6, .5), n=8)


prop('barrel', surface='wood')(lambda p: barrel(p))


@prop('barrel_big', surface='wood')
def barrel_big(p):
    with p.at((0, 0, 0)): barrel(p, 2.2, .95, 24)
    with p.at((0, .45, .9), rx=math.pi / 2):
        p.lathe(BRASS, [(.09, 0), (.09, .03), (.05, .05), (.045, .22), (0, .24)], n=10)
        p.cyl(BRASS, (0, .18, 0), (0, .18, .12), .035, n=8); p.box(BRASS, (0, .14, -.08), (.2, .03, .03), bev=.008); p.cyl(BRASS, (0, .14, 0), (0, .14, -.08), .02, n=6)


@prop('crate', surface='wood')
def crate(p, S=1.):
    h = S / 2; t = .04 * S; f = .11 * S
    p.planks(WOOD, (0, S - t * 1.5, 0), (S - .04, t, S - .04), 5, 0, 2)
    p.planks(WOOD, (0, t * 1.5, 0), (S - .04, t, S - .04), 5, 0, 2)
    for k in range(4):
        with p.at(ry=k * math.pi / 2):
            p.planks(WOOD, (0, h, h - t * 1.5), (S - .04, S - .1, t), 5, 0, 1, col=(.95, .9, .85))
            for y in (f / 2, S - f / 2): p.box(WOOD, (0, y, h - t / 2), (S, f, t), (.9, .82, .75), grain=0)
            for x in (-1, 1):
                p.box(WOOD, (x * (h - f / 2), h, h - t / 2), (f, S - 2 * f, t * .95), (.9, .82, .75), grain=1)
                for y in (f / 2, S - f / 2): rivet(p, (x * (h - f / 2), y, h), .012 * S)
            p.beam(WOOD, (-h + f, f, h - t / 2), (h - f, S - f, h - t / 2), f * .85, t * .8, (.9, .82, .75))


@prop('bucket', surface='wood')
def bucket(p):
    H, r0, r1 = .34, .13, .17
    for i in range(12):
        a0, a1 = i / 12 * 6.2832 + .01, (i + 1) / 12 * 6.2832 - .01
        p.lathe(WOOD, [(r0, 0), (r1, H), (r1 - .018, H), (r0 - .016, .03)], col=(1, .95, .9), n=2, a0=a0, a1=a1, j=.18)
    p.cyl(WOOD, (0, .01, 0), (0, .03, 0), r0 - .005, n=12)
    for t in (.2, .78):
        r = r0 + (r1 - r0) * t + .003; p.lathe(IRON, [(r - .004, H * t - .015), (r + .005, H * t - .012), (r + .008, H * t + .012), (r, H * t + .015)], n=20, wear=.5)
    p.tube(IRON, [V(math.cos(a) * (r1 + .01), H - .03 + math.sin(a) * .17, math.sin(a) * .06) for a in np.linspace(0, math.pi, 13)], .006, n=5)
    for sg in (-1, 1): p.ball(IRON, (sg * (r1 + .005), H - .03, 0), .015, n=6)


@prop('sack', surface='cloth')
def sack(p, s=1.):
    with p.at(k=s):
        prof = [(0, 0), (.2, 0), (.27, .05), (.29, .18), (.26, .34), (.18, .47), (.07, .56), (.06, .6), (.11, .68), (.09, .72), (0, .66)]
        sd = p.r.uniform(0, 9)
        p.lathe('burlap', prof, n=20, sharp=80, mod=lambda a, y, r: r * (1 + .07 * math.sin(a * 3 + sd) + (.12 * math.sin(a * 9 + sd) * min(1, max(0, y - .3) * 4)) + .04 * math.sin(a * 5 + y * 14)))
        p.ring('rope', (0, .58, 0), .068, .014, n=12)
        p.curve('rope', [(.07, .58, 0), (.12, .52, .05), (.13, .44, .1)], .01, n=5, seg=5)


@prop('chest', surface='wood')
def chest(p):
    W, H, D = 1.1, .5, .62
    p.box(WOOD, (0, .03, 0), (W, .06, D))
    for sg in (-1, 1):
        p.planks(WOOD, (0, H / 2 + .03, sg * (D / 2 - .025)), (W, H - .06, .05), 3, 0, 1)
        p.planks(WOOD, (sg * (W / 2 - .025), H / 2 + .03, 0), (.05, H - .06, D - .1), 3, 2, 1)
    p.box('paint', (0, H - .1, 0), (W - .1, .02, D - .1), '#1a120c', bev=0)
    for i in range(14): p.ball(GOLD, (p.r.uniform(-.4, .4), H - .09, p.r.uniform(-.2, .2)), .04, n=6, k=(1, .3, 1))
    for x in (-.4, .4):
        p.box(IRON, (x, H / 2, 0), (.07, H + .004, D + .02), bev=.006)
    for x in (-1, 1):
        for z in (-1, 1): p.box(IRON, (x * (W / 2 - .03), H / 2, z * (D / 2 - .03)), (.08, H, .08), bev=.008)
        with p.at((x * (W / 2 + .02), H * .6, 0), rz=math.pi / 2): p.ring(IRON, (0, 0, 0), .07, .012, n=12)
    p.box(BRASS, (0, H - .1, D / 2 + .012), (.14, .16, .025), bev=.01); p.ball('paint', (0, H - .11, D / 2 + .026), .018, '#111111', n=6)
    with p.group('lid', (0, H, -D / 2)):
        arc = [(math.cos(a) * D / 2, math.sin(a) * .22) for a in np.linspace(0, math.pi, 11)]
        with p.at((0, H, 0), ry=math.pi / 2):
            p.prism(WOOD, arc, W, bev=.015, grain=0)
            for x in (-.4, .4): p.prism(IRON, [(u * 1.03, v * 1.05) for u, v in arc], .07, (0, 0, x), bev=.006)
        p.box(BRASS, (0, H - .02, D / 2 + .03), (.06, .12, .02), bev=.006)


# ------------------------------------------------------------------ furniture
def leg(p, x, z, h, r=.05, m=WOOD, turned=True):
    if turned: p.lathe(m, [(0, 0), (r * .8, 0), (r, .03), (r * .7, h * .2), (r * 1.15, h * .45), (r * .75, h * .7), (r, h * .8), (r, h)], (x, 0, z), n=10)
    else: p.box(m, (x, h / 2, z), (r * 2, h, r * 2), bev=.012, grain=1, taper=(1.1, 1.1))


@prop('table', surface='wood')
def table(p):
    W, H, D = 2.2, .9, 1.1
    p.planks(WOOD, (0, H - .04, 0), (W, .08, D), 5, 0, 2, bev=.015, rough=.02)
    for x in (-1, 1):
        for z in (-1, 1): leg(p, x * (W / 2 - .2), z * (D / 2 - .15), H - .08, .065)
        p.box(WOOD, (x * (W / 2 - .2), .25, 0), (.07, .08, D - .3), grain=2)
        p.box(WOOD, (x * (W / 2 - .2), H - .14, 0), (.05, .12, D - .3), grain=2)
    for z in (-1, 1): p.box(WOOD, (0, H - .14, z * (D / 2 - .15)), (W - .4, .12, .05), grain=0)
    p.box(WOOD, (0, .25, 0), (W - .4, .07, .08), grain=0)


@prop('chair', surface='wood', seat=.5)
def chair(p):
    S, H = .5, .5
    p.planks(WOOD, (0, H - .025, 0), (S, .05, S), 3, 2, 0)
    for x in (-1, 1):
        leg(p, x * .21, .21, H - .05, .03)
        p.beam(WOOD, (x * .21, 0, -.21), (x * .21, 1.1, -.27), .055)
        p.ball(WOOD, (x * .21, 1.12, -.27), .04, n=8)
        p.box(WOOD, (x * .21, .2, 0), (.03, .04, .42), grain=2, bev=.006)
        p.box(WOOD, (0, .28, x * .21), (.42, .04, .03), grain=0, bev=.006)
    for y in (.72, 1.0): p.box(WOOD, (0, y, -.21 - .06 * y / 1.1), (.42, .09, .03), grain=0)
    for x in (-.1, 0, .1): p.beam(WOOD, (x, .72, -.25), (x, 1.0, -.265), .04, .02, bev=.005)


@prop('stool', surface='wood', seat=.55)
def stool(p):
    p.lathe(WOOD, [(0, .5), (.2, .5), (.22, .515), (.22, .545), (.2, .56), (0, .56)], n=18, wear=.4)
    for i in range(3):
        a = i * 2.094; p.cyl(WOOD, pol(a, .24), pol(a, .12, .51), .028, .035, n=8)
        p.cyl(WOOD, pol(a, .19, .22), pol(a + 2.094, .19, .22), .016, n=6)


@prop('bench', surface='wood', seat=.5)
def bench(p):
    p.planks(WOOD, (0, .47, 0), (1.8, .06, .42), 2, 0, 2, bev=.012)
    for x in (-.65, .65):
        with p.at((x, 0, 0), ry=math.pi / 2): p.prism(WOOD, [(-.2, 0), (-.08, 0), (0, .1), (.08, 0), (.2, 0), (.16, .44), (-.16, .44)], .06)
    p.box(WOOD, (0, .25, 0), (1.5, .08, .05), grain=0)


@prop('throne', surface='wood', seat=.62)
def throne(p):
    W = .9
    p.box(FINE, (0, .06, 0), (W + .2, .12, .9), bev=.02)
    p.box(FINE, (0, .32, 0), (W, .4, .75), bev=.02)
    p.box(GOLD, (0, .5, 0), (W + .03, .04, .78), bev=.01)
    p.cushion('velvet', (0, .57, .03), (W - .12, .14, .66), RED, 14)
    for x in (-1, 1):
        p.box(FINE, (x * (W / 2 - .04), .68, 0), (.1, .3, .7), bev=.015)
        p.cushion('velvet', (x * (W / 2 - .04), .86, .02), (.15, .08, .66), RED, 10)
        p.cyl(GOLD, (x * (W / 2 - .04), .12, .36), (x * (W / 2 - .04), .86, .36), .05, n=10); p.ball(GOLD, (x * (W / 2 - .04), .9, .38), .07)
        p.lathe(FINE, [(.06, 0), (.06, 2.0), (.07, 2.02), (.07, 2.06), (0, 2.06)], (x * W / 2, .1, -.34), n=10)
        p.lathe(GOLD, [(.06, 0), (.08, .05), (.04, .12), (.05, .16), (0, .32)], (x * W / 2, 2.16, -.34), n=10)
    out = [(-W / 2, 0), (W / 2, 0), (W / 2, 1.5), (.3, 1.62), (.12, 1.7), (0, 1.95), (-.12, 1.7), (-.3, 1.62), (-W / 2, 1.5)]
    p.prism(FINE, out, .1, (0, .5, -.34), bev=.02)
    p.tube(GOLD, [V(x, y + .5, -.285) for x, y in out[2:] + out[:1]][:7], .025, n=6)
    p.cushion('velvet', (0, 1.3, -.27), (W - .2, 1.3, .1), RED, 14, .35)
    for i in range(4):
        for k in range(3 - i % 2): p.ball(GOLD, ((k - (2 - i % 2) / 2) * .2, .85 + i * .3, -.215), .018, n=6)
    p.prism(GOLD, [(-.16, 0), (.16, 0), (.2, .16), (.09, .08), (0, .2), (-.09, .08), (-.2, .16)], .04, (0, 2.02, -.28), bev=.008)
    p.ball('gloss', (0, 2.3, -.28), .05, '#c01828')


@prop('bed', surface='wood', seat=.62)
def bed(p):
    W, L = 1.5, 2.3
    for x in (-1, 1):
        for z in (-1, 1):
            h = 1.3 if z < 0 else .8
            p.lathe(WOOD, [(0, 0), (.06, 0), (.06, .5), (.045, .55), (.06, .65), (.04, h - .1), (.06, h - .06), (.05, h), (0, h + .04)], (x * W / 2, 0, z * L / 2), n=10)
        p.box(WOOD, (x * W / 2, .32, 0), (.06, .2, L), grain=2)
    p.planks(WOOD, (0, .75, -L / 2), (W - .08, .9, .05), 6, 1, 0)
    p.box(WOOD, (0, 1.2, -L / 2), (W, .1, .08), grain=0)
    p.planks(WOOD, (0, .5, L / 2), (W - .08, .45, .05), 6, 1, 0)
    p.cushion('cloth', (0, .48, 0), (W - .06, .24, L - .08), CREAM, 16, .25)
    p.cushion('cloth', (0, .68, -L / 2 + .35), (.9, .18, .42), '#f4efe4', 14, .6)
    # patchwork quilt draped over the sides
    pal = [hexc(c) for c in ('#8a3a2c', '#b08a40', '#4a6a48', '#5a6a8a', '#a8683a', '#7a5a6a')]
    def f(u, v):
        x = (u - .5) * (W + .5); z = -L / 2 + .7 + v * (L - .72)
        ox = max(0, abs(x) - W / 2 + .02); x2 = math.copysign(min(abs(x), W / 2 - .02) + min(ox, .06), x)
        return (x2, .625 - ox * 1.1 + .012 * math.sin(u * 20 + v * 9) + .02 * (1 - abs(u - .5) * 2), z)
    nu, nv = 16, 14
    for i in range(8):
        for k in range(7):
            c = pal[p.r.randrange(len(pal))]
            p.sheet('cloth', lambda u, v: f((i + u) / 8, 1 - (k + v) / 7), 2, 2, c, uv=lambda u, v: ((i + u) * .25, (k + v) * .25))


# ------------------------------------------------------------------ vehicles and cages
def wheel(p, c, R, w=.08, spokes=10):
    with p.at(c, rz=math.pi / 2):
        p.lathe(WOOD, [(R - .08, -w / 2), (R - .01, -w / 2), (R - .01, w / 2), (R - .08, w / 2), (R - .08, -w / 2)], n=24, swap=True)
        p.lathe(IRON, [(R - .012, -w / 2 - .005), (R + .008, -w / 2), (R + .008, w / 2), (R - .012, w / 2 + .005)], n=24, wear=.6)
        p.lathe(WOOD, [(0, -.12), (.08, -.12), (.11, -.05), (.11, .05), (.08, .12), (0, .12)], n=12)
        p.lathe(IRON, [(.112, -.03), (.118, -.02), (.118, .02), (.112, .03)], n=12)
        for i in range(spokes):
            a = i / spokes * 6.283; p.beam(WOOD, pol(a, .09), pol(a, R - .07), .045, .035, bev=.008)


def cart_bed(p, W, L, y, sides=True):
    p.planks(WOOD, (0, y, 0), (W, .07, L), 6, 2, 0, rough=.03)
    for x in (-.4, .4): p.box(WOOD, (x * W, y - .09, 0), (.1, .12, L + .1), grain=2)
    if sides:
        for x in (-1, 1):
            for k in range(2): p.box(WOOD, (x * W / 2, y + .14 + k * .2, 0), (.04, .16, L), grain=2)
            for z in (-.45, 0, .45): p.box(WOOD, (x * (W / 2 + .04), y + .22, z * L), (.06, .56, .07), grain=1)
        for k in range(2): p.box(WOOD, (0, y + .14 + k * .2, L / 2), (W, .16, .04), grain=0)


@prop('cart', surface='wood')
def cart(p):
    W, L, y = 1.4, 2.2, .75
    cart_bed(p, W, L, y)
    p.cyl(WOOD, (-.95, .6, -.1), (.95, .6, -.1), .05)
    for x in (-1, 1):
        wheel(p, (x * .85, .6, -.1), .6)
        p.beam(WOOD, (x * .45, y - .08, L / 2 - .2), (x * .4, y - .25, L / 2 + 1.5), .08)
        p.beam(WOOD, (x * .5, y - .1, L / 2 - .3), (x * .5, 0, L / 2 - .2), .07)
    p.box(WOOD, (0, y - .2, L / 2 + 1.1), (.9, .06, .06), grain=0)
    p.meta['size'] = [1.8, 1.3, 2.4]


def cage_box(p, W, H, D, y0=0, m=IRON, gap=.16):
    for y in (y0 + .04, y0 + H - .04):
        for s in (-1, 1):
            p.box(WOOD, (0, y, s * D / 2), (W + .1, .09, .1), grain=0); p.box(WOOD, (s * W / 2, y, 0), (.1, .09, D), grain=2)
    for x in (-1, 1):
        for z in (-1, 1): p.box(WOOD, (x * W / 2, y0 + H / 2, z * D / 2), (.11, H, .11), grain=1)
    p.planks(WOOD, (0, y0 + .04, 0), (W, .05, D), 6, 2, 0); p.planks(WOOD, (0, y0 + H - .04, 0), (W, .05, D), 6, 2, 0)
    nx, nz_ = int(W / gap), int(D / gap)
    for i in range(1, nz_):
        z = -D / 2 + i * D / nz_
        for x in (-1, 1): p.cyl(m, (x * W / 2, y0, z), (x * W / 2, y0 + H, z), .016, n=6, caps=False)
    for i in range(1, nx): p.cyl(m, (-W / 2 + i * W / nx, y0, -D / 2), (-W / 2 + i * W / nx, y0 + H, -D / 2), .016, n=6, caps=False)
    for s in (-1, 1): p.box(m, (s * W / 2, y0 + H / 2, 0), (.03, .05, D), bev=.005)
    p.box(m, (0, y0 + H / 2, -D / 2), (W, .05, .03), bev=.005)
    with p.group('door', (-W / 2 + .06, y0, D / 2)):
        w = W - .12
        for i in range(nx - 1):
            x = -w / 2 + .04 + i * (w - .08) / (nx - 2); p.cyl(m, (x, y0 + .1, D / 2), (x, y0 + H - .1, D / 2), .016, n=6, caps=False)
        for y in (.12, H / 2, H - .12): p.box(m, (0, y0 + y, D / 2), (w, .05, .035), bev=.005)
        p.box(BRASS, (w / 2 - .08, y0 + H / 2 - .08, D / 2 + .04), (.1, .12, .05), bev=.01)


prop('cage', surface='metal')(lambda p: cage_box(p, 1.6, 1.9, 1.6))


@prop('cage_wagon', surface='wood')
def cage_wagon(p):
    W, L, y = 1.7, 2.8, .85
    cart_bed(p, W, L, y, False)
    for z, R in ((-.9, .65), (.95, .55)):
        p.cyl(WOOD, (-1.1, R, z), (1.1, R, z), .06); p.box(WOOD, (0, (R + y) / 2, z), (1.3, y - R, .12), grain=0)
        for x in (-1, 1): wheel(p, (x * 1.0, R, z), R)
    p.beam(WOOD, (0, .6, 1.2), (0, .35, 3.2), .1)
    p.box(WOOD, (0, 1.25, 1.75), (1.4, .06, .4), grain=0); p.box(WOOD, (0, 1.0, 1.6), (1.2, .5, .3))
    with p.at((0, 0, -.15), ry=math.pi): cage_box(p, 1.6, 1.7, 2.4, y + .03)
    p.meta['pivots']['door'] = [.74, y + .03, -.15 - 1.2]
    p.meta['size'] = [2.1, 2.6, 3.2]


# ------------------------------------------------------------------ camp
@prop('tent', surface='cloth')
def tent(p):
    W, H, L = 3.0, 2.4, 3.4
    pal = [hexc('#b8a888'), hexc('#8a4a34')]
    for sg in (-1, 1):
        def f(u, v, sg=sg):
            z = (u - .5) * L * sg; sag = .08 * math.sin(math.pi * u) * math.sin(math.pi * v) + .02 * math.sin(u * 30) * v
            return (sg * (v * W / 2 - sag), H * (1 - v) - sag + .02, z)
        for i in range(6): p.sheet('canvas', lambda u, v: f((i + u) / 6, v), 2, 6, pal[i % 2], uv=lambda u, v: ((i + u) * .6, v * 2.8))
    p.sheet('canvas', lambda u, v: ((u - .5) * W * v, H * (1 - v) + .02, -L / 2 - .03 * math.sin(u * 12)), 8, 6, pal[0])
    for sg in (-1, 1):  # tied-back flaps
        p.sheet('canvas', lambda u, v: (sg * (v * W / 2 * (1 - u * .45)), H * (1 - v) + .02, L / 2 + u * .25 * math.sin(v * 3) + .03 * math.sin(u * 9)), 5, 8, pal[1] * .9)
    for z in (-1, 1): p.cyl(WOOD, (0, 0, z * L / 2), (0, H + .25, z * L / 2), .045, .035, n=8)
    p.cyl(WOOD, (0, H, -L / 2 - .2), (0, H, L / 2 + .2), .04, n=8)
    for sg in (-1, 1):
        for z in (-1, 0, 1):
            a = V(sg * W * .3, H * .4, z * L * .45); b = V(sg * (W / 2 + .7), 0, z * L * .55)
            p.cyl('rope', a, b + Y * .1, .01, n=4, caps=False); p.cyl(WOOD, b - Y * .05, b + V(sg * .05, .2, 0), .025, n=6)


@prop('campfire', surface='wood', flame=[0, .15, 0], fx='campfire')
def campfire(p):
    for i in range(11):
        a = i / 11 * 6.283; p.rock('rock', pol(a, .62, .08), p.r.uniform(.13, .18), (.8, .78, .75), 8, k=(1.1, .75, 1))
    p.lathe('scorched', [(.6, 0), (.5, .04), (.2, .07), (0, .08)], n=14, sharp=80)
    p.lathe('ember', [(.32, .06), (.2, .11), (0, .13)], n=10, sharp=80, mod=lambda a, y, r: r * (1 + .2 * math.sin(a * 5)))
    for i in range(6):
        a = i / 6 * 6.283 + p.r.uniform(-.2, .2)
        p.tube('bark', [pol(a, .5, .05), pol(a, .28, .3), pol(a + .3, .06, .62)], [.07, .065, .05], n=7, colf=lambda t: hexc('#ffffff') * (1 - .75 * t))


@prop('torch_post', surface='wood', flame=[0, 2.05, 0], fx='torch')
def torch_post(p):
    p.tube(WOOD, [(0, 0, 0), (.01, .7, 0), (-.01, 1.4, .01), (0, 1.85, 0)], [.06, .05, .045, .05], n=8)
    for i in range(3): p.rock('rock', pol(i * 2.1, .12, .05), .12, n=7)
    p.lathe(IRON, [(.05, 1.75), (.07, 1.8), (.13, 1.95), (.15, 2.02), (.14, 2.03), (.11, 1.96), (0, 1.9)], n=12)
    for i in range(6):
        a = i * 1.047; p.curve(IRON, [pol(a, .06, 1.78), pol(a, .16, 1.95), pol(a, .15, 2.12)], .012, n=4, seg=5)
    p.ball('ember', (0, 2.0, 0), .11, n=8, k=(1, .6, 1))


@prop('lantern', surface='metal', flame=[0, .14, 0], fx='candle')
def lantern(p):
    p.lathe(IRON, [(0, 0), (.1, 0), (.11, .015), (.1, .04), (.09, .05), (0, .05)], n=6)
    p.lathe(IRON, [(0, .27), (.11, .27), (.12, .285), (.06, .34), (.03, .35), (.03, .38), (0, .39)], n=6)
    for i in range(6):
        a = -i / 6 * 6.2832; p.cyl(IRON, pol(a, .095, .04), pol(a, .1, .28), .008, n=4)
    p.lathe('glass', [(.09, .05), (.095, .27)], n=6)
    p.cyl('wax', (0, .05, 0), (0, .13, 0), .025, n=8)
    with p.at((0, .43, 0), rx=math.pi / 2): p.ring(IRON, (0, 0, 0), .045, .007, n=12, k=4)


@prop('candle', surface='stone', flame=[0, .27, 0], fx='candle')
def candle(p):
    p.lathe(BRASS, [(0, 0), (.07, 0), (.085, .015), (.08, .02), (.03, .015), (.03, .05), (.025, .05), (0, .04)], n=16)
    with p.at((.1, .03, 0), rx=math.pi / 2): p.ring(BRASS, (0, 0, 0), .022, .005, n=10, k=4)
    p.lathe('wax', [(.024, .04), (.023, .24), (.02, .255), (.012, .25), (0, .245)], n=12, sharp=70)
    for i in range(4):
        a = i * 1.7; l = p.r.uniform(.04, .12); p.tube('wax', [pol(a, .022, .25), pol(a, .025, .25 - l * .6), pol(a, .025, .25 - l)], [.006, .006, .008], n=5)
    p.cyl('paint', (0, .245, 0), (0, .265, 0), .002, col='#111111', n=4)


@prop('chandelier', surface='metal', flame=[0, .5, 0], fx='candle', flames=[[round(math.cos(i * .7854) * .8, 3), .42, round(math.sin(i * .7854) * .8, 3)] for i in range(8)], hang=1)
def chandelier(p):
    R = .8
    p.lathe(IRON, [(R - .03, 0), (R + .03, 0), (R + .03, .12), (R - .03, .12), (R - .03, 0)], n=40, wear=.4)
    p.lathe(IRON, [(0, -.25), (.04, -.15), (.08, 0), (.05, .1), (.06, .5), (.03, .7), (0, .75)], n=10)
    for i in range(8):
        a = i * .7854; c = pol(a, R, .12)
        p.lathe(BRASS, [(0, 0), (.02, 0), (.07, .03), (.07, .04), (0, .03)], c, n=10)
        h = .14 + (i % 3) * .04; p.cyl('wax', c + Y * .03, c + Y * (.03 + h), .028, n=8)
        if i % 2 == 0:
            p.curve(IRON, [pol(a, .05, .1), pol(a, .4, -.02), pol(a, R, .05)], .018, n=5, seg=6)
            p.chain(IRON, [pol(a, R, .12), pol(a, .05, 1.3)], .07)
    p.meta['flames'] = [[round(math.cos(i * .7854) * R, 3), round(.12 + .03 + .14 + (i % 3) * .04 + .01, 3), round(math.sin(i * .7854) * R, 3)] for i in range(8)]
    p.chain(IRON, [(0, .7, 0), (0, 2.6, 0)], .09)


# ------------------------------------------------------------------ yard
@prop('sign', surface='wood', face=[0, 1.45, .045, 1.1, .55])
def sign(p):
    p.box(ROUGH, (0, .9, -.03), (.12, 1.8, .1), grain=1, warp=.005)
    with p.at((0, 1.45, .03), rz=.03):
        p.planks(WOOD, (0, 0, 0), (1.2, .62, .04), 3, 0, 1, rough=.03, col=(.95, .9, .85))
        for x in (-.04, .04):
            for y in (-.2, .2): rivet(p, (x, y, .022), .012)


@prop('fence', surface='wood', tile=2.4)
def fence(p):
    for x in (-1.2, 1.2): p.box(ROUGH, (x, .6, 0), (.14, 1.25, .14), grain=1, warp=.01, taper=(.85, .85))
    for y, t in ((.45, .03), (.95, -.04)):
        with p.at((0, y, .09), rz=t): p.box(ROUGH, (0, 0, 0), (2.6, .14, .05), grain=0, warp=.012)


@prop('haybale', surface='straw')
def haybale(p):
    p.cushion('hay', (0, .3, 0), (1.2, .6, .65), (1, 1, 1), 18, .3, .025)
    for x in (-.3, .3):
        pts = [V(x, .3 + .305 * math.copysign(abs(math.sin(a)) ** .3, math.sin(a)), .33 * math.copysign(abs(math.cos(a)) ** .3, math.cos(a))) for a in np.linspace(0, 6.2832, 25)]
        p.tube('rope', pts, .012, n=4, caps=False)


@prop('cauldron', surface='metal')
def cauldron(p):
    prof = [(0, .18), (.2, .2), (.38, .32), (.46, .52), (.43, .72), (.36, .82), (.4, .86), (.4, .89), (.35, .88), (.34, .82), (.4, .7), (.4, .5)]
    p.lathe(IRON, prof, col=(.6, .6, .6), n=28, sharp=60)
    p.cyl('gloss', (0, .7, 0), (0, .74, 0), .39, col='#5a7a2a', n=24)
    for i in range(3):
        a = i * 2.094; p.curve(IRON, [pol(a, .3, .32), pol(a, .38, .15), pol(a, .4, 0)], [.05, .035, .03], (.6, .6, .6), n=6, seg=5)
    for s in (-1, 1):
        with p.at((s * .42, .8, 0), rz=math.pi / 2): p.ring(IRON, (0, 0, 0), .06, .014, n=10)
    p.tube(IRON, [V(math.cos(a) * .43, .8 + math.sin(a) * .4, -math.sin(a) * .1) for a in np.linspace(0, math.pi, 15)], .014, n=5)
    for i in range(5): p.ball('gloss', pol(i * 2.4, .08 * i * .8, .74), .03 + .01 * (i % 3), '#6a8a30', n=8, t0=.5)


@prop('banner', surface='wood', cloth=[0, 3.25, .12, 1.0, 2.0])
def banner(p):
    p.lathe('stone_block', [(0, 0), (.3, 0), (.3, .15), (.2, .25), (.1, .3), (0, .3)], n=8)
    p.cyl(FINE, (0, .2, 0), (0, 3.5, 0), .05, .04, n=10)
    p.lathe(GOLD, [(.04, 3.48), (.07, 3.52), (.03, 3.58), (.05, 3.64), (0, 3.85)], n=10)
    p.cyl(FINE, (-.62, 3.3, .1), (.62, 3.3, .1), .03, n=8)
    for s in (-1, 1): p.ball(GOLD, (s * .64, 3.3, .1), .05, n=8)
    p.box(IRON, (0, 3.3, .05), (.06, .06, .12), bev=.01)
    with p.group('cloth'):
        def f(u, v):
            x = (u - .5); tail = .35 * (1 - abs(x) * 2) * max(0, v - .7) / .3
            return (x, 3.27 - v * 2.0 + tail, .12 + .03 * math.sin(u * 12) * v + .02)
        p.sheet('banner', lambda u, v: f(1 - u, v), 8, 12, uv=lambda u, v: (1 - u, v))


@prop('well', surface='stone')
def well(p):
    R = 1.0
    for row in range(4):
        n = 12
        for i in range(n):
            a = (i + row * .5) / n * 6.2832
            with p.at(pol(a, R, .12 + row * .23), ry=-a + math.pi / 2): p.box('stone_block', (0, 0, 0), (.56, .235, .34), (1, .95, .88), bev=.035, j=.25)
    for i in range(10):
        a = i / 10 * 6.2832
        with p.at(pol(a, R, .97), ry=-a + math.pi / 2): p.box('stone_block', (0, 0, 0), (.66, .1, .42), bev=.025, j=.15)
    p.lathe('stone_wall', [(1.05, 0), (1.05, .92)], col=(.6, .6, .6), n=16); p.lathe('stone_wall', [(.95, .92), (.95, 0)], col=(.5, .5, .5), n=16)
    p.cyl('gloss', (0, .3, 0), (0, .32, 0), .96, col='#10181a', n=16)
    for s in (-1, 1): p.box(WOOD, (s * 1.05, 1.6, 0), (.14, 2.0, .14), grain=1)
    p.cyl(WOOD, (-1.2, 1.7, 0), (1.3, 1.7, 0), .09, n=10)
    p.cyl('rope', (-.25, 1.7, 0), (.25, 1.7, 0), .12, n=12)
    p.cyl('rope', (0, 1.7, .12), (0, 1.25, .12), .012, n=5)
    p.beam(IRON, (1.3, 1.7, 0), (1.3, 1.4, 0), .04); p.cyl(WOOD, (1.3, 1.4, 0), (1.5, 1.4, 0), .03, n=6)
    with p.at((0, .85, .12)): bucket(p)
    p.box(WOOD, (0, 3.05, 0), (2.9, .1, .1), grain=0)
    for s in (-1, 1):
        with p.at((0, 2.72, s * .5), rx=s * .62): p.box('shingle', (0, 0, 0), (2.9, .06, 1.3), bev=.01, grain=0)
        for x in (-1.05, 1.05): p.beam(WOOD, (x, 3.0, 0), (x, 2.35, s * .95), .08)
        p.beam(WOOD, (s * 1.05, 2.55, 0), (s * 1.05, 3.05, 0), .12)


@prop('ladder', surface='wood')
def ladder(p):
    H = 3.2
    with p.at(rx=-.2):
        for s in (-1, 1): p.box(WOOD, (s * .28, H / 2, 0), (.06, H, .09), grain=1)
        for i in range(10): p.cyl(WOOD, (-.3, .3 + i * .3, 0), (.3, .3 + i * .3, 0), .022, n=6)


@prop('log_bench', surface='wood', seat=.5)
def log_bench(p):
    arc = [(math.cos(a) * .3, -math.sin(a) * .25) for a in np.linspace(0, math.pi, 13)]
    with p.at((0, .5, 0), R=np.array([[0, 1, 0], [0, 0, -1], [-1, 0, 0.]])):
        p.lathe('bark', [(.3, -1.1), (.31, -.4), (.29, .4), (.28, 1.1)], n=12, a0=math.pi, a1=2 * math.pi, mod=lambda a, y, r: r * (1 + .04 * math.sin(a * 7 + y * 3)))
    p.box(WOOD, (0, .49, 0), (2.2, .03, .58), (1, .95, .85), bev=.01, grain=0)
    for s in (-1, 1):
        with p.at((s * 1.1, .5, 0), ry=math.pi / 2): p.prism(WOOD, [(u * .97, v * 1.15) for u, v in arc], .02, col=(1, .9, .75), bev=0)
        p.cyl('bark', (s * .7, 0, 0), (s * .7, .3, 0), .22, .2, n=10)


# ------------------------------------------------------------------ tableware
@prop('mug', surface='wood')
def mug(p):
    p.lathe(WOOD, [(0, 0), (.05, 0), (.055, .005), (.05, .15), (.042, .15), (.044, .02), (0, .02)], n=14, mod=None)
    for y in (.03, .12): p.lathe(IRON, [(.054, y - .01), (.058, y - .008), (.057, y + .008), (.053, y + .01)], n=16)
    p.curve(WOOD, [(.05, .125, 0), (.095, .115, 0), (.1, .07, 0), (.052, .035, 0)], .011, n=6, seg=8)
    p.cyl('gloss', (0, .12, 0), (0, .125, 0), .044, col='#8a5a18', n=12)


@prop('plate', surface='stone')
def plate(p):
    p.lathe('ceramic', [(0, .004), (.08, 0), (.09, .008), (.15, .025), (.152, .03), (.1, .016), (0, .014)], n=24, sharp=70)
    p.lathe('gloss', [(.128, .0235), (.12, .0215)], col='#3a5a9a', n=24)


@prop('bottle', surface='stone')
def bottle(p):
    p.lathe('gloss', [(0, 0), (.04, 0), (.045, .01), (.045, .17), (.035, .21), (.016, .24), (.015, .3), (.019, .305), (.018, .315), (0, .315)], col='#2a4a2a', n=14, sharp=60)
    p.cyl(WOOD, (0, .31, 0), (0, .335, 0), .012, .014, n=8)
    p.lathe('parchment', [(.0465, .06), (.0465, .13)], n=10, a0=3.6, a1=5.8)


# ------------------------------------------------------------------ dungeon and lair
@prop('chain_pile', surface='metal')
def chain_pile(p):
    pts = []
    for i in range(160):
        t = i / 160; a = t * 6.283 * 4.5; r = .5 - .38 * t + .05 * math.sin(a * 2.3)
        pts.append(V(math.cos(a) * r, .03 + t * .22 + .02 * math.sin(a * 3), math.sin(a) * r))
    pts = [V(1.0, .03, .5), V(.8, .03, .2), V(.6, .03, .05)] + pts
    p.chain(IRON, pts, .13, (.8, .75, .7))


def bone(p, a, b, r=.025):
    a, b = V(a), V(b); d = b - a; s = perp(nz(d)) * r
    p.tube('bone', [a, a + d * .15, a + d * .5, a + d * .85, b], [r * 1.3, r * .8, r * .7, r * .8, r * 1.3], n=6)
    for e in (a, b):
        with p.at(e, R=align(s)): p.ball('bone', (0, 0, 0), r * 1.2, n=6, k=(1, 1.7, 1))


def skull(p, c, k=1., ry=0, rx=0):
    with p.at(c, ry=ry, rx=rx, k=k):
        p.ball('bone', (0, .12, 0), .11, n=12, k=(.9, .95, 1.1))
        p.cushion('bone', (0, .06, .08), (.12, .08, .08), n=8)
        p.cushion('bone', (0, .015, .07), (.1, .03, .09), (.9, .88, .8), n=8)
        for s in (-1, 1): p.ball('paint', (s * .04, .1, .105), .028, '#1a1410', n=8, k=(1, 1, .6))
        p.ball('paint', (0, .065, .122), .014, '#1a1410', n=6, k=(.8, 1.3, .5))


@prop('bones', surface='stone')
def bones(p):
    for i in range(9):
        c = pol(p.r.uniform(0, 6.28), p.r.uniform(.1, .6), .03 + i * .008); d = pol(p.r.uniform(0, 6.28), p.r.uniform(.15, .28))
        bone(p, c - d, c + d + Y * p.r.uniform(0, .06), p.r.uniform(.02, .03))
    for i in range(5):  # ribcage
        z = -.3 + i * .09; k = 1 - abs(i - 1.5) * .12
        for s in (-1, 1): p.curve('bone', [(.3, .04, z), (.3 + s * .16 * k, .1, z), (.3 + s * .15 * k, .25 * k, z + .02), (.3 + s * .04, .3 * k, z + .03)], [.014, .012, .008], n=5, seg=8)
    p.cyl('bone', (.3, .04, -.4), (.3, .04, .15), .025, n=6)
    skull(p, (-.25, 0, .3), 1.2, .5, -.15)


def helm(p, plume=RED):
    p.lathe('steel', [(.12, 0), (.14, .05), (.15, .16), (.14, .26), (.09, .33), (0, .36)], n=16, sharp=60)
    p.lathe('paint', [(.153, .17), (.151, .2)], col='#0c0c0e', n=10, a0=3.9, a1=5.5)
    p.box(BRASS, (0, .15, .15), (.025, .26, .02), bev=.005)
    p.ring(BRASS, (0, .03, 0), .135, .012, n=16, k=4)
    if plume: p.curve('cloth', [(0, .34, .02), (0, .48, -.02), (0, .5, -.18), (0, .36, -.3)], [.02, .06, .06, .01], plume, n=8, seg=8, flat=.5, side=X)


@prop('armor_empty', surface='metal')
def armor_empty(p):
    S = 'steel'
    p.lathe(FINE, [(0, 0), (.35, 0), (.35, .06), (.3, .1), (0, .1)], n=8)
    p.cyl(IRON, (0, .1, -.05), (0, 1.5, -.05), .025, n=6)
    for s in (-1, 1):
        x = s * .14
        p.cushion(S, (x, .16, .06), (.14, .12, .3), n=10)
        p.lathe(S, [(.06, .2), (.065, .3), (.08, .45), (.07, .55)], (x, 0, 0), n=10)
        p.ball(S, (x, .6, .03), .085, n=10)
        p.lathe(S, [(.07, .62), (.09, .8), (.1, .98)], (x, 0, 0), n=10)
        p.ball(S, (s * .3, 1.5, 0), .14, n=12, k=(1.1, .8, 1), t0=.35)
        p.ball(S, (s * .33, 1.42, 0), .12, n=10, k=(1, .7, 1), t0=.4)
        p.cyl(S, (s * .33, 1.42, 0), (s * .37, 1.18, .04), .065, .055, n=10)
        p.ball(S, (s * .37, 1.16, .05), .07, n=8)
        p.cyl(S, (s * .37, 1.16, .05), (s * .2, 1.05, .25), .06, .05, n=10)
        p.ball(S, (s * .17, 1.04, .28), .065, n=8)
    with p.at(k=(1.15, 1, .8)):
        p.lathe(S, [(.2, .9), (.24, .95), (.2, 1.05), (.18, 1.12), (.23, 1.3), (.25, 1.42), (.2, 1.55), (.1, 1.6), (.09, 1.66)], n=18, sharp=50)
        p.lathe('chainmail', [(.25, .78), (.21, .95)], n=16)
        p.ring('leather', (0, 1.08, 0), .2, .025, n=18)
    p.box(BRASS, (0, 1.08, .18), (.08, .07, .03), bev=.01)
    p.sheet('cloth', lambda u, v: ((u - .5) * .3, 1.06 - v * .5, .2 + v * .04 + .01 * math.sin(u * 9)), 4, 4, RED, both=True)
    with p.at((0, 1.62, 0)): helm(p)
    # sword point down
    p.prism(S, [(-.035, 1.0), (.035, 1.0), (.03, .25), (0, .12), (-.03, .25)], .015, (0, 0, .3), bev=.006)
    p.box(BRASS, (0, 1.0, .3), (.3, .035, .04), bev=.01); p.cyl('leather', (0, 1.0, .3), (0, 1.18, .3), .02, n=8); p.ball(BRASS, (0, 1.2, .3), .035, n=8)


# ------------------------------------------------------------------ pickups
@prop('keepsake', surface='metal', float=1)
def keepsake(p):
    """A gilded onion."""
    prof = [(0, -.16), (.06, -.15), (.13, -.1), (.165, -.02), (.155, .06), (.11, .13), (.05, .19), (.02, .25), (.012, .31), (0, .33)]
    p.lathe('gilt', prof, n=32, sharp=80, mod=lambda a, y, r: r * (1 + .035 * math.cos(a * 8)), colf=lambda a, y, r: np.array([1, 1, 1]) * (.82 + .18 * (.5 + .5 * math.cos(a * 8))))
    for i in range(7):
        a = i * .9; p.curve('gilt', [pol(a, .01, -.15), pol(a, .04, -.19), pol(a + .4, .06, -.22)], [.008, .006, .002], n=4, seg=4)
    p.curve('gilt', [(0, .3, 0), (.03, .38, 0), (.09, .42, .01)], [.015, .012, .002], n=6, seg=6, flat=.5)
    p.curve('gilt', [(0, .3, 0), (-.04, .36, .01), (-.07, .37, .02)], [.012, .01, .002], n=6, seg=5, flat=.5)


@prop('ball', surface='stone', float=1)
def ball(p):
    p.ball('leather', (0, 0, 0), .125, n=20, colf=lambda a, y, r: np.array([1, 1, 1]) if int(a / 6.2832 * 8 + 1e-6) % 2 else np.array([.75, .6, .5]))
    p.ring('rope', (0, 0, 0), .125, .006, n=24, k=4)
    with p.at(rx=math.pi / 2): p.ring('rope', (0, 0, 0), .125, .006, n=24, k=4)
