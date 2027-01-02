"""Props made by the fall owner. Build: blender -b --python build_props.py -- fall
Origin on the floor, front faces +Z."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sets'))
from _south import *
import _south_cars as CARS_

P = {}
CARS = {}
HELD = set()


def prop(fn): P[fn.__name__] = fn; return fn
def held(fn): P[fn.__name__] = fn; HELD.add(fn.__name__); return fn


# ------------------------------------------------------------ shoplifted goods
def hardback(m, w, h, t, c, k=None, band='#e0c060'):
    m.m('gloss', c); R(m, 0, 0, 0, w, t, h, .004)
    m.m('matte', '#ece4d0'); m.box(-w / 2 + .008, .005, -h / 2 - .001, w / 2 + .001, t - .005, h / 2 + .001, skip='dtl', bev=-1)
    with m.at(0, t + .001, 0, rx=-H90):
        if k: art(m, k, 0, -h * .08, w * .8, h * .6, 0)
        m.m('matte', band); Q(m, -w * .4, h * .3, w * .4, h * .4, .001)


@held
def s_book(m): hardback(m, .2, .27, .04, '#1c3a5a', 'castle')
@held
def s_boxset(m):
    m.m('gloss', '#6a1a1a'); R(m, 0, 0, 0, .2, .14, .24, .005)
    for i, c in enumerate(('#1c3a5a', '#2a5a3a', '#c8a040', '#3a3a3a', '#8a4a20')): m.m('gloss', c); m.box(-.09 + i * .036, .01, .118, -.058 + i * .036, .13, .124, bev=-1)
    m.m('gold', '#d0b050'); F(m, -.07, -.06, .07, .0, .141)
@held
def s_tapes(m):
    for i, c in enumerate(('#c83a30', '#3060c0', '#e0b020')):
        with m.at(0, i * .018, 0, ry=i * .15): m.m('gloss', '#202024'); B(m, 0, 0, 0, .11, .017, .07); m.m('matte', c); F(m, -.045, -.025, .045, .02, .018)
@held
def s_atlas(m): hardback(m, .26, .34, .03, '#c8a020', 'citymap', '#1c2a6a')
@held
def s_shades(m):
    m.m('gloss', '#0c0c0c')
    for sx in (-1, 1):
        with m.at(sx * .035, .025, 0): m.ball(0, 0, 0, .028, 10, sy=.8, sz=.2)
        m.rod((sx * .062, .035, 0), (sx * .065, .03, -.13), .003, 4)
    m.rod((-.01, .035, 0), (.01, .035, 0), .004, 4)


@prop
def s_spill(m):
    """Books and tapes tumbled across the floor."""
    r = random.Random(3)
    for i in range(9):
        a = r.uniform(0, 6.28); d = r.uniform(.1, .7)
        with m.at(math.cos(a) * d, 0, math.sin(a) * d, ry=r.uniform(0, 6)):
            hardback(m, .17, .24, .035, r.choice(('#1c3a5a', '#7a1a1a', '#2a5a3a', '#c8a040', '#303030')), r.choice(('castle', 'glen', 'football', 'spy', 'stag')))
    with m.at(.3, 0, -.2): s_tapes(m)


@prop
def s_basket(m):
    m.m('plastic', '#b02020')
    for a in ((-.22, -.16, .22, -.15), (-.22, .15, .22, .16), (-.22, -.16, -.21, .16), (.21, -.16, .22, .16)): m.box(a[0], 0, a[1], a[2], .22, a[3])
    F(m, -.22, -.16, .22, .16, .01); m.m('plastic', '#202020'); m.tube([(-.2, .22, 0), (-.15, .36, 0), (.15, .36, 0), (.2, .22, 0)], .01, 5)


# ------------------------------------------------------------ vehicles
@prop
def s_cab(m): CARS_.cab(m)
@prop
def s_ambulance(m): CARS_.ambulance(m)


@prop
def s_crate(m):
    m.m('plastic', '#a82a20')
    for a in ((-.25, -.18, .25, -.16), (-.25, .16, .25, .18), (-.25, -.18, -.23, .18), (.23, -.18, .25, .18)): m.box(a[0], 0, a[1], a[2], .3, a[3])
    m.box(-.25, 0, -.18, .25, .03, .18)
    for i in range(1, 4): m.box(-.25 + i * .125 - .005, 0, -.17, -.25 + i * .125 + .005, .2, .17, bev=-1)
    for i in range(1, 3): m.box(-.24, 0, -.18 + i * .12 - .005, .24, .2, -.18 + i * .12 + .005, bev=-1)


# ------------------------------------------------------------ hospital
@prop
def s_trolley(m):
    import hospital
    hospital.trolley(m, None, False)


@prop
def s_wheelchair(m):
    m.m('chrome', '#b8bcc0')
    for sx in (-.25, .25):
        m.tube([(sx, .95, -.35), (sx, .95, -.25), (sx, .45, -.22), (sx, .45, .22), (sx, .12, .35)], .014, 6); m.tube([(sx, .45, -.22), (sx, .2, -.2), (sx, .2, .2), (sx, .45, .2)], .012, 6)
        m.tube([(sx, .45, .15), (sx, .68, .15), (sx, .68, -.23)], .012, 6)
        with m.at(sx * 1.2, .3, -.12, ry=H90):
            m.m('rubber', '#1a1a1a'); ring3(m, 0, 0, 0, .29, .018, 24); m.m('chrome', '#c0c0c0'); ring3(m, sx * 0, 0, .03 if sx > 0 else -.03, .25, .008, 20, 4)
            for i in range(8): a = i * PI / 4; m.rod((0, 0, 0), (.28 * math.cos(a), .28 * math.sin(a), 0), .004, 3)
        m.m('rubber', '#1a1a1a'); m.ball(sx, .08, .25, .08, 8, sx=.4); m.m('chrome', '#b8bcc0')
    m.m('vinyl', '#1e2a44'); m.box(-.24, .45, -.22, .24, .48, .22); m.box(-.24, .55, -.26, .24, .92, -.23)
    for sx in (-.25, .25): R(m, sx, .68, -.04, .05, .03, .36, .01)
    m.m('metal', '#333333'); m.box(-.22, .1, .3, .22, .12, .45)


@held
def s_handbag(m):
    m.m('leather', '#5a2a1c'); R(m, 0, 0, 0, .3, .2, .12, .03, 2); m.m('leather', '#4a2016'); R(m, 0, .1, .005, .305, .105, .125, .03)
    m.tube([(-.08, .2, 0), (-.06, .3, 0), (.06, .3, 0), (.08, .2, 0)], .008, 5); m.m('gold', '#c8a850'); B(m, 0, .1, .07, .03, .03, .01)


@held
def s_folder(m):
    m.m('matte', '#d8c090'); B(m, 0, 0, 0, .24, .015, .32); m.m('matte', '#f4f4f0'); B(m, .005, .004, .003, .235, .007, .318, bev=-1); m.m('matte', '#1c4a8a'); F(m, -.08, -.12, .04, -.09, .016)


@held
def s_torch(m):
    with m.at(0, .02, 0, rx=H90): m.m('chrome', '#c0c0c0'); m.cyl(0, -.07, 0, .01, .14, 8); m.m('glow', '#fff4d0'); m.cyl(0, .07, 0, .012, .01, 8)


# ------------------------------------------------------------ the bedroom
@prop
def s_tray(m):
    m.m('wood', '#a07a50'); B(m, 0, 0, 0, .5, .015, .34)
    for a in ((-.25, -.17, .25, -.155), (-.25, .155, .25, .17), (-.25, -.17, -.235, .17), (.235, -.17, .25, .17)): m.box(a[0], 0, a[1], a[2], .05, a[3])
    m.m('ceramic', '#ece8e0'); m.lathe([(0, 0), (.05, 0), (.09, .06), (.085, .06), (.05, .01)], 14, -.08, .015, 0); m.m('gloss', '#c8702a'); m.cyl(-.08, .06, 0, .08, .005, 14)
    plate_(m, .12, .015, .03, .08); m.m('matte', '#c8a070'); B(m, .12, .025, .03, .09, .02, .09); mug_(m, .14, .015, -.1, '#4a7ab0')


@held
def s_teacup(m):
    m.m('ceramic', '#f0ece4'); m.lathe([(0, 0), (.05, 0), (.075, .012), (0, .008)], 14); m.lathe([(0, .01), (.025, .01), (.045, .065), (.042, .065), (.03, .03)], 14); m.m('gloss', '#8a5a30'); m.cyl(0, .055, 0, .04, .003, 12)
    m.m('ceramic', '#f0ece4'); m.tube([(.04, .055, 0), (.062, .05, 0), (.06, .03, 0), (.035, .025, 0)], .005, 4)


@prop
def s_biscuits(m):
    plate_(m, 0, 0, 0, .11)
    for i in range(6):
        with m.at(.05 * math.cos(i), .012, .05 * math.sin(i), ry=-i): m.m('matte', '#d8b070'); B(m, 0, 0, 0, .07, .012, .03)


@prop
def s_cot(m):
    """An empty white cot."""
    w, L = .66, 1.25
    m.m('paint', '#ece8e0')
    for sx in (-1, 1):
        for sz in (-1, 1): B(m, sx * w / 2, 0, sz * L / 2, .05, 1.05, .05); m.ball(sx * w / 2, 1.08, sz * L / 2, .035, 8)
        for y in (.3, .95): B(m, sx * w / 2, y, 0, .035, .05, L)
        for i in range(1, 12): m.cyl(sx * w / 2, .33, -L / 2 + i * L / 12, .011, .63, 6, caps=False)
    for sz in (-1, 1):
        B(m, 0, .3, sz * L / 2, w, .7, .03)
    m.box(-w / 2, .32, -L / 2, w / 2, .36, L / 2)
    m.m('linen', '#e8eef4'); R(m, 0, .36, 0, w - .06, .08, L - .06, .03)
    m.m('knit', '#b8c8e0'); R(m, 0, .44, .35, .5, .05, .35, .02)
    m.m('paint', '#ece8e0'); m.tube([(w / 2, 1.0, -L / 2), (w / 2, 1.7, -L / 2), (w / 4, 1.85, -L / 4), (0, 1.85, -.1)], .012, 6)


@held
def s_mobile(m):
    """Hangs from the origin."""
    m.m('paint', '#ece8e0'); m.rod((0, 0, 0), (0, -.15, 0), .004, 4)
    for i, c in enumerate(('#f0d060', '#a0c8f0', '#f0b0c0', '#b0e0b0')):
        a = i * H90; x, z = .25 * math.cos(a), .25 * math.sin(a); d = .3 + (i % 2) * .1
        m.m('paint', '#ece8e0'); m.rod((0, -.15, 0), (x, -.15, z), .005, 4); m.rod((x, -.15, z), (x, -d, z), .002, 3)
        m.m('matte', c)
        with m.at(x, -d - .06, z, ry=-a):
            if i % 2: m.extrude([(.07 * math.cos(k * PI / 5) * (1 if k % 2 == 0 else .45), .07 * math.sin(k * PI / 5) * (1 if k % 2 == 0 else .45)) for k in range(10)], -.01, .01)
            else: m.ball(0, 0, 0, .05, 10, sz=.6); m.ball(.04, -.01, 0, .035, 8, sz=.6); m.ball(-.04, -.01, 0, .035, 8, sz=.6)


@held
def s_chains(m):
    """A loop of heavy chain with a ball, for Spud's ghost."""
    m.m('metal', '#4a4a4c')
    for i in range(22):
        t = i / 21; p = (.1 + t * .5, .12 + .5 * (1 - t) ** 2 * 0 + .02 * math.sin(t * 9), t * .5 + .1 * math.sin(t * 5))
        with m.at(p[0], .02, p[2], ry=.8, rx=H90 * (i % 2)): ring3(m, 0, 0, 0, .025, .007, 8, 4)
    for i in range(14):
        t = i / 13
        with m.at(.1, .03 + t * .6, 0, ry=H90 * (i % 2)): ring3(m, 0, 0, 0, .025, .007, 8, 4)
    with m.at(.1, .65, 0, rx=H90): ring3(m, 0, 0, 0, .06, .015, 12, 5)
    m.m('metal', '#2a2a2c'); m.ball(.65, .13, .55, .13, 14)


