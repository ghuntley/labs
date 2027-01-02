"""Hand-held items. Origin at the grip, +Y up, +Z forward.
Grip styles tell the holder how to carry each one:
  upright  held round a vertical body (cups, bottles)
  flat     pinched at the lower edge, face toward +Z (paper, phones, cards)
  point    aimed along +Z (flashlight, stun gun)
  swing    long handle along +Y, head up (bat, crowbar)
  hang     carried by a handle, body below (bags)
  tray     balanced on the palm, horizontal
  palm     small thing resting in the hand
  wear     sits on the head, origin at the centre of the head"""
import math, random
import numpy as np
from bits import *

ITEMS = {}


def item(grip, r=.03, **kw):
    def deco(fn): ITEMS[fn.__name__.rstrip('_')] = (fn, dict(grip=grip, r=r, **kw)); return fn
    return deco


def curl(a=.01, b=0.): return lambda u, v: a * (u - .5) ** 2 * 4 + b * v ** 2


# ------------------------------------------------------------------ pocket things
@item('flat', .01)
def phone(p):
    with p.at(0, .03, 0):
        outline_solid(p, rrect(.062, .115, .009, 3), .011, .003, mat=M['gloss']('#1a1b1e'))
        outline_solid(p, rrect(.0635, .1165, .0095, 3), .005, .001, 1, mat=M['steel'])
        label(p, 'phone', (0, .004, .0058), .05, .082, rough=.1, ch=SCREEN)
        zcyl(p, [(0, 0), (.005, 0), (.005, .001), (0, .001)], 12, (0, -.047, .0055), mat=M['dark'])
        p.box((0, .051, .0057), (.012, .002, .001), 0, mat=M['black'])


@item('hang', .01)
def keys(p):
    ring(p, (0, 0, 0), .014, .0015, 'z', 16, 4, mat=M['steel'])
    for i, (a, c) in enumerate(((-.35, '#c8a860'), (.1, '#b8babc'), (.45, '#c8a860'))):
        with p.at(0, -.012, (i - 1) * .004, rz=a):
            p.m('steel', c)
            p.extrude(circle(.011, 12, 0, -.01), -.0012, .0012, holes=[circle(.003, 8, 0, -.004)])
            p.extrude([(-.004, -.018), (.004, -.018), (.004, -.03), (.002, -.034), (.004, -.038), (.002, -.042), (.004, -.046), (0, -.056), (-.004, -.052)], -.001, .001)
    with p.at(-.012, -.01, .008, rz=-.8):
        soft(p, (0, -.028, 0), (.03, .05, .012), .4, 5, mat=M['plastic']('#1c1c1e')); label(p, 'keys', (0, -.03, .0062), .02, .02)


@item('flat', .015)
def wallet(p):
    with p.at(0, .02, 0):
        outline_solid(p, rrect(.115, .09, .008, 3), .018, .005, mat=M['leather']('#4a2c1c'))
        for s in (1, -1): p.tube(np.c_[rrect(.104, .079, .006, 3), np.full(16, s * .0092)], .0007, 3, closed=True, mat=M['cloth']('#a08060'))
        p.box((.005, .046, 0), (.09, .012, .004), 0, mat=M['paper']('#a8b098'))


@item('flat', .005)
def cash(p):
    for i in range(4):
        with p.at(0, -.01, i * .0015, rz=-.5 + i * .3):
            sheet(p, .066, .156, None, nx=2, ny=4, bend=curl(.002, .01), col='#b8bca4', c=(0, .07, 0))
            r = R('bill'); U, Vv = np.meshgrid([0, .5, 1], np.linspace(0, 1, 5)); Z = curl(.002, .01)(U, Vv)
            G = np.stack([(U - .5) * .066, (Vv - .5) * .156 + .07, Z + .0004], -1)
            p.grid(G, out=(0, 0, 1), uv=uvf(r)(Vv, 1 - U), mat=lab(.7)); p.grid(G - [0, 0, .0008], out=(0, 0, -1), uv=uvf(r)(Vv, U), mat=lab(.7))


def brick(p, c=(0, 0, 0), R_=None):
    with p.at(c, R=np.eye(3) if R_ is None else R_):
        p.box((0, 0, 0), (.156, .066, .014), .001, mat=M['paper']('#b4b8a0'))
        label(p, 'billband', (0, 0, .0072), .155, .065, rough=.7); label(p, 'billband', (0, 0, -.0072), .155, .065, (0, 0, -1), rough=.7)
        p.box((0, 0, 0), (.031, .067, .0142), 0, mat=M['paper']('#dea83c'))


@item('flat', .015)
def cash_stack(p): brick(p, (0, .02, 0), rotZ(PI / 2))


@item('flat', .003)
def card(p):
    with p.at(0, .02, 0):
        p.extrude(rrect(.086, .054, .004, 2), -.0005, .0005, mat=M['gloss']('#1c2c50'))
        label(p, 'keycard', (0, 0, .0007), .084, .052, rough=.25)


@item('flat', .006)
def envelope(p):
    with p.at(0, .03, 0):
        soft(p, (0, 0, 0), (.22, .11, .01), .15, 6, mat=M['paper']('#d6b478'))
        label(p, 'envelope', (0, 0, .0052), .21, .102, rough=.8)


@item('flat', .003)
def receipt(p): sheet(p, .075, .2, 'receipt', nx=2, ny=10, c=(0, .07, 0), bend=lambda u, v: .012 * np.sin(v * 5) + .02 * v ** 3, col='#f4f2ec')


@item('flat', .003)
def ticket(p): sheet(p, .12, .06, 'ticket', nx=4, ny=2, c=(.02, .015, 0), bend=curl(.004), col='#e8c45a')


@item('flat', .003)
def paper(p): sheet(p, .21, .28, 'paper', nx=5, ny=7, c=(0, .1, 0), bend=lambda u, v: .015 * (u - .5) ** 2 * 4 + .03 * v ** 2 + .004 * np.sin(v * 9))


@item('flat', .01)
def clipboard(p):
    with p.at(0, .08, 0):
        outline_solid(p, rrect(.23, .32, .012, 3), .005, .0015, 1, mat=M['wood']('#8a6038'))
        p.box((0, -.012, .004), (.21, .28, .003), 0, mat=M['paper'])
        sheet(p, .21, .28, 'form', nx=3, ny=5, c=(0, -.012, .0058), bend=lambda u, v: .006 * (1 - v) ** 4 * u)
        p.m('chrome'); p.box((0, .135, .009), (.11, .03, .008), .003); p.cyl((-.05, .15, .012), (.05, .15, .012), .006, seg=8)
        p.tube([(-.03, .15, .012), (-.02, .175, .02), (.02, .175, .02), (.03, .15, .012)], .002, 4, smooth=3)


