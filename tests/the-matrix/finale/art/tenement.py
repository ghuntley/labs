"""Tenement: stairwell, top-floor hall, an old woman's flat and the alley below its fire escape.
blender -b --python tests/the-matrix/finale/art/tenement.py"""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from arch import *
import clutter as C

k = Arch('tenement', 7216)
k.m('plaster', 'paint', '#d8dcae'); k.m('peel'); k.m('paper'); k.m('wood', tint='#c8b8a8'); k.m('lino'); k.m('carpet', tint='#a08070'); k.m('tile'); k.m('conc'); k.m('floor')
k.m('kwall', 'paint', '#c4cc9c'); k.m('swall', 'paint', '#e8e4c8'); k.m('ceil', 'paint', '#d8d8c8'); k.m('sofa', 'cloth', '#6a5a40'); k.m('sofa2', 'cloth', '#5a3a30'); k.m('rugc', 'carpet', '#806050')
k.m('brick'); k.m('brick2'); k.m('dbrick', 'brick', '#a09890'); k.m('asphalt'); k.m('plate'); k.m('grate'); k.m('rust'); k.m('shutter'); k.m('timber'); k.m('fence')
k.city_mats(); k.m('curt', 'cloth', '#8a6a50', double=1, sss=0.6); k.m('curt2', 'cloth', '#c8b890', double=1, sss=0.6)
k.m('cobble', tint='#c8c8c0'); k.m('netc', 'cloth', '#f0ecd8', double=1, sss=0.8, emit_k=0.35)
k.glow('dome', '#fff0c8', 4); k.glow('shade', '#ffc880', 2.5); k.glow('sheer', '#f0f0d8', 1.1, double=1); k.glow('tube', '#f0f8e0', 3); k.glow('bulb', '#ffd8a0', 4)
k.glass('glass', '#a8c0b8', 0.18)
k.col('wains', '#c8c4a8', 'satin'); k.col('wains2', '#b4b094', 'satin'); k.col('dred', '#5a1c18', 'satin'); k.col('ddoor', '#5c5440', 'satin', 'dgrain'); k.col('cab', '#a8a488', 'satin'); k.col('enamel', '#b8b4a0', 'gloss')
A = k.anchor; L = []
k.surf_in = {'outside': {'dgrain': 'dmatte', 'dgloss': 'dsack', 'dmetal': 'diron', 'dcanvas': 'dmatte'}, 'proto_': {'dmatte': 'dpaint', 'diron': 'dmetal'}}
k.surf_max = 7; k.plain_shade = True; k.lite_cars = lambda p: True
# outdoors only the larger edges near the escape and the alley floor are chamfered
k.bev_where = lambda k, p, s: 1 if k.cur != 'outside' else (1.5 if s[0] > .07 and s[1] > .3 and -12 < p[2] < 24 and p[1] < 12 else 0)


def lamp(p, c='#ffe8c0', i=8, r=9, b=0.8, **o):
    k.lamp(p, c, i, r, **o); L.append((p, c, b, r * 1.2))


def dome(x, y, z, i=8, r=9):
    k.cyl('brass', (x, y, z), (x, y - .04, z), .2, n=12); k.lathe('dome', [(0, -.16), (.12, -.13), (.18, -.05), (.18, 0)], (x, y - .03, z), 12)
    lamp((x, y - .4, z), '#ffe8c0', i, r, halo=1.4, hy=.25)


def wainscot(a, b, y, gaps=(), h=1.1):
    Lw = math.dist(a, b)
    with k.face(a, b):
        k.trim('wains', Lw, y, h, .02, gaps, -1); C.skirting(k, 'dwood', Lw, y, gaps, .16, .035)
        u = 0
        for g0, g1 in sorted(gaps) + [(Lw, Lw)]:
            if g0 - u > .02: C.moulding(k, 'wains2', u, g0, y + h - .02, [(0, 0), (.035, 0), (.04, .02), (.06, .04), (.06, .065), (.045, .08), (0, .08)])
            u = max(u, g1)
        n = int(Lw / .8)
        for i in range(n):
            u = (i + .5) * Lw / n
            if any(g0 - .35 < u < g1 + .35 for g0, g1 in gaps): continue
            C.raised(k, 'wains2', u - .3, y + .28, u + .3, y + h - .13, .02, .016, .05)


def closed(a, b, c, y, num=None, mat='ddoor'):
    ax = 0 if abs(b[0] - a[0]) > abs(b[1] - a[1]) else 1; u = abs(c - a[ax])
    with k.face(a, b), k.at(u, y, 0):
        k.frame('wains', 0, 1.0, 0, 2.2, .1, .06, 0)
        k.span(mat, -.5, 0, 0, .5, 2.2, .03, -1, skip='z')
        for (p, q) in ((.25, .95), (1.15, 2.0)):
            for (l, r) in ((-.38, -.06), (.06, .38)): C.raised(k, mat, l, p, r, q, .03, .016, .045)
        k.ball('brass', (.42, 1.0, .09), .03, 8); k.span('brass', .39, .9, .03, .45, 1.1, .036, -1, skip='z'); k.cyl('brass', (.42, 1.0, .03), (.42, 1.0, .08), .012, n=5, caps=False)
        k.span('wains', -.64, 2.3, 0, .64, 2.36, .09, -1, skip='z')
        k.dec('base', (0, .25, .031), 1.0, .5)
        if num: k.sgn(num, (0, 1.65, .05), .14); k.cyl('brass', (0, 1.5, .03), (0, 1.5, .04), .012, n=6); C.doormat(k, (0, 0, .32))


def dress(sides, y, h, n=3):
    for s, (a, b, f) in sides.items():
        Lw = math.dist(a, b)
        with k.face(a, b):
            C.coving(k, 'wains2', Lw, y + h, .14)


# ================================================================== stairwell
SX, SZ0, SZ1, FL = 2.2, -0.5, 9.0, 3.4
TOP = FL * 2; SH = TOP + 3.2
k.m('slab'); k.floor('slab', -SX, SZ0, SX, SZ1, 0, cell=1)
k.solid(-SX - 1, -1, SZ0 - 1, SX + 1, 0, SZ1 + 1, 'tile', tag='floor')
HZ = 7.6; HW = 1.15   # hall centre z and half width
sides = k.room(-SX, SZ0, SX, SZ1, SH, 'swall', None, 'ceil', holes={'e': [(HZ, HW * 2, TOP, TOP + 3.0)]}, cell=1.2)
for f in range(3):
    y = f * FL
    wainscot(*sides['n'][:2], y); wainscot(*sides['w'][:2], y); wainscot(*sides['s'][:2], y, [(SX - .7, SX + .7)] if f == 0 else ())
    wainscot(*sides['e'][:2], y, [(HZ - SZ0 - HW, HZ - SZ0 + HW)] if f == 2 else ())
    for s in 'nw':
        a, b, _ = sides[s]
        with k.face(a, b): k.grime(math.dist(a, b), y + 1.2, y + 3.2, 3, s=(.8, 1.6))
