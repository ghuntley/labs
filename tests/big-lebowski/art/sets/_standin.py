"""Rough stand-ins for every set, used until the owner's set is built.
blender -b --python build_sets.py -- _standin"""
from setkit import *
from shared import ANCHORS, LANE, CAMS


def shell(name, W, D, H, cx=0, cz=0, walls=('plaster', '#cfc4ae'), floor=('boards', None), view='suburb', wins=True):
    s = Set(name, len(name)); bounds(s, W, D, cx, cz); s.meta.update(H=H, vb=[[cx - W / 2, 0, cz - D / 2], [cx + W / 2, H, cz + D / 2]], standin=1)
    if view: s.meta['view'] = view
    s.sub = 1.0 if W * D < 200 else 2.0
    ops = {'n': [win(W * (i + .5) / max(1, int(W / 5)), 1.6, 1.4, .9) for i in range(max(1, int(W / 5)))]} if wins else {}
    R = Room(s, W, D, H, cx, cz); R.shell(walls, floor, ('plaster', '#d8d2c4'), ops, cornice=False); R.fit(ops, light=1.5, rng=9)
    nx, nz = max(1, round(W / 5)), max(1, round(D / 5))
    for i in range(nx):
        for j in range(nz):
            x, z = cx - W / 2 + W * (i + .5) / nx, cz - D / 2 + D * (j + .5) / nz
            ceil_light(s, x, z, H, 1.0, 9)
            if not wins: s.light(x, H * .7, z, power=1.0, rng=10, kind='fill', ch=0)
    s.R_ = R; return s


def block(s, x, z, w, h, d, c='#7a6a58', mat='wood', solid=True):
    s.m(mat, c); s.cbox(x, 0, z, w, h, d)
    if solid: s.solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, h)


def chairs(s, name, keys, prop='wchair'):
    for k in keys:
        v = ANCHORS[name][k]; s.prop(prop, v[0], v[3] if len(v) > 3 else 0, v[1], v[2], solid=False)


def divider(s, x, z0, z1, gap, H=2.6):
    s.m('plaster', '#cfc4ae')
    for a, b in ((z0, gap - .6), (gap + .6, z1)): s.box(x - .06, 0, a, x + .06, H, b); s.solid(x - .06, a, x + .06, b)
    s.box(x - .06, 2.1, gap - .6, x + .06, H, gap + .6)


@reg
def bungalow():
    s = shell('bungalow', 12.5, 5, 2.6, 3.25, 0); divider(s, 3, -2.5, 2.5, 0); divider(s, 7, -2.5, 2.5, 0)
    block(s, -.6, -2.25, 1.8, .95, .45); s.prop('counter', 1.6, 0, -2.15); s.prop('armchair', -2, 0, -1.2, ANCHORS['bungalow']['chair'][2])
    s.prop('sofa', 2.4, 0, .4, W_); s.prop('tv', -2.6, 0, 1.4, E); s.prop('singlebed', 5, 0, -1.3, 0)
    block(s, 8.6, -1.2, .4, .4, .5, '#e8e8e0', 'gloss'); block(s, 8.2, 1.9, 1.7, .5, .8, '#e8e8e0', 'gloss')
    contract(s, ANCHORS['bungalow']); return s


@reg
def alley():
    s = shell('alley', 24, 42, 4.5, .85, -3, ('panel', '#6a4a34'), ('carpet', '#5a2a3a'), None, False)
    p = LANE['pitch']; w = LANE['width'] / 2
    for i in range(LANE['lanes'][0], LANE['lanes'][1] + 1):
        x = i * p; s.m('oak', '#d8b080'); s.box(x - w, 0, -19.3, x + w, .01, 4.6, skip='d')
        s.m('matte', '#202020')
        for g in (-1, 1): s.box(x + g * w, 0, -19.3, x + g * (w + .235), .012, 0, skip='d')
        s.m('glow', '#806848'); s.box(x - .7, 3.6, -18, x + .7, 3.62, 3, skip='t')
    s.m('paint', '#3a4a8a'); s.box(-11, 1.1, -18.2, 12.8, 2.4, -18.1)
    s.m('matte', '#101010'); s.box(-11, 0, -20.5, 12.8, 4, -20.4)
    s.solid(-11, -21, 12.8, 0)
    chairs(s, 'alley', ['score', 'seat1', 'seat2', 'seat3', 'seat4', 'rival1', 'rival2', 'rivalscore'])
    chairs(s, 'alley', ['bar1', 'bar2', 'bar3', 'bar4'], 'stool')
    block(s, -6.9, 12.6, .6, 1.05, 5); block(s, 6, 13.3, 4, 1.0, .6)
    s.meta['clean'] = [[-11, -21, 12.8, 5]]
    contract(s, ANCHORS['alley']); return s


