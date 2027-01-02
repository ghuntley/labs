# Things worth a closer look. Each stands on its own and faces -Y.
from reg import *

PAPER = plain('#d8ccb0'); INK = plain('#3a3028'); WD = M('wood', '#a08070', .5); STONE = M('marble', '#b0aca8', .5)


def stand(m, h=.85, r=.36, mat=WD, trim=BRASS):
    m.lathe(mat, [(0, 0), (r * .8, 0), (r * .8, .04), (.1, .12), (.06, h * .5), (.1, h - .08), (r, h - .04), (r, h), (0, h)], n=20)
    m.torus(trim, 0, 0, h - .02, r, .015, 24, 4)


def plinth(m, h=.95, w=.5):
    m.box(STONE, 0, 0, 0, w + .12, w + .12, .1, .02); m.box(STONE, 0, 0, .1, w * .8, w * .8, h - .18, .01); m.box(STONE, 0, 0, h - .08, w, w, .08, .015)


@model(.6)
def c_book(m):
    stand(m)
    r = random.Random(4)
    for i, c in enumerate(['#6a1a18', '#1e4a34', '#2a3058']):
        with m.at(-.12, .05, .85 + i * .06, r.uniform(-20, 20)):
            m.box(M('leather', c, .3), 0, 0, 0, .26, .34, .058, .006); m.box(PAPER, .012, 0, .008, .25, .32, .042)
    with m.at(.14, -.08, .85, -25):
        m.box(M('leather', '#5a3a20', .3), 0, 0, 0, .34, .26, .012)
        for s in (-1, 1):
            m.box(PAPER, s * .082, 0, .012, .16, .24, .025, ry=-s * 6)
            for k in range(6): m.box(INK, s * .085, -.08 + k * .03, .04, .1, .008, .004, ry=-s * 6)


@model(.6)
def c_letter(m):
    stand(m, .8, .32)
    for i, (x, y, a) in enumerate(((0, 0, 8), (.08, .05, -20), (-.06, -.04, 30))):
        with m.at(x, y, .8 + i * .006, a):
            m.box(PAPER, 0, 0, 0, .24, .32, .005)
            if i == 2:
                for k in range(8): m.box(INK, 0, -.1 + k * .028, .005, .17 - (k % 3) * .02, .007, .002)
                m.cyl(gloss('#a01818'), .06, -.12, .005, .025, .01, n=10)
    m.cyl(PAPER, -.16, .12, .83, .03, .26, n=10, ry=90, rz=20)
    m.cyl(EBONY, .2, .14, .8, .035, .06, .025, 10); m.rod(BONE, (.2, .14, .84), (.26, .2, 1.08), .006, .002, 5)


@model(.4)
def c_holo(m):
    m.lathe(DARK, [(0, 0), (.4, 0), (.4, .06), (.14, .16), (.1, .7), (.34, .82), (.34, .88), (0, .88)], n=24)
    m.torus(CYAN, 0, 0, .885, .28, .012, 28, 4); m.cyl(glow('#1c5888'), 0, 0, .88, .24, .01, n=20)
    m.ball(glow('#3a90e0'), 0, 0, 1.3, .13, sub=2)
    for a, r in ((20, .24), (70, .3), (-40, .2)): m.torus(glow('#60c0ff'), 0, 0, 1.3, r, .006, 32, 4, rx=a)
    r = random.Random(8)
    for i in range(14):
        a = r.uniform(0, 6.28); d = r.uniform(.18, .36); m.ball(glow('#a0d8ff'), math.cos(a) * d, math.sin(a) * d, 1.3 + r.uniform(-.2, .2), .012, sub=1)


@model(.6)
def c_console(m):
    H = M('hull', '#80868e', .5)
    m.side(H, [(-.25, 0), (.25, 0), (.28, 1.15), (.05, 1.15), (-.35, .95)], .8, b=.02)
    m.box(glow('#1a4a70'), 0, -.15, 1.055, .68, .4, .01, rx=26.5)
    r = random.Random(3)
    for i in range(10):
        y = r.uniform(-.3, 0); m.box(glow(r.choice(['#40a0e0', '#e0a040', '#60d0a0', '#e05040'])), r.uniform(-.28, .28), y, 1.065 + (y + .15) * .5, .08, .04, .012, rx=26.5)
    m.box(DARK, 0, .2, 1.15, .7, .05, .45, .015, rx=-10); m.box(glow('#2060a0'), 0, .17, 1.2, .6, .01, .36, rx=-10)


