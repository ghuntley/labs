# Small things scattered through every place: stores, fittings, debris and growth.
# Wall fittings have their back on y=0 and face -Y. Ceiling runs hang below z=0.
from reg import *

CASE = M('hull', '#7c8288', .3); OLIVE = M('hull', '#6a7058', .3); PLANK = M('wood', '#c8a888', .5); SACK = M('cloth', '#a89878', .6)


def case(m, mat, x, y, z, w, d, h, rz=0, lamp=None):
    with m.at(x, y, z, rz):
        m.box(mat, 0, 0, 0, w, d, h, .03); m.box(DARK, 0, 0, h * .68, w + .015, d + .015, .03)
        for s in (-1, 1): m.box(STEEL, s * w * .28, -d / 2 - .01, h * .55, .06, .03, h * .25); m.box(DARK, s * (w / 2 + .01), 0, h * .4, .03, d * .4, .05)
        if lamp: m.box(lamp, 0, -d / 2 - .008, h * .3, w * .2, .015, .03)


# ------------------------------------------------------------------ aboard ship
@model()
def k_cases(m):
    case(m, CASE, 0, 0, 0, .9, .6, .5, lamp=GREEN); case(m, OLIVE, .05, .02, .5, .7, .5, .38, 8); case(m, M('hull', '#8a5a40', .3), .85, -.05, 0, .55, .5, .45, -14)


@model()
def k_canisters(m):
    for i, (x, y, h) in enumerate(((0, 0, 1.1), (.36, .08, 1.1), (.15, -.3, .8))):
        c = plain(['#8a3028', '#3a5a7a', '#a08830'][i])
        m.lathe(c, [(0, 0), (.14, 0), (.16, .04), (.16, h - .15), (.1, h - .03), (.04, h), (0, h)], x, y, n=12)
        m.cyl(BRASS, x, y, h, .03, .1, n=6); m.torus(DARK, x, y, h + .1, .06, .012, 10, 3); m.torus(DARK, x, y, h * .6, .162, .015, 12, 3)


