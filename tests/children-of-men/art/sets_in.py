"""Interior sets."""
import math
import numpy as np
from scene import *
from arch import *
import props as PR

SETS = {}
N, S_, E, W_ = PI, 0, PI / 2, -PI / 2  # facings: N faces -Z


def reg(f): SETS[f.__name__] = f; return f


def face_to(x, z, tx, tz): return math.atan2(tx - x, tz - z)


def A(s, name, x, z, tx=None, tz=None, ry=0, y=0):
    s.anchor(name, x, z, face_to(x, z, tx, tz) if tx is not None else ry, y)


def bounds(s, W, D, cx=0, cz=0): s.meta['bounds'] = [cx - W / 2, cz - D / 2, cx + W / 2, cz + D / 2]


def lamp(s, x, y, z, p=1.0, r=7, c='#ffb878'): s.light(x, y, z, c, p, r)


def pendant(s, x, y, z, H, p=1.0):
    s0 = s.sub; s.sub = 0
    s.m('metal', '#222222'); s.rod((x, y + .2, z), (x, H, z), .008, 4)
    s.m('glow', '#806040'); s.lathe([(.2, y), (.07, y + .22)], 12, x, 0, z); s.lathe([(.07, y + .22), (.2, y)], 12, x, 0, z)
    s.sub = s0; lamp(s, x, y - .1, z, p)


def ceil_light(s, x, z, H, p=1.0, r=8):
    s.m('glow', '#a08060'); s.lathe([(0, H - .15), (.2, H - .08), (.22, H)], 12, x, 0, z); lamp(s, x, H - .4, z, p, r)


# ------------------------------------------------------------------ St John Street
@reg
def study():
    """Theo's attic study."""
    s = Set('study', 3); W, D, H = 4.6, 5.2, 3.0; bounds(s, W, D)
    R = Room(s, W, D, H)
    ops = {'n': [dict(x=W / 2, y=.9, w=1.3, h=1.5)], 's': [dict(x=1.0, w=.9, h=2.05, d=dict(c='#d8d0c0', mat='paint'))]}
    R.shell(('plaster', '#cfc6b0'), ('boards', None), ('plaster', '#d8d2c4'), ops, cornice=False, skirt='#b8b0a0')
    R.fit(ops, light=1.6, rng=7, cols=3, rows=4)
    # sloping ceiling
    s.m('plaster', '#d0cabb')
    for sg in (-1, 1): s.face([(sg * W / 2, 1.9, -D / 2), (sg * W / 2, 1.9, D / 2), (sg * (W / 2 - 1.1), H, D / 2), (sg * (W / 2 - 1.1), H, -D / 2)], (-sg, -1, 0))
    beams(s, 2.4, D, H, 3)
    with R.on('e', 2.4): fireplace(s, 'iron', True, '#1c1c1c', 1.2)
    with R.side('w'): shelves(s, .6, 3.4, 1.85)
    s.prop('desk2', 0, 0, -1.75, 0); s.prop('wchair', .1, 0, -1.05, PI + .2)
    s.prop('notebook', 0, .775, -1.65, .1); s.prop('radio', -.5, .775, -1.95, .3); s.prop('desklamp', .5, .775, -1.95, -.4); s.prop('bookstack', .55, .775, -1.6)
    s.prop('mug', -.3, .775, -1.5)
    lamp(s, .45, 1.15, -1.8, .9, 5)
    s.prop('sidetable', -1.9, 0, -1.9, .6, 1.3); s.prop('kettle', -1.9, .715, -1.9); s.prop('mug', -1.75, .715, -1.75)
    s.prop('tin', 1.9, 0, -2.2, .4, .6); s.prop('tin', 1.95, .145, -2.2, .1, .6); s.prop('tin', 1.6, 0, -2.3, 0, .6)
    s.prop('bookstack', 1.9, 0, 1.6); s.prop('bookstack', 1.6, 0, 2.2, 1); s.prop('phone', 2.15, 1.21, .2, W_)
    rug(s, 0, .3, 2.2, 2.8)
    with R.on('s', 3.2): painting(s, 'binsey', 0, 1.6, 1.0, .7)
    A(s, 'start', -.6, 1.6, 0, -2); A(s, 'desk', .1, -1.05, ry=PI); A(s, 'deskstand', .9, -.9, 0, -1.8); A(s, 'window', -.9, -1.6, -.3, -3)
    A(s, 'radio', -.5, -1.0, -.5, -2); A(s, 'shelf', -1.4, .6, ry=W_); A(s, 'fire', 1.3, -.2, ry=E); A(s, 'coffee', -1.3, -1.2, -1.9, -1.9)
    A(s, 'matches', 1.3, -1.7, 1.9, -2.2); A(s, 'door', -1.3, 2.0, ry=0); A(s, 'mid', 0, .5, ry=PI)
    s.meta['view'] = 'oxford'; s.meta['H'] = 2.8
    return s


@reg
def drawing():
    """L-shaped drawing room, St John Street."""
    s = Set('drawing', 5); W, D, H = 6, 11, 3.5; bounds(s, W, D)
    R = Room(s, W, D, H)
    ops = {'s': [dict(x=1.7, y=.25, w=1.3, h=2.7), dict(x=4.3, y=.25, w=1.3, h=2.7)], 'n': [dict(x=3, y=.8, w=1.5, h=2.0)],
           'e': [dict(x=8.6, w=1.0, h=2.3, d=dict(c='#e0d8c8', mat='paint'))]}
    R.shell(('morris', None), ('parquet', None), ('plaster', '#e8e2d4'), ops, dado=('paint', '#d8d0bc', .8))
    R.fit(ops, curtain='#6a2a24', light=1.3, rng=9, rows=6)
    # the missing partition that makes the L
    s.m('morris'); s.box(1.2, 0, -1.2, 3, H, 1.6, skip='tr'); s.solid(1.2, -1.2, 3, 1.6)
    s.m('paint', '#d8d0bc'); s.box(1.18, 0, -1.22, 3, .8, 1.62, skip='trd', sub=0)
    with R.on('w', 2.8): fireplace(s, 'georgian', True)
    with R.on('w', 8.3): fireplace(s, 'wood', False, '#6a4a34', 1.5)
    with R.side('w'): shelves(s, 4.1, 7.0, 3.0); shelves(s, .2, 1.6, 3.0); shelves(s, 9.5, 10.9, 3.0)
    with R.side('e'): shelves(s, .2, 4.0, 3.0); shelves(s, 9.5, 10.9, 3.0)
    with R.side('n'): shelves(s, .3, 1.9, 3.0); shelves(s, 4.1, 5.8, 3.0)
    with s.at(1.2, 0, .2, ry=-PI / 2): painting(s, 'stoke', 0, 1.9, 1.6, 1.1)
    with R.on('w', 2.8): painting(s, 'frith', 0, 2.1, 1.1, .85)
    with R.on('w', 8.3): painting(s, 'boats', 0, 2.1, 1.1, .85)
    s.prop('figurine', -2.85, 1.21, 2.7, E); s.prop('vase', -2.85, 1.21, -2.8); s.prop('candlestick', -2.85, 1.21, -2.3); s.prop('candlestick', -2.85, 1.21, -3.3)
    rug(s, -.8, 2.8, 3.2, 4); rug(s, -.8, -2.8, 3, 3.4)
    s.prop('sofa', .6, 0, 2.8, W_, 1.2); s.prop('armchair', -1.4, 0, 1.2, .3); s.prop('armchair', -1.4, 0, 4.3, PI - .4)
    s.prop('roundtable', -.9, 0, 2.8, 0, .7); s.prop('bookstack', -.9, .53, 2.8)
    s.prop('stdlamp', .8, 0, 4.3); lamp(s, .8, 1.5, 4.3, 1.0, 7)
    s.prop('roundtable', -.6, 0, -2.8); s.prop('bottles', -.6, .76, -2.8); s.prop('wineglass', -.4, .76, -2.6)
    s.prop('gchair', -1.5, 0, -3.8, .8); s.prop('gchair', .4, 0, -3.6, -.7)
    s.prop('globe', 2.3, 0, -4.6); s.prop('clock', 2.7, 0, -2.2, W_)
    s.prop('chandelier', -.6, 2.6, 2.8); lamp(s, -.6, 2.6, 2.8, .8, 8); s.prop('chandelier', -.6, 2.6, -2.8); lamp(s, -.6, 2.6, -2.8, .8, 8)
    # balcony outside
    s.sub = 0; s.m('stone', '#a8a090'); s.box(-3, 0, 5.8, 3, .1, 6.6); railing(s, [(-3, 6.6), (3, 6.6)], .1, 1.0)
    A(s, 'start', 2.2, 3.1, ry=W_); A(s, 'window', -1.3, 4.9, ry=0); A(s, 'window2', 1.3, 4.9, ry=0); A(s, 'back', 0, -4.8, ry=PI)
    A(s, 'fire', -2.0, 2.7, ry=W_); A(s, 'fire2', -2.0, -2.8, ry=W_); A(s, 'sofa', .6, 2.8, ry=W_); A(s, 'chair', -1.4, 1.2, ry=.3); A(s, 'chair2', -1.4, 4.3, ry=PI - .4)
    A(s, 'shelf', -2.2, 0, ry=W_); A(s, 'mid', -.5, 0, ry=0); A(s, 'door', 2.4, 3.1, ry=E); A(s, 'table', .3, -2.6, -.6, -2.8); A(s, 'guest', .3, 1.5, -1, 2.5)
    s.meta['view'] = 'upper'; s.meta['H'] = H
    return s