@item('flat', .03)
def book(p):
    with p.at(0, .06, 0):
        cv = M['cloth']('#1e463c')
        for s in (1, -1): p.box((.002, 0, s * .0165), (.16, .225, .004), .0015, mat=cv)
        p.box((.003, 0, 0), (.152, .215, .029), .001, mat=M['paper']('#e4dcc4'))
        with p.at(-.078, 0, 0, sc=(.5, 1, 1)): p.lathe([(.0185, -.1125), (.0185, .1125)], 10, a0=PI / 2, arc=PI, mat=cv)
        label(p, 'book', (.004, 0, .0188), .152, .216, rough=.6)


@item('flat', .01)
def notepad(p):
    with p.at(0, .05, 0):
        p.box((0, 0, -.005), (.13, .185, .003), .001, mat=M['card']('#8a7050')); p.box((0, 0, 0), (.128, .18, .008), .0005, mat=M['paper']('#f0e4a0'))
        label(p, 'notepad', (0, 0, .0043), .128, .18, rough=.8)
        for i in range(10): ring(p, (-.054 + i * .012, .09, 0), .007, .001, 'x', 10, 4, mat=M['dark'])


@item('point', .006)
def pen(p):
    zcyl(p, [(0, -.07), (.004, -.07), (.005, -.06), (.005, .05), (.001, .07)], 10, mat=M['gloss']('#1c3c8a'))
    zcyl(p, [(.0052, .0), (.0052, .04)], 10, mat=M['rubber']); zcyl(p, [(.0052, .045), (.0052, .05), (.0012, .07)], 10, mat=M['chrome'])
    p.box((0, .006, -.04), (.003, .002, .045), 0, mat=M['chrome'])


@item('point', .01)
def marker(p):
    zcyl(p, [(0, -.06), (.008, -.06), (.009, -.055), (.009, .03)], 12, mat=M['gloss']('#202022'))
    zcyl(p, [(.0092, -.04), (.0092, .02)], 12, mat=M['plastic']('#d8d8d8'))
    zcyl(p, [(.009, .03), (.007, .04), (.004, .045)], 12, mat=M['plastic']('#202022')); zcyl(p, [(.004, .045), (.003, .058), (0, .06)], 8, mat=M['matte']('#101010'))
    zcyl(p, [(0, -.075), (.0095, -.075), (.0105, -.07), (.0105, -.035), (.009, -.035)], 12, mat=M['gloss']('#202022'))


@item('wear', .01)
def shades(p):
    fr = M['gloss']('#141210'); lens = Mat('#1a1410', .05, .5)
    for s in (1, -1):
        P = fillet([(.008, .018), (.066, .02), (.068, -.004), (.052, -.024), (.022, -.022), (.01, -.004)], .01, 3) * [s, 1]
        with p.at(0, 0, .1, ry=s * .12):
            p.extrude(P, -.002, .002, .001, mat=lens)
            p.tube(np.c_[P, np.zeros(len(P))], .0028, 5, closed=True, mat=fr)
        p.tube([(s * .07, .012, .09), (s * .076, .012, .04), (s * .076, .008, -.03), (s * .07, -.015, -.05)], .0025, 5, smooth=3, mat=fr)
    p.tube([(-.01, .01, .1), (0, .015, .102), (.01, .01, .1)], .0025, 5, smooth=3, mat=fr)


@item('upright', .03)
def camera(p):
    with p.at(.03, .01, 0):
        p.box((0, 0, 0), (.1, .06, .024), .008, 2, mat=M['alu']('#b8bcc4'))
        p.box((-.04, 0, .012), (.014, .05, .006), .003, mat=M['rubber'])
        zcyl(p, [(.022, 0), (.022, .006), (.018, .007), (.018, .02), (.015, .021), (.015, .028), (.012, .028)], 20, (.015, 0, .011), mat=M['chrome'])
        zcyl(p, [(.012, .027), (0, .026)], 16, (.015, 0, .011), mat=Mat('#101820', .05, .6))
        p.box((-.025, .02, .0125), (.018, .008, .002), 0, mat=M['gloss']('#e8e8e0'))
        label(p, 'lcd', (.012, 0, -.0124), .058, .04, (0, 0, -1), rough=.1, ch=SCREEN)
        p.cyl((-.03, .03, 0), (-.03, .034, 0), .006, seg=10, mat=M['chrome'])
        with p.at(-.034, 0, -.012, ry=PI): zcyl(p, [(.007, 0), (.007, .0015), (0, .0015)], 12, mat=M['dark'])
        p.tube([(-.05, .01, 0), (-.07, -.03, 0), (-.065, -.1, .01), (-.055, -.04, .005), (-.05, .005, 0)], .002, 4, smooth=3, mat=M['cloth']('#222222'))


@item('flat', .015)
def pager(p):
    with p.at(0, .01, 0):
        p.box((0, 0, 0), (.065, .05, .02), .007, 2, mat=M['plastic']('#1e1f22'))
        label(p, 'pager', (0, .008, .0103), .045, .022, rough=.2, ch=SCREEN)
        for x in (-.015, 0, .015): p.box((x, -.014, .0105), (.009, .005, .003), .001, mat=M['plastic']('#707478'))
        p.box((0, 0, -.012), (.03, .04, .003), .001, mat=M['black'])


# ------------------------------------------------------------------ drinks and food
def liqueur(p):
    """Squat dark herbal liqueur, unlabelled. Base at y=0."""
    g = Mat('#16200f', .08, 0, 'none', 0)
    with p.at(sc=(1, 1, .62)):
        turned(p, [(0, 0), (.04, 0), (.048, .01), (.05, .06), (.05, .14), (.044, .165), (.02, .185), (.016, .2), (.016, .225)], 20, 3, mat=g)
    p.lathe([(.016, .21), (.0175, .212), (.0175, .245), (.016, .248), (0, .248)], 16, mat=M['plastic']('#c8641c', r=.35))
    p.lathe([(.0178, .214), (.0178, .218)], 16, mat=M['plastic']('#a04c14'))


@item('upright', .04)
def bottle(p):
    with p.at(0, -.09, 0): liqueur(p)


