"""Crafted versions of the props seen indoors: luggage, tableware, food and the enchanted furniture."""
from furnish import *
import fiona_room

GILT = '#c8a450'


def suitcase(k, c):
    with k.use('hide', c): soft(k, 0, 0, 0, .8, .55, .28, .04, 2, .008, 2)
    with k.use('hide', '#3a2418'):
        k.box(0, .01, 0, .805, .53, .012, b=0)
        for s in (-.22, .22): soft(k, s, -.004, 0, .05, .558, .3, .01, 1)
        k.tube(spline([(-.1, .55, 0), (-.08, .63, 0), (.08, .63, 0), (.1, .55, 0)], 3), .016, 6)
    with k.use('brass', '#b89448'):
        for sx in (-1, 1):
            for y in (-.003, .49): soft(k, sx * .37, y, 0, .07, .064, .29, .02, 1)
            fbox(k, sx * .22, .36, .148, .065, .06, .01); k.box(sx * .1, .545, 0, .03, .02, .04, b=0)
        fbox(k, 0, .44, .142, .06, .05, .01)


def mail(k):
    for i in range(28):
        y = i * .011; r = .16 * (1 - i / 40)
        with k.at(k.r.uniform(-r, r), y, k.r.uniform(-r, r), k.r.uniform(0, 6), rx=k.r.uniform(-.12, .12)):
            with k.use('paper', k.vary(k.r.choice(['#e0d4b8', '#d0c098', '#c0b090', '#e8e0d0']), .08)): k.box(0, 0, 0, .24, .01, .15, b=0, skip='b')
            if i > 14 and i % 2 == 0: printf(k, 'letter' if i % 4 else 'notice', 0, .012, 0, .23, .14)


def plant(k): fernpot(k, 0, 0, 0, 1.0, dead=True)


def food(k, v):
    if v == 0:
        with k.use('glaze', '#c0301e'): revolve(k, smooth([(0, -.1), (.09, -.08), (.13, 0), (.1, .08), (0, .09)], 2), n=20, lobes=6, amp=.05)
        with k.use('food', '#4a7a2a'):
            for i in range(5): a = i * TAU / 5; leafblade(k, (0, .095, 0), (math.cos(a) * .08, .085, math.sin(a) * .08), .015)
    elif v == 1:
        with k.at(0, -.08, 0, sc=(1, 1.2, 1.3)): loaf(k, .13)
    elif v == 2:
        with k.use('glaze', '#a85a28'): loft(k, spline([(0, 0, -.14), (0, 0, -.06), (0, 0, .05), (0, 0, .15)], 3), [.04, .11, .09, .03], n=12, C=lambda t, q, G: np.repeat(mottle(G, 30, .2)[..., None], 3, -1))
        with k.use('bone', '#e8dcc0'): k.rod((0, 0, .13), (0, 0, .26), .022, n=6); k.ball(.015, 0, .27, .03, n=6); k.ball(-.015, 0, .27, .03, n=6)
    else: grapes(k, 0, .14, 0, 1.8, '#5a2458', 14)


def taco(k):
    charger(k, 0, 0, 0, .2, n=24)
    for s in (-.07, .07):
        with k.at(s, .012, 0):
            G = np.array([[(math.sin(a) * .035, .1 - math.cos(a) * .1, z) for a in np.linspace(-1.7, 1.7, 9)] for z in np.linspace(-.1, .1, 7)])
            for i, z in enumerate(np.linspace(-.1, .1, 7)): G[i, :, 1] = np.maximum(G[i, :, 1], .1 - math.sqrt(max(0, .0101 - z * z)))
            with k.use('crust', '#d8a848'): k.grid(G); k.grid(G, flip=True)
            with k.use('food', '#6a3a20'): k.ball(0, .06, 0, .025, 1, 3, 8)
            with k.use('food', '#6a9a30'): k.blob(0, .1, 0, .035, (.8, .6, 2.4), .35, 3, sub=1)
            with k.use('glaze', '#c03020'):
                for z in (-.05, .01, .05): k.box(k.r.uniform(-.01, .01), .11, z, .022, .022, .022, b=0, yaw=z * 20)


def pie(k):
    with k.at(0, -.05, 0):
        with k.use('crust', '#c8904a'): revolve(k, [(0, 0), (.14, 0), (.18, .08), (.19, .1), (.16, .1)], n=40, lobes=20, amp=lambda t: .03 if t > .4 else 0)
        with k.use('icing', '#f4ece0'): revolve(k, smooth([(.165, .09), (.14, .14), (.08, .17), (.03, .2), (0, .22)], 2), n=32, lobes=8, amp=.08, twist=1.5)
        with k.use('glaze', '#b01020'): k.ball(0, .22, 0, .03, n=8)


def lobster(k):
    with k.at(0, 0, -.03), detail(.6): lobster_(k, .95)


def dish_lobster(k):
    platter(k, 0, 0, 0, .2, .3); garnish(k, 0, .015, 0, .14, .22, 10)
    with k.at(0, .012, -.02), detail(.6): lobster_(k, .7)


