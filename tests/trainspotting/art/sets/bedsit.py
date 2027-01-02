"""Renton's London bedsit: ochre walls, a water-stained ceiling, one narrow bed and a floral lamp. A purple hallway
runs south to the front door."""
from _south import *
from shapes import label, toplabel

OCHRE = ('plaster', '#b88a48')


def check(X, Z):
    a = (np.floor(X / .12) + np.floor(Z / .12)) % 2
    return np.where(a[..., None] > 0, np.array([.75, .85, 1.0]), np.array([.25, .4, .75]))


def build():
    H = 2.9; r = random.Random(17); x0, x1, z0, z1, z2 = -2.0, 2.0, -2.9, 2.5, 6.6
    s = interior('bedsit', (x0, z0, x1, z2), H, 'upper', .6, 151, sub=.5)
    rm = Rm(s, x0, z0, x1, z1, H); hall = Rm(s, -.2, z1 + .12, 1.6, z2, H)
    rm.win('n', .5, 1.3, 1.7, .8)
    rm.shell(OCHRE, ('carpet', tone('carpet', '#6a4a30', .8)), ('plaster', '#c8b898'), 1.3, 7, dict(cols=2, rows=2, frame='#d8ccb0'), skirt='#6a4a2a', skip='s', cornice=True)
    plum = ('flock', '#6a3a5a')
    hall.door('s', .7, 1.0, 2.2, '#4a1a18', 'paint', d=dict(frame='#8a6a50'))
    hall.shell(plum, ('pubcarpet', (.7, .6, .7)), ('plaster', '#a89880'), skip='n', skirt='#5a2a24', dado=('paint', '#5a2a2a', 1.0))
    part(s, (x0, z1 + .06), (x1, z1 + .06), H, plum, [(2.7, .9, 2.05)], .12, OCHRE, '#c8b898', '#6a4a2a')
    with s.at(1.15, 0, z1 + .14, ry=PI): leaf_door(s, .88, 2.03, '#c8b898', ang=-1.5)

    # the hallway
    with hall.on('s', .7):
        s.m('glow', '#3a4a60'); Q(s, -.3, 1.4, -.06, 2.0, -.07); Q(s, .06, 1.4, .3, 2.0, -.07)
        s.m('gold', '#b89a50'); B(s, 0, 1.0, -.08, .26, .06, .02)
        s.m('matte', '#3a3028'); F(s, -.45, .1, .45, .6, .01); papers(s, .1, .012, .4, 3, .1, 3)
    with hall.on('w', 4.4):
        fake_door(s, 0, .85, 2.05, '#5a2a24', frame='#8a6a50')
        s.m('wood', '#4a2a18'); B(s, 1.2, 1.7, .02, .7, .1, .03)
        for i, c in enumerate(('#5a3a6a', '#2a3a4a', '#6a5a40')): s.m('tweed', c); cush(s, 1.0 + i * .2, .9, .1, .3, .8, .14, .4, 5, .01, i)
    with hall.on('e', 3.4):
        s.m('plastic', '#d8d0b8'); B(s, 0, 1.3, .03, .1, .22, .06); B(s, -.02, 1.32, .08, .05, .2, .04)  # entry phone
        switch(s, .3)
    with hall.on('e', 5.2):
        s.m('paint', '#8a8478'); B(s, 0, 1.9, .08, .5, .4, .16); pipe(s, [(0, 2.3, .05), (0, H, .05)], .02, '#555555', 'metal')
        decal(s, 'peel', -.8, 1.8, 1, None, .6)
    for i in range(5): binbag(s, .05 + (i % 2) * .2 if i < 3 else 1.35, 0, 5.4 + i * .22 if i < 3 else 5.9 + (i - 3) * .4, .26, '#1a1a1c' if i % 2 else '#8a8a90', i)
    bulb(s, .7, 2.5, 4.6, H, .6, 5, '#ffb060')
    grime(s, hall, 6, ('stain', 'damp', 'scuff'), 2, .6, sides='ew')

    # ceiling stains and the amber pendant
    for x, z, w in ((0, -.2, 2.2), (.8, 1.2, 1.4), (-1.2, -1.8, 1.3)): cstain(s, 'stain', x, H, z, w, None, .9)
    cstain(s, 'damp', .2, H - .003, 0, 1.5, None, .7)
    bulb(s, 0, 2.62, -.2, H, .8, 6, '#ffa850', ('glow', '#a86a20', .13, .2))
    grime(s, rm, 8, ('stain', 'damp', 'crack', 'peel'), 5, .45)

    # the bed along the west wall
    with s.at(-1.45, 0, -1.5):
        bed_(s, 1.0, 2.0, .5, None, '#c8d0d8', ('wood', '#6a4a30'), .85, base=('tweed', '#4a4a5a'), seed=4)
        with fine(s): s.m('linen'); drape(s, 1.0, 1.5, .53, .22, .03, 16, 4, .06, 'lrf', z0=.25, tintf=check)
    with s.at(-1.75, 0, -.2, ry=E):
        cabinet(s, .45, .55, .4, ('wood', '#7a5034'), 2)
        tlamp(s, -.05, .55, -.05, '#e8e0d0', '#e86a5a', True, 1.1, .7, 4.5, '#ff9a60')
        mug_(s, .12, .55, .1, '#3a6a8a'); books_(s, .1, .55, -.1, 2, 3)
    # window, radiator, telly stand
    with rm.on('n', .5): drapes(s, 0, 2.65, 1.3, .6, '#3a5a6a', 'linen', 0, cw=.35); radiator(s, 0, 1.0, .5)
    with s.at(.9, 0, -2.55):
        s.m('metal', '#222222'); legs4(s, .55, .4, .6, .012); s.m('wood', '#5a3a24'); B(s, 0, .6, 0, .65, .03, .48); B(s, 0, .2, 0, .6, .02, .42)
        books_(s, -.1, .22, 0, 3, 8); s.solid(-.32, -.24, .32, .24, .6)
    # kitchenette on the east wall
    with rm.on('e', -1.9):
        kitchen(s, 1.8, ('formica', '#c8a878'), ('formica', '#6a5a48'), sink=-.3, hob=.6, wall_units=False, splash=('walltile', '#c8b898'))
        kettle_(s, .25, .91, .2, '#d8d0c0'); mug_(s, .15, .91, .45, '#c84a3a')
        s.m('metal', '#555555'); s.cyl(.47, .93, .42, .1, .01, 12); s.m('gloss', '#222222'); s.cyl(.47, .93, .42, .12, .04, 12, caps=False)
        shelf(s, 0, 1.6, 1.6); stock(s, -.7, .3, 1.6, .18, .22, 'goods', r)
        for i in range(4): plate_(s, .55, 1.6 + i * .02, .11, .1)
    with s.at(1.68, 0, -.65, ry=W_): fridge_(s, .85, '#d8d4c4')
    with s.at(1.68, .85, -.65, ry=W_): label(s, 'boombox', 0, .12, .1, .5, .22)
    with s.at(1.68, .85, -.65, ry=W_): s.m('plastic', '#1a1a1a'); B(s, 0, 0, 0, .52, .24, .19)
    # the little round table where three men eat chips
    with s.at(.3, 0, 1.0): rtable(s, .42, .72, ('wood', '#a87a50'), ('wood', '#6a4a30'))
    seats = []
    for i, a in enumerate((PI - .9, PI, PI + .9)):
        x, z = .3 + math.sin(a) * .8, 1.0 + math.cos(a) * .8
        with s.at(x, 0, z, ry=a + PI): chair_(s, ('wood', '#6a4a30'), kind='bar')
        anc(s, f'c{i}', x, z, a + PI)
    # chest of drawers and a wardrobe
    with s.at(-1.75, 0, 1.0, ry=E):
        cabinet(s, 1.0, .9, .45, ('wood', '#7a5034'), 3)
        books_(s, -.3, .9, 0, 4, 5); s.m('matte', '#c8a868'); B(s, .25, .9, 0, .25, .06, .3)
    with s.at(-1.2, 0, 2.2, ry=PI): wardrobe_(s, 1.2, 2.0, .55, ('wood', '#5a3a24'))
    with rm.on('w', 1.0): bill(s, 'rocker', -.2, 1.75, .8, .02); bill(s, 'railway', .5, 1.7, .55, -.03)
    with rm.on('e', .6):
        bill(s, 'calendar', 0, 1.7, .6); mirror(s, .9, 1.5, .45, .7, '#5a3a24', 'wood')
    with s.at(-.3, 0, z1, ry=PI):
        s.m('wood', '#5a3a24'); B(s, 0, 1.7, .02, .5, .08, .03); s.m('tweed', '#2a3040'); cush(s, 0, .95, .08, .45, .75, .1, .3, 5, .005, 3)  # the suit
    with rm.on('w', -1.5):
        for i in range(5): notice(s, -.6 + i * .28, 1.4 + (i % 2) * .2, .15, .11, ('#8ab0d0', '#d8b080', '#a8c890', '#d89080', '#c8c8d8')[i], None, r.uniform(-.1, .1), lines=0)
    with s.at(.7, 0, z1): switch(s, .65)
    rug_(s, -.2, -.6, 1.4, 1.8, 0, 'rug', (.8, .7, .6))
    cbox_(s, -1.2, 2.0, 2.2, .5, .3, .4, .1)
    fill_light(s, 0, 2, 0, .5, 6); fill_light(s, .7, 2, 4.5, .3, 4)
    s.effect('motes', .4, .3, -1.8, r=1.2)

    anc(s, 'bed', -1.45, -1.6, S_); anc(s, 'bedfoot', -1.45, -1.3, N); anc(s, 'bedside', -1.15, -1.3, E)
    anc(s, 'tv', .9, -2.55, S_); anc(s, 'watch', .9, -1.6, N); anc(s, 'pile', 1.6, 1.5, 0)
    anc(s, 'start', .9, 2.0, N); anc(s, 'door', .7, 6.0, S_); anc(s, 'front', .7, 6.1, N); anc(s, 'hall', .7, 4.6, S_)
    anc(s, 'mid', -.4, -.4, E); anc(s, 'mid2', .6, -.4, W_)
    anc(s, 'kettle', 1.0, -1.6, E); anc(s, 'fridge', 1.0, -.65, E); anc(s, 'drawers', -1.2, 1.0, W_); anc(s, 'window', .1, -2.3, N); anc(s, 'floor', -.2, -.7, .4)
    ringa(s, 's', 6, 0, -.5, .8)
    age(s, .6, 7); wash(s, (-1.6, 1.0, -.2), '#ff9a60', 3, .35)
    return done(s, ('front', 'hall', 'kettle', 'fridge', 'drawers', 'window', 'watch'))
