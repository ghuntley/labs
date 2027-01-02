"""Charming's courtyard theatre: tower, clamshell, swamp stump, clouds, serpent, spotlight, capstan, vanity, throne.
blender -b --python tests/shrek-the-third/quest/build/stage.py"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from qb import *
from mathutils import Vector as V, noise

reset(77)
PI = math.pi
OAK, OAKD, GOLD = M('wood', '#7a5434'), M('wood', '#4a3020'), M('gold')
RED, VELV = M('paint', '#8a1e24'), M('velvet', '#8a1a28')


def crownshape(s):
    return [(-s, 0), (s, 0), (s * 1.15, s), (s * .5, s * .5), (0, s * 1.2), (-s * .5, s * .5), (-s * 1.15, s)]


import finale
finale.build()
random.seed(77)

# ---------------------------------------------------------------- hanging cloud flat
for k, (w, seed) in enumerate([(4.0, 1), (5.5, 2)]):
    random.seed(seed)
    m = Model(f'cloud{k}', ground=False, ao=.8, sharp=80)
    CL = M('soft', '#e8e4f0')
    puffs = [(0, 0, 0, w * .16, (1.3, .8, .5))]
    for i in range(11):
        t = (i / 10 - .5) * 2
        puffs.append((t * w * .42, (1 - t * t) * w * .16 * random.uniform(.3, 1.3) - w * .04, random.uniform(-.15, .15), w * (.12 - abs(t) * .04) * random.uniform(.8, 1.25), (1.1, 1, .6)))
    for i in range(5): puffs.append(((i / 4 - .5) * w * .7, -w * .07, 0, w * .1, (1.4, .7, .6)))
    m.sculpt(puffs, CL, res=w * .03, decimate=.5)
random.seed(77)

# ---------------------------------------------------------------- sea serpent puppet (body and head separately)
GRN, BEL = M('paint', '#3a8a6a'), M('paint', '#d8c880')
m = Model('serpent', ao=.6, sharp=70)
pts = [(-2.2 + i * .3, .5 + math.sin(i * .8) * .45, 0) for i in range(10)] + [(1.0, 1.4, 0), (1.2, 2.2, 0)]
m.tube(pts, lambda t: .08 + .3 * math.sin(min(1, t * 1.2) * PI * .7), GRN, seg=10, n=40)
for i in range(2, 11):
    p = pts[i]; m.extrude([(-.15, 0), (.15, 0), (-.1, .4)], .04, p[0], p[1] + .2, 0, M('paint', '#c84a3a'), bev=0)
m.box(3.5, .12, .6, -.6, 0, 0, OAKD)
m = Model('serpenthead', ground=False, ao=.4, sharp=70)
m.sculpt([(0, 0, 0, .38, (1.2, 1, .9)), (.5, -.05, 0, .28, (1.4, .8, .9)), (.3, -.35, 0, .2, (1.6, .5, .8))], GRN, res=.06, decimate=.6)
for s in (-1, 1):
    m.ball(.12, .2, .15, s * .3, M('gloss', '#f8f0d0'), seg=10, rings=6); m.ball(.06, .26, .15, s * .39, 'dark', seg=8, rings=6)
    m.tube([(-.1, .25, s * .18), (-.4, .6, s * .25), (-.7, .7, s * .3)], lambda t: .08 * (1 - t), BEL, seg=6)
for i in range(4): m.lathe([(.04, 0), (0, -.14)][::-1], .45 + i * .12, -.22, (i % 2 - .5) * .3, M('gloss', '#ffffff'), seg=5)

# ---------------------------------------------------------------- spotlight on a yoke, lens toward +Z
m = Model('spotlight', ground=False, ao=.4)
IRON = M('iron', '#3a3a40')
m.cyl(.4, 1.1, 0, 0, -.6, IRON, r2=.48, seg=18, rx=PI / 2)
m.cyl(.43, .04, 0, 0, .5, M('glow', '#fff0c8'), seg=18, rx=PI / 2, bev=0)
m.torus(.47, .05, 0, 0, .52, 'brass', seg=18, tube=6, rx=PI / 2)
for z in (-.4, -.1, .2): m.torus(.44 + z * .06, .03, 0, 0, z, 'brass', seg=18, tube=4, rx=PI / 2)
m.tube([(-.55, 0, 0), (-.6, -.6, 0), (0, -.75, 0), (.6, -.6, 0), (.55, 0, 0)], .05, IRON, seg=6)
m.cyl(.06, 1.0, 0, -1.7, 0, IRON, seg=8)

# ---------------------------------------------------------------- capstan and bellows
m = Model('capstan', ao=.5)
m.lathe([(0, 0), (.7, 0), (.7, .12), (.45, .2), (.38, .6), (.5, 1.0), (.55, 1.1), (.55, 1.25), (0, 1.25)], mat=OAK, seg=16)
m.cyl(.43, .5, 0, .35, 0, 'rope', seg=16)
for i in range(6):
    a = i / 6 * TAU; m.rod((math.sin(a) * .4, 1.17, math.cos(a) * .4), (math.sin(a) * 1.6, 1.17, math.cos(a) * 1.6), .05, mat=OAKD)
m = Model('bellows', ao=.4)
for s in (-1, 1): m.box(.12, .8, 1.4, s * .5, 0, 0, OAKD)
tear = [(math.cos(a) * .6, math.sin(a) * .6 + .3) for a in [PI * i / 10 for i in range(11)]] + [(-.15, -.9), (.15, -.9)]
for i in range(5):
    k = 1 if i in (0, 4) else .92 + (i % 2) * .06
    m.extrude([(x * k, y * k) for x, y in tear], .08 if i in (0, 4) else .14, 0, .8 + i * .13, 0, OAK if i in (0, 4) else M('leather', '#6a3a24'), rx=-PI / 2)
m.rod((0, 1.05, .85), (0, 1.05, 1.5), .12, .05, 'brass'); m.rod((0, 1.4, -.8), (0, 1.6, -1.5), .04, mat=OAKD)

# ---------------------------------------------------------------- conductor's stand and timpani
m = Model('stand', ao=.3)
m.cyl(.25, .04, mat=IRON, seg=12); m.cyl(.025, 1.1, mat=IRON, seg=6)
m.box(.7, .45, .03, 0, 1.05, 0, OAKD, rx=-.5); m.box(.6, .36, .02, 0, 1.1, .04, M('paper', '#8a7c66'), rx=-.5, bev=0)
m = Model('timpani', ao=.4)
m.lathe([(0, .35), (.25, .4), (.45, .6), (.5, .9), (0, .9)], mat='copper', seg=20)
m.cyl(.51, .03, 0, .9, 0, M('leather', '#e0cca8'), seg=20)
for i in range(3):
    a = i / 3 * TAU; m.rod((math.sin(a) * .45, 0, math.cos(a) * .45), (math.sin(a) * .4, .6, math.cos(a) * .4), .025, mat=IRON)

# ---------------------------------------------------------------- dressing room vanity (mirror openings left empty for reflectors)
m = Model('vanity', ao=.5)
CAR = M('carved', '#6a2a24')
m.box(3.6, .1, .9, 0, .82, 0, CAR, bev=.03)
for s in (-1, 1):
    m.box(1.0, .82, .8, s * 1.25, 0, 0, CAR)
    for i in range(3):
        m.box(.85, .2, .04, s * 1.25, .1 + i * .24, .41, M('fine', '#8a3a2a'), bev=.01); m.ball(.03, s * 1.25, .2 + i * .24, .45, GOLD, seg=6, rings=4)
m.box(1.5, .15, .8, 0, .67, 0, CAR)
m.cyl(.06, .03, 0, .64, .3, M('gloss', '#e02020'), seg=10)  # the alarm button


def mirrorframe(w, h):
    m.box(w + .3, h + .3, .06, 0, -.15, -.06, CAR)
    for s in (-1, 1):
        m.box(.14, h + .28, .12, s * (w / 2 + .07), -.14, 0, GOLD, bev=.03)
        for i in range(6): m.ball(.06, s * (w / 2 + .07), .15 + i * (h - .3) / 5, .1, M('glow', '#ffd890'), seg=8, rings=6)
    for y in (-.14, h): m.box(w + .28, .14, .12, 0, y, 0, GOLD, bev=.03)


with m.at(0, 1.1, -.35):
    mirrorframe(1.8, 1.7); m.extrude(crownshape(.4), .08, 0, 1.84, 0, GOLD)
for s in (-1, 1):
    with m.at(s * 1.55, 1.15, -.1, ry=-s * .6): mirrorframe(.9, 1.5)
# clutter on the table
for i in range(9):
    x = random.choice([-1, 1]) * random.uniform(.7, 1.6); z = random.uniform(.05, .35); h = random.uniform(.12, .3)
    c = random.choice(['#e8a0b0', '#a0c0e8', '#e8d080', '#b0e0c0', '#c0a0e0'])
    m.lathe([(0, 0), (.05, 0), (.06, h * .6), (.025, h * .8), (.03, h), (0, h)], x, .92, z, M('gloss', c), seg=8)
m.lathe([(0, 0), (.1, 0), (.11, .08), (.08, .1), (0, .1)], -.5, .92, .2, M('soft', '#f0c0d0'), seg=12)

# fairy godmother statuette
m = Model('statuette', ground=False, ao=.15, sharp=70)
m.lathe([(0, 0), (.09, 0), (.09, .03), (.07, .04), (0, .04)], mat=GOLD, seg=14)
m.lathe([(0, .04), (.08, .04), (.05, .14), (.03, .2), (.035, .23), (0, .26)], mat=M('gloss', '#a8c8f0'), seg=14)
m.ball(.035, 0, .28, 0, M('gloss', '#f0d0c0'), seg=10, rings=8); m.ball(.04, 0, .3, -.01, M('gloss', '#f4f4f8'), s=(1, 1.1, 1), seg=10, rings=8)
for s in (-1, 1): m.ball(.06, s * .06, .22, -.04, M('gloss', '#d0f0ff', glow=.4), s=(1, 1.3, .15), seg=8, rings=6, rz=-s * .5)
m.rod((.04, .2, .02), (.09, .32, .05), .005, mat=GOLD)

# throne chair
m = Model('throne', ao=.5)
m.box(.8, .1, .7, 0, .4, 0, GOLD, bev=.03); m.box(.72, .12, .64, 0, .48, 0, VELV, bev=.05, seg=2)
for x in (-.35, .35):
    for z in (-.3, .3): m.lathe([(0, 0), (.05, 0), (.03, .1), (.05, .25), (.04, .4)], x, 0, z, GOLD, seg=8)
    m.box(.08, .06, .6, x * 1.1, .75, 0, GOLD); m.cyl(.03, .3, x * 1.1, .48, .25, GOLD, seg=6)
back = [(.4, 0)] + arc(0, 1.0, .4, 0, PI, 10) + [(-.4, 0)]
m.extrude(back, .1, 0, .45, -.33, GOLD, bev=.03); m.extrude([(x * .8, y * .9 + .08) for x, y in back], .06, 0, .45, -.27, VELV, bev=.02)
m.extrude(crownshape(.2), .06, 0, 1.82, -.33, GOLD)

# chaise longue
m = Model('chaise', ao=.5)
m.box(2.2, .15, .9, 0, .25, 0, GOLD, bev=.04); m.box(2.1, .2, .85, 0, .38, 0, VELV, bev=.08, seg=2)
m.extrude([(-1.1, 0), (1.0, 0), (1.0, .2), (.2, .35), (-.6, .7), (-1.1, .6)], .2, 0, .5, -.35, VELV, bev=.06, seg=2)
m.cyl(.2, .85, -1.0, .65, -.42, VELV, rx=PI / 2)
for x in (-1, 1):
    for z in (-.35, .35): m.lathe([(0, 0), (.04, 0), (.06, .15), (.05, .25)], x, 0, z, GOLD, seg=8)

# costume rack
m = Model('costrack', ao=.4)
for s in (-1, 1): m.cyl(.03, 1.9, s * 1.1, 0, 0, 'brass', seg=6); m.box(.06, .05, .7, s * 1.1, 0, 0, 'brass')
m.rod((-1.1, 1.85, 0), (1.1, 1.85, 0), .025, mat='brass')
for i in range(8):
    c = ['#a02a3a', '#2a4a9a', '#d8a030', '#3a7a4a', '#7a3a8a', '#e8e0d0', '#c05a2a', '#2a7a8a'][i]
    L = random.uniform(.9, 1.5)
    m.lathe([(0, 1.8 - L), (.28, 1.8 - L), (.2, 1.3), (.22, 1.6), (.08, 1.78), (0, 1.8)], -.9 + i * .26, 0, 0, M('velvet', c), seg=10, s=(.45, 1, 1.1), wob=lambda a, h, k: math.sin(a * 6) * .08)

# mannequin
m = Model('mannequin', ao=.3)
m.cyl(.25, .05, mat=OAKD, seg=12); m.cyl(.03, .9, mat=OAKD, seg=6)
m.lathe([(0, .85), (.2, .85), (.15, 1.1), (.22, 1.4), (.2, 1.5), (.06, 1.58), (.06, 1.68), (0, 1.7)], mat=M('cloth', '#d8c8a8'), seg=14, s=(1, 1, .65))
m.lathe([(.45, .3), (.3, .8), (.17, 1.12), (.24, 1.4), (.22, 1.45)], mat=M('brocade', '#a03a5a'), seg=16, s=(1, 1, .8), wob=lambda a, h, k: math.sin(a * 8) * .06)

# ---------------------------------------------------------------- harp and crown for the finale
m = Model('harp', ao=.3)
m.box(.4, .1, .3, mat=GOLD)
m.rod((-.15, .1, 0), (-.15, 1.5, 0), .04, mat=GOLD)
m.beam((.15, .1, 0), (.5, 1.1, 0), .1, .14, M('fine', '#8a4a2a'))
m.tube([(-.15, 1.5, 0), (.1, 1.45, 0), (.3, 1.2, 0), (.52, 1.12, 0)], .04, GOLD)
for i in range(7):
    x = -.08 + i * .08; m.rod((x, .2 + i * .13, 0), (x, 1.45 - i * .05, 0), .005, mat=M('gloss', '#f0f0e0'), seg=4)

# weapon pile
m = Model('weaponpile', ao=.3)
for i in range(16):
    a = random.uniform(0, TAU); r = random.uniform(0, .8); y = .05 + (1 - r) * .3 * random.random()
    with m.at(math.sin(a) * r, y, math.cos(a) * r, ry=random.uniform(0, TAU), rx=PI / 2 + random.uniform(-.3, .3)):
        if i % 3 == 0:
            m.cyl(.025, 1.1, 0, -.5, 0, OAK, seg=6); m.extrude([(0, 0), (.25, -.12), (.28, .1), (.25, .3), (0, .18)], .03, 0, .35, 0, 'steel', bev=.005)
        else:
            m.box(.07, .9, .015, 0, -.3, 0, 'steel', bev=.003); m.box(.28, .04, .05, 0, -.34, 0, 'brass', bev=.005); m.cyl(.022, .18, 0, -.52, 0, 'leather', seg=6)

export('stage')
