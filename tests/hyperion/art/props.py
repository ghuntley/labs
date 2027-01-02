from reg import *


@model(.8)
def piano(m):
    """Grand piano; keyboard toward -Y."""
    E = gloss('#08080a')
    out = [(-.75, 0), (.75, 0), (.75, .45), (.6, .8), (.3, 1.1), (.15, 1.5), (0, 1.85), (-.35, 2.0), (-.65, 1.85), (-.75, 1.5)]
    m.prism(E, out, .32, z=.62, b=.02)
    m.prism(GOLD, [(x * .9 - .02, y * .92 + .08) for x, y in out], .01, z=.94)
    with m.at(-.75, 0, .95, ry=-35): m.prism(E, [(x + .75, y) for x, y in out], .025)
    m.rod(E, (.5, .7, .94), (.42, .7, 1.75), .012, n=4)
    m.box(E, 0, -.15, .62, 1.5, .32, .1); m.box(plain('#f0ece0'), 0, -.2, .72, 1.3, .16, .025)
    for i in range(36):
        if i % 7 not in (2, 6): m.box(E, -.62 + i * .036, -.16, .745, .014, .09, .015)
    m.box(E, 0, .12, .95, .7, .02, .3, rx=-15)
    for x, y in ((-.6, .1), (.6, .1), (-.3, 1.7)): m.cyl(E, x, y, 0, .04, .62, .07, 8)
    m.box(E, 0, .25, .1, .2, .05, .52)
    m.box(M('leather', '#302020'), 0, -.75, .42, .8, .36, .1, .03)
    for x in (-.35, .35): m.box(E, x, -.75, 0, .05, .3, .42)


@model()
def table(m):
    m.box(WOOD, 0, 0, .72, 2.2, 1.1, .06, .02)
    for sx in (-1, 1):
        for sy in (-1, 1): m.cyl(WOOD, sx * .95, sy * .42, 0, .035, .72, .05, 8)


@model()
def banquet(m):
    m.box(WOOD, 0, 0, .72, 7, 1.6, .08, .02); m.box(M('cloth', '#e8e0d0'), 0, 0, .8, 7.1, .7, .01)
    for x in (-3, 0, 3): m.box(WOOD, x, 0, 0, .15, 1.2, .72)
    for i in range(6):
        x = -2.75 + i * 1.1
        for s in (-1, 1):
            m.cyl(gloss('#f0f0f0'), x, s * .55, .8, .14, .015, n=12); m.lathe(GOLD, [(.04, 0), (.01, .03), (.01, .1), (.04, .14), (.045, .2)], x + .2, s * .4, .8, 8)
        if i % 2 == 0:
            m.cyl(plain('#f0e8d0'), x + .5, 0, .81, .025, .25, n=6); m.ball(WARM, x + .5, 0, 1.1, .025, (1, 1, 1.8), 1)
        else: m.ball(plain('#a04020'), x + .5, 0, .86, .16, (1.3, 1, .5), 2)


@model()
def chair(m):
    m.box(WOOD, 0, 0, .42, .46, .46, .05, .01)
    for sx in (-1, 1):
        for sy in (-1, 1): m.box(WOOD, sx * .2, sy * .2, 0, .045, .045, .42 if sy < 0 else 1.0)
    m.box(WOOD, 0, .2, .7, .42, .03, .25)


@model()
def throne(m):
    m.box(GOLD, 0, 0, 0, 1, .8, .5, .05); m.box(M('cloth', '#801018'), 0, -.02, .5, .8, .7, .12, .04)
    m.wall(GOLD, [(-.5, .5), (.5, .5), (.5, 1.8), (0, 2.3), (-.5, 1.8)], .12, 0, .36, 0, .03)
    m.wall(M('cloth', '#801018'), [(-.36, .6), (.36, .6), (.36, 1.7), (0, 2.05), (-.36, 1.7)], .05, 0, .29, 0)
    for s in (-1, 1): m.box(GOLD, s * .48, 0, .5, .1, .8, .3, .03)


@model()
def desk(m):
    m.box(WOOD, 0, 0, .72, 1.8, .9, .05, .01)
    for s in (-1, 1): m.box(WOOD, s * .65, 0, 0, .45, .8, .72, .01)
    m.box(WOOD, 0, .38, .3, 1, .03, .42)
    m.box(plain('#e8e4d8'), -.2, -.1, .77, .3, .22, .03, rz=10); m.cyl(BRONZE, .6, .2, .77, .08, .03); m.rod(BRONZE, (.6, .2, .8), (.6, .2, 1.15), .012)
    m.cyl(gloss('#1a5a30'), .6, .2, 1.12, .16, .1, .08, 10); m.cyl(WARM, .6, .2, 1.115, .13, .01, n=10)


