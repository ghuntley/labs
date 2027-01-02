# The world below: the clawDrill, the township of Lykos, the Webbery and the machines of the mines.
from reg import *
from props import table, stool, barrel, crate, sack, tankard, jug, bowl
from nature import ice_mass

SULFUR = glow('#ffc040'); HOT = glow('#ff6a20'); WHITEHOT = glow('#ffc080')
PAINT = M('rust', '#e0b060'); HULLM = M('metal', '#b0a8a0'); CAVER = M('cave', '#e0b0a0')


def bit(m, x, y, z, R, L, hot=True):
    """A drill bit hanging point down from z, its tip glowing."""
    m.cyl(HULLM, x, y, z - L * .35, R, L * .35, R * 1.05, 14)
    for k in range(3): m.torus(DARK, x, y, z - L * (.08 + k * .1), R * 1.02, R * .08, 14, 4)
    prof = [(R * (1 - i / 8) ** .8 + .02, -L * .35 - L * .65 * i / 8) for i in range(9)]
    m.lathe(STEEL, prof[:5][::-1], x, y, z, 14)
    m.lathe(HOT if hot else STEEL, prof[4:7][::-1], x, y, z, 14)
    m.lathe(WHITEHOT if hot else STEEL, prof[6:][::-1], x, y, z, 14)
    for f in range(3):
        pts = []
        for i in range(13):
            u = i / 12 * .8; a = f * 2.094 + u * 9; r = R * (1 - u) ** .8 + .03
            pts.append((x + math.cos(a) * r, y + math.sin(a) * r, z - L * .35 - L * .65 * u))
        m.tube(DARK, pts, taper(13, R * .1, R * .03), 4)


@model(.6, False)
def clawDrill(m):
    """The clawDrill: a metal hand ninety metres tall. The seat is at the origin; the drills hang below."""
    # forearm rising into the dark
    m.cyl(HULLM, 0, 6, -30, 5, 70, 6, 16)
    for z in range(-28, 40, 8): m.torus(PAINT, 0, 6, z, 5.6, .5, 16, 5)
    for i in range(6):
        a = i * 1.047; c, s = math.cos(a), math.sin(a)
        m.rod(DARK, (c * 6.2, 6 + s * 6.2, -30), (c * 7, 6 + s * 7, 40), .35, n=6)
        m.rod(STEEL, (c * 6.5, 6 + s * 6.5, -20), (c * 9, 6 + s * 9, -36), .6, n=8)
    # the palm
    m.lathe(PAINT, [(0, -44), (9, -44), (12, -40), (11, -34), (6, -30), (0, -30)], 0, 6, n=20, smooth=False)
    m.torus(DARK, 0, 6, -40, 12, .6, 20, 5)
    for i in range(10):
        a = i * .6283; c, s = math.cos(a), math.sin(a)
        k1 = (c * 11, 6 + s * 11, -40); k2 = (c * 15, 6 + s * 15, -52); k3 = (c * 14, 6 + s * 14, -66)
        m.ball(DARK, *k1, 2.4, sub=2); m.rod(HULLM, k1, k2, 1.7, 1.5, 10); m.ball(PAINT, *k2, 2.1, sub=2); m.rod(HULLM, k2, k3, 1.4, 1.3, 10)
        m.rod(STEEL, (c * 12.5, 6 + s * 12.5, -38), (c * 16.5, 6 + s * 16.5, -50), .35, n=6)
        bit(m, k3[0], k3[1], -66, 2.6, 22)
        m.ball(SULFUR, c * 12.3, 6 + s * 12.3, -38, .5, sub=1)
    # the saddle on its outrigger
    m.beam(PAINT, (0, 1.5, -.6), (0, -.8, -.4), 1.6, .5)
    m.box(PLATE, 0, 0, -.15, 2.4, 2.4, .15, .03)
    m.box(M('leather', '#5a2a20'), 0, .1, 0, .6, .6, .45, .05); m.box(M('leather', '#5a2a20'), 0, .45, .4, .6, .15, 1.0, .05, rx=-10)
    for s in (-1, 1):
        m.box(DARK, s * .45, 0, .4, .15, .7, .3, .03); m.box(glow('#40c080'), s * .45, -.1, .7, .1, .3, .02)
        m.tube(PAINT, [(s * 1.1, 1, 0), (s * 1.1, -1, 1.2), (s * .8, -.6, 2.3), (s * .8, 1.2, 2.4)], .06, 6)
    m.box(DARK, 0, -1, .5, 1.4, .3, .6, .05, rx=20); m.box(glow('#c08020'), 0, -.86, .75, 1.0, .05, .3, rx=20)


