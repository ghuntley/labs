# Small things the game scatters over floors, verges and tabletops (games/feed/js/clutter.js).
# Each is light on triangles and materials, since dozens are drawn at once.
from reg import *

LITTER = ['#e83a5a', '#f0c030', '#30a0e0', '#60c060', '#f08030', '#f0f0f0', '#a060e0']


def small(ao=.6): return model(ao, True)


def wrapper(m, r, x, y, c, s=1):
    with m.at(x, y, 0, r.uniform(0, 360), s=s):
        m.sheet(gloss(c), lambda u, v: ((u - .5) * .16, (v - .5) * .1, .004 + .02 * math.sin(u * 3.1) * (1 - abs(v - .5)) + .006 * math.sin(u * 17 + v * 9)), 4, 2, two=False)
        for t in (-1, 1): m.box(gloss('#d8d8d8'), t * .085, 0, .002, .015, .1, .004)


def tin(m, x, y, c, rz=0, lie=True):
    with m.at(x, y, .033 if lie else 0, rz, rx=90 if lie else 0):
        m.cyl(gloss(c), 0, 0, -.06 if lie else 0, .033, .12, n=8, smooth=False)
        m.cyl(gloss('#c8ccd0'), 0, 0, .06 if lie else .12, .028, .006, n=8, smooth=False)


def paper_cup(m, x, y, c, rz=0, lie=False):
    with m.at(x, y, .045 if lie else 0, rz, rx=84 if lie else 0):
        m.cyl(plain(c), 0, 0, 0, .032, .13, .046, 8, smooth=False); m.cyl(plain('#f0f0f0'), 0, 0, .13, .049, .012, n=8, smooth=False)
        m.rod(plain('#f0f0f0'), (0, 0, .13), (.02, 0, .21), .005, n=3)


def sheet_of(m, r, x, y, z=0, c='#ece8dc', w=.21, h=.29):
    with m.at(x, y, z, r.uniform(0, 360)):
        k = r.uniform(0, .03)
        m.sheet(plain(c), lambda u, v: ((u - .5) * w, (v - .5) * h, .004 + k * u * u), 3, 1, two=False)
        for i in range(5): m.box(plain('#707070'), -.01, .09 - i * .04, .006 + k * .2, w * r.uniform(.5, .75), .012, .002)


@small(0)
def litter(m):
    r = random.Random(1)
    for i in range(4): wrapper(m, r, r.gauss(0, .3), r.gauss(0, .3), r.choice(LITTER), r.uniform(1, 1.5))
    m.ball(plain('#e8e4dc'), .2, -.2, .035, .04, sub=1, jit=.3, seed=2)


@small(0)
def litter2(m):
    r = random.Random(2)
    tin(m, 0, 0, '#d02030', 30); paper_cup(m, .3, .15, '#e8e0d0', 120, True); wrapper(m, r, -.2, .25, '#f0c030', 1.3)


@small(0)
def flyer(m):
    r = random.Random(3)
    for i in range(3): sheet_of(m, r, r.gauss(0, .25), r.gauss(0, .25), i * .004, r.choice(['#f0ece0', '#f8d0e0', '#d0e8f8', '#f8f0b0']))


@small(0)
def confetti(m):
    r = random.Random(4)
    for i in range(26): m.box(plain(r.choice(LITTER)), r.gauss(0, .35), r.gauss(0, .35), .003, .03, .02, .004, rz=r.uniform(0, 180))
    paper_cup(m, .1, 0, '#e03030', 50, True); paper_cup(m, -.3, .2, '#e03030')


@small(0)
def leaves(m):
    r = random.Random(5)
    for i in range(22):
        with m.at(r.gauss(0, .4), r.gauss(0, .4), .005 + i * .001, r.uniform(0, 360), rx=r.uniform(-10, 10)):
            m.sheet(plain(r.choice(['#a8581c', '#c8862a', '#8a3a1c', '#b89a40', '#6a4a28'])), lambda u, v: ((u - .5) * .08 * (1 - abs(v - .5) * 1.6), (v - .5) * .12, .012 * abs(u - .5) * 2), 2, 2, two=False)


@small()
def pebbles(m):
    r = random.Random(6)
    for i in range(7): m.ball(plain(r.choice(['#8a847c', '#a09890', '#6e6a66'])), r.gauss(0, .3), r.gauss(0, .3), .01, r.uniform(.03, .09), (1.2, 1, .6), 1, False, .3, i)


@small()
def twigs(m):
    r = random.Random(7)
    for i in range(4):
        with m.at(r.gauss(0, .2), r.gauss(0, .2), .015, r.uniform(0, 360)):
            L = r.uniform(.3, .7); m.tube(plain('#5a4634'), [(-L / 2, 0, 0), (0, .03, .01), (L / 2, 0, 0)], [.015, .012, .006], 4, False)
            m.rod(plain('#5a4634'), (0, .03, .01), (L * .3, .15, 0), .008, .004, 3)