@model()
def console(m):
    m.box(M('metal', '#808890', .5), 0, 0, 0, 2, .8, .8, .04); m.box(DARK, 0, -.05, .8, 2, .8, .12, .03, rx=15)
    m.box(DARK, 0, .3, .8, 2, .15, .9, .03)
    for i in range(3): m.box(glow(['#206080', '#308060', '#806020'][i]), -.62 + i * .62, .22, 1.15, .52, .02, .4)
    for i in range(10): m.box(glow('#40c080' if i % 3 else '#c04020'), -.8 + i * .18, -.15, .93, .08, .08, .02, rx=15)


@model()
def holopit(m):
    m.lathe(M('leather', '#5a4a40'), [(2.2, 0), (2.2, .45), (2.9, .45), (3.1, 1.0), (3.4, 1.0), (3.4, 0)], n=32, arc=280, a0=-50)
    m.cyl(DARK, 0, 0, 0, 1.2, .15, 1.1, 32); m.torus(CYAN, 0, 0, .16, 1.0, .03, 32, 4); m.cyl(glow('#103040'), 0, 0, .15, .9, .01, n=32)


@model()
def bed(m):
    m.box(STEEL, 0, 0, .4, 1, 2.1, .1); m.box(M('cloth', '#f0f0f0'), 0, 0, .5, .95, 2, .18, .05); m.box(M('cloth', '#ffffff'), 0, .75, .68, .6, .35, .12, .05)
    m.box(M('cloth', '#7090a0'), 0, -.35, .52, 1, 1.3, .19, .04)
    for sx in (-1, 1):
        for sy in (-1, 1): m.box(STEEL, sx * .45, sy, 0, .04, .04, .9 if sy > 0 else .7)
    m.box(DARK, .9, .9, 0, .05, .05, 1.3); m.box(DARK, .9, .9, 1.3, .5, .1, .36); m.box(glow('#30c080'), .9, .84, 1.34, .42, .02, .28)


@model()
def shelf(m):
    r = random.Random(3); m.box(WOOD, 0, .18, 0, 2, .04, 2.6)
    for s in (-1, 1): m.box(WOOD, s, 0, 0, .06, .4, 2.6)
    for j in range(6):
        z = .05 + j * .5; m.box(WOOD, 0, 0, z, 2, .4, .04)
        if j == 5: break
        x = -.95
        while x < .85:
            w = r.uniform(.04, .1); h = r.uniform(.25, .4)
            m.box(plain(r.choice(['#5a1a14', '#1a3a2a', '#2a2a4a', '#6a5030', '#3a2a20', '#7a6a50'])), x + w / 2, 0, z + .04, w * .95, .26, h); x += w


@model()
def bar(m):
    m.box(WOOD, 0, 0, 0, 6, .7, 1.05, .02); m.box(M('wood', '#806050'), 0, -.05, 1.05, 6.3, .95, .07, .02); m.rod(BRONZE, (-3, -.5, .2), (3, -.5, .2), .03)
    m.box(WOOD, 0, 1.8, 0, 6, .4, 2.8); r = random.Random(1)
    for j in range(3):
        m.box(WOOD, 0, 1.5, 1.2 + j * .5, 6, .3, .04); m.box(glow('#805020'), 0, 1.59, 1.6 + j * .5, 5.8, .02, .03)
        for i in range(22): m.lathe(gloss(r.choice(['#3a5a20', '#6a3010', '#a08040', '#203040'])), [(.04, 0), (.04, .18), (.015, .24), (.015, .3)], -2.7 + i * .26, 1.5, 1.24 + j * .5, 6)
    for i in range(5): m.cyl(IRONM, -2.4 + i * 1.2, -1, 0, .03, .7, n=6); m.cyl(M('leather', '#602020'), -2.4 + i * 1.2, -1, .7, .2, .08, n=12)