@reg
def manor():
    s = shell('manor', 9, 25, 4.5, 0, 2.5, ('panel', None), ('marble', None), 'garden')
    s.m('panel')
    for a, b in ((-4.5, -1.2), (1.2, 4.5)): s.box(a, 0, -.1, b, 4.5, .1); s.solid(a, -.1, b, .1)
    s.box(-1.2, 3, -.1, 1.2, 4.5, .1)
    with s.at(4.5, 0, -3, ry=W_): fireplace(s, 'georgian', True)
    block(s, 1.5, -6.6, 2.2, .78, 1.0); chairs(s, 'manor', ['guest', 'guest2'], 'gchair'); block(s, 2.6, 1.5, .6, .9, 1.4)
    for i, k in enumerate(['award1', 'award2', 'award3']):
        with s.at(-4.5, 0, ANCHORS['manor'][k][1], ry=E): painting(s, i, 0, 1.7, .9, .7)
    contract(s, ANCHORS['manor']); return s


@reg
def limo():
    s = shell('limo', 1.8, 4.6, 1.5, 0, -.5, ('leather', '#3a3430'), ('carpet', '#2a2a2a'), 'street', False)
    s.m('window', '#101418')
    for g in (-1, 1): s.box(g * .89, .75, -2.4, g * .88, 1.2, 1.5)
    block(s, 0, 1.3, 1.6, .3, .6, '#5a4a40', 'leather', False); block(s, 0, -.7, 1.6, .3, .6, '#5a4a40', 'leather', False)
    contract(s, ANCHORS['limo']); return s


@reg
def loft():
    s = shell('loft', 16, 26, 6, 0, -1, ('brick', None), ('slab', None), 'street')
    s.m('matte', '#e0dcd0'); s.box(-1.8, 0, -8, 1.8, .02, 5, skip='d'); s.m('metal', '#333333'); s.box(-.1, 4.5, -11, .1, 4.7, 7)
    block(s, 7, -2, .7, 1.05, 3); s.prop('tv', 3.6, 0, -7.5, 0, 2.5); chairs(s, 'loft', ['seat1', 'seat2'], 'armchair'); on(s, 'w', 10, 'bookcase')
    contract(s, ANCHORS['loft']); return s


@reg
def diner():
    s = shell('diner', 14, 9, 3.2, 0, .5, ('plaster', '#d8c8a0'), ('checker', None), 'street')
    block(s, 0, -2, 8, 1.0, .7, '#a04030', 'gloss')
    for k in ('stool1', 'stool2', 'stool3'): v = ANCHORS['diner'][k]; s.prop('stool', v[0], 0, v[1], 0, 1.5, solid=False)
    block(s, -2, 3.2, .8, .75, 1.4, '#c8b890', 'gloss'); block(s, -2.9, 3.2, .5, .45, 1.4, '#a04030', 'leather', False); block(s, -1.1, 3.2, .5, .45, 1.4, '#a04030', 'leather', False)
    contract(s, ANCHORS['diner']); return s


@reg
def cabin():
    s = shell('cabin', 1.8, 3.0, 1.4, 0, 0, ('leather', '#5a4a3a'), ('carpet', '#3a3a3a'), 'street', False)
    s.m('window', '#101418')
    for g in (-1, 1): s.box(g * .89, .7, -1.3, g * .88, 1.15, 1.3)
    s.box(-.8, .7, -1.49, .8, 1.2, -1.48); block(s, 0, -1.2, 1.7, .7, .5, '#2a2a2a', 'matte', False)
    contract(s, ANCHORS['cabin'])
    return s


