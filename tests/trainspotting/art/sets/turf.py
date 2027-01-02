"""A north London betting shop: blue livery, a wall of televisions to the north, the cashier's glass to the east and
torn slips all over the carpet."""
from _south_bar import *
from shapes import label, toplabel

BLUE = '#1c3a8a'


def build():
    Wd, D, H = 7.6, 9, 3.0; r = random.Random(21)
    s, rm = box_room('turf', Wd, D, H, ('plaster', '#c8c4b8'), ('carpet', tone('carpet', '#2a3a6a', .9)), [Dr('s', 1.5, 1.0, 2.1, BLUE, 'paint'), W('s', -1.5, 3, 1.6, .8)],
                     'street', .45, 157, ('ceilingtile', None), 1.0, 7, dict(cols=3, rows=1), skirt=BLUE, dado=('paint', BLUE, 1.0))
    with rm.on('s', -1.5): venetian(s, 0, 2.4, 3, 1.5, '#c8c8c0')
    # the wall of screens
    with rm.on('n', -.6), fine(s, 0):
        s.m('paint', '#1a1a20'); s.box(-3.0, 1.5, 0, 3.0, 2.95, .05, skip='b')
        for i in range(5):
            x = -2.4 + i * 1.2
            if i == 2:  # the big one, left blank for the race
                s.m('plastic', '#151515'); B(s, x, 1.75, .25, 1.16, .9, .4); s.m('glow', '#1c4a1c'); Q(s, x - .52, 1.82, x + .52, 2.58, .455); continue
            crt(s, x, 1.85, .25, .8, '#1c1c1e'); label(s, ('screen', 'monitor', 'screen', 'screen2', 'screen')[i], x - .048, 1.85 + .328, .25 + .21 + .03, .56, .47, lit=True)
        for i in range(4): art(s, 'runners', -2.25 + i * 1.5, 1.25, .7, .5, .03)
    s.light(-.6, 2.2, -3.6, '#a0c0ff', .8, 6)
    # cashier's counter
    with s.at(2.3, 0, -4.5, ry=W_), fine(s):
        L = 5.5
        s.m('paint', BLUE); s.box(0, 0, -.5, L, 1.0, 0, skip='d'); s.m('formica', '#b8b0a0'); s.box(0, 1.0, -.6, L, 1.05, .12)
        s.m('clear'); Q(s, 0, 1.2, L, 2.3, -.2)
        s.m('metal', '#888888')
        for x in np.arange(0, L + .1, L / 4): s.box(x - .03, 1.05, -.23, x + .03, 2.3, -.17)
        s.m('paint', BLUE); s.box(0, 2.3, -.3, L, H, -.1); text(s, 'BETS  &  PAYOUTS', L / 2, 2.65, -.09, .3, 4.5, 'matte', '#f4f4f4', bold=.04)
        s.m('paint', BLUE); s.box(L, 0, -1.5, L + .1, H, 0)
        s.solid(0, -1.5, L + .1, 0, 1.05); s.solid(L, -1.5, L + .1, 0, H)
        for x in (2.06, 3.44): s.m('plastic', '#2a2a2a'); B(s, x + .3, 1.05, -.45, .35, .15, .3); s.m('glow', '#30c060'); Q(s, x + .2, 1.12, x + .4, 1.17, -.295)
    with rm.on('e', -3.3): board(s, 'NO BET ACCEPTED\nAFTER THE OFF', 0, 1.9, 1.6, .6, '#f0f0f0', BLUE, bold=.03)
    # form guides pinned along the west wall over a writing shelf
    with rm.on('w', -.5), fine(s, 0):
        s.m('wood', '#8a6a48'); s.box(-3, .95, 0, 3, 1.0, .4, skip='b')
        for i in range(12):
            x = -2.75 + i * .5; label(s, 'news', x, 1.6, .01, .44, .55, tint=(1, .85, .85) if i % 3 == 0 else None)
            if i % 2: toplabel(s, 'slip', x, 1.005, .2, .12, .15, ry=r.uniform(-.5, .5)); s.m('plastic', '#1c3a8a'); B(s, x + .15, 1.0, .2, .01, .01, .09)
    s.solid(-3.8, -3.5, -3.4, 2.5, 1)
    with rm.on('w', 3.5): bill(s, 'team', 0, 1.8, .8)
    with rm.on('e', 2.6): board(s, 'LUCKY 15\nONE WINNER\nDOUBLES THE ODDS', 0, 1.8, 1.4, 1.0, '#c81c1c', '#ffe040', bold=.04)
    with s.at(3.4, 0, 3.9, ry=W_ - .5): fruit(s)
    # stools and a standing table
    for i, (x, z) in enumerate(((-2.2, -2.6), (-1.2, -2.7), (.6, -2.6), (1.3, -2.4))):
        with s.at(x, 0, z, ry=N): cheap_chair(s, '#2a3a7a')
        anc(s, f'seat{i}', x, z, N)
    with s.at(-1.3, 0, 1.2):
        rtable(s, .5, 1.05, ('formica', '#b8b0a0')); 
        for i in range(4): toplabel(s, 'slip', r.uniform(-.3, .3), 1.055 + i * .002, r.uniform(-.3, .3), .12, .15, ry=r.random() * 6)
        ashtray(s, .1, 1.05, .2); mug_(s, -.2, 1.05, -.1)
    with fine(s, 0):
        for i in range(50):
            x, z = r.uniform(-3.2, 2.0), r.uniform(-4, 4)
            if i % 3: s.m('matte', r.choice(('#f0e0e0', '#f0f0e8', '#f0e8b0')))
            else: toplabel(s, 'slip', x, .008, z, .12, .15, ry=r.random() * 6); continue
            with s.at(x, .008, z, ry=r.random() * 6): F(s, -.05, -.06, .05, .06)
    with s.at(2.0, 0, 1.4): s.m('metal', '#444444'); s.cyl(0, 0, 0, .2, .6, 10); s.m('matte', '#f0f0e8'); heap(s, 0, .6, 0, .2, .12, 3, 6)
    for x, z in ((-1.5, -2), (-1.5, 1.5), (1.2, 0), (3, -2)): panel_light(s, x, z, H, 1.2, .6, .9, 7, light=z < 1)
    fill_light(s, 0, 2, 0, .6, 7)
    s.effect('incense', -1.2, 1.1, 1.4, s=1)

    anc(s, 'start', 1.5, 3.7, N); anc(s, 'door', 1.5, 4.0, S_); anc(s, 'counter', 1.7, -1.06, E); anc(s, 'clerk', 3.2, -1.06, W_)
    anc(s, 'watch', -.6, -1.2, N); anc(s, 'mid', -.6, 0, E); anc(s, 'mid2', .6, 0, W_)
    for i, (x, z) in enumerate(((-2.6, -1.2), (-1.8, -.2), (.5, -.8), (-2.9, 1.5), (.4, 1.6), (-.2, 2.6))): anc(s, f'p{i}', x, z, N + r.uniform(-.3, .3))
    return done(s, ('counter', 'watch'))