def dish_oysters(k):
    charger(k, 0, 0, 0, .2, n=24)
    with k.at(0, .01, 0): oysters(k, 6, .11); put(k, 'lemon', 0, 0, 0, h=.08)


def roast(k):
    platter(k, 0, 0, 0, .26, .32); garnish(k, 0, .015, 0, .19, .24, 12)
    with k.at(0, .012, -.03): fowl(k, 1.2)


def pig(k):
    with k.at(0, .22, 0): suckling(k, 1.15)


def escargot(k):
    charger(k, 0, 0, 0, .18, n=24)
    for i in range(6):
        a = i * TAU / 6
        with k.at(math.cos(a) * .1, .04, math.sin(a) * .1, -a):
            with k.use('glaze', k.vary('#8a6a48', .15)):
                loft(k, [(.03 * (1 - t * .8) * math.cos(t * 9), .03 * (1 - t * .8) * math.sin(t * 9), t * .03) for t in np.linspace(0, 1, 12)], lambda t: .022 * (1 - t * .8), n=6, up=(0, 0, 1),
                     C=lambda t, q, G: (.8 + .3 * np.sin(t * 40))[..., None] * np.ones(3))
            with k.use('food', '#6a8a30'): k.ball(.03, 0, -.005, .016, n=6)


def bowl(k):
    charger(k, 0, 0, 0, .19, n=24)
    with k.use('pewter', '#c0c0c4'): turn(k, [(0, .01), (.06, .01), (.07, .02), (.12, .05), (.15, .1), (.145, .102), (.115, .058), (0, .03)], n=24, sub=2)
    with k.use('gold', GILT): k.torus(0, .1, 0, .149, .005, 24, 4)
    with k.use('glaze', '#a87a40'): k.cyl(0, .082, 0, .132, .004, n=20)
    with k.use('food', '#e8c840'): k.cyl(.04, .086, .02, .03, .008, n=12)
    with k.use('food', '#4e7a2a'):
        for i in range(5): leafblade(k, (-.04, .088, -.02), (-.04 + math.cos(i * 1.3) * .04, .092, -.02 + math.sin(i * 1.3) * .04), .01, .003)


def cutlery_(k, v):
    kind, L = (('fork', .17), ('spoon', .22), ('fish', .22), ('knife', .18))[v]
    with k.at(sc=(1.25, 1.3, 1)): cutlery(k, kind, 0, 0, 0, 0, L)


def jelly(k):
    charger(k, 0, 0, 0, .2, n=24)
    with k.at(0, .01, 0): jelly_(k, .14, '#48a858')


def googly(k, y, z, d=.15, r=.09):
    for s in (-1, 1):
        with k.use('gloss', '#f4f0e8'): k.ball(s * d, y, z, r, 1.2, .6, 12)
        with k.use('gloss', '#1a1410'): k.ball(s * d, y, z + r * .5, r * .45, 1.2, .5, 8)


def wardrobe(k):
    with detail(.7): fiona_room.armoire(k, 1.5, 2.3, .7)
    googly(k, 1.7, .44, .3)


def armchair(k):
    with k.use('cloth', '#a8486a'):
        soft(k, 0, .16, 0, 1.0, .2, .9, .06, 2); soft(k, 0, .33, .07, .66, .16, .74, .06, 2, .02, 2)
        with k.at(0, .2, -.33, rx=-.12): soft(k, 0, 0, 0, .92, .98, .22, .1, 2, .03, 2)
        for s in (-1, 1):
            soft(k, s * .41, .16, .02, .2, .46, .86, .07, 2)
            loft(k, [(s * .42, .62, -.38), (s * .42, .63, .1), (s * .43, .62, .46)], [.1, .12, .12], n=10)
    with k.use('gold', GILT):
        for sx in (-1, 1):
            for sz in (-1, 1): cabriole(k, sx * .4, sz * .35, .18, .035, sx, sz)
    googly(k, .88, -.27, .14, .08)


def lamp(k):
    with k.use('gold', GILT):
        k.lathe([(0, 0), (.25, 0), (.25, .04), (.12, .08), (.05, .14)], n=16); turned(k, 0, .12, 0, 1.3, .05, 'spindle', 10)
    with k.use('ember', '#b08860'):
        revolve(k, [(.38, 1.3), (.3, 1.55), (.22, 1.8)], n=40, lobes=20, amp=.025, C=lambda t, a, G: ramp((1.2, 1.1, 1), (.8, .7, .7), t))
        k.lathe([(.21, 1.8), (.37, 1.3)], n=18)
    with k.use('satin', GILT): k.torus(0, 1.3, 0, .385, .012, 20, 4); k.torus(0, 1.8, 0, .225, .01, 16, 4)
    googly(k, 1.52, .32, .1, .06)


def footstool(k):
    with k.use('cloth', '#7458a0'): soft(k, 0, .2, 0, .8, .28, .6, .1, 2, .03, 3)
    with k.use('satin', GILT): k.tube([(x, .27, z) for x, z in rrect(.8, .6, .1, 3)], .012, 4, closed=True)
    with k.use('gold', GILT):
        for sx in (-1, 1):
            for sz in (-1, 1): cabriole(k, sx * .3, sz * .2, .23, .035, sx, sz)
    googly(k, .36, .3, .12, .06)


