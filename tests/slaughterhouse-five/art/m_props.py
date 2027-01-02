"""Furniture, instruments and story props modelled in Blender."""
import math, random
from mathutils import Vector, noise
from kit import *

WOOD, DWOOD, IRON, BRASS = '#7a5636', '#4a3020', '#2a2a2c', '#c09a48'


@model
def typewriter(m):
    k = '#1e2022'
    m.box(.42, .08, .38, 0, .04, 0, k, 'gloss', b=.02)
    m.box(.38, .14, .18, 0, .14, -.08, k, 'gloss', b=.03)
    m.cyl(.035, .5, 0, .24, -.1, '#111111', 'rubber', rz=90); m.box(.5, .03, .08, 0, .21, -.1, k, 'iron')
    for s in (1, -1): m.cyl(.03, .04, s * .27, .24, -.1, '#333333', 'rubber', rz=90)
    m.box(.22, .26, .004, 0, .36, -.14, '#ece6d6', 'matte', rx=-12)
    m.rod((-.25, .26, -.08), (-.32, .28, .02), .006, '#cccccc', 'chrome')
    for r in range(4):
        for i in range(10):
            x = -.15 + i * .033 + r * .006; y = .1 + r * .025; z = .15 - r * .035
            m.cyl(.012, .01, x, y, z, '#d8d4c8', 'ceramic', n=8); m.rod((x, .07, z), (x, y, z), .003, '#888888', 'steel', 3)
    m.box(.16, .012, .02, 0, .09, .185, '#111111', 'gloss')


@model
def telephone(m):
    k = '#161616'
    m.box(.2, .1, .22, 0, .05, 0, k, 'gloss', b=.02, taper=(.7, .75))
    m.cyl(.05, .01, 0, .085, .07, '#dddddd', 'chrome', rx=50, n=14)
    m.tube([(-.11, .13, -.02), (-.06, .16, -.02), (.06, .16, -.02), (.11, .13, -.02)], .016, k, 'gloss')
    for s in (1, -1): m.cyl(.035, .04, s * .11, .125, -.02, k, 'gloss')


@model
def princess(m):
    m.ball(.1, 0, .04, 0, '#e8a8b8', 'gloss', s=(.7, .45, 1.2)); m.tube([(0, .08, -.1), (0, .11, 0), (0, .08, .1)], .02, '#e8a8b8', 'gloss')
    m.cyl(.03, .01, 0, .085, .06, '#fff0c0', 'glow')


@model
def optometer(m):  # the jade green mechanical owl
    j = '#3e8a6a'
    m.rod((0, 0, -.3), (0, .5, -.3), .02, '#cccccc', 'chrome'); m.rod((0, .5, -.3), (0, .5, 0), .02, '#cccccc', 'chrome'); m.rod((0, .5, 0), (0, .15, 0), .015, '#cccccc', 'chrome')
    m.box(.16, .1, .1, 0, .12, 0, j, 'gloss', b=.03)
    for s in (1, -1):
        with m.at(s * .11, 0, 0):
            m.cyl(.1, .08, 0, 0, 0, j, 'gloss', rx=90, n=20, b=.015)
            m.cyl(.03, .1, -s * .04, 0, 0, '#101418', 'glass', rx=90); m.torus(.032, .006, -s * .04, 0, .05, '#cccccc', 'chrome', rx=90, n=12, m=4)
            for i in range(6):
                a = i * 1.05; m.cyl(.012, .1, math.cos(a) * .07, math.sin(a) * .07, 0, '#cccccc', 'chrome', rx=90, n=6)
            m.cyl(.02, .14, s * .03, -.06, 0, '#222222', 'rubber', rx=90, n=8)
    m.rod((-.06, -.15, -.06), (.06, -.15, -.06), .01, '#cccccc', 'chrome')


@model
def examchair(m):
    c = '#6a2a24'
    m.lathe([(.35, 0), (.3, .08), (.12, .15), (.1, .45)], col='#cccccc', kind='chrome')
    m.box(.6, .15, .6, 0, .52, 0, c, 'leather', b=.05, seg=2); m.box(.55, .8, .14, 0, .95, -.32, c, 'leather', b=.05, seg=2, rx=-10)
    m.box(.3, .2, .1, 0, 1.45, -.42, c, 'leather', b=.04)
    for s in (1, -1): m.box(.08, .06, .5, s * .34, .75, 0, '#222222', 'leather', b=.02); m.rod((s * .34, .5, 0), (s * .34, .75, 0), .02, '#cccccc', 'chrome')
    m.box(.4, .04, .25, 0, .15, .55, '#cccccc', 'chrome')


@model
def organ(m):  # field organ
    k = '#1a1a1a'
    m.box(.8, .25, .4, 0, .75, 0, k, 'paint', b=.02)
    m.box(.7, .03, .14, 0, .86, .14, '#e8e4d8', 'ceramic')
    for i in range(22):
        if i % 7 not in (2, 6): m.box(.016, .02, .08, -.33 + i * .031, .885, .11, '#111111', 'gloss')
    m.box(.8, .2, .15, 0, .97, -.1, k, 'paint', b=.02)
    for s in (-.1, .1): m.cyl(.015, .05, s, .98, -.01, '#e8e4d8', 'ceramic', rx=90)
    for sx in (1, -1):
        for sz in (1, -1): m.rod((sx * .35, 0, sz * .18), (sx * .35, .65, sz * .15), .015, k, 'wood')
        m.box(.2, .03, .25, sx * .15, .1, .05, '#5a2a2a', 'cloth', rx=15)


@model
def altar(m):
    o = '#5a5a3a'
    for sx in (1, -1):
        for sz in (1, -1): m.rod((sx * .3, 0, sz * .18), (sx * .3, .9, sz * .18), .012, '#aaaaaa', 'steel')
    m.box(.7, .1, .45, 0, .95, 0, o, 'paint', b=.01); m.box(.64, .02, .4, 0, 1.005, 0, '#8a1020', 'cloth')
    m.box(.7, .45, .06, 0, 1.22, -.24, o, 'paint', rx=-8); m.box(.64, .4, .02, 0, 1.22, -.205, '#8a1020', 'cloth', rx=-8)
    m.box(.03, .3, .02, 0, 1.2, -.1, '#c8c8d0', 'steel'); m.box(.16, .03, .02, 0, 1.26, -.1, '#c8c8d0', 'steel')
    m.box(.2, .04, .15, .18, 1.03, .08, '#1a1a1a', 'leather')


