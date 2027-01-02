"""Interiors of the late chapters."""
from lk import *
from shared import ANCHORS


def booth(s, x, z, d=1.5, c='#a81c1c', top=('late_formica', None)):
    """A booth against a wall at z + d/2 (the wall is toward +Z). Seats face along X."""
    with fine(s):
        bx(s, *top, x - .42, .72, z - d / 2, x + .42, .76, z + d / 2)
        bx(s, 'chrome', '#c0c0c0', x - .425, .725, z - d / 2 - .005, x + .425, .75, z + d / 2, skip='t')
        cy(s, 'chrome', '#b0b0b0', x, 0, z, .05, .72, 8); cy(s, 'chrome', '#b0b0b0', x, 0, z, .28, .03, 14)
        for sg in (-1, 1):
            bx(s, 'wood', '#4a2a1a', x + sg * .58, 0, z - d / 2, x + sg * 1.2, .32, z + d / 2, skip='d')
            s.m('late_tuft'); soft(s, x + sg * .82, .32, z, .52, .14, d, .05)
            with s.at(x + sg * 1.08, .4, z, rz=-sg * .1): soft(s, 0, 0, 0, .16, .72, d, .06)
            bx(s, 'wood', '#4a2a1a', x + sg * 1.16, 0, z - d / 2, x + sg * 1.24, 1.18, z + d / 2, skip='d')
            bx(s, 'chrome', '#c0c0c0', x + sg * 1.155, 1.18, z - d / 2, x + sg * 1.245, 1.2, z + d / 2)
        condiments(s, x, .76, z + d / 2 - .14)
    s.solid(x - 1.24, z - d / 2, x + 1.24, z + d / 2, 1.1)


def condiments(s, x, y, z):
    with cheap(s):
        cb(s, 'chrome', '#c8c8c8', x, y, z, .1, .13, .14); cb(s, 'matte', '#f4f4f0', x, y + .02, z, .104, .09, .1)
        for i, c in enumerate(('#b01810', '#d8a810')):
            s.m('plastic', c); s.lathe([(0, 0), (.03, 0), (.03, .14), (.01, .19), (0, .2)], 8, x + .12 + i * .07, y, z)
        cy(s, 'clear', None, x - .12, y, z, .035, .12, 8); cy(s, 'matte', '#f0f0f0', x - .12, y, z, .032, .08, 8); cy(s, 'chrome', '#c8c8c8', x - .12, y + .12, z, .036, .02, 8)


