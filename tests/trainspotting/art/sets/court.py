"""A modern sheriff court: pale timber panelling, tall black chairs, a railed dock."""
from _south import *

ASH = ('oak', '#c8a070')
ASH2 = ('oak', '#b08858')


def panelling(s, L, h=2.7, w=.9):
    with fine(s, 0):
        n = max(1, round(L / w)); pw = L / n; r = random.Random(int(L * 10))
        for i in range(n):
            s.m(*ASH); s.tint = s.tint * r.uniform(.9, 1.08); s.box(-L / 2 + i * pw + .004, 0, 0, -L / 2 + (i + 1) * pw - .004, h, .03, skip='bd')
        s.m(*ASH2); s.box(-L / 2, h, 0, L / 2, h + .06, .06, skip='b'); s.m('matte', '#2a2420'); s.box(-L / 2, 0, 0, L / 2, .1, .04, skip='bd')


def highchair(s, h=1.3, w=.56):
    with fine(s):
        s.m('leather', '#1c2426'); R(s, 0, .38, 0, w, .1, .52, .03, 2)
        with s.at(0, .42, -.25, rx=-.1): s.extrude([(-w / 2, 0), (w / 2, 0), (w * .36, h - .42), (-w * .36, h - .42)], -.05, .05)
        s.m('metal', '#222222'); s.cyl(0, 0, 0, .03, .4, 8); s.cyl(0, 0, 0, .25, .03, 10)


def bench_row(s, L, n, y=0, desk=True):
    """A row of seats facing +Z behind a timber front."""
    with fine(s):
        if desk:
            s.m(*ASH); s.box(-L / 2, 0, .45, L / 2, .95, .52, skip='d'); s.m(*ASH2); s.box(-L / 2, .95, .3, L / 2, 1.0, .58)
            for sx in (-1, 1): s.m(*ASH); s.box(sx * L / 2 - .03, 0, -.4, sx * L / 2 + .03, .95, .5, skip='d')
        for i in range(n):
            with s.at(-L / 2 + (i + .5) * L / n, 0, 0):
                s.m('leather', '#1e2a2c'); R(s, 0, .4, 0, .48, .08, .46, .02)
                with s.at(0, .45, -.24, rx=-.12): s.extrude([(-.24, 0), (.24, 0), (.19, .6), (-.19, .6)], -.04, .04)
                s.m('metal', '#222222'); B(s, 0, 0, 0, .06, .4, .3)
    s.solid(-L / 2, -.4, L / 2, .55, 1.0)


def crest(s, x, y):
    """A stylised coat of arms."""
    with fine(s):
        s.m('gold', '#c8a040')
        with s.at(x, y, .03):
            disc(s, 0, 0, 0, .62, 32); s.m('paint', '#1c2a5a'); disc(s, 0, 0, .005, .55, 32)
            s.m('gold', '#d8b048'); s.extrude([(-.25, .25), (.25, .25), (.25, -.05), (0, -.32), (-.25, -.05)], 0, .04)
            s.m('paint', '#a01818'); s.extrude([(-.18, .18), (.18, .18), (.18, -.03), (0, -.23), (-.18, -.03)], .04, .05)
            s.m('gold', '#d8b048'); s.extrude([(-.12, .12), (.12, .12), (.12, -.01), (0, -.15), (-.12, -.01)], .05, .06)
            s.extrude([(-.22, .3), (.22, .3), (.26, .48), (.12, .4), (0, .52), (-.12, .4), (-.26, .48)], 0, .04)
            for sg in (-1, 1): s.extrude([(sg * .3, -.25), (sg * .42, -.2), (sg * .46, .15), (sg * .36, .3), (sg * .32, .1)], 0, .03)