@model()
def sofa(m):
    L = M('leather', '#8a6a58')
    m.box(L, 0, 0, .1, 2.2, .9, .35, .06, seg=2); m.box(L, 0, .35, .3, 2.2, .25, .6, .08, seg=2)
    for s in (-1, 1): m.box(L, s * 1.05, 0, .1, .25, .95, .55, .08, seg=2); m.box(L, s * .46, -.08, .42, .9, .7, .14, .05, seg=2)


@model()
def pew(m):
    m.box(WOOD, 0, 0, .42, 4, .45, .05); m.box(WOOD, 0, .25, .5, 4, .05, .5, rx=-8)
    for x in (-2, 0, 2): m.box(WOOD, x, .05, 0, .07, .6, .95)


@model()
def altar(m):
    S = M('marble', '#c8c0b8')
    m.box(S, 0, 0, 0, 6, 4, .3); m.box(S, 0, 0, .3, 5, 3, .3); m.box(S, 0, 0, .6, 3.4, 1.3, 1.1, .05); m.box(S, 0, 0, 1.7, 3.8, 1.6, .15, .03)
    for s in (-1, 1): m.cyl(GOLD, s * 1.4, 0, 1.85, .05, .5, n=8); m.ball(WARM, s * 1.4, 0, 2.42, .05, (1, 1, 1.8), 1)


@model(.5, False)
def cross(m):
    """The jewelled cross of the basilica."""
    m.box(GOLD, 0, 0, 0, .5, .3, 4, .05); m.box(GOLD, 0, 0, 2.5, 2.6, .3, .5, .05)
    r = random.Random(1)
    for i in range(40):
        x, z = (r.uniform(-.15, .15), r.uniform(.2, 3.9)) if i % 3 else (r.uniform(-1.2, 1.2), 2.75 + r.uniform(-.15, .15))
        m.ball(glow(r.choice(['#c0c0ff', '#2040ff', '#ff2010', '#ffffff', '#20c080'])), x, -.16, z, r.uniform(.04, .08), sub=1, smooth=False)


@model(0, False)
def cruciform(m):
    C = glow('#a02820')
    m.ball(C, 0, 0, 0, .1, (.6, .3, 1.6), 2); m.ball(C, 0, 0, .05, .1, (1.2, .3, .5), 2); m.ball(C, 0, 0, -.06, .07, (1, .35, .5), 1)


@model()
def brazier(m):
    for i in range(3): a = i * 2.09; m.rod(IRONM, (math.cos(a) * .4, math.sin(a) * .4, 0), (math.cos(a) * .15, math.sin(a) * .15, .9), .03, n=5)
    m.lathe(IRONM, [(.05, .8), (.3, .9), (.45, 1.15), (.42, 1.15), (.05, .95)], n=14); m.ball(glow('#ff6010'), 0, 0, 1.05, .32, (1, 1, .4), 2)
    m.mark('fire', 0, 0, 1.2)


@model()
def campfire(m):
    for i in range(9): a = i * .7; m.rock(ROCK, math.cos(a) * .7, math.sin(a) * .7, .05, .18, seed=i, sub=1)
    for i in range(5): a = i * 1.26; m.rod(M('bark', '#403028'), (math.cos(a) * .5, math.sin(a) * .5, .05), (0, 0, .5), .06, n=5)
    m.ball(glow('#ff5010'), 0, 0, .08, .35, (1, 1, .3), 1); m.mark('fire', 0, 0, .3)


@model()
def pyre(m):
    r = random.Random(2)
    for i in range(40): m.cbox(plain(r.choice(['#e8e0c8', '#d8ccb0', '#c0b090'])), r.gauss(0, .4), r.gauss(0, .4), .03 + abs(r.gauss(0, .25)), .3, .4, .04, rz=r.uniform(0, 180), rx=r.uniform(-20, 20))
    m.mark('fire', 0, 0, .4)


@model()
def torch(m):
    m.cyl(WOOD, 0, 0, 0, .04, 1.8, .05, 6); m.cyl(IRONM, 0, 0, 1.7, .06, .2, .1, 8); m.mark('fire', 0, 0, 1.95)


@model()
def crate(m):
    m.box(M('planks', '#c0a078', .5), 0, 0, 0, 1, 1, 1, .02)
    for z in (0, .88):
        m.box(M('planks', '#907050', .5), 0, 0, z, 1.04, 1.04, .12)
    for sx in (-1, 1):
        for sy in (-1, 1): m.box(M('planks', '#907050', .5), sx * .46, sy * .46, 0, .12, .12, 1)