@model(.6)
def c_terminal(m):
    stand(m, .8, .34, DARK, STEEL)
    with m.at(0, 0, .8, 12):
        m.box(CHROME, 0, 0, 0, .4, .28, .025, .008); m.box(glow('#2a70c0'), 0, 0, .025, .36, .24, .004)
        for k in range(5): m.box(glow('#90d0ff'), -.04, -.08 + k * .04, .029, .22 - k % 2 * .06, .012, .002)


@model(.8)
def c_crate(m):
    m.box(M('hull', '#7a7468', .4), 0, 0, 0, 1.0, .7, .65, .04)
    for x in (-.35, .35): m.box(DARK, x, 0, -.005, .1, .73, .665, .015)
    m.box(plain('#c8a020'), 0, -.355, .4, .36, .01, .1); m.box(glow('#40c080'), .15, -.358, .2, .07, .01, .05)
    m.box(STEEL, 0, -.36, .55, .14, .03, .08)


@model(.6)
def c_relic(m):
    plinth(m)
    m.box(VELVET, 0, 0, .95, .4, .4, .05, .02, seg=2)
    m.lathe(GOLD, [(0, 1.0), (.1, 1.0), (.1, 1.03), (.04, 1.08), (.03, 1.14), (.12, 1.2), (.14, 1.3), (.1, 1.38), (.03, 1.42), (.02, 1.5), (0, 1.54)], n=16)
    m.torus(GOLD, 0, 0, 1.3, .2, .012, 28, 5, rx=90); m.ball(glow('#ff6040'), 0, -.135, 1.29, .03, sub=1)


@model(.6)
def c_sword(m):
    m.box(WD, 0, 0, 0, 1.3, .5, .08, .02); m.box(WD, 0, 0, .08, 1.1, .36, .62, .01); m.box(WD, 0, 0, .7, 1.3, .5, .06, .015); m.box(VELVET, 0, 0, .76, 1.2, .4, .02)
    for x in (-.3, .3): m.box(BRASS, x, 0, .78, .04, .12, .16, .01, top=(1, .4))
    with m.at(-.45, 0, .95, 0, 0, 90):
        m.cyl(M('leather', '#a02828', .3), 0, 0, -.1, .02, .22, n=8); m.ball(CHROME, 0, 0, -.12, .03, sub=1); m.box(CHROME, 0, 0, .11, .03, .2, .03)
        m.loft(CHROME, [[(0, -.03, .14), (.008, 0, .14), (0, .03, .14), (-.008, 0, .14)], [(0, -.025, .9), (.007, 0, .9), (0, .025, .9), (-.007, 0, .9)], [(0, -.002, 1.02), (.002, 0, 1.02), (0, .002, 1.02), (-.002, 0, 1.02)]], smooth=False)


@model(.6)
def c_cup(m):
    stand(m, .78, .38, gloss('#3a0c0c'))
    P = gloss('#e8e4dc')
    m.lathe(P, [(0, .78), (.08, .78), (.13, .86), (.11, .94), (.06, .98), (.02, 1.0), (.025, 1.03), (0, 1.04)], -.05, .05, n=16)
    m.tube(P, curve([(.05, .05, .85), (.14, .05, .9), (.18, .05, .98)], 4), taper(9, .03, .015), 8)
    m.torus(P, -.18, .05, .89, .06, .012, 14, 5, rx=90)
    for x, y in ((.12, -.18), (-.16, -.16)): m.lathe(P, [(0, .78), (.03, .78), (.05, .85), (.045, .85), (0, .8)], x, y, n=12); m.cyl(plain('#6a3a10'), x, y, .83, .043, .005, n=12)


