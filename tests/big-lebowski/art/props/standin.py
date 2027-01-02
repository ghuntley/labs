"""Stand-ins for the shared props and vehicles named in the contract. props/look.py replaces them."""
from propkit import *


def P(name, held=True): return prop(name=name, held=held)


@P('ball')
def _(m):
    m.m('gloss', '#5a2a8a'); m.ball(0, .108, 0, .108, 16); m.m('matte', '#050505')
    for x, z in ((-.015, .02), (.015, .02), (0, -.03)): m.ball(x, .212, z, .012, 6)


@P('pin', False)
def _(m):
    m.m('gloss', '#f0ece4'); m.lathe([(0, 0), (.03, 0), (.06, .11), (.05, .18), (.024, .26), (.032, .33), (.02, .375), (0, .381)], 12)
    m.m('gloss', '#b01818'); m.cyl(0, .25, 0, .026, .02, 12, caps=False)


@P('drink')
def _(m): m.m('clear'); m.cyl(0, 0, 0, .04, .1, 12); m.m('matte', '#d8c0a0'); m.cyl(0, .005, 0, .036, .07, 12)


@P('beer')
def _(m): m.m('gloss', '#5a3010'); m.lathe([(0, 0), (.03, 0), (.03, .14), (.013, .19), (.013, .23), (0, .23)], 10)


@P('coffee')
def _(m): m.m('ceramic', '#f0f0e8'); m.cyl(0, 0, 0, .04, .09, 12); m.m('gloss', '#2a1408'); m.cyl(0, .085, 0, .036, .006, 12)


@P('sarsaparilla')
def _(m): m.m('gloss', '#3a1a0a'); m.lathe([(0, 0), (.03, 0), (.03, .13), (.013, .18), (.013, .21), (0, .21)], 10)


@P('carton')
def _(m): m.m('matte', '#f0f0f0'); m.cbox(0, 0, 0, .07, .19, .07); m.m('matte', '#3060b0'); m.cbox(0, .06, 0, .072, .06, .072)


@P('bottle_k')
def _(m): m.m('gloss', '#2a1408'); m.lathe([(0, 0), (.04, 0), (.04, .18), (.015, .24), (.015, .28), (0, .28)], 10); m.m('matte', '#d8b040'); m.cyl(0, .05, 0, .041, .09, 10, caps=False)


@P('bottle_v')
def _(m): m.m('gloss', '#c8d8e0'); m.lathe([(0, 0), (.04, 0), (.04, .2), (.015, .25), (.015, .3), (0, .3)], 10)


@P('bag')
def _(m): m.m('leather', '#5a3a24'); m.rbox(-.14, 0, -.12, .14, .26, .12, .08, 2); m.m('leather', '#2a1a10'); m.tube([(-.06, .25, 0), (0, .32, 0), (.06, .25, 0)], .01, 5)


@P('case')
def _(m): m.m('metal', '#a8a8a8'); m.cbox(0, 0, 0, .46, .34, .11); m.m('matte', '#111111'); m.cbox(0, .34, 0, .12, .03, .02)


@P('ringer')
def _(m): m.m('leather', '#6a4a2a'); m.cbox(0, 0, 0, .46, .34, .13); m.m('leather', '#3a2a1a'); m.cbox(0, .34, 0, .12, .03, .02)


@P('cellphone')
def _(m): m.m('plastic', '#2a2a2a'); m.cbox(0, 0, 0, .06, .2, .04); m.cyl(.02, .2, 0, .005, .08, 5)


@P('beeper')
def _(m): m.m('plastic', '#1a1a1a'); m.cbox(0, 0, 0, .05, .07, .02)


@P('handset')
def _(m): m.m('plastic', '#c8b898'); m.cbox(0, 0, 0, .05, .2, .05)


@P('sheet')
def _(m): m.m('matte', '#f0eee6'); m.cbox(0, 0, 0, .21, .28, .003)


@P('envelope')
def _(m): m.m('matte', '#c8a870'); m.cbox(0, 0, 0, .24, .3, .02)


@P('clipboard')
def _(m): m.m('wood', '#8a6a4a'); m.cbox(0, 0, 0, .23, .32, .01); m.m('matte', '#f0f0f0'); m.box(-.1, .02, .005, .1, .28, .008)


@P('pistol')
def _(m): m.m('metal', '#2a2a2a'); m.cbox(0, .08, .04, .03, .035, .18); m.cbox(0, 0, -.02, .03, .1, .045)


@P('parcel')
def _(m): m.m('matte', '#c8c4b8'); m.cbox(0, 0, 0, .15, .15, .45)


@P('crowbar')
def _(m): m.m('metal', '#6a2a20'); m.rod((0, -.1, 0), (0, .7, 0), .012, 6); m.rod((0, .7, 0), (0, .75, .08), .012, 6)


@P('bat')
def _(m): m.m('oak', '#c8a070'); m.box(-.05, .2, -.02, .05, .8, .02); m.rod((0, -.05, 0), (0, .2, 0), .016, 6)


