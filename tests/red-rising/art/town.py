# Building blocks shared by the castles and towns. Front faces -Y.
from reg import *


def window(m, x, y, z, w=.8, h=1.5, lit=True, frame=ASHLAR, rz=0, arch=True):
    with m.at(x, y, z, rz):
        pane = WARM if lit is True else (lit or PANE)
        m.box(pane, 0, -.02, 0, w, .06, h)
        for s in (-1, 1): m.box(frame, s * (w / 2 + .1), -.1, -.05, .2, .3, h + .1)
        m.box(frame, 0, -.14, -.2, w + .6, .4, .18, .03)
        if arch: m.arch(frame, 0, -.1, h - .01, w, .01, .2, .3, 6, pointed=.3); m.wall(pane, [(-w / 2, 0), (w / 2, 0), (w * .3, w * .45), (0, w * .62), (-w * .3, w * .45)], .06, 0, -.02, h)
        else: m.box(frame, 0, -.1, h, w + .5, .32, .25)
        m.box(WOOD, 0, -.07, 0, .06, .06, h); m.box(WOOD, 0, -.07, h * .55, w, .06, .06)


def door(m, x, y, z, w=1.4, h=2.3, frame=ASHLAR, rz=0, leaf=WOOD):
    with m.at(x, y, z, rz):
        m.box(leaf, 0, -.04, 0, w, .1, h)
        m.wall(leaf, [(-w / 2, 0), (w / 2, 0), (w * .35, w * .4), (0, w * .6), (-w * .35, w * .4)], .1, 0, -.04, h)
        m.arch(frame, 0, -.15, 0, w, h, .3, .45, 8, pointed=.25)
        for k in (.25, .7): m.box(IRONM, 0, -.11, h * k, w * .9, .04, .08)
        m.ball(BRONZE, w * .25, -.14, h * .45, .06, sub=1)


def chimney(m, x, y, z, h=4, mat=CASTLE):
    m.box(mat, x, y, z, 1.1, 1.1, h); m.box(ASHLAR, x, y, z + h, 1.4, 1.4, .3, .05); m.mark(f'chim{len(m.marks)}', x, y, z + h + .4)


