"""The leisure services interview room: a long bare hall, teal carpet, a tropical mural and one lonely chair."""
from _north import *

WALL = ('plaster', '#b8b098')
OAK = ('oak', '#a87a48')


def carver(s, c='#6a2a24'):
    """A heavy wooden armchair."""
    s.m('wood', '#5a3a24')
    for sx in (-.25, .25):
        s.cbox(sx, 0, .22, .05, .66, .05); s.cbox(sx, 0, -.22, .05, 1.0, .05); s.cbox(sx, .64, .02, .07, .04, .52); s.cbox(sx, .15, 0, .03, .03, .44)
    s.cbox(0, .38, 0, .52, .05, .48); s.cbox(0, .95, -.22, .55, .07, .05)
    s.m('leather', c); rc(s, 0, .42, .01, .46, .07, .46, .02, 2); rc(s, 0, .58, -.22, .42, .36, .06, .02)


def notice(s, x, y, t, bg='#2a5aa0', fg='#f0f0f0', w=.3, h=.2):
    s.m('matte', bg); flat(s, x - w / 2, y - h / 2, x + w / 2, y + h / 2, .012); s.m('matte', fg)
    L = t.split('|'); th = min(h / (len(L) * 1.8), w * .95 / max(len(q) for q in L))
    for i, q in enumerate(L): letters(s, q, x, y + (len(L) / 2 - i - .8) * th * 1.5, th, .014)


