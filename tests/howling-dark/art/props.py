# Weapons, furniture and fittings. Hand props: grip at the origin, business end along +Z, edge toward -Y.
from reg import *


def blade(m, mat, L=1.0, w=.026, t=.006, z0=.12, bend=0.0, n=8):
    rings = []
    for i in range(n + 1):
        u = i / n; z = z0 + u * L; c = bend * u * u; k = (1 - u * .3) if i < n else .04
        rings.append([(0, c - w * k, z), (t, c, z), (0, c + w * k, z), (-t, c, z)])
    m.loft(mat, rings, smooth=False)


# ------------------------------------------------------------------ arms
@model(0, False)
def highmatter(m):
    """Olorin's sword: silver hilt, red leather grip, a blade of liquid blue."""
    blade(m, glow('#5a90ff'), 1.0, .03, .008)
    blade(m, glow('#c0d8ff'), .97, .012, .011)
    m.cyl(M('leather', '#c03030', .3), 0, 0, -.1, .017, .2, n=10)
    m.ball(CHROME, 0, 0, -.12, .026, sub=2)
    for s in (-1, 1): m.tube(CHROME, curve([(0, 0, .11), (0, s * .07, .11), (0, s * .11, .16)], 4), taper(9, .014, .005), 6)
    m.cyl(CHROME, 0, 0, .09, .03, .04, .02, 10)


@model(0, False)
def ceramic(m):
    blade(m, gloss('#e8e4dc'), 1.05, .04, .008, bend=.12)
    m.cyl(gloss('#181820'), 0, 0, -.12, .018, .24, n=8); m.cyl(CHROME, 0, 0, .1, .045, .02, n=10)


@model(0, False)
def practice(m):
    blade(m, M('wood', '#e0b080', .3), .9, .025, .012); m.cyl(LEATHER, 0, 0, -.1, .018, .2, n=8); m.box(WOOD, 0, 0, .1, .03, .18, .03)


@model(0, False)
def baton(m):
    m.cyl(DARK, 0, 0, -.1, .018, .7, .015, 8); m.cyl(glow('#4080ff'), 0, 0, .55, .02, .08, n=8)


@model(0, False)
def lance(m):
    m.cyl(DARK, 0, 0, -.7, .02, 2.0, n=8); m.cyl(STEEL, 0, 0, .5, .035, .5, n=8); m.cyl(VIOLET, 0, 0, .7, .038, .06, n=8)
    blade(m, STEEL, .4, .035, .01, 1.3)


@model(0, False)
def stunner(m):
    """Barrel along game +Z (blender -Y), top along +Z."""
    m.box(DARK, 0, -.08, .03, .035, .24, .05, .008); m.box(DARK, 0, 0, -.08, .03, .05, .12, .006, rx=-12)
    m.box(glow('#60a0ff'), 0, -.1, .05, .04, .12, .012); m.rod(STEEL, (0, -.2, .055), (0, -.26, .055), .014, n=8)


@model(0, False)
def standard(m):
    """Cielcin heraldic spear."""
    m.cyl(EBONY, 0, 0, -1.2, .025, 3.0, n=8)
    m.lathe(CHROME, [(.3 + .03 * math.cos(a), .03 * math.sin(a)) for a in [i * 1.047 for i in range(7)]], 0, 0, 2.1, 24, rx=90, arc=300, a0=-60)
    m.spike(CHROME, (0, 0, 1.8), (0, 0, 2.6), .04)
    for i in range(5):
        x = (i - 2) * .1; m.rod(CHROME, (x, 0, 1.85), (x, 0, 1.5 - (i % 2) * .15), .006, n=4); m.ball(gloss('#2040a0' if i % 2 else '#30a070'), x, 0, 1.5 - (i % 2) * .15, .035, sub=1)


# ------------------------------------------------------------------ small things
@model(0, False)
def shard(m):
    m.lathe(M('crystal', '#a0c8ff'), [(0, -.22), (.1, 0), (0, .22)], n=6, smooth=False)
    m.torus(GOLD, 0, 0, 0, .2, .01, 24, 4, rx=70)