@reg
def sitting():
    """Ground-floor sitting room and hall."""
    s = Set('sitting', 7); W, D, H = 5.4, 9, 3.2; bounds(s, W, D)
    R = Room(s, W, D, H)
    # south wall: x along the wall runs from +X to -X, so x=4.3 is world x=-1.6
    ops = {'s': [dict(x=1.5, y=.8, w=1.3, h=2.0), dict(x=4.3, w=1.1, h=2.5, d=dict(c='#1c2420', mat='gloss'))], 'n': [dict(x=2.7, y=.9, w=1.4, h=1.8)]}
    R.shell(('plaster', '#8a9484'), ('boards', None), ('plaster', '#e8e2d4'), ops)
    R.fit(ops, curtain='#3a4a3a', light=1.3, rng=8)
    with R.on('e', 3.0):  # world z = -1.5
        fireplace(s, 'georgian', False, '#c8c0b0'); painting(s, 'cottages', 0, 2.0, 1.0, .75)
    with R.side('e'): shelves(s, .2, 1.9, 2.8); shelves(s, 4.1, 6.3, 2.8)
    with R.side('w'): shelves(s, 4.6, 8.8, 2.8)
    s.prop('desk2', -2.2, 0, 1.4, E); s.prop('swivel', -1.4, 0, 1.4, E); s.prop('desklamp', -2.4, .775, .9, E); s.prop('phone', -2.3, .775, 1.9, E); s.prop('notebook', -2.1, .775, 1.4, E)
    lamp(s, -2.2, 1.2, .9, .8, 5)
    s.prop('armchair', 1.5, 0, -.2, -2.6); s.prop('gchair', 1.5, 0, -2.8, -.5)
    s.prop('cabinet', 2.15, 0, 3.0, W_, .85)
    rug(s, .8, -1.5, 3, 3.6); rug(s, -1.6, 4.0, 1.0, .6, mat='carpet', tint='#5a4a3a')
    s.prop('coatrack', -2.68, 0, 3.4, E, solid=False)
    s.prop('letters', -1.6, .012, 3.9, tag='letters'); s.prop('paper', -1.5, .08, 3.8, .5, tag='leaflet')
    s.prop('stdlamp', 2.2, 0, -4.1); lamp(s, 2.1, 1.5, -4.0, .9, 7); ceil_light(s, 0, -1.5, H, .7)
    s.prop('roundtable', .5, 0, -1.5, 0, .65); s.prop('bookstack', .5, .5, -1.5)
    s.prop('commode', -1.6, 0, -4.2, 0, .8); s.prop('tv', -1.6, .97, -4.2)
    A(s, 'start', -1.4, 3.0, ry=PI); A(s, 'door', -1.6, 4.0, ry=0); A(s, 'mat', -1.5, 3.2, -1.5, 3.8); A(s, 'desk', -1.4, 1.4, ry=E)
    A(s, 'chair', 1.5, -.2, ry=-2.6); A(s, 'chair2', 1.5, -2.8, ry=-.5); A(s, 'mid', -.8, -1.2, 1, -1.5); A(s, 'cabinet', 1.2, 3.0, ry=E)
    A(s, 'window', 1.0, 4.0, ry=0); A(s, 'phone', -1.5, 2.3, -2.3, 1.9); A(s, 'guest', .2, .6, -1.4, 1.4); A(s, 'guest2', .5, 1.8, -1.4, 1.4); A(s, 'tv', -1.4, -3.0, ry=PI)
    s.meta['view'] = 'street'; s.meta['H'] = H
    return s


# ------------------------------------------------------------------ helpers
def win(x, w=1.3, h=1.9, y=.8, **k): return dict(x=x, y=y, w=w, h=h, **k)
def dr(x, w=1.0, h=2.2, c='#d8d0c0', mat='paint', **k): return dict(x=x, w=w, h=h, d=dict(c=c, mat=mat), **k)
def gw(x, w=1.6, h=4, y=2, **k): return dict(x=x, y=y, w=w, h=h, kind='gothic', fit='gothic', **k)


def room(name, W, D, H, walls, floor, ops, view='park', ceil=('plaster', '#e8e2d4'), curtain=None, light=1.3, rng=9, fit=None, seed=1, **kw):
    s = Set(name, seed); bounds(s, W, D); s.meta.update(view=view, H=H, vb=[[-W / 2, 0, -D / 2], [W / 2, H, D / 2]])
    if W * D > 150: s.sub = 1.0
    R = Room(s, W, D, H); R.shell(walls, floor, ceil, ops, **kw); R.fit(ops, curtain=curtain, light=light, rng=rng, **(fit or {}))
    s.R_ = R; s.W, s.D, s.H = W, D, H
    return s


def on(s, side, x, name, out=None, sc=1, y=0, ry=0, **k):
    """Stand a prop against a wall."""
    g = prop_geo(name); d = (-g['lo'][2] * sc + .03) if out is None else out
    px, pz, a = s.R_.pt(side, x, d); s.prop(name, px, y, pz, a + ry, sc, **k); return px, pz


def at(s, name, side, x, out=1.0, face=True):
    px, pz, a = s.R_.pt(side, x, out); s.anchor(name, px, pz, a + PI if face else a)


def pic(s, side, x, k, y=1.8, w=1.0, h=.8, **kw):
    with s.R_.on(side, x): painting(s, k, 0, y, w, h, **kw)


def seat(s, name, prop, x, z, tx, tz, sc=1):
    r = face_to(x, z, tx, tz); s.prop(prop, x, 0, z, r, sc); s.anchor(name, x, z, r)


def stand(s, name, x, z, tx=0, tz=0): A(s, name, x, z, tx, tz)


def std(s, x, z, p=1.0): s.prop('stdlamp', x, 0, z); lamp(s, x, 1.5, z, p, 7)


def chand(s, x, z, p=1.0, r=9): s.prop('chandelier', x, s.H - 1.3, z, solid=False); lamp(s, x, s.H - 1.3, z, p, r)


def candles(s, x, y, z, p=.8, r=6): s.light(x, y, z, '#ffa850', p, r, 'candle')


def truss(s, W, D, H, rise, n, wallm, mat=('wood', '#5a4434')):
    """Open timber roof with gable infill; ridge along Z."""
    s0 = s.sub; s.sub = 0
    for sg in (-1, 1):
        s.m('planks', '#5a4a3c'); s.face([(sg * W / 2, H, -D / 2), (sg * W / 2, H, D / 2), (0, H + rise, D / 2), (0, H + rise, -D / 2)], (-sg, -1, 0))
        s.m(*wallm); s.face([(-W / 2, H, sg * D / 2), (W / 2, H, sg * D / 2), (0, H + rise, sg * D / 2)], (0, 0, -sg))
    s.m(*mat)
    for i in range(n + 1):
        z = -D / 2 + .15 + (D - .3) * i / n
        s.beam((-W / 2, H, z), (W / 2, H, z), .2, .25); s.beam((0, H, z), (0, H + rise, z), .18)
        for sg in (-1, 1): s.beam((sg * W / 2, H, z), (0, H + rise - .1, z), .18, .22); s.beam((0, H + .3, z), (sg * W / 4, H + rise / 2, z), .12)
    s.beam((0, H + rise - .15, -D / 2), (0, H + rise - .15, D / 2), .2)
    s.sub = s0


def dais(s, x0, z0, x1, z1, h, mat=('flag', None)):
    s.m(*mat); s.box(x0, 0, z0, x1, h, z1, skip='d'); s.floor(x0, z0, x1, z1, h)


# ------------------------------------------------------------------ St John Street basement
@reg
def kitchen():
    W, D, H = 5.5, 9, 2.8
    ops = {'n': [dict(x=2.75, w=2.0, h=2.3, fit='french')], 's': [dr(2.75, c='#6a5040', mat='wood')], 'e': [win(6.5, 1.2, 1.0, 1.3)]}
    s = room('kitchen', W, D, H, ('plaster', '#b8a888'), ('flag', None), ops, 'garden', cornice=False, skirt=None, seed=8)
    beams(s, W, D, H, 6)
    on(s, 'w', 6.5, 'counter'); on(s, 'w', 4.6, 'aga'); on(s, 'w', 2.6, 'dresser'); on(s, 'e', 8.2, 'larder'); on(s, 'e', 4.6, 'fridge'); on(s, 'e', 2.2, 'wardrobe', sc=.9)
    s.prop('table', 0, 0, -1.2, E, 1.2); s.prop('tray', 0, .915, -1.0); s.prop('bottle', .2, .915, -1.6); s.prop('wineglass', -.1, .915, -1.5); s.prop('bowl', -.2, .915, -1.9)
    seat(s, 'chair', 'wchair', -.9, -1.2, 0, -1.2); seat(s, 'chair2', 'wchair', .9, -1.2, 0, -1.2); seat(s, 'chair3', 'wchair', 0, .2, 0, -1)
    s.prop('saucepan', -2.4, .88, -.1); s.prop('kettle', -2.4, .9, -2.4); s.prop('bottles', -2.5, .9, 1.9); s.prop('radio', -2.5, .9, -1.3, E)
    s.prop('holdall', 1.6, 0, -2.0, .4, tag='bag')
    pendant(s, 0, 2.1, -1.2, H); pendant(s, -.5, 2.2, 2.2, H, .8)
    # patio and steps outside
    s.sub = 0; s.m('paving'); s.box(-4, -.3, -9, 4, -.05, -4.8)
    with s.at(0, 0, -7): stairs(s, 1.6, 10, .2, .3, ('stone', '#a8a090'), False, False)
    s.m('brick'); s.box(-4, 0, -11, 4, 4, -10.5)
    A(s, 'start', 0, 3.6, ry=PI); at(s, 'french', 'n', 2.75, .8); stand(s, 'guest', .3, -3.0, 0, -1); at(s, 'stove', 'w', 4.6, 1.2); at(s, 'larder', 'e', 8.2, 1.0)
    at(s, 'counter', 'w', 6.5, 1.1); at(s, 'dresser', 'w', 2.6, 1.0); at(s, 'cupboard', 'e', 2.2, 1.3); at(s, 'door', 's', 2.75, .6); stand(s, 'mid', 0, 1.8, 0, -2); stand(s, 'mid2', .8, .9, 0, 1.8)
    return s


