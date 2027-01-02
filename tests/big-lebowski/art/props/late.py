"""Props of the `late` chapters. blender -b --python build_props.py -- late"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../own/late'))
from propkit import *
import lk, dream
from lk import bx, cb, cy, soft, art, top_art, cheap, fine, leaf


def P(name, held=False, ao=True): return prop(name='late_' + name, held=held, ao=ao)


PIN = [(0, 0), (.026, 0), (.04, .03), (.058, .09), (.0605, .115), (.056, .15), (.042, .19), (.027, .235), (.023, .26), (.026, .29), (.032, .32), (.031, .345), (.022, .368), (.01, .379), (0, .381)]


def pinmesh(m, seg=20):
    def part(a, b, mat, c):
        m.m(mat, c); m.lathe(PIN[a:b + 1], seg)
    part(0, 7, 'gloss', '#f4f0e8'); part(7, 8, 'gloss', '#c8141c'); part(8, 9, 'gloss', '#f4f0e8'); part(9, 10, 'gloss', '#c8141c'); part(10, 14, 'gloss', '#f4f0e8')


@P('pin')
def _(m): pinmesh(m, 24)


@P('ball', True)
def _(m):
    m.m('gloss', '#7a4a22'); m.ball(0, .108, 0, .108, 24)
    m.m('gloss', '#c89a50')
    for i in range(5):
        with m.at(0, .108, 0, ry=i * 1.3, rx=i * .7): m.lathe([(.1085 * math.cos(a), .1085 * math.sin(a)) for a in (.2, .32)], 24, a0=0, a1=3.5)
    m.m('matte', '#050505')
    for x, y in ((-.018, .03), (.018, .03), (0, -.02)): m.ball(x, .108 + y, .104, .012, 8, sz=.5)


@P('shoes', True)
def _(m):
    dream.shoe(m, -.06, 0, 0, .1, '#b08a40', 1.05); dream.shoe(m, .06, 0, .01, -.1, '#b08a40', 1.05)


@P('record', True)
def _(m):
    m.m('matte', '#151518'); m.cbox(0, 0, 0, .315, .315, .006)
    art(m, 'sleeve', 0, .1575, .31, .31, z=.0035)
    with m.at(ry=PI): art(m, 'sleeve', 0, .1575, .31, .31, z=.0035)


@P('crate')
def _(m):
    """A wire browser rack of records."""
    m.m('chrome', '#c0c0c0')
    for sx in (-1, 1):
        for sz in (-1, 1): m.rod((sx * .45, 0, sz * .3), (sx * .45, .95 if sz < 0 else .8, sz * .3), .01, 6)
        m.rod((sx * .45, .6, -.3), (sx * .45, .6, .3), .01, 5); m.rod((sx * .45, .95, -.3), (sx * .45, .8, .3), .01, 5)
    for z, y in ((-.3, .6), (.3, .6), (-.3, .95), (.3, .8), (0, .6)): m.rod((-.45, y, z), (.45, y, z), .01, 5)
    r = random.Random(3)
    for k in range(2):
        for i in range(22):
            with m.at(-.22 + k * .44, .6, -.26 + i * .024, rx=-.15 + r.uniform(-.05, .05)):
                cb(m, 'matte', r.choice(['#c8c0b0', '#202020', '#a03020', '#d0a030', '#305080', '#e0e0e0', '#507040']), 0, 0, 0, .31, .31, .008)


@P('sculpture')
def _(m):
    """Aggressively abstract: possibly a horse."""
    cb(m, 'paint', '#e8e8e4', 0, 0, 0, .7, .9, .7)
    m.m('metal', '#6a4a30')
    with m.at(0, 1.45, 0, rz=.2): m.ball(0, 0, 0, .2, 12, sx=1.8, sy=.8)
    for sx in (-1, 1):
        for sz in (-1, 1): m.tube([(sx * .22, .9, sz * .12), (sx * .3, 1.15, sz * .2), (sx * .2, 1.4 + sx * .04, sz * .08)], .025, 6)
    m.tube([(.3, 1.5, 0), (.45, 1.8, .05), (.5, 2.0, 0)], [.07, .05, .05], 8)
    with m.at(.58, 2.0, 0, rz=-.6): m.ball(0, 0, 0, .08, 10, sx=2)
    m.m('gloss', '#c01818'); m.tube([(.3 * math.cos(a), 1.5 + .35 * math.sin(a), .25 * math.sin(2 * a)) for a in np.linspace(0, 2 * PI, 25)], .02, 6)


@P('canvas')
def _(m):
    for sx in (-1, 1): m.m('wood', '#8a6a48'); m.beam((sx * .6, 0, .2), (sx * .3, 2.4, -.1), .05)
    m.beam((0, 0, -.7), (0, 2.3, -.1), .05); cb(m, 'wood', '#8a6a48', 0, .7, .12, 1.5, .05, .1)
    with m.at(0, .75, .1, rx=-.12):
        cb(m, 'matte', '#e8e4dc', 0, 0, 0, 1.5, 1.5, .04); art(m, 'abstract', 0, .75, 1.48, 1.48, z=.022)


@P('reflex', True)
def _(m):
    m.m('chrome', '#c8c8c8'); m.rod((0, -.05, 0), (0, .16, 0), .006, 6)
    m.m('rubber', '#c04020'); m.extrude([(-.035, .15), (.035, .15), (0, .21)], -.012, .012)


@P('dumpster')
def _(m): lk.dumpster(m)


@P('cone')
def _(m):
    cb(m, 'rubber', '#1a1a1a', 0, 0, 0, .4, .04, .4)
    m.m('plastic', '#e85a10'); m.lathe([(.15, .04), (.03, .7), (0, .7)], 14); m.m('plastic', '#f0f0f0'); m.lathe([(.108, .3), (.083, .45)], 14)


@P('togo', True)
def _(m):
    m.m('matte', '#f0ece4'); m.lathe([(0, 0), (.03, 0), (.045, .13), (0, .13)], 12)
    m.m('matte', '#8a5a30'); m.lathe([(.037, .04), (.042, .09)], 12); cy(m, 'plastic', '#f8f8f8', 0, .13, 0, .048, .015, 12)


@P('bellows', True)
def _(m):
    with m.at(rx=-PI / 2):
        m.m('rubber', '#2a2420'); m.lathe([(.3 + (.06 if i % 2 else 0), i * .04) for i in range(9)], 20)
        m.m('metal', '#8a8a88'); m.cyl(0, .32, 0, .3, .03, 20)


@P('mirror', True)
def _(m):
    m.m('chrome', '#c0c0c0'); soft(m, 0, 0, 0, .16, .1, .05, .02); m.rod((0, 0, 0), (.03, -.08, 0), .012, 6)


@P('door')
def _(m):
    """A front door hinged at the origin, leaf along +X."""
    bx(m, 'paint', '#5a7a78', 0, 0, -.025, .95, 2.05, .025)
    for a, b in ((.15, .9), (1.1, 1.9)): bx(m, 'paint', '#52706e', .12, a, -.035, .83, b, .035)
    cb(m, 'gold', '#c0a050', .47, 1.2, 0, .25, .05, .08)
    for sz in (-1, 1): m.m('gold', '#c0a050'); m.ball(.85, 1.0, sz * .07, .03, 8)


@P('nail', True)
def _(m):
    m.m('metal', '#9a9a9a'); m.cyl(0, -.08, 0, .004, .1, 5); m.cyl(0, .02, 0, .011, .004, 8)


@P('blanket', True)
def _(m):
    G = [[(x, -.25 * (1 - (x / 1.3) ** 2) * (1 - (z / 1.3) ** 2), z) for x in np.linspace(-1.3, 1.3, 9)] for z in np.linspace(-1.3, 1.3, 9)]
    m.m('late_gingham'); m.sheet(G, (0, 1, 0), both=True)


@P('mug', True)
def _(m):
    m.m('ceramic', '#1c1c20'); m.lathe([(0, 0), (.04, 0), (.042, .1), (.037, .1), (.036, .01)], 14)
    m.tube([(.04 + .03 * math.sin(a), .05 + .03 * math.cos(a), 0) for a in np.linspace(0, PI, 7)], .007, 5)
    cy(m, 'gloss', '#2a1408', 0, .085, 0, .037, .003, 12)


@P('card', True)
def _(m):
    cb(m, 'plastic', '#f0f0e8', 0, 0, 0, .086, .054, .002); cb(m, 'plastic', '#c02020', 0, .036, 0, .087, .016, .0025); cb(m, 'plastic', '#222222', -.01, .012, 0, .05, .006, .0025)


def foot(m, sx, bandage=False):
    """A bare foot, sole down, toes toward +Z. sx=1 puts the big toe toward -X."""
    skin = '#d8a888'
    m.m('skin', skin)
    G = []
    prof = [(0, .02, .03), (.02, .032, .06), (.06, .036, .075), (.11, .04, .06), (.16, .048, .04), (.2, .05, .03), (.215, .045, .022)]
    for z, w, h in prof:
        G.append([(w * math.cos(a) * 1.0 - sx * .004, h / 2 + h / 2 * math.sin(a), z - .1) for a in np.linspace(0, 2 * PI, 13)])
    G = np.array(G); m.sheet(G, lambda c: c - np.c_[np.zeros(len(c)), np.full(len(c), .025), c[:, 2]])
    m.ball(0, .016, -.1, .02, 8, sy=.8, sz=.5); m.ball(0, .012, .113, .045, 10, sy=.26, sz=.3)
    if bandage:
        m.m('linen', '#f0ece4'); m.ball(0, .035, .03, .062, 12, sy=.8, sz=2.3); m.cyl(0, .03, -.06, .05, .16, 12)
        m.m('matte', '#d8d0c0')
        for i in range(6):
            with m.at(0, .035, -.06 + i * .035, rx=.2 * (1 if i % 2 else -1)): m.tube([(.063 * math.cos(a), .05 * math.sin(a), 0) for a in np.linspace(0, 2 * PI, 13)], .004, 4)
        return
    for i in range(5):
        t = i / 4; x = sx * (-.036 + t * .074); r = .0135 - t * .0055; L = .05 - t * .022 - (.004 if i == 0 else 0); z = .108 - t * t * .03
        m.m('skin', skin); m.rod((x, .014, z - .01), (x * 1.08, .013, z + L - r), r, 8, r * .9); m.ball(x * 1.08, .013, z + L - r, r * .92, 8)
        m.m('gloss', '#18b048'); m.ball(x * 1.08, .013 + r * .78, z + L - r * 1.05, r * .62, 8, sy=.35, sz=1.25)


@P('feet', True)
def _(m):
    for sx in (-1, 1):
        with m.at(sx * .075, 0, 0, ry=sx * .12): foot(m, sx)


@P('bandage', True)
def _(m): foot(m, 1, True)


@P('shopbag', True)
def _(m):
    cb(m, 'gloss', '#e8a0b8', 0, 0, 0, .34, .38, .14); cb(m, 'gloss', '#f8f0f0', 0, .14, 0, .345, .08, .145)
    m.m('matte', '#ffffff')
    for sz in (-1, 1): m.tube([(.07 * math.cos(a), .38 + .1 * math.sin(a), sz * .05) for a in np.linspace(0, PI, 7)], .006, 4)
    m.m('matte', '#f8e0f0'); m.ball(0, .39, 0, .1, 8, sy=.5, sz=.5)


@P('shopbag2', True)
def _(m):
    cb(m, 'gloss', '#202024', 0, 0, 0, .4, .3, .16); cb(m, 'gold', '#c8a040', 0, .12, 0, .2, .06, .165)
    m.m('gold', '#c8a040')
    for sz in (-1, 1): m.tube([(.08 * math.cos(a), .3 + .1 * math.sin(a), sz * .06) for a in np.linspace(0, PI, 7)], .006, 4)


@P('spoon', True)
def _(m):
    m.m('chrome', '#d0d0d0'); m.rod((0, 0, 0), (0, .14, 0), .004, 5); m.ball(0, .005, 0, .014, 8, sy=1.4, sz=.4)


@P('shearblade', True)
def _(m):
    """Half of a giant pair of shears, pivot at the origin, blade along +Y."""
    m.m('chrome', '#d8dce0'); m.extrude([(-.02, -.05), (.09, .05), (.08, .6), (.0, 1.25), (-.02, .6)], -.008, .008)
    with m.at(rx=PI / 2): m.cyl(0, -.02, 0, .03, .04, 10)
    m.m('gloss', '#c01818'); m.beam((0, 0, 0), (-.12, -.25, 0), .05, .03)
    m.tube([(-.16 + .1 * math.cos(a), -.38 + .15 * math.sin(a), 0) for a in np.linspace(0, 2 * PI, 17)], .025, 6)


@P('deck')
def _(m):
    """A portable cassette recorder."""
    m.m('plastic', '#1e1e20'); soft(m, 0, 0, 0, .26, .06, .16, .01, 1)
    cb(m, 'metal', '#8a8a8a', -.06, .06, 0, .1, .003, .12); cb(m, 'window', '#302820', .06, .06, -.01, .1, .004, .065)
    for i in range(5): cb(m, 'plastic', '#c02020' if i == 0 else '#b0b0b0', -.02 + i * .03, .03, .085, .025, .02, .02)


@P('candles', ao=False)
def _(m):
    r = random.Random(1)
    for i, (x, z, h, rad) in enumerate([(0, 0, .16, .04), (.1, .04, .1, .035), (-.08, .06, .07, .04), (.04, -.09, .22, .03), (-.1, -.06, .12, .03)]):
        cy(m, 'wax', '#f0e4c8', x, 0, z, rad, h, 10); m.m('glow', '#ffb050'); m.ball(x, h + .025, z, .01, 6, sy=2.2)


@P('lid', True)
def _(m): cy(m, 'plastic', '#2040a0', 0, 0, 0, .078, .012, 16)


@P('jacket')
def _(m):
    m.m('tweed', '#5a4030'); m.ball(0, .05, 0, .3, 10, sy=.25, sz=.8); m.ball(.25, .04, .15, .15, 8, sy=.3, sx=1.8)
