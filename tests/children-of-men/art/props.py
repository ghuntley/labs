"""Hand-modelled props. Origin on the floor, front faces +Z."""
import math, random
import numpy as np
from kit import *
import vehicles as VH

P = {}
PI = math.pi


def prop(f=None, **kw):
    def deco(fn):
        P[fn.__name__] = (fn, kw); return fn
    return deco(f) if f else deco


OAK, DARK, PINE = '#b08a60', '#6a4a34', '#c8a878'

# ------------------------------------------------------------ furniture
def legs(m, w, d, h, r=.03, turned=True):
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z = sx * w / 2, sz * d / 2
            if turned: m.lathe([(r * .6, 0), (r * .8, h * .1), (r * .7, h * .6), (r * 1.2, h * .75), (r, h * .85), (r, h)], 8, x, 0, z)
            else: m.cbox(x, 0, z, r * 1.6, h, r * 1.6)


@prop
def table(m):
    m.m('oak', OAK); m.rbox(-.8, .72, -.45, .8, .76, .45, .012); m.box(-.72, .62, -.38, .72, .72, .38); legs(m, 1.4, .72, .64, .035)


@prop
def longtable(m):
    m.m('wood', '#a07858'); m.rbox(-2.4, .73, -.55, 2.4, .79, .55, .015); m.box(-2.3, .62, -.46, 2.3, .73, .46)
    for x in (-2.2, 0, 2.2):
        with m.at(x): legs(m, .01, .86, .64, .05)


@prop
def roundtable(m):
    m.m('wood', '#a07858'); m.lathe([(0, 0), (.3, 0), (.28, .04), (.08, .12), (.05, .4), (.08, .55), (.06, .7), (.5, .72), (.5, .76), (0, .76)], 20)


@prop
def ovaltable(m):
    m.m('wood', '#8a5a40')
    with m.at(sc=(1.7, 1, 1)): m.lathe([(0, .72), (.95, .72), (.97, .75), (.95, .78), (0, .78)], 32, smooth=False)
    for x in (-.8, .8): m.lathe([(0, 0), (.35, 0), (.3, .06), (.1, .15), (.08, .6), (.2, .72)], 12, x)


@prop
def clothed(m):
    """Small dining table with a white cloth."""
    m.m('linen', '#f0ece4')
    a = np.linspace(0, 2 * PI, 33); G = []
    for r, y, f in ((0, .77, 0), (.42, .77, 0), (.45, .75, 0), (.48, .6, .02), (.52, .42, .04)):
        rr = r + f * np.sin(a * 9); G.append(np.stack([rr * np.cos(a), np.full(33, y), rr * np.sin(a)], 1))
    m.sheet(G, lambda c: c * [1, 0, 1] + [0, .3, 0])
    m.m('wood', DARK); m.cyl(0, 0, 0, .04, .5); m.cyl(0, 0, 0, .25, .03)


@prop
def wchair(m):
    m.m('oak', OAK); m.rbox(-.21, .43, -.2, .21, .47, .21, .01); legs(m, .36, .35, .44, .02, False)
    for sx in (-1, 1): m.beam((sx * .18, .45, -.18), (sx * .18, .95, -.23), .035)
    m.beam((-.2, .9, -.225), (.2, .9, -.225), .03, .1)
    for x in (-.08, 0, .08): m.beam((x, .47, -.18), (x, .86, -.22), .025, .015)


@prop
def stool(m):
    m.m('oak', OAK); m.cyl(0, .42, 0, .17, .04, 14)
    for i in range(3):
        a = i * 2.094; m.rod((.17 * math.cos(a), 0, .17 * math.sin(a)), (.1 * math.cos(a), .43, .1 * math.sin(a)), .018)


@prop
def desk2(m):
    """Pedestal writing desk."""
    m.m('wood', '#9a6a4a'); m.rbox(-.75, .73, -.4, .75, .77, .4, .01)
    m.m('leather', '#3a5a40'); m.box(-.55, .77, -.28, .55, .775, .28)
    m.m('wood', '#9a6a4a')
    for sx in (-1, 1):
        m.cbox(sx * .52, 0, 0, .42, .73, .74)
        for i in range(3):
            m.m('wood', '#a87a58'); m.rbox(sx * .52 - .18, .08 + i * .21, .37, sx * .52 + .18, .26 + i * .21, .385, .005)
            m.m('gold', '#c8a050'); m.ball(sx * .52, .17 + i * .21, .395, .015, 6)
        m.m('wood', '#9a6a4a')
    m.box(-.31, .3, -.37, .31, .73, -.35)


@prop
def swivel(m):
    m.m('leather', '#5a2a1a'); m.rbox(-.25, .42, -.24, .25, .52, .24, .04, 2); m.rbox(-.24, .55, -.3, .24, 1.05, -.2, .04, 2)
    for sx in (-1, 1): m.rbox(sx * .27 - .04, .62, -.22, sx * .27 + .04, .68, .18, .02); m.box(sx * .27 - .02, .5, .1, sx * .27 + .02, .63, .14)
    m.m('metal', '#333333'); m.cyl(0, .08, 0, .03, .35)
    for i in range(5):
        a = i * 1.2566; m.rod((0, .1, 0), (.3 * math.cos(a), .04, .3 * math.sin(a)), .02)


@prop
def bookcase(m):
    w, h, d = 1.6, 2.4, .34
    m.m('wood', '#8a6048')
    for sx in (-1, 1): m.box(sx * w / 2 - .03, 0, -d / 2, sx * w / 2 + .03, h, d / 2)
    m.box(-w / 2, 0, -d / 2, w / 2, h, -d / 2 + .02); m.box(-w / 2 - .05, h, -d / 2, w / 2 + .05, h + .08, d / 2 + .04); m.box(-w / 2, 0, -d / 2, w / 2, .1, d / 2)
    shelfbooks(m, -w / 2 + .03, w / 2 - .03, .1, 6, .38, -d / 2 + .03, d / 2 - .03)


def shelfbooks(m, x0, x1, y0, n, step, z0, z1, mat='wood', tint='#8a6048'):
    r = m.rng
    for i in range(n):
        y = y0 + i * step
        m.m(mat, tint); m.box(x0, y - .03, z0, x1, y, z1 + .02, skip='lr')
        row = r.randrange(4); v0 = 1 - (row + 1) / 4; u = r.random(); L = (x1 - x0) / 1.4; hh = step - .04
        m.m('books'); m.quad((x0, y, z1 - .04), (x1, y, z1 - .04), (x1, y + hh, z1 - .04), (x0, y + hh, z1 - .04), [(u, v0), (u + L, v0), (u + L, v0 + .25), (u, v0 + .25)], sub=0)
        # a few volumes stand proud of the row or lean
        q = random.Random(int(u * 1e6))
        for _ in range(q.randint(1, 3)):
            bw, bh = q.uniform(.025, .06), hh * q.uniform(.7, .95); bx = q.uniform(x0 + .08, max(x0 + .09, x1 - .12))
            m.m('leather', q.choice(['#5a1e1a', '#3b2416', '#1f3326', '#23304a', '#6b4a22', '#2b2b2b']))
            with m.at(bx, y, z1 - .04, rz=q.choice((0, 0, .12, -.1))):
                m.box(-bw / 2, 0, -.03, bw / 2, bh, .018, skip='bd', bev=-1)
                m.m('gold', '#a08040'); m.quad((-bw / 2 + .004, bh * .8, .019), (bw / 2 - .004, bh * .8, .019), (bw / 2 - .004, bh * .83, .019), (-bw / 2 + .004, bh * .83, .019), sub=0)


@prop
def fourposter(m):
    m.m('wood', '#8a5a40')
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.lathe([(.05, 0), (.05, .5), (.07, .6), (.04, .8), (.06, 1.0), (.035, 1.3), (.03, 2.1), (.05, 2.15), (0, 2.25)], 10, sx * .55, 0, sz * 1.02)
    m.box(-.55, .3, -1.02, .55, .45, 1.02); m.box(-.55, .45, -1.04, .55, 1.2, -1.0)
    for sz in (-1, 1): m.box(-.55, 2.05, sz * 1.02 - .02, .55, 2.12, sz * 1.02 + .02)
    for sx in (-1, 1): m.box(sx * .55 - .02, 2.05, -1.02, sx * .55 + .02, 2.12, 1.02)
    m.m('quilt'); m.rbox(-.52, .45, -.98, .52, .66, .98, .06, 2)
    m.m('linen', '#f4f0e8'); m.rbox(-.35, .64, -.92, .35, .78, -.55, .06, 2)
    m.m('velvet', '#7a3a3a'); m.box(-.58, 1.9, -1.05, .58, 2.12, 1.05, skip='td')


@prop
def singlebed(m):
    m.m('oak', OAK); m.box(-.48, .25, -1, .48, .4, 1); m.box(-.5, 0, -1.04, .5, 1.0, -1.0); m.box(-.5, 0, 1.0, .5, .6, 1.04)
    m.m('linen', '#f0ece4'); m.rbox(-.46, .4, -.98, .46, .58, .98, .05, 2); m.rbox(-.32, .57, -.92, .32, .7, -.58, .05, 2)
    m.m('chintz'); m.rbox(-.49, .42, -.4, .49, .62, 1.0, .05, 2)


@prop
def chest(m):
    """Bow-fronted chest of drawers."""
    out = [(-.5, -.25), (.5, -.25)] + [(.5 - i / 8, .22 + .06 * math.sin(PI * i / 8)) for i in range(9)]
    m.m('wood', '#a06a48'); m.prism(out, .12, .95); m.prism([(x * 1.04, z * 1.06) for x, z in out], .95, .99)
    for sx in (-1, 1):
        for sz in (-1, 1): m.cyl(sx * .44, 0, sz * .2, .03, .12, 8, .04)
    for i in range(4):
        y = .22 + i * .2
        m.m('matte', '#20140c'); m.tube([(x, y - .08, z + .003) for x, z in out[2:]], .005, 4)
        m.m('gold', '#c8a050')
        for sx in (-1, 1): m.ball(sx * .25, y, .275, .018, 6)


@prop
def wardrobe(m):
    m.m('wood', '#8a6048'); m.cbox(0, 0, 0, 1.2, 2.0, .6); m.cbox(0, 2.0, 0, 1.3, .1, .68)
    for sx in (-1, 1):
        m.m('wood', '#9a7058'); m.rbox(sx * .29 - .26, .15, .3, sx * .29 + .26, 1.9, .32, .01)
        for a, b in ((.25, .8), (.92, 1.8)): m.box(sx * .29 - .18, a, .32, sx * .29 + .18, b, .335, skip='b')
        m.m('gold', '#c8a050'); m.ball(sx * .06, 1.0, .33, .015, 6)


@prop
def dresser(m):
    m.m('oak', '#a08060'); m.cbox(0, 0, 0, 1.5, .9, .5); m.box(-.75, .9, -.25, .75, 2.0, -.22)
    for sx in (-1, 1): m.box(sx * .75 - .02, .9, -.25, sx * .75 + .02, 2.0, 0)
    for i in range(3):
        y = 1.25 + i * .36; m.m('oak', '#a08060'); m.box(-.75, y, -.25, .75, y + .03, 0)
        if i < 2:
            for j in range(6):
                m.m('gloss', ['#e8e4dc', '#c8d4e4', '#e8e4dc'][j % 3])
                with m.at(-.6 + j * .24, y + .14, -.17, rx=1.35): m.lathe([(0, 0), (.07, 0), (.11, .02), (0, .008)], 12, smooth=False)
    m.m('oak', '#a08060'); m.box(-.8, 2.0, -.25, .8, 2.06, .04)
    m.m('oak', '#b09070')
    for i in range(3):
        m.m('oak', '#b09070'); m.rbox(-.7 + i * .48, .12, .25, -.26 + i * .48, .8, .265, .008); m.box(-.63 + i * .48, .2, .265, -.33 + i * .48, .72, .278, skip='b')
        m.m('gold', '#a08040'); m.ball(-.31 + i * .48, .5, .28, .015, 6)


