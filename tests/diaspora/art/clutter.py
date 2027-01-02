# Small things scattered procedurally through the places of the story.
from reg import *


@model(.8)
def crate(m):
    m.box(hull('#8a9098'), 0, 0, 0, .9, .6, .55, .03)
    for s in (-1, 1): m.box(DARK, s * .3, 0, -.005, .08, .63, .57, .01)
    m.box(M('steel', '#c08030'), 0, -.31, .25, .2, .03, .08)


@model(.8)
def canister(m):
    m.lathe(hull('#b0b4b8'), [(0, 0), (.22, 0), (.25, .04), (.25, .8), (.18, .95), (.06, 1), (.06, 1.1), (0, 1.1)], n=16)
    for z in (.2, .6): m.torus(DARK, 0, 0, z, .255, .02, 16, 4)
    m.cyl(M('steel', '#b04030'), 0, 0, 1.1, .08, .03, n=10)


@model(.6)
def cables(m):
    r = random.Random(3)
    for i in range(4):
        pts = [(math.cos(a) * (.5 + i * .06 + .05 * math.sin(a * 3)), math.sin(a) * (.4 + i * .05), .03 + i * .012) for a in [k / 20 * 9 for k in range(21)]]
        pts.append((1.4 + r.random(), r.uniform(-.6, .6), .03))
        m.tube(plain(r.choice(['#202226', '#6a2a20', '#2a3a5a'])), pts, .025, 5)


@model(.8)
def console(m):
    m.box(hull('#707880'), 0, 0, 0, .7, .5, .9, .03)
    m.box(DARK, 0, 0, .9, .8, .55, .08, .02, rx=20)
    m.box(glow('#3070b0'), 0, -.02, .99, .6, .36, .02, rx=20)


@model(.8)
def jars(m):
    r = random.Random(5)
    for i, (x, y, s) in enumerate(((0, 0, 1), (.5, .15, .75), (.2, -.45, .6))):
        m.lathe(M('shell', r.choice(['#b0603a', '#c08850', '#8a5038'])), [(0, 0), (.16, 0), (.26, .2), (.27, .4), (.16, .62), (.12, .7), (.15, .74), (.11, .74), (.1, .66)], x, y, 0, n=16, s=s)


@model(.8)
def basket(m):
    m.lathe(M('cloth', '#b08a50'), [(0, 0), (.25, 0), (.35, .35), (.33, .36), (.24, .03)], n=16)
    r = random.Random(2)
    for i in range(9): m.ball(gloss(r.choice(['#c04020', '#e0a020', '#80a030'])), r.uniform(-.18, .18), r.uniform(-.18, .18), .3 + r.uniform(0, .08), .08, sub=2)


@model(.6)
def sacks(m):
    for i, (x, y, z) in enumerate(((0, 0, .15), (.6, .1, .15), (.3, .05, .42))):
        m.ball(M('cloth', '#b8a080'), x, y, z, .3, (1.1, .75, .5), 2, jit=.12, seed=i, rz=i * 20)


@model(.6)
def pebbles(m):
    r = random.Random(8)
    for i in range(14):
        a, d = r.uniform(0, TAU), r.uniform(0, 1.2)
        m.rock(M('rock'), math.cos(a) * d, math.sin(a) * d, 0, r.uniform(.04, .16), (1, .8, .6), seed=i, sub=1, rz=r.uniform(0, 360))


@model(.6)
def twigs(m):
    r = random.Random(4)
    for i in range(7):
        a = r.uniform(0, TAU); p = V((r.uniform(-.8, .8), r.uniform(-.8, .8), .03)); d = pol(r.uniform(.5, 1.2), a)
        m.tube(BARK, [p, p + d * .5 + V((0, 0, .04)), p + d], [.035, .025, .01], 5)
        m.tube(BARK, [p + d * .5, p + d * .8 + pol(.25, a + 1)], [.015, .005], 4)


@model(.6)
def scrap(m):
    r = random.Random(6)
    for i in range(10):
        m.cbox(r.choice([M('concrete'), M('rust'), DARK, M('debris')]), r.uniform(-1, 1), r.uniform(-1, 1), .05, r.uniform(.1, .5), r.uniform(.1, .4), r.uniform(.03, .15), rz=r.uniform(0, 360), rx=r.uniform(-20, 20))


@model(.5)
def shards(m):
    r = random.Random(9)
    for i in range(9):
        p = V((r.uniform(-1, 1), r.uniform(-1, 1), -.05))
        shard(m, crystal(r.choice(['#60e0a0', '#60a0ff', '#a0e0ff'])), p, p + V((r.uniform(-.2, .2), r.uniform(-.2, .2), r.uniform(.15, .5))), r.uniform(.04, .1))


@model(.6)
def books(m):
    r = random.Random(1); z = 0
    for i in range(5):
        h = r.uniform(.04, .07); m.box(plain(r.choice(['#6a2a20', '#2a4a3a', '#3a3a5a', '#8a6a40'])), r.uniform(-.02, .02), 0, z, .24, .32, h, .006, rz=r.uniform(-15, 15)); z += h