@model
def potbelly(m):
    m.lathe([(0, .2), (.25, .2), (.3, .3), (.38, .55), (.36, .75), (.26, .95), (.28, 1.0), (.2, 1.1), (.1, 1.15), (0, 1.15)], col=IRON, kind='iron', n=16, smooth=60)
    m.cyl(.08, 2.4, 0, 2.3, 0, IRON, 'iron'); m.box(.22, .16, .05, 0, .6, .37, '#ff7a20', 'glow')
    for i in range(3):
        with m.at(ry=120 * i): m.rod((0, .25, .2), (0, 0, .32), .03, IRON, 'iron')
    m.mark('fire', 0, .6, .45)


@model
def range_stove(m):
    m.box(1.6, .8, .8, 0, .5, 0, IRON, 'iron', b=.03); m.box(1.7, .06, .9, 0, .92, 0, '#333333', 'iron')
    m.box(.5, .35, .04, -.4, .55, .41, '#ff5010', 'glow'); m.box(.5, .4, .04, .4, .5, .41, '#3a3a3a', 'iron')
    for sx in (1, -1):
        for sz in (1, -1): m.box(.08, .12, .08, sx * .7, .06, sz * .3, IRON, 'iron')
    m.cyl(.1, 2.5, .5, 2.2, -.3, IRON, 'iron')
    m.lathe([(0, 0), (.2, 0), (.3, .1), (.32, .25), (.3, .35), (.28, .35), (.28, .3), (0, .3)], -.35, .95, 0, '#1a1a1a', 'iron')
    m.cyl(.28, .01, -.35, 1.26, 0, '#c89a30', 'gloss', n=16)
    for x, z in ((.2, .2), (.55, .15), (.15, -.2)): teapot(m, x, .95, z, '#8a8a90', 'steel', 1.2)
    m.mark('fire', -.4, .55, .6)


def teapot(m, x=0, y=0, z=0, c='#e8e4dc', k='ceramic', s=1):
    with m.at(x, y, z, s=s):
        m.lathe([(0, 0), (.06, 0), (.1, .05), (.1, .09), (.06, .14), (.05, .15)], col=c, kind=k, n=14, smooth=70)
        m.lathe([(.055, .145), (.04, .17), (.012, .18), (.015, .2), (0, .205)], col=c, kind=k, n=12)
        m.tube([(.08, .06, 0), (.13, .09, 0), (.16, .15, 0)], [.025, .016, .01], c, k, 6)
        m.tube([(-.08, .12, 0), (-.14, .12, 0), (-.14, .06, 0), (-.09, .04, 0)], .01, c, k, 5)


@model(ao=.1)
def teapot1(m): teapot(m, s=1.3); m.torus(.131, .006, 0, .1, 0, '#3a5a9a', 'ceramic', n=16, m=4)


@model
def kitchentable(m):
    m.box(1.2, .05, .8, 0, .76, 0, '#f0f0ec', 'ceramic', b=.02); m.box(1.22, .03, .82, 0, .74, 0, '#222222', 'gloss')
    for sx in (1, -1):
        for sz in (1, -1): m.rod((sx * .52, 0, sz * .32), (sx * .52, .74, sz * .32), .025, '#e8e8e4', 'paint')


@model
def longtable(m):
    m.box(1.0, .06, 4, 0, .78, 0, WOOD, 'plank', b=.01)
    for z in (-1.6, 1.6):
        for s in (1, -1): m.box(.08, .78, .08, s * .4, .39, z, WOOD, 'plank')
        m.box(.8, .06, .06, 0, .3, z, WOOD, 'plank')
    for s in (1, -1):
        m.box(.3, .05, 3.8, s * .8, .45, 0, WOOD, 'plank')
        for z in (-1.6, 1.6): m.box(.25, .45, .05, s * .8, .22, z, WOOD, 'plank')


@model(ao=.2)
def feast(m):  # dressing for a long table
    for i in range(6):
        z = -1.6 + i * .64
        for s in (1, -1):
            m.lathe([(0, 0), (.06, 0), (.09, .07), (.085, .07), (0, .01)], s * .33, 0, z, '#a0a0a0', 'steel', n=10)
            m.cyl(.035, .14, s * .2, .07, z + .15, '#b0b0b0', 'steel', n=8); m.cyl(.032, .005, s * .2, .142, z + .15, '#f4f0e4', 'matte', n=8)
            m.box(.1, .015, .05, s * .38, .008, z - .17, '#4a2a1a', 'gloss')
        if i % 2 == 0:
            m.cyl(.015, .18, 0, .09, z, '#e8e0c8', 'wax', n=6); m.ball(.015, 0, .21, z, '#ffb040', 'glow', s=(1, 1.8, 1), n=6)
            m.ball(.12, .05, .06, z + .3, '#c89a60', 'matte', s=(1.3, .6, .8), n=8)
        else:
            m.cyl(.05, .1, -.05, .05, z, '#e07a10', 'gloss', n=8); m.cyl(.14, .015, .05, .01, z + .25, '#cccccc', 'steel', n=12); m.cyl(.1, .03, .05, .03, z + .25, '#7a3a2a', 'matte', n=8)


@model(ao=.1)
def candle(m):
    m.cyl(.05, .015, 0, .008, 0, BRASS, 'brass'); m.cyl(.018, .2, 0, .11, 0, '#e8e0c8', 'wax', n=8); m.ball(.016, 0, .24, 0, '#ffb040', 'glow', s=(1, 1.8, 1), n=6)


@model
def throne(m):
    g = '#c8a040'
    m.box(.7, .1, .6, 0, .48, 0, g, 'gold', b=.02); m.box(.6, .1, .5, 0, .57, .02, '#8a1a2a', 'cloth', b=.04)
    m.extrude([(-.35, 0), (.35, 0), (.35, 1.1), (.15, 1.3), (0, 1.5), (-.15, 1.3), (-.35, 1.1)], .08, 0, .5, -.28, g, 'gold')
    m.box(.5, .8, .04, 0, 1.1, -.23, '#8a1a2a', 'cloth')
    for s in (1, -1):
        for z in (-.25, .25): m.box(.08, .48, .08, s * .3, .24, z, g, 'gold')
        m.box(.08, .06, .55, s * .33, .8, 0, g, 'gold'); m.box(.06, .3, .06, s * .33, .65, .24, g, 'gold'); m.ball(.06, s * .35, 1.65, -.28, g, 'gold')


@model
def bigclock(m):
    m.cyl(1.1, .15, 0, 0, 0, '#c8a040', 'gold', rx=90, n=32); m.cyl(.98, .17, 0, 0, 0, '#ece4cc', 'paint', rx=90, n=32)
    for i in range(12):
        with m.at(0, 0, .09, rz=i * 30): m.box(.06, .18 if i % 3 == 0 else .1, .02, 0, .82, 0, '#1a1a1a')
    m.box(.05, .8, .02, 0, .38, .1, '#1a1a1a'); m.box(.08, .55, .02, .02, .26, .11, '#1a1a1a')


