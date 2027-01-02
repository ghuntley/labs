"""The bedroom in fever: the same trains, drawn out into a corridor that will not end. The far wall is moved by the scene."""
from _south import *
from bedroom import PINE, PAPER, CARPET, rosette, engine


def build():
    Wd, D, H = 3.2, 36, 3.6
    s = interior('longroom', (-Wd / 2, -D + 4, Wd / 2, 4), H, None, .5, 103, sub=1.0)
    s.nodress = True
    rm = Rm(s, -Wd / 2, -D + 4, Wd / 2, 4, H)
    rm.shell(PAPER, CARPET, ('woodchip', '#b8b0a0'), skirt='#d8d0c0')
    r = random.Random(4)
    # bed at the near end, head to the south wall
    with s.at(0, 0, 2.9, ry=PI): bed_(s, 1.0, 2.0, .5, None, '#e8e2d4', PINE, .95, .0, seed=3)
    with rm.on('s', 0):
        s.m('glow', '#5a6a70'); Q(s, -.75, 1.1, .75, 2.3, .01); s.m('paint', '#d8d4c8')
        for x in (-.75, -.25, .25, .75): B(s, x, 1.1, .02, .05, 1.2, .04)
        drapes(s, 0, 2.5, 1.5, 1.0, '#8a7a68', 'linen', .1)
    # the same few things, over and over
    for i, z in enumerate(np.arange(0, -D + 5, -5.0)):
        with rm.on('w', z): rosette(s, 0, 1.6); bill(s, 'football', .8, 1.6, .7, .03 * (i % 3 - 1))
        with rm.on('e', z - 2.5):
            shelf(s, 0, 1.5, 1.0, .2, PINE); engine(s, -.2, 1.5, .1, ('#1e5a3a', '#1c3a8a', '#8a1a1a')[i % 3], 1.3); bill(s, 'railway', 1.2, 1.6, .7)
        s.light(0, 2.6, z, '#ffc890' if i % 2 else '#a8d0c0', .9, 7, 'lamp' if i % 2 == 0 else 'fill')
        fill_light(s, 0, 1.5, z - 2, .7, 7)
        with fine(s): s.m('glow', '#a08050'); s.ball(0, H - .3, z, .05, 8); s.m('matte', '#cccccc'); s.rod((0, H - .3, z), (0, H, z), .006, 4)
    for i, z in enumerate((2.6, 1.2)): 
        with rm.on('e' if i else 'w', z): bill(s, ('team', 'gig')[i], 0, 1.7, .7)
    fill_light(s, 0, 1.8, 2.5, 1.0, 6); s.light(0, 2.2, 2, '#ffc890', .8, 6)
    age(s, .6, 5)
    anc(s, 'bed', 0, 3.0, N); anc(s, 'start', 0, 1.2, N); anc(s, 'door', 0, -D + 5, N); anc(s, 'mid', -.5, 0, E); anc(s, 'mid2', .5, 0, W_)
    for i in range(6): anc(s, f's{i}', (-1 if i % 2 else 1) * 1.0, -3 - i * 4, E if i % 2 else W_)
    return done(s, check=False)
