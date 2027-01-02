"""Small dressing pieces scattered by theme."""
import math
import numpy as np
from propkit import *
from props import pol, bone, skull, helm, WOOD, FINE, ROUGH, IRON, GOLD, BRASS, RED, BLUE, CREAM

CLUTTER = {}


def item(name):
    def d(f): CLUTTER[name] = f; return f
    return d


def pot(p, prof, m='terracotta', col=(1, 1, 1), n=12, c=(0, 0, 0)):
    r, y = prof[-1]; p.lathe(m, [(0, 0)] + prof + [(r * .85, y), (r * .8, y * .8), (0, y * .75)], c, col, n, sharp=70)


@item('pot')
def _(p): pot(p, [(.1, 0), (.17, .12), (.16, .24), (.1, .3), (.12, .34)])


@item('jug')
def _(p):
    pot(p, [(.07, 0), (.11, .1), (.09, .2), (.045, .26), (.06, .32)], 'ceramic', '#c8a070')
    p.curve('ceramic', [(.05, .28, 0), (.13, .26, 0), (.14, .18, 0), (.1, .13, 0)], .014, '#c8a070', n=5, seg=6)


@item('amphora')
def _(p):
    pot(p, [(.06, 0), (.16, .2), (.2, .42), (.14, .58), (.07, .66), (.1, .74)])
    for s in (-1, 1): p.curve('terracotta', [(s * .07, .68, 0), (s * .18, .7, 0), (s * .17, .54, 0)], .018, n=5, seg=6)


@item('bowl')
def _(p):
    p.lathe(WOOD, [(0, 0), (.05, 0), (.1, .04), (.12, .08), (.11, .08), (.08, .03), (0, .015)], n=12, sharp=70)
    for i in range(4): p.ball('gloss', pol(i * 2, .04 * (i > 0), .07 + .03 * (i == 0)), .04, ['#b02a20', '#c8a030', '#7a9a30', '#b02a20'][i], n=7)


@item('books')
def _(p):
    y = 0
    for i, c in enumerate(['#6a2020', '#2a4a3a', '#3a3a6a', '#7a5a2a']):
        t = p.r.uniform(.04, .07); w = p.r.uniform(.22, .3)
        with p.at((p.r.uniform(-.02, .02), y, 0), ry=p.r.uniform(-.4, .4)):
            p.box('paint', (0, t / 2, 0), (w, t, .18), c, bev=.006); p.box('paint', (.006, t / 2, 0), (w - .004, t * .7, .184), '#e0d4b0', bev=0)
        y += t


@item('scrolls')
def _(p):
    for i, (x, y, z, a) in enumerate([(0, .035, 0, 0), (.02, .035, .08, .1), (0, .095, .04, -.1), (.1, .035, -.15, 1.2)]):
        with p.at((x, y, z), ry=a):
            p.cyl('parchment', (-.16, 0, 0), (.16, 0, 0), .035, n=8); p.cyl('paint', (-.015, 0, 0), (.015, 0, 0), .038, col=RED, n=8, caps=False)


@item('papers')
def _(p):
    for i in range(5):
        with p.at((p.r.uniform(-.3, .3), .005 + i * .004, p.r.uniform(-.3, .3)), ry=p.r.uniform(0, 6)):
            p.sheet('parchment', lambda u, v: ((u - .5) * .22, .02 * (u - .5) ** 2 * 4, (.5 - v) * .3), 3, 1)


@item('basket')
def _(p):
    p.lathe('wicker', [(0, 0), (.18, 0), (.25, .25), (.26, .27), (.24, .27), (.17, .03), (0, .03)], n=12)
    p.tube('wicker', [V(math.cos(a) * .25, .26 + math.sin(a) * .22, 0) for a in np.linspace(0, math.pi, 9)], .015, n=5)
    for i in range(7): p.ball('gloss', pol(i * 2.4, .13 * math.sqrt(i / 7), .2 + .04 * (i < 2)), .06, '#b8321e' if i % 3 else '#d8a020', n=7)