@model
def stagearch(m):
    p = '#e87aa0'
    for x in (-4, -1.4, 1.4, 4):
        m.box(.5, 3.2, .4, x, 1.6, 0, p, 'paint', b=.03); m.box(.7, .3, .6, x, .15, 0, '#c8a040', 'gold'); m.box(.7, .2, .6, x, 3.2, 0, '#c8a040', 'gold')
    for x in (-2.7, 0, 2.7):
        m.torus(1.3, .2, x, 3.2, 0, p, 'paint', rx=90, arc=180, n=14)
    m.box(9, .5, .4, 0, 4.8, 0, p, 'paint')


@model(ao=.5)
def curtain(m):
    m.grid(24, 6, lambda u, v: ((u - .5) * 2.2 * (1 - .25 * math.sin(v * 3.1)), 4.2 - v * 4.2, math.sin(u * 40) * .08), '#3a8ad8', 'cloth', two=True)


@model(ao=.1)
def boots(m):
    for s, a in ((1, 10), (-1, -15)):
        with m.at(s * .1, 0, 0, ry=a):
            m.box(.1, .08, .27, 0, .04, .05, '#c8ccd4', 'chrome', b=.03, seg=2); m.cyl(.055, .3, 0, .2, -.02, '#c8ccd4', 'chrome', r2=.065)


@model
def nest(m): m.rock(.6, 0, .1, 0, '#3a8ad8', 'cloth', s=(1, .3, 1.5), amp=.3, smooth=80)


@model
def coathpile(m):
    m.rock(1.3, 0, .2, 0, '#4a4a44', 'cloth', s=(1, .6, 1), amp=.2, smooth=80)
    for i in range(14):
        a = random.uniform(0, 6.28); d = random.uniform(.2, 1.2)
        m.rock(.4, math.cos(a) * d, max(.1, .9 - d * .6), math.sin(a) * d, random.choice(['#5a5444', '#4a4e50', '#6a5e48', '#3a3a38']), 'cloth', s=(1.3, .3, 1), sub=1, seed=i, ry=i * 40, smooth=80)


@model
def fridge(m):
    c = '#a8d8c0'
    m.box(.8, 1.7, .7, 0, .9, 0, c, 'gloss', b=.12, seg=3); m.box(.7, .1, .6, 0, .05, 0, '#333333')
    m.box(.81, .015, .71, 0, 1.3, 0, '#6a8a7a'); m.box(.04, .3, .05, .3, 1.1, .37, '#dddddd', 'chrome', b=.01)
    m.box(.3, .06, .02, -.1, 1.55, .355, '#dddddd', 'chrome')
    for x in (-.12, .1): m.torus(.07, .008, x, .75, .355, '#333333', 'paint', rx=90, n=12, m=4); m.ball(.03, x, .98, .355, '#c08060', 'paint', n=6); m.box(.05, .12, .01, x, .89, .355, '#a03a3a' if x < 0 else '#3a5a9a')


@model
def cooker(m):
    c = '#a8d8c0'
    m.box(.8, .9, .65, 0, .45, 0, c, 'gloss', b=.04); m.box(.8, .25, .1, 0, 1.02, -.28, c, 'gloss', b=.03)
    m.box(.55, .4, .02, 0, .42, .33, '#222222', 'glass'); m.box(.5, .03, .04, 0, .68, .36, '#dddddd', 'chrome')
    for sx in (1, -1):
        for sz in (1, -1): m.cyl(.09, .02, sx * .18, .91, sz * .13 + .03, '#222222', 'iron')
    m.cyl(.05, .02, 0, 1.03, -.22, '#eeeeee', 'ceramic', rx=90)


@model
def pooltable(m):
    m.box(1.3, .2, 2.2, 0, .7, 0, DWOOD, 'wood', b=.03); m.box(1.1, .02, 2.0, 0, .805, 0, '#2a6a3a', 'cloth')
    for s in (1, -1):
        m.box(.1, .06, 2.2, s * .6, .82, 0, DWOOD, 'wood'); m.box(1.3, .06, .1, 0, .82, s * 1.05, DWOOD, 'wood')
        for z in (-.9, .9): m.box(.14, .6, .14, s * .5, .3, z, DWOOD, 'wood', taper=(1.3, 1.3))
    for i in range(8): m.ball(.03, random.uniform(-.4, .4), .845, random.uniform(-.8, .8), random.choice(['#c02020', '#e0c020', '#2040a0', '#f0f0f0', '#111111']), 'gloss', n=8)


@model
def bathtub(m):
    c = '#a8d8c0'
    m.box(.8, .55, 1.6, 0, .3, 0, c, 'ceramic', b=.12, seg=3); m.box(.6, .02, 1.4, 0, .575, 0, '#7ab0a0', 'gloss')
    m.box(.4, .4, .5, 1.0, .2, -.4, c, 'ceramic', b=.1, seg=2); m.box(.45, .4, .2, 1.0, .6, -.7, c, 'ceramic', b=.04)
    m.box(.5, .15, .4, 1.8, .85, -.55, c, 'ceramic', b=.05); m.cyl(.08, .8, 1.8, .4, -.6, c, 'ceramic')


@model
def hifi(m):
    m.box(1.4, .6, .45, 0, .5, 0, '#7a4a2a', 'wood', b=.02); m.box(1.2, .4, .02, 0, .5, .23, '#a89878', 'cloth')
    for sx in (1, -1):
        for sz in (1, -1): m.cyl(.015, .2, sx * .6, .1, sz * .15, DWOOD, 'wood', r2=.03)


@model
def lectern(m):
    m.box(.6, .05, .5, 0, .025, 0, DWOOD, 'wood'); m.box(.4, 1.0, .3, 0, .55, 0, WOOD, 'wood', b=.02)
    m.box(.7, .05, .5, 0, 1.12, 0, DWOOD, 'wood', rx=-15); m.rod((.1, 1.15, .15), (.1, 1.45, 0), .008, '#333333', 'iron'); m.ball(.03, .1, 1.46, -.02, '#888888', 'chrome')


@model
def furnace(m):
    m.box(.8, 1.4, .9, 0, .7, 0, '#6a6e70', 'iron', b=.03); m.cyl(.2, .4, 0, .4, .6, '#8a2a20', 'paint', rx=90)
    m.box(.5, 1.2, .4, 0, 2.0, 0, '#9a9a9a', 'steel'); m.cyl(.1, 1.4, .3, 1.9, -.3, '#555555', 'iron')