@prop
def counter(m):
    """Kitchen run, 2.4 m."""
    m.m('paint', '#c8c0a8'); m.box(-1.2, .1, -.3, 1.2, .86, .28); m.m('matte', '#222222'); m.box(-1.2, 0, -.3, 1.2, .1, .22)
    for i in range(4):
        x = -1.2 + i * .6; m.m('paint', '#d4ccb4'); m.rbox(x + .02, .13, .28, x + .58, .68, .3, .008); m.rbox(x + .02, .7, .28, x + .58, .84, .3, .008)
        m.m('chrome', '#aaaaaa'); m.box(x + .25, .76, .3, x + .35, .775, .32); m.box(x + .5, .55, .3, x + .515, .64, .32)
    m.m('oak', '#b89870'); m.box(-1.22, .86, -.3, 1.22, .9, .33)
    m.m('gloss', '#f0f0f0'); m.box(.3, .9, -.2, .9, .905, .2); m.m('metal', '#888888'); m.box(.36, .9, -.15, .84, .908, .15)
    m.m('chrome', '#cccccc'); m.tube([(.6, .9, -.24), (.6, 1.15, -.24), (.6, 1.18, -.15), (.6, 1.12, -.08)], .015)


@prop
def aga(m):
    m.m('gloss', '#d8ccb0'); m.rbox(-.5, 0, -.33, .5, .85, .33, .03); m.m('metal', '#222222'); m.box(-.5, .85, -.33, .5, .88, .33)
    m.m('chrome', '#bbbbbb')
    for x in (-.25, .25): m.lathe([(.2, .88), (.17, .95), (0, .98)], 14, x, 0, .02)
    m.rod((-.5, .8, .4), (.5, .8, .4), .015)
    for x in (-.24, .24):
        for y in (.15, .45): m.m('gloss', '#cfc3a5'); m.rbox(x - .2, y, .33, x + .2, y + .25, .36, .02)
    m.m('metal', '#222222'); m.cyl(.3, .88, -.25, .07, 1.4)


@prop
def fridge(m):
    m.m('gloss', '#e8e6e0'); m.rbox(-.35, 0, -.33, .35, 1.75, .33, .04, 2); m.m('matte', '#555555'); m.box(-.34, 1.2, .33, .34, 1.21, .335)
    m.m('chrome', '#bbbbbb'); m.box(.26, .8, .33, .28, 1.1, .36); m.box(.26, 1.3, .33, .28, 1.5, .36)


@prop
def flattv(m):
    m.m('wood', '#6a5040'); m.cbox(0, 0, 0, 1.4, .5, .45); m.m('gloss', '#111111'); m.rbox(-.65, .6, -.03, .65, 1.35, .03, .01); m.cbox(0, .5, 0, .3, .1, .2)
    m.m('glow', '#1c2430'); m.card(0, .63, .032, 1.24, .69); m.m('glow', '#3a3028'); m.card(0, .7, .034, .4, .45)


@prop
def pew(m):
    m.m('wood', '#8a6448'); L = 2.6
    m.box(-L / 2, .42, -.2, L / 2, .46, .2)
    with m.at(0, .44, -.2, rx=-.15): m.box(-L / 2, 0, -.02, L / 2, .5, .02)
    for sx in (-1, 0, 1):
        with m.at(sx * L / 2, 0, 0, ry=-PI / 2): m.extrude([(-.32, 0), (.24, 0), (.24, .62), (.1, .7), (-.15, .7), (-.22, 1.0), (-.32, 1.0)], -.025, .025)
        m.lathe([(.03, 0), (.02, .04), (.05, .09), (.02, .15), (0, .17)], 8, sx * L / 2, 1.0, -.27)  # poppy head
    with m.at(0, .44, -.2, rx=-.15): m.box(-L / 2, .5, -.035, L / 2, .54, .035); m.box(-L / 2, .2, -.08, L / 2, .22, -.02)


@prop
def boxpew(m):
    m.m('oak', '#c8b090'); m.box(-1.2, 0, -.6, 1.2, 1.05, -.56); m.box(-1.2, 0, .56, 1.2, 1.05, .6); m.box(1.16, 0, -.6, 1.2, 1.05, .6)
    m.box(-1.2, 0, -.6, -1.16, 1.05, 0); m.box(-1.16, .42, -.56, 1.16, .46, -.2)
    m.m('oak', '#b09878')
    for z in (-.6, .56): m.box(-1.22, 1.05, z - .02, 1.22, 1.09, z + .06)
    for i in range(4):
        for sg in (-1, 1): m.box(-1.1 + i * .57, .2, sg * .6, -.67 + i * .57, .92, sg * .615)


@prop
def altar(m):
    m.m('stone', '#b8b0a0'); m.cbox(0, 0, 0, 2.0, .95, .8)
    m.m('velvet', '#6a1a20'); m.box(-1.02, .1, .4, 1.02, .95, .42)
    m.m('gold', '#c8a040'); m.box(-.04, .3, .42, .04, .8, .425); m.box(-.18, .6, .42, .18, .67, .425)
    m.m('linen', '#f4f0e8'); m.box(-1.05, .95, -.42, 1.05, .97, .43); m.box(-1.05, .6, -.42, -1.03, .97, .43); m.box(1.03, .6, -.42, 1.05, .97, .43)
    for x in (-.7, .7):
        with m.at(x, .97, -.15): candlestick(m)
    m.m('gold', '#c8a040'); m.lathe([(.1, .97), (.08, 1.02), (.02, 1.08), (.02, 1.1)], 10, 0, 0, -.2); m.cbox(0, 1.08, -.2, .035, .55, .03); m.cbox(0, 1.42, -.2, .3, .035, .03)


@prop
def candlestick(m):
    m.m('gold', '#c8a040'); m.lathe([(0, 0), (.07, 0), (.06, .02), (.015, .06), (.025, .12), (.012, .16), (.015, .24), (.035, .26), (0, .26)], 10)
    m.m('wax', '#efe6d0'); m.cyl(0, .26, 0, .014, .2, 8)
    m.m('glow', '#ffb050'); m.ball(0, .485, 0, .012, 6, sy=2)


@prop
def candle(m):
    m.m('wax', '#efe6d0'); m.cyl(0, 0, 0, .03, .12, 10); m.m('glow', '#ffb050'); m.ball(0, .145, 0, .012, 6, sy=2)


@prop
def tealights(m):
    for i in range(8):
        x = (i - 3.5) * .22
        m.m('metal', '#aaaaaa'); m.cyl(x, 0, 0, .02, .015, 8); m.m('glow', '#ffa040'); m.ball(x, .035, 0, .009, 6, sy=1.8)


@prop
def font(m):
    m.m('stone', '#b0a898'); m.lathe([(0, 0), (.45, 0), (.45, .12), (.25, .15), (.2, .55), (.42, .7), (.45, 1.0), (.35, 1.0), (.3, .85), (0, .85)], 8, smooth=False)


@prop
def lectern(m):
    m.m('wood', '#7a5a40'); m.lathe([(.25, 0), (.25, .05), (.06, .12), (.05, 1.05), (.1, 1.1)], 8)
    with m.at(0, 1.15, 0, rx=.4):
        m.cbox(0, 0, 0, .5, .03, .38); m.m('leather', '#4a1c18'); m.cbox(0, .03, 0, .42, .012, .3)
        for sx in (-1, 1):
            with m.at(sx * .1, .042, 0, rz=sx * .08): m.m('matte', '#b8ae94'); m.cbox(0, 0, 0, .19, .025, .27)


@prop
def plinth(m):
    m.m('stone', '#c8c4bc'); m.cbox(0, 0, 0, .5, .1, .5); m.cbox(0, .1, 0, .4, .95, .4); m.cbox(0, 1.05, 0, .48, .08, .48)


@prop
def vitrine(m):
    m.m('wood', '#5a4030'); m.cbox(0, 0, 0, 1.6, .8, .8)
    for sx in (-1, 1):
        for sz in (-1, 1): m.cbox(sx * .78, .8, sz * .38, .04, 1.2, .04)
    m.cbox(0, 2.0, 0, 1.64, .08, .84); m.m('velvet', '#3a4a40'); m.cbox(0, .8, 0, 1.52, .01, .72)
    m.m('wood', '#5a4030'); m.box(-.78, 1.39, -.38, .78, 1.41, .38)
    m.m('clear'); m.quad((-.78, .8, .38), (.78, .8, .38), (.78, 2, .38), (-.78, 2, .38)); m.quad((-.78, .8, -.38), (.78, .8, -.38), (.78, 2, -.38), (-.78, 2, -.38))
    for sx in (-.78, .78): m.quad((sx, .8, -.38), (sx, .8, .38), (sx, 2, .38), (sx, 2, -.38))
    r = m.rng
    for i in range(9):
        x, z, y = r.uniform(-.65, .65), r.uniform(-.28, .28), (.81 if i < 5 else 1.41)
        m.m('matte', r.choice(['#c8b898', '#7a4a2a', '#a08050', '#3a5a6a', '#8a2a20']))
        k = r.randrange(3)
        if k == 0: m.lathe([(0, 0), (.06, 0), (.1, .1), (.05, .2), (.07, .25)], 10, x, y, z)
        elif k == 1: m.ball(x, y + .12, z, .08, 8, sy=1.5, sz=.6)
        else: m.rod((x - .15, y + .02, z), (x + .15, y + .02, z + .05), .02)


@prop
def totem(m):
    """A weathered cedar house pole: stacked carved figures in low relief with faded pigment."""
    cedar, black, red, teal = (tintfor('wood', c) for c in ('#7c6a58', '#2a2622', '#7a3a2c', '#4a6a66'))
    H, N = 10.5, 7; seg = H / N
    ny, na = 210, 56
    Y, A = np.meshgrid(np.linspace(0, H, ny), PI * np.sign(np.linspace(-1, 1, na)) * np.abs(np.linspace(-1, 1, na)) ** 1.5, indexing='ij')
    k = np.minimum((Y / seg).astype(int), N - 1); v = (Y - k * seg) / seg; u = np.abs(A)  # u: 0 at the front
    sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
    ov = lambda cu, cv, ru, rv, tilt=0: np.hypot((u - cu) / ru, (v - cv - tilt * (u - cu)) / rv)
    R = .52 - .16 * Y / H
    front = 1 - sm(1.3, 1.9, u)
    rel = .07 * np.sin(PI * np.clip(v, 0, 1)) ** .5 - .06
    eye = ov(.5, .66, .3, .075, .08); brow = ov(.52, .77, .4, .04, .1); mouth = ov(0, .42, .62, .06, -.06)
    nose = ov(0, .56, .16, .12); limb = ov(.75, .2, .35, .13, -.1)
    rel = rel + front * (.05 * (1 - sm(.7, 1.1, brow)) + .03 * (1 - sm(.8, 1.1, eye)) - .04 * (1 - sm(.4, .6, eye)) + .09 * (1 - sm(.5, 1.2, nose))
                         - .05 * (1 - sm(.6, 1.0, mouth)) + .05 * (1 - sm(.7, 1.1, limb)) - .03 * (1 - sm(.3, .5, limb)))
    rel = rel * (.4 + .6 * front)
    rr = R + rel
    G = np.stack([rr * np.sin(A), Y, rr * np.cos(A)], -1)
    C = np.broadcast_to(cedar, G.shape).copy()
    def paint(mask, c, amt=.75):
        nonlocal C
        w = (mask * front * amt)[..., None]; C = C * (1 - w) + c * w
    paint(1 - sm(.8, 1.1, brow), black); paint((1 - sm(.9, 1.1, eye)) * sm(.6, .75, eye), black); paint(1 - sm(.35, .5, eye), black)
    paint(1 - sm(.7, 1.0, mouth), red); paint((1 - sm(.9, 1.05, limb)) * sm(.6, .75, limb), black, .6)
    paint(1 - sm(.35, .5, limb), teal, .6)
    C = C * (.75 + .25 * sm(-.08, .05, rel))[..., None]
    uv = np.stack([Y / 1.5, A * .5 / 1.5], -1)
    m.m('wood'); m.sheet(G, lambda c: c * [1, 0, 1], uv, C)
    m.m('wood', '#7c6a58'); m.cyl(0, H, 0, .34, .05, 16)
    for i in (2, 5):  # beaks
        y = (i + .55) * seg; r = .52 - .16 * y / H
        m.m('wood', '#6e5c4a'); m.tube(spline([(0, y + .05, r - .05), (0, y + .02, r + .25), (0, y - .12, r + .42)], 5), np.linspace(.13, .02, 11), 10)
    m.m('stone', '#6a665e'); m.cyl(0, 0, 0, .7, .12, 20)