@model()
def k_cart(m):
    for z in (.2, .85): m.box(STEEL, 0, 0, z, 1.0, .55, .04)
    for sx in (-1, 1):
        for sy in (-1, 1): m.cyl(STEEL, sx * .47, sy * .25, .1, .02, .8, n=6); m.cyl(BLACK, sx * .45, sy * .22, .06, .06, .04, n=8, rx=90)
    m.rod(STEEL, (.47, -.25, 1.0), (.47, .25, 1.0), .02, n=6)
    for sy in (-1, 1): m.rod(STEEL, (.47, sy * .25, .85), (.47, sy * .25, 1.0), .02, n=6)
    m.box(gloss('#d8dce0'), -.2, 0, .89, .4, .35, .22, .02); m.box(glow('#40c0a0'), -.2, -.18, .98, .2, .01, .06)
    for i in range(4): m.cyl(gloss('#c0d0e0'), .15 + (i % 2) * .14, (i // 2) * .14 - .07, .89, .04, .16 + .03 * i, n=8)
    m.box(M('cloth', '#c8d0d8'), 0, 0, .24, .6, .4, .2, .03)


@model(.5)
def k_coil(m):
    pts = [(math.cos(a) * (.3 + .04 * math.sin(a * .7)), math.sin(a) * (.3 + .04 * math.cos(a * .6)), .03 + a * .004) for a in [i * .5 for i in range(40)]]
    m.tube(gloss('#1a1a1c'), pts + [(.6, -.2, .03), (1.1, .1, .03), (1.6, -.1, .03)], .028, 5)
    m.box(plain('#b08820'), 1.65, -.1, 0, .14, .1, .08)


@model(.5)
def k_vent(m):
    """A wall vent with conduit and a junction box."""
    m.box(CASE, 0, -.05, 0, 1.1, .1, .7); m.box(BLACK, 0, -.1, .08, .94, .02, .54)
    for i in range(7): m.box(STEEL, 0, -.12, .11 + i * .072, .92, .05, .015, rx=30)
    m.box(OLIVE, .95, -.1, .1, .4, .2, .5); m.box(glow('#e08020'), .95, -.205, .45, .08, .01, .04)
    for x in (.87, 1.03): m.rod(DARK, (x, -.08, .6), (x, -.08, 2.2), .03, n=6)
    m.rod(BRASS, (-.9, -.1, -.6), (-.9, -.1, 2.2), .05, n=8); m.torus(plain('#a02820'), -.9, -.2, .3, .1, .015, 12, 4, rx=90); m.rod(BRASS, (-.9, -.1, .3), (-.9, -.2, .3), .02, n=5)


@model(0, False)
def k_duct(m):
    """Six metres of ceiling services."""
    m.box(CASE, 0, 0, -.55, 6, .7, .4)
    for x in (-2, 0, 2): m.box(DARK, x, 0, -.58, .08, .76, .46); m.rod(DARK, (x, .6, -.5), (x, .6, 0), .015, n=4); m.box(DARK, x, .65, -.52, .06, .6, .04)
    for i, (y, r) in enumerate(((.5, .07), (.68, .05), (.82, .04))): m.rod([STEEL, BRASS, plain('#7a2a24')][i], (-3, y, -.43), (3, y, -.43), r, n=8)
    for i in range(3): m.tube(gloss('#151517'), [(-3 + k * .5, -.5 - i * .06, -.3 - .18 * math.sin(k / 6 * math.pi) ** 2 - i * .03) for k in range(13)], .025, 4)


# ------------------------------------------------------------------ halls and quarters
@model()
def k_urn(m):
    P = gloss('#2a3448')
    m.box(ONYX, 0, 0, 0, .6, .6, .7, .03); m.box(BRASS, 0, 0, .7, .64, .64, .04)
    m.lathe(P, [(0, .74), (.14, .74), (.12, .82), (.26, 1.05), (.28, 1.25), (.16, 1.45), (.12, 1.55), (.18, 1.65), (.15, 1.65), (0, 1.5)], n=18)
    m.torus(GOLD, 0, 0, 1.2, .282, .012, 20, 4)
    for s in (-1, 1): m.tube(GOLD, curve([(s * .13, 0, 1.52), (s * .32, 0, 1.55), (s * .27, 0, 1.3)], 4), .015, 5)


@model()
def k_chest(m):
    m.box(M('wood', '#a08070', .6), 0, 0, .06, 1.2, .6, .55, .02); m.box(M('wood', '#907060', .6), 0, 0, .61, 1.24, .64, .12, .03)
    for x in (-.45, .45): m.box(BRASS, x, 0, .05, .07, .66, .69)
    for sx in (-1, 1):
        for sy in (-1, 1): m.ball(BRASS, sx * .52, sy * .24, .05, .06, sub=1)
    m.box(GOLD, 0, -.32, .5, .12, .03, .16)
    m.cyl(M('velvet', '#702028'), .2, 0, .82, .09, .7, n=10, ry=90); m.cyl(M('cloth', '#c8b890'), -.35, .05, .73, .1, .05, n=10)


@model()
def k_tomes(m):
    r = random.Random(3); cols = ['#5a1a18', '#1e3a2a', '#2a2a4a', '#6a5030', '#3a2a20']
    for cx, cy, n in ((0, 0, 6), (.42, .1, 4), (-.1, -.4, 2)):
        for i in range(n):
            with m.at(cx, cy, i * .075, r.uniform(-20, 20)):
                c = M('leather', cols[r.randrange(5)], .4); m.box(c, 0, 0, 0, .34, .25, .07); m.box(plain('#c8b898'), .012, 0, .01, .325, .255, .05)
    m.lathe(BRASS, [(0, 0), (.08, 0), (.02, .05), (.02, .3), (.05, .32), (0, .32)], -.4, .1, n=10); m.cyl(plain('#e0d8c0'), -.4, .1, .32, .025, .15, n=8); m.ball(WARM, -.4, .1, .5, .018, (1, 1, 1.8), 1)


@model()
def k_candelabra(m):
    m.lathe(BRASS, [(0, 0), (.25, 0), (.2, .06), (.05, .2), (.03, 1.3), (.08, 1.4), (0, 1.45)], n=12)
    for i in range(5):
        a = i * 1.5708; x, y, z = (math.cos(a) * .3, math.sin(a) * .3, 1.5) if i < 4 else (0, 0, 1.65)
        m.tube(BRASS, curve([(0, 0, 1.3), (x * .7, y * .7, 1.3), (x, y, z)], 3), .015, 5); m.cyl(BRASS, x, y, z, .05, .03, n=8)
        m.cyl(plain('#e0d8c0'), x, y, z + .03, .025, .2, n=8); m.ball(WARM, x, y, z + .27, .02, (1, 1, 1.8), 1)


@model()
def k_plant(m):
    r = random.Random(4)
    m.lathe(gloss('#6a2a20'), [(0, 0), (.2, 0), (.32, .4), (.3, .6), (.34, .65), (.28, .65), (0, .58)], n=16)
    m.tube(BARK, [(0, 0, .55), (.05, 0, 1.1), (0, .03, 1.5)], [.04, .03, .02], 5)
    canopy(m, (0, 0, 1.6), .45, 14, 'small', r, .4, .9)


@model()
def k_arms(m):
    """Shield and crossed spears on a stand."""
    m.box(ONYX, 0, 0, 0, .9, .5, .15, .03); m.cyl(DARK, 0, .05, .15, .04, 1.9, n=8)
    for s in (-1, 1): m.rod(WOOD, (s * .5, 0, .15), (-s * .45, 0, 2.3), .02, n=6); m.spike(STEEL, (-s * .45, 0, 2.3), (-s * .6, 0, 2.65), .05, 4, .4)
    m.wall(M('plain', '#701820'), [(-.35, 1.7), (.35, 1.7), (.35, 1.2), (0, .8), (-.35, 1.2)], .06, y=-.08, b=.02)
    m.cyl(GOLD, 0, -.11, 1.35, .16, .03, n=14, rx=90)


# ------------------------------------------------------------------ streets and markets
@model()
def k_crates(m):
    for x, y, z, s, a in ((0, 0, 0, .7, 0), (.75, .1, 0, .6, 12), (.1, 0, .7, .55, -10)):
        with m.at(x, y, z, a):
            m.box(PLANK, 0, 0, 0, s, s, s, .01)
            for k in (-1, 1):
                m.box(WOOD, 0, k * s / 2, 0, s + .02, .03, .08); m.box(WOOD, 0, k * s / 2, s - .08, s + .02, .03, .08)
                m.box(WOOD, k * (s / 2 - .04), 0, 0, .08, s + .03, s)


@model()
def k_sacks(m):
    r = random.Random(2)
    for i, (x, y, z) in enumerate(((0, 0, .16), (.6, .05, .16), (.3, .5, .16), (.3, .15, .42))):
        m.ball(SACK if i % 2 else M('cloth', '#8a7a60', .6), x, y, z, .3, (1.2, .85, .6), 2, jit=.15, seed=i, rz=r.uniform(-30, 30))
    m.lathe(M('wood', '#a08060', .4), [(0, 0), (.22, 0), (.3, .4), (.28, .4), (0, .3)], -.6, .1, n=12)
    for i in range(6): m.ball(plain(r.choice(['#c08020', '#a03020', '#708030'])), -.6 + r.uniform(-.15, .15), .1 + r.uniform(-.15, .15), .38, .08, sub=1)


@model()
def k_jars(m):
    for x, y, s, c in ((0, 0, 1, '#8a5a40'), (.5, .15, .75, '#6a5040'), (.2, -.45, .6, '#4a5a60'), (-.45, .2, .8, '#7a6a50')):
        m.lathe(gloss(c), [(0, 0), (.14 * s, 0), (.26 * s, .3 * s), (.24 * s, .55 * s), (.12 * s, .7 * s), (.15 * s, .78 * s), (0, .74 * s)], x, y, n=14)


@model()
def k_scrap(m):
    r = random.Random(6)
    for i in range(9):
        a = r.uniform(0, 6.3); d = r.uniform(0, .7)
        m.cbox(r.choice([RUST, DARK, CASE, PLATE]), math.cos(a) * d, math.sin(a) * d, .05 + (0.7 - d) * .3, r.uniform(.3, .8), r.uniform(.2, .5), r.uniform(.02, .12), rz=r.uniform(0, 180), rx=r.uniform(-25, 25), ry=r.uniform(-20, 20))
    for i in range(3): m.rod(STEEL, (r.uniform(-.6, .6), r.uniform(-.6, .6), .05), (r.uniform(-.6, .6), r.uniform(-.6, .6), r.uniform(.3, .7)), .03, n=6)


@model()
def k_bin(m):
    m.box(M('container', '#5a7068', .4), 0, 0, .12, 1.5, .9, 1.0); m.box(DARK, 0, 0, 1.12, 1.56, .96, .06, rx=4)
    for sx in (-1, 1):
        for sy in (-1, 1): m.cyl(BLACK, sx * .6, sy * .35, .07, .07, .05, n=8, rx=90)
    m.ball(gloss('#202428'), 1.05, 0, .25, .3, (1, 1, .9), 2, jit=.2)


# ------------------------------------------------------------------ ruins and the wild
@model()
def k_rubble(m):
    r = random.Random(8); S = M('old', '#b0aca8', .4)
    for i in range(10):
        a = r.uniform(0, 6.3); d = r.uniform(0, .9); s = r.uniform(.12, .4) * (1.2 - d * .6)
        m.cbox(S, math.cos(a) * d, math.sin(a) * d, s * .3, s * 1.4, s, s * .8, rz=r.uniform(0, 180), rx=r.uniform(-20, 20), ry=r.uniform(-20, 20))
    m.cyl(M('marble', '#a8a8a8', .5), .3, .5, .22, .24, .6, n=12, ry=80, rz=30)


@model(.6)
def k_pebbles(m):
    r = random.Random(1)
    for i in range(7):
        a = r.uniform(0, 6.3); d = r.uniform(.1, .7); s = r.uniform(.06, .22)
        m.rock(M('rock', '#c0b8b0', .25), math.cos(a) * d, math.sin(a) * d, s * .2, s, (1.2, 1, .7), 40 + i, 1)


@model(.6)
def k_branch(m):
    r = random.Random(5)
    m.tube(M('bark', '#b0a090', .4), curve([(-1, 0, .06), (-.3, .1, .1), (.4, -.05, .08), (1.1, .1, .04)], 3), taper(10, .08, .03), 6)
    for i in range(4):
        x = -.6 + i * .4; s = 1 if i % 2 else -1
        m.tube(M('bark', '#b0a090', .4), [(x, 0, .08), (x + .3, s * .3, .12), (x + .5 + r.uniform(0, .2), s * .5, .05 + r.uniform(0, .2))], [.03, .02, .008], 4)


@model(.6)
def k_stump(m):
    m.lathe(M('bark', '#c0b0a0', .5), [(.5, -.1), (.36, .15), (.32, .5), (.3, .55)], n=12, jit=.15, seed=2); m.cyl(M('wood', '#e0c0a0', .4), 0, 0, .5, .3, .04, n=12)
    for i in range(5):
        a = i * 1.3; m.cyl(plain('#d8ccb8'), math.cos(a) * .5, math.sin(a) * .5, 0, .015, .08, n=5); m.ball(plain('#8a4a30'), math.cos(a) * .5, math.sin(a) * .5, .09, .05, (1, 1, .5), 1)


@model(0)
def k_flowers(m):
    r = random.Random(7)
    for i in range(3):
        a = i * 1.05; m.card(M('leaf', '#a0b080'), (0, 0, .18), V((math.cos(a), math.sin(a), 0)) * .35, V((0, 0, .2)), LEAF['grass'], None, .3, .7)
    for i in range(9):
        x, y, h = r.uniform(-.3, .3), r.uniform(-.3, .3), r.uniform(.25, .5)
        m.rod(plain('#3a5a28'), (x, y, 0), (x, y, h), .006, n=3); m.ball(plain(r.choice(['#b8b0a0', '#b08a30', '#80507a', '#a04838'])), x, y, h, .03, (1, 1, .6), 1)


@model(.6)
def k_embers(m):
    r = random.Random(9); C = M('bark', '#403830', .4)
    for i in range(6):
        a = i * 1.1; m.rod(C, (math.cos(a) * .6, math.sin(a) * .6, .05), (math.cos(a + 2) * .2, math.sin(a + 2) * .2, r.uniform(.1, .35)), .06, .04, 6)
    for i in range(8): m.ball(glow('#c03010'), r.uniform(-.3, .3), r.uniform(-.3, .3), .04, .04, sub=1)


@model()
def k_wreck(m):
    """A fallen spar and torn plating."""
    r = random.Random(12)
    m.beam(DARK, (-1.2, 0, .1), (1.0, .3, .9), .18); m.cbox(M('hull', '#6a6a70', .5), 0, 0, .35, 1.6, 1.0, .06, rx=28, rz=15)
    for i in range(5): m.cbox(r.choice([DARK, RUST, CASE]), r.uniform(-1, 1), r.uniform(-.7, .7), .08, r.uniform(.2, .6), r.uniform(.2, .4), .08, rz=r.uniform(0, 180), rx=r.uniform(-15, 15))
    m.ball(glow('#c04010'), .3, -.2, .12, .05, sub=1)