@prop
def s_duvet(m):
    """Bedding over someone lying along Z, head toward -Z."""
    X, Z = np.meshgrid(np.linspace(-.56, .56, 22), np.linspace(-.42, .98, 26))
    body = np.exp(-(X / .26) ** 2) * np.clip((.98 - Z) / .2, 0, 1) * (.2 + .06 * np.exp(-((Z + .3) / .2) ** 2) + .05 * np.exp(-((Z - .75) / .1) ** 2))
    y = body + .018 * np.sin(X * 13 + Z * 8) + .012 * np.sin(Z * 19 - X * 7) + .03
    y = y - np.clip((np.abs(X) - .46) / .1, 0, 1) * .22
    k = .5 + .5 * np.sin(np.floor(X * 14) * 1.7 + np.floor(Z * 14) * 2.3)
    c = col('#4e5462') * (1 - k[..., None] * .5) + col('#7c7e84') * k[..., None] * .5
    c = np.where((Z < -.3)[..., None], col('#d8d2c4'), c)
    m.m('linen'); m.sheet(np.stack([X, y, Z], -1), (0, 1, 0), c=c / AVG['linen'], both=True)


@prop
def s_door(m):
    """A bedroom door leaf, hinged at the origin."""
    leaf_door(m, .82, 2.0, '#2a6a5a')


