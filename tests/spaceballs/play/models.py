"""Props for the set pieces. blender -b --python tests/spaceballs/art/build.py -- tests/spaceballs/play/models.py
Flight props are built at unit radius around the origin; ground props sit on z=0 in metres."""
from build import *
import bmesh, math, random
from mathutils import Vector, noise

RED = gloss('#b3201c'); WHITE = gloss('#e6e2d8'); CREAM = gloss('#d8ccb0'); YEL = gloss('#e0a820'); GREY = gloss('#5c626a')
HOT = glow('#ff3020'); AMBER = glow('#ffa030'); CYAN = glow('#60c0ff'); LAMP = glow('#fff0d0')
TAU = math.tau


def asteroid(m, seed, s):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1)
    rnd = random.Random(seed); o = V((seed * 3.1, seed * 1.7, seed * 5.3))
    craters = [(V((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))).normalized(), rnd.uniform(.18, .45)) for _ in range(11)]
    for v in bm.verts:
        n = v.co.normalized(); r = 1 + .28 * noise.fractal(n * 1.1 + o, .9, 2.1, 5)
        for c, w in craters:
            d = (n - c).length / w
            if d < 1: r -= w * .45 * (1 - d * d)
            elif d < 1.35: r += w * .12 * math.sin((d - 1) / .35 * math.pi)
        v.co = V((n.x * r * s[0], n.y * r * s[1], n.z * r * s[2]))
    m.add(bm, M('rock', '#b0a498', .25), True, sharp=80)

for i, s in enumerate([(1, .85, .8), (1.1, .8, .9), (.9, 1, 1.05)]):
    model(1.5, False, f'rock{i}')(lambda m, i=i, s=s: asteroid(m, i + 3, s))


@model(1, False)
def gate(m):
    """Navigation gate, radius 1, facing -Y."""
    with m.at(rx=90):
        for i in range(6):
            a = i * 60
            m.lathe(GREY, [(1.0, -.05), (1.07, -.07), (1.11, -.03), (1.11, .03), (1.07, .07), (1.0, .05), (1.0, -.05)], n=8, arc=44, a0=a + 8, smooth=False)
            with m.at(rz=a):
                m.cbox(DARK, 1.08, 0, 0, .16, .2, .2, b=.02)
                m.cbox(YEL, 1.17, 0, 0, .04, .12, .12)
                m.cbox(STEEL, 1.26, 0, 0, .16, .03, .05)


@model(1, False)
def mine(m):
    m.ball(DARK, 0, 0, 0, .62, sub=3)
    m.torus(YEL, 0, 0, 0, .63, .06, 24, 6); m.torus(STEEL, 0, 0, 0, .63, .04, 24, 6, rx=90)
    for i in range(14):
        z = 1 - 2 * (i + .5) / 14; r = math.sqrt(1 - z * z); a = i * 2.4; d = V((r * math.cos(a), r * math.sin(a), z))
        m.rod(STEEL, d * .55, d * .95, .09, .05, 8); m.ball(HOT, *(d * 1.0), .08, sub=1)


@model(1, False)
def debris(m):
    rnd = random.Random(4)
    m.cbox(HULL.t('#a0a4aa'), 0, 0, 0, 1.5, .25, 1.1, b=.03, rz=15, rx=10)
    m.cbox(HULL.t('#80858c'), .3, .3, .4, .9, .5, .5, b=.03, ry=25)
    for i in range(9):
        m.cbox(rnd.choice([GREY, DARK, STEEL]), rnd.uniform(-.6, .6), -.16, rnd.uniform(-.4, .4), rnd.uniform(.1, .4), .1, rnd.uniform(.08, .25), rz=15)
    for i in range(5):
        a = V((rnd.uniform(-.5, .5), 0, rnd.uniform(-.4, .4))); b = a + V((rnd.uniform(-.8, .8), rnd.uniform(-.6, .6), rnd.uniform(-.8, .8)))
        m.beam(RUST, a, b, .07)
    m.tube(DARK, curve([(-.6, 0, .3), (-.9, .2, .6), (-1, -.2, .9)], 4), .04)
    m.cbox(AMBER, -.3, -.2, -.3, .3, .03, .05, rz=15)