closed(*sides['s'][:2], 0, 0, None, 'dred')
closed(*sides['w'][:2], 7.5, FL, 'n4A'); closed(*sides['w'][:2], 0.7, FL / 2, None, 'green')
with k.face(*sides['n'][:2]):
    for f in range(3): k.window(SX, 1.2, f * FL + 1.4 if f == 0 else f * FL - .3, (f * FL + 1.4 if f == 0 else f * FL - .3) + 1.6, 'wains', None, -0.02, (2, 2), 'wains', glass='sheer')
# flights
R2, RUN, FZ0, FZ1 = FL / 2, 4.2, 2.0, 6.2
for i in range(4):
    y = i * R2; up_n = i % 2 == 0; x = -1.15 if up_n else 1.15
    with k.at(x, y, FZ1 if up_n else FZ0, PI if up_n else 0):
        k.stairs('wood', 2.0, R2, RUN, 10, nose='dwood', solid=False, cmat='wood')
        # a closed string covers the ends of the treads
        k.ext('wains', [(-.02, -.3), (RUN, R2 - .3), (RUN, R2 + .22), (-.02, .22)], .08, (-1.0, 0, 0), plane='zy')
        k.beam('wains2', (-1.0, .24, -.02), (-1.0, R2 + .24, RUN), .11, .04, -1)
        k.ext('dwood', [(0, 0), (RUN, R2), (RUN, R2 + .3), (0, .3)], .03, (.99 if up_n else -.99, 0, 0), plane='zy', b=-1)
    k.rail('iron', [(0, y, FZ1 if up_n else FZ0), (0, y + R2, FZ0 if up_n else FZ1)], .95, .03, 1.4, 0, .14)
    k.tube('dwood', [(0, y + 1.0, FZ1 if up_n else FZ0), (0, y + R2 + 1.0, FZ0 if up_n else FZ1)], .04, n=6)
    ly = y + R2
    z0, z1 = (SZ0, FZ0 + .15) if up_n else (FZ1 - .15, SZ1)
    k.span('wood', -SX, ly - .25, z0, SX, ly, z1); k.floor('ceil', -SX, z0, SX, z1, ly - .26, down=True)
    k.solid(-SX, ly - .3, z0, SX, ly, z1, 'wood', tag='floor')
    dome(0, ly - .26, (z0 + z1) / 2, 7, 8)
    for z in (FZ0, FZ1):
        k.box('dwood', (0, ly + .5, z), (.12, 1.1, .12), .02); k.box('dwood', (0, ly + 1.07, z), (.16, .04, .16), -1); k.ball('dwood', (0, ly + 1.14, z), .05, 8)
