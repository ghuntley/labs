"""Static set pieces and hand props modelled in Blender."""
from body import *

GOLD, STEEL, IRON, BLACK, CHINA, MAHOG, OAK = '#c8a050', '#9a9ea2', '#2e3034', '#1a1a1a', '#f2efe8', '#4a2418', '#6a4a30'
MODELS = {}


def prop(ao=.3, ground=True, rays=12, lod=.35):
    def deco(fn):
        def make():
            m = Model(fn.__name__); m.opts = dict(ao_dist=ao, rays=rays, ground=ground, lod=lod, path=os.path.join(WORK, 'props', fn.__name__ + '.bin'))
            fn(m); return m
        MODELS[fn.__name__] = make; return fn
    return deco


def legs4(m, w, d, h, r=.03, c=MAHOG, k='wood', turned=True):
    for sx in (-1, 1):
        for sz in (-1, 1):
            g = lathe([(r * .6, 0), (r * .8, h * .1), (r * .6, h * .5), (r * 1.2, h * .8), (r, h)], 8) if turned else cyl(r, h, 8)
            m.add(g.move(sx * w / 2, 0, sz * d / 2), c, k)


# ------------------------------------------------------------ hand props
def _cup(m, c=(0, 0, 0), tea='#5a2e14'):
    c = V(c)
    m.add(lathe([(.0, 0), (.03, 0), (.07, .012), (.072, .016), (.03, .006), (.001, .006)], 18).move(c), CHINA, 'plastic')
    m.add(lathe([(.022, .006), (.03, .015), (.042, .045), (.045, .065), (.042, .065), (.038, .045), (.001, .02)], 18).move(c), CHINA, 'plastic')
    m.add(cyl(.04, .002, 16, y0=.055).move(c), tea, 'lens', 0)
    m.add(torus(.045, .002, 18, 4).move(c + V(0, .065, 0)), GOLD, 'metal')
    m.add(torus(.016, .004, 10, 5, 200).rot(0, 0, 90).rot(0, 0, -100).move(c + V(.045, .04, 0)), CHINA, 'plastic')


def _pot(m, c=(0, 0, 0)):
    c = V(c)
    m.add(lathe([(.05, 0), (.08, .03), (.09, .07), (.07, .12), (.04, .14), (.045, .145), (.02, .165), (.012, .17), (.015, .185), (.001, .19)], 18).move(c), CHINA, 'plastic')
    m.add(tube([c + V(.07, .05, 0), c + V(.12, .08, 0), c + V(.15, .14, 0)], .02, 8, .01, sub=3), CHINA, 'plastic')
    m.add(tube([c + V(-.07, .11, 0), c + V(-.13, .11, 0), c + V(-.13, .05, 0), c + V(-.08, .04, 0)], .009, 6, sub=3), CHINA, 'plastic')
    m.add(torus(.09, .004, 18, 4).move(c + V(0, .07, 0)), GOLD, 'metal')


def _tray(m, w=.5, d=.34):
    m.add(prism(rrect(w, d, .05), .012, .004, 1).rot(90).move(0, .006, 0), '#d0d4d8', 'chrome')
    m.add(tube([(x, .02, y) for x, y in rrect(w, d, .05)] + [(rrect(w, d, .05)[0][0], .02, rrect(w, d, .05)[0][1])], .008, 5), '#d0d4d8', 'chrome')


@prop(.1, False)
def teacup(m): _cup(m)
@prop(.1, False)
def greencup(m): _cup(m, tea='#4a5a2a')
@prop(.15, False)
def teatray(m): _tray(m); _pot(m, (-.1, .012, 0)); _cup(m, (.12, .012, .03))
@prop(.15, False)
def dinner(m):
    _tray(m, .6, .4); m.add(lathe([(.001, .012), (.1, .012), (.15, .03), (.1, .02), (.001, .02)], 20), CHINA, 'plastic')
    m.add(ball(1, 10, 6, (.06, .035, .045), (0, .05, 0)), '#6a3a20', 'leather')
    for i in range(6): m.add(ball(.022, 8, 6, c=(math.cos(i) * .08, .04, math.sin(i) * .08)), ['#4a7a2a', '#d8b060', '#c86a20'][i % 3], 'satin')
