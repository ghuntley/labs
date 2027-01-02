# Hero models built in Blender.
# blender -b --python models.py -- <out.bin> [names to rebuild...]
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *
import bmesh
from mathutils import Vector, noise

REG = {}
def model(ao=1.0, sharp=40):
    def d(fn): REG[fn.__name__] = (fn, ao, sharp); return fn
    return d

GOLD = M('#e8b54a', .28, 1, METAL); BRASS = M('#b8924a', .35, 1, METAL); STEEL = M('#8a8d90', .4, 1, METAL)
IRON = M('#3a3b3d', .55, .8, METAL); BLACK = M('#1c1c1e', .45, 0, PAINT); RUBBER = M('#1a1a1a', .85)
OAK = M('#7a5232', .55, 0, WOOD); DARKW = M('#4a2f1e', .45, 0, WOOD); PINE = M('#a5825a', .75, 0, WOOD)
OLIVE = M('#4d5234', .6, .1, PAINT); KHAKI = M('#8c7c58', .9, 0, CLOTH); CANVAS = M('#6e6a4c', .95, 0, CLOTH)
GLASSM = M('#1d2a30', .08, .3, GLASS); CHROME = M('#c8ccd0', .18, 1, METAL); WHITE = M('#d8d4c8', .5, 0, PAINT)
LAMP = M('#ffe2a8', .3, 0, GLOW); RED = M('#8e1f1a', .5, 0, PAINT); GREY = M('#6d747a', .55, .2, PAINT)
CONC = M('#8b877e', .9, 0, STONE); CREAM = M('#d9cfb4', .5)

def wheel(m, x, y, z, r, w, hub=OLIVE, n=18):
    s = 1 if x >= 0 else -1
    with m.at(x, y, z, rz=-90 * s):
        m.lathe(RUBBER, [(r * .6, -w / 2), (r * .9, -w / 2), (r, -w * .3), (r, w * .3), (r * .9, w / 2), (r * .6, w / 2)], n=n)
        m.lathe(hub, [(r * .62, w * .45), (r * .55, w * .4), (r * .4, w * .15), (r * .2, w * .2), (r * .15, w * .45), (0, w * .5)], n=n)
        m.lathe(IRON, [(0, -w * .3), (r * .62, -w * .3)], n=n)

def fender(m, mat, x, y, z, r, w, a0=-10, a1=190):
    def f(u, v):
        a = math.radians(a0 + (a1 - a0) * u)
        rr = r - 0.06 * (abs(v - .5) * 2) ** 3
        return (x + (v - .5) * w, y + rr * math.sin(a), z + rr * math.cos(a))
    m.grid(mat, f, 12, 4, flip=True)

# ---------------------------------------------------------------- treasure
def bar(m, x=0, y=0, z=0, ry=0, s=1.0, mat=GOLD):
    with m.at(x, y, z, ry=ry, s=s):
        m.box(mat, .12, .06, .28, 0, .03, 0, b=.008, taper=(.8, .9))
        m.box(mat.tint(.8), .06, .004, .12, 0, .06, 0)

@model(.15)
def goldbar(m): bar(m)

@model(.4)
def goldstack(m):
    rnd = random.Random(3)
    for k in range(8):
        for i in range(5):
            for j in range(2):
                g = GOLD.tint(rnd.uniform(.85, 1.05))
                if k % 2: m.box(g, .27, .058, .115, (i - 2) * .125 * 0 + (j - .5) * .3, .03 + k * .06, (i - 2) * .125, b=.008, taper=(.9, .8))
                else: m.box(g, .115, .058, .27, (i - 2) * .125, .03 + k * .06, (j - .5) * .3, b=.008, taper=(.8, .9))

@model(.5)
def goldpile(m):
    rnd = random.Random(7)
    m.ball(GOLD.tint(.6), .9, 0, -.15, 0, s=(1.2, .55, 1), n=10, m=6, jit=.2)
    for i in range(90):
        a = rnd.uniform(0, 6.28); r = math.sqrt(rnd.random()) * 1.15
        y = max(0, .38 * (1 - (r / 1.15) ** 2)) + rnd.uniform(0, .05)
        with m.at(math.cos(a) * r * 1.2, y, math.sin(a) * r, rx=rnd.uniform(-25, 25), ry=rnd.uniform(0, 360), rz=rnd.uniform(-20, 20)):
            m.box(GOLD.tint(rnd.uniform(.8, 1.08)), .12, .06, .28, 0, .03, 0, b=.008, taper=(.8, .9))

@model(.3)
def buddha(m):
    g = GOLD; d = GOLD.tint(.8)
    m.lathe(d, [(0, 0), (.42, 0), (.45, .05), (.4, .1), (.44, .16), (.36, .2), (0, .2)], n=24)
    for i in range(16):
        a = i / 16 * 6.283
        m.ball(g, .07, .42 * math.cos(a), .13, .42 * math.sin(a), s=(1, 1.3, .5), n=8, m=5, ry=-math.degrees(a) + 90)
    m.ball(g, .3, 0, .3, .02, s=(1.25, .42, .85), n=20, m=10)
    m.mirror(lambda: m.ball(g, .13, .24, .3, .1, s=(1.1, .8, 1), n=12, m=8))
    m.lathe(g, [(0, .3), (.2, .32), (.19, .45), (.2, .6), (.22, .7), (.17, .78), (.07, .82), (0, .83)], s=(1.05, 1, .7), n=20)
    m.mirror(lambda: (m.tube(g, [(.2, .72, 0), (.25, .6, .02), (.26, .46, .08), (.12, .4, .2)], [.075, .065, .06, .05], n=10)))
    m.ball(g, .08, 0, .41, .21, s=(1.4, .6, 1), n=12, m=6)
    m.cyl(g, .06, .1, 0, .85, 0)
    m.ball(g, .12, 0, .97, .01, s=(.9, 1.1, 1), n=18, m=12)
    m.mirror(lambda: m.ball(g, .03, .11, .95, 0, s=(.6, 2.2, 1), n=8, m=6))
    m.lathe(d, [(0, 1.06), (.1, 1.06), (.08, 1.12), (.05, 1.15), (.04, 1.2), (.015, 1.27), (0, 1.33)], z=.005, n=16)
    m.tube(d, [(-.18, .74, .1), (0, .62, .15), (.17, .45, .1)], .02, n=6)

@model(.3)
def goldcrate(m):
    for i in range(4):
        y = .06 + i * .1
        m.mirror(lambda: m.box(PINE.tint(.9 + .05 * (i % 3)), .03, .095, .6, .22, y, 0, b=.005))
        for s in (-1, 1): m.box(PINE.tint(.85 + .06 * (i % 2)), .47, .095, .03, 0, y, s * .3, b=.005)
    m.box(PINE, .44, .03, .6, 0, .015, 0)
    for s in (-1, 1):
        for t in (-1, 1): m.box(DARKW, .04, .42, .04, s * .235, .21, t * .3)
        m.torus(KHAKI, .06, .012, 0, .28, s * .32, rx=90, n=10, m=5)
    for i in range(3):
        for j in range(2): bar(m, (i - 1) * .13, .3, (j - .5) * .29)

@model(.3)
def trunk(m):
    body = M('#3f4a3a', .6, .1, PAINT)
    m.box(body, .9, .42, .5, 0, .21, 0, b=.02)
    m.box(body.tint(1.1), .92, .14, .52, 0, .49, 0, b=.03, seg=2)
    for x in (-.3, .3): m.box(M('#5a3a22', .6), .06, .57, .53, x, .285, 0)
    for sx in (-1, 1):
        for sz in (-1, 1):
            for y in (.04, .52): m.box(BRASS, .09, .09, .09, sx * .42, y, sz * .22, b=.01)
        m.box(M('#3a2616', .6), .03, .04, .16, sx * .47, .32, 0)
    m.box(BRASS, .08, .1, .02, 0, .42, .265, b=.005)

@model(.4)
def safe(m):
    s = M('#2f3a36', .45, .5, PAINT)
    m.box(s, .7, .8, .65, 0, .48, 0, b=.03, seg=2)
    m.box(s.tint(1.15), .56, .64, .04, 0, .48, .33, b=.01)
    m.cyl(BRASS, .07, .03, .05, .55, .36, axis='z', n=20); m.cyl(BLACK, .05, .04, .05, .55, .37, axis='z', n=20)
    m.cyl(BRASS, .02, .06, .05, .38, .38, axis='z'); m.box(BRASS, .16, .025, .025, .1, .38, .41)
    for y in (.3, .66): m.cyl(IRON, .025, .12, -.29, y, .35)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box(IRON, .1, .08, .1, sx * .27, .04, sz * .24)

# ---------------------------------------------------------------- machines
@model(.08, 50)
def enigma(m):
    w = M('#6b4428', .5, 0, WOOD)
    m.box(w, .34, .13, .28, 0, .065, 0, b=.006)
    m.box(w, .34, .02, .28, 0, .26, -.2, rx=-72, b=.005)
    m.box(BLACK, .31, .01, .25, 0, .132, 0)
    rows = [(9, -.01), (8, .025), (9, .06)]
    for n, z in rows:
        for i in range(n):
            x = (i - (n - 1) / 2) * .028
            m.cyl(STEEL, .003, .02, x, .145, z + .05, n=6); m.cyl(CHROME, .011, .006, x, .157, z + .05, n=10); m.cyl(CREAM, .008, .007, x, .1575, z + .05, n=8)
            m.cyl(M('#5a4a30', .3, 0, GLASS) if (i + n) % 7 else LAMP, .008, .004, x, .138, z - .045, n=8)
    for i in range(3):
        x = (i - 1) * .03
        m.cyl(CREAM, .035, .012, x, .13, -.09, axis='x', n=16); m.cyl(STEEL, .042, .004, x + .009, .13, -.09, axis='x', n=16)
        m.box(M('#c9b98a', .4), .012, .004, .012, x, .139, -.045)
    m.box(BLACK, .3, .08, .01, 0, .06, .142)
    for i in range(13):
        for j in range(2): m.cyl(BRASS, .005, .008, (i - 6) * .021, .045 + j * .03, .148, axis='z', n=6)
    for a, b in ((-4, 2), (-1, 5), (1, -5)):
        m.tube(BLACK, [(a * .021, .045, .15), (a * .02, .02, .2), ((a + b) * .01, .008, .24), (b * .02, .03, .2), (b * .021, .075, .15)], .004, n=5)

@model(.1)
def typewriter(m):
    k = M('#23262a', .35, .2, PAINT)
    m.prism(k, [(-.15, 0), (.17, 0), (.17, .05), (.02, .12), (-.15, .13)], .32, plane='zy', b=.01)
    m.cyl(RUBBER, .025, .4, 0, .16, -.09, axis='x'); m.mirror(lambda: m.cyl(BLACK, .03, .03, .21, .16, -.09, axis='x'))
    m.box(CREAM, .21, .16, .003, 0, .24, -.12, rx=-15)
    for r in range(4):
        for i in range(10): m.cyl(CREAM, .009, .008, (i - 4.5) * .026 + r * .004, .075 + r * .016, .14 - r * .03, n=8)
    m.box(BLACK, .14, .01, .015, 0, .06, .175)

@model(.1)
def cards(m):
    for i in range(3):
        m.box(M('#d8c49a', .8), .19, .1, .085, (i - 1) * .2, .05, 0, ry=i * 7 - 7)
        m.box(M('#a33', .7), .03, .104, .088, (i - 1) * .2, .05, 0, ry=i * 7 - 7)

@model(.6)
def tabulator(m):
    g = M('#5d625c', .45, .3, PAINT)
    m.box(g, 1.5, .75, .7, 0, .5, 0, b=.03)
    for sx in (-1, 1): m.box(IRON, .08, .14, .6, sx * .65, .07, 0)
    m.box(g.tint(1.1), .7, .45, .55, -.35, 1.1, -.05, b=.03)
    m.box(BLACK, .6, .2, .02, -.35, 1.15, .23)
    for i in range(8): m.box(CREAM, .05, .08, .01, -.6 + i * .07, 1.15, .242)
    m.box(STEEL, .5, .25, .4, .4, 1.0, 0, b=.01); m.box(M('#d8c49a', .8), .4, .12, .2, .4, 1.16, 0)
    m.box(BLACK, .6, .4, .02, .35, .5, .355)
    for i in range(6):
        for j in range(4): m.cyl(BRASS, .012, .02, .12 + i * .09, .38 + j * .08, .37, axis='z', n=6)
    for i in range(5): m.tube(RED if i % 2 else BLACK, [(.12 + i * .09, .62, .38), (.15 + i * .08, .45, .45), (.3 + i * .06, .38, .38)], .008, n=4)