@prop
def dino(m):
    """Iguanodon skeleton."""
    m.m('stone', '#b8a888')
    sp = spline([(0, 1.0, -4.5), (0, 1.8, -2.5), (0, 2.4, -.8), (0, 2.7, .4), (0, 3.0, 1.5), (0, 3.6, 2.2), (0, 3.8, 2.6)], 6)
    n = len(sp)
    for i in range(n - 1):
        t = i / n; r = .04 + .12 * math.sin(PI * min(1, t * 1.1))
        m.rod(sp[i], sp[i + 1] * .8 + sp[i] * .2, r, 6)
        if .2 < t < .85: m.rod(sp[i], sp[i] + [0, r * 3.2, -.05], r * .4, 4, .01)
        if .5 < t < .78:
            L = 1.1 * math.sin(PI * (t - .45) / .38) + .2
            for sx in (-1, 1):
                p = sp[i]; m.tube(spline([p, p + [sx * .45, -.1, 0], p + [sx * .6, -L * .6, -.05], p + [sx * .3, -L, -.15]], 3), .03, 5)
    with m.at(*sp[-1], rx=.3):
        m.rbox(-.16, -.2, -.1, .16, .15, .8, .08, 2); m.rbox(-.12, -.3, 0, .12, -.2, .7, .03)
        m.m('matte', '#222222')
        for sx in (-1, 1): m.ball(sx * .15, .02, .2, .06, 6)
    m.m('stone', '#b8a888')
    for sx in (-1, 1):
        hip, knee, ank = (sx * .4, 2.4, -.5), (sx * .55, 1.4, .2), (sx * .5, .4, -.4)
        m.ball(sx * .3, 2.4, -.5, .3, 8, sx=.4, sz=2); m.rod(hip, knee, .13, 8, .1); m.ball(*knee, .13, 8); m.rod(knee, ank, .1, 8, .08); m.rod(ank, (sx * .5, .08, -.2), .08, 6)
        for k in (-1, 0, 1): m.rod((sx * .5, .08, -.2), (sx * .5 + k * .25, .04, .4), .05, 5, .03)
        sh, el, ha = (sx * .45, 2.5, 1.3), (sx * .6, 1.9, 1.2), (sx * .55, 1.6, 1.7)
        m.rod(sh, el, .08, 6, .06); m.rod(el, ha, .06, 6, .05); m.rod(ha, (sx * .5, 1.85, 1.85), .04, 5, .005)
        for k in range(3): m.rod(ha, (sx * .55 + (k - 1) * .06, 1.4, 1.9), .025, 4)
    m.m('stone', '#555048'); m.cbox(0, 0, -.8, 2.4, .25, 8)


@prop
def efire(m):
    m.m('metal', '#6a6a66'); m.rbox(-.3, 0, -.1, .3, .5, .1, .03)
    m.m('glow', '#ff5a1a')
    for y in (.2, .33): m.rod((-.22, y, .11), (.22, y, .11), .018)


@prop
def stdlamp(m):
    m.m('gold', '#a08040'); m.lathe([(.16, 0), (.15, .03), (.02, .06), (.015, 1.4)], 10)
    m.m('glow', '#c89858'); m.lathe([(.24, 1.3), (.14, 1.6)], 16); m.lathe([(.14, 1.6), (.24, 1.3)], 16)


@prop
def desklamp(m):
    m.m('gold', '#a08040'); m.lathe([(.08, 0), (.07, .02), (.012, .04), (.012, .36)], 10)
    m.m('gloss', '#1e5a34')
    with m.at(0, .36, .04, R=rotZ(PI / 2)): m.lathe([(.07, -.14), (.07, .14)], 10, a0=-PI / 2, a1=PI / 2)
    m.m('glow', '#ffd090'); m.box(-.12, .35, 0, .12, .36, .08)


@prop
def radio(m):
    m.m('wood', '#a06a40'); m.extrude([(-.2, 0), (.2, 0)] + arc(0, .12, .2, 0, PI, 10), -.1, .1)
    m.m('tweed', '#c8b088'); m.extrude([(-.14, .14), (.14, .14)] + arc(0, .14, .14, 0, PI, 8), .1, .105)
    m.m('glow', '#c89040'); m.box(-.1, .05, .1, .1, .1, .106)
    m.m('gloss', '#2a1a10')
    for x in (-.15, .15): m.rod((x, .07, .1), (x, .07, .125), .02)


@prop
def phone(m):
    m.m('gloss', '#1a1a1a'); m.lathe([(.1, 0), (.1, .03), (.06, .1), (0, .1)], 10); m.tube([(-.12, .12, 0), (-.06, .15, 0), (.06, .15, 0), (.12, .12, 0)], .022)
    m.m('gloss', '#dddddd')
    with m.at(0, .07, .07, rx=.9): m.cyl(0, 0, 0, .04, .01)


@prop
def notebook(m):
    m.m('leather', '#3a2a20'); m.cbox(0, 0, 0, .36, .012, .26); m.m('matte', '#ece6d6')
    for sx in (-1, 1):
        with m.at(0, .012, 0, rz=sx * .06): m.box(0, 0, -.12, sx * .17, .015, .12)
    m.m('gloss', '#111111'); m.rod((.05, .035, .08), (.14, .04, -.04), .006)


@prop
def bookstack(m):
    r = m.rng; y = 0
    for i in range(5):
        h = r.uniform(.03, .06); m.m('leather', r.choice(['#6a2a20', '#2a4a30', '#2a3a5a', '#7a5a30', '#3a2a20']))
        with m.at(r.uniform(-.02, .02), y, r.uniform(-.02, .02), ry=r.uniform(-.3, .3)):
            m.cbox(0, 0, 0, .24, h, .17); m.m('matte', '#d8ccb0'); m.box(-.115, .005, -.08, .123, h - .005, .08)
        y += h


@prop
def bottle(m):
    m.m('gloss', '#14241a'); m.lathe([(0, 0), (.037, 0), (.037, .2), (.014, .25), (.013, .31), (0, .31)], 10)
    m.m('matte', '#d8ccb0'); m.cyl(0, .07, 0, .038, .09, 10, caps=False); m.m('gloss', '#5a1010'); m.cyl(0, .27, 0, .0145, .045, 8)


@prop
def bottles(m):
    for i, (x, z) in enumerate(((0, 0), (.1, .05), (-.09, .06), (.03, -.1), (.2, -.04))):
        with m.at(x, 0, z, sc=1 + (i % 2) * .1): bottle(m)


@prop
def wineglass(m):
    m.m('chrome', '#c8c8d0'); m.lathe([(0, 0), (.035, 0), (.004, .01), (.004, .09), (.035, .13), (.03, .2)], 10)
    m.m('gloss', '#4a0810'); m.cyl(0, .12, 0, .03, .03, 8)


@prop
def mug(m):
    m.m('gloss', '#e8e4dc'); m.lathe([(0, 0), (.04, 0), (.042, .1), (.037, .1), (.036, .08), (0, .08)], 12)
    m.tube([(.04, .08, 0), (.07, .075, 0), (.07, .03, 0), (.04, .025, 0)], .007, 6)
    m.m('gloss', '#6a3a1a'); m.cyl(0, .08, 0, .036, .002, 10)


@prop
def mugs(m):
    for i, c in enumerate(('#b02a2a', '#2a4a9a', '#e0e0d0', '#c8a030', '#3a7a4a')):
        with m.at((i - 2) * .16, 0, (i % 2) * .04, ry=i):
            m.m('gloss', c); m.lathe([(0, 0), (.04, 0), (.042, .1), (0, .09)], 10); m.m('gold', '#d0b050'); m.cyl(0, .04, 0, .0425, .02, 10, caps=False)


@prop
def teapot(m):
    m.m('metal', '#9a9a98'); m.lathe([(0, 0), (.07, 0), (.1, .06), (.08, .13), (.04, .15), (.01, .17), (0, .17)], 14)
    m.tube([(.08, .05, 0), (.13, .09, 0), (.16, .14, 0)], [.02, .014, .01]); m.tube([(-.08, .12, 0), (-.14, .12, 0), (-.14, .05, 0), (-.09, .03, 0)], .01)


@prop
def kettle(m):
    m.m('metal', '#8a8a88'); m.lathe([(0, 0), (.11, 0), (.12, .05), (.09, .14), (.05, .17), (.015, .18), (.015, .2), (0, .2)], 14)
    m.tube([(.1, .06, 0), (.16, .12, 0), (.19, .17, 0)], [.03, .02, .014]); m.m('matte', '#1a1a1a'); m.tube(spline([(-.08, .14, 0), (-.06, .27, 0), (.06, .27, 0), (.08, .14, 0)], 4), .01)


@prop
def saucepan(m):
    m.m('metal', '#a0a0a0'); m.lathe([(0, 0), (.1, 0), (.1, .1), (.105, .105), (0, .12)], 14); m.m('matte', '#151515'); m.rod((.1, .08, 0), (.28, .1, 0), .012); m.ball(0, .13, 0, .015, 6)


@prop
def plate(m):
    m.m('gloss', '#eeece6'); m.lathe([(0, 0), (.08, 0), (.13, .02), (.08, .01), (0, .01)], 16, smooth=False)


@prop
def placesetting(m):
    plate(m)
    with m.at(.17, 0, -.14): wineglass(m)
    m.m('chrome', '#cccccc')
    for x in (-.17, .17): m.box(x - .008, 0, -.09, x + .008, .006, .09)
    m.m('matte', '#7a4a2a'); m.ball(0, .03, 0, .06, 8, sy=.5)


@prop
def tea(m):
    with m.at(0, 0, 0): teapot(m)
    for x, z in ((.25, .1), (-.25, .12), (.05, .28)):
        with m.at(x, 0, z):
            m.m('gloss', '#f0ece4'); m.lathe([(0, 0), (.07, .01), (0, .008)], 12); m.lathe([(0, .01), (.025, .01), (.045, .07), (0, .06)], 12)
    with m.at(-.1, 0, -.25):
        plate(m); m.m('matte', '#c89858')
        for i in range(4): m.cyl(.05 * math.cos(i * 1.6), .01, .05 * math.sin(i * 1.6), .035, .04, 8)


@prop
def tray(m):
    m.m('wood', '#8a6040'); m.cbox(0, 0, 0, .5, .02, .34); m.m('linen', '#f0ece4'); m.cbox(0, .02, 0, .44, .003, .28)
    with m.at(-.05, .023, 0): plate(m)
    with m.at(.16, .023, -.08): wineglass(m)