def build():
    Wd, Dp, H = 6.0, 13.0, 3.4
    dr_ = lambda c: D_(c, .95, 2.15, '#4a6a80', d=dict(frame='#e0e0d8', panels=False))
    ops = {'n': [dr_(0), D_(1.5, .9, 2.15, '#2a2a2a', d=dict(frame='#e0e0d8', panels=False))], 's': [dr_(.9)]}
    s = interior('office', Wd, Dp, H, WALL, ('lino', '#8a8c88'), ops, 'street', neglect=.35, ceil=('plaster', '#c8c4b4'), cornice=False, skirt='#6a6e70', seed=67)
    cornice(s, '#c0bcaa')
    s.m('carpet', '#1e5a6a'); s.box(-2.2, 0, -5.6, 2.2, .012, 5.4, skip='d', sub=.6, bev=-1)
    # conduit and trunking
    for side in 'ew':
        with wallat(s, side, 0):
            s.m('paint', '#7a7e80'); s.box(-6.5, .22, 0, 6.5, .34, .07, skip='b')
            for x in (-4, 0, 4):
                with s.at(0, 0, .07): socket(s, x, .24)
            pipe(s, [(-6.5, 3.0, .05), (6.5, 3.0, .05)], .015, '#c8c4b4', 'paint')
            for x in (-5, 5.2): pipe(s, [(x, 3.0, .05), (x, .34, .05)], .012, '#c8c4b4', 'paint')
    # the mural's frame on the west wall; the picture itself is painted in the scene
    with wallat(s, 'w', .5):
        s.m('matte', '#3a8ac0'); flat(s, -3, .5, 3, 2.9, .01)
        s.m('wood', '#6a5038'); s.box(-3.05, .45, 0, 3.05, .5, .03); s.box(-3.05, 2.9, 0, 3.05, 2.95, .03); s.box(-3.05, .45, 0, -3, 2.95, .03); s.box(3, .45, 0, 3.05, 2.95, .03)
    A(s, 'mural', -2.98, .5, ry=E)
    # the panel's refectory table
    tz = -3.2
    with s.at(0, 0, tz):
        s.m(*OAK); rc(s, 0, .7, 0, 3.0, .06, .8, .012)
        for k in (-1.0, 1.0):
            s.cbox(k, 0, 0, .08, .7, .12); s.cbox(k, 0, 0, .1, .08, .7); s.cbox(k, .62, 0, .08, .08, .7)
        s.cbox(0, .22, 0, 2.0, .12, .05); s.solid(-1.5, -.4, 1.5, .4, .76)
        for i, x in enumerate((-1.0, 0, 1.0)):
            paper(s, x, .76, -.1, .21, .3, .05 * i, lines=14); paper(s, x + .24, .76, -.08, .21, .3, -.1, lines=10)
            s.m('plastic', '#1a2a6a'); s.rod((x - .16, .765, -.2), (x - .15, .765, -.05), .005, 5)
            s.m('clear'); s.lathe([(.03, 0), (.038, .12)], 12, x - .3, .76, .15); s.m('gloss', '#a8c0c8'); s.cyl(x - .3, .76, .15, .031, .07, 12)
            with s.at(x, 0, -.75): carver(s, '#2a3a4a')
            A(s, ['p3', 'p1', 'p2'][i], x, -.72, ry=S_)
        s.m('clear'); s.lathe([(.06, 0), (.07, .15), (.05, .24)], 14, 1.4, .76, .1); s.m('gloss', '#a8c0c8'); s.cyl(1.4, .76, .1, .062, .14, 14)
        s.m('formica', '#2a4a8a'); s.cbox(1.25, .76, -.25, .25, .05, .32)
    with s.at(0, 0, 2.4, ry=PI): carver(s)
    A(s, 'chair', 0, 2.38, ry=N)
    # behind the candidate
    with wallat(s, 's', .9):
        notice(s, -1.0, 2.5, 'NO|SMOKING', '#f0f0f0', '#c01818', .3, .22)
        s.m('matte', '#2a5aa0'); disc(s, -.85, 1.7, .012, .14, 20); s.m('matte', '#f0f0f0'); letters(s, 'FIRE', -.85, 1.72, .05, .014); letters(s, 'DOOR', -.85, 1.64, .05, .014)
        switch(s, -.7, 1.2)
        mirror(s, -2.0, 1.6, .5, .7, ('wood', '#2a2420'))
        with s.at(-2.0, 0, .25):
            table(s, .7, .4, .75, ('wood', '#5a3a24'), ('wood', '#5a3a24'))
            with s.at(0, .75, 0): phone(s, '#c8c0a8')
    with wallat(s, 'n', 0):
        notice(s, -.85, 1.7, 'STAFF|ONLY'); notice(s, .75, 2.5, 'EXIT', '#208040', '#f0f0f0', .4, .16)
        with s.at(-1.9, 0, 0):
            s.m('paint', '#c8c0a8'); s.box(-.4, 0, 0, .4, 2.2, .5, skip='b'); s.m('matte', '#222222'); flat(s, -.2, 1.7, .2, 1.75, .502)
        s.solid(-2.3, 0, -1.5, .5, 2.2)
    # east wall: a noticeboard, radiators, stacked chairs
    with wallat(s, 'e', -1.0):
        s.m('wood', '#8a6a48'); s.box(-.9, 1.1, 0, .9, 2.1, .03, skip='b'); s.m('matte', '#a88a60'); flat(s, -.86, 1.14, .86, 2.06, .032)
        with s.at(0, 0, .034):
            for i in range(7): poster(s, -.65 + (i % 4) * .42, 1.82 - (i // 4) * .42, .22, .3, 'notice', i, s.rng.uniform(-.08, .08), ('#f0f0e8', BRIGHT[i], '#555555'))
            art(s, 'health', .62, 1.4, .4)
        sign(s, 'LEISURE SERVICES', 0, 2.35, .02, 0, 1.8, .3, '#1e5a6a', '#f0f0e8')
    for z in (2.5, -4.5):
        with wallat(s, 'e', z, .12): radiator(s, 1.4, .6)
    for i in range(5):
        with s.at(2.5, i * .07, 5.2 + i * .03, ry=W_): stackchair(s, '#2a5a8a')
    s.solid(2.2, 4.9, 2.8, 5.6, 1.2)
    with s.at(2.6, 0, -6.0): plant(s, 1.5, '#4a6a3a', '#6a6a6a')
    with wallat(s, 'w', -4.6): framed(s, 'castle', 0, 1.7, .8, fc='#2a2a2a'); clock(s, 1.2, 2.4, .18)
    with wallat(s, 'e', 4.0):
        s.m('gloss', '#b01818'); s.lathe([(0, .3), (.08, .3), (.08, .8), (.03, .88), (0, .88)], 12, 0, 0, .12); notice(s, 0, 1.4, 'FIRE', '#b01818')
    for z in (-4.5, -1.5, 1.5, 4.5): striplight(s, 0, z, H, PI / 2, 1.1, 8, '#c0c8b8', '#e8f0e0', 1.5)
    s.light(0, 2.4, 0, '#e0e8e0', .8, 9, 'fill', ch=0)
    A(s, 'start', .9, 5.6, ry=N); A(s, 'door', .9, 6.0, ry=S_); A(s, 'mid', -.6, 0, ry=E); A(s, 'mid2', .6, 0, ry=W_)
    grime(s, .35, seed=6)
    return planned(s)