# ------------------------------------------------------------------ Woolcombe
@reg
def library():
    W, D, H = 10, 14, 5.5
    ops = {'w': [win(3, 1.6, 3.2, .7), win(7, 1.6, 3.2, .7), win(11, 1.6, 3.2, .7)], 's': [dr(5, 1.6, 2.8, '#5a3a28', 'wood')]}
    s = room('library', W, D, H, ('plaster', '#7a3a30'), ('parquet', None), ops, 'park', curtain='#3a4a3a', light=1.5, rng=12, fit=dict(rows=6), seed=12)
    with s.R_.on('e', 7): fireplace(s, 'stone', True, None, 2.2)
    with s.R_.side('e'): shelves(s, .5, 5.2, 4.2, .4); shelves(s, 8.8, 13.5, 4.2, .4)
    with s.R_.side('n'): shelves(s, .5, 9.5, 4.2, .4)
    with s.R_.side('s'): shelves(s, .5, 3.8, 4.2, .4); shelves(s, 6.2, 9.5, 4.2, .4)
    s.sub = 0
    for k, xs in (('w', (1, 5, 9, 13)), ('n', (3.5, 6.5))):
        for x in xs:
            with s.R_.on(k, x, .45 if k == 'n' else 0): s.m('plaster', '#d8ccb0'); s.cbox(0, 0, .1, .5, H, .2); s.cbox(0, H - .5, .15, .7, .3, .3); s.cbox(0, 0, .15, .65, .4, .3)
    s.m('gold', '#b08a40'); s.box(-3, H - .05, -5, 3, H, 5, skip='t'); s.m('plaster', '#e8e2d4'); s.box(-2.9, H - .07, -4.9, 2.9, H, 4.9, skip='t')
    for x in (-3.5, -1.2, 1.2, 3.5): s.prop('plinth', x, 0, -5.8); s.prop('bust', x, 1.13, -5.8)
    rug(s, 1, 0, 5, 7)
    s.prop('longtable', -1.5, 0, 0, E, .8); s.prop('paper', -1.5, .64, -.5, .3); s.prop('paper', -1.4, .64, .4, 1.2); s.prop('bookstack', -1.5, .64, 1.2); s.prop('globe', -3.5, 0, 4.5)
    seat(s, 'chair', 'armchair', 2.6, -1.6, 3.5, 0); seat(s, 'chair2', 'armchair', 2.6, 1.6, 3.5, 0); s.prop('sofa', .8, 0, 0, E, 1.2, tint='#7a4a30'); A(s, 'sofa', .8, 0, ry=E)
    chand(s, 0, -3); chand(s, 0, 3); std(s, 3.8, 3)
    pic(s, 'n', 2, 'rumbold', 4.85, .8, 1.0); pic(s, 'n', 8, 'dupont', 4.85, .8, 1.0)
    A(s, 'start', 0, 5.8, ry=PI); stand(s, 'mid', 0, 3, 2, 0); stand(s, 'mid2', 1, 2.2, 0, 3); stand(s, 'table', -2.5, 0, -1.5, 0); stand(s, 'table2', -2.5, 1.2, -1.5, 1)
    stand(s, 'fire', 3.4, 0, 0, 0); stand(s, 'busts', 0, -4.6, 0, -6); at(s, 'window', 'w', 7, .8); at(s, 'shelf', 'e', 11, 1.1); at(s, 'door', 's', 5, .6)
    return s


@reg
def dining():
    W, D, H = 8, 12, 4.8
    ops = {'e': [win(3, 1.6, 3, .7), win(6, 1.6, 3, .7), win(9, 1.6, 3, .7)], 's': [dr(4, 1.4, 2.6, '#e0d8c8')]}
    s = room('dining', W, D, H, ('plaster', '#5a6a58'), ('parquet', None), ops, 'park', curtain='#8a6a30', light=1.3, rng=11, dado=('paint', '#d8d0bc', .9), seed=13)
    with s.R_.on('w', 6): fireplace(s, 'georgian', True, '#d8d2c4', 2)
    pic(s, 'w', 6, 'rumbold', 2.5, 1.2, 1.5); pic(s, 'w', 2.5, 'battle', 2.3, 2, 1.4); pic(s, 'w', 9.5, 'stoke', 2.3, 2, 1.4); pic(s, 'n', 4, 'dupont', 2.6, 1.4, 1.8)
    pic(s, 's', 1.5, 'naval', 2.2, 1.2, .9); pic(s, 's', 6.5, 'terrace', 2.2, 1.2, .9)
    rug(s, 0, 0, 4.5, 8); s.prop('longtable', 0, 0, 0, E, 1.05)
    for i, z in enumerate((-1.5, 0, 1.5)):
        for sx, k in ((-1, 'a'), (1, 'b')):
            seat(s, f'{k}{i}', 'chair', sx * 1.0, z, 0, z); s.prop('placesetting', sx * .35, .83, z, sx * PI / 2)
    seat(s, 'head', 'gchair', 0, -3.1, 0, 0); seat(s, 'foot', 'chair', 0, 3.1, 0, 0); s.prop('placesetting', 0, .83, -2.2, PI)
    for z in (-.8, .8): s.prop('candlestick', 0, .83, z); candles(s, 0, 1.5, z, .8, 6)
    s.prop('bottles', 0, .83, 0); s.prop('bowl', 0, .83, 1.8)
    on(s, 'n', 4, 'console'); s.prop('vase', -.4, .95, -5.65); s.prop('candlestick', .4, .95, -5.65); on(s, 'w', 2.5, 'commode'); on(s, 'n', 7, 'clock')
    chand(s, 0, 0, 1.2, 10)
    A(s, 'start', 0, 5, ry=PI); stand(s, 'mid', -2, 3.5); stand(s, 'mid2', -2.2, 2.2, -2, 3.5); at(s, 'window', 'e', 6, .8); at(s, 'door', 's', 4, .6)
    return s


@reg
def bedroom():
    W, D, H = 5, 6, 3.2
    ops = {'n': [win(2.5, 1.4, 1.9, .8)], 's': [dr(1.0)]}
    s = room('bedroom', W, D, H, ('plaster', '#a8b0a0'), ('boards', (1.6, 1.5, 1.4)), ops, 'park', curtain='#7a3a3a', light=1.6, rng=8, seed=14)
    s.meta['viewY'] = -9
    s.prop('fourposter', -1.6, 0, .8, E); A(s, 'bed', -1.4, .8, ry=E)
    on(s, 'e', 2.0, 'chest'); s.sub = 0
    with s.R_.on('e', 2.0): s.m('gold', '#8a7040'); s.box(-.4, 1.3, 0, .4, 2.3, .04); s.m('chrome', '#8a8478'); s.box(-.33, 1.37, .04, .33, 2.23, .05)
    on(s, 'e', 4.3, 'bookcase'); s.prop('desk', .3, 0, -2.6, 0); seat(s, 'desk', 'wchair', .3, -1.9, .3, -3); s.prop('bookstack', .7, .83, -2.6); s.prop('candle', -.1, .83, -2.6)
    seat(s, 'rocker', 'rocker', -1.5, -1.8, 0, 0); s.prop('pillow', -1.5, .45, -1.8, .8, .7, tint='#a06060')
    pic(s, 'w', 1.2, 'battle', 1.8, .8, .6); pic(s, 'w', 5, 'naval', 1.8, .8, .6); pic(s, 's', 3, 'naval', 1.8, .9, .65); pic(s, 's', 4.2, 'battle', 1.7, .6, .5)
    rug(s, .5, .5, 2.4, 3); s.prop('suitcase', .6, 0, 1.6, .4, 1.3); s.prop('holdall', 1.2, 0, 2.2, 1)
    ceil_light(s, 0, 0, H, .8); candles(s, -.1, 1.2, -2.5, .5)
    A(s, 'start', 1.3, 2.2, 0, -2); stand(s, 'mid', .5, .3, -1, .8); stand(s, 'mid2', .3, -.8, .5, .3); stand(s, 'window', -.8, -2.3, -.5, -4); at(s, 'chest', 'e', 2, 1.1); at(s, 'shelf', 'e', 4.3, 1.0)
    stand(s, 'case', .6, .9, .6, 1.6); at(s, 'door', 's', 1, .6)
    return s


# ------------------------------------------------------------------ Kingston
@reg
def home():
    W, D, H = 5, 6.5, 2.6
    ops = {'n': [win(2.5, 1.6, 1.3, 1.0)], 's': [dr(4, c='#c8b898')], 'e': [win(4.8, 1.2, 1.2, 1.0)]}
    s = room('home', W, D, H, ('plaster', '#b8b49c'), ('carpet', '#6a5a48'), ops, 'suburb', curtain='#8a7a50', light=1.5, rng=8, cornice=False, seed=15)
    on(s, 'n', 1.4, 'counter', sc=.95); on(s, 'w', 5.5, 'fridge'); on(s, 'w', 2.2, 'dresser', sc=.9)
    s.prop('table', .3, 0, .3); s.prop('desklamp', .8, .76, .05, -.5); s.prop('mug', -.2, .76, .1); s.prop('mug', -.05, .76, .05); s.prop('paper', .3, .765, .35, .1); s.prop('paper', -.2, .765, .45, -.3)
    s.prop('bookstack', .9, .76, .5); lamp(s, .7, 1.2, .2, .9, 5)
    seat(s, 'chair', 'wchair', .3, -.45, .3, .3); seat(s, 'chair2', 'wchair', .3, 1.05, .3, .3); seat(s, 'chair3', 'wchair', 1.45, .3, .3, .3)
    for i, k in enumerate(('leave', 'country', 'cottages', 'boats')): pic(s, 'e', .8 + i * .9, k, 1.6, .6, .45, frame='wood', fc='#4a3424')
    pic(s, 's', 1.5, 'binsey', 1.6, .8, .6, frame='wood', fc='#4a3424')
    s.prop('suitcase', 1.6, 0, 2.4, .3, 1.4); s.prop('holdall', .8, 0, 2.7); on(s, 's', 2.6, 'radiator'); s.prop('kettle', -1.8, .86, -2.9); s.prop('radio', -1.0, .86, -3.0)
    ceil_light(s, 0, 0, H, .8)
    A(s, 'start', -1.4, 2.5, ry=PI); stand(s, 'mid', -1.2, .3, .3, .3); stand(s, 'mid2', -1.1, -.9, -1.2, .3); at(s, 'prints', 'e', 2, .9); stand(s, 'case', 1.3, 1.7, 1.6, 2.4); at(s, 'counter', 'n', 1.4, 1.1); at(s, 'door', 's', 4, .6)
    return s


@reg
def sickroom():
    """A plain bedroom: Kingston, the Southwold back room."""
    W, D, H = 4.4, 5, 2.7
    ops = {'n': [win(2.2, 1.4, 1.5, .9)], 's': [dr(.9)]}
    s = room('sickroom', W, D, H, ('plaster', '#b8a8a8'), ('carpet', '#7a5a5a'), ops, 'garden', curtain='#a07a80', light=1.5, rng=7, cornice=False, seed=16)
    s.prop('singlebed', -1.4, 0, -.6, E, 1.15); A(s, 'bed', -1.2, -.6, ry=E, y=.0)
    s.prop('sidetable', -1.9, 0, .5); s.prop('mug', -1.9, .55, .5); s.prop('desklamp', -2.0, .55, .6, E); lamp(s, -1.8, 1.1, .5, .8, 5)
    on(s, 'e', 1.5, 'chest'); s.prop('figurine', 1.9, .99, -1); s.prop('vase', 1.9, .99, -.6, sc=.6); on(s, 'e', 3.6, 'wardrobe', sc=.95)
    seat(s, 'chair', 'gchair', .6, -1.6, -1, -.6); pic(s, 'w', 3.1, 'cottages', 1.8, .9, .6); rug(s, .3, .5, 1.6, 2)
    ceil_light(s, 0, 0, H, .6)
    A(s, 'start', 1.2, 1.9, ry=PI); stand(s, 'side', -.9, .4, -1.2, -.6); stand(s, 'mid', .5, .6, -1, -.6); stand(s, 'mid2', .6, -.4, .5, .6); at(s, 'window', 'n', 2.6, .7); at(s, 'door', 's', .9, .6)
    return s


