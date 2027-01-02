"""Finer furniture, set dressing and a few buildings modelled in Blender.
Definitions here replace earlier ones of the same name."""
import math, random
from mathutils import Vector, noise
from kit import *
from m_arch import window, gable, arch_pts

WOOD, DWOOD, LWOOD, IRON, BRASS, CREAM = '#7a5636', '#4a3020', '#a8845a', '#2a2a2c', '#c09a48', '#e4ded0'
BOOKS = ['#6a2a20', '#2a4a3a', '#2a3a5a', '#8a6a3a', '#4a3a2a', '#a89a80', '#7a4a2a', '#3a3a3a', '#5a2a3a']


def leg(m, x, z, h, r=.03, col=DWOOD, kind='wood'):
    m.lathe([(r * .6, 0), (r * .7, h * .5), (r, h * .8), (r * .8, h * .86), (r * 1.05, h * .9), (r * 1.05, h)], x, 0, z, col, kind, n=8)


def drape(m, w, d, y, z0, drop, col, kind='cloth', nu=14, nv=14, wr=.012, sides=True, foot=True, seed=0):
    """A cover lying on a w x d top at height y, hanging over the sides and the foot."""
    W, D = w + (2 * drop if sides else 0), d + (drop if foot else 0)
    def f(u, v):
        x, z = (u - .5) * W, v * D
        ox = max(0, abs(x) - w / 2); oz = max(0, z - d)
        fold = math.sin(z * 22 + seed) * .012 * min(1, ox * 8) + 0
        px = math.copysign(min(abs(x), w / 2) + (.03 * math.sin(min(1, ox / .06) * 1.57) if ox else 0) + fold, x)
        pz = min(z, d) + (.03 * math.sin(min(1, oz / .06) * 1.57) if oz else 0) + math.sin(x * 20 + seed) * .012 * min(1, oz * 8)
        n = noise.noise(Vector((x * 3 + seed, z * 3, 0))) * wr
        return (px, y - max(ox, oz) + n, z0 + pz)
    m.grid(nu, nv, f, col, kind, two=True)


def pillow(m, x, y, z, w=.6, d=.38, h=.14, col='#f0eee8', ry=0):
    with m.at(x, y, z, ry=ry): m.ball(1, 0, 0, 0, col, 'cloth', s=(w / 2, h / 2, d / 2), n=14)


def shade(m, x, y, z, r, r2, h, col='#ffd8a0'):
    m.lathe([(r, 0), (r2, h), (r2 - .006, h), (r - .006, 0), (r, 0)], x, y, z, col, 'shade', n=20, smooth=50)
    m.torus(r, .006, x, y, z, '#8a6a40', 'cloth', n=20, m=3); m.torus(r2, .006, x, y + h, z, '#8a6a40', 'cloth', n=20, m=3)


# ------------------------------------------------------------------ furniture, refined
@model
def tablelamp(m):
    m.lathe([(0, 0), (.07, 0), (.07, .02), (.05, .03), (.09, .1), (.085, .16), (.04, .23), (.02, .26), (.012, .34)], col='#7a5a3e', kind='ceramic', n=16, smooth=60)
    shade(m, 0, .29, 0, .17, .11, .21)


@model
def floorlamp(m):
    m.lathe([(0, 0), (.16, 0), (.15, .03), (.05, .06), (.02, .1)], col=BRASS, kind='brass', n=16); m.rod((0, 0, 0), (0, 1.4, 0), .014, BRASS, 'brass')
    shade(m, 0, 1.3, 0, .24, .16, .3); m.mark('light', 0, 1.45, 0)


@model(ground=False)
def sconce(m):
    m.box(.1, .16, .03, 0, 0, .015, BRASS, 'brass', b=.01); m.tube([(0, 0, .02), (0, -.04, .12), (0, .02, .18)], .01, BRASS, 'brass', 6)
    shade(m, 0, .02, .18, .1, .06, .14)


@model(ground=False)
def domelight(m):
    m.cyl(.2, .03, 0, -.015, 0, BRASS, 'brass', n=18); m.lathe([(0, -.16), (.1, -.14), (.17, -.08), (.19, -.03)], col='#ffe8c0', kind='shade', n=18, smooth=70)


@model(ground=False)
def tubelight(m):
    m.box(1.3, .06, .3, 0, -.03, 0, '#d8d8d0', 'paint'); m.box(1.2, .03, .2, 0, -.07, 0, '#f4f8ff', 'glow')


@model
def hearthplace(m):  # a domestic fireplace, 1.7 m wide
    W, H, D = 1.7, 1.25, .45
    for s in (1, -1):
        m.box(.36, H, D, s * .6, H / 2, 0, CREAM, 'paint', b=.01)
        for i in range(3): m.box(.03, .8, .02, s * .6 + (i - 1) * .09, .65, D / 2 + .005, '#cfc8b8', 'paint')
        m.box(.4, .14, D + .04, s * .6, .07, 0, CREAM, 'paint')
        m.box(.08, .85, .3, s * .4, .45, -.02, '#7a4a3a', 'brick')
    m.box(1.6, .4, D, 0, 1.05, 0, CREAM, 'paint', b=.01); m.box(1.0, .16, .02, 0, 1.06, D / 2 + .005, '#cfc8b8', 'paint', b=.01)
    m.box(W + .1, .06, D + .14, 0, H + .03, .04, CREAM, 'paint', b=.015); m.box(W, .04, D + .06, 0, H - .02, .02, CREAM, 'paint')
    m.box(.8, .9, .06, 0, .45, -.18, '#151210', 'stone'); m.box(.8, .06, .36, 0, .86, 0, '#151210', 'stone')
    m.box(W + .1, .05, .9, 0, .025, .2, '#5a5450', 'stone', b=.01)
    for i in range(3): m.rod((-.25, .14 + i * .04, -.08 + i * .07), (.25, .17, .06 - i * .07), .05, '#3a2414', 'bark')
    m.box(.5, .04, .22, 0, .1, 0, '#c03a08', 'shade')
    for s in (1, -1): m.rod((s * .25, .05, .16), (s * .25, .3, .16), .015, BRASS, 'brass'); m.ball(.03, s * .25, .31, .16, BRASS, 'brass', n=8)
    m.mark('fire', 0, .25, 0)


@model
def bed(m):
    m.box(1.7, .22, 2.1, 0, .3, 0, DWOOD, 'wood', b=.02)
    for sx in (1, -1):
        for sz in (1, -1): leg(m, sx * .82, sz * 1.02, .3, .04)
    m.extrude([(-.9, 0), (.9, 0), (.9, .95), (.6, 1.1), (0, 1.2), (-.6, 1.1), (-.9, .95)], .07, 0, 0, -1.08, DWOOD, 'wood', b=.015)
    m.box(1.5, .5, .03, 0, .82, -1.04, '#6a4a30', 'wood', b=.01)
    m.box(1.8, .5, .06, 0, .42, 1.07, DWOOD, 'wood', b=.02)
    m.box(1.6, .24, 2.0, 0, .53, 0, '#eeeeea', 'cloth', b=.07, seg=3)
    drape(m, 1.6, 1.45, .665, -.45, .26, '#8a6a4a', nu=20, nv=18, wr=.02)
    drape(m, 1.6, .25, .68, -.5, .2, '#e8e4da', nu=20, nv=4, foot=False)
    drape(m, 1.64, .4, .69, .55, .2, '#5a3a2a', nu=20, nv=4, foot=False, seed=3)
    for s in (1, -1): pillow(m, s * .4, .72, -.76, .7, .42, .17, ry=s * 4)


@model
def hospbed(m):
    w = '#d8d8d0'
    for sz, h in ((-1, 1.1), (1, .9)):
        m.tube([(-.48, .08, sz), (-.48, h - .08, sz), (-.42, h, sz), (.42, h, sz), (.48, h - .08, sz), (.48, .08, sz)], .02, w, 'paint')
        m.rod((-.48, .6, sz), (.48, .6, sz), .015, w, 'paint')
        for i in range(5): m.rod((-.32 + i * .16, .6, sz), (-.32 + i * .16, h, sz), .009, w, 'paint', 4)
        for sx in (1, -1): m.cyl(.05, .03, sx * .48, .05, sz, '#333333', 'rubber', rz=90, n=8)
    m.box(.96, .05, 2, 0, .5, 0, w, 'paint'); m.box(.9, .18, 1.95, 0, .62, 0, '#ecebe6', 'cloth', b=.06, seg=3)
    drape(m, .9, 1.4, .73, -.42, .22, '#b8c4cc', nu=14, nv=16, wr=.02)
    drape(m, .9, .22, .745, -.45, .18, '#f4f4f0', nu=14, nv=3, foot=False)
    pillow(m, 0, .77, -.72, .62, .4, .15, '#f4f4f0')


@model
def cot(m):
    for s in (1, -1):
        m.rod((s * .38, .42, -1), (s * .38, .42, 1), .025, WOOD, 'wood')
        for z in (-.8, 0, .8): m.rod((s * .38, 0, z), (-s * .38, .42, z), .02, WOOD, 'wood')
    m.box(.76, .03, 1.95, 0, .43, 0, '#6a6448', 'cloth')
    drape(m, .76, 1.35, .47, -.4, .16, '#5e5a52', nu=10, nv=12, wr=.03, seed=2)
    pillow(m, 0, .5, -.75, .5, .32, .12, '#a8a090')


@model
def bunk(m):
    for sx in (1, -1):
        for sz in (1, -1): m.box(.07, 1.9, .07, sx * .45, .95, sz * 1.0, WOOD, 'plank')
        for y in (.4, 1.3): m.box(.05, .15, 2.0, sx * .45, y, 0, WOOD, 'plank')
    for k, y in enumerate((.4, 1.3)):
        m.box(.9, .05, 2.0, 0, y, 0, WOOD, 'plank'); m.box(.82, .14, 1.9, 0, y + .1, 0, '#8a7a5a', 'cloth', b=.06, seg=2)
        drape(m, .82, 1.2, y + .19, -.25, .12, '#5a5a50', nu=8, nv=10, wr=.03, seed=k)
        pillow(m, 0, y + .22, -.7, .5, .3, .1, '#7a705a')
        for sz in (1, -1): m.box(.9, .3, .04, 0, y + .1, sz, WOOD, 'plank')