@model
def radiator(m):
    for i in range(12): m.box(.05, .6, .18, -.44 + i * .08, .4, 0, '#b8b4a8', 'paint', b=.015)
    m.rod((-.5, .2, 0), (.5, .2, 0), .03, '#b8b4a8', 'paint'); m.rod((-.5, .62, 0), (.5, .62, 0), .03, '#b8b4a8', 'paint')


@model
def fireplace(m):
    for s in (1, -1): m.box(.5, 1.3, .6, s * .85, .65, 0, '#8a7a6a', 'stone', b=.03)
    m.box(2.4, .4, .65, 0, 1.5, 0, '#8a7a6a', 'stone', b=.03); m.box(2.6, .1, .8, 0, 1.75, .05, DWOOD, 'wood', b=.02)
    m.box(1.3, 1.3, .1, 0, .65, -.25, '#151210', 'stone'); m.box(2.6, .08, 1.1, 0, .04, .2, '#6a6058', 'stone')
    for i in range(3): m.rod((-.4, .15 + i * .05, -.05 + i * .08), (.4, .2, .1 - i * .08), .07, '#3a2414', 'bark')
    m.box(.8, .06, .3, 0, .12, 0, '#ff5010', 'glow'); m.mark('fire', 0, .35, 0)


@model
def ironstair(m):
    for i in range(14): m.box(1.4, .04, .3, 0, .25 * (i + 1), -i * .3, IRON, 'iron')
    for s in (1, -1):
        m.rod((s * .7, .1, .1), (s * .7, 3.5, -4.0), .05, IRON, 'iron', 4); m.rod((s * .7, 1.2, 0), (s * .7, 4.5, -4.0), .025, IRON, 'iron')
        for i in range(0, 14, 4): m.rod((s * .7, .25 * (i + 1), -i * .3), (s * .7, 1.2 + .25 * i, -i * .3), .02, IRON, 'iron')


@model(ground=False, ao=0)
def hooks(m):
    m.box(.06, .08, 8, 0, 0, 0, IRON, 'iron')
    for i in range(10):
        z = -3.6 + i * .8; m.tube([(0, 0, z), (0, -.5, z), (0, -.6, z + .06), (0, -.58, z + .14), (0, -.5, z + .16)], .012, '#4a4a4a', 'iron', 4)


@model(ground=False)
def carcass(m):  # abstract hanging side, kept indistinct
    S = [[(math.cos(a) * w, y, math.sin(a) * d) for a in [k * .628 for k in range(10)]] for y, w, d in ((-2.2, .05, .1), (-2.0, .14, .3), (-1.5, .16, .36), (-1.0, .12, .26), (-.7, .07, .1), (-.55, .03, .03))]
    m.loft(S, '#6a4a44', 'hide')