def beer_b(p, full=True):
    g = Mat('#4a2408', .08)
    p.lathe([(0, 0), (.026, 0), (.031, .008), (.031, .13)], 18, mat=g); turned(p, [(.031, .13), (.026, .155), (.014, .185), (.013, .225), (.0145, .228), (.013, .232)], 18, 3, mat=g)
    if full: p.lathe([(.015, .226), (.0155, .234), (.013, .237), (0, .237)], 14, mat=M['gold'])
    else: p.lathe([(.013, .232), (.01, .232), (.01, .21)], 12, mat=M['black'])
    wrap(p, 'beer', .0315, .04, .11, a0=PI * .1, arc=PI * .8, seg=12)
    p.lathe([(.0142, .19), (.0136, .215)], 14, mat=M['paper']('#962020', r=.4))


@item('upright', .031)
def beer(p):
    with p.at(0, -.08, 0): beer_b(p)


def champ_b(p, seg=20):
    g = Mat('#10241a', .08)
    p.lathe([(0, .01), (.03, 0), (.042, .004), (.045, .02), (.045, .15)], seg, mat=g); turned(p, [(.045, .15), (.038, .2), (.02, .25), (.016, .28), (.017, .3), (.015, .31)], seg, 3, mat=g)
    turned(p, [(.0225, .243), (.0172, .28), (.0182, .3), (.0165, .312), (.01, .318), (0, .318)], seg, 2, mat=M['gold'](r=.3))
    wrap(p, 'champ', .0456, .05, .13, a0=PI * .05, arc=PI * .9, seg=12, rough=.35)


@item('upright', .045)
def champagne(p):
    with p.at(0, -.1, 0): champ_b(p)


@item('upright', .024)
def shot_glass(p):
    with p.at(0, -.03, 0):
        prof = [(.02, 0), (.021, .004), (.026, .065)]
        vessel(p, prof, .003, 18, .016, GLASS)
        fill(p, prof, .05, .0035, 16, LIQ('#3a1c08'), .016)


@item('upright', .008)
def cocktail(p):
    with p.at(0, -.07, 0):
        p.lathe([(0, 0), (.035, 0), (.035, .003), (.006, .008), (.004, .02), (.004, .09), (.058, .15), (.055, .15), (0, .097)], 20, mat=GLASS)
        p.lathe([(0, .1), (.045, .14), (0, .14)], 18, mat=LIQ('#d8406a', .15))
        p.cyl((-.01, .12, 0), (.04, .175, .01), .0012, seg=4, mat=M['wood']('#c8a878')); p.ball((.018, .151, .006), .009, 10, mat=LIQ('#a01020', .2))
        p.cyl((-.02, .12, -.01), (-.04, .2, -.02), .0012, seg=4, mat=M['wood']('#c8a878'))
        with p.at(-.04, .195, -.02, rz=.25): p.lathe([(.04, 0), (0, .018)], 10, sharp=10, mat=M['paper']('#f0b030')); p.lathe([(0, .017), (.04, -.001)], 10, sharp=10, mat=M['paper']('#e09020'))


@item('upright', .04)
def coffee(p):
    with p.at(0, -.06, 0):
        p.lathe([(0, 0), (.03, 0), (.031, .003), (.043, .13), (.044, .133), (0, .133)], 20, mat=M['paper']('#f0ece4'))
        wrap(p, 'coffee', .0352, .04, .09, r1=.0398, rough=.8)
        p.lathe([(.045, .128), (.046, .138), (.04, .142), (.038, .15), (.03, .15), (.028, .146), (0, .146)], 20, mat=M['plastic']('#2a2a2c'))
        p.box((0, .1505, .03), (.012, .002, .005), 0, mat=M['black'])


@item('upright', .042)
def mug(p):
    with p.at(0, 0, .07):
        prof = [(.038, -.048), (.042, -.042), (.042, .048)]
        vessel(p, prof, .004, 20, .008, M['ceramic'])
        fill(p, prof, .035, .0045, 16, LIQ('#2a160a'), .0)
        wrap(p, 'muglogo', .0425, -.025, .03, a0=PI * .25, arc=PI * .5, seg=8, rough=.15)
        p.tube([(0, .03, -.04), (0, .03, -.065), (0, 0, -.075), (0, -.03, -.065), (0, -.03, -.04)], .007, 8, smooth=4, mat=M['ceramic'])


@item('upright', .033)
def water(p):
    with p.at(0, -.1, 0):
        prof = [(.028, 0), (.033, .01), (.033, .05), (.03, .06), (.033, .07), (.033, .14), (.028, .165), (.014, .19), (.013, .2)]
        p.lathe([(0, 0)] + prof, 18, mat=Mat('#cfe4f0', .05, g='glass'))
        fill(p, prof, .16, .003, 14, GLASS)
        wrap(p, 'water', .0335, .08, .125)
        p.lathe([(.015, .198), (.015, .214), (.013, .216), (0, .216)], 14, mat=M['plastic']('#2a6ac8'))


@item('upright', .035)
def juice(p):
    with p.at(0, -.06, 0):
        prof = [(.03, 0), (.031, .004), (.037, .14)]
        vessel(p, prof, .003, 18, .01, GLASS); fill(p, prof, .115, .0035, 16, LIQ('#f09018', .25), .01)
        with p.at(.036, .14, 0, R=rotX(PI / 2)): p.lathe([(0, -.004), (.025, -.004), (.025, .004), (0, .004)], 14, mat=M['food']('#f4a020', r=.4))


@item('upright', .033)
def soda(p):
    with p.at(0, -.06, 0):
        p.lathe([(0, .004), (.024, 0), (.033, .012)], 20, mat=M['alu']); p.lathe([(.033, .108), (.027, .12), (.027, .122), (.025, .122), (.025, .118), (0, .118)], 20, mat=M['alu'])
        wrap(p, 'soda', .033, .012, .108, rough=.25)
        p.box((0, .119, .005), (.012, .002, .02), 0, mat=M['steel'])


@item('upright', .008)
def glass_wine(p):
    with p.at(0, -.06, 0):
        bowl = [(.006, .1), (.03, .112), (.042, .14), (.04, .175), (.033, .21)]
        p.lathe([(0, 0), (.036, 0), (.036, .003), (.006, .01), (.004, .03), (.004, .095)] + bowl + [(.031, .21), (.038, .175), (.04, .14), (.028, .114), (0, .104)], 20, mat=GLASS)
        fill(p, bowl, .15, .003, 16, LIQ('#5a0a18', .08), .005)