@model(0, False)
def mote(m):
    m.ball(glow('#a0d0ff'), 0, 0, 0, .09, sub=2); m.torus(glow('#305080'), 0, 0, 0, .2, .008, 20, 4, rx=60)


@model(0, False)
def eyedrone(m):
    """One of Kharn's ten thousand eyes."""
    m.ball(EBONY, 0, 0, 0, .16, (.7, 1.3, .45), 3); m.ball(BLUE, 0, -.17, 0, .06, sub=2); m.torus(GOLD, 0, -.15, 0, .07, .01, 16, 4, rx=90)


@model(0, False)
def nahute(m):
    """Head of a seeker drone; the body is drawn as trailing segments."""
    m.loft(CHROME, [(-.16, .01, .01, 0), (-.05, .06, .05, 0), (.06, .05, .045, 0), (.1, .03, .03, 0)], 10)
    for s in (-1, 1): m.ball(RED, s * .035, -.07, .025, .014, sub=1)
    for i in range(6): a = i * 1.047; m.spike(STEEL, (math.cos(a) * .03, -.1, math.sin(a) * .03), (math.cos(a) * .02, -.2, math.sin(a) * .02), .008)


@model(0, False)
def segment(m): m.ball(CHROME, 0, 0, 0, .045, (1, 1.4, 1), 1)


# ------------------------------------------------------------------ ship fittings
@model()
def console(m):
    m.side(M('hull', '#70767e', .5), [(-.35, 0), (.35, 0), (.4, 1.05), (.1, 1.05), (-.45, .85)], 1.8, b=.03)
    m.box(glow('#1a4a70'), 0, -.17, .955, 1.6, .5, .01, rx=20)
    r = random.Random(2)
    for i in range(14): m.box(glow(r.choice(['#40a0e0', '#e0a040', '#60d0a0'])), r.uniform(-.7, .7), r.uniform(-.35, 0), .97, .1, .05, .012, rx=20)
    m.box(DARK, 0, .3, 1.05, 1.5, .06, .7, .02, rx=-10); m.box(glow('#205080'), 0, .265, 1.12, 1.36, .01, .56, rx=-10)


@model()
def holo(m):
    m.lathe(DARK, [(0, 0), (1.1, 0), (1.1, .1), (.7, .25), (.6, .8), (1.2, .95), (1.2, 1.02), (0, 1.02)], n=32)
    m.torus(BRASS, 0, 0, 1.0, 1.2, .04, 40, 6); m.cyl(glow('#184868'), 0, 0, 1.02, 1.05, .01, n=32); m.torus(CYAN, 0, 0, 1.03, 1.0, .015, 40, 4)


@model()
def creche(m):
    """Frosted cryo pod for a Cielcin prisoner."""
    m.box(M('hull', '#808890', .5), 0, 0, 0, 1.3, 1.1, .4, .05); m.box(M('hull', '#808890', .5), 0, 0, 3.2, 1.3, 1.1, .35, .05)
    m.box(DARK, 0, .4, .4, 1.2, .25, 2.8, .03)
    m.cyl(M('glass', '#7090b0'), 0, .1, .4, .55, 2.8, n=20)
    m.box(glow('#102a48'), 0, .26, .6, .9, .02, 2.4)
    for s in (-1, 1): m.box(STEEL, s * .6, -.1, .4, .1, .5, 2.8, .02)
    for i in range(4): m.box(BLUE if i < 3 else GREEN, -.3 + i * .2, -.56, .18, .1, .02, .06)
    m.tube(DARK, curve([(.3, .3, 3.5), (.5, .5, 4.2), (.2, .8, 5)], 4), .08, 6)


