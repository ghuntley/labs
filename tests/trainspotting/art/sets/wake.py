"""The back room of a pub laid on for the wake: one long bench, a row of tables crowded with pints, and a single plate
of sausage rolls."""
from _south_bar import *
from shapes import label, toplabel


def build():
    Wd, D, H = 8, 6.4, 2.9; r = random.Random(12)
    s, rm = box_room('wake', Wd, D, H, ('woodchip', '#8a6a58'), ('pubcarpet', (.4, .34, .34)), [Dr('s', 2.6, .95, 2.1, '#4a2a18', 'wood'), W('e', 0, 1.6, 1.3, 1.1)],
                     'street', .5, 165, ('ceilingtile', '#b0a088'), 1.2, 8, dict(cols=3, rows=2, frame='#4a2a18'), skirt='#3a2014', dado=('wood', '#4a2a18', 1.2))
    with s.at(-3.4, 0, -3.15): banquette(s, 6.8, '#7a4a24', 'vinyl')
    for i in range(7): anc(s, f'b{i}', -2.7 + i * .9, -2.82, S_)
    for j, x in enumerate((-2.25, -.75, .75, 2.25)):
        with s.at(x, 0, -2.05):
            table_(s, 1.3, .65, .74, ('wood', '#5a3420'), ('metal', '#1c1c1c'), metal=True)
            for k in range(5): pint_(s, r.uniform(-.55, .55), .74, r.uniform(-.22, .22), r.choice((1, 1, .7, .4, 0)), r.choice(('#b8701a', '#2a1208', '#c89020')))
            ashtray(s, r.uniform(-.4, .4), .74, .15); toplabel(s, 'mat', .3, .742, -.1, .09, .09)
            if j == 1:
                plate_(s, 0, .74, .05, .17)
                for k in range(9):
                    with s.at((k % 3 - 1) * .07, .765 + (k // 6) * .03, (k // 3 % 2 - .5) * .09 + .05, rz=H90): s.m('matte', '#c88a3a'); s.cyl(0, -.03, 0, .018, .06, 8)
    for i, x in enumerate((-3.3, 3.3)):
        a = E if x < 0 else W_
        with s.at(x, 0, -1.6, ry=a): chair_(s, ('wood', '#4a2a18'), ('vinyl', '#7a4a24'))
        anc(s, f'e{i}', x, -1.6, a)
    # buffet along the west wall
    with s.at(-3.6, 0, 1.2, ry=E):
        table_(s, 2.2, .7, .76, ('wood', '#5a3420')); s.m('linen', '#e8e4d8'); drape(s, 2.2, .7, .77, .4, .015, 12)
        for i in range(3):
            plate_(s, -.75 + i * .65, .775, 0, .2)
            for k in range(8):
                with s.at(-.75 + i * .65, .79, 0, ry=k * .785): s.m('matte', ('#e8dcc0', '#d8b070', '#c8a060')[i]); s.prism([(.02, 0), (.13, -.05), (.13, .05)], 0, .03)
        for k in range(6): plate_(s, .95, .775 + k * .015, .22, .1)
    with rm.on('n', 0): frame_pic(s, 0, 2.0, 1.3, None, 'harbour', '#8a7040', 'gold', painted=True)
    with rm.on('n', -2.4): frame_pic(s, 0, 1.95, .8, None, 'glen', '#3a2014', painted=True)
    with rm.on('n', 2.4): frame_pic(s, 0, 1.95, .8, None, 'brewery', '#3a2014')
    for x in (-1.25, 1.25, -3.5, 3.5):
        with rm.on('n', x): sconce(s, 2.0, .7, 6, light=abs(x) < 2)
    with rm.on('e', 0): drapes(s, 0, 2.55, 1.6, .9, '#6a2a24'); nets(s, 0, 1.1, 2.4, 1.6, '#d8d0b8')
    with rm.on('w', 1.2): mirror(s, 0, 1.9, 1.6, .8)
    with rm.on('s', -1.5): art(s, 'darts', 0, 1.73, .6, .6, .03); s.m('wood', '#3a2014'); s.box(-.4, 1.33, 0, .4, 2.13, .025, skip='b')
    with rm.on('s', .5): label(s, 'chalk', 0, 1.8, .02, .5, .75)
    with s.at(2.9, 0, .3):
        rtable(s, .4); pint_(s, .1, .74, 0, 0); pint_(s, -.1, .74, .1, .3)
        for a in (0, 2.2, 4.2):
            with s.at(math.sin(a) * .7, 0, math.cos(a) * .7, ry=a + PI): chair_(s, ('wood', '#4a2a18'), ('vinyl', '#7a4a24'))
    s.prop('coatrack', -1.0, 0, 2.8)
    for x in (-1.5, 1.5): globe(s, x, 2.3, -1.6, H, '#ffb060', .9, 7)
    fill_light(s, 0, 2.2, 1, .7, 7)
    anc(s, 'start', 2.6, 2.5, N); anc(s, 'door', 2.6, 2.8, S_); anc(s, 'mid', -.6, .5, E); anc(s, 'mid2', .6, .5, W_); anc(s, 'sing', 0, -.9, N)
    ringa(s, 's', 6, 0, .8, 1.0)
    age(s, .5, 3)
    return done(s, ('sing',))