@item('flat', .015)
def pizza(p):
    with p.at(0, -.02, 0):
        P = spline([(.004, .165), (.04, .09), (.075, .015), (.04, -.002), (0, -.006), (-.04, -.002), (-.075, .015), (-.04, .09), (-.004, .165)], 4, True)[:-1]
        puffy(p, P, .016, key='pizza', rough=.5)
        p.tube([(-.075, .012, 0), (-.04, -.004, 0), (0, -.008, 0), (.04, -.004, 0), (.075, .012, 0)], .012, 8, smooth=4, mat=M['food']('#c88840', r=.7))
        for x, y in ((0, .11), (-.025, .06), (.025, .065), (0, .03), (-.045, .03), (.045, .03)):
            for s in (1, -1):
                with p.at(x, y, s * .0075, ry=0 if s > 0 else PI): zcyl(p, [(.014, 0), (.013, .002), (0, .002)], 12, mat=M['food']('#a02a1c', r=.4))


@item('upright', .045)
def almonds(p):
    with p.at(0, -.06, 0):
        prof = [(.04, 0), (.046, .01), (.046, .1), (.036, .12), (.036, .13)]
        p.lathe([(0, 0)] + prof, 20, mat=GLASS)
        fill(p, prof, .095, .006, 14, M['food']('#9a6034', r=.6), .004)
        rng = random.Random(2)
        for i in range(26):
            a = rng.uniform(0, 6.28); y = rng.uniform(.015, .1); r = .039 if y < .095 else rng.uniform(0, .035)
            with p.at(r * math.cos(a), y, r * math.sin(a), ry=-a, rx=rng.uniform(0, 3)): p.ball((0, 0, 0), (.006, .012, .008), 6, mat=M['food'](rng.choice(['#a8683a', '#8a5028', '#b87848']), r=.6))
        wrap(p, 'almonds', .0466, .03, .085, a0=PI * .3, arc=PI * .4, seg=8)
        p.lathe([(.039, .125), (.039, .145), (.036, .148), (0, .148)], 20, mat=M['gold'](r=.3))


@item('flat', .02)
def steak(p):
    with p.at(0, .05, 0):
        P = spline([(-.1, 0), (-.08, .05), (-.02, .07), (.05, .06), (.1, .03), (.1, -.02), (.05, -.05), (-.01, -.04), (-.07, -.05)], 5, True)[:-1]
        puffy(p, P, .03, key='steak', rough=.35)
        p.tube([(-.03, .03, .015), (0, .0, .0155), (.0, -.03, .014)], .005, 6, smooth=3, mat=M['matte']('#e8dcc8'))


@item('point', .015)
def tongs(p):
    for s in (1, -1):
        with p.at(0, 0, -.08, rx=-s * .06):
            p.box((0, s * .006, .14), (.018, .003, .28), .001, mat=M['steel']); p.box((0, s * .007, .07), (.022, .008, .1), .003, mat=M['rubber'])
            p.ball((0, s * .006, .29), (.016, .005, .025), 10, mat=M['steel'])
    ring(p, (0, 0, -.085), .008, .002, 'x', 10, 4, mat=M['steel'])


@item('upright', .028)
def pepper(p):
    with p.at(0, -.1, 0):
        turned(p, [(0, 0), (.03, 0), (.032, .01), (.026, .06), (.022, .1), (.03, .14), (.03, .16), (.02, .175), (.03, .19), (.028, .215), (.012, .235), (0, .238)], 18, 3, mat=M['varnish']('#4a2a18'))
        p.lathe([(.006, .236), (.008, .245), (0, .25)], 10, mat=M['chrome']); p.lathe([(.0215, .172), (.0215, .178)], 16, mat=M['chrome'])


@item('tray', .01)
def cake_slice(p):
    with p.at(0, 0, .02):
        P = [(0, .07), (.045, -.04), (-.045, -.04)]
        for i, (y, c) in enumerate(((0, '#e8c890'), (.02, '#f4f0e8'), (.026, '#e8c890'), (.046, '#f4f0e8'), (.052, '#e8c890'), (.07, '#faf6f0'))):
            h = (.02, .006, .02, .006, .018, .012)[i]; p.slab(P, y, y + h, bev=.002 if i == 5 else 0, mat=Mat(c, .8, 0, 'grain'))
        p.box((0, .041, -.042), (.092, .082, .008), .003, mat=Mat('#faf6f0', .7, 0, 'grain')); p.ball((0, .09, -.02), .01, 10, mat=LIQ('#b01020', .2))


@item('flat', .01)
def candy(p):
    with p.at(0, .04, 0, rz=PI / 2):
        soft(p, (0, 0, 0), (.12, .045, .018), .3, 6, mat=M['gloss']('#e65a14'))
        label(p, 'candy', (0, 0, .0093), .1, .036, rough=.3); label(p, 'candy', (0, 0, -.0093), .1, .036, (0, 0, -1), rough=.3)
        for s in (1, -1): p.box((s * .066, 0, 0), (.018, .045, .002), 0, mat=M['gloss']('#e65a14'))


@item('flat', .006)
def gum(p):
    with p.at(0, .02, 0, rz=PI / 2):
        p.box((0, 0, 0), (.075, .022, .012), .002, mat=M['gloss']('#3ca06e'))
        label(p, 'gum', (0, 0, .0062), .072, .021, rough=.3); label(p, 'gum', (0, 0, -.0062), .072, .021, (0, 0, -1), rough=.3)
        p.box((.045, 0, 0), (.02, .018, .003), 0, mat=M['alu'])


def dish(p, r=.13, mat=None):
    k = r / .13
    p.lathe([(0, .004), (.07 * k, .004), (.075 * k, 0), (.08 * k, 0), (.085 * k, .006), (r, .02), (r, .023), (.085 * k, .011), (0, .01)], 28, mat=mat or M['ceramic'])


@item('tray', .01)
def plate(p):
    with p.at(0, 0, .1):
        dish(p); ring(p, (0, .019, 0), .115, .0015, 'y', 28, 3, mat=M['gold'])
        # breakfast
        for x, z in ((-.03, .02), (.03, .03)):
            blobmesh(p, (x, .013, z), (.035, .005, .03), .2, 3, int(x * 100), 12, M['food']('#f4f0e6', r=.3)); p.ball((x, .017, z), (.013, .007, .013), 10, mat=LIQ('#f0a010', .2))
        for i in range(3):
            with p.at(-.01 + i * .012, .016 + i * .002, -.045 + i * .012, ry=.3 + i * .2): p.box((0, 0, 0), (.09, .005, .018), .002, mat=M['food']('#8a3a22', r=.5))