@model()
def medbed(m):
    m.box(gloss('#c8ccd0'), 0, 0, .55, .9, 2.1, .15, .05); m.box(M('cloth', '#e8eef4'), 0, 0, .7, .8, 2.0, .1, .04)
    m.box(STEEL, 0, 0, 0, .4, .8, .55, .03); m.box(M('cloth'), 0, .75, .8, .5, .3, .1, .04)
    m.tube(STEEL, curve([(.5, .6, 0), (.6, .6, 1.6), (0, .4, 2.0)], 5), .03, 6); m.cyl(WHITE, 0, .4, 1.93, .25, .04, n=16)
    m.box(DARK, -.75, .6, 1.1, .05, .5, .35); m.box(glow('#208060'), -.72, .6, 1.14, .01, .42, .27); m.cyl(STEEL, -.75, .6, 0, .02, 1.1, n=6)


@model()
def bunk(m):
    m.box(M('hull', '#60666e', .5), 0, 0, 0, 1.0, 2.1, .4, .03); m.box(M('cloth', '#c8c0b8'), 0, 0, .4, .92, 2.0, .14, .05)
    m.box(M('cloth', '#8a2a30'), 0, -.35, .42, .96, 1.3, .15, .05); m.box(M('cloth'), 0, .75, .54, .55, .32, .1, .04)


@model()
def cargo(m):
    m.box(M('hull', '#8a8478', .4), 0, 0, 0, 1.6, 1.0, 1.0, .05)
    for x in (-.6, .6): m.box(DARK, x, 0, -.01, .12, 1.04, 1.02, .02)
    m.box(plain('#c8a020'), 0, -.505, .6, .5, .01, .12); m.box(glow('#40c080'), .35, -.51, .3, .08, .01, .05)


@model()
def cargostack(m):
    for x, y, z, a in ((0, 0, 0, 0), (.1, 1.15, 0, 4), (0, .5, 1.0, 80), (1.8, .3, 0, -10)):
        with m.at(x, y, z, a): cargo(m)


@model()
def container(m):
    m.box(M('container', '#a0a8b0'), 0, 0, 0, 2.5, 6, 2.6, .04)
    for x in (-1.22, 1.22):
        for y in (-2.97, 2.97): m.box(DARK, x, y, 0, .14, .14, 2.62)
    for x in (-.6, -.2, .2, .6): m.cyl(STEEL, x, -3.03, .1, .025, 2.4, n=6)


@model()
def barrel(m):
    m.lathe(M('metal', '#a08070', .4), [(0, 0), (.3, 0), (.32, .05), (.32, .9), (.3, .95), (0, .95)], n=16)
    for z in (.3, .62): m.torus(DARK, 0, 0, z, .325, .015, 16, 4)


@model()
def locker(m):
    for i in range(3):
        x = (i - 1) * .62; m.box(M('hull', '#7a8088', .4), x, 0, 0, .6, .5, 2.0, .02); m.box(DARK, x, -.255, 1.5, .3, .01, .2); m.box(STEEL, x + .2, -.26, 1.0, .03, .03, .15)


@model()
def rack(m):
    m.box(DARK, 0, 0, 0, 1.6, .3, .1); m.box(DARK, 0, .1, 0, 1.6, .08, 1.8)
    for i in range(5):
        x = -.6 + i * .3; m.cyl(STEEL, x, -.02, .1, .02, 1.9, n=6); m.cyl(DARK, x, -.02, 1.1, .035, .4, n=6)


@model()
def seat(m):
    """Pilot's chair."""
    m.cyl(DARK, 0, 0, 0, .3, .08, .2, 16); m.cyl(STEEL, 0, 0, .08, .08, .35, n=10)
    m.box(M('leather', '#504848'), 0, 0, .42, .6, .6, .14, .05); m.box(M('leather', '#504848'), 0, .28, .5, .58, .14, .9, .05, rx=-10)
    for s in (-1, 1): m.box(DARK, s * .34, 0, .68, .1, .5, .06, .02)


