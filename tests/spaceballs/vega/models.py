from build import *
OWNER = 'vega'
PALE = M('pale', '#e8dcc8'); PALE2 = M('old', '#f0e0c8'); BRONZE = metal('#8a6a3a'); IRON = metal('#3a3430')
PLANK = M('planks', '#ffffff'); COLS = ['#d03030', '#3060c0', '#e8b020', '#30a060', '#a040b0', '#f08030', '#e060a0']

@model()
def pillar(m):
    m.cyl(PALE2, 0, 0, 0, 1.15, .45, n=24, b=.05)
    m.cyl(PALE, 0, 0, .45, 1.0, .3, n=24, b=.04)
    prof = [(.01, .75), (.95, .75), (.95, .9), (.82, 1.05)]
    for i in range(7):
        z = 1.1 + i * .85; r = .8 - i * .012
        prof += [(r, z), (r + .015, z + .4), (r, z + .8), (r - .04, z + .83)]
    prof += [(.74, 7.05), (.8, 7.15), (.8, 7.3), (.9, 7.4), (1.2, 7.9), (1.25, 8.1), (.01, 8.1)]
    m.lathe(PALE, prof, n=24, jit=.015)
    m.box(PALE2, 0, 0, 8.1, 2.7, 2.7, .5, b=.06)
    for i in range(12):
        with m.at(rz=i * 30): m.ball(PALE2, 0, -.98, 7.6, .16, s=(1, .6, 1.6), sub=1)
    m.torus(BRONZE, 0, 0, 7.22, .82, .05, n=24, k=6)
    # torch sconce
    m.box(IRON, 0, -.8, 2.5, .25, .1, .6, b=.02)
    m.tube(IRON, curve([(0, -.8, 2.6), (0, -1.0, 2.6), (0, -1.15, 2.75), (0, -1.2, 2.9)], 4), .035)
    m.rod(M('bark'), (0, -1.15, 2.6), (0, -1.25, 3.2), .05, .07)
    m.lathe(IRON, [(.01, 3.0), (.08, 3.0), (.16, 3.2), (.18, 3.28), (.14, 3.26), (.01, 3.15)], y=-1.25, n=12)
    m.ball(glow('#ff7020'), 0, -1.25, 3.24, .12, s=(1, 1, .6), sub=1)

@model()
def brazier(m):
    m.lathe(PALE2, [(.01, 0), (.6, 0), (.6, .2), (.4, .3), (.3, .5), (.28, .9), (.4, 1.05), (.01, 1.05)], n=16)
    m.lathe(BRONZE, [(.01, 1.0), (.3, 1.02), (.55, 1.25), (.62, 1.42), (.54, 1.4), (.01, 1.2)], n=20)
    m.torus(GOLD, 0, 0, 1.42, .6, .04, n=24, k=6)
    for i in range(4):
        with m.at(rz=i * 90 + 45): m.torus(IRON, 0, -.55, 1.2, .1, .02, n=10, k=4, rx=90)
    m.ball(glow('#ff6010'), 0, 0, 1.32, .45, s=(1, 1, .3), jit=.2)

@model()
def idolsmall(m):
    m.box(PALE2, 0, 0, 0, 1.4, 1.2, .7, b=.05); m.box(PALE, 0, 0, .7, 1.5, 1.3, .12, b=.03)
    m.lathe(PALE, [(.01, .8), (.62, .8), (.6, 1.1), (.5, 1.6), (.42, 2.1), (.32, 2.45), (.15, 2.55), (.01, 2.55)], n=18, jit=.04)
    m.lathe(PALE2, [(.5, 1.9), (.52, 1.95), (.4, 2.35), (.2, 2.55)], n=18)
    m.ball(PALE, 0, -.02, 2.85, .34, s=(.95, 1, 1.1), sub=3)
    m.ball(PALE, 0, -.34, 2.8, .08, s=(1, 1, 1.2))
    for s in (-1, 1):
        m.spike(PALE, (s * .28, 0, 2.9), (s * .85, .05, 3.05), .15, n=8, flat=.35, smooth=True)
        m.ball(PALE2, s * .12, -.3, 2.92, .05)
        m.tube(PALE, curve([(s * .38, 0, 2.3), (s * .55, -.15, 1.9), (s * .4, -.4, 1.7), (s * .12, -.5, 1.72)], 4), .12)
    m.torus(GOLD, 0, -.55, 1.75, .1, .025, n=14, k=5, rx=90)