@model
def mattress(m):
    m.box(.8, .14, 1.9, 0, .07, 0, '#8a7c60', 'cloth', b=.06, seg=2)
    drape(m, .7, 1.1, .16, -.2, .08, '#5a564c', nu=8, nv=10, wr=.05, seed=5)


@model
def couch(m):
    c = '#ffffff'
    m.box(2.0, .22, .85, 0, .26, 0, c, 'cloth', b=.04, seg=2); m.box(2.0, .58, .2, 0, .62, -.34, c, 'cloth', b=.08, seg=3)
    for s in (1, -1):
        m.box(.2, .36, .85, s * .95, .42, 0, c, 'cloth', b=.05, seg=2); m.cyl(.13, .86, s * .97, .6, 0, c, 'cloth', rx=90, n=12, b=.03)
        m.box(.82, .15, .64, s * .42, .44, .1, c, 'cloth', b=.06, seg=3); m.box(.8, .4, .16, s * .42, .7, -.2, c, 'cloth', b=.07, seg=3, rx=-10)
        m.box(.36, .34, .12, s * .66, .68, -.06, '#d8c8b0', 'cloth', b=.06, seg=2, rx=-15, ry=-s * 25)
    for sx in (1, -1):
        for sz in (1, -1): m.cyl(.02, .16, sx * .9, .08, sz * .35, '#6a4a30', 'wood', r2=.035)


@model
def recliner(m):
    y = '#c8a030'
    m.box(.8, .3, .8, 0, .3, 0, y, 'leather', b=.08, seg=3)
    for i in range(3): m.box(.74, .3, .26, 0, .58 + i * .27, -.36 - i * .1, y, 'leather', b=.1, seg=3, rx=-20)
    for s in (1, -1): m.box(.2, .4, .82, s * .48, .45, 0, y, 'leather', b=.09, seg=3)
    m.box(.7, .15, .5, 0, .4, .65, y, 'leather', b=.06, seg=3, rx=-10); m.cyl(.3, .15, 0, .08, 0, '#333333', 'iron')


@model
def wchair(m):
    m.box(.44, .04, .44, 0, .45, 0, WOOD, 'wood', b=.012)
    for sx in (1, -1):
        m.rod((sx * .2, 0, .2), (sx * .18, .44, .18), .017, WOOD, 'wood', r2=.022)
        m.tube([(sx * .2, 0, -.24), (sx * .18, .45, -.19), (sx * .19, .95, -.25)], .02, WOOD, 'wood')
        m.rod((sx * .19, .18, .19), (sx * .19, .18, -.21), .01, WOOD, 'wood', 4)
    m.box(.42, .1, .03, 0, .9, -.245, WOOD, 'wood', b=.01, rx=-7)
    for i in range(4): m.rod((-.12 + i * .08, .46, -.2), (-.12 + i * .08, .88, -.24), .01, WOOD, 'wood', 4)


@model
def wtable(m):
    m.box(1.4, .05, .85, 0, .75, 0, WOOD, 'wood', b=.015); m.box(1.25, .1, .7, 0, .68, 0, DWOOD, 'wood')
    for sx in (1, -1):
        for sz in (1, -1): leg(m, sx * .6, sz * .33, .72, .035)


@model
def sidetable(m):
    m.cyl(.3, .03, 0, .6, 0, WOOD, 'wood', n=24, b=.008)
    m.lathe([(.05, .1), (.03, .2), (.05, .3), (.025, .45), (.04, .59)], col=DWOOD, kind='wood', n=10)
    for i in range(3):
        with m.at(ry=120 * i): m.tube([(0, .18, 0), (.12, .1, 0), (.22, .01, 0)], .018, DWOOD, 'wood')


@model
def wardrobe(m):
    m.box(1.2, 1.9, .6, 0, 1.0, 0, DWOOD, 'wood', b=.02); m.box(1.3, .08, .68, 0, 1.98, 0, DWOOD, 'wood', b=.02); m.box(1.24, .1, .64, 0, .05, 0, DWOOD, 'wood')
    for s in (1, -1):
        m.box(.54, 1.7, .02, s * .29, 1.05, .305, WOOD, 'wood', b=.01)
        for y, h in ((.6, .6), (1.4, .8)): m.box(.38, h, .02, s * .29, y, .318, mix(WOOD, '#000000', .15), 'wood', b=.01)
        m.ball(.02, s * .06, 1.0, .33, BRASS, 'brass', n=6)


@model
def dresser(m):
    m.box(1.3, .78, .5, 0, .49, 0, WOOD, 'wood', b=.02); m.box(1.36, .04, .55, 0, .88, 0, DWOOD, 'wood', b=.01)
    for sx in (1, -1):
        for sz in (1, -1): leg(m, sx * .58, sz * .2, .12, .03)
    for i in range(3):
        for s in (1, -1):
            m.box(.58, .22, .02, s * .31, .24 + i * .25, .255, mix(WOOD, '#000000', .1), 'wood', b=.01)
            for k in (-.14, .14): m.ball(.016, s * .31 + k, .24 + i * .25, .275, BRASS, 'brass', n=6)


@model
def crate2(m):
    m.box(.78, .58, .58, 0, .3, 0, '#8a6a48', 'plank')
    for s in (1, -1):
        for y in (.05, .55): m.box(.8, .09, .03, 0, y, s * .3, '#6a4e34', 'plank'); m.box(.03, .09, .6, s * .4, y, 0, '#6a4e34', 'plank')
        for e in (1, -1): m.box(.09, .6, .03, e * .355, .3, s * .3, '#6a4e34', 'plank')
        m.box(.8, .07, .025, 0, .3, s * .3, '#6a4e34', 'plank', rz=38 * s)


@model
def suitcase2(m):
    m.box(.65, .42, .2, 0, .21, 0, '#6a4a30', 'leather', b=.03, seg=2); m.box(.655, .425, .01, 0, .21, 0, '#3a2414', 'leather', b=.004)
    m.tube([(-.08, .42, 0), (-.06, .46, 0), (.06, .46, 0), (.08, .42, 0)], .012, '#2a1a10', 'leather')
    for s in (1, -1): m.box(.04, .43, .21, s * .2, .21, 0, '#4a2e1a', 'leather'); m.box(.03, .04, .02, s * .13, .4, .1, BRASS, 'brass')


@model
def duffel(m): m.lathe([(0, -.4), (.14, -.39), (.18, -.3), (.17, .2), (.1, .34), (.04, .4), (0, .4)], 0, .17, 0, '#5a5a3a', 'cloth', rz=90, n=14, smooth=70)


@model
def haybale(m):
    m.box(1.0, .45, .5, 0, .22, 0, '#c0a058', 'cloth', b=.05, seg=2, cut=3, disp=lambda v: noise.noise(v * 9) * .02, colfn=lambda v, n: mix('#a88840', '#d8bc70', .5 + noise.noise(Vector(v) * 12)))
    for x in (-.25, .25): m.box(.015, .47, .52, x, .22, 0, '#6a5030', 'cloth')


@model
def door(m):
    for s in (1, -1): m.box(.1, 2.2, .16, s * .52, 1.1, 0, '#d8d0c0', 'paint', b=.01)
    m.box(1.18, .12, .18, 0, 2.2, 0, '#d8d0c0', 'paint', b=.01); m.box(.95, 2.15, .05, 0, 1.075, 0, WOOD, 'wood')
    for s in (1, -1):
        for y, h in ((.55, .75), (1.55, .85)): m.box(.3, h, .07, s * .2, y, 0, mix(WOOD, '#000000', .15), 'wood', b=.015)
    m.ball(.035, .38, 1.0, .07, BRASS, 'brass', n=8); m.box(.05, .16, .06, .38, .98, .01, BRASS, 'brass')


@model
def barndoor(m):  # 3.4 x 3 plank doors
    for i in range(14): m.box(.235, 3, .06, -1.58 + i * .243, 1.5, 0, mix('#6a5440', '#4a3a2c', random.random()), 'plank')
    for s in (1, -1):
        for y in (.4, 1.5, 2.6): m.box(1.6, .16, .04, s * .85, y, .05, '#4a3a2c', 'plank')
        m.box(1.7, .14, .035, s * .85, .95, .05, '#4a3a2c', 'plank', rz=36 * s); m.box(1.7, .14, .035, s * .85, 2.05, .05, '#4a3a2c', 'plank', rz=-36 * s)
        for y in (.4, 2.6): m.box(.7, .06, .06, s * 1.35, y, .06, IRON, 'iron')
        m.box(.04, .3, .08, s * .12, 1.2, .08, IRON, 'iron')


@model(ground=False)
def windowframe(m):  # 1.4 x 1.8 interior window, origin at sill centre
    w = '#e0dcd0'
    m.box(1.4, 1.8, .02, 0, .9, 0, '#ffffff', 'lit')
    for s in (1, -1): m.box(.09, 1.92, .1, s * .73, 0.9, .03, w, 'paint', b=.01)
    m.box(1.6, .1, .11, 0, 1.84, .03, w, 'paint', b=.01); m.box(1.7, .05, .22, 0, -.03, .08, w, 'paint', b=.01); m.box(1.5, .1, .04, 0, -.1, .02, w, 'paint')
    m.box(1.4, .05, .07, 0, .92, -.04, w, 'paint')
    for x in (-.23, .23): m.box(.025, 1.8, .04, x, .9, -.04, w, 'paint')
    for y in (.46, 1.36): m.box(1.4, .025, .04, 0, y, -.04, w, 'paint')
    for s in (1, -1): m.box(.05, 1.8, .06, s * .68, .9, -.04, w, 'paint'); m.box(1.4, .05, .06, 0, .9 + s * .88, -.04, w, 'paint')