@model(.8)
def computer(m):
    """Waterhouse's digital computer: racks of glowing valves."""
    f = M('#3d4448', .5, .4, PAINT); v = M('#ff9a40', .3, 0, GLOW)
    for r in range(3):
        x = (r - 1) * .85
        m.box(f, .8, 2.0, .5, x, 1.0, -.1, b=.02)
        m.box(BLACK, .7, 1.7, .02, x, 1.05, .155)
        for j in range(7):
            y = .35 + j * .23
            m.box(STEEL.tint(.7), .68, .03, .12, x, y, .2)
            for i in range(8):
                m.cyl(v if (i * 7 + j * 3 + r) % 5 else M('#6a5040', .2, 0, GLASS), .022, .09, x - .28 + i * .08, y + .06, .21, n=6)
                m.cyl(IRON, .025, .02, x - .28 + i * .08, y + .02, .21, n=6)
    m.box(f, 1.2, .8, .6, 0, .4, .7, b=.02)
    m.prism(f.tint(1.2), [(.4, .8), (1.0, .8), (1.0, .85), (.4, 1.1)], 1.2, plane='zy')
    for i in range(16):
        for j in range(3): m.box(CHROME, .015, .05, .015, -.5 + i * .066, .93 + j * .06, .85 - j * .14, rx=20)
    for i in range(3): m.cyl(STEEL, .12, 2.4, 0, 2.15 + (i % 2) * .05, -.25 + i * .0 - .1 * i + .1, axis='x', n=12)

@model(.6)
def bombe(m):
    f = M('#2b2b2d', .5, .3, PAINT)
    m.box(f, 2.1, 1.9, .6, 0, 1.0, 0, b=.02)
    cols = [M(c, .4, .2, PAINT) for c in ('#8a2a22', '#b89a3a', '#3a5a3a', '#7a6a50')]
    for bank in range(3):
        for row in range(3):
            for i in range(12):
                x = -.92 + i * .167; y = 1.72 - bank * .56 - row * .17
                m.cyl(cols[(row + bank) % 4], .072, .08, x, y, .34, axis='z', n=12)
                m.cyl(CREAM, .05, .085, x, y, .34, axis='z', n=10); m.box(BLACK, .09, .015, .02, x, y, .39, rz=(i * 37 + row * 50) % 180)

@model(.6)
def servers(m):
    f = M('#22262b', .4, .5, PAINT); rnd = random.Random(1)
    m.box(f, .7, 2.1, 1.0, 0, 1.05, 0, b=.015)
    m.box(BLACK, .6, 1.9, .02, 0, 1.05, .5)
    for j in range(14):
        y = .2 + j * .13
        m.box(M('#4a5058', .4, .6, METAL) if j % 4 else M('#8c9096', .4, .6, METAL), .56, .11, .03, 0, y, .51)
        for i in range(rnd.randint(2, 6)):
            m.box(M(rnd.choice(['#40ff80', '#40ff80', '#40c0ff', '#ffb030']), .3, 0, GLOW), .02, .015, .01, -.24 + i * .04, y, .528)
        m.box(BLACK, .2, .06, .01, .14, y, .527)

@model(.1)
def crt(m):
    b = M('#cfc6ae', .5)
    m.box(b, .45, .12, .42, 0, .06, 0, b=.01); m.box(BLACK, .14, .015, .01, .1, .07, .212)
    m.box(b, .38, .34, .3, 0, .32, .02, b=.02); m.box(b, .28, .26, .2, 0, .31, -.2, b=.03)
    m.box(M('#1d3f8a', .2, 0, GLOW), .31, .25, .01, 0, .33, .172)
    for i in range(6): m.box(M('#b8d0ff', .2, 0, GLOW), .1 + (i * 37 % 12) / 100, .012, .012, -.06, .42 - i * .03, .174)
    m.box(b, .44, .03, .16, 0, .015, .36, b=.008)

@model(.1)
def morsekey(m):
    m.box(DARKW, .12, .025, .18, 0, .012, 0, b=.005); m.box(BRASS, .02, .015, .15, 0, .05, 0)
    m.cyl(BLACK, .02, .015, 0, .07, .07); m.cyl(BRASS, .015, .03, 0, .04, -.03)

@model(.3)
def turntable(m):
    m.box(M('#3a4044', .5, .4, PAINT), .8, .9, .6, 0, .45, 0, b=.02)
    m.cyl(STEEL, .24, .03, 0, .92, 0, n=28); m.cyl(M('#111', .25), .22, .035, 0, .925, 0, n=28); m.cyl(CREAM, .06, .04, 0, .927, 0)
    m.rod(CHROME, (.3, .97, -.2), (.15, .96, .1), .01); m.cyl(CHROME, .03, .08, .3, .94, -.2)
    for i in range(3): m.cyl(CREAM, .06, .02, -.22 + i * .22, .65, .305, axis='z')

@model(.1)
def abacus(m):
    m.box(DARKW, .4, .03, .02, 0, .015, .1); m.box(DARKW, .4, .03, .02, 0, .015, -.1); m.box(DARKW, .4, .03, .012, 0, .015, -.04)
    m.mirror(lambda: m.box(DARKW, .02, .03, .22, .2, .015, 0))
    rnd = random.Random(2)
    for i in range(11):
        x = -.17 + i * .034; m.rod(BRASS, (x, .015, -.1), (x, .015, .1), .002, n=3)
        k = rnd.randint(0, 4)
        for j in range(5): m.ball(M('#2a1a12', .4), .013, x, .015, .08 - j * .018 - (.03 if j >= 5 - k else 0), s=(1, .8, .65), n=6, m=4)
        for j in range(2): m.ball(M('#2a1a12', .4), .013, x, .015, -.085 + j * .02, s=(1, .8, .65), n=6, m=4)

@model(.1)
def papers(m):
    rnd = random.Random(5)
    m.box(M('#b89a62', .8), .26, .02, .34, 0, .01, 0, ry=8)
    for i in range(5): m.box(CREAM.tint(rnd.uniform(.9, 1.05)), .21, .004, .29, rnd.uniform(-.03, .03), .022 + i * .004, rnd.uniform(-.03, .03), ry=rnd.uniform(-15, 15))
    for i in range(8): m.box(M('#444', .8), .14 - (i % 3) * .03, .002, .008, 0, .042, -.1 + i * .025)
    m.cyl(RED, .025, .003, .06, .043, .1)

@model(.05)
def note(m):
    """Collectible dossier note."""
    m.box(M('#e6d7b0', .7), .24, .012, .32, 0, .006, 0)
    m.box(M('#e6d7b0', .7), .24, .012, .16, 0, .05, -.22, rx=25)
    for i in range(6): m.box(M('#3a3028', .8), .16, .004, .012, 0, .014, -.1 + i * .035)
    m.cyl(M('#a02018', .4), .035, .012, .05, .016, .11)

@model(.1)
def deck(m):
    m.box(WHITE, .065, .02, .09, 0, .01, 0); m.box(M('#8a2020', .5), .058, .002, .082, 0, .021, 0)
    for i in range(5):
        with m.at(.12 + i * .03, .002 + i * .001, 0, ry=-30 + i * 15):
            m.box(WHITE, .065, .001, .09); m.box(RED if i % 2 else BLACK, .02, .002, .02, ry=45)