@item('tray', .01)
def tray(p):
    with p.at(0, .01, .05):
        p.lathe([(0, 0), (.17, 0), (.19, .015), (.195, .018), (.19, .02), (.17, .006), (0, .006)], 32, mat=M['chrome'](r=.18))
        p.lathe([(.165, .0065), (0, .0065)], 28, mat=M['steel']('#c8c8c8', r=.35))
        for i in range(5):
            a = i * 2 * PI / 5 + .3
            with p.at(.1 * math.cos(a), .007, .1 * math.sin(a)):
                p.lathe([(0, 0), (.028, 0), (.028, .003), (.004, .01), (.003, .08), (.02, .11), (.026, .16), (.024, .21), (.022, .21), (.024, .16), (0, .1)], 12, mat=GLASS)
                p.lathe([(0, .105), (.018, .115), (.023, .17), (0, .17)], 10, mat=LIQ('#e8c870', .1))


@item('upright', .03)
def bottle_baby(p):
    with p.at(0, -.06, 0):
        prof = [(.026, 0), (.03, .008), (.028, .06), (.03, .11), (.026, .125)]
        p.lathe([(0, 0)] + prof, 18, mat=GLASS); fill(p, prof, .09, .003, 14, Mat('#f4f0e4', .3), .004)
        wrap(p, 'babybottle', .0305, .02, .1, a0=PI * .4, arc=PI * .2, seg=4)
        p.lathe([(.028, .12), (.03, .122), (.03, .14), (.022, .143)], 18, mat=M['plastic']('#8ac0e8'))
        turned(p, [(.022, .142), (.018, .155), (.008, .165), (.007, .178), (0, .183)], 14, 3, mat=Mat('#e8c890', .3))


# ------------------------------------------------------------------ keepsakes and casino
def jewel(p, c=(0, 0, 0), k=1.):
    with p.at(c, sc=k):
        ring(p, (0, 0, 0), .01, .0016, 'z', 24, 6, mat=M['gold'])
        p.lathe([(.002, .011), (.004, .014)], 8, mat=M['gold'])
        p.lathe([(0, .012), (.0045, .0165), (.003, .0185), (0, .0185)], 8, sharp=5, mat=Mat('#f0f6ff', .03, .9))
        for s in (1, -1): p.ball((s * .006, .0115, 0), .0018, 6, mat=Mat('#f0f6ff', .03, .9))


@item('palm', .01)
def ring_(p): jewel(p, (0, .015, 0), 1.8)


@item('palm', .03)
def ringbox(p):
    v = M['cloth']('#6a1020', r=.9)
    p.box((0, 0, 0), (.06, .03, .06), .006, 2, mat=v); p.box((0, .016, 0), (.05, .006, .05), .003, mat=M['cloth']('#f0e8dc'))
    with p.at(0, .015, -.03, rx=-1.75):
        p.box((0, .012, .03), (.06, .024, .06), .008, 2, mat=v); p.box((0, -.0005, .03), (.05, .003, .05), 0, mat=M['cloth']('#f0e8dc'))
    jewel(p, (0, .024, 0), 1.3)


@item('palm', .006)
def tooth(p):
    with p.at(0, .01, 0, sc=1.6):
        turned(p, [(0, -.012), (.0015, -.01), (.003, -.002), (.0035, .002)], 10, 3, mat=Mat('#d8c8a0', .4))
        with p.at(sc=(1.3, 1, .7)): turned(p, [(.0035, 0), (.0042, .004), (.004, .009), (.003, .0105), (0, .0105)], 12, 3, mat=Mat('#f4f0e4', .2))


@item('point', .011)
def cigar(p):
    zcyl(p, [(0, -.05), (.007, -.048), (.011, -.04), (.0115, .04)], 14, mat=M['leather']('#6a4024', r=.6))
    zcyl(p, [(.0118, -.025), (.0118, -.01)], 14, uv=R('cigarband'), mat=lab(.4))
    zcyl(p, [(.0115, .04), (.011, .052), (.006, .058), (0, .059)], 12, mat=M['matte']('#8a8680', l='foam'))


def loafer(p):
    """A small patent loafer along +Z, sole at y=0."""
    st = [(-.12, .012, .05), (-.11, .03, .062), (-.06, .034, .058), (0, .04, .068), (.05, .044, .052), (.1, .038, .04), (.125, .02, .032), (.132, .004, .025)]
    S = spline(st, 4); a = np.linspace(0, 2 * PI, 14, endpoint=False)
    G = np.array([np.c_[w * np.cos(a), .012 + (h - .012) * (.5 + .5 * np.sin(a)), np.full(14, z)] for z, w, h in S])
    p.solid(G, mat=M['gloss']('#120c0c', r=.12))
    O = np.array([(w + .003, z) for z, w, h in S] + [(-w - .003, z) for z, w, h in S[::-1]])
    p.slab(O[::2], .004, .014, bev=.002, mat=M['leather']('#2a1a14')); p.box((0, .006, -.085), (.06, .014, .06), .004, mat=M['leather']('#1a1210'))
    p.ball((0, .056, -.06), (.024, .01, .042), 12, mat=M['matte']('#3a1a14'))
    p.box((0, .066, .02), (.04, .006, .008), .002, mat=M['gold'])


@item('hang', .02)
def shoes(p):
    for s in (1, -1):
        with p.at(s * .05, -.13, -.03, rx=PI / 2 - .15, ry=s * .15): loafer(p)


@item('palm', .03)
def bracelet(p):
    with p.at(0, .02, 0, R=rotX(PI / 2 - .3)):
        wrap(p, 'wrist', .035, -.011, .011, seg=24, rough=.4)
        p.lathe([(.034, .011), (.034, -.011)], 24, mat=M['plastic']('#f0f0f0'))
        p.box((0, 0, -.036), (.015, .024, .005), .002, mat=M['plastic']('#3c82d2'))


@item('flat', .003)
def photo(p): sheet(p, .15, .1, 'photo', nx=4, ny=3, c=(0, .035, 0), bend=curl(.004), rough=.25, col='#f4f4f0')


@item('flat', .02)
def frame(p):
    with p.at(0, .1, 0):
        w, h, t = .24, .29, .025
        for x, y, a, b in ((0, h / 2 - t / 2, w, t), (0, -h / 2 + t / 2, w, t), (w / 2 - t / 2, 0, t, h - 2 * t + .002), (-w / 2 + t / 2, 0, t, h - 2 * t + .002)):
            p.box((x, y, 0), (a, b, .02), .006, 2, mat=M['gold'](r=.3))
        p.box((0, 0, -.004), (w - .03, h - .03, .008), 0, mat=M['card']('#6a5040'))
        label(p, 'portrait', (0, 0, .0005), w - 2 * t, h - 2 * t, rough=.15)


