"""A 1970s sheriff court: book-matched veneer, five tall black chairs behind the bench, a long well table and a railed dock."""
from _south_art import *

VEN = ('s_veneer', None)
ASH = ('s_ash', None)
ASH2 = ('s_ash', .8)
HIDE = ('s_hide', '#1a2426')
STEEL = ('metal', '#3a3c3e')
CARP = ('carpet', tone('carpet', '#3c3c40', .7))


def panelling(s, L, h=2.7, y0=0):
    with fine(s, 0):
        panels(s, -L / 2, L / 2, y0, h, VEN, .8, .03, .008, sub=.9)
        s.m(*ASH2); moulding(s, -L / 2, L / 2, h, [(0, -.01), (.045, -.01), (.05, 0), (.05, .04), (.04, .05), (0, .05)], caps=False)
        s.m('matte', '#1e1a16'); s.box(-L / 2, y0, 0, L / 2, y0 + .1, .036, skip='bd')


def highchair(s, h=1.5, w=.6, arms=True, n=8):
    """A tall tapering leather chair on a swivel base."""
    with fine(s):
        s.m(*HIDE); seatpad(s, 0, .39, .02, w, .52, .1, r=.04, puff=.015, n=n)
        bh = h - .42
        with s.at(0, .42 + bh / 2, -.27, rx=-.1):
            pad(s, 0, 0, 0, w, bh, .1, .045, .025, .62, n + 6 if n > 6 else n)
            if n > 6: piping(s, w - .04, bh - .04, .04, .006, .046, .62)
        if arms:
            for sg in (-1, 1):
                s.m(*HIDE); R(s, sg * (w / 2 + .03), .62, -.02, .07, .05, .42, .02, 2)
                s.m(*STEEL); s.tube([(sg * (w / 2 + .03), .63, .12), (sg * (w / 2 + .03), .45, .1), (sg * (w / 2 - .05), .4, .05)], .014, 6)
        s.m(*STEEL); s.cyl(0, .08, 0, .03, .32, 8); B(s, 0, .36, 0, .3, .04, .3)
        for i in range(5):
            a = i * 1.2566; s.beam((0, .1, 0), (.3 * math.cos(a), .05, .3 * math.sin(a)), .04, .03); s.ball(.3 * math.cos(a), .025, .3 * math.sin(a), .025, 6)


def tipseat(s, w=.5, h=.62):
    """A fixed gallery seat: cushion and a tapered back on the timber behind."""
    with fine(s):
        s.m(*HIDE); seatpad(s, 0, .4, .02, w, .44, .07, r=.03, puff=.01, n=4)
        with s.at(0, .5 + h / 2, -.25, rx=-.1): pad(s, 0, 0, 0, w, h, .07, .03, .012, .72, 5)
        s.m(*STEEL); B(s, 0, 0, 0, .06, .4, .25, skip='dt', bev=-1)


def screen(s, L, h=.95, th=.06, mat=ASH, ledge=.22, y0=0):
    """A timber front along X, centred, with a capping ledge."""
    with fine(s):
        panels(s, -L / 2, L / 2, y0, h - .04, VEN, .8, .012, .006, th / 2, sub=0)
        M(s, mat); s.box(-L / 2, y0, -th / 2, L / 2, h - .04, th / 2, skip='d')
        top_(s, -L / 2 - .02, -ledge + th, L / 2 + .02, th / 2 + .04, h, ASH2, .04)


def bench_row(s, L, n, front=True, back=True):
    """A row of seats facing +Z between timber screens."""
    with fine(s):
        if front:
            with s.at(0, 0, .55): screen(s, L, .9)
        if back:
            s.m(*ASH); s.box(-L / 2, 0, -.36, L / 2, 1.0, -.31, skip='d'); top_(s, -L / 2, -.38, L / 2, -.29, 1.03, ASH2, .03)
        for sx in (-1, 1):
            s.m(*ASH)
            with s.at(sx * L / 2, 0, 0): slabx(s, roundpoly([(-.38, 0), (.62, 0), (.62, 1.0), (.3, 1.0), (-.1, .75), (-.38, 1.05)], [0, 0, .02, .05, .1, .03], 2), -.03, .03, .008, 1)
        for i in range(n):
            with s.at(-L / 2 + (i + .5) * L / n, 0, 0): tipseat(s)
    s.solid(-L / 2, -.4, L / 2, .6, 1.0)


