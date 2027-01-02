"""Props made by the london owner. Build: blender -b --python build_props.py -- london
Origin on the floor, front faces +Z."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'sets'))
from _south import *
import _south_cars as CARS_
import _south_rest as REST

P = {}
from shapes import label, toplabel, wrap as wraplabel

CARS = {}
HELD = set()


def prop(fn): P[fn.__name__] = fn; return fn
def held(fn): P[fn.__name__] = fn; HELD.add(fn.__name__); return fn


# ------------------------------------------------------------ traffic
@prop
def s_lorry(m): CARS_.lorry(m)


# ------------------------------------------------------------ sightseeing
@held
def s_camera(m):
    m.m('plastic', '#1c1c1c'); R(m, 0, 0, 0, .13, .075, .04, .008)
    with m.at(.01, .037, .02, rx=H90): m.m('metal', '#888888'); m.cyl(0, 0, 0, .025, .03, 12); m.m('gloss', '#101820'); m.cyl(0, .03, 0, .018, .002, 10)
    m.m('gloss', '#dddddd'); Q(m, -.055, .05, -.03, .065, .021)


@prop
def s_pigeon(m):
    m.m('matte', '#8a8e98'); m.ball(0, .12, 0, .07, 10, sz=1.7, sy=.95)
    m.m('matte', '#5a5e68')
    for sx in (-1, 1): m.ball(sx * .055, .13, -.03, .05, 8, sx=.4, sz=2.0, sy=.9)
    m.m('matte', '#4a6a62'); m.ball(0, .17, .08, .045, 8, sy=1.2)
    m.m('matte', '#6a6e78'); m.ball(0, .225, .1, .035, 8)
    m.m('matte', '#3a3c44'); m.extrude_x([(-.08, .13), (-.24, .09), (-.24, .08), (-.08, .1)], -.035, .035)
    m.m('matte', '#c8b090'); m.rod((0, .225, .13), (0, .218, .165), .008, 4, .002)
    m.m('matte', '#b05a50')
    for x in (-.025, .025): m.rod((x, 0, 0), (x, .07, 0), .007, 4)


@prop
def s_guard(m):
    """A sentry in scarlet and bearskin, stiff as a post."""
    red = '#b8141c'
    for sx in (-.1, .1):
        m.m('cloth', '#1a1c28'); m.cyl(sx, .08, 0, .07, .85, 10, .09); m.m('cloth', red); B(m, sx * 1.8, .15, 0, .012, .7, .03, bev=-1)
        m.m('gloss', '#0a0a0a'); R(m, sx, 0, .04, .12, .1, .28, .03)
        m.m('cloth', red); m.ball(sx * 2.2, 1.45, 0, .075, 8); m.rod((sx * 2.3, 1.45, 0), (sx * 2.6, .92, .03), .065, 8, .05)
        m.m('cloth', '#1a1c28'); m.cyl(sx * 2.6, .9, .03, .055, .09, 8)
        m.m('cloth', '#f0f0f0'); m.ball(sx * 2.6, .85, .03, .05, 8, sy=1.3)
        m.m('cloth', '#1a1c28'); B(m, sx * 1.8, 1.51, 0, .12, .02, .08)
    m.m('cloth', red)
    with m.at(sc=(1, 1, .62)): m.lathe([(0, .78), (.21, .78), (.165, 1.05), (.21, 1.38), (.2, 1.48), (.08, 1.54)], 16)
    m.m('cloth', '#1a1c28'); m.cyl(0, 1.52, 0, .07, .07, 12)
    m.m('gloss', '#f0f0f0')
    with m.at(sc=(1, 1, .64)): m.cyl(0, 1.02, 0, .175, .06, 16, caps=False)
    m.m('gold', '#d8b040'); B(m, 0, 1.02, .112, .07, .06, .01)
    for i in range(5):
        y = 1.13 + i * .075; z = (.175 + (y - 1.05) / .33 * .04) * .62 + .004
        for sx in (-.055, .055): m.ball(sx, y, min(z, .13), .013, 5)
    m.m('matte', '#d8a888'); m.ball(0, 1.67, .01, .095, 12, sy=1.2); m.ball(0, 1.66, .105, .018, 6)
    m.m('matte', '#2a1a14')
    for sx in (-.035, .035): m.ball(sx, 1.69, .095, .011, 5)
    B(m, 0, 1.615, .098, .04, .008, .006)
    m.m('gold', '#d8b040'); m.tube([(-.1, 1.74, .02), (-.06, 1.6, .07), (0, 1.585, .09), (.06, 1.6, .07), (.1, 1.74, .02)], .008, 4)
    m.m('fleece', '#141414')
    with m.at(0, 1.74, -.03, rx=-.1): m.lathe([(.1, 0), (.135, .02), (.155, .17), (.145, .35), (.08, .43), (0, .44)], 14)
    m.m('matte', '#f0f0f0'); m.ball(.15, 1.95, 0, .04, 6, sy=2)


# ------------------------------------------------------------ the office
@held
def s_keys(m):
    m.m('chrome', '#c0c0c0')
    with m.at(0, .005, 0, rx=H90): ring3(m, 0, 0, 0, .02, .003, 10, 4)
    for i in range(3):
        with m.at(0, .003, 0, ry=i * .5): m.m('gold', '#c8a850'); B(m, .045, 0, 0, .05, .004, .012, bev=-1)
    m.m('plastic', '#d02a20'); B(m, -.05, 0, 0, .06, .006, .03)


@held
def s_details(m):
    m.m('matte', '#f4f4f0'); B(m, 0, 0, 0, .21, .01, .3, bev=-1); m.m('matte', '#1c5a3a'); F(m, -.1, -.145, .1, -.1, .011)
    with m.at(0, .011, 0, rx=-H90): art(m, 'cottage', 0, -.02, .16, .11, 0)


@prop
def s_officephone(m): tel(m, 0, 0, 0, '#d8d0c0')


# ------------------------------------------------------------ the bedsit
@held
def s_letter(m):
    m.m('matte', '#e8eef4'); B(m, 0, 0, 0, .15, .004, .21, bev=-1); toplabel(m, 'letter', 0, .0045, 0, .15, .21)


@prop
def s_tv(m):
    crt(m, 0, 0, 0, .46, '#2a2a2c'); w = .46; label(m, 'screen', -.06 * w, w * .41, w * .75 * .35 + .028, w * .7, w * .82 * .72, lit=True)


@held
def s_toy(m):
    """An obviously plastic toy pistol."""
    m.m('plastic', '#e86a1a'); R(m, 0, .08, 0, .03, .04, .17, .006); 
    with m.at(0, 0, -.05, rx=-.2): R(m, 0, 0, 0, .028, .1, .045, .006)
    m.m('plastic', '#2a8ae0'); B(m, 0, .085, .09, .032, .03, .03)


@held
def s_rings(m):
    m.m('velvet', '#1a1a3a'); B(m, 0, 0, 0, .16, .03, .1)
    m.m('chrome', '#d0d0d8')
    for i in range(5): ring3(m, -.06 + i * .03, .04, 0, .012, .003, 10, 4)


def packet(m, c):
    m.m('gloss', c); B(m, 0, 0, 0, .055, .022, .088, bev=-1)
    if c == '#b01c1c': toplabel(m, 'cigs', 0, .0225, 0, .055, .088)
    else: m.m('matte', '#f0f0e8'); F(m, -.027, -.044, .027, -.01, .0225)


@held
def s_fags(m): packet(m, '#b01c1c')


@prop
def s_pile(m):
    r = random.Random(4)
    m.m('matte', '#3a2420'); heap(m, 0, 0, 0, .26, .13, 4, 8)
    for i in range(80):
        a = r.uniform(0, 6.28); d = r.random() ** .8 * .36; y = max(0, .17 * math.cos(min(1, d / .32) * H90))
        with m.at(math.cos(a) * d, y, math.sin(a) * d, ry=r.uniform(0, 6), rx=r.uniform(-.6, .6)): packet(m, r.choice(('#b01c1c', '#b01c1c', '#c8a040', '#1c4a8a', '#2a6a3a')))


@held
def s_can(m):
    m.m('metal', '#c0c0c0'); m.cyl(0, 0, 0, .033, .12, 12); wraplabel(m, 'can1', .0335, .008, .112, seg=12)
@prop
def s_fourpack(m):
    for i in range(4): can_(m, (i % 2) * .07 - .035, 0, (i // 2) * .07 - .035, '#c8a030', '#a01c1c')
    m.m('matte', '#a01c1c'); B(m, 0, .03, 0, .14, .07, .14, bev=-1)
@prop
def s_noodles(m):
    m.m('plastic', '#e8e0c0'); m.lathe([(0, 0), (.04, 0), (.055, .11), (.05, .11)], 12); m.m('plastic', '#d84a1a'); m.cyl(0, .04, 0, .047, .04, 12, .052, caps=False); m.m('matte', '#d8b060'); m.cyl(0, .09, 0, .05, .005, 12)
@prop
def s_fryup(m):
    plate_(m, 0, 0, 0, .13)
    m.m('matte', '#f4f0e4'); m.cyl(-.04, .01, 0, .045, .008, 10); m.m('gloss', '#f0a010'); m.ball(-.04, .018, 0, .018, 8, sy=.5)
    m.m('gloss', '#7a3a1a'); m.rod((.03, .022, -.06), (.05, .022, .05), .013, 6); m.rod((.06, .022, -.05), (.08, .022, .04), .013, 6)
    m.m('matte', '#c8501a'); heap(m, -.02, .01, .06, .035, .015, 2, 5)
@held
def s_chips(m):
    m.m('matte', '#e8e4d8'); m.lathe([(0, 0), (.03, 0), (.08, .1), (.075, .1)], 8); r = random.Random(1); m.m('matte', '#e8b84a')
    for i in range(12):
        with m.at(r.uniform(-.04, .04), .07, r.uniform(-.04, .04), rx=r.uniform(-.5, .5), rz=r.uniform(-.5, .5)): B(m, 0, 0, 0, .014, .07, .014, bev=-1)
@held
def s_passport(m):
    m.m('leather', '#6a1424'); R(m, 0, 0, 0, .09, .012, .125, .003); toplabel(m, 'passport', 0, .0125, 0, .09, .125)
@held
def s_bankbook(m):
    m.m('matte', '#1c3a7a'); B(m, 0, 0, 0, .1, .01, .14); m.m('matte', '#e8c040'); F(m, -.04, -.05, .04, -.03, .011)
@held
def s_slip(m):
    m.m('matte', '#f0d8d8'); B(m, 0, 0, 0, .12, .003, .15, bev=-1); toplabel(m, 'slip', 0, .0035, 0, .12, .15)
@prop
def s_mess(m):
    """Squatters' leavings."""
    r = random.Random(8)
    for i in range(8): can_(m, r.uniform(-.6, .6), 0, r.uniform(-.5, .5), '#c8a030', '#a01c1c', r.uniform(0, 6) if i % 2 else None)
    for i in range(3):
        with m.at(r.uniform(-.5, .5), i * .045, r.uniform(-.3, .3), ry=r.uniform(0, 3)): m.m('matte', '#d8c8a8'); B(m, 0, 0, 0, .34, .04, .34); m.m('matte', '#b02a20'); F(m, -.08, -.08, .08, .08, .041)
    m.m('cloth', '#3a4a6a'); heap(m, .5, 0, .4, .3, .15, 3); m.m('cloth', '#7a3a2a'); heap(m, -.5, 0, -.3, .25, .12, 5)