@small(0)
def seaweed(m):
    r = random.Random(8)
    for i in range(6):
        with m.at(r.gauss(0, .3), r.gauss(0, .2), 0, r.uniform(0, 360)):
            ph = r.uniform(0, 6)
            m.sheet(plain(r.choice(['#3a4020', '#4a4424', '#2c3018'])), lambda u, v: ((u - .5) * .8, (v - .5) * .07 + .08 * math.sin(u * 7 + ph), .01 + .02 * math.sin(u * 11 + ph) ** 2), 6, 1, two=False)
    m.ball(plain('#d8d0c0'), .3, .3, .01, .04, (1, 1, .5), 1)


@small()
def bottle(m):
    with m.at(0, 0, .04, rx=90): m.lathe(gloss('#80b8a0'), [(0, 0), (.04, 0), (.04, .16), (.015, .21), (.015, .25), (0, .25)], n=8)
    m.cyl(gloss('#2060c0'), 0, -.25, .04, .017, .02, n=6, rx=90)
    wrapper(m, random.Random(1), .25, .1, '#e83a5a', 1.2)


@small()
def snowLump(m):
    r = random.Random(9)
    for i in range(5): m.ball(plain('#e8eef6'), r.gauss(0, .5), r.gauss(0, .3), 0, r.uniform(.25, .5), (1.3, 1, .55), 2, True, .25, i, flat=-.05)


@small()
def bin_(m):
    m.lathe(gloss('#3a6a58'), [(0, 0), (.26, 0), (.3, .85), (.32, .85), (.32, .92), (.2, 1.0), (0, 1.02)], n=12)
    m.box(plain('#101010'), 0, -.29, .68, .3, .04, .14)
    for k in range(8): a = k * .785; m.box(gloss('#2c5446'), math.cos(a) * .285, math.sin(a) * .285, .1, .04, .04, .55, rz=math.degrees(a))
REG['trashBin'] = REG.pop('bin_')


@small()
def wheelieBin(m):
    m.box(gloss('#3c4a40'), 0, 0, .08, .55, .6, .9, .03, top=1.12); m.box(gloss('#2c3830'), 0, -.02, .98, .66, .74, .06, .02)
    for s in (-1, 1): m.cyl(plain('#151515'), s * .28, .3, .1, .1, .06, n=10, ry=90)
    m.rod(gloss('#2c3830'), (-.25, .4, .95), (.25, .4, .95), .02, n=5)


@small()
def bags(m):
    r = random.Random(10)
    for i, (x, y, z) in enumerate(((0, 0, 0), (.5, .1, 0), (.25, .05, .4))):
        m.ball(gloss('#1c1e22'), x, y, z + .25, .3, (1, .9, .9), 2, True, .2, i, flat=-.25); m.cyl(gloss('#1c1e22'), x, y, z + .48, .08, .12, .03, 6)


@small()
def cone(m):
    m.box(gloss('#e85a18'), 0, 0, 0, .36, .36, .03, .01); m.cyl(gloss('#f06018'), 0, 0, .03, .14, .6, .03, 12)
    m.cyl(gloss('#f0f0f0'), 0, 0, .3, .093, .12, .072, 12, cap=False)


@small()
def bollard(m):
    m.lathe(gloss('#8a8e94'), [(0, 0), (.12, 0), (.1, .05), (.09, .8), (.07, .88), (0, .9)], n=10); m.cyl(gloss('#e8c020'), 0, 0, .65, .093, .07, n=10, cap=False)


@small()
def hydrant(m):
    g = gloss('#c03028')
    m.lathe(g, [(0, 0), (.15, 0), (.15, .05), (.11, .07), (.11, .55), (.14, .57), (.14, .6), (.1, .68), (.03, .72), (.03, .76), (0, .76)], n=10)
    for s in (-1, 1): m.cyl(g, 0, 0, .42, .05, .2, n=8, ry=s * 90)
    m.cyl(g, 0, 0, .4, .07, .2, n=8, rx=90)


@small()
def crates(m):
    for x, y, z, s, a in ((0, 0, 0, .6, 0), (.65, .1, 0, .5, 15), (.05, 0, .6, .45, 20)):
        with m.at(x, y, z, a, s=s):
            m.box(RAW, 0, 0, 0, 1, 1, 1, .02)
            for k in (-1, 1): m.box(TIMBER, k * .45, 0, -.005, .12, 1.04, 1.01)


@small()
def pallet(m):
    for i in range(6): m.box(RAW, 0, -.5 + i * .2, .12, 1.2, .14, .025)
    for x in (-.55, 0, .55): m.box(TIMBER, x, 0, 0, .08, 1.15, .12)