@model(1.0)
def organ(m):
    m.box(DARKW, 4.2, 2.2, 1.0, 0, 1.1, 0, b=.04)
    for i in range(5): m.box(OAK, .6, 1.5, .05, (i - 2) * .8, 1.1, .51, b=.02)
    m.box(OAK, 4.4, .15, 1.15, 0, 2.25, 0, b=.03)
    pipe = M('#c9c2a8', .3, 1, METAL)
    for i in range(21):
        x = (i - 10) * .2; h = 1.2 + 2.2 * abs(math.cos((i - 10) / 10 * 3.1)) * (1 - abs(i - 10) / 16)
        r = .05 + h * .018
        m.cyl(pipe, .02, .4, x, 2.52, .2, r2=r, n=10); m.cyl(pipe, r, h, x, 2.72 + h / 2, .2, n=10)
        m.box(BLACK, r * 1.1, .08, .02, x, 2.85, .2 + r)
    m.box(DARKW, 1.6, 1.0, .6, 0, .5, 1.1, b=.03)
    for k in range(3): m.box(WHITE, 1.1, .03, .16, 0, .78 + k * .08, 1.45 - k * .14)
    m.mirror(lambda: [m.cyl(CREAM, .02, .06, .68 + (j % 2) * .07, .85 + (j // 2) * .07, 1.42, axis='z', n=8) for j in range(8)])
    m.box(DARKW, 1.3, .06, .35, 0, .6, 2.0, b=.01); m.mirror(lambda: m.box(DARKW, .06, .6, .3, .6, .3, 2.0))

@model(.5)
def antenna(m):
    m.cyl(STEEL, .08, 8, 0, 4, 0, r2=.04, n=8)
    for k in range(3):
        y = 5.5 + k * 1.1; L = 3 - k * .7
        with m.at(0, y, 0, ry=k * 50):
            m.rod(STEEL, (0, 0, -L / 2), (0, 0, L / 2), .025)
            for i in range(6): z = -L / 2 + i * L / 5; w = 1.0 - i * .1; m.rod(STEEL, (-w, 0, z), (w, 0, z), .015, n=4)
    for a in range(3):
        t = a * 2.09; m.rod(IRON, (0, 6, 0), (3 * math.cos(t), 0, 3 * math.sin(t)), .01, n=3)

@model(.6)
def huffduff(m):
    for sx in (-1, 1):
        for sz in (-1, 1): m.rod(DARKW, (sx * 1.2, 0, sz * 1.2), (sx * .5, 5, sz * .5), .07)
    for k in range(4):
        y = 1 + k * 1.1; w = 1.2 - .7 * y / 5
        for s in (-1, 1): m.rod(DARKW, (-w, y, s * w), (w, y, s * w), .04); m.rod(DARKW, (s * w, y, -w), (s * w, y, w), .04)
    m.box(OAK, 1.6, .1, 1.6, 0, 5, 0)
    m.cyl(IRON, .05, 1.5, 0, 5.8, 0)
    with m.at(0, 6.8, 0, ry=30):
        m.torus(BRASS, .8, .03, rx=90, n=24, m=5); m.rod(BRASS, (0, -.8, 0), (0, .8, 0), .02); m.rod(BRASS, (-.8, 0, 0), (.8, 0, 0), .02)

# ---------------------------------------------------------------- vehicles (facing +z)
@model(1.0)
def truck(m):
    """1940s army cargo truck."""
    b = OLIVE
    m.box(IRON, 1.0, .2, 5.8, 0, .75, 0)
    for z in (2.0, -1.2, -2.4): m.mirror(lambda: wheel(m, 1.0, .52, z, .52, .32))
    m.hull(b, [(1.3, .62, 1.0, 1.75), (2.6, .58, 1.0, 1.7), (2.95, .5, 1.05, 1.6)], n=16, sq=5)
    m.box(BLACK, .8, .5, .05, 0, 1.32, 2.96)
    for i in range(7): m.box(b, .03, .5, .06, -.36 + i * .12, 1.32, 2.98)
    m.box(b.tint(.8), 2.3, .2, .2, 0, .8, 3.1, b=.02)
    m.mirror(lambda: (fender(m, b, 1.0, .55, 2.0, .68, .5, 0, 180), m.box(b, .5, .05, .5, .85, 1.2, 2.3), m.cyl(LAMP, .1, .08, .75, 1.5, 2.9, axis='z'), m.box(b, .4, .05, .9, 1.0, .75, .8)))
    m.box(b, 1.9, .9, 1.3, 0, 1.35, .7, b=.05)
    m.box(b, 1.8, .1, 1.2, 0, 2.4, .65, b=.04)
    m.box(GLASSM, 1.6, .55, .04, 0, 2.08, 1.3, rx=-8)
    m.box(b, 1.8, .6, .06, 0, 2.08, .08)
    m.mirror(lambda: (m.box(b, .07, .62, .07, .88, 2.08, 1.3, rx=-8), m.box(GLASSM, .03, .5, 1.0, .9, 2.08, .7)))
    m.box(b.tint(.9), 2.3, .15, 3.2, 0, 1.2, -1.6)
    m.mirror(lambda: m.box(b, .06, .5, 3.2, 1.13, 1.5, -1.6))
    m.box(b, 2.3, .5, .06, 0, 1.5, -3.2)
    sec = lambda z, s=1: [(-1.15 * s, 1.6, z), (-1.15 * s, 2.5, z), (-1.0 * s, 2.8, z), (-.5, 2.92, z), (.5, 2.92, z), (1.0 * s, 2.8, z), (1.15 * s, 2.5, z), (1.15 * s, 1.6, z)]
    m.loft(CANVAS, [sec(-3.2 + i * .4, 1 + .015 * (i % 2)) for i in range(9)])
    m.box(M('#222', .9), 1.6, .9, .02, 0, 2.2, -3.21)
    m.mirror(lambda: ([m.box(b.tint(.8), .04, .5, .06, 1.17, 1.5, -3.0 + i * .7) for i in range(5)], m.box(IRON, .03, .2, .03, 1.05, 2.0, 1.25), m.box(IRON, .03, .22, .14, 1.12, 2.1, 1.25),
                      m.box(IRON, .03, .03, .14, .96, 1.65, .4), m.box(b.tint(.85), .03, .6, .02, .955, 1.4, .25), m.box(b.tint(.85), .03, .6, .02, .955, 1.4, 1.2),
                      [m.box(BLACK, .03, .3, .04, .6, 1.4, 1.6 + i * .12) for i in range(6)], m.box(RUBBER, .4, .4, .03, 1.0, .6, -3.05)))
    m.cyl(IRON, .2, .5, .75, .8, -.2, axis='z', n=10); m.box(b.tint(.8), 1.7, .04, .2, 0, 2.36, 1.33, rx=15); m.rod(IRON, (.7, 2.4, .3), (.75, 2.88, .1), .012, n=4)

@model(.8)
def jeep(m):
    b = OLIVE
    for z in (1.05, -1.0): m.mirror(lambda: wheel(m, .68, .38, z, .38, .22))
    m.box(b, 1.3, .4, 1.9, 0, .75, -.55, b=.03)
    m.box(b, 1.0, .42, 1.2, 0, .95, 1.0, b=.04)
    m.mirror(lambda: m.box(b, .3, .04, 1.1, .65, .9, 1.05))
    m.box(b.tint(.9), 1.0, .45, .05, 0, .93, 1.62)
    for i in range(7): m.box(BLACK, .05, .3, .06, -.27 + i * .09, .9, 1.63)
    m.mirror(lambda: m.cyl(LAMP, .08, .06, .4, 1.05, 1.64, axis='z'))
    m.box(b.tint(.8), 1.5, .12, .1, 0, .62, 1.75)
    m.box(b, 1.4, .05, .05, 0, 1.65, .42); m.mirror(lambda: m.box(b, .05, .5, .05, .68, 1.4, .42))
    m.box(GLASSM, 1.3, .42, .02, 0, 1.42, .42)
    m.mirror(lambda: (m.box(CANVAS, .5, .12, .5, .35, 1.0, -.2, b=.03), m.box(CANVAS, .5, .45, .1, .35, 1.25, -.48, b=.03, rx=-10)))
    m.box(CANVAS, 1.1, .12, .4, 0, 1.0, -1.1, b=.03)
    m.torus(STEEL, .17, .015, .35, 1.25, .2, rx=60, n=14, m=4)
    with m.at(-.35, .95, -1.65, ry=90): wheel(m, .01, 0, 0, .36, .2)
    m.box(b.tint(.85), .3, .4, .16, .4, .95, -1.6, b=.02)
    m.mark('seat', .35, .6, -.2)
    m.mirror(lambda: (m.box(b.tint(.8), .03, .05, 1.0, .51, 1.0, 1.0), m.box(IRON, .04, .08, .05, .52, .85, .6), m.box(IRON, .04, .08, .05, .52, .85, 1.4), m.box(b.tint(.85), .05, .06, 1.8, .66, .93, -.55)))
    m.rod(DARKW, (-.68, .8, -1.3), (-.68, .8, -.1), .02); m.box(IRON, .03, .16, .22, -.69, .8, -1.35); m.rod(IRON, (-.6, .95, -1.4), (-.62, 1.68, -1.6), .01, n=4)
    m.box(b.tint(.85), .9, .03, .06, 0, 1.165, .7)

def carbody(m, paint, L, W, H, classic):
    r = .36 if classic else .32
    zf, zr = L * .31, -L * .3
    for z in (zf, zr): m.mirror(lambda: wheel(m, W / 2 - .12, r, z, r, .22, CHROME))
    if classic:
        m.hull(paint, [(-L / 2, .5, .45, .7), (-L * .42, .7, .4, 1.0), (-L * .25, .75, .4, 1.1), (0, .72, .4, 1.1), (L * .15, .5, .45, 1.12), (L * .45, .36, .5, 1.05), (L / 2, .25, .55, .95)], n=20, sq=3)
        m.hull(paint, [(-L * .4, .6, .9, 1.0), (-L * .3, .66, .9, 1.5), (-L * .15, .66, .9, 1.68), (L * .05, .64, .9, 1.66), (L * .13, .6, .9, 1.1)], n=20, sq=3.5)
        m.hull(GLASSM, [(-L * .3, .675, 1.15, 1.45), (-L * .15, .675, 1.15, 1.58), (L * .05, .655, 1.15, 1.56), (L * .115, .6, 1.12, 1.2)], n=20, sq=3.5)
        m.mirror(lambda: (m.hull(paint, [(zf - .9, .15, .35, .45, W / 2 - .12), (zf - .3, .2, .4, .85, W / 2 - .12), (zf + .1, .2, .5, .9, W / 2 - .12), (zf + .55, .15, .5, .7, W / 2 - .12)], n=12),
                          m.hull(paint, [(zr - .6, .15, .4, .6, W / 2 - .12), (zr, .2, .4, .92, W / 2 - .12), (zr + .7, .15, .35, .5, W / 2 - .12)], n=12),
                          m.box(BLACK, .3, .05, 1.4, W / 2 - .12, .4, 0), m.ball(CHROME, .12, .5, 1.0, L * .43), m.cyl(LAMP, .1, .02, .5, 1.0, L * .43 + .11, axis='z')))
        m.box(CHROME, .4, .5, .08, 0, .82, L / 2, b=.03)
    else:
        m.hull(paint, [(-L / 2, W * .44, .35, .85), (-L * .46, W / 2, .28, .95), (0, W / 2, .26, .95), (L * .3, W / 2, .26, .88), (L * .47, W * .47, .28, .75), (L / 2, W * .42, .32, .65)], n=20, sq=5)
        m.hull(GLASSM, [(-L * .33, W * .42, .9, .95), (-L * .2, W * .4, .9, H), (L * .05, W * .4, .9, H), (L * .22, W * .43, .88, .93)], n=16, sq=4)
        m.hull(paint, [(-L * .2, W * .36, H - .06, H + .02), (L * .05, W * .36, H - .06, H + .02)], n=12, sq=4)
        m.mirror(lambda: (m.box(paint, .05, .5, .1, W * .4, 1.15, -.3), m.box(LAMP, .35, .1, .05, W * .3, .66, L / 2), m.box(M('#c02010', .3, 0, GLOW), .35, .12, .05, W * .3, .78, -L / 2)))
    for s in (-1, 1): m.box(CHROME if classic else M('#333', .6), W * .95, .14, .15, 0, .42, s * L / 2, b=.04)
    side = .73 if classic else W / 2
    m.mirror(lambda: (m.box(CHROME, .03, .025, .14, side + .005, 1.0 if classic else .82, -.5), m.box(CHROME if classic else paint, .12, .08, .06, side + (.0 if classic else -.02), 1.18 if classic else 1.0, .35 if classic else .75),
                      m.box(BLACK, .02, .5, .015, side + .002, .75 if classic else .6, -.65), m.box(BLACK, .02, .45, .015, side + .002, .75 if classic else .6, .4 if classic else .7)))
    if classic: m.mirror(lambda: (m.box(CHROME, .02, .03, 2.2, .745, .95, -.6), m.box(paint, .05, .3, .1, .665, 1.35, -.75), m.box(M('#c02010', .3, 0, GLOW), .08, .12, .05, .45, .8, -L / 2 + .05)))
    else: m.box(BLACK, .7, .12, .04, 0, .6, L / 2); m.mirror(lambda: m.box(paint, .05, .4, .1, W * .4, 1.15, -.75, rx=30))
    m.box(CREAM, .32, .14, .02, 0, .58 if classic else .6, -L / 2 - .01)

@model(1.0)
def car40(m): carbody(m, M('#1e2226', .3, .3, PAINT), 4.8, 1.8, 1.7, True)
@model(1.0)
def car90(m): carbody(m, M('#7a1e1e', .3, .4, PAINT), 4.5, 1.75, 1.4, False)
@model(1.0)
def humvee(m):
    b = M('#6a6448', .6, .1, PAINT)
    for z in (1.6, -1.6): m.mirror(lambda: wheel(m, .95, .46, z, .46, .34, b))
    m.box(b, 2.1, .5, 4.5, 0, .95, 0, b=.05); m.box(b, 2.0, .7, 2.2, 0, 1.5, -.4, b=.05)
    m.box(GLASSM, 1.8, .45, .04, 0, 1.55, .71); m.mirror(lambda: m.box(GLASSM, .04, .4, 1.8, 1.0, 1.55, -.4))
    for i in range(7): m.box(BLACK, .08, .25, .05, -.45 + i * .15, 1.0, 2.26)
    m.box(IRON, 2.0, .15, .15, 0, .75, 2.25); m.cyl(b.tint(.85), .5, .08, 0, 1.87, -.5, n=14); m.box(b.tint(.9), 1.0, .04, 1.0, 0, 1.21, 1.5)
    m.mirror(lambda: (m.box(b, .06, .45, .1, 1.01, 1.55, -.4), m.box(IRON, .04, .03, .15, 1.02, 1.25, -.75), m.box(IRON, .04, .03, .15, 1.02, 1.25, .1), m.box(BLACK, .03, .9, .02, 1.04, 1.3, -.4),
                      m.cyl(LAMP, .1, .06, .8, 1.0, 2.26, axis='z', n=10), m.box(IRON, .1, .2, .06, 1.08, 1.6, .7), m.box(b.tint(.9), .12, .06, 1.2, 1.05, 1.2, 1.6), m.box(b.tint(.9), .12, .06, 1.2, 1.05, 1.2, -1.6)))
    m.rod(IRON, (-.8, 1.2, -2.0), (-.85, 1.9, -2.2), .015, n=4)

@model(.3)
def bicycle(m):
    f = M('#1f3a2c', .35, .3, PAINT)
    for z in (.55, -.55):
        m.torus(RUBBER, .33, .02, 0, .35, z, rz=90, n=24, m=6); m.torus(CHROME, .31, .01, 0, .35, z, rz=90, n=24, m=4)
        for i in range(8):
            a = i * .785; m.rod(CHROME, (0, .35, z), (0, .35 + .31 * math.sin(a), z + .31 * math.cos(a)), .004, n=3)
    P = dict(bb=(0, .3, -.05), seat=(0, .85, -.22), head=(0, .85, .38), head2=(0, .7, .42), rear=(0, .35, -.55), front=(0, .35, .55))
    for a, b in (('bb', 'seat'), ('seat', 'head'), ('bb', 'head2'), ('bb', 'rear'), ('seat', 'rear'), ('head2', 'front'), ('head', 'head2')): m.rod(f, P[a], P[b], .018)
    m.ball(M('#4a2a18', .5), .1, 0, .93, -.24, s=(.9, .4, 1.4)); m.rod(CHROME, P['seat'], (0, .92, -.24), .012)
    m.rod(CHROME, P['head'], (0, 1.0, .36), .014); m.tube(CHROME, [(-.25, .98, .25), (-.2, 1.0, .36), (.2, 1.0, .36), (.25, .98, .25)], .012)
    m.cyl(CHROME, .09, .01, .05, .3, -.05, axis='x')
    m.mark('seat', 0, .5, -.2)

@model(.6)
def minecart(m):
    r = M('#5a4a40', .7, .5, METAL)
    m.box(r, 1.0, .7, 1.5, 0, .75, 0, taper=(1.25, 1.15), b=.02)
    m.box(r.tint(1.2), 1.3, .06, 1.78, 0, 1.1, 0)
    m.box(IRON, .8, .12, 1.6, 0, .35, 0)
    for z in (-.45, .45): m.mirror(lambda: m.cyl(IRON, .2, .08, .42, .2, z, axis='x'))
    rnd = random.Random(4)
    for i in range(14): m.ball(M('#3c3a38', .9, 0, STONE), .22, rnd.uniform(-.4, .4), 1.12, rnd.uniform(-.6, .6), n=6, m=4, jit=.4, seed=i)

@model(.6)
def cart(m):
    m.box(PINE, 1.3, .08, 2.0, 0, .8, 0)
    m.mirror(lambda: (m.box(PINE.tint(.8), .05, .35, 2.0, .65, 1.0, 0), m.torus(DARKW, .55, .04, .8, .58, 0, rz=90, n=18, m=5),
                      [m.rod(DARKW, (.8, .58, 0), (.8, .58 + .55 * math.sin(a), .55 * math.cos(a)), .02, n=4) for a in [i * .785 for i in range(8)]],
                      m.rod(DARKW, (.5, .8, 1), (.4, .7, 2.6), .04)))
    m.ball(M('#5a4630', 1, 0, STONE), .6, 0, 1.0, 0, s=(1, .5, 1.5), jit=.3)

# ---------------------------------------------------------------- aircraft & ships
def wing(m, mat, root, tip, span, y, sweep=0, dihedral=0, th=.12, x0=0, z0=0):
    def sec(t):
        c = root + (tip - root) * t; x = x0 + span * t; z = z0 - sweep * t; yy = y + dihedral * t
        return [(x, yy + c * th * .5 * math.sin(a) * (1 if math.sin(a) > 0 else .5), z + c * .5 * math.cos(a) - c * .2) for a in [i / 10 * 6.283 for i in range(10)]]
    m.loft(mat, [sec(t) for t in (0, .3, .6, .9, 1.0)])

def prop(m, x, y, z, r):
    m.cyl(STEEL, r * .15, r * .4, x, y, z, r2=.02, axis='z', n=10)
    for i in range(3):
        with m.at(x, y, z, rz=i * 120): m.box(BLACK, r * .12, r, .03, 0, r / 2, 0, ry=20)

@model(3)
def dakota(m):
    b = M('#5b5f48', .55, .2, PAINT)
    m.hull(b, [(-10, .1, .6, 1.0), (-7, .5, .1, 1.1), (-3, 1.1, -.8, 1.3), (3, 1.25, -1.1, 1.4), (6, 1.15, -1.0, 1.3), (7.5, .9, -.8, .7), (9, .5, -.6, .3), (9.6, .1, -.3, 0)], n=20)
    m.hull(GLASSM, [(6.0, 1.0, .5, 1.33), (7.3, .8, .4, .85)], n=12)
    m.mirror(lambda: (wing(m, b, 5, 1.8, 14, -.6, sweep=1.2, dihedral=1.2), wing(m, b, 2.4, 1, 4, .8, sweep=.6, z0=-8.6),
                      m.hull(b.tint(.9), [(-1.5, .2, -.8, -.4, 2.8), (1, .75, -1.1, .4, 2.8), (3.8, .75, -1.0, .5, 2.8), (4.2, .6, -.85, .35, 2.8)], n=14), prop(m, 2.8, -.25, 4.4, 1.7),
                      [m.box(GLASSM, .05, .35, .4, 1.22 - max(0, -i) * .0, .4, -2.5 + i * .9) for i in range(7)]))
    m.prism(b, [(-10, .8), (-7, 1.1), (-9, 3.8), (-10.2, 3.6)], .15, plane='zy', b=.04)
    m.rod(IRON, (0, 1.4, 4.5), (0, 2.0, 4.3), .04); m.rod(IRON, (0, 2.0, 4.3), (0, 3.6, -9), .015, n=3)
    m.box(b.tint(.8), .06, 1.3, .8, 1.0, .3, -4.2, ry=-8); m.cyl(RUBBER, .25, .15, 0, .0, -8.5, axis='x', n=10)
    m.mirror(lambda: (m.cyl(BLACK, .5, .1, 2.8, -.25, 4.22, axis='z', n=12), m.rod(IRON, (2.8, -.9, 2.5), (2.8, -1.0, 1.8), .08), m.cyl(RUBBER, .5, .3, 2.8, -.75, 2.2, axis='x', n=12), m.rod(IRON, (3.4, -.4, 3.2), (3.55, -.5, 2.2), .07)))

@model(2)
def p38(m):
    b = M('#8d9296', .4, .6, METAL)
    m.hull(b, [(-2, .1, -.1, .2), (0, .6, -.5, .6), (2.5, .55, -.45, .45), (4, .1, -.1, .1)], n=14)
    m.ball(GLASSM, .5, 0, .5, .6, s=(.9, .8, 2.2))
    m.mirror(lambda: (m.hull(b, [(-7, .1, -.1, .3, 2.5), (-3, .35, -.3, .4, 2.5), (1, .6, -.6, .6, 2.5), (3, .45, -.45, .45, 2.5)], n=12), prop(m, 2.5, 0, 3.2, 1.6),
                      wing(m, b, 3, 1.2, 8, 0, sweep=.6, dihedral=.5, z0=.5), m.ball(b, .8, 2.5, .6, -6.8, s=(.08, 1.2, 1))))
    m.box(b, 5.4, .1, 1.2, 0, .3, -6.8)

@model(2)
def zero(m):
    b = M('#a8ab98', .5, .3, PAINT)
    m.hull(b, [(-5, .08, 0, .3), (-2, .45, -.4, .5), (1, .65, -.65, .65), (3, .6, -.6, .6)], n=14)
    m.cyl(BLACK, .62, .8, 0, 0, 3.2, axis='z', n=14); prop(m, 0, 0, 3.7, 1.5)
    m.ball(GLASSM, .5, 0, .6, .2, s=(.8, .8, 2.6))
    m.mirror(lambda: (wing(m, b, 2.6, 1.1, 6, -.4, sweep=.4, dihedral=.6, z0=1), wing(m, b, 1.4, .6, 2.3, .2, z0=-4.2), m.cyl(RED, .5, .02, 3.8, .12, .8, rz=6)))
    m.prism(b, [(-5, .2), (-3.6, .4), (-4.6, 1.6), (-5.1, 1.5)], .1, plane='zy')

@model(4, 50)
def uboat(m):
    """Type VII-style U-boat, waterline at y=0."""
    h = M('#5e6468', .6, .3, PAINT); low = M('#3a3432', .7, .2, PAINT)
    st = [(-33, .1, -.6, .2), (-28, 1.2, -2.2, .9), (-18, 2.6, -3.4, 1.5), (-5, 3.1, -3.8, 1.7), (10, 3.0, -3.8, 1.8), (22, 2.0, -3.2, 2.1), (30, .7, -2.0, 2.5), (34, .05, .5, 2.8)]
    m.hull(h, st, n=24, sq=2.3)
    m.hull(low, [(z, w * 1.12, y0 * .8, .3) for z, w, y0, _ in st[2:6]], n=20)
    m.loft(M('#4a4038', .8, 0, WOOD), [[(-w, y - .6, z), (w, y - .6, z), (w * .9, y, z), (-w * .9, y, z)] for z, w, y in ((-27, .5, 1.2), (-15, 1.8, 1.9), (10, 1.9, 2.1), (24, 1.1, 2.5), (31, .2, 2.8))])
    m.hull(h.tint(1.05), [(-4, .6, 1.8, 4.6), (-2.5, 1.4, 1.8, 5.2), (2, 1.5, 1.8, 5.4), (4, .8, 1.8, 5.4), (4.6, .2, 1.8, 5.2)], n=16, sq=3)
    m.cyl(h, 1.6, .15, 0, 4.0, -4.8, n=14); m.torus(IRON, 1.6, .04, 0, 5.0, -4.8, n=16, m=4)
    for i in range(8): a = i * .785; m.rod(IRON, (1.6 * math.cos(a), 4, -4.8 + 1.6 * math.sin(a)), (1.6 * math.cos(a), 5, -4.8 + 1.6 * math.sin(a)), .03, n=4)
    m.cyl(STEEL, .12, 4, 0, 7, 1.5, n=8); m.cyl(STEEL, .1, 3, 0, 6.5, 0, n=8)
    m.cyl(IRON, .4, .8, 0, 2.5, 10); m.rod(IRON, (0, 3.1, 9.5), (0, 3.4, 13.5), .12)
    m.rod(IRON, (0, 3.0, 33), (0, 5.6, 4), .03, n=3); m.rod(IRON, (0, 5.4, -3), (0, 1.5, -30), .03, n=3)
    for i in range(20): m.mirror(lambda: m.box(BLACK, .1, .15, .8, 2.05 - abs(i - 10) * .03, 1.5, -14 + i * 1.6))
    m.cyl(IRON, .5, .2, 0, 2.3, 16); m.mark('hatch', 0, 2.4, 16); m.mark('tower', 0, 5.4, 0)

@model(4, 50)
def vmillion(m):
    h = M('#4c555c', .45, .4, PAINT)
    m.hull(h, [(-36, .2, -.3, .3), (-28, 1.6, -2.5, 1.2), (-15, 3.2, -4.5, 2.0), (10, 3.3, -4.6, 2.1), (25, 2.4, -3.6, 1.9), (33, 1.0, -2, 1.2), (36, .1, -.3, .3)], n=24, sq=2.2)
    m.hull(h.tint(1.1), [(-8, .2, 1.5, 3), (-4, 1.1, 1.5, 6), (3, 1.3, 1.5, 6.4), (6, .9, 1.5, 6), (7.5, .2, 1.5, 4.5)], n=16, sq=2.5)
    m.cyl(BLACK, .6, .2, 0, 2.1, 18); m.mark('hatch', 0, 2.2, 18); m.mark('tower', 0, 6.3, 0)
    m.mirror(lambda: m.box(h, 3, .2, 2, 3.5, -1, -30))
    m.box(h, .25, 3, 2, 0, 1.2, -31); m.mirror(lambda: m.box(h, 1.6, .15, 1.2, 1.9, 4.6, 2))
    for z, t in ((1.5, 6.38), (.3, 6.3), (-1.2, 6.2)): m.cyl(STEEL, .12, .6, 0, t - .3, z, n=8)
    m.mirror(lambda: [m.box(BLACK, .12, .18, 1.0, 3.12 - max(0, abs(i - 12) - 6) * .06, .9, -14 + i * 1.5) for i in range(20)])
    m.box(h.tint(.8), 1.6, .08, 30, 0, 2.06, 3); m.cyl(h.tint(.8), .5, .1, 0, 2.05, -11)
    for z in (12, 24, -13): m.mirror(lambda: m.cyl(IRON, .1, .3, .6, 2.15 if z < 20 else 2.0, z, n=6))

@model(6)
def warship(m):
    g = M('#6f777e', .6, .2, PAINT)
    def sec(z, w, top): return [(-w * .7, -4, z), (w * .7, -4, z), (w, top, z), (-w, top, z)]
    m.loft(g, [sec(*s) for s in ((-80, 6, 5), (-60, 11, 5), (0, 13, 5.5), (50, 10, 6.5), (75, 4, 8), (88, .2, 9))])
    m.loft(M('#6a2a24', .7), [[(-w * .72, -4, z), (w * .72, -4, z), (w * .8, .8, z), (-w * .8, .8, z)] for z, w in ((-79, 6), (-60, 11), (0, 13), (50, 10), (75, 4))])
    m.box(g, 14, 6, 50, 0, 8.5, 0); m.box(g, 9, 8, 18, 0, 15, 12); m.box(g, 6, 8, 8, 0, 23, 14); m.box(g, 12, 2, 5, 0, 20, 18)
    m.cyl(g, 3.5, 12, 0, 17, -6, n=12, s=(1, 1, 1.5)); m.cyl(BLACK, 3.6, 1.5, 0, 23.5, -6, n=12, s=(1, 1, 1.5))
    m.cyl(g, .5, 18, 0, 34, 12, n=6); m.box(g, 12, .5, .5, 0, 36, 12)
    for z, y, d in ((50, 7.5, 1), (36, 10.5, 1), (-48, 6.5, -1), (-34, 9.5, -1)):
        m.cyl(g, 4.5, 6, 0, y - 3, z, n=12); m.box(g, 9, 3.5, 11, 0, y + 1.5, z, b=.6, taper=(.85, .8))
        for x in (-2.2, 0, 2.2): m.rod(g.tint(.8), (x, y + 1.8, z + d * 4), (x, y + 3, z + d * 18), .45, n=8)
        m.box(g.tint(.9), 12, .8, 1.2, 0, y + 3, z - d * 3)
    m.box(g, 8, 5, 10, 0, 14, -18); m.cyl(g, 2.8, 10, 0, 20, -18, n=12, s=(1, 1, 1.4)); m.cyl(BLACK, 2.9, 1.2, 0, 25.5, -18, n=12, s=(1, 1, 1.4))
    m.cyl(g, .4, 14, 0, 30, -22, n=6); m.box(g, 8, .4, .4, 0, 33, -22); m.box(g, 7, .4, .4, 0, 40, 12); m.box(g.tint(.8), 5, 2, .3, 0, 42, 12)
    m.box(g, 8, 1.2, 7, 0, 27.5, 14); m.cyl(g, 1.8, 2.5, 0, 29.3, 15, n=10); m.box(g, 7, .8, 1, 0, 30, 15); m.box(GLASSM, 12.1, .8, 5.1, 0, 20.3, 18)
    m.box(g, 11, 1, 8, 0, 16, 12); m.box(g, 16, .6, 20, 0, 11.8, 0)
    m.mirror(lambda: ([(m.cyl(g, 1.6, 1.5, 9, 6.2, -24 + i * 9, n=8), m.box(g, 2.6, 1.6, 3, 9, 7.7, -24 + i * 9, ry=60), m.rod(g.tint(.8), (9, 8, -24 + i * 9), (12, 9.5, -22.5 + i * 9), .18)) for i in range(6)],
                      [m.cyl(g.tint(.9), 1.2, 1.2, 5.5, 12.2, -24 + i * 4, n=8) for i in range(3)], m.hull(M('#b8b8b0', .6, 0, PAINT), [(-14, .3, 12, 13, 5.5), (-11, 1.1, 11.8, 13.2, 5.5), (-8, .3, 12, 13, 5.5)], n=8),
                      m.rod(g, (6, 12, -12), (11, 20, -16), .3), m.box(g.tint(.9), 2, 2, 6, 7.8, 7, 22), m.rod(g, (3, 20, 10), (.3, 34, 12), .35),
                      m.rod(IRON, (10.8, 6.2, -60), (12.8, 6.7, 0), .08, n=3), m.rod(IRON, (12.8, 6.7, 0), (9.8, 7.7, 50), .08, n=3),
                      [m.box(BLACK, .3, .6, .6, 12.6 - abs(i - 10) * .12, 3.6, -50 + i * 5) for i in range(20)]))

@model(1.5)
def pamboat(m):
    w = M('#6a4a30', .7, 0, WOOD)
    st = []
    for i in range(13):
        t = i / 12; z = -7 + 14 * t; k = math.sin(math.pi * t) ** .6
        st.append((z, .05 + .6 * k, -.4 * k + .3 * (1 - k), .5 + .5 * (1 - k) ** 2))
    m.hull(w, st, n=12, sq=2.5)
    m.hull(M('#b03028', .5, 0, PAINT), [(z, ww * 1.03, top - .18, top - .05) for z, ww, _, top in st[1:-1]], n=12, sq=2.5)
    bam = M('#b09a60', .7, 0, WOOD)
    m.mirror(lambda: (m.tube(bam, [(3.2, .5, -5), (3.2, .05, -3.5), (3.2, .05, 3.5), (3.2, .5, 5)], .1), [m.tube(bam, [(0, .6, z), (1.5, .8, z), (3.2, .1, z)], .05) for z in (-3, 0, 3)]))
    m.grid(M('#8a7a58', 1, 0, CLOTH), lambda u, v: ((u - .5) * 1.8, 1.7 + .5 * math.sin(u * math.pi), -3 + v * 5), 8, 4, flip=True)
    m.grid(M('#6a5a40', 1, 0, CLOTH), lambda u, v: ((u - .5) * 1.8, 1.68 + .5 * math.sin(u * math.pi), -3 + v * 5), 8, 4)
    for z in (-2.8, 1.8): m.mirror(lambda: m.rod(bam, (.5, .5, z), (.7, 1.85, z), .03))
    m.box(M('#c8a030', .5, 0, PAINT), .8, .1, 3, 0, 1.0, 6.5, rx=-6)

@model(2)
def workboat(m):
    """Glory IV-style dive boat."""
    w = M('#d8d8d0', .4, 0, PAINT); bl = M('#1f3f6a', .4, 0, PAINT)
    def sec(z, ww, top, bot): return [(0, bot, z), (ww * .8, bot + .5, z), (ww, top, z), (-ww, top, z), (-ww * .8, bot + .5, z)]
    S = [(-9, 2.6, 1.4, -1), (-4, 3, 1.5, -1.4), (3, 3, 1.8, -1.4), (7, 2, 2.3, -1), (10, .1, 2.8, .5)]
    m.loft(bl, [sec(*s) for s in S])
    m.loft(w, [[(ww * 1.01, t - .5, z), (ww * 1.01, t, z), (-ww * 1.01, t, z), (-ww * 1.01, t - .5, z)] for z, ww, t, _ in S])
    m.box(w, 4, 2.4, 5, 0, 2.9, 2, b=.1); m.box(GLASSM, 4.05, .8, 4.2, 0, 3.4, 2.2); m.box(w, 4.4, .2, 6, 0, 4.2, 1.8, b=.05)
    m.cyl(w, .1, 5, 0, 6.5, 1); m.box(w, 2.5, .1, .1, 0, 7.5, 1)
    y = M('#d0a020', .5, .2, PAINT)
    m.mirror(lambda: m.rod(y, (2.3, 1.4, -7.5), (2.0, 5, -9.5), .12)); m.rod(y, (-2, 5, -9.5), (2, 5, -9.5), .12)
    m.mirror(lambda: (m.tube(STEEL, [(2.5, 2.4, -8.8), (2.9, 2.5, -4), (2.9, 2.8, 3), (1.9, 3.3, 7), (.1, 3.7, 9.7)], .03, n=4),
                      [m.rod(STEEL, (x, t, z), (x, t + 1, z), .025, n=4) for z, x, t in ((-8.8, 2.5, 1.4), (-6.5, 2.7, 1.45), (-4, 2.9, 1.5), (-1.5, 2.9, 1.6), (1, 2.9, 1.7), (3, 2.9, 1.8), (5, 2.4, 2.05), (7, 1.9, 2.3))],
                      [m.box(w, .08, .85, .1, 2.02, 3.4, .2 + i * 1.0) for i in range(5)], [m.cyl(GLASSM, .18, .06, 2.95, .6, -3 + i * 1.6, axis='x', n=10) for i in range(5)],
                      m.torus(M('#e06020', .5, 0, PAINT), .3, .07, 2.1, 2.4, .5, rz=90, n=12, m=5), [m.cyl(y, .1, .7, 2.5, 1.85, -3 + i * .25, n=8) for i in range(5)]))
    m.box(w, 2.6, 1.6, 2.6, 0, 5.1, 2.6, b=.08); m.box(GLASSM, 2.65, .6, 2.0, 0, 5.4, 2.8); m.box(w, 2.9, .12, 3.0, 0, 5.95, 2.6)
    m.ball(w, .35, 0, 8.2, 1, s=(1, .8, 1)); m.rod(STEEL, (1.5, 4.3, 0), (1.5, 8.5, -.2), .02, n=4)
    m.cyl(IRON, .4, 1.2, 0, 2.0, -5, axis='x'); m.box(IRON, 1.6, .3, 1, 0, 1.6, -5); m.box(PINE, 1.2, .8, 1, -1.5, 1.9, -2.5); m.box(M('#b04020', .5, 0, PAINT), 1, .6, .8, 1.4, 1.8, -6)
    m.box(M('#8a6a48', .8, 0, WOOD), 5.2, .04, 8, 0, 1.5, -4.8)

@model(.3)
def rov(m):
    y = M('#e0b020', .4, 0, PAINT)
    m.box(y, .8, .25, 1.1, 0, .35, 0, b=.06)
    m.mirror(lambda: (m.box(IRON, .05, .05, 1.1, .38, -.1, 0), [m.box(IRON, .04, .4, .04, .38, .1, z) for z in (-.5, 0, .5)], m.cyl(BLACK, .1, .25, .3, .1, -.4, axis='z'), m.cyl(LAMP, .06, .1, .25, .15, .55, axis='z')))
    m.cyl(STEEL, .14, .7, 0, .1, 0, axis='z'); m.ball(GLASSM, .12, 0, .1, .4)

@model(1)
def liferaft(m):
    m.torus(M('#c8a040', .7), 1.2, .3, 0, .2, 0, s=(1, 1, 1.5), n=20); m.cyl(CANVAS, 1.1, .05, 0, .1, 0, s=(1, 1, 1.5))

@model(.5)
def shark(m):
    g = M('#5a6670', .4)
    m.hull(g, [(-1.6, .04, -.05, .05), (-.8, .15, -.15, .18), (0, .3, -.28, .32), (.8, .25, -.22, .25), (1.4, .05, -.05, .05)], n=12)
    m.prism(g, [(-.3, .25), (.3, .25), (-.3, .8)], .05, plane='zy'); m.prism(g, [(-1.5, 0), (-2.1, .7), (-1.9, 0), (-2.0, -.4)], .04, plane='zy')
    m.mirror(lambda: m.prism(g, [(.2, .4), (.9, -.2), (.2, 0)], .04, y=-.15, plane='xz'))

@model(.5)
def lizard(m):
    g = M('#5d5a3c', .7, 0, STONE)
    m.hull(g, [(-2.2, .02, .05, .1), (-1.2, .12, .08, .3), (-.4, .3, .15, .55), (.4, .3, .18, .58), (.9, .16, .3, .58), (1.3, .15, .35, .6), (1.7, .07, .38, .48)], n=12)
    m.mirror(lambda: [m.tube(g, [(.2, .35, z), (.5, .35, z), (.55, 0, z + .1)], [.1, .08, .07]) for z in (-.4, .4)])

@model(1)
def chute(m):
    c = M('#cfc8b0', .9, 0, CLOTH)
    m.lathe(c, [(3.5, 5), (3.3, 6), (2.5, 7), (1.2, 7.6), (0, 7.7)], n=16)
    m.lathe(c.tint(.7), [(0, 7.65), (1.2, 7.55), (2.5, 6.95), (3.25, 6), (3.45, 5)], n=16)
    for i in range(12): a = i / 12 * 6.283; m.rod(CREAM, (.2 * math.cos(a), 1.5, .2 * math.sin(a)), (3.5 * math.cos(a), 5, 3.5 * math.sin(a)), .012, n=3)

# ---------------------------------------------------------------- held items & headgear
@model(.05)
def rifle(m):
    """Along +z, grip at origin."""
    m.prism(OAK, [(-.35, -.12), (-.35, .0), (-.05, .03), (.55, .03), (.55, -.01), (.05, -.03), (-.1, -.05)], .045, plane='zy', b=.008)
    m.cyl(IRON, .012, .8, 0, .04, .4, axis='z', n=8); m.box(IRON, .04, .04, .18, 0, .045, .05); m.rod(IRON, (.02, .05, .0), (.07, .02, .0), .008)

@model(.05)
def tommy(m):
    m.prism(OAK, [(-.32, -.1), (-.32, -.01), (-.08, .03), (-.05, -.02)], .045, plane='zy', b=.008)
    m.box(IRON, .05, .07, .32, 0, .03, .06, b=.008); m.cyl(IRON, .016, .28, 0, .04, .35, axis='z', n=8)
    m.box(OAK, .04, .1, .05, 0, -.05, 0, rx=15); m.box(OAK, .04, .1, .05, 0, -.04, .3, rx=10); m.box(IRON, .03, .2, .05, 0, -.1, .14)

@model(.05)
def pistol(m):
    m.box(IRON, .03, .04, .2, 0, .06, .06, b=.005); m.box(DARKW, .03, .11, .05, 0, 0, 0, rx=15)

@model(.05)
def shovel(m):
    m.cyl(OAK, .02, 1.1, 0, .3, 0, n=6); m.box(STEEL, .22, .28, .02, 0, -.35, 0, b=.008)

@model(.05)
def detector(m):
    m.rod(STEEL, (0, 0, 0), (0, -.8, .7), .015); m.cyl(BLACK, .14, .03, 0, -.82, .72, n=16); m.box(OLIVE, .08, .1, .15, 0, -.15, .15)

@model(.05)
def gps(m):
    m.box(M('#d8b020', .5), .06, .14, .03, b=.01); m.box(M('#80c080', .3, 0, GLOW), .045, .05, .005, 0, .02, .016)

@model(.05)
def briefcase(m):
    m.box(M('#a8acb0', .35, 1, METAL), .1, .34, .46, 0, -.2, 0, b=.015); m.torus(BLACK, .05, .01, 0, -.03, 0, rz=90, arc=180, n=8, m=4)

import hats
hats.register(model)

# ---------------------------------------------------------------- set dressing
@model(1)
def sandbags(m):
    rnd = random.Random(1)
    for r in range(4):
        for i in range(5 - (r == 3)):
            x = (i - 2 + (r % 2) * .5) * .58
            m.ball(KHAKI.tint(rnd.uniform(.8, 1.05)), .3, x, .12 + r * .2, rnd.uniform(-.03, .03), s=(1.05, .42, .65), n=10, m=6, jit=.12, seed=i + r * 9, ry=rnd.uniform(-8, 8))

@model(1.5)
def tent(m):
    c = CANVAS
    for s in (-1, 1):
        m.grid(c, lambda u, v, s=s: (s * (2.0 * (1 - u)), .6 + 2.0 * u - .08 * math.sin(v * math.pi * 3) * math.sin(u * math.pi), -2.5 + 5 * v), 4, 9, flip=s > 0)
        m.grid(c.tint(.85), lambda u, v, s=s: (s * 2.0, .6 * u, -2.5 + 5 * v), 1, 6, flip=s > 0)
        m.grid(c.tint(.6), lambda u, v, s=s: (s * (1.98 * (1 - u)), .6 + 1.98 * u, -2.5 + 5 * v), 1, 1, flip=s < 0)
    m.prism(c.tint(.9), [(-2, 0), (2, 0), (2, .6), (0, 2.6), (-2, .6)], .03, z=-2.5)
    m.prism(c.tint(.9), [(-2, 0), (-.6, 0), (0, 2.6), (-2, .6)], .03, z=2.5); m.prism(c.tint(.9), [(.6, 0), (2, 0), (2, .6), (0, 2.6)], .03, z=2.5)
    m.box(BLACK, 1.4, 1.8, .02, 0, .9, 2.3)
    m.rod(DARKW, (0, 2.62, -2.7), (0, 2.62, 2.7), .04)
    for z in (-2, 0, 2): m.mirror(lambda: m.rod(KHAKI, (2, .6, z), (2.9, 0, z), .01, n=3))

@model(2)
def tower(m):
    w = M('#5e4a36', .9, 0, WOOD)
    for sx in (-1, 1):
        for sz in (-1, 1):
            m.rod(w, (sx * 1.6, 0, sz * 1.6), (sx * 1.1, 7.5, sz * 1.1), .12)
            m.rod(w, (sx * 1.5, .5, sz * 1.5), (-sx * 1.25, 4.5, sz * 1.25), .06); m.rod(w, (sx * 1.5, .5, sz * 1.5), (sx * 1.25, 4.5, -sz * 1.25), .06)
    m.box(w, 3, .15, 3, 0, 5, 0)
    for k in range(4):
        with m.at(ry=k * 90): m.box(w.tint(1.2), 3, 1, .06, 0, 5.55, 1.45)
    m.cyl(M('#5a5a55', .7, .4, METAL), 2.6, 1.2, 0, 8.1, 0, r2=.1, n=4, ry=45)
    m.cyl(IRON, .25, .4, .8, 6.4, 1.3, axis='z'); m.cyl(LAMP, .2, .02, .8, 6.4, 1.51, axis='z')

@model(.5)
def wire(m):
    for x in (-1.5, 0, 1.5): m.rod(DARKW, (x, 0, -.4), (x, 1.2, .4), .04); m.rod(DARKW, (x, 0, .4), (x, 1.2, -.4), .04)
    m.tube(IRON, [(-1.6 + i * .04, .55 + .45 * math.sin(i * .5), .45 * math.cos(i * .5)) for i in range(81)], .012, n=3, cap=False)

@model(.5)
def headstone(m):
    w = M('#e4e2dc', .6, 0, STONE)
    m.box(w, .14, 1.05, .1, 0, .52, 0, b=.015); m.box(w, .55, .14, .1, 0, .75, 0, b=.015)

@model(1)
def pew(m):
    m.box(DARKW, 3, .06, .45, 0, .45, 0, b=.01); m.box(DARKW, 3, .5, .05, 0, .75, -.24, rx=-8, b=.01)
    for x in (-1.5, 0, 1.5): m.prism(DARKW, [(-.3, 0), (.25, 0), (.25, .65), (-.1, .65), (-.2, 1.05), (-.32, 1.05)], .06, x=x, plane='zy', b=.01)

@model(1)
def altar(m):
    m.box(M('#d8d2c4', .4, 0, STONE), 2.4, 1.0, 1.0, 0, .5, 0, b=.03); m.box(WHITE, 2.5, .03, 1.1, 0, 1.01, 0); m.box(M('#7a1a1a', .9, 0, CLOTH), .6, .8, .02, 0, .62, .56)
    m.box(GOLD, .06, .8, .06, 0, 1.45, -.2); m.box(GOLD, .4, .06, .06, 0, 1.6, -.2)
    m.mirror(lambda: (m.cyl(GOLD, .04, .3, .8, 1.17, 0), m.cyl(WHITE, .025, .25, .8, 1.45, 0), m.ball(LAMP, .02, .8, 1.6, 0, s=(1, 1.8, 1))))

@model(.8)
def lamppost(m):
    m.lathe(IRON, [(.18, 0), (.15, .3), (.08, .5), (.06, 3.6), (.12, 3.7), (0, 3.72)], n=10)
    m.cyl(LAMP, .14, .45, 0, 3.95, 0, r2=.22, n=6); m.cyl(IRON, .28, .25, 0, 4.3, 0, r2=.02, n=6)
    m.box(IRON, .5, .03, .03, 0, 3.3, 0); m.torus(IRON, .08, .02, 0, 1.2, 0, n=10, m=4); m.torus(IRON, .1, .02, 0, .6, 0, n=10, m=4)
    for i in range(6): a = i * 1.047; m.rod(IRON, (.145 * math.cos(a), 3.72, .145 * math.sin(a)), (.225 * math.cos(a), 4.18, .225 * math.sin(a)), .012, n=3)

@model(.8)
def bed40(m):
    m.box(DARKW, 1.6, .3, 2.1, 0, .3, 0, b=.02); m.box(WHITE, 1.5, .22, 2.0, 0, .55, 0, b=.06, seg=2)
    m.box(M('#6a2a28', .95, 0, CLOTH), 1.56, .2, 1.4, 0, .6, .32, b=.06, seg=2)
    m.mirror(lambda: m.box(WHITE, .6, .14, .38, .36, .72, -.72, b=.06, seg=2))
    m.box(DARKW, 1.7, 1.2, .08, 0, .6, -1.08, b=.02); m.box(DARKW, 1.7, .7, .08, 0, .35, 1.08, b=.02)

@model(.6)
def cot(m):
    m.box(IRON, .85, .06, 1.95, 0, .4, 0); m.box(M('#b8b4a8', .95, 0, CLOTH), .8, .12, 1.9, 0, .49, 0, b=.04); m.box(M('#5a5c50', .95, 0, CLOTH), .84, .1, 1.2, 0, .54, .35, b=.04)
    for sx in (-1, 1):
        for sz in (-1, 1): m.cyl(IRON, .025, .8 if sz < 0 else .6, sx * .42, .4 if sz < 0 else .3, sz * .97, n=6)
    m.box(WHITE, .5, .1, .3, 0, .6, -.7, b=.04)

@model(.6)
def filecab(m):
    g = M('#5c6458', .5, .3, PAINT)
    m.box(g, .45, 1.35, .65, 0, .675, 0, b=.01)
    for i in range(4): m.box(g.tint(1.1), .4, .3, .02, 0, .2 + i * .32, .33); m.box(CHROME, .12, .02, .03, 0, .22 + i * .32, .35); m.box(CREAM, .08, .04, .01, 0, .29 + i * .32, .342)

@model(.8)
def desk40(m):
    m.box(DARKW, 1.7, .05, .85, 0, .76, 0, b=.015); m.box(M('#2a4a34', .6), 1.0, .01, .55, 0, .79, 0)
    m.mirror(lambda: (m.box(OAK, .45, .72, .78, .6, .37, 0, b=.01), [m.box(DARKW, .38, .18, .02, .6, .18 + i * .21, .395) for i in range(3)], [m.ball(BRASS, .015, .6, .18 + i * .21, .41, n=6, m=4) for i in range(3)]))
    m.box(OAK, .8, .5, .03, 0, .5, -.37)

@model(.1)
def desklamp(m):
    m.cyl(BRASS, .08, .02, 0, .01, 0); m.cyl(BRASS, .012, .35, 0, .18, 0, n=6)
    m.cyl(M('#1f6a3a', .2, 0, GLASS), .07, .28, 0, .38, .04, axis='x', n=10); m.box(LAMP, .24, .01, .08, 0, .315, .04)

@model(.1)
def phone(m):
    m.box(BLACK, .18, .08, .2, 0, .04, 0, b=.02, taper=(.7, .7)); m.cyl(CHROME, .05, .01, 0, .07, .06, rx=40)
    m.tube(BLACK, [(-.11, .12, -.02), (0, .15, -.02), (.11, .12, -.02)], .02); m.mirror(lambda: m.cyl(BLACK, .035, .04, .11, .11, -.02))

@model(1)
def longtable(m):
    m.box(DARKW, 1.4, .07, 5, 0, .76, 0, b=.02)
    for z in (-2, 0, 2): m.box(DARKW, .9, .72, .12, 0, .36, z, b=.02); m.box(DARKW, 1.2, .08, .2, 0, .04, z); m.box(DARKW, 1.2, .08, .16, 0, .69, z)
    m.box(DARKW, .08, .1, 4, 0, .25, 0)

@model(.6)
def chair40(m):
    m.box(OAK, .45, .05, .45, 0, .45, 0, b=.01); m.box(M('#5a2020', .8), .4, .04, .4, 0, .49, 0, b=.015)
    for sx in (-1, 1):
        for sz in (-1, 1): m.box(OAK, .04, .45 if sz > 0 else .95, .04, sx * .2, .225 if sz > 0 else .475, sz * .2)
    m.box(OAK, .44, .15, .03, 0, .85, -.2, b=.01); m.box(OAK, .06, .3, .02, 0, .65, -.2)
    m.mirror(lambda: (m.box(OAK, .02, .03, .4, .2, .18, 0), m.box(OAK, .03, .3, .02, .1, .65, -.2))); m.box(OAK, .4, .03, .02, 0, .6, -.2)

@model(1)
def barcounter(m):
    m.box(DARKW, 4, 1.05, .6, 0, .52, 0, b=.02); m.box(OAK, 4.2, .07, .8, 0, 1.08, .05, b=.02)
    for i in range(6): m.box(OAK.tint(.8), .5, .7, .03, -1.6 + i * .64, .55, .31, b=.01)
    m.cyl(BRASS, .025, 4, 0, .2, .45, axis='x', n=8)

@model(.5)
def bottles(m):
    rnd = random.Random(8)
    m.box(DARKW, 3, 2.2, .05, 0, 1.1, -.15)
    for r in range(3):
        y = .9 + r * .45; m.box(OAK, 3, .04, .3, 0, y, 0)
        for i in range(16):
            c = M(rnd.choice(['#2a5a2a', '#6a3a10', '#8a8a70', '#4a1a10', '#a07a30']), .1, .2, GLASS); h = rnd.uniform(.22, .32)
            m.lathe(c, [(0, 0), (.04, 0), (.04, h * .6), (.014, h * .8), (.014, h), (0, h)], x=-1.4 + i * .185, y=y + .02, n=7)

@model(.8)
def seat(m):
    """Airliner triple seat."""
    c = M('#2c3e66', .95, 0, CLOTH)
    for i in (-1, 0, 1):
        m.box(c, .46, .12, .48, i * .5, .45, 0, b=.04, seg=2); m.box(c, .46, .7, .12, i * .5, .82, -.26, rx=-12, b=.04, seg=2); m.box(WHITE, .3, .18, .13, i * .5, 1.05, -.3, rx=-12, b=.02)
    for i in range(4): m.box(GREY, .05, .05, .4, (i - 1.5) * .5, .65, 0)
    m.box(GREY, 1.4, .4, .3, 0, .2, -.05)

@model(.6)
def mapboard(m):
    m.mirror(lambda: m.box(DARKW, .06, 2.2, .06, 1.2, 1.1, 0))
    m.box(DARKW, 2.5, 1.5, .06, 0, 1.5, 0, b=.01); m.box(M('#7d93a0', .8), 2.36, 1.36, .02, 0, 1.5, .035)
    rnd = random.Random(11)
    for cx, cy, s in ((-.7, 1.7, .3), (-.5, 1.2, .18), (.2, 1.75, .25), (.25, 1.3, .2), (.7, 1.7, .35), (.85, 1.15, .12)):
        m.prism(M('#b8a878', .8), [(cx + s * k * math.cos(a), cy + s * .8 * k * math.sin(a)) for a, k in [(i / 14 * 6.283, .8 + .4 * rnd.random()) for i in range(14)]], .01, z=.05)
    for i in range(10): m.ball(RED, .02, rnd.uniform(-1, 1), rnd.uniform(1, 2), .06, n=6, m=4)

@model(.6)
def valve(m):
    m.cyl(M('#7a6a50', .5, .6, METAL), .12, 3, 0, 1.5, 0, n=12)
    for y in (.5, 1.5, 2.5): m.cyl(BRASS, .17, .08, 0, y, 0, n=12)
    m.cyl(BRASS, .05, .3, 0, 1.3, .2, axis='z'); m.torus(RED, .2, .025, 0, 1.3, .36, rx=90, n=16, m=6)
    for a in range(3): m.box(RED, .4, .025, .025, 0, 1.3, .36, rz=a * 60)

@model(.6)
def gauges(m):
    m.box(M('#8a8c84', .5, .3, PAINT), 1.6, 1.2, .15, 0, 1.4, 0, b=.02)
    rnd = random.Random(3)
    for i in range(4):
        for j in range(3):
            r = .14 if j == 2 else .1; x = -.57 + i * .38; y = 1.05 + j * .36
            m.cyl(BRASS, r + .02, .05, x, y, .09, axis='z'); m.cyl(CREAM, r, .06, x, y, .09, axis='z'); m.box(BLACK, r * .9, .012, .01, x, y, .125, rz=rnd.uniform(0, 180))
    m.cyl(BRASS, .3, .05, 0, 1.4, .0, axis='z')

@model(.6)
def periscope(m):
    m.cyl(STEEL, .12, 3.2, 0, 1.6, 0); m.cyl(BRASS, .2, .5, 0, 1.5, 0, b=.02); m.cyl(BLACK, .06, .2, 0, 1.6, .25, axis='z')
    m.mirror(lambda: m.rod(BLACK, (.2, 1.45, 0), (.55, 1.45, .1), .03)); m.cyl(IRON, .5, .2, 0, .1, 0)

@model(.6)
def bunk(m):
    for y in (.5, 1.2, 1.9):
        m.box(STEEL, .7, .04, 1.9, 0, y, 0); m.box(M('#8a8470', .95, 0, CLOTH), .64, .1, 1.84, 0, y + .07, 0, b=.03)
    for z in (-.95, .95): m.cyl(STEEL, .025, 2.3, .35, 1.15, z, n=6)

@model(.6)
def hatch(m):
    m.torus(STEEL, .7, .1, 0, 1.1, 0, rx=90, n=24); m.cyl(M('#6a706a', .5, .4, PAINT), .68, .08, 0, 1.1, -.05, axis='z', n=24)
    m.torus(BRASS, .25, .03, 0, 1.1, .08, rx=90, n=16, m=6)
    for a in range(3): m.box(BRASS, .5, .03, .03, 0, 1.1, .08, rz=a * 60)

@model(.5)
def switchbox(m):
    m.box(OAK, .8, .6, .3, 0, 1.2, 0, b=.02); m.mirror(lambda: m.box(OAK, .06, 1, .06, .35, .5, 0))
    for i in range(6):
        m.box(BRASS, .03, .15, .05, -.3 + i * .12, 1.25, .17, rx=20); m.box(CREAM, .08, .06, .01, -.3 + i * .12, 1.05, .155)
        m.tube(BLACK, [(-.3 + i * .12, 1.5, 0), (-.4 + i * .16, 2.2, -.1), (-1.5 + i * .6, 3.2, -.2)], .012, n=4)
    for i in range(3): m.box(BLACK, .3, .25, .2, -.35 + i * .35, .125, .3, b=.01)

@model(.6)
def drill(m):
    m.cyl(IRON, .07, .6, 0, 1.0, 0, axis='z'); m.cyl(STEEL, .02, 1.0, 0, 1.0, .8, axis='z', n=6)
    m.rod(IRON, (0, 0, -.3), (0, .95, 0), .04); m.rod(IRON, (-.2, 1, -.3), (.2, 1, -.3), .025)
    m.tube(RUBBER, [(0, .95, -.2), (.2, .4, -.5), (.5, .03, -.8), (1.5, .03, -1.5)], .03)

@model(.5)
def lantern(m):
    m.cyl(IRON, .1, .06, 0, .03, 0); m.cyl(LAMP, .06, .16, 0, .14, 0, n=10); m.cyl(IRON, .1, .08, 0, .26, 0, r2=.03)
    for i in range(4): a = i * 1.57; m.rod(IRON, (.09 * math.cos(a), .05, .09 * math.sin(a)), (.09 * math.cos(a), .23, .09 * math.sin(a)), .008, n=3)
    m.torus(IRON, .08, .006, 0, .33, 0, rx=90, n=10, m=3)

@model(.5)
def bulb(m):
    m.cyl(BLACK, .01, .8, 0, -.4, 0, n=4); m.cyl(M('#2a4a3a', .4, .3, PAINT), .25, .15, 0, -.85, 0, r2=.05, n=14, cap=False)
    m.cyl(WHITE, .24, .14, 0, -.86, 0, r2=.05, n=14, cap=False, rx=0, s=(-1, 1, 1)); m.ball(LAMP, .06, 0, -.92, 0)

@model(.5)
def sconce(m):
    m.box(BRASS, .12, .25, .03, 0, 0, 0, b=.01); m.rod(BRASS, (0, 0, 0), (0, .05, .18), .015); m.cyl(LAMP, .1, .18, 0, .15, .18, r2=.06, n=10)

@model(.3)
def campfire(m):
    for i in range(9): a = i / 9 * 6.283; m.ball(CONC.tint(.6), .14, .5 * math.cos(a), .07, .5 * math.sin(a), n=6, m=4, jit=.3, seed=i)
    for i in range(5):
        a = i * 1.256; m.rod(DARKW.tint(.6), (.4 * math.cos(a), .03, .4 * math.sin(a)), (0, .4, 0), .05)
    m.ball(M('#ff6020', .5, 0, GLOW), .25, 0, .05, 0, s=(1, .4, 1), n=8, m=4)

@model(.8)
def stall(m):
    m.box(PINE, 2.2, .9, 1.0, 0, .45, 0, b=.02); m.box(STEEL, 2.3, .04, 1.1, 0, .92, 0)
    for sx in (-1, 1):
        for sz in (-1, 1): m.cyl(DARKW, .03, 2.3, sx * 1.1, 1.15, sz * .5, n=6)
    for i in range(8): m.box(RED if i % 2 else WHITE, .3, .04, 1.6, -1.05 + i * .3, 2.3, .1, rx=10)
    for i in range(3): m.cyl(STEEL, .22, .25, -.7 + i * .7, 1.07, 0)
    m.ball(LAMP, .07, 0, 2.0, .3)

@model(.8)
def moneybox(m):
    m.rod(M('#b09a60', .7, 0, WOOD), (0, 1.4, -1.3), (0, 1.4, 1.3), .03)
    for z in (-.9, .9):
        m.box(M('#7a2a20', .6, 0, WOOD), .5, .35, .4, 0, .6, z, b=.01); m.box(BRASS, .52, .04, .42, 0, .7, z)
        for sx in (-1, 1):
            for sz in (-1, 1): m.rod(KHAKI, (sx * .24, .77, z + sz * .19), (0, 1.4, z), .008, n=3)

@model(1)
def turret(m):
    g = GREY
    m.cyl(g.tint(.9), 4, 1.5, 0, .75, 0, n=20); m.box(g, 8, 3, 10, 0, 3, 0, b=.5, seg=2, taper=(.85, .85))
    for x in (-2, 0, 2): m.cyl(BLACK, .7, .3, x, 3, 4.8, axis='z'); m.tube(g.tint(.85), [(x, 3, 4.5), (x, 3.3, 9), (x, 3.8, 17)], [.55, .45, .35], n=12)
    for x in (-2, 0, 2): m.cyl(g.tint(.7), .62, .5, x, 3.08, 6.2, axis='z', n=12); m.cyl(BLACK, .25, .05, x, 3.8, 17.02, axis='z', n=10)
    m.box(g.tint(.9), 7.8, .7, 1.0, 0, 3.6, -3.2); m.mirror(lambda: (m.box(g, .8, .5, .8, 2.2, 4.6, 1.5), m.box(g.tint(.9), .15, 1.4, 1.2, 3.8, 2.8, -1), [m.rod(IRON, (3.9, 2 + i * .4, 2), (3.9, 2 + i * .4, 2.6), .03, n=4) for i in range(5)]))
    m.cyl(g.tint(.85), .6, .2, 0, 4.55, -1, n=12)

@model(.5)
def bollard(m):
    m.box(IRON, 1.2, .1, .5, 0, .05, 0, b=.02)
    m.mirror(lambda: m.lathe(IRON, [(.16, .1), (.13, .4), (.18, .5), (.18, .55), (0, .57)], x=.35, n=12))

@model(.5)
def vent(m):
    m.tube(GREY, [(0, 0, 0), (0, 1.2, 0), (0, 1.6, .15), (0, 1.75, .5)], [.3, .3, .38, .5], n=14, cap=False)
    m.cyl(M('#7a2a20', .7), .48, .02, 0, 1.75, .45, axis='z', n=14)

@model(1)
def fountain(m):
    s = M('#b0a898', .8, 0, STONE)
    m.lathe(s, [(0, 0), (2.5, 0), (2.6, .6), (2.4, .65), (2.3, .3), (0, .3)], n=24)
    m.cyl(M('#3a5a60', .1, .3, GLASS), 2.35, .02, 0, .5, 0, n=24)
    m.lathe(s, [(.4, .3), (.25, 1.2), (1.1, 1.5), (1.1, 1.6), (.2, 1.6), (.15, 2.3), (.5, 2.5), (.1, 2.6), (0, 3)], n=16)

@model(1)
def torii(m):
    r = M('#a8321e', .6, 0, PAINT)
    m.mirror(lambda: (m.cyl(r, .22, 4.5, 1.8, 2.25, 0, r2=.18), m.cyl(BLACK, .26, .5, 1.8, .25, 0)))
    m.box(r, 4.8, .3, .25, 0, 3.6, 0); m.box(r, .3, .7, .2, 0, 4.0, 0)
    m.prism(BLACK, [(-3, 4.6), (-2, 4.35), (2, 4.35), (3, 4.6), (3, 4.9), (2, 4.7), (-2, 4.7), (-3, 4.9)], .5)

@model(1)
def obelisk(m):
    s = M('#15161a', .15, .2, GLASS)
    m.box(s, 1.2, 4, .5, 0, 2.2, 0, b=.03, taper=(.8, .9)); m.box(CONC, 2, .25, 1.2, 0, .12, 0, b=.03)
    m.box(s, 2, .45, .6, 3, .22, 1, b=.04)

@model(.8)
def pump(m):
    y = M('#c89a20', .5, .2, PAINT)
    m.box(IRON, 3, .3, 5, 0, .15, 0); m.box(y, 2.6, 2.4, 3.5, 0, 1.5, -.5, b=.08)
    for i in range(8): m.box(BLACK, 2.64, .08, 1.5, 0, .8 + i * .2, -.8)
    m.cyl(STEEL, .6, 1.2, 0, 1.1, 1.8, axis='z'); m.tube(STEEL, [(0, 1.1, 2.3), (0, 1.1, 3.2), (0, .6, 3.8), (0, -.2, 3.9)], .35, n=12)
    m.cyl(IRON, .15, 1.2, .8, 3.2, -1.5); m.cyl(IRON, .15, 1.0, .3, 3.1, -1.5); m.box(y.tint(.8), 1.2, .4, 1.2, -.5, 2.9, .3); m.box(IRON, .1, .8, .6, 1.33, 1.6, .7)
    for z in (2.4, 3.1): m.cyl(IRON, .45, .1, 0, 1.1, z, axis='z', n=12)
    m.mirror(lambda: [m.box(y.tint(.85), .08, 2.2, .1, 1.32, 1.5, z) for z in (-2.1, .2, 1.1)])

@model(.4)
def tripod(m):
    for i in range(3): a = i * 2.09; m.rod(OAK, (.5 * math.cos(a), 0, .5 * math.sin(a)), (0, 1.3, 0), .02)
    m.cyl(BRASS, .08, .1, 0, 1.35, 0); m.cyl(BRASS, .04, .35, 0, 1.5, 0, axis='z'); m.box(BRASS, .12, .12, .06, 0, 1.45, 0)

@model(.3)
def rubblepile(m):
    rnd = random.Random(9)
    for i in range(40):
        a = rnd.uniform(0, 6.28); r = rnd.random() * 1.6; s = rnd.uniform(.3, .8)
        m.box(M(rnd.choice(['#8a8070', '#7a5040', '#9a9080', '#5a5550']), .95, 0, STONE), s, s * .6, s * .8, r * math.cos(a), max(.1, .7 - r * .45), r * math.sin(a), rx=rnd.uniform(0, 90), ry=rnd.uniform(0, 90), b=.03)
    m.box(DARKW.tint(.5), .2, .2, 3, 0, .6, 0, rx=20, ry=40)

@model(.5)
def buoy(m):
    m.lathe(M('#d04020', .5, 0, PAINT), [(0, -.5), (.6, -.3), (.7, .2), (.4, .6), (.1, 2), (0, 2)], n=14); m.ball(LAMP, .12, 0, 2.1, 0)

@model(.3)
def cache(m):
    """Half-buried strongbox for the joint dig."""
    m.ball(M('#5a4030', 1, 0, STONE), .8, 0, -.1, 0, s=(1.2, .4, 1), jit=.25, n=10, m=6)
    m.box(M('#4a4a3a', .6, .5, METAL), .7, .4, .45, 0, .25, 0, b=.02, rz=6)
    for i in range(3): bar(m, -.2 + i * .18, .45, 0, ry=i * 30)

@model(.3)
def flag(m):
    m.cyl(STEEL, .02, 1.6, 0, .8, 0, n=6); m.prism(M('#e0a020', .8, 0, CLOTH), [(0, 1.6), (.5, 1.45), (0, 1.3)], .01)

@model(.5)
def radiopost(m):
    m.box(OLIVE, 1.0, .8, .6, 0, .4, 0, b=.02); m.box(M('#3a3f30', .5, .3, PAINT), .7, .4, .4, 0, 1.0, 0, b=.02)
    for i in range(3): m.cyl(M('#ffb040', .3, 0, GLOW) if i == 1 else BLACK, .06, .03, -.2 + i * .2, 1.02, .21, axis='z')
    m.cyl(STEEL, .015, 3, .4, 2.3, -.2, n=4)

@model(.2)
def coconut(m):
    for i, (x, z) in enumerate(((0, 0), (.25, .1), (.1, .25))): m.ball(M('#6a7a2a', .6), .14, x, .13, z, s=(1, 1.1, 1), n=10, m=6)

@model(.2)
def wok(m):
    m.lathe(IRON, [(0, 0), (.15, .02), (.3, .12), (.32, .14)], n=18); m.lathe(IRON.tint(1.5), [(.32, .14), (.29, .12), (.14, .03), (0, .01)], n=18)
    m.cyl(GOLD, .06, .01, 0, .02, 0)

@model(.2)
def roses(m):
    for i in range(7):
        a = i * 2.4; r = .02 + i * .012
        m.rod(M('#2a5a20', .7), (0, 0, 0), (r * math.cos(a), .35, r * math.sin(a)), .006, n=3); m.ball(M('#b01020', .6), .04, r * math.cos(a), .37, r * math.sin(a), n=8, m=5, jit=.2, seed=i)

@model(.1)
def bowl(m):
    m.lathe(WHITE, [(0, 0), (.05, 0), (.09, .06), (.085, .06), (0, .01)], n=16); m.cyl(M('#d8a040', .8), .08, .01, 0, .05, 0)

@model(.6)
def rug(m):
    m.box(M('#6a1e1c', 1, 0, CLOTH), 3, .015, 4, 0, .008, 0); m.box(M('#b08a40', 1, 0, CLOTH), 2.6, .018, 3.6, 0, .009, 0); m.box(M('#2a2e4a', 1, 0, CLOTH), 2.4, .021, 3.4, 0, .0105, 0)
    m.box(M('#8a2a24', 1, 0, CLOTH), 1.1, .024, 1.1, 0, .012, 0, ry=45)

@model(.6)
def door(m):
    m.box(DARKW, 1.3, 2.4, .12, 0, 1.2, 0, b=.02); m.box(OAK, 1.05, 2.25, .14, 0, 1.125, 0)
    for y, h in ((.6, .8), (1.6, .9)): m.mirror(lambda: m.box(DARKW.tint(1.3), .36, h, .16, .24, y, 0, b=.02))
    m.ball(BRASS, .04, .4, 1.05, .1)

@model(.8)
def shelfbooks(m):
    rnd = random.Random(12)
    m.box(DARKW, 1.6, 2.4, .05, 0, 1.2, -.18); m.mirror(lambda: m.box(DARKW, .06, 2.4, .4, .8, 1.2, 0))
    for r in range(6):
        y = .1 + r * .45; m.box(DARKW, 1.66, .04, .4, 0, y, 0)
        if r == 5: break
        x = -.76; m.micro = False
        while x < .7:
            w = rnd.uniform(.04, .09); h = rnd.uniform(.26, .38)
            m.box(M(rnd.choice(['#6a1e1a', '#1e3a2a', '#2a2e4a', '#6a4a2a', '#8a7a5a', '#3a2a20']), .7), w * .95, h, .26, x + w / 2, y + .02 + h / 2, 0)
            x += w
        m.micro = True

@model(.4)
def painting(m):
    m.box(BRASS.tint(.8), 1.3, 1.0, .06, 0, 0, 0, b=.02)
    m.box(M('#6a7a80', .8), 1.1, .8, .07); m.box(M('#4a5a30', .8), 1.1, .3, .072, 0, -.25, 0); m.box(M('#c8b890', .8), 1.1, .12, .072, 0, -.05, 0)
    m.prism(M('#3a4a50', .8), [(-.55, -.1), (-.2, .2), (.1, 0), (.3, .12), (.55, -.1)], .074)

@model(.6)
def globe(m):
    m.lathe(DARKW, [(.25, 0), (.05, .1), (.04, .7), (.1, .75), (0, .76)], n=10); m.ball(M('#b8a070', .5), .28, 0, 1.05, 0, n=16, m=10); m.torus(BRASS, .31, .015, 0, 1.05, 0, rx=90)

@model(.6)
def locker(m):
    for i in range(4):
        m.box(M('#4a5a50', .5, .3, PAINT), .4, 1.9, .5, (i - 1.5) * .41, .95, 0, b=.01); m.box(BLACK, .2, .1, .01, (i - 1.5) * .41, 1.6, .252); m.box(CHROME, .02, .1, .03, (i - 1.5) * .41 + .14, 1.0, .26)

@model(.6)
def coffin(m):
    m.prism(M('#6a6e70', .5, .5, METAL), [(-.25, -1), (.25, -1), (.35, .5), (.22, 1), (-.22, 1), (-.35, .5)], .45, y=.3, plane='xz', b=.03)
    for z in (-.6, .6): m.box(DARKW, .8, .1, .1, 0, .05, z)

@model(1)
def sofa40(m):
    c = M('#5a3a2a', .6)
    m.box(c, 2.0, .4, .9, 0, .3, 0, b=.06, seg=2); m.box(c, 2.0, .6, .25, 0, .7, -.35, b=.08, seg=2)
    m.mirror(lambda: (m.box(c, .25, .6, .9, 1.0, .45, 0, b=.08, seg=2), m.box(c.tint(1.15), .85, .15, .65, .44, .55, .08, b=.06, seg=2)))

@model(.8)
def armchair40(m):
    c = M('#3a4a3a', .8, 0, CLOTH)
    m.box(c, .8, .4, .8, 0, .3, 0, b=.06, seg=2); m.box(c, .8, .7, .2, 0, .75, -.32, b=.08, seg=2); m.mirror(lambda: m.box(c, .18, .55, .8, .4, .45, 0, b=.07, seg=2))

@model(.6)
def roundtable(m):
    m.lathe(WHITE, [(.78, .2), (.74, .5), (.72, .76), (0, .77)], n=20); m.lathe(WHITE.tint(.6), [(0, .7), (.77, .2)], n=20)
    m.cyl(GLASSM, .05, .2, 0, .87, 0); m.ball(M('#c03040', .6), .1, 0, 1.02, 0, jit=.3)

@model(.5)
def fireplace(m):
    m.box(M('#cfc8b8', .4, 0, STONE), 2, 1.3, .5, 0, .65, 0, b=.03); m.box(M('#cfc8b8', .4, 0, STONE), 2.2, .1, .65, 0, 1.35, .05, b=.02)
    m.box(BLACK, 1.1, .9, .05, 0, .45, .24); m.box(M('#ff7020', .5, 0, GLOW), .7, .15, .06, 0, .12, .25)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    out, names = args[0], args[1:] or list(REG)
    res = read(out) if args[1:] and os.path.exists(out) else {}   # named models replace their old versions
    for n in names:
        reset(); fn, ao, sharp = REG[n]
        m = Model(n, ao, sharp); m.micro = n not in ('bombe', 'gauges', 'organ', 'computer', 'enigma', 'abacus', 'bottles'); fn(m); m.build(); res[n] = m.export()
        print('MODEL', n, len(res[n]['i']) // 3, flush=True)
    write(res, out)