# ------------------------------------------------------------ the funeral and the deal
@prop
def s_catfood(m):
    plate_(m, 0, 0, 0, .09, '#c8d0d8'); m.m('matte', '#6a3a20'); heap(m, 0, .01, 0, .05, .025, 2, 6)
    can_(m, .15, 0, 0, '#b0b0b0', '#7a2a8a')
@prop
def s_wreath(m):
    r = random.Random(2)
    with m.at(0, .35, 0, rx=-.5):
        m.m('matte', '#2e5a2a'); ring3(m, 0, 0, 0, .25, .08, 18, 6)
        for i in range(28): a = i / 28 * 2 * PI; d = .25 + r.uniform(-.05, .05); m.m('matte', r.choice(('#f4f0e8', '#f4f0e8', '#f0d860', '#e8a0b0'))); m.ball(d * math.cos(a), d * math.sin(a), .07, .04, 6)
@prop
def s_order(m):
    m.m('matte', '#f4f0e8'); B(m, 0, 0, 0, .15, .006, .21, bev=-1); m.m('matte', '#222222'); F(m, -.005, -.06, .005, .0, .007); F(m, -.02, -.045, .02, -.035, .007)
@prop
def s_holdall(m):
    """A sealed sports holdall."""
    m.m('vinyl', '#1c2a4a'); cush(m, 0, 0, 0, .62, .32, .32, .5, 7, .006, 2)
    m.m('vinyl', '#c82a20')
    for sx in (-.315, .315): m.ball(sx * .98, .16, 0, .13, 10, sx=.15)
    m.m('matte', '#e8e8e8')
    for sz in (-1, 1): m.box(-.25, .14, sz * .165 - .006, .25, .18, sz * .165 + .006, bev=-1)
    m.m('metal', '#aaaaaa'); m.box(-.24, .325, -.008, .24, .335, .008, bev=-1)
    m.m('cloth', '#151515')
    for sz in (-1, 1): m.tube([(-.14, .2, sz * .16), (-.1, .42, sz * .04), (.1, .42, sz * .04), (.14, .2, sz * .16)], .015, 5)
    m.m('gold', '#c8a040'); B(m, .2, .29, .03, .03, .04, .015)