@prop
def bowl(m):
    m.m('oak', '#c8a070'); m.lathe([(0, 0), (.08, 0), (.16, .1), (.15, .1), (0, .02)], 14); m.m('matte', '#5a8a3a')
    for i in range(7): m.ball(.07 * math.cos(i), .08, .07 * math.sin(i), .05, 6, sy=.5)


@prop
def tin(m):
    m.m('metal', '#8a8c88'); m.rbox(-.2, 0, -.14, .2, .24, .14, .01); m.m('matte', '#e8e0c8'); m.box(-.1, .08, .14, .1, .16, .143)
    m.m('matte', '#a89870'); m.box(-.202, .2, -.142, .202, .215, .142)


@prop
def tins(m):
    for x, y, z, r in ((0, 0, 0, 0), (.43, 0, .02, .1), (.2, .24, 0, -.15), (-.1, 0, .34, .3)):
        with m.at(x, y, z, ry=r): tin(m)


@prop
def can(m):
    m.m('metal', '#aaaaaa'); m.cyl(0, 0, 0, .037, .11, 10); m.m('matte', '#b04a2a'); m.cyl(0, .015, 0, .038, .08, 10, caps=False)


@prop
def stove(m):
    m.m('gold', '#b08a40'); m.lathe([(0, .03), (.1, .03), (.11, .08), (.06, .13), (.02, .14), (.02, .2), (.06, .22)], 12)
    m.m('metal', '#222222')
    for i in range(3):
        a = i * 2.09; m.rod((.12 * math.cos(a), 0, .12 * math.sin(a)), (.08 * math.cos(a), .26, .08 * math.sin(a)), .008)


@prop
def thermos(m):
    m.m('gloss', '#3a5a4a'); m.lathe([(0, 0), (.04, 0), (.04, .24)], 10); m.m('chrome', '#cccccc'); m.lathe([(.04, .24), (.035, .3), (0, .3)], 10)


@prop
def holdall(m):
    m.m('tweed', '#5a6a4a'); m.ball(0, .14, 0, .16, 12, sx=1.8, sy=.9); m.m('leather', '#4a3020'); m.tube(spline([(-.1, .25, 0), (0, .36, 0), (.1, .25, 0)], 4), .012)


def rumple(x, z, seed=0, k=1.):
    """Creases in loose cloth, roughly -1..1: sharp ridges between soft hollows."""
    r = np.random.default_rng(seed); out = 0
    for i in range(5):
        a = r.uniform(0, PI); f = (9 + i * 5) * k; w = np.sin((x * math.cos(a) + z * math.sin(a)) * f + r.uniform(0, 6) + 1.5 * np.sin((x - z) * 4 + i))
        out = out + (1 - np.abs(w)) ** 2 / (1 + i * .5) * (.6 + .4 * np.sin(x * 3.1 + z * 2.3 + i * 2))
    return out * 1.1 - .6


def pillowform(m, x, y, z, w, h, d, rx=0, ry=0, rz=0, seed=0):
    """A stuffed pillow, pinched to a seam round its edge."""
    u, v = np.meshgrid(np.linspace(-1, 1, 17), np.linspace(-1, 1, 13))
    puff = (np.clip(1 - u ** 2, 0, 1) * np.clip(1 - v ** 2, 0, 1)) ** .45
    X = u * w / 2 * (1 - .1 * np.abs(v) ** 4); Z = v * d / 2 * (1 - .12 * np.abs(u) ** 4)
    f = rumple(X * 3, Z * 3, seed) * puff; base = m.tint.copy()
    with m.at(x, y, z, ry=ry, rx=rx, rz=rz):
        for sg in (1, -1):
            m.sheet(np.stack([X, sg * (h / 2 * puff + .008 * f), Z], -1), (0, sg, 0), c=base * (.8 + .2 * puff + .1 * f)[..., None])


@prop
def bedding(m):
    """A makeshift bed of shavings scraped together, two raincoats spread over it."""
    def heap(k, a=.02, s=0): return lambda x, z: k + a * (np.sin(x * 4.1 + z * 2.3 + s) * .6 + np.sin(z * 5.3 - x * 3 + s * 2) * .4)
    def lay(mat, c, x0, x1, z0, z1, h, lo, n, seed, wob, amp, edge=5, turn=0.):
        u, v = np.meshgrid(np.linspace(-1, 1, n[0]), np.linspace(-1, 1, n[1]))
        cx, cz = (x0 + x1) / 2, (z0 + z1) / 2; lx, lz = u * (x1 - x0) / 2, v * (z1 - z0) / 2
        lx = lx + wob * np.sin(lz * 4 + seed) * abs(u); lz = lz + wob * np.sin(lx * 6 + seed * 2) * abs(v)
        x = cx + lx * math.cos(turn) + lz * math.sin(turn); z = cz + lz * math.cos(turn) - lx * math.sin(turn)
        e = np.clip(np.minimum(1 - abs(u), 1 - abs(v)) * edge, 0, 1); e = e * e * (3 - 2 * e)
        f = rumple(x, z, seed); b = lo(x, z) - .012
        m.m(mat, c); base = m.tint.copy()
        m.sheet(np.stack([x, np.maximum(0, b + (h(x, z) + f * amp - b) * e), z], -1), (0, 1, 0), c=base * np.clip(.8 + .2 * e + .16 * f, .6, 1.2)[..., None])
    ground = lambda x, z: x * 0
    sh = heap(.1, .025)
    lay('thatch', '#a88a60', -.78, .78, -1.2, 1.35, sh, ground, (22, 36), 1, .12, .02, 3)
    lay('cloth', '#6e6450', -.6, .55, -1.0, 1.15, heap(.135, .02), sh, (22, 36), 2, .06, .012, 6, .05)
    lay('cloth', '#4c5448', -.5, .62, -.7, 1.25, heap(.15, .02, 1), sh, (22, 34), 3, .06, .012, 6, -.08)
    r = m.rng  # shavings kicked loose round the edge
    for i in range(40):
        a = r.uniform(0, 2 * PI); k = r.uniform(.95, 1.3); m.m('oak', '#8a7050'); m.tint = m.tint * r.uniform(.7, 1.1)
        m.ball(.8 * k * math.cos(a), .012, .08 + 1.3 * k * math.sin(a), r.uniform(.015, .04), 5, sy=.25, sx=1.8)


def heapof(m, x, y, z, w, h, d, rx=0, ry=0, rz=0, seed=0, sq=.7):
    """A soft, slumped bundle: folded coats or a stuffed sack."""
    a, b = np.meshgrid(np.linspace(0, 2 * PI, 25), np.linspace(-PI / 2, PI / 2, 13))
    q = lambda t: np.sign(t) * abs(t) ** sq
    X, Y, Z = q(np.cos(b)) * q(np.cos(a)), q(np.sin(b)), q(np.cos(b)) * q(np.sin(a))
    f = rumple(X * .4 + Y * .3, Z * .4 - Y * .2, seed, 1.3); k = 1 + .07 * f + .05 * np.sin(a * 3 + seed)
    base = m.tint.copy()
    with m.at(x, y, z, ry=ry, rx=rx, rz=rz):
        m.sheet(np.stack([X * w / 2 * k, Y * h / 2 * k, Z * d / 2 * k], -1), lambda c: c, c=base * np.clip(.92 + .2 * f, .7, 1.15)[..., None])


@prop
def bolster(m):
    """Coats, a bag and a pillow heaped up behind someone sitting back on the bed (the `recline` pose)."""
    heapof(m.m('tweed', '#4e4436'), 0, .27, -.52, .8, .3, .5, seed=1)
    heapof(m.m('cloth', '#5a5040'), .04, .45, -.6, .66, .28, .36, rx=.2, ry=.15, seed=2)
    heapof(m.m('leather', '#5a3c28'), -.3, .25, -.42, .3, .26, .4, ry=.4, seed=3, sq=.5)
    pillowform(m.m('linen', '#b8ad98'), 0, .46, -.36, .62, .2, .46, rx=1.0, rz=.06, seed=2)


@prop
def coverlet(m):
    """A sheet and a blanket drawn up over the legs of someone reclining."""
    zs = np.array([-.05, .1, .2, .3, .4, .5, .6, .7, .8, .92, 1.0, 1.08, 1.2])
    top = np.array([.35, .38, .4, .43, .45, .42, .35, .32, .31, .33, .33, .26, .15])
    wid = np.array([.17, .17, .15, .13, .12, .13, .14, .16, .19, .22, .22, .2, .15])
    def over(x, z):
        t = np.interp(z, zs, top); w = np.interp(z, zs, wid)
        # two legs with a valley between them, the cloth falling away close on either side
        out = np.maximum(np.abs(x) - w, 0); k = np.exp(-(out / .11) ** 1.6)
        dip = .05 * np.exp(-(x / .07) ** 2) * np.clip((z - .25) / .3, 0, 1)
        return .16 + (t - .16 - dip) * k, k
    def layer(mat, c, z0, z1, lift, seed, amp, n=(37, 43), half=.5):
        u, v = np.meshgrid(np.linspace(-1, 1, n[0]), np.linspace(0, 1, n[1]))
        x = u * half * (1 + .06 * np.sin(v * 7 + seed)); z = z0 + (z1 - z0) * v + .05 * np.sin(u * 2.5 + seed) * (1 - v) + .04 * u * (1 - v)
        y, k = over(x, z); f = rumple(x * 1.3, z, seed, 1.1)
        hang = np.sin(z * 26 + seed + 2 * np.sin(z * 7)) * (1 - np.abs(2 * k - 1)) * .025  # folds where it hangs
        e = np.clip(np.minimum(1 - abs(u), (1 - v) * 1.5 if z1 > 1 else 1) * 5, 0, 1)
        y = y + lift * (.4 + .6 * k) + f * amp + hang; y = .12 + (y - .12) * (.3 + .7 * e)
        m.m(mat, c); base = m.tint.copy()
        m.sheet(np.stack([x, y, z], -1), (0, 1, 0), c=base * np.clip(.93 + .2 * f + 4 * hang, .65, 1.2)[..., None], both=True)
        return np.stack([x, y, z], -1)
    G = layer('linen', '#cfc8b8', -.03, .2, 0, 11, .004, (37, 11), .44)
    m.tube(G[0, 5:-5] + [0, -.006, 0], .012, 8)
    G = layer('tweed', '#6e5444', .1, 1.22, .03, 12, .012, half=.53)
    m.tube(G[0, 4:-4] + [0, -.006, 0], .018 + .005 * np.sin(np.arange(len(G[0, 4:-4])) * .8), 8)


@prop
def blankets(m):
    for i, c in enumerate(('#7a4a3a', '#5a6a7a', '#8a8060', '#e0dcd0')):
        m.m('tweed' if i < 3 else 'linen', c)
        with m.at(0, i * .07, 0, ry=i * .2): m.rbox(-.3, 0, -.22, .3, .07, .22, .025, 2)


@prop
def pillow(m):
    m.m('linen', '#ece8e0'); m.ball(0, .08, 0, .3, 12, sy=.3, sz=.65)


@prop
def raincoat(m):
    m.m('gloss', '#3a4a3a'); m.rbox(-.5, 0, -.9, .5, .02, .9, .01)