@model()
def drillHead(m):
    """One finger of the clawDrill biting into rock."""
    bit(m, 0, 0, 9, 1.5, 9.5)
    m.cyl(HULLM, 0, 0, 9, 1.0, 14, 1.2, 12); m.ball(PAINT, 0, 0, 9.2, 1.6, sub=2)
    for i in range(4):
        a = i * 1.57; m.rod(STEEL, (math.cos(a) * 1.4, math.sin(a) * 1.4, 9), (math.cos(a) * 1.6, math.sin(a) * 1.6, 22), .2, n=6)
    m.lathe(M('lava'), [(3.2, -.1), (1.8, .15), (.4, .3)], n=16, jit=.15)


@model(0, False)
def girder(m):
    """A strut reaching out from the shaft wall."""
    m.beam(PAINT, (-5, 0, 0), (3, 0, 0), .5, .7); m.beam(HULLM, (-5, 0, -4), (2, 0, -.3), .35)
    m.box(DARK, 3, 0, -.6, .8, .9, 1.2, .05); m.ball(SULFUR, 3, 0, .8, .22, sub=1)
    m.rod(DARK, (-5, .5, .5), (2.5, .5, .5), .12, n=6)


@model(0, False)
def vein(m):
    """Helium-three glittering in the rock."""
    r = random.Random(4)
    for i in range(22):
        u = r.uniform(-1, 1); p = V((u * 1.6 + r.uniform(-.3, .3), r.uniform(-.3, .3), u * 2.6 + r.uniform(-.4, .4)))
        m.spike(glow(r.choice(['#4a6480', '#5c7894', '#3c5068'])), p, p + V((r.uniform(-.25, .25), -r.uniform(.15, .4), r.uniform(-.25, .3))), r.uniform(.04, .09), 5)


def dwelling(m, x, z, r, lit=True, y=0):
    """A home cut into the rock face."""
    w = r.uniform(1.1, 1.6)
    m.wall(glow(r.choice(['#c8702a', '#b05a20', '#d08a40'])) if lit else BLACK, [(-w / 2, 0), (w / 2, 0), (w / 2, 1.6), (w * .3, 2.1), (-w * .3, 2.1), (-w / 2, 1.6)], .3, x, y, z)
    m.arch(M('cave', '#c8a090'), x, y - .2, z, w, 1.6, .35, .8, 6)
    m.box(cloth(r.choice(['#8a2a1a', '#a04a20', '#6a3a2a'])), x - w * .25, y - .2, z + .2, w * .45, .04, 1.6)
    if r.random() < .7: m.cyl(glow('#c8702a') if lit else BLACK, x + w + .6, y, z + 1.3, .3, .3, n=8, rx=90)


def honeycomb(m, seed, W=24, H=40, rows=7):
    """A stretch of cavern wall crowded with homes and walkways."""
    r = random.Random(seed); o = V((seed * 3.1, 0, 0))
    def f(u, v):
        x = (u - .5) * W; z = -2 + v * (H + 2)
        edge = min(1, (W / 2 - abs(x)) / 3)
        return (x, .6 + (noise.fractal(V((x * .15, 0, z * .15)) + o, 1, 2, 3) * 1.6 + .8) * edge + 1.2 * (1 - edge) + v * 4, z)
    m.sheet(M('cave', '#d8a890'), f, 24, 32, two=False, uvr=(0, 0, W / 6, H / 6))
    for k in range(rows):
        z = k * 5 + (0 if k == 0 else .5); y = .4 + z / H * 4
        if k:
            m.box(RUST, 0, y - 1.2, z - .15, W, 2.2, .15)
            m.rod(IRONM, (-W / 2, y - 2.25, z + 1), (W / 2, y - 2.25, z + 1), .04, n=4)
            for i in range(9): m.rod(IRONM, (-W / 2 + i * W / 8, y - 2.25, z), (-W / 2 + i * W / 8, y - 2.25, z + 1), .03, n=4)
            for i in range(4): m.beam(IRONM, (-W / 2 + 3 + i * 6, y, z - 2), (-W / 2 + 3 + i * 6, y - 2.2, z - .15), .1)
            if k < rows - 1:
                sx = -1 if k % 2 else 1
                m.beam(RUST, (sx * 4, y - 2.9, z), (-sx * 3, y - 2.4, z + 5), 1.0, .12)
        x = -W / 2 + 2.5
        while x < W / 2 - 2:
            m.box(M('cave', '#c8a090'), x, y + 1.2, z - .2, 3.6, 2.6, 3.2, top=(.8, .9))
            dwelling(m, x, z, r, r.random() < .75, y - .15)
            if r.random() < .3: m.ball(glow('#ffb050'), x + 1.4, y - .5, z + 2.4, .15, sub=1)
            x += r.uniform(4, 5.5)
        if k % 2:
            m.sheet(M('banner', r.choice(['#a02a1a', '#c86a20', '#7a2a3a'])), lambda u, v, z=z, y=y: (-3 + u * 5, y - 2.35, z + 1 - v * 1.6), 4, 2, two=False)