@held
def s_mic(m):
    m.m('plastic', '#1a1a1a'); m.cyl(0, -.06, 0, .014, .16, 8, .02); m.m('metal', '#a0a0a0'); m.ball(0, .12, 0, .03, 10)


@held
def s_cuecard(m):
    m.m('matte', '#f4f0e4'); B(m, 0, 0, 0, .2, .13, .01); m.m('matte', '#c02a8a'); Q(m, -.09, .02, .09, .11, .006)


# ------------------------------------------------------------ bingo and after
@prop
def s_bingo(m):
    for i, c in enumerate(('#f0c0c8', '#c0d8f0', '#f0e8b0')):
        with m.at((i - 1) * .2, 0, (i % 2) * .05, ry=(i - 1) * .2):
            m.m('matte', c); F(m, -.08, -.06, .08, .06, .002 + i * .001); m.m('matte', '#555555')
            for k in range(4): F(m, -.07, -.045 + k * .03, .07, -.042 + k * .03, .006)
            for k in range(7): F(m, -.07 + k * .0233, -.045, -.068 + k * .0233, .045, .006)
    m.m('plastic', '#d02a6a'); m.cyl(.05, 0, .12, .02, .1, 10); m.m('plastic', '#f0f0f0'); m.cyl(.05, .1, .12, .015, .02, 8)