@model()
def cargo(m):
    m.box(M('metal', '#7a8478', .5), 0, 0, 0, 1.6, 1, 1, .06)
    for x in (-.5, .5): m.box(DARK, x, 0, -.0, .1, 1.04, 1.02)
    m.box(glow('#40c080'), 0, -.51, .6, .2, .02, .06)


@model()
def container(m):
    m.box(M('iron', '#ffffff'), 0, 0, 0, 2.5, 6, 2.6, .04)
    for sx in (-1, 1):
        for sy in (-1, 1): m.box(DARK, sx * 1.22, sy * 2.97, 0, .12, .12, 2.62)


@model()
def barrel(m):
    m.lathe(M('planks', '#b08860', .5), [(0, 0), (.28, 0), (.34, .45), (.28, .9), (0, .9)], n=14)
    for z, r_ in ((.15, .305), (.45, .345), (.75, .305)): m.torus(IRONM, 0, 0, z, r_, .015, 14, 4)


@model()
def cube(m):
    """Möbius cube."""
    m.box(gloss('#1a1c20'), 0, 0, 0, 1.2, .8, .8, .05)
    for s in (-1, 1): m.box(STEEL, s * .45, 0, -.005, .06, .82, .81)
    m.torus(glow('#8060ff'), 0, -.41, .4, .18, .015, 20, 4, rx=90)


@model()
def device(m):
    m.box(DARK, 0, 0, 0, .8, .8, .5, .05); m.ball(CHROME, 0, 0, .9, .3, sub=3)
    for k in range(3): m.torus(STEEL, 0, 0, .9, .5, .025, 24, 4, rx=k * 60, ry=30)
    m.ball(glow('#40ff80'), .25, -.41, .3, .04, sub=1)


@model()
def relic(m):
    """A point of interest: lectern with a journal."""
    m.lathe(M('marble', '#b0a898'), [(.35, 0), (.3, .1), (.12, .2), (.1, .9), (.25, 1.0)], n=10)
    with m.at(0, 0, 1.05, rx=20):
        m.box(WOOD, 0, 0, -.04, .6, .45, .05, .01)
        for s in (-1, 1): m.box(plain('#e8dcc0'), s * .13, 0, .01, .25, .34, .03, ry=s * 6)


@model(.3, False)
def shard(m):
    """Collectible memory."""
    m.lathe(M('crystal', '#e0a040'), [(0, -.3), (.13, 0), (0, .3)], n=6, smooth=False)
    m.torus(GOLD, 0, 0, 0, .24, .012, 24, 4, rx=70)


@model()
def rod(m):
    m.cyl(metal('#b87333'), 0, 0, 0, .03, 2.4, .015, 6); m.ball(BRONZE, 0, 0, 2.4, .07, sub=1)
    for i in range(3): a = i * 2.09; m.rod(DARK, (0, 0, .6), (math.cos(a) * .4, math.sin(a) * .4, 0), .015, n=4)


@model(.5, False)
def sculpture(m):
    """Twenty-metre rotating sculpture of the Shrike Church."""
    r = random.Random(5)
    for i in range(40):
        t = i / 40; a = t * 12; z = (t - .5) * 20; R = 2 + 4 * math.sin(t * math.pi)
        d = V((math.cos(a), math.sin(a), r.uniform(-.3, .6)))
        m.spike(CHROME if i % 3 else M('gloss', r.choice(['#a01010', '#c08020', '#204080'])), V((0, 0, z)), V((0, 0, z)) + d * R * 1.5, .6, 4, .3, bend=(0, 0, 1.5))
    m.tube(CHROME, [(0, 0, -11), (0, 0, 11)], [.2, .2], 6)


@model(0, False)
def chandelier(m):
    m.rod(IRONM, (0, 0, 0), (0, 0, 6), .03, n=4); m.torus(BRONZE, 0, 0, 0, 1.5, .05, 24, 6); m.torus(BRONZE, 0, 0, .8, .8, .04, 16, 6)
    for i in range(10):
        a = i * .628; x, y = math.cos(a) * 1.5, math.sin(a) * 1.5
        m.cyl(plain('#f0e8d0'), x, y, 0, .03, .2, n=5); m.ball(WARM, x, y, .27, .04, (1, 1, 1.7), 1)
        if i % 2: m.rod(IRONM, (x, y, 0), (0, 0, 1.6), .015, n=3)