@model(.5)
def hive(m): honeycomb(m, 1)
@model(.5)
def hive2(m): honeycomb(m, 2, rows=6)


@model(0, False)
def lamps(m):
    """Cables and lamps strung across the cavern."""
    for j, (dz, dy) in enumerate(((0, 0), (1.5, 2))):
        f = lambda t: (-16 + 32 * t, dy, 8 + dz - 2.5 * math.sin(t * math.pi))
        m.tube(BLACK, [f(i / 16) for i in range(17)], .04, 4, cap=False)
        for i in range(1, 12):
            x, y, z = f(i / 12); m.rod(BLACK, (x, y, z), (x, y, z - .4), .015, n=3)
            m.ball(glow(['#ffb050', '#ff8040', '#ffd080'][(i + j) % 3]), x, y, z - .5, .16, sub=1)


@model()
def holoCan(m):
    """The cube that carries the Sovereign's broadcasts."""
    m.cyl(HULLM, 0, 0, 0, .5, 5, .3, 10); m.cyl(CONC, 0, 0, 0, 1.4, .6, 1.1, 8)
    m.box(DARK, 0, 0, 5, 3.2, 3.2, 3.2, .1)
    for k in range(4):
        with m.at(0, 0, 5, k * 90):
            m.sheet(M('holo', '#ffc070'), lambda u, v: ((u - .5) * 2.8, -1.63, .2 + v * 2.8), 1, 1, two=False)
    m.box(GOLD, 0, 0, 8.2, 3.4, 3.4, .15); m.box(GOLD, 0, 0, 4.85, 3.4, 3.4, .15)


@model(.5, False)
def pot(m):
    """The Pot, the metal dome of the overseers hanging from the cavern roof."""
    m.lathe(HULLM, [(0, -12), (6, -11), (11, -8), (14, -4), (15, 0), (15, 3), (12, 5), (6, 6), (5, 30)], n=28)
    for z, R in ((-8, 11.2), (-4, 14.2), (0, 15.2)): m.torus(DARK, 0, 0, z, R, .5, 28, 5)
    for i in range(20):
        with m.at(rz=i * 18):
            m.box(COLD, 0, -15.1, .8, 2.5, .2, 1.2)
            if i % 2: m.box(glow('#ff5030'), 0, -12.8, -6.2, 1.5, .3, .6, rx=35)
    m.cyl(DARK, 0, 0, -14, 2, 3, 3, 12); m.cyl(COLD, 0, 0, -14.2, 1.5, .3, n=12)
    for i in range(6):
        a = i * 1.047; m.rod(DARK, (math.cos(a) * 14, math.sin(a) * 14, 2), (math.cos(a) * 30, math.sin(a) * 30, 30), .3, n=5)


