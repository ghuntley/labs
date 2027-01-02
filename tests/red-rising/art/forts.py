# Castles of the twelve Houses, the marble of the Institute and Olympus, and the towers of Yorkton.
from reg import *
from props import banner, barrel, crate, sack, table
from town import window, door, tower
from nature import ice_mass

MARS_ST = M('castle', '#c8b8b0', 1.3); SAND = M('pale', '#f0d8b0'); WHITE = M('pale', '#ffffff', 1.2); JUP = M('castle', '#a0a4b0', 1.3)


def keep_tower(m, x, y, R, H, st, roof=None, n=14, flag=None, seed=0, fine=False):
    """A round tower, crenellated or capped with a cone."""
    r = random.Random(seed)
    m.lathe(st, [(R * 1.25, -6), (R, 3), (R * .95, H - 1), (R * 1.15, H), (R * 1.15, H + 1.2), (0, H + 1.2)], x, y, n=n)
    if roof: m.lathe(roof, [(R * 1.3, H + 1.2), (R * .6, H + 1.2 + R), (0, H + 1.2 + R * 2.6)], x, y, n=n)
    else: ring_merlons(m, st, x, y, H + 1.2, R * 1.08, 10)
    top = H + 1.2 + (R * 2.6 if roof else 0)
    if flag:
        m.rod(IRONM, (x, y, top - .5), (x, y, top + 6), .1, .06, 5)
        m.sheet(M('banner', flag), lambda u, v: (x + u * 4, y + .3 * math.sin(u * 6), top + 5 + (v - .5) * 1.8 * (1 - u * .5)), 6, 2, two=False)
    for i in range(int(H // 7)):
        with m.at(x, y, 0, r.uniform(-70, 70)): m.box(WARM if r.random() < .35 else BLACK, 0, -R * .97, 6 + i * 6.5, .5, .2, 1.8)
    if fine:
        for i in range(n):
            with m.at(x, y, 0, i * 360 / n): m.box(st, 0, -R * 1.02, H - 1.3, .5, .7, 1.2)
        m.lathe(st, [(R * .98, H * .5), (R * 1.05, H * .5 + .15), (R * 1.05, H * .5 + .45), (R * .97, H * .5 + .6)], x, y, n=n)
        # a bartizan clinging to the flank
        with m.at(x, y, 0, 50 if seed % 2 else -50):
            m.lathe(st, [(.2, H * .55), (1.4, H * .68), (1.4, H + 1.5), (0, H + 1.5)], 0, -R, n=10)
            m.lathe(roof or SLATE, [(1.7, H + 1.5), (.8, H + 3), (0, H + 5.5)], 0, -R, n=10)
            m.box(BLACK, 0, -R - 1.4, H - 2, .35, .15, 1.2)


def curtain(m, x0, x1, y, H, st, t=3):
    L = x1 - x0; c = (x0 + x1) / 2
    m.box(st, c, y, -6, L, t + 1, H + 6, top=(1, t / (t + 1)))
    merlons(m, st, x0, x1, y - t / 2 + .3, H)


def face(H, z, t=3):
    """How far the battered face of a curtain wall stands from its centre at height z."""
    return (t + 1 - (z + 6) / (H + 6)) / 2


def dressed(m, H, st, seed, trim=None):
    """A stretch of wall seen up close: corbels, string course, arrow slits, jutting stones and a hoarding."""
    r = random.Random(seed); trim = trim or M('ashlar', '#b8b0a8')
    curtain(m, -10, 10, 0, H, st)
    f = face(H, H - 1)
    m.box(trim, 0, -f - .2, H - .7, 20, .7, .7, .06)
    for i in range(16): m.box(trim, -9.4 + i * 1.25, -f - .15, H - 1.5, .45, .6, .8, top=(1, 1.3))
    merlons(m, st, -10, 10, 1.2, H, h=.8)
    m.box(trim, 0, -face(H, 3.2) - .05, 3.2, 20, .3, .35, .05)
    for x in (-3, 3):
        z = H * .55; d = face(H, z + 1)
        m.box(BLACK, x, -d, z, .3, .12, 1.8); m.box(BLACK, x, -d, z + .9, .9, .12, .25)
        m.box(trim, x, -d - .08, z - .25, 1.1, .3, .25, .04); m.box(trim, x, -d - .05, z + 1.8, 1.0, .25, .3, .04)
    for i in range(22):
        x, z = r.uniform(-9.5, 9.5), r.uniform(.3, H - 2.5)
        m.box(st, x, -face(H, z) - .02, z, r.uniform(.5, 1.1), r.uniform(.2, .4), r.uniform(.3, .5), .04)
    # a timber hoarding breaking the line of the parapet
    x = r.choice((-4.5, 4.5))
    m.box(BOARDS, x, -f - .7, H - .4, 4, 1.6, 2.4, .03)
    for k in range(4): m.beam(TIMBER, (x - 1.8 + k * 1.2, -f, H - 2.2), (x - 1.8 + k * 1.2, -f - 1.4, H - .4), .2)
    for k in (-1, 0, 1): m.box(BLACK, x + k * 1.2, -f - 1.52, H + .6, .5, .06, .7)
    m.gable(M('slate', '#7a7c84'), x, -f - .5, H + 2, 2.4, 4.2, 1.2, .3, .12, BOARDS, 90)
    for k in range(6): m.rock(st, r.uniform(-9, 9), -face(H, 0) - r.uniform(.2, 1.2), 0, r.uniform(.25, .6), (1.2, 1, .7), seed * 10 + k, 1)


def gate(m, st, flag, H=12, R=4):
    """A gatehouse 24 m wide whose doors face -Y."""
    m.box(st, 0, 0, -4, 14, 7, H + 8)
    merlons(m, st, -7, 7, -3.2, H + 4); merlons(m, st, -7, 7, 3.2, H + 4)
    m.box(st, 0, -3.6, H + 2.5, 14.4, .8, 1.5)
    for i in range(12): m.box(st, -6.6 + i * 1.2, -3.8, H + 1.9, .5, .6, .6)
    m.arch(M('ashlar', '#d0c8c0'), 0, -3.6, 0, 5, 4.5, .8, 1, 12)
    m.wall(M('planks', '#8a7060'), [(-2.5, 0), (2.5, 0)] + [(math.cos(a / 8 * 3.1416) * 2.5, 4.5 + math.sin(a / 8 * 3.1416) * 2.5) for a in range(9)], .3, 0, -3.6)
    for z in (1, 2.6, 4.2): m.box(IRONM, 0, -3.8, z, 5, .08, .18)
    m.box(IRONM, 0, -3.8, 0, .12, .08, 7)
    for s in (-1, 1):
        keep_tower(m, s * 9, -.5, R, H + 7, st, flag=flag, seed=s + 3, fine=True)
        banner(m, s * 4.8, -3.65, H + 1, 1.8, 5, flag, '#d8b050', seed=s + 5)
        m.box(IRONM, s * 3.6, -3.9, 3, .15, .5, .15); m.ball(glow('#ff9040'), s * 3.6, -4.15, 3.4, .18, (1, 1, 1.5), 1)


@model()
def gateMars(m): gate(m, MARS_ST, '#a01c14')
@model()
def gateMinerva(m): gate(m, SAND, '#2a4a9a', 11)
@model()
def gateCeres(m): gate(m, M('rubble', '#e0c8a0', 1.3), '#c89a20', 10)
@model()
def gateJupiter(m): gate(m, JUP, '#5a3a8a', 14, 4.5)
@model()
def wallMars(m): dressed(m, 12, MARS_ST, 1); [m.box(MARS_ST, x, -2.2, -4, 1.6, 1.6, 13, top=(.8, .3)) for x in (-6, 6)]
@model()
def wallMinerva(m): dressed(m, 11, SAND, 2, WHITE); [m.box(SAND, x, -2, -4, 1.2, 1, 15) for x in (-8, 0, 8)]
@model()
def wallCeres(m): dressed(m, 10, M('rubble', '#e0c8a0', 1.3), 3, M('ashlar', '#d8c0a0'))
@model()
def wallJupiter(m): dressed(m, 14, JUP, 4, M('ashlar', '#9098a8')); [m.box(JUP, x, -2.2, -4, 2, 2, 15, top=(.8, .3)) for x in (-6, 6)]
@model()
def towerMars(m): keep_tower(m, 0, 0, 4.5, 20, MARS_ST, flag='#a01c14', fine=True)
@model()
def towerMinerva(m): keep_tower(m, 0, 0, 4, 18, SAND, M('slate', '#d08060'), flag='#2a4a9a', seed=1, fine=True)


def fortress(m, st, flag, roof=None, seed=1, H=30):
    """A whole castle for the middle distance."""
    r = random.Random(seed)
    curtain(m, -30, 30, -20, 12, st); curtain(m, -30, 30, 20, 12, st)
    for s in (-1, 1):
        with m.at(s * 30, 0, 0, 90): curtain(m, -20, 20, 0, 12, st)
        for q in (-1, 1): keep_tower(m, s * 30, q * 20, 5, 20, st, roof, 12, flag if q < 0 else None, seed + s)
    m.box(st, 0, 4, -6, 20, 16, H + 6, top=.92); merlons(m, st, -9, 9, -3.2, H)
    keep_tower(m, -8, 6, 4.5, H + 14, st, roof, 12, flag, seed); keep_tower(m, 9, 0, 3.5, H + 6, st, roof, 10, None, seed + 1)
    if roof: m.gable(roof, 0, 4, H, 15, 19, 8, .5, .4, st, 90)
    for i in range(10): m.box(WARM if r.random() < .4 else BLACK, -7 + (i % 5) * 3.5, -4.05 + (i // 5) * .3, 15 + (i // 5) * 7, .8, .3, 2.4)
    m.box(st, 0, -21, -6, 12, 8, 22); m.box(BLACK, 0, -25.1, 0, 5, .3, 7)
    banner(m, 0, -4.4, H - 2, 4, 10, flag, '#d8b050')


@model(.6)
def castleMars(m):
    ice_mass(m, 0, 0, -40, 48, 38, 42, 5, 0, (0, 0), .85, 4, M('cliff', '#c0b8b0', 2), .2, 9, .04)
    fortress(m, MARS_ST, '#a01c14', None, 1, 32)
@model(.6)
def castleCeres(m): fortress(m, M('rubble', '#e0c8a0', 1.5), '#c89a20', M('slate', '#c08850'), 2, 24)
@model(.6)
def castleMinerva(m): fortress(m, SAND, '#2a4a9a', M('slate', '#d08060'), 3, 26)
@model(.6)
def castleJupiter(m):
    ice_mass(m, 0, 20, -30, 60, 50, 40, 8, 0, (0, 0), .8, 4, M('cliff', '#a0a0a8', 2), .25, 9, .04)
    with m.at(0, 10, 6): fortress(m, JUP, '#5a3a8a', None, 4, 36)
    curtain(m, -45, 45, -40, 14, JUP)
    for x in (-45, -15, 15, 45): keep_tower(m, x, -40, 5, 22, JUP, flag='#5a3a8a' if abs(x) < 20 else None)


def spiral(m, x, y, R, H, seed=0):
    m.lathe(WHITE, [(R * 1.2, -4), (R, 4), (R * .8, H), (R * 1.1, H + 1), (R * .9, H + 2)], x, y, n=16)
    m.lathe(GOLD, [(R * 1.05, H + 2), (R * 1.1, H + 2 + R * .6), (R * .5, H + 2 + R * 1.8), (0, H + 2 + R * 3.6)], x, y, n=16)
    pts = [(x + math.cos(t * 14 + seed) * R * (1.02 - .2 * t), y + math.sin(t * 14 + seed) * R * (1.02 - .2 * t), 3 + t * (H - 4)) for t in [i / 60 for i in range(61)]]
    m.tube(GOLD, pts, R * .08, 5, cap=False)
    for i in range(int(H // 8)):
        with m.at(x, y, 0, i * 70 + seed * 50): m.box(glow('#ffd890'), 0, -R * .9, 8 + i * 8, .7, .4, 2.4)


@model(.6)
def castleApollo(m):
    """The white castle of Apollo with its six spiral towers."""
    m.lathe(WHITE, [(34, -6), (32, 14), (29, 14), (29, 0)], n=32)
    ring_merlons(m, WHITE, 0, 0, 14, 31.5, 48, 1.4); m.torus(GOLD, 0, 0, 12.5, 32.4, .3, 48, 4)
    for i in range(6):
        a = i * 1.047 + .52; spiral(m, math.cos(a) * 32, math.sin(a) * 32, 4.5, 28 + (i % 2) * 8, i)
    m.lathe(WHITE, [(13, 0), (12, 30), (13, 31), (13, 32), (10, 32)], n=20)
    m.lathe(GOLD, [(10, 32), (9.5, 36), (7, 40), (3, 43), (0, 50)], n=20)
    spiral(m, 0, 0, 3, 58, 2)
    for i in range(12):
        with m.at(rz=i * 30): m.box(glow('#ffd890'), 0, -12.4, 18, 1.2, .5, 6)
    m.box(WHITE, 0, -33, -4, 14, 6, 22); m.arch(GOLD, 0, -36.2, 0, 6, 6, .8, 1, 12)
    m.wall(M('wood', '#c0a080'), [(-3, 0), (3, 0), (3, 6), (0, 9), (-3, 6)], .3, 0, -36.1)
    for s in (-1, 1): banner(m, s * 5.2, -36.2, 15, 2, 7, '#e8e0f0', '#d8a030', seed=s)


@model()
def watchKeep(m):
    """Phobos Tower."""
    keep_tower(m, 0, 0, 5, 26, MARS_ST, flag='#a01c14', seed=4)
    door(m, 0, -5.2, 0, 1.8, 2.6, CASTLE)
    for i in range(4):
        with m.at(rz=45 + i * 90): m.box(MARS_ST, 0, -5.5, -3, 1.8, 3, 12, top=(.7, .3))


@model()
def crookedTower(m):
    """The leaning northern tower."""
    st = M('rubble', '#b0a8a0', 1.3)
    m.lathe(st, [(6, -6), (5, 4), (4.8, 8)], n=10, smooth=False)
    with m.at(0, 0, 7, rx=-6, ry=7):
        m.lathe(st, [(4.8, 0), (4.2, 10), (4.6, 11)], n=10, smooth=False)
        with m.at(0, 0, 10.5, rx=5, ry=6):
            m.lathe(M('planks', '#908070'), [(4.4, 0), (5.4, 6)], n=10, smooth=False)
            m.lathe(M('slate', '#706860'), [(6.4, 5.6), (3, 10), (1, 15), (0, 19)], n=10, smooth=False)
            for i in range(5):
                with m.at(rz=i * 72): m.box(WARM, 0, -5, 2, 1, .5, 1.6)
    door(m, 0, -5.3, 0, 1.6, 2.4, CASTLE)


@model()
def ruinFort(m):
    r = random.Random(3); st = M('rubble', '#b8b0a8')
    for i in range(14):
        a = i / 14 * 6.283
        if i in (10, 11): continue
        h = 1 + 5 * max(0, noise.noise(V((math.cos(a), math.sin(a), 2))) + .4)
        m.box(st, math.cos(a) * 6, math.sin(a) * 6, -1, 2.9, 1.2, h + 1, rz=math.degrees(a) + 90, top=(.9, .9))
    for i in range(10): m.rock(st, r.uniform(-8, 8), r.uniform(-8, 8), 0, r.uniform(.3, .8), (1.3, 1, .7), i, 1)
    m.box(STEEL, 1, 0, 0, .5, .35, .3, .03); m.box(glow('#c08020'), 1, -.18, .12, .2, .01, .05)


@model()
def ramp(m):
    """Pax's siege ramp of lashed timber."""
    for i in range(7): m.rod(BARK, ((i - 3) * .6, -12, 0), ((i - 3) * .6, 12, 11), .32, n=7)
    for k in range(12): m.rod(TIMBER, (-2.4, -11 + k * 2, .7 + k * .92), (2.4, -11 + k * 2, .7 + k * .92), .12, n=5)
    for k in (0, 6): 
        for s in (-1, 1): m.rod(TIMBER, (s * 2, k, -1), (s * 2, k, 5.5 + k * .46), .25, n=6)


@model()
def tentWar(m):
    c = M('tent', '#c8b8a0')
    m.lathe(c, [(2.6, 0), (2.5, 1.6), (.2, 3.6), (0, 3.7)], n=10, smooth=False)
    m.lathe(M('tent', '#8a2a20'), [(2.62, 1.4), (2.6, 1.7)], n=10, smooth=False)
    m.wall(BLACK, [(-.7, 0), (.7, 0), (0, 1.8)], .1, 0, -2.5); m.rod(WOOD, (0, 0, 3.5), (0, 0, 4.6), .05, n=5)


@model()
def leanTo(m):
    for s in (-1, 1): m.rod(BARK, (s * 1.8, -.8, 0), (s * 1.8, -.8, 1.8), .07, n=5)
    m.rod(BARK, (-2, -.8, 1.8), (2, -.8, 1.8), .07, n=5)
    m.sheet(M('tent', '#7a6a50'), lambda u, v: ((u - .5) * 3.8, -.9 + v * 2.6, 1.85 - v * 1.85 - .1 * math.sin(u * 3.14)), 6, 4, two=False)
    m.box(fur('#7a6a58'), 0, .3, 0, 1, 1.8, .1, .04, rz=90)


@model()
def palisade(m):
    """Crossed stakes."""
    m.rod(BARK, (-2.5, 0, .8), (2.5, 0, .8), .15, n=6)
    for i in range(5):
        x = -2 + i
        m.spike(TIMBER, (x, 1, 0), (x, -1, 1.8), .1, 5); m.spike(TIMBER, (x, -1, 0), (x, 1, 1.8), .1, 5)


@model()
def rack(m):
    for s in (-1, 1): m.box(TIMBER, s * 1, 0, 0, .1, .5, 1.5)
    m.box(TIMBER, 0, 0, 1.3, 2.2, .1, .1)
    for i in range(6):
        x = -.8 + i * .32; m.rod(WOOD, (x, -.3, 0), (x, 0, 2.4), .02, n=4); m.spike(STEEL, (x, 0, 2.4), (x, .04, 2.75), .04, 4, .4)


@model()
def dummyPost(m):
    m.rod(TIMBER, (0, 0, 0), (0, 0, 2), .07, n=6); m.rod(TIMBER, (-.7, 0, 1.4), (.7, 0, 1.4), .05, n=5)
    m.cyl(cloth('#b09a70'), 0, 0, .8, .25, .8, .22, 10); m.ball(cloth('#b09a70'), 0, 0, 1.85, .18, sub=2)
    m.cyl(plain('#8a2a20'), 0, -.24, 1.2, .12, .02, n=10, rx=90)


@model()
def ashRing(m):
    for i in range(12):
        a = i * .5236; x, y = math.cos(a) * 7.3, math.sin(a) * 7.3
        m.rod(TIMBER, (x, y, 0), (x, y, 1.3), .05, n=5); m.ball(glow('#ff8030'), x, y, 1.4, .1, (1, 1, 1.4), 1)


@model()
def picnic(m):
    table(m, 0, 0, 3, 1.2, .8, cover='#e8e0d0')
    import props
    props.fruit(m, -.8, 0, .81); props.roast(m, .3, 0, .81); props.loaf(m, 1, .2, .81); props.jug(m, 1.1, -.3, .81, GOLD)
    for i in range(4): props.goblet(m, -1.2 + i * .7, .4, .81)


@model(.5, False)
def skyTable(m):
    """The Proctors' floating picnic."""
    m.cyl(MARBLE, 0, 0, -.4, 5, .4, n=28); m.torus(GOLD, 0, 0, -.2, 5, .15, 28, 4); m.cyl(glow('#ffd080'), 0, 0, -.5, 3.5, .1, n=20)
    m.cyl(GOLD, 0, 0, 0, .1, .8, n=8); m.cyl(MARBLE, 0, 0, .8, 1, .08, n=16)


@model()
def houseStandard(m):
    """A House standard planted in the ground: an iron wolf on a staff."""
    m.rod(IRONM, (0, 0, 0), (0, 0, 2.6), .03, n=6); m.rod(GOLD, (-.4, 0, 2.3), (.4, 0, 2.3), .025, n=5)
    m.sheet(M('banner', '#a01c14'), lambda u, v: ((u - .5) * .7, -.03, 2.28 - v * .9), 3, 4, two=False)
    wolfhead(m, 0, 0, 2.75, 1.3)


def wolfhead(m, x, y, z, s=1):
    with m.at(x, y, z, s=s):
        m.ball(IRONM, 0, 0, 0, .13, (1, 1.1, 1), 2); m.rod(IRONM, (0, -.05, -.02), (0, -.28, -.06), .08, .04, 6)
        for q in (-1, 1): m.spike(IRONM, (q * .07, .02, .08), (q * .1, .05, .24), .05, 4); m.ball(GOLD, q * .06, -.11, .03, .02, sub=1)


@model()
def caveMouth(m):
    st = M('rock', '#b0a8a0', 1.5)
    ice_mass(m, 0, 6, -1, 8, 4, 9, 31, 0, (0, 0), .7, 4, st, .25)
    for s in (-1, 1): ice_mass(m, s * 4.2, 1, -1, 2.2, 3, 5.5, 32 + s, 0, (0, 0), .8, 3, st, .2)
    ice_mass(m, 0, 1.5, 2.8, 5.5, 3, 3.4, 35, 0, (0, 0), .8, 3, st, .2)
    m.wall(BLACK, [(-2.6, -.5), (2.6, -.5), (2.4, 3.4), (-2.4, 3.4)], .5, 0, 1.0)


@model()
def stable(m):
    m.box(SAND, 0, 0, -1, 12, 6, 4.5); m.gable(M('slate', '#d08060'), 0, 0, 3.5, 6, 12, 2.2, .5, .2, SAND, 90)
    for i in range(4):
        x = -4.5 + i * 3; m.box(BLACK, x, -3.02, 0, 1.8, .1, 2.6); m.box(PLANK, x, -3.1, 0, 1.8, .1, 1.3)
    m.ball(M('stubble', '#e0c080'), 7, -1, 0, 1.3, (1, 1, .8), 2, jit=.1)


@model()
def colonnade(m):
    """A run of Minerva's sandstone arcade."""
    for i in range(4): m.arch(SAND, -4.5 + i * 3, 0, 0, 2.4, 2.6, .6, .8, 8, fill=4.6)
    m.box(SAND, 0, 2, 4.4, 12.2, 5, .4); m.box(SAND, 0, 4.2, 0, 12.2, .6, 4.6); m.box(M('slate', '#d08060'), 0, 2, 4.8, 12.6, 5.4, .4, top=(1, .8))
    for i in range(4): m.box(glow('#c88040'), -4.5 + i * 3, 3.88, 1, 1, .05, 1.8)


@model()
def fountain(m):
    m.lathe(MARBLE, [(3, 0), (3, .7), (2.7, .7), (2.7, .3), (0, .3)], n=28); m.cyl(M('pool'), 0, 0, .5, 2.7, .05, n=28)
    m.lathe(MARBLE, [(.5, .3), (.3, 1.4), (1.3, 1.8), (1.3, 1.95), (.2, 1.9), (.15, 2.8), (.3, 3), (0, 3.4)], n=16)


@model()
def statue(m):
    """A gilded conqueror on a plinth."""
    m.box(MARBLE, 0, 0, 0, 1.8, 1.8, 1.6, .05); m.box(MARBLE, 0, 0, 1.6, 2, 2, .2, .03)
    with m.at(0, 0, 1.8, s=1.5):
        for s in (-1, 1): m.tube(GOLD, [(s * .14, 0, 0), (s * .15, 0, .5), (s * .12, 0, .95)], [.07, .08, .11], 8)
        m.lathe(GOLD, [(.2, .85), (.17, 1.1), (.24, 1.4), (.2, 1.52), (.07, 1.58)], n=12, s=(1, .65, 1))
        m.ball(GOLD, 0, 0, 1.72, .12, (.9, 1, 1.15), 2); m.box(GOLD, 0, .02, 1.8, .04, .3, .14, .02)
        m.tube(GOLD, [(.24, 0, 1.45), (.45, -.1, 1.6), (.5, -.2, 1.9)], [.07, .06, .05], 6); m.tube(GOLD, [(-.24, 0, 1.45), (-.32, 0, 1.15), (-.3, -.1, .95)], [.07, .06, .05], 6)
        m.rod(GOLD, (.5, -.2, 0), (.5, -.2, 2.5), .02, n=5); m.spike(GOLD, (.5, -.2, 2.5), (.5, -.2, 2.8), .05)
        m.sheet(GOLD, lambda u, v: ((u - .5) * (.5 + v * .4), .16 + v * .2 + .03 * math.sin(u * 15), 1.5 - v * 1.3), 8, 4)


@model()
def pillar(m): column(m, 0, 0, 0, 12, .8)


@model()
def rostrum(m):
    """The ArchGovernor's dais between marble pillars. Its floor is 4 m up."""
    m.box(MARBLE, 0, 2, 0, 16, 8, 4, .05); m.box(GOLD, 0, -2.02, 3.5, 16, .06, .2)
    m.stairs(MARBLE, 0, -7.6, 0, 8, 16, .25, .35)
    m.box(cloth('#8a1414'), 0, 0, 4, 3, 4, .03)
    for s in (-1, 1):
        for y in (-1, 5): column(m, s * 7, y, 4, 14, .8)
        column(m, s * 3.5, 5, 4, 14, .8); banner(m, s * 5.2, 4.6, 16, 2.2, 9, '#8a1414', '#e0b040', seed=s)
    m.box(MARBLE, 0, 2, 18, 17, 9, 1.6); m.wall(MARBLE, [(-8.5, 0), (8.5, 0), (0, 4.5)], 9, 0, 2, 19.6); sigil(m, 0, -2.6, 21.2, 1.3)
    m.box(MARBLE, 0, 6.5, 4, 16, 1, 14)


@model(.5)
def instituteFace(m):
    """The Institute, carved into the canyon wall."""
    st = M('pale', '#fff4e8', 3)
    m.box(st, 0, 20, -10, 160, 40, 90)
    for tier, (z, H, n) in enumerate(((0, 30, 20), (36, 22, 16), (62, 14, 10))):
        w = n * 7
        for i in range(n + 1): column(m, -w / 2 + i * 7, -4 + tier * 2, z, H, 1.6 - tier * .3, st, GOLD, 10)
        m.box(st, 0, -2 + tier * 2, z + H, w + 8, 10, 6 if tier < 2 else 4)
        for i in range(n): m.box(glow('#ffc070'), -w / 2 + 3.5 + i * 7, -.1, z + 4, 3, .4, H * .6)
    m.wall(st, [(-40, 0), (40, 0), (0, 20)], 10, 0, 2, 80); sigil(m, 0, -3.5, 87, 6, glow('#ffc040'))
    def f(u, v):
        x = (u - .5) * 900; z = -20 + v * 520
        bay = math.exp(-(abs(x) / 110) ** 4) * max(0, 1 - max(0, z - 110) / 60)
        n = noise.fractal(V((x / 90, 0, z / 120)), 1, 2, 4) * 50 + (1 - abs(noise.noise(V((x / 30, 3, z / 200))))) * 14
        return (x, -30 + n + bay * 75 + z * .12 - (abs(x) / 450) ** 2 * 200, z)
    m.sheet(M('cliff', '#ffb8a0'), f, 90, 50, two=False, uvr=(0, 0, 30, 17))


def palace(m, s=1):
    with m.at(s=s):
        st = M('marble', '#ffffff', 2)
        m.box(st, 0, 0, -2, 40, 20, 18)
        for i in range(11): column(m, -20 + i * 4, -12, 0, 16, .9, st, GOLD, 10)
        m.box(st, 0, -11, 16, 44, 5, 2.5); m.wall(st, [(-14, 0), (14, 0), (0, 7)], 5, 0, -11, 18.5); sigil(m, 0, -13.7, 21, 2)
        m.box(st, 0, -12, -2, 44, 6, 2); m.stairs(st, 0, -19, -2, 20, 8, .25, .5)
        for i in range(10): m.box(glow('#ffd890'), -18 + i * 4, -10.1, 3, 1.8, .2, 9)
        m.cyl(st, 0, 2, 16, 9, 8, n=24); m.lathe(GOLD, [(9.5, 24), (9, 28), (6.5, 32), (3, 34.5), (0, 35)], n=24)
        m.lathe(st, [(3, 30), (2.2, 60), (0, 90)], 0, 2, n=8, smooth=False); m.rod(GOLD, (0, 2, 80), (0, 2, 100), .8, .05, 6)
        for q in (-1, 1):
            m.lathe(st, [(4, -2), (3.4, 34), (4.2, 35), (0, 52)], q * 22, 0, n=12); m.torus(GOLD, q * 22, 0, 35, 4.2, .4, 16, 4)


@model(.6)
def olympusPalace(m): palace(m)


@model(.4, False)
def olympus(m):
    """Olympus: a marble sword on a floating mountain."""
    o = V((4.1, 2.3, 0))
    def f(u, v):
        a = u * 6.2832; c, s = math.cos(a), math.sin(a)
        n = noise.fractal(V((c * 1.5, s * 1.5, v * 2)) + o, 1, 2, 4)
        g = 1 - abs(noise.noise(V((c * 5, s * 5, v * 1.2)) + o)) * 2
        R = 160 * (v ** .9) * (1 + .3 * n + .12 * g) + 2
        return (c * R, s * R, -260 * (1 - v) + 8 * n)
    m.sheet(M('peak', '#e0d0c8'), f, 72, 24, two=False)
    m.cyl(M('snow'), 0, 0, -12, 150, 14, 140, 32)
    with m.at(0, 0, 2): palace(m, 3)
    for i in range(6):
        a = i * 1.047; m.lathe(MARBLE, [(8, 0), (6, 50 + i % 2 * 30), (0, 80 + i % 2 * 30)], math.cos(a) * 110, math.sin(a) * 110, 2, n=8)
    m.torus(glow('#ffd080'), 0, 0, -150, 75, 2, 40, 4)


@model()
def balustrade(m):
    m.box(MARBLE, 0, 0, 0, 8, .5, .2); m.box(MARBLE, 0, 0, 1, 8, .5, .15, .03)
    for i in range(16): m.lathe(MARBLE, [(.12, .2), (.08, .4), (.14, .6), (.07, .9), (.11, 1)], -3.75 + i * .5, 0, n=8)


@model()
def shuttleCraft(m):
    """A gilded Society shuttle."""
    hull = gloss('#e8e4dc')
    m.loft(hull, [(-9, .3, .2, 2.2), (-6, 1.8, 1.0, 2.6, 3), (-2, 2.8, 1.6, 3, 3.5), (5, 2.8, 1.6, 3, 3.5), (7, 2.2, 1.2, 3, 3)], 20)
    m.loft(PANE, [(-7.5, .6, .1, 2.8), (-5.5, 1.5, .5, 3.4, 3), (-3.5, 1.6, .3, 4.2, 3)], 12)
    m.loft(GOLD, [(-6, 1.85, .12, 2.5, 3), (-2, 2.86, .15, 2.9, 3.5), (5, 2.86, .15, 2.9, 3.5)], 16, cap=False)
    for s in (-1, 1):
        m.prism(hull, [(s * 2, -1), (s * 8, 4), (s * 8, 6), (s * 2, 6)][::s], .4, z=2.6)
        m.rod(hull, (s * 7.5, 2, 2.8), (s * 7.5, 7, 2.8), .8, .7, 12); m.cyl(glow('#80c0ff'), s * 7.5, 7, 2.8, .55, .1, n=12, rx=-90)
        for y in (-4, 4): m.rod(STEEL, (s * 1.5, y, 2), (s * 2.2, y, 0), .15, n=6)
    m.side(GOLD, [(2, 4.4), (7, 4), (8, 7.5), (6.5, 7.5)], .3)


@model(0, False)
def medBot(m):
    m.ball(gloss('#e8e8e8'), 0, 0, 0, .5, (1, 1.3, .6), 2); m.torus(glow('#60ff90'), 0, 0, 0, .7, .04, 16, 4)
    m.ball(glow('#ff3030'), 0, -.6, 0, .1, sub=1)


@model(0, False)
def dropship(m):
    h = M('metal', '#a0a4a8')
    m.loft(h, [(-10, 1.5, 1, 0, 4), (-6, 3.5, 2.5, .5, 5), (8, 3.5, 2.5, .5, 5), (10, 3, 2, .5, 5)], 16)
    for s in (-1, 1):
        m.box(h, s * 6, 2, .5, 6, 4, .8)
        for y in (-4, 6): m.cyl(DARK, s * 9, y, -1.5, 1.8, 3.5, n=14); m.cyl(glow('#ff9040'), s * 9, y, -1.6, 1.4, .1, n=14)
    m.box(PANE, 0, -9.2, 1, 3, 1, .8, rx=-30)


# ---- Yorkton
def skyscraper(m, seed, R, H, kind):
    r = random.Random(seed); g = M('facade', r.choice(['#c8d0e0', '#e0d8c8', '#b0c0d8']))
    if kind == 0:
        m.lathe(g, [(R, -5), (R, H * .6), (R * .8, H * .62), (R * .75, H * .85), (R * .5, H * .87), (R * .45, H), (0, H)], n=8, smooth=False)
        m.rod(GOLD, (0, 0, H), (0, 0, H * 1.15), R * .08, .1, 6)
    elif kind == 1:
        m.lathe(g, [(R * 1.2, -5), (R * .8, H * .3), (R * .7, H * .7), (R * .9, H * .85), (R * .3, H), (0, H * 1.05)], n=20)
        for k in range(4): m.torus(GOLD, 0, 0, H * (.2 + k * .2), R * (.95 - k * .07), R * .04, 20, 4)
    else:
        for k in range(5):
            w = R * 2 * (1 - k * .15); m.box(g, 0, 0, -5 + k * H / 5, w, w * .8, H / 5 + 1, rz=k * 12); m.box(GOLD, 0, 0, -5 + (k + 1) * H / 5, w + 1, w * .8 + 1, 1.2, rz=k * 12)
        m.prism(GOLD, ngon(R * .4, 4, 45), R * 1.5, z=H - 4, top=.02)
    m.ball(glow('#ff3020'), 0, 0, H * 1.02 + R * .3, 1.2, sub=1)
    # fins, ledges and masts break up the outline
    for k in range(4):
        with m.at(0, 0, 0, k * 90 + 45):
            m.box(GOLD, 0, -R * (.95 if kind != 1 else .85), -5, 1.6, 5, H * r.uniform(.3, .55), top=(.5, .2))
            m.rod(DARK, (0, -R * .3, H * .85), (0, -R * .3, H * r.uniform(1.0, 1.12)), .6, .2, 4)
    for k in range(3): m.box(g, r.uniform(-R, R) * .6, r.uniform(-R, R) * .6, H * r.uniform(.1, .5), R * 1.3, R * .5, H * .04)


@model(0)
def sky1(m): skyscraper(m, 1, 18, 220, 0)
@model(0)
def sky2(m): skyscraper(m, 2, 20, 280, 1)
@model(0)
def sky3(m): skyscraper(m, 3, 22, 160, 2)


NEON = ['#ff3a6a', '#30c8ff', '#ffb030', '#60ff90', '#c060ff']
def shopfront(m, seed, W=12, D=12, H=24):
    """A block in the lowColor district, hung with signs."""
    r = random.Random(seed); wall = M('concrete', r.choice(['#a8a0a0', '#b0a090', '#9098a0']))
    m.box(wall, 0, 0, -1, W, D, 6); m.box(M('facade', '#a0a0b0'), 0, .5, 5, W, D - 1, H - 5)
    c = r.choice(NEON)
    m.box(glow(r.choice(['#c89050', '#80a0c0', '#c07080'])), -W * .15, -D / 2 - .03, .6, W * .5, .06, 2.6)
    for i in range(5): m.box(DARK, -W * .4 + i * W * .125, -D / 2 - .08, .6, .1, .1, 2.6)
    m.box(PLATE, W * .3, -D / 2 - .03, 0, 2, .1, 3)
    m.sheet(M('banner', r.choice(['#8a2a2a', '#2a5a7a', '#6a6a2a', '#5a2a6a'])), lambda u, v: ((u - .5) * W * .9, -D / 2 - 2.2 + v * 2.2, 3.4 + v * .9), 4, 2, two=False)
    m.box(glow(c), 0, -D / 2 - .1, 4.5, W * .7, .1, .5)
    for k in range(2):
        x = r.uniform(-W / 2 + 1, W / 2 - 1); z = r.uniform(7, H - 8); cc = r.choice(NEON)
        m.box(DARK, x, -D / 2 - 1, z, .3, 1.8, 5); 
        for j in range(5): m.box(glow(cc), x, -D / 2 - 1, z + .4 + j * .9, .36, r.uniform(.6, 1.3), .5)
    m.tube(IRONM, [(W / 2 - .4, -D / 2 - .2, 0), (W / 2 - .4, -D / 2 - .2, H)], .15, 6)
    for k in range(4): m.box(PLATE, r.uniform(-W / 2 + 1, W / 2 - 1), -D / 2 - .1, r.uniform(6, H - 2), 1.2, .8, .8)
    m.box(DARK, 0, .5, H, W + .4, D - .6, .6); m.cyl(RUST, 2, 2, H, 1.5, 3, n=10)
    m.rod(DARK, (-W * .3, 0, H), (-W * .3, 0, H + 7), .12, .05, 4); m.box(PLATE, -1, -2, H, 2.5, 2, 1.6, .05)
    for z in range(9, H - 2, 8):
        m.box(CONC, 0, -D / 2 - .1, z, W, .8, .3, .04)
        x = r.uniform(-W / 2 + 2, W / 2 - 2)
        m.box(DARK, x, -D / 2 - .6, z + .3, 3, 1.3, .12); m.box(IRONM, x, -D / 2 - 1.2, z + 1.3, 3, .05, .05)
        for k in range(7): m.box(IRONM, x - 1.5 + k * .5, -D / 2 - 1.2, z + .4, .04, .04, .9)
    m.tube(RUST, [(-W / 2, -D / 2 - .15, 5.4), (W / 2, -D / 2 - .15, 5.4)], .12, 6)


@model()
def shop1(m): shopfront(m, 1)
@model()
def shop2(m): shopfront(m, 2, 14, 12, 34)
@model()
def shop3(m): shopfront(m, 5, 10, 12, 18)


@model()
def dragonDoor(m):
    """The door to Mickey's club, coiled about by a dragon with ruby eyes."""
    m.box(M('concrete', '#605860'), 0, 3, -1, 14, 6, 16)
    m.arch(DARK, 0, -.2, 0, 3, 3, .5, .8, 10); m.wall(gloss('#1a0a20'), [(-1.5, 0), (1.5, 0), (1.5, 3), (0, 4.5), (-1.5, 3)], .2, 0, -.1)
    pts = curve([(-5, -.6, .5), (-3, -.8, 2), (-3.2, -.7, 4.5), (-1, -1, 6.2), (2, -.8, 6), (3.4, -.8, 4), (3, -1, 2.2), (4.2, -1.2, 3.5), (3.6, -1.6, 6.5), (1.5, -2, 7.6)], 6)
    sc = gloss('#b040c0')
    m.tube(sc, pts, [.1 + .45 * math.sin(min(1, i / len(pts) * 1.3) * 1.57) for i in range(len(pts))], 10)
    for i in range(4, len(pts) - 2, 3): m.spike(GOLD, pts[i], pts[i] + V((0, -.2, .8)), .12, 4)
    h = pts[-1]
    with m.at(h.x, h.y, h.z, -60):
        m.ball(sc, 0, 0, 0, .6, (1, 1.3, .8), 2); m.rod(sc, (0, -.4, 0), (0, -1.6, -.2), .4, .22, 8); m.rod(sc, (0, -.3, -.35), (0, -1.4, -.7), .25, .12, 6)
        for s in (-1, 1):
            m.ball(glow('#ff1010'), s * .4, -.5, .2, .12, sub=1); m.spike(GOLD, (s * .3, .2, .3), (s * .7, 1.4, 1.1), .12, 5, bend=(0, 0, .3))
            m.tube(GOLD, [(s * .2, -1.5, -.2), (s * .8, -1.6, -.5), (s * 1.2, -1.2, -1.2)], .03, 4)
    for s in (-1, 1): m.box(glow('#c040ff'), s * 6, -.1, 1, .2, .1, 10)


@model()
def bazaarStall(m):
    r = random.Random(8)
    m.box(PLATE, 0, 0, 0, 3, 1.2, 1, .03)
    for s in (-1, 1): m.rod(IRONM, (s * 1.5, .6, 0), (s * 1.5, .6, 2.8), .04, n=5); m.rod(IRONM, (s * 1.5, -.8, 0), (s * 1.5, -.8, 2.4), .04, n=5)
    m.sheet(M('banner', '#7a2a5a'), lambda u, v: ((u - .5) * 3.4, -1 + v * 1.8, 2.4 + v * .4), 4, 2, two=False)
    for i in range(12): m.box(glow(r.choice(NEON)) if i % 3 == 0 else plain(r.choice(['#a08060', '#608080', '#a04040'])), r.uniform(-1.3, 1.3), r.uniform(-.4, .4), 1, .2, .2, r.uniform(.1, .3))
    m.box(glow('#ffb060'), 0, -.8, 2.3, 2.8, .05, .05)


@model()
def hoverCar(m):
    b = gloss('#6a1a20')
    m.loft(b, [(-2.3, .4, .15, .8, 3), (-1.8, .9, .3, .85, 4), (1.6, .95, .35, .9, 4), (2.2, .7, .25, .9, 3)], 16)
    m.loft(PANE, [(-1, .7, .05, 1.1, 3), (-.3, .75, .4, 1.15, 3), (.9, .7, .35, 1.15, 3), (1.5, .6, .05, 1.1, 3)], 12)
    m.box(glow('#60c0ff'), 0, 0, .52, 1.2, 3, .05); m.box(glow('#ffffff'), 0, -2.25, .85, .8, .1, .06); m.box(glow('#ff2010'), 0, 2.2, .95, 1.2, .05, .08)


@model(0, False)
def yacht(m):
    """An air yacht."""
    m.loft(gloss('#f0ece4'), [(-20, .5, .4, 2), (-12, 4, 2, 1, 3), (10, 5, 2.5, 1, 3), (18, 4, 2, 1.5, 3)], 16)
    m.loft(PANE, [(-8, 2.5, .5, 3.3, 3), (-3, 3.5, 2, 3.5, 3), (10, 3.5, 2, 3.5, 3), (13, 3, .5, 3.3, 3)], 12)
    m.loft(GOLD, [(-12, 4.1, .2, 1.5, 3), (10, 5.1, .2, 1.5, 3)], 12, cap=False); m.box(glow('#80c0ff'), 0, 2, -1.6, 3, 16, .2)


@model()
def terrace(m):
    """The penthouse: a marble floor open to the sky on one side, a glass salon behind."""
    m.box(MARBLE, 0, 0, -1, 24, 18, 1, sub=8); m.box(M('concrete', '#c8c0b8'), 0, 4, -200, 22, 24, 199)
    m.box(GOLD, 0, -9.02, -.3, 24, .05, .15)
    for i in range(13): m.box(GOLD, -12 + i * 2, -8.8, 0, .06, .06, 1.1)
    m.box(GOLD, 0, -8.8, 1.1, 24, .1, .06)
    for s in (-1, 1):
        m.box(GOLD, s * 11.9, -3, 1.1, .1, 12, .06)
        for i in range(6): m.box(GOLD, s * 11.9, -8.8 + i * 2.3, 0, .06, .06, 1.1)
    # salon
    m.box(M('wood', '#e0c0a0'), 0, 6, 0, 24, 6, .04); m.box(M('plaster', '#f0e8e0'), 0, 6.5, 4.5, 25, 8, .5); m.box(GOLD, 0, 2.48, 4.6, 25, .05, .2)
    m.box(M('panel', '#ffe0c0'), 0, 9.2, 0, 24, .4, 4.5)
    for s in (-1, 1): m.box(M('plaster', '#f0e8e0'), s * 12.2, 6, 0, .4, 6.5, 4.5)
    for x in (-12, -8, 8, 12): m.box(DARK, x, 3, 0, .12, .12, 4.5)
    for i in range(5): m.box(glow('#ffd8a0'), -8 + i * 4, 6, 4.45, 2, .3, .05); m.box(glow('#c89060'), -8 + i * 4, 8.98, 1, 2.5, .05, 2.5)
    import props
    props.rug(m, 0, 6, 8, 4, '#6a2a2a')
    for s in (-1, 1):
        m.box(cloth('#d8d0c0'), s * 6, 7.5, 0, 4, 1, .45, .1); m.box(cloth('#d8d0c0'), s * 6, 8, .4, 4, .3, .6, .1)
        m.box(MARBLE, s * 10, -7, 0, 2, 2, .8, .05); canopy(m, (s * 10, -7, 1.8), 1.1, 16, 'oak', random.Random(s + 3), .9)
    # the piano that plays itself
    with m.at(-8, 5.5, 0, 30):
        m.prism(EBONY, [(-.75, -.6), (.75, -.6), (.75, .2), (.2, 1.2), (-.75, 1.4)], .35, z=.7, b=.03)
        m.box(plain('#f0f0f0'), 0, -.7, .72, 1.4, .2, .05)
        for x, y in ((-.6, -.5), (.6, -.5), (-.5, 1.2)): m.cyl(EBONY, x, y, 0, .06, .7, n=6)
        m.box(EBONY, 0, -1.2, .45, .8, .35, .08)
    m.cyl(MARBLE, 7, -2, .75, 1.1, .06, n=20); m.cyl(GOLD, 7, -2, 0, .1, .75, n=8)
    props.fruit(m, 7, -2, .81); props.goblet(m, 7.5, -2.3, .81); props.goblet(m, 6.6, -1.7, .81)


@model()
def hurdle(m):
    """A fallen trunk to vault."""
    m.tube(BARK, [(-2.2, 0, .35), (0, .05, .4), (2.2, 0, .35)], [.4, .38, .34], 9, jit=.08)
    for s in (-1, 1): m.cyl(RAW, s * 2.2, 0, .35, .33, .02, n=9, ry=s * 90)


@model()
def barrier(m):
    m.box(CONC, 0, 0, 0, 4, .6, .9, .05, top=(1, .5))
    for i in range(4): m.box(plain('#e0a020'), -1.5 + i, -.24, .3, .5, .12, .3, ry=0)


@model()
def simBlock(m):
    m.box(M('grid', '#40c0ff'), 0, 0, 0, 2.4, 2.4, 3, .05); m.box(glow('#40c0ff'), 0, 0, 3, 2.45, 2.45, .05)


@model()
def simBar(m):
    m.box(M('grid', '#ff6040'), 0, 0, 0, 4.4, .6, .8, .05); m.box(glow('#ff6040'), 0, 0, .8, 4.45, .65, .05)


@model(0, False)
def ledge(m):
    """A machicolated overhang on the castle wall, hung with ice. The wall face is at y = 0."""
    r = random.Random(7); st = M('castle', '#e0d4c8', 1.3); dk = M('castle', '#8a7c74', 1.3)
    m.box(st, 0, -.6, -.5, 4, 1.5, 1.1, .1)
    m.box(dk, 0, -.65, .55, 4.2, 1.65, .22, .05)
    m.box(SNOW, 0, -.6, .77, 3.9, 1.4, .14, .06)
    for i in range(5): m.box(BLACK, -1.5 + i * .75, -1.36, -.15, .16, .04, .45)
    for x in (-1.5, 0, 1.5):
        for k in range(3): m.box(dk, x, -.45 + k * .17, -.85 - k * .35, .55, 1.1 - k * .34, .36, .04)
    for i in range(13):
        x = -1.9 + i * .31 + r.uniform(-.08, .08); L = r.uniform(.4, 1.3)
        m.spike(ICE, (x, -1.3, -.45), (x, -1.3, -.5 - L), r.uniform(.06, .13), 5)


@model(0, False)
def hold(m):
    """A jutting stone to grip."""
    m.box(M('castle', '#f0e4d8', 2), 0, -.05, -.16, .62, .5, .3, .07, ry=4)
    m.box(SNOW, 0, -.08, .13, .5, .36, .05, .02)


@model(0, False)
def wallBanner(m):
    banner(m, 0, -.15, 0, 2.4, 7, '#8a1a14', '#c8a040', tatter=.3, seed=2)


@model(0, False)
def floatRock(m):
    m.lathe(M('rock', '#c0b8b0', 2), [(.3, -16), (2.5, -11), (5, -6), (7, -2), (7, 0), (0, .5)], n=14, jit=.25, seed=3)
    m.lathe(SNOW, [(7.1, -.2), (6, .8), (0, 1.6)], n=14, jit=.25, seed=3)


@model()
def cache(m):
    """A supply tin dropped by the Proctors."""
    m.box(STEEL, 0, 0, 0, .7, .5, .45, .05); m.box(GOLD, 0, 0, .2, .72, .52, .08); m.box(glow('#ffc040'), 0, -.26, .3, .2, .02, .08)
    m.cyl(plain('#a01c14'), 0, 0, .45, .12, .02, n=10)