@item('wear', .01)
def cap(p):
    cl = M['cloth']('#1e2c5a')
    with p.at(0, .04, 0, sc=(1, .95, 1.15)):
        p.lathe([(.1, 0), (.1, .03), (.09, .065), (.065, .095), (.03, .11), (0, .112)], 24, smooth=2, mat=cl)
        p.lathe([(0, .108), (.06, .09), (.095, .03), (.096, 0)], 16, mat=M['cloth']('#141c3a'))
        p.ball((0, .113, 0), .01, 8, mat=cl)
        wrap(p, 'caplogo', .103, .015, .06, a0=PI * .3, arc=PI * .4, seg=8, r1=.096, rough=.9)
    a = np.linspace(-1.1, 1.1, 11)
    G = np.array([[[math.sin(t) * (.098 + k * .02), .045 - k * .012 - .02 * (t / 1.1) ** 2 * k, math.cos(t) * (.112 + k * .075)] for t in a] for k in (0, .5, 1)])
    p.grid(G, out=(0, 1, 0), mat=cl); p.grid(G - [0, .004, 0], out=(0, -1, 0), mat=M['cloth']('#141c3a'))


@item('flat', .005)
def calendar(p):
    with p.at(0, .14, 0):
        p.box((0, 0, 0), (.28, .37, .006), .001, mat=M['paper']); label(p, 'calendar', (0, 0, .0033), .28, .37, rough=.4)
        for i in range(14): ring(p, (-.13 + i * .02, .185, 0), .006, .001, 'x', 8, 3, mat=M['dark'])


@item('flat', .003)
def map_(p): sheet(p, .4, .3, 'map', nx=6, ny=4, c=(0, .1, 0), bend=lambda u, v: .02 * np.abs(((u * 3) % 2) - 1) + .01 * np.abs(v - .5), col='#e8dec4')


@item('palm', .02)
def chips(p):
    stack(p, (-.022, -.01, 0), 0, 8, seed=1); stack(p, (.022, -.01, .005), 2, 10, seed=2); stack(p, (0, -.01, -.035), 1, 6, seed=3)


@item('flat', .004)
def chip_(p): chip(p, (0, .02, 0), 4, .026, .0045, 20, rotX(PI / 2))


@item('palm', .015)
def dice(p):
    die(p, (-.012, .012, 0), .02, rotY(.4)); die(p, (.014, .012, .008), .02, rotY(1.1) @ rotX(PI / 2))


@item('flat', .005)
def cards(p):
    for i in range(5):
        with p.at(0, -.01, i * .0012, rz=.6 - i * .3): pcard(p, (0, .05, 0), i)


@item('upright', .012)
def lighter(p):
    p.box((0, 0, 0), (.026, .06, .013), .004, 2, mat=M['gloss']('#c8202a')); p.box((0, .036, 0), (.024, .014, .012), .002, mat=M['steel'])
    p.cyl((.004, .045, -.005), (.004, .045, .005), .005, seg=8, mat=M['dark']); p.box((-.007, .045, 0), (.008, .006, .01), .001, mat=M['black'])


# ------------------------------------------------------------------ bags and clothes
def handle(p, w, h, mat, r=.008, z=0, along='z'):
    pts = [(0, -h, -w / 2), (0, -h * .3, -w * .4), (0, 0, 0), (0, -h * .3, w * .4), (0, -h, w / 2)]
    pts = np.array(pts) + [z, 0, 0]
    if along == 'x': pts = pts[:, [2, 1, 0]]
    p.tube(pts, r, 6, smooth=4, mat=mat)


@item('hang', .015)
def suitcase(p):
    handle(p, .14, .04, M['leather']('#2a1c14'), .011)
    with p.at(0, -.22, 0):
        sh = M['plastic']('#7a2a24', r=.35)
        p.box((0, 0, 0), (.2, .36, .52), .035, 3, mat=sh)
        p.box((0, 0, 0), (.012, .364, .524), .005, mat=M['black'])
        for s in (1, -1):
            for z in (-.15, -.05, .05, .15): p.box((s * .1, 0, z), (.008, .26, .03), .004, mat=sh)
            for z in (-.24, .24):
                for y in (-.16, .16): p.ball((s * .085, y, z), .025, 8, mat=M['brass'])
        for z in (-.08, .08): p.box((0, .182, z), (.03, .012, .03), .004, mat=M['brass'])
        label(p, 'tag', (.106, .05, .2), .05, .075, (1, 0, 0))


def duffel_b(p, L=.55, r=.15, col='#3a4a3a', trim='#5a3a24', mat='cloth'):
    cl = M[mat](col); tr = M['leather'](trim)
    with p.at(0, -r - .1, 0):
        with p.at(sc=(1, .92, 1)):
            zcyl(p, [(0, -L / 2), (r * .7, -L / 2 + .005), (r * .95, -L / 2 + .04), (r, -L / 4), (r * 1.03, 0), (r, L / 4), (r * .95, L / 2 - .04), (r * .7, L / 2 - .005), (0, L / 2)], 20, smooth=2, mat=cl)
            for z in (-.12, .12): zcyl(p, [(r * 1.035, z - .018), (r * 1.035, z + .018)], 20, mat=tr)
            for s in (1, -1): zcyl(p, [(r * .99, s * (L / 2 - .07)), (r * .99, s * (L / 2 - .07) + .015)], 20, mat=tr)
        p.box((0, r * .95, 0), (.012, .006, L * .7), 0, mat=M['steel'])
        for s in (1, -1): p.tube([(s * r * .7, r * .65, -.12), (s * .03, r + .07, -.08), (s * .01, r + .1, 0), (s * .03, r + .07, .08), (s * r * .7, r * .65, .12)], .009, 6, smooth=4, mat=tr)
    p.cyl((0, 0, -.05), (0, 0, .05), .018, seg=10, bev=.005, mat=tr)


@item('hang', .018)
def duffel(p): duffel_b(p)


@item('hang', .018)
def money_bag(p):
    duffel_b(p, .5, .14, '#1c1c1e', '#2c2c2e', 'leather')
    with p.at(0, -.112, 0):
        p.ball((0, 0, 0), (.06, .02, .16), 12, mat=M['matte']('#080808'))
        for i, (z, a) in enumerate(((-.08, .3), (0, -.2), (.08, .5))): brick(p, ((i - 1) * .03, .03, z), rotY(PI / 2 + a) @ rotZ(.25 * (i - 1)) @ rotX(-.3))