def folder(s, x, y, z, ry=0):
    with s.at(x, y, z, ry=ry): s.m('matte', '#b89a60'); B(s, 0, 0, 0, .24, .03, .33, bev=-1); flat2(s, 'folder', 0, .031, 0, .24, .33)


def build():
    Wd, D, H = 11, 17, 5.0
    s, rm = box_room('court', Wd, D, H, ('plaster', '#6e6a62'), ('parquet', tone('parquet', '#8a6a48', .8)), [], None, .2, 71, ('plaster', '#5e5a54'), 0, 14, skirt=None)
    for k, L, h in (('n', Wd, 3.0), ('s', Wd, 2.6), ('e', D, 2.6), ('w', D, 2.6)):
        with rm.on(k, 0): panelling(s, L, h)
    # a lowered ceiling round the well, with a trough for hidden light
    C2 = H - .8
    with fine(s, 0):
        s.m('plaster', '#625e58')
        for sx in (-1, 1): s.box(sx * 3.2, C2, -8.5, sx * 5.5, H, 8.5, skip='t')
        s.box(-3.2, C2, 2.2, 3.2, H, 8.5, skip='tlr'); s.box(-3.2, C2 + .2, -8.5, 3.2, H, -6.6, skip='tlr')
        s.m('plaster', '#6a665e')
        for sx in (-1, 1): s.box(sx * 3.1, C2, -6.6, sx * 3.2, C2 + .15, 2.2)
        s.box(-3.1, C2, 2.1, 3.1, C2 + .15, 2.2, skip='lr')
        for x in (-1.6, 0, 1.6):
            for z in (-5.2, -2.6, -.2):
                s.m('metal', '#555555'); s.cyl(x, H - .012, z, .13, .012, 14); s.m('glow', '#6a5a44' if x == 0 else '#2a2620'); s.cyl(x, H - .016, z, .09, .005, 12)

    # the bench
    dais(s, -3.6, -8.5, 3.6, -6.0, .75, ASH2)
    M(s, CARP); F(s, -3.6, -8.5, 3.6, -6.0, .752, sub=.8)
    with s.at(0, .75, -6.15), fine(s):
        s.m(*ASH); s.box(-3.5, 0, -.1, 3.5, .74, .12, skip='d')
        panels(s, -3.5, 3.5, 0, .74, VEN, .875, .012, .006, .12, sub=0)
        top_(s, -3.6, -.62, 3.6, .2, .79, ASH2, .05)
        for sx in (-1, 1): s.m(*ASH); s.box(sx * 3.5 - .05, 0, -1.2, sx * 3.5 + .05, .74, .1, skip='d'); top_(s, sx * 3.5 - .08, -1.2, sx * 3.5 + .08, .2, .79, ASH2, .05)
        s.m('s_hide', '#4a1a18'); B(s, 0, .79, -.3, .8, .006, .45, bev=-1)
        sheets_(s, .05, .796, -.3, 3, .04, 2, PI); tomes(s, -.85, .79, -.25, 3, 1, .2); tome(s, .8, .79, -.3, c='#1e2a48', ry=-.2)
        gooseneck(s, .62, .79, -.05, PI + .3); carafe(s, 1.5, .79, -.25)
        s.m('gold', '#a88a48'); s.cyl(-1.5, .79, -.2, .07, .02, 12); s.rod((-1.5, .8, -.2), (-1.5, 1.1, -.2), .01, 6)  # a reading lamp
        with s.at(-1.5, 1.1, -.2, rz=H90): s.m('gloss', '#1e4a2e'); s.lathe([(.07, -.15), (.07, .15)], 10, a0=-H90, a1=H90); s.lathe([(.065, .15), (.065, -.15)], 10, a0=-H90, a1=H90)
    with s.at(0, .75, -7.1): highchair(s, 1.62, .68)
    for x in (-1.25, 1.25, -2.4, 2.4):
        with s.at(x, .75, -7.45): highchair(s, 1.38, .58)
    with rm.on('n', 0): framed(s, 'crest', 0, 3.65, .56, None, ('gold', '#8a7038'), .03, .03)
    for sx in (-1, 1):  # heavy curtains flanking the bench
        with rm.on('n', sx * 4.55), fine(s):
            s.m('velvet', '#5e5440'); hang(s, -.95, .95, C2, 0, .16, 9, .07, rows=6)
            s.m(*ASH2); s.box(-.95, C2 - .25, 0, .95, C2, .3, skip='bt')
    for i in range(3): s.m(*ASH2); s.box(-4.4, 0, -8.3, -3.6, .56 - i * .19, -7.3 + i * .3, skip='d')
    s.solid(-4.4, -8.5, 3.6, -5.95, 1.9)

    # clerk's desk, below the bench
    dais(s, -1.7, -6, 1.7, -4.75, .2, ASH2)
    with s.at(0, .2, -4.95), fine(s):
        s.m(*ASH); s.box(-1.6, 0, -.05, 1.6, .74, .1, skip='d'); panels(s, -1.6, 1.6, 0, .74, VEN, .8, .012, .006, .1, sub=0)
        for sx in (-1, 1): s.m(*ASH); s.box(sx * 1.6 - .03, 0, -.6, sx * 1.6 + .03, .74, 0, skip='d')
        top_(s, -1.65, -.5, 1.65, .16, .78, ASH2, .04)
        tomes(s, -.9, .78, -.15, 4, 5); tomes(s, -1.25, .78, -.2, 2, 6, .5); sheets_(s, 1.0, .78, -.2, 4, .1, 7, PI)
        folder(s, -.3, .78, -.2, PI + .3); gooseneck(s, .5, .78, 0, PI)
    with s.at(1.05, .2, -5.62): highchair(s, 1.15, .54, n=6)
    s.solid(-1.7, -6, 1.7, -4.75, 1.0)

    # witness box to the east
    with s.at(3.9, 0, -4.6, ry=-.7), fine(s):
        s.m(*ASH2); s.box(-.7, 0, -.6, .7, .25, .6, skip='d')
        with s.at(0, 0, .57): screen(s, 1.4, 1.3, y0=.25)
        for sx in (-1, 1): s.m(*ASH); s.box(sx * .7 - .03, .25, -.6, sx * .7 + .03, 1.26, .57, skip='d'); top_(s, sx * .7 - .06, -.6, sx * .7 + .06, .6, 1.3, ASH2, .04)
        tome(s, .2, 1.3, .5, .11, .16, .04, '#141414', .3); s.solid(-.7, -.6, .7, .65, 1.3)
    # jury box on the west
    for j in range(2):
        with s.at(-4.95 + j * 1.05, .3 - j * .3, -3.3, ry=E):
            if j == 0: s.m(*ASH2); s.box(-2, -.3, -.5, 2, 0, .6, skip='d')
            bench_row(s, 4, 5, True, j == 0)

    # the well table runs toward the bench
    with s.at(0, 0, -2.95), fine(s):
        top_(s, -.6, -1.45, .6, 1.45, .76, ASH2, .045); s.m('formica', '#8e8a80'); B(s, 0, .76, 0, 1.08, .004, 2.78, bev=-1)
        s.m(*ASH2)
        for z in (-1.1, 1.1): s.box(-.4, 0, z - .04, .4, .72, z + .04, skip='d')
        s.box(-.03, .3, -1.1, .03, .72, 1.1)
        y = .764
        for i, (x, z, ry) in enumerate(((-.35, -.7, E), (.35, -.6, W_), (-.35, .4, E), (.35, .5, W_))):
            sheets_(s, x, y, z, 4, .08, 10 + i, ry); tomes(s, x * .6, y, z + .45, 2 + i % 2, 20 + i, ry)
        folder(s, .05, y, -.1, .4)
        with s.at(-.05, y, 1.15, ry=1.2):  # a brief tied with tape
            s.m('matte', '#d8d0bc'); B(s, 0, 0, 0, .2, .05, .3, bev=-1); s.m('matte', '#c87a80'); B(s, 0, 0, 0, .204, .053, .012, bev=-1)
        carafe(s, 0, y, -1.2, 1)
        s.m('matte', '#1a1a1a'); s.rod((.3, y + .01, -.3), (.42, y + .01, -.25), .005, 5)
    s.solid(-.6, -4.4, .6, -1.5, .76)
    for i, (x, z) in enumerate(((-1.0, -3.65), (1.0, -3.55), (-1.0, -2.5), (1.05, -2.4))):
        with s.at(x, 0, z, ry=(E if x < 0 else W_) + (0, 0, .25, -.3)[i]): highchair(s, 1.1, .52, n=6)

    # the dock: a flat rail carried on raked steel brackets
    def rail(L, xs):
        s.m(*ASH); s.box(-L / 2, 0, -.04, L / 2, .92, .04, skip='d'); panels(s, -L / 2, L / 2, 0, .92, VEN, .8, .012, .006, .04, sub=0)
        top_(s, -L / 2 - .04, -.06, L / 2 + .04, .07, .95, ASH2, .03); top_(s, -L / 2 - .07, -.08, L / 2 + .07, .08, 1.18, ASH2, .06, .015)
        s.m(*STEEL)
        for x in xs: s.beam((x, .95, .04), (x, 1.13, -.03), .07, .016); s.box(x - .03, .95, -.03, x + .03, .958, .05, bev=-1)
    with s.at(0, 0, .3), fine(s):
        with s.at(0, 0, -.66, ry=PI): rail(3.4, (-1.6, -.85, 0, .85, 1.6))
        for sx in (-1, 1):
            with s.at(sx * 1.7, 0, .07, ry=sx * H90): rail(1.5, (-.6, 0, .6))
            s.m(*ASH); s.box(sx * .6, 0, .76, sx * 1.7, .92, .84, skip='d'); top_(s, min(sx * .58, sx * 1.74), .74, max(sx * .58, sx * 1.74), .86, .95, ASH2, .03)
        for x in (-.6, .6, -1.25, 1.25):
            with s.at(x, 0, .4, ry=PI):
                s.m(*HIDE); seatpad(s, 0, .4, .02, .46, .42, .07, n=4)
                with s.at(0, .75, -.24, rx=-.1): pad(s, 0, 0, 0, .44, .5, .06, .03, .01, .8, 4)
                s.m(*STEEL); B(s, 0, 0, 0, .06, .4, .2, skip='dt', bev=-1)
        s.solid(-1.75, -.72, 1.75, -.6, 1.15); s.solid(-1.75, -.7, -1.65, .85, 1.15); s.solid(1.65, -.7, 1.75, .85, 1.15)
    # door down to the cells
    with rm.on('e', 1.3, .03): flush_door(s, 0, .95, 2.05, ASH, ASH2, vision=True); pic2(s, 'cells', 0, 2.3, .4)
    with rm.on('w', 1.4, .03): pic2(s, 'silence', 0, 1.7, .45)
    with rm.on('w', -.2, .03):
        with fine(s):
            s.m(*ASH2); s.box(-.6, 0, 0, .6, 1.9, .02, skip='b')
            for sx in (-1, 1): s.box(sx * .6 - .02, 0, 0, sx * .6 + .02, 1.9, .32, skip='b')
            for j in range(5):
                y = .1 + j * .36; s.m(*ASH2); s.box(-.6, y - .025, 0, .6, y, .32, skip='b'); shelfrow(s, 'lawbooks', -.57, .57 - (j % 2) * .3, y, .26, .28, seed=j)
            s.m(*ASH2); s.box(-.62, 1.9, 0, .62, 1.93, .34, skip='b')
        s.solid(-.6, 0, .6, .32, 1.9)

    # public gallery, rising to the back
    M(s, CARP); F(s, -5.5, 3.0, 5.5, 4.35, .004, sub=.8)
    for j in range(3):
        z = 3.7 + j * 1.3; y = j * .22
        if y:
            z1 = 8.5 if j == 2 else z + .65; M(s, CARP); s.box(-5.5, 0, z - .65, 5.5, y, z1, skip='d'); s.floor(-5.5, z - .65, 5.5, z1, y)
            with fine(s): s.m(*ASH2); s.box(-5.5, y - .03, z - .66, 5.5, y + .005, z - .6, bev=-1)
        for sx in (-1, 1):
            with s.at(sx * 3.05, y, z, ry=PI): bench_row(s, 4.2, 6, True, j == 2)
    with rm.on('s', 0, .03, y=.44):
        for x in (-.5, .5):
            with s.at(x, 0, 0, sc=(1 if x < 0 else -1, 1, 1)): flush_door(s, 0, .86, 2.0, ASH, ASH2, vision=True)
    with rm.on('s', 0): wallclock(s, 0, 3.3, .2)
    for i, x in enumerate((-3.8, -2.4, 2.4, 3.8)):
        with rm.on('s', x): framed(s, 'photo%d' % i, 0, 3.3, None, .85, ('s_ash', .9), .035)
    with rm.on('w', 5.6): framed(s, 'photo1', 0, 3.3, None, .85, ('s_ash', .9), .035)
    with rm.on('e', 5.2, .03, y=.22): flush_door(s, 0, .95, 2.1, ASH, ASH2)
    with rm.on('e', -.6, .03): pic2(s, 'roll', 0, 1.6, .3); pic2(s, 'nosmoke', .45, 1.6, .25)

    # light falls in pools on the bench, the well and the dock; the corners stay down
    keylight(s, .9, 3.3, -5.9, '#ffe6c8', 1.0, 5.5)
    keylight(s, .3, 3.6, -2.8, '#ffe6c8', 1.0, 5.5)
    keylight(s, -1.0, 3.1, -1.3, '#ffe8d0', 1.8, 5.5)
    keylight(s, -2.2, 3.3, 2.6, '#ffe6c8', 3.0, 7, 3.4)
    keylight(s, 2.2, 3.3, 2.6, '#ffe6c8', 1.6, 6.5, live=False)
    for x, z in ((0, -3), (-2.5, 5), (2.5, 5), (-3.5, -1), (3.5, -1)): fill_light(s, x, 3.2, z, 1.4 if z > 4 else .6, 9, 0)
    fill_light(s, 0, 3.4, -7.2, .5, 5, 0)
    s.effect('motes', 0, .5, -2, r=3)
    dim(s, lambda v, n: 1 - .35 * sstep(3.0, 5.0, v[:, 1]))

    anc(s, 'judge', 0, -7.05, S_, .75); anc(s, 'clerk', 1.05, -5.57, S_, .2); anc(s, 'dock1', -.36, -.05, N); anc(s, 'dock2', .36, -.05, N)
    anc(s, 'dockseat1', -.6, .68, N); anc(s, 'dockseat2', .6, .68, N); anc(s, 'officer', 2.3, .5, W_); anc(s, 'officer2', 0, .75, N)
    anc(s, 'agent', -1.0, -3.65, E); anc(s, 'agent2', 1.0, -3.55, W_); anc(s, 'agentstand', -1.2, -3.1, 2.7); anc(s, 'cells', 4.9, 1.3, E)
    anc(s, 'start', 0, 2.0, N); anc(s, 'door', 0, 7.9, S_, .44); anc(s, 'mid', -.6, 2.2, E); anc(s, 'mid2', .6, 2.2, W_)
    k = 0
    for j in range(3):
        for sx in (-1, 1):
            for i in range(6):
                anc(s, f'g{k}', sx * 3.05 - 2.1 + (i + .5) * .7, 3.7 + j * 1.3, N, j * .22); k += 1
    ringa(s, 's', 6, 3.6, 1.9, .6)
    return done(s, ('cells', 'officer'))