@model(ground=False, ao=.4)
def drapes(m):  # origin on the floor below the window centre; 2.7 m tall
    for s in (1, -1):
        def f(u, v, s=s):
            tie = math.exp(-((v - .58) / .13) ** 2)
            inner = lerp(.52, .86, tie) - max(0, v - .7) * .3
            x = lerp(inner, 1.18, u)
            return (s * x, 2.66 - v * 2.64, .16 + math.sin(u * 28) * (.035 + .02 * v) + .03 * tie)
        m.grid(18, 12, f, '#ffffff', 'cloth', two=True, colfn=lambda v, n: mix('#c8c8c8', '#ffffff', .5 + .5 * math.sin(abs(v[0]) * 60)))
        m.torus(.17, .015, s * 1.02, 1.12, .16, BRASS, 'brass', n=10, m=3)
    m.rod((-1.28, 2.68, .16), (1.28, 2.68, .16), .018, BRASS, 'brass')
    for s in (1, -1): m.ball(.04, s * 1.3, 2.68, .16, BRASS, 'brass', n=8)


@model(ao=.5)
def velvet(m):  # tintable stage curtain
    m.grid(28, 8, lambda u, v: ((u - .5) * 2.2 * (1 - .25 * math.sin(v * 3.1)), 4.2 - v * 4.2, math.sin(u * 44) * .08), '#ffffff', 'cloth', two=True,
           colfn=lambda v, n: mix('#a0a0a0', '#ffffff', .5 + v[2] * 6))


@model(ground=False)
def blinds(m):
    for i in range(22): m.box(1.36, .008, .05, 0, 1.76 - i * .05, 0, '#e8e4d8', 'paint', rx=30)
    m.box(1.4, .06, .07, 0, 1.8, 0, '#e8e4d8', 'paint')
    for x in (-.45, .45): m.rod((x, .7, .02), (x, 1.8, .02), .004, '#888888', n=3)


@model
def stairs(m):
    for i in range(12):
        m.box(1.4, .2 * (i + 1), .28, 0, .1 * (i + 1), -i * .28, '#d8d0c0', 'paint'); m.box(1.44, .04, .31, 0, .2 * (i + 1) - .02, -i * .28 + .015, WOOD, 'wood')
        m.box(.9, .045, .32, 0, .2 * (i + 1) - .018, -i * .28 + .02, '#7a2a24', 'cloth'); m.box(.9, .2, .01, 0, .2 * i + .1, -i * .28 + .145, '#6a2420', 'cloth')
        for s in (1, -1): m.rod((s * .68, .2 * (i + 1), -i * .28), (s * .68, 1.1 + .2 * i, -i * .28), .014, '#e8e4dc', 'paint', 5)
    for s in (1, -1):
        m.rod((s * .68, 1.1, 0), (s * .68, 3.3, -3.1), .035, DWOOD, 'wood'); m.box(.1, 1.25, .1, s * .68, .62, .05, DWOOD, 'wood'); m.ball(.06, s * .68, 1.3, .05, DWOOD, 'wood', n=8)


@model
def bookcase(m):
    W, H = 2.0, 2.4
    m.box(W, H, .04, 0, H / 2, -.17, DWOOD, 'wood')
    for s in (1, -1): m.box(.05, H, .38, s * W / 2, H / 2, 0, DWOOD, 'wood')
    m.box(W + .12, .08, .44, 0, H, .02, DWOOD, 'wood', b=.01)
    for r in range(6):
        y = .05 + r * .4; m.box(W, .04, .38, 0, y, 0, DWOOD, 'wood')
        if r == 5: break
        x = -.95
        while x < .88:
            q = random.random()
            if q < .07 and x < .6:
                for k in range(random.randint(2, 5)): m.box(.24, .04, .18, x + .13, y + .04 + k * .042, .02, random.choice(BOOKS), 'matte', ry=random.uniform(-8, 8))
                x += .3; continue
            w = random.uniform(.025, .065); h = random.uniform(.2, .33); d = random.uniform(.17, .25); c = random.choice(BOOKS)
            m.box(w - .003, h, d, x + w / 2, y + .02 + h / 2, .12 - d / 2, c, 'leather')
            if w > .045: m.box(w * .7, .012, .004, x + w / 2, y + .02 + h * .8, .122, '#b89a50', 'brass')
            x += w


@model
def shelfunit(m):
    for sx in (1, -1):
        for sz in (1, -1): m.box(.04, 2, .04, sx * .7, 1, sz * .22, '#555a60', 'iron')
    for i in range(5):
        y = .1 + i * .46; m.box(1.44, .03, .48, 0, y, 0, '#6a6e70', 'iron')
        if i == 4: break
        x = -.66
        while x < .5:
            c = random.choice(['#a8845a', '#8a8a80', '#6a5a48', '#7a3a2a', '#5a6a5a']); q = random.random()
            if q < .5: w, h = random.uniform(.2, .35), random.uniform(.15, .34); m.box(w, h, .34, x + w / 2, y + .015 + h / 2, 0, c, 'matte', ry=random.uniform(-6, 6)); m.box(w * .4, h * .3, .005, x + w / 2, y + h / 2, .18, '#d8d0c0')
            elif q < .85:
                w = .3
                for k in range(3): m.cyl(.045, .14, x + .05 + k * .1, y + .085, .1, c, 'steel', n=8); m.cyl(.045, .14, x + .05 + k * .1, y + .085, -.02, '#8a8070', 'steel', n=8)
            else: w = .15
            x += w + .03


@model
def frames(m):  # eyeglass display
    m.box(1.6, .8, .4, 0, .4, 0, WOOD, 'wood', b=.01); m.box(1.6, 1.1, .08, 0, 1.35, -.16, '#5a6a70', 'cloth'); m.box(1.64, .06, .3, 0, 1.92, -.06, WOOD, 'wood')
    for s in (1, -1): m.box(.05, 1.1, .3, s * .8, 1.35, -.06, WOOD, 'wood')
    for r in range(5):
        y = .95 + r * .2; m.box(1.55, .012, .16, 0, y, -.05, '#a8b8c0', 'glass')
        for i in range(6):
            c = random.choice(['#1a1a1a', '#6a3a1a', '#a02a2a', '#c8a040', '#3a4a6a'])
            for s in (1, -1): m.torus(.024, .005, -.6 + i * .24 + s * .03, y + .04, -.02, c, 'gloss', rx=90, n=8, m=3)


@model(ground=False)
def eyechart(m):
    m.box(.54, .84, .06, 0, 0, 0, '#555555', 'steel'); m.box(.5, .8, .03, 0, 0, .02, '#f4f4f0', 'shade')
    for r in range(7):
        h = .12 * .75 ** r
        for i in range(r + 1): m.box(h * .7, h, .01, (i - r / 2) * h * 1.2, .28 - sum(.12 * .75 ** k + .04 for k in range(r)), .038, '#111111')


@model
def counter(m):
    m.box(2.4, .76, .6, 0, .48, 0, '#d8d0b8', 'paint', b=.01); m.box(2.4, .1, .52, 0, .05, -.04, '#3a3430')
    m.box(2.45, .05, .66, 0, .89, 0, '#8a3a2a', 'gloss', b=.01); m.box(2.45, .1, .03, 0, .96, -.315, '#8a3a2a', 'gloss')
    for i in range(5):
        x = -.96 + i * .48
        m.box(.44, .54, .02, x, .4, .305, '#cfc6ac', 'paint', b=.01); m.box(.44, .13, .02, x, .77, .305, '#cfc6ac', 'paint', b=.01)
        m.box(.12, .02, .03, x, .77, .33, '#cccccc', 'chrome'); m.box(.02, .1, .03, x + .16, .58, .33, '#cccccc', 'chrome')
    m.box(.7, .02, .46, .5, .92, 0, '#aaaaaa', 'steel', b=.005); m.box(.56, .01, .34, .5, .928, .02, '#6a6e70', 'steel')
    m.tube(spline([(.5, .92, -.24), (.5, 1.12, -.24), (.5, 1.17, -.16), (.5, 1.12, -.08)], 4), .014, '#dddddd', 'chrome')
    for s in (-.1, .1): m.cyl(.025, .04, .5 + s, .95, -.24, '#dddddd', 'chrome', n=8)


@model(ground=False)
def wallcab(m):  # kitchen wall cabinets
    m.box(2.4, .7, .32, 0, .35, 0, '#d8d0b8', 'paint', b=.01)
    for i in range(5): m.box(.44, .62, .02, -.96 + i * .48, .35, .165, '#cfc6ac', 'paint', b=.01); m.box(.02, .1, .03, -.96 + i * .48 + .16, .14, .19, '#cccccc', 'chrome')


@model
def sink(m):
    m.lathe([(0, .7), (.2, .74), (.3, .86), (.3, .92), (.25, .92), (.18, .8), (0, .78)], col='#eeeeee', kind='ceramic', n=18, s=(1, 1, .75), smooth=60)
    m.lathe([(.13, 0), (.08, .2), (.07, .6), (.12, .74)], 0, 0, -.05, '#eeeeee', 'ceramic', n=12)
    m.tube([(0, .92, -.17), (0, 1.02, -.17), (0, 1.02, -.08)], .012, '#dddddd', 'chrome')
    m.box(.54, .74, .08, 0, 1.6, -.2, '#e8e8e4', 'paint', b=.01); m.box(.46, .66, .01, 0, 1.6, -.157, '#c8d0d8', 'chrome')


@model
def toilet(m):
    m.lathe([(0, 0), (.13, 0), (.1, .15), (.19, .32), (.2, .4), (.15, .4), (.08, .28), (0, .27)], 0, 0, .06, '#eeeeee', 'ceramic', n=16, s=(1, 1, 1.25), smooth=60)
    m.box(.45, .38, .2, 0, .62, -.22, '#eeeeee', 'ceramic', b=.03, seg=2); m.box(.48, .04, .23, 0, .83, -.22, '#eeeeee', 'ceramic', b=.01); m.box(.2, .3, .2, 0, .3, -.15, '#eeeeee', 'ceramic')