@held
def s_envelope(m):
    m.m('matte', '#ece8dc'); B(m, 0, 0, 0, .22, .008, .11); m.m('matte', '#1c4a8a'); F(m, -.1, -.045, -.03, -.03, .009); m.m('matte', '#b0c0c8'); F(m, -.06, -.01, .04, .03, .009)


@held
def s_case(m):
    """A battered suitcase."""
    m.m('leather', '#6a4a2c'); R(m, 0, 0, 0, .62, .42, .2, .03, 2)
    m.m('leather', '#3a2616')
    for x in (-.18, .18): B(m, x, -.002, 0, .04, .424, .206)
    m.tube([(-.08, .42, 0), (-.06, .47, 0), (.06, .47, 0), (.08, .42, 0)], .012, 6)
    m.m('gold', '#b09050')
    for x in (-.1, .1): B(m, x * 2.4, .36, .1, .04, .04, .01)


@held
def s_notes(m):
    for i in range(4):
        with m.at(i * .01, i * .002, 0, ry=i * .2 - .3): m.m('matte', ('#6a8a6a', '#8a6a9a', '#6a7aa0', '#a87a5a')[i]); B(m, 0, 0, 0, .15, .002, .075, bev=-1)


@prop
def s_bolt(m):
    """A heavy barrel bolt on the outside of a door, centred on the origin, facing +Z."""
    m.m('metal', '#9aa0a6'); B(m, 0, -.04, 0, .22, .08, .01); m.rod((-.1, 0, .025), (.12, 0, .025), .014, 10)
    m.rod((-.03, 0, .03), (-.03, -.06, .06), .008, 6); m.ball(-.03, -.065, .062, .014, 8)
    m.m('metal', '#70767c')
    for x in (-.07, .05): B(m, x, -.025, .02, .03, .05, .04)
