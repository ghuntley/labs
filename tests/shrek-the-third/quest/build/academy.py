"""Worcestershire Academy: school bus, carriages, quintain, locker, hoop, lectern, statue.
blender -b --python tests/shrek-the-third/quest/build/academy.py"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from qb import *
from mathutils import Vector as V

reset(26)
OAK, OAKD, IRON = M('wood', '#7a5434'), M('wood', '#4a3020'), M('iron', '#3a3a3e')
RED, GOLD, BLUE = M('paint', '#9a2a24'), M('gold'), M('paint', '#2a4a8a')


def wheel(m, x, y, z, r, mat=OAK, n=10, w=.1):
    with m.at(x, y, z, rz=math.pi / 2):
        m.torus(r - .05, .05, mat=mat, seg=24, tube=6, s=(1, 1.4, 1))
        m.lathe([(r - .01, -w / 2), (r + .01, -w / 2), (r + .01, w / 2), (r - .01, w / 2)], mat=IRON, seg=24)
        m.cyl(.12, .26, 0, -.13, 0, mat, seg=10)
        for i in range(n):
            a = i / n * TAU; m.beam((0, 0, 0), (math.cos(a) * (r - .06), 0, math.sin(a) * (r - .06)), .05, .05, mat, bev=0)


def shafts(m, z, y=.9, L=2.6):
    for s in (-1, 1): m.tube([(s * .5, y, z), (s * .5, y + .1, z + L * .5), (s * .45, y + .3, z + L)], .04, OAK)


# ---------------------------------------------------------------- school bus wagon, front +Z
m = Model('bus', ao=.8)
YEL, BLK = M('paint', '#e0a020'), M('paint', '#2a2420')
L, W = 6.0, 2.4
m.box(W, .2, L, 0, .8, 0, OAKD)
m.box(W, 1.0, L, 0, 1.0, 0, YEL, bev=.04)
for y in (1.15, 1.6): m.box(W + .04, .1, L + .04, 0, y, 0, BLK, bev=.01)
for i in range(7):
    z = -L / 2 + .1 + i * (L - .2) / 6
    for s in (-1, 1): m.box(.12, 1.0, .14, s * (W / 2 - .06), 2.0, z, YEL)
for s in (-1, 1):
    m.box(.03, .9, L - .3, s * (W / 2 - .1), 2.05, 0, M('glass', '#40505a'), bev=0)
    m.box(W - .3, .9, .03, 0, 2.05, s * (L / 2 - .1), M('glass', '#40505a'), bev=0)
m.loft([[(math.cos(math.pi * i / 10) * (W / 2 + .1), 3.0 + math.sin(math.pi * i / 10) * .55, z) for i in range(11)] for z in (-L / 2 - .1, L / 2 + .1)], YEL)
for z in (-2, 0, 2): m.tube([(math.cos(math.pi * i / 10) * (W / 2 + .12), 3.0 + math.sin(math.pi * i / 10) * .57, z) for i in range(11)], .04, BLK, seg=5)
m.box(1.6, .4, .06, 0, 3.05, L / 2 + .12, BLK)
m.text('SCHOOL', .26, .03, 0, 3.25, L / 2 + .16, YEL)
m.box(W * .8, .8, 1.2, 0, 1.0, L / 2 + .6, YEL, bev=.08, seg=2, taper=(.9, .9))
for s in (-1, 1):
    m.cyl(.16, .1, s * .6, 1.5, L / 2 + 1.2, M('lamp'), rx=math.pi / 2)
    wheel(m, s * (W / 2 + .1), .7, -1.9, .7); wheel(m, s * (W / 2 + .1), .55, 2.2, .55)
m.extrude([(math.cos(TAU * i / 8 + TAU / 16) * .3, math.sin(TAU * i / 8 + TAU / 16) * .3) for i in range(8)], .04, W / 2 + .35, 2.0, 1.8, M('paint', '#c02a20'), ry=math.pi / 2)
m.rod((W / 2, 2.0, 1.8), (W / 2 + .35, 2.0, 1.8), .02, mat=IRON)
shafts(m, L / 2 + 1.1)

# ---------------------------------------------------------------- rounded student carriage
def carriage(name, col, col2):
    m = Model(name, ao=.6)
    A, B = M('paint', col), M('paint', col2)
    secs = []
    for k in range(9):
        t = k / 8; z = lerp(-1.5, 1.5, t); e = math.sin(math.pi * (.08 + t * .84)) ** .35
        secs.append([(math.cos(math.pi * i / 12) * .95 * e, .6 + math.sin(math.pi * i / 12) ** .7 * 1.7 * e, z) for i in range(13)])
    m.loft(secs, A, sub=1)
    m.box(1.9, .12, 2.9, 0, .55, 0, OAKD)
    m.loft([[(math.cos(math.pi * i / 12) * .97 * e, .62 + math.sin(math.pi * i / 12) ** .7 * .5, z) for i in range(13)] for z, e in [(-1.45, .75), (0, 1.0), (1.45, .75)]], B)
    for s in (-1, 1):
        for z in (-.6, .5): m.extrude(rrect(.7, .5, .15), .05, s * .86, 1.35, z, M('glass', '#3a4a58'), ry=math.pi / 2, rx=0)
        wheel(m, s * 1.02, .5, -1.0, .5); wheel(m, s * 1.0, .42, 1.05, .42)
    m.extrude(rrect(1.0, .45, .15), .05, 0, 1.4, 1.42, M('glass', '#3a4a58'), rx=-.3)
    m.cyl(.14, .08, 0, 1.1, 1.52, 'brass', rx=math.pi / 2)
    shafts(m, 1.4, .7, 2.2)

carriage('coach1', '#8ab0c8', '#f0ece0'); carriage('coach2', '#b84a3a', '#f0e0c0'); carriage('coach3', '#7a9a5a', '#e8dcc0')

# ---------------------------------------------------------------- quintain
m = Model('quintain', ao=.5)
m.cyl(.12, 2.6, mat=OAKD, seg=10); m.box(1.2, .15, .2, mat=OAKD); m.box(.2, .15, 1.2, mat=OAKD)
m = Model('quintarm', ground=False)
m.box(2.6, .12, .12, 0, -.06, 0, OAK)
m.extrude([(-.4, .4), (.4, .4), (.4, 0), (0, -.5), (-.4, 0)], .06, -1.2, 0, .1, RED, bev=.015)
m.box(.12, .8, .02, -1.2, -.4, .14, GOLD, bev=0); m.box(.7, .12, .02, -1.2, .1, .14, GOLD, bev=0)
m.rod((1.2, 0, 0), (1.2, -.5, 0), .015, mat='rope'); m.ball(.25, 1.2, -.75, 0, 'canvas', s=(1, 1.3, 1))

# ---------------------------------------------------------------- locker and its door
m = Model('locker', ao=.5)
for s in (-1, 1): m.box(.06, 2.4, 1.0, s * .6, 0, 0, OAK)
m.box(1.26, .1, 1.06, 0, 2.4, 0, OAKD); m.box(1.2, .08, 1.0, 0, 0, 0, OAKD); m.box(1.2, 2.4, .05, 0, 0, -.48, OAKD)
m = Model('lockerdoor', ground=False)
m.box(1.14, 2.3, .05, .57, .05, 0, M('paint', '#7a2a24'))
for i in range(4): m.box(.5, .04, .02, .57, 1.8 + i * .1, .03, 'dark', bev=0)
m.box(.06, .2, .06, 1.0, 1.1, .05, 'brass'); m.box(.3, .15, .02, .57, 1.5, .03, 'brass', bev=0)

# ---------------------------------------------------------------- hoop on a post; rim centre at (0, 3.4, 1.3)
m = Model('hoop', ao=.5)
m.box(.3, 4.6, .3, 0, 0, 0, OAKD); m.beam((0, 3.2, 0), (0, 3.9, .8), .15, mat=OAKD); m.beam((0, 4.3, 0), (0, 4.3, .8), .15, mat=OAKD)
m.box(2.0, 1.3, .08, 0, 3.2, .85, M('paint', '#e8dcc0'), bev=.02)
for (w, h, x, y) in [(.7, .05, 0, 3.5), (.7, .05, 0, 4.0), (.05, .55, -.33, 3.5), (.05, .55, .33, 3.5)]: m.box(w, h, .02, x, y, .9, RED, bev=0)
m.torus(.36, .03, 0, 3.45, 1.3, M('iron', '#c0502a'), seg=20, tube=6); m.box(.15, .05, .1, 0, 3.42, .93, IRON)
for i in range(10):
    a = i / 10 * TAU; b = a + .6
    m.rod((math.cos(a) * .36, 3.45, 1.3 + math.sin(a) * .36), (math.cos(b) * .22, 2.95, 1.3 + math.sin(b) * .22), .01, mat='rope', seg=4)
m.torus(.22, .012, 0, 2.95, 1.3, 'rope', seg=12, tube=4)

# ---------------------------------------------------------------- podium
m = Model('podium', ao=.4)
m.box(.8, .1, .6, mat=OAKD); m.box(.6, 1.0, .45, 0, .1, 0, OAK, taper=(1.15, 1.1))
m.box(.9, .06, .65, 0, 1.12, 0, OAKD, rx=-.25)
m.extrude([(-.2, .25), (.2, .25), (.2, 0), (0, -.22), (-.2, 0)], .03, 0, .65, .25, GOLD)

# ---------------------------------------------------------------- founder's statue
m = Model('statue', ao=.6)
ST = M('trim', '#b8b0a0')
m.box(1.8, .4, 1.8, mat='stone'); m.box(1.3, 1.4, 1.3, 0, .4, 0, 'stone'); m.box(1.6, .25, 1.6, 0, 1.8, 0, 'trim')
m.box(.7, .4, .03, 0, .9, .66, 'brass')
with m.at(0, 2.05, 0):
    m.lathe([(0, 0), (.5, 0), (.45, .3), (.32, 1.0), (.3, 1.4), (.36, 1.6), (.15, 1.75), (0, 1.78)], mat=ST, seg=16, wob=lambda a, h, i: math.sin(a * 8) * .06 * max(0, 1 - h))
    m.ball(.2, 0, 1.95, 0, ST, s=(.9, 1.1, 1)); m.lathe([(.14, 1.85), (.05, 1.55), (0, 1.5)][::-1], 0, 0, .12, ST, seg=8)
    m.cyl(.24, .08, 0, 2.1, 0, ST); m.box(.5, .04, .5, 0, 2.18, 0, ST, ry=.7)
    m.tube([(.3, 1.55, 0), (.55, 1.8, .15), (.6, 2.2, .25)], lambda t: .11 - t * .04, ST)
    m.rod((.6, 2.1, .25), (.62, 3.0, .3), .03, mat=ST); m.ball(.08, .62, 3.05, .3, ST)
    m.tube([(-.3, 1.55, 0), (-.42, 1.2, .15), (-.15, 1.2, .35)], .1, ST); m.box(.3, .4, .1, -.1, 1.05, .38, ST)

# ---------------------------------------------------------------- game table for the role players
m = Model('gametable', ao=.4)
m.cyl(.8, .08, 0, .7, 0, OAK, seg=20); m.cyl(.1, .7, mat=OAKD); m.cyl(.4, .08, mat=OAKD)
m.box(.9, .03, .7, 0, .78, 0, M('paint', '#5a7a4a'))
for i in range(8):
    x, z = random.uniform(-.38, .38), random.uniform(-.28, .28)
    m.lathe([(.03, 0), (.03, .02), (.015, .04), (.02, .08), (0, .11)], x, .81, z, M('paint', ['#c02a20', '#2a4ac0', '#e0c040'][i % 3]), seg=6)
m.box(.06, .06, .06, .55, .78, .2, M('gloss', '#f0f0f0'), ry=.4)
for i in range(3):
    a = i / 3 * TAU + .5; m.cyl(.22, .45, math.cos(a) * 1.25, 0, math.sin(a) * 1.25, OAKD, seg=10)

# ---------------------------------------------------------------- megaphone stand and trophy
m = Model('trophy', ao=.2, ground=False)
m.box(.24, .12, .24, mat=OAKD)
m.lathe([(0, .12), (.08, .12), (.03, .2), (.03, .28), (.14, .4), (.16, .6), (.14, .6), (0, .45)], mat=GOLD, seg=16)
for s in (-1, 1): m.tube([(s * .14, .55, 0), (s * .24, .52, 0), (s * .2, .42, 0), (s * .1, .38, 0)], .015, GOLD)

# bleacher section 6 m wide, rising toward -Z
m = Model('bleacher', ao=.8)
for i in range(5):
    y, z = .45 + i * .45, -i * .8
    m.box(6, .08, .4, 0, y, z, OAK); m.box(6, .05, .5, 0, y - .45 + .02, z + .4, M('worn'))
for x in (-2.8, 0, 2.8):
    m.beam((x, 0, .6), (x, 2.3, -3.5), .12, .16, OAKD); m.box(.14, 3.2, .14, x, 0, -3.5, OAKD); m.box(.14, 1.2, .14, x, 0, -1.6, OAKD)
m.box(6, .1, .1, 0, 3.1, -3.5, OAKD)

export('academy')