@model
def jars(m):
    m.box(2.4, .06, .9, 0, .9, 0, '#8a8a8a', 'steel')
    for sx in (1, -1):
        for sz in (1, -1): m.box(.06, .9, .06, sx * 1.1, .45, sz * .38, IRON, 'iron')
    for i in range(18):
        x, z = -1 + (i % 9) * .16, -.2 + (i // 9) * .2
        m.cyl(.055, .16, x, 1.01, z, '#8a5010', 'gloss', n=8); m.cyl(.05, .03, x, 1.105, z, '#c8c8c8', 'steel', n=8); m.cyl(.057, .07, x, 1.0, z, '#e0d8c0', 'matte', n=8)
    m.box(.5, .35, .4, .85, 1.1, 0, '#a8845a', 'matte')


@model
def soupcan(m):
    m.lathe([(0, 0), (.22, 0), (.22, .6), (.15, .7), (.15, .78), (0, .78)], col='#9a9a98', kind='steel', n=14)
    for s in (1, -1): m.torus(.05, .01, s * .23, .5, 0, '#888888', 'steel', rx=90, n=8, m=4)


@model(ao=.1)
def bread(m):
    for i in range(6): m.box(.3, .12, .15, (i % 3) * .17 - .17, .06 + (i // 3) * .12, 0, '#3a2416', 'matte', b=.04, seg=2, ry=90 if i < 3 else 80)


@model
def mic(m):
    m.cyl(.08, .02, 0, .01, 0, '#333333', 'iron'); m.rod((0, 0, 0), (0, .25, 0), .01, '#cccccc', 'chrome')
    m.box(.08, .13, .06, 0, .32, 0, '#bbbbbb', 'chrome', b=.025, seg=2)


@model
def oaktable(m):
    m.cyl(1.4, .06, 0, .76, 0, '#b08a50', 'wood', n=28, b=.01); m.cyl(.2, .75, 0, .37, 0, '#8a6a40', 'wood'); m.cyl(.6, .06, 0, .03, 0, '#8a6a40', 'wood')


@model(ao=.1)
def book(m):
    m.box(.16, .04, .23, 0, .02, 0, '#7a2a20', 'leather', b=.005); m.box(.15, .03, .22, .008, .02, 0, '#e8e0c8')


@model(ao=.1)
def paperbacks(m):
    for i in range(9): m.box(.12, .025, .18, (i % 3) * .14 + random.uniform(-.02, .02), .013 + (i // 3) * .026, random.uniform(-.03, .03), random.choice(['#c84a2a', '#2a8aa0', '#e0b030', '#6a3a8a', '#3a8a4a']), 'gloss', ry=random.uniform(-20, 20))


@model
def steamer(m):
    m.box(.9, .5, .5, 0, .25, 0, '#3a4a3a', 'leather', b=.02)
    for x in (-.3, .3): m.box(.06, .52, .52, x, .25, 0, '#6a4a2a', 'wood')
    m.box(.08, .1, .02, 0, .38, .26, BRASS, 'brass')


@model
def wallpaper(m):  # crayon outline on the back of wallpaper
    m.box(3.0, .005, .6, 0, .003, 0, '#e8e0cc', 'matte')
    for i, c in enumerate(('#2a5ac8', '#c82a2a', '#e0b020', '#2a9a4a', '#7a3aa0')):
        end = 1.4 if i != 2 else .3
        pts = [(x, .01, -.2 + i * .1 + math.sin(x * 3 + i * 2) * .12) for x in [lerp(-1.4, end, k / 20) for k in range(21)]]
        m.tube(pts, .008, c, 'matte', 4)
    for i in range(10): m.rod((.5 + i * .03, .012, -.28), (.65 + i * .03, .012, .28), .007, '#e87a1a', 'matte', 3); m.rod((.65 + i * .03, .012, -.28), (.5 + i * .03, .012, .28), .007, '#e87a1a', 'matte', 3)
    m.cyl(.06, .6, 1.55, .06, 0, '#e8e0cc', 'matte', rx=90)


@model
def tubes(m):  # pneumatic tube station
    m.box(1.6, 1.0, .3, 0, 1.3, 0, DWOOD, 'wood', b=.02)
    for i in range(6):
        x = -.6 + i * .24; m.cyl(.05, 2.5, x, 3.0, 0, BRASS, 'brass', n=10); m.cyl(.07, .15, x, 1.5, .17, BRASS, 'brass', rx=90, n=10)
    m.box(1.6, .1, .5, 0, .8, .2, DWOOD, 'wood')


@model
def tombstone(m):
    pts = [(-.4, 0), (.4, 0)] + [(math.cos(a) * .4, .8 + math.sin(a) * .4) for a in [math.pi * i / 12 for i in range(13)]]
    m.extrude(pts, .15, 0, 0, 0, '#9a9890', 'stone', b=.02); m.box(1.0, .15, .35, 0, .07, 0, '#8a8880', 'stone', b=.02)
    m.mark('face', 0, .62, .08)


@model
def saltpillar(m):
    S = [[(math.cos(a) * r * (1 + .15 * noise.noise(Vector((a, y * 3, 0)))), y, math.sin(a) * r * .8) for a in [k * .5236 for k in range(12)]] for y, r in ((0, .4), (.4, .3), (.9, .26), (1.3, .28), (1.45, .14), (1.55, .16), (1.7, .14), (1.78, .02))]
    m.loft(S, '#e4e0d8', 'stone', smooth=40)


@model(ao=.1)
def eiffel(m):
    g = '#d8b040'
    for sx in (1, -1):
        for sz in (1, -1): m.tube([(sx * .1, 0, sz * .1), (sx * .05, .1, sz * .05), (sx * .015, .25, sz * .015), (0, .4, 0)], [.015, .012, .01, .005], g, 'gold', 4)
    m.box(.14, .015, .14, 0, .1, 0, g, 'gold'); m.box(.07, .012, .07, 0, .2, 0, g, 'gold'); m.cyl(.03, .02, 0, .14, .05, '#ffffff', 'ceramic', rx=90)


@model(ao=.05)
def saber(m):
    m.tube([(0, 0, 0), (0, .4, .02), (0, .85, .07)], [(.004, .018), (.004, .016), (.002, .004)], '#d0d4d8', 'chrome', 4)
    m.cyl(.016, .14, 0, -.08, 0, '#222222', 'leather'); m.box(.02, .02, .14, 0, 0, 0, BRASS, 'brass'); m.torus(.07, .008, 0, -.07, .02, BRASS, 'brass', rz=90, arc=180, n=8, m=4)


@model(ao=.1)
def guitar(m):
    p = '#f0a0c0'
    m.ball(.17, 0, .2, 0, p, 'gloss', s=(1, 1.1, .25)); m.ball(.13, 0, .4, 0, p, 'gloss', s=(1, 1, .3))
    m.box(.05, .55, .03, 0, .72, 0, '#c8a070', 'wood'); m.box(.08, .16, .03, 0, 1.05, 0, p, 'gloss'); m.box(.12, .15, .05, 0, .25, .02, '#f0f0f0', 'gloss')


@model(ao=.1)
def bottle(m):
    m.lathe([(0, 0), (.045, 0), (.045, .18), (.018, .26), (.018, .32), (0, .32)], col='#1e3a24', kind='glass', n=10); m.cyl(.046, .08, 0, .1, 0, '#e8dcc0', n=10)


@model(ao=.1)
def glass(m): m.cyl(.03, .1, 0, .05, 0, '#c8d0d0', 'glass', r2=.038, n=10)


@model(ao=.1)
def papers(m):
    for i in range(6): m.box(.21, .003, .29, random.uniform(-.1, .1), .002 + i * .003, random.uniform(-.1, .1), '#ece8dc', ry=random.uniform(-30, 30))


@model(ao=.1)
def ledger(m):
    m.box(.5, .06, .38, 0, .03, 0, '#8a1a1a', 'leather', b=.01); m.box(.46, .03, .34, 0, .07, 0, '#e8e0c8')


@model
def crib(m):
    m.box(.6, .1, 1.1, 0, .5, 0, '#f0f0f0', 'cloth', b=.03)
    for sx in (1, -1):
        for sz in (1, -1): m.box(.05, 1.0, .05, sx * .32, .5, sz * .57, '#e8e0d0', 'paint')
        m.box(.03, .04, 1.14, sx * .32, .95, 0, '#e8e0d0', 'paint'); m.box(.64, .04, .03, 0, .95, sx * .57, '#e8e0d0', 'paint')
        for i in range(9): m.rod((sx * .32, .5, -.48 + i * .12), (sx * .32, .95, -.48 + i * .12), .01, '#e8e0d0', 'paint', 4)


@model
def gurney(m):
    m.box(.7, .08, 1.9, 0, .85, 0, '#aaaaaa', 'steel')
    m.grid(6, 10, lambda u, v: ((u - .5) * .8, .9 + .25 * math.exp(-((u - .5) * 4) ** 2) * math.sin(min(1, v * 1.1) * 3.14) ** .5, (v - .5) * 1.9), '#eeeeee', 'cloth', two=True)
    for sx in (1, -1):
        for sz in (1, -1): m.rod((sx * .3, .1, sz * .8), (sx * .3, .85, sz * .8), .015, '#aaaaaa', 'steel'); m.cyl(.06, .03, sx * .3, .06, sz * .8, '#222222', 'rubber', rz=90)


@model
def screenfold(m):
    for i in range(3):
        with m.at((i - 1) * .75, 0, (i % 2) * .1, ry=20 if i % 2 else -20):
            m.box(.75, 1.4, .02, 0, 1.1, 0, '#f0f0ec', 'cloth')
            for s in (1, -1): m.rod((s * .38, 0, 0), (s * .38, 1.85, 0), .015, '#aaaaaa', 'steel')


@model
def traction(m):
    for z in (-1, 1): m.rod((0, 0, z), (0, 2.1, z), .02, '#aaaaaa', 'steel')
    m.rod((0, 2.1, -1), (0, 2.1, 1), .02, '#aaaaaa', 'steel'); m.rod((0, 2.1, .6), (0, 1.3, .6), .005, '#333333', n=3)
    m.rod((.1, 1.25, .3), (.1, 1.3, .9), .08, '#f0f0ea', 'matte', 10)


@model
def moviecam(m):
    for i in range(3):
        with m.at(ry=120 * i): m.rod((0, 1.3, 0), (0, 0, .5), .02, WOOD, 'wood')
    m.box(.2, .3, .45, 0, 1.5, 0, '#222222', 'iron', b=.02)
    for z in (-.13, .13): m.cyl(.16, .06, 0, 1.8, z, '#333333', 'iron', rz=90, n=16)
    m.cyl(.06, .2, 0, 1.5, .32, '#111111', 'iron', rx=90)


@model
def atgun(m):
    c = '#55543c'
    for s in (1, -1): m.cyl(.45, .18, s * .8, .45, 0, '#1c1c1c', 'rubber', rz=90, n=16); m.rod((s * .2, .6, 0), (s * 1.0, .05, -2.6), .06, c, 'iron')
    m.box(1.8, .9, .04, 0, 1.0, .1, c, 'iron', rx=-15); m.cyl(.06, 3.2, 0, 1.0, 1.4, c, 'iron', rx=90, r2=.045); m.box(.25, .25, .8, 0, 1.0, -.4, c, 'iron')


@model
def dragontooth(m):
    for i in range(4): m.box(1.2, 1.1 + (i % 2) * .3, 1.2, (i - 1.5) * 2.2, .55 + (i % 2) * .15, (i % 2) * 1.5, '#8a8880', 'stone', taper=(.3, .3), b=.03)


@model
def fence(m):  # barbed wire section, 4 m along x
    for x in (-2, 0, 2): m.box(.12, 2.6, .12, x, 1.3, 0, '#5a4a3a', 'plank'); m.rod((x, 2.6, 0), (x, 3.0, .4), .05, '#5a4a3a', 'plank', 4)
    for i in range(8):
        y = .3 + i * .32; m.tube([(-2, y, 0), (0, y - .04, .01), (2, y, 0)], .008, '#3a3a3a', 'iron', 3, cap=False)
    m.rod((-2, 3.0, .4), (2, 3.0, .4), .008, '#3a3a3a', 'iron', 3, cap=False)
    m.rod((-2, .3, 0), (0, 2.5, 0), .007, '#3a3a3a', 'iron', 3, cap=False); m.rod((0, .3, 0), (2, 2.5, 0), .007, '#3a3a3a', 'iron', 3, cap=False)


@model
def penfence(m):
    for x in (-2, 0, 2): m.box(.14, 1.5, .14, x, .75, 0, '#5a4a3a', 'plank')
    for y in (.5, .9, 1.3): m.box(4.1, .14, .04, 0, y, .08, '#6a5a48', 'plank', rz=random.uniform(-1, 1))


@model
def picket(m):
    for i in range(16): m.box(.09, .9, .03, -1.9 + i * .25, .45, 0, '#e8e8e0', 'paint')
    for y in (.25, .7): m.box(4, .07, .04, 0, y, -.03, '#e8e8e0', 'paint')


@model
def pole(m):
    m.cyl(.14, 8, 0, 4, 0, '#4a3a2c', 'bark', r2=.1, n=8); m.box(2, .12, .12, 0, 7.4, 0, '#4a3a2c', 'wood')
    for x in (-.8, -.3, .3, .8): m.cyl(.04, .12, x, 7.52, 0, '#6a8a7a', 'glass', n=6)


@model
def lamppole(m):
    m.cyl(.1, 6, 0, 3, 0, '#4a3a2c', 'bark', n=8); m.rod((0, 5.8, 0), (0, 6, 1.2), .03, IRON, 'iron')
    m.cyl(.3, .2, 0, 5.9, 1.2, '#333333', 'iron', r2=.05); m.ball(.08, 0, 5.78, 1.2, '#ffe0a0', 'glow'); m.mark('light', 0, 5.7, 1.2)


@model
def trafficlight(m):
    m.cyl(.07, 3.5, 0, 1.75, 0, '#3a4a3a', 'iron'); m.box(.35, 1.0, .3, 0, 3.6, 0, '#c8a020', 'paint', b=.03)
    m.cyl(.11, .05, 0, 3.9, .16, '#ff2010', 'glow', rx=90)
    for y in (3.6, 3.3): m.cyl(.11, .05, 0, y, .16, '#222222', 'glass', rx=90)


@model
def mailbox(m):
    m.box(.1, 1.1, .1, 0, .55, 0, WOOD, 'wood'); m.box(.22, .22, .5, 0, 1.2, 0, '#555a60', 'steel', b=.06, seg=2); m.box(.01, .15, .05, .12, 1.3, 0, '#c02020')


@model
def rail(m):  # 10 m of track along z
    for s in (1, -1): m.box(.07, .14, 10, s * .75, .2, 0, '#6a6460', 'steel')
    for i in range(15): m.box(2.5, .13, .24, 0, .07, -4.7 + i * .67, '#3a3028', 'plank', ry=random.uniform(-2, 2))


@model
def barricade(m):
    for s in (1, -1):
        for e in (1, -1): m.rod((s * 1.5, 0, e * .4), (s * 1.5, 1.1, 0), .05, WOOD, 'wood')
    for i in range(8): m.box(.5, .25, .05, -1.75 + i * .5, 1.0, 0, '#c02a20' if i % 2 else '#e8e8e0', 'paint')


@model
def signpost(m):
    m.box(.1, 2.4, .1, 0, 1.2, 0, WOOD, 'wood'); m.box(1.4, .6, .05, 0, 2.1, .07, '#d8d0b8', 'paint'); m.mark('sign', 0, 2.1, .1)


@model
def latrine(m):
    for i in range(6): m.cyl(.16, .35, -2.5 + i, .18, 0, '#6a6a6a', 'steel', r2=.2, n=10)
    m.rod((-3.2, .7, 0), (3.2, .7, 0), .05, WOOD, 'wood')
    for x in (-3.2, 0, 3.2): m.box(.1, .8, .1, x, .4, 0, WOOD, 'wood')
    m.box(6.8, 2, .06, 0, 1, -.8, '#5a5048', 'plank')
    for s in (1, -1): m.box(.06, 2, 1.8, s * 3.4, 1, .1, '#6a6a68', 'iron')


@model
def golfflag(m):
    m.cyl(.06, .01, 0, .005, 0, '#111111'); m.rod((0, 0, 0), (0, 2.1, 0), .012, '#eeeeee', 'paint')
    m.grid(4, 2, lambda u, v: (u * .5, 2.1 - v * .35, math.sin(u * 5) * .04), '#d02a20', 'cloth', two=True)


@model
def divingboard(m):
    m.box(.6, .6, .8, 0, .3, -.8, '#c8c8c0', 'stone'); m.box(.5, .06, 3.2, 0, .65, .4, '#3a7aa0', 'paint')


@model
def liftpylon(m):
    m.cyl(.3, 9, 0, 4.5, 0, '#6a7078', 'steel', r2=.2); m.box(6, .3, .3, 0, 9, 0, '#6a7078', 'steel')
    for s in (1, -1): m.box(.2, .2, 2.5, s * 2.8, 8.8, 0, '#333333', 'iron')


@model(ground=False, ao=.5)
def liftchair(m):
    m.rod((0, 0, 0), (0, -2, 0), .03, '#555555', 'steel'); m.box(1.2, .08, .5, 0, -2.4, .1, '#e8c020', 'paint', b=.02); m.box(1.2, .5, .06, 0, -2.1, -.15, '#e8c020', 'paint', b=.02)


@model
def showerhead(m):
    m.tube([(0, 0, 0), (0, 2.3, 0), (0, 2.4, .3)], .015, '#999999', 'steel'); m.cyl(.08, .05, 0, 2.37, .32, '#aaaaaa', 'chrome', r2=.03)


@model
def piano(m):
    m.box(1.5, 1.3, .6, 0, .65, 0, '#2a1a12', 'gloss', b=.02); m.box(1.5, .1, .35, 0, .72, .45, '#2a1a12', 'gloss'); m.box(1.35, .03, .16, 0, .78, .52, '#eeeae0', 'ceramic')
    for i in range(30):
        if i % 7 not in (2, 6): m.box(.025, .02, .09, -.64 + i * .045, .8, .49, '#111111', 'gloss')
    for s in (1, -1): m.box(.08, .7, .08, s * .7, .35, .58, '#2a1a12', 'gloss')


@model
def flag(m):  # Hereford bull on green
    m.rod((0, 0, 0), (0, 6, 0), .05, '#cccccc', 'steel')
    m.grid(10, 4, lambda u, v: (u * 3, 5.9 - v * 1.8, math.sin(u * 7) * .12 * u), '#2a7a3a', 'cloth', two=True)
    m.box(1.1, .55, .3, 1.5, 5.0, 0, '#8a3a1a', 'cloth'); m.box(.4, .4, .32, 2.15, 5.15, 0, '#f0f0f0', 'cloth')
    for x in (1.1, 1.9): m.box(.15, .4, .3, x, 4.6, 0, '#f0f0f0', 'cloth')


@model
def bleacher(m):
    for i in range(8):
        m.box(12, .5 * (i + 1), 1, 0, .25 * (i + 1), -i, '#7a7a80', 'stone'); m.box(12, .1, .4, 0, .5 * (i + 1) + .05, -i, '#3a5a8a', 'paint')


@model
def bigboard(m):
    m.box(6, 3, .2, 0, 2.5, 0, '#111418', 'gloss'); m.mark('sign', 0, 2.5, .11)
    for s in (1, -1): m.box(.15, 1, .15, s * 2.5, .5, 0, '#444444', 'iron')


@model
def workbench(m):
    m.box(2, .1, .8, 0, .85, 0, WOOD, 'wood')
    for sx in (1, -1):
        for sz in (1, -1): m.box(.1, .85, .1, sx * .9, .42, sz * .3, WOOD, 'wood')
    m.box(1.6, .1, .15, 0, .95, 0, '#a88a60', 'wood'); m.box(.15, .1, .8, .4, 1.05, 0, '#a88a60', 'wood')


@model
def mine(m):  # timbered shaft mouth
    for i in range(10):
        a = i * .628; m.rock(.8, math.cos(a) * 2.2, .3, math.sin(a) * 2.2, '#6a625a', 'rubble', s=(1, .6, 1), sub=1, seed=i)
    m.cyl(1.6, .05, 0, .03, 0, '#050505', 'matte', n=16)
    for i in range(5): m.box(.25, .25, 4.2, -1.4 + i * .7 + (0.5 if i > 2 else 0), .25, 0, '#3a2e24', 'wood', ry=random.uniform(-8, 8))
    for s in (1, -1): m.rod((s * .25, -1, .5), (s * .25, 1.6, -.3), .03, WOOD, 'wood')
    for i in range(6): m.rod((-.25, -.8 + i * .4, .44 - i * .12), (.25, -.8 + i * .4, .44 - i * .12), .02, WOOD, 'wood')


@model
def newsrack(m):
    m.box(1.0, 1.6, .4, 0, .8, 0, '#444444', 'iron', rx=0)
    for r in range(4):
        for i in range(4): m.box(.2, .28, .03, -.36 + i * .24, .4 + r * .34, .22, random.choice(['#c84a2a', '#2a8aa0', '#e0b030', '#d8d0c0', '#6a3a8a']), 'gloss', rx=-10)


@model
def owl(m):
    m.cyl(.1, .04, 0, .02, 0, DWOOD, 'wood'); m.ball(.1, 0, .2, 0, '#7a6048', 'hide', s=(1, 1.5, 1)); m.ball(.09, 0, .38, 0, '#8a7058', 'hide')
    for s in (1, -1): m.ball(.025, s * .04, .39, .075, '#e0a020', 'gloss', n=6)


@model
def pedestal(m): m.cyl(1.0, .8, 0, .4, 0, '#6a6a80', 'steel', n=20, r2=.9); m.box(.8, .1, .4, 0, 1.2, .3, '#333344', 'gloss'); m.rod((0, .8, .3), (0, 1.2, .3), .04, '#888888', 'steel')


@model
def console_alien(m):
    m.lathe([(0, 0), (.6, 0), (.4, .8), (.8, 1.0), (.7, 1.15), (0, 1.1)], col='#d8d8e0', kind='gloss', n=20)
    for i in range(8):
        with m.at(ry=45 * i): m.ball(.05, 0, 1.14, .55, random.choice(['#c080ff', '#60ff90', '#ffd060']), 'glow', n=6)


@model
def wdesk(m):
    m.box(1.6, .05, .8, 0, .75, 0, DWOOD, 'wood', b=.01); m.box(.9, .005, .5, 0, .777, .05, '#2a4a34', 'leather')
    for s in (1, -1):
        m.box(.42, .72, .72, s * .56, .36, 0, DWOOD, 'wood')
        for i in range(3): m.box(.36, .18, .02, s * .56, .15 + i * .22, .365, WOOD, 'wood', b=.005); m.ball(.015, s * .56, .15 + i * .22, .385, BRASS, 'brass', n=6)


@model
def consoletv(m):
    m.box(.9, .65, .5, 0, .55, 0, '#6a4028', 'wood', b=.03); m.box(.58, .45, .04, -.08, .57, .25, '#30383c', 'glass', b=.02)
    m.mark('screen', -.08, .57, .275)
    for i in range(2): m.cyl(.03, .03, .33, .68 - i * .12, .26, '#cccccc', 'chrome', rx=90)
    for sx in (1, -1):
        for sz in (1, -1): m.cyl(.015, .24, sx * .38, .12, sz * .18, DWOOD, 'wood', r2=.03)


@model
def rug(m): m.box(3, .012, 2, 0, .006, 0, '#7a2a24', 'cloth'); m.box(2.6, .014, 1.6, 0, .007, 0, '#b89a6a', 'cloth'); m.box(2.3, .016, 1.3, 0, .008, 0, '#5a2a2a', 'cloth')


@model
def filing(m):
    m.box(.45, 1.3, .65, 0, .65, 0, '#6a7068', 'paint', b=.01)
    for i in range(4): m.box(.4, .28, .02, 0, .2 + i * .31, .33, '#737a70', 'paint'); m.box(.12, .02, .03, 0, .22 + i * .31, .35, '#cccccc', 'chrome')


@model
def pendant(m):
    m.rod((0, 0, 0), (0, -.6, 0), .006, '#111111', n=3); m.lathe([(.2, -.75), (.05, -.6), (0, -.6)], col='#2a3a2a', kind='paint', n=14); m.ball(.05, 0, -.74, 0, '#ffe0a0', 'glow', n=8)


@model
def bulb(m): m.rod((0, 0, 0), (0, -.6, 0), .006, '#111111', n=3); m.ball(.05, 0, -.65, 0, '#fff0d0', 'glow', n=8)


@model
def wallframe(m):
    m.box(.8, .6, .04, 0, 0, 0, '#8a6a30', 'gold', b=.01); m.box(.68, .48, .05, 0, 0, 0, '#ffffff', 'matte'); m.mark('face', 0, 0, .027)


@model
def piano_bench(m): m.box(.7, .06, .35, 0, .48, 0, '#2a1a12', 'gloss', b=.01); [m.box(.05, .46, .05, sx * .3, .23, sz * .13, '#2a1a12', 'gloss') for sx in (1, -1) for sz in (1, -1)]


@model
def stretcher(m):
    for s in (1, -1): m.rod((s * .3, .1, -1.1), (s * .3, .1, 1.1), .02, WOOD, 'wood')
    m.box(.6, .02, 1.8, 0, .1, 0, '#6a6448', 'cloth')
    m.grid(6, 10, lambda u, v: ((u - .5) * .7, .12 + .22 * math.exp(-((u - .5) * 4) ** 2) * math.sin(min(1, v * 1.05) * 3.14) ** .5, (v - .5) * 1.8), '#5a5a52', 'cloth', two=True)


@model
def blanket(m):  # covers a lying figure
    m.grid(8, 12, lambda u, v: ((u - .5) * .95, .3 * math.exp(-((u - .5) * 3.6) ** 2) * (1 - .5 * v) * min(1, (1 - v) * 8 + .2) + .015 * math.sin(u * 20 + v * 9), v * 1.5), '#ffffff', 'cloth', two=True)


@model
def dryer(m):
    m.box(.7, .95, .7, 0, .475, 0, '#e8e8e0', 'gloss', b=.03); m.cyl(.22, .04, 0, .5, .35, '#333333', 'glass', rx=90, n=16); m.torus(.23, .03, 0, .5, .36, '#cccccc', 'chrome', rx=90)


@model
def trophy(m): m.lathe([(0, 0), (.08, 0), (.08, .06), (.02, .1), (.02, .18), (.1, .25), (.12, .4), (0, .38)], col='#d8b040', kind='gold', n=12)


@model
def spoon(m): m.box(.012, .004, .14, 0, 0, 0, '#cccccc', 'chrome'); m.ball(.025, 0, 0, .09, '#cccccc', 'chrome', s=(1, .3, 1.4), n=8)


@model
def diamond(m): m.lathe([(0, -.03), (.03, 0), (.018, .015), (0, .015)], col='#d8f4ff', kind='glow', n=8)


@model
def watch(m): m.cyl(.03, .012, 0, 0, 0, BRASS, 'brass', rx=90); m.cyl(.025, .014, 0, 0, 0, '#80ff90', 'glow', rx=90)


@model
def cross(m): m.box(.06, .6, .04, 0, 0, 0, DWOOD, 'wood'); m.box(.36, .06, .04, 0, .12, 0, DWOOD, 'wood')


@model
def camera(m): m.box(.14, .08, .05, 0, 0, 0, '#222222', 'leather', b=.01); m.cyl(.03, .05, 0, 0, .04, '#888888', 'chrome', rx=90)


@model
def shovel(m): m.rod((0, 0, 0), (0, 1.1, 0), .018, WOOD, 'wood'); m.box(.22, .28, .02, 0, -.1, 0, '#555555', 'iron', b=.005)


@model
def helmet(m): m.lathe([(.14, 0), (.125, .03), (.12, .08), (.1, .13), (0, .165)], col='#55563e', kind='iron', n=14)


@model
def newspaper(m): m.box(.3, .02, .4, 0, .01, 0, '#d8d4c8'); m.box(.24, .022, .05, 0, .011, -.14, '#333333')


@model
def cake(m): m.cyl(.16, .12, 0, .06, 0, '#f0e0e8', 'matte', n=16); [m.cyl(.006, .06, math.cos(i) * .1, .15, math.sin(i) * .1, '#ffcc66', 'glow', n=4) for i in range(6)]


@model
def radio2(m): m.box(.4, .25, .18, 0, .125, 0, '#6a4028', 'wood', b=.04, seg=2); m.box(.2, .16, .01, -.07, .13, .09, '#b8a078', 'cloth'); m.box(.1, .06, .01, .12, .16, .09, '#ffcc80', 'glow')


@model
def clockradio(m): m.box(.25, .12, .12, 0, .06, 0, '#d8d0c0', 'gloss', b=.02); m.cyl(.04, .01, -.05, .06, .062, '#222222', rx=90)


@model
def amber(m): m.ball(.05, 0, .04, 0, '#e89020', 'glow', s=(1.2, .8, 1), n=10)


@model
def novel(m):  # Tralfamadorian book
    m.box(.1, .02, .07, 0, .01, 0, '#6a4aa0', 'gloss', b=.004); m.box(.06, .022, .01, 0, .011, 0, '#c8a0ff', 'glow')


@model
def pillar(m): m.lathe([(.5, 0), (.5, .3), (.38, .45), (.34, 5.5), (.5, 5.8), (.55, 6), (0, 6)], col='#e0d8c8', kind='stone', n=16)


@model
def doric(m): m.lathe([(.45, 0), (.38, 4), (.5, 4.2), (.55, 4.4), (0, 4.4)], col='#d8ccb0', kind='stone', n=16)


@model
def stage(m): m.box(10, .8, 5, 0, .4, 0, '#5a4634', 'plank'); m.box(10, .05, .1, 0, .8, 2.5, '#3a2c20', 'wood')


