"""The cheap hotel room where the four sleep it off. A double bed against the north wall, gold curtains drawn over two
windows on the east, a washbasin between them whose mirror is an opening onto a dim false room (a double stands behind
it at `reflect`). The door in the south wall opens on a corridor running east-west. Its leaf is the prop `s_hoteldoor`,
hinged at (-2.0, 0, 3.42)."""
from _south_hotel import *
from shapes import label

DX = -1.5


def build():
    H = 3.4; r = random.Random(14); x0, x1, z0, z1 = -3.2, 3.2, -3.4, 3.4
    cx0, cx1, cz0, cz1, CH = -8.0, 8.0, z1 + .14, z1 + 2.34, 3.0
    s = interior('hotel', (cx0, z0, cx1, cz1), H, 'street', .4, 193, sub=.6, viewY=-7, sun=[14, 100])
    s.g.clear(); s.m('matte', '#3a3632'); F(s, x0 - .5, z0 - .5, x1 + .5, z1 + .3, -.03); F(s, cx0 - .5, z1, cx1 + .5, cz1 + .5, -.03)
    rm = Rm(s, x0, z0, x1, z1, H)
    rm.win('e', -1.8, 1.3, 2.2, .6); rm.win('e', 1.8, 1.3, 2.2, .6)
    rm.gap('e', 0, .6, .8, y=1.2, walk=False)
    rm.shell(PAPER, NAVY, ('plaster', '#cfc6b0'), 1.2, 9, dict(cols=2, rows=2, frame='#d8d0c0'), skirt=MAROON, skip='s', cornice=True)
    HALL = ('plaster', '#b8a8a0')
    part(s, (x0, z1 + .07), (x1, z1 + .07), H, HALL, [(DX - x0, 1.0, 2.3)], .14, PAPER, MAROON, MAROON)
    with s.at(DX, 0, z1, ry=PI): surround(s, 1.0, 2.3); switch(s, -.85)
    with fine(s): s.m('plaster', '#ece8de'); s.box(x0, H - .12, z1 - .08, x1, H, z1, skip='ft'); s.box(x0, H - .06, z1 - .14, x1, H, z1, skip='ft')

    # the double bed, slept in
    with s.at(.2, 0, -2.3): goldbed(s, 1.6, 2.0, .55, made=False, seed=5, cover=False)
    with s.at(.2, 0, -2.3), fine(s):
        s.m('velvet', shade(GOLD, .85)); drape(s, 1.58, 1.98, .35, .31, .03, 20, 8, 0, 'lrf')
        s.m('linen', '#d8c8c0'); drape(s, 1.6, .7, .58, .25, .04, 14, 6, .05, 'lrf', z0=.65)
    with s.at(-1.0, 0, -3.15): bedside(s, False, False, True)
    with s.at(1.4, 0, -3.15): cabinet(s, .46, .6, .4, ('wood', '#4a2a1c'), 1, 1, 'doors')
    with rm.on('n', .2): frame_pic(s, 0, 2.2, 1.2, None, 'glen', '#3a2a1c', mount='#d8d0c0', painted=True)

    # drawn curtains, a slit of dawn between them
    for z in (-1.8, 1.8):
        with rm.on('e', z): tallwin(s, 1.3, .6, 2.2, H, '#b07a24', .9, net=False)
        s.effect('shaft', 3.0, 2.5, z, d=[-1, -.4, -.15], len=6, w=.4, i=.12, sun=1, c='#ffc070')
        s.light(2.6, 1.8, z, '#ffa040', .5, 5, 'fill')

    # the basin and the looking glass
    with rm.on('e', 0), fine(s):
        w = .7
        s.m('ceramic', '#eceae4'); R(s, 0, .74, .25, w, .1, .5, .02); s.box(-w / 2, .84, 0, w / 2, .96, .04, skip='b')
        s.m('ceramic', '#c8ccc8')
        with s.at(0, .841, .28, rx=-H90, sc=(1.5, 1, 1)): disc(s, 0, 0, 0, .14, 20)
        s.m('chrome', '#c0c0c0')
        for sx in (-.22, .22): s.cyl(sx, .84, .1, .02, .08, 8); s.rod((sx, .9, .1), (sx * .8, .9, .2), .011, 6); s.box(sx - .04, .92, .09, sx + .04, .935, .11)
        for sx in (-.3, .3): s.cyl(sx, 0, .45, .014, .74, 6)
        s.rod((-.3, .6, .45), (.3, .6, .45), .012, 6)
        s.m('linen', '#e8e4d8'); hang(s, .02, .26, .62, .3, .47, 3, .015, rows=2)
        s.m('clear'); s.cyl(.26, .84, .3, .03, .1, 10); s.m('plastic', '#d8a020'); s.cyl(-.27, .84, .28, .03, .16, 8)
        s.m('wood', '#4a2a1c')
        for a in ((-.36, 1.14, .36, 1.2), (-.36, 2.0, .36, 2.06), (-.36, 1.2, -.3, 2.0), (.3, 1.2, .36, 2.0)): s.box(a[0], a[1], 0, a[2], a[3], .04, skip='b')
        s.m('clear'); Q(s, -.3, 1.2, .3, 2.0, .01)
        s.m('metal', '#888888'); s.rod((0, 2.06, .05), (0, 2.2, .15), .01, 5); s.m('glow', '#c8b090'); s.ball(0, 2.2, .18, .04, 8, sy=1.2)
        s.solid(-w / 2, 0, w / 2, .5, .85)
    # the false room behind the glass
    F_ = Rm(s, x1 + .3, -1.0, x1 + 3.2, 1.0, 3.0)
    F_.shell(('woodchip', '#6a6050'), NAVY, ('plaster', '#6a6458'), skip='w', skirt=MAROON, solid=False)
    with s.at(x1 + .3, 0, 1.0, ry=E):
        s.m('woodchip', '#6a6050'); wall(s, 2.0, 3.0, [dict(x=1.0, y=1.2, w=.6, h=.8)], .01)
    with F_.on('e', 0): shutdoor(s, .95, 2.3)
    s.light(x1 + 1.0, 2.3, 0, '#ffd8a0', .5, 4, 'fill')
    s.meta['vb'] = [[cx0, 0, z0], [cx1, H, cz1]]

    # west wall
    with rm.on('w', -1.4): shutdoor(s)
    with rm.on('w', .6): radiator(s, 0, 1.1, .6); frame_pic(s, 0, 1.9, .7, None, 'abstract', '#3a2a1c', mount='#d8d0c0', painted=True)
    with s.at(-2.85, 0, 2.3, ry=E): wardrobe_(s, 1.2, 2.1, .6, ('wood', '#4a2a1c'))
    # south wall: chest of drawers for the telly
    with s.at(1.2, 0, z1 - .27, ry=PI): cabinet(s, 1.3, .8, .5, ('wood', '#4a2a1c'), 3, 1)
    with s.at(1.2, 0, z1, ry=PI): frame_pic(s, 0, 1.9, .8, None, 'cottage', '#3a2a1c', mount='#d8d0c0', painted=True)
    with s.at(-2.6, 0, -2.9, ry=.6):  # luggage rack with a coat
        s.m('wood', '#4a2a1c')
        for x in (-.3, .3): s.beam((x, 0, -.2), (x, .45, .2), .03); s.beam((x, 0, .2), (x, .45, -.2), .03)
        s.m('leather', '#2a1a14')
        for x in (-.2, 0, .2): B(s, x, .44, 0, .06, .01, .42)
    rose(s, 0, 0, H, .55)
    bulb(s, 0, H - .5, 0, H, .6, 8, '#ffd0a0', ('glow', '#a88a60', .2, .22))
    # last night's leavings
    for i, (x, z) in enumerate(((1.9, -1.0), (-2.7, .9), (2.2, 2.4), (2.3, -2.6))): can_(s, x, 0, z, '#c8a030', '#a01c1c', i * 1.3 if i % 2 else None)
    bottle_(s, 1.45, .6, -3.15, '#7a4a14'); ashtray(s, 1.3, .6, -3.05)
    with s.at(.1, 0, 3.0, ry=.4), fine(s, 0): s.m('matte', '#d8c8a8'); B(s, 0, 0, 0, .34, .04, .34); s.m('matte', '#b02a20'); F(s, -.08, -.08, .08, .08, .041)
    grime(s, rm, 6, ('stain', 'crack', 'scuff'), 5, .35, sides='nw')
    cstain(s, 'stain', -1.8, H, 1.2, 1.6, None, .5)
    fill_light(s, 0, 2.5, .5, .8, 8); fill_light(s, 1.5, 2.0, -1.5, .5, 6)
    s.effect('motes', 1.5, .3, 0, r=2)

    # ---- the corridor
    co = Rm(s, cx0, cz0, cx1, cz1, CH); zc = (cz0 + cz1) / 2
    co.shell(HALL, ('pubcarpet', (.5, .36, .34)), ('plaster', '#c8c0b4'), skip='n', skirt='#6a6a64')
    for a, b in ((cx0, x0), (x1, cx1)):
        with s.at(a, 0, cz0): M(s, HALL); s.quad((0, 0, 0), (b - a, 0, 0), (b - a, CH, 0), (0, CH, 0)); s.solid(0, -.4, b - a, 0, 3)
    with fine(s):
        s.m('paint', '#6a6a64')
        for a, b in ((cx0, DX - .55), (DX + .55, cx1)): s.box(a, 0, cz0, b, .18, cz0 + .02, skip='bd')
    with s.at(DX, 0, cz0): surround(s, 1.0, 2.3); text(s, '216', 0, 2.65, .01, .14, .5, 'gold', '#c8a048', bold=.04)
    GREEN = '#4a6a58'
    for i, x in enumerate((-6, -2.5, 1.5, 5.5)):
        with co.on('s', x): shutdoor(s, .9, 2.15, GREEN, False, str(213 + i * 2))
    for i, x in enumerate((-5.5, 5.0)):
        with co.on('n', x): shutdoor(s, .9, 2.15, GREEN, False, str(214 + i * 4))
    with co.on('e', zc), fine(s):
        s.m('glow', '#c8d0d8'); Q(s, -.7, .7, .7, 2.5, .01); s.m('paint', '#6a6a64'); s.box(-.03, .7, 0, .03, 2.5, .04); s.box(-.7, 1.57, 0, .7, 1.63, .04)
    with co.on('w', zc): shutdoor(s, 1.2, 2.3, GREEN, False); label(s, 'exit', 0, 2.72, .02, .5, .2, lit=True)
    for x in (-5, 0, 5): dome(s, x, zc, CH, .7, 7, '#ffe0b0')
    fill_light(s, 6, 2, zc, .8, 8); fill_light(s, -3, 2, zc, .6, 8); fill_light(s, 2, 2, zc, .6, 8)
    with co.on('s', -.5, .02): extinguisher(s, 0, .4)
    with co.on('s', 3.5): frame_pic(s, 0, 1.7, .8, None, 'harbour', '#3a2a1c', mount='#d8d0c0', painted=True)
    grime(s, co, 6, ('stain', 'scuff'), 2, .35, sides='s')

    anc(s, 'bed1', -.2, -2.4, S_); anc(s, 'bed1b', .6, -2.4, S_)
    anc(s, 'bed2', -1.9, -.4, .3); anc(s, 'floor', .9, .9, -1.2)
    anc(s, 'bath', 2.2, 0, E); anc(s, 'reflect', 4.2, 0, W_)
    anc(s, 'start', DX, 2.7, N); anc(s, 'door', DX, 2.9, S_); anc(s, 'mid', -.6, 1.8, E); anc(s, 'mid2', .6, 2.2, W_)
    anc(s, 'chest', 1.2, 2.5, S_); anc(s, 'wardrobe', -2.1, 2.3, W_)
    ringa(s, 's', 6, 0, .6, 1.2)
    anc(s, 'outside', DX, zc, N); anc(s, 'hall', 6.5, zc, W_); anc(s, 'stairs', -7, zc, E)
    age(s, .4, 8)
    return done(s, ('bath', 'chest', 'wardrobe', 'outside', 'hall', 'stairs'))