@prop
def picnic(m):
    """A rug spread on the grass with strawberries, a bottle and two glasses."""
    m.m('tweed', '#8a3a30'); m.rbox(-1.1, 0, -.8, 1.1, .025, .8, .01)
    m.m('tweed', '#d8c8a0')
    for i in range(-3, 4): m.box(i * .3 - .02, .02, -.8, i * .3 + .02, .03, .8)
    for i in range(-2, 3): m.box(-1.1, .02, i * .3 - .02, 1.1, .031, i * .3 + .02)
    with m.at(0, .03, 0):
        m.m('gloss', '#e8e4dc'); m.lathe([(0, 0), (.08, 0), (.15, .08), (.14, .08), (0, .02)], 14); m.m('gloss', '#b01818')
        for i in range(14): m.ball(.03 * (i % 4) * math.cos(i * 2.4), .07 + .01 * (i % 3), .03 * (i % 4) * math.sin(i * 2.4), .022, 6, sy=1.2)
        with m.at(.3, 0, .2): bottle(m)
        with m.at(-.3, 0, .15): wineglass(m)
        with m.at(.1, 0, -.3): wineglass(m)


@prop
def basket(m):
    m.m('thatch', '#c8a060'); m.lathe([(0, 0), (.16, 0), (.22, .22), (.21, .22), (0, .03)], 14, sz=.75)
    m.tube(spline([(-.21, .2, 0), (0, .45, 0), (.21, .2, 0)], 5), .012)
    for i, x in enumerate((-.08, .02, .1)):
        with m.at(x, .1, (i - 1) * .05): can(m)
    m.m('chrome', '#a0c0d0'); m.cyl(.0, .08, .08, .035, .25, 8)


@prop
def briefcase(m):
    m.m('leather', '#1a1a1a'); m.rbox(-.22, 0, -.05, .22, .32, .05, .015); m.tube([(-.06, .32, 0), (-.05, .36, 0), (.05, .36, 0), (.06, .32, 0)], .01)


@prop
def paper(m):
    m.m('matte', '#ece8dc'); m.box(-.105, 0, -.148, .105, .003, .148); m.m('matte', '#333333')
    for i in range(10): m.box(-.08, .003, -.06 + i * .018, .08 - (i % 3) * .02, .0035, -.054 + i * .018)
    with m.at(0, .003, -.1, sc=(1, 1, .5)): m.cyl(0, 0, 0, .03, .001, 8)


@prop
def letters(m):
    r = m.rng
    for i in range(14):
        m.m('matte', r.choice(['#e8e4d8', '#c8b088', '#f0f0f0', '#b8a080']))
        with m.at(r.uniform(-.5, .5), i * .004, r.uniform(-.3, .3), ry=r.uniform(0, 3)): m.cbox(0, 0, 0, .22, .004, .11)


@prop
def globe(m):
    m.m('wood', '#7a5038'); m.lathe([(.2, 0), (.2, .03), (.04, .1), (.03, .7), (.3, .85), (.3, .88), (0, .88)], 12)
    m.m('gloss', '#8a7a50'); m.ball(0, 1.0, 0, .24, 16); m.m('gold', '#b09050'); m.tube([(0, 1 + .27 * math.cos(a), .27 * math.sin(a)) for a in np.linspace(0, 2 * PI, 20)], .01, 4)


@prop
def figurine(m):
    """Pair of Staffordshire dogs."""
    for sx in (-1, 1):
        with m.at(sx * .15, 0, 0, ry=-sx * .4):
            m.m('gloss', '#f0ece4'); m.ball(0, .08, 0, .06, 10, sy=1.4); m.ball(0, .19, .03, .045, 10); m.ball(0, .18, .07, .02, 6, sz=1.4)
            m.m('gloss', '#b0602a')
            for e in (-1, 1): m.ball(e * .04, .18, .02, .02, 6, sy=2)
            m.ball(.03, .1, -.02, .04, 6)
            m.m('gold', '#d0a040'); m.cyl(0, .145, .02, .035, .012, 8)


# ------------------------------------------------------------ story props
@prop
def pram(m):
    m.m('gloss', '#1e2a44'); m.rbox(-.24, .5, -.42, .24, .82, .42, .1, 3)
    m.m('cloth', '#2a3a5a')
    a = np.linspace(0, PI * .6, 8); G = []
    for t in a:
        G.append([(x, .8 + .38 * math.sin(t) * math.sqrt(max(0, 1 - (x / .27) ** 2 * .3)), -.15 - .32 * math.cos(t)) for x in np.linspace(-.26, .26, 9)])
    m.sheet(G, (0, 1, 0), both=True)
    m.m('linen', '#e8d8e0'); m.rbox(-.21, .8, -.1, .21, .86, .38, .03, 2)
    m.m('gloss', '#f0d0c0'); m.ball(0, .92, -.18, .075, 10); m.m('linen', '#ffffff'); m.ball(0, .95, -.21, .085, 10)
    m.m('gloss', '#2060ff')
    for sx in (-1, 1): m.ball(sx * .028, .93, -.11, .014, 6)
    m.m('chrome', '#cccccc')
    for sx in (-1, 1):
        m.tube([(sx * .22, .25, .35), (sx * .22, .5, 0), (sx * .22, .25, -.35)], .012, 5); m.tube([(sx * .22, .6, -.35), (sx * .22, .95, -.6), (sx * .22, 1.0, -.7)], .012, 5)
        for z in (-.35, .35):
            with m.at(sx * .27, .2, z, R=rotZ(PI / 2)):
                m.m('rubber', '#dddddd'); m.tube([(.19 * math.cos(t), 0, .19 * math.sin(t)) for t in np.linspace(0, 2 * PI, 17)], .015, 5)
                m.m('chrome', '#cccccc')
                for k in range(6): m.rod((0, 0, 0), (.19 * math.cos(k), 0, .19 * math.sin(k)), .004, 3)
    m.rod((-.22, 1.0, -.7), (.22, 1.0, -.7), .015)


@prop
def doll(m):
    m.m('linen', '#e8c8d0'); m.lathe([(0, 0), (.1, 0), (.05, .2), (0, .22)], 10); m.m('gloss', '#f0d0c0'); m.ball(0, .28, 0, .07, 10)
    m.m('matte', '#e0c060'); m.ball(0, .31, -.02, .072, 10)
    for sx in (-1, 1): m.m('gloss', '#f0d0c0'); m.rod((sx * .05, .18, 0), (sx * .12, .08, .05), .02)


@prop
def shards(m):
    r = m.rng
    for i in range(12):
        m.m('gloss', '#f0d8cc')
        with m.at(r.uniform(-.3, .3), 0, r.uniform(-.3, .3), ry=r.uniform(0, 6)): m.prism([(0, 0), (.05, .01), (.02, .05)], 0, .01)
    m.m('gloss', '#2060ff'); m.ball(.4, .015, .1, .015, 6); m.ball(.45, .015, .1, .015, 6)


def swaddle(m, mat, col_, hood=True):
    m.m(mat, col_); base = m.tint.copy()
    a = np.linspace(0, 2 * PI, 49); G, C = [], []
    prof = [(-.25, .005), (-.235, .05), (-.17, .082), (-.06, .1), (.04, .106), (.1, .1), (.14, .078), (.165, .04)] if hood else \
        [(-.235, .005), (-.225, .04), (-.19, .066), (-.12, .082), (-.04, .092), (.04, .096), (.09, .092), (.125, .078), (.15, .06), (.17, .04)]
    for z, r in spline(prof, 6):
        r = max(r, .004)
        # the wrap crosses over the chest in soft diagonal folds
        w = np.sin(a * 2 + z * 26) * .6 + np.sin(a * 5 - z * 40 + 1) * .25 + np.sin(a * 9 + z * 60) * .1
        lap = np.sin(a + z * 22); w = w * .7 + .8 * np.tanh(lap * 4) * np.clip((z + .15) / .1, 0, 1)  # where one layer laps over the other
        if not hood: w = w * .8 + .7 * rumple(np.cos(a) * .15, np.sin(a) * .15 + z * 2.2, 5)
        f = 1 + (.05 if hood else .06) * w
        yy = r * .8 * f * np.sin(a)
        if not hood: yy = yy - np.clip((z - .1) / .07, 0, 1) * .012
        G.append(np.stack([r * f * np.cos(a), yy, np.full(len(a), z)], 1))
        C.append(base * np.clip(.9 + .16 * w, .65, 1.15)[:, None])
    m.sheet(G, lambda c: c * [1, 1, 0], c=np.array(C))
    th, ph = np.meshgrid(np.linspace(0, 2 * PI, 49), np.linspace(0, 1, 16))
    if hood:  # hood round the back of the head, its rim rolled
        c = np.array([0, .04, .185]); R = np.array([.07, .066, .078])
        ax = nrm([0, 1, -.25]); op = 1.02 + .12 * np.cos(th * 2)
    else:  # a loose fold of the towel behind the head
        c = np.array([0, .036, .178]); R = np.array([.062, .06, .078])
        ax = nrm([0, 1, -.25]); op = 1.3 + .1 * np.cos(th * 2)
    X = np.array([1., 0, 0]); Y = np.cross(ax, X)
    ang = PI - (PI - op) * ph
    D = np.cos(ang)[..., None] * ax + np.sin(ang)[..., None] * (np.cos(th)[..., None] * X + np.sin(th)[..., None] * Y)
    wob = 1 + .025 * np.sin(th * 7 + ph * 9)
    H = c + D * R * wob[..., None]
    m.sheet(H, lambda q: q - c, both=True)
    rim = H[-1]; m.tube(rim, .008 + .0015 * np.sin(th[-1] * 5), 10)


@prop
def baby(m):
    """A newborn swaddled in a towel, lying along Z with the face toward +Y. The head comes from cast/infant.bin."""
    swaddle(m, 'fleece', '#d8c8ac', hood=False)


@prop
def bundle(m):
    """Christening bundle with a kitten."""
    swaddle(m, 'linen', '#e4e0d6')
    m.m('fleece', '#c88a50'); m.ball(0, .05, .165, .056, 14, sy=.95)
    for sx in (-1, 1): m.cyl(sx * .032, .07, .2, .02, .045, 6, 0)
    m.m('fleece', '#efe6d8'); m.ball(0, .095, .15, .022, 8, sy=.6)
    m.m('gloss', '#3a3020')
    for sx in (-1, 1): m.ball(sx * .022, .1, .178, .007, 6)


def catmesh(m, c='#e8e0d0', d='#4a3a30'):
    m.m('fleece', c); m.ball(0, .1, 0, .11, 12, sz=1.7, sy=.85); m.ball(0, .17, .19, .07, 12, sy=.9)
    m.m('fleece', d)
    for sx in (-1, 1): m.cyl(sx * .04, .21, .19, .025, .05, 4, 0); m.ball(sx * .05, .03, .2, .03, 6, sz=1.6)
    m.ball(0, .16, .25, .03, 8); m.tube(spline([(0, .06, -.17), (.15, .03, -.2), (.22, .03, 0)], 4), .022, 6)
    m.m('gloss', '#4080e0')
    for sx in (-1, 1): m.ball(sx * .028, .185, .25, .011, 6)


@prop
def cat(m):
    m.m('thatch', '#b08850'); m.lathe([(0, 0), (.3, 0), (.34, .14), (.31, .14), (.28, .04), (0, .04)], 16, smooth=False)
    m.m('velvet', '#8a3a3a'); m.cyl(0, .04, 0, .28, .04, 14)
    with m.at(0, .07, -.03): catmesh(m)
    for x in (-.16, .15):
        with m.at(x, .08, .05, ry=x * 5, sc=.45): catmesh(m, '#f4f0ea', '#c8c0b8')


@prop
def revolver(m):
    """Held prop: barrel along +Z."""
    m.m('metal', '#2a2a2c'); m.rod((0, .05, 0), (0, .05, .16), .011, 8); m.rod((0, .045, -.02), (0, .045, .03), .022, 10); m.box(-.012, .02, -.05, .012, .065, .04)
    m.m('wood', '#5a3020'); m.beam((0, .03, -.04), (0, -.07, -.08), .03, .04, up=(0, 0, 1))


@prop
def torch(m):
    m.m('planks', '#6a5038'); m.rod((0, -.3, 0), (0, .4, 0), .02, 6, .028); m.m('matte', '#2a2018'); m.cyl(0, .35, 0, .045, .14, 8)