def outside(name, size=200, b=(-60, -60, 60, 60), layers=('asphalt', 'paving', 'slab', 'grass'), **k):
    s = land(name, size, b, layers, len(name), 65, 'summer', standin=1, hills=k.pop('hills', 20), **k); s.shape(lambda x, z: 0 * x); return s


def lamps(s, pts):
    for x, z in pts:
        s.m('metal', '#444444'); s.cyl(x, 0, z, .08, 5); s.m('lamp', '#ffb060'); s.cbox(x, 5, z, .6, .15, .4)
        s.light(x, 4.6, z, '#ffb070', 1.8, 18); s.effect('glow', x, 4.9, z, s=3, i=.7, night=1)


@reg
def court():
    s = outside('court', 220, (-80, -8, 80, 24), ('grass', 'paving', 'asphalt', 'soil'), grass=.5)
    slab(s, -110, 13, 110, 22, 'asphalt'); slab(s, -110, 10.5, 110, 13, 'paving', .02); slab(s, -1, -7, 1, 10.5, 'paving', .02)
    for x, z, r in ((0, -11, 0), (10, -1, W_), (-10, -1, E), (10, 6, W_), (-10, 6, E)):
        with s.at(x, 0, z, ry=r): house(s, 7, 7, 1, 2.8, ('plaster', '#d8c8a8'), ('tiles', None), .4, 3, chim=0)
    for x in range(-70, 80, 14):
        if abs(x) > 15:
            with s.at(x, 0, 4): house(s, 9, 8, 1, 2.8, ('plaster', '#c8b8a0'), ('tiles', None), .4, 3, chim=0)
        with s.at(x, 0, 32, ry=PI): house(s, 9, 8, 1, 2.8, ('plaster', '#b8c0b0'), ('tiles', None), .4, 3, chim=0)
    lamps(s, [(-20, 12.6), (15, 12.6), (40, 12.6)])
    s.paths['road'] = [[-100, 17], [100, 17]]
    contract(s, ANCHORS['court']); return s


@reg
def lot():
    s = outside('lot', 160, (-35, -13, 35, 26), grass=0)
    s.m('plaster', '#c8b8a0'); s.box(-25, 0, -40, 25, 7, -13); s.solid(-25, -40, 25, -13, 7)
    sign(s, 'BOWL', 0, 5.5, -12.9, 0, 8, 2, '#20306a', '#ffd060')
    s.m('paint', '#d8d8d0')
    for i in range(-8, 9): s.box(i * 3 + 2.5, 0, 3.5, i * 3 + 2.6, .01, 8.5, skip='d')
    lamps(s, [(-12, 6), (14, 6), (0, 18)])
    s.paths['road'] = [[-80, 22], [80, 22]]
    contract(s, ANCHORS['lot']); return s


@reg
def grounds():
    s = outside('grounds', 200, (-30, -30, 30, 65), ('grass', 'paving', 'gravel', 'soil'), grass=.6)
    slab(s, -1.2, -20, 1.2, -3, 'paving'); slab(s, 3, -22, 15, -6, 'paving')
    s.m('gloss', '#3a90b0'); s.box(7, 0, -20, 13, .05, -8, skip='d'); s.solid(7, -20, 13, -8, .3)
    s.m('plaster', '#d8ccb0'); s.box(-20, 0, -2, -3, 9, 4); s.box(3, 0, -2, 20, 9, 4); s.box(-3, 4, -2, 3, 9, 4); s.solid(-20, -2, -3, 4, 9); s.solid(3, -2, 20, 4, 9)
    slab(s, -3, 4, 3, 100, 'gravel')
    s.m('stone', '#c8c0b0'); s.cyl(12, 0, 22, 3, .6, 20); s.post(12, 22, 3, .6)
    s.prop('deckchair', 5, 0, -14, E, solid=False)
    woods(s, ['oak', 'sycamore'], 30, ok=lambda x, z: abs(x) > 24)
    s.paths['road'] = [[0, 90], [0, 12]]
    contract(s, ANCHORS['grounds']); return s


