"""Tommy's later flat on the estate: stripped bare, filthy, one armchair and a flat football."""
from _south import *


def rocker_poster(s, x, y):
    """An invented gig poster: a wiry figure against a pale ground."""
    with fine(s, 0), s.at(x, y, .006, rz=.03):
        w, h = .62, .9
        s.m('matte', '#b8b4a8'); Q(s, -w / 2, -h / 2, w / 2, h / 2)
        s.m('matte', '#3a3c40'); Q(s, -w / 2 + .03, -h / 2 + .16, w / 2 - .03, h / 2 - .03, .002)
        s.m('matte', '#8a8c8c'); disc(s, .05, .12, .003, .2, 16)
        s.m('matte', '#141416'); e = .005
        disc(s, .02, .2, e, .065, 12)
        s.face([(-.1, -.29, e), (.1, -.29, e), (.07, -.05, e), (.13, .1, e), (-.1, .12, e), (-.08, -.05, e)], (0, 0, 1))
        s.face([(.1, .08, e), (.13, .04, e), (.26, .3, e), (.23, .32, e)], (0, 0, 1)); s.face([(-.09, .1, e), (-.1, .05, e), (-.25, -.08, e), (-.23, -.04, e)], (0, 0, 1))
        s.face([(.2, -.29, e), (.215, -.29, e), (.1, .17, e), (.09, .17, e)], (0, 0, 1))
        text(s, 'LIVE WIRE', 0, -.36, e, .07, w * .9, 'matte', '#141416', bold=.04)