@model(1, False)
def balloon(m):
    """Wedding balloon cluster."""
    cols = ['#f4f0ea', '#e8b8c8', '#d8c0f0', '#f0d890', '#c8e0f0']
    for i in range(7):
        a = i * 2.4; r = .45 if i else 0; c = V((math.cos(a) * r, math.sin(a) * r, .35 + (i % 3) * .22 - (0 if i else -.3)))
        m.ball(gloss(cols[i % 5]), *c, .36, (1, 1, 1.18), 3)
        m.cyl(gloss(cols[i % 5]), c.x, c.y, c.z - .48, .05, .08, .01, 6)
        m.rod(plain('#eeeeee'), (c.x, c.y, c.z - .46), (0, 0, -1.1), .008, n=3)
    m.cbox(gloss('#c03050'), 0, 0, -1.2, .25, .25, .22, b=.02); m.cbox(GOLD, 0, 0, -1.2, .27, .05, .24); m.cbox(GOLD, 0, 0, -1.2, .05, .27, .24)


@model(1, False)
def spire(m):
    """Desert hoodoo. Radius 1 at the origin, running from z=-14 to z=5."""
    rnd = random.Random(8); z = -14; i = 0
    while z < 3.2:
        h = rnd.uniform(.5, 1.3) if z > -4 else 2.5
        r = 1.0 + max(0, -z - 1) * .16 - max(0, z) * .12 + rnd.uniform(-.08, .1)
        tone = ['#e8b890', '#d09a70', '#f0c8a0', '#c08860'][i % 4]
        m.lathe(M('cliff', tone, .35), [(r * 1.04, z), (r, z + h * .3), (r * .97, z + h * .8), (r * .9, z + h)], n=16, jit=.28, seed=i % 3 + 2, sharp=60)
        z += h * .97; i += 1
    m.lathe(M('rock', '#b08060', .4), [(.75, z - .05), (.85, z + .1), (.8, z + .45), (.5, z + .6), (0, z + .62)], n=16, jit=.25, seed=4)


@model(1, False)
def pylon(m):
    """City mast. Radius ~1 at origin."""
    m.cyl(HULL.t('#70767e'), 0, 0, -16, 1.6, 14, .8, 12)
    m.cyl(GREY, 0, 0, -2, .8, 5, .6, 12, b=.05)
    for z in (-1.5, 0, 1.5): m.cyl(DARK, 0, 0, z, .95, .3, n=12, b=.04); m.cyl(CYAN, 0, 0, z + .1, .97, .08, n=12)
    for i in range(4):
        with m.at(rz=i * 90): m.box(STEEL, .8, 0, -8, .5, .12, 9, top=(.3, 1))
    m.cyl(STEEL, 0, 0, 3, .15, 4, .04, 8); m.ball(HOT, 0, 0, 7, .25, sub=2)
    m.lathe(GREY, [(0, 3), (1.1, 3.1), (1.2, 3.3), (.5, 3.8), (0, 3.9)], n=16)


@model(1, False)
def dome(m):
    """A domed city block, radius 1, base at 0."""
    m.cyl(HULL.t('#5a6068'), 0, 0, -1, 1, 1.4, 1, 24)
    m.lathe(M('steel', '#6a7078'), [(1, .4), (.97, .6), (.85, .85), (.6, 1.05), (.3, 1.16), (0, 1.2)], n=24)
    for z in (.05, .22): m.cyl(LAMP, 0, 0, z, 1.005, .05, n=24)
    m.cyl(DARK, 0, 0, .36, 1.04, .08, n=24)
    for i in range(12):
        a = i * TAU / 12; m.box(DARK, math.cos(a) * 1.0, math.sin(a) * 1.0, 0, .06, .06, .36)


@model(1, False)
def girder(m):
    """A broken bulkhead strut with a junction box, unit radius."""
    m.cbox(HULL.t('#8a8e94'), 0, 0, 0, 1.1, .8, 1.0, b=.06)
    m.cbox(DARK, 0, -.42, 0, .8, .06, .7, b=.02)
    for i in range(4): m.cbox(YEL if i % 2 else BLACK, -.3 + i * .2, -.46, -.22, .18, .03, .16)
    m.cbox(HOT, 0, -.46, .15, .4, .04, .12)
    for s in (-1, 1):
        m.beam(RUST, (s * .5, 0, .3), (s * 1.3, .1, .7), .16, .22, .02); m.beam(STEEL, (s * .5, 0, -.3), (s * 1.2, -.1, -.8), .14, .2, .02)
        m.tube(DARK, curve([(s * .3, .2, .5), (s * .5, .3, 1.0), (s * .2, .1, 1.4)], 4), .07)
    m.cyl(STEEL, 0, 0, -.9, .2, .45, n=10)