@model()
def urn(m):
    m.lathe(M('adobe', '#d09060'), [(.01, 0), (.25, 0), (.3, .1), (.45, .4), (.48, .7), (.3, 1.0), (.2, 1.1), (.28, 1.25), (.2, 1.25), (.01, 1.0)], n=18)
    m.torus(BRONZE, 0, 0, .7, .48, .03, n=20, k=5); m.torus(BRONZE, 0, 0, .45, .455, .02, n=20, k=4)
    for s in (-1, 1): m.tube(M('adobe', '#d09060'), [(s * .25, 0, 1.05), (s * .45, 0, 1.05), (s * .45, 0, .85)], .03)

@model()
def rubble(m):
    r = random.Random(4)
    for i in range(8): m.rock(M('rock'), r.uniform(-1, 1), r.uniform(-.8, .8), .1, r.uniform(.2, .55), s=(1, 1, .7), seed=i, sub=2)

@model()
def stalag(m):
    r = random.Random(7)
    for i in range(5):
        h = r.uniform(.8, 2.6) if i else 3.2; w = h * .22
        x, y = (0, 0) if not i else (r.uniform(-.8, .8), r.uniform(-.8, .8))
        m.lathe(M('rock', '#e0d0c0', .6), [(.01, -.1), (w * 1.4, -.1), (w, h * .2), (w * .8, h * .4), (w * .55, h * .6), (w * .3, h * .8), (.02, h)], x, y, 0, n=10, jit=.25, seed=i)

@model(ground=False)
def stalac(m):
    r = random.Random(9)
    for i in range(6):
        h = r.uniform(.8, 2.4); w = h * .18
        m.lathe(M('rock', '#e0d0c0', .6), [(.02, -h), (w * .3, -h * .75), (w * .6, -h * .5), (w * .9, -h * .2), (w * 1.5, .3), (.01, .3)], r.uniform(-1, 1), r.uniform(-1, 1), 0, n=8, jit=.25, seed=i)

@model()
def gate(m):
    m.box(M('old', '#e0d0c0'), 0, 0, 0, 4.2, .6, 4.4, b=.1, seg=2)
    for i in range(3):
        for j in range(3): m.box(PALE, -1.3 + i * 1.3, -.3, .3 + j * 1.35, 1.1, .12, 1.1, b=.06)
    m.cyl(BRONZE, 0, -.34, 2.2, .7, .14, rx=90, n=28, b=.03)
    m.torus(GOLD, 0, -.5, 2.2, .5, .06, rx=90)
    m.torus(GOLD, 0, -.5, 2.2, .25, .04, rx=90, n=20)

@model()
def gateframe(m):
    m.arch(PALE2, 0, 0, 0, 4.2, 3.2, .7, 1.2, n=14, b=.05)
    m.box(PALE, 0, 0, 4.4, 5.6, 1.0, 1.6, b=.05)
    m.cyl(GOLD, 0, -.5, 5.0, .4, .1, rx=90, n=20)

@model()
def cushion(m):
    m.box(M('cloth', '#a03a2a'), 0, 0, 0, 1.1, 2.1, .18, b=.08, seg=2)
    m.box(M('cloth', '#d8b060'), 0, .78, .16, .8, .4, .14, b=.06, seg=2)
    m.box(M('cloth', '#5a6a3a'), 0, -.45, .17, 1.14, 1.1, .04, b=.02)

def counter(m, seed):
    r = random.Random(seed)
    m.box(PLANK, 0, 0, 0, 3.2, 1.0, .85, b=.02); m.box(WOOD, 0, 0, .85, 3.35, 1.1, .08, b=.02)
    for x in (-1.6, 1.6):
        m.box(WOOD, x, .45, 0, .12, .12, 3.0, b=.02); m.box(WOOD, x, -.45, 0, .12, .12, .9, b=.02)
    m.box(PLANK, 0, .48, .9, 3.2, .06, 2.1)
    for k in range(3):
        z = 1.35 + k * .5; m.box(WOOD, 0, .3, z, 3.1, .35, .05)
        x = -1.45
        while x < 1.3:
            w = r.uniform(.16, .3); h = r.uniform(.2, .38); c = r.choice(COLS)
            if r.random() < .25: m.cyl(gloss(c), x + w / 2, .3, z + .05, w * .4, h, n=10)
            else:
                m.box(plain(c), x + w / 2, .3, z + .05, w - .03, .22, h, b=.01)
                m.box(plain('#f4f0e0'), x + w / 2, .185, z + .05 + h * .55, w * .7, .01, h * .25)
                m.box(plain('#202028'), x + w / 2, .185, z + .05 + h * .15, w * .5, .01, h * .3)
            x += w
    m.box(WOOD, 0, .3, 2.95, 3.4, .5, .1, b=.02)