@small()
def cartons(m):
    for x, y, z, s, a in ((0, 0, 0, .5, 0), (.5, .05, 0, .4, 20), (.02, 0, .35, .36, -15)):
        with m.at(x, y, z, a, s=s): m.box(plain('#b08c60'), 0, 0, 0, 1, .8, .7, .02); m.box(plain('#cbb48c'), 0, 0, .7, 1.01, .16, .006); m.box(plain('#f0f0f0'), .2, -.405, .3, .3, .01, .2)


@small()
def shopBags(m):
    for i, (x, y, a, c) in enumerate(((0, 0, 0, '#ff3c9a'), (.36, .1, 30, '#20b0e0'), (.15, .3, -20, '#f0c020'))):
        with m.at(x, y, 0, a):
            h = .4 - i * .05; m.box(plain(c), 0, 0, 0, .32, .14, h, top=(1, .8))
            m.box(plain('#ffffff'), 0, -.068, h * .4, .14, .01, .1)
            m.tube(plain('#f0f0f0'), [(-.07, 0, h), (-.05, 0, h + .1), (.05, 0, h + .1), (.07, 0, h)], .008, 3)


@small()
def bookPile(m):
    r = random.Random(11); z = 0
    for i in range(7):
        t = r.uniform(.03, .06)
        with m.at(r.uniform(-.02, .02), r.uniform(-.02, .02), z, r.uniform(-20, 20)):
            m.box(plain(r.choice(['#7a2a20', '#2a4a6a', '#3a5a30', '#a08050', '#40302a', '#c8c0a8'])), 0, 0, 0, .24, .17, t); m.box(plain('#e8e0cc'), .004, 0, .005, .236, .172, t - .01)
        z += t


@small(0)
def paperPile(m):
    r = random.Random(12)
    m.box(plain('#e6e0cc'), 0, 0, 0, .22, .3, .12, rz=10); m.box(plain('#f0ece0'), .01, 0, .12, .22, .3, .05, rz=-5)
    for i in range(4): sheet_of(m, r, .3 + r.gauss(0, .15), r.gauss(0, .2), i * .003)


@small()
def backpack(m):
    c = plain('#c04030')
    m.rbox(c, 0, 0, 0, .32, .2, .42, .08, 10); m.rbox(plain('#902c24'), 0, -.11, .05, .24, .08, .2, .03, 8)
    for s in (-1, 1): m.tube(plain('#202020'), [(s * .09, .08, .38), (s * .1, .16, .25), (s * .12, .1, .05)], .02, 4)


@small()
def shoes(m):
    for s, a in ((-1, 10), (1, -25)):
        with m.at(s * .09, s * .04, 0, a):
            m.rbox(plain('#f0f0f0'), 0, 0, 0, .1, .27, .03, .01, 8); m.rbox(plain('#3060c0'), 0, .01, .02, .09, .24, .07, .03, 8); m.rbox(plain('#3060c0'), 0, .07, .05, .09, .11, .08, .03, 8)


@small(0)
def laundry(m):
    r = random.Random(13)
    for i, c in enumerate(('#4060a0', '#d8d8d0', '#a04050')):
        o = V((i * 3.3, 1, 0))
        with m.at(r.uniform(-.2, .2), r.uniform(-.2, .2), 0, r.uniform(0, 360)):
            m.sheet(plain(c), lambda u, v: ((u - .5) * .6, (v - .5) * .5, .005 + max(0, .12 * (1 - ((u - .5) ** 2 + (v - .5) ** 2) * 5)) * (1 + noise.noise(V((u * 4, v * 4, 0)) + o))), 6, 6, two=False)


@small()
def toys(m):
    r = random.Random(14)
    for i in range(6): m.box(gloss(r.choice(LITTER)), r.gauss(0, .2), r.gauss(0, .2), 0, .06, .06, .06, .005, rz=r.uniform(0, 90))
    m.ball(gloss('#e03030'), .3, .2, .08, .08, sub=2)


@small()
def suitcase(m):
    m.rbox(gloss('#2a6a8a'), 0, 0, .06, .42, .26, .62, .05, 10)
    for k in range(3): m.box(gloss('#225a78'), -.12 + k * .12, 0, .12, .03, .27, .5)
    for s in (-1, 1): m.rod(gloss('#a0a0a8'), (s * .1, .08, .66), (s * .1, .08, .95), .012, n=4); m.ball(plain('#151515'), s * .16, 0, .04, .04, sub=1)
    m.box(plain('#151515'), 0, .08, .94, .24, .04, .04)


@small()
def wetSign(m):
    for s in (-1, 1): m.box(gloss('#f0c010'), 0, s * .13, 0, .3, .02, .62, rx=s * 12)
    m.wall(plain('#151515'), [(-.08, 0), (.08, 0), (0, .14)], .01, 0, -.145, .25, rx=-12)