def diner():
    W, D, H = 16, 9, 3.2
    s = interior('diner', W, D, H, seed=12, view='la', neglect=.35, sun=[28, 20])
    R = s.R_; mint = ('plaster', '#6fc0a8')
    # south wall: x along side runs from +8 toward -8
    ops = {'s': [win(2.2 + i * 3.85, 3.4, 1.75, .95) for i in range(4)], 'e': [win(2.0, 2.6, 1.75, .95), dict(x=5.0, y=0, w=1.3, h=2.3, fit='none'), win(7.4, 2.2, 1.75, .95)],
           'w': [win(2.0, 2.8, 1.75, .95)], 'n': [dict(x=13.6, y=0, w=1.0, h=2.1, d=dict(c='#8a8a84', mat='metal', panels=False))]}
    R.shell({'n': mint, 's': ('late_walnut', None), 'e': mint, 'w': mint}, ('late_terrazzo', None), ('late_slats', '#8a6a48'), ops, cornice=False, skirt='#3a2a20')
    R.fit({'n': ops['n']})
    for k in 'sew':
        with R.side(k):
            for o in ops[k]:
                if o.get('y', 0) == 0:
                    glazing(s, o, frame='#a8a8a8', cols=1, f=.08)
                    with fine(s): bx(s, 'chrome', '#c0c0c0', o['x'] - .6, 1.0, -.1, o['x'] + .6, 1.05, -.04)
                    continue
                glazing(s, o, frame='#5a4030', cols=2, mat='wood', f=.07, light=1.6, rng=10)
                with fine(s):
                    drop = .55 + .25 * ((o['x'] * 7) % 1)
                    bx(s, 'late_bamboo', None, o['x'] - o['w'] / 2, o['y'] + o['h'] - drop, .02, o['x'] + o['w'] / 2, o['y'] + o['h'] + .05, .04)
                    s.m('late_bamboo'); s.rod((o['x'] - o['w'] / 2, o['y'] + o['h'] - drop, .04), (o['x'] + o['w'] / 2, o['y'] + o['h'] - drop, .04), .05, 8)
                    bx(s, 'wood', '#5a4030', o['x'] - o['w'] / 2 - .05, o['y'] - .04, -.1, o['x'] + o['w'] / 2 + .05, o['y'], .08)
    with R.side('s'):
        art(s, 'poster_pie', 4.12, 1.75, .36, frame='wood', fc='#3a2a1a', f=.02); art(s, 'stack', 7.97, 1.7, .38, frame='wood', fc='#3a2a1a', f=.02)
        art(s, 'open', 13.75, 2.0, .9, z=-.08)
    # ceiling beams
    with fine(s):
        for x in range(-6, 8, 3): bx(s, 'wood', '#4a3020', x - .08, H - .2, -D / 2, x + .08, H, D / 2, skip='t')
        bx(s, 'wood', '#4a3020', -8, H - .45, -2.6, 5, H, -1.5, skip='t')
    # counter
    x0, x1, zc = -6.5, 4.2, -2.0
    bx(s, 'late_walnut', '#6a4028', x0, .1, zc - .3, x1, .98, zc + .3, skip='dt')
    with fine(s):
        bx(s, 'rubber', '#1a1a1a', x0 + .05, 0, zc - .25, x1 - .05, .1, zc + .22, skip='d')
        s.m('wood', '#6a4026'); soft(s, (x0 + x1) / 2, .98, zc + .08, x1 - x0 + .1, .06, .82, .02)
        bx(s, 'chrome', '#c8c8c8', x0 - .055, .995, zc + .485, x1 + .055, 1.025, zc + .495)
        s.m('chrome', '#c0c0c0'); s.rod((x0, .22, zc + .45), (x1, .22, zc + .45), .025, 8)
        for x in np.arange(x0 + .5, x1, 1.5): s.rod((x, .22, zc + .3), (x, .22, zc + .45), .015, 5)
        for x in np.arange(x0 + .9, x1, .9): bx(s, 'wood', '#3a2414', x - .01, .15, zc + .3, x + .01, .95, zc + .31, bev=-1)
    s.solid(x0, zc - .3, x1, zc + .45, 1.05)
    stools = [.45 - .9 * i for i in range(-3, 8)]
    for i, x in enumerate(stools):
        with s.at(x, 0, -1.22): stool_(s, .75)
    # on the counter
    for x in (-5.4, -2.7, -1.5, 1.5, 3.0): condiments(s, x, 1.04, zc - .12)
    cup_(s, 2.25, 1.04, zc + .25); cup_(s, -3.15, 1.04, zc + .25); plate_(s, -3.5, 1.04, zc + .25); plate_(s, 2.6, 1.04, zc + .25)
    with fine(s):  # pie case
        bx(s, 'chrome', '#c0c0c0', -5.0, 1.04, zc - .25, -4.2, 1.08, zc + .2); bx(s, 'chrome', '#c0c0c0', -5.0, 1.5, zc - .25, -4.2, 1.53, zc + .2)
        bx(s, 'clear', None, -4.99, 1.08, zc - .24, -4.21, 1.5, zc + .19); bx(s, 'clear', None, -4.99, 1.28, zc - .24, -4.21, 1.29, zc + .19)
        for i, c in enumerate(('#c88a40', '#f0e8d0', '#5a2a18', '#a02a2a')): cy(s, 'matte', c, -4.8 + (i % 2) * .4, 1.08 + (i // 2) * .21, zc, .14, .07, 14)
    model(s, 'late_register', 3.7, 1.04, zc + .05, PI, .7)
    # back bar and kitchen line
    with s.at(-1.2, 0, -4.5): cabinet_(s, 10.5, .92, .62, ('metal', '#a8a8a8'), ('metal', '#b8b8b8'), knob=('chrome', '#cccccc'))
    s.solid(-6.5, -4.5, 4.1, -3.88, .92)
    with R.side('n'), fine(s):
        # tiled splash, pass-through and hood
        s.m('late_tile'); wallq(s, 1.5, 12.1, .92, 1.9, .01)
        bx(s, 'matte', '#2a2420', 6.0, 1.25, 0, 9.6, 1.95, .02, skip='b'); bx(s, 'metal', '#b0b0b0', 5.9, 1.2, 0, 9.7, 1.25, .35, skip='b')
        bx(s, 'glow', '#c06020', 6.2, 1.88, .05, 9.4, 1.92, .15)
        bx(s, 'metal', '#a0a0a0', 5.8, 2.0, 0, 9.8, 2.5, .8, skip='b'); bx(s, 'metal', '#909090', 6.8, 2.5, 0, 8.8, H, .5, skip='bt')
        for i in range(6): cb(s, 'matte', '#f4f0e0', 6.4 + i * .5, 1.75, .36, .09, .13, .005)
        bx(s, 'chrome', '#c0c0c0', 6, 1.88, .34, 9.6, 1.9, .37)
        for i in range(3): plate_(s, 6.6 + i * 1.1, 1.25, .18)
        # coffee station
        for i in range(2):
            X = 10.4 + i * .7; bx(s, 'metal', '#909090', X - .25, .92, .05, X + .25, 1.45, .3); bx(s, 'metal', '#909090', X - .25, 1.3, .3, X + .25, 1.45, .5)
            for k in (-.12, .12):
                s.m('gloss', '#2a1408'); s.lathe([(0, 0), (.08, 0), (.09, .07), (.05, .15), (.05, .18)], 10, X + k, .93, .4); cy(s, 'plastic', '#d06010' if k > 0 else '#111111', X + k, 1.1, .4, .055, .03, 8)
        # mug shelves
        for j in range(3):
            bx(s, 'paint', '#e8e4d8', 2.2, 1.3 + j * .32, 0, 4.6, 1.33 + j * .32, .25, skip='b')
            for i in range(12): cy(s, 'ceramic', ['#e8e0d0', '#c86070', '#e0c060', '#70a0c0'][(i + j) % 4], 2.35 + i * .19, 1.33 + j * .32, .13, .045, .1, 8)
        plate_(s, 5.2, .92, .3, 8); plate_(s, 5.6, .92, .3, 6); plate_(s, 9.9, .92, .35, 5)
        art(s, 'menu', 7.8, 2.85, 1.3, .6, z=.52, frame='metal', fc='#888888', f=.03)
        art(s, 'clock', 11.0, 2.3, .45, frame='chrome', fc='#c0c0c0', f=.02)
        art(s, 'stack', 3.4, 2.6, .5, frame='paint', fc='#c03030', f=.03); art(s, 'seascape', 5.2, 2.3, .7, frame='wood', fc='#6a4a2a')
        art(s, 'cert2', 12.6, 1.7, .4, frame='wood', f=.03); art(s, 'photo', 15.0, 1.7, .5, frame='paint', fc='#3050a0', f=.03); art(s, 'sunset', 15.0, 2.4, .8, frame='wood')
        art(s, 'cork', .8, 1.6, .9, frame='wood', f=.03)
    with fine(s):  # fridge
        bx(s, 'metal', '#b0b0b0', -7.9, 0, -4.45, -6.8, 2.1, -3.7, skip='d'); bx(s, 'chrome', '#dddddd', -7.36, 1.0, -3.7, -7.34, 1.5, -3.66)
    s.solid(-8, -4.5, -6.8, -3.7)
    with R.side('w'):
        art(s, 'poster_pie', 5.0, 1.7, .6, frame='wood'); art(s, 'sunset', 6.8, 1.7, 1.2, frame='wood')
    # booths along the south glass
    for i, x in enumerate((-5.9, -3.3, -.7, 1.9, 4.5)):
        booth(s, x, 3.7)
        globe_lamp(s, x, 2.25, 3.6, H, .7 if i % 2 == 0 else 0, 6)
    for x in (-4.5, -1.5, 1.5): globe_lamp(s, x, 2.3, -1.9, H, .8, 7, .14)
    for x in (-4, 0, 3.5): downlight(s, x, -3.2, H, .7, 6)
    downlight(s, 6.5, .5, H, .8, 7); downlight(s, -6.8, 1, H, .6, 7)
    # a few loose tables by the west wall
    for z in (.2,):
        with s.at(-6.9, 0, z): table_(s, .8, .8, .75, ('late_formica', None), ('chrome', '#c0c0c0'), pedestal=True)
        for sg in (-1, 1):
            with s.at(-6.9, 0, z + sg * .7, ry=PI if sg > 0 else 0): chair_(s)
        s.solid(-7.3, z - .4, -6.5, z + .4, .8)
    plant_(s, 7.5, 0, 4.0, 1.3, 'palm'); plant_(s, 7.5, 0, -4.0, 1.2, 'broad'); plant_(s, -7.6, 0, 1.8, 1.1, 'snake')
    model(s, 'late_wetfloor', 6.3, 0, -3.2, .6)
    # outside: kerb and a few parked cars so the windows have depth
    with cheap(s):
        s.m('late_walk', '#b0a898'); flat(s, -30, 4.8, 30, 8, -.05); flat(s, 8.3, -20, 11.5, 8, -.05)
        s.m('asphalt'); flat(s, -40, 8, 40, 30, -.15); flat(s, 11.5, -30, 40, 8, -.15)
        for i, x in enumerate((-9, -3.5, 2.5, 8)): s.prop(['sedan_s', 'sedan2_s'][i % 2], x, -.15, 9.8, PI / 2 + (i % 2) * PI, solid=False)
        s.prop('sedan2_s', 13.2, -.15, -2, 0, solid=False); s.prop('sedan_s', 13.2, -.15, 4, 0, solid=False)
    for x in (-4, 0, 4): s.effect('shaft', x, 2.4, 4.3, d=[-.3, -.6, -1], len=4, w=1.1, i=.05, sun=1)
    s.effect('steam', -.2, 1.3, -4.2, s=.8)

    # anchors (shared names kept)
    A(s, 'start', 6.2, .5, ry=W_); A(s, 'door', 7.3, .5, ry=W_); A(s, 'exit', 5.2, .5, ry=E); A(s, 'mid', 0, .8, ry=N)
    A(s, 'stool1', .45, -1.22, ry=N, y=.3); A(s, 'stool2', -.45, -1.22, ry=N, y=.3); A(s, 'stool3', 2.25, -1.22, ry=N, y=.3)
    A(s, 'stool4', -3.15, -1.22, ry=N, y=.3); A(s, 'stool5', -4.95, -1.22, ry=N, y=.3)
    A(s, 'serve', 0, -3.0, ry=0); A(s, 'serve2', 1.5, -.6, -.0, -1.3); A(s, 'serve3', -3.5, -3.1, ry=0); A(s, 'kitchen', 5.6, -3.6, ry=0)
    bx0 = -.7
    A(s, 'booth1', bx0 - .8, 3.35, ry=E); A(s, 'booth2', bx0 - .8, 4.0, ry=E); A(s, 'booth3', bx0 + .8, 3.35, ry=W_); A(s, 'booth4', bx0 + .8, 4.0, ry=W_)
    A(s, 'boothserve', bx0 + .1, 2.45, ry=0); A(s, 'table', bx0, 3.7, ry=0, y=.76)
    A(s, 'x1', -5.9 + .8, 3.6, ry=W_); A(s, 'x2', 1.9 + .8, 3.8, ry=W_); A(s, 'x3', 1.9 - .8, 3.5, ry=E); A(s, 'x4', 4.5 + .8, 3.7, ry=W_); A(s, 'x5', -3.3 - .8, 3.9, ry=E)
    s.extra['counterY'] = 1.04
    cam(s, 'counter', (.55, 1.62, -3.5), (0, 1.45, -1.2), 33, dof=.3)
    cam(s, 'walter', (.95, 1.62, -2.9), (.4, 1.5, -1.2), 32, dof=.6)
    cam(s, 'dude', (-1.0, 1.62, -2.9), (-.4, 1.5, -1.2), 32, dof=.6)
    cam(s, 'reverse', (.2, 1.75, .6), (0, 1.5, -3.0), 40)
    cam(s, 'waitress', (-.9, 1.6, -.2), (1.5, 1.55, -.6), 36, dof=.6)
    cam(s, 'along', (-4.2, 1.45, -1.75), (.5, 1.35, -1.2), 38)
    cam(s, 'wide', (6.8, 2.3, 2.4), (-1, 1.0, -1.5), 55)
    cam(s, 'cups', (-.15, 1.4, -2.3), (-.5, 1.12, -1.75), 36, dof=.7)
    cam(s, 'booth', (bx0, 1.55, 1.2), (bx0, 1.0, 3.8), 48)
    cam(s, 'boothL', (bx0 + .9, 1.35, 2.6), (bx0 - .8, 1.15, 3.7), 38, dof=.5)
    cam(s, 'boothR', (bx0 - .9, 1.35, 2.6), (bx0 + .8, 1.15, 3.7), 38, dof=.5)
    cam(s, 'boothserve', (bx0 - .3, 1.2, 4.2), (bx0 + .1, 1.5, 2.45), 42)
    cam(s, 'foot', (bx0 + .1, .75, 2.3), (bx0 - .25, .8, 3.3), 40, dof=.6)
    return s


# ------------------------------------------------------------------ doctor
def doctor():
    W, D, H = 4.4, 5.0, 2.8
    s = interior('doctor', W, D, H, seed=14, neglect=.15)
    R = s.R_; ops = {'s': [dr(1.0, .95, 2.1, '#8a9aa4')], 'w': [win(2.6, 1.4, 1.2, 1.1)]}
    R.shell(('plaster', '#8a9ca8'), ('late_lino', '#9aa4a8'), ('late_ceiling', None), ops, cornice=False, skirt='#4a545a')
    R.fit({'s': ops['s']})
    with R.side('w'):
        glazing(s, ops['w'][0], frame='#d0d4d4', light=1.2); blinds(s, 2.6, 2.32, 1.4, 1.0, '#c8ccd0')
    # exam table along Z at x=.6, head toward -Z
    tx, tz = .5, -.6
    with s.at(tx, 0, tz), fine(s):
        bx(s, 'enamel', '#d8dcd8', -.3, .08, -.85, .3, .62, .7, skip='d'); bx(s, 'rubber', '#333333', -.27, 0, -.8, .27, .08, .65)
        for k in range(3):
            bx(s, 'enamel', '#c8ccc8', -.31, .14 + k * .16, -.7, -.3, .27 + k * .16, -.1); bx(s, 'chrome', '#cccccc', -.33, .2 + k * .16, -.48, -.31, .22 + k * .16, -.32)
        s.m('vinyl', '#3a5a6a'); soft(s, 0, .62, .1, .66, .1, 1.3, .04)
        with s.at(0, .64, -.55, rx=.5): soft(s, 0, 0, -.3, .66, .1, .62, .04); bx(s, 'matte', '#f4f4f0', -.24, .1, -.6, .24, .104, 0, skip='d')
        bx(s, 'matte', '#f4f4f0', -.24, .72, -.55, .24, .724, .76, skip='d'); s.m('matte', '#f4f4f0'); s.rod((-.25, .66, .8), (.25, .66, .8), .05, 10)
        bx(s, 'rubber', '#222222', -.25, .2, .7, .25, .24, 1.0)
    s.solid(tx - .33, tz - 1.1, tx + .33, tz + .8, .8)
    # cabinets and sink on the north wall
    with s.at(-.6, 0, -2.5):
        cabinet_(s, 2.4, .9, .6, ('enamel', '#c8d0d4'), ('late_formica', '#b8c0c4'), knob=('chrome', '#cccccc'), drawers=1)
        with s.at(0, 1.5, 0): cabinet_(s, 2.4, .8, .35, ('enamel', '#c8d0d4'), knob=('chrome', '#cccccc'))
    s.solid(-1.8, -2.5, .6, -1.9, .9)
    with fine(s):
        bx(s, 'metal', '#b0b0b0', -1.2, .9, -2.35, -.7, .91, -2.0); s.m('chrome', '#cccccc'); s.tube([(-.95, .9, -2.42), (-.95, 1.15, -2.42), (-.95, 1.15, -2.25), (-.95, 1.08, -2.22)], .012, 6)
        for i in range(4): cy(s, 'clear', None, .0 + i * .13, .9, -2.3, .05, .16, 10); cy(s, 'matte', '#f4f4f4', .0 + i * .13, .9, -2.3, .045, .1, 8); cy(s, 'chrome', '#cccccc', .0 + i * .13, 1.06, -2.3, .052, .02, 8)
        cb(s, 'plastic', '#4a80c0', -1.6, .9, -2.2, .24, .08, .12); cb(s, 'plastic', '#c02020', .4, 1.1, -2.45, .25, .3, .1)
        # instrument panel
        bx(s, 'enamel', '#e0e0d8', 1.0, 1.3, -2.5, 1.6, 1.5, -2.44)
        for i in range(2): cb(s, 'plastic', '#1a1a1a', 1.15 + i * .3, 1.25, -2.42, .03, .18, .03); cable(s, [(1.15 + i * .3, 1.25, -2.42), (1.2 + i * .3, .95, -2.4), (1.3 + i * .2, 1.3, -2.45)])
        # rolling stool and tray
        cy(s, 'chrome', '#cccccc', -.6, 0, -.2, .02, .5, 8); cy(s, 'vinyl', '#2a2a2a', -.6, .5, -.2, .18, .07, 14); cy(s, 'chrome', '#cccccc', -.6, 0, -.2, .25, .04, 10)
        cy(s, 'chrome', '#cccccc', 1.5, 0, .6, .015, .95, 6); cb(s, 'metal', '#c0c0c0', 1.5, .95, .6, .4, .02, .5); cy(s, 'chrome', '#cccccc', 1.5, 0, .6, .2, .03, 10)
        for i in range(4): cb(s, 'chrome', '#dddddd', 1.4 + i * .06, .97, .6, .015, .01, .16)
        # scale
        cb(s, 'enamel', '#e8e8e0', 1.8, 0, 1.8, .35, .08, .5); cb(s, 'enamel', '#e8e8e0', 1.8, 0, 1.6, .08, 1.3, .06); cb(s, 'chrome', '#cccccc', 1.8, 1.3, 1.6, .5, .05, .04)
        # curtain rail
        s.m('metal', '#aaaaaa'); s.rod((-.4, H - .05, -2.4), (-.4, H - .05, 1.4), .012, 5)
    with s.at(-.4, 0, -2.4, ry=-PI / 2): drape(s, 0, .7, .4, H - .08, 'cloth', '#7aa0a8', 0, .08, .05, True)
    with s.at(-1.7, 0, 1.6, ry=PI / 2): chair_(s, ('vinyl', '#5a6a7a'))
    with R.side('e'): art(s, 'eyechart', 1.6, 1.6, .4); art(s, 'anatomy', 3.2, 1.6, .6, frame='metal', fc='#888888', f=.02); vent(s, 4.3, 2.3)
    with R.side('w'): art(s, 'cert', .8, 1.6, .4, frame='wood', f=.03); art(s, 'cert2', 4.3, 1.6, .4, frame='wood', f=.03)
    with R.side('s'): art(s, 'cork', 2.8, 1.5, .8, frame='wood', f=.03); art(s, 'clock', 3.8, 2.1, .3)
    troffer(s, 0, -.6, H, .6, 1.2, 1.2, 7, '#e0ecff'); troffer(s, 0, 1.4, H, .6, 1.2, .6, 6, '#e0ecff')
    fillL(s, 0, 2, 0, .8, 6)
    A(s, 'start', 1.2, 1.8, ry=N); A(s, 'patient', tx, tz + .45, ry=0, y=.28); A(s, 'doc', tx - .75, tz - .5, tx, tz + .6); A(s, 'doc2', tx - .6, tz + 1.15, tx, tz + .6)
    A(s, 'doc3', tx + .8, tz + .3, tx, tz + .45); A(s, 'sink', -.9, -1.5, ry=N)
    cam(s, 'close', (tx + .45, 1.5, tz + 1.75), (tx - .1, 1.45, tz + .4), 30, dof=.9)
    cam(s, 'wide', (-1.7, 1.7, 2.1), (tx, 1.1, tz), 55)
    cam(s, 'side', (tx - 1.9, 1.4, tz + 1.2), (tx - .2, 1.25, tz + .5), 42)
    cam(s, 'knee', (tx + 1.3, 1.15, tz + 1.9), (tx - .15, .95, tz + .75), 45, dof=.4)
    return s


# ------------------------------------------------------------------ theater
def spindle(m, c='#c8a040'):
    with fine(m):
        m.m('paint', c); m.cyl(0, .42, 0, .21, .04, 14)
        for i in range(4):
            a = PI / 4 + i * PI / 2; m.rod((.22 * math.cos(a), 0, .22 * math.sin(a)), (.15 * math.cos(a), .43, .15 * math.sin(a)), .018, 6)
        arc_ = [( .2 * math.cos(a), .95 - .25 * abs(math.cos(a)) ** 2, -.2 * math.sin(a) - .02) for a in np.linspace(0, PI, 11)]
        m.tube(arc_, .02, 6)
        for i in range(1, 10): p = arc_[i]; m.rod((p[0] * .95, .45, p[2] * .95), p, .009, 4, caps=False)


def theater():
    W, D, H = 11, 15, 5.5
    s = interior('theater', W, D, H, seed=15, neglect=.5)
    R = s.R_; ops = {}
    R.shell(('plaster', '#2a2624'), ('carpet', '#3a2a28'), ('matte', '#141414'), ops, cornice=False, skirt=None); R.fit(ops)
    # stage z -7.5..-2.5, .6 high
    sy = .6
    bx(s, 'blackwood', '#2a2420', -5.5, 0, -7.5, 5.5, sy, -2.5, skip='db'); s.floor(-5.5, -7.5, 5.5, -2.5, sy)
    with fine(s):
        for i in range(3): bx(s, 'blackwood', '#2a2420', 4.2, 0, -2.5 + i * .3, 5.3, sy - .15 * (i + 1) + .0, -2.2 + i * .3, skip='d')
        # white flat
        bx(s, 'matte', '#e8e4dc', -2.6, sy, -6.2, 2.6, sy + 3.4, -6.1)
        for x in (-.87, .87): bx(s, 'matte', '#b8b4ac', x - .005, sy, -6.1, x + .005, sy + 3.4, -6.095, bev=-1)
        bx(s, 'matte', '#b8b4ac', -2.6, sy + 1.7, -6.1, 2.6, sy + 1.71, -6.095, bev=-1)
        # proscenium
        bx(s, 'wood', '#6a4428', -5.5, 0, -2.7, -4.3, H, -2.4); bx(s, 'wood', '#6a4428', 4.3, 0, -2.7, 5.5, H, -2.4); bx(s, 'wood', '#6a4428', -5.5, 4.3, -2.7, 5.5, H, -2.4)
    for sg in (-1, 1):
        drape(s, sg * 4.3 - (1.3 if sg > 0 else 0), sg * 4.3 + (1.3 if sg < 0 else 0), sy, 4.3, 'velvet', '#8a1a14', -2.9, .18, .08)
        drape(s, sg * 3.6 - .7, sg * 3.6 + .7, sy, 4.6, 'velvet', '#6a1410', -5.6, .18, .08)
    drape(s, -4.3, 4.3, 3.7, 4.4, 'velvet', '#8a1a14', -2.85, .2, .06)
    drape(s, -5.5, 5.5, sy, H, 'velvet', '#141414', -7.3, .3, .06)
    with s.at(1.9, sy, -5.2, ry=-.5): spindle(s)
    with fine(s):
        bx(s, 'matte', '#3a4a8a', -2.8, sy, -4.6, -1.4, sy + .03, -3.6, skip='d')
        # lighting bar
        s.m('metal', '#333333'); s.rod((-5.5, 4.8, 0), (5.5, 4.8, 0), .03, 6); s.rod((-5.5, 5.0, -4), (5.5, 5.0, -4), .03, 6)
        for i in range(7):
            x = -3.6 + i * 1.2; s.m('metal', '#1a1a1a'); s.rod((x, 4.75, .1), (x, 4.55, -.2), .1, 8); s.m('glow', ['#c08040', '#4050c0', '#c04040'][i % 3]); s.rod((x, 4.55, -.2), (x, 4.54, -.215), .08, 8)
        # footlight
        cb(s, 'metal', '#1a1a1a', -1.5, sy, -2.8, .3, .15, .2); cb(s, 'glow', '#c8a070', -1.5, sy + .15, -2.85, .24, .01, .1)
        cable(s, [(-1.5, sy + .01, -2.8), (-3, sy + .01, -2.9), (-4.5, sy + .01, -3.5)])
        for sg in (-1, 1): cb(s, 'matte', '#151515', sg * 4.9, 2.6, -2.2, .5, .8, .4)
    # raked seating: rows rise toward +Z
    rows = [0.6, 1.7, 2.8, 3.9, 5.0]
    for j, z in enumerate(rows):
        y = j * .18
        if j: bx(s, 'carpet', '#3a2a28', -5.5, 0, z - .55, 5.5, y, 7.5 if j == 4 else z + .55, skip='d'); s.floor(-5.5, z - .55, 5.5, 7.5 if j == 4 else z + .55, y)
        for i in range(-5, 6):
            if abs(i) == 4: continue
            x = i * .62
            with s.at(x, y, z, ry=PI), cheap(s):
                s.m('velvet', '#6a1c1c'); s.cbox(0, .36, 0, .5, .1, .46); s.cbox(0, .4, -.24, .5, .55, .08)
                s.m('wood', '#3a2a20'); s.cbox(.28, 0, 0, .05, .62, .5)
                if i in (-5, -3, 5): s.cbox(-.28, 0, 0, .05, .62, .5)
        s.solid(-2.15, z - .25, 2.15, z + .3, .9)
    with R.side('s'):
        art(s, 'exit', 3.0, 3.2, .4); bx(s, 'paint', '#3a2a24', 2.4, .72, 0, 3.6, 2.9, .05, skip='b'); bx(s, 'chrome', '#aaaaaa', 2.5, 1.7, .05, 3.5, 1.75, .1)
    with R.side('e'):
        art(s, 'poster_wind', 9, 1.9, .8, frame='wood', fc='#111111'); art(s, 'abstract2', 11, 2.0, .8, frame='wood', fc='#111111')
        for x in (8, 10, 12, 14): sconce(s, x, 2.8, .25 if x in (10, 14) else 0, 5)
    with R.side('w'):
        art(s, 'poster_wind', 5, 1.9, .8, frame='wood', fc='#111111')
        for x in (2, 4, 6): sconce(s, x, 2.8, .25 if x == 4 else 0, 5)
    s.light(-1.5, 3.2, -1.5, '#ffd8a8', 1.6, 10); s.light(2.5, 3.0, -2.0, '#ffc8a0', 1.0, 9); s.light(0, 2.5, -5, '#8090ff', .6, 7)
    fillL(s, 0, 3.5, 2.5, .9, 9); fillL(s, 0, 3.5, 5.5, .6, 8); fillL(s, 0, 3, -4, .4, 8)
    s.light(0, 3.2, .5, '#8090e0', .5, 7)
    s.effect('shaft', -1.2, 4.6, -.2, d=[.25, -.8, -.8], len=6, w=1.2, i=.06, c='#ffd8a8')
    s.effect('shaft', 2.4, 4.6, -.2, d=[-.4, -.8, -.8], len=6, w=1.0, i=.04, c='#8090ff')
    # seats: row 2 (z=2.8, y=.36). Facing -Z, local left is -X. Film: Dude left, Donny middle, Walter right seen from behind.
    z, y = 2.8, .36
    A(s, 'start', 2.48, 6, ry=N, y=.72); A(s, 'talk1', 0, -1.2, 0, -2.2); A(s, 'talk2', 0, -2.2, 0, -1.2); A(s, 'dude', -.62, z, ry=N, y=y); A(s, 'donny', 0, z, ry=N, y=y); A(s, 'walter', .62, z, ry=N, y=y)
    for i, (k, j) in enumerate([(-3, 0), (2, 0), (-2, 1), (3, 1), (-5, 3), (1, 4), (5, 2), (-1, 3)]): A(s, f'aud{i}', k * .62, rows[j], ry=N, y=j * .18)
    A(s, 'stage', 0, -4.3, ry=0, y=sy); A(s, 'stageL', -1.6, -4.0, ry=.4, y=sy); A(s, 'stageR', 1.4, -4.6, ry=-.4, y=sy); A(s, 'apron', 0, -2.9, ry=0, y=sy)
    A(s, 'aisle', 2.48, 1.0, ry=N, y=.18); 
    cam(s, 'stage', (0, 1.9, 1.5), (0, 2.0, -5), 42)
    cam(s, 'stagewide', (.5, 2.6, 6.5), (0, 1.9, -5), 40)
    cam(s, 'marty', (.6, 1.8, -1.2), (0, 1.7, -4.3), 40, dof=.5)
    cam(s, 'trio', (1.5, 1.75, 4.6), (0, 1.5, 2.0), 45)
    cam(s, 'front', (.3, 1.75, .9), (0, 1.55, 2.8), 45, dof=.5)
    cam(s, 'walter', (-.3, 1.65, 1.5), (.62, 1.6, 2.8), 32, dof=.7)
    cam(s, 'dude', (.3, 1.65, 1.5), (-.62, 1.6, 2.8), 32, dof=.7)
    cam(s, 'donny', (.2, 1.6, 1.6), (0, 1.58, 2.8), 30, dof=.7)
    return s


# ------------------------------------------------------------------ sellers
def ironlung(m):
    """Head end toward +Z."""
    with fine(m):
        L = 1.9; y = 1.05; r = .42
        m.m('enamel', '#b8b4a4')
        with m.at(0, y, -L / 2, rx=PI / 2): m.lathe([(0, 0), (r * .9, 0), (r, .06), (r, L - .05), (r * .95, L), (0, L)], 24)
        m.m('chrome', '#c8c8c8')
        for z in (-L / 2 + .1, 0, L / 2 - .08):
            with m.at(0, y, z, rx=PI / 2): m.cyl(0, 0, 0, r + .015, .05, 24, caps=False)
        for sx in (-1, 1):
            for k in range(4):
                z = -L / 2 + .35 + k * .4
                with m.at(sx * (r - .01), y + .08, z, rz=-sx * PI / 2):
                    m.m('chrome', '#c8c8c8'); m.cyl(0, 0, 0, .1, .04, 14); m.m('window', '#202830'); m.cyl(0, .04, 0, .075, .005, 14)
        # collar and head rest
        with m.at(0, y, L / 2, rx=PI / 2):
            m.m('metal', '#8a8a88'); m.cyl(0, 0, 0, r * .8, .03, 20); m.m('rubber', '#3a2a20'); m.cyl(0, .03, 0, .14, .04, 14)
        bx(m, 'vinyl', '#e0dcd0', -.2, y - .2, L / 2, .2, y - .13, L / 2 + .4, bev=.02)
        m.m('chrome', '#c8c8c8')
        for sx in (-1, 1): m.rod((sx * .22, y - .15, L / 2 + .35), (sx * .22, y + .45, L / 2 + .35), .01, 5)
        with m.at(0, y + .45, L / 2 + .3, rx=.8): bx(m, 'chrome', '#e0e0e0', -.25, -.15, -.01, .25, .15, .01)
        # stand
        m.m('enamel', '#8a887c')
        for sx in (-1, 1):
            for sz in (-1, 1): m.cbox(sx * .3, .1, sz * .7, .05, .6, .05); m.ball(sx * .3, .06, sz * .7, .06, 8)
            m.cbox(sx * .3, .3, 0, .04, .04, 1.4)
        m.cbox(0, .2, -.3, .5, .3, .6)
        m.m('rubber', '#1a1a1a'); m.tube([(0, .4, -.6), (0, .3, -1.1), (0, .7, -1.15), (0, .9, -.95)], .06, 8)
        with m.at(r + .02, y + .3, .6, ry=PI / 2):
            with m.at(0, 0, -.1): cb(m, 'chrome', '#c0c0c0', 0, -.1, -.02, .2, .2, .03); art(m, 'gauge', 0, 0, .16, z=.0)


def sellers():
    W, D, H = 5.2, 11, 2.7
    s = interior('sellers', W, D, H, seed=16, neglect=.25)
    R = s.R_
    # e side runs from z=-5.5; w side from z=+5.5
    ops = {'e': [win(7.0, 3.2, 1.7, .7), win(2.2, 1.6, 1.5, .8)], 's': [dr(1.4, 1.0, 2.1, '#6a4a30')], 'w': [dict(x=8.6, y=0, w=1.4, h=2.3, fit='none')]}
    R.shell(('plaster', '#cfc0a4'), ('carpet', '#a89878'), ('plaster', '#d8d0c0'), ops, cornice=True, skirt='#e0d8c8'); R.fit({'s': ops['s']})
    with R.side('e'):
        for o in ops['e']:
            glazing(s, o, frame='#d8d0c0', cols=2, light=.8)
            drape(s, o['x'] - o['w'] / 2 - .3, o['x'] + o['w'] / 2 + .3, .05, 2.55, 'linen', '#d8ccb0', .1, .14, .035)
    # hallway beyond the west opening
    bx(s, 'plaster', '#b8a888', -4.6, 0, -4.0, -2.9, H, -3.9); bx(s, 'plaster', '#b8a888', -4.6, 0, -2.3, -2.9, H, -2.2); bx(s, 'plaster', '#b8a888', -4.7, 0, -4, -4.6, H, -2.2)
    s.m('carpet', '#a89878'); flat(s, -4.6, -3.9, -2.6, -2.3); s.m('plaster', '#d8d0c0'); flat(s, -4.6, -3.9, -2.6, -2.3, H, True)
    s.light(-3.8, 2.2, -3.1, '#ffc890', .5, 4)
    # sofa on the west wall
    with s.at(-2.05, 0, 1.2, ry=E): sofa_(s, 2.2, ('late_floral', None))
    with s.at(-2.05, 0, 1.2, ry=E), fine(s):  # the plastic cover
        s.m('clear'); soft(s, 0, .27, .08, 1.92, .2, .74, .07); soft(s, 0, .1, 0, 2.24, .56, .94, .08)
    s.solid(-2.6, .1, -1.6, 2.3, .9)
    with s.at(-.75, 0, 1.2, ry=E): table_(s, 1.2, .6, .42, ('late_walnut', '#6a4028'), ('late_walnut', '#5a3420'))
    s.solid(-1.05, .6, -.45, 1.8, .45)
    with fine(s):
        s.m('ceramic', '#c8a060'); s.lathe([(0, 0), (.08, 0), (.15, .06), (.14, .065), (0, .02)], 14, -.75, .42, 1.0)
        for i in range(3):
            with s.at(-.7, .42 + i * .012, 1.5, ry=.2 * i): cb(s, 'gloss', ['#8a3030', '#30508a', '#c8b080'][i], 0, 0, 0, .21, .01, .28)
    # side tables and lamps
    for z in (-.3, 2.7):
        with s.at(-2.2, 0, z, ry=E): table_(s, .5, .5, .58, ('late_walnut', '#6a4028'), ('late_walnut', '#5a3420'))
        s.solid(-2.5, z - .25, -1.9, z + .25, .6)
    shade_lamp(s, -2.2, .58, 2.7, .7, ('ceramic', '#6a7a5a')); s.light(-2.0, 1.4, 2.7, '#ffb870', .9, 6)
    s.prop('globe', -2.2, .58, -.3, .5, 1.0)
    # lounge chairs on the east side
    for z, a in ((.5, -.3), (2.0, .3)):
        with s.at(1.75, 0, z, ry=W_ + a), fine(s):
            s.m('tweed', '#c8b080'); soft(s, 0, .32, 0, .66, .13, .62, .05)
            with s.at(0, .4, -.28, rx=-.25): soft(s, 0, 0, 0, .64, .55, .12, .05)
            s.m('late_walnut', '#5a3420')
            for sx in (-1, 1):
                s.beam((sx * .34, 0, .3), (sx * .34, .6, .2), .04); s.beam((sx * .34, 0, -.35), (sx * .34, .58, -.25), .04); s.beam((sx * .34, .6, .28), (sx * .34, .58, -.3), .05, .03)
        s.solid(1.45, z - .3, 2.05, z + .3, .8)
    floor_lamp(s, 2.2, 1.25, 1.65, 1.0, 6)
    # far end: the iron lung, head toward the room
    with s.at(.3, 0, -3.6, ry=-.25): ironlung(s)
    s.solid(-.4, -4.7, 1.0, -2.3, 1.5)
    with s.at(-1.6, 0, -5.5): cabinet_(s, 1.4, .8, .45, ('late_walnut', '#6a4028'))
    model(s, 'late_tv', -1.6, .8, -5.25, .3, 1.3)
    with s.at(2.6, 0, -1.2, ry=W_):
        shelf_(s, 1.2, 1.8, .35, 5, ('late_walnut', '#6a4028'), lambda m, a, b, y, d, h: [m.m('gold', '#c0a050') or m.lathe([(0, 0), (.05, 0), (.015, .08), (.06, .2), (0, .2)], 8, a + .2 + i * .35, y, .17) for i in range(3)])
    s.solid(2.2, -1.8, 2.6, -.6, 1.8)
    with s.at(1.6, 0, -4.6, ry=-.6), fine(s):  # oxygen and a side cart
        cy(s, 'enamel', '#3a6a4a', 0, 0, 0, .1, 1.2, 12); cy(s, 'chrome', '#cccccc', 0, 1.2, 0, .03, .12, 8)
    with s.at(-.9, 0, -4.3): table_(s, .5, .4, .7, ('enamel', '#d8d8d0'))
    for i in range(4): cy(s, 'plastic', '#c87020', -1.05 + i * .08, .7, -4.3, .02, .07, 8)
    plant_(s, 2.1, 0, 4.9, 1.3, 'palm'); plant_(s, -2.2, 0, -1.5, 1.0, 'snake'); flowers_(s, 2.2, .75, 3.6)
    with s.at(2.6, 0, 3.6, ry=W_): cabinet_(s, 1.0, .75, .4, ('late_walnut', '#6a4028'), drawers=1)
    s.solid(2.2, 3.1, 2.6, 4.1, .8)
    rug(s, -.2, 1.2, 2.6, 3.2, 0, 'carpet', '#8a6a50')
    with R.side('w'):
        art(s, 'sunset', 4.3, 1.65, 1.5, frame='gold'); art(s, 'poster_canyon', 2.3, 1.6, .6, frame='wood'); art(s, 'trophy', 6.2, 1.6, .35, frame='wood', f=.02)
        art(s, 'photo', 6.9, 1.7, .4, frame='gold', f=.03); art(s, 'portrait', 6.9, 1.2, .25, frame='wood', f=.02)
        with fine(s):  # starburst clock
            for i in range(16):
                a = i * PI / 8; L = .4 if i % 2 else .28; s.m('gold', '#c0a050'); s.rod((1.2, 1.8, .03), (1.2 + L * math.cos(a), 1.8 + L * math.sin(a), .03), .008, 4)
            with s.at(1.2, 1.8, .03, rx=PI / 2): cy(s, 'ceramic', '#e8e0c8', 0, 0, 0, .12, .03, 16)
    with R.side('n'):
        art(s, 'portrait2', 1.0, 1.6, .45, frame='gold'); art(s, 'photo2', 3.0, 1.8, .6, frame='wood'); art(s, 'cert', 4.2, 1.7, .4, frame='wood', f=.03); art(s, 'poster_canyon', 4.2, 1.0, .4, frame='wood', f=.02)
    with R.side('e'): art(s, 'seascape', 4.2, 1.6, .9, frame='wood'); art(s, 'portrait', 10.2, 1.6, .4, frame='gold', f=.03)
    ceil_light(s, 0, 1.2, H, .6, 7); ceil_light(s, .2, -3.4, H, .9, 6); ceil_light(s, 1, 4.4, H, .5, 5)
    grid_fill(s, -2, -5, 2, 5, 2.2, .35, 0, 4)
    A(s, 'start', 1.2, 4.6, ry=N); A(s, 'door', 1.2, 4.9, ry=N); A(s, 'in1', .6, 3.6, -1, 0); A(s, 'in2', 1.3, 3.9, 0, 0)
    A(s, 'sofa1', -1.95, .7, ry=E); A(s, 'sofa2', -1.95, 1.7, ry=E)
    A(s, 'larry', 1.7, .55, ry=W_ - .3); A(s, 'chair2', 1.7, 1.95, ry=W_ + .3)
    A(s, 'pilar', .2, -.9, 0, 1.5); A(s, 'hall', -2.3, -3.1, ry=E); A(s, 'hall2', -.9, -1.8, 0, 1)
    hx, hz = .3 + math.sin(-.25) * .5, -3.6 + math.cos(-.25) * .5
    A(s, 'lung', hx, hz, ry=-.25 + PI, y=.92); A(s, 'bellows', .3 - math.sin(-.25) * 1.0, -3.6 - math.cos(-.25) * 1.0, ry=-.25, y=1.05)
    A(s, 'visit', .9, -1.3, .2, -2.6); A(s, 'mid', .3, 1.2, ry=N); A(s, 'window', 1.9, 1.6, ry=E)
    cam(s, 'deep', (.2, 1.35, 5.1), (0, 1.0, -3), 55)
    cam(s, 'lung', (.9, 1.5, -.6), (.1, 1.05, -3.2), 40, dof=.5)
    cam(s, 'sofa', (.9, 1.25, 1.3), (-1.95, 1.05, 1.2), 45, dof=.4)
    cam(s, 'larry', (-.2, 1.2, .9), (1.7, 1.1, .55), 34, dof=.7)
    cam(s, 'larryclose', (.5, 1.18, .75), (1.7, 1.15, .55), 28, dof=.8)
    cam(s, 'walter', (-.5, 1.25, 1.3), (-1.95, 1.2, .7), 34, dof=.7)
    cam(s, 'dude', (-.5, 1.25, 1.1), (-1.95, 1.2, 1.7), 34, dof=.7)
    cam(s, 'over', (-2.3, 1.5, 2.6), (1.6, 1.0, .5), 45)
    cam(s, 'pilar', (.6, 1.5, 2.6), (.2, 1.4, -.9), 40)
    return s


# ------------------------------------------------------------------ chief
def flagpole(m, name):
    with fine(m):
        m.m('gold', '#c0a050'); m.lathe([(0, 0), (.18, 0), (.16, .05), (.03, .1), (.015, .15), (.015, 2.3)], 10); m.ball(0, 2.35, 0, .04, 8)
        u0, v0, u1, v1 = arect(name); G, UV = [], []
        for j in range(9):
            t = j / 8; row, ur = [], []
            for i in range(9):
                q = i / 8; row.append((.02 + q * .55 * (.5 + .5 * t) , 2.25 - (1 - t) * 1.1 - q * .35, .06 * math.sin(q * 12) + q * .05)); ur.append((u0 + (u1 - u0) * (1 - t) * .9 + .0, v0 + (v1 - v0) * (1 - q)))
            G.append(row); UV.append(ur)
        m.m('late_art'); m.sheet(G, (0, 0, 1), UV, both=True)


def chief():
    W, D, H = 4.8, 5.4, 2.9
    s = interior('chief', W, D, H, seed=18, view='beach', neglect=.3, sun=[22, 255], viewGain=.7)
    R = s.R_; ops = {'n': [win(2.4, 2.8, 1.4, 1.05)], 'w': [win(2.0, 1.3, 2.0, .15)], 's': [dr(3.6, .95, 2.1, '#5a7a68')]}
    R.shell(('plaster', '#b8a888'), ('late_lino', '#6a5a48'), ('late_ceiling', '#d8ccb0'), ops, cornice=False, skirt='#3a5a48'); R.fit({'s': ops['s']})
    for k in 'nsew':
        with R.side(k):
            L = R.len(k); gaps = sorted((o['x'] - o['w'] / 2 - .1, o['x'] + o['w'] / 2 + .1) for o in ops.get(k, []) if o.get('y', 0) < 1)
            c = 0
            for a, b in gaps + [(L, L)]:
                if a > c: bx(s, 'paint', '#56786a', c, 0, 0, a, .98, .03, skip='bd'); bx(s, 'paint', '#44604f', c, .98, 0, a, 1.04, .05, skip='b')
                c = b
    with R.side('n'): glazing(s, ops['n'][0], frame='#d8d0b8', cols=3, light=1.0); blinds(s, 2.4, 2.47, 2.8, 1.35, '#a8a088', .05, .85, .05)
    with R.side('w'): glazing(s, ops['w'][0], frame='#d8d0b8', cols=2, rows=5, mat='paint', light=1.5)
    # desk
    with s.at(0, 0, -.7, ry=PI): desk_(s, 1.8, .9, .77, ('late_walnut', '#3a2a20'), ('matte', '#3a4a40'))
    s.solid(-.9, -1.15, .9, -.25, .8)
    with s.at(0, 0, -1.6): exec_chair(s, '#7a7a78', 'vinyl')
    with s.at(.1, 0, .25, ry=PI + .1): chair_(s, ('vinyl', '#3a3a38'), ('metal', '#555555'))
    with fine(s):
        # desk lamp
        s.m('metal', '#1a1a1a'); s.cyl(.65, .77, -.9, .09, .03, 12); s.rod((.65, .8, -.9), (.7, 1.15, -.95), .012, 6); s.rod((.7, 1.15, -.95), (.55, 1.25, -.8), .012, 6)
        s.lathe([(.13, 1.12), (.06, 1.27), (0, 1.28)], 14, .55, 0, -.8); cy(s, 'glow', '#c8a070', .55, 1.115, -.8, .1, .01, 12)
        phone_(s, -.65, .77, -.85, PI + .3)
        papers_(s, -.15, .775, -.85, 5, .2)
        cb(s, 'wood', '#6a4a2a', -.6, .77, -.45, .3, .05, .24); papers_(s, -.6, .82, -.45, 2, .02)
        with s.at(-.25, .77, -.35): s.m('wood', '#2a1a10'); s.extrude_x([(-.03, 0), (.03, 0), (0, .07)], -.15, .15)
        cy(s, 'ceramic', '#d8d0c0', .7, .77, -.45, .07, .03, 12)
        for i in range(3): cb(s, 'matte', '#c8a870', .35, .775 + i * .015, -1.0, .24, .012, .3)
    s.light(.55, 1.05, -.75, '#ffc080', .5, 3)
    with s.at(-1.9, 0, -2.3, ry=.5): flagpole(s, 'flag')
    with s.at(1.9, 0, -2.3, ry=PI - .5): flagpole(s, 'caflag')
    # filing cabinets and a trophy shelf
    with fine(s):
        for i in range(2):
            z = -1.6 + i * .5; bx(s, 'enamel', '#6a7068', 1.8, 0, z - .24, 2.38, 1.32, z + .24, skip='d')
            for k in range(4): bx(s, 'enamel', '#747a72', 1.785, .06 + k * .32, z - .21, 1.8, .34 + k * .32, z + .21); bx(s, 'chrome', '#cccccc', 1.77, .22 + k * .32, z - .07, 1.785, .24 + k * .32, z + .07)
        for i in range(5): cb(s, 'matte', '#c8b890', 2.1, 1.32 + i * .05, -1.6 + (i % 2) * .03, .3, .045, .24)
        s.m('gold', '#c0a050'); s.lathe([(0, 0), (.06, 0), (.06, .04), (.015, .08), (.015, .15), (.08, .25), (.09, .35), (0, .3)], 12, 2.1, 1.32, -1.1)
        # water cooler
        cb(s, 'enamel', '#d8d4c8', -2.1, 0, 2.3, .32, 1.0, .32); cy(s, 'clear', None, -2.1, 1.0, 2.3, .13, .4, 12); cy(s, 'gloss', '#6a90b0', -2.1, 1.0, 2.3, .12, .25, 12)
    s.solid(1.8, -1.9, 2.4, -.8, 1.3); s.solid(-2.3, 2.1, -1.9, 2.5, 1.4)
    with R.side('e'):
        for i, (x, y, n, w) in enumerate([(2.4, 1.75, 'cert', .45), (3.0, 1.95, 'photo', .4), (3.0, 1.45, 'plaque', .4), (3.6, 1.7, 'badge', .5), (4.2, 1.95, 'cert2', .4), (4.25, 1.45, 'photo2', .35), (4.8, 1.7, 'portrait', .35), (.5, 1.9, 'clock', .35)]):
            art(s, n, x, y, w, frame='wood' if i % 2 else 'gold', fc='#3a2a1a' if i % 2 else '#b08a40', f=.03)
    with R.side('w'): art(s, 'map', 4.0, 1.7, 1.2, frame='wood'); art(s, 'badge', .7, 1.8, .4, frame='wood', f=.03)
    with R.side('s'): art(s, 'cork', 1.5, 1.65, 1.1, frame='wood', f=.03); art(s, 'wanted', 2.6, 1.6, .35)
    with R.side('n'): art(s, 'plaque', .5, 1.9, .4)
    with s.at(1.9, 0, 2.2, ry=PI): chair_(s, ('vinyl', '#3a3a38'), ('metal', '#555555'))
    troffer(s, 0, -.6, H, 1.2, .6, .9, 6, '#ffe8c8', '#706858')
    fillL(s, 0, 2.2, 1.2, .8, 6); fillL(s, .3, 1.8, -.3, .8, 4, 1)
    s.effect('shaft', -2.3, 1.9, .7, d=[1, -.4, -.25], len=4, w=1.0, i=.06, sun=1)
    s.effect('motes', 0, .5, -.5, r=1.5)
    A(s, 'start', -1.2, 2.1, ry=N); A(s, 'door', -1.2, 2.2, ry=N); A(s, 'chief', 0, -1.55, ry=0); A(s, 'dude', .1, .25, ry=PI + .1)
    A(s, 'chiefstand', 1.25, -.6, .1, .25); A(s, 'loom', .75, 1.25, -.3, 1.5); A(s, 'floor', -.4, 1.5, ry=2.2); A(s, 'desk', 0, -.6, ry=0, y=.775)
    A(s, 'cop', -1.3, 1.9, 0, 0)
    cam(s, 'chief', (.45, 1.35, -.15), (0, 1.2, -1.55), 40, dof=.6)
    cam(s, 'chiefclose', (.2, 1.28, -.1), (0, 1.25, -1.55), 30, dof=.8)
    cam(s, 'dude', (-.55, 1.4, -1.35), (.1, 1.05, .2), 40, dof=.6)
    cam(s, 'wide', (2.0, 1.9, 2.3), (-.3, 1.0, -.8), 58)
    cam(s, 'side', (-2.1, 1.4, -.5), (0, 1.1, -.65), 50)
    cam(s, 'desk', (.1, 1.35, -.2), (0, .78, -.65), 40, dof=.6)
    cam(s, 'up', (-.5, .35, 1.7), (.9, 1.6, 1.0), 55)
    cam(s, 'down', (1.0, 1.9, .9), (-.4, .2, 1.5), 50)
    return s


# ------------------------------------------------------------------ mortuary
def taper(s, x, z, h=1.7, p=.6):
    with fine(s):
        s.m('gold', '#b89858'); s.lathe([(0, 0), (.2, 0), (.18, .04), (.04, .12), (.025, .3), (.025, h - .2), (.06, h - .15), (.16, h - .05), (.17, h), (0, h - .03)], 14, x, 0, z)
        cy(s, 'wax', '#f0e8d8', x, h, z, .05, .25, 10); s.m('glow', '#ffb050'); s.ball(x, h + .3, z, .018, 6, sy=2)
    s.post(x, z, .2, h)
    if p: s.light(x, h + .4, z + .1, '#ffa850', p, 5, 'candle')


def urn_(m, x, y, z, s=1., mat='gold', c='#b09050', k=0):
    prof = [[(0, 0), (.07, 0), (.07, .03), (.05, .05), (.11, .16), (.1, .24), (.05, .29), (.07, .31), (.02, .36), (0, .38)],
            [(0, 0), (.08, 0), (.1, .1), (.1, .25), (.08, .28), (.09, .3), (0, .34)],
            [(0, 0), (.06, 0), (.04, .06), (.12, .2), (.06, .3), (.04, .34), (.06, .36), (0, .42)]][k % 3]
    with fine(m): m.m(mat, c); m.lathe([(a * s, b * s) for a, b in prof], 16, x, y, z)


def mortuary():
    W, D, H = 6.4, 7.4, 3.6
    s = interior('mortuary', W, D, H, seed=23, neglect=.1, env='chapel')
    R = s.R_; trav = ('late_travertine', None)
    R.shell({'n': trav, 's': ('late_carved', None), 'e': trav, 'w': trav}, ('late_marble', '#8a7058'), ('plaster', '#6a5040'), {}, cornice=False, skirt=None)
    with R.side('n'), fine(s):
        s.m('late_epitaph'); s.card(W / 2, .9, .02, 4.4, 2.2)
        for sx in (-1, 1): bx(s, 'late_travertine', '#8a6038', W / 2 + sx * 2.2, 0, 0, W / 2 + sx * 2.5, H, .15, skip='b')
        bx(s, 'late_travertine', '#8a6038', W / 2 - 2.5, 3.15, 0, W / 2 + 2.5, 3.35, .2, skip='b')
    with R.side('s'), fine(s):
        bx(s, 'matte', '#120c08', W / 2 - .01, 0, 0, W / 2 + .01, 2.8, .012, bev=-1)
        for sx in (-1, 1):
            bx(s, 'gold', '#b89858', W / 2 + sx * .12 - .02, 1.0, 0, W / 2 + sx * .12 + .02, 1.5, .06)
            bx(s, 'wood', '#4a2a18', W / 2 + sx * 1.3, 0, 0, W / 2 + sx * 1.45, 2.95, .08, skip='b')
        bx(s, 'wood', '#4a2a18', W / 2 - 1.45, 2.8, 0, W / 2 + 1.45, 2.95, .08, skip='b')
        sconce(s, W / 2, 3.15, .5, 5)
    # niches of urns on the side walls
    for k in 'ew':
        with R.side(k):
            for i, x in enumerate((2.0, 5.2)):
                with s.at(x, 0, 0):
                    cabinet_(s, 1.6, .9, .45, ('late_walnut', '#4a2c1c'))
                    s.solid(-.8, 0, .8, .45, .9)
                    for j in range(3): urn_(s, -.5 + j * .5, .9, .22, 1 + .2 * ((i + j) % 2), ['gold', 'marble', 'chrome'][(i + j) % 3], ['#b09050', '#d8d0c8', '#a0a0a8'][(i + j) % 3], i + j)
                    with fine(s):
                        bx(s, 'late_walnut', '#4a2c1c', -.8, 1.7, 0, .8, 1.74, .3, skip='b')
                        for j in range(3): urn_(s, -.5 + j * .5, 1.74, .15, .8, ['ceramic', 'gold', 'wood'][(i + j + 1) % 3], ['#3a4a6a', '#c0a060', '#6a3a20'][(i + j + 1) % 3], j + 1)
            sconce(s, 3.6, 2.2, .5, 5)
    with fine(s):
        for z in (-2, 0, 2): bx(s, 'wood', '#3a2418', -W / 2, H - .25, z - .12, W / 2, H, z + .12, skip='t')
    rug(s, 0, -.2, 3.6, 4.4, 0, 'carpet', '#5a2a20')
    with s.at(0, 0, -1.3, ry=PI): desk_(s, 2.1, 1.0, .78, ('late_walnut', '#5a3420'), ('leather', '#3a2a20'))
    s.solid(-1.05, -1.8, 1.05, -.8, .8)
    with s.at(0, 0, -2.25): exec_chair(s, '#1c1a1a')
    for x in (-.6, .6):
        with s.at(x, 0, -.05, ry=PI), fine(s):
            s.m('leather', '#2a1a14'); soft(s, 0, .38, 0, .52, .1, .5, .03)
            s.m('wood', '#3a2014')
            for sx in (-1, 1):
                s.cbox(sx * .25, 0, .23, .05, .65, .05); s.cbox(sx * .25, 0, -.24, .05, 1.15, .05); s.ball(sx * .25, 1.18, -.24, .04, 8); s.cbox(sx * .27, .63, 0, .06, .04, .52)
            s.cbox(0, 1.05, -.24, .5, .08, .04); s.m('velvet', '#5a1a18'); soft(s, 0, .6, -.24, .44, .45, .05, .02, 1)
    with fine(s):
        with s.at(0, .78, -.88):
            cb(s, 'wood', '#1a1410', 0, 0, 0, .36, .08, .05); art(s, 'nameplate', 0, .04, .3, .07, z=.027)
        papers_(s, 0, .785, -1.35, 3, .15); phone_(s, -.75, .78, -1.5, PI + .4, '#d8d0c0')
        cb(s, 'leather', '#4a1a14', .7, .78, -1.5, .3, .05, .38)
        shade_lamp(s, -.9, .78, -1.05, .45, ('gold', '#b09050'), '#a08050', .14)
        cb(s, 'gold', '#b09050', .25, .78, -1.0, .16, .05, .1)
    urn_(s, .88, .78, -1.0, .9, 'metal', '#8a7a60', 1)
    taper(s, -2.0, -3.1); taper(s, 2.0, -3.1)
    for x in (-2.7, 2.7):
        with fine(s): cb(s, 'late_marble', '#a89880', x, 0, 3.2, .4, 1.0, .4)
        flowers_(s, x, 1.0, 3.2, 1.6); s.solid(x - .2, 3.0, x + .2, 3.4, 1)
    s.light(0, 3.0, -.6, '#ffd0a0', 1.0, 7); s.light(0, 3.0, 2.0, '#ffc890', .6, 6); s.light(-.8, 1.3, -1.0, '#ffb870', .4, 3)
    for x in (-1.2, 1.2): s.light(x, 3.2, -2.9, '#ffc890', .7, 5)
    grid_fill(s, -3, -3.5, 3, 3.5, 2.5, .4, 0, 3.5)
    s.effect('motes', 0, .5, -1, r=2.5)
    A(s, 'start', 0, 2.8, ry=N); A(s, 'door', 0, 3.0, ry=N); A(s, 'donnelly', 0, -2.2, ry=0)
    A(s, 'dude', -.6, -.05, ry=PI); A(s, 'walter', .6, -.05, ry=PI); A(s, 'walterstand', .7, -.45, ry=PI); A(s, 'urns', 2.2, -1.7, ry=E)
    cam(s, 'two', (0, 1.3, -1.75), (0, 1.2, 0), 44)
    cam(s, 'behind', (0, 1.6, 2.4), (0, 1.5, -3), 48)
    cam(s, 'donnelly', (.15, 1.3, -.3), (0, 1.22, -2.2), 34, dof=.6)
    cam(s, 'dude', (-.2, 1.3, -1.4), (-.6, 1.22, -.05), 32, dof=.7)
    cam(s, 'walter', (.2, 1.3, -1.4), (.6, 1.22, -.05), 32, dof=.7)
    cam(s, 'side', (-2.6, 1.5, -.6), (0, 1.1, -1.1), 50)
    cam(s, 'urn', (1.25, 1.15, -.45), (.88, .93, -1.0), 32, dof=.8)
    cam(s, 'wide', (2.6, 2.6, 3.2), (-.5, 1.0, -1.5), 55)
    return s