@model()
def pipes(m):
    for i, (z, r_) in enumerate(((1, .3), (1.8, .2), (2.6, .4), (4, .25))):
        m.rod(RUST if i % 2 else M('metal', '#707880'), (-5, 0, z), (5, 0, z), r_, n=10)
        for x in (-3, 0, 3): m.cyl(DARK, x, 0, z, r_ * 1.25, .15, n=10, ry=90)
    m.tube(RUST, curve([(2, 0, 4), (2, -.5, 5), (2, -3, 5.5)], 4), .25, 8)


@model()
def machine(m):
    K = M('metal', '#6a7078')
    m.box(K, 0, 0, 0, 3, 2, 2.2, .1); m.cyl(K, -.6, 0, 2.2, .7, 1.5, n=14); m.cyl(RUST, .8, .3, 2.2, .2, 4, n=8)
    for i in range(6): m.box(DARK, 0, -1.01, .4 + i * .2, 2, .05, .08)
    m.box(glow('#ff4020'), 1, -1.02, 1.8, .3, .05, .15); m.torus(BRONZE, -.6, 0, 3, .75, .06, 16, 4)


@model()
def rack(m):
    m.box(gloss('#15171a'), 0, 0, 0, .8, 1, 2.2, .02); r = random.Random(4)
    for j in range(14):
        for i in range(4):
            if r.random() < .6: m.box(glow(r.choice(['#20c060', '#2080ff', '#c08020'])), -.25 + i * .16, -.505, .2 + j * .14, .08, .01, .025)


@model()
def rug(m):
    m.box(M('cloth', '#7a2020'), 0, 0, 0, 4, 6, .02); m.box(M('cloth', '#c09848'), 0, 0, .005, 3.5, 5.5, .02); m.box(M('cloth', '#5a1818'), 0, 0, .01, 3.2, 5.2, .02)


@model()
def grave(m):
    m.ball(M('dirt'), 0, 0, 0, 1, (.6, 1.2, .3), 2, flat=0); m.box(WOOD, 0, -1.1, 0, .1, .08, 1.2); m.box(WOOD, 0, -1.1, .8, .6, .08, .1)


@model()
def stall(m):
    m.box(PLANK, 0, 0, 0, 3, 1.2, .9)
    for sx in (-1, 1):
        for sy in (-1, 1): m.box(WOOD, sx * 1.45, sy * .6, 0, .08, .08, 2.6 if sy > 0 else 2.2)
    m.sheet(M('sail', '#ffffff'), lambda u, v: ((u - .5) * 3.4, -1 + v * 1.9, 2.1 + v * .55 - .08 * math.sin(u * 9.4) ** 2), 9, 2, uvr=(0, 0, 3, 2))
    r = random.Random(1)
    for i in range(14): m.ball(plain(r.choice(['#c06020', '#a02020', '#c0a030', '#608030'])), r.uniform(-1.3, 1.3), r.uniform(-.4, .4), .98, .1, sub=1)


@model()
def cart(m):
    m.box(PLANK, 0, 0, .7, 1.6, 2.6, .1)
    for s in (-1, 1):
        m.box(PLANK, s * .8, 0, .8, .06, 2.6, .5); m.torus(WOOD, s * .95, 0, .6, .58, .05, 16, 4, ry=90)
        for k in range(4): m.cbox(WOOD, s * .95, 0, .6, .04, 1.15, .05, rx=k * 45)
        m.rod(WOOD, (s * .5, -1.3, .75), (s * .4, -3, .5), .04, n=5)


@model()
def lanterns(m):
    """A string of festival lanterns."""
    pts = [V((-6 + i, 0, 4 - 1.2 * math.sin(i / 12 * math.pi))) for i in range(13)]
    m.tube(BLACK, pts, .015, 3)
    for i, p in enumerate(pts[1:-1]): m.ball(glow(['#ff9040', '#ff5030', '#ffc060'][i % 3]), p.x, 0, p.z - .2, .16, (1, 1, 1.25), 1)


@model()
def pod(m):
    """Treeship environment pod."""
    for i in range(10):
        a = i * math.pi / 5
        m.tube(M('wood', '#c09060'), [(math.cos(a) * 5.5 * math.cos(t), math.sin(a) * 5.5 * math.cos(t), 2.5 + 5 * math.sin(t)) for t in [-.6 + k * .215 for k in range(11)]], .15, 6)
    m.cyl(M('grass'), 0, 0, -.3, 4.6, .3, n=24); m.cyl(WOOD, 0, 0, -.6, 4.4, .3, 4.7, 24)