@model()
def mat(m):
    m.box(M('leather', '#6a3030', 2), 0, 0, 0, 8, 8, .04, .01)
    m.torus(plain('#c8b890'), 0, 0, .04, 3.2, .03, 48, 4, s=(1, 1, .1))


@model()
def dummy(m):
    m.cyl(DARK, 0, 0, 0, .35, .1, n=16); m.cyl(STEEL, 0, 0, .1, .04, .8, n=8)
    m.lathe(M('leather', '#a08060'), [(0, .9), (.16, .9), (.2, 1.2), (.24, 1.45), (.1, 1.55), (0, 1.56)], n=14, s=(1, .7, 1)); m.ball(M('leather', '#a08060'), 0, 0, 1.7, .12)


@model()
def banner(m):
    m.rod(BRASS, (-.8, 0, 4), (.8, 0, 4), .03, n=6)
    m.sheet(M('sail', '#a01818'), lambda u, v: ((u - .5) * 1.4, .04 * math.sin(u * 12), 4 - v * 3.2 + (1 - abs(u - .5) * 2) * .4 * v), 10, 6, uvr=(0, 0, 1.4, 3.2))
    m.cyl(GOLD, 0, -.07, 2.6, .35, .02, n=12, rx=90); m.cyl(plain('#200808'), 0, -.09, 2.6, .25, .02, n=12, rx=90)


# ------------------------------------------------------------------ furniture
def legs4(m, mat, w, d, h, r=.04):
    for x in (-1, 1):
        for y in (-1, 1): m.cyl(mat, x * w / 2, y * d / 2, 0, r, h, n=8)


@model()
def table(m):
    m.box(WOOD, 0, 0, .72, 2.0, 1.0, .06, .02); legs4(m, WOOD, 1.8, .8, .72)


@model()
def council(m):
    """Bordelon's black marble table on dragon-clawed legs."""
    with m.at(s=(3.2, 3.2, 1)): m.prism(M('marble', '#707888'), ngon(1, 32, 0, .4), .1, z=.72, b=.02); m.prism(BRASS, ngon(1.015, 32, 0, .41), .05, z=.69); m.prism(M('velvet', '#801820'), ngon(.8, 24, 0, .12), .01, z=.82)
    for x in (-2, 2):
        for y in (-.6, .6):
            m.tube(WOOD, curve([(x, y, .72), (x * 1.08, y * 1.2, .4), (x, y, .12), (x * 1.05, y * 1.3, 0)], 4), taper(13, .1, .07), 8)
    m.cyl(glow('#183858'), 0, 0, .83, .5, .01, n=24)


@model()
def chair(m):
    m.box(WOOD, 0, 0, .42, .48, .46, .05, .01); m.box(VELVET, 0, 0, .47, .42, .4, .04, .015); legs4(m, WOOD, .4, .38, .42, .025)
    m.box(WOOD, 0, .22, .45, .46, .05, .65, .01); m.box(VELVET, 0, .19, .6, .34, .03, .4, .01)


@model()
def armchair(m):
    L = M('leather', '#a04030')
    m.box(L, 0, 0, .15, .9, .85, .3, .08, seg=2); m.box(L, 0, .38, .3, .9, .2, 1.2, .08, seg=2)
    for s in (-1, 1): m.box(L, s * .45, 0, .15, .18, .85, .55, .07, seg=2)


@model()
def sofa(m):
    L = M('velvet', '#704048')
    m.box(L, 0, 0, .1, 2.2, .9, .35, .08, seg=2); m.box(L, 0, .38, .3, 2.2, .22, .6, .08, seg=2)
    for s in (-1, 1): m.box(L, s * 1.1, 0, .1, .22, .9, .55, .08, seg=2)


@model()
def desk(m):
    m.box(WOOD, 0, 0, .74, 2.0, 1.0, .08, .02); m.box(M('marble', '#e0a0a0'), 0, 0, .82, 1.9, .9, .02)
    for s in (-1, 1): m.box(WOOD, s * .7, 0, 0, .55, .9, .74, .02); [m.box(BRASS, s * .7, -.46, .15 + i * .22, .15, .02, .03) for i in range(3)]
    m.box(glow('#183858'), .4, 0, .9, .5, .01, .3, rx=-15)