# ------------------------------------------------------------------ college
@reg
def hall():
    W, D, H = 9, 20, 7
    ops = {'e': [gw(3 + i * 4.6, 1.8, 3.8, 2.6, lights=3) for i in range(4)], 'w': [gw(3 + i * 4.6, 1.8, 3.8, 2.6, lights=3) for i in range(4)], 's': [dict(x=4.5, w=1.8, h=3, kind='tudor', fit='door', d=dict(c='#4a3424'))]}
    wm = ('ashlar', None)
    s = room('hall', W, D, H, wm, ('boards', (1.5, 1.4, 1.3)), ops, None, None, light=1.4, rng=12, skirt=None, cornice=False, dado=('panel', (3, 3, 3), 2.3), th=.6, seed=17)
    s.meta.update(env='chapel', vb=[[-W / 2, 0, -D / 2], [W / 2, H + 3, D / 2]]); truss(s, W, D, H, 4, 6, wm)
    dais(s, -4.5, -10, 4.5, -6.5, .3, ('boards', (1.5, 1.4, 1.3)))
    s.prop('longtable', 0, .3, -8, 0, 1.1)
    for i in range(5):
        x = -2 + i; s.prop('gchair' if i == 2 else 'chair', x, .3, -9, 0); s.anchor(f'h{i}', x, -9, 0, .3); s.prop('placesetting', x, 1.17, -8.3, PI)
    for x in (-1.5, 1.5): s.prop('candlestick', x, 1.17, -7.8); candles(s, x, 1.9, -7.8, 1, 7)
    for i, k in enumerate(('rumbold', 'dupont', 'rumbold')): pic(s, 'n', 2 + i * 2.5, k, 4.2, 1.4, 1.9)
    for sx in (-1, 1):
        for j, z in enumerate((-3, 3)):
            s.prop('longtable', sx * 2.4, 0, z, E); s.prop('candlestick', sx * 2.4, .79, z - 1); s.prop('bottles', sx * 2.4, .79, z + .5); s.prop('wineglass', sx * 2.2, .79, z)
            candles(s, sx * 2.4, 1.5, z - 1, .9, 7)
            for k in (-1, 1): s.prop('bench', sx * 2.4 + k * .95, 0, z - 1.1, E, 1.0, solid=False); s.prop('bench', sx * 2.4 + k * .95, 0, z + 1.1, E, 1.0, solid=False)
    for i, (x, z) in enumerate(((-1.45, -3.5), (-1.45, -2.3), (1.45, -3), (1.45, 2.5), (-1.45, 3))): A(s, f's{i}', x, z, 3 * (1 if x > 0 else -1), z)
    for z in (-4, 4): chand(s, 0, z, 1.2, 12)
    s.prop('sunorb', 0, 5.8, -9.8, 0, 1.3, tag='orb')
    A(s, 'start', 0, 8.5, ry=PI); stand(s, 'mid', 0, 0, 0, -5); stand(s, 'mid2', 0, -1.5, 0, 0); A(s, 'stage', 0, -7, 0, 0, .3); stand(s, 'front', 0, -5.8, 0, -8)
    return s


@reg
def seminar():
    W, D, H = 6, 8, 3.6
    ops = {'n': [win(1.8, 1.3, 2, .9), win(4.2, 1.3, 2, .9)], 's': [dr(1.2, c='#4a3424', mat='wood')]}
    s = room('seminar', W, D, H, ('panel', (4, 4.5, 4)), ('boards', (1.5, 1.4, 1.3)), ops, 'garden', light=1.5, rng=9, skirt=None, seed=18)
    with s.R_.on('w', 4): fireplace(s, 'wood', False, '#5a3a28')
    pic(s, 'w', 4, 'rumbold', 2.2, .9, 1.1)
    with s.R_.side('e'): shelves(s, 1, 7, 2.6)
    s.prop('longtable', .2, 0, 0, E, .9)
    for i in range(4):
        z = -1.6 + i * 1.07; seat(s, f'a{i}', 'wchair', -.7, z, .2, z); seat(s, f'b{i}', 'wchair', 1.1, z, .2, z)
        s.prop('paper' if i % 2 else 'bookstack', .0 if i % 2 else .45, .715, z, i)
    seat(s, 'head', 'armchair', .2, -2.9, .2, 0)
    rug(s, .2, 0, 3.6, 6); chand(s, .2, 0); std(s, -2.5, -3.4)
    A(s, 'start', 1.8, 3.3, ry=PI); stand(s, 'mid', -1.8, 2.8, 0, 0); stand(s, 'mid2', -1.8, 1.6, -1.8, 2.8); stand(s, 'fire', -2.2, 0, 0, 0)
    return s


# ------------------------------------------------------------------ churches
def nave(name, W, D, H, bays, wm=('ashlar', None), pews='pew', seed=20, glass='glass', light=1.3, big=True):
    step = (D - 4) / bays
    ops = {'e': [gw(2.5 + i * step, min(2.2, step * .45), H * .55, H * .3, lights=3 if big else 2, glass=glass) for i in range(bays)],
           'w': [gw(2.5 + i * step, min(2.2, step * .45), H * .55, H * .3, lights=3 if big else 2, glass=glass) for i in range(bays)],
           'n': [gw(W / 2, min(4, W * .45), H * .65, H * .28, lights=4 if big else 3, glass=glass)],
           's': [dict(x=W / 2, w=1.6, h=2.8, kind='gothic', fit='door', d=dict(c='#4a3424'))]}
    s = room(name, W, D, H, wm, ('flag', None), ops, None, None, light=light, rng=max(9, W * 1.3), skirt=None, cornice=False, th=.6, seed=seed)
    s.meta.update(env='chapel', vb=[[-W / 2, 0, -D / 2], [W / 2, H + W * .3, D / 2]]); truss(s, W, D, H, W * .45, bays + 1, wm)
    dais(s, -W / 2, -D / 2, W / 2, -D / 2 + 3.5, .3)
    s.prop('altar', 0, .3, -D / 2 + 1.2); candles(s, 0, 2.2, -D / 2 + 1.8, 1.2, 8)
    rug(s, 0, 1, 1.4, D - 6, mat='carpet', tint='#6a1a1a')
    s.prop('lectern', W / 2 - 1.6 if W < 8 else 2.4, 0, -D / 2 + 4.2, -.3); s.prop('font', -W / 2 + 1.2, 0, D / 2 - 1.5)
    A(s, 'start', 0, D / 2 - 1.2, ry=PI); A(s, 'altar', 0, -D / 2 + 2.6, 0, -D, .3); A(s, 'priest', 0, -D / 2 + 2.8, 0, 0, .3); A(s, 'deer', 1.6, -D / 2 + 2.4, -.5, 0, .3)
    stand(s, 'mid', 0, 0, 0, -D); stand(s, 'mid2', 0, -1.5, 0, 0); stand(s, 'front', 0, -D / 2 + 4.5, 0, -D); stand(s, 'front2', 1.2, -D / 2 + 5, 0, -D / 2 + 4.5)
    stand(s, 'font', -W / 2 + 2.2, D / 2 - 1.5, -W / 2 + 1.2, D / 2 - 1.5); at(s, 'door', 's', W / 2, .7)
    for i in range(min(3, bays)):
        px, pz, a = s.R_.pt('e', 2.5 + i * step, 0); s.effect('shaft', px, H * .6, pz, d=[-.8, -.7, .2], len=H * .9, w=1.0, i=.12, sun=1)
    s.meta['sun'] = [40, 100]
    return s