@model(0, False)
def coin(m):
    with m.at(rx=90):
        m.lathe(GOLD, [(0, -.08), (.8, -.08), (.85, -.13), (1, -.1), (1, .1), (.85, .13), (.8, .08), (0, .08)], n=28)
        star = [((.6 if i % 2 == 0 else .27) * math.cos(i * TAU / 10), (.6 if i % 2 == 0 else .27) * math.sin(i * TAU / 10)) for i in range(10)]
        m.prism(glow('#806020'), star, .22, z=-.11)


@model(.5, False)
def tape(m):
    """A roll of duct tape: the universal hull repair."""
    with m.at(rx=90):
        m.lathe(metal('#b8bcc0'), [(.55, -.3), (.95, -.3), (1, -.25), (1, .25), (.95, .3), (.55, .3), (.55, -.3)], n=28)
        m.lathe(plain('#a08050'), [(.5, -.31), (.56, -.31), (.56, .31), (.5, .31), (.5, -.31)], n=28)
    m.cbox(metal('#b8bcc0'), .5, 0, -.98, 1.0, .58, .03)


@model(.6, False)
def target(m):
    """Hovering practice drone with a bullseye, radius .5."""
    with m.at(rx=90):
        m.lathe(DARK, [(0, -.15), (.4, -.12), (.5, -.03), (.5, .05), (0, .05)], n=28)
        for i, c in enumerate([WHITE, RED, WHITE, RED]):
            m.cyl(c, 0, 0, .05 + i * .006, .47 - i * .115, .01, n=28)
    for s in (-1, 1):
        m.rod(STEEL, (s * .45, 0, 0), (s * .75, 0, .1), .03); m.cyl(GREY, s * .8, 0, 0, .1, .2, n=12, b=.02); m.cyl(AMBER, s * .8, 0, -.04, .07, .05, n=10)
    m.rod(STEEL, (0, 0, .45), (0, 0, .7), .015); m.ball(HOT, 0, 0, .72, .05, sub=1)


@model(1, False)
def dish(m):
    """Radar dish, radius 1, opening toward -Y."""
    with m.at(rx=90):
        prof = [(i / 10, .35 * (i / 10) ** 2) for i in range(11)]
        m.lathe(M('steel', '#c0c4c8', .5), prof + [(r, h - .04) for r, h in prof[::-1]], n=32)
        m.torus(DARK, 0, 0, .34, 1, .03, 32, 6)
        for i in range(12):
            a = i * TAU / 12
            m.tube(GREY, [(r * math.cos(a), r * math.sin(a), .35 * r * r + .005) for r in (.1, .4, .7, 1)], .012, 4)
        for r in (.4, .7): m.torus(GREY, 0, 0, .35 * r * r, r, .01, 32, 4)
        for i in range(3):
            a = i * TAU / 3; m.rod(DARK, (.8 * math.cos(a), .8 * math.sin(a), .22), (0, 0, .75), .015, n=5)
        m.cyl(DARK, 0, 0, .7, .07, .15, .04, 10); m.ball(HOT, 0, 0, .87, .04, sub=1)
        m.cyl(GREY, 0, 0, -.4, .25, .4, .15, 12)


@model(.5, False)
def jam(m):
    """A jar of raspberry preserves with a rocket strapped on. Nose toward -Y."""
    with m.at(rx=90):
        m.lathe(gloss('#8a0c28'), [(0, -.5), (.3, -.5), (.36, -.42), (.36, .3), (.28, .42), (0, .42)], n=20)
        m.cyl(plain('#f0e6c8'), 0, 0, -.25, .365, .4, n=20)
        m.cyl(gloss('#c01830'), 0, 0, -.1, .37, .12, n=20)
        m.lathe(M('cloth', '#d03030', .3), [(.3, .4), (.4, .36), (.34, .5), (.3, .56), (0, .57)], n=16, jit=.08)
        m.torus(plain('#c8a060'), 0, 0, .45, .33, .02, 16, 4)
        m.cyl(STEEL, 0, 0, -.75, .25, .27, .14, 12)
        for i in range(4):
            with m.at(rz=i * 90 + 45): m.wall(RED, [(.3, -.2), (.6, -.7), (.3, -.6)], .03)