@model(.5, False)
def datatower(m):
    r = random.Random(7)
    m.box(gloss('#08080c'), 0, 0, 0, 16, 16, 120)
    for i in range(30): m.box(glow('#c01818' if i % 4 else '#ffb020'), 0, 0, r.uniform(0, 118), 16.3 if i % 2 else r.uniform(2, 12), 16.3, r.uniform(.3, 1.5))
    for sx in (-1, 1):
        for sy in (-1, 1): m.box(glow('#ff2020'), sx * 8, sy * 8, 0, .4, .4, 120)


@model(.5, False)
def datapyramid(m):
    m.cyl(M('crystal', '#5030c0'), 0, 0, 0, 40, 60, .5, 4, smooth=False)
    for i in range(6): m.cyl(glow('#a080ff'), 0, 0, i * 10, 40.5 - i * 6.6, .6, 40.1 - i * 6.6, 4, smooth=False)


@model(0, False)
def ring(m):
    m.torus(glow('#ffc860'), 0, 0, 0, 5, .12, 48, 6, rx=90)
    for i in range(4):
        with m.at(ry=i * 90 + 45): m.prism(glow('#ffe0a0'), [(0, -.5), (.5, 0), (0, .5), (-.5, 0)], .1, 5.6, 0, 0, rx=90)


# ------------------------------------------------------------ hand props: grip at origin, pointing along -Y
@model(0, False)
def sword(m):
    m.loft(metal('#c8ccd4'), [(-.1, .028, .006, 0), (-.8, .022, .005, 0), (-.95, .002, .002, 0)], 4, False)
    m.box(BRONZE, 0, -.09, -.015, .22, .03, .03); m.rod(M('leather'), (0, -.08, 0), (0, .1, 0), .017, n=6); m.ball(BRONZE, 0, .12, 0, .028, sub=1)


@model(0, False)
def mallet(m):
    m.rod(WOOD, (0, .15, 0), (0, -.6, 0), .02, n=6); m.cyl(M('wood', '#a08060'), 0, -.6, -.13, .08, .26, n=10)


@model(0, False)
def rifle(m):
    m.box(DARK, 0, -.2, -.02, .06, .6, .1, .01); m.rod(STEEL, (0, -.5, .04), (0, -.85, .04), .018, n=8)
    m.box(DARK, 0, .2, -.05, .05, .3, .12, .01); m.box(DARK, 0, 0, -.14, .04, .05, .13, rx=-15); m.box(DARK, 0, -.22, -.16, .04, .08, .15)
    m.box(CYAN, 0, -.3, .08, .065, .2, .015); m.box(DARK, 0, -.15, .08, .04, .16, .05)


@model(0, False)
def pistol(m):
    m.box(DARK, 0, -.07, .03, .03, .2, .04, .005); m.box(plain('#e0d8c8'), 0, 0, -.08, .03, .045, .11, .005, rx=-12)


@model(0, False)
def blade(m):
    m.loft(CHROME, [(0, .03, .01, 0), (-.3, .05, .012, 0), (-.9, .002, .002, 0)], 4, False)


@model(0, False)
def shield(m):
    m.wall(M('plain', '#ffffff'), [(-.3, .4), (.3, .4), (.3, 0), (0, -.45), (-.3, 0)], .04, b=.01); m.box(GOLD, 0, -.025, -.3, .06, .02, .68); m.box(GOLD, 0, -.025, .12, .56, .02, .06)


@model(0, False)
def baby(m):
    m.ball(M('cloth', '#f0e8e0', .3), 0, 0, 0, .13, (1.7, 1, .9), 3); m.ball(plain('#e0b098'), .19, 0, .05, .075, sub=2)
    m.ball(M('cloth', '#d8c8c0', .3), .2, .01, .03, .09, (1, 1.05, 1), 2)


@model(0, False)
def stetson(m):
    C = M('cloth', '#7a5a3a', .3)
    m.lathe(C, [(.1, 0), (.095, .08), (.06, .12), (0, .1)], n=16, s=(.85, 1, 1)); m.lathe(C, [(.09, 0), (.2, .01), (.23, .05)], n=20, s=(.9, 1, 1)); m.lathe(C, [(.23, .045), (.2, .005), (.09, -.005)], n=20, s=(.9, 1, 1))
