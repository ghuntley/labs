"""The hotel room where the deal is done: high ceiling, navy carpet, a gold satin bed against the north wall, two tall
netted windows on the east with a washbasin between, maroon doors. A dim corridor runs east-west outside the south door,
ending in a bright frosted window at its east end. The room's door is the prop `s_hoteldoor`."""
from _south_hotel import *


def build():
    H = 3.7; r = random.Random(8); x0, x1, z0, z1 = -3.1, 3.1, -3.6, 3.6
    cx0, cx1, cz0, cz1, CH = -9.0, 9.0, z1 + .14, z1 + 2.34, 3.1
    s = interior('suite', (cx0, z0, cx1, cz1), H, 'street', .35, 177, sub=.6, viewY=-5.2, sun=[30, 110])
    s.g.clear(); s.m('matte', '#3a3632'); F(s, x0 - .5, z0 - .5, x1 + .5, z1 + .3, -.03); F(s, cx0 - .5, z1, cx1 + .5, cz1 + .5, -.03)
    rm = Rm(s, x0, z0, x1, z1, H); DX = -1.3
    rm.win('e', -1.8, 1.3, 2.4, .6); rm.win('e', 1.7, 1.3, 2.4, .6)
    rm.shell(PAPER, NAVY, ('plaster', '#d8d0bc'), 1.5, 9, dict(cols=2, rows=2, frame='#d8d0c0'), skirt=MAROON, skip='s', cornice=True)
    part(s, (x0, z1 + .07), (x1, z1 + .07), H, ('plaster', '#a89888'), [(DX - x0, 1.0, 2.3)], .14, PAPER, MAROON, MAROON)
    with s.at(DX, 0, z1, ry=PI): surround(s, 1.0, 2.3)
    # the door leaf is the prop `s_hoteldoor`, hinged at (-1.8, 0, 3.62)
    with fine(s):  # cornice on the south wall
        s.m('plaster', '#ece8de'); s.box(x0, H - .12, z1 - .08, x1, H, z1, skip='ft'); s.box(x0, H - .06, z1 - .14, x1, H, z1, skip='ft')

    # the bed
    with s.at(-.4, 0, -2.5): goldbed(s, 1.2, 2.0, .55, seed=3)
    with s.at(-1.4, 0, -3.35): bedside(s, True, True)
    with rm.on('n', -.4): frame_pic(s, 0, 2.25, 1.3, None, 'harbour', '#3a2a1c', painted=True)
    with s.at(-2.5, 0, -3.25, ry=.3): sidechair(s)
    # windows and the basin
    for z in (-1.8, 1.7):
        with rm.on("e", z): tallwin(s, 1.3, .6, 2.4, H, net=False)
    with rm.on('e', -.05): washstand(s, .85)
    with s.at(2.45, 0, -1.8, ry=W_ - .25): sidechair(s)
    with s.at(2.6, 0, 2.95, ry=W_ + .5): armchair_(s, ('velvet', '#5a2a2a'), seed=2)
    # west wall: a second door, a chair, a radiator, a wardrobe
    with rm.on('w', -1.6): shutdoor(s)
    with s.at(-2.75, 0, -.3, ry=E): sidechair(s)
    with rm.on('w', 1.0): radiator(s, 0, 1.1, .6)
    with s.at(-2.75, 0, 2.5, ry=E): wardrobe_(s, 1.3, 2.2, .6, ('wood', '#4a2a1c'))
    with rm.on('w', 1.0): frame_pic(s, 0, 1.9, .7, None, 'glen', '#3a2a1c', painted=True)
    # south wall
    with s.at(1.3, 0, z1 - .27, ry=PI):
        cabinet(s, 1.2, .85, .5, ('wood', '#4a2a1c'), 3, 1)
        s.m('wood', '#6a4a30'); B(s, -.25, .85, 0, .4, .02, .28); kettle_(s, -.3, .87, 0); mug_(s, -.15, .87, .05); mug_(s, -.12, .87, -.07)
    with s.at(1.3, 0, z1, ry=PI): mirror(s, 0, 1.65, .8, 1.0, '#4a2a1c', 'wood')
    with s.at(DX, 0, z1, ry=PI): switch(s, -.85)
    with s.at(.75, 0, -3.3):  # luggage rack
        s.m('wood', '#4a2a1c')
        for x in (-.3, .3): s.beam((x, 0, -.2), (x, .45, .2), .03); s.beam((x, 0, .2), (x, .45, -.2), .03)
        s.m('leather', '#2a1a14')
        for x in (-.2, 0, .2): B(s, x, .44, 0, .06, .01, .42)
    rose(s, 0, 0, H, .6)
    bulb(s, 0, H - .55, 0, H, .5, 8, '#ffd0a0', ('glow', '#a88a60', .2, .22))
    grime(s, rm, 6, ('stain', 'crack', 'scuff'), 3, .35, sides='nwe')
    cstain(s, 'stain', -1.8, H, 1.5, 1.6, None, .5)
    fill_light(s, -.5, 2.6, .5, .9, 8); fill_light(s, 1.0, 2.0, -1.5, .6, 6); fill_light(s, -1.5, 2.2, 2.0, .5, 6)
    for z in (-1.8, 1.7): s.effect('shaft', 3.0, 2.7, z, d=[-1, -.6, -.3], len=6, w=.9, i=.14, sun=1)
    s.effect('motes', 1.2, .3, -.5, r=2.2)
    # the terrace across the street
    outside(s, 'e', 17, 80, 16, ('render', '#d8d0bc'), -5, .1, 4)
    with fine(s, 0):
        s.m('asphalt'); F(s, 3.5, -60, 30, 60, -5); s.m('paving'); s.box(3.4, -5, -60, 8, -4.88, 60, skip='d'); s.box(16.5, -5, -60, 26, -4.88, 60, skip='d')
        # the hotel's own front below the windows
        s.m('render', '#d8d0bc'); s.face([(3.45, -5, -20), (3.45, -5, 20), (3.45, .55, 20), (3.45, .55, -20)], (1, 0, 0)); F(s, 3.1, -20, 3.45, 20, .55)
        for z in (-12, -8, -4, 0, 4, 8): s.m('window', '#1c2228'); s.face([(3.48, -3.8, z - .6), (3.48, -3.8, z + .6), (3.48, -1.6, z + .6), (3.48, -1.6, z - .6)], (1, 0, 0))
        s.m('matte', '#c8a020')
        for o in (.2, .4): F(s, 8 + o, -60, 8.1 + o, 60, -4.98)
        s.m('matte', '#d8d8d0')
        for z in range(-60, 60, 8): F(s, 11.7, z, 11.85, z + 3, -4.98)

    # ---- the corridor
    co = Rm(s, cx0, cz0, cx1, cz1, CH)
    co.gap('e', (cz0 + cz1) / 2, 1.5, 2.2, y=.5, walk=False)
    WALL = ('plaster', '#a89888')
    co.shell(WALL, ('pubcarpet', (.45, .32, .32)), ('plaster', '#b8b0a0'), skip='n', skirt='#4a2424', dado=('paint', '#5a3030', 1.0))
    for a, b in ((cx0, x0), (x1, cx1)):
        with s.at(a, 0, cz0):
            M(s, WALL); s.quad((0, 0, 0), (b - a, 0, 0), (b - a, CH, 0), (0, CH, 0)); s.solid(0, -.4, b - a, 0, 3)
    with fine(s):
        s.m('paint', '#5a3030')
        for a, b in ((cx0, DX - .55), (DX + .55, cx1)): s.box(a, 0, cz0, b, 1.0, cz0 + .03, skip='bd'); s.m('wood', '#5a3a28'); s.box(a, 1.0, cz0, b, 1.05, cz0 + .05, skip='b'); s.m('paint', '#5a3030')
    with s.at(DX, 0, cz0): surround(s, 1.0, 2.3); text(s, '214', 0, 2.62, .01, .14, .5, 'gold', '#c8a048', bold=.04)
    # frosted glass blazing at the east end
    with co.on('e', (cz0 + cz1) / 2), fine(s):
        s.m('glow', '#d8dce0'); Q(s, -.8, .45, .8, 2.75, -.2)
        s.m('paint', '#6a5a50')
        for x in (-.75, 0, .75): s.box(x - .04, .5, -.15, x + .04, 2.7, -.08)
        for y in (.5, 1.6, 2.7): s.box(-.75, y - .04, -.15, .75, y + .04, -.08)
    s.light(cx1 - .6, 1.7, (cz0 + cz1) / 2, '#e0e8ff', 1.6, 9, 'fill', ch=0)
    s.effect('shaft', cx1 - .2, 2.2, (cz0 + cz1) / 2, d=[-1, -.25, 0], len=7, w=1.0, i=.12)
    s.effect('motes', cx1 - 3, .3, (cz0 + cz1) / 2, r=1.5)
    for i, x in enumerate((-7, -3.5, 0, 3.5, 7)):
        with co.on('s', x): shutdoor(s, .9, 2.15, '#4a2a24', False, str(211 + i * 2))
    for i, x in enumerate((-6.5, 6.0)):
        with co.on('n', x): shutdoor(s, .9, 2.15, '#4a2a24', False, str(212 + i * 4))
    for x in (-5.2, 1.8, 5.2):
        with co.on('s', x, .03): sconce(s, 1.9, .35, 5, '#ffb070', light=x < 0)
    with co.on('w', (cz0 + cz1) / 2): shutdoor(s, 1.2, 2.3, '#4a2a24', False); label_exit(s)
    with co.on('n', -4.5, .03): extinguisher(s, 0, .4)
    with co.on('n', 4.2): frame_pic(s, 0, 1.8, .8, None, 'cottage', '#3a2a1c', painted=True)
    grime(s, co, 8, ('stain', 'scuff', 'crack'), 9, .4, sides='s')

    anc(s, 'buyer', 2.45, -1.8, W_ - .25); anc(s, 'table', -.4, -1.9, S_); anc(s, 'minder', -2.75, -.3, E); anc(s, 'minder2', -2.5, -3.25, .3)
    anc(s, 'window', 2.3, 1.7, E); anc(s, 'basin', 2.0, -.05, E); anc(s, 'bedside', .6, -1.9, W_)
    anc(s, 'start', DX, 2.9, N); anc(s, 'door', DX, 3.1, S_); anc(s, 'mid', -.6, .6, E); anc(s, 'mid2', .6, .6, W_)
    for i, (x, z) in enumerate(((.9, -.6), (.3, -1.0), (.9, .5), (-.3, .3))): look(s, f't{i}', x, z, 2.45, -1.8)
    ringa(s, 's', 6, .2, .8, 1.1)
    zc = (cz0 + cz1) / 2
    anc(s, 'hall', -6.5, zc, E); anc(s, 'andreas', 4.5, zc, W_); anc(s, 'meet', 3.2, zc, E); anc(s, 'outside', DX, zc, N)
    age(s, .4, 6)
    return done(s, ('window', 'basin', 'bedside', 't0', 't1', 't2', 't3', 'hall', 'andreas', 'meet', 'outside'))


def label_exit(s):
    from shapes import label
    label(s, 'exit', 0, 2.75, .02, .5, .2, lit=True)