@prop
def club(m):
    m.m('wood', '#3a2a20'); m.rod((0, -.1, 0), (0, .5, 0), .018, 6, .03)
    m.m('matte', '#4a3020')
    for i in range(3): m.rod((0, .3, 0), (.05 * math.cos(i * 2), .1, .05 * math.sin(i * 2)), .008, 4)


@prop
def flashlight(m):
    m.m('metal', '#333333'); m.rod((0, 0, -.08), (0, 0, .1), .018, 8); m.rod((0, 0, .1), (0, 0, .14), .018, 8, .028); m.m('glow', '#fff4d0'); m.rod((0, 0, .14), (0, 0, .145), .025, 8)


@prop
def flowers(m):
    r = m.rng
    for i in range(9):
        a = r.uniform(0, 6.3); d = r.uniform(0, .1); p = (d * math.cos(a), .3 + r.uniform(-.04, .05), d * math.sin(a))
        m.m('matte', '#3a6a2a'); m.rod((0, 0, 0), p, .005, 3, caps=False); m.m('matte', r.choice(['#f0e0e0', '#e8a0b0', '#f4f0e8', '#d86070'])); m.ball(*p, .035, 6, sy=.8)


@prop
def ring(m):
    m.m('gold', '#d8b050'); m.tube([(.012 * math.cos(a), .012 * math.sin(a), 0) for a in np.linspace(0, 2 * PI, 13)], .003, 5)
    m.m('gloss', '#1030c0'); m.ball(0, .016, 0, .008, 8); m.m('glow', '#c01020'); m.box(-.001, .023, -.006, .001, .025, .006); m.box(-.005, .023, -.001, .005, .025, .001)


@prop
def book(m):
    m.m('leather', '#1a1a1a'); m.cbox(0, -.1, 0, .12, .18, .035); m.m('matte', '#e0d8c0'); m.box(-.055, -.095, -.014, .062, .075, .014)


@prop
def target(m):
    with m.at(0, 0, 0, rx=PI / 2):
        for i, c in enumerate(('#f0ece0', '#202020', '#f0ece0', '#202020', '#c02020')): m.m('matte', c); m.cyl(0, i * .004, 0, .25 - i * .05, .004, 20)


@prop
def bicycle(m):
    m.m('rubber', '#1a1a1a')
    for z in (-.52, .52):
        m.tube([(0, .34 + .33 * math.cos(a), z + .33 * math.sin(a)) for a in np.linspace(0, 2 * PI, 21)], .018, 5)
    m.m('chrome', '#bbbbbb')
    for z in (-.52, .52):
        for k in range(8): m.rod((0, .34, z), (0, .34 + .32 * math.cos(k * .785), z + .32 * math.sin(k * .785)), .004, 3, caps=False)
    m.m('gloss', '#2a4a3a'); A, B, C, D, E = (0, .34, -.52), (0, .3, -.05), (0, .82, -.2), (0, .85, .35), (0, .34, .52)
    for a, b in ((A, B), (A, C), (B, C), (C, D), (B, D), (D, E)): m.rod(a, b, .016, 6)
    m.m('leather', '#3a2a20'); m.ball(0, .9, -.22, .08, 8, sy=.4, sz=1.6); m.m('chrome', '#bbbbbb'); m.tube([(-.25, .98, .25), (0, .98, .36), (.25, .98, .25)], .012, 5); m.rod(D, (0, .98, .36), .014)


@prop
def highchair(m):
    m.m('oak', '#c8a070')
    for sx in (-1, 1):
        for sz in (-1, 1): m.rod((sx * .25, 0, sz * .25), (sx * .16, .6, sz * .16), .018)
    m.cbox(0, .6, 0, .38, .03, .36); m.box(-.18, .6, -.18, .18, .95, -.15); m.cbox(0, .78, .2, .42, .02, .2)
    m.m('fleece', '#a07a50'); m.ball(0, .74, -.02, .1, 10, sy=1.2); m.ball(0, .9, 0, .075, 10)
    for sx in (-1, 1): m.ball(sx * .06, .96, 0, .03, 6)
    m.m('cloth', '#c02020'); m.cbox(0, .8, .07, .14, .04, .03)


@prop
def swings(m):
    """A rusting swing frame with its seats looped up over the bar, out of reach."""
    H, W = 2.5, 2.0
    m.m('rust', '#8a6a5a')
    for sx in (-1, 1):
        for sz in (-1, 1): m.rod((sx * (W + .15), -.05, sz * 1.05), (sx * W, H, 0), .045, 10)
        m.rod((sx * (W + .1), .7, -.75), (sx * (W + .1), .7, .75), .03, 8)
        m.m('stone', '#8a867c')
        for sz in (-1, 1): m.cbox(sx * (W + .15), -.05, sz * 1.05, .3, .12, .3)
        m.m('rust', '#8a6a5a')
    m.rod((-W - .1, H, 0), (W + .1, H, 0), .05, 10)
    for i, x in enumerate((-.9, .9)):
        drop = .75 if i == 0 else 1.05
        m.m('iron', '#6a6460')
        for sx in (-.24, .24):
            pts = [(x + sx + .012 * a, H + (.062 + .003 * a) * math.cos(a), (.062 + .003 * a) * math.sin(a)) for a in np.linspace(0, 4 * PI, 24)]
            pts += [(x + sx * .95, H - drop * .5, .1), (x + sx * .9, H - drop, .06)]
            m.tube(pts, .012, 5)
        m.m('rubber', '#1e1e1e')
        with m.at(x, H - drop, .06, rx=.25 * (1 if i else -1), rz=.08): m.rbox(-.25, -.02, -.1, .25, .02, .1, .015)


@prop
def spadechild(m):
    m.m('gloss', '#c02a20'); m.rod((0, .02, -.2), (0, .02, .1), .012); m.cbox(0, .01, .17, .12, .015, .14)


# ------------------------------------------------------------ outdoor
@prop
def grave(m):
    m.m('stone', '#8a8a80'); m.extrude([(-.3, -.1), (.3, -.1)] + arc(0, .6, .3, 0, PI, 8), -.06, .06); m.cbox(0, -.1, 0, .75, .2, .25)
    m.m('stone', '#7c7c74'); m.extrude([(-.24, .12), (.24, .12)] + arc(0, .6, .24, 0, PI, 8), .06, .064)  # sunk panel
    m.m('stone', '#66665f')
    for i, w in enumerate((.1, .15, .13, .08, .11)): m.box(-w, .6 - i * .07, .064, w, .612 - i * .07, .066, skip='b')


@prop
def grave2(m):
    m.m('stone', '#7a7a72'); m.cbox(0, -.1, 0, .5, .35, .3); m.cbox(0, .2, 0, .14, 1.2, .12); m.cbox(0, .95, 0, .6, .14, .12)


@prop
def tomb(m):
    m.m('stone', '#7e7c72'); m.cbox(0, -.1, 0, .96, .8, 1.96, sub=.2); m.m('stone', '#8a887c'); m.cbox(0, .7, 0, 1.15, .1, 2.15); m.cbox(0, -.1, 0, 1.15, .22, 2.15); m.cbox(0, .64, 0, 1.08, .06, 2.08)
    for sx in (-1, 1):
        for sz in (-1, 1): m.cbox(sx * .46, .1, sz * .96, .12, .56, .12)
        m.cbox(sx * .48, .1, 0, .08, .56, .1)
        for sz in (-1, 1): m.box(sx * .48, .22, sz * .47 - .32, sx * .5, .54, sz * .47 + .32)
        m.box(-.3, .22, sx * .98, .3, .54, sx * 1.0)


@prop
def parkbench(m):
    m.m('planks', '#8a6a4a')
    for i in range(4): m.box(-.9, .44, -.2 + i * .11, .9, .47, -.12 + i * .11)
    for i in range(3): m.box(-.9, .58 + i * .12, -.26 - i * .03, .9, .67 + i * .12, -.23 - i * .03)
    m.m('metal', '#1a1a1a')
    for x in (-.8, .8):
        m.beam((x, 0, .2), (x, .62, .18), .05); m.beam((x, 0, -.25), (x, .9, -.32), .05); m.beam((x, .42, -.25), (x, .42, .22), .05); m.beam((x, .64, -.28), (x, .64, .22), .05)


@prop
def signpost(m):
    m.m('paint', '#d8d4c8'); m.cyl(0, 0, 0, .06, 2.8, 8); m.m('paint', '#1a1a1a'); m.cyl(0, 0, 0, .065, .6, 8); m.ball(0, 2.85, 0, .08, 8)
    for i, a in enumerate((0, 2.0, 3.6)):
        with m.at(0, 2.5 - i * .22, 0, ry=a):
            m.m('paint', '#d8d4c8'); m.extrude([(0, -.09), (.9, -.09), (1.0, 0), (.9, .09), (0, .09)], -.015, .015)
            m.m('matte', '#222222'); m.box(.15, -.025, -.017, .75, .025, .017)


@prop
def fieldgate(m):
    m.m('planks', '#8a7a68')
    for i in range(5): m.box(-1.6, .2 + i * .22, -.02, 1.6, .28 + i * .22, .02)
    for x in (-1.6, 0, 1.6): m.cbox(x, .1, 0, .1, 1.15, .07)
    m.beam((-1.55, .25, .04), (0, 1.1, .04), .03, .08)
    for x in (-1.75, 1.75): m.cbox(x, -.2, 0, .18, 1.6, .18)


@prop
def bale(m):
    m.m('thatch', '#d8c088')
    with m.at(0, .7, 0, R=rotZ(PI / 2)): m.lathe([(0, -.6), (.65, -.6), (.72, -.5), (.72, .5), (.65, .6), (0, .6)], 16)


@prop
def logpile(m):
    r = m.rng
    for row in range(5):
        for i in range(9 - (row > 3) * 2):
            x = (i - 4 + (row % 2) * .5) * .24; y = .12 + row * .21; rr = r.uniform(.1, .12)
            m.m('bark'); m.rod((x, y, -.5), (x, y, .5 + r.uniform(-.05, .05)), rr, 7, caps=False)
            m.m('oak', '#c8a070'); m.rod((x, y, .5), (x, y, .56), rr * .95, 7); m.rod((x, y, -.52), (x, y, -.5), rr * .95, 7)


@prop
def log(m):
    m.m('bark'); P_ = [(x, .3 + .03 * math.sin(x), .08 * math.sin(x * .8)) for x in np.linspace(-3, 3, 8)]
    m.tube(P_, np.linspace(.36, .26, 8), 10, caps=True); m.rod((1, .4, 0), (1.6, 1.0, .4), .1, 6, .05); m.rod((-1.2, .4, 0), (-1.6, .7, -.7), .09, 6, .04)