@model()
def scaffold(m):
    """The bare iron platform in the middle of the Common."""
    m.box(PLATE, 0, 0, 1.4, 9, 6, .2)
    for x in (-4.3, 0, 4.3):
        for y in (-2.8, 2.8): m.box(IRONM, x, y, 0, .25, .25, 1.4)
    for s in (-1, 1):
        m.beam(IRONM, (s * 4.3, -2.8, 0), (0, -2.8, 1.4), .12); m.box(IRONM, s * 4.4, 0, 2.6, .06, 6, .06)
        for y in (-2.9, 0, 2.9): m.box(IRONM, s * 4.4, y, 1.6, .06, .06, 1)
    m.box(IRONM, 0, 2.9, 2.6, 9, .06, .06)
    for i in range(8): m.box(PLATE, 0, -5.6 + i * .35, 0, 2.4, .35, (i + 1) * .2)
    m.box(HULLM, 0, -3.02, .2, 9, .06, 1.2); m.box(HULLM, 0, 2.9, 1.6, 9, .2, 1.2)
    sigil(m, 3.2, -3.1, .85, .5)


@model()
def balcony(m):
    """A raised gallery for the overseers. Its floor is 6 m up."""
    m.box(HULLM, 0, 0, 5.6, 10, 4, .4, .05); m.box(GOLD, 0, -2.02, 5.7, 10, .06, .15)
    m.box(CONC, 0, 3, 0, 12, 3, 11)
    for s in (-1, 1): m.beam(IRONM, (s * 4, 1.5, 2), (s * 4, -1.5, 5.6), .4); m.box(IRONM, s * 4.9, 0, 7, .06, 4, .06)
    m.box(GOLD, 0, -1.95, 7, 10, .08, .08)
    for i in range(11): m.box(IRONM, -5 + i, -1.95, 6, .04, .04, 1)
    m.box(CONC, 0, 3, 11, 12, 3, 4); sigil(m, 0, 1.4, 12.2, 1.6)
    m.box(COLD, 0, 1.45, 10.2, 8, .1, .15)


@model()
def feastTable(m):
    table(m, 0, 0, 3.2, 1, .78, mat=PLANK)
    for s in (-1, 1):
        m.box(PLANK, 0, s * .85, .42, 3.2, .35, .06)
        for x in (-1.3, 1.3): m.box(TIMBER, x, s * .85, 0, .08, .3, .42)
    for i in range(5):
        bowl(m, -1.2 + i * .6, (i % 2 - .5) * .5, .78, plain('#8a6a50')); tankard(m, -1 + i * .6, -(i % 2 - .5) * .5, .78, BRONZE)
    jug(m, .1, 0, .78); m.ball(glow('#ffb050'), -.3, 0, .9, .08, sub=1)


@model()
def tavern(m):
    """The front of the Soggy Drop."""
    m.box(CAVER, 0, 2, -.5, 10, 4, 6, top=(.9, .9))
    m.box(glow('#c8702a'), 0, -.02, 0, 2.4, .1, 2.6)
    for s in (-1, 1): m.box(glow('#b0602a'), s * 3, -.02, 1.2, 1.6, .1, 1.1); m.box(TIMBER, s * 4.5, -3, 0, .2, .2, 3)
    m.sheet(M('banner', '#8a3a1a'), lambda u, v: ((u - .5) * 9.4, -3.3 + v * 3.4, 3 + v * 1.0 - .15 * math.sin(u * 9)), 12, 3, two=False)
    m.box(PLANK, 0, -3.1, 3.2, 3, .1, .8); m.ball(glow('#60a0e0'), 0, -3.2, 3.6, .25, (1, .3, 1.3), 1)
    barrel(m, -3.5, -1); barrel(m, -2.8, -.8); barrel(m, 3.6, -1.2)


@model()
def gravLift(m):
    m.cyl(HULLM, 0, 0, 0, 6, .3, n=24); m.torus(glow('#60c0ff'), 0, 0, .32, 5, .08, 32, 4); m.torus(glow('#60c0ff'), 0, 0, .32, 3, .06, 24, 4)
    for i in range(4):
        a = i * 1.5708 + .78; c, s = math.cos(a) * 6.3, math.sin(a) * 6.3
        m.box(PAINT, c, s, 0, .8, .8, 30, rz=math.degrees(a)); m.box(glow('#60c0ff'), c * .93, s * .93, 1, .15, .15, 28)
    for z in (8, 18, 28): m.torus(HULLM, 0, 0, z, 6.3, .4, 24, 5)