@model()
def shelf(m):
    r = random.Random(3)
    m.box(WOOD, 0, .18, 0, 2.2, .05, 2.6)
    for s in (-1, 1): m.box(WOOD, s * 1.1, 0, 0, .06, .4, 2.6)
    for k in range(6):
        z = .05 + k * .5; m.box(WOOD, 0, 0, z, 2.2, .4, .04)
        if k == 5: break
        x = -1.04
        while x < .95:
            w = r.uniform(.04, .09); h = r.uniform(.28, .42)
            m.box(plain(r.choice(['#5a1a18', '#1e3a2a', '#2a2a4a', '#6a5030', '#3a2a20', '#7a6a50'])), x + w / 2, 0, z + .04, w * .95, .26, h); x += w


@model()
def books(m):
    r = random.Random(5)
    for cx, cy, n in ((0, 0, 14), (.5, .2, 9), (-.4, .3, 11), (.1, -.45, 6)):
        for i in range(n): m.box(plain(r.choice(['#5a1a18', '#1e3a2a', '#2a2a4a', '#6a5030', '#8a7a60'])), cx, cy, i * .07, .36, .26, .065, rz=r.uniform(-25, 25))


@model()
def rug(m):
    m.box(M('velvet', '#802028', 2), 0, 0, 0, 4, 6, .015)
    for s in (-1, 1): m.box(M('cloth', '#c8a050'), s * 1.8, 0, 0, .1, 5.7, .02); m.box(M('cloth', '#c8a050'), 0, s * 2.8, 0, 3.7, .1, .02)


@model()
def teatable(m):
    m.cyl(gloss('#3a0c0c'), 0, 0, .7, .6, .05, n=24); m.lathe(BRASS, [(.3, 0), (.08, .1), (.05, .6), (.2, .7)], n=12)
    m.lathe(gloss('#e8e4dc'), [(0, .75), (.07, .75), (.11, .82), (.06, .9), (.02, .93), (0, .95)], n=12)
    for i in range(3): a = i * 2.1; m.cyl(gloss('#e8e4dc'), math.cos(a) * .3, math.sin(a) * .3, .75, .03, .06, .045, 10)


@model()
def screen(m):
    for i in range(4):
        with m.at((i - 1.5) * .58, (i % 2) * .12, 0, 22 if i % 2 else -22):
            m.box(WOOD, 0, 0, 0, .62, .04, .08); m.box(WOOD, 0, 0, 1.8, .62, .04, .06)
            for s in (-1, 1): m.box(WOOD, s * .3, 0, 0, .04, .04, 1.86)
            m.box(glow('#806040'), 0, 0, .08, .56, .01, 1.72)
            for k in range(1, 6): m.box(WOOD, 0, 0, k * .3, .56, .03, .02)
            m.box(WOOD, 0, 0, .08, .02, .03, 1.72)


@model()
def cushions(m):
    r = random.Random(1)
    for i in range(6): a = i * 1.05; m.ball(M('velvet', r.choice(['#a02030', '#c08020', '#603080'])), math.cos(a) * 1.3, math.sin(a) * 1.3, .12, .4, (1, 1, .35), 2)
    m.cyl(BRASS, 0, 0, .3, .6, .04, n=20); m.cyl(WOOD, 0, 0, 0, .3, .3, n=12)
    m.lathe(BRASS, [(0, .34), (.1, .36), (.12, .45), (.03, .55), (.02, .9), (.08, .95), (0, .96)], n=12); m.ball(glow('#ff6020'), 0, 0, .98, .04, sub=1)