@model(.5, False)
def pie(m):
    m.lathe(STEEL, [(0, 0), (.35, 0), (.5, .15), (.47, .15)], n=20)
    m.torus(plain('#c89050'), 0, 0, .16, .45, .07, 20, 6)
    m.ball(plain('#fff8ec'), 0, 0, .18, .42, (1, 1, .45), 3, jit=.1); m.ball(gloss('#c01020'), 0, 0, .38, .07, sub=2)


@model(.6, False)
def pipe(m):
    """Barf's return-to-sender plumbing. Both mouths face -Y."""
    pts = [(.13, -.3, 0), (.13, 0, 0)] + [(.13 * math.cos(a), .13 * math.sin(a), 0) for a in [i * math.pi / 10 for i in range(1, 10)]] + [(-.13, 0, 0), (-.13, -.3, 0)]
    m.tube(metal('#b07a48'), pts, .05, 12)
    for s in (-1, 1):
        m.cyl(metal('#c8a050'), s * .13, -.28, 0, .065, .06, n=12, rx=90, b=.01); m.cyl(BLACK, s * .13, -.335, 0, .045, .01, n=12, rx=90)
        m.cyl(metal('#c8a050'), s * .13, -.05, 0, .06, .04, n=12, rx=90)
    m.rod(STEEL, (0, .13, 0), (0, .13, .12), .015); m.torus(RED, 0, .13, .12, .06, .012, 12, 5)


@model(.6)
def snack(m):
    """A doughnut from craft services on a little plate."""
    m.cyl(WHITE, 0, 0, 0, .24, .02, .26, 20)
    m.torus(plain('#c88848'), 0, 0, .09, .13, .07, 20, 10)
    m.torus(gloss('#f080b0'), 0, 0, .125, .13, .058, 20, 8)
    rnd = random.Random(2)
    for i in range(16):
        a = rnd.uniform(0, TAU); r = .13 + rnd.uniform(-.03, .03)
        m.cbox(plain(rnd.choice(['#ffffff', '#60c0ff', '#ffe040', '#60e080'])), r * math.cos(a), r * math.sin(a), .183, .03, .01, .01, rz=rnd.uniform(0, 180))