@item('veg_crate')
def _(p):
    p.box(WOOD, (0, .02, 0), (.6, .03, .4), bev=0)
    for s in (-1, 1):
        for y in (.08, .2): p.box(WOOD, (0, y, s * .2), (.6, .09, .02), bev=.004); p.box(WOOD, (s * .3, y, 0), (.02, .09, .4), bev=.004)
    p.box('paint', (0, .15, 0), (.56, .1, .36), '#5a3a1a', bev=0)
    for i in range(12): p.ball('gloss', (-.22 + (i % 4) * .145, .23 + p.r.uniform(0, .03), -.12 + (i // 4) * .12), .065, p.r.choice(['#c0301c', '#d06a18', '#c8a020']), n=7)


@item('bread')
def _(p):
    p.box(WOOD, (0, .015, 0), (.45, .03, .28), bev=.008)
    p.ball('paint', (-.05, .08, 0), .1, '#b07a3a', n=10, k=(1.5, .7, 1), t0=.3)
    p.lathe('paint', [(0, 0), (.08, 0), (.08, .06), (0, .06)], (.14, .03, .05), '#e8c040', 8, a0=0, a1=4.5)


@item('broom')
def _(p):
    with p.at(rx=-.22):
        p.cyl(WOOD, (0, .3, 0), (0, 1.5, 0), .018, n=6)
        with p.at(k=(1, 1, .5)): p.lathe('straw', [(0, 0), (.16, 0), (.1, .2), (.04, .38), (0, .4)], n=10)
        p.ring('rope', (0, .3, 0), .06, .012, n=8, k=4)


@item('firewood')
def _(p):
    for row, n in enumerate((5, 4, 3)):
        for i in range(n):
            x = (i - (n - 1) / 2) * .17; y = .08 + row * .14; r = p.r.uniform(.07, .085); l = p.r.uniform(.3, .36)
            p.cyl('bark', (x, y, -l), (x, y, l), r, n=7, caps=False)
            for s in (-1, 1): p.cyl(WOOD, (x, y, s * (l - .01)), (x, y, s * l), r * .95, col=(1, .9, .75), n=7)


@item('planks')
def _(p):
    for i in range(6):
        with p.at((p.r.uniform(-.1, .1), .03 + i * .05, p.r.uniform(-.15, .15)), ry=p.r.uniform(-.25, .25)): p.box(ROUGH, (0, 0, 0), (1.6, .045, .22), bev=.006, grain=0)


@item('broken_planks')
def _(p):
    for i in range(6):
        L = p.r.uniform(.4, 1.0); w = p.r.uniform(.06, .1)
        with p.at((p.r.uniform(-.4, .4), .02 + i * .02, p.r.uniform(-.4, .4)), ry=p.r.uniform(0, 6), rz=p.r.uniform(-.1, .1)):
            with p.at(rx=-math.pi / 2): p.prism(ROUGH, [(-L / 2, -w), (L / 2, -w), (L / 2 - .1, -w * .3), (L / 2 + .08, w * .2), (L / 2 - .05, w), (-L / 2 + .05, w)], .035, bev=0, grain=0)


@item('rubble')
def _(p):
    for i in range(12):
        r = p.r.uniform(.06, .2) * (1.4 if i < 3 else 1); p.rock('stone_castle', pol(p.r.uniform(0, 6.28), p.r.uniform(0, .7) * (1.2 - r * 3), r * .4), r, n=7, k=(1.2, .7, 1))


@item('blocks')
def _(p):
    for i in range(5):
        s = p.r.uniform(.25, .5)
        with p.at((p.r.uniform(-.6, .6), s * .3 + (.3 if i == 4 else 0), p.r.uniform(-.5, .5)), ry=p.r.uniform(0, 3), rx=p.r.uniform(-.3, .3)): p.box('stone_castle', (0, 0, 0), (s * 1.5, s * .8, s), bev=.03, j=.2)


@item('column_fallen')
def _(p):
    fl = lambda a, y, r: r * (1 + .04 * math.cos(a * 12)) if r > .1 else r
    with p.at((-.6, .32, 0), rz=-math.pi / 2): p.lathe('stone_block', [(0, 0), (.32, 0), (.31, 1.1), (0, 1.15)], n=24, mod=fl)
    with p.at((.8, .3, .3), ry=.6, rz=-math.pi / 2): p.lathe('stone_block', [(0, 0), (.3, 0), (.3, .6), (0, .6)], n=24, mod=fl)


@item('shards')
def _(p):
    for i in range(9):
        with p.at(pol(p.r.uniform(0, 6.28), p.r.uniform(.05, .4), .0), ry=p.r.uniform(0, 6)):
            p.sheet('terracotta', lambda u, v: ((u - .5) * .14 * (1 - v * .5), .04 * math.sin(u * 3.14) + .005, (.5 - v) * .12), 3, 1, both=True)


@item('straw_pile')
def _(p):
    p.lathe('straw', [(.8, 0), (.6, .12), (.3, .25), (0, .3)], n=14, sharp=80, mod=lambda a, y, r: r * (1 + .15 * math.sin(a * 3 + 1) + .08 * math.sin(a * 7)))


@item('sacks')
def _(p):
    from props import sack
    for x, z, a, s in ((0, 0, 0, 1), (.5, .1, 1, .9), (.2, -.45, 2, 1.05)):
        with p.at((x, 0, z), ry=a): sack(p, s)
    p.cushion('burlap', (-.5, .14, .3), (.7, .28, .45), n=12, puff=.6, warp=.02)


@item('barrels')
def _(p):
    from props import barrel
    barrel(p, .9, .32, 12)
    with p.at((.66, 0, .1)): barrel(p, .8, .3, 12)
    with p.at((.2, .3, .75), ry=.4):
        with p.at((-.4, 0, 0), rz=-math.pi / 2): barrel(p, .8, .3, 12)


@item('crates')
def _(p):
    from props import crate
    crate(p, .8)
    with p.at((.75, 0, .1), ry=.3): crate(p, .6)
    with p.at((.05, .8, 0), ry=.5): crate(p, .55)


@item('shackles')
def _(p):
    p.chain(IRON, [(-.5, .02, 0), (-.2, .02, .15), (.1, .02, -.05), (.4, .02, .1)], .06)
    for c in ((-.58, .02, -.02), (.48, .02, .12)): p.ring(IRON, c, .08, .018, n=12, k=4)


@item('bone')
def _(p): bone(p, (-.25, .03, 0), (.25, .04, .05), .028); bone(p, (-.1, .07, -.2), (.05, .03, .25), .022)


@item('skull')
def _(p): skull(p, (0, 0, 0), 1.3, 0, -.2)


@item('big_bones')
def _(p):
    """Giant ribs half sunk in the ground."""
    for i in range(6):
        z = -1.5 + i * .55; k = 1.6 - abs(i - 2) * .18
        for s in (-1, 1):
            if (i, s) == (4, 1): continue
            p.curve('bone', [(s * .1, 1.5 * k, z), (s * .9 * k, 1.4 * k, z + .1), (s * 1.3 * k, .7 * k, z + .25), (s * 1.1 * k, -.2, z + .4)], [.09, .1, .08, .05], n=7, seg=10)
    for i in range(14): p.ball('bone', (0, 2.45 - abs(i - 5) * .06 - max(0, i - 8) * .2, -1.9 + i * .36), .17 - max(0, i - 8) * .015, n=7, k=(1.2, 1, .9))


@item('coins')
def _(p):
    p.lathe(GOLD, [(.7, 0), (.5, .12), (.25, .28), (0, .34)], n=16, sharp=80, mod=lambda a, y, r: r * (1 + .12 * math.sin(a * 3) + .05 * math.sin(a * 8)), uvs=3)
    for i in range(40):
        a = p.r.uniform(0, 6.28); d = p.r.uniform(.1, 1.0); y = max(0, .34 * (1 - d / .7)) + .01
        with p.at(pol(a, d, y), rx=p.r.uniform(-.5, .5) * (d < .7), rz=p.r.uniform(-.5, .5) * (d < .7)): p.cyl(GOLD, (0, 0, 0), (0, .008, 0), .035, n=7)


@item('goblet')
def _(p):
    p.lathe(GOLD, [(0, 0), (.05, 0), (.05, .01), (.012, .03), (.012, .1), (.05, .13), (.06, .22), (.054, .22), (.045, .14), (0, .13)], n=12)
    p.ball('gloss', (0, .17, .058), .012, '#c01828', n=6)


@item('helmet')
def _(p):
    with p.at((0, .12, 0), rz=1.3, ry=.5):
        with p.at((0, -.15, 0)): helm(p, None)


@item('shield')
def _(p):
    with p.at((0, .06, 0), rx=.12):
        p.lathe('paint', [(0, -.02), (.38, -.02), (.38, .01), (.2, .05), (0, .06)], n=20, colf=lambda a, y, r: hexc(RED if int(a / 1.5708 + 1e-4) % 2 else CREAM))
        p.ring(IRON, (0, 0, 0), .38, .025, n=20, k=4); p.ball(IRON, (0, .05, 0), .09, n=10, t0=.5)


@item('sword')
def _(p):
    with p.at((0, .1, 0), rz=.35, rx=.15):
        p.prism('steel', [(-.035, .7), (.035, .7), (.03, -.2), (-.03, -.2)], .014, bev=.005)
        p.box(BRASS, (0, .7, 0), (.26, .035, .04), bev=.01); p.cyl('leather', (0, .7, 0), (0, .88, 0), .02, n=6); p.ball(BRASS, (0, .9, 0), .035, n=8)


@item('spear')
def _(p):
    with p.at((0, .03, 0), rz=math.pi / 2 - .02):
        p.cyl(WOOD, (0, -1.1, 0), (0, 1.0, 0), .022, n=6)
        with p.at(k=(1, 1, .3)): p.lathe('steel', [(.03, 1.0), (.07, 1.1), (0, 1.35)], n=6)


@item('candles')
def _(p):
    p.lathe('wax', [(.16, 0), (.12, .02), (0, .03)], n=10)
    for i, h in enumerate((.3, .2, .14, .24, .1)):
        c = pol(i * 1.3, .08 if i else 0); r = .03 + .005 * (i % 2)
        p.lathe('wax', [(r * 1.2, 0), (r, .05), (r, h), (r * .6, h - .01), (0, h - .01)], c, n=8, sharp=70)
        p.lathe('glow', [(0, 0), (.012, .015), (.008, .035), (0, .055)], c + Y * (h + .005), '#ffb050', n=6, sharp=80)


@item('candelabra')
def _(p):
    p.lathe(BRASS, [(0, 0), (.22, 0), (.2, .04), (.05, .12), (.03, .3), (.05, .5), (.025, .6), (.025, 1.3), (.05, 1.4), (0, 1.42)], n=10)
    for i in range(5):
        c = pol(i * 1.2566, .25 if i else 0, 1.45 if i else 1.6)
        if i: p.curve(BRASS, [(0, 1.3, 0), pol(i * 1.2566, .15, 1.3), c], .014, n=5, seg=5)
        else: p.cyl(BRASS, (0, 1.4, 0), c, .02, n=6)
        p.lathe(BRASS, [(0, 0), (.05, .02), (0, .02)], c, n=8); p.cyl('wax', c, c + Y * .2, .022, n=8)
        p.lathe('glow', [(0, 0), (.013, .018), (.008, .04), (0, .06)], c + Y * .21, '#ffb050', n=6, sharp=80)


@item('urn')
def _(p):
    p.box('marble', (0, .4, 0), (.4, .8, .4), bev=.02); p.box('marble', (0, .05, 0), (.5, .1, .5), bev=.02); p.box('marble', (0, .82, 0), (.48, .06, .48), bev=.015)
    pot(p, [(.08, 0), (.06, .06), (.18, .2), (.2, .32), (.14, .4), (.17, .45)], 'marble', c=(0, .85, 0), n=16)
    for i in range(9): p.ball('paint', pol(i * 2.4, .13 * math.sqrt(i / 9), 1.3 + .1 * (1 - i / 9)), .06, ['#f0e8e0', '#e8a0b0', '#f0d060'][i % 3], n=6)
    p.ball('paint', (0, 1.28, 0), .17, '#3e6a2a', n=8, k=(1, .5, 1))


@item('flowerpot')
def _(p):
    pot(p, [(.16, 0), (.24, .36), (.27, .37), (.27, .44)], n=14)
    p.rock('foliage', (0, .62, 0), .3, n=10, rough=.2)
    for i in range(10):
        d = nz(V(p.r.uniform(-1, 1), p.r.uniform(0, 1), p.r.uniform(-1, 1))); p.ball('paint', V(0, .62, 0) + d * .3, .045, '#e04a5a' if i % 2 else '#f4f0e0', n=5)


@item('topiary')
def _(p):
    p.box('stone_white', (0, .25, 0), (.6, .5, .6), bev=.03, taper=(1.15, 1.15)); p.box('stone_white', (0, .52, 0), (.76, .08, .76), bev=.02)
    p.cyl('bark', (0, .5, 0), (0, 1.3, 0), .04, n=6)
    p.ball('foliage', (0, 1.5, 0), .42, n=14); p.ball('foliage', (0, 2.1, 0), .26, n=12)


@item('bollard')
def _(p):
    p.lathe('stone_white', [(0, 0), (.18, 0), (.18, .1), (.13, .15), (.11, .7), (.14, .75), (.14, .8), (0, .82)], n=10)
    p.ball(GOLD, (0, .92, 0), .11, n=10)


@item('lamp_post')
def _(p):
    p.lathe(IRON, [(0, 0), (.16, 0), (.14, .3), (.06, .5), (.045, 2.8), (.08, 2.85), (0, 2.9)], n=8)
    p.lathe('glow', [(.08, 2.9), (.16, 3.3)], col='#ffc070', n=6)
    p.lathe(IRON, [(.2, 3.3), (.2, 3.33), (.03, 3.5), (0, 3.65)], n=6)
    for i in range(6): p.cyl(IRON, pol(-i * 1.0472, .085, 2.9), pol(-i * 1.0472, .165, 3.3), .012, n=4)


@item('bedroll')
def _(p):
    with p.at((0, .14, 0), rz=math.pi / 2):
        p.lathe('cloth', [(0, -.4), (.12, -.4), (.14, -.37), (.14, .37), (.12, .4), (0, .4)], col='#7a4a3a', n=12)
        for y in (-.22, .22): p.ring('leather', (0, y, 0), .142, .012, n=12, k=4)


@item('cookpot')
def _(p):
    for i in range(3): p.cyl(WOOD, pol(i * 2.094, .6), pol(i * 2.094 + 3.14, .08, 1.5), .025, n=5)
    p.cyl(IRON, (0, 1.38, 0), (0, .85, 0), .008, n=4)
    p.lathe(IRON, [(0, .45), (.15, .47), (.22, .6), (.18, .75), (.2, .78), (.17, .78), (.16, .7), (0, .7)], col=(.6, .6, .6), n=14, sharp=60)
    p.tube(IRON, [V(math.cos(a) * .19, .76 + math.sin(a) * .12, 0) for a in np.linspace(0, 3.14, 7)], .008, n=4)


@item('stump_axe')
def _(p):
    p.cyl('bark', (0, 0, 0), (0, .5, 0), .32, .28, n=12, caps=False); p.cyl(WOOD, (0, .49, 0), (0, .51, 0), .275, col=(1, .9, .75), n=12)
    with p.at((0, .55, 0), rz=-.9):
        p.cyl(WOOD, (0, 0, 0), (0, .7, 0), .022, n=6); p.prism(IRON, [(.04, -.05), (.04, .06), (-.14, .1), (-.16, 0), (-.14, -.1)], .03, bev=.008)


@item('wheel')
def _(p):
    from props import wheel
    with p.at((0, .55, 0), rz=.3): wheel(p, (0, 0, 0), .55, spokes=10)


@item('gear')
def _(p):
    out = []
    for i in range(16):
        for f, r in ((0, .6), (.15, .72), (.5, .72), (.65, .6)): a = (i + f) / 16 * 6.2832; out.append((math.cos(a) * r, math.sin(a) * r))
    with p.at((0, .7, 0), rx=-.2):
        p.prism(WOOD, out, .12, bev=.015); p.cyl(IRON, (0, 0, -.1), (0, 0, .1), .12, n=10)
        for a in (0, 1.5708):
            with p.at(rz=a): p.box(WOOD, (0, 0, 0), (1.1, .12, .15), (.8, .75, .7), bev=.01)


@item('millstone')
def _(p):
    p.lathe('stone_block', [(.12, 0), (.7, 0), (.72, .03), (.72, .25), (.7, .28), (.12, .28), (.12, 0)], n=24)


@item('rope_coil')
def _(p):
    pts = [pol(t * 6.283 * 5, .3 - .12 * t + .02 * math.sin(t * 40), .025 + .05 * (t * 3 % 1) * .5 + t * .06) for t in np.linspace(0, 1, 90)]
    p.tube('rope', pts + [V(.5, .02, .2), V(.7, .02, .1)], .024, n=5)


@item('tools')
def _(p):
    for i, x in enumerate((-.15, .1, .3)):
        with p.at((x, 0, 0), rx=-.2, rz=(i - 1) * .08):
            p.cyl(WOOD, (0, .2, 0), (0, 1.6, 0), .02, n=5)
            if i == 0: p.prism(IRON, [(-.11, .28), (.11, .28), (.1, .08), (0, 0), (-.1, .08)], .015, bev=.004)
            elif i == 1:
                p.box(IRON, (0, 1.6, 0), (.24, .03, .02), bev=0)
                for k in (-1, 0, 1): p.cyl(IRON, (k * .1, 1.6, 0), (k * .1, 1.9, 0), .01, .003, n=4)
            else: p.box(WOOD, (0, .15, 0), (.45, .05, .05), bev=.005)


@item('bottles')
def _(p):
    for i, c in enumerate(('#2a4a2a', '#5a3a1a', '#2a3a5a', '#4a5a2a')):
        with p.at(pol(i * 1.9, .1 if i else 0), k=.8 + .15 * (i % 3)):
            p.lathe('gloss', [(0, 0), (.045, 0), (.045, .17), (.016, .24), (.016, .31), (0, .31)], col=c, n=8, sharp=60)


@item('dishes')
def _(p):
    for i in range(5): p.lathe('ceramic', [(0, 0), (.08, 0), (.14, .025), (.09, .015), (0, .014)], (p.r.uniform(-.01, .01), i * .022, 0), n=14)
    p.lathe('ceramic', [(0, 0), (.04, 0), (.045, .1), (.038, .1), (0, .02)], (.24, 0, .05), '#8aa0c0', n=10)


@item('rug')
def _(p):
    pal = [hexc(c) for c in ('#7a2420', '#c8a050', '#2c3a5a', '#7a2420', '#c8a050')]
    for i, (r, c) in enumerate(zip((1.2, 1.05, .95, .6, .3), pal)):
        with p.at(k=(1.3, 1, 1)): p.lathe('cloth', [(r, .004 + i * .003), (r, .012 + i * .003), (0, .012 + i * .003)], col=c, n=28, j=0)


@item('cushion')
def _(p): p.cushion('velvet', (0, .1, 0), (.6, .2, .6), '#7a1a2a', 12, .5)


@item('trough')
def _(p):
    p.box(WOOD, (0, .25, 0), (1.6, .05, .5), grain=0)
    for s in (-1, 1):
        p.box(WOOD, (0, .4, s * .27), (1.7, .36, .05), grain=0); p.box(WOOD, (s * .82, .4, 0), (.05, .36, .5), grain=2)
        for z in (-1, 1): p.box(WOOD, (s * .7, .3, z * .32), (.08, .6, .08), grain=1)
    p.box('gloss', (0, .5, 0), (1.6, .01, .5), '#2a3a3a', bev=0)


@item('lily_debris')
def _(p):
    """Floating sticks and leaves for swamp water."""
    for i in range(5):
        c = pol(p.r.uniform(0, 6.28), p.r.uniform(0, .8)); d = pol(p.r.uniform(0, 6.28), p.r.uniform(.2, .6))
        p.tube('bark', [c - d, c + Y * .02, c + d], [.025, .03, .015], n=5)


@item('pinecones')
def _(p):
    for i in range(6):
        with p.at(pol(i * 2.4, .15 * i, .04), ry=i, rz=1.4): p.lathe('paint', [(0, -.06), (.035, -.03), (.04, 0), (.03, .04), (0, .08)], col='#5a3a22', n=7, sharp=20)


@item('driftwood')
def _(p):
    p.curve(ROUGH, [(-1, .08, 0), (-.3, .12, .1), (.4, .1, -.05), (1.1, .06, .1)], [.1, .12, .09, .04], (1, 1, 1), n=7, seg=8)
    p.curve(ROUGH, [(.2, .1, 0), (.5, .3, .3), (.8, .35, .5)], [.05, .03, .01], n=5, seg=5)