def tower(m, R=4, H=30, wall=CASTLE, roof=SLATE, n=12, seed=1, spire=2.2, lit=.4):
    r = random.Random(seed)
    m.lathe(wall, [(R * 1.2, -3), (R, 4), (R * .92, H), (R * 1.08, H + .8), (R * 1.08, H + 2), (0, H + 2)], n=n, smooth=n > 8)
    m.lathe(roof, [(R * 1.2, H + 1.8), (R * .7, H + 2 + R * .7), (R * .25, H + 2 + R * spire * .7), (0, H + 2 + R * spire)], n=n, smooth=n > 8)
    m.rod(IRONM, (0, 0, H + R * spire), (0, 0, H + R * spire + 5), .08, .02, 5)
    for i in range(int(H // 6)):
        a = r.uniform(0, 360); z = 6 + i * 5.5
        with m.at(rz=a): window(m, 0, -R * .95, z, .6, 1.6, r.random() < lit, arch=False)


@model()
def palaceWall(m):
    m.box(CASTLE, 0, 0, -2, 20, 3, 12, top=(1, .8))
    for i in range(10): m.box(CASTLE, -9 + i * 2, -1, 10, 1.2, .6, 1.2)
    for x in (-6, 6): m.box(CASTLE, x, -1.8, -2, 1.6, 1.6, 10, top=(.8, .3))
@model()
def gatehouse(m):
    m.arch(CASTLE, 0, 0, 0, 6, 5, 3, 6, 12, pointed=.3, fill=13)
    m.gable(SLATE, 0, 0, 13, 6, 12, 5, .5, .3, CASTLE, rz=90)
    for s in (-1, 1):
        with m.at(s * 8, 0): tower(m, 3.5, 18, seed=s + 20)
        m.box(WARM, s * 3.6, -3.2, 3, .3, .3, .5)


@model()
def pool(m):
    r = random.Random(2)
    m.cyl(glass('#0a1014'), 0, 0, -.1, 3, .22, n=24)
    for i in range(18):
        a = i / 18 * 6.283; m.rock(ROCK, math.cos(a) * 3.2, math.sin(a) * 3.2, .1, r.uniform(.5, .9), (1.2, 1, .6), i, 2, math.degrees(a))


AW, AH, AT, AD = 16, 12, 4, 7


@model()
def bridge(m):
    """Small stone bridge."""
    m.arch(RUBBLE, 0, 0, -5, 14, 1, 1.2, 5, 14, fill=10.5)
    for s in (-1, 1):
        m.box(RUBBLE, s * 12, 0, -5, 8, 5, 10.5); m.box(RUBBLE, 0, s * 2.3, 5.5, 32, .5, 1)




def lodge(m, W, D, H, seed=1):
    r = random.Random(seed); w = M('planks', '#d8b8a0'); t = M('timber', '#a08070')
    m.box(RUBBLE, 0, 0, -1.5, W + .4, D + .4, 2.1)
    m.box(w, 0, 0, .6, W, D, H)
    for i in range(int(W // 2) + 1):
        for s in (-1, 1): m.box(t, -W / 2 + i * W / int(W // 2), s * D / 2, .5, .25, .25, H + .1)
    m.gable(M('slate', '#8a8078', 1.5), 0, 0, H + .6, W, D, W * .55, 1.0, .25, w)
    m.box(t, 0, -D / 2 - .05, .6, 1.2, .15, 2.1); m.box(WOOD, 0, -D / 2 - 1, 0, 2.4, 2, .6)
    for s in (-1, 1):
        window(m, s * W * .3, -D / 2, 1.6, .8, .9, r.random() < .7, t, arch=False)
        window(m, s * W / 2, 0, 1.6, 1, .9, True, t, s * 90, False)
    chimney(m, -W * .3, D * .25, 0, H + W * .55 + 1.5, RUBBLE)


@model()
def lodge1(m): lodge(m, 5, 6, 2.8, 1)
@model()
def lodge2(m): lodge(m, 8, 14, 3.6, 2)


@model()
def barn(m):
    m.box(RUBBLE, 0, 0, -2, 10, 16, 5); m.box(PLANK, 0, 0, 3, 10, 16, 3)
    m.gable(M('timber', '#6a6058', 1.5), 0, 0, 6, 10, 16, 6, .7, .3, PLANK)
    m.box(TIMBER, 0, -8.05, 0, 3.5, .2, 4)
@model()
def haystack(m): m.lathe(M('stubble', '#e0c080'), [(1.6, 0), (1.8, 1), (1.3, 2.2), (.3, 3.2), (0, 3.3)], n=14, jit=.1); m.rod(TIMBER, (0, 0, 3), (0, 0, 4), .05)
@model()
def fence(m):
    for i in range(4): m.box(TIMBER, -3 + i * 2, 0, -.3, .15, .15, 1.6)
    for z in (.5, 1.0): m.box(TIMBER, 0, 0, z, 6.2, .08, .12)
@model()
def stoneWall(m):
    r = random.Random(1); m.box(RUBBLE, 0, 0, -.5, 8, .8, 1.5, top=(1, .7))
    for i in range(10): m.rock(ROCK, -3.6 + i * .8, 0, 1.05, .35, (1.2, .9, .5), i, 1)




@model()
def lampPost(m):
    m.cyl(IRONM, 0, 0, 0, .25, 9, .1, 8); m.tube(IRONM, curve([(0, 0, 8.8), (0, -.3, 9.6), (0, -1.5, 9.7)], 4), .07, 6)
    m.box(IRONM, 0, -1.6, 9.5, .5, .9, .2, .05); m.box(glow('#ffe8c8'), 0, -1.6, 9.45, .4, .8, .06); m.mark('lamp', 0, -1.6, 9.2)
@model()
def lantern(m):
    m.cyl(IRONM, 0, 0, 0, .12, 3.4, .06, 8); m.cyl(IRONM, 0, 0, 0, .2, .5, .12, 8)
    m.cyl(WARM, 0, 0, 3.4, .16, .45, .22, 6); m.cyl(IRONM, 0, 0, 3.85, .3, .3, .02, 6); m.mark('lamp', 0, 0, 3.6)


@model()
def lumber(m):
    for j in range(8):
        for i in range(5): m.box(RAW, (i - 2) * .42, 0, j * .16, .38, 4, .12)
@model()
def watchtower(m):
    for sx in (-1, 1):
        for sy in (-1, 1): m.beam(TIMBER, (sx * 1.8, sy * 1.8, -.5), (sx * 1.2, sy * 1.2, 7), .25)
    for z in (2, 4.5):
        for s in (-1, 1): m.beam(TIMBER, (-1.6, s * 1.5, z - 1.5), (1.4, s * 1.4, z + 1.5), .12); m.beam(TIMBER, (s * 1.5, -1.6, z - 1.5), (s * 1.4, 1.4, z + 1.5), .12)
    m.box(PLANK, 0, 0, 7, 3.4, 3.4, 1.2); m.prism(IRON, ngon(2.8, 4, 45), 1.5, z=9.4, top=.05)
    for sx in (-1, 1):
        for sy in (-1, 1): m.box(TIMBER, sx * 1.5, sy * 1.5, 8, .15, .15, 1.5)
    m.cyl(COLD, 0, -1.8, 8.6, .3, .3, n=12, rx=90); m.mark('lamp', 0, -2.2, 8.6)