@model(.6)
def c_candle(m):
    m.lathe(BRONZE, [(0, 0), (.25, 0), (.22, .05), (.05, .15), (.035, 1.0), (.2, 1.08), (.24, 1.2), (.22, 1.2), (0, 1.14)], n=18)
    r = random.Random(6)
    for i in range(7):
        a = i * .9; d = .04 + (i % 3) * .05; x, y = math.cos(a) * d, math.sin(a) * d; h = r.uniform(.25, .5)
        m.rod(plain('#7a4a30'), (x, y, 1.15), (x * 1.8, y * 1.8, 1.15 + h), .008, n=5); m.ball(glow('#ff7030'), x * 1.8, y * 1.8, 1.15 + h, .014, sub=1)
    for i in range(3):
        a = i * 2.1 + .4; x, y = math.cos(a) * .15, math.sin(a) * .15
        m.cyl(BONE, x, y, 1.15, .025, .14 + i * .04, n=8); m.ball(WARM, x, y, 1.32 + i * .04, .018, (1, 1, 1.8), 1)


@model(.6)
def c_plant(m):
    m.lathe(gloss('#40506a'), [(0, 0), (.2, 0), (.3, .3), (.26, .5), (.28, .55), (0, .52)], n=16)
    r = random.Random(2)
    for i in range(9):
        a = i * 2.4; h = r.uniform(.4, .8); e = (math.cos(a) * .35, math.sin(a) * .35, .5 + h)
        m.tube(plain('#3a6a30'), curve([(0, 0, .5), (e[0] * .4, e[1] * .4, .5 + h * .7), e], 4), taper(9, .015, .006), 5)
        m.ball(plain('#e8d8a0' if i % 2 else '#d080a0'), *e, .06, (1, 1, .6), 1)


@model(.8)
def c_body(m):
    """A shape beneath a shroud."""
    m.loft(M('cloth', '#8a8478'), [(-.95, .12, .06, .04), (-.8, .2, .13, .1), (-.4, .24, .12, .09), (0, .28, .15, .11), (.4, .32, .17, .13), (.6, .26, .13, .1), (.7, .14, .1, .08), (.85, .15, .13, .1), (.98, .06, .05, .04)], 14)


@model(.6)
def c_mask(m):
    plinth(m, .9, .45)
    m.rod(BRASS, (0, .03, .9), (0, .03, 1.2), .015)
    m.ball(BONE, 0, 0, 1.32, .16, (.85, .5, 1.15), 3)
    for s in (-1, 1):
        m.ball(BLACK, s * .055, -.07, 1.35, .03, (1.3, .5, .7), 1)
        m.tube(BONE, curve([(s * .08, 0, 1.45), (s * .2, .02, 1.6), (s * .16, -.04, 1.78)], 5), taper(11, .04, .005), 8)
    m.box(BLACK, 0, -.075, 1.22, .07, .02, .015)


@model(.8)
def c_stone(m):
    m.rock(ROCK, 0, 0, .35, .6, (1, .8, 1.1), seed=7, sub=3)
    m.rock(ROCK, .55, .2, .12, .25, seed=3, sub=2)
    for i in range(5): m.box(glow('#6090ff'), -.2 + i * .1, -.47 + abs(i - 2) * .03, .4 + (i % 2) * .08, .02, .03, .16, ry=(i - 2) * 12)


@model(.6)
def c_sketch(m):
    """An easel with a charcoal study."""
    for x in (-.35, .35): m.beam(WD, (x, -.1, 0), (x * .3, .05, 1.7), .04)
    m.beam(WD, (0, .55, 0), (0, .06, 1.5), .04); m.box(WD, 0, -.08, .8, .8, .1, .04)
    with m.at(0, -.07, .84, 0, -8):
        m.box(PAPER, 0, 0, 0, .7, .02, .6)
        r = random.Random(11)
        m.torus(INK, 0, -.012, .38, .09, .006, 20, 3, rx=90)
        for i in range(14): m.box(INK, r.uniform(-.25, .25), -.012, r.uniform(.06, .26), .008, .004, r.uniform(.06, .14), ry=r.uniform(-50, 50))
        m.box(INK, 0, -.012, .27, .4, .004, .01, ry=4)