@model()
def tram(m):
    """A car of the HorizonTram."""
    body = M('rust', '#c8b8a0')
    m.loft(body, [(-7, 1.3, 1.2, 2, 4), (-6.4, 1.6, 1.5, 2, 6), (6.4, 1.6, 1.5, 2, 6), (7, 1.3, 1.2, 2, 4)], 16)
    for i in range(6):
        for s in (-1, 1): m.box(glow('#c8b080'), s * 1.6, -5 + i * 2, 2.2, .05, 1.4, .8)
    m.box(plain('#8a2a1a'), 0, 0, 1.3, 3.25, 13, .3); m.box(DARK, 0, 0, .2, 2.4, 12, .5); m.box(DARK, 0, 0, 3.5, 1, 2, 1.5)
    m.box(HULLM, 0, 0, 5, .8, 40, .8)


@model()
def cargo(m):
    """Stacked ore containers."""
    for x, y, z, c in ((0, 0, 0, '#a05a3a'), (0, 2.6, 0, '#6a7a80'), (.2, 1.2, 2.4, '#8a7a50')):
        m.box(M('iron', c), x, y, z, 5, 2.4, 2.4, .05)
        for s in (-1, 1): m.box(DARK, x + s * 2.5, y, z, .12, 2.5, 2.4)
        m.box(plain('#d8c040'), x, y - 1.22, z + 1, 1.2, .03, .3)


@model()
def drums(m):
    for i, (x, y) in enumerate(((0, 0), (.7, .2), (.3, .75))):
        m.cyl(M('rust', ['#c08060', '#8090a0', '#c0a060'][i]), x, y, 0, .32, .95, n=12)
        for z in (.3, .65): m.torus(DARK, x, y, z, .325, .02, 12, 3)


@model()
def workLight(m):
    for i in range(3): a = i * 2.09; m.rod(IRONM, (math.cos(a) * .6, math.sin(a) * .6, 0), (0, 0, 1.2), .03, n=4)
    m.rod(IRONM, (0, 0, 1), (0, 0, 3.6), .04, n=5); m.box(DARK, 0, 0, 3.5, .8, .3, .5, .03); m.box(glow('#ffe0a0'), 0, -.16, 3.55, .7, .03, .4)


@model()
def loom(m):
    """A silk loom of the Webbery."""
    for s in (-1, 1):
        m.box(HULLM, s * 2.2, 0, 0, .3, 2, 3.4, .03); m.box(PAINT, s * 2.2, 0, 3.4, .4, 2.2, .3)
    for y, z, r in ((-.6, .8, .3), (.5, 2.8, .35), (.6, 1.2, .2)): m.rod(cloth('#e8e4dc'), (-2.05, y, z), (2.05, y, z), r, n=12)
    for i in range(24):
        x = -1.9 + i * .165; m.rod(plain('#d8d4cc'), (x, -.6, 1.1), (x, .5, 2.5), .012, n=3, cap=False)
    m.box(STEEL, 0, 0, 1.7, 4.1, .08, .12); m.box(glow('#40c080'), 2.36, -.5, 1.5, .03, .3, .1)


@model()
def gantry(m):
    """A raised catwalk."""
    m.box(PLATE, 0, 0, 4, 12, 2.4, .15)
    for x in (-5.8, 0, 5.8):
        for s in (-1, 1): m.box(HULLM, x, s * 1.1, 0, .25, .25, 4)
    for s in (-1, 1):
        m.rod(PAINT, (-6, s * 1.15, 5.1), (6, s * 1.15, 5.1), .04, n=4); m.rod(PAINT, (-6, s * 1.15, 4.6), (6, s * 1.15, 4.6), .03, n=4)
        for i in range(7): m.rod(PAINT, (-6 + i * 2, s * 1.15, 4.1), (-6 + i * 2, s * 1.15, 5.1), .03, n=4)


@model()
def silk(m):
    """Bolts and cocoons of raw silk."""
    r = random.Random(2)
    m.box(PLANK, 0, 0, 0, 2.4, 1.4, .15)
    for i in range(7): m.ball(cloth('#e4e0d4'), r.uniform(-.8, .8), r.uniform(-.4, .4), .45 + (i > 4) * .5, .4, (1.5, .8, .8), 2, jit=.1, seed=i, rz=r.uniform(0, 180))