@model()
def lantern(m):
    m.rod(DARK, (0, 0, 0), (0, 0, 3), .01, n=4); m.ball(glow('#c06028'), 0, 0, -.2, .22, (1, 1, 1.2), 2)
    for k in (-.12, 0, .12): m.torus(DARK, 0, 0, -.2 + k, .222 * math.sqrt(1 - (k / .264) ** 2), .006, 16, 3)
    for z in (.05, -.47): m.cyl(DARK, 0, 0, z, .1, .04, n=10)


@model()
def brazier(m):
    m.lathe(BRONZE, [(0, .8), (.3, .85), (.5, 1.05), (.52, 1.12), (.45, 1.1), (0, 1.0)], n=16)
    for i in range(3): a = i * 2.09; m.tube(BRONZE, curve([(math.cos(a) * .45, math.sin(a) * .45, 0), (math.cos(a) * .15, math.sin(a) * .15, .5), (math.cos(a) * .35, math.sin(a) * .35, .9)], 4), .035, 6)


@model()
def candle(m):
    m.lathe(DARK, [(.25, 0), (.05, .15), (.03, 1.3), (.12, 1.35), (0, 1.38)], n=10); m.cyl(plain('#c8c8d0'), 0, 0, 1.38, .04, .25, n=8)
    m.lathe(glow('#4080ff'), [(0, 1.64), (.03, 1.68), (0, 1.8)], n=8)


@model()
def painting(m):
    r = random.Random(8)
    m.box(GOLD, 0, 0, 0, 2.4, .1, 1.7, .03); m.box(plain('#2a3a5a'), 0, -.05, .12, 2.16, .02, 1.46)
    m.box(plain('#4a5a30'), 0, -.062, .12, 2.16, .01, .5)
    for i in range(9): m.box(plain(r.choice(['#8a6a40', '#a08060', '#6a4a30', '#c0a060'])), r.uniform(-.9, .9), -.07, r.uniform(.4, .7), r.uniform(.1, .3), .01, r.uniform(.1, .25))
    for i in range(6): m.cyl(plain('#8090b0'), r.uniform(-.9, .9), -.06, r.uniform(1.0, 1.4), r.uniform(.06, .15), .01, n=10, rx=90)


@model()
def vitrine(m):
    m.box(ONYX, 0, 0, 0, 1.0, 1.0, 1.0, .03); m.box(BRASS, 0, 0, 1.0, 1.04, 1.04, .04)
    m.lathe(GOLD, [(0, 1.04), (.15, 1.04), (.05, 1.15), (.2, 1.4), (.12, 1.6), (.18, 1.7), (0, 1.7)], n=16)


@model()
def suitstand(m):
    """Antique armour on display."""
    m.box(ONYX, 0, 0, 0, .9, .9, .3, .03)
    with m.at(z=.3):
        for s in (-1, 1): m.cyl(STEEL, s * .12, 0, 0, .08, .9, .1, 10); m.ball(STEEL, s * .3, 0, 1.45, .15); m.cyl(STEEL, s * .32, 0, .9, .06, .55, .07, 8)
        m.lathe(STEEL, [(0, .85), (.2, .9), (.18, 1.1), (.26, 1.4), (.12, 1.55), (0, 1.56)], n=14, s=(1, .7, 1))
        m.ball(STEEL, 0, 0, 1.7, .14, (1, 1.1, 1.15)); m.box(M('velvet', '#c02020'), 0, 0, 1.82, .05, .35, .14, .02)


@model()
def trophy(m):
    m.wall(WOOD, [(-.4, .9), (.4, .9), (.35, .3), (0, 0), (-.35, .3)], .06, b=.01)
    m.ball(M('cloth', '#e0d8c8'), 0, -.3, .5, .25, (1, 1.4, 1), 3); m.ball(M('cloth', '#e0d8c8'), 0, -.6, .42, .13, (1, 1.3, .9), 2)
    m.ball(M('cloth', '#b0a090'), 0, -.12, .5, .36, (1, .5, 1.1), 2); m.ball(BLACK, 0, -.76, .47, .04, sub=1)