@P('sword')
def _(m): m.m('chrome', '#c0c0c0'); m.box(-.02, .15, -.004, .02, .85, .004); m.m('matte', '#111111'); m.cyl(0, -.05, 0, .016, .2, 6)


@P('shears')
def _(m):
    m.m('chrome', '#c0c0c0')
    for s in (-1, 1):
        with m.at(rz=s * .2): m.box(-.03, 0, -.005, .03, 1.0, .005)
        m.m('gloss', '#b01818'); m.tube([(s * .1 + .08 * math.cos(a), -.15 + .1 * math.sin(a), 0) for a in np.linspace(0, 2 * PI, 13)], .02, 5); m.m('chrome', '#c0c0c0')


@P('mallet')
def _(m): m.m('oak'); m.rod((0, -.05, 0), (0, .3, 0), .014, 6); m.m('metal', '#555555'); m.cbox(0, .28, 0, .04, .04, .12)


@P('coffeecan')
def _(m): m.m('gloss', '#b02020'); m.cyl(0, 0, 0, .075, .17, 14); m.m('plastic', '#2040a0'); m.cyl(0, .17, 0, .077, .01, 14)


@P('urn')
def _(m): m.m('gold', '#a08050'); m.lathe([(0, 0), (.07, 0), (.06, .03), (.1, .15), (.05, .25), (.06, .28), (0, .32)], 14)


@P('groceries')
def _(m): m.m('matte', '#b08a5a'); m.cbox(0, 0, 0, .28, .36, .18)


@P('carrier', False)
def _(m): m.m('plastic', '#c8b8a0'); m.rbox(-.2, 0, -.3, .2, .36, .3, .04); m.m('matte', '#111111'); m.box(-.14, .05, .3, .14, .3, .305)


@P('rugroll')
def _(m): m.m('carpet', '#8a2a24'); m.rod((0, 0, -1.1), (0, 0, 1.1), .16, 12)


@P('rug', False)
def _(m):
    with m.use('rug'): m.quad((-1.2, .012, 1.6), (1.2, .012, 1.6), (1.2, .012, -1.6), (-1.2, .012, -1.6), [(0, 0), (1, 0), (1, 1), (0, 1)])


@P('rug2', False)
def _(m):
    with m.use('rug', (.8, .9, 1.3)): m.quad((-1.4, .012, 1.9), (1.4, .012, 1.9), (1.4, .012, -1.9), (-1.4, .012, -1.9), [(1, 0), (0, 0), (0, 1), (1, 1)])


@P('shades')
def _(m):
    m.m('gloss', '#3a2410')
    for s in (-1, 1): m.cbox(s * .033, 0, 0, .055, .04, .008)


@P('phones')
def _(m):
    m.m('plastic', '#222222'); m.tube([(.09 * math.cos(a), .1 * math.sin(a), 0) for a in np.linspace(0, PI, 9)], .006, 4)
    m.m('matte', '#d07020')
    for s in (-1, 1): m.ball(s * .09, 0, 0, .03, 8)


@P('record')
def _(m): m.m('matte', '#202020'); m.cbox(0, 0, 0, .31, .31, .006); m.m('matte', '#c02020'); m.box(-.1, .1, .003, .1, .2, .004)


@P('remote')
def _(m): m.m('plastic', '#1a1a1a'); m.cbox(0, 0, 0, .05, .02, .18)


@P('burger')
def _(m): m.m('matte', '#c89050'); m.ball(0, .04, 0, .055, 10, sy=.7)


@P('wallet')
def _(m): m.m('leather', '#3a2a1a'); m.cbox(0, 0, 0, .11, .09, .02)


@P('cash')
def _(m): m.m('matte', '#7a9a70'); m.cbox(0, 0, 0, .15, .01, .07)


@P('pencil')
def _(m): m.m('paint', '#d8a020'); m.cyl(0, 0, 0, .004, .17, 6)


@P('brush')
def _(m): m.m('wood'); m.cyl(0, 0, 0, .008, .25, 6); m.m('matte', '#c02060'); m.ball(0, .27, 0, .02, 6)


@P('trident')
def _(m):
    m.m('gold', '#c0a040'); m.rod((0, -.8, 0), (0, 1.0, 0), .015, 6); m.rod((-.12, 1.0, 0), (.12, 1.0, 0), .015, 6)
    for x in (-.12, 0, .12): m.rod((x, 1.0, 0), (x, 1.3, 0), .012, 6, .002)


@P('tumbleweed', False)
def _(m):
    m.m('bark', '#8a7050'); r = random.Random(3)
    for i in range(26):
        a, b = r.uniform(0, 6.3), r.uniform(0, 3.1)
        with m.at(0, .4, 0, ry=a, rx=b): m.tube([(.38 * math.cos(t) * r.uniform(.8, 1.05), .38 * math.sin(t), r.uniform(-.05, .05)) for t in np.linspace(0, 4, 8)], .008, 3)