@small()
def cable(m):
    pts = [(math.cos(a) * (.3 + a * .02), math.sin(a) * (.3 + a * .02), .012 + a * .002) for a in [i * .5 for i in range(26)]]
    m.tube(plain('#18181a'), [(-1.2, -.4, .012), (-.6, -.5, .012)] + pts, .012, 4)


@small()
def cooler_(m):
    m.box(gloss('#2a70c0'), 0, 0, 0, .6, .38, .34, .03); m.box(gloss('#f0f0f0'), 0, 0, .34, .62, .4, .07, .02)
    for s in (-1, 1): m.box(gloss('#f0f0f0'), s * .31, 0, .25, .03, .15, .04)
REG['iceBox'] = REG.pop('cooler_')


@small(0)
def towel(m):
    for i in range(6): m.sheet(plain('#f06050' if i % 2 else '#f4ecd8'), lambda u, v, i=i: ((u - .5) * .8, (i + v) / 6 * 1.7 - .85, .01 + .012 * math.sin(u * 9 + (i + v) * 2)), 4, 1, two=False)


@small()
def tyre(m): m.torus(plain('#1a1a1c'), 0, 0, .1, .28, .11, 14, 6)


@small()
def logPile(m):
    for row, n in enumerate((5, 4, 3)):
        for i in range(n): m.cyl(plain('#7a5c40' if (i + row) % 2 else '#6a4c34'), (i - (n - 1) / 2) * .22, -.4, .11 + row * .19, .11, .8, n=7, rx=-90)


@small()
def scrap(m):
    r = random.Random(15)
    for i in range(5): m.cbox(plain(r.choice(['#6a5040', '#808890', '#504840'])), r.gauss(0, .4), r.gauss(0, .4), .04, r.uniform(.2, .6), r.uniform(.1, .4), .03, rz=r.uniform(0, 180), rx=r.uniform(-15, 15))
    m.cyl(plain('#707880'), -.3, .3, .06, .06, .7, n=6, ry=90)


@small()
def kiosk(m):
    """A vending pillar."""
    m.box(gloss('#e8e8f0'), 0, 0, 0, .8, .6, 1.9, .06); m.box(lit('#60c8ff'), 0, -.305, .9, .6, .02, .8); m.box(plain('#151515'), 0, -.305, .3, .5, .02, .2)
    m.box(glow('#ff40a0'), 0, -.305, 1.78, .6, .02, .05)


@small()
def plantPot(m):
    r = random.Random(16)
    m.lathe(plain('#b0603c'), [(0, 0), (.18, 0), (.25, .4), (.27, .4), (.27, .46), (0, .44)], n=10)
    canopy(m, (0, 0, .75), .3, 10, 'hedge', r, .32, 1)


@small()
def gnome(m):
    m.cyl(gloss('#3050a0'), 0, 0, 0, .1, .2, .07, 8); m.ball(gloss('#f0c0a0'), 0, 0, .25, .07, sub=1); m.cyl(gloss('#d02020'), 0, 0, .28, .075, .18, .005, 8); m.ball(gloss('#f0f0f0'), 0, -.05, .2, .05, (1, .6, 1.2), 1)


@small()
def hoseReel(m):
    for k in range(4): m.torus(gloss('#2a7a3a'), 0, 0, .02 + k * .03, .25 - k * .01, .018, 14, 4)


# ---- things that sit on tables and shelves
@small(0)
def mug(m):
    m.cyl(gloss('#e8e4dc'), 0, 0, 0, .04, .1, n=10); m.cyl(gloss('#3a2010'), 0, 0, .1, .034, .002, n=10); m.torus(gloss('#e8e4dc'), .045, 0, .05, .025, .007, 8, 4, rx=90)


@small(0)
def deskStuff(m):
    r = random.Random(17); sheet_of(m, r, 0, 0); sheet_of(m, r, .08, .05, .004)
    m.rod(gloss('#f0c020'), (.15, -.1, .012), (.25, .02, .012), .005, n=4)
    m.box(gloss('#2a4a7a'), -.25, 0, 0, .16, .22, .03, rz=15)


@small(0)
def snackStuff(m):
    tin(m, 0, 0, '#d02030', lie=False); paper_cup(m, .15, .08, '#f0c030'); wrapper(m, random.Random(3), -.15, .05, '#30a0e0', 1.2)


@small(0)
def medStuff(m):
    m.cyl(gloss('#e08020'), 0, 0, 0, .025, .08, n=8); m.cyl(gloss('#f0f0f0'), 0, 0, .08, .027, .02, n=8)
    m.box(gloss('#e8f0f4'), .15, 0, 0, .2, .12, .08, .005); m.box(gloss('#60a0d0'), .15, 0, .08, .1, .04, .003)
    m.cyl(gloss('#d0e8f0'), -.12, .05, 0, .03, .1, .038, 8)