@model()
def perch(m):
    m.lathe(GOLD, [(.3, 0), (.05, .1), (.03, 1.5), (0, 1.55)], n=10); m.rod(GOLD, (-.4, 0, 1.5), (.4, 0, 1.5), .025)
    m.ball(gloss('#08080a'), 0, 0, 1.72, .13, (.9, 1.5, 1), 2, rx=25); m.ball(gloss('#08080a'), 0, -.15, 1.88, .08); m.spike(BLACK, (0, -.21, 1.88), (0, -.33, 1.85), .03)
    m.box(gloss('#08080a'), 0, .25, 1.55, .12, .25, .03, rx=-35)


# ------------------------------------------------------------------ street and garden
@model()
def stall(m):
    r = random.Random(4)
    m.box(M('metal', '#908070', .5), 0, 0, 0, 3, 1, 1, .03)
    for x in (-1.45, 1.45):
        for y in (-.5, .9): m.cyl(DARK, x, y, 0, .04, 2.6 if y > 0 else 2.3, n=6)
    m.sheet(M('sail', '#c06040'), lambda u, v: ((u - .5) * 3.4, -.9 + v * 2, 2.25 + v * .4 - .1 * math.sin(u * 9.4) * math.sin(v * 3.14)), 12, 4, uvr=(0, 0, 3, 2))
    for i in range(12): m.ball(plain(r.choice(['#c08020', '#a03020', '#608030', '#c0b090'])), r.uniform(-1.3, 1.3), r.uniform(-.35, .35), 1.08, r.uniform(.07, .13), sub=1)
    for i in range(5): m.ball(WARM, -1.2 + i * .6, -.85, 2.15, .05, sub=1)


@model()
def lamp(m):
    m.lathe(DARK, [(.18, 0), (.08, .4), (.05, 3.8), (0, 3.9)], n=10); m.tube(DARK, curve([(0, 0, 3.6), (0, -.3, 4.0), (0, -.8, 3.95)], 4), .04, 6)
    m.cyl(DARK, 0, -.8, 3.9, .25, .12, .1, 12); m.cyl(WARM, 0, -.8, 3.87, .2, .03, n=12)


@model()
def neon(m):
    m.box(DARK, 0, 0, 0, 1.0, .2, 4, .03)
    r = random.Random(6)
    for i in range(6):
        z = .4 + i * .6; c = glow('#ff3080' if i % 2 else '#30e0ff')
        for k in range(3): m.box(c, r.uniform(-.25, .25), -.11, z + r.uniform(0, .35), r.uniform(.15, .5), .03, .05)
        m.box(c, r.uniform(-.3, .3), -.11, z, .05, .03, .4)


@model()
def railing(m):
    m.rod(BRASS, (-2, 0, 1.05), (2, 0, 1.05), .035, n=8); m.rod(DARK, (-2, 0, .55), (2, 0, .55), .02, n=6)
    for i in range(5): m.cyl(DARK, -2 + i, 0, 0, .03, 1.05, n=6)


@model()
def planter(m):
    m.box(CONC, 0, 0, 0, 2.4, 1.0, .6, .04); r = random.Random(3)
    for i in range(3): canopy(m, (i * .75 - .75, 0, .9), .5, 8, 'small', r, .45)


@model()
def megalith(m): m.rock(M('rock', '#b0b0b8', .5), 0, 0, 1.2, 1.0, (.7, .5, 2.4), 12, 3, rough=.2)


@model()
def stoneseat(m): m.box(M('rock', '#a0a0a0', .4), 0, 0, 0, 1.6, .6, .45, .06, seg=2)