@reg
def chapel():
    """Magdalen College chapel: facing choir stalls."""
    W, D, H = 10, 26, 11
    s = nave('chapel', W, D, H, 5, seed=21)
    for sx in (-1, 1):
        s.m('wood', '#4a3020'); s.box(sx * 4.9, 0, -8, sx * 4.6, 3.2, 8); s.box(sx * 4.9, 3.2, -8, sx * 4.2, 3.4, 8)
        for z in range(-8, 9, 2): s.cbox(sx * 4.5, 0, z, .5, 3.2, .12); s.cyl(sx * 4.4, 3.4, z, .12, .9, 4, 0)
        for row in range(2):
            x = sx * (3.9 - row * 1.3); y = .4 - row * .4
            if y: dais(s, min(x - .65 * sx, sx * 4.9), -8, max(x - .65 * sx, sx * 4.9), 8, y, ('wood', '#4a3020'))
            for z in (-6, -3, 0, 3, 6):
                s.prop('pew', x, y, z, -sx * PI / 2, solid=False)
            s.m('wood', '#4a3020'); s.box(x - sx * .6, y, -7.5, x - sx * .7, y + 1.0, 7.5)
            for z in range(-7, 8, 3): s.prop('candle', x - sx * .65, y + 1.0, z)
        s.solid(sx * 1.9, -7.5, sx * 4.9, 7.5, 1)
        for z in (-5, 0, 5): candles(s, sx * 2.5, 2, z, 1, 8)
    # seats in the open crossing
    for i in range(4):
        for sx in (-1, 1):
            x, z = sx * (1.6 + (i % 2) * 1.0), 9.5 + (i // 2) * 1.2; seat(s, f'{"a" if sx < 0 else "b"}{i}', 'wchair', x, z, 0, z)
    pic(s, 'n', 1.8, 'virgin', 3.2, 1.2, 1.6); pic(s, 'n', 8.2, 'lilies', 3.2, 1.2, 1.6)
    s.prop('wreath', -1.6, .3, -12.3)
    return s


@reg
def church_in():
    """St Margaret's, Binsey."""
    W, D, H = 6.5, 14, 4.5
    s = nave('church_in', W, D, H, 3, ('plaster', '#b0a894'), seed=22, big=False, light=1.6)
    for i in range(5):
        z = -1.5 + i * 1.3
        for sx in (-1, 1): s.prop('pew', sx * 2.0, 0, z, PI, .8)
    for i, (x, z) in enumerate(((-1.6, -1.5), (2.2, -.2), (-2.4, 1.1), (1.5, 2.4), (-1.4, 3.7))): A(s, f's{i}', x, z, ry=PI)
    s.effect('incense', .8, 1.3, -5.8, s=1.5); s.prop('cross', 0, 3.6, -6.9, sc=1.2, solid=False)
    s.prop('rover_s', 0, 0, 0, PI, tag='dreamcar', solid=False)
    for i, (x, z) in enumerate(((-1.4, -2.7), (.9, -3.0), (-.4, -3.1), (1.3, -2.3))): stand(s, f'g{i}', x, z, 0, -1.8)
    stand(s, 'g', 0, -2.0, 0, -3)
    return s


@reg
def widford():
    W, D, H = 5.5, 12, 4
    s = nave('widford', W, D, H, 3, ('rubble', '#a89c88'), seed=23, big=False, glass='pane', light=1.2)
    for i in range(3):
        for sx in (-1, 1): s.prop('boxpew', sx * 1.75, 0, .5 + i * 1.3, PI if sx > 0 else PI, .75)
    s.prop('tealights', 0, 1.28, -4.55, tag='candles'); s.light(0, 1.8, -4.0, '#ffa850', 1.6, 9, 'candle'); s.light(0, 2.7, -1.2, '#ffa850', .8, 8, 'candle')
    s.prop('candle', -1.2, .82, 0, tag='candles'); s.prop('candle', 1.3, .82, 1.3, tag='candles')
    for i, (x, z) in enumerate(((-1.2, -1.6), (1.2, -1.7), (0, -2.1), (-1.8, -.6))): stand(s, f'g{i}', x, z, 0, -.3)
    stand(s, 'g', 0, -.3, 0, -2); stand(s, 'g4', 1.3, -.2, 0, -1.5)
    return s


@reg
def crematorium():
    W, D, H = 7, 12, 4.5
    ops = {'e': [dict(x=3 + i * 3, y=1.5, w=1.2, h=2.2, kind='round', fit='gothic', lights=1, glass='pane') for i in range(3)], 'w': [dict(x=3 + i * 3, y=1.5, w=1.2, h=2.2, kind='round', fit='gothic', lights=1, glass='pane') for i in range(3)], 's': [dr(3.5, 1.6, 2.4, '#8a6a48', 'oak')]}
    s = room('crematorium', W, D, H, ('brick', '#a08070'), ('carpet', '#4a4448'), ops, 'garden', light=1.5, rng=10, skirt=None, cornice=False, seed=24)
    beams(s, W, D, H, 6, tint='#8a6a48')
    with s.R_.side('n'): curtains(s, 3.5, 3.2, 3, 0, '#5a2a3a', closed=True)
    s.m('oak', '#b89868'); s.cbox(0, 0, -4.3, 1, .8, 2.4); s.solid(-.5, -5.5, .5, -3.1, 1); s.prop('coffin', 0, .8, -4.3)
    for x in (-1.2, 1.2, -1.8, 1.8): s.prop('wreath', x, 0, -4.5 + abs(x) * .3, -x * .3)
    for i in range(5):
        for sx in (-1, 1): s.prop('pew', sx * 1.9, 0, -1.5 + i * 1.3, PI, .85, tint='#e0c8a0')
    for i, (x, z) in enumerate(((-1.3, -1.5), (-2.1, -1.5), (1.4, -1.5), (2.2, -.2), (-1.6, 1.1))): A(s, f's{i}', x, z, ry=PI)
    s.prop('lectern', 2.3, 0, -3.5, -.4); ceil_light(s, 0, -2, H); ceil_light(s, 0, 2.5, H)
    A(s, 'start', 0, 5, ry=PI); stand(s, 'mid', 0, -2.4, 0, -4); stand(s, 'mid2', .8, 4.5, 0, 4); stand(s, 'priest', 2.5, -4.1, 0, 0); stand(s, 'back', -.6, 4.6, .8, 4.5)
    return s


# ------------------------------------------------------------------ Jasper's house inside
@reg
def jasper():
    W, D, H = 7, 10, 3
    ops = {'n': [dict(x=2, w=1.8, h=2.3, fit='french'), win(5.2, 1.4, 1.6, .8)], 's': [dr(1.2, c='#6a5040', mat='wood')], 'w': [win(7.5, 1.2, 1.3, 1.0)]}
    s = room('jasper', W, D, H, ('plaster', '#9a8e78'), ('boards', (1.4, 1.3, 1.2)), ops, 'garden', curtain='#6a5a40', light=1.3, rng=9, seed=25)
    # half partition between sitting room and kitchen
    s.m('plaster', '#9a8e78'); s.box(-3.5, 0, 1.0, .8, H, 1.2); s.solid(-3.5, 1.0, .8, 1.2)
    with s.R_.on('e', 3): fireplace(s, 'wood', False, '#5a4030')
    s.prop('efire', 2.9, 0, -2, W_); s.light(2.6, .5, -2, '#ff7a40', 1.0, 6, 'fire')
    with s.R_.side('w'): shelves(s, 6, 9.6, 2.6)
    with s.at(0, 0, 1.0, ry=PI): shelves(s, -.5, 3.2, 2.4)
    rug(s, .8, -2, 3.4, 3.6, tint=(.7, .7, .7))
    seat(s, 'chair', 'armchair', 1.6, -3.4, 2.5, -2); seat(s, 'chair2', 'armchair', 1.6, -.6, 2.5, -2); seat(s, 'chair3', 'gchair', -.6, -2.2, 2, -2)
    s.prop('roundtable', .6, 0, -2, 0, .6); s.prop('bottle', .6, .46, -2); s.prop('wineglass', .75, .46, -1.9); s.prop('wineglass', .5, .46, -2.1)
    on(s, 'n', 5.2, 'commode', sc=.75); s.prop('tv', 1.7, .91, -4.75); s.prop('bookstack', -2.6, 0, -1); s.prop('letters', -1.5, 0, -3.5, sc=.6)
    std(s, 3, -4.4); ceil_light(s, 0, -2, H, .6)
    # kitchen and stores
    on(s, 's', 4.2, 'counter'); s.prop('mugs', -1.4, .9, 4.7, PI); on(s, 'w', 2.2, 'shelfunit'); on(s, 'e', 7.6, 'shelfunit')
    s.prop('table', -.8, 0, 2.6); s.prop('stove', -1.2, .76, 2.6, tag='stove'); s.prop('tin', -.5, .76, 2.5, tag='tin'); s.prop('paper', -.8, .765, 2.8, .3, tag='maps'); s.prop('book', -.2, .78, 2.8, rx=PI / 2, tag='emma')
    s.prop('revolver', -.7, .93, 4.6, .5, rz=PI / 2, tag='gun')
    s.prop('jerrycan', 1.0, 0, 1.6, tag='fuel'); s.prop('blankets', 2.8, 0, 4.4, tag='linen'); s.prop('tins', -2.8, 0, 4.3); s.prop('holdall', -2.2, 0, 4.5, .5, tag='meds')
    ceil_light(s, 0, 3, H, .7)
    A(s, 'start', 2.2, 4.2, ry=PI); stand(s, 'mid', -.8, -.6, 1.5, -2); stand(s, 'mid2', -1.2, -3.2, -.8, -.6); at(s, 'french', 'n', 2, .8); stand(s, 'tv', .4, -3.8, 1.7, -5)
    stand(s, 'table', -.8, 3.6, -.8, 2.6); at(s, 'store', 'w', 2.2, 1.1); at(s, 'store2', 'e', 7.6, 1.1); stand(s, 'fuel', 1.2, 2.3, 1, 1.6); stand(s, 'counter', .6, 4.2, -.7, 4.6); stand(s, 'linen', 2.0, 4.0, 2.8, 4.4); at(s, 'door', 's', 1.2, .6)
    return s


# ------------------------------------------------------------------ Suffolk
@reg
def pub():
    W, D, H = 7, 8, 2.7
    ops = {'s': [dr(1.2, c='#3a2a20', mat='wood'), win(4.5, 1.6, 1.2, 1.0)], 'w': [win(4, 1.4, 1.2, 1.0)]}
    s = room('pub', W, D, H, ('plaster', '#a89878'), ('flag', None), ops, 'garden', light=1.2, rng=8, cornice=False, skirt=None, dado=('wood', '#4a3020', 1.0), seed=26)
    beams(s, W, D, H, 6, tint='#3a2a20')
    s.m('wood', '#4a3020'); s.box(-3, 0, -2.4, 2, 1.05, -1.9); s.box(-3.1, 1.05, -2.5, 2.1, 1.1, -1.8); s.solid(-3, -4, 2, -1.9, 1.1)
    s.m('gold', '#b08a40')
    for x in (-1.5, -1, -.5): s.cyl(x, 1.1, -2.2, .03, .4, 6)
    on(s, 'n', 3, 'dresser'); s.prop('bottles', -2.2, 1.1, -2.2); s.prop('bottles', 1, 1.1, -2.2); s.prop('mug', 0, 1.1, -2.0)
    for x in (-2, -.5, 1): s.prop('stool', x, 0, -1.3, sc=1.5)
    with s.R_.on('e', 4): fireplace(s, 'wood', False, '#4a3020', 1.8)
    s.prop('efire', 2.8, 0, 0, W_); s.light(2.5, .5, 0, '#ff7a40', 1.0, 6, 'fire')
    for i, (x, z) in enumerate(((-2.2, 1.2), (1.0, 2.2), (-2.4, 3.0))):
        s.prop('roundtable', x, 0, z, 0, .9); seat(s, f'a{i}', 'wchair', x, z - .8, x, z); seat(s, f'b{i}', 'wchair', x + .8, z, x, z); s.prop('plate', x, .69, z); s.prop('wineglass', x + .15, .69, z + .1)
    pic(s, 'w', 1.5, 'boats', 1.7, .9, .6); pic(s, 'w', 6.5, 'cottages', 1.7, .9, .6); pic(s, 'e', 1.5, 'naval', 1.7, .9, .6)
    pendant(s, -1, 2.1, -1.5, H); pendant(s, 0, 2.1, 1.5, H, .8)
    A(s, 'start', 2.3, 3.2, ry=PI); stand(s, 'bar', -.2, -1.2, -.2, -3); A(s, 'keeper', -.2, -2.9, ry=0); stand(s, 'mid', 0, 1, 2, 0); stand(s, 'mid2', .8, .2, 0, 1); stand(s, 'fire', 1.8, -.3, 3, 0)
    return s


@reg
def bnb():
    W, D, H = 6, 8, 2.8
    ops = {'n': [win(1.8, 1.5, 1.6, .8), win(4.2, 1.5, 1.6, .8)], 's': [dr(1.0, c='#e0d8c8')], 'e': [dr(6.5, c='#e0d8c8')]}
    s = room('bnb', W, D, H, ('plaster', '#c4b4a4'), ('carpet', '#5a3a38'), ops, 'sea', curtain='#8a5a6a', light=1.5, rng=9, seed=27, dado=('chintz', '#8a7a78', 1.0))
    for i, (x, z) in enumerate(((-1.6, -2.4), (1.2, -2.4), (-1.6, .2), (1.2, .2), (-1.6, 2.6))):
        s.prop('clothed', x, 0, z); s.prop('vase', x, .77, z, sc=.4); s.prop('flowers', x, .9, z, sc=.6)
        seat(s, f'a{i}', 'wchair', x - .8, z, x, z); seat(s, f'b{i}', 'wchair', x + .8, z, x, z)
    s.prop('teapot', 1.0, .77, -2.2); s.prop('bowl', 1.45, .77, -2.4); s.prop('mug', .95, .77, -2.6)
    with s.R_.on('w', 5.3): fireplace(s, 'georgian', True, '#d8d0c0', 1.3)
    s.prop('figurine', -2.85, 1.21, -1.3, E); pic(s, 'w', 5.3, 'boats', 2.0, .9, .6); on(s, 'e', 3, 'dresser', sc=.9); pic(s, 's', 3, 'country', 1.7, .8, .6)
    ceil_light(s, 0, -1.5, H); ceil_light(s, 0, 2, H, .7)
    A(s, 'start', 2, 3.3, ry=PI); stand(s, 'mid', -.2, 1.5, 0, -2); stand(s, 'mid2', -.2, .3, -.2, 1.5); stand(s, 'host', 1.2, -1.2, 1.2, -2.4); stand(s, 'dog', -2.2, -1.2, 0, -1); at(s, 'door', 's', 1, .6); at(s, 'kitchen', 'e', 6.5, .7)
    return s


# ------------------------------------------------------------------ museums
@reg
def casts():
    W, D, H = 10, 20, 7
    ops = {'s': [dr(5, 1.8, 3, '#3a2a20', 'wood')], 'e': [dict(x=4 + i * 6, y=3.5, w=2.4, h=2.6, kind='round', fit='gothic', lights=1, glass='pane') for i in range(3)],
           'w': [dict(x=4 + i * 6, y=3.5, w=2.4, h=2.6, kind='round', fit='gothic', lights=1, glass='pane') for i in range(3)]}
    s = room('casts', W, D, H, ('plaster', '#8a4a3a'), ('checker', (1.6, 1.6, 1.6)), ops, None, light=1.6, rng=14, skirt='#3a2a24', seed=28)
    s.m('pane', .8); s.quad((-2.5, H - .02, -7), (2.5, H - .02, -7), (2.5, H - .02, 7), (-2.5, H - .02, 7)); s.light(0, H - 1, -4, power=3, rng=14, kind='fill', ch=0); s.light(0, H - 1, 4, power=3, rng=14, kind='fill', ch=0)
    s.prop('nike', 0, 0, -7.2, 0, 1.1)
    for i in range(5):
        z = -4 + i * 2.8
        for sx in (-1, 1):
            x = sx * 3.6
            if (i + (sx > 0)) % 2: s.prop('plinth', x, 0, z); s.prop('bust', x, 1.13, z, -sx * PI / 2, 1.2)
            else: s.m('stone', '#8a8478'); s.cbox(x, 0, z, .9, .6, .9); s.solid(x - .45, z - .45, x + .45, z + .45, .6); s.prop(['statue_c', 'athlete', 'kouros'][(i + (sx > 0) * 2) % 3], x, .6, z, -sx * PI / 2 + .3 * (i - 2), 1.05)
    s.m('stone', '#8a8478'); s.cbox(0, 0, 0, 1.1, .8, 1.1); s.solid(-.55, -.55, .55, .55, .8); s.prop('kouros', 0, .8, 0, 0, 1.15)
    # the Diadoumenos, C-38, on the right-hand wall
    s.prop('plinth', 4.3, 0, 3.0); s.prop('bust', 4.3, 1.13, 3.0, W_, 1.3); stand(s, 'diad', 3.3, 3.0, 4.3, 3.0)
    s.meta['signs'] = [['C 38', 4.09, .8, 3.0, W_, .24, .1, '#e8e4d8', '#222222']]
    on(s, 'n', 1.8, 'stele'); on(s, 'n', 8.2, 'stele', sc=.8)
    for i in range(6):
        with s.R_.on('e' if i % 2 else 'w', 1.2 + (i // 2) * 6 - (0 if i < 2 else .2)): s.m('marble'); s.rod((0, 2.2, 0), (0, 2.2, .08), .4, 16)
    s.prop('desk2', -3, 0, 8.4, PI); seat(s, 'custodian', 'wchair', -3, 9.2, -3, 8); s.prop('bookstack', -3.3, .78, 8.6)
    s.prop('parkbench', 0, 0, 4.5, PI); A(s, 'bench', 0, 4.5, ry=PI)
    for z in (-5, 5): ceil_light(s, 0, z, H, 1, 12)
    A(s, 'start', 0, 9, ry=PI); stand(s, 'statue', 0, 1.3, 0, 0); stand(s, 'statue2', 1.3, .8, 0, 1.3); stand(s, 'nike', 0, -3.8, 0, -7); stand(s, 'stele', -3.2, -8.6, -3.2, -10); stand(s, 'stele2', 3.2, -8.6, 3.2, -10)
    stand(s, 'desk', -3, 7.6, -3, 9); stand(s, 'mid', 1.8, 5, 0, 0); stand(s, 'mid2', 2.2, 3.6, 1.8, 5); at(s, 'door', 's', 5, .7)
    return s


@reg
def museum():
    """University Museum court leading into the Pitt Rivers."""
    W, D, H = 14, 34, 9
    ops = {'s': [dict(x=7, w=2.2, h=3.6, kind='gothic', fit='door', d=dict(c='#4a3424'))],
           'e': [gw(20 + i * 4.5, 2, 4, 4, lights=2, glass='pane') for i in range(3)], 'w': [gw(5 + i * 4.5, 2, 4, 4, lights=2, glass='pane') for i in range(3)]}
    s = room('museum', W, D, H, {'n': ('brick', '#6a4a3a'), 's': ('ashlar', None), 'e': ('oldstone', None), 'w': ('oldstone', None)}, ('parquet', (.8, .8, .8)), ops, None, None, light=2, rng=16, skirt=None, cornice=False, th=.6, seed=29)
    s.meta.update(vb=[[-W / 2, 0, -D / 2], [W / 2, H + 4, D / 2]])
    # glass roof over the court (south), dark roof over the Pitt Rivers (north)
    s.sub = 0
    for sg in (-1, 1):
        s.m('pane', .9); s.face([(sg * 7, H, 2), (sg * 7, H, 17), (0, H + 4, 17), (0, H + 4, 2)], (-sg, -1, 0))
        s.m('planks', '#3a2e26'); s.face([(sg * 7, H, -17), (sg * 7, H, 2), (0, H + 4, 2), (0, H + 4, -17)], (-sg, -1, 0))
        s.m('ashlar'); s.face([(-7, H, sg * 17), (7, H, sg * 17), (0, H + 4, sg * 17)], (0, 0, -sg))
    for z in range(-16, 17, 3):
        s.m('metal', '#4a5a50')
        for sg in (-1, 1):
            s.beam((sg * 7, H, z), (0, H + 3.95, z), .12, .2)
            if z > 2:
                s.cyl(sg * 4.5, 0, z, .12, 6, 8); s.post(sg * 4.5, z, .2); s.beam((sg * 4.5, 6, z), (sg * 4.5, H + 1.4, z), .1)
                s.tube([(sg * 4.5 * (1 - t), 5 + 3.5 * math.sin(t * PI / 2), z) for t in np.linspace(0, 1, 8)], .06, 4)
    for z in (6, 13): s.light(0, H, z, power=4, rng=18, kind='fill', ch=0)
    with s.at(-7, 0, 2): s.m('ashlar'); wall(s, 14, H + 4, [dict(x=7, w=4, h=5, kind='gothic')], .6, back=True); s.solid(0, -.6, 5, 0); s.solid(9, -.6, 14, 0)
    s.prop('dino', -1.5, 0, 9.5, .25)
    s.prop('table', 5.6, 0, 14, W_); s.prop('bookstack', 5.6, .76, 13.6); s.prop('paper', 5.5, .765, 14.3); s.prop('noticeboard', 6.8, 0, 10, W_)
    # galleries and cases
    s.m('wood', '#3a2a20')
    for y in (3.2, 6.2):
        for sx in (-1, 1): s.box(sx * 7, y, -17, sx * 4.8, y + .2, 1.4); s.box(sx * 4.8, y + 1.1, -17, sx * 4.9, y + 1.18, 1.4); [s.cbox(sx * 4.85, y + .2, z, .06, .9, .06) for z in np.arange(-16.5, 1.4, 1.0)]
        s.box(-7, y, -17, 7, y + .2, -15); s.box(-4.8, y + 1.1, -15, 4.8, y + 1.18, -14.9)
    s.prop('totem', 0, 0, -13.5, 0, 1.0)
    for i in range(4):
        for sx in (-1, 1): s.prop('vitrine', sx * 3.2, 0, -1.5 - i * 3, E); s.prop('vitrine', sx * 6.3, 0, -1.5 - i * 3, -sx * PI / 2)
    s.prop('vitrine', 0, 0, -5, 0)
    s.prop('dinghy', -2, 7.6, -7, .2, 1.6, solid=False); s.prop('dinghy', 2.2, 8.2, -4, -.3, 1.4, solid=False)
    for z in (-2, -7, -11): pendant(s, 0, 5, z, H + 3.9, 1.3); s.light(0, 4, z, power=2.6, rng=12, kind='fill', ch=1)
    s.light(0, 3, -11, power=1.2, rng=10, kind='fill', ch=0)
    A(s, 'start', 0, 15.8, ry=PI); stand(s, 'shop', 4.5, 14, 6, 14); A(s, 'keeper', 6.5, 14, ry=W_); stand(s, 'dino', 1.8, 10, -1.5, 10); stand(s, 'notice', 5.6, 10, 7, 10)
    stand(s, 'arch', 0, 3.5, 0, 0); stand(s, 'case', 0, -3.8, 0, -5); stand(s, 'case2', 1.2, -3.6, 0, -3.8); stand(s, 'totem', 0, -10.5, 0, -13); stand(s, 'totem2', 1.4, -10.2, 0, -10.5)
    stand(s, 'mid', 0, -8, 0, -13); stand(s, 'mid2', 0, -9.4, 0, -8)
    return s


# ------------------------------------------------------------------ the Council
@reg
def council():
    W, D, H = 12, 14, 6.5
    ops = {'n': [dict(x=2.5 + i * 3.5, y=.8, w=2, h=4.2, kind='round', fit='gothic', lights=2, glass='pane') for i in range(3)], 's': [dr(6, 2.2, 3.6, '#e8e0d0')]}
    s = room('council', W, D, H, ('plaster', '#6a2a28'), ('parquet', None), ops, 'upper', light=1.6, rng=14, dado=('paint', '#d8ccb0', 1.0), seed=30)
    s.sub = 0
    for x in (.75, 4.25, 7.75, 11.25):
        with s.R_.on('n', x): s.m('velvet', '#8a6a2a'); s.cbox(0, 0, .15, .7, 5.6, .2)
    for k in 'ew':
        for x in (1, 5, 9, 13):
            with s.R_.on(k, x): s.m('marble'); s.cbox(0, 0, .1, .6, H, .2); s.m('gold', '#c8a040'); s.cbox(0, H - .6, .15, .8, .4, .3)
    for i, k in enumerate(('parliament', 'battle', 'terrace')): pic(s, 'w', 3 + i * 4, k, 3, 2.4, 1.8)
    for i, k in enumerate(('rumbold', 'naval', 'dupont')): pic(s, 'e', 3 + i * 4, k, 3, 1.8 if i != 1 else 2.4, 2.2 if i != 1 else 1.8)
    s.m('gold', '#c8a040')
    for i in range(-2, 3): s.box(i * 2.4 - .05, H - .15, -7, i * 2.4 + .05, H, 7, skip='t'); s.box(-6, H - .15, i * 2.8 - .05, 6, H, i * 2.8 + .05, skip='t')
    rug(s, 0, -1, 8, 8)
    with s.at(0, 0, -1.5, sc=(1.6, 1, 1)):
        s.m('wood', '#5a3020'); s.lathe([(0, .72), (1.6, .72), (1.62, .75), (1.6, .78), (0, .78)], 40, smooth=False, sz=.9)
        for x in (-.8, .8): s.lathe([(0, 0), (.4, 0), (.35, .06), (.12, .15), (.1, .6), (.3, .72)], 12, x)
    s.solid(-2.4, -2.7, 2.4, -.3, .8)
    for i, n in enumerate(('martin', 'felicia', 'xan', 'harriet', 'carl')):
        a = PI + (i - 2) * .55; x, z = math.sin(a) * 3.1, -1.5 + math.cos(a) * 2.0
        seat(s, n, 'gchair', x, z, x * .6, -1.5); s.prop('paper', x * .7, .79, -1.5 + (z + 1.5) * .6, a)
    seat(s, 'accused', 'chair', 0, 1.6, 0, -1.5)
    for x in (-4.5, 4.5): s.prop('plinth', x, 0, 5.5); s.prop('bust', x, 1.13, 5.5, PI)
    on(s, 'w', 7, 'console'); on(s, 'e', 7, 'console')
    chand(s, -2.5, -1.5, 1.4, 12); chand(s, 2.5, -1.5, 1.4, 12)
    A(s, 'start', 0, 6, ry=PI); stand(s, 'guard', -1.8, 6.2, 0, 0); stand(s, 'guard2', 1.8, 6.2, 0, 0); stand(s, 'stand', 0, 2.4, 0, -1.5); stand(s, 'mid', 3.5, 2, 0, 0); stand(s, 'mid2', 2.6, 2.8, 3.5, 2); at(s, 'door', 's', 6, .7)
    return s


# ------------------------------------------------------------------ homes
@reg
def helena():
    W, D, H = 6, 9, 2.9
    ops = {'n': [dict(x=3, w=4, h=2.4, fit='french')], 's': [dr(1.2, c='#e8e4da'), win(4, 1.8, 1.7, .7)], 'e': [win(6.5, 1.3, 1.6, .8)]}
    s = room('helena', W, D, H, ('plaster', '#d8d0c0'), ('boards', (2.2, 2.1, 2.0)), ops, 'garden', curtain='#c8b898', light=1.6, rng=10, seed=31)
    with s.R_.on('w', 4.5): fireplace(s, 'georgian', False, '#e8e4da', 1.4)
    for i in range(12): pic(s, 'e', 1 + (i % 6) * .75, (i * 5) % 16, 1.4 + (i // 6) * .75, .42, .58, frame='paint', fc='#f4f4f0')
    rug(s, -.5, 0, 3.4, 4, mat='carpet', tint='#8a8478')
    s.prop('sofa', .9, 0, 0, W_, 1.3, tint='#c8c0b0'); A(s, 'sofa', .9, -.4, ry=W_); A(s, 'sofa2', .9, .4, ry=W_)
    seat(s, 'chair', 'armchair', -1.4, 1.7, -.8, 0); seat(s, 'chair2', 'gchair', -1.4, -1.7, -.8, 0)
    s.prop('roundtable', -.7, 0, 0, 0, .8); s.prop('tea', -.7, .61, 0)
    s.prop('cat', -2.2, 0, -2.8, .6); s.prop('bowl', -2.85, 1.21, 0, sc=.7); s.prop('vase', -2.85, 1.21, .5, sc=.7)
    on(s, 'w', 1.3, 'piano', sc=.9); s.prop('rosepot', 2.5, 0, -4); s.prop('rosepot', -2.6, 0, -4.1, sc=.8); std(s, 2.5, 3.8); ceil_light(s, 0, 0, H, .7)
    # loggia
    s.sub = 0; s.m('paving'); s.box(-3, -.2, -8, 3, -.02, -4.8); s.m('paint', '#e8e4da')
    for x in (-3, -1, 1, 3): s.cbox(x, 0, -7.8, .1, 2.6, .1)
    s.box(-3, 2.6, -8, 3, 2.7, -4.8)
    A(s, 'start', 1.8, 3.7, ry=PI); stand(s, 'mid', 1.5, 2.2, 0, 0); stand(s, 'mid2', .5, 2.6, 1.5, 2.2); stand(s, 'cat', -1.6, -2.6, -2.2, -2.8); at(s, 'art', 'e', 2.9, 1.0); at(s, 'garden', 'n', 3, .8); at(s, 'door', 's', 1.2, .6)
    return s


@reg
def market():
    W, D, H = 12, 30, 5
    ops = {'s': [dict(x=6, w=3, h=3.4, fit='sash')], 'n': [dict(x=6, w=3, h=3.4, fit='sash')]}
    s = room('market', W, D, H, ('plaster', '#c8bca0'), ('slab', None), ops, 'street', None, light=2, rng=12, skirt=None, cornice=False, fit=dict(cols=1, rows=2, frame='#2a4a34'), seed=32)
    s.meta['vb'] = [[-6, 0, -15], [6, 8, 15]]; truss(s, W, D, H, 3, 8, ('plaster', '#c8bca0'), ('paint', '#2a4a34'))
    for z in range(-12, 12, 6):
        s.m('pane', .9); s.face([(-3, 6.4, z - 1.5), (3, 6.4, z - 1.5), (3, 6.4, z + 1.5), (-3, 6.4, z + 1.5)], (0, -1, 0)); s.light(0, 5, z, power=2.5, rng=12, kind='fill', ch=0)
        pendant(s, 0, 3.6, z + 3, 7.9, .8)
    names = ['CHEESES', 'FRUIT & VEG', "BEN'S COOKIES", 'FLOWERS', 'PIES & TARTS', 'BUTCHER', 'FISH', 'BAKERY']
    s.meta['signs'] = []
    for i in range(8):
        sx = -1 if i % 2 == 0 else 1; z = 10 - (i // 2) * 6.5; r = -sx * PI / 2
        s.m('paint', '#2a4a34'); s.box(sx * 6, 0, z - 2.8, sx * 5.8, 3.2, z + 2.8); s.box(sx * 6, 3.0, z - 2.8, sx * 3.4, 3.5, z + 2.8)
        for k in (-1, 1): s.cbox(sx * 3.5, 0, z + k * 2.7, .12, 3, .12)
        s.meta['signs'].append([names[i], sx * 3.38, 3.25, z, r, 3.6, .42, '#2a4a34', '#e8d8a8'])
        kind = 'flowerstall' if i == 3 else 'stall'
        for k in (-1.3, 1.3): s.prop(kind, sx * 4.2, 0, z + k, r)
        A(s, f'm{i}', sx * 2.4, z, sx * 5, z); A(s, f'k{i}', sx * 2.6, z + 2.2, 0, z)
    s.prop('crate', -3, 0, 13); s.prop('crate', 3, 0, -13, 1)
    s.paths['walk'] = [[2, 10], [0, 6], [1.5, 0], [-1.5, -5], [0, -10], [0, -13.5]]
    A(s, 'start', 0, 13.5, ry=PI); stand(s, 'mid', 0, 3, 0, -5); stand(s, 'mid2', .8, 1.8, 0, 3); stand(s, 'end', 0, -13.5, 0, -20); stand(s, 'end2', 1, -12.5, 0, -13.5)
    return s


@reg
def cox():
    """The Coxes' semi at Kington: lounge in front, kitchen behind."""
    W, D, H = 6, 10, 2.6
    ops = {'s': [dr(1.0, c='#5a2a20', mat='gloss'), win(4, 2.2, 1.4, .9)], 'n': [win(3, 1.6, 1.1, 1.1)]}
    s = room('cox', W, D, H, ('plaster', '#c8b8a0'), ('carpet', '#6a5040'), ops, 'suburb', curtain='#7a6a50', light=1.4, rng=8, cornice=False, seed=33)
    s.m('plaster', '#c8b8a0'); s.box(-3, 0, -1.0, 1.0, H, -.85); s.solid(-3, -1, 1, -.85)
    on(s, 'w', 2.8, 'flattv'); s.light(-2.2, 1.1, 2.2, '#8090c0', .6, 5)
    with s.R_.on('w', 2.8): painting(s, 'beatrix', 0, 1.95, .4, .5, frame='wood', fc='#6a4a30')
    s.prop('sofa', .6, 0, 2.2, W_, 1.3, tint='#8a6a50'); A(s, 'sofa', .6, 1.8, ry=W_); A(s, 'sofa2', .6, 2.6, ry=W_)
    seat(s, 'chair', 'armchair', -1.0, .3, -2.5, 2.2); seat(s, 'chair2', 'gchair', -1.3, 4.0, -2.5, 2.2)
    on(s, 'e', 6.6, 'desk2', sc=.8); s.prop('phone', 2.7, .62, 1.9, W_); s.prop('highchair', -2.5, 0, -.4, .8); s.prop('roundtable', -.8, 0, 2.2, 0, .55); s.prop('mug', -.8, .42, 2.2)
    std(s, -2.6, 4.6); ceil_light(s, 0, 2, H, .6)
    on(s, 'n', 2.2, 'counter'); on(s, 'n', 4.4, 'fridge'); on(s, 'w', 7.6, 'larder', sc=.85); on(s, 'e', 2.8, 'chest')
    s.prop('kettle', -1.6, .9, -4.7, tag='kettle'); s.prop('thermos', -1.2, .9, -4.6, tag='flask'); s.prop('mugs', -.9, .9, -4.8, sc=.8); s.prop('saucepan', 2.65, .99, -2.2, tag='pans')
    s.prop('blankets', 2.6, 0, -3.8, tag='linen'); s.prop('suitcase', 1.5, 0, -2, .3, tag='case'); s.prop('coatrack', 2.98, 0, -.2, W_, solid=False)
    ceil_light(s, 0, -3, H, .8)
    A(s, 'start', 2, 4.2, ry=PI); stand(s, 'mid', 1.6, 3.0, -1, 2.2); stand(s, 'mid2', .6, 3.9, 1.6, 3.0); stand(s, 'lounge', -1.6, 2.2, 0, 2.2); at(s, 'bureau', 'e', 6.6, 1.2)
    stand(s, 'high', -2.2, .6, -2.4, -.3); at(s, 'counter', 'n', 2.2, 1.1); at(s, 'fridge', 'n', 4.4, 1.2); at(s, 'larder', 'w', 7.6, 1.0); at(s, 'chest', 'e', 2.8, 1.1); stand(s, 'linen', 1.9, -3.6, 2.6, -3.8)
    stand(s, 'coats', 2.2, -.2, 3, -.2); at(s, 'door', 's', 1, .6); stand(s, 'bath', .5, -1.6, .5, -1)
    return s


@reg
def farmhouse():
    W, D, H = 7, 7, 2.8
    ops = {'s': [dict(x=3.5, w=1.3, h=2.2, kind='tudor', fit='door', d=dict(c='#3a2a1c'))], 'w': [win(3.5, 1.3, 1.2, 1.0)], 'e': [win(3.5, 1.3, 1.2, 1.0)]}
    s = room('farmhouse', W, D, H, ('plaster', '#a89c84'), ('flag', None), ops, 'wood', light=1.3, rng=8, cornice=False, skirt=None, th=.5, seed=34)
    beams(s, W, D, H, 5, tint='#3a2c20')
    with s.R_.on('n', 3.5): fireplace(s, 'wood', False, '#3a2c20', 2.2)
    on(s, 'e', 3.5, 'sink'); on(s, 'n', 1.2, 'dresser'); on(s, 'n', 6, 'larder', sc=.8)
    s.prop('table', .3, 0, .3, .1); s.prop('basket', .5, .76, .3, tag='basket'); s.prop('can', 0, .76, .2); s.prop('candle', .1, .76, .5)
    seat(s, 'chair', 'wicker', -2.2, -1.2, 0, 0); s.prop('wchair', 1.4, 0, .5, -1.3); s.prop('wchair', -.5, 0, 1.3, 2.5)
    s.prop('logpile', 2.6, 0, 2.6, W_, .7); rug(s, -1.5, -.8, 2, 2.4, mat='carpet', tint='#5a4a3a')
    pendant(s, .3, 2.1, .3, H, 1.0)
    A(s, 'start', 0, 2.8, ry=PI); stand(s, 'mid', -.8, .2, -2.2, -1.2); stand(s, 'side', -1.4, -1.6, -2.2, -1.2); at(s, 'sink', 'e', 3.5, 1.2); at(s, 'larder', 'n', 6, 1.0); stand(s, 'table', .3, -.6, .3, .3); at(s, 'door', 's', 3.5, .6)
    return s


@reg
def basilica():
    """The chapel of the Pietà in St Peter's."""
    W, D, H = 12, 16, 9
    ops = {'s': [dict(x=6, w=3.4, h=6, kind='round', fit='door', d=dict(c='#5a4020', mat='gold'))],
           'e': [dict(x=8, y=5.2, w=2.2, h=3.2, kind='round', fit='gothic', lights=2, glass='pane', gtint=(.8, .7, .55))],
           'w': [dict(x=8, y=5.2, w=2.2, h=3.2, kind='round', fit='gothic', lights=2, glass='pane', gtint=(.8, .7, .55))]}
    cream, rose, grey, gilt = ('marble', '#cfc4b0'), ('marble', '#9a6a58'), ('marble', '#5c5e60'), ('gold', '#b8924a')
    s = room('basilica', W, D, H, cream, ('marble', '#8a8078'), ops, None, None, light=2.2, rng=20, skirt=None, cornice=False, seed=35)
    s.meta['env'] = 'chapel'; s.meta['vb'] = [[-W / 2, 0, -D / 2], [W / 2, H + 4, D / 2]]
    # barrel vault with gilded coffers
    s.sub = 0; rise = 4.2; arc_ = lambda t, k=1: (W / 2 * math.cos(t) * k, H + rise * math.sin(t) * k)
    ts = np.linspace(0, PI, 25)
    s.m('plaster', '#b8a888'); s.sheet([[(*arc_(t), z) for t in ts] for z in np.linspace(-D / 2, D / 2, 9)], lambda c: c * [-1, 0, 0] + [0, H, 0] - c * [0, 1, 0])
    s.m(*cream)
    for sg in (-1, 1): s.face([(*arc_(t), sg * D / 2) for t in ts], (0, 0, -sg))
    s.m(*gilt)
    for z in np.linspace(-D / 2 + .2, D / 2 - .2, 9): s.tube([(*arc_(t, .99), z) for t in ts], .12, 6)
    for t in np.linspace(.2, PI - .2, 9): s.rod((*arc_(t, .99), -D / 2), (*arc_(t, .99), D / 2), .07, 6)
    for z in np.linspace(-D / 2 + .2, D / 2 - .2, 9)[:-1] + (D - .4) / 16:
        for t in np.linspace(.2, PI - .2, 9)[:-1] + (PI - .4) / 16: s.ball(*arc_(t, .985), z, .16, 8)
    for k in 'nsew':
        L = s.R_.len(k)
        with s.R_.side(k):
            s.m(*cream); s.box(0, H - .9, 0, L, H - .3, .35, skip='b'); s.box(0, H - .3, 0, L, H, .6, skip='b')
            s.m(*gilt); s.box(0, H - .75, .35, L, H - .45, .38, skip='b')
            if k != 's': s.m(*grey); s.box(0, 0, 0, L, .7, .08, skip='bd')
    # inlaid floor
    for i, (r, c) in enumerate(((3.2, grey), (2.9, cream), (2.2, rose), (1.9, cream), (1.0, grey))):
        s.m(*c); s.cyl(0, .002 + i * .003, 1.5, r, .003, 40)
    for sx in (-1, 1): s.m(*grey); s.box(sx * 4 - .15, 0, -4.5, sx * 4 + .15, .006, 8, skip='d')
    # side walls: paired pilasters and altarpieces
    for k in 'ew':
        for x in (1.5, 6, 10, 14.5):
            px, pz, a = s.R_.pt(k, x, .55); column(s, px, pz, H - .9, .38, rose)
        with s.R_.side(k):
            for x, art in ((3.75, 'virgin'), (12.25, 'beatrix' if k == 'e' else 'lilies')):
                s.m(*grey); s.box(x - 1.5, .7, 0, x + 1.5, 6.2, .1, skip='b')
                painting(s, art, x, 3.6, 2.0, 3.0, .1)
                s.m(*cream); s.extrude([(x - 1.8, 6.2), (x + 1.8, 6.2), (x, 7.2)], 0, .3); s.box(x - 1.6, 0, 0, x + 1.6, 1.1, .7, skip='bd')
                s.solid(x - 1.6, 0, x + 1.6, .7, 1.1)
                for dx in (-1, 1): s.prop('candlestick', x + dx, 1.1, .4, solid=False, sc=1.6)
    # the niche
    with s.at(0, 0, -D / 2):
        with s.at(-3.4): s.m(*cream); wall(s, 6.8, 7.0, [dict(x=3.4, y=.4, w=4.4, h=6.2, kind='round')], 1.6, 1.6, reveal=grey)
        s.m(*cream)
        for sx in (-1, 1): s.box(sx * 3.4 - .01, 0, 0, sx * 3.4 + .01, 7.0, 1.6)
        s.m(*grey); fill(s, dict(x=0, y=.4, w=4.4, h=6.2, kind='round'), .03)
        s.m(*gilt); s.tube([(2.25, .4, 1.62)] + [(2.25 * math.cos(t), 4.4 + 2.25 * math.sin(t), 1.62) for t in np.linspace(0, PI, 21)] + [(-2.25, .4, 1.62)], .08, 6)
        for sx in (-1, 1): column(s, sx * 2.9, 2.0, 7.0, .28, rose)
        s.m(*cream); s.box(-3.6, 7.0, 0, 3.6, 7.6, 2.5); s.m(*gilt); s.box(-3.6, 7.2, 2.5, 3.6, 7.4, 2.53, skip='b')
        s.m('wood', '#6a5040'); s.cbox(0, 2.4, .1, .22, 3.6, .12); s.cbox(0, 4.8, .1, 2.2, .22, .12)  # the cross above her
    dais(s, -3.4, -8, 3.4, -5.2, .4, cream); dais(s, -3.4, -5.2, 3.4, -4.8, .2, cream); s.sub = 0
    s.prop('pieta', 0, .4, -6.95, 0, 1.05, solid=False)
    for sx in (-1, 1): s.prop('candlestick', sx * 1.75, .4, -6.3, sc=2.4, solid=False)
    # the protective glass
    s.m('clear'); s.quad((-3.4, 0, -4.6), (3.4, 0, -4.6), (3.4, 4.2, -4.6), (-3.4, 4.2, -4.6), sub=0)
    s.m('metal', '#3a342c'); s.box(-3.45, 0, -4.66, 3.45, .12, -4.54)
    for x in (-3.4, -1.7, 1.7, 3.4): s.box(x - .02, 0, -4.62, x + .02, 4.2, -4.58)
    s.solid(-3.6, -8, 3.6, -4.5)
    for sx in (-1, 1):
        s.m('metal', '#2a2a2a'); s.cbox(sx * 4.4, 0, -5, 1.5, 1, .5); s.solid(sx * 4.4 - .75, -5.25, sx * 4.4 + .75, -4.75, 1)
        for dz in (-.1, .1): s.prop('tealights', sx * 4.4, 1, -5 + dz, 0, .8)
        candles(s, sx * 4.3, 1.6, -4.6, 1.5, 9)
    s.light(0, 5.5, -5.6, '#ffe6c0', 2.2, 9); s.light(0, 4, -4, '#ffe0b0', 1.2, 12, 'fill')
    s.effect('shaft', 5.5, 7, 0, d=[-.8, -.6, .1], len=11, w=2, i=.12)
    s.light(0, 8, 3, '#ffe8c8', 1.6, 16, 'fill', ch=0)
    A(s, 'start', 0, 7, ry=PI); stand(s, 'front', 0, -3.2, 0, -7)
    for i, x in enumerate((-2.4, -1.2, 1.2, 2.4)): stand(s, f'w{i}', x, -4.15, x, -7)
    stand(s, 'candles', 4.2, -4, 4.2, -5); stand(s, 'mid', 0, 2, 0, -7); stand(s, 'mid2', 1.3, 1.5, 0, 2)
    return s
