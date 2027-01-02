"""Bingo night at the social club: wood panelling, amber globes, a low stage and a lit number board."""
from _south_bar import *


def build():
    Wd, D, H = 14, 15, 3.8; r = random.Random(12)
    s, rm = box_room('bingo', Wd, D, H, ('panel', '#8a5a34'), ('pubcarpet', tone('pubcarpet', '#5a3028', .6)), [Dr('s', 4.5, 1.6, 2.2, '#5a3420', 'wood')], None, .35, 113,
                     ('ceilingtile', '#c8b898'), skirt='#4a2a18', dado=('wood', '#5a3420', 1.0))
    # stage
    dais(s, -4, -7.5, 4, -4.8, .5, ('wood', '#5a3420')); s.solid(-4, -7.5, 4, -4.8, 1.2)
    with fine(s):
        s.m('velvet', '#7a1a20'); hang(s, -4.2, -2.6, 3.5, .5, -7.3, 10, .08); hang(s, 2.6, 4.2, 3.5, .5, -7.3, 10, .08); hang(s, -4.3, 4.3, 3.75, 3.2, -4.9, 30, .06)
        s.m('velvet', '#4a1018'); hang(s, -2.6, 2.6, 3.5, .5, -7.4, 14, .05, both=False)
    # number board
    with s.at(0, .5, -7.2), fine(s, 0):
        s.m('gloss', '#101018'); s.box(-2.2, .7, 0, 2.2, 2.75, .1)
        text(s, 'BINGO', 0, 2.5, .11, .3, 3, 'glow', '#ffc040', bold=.05)
        for i in range(90):
            x, y = -2.0 + (i % 15) * .2857, 2.15 - (i // 15) * .25
            on = r.random() < .3; s.m('glow' if on else 'matte', '#e8a030' if on else '#2a2a34'); Q(s, x - .11, y - .1, x + .11, y + .1, .11)
            if on: s.m('matte', '#301808'); Q(s, x - .05, y - .05, x - .02, y + .05, .115); Q(s, x + .02, y - .05, x + .05, y + .05, .115)
    with s.at(0, .5, -5.4), fine(s):
        s.m('wood', '#6a3a20'); B(s, 0, 0, 0, 1.4, 1.0, .6); s.m('gold', '#c8a040'); Q(s, -.6, .5, .6, .8, .305); text(s, 'JACKPOT £50', 0, .65, .31, .14, 1.1, 'matte', '#5a1010', bold=.04)
        # ball blower
        s.m('chrome', '#bbbbbb'); s.cyl(.4, 1.0, 0, .15, .2, 12); s.m('clear'); s.ball(.4, 1.42, 0, .24, 14)
        for i in range(14): s.m('gloss', r.choice(SPINES)); s.ball(.4 + r.uniform(-.13, .13), 1.26 + r.uniform(0, .12), r.uniform(-.13, .13), .035, 6)
        s.m('metal', '#222222'); s.tube([(-.3, 1.0, 0), (-.3, 1.4, 0), (-.15, 1.55, -.2)], .01, 5)
    s.light(0, 3.2, -4.5, '#ffd8a0', 1.5, 8)
    s.effect('shaft', 0, 3.7, -3.5, d=[0, -1, -.7], len=3.5, w=.9, i=.08, c='#ffe0b0')
    # bar on the west
    with s.at(-5.2, 0, 3, ry=E): counter(s, 6, seed=3)
    with s.at(-7, 0, 3.2, ry=E): gantry(s, 6.4, seed=4)
    s.solid(-7, -3.2, -5.2, 3.2, 1.1)
    with rm.on('w', 0): board(s, 'LOUNGE BAR', 0, 3.2, 3, .45, '#3a1a10', '#e8c070')
    for z in (-2, 0, 2):
        with s.at(-4.7, 0, z): stool_(s, .75)
    # tables
    spots = [(-2.8, -2.6), (.4, -2.8), (3.6, -2.6), (-2.6, .6), (3.4, .4), (-2.4, 4.0), (1.0, 4.6), (5.4, -4.6), (5.6, 3.0)]
    k = 0
    def setting(x, z, n, a0, main=False):
        nonlocal k
        with s.at(x, 0, z): rtable(s, .55 if main else .45, .74, ('wood', '#6a3a20'))
        for i in range(n):
            a = a0 + i / n * 2 * PI; rr = .95 if main else .8; cx, cz = x + math.sin(a) * rr, z + math.cos(a) * rr
            with s.at(cx, 0, cz, ry=a + PI):
                if main: chair_(s, ('metal', '#8a7040'), ('velvet', '#8a2a20'), 'tube')
                else: cheap_chair(s, '#7a2a1c', 'velvet')
            px, pz = x + math.sin(a) * .28, z + math.cos(a) * .28
            if main: anc(s, f't{i}', cx, cz, a + PI)
            else: anc(s, f'p{k}', cx, cz, a + PI); k += 1
            with fine(s, 0), s.at(px, .742, pz, ry=a):
                if not main: s.m('matte', r.choice(('#f0c0c8', '#c0d8f0', '#f0e8b0'))); F(s, -.1, -.07, .1, .07)
            if main or i % 2: pint_(s, x + math.sin(a + .6) * .3, .74, z + math.cos(a + .6) * .3, r.choice((.3, .7, 1)), r.choice(('#b8701a', '#2a1408', '#c8a040')))
        ashtray(s, x, .74, z)
    setting(.4, 1.2, 4, .4, True)
    for i, (x, z) in enumerate(spots): setting(x, z, 3 if i % 2 else 4, i * .7)
    with rm.on('e', 0):
        with s.at(-5, 0, 0): banquette(s, 10, '#7a2a1c', 'velvet')
    for i, z in enumerate((-5.8, -2, 2, 5.8)):
        with rm.on('e', z):
            if i in (1, 2): frame_pic(s, 0, 2.1, 1.4, None, ('brewery', 'harbour')[i - 1], '#b08a40', 'gold')
            sconce(s, 2.9, .5, 5, light=False)
    with rm.on('n', 5.6): art(s, 'bingo', 0, 2.0, 1.6)
    with rm.on('n', -5.6): board(s, 'MEMBERS\nONLY', 0, 2.0, 1.2, .7, '#1c2a40', '#e8d8a8')
    with s.at(-6.5, 0, 5, ry=E): fruit(s)
    with s.at(-6.5, 0, 6, ry=E): fruit(s, '#2060c0')
    with rm.on('s', -1.5): frame_pic(s, 0, 2.0, 1.6, None, 'glen', '#b08a40', 'gold')
    with rm.on('s', 1.5): pinboard(s, 0, 1.7, 1.4, .9, 8)
    with rm.on('s', 4.5): board(s, 'EXIT', 0, 2.6, .6, .22, '#1a7a3a', '#ffffff', lit=True)
    i = 0
    for x in (-3.5, 0, 3.5):
        for z in (-2.5, 1.2, 4.6):
            if x or z > 0: globe(s, x + (.4 if x == 0 else 0), 3.0 if x == 0 else 2.8, z, H, '#ffb060', 1.1, 8, light=i % 2 == 0, rad=.17)
            i += 1
    fill_light(s, 0, 2.5, 0, .6, 12, 1); fill_light(s, 0, 2.5, 0, .5, 14)
    with fine(s, 0):
        s.m('wood', '#4a2a18')
        for z in (-.7, 3): s.box(-7, H - .25, z - .15, 7, H, z + .15, skip='tlr')

    anc(s, 'caller', -.1, -6.0, S_, .5); anc(s, 'start', 4.3, 6.4, N); anc(s, 'door', 4.5, 6.9, S_); anc(s, 'bar', -4.4, -1, W_); anc(s, 'keeper', -6.1, -1, E)
    anc(s, 'mid', 1.8, 3.0, E); anc(s, 'mid2', 2.8, 3.0, W_); anc(s, 'checker', 1.6, -.2, -2.4)
    return done(s)