def bundle(m, c='note20'):
    m.m('matte', '#c8c0b0'); B(m, 0, 0, 0, .15, .04, .075, bev=-1); toplabel(m, c, 0, .0405, 0, .15, .075)
    for k in range(4):
        with m.at(ry=k * H90): label(m, 'edges', 0, .02, (.038 if k % 2 == 0 else .0755), .15 if k % 2 == 0 else .075, .04)
    m.m('matte', '#e8e0c8'); B(m, 0, -.001, 0, .03, .0425, .078, bev=-1)


@held
def s_bundle(m): bundle(m)
@prop
def s_cash(m):
    for i in range(8):
        with m.at((i % 4) * .17 - .25, (i // 4) * .04, (i // 4) * .02, ry=(i * .37) % .3 - .15): bundle(m, ('note20', 'note50')[i % 2])
@prop
def s_briefcase(m):
    """An open case lined with money."""
    m.m('leather', '#1c1a1a'); B(m, 0, 0, 0, .48, .08, .36)
    with m.at(0, .08, -.18, rx=-1.75): B(m, 0, 0, .18, .48, .03, .36); m.m('velvet', '#5a1a20'); F(m, -.22, .02, .22, .34, .031)
    for i in range(9):
        with m.at((i % 3) * .155 - .155, .06, (i // 3) * .1 - .1): bundle(m, ('note20', 'note50', 'note20')[i % 3])
@held
def s_cards(m):
    m.m('matte', '#f0f0f0'); B(m, 0, 0, 0, .065, .02, .09, bev=-1); toplabel(m, 'cards', 0, .0205, 0, .065, .09)
@held
def s_cig(m):
    m.m('matte', '#f0f0f0'); m.rod((0, .005, -.04), (0, .005, .04), .004, 5); m.m('matte', '#c88a40'); m.rod((0, .005, -.04), (0, .005, -.015), .0045, 5)
@held
def s_whisky(m):
    m.m('gloss', '#b86a1a'); m.cyl(0, 0, 0, .035, .04, 10); m.m('clear'); m.cyl(0, 0, 0, .038, .09, 10, caps=False)
@prop
def s_key(m):
    m.m('gold', '#c8a850'); B(m, 0, 0, 0, .06, .005, .015, bev=-1); m.m('plastic', '#e8a020'); B(m, -.07, 0, 0, .09, .012, .04)
    with m.at(-.07, .013, 0, rx=-H90): text(m, '309', 0, 0, 0, .02, .07, 'matte', '#111111', bold=.04)
@prop
def s_tolet(m):
    m.m('wood', '#8a7a60'); B(m, 0, 0, 0, .06, 2.4, .06)
    m.m('paint', '#1c5a3a'); B(m, .4, 1.7, 0, .8, .6, .02)
    for sg in (0, PI):
        with m.at(.4, 0, 0, ry=sg): label(m, 'tolet', 0, 2.0, .012, .8, .6)
@prop
def s_lockerdoor(m):
    """Door of locker 309, hinged at the origin and reaching along +X."""
    w, h = .58, .78
    m.m('paint', '#34507a'); m.box(.01, .01, -.03, w + .01, h + .01, 0)
    m.m('matte', '#16284a')
    for k in range(5): Q(m, .15, h - .11 - k * .035, w - .13, h - .095 - k * .035, .002)
    m.m('metal', '#b0b4b8'); m.box(w - .15, .29, 0, w - .05, .49, .01, skip='b')
    m.m('matte', '#e8c040'); Q(m, .18, .34, .38, .46, .002); text(m, '309', .28, .4, .004, .06, .17, 'matte', '#111111', bold=.04)


@prop
def s_casket(m):
    REST.casket(m); REST.spray(m, 0, .52, 0, 1.1, .5, n=46, seed=7)


@prop
def s_drape(m):
    """One half of the committal curtains, 2.2 m wide from x=0."""
    REST.curtain_(m, 2.2, 3.0, '#4a1a3a', 12)


@prop
def s_kitten(m):
    """A tabby kitten sitting up, for as long as the cast has none of its own."""
    fur, dark, pale = '#8a7458', '#4a3a2a', '#d8ccb8'
    m.m('fleece', fur); m.ball(0, .09, -.03, .075, 14, sy=1.2, sz=1.0); m.ball(0, .15, .02, .055, 12, sy=1.3)
    for sx in (-1, 1):
        m.ball(sx * .055, .06, -.04, .045, 10, sz=1.4)
        m.rod((sx * .028, .15, .05), (sx * .028, .015, .07), .017, 8, .015)
    m.m('fleece', pale); m.ball(0, .15, .055, .035, 10, sy=1.5, sz=.6)
    for sx in (-1, 1): m.ball(sx * .028, .014, .08, .019, 8, sy=.7, sz=1.3); m.ball(sx * .06, .014, .02, .02, 8, sy=.7, sz=1.5)
    m.m('fleece', dark)
    for i in range(4):
        yy = .05 + i * .03; rr = .075 * math.sqrt(max(0, 1 - ((yy - .09) / .09) ** 2)) + .002
        for sx in (-1, 1): m.ball(sx * rr * .97, yy, -.03, .008, 5, sx=.5, sy=1, sz=4)
    with m.at(0, .25, .04, rz=.12):
        m.m('fleece', fur); m.ball(0, 0, 0, .062, 14, sx=1.1, sy=.92)
        for sx in (-1, 1):
            with m.at(sx * .04, .04, 0, rz=-sx * .35): m.m('fleece', fur); m.cyl(0, 0, 0, .026, .05, 6, 0); m.m('matte', '#c89a90'); m.cyl(0, .005, .012, .014, .03, 5, 0)
        m.m('fleece', pale); m.ball(0, -.022, .05, .026, 10, sx=1.3, sy=.8)
        m.m('matte', '#c87a78'); m.ball(0, -.01, .075, .008, 6)
        for sx in (-1, 1):
            m.m('gloss', '#a8b040'); m.ball(sx * .026, .008, .052, .013, 8); m.m('gloss', '#0a0a0a'); m.ball(sx * .027, .008, .063, .006, 6, sy=1.6, sz=.5)
        m.m('fleece', dark)
        for x in (-.015, 0, .015): m.ball(x, .045, .035, .006, 5, sy=2.2, sz=.6)
    P = spline([(0, .03, -.1), (.1, .02, -.12), (.15, .02, -.02), (.1, .02, .08)], 5)
    for i in range(len(P) - 1): m.m('fleece', dark if i % 4 < 2 else fur); m.rod(P[i], P[i + 1], .016, 6)


@prop
def s_cashcase(m):
    """The buyer's open suitcase, packed with bundles. Lid hinged at -Z."""
    r = random.Random(6); w, d, h = .72, .48, .16
    m.m('leather', '#2a1c16'); R(m, 0, 0, 0, w, .03, d, .01)
    for a in ((-w / 2, -d / 2, w / 2, -d / 2 + .025), (-w / 2, d / 2 - .025, w / 2, d / 2), (-w / 2, -d / 2, -w / 2 + .025, d / 2), (w / 2 - .025, -d / 2, w / 2, d / 2)): m.box(a[0], 0, a[1], a[2], h, a[3], bev=.008)
    m.m('matte', '#6a6458'); m.box(-w / 2 + .02, .02, -d / 2 + .02, w / 2 - .02, h - .06, d / 2 - .02, skip='d', bev=-1)
    for i in range(4):
        for j in range(5):
            with m.at((i - 1.5) * .165, h - .06 + r.uniform(0, .012), (j - 2) * .085, ry=r.uniform(-.06, .06)): bundle(m, r.choice(('note20', 'note50', 'note20')))
    with m.at(0, h, -d / 2, rx=-1.8):
        m.m('leather', '#2a1c16'); R(m, 0, 0, d / 2, w, .05, d, .01)
        m.m('velvet', '#4a3a4a'); F(m, -w / 2 + .03, .03, w / 2 - .03, d - .03, .052)
        m.m('leather', '#1a120e'); F(m, -w / 2 + .03, .2, w / 2 - .03, .24, .055)
    m.m('gold', '#b09050')
    for x in (-.22, .22): B(m, x, h - .05, d / 2 + .005, .05, .04, .012)
    m.m('leather', '#1a120e'); m.tube([(-.08, .08, d / 2), (-.06, .08, d / 2 + .04), (.06, .08, d / 2 + .04), (.08, .08, d / 2)], .012, 6)


@prop
def s_hoteldoor(m):
    """A maroon hotel door, hinged at the origin and reaching along +X."""
    leaf_door(m, 1.0, 2.28, '#6a2a2c'); notice(m, .5, 1.6, .2, .26, z=.037)


# ------------------------------------------------------------ the getaway
def cloth_heap(m, c, rx=.6, rz=.5, h=.22, seed=1, mat='velvet'):
    """Rumpled bedding on the floor."""
    q = np.random.default_rng(seed); ph = q.uniform(0, 6, 8)
    U, V_ = np.meshgrid(np.linspace(-1, 1, 26), np.linspace(-1, 1, 30))
    d = np.maximum(np.abs(U), np.abs(V_)) * .7 + np.hypot(U, V_) * .25
    k = np.clip((1 - d) * 4, 0, 1)
    folds = np.abs(np.sin(U * 6 + V_ * 3 + ph[1])) * .45 + np.abs(np.sin(V_ * 8 - U * 4 + ph[2])) * .35 + np.sin(U * 15 + V_ * 11 + ph[3]) * .12
    y = h * k * (.3 + .8 * folds) + .01
    X = U * rx * (1 + .08 * np.sin(V_ * 4 + ph[0])); Z = V_ * rz * (1 + .06 * np.sin(U * 5 + ph[4]))
    m.m(mat, c); base = m.tint.copy()
    m.sheet(np.stack([X, y, Z], -1), (0, 1, 0), c=base * (.7 + .4 * np.clip(folds, 0, 1))[..., None])


@prop
def s_spread(m): cloth_heap(m, '#9a7228', .6, .95, .07, 3)
@prop
def s_sheet(m): cloth_heap(m, '#b8b0a8', .55, .95, .05, 8, 'linen')
@prop
def s_heap(m): cloth_heap(m, '#9a7228', .5, .45, .25, 11)
@prop
def s_coat(m): cloth_heap(m, '#2a2c30', .35, .3, .16, 5, 'tweed')


@prop
def s_wreckage(m):
    """Splintered drawers, a fallen picture and torn paper."""
    r = random.Random(12)
    for i in range(14):
        with m.at(r.uniform(-.8, .8), 0, r.uniform(-.7, .7), ry=r.uniform(0, 6.28), rx=r.uniform(-.08, .08)):
            m.m('wood', r.choice(('#4a2a1c', '#5a3424', '#8a6a48'))); B(m, 0, .01, 0, r.uniform(.04, .12), .02, r.uniform(.25, .7), bev=-1)
    with m.at(.3, 0, .2, ry=.6):  # a drawer pulled out
        m.m('wood', '#4a2a1c'); m.box(-.3, 0, -.2, .3, .02, .2, bev=-1)
        for a in ((-.3, -.2, .3, -.18), (-.3, .18, .3, .2), (-.3, -.2, -.28, .2), (.28, -.2, .3, .2)): m.box(a[0], 0, a[1], a[2], .16, a[3], bev=-1)
    with m.at(-.4, .03, -.3, ry=-.4, rx=-H90): frame_pic(m, 0, 0, .7, None, 'harbour', '#3a2a1c')
    papers(m, 0, .01, .1, 12, .7, 4)
    m.m('gloss', '#b8c0c8')
    for i in range(16):
        x, z, a = r.uniform(-.7, .7), r.uniform(-.6, .6), r.uniform(0, 6)
        m.face([(x, .012, z), (x + .08 * math.cos(a), .012, z + .08 * math.sin(a)), (x + .06 * math.cos(a + 1), .012, z + .06 * math.sin(a + 1))], (0, 1, 0))


@prop
def s_pubchair(m): chair_(m, ('wood', '#3e2014'), ('leather', '#4a1c18'), 'bar')


@prop
def s_ashtray(m):
    """A heavy glass ashtray heaped with ends."""
    r = random.Random(3)
    m.m('gloss', '#5a3a20'); m.lathe([(0, 0), (.08, 0), (.09, .035), (.07, .035), (.06, .012), (0, .012)], 16)
    for i in range(26):
        a = r.uniform(0, 6.28); d = r.uniform(0, .05); y = .016 + (1 - d / .06) * .025
        with m.at(math.cos(a) * d, y, math.sin(a) * d, ry=r.uniform(0, 6.28), rx=r.uniform(-.4, .4)):
            m.m('matte', '#c88a40'); m.rod((0, 0, -.015), (0, 0, .008), .0045, 5); m.m('matte', '#d8d4cc'); m.rod((0, 0, .008), (0, 0, .018), .0043, 5)


@prop
def s_share(m):
    """Spud's share: a carrier bag of bundles."""
    m.m('plastic', '#e8e4dc'); cush(m, 0, 0, 0, .4, .14, .3, .5, 6, .008, 4)
    r = random.Random(2)
    for i in range(6):
        with m.at((i % 2) * .17 - .085, .13 + (i // 4) * .04, ((i // 2) % 2) * .09 - .045, ry=r.uniform(-.2, .2)): bundle(m, ('note20', 'note50')[i % 2])


# the trappings of an ordinary life, for the litany on the bridge
@prop
def s_dryer(m):
    m.m('gloss', '#ecebe6'); R(m, 0, 0, 0, .6, .85, .6, .015)
    m.m('metal', '#b0b4b8'); disc(m, 0, .4, .303, .22, 24); m.m('gloss', '#20262c'); disc(m, 0, .4, .306, .17, 24)
    m.m('plastic', '#c8c8c4'); Q(m, -.28, .7, .28, .82, .303); m.m('plastic', '#333333'); disc(m, .18, .76, .306, .035, 12)
    for i in range(3): m.m('glow', ('#30a040', '#c08020', '#c03020')[i]); Q(m, -.2 + i * .06, .75, -.17 + i * .06, .77, .306)


@prop
def s_hifi(m):
    for i in range(3):
        y = i * .13; m.m('plastic', '#1c1c1e'); R(m, 0, y, 0, .44, .12, .3, .005)
        m.m('glow', '#2a8a60'); Q(m, -.15, y + .06, .02, y + .09, .152); m.m('metal', '#888888'); disc(m, .14, y + .06, .152, .03, 12)
        m.m('gloss', '#3a3a40'); Q(m, -.16, y + .02, .05, y + .05, .152)
    for sx in (-.36, .36):
        m.m('wood', '#3a2a20'); R(m, sx, 0, 0, .24, .42, .26, .005); m.m('matte', '#151515'); disc(m, sx, .14, .132, .09, 16); disc(m, sx, .32, .132, .04, 12)


@prop
def s_house(m):
    """A model of a starter home."""
    m.m('matte', '#4a7a3a'); B(m, 0, 0, 0, .8, .03, .7)
    m.m('brick', (1, .9, .85)); B(m, 0, .03, -.05, .5, .4, .36, skip='d')
    m.m('tiles', (1.3, .8, .7)); m.extrude_x([(-.26, .43), (.16, .43), (-.05, .6)], -.28, .28)
    m.m('brick'); B(m, .15, .5, -.1, .06, .14, .06)
    m.m('gloss', '#f0f0f0')
    for x in (-.14, .14): Q(m, x - .06, .28, x + .06, .38, .132)
    Q(m, .06, .1, .2, .22, .132); m.m('gloss', '#2a5a8a'); Q(m, -.18, .03, -.09, .22, .132)
    m.m('matte', '#9a968e'); F(m, -.18, .13, -.09, .35, .032)


@prop
def s_sofa(m): sofa_(m, 1.8, ('tweed', '#b8a888'), 3, col_=False, pillows=(('velvet', '#8a6a50'), ('linen', '#c8b898')))


@prop
def s_golf(m):
    with m.at(rx=-.15):
        m.m('vinyl', '#e8e4dc'); m.cyl(0, 0, 0, .12, .85, 14, .13); m.m('vinyl', '#2a4a8a'); m.cyl(0, .3, 0, .128, .3, 14, .13, caps=False)
        R(m, 0, .15, .13, .14, .4, .08, .02)
        for i in range(6):
            a = i * 1.05; x, z = .06 * math.cos(a), .06 * math.sin(a)
            m.m('chrome', '#c0c0c0'); m.rod((x, .8, z), (x * 1.6, 1.1 + (i % 3) * .04, z * 1.6), .007, 4)
            if i < 2: m.m('knit', ('#c02a2a', '#e0c020')[i]); m.ball(x * 1.6, 1.15, z * 1.6, .05, 8)
            else: m.m('chrome', '#c0c0c0'); B(m, x * 1.6 + .02, 1.1 + (i % 3) * .04, z * 1.6, .07, .04, .015)


@prop
def s_jumpers(m):
    for i, c in enumerate(('#7a2a2a', '#2a4a6a', '#c8b890', '#3a5a3a', '#8a6a8a')):
        with m.at(0, i * .06, 0, ry=(i % 3 - 1) * .12): m.m('knit', c); cush(m, 0, 0, 0, .36, .065, .3, .4, 5)


@prop
def s_tree(m):
    """A small Christmas tree."""
    m.m('plastic', '#8a1a1a'); m.cyl(0, 0, 0, .14, .2, 12, .17)
    m.m('matte', '#2a5a30')
    for i in range(4): m.cyl(0, .2 + i * .25, 0, .45 - i * .09, .5, 12, 0)
    r = random.Random(1)
    for i in range(18):
        t = r.uniform(.05, .85); a = r.uniform(0, 6.28); d = .42 * (1 - t) + .03
        m.m('glow', r.choice(('#c03020', '#c0a030', '#3060c0'))); m.ball(d * math.cos(a), .25 + t * 1.1, d * math.sin(a), .03, 6)
    m.m('glow', '#c8a030'); m.ball(0, 1.47, 0, .06, 6)


@prop
def s_ladder(m):
    for sx in (-.22, .22):
        m.m('metal', '#b8bcc0'); m.beam((sx, 0, .4), (sx, 1.8, 0), .04, .06); m.beam((sx, 0, -.4), (sx, 1.8, 0), .04, .05)
    for i in range(1, 6): t = i / 6; B(m, 0, t * 1.8, .4 * (1 - t), .44, .025, .1)
    m.m('plastic', '#d8a020'); B(m, 0, 1.78, 0, .5, .05, .25)


@prop
def s_tub(m):
    """A tub of low fat spread."""
    m.m('plastic', '#f0e8c0'); m.cyl(0, 0, 0, .07, .07, 16, .08); m.m('plastic', '#e8c020'); m.cyl(0, .07, 0, .085, .015, 16)
    m.m('matte', '#3a8a3a'); m.cyl(0, .02, 0, .074, .03, 16, .078, caps=False)


@held
def s_slung(m):
    """The holdall slung over a right shoulder. Origin at the wearer's upper chest; the strap runs from the fist over the shoulder to the bag."""
    import world
    from shapes import sweep, rrect
    with m.at(-.06, -.5, -.27, rz=-.25): world.bag(m, .56, .3, .26)
    m.m('cloth', '#8a201c')
    for dx, e in ((-.016, -.1), (.016, .1)):
        x = -.145 + dx
        sweep(m, spline([(x, .03, .16), (x, .09, .155), (x + .005, .15, .11), (x + .01, .18, .03), (x + .015, .17, -.06), (x + .03, .1, -.13), (x + .06, -.05, -.17), (-.06 + e - .07, -.24 - e * .25, -.27)], 5), rrect(.008, .03, .002, 1), up=(1, 0, 0))