@model
def tub(m):
    prof = [(0, .1), (.9, .1), (1, .2), (1, .55), (.92, .56), (.88, .2), (0, .18)]
    S = []
    for r, y in prof: S.append([(u * max(r, .01), y, v * max(r, .01)) for u, v in rrect(.78, 1.6, .2, 4)])
    m.loft(S, '#eceae4', 'ceramic'); m.box(.6, .01, 1.35, 0, .4, 0, '#7aa0a8', 'glass')
    m.tube([(0, .7, -.8), (0, .7, -.68)], .02, '#dddddd', 'chrome')


@model(ground=False)
def towelrail(m):
    m.rod((-.3, 0, .08), (.3, 0, .08), .01, '#cccccc', 'chrome')
    for s in (1, -1): m.rod((s * .3, 0, 0), (s * .3, 0, .08), .01, '#cccccc', 'chrome')
    m.grid(8, 8, lambda u, v: ((u - .5) * .45, .02 - v * .55, .1 + .012 * math.sin(u * 14)), '#c8a8a0', 'cloth', two=True)


@model
def seat(m):  # aircraft / coach pair
    for s in (-.3, .3):
        m.box(.54, .14, .55, s, .42, 0, '#4a5a7a', 'cloth', b=.05, seg=3); m.box(.54, .78, .14, s, .84, -.28, '#4a5a7a', 'cloth', b=.06, seg=3, rx=-10)
        m.box(.34, .2, .03, s, 1.08, -.235, '#e8e8e8', 'cloth', rx=-10, b=.01)
        m.box(.4, .26, .02, s, .85, -.37, '#8a8a90', 'paint', rx=-10); m.box(.36, .14, .03, s, .6, -.33, '#3a4660', 'cloth', rx=-10)
    for x in (-.6, 0, .6): m.box(.06, .06, .45, x, .64, 0, '#888888', 'steel', b=.02); m.box(.04, .2, .3, x, .52, -.05, '#555555', 'iron')
    for x in (-.45, .45): m.box(.05, .36, .4, x, .18, 0, '#555555', 'iron')


@model
def benchseat(m):  # wooden railway bench
    m.box(1.2, .05, .45, 0, .45, 0, WOOD, 'wood', b=.01)
    for i in range(4): m.box(1.2, .12, .03, 0, .62 + i * .15, -.24 - i * .02, WOOD, 'wood', rx=-8)
    for s in (1, -1): m.box(.05, .45, .4, s * .55, .22, 0, DWOOD, 'wood'); m.box(.05, .7, .05, s * .58, .8, -.27, DWOOD, 'wood', rx=-8)


@model
def banquet(m):
    m.grid(48, 6, lambda u, v: (lambda a, r: (math.cos(a) * r, lerp(.77, .12, v), math.sin(a) * r))(u * 6.2832, .78 + .04 * v + .025 * v * math.sin(u * 6.2832 * 16)), '#ece8e0', 'cloth', two=True)
    m.cyl(.78, .02, 0, .765, 0, '#ece8e0', 'cloth', n=28)
    for i in range(6):
        with m.at(ry=60 * i):
            m.lathe([(0, 0), (.08, 0), (.13, .015), (.12, .018), (0, .008)], 0, .775, .56, '#ffffff', 'ceramic', n=14)
            m.lathe([(0, 0), (.03, 0), (.005, .02), (.005, .08), (.035, .12), (.03, .17)], .17, .775, .42, '#c8d0d8', 'glass', n=8)
            m.box(.05, .02, .14, -.17, .785, .56, '#c8a0a0', 'cloth')
    m.lathe([(0, 0), (.05, 0), (.06, .12), (.04, .2)], 0, .775, 0, '#c8d0d8', 'glass', n=10)
    for i in range(9): m.ball(.04, math.cos(i * 2.4) * .08 * (i % 3) / 2, 1.0 + (i % 3) * .04, math.sin(i * 2.4) * .08 * (i % 3) / 2, random.choice(['#c83a4a', '#e8c0c8', '#e8d070']), 'leaf', n=6)


@model
def homebar(m):
    m.box(2, 1.05, .5, 0, .52, 0, '#6a3a20', 'wood', b=.02); m.box(2.2, .06, .7, 0, 1.08, .05, '#1a1a1a', 'gloss', b=.02)
    for i in range(10): m.box(.12, .8, .02, -.9 + i * .2, .6, .255, '#7a4a2a', 'wood', b=.01)
    m.rod((-1, .2, .35), (1, .2, .35), .02, BRASS, 'brass')
    for i in range(6):
        c = random.choice(['#6a3a10', '#2a5a2a', '#c8c8b0', '#8a5a20'])
        m.lathe([(0, 0), (.04, 0), (.04, .18), (.015, .23), (.015, .3), (0, .3)], -.8 + i * .13, 1.11, -.15 + (i % 2) * .08, c, 'glass', n=8)
        m.cyl(.042, .08, -.8 + i * .13, 1.2, -.15 + (i % 2) * .08, '#e0d8c0', n=8)
    for i in range(3): m.cyl(.03, .1, .4 + i * .15, 1.16, .1, '#c8d0d0', 'glass', n=8)


@model
def vat(m):
    m.lathe([(0, .4), (1.0, .4), (1.3, .7), (1.3, 1.6), (1.36, 1.65), (1.25, 1.65), (1.25, 1.3), (0, 1.3)], col='#b06a3a', kind='copper', n=28, smooth=50)
    for y in (.8, 1.2, 1.55): m.torus(1.31, .025, 0, y, 0, '#8a4a2a', 'brass', n=28, m=4)
    m.cyl(1.25, .02, 0, 1.45, 0, '#7a4a10', 'gloss', n=28)
    for i in range(4):
        with m.at(ry=90 * i + 45): m.box(.12, .7, .12, 0, .35, 1.1, IRON, 'iron')
    m.tube([(0, .6, 1.2), (0, .6, 1.6), (0, .45, 1.7)], .05, BRASS, 'brass'); m.torus(.1, .015, 0, .75, 1.5, '#a02020', 'paint', n=10, m=4)
    m.tube(spline([(1.3, 1.2, 0), (1.7, 1.2, 0), (1.8, 1.5, 0), (1.8, 6, 0)], 3), .07, '#b06a3a', 'brass')
    m.cyl(.12, .05, -.9, 1.3, .98, '#eeeeee', 'ceramic', rx=90, ry=-42); m.rod((-.5, 1.4, 0), (-.5, 2.3, 0), .04, IRON, 'iron'); m.box(2.7, .08, .12, 0, 2.3, 0, IRON, 'iron')


# ------------------------------------------------------------------ small things
@model(ao=.1)
def cup(m):
    m.lathe([(0, 0), (.05, 0), (.075, .01), (0, .006)], col='#f0eee8', kind='ceramic', n=12)
    m.lathe([(0, .008), (.025, .008), (.042, .07), (.038, .07), (0, .02)], col='#f0eee8', kind='ceramic', n=12); m.cyl(.036, .004, 0, .06, 0, '#2a1608', 'gloss', n=10)
    m.torus(.02, .005, .045, .042, 0, '#f0eee8', 'ceramic', rx=90, n=8, m=3)


@model(ao=.1)
def plate(m):
    m.lathe([(0, 0), (.08, 0), (.13, .018), (.12, .02), (0, .008)], col='#f0eee8', kind='ceramic', n=16); m.torus(.115, .004, 0, .019, 0, '#3a5a9a', 'ceramic', n=16, m=3)
    m.box(.012, .004, .18, .16, .003, 0, '#cccccc', 'chrome'); m.box(.015, .004, .2, -.16, .003, 0, '#cccccc', 'chrome')


@model(ao=.1)
def ashtray(m):
    m.lathe([(0, 0), (.07, 0), (.075, .03), (.055, .03), (.05, .01), (0, .01)], col='#6a8a7a', kind='glass', n=12)
    for i in range(3): m.rod((-.02 + i * .02, .015, -.02), (.01 + i * .01, .02, .02), .005, '#e8e0d0', n=4)


@model(ao=.1)
def stack(m):  # a pile of books
    y = 0
    for i in range(5):
        h = random.uniform(.03, .06); w = random.uniform(.15, .22); c = random.choice(BOOKS)
        with m.at(0, y, 0, ry=random.uniform(-15, 15)): m.box(w, h, w * 1.35, 0, h / 2, 0, c, 'leather'); m.box(w - .01, h - .01, w * 1.35 - .01, .008, h / 2, 0, '#e0d8c0')
        y += h


@model(ao=.1)
def files(m):
    for i in range(8): m.box(.24, .012, .32, random.uniform(-.01, .01), .006 + i * .013, 0, random.choice(['#d8c090', '#e8e4d8', '#c8b080']), ry=random.uniform(-6, 6))
    m.cyl(.035, .1, .22, .05, 0, '#3a3a3a', 'iron', n=8)
    for i in range(4): m.rod((.22, .05, 0), (.22 + random.uniform(-.03, .03), .18, random.uniform(-.03, .03)), .004, '#d8a020', n=3)


@model(ao=.1)
def desklamp(m):
    m.box(.2, .02, .12, 0, .01, 0, BRASS, 'brass', b=.005); m.rod((0, 0, -.03), (0, .36, -.03), .01, BRASS, 'brass')
    m.cyl(.07, .26, 0, .36, .02, '#1e5a3a', 'gloss', rz=90, n=12); m.box(.22, .01, .08, 0, .295, .02, '#ffe0a0', 'shade')


@model(ao=.1)
def flowers(m):
    m.lathe([(0, 0), (.05, 0), (.07, .1), (.04, .2), (.05, .23)], col='#5a7a9a', kind='ceramic', n=12, smooth=60)
    for i in range(11):
        a, r, h = i * 2.4, .04 + (i % 4) * .03, .36 + (i % 3) * .05
        p = (math.cos(a) * r, h, math.sin(a) * r); m.rod((0, .2, 0), p, .004, '#3a6a2a', n=3)
        m.ball(.035, *p, random.choice(['#d84a5a', '#f0d060', '#f4f0f0', '#e88a40', '#c070c0']), 'leaf', s=(1, .7, 1), n=6)
        if i % 2: m.ball(.04, p[0] * .8, h - .1, p[2] * .8, '#3a6a2a', 'leaf', s=(1, .2, .5), n=5, ry=i * 50)