@item('hang', .012)
def satchel(p):
    le = M['leather']('#9a5a2c'); dk = M['leather']('#6e3c1c')
    with p.at(0, -.3, 0):
        soft(p, (0, 0, 0), (.3, .22, .09), .25, 8, mat=le)
        soft(p, (0, .04, .035), (.305, .15, .035), .2, 8, mat=dk)
        p.box((0, -.035, .052), (.04, .06, .008), .003, mat=dk); p.box((0, -.05, .057), (.03, .03, .006), .003, mat=M['brass'])
        p.tube(np.c_[rrect(.28, .13, .02, 3, 0, .04), np.full(16, .0525)], .0012, 3, closed=True, mat=M['cloth']('#d8b888'))
        for s in (1, -1): ring(p, (s * .152, .08, 0), .012, .003, 'x', 10, 4, mat=M['brass'])
    strap(p, [(-.155, -.22, 0), (-.12, -.08, 0), (0, 0, 0), (.12, -.08, 0), (.155, -.22, 0)], .035, .005, up=(0, 0, 1), mat=dk)


@item('hang', .005)
def garment_bag(p):
    p.tube([(0, -.08, 0), (0, -.02, 0), (.02, 0, 0), (.015, .025, 0), (-.01, .025, 0), (-.02, .01, 0)], .003, 5, smooth=3, mat=M['chrome'])
    with p.at(0, -.6, 0):
        P = fillet([(-.29, -.5), (.29, -.5), (.29, .36), (.06, .52), (-.06, .52), (-.29, .36)], .05, 4)
        puffy(p, resample(np.vstack([P, P[:1]]), 40)[:-1], .09, mat=M['cloth']('#1c1e26'))
        p.box((0, -.05, .046), (.008, .85, .003), 0, mat=M['steel'])
        label(p, 'garment', (.12, .05, .0455), .16, .24, rough=.8)
        p.box((-.12, .25, .043), (.14, .08, .004), 0, mat=M['gloss']('#8090a0'))


@item('hang', .03)
def jacket(p):
    cl = M['cloth']('#262a34')
    blobmesh(p, (0, -.02, 0), (.06, .05, .05), .2, 3, 1, 10, cl)
    def warp(G):
        G = G.copy(); y = G[..., 1]; G[..., 0] *= 1 + .5 * (-y) ; G[..., 2] += .02 * np.sin(G[..., 0] * 40 + y * 8); return G
    soft(p, (0, -.3, 0), (.34, .56, .08), .4, 10, warp, cl)
    for s in (1, -1):
        p.tube([(s * .1, -.08, 0), (s * .17, -.25, .03), (s * .15, -.5 - s * .04, .05)], [.05, .045, .04], 10, smooth=4, mat=cl)
        p.cyl((s * .15, -.5 - s * .04, .05), (s * .15, -.52 - s * .04, .05), .036, seg=10, mat=M['cloth']('#d8d8e0'))
    p.extrude([(-.06, -.08), (.06, -.08), (0, -.3)], .04, .05, mat=M['cloth']('#5a2030'))
    for y in (-.36, -.44): p.ball((.02, y, .05), .01, 6, mat=M['gloss']('#111111'))


@item('flat', .05)
def pillow(p):
    with p.at(0, .15, 0):
        P = rrect(.6, .4, .05, 4); puffy(p, resample(np.vstack([P, P[:1]]), 40)[:-1], .16, mat=M['cloth']('#eeeae2'))


@item('upright', .025)
def bouquet(p):
    p.lathe([(.022, -.08), (.026, 0), (.03, .06)], 12, mat=M['cloth']('#f4f0f4', r=.4))
    turned(p, [(.03, .05), (.07, .1), (.11, .14), (.08, .19), (0, .21)], 14, 2, mat=M['matte']('#3e6a34'))
    for i in range(9):
        a = i * 2.4; p.cyl((.015 * math.cos(a), -.07, .015 * math.sin(a)), (.025 * math.cos(a), -.14, .025 * math.sin(a)), .004, seg=4, mat=M['matte']('#4a7a3a'))
    cols = ['#f6f0ea', '#f0b8c0', '#f6f0ea', '#e890a0', '#f8e0c0']
    n = 19
    for i in range(n):
        t = (i + .3) / n; a = i * 2.4; el = math.acos(1 - t * .85); d = V(math.sin(el) * math.cos(a), math.cos(el), math.sin(el) * math.sin(a))
        c = V(0, .11, 0) + d * .105; col = rgb(cols[i % 5])
        with p.at(c, R=basis(d)):
            p.ball((0, 0, 0), (.036, .028, .036), 9, mat=Mat(col * .82, .6))
            p.lathe([(.044, 0), (.034, .02), (.014, .03)], 8, a0=i, sharp=20, mat=Mat(col, .6))
            p.lathe([(.03, -.015), (.044, 0)], 8, a0=i, mat=Mat(col * .8, .6))
            p.lathe([(.024, .024), (.016, .036), (0, .038)], 7, a0=i * 2, sharp=20, mat=Mat(col * .93, .6))
            p.ball((0, .036, 0), (.008, .005, .008), 6, mat=Mat(col * .7, .6))
    for i in range(10):
        a = i * .63 + .2; d = V(math.cos(a), .3, math.sin(a))
        with p.at(V(0, .12, 0) + d * .1, R=look(d)): p.ball((0, 0, .015), (.024, .004, .04), 6, mat=M['matte']('#3a6a30', r=.5))
    for s in (1, -1): strap(p, [(0, .02, .03), (s * .025, -.05, .04), (s * .035, -.11, .04)], .018, .002, mat=M['cloth']('#f4f0f4', r=.4))


@item('upright', .05)
def teddy(p):
    f = M['felt']('#a8744a', l='carpet'); l = M['felt']('#d8b890')
    with p.at(0, -.05, .03):
        p.ball((0, 0, 0), (.07, .085, .06), 14, mat=f); p.ball((0, -.01, .04), (.045, .055, .03), 10, mat=l)
        p.ball((0, .12, 0), (.065, .058, .058), 14, mat=f); p.ball((0, .105, .05), (.028, .022, .022), 10, mat=l)
        p.ball((0, .113, .072), (.01, .007, .006), 8, mat=M['gloss']('#1a100c'))
        for s in (1, -1):
            p.ball((s * .048, .165, 0), (.024, .024, .012), 10, mat=f); p.ball((s * .024, .132, .052), .007, 8, mat=M['gloss']('#0a0a0a'))
            p.tube([(s * .05, .04, 0), (s * .09, .0, .03), (s * .095, -.02, .05)], [.025, .024, .02], 8, smooth=2, mat=f)
            p.tube([(s * .04, -.06, 0), (s * .055, -.08, .07)], .03, 8, mat=f); p.ball((s * .055, -.08, .075), (.03, .03, .015), 8, mat=l)
            p.ball((s * .02, .065, .05), (.02, .013, .008), 8, mat=M['cloth']('#c02030'))