def generic_in(name, W=10, D=10, H=3.2):
    s = shell(name, W, D, H)
    A(s, 'start', 0, D / 2 - 1, ry=N); A(s, 'door', 0, D / 2 - .6, ry=N); A(s, 'mid', 0, 0, ry=N)
    A(s, 'a', -.8, 0, .8, 0); A(s, 'b', .8, 0, -.8, 0); A(s, 'c', 0, -1.4, 0, 0); A(s, 'd', 1.6, 1.4, 0, 0)
    seat(s, 'seat1', 'wchair', -2, -2, -1, -2); seat(s, 'seat2', 'wchair', 0, -2.6, -1, -2); seat(s, 'seat3', 'wchair', -2, 0, -1, -1)
    A(s, 'far', 0, -D / 2 + 1, ry=0); A(s, 'left', -W / 2 + 1, 0, ry=W_); A(s, 'right', W / 2 - 1, 0, ry=E)
    return s


def generic_out(name, kind='town'):
    if kind == 'road':
        s = outside(name, 600, (-290, -290, 290, 290), ('soil', 'path', 'sand', 'grass'), grass=.2, hills=50, roadw=9)
        s.ribbon([(0, 320), (0, -320)], 9, 'asphalt'); s.paths['road'] = [[0, 280 - i * 20] for i in range(29)]
        A(s, 'start', 2, 270, ry=N); A(s, 'end', 2, -270, ry=N); A(s, 'mid', 2, 0, ry=N); A(s, 'a', 7, 0, 8, 1); A(s, 'b', 8, 1, 7, 0)
        return s
    if kind == 'wild':
        s = outside(name, 300, (-100, -100, 100, 100), ('sand', 'soil', 'path', 'gravel'), grass=0, hills=60)
        s.paths['road'] = [[0, 90 - i * 10] for i in range(19)]
    else:
        s = outside(name); s.paths['road'] = [[0, 55 - i * 10] for i in range(12)]
        for z in range(-50, 60, 16):
            for g in (-1, 1):
                with s.at(g * 16, 0, z, ry=-g * PI / 2): house(s, 10, 8, 1, 3, ('plaster', '#d0c0a8'), ('tiles', None), .4, 3, chim=0)
        lamps(s, [(-8, -20), (8, 0), (-8, 20)])
    A(s, 'start', 0, 20, ry=N); A(s, 'end', 0, -40, ry=N); A(s, 'mid', 0, 0, ry=N); A(s, 'a', -.8, 0, .8, 0); A(s, 'b', .8, 0, -.8, 0)
    A(s, 'c', 0, -2, 0, 0); A(s, 'car', 4, 5, ry=N)
    return s


IN = ['market', 'doctor', 'theater', 'sellers', 'beachhouse', 'chief', 'mortuary', 'gutterballs', 'dream']
OUT = {'desert': 'wild', 'overcity': 'wild', 'freeway': 'road', 'impound': 'town', 'boulevard': 'road', 'radford': 'town', 'beach': 'wild', 'roadside': 'town', 'cliff': 'wild'}
for _n in IN: SETS[_n] = (lambda n: lambda: generic_in(n))(_n)
for _n, _k in OUT.items(): SETS[_n] = (lambda n, k: lambda: generic_out(n, k))(_n, _k)


def _cams(n, f):
    def build():
        s = f(); b = s.meta['bounds']; cx, cz = (b[0] + b[2]) / 2, (b[1] + b[3]) / 2; w, d = b[2] - b[0], b[3] - b[1]
        for i, c in enumerate(CAMS[n]):
            k = 1 if i % 2 else -1
            if s.indoor: cam(s, c, (cx + k * w * .3, min(1.6, s.meta['H'] - .2), cz + k * d * .4), (cx, 1.0, cz), 55)
            else: cam(s, c, (cx + k * 8, 4, cz + 10), (cx, 1, cz), 55)
        return s
    return build


for _n in CAMS: SETS[_n] = _cams(_n, SETS[_n])