@P('powerchair', False)
def _(m):
    m.m('leather', '#2a2420'); m.cbox(0, .42, 0, .5, .1, .5); m.cbox(0, .5, -.25, .5, .6, .1)
    m.m('chrome', '#b0b0b0')
    for s in (-1, 1): m.cbox(s * .28, .68, 0, .05, .04, .4); m.rod((s * .26, .2, -.2), (s * .26, .7, -.2), .015); m.rod((s * .26, .2, .2), (s * .26, .7, .2), .015)
    m.m('rubber', '#151515')
    for s in (-1, 1):
        m.rod((s * .28, .25, -.15), (s * .34, .25, -.15), .25, 14); m.rod((s * .24, .1, .3), (s * .28, .1, .3), .1, 10)


@P('plank', False)
def _(m): m.m('oak', '#c8a878'); m.cbox(0, 0, 0, .9, .04, .09)


@P('marmot')
def _(m): m.m('fleece', '#c8b090'); m.ball(0, .07, 0, .07, 10, sz=2.6); m.ball(0, .1, .2, .05, 8)


for n, spec in {
    'torino': dict(L=5.3, W=2.0, H=1.35, paint='#6a7a50', hood=1.8, boot=1.2, rake=.7, rear=.8, boxy=.5, chrome=True, wr=.34),
    'beetle': dict(L=4.0, W=1.55, H=1.5, paint='#4a78b0', hood=1.0, boot=.8, rake=.5, rear=.9, boxy=.1, chrome=True),
    'vette': dict(L=4.5, W=1.8, H=1.18, belt=.8, paint='#b01818', hood=1.6, boot=.8, rake=.7, rear=.7, boxy=.2),
    'stretch': dict(L=7.5, W=1.95, H=1.45, paint='#101012', hood=1.6, boot=1.3, rake=.65, rear=.6, boxy=.6, chrome=True, wr=.34),
    'wvan': dict(L=5.0, W=2.0, H=2.05, belt=1.1, paint='#c8c0a8', hood=.8, boot=.08, rake=.5, rear=.08, boxy=.85, van=True, wr=.35),
    'squad': dict(L=5.3, W=1.95, H=1.42, paint='#18181a', hood=1.5, boot=1.2, rake=.6, rear=.55, boxy=.7, wr=.34),
    'taxi': dict(L=5.3, W=1.95, H=1.42, paint='#d8a820', hood=1.5, boot=1.2, rake=.6, rear=.55, boxy=.7, wr=.34),
    'roadster': dict(L=4.0, W=1.7, H=1.25, paint='#c01818', hood=1.3, boot=.7, rake=.6, rear=.6, boxy=.3),
    'sedan': dict(L=4.9, W=1.85, H=1.4, paint='#7a6a58', hood=1.4, boot=1.1, rake=.65, rear=.6, boxy=.6),
    'sedan2': dict(L=4.6, W=1.8, H=1.4, paint='#3a5a7a', hood=1.3, boot=1.0, rake=.7, rear=.6, boxy=.5),
}.items():
    stock_car(n, **spec)
    if n == 'torino':
        stock_car('torino_wreck', **{**spec, 'paint': '#5e6a48'})   # after the crash and the crowbar
        stock_car('torino_burnt', **{**spec, 'paint': '#1c1a18'})
    if n == 'vette': stock_car('vette_wreck', **{**spec, 'paint': '#901414'})
    if n == 'roadster': stock_car('roadster_wreck', **{**spec, 'paint': '#a01414'})


@P('boombox')
def _(m):
    m.m('plastic', '#2a2a2e'); m.cbox(0, 0, 0, .5, .24, .12); m.m('metal', '#888888')
    for s in (-1, 1): m.rod((s * .15, .11, .06), (s * .15, .11, .065), .08, 12)


@P('soda')
def _(m): m.m('clear'); m.cyl(0, 0, 0, .04, .14, 12, .045); m.m('gloss', '#3a1a0a'); m.cyl(0, .005, 0, .037, .11, 12, .041)


@P('pancakes', False)
def _(m):
    m.m('ceramic', '#f0f0e8'); m.cyl(0, 0, 0, .13, .015, 16); m.m('matte', '#c8904a')
    for i in range(4): m.cyl(0, .015 + i * .018, 0, .09, .016, 14)


@P('menu')
def _(m): m.m('gloss', '#a03030'); m.cbox(0, 0, 0, .24, .34, .01)


@P('tape')
def _(m): m.m('plastic', '#202020'); m.cbox(0, 0, 0, .1, .065, .015)


@P('photo')
def _(m): m.m('gloss', '#c8b8a0'); m.cbox(0, 0, 0, .1, .14, .003)


@P('notepad', False)
def _(m): m.m('matte', '#f4f0e4'); m.cbox(0, 0, 0, .12, .015, .18)