@model()
def tank(m):
    """Menagerie specimen tank."""
    m.lathe(DARK, [(0, 0), (1.15, 0), (1.15, .3), (1.02, .5), (0, .5)], n=24); m.lathe(DARK, [(0, 3.3), (1.02, 3.3), (1.12, 3.45), (1.0, 3.7), (.4, 3.9), (0, 3.9)], n=24)
    m.cyl(M('fluid', '#c07020'), 0, 0, .5, .95, 2.8, n=24, cap=False)
    for z in (.52, 3.28): m.torus(BRASS, 0, 0, z, .98, .04, 24, 5)
    for i in range(6): a = i * 1.047; m.cyl(STEEL, math.cos(a) * 1.0, math.sin(a) * 1.0, .5, .04, 2.8, n=6)
    for i in range(3): a = i * 2.1; m.tube(BRASS, curve([(math.cos(a) * .3, math.sin(a) * .3, 3.8), (math.cos(a) * .5, math.sin(a) * .5, 4.4), (math.cos(a) * .4, math.sin(a) * .4, 5.2)], 4), .06, 6)
    m.box(DARK, 0, -1.12, .1, .6, .1, .25); m.box(glow('#40c080'), 0, -1.18, .18, .4, .02, .08)


@model()
def clonepod(m):
    """Hanging gestation vessel; origin at the hook."""
    m.rod(DARK, (0, 0, 0), (0, 0, -1.2), .05, n=6)
    m.lathe(STEEL, [(0, -1.1), (.5, -1.3), (.62, -1.6), (0, -1.6)], n=16); m.lathe(STEEL, [(0, -3.6), (.62, -3.6), (.4, -3.9), (0, -4.0)], n=16)
    m.lathe(M('fluid', '#d08850'), [(.55, -3.6), (.68, -3.0), (.68, -2.2), (.55, -1.6)], n=18)
    m.torus(glow('#ff9040'), 0, 0, -1.62, .6, .02, 20, 4)


@model()
def machine(m):
    m.box(M('hull', '#808890', .6), 0, 0, 0, 3, 2, 2.2, .08); m.cyl(STEEL, -.7, 0, 2.2, .5, 1.2, n=16); m.cyl(DARK, .8, .2, 2.2, .35, .8, n=12)
    m.tube(BRASS, curve([(1.5, -.5, 1.5), (2, -.5, 1.5), (2.1, -.5, .5), (2.1, -.5, 0)], 4), .12, 8)
    for i in range(5): m.box(glow('#e08020' if i % 2 else '#40c0ff'), -1 + i * .5, -1.01, 1.5, .3, .02, .1)


@model()
def pipes(m):
    for i, (z, r) in enumerate(((0, .15), (.4, .1), (.7, .08))):
        m.rod([STEEL, BRASS, DARK][i], (-3, 0, z), (3, 0, z), r, n=10)
        for x in (-2, 0, 2): m.rod(DARK, (x, 0, z), (x + .1, 0, z), r * 1.3, n=10)


@model()
def cables(m):
    r = random.Random(3)
    for i in range(7):
        x = r.uniform(-.6, .6); m.tube(gloss('#121214'), curve([(x, 0, 0), (x * 1.5, r.uniform(2, 3), .1), (x * 3, 6, .1), (x * 5, 9, r.uniform(0, 3)), (x * 6, 10, 8)], 5), r.uniform(.06, .14), 6)


@model()
def cot(m):
    m.box(M('cloth', '#8a8070'), 0, 0, .35, .8, 1.9, .08, .02); legs4(m, DARK, .75, 1.8, .38, .02); m.box(M('cloth', '#5a5048'), 0, -.3, .42, .82, 1.1, .06, .02)


@model()
def sink(m):
    m.box(M('concrete', '#a0a0a0', .3), 0, 0, .8, .7, .5, .2, .03); m.cyl(RUST, 0, .1, 0, .06, .8, n=8); m.tube(RUST, [(0, .2, 1), (0, .2, 1.2), (0, .05, 1.2)], .02, 6)


@model()
def relic(m):
    """Plinth marking something worth a closer look."""
    m.lathe(ONYX, [(0, 0), (.35, 0), (.3, .1), (.18, .2), (.15, .85), (.32, .95), (.32, 1.0), (0, 1.0)], n=16); m.torus(BRASS, 0, 0, .98, .33, .02, 20, 4)