def spray(m, c, d, size, cell, tint, ctr):
    """A card of foliage from the shared atlas."""
    r = m.rng; d = nrm(d); side = nrm(np.cross(d, [r.uniform(-1, 1), r.uniform(-1, 1), r.uniform(-1, 1)]))
    o = V(c) - d * size * .3; v = np.array([o - side * size / 2, o + side * size / 2, o + side * size / 2 + d * size, o - side * size / 2 + d * size])
    u0, v0, e = (cell % 4) / 4, 1 - (cell // 4 + 1) / 2, .004
    uv = [(u0 + e + x * (.25 - 2 * e), v0 + e + y * (.5 - 2 * e)) for x, y in ((0, 0), (1, 0), (1, 1), (0, 1))]
    k = r.uniform(.7, 1.2)
    m.add(v, [[0, 1, 2], [0, 2, 3]], nrm(v - ctr + [0, .8, 0]), uv, np.array(tint) * k, 'leaf')


def bough(m, p, d, L, r, depth, tips, floor=.05):
    g = m.rng; pts = [V(p)]; d = nrm(d)
    for i in range(4):
        d = nrm(d + [g.uniform(-.3, .3), g.uniform(-.15, .3), g.uniform(-.3, .3)]); q = pts[-1] + d * L / 4
        if q[1] < floor + r: q[1] = floor + r; d[1] = abs(d[1]) * .5
        pts.append(q)
    P_ = spline(pts, 2); m.tube(P_, np.linspace(r, max(.008, r * .3), len(P_)), 7 if r > .08 else 5 if r > .03 else 3)
    tips.append((pts[-1], d))
    if depth:
        for i in range(3):
            j = 2 + i * 2 + g.randint(0, 1); q = P_[min(j, len(P_) - 1)]
            e = nrm(d + [g.uniform(-.9, .9), g.uniform(-.5, .8), g.uniform(-.9, .9)])
            bough(m, q, e, L * g.uniform(.45, .65), r * .5, depth - 1, tips, floor)


@prop
def fallentree(m):
    """A beech brought down, lying along X with its root plate at -X."""
    r = m.rng; m.m('bark2', (1.25, 1.3, 1.35))
    at = lambda x: V(x, .5 - (x + 5) * .025 + .04 * math.sin(x * 1.3), .18 * math.sin(x * .6))
    xs = np.linspace(-5, 3.5, 18); rad = [.62 if i == 0 else .5 if i == 1 else .44 - .3 * (x + 5) / 8.5 for i, x in enumerate(xs)]
    m.tube([at(x) for x in xs], rad, 14, caps=True)
    tips = []
    for i in range(8):
        x = -.5 + i * .55 + r.uniform(-.2, .2); a = (1 if i % 2 else -1) * r.uniform(.3, 1.5)
        bough(m, at(x), (r.uniform(.7, 1.3), math.cos(a) * .8, math.sin(a)), r.uniform(2.2, 3.2) - i * .12, .15 - i * .012, 2, tips)
    bough(m, at(3.4), (1, .2, 0), 2.6, .13, 2, tips)
    for x, a in ((-3, .6), (-2, -.9)): bough(m, at(x), (.6, math.cos(a), math.sin(a)), .5, .07, 0, [])  # snapped stubs
    ctr = V(3, .6, 0)
    for p, d in tips:
        if r.random() < .75: spray(m, p, d + [0, .3, 0], r.uniform(1.1, 1.7), 2, (.42, .2, .05), ctr)
        else: spray(m, p, d, 1.3, 4, (.25, .2, .17), ctr)
    # torn roots and the earth they hold
    c = at(-5) + [-.1, .35, 0]
    m.m('soil', '#5a4636')
    with m.at(*c, R=rotZ(PI / 2)): m.lathe([(0, -.25), (.7, -.3), (1.15, -.1), (1.2, .05), (.9, .25), (0, .35)], 14)
    m.m('bark', '#6a5646')
    for i in range(16):
        a = i / 16 * 2 * PI + r.uniform(-.2, .2); o = V(0, math.cos(a), math.sin(a))
        bough(m, c + o * .4, o + [-.4, 0, 0], r.uniform(.9, 1.5), r.uniform(.05, .1), 0, [], -.2)


@prop
def firepit(m):
    r = m.rng
    for i in range(11):
        a = i / 11 * 2 * PI; m.m('stone', (.5 + r.random() * .2,) * 3); m.ball(.45 * math.cos(a), .07, .45 * math.sin(a), .12, 7, sy=.7)
    m.m('matte', '#151210'); m.cyl(0, 0, 0, .38, .02, 10); m.m('bark', '#6a5a50')
    for i in range(5):
        a = i * 1.3; m.rod((.28 * math.cos(a), .03, .28 * math.sin(a)), (0, .3, 0), .035, 5)


@prop
def stones(m):
    r = m.rng
    for i in range(6): m.m('stone', (.45 + r.random() * .2,) * 3); m.ball(r.uniform(-.3, .3), .06, r.uniform(-.3, .3), r.uniform(.08, .15), 7, sy=.6)


@prop
def mound(m):
    m.m('soil'); m.ball(0, 0, 0, .5, 12, sy=.45, sz=2.1)


@prop
def transporter(m):
    """Rusting timber forwarder."""
    m.m('rust'); m.box(-.5, .8, -3.5, .5, 1.2, 3.5); m.rbox(-1.1, 1.2, 1.2, 1.1, 3.0, 3.0, .1); m.m('window', '#202020'); m.box(-1.12, 2.0, 1.4, 1.12, 2.8, 2.8); m.box(-.9, 2.0, 2.9, .9, 2.8, 3.02)
    m.m('rust')
    for z in (-3.2, -1.8, -.4):
        m.box(-1.3, 1.2, z - .08, 1.3, 1.35, z + .08)
        for sx in (-1, 1): m.beam((sx * 1.25, 1.3, z), (sx * 1.35, 3.0, z), .14)
    m.rod((0, 1.2, .6), (0, 3.2, .6), .2); m.beam((0, 3.2, .6), (.3, 3.8, -1.5), .25); m.beam((.3, 3.8, -1.5), (.6, 2.2, -3), .2)
    m.m('rubber', '#1e1c1a')
    for x, z in ((-1.2, 2.2), (1.2, 2.2), (-1.2, -2.4)):
        with m.at(x, .75, z, R=rotZ(PI / 2)): m.lathe([(.4, -.3), (.7, -.3), (.78, -.2), (.78, .2), (.7, .3), (.4, .3), (.4, -.3)], 16)
    m.lathe([(.4, 0), (.7, 0), (.78, .1), (.78, .5), (.7, .6), (.4, .6), (.4, 0)], 16, 2.6, 0, -2.5)


@prop
def phonebox(m):
    m.m('gloss', '#a01818'); m.cbox(0, 0, 0, 1.0, .15, 1.0); m.cbox(0, 2.3, 0, 1.05, .2, 1.05); m.ball(0, 2.5, 0, .52, 12, sy=.3)
    for sx in (-1, 1):
        for sz in (-1, 1): m.cbox(sx * .44, 0, sz * .44, .12, 2.3, .12)
    for k in range(4):
        with m.at(ry=k * PI / 2):
            m.m('window', '#303838'); m.box(-.38, .4, .44, .38, 2.1, .46); m.m('gloss', '#a01818'); m.box(-.4, .15, .43, .4, .4, .48); m.box(-.4, 2.1, .43, .4, 2.3, .48)
            for i in range(1, 8): m.box(-.38, .4 + i * .21, .46, .38, .43 + i * .21, .48)
            for x in (-.13, .13): m.box(x - .015, .4, .46, x + .015, 2.1, .48)


@prop
def postbox(m):
    m.m('gloss', '#a01818'); m.lathe([(.28, 0), (.28, .1), (.25, .12), (.25, 1.3), (.3, 1.35), (.3, 1.42), (.2, 1.52), (0, 1.56)], 16)
    m.m('matte', '#111111'); m.box(-.13, 1.15, .22, .13, 1.2, .26); m.cyl(0, 0, 0, .285, .1, 16)
    m.m('paint', '#d8d4c8'); m.box(-.09, .75, .235, .09, .95, .256); m.m('gloss', '#901414'); m.box(-.16, 1.2, .2, .16, 1.24, .29); m.cyl(0, .3, 0, .258, .03, 16, caps=False)


@prop
def bin_(m):
    m.m('paint', '#2e3a30'); m.lathe([(.25, 0), (.3, .95), (.32, .95), (.32, 1.0), (0, 1.02)], 4, a0=PI / 4, a1=2 * PI + PI / 4, smooth=False, sz=1.2)
    m.box(-.2, .96, -.3, .2, .99, -.26); m.box(-.12, .5, .22, .12, .8, .25)
    m.m('rubber', '#151515')
    for sx in (-1, 1): m.rod((sx * .17, .1, -.18), (sx * .22, .1, -.18), .1, 10)


@prop
def bollard(m):
    m.m('metal', '#1c1c1c'); m.lathe([(.1, 0), (.08, .7), (.1, .75), (.07, .8), (.09, .88), (0, .95)], 10)


@prop
def stall(m):
    """Market stall with produce."""
    r = m.rng; m.m('planks', '#8a7058'); m.cbox(0, 0, 0, 2.4, .85, 1.0)
    for sx in (-1, 1):
        for sz in (-1, 1): m.cbox(sx * 1.18, 0, sz * .48, .06, 2.3, .06)
    for i in range(8):
        m.m('cloth', '#7a2a24' if i % 2 else '#d8d0b8'); x = -1.3 + i * .325
        q = [(x, 2.2, .75), (x + .325, 2.2, .75), (x + .325, 2.45, -.7), (x, 2.45, -.7)]; m.quad(*q); m.quad(*q, flip=True)
        q = [(x, 2.0, .75), (x + .325, 2.0, .75), (x + .325, 2.2, .75), (x, 2.2, .75)]; m.quad(*q); m.quad(*q, flip=True)
    for i in range(4):
        c = r.choice(['#e07a1a', '#e8c830', '#a83a20', '#6a9a30', '#c8a040', '#7a2a4a'])
        with m.at(-.87 + i * .58, .85, .1, rx=.25):
            m.m('oak', '#b89868'); m.cbox(0, 0, 0, .54, .1, .6); m.m('gloss', c)
            for k in range(14): m.ball(r.uniform(-.2, .2), .13 + r.uniform(0, .05), r.uniform(-.22, .22), .05, 6)


@prop
def flowerstall(m):
    r = m.rng
    for row in range(3):
        m.m('planks', '#6a5a48'); m.cbox(0, 0, -row * .4, 2.2, .3 + row * .3, .4)
        for i in range(6):
            x, y, z = -.9 + i * .36, .3 + row * .3, -row * .4
            m.m('metal', '#7a8080'); m.cyl(x, y, z, .11, .25, 8, .14)
            c = r.choice(['#f0d020', '#d02030', '#f0f0f0', '#e070a0', '#f08020'])
            m.m('matte', '#3a6a2a'); m.cyl(x, y + .25, z, .1, .2, 6, .16, caps=False); m.m('matte', c)
            for k in range(7): m.ball(x + r.uniform(-.13, .13), y + .48 + r.uniform(0, .1), z + r.uniform(-.13, .13), .045, 5)


@prop
def deckchair(m):
    m.m('oak', '#b89868')
    for sx in (-1, 1): m.beam((sx * .28, 0, .4), (sx * .28, .9, -.4), .03); m.beam((sx * .3, 0, -.4), (sx * .3, .45, .35), .03)
    m.m('cloth', '#a03a30'); m.sheet([[(x, y, z) for x in (-.26, 0, .26)] for y, z in ((.88, -.38), (.5, -.15), (.32, .05), (.42, .33))], (0, 1, 1), both=True)


@prop
def barrier(m):
    for i in range(6): m.m('paint', '#c02020' if i % 2 else '#e8e8e8'); m.box(-1.5 + i * .5, .8, -.03, -1.0 + i * .5, 1.05, .03)
    m.m('metal', '#555555')
    for x in (-1.2, 1.2): m.beam((x, 0, -.3), (x, .9, 0), .05); m.beam((x, 0, .3), (x, .9, 0), .05)


@prop
def cone(m):
    m.m('gloss', '#e05a10'); m.cbox(0, 0, 0, .36, .03, .36); m.cyl(0, .03, 0, .14, .6, 10, .03); m.m('gloss', '#eeeeee'); m.cyl(0, .3, 0, .093, .12, 10, .07, caps=False)


@prop
def noticeboard(m):
    m.m('wood', '#6a5040')
    for x in (-.6, .6): m.cbox(x, 0, 0, .08, 1.9, .08)
    m.cbox(0, 1.0, 0, 1.2, .8, .05); m.m('matte', '#e8e4d8')
    for i in range(4): m.box(-.5 + i * .26, 1.2 + (i % 2) * .2, .025, -.3 + i * .26, 1.48 + (i % 2) * .2, .03)


@prop
def saleboard(m):
    m.m('oak'); m.cbox(0, 0, 0, .06, 2.2, .06); m.m('paint', '#e8e8e8'); m.cbox(.3, 1.6, .04, .6, .45, .02); m.m('paint', '#a02020'); m.cbox(.3, 1.9, .052, .6, .15, .005)


@prop
def well(m):
    m.m('mossstone'); m.lathe([(.8, -.2), (.8, .7), (.6, .7), (.6, 0)], 14, smooth=False); m.m('gloss', '#101818'); m.cyl(0, .3, 0, .6, .01, 12)


@prop
def rosepot(m):
    m.m('matte', '#a85a38'); m.lathe([(0, 0), (.18, 0), (.26, .4), (.28, .4), (.28, .46), (0, .44)], 12, smooth=False); r = m.rng
    for i in range(6):
        p = (r.uniform(-.25, .25), r.uniform(.8, 1.1), r.uniform(-.25, .25)); m.m('matte', '#4a3a28'); m.rod((0, .44, 0), p, .01, 4, .005); m.m('matte', '#8a2a30'); m.ball(*p, .03, 5)


@prop
def veg(m):
    """Vegetable bed with cabbages and bean poles."""
    r = m.rng; m.m('soil'); m.cbox(0, -.1, 0, 3, .2, 2)
    for i in range(5):
        for j in range(2): m.m('matte', (.12 + r.random() * .05, .25 + r.random() * .08, .08)); m.ball(-1.2 + i * .6, .22, .2 + j * .5, .17, 7, sy=.8)
    for i in range(6):
        x = -1.25 + i * .5; m.m('oak', '#a08860'); m.rod((x, 0, -.8), (x, 1.9, -.5), .012, 4); m.rod((x, 0, -.2), (x, 1.9, -.5), .012, 4)
        m.m('matte', '#4a5a28')
        for k in range(4): m.ball(x, .5 + k * .35, -.72 + k * .05, .1, 5)


@prop
def jack(m):
    m.m('gloss', '#a02020'); m.cbox(0, 0, 0, .3, .04, .12); m.beam((-.12, .04, 0), (0, .3, 0), .03); m.beam((.12, .04, 0), (0, .3, 0), .03); m.cbox(0, .3, 0, .1, .03, .08)


@prop
def campaltar(m):
    tin(m); m.m('linen', '#f0ece4'); m.cbox(0, .24, 0, .44, .01, .32); m.box(-.1, .05, .16, .1, .25, .165)
    with m.at(0, .25, -.06): candle(m)
    with m.at(.12, .25, .05, sc=.6): plate(m)
    with m.at(-.12, .25, .05, sc=.7): mug(m)


@prop
def cross(m):
    m.m('planks', '#6a5a48'); m.beam((0, -.2, 0), (0, .9, 0), .05); m.beam((-.25, .65, .03), (.25, .65, .03), .05)


@prop
def coffin(m):
    m.m('oak', '#c8a070'); m.prism([(-.2, -1), (.2, -1), (.3, -.4), (.18, 1), (-.18, 1), (-.3, -.4)], 0, .4)


@prop
def wreath(m):
    m.m('matte', '#2a4a24'); m.tube([(.25 * math.cos(a), .3 + .25 * math.sin(a), 0) for a in np.linspace(0, 2 * PI, 17)], .07, 6)
    for i in range(10): m.m('matte', '#f0f0f0' if i % 2 else '#c02030'); m.ball(.25 * math.cos(i * .63), .3 + .25 * math.sin(i * .63), .06, .04, 5)


def carved(m, name, mat='marble', tint='#e8e2d6'):
    """A figure from sculpt.py."""
    d = np.load(os.path.join(os.environ.get('COM_SRC', '/tmp/com/src'), 'sculpt', name + '.npz')); v = d['v']
    with m.use(mat, tint): m.add(v, d['t'], d['n'], np.c_[v[:, 0] + v[:, 2] * .7, v[:, 1] + v[:, 2] * .4] / 2.5)


@prop
def statue_c(m): carved(m, 'kore')


@prop
def kouros(m): carved(m, 'kouros')


@prop
def athlete(m): carved(m, 'athlete')


@prop
def nike(m):
    """Winged victory on a ship's prow."""
    m.m('stone', '#a8a498')
    m.prism([(-.9, -1.7), (.9, -1.7), (.9, .6), (.3, 1.6), (-.3, 1.6), (-.9, .6)], 0, .45)
    m.prism([(-.75, -1.5), (.75, -1.5), (.75, .5), (.2, 1.9), (-.2, 1.9), (-.75, .5)], .45, .9)
    m.prism([(-.6, -1.3), (.6, -1.3), (.6, .5), (0, 1.7), (-.6, .5)], .9, 1.2)
    for sx in (-1, 1): m.cbox(sx * .85, .6, .2, .3, .3, .9)
    with m.at(0, 1.2, .1, sc=1.4): carved(m, 'nike', tint='#e0d8c8')


@prop
def stele(m):
    m.m('marble', '#d8d0c0'); m.cbox(0, 0, 0, 1.15, .35, .3); m.extrude([(-.6, 1.5), (.6, 1.5), (0, 1.78)], -.12, .1); m.cbox(0, 1.46, 0, 1.2, .06, .24)
    for sx in (-1, 1): m.cbox(sx * .52, .35, 0, .07, 1.12, .2)
    with m.at(0, .38, 0, sc=(.95, .95, 1)): carved(m, 'stele', tint='#d8d0c0')


@prop
def pieta(m):
    m.m('marble', '#d8d2c6'); m.rbox(-1.25, 0, -.85, 1.25, .15, .95, .02); m.cbox(0, .15, .05, 2.3, .5, 1.6); m.rbox(-1.25, .65, -.85, 1.25, .8, .95, .02)
    with m.at(0, .8, 0): carved(m, 'pieta', tint='#f2eee6')


@prop
def sunorb(m):
    with m.at(0, 0, 0, rx=PI / 2):
        m.m('gold', '#e0b040'); m.lathe([(.5, 0), (.4, .1), (0, .15)], 20)
        for i in range(16):
            a = i * PI / 8; m.rod((.5 * math.cos(a), 0, .5 * math.sin(a)), ((.95 if i % 2 else .75) * math.cos(a), 0, (.95 if i % 2 else .75) * math.sin(a)), .07, 4, 0)


@prop
def shelfunit(m):
    m.m('planks', '#8a7058')
    for x in (-1, 1):
        for z in (-.25, .25): m.cbox(x, 0, z, .05, 2, .05)
    for i in range(4):
        y = .15 + i * .55; m.cbox(0, y, 0, 2.05, .03, .55)
        for j in range(4):
            with m.at(-.72 + j * .48, y + .03, 0, ry=m.rng.uniform(-.05, .05)): tin(m)


@prop
def larder(m):
    m.m('paint', '#b8b0a0')
    for x in (-.8, .8): m.cbox(x, 0, 0, .04, 2, .4)
    r = m.rng
    for i in range(5):
        y = .2 + i * .42; m.m('paint', '#b8b0a0'); m.cbox(0, y, 0, 1.6, .03, .4)
        for j in range(9):
            if r.random() < .25: continue
            x = -.68 + j * .17; m.m(r.choice(['gloss', 'matte']), r.choice(['#a03a2a', '#c8a040', '#4a6a3a', '#d8d0c0', '#6a4a2a', '#3a5a8a']))
            if r.random() < .6: m.cyl(x, y + .03, r.uniform(-.05, .08), .05, r.uniform(.1, .22), 8)
            else: m.cbox(x, y + .03, 0, .12, .24, .08)


@prop
def coatrack(m):
    m.m('wood', '#6a4a34'); m.cbox(0, 1.6, 0, 1.2, .1, .03)
    for i, c in enumerate(('#4a4038', '#2a3a4a', '#6a2a2a')):
        m.m('tweed', c); m.lathe([(.2, .7), (.18, 1.2), (.14, 1.5), (.04, 1.62)], 10, -.4 + i * .4, 0, .1, sz=.5)


@prop
def radiator(m):
    m.m('paint', '#d8d4c8')
    for i in range(14): m.rbox(-.5 + i * .072, .12, -.06, -.45 + i * .072, .75, .06, .02)
    m.rod((-.5, .2, 0), (.5, .2, 0), .02); m.rod((-.5, .68, 0), (.5, .68, 0), .02)


@prop
def sink(m):
    m.m('stone', '#a8a090'); m.cbox(0, .65, 0, 1.0, .25, .6); m.m('brick'); m.cbox(-.4, 0, 0, .2, .65, .55); m.cbox(.4, 0, 0, .2, .65, .55)
    m.m('matte', '#4a4840'); m.cbox(0, .9, 0, .86, .005, .46); m.m('gold', '#a08040'); m.tube([(0, .9, -.27), (0, 1.1, -.27), (0, 1.1, -.12)], .015)


@prop
def wicker(m):
    m.m('thatch', '#b89868'); m.lathe([(.3, 0), (.26, .4), (.3, .42)], 14); m.lathe([(.3, .4), (.34, .7), (.36, 1.1)], 14, a0=PI * .9, a1=PI * 2.1)
    m.lathe([(.35, 1.1), (.33, .7), (.29, .4)], 14, a0=PI * .9, a1=PI * 2.1); m.m('chintz'); m.cyl(0, .4, 0, .28, .08, 14)


@prop
def piano(m):
    m.m('gloss', '#1a1210'); m.cbox(0, 0, -.1, 1.5, 1.25, .4); m.cbox(0, .65, .2, 1.5, .1, .3); m.m('gloss', '#f0ece0'); m.cbox(0, .75, .22, 1.3, .02, .16)
    m.m('gloss', '#111111')
    for i in range(36):
        if i % 7 not in (2, 6): m.cbox(-.63 + i * .036, .77, .18, .014, .015, .1)
    for x in (-.7, .7): m.cbox(x, 0, .3, .06, .65, .06)


# ------------------------------------------------------------ vehicles
CARS = {
    'rover': dict(L=4.6, W=1.78, H=1.4, paint='#3a4a44', hood=1.4, boot=1.0, rake=.6, rear=.55, boxy=.6, chrome=True),
    'renault': dict(L=4.1, W=1.72, H=1.45, paint='#7a2a24', hood=1.0, boot=.35, rake=.75, rear=.45, boxy=.3),
    'citizen': dict(L=3.6, W=1.6, H=1.45, paint='#3c5680', hood=.8, boot=.3, rake=.6, rear=.3, boxy=.45, wr=.28),
    'limo': dict(L=5.2, W=1.9, H=1.48, paint='#0e0f12', hood=1.5, boot=1.1, rake=.65, rear=.6, boxy=.6, chrome=True, wr=.34),
    'van': dict(L=4.8, W=1.9, H=2.0, belt=1.1, paint='#16171a', hood=.8, boot=.08, rake=.6, rear=.08, boxy=.85, van=True, wr=.33),
    'van2': dict(L=4.8, W=1.9, H=2.0, belt=1.1, paint='#a8a89e', hood=.8, boot=.08, rake=.6, rear=.08, boxy=.85, van=True, wr=.33),
    'car2': dict(L=4.3, W=1.75, H=1.42, paint='#8a8c90', hood=1.15, boot=.8, rake=.7, rear=.6, boxy=.35),
    'car3': dict(L=4.0, W=1.7, H=1.5, paint='#b8a888', hood=.95, boot=.4, rake=.7, rear=.4, boxy=.4),
}