@model(ao=.1)
def fruit(m):
    m.lathe([(0, 0), (.06, 0), (.14, .06), (.15, .08), (.13, .07), (0, .02)], col='#e8e0d0', kind='ceramic', n=14)
    for i in range(6): m.ball(.04, math.cos(i) * .06 * (i > 0), .07 + (.05 if i == 0 else 0), math.sin(i) * .06 * (i > 0), random.choice(['#b02a20', '#e08a20', '#c8c040']), 'gloss', n=8)


@model(ao=.1)
def canisters(m):
    for i in range(4):
        h = .22 - i * .03; x = -.24 + i * .16
        m.cyl(.065, h, x, h / 2, 0, '#e8dcc0', 'ceramic', n=12); m.cyl(.068, .02, x, h, 0, '#a03a2a', 'gloss', n=12)


@model(ao=.1)
def globe(m):
    m.cyl(.08, .02, 0, .01, 0, DWOOD, 'wood'); m.rod((0, 0, 0), (0, .1, 0), .012, BRASS, 'brass')
    m.ball(.14, 0, .25, 0, '#4a7a9a', 'gloss', n=16, colfn=lambda v, n: rgb('#c8b080') if noise.noise(Vector(v) * 9) > .1 else rgb('#4a7a9a'))
    m.torus(.16, .008, 0, .25, 0, BRASS, 'brass', rx=90, n=16, m=3, arc=200)


@model(ao=.1)
def candelabra(m):
    m.lathe([(0, 0), (.07, 0), (.015, .06), (.015, .25)], col=BRASS, kind='brass', n=10)
    m.tube([(-.14, .3, 0), (-.1, .22, 0), (0, .2, 0), (.1, .22, 0), (.14, .3, 0)], .01, BRASS, 'brass')
    for x in (-.14, 0, .14): m.cyl(.012, .14, x, .36, 0, '#f0e8d0', 'wax', n=6); m.ball(.012, x, .45, 0, '#ffb040', 'glow', s=(1, 1.8, 1), n=5)


@model(ao=.1)
def messkit(m):
    m.cyl(.1, .03, 0, .015, 0, '#8a8a84', 'steel', n=12); m.cyl(.045, .09, .17, .045, 0, '#6a6a64', 'steel', n=10); m.box(.012, .005, .15, -.14, .004, 0, '#aaaaaa', 'steel')


@model(ao=.2)
def kitbag(m):
    m.box(.36, .4, .2, 0, .2, 0, '#5e5a40', 'cloth', b=.06, seg=2); m.cyl(.08, .55, 0, .46, 0, '#5a5040', 'cloth', rz=90, b=.02)
    m.lathe([(.14, 0), (.125, .03), (.12, .08), (.1, .13), (0, .165)], .4, 0, .05, '#55563e', 'iron', n=12)


@model(ao=.2)
def wastebin(m):
    m.lathe([(0, 0), (.12, 0), (.15, .32), (.14, .32), (.11, .02), (0, .02)], col='#5a5e58', kind='iron', n=14)
    for i in range(4): m.rock(.05, math.cos(i * 2) * .06, .28 + i * .01, math.sin(i * 2) * .06, '#e8e4d8', 'matte', sub=1, seed=i)


@model(ao=.1)
def litter(m):  # scattered sheets
    for i in range(7): m.box(.21, .003, .28, random.uniform(-.5, .5), .004 + i * .002, random.uniform(-.4, .4), '#e4e0d4', ry=random.uniform(0, 180))


@model
def coatrack(m):
    m.rod((0, 0, 0), (0, 1.8, 0), .02, DWOOD, 'wood'); m.ball(.035, 0, 1.82, 0, DWOOD, 'wood', n=8)
    for i in range(4):
        with m.at(ry=90 * i): m.rod((0, .25, 0), (.25, 0, 0), .015, DWOOD, 'wood'); m.tube([(0, 1.6, 0), (.12, 1.62, 0), (.15, 1.72, 0)], .01, DWOOD, 'wood', 4)
    m.lathe([(.2, .7), (.17, 1.2), (.16, 1.5), (.05, 1.68)], .14, 0, 0, '#5a5048', 'cloth', n=12, s=(.6, 1, 1), smooth=70)
    m.lathe([(0, 0), (.17, 0), (.17, .01), (.1, .02), (.09, .12), (0, .13)], -.12, 1.7, .05, '#3a3430', 'cloth', n=14, rz=20)


@model(ground=False)
def pegs(m):  # coats on wall pegs
    m.box(1.4, .12, .03, 0, 1.7, .015, WOOD, 'wood')
    for i in range(4):
        x = -.5 + i * .33; m.rod((x, 1.7, 0), (x, 1.75, .1), .012, IRON, 'iron')
        if i != 2: m.lathe([(.17, .8 + i * .05), (.16, 1.3), (.13, 1.6), (.03, 1.74)], x, 0, .1, random.choice(['#5a5444', '#4a4e50', '#6a5e48', '#3a3a38']), 'cloth', n=10, s=(1, 1, .45), smooth=70)


@model(ground=False)
def wallshelf(m):
    m.box(1.2, .035, .24, 0, 0, .12, WOOD, 'wood')
    for s in (1, -1): m.rod((s * .45, -.2, 0), (s * .45, -.02, .18), .012, DWOOD, 'wood', 4)
    x = -.55
    for i in range(9):
        h = random.uniform(.18, .26); w = random.uniform(.03, .05); m.box(w, h, .17, x, .018 + h / 2, .11, random.choice(BOOKS), 'leather'); x += w + .004
    m.lathe([(0, 0), (.05, 0), (.08, .1), (.04, .2)], .1, .018, .12, '#8a5a3a', 'ceramic', n=10)
    m.box(.16, .2, .02, .38, .12, .1, '#c8b890', 'wood', rx=-10)


@model(ground=False)
def noticeboard(m):
    m.box(1.2, .8, .03, 0, 0, .015, WOOD, 'wood'); m.box(1.12, .72, .035, 0, 0, .016, '#a8845a', 'cloth')
    for i in range(11): m.box(random.uniform(.1, .2), random.uniform(.12, .24), .004, random.uniform(-.45, .45), random.uniform(-.24, .24), .036 + i * .001, random.choice(['#f0ece0', '#e8e0b0', '#d0e0e8', '#f0d0c8']), rz=random.uniform(-8, 8))


@model(ground=False)
def mirror(m):
    m.cyl(.4, .04, 0, 0, .02, '#a8843a', 'gold', rx=90, n=28); m.cyl(.35, .05, 0, 0, .022, '#c0c8d0', 'chrome', rx=90, n=28)


@model(ground=False)
def diploma(m):
    for i, (x, y) in enumerate(((-.25, .1), (.22, .15), (0, -.25))):
        m.box(.38, .3, .02, x, y, .01, '#2a1a12', 'wood'); m.box(.32, .24, .022, x, y, .012, '#ece4cc')
        for k in range(4): m.box(.2 - k * .02, .008, .024, x, y + .06 - k * .035, .013, '#555555')
        m.cyl(.02, .026, x + .1, y - .07, .013, '#c8a040', 'gold', rx=90, n=8)


@model(ground=False)
def tools(m):  # workshop wall
    m.box(1.6, .9, .03, 0, 0, .015, '#8a6a48', 'plank')
    m.extrude([(-.6, .1), (-.1, .15), (-.1, .3), (-.6, .2)], .01, 0, 0, .04, '#9a9a9a', 'steel'); m.box(.12, .12, .03, -.04, .22, .04, WOOD, 'wood')
    for i in range(5):
        x = .15 + i * .12; m.rod((x, -.3, .05), (x, .2, .05), .015, WOOD, 'wood'); m.box(.1 if i % 2 else .03, .05 if i % 2 else .15, .03, x, .22, .05, '#444444', 'iron')
    for i in range(4): m.rod((-.6 + i * .1, -.3, .05), (-.6 + i * .1, -.05, .05), .012, LWOOD, 'wood')


@model(ground=False)
def pipes(m):  # 4 m run of wall pipework
    for i, (y, r, c) in enumerate(((0, .05, '#6a5a50'), (.16, .035, '#7a4a30'), (.28, .025, '#555a5a'))):
        m.rod((-2, y, .1), (2, y, .1), r, c, 'iron', 8)
        for x in (-1.5, 0, 1.5): m.cyl(r * 1.3, .06, x + i * .2, y, .1, c, 'iron', rz=90, n=8)
    m.tube([(1, 0, .1), (1, -.8, .1)], .04, '#6a5a50', 'iron'); m.torus(.1, .015, 1, -.6, .2, '#a02020', 'paint', rx=90, n=10, m=4)


@model(ground=False)
def valve(m):
    m.rod((0, -1.4, .08), (0, 1.6, .08), .05, '#6a6a68', 'iron', 8); m.rod((0, 0, .08), (0, 0, .2), .03, '#6a6a68', 'iron')
    m.torus(.16, .02, 0, 0, .2, '#a02020', 'paint', rx=90, n=14, m=5)
    for i in range(4):
        with m.at(0, 0, .2, rz=45 * i): m.rod((-.16, 0, 0), (.16, 0, 0), .012, '#a02020', 'paint', 4)


@model
def ivstand(m):
    m.rod((0, 0, 0), (0, 1.9, 0), .012, '#cccccc', 'chrome')
    for i in range(4):
        with m.at(ry=90 * i + 45): m.rod((0, .1, 0), (.28, .03, 0), .012, '#cccccc', 'chrome', 4)
    m.rod((-.15, 1.88, 0), (.15, 1.88, 0), .008, '#cccccc', 'chrome', 4); m.cyl(.05, .2, .13, 1.72, 0, '#d8e0d0', 'glass', n=10); m.tube([(.13, 1.62, 0), (.15, 1.2, .05), (.4, .9, .1)], .004, '#c8c0a0', n=3)