@model(1, False)
def cockpit(m):
    """Motorhome cab seen from the driver's eye at the origin, looking toward -Y."""
    dash = M('leather', '#5a4030'); wood = M('wood', '#c09060')
    m.box(dash, 0, -1.25, -.95, 3.2, .7, .5, .06)
    m.box(wood, 0, -.9, -.9, 3.0, .04, .3, .01)
    m.box(dash, 0, -1.15, -.47, .9, .35, .12, .04)
    for i, x in enumerate((-.25, 0, .25)):
        m.cyl(CHROME, x, -.97, -.47, .09, .03, n=16, rx=70); m.cyl(glow(['#40ff80', '#ffa030', '#60c0ff'][i]), x, -.955, -.465, .07, .035, n=16, rx=70)
    for i in range(8): m.box(glow(['#ff4030', '#ffc040', '#40ff80'][i % 3]), .6 + (i % 4) * .09, -.875, -.8 + (i // 4) * .08, .05, .02, .04)
    for i in range(6): m.box(glow(['#60c0ff', '#ffc040'][i % 2]), -.95 + (i % 3) * .1, -.875, -.8 + (i // 3) * .08, .06, .02, .04)
    for s in (-1, 1):
        m.beam(CREAM, (s * 1.35, -1.5, -.5), (s * 1.15, -1.0, .85), .14, .14, .02)
        m.beam(CREAM, (s * 1.5, -.2, -.6), (s * 1.4, -.1, .9), .14, .14, .02)
        m.box(wood, s * 1.55, -.8, -1.0, .1, 1.6, .55)
    m.box(CREAM, 0, -.9, .82, 3.0, .5, .2, .05)
    m.box(M('cloth', '#c8b898'), 0, -.2, .95, 3.2, 1.6, .1)
    m.box(DARK, 0, -1.05, .62, .5, .12, .2, .02)
    for i in range(5): m.box(glow('#ffb040' if i % 2 else '#ff5030'), -.16 + i * .08, -.985, .7, .05, .01, .04)
    # fuzzy dice
    m.rod(plain('#ffffff'), (.75, -1.0, .82), (.73, -1.0, .68), .003, n=3); m.rod(plain('#ffffff'), (.75, -1.0, .82), (.79, -1.0, .65), .003, n=3)
    m.cbox(M('cloth', '#e02030'), .73, -1.0, .66, .05, .05, .05, b=.01, rz=20); m.cbox(M('cloth', '#e02030'), .79, -1.0, .63, .05, .05, .05, b=.01, rz=-15)


@model(.5, False)
def wheel(m):
    with m.at(rx=90):
        m.torus(M('leather', '#3a2a20'), 0, 0, 0, .2, .022, 28, 8)
        for a in (0, 180, 270):
            with m.at(rz=a): m.cbox(CHROME, .1, 0, 0, .2, .03, .015)
        m.cyl(M('wood', '#a07040'), 0, 0, -.02, .06, .05, n=14, b=.01)


# ---------------------------------------------------------------- ground props
@model()
def crate(m):
    m.box(M('planks', '#c8a070'), 0, 0, 0, 1.1, .7, .7, .02)
    for x in (-.52, .52):
        for y in (-.33, .33): m.box(WOOD, x, y, 0, .1, .1, .72, .01)
    for z in (0, .62): m.box(WOOD, 0, 0, z, 1.16, .76, .1, .01)
    m.beam(WOOD, (-.48, -.37, .1), (.48, -.37, .62), .08, .04); m.beam(WOOD, (-.48, .37, .1), (.48, .37, .62), .08, .04)


@model()
def barrier(m):
    """Striped road barrier, 1.6 wide."""
    for s in (-1, 1):
        m.beam(STEEL, (s * .65, -.25, 0), (s * .65, 0, .85), .06); m.beam(STEEL, (s * .65, .25, 0), (s * .65, 0, .85), .06)
    for i in range(8): m.box(RED if i % 2 else WHITE, -.7 + i * .2, 0, .55, .2, .06, .25)
    m.box(DARK, 0, 0, .25, 1.4, .05, .08)
    for s in (-1, 1): m.cyl(AMBER, s * .65, 0, .85, .06, .1, n=10)


@model()
def cargo(m):
    """Sci-fi freight case."""
    m.box(GREY, 0, 0, .05, 1.2, .8, .75, .06)
    m.box(DARK, 0, 0, 0, 1.1, .7, .08, .02); m.box(DARK, 0, 0, .5, 1.24, .84, .06, .02)
    for x in (-.4, .4): m.box(STEEL, x, 0, .04, .1, .86, .78, .02); m.box(YEL, x, -.44, .42, .14, .03, .14)
    m.box(CYAN, 0, -.405, .62, .3, .02, .05)


@model()
def overhead(m):
    """A low pipe gantry to slide under. 4.4 wide, clearance 1.15."""
    for s in (-1, 1): m.box(DARK, s * 2.2, 0, 0, .2, .3, 2.2, .03); m.box(STEEL, s * 2.2, 0, 0, .4, .5, .1)
    m.cyl(metal('#a0a4a8'), -2.2, 0, 1.4, .22, 4.4, n=16, ry=90)
    m.cyl(RUST, -2.2, .1, 1.85, .12, 4.4, n=12, ry=90)
    for i in range(11): m.box(YEL if i % 2 else BLACK, -2 + i * .4, -.22, 1.3, .4, .04, .2)
    for x in (-1.2, 0, 1.2): m.cyl(STEEL, x, 0, 1.4, .27, .1, n=16, ry=90)


@model()
def cake(m):
    """Wedding cake on a trolley."""
    m.box(GOLD, 0, 0, .55, 1.0, .7, .05, .01); m.box(M('cloth', '#f8f4ec'), 0, 0, .3, 1.02, .72, .3, .02)
    for x in (-.42, .42):
        for y in (-.28, .28): m.cyl(GOLD, x, y, .08, .02, .5, n=8); m.ball(DARK, x, y, .06, .06, sub=1)
    z = .6
    for r, h in ((.32, .22), (.24, .2), (.16, .18)):
        m.cyl(plain('#fffaf0'), 0, 0, z, r, h, n=24, b=.02); m.torus(plain('#f0a0b8'), 0, 0, z + .02, r, .025, 24, 6); z += h
    m.ball(GOLD, 0, 0, z + .06, .05, sub=2)


@model()
def urn(m):
    """Palace flower urn."""
    m.box(MARBLE, 0, 0, 0, .6, .6, .5, .03)
    m.lathe(GOLD, [(.15, .5), (.1, .6), (.3, .8), (.36, 1.0), (.3, 1.02)], n=20)
    rnd = random.Random(1)
    m.ball(plain('#3a6a30'), 0, 0, 1.1, .36, (1, 1, .7), 2, jit=.2)
    for i in range(18):
        a = rnd.uniform(0, TAU); e = rnd.uniform(0, 1.3)
        m.ball(plain(rnd.choice(['#ffffff', '#f0b0c8', '#e05070', '#f8e0a0'])), .36 * math.cos(a) * math.cos(e), .36 * math.sin(a) * math.cos(e), 1.1 + .27 * math.sin(e), .07, sub=1)


@model()
def boulder(m):
    m.rock(M('rock', '#d8b088'), 0, 0, .3, .6, (1.2, .9, .8), seed=4)


@model()
def vhs(m):
    m.box(plain('#18181a'), 0, 0, 0, .19, .105, .025, .003)
    m.box(plain('#f0ead8'), 0, -.053, .004, .15, .002, .017); m.box(RED, 0, -.054, .015, .15, .002, .005)
    m.box(plain('#f0ead8'), 0, 0, .025, .1, .05, .002)


@model()
def stash(m):
    """A footlocker to hide things in."""
    m.box(gloss('#4a5a48'), 0, 0, 0, 1.0, .6, .5, .03); m.box(gloss('#556650'), 0, 0, .5, 1.03, .63, .12, .03)
    for x in (-.35, .35): m.box(DARK, x, 0, 0, .06, .65, .63)
    m.box(GOLD, 0, -.33, .42, .1, .03, .12)


@model()
def trash(m):
    m.lathe(metal('#8a9098'), [(0, 0), (.28, 0), (.34, .8), (.36, .82), (.3, .82)], n=18)
    for z in (.2, .45, .7): m.torus(STEEL, 0, 0, z, .3 + z * .07, .015, 18, 4)
    m.lathe(metal('#9aa0a8'), [(.37, .82), (.3, .9), (.05, .95), (0, .95)], n=18); m.torus(DARK, 0, 0, .97, .06, .015, 10, 4, rx=90)


@model()
def loot(m):
    """A suspicious sack."""
    m.ball(M('cloth', '#b09870'), 0, 0, .25, .28, (1, .9, 1), 3, jit=.12, flat=-.24)
    m.cyl(M('cloth', '#b09870'), 0, 0, .48, .08, .15, .14, 10); m.torus(plain('#604020'), 0, 0, .5, .09, .02, 10, 4)
    m.cbox(plain('#2a6a30'), 0, -.25, .26, .16, .02, .16)


@model()
def canister(m):
    m.cyl(STEEL, 0, 0, 0, .12, .4, n=16, b=.02); m.cyl(gloss('#3080d0'), 0, 0, .1, .123, .2, n=16)
    m.cyl(WHITE, 0, 0, .4, .06, .06, n=10); m.box(RED, 0, -.03, .46, .04, .1, .03)


@model()
def find(m):
    """A half-buried keepsake."""
    m.box(M('leather', '#7a4a2a'), 0, 0, 0, .4, .28, .22, .03); m.box(GOLD, 0, 0, .15, .42, .3, .03); m.box(GOLD, 0, -.15, .1, .06, .02, .08)
    m.torus(GOLD, 0, 0, .23, .06, .012, 10, 4, rx=90)


# ---------------------------------------------------------------- luggage, hurdles and loot
def suitcase(m, c, w=.7, d=.42, h=.24, trim=GOLD):
    m.box(gloss(c), 0, 0, 0, w, d, h, .03, seg=2)
    m.box(trim, 0, 0, h * .48, w + .008, d + .008, .015)
    for x in (-.28, .28): m.box(plain('#5a3420'), x * w, 0, -.004, .05, d + .012, h + .008)
    for x in (-1, 1):
        for y in (-1, 1): m.box(trim, x * (w / 2 - .03), y * (d / 2 - .03), -.005, .07, .07, .05, .01)
    m.tube(M('leather', '#3a2014'), curve([(-.09, -d / 2, h / 2), (-.06, -d / 2 - .05, h / 2), (.06, -d / 2 - .05, h / 2), (.09, -d / 2, h / 2)], 3), .014, 6)


for i, (c, w, d, h) in enumerate([('#a8683a', .8, .5, .28), ('#b03a58', .68, .44, .24), ('#d8c098', .58, .4, .22), ('#4a78b0', .5, .36, .2)]):
    model(.6, False, f'case{i}')(lambda m, c=c, w=w, d=d, h=h: suitcase(m, c, w, d, h))


@model(.6, False)
def hatbox(m):
    m.cyl(M('cloth', '#e8a8b8'), 0, 0, 0, .2, .26, n=20, b=.01); m.cyl(M('cloth', '#f0c0cc'), 0, 0, .22, .21, .07, n=20, b=.01)
    m.box(GOLD, 0, 0, .29, .42, .04, .01); m.box(GOLD, 0, 0, .29, .04, .42, .01)
    for s in (-1, 1): m.ball(GOLD, s * .06, 0, .32, .05, (1.3, .6, .7), 1)


@model(.4, False)
def tray(m):
    m.lathe(CHROME, [(0, 0), (.3, 0), (.33, .03), (.31, .03), (.29, .01), (0, .01)], n=28)
    for i in range(5):
        a = i * TAU / 5; x, y = .17 * math.cos(a), .17 * math.sin(a)
        with m.at(x, y, .01):
            m.lathe(glass('#e0f0ff'), [(0, 0), (.04, 0), (.006, .015), (.006, .1), (.03, .13), (.035, .26)], n=10)
            m.lathe(gloss('#f0c860'), [(0, .11), (.026, .135), (.03, .22), (0, .22)], n=10)


@model()
def gifts(m):
    for (x, y, z, w, d, h, c, r) in [(0, 0, 0, .8, .6, .4, '#c8a0e0', 5), (.45, -.1, 0, .4, .4, .3, '#f0d890', 30), (-.45, .05, 0, .35, .45, .35, '#a0c8e8', -15), (.02, 0, .4, .5, .45, .32, '#f0b0c0', 20)]:
        with m.at(x, y, z, rz=r):
            m.box(gloss(c), 0, 0, 0, w, d, h, .01); m.box(WHITE, 0, 0, -.003, .07, d + .01, h + .008); m.box(WHITE, 0, 0, -.003, w + .01, .07, h + .008)
            for s in (-1, 1): m.ball(WHITE, s * .07, 0, h + .04, .06, (1.3, .5, .8), 1)


@model(.6)
def post(m):
    """Brass stanchion, 0.95 tall."""
    m.lathe(GOLD, [(0, 0), (.17, 0), (.16, .03), (.05, .08), (.03, .12), (.03, .88), (.05, .9)], n=16); m.ball(GOLD, 0, 0, .95, .06, sub=2)


@model(.6, False)
def rope(m):
    """Velvet rope spanning 2 m, hung at 0.85."""
    m.tube(M('cloth', '#a01830'), [(-1 + i / 6, 0, .85 - .18 * math.sin(i / 12 * math.pi)) for i in range(13)], .035, 8)


@model(.6)
def pole(m):
    m.lathe(GOLD, [(0, 0), (.2, 0), (.18, .05), (.05, .12), (.04, 2.6)], n=12); m.ball(GOLD, 0, 0, 2.66, .08, sub=2)


@model(.5, False)
def banner(m):
    """A swagged garland 4 m wide, hanging between 1.2 and 2.5."""
    m.rod(GOLD, (-2, 0, 2.5), (2, 0, 2.5), .03)
    for i in range(4):
        x0 = -2 + i
        m.sheet(M('cloth', '#f4e8f0'), lambda u, v, x0=x0: (x0 + u, .03 * math.sin(u * 18), 2.5 - v * (.35 + .85 * math.sin(u * math.pi) ** .8)), 12, 5)
        m.tube(M('cloth', '#d080a0'), [(x0 + k / 10, -.04, 2.5 - (.35 + .85 * math.sin(k / 10 * math.pi) ** .8)) for k in range(11)], .04, 6)
        m.ball(plain('#e05070'), x0 + .5, -.06, 1.33, .09, sub=1)
    for i in range(5): m.ball(GOLD, -2 + i, -.03, 2.45, .07, sub=1)


@model()
def log(m):
    """A bleached desert log, 2 m long."""
    m.tube(M('wood', '#b09880'), [(-1, 0, .25), (-.3, .05, .28), (.4, -.03, .26), (1, 0, .24)], [.26, .28, .26, .22], 10, jit=.1)
    m.rod(M('wood', '#a08870'), (.2, 0, .4), (.5, .2, .75), .08, .03); m.rod(M('wood', '#a08870'), (-.5, -.1, .35), (-.7, -.4, .6), .07, .03)


@model()
def rubble(m):
    rnd = random.Random(5)
    m.cbox(HULL.t('#70757c'), 0, 0, .35, 1.1, .6, .5, b=.04, rz=10, ry=8); m.cbox(DARK, .3, .1, .7, .6, .5, .25, b=.03, rz=-20, rx=15)
    for i in range(6): m.cbox(rnd.choice([GREY, DARK, RUST]), rnd.uniform(-.6, .6), rnd.uniform(-.35, .35), .12, rnd.uniform(.15, .35), .2, .2, rz=rnd.uniform(0, 90), rx=rnd.uniform(-20, 20))
    m.beam(RUST, (-.5, 0, .5), (-.7, .1, 1.0), .07); m.cbox(AMBER, 0, -.32, .4, .3, .03, .06, rz=10)


@model(1, False)
def blastdoor(m):
    """Lower edge of a descending blast door, 4 m wide, bottom at 0."""
    m.box(HULL.t('#6a7078'), 0, 0, 0, 4, .35, 3, .04)
    for i in range(10): m.box(YEL if i % 2 else BLACK, -1.8 + i * .4, -.18, .02, .4, .04, .3); m.box(YEL if i % 2 else BLACK, -1.8 + i * .4, .18, .02, .4, .04, .3)
    for z in (.7, 1.5, 2.3):
        for s in (-1, 1): m.box(DARK, 0, s * .19, z, 3.6, .06, .12)
    for s in (-1, 1): m.box(HOT, 0, s * .2, .45, 1.2, .04, .1)


@model(.6)
def mound(m):
    m.ball(plain('#c8a070'), 0, 0, -.05, .6, (1.2, 1, .45), 3, jit=.12, flat=-.02)
    for i in range(7):
        a = i * .9; m.rock(M('rock', '#c8a888'), .6 * math.cos(a), .5 * math.sin(a), 0, .07, seed=i, sub=1)
    m.cbox(GOLD, .12, -.1, .17, .12, .08, .05, rz=30, rx=25); m.rod(STEEL, (-.2, .1, .1), (-.3, .15, .32), .02)


@model(.5)
def toys(m):
    """A heap of action figures."""
    rnd = random.Random(3)
    for i in range(6):
        a = i * 1.1; c = ['#202024', '#f0f0f0', '#c8a060', '#d0a040', '#a06030', '#8090a0'][i]
        with m.at(.16 * math.cos(a), .14 * math.sin(a), .04 + (i % 2) * .06, rz=rnd.uniform(0, 360), rx=80 if i % 3 else 0):
            m.box(gloss(c), 0, 0, 0, .08, .05, .16, .015); m.ball(gloss('#e8b890' if i else '#151518'), 0, 0, .2, .07 if i == 0 else .04, sub=2)
            for s in (-1, 1): m.box(gloss(c), s * .06, 0, .07, .03, .03, .09)


@model(.5)
def doll(m):
    """A boxed collectible with an oversized black helmet."""
    m.box(gloss('#18181c'), 0, 0, 0, .14, .1, .22, .03); m.box(M('cloth', '#101012'), 0, .06, .02, .2, .02, .22, top=(.7, 1))
    m.ball(gloss('#0e0f12'), 0, 0, .33, .15, (1.15, 1, 1), 3); m.box(gloss('#0e0f12'), 0, 0, .22, .36, .28, .06, .02)
    m.box(glow('#40ff60'), 0, -.15, .33, .12, .01, .025); m.rod(glow('#40ff60'), (.12, -.05, .12), (.14, -.08, .45), .012)


@model()
def pen(m):
    """A rally flag."""
    m.cyl(WOOD, 0, 0, 0, .04, 2.6, n=8); m.ball(GOLD, 0, 0, 2.65, .07, sub=2)
    m.sheet(M('cloth', '#e8a030'), lambda u, v: (.04 + u * .9, .08 * math.sin(u * 7), 2.5 - v * .6 * (1 - u * .7) - u * .2), 10, 4)
    for i in range(6): a = i * TAU / 6; m.rock(ROCK, .25 * math.cos(a), .25 * math.sin(a), .05, .14, seed=i, sub=1)
