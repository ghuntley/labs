"""Mikey Forrester's flat: a sickly yellow alcove in a blue-grey room, one hard lamp."""
from _north import *

YEL, BLU = '#c8b040', '#5a6a78'


def build():
    Wd, Dp, H = 5.6, 5.8, 2.9
    ops = {'s': [D_(-1.6, .95, 2.15, '#6a5a48', d=dict(frame='#8a8478'))], 'w': [W(.6, 1.2, 1.5, .9)]}
    s = interior('mikey', Wd, Dp, H, ('breezeblock', BLU), ('carpet', '#5a5048'), ops, 'street', neglect=.8, ceil=('plaster', '#8a8878'), cornice=False,
                 skirt='#3a4a5a', light=.8, rng=7, fit=dict(frame='#8a8478', cols=2, rows=2), seed=43)
    s.meta['viewY'] = -10
    with wallat(s, 'w', .6): blind(s, 0, .9, 1.2, 1.5, .75, '#a89a70')
    # the alcove: yellow blockwork framed by two piers
    s.m('breezeblock', YEL); s.box(-1.7, 0, -2.9, 1.7, H, -2.88, skip='bd', sub=.4)
    for k in (-1, 1):
        s.m('breezeblock', BLU); s.box(k * 1.7, 0, -2.9, k * 2.8, H, -1.5, skip='bdt', sub=.4)
        s.m('breezeblock', YEL); s.box(k * 1.7, 0, -2.9, k * 1.69, H, -1.5, skip='dt', sub=.4)
        s.solid(min(k * 1.7, k * 2.8), -2.9, max(k * 1.7, k * 2.8), -1.5, 3)
    s.m('plaster', '#8a8878'); s.box(-1.7, 2.5, -1.7, 1.7, H, -1.5)
    s.m('paint', '#3a4a5a'); s.box(-1.7, 0, -2.88, 1.7, .14, -2.86, skip='bd')
    with s.at(0, 0, -2.88):
        stain(s, 'stain', -.9, 2.2, 1.0, 1.0, .5); stain(s, 'crack', 1.0, 1.6, .6, .8, .6); socket(s, 1.2, .3)
        s.m('matte', '#3a3a3a'); s.box(-1.5, 1.7, 0, -1.2, 2.05, .12, skip='b')
    with s.at(.1, 0, -2.3, ry=E): mattress(s, 1.05, 1.95, .15, '#a8a898', '#2a4a7a', '#c84a3a', 6)
    A(s, 'bed', .1, -2.3, ry=E)
    # candelabra and junk beside the bed
    with s.at(1.4, 0, -2.5):
        crate(s, '#8a2a20')
        s.m('metal', '#1a1a1a'); s.cyl(0, .3, 0, .06, .02, 8); s.cyl(0, .3, 0, .01, .35, 6)
        for k in (-1, 0, 1):
            s.m('metal', '#1a1a1a'); s.tube([(0, .5, 0), (k * .1, .52, 0), (k * .12, .62, 0)], .008, 4)
            s.m('wax', '#d8d0b8'); s.cyl(k * .12, .62, 0, .012, .1, 6); s.m('glow', '#c08030'); s.ball(k * .12, .74, 0, .01, 6, sy=1.6)
    s.light(1.3, 1.1, -2.3, '#ff9a40', .5, 3, 'candle')
    with s.at(-1.35, 0, -2.55, ry=.3): ghetto(s, '#6a6a68')
    heap(s, -1.3, 0, -1.9, .5, .25, .4, seed=2)
    # one hard lamp from the side throws shadows on the yellow
    s.light(-1.2, 2.3, -.6, '#ffe0a0', 1.8, 7); s.light(.6, 1.8, 1.2, '#a8b8d0', .6, 6, 'fill', ch=0)
    shade(s, 0, 2.3, .6, H, '#c8a060', .5, 6, '#ffc080', 'bulb')
    A(s, 'host', .7, -1.2, -.7, -1.0); A(s, 'guest', -.7, -1.0, .7, -1.2)

    # east wall: a dresser of salvage
    with wallat(s, 'e', .4):
        with s.at(0, 0, .26):
            drawers(s, 1.2, .9, .48, 4, ('paint', '#6a7a5a'), out=(2,))
            with s.at(-.25, .93, 0): tv(s, .45, None, ('plastic', '#8a8a80'), True)
            bottle(s, .3, .93, .05, '#3a2410'); bottle(s, .42, .93, -.05, '#1e3a1a'); ashtray(s, .2, .93, .15); can(s, .45, .93, .12)
        art(s, 'boxing', 0, 1.9, .7, tilt=-.05)
    with wallat(s, 'e', 2.0):
        with s.at(0, 0, .2): shelfunit(s, .9, 1.6, .32, 4, ('wood', '#7a5a38'), ['bits', 'videos', 'bottles', 'bits'])
    with s.at(-2.25, 0, -.6, ry=E + .4): armchair(s, '#7a4a2a', 'velvet', worn=True)
    A(s, 'chair', -2.2, -.6, ry=E + .4)
    with wallat(s, 's', .8):
        with s.at(0, 0, .25):
            table(s, 1.1, .5, .75, ('formica', '#8a8a7a'), ('metal', '#333333'))
            with s.at(-.3, .75, 0): phone(s, '#a82a20')
            with s.at(.3, .75, 0): kettle(s, '#c8b890')
            mug(s, .05, .75, .1, '#c8a020'); pizza(s, .0, .75, -.08, .2)
        poster(s, -.2, 1.6, .5, .7, 'stripes', 3, .03, ('#c8b040', '#3a4a5a', '#8a2a20'), fade=.6); stain(s, 'damp', .8, 2.2, 1.2, 1, .7)
    with wallat(s, 's', -1.6): switch(s, .7, 1.25, '#b8b0a0')
    # a clock with a red case by the door
    with wallat(s, 'w', 2.2): clock(s, 0, 1.7, .17, rim='#a82a20')
    litter(s, -2.4, -1.3, 2.2, 2.3, 22, ('can', 'paper', 'crisps', 'take', 'bottle', 'news'), avoid=((.7, -1.2, .5), (-.7, -1.0, .5)))
    binbag(s, 2.4, 0, -1.1); binbag(s, 2.0, 0, -1.2, .8)
    A(s, 'start', -1.5, 2.0, ry=PI); A(s, 'door', -1.6, 2.3, ry=S_); A(s, 'mid', -.6, .4, ry=E); A(s, 'mid2', .6, .4, ry=W_)
    grime(s, .6, seed=8)
    return planned(s)