@model
def trolley(m):
    for y in (.3, .85): m.box(.7, .03, .45, 0, y, 0, '#b8b8b8', 'steel')
    for sx in (1, -1):
        for sz in (1, -1): m.rod((sx * .33, .05, sz * .2), (sx * .33, .95, sz * .2), .012, '#cccccc', 'chrome', 5); m.cyl(.04, .03, sx * .33, .04, sz * .2, '#222222', 'rubber', rz=90, n=8)
    for i in range(5): m.cyl(.03, .12 + (i % 2) * .05, -.25 + i * .1, .93 + (i % 2) * .025, -.1, random.choice(['#6a3a10', '#c8d8e0', '#3a6a5a']), 'glass', n=8)
    m.box(.3, .15, .25, 0, .39, 0, '#f0f0ec', 'cloth', b=.02)


@model
def medcab(m):
    m.box(.9, 1.8, .4, 0, .9, 0, '#e0e0d8', 'paint', b=.01)
    for s in (1, -1): m.box(.38, .9, .01, s * .21, 1.25, .203, '#8090a0', 'glass'); m.box(.38, .6, .01, s * .21, .42, .203, '#d0d0c8', 'paint'); m.box(.02, .1, .03, s * .05, 1.1, .22, '#cccccc', 'chrome')


@model
def watercooler(m):
    m.box(.35, 1.0, .35, 0, .5, 0, '#d8d4c8', 'paint', b=.02); m.lathe([(0, 1.0), (.05, 1.02), (.14, 1.1), (.14, 1.4), (0, 1.42)], col='#8ab0c8', kind='glass', n=14); m.box(.04, .04, .06, 0, .8, .2, '#cccccc', 'chrome')


@model
def fan(m):
    m.cyl(.18, .03, 0, .015, 0, '#3a4a44', 'paint'); m.rod((0, 0, 0), (0, 1.3, 0), .015, '#cccccc', 'chrome'); m.cyl(.07, .15, 0, 1.35, -.05, '#3a4a44', 'paint', rx=90)
    for r in (.1, .18, .25): m.torus(r, .005, 0, 1.35, .08, '#cccccc', 'chrome', rx=90, n=16, m=3)
    for i in range(4):
        with m.at(0, 1.35, .06, rz=90 * i): m.ball(.1, .12, 0, 0, '#3a4a44', 'paint', s=(1, .5, .05), n=6)


@model
def toys(m):
    for i in range(8): m.box(.08, .08, .08, random.uniform(-.3, .3), .04 + (i > 5) * .08, random.uniform(-.2, .2), random.choice(['#c83a2a', '#e0b020', '#2a6ac8', '#3a9a4a']), 'paint', ry=random.uniform(0, 90))
    m.ball(.12, .45, .12, .1, '#d84a3a', 'rubber'); m.ball(.1, -.45, .1, 0, '#9a6a3a', 'cloth', s=(1, 1.2, .9)); m.ball(.075, -.45, .27, 0, '#9a6a3a', 'cloth')
    for s in (1, -1): m.ball(.03, -.45 + s * .06, .33, 0, '#9a6a3a', 'cloth', n=6)


@model
def sacks(m):
    for i, (x, y, z) in enumerate(((-.3, .15, 0), (.3, .15, .05), (0, .42, 0), (.1, .15, .6))):
        m.box(.55, .3, .8, x, y, z, '#a8946c', 'cloth', b=.12, seg=3, ry=random.uniform(-15, 15) + (70 if i == 3 else 0))


@model
def pallet(m):
    for i in range(6): m.box(.14, .03, 1.0, -.5 + i * .2, .13, 0, '#8a7050', 'plank')
    for z in (-.45, 0, .45): m.box(1.2, .1, .1, 0, .06, z, '#6a5438', 'plank')


@model
def woodpile(m):
    for r in range(4):
        for i in range(7 - r):
            m.cyl(.09, .5, -.6 + i * .19 + r * .09, .09 + r * .16, random.uniform(-.03, .03), '#4a3626', 'bark', rx=90, n=7)
            m.cyl(.075, .51, -.6 + i * .19 + r * .09, .09 + r * .16, 0, '#b89a70', 'wood', rx=90, n=7)