@model(0, False)
def worm(m):
    """A spindle worm slung beneath a girder."""
    m.beam(HULLM, (-6, 0, 7), (6, 0, 7), .5, .6)
    pts = curve([(-4, 0, 6.6), (-2, .3, 5.6), (0, -.2, 5.9), (2, .2, 5.4), (4, 0, 6.5)], 6)
    m.tube(gloss('#c8c0a8'), pts, [.12 + .22 * math.sin(i / (len(pts) - 1) * 3.14) * (1 + .15 * math.sin(i * 2)) for i in range(len(pts))], 8)
    for i in range(8): m.rod(plain('#e8e8e8'), (-3 + i * .85, 0, 5.6), (-3 + i * .85 + .5, .3, 2.5 + (i % 3)), .01, n=3, cap=False)


@model()
def duct(m):
    m.box(HULLM, 0, .5, 0, 3, 1.5, 3); m.box(BLACK, 0, -.27, .4, 1.6, .05, 1.4)
    for i in range(4): m.box(STEEL, 0, -.32, .5 + i * .35, 1.6, .04, .06, ry=(i - 1.5) * 8)
    m.tube(HULLM, [(0, .5, 3), (0, .5, 12)], .8, 10)


@model()
def tumbler(m):
    """The six-wheeled tumbler of the Sons of Ares."""
    body = M('rust', '#b8a080')
    m.loft(body, [(-3, 1.0, .35, 1.2, 4), (-2.4, 1.3, .55, 1.35, 5), (2.6, 1.3, .6, 1.4, 5), (3, 1.2, .5, 1.4, 5)], 16)
    m.loft(M('metal', '#a09080'), [(-1.8, 1.1, .1, 1.9, 4), (-1.1, 1.05, .55, 2.0, 4), (.8, 1.05, .55, 2.0, 4), (1.1, 1.1, .1, 1.9, 4)], 12)
    m.box(PANE, 0, -1.5, 1.95, 1.8, .08, .55, rx=-50)
    for s in (-1, 1):
        m.box(PANE, s * 1.06, -.2, 2.05, .04, 1.4, .35)
        for y in (-2, 0, 2):
            m.cyl(plain('#141414'), s * 1.15, y, .65, .65, .5, n=16, ry=s * 90, b=.1); m.cyl(STEEL, s * 1.64, y, .65, .3, .04, n=10, ry=s * 90)
        m.cyl(glow('#fff0c0'), s * .8, -3.0, 1.3, .18, .06, n=10, rx=90); m.box(glow('#ff2010'), s * .9, 3.02, 1.5, .3, .04, .12)
        m.tube(DARK, [(s * .9, -.9, 2.5), (s * .9, -.8, 2.8), (s * .9, .7, 2.8), (s * .9, .8, 2.5)], .05, 5)
    m.box(glow('#ffb040'), 0, -.8, 2.8, 1.4, .1, .12); m.box(DARK, 0, -3.15, .9, 2.4, .2, .3)
    crate(m, -.4, 2, 1.95, .7); crate(m, .5, 2.2, 1.95, .6, 20)


@model()
def graveMound(m):
    m.ball(M('dirt', '#a08070'), 0, 0, 0, 1, (.7, 1.3, .35), 3, jit=.2, seed=2, flat=-.05)
    m.ball(plain('#0c0806'), 0, -.2, .28, .4, (1, 1.4, .2), 2, jit=.3)


@model(.5, False)
def dome(m):
    """The glass dome over the hidden garden."""
    R = 60
    for i in range(16):
        a = i * math.pi / 8
        m.tube(M('steel', '#8a9098'), [(math.cos(a) * R * math.cos(e), math.sin(a) * R * math.cos(e), R * .7 * math.sin(e)) for e in [k / 12 * 1.5 for k in range(13)]], .35, 5, cap=False)
    for k in (1, 4, 7, 10):
        e = k / 12 * 1.5; m.torus(M('steel', '#8a9098'), 0, 0, R * .7 * math.sin(e), R * math.cos(e), .3, 48, 4)
    m.lathe(CONC, [(R + 1, -3), (R + 1, 3), (R - 1, 3), (R - 1, -3)], n=48)


@model()
def pitviper(m):
    pts = [(math.sin(i * .7) * .25, i * .15 - .8, .06) for i in range(12)]
    m.tube(gloss('#0e0c10'), pts, taper(12, .06, .01), 6); m.ball(gloss('#0e0c10'), pts[0][0], -.88, .07, .08, (1, 1.4, .7), 1)
    for s in (-1, 1): m.ball(glow('#ff8020'), pts[0][0] + s * .05, -.93, .1, .015, sub=1)