def build():
    Wd, D, H = 12, 17, 5.2
    ops = [W('w', z, 2.2, 1.2, 3.3) for z in (-5, -1, 3)] + [W('e', z, 2.2, 1.2, 3.3) for z in (-5, -1, 3)]
    s, rm = box_room('court', Wd, D, H, ('plaster', '#8a8478'), ('carpet', tone('carpet', '#4a4a50', .8)), ops, 'street', .15, 71, ('ceilingtile', (.8, .78, .74)), 1.4, 14, dict(cols=3, rows=1, frame='#4a4038'), skirt=None)
    for k, L in (('n', Wd), ('s', Wd), ('e', D), ('w', D)):
        with rm.on(k, 0): panelling(s, L, 3.0 if k == 'n' else 2.6)
    # coffered ceiling
    with fine(s, 0):
        s.m('plaster', '#a8a294')
        for z in np.arange(-7, 8, 3.5): s.box(-6, H - .4, z - .2, 6, H, z + .2, skip='tlr')
        for x in (-3, 3): s.box(x - .2, H - .4, -8.5, x + .2, H, 8.5, skip='tfb')
    for x in (-4.5, -1.5, 1.5, 4.5):
        for i, z in enumerate((-5.25, -1.75, 1.75, 5.25)): panel_light(s, x, z, H, 1.2, .6, .9, 10, '#fff0dc', light=(abs(x) < 2 and i in (0, 2)))

    # the bench
    dais(s, -4, -8.5, 4, -6.0, .9, ASH2)
    with s.at(0, .9, -6.2), fine(s):
        s.m(*ASH); s.box(-3.2, 0, -.3, 3.2, .78, .2); s.m(*ASH2); s.box(-3.3, .78, -.5, 3.3, .84, .3)
        s.m(*ASH2)
        for i in range(8): s.box(-3.1 + i * .8, .15, .2, -2.5 + i * .8, .66, .22, skip='b')
        books_(s, -1.0, .84, -.1, 2, 1); papers(s, .1, .84, -.15, 4, .05, 2); s.m('leather', '#5a1a1a'); F(s, -.4, -.4, .4, .1, .841)
        s.m('metal', '#222222'); s.tube([(.6, .84, 0), (.6, 1.1, -.05), (.5, 1.2, -.2)], .008, 5)
        s.m('clear'); s.lathe([(0, 0), (.06, 0), (.07, .15), (.03, .25)], 10, 1.4, .84, -.1)
    with s.at(0, .9, -7.1): highchair(s, 1.75, .7)
    for x in (-1.6, 1.6):
        with s.at(x, .9, -7.3): highchair(s, 1.35)
    with rm.on('n', 0):
        s.m(*ASH2); s.box(-1.4, .9, .03, 1.4, 4.6, .12, skip='b')
        with s.at(0, 0, .12): crest(s, 0, 3.6)
    with rm.on('n', 4.9): fake_door(s, 0, .9, 2.1, '#a07a50', 'oak', '#8a6a48', panels=False)
    # steps up to the bench
    for i in range(4): s.m(*ASH2); s.box(-4.8, 0, -8.5 + i * .0, -4, .9 - i * .2, -7.6 + i * .3, skip='d')
    s.solid(-4.8, -8.5, 4, -6.0, 1.9)
    # clerk's desk
    dais(s, -2, -6, 2, -4.6, .3, ASH2)
    with s.at(0, .3, -4.9), fine(s):
        s.m(*ASH); s.box(-1.8, 0, -.1, 1.8, .78, .25); s.m(*ASH2); s.box(-1.85, .78, -.35, 1.85, .82, .3)
        for i in range(5): books_(s, -1.5 + i * .3 if i < 3 else -.5 + (i - 3) * .4, .82, 0, 2, i)
        papers(s, 0, .82, -.1, 5, .1, 7)
    with s.at(1.2, .3, -5.55): highchair(s, 1.1)
    s.solid(-2, -6, 2, -4.6, 1.1)
    # witness box
    with s.at(3.6, 0, -4.4, ry=-.6), fine(s):
        s.m(*ASH); s.box(-.7, 0, -.6, .7, .25, .6, skip='d'); s.box(-.7, .25, .52, .7, 1.3, .6); s.box(-.7, .25, -.6, -.62, 1.3, .6); s.box(.62, .25, -.6, .7, 1.3, .6)
        s.m(*ASH2); s.box(-.75, 1.3, .45, .75, 1.35, .65); s.solid(-.7, -.6, .7, .6, 1.3)
    # jury box on the west
    for j in range(2):
        with s.at(-5.4 + j * 1.0, .3 - j * .3, -3.2, ry=E):
            if j == 0: s.m(*ASH2); s.box(-2, -.3, -.5, 2, 0, .5, skip='d')
            bench_row(s, 4, 5)
    # agents' table
    with s.at(0, 0, -2.7), fine(s):
        table_(s, 5, .9, .76, ASH, ASH2)
        for x in (-1.6, 1.5): papers(s, x, .76, 0, 6, .2, int(x * 10) & 99); books_(s, x + .5, .76, -.1, 3, int(x * 7) & 99)
        s.m('matte', '#e8a0a0'); B(s, -1.0, .76, .1, .2, .06, .3)
    for i, x in enumerate((-1.6, -.6, 1.5)):
        with s.at(x, 0, -1.95, ry=PI): highchair(s, 1.05, .5)
    # the dock
    with s.at(0, 0, .3), fine(s):
        s.m(*ASH); s.box(-1.7, 0, -.7, 1.7, .95, -.62, skip='d')
        for sx in (-1, 1): s.box(sx * 1.7 - .04, 0, -.7, sx * 1.7 + .04, .95, .8, skip='d')
        s.box(-1.7, 0, .76, -.6, .95, .84, skip='d'); s.box(.6, 0, .76, 1.7, .95, .84, skip='d')
        s.m(*ASH2); s.rod((-1.75, 1.15, -.66), (1.75, 1.15, -.66), .035, 10)
        for sx in (-1, 1): s.rod((sx * 1.7, 1.15, -.66), (sx * 1.7, 1.15, .8), .035, 10)
        s.m('metal', '#3a3a3a')
        for x in (-1.6, -.55, .55, 1.6): s.box(x - .015, .95, -.675, x + .015, 1.13, -.645)
        for sx in (-1, 1):
            for z in (0, .75): s.box(sx * 1.7 - .015, .95, z - .015, sx * 1.7 + .015, 1.13, z + .015)
        for x in (-.6, .6, -1.3, 1.3):
            with s.at(x, 0, .4, ry=PI):
                s.m('leather', '#1e2a2c'); R(s, 0, .4, 0, .46, .07, .44, .02); R(s, 0, .5, -.22, .44, .45, .06, .02); s.m('metal', '#222222'); B(s, 0, 0, 0, .05, .4, .05)
        s.solid(-1.75, -.72, 1.75, -.6, 1.15); s.solid(-1.75, -.7, -1.65, .85, 1.15); s.solid(1.65, -.7, 1.75, .85, 1.15)
    # door down to the cells
    with rm.on('e', .9): fake_door(s, 0, 1.0, 2.1, '#6a5a48', 'oak', '#8a6a48', panels=False); board(s, 'CELLS', 0, 2.35, .6, .18, '#2a2a2a', '#e8e0d0', .03)
    # public gallery, rising to the back
    for j in range(3):
        z = 3.6 + j * 1.4; y = j * .25
        if y: s.m('carpet', tone('carpet', '#4a4a50', .8)); s.box(-6, 0, z - .7, 6, y, 8.5 if j == 2 else z + .7, skip='d'); s.floor(-6, z - .7, 6, 8.5 if j == 2 else z + .7, y)
        for sx in (-1, 1):
            with s.at(sx * 3.2, y, z, ry=PI): bench_row(s, 4.4, 6, desk=True)
    with rm.on('s', 0, y=.5):
        for x in (-.5, .5): fake_door(s, x, .95, 2.2, '#a07a50', 'oak', '#8a6a48', glass=False, panels=False)
        board(s, 'EXIT', 0, 2.6, .6, .22, '#1a7a3a', '#ffffff', .03, lit=True)
    for i, x in enumerate((-3.5, 3.5)):
        with rm.on('s', x): frame_pic(s, 0, 3.5, 1.1, None, ('castle', 'glen')[i] if i else 'harbour', '#3a2a20', mount='#e8e4d8')
    with rm.on('e', 5.5): clock(s, 0, 3.6, .3)
    with rm.on('w', 6.5): frame_pic(s, 0, 3.5, 1.1, None, 'stag', '#3a2a20', mount='#e8e4d8')
    s.light(0, 3.6, -5.5, '#fff0dc', 1.4, 9); s.light(0, 3.4, .5, '#fff0dc', 1.2, 8)
    for z in (-5, -1, 3): s.effect('shaft', -5.9, 4, z, d=[1, -.6, .3], len=7, w=1.1, i=.07, sun=1)
    s.effect('motes', 0, .5, -2, r=4)

    anc(s, 'judge', 0, -7.05, S_, .9); anc(s, 'clerk', 1.2, -5.5, S_, .3); anc(s, 'dock1', -.6, .05, N); anc(s, 'dock2', .6, .05, N)
    anc(s, 'dockseat1', -.6, .68, N); anc(s, 'dockseat2', .6, .68, N); anc(s, 'officer', 2.3, .5, W_); anc(s, 'officer2', -1.3, .68, N)
    anc(s, 'agent', -1.6, -1.95, N); anc(s, 'agent2', 1.5, -1.95, N); anc(s, 'agentstand', -1.1, -1.6, N); anc(s, 'cells', 5.3, .9, E)
    anc(s, 'start', 0, 2.0, N); anc(s, 'door', 0, 7.9, S_, .5); anc(s, 'mid', -.6, 2.2, E); anc(s, 'mid2', .6, 2.2, W_)
    k = 0
    for j in range(3):
        for sx in (-1, 1):
            for i in range(6):
                x = sx * 3.2 - 2.2 + (i + .5) * 4.4 / 6
                anc(s, f'g{k}', x, 3.6 + j * 1.4, N, j * .25); k += 1
    ringa(s, 's', 6, 3.8, 1.6, .7)
    return done(s, ('cells', 'officer'))