@model
def lumber(m):
    for i in range(10): m.box(.2, .05, 2.4, (i % 4) * .22 - .33 + random.uniform(-.02, .02), .03 + (i // 4) * .055, random.uniform(-.1, .1), mix('#a8845a', '#7a5a3a', random.random()), 'wood')


@model
def trough(m):
    m.box(2, .5, .6, 0, .25, 0, '#7a766c', 'stone', b=.03); m.box(1.8, .02, .42, 0, .5, 0, '#2a3438', 'glass')


@model
def mixer(m):  # broadcast console
    m.box(2.2, .75, .7, 0, .375, 0, '#5a5e60', 'paint', b=.01); m.box(2.2, .08, .6, 0, .85, .05, '#3a3e40', 'paint', rx=15)
    for i in range(16): m.box(.03, .03, .05, -.9 + i * .12, .9 + (i % 3) * .02, .1 - (i % 3) * .07, '#d8d8d0', 'paint')
    m.box(2.2, .3, .2, 0, 1.05, -.25, '#5a5e60', 'paint')
    for i in range(6): m.box(.16, .1, .01, -.8 + i * .32, 1.07, -.145, '#ffd890', 'shade')


@model
def tapereel(m):
    m.box(.7, 1.6, .5, 0, .8, 0, '#6a6e70', 'paint', b=.01)
    for s in (1, -1): m.cyl(.14, .03, s * .16, 1.3, .26, '#bbbbbb', 'steel', rx=90, n=16); m.cyl(.08, .035, s * .16, 1.3, .26, '#4a2a1a', 'matte', rx=90, n=12)
    m.box(.3, .12, .01, 0, .95, .255, '#ffd890', 'shade')


@model(ground=False)
def acoustic(m):
    for i in range(3):
        for j in range(2): m.box(.56, .56, .06, (i - 1) * .6, j * .6, .03, '#8a8070' if (i + j) % 2 else '#7a7060', 'cloth', b=.02)


@model(ground=False)
def bunting(m):  # 6 m
    pts = [(lerp(-3, 3, k / 16), -math.sin(k / 16 * math.pi) * .5, 0) for k in range(17)]; m.tube(pts, .006, '#dddddd', n=3)
    for k in range(1, 16):
        x, y, _ = pts[k]; m.extrude([(-.13, 0), (.13, 0), (0, -.3)], .005, x, y, 0, ['#c83a3a', '#e8e0d0', '#3a5aa8', '#e0b040'][k % 4], 'cloth')


@model(ground=False, ao=0)
def garland(m):  # string of bulbs, 6 m
    pts = [(lerp(-3, 3, k / 14), -math.sin(k / 14 * math.pi) * .4, 0) for k in range(15)]; m.tube(pts, .006, '#222222', n=3)
    for k in range(1, 14): m.ball(.035, pts[k][0], pts[k][1] - .05, 0, '#ffd090', 'glow', n=6)


@model(ground=False, ao=0)
def wires(m):  # 30 m span along z
    for x in (-.8, 0, .8): m.tube([(x, -math.sin(k / 10 * math.pi) * .8, lerp(-15, 15, k / 10)) for k in range(11)], .015, '#1a1a1a', n=3, cap=False)


@model
def luggage(m):
    m.box(1.8, .08, 1.0, 0, .6, 0, '#4a5a4a', 'plank')
    for sx in (1, -1):
        for sz in (1, -1): m.cyl(.3 if sx > 0 else .2, .06, sx * .6, .3 if sx > 0 else .2, sz * .52, '#2a2a2a', 'iron', rx=90, n=14)
        m.rod((sx * .85, .6, .45), (sx * .85, 1.5, .45), .02, '#2a2a2a', 'iron'); m.rod((sx * .85, .6, -.45), (sx * .85, 1.5, -.45), .02, '#2a2a2a', 'iron'); m.rod((sx * .85, 1.5, -.45), (sx * .85, 1.5, .45), .02, '#2a2a2a', 'iron')
    m.box(.8, .5, .5, -.3, .89, 0, '#3a4a3a', 'leather', b=.02); m.box(.6, .2, .42, -.3, 1.24, 0, '#6a4a30', 'leather', b=.03, ry=15); m.box(.5, .4, .4, .45, .84, .1, '#7a3a2a', 'leather', b=.03, ry=-10)


@model
def airstair(m):
    for i in range(9): m.box(1.0, .05, .28, 0, .25 * (i + 1), -i * .28, '#c8c8c8', 'steel')
    m.box(1.1, .08, 1.0, 0, 2.25, -3.0, '#c8c8c8', 'steel')
    for s in (1, -1):
        m.rod((s * .52, 0, .2), (s * .52, 2.25, -2.5), .05, '#d8a020', 'paint'); m.rod((s * .52, 1, .2), (s * .52, 3.2, -2.5), .025, '#d8a020', 'paint')
        m.rod((s * .52, 0, -3.4), (s * .52, 3.2, -3.4), .04, '#d8a020', 'paint'); m.rod((s * .52, 3.2, -2.5), (s * .52, 3.2, -3.4), .025, '#d8a020', 'paint')


@model
def dumpster(m):
    m.box(1.8, 1.2, 1.1, 0, .7, 0, '#3a5a44', 'iron', b=.03, taper=(1.05, 1.15)); m.box(1.9, .06, 1.3, 0, 1.36, 0, '#2a2a2a', 'rubber', rx=6)
    for sx in (1, -1):
        for sz in (1, -1): m.cyl(.06, .05, sx * .75, .06, sz * .4, '#222222', 'rubber', rz=90, n=8)


@model
def newsbundle(m):
    for i, (x, y, z) in enumerate(((0, 0, 0), (.5, 0, .05), (.2, .3, 0))):
        m.box(.45, .3, .32, x, y + .15, z, '#d8d4c8', ry=i * 12); m.box(.46, .31, .01, x, y + .15, z, '#8a6a40', ry=i * 12); m.box(.3, .005, .06, x, y + .302, z - .08, '#333333', ry=i * 12)


@model
def golfbag(m):
    with m.at(rx=-15):
        m.cyl(.13, .85, 0, .45, 0, '#7a2a24', 'leather', n=12); m.torus(.13, .015, 0, .87, 0, '#e8e0d0', 'leather', n=12, m=4)
        for i in range(6):
            a = i * 1.05; x, z = math.cos(a) * .06, math.sin(a) * .06; m.rod((x, .8, z), (x * 1.5, 1.1 + (i % 3) * .05, z * 1.5), .006, '#cccccc', 'chrome', 3); m.box(.07, .04, .04, x * 1.5, 1.12 + (i % 3) * .05, z * 1.5, '#888888' if i % 2 else '#5a3a20', 'steel')
    m.rod((0, .7, -.18), (0, 0, -.6), .01, '#888888', 'steel', 4)


@model
def sandbags(m):
    for r in range(4):
        for i in range(5 - (r % 2)):
            x = (i - 2 + (r % 2) * .5) * .55; m.box(.58, .2, .35, x, .1 + r * .18, (x * x) * .12, mix('#8a7c5c', '#6a6048', random.random()), 'cloth', b=.08, seg=2, ry=-x * 14)


@model
def sleeping(m):  # someone asleep under a blanket, head toward -z
    m.grid(12, 20, lambda u, v: ((u - .5) * .95, (.2 + .06 * math.exp(-((v - .15) * 5) ** 2) + .08 * math.exp(-((v - .9) * 12) ** 2)) * max(0, 1 - ((u - .5) * 2.3) ** 2) ** .7 * min(1, v * 10 + .3, (1 - v) * 8) + .012 * math.sin(u * 20 + v * 13), v * 1.5 - .5), '#ffffff', 'cloth', two=True)
    m.grid(10, 2, lambda u, v: ((u - .5) * .9, .215 * max(0, 1 - ((u - .5) * 2.3) ** 2) ** .7 + .015, -.52 + v * .14), '#f0f0ec', 'cloth', two=True)
    m.ball(.1, 0, .11, -.68, '#c89a80', 'skin', s=(.85, 1.05, 1.1)); m.ball(.105, 0, .09, -.73, '#3a2a20', 'hide', s=(.9, 1, 1))


# ------------------------------------------------------------------ the saucer
@model(ao=2, ground=False)
def hull(m):  # inside of the flying saucer, radius 6.4
    prof = [(6.4, 0), (6.4, 1.6), (6.1, 2.6), (5.2, 3.5), (3.6, 4.2), (1.6, 4.5)]
    N = 48
    def ringp(r, y, k=0): return [(math.cos(a) * r, y, math.sin(a) * r) for a in [2 * math.pi * i / N for i in range(N + 1)]]
    m.grid(N, len(prof) - 1, lambda u, v: (lambda r, y: (math.cos(u * 6.2832) * r, y, math.sin(u * 6.2832) * r))(*prof[round(v * (len(prof) - 1))]), '#b8b8cc', 'gloss', two=True, smooth=50)
    for i in range(16):
        a = 2 * math.pi * i / 16
        m.tube([(math.cos(a) * (r - .08), y - (.05 if y > 2 else 0), math.sin(a) * (r - .08)) for r, y in prof], .09, '#8a8aa4', 'steel', 6)
        with m.at(ry=-math.degrees(a + math.pi / 16) + 90):
            m.box(1.6, .9, .08, 0, 1.0, 6.33, '#9a9ab4', 'gloss', b=.03)
            if i % 2: m.box(1.2, .05, .1, 0, 1.75, 6.3, '#a060ff', 'glow')
            else:
                for k in range(5): m.ball(.03, -.4 + k * .2, 1.1, 6.28, random.choice(['#c080ff', '#60ff90', '#ffd060']), 'glow', n=6)
    for r, y in ((6.3, .25), (5.15, 3.42), (3.55, 4.12)): m.torus(r, .04, 0, y, 0, '#b080ff', 'glow', n=64, m=4)
    m.cyl(1.6, .1, 0, 4.5, 0, '#e0d0ff', 'glow', n=32); m.torus(1.65, .1, 0, 4.45, 0, '#8a8aa4', 'steel', n=32)


@model(ao=0, ground=False)
def hullfloor(m):
    m.cyl(6.4, .1, 0, -.05, 0, '#4a4a5e', 'gloss', n=48)
    for r in (1.6, 3.2, 4.8): m.torus(r, .02, 0, 0, 0, '#8060e0', 'glow', n=64, m=3)
    for i in range(16):
        with m.at(ry=22.5 * i): m.box(.03, .01, 4.6, 0, .003, 4.0, '#2a2a38', 'gloss')


@model(ground=False)
def porthole(m):
    m.torus(1.15, .14, 0, 0, 0, '#9a9ab0', 'steel', rx=90, n=40, m=8); m.torus(1.0, .03, 0, 0, .05, '#c0a0ff', 'glow', rx=90, n=40, m=4)
    for i in range(12):
        with m.at(rz=30 * i): m.ball(.04, 1.15, 0, .13, '#dddddd', 'chrome', n=6)


@model
def airlock(m):
    m.extrude(arch_pts(3.0, 3.2, 12), .4, 0, 0, 0, '#7a7a94', 'steel', b=.05); m.extrude(arch_pts(2.4, 2.9, 12), .44, 0, 0, 0, '#a0a0b8', 'gloss', b=.03)
    m.box(.03, 2.8, .46, 0, 1.4, 0, '#30303a')
    for s in (-.4, .4): m.torus(.15, .04, s, 1.7, .23, '#555566', 'steel', rx=90, n=16); m.cyl(.13, .04, s, 1.7, .23, '#ffd020', 'glow', rx=90, n=16)
    m.cyl(.24, .05, .85, 1.2, .23, '#222233', 'gloss', rx=90, n=20)
    for r in (.08, .15, .21): m.torus(r, .012, .85, 1.2, .26, '#c0a0ff', 'glow', rx=90, n=20, m=3)


@model
def canister(m):
    m.lathe([(0, 0), (.5, 0), (.55, .1), (.55, 1.6), (.4, 1.9), (0, 2.0)], col='#8a8aa0', kind='steel', n=20, smooth=50)
    for y in (.5, 1.0, 1.4): m.torus(.56, .025, 0, y, 0, '#60ff90', 'glow', n=24, m=4)


# ------------------------------------------------------------------ outdoors
@model(ao=2)
def garage(m):  # back-alley garage, front at z=0
    m.box(6, 3, 6, 0, 1.5, -3, '#a8a090', 'siding', cut=2)
    m.box(6.6, .15, 6.8, 0, 3.35, -3, '#4a4440', 'roof', rx=6); m.extrude([(-6, 2.95), (0, 2.95), (0, 3.0), (-6, 3.6)], 6, 0, 0, 0, '#a8a090', 'siding', axis='x')
    m.box(3.2, 2.5, .1, -.8, 1.25, .02, '#e8e4dc', 'paint')
    for i in range(5): m.box(3.0, .42, .1, -.8, .25 + i * .48, .05, '#8a8478', 'siding')
    for i in range(4): m.box(.55, .3, .12, -1.9 + i * .73, 2.17, .06, '#20262c', 'window')
    m.box(.9, 2.0, .1, 2.0, 1.0, .03, '#5a3a2a', 'wood'); m.ball(.08, 2.0, 2.3, .12, '#ffe0a0', 'shade', n=6)


@model(ao=2)
def backhouse(m):  # rear of a two-storey brick house, front at z=0
    m.box(10, 7, 8, 0, 3.5, -4, '#8a5040', 'brick', cut=3); m.box(10.3, .3, 8.3, 0, 7.1, -4, '#6a645c', 'stone')
    for x in (-3.3, 0, 3.3): window(m, x, 4.2, 0, 1.1, 1.6, '#b8b0a0', ornate=False)
    for x in (-3.3, 3.3): window(m, x, 1.2, 0, 1.1, 1.5, '#b8b0a0', ornate=False)
    m.box(1.0, 2.1, .1, 0, 1.35, .03, '#3a4a3a', 'paint'); m.box(1.8, .3, 1.0, 0, .15, .5, '#8a8680', 'stone'); m.box(1.8, .1, 1.1, 0, 2.7, .55, '#4a4440', 'roof', rx=10)
    m.rod((4.8, 0, .1), (4.8, 7, .1), .06, '#555555', 'iron'); m.box(.4, .5, .2, 1.6, 1.6, .1, '#777777', 'steel'); m.box(1, 1.5, 1, -3, 7.8, -3, '#8a5040', 'brick')


@model(ao=3)
def depot(m):  # railway station, 30 m along x, front at z=0
    m.box(30, 5, 9, 0, 2.5, -4.5, '#8a4a3a', 'brick', cut=4); m.box(30.2, .8, 9.2, 0, .4, -4.5, '#8a847a', 'stone')
    m.box(33, 2.6, 14, 0, 6.4, -3.5, '#4a4c52', 'roof', taper=(.85, .15))
    m.box(32, .3, 13, 0, 5.05, -3.5, '#e0d8c8', 'paint')
    for i in range(9):
        x = -12.8 + i * 3.2
        if i in (2, 6): m.box(1.5, 2.6, .15, x, 1.3, .05, '#2e4a3a', 'paint'); m.box(1.1, .9, .17, x, 1.9, .05, '#ffc880', 'lit')
        elif i != 4: window(m, x, 1.1, 0, 1.4, 2.2, '#d8d0c0', lit=i % 2 == 0, arched=True, ornate=False)
    for x in (-9, 9): m.box(1.2, 3, 1.2, x, 7.5, -5, '#8a4a3a', 'brick')
    m.mark('sign', 0, 3.0, .08)


@model(ao=1)
def canopy(m):  # 6 m bay of platform canopy; post at origin, roof spans x -3.5..1
    g = '#2e4a3a'
    m.cyl(.12, 3.6, 0, 1.8, 0, g, 'iron', n=10); m.cyl(.2, .5, 0, .25, 0, g, 'iron', n=10)
    m.box(5, .2, .15, -1.2, 3.6, 0, g, 'iron')
    for s in (1, -1): m.rod((0, 2.7, 0), (s * 1.0, 3.55, 0), .05, g, 'iron', 4); m.rod((0, 2.7, 0), (0, 3.55, s * 1.0), .05, g, 'iron', 4)
    m.box(.15, .2, 6, 0, 3.6, 0, g, 'iron'); m.box(5.4, .12, 6.02, -1.2, 3.85, 0, '#5a5048', 'plank', rz=4)
    m.box(.05, .4, 6, 1.5, 3.85, 0, '#e0d8c8', 'paint')
    m.rod((-1, 3.7, 0), (-1, 3.2, 0), .01, IRON, n=3); m.ball(.14, -1, 3.1, 0, '#ffe0a0', 'shade', n=8)


@model(ao=4)
def hangar(m):
    pts = [(math.cos(a) * 20, math.sin(a) * 14, 0) for a in [math.pi * i / 16 for i in range(17)]]
    m.loft([[(x, y, z) for x, y, _ in pts] for z in (-15, 15)], '#8a8e90', 'steel', smooth=40)
    for z in (-10, -5, 0, 5, 10): m.tube([(x * 1.005, y * 1.005, z) for x, y, _ in pts], .15, '#6a6e70', 'iron', 4)
    m.box(24, 9, .3, 0, 4.5, 15.1, '#6a7078', 'iron')
    for i in range(6): m.box(.15, 9, .4, -12 + i * 4.8, 4.5, 15.15, '#555a60', 'iron')
    for i in range(8): m.box(2, 1, .4, -10.5 + i * 3, 7, 15.15, '#20262c', 'window')


@model(ao=4)
def terminal(m):
    m.box(50, 8, 14, 0, 4, -7, '#c8c0b0', 'stone', cut=3); m.box(52, .6, 17, 0, 8.2, -6, '#e0dcd0', 'paint')
    for y in (2, 5.6):
        m.box(46, 2.4, .2, 0, y, .05, '#2a3440', 'window')
        for i in range(24): m.box(.15, 2.5, .3, -23 + i * 2, y, .1, '#d8d8d8', 'steel')
    m.box(5, 16, 5, 18, 8, -8, '#c8c0b0', 'stone'); m.cyl(4.5, 3, 18, 17.5, -8, '#2a3440', 'window', n=8, r2=5.2, smooth=0); m.cyl(5.6, .6, 18, 19.3, -8, '#e0dcd0', 'paint', n=8)
    m.rod((18, 19, -8), (18, 24, -8), .1, '#aa2222', 'paint')


@model(ao=2)
def watertower(m):
    for i in range(4):
        with m.at(ry=90 * i + 45): m.rod((3.5, 0, 0), (2.6, 10, 0), .2, '#4a4038', 'iron'); m.rod((3.3, 2, 0), (0, 8, 2.8), .08, '#4a4038', 'iron', 4)
    m.cyl(3.5, 5, 0, 12.5, 0, '#6a5444', 'plank', n=18); m.cyl(3.8, 2, 0, 16, 0, '#3a3a3c', 'roof', n=18, r2=0)
    for y in (11, 12.5, 14): m.torus(3.52, .05, 0, y, 0, IRON, 'iron', n=18, m=3)
    m.rod((3.4, 11, 0), (6, 9.5, 0), .2, IRON, 'iron')


@model(ao=1)
def signal(m):
    m.rod((0, 0, 0), (0, 7, 0), .1, '#8a8a8a', 'iron'); m.box(1.6, .3, .05, .7, 6.3, .12, '#b02a20', 'paint', rz=20); m.box(.2, .31, .06, 1.1, 6.45, .12, '#eeeeee', 'paint', rz=20)
    m.ball(.12, -.2, 5.9, .15, '#40ff80', 'glow', n=6)


@model(ao=2)
def sleepers(m):  # stack of railway ties
    for r in range(5):
        for i in range(5):
            if r % 2: m.box(.25, .15, 2.5, -.9 + i * .45, .08 + r * .15, 0, '#3e3028', 'plank')
            else: m.box(2.5, .15, .25, 0, .08 + r * .15, -.9 + i * .45, '#4a3a2e', 'plank')


@model(ao=0)
def butte(m):  # eroded canyon temple, about 400 m tall
    rnd = random.Random(3); N = 72; S = []
    ph = [rnd.uniform(0, 6) for _ in range(4)]
    # alternating cliffs and talus slopes
    prof = [(1.7, -60), (1.45, 0), (1.2, 50), (1.02, 95), (1.0, 100), (.97, 170), (.9, 178), (.78, 215), (.7, 240), (.68, 245), (.65, 310), (.6, 316), (.5, 345), (.46, 350), (.44, 395), (.4, 402), (.2, 406), (.02, 407)]
    bands = ['#6a4a44', '#7a5a4a', '#8a6a50', '#8a7a60', '#a85a40', '#b0603e', '#b8704a', '#a8603e', '#b06a44', '#c8a078', '#d8b890', '#c8a888', '#b88a68', '#c8b090', '#dcc8a8', '#c8b898', '#a8a080']
    def col(v, n):
        y = v[1]; i = max([j for j, (_, h) in enumerate(prof) if h <= y + 1] or [0])
        c = rgb(bands[min(i, len(bands) - 1)])
        return c * (.8 + .25 * noise.noise(Vector((v[0] * .03, y * .01, v[2] * .03))) + (.08 if n[1] > .6 else 0))
    for r, y in prof:
        ring_ = []
        for i in range(N):
            a = 2 * math.pi * i / N; ca, sa = math.cos(a), math.sin(a)
            k = 1 + .3 * math.sin(2 * a + ph[0]) + .18 * math.sin(3 * a + ph[1]) + .1 * math.sin(5 * a + ph[2])
            g = noise.noise(Vector((ca * 3 + ph[3], y * .004, sa * 3))) * .16 + noise.noise(Vector((ca * 9, y * .01, sa * 9))) * .07
            ring_.append((ca * 230 * r * (k + g), y + noise.noise(Vector((ca * 2, 0, sa * 2))) * 6 * (y > 300), sa * 170 * r * (k + g)))
        S.append(ring_)
    m.loft(S, '#a86a48', 'matte', smooth=45, colfn=col)


@model(ao=0)
def stands(m):  # one sixteenth of a stadium bowl, facing +z, front edge at origin
    for i in range(24):
        y, z = i * .55, -i * .9; w = 16 + i * .36
        m.box(w, .55, .9, 0, y + .27, z, '#4a4c54', 'stone')
        for k in range(int(w / .9)):
            if random.random() < .1: continue
            x = -w / 2 + .45 + k * .9 + random.uniform(-.1, .1); c = random.choice(['#6a3a3a', '#3a4a6a', '#8a8070', '#3a5a44', '#a08a50', '#55555a', '#c8c0b0', '#7a5a40'])
            m.box(.6, .6, .3, x, y + .85, z, c, 'matte', taper=(.7, .8)); m.box(.2, .22, .2, x, y + 1.26, z, random.choice(['#c89a80', '#8a5a40', '#e0b8a0', '#5a3a28']), 'matte')
    m.box(25, 6, 1, 0, 15, -22, '#3a3c44', 'stone'); m.box(16, 2.5, .4, 0, 1.25, .8, '#2a4a3a', 'paint')


@model(ao=0)
def floodlight(m):
    m.box(10, 5, .6, 0, 0, 0, '#333338', 'iron')
    for i in range(8):
        for j in range(4): m.box(.9, .9, .2, -4.2 + i * 1.2, -1.8 + j * 1.2, .35, '#f0f4ff', 'glow')


@model(ao=1)
def dais(m):  # 10 x 6 x 1 stage
    m.box(10, 1, 6, 0, .5, 0, '#2a3050', 'cloth')
    for i in range(40): m.box(.2, .95, .06, -4.9 + i * .25, .5, 3.02, '#323a60' if i % 2 else '#262c4a', 'cloth')
    m.box(10.1, .06, 6.1, 0, .98, 0, '#8a2a2a', 'cloth'); m.box(3, .5, .8, 0, .25, 3.4, '#8a2a2a', 'cloth')
    m.box(10, 4, .2, 0, 3, -2.9, '#1e2440', 'cloth')
    for s in (1, -1):
        for k in range(3): m.cyl(.25, .5, s * (3.6 + k * .5), 1.25, 2.6, '#6a4a3a', 'ceramic', n=8); m.rock(.4, s * (3.6 + k * .5), 1.8, 2.6, '#3a6a3a', 'leaf', sub=1, seed=k)


@model(ao=1)
def column_cave(m):  # flowstone column
    prof = []
    for k in range(17):
        t = k / 16; r = .5 + 1.6 * (abs(t - .55) * 2) ** 2.2 + .12 * math.sin(t * 40); prof.append((r, t * 13 - .5))
    m.lathe(prof, col='#a88a68', kind='stone', n=14, smooth=60, disp=lambda v: noise.noise(v * 1.2) * .18, colfn=lambda v, n: mix('#6a5040', '#d0b088', .5 + .5 * math.sin(v[1] * 3 + noise.noise(Vector(v)))))


@model(ao=1)
def railing(m):  # 3 m cave walkway rail
    for x in (-1.5, 0, 1.5): m.rod((x, 0, 0), (x, 1, 0), .03, '#3a3a3a', 'iron')
    for y in (.5, 1): m.rod((-1.5, y, 0), (1.5, y, 0), .025, '#3a3a3a', 'iron')


@model(ao=.5)
def footlight(m):
    m.box(.4, .25, .3, 0, .12, 0, '#2a2a2a', 'iron'); m.box(.3, .02, .2, 0, .26, 0, '#ffc080', 'glow')