def tiara(k):
    with k.use('silver', '#e0e0e8'):
        k.torus(0, .02, 0, .09, .008, 24, 5)
        for i in range(-3, 4):
            a = i * .38; h = .1 - abs(i) * .02
            with k.at(math.sin(a) * .09, .02, math.cos(a) * .09, a):
                k.tube(spline([(-.016, 0, 0), (-.012, h * .5, 0), (0, h, 0), (.012, h * .5, 0), (.016, 0, 0)], 2), .004, 4, cap=False); k.ball(0, h, 0, .007, n=5)
                with k.use('glaze', '#d04080' if i == 0 else '#6090d0'): k.ball(0, h * .45, 0, .014 if i == 0 else .008, n=6)


def plush(k):
    red = '#a83a30'
    with k.use('plush', red):
        loft(k, spline([(0, .02, 0), (0, .12, 0), (0, .24, .01), (0, .33, .03)], 3), [.08, .16, .13, .08], n=14)
        k.ball(0, .4, .04, .12, n=14); loft(k, spline([(0, .39, .08), (0, .38, .17), (0, .375, .23)], 3), [.085, .075, .05], [.07, .06, .045], 12)
        loft(k, spline([(0, .08, -.1), (.15, .05, -.25), (.28, .06, -.15)], 4), lambda t: .07 * (1 - t) + .01, n=8)
        for s in (-1, 1):
            k.ball(s * .12, .06, .1, .06, .8, 1.3, 10); loft(k, [(s * .11, .25, .04), (s * .15, .2, .1), (s * .13, .17, .15)], [.04, .035, .03], n=8)
            with k.at(s * .1, .25, -.08, s * .6): k.prism([(0, 0), (s * .22, .15), (s * .2, 0), (s * .12, .02), (s * .1, -.06)], -.012, .012, b=.006)
            with k.use('plush', '#e0c890'): loft(k, [(s * .06, .48, 0), (s * .08, .54, -.02), (s * .09, .58, -.05)], [.025, .015, .002], n=6)
    with k.use('plush', '#d89a60'):
        k.ball(0, .16, .09, .11, 1.2, .7, 12)
        for i in range(4): k.lathe([(.03, 0), (0, .06)], 0, .3 - i * .07, -.1 - i * .015, 5)
    googly(k, .44, .14, .05, .025)


def musicbox(k):
    with k.use('painted', '#e0c0cc'):
        soft(k, 0, .02, 0, .3, .12, .22, .012, 1)
        with k.at(0, .14, -.11, rx=-1.8):
            soft(k, 0, 0, .11, .3, .03, .22, .01, 1)
            with k.use('pewter', '#c8ccd4'): k.face((-.12, -.002, .03), (.24, 0, 0), (0, 0, .16))
    with k.use('cloth', '#a8506a'): k.face((-.135, .142, .095), (.27, 0, 0), (0, 0, -.19))
    with k.use('gold', GILT):
        fbox(k, 0, .07, .11, .05, .04, .01); k.box(0, .125, 0, .306, .012, .226, b=0)
        for sx in (-1, 1):
            for sz in (-1, 1): k.ball(sx * .12, .012, sz * .08, .016, n=6)
    with k.use('satin', '#e08aa8'): revolve(k, [(.045, .14), (.03, .17), (.01, .21)], n=16, lobes=8, amp=.1)
    with k.use('wax', '#f0d0b8'): k.cyl(0, .2, 0, .01, .03, n=6); k.ball(0, .245, 0, .017, n=8)


def purse(k):
    with k.use('hide', '#7a5232'): revolve(k, smooth([(0, 0), (.12, .01), (.16, .1), (.12, .2), (.05, .26), (.09, .33), (.07, .34)], 2), n=20, lobes=8, amp=lambda t: .03 + .2 * max(0, t - .4))
    with k.use('rope', '#b89860'): k.torus(0, .26, 0, .058, .012, 12, 4); k.tube(spline([(.05, .26, .02), (.1, .2, .1), (.12, .12, .14)], 3), .008, 4)


PROPS = {'suitcase': lambda k: suitcase(k, '#8a5a34'), 'suitcase1': lambda k: suitcase(k, '#5a6a3a'), 'suitcase2': lambda k: suitcase(k, '#7a3a3a'),
         'mail': mail, 'plant': plant, 'taco': taco, 'pie': pie, 'lobster': lobster, 'roast': roast, 'pig': pig, 'escargot': escargot, 'bowl': bowl, 'jelly': jelly,
         'wardrobe': wardrobe, 'armchair': armchair, 'lamp': lamp, 'footstool': footstool, 'tiara': tiara, 'plush': plush, 'musicbox': musicbox, 'purse': purse,
         'oysters': dish_oysters, 'lobsterdish': dish_lobster}
for _v in range(4):
    PROPS['food' + (str(_v) if _v else '')] = lambda k, v=_v: food(k, v)
    PROPS['cutlery' + (str(_v) if _v else '')] = lambda k, v=_v: cutlery_(k, v)