def build():
    Wd, D, H = 5.4, 6.4, 2.7; r = random.Random(8)
    wall_ = ('woodchip', '#8e8068')
    s, rm = box_room('tommyruin', Wd, D, H, {'n': wall_, 's': ('peeling', (1.1, 1.0, .85)), 'e': wall_, 'w': ('woodchip', '#867a64')}, ('carpet', tone('carpet', '#5a4c3c', .7)),
                     [W('n', .3, 2.6, 1.3, 1.0), Dr('s', .6, .86, 2.04, '#6a5a48', 'wood'), Gap('e', 1.9, .9, 2.05, walk=False), W('e', -1.2, .9, 1.9, .2)],
                     'street', 1.0, 61, ('plaster', '#8a806c'), 1.3, 6, dict(cols=3, rows=2, frame='#b8b0a0'), skirt='#5a4c3c', meta=dict(viewY=-14, sun=[24, 200]))
    s.meta['vb'] = [[-2.7, 0, -3.2], [4.3, H, 3.2]]
    # grime
    for k, L in (('n', Wd), ('s', Wd), ('e', D), ('w', D)):
        for i in range(7):
            c = r.uniform(-L / 2 + .5, L / 2 - .5)
            if k == 'n' and -1.2 < c < 1.8: continue
            if k == 'e' and (c > 1.2 or -1.9 < c < -.5): continue
            if k == 's' and 0 < c < 1.2: continue
            with rm.on(k, c):
                kind = r.choice(('damp', 'damp', 'damp', 'crack', 'scuff', 'drip', 'soot'))
                decal(s, kind, 0, r.uniform(.5, 2.0) if kind != 'drip' else 2.0, r.uniform(.7, 1.3), None, r.uniform(.5, .9))
    for i in range(10): stain(s, r.choice(('damp', 'mud', 'oil', 'scuff')), r.uniform(-2.2, 2.2), r.uniform(-2.6, 2.6), r.uniform(.6, 1.4), None, .6)
    for i in range(4): cstain(s, 'damp', r.uniform(-1.8, 1.8), H, r.uniform(-2, 2), 1.4, None, .7)
    # pale ghosts of things sold
    with rm.on('w', -.6): s.m('woodchip', '#a09278'); Q(s, -.4, 1.2, .4, 1.8, .003)
    with rm.on('s', -1.4): s.m('woodchip', '#9a8c72'); Q(s, -.6, .2, .6, 1.9, .003)

    # window: torn nets and one heavy curtain
    with rm.on('n', .3):
        nets(s, -.5, 1.35, 2.3, 1.6, '#b8b0a0'); nets(s, .85, 1.6, 2.3, .9, '#a8a090')
        with fine(s):
            s.m('metal', '#555555'); s.rod((-1.6, 2.45, .1), (1.6, 2.45, .1), .012, 5)
            s.m('velvet', '#4a3a2c'); hang(s, -1.6, -.2, 2.45, .7, .1, 9, .05); hang(s, .5, 1.6, 2.45, .9, .1, 7, .05, sag=.25)
        radiator(s, .2, 1.2, .5, .2, '#a89c80')
        for i in range(4): can_(s, -.9 + i * .5, 1.0, -.05, lying=None)
        bottle_(s, 1.0, 1.0, -.06)
    with rm.on('e', -1.2):
        with fine(s): s.m('velvet', '#3e3228'); hang(s, -.75, -.25, 2.3, .05, .1, 4, .05); hang(s, .3, .7, 2.3, .05, .1, 3, .05)
    # divan under the window
    with s.at(.5, 0, -2.55, ry=H90):
        s.m('tweed', '#5a4a3a'); R(s, 0, .05, 0, 1.0, .25, 1.95, .03)
        with s.at(0, .3, 0): mattress(s, .98, 1.92, '#8a7e68', .16, ('knit', '#5e5034'), 3, '#948a74')
        s.solid(-.5, -1, .5, 1, .46)
    with s.at(2.1, 0, -2.8):
        cbox_(s, 0, 0, 0, .5, .45, .4, .1)
        s.m('metal', '#333333'); s.cyl(0, .45, 0, .07, .03, 8); s.rod((0, .45, 0), (0, .75, 0), .012, 5); s.m('glow', '#ffb060'); s.ball(0, .79, 0, .04, 8, sy=1.2)
        s.light(0, 1.0, .3, '#ffa850', .7, 5)
        can_(s, .15, .45, .08); mug_(s, -.15, .45, .1, '#a8a090')
    # the one armchair
    with s.at(-1.6, 0, -1.6, ry=.8):
        armchair_(s, ('tweed', '#5e5040'), seed=4)
        s.m('matte', '#c8b890'); cush(s, .36, .6, .1, .12, .05, .2, .5, 4, .01, 2)
        s.m('knit', '#7a3a2a'); drape(s, .5, .3, .86, .35, .03, 8, 5, .03, 'fb', z0=-.25)
    with s.at(1.25, 0, -.5, ry=-1.2): chair_(s, ('wood', '#6a5038'), kind='bar')
    with s.at(-2.35, 0, -.2, ry=E):
        table_(s, .8, .45, .5, ('wood', '#5a4430'))
        for i in range(6): can_(s, -.3 + i * .11, .5, r.uniform(-.12, .12), r.choice(('#b0b0b0', '#c8a030')), r.choice(('#a01c1c', '#204080')), r.uniform(0, 6) if i == 4 else None)
        ashtray(s, .1, .5, .1); plate_(s, -.15, .5, .05, .1, '#c8c0b0')
        s.m('matte', '#e8e4d8')
        with s.at(.25, .503, -.08, ry=.3): F(s, -.11, -.055, .11, .055); s.m('matte', '#1c4a8a'); F(s, -.1, -.045, -.04, -.025, .002)
    # poster on the west wall and the kitchenette beyond the gap
    with rm.on('w', 1.0): rocker_poster(s, 0, 1.55)
    with rm.on('w', 2.4):
        s.m('metal', '#444444')
        for x in (-.3, .3): s.box(x - .01, 1.3, 0, x + .01, 1.5, .2, bev=-1)
    K = Rm(s, 2.7, 1.0, 4.3, 3.0, H)
    K.shell(('walltile', '#b0a890'), ('lino2', (.8, .8, .8)), ('plaster', '#a89c84'), skip='w', skirt=None)
    with K.on('e', 2.0):
        kitchen(s, 1.8, ('formica', '#a89878'), ('formica', '#6a5a48'), sink=-.3, wall_units=False, splash=None)
        for i in range(7): can_(s, -.6 + r.uniform(0, .3), .92 + (i // 4) * .1, .3 + r.uniform(-.1, .1), '#a0a0a0', r.choice(('#c06020', '#a02020', '#306030')), r.uniform(0, 6) if i > 3 else None)
        for i in range(4): plate_(s, .4, .91 + i * .02, .3, .11, '#c8c0a8')
        kettle_(s, .7, .91, .2, '#b0a890')
    s.light(3.5, 2.2, 2.0, '#c8d8c0', .5, 4); bulb(s, 3.5, 2.3, 2.0, H, .3, 4, '#d8e0c0')
    s.solid(2.7, 1.4, 3.0, 2.4)
    # cat's corner
    with s.at(-.9, 0, -2.9):
        s.m('plastic', '#6a7a8a'); s.box(-.22, 0, -.16, .22, .1, .16, skip='d'); s.m('matte', '#8a8478'); F(s, -.2, -.14, .2, .14, .102)
        s.m('ceramic', '#a83a30'); s.lathe([(0, 0), (.08, 0), (.07, .05), (.06, .05), (0, .02)], 10, .4, 0, .05)
    # debris
    keep = [(-1.6, -1.6, .8), (1.25, -.5, .5), (.5, -2.5, 1.1), (0, 0, .9), (.6, 2.6, .6)]
    litter(s, -2.5, -3, 2.5, 3, 22, 3, ('can', 'can', 'paper', 'bottle', 'box', 'ball'), avoid=keep)
    for i, (x, z) in enumerate(((-2.2, -2.7), (-.6, -1.9), (2.3, .2), (-2.3, .5), (1.9, 2.8), (-.9, 2.9), (2.3, -2.2), (-1.0, -1.0))):
        litter(s, x - .4, z - .35, x + .4, z + .35, 12, 20 + i, ('can', 'can', 'paper', 'bottle', 'box', 'cloth', 'ball'))
        s.m('cloth', r.choice(('#4a4440', '#5a4034', '#6a6458', '#3a4048'))); heap(s, x, 0, z, r.uniform(.25, .4), r.uniform(.1, .2), i, 8)
    for i in range(3): cbox_(s, 2.3 - (i % 2) * .1, (i // 2) * .4, .9 - (i % 2) * .55 + .0, .45, .4, .4, i * .4, '#8a6c48', i == 2)
    s.solid(2.0, .1, 2.7, 1.2, .8)
    with s.at(-2.45, 0, -2.6, ry=.6):  # an emptied shelving unit
        bookcase_(s, .8, 1.5, .3, ('wood', '#5a4430'), .25, 3)
    with s.at(1.9, 0, -1.75, ry=.4):
        s.m('metal', '#555555'); s.box(-.25, 0, -.2, .25, .02, .2); 
        for x in (-.25, .25): s.box(x - .01, 0, -.2, x + .01, .5, .2, bev=-1)
        s.box(-.25, .48, -.2, .25, .5, .2); s.m('rubber', '#111111'); s.tube([(0, .5, 0), (.1, .3, .25), (.3, .01, .4), (.7, .01, .3)], .008, 4)
    cbox_(s, -2.2, 0, 2.7, .5, .4, .4, .3, open_=True); binbag(s, -1.5, 0, 2.85, .28, seed=2); binbag(s, -2.3, 0, 1.75, .25, seed=5)
    s.m('cloth', '#5a5048'); heap(s, 2.2, 0, -.1, .35, .18, 7)
    with s.at(-2.0, 0, 2.2, ry=E):
        s.m('wood', '#5a4430')
        with s.at(0, .2, 0, rx=-1.4): table_(s, .6, .4, .45, ('wood', '#5a4430'), col_=False)
    bulb(s, 0, 2.25, 0, H, .35, 5, '#ffb070')
    s.effect('motes', .3, .3, -1.5, r=1.8)
    s.effect('shaft', .3, 2.2, -3.1, d=[-.25, -.45, 1], len=5, w=1.0, i=.1, sun=1)
    with rm.on('s', .6): papers(s, 0, 0, .35, 6, .25, 4, '#b8b0a0'); switch(s, .65)
    with rm.on('s', 1.9): socket(s, 0)

    anc(s, 'chair', -1.57, -1.56, .8); anc(s, 'chair2', 1.25, -.5, -1.2); anc(s, 'wall', -2.0, 1.0, W_); anc(s, 'kitten', .7, -1.65, 0)
    anc(s, 'start', .6, 2.4, N); anc(s, 'door', .6, 2.7, S_); anc(s, 'mid', -.5, .3, E); anc(s, 'mid2', .6, .5, W_)
    anc(s, 'bed', .55, -2.55, E); anc(s, 'table', -1.7, -.2, W_); anc(s, 'sink', 2.2, 1.9, E); anc(s, 'window', .4, -1.6, N); anc(s, 'ball', .3, -.9, 0)
    anc(s, 'kick', -.2, 1.2, W_); anc(s, 'floor', .2, -1.2, 1.2)
    ringa(s, 's', 6, 0, .6, 1.1)
    return done(s, ('wall', 'kitten', 'table', 'sink'))