@prop(.1, False)
def sandwich(m):
    m.add(lathe([(.001, 0), (.09, 0), (.13, .018), (.09, .01), (.001, .01)], 20), CHINA, 'plastic')
    for i, c in enumerate(('#d8b888', '#5a8a3a', '#c04030', '#d8a0a0', '#d8b888')): m.add(prism([(-.06, -.05), (.06, -.05), (-.06, .06)], .012).rot(90).move(0, .02 + i * .013, 0), c, 'cloth')
    for i in range(7): m.add(ball(.013, 6, 4, c=(.06 + (i % 3) * .02, .025 + (i // 4) * .02, .04 + (i // 2 % 2) * .02)), '#5a2a5a', 'plastic')
@prop(.1, False)
def clothes(m):
    for i, c in enumerate(('#8a7a60', '#e8e4dc', '#3a3e48')): m.add(rbox(.36 - i * .02, .05, .28, .02, (0, .025 + i * .05, 0)), c, 'cloth')
@prop(.05, False)
def tablet(m): m.add(rbox(.24, .012, .17, .005), '#222222', 'plastic'); m.add(box(.21, .004, .14, (0, .007, 0)), '#a0c8ff', 'screen', .5)
@prop(.05, False)
def duster(m):
    m.add(rod((0, -.1, 0), (0, .3, 0), .012, n=6), MAHOG, 'wood')
    for i in range(9): a = i * .7; m.add(tube([(0, .28, 0), (math.cos(a) * .06, .38, math.sin(a) * .06), (math.cos(a) * .1, .45, math.sin(a) * .1)], .02, 5, .005, sub=2), '#6a5a6a', 'fur')
@prop(.1, False)
def laptop(m):
    m.add(box(.34, .025, .24, (0, .012, 0), .005), '#55585c', 'satin'); m.add(box(.28, .005, .12, (0, .026, -.02)), '#222222', 'rubber')
    m.add(box(.34, .23, .015, (0, .13, -.12), .005).rot(-15, about=(0, .02, -.12)), '#55585c', 'satin')
    m.add(box(.3, .19, .004, (0, .13, -.111)).rot(-15, about=(0, .02, -.12)), '#50ff70', 'screen', .6)
@prop(.05, False)
def torch(m): m.add(rod((0, 0, -.08), (0, 0, .1), .018, n=8), '#333333', 'metal'); m.add(rod((0, 0, .1), (0, 0, .15), .018, .03, 10), '#333333', 'metal'); m.add(cap((0, 0, .15), .026, (0, 0, 1), .005), '#fff0c0', 'glow', 1)
@prop(.05, False)
def umbrella(m):
    m.add(rod((0, -.1, 0), (0, 1.0, 0), .01, n=5), BLACK, 'metal'); m.add(lathe([(.55, .78), (.4, .92), (.2, 1.0), (.01, 1.03)], 8), '#22252c', 'cloth', two=True)
@prop(.1, False)
def cube(m): m.add(rbox(.15, .15, .15, .01, (0, .075, 0)), '#8a8478', 'metal', .9); m.add(box(.155, .03, .1, (0, .08, 0)).rot(0, 0, 20, (0, .08, 0)), '#b05a3a', 'paint')
@prop(.1, False)
def bowl(m): m.add(lathe([(.04, 0), (.08, .03), (.09, .06), (.085, .06), (.001, .01)], 14), '#7a8a9a', 'satin')
@prop(.1, False)
def parcel(m): m.add(box(.4, .3, .3, (0, .15, 0), .01), '#a8845a', 'cloth'); m.add(box(.41, .31, .05, (0, .15, 0)), '#c8b088', 'satin')
@prop(.1, False)
def book(m): m.add(box(.16, .04, .23, (0, .02, 0), .004), '#6a1e1e', 'leather'); m.add(box(.15, .03, .215, (.008, .02, 0)), '#e8dcc0', 'cloth')
@prop(.1, False)
def spear(m): m.add(rod((0, -.8, 0), (0, .9, 0), .015, n=6), '#6a5a48', 'wood'); m.add(cyl(.03, .2, 4, .001, y0=.9), STEEL, 'metal')
@prop(.1, False)
def bucket(m):
    m.add(lathe([(.12, 0), (.16, .3), (.15, .3), (.11, .01), (.001, .01)], 14), STEEL, 'metal')
    for i in range(6): m.add(box(.08, .08, .08).rot(i * 30, i * 50).move(math.cos(i * 2) * .07, .28, math.sin(i * 2) * .07), ['#5a5e48', '#7a4a32', '#888888'][i % 3], 'metal')
@prop(.05, False)
def ticket(m): m.add(box(.05, .002, .07), '#f0e8d0', 'cloth')
@prop(.1, False)
def wine(m):
    m.add(lathe([(.035, 0), (.005, .01), (.004, .1), (.04, .14), (.035, .2)], 12), '#c8d0d8', 'lens', 0, two=True); m.add(lathe([(.005, .105), (.036, .14), (.001, .15)], 12), '#5a0a14', 'plastic')
@prop(.1, False)
def grooming(m):
    """A washstand set: bowl, brush, folded towel."""
    m.add(lathe([(.08, 0), (.16, .06), (.18, .1), (.17, .1), (.001, .02)], 20), CHINA, 'plastic')
    m.add(lathe([(.02, 0), (.015, .05), (.03, .1), (.001, .12)], 10).move(.25, 0, 0), '#c8b898', 'fur')
    m.add(rbox(.3, .06, .2, .02, (-.38, .03, 0)), '#f0ece4', 'cloth')


# ------------------------------------------------------------ manor
@prop(.5)
def bed(m):
    m.add(box(2.0, .3, 2.3, (0, .35, 0), .03), MAHOG, 'wood')
    m.add(rbox(1.9, .25, 2.2, .08, (0, .62, 0)), '#ece8e0', 'cloth')
    m.add(mod(rbox(2.0, .12, 1.6, .05, (0, .76, .35), 4), ('disp', .03, .3)), '#6a2a30', 'cloth')
    for sx in (-1, 1): m.add(box(.04, .4, 1.6, (sx * 1.0, .58, .35), .01), '#6a2a30', 'cloth')
    m.add(box(2.0, .4, .04, (0, .58, 1.15), .01), '#6a2a30', 'cloth')
    for sx in (-.45, .45): m.add(rbox(.7, .16, .42, .07, (sx, .82, -.8)), '#f4f0e8', 'cloth')
    m.add(prism([(-1, .4), (1, .4), (1, 1.5), (.6, 1.7), (0, 1.85), (-.6, 1.7), (-1, 1.5)], .08, .02).move(0, 0, -1.15), MAHOG, 'wood')
    m.add(rbox(1.6, .7, .06, .03, (0, 1.15, -1.1)), '#7a5a3a', 'cloth')
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.add(lathe([(.06, 0), (.07, .3), (.05, .6), (.06, 1.0), (.04, 1.4), (.04, 2.6)], 10).move(sx * 1.02, 0, sz * 1.17), MAHOG, 'wood')
            m.add(loft([(0, .16, .16), (1.0, .07, .07), (1.3, .08, .08), (2.5, .2, .2)], n=12, sub=2).warp(lambda p: p * [1, 1, 1]).move(sx * 1.02, .1, sz * 1.17), '#5a2228', 'cloth')
    m.add(box(2.2, .3, 2.5, (0, 2.7, 0), .03), '#5a2228', 'cloth'); m.add(box(2.24, .05, 2.54, (0, 2.56, 0)), GOLD, 'cloth')


@prop(.4)
def wardrobe(m):
    m.add(box(1.8, 2.2, .65, (0, 1.2, 0), .02), MAHOG, 'wood'); m.add(box(1.95, .15, .75, (0, 2.37, 0), .03), MAHOG, 'wood'); m.add(box(1.9, .12, .72, (0, .06, 0), .02), MAHOG, 'wood')
    m.add(prism([(-.9, 0), (.9, 0), (0, .3)], .05, .01).move(0, 2.44, .33), MAHOG, 'wood')
    for sx in (-1, 1):
        for y, h in ((.75, .9), (1.75, .8)): m.add(box(.65, h, .04, (sx * .44, y, .33), .015), '#5a2c1c', 'wood')
        m.add(ball(.025, 8, 6, c=(sx * .06, 1.25, .37)), GOLD, 'metal')


@prop(.3)
def sidetable(m):
    m.add(box(.55, .6, .45, (0, .45, 0), .015), MAHOG, 'wood'); m.add(box(.6, .04, .5, (0, .77, 0), .01), MAHOG, 'wood'); legs4(m, .45, .35, .16)
    for y in (.35, .6): m.add(box(.45, .2, .02, (0, y, .23), .005), '#5a2c1c', 'wood'); m.add(ball(.018, 6, 4, c=(0, y, .25)), GOLD, 'metal')


@prop(.2, False)
def lamp(m):
    m.add(lathe([(.08, 0), (.09, .02), (.04, .06), (.07, .18), (.03, .3), (.015, .38)], 14), GOLD, 'metal')
    m.add(lathe([(.2, .36), (.12, .6)], 18), '#f0dcb0', 'glow', .15, two=True)


@prop(.4)
def armchair(m):
    C = '#5a2a26'
    m.add(rbox(.85, .25, .8, .08, (0, .32, 0)), C, 'leather'); m.add(rbox(.6, .14, .65, .06, (0, .5, .05)), C, 'leather')
    m.add(rbox(.85, .8, .22, .1, (0, .8, -.33)).rot(-8, about=(0, .4, -.33)), C, 'leather')
    for sx in (-1, 1): m.add(rbox(.18, .35, .8, .08, (sx * .4, .55, 0)), C, 'leather')
    legs4(m, .7, .65, .2)


@prop(.4)
def sofa(m):
    C = '#3e4a3a'
    m.add(rbox(2.1, .25, .9, .08, (0, .3, 0)), C, 'cloth'); m.add(rbox(2.1, .6, .25, .1, (0, .7, -.35)), C, 'cloth')
    for i in (-1, 0, 1): m.add(rbox(.6, .15, .65, .06, (i * .62, .5, .08)), C, 'cloth')
    for sx in (-1, 1): m.add(rbox(.22, .4, .9, .1, (sx * 1.02, .55, 0)), C, 'cloth')
    legs4(m, 1.9, .7, .18)


@prop(.3)
def chair(m):
    m.add(rbox(.46, .08, .46, .03, (0, .46, 0)), '#7a2a2a', 'cloth'); legs4(m, .4, .4, .43, .022)
    for sx in (-1, 1): m.add(rod((sx * .2, .45, -.21), (sx * .2, 1.0, -.25), .02, n=6), MAHOG, 'wood')
    m.add(box(.44, .1, .03, (0, .97, -.25), .01), MAHOG, 'wood'); m.add(prism([(-.08, .55), (.08, .55), (.12, .8), (0, .93), (-.12, .8)], .02).move(0, 0, -.23), MAHOG, 'wood')


@prop(.5)
def longtable(m):
    m.add(box(4.0, .06, 1.2, (0, .76, 0), .02), MAHOG, 'wood'); m.add(box(3.7, .1, 1.0, (0, .68, 0)), MAHOG, 'wood')
    for x in (-1.3, 1.3):
        m.add(lathe([(.1, 0), (.12, .1), (.07, .3), (.1, .5), (.08, .7)], 12).move(x, 0, 0), MAHOG, 'wood')
        for i in range(3): a = i * 2.09; m.add(tube([(x, .15, 0), (x + math.cos(a) * .3, .1, math.sin(a) * .3), (x + math.cos(a) * .45, 0, math.sin(a) * .45)], .04, 6, .03, sub=2), MAHOG, 'wood')


@prop(.2, False)
def feast(m):
    m.add(box(4.05, .02, 1.25, (0, .8, 0)), '#f0ece4', 'cloth')
    for sz in (-1, 1): m.add(box(4.05, .25, .01, (0, .68, sz * .625)), '#f0ece4', 'cloth')
    R = random.Random(1)
    for i in range(9):
        x = -1.7 + i * .42; z = R.uniform(-.25, .25)
        m.add(lathe([(.001, .81), (.12, .81), (.17, .83), (.001, .82)], 14).move(x, 0, z), CHINA, 'plastic')
        t = i % 3
        if t == 0: m.add(ball(1, 10, 6, (.12, .07, .09), (x, .86, z)), '#8a4a3a', 'satin')
        elif t == 1:
            m.add(cyl(.1, .1, 14, y0=.82).move(x, 0, z), '#f0e0d0', 'satin'); m.add(cyl(.07, .08, 12, y0=.92).move(x, 0, z), '#e8c0c8', 'satin')
        else:
            for j in range(5): m.add(ball(.04, 8, 4, (1, .6, 1), (x + math.cos(j * 1.3) * .08, .85, z + math.sin(j * 1.3) * .08)), '#c89050', 'satin')


@prop(.5)
def fireplace(m):
    S = '#d8d2c6'
    for sx in (-1, 1): m.add(box(.35, 1.2, .4, (sx * .8, .6, 0), .02), S, 'stone'); m.add(cyl(.08, 1.1, 10).move(sx * .8, .05, .22), S, 'stone')
    m.add(box(2.0, .3, .42, (0, 1.3, 0), .02), S, 'stone'); m.add(box(2.3, .08, .55, (0, 1.49, .03), .02), S, 'stone')
    m.add(box(1.3, 1.2, .1, (0, .6, -.15)), '#151210', 'stone'); m.add(box(2.3, .05, .9, (0, .025, .3)), '#3a3634', 'stone')
    for i in range(3): m.add(rod((-.3, .15 + i * .05, -.02 + i * .05), (.3, .15, .05 - i * .04), .06, n=8), '#3a2418', 'wood')
    m.add(box(1.25, .05, .02, (0, .1, 0)), '#ff6020', 'glow', .5)
    m.add(box(1.3, 1.0, .05, (0, 2.3, -.15), .02), GOLD, 'gilt'); m.add(box(1.1, .8, .02, (0, 2.3, -.12)), '#8090a0', 'chrome')


@prop(.5)
def bookcase(m):
    R = random.Random(3)
    m.add(box(1.6, 2.4, .04, (0, 1.2, -.18)), MAHOG, 'wood')
    for sx in (-1, 1): m.add(box(.05, 2.4, .4, (sx * .8, 1.2, 0)), MAHOG, 'wood')
    m.add(box(1.75, .1, .46, (0, 2.45, 0), .02), MAHOG, 'wood')
    for j in range(6):
        y = .1 + j * .39; m.add(box(1.6, .03, .38, (0, y, 0)), MAHOG, 'wood'); x = -.75
        while x < .7:
            w = R.uniform(.03, .07); h = R.uniform(.22, .32)
            m.add(box(w * .95, h, .24, (x + w / 2, y + .015 + h / 2, .02)), R.choice(['#5a1e1e', '#1e3a2a', '#2a2e4a', '#6a4a2a', '#3a2a20', '#7a6a4a']), 'leather'); x += w
            if R.random() < .05: x += .1


@prop(.3, False)
def chandelier(m):
    m.add(rod((0, 0, 0), (0, -1.0, 0), .015, n=6), GOLD, 'metal')
    m.add(lathe([(.01, -1.3), (.08, -1.15), (.05, -1.0), (.1, -.9), (.03, -.7)], 12), GOLD, 'metal')
    for ring, (r, y, n) in enumerate(((.6, -1.1, 8), (.35, -.85, 6))):
        for i in range(n):
            a = i / n * 6.283 + ring; d = V(math.cos(a), 0, math.sin(a))
            m.add(tube([V(0, y, 0), d * r * .5 + V(0, y - .12, 0), d * r + V(0, y, 0)], .012, 5, sub=2), GOLD, 'metal')
            m.add(cyl(.015, .12, 6).move(d * r + V(0, y, 0)), CHINA, 'satin'); m.add(ball(.025, 6, 4, (1, 1.5, 1), d * r + V(0, y + .15, 0)), '#ffd090', 'glow', 1)
            m.add(ball(.02, 4, 2, (1, 2, 1), d * r * .6 + V(0, y - .2, 0)), '#e0e8f0', 'chrome')


@prop(.2, False)
def sconce(m):
    m.add(cap((0, 0, 0), .07, (0, 0, 1), .02), GOLD, 'metal'); m.add(tube([(0, 0, 0), (0, -.05, .12), (0, .05, .18)], .012, 5, sub=2), GOLD, 'metal')
    m.add(lathe([(.04, .05), (.08, .18)], 12).move(0, 0, .18), '#ffd8a0', 'glow', .5, two=True)


@prop(.3)
def clock(m):
    m.add(box(.55, .6, .35, (0, .3, 0), .02), MAHOG, 'wood'); m.add(box(.42, 1.2, .28, (0, 1.2, 0), .01), MAHOG, 'wood'); m.add(box(.58, .6, .36, (0, 2.05, 0), .02), MAHOG, 'wood')
    m.add(prism([(-.3, 0), (.3, 0), (0, .2)], .36).move(0, 2.35, 0), MAHOG, 'wood')
    m.add(cap((0, 2.05, .18), .2, (0, 0, 1), .01, 20), '#efe6d0', 'satin'); m.add(box(.015, .15, .01, (0, 2.1, .2)), BLACK, 'metal'); m.add(box(.1, .015, .01, (.05, 2.05, .2)), BLACK, 'metal')
    m.add(box(.2, .8, .01, (0, 1.2, .145)), '#151010', 'lens', 0); m.add(cap((0, 1.0, .15), .07, (0, 0, 1), .01), GOLD, 'metal')


@prop(.3)
def desk(m):
    m.add(box(1.6, .05, .8, (0, .76, 0), .015), MAHOG, 'wood'); m.add(box(1.0, .005, .5, (0, .788, 0)), '#2a4a32', 'leather')
    for sx in (-1, 1):
        m.add(box(.42, .72, .72, (sx * .56, .37, 0), .01), MAHOG, 'wood')
        for y in (.2, .42, .62): m.add(box(.36, .18, .02, (sx * .56, y, .365), .005), '#5a2c1c', 'wood'); m.add(ball(.015, 6, 4, c=(sx * .56, y, .385)), GOLD, 'metal')


@prop(.3)
def console(m):
    """House's terminal, dressed as furniture."""
    m.add(lathe([(.3, 0), (.3, .05), (.12, .15), (.08, .8), (.2, .95)], 16), MAHOG, 'wood')
    m.add(rbox(.6, .08, .45, .02, (0, 1.0, 0)).rot(25, about=(0, 1.0, 0)), GOLD, 'metal')
    m.add(box(.5, .01, .35, (0, 1.045, 0)).rot(25, about=(0, 1.0, 0)), '#ffc880', 'screen', .6)


@prop(.3)
def charger(m):
    m.add(cyl(.55, .1, 20, .5), '#3a3c40', 'metal'); m.add(torus(.5, .015, 24, 5).move(0, .1, 0), '#60c0ff', 'glow', .5)
    m.add(box(.5, 2.1, .15, (0, 1.05, -.5), .03), '#3a3c40', 'metal'); m.add(box(.1, 1.4, .02, (0, 1.1, -.42)), '#60c0ff', 'glow', .5)
    m.add(box(.7, .12, .6, (0, 2.1, -.28), .03), '#3a3c40', 'metal')


def A(m, g, c, k='paint', w=.5, **kw): m.add(g, c, k, w, **kw)


def B(m, sx, sy, sz, x, y, z, c, k='paint', b=.01, w=.5): m.add(box(sx, sy, sz, (x, y, z), b, 1), c, k, w)


@prop(.3)
def washstand(m):
    B(m, 1.1, .8, .55, 0, .42, 0, MAHOG, 'wood'); B(m, 1.2, .05, .62, 0, .85, 0, '#e0dcd4', 'stone')
    B(m, .8, 1.0, .05, 0, 1.6, -.27, GOLD, 'gilt'); B(m, .68, .88, .02, 0, 1.6, -.24, '#a0a8b0', 'chrome')
    A(m, lathe([(.08, .875), (.16, .935), (.18, .975), (.17, .975), (.001, .895)], 20), CHINA, 'plastic')
    A(m, lathe([(.02, .875), (.015, .925), (.03, .975), (.001, .995)], 10).move(.3, 0, 0), '#c8b898', 'fur')
    A(m, rbox(.3, .06, .2, .02, (-.38, .905, 0), 2), '#f0ece4', 'cloth')


@prop(.4)
def bath(m):
    A(m, loft([(0, .6, .25), (.1, .75, .33), (.5, .85, .4), (.55, .9, .44), (.55, .82, .37), (.12, .6, .24)], n=24, e=3, caps=False).move(0, .15, 0), CHINA, 'plastic', two=True)
    A(m, loft([(.26, .62, .25), (.27, .62, .25)], n=24, e=3), CHINA, 'plastic')
    for sx in (-1, 1):
        for sz in (-1, 1): A(m, ball(.08, 8, 6, c=(sx * .5, .1, sz * .2)), GOLD, 'metal')
    A(m, tube([(.95, 0, 0), (.95, .9, 0), (.8, .95, 0), (.75, .85, 0)], .02, 8, sub=3), GOLD, 'metal')


@prop(.4)
def piano(m):
    pts = [(-.75, .6), (.75, .6), (.75, -.2), (.4, -.7), (.1, -1.2), (-.4, -1.4), (-.75, -1.1)]
    A(m, prism(pts, .32, .02).rot(90).move(0, .85, 0), '#111111', 'plastic', .1)
    A(m, prism(pts, .03).rot(90).move(0, 1.03, 0).rot(0, 0, 25, (-.75, 1.03, 0)), '#111111', 'plastic', .1)
    A(m, rod((.6, 1.0, 0), (.45, 1.6, 0), .012, n=5), '#111111', 'plastic')
    B(m, 1.4, .06, .2, 0, .74, .7, '#f0ece0', 'plastic')
    for i in range(30):
        if i % 7 not in (2, 6): B(m, .02, .02, .12, -.66 + i * .045, .78, .66, '#111111', 'plastic', 0)
    for x, z in ((-.65, .5), (.65, .5), (-.4, -1.2)): A(m, cyl(.05, .7, 8, .07).move(x, 0, z), '#111111', 'plastic')
    B(m, .8, .08, .35, 0, .5, 1.15, '#111111', 'leather', .02)
    for x in (-.35, .35): B(m, .05, .48, .3, x, .24, 1.15, '#111111', 'plastic')


@prop(.4)
def kitchen(m):
    """An automated range."""
    B(m, 2.4, .9, .8, 0, .45, 0, '#b8bcc0', 'metal'); B(m, 2.4, .04, .82, 0, .92, 0, '#222222', 'metal')
    for i in range(3):
        x = -.8 + i * .8; B(m, .6, .5, .03, x, .45, .41, '#151515', 'lens', w=0); A(m, rod((x - .25, .78, .46), (x + .25, .78, .46), .015, n=6), '#d0d4d8', 'chrome')
        A(m, lathe([(.14, .94), (.15, 1.15), (.14, 1.15), (.13, .96)], 16).move(x, 0, 0), '#c87a50', 'metal', two=True)
    A(m, box(2.4, .5, .8, (0, 2.2, 0), .02, taper=(.5, .5)), '#b8bcc0', 'metal'); B(m, .6, 1.2, .3, 0, 3.0, -.2, '#b8bcc0', 'metal')


@prop(.3)
def plinth(m):
    B(m, .5, 1.0, .5, 0, .5, 0, '#d8d2c6', 'stone'); B(m, .6, .08, .6, 0, 1.04, 0, '#d8d2c6', 'stone'); B(m, .6, .12, .6, 0, .06, 0, '#d8d2c6', 'stone')


@prop(.3)
def urn(m):
    A(m, lathe([(.15, 0), (.15, .05), (.06, .12), (.08, .2), (.25, .35), (.3, .55), (.22, .65), (.26, .7), (.24, .7), (.2, .6), (.01, .6)], 20), '#c8c0b0', 'stone')


@prop(.6)
def fountain(m):
    S = '#b8b0a0'
    A(m, lathe([(2.4, 0), (2.4, .5), (2.5, .55), (2.5, .65), (2.2, .65), (2.2, .2), (.01, .2)], 32), S, 'stone')
    A(m, cyl(2.2, .02, 32, y0=.5), '#3a4a50', 'lens', 0)
    A(m, lathe([(.5, .2), (.3, .6), (.22, 1.2), (1.1, 1.5), (1.15, 1.65), (1.0, 1.65), (.2, 1.55), (.15, 2.2), (.6, 2.4), (.62, 2.5), (.1, 2.45), (.1, 2.8), (.18, 2.95), (.01, 3.2)], 24), S, 'stone')


@prop(.3)
def roundtable(m):
    A(m, cyl(.55, .04, 24, y0=.72), MAHOG, 'wood'); A(m, lathe([(.3, 0), (.3, .04), (.06, .12), (.05, .4), (.08, .5), (.05, .72)], 12), MAHOG, 'wood')


@prop(.3)
def coatrack(m):
    A(m, lathe([(.25, 0), (.25, .03), (.03, .1), (.025, 1.8), (.04, 1.85), (.01, 1.9)], 10), MAHOG, 'wood')
    for i in range(4): a = i * 1.57; A(m, tube([(0, 1.6, 0), (math.cos(a) * .15, 1.65, math.sin(a) * .15), (math.cos(a) * .2, 1.78, math.sin(a) * .2)], .012, 5, sub=2), GOLD, 'metal')


@prop(.3)
def globe(m):
    A(m, lathe([(.25, 0), (.25, .04), (.04, .1), (.04, .7)], 12), MAHOG, 'wood')
    A(m, ball(.3, 20, 14, c=(0, 1.05, 0)), '#b8a070', 'satin', paint=lambda p, n: '#6a7a5a' if mnoise.noise(Vector(p * 4)) > .1 else None)
    A(m, torus(.34, .015, 24, 5).rot(70).move(0, 1.05, 0), GOLD, 'metal')


@prop(.3, False)
def gramophone(m):
    B(m, .4, .15, .4, 0, .075, 0, MAHOG, 'wood'); A(m, cyl(.16, .01, 20, y0=.15), BLACK, 'plastic')
    A(m, lathe([(.02, 0), (.03, .2), (.08, .35), (.25, .5)], 16).rot(50).move(0, .2, -.15), GOLD, 'metal', two=True)


@prop(.2, False)
def candelabra(m):
    A(m, lathe([(.08, 0), (.02, .05), (.015, .3), (.03, .32)], 10), GOLD, 'metal')
    for x in (-.15, 0, .15):
        A(m, tube([(0, .2, 0), (x * .7, .2, 0), (x, .3, 0)], .01, 5), GOLD, 'metal')
        A(m, cyl(.014, .15, 6, y0=.3).move(x, 0, 0), CHINA, 'satin'); A(m, ball(.015, 6, 4, (1, 1.8, 1), (x, .48, 0)), '#ffb050', 'glow', 1)


@prop(.2, False)
def telephone(m):
    A(m, box(.22, .1, .2, (0, .05, 0), .02, taper=(.7, .8)), '#151515', 'plastic'); A(m, cap((0, .1, .03), .05, (0, 1, .3), .01), '#c8c8c8', 'chrome')
    A(m, rod((-.12, .15, -.04), (.12, .15, -.04), .02, n=8), '#151515', 'plastic')
    for x in (-.11, .11): A(m, cyl(.035, .04, 10, y0=.11).move(x, 0, -.04), '#151515', 'plastic')


@prop(.3)
def statue(m):
    """A robed scholar in stone, low detail for facades."""
    S = '#b0a898'
    A(m, loft([(0, .32, .26), (.5, .26, .2), (1.0, .22, .17), (1.35, .26, .17), (1.5, .12, .1)], n=12, sub=1).warp(lambda p: p * [1 + .06 * math.sin(math.atan2(p[2], p[0]) * 7), 1, 1 + .06 * math.sin(math.atan2(p[2], p[0]) * 7)]), S, 'stone')
    A(m, ball(1, 10, 8, (.11, .14, .12), (0, 1.66, .01)), S, 'stone')
    A(m, loft([(1.5, .14, .13), (1.7, .15, .15), (1.84, .03, .03)], n=10, arc=(130, 410), caps=False), S, 'stone', two=True)
    A(m, tube([(.24, 1.38, 0), (.3, 1.1, .08), (.1, 1.15, .25)], .07, 6, .05), S, 'stone'); A(m, tube([(-.24, 1.38, 0), (-.3, 1.1, .05), (-.25, .85, .15)], .07, 6, .05), S, 'stone')
    B(m, .24, .3, .08, .05, 1.2, .26, S, 'stone')


@prop(.4)
def justice(m):
    """A broken statue of Justice."""
    S = '#a8a498'
    B(m, 1.0, .8, 1.0, 0, .4, 0, S, 'stone', .03)
    with m.at((0, .8, 0), sc=1.4):
        A(m, loft([(0, .32, .26), (.5, .25, .2), (1.0, .2, .16), (1.35, .25, .17), (1.5, .1, .1)], n=14, sub=1), S, 'stone')
        A(m, mod(ball(1, 12, 8, (.11, .14, .12), (0, 1.66, .01)), ('cut', box(.3, .3, .3, (.15, 1.8, 0)).rot(0, 0, 30, (0, 1.7, 0)))), S, 'stone')
        A(m, torus(.115, .02, 14, 4).scale(1, 1.5, 1.1).move(0, 1.68, .01), S, 'stone')
        A(m, tube([(.24, 1.38, 0), (.45, 1.5, .05), (.55, 1.8, .1)], .06, 6, .045), S, 'stone')
        A(m, tube([(-.24, 1.38, 0), (-.32, 1.2, .05)], .06, 6, .05), S, 'stone')
        A(m, rod((.3, 1.75, .1), (.8, 1.65, .1), .015, n=5), GOLD, 'metal')
        A(m, rod((.8, 1.65, .1), (.8, 1.35, .1), .006, n=4), GOLD, 'metal'); A(m, lathe([(.01, 1.28), (.12, 1.35)], 12).move(.8, 0, .1), GOLD, 'metal', two=True)
    A(m, rod((.6, .05, .7), (1.1, .06, .9), .07, .06, 8), S, 'stone')


# ------------------------------------------------------------ services
GREY, BEIGE, OLIVE = '#7c8084', '#c8bca0', '#5e6450'


@prop(.3)
def odesk(m):
    B(m, 1.5, .04, .75, 0, .74, 0, '#9a968c', 'satin'); B(m, .42, .7, .65, .5, .36, 0, GREY, 'paint'); B(m, .03, .72, .7, -.72, .36, 0, GREY, 'paint'); B(m, 1.0, .4, .02, -.2, .5, -.33, GREY, 'paint')
    for y in (.2, .42, .62): B(m, .38, .2, .02, .5, y, .33, '#8a8e90', 'paint', .005); B(m, .12, .02, .03, .5, y + .05, .35, BLACK, 'metal', 0)


@prop(.2, False)
def terminal(m):
    A(m, box(.42, .36, .4, (0, .24, -.05), .02, taper=(.95, .9)), BEIGE, 'satin'); B(m, .25, .06, .25, 0, .03, -.05, BEIGE, 'satin')
    B(m, .32, .25, .02, 0, .25, .15, '#50ff80', 'screen', 0, .5); B(m, .45, .03, .16, 0, .015, .3, BEIGE, 'satin', .005); B(m, .4, .01, .12, 0, .033, .3, '#555555', 'rubber', 0)


@prop(.2, False)
def monitor(m):
    B(m, .6, .36, .03, 0, .35, 0, '#202224', 'satin'); B(m, .56, .32, .01, 0, .35, .016, '#80c0ff', 'screen', 0, .5); B(m, .05, .2, .03, 0, .1, -.03, '#202224', 'metal'); B(m, .22, .02, .16, 0, .01, -.02, '#202224', 'metal')
    B(m, .42, .02, .14, 0, .01, .25, '#303234', 'satin', .005)


@prop(.3)
def ochair(m):
    A(m, rbox(.48, .08, .46, .03, (0, .47, 0), 2), '#3a4048', 'cloth'); A(m, rbox(.44, .5, .07, .03, (0, .85, -.24), 2), '#3a4048', 'cloth')
    A(m, cyl(.03, .4, 8, y0=.08), STEEL, 'metal')
    for i in range(5): a = i * 1.2566; A(m, rod((0, .1, 0), (math.cos(a) * .3, .05, math.sin(a) * .3), .02, n=5), BLACK, 'metal'); A(m, ball(.03, 6, 4, c=(math.cos(a) * .3, .03, math.sin(a) * .3)), BLACK, 'rubber')


@prop(.3)
def pchair(m):
    """A moulded waiting-room chair."""
    A(m, rbox(.46, .05, .44, .02, (0, .44, 0), 2), '#c8c8c8', 'tint'); A(m, rbox(.44, .4, .04, .02, (0, .7, -.22), 2).rot(-10, about=(0, .45, -.22)), '#c8c8c8', 'tint')
    for sx in (-1, 1):
        for sz in (-1, 1): A(m, rod((sx * .22, 0, sz * .22), (sx * .18, .43, sz * .18), .012, n=5), STEEL, 'metal')


@prop(.3)
def bench3(m):
    B(m, 1.8, .06, .08, 0, .38, 0, STEEL, 'metal')
    for x in (-.6, 0, .6): A(m, rbox(.5, .05, .45, .02, (x, .44, 0), 2), '#c8c8c8', 'tint'); A(m, rbox(.5, .42, .04, .02, (x, .72, -.23), 2).rot(-10, about=(x, .45, -.23)), '#c8c8c8', 'tint')
    for x in (-.7, .7): B(m, .05, .4, .05, x, .2, 0, STEEL, 'metal'); B(m, .05, .04, .5, x, .02, 0, STEEL, 'metal')


@prop(.3)
def cabinet(m):
    B(m, .5, 1.35, .65, 0, .675, 0, '#6e7468', 'paint')
    for i in range(4): y = .2 + i * .32; B(m, .44, .29, .02, 0, y, .33, '#7a8074', 'paint', .005); B(m, .14, .025, .03, 0, y + .05, .35, STEEL, 'metal', 0); B(m, .1, .05, .01, 0, y - .03, .342, '#e0dcc8', 'cloth', 0)


@prop(.3)
def locker(m):
    for i in range(3):
        x = (i - 1) * .4; B(m, .39, 1.9, .5, x, .95, 0, '#5a6a78', 'paint')
        for j in range(4): B(m, .2, .015, .01, x, 1.6 + j * .04, .255, '#222222', 'metal', 0)
        B(m, .03, .12, .03, x + .13, 1.0, .26, STEEL, 'metal', 0)


@prop(.3)
def kiosk(m):
    B(m, .7, 1.0, .5, 0, .5, 0, '#8a9096', 'paint', .03); A(m, box(.7, .7, .3, (0, 1.35, -.05), .03), '#8a9096', 'paint')
    B(m, .55, .45, .02, 0, 1.4, .105, '#60e0ff', 'screen', 0, .6); B(m, .5, .04, .2, 0, 1.02, .15, '#303438', 'metal')
    A(m, ball(.05, 8, 6, c=(0, 1.75, -.05)), '#ffb040', 'glow', .6)


@prop(.3)
def dispenser(m):
    A(m, cyl(.15, .03, 12), '#444444', 'metal'); A(m, cyl(.025, 1.1, 8), STEEL, 'metal')
    A(m, rbox(.28, .3, .2, .06, (0, 1.2, 0)), '#b02020', 'plastic'); B(m, .08, .02, .02, 0, 1.15, .1, BLACK, 'rubber', 0); B(m, .05, .06, .005, 0, 1.12, .115, '#f0e8d0', 'cloth', 0)


@prop(.3)
def stanchion(m):
    A(m, lathe([(.16, 0), (.16, .03), (.03, .06), (.03, .95), (.04, .97), (.01, 1.0)], 12), STEEL, 'chrome')


@prop(.3)
def pallet(m):
    for i in range(6): B(m, 1.2, .025, .14, 0, .13, -.5 + i * .2, '#9a7a54', 'wood', 0)
    for x in (-.5, 0, .5): B(m, .1, .12, 1.2, x, .06, 0, '#8a6a48', 'wood', 0)


@prop(.4)
def cubes(m):
    """A pallet stacked with compressed data."""
    for i in range(6): B(m, 1.2, .025, .14, 0, .13, -.5 + i * .2, '#9a7a54', 'wood', 0)
    for x in (-.5, 0, .5): B(m, .1, .12, 1.2, x, .06, 0, '#8a6a48', 'wood', 0)
    R = random.Random(7)
    for j in range(4):
        for i in range(4):
            for k in range(4):
                if 0 < i < 3 and 0 < k < 3 and j < 3: continue
                if j == 3 and R.random() < .4: continue
                A(m, box(.28, .28, .28, b=.015, seg=1).rot(0, R.uniform(-4, 4)).move(-.45 + i * .3, .29 + j * .3, -.45 + k * .3), R.choice(['#8a8478', '#7a7068', '#6a6e74', '#8a6a58', '#5a5e58', '#9a9488']), R.choice(['metal', 'paint', 'rust']), .9)


@prop(.5)
def conveyor(m):
    """A 4 m belt section running along z."""
    B(m, 1.6, .1, 4.0, 0, .8, 0, '#222222', 'rubber')
    for sx in (-1, 1):
        B(m, .1, .25, 4.0, sx * .85, .8, 0, '#c8a020', 'paint', .01, .8)
        for z in (-1.8, 0, 1.8): B(m, .1, .8, .1, sx * .8, .4, z, '#55585c', 'metal')
    for i in range(10): B(m, 1.6, .02, .05, 0, .86, -1.8 + i * .4, '#333333', 'rubber', 0)


@prop(.5)
def crates(m):
    R = random.Random(3)
    for x, y, z, s in ((0, 0, 0, 1), (1.05, 0, .1, .9), (.4, 1.0, 0, .8)):
        with m.at((x, y, z), (0, R.uniform(-10, 10), 0)):
            B(m, s, s, s, 0, s / 2, 0, '#8a6a44', 'wood')
            for e in (-1, 1):
                for f in (-1, 1): B(m, .08, s + .02, .08, e * s / 2 * .95, s / 2, f * s / 2 * .95, '#6a4e30', 'wood', 0)


@prop(.3)
def cardboard(m):
    R = random.Random(4)
    for x, y, z, s in ((0, 0, 0, .6), (.65, 0, .05, .5), (.05, .5, 0, .45), (.3, 0, .6, .4)):
        with m.at((x, y, z), (0, R.uniform(-15, 15), 0)):
            B(m, s, s * .83, s * .9, 0, s * .415, 0, R.choice(['#a8845a', '#9a7a52', '#b08c60']), 'cloth', .005); B(m, s + .005, .005, .06, 0, s * .83, 0, '#c8b088', 'satin', 0)


@prop(.3)
def drum(m):
    A(m, lathe([(.28, 0), (.3, .02), (.3, .3), (.31, .31), (.3, .32), (.3, .6), (.31, .61), (.3, .62), (.3, .88), (.28, .9), (.01, .89)], 16), '#c8c8c8', 'tint', .9)


@prop(.3)
def vending(m):
    B(m, 1.0, 1.9, .8, 0, .95, 0, '#8a2a2a', 'paint', .02); B(m, .65, 1.2, .02, -.1, 1.15, .405, '#c0e0ff', 'glow', 0, .1); B(m, .15, .5, .03, .37, 1.2, .41, '#222222', 'metal'); B(m, .6, .2, .03, -.1, .3, .41, '#111111', 'rubber')
    for j in range(4):
        for i in range(5): B(m, .08, .16, .02, -.36 + i * .13, .7 + j * .28, .42, ['#d04030', '#e0b020', '#3070c0', '#40a050'][(i + j) % 4], 'plastic', 0)


@prop(.3)
def coffee(m):
    B(m, .8, 1.8, .7, 0, .9, 0, '#4a3428', 'paint', .02); B(m, .6, .5, .02, 0, 1.45, .355, '#ffb060', 'glow', 0, .2)
    B(m, .3, .35, .05, -.1, .95, .34, '#111111', 'rubber'); A(m, cyl(.04, .1, 10, .05, y0=.8).move(-.1, 0, .38), CHINA, 'satin')
    for i in range(5): B(m, .08, .04, .03, .22, .8 + i * .07, .36, '#e0d0b0', 'plastic', 0)


@prop(.3)
def cooler(m):
    B(m, .35, 1.0, .35, 0, .5, 0, '#d8d8d4', 'satin', .02); A(m, lathe([(.04, 1.0), (.14, 1.1), (.14, 1.4), (.1, 1.45), (.01, 1.45)], 14), '#6aa0d0', 'plastic')


@prop(.3)
def cot(m):
    B(m, .9, .05, 2.0, 0, .4, 0, STEEL, 'metal'); A(m, rbox(.85, .14, 1.95, .05, (0, .5, 0), 2), '#b8b8b0', 'cloth'); A(m, rbox(.88, .06, 1.3, .03, (0, .58, .3), 2), '#6a7a80', 'cloth'); A(m, rbox(.55, .1, .35, .04, (0, .62, -.75), 2), '#d8d8d0', 'cloth')
    legs4(m, .85, 1.95, .4, .02, STEEL, 'metal', False)


@prop(.3)
def canteen(m):
    B(m, 2.4, .05, .8, 0, .75, 0, '#b0b4b0', 'satin')
    for sz in (-1, 1): B(m, 2.4, .05, .3, 0, .45, sz * .65, '#6a7a80', 'satin')
    for x in (-1, 1): B(m, .05, .05, 1.4, x, .4, 0, STEEL, 'metal'); B(m, .05, .75, .05, x, .37, 0, STEEL, 'metal')


@prop(.2, False)
def strip(m):
    B(m, 1.5, .08, .3, 0, -.04, 0, '#c8c8c8', 'paint'); B(m, 1.4, .03, .2, 0, -.09, 0, '#e8f4ff', 'glow', 0, .5)


@prop(.2, False)
def indlamp(m):
    A(m, rod((0, 0, 0), (0, -1, 0), .01, n=4), BLACK, 'rubber'); A(m, lathe([(.35, -1.3), (.1, -1.1), (.06, -1.0)], 16), '#3a4a40', 'paint', two=True); A(m, ball(.08, 8, 6, c=(0, -1.22, 0)), '#ffe0b0', 'glow', 1)


@prop(.2, False)
def vent(m):
    B(m, 1.0, .7, .05, 0, 0, 0, '#6a6e70', 'metal')
    for i in range(7): A(m, box(.9, .02, .08).rot(35).move(0, -.27 + i * .09, .04), '#8a8e90', 'metal')


@prop(.3)
def panel(m):
    """A wall control panel with stamps and buttons."""
    B(m, 1.2, .9, .2, 0, 1.3, 0, '#5a6066', 'paint', .02); B(m, .5, .35, .02, -.25, 1.45, .105, '#ffb040', 'screen', 0, .5)
    for i in range(12): A(m, cap((.15 + (i % 4) * .1, 1.55 - (i // 4) * .12, .1), .035, (0, 0, 1), .03, 8), ['#d03020', '#30b050', '#e0c030'][i % 3], 'plastic')
    B(m, 1.0, .1, .15, 0, 1.0, .15, '#3a3e42', 'metal')


@prop(.4)
def server(m):
    B(m, .7, 2.1, 1.0, 0, 1.05, 0, '#1e2024', 'metal')
    R = random.Random(2)
    for i in range(14):
        y = .15 + i * .13; B(m, .6, .1, .02, 0, y, .505, '#34383e', 'metal', 0)
        for j in range(R.randint(1, 3)): B(m, .02, .02, .01, -.25 + j * .05 + R.choice([0, .3]), y, .52, R.choice(['#40ff80', '#40a0ff', '#ffb040']), 'glow', 0, .6)


@prop(.4)
def larder(m):
    """Shelves of hoarded tins."""
    R = random.Random(8)
    for sx in (-1, 1):
        for sz in (-1, 1): B(m, .04, 2.0, .04, sx * .9, 1, sz * .25, STEEL, 'metal', 0)
    for j in range(4):
        y = .15 + j * .5; B(m, 1.8, .03, .52, 0, y, 0, STEEL, 'metal', 0)
        for i in range(11):
            if R.random() < .15: continue
            c = R.choice(['#b03a2a', '#c8a040', '#4a7a4a', '#3a5a8a', '#c8c0b0'])
            if R.random() < .7: A(m, cyl(.055, .14, 8, y0=y + .015).move(-.78 + i * .155, 0, R.uniform(-.1, .15)), c, 'paint')
            else: B(m, .13, .25, .2, -.78 + i * .155, y + .14, 0, c, 'cloth', 0)


@prop(.3)
def toys(m):
    R = random.Random(6)
    for i in range(10): A(m, box(.15, .15, .15, b=.01, seg=1).rot(0, R.uniform(0, 90)).move(R.uniform(-.6, .6), .075 + (i > 7) * .15, R.uniform(-.4, .4)), R.choice(['#d04040', '#e0c040', '#4080d0', '#50b060']), 'plastic')
    A(m, ball(.2, 12, 8, c=(.8, .2, .3)), '#e06080', 'plastic')


@prop(.3)
def kidtable(m):
    A(m, cyl(.6, .05, 20, y0=.5), '#e0c060', 'plastic')
    for i in range(4):
        a = i * 1.57 + .4; A(m, cyl(.03, .5, 6).move(math.cos(a) * .4, 0, math.sin(a) * .4), '#d0d0d0', 'plastic')
        A(m, cyl(.18, .3, 12, .15).move(math.cos(a + .7) * .9, 0, math.sin(a + .7) * .9), ['#d04040', '#4080d0', '#50b060', '#e08040'][i], 'plastic')


@prop(.3)
def gurney(m):
    B(m, .8, .08, 2.0, 0, .85, 0, STEEL, 'metal'); A(m, rbox(.75, .1, 1.95, .04, (0, .94, 0), 2), '#5a8a90', 'leather'); A(m, cyl(.08, .8, 10), STEEL, 'metal'); B(m, .6, .06, 1.4, 0, .05, 0, STEEL, 'metal')


@prop(.3)
def workbench(m):
    B(m, 2.0, .08, .8, 0, .9, 0, OAK, 'wood'); legs4(m, 1.85, .65, .88, .04, '#555555', 'metal', False); B(m, 1.9, .03, .7, 0, .25, 0, OAK, 'wood')
    B(m, 2.0, .9, .03, 0, 1.4, -.38, '#8a7a60', 'wood')
    R = random.Random(1)
    for i in range(9): B(m, .04, R.uniform(.15, .35), .03, -.8 + i * .2, 1.45, -.35, R.choice(['#888888', '#a03020', '#333333']), 'metal', 0)
    B(m, .2, .15, .25, .7, 1.01, .25, '#3a5a7a', 'paint'); B(m, .5, .2, .25, -.5, 1.04, 0, '#a03020', 'paint')


@prop(.6)
def generator(m):
    B(m, 2.4, 1.4, 1.2, 0, .85, 0, '#5a6a50', 'paint', .04, .8); B(m, 2.6, .15, 1.3, 0, .08, 0, '#333333', 'metal')
    for i in range(8): B(m, .05, .8, .03, -.9 + i * .12, .9, .61, '#222222', 'metal', 0)
    A(m, cyl(.08, 1.0, 8, y0=1.5).move(.8, 0, -.3), '#555555', 'rust'); B(m, .5, .4, .03, .7, 1.0, .61, '#222222', 'metal'); B(m, .3, .15, .01, .7, 1.05, .63, '#60ff90', 'screen', 0)


@prop(1.0)
def tankv(m):
    A(m, lathe([(.01, .6), (1.0, .7), (1.3, 1.0), (1.3, 4.0), (1.0, 4.4), (.01, 4.6)], 20), '#9a9a94', 'paint', .8)
    for i in range(4): a = i * 1.57 + .78; A(m, cyl(.08, 1.2, 6).move(math.cos(a) * 1.1, 0, math.sin(a) * 1.1), '#555555', 'metal')
    for y in (1.8, 3.0): A(m, torus(1.31, .03, 20, 4).move(0, y, 0), '#666666', 'metal')


@prop(.4)
def forklift(m):
    B(m, 1.1, .7, 1.6, 0, .65, -.2, '#d0a020', 'paint', .05, .8); B(m, .5, .5, .1, 0, 1.2, -.5, BLACK, 'leather'); B(m, .5, .1, .5, 0, 1.05, -.3, BLACK, 'leather')
    for sx in (-1, 1):
        for z in (-.7, .4): A(m, hinge((sx * .55, .28, z), .28, .22), BLACK, 'rubber')
        B(m, .05, 1.2, .05, sx * .5, 1.6, -.8, BLACK, 'metal', 0); B(m, .05, 1.2, .05, sx * .5, 1.6, .3, BLACK, 'metal', 0)
        B(m, .1, 2.4, .1, sx * .35, 1.3, .7, '#333333', 'metal'); B(m, .12, .05, 1.1, sx * .3, .15, 1.3, '#333333', 'metal', 0)
    B(m, 1.05, .05, 1.15, 0, 2.2, -.25, BLACK, 'metal')


# ------------------------------------------------------------ library
@prop(.3)
def lectern(m):
    A(m, lathe([(.3, 0), (.3, .06), (.08, .15), (.06, 1.0), (.12, 1.1)], 12), MAHOG, 'wood')
    A(m, box(.6, .04, .45, (0, 1.15, 0), .01).rot(25, about=(0, 1.15, 0)), MAHOG, 'wood')
    for sx in (-1, 1): A(m, box(.22, .04, .32, (sx * .115, 1.19, 0)).rot(0, 0, sx * 6, (0, 1.19, 0)).rot(25, about=(0, 1.15, 0)), '#e8dcc0', 'cloth')


@prop(.4)
def copydesk(m):
    B(m, 1.4, .05, .7, 0, .78, 0, OAK, 'wood'); legs4(m, 1.3, .6, .76, .04, OAK, 'wood', False)
    A(m, box(1.3, .04, .6, (0, .92, 0), .01).rot(18, about=(0, .92, 0)), OAK, 'wood')
    A(m, box(.5, .01, .38, (0, .95, .02)).rot(18, about=(0, .92, 0)), '#e8dcc0', 'cloth')
    A(m, cyl(.03, .06, 8, y0=1.02).move(.5, 0, -.25), BLACK, 'plastic'); B(m, .3, .1, .22, -.45, 1.08, -.22, '#6a1e1e', 'leather', 0)
    B(m, .45, .05, .4, 0, .5, .7, OAK, 'wood')
    with m.at((0, 0, .7)): legs4(m, .38, .33, .48, .025, OAK, 'wood', False)


@prop(.3)
def bookpile(m):
    R = random.Random(12)
    for px, pz, n in ((0, 0, 12), (.35, .1, 8), (-.3, .15, 6), (.1, -.3, 9)):
        y = 0
        for i in range(n):
            h = R.uniform(.04, .08)
            with m.at((px, y, pz), (0, R.uniform(-20, 20), 0)):
                B(m, .24, h, .32, 0, h / 2, 0, R.choice(['#5a1e1e', '#1e3a2a', '#2a2e4a', '#6a4a2a', '#7a6a4a']), 'leather', 0); B(m, .23, h * .7, .3, .01, h / 2, 0, '#d8ccb0', 'cloth', 0)
            y += h


@prop(.3)
def trolley(m):
    for y in (.25, .7): B(m, 1.0, .04, .5, 0, y, 0, OAK, 'wood')
    for sx in (-1, 1): B(m, .04, 1.0, .5, sx * .5, .6, 0, OAK, 'wood')
    R = random.Random(2)
    for y in (.27, .72):
        x = -.46
        while x < .4:
            w = R.uniform(.04, .07); h = R.uniform(.22, .3); B(m, w, h, .22, x + w / 2, y + h / 2, 0, R.choice(['#5a1e1e', '#1e3a2a', '#2a2e4a', '#6a4a2a']), 'leather', 0); x += w


@prop(.3)
def ladder(m):
    for sx in (-.25, .25): A(m, rod((sx, 0, .8), (sx, 4, 0), .03, n=6), OAK, 'wood')
    for i in range(1, 13): t = i / 13; A(m, rod((-.25, 4 * t, .8 * (1 - t)), (.25, 4 * t, .8 * (1 - t)), .02, n=5), OAK, 'wood')


@prop(.3)
def brazier(m):
    A(m, lathe([(.05, .9), (.3, 1.0), (.45, 1.2), (.42, 1.2), (.05, 1.0)], 14), IRON, 'metal', two=True)
    for i in range(3): a = i * 2.09; A(m, rod((math.cos(a) * .4, 0, math.sin(a) * .4), (math.cos(a) * .2, 1.0, math.sin(a) * .2), .025, n=5), IRON, 'metal')
    A(m, ball(1, 10, 4, (.35, .1, .35), (0, 1.12, 0)), '#ff6020', 'glow', .6)


@prop(1.0)
def furnace(m):
    A(m, lathe([(2.2, 0), (2.2, 2.5), (1.6, 3.5), (.7, 4.2), (.6, 8)], 20), '#5a3a30', 'stone')
    for y in (.5, 1.5, 2.4): A(m, torus(2.22, .06, 20, 4).move(0, y, 0), IRON, 'metal')
    B(m, 1.6, 1.4, .6, 0, 1.1, 2.0, IRON, 'metal', .05); B(m, 1.1, .9, .05, 0, 1.1, 2.31, '#ff7020', 'glow', 0, 1)
    for i in range(5): B(m, .05, .9, .06, -.44 + i * .22, 1.1, 2.35, IRON, 'metal', 0)


@prop(1.0)
def crucible(m):
    A(m, lathe([(.6, 1.0), (1.1, 1.6), (1.3, 3.0), (1.2, 3.0), (1.0, 2.6), (.01, 2.6)], 18), '#3a3430', 'rust')
    for sx in (-1, 1): B(m, .3, 2.6, .5, sx * 1.6, 1.3, 0, IRON, 'metal'); A(m, rod((sx * 1.2, 2.3, 0), (sx * 1.7, 2.3, 0), .15, n=8), IRON, 'metal')


@prop(1.0)
def shredder(m):
    for sx in (-1, 1):
        A(m, rod((sx * .6, 0, -3), (sx * .6, 0, 3), .55, n=14), '#55585c', 'metal')
        for i in range(12):
            for j in range(6):
                a = j * 60 + i * 17; A(m, box(.3, .3, .12).rot(0, 0, 45).move(.6, 0, 0).rot(0, 0, a).move(sx * .6, 0, -2.75 + i * .5), '#8a8e92', 'metal')


@prop(.3, False)
def reader(m):
    """A microfilm reader."""
    B(m, .6, .15, .6, 0, .075, 0, BEIGE, 'satin', .02); B(m, .6, .6, .35, 0, .45, -.12, BEIGE, 'satin', .03); B(m, .48, .4, .02, 0, .48, .06, '#e0e8d0', 'screen', 0, .3)
    for sx in (-1, 1): A(m, hinge((sx * .34, .3, 0), .1, .04), BLACK, 'plastic')


# ------------------------------------------------------------ wastes
@prop(.3)
def campfire(m):
    for i in range(9): a = i * .7; A(m, mod(ball(.12, 6, 4, (1, .7, 1), (math.cos(a) * .5, .06, math.sin(a) * .5)), ('disp', .04, .1)), '#6a645c', 'stone')
    for i in range(5): a = i * 1.26; A(m, rod((math.cos(a) * .35, .03, math.sin(a) * .35), (0, .35, 0), .04, n=6), '#3a2a20', 'wood')
    A(m, cyl(.3, .03, 10, y0=.01), '#ff5010', 'glow', .6)


@prop(1.0)
def effigy(m):
    """The monster effigy guarding the clan's camp."""
    W = '#5a4632'
    A(m, rod((0, 0, 0), (0, 6, 0), .15, .1, 8), W, 'wood')
    A(m, rod((-2.5, 4.2, 0), (2.5, 4.4, 0), .1, n=6), W, 'wood')
    A(m, mod(rbox(1.8, 2.2, 1.0, .3, (0, 3.6, 0), 3), ('disp', .3, .6)), '#6a5a48', 'rust', 1)
    A(m, mod(ball(1, 12, 8, (.9, .8, .8), (0, 5.4, .1)), ('disp', .2, .5)), '#8a7a64', 'rust', 1)
    for sx in (-1, 1):
        A(m, ball(.2, 8, 6, c=(sx * .35, 5.55, .85)), '#ff3010', 'glow', .6)
        A(m, tube([(sx * .6, 5.9, 0), (sx * 1.3, 6.5, 0), (sx * 1.4, 7.3, .2)], .15, 6, .01, sub=2), '#c8bca0', 'stone')
        for i in range(4): A(m, prism([(-.15, 0), (.15, 0), (0, -1.2 - (i % 2) * .5)], .02).move(sx * (1.1 + i * .4), 4.3, 0), ['#7a2a20', '#5a5040', '#3a3a40', '#8a6a30'][i], 'cloth', 1)
        A(m, rod((sx * 2.5, 4.3, 0), (sx * 2.9, 5.2, 0), .06, .01, 5), STEEL, 'metal')
    B(m, 1.0, .3, .1, 0, 5.05, .85, '#111111', 'rubber')
    for i in range(6): A(m, cyl(.07, .2, 4, .001).rot(180).move(-.4 + i * .16, 5.2, .92), '#d8d0b8', 'stone')
    for i in range(8): a = i * .785; A(m, rod((math.cos(a) * 1.2, 0, math.sin(a) * 1.2), (math.cos(a) * 1.6, 1.5, math.sin(a) * 1.6), .06, .005, 5), W, 'wood')


def _junk(m, seed, R0=2.0, H=1.5, n=40):
    R = random.Random(seed)
    A(m, mod(ball(1, 12, 6, (R0 * .85, H * .8, R0 * .85), lat=(0, 90)), ('disp', R0 * .3, R0 * .5)), '#4a3e36', 'rust', 1)
    pal = ['#7a5a44', '#6a6e70', '#5a6a60', '#8a6a50', '#6a4a3a', '#8a8a84', '#5a6470', '#8a7040']
    for i in range(n):
        a = R.uniform(0, 6.28); r = R.uniform(0, 1) ** .7; y = H * (1 - r * r) * .85
        p = (math.cos(a) * r * R0, max(.1, y), math.sin(a) * r * R0); s = R.uniform(.2, .6) * R0 * .6
        k = R.random()
        g = box(s * 1.4, s * .6, s) if k < .5 else cyl(s * .4, s * 1.2, 8) if k < .7 else box(s * 1.8, .04, s * 1.2) if k < .9 else torus(s * .5, s * .15, 10, 5)
        A(m, g.rot(R.uniform(0, 360), R.uniform(0, 360), R.uniform(0, 360)).move(p), R.choice(pal), R.choice(['rust', 'paint', 'metal']), 1)


@prop(1.0, rays=8)
def junk0(m): _junk(m, 1)
@prop(1.0, rays=8)
def junk1(m): _junk(m, 2, 2.5, 2.2, 50)
@prop(1.5, rays=8)
def junk2(m): _junk(m, 3, 4, 4, 80)


@prop(.4)
def tyre(m):
    for i in range(3): A(m, torus(.32, .13, 14, 6).scale(1, 1.1, 1).move(i * .03, .14 + i * .27, 0), '#222222', 'rubber', 1)


@prop(.5)
def barricade(m):
    R = random.Random(3)
    for i in range(5): A(m, box(.9, 1.6, .06).rot(R.uniform(-10, 10), R.uniform(-10, 10), R.uniform(-8, 8)).move(-1.6 + i * .8, .8, 0), R.choice(['#7a5a44', '#6a6e70', '#5a6a60']), 'rust', 1)
    for i in range(6): A(m, rod((-1.8 + i * .72, .3, -.5), (-1.8 + i * .72 + R.uniform(-.2, .2), 1.5, 1.0), .05, .005, 5), '#5a4632', 'wood')


@prop(.5)
def mast(m):
    """A transmitter mast."""
    H = 9
    for i in range(3):
        a = i * 2.09; b = a + 2.09
        P = lambda a, t: V(math.cos(a) * (.9 - .7 * t), H * t, math.sin(a) * (.9 - .7 * t))
        A(m, rod(P(a, 0), P(a, 1), .05, n=5), '#8a8a88', 'metal')
        for j in range(8): A(m, rod(P(a, j / 8), P(b, (j + 1) / 8), .025, n=4), '#8a8a88', 'metal')
    A(m, lathe([(.01, 0), (.5, .15), (.8, .4)], 14).rot(70).move(.5, 7, 0), '#c8c8c4', 'paint', two=True)
    A(m, lathe([(.01, 0), (.4, .12), (.6, .3)], 14).rot(-70, 60).move(-.4, 5.5, .2), '#c8c8c4', 'paint', two=True)
    A(m, rod((0, H, 0), (0, H + 2, 0), .03, n=4), STEEL, 'metal'); A(m, ball(.15, 8, 6, c=(0, H + 2, 0)), '#ff2010', 'glow', 1)
    B(m, .8, 1.0, .5, 0, .5, 1.2, '#5a6066', 'paint'); B(m, .4, .2, .02, 0, .7, 1.46, '#ff4030', 'screen', 0)


@prop(.5)
def dish(m):
    A(m, cyl(.3, 2, 10, .2), '#777777', 'metal')
    A(m, lathe([(.01, 0), (1, .2), (2, .8), (2.5, 1.25)], 20).rot(40).move(0, 2, 0), '#b8b8b0', 'paint', .9, two=True)
    A(m, rod((0, 2, 0), (0, 3.5, 1.3), .04, n=5), '#555555', 'metal')


@prop(.3)
def banner(m):
    A(m, rod((0, 0, 0), (0, 5, 0), .06, n=6), '#4a4038', 'rust'); A(m, rod((-.8, 4.7, 0), (.8, 4.7, 0), .04, n=5), '#4a4038', 'rust')
    R = [[(-.7 + i * .175, 4.7 - j * .4 - (j == 6) * (.3 * (i % 2)), .06 * math.sin(i * 1.5 + j)) for i in range(9)] for j in range(7)]
    A(m, grid(R, False), '#c8c8c8', 'tint', 1, two=True)
    A(m, cyl(.15, .5, 4, .001, y0=5), STEEL, 'metal')


@prop(.3)
def deadtree(m):
    R = random.Random(4)
    def br(p, d, L, r, n):
        q = p + d * L; mid = (p + q) / 2 + V(R.uniform(-.1, .1), 0, R.uniform(-.1, .1)) * L
        A(m, tube([p, mid, q], r, 6 if n > 1 else 4, r * .65, caps=False), '#4a4038', 'wood')
        if n:
            for _ in range(3 if n > 1 else 2): br(q, unit(d + V(R.uniform(-.9, .9), R.uniform(-.1, .5), R.uniform(-.9, .9))), L * .7, r * .62, n - 1)
    br(V(0, -.2, 0), V(0, 1, 0), 2.4, .22, 3)


@prop(.5)
def pylon(m):
    H = 18
    C = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    P = lambda c, t: V(c[0] * (2.5 - 2.1 * t), H * t, c[1] * (2.5 - 2.1 * t))
    for i in range(4):
        a, b = C[i], C[(i + 1) % 4]; A(m, rod(P(a, 0), P(a, 1), .1, n=4), '#6a6e70', 'metal')
        for j in range(7): A(m, rod(P(a, j / 7), P(b, (j + 1) / 7), .05, n=3), '#6a6e70', 'metal'); A(m, rod(P(b, j / 7), P(a, (j + 1) / 7), .05, n=3), '#6a6e70', 'metal')
    for y, w in ((13, 5), (16, 4)):
        A(m, rod((-w, y, 0), (w, y, 0), .12, n=4), '#6a6e70', 'metal')
        for sx in (-1, 1): A(m, rod((sx * w, y, 0), (sx * w, y - 1.2, 0), .1, n=5), '#8a9a9a', 'plastic')


@prop(.3)
def lamppost(m):
    A(m, lathe([(.18, 0), (.15, .5), (.07, .7), (.05, 5)], 8), '#3a3e42', 'metal')
    A(m, tube([(0, 4.9, 0), (0, 5.4, .4), (0, 5.4, 1.3)], .04, 5, sub=2), '#3a3e42', 'metal')
    B(m, .3, .12, .6, 0, 5.38, 1.4, '#3a3e42', 'metal'); B(m, .22, .03, .5, 0, 5.31, 1.4, '#ffd8a0', 'glow', 0, 1)


@prop(.3)
def gaslamp(m):
    A(m, lathe([(.16, 0), (.12, .6), (.05, .8), (.04, 3.0), (.1, 3.1)], 8), '#1e2420', 'metal')
    A(m, cyl(.12, .45, 6, .2, y0=3.1), '#ffd090', 'glow', .7); A(m, cyl(.25, .2, 6, .02, y0=3.55), '#1e2420', 'metal')


@prop(.3)
def signpost(m):
    A(m, cyl(.05, 3, 6), '#6a5a48', 'wood')
    for i, a in enumerate((20, 150, 260)): A(m, prism([(0, -.12), (.9, -.12), (1.05, 0), (.9, .12), (0, .12)], .04).rot(0, a).move(0, 2.8 - i * .32, 0), '#8a7458', 'wood')


@prop(.5)
def billboard(m):
    """Frame only; the face at z=.12 spans x -4..4, y 4..8."""
    for x in (-2.5, 2.5): A(m, cyl(.15, 8, 8).move(x, 0, -.2), '#555555', 'metal')
    B(m, 8.3, 4.3, .2, 0, 6, 0, '#333333', 'metal'); B(m, 8.3, .06, .8, 0, 3.8, .4, '#444444', 'metal')


@prop(.4)
def busstop(m):
    for x in (-1.8, 1.8): B(m, .08, 2.5, .08, x, 1.25, -.6, '#444444', 'metal')
    B(m, 4, .1, 1.6, 0, 2.55, 0, '#444444', 'metal'); B(m, 3.6, 1.8, .04, 0, 1.3, -.6, '#3a4448', 'lens', 0, 0); B(m, 2.4, .06, .4, 0, .5, -.35, '#666666', 'metal')


@prop(.3)
def mailbox(m):
    A(m, cyl(.05, 1.0, 6), '#6a5a48', 'wood'); A(m, along_z([(-.25, .12, (.15, .1)), (.25, .12, (.15, .1))], (0, 1.1, 0), n=10, e=3), '#4a5a6a', 'paint', .9)


@prop(.4)
def swing(m):
    for sx in (-1.5, 1.5):
        for sz in (-1, 1): A(m, rod((sx, 0, sz), (sx, 2.4, 0), .04, n=5), '#7a3a30', 'rust')
    A(m, rod((-1.6, 2.4, 0), (1.6, 2.4, 0), .05, n=6), '#7a3a30', 'rust')
    for x in (-.6, .6):
        for d in (-.22, .22): A(m, rod((x + d, 2.4, 0), (x + d, .5, 0), .01, n=3), '#444444', 'metal')
        B(m, .5, .04, .2, x, .5, 0, '#333333', 'rubber', 0)


@prop(.4)
def hay(m):
    A(m, hinge((0, .7, 0), .7, 1.3, n=16), '#b8a060', 'fur', 1)


@prop(.3)
def trough(m):
    B(m, 2, .5, .6, 0, .25, 0, '#7a7e80', 'metal'); B(m, 1.9, .02, .5, 0, .5, 0, '#3a4a40', 'lens', 0, 0)


@prop(.3)
def scarecrow(m):
    A(m, rod((0, 0, 0), (0, 2, 0), .04, n=5), OAK, 'wood'); A(m, rod((-.8, 1.5, 0), (.8, 1.5, 0), .03, n=5), OAK, 'wood')
    A(m, loft([(.8, .3, .15), (1.5, .25, .14), (1.6, .1, .1)], n=8), '#6a4a3a', 'cloth'); A(m, rod((-.7, 1.5, 0), (.7, 1.5, 0), .08, n=6), '#6a4a3a', 'cloth')
    A(m, ball(.17, 8, 6, c=(0, 1.8, 0)), '#b8a078', 'cloth'); A(m, lathe([(.3, 1.9), (.14, 1.93), (.12, 2.1), (.01, 2.12)], 10), '#8a7a50', 'cloth')


@prop(.3)
def planter(m):
    B(m, 2.4, .8, 1.0, 0, .4, 0, '#b8bcc0', 'metal'); B(m, 2.3, .02, .9, 0, .81, 0, '#3a2a20', 'cloth', 0)
    R = random.Random(1)
    for i in range(10): A(m, ball(.16, 7, 5, (1, .8, 1), (-1 + (i % 5) * .5, .92, -.22 + (i // 5) * .44)), R.choice(['#4a7a30', '#5a8a3a', '#3e6a2a']), 'fur')
    for x in (-1.1, 1.1): B(m, .04, 1.2, .04, x, 1.4, 0, STEEL, 'metal', 0)
    B(m, 2.3, .05, .3, 0, 2.0, 0, '#e080ff', 'glow', 0, .5)


@prop(.3)
def bedroll(m):
    A(m, rbox(.8, .06, 1.9, .03, (0, .03, 0), 2), '#5a5a40', 'cloth', 1); A(m, hinge((0, .12, -.8), .12, .7), '#6a5040', 'cloth')


@prop(.3)
def cauldron(m):
    for i in range(3): a = i * 2.09; A(m, rod((math.cos(a) * .8, 0, math.sin(a) * .8), (0, 1.8, 0), .03, n=5), '#4a3a2a', 'wood')
    A(m, rod((0, 1.8, 0), (0, 1.0, 0), .01, n=3), IRON, 'metal')
    A(m, lathe([(.05, .5), (.3, .6), (.38, .8), (.32, 1.0), (.3, 1.0), (.01, .92)], 14), IRON, 'metal')


@prop(.3)
def log(m): A(m, rod((-1, .2, 0), (1, .2, 0), .2, .18, 10), '#5a4632', 'wood')


@prop(.3)
def sacks(m):
    for x, y, z in ((0, 0, 0), (.6, 0, .1), (.3, .3, 0)): A(m, mod(rbox(.6, .32, .9, .14, (x, y + .16, z), 2), ('disp', .05, .3)), '#9a8a68', 'cloth', 1)


@prop(.3)
def spool(m):
    for y in (0, .9): A(m, cyl(.7, .06, 16, y0=y), '#8a6a48', 'wood')
    A(m, cyl(.4, .9, 14), '#222222', 'rubber')


@prop(.3)
def cone(m):
    B(m, .4, .04, .4, 0, .02, 0, '#222222', 'rubber'); A(m, cyl(.15, .65, 12, .03, y0=.04), '#e06020', 'plastic'); A(m, cyl(.105, .12, 12, .083, y0=.3), '#eeeeee', 'plastic')




@prop(.3)
def podium(m):
    A(m, box(.7, 1.1, .5, (0, .55, 0), .02, taper=(1.2, 1.1)), '#2a3a5a', 'satin'); A(m, cap((0, .75, .27), .18, (0, 0, 1), .03, 20), GOLD, 'gilt')
    A(m, tube([(.1, 1.1, 0), (.1, 1.35, -.1), (.05, 1.4, -.25)], .01, 4, sub=2), BLACK, 'metal')


@prop(.2, False)
def bunting(m):
    """8 m of pennants hanging from y=0."""
    P = lambda t: V(-4 + 8 * t, -1.0 * math.sin(t * math.pi), 0)
    A(m, tube([P(i / 16) for i in range(17)], .01, 3, caps=False), '#dddddd', 'cloth')
    for i in range(20):
        a, b = P(i / 20 + .005), P((i + 1) / 20 - .005)
        A(m, Geo([a, b, (a + b) / 2 - V(0, .45, 0)], [(0, 2, 1)]), ['#d04040', '#e8c040', '#4080c0', '#50a060', '#f0f0f0'][i % 5], 'cloth', two=True)


@prop(.3)
def scaffold(m):
    for x in (-1.5, 1.5):
        for z in (-.6, .6): A(m, rod((x, 0, z), (x, 4.2, z), .03, n=5), STEEL, 'metal')
    for y in (2, 4):
        B(m, 3.2, .05, 1.2, 0, y, 0, '#9a7a54', 'wood', 0)
        for z in (-.6, .6): A(m, rod((-1.5, y - 2, z), (1.5, y, z), .025, n=4), STEEL, 'metal')


@prop(.3)
def flagpole(m):
    A(m, cyl(.06, 7, 8, .04), '#cccccc', 'metal'); A(m, ball(.1, 8, 6, c=(0, 7.05, 0)), GOLD, 'metal')
    R = [[(i * .25, 6.9 - j * .3, .12 * math.sin(i * .9) * i / 8) for i in range(9)] for j in range(5)]
    A(m, grid(R, False), '#c8c8c8', 'tint', .2, two=True)


@prop(.1, False)
def record(m):
    """A collectable data slate."""
    A(m, rbox(.22, .3, .03, .01, (0, 0, 0), 2), '#2a2e34', 'metal'); B(m, .18, .24, .01, 0, 0, .016, '#ffc860', 'screen', 0, .8); B(m, .18, .24, .01, 0, 0, -.016, '#ffc860', 'screen', 0, .8)


@prop(.1, False)
def wrench(m):
    B(m, .03, .3, .012, 0, .1, 0, STEEL, 'metal', 0); A(m, torus(.035, .012, 10, 4, 270).rot(90).rot(0, 0, 135).move(0, .28, 0), STEEL, 'metal')


@prop(.1, False)
def baton(m): A(m, rod((0, -.1, 0), (0, .6, 0), .018, n=6), '#222222', 'rubber')


@prop(.1, False)
def rifle(m):
    B(m, .05, .1, .6, 0, 0, .1, '#2a2c2e', 'metal'); A(m, rod((0, .02, .4), (0, .02, .75), .015, n=6), '#2a2c2e', 'metal'); B(m, .04, .12, .25, 0, -.03, -.3, '#3a3028', 'wood'); B(m, .03, .15, .06, 0, -.12, .15, '#2a2c2e', 'metal', 0)


@prop(.1, False)
def clipboard(m): B(m, .23, .01, .32, 0, 0, 0, '#7a5a3a', 'wood', 0); B(m, .2, .005, .27, 0, .008, .01, '#f0f0e8', 'cloth', 0)


@prop(.1, False)
def gavel(m): A(m, rod((0, -.05, 0), (0, .25, 0), .012, n=6), MAHOG, 'wood'); A(m, hinge((0, .26, 0), .04, .13), MAHOG, 'wood')


@prop(.1, False)
def broom(m): A(m, rod((0, -.9, 0), (0, .5, 0), .015, n=6), OAK, 'wood'); A(m, cyl(.15, .3, 8, .03, y0=-1.15), '#b8a060', 'fur')


@prop(.1, False)
def shovel(m): A(m, rod((0, -.8, 0), (0, .4, 0), .018, n=6), OAK, 'wood'); B(m, .22, .28, .02, 0, -.92, 0, '#666666', 'metal')


@prop(.1, False)
def papers(m):
    R = random.Random(3)
    for i in range(8): A(m, box(.21, .004, .3).rot(0, R.uniform(0, 180)).move(R.uniform(-.5, .5), .003 + i * .004, R.uniform(-.5, .5)), '#d8d4c8', 'cloth')


@prop(.1, False)
def bottle(m): A(m, lathe([(.04, 0), (.04, .2), (.015, .25), (.015, .32), (.001, .32)], 10), '#2a4a2a', 'plastic')


@prop(.1, False)
def suitcase(m): A(m, rbox(.6, .42, .2, .03, (0, .21, 0), 2), '#6a4028', 'leather'); A(m, torus(.06, .012, 8, 4, 180).rot(-90).move(0, .42, 0), '#3a2418', 'leather')


@prop(.1, False)
def limbpart(m):
    A(m, rod((0, 0, -.4), (0, 0, 0), .06, .05, 8), '#8a8478', 'metal'); A(m, ball(.06, 8, 6), '#444444', 'metal'); A(m, rod((0, 0, 0), (.1, 0, .4), .05, .04, 8), '#8a8478', 'metal'); B(m, .1, .08, .22, .12, 0, .48, '#555555', 'metal')


@prop(.1, False)
def chip(m): B(m, .12, .02, .12, 0, .01, 0, '#2a6a3a', 'plastic', 0); B(m, .06, .02, .06, 0, .025, 0, '#222222', 'metal', 0); B(m, .02, .01, .02, 0, .04, 0, '#60c0ff', 'glow', 0, 1)


@prop(.1, False)
def keycard(m): B(m, .06, .004, .09, 0, 0, 0, '#e8e8e8', 'plastic', 0); B(m, .06, .005, .02, 0, 0, .02, '#c03030', 'plastic', 0)


@prop(.1, False)
def tin(m): A(m, cyl(.045, .11, 12), '#b03a2a', 'paint'); A(m, cyl(.046, .01, 12, y0=.105), STEEL, 'metal')


@prop(.1, False)
def scroll(m): A(m, hinge((0, .04, 0), .04, .35), '#e0d4b0', 'cloth'); A(m, hinge((0, .04, 0), .043, .03), '#8a1e1e', 'cloth')


@prop(.1, False)
def lantern(m):
    A(m, cyl(.08, .03, 10), IRON, 'metal'); A(m, cyl(.06, .18, 10, y0=.03), '#ffc070', 'glow', .8); A(m, cyl(.09, .06, 10, .02, y0=.21), IRON, 'metal')