@item('hang', .03)
def rope(p):
    m = M['cloth']('#b89a68', l='knit')
    for i in range(6):
        a = np.linspace(0, 2 * PI, 20, endpoint=False); o = (i - 2.5) * .012
        P = np.c_[np.sin(a) * (.11 + .01 * math.sin(i)), -.16 + np.cos(a) * (.16 + .008 * (i % 3)), np.full(20, o) + .01 * np.sin(a * 2 + i)]
        p.tube(P, .009, 6, closed=True, mat=m)
    for k in range(4): ring(p, (-.02 + k * .013, 0, 0), .04, .008, 'x', 12, 5, mat=m)
    p.tube([(.02, -.02, .03), (.06, -.2, .05), (.04, -.4, .04)], .009, 6, smooth=4, mat=m)


# ------------------------------------------------------------------ tools
@item('swing', .016)
def bat(p):
    with p.at(0, -.12, 0):
        turned(p, [(0, 0), (.022, 0), (.024, .01), (.014, .025), (.014, .2), (.02, .4), (.031, .58), (.033, .78), (.028, .83), (0, .835)], 16, 3, mat=M['varnish']('#c89a60', r=.3))
        p.lathe([(.0155, .03), (.0155, .25)], 14, mat=M['rubber'])
        wrap(p, 'batlogo', .0335, .6, .64, a0=PI * .2, arc=PI * .6, seg=8)


@item('swing', .013)
def crowbar(p):
    pts = [(0, -.15, .02), (0, -.13, 0), (0, .5, 0), (0, .58, .01), (0, .62, .06), (0, .59, .11), (0, .54, .12)]
    p.sweep(spline(pts, 5), circle(.012, 6), mat=M['paint']('#a82020'))
    with p.at(0, .53, .12, rx=.2): p.box((0, 0, 0), (.03, .05, .006), .002, mat=M['steel'])
    with p.at(0, -.165, .03, rx=-.6): p.box((0, 0, 0), (.028, .05, .006), .002, mat=M['steel'])


@item('point', .018)
def taser(p):
    y = M['plastic']('#e0b81c'); k = M['black']
    with p.at(0, 0, 0, rx=-.25): p.box((0, 0, 0), (.032, .11, .048), .01, 2, mat=k)
    p.box((0, .07, .04), (.036, .05, .17), .01, 2, mat=y)
    p.box((0, .07, .14), (.04, .056, .04), .006, 2, mat=k)
    for s in (1, -1):
        label(p, 'taser', (s * .0183, .07, .05), .06, .03, (s, 0, 0))
        p.box((s * .01, .07, .161), (.01, .03, .004), 0, mat=M['steel'])
    p.tube([(0, .045, .02), (0, .015, .03), (0, .015, .07), (0, .045, .08)], .005, 5, smooth=3, mat=k)
    p.box((0, .035, .045), (.006, .02, .008), .002, mat=k); p.box((0, .098, .0), (.01, .008, .02), .002, mat=k)


def cuff(p, c, R_):
    with p.at(c, R=R_):
        p.torus(.036, .005, 20, 6, arc=PI * 1.7, a0=.5, mat=M['steel'])
        p.box((.03, 0, -.02), (.03, .012, .035), .004, mat=M['steel'])


@item('hang', .01)
def cuffs(p):
    cuff(p, (0, -.01, 0), rotX(PI / 2)); cuff(p, (.01, -.12, .005), rotX(PI / 2) @ rotZ(.5) @ rotY(.4))
    for i in range(3): ring(p, (.005, -.055 - i * .012, 0), .006, .002, 'z' if i % 2 else 'x', 8, 4, mat=M['steel'])


@item('upright', .025)
def radio(p):
    p.box((0, 0, 0), (.058, .12, .034), .007, 2, mat=M['plastic']('#1e1f22', r=.6))
    label(p, 'radioface', (0, 0, .0173), .046, .1)
    p.cyl((-.016, .06, 0), (-.016, .17, 0), .007, .005, seg=8, mat=M['rubber']); p.cyl((.014, .06, 0), (.014, .075, 0), .008, seg=10, mat=M['black'])
    p.box((-.03, .01, 0), (.006, .03, .016), .002, mat=M['rubber']); p.ball((0, .062, .008), .004, 6, mat=lamp('#ff3020'))


@item('point', .017)
def flashlight(p):
    zcyl(p, [(0, -.1), (.016, -.1), (.018, -.095), (.016, -.08), (.016, .08), (.026, .12), (.027, .16), (.024, .162)], 16, mat=M['dark']('#2a2c30', r=.35))
    zcyl(p, [(.0165, -.06), (.0165, .05)], 16, mat=M['rubber'])
    zcyl(p, [(.024, .158), (0, .155)], 16, mat=lamp('#fff4d8'))
    p.box((0, .017, .06), (.01, .006, .016), .002, mat=M['rubber'])


@item('point', .015)
def remote(p):
    with p.at(0, 0, .04):
        p.box((0, 0, 0), (.05, .02, .19), .008, 2, mat=M['plastic']('#1e1e21'))
        label(p, 'remote', (0, .0103, 0), .042, .17, (0, 1, 0), (0, 0, 1), rough=.4)


@item('hang', .015)
def extinguisher(p):
    with p.at(0, -.5, 0):
        red = M['enamel']('#c01818')
        p.lathe([(0, 0), (.06, 0), (.07, .015), (.07, .36)], 20, mat=red); turned(p, [(.07, .36), (.06, .4), (.025, .43), (.02, .44)], 20, 3, mat=red)
        p.lathe([(.071, 0), (.071, .03)], 20, mat=M['black'])
        wrap(p, 'extlabel', .0706, .14, .3, a0=PI * .25, arc=PI * .5, seg=10)
        p.cyl((0, .43, 0), (0, .47, 0), .018, seg=10, mat=M['brass'])
        p.beam((0, .47, .02), (0, .5, -.1), .02, .012, .003, mat=M['black']); p.beam((0, .48, .02), (0, .53, -.09), .018, .01, .003, mat=M['steel'])
        p.tube([(0, .46, .02), (0, .45, .09), (0, .3, .1), (0, .12, .09)], .009, 6, smooth=4, mat=M['rubber'])
        p.cyl((0, .14, .09), (0, .06, .09), .012, .022, seg=10, mat=M['black'])
        xcyl(p, [(.015, 0), (.015, .01), (0, .01)], 12, (.018, .455, 0), mat=M['ceramic'])