def goods(name, seed, fn):
    @model(name=name)
    def f(m):
        counter(m, seed)
        with m.at(0, -.2, .93): fn(m)

def shirt(m):
    for i in range(4):
        for k in range(4 - i % 2): m.box(M('cloth', ['#f0f0f0', '#202020', '#c03030', '#3060c0'][i]), -1.1 + i * .7, 0, k * .07, .5, .4, .065, b=.02)
    T = [(-.2, 0), (.2, 0), (.2, .35), (.35, .3), (.4, .45), (.15, .58), (-.15, .58), (-.4, .45), (-.35, .3), (-.2, .35)]
    for i in range(3):
        m.wall(M('cloth', ['#202020', '#f0f0f0', '#c03030'][i]), T, .04, -1 + i, .25, .55, b=.01)
        m.box(plain('#f0c020'), -1 + i, .225, .85, .25, .01, .08)
def book(m):
    for i in range(5):
        for k in range(5): m.box(plain(COLS[(i + k) % 7]), -1.2 + i * .6, 0, k * .03, .36, .28, .028, rz=(k * 7) % 10 - 5)
        m.box(plain(COLS[i]), -1.2 + i * .6, .22, .15, .3, .03, .4, rx=-12)
        m.box(plain('#ffffff'), -1.2 + i * .6, .2, .25, .2, .02, .2, rx=-12)
def lunch(m):
    for i in range(5):
        x = -1.2 + i * .6; c = gloss(COLS[i])
        m.box(c, x, 0, 0, .4, .18, .28, b=.03, seg=2); m.box(plain('#f0e0a0'), x, -.09, .06, .28, .01, .16)
        m.tube(CHROME, [(x - .08, 0, .28), (x - .06, 0, .34), (x + .06, 0, .34), (x + .08, 0, .28)], .012)
        m.cyl(gloss(COLS[(i + 2) % 7]), x + .27, 0, 0, .06, .25, n=12); m.cyl(CHROME, x + .27, 0, .25, .062, .06, n=12)
def cereal(m):
    for row, n in enumerate((7, 5, 3)):
        for i in range(n):
            x = (i - (n - 1) / 2) * .34
            m.box(plain('#e06020' if (i + row) % 2 else '#3050c0'), x, 0, row * .4, .3, .12, .4, b=.01)
            m.box(plain('#ffe040'), x, -.062, row * .4 + .28, .24, .01, .08)
            m.cyl(plain('#f8f0e0'), x, -.06, row * .4 + .14, .09, .01, rx=90, n=12)
def flamer(m):
    for i in range(3):
        x = -1 + i
        m.box(plain('#202020'), x, .05, 0, .7, .08, .5, b=.02); m.box(plain('#e04010'), x, .005, .38, .6, .01, .08)
        m.rod(gloss('#c02020'), (x - .28, -.08, .18), (x + .05, -.08, .18), .08, n=12)
        m.rod(STEEL, (x + .05, -.08, .18), (x + .3, -.08, .18), .025); m.rod(DARK, (x + .25, -.08, .18), (x + .32, -.08, .18), .04)
        m.box(DARK, x - .1, -.08, .02, .06, .05, .12)
def doll(m):
    for i in range(4):
        x = -1.05 + i * .7
        m.box(plain('#204080'), x, .1, 0, .5, .06, .65, b=.01); m.box(plain('#ffd040'), x, .065, .52, .42, .01, .09)
        m.lathe(M('cloth', '#3a5a2a'), [(.01, .05), (.13, .05), (.1, .25), (.06, .32), (.01, .32)], x, -.05, 0, n=12)
        m.ball(plain('#b08850'), x, -.05, .38, .09)
        for s in (-1, 1): m.spike(plain('#b08850'), (x + s * .07, -.05, .39), (x + s * .2, -.05, .43), .035, n=5, flat=.4)
for i, f in enumerate((shirt, book, lunch, cereal, flamer, doll)): goods('g_' + f.__name__, i, f)

@model()
def stock(m):
    r = random.Random(3); C = plain('#a88458')
    for x, y, z, s in ((0, 0, 0, .8), (.85, .1, 0, .7), (.3, 0, .64, .6)):
        with m.at(x, y, z, rz=r.uniform(-12, 12)):
            m.box(C, 0, 0, 0, s, s * .8, s * .8, b=.01); m.box(plain('#c8b088'), 0, 0, s * .8, s * .15, s * .81, .005); m.box(plain('#c03020'), 0, -s * .4, s * .3, s * .5, .01, s * .2)

