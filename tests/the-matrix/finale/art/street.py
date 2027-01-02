"""Chase route: avenue outside the subway, covered passage, street market, side passage and dead-end yard.
blender -b --python tests/the-matrix/finale/art/street.py"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from arch import *
import clutter as C

k = Arch('street', 7164)
for m in ('brick', 'brick2', 'conc', 'asphalt', 'pave', 'plaster', 'block', 'corr', 'shutter', 'rust', 'timber', 'board', 'awning', 'fence', 'grate', 'floor'): k.m(m)
k.m('dbrick', 'brick', '#a09890'); k.m('redf', 'rust', '#d06050')
k.city_mats(); k.m('cloth2', 'cloth', s=3, double=1, sss=0.6); k.m('cobble', tint='#c0c0b8'); k.m('ashlar', tint='#e0dcd0')
k.glow('sodium', '#ffb060', 1); k.glow('bulb', '#ffd8a0', 4); k.glow('tube', '#e0f0e8', 3)
k.col('edgey', '#b8a040', 'matte'); k.col('kerb', '#8a8880', 'matte'); k.glass('glass', '#a8c0b8', 0.2)
CARS = ['#5a6064', '#6a2a24', '#2a3a4a', '#8a8478', '#5a6064', '#2a3a4a']
A = k.anchor
k.fold({'matte': 'semi', 'satin': 'semi', 'metal': 'dull', 'chrome': 'dull'})
k.zone = 'ave'; k.flatcars = True
k.surf_in = {'zone_': {'dcard': 'dgrain', 'dmetal': 'diron', 'dcanvas': 'dmatte'}, 'zone_ave': {'dcard': 'dmatte', 'dgrain': 'dpaint', 'dmetal': 'diron', 'dcanvas': 'dmatte'},
             'zone_gate': {'*': 'dpaint'}, 'proto_stall': {'*': 'dpaint'}, 'prop_fruit': {'*': 'dgrain'}, 'prop_door': {'dmatte': 'dgrain'}}
k.surf_in = dict(sorted(k.surf_in.items(), key=lambda t: -len(t[0])))
k.surf_max = 5
k.lite_cars = lambda p: p[0] > 26 or p[0] < -60
k.bev_where = lambda k, p, s: 0 if k.cur.startswith('proto_stall') else (1.5 if s[0] > .045 and s[1] > .14 and s[2] > .5 and p[1] < 5 and (k.cur != 'static' or -62 < p[0] < 50) else 0)

# ------------------------------------------------------------------ avenue along X
AX0, AX1 = -70, 60
k.floor('asphalt', -200, -7, 200, 7, 0, cell=None)
k.floor('asphalt', AX0, -7, AX1, 7, 0.003, cell=5)
for s in (-1, 1):
    k.floor('pave', -200, min(s * 7, s * 12), 200, max(s * 7, s * 12), 0.12)
    for a, b in ((-200, AX0), (AX1, 200)): k.span('kerb', a, 0, s * 7 - .1, b, 0.13, s * 7 + .1, -1, skip='y')
    with k.own(5 + s): C.kerb(k, 'kerb', (AX0, s * 7), (AX1, s * 7), 0, .13, .2, 2.0)
    k.solid(-200, -1, min(s * 7, s * 12), 200, 0.12, max(s * 7, s * 12), 'concrete', tag='floor')
k.dashes((-200, -0.15), (200, -0.15), gap=0.01, L=20); k.dashes((-200, 0.15), (200, 0.15), gap=0.01, L=20)
for z in (-3.5, 3.5): k.dashes((-200, z), (200, z), mat='paperw')
k.zebra(-14, 0, 3.5, 12, 'z'); k.zebra(30, 0, 3.5, 12, 'z')
for i in range(16): k.fdec(k.pick(['stain0', 'stain1', 'crack', 'manhole', 'puddle']), k.r(AX0, AX1), 0.005, k.r(-6, 6), k.r(1, 3))
for x in range(-60, 60, 20): k.fdec('drain', x, .005, 6.6, .9, roll=0); k.fdec('drain', x + 8, .005, -6.6, .9, roll=0)

# south side blocks
x = -110
for w, h, m in ((30, 22, 'brick'), (24, 30, 'ashlar'), (22, 18, 'brick2'), (30, 26, 'dbrick'), (26, 20, 'brick'), (28, 34, 'conc'), (30, 22, 'brick2'), (30, 26, 'brick')):
    k.fine = 8 if -60 < x < 30 else None
    k.cityblock(x, 12, x + w, 40, h, 'n', m, gaps=[(8, 22)] if x == -56 else (), cheap=x < -80 or x > 50); x += w
# north side, split by the market passage at x 7..13
MX0, MX1 = 7.0, 13.0
x = -110
for w, h, m in ((30, 26, 'conc'), (28, 20, 'brick'), (26, 32, 'brick2'), (21, 16, 'ashlar')):
    k.fine = 8 if -60 < x < 30 else None
    k.cityblock(x, -40, x + w, -12, h, 's', m, cheap=x < -80 or x > 50); x += w
k.fine = None
# x == -5 here
k.zone = 'gate'
# the market block: buff brick and concrete with red-framed windows and a covered passage
k.span('brick2', -5, 0, -26, MX0, 12, -12, skip='yY'); k.span('brick2', MX1, 0, -26, 25, 12, -12, skip='yY'); k.span('conc', MX0, 4.2, -26, MX1, 12, -12)
k.solid(-5, 0, -26, MX0, 12, -12, 'brick'); k.solid(MX1, 0, -26, 25, 12, -12, 'brick'); k.solid(MX0, 4.2, -26, MX1, 12, -12, 'concrete', tag='ceiling')
k.floor('roof', -5, -26, 25, -12, 12)
for a, b in (((-5, -12), (25, -12)), ((25, -26), (-5, -26))):
    with k.face(a, b):
        cu = (10 - a[0]) if b[0] > a[0] else (a[0] - 10)
        for u0, u1 in ((0, cu - 3), (cu + 3, 30)):
            k.panel('conc', u0, 3.6, u1, 12, 0.02)
            for i in range(int((u1 - u0) / 4)):
                u = u0 + 2 + i * 4
                for y in (5.2, 8.6):
                    k.fwin(u, 3.0, y, y + 2.2, k.pick(['win1', 'win4', 'win3']), 'red', 'conc')
                    for j in (1, 2): k.span('red', u - 1.5 + j - .04, y, 0, u - 1.5 + j + .04, y + 2.2, .06, skip='zyY')
                k.fwin(u, 2.6, 1.0, 3.0, 'win4', 'red', 'conc')
                for j in range(7): k.span('iron', u - 1.2 + j * .4, 1.0, .1, u - 1.17 + j * .4, 3.0, .13, skip='zyY')
        k.span('conc', cu - 3.4, 3.6, 0, cu + 3.4, 4.6, .5, .03); k.sgn('market', (cu, 4.1, .5), 4.6, .9)
        k.span('conc', 0, 11.6, 0, 30, 12.2, .4, skip='z')
        k.grime(30, 4, 12, 6, ('leak0', 'leak1'), z=.03, s=(2, 4))
k.floor('floor', MX0, -26, MX1, -12, 0.12, cell=2); k.solid(MX0, -1, -26, MX1, 0.12, -12, 'concrete', tag='floor')
for z in (-15, -19, -23): k.batten((10, 4.15, z), PI / 2, 1.5)
k.lamp((10, 3.6, -19), '#e0f0e8', 14, 12)
for i in range(6):
    k.sgn(f'poster{i}', (MX0 + .01, 1.8, -14 - i * 2), .9, yaw=PI / 2); k.dec(f'tag{i}', (MX1 - .01, 1.6 + (i % 2) * .5, -14 - i * 2.1), 1.6, yaw=-PI / 2)
k.zone = 'ave'
x = 25
for w, h, m in ((30, 24, 'dbrick'), (28, 30, 'conc'), (30, 20, 'brick')): k.cityblock(x, -40, x + w, -12, h, 's', m, cheap=x < -80 or x > 50); x += w
k.solid(AX0 - 1, 0, -12, AX0, 10, 12, clip=True); k.solid(AX1, 0, -12, AX1 + 1, 10, 12, clip=True)

# subway exit on the south sidewalk
with k.at(-52, 0.12, 10.6):
    k.span('void', -2.5, 0, -1.0, 2.5, .01, 1.0, skip='y')
    for i in range(6): k.box('dgrey', (-2.3 + i * .3, .012 + 0, 0), (.28, .01, 1.9), skip='y')
    k.rail('green', [(-2.5, 0, -1.1), (2.5, 0, -1.1), (2.5, 0, 1.1), (-2.5, 0, 1.1)], 1.05, .03, 1.25, 1, .2, col=True)
    for z in (-1.1, 1.1): k.cyl('green', (-2.5, 0, z), (-2.5, 2.4, z), .04, n=6); k.ball('bulb', (-2.5, 2.5, z), .14, 8)
    k.box('black', (-2.5, 2.1, 0), (.06, .4, 2.0)); k.sgn('station', (-2.54, 2.1, 0), 1.95, .3, -PI / 2, mat='dim')
A('start', -55.5, .12, 10.4, PI / 2)
# the corner where the phone is snatched: recessed doorway and mural on the buff block (x -56..-34)
with k.face((-34, 12), (-56, 12)):
    k.panel('brick2', 8, 0, 22, 4.2, 0.3)
    k.span('brick2', 8, 0, 0, 22, 4.2, .3, skip='zZy')
    k.dec('graf1', (11.5, 2.0, .31), 5.0); k.dec('graf3', (19.5, 2.2, .31), 3.6)
    k.span('dgrey', 14.6, 0, .3, 16.8, 2.9, .34, skip='z'); k.sgn('door1', (15.7, 1.3, .35), 1.3, 2.5); k.span('conc', 14.4, 2.9, .3, 17, 3.2, .7)
    for u in (14.6, 16.35): k.span('conc', u, 0, .3, u + .45, 2.9, .55, skip='zyY')
    k.span('conc', 14.3, 3.2, .3, 17.1, 3.3, .8, -1, skip='z'); k.span('conc', 8, 0, .3, 14.6, .5, .36, -1, skip='zy'); k.span('conc', 16.8, 0, .3, 22, .5, .36, -1, skip='zy')
    k.box('steel', (16.2, 1.2, .4), (.03, .2, .05), -1)
k.mailbox((-40, .12, 7.7), 0); k.solid(-40.3, 0, 7.4, -39.7, 1.4, 8, 'metal')
A('suit', -44, .12, 9.6, -PI / 2); A('corner', -30, .12, 9.5, PI / 2); A('cross', -14, 0, 0, PI / 2); A('gate', 10, .12, -9.5, PI); A('passage', 10, .12, -20, PI)

# street furniture and traffic
for x in range(-64, 60, 24):
    k.streetlamp((x, .12, 7.6), PI); k.streetlamp((x + 12, .12, -7.6), 0)
k.trafficlight((-17, .12, 7.5), PI); k.trafficlight((33, .12, -7.5), 0)
k.hydrant((-24, .12, 7.6)); k.hydrant((0, .12, -7.6)); k.bin((-36, .12, 7.8)); k.bin((20, .12, -7.8))
k.booth((40, .12, 11), PI)
for i, x in enumerate((-62, -46, -34, -24, -4, 6, 18, 40, 50)):
    if i % 3 != 1: k.place_car((x, 0, 5.6), PI / 2, 'van' if i == 4 else 'sedan', CARS[i % 6])
for i, x in enumerate((-58, -44, -30, -22, -2, 22, 42, 52)):
    if i % 3 != 2: k.place_car((x, 0, -5.6), -PI / 2, 'taxi' if i == 5 else 'sedan', '#c8a020' if i == 5 else CARS[(i + 2) % 6])
k.place_car((-28, 0, 1.9), PI / 2, 'taxi', '#c8a020'); k.place_car((0, 0, -1.9), -PI / 2, 'bus', '#7c8478'); k.place_car((24, 0, 1.9), PI / 2, 'sedan', '#2a3a4a')
for i in range(10): k.place_car((k.pick([-1, 1]) * k.r(80, 160), 0, k.pick([-5.6, -1.9, 1.9, 5.6])), PI / 2, 'sedan', CARS[i % 6], False)
for x, z in ((-8, 11.3), (44, -11.3), (-60, -11.3)): k.trash((x, .12, z), 3, .5)

k.flatten()
with k.own(7170), k.trimwork():
    # litter in the gutters and a few things tight against the shopfronts
    for i in range(40):
        s = k.pick([-1, 1]); x = k.r(-64, 50); C.scrap(k, (x, .004, s * k.r(6.3, 6.85)), .1) if i % 3 else C.can(k, (x, .004, s * 6.7))
    for i in range(10): C.leaves(k, (k.r(-64, 50), .004, k.pick([-1, 1]) * 6.6), 10, .5)
    for i in range(24): k.fdec(k.pick(['stain0', 'stain1', 'stain2', 'crack2', 'puddle']), k.r(-64, 50), .125, k.pick([-1, 1]) * k.r(7.8, 11.2), k.r(.8, 2))
    for i in range(12): k.fdec(k.pick(['stain1', 'crack2', 'puddle']), k.r(-64, 50), .006, k.r(-6, 6), k.r(1.5, 3))
    keep = C.Keep(k, 2.0, .5).box(-58, 8, -40, 13).box(5, -13, 15, -8).box(-8 - 1.5, 10, -6.5, 12).box(42.5, -12, 45.5, -10)
    small = [(2, .3, C.newsbundle), (2, .35, C.stack), (2, .35, C.flatcard), (1, .35, C.crates)]
    C.along(k, keep, (50, 11.75), (-64, 11.75), .12, small, 9, .05, .8); C.along(k, keep, (-40, -11.75), (50, -11.75), .12, small, 9, .05, .8)
    for x, z in ((-20, 6.6), (-18.5, 6.6), (36, -6.6)): C.cone(k, (x, 0, z))
    for x0, x1, h, s in ((-80, -56, 30, 1), (-56, -34, 18, 1), (-34, -4, 26, 1), (-4, 22, 20, 1), (22, 50, 34, 1), (-80, -52, 20, -1), (-52, -26, 32, -1), (-26, -5, 16, -1), (25, 55, 24, -1)):
        C.roofplant(k, x0 + 3, s * 15, x1 - 3, s * 22, h, 3); C.parapet(k, 'conc', x0, min(s * 12, s * 13), x1, max(s * 12, s * 13), h, .8, sides='n' if s > 0 else 's')
    # covered passage
    k.zone = 'gate'
    for x, sg in ((MX0, 1), (MX1, -1)):
        k.pipe('iron', [(x + sg * .1, 3.7, -12), (x + sg * .1, 3.7, -26)], .06, 6, 3.5); k.span('dgrey', min(x, x + sg * .04), .12, -26, max(x, x + sg * .04), .5, -12, -1, skip='yzZ')
    for z in (-13.5, -17, -21, -24.5): k.span('conc', MX0, 3.9, z - .2, MX1, 4.2, z + .2, -1, skip='YxX')
    for i in range(6): k.fdec(k.pick(['stain0', 'stain1', 'crack2']), k.r(8, 12), .122, k.r(-25, -13), k.r(1, 2))
    for i in range(8): C.scrap(k, (k.pick([7.4, 12.6]) + k.r(-.2, .2), .12, k.r(-25, -13)), .1)
    C.roofplant(k, -2, -22, 22, -16, 12, 3)
# ------------------------------------------------------------------ market
k.zone = 'mkt'
KX0, KX1, KZ0, KZ1, KY = 3.0, 17.0, -96.0, -26.0, 0.12
k.m('mpave', 'cobble', '#c8c8c0')
k.floor('mpave', KX0, KZ0, KX1, KZ1, KY, cell=3); k.solid(KX0 - 2, -1, KZ0 - 2, KX1 + 30, KY, KZ1, 'concrete', tag='floor')
k.block_(KX0 - 20, KZ0 - 20, KX0, KZ1, 0, 16, 'brick', 'e', start=4.5, fh=3.4, bay=3.2)
k.block_(KX0, KZ0 - 20, KX1 + 8, KZ0, 0, 20, 'dbrick', 's', start=4.5, fh=3.4)
# east side has the exit gap at z -86..-82
GZ0, GZ1 = -86.0, -82.0
k.block_(KX1, GZ1, KX1 + 8, KZ1, 0, 14, 'brick2', 'w', start=4.5, fh=3.4, bay=3.2)
k.block_(KX1, KZ0, KX1 + 8, GZ0, 0, 14, 'brick2', 'w', start=4.5, fh=3.4, bay=3.2)
k.span('brick2', KX1, 3.2, GZ0, KX1 + 8, 14, GZ1); k.solid(KX1, 3.2, GZ0, KX1 + 8, 14, GZ1, 'brick', tag='ceiling')
k.floor('floor', KX1, GZ0, KX1 + 8, GZ1, KY + .003)
for a, b in (((KX0, KZ1), (KX0, KZ0)), ((KX1, KZ0), (KX1, GZ0)), ((KX1, GZ1), (KX1, KZ1)), ((KX0, KZ0), (KX1, KZ0))):
    L = math.dist(a, b)
    with k.face(a, b):
        k.skirt(L, KY, 1.0); k.grime(L, 3, 14, int(L / 5), ('leak0', 'leak1'), s=(2, 4))
        u = 4
        while u < L - 3:
            if k.r() < .6:
                k.span('dgrey', u - 1.8, KY, 0, u + 1.8, 3.2, .05, skip='zy'); k.sgn(k.pick(['shop0', 'shop2', 'shop3']), (u, 1.6, .06), 3.4, 2.8, mat='dim')
                k.span('dgrey', u - 1.9, 3.2, 0, u + 1.9, 4.0, .2, skip='z'); k.sgn(k.pick(['fresh', 'fish', 'flowers', 'cjk2', 'noodle', 'bananas']), (u, 3.6, .2), 3.4, .66)
                with k.trimwork():
                    for d in (-1.8, -.05, 1.7): k.span('dgrey', u + d, KY, 0, u + d + .1, 3.2, .2, -1, skip='zyY')
                    k.span('dgrey', u - 2.0, 4.0, 0, u + 2.0, 4.1, .3, -1, skip='z')
            else:
                k.span('shutter', u - 1.6, KY, 0, u + 1.6, 3.0, .06, skip='zy'); k.dec(f'graf{k.rnd.randint(0, 3)}', (u, 1.5, .07), 2.8)
                with k.trimwork():
                    k.span('iron', u - 1.7, 3.0, 0, u + 1.7, 3.3, .3, -1, skip='z')
                    for d in (-1.68, 1.6): k.span('iron', u + d, KY, 0, u + d + .08, 3.0, .14, -1, skip='zyY')
            u += 7
        if L > 30:
            with k.at(L * .4, 0, 0): k.fire_escape(4, 1.1, (4.3, 7.7, 11.1))
with k.face((KX1, GZ0), (KX1, GZ1)):
    k.frame('conc', 2, 4, KY, 3.2, .3, .2, 0); k.box('dgrey', (2, 3.9, .1), (1.2, .45, .1)); k.sgn('exit', (2, 3.9, .15), 1.1, .4, mat='lit')

FRUIT = ['apple', 'orange', 'lemon', 'lime', 'tomato', 'cabbage', 'potato', 'onion', 'plum', 'banana']
AWN = ['#5c8a60', '#a85a50', '#6a7a88', '#b09858', '#5c8a60']


def stall(i, w=3.2):
    """Market stall facing +z, origin at centre of footprint."""
    t = AWN[i % len(AWN)]
    k.box('timber', (0, .78, .2), (w, .06, 1.1)); k.box(k.c(k.pick(['#6a5a48', '#4a5a50', '#7a3a30'])), (0, .4, .74), (w, .76, .03))
    for x in (-w / 2 + .05, w / 2 - .05):
        for z in (-.7, .8): k.box('iron', (x, 1.25 if z < 0 else 1.1, z), (.05, 2.5 if z < 0 else 2.2, .05), skip='y')
    k.add('awning', g_quad(w + .3, 2.3, nx=4), T(0, 2.42, .25) @ R(0, -PI / 2 + .2), tint=t)
    k.add('awning', g_quad(w + .3, .28), T(0, 2.06, 1.38), tint=t)
    k.box('timber', (0, .9, -.3), (w, .2, .5))
    n = 5
    for j in range(n):
        x = -w / 2 + (j + .5) * w / n; f = FRUIT[(i * 3 + j) % len(FRUIT)]
        with k.at(x, .82, .35, pitch=.18): k.crate((0, 0, 0), (.56, .16, .6), 0, 'timberc', f)
        k.crate((x, 1.0, -.35), (.56, .16, .45), 0, 'card2', FRUIT[(i * 3 + j + 4) % len(FRUIT)])
        if j % 2 == 0: k.sgn(f'price{(i + j) % 4}', (x, 1.12, .7), .2, .15, pitch=-.3)
    for j in range(3):   # hanging nets of fruit
        x = -w / 2 + .5 + j * (w - 1) / 2; c = k.c(['#d8c030', '#d07a18', '#8a1c14'][(i + j) % 3], 'gloss')
        k.cyl('cable', (x, 2.25, 1.1), (x, 2.0, 1.1), .006, n=3, caps=False)
        for q in range(5): k.ball(c, (x + k.r(-.05, .05), 1.95 - q * .07, 1.1 + k.r(-.05, .05)), .05, 5)
    k.crate((-w / 2 + .4, 0, 1.05), (.6, .3, .4), .1, 'timberc', FRUIT[i % 10]); k.crate((w / 2 - .4, 0, 1.05), (.6, .3, .4), -.1)
    k.crate((w / 2 - .4, .3, 1.05), (.6, .3, .4), .2, 'timberc', FRUIT[(i + 5) % 10])
    for j in range(3): k.box('card2', (-.3 + j * .25, .93, .68), (.16, .26, .1), .01)



def frame(i, w=3.2):
    """The fixed part of a stall, merged into the market."""
    t = AWN[i % len(AWN)]; front = k.c(FRONT[i])
    k.box('timber', (0, .78, .2), (w, .06, 1.1), .012); k.box(front, (0, .4, .74), (w, .76, .03), -1, skip='y')
    with k.trimwork():
        for j in range(1, 6): x = -w / 2 + j * w / 6; k.panel('black', x - .006, .1, x + .006, .66, .757)
        k.box('timberc', (0, .06, .765), (w, .1, .02), -1, skip='zyxX'); k.box('timberc', (0, .7, .765), (w, .08, .02), -1, skip='zxX')
        k.box('iron', (0, 2.26, 1.1), (w, .03, .03), -1, skip='xXY')
    for x in (-w / 2 + .05, w / 2 - .05):
        for z in (-.7, .8): k.box('iron', (x, 1.25 if z < 0 else 1.1, z), (.05, 2.5 if z < 0 else 2.2, .05), -1, skip='yY')
    k.awning(0, w + .3, (2.65, -.88), (2.2, 1.38), t, True, .28, arms=False)
    k.box('timber', (0, .9, -.3), (w, .2, .5), -1, skip='y')
    for j in (0, 2, 4): k.sgn(f'price{(i + j) % 4}', (-w / 2 + (j + .5) * w / 5, 1.12, .7), .2, .15, pitch=-.3)


def goods(i, lod, w=3.2):
    """Crates and produce on a stall, instanced with a near and a far version."""
    n = 5
    for j in range(n):
        x = -w / 2 + (j + .5) * w / n
        with k.at(x, .82, .35, pitch=.18): k.tray((0, 0, 0), (.56, .16, .6), 0, 'timberc', FRUIT[(i * 3 + j) % len(FRUIT)], lod)
        k.tray((x, 1.0, -.35), (.56, .16, .45), 0, 'card2', FRUIT[(i * 3 + j + 4) % len(FRUIT)], lod, back=True)
    for j in range(3):   # hanging nets of fruit
        x = -w / 2 + .5 + j * (w - 1) / 2; c = k.c(['#d8c030', '#d07a18', '#8a1c14'][(i + j) % 3], 'satin')
        if lod: k.lathe(c, [(0, 1.62), (.07, 1.7), (.07, 1.92), (0, 2.0)], (x, 0, 1.1), n=5, hard=None); continue
        k.cyl('cable', (x, 2.25, 1.1), (x, 2.0, 1.1), .006, n=3, caps=False)
        for q in range(5):
            o = (x + k.r(-.05, .05), 1.95 - q * .07, 1.1 + k.r(-.05, .05)); k.add(c, g_lathe([(0, -.05), (.05, -.02), (.05, .02), (0, .05)], 6, hard=None), T(*o) @ R(q))
    k.tray((-w / 2 + .4, 0, 1.05), (.6, .3, .4), .1, 'timberc', FRUIT[i % 10], lod); k.tray((w / 2 - .4, 0, 1.05), (.6, .3, .4), -.1, lod=lod)
    k.tray((w / 2 - .4, .3, 1.05), (.6, .3, .4), .2, 'timberc', FRUIT[(i + 5) % 10], lod)
    if not lod:
        for j in range(3): k.box('card2', (-.3 + j * .25, .93, .68), (.16, .26, .1), skip='y')


FRONT = []
for i in range(3):
    st = k.rnd.getstate(); FRONT.append(k.pick(['#6a5a48', '#4a5a50', '#7a3a30'])); k.rnd.setstate(st)
    with k.ghost(): stall(i)
    with k.own(40 + i):
        with k.proto(f'frame{i}'): frame(i)
        with k.proto(f'stall{i}', noshadow=1): goods(i, 0)
        with k.proto(f'stall{i}_far', noshadow=1): goods(i, 1)


def put(i, x, z, yaw):
    k.inst(f'stall{i % 3}', x, KY, z, yaw); k.inst(f'stall{i % 3}_far', x, KY, z, yaw); k.inst(f'frame{i % 3}', x, KY, z, yaw)
    with k.at(x, KY, z, yaw):
        k.solid(-1.6, 0, -.75, 1.6, 1.1, 1.2, 'wood', tag='cover')
        k.caster(xf(g_box(3.1, .3, 1.3), T(0, .92, .1))); k.caster(xf(g_box(.6, .6, .4), T(1.2, .3, 1.05)))
        for sx in (-1.55, 1.55):
            for sz, h in ((-.7, 2.5), (.8, 2.2)): k.caster(xf(g_box(.05, h, .05, skip='yY'), T(sx, h / 2, sz)))


n = 0
for z in np.arange(-30, -94, -4.6):
    if abs(z + 60.4) > 2: put(n, KX0 + 1.3, z, PI / 2); n += 1
    if not (GZ0 - 3 < z < GZ1 + 3): put(n, KX1 - 1.3, z - 1, -PI / 2); n += 1
# central island splits the lane into two aisles
for j, z in enumerate((-42, -45.6, -49.2, -60, -63.6, -67.2, -70.8)):
    put(n, 9.2, z, -PI / 2); put(n + 2, 10.8, z, PI / 2); n += 1
k.flatten(lambda n: n.startswith('frame'))
# banners
for x, z, s in ((6.8, -40, 'bananas'), (13.2, -55, 'fresh'), (10, -77, 'market'), (10, -34, 'cjk2'), (6.8, -66, 'flowers')):
    k.box('dgrey', (x, 4.2, z), (3.4, .72, .08)); k.sgn(s, (x, 4.2, z + .05), 3.3, .64); k.sgn(s, (x, 4.2, z - .05), 3.3, .64, PI)
    k.wire((KX0, 5.2, z), (KX1, 5.2, z), .6, .015)
# canvas canopies and bunting strung across the lane
for i, z in enumerate((-37, -47, -58, -69, -88)):
    t = ['#b8b0a0', '#8a9a88', '#b09a88', '#a0a8a8', '#b8b0a0'][i]
    P = np.zeros((5, 9, 3))
    for a in range(5):
        for b in range(9):
            u, v = b / 8, a / 4; P[a, b] = (KX0 + (KX1 - KX0) * u, 6.4 - 1.1 * math.sin(u * PI) - .3 * math.sin(v * PI), z - v * 4.5)
    k.add('cloth2', grid(P), tint=t)
for z in (-43, -53, -63, -73, -82):
    P = sag((KX0, 6, z), (KX1, 6, z + 2), 1.2, 24); k.tube('cable', P, .01, n=3, caps=False)
    for j in range(1, 22):
        c = k.c(['#a04840', '#c8c0a8', '#4a7a58', '#b89a48'][j % 4]); p0, p1 = P[j], P[j] + (P[j + 1] - P[j]) * .7
        V = np.array([p0, p1, (p0 + p1) / 2 - (0, .4, 0)]); k.add('cloth2', flat(V, [[0, 1, 2]]), tint=['#c06058', '#e0d8c0', '#6a9a78', '#d8b868'][j % 4])
for z in range(-30, -96, -7):
    P = sag((KX0, 5.5, z), (KX1, 5.5, z - 3), 1.0, 12); k.tube('cable', P, .012, n=3, caps=False)
    for p in P[1:-1]: k.box('bulb', p - (0, .1, 0), (.09, .11, .09), yaw=.7)
    k.data.setdefault('bulbs', []).extend([[round(float(v), 2) for v in p - (0, .1, 0)] for p in P[1:-1:2]])
for z in (-45, -70):
    k.box('red', (KX0 + .9, 6.5, z), (.15, 3.2, 1.0)); k.sgn('cjk1', (KX0 + .9, 6.5, z), .95, 3.1, PI / 2, off=.08)
# breakable produce displays in the aisles
for i, (x, z) in enumerate(((10, -54.6), (10, -37.5), (10, -75), (6.2, -86))):
    A(f'p_fruit{i}', x, KY, z, 0)
    with k.prop(f'fruit{i}'):
        k.crate((0, 0, 0), (.9, .35, .6)); k.crate((0, .35, 0), (.9, .3, .6), .1, 'timberc', 'melon' if i % 2 == 0 else ['orange', 'apple', 'lemon', 'tomato'][i])
        if i % 2 == 0:
            for j in range(4): k.ball(k.c('#2e5a24', 'gloss'), (-.25 + (j % 2) * .5, .78 + (j // 2) * .0, (j // 2) * .25 - .12), (.14, .12, .12), 10)
            k.ball(k.c('#c83a40', 'gloss'), (0, .95, 0), (.13, .07, .12), 10)
# clutter
for i in range(30): k.fdec(k.pick(['stain0', 'stain1', 'litter', 'litter', 'crack2']), k.r(KX0 + 3, KX1 - 3), KY, k.r(KZ0 + 2, KZ1 - 2), k.r(1.2, 2.5))
for i in range(12):
    x = k.pick([9.6, 10.4]); z = k.pick([-51.6, -57.6]) + k.r(-.2, .2)
    if x > 10 and GZ0 - 2 < z < GZ1 + 2: continue
    k.carton((x, KY, z), (.5, .35, .4), open_=True) if i % 2 else k.crate((x, KY, z), (.6, .3, .4), k.r(0, 3))
k.papers(KX0 + 3, KZ0, KX1 - 3, KZ1, KY, 30)
with k.own(7180), k.trimwork():
    # behind and between the stalls, and flat on the cobbles
    for i in range(40): C.scrap(k, (k.r(KX0 + 2.6, KX1 - 2.6), KY, k.r(KZ0 + 1, KZ1 - 1)), .09, k.pick(['paperw', 'card2', k.c('#5a7a3a'), k.c('#7a8a40')]))
    for i in range(14): C.leaves(k, (k.pick([k.r(5.6, 6.4), k.r(13.6, 14.4), k.r(7.6, 8.0)]), KY, k.r(-92, -30)), 8, .4)
    for z in np.arange(-32.3, -92, -4.6):
        if abs(z + 60.4) > 4 and k.r() < .7: k.pick([C.stack, C.crates, C.flatcard])(k, (KX0 + .45, KY, z), PI / 2)
        if not (GZ0 - 4 < z < GZ1 + 4) and k.r() < .7: k.pick([C.stack, C.crates, C.flatcard])(k, (KX1 - .45, KY, z - 1), -PI / 2)
    for z in (-43.8, -47.4, -61.8, -65.4, -69): C.flatcard(k, (10, KY, z), PI / 2)
    for x in (4.0, 5.2, 15.0, 16.2): k.pick([C.stack, C.crates, C.drum])(k, (x, KY, KZ0 + .5), 0)
    for i in range(8): k.fdec('puddle', k.r(KX0 + 3, KX1 - 3), KY + .004, k.r(KZ0 + 3, KZ1 - 3), k.r(1.2, 2.2))
    k.fdec('drain', 7, KY + .005, -50, .8, roll=0); k.fdec('drain', 13, KY + .005, -66, .8, roll=0)
    for a, b in (((KX0, KZ1), (KX0, KZ0)), ((KX1, GZ1), (KX1, KZ1))):
        L = math.dist(a, b)
        with k.face(a, b):
            C.course(k, 'conc', L, 4.2, .16, .1)
            for u in np.arange(7.5, L - 3, 14): C.downpipe(k, u, KY, 13)
    C.roofplant(k, KX0 - 8, KZ0, KX0 - 3, KZ1 - 4, 16, 4); C.roofplant(k, KX1 + 2, GZ1 + 4, KX1 + 6, KZ1 - 4, 14, 4)
A('market_in', 10, KY, -29, PI); A('market_mid', 7.0, KY, -58, PI); A('market_mid2', 13.0, KY, -58, PI); A('market_end', 10, KY, -80, PI)
A('agent_far', 10, KY, -92, 0); A('agent_stall', KX0 + 3.4, KY, -60.4, PI / 2); A('side', 15.8, KY, -84, PI / 2); A('side2', 23.5, KY, -84, PI / 2)
k.batten((21, 3.15, -84), PI / 2); k.lamp((21, 2.8, -84), '#e0f0e8', 8, 9)

# ------------------------------------------------------------------ dead-end yard
k.zone = 'yard'
YX0, YX1, YZ0, YZ1 = KX1 + 8, KX1 + 15, -97.0, -73.0
k.floor('floor', YX0, YZ0, YX1, YZ1, KY + .003, cell=2)
k.block_(YX1, YZ0 - 10, YX1 + 20, YZ1 + 10, 0, 20, 'brick', 'w', start=5, fh=3.4, bay=3.4)
k.block_(YX0, YZ0 - 16, YX1, YZ0, 0, 17, 'block', '')
k.block_(YX0, YZ1, YX1, YZ1 + 20, 0, 16, 'dbrick', 'n', start=5, fh=3.4)
DZ = -78.0   # the door, in the east wall
k.tex('walls', 'walls', alpha='blend', rough=1.0, clamp=1, tint='#b4b0a6')


def mural(i, u, y, w, z=0.0):
    x0, y0 = (i % 2) * .5, (i // 2) * .5
    k.add('walls', g_quad(w, w / 2, (x0 + .002, 1 - y0 - .498, x0 + .498, 1 - y0 - .002)), T(u, y, z + .012), world_uv=False)

YL, YW = YZ1 - YZ0, YX1 - YX0
with k.face((YX1, YZ0), (YX1, YZ1)):
    u = DZ - YZ0
    k.span('void', u - .6, KY, 0, u + .6, KY + 2.3, .02, skip='z')
    k.frame('conc', u, 1.2, KY, KY + 2.3, .2, .35, 0); k.span('conc', u - .9, KY + 2.5, 0, u + .9, KY + 2.7, .6)
    k.box('iron', (u, KY + 3.0, .2), (.3, .15, .3)); k.box('bulb', (u, KY + 2.9, .25), (.15, .06, .15))
    k.skirt(YL, KY, 1.2); k.grime(YL, 0, 18, 12, s=(2, 5))
    k.pipe('rust', [(3, 0, .15), (3, 20, .15)], .08, 6, 3); k.pipe('iron', [(0, 4.2, .15), (YL, 4.2, .15)], .07, 6, 4)
    for i in range(8): k.sgn(f'poster{i}', (6 + (i % 4) * .9 + k.r(-.1, .1), 1.5 + (i // 4) * 1.1, .01 + i * .002), .9, roll=k.r(-.15, .15))
    mural(0, 13.6, 2.0, 7.2); k.dec('graf2', (1.5, 1.7, .01), 2.6); k.dec('tag3', (u + 2.6, 1.6, .01), 2.2); k.dec('tag5', (u - 1.7, 2.9, .01), 1.4)
    with k.at(10, 0, 0): k.fire_escape(4, 1.2, (4.8, 8.2, 11.6, 15))
A('p_door', YX1 - .12, KY, DZ, -PI / 2)
with k.prop('door', swing=-1.5, hinge=[0.58, 0, 0]):
    k.doorleaf(k.c('#6a5440', 'matte'), 1.16, 2.28, .06, True, 'steel')
    k.dec('tag1', (0, 1.5, .045), .9); k.sgn('keepout', (0, 1.9, .045), .3)
k.lamp((YX1 - .8, 3.0, DZ), '#ffd8a0', 8, 8, halo=1.2)
A('door', YX1 - 1.2, KY, DZ, PI / 2); A('yard', YX0 + 3.5, KY, -86, PI / 2); A('yard_end', YX0 + 3.5, KY, -93, 0)
with k.face((YX0, YZ0), (YX1, YZ0)):
    k.boards(YW, KY, 3.6, 'board', .25, post='timber', every=2.4, depth=.05)
    k.span('corr', 0, 3.6, 0, YW, 6, .05, skip='z')
    mural(1, 2.3, 1.9, 4.6, .03); k.dec('condemned', (5.3, 2.8, .03), 2.2)
    for i in range(6): k.sgn(f'poster{(i * 3) % 8}', (4.4 + (i % 3) * .8, 1.2 + (i // 3) * .5, .03 + i * .003), .7, roll=k.r(-.2, .2))
    k.grime(YW, 6, 17, 5, s=(3, 5))
with k.face((YX1, YZ1), (YX0, YZ1)): k.skirt(YW, KY, 1.2); mural(2, 3.5, 2.3, 6.4); k.grime(YW, 0, 14, 5, s=(2, 4))
with k.face((YX0, YZ1), (YX0, YZ0)):
    k.skirt(YZ1 - GZ1, KY, 1.2); mural(1, 4.6, 2.0, 6.4); k.grime(YL, 4, 14, 8, s=(2, 4))
    with k.at(YZ1 - GZ0, 0, 0): k.skirt(GZ0 - YZ0, KY, 1.2); k.dec('tag4', (1.8, 1.6, 0), 2.4); mural(3, 6.4, 1.9, 6.0)
for i in range(7): k.crate((YX0 + .5 + (i % 2) * .1, KY + (i // 4) * .4, YZ0 + 1 + (i % 4) * .7), (.7, .4, .5), PI / 2 + k.r(-.2, .2))
k.solid(YX0, KY, YZ0 + .5, YX0 + .9, 1, YZ0 + 3.6, 'wood', tag='cover')
k.pallet((YX0 + 4, KY, YZ0 + .8), .2); k.pallet((YX0 + 4.1, KY + .14, YZ0 + .8), .3)
k.trash((YX1 - .8, KY, YZ0 + 1), 6, .7); k.trash((YX0 + .8, KY, YZ1 - 1), 6, .7); k.trash((YX1 - .6, KY, -89), 4, .5)
for i in range(5): k.carton((YX1 - .6, KY + (i // 3) * .5, -93 + (i % 3) * .7), (.6, .5, .6), k.r(0, 1), i % 2 == 0)
k.dumpster((YX0 + 4.5, KY, YZ1 - .9), PI); k.bin((YX0 + .5, KY, -79.5)); k.bin((YX0 + .6, KY, -78.7), lid=False)
for i in range(4): k.lathe('black', [(.2, 0), (.31, 0), (.35, .05), (.35, .15), (.31, .2), (.2, .2), (.19, .1), (.2, 0)], (YX0 + 2.2, KY + i * .2, YZ0 + .6), 12, hard=60)
for i in range(10): k.fdec(k.pick(['puddle', 'stain0', 'litter', 'crack']), k.r(YX0 + 1, YX1 - 1), KY + .005, k.r(YZ0 + 1, YZ1 - 1), k.r(1.2, 2.5))
k.wire((YX0, 7, -80), (YX1, 8, -84), 1, .015); k.wire((YX0, 9, -92), (YX1, 8.5, -90), 1, .015)
k.papers(YX0 + 1, YZ0 + 1, YX1 - 1, YZ1 - 1, KY + .005, 14)

with k.own(7190), k.trimwork():
    keep = C.Keep(k, 1.6, .4).path([[23, KY, -84], [28.5, KY, -86], [30.8, KY, -78]], 2.0)
    for p in ((30.2, -76.4), (30.5, -90), (28.8, -90), (26.6, -89.5), (YX0 + 4, YZ0 + .8), (YX0 + 2.2, YZ0 + .6), (YX1 - .8, YZ0 + 1), (YX0 + .8, YZ1 - 1), (YX1 - .6, -89), (YX1 - .6, -92.3), (YX0 + .5, -79)): keep.pt(*p, 1.4)
    C.along(k, keep, (YX0, YZ1), (YX0, GZ1), KY, C.ALLEY, 3, .2, 1); C.along(k, keep, (YX0, GZ0), (YX0, YZ0), KY, C.ALLEY, 3, .2, 1); C.along(k, keep, (YX1, YZ0), (YX1, -80), KY, C.ALLEY, 3, .2, 1)
    C.along(k, keep, (YX0, YZ0), (YX1, YZ0), KY, C.ALLEY, 2.5, .2, 1)
    for i in range(10): C.litter(k, (k.pick([YX0 + .8, YX1 - .8]) + k.r(-.5, .5), KY, k.r(YZ0 + 1, YZ1 - 1)), 2, .5)
    for i in range(6): k.fdec(k.pick(['puddle', 'stain2', 'crack2']), k.r(YX0 + 1, YX1 - 1), KY + .008, k.r(YZ0 + 1, YZ1 - 1), k.r(1, 2))
    with k.face((YX1, YZ0), (YX1, YZ1)):
        C.course(k, 'conc', YL, 4.5, .2, .12); C.cables(k, YL, 4.0, 2, 4); C.meterbox(k, 4.4, 1.3, 4.2); C.grille(k, 22.6, 2.6, .8, .5)
        u = DZ - YZ0; k.span('conc', u - 1.0, KY + 2.7, 0, u + 1.0, KY + 2.8, .7, -1, skip='z')
        for s in (-1, 1): k.box('conc', (u + s * .7, KY + .3, .2), (.3, .4, .4), -1, skip='zy')
        C.chips(k, (u + 1.6, KY, .3), 10, .4)
    with k.face((YX0, YZ1), (YX0, YZ0)): C.downpipe(k, 8.4, KY, 14); C.grille(k, YZ1 - GZ0 + 9.5, 2.8); C.weeds(k, (2, KY, .1)); C.weeds(k, (20, KY, .1))
    with k.face((YX0, YZ0), (YX1, YZ0)): C.downpipe(k, 6.6, 3.6, 17, 'rust')

# ------------------------------------------------------------------ backdrop
k.zone = None
with k.part('skyline', noshadow=1):
    k.skyline(0, -40, 150, 280, 60, 0, (40, 180))
    for x, z, h in ((-60, -70, 50), (-40, -120, 70), (80, -80, 60), (70, -130, 90), (10, -150, 80), (-30, 70, 60), (40, 75, 80), (220, 0, 60), (-220, 0, 70)):
        k.tower(x - 15, z - 15, x + 15, z + 15, h)
    k.floor('asphalt', -400, -400, 400, 400, -.05)

post = k.zones(lambda c, lo, hi: 'ave' if c[2] > -26 else 'mkt', min_cast=0.3, ground=0.3)
if 'noao' in ARGS: k.done(post=post)
else: k.done(ao=k.bake(('static',), 3.0, 0.45, 8), pbits=17, post=post)
