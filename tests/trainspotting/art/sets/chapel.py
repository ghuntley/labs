"""A crematorium chapel: white walls, tall leaded windows, oak pews and a catafalque before plum curtains. The casket
is the prop `s_casket` at (0.6, 1.05, -6.2); the drawn curtains are two `s_drape` props."""
from _south_rest import *
from _south_bar import globe


def build():
    Wd, D, H = 10, 16, 5.2; r = random.Random(3)
    wins = [W(k, z, 1.5, 2.8, 1.3, kind='round', fit='gothic', glass='pane', lights=3) for k in 'we' for z in (-3.5, 0, 3.5)]
    s, rm = box_room('chapel', Wd, D, H, ('plaster', '#d8d4c8'), ('carpet', tone('carpet', '#4a4a5a', .9)), wins + [Dr('s', 0, 1.8, 2.6, '#6a4428', 'wood', d=dict(frame='#6a4428'))],
                     'park', .1, 161, ('plaster', '#e4e0d6'), 1.6, 12, skirt='#6a4428', dado=('wood', '#7a5030', 1.0))
    # timber roof beams
    with fine(s, 0):
        s.m('wood', '#6a4428')
        for z in np.arange(-6, 7, 2.6):
            s.box(-5, H - .3, z - .1, 5, H, z + .1)
            for sg in (-1, 1): s.beam((sg * 5, H - 1.4, z), (sg * 3.8, H - .25, z), .14, .18)
        for k in 'we':
            for z in (-3.5, 0, 3.5):
                with rm.on(k, z):
                    s.m('metal', '#2a2a2a')
                    for i in range(1, 6): s.box(-.75 + i * .25 - .006, 1.3, -.2, -.75 + i * .25 + .006, 3.4, -.19, bev=-1)
                    for j in range(1, 9): s.box(-.75, 1.3 + j * .25, -.2, .75, 1.312 + j * .25, -.19, bev=-1)
    # the chancel
    dais(s, -5, -8, 5, -4.6, .3, ('carpet', tone('carpet', '#5a2a30', .9))); dais(s, -2, -4.6, 2, -4.25, .15, ('carpet', tone('carpet', '#5a2a30', .9)))
    with s.at(.6, .3, -8), fine(s):
        s.m('matte', '#0c0808'); Q(s, -1.7, 0, 1.7, 2.8, .01)
        with s.at(-1.7, 0, .06): curtain_(s, 3.4, 2.8, '#3a1430', 16)
        M(s, OAK); s.box(-2.0, 0, 0, -1.7, 3.1, .25, skip='bd'); s.box(1.7, 0, 0, 2.0, 3.1, .25, skip='bd'); s.box(-2.1, 2.8, 0, 2.1, 3.2, .3, skip='b')
        s.m('gold', '#b89848'); B(s, 0, 3.4, .03, .07, 1.0, .04); B(s, 0, 4.05, .03, .55, .07, .04)
    with s.at(.6, .3, -6.2), fine(s):
        s.m('velvet', '#2a1424'); s.box(-1.15, 0, -.42, 1.15, .7, .42, skip='d'); s.m('wood', '#5a3a24'); s.box(-1.2, .7, -.46, 1.2, .75, .46)
        s.m('gold', '#a88840'); s.box(-1.16, .6, -.43, 1.16, .63, .43, skip='dt')
        spray(s, 0, .0, .75, 1.4, .5, seed=1); spray(s, -1.6, 0, .2, .6, .5, ('#f4f0e8', '#f0e8c0'), 20, 2); spray(s, 1.6, 0, .2, .6, .5, ('#f4f0e8', '#e8c0c8'), 20, 3)
    s.solid(-.6, -6.7, 1.8, -5.7, 1.6)
    # curtain track in front of the catafalque
    with fine(s, 0): s.m('gold', '#a88840'); s.rod((-1.6, 3.3, -5.4), (2.8, 3.3, -5.4), .025, 6)
    for x in (-1.6, 2.8):
        with s.at(x - .25, .3, -5.4): curtain_(s, .5, 3.0, '#4a1a3a', 5)
    # the lectern
    with s.at(-2.6, .3, -5.3, ry=.3), fine(s):
        M(s, OAK); s.box(-.35, 0, -.2, .35, 1.1, .2, skip='d'); s.box(-.4, 0, -.25, .4, .1, .25)
        with s.at(0, 1.15, 0, rx=-.3): s.box(-.4, -.03, -.28, .4, .02, .28); s.m('matte', '#e8e4d8'); s.box(-.2, .02, -.14, .2, .04, .14)
        s.m('gold', '#b89848'); B(s, 0, .45, .21, .04, .4, .02); B(s, 0, .7, .21, .24, .04, .02)
        s.m('metal', '#222222'); s.tube([(.25, 1.15, .1), (.25, 1.4, .05), (.15, 1.45, -.1)], .008, 4)
        s.solid(-.35, -.2, .35, .2, 1.2)
    with s.at(0, .3, 0):
        stand_(s, -1.3, -7.3, seed=4); stand_(s, 3.4, -7.2, ('#f0d040', '#f4f0e8'), 5); stand_(s, -4.2, -7.3, seed=6)
        for x in (-.9, 2.1):
            s.m('gold', '#b89848'); s.lathe([(0, 0), (.15, 0), (.03, .15), (.025, 1.4), (.07, 1.45), (0, 1.46)], 10, x, 0, -7.2)
            s.m('wax', '#efe6d0'); s.cyl(x, 1.46, -7.2, .03, .3, 8); s.m('glow', '#ffb050'); s.ball(x, 1.8, -7.2, .02, 6, sy=2)
    s.light(.6, 2.2, -6.8, '#ffb060', .6, 5, 'candle')
    s.prop('piano', 4.4, .3, -6.0, W_)
    # pews
    rows = [-2.6, -1.3, 0, 1.3, 2.6, 3.9, 5.2]
    for i, z in enumerate(rows):
        for sx in (-1, 1):
            with s.at(sx * 2.5, 0, z, ry=PI): pew_(s, 3.2)
    k = 0
    for i, z in enumerate(rows):
        for x in (-3.7, -2.9, -2.1, -1.3, 1.3, 2.1, 2.9, 3.7):
            if i < 6: anc(s, f'p{k}', x, z, N); k += 1
    for i in range(8): anc(s, f'g{i}', (1.4, 2.05, 2.9, 3.6)[i % 4], rows[3] if i < 4 else rows[4], N)
    s.m('carpet', tone('carpet', '#6a2a30', .9)); F(s, -.7, -4.25, .7, 8, .008)
    # walls
    for k in 'we':
        for z in (-1.75, 1.75, 5.25):
            with rm.on(k, z): sconce(s, 2.3, .7, 7, light=(z == 1.75))
        with rm.on(k, 0), s.at(0, 0, .04): radiator(s, 0, 1.4, .6, .2)
    with rm.on('n', -3.6):
        M(s, OAK); s.box(-.3, 2.0, 0, .3, 2.9, .04)
        for i, n in enumerate(('192', '468', '23')): text(s, n, 0, 2.7 - i * .25, .045, .14, .4, 'matte', '#f0ece0', bold=.03)
    with s.at(3.2, 0, 7.4): table_(s, 1.2, .5, .8, OAK); books_(s, -.3, .8, 0, 5, 2); books_(s, .2, .8, 0, 4, 3)
    for z in (-2, 2.5): globe(s, 0, 3.9, z, H, '#ffd8a0', .7, 10, light=z < 0, rad=.22)
    s.light(.6, 3.5, -4.5, '#ffe0c0', 1.0, 8); fill_light(s, 0, 3, 2, .8, 10); fill_light(s, -2.5, 3, -5, .6, 6)
    s.effect('shaft', -4.9, 3.6, 0, d=[1, -.6, .2], len=7, w=1.0, i=.08, sun=1); s.effect('motes', -2, .5, 0, r=3)

    anc(s, 'catafalque', .6, -5.2, S_); anc(s, 'minister', -2.75, -5.8, .3, .3)
    anc(s, 'start', 0, 7.0, N); anc(s, 'door', 0, 7.4, S_); 
    anc(s, 'mid', -.5, -3.7, E); anc(s, 'mid2', .5, -3.7, W_)
    ringa(s, 's', 6, 0, 6.5, .6)
    return done(s, ('minister',))