@model()
def bed(m):
    BLUE = M('cloth', '#7890c8')
    m.box(gloss('#8a90a0'), 0, 0, 0, 3.5, 3.0, .35, b=.06)
    m.box(M('cloth', '#e8ecf4'), 0, 0, .35, 3.3, 2.8, .25, b=.1, seg=2)
    m.sheet(BLUE, lambda u, v: (-1.75 + u * 3.5, -1.5 + v * 2.0, .66 - max(0, abs(u - .5) - .45) * 6 - max(0, .05 - v) * 6 + .03 * noise.noise(V((u * 8, v * 6, 0)))), 30, 18, uvr=(0, 0, 3.5, 2))
    for i, c in enumerate(['#d06060', '#e0c060', '#60a0d0', '#70b080', '#b070c0', '#e09050']):
        m.box(M('cloth', c), -1.25 + i * .5, -.9 + (i % 2) * .6, .69, .36, .36, .015, rz=i * 20)
    m.box(M('cloth', '#e8ecf4'), 0, .5, .6, 3.4, .3, .1, b=.04, seg=2)
    for x in (-1.05, 0, 1.05): m.box(M('cloth', '#d0d8e8'), x, 1.1, .58, .9, .45, .2, b=.09, seg=2, rx=10)
    G = M('cloth', '#8c9098')
    m.box(G, 0, 1.55, 0, 4.4, .25, 2.4, b=.06, seg=2)
    for i in range(10):
        for j in range(4): m.ball(G, -1.98 + i * .44, 1.42, .85 + j * .42, .24, s=(1, .35, .95), sub=2)
    for i in range(9):
        for j in range(3): m.ball(CHROME, -1.76 + i * .44, 1.38, 1.06 + j * .42, .025, sub=1)

@model()
def nightstand(m):
    m.box(gloss('#9aa0ac'), 0, 0, 0, .8, .7, .7, b=.04)
    for z in (.2, .48): m.box(CHROME, 0, -.36, z, .3, .03, .04)
    m.lathe(CHROME, [(.01, .7), (.15, .7), (.05, .8), (.03, 1.1), (.01, 1.1)], n=12)
    m.lathe(glow('#c8b090'), [(.22, 1.05), (.14, 1.35)], n=16)
    m.box(plain('#a02020'), .25, -.2, .7, .2, .26, .05, rz=15)

@model(ground=False)
def dryer(m):
    W = gloss('#f2f0ea'); R = gloss('#c82020')
    m.lathe(W, [(.01, -.7), (.2, -.7), (.26, -.62), (.28, -.4), (.28, .2), (.25, .45), (.19, .62), (.19, .72), (.01, .72)], n=28, rx=90)
    m.lathe(R, [(.285, -.25), (.285, -.1)], n=28, rx=90)
    m.lathe(CHROME, [(.195, .6), (.2, .62), (.2, .73), (.17, .73)], n=24, rx=90)
    for i in range(5): m.box(DARK, 0, -.725, -.14 + i * .065, .3, .02, .02)
    m.cyl(DARK, 0, .7, 0, .18, .02, rx=-90, n=20)
    m.tube(W, curve([(0, .3, -.15), (0, .32, -.4), (0, .38, -.65), (0, .42, -.8)], 4), .1, n=12)
    m.box(R, 0, .2, -.45, .06, .06, .12, b=.02)
    m.tube(BLACK, curve([(0, .42, -.8), (0, .5, -.95), (.1, .8, -.95), (.2, 1.0, -.9)], 4), .025)

@model()
def campfire(m):
    r = random.Random(1)
    for i in range(11):
        a = i / 11 * 6.283; m.rock(ROCK, math.cos(a) * .6, math.sin(a) * .6, .08, r.uniform(.14, .2), seed=i, sub=2)
    m.cyl(M('ash'), 0, 0, 0, .55, .04, n=16)
    for i in range(5):
        a = i / 5 * 6.283; m.rod(M('bark', '#806050'), (math.cos(a) * .4, math.sin(a) * .4, .05), (math.cos(a) * .05, math.sin(a) * .05, .45), .06, .04)
    m.ball(glow('#ff5010'), 0, 0, .05, .3, s=(1, 1, .25))

@model()
def log(m):
    m.tube(M('bark', '#c0a080'), curve([(-1.1, 0, .2), (-.3, .03, .21), (.4, -.02, .2), (1.1, 0, .2)], 3), .21, n=14, jit=.06)
    for s in (-1, 1): m.cyl(M('planks'), s * 1.1, 0, .2, .19, .01, ry=s * 90, n=14)
    m.rod(M('bark', '#c0a080'), (.5, 0, .3), (.7, .25, .45), .05, .03)