k.solid(-.08, 0, FZ0, .08, SH, FZ1, 'metal', clip=True)
k.rail('iron', [(-SX, TOP, FZ1), (0, TOP, FZ1)], 1.0, .03, 1.1, 0, .14, col=True)
dome(0, SH, 4, 10, 12); dome(0, SH, 7.6, 8, 9)
k.fdec('rug', 0, .005, 7.8, 1.6, 1.0, 0, mat='sign')
for i in range(6):
    yy, zz = 1.3 + (i // 3) * .3, 6.8 + (i % 3) * .35; k.box('brass', (SX - .05, yy, zz), (.08, .25, .3)); k.box('black', (SX - .092, yy + .05, zz), (.006, .025, .18), -1, skip='X')
k.span('dwood', SX - .04, 1.1, 6.58, SX, 1.8, 7.72, skip='X')
A('start', 0, 0, 8.0, PI); A('chaser0', 0.6, 0, 8.4, PI)
route = [[0, 0, 8.0], [-1.15, 0, 7.0], [-1.15, R2, 1.0], [1.15, R2, 1.0], [1.15, FL, 7.4], [-1.15, FL, 7.4], [-1.15, FL + R2, 1.0], [1.15, FL + R2, 1.0], [1.15, TOP, 7.6]]

# ================================================================== hall
Y = TOP; HH = 3.0; HX0, HX1 = SX + .2, 26.0; DX = 20.0
k.floor('wood', SX, HZ - HW, HX0, HZ + HW, Y); k.solid(SX - .1, Y - .3, HZ - HW, HX0 + .1, Y, HZ + HW, 'wood', tag='floor')
hs = k.room(HX0, HZ - HW, HX1, HZ + HW, HH, 'plaster', 'wood', 'ceil', Y, {'w': [(HZ, HW * 2, 0, HH)], 'n': [(DX, 1.2, 0, 2.3)], 's': [(DX, 1.2, 0, 2.3)]}, cell=1.0, fmat='wood')
k.span('carpet', HX0, Y, HZ - .6, HX1 - .5, Y + .012, HZ + .6, skip='y'); k.solid(HX0, Y - .3, HZ - HW, HX1, Y, HZ + HW, 'carpet', tag='floor')
for s in 'ns':
    a, b, f = hs[s]; Lw = HX1 - HX0; g = [(f(DX) - .6, f(DX) + .6)]
    wainscot(a, b, Y, g, .95)
    with k.face(a, b):
        k.frame('wains', f(DX), 1.2, Y, Y + 2.3, .1, .06, .2); C.coving(k, 'wains2', Lw, Y + HH, .14)
        k.grime(f(DX) - .8, Y + 1.1, Y + HH - .1, 4, s=(.8, 1.4))
        with k.at(f(DX) + .8, 0, 0): k.grime(Lw - f(DX) - .8, Y + 1.1, Y + HH - .1, 2, s=(.8, 1.5))
for i, x in enumerate((6, 11, 15.5, 24)):
    closed(*hs['n'][:2], x, Y, ['n4A', 'n4B', 'n4C', 'n4D'][i]); closed(*hs['s'][:2], x + 1.5 if x < 20 else 24.5, Y, ['n4C', 'n4D', 'n4A', 'n4B'][i])
with k.face(*hs['e'][:2]):
    k.window(HW, 1.1, Y + .9, Y + 2.5, 'wains', None, -.02, (2, 2), 'wains', glass='sheer'); k.sgn('exitr', (HW, Y + 2.75, .02), .4, mat='lit')
lamp((HX1 - .8, Y + 1.8, HZ), '#f0f0d8', 8, 10, halo=0)
for x in (5, 10.5, 16, 21.5): dome(x, Y + HH, HZ, 7, 8)
for x in (8.5, 13.5):
    with k.face(*hs['n'][:2]): k.span('dwood', x - HX0 - .35, Y + 1.4, 0, x - HX0 + .35, Y + 1.95, .03, skip='z'); k.sgn(f'art{int(x) % 3}', (x - HX0, Y + 1.675, .03), .6, .46)
A('hall', 4, Y, HZ, PI / 2); A('hall_mid', 12, Y, HZ, PI / 2); A('doors', DX, Y, HZ, PI / 2)
A('left', DX, Y, HZ - .7, PI); A('right', DX, Y, HZ + .7, 0)
route += [[4, Y, HZ], [12, Y, HZ], [DX, Y, HZ]]

# wrong flat: a cramped dark box room
WX0, WX1, WZ0, WZ1 = DX - 1.6, DX + 1.6, HZ - HW - 3.4, HZ - HW - .2
k.room(WX0, WZ0, WX1, WZ1, HH, 'peel', 'wood', 'ceil', Y, {'s': [(DX, 1.2, 0, 2.3)]}, fmat='wood')
k.floor('wood', DX - .6, WZ1, DX + .6, HZ - HW, Y); k.solid(WX0, Y - .3, WZ0, WX1, Y, HZ - HW, 'wood', tag='floor')
for i in range(8): k.carton((k.r(WX0 + .4, WX1 - .4), Y + (i // 5) * .45, WZ0 + .4 + k.r(0, .5)), (.55, .45, .5), k.r(-.3, .3))
k.solid(WX0, Y, WZ0, WX1, Y + 1, WZ0 + 1.1, 'wood')
with k.on('dcanvas'): k.box('cream', (WX0 + .15, Y + 1, WZ1 - 1.2), (.2, 2, 1.3), .05, roll=.1)
k.bulb((DX, Y + HH, WZ0 + 1.6), .4); lamp((DX, Y + 2.4, WZ0 + 1.6), '#ffc890', 4, 6)
A('wrong_in', DX, Y, WZ1 - 1.0, PI)
A('p_doorL', DX, Y, HZ - HW - .1, 0); A('p_doorR', DX, Y, HZ + HW + .1, PI)
for pid, num in (('doorL', 'n4C'), ('doorR', 'n4D')):
    with k.prop(pid, swing=1.7, hinge=[-0.58, 0, 0]): k.doorleaf('ddoor', 1.16, 2.28, .05, True, 'brass', num)

# ================================================================== living room
LX0, LX1, LZ0, LZ1 = 16.0, 23.5, HZ + HW + .2, HZ + HW + 6.2
KZ = LZ0 + 3.6
ls = k.room(LX0, LZ0, LX1, LZ1, HH, 'paper', 'wood', 'ceil', Y, {'n': [(DX, 1.2, 0, 2.3)], 'e': [(KZ, 1.4, 0, 2.3)]}, cell=1.0, fmat='wood')
k.floor('wood', DX - .6, HZ + HW, DX + .6, LZ0, Y); k.solid(LX0, Y - .3, HZ + HW, LX1 + .2, Y, LZ1, 'wood', tag='floor')
dress(ls, Y, HH)
for s, (a, b, f) in ls.items():
    g = [(f(DX) - .6, f(DX) + .6)] if s == 'n' else [(f(KZ) - .7, f(KZ) + .7)] if s == 'e' else []
    with k.face(a, b):
        C.skirting(k, 'dwood', math.dist(a, b), Y, g, .16, .025)
        for g0, g1 in g: k.frame('dwood', (g0 + g1) / 2, g1 - g0, Y, Y + 2.3, .1, .05, .2)
with k.face(*ls['s'][:2]):
    for u in (2.0, 5.5):
        k.panel('sheer', u - .9, Y + .8, u + .9, Y + 2.6, .01); k.frame('wains', u, 1.8, Y + .8, Y + 2.6, .08, .06, 0, True)
        k.span('wains', u - .03, Y + .8, 0, u + .03, Y + 2.6, .04); k.span('wains', u - .9, Y + 1.68, 0, u + .9, Y + 1.73, .04, -1, skip='zxX')
        k.sheet('netc', (u - .9, .08), (u + .9, .08), Y + 2.7, Y + .75, .025, 28, 3, u)
        k.sheet('curt', (u - 1.4, .16), (u - .7, .16), Y + 2.8, Y + .05, .06, 18, 5); k.sheet('curt', (u + .7, .16), (u + 1.4, .16), Y + 2.8, Y + .05, .06, 18, 5, 2)
        k.cyl('brass', (u - 1.5, Y + 2.82, .16), (u + 1.5, Y + 2.82, .16), .015, n=5)
        for s in (-1, 1): k.ball('brass', (u + s * 1.52, Y + 2.82, .16), .035, 6); k.box('brass', (u + s * 1.3, Y + 2.82, .08), (.02, .02, .16), -1)
        C.radiator(k, u, Y, .9, .5)
lamp((LX1 - 2, Y + 1.8, LZ1 - 1), '#f4f4e0', 9, 9, 1.0, halo=0); lamp((LX1 - 5.5, Y + 1.8, LZ1 - 1), '#f4f4e0', 9, 9, 1.0, halo=0)


def sofa(p, yaw, w=2.0, mat='sofa'):
    with k.at(*p, yaw):
        C.cushion(k, mat, (0, .25, 0), (w, .3, .9), .05); C.cushion(k, mat, (0, .65, -.36), (w, .7, .2), .08)
        for s in (-1, 1): C.cushion(k, mat, (s * (w / 2 - .1), .5, 0), (.22, .42, .9), .09)
        n = 3 if w > 1.5 else 1
        for i in range(n):
            cw = (w - .44) / n; x = -(w - .44) / 2 + (i + .5) * cw
            C.cushion(k, mat, (x, .46, .08), (cw - .01, .15, .66), .06, puff=.02); C.cushion(k, mat, (x, .76, -.22), (cw - .02, .46, .14), .06, pitch=-.15, puff=.025)
        for s in (-1, 1):
            for t in (-1, 1): k.box('dwood', (s * (w / 2 - .1), .05, t * .35), (.06, .1, .06))
        k.solid(-w / 2, 0, -.45, w / 2, .9, .45, 'fabric', tag='vault')


sofa((LX0 + .55, Y, LZ0 + 3.2), PI / 2, 2.2); sofa((LX0 + 2.6, Y, LZ1 - .9), PI + .5, 1.0, 'sofa2')
A('granny', LX0 + 2.6, Y, LZ1 - .9, PI + .5)
k.fdec('rug', LX0 + 2.8, Y, LZ0 + 3.2, 3.0, 2.4, 0, mat='sign')
k.table((LX0 + 2.2, Y, LZ0 + 3.2), (1.1, .45, .6), PI / 2)
k.cyl('white', (LX0 + 2.2, Y + .45, LZ0 + 3.0), (LX0 + 2.2, Y + .53, LZ0 + 3.0), .04, n=8); k.box('red', (LX0 + 2.1, Y + .47, LZ0 + 3.4), (.2, .04, .28), yaw=.3)
# TV on the north wall west of the door
with k.at(LX0 + 1.9, Y, LZ0 + .35):
    k.box('dwood', (0, .3, 0), (1.3, .6, .5), .02); k.box('dgrey', (0, .88, 0), (.8, .56, .5), .03); k.sgn('tv', (-.05, .89, .252), .6, .44, mat='lit')
    k.solid(-.65, 0, -.25, .65, 1.1, .25, 'wood')
lamp((LX0 + 1.9, Y + 1.0, LZ0 + 1.0), '#90b0ff', 3, 5, .3, halo=0, tag='tv')
# floor lamp
with k.at(LX0 + .5, Y, LZ0 + 4.9):
    k.cyl('brass', (0, 0, 0), (0, .03, 0), .16, n=10); k.cyl('brass', (0, 0, 0), (0, 1.4, 0), .015, n=5); k.cyl('shade', (0, 1.35, 0), (0, 1.65, 0), .24, .15, n=12)
lamp((LX0 + .7, Y + 1.6, LZ0 + 4.9), '#ffc080', 6, 7, halo=1.5, hy=-.1)
# sideboard and shelves on the east wall north of the kitchen door
with k.at(LX1 - .3, Y, LZ0 + 1.4, -PI / 2):
    k.box('dwood', (0, .45, 0), (1.8, .9, .5), .02)
    for i in range(3): k.box('timberc', (-.6 + i * .6, .45, .255), (.5, .7, .01))
    k.lathe('blue', [(0, 0), (.08, 0), (.12, .15), (.05, .3), (.07, .36)], (-.5, .9, 0), 10)
    for i in range(5): k.box(k.c(k.pick(['#6a2a24', '#2a4a3a', '#7a6a40'])), (.2 + i * .06, 1.02, 0), (.05, .24, .18))
    k.solid(-.9, 0, -.25, .9, .9, .25, 'wood')
    k.box('dwood', (0, 1.8, -.23), (1.0, .8, .03)); k.sgn('art1', (0, 1.8, -.21), .9, .7)
with k.face(*ls['w'][:2]):
    for u, i in ((2.2, 0), (3.4, 2)): k.span('dwood', u - .4, Y + 1.5, 0, u + .4, Y + 2.15, .03, skip='z'); k.sgn(f'art{i}', (u, Y + 1.82, .03), .7, .55)
    k.cyl('dwood', (4.6, Y + 2.1, 0), (4.6, Y + 2.1, .04), .2, n=14); k.sgn('clock', (4.6, Y + 2.1, .045), .3, .3)
# plant
with k.ghost(), k.at(LX1 - .5, Y, LZ1 - .5):
    for i in range(9): k.ball(k.c('#3a5a2a'), (k.r(-.25, .25), k.r(.5, 1.1), k.r(-.25, .25)), (.08, .3, .03), 6, k.r(0, 3))
with k.own(11): C.houseplant(k, (LX1 - .5, Y, LZ1 - .5), 1.1)
A('living', DX, Y, LZ0 + 1.5, .8); A('kdoor', LX1 - .6, Y, KZ, PI / 2)

# ================================================================== kitchen
KX0, KX1, KZ0, KZ1 = LX1 + .2, LX1 + 5.4, KZ - 2.3, KZ + 2.3
WW = 1.5
ks = k.room(KX0, KZ0, KX1, KZ1, HH, 'kwall', 'lino', 'ceil', Y, {'w': [(KZ, 1.4, 0, 2.3)], 'e': [(KZ, WW, .3, 2.5)]}, depth=.3, cell=.8, fmat='tile')
k.floor('lino', LX1, KZ - .7, KX0, KZ + .7, Y); k.solid(KX0, Y - .3, KZ0, KX1 + .3, Y, KZ1, 'tile', tag='floor')
dress(ks, Y, HH)
with k.face(*ks['e'][:2]):
    u = KZ - KZ0; k.frame('wains', u, WW, Y + .3, Y + 2.5, .1, .05, .3, True)
    k.window(u, WW, Y + 1.9, Y + 2.5, 'wains', None, .15, (2, 1), None, glass='glass')
    k.sheet('curt2', (u - 1.2, .12), (u - .75, .12), Y + 2.7, Y + .9, .05, 14, 5); k.sheet('curt2', (u + .75, .12), (u + 1.1, .12), Y + 2.7, Y + .9, .05, 12, 5, seed=3)
    k.cyl('brass', (u - 1.3, Y + 2.72, .12), (u + 1.2, Y + 2.72, .12), .012, n=5)
lamp((KX1 - .8, Y + 1.8, KZ), '#e8f0e8', 9, 8, 1.0, halo=0)
# counter run on the north wall
with k.at(KX0 + 2.9, Y, KZ0 + .32):
    k.box('cab', (0, .45, 0), (3.6, .9, .6), .01); k.box(k.c('#6a7068', 'gloss'), (0, .92, .02), (3.7, .04, .66), .01)
    k.span('dgrey', -1.78, 0, .3, 1.78, .09, .305, -1, skip='zyY')
    for i in range(6):
        x = -1.5 + i * .6; k.box('wains2', (x, .4, .305), (.56, .58, .02), .008); C.raised(k, 'cab', x - .2, .19, x + .2, .61, .315, .01, .035)
        k.box('wains2', (x, .79, .305), (.56, .15, .02), .008); k.box('steel', (x, .79, .33), (.12, .018, .02), -1); k.box('steel', (x + .22, .58, .33), (.018, .1, .02), -1)
    k.box('steel', (-.6, .945, 0), (.7, .01, .45)); k.floor('dgrey', -.9, -.17, -.3, .17, .952); k.floor('steel', -.62, -.17, -.58, .17, .954)
    k.tube('chrome', [(-.6, .94, -.25), (-.6, 1.2, -.25), (-.6, 1.2, -.1)], .015, n=6)
    k.box('enamel', (.9, .95, 0), (.7, .03, .6))
    for i in range(4): k.cyl('black', (.72 + (i % 2) * .36, .965, -.14 + (i // 2) * .28), (.72 + (i % 2) * .36, .98, -.14 + (i // 2) * .28), .1, n=10)
    k.lathe('red', [(0, 0), (.12, 0), (.12, .14), (.13, .15), (0, .16)], (.72, .98, .14), 12); k.lathe('steel', [(0, 0), (.1, 0), (.09, .15), (.03, .2), (0, .21)], (.1, .94, -.1), 10)
    k.span('tile', -1.8, .94, -.32, 1.8, 1.5, -.3, skip='z')
    k.box('cab', (-.9, 1.95, -.14), (1.8, .75, .34), .01)
    for i in range(3):
        x = -1.5 + i * .6; k.box('wains2', (x, 1.95, .035), (.56, .68, .02), .008); C.raised(k, 'cab', x - .2, 1.7, x + .2, 2.2, .045, .01, .035); k.box('steel', (x + .22, 1.72, .06), (.018, .1, .02), -1)
    k.box('cab', (-.9, 2.35, -.13), (1.86, .05, .38), -1)
    k.box('steel', (.9, 1.8, -.08), (.8, .15, .48), .02); k.box('steel', (.9, 2.43, -.18), (.3, 1.14, .26), -1, skip='zyY'); k.box('black', (.9, 1.723, -.08), (.6, .01, .3), -1, skip='Y')
    k.solid(-1.8, 0, -.3, 1.8, .95, .32, 'wood')
with k.at(KX0 + .5, Y, KZ0 + .4):
    k.box('enamel', (0, .9, -.03), (.75, 1.8, .64), .04); k.box('enamel', (0, .66, .32), (.74, 1.16, .07), .025); k.box('enamel', (0, 1.53, .32), (.74, .53, .07), .025)
    k.box('dgrey', (0, .04, .356), (.6, .05, .005), -1, skip='z'); k.box('grey', (0, 1.25, .352), (.7, .015, .01), -1); k.box('chrome', (.28, 1.0, .38), (.03, .3, .03)); k.box('chrome', (.28, 1.45, .38), (.03, .2, .03))
    k.solid(-.38, 0, -.35, .38, 1.8, .35, 'metal')
# south wall: shelf with tins, rooster plaques, the spot where the knife lands
with k.face(*ks['s'][:2]):
    k.span('dwood', 1.0, Y + 1.75, 0, 3.0, Y + 1.79, .25)
    for u in (1.2, 2.8): k.box('dwood', (u, Y + 1.65, .1), (.03, .2, .2))
    for i in range(9):
        u = 1.15 + i * .21; h = k.r(.1, .2); k.cyl(k.c(k.pick(['#a02a20', '#c8a040', '#d8d0c0', '#4a6a40', '#8a5a30']), 'gloss'), (u, Y + 1.79, .12), (u, Y + 1.79 + h, .12), .06, n=10)
    for u in (3.6, 4.1):   # rooster plaques
        c = k.c('#7a3a20'); k.ball(c, (u, Y + 1.7, .02), (.13, .1, .02), 10); k.ball(c, (u + .1, Y + 1.82, .02), (.05, .06, .02), 8)
        k.ball('red', (u + .1, Y + 1.89, .02), (.03, .025, .02), 6); k.ball(k.c('#3a4a30'), (u - .13, Y + 1.78, .02), (.07, .12, .02), 8)
    k.span('dwood', 1.0, Y, 0, 2.6, Y + .85, .45, .01); k.solid(1.0, Y, 0, 2.6, Y + .85, .45, 'wood')
    k.span('timberc', .97, Y + .85, 0, 2.63, Y + .88, .48, .008, skip='z')
    for i in range(3): u = 1.08 + i * .5; C.raised(k, 'timberc', u, Y + .12, u + .44, Y + .75, .45, .012, .04); k.ball('brass', (u + .38, Y + .62, .475), .015, 6)
    k.grime(5.2, Y + 1, Y + 2.9, 2, ("stain0", "stain1"), s=(.6, 1.0))
k.table((KX0 + 2.6, Y, KZ1 - 1.3), (1.0, .76, .7), 0, 'timberc'); k.chair((KX0 + 1.8, Y, KZ1 - 1.3), PI / 2, 'timberc'); k.chair((KX0 + 3.4, Y, KZ1 - 1.3), -PI / 2 + .3, 'timberc')
k.lathe('white', [(0, 0), (.08, 0), (.14, .08), (.13, .08), (0, .02)], (KX0 + 2.6, Y + .76, KZ1 - 1.3), 10)
for i in range(3): k.ball(k.c('#c87a20', 'gloss'), (KX0 + 2.55 + i * .05, Y + .83, KZ1 - 1.3 + (i % 2) * .06), .04, 6)
k.batten((KX0 + 2.6, Y + HH - .06, KZ), PI / 2, 1.2); lamp((KX0 + 2.6, Y + 2.6, KZ), '#f0f8e0', 7, 8)
A('kitchen', KX0 + 1.2, Y, KZ - .3, PI / 2); A('kagent', KX0 + 1.6, Y, KZ0 + 1.2, .6); A('kwin', KX1 - .8, Y, KZ, PI / 2)
A('p_knife', KX1 - .15, Y + 1.6, KZ + 1.45, PI / 2)
with k.prop('knife'):
    k.ext('chrome', [(0, -.025), (.16, -.02), (.22, .02), (0, .025)], .004, plane='zy'); k.box('black', (0, 0, -.06), (.022, .03, .12), .006)
route += [[DX, Y, LZ0 + 1.5], [LX1 - .6, Y, KZ], [KX0 + 1.2, Y, KZ - .3], [KX1 - .8, Y, KZ]]

# ================================================================== exterior
EX = KX1 + .3; AZ0, AZ1, AX1 = -22.0, 44.0, EX + 7.0
with k.part('outside'):
    hole = [(AZ1 - (KZ + WW / 2), AZ1 - (KZ - WW / 2), Y + .3, Y + 2.5)]
    k.fine = 9.0
    k.facade((EX, AZ1), (EX, AZ0), 0, 17, 'brick2', start=1.0, fh=3.4, bay=3.6, win=(1.2, 1.8), holes=hole, skipw=lambda u, y: abs(u - (AZ1 - KZ)) < 2.2 and abs(y - Y) < 2)
    k.solid(EX - .3, 0, AZ0, EX, 17, KZ - WW / 2, 'brick'); k.solid(EX - .3, 0, KZ + WW / 2, EX, 17, AZ1, 'brick')
    k.solid(EX - .3, 0, KZ - 1, EX, Y, KZ + 1, 'brick'); k.solid(EX - .3, Y + 2.5, KZ - 1, EX, 17, KZ + 1, 'brick')
    k.floor('roof', -10, AZ0, EX, AZ1, 17)
    k.block_(AX1, AZ0 - 10, AX1 + 20, AZ1 + 10, 0, 19, 'brick', 'w', start=4.5, fh=3.4, bay=3.6)
    k.block_(EX, AZ1, AX1, AZ1 + 10, 0, 15, 'dbrick', 'n', start=4.5); k.fine = None
    k.floor('cobble', EX, AZ0, AX1, AZ1, 0, cell=3); k.floor('asphalt', EX, AZ0 - 30, AX1, AZ0, 0, cell=3)
    # fire escape landing with a gap in the rail
    with k.at(EX, Y, KZ, PI / 2):
        k.span('grate', -2.2, -.04, 0, 2.2, 0, 1.6); k.span('iron', -2.2, -.15, 1.55, 2.2, 0, 1.6); k.span('iron', -2.2, -.15, 0, -2.15, 0, 1.6); k.span('iron', 2.15, -.15, 0, 2.2, 0, 1.6)
        k.solid(-2.2, -.2, -.1, 2.2, 0, 1.6, 'metal', tag='floor')
        k.rail('iron', [(-2.2, 0, 0), (-2.2, 0, 1.6), (-.8, 0, 1.6)], 1.0, .025, 1.4, 1, .2, col=True); k.rail('iron', [(.8, 0, 1.6), (2.2, 0, 1.6), (2.2, 0, 0)], 1.0, .025, 1.4, 1, .2, col=True)
        k.panel('fence', -2.2, .1, -.8, .95, 1.6); k.panel('fence', .8, .1, 2.2, .95, 1.6)
        k.solid(-.8, 0, 1.6, .8, 1.2, 1.7, clip=True, id='gap')
        for s in (-1.8, 0, 1.8): k.beam('iron', (s, -1.2, 0), (s, -.1, 1.5), .05)
        k.fire_escape(4.4, 1.4, (3.4, 6.8))
    A('ledge', EX + .9, Y, KZ, PI / 2)
    # heap of rubbish
    HXp, HZp = EX + 3.6, KZ
    g = displace(g_ball(1, 14, 8), .12, 3, 5); k.add('rubber', g, T(HXp, -.2, HZp) @ S(2.2, .8, 2.6))
    for i in range(70):
        a, d = k.r(0, TAU), k.r(0, 2.6) ** 1.0; h = max(0, .55 * (1 - (d / 2.4) ** 2))
        p = (min(AX1 - .4, HXp + math.cos(a) * d), h, HZp + math.sin(a) * d * 1.2)
        if i % 6 == 0: k.carton(p, (k.r(.4, .7), k.r(.3, .5), k.r(.4, .6)), open_=k.r() < .5)
        else: k.bag(p, k.r(.28, .45))
    for i in range(8): k.box(k.pick(['card', 'card2']), (HXp + k.r(-2, 2.5), .03 + k.r(0, .05), HZp + k.r(-3.5, 3.5)), (k.r(.5, 1), .02, k.r(.4, .8)), yaw=k.r(0, 3), roll=k.r(-.1, .1))
    k.fdec('litter', HXp, .01, HZp, 6); k.papers(EX + .5, HZp - 5, AX1 - .5, HZp + 5, 0, 20)
    A('heap', HXp, 0, HZp, PI)
    for a, b in (((EX, AZ1), (EX, AZ0)), ((AX1, AZ0 - 10), (AX1, AZ1 + 10)), ((AX1, AZ1), (EX, AZ1))):
        Lw = math.dist(a, b)
        with k.face(a, b):
            k.skirt(Lw, 0, 1.3); k.grime(Lw, 0, 16, int(Lw / 3), s=(2, 5))
            k.pipe('iron', [(0, 3.4, .14), (Lw, 3.4, .14)], .07, 6, 4)
            u = 4
            while u < Lw - 3:
                r = k.r()
                if r < .35: k.fdoor(u, 0, 1.1, 2.2, k.pick(['door0', 'door1', 'door3'])); k.box('conc', (u, .08, .3), (1.6, .16, .6))
                elif r < .6: k.dec(f'graf{k.rnd.randint(0, 3)}', (u, 1.5, 0), 3.2)
                elif r < .8 and Lw > 10: k.span('shutter', u - 1.3, 0, 0, u + 1.3, 2.7, .05, skip='zy'); k.span('iron', u - 1.4, 2.7, 0, u + 1.4, 3.0, .3)
                else: k.dec(f'tag{k.rnd.randint(0, 5)}', (u, 1.5, 0), 2.2)
                u += k.r(6, 9)
            for i in range(int(Lw / 14)): p = k.r(2, Lw - 2); k.pipe('rust', [(p, 0, .1), (p, 17, .1)], .06, 6, 3)
    with k.face((AX1, AZ0 - 10), (AX1, AZ1 + 10)):
        for p in (22, 60):
            with k.at(p, 0, 0): k.fire_escape(4, 1.2, (4.2, 7.6, 11, 14.4))
    k.dumpster((AX1 - .9, 0, 2), -PI / 2); k.dumpster((EX + .9, 0, -8), PI / 2, 'blue'); k.dumpster((AX1 - .9, 0, 26), -PI / 2)
    for p in ((EX + .7, 6), (AX1 - .7, -4), (EX + .7, 20), (AX1 - .7, -14), (EX + 2, 42.5), (AX1 - 1, 34)): k.trash((p[0], 0, p[1]), 5, .6)
    for p in ((EX + .5, 0), (EX + .5, -.8), (AX1 - .5, 20)): k.bin((p[0], 0, p[1]), lid=k.r() < .5)
    k.pallet((AX1 - .8, 0, -10), 1.5)
    for i in range(14): k.fdec(k.pick(['puddle', 'stain0', 'crack', 'litter']), k.r(EX + 1, AX1 - 1), 0, k.r(AZ0, AZ1 - 2), k.r(1.5, 3))
    for z in (-12, 0, 24, 36): k.wire((EX, 9, z), (AX1, 10, z + 3), .8, .015)
    k.car((EX + 1.6, 0, 32), .1, '#5a5e58', wreck=True)
    # street beyond the mouth
    k.floor('asphalt', EX - 60, AZ0 - 50, AX1 + 60, AZ0 - 10, -.01)
    k.block_(EX - 30, AZ0 - 10, EX, AZ0, 0, 17, 'brick2', 'en', start=4.5)
    k.block_(EX - 60, AZ0 - 70, AX1 + 60, AZ0 - 40, 0, 24, 'conc', 's', start=5)
    for i in range(5): k.place_car((EX - 30 + i * 14, 0, AZ0 - 30 - (i % 2) * 5), PI / 2, 'sedan', ['#5a6064', '#6a2a24', '#2a3a4a'][i % 3], False)
    k.solid(EX, 0, AZ0 - 10.5, AX1, 10, AZ0 - 10, clip=True)
    A('alley1', EX + 3.5, 0, 0, PI); A('alley2', EX + 3.8, 0, -14, PI); A('alley_end', EX + 3.5, 0, AZ0 - 6, PI)
    with k.own(7220), k.sharp():
        keep = C.Keep(k, 1.5, .4).path([[HXp, 0, HZp], [EX + 3.5, 0, 0], [EX + 3.8, 0, -14], [EX + 3.5, 0, AZ0 - 6]], 2.0).pt(HXp, HZp, 4.5).pt(HXp + 2.8, HZp - 5, 1.5)
        for p in ((EX + .7, 6), (AX1 - .7, -4), (EX + .7, 20), (AX1 - .7, -14), (EX + 2, 42.5), (AX1 - 1, 34), (EX + .5, -.4), (AX1 - .5, 20), (AX1 - .8, -10), (EX + 1.6, 32)): keep.pt(*p, 1.3 if p[1] != 32 else 3)
        C.along(k, keep, (EX, 36), (EX, AZ0 + 1), 0, C.ALLEY, 4.5, .25, .8); C.along(k, keep, (AX1, AZ0 + 1), (AX1, 36), 0, C.ALLEY, 4.5, .25, .8)
        for a, b in (((EX, AZ1), (EX, AZ0)), ((AX1, AZ0), (AX1, AZ1))):
            with k.face(a, b):
                C.course(k, 'conc', 66, 3.75, .22, .12); C.course(k, 'conc', 66, 10.55, .18, .1)
                C.cables(k, 66, 3.62, 2, 4.0)
                for u in (14.5, 27, 39.5, 52): C.meterbox(k, u + k.r(-1, 1), 1.3, 3.4)
                for u in (20, 33, 47, 58): C.grille(k, u + k.r(-1, 1), 2.5)
                for u in (24, 44, 60): C.cagelamp(k, u, 2.9)
                for u in (17, 36, 50): C.flyers(k, u, 1.5, 4)
                for i in range(10): C.weeds(k, (k.r(2, 64), 0, .08), 6)
        for i in range(26): C.litter(k, (k.pick([EX + k.r(.3, 1.6), AX1 - k.r(.3, 1.6)]), 0, k.r(AZ0, 30)), 2, .5)
        for i in range(12): k.fdec(k.pick(['puddle', 'puddle', 'stain1', 'stain2']), k.r(EX + 1.5, AX1 - 1.5), .004, k.r(AZ0, 36), k.r(1.2, 2.6))
        k.fdec('manhole', EX + 3.2, .006, -6, .9); k.fdec('drain', EX + 3.5, .006, 4, .9, roll=0)
        # washing strung across the alley
        for z, y in ((-6, 11.5), (28, 10.5)):
            P = sag((EX, y, z), (AX1, y + .4, z + 1), .5, 10); k.tube('cable', P, .01, n=3, caps=False)
            for j in range(1, 8):
                if k.r() < .25: continue
                k.sheet(k.pick(['curt', 'curt2']), (P[j][0], P[j][2]), (P[j + 1][0] - .1, P[j + 1][2]), P[j][1], P[j][1] - k.r(.6, 1.1), .04, 5, 2, j)
        # brackets and a ladder on the escape
        with k.at(EX, Y, KZ, PI / 2):
            for s in (-.8, .8): k.box('iron', (s, .5, 1.6), (.05, 1.0, .05), -1)
            k.span('iron', -2.2, 0, 1.57, -.8, .1, 1.6, -1); k.span('iron', .8, 0, 1.57, 2.2, .1, 1.6, -1)
            for i in range(5): k.span('iron', -2.2 + i * 1.1 - .02, -.12, 0, -2.2 + i * 1.1 + .02, -.04, 1.6, -1)
        C.roofplant(k, EX - 8, AZ0 + 4, EX - 3, AZ1 - 4, 17, 5); C.roofplant(k, AX1 + 3, AZ0, AX1 + 8, AZ1, 19, 5)
        C.parapet(k, 'brick2', EX - 10, AZ0, EX, AZ1, 17, .7, sides='e'); C.parapet(k, 'brick', AX1, AZ0 - 10, AX1 + 10, AZ1 + 10, 19, .7, sides='w')
with k.part('skyline', noshadow=1):
    k.skyline(30, 0, 110, 220, 44, 0, (30, 140)); k.floor('asphalt', -300, -300, 300, 300, -.1)

# ------------------------------------------------------------------ dressing indoors
with k.own(7216):
    # stairwell
    for f in range(3):
        y = f * FL
        for s in 'se':
            a, b, _ = sides[s]
            with k.face(a, b): k.grime(math.dist(a, b), y + 1.3, y + 3.1, 2, ('stain1', 'crack2', 'leak0'), s=(.7, 1.3))
    with k.face(*sides['n'][:2]): C.radiator(k, SX, 0, .8, .6)
    with k.face(*sides['w'][:2]):
        C.extinguisher(k, SZ1 - 5.0, FL + .9); C.flyers(k, SZ1 - 3.6, 1.5, 3)
        k.pipe('iron', [(SZ1 - SZ0 - .12, 0, .12), (SZ1 - SZ0 - .12, SH, .12)], .04, 6, 3.4)
    with k.face(*sides['e'][:2]):
        k.pipe('rust', [(.14, 0, .12), (.14, SH, .12)], .05, 6, 3.4); C.flyers(k, 3.0, FL + 1.5, 3); C.extinguisher(k, 4.6, FL + .9)
    C.stack(k, (1.75, 0, .1), -PI / 2); C.sacks(k, (1.7, 0, 1.3), -PI / 2); C.flatcard(k, (-1.2, 0, .2), 0)
    C.shoes(k, (-1.95, FL, 8.5), PI / 2); C.litter(k, (1.9, FL, 8.6), 3, .2); C.houseplant(k, (1.85, R2, -.15), .8); C.houseplant(k, (-1.85, FL + R2, -.15), .7)
    C.stack(k, (-1.8, TOP, 8.65), PI)
    for i in range(8): k.fdec(k.pick(['stain0', 'stain2', 'crack2']), k.r(-1.5, 1.5), 0, k.r(0, 8), k.r(.8, 1.4))
    # hall: only flat things and wall fittings, the run fills its width
    for s in 'ns':
        a, b, f = hs[s]
        with k.face(a, b):
            C.extinguisher(k, f(9.8 if s == 'n' else 12.6), Y + .95)
            for x in ((4.2, 17.6) if s == 'n' else (5.2, 14.6, 22.4)): C.switch(k, f(x), Y + 1.3)
            k.pipe('iron', [(f(3.0), Y, .1), (f(3.0), Y + HH, .1)], .035, 6)
            for x in (7.6, 13, 22.6): k.dec(k.pick(['stain1', 'crack2']), (f(x), Y + .55, .04), .7, .6)
            C.grille(k, f(18.2 if s == 'n' else 9.8), Y + 2.45, .5, .25)
    with k.face(*hs['e'][:2]): C.radiator(k, HW, Y, .8, .6)
    C.houseplant(k, (HX1 - .35, Y, HZ + .8), .8); C.shoes(k, (6.9, Y, HZ - HW + .2), 0); C.shoes(k, (16.1, Y, HZ + HW - .2), PI)
    for i in range(10): k.fdec(k.pick(['stain0', 'stain1', 'stain2']), k.r(4, 25), Y + .013, HZ + k.r(-.3, .3), k.r(.6, 1.0))
    # box room
    C.crates(k, (WX1 - .4, Y, WZ1 - .8), -PI / 2); C.sacks(k, (WX1 - .45, Y, WZ1 - 1.7), -PI / 2); C.litter(k, (DX - .8, Y, WZ0 + 1.6), 5, .4)
    k.fdec('stain1', DX, Y, WZ0 + 2, 1.8); k.dec('leak0', (WX1, Y + 2.2, WZ0 + 1.6), 1.2, 1.6, -PI / 2)
    # living room
    C.books(k, (LX0 + 2.25, Y + .45, LZ0 + 3.55), 3, lying=True); C.mug(k, (LX0 + 2.05, Y + .45, LZ0 + 2.85), '#8a5a4a')
    with k.at(LX0 + .55, Y, LZ0 + 3.2, PI / 2):
        for s in (-1, 1): C.cushion(k, 'sofa2', (s * .68, .7, -.05), (.36, .34, .12), .05, yaw=-s * .4, pitch=-.25, puff=.04)
    with k.at(LX0 + 1.9, Y, LZ0 + .35):
        for s in (-1, 1): C.raised(k, 'timberc', s * .32 - .28, .08, s * .32 + .28, .52, .25, .012, .04); k.ball('brass', (s * .08, .3, .275), .015, 6)
        for s in (-1, 1): k.cyl('steel', (0, 1.16, -.05), (s * .3, 1.6, -.1), .005, n=3, caps=False)
        k.box('black', (0, .66, .1), (.4, .08, .3), -1); C.books(k, (-.6, .6, 0), 3)
    with k.at(LX1 - .3, Y, LZ0 + 1.4, -PI / 2):
        C.books(k, (-.2, .9, 0), 5); C.jar(k, (.7, .9, .05), .06, .16, '#c8c0a8'); k.box('brass', (-.15, 1.0, .12), (.16, .2, .02), -1, pitch=-.2)
    C.houseplant(k, (LX0 + .45, Y, LZ0 + .5), .9)
    with k.face(*ls['n'][:2]):
        C.switch(k, DX - LX0 + .95, Y + 1.3)
        for u in (5.6, 6.6): k.span('dwood', u - .3, Y + 1.5, 0, u + .3, Y + 2.0, .03, skip='z'); k.sgn(f'art{int(u) % 3}', (u, Y + 1.75, .03), .52, .42)
    for s in 'nsw':
        a, b, _ = ls[s]
        with k.face(a, b): k.grime(math.dist(a, b), Y + 2.1, Y + 2.85, 2, ('stain0', 'stain2'), s=(.5, .7))
    # kitchen
    with k.at(KX0 + 2.9, Y, KZ0 + .32):
        for i in range(4): C.jar(k, (-1.7 + i * .13, .94, -.22), k.r(.035, .05), k.r(.1, .2))
        C.plates(k, (-1.25, .94, .05), 5); C.mug(k, (-.05, .94, .15)); C.mug(k, (.3, .94, .12), '#5a7a6a')
        k.box('timberc', (.35, .95, -.12), (.3, .02, .2), -1, yaw=.2); C.bottle(k, (1.45, .94, -.2), lying=False); C.bottle(k, (1.56, .94, -.18), '#5a3a1a', False); C.jar(k, (1.6, .94, .05), .07, .22, '#d8d0c0')
        k.cyl('steel', (-1.7, 1.45, -.27), (-.1, 1.45, -.27), .008, n=4)
        for i in range(5): x = -1.5 + i * .3; k.cyl('steel', (x, 1.45, -.27), (x, 1.25, -.27), .006, n=3, caps=False); k.ball('steel', (x, 1.22, -.27), (.035, .04, .012), 6)
        k.cyl('dwood', (1.08, 1.0, -.14), (1.08, 1.03, -.14), .13, n=10); k.box('black', (1.08, 1.02, .06), (.03, .02, .18), -1)
        k.dec('scorch', (.9, 1.25, -.298), .9, .6)
        for i in range(3): C.jar(k, (-1.6 + i * .5, 2.375, -.15), .08, .18)
    with k.at(KX0 + .5, Y, KZ0 + .4):
        k.sgn('notice', (-.1, 1.5, .356), .14, roll=.1); k.sgn('price1', (.05, .95, .356), .12, roll=-.1); k.carton((0, 1.8, 0), (.4, .25, .35), .2)
    with k.face(*ks['s'][:2]):
        C.plates(k, (1.4, Y + .88, .22), 4); C.jar(k, (2.0, Y + .88, .2), .07, .2); C.jar(k, (2.2, Y + .88, .15), .06, .16); C.mug(k, (2.4, Y + .88, .3))
        k.span('dwood', 1.0, Y + 2.2, 0, 3.0, Y + 2.24, .22)
        for i in range(7): C.jar(k, (1.2 + i * .27, Y + 2.24, .11), k.r(.04, .07), k.r(.12, .22))
        C.switch(k, .6, Y + 1.3)
    C.mug(k, (KX0 + 2.3, Y + .76, KZ1 - 1.45)); C.plates(k, (KX0 + 2.9, Y + .76, KZ1 - 1.2), 1); k.fdec('news', KX0 + 2.35, Y + .76, KZ1 - 1.15, .25, mat='sign')
    k.lathe('dgrey', [(0, 0), (.14, 0), (.16, .45), (.15, .47), (0, .48)], (KX0 + .25, Y, KZ1 - .3), 10)
    for i in range(5): k.fdec(k.pick(['stain0', 'stain2']), k.r(KX0 + .8, KX1 - .8), Y, k.r(KZ0 + 1, KZ1 - .8), k.r(.6, 1.1))

k.standins({'static': dict(wide=.3, long=2.5), 'outside': dict(wide=.35, long=4, thin=(EX + .05, Y - 2, KZ - 2.5, EX + 2, Y + 1.5, KZ + 2.5))}, ground=.1)
k.extra = {'route': [[round(v, 3) for v in p] for p in route]}
if 'noao' in ARGS: k.done()
else:
    a1 = k.bake(('static',), 1.0, 0.55, 10, L, amb=(0.55, 0.57, 0.5), gain=0.9); a2 = k.bake(('outside',), 2.5, 0.45, 8)
    k.done(ao=lambda n, g: a1(n, g) if n == 'static' else a2(n, g), pbits=16)
