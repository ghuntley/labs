"""Treehorn's modernist beach house."""
from lk import *

CON = ('late_concrete', '#b8b0a4')
TEAK = ('late_teak', '#8a5a34')
HIDE = ('leather', '#a8643a')


def bench(s, x0, z0, x1, z1, back, y=0):
    """Built-in leather seating on a concrete plinth. back: 'n','s','e','w'."""
    bx(s, *CON, x0, y, z0, x1, y + .22, z1, skip='d')
    t = .25
    B = {'n': (x0, z0, x1, z0 + t), 's': (x0, z1 - t, x1, z1), 'w': (x0, z0, x0 + t, z1), 'e': (x1 - t, z0, x1, z1)}[back]
    bx(s, *CON, B[0], y, B[1], B[2], y + .85, B[3], skip='d')
    alongx = back in 'ns'; L = (x1 - x0) if alongx else (z1 - z0); n = max(1, round(L / 1.1)); c = L / n
    with fine(s):
        s.m(*HIDE)
        for i in range(n):
            if alongx:
                cx = x0 + c * (i + .5); sz = 1 if back == 'n' else -1; bz = z0 + t if back == 'n' else z1 - t; d = (z1 - z0) - t
                soft(s, cx, y + .22, bz + sz * d / 2, c - .02, .2, d, .07)
                with s.at(cx, y + .38, bz + sz * .12, rx=-sz * .2): soft(s, 0, 0, 0, c - .03, .5, .2, .08)
            else:
                cz = z0 + c * (i + .5); sx = 1 if back == 'w' else -1; bxx = x0 + t if back == 'w' else x1 - t; d = (x1 - x0) - t
                soft(s, bxx + sx * d / 2, y + .22, cz, d, .2, c - .02, .07)
                with s.at(bxx + sx * .12, y + .38, cz, rz=sx * .2): soft(s, 0, 0, 0, .2, .5, c - .03, .08)
    s.solid(x0, z0, x1, z1, .8)


def coffer(s, x0, z0, x1, z1, H, step=1.6):
    """Triangulated timber coffers."""
    s.m('late_walnut', '#4a3020'); flat(s, x0, z0, x1, z1, H, True)
    nx, nz = round((x1 - x0) / step), round((z1 - z0) / step); dx, dz = (x1 - x0) / nx, (z1 - z0) / nz
    with cheap(s):
        s.m(*TEAK); y = H - .18
        for i in range(nx + 1): s.box(x0 + i * dx - .06, H - .32, z0, x0 + i * dx + .06, H, z1, skip='t')
        for j in range(nz + 1): s.box(x0, H - .32, z0 + j * dz - .06, x1, H, z0 + j * dz + .06, skip='t')
        for i in range(nx):
            for j in range(nz):
                a, b = x0 + i * dx, z0 + j * dz
                s.beam((a, y, b), (a + dx, y, b + dz), .08, .2); s.beam((a + dx, y, b), (a, y, b + dz), .08, .2)
        for i in range(1, nx):
            for j in range(1, nz):
                if (i + j) % 2 == 0: cy(s, 'glow', '#c89860', x0 + i * dx, H - .335, z0 + j * dz, .05, .015, 8)


def beachhouse():
    W, D, H = 20, 18, 5.2
    s = interior('beachhouse', W, D, H, seed=17, view='beach', neglect=.08, viewY=-3)
    s.sub = 1.0
    R = s.R_
    # floor with a hole for the pool (x -8..2, z 3..7.5)
    px0, pz0, px1, pz1 = -8, 3.2, 1.5, 7.6
    tx, tz, ty = -3.2, -4.1, .45
    wx0, wz0, wx1, wz1 = tx - .78, tz - .43, tx + .78, tz + .43  # a hidden well under the glass table, for the camera
    s.m('late_concrete', '#a8a094')
    flat(s, -10, -9, 10, wz0); flat(s, -10, wz1, 10, pz0); flat(s, -10, wz0, wx0, wz1); flat(s, wx1, wz0, 10, wz1)
    flat(s, -10, pz1, 10, 9); flat(s, -10, pz0, px0, pz1); flat(s, px1, pz0, 10, pz1)
    s.m('late_pool')
    flat(s, px0, pz0, px1, pz1, -1.4)
    s.face([(px0, -1.4, pz0), (px1, -1.4, pz0), (px1, 0, pz0), (px0, 0, pz0)], (0, 0, 1)); s.face([(px0, -1.4, pz1), (px1, -1.4, pz1), (px1, 0, pz1), (px0, 0, pz1)], (0, 0, -1))
    s.face([(px0, -1.4, pz0), (px0, -1.4, pz1), (px0, 0, pz1), (px0, 0, pz0)], (1, 0, 0)); s.face([(px1, -1.4, pz0), (px1, -1.4, pz1), (px1, 0, pz1), (px1, 0, pz0)], (-1, 0, 0))
    with fine(s):
        s.m('dimglow', '#1a6a80'); flat(s, px0, pz0, px1, pz1, -1.38)
        for x in (-6, -3, 0): cy(s, 'glow', '#40c0e0', x, -.8, pz0 + .01, .12, .02, 10)
        for a in ((px0 - .3, pz0 - .3, px1 + .3, pz0), (px0 - .3, pz1, px1 + .3, pz1 + .3), (px0 - .3, pz0, px0, pz1), (px1, pz0, px1 + .3, pz1)): bx(s, 'late_concrete', '#c8c0b4', a[0], 0, a[1], a[2], .04, a[3], skip='d')
    s.solid(px0, pz0, px1, pz1, .5)
    s.extra['pool'] = [px0, pz0, px1, pz1, -.12]
    for x in (-6, -1): s.light(x, .6, 5.4, '#40c0e8', .9, 8)
    # shell: concrete north and east, glass west and south
    ops = {'w': [dict(x=9, y=0, w=17, h=4.6, fit='none')], 's': [dict(x=10, y=0, w=19, h=4.6, fit='none')]}
    R.shell(CON, None, None, ops, th=.4, skirt=None, cornice=False)
    for k in 'ws':
        with R.side(k): glazing(s, ops[k][0], frame='#2a2622', cols=8, f=.06, light=0)
    coffer(s, -10, -9, 10, 9, H)
    # planted bed inside the west glass
    bx(s, *CON, -10, 0, -8, -8.6, .5, 2, skip='d'); s.m('soil'); flat(s, -9.95, -7.9, -8.7, 1.9, .51); s.solid(-10, -8, -8.6, 2, .6)
    for i, z in enumerate(np.arange(-7.3, 1.8, 1.3)):
        plant_(s, -9.3 + (i % 2) * .2, .5, z, 1.5 + (i % 3) * .3, ['banana', 'palm', 'broad'][i % 3], None)
    for z in (-6, -2.5, 1): s.light(-9.2, .8, z, '#a0e0a0', .5, 5)
    # conversation pit: x -6..1, z -6..0
    bench(s, -6.5, -6.5, 1.0, -5.5, 'n'); bench(s, -6.5, -5.5, -5.5, -.5, 'w'); bench(s, 0, -5.5, 1.0, -2.6, 'e')
    s.m('carpet', '#c8b8a0')
    flat(s, -5.5, -5.5, 0, wz0, .012); flat(s, -5.5, wz1, 0, -.5, .012); flat(s, -5.5, wz0, wx0, wz1, .012); flat(s, wx1, wz0, 0, wz1, .012)
    with s.part('rug'): s.m('carpet', '#c8b8a0'); flat(s, wx0, wz0, wx1, wz1, .012)
    with fine(s):
        # upper tier behind
        bx(s, *CON, -7.5, 0, -7.6, 2, .9, -6.5, skip='d'); s.m(*HIDE)
        for i in range(7): soft(s, -6.8 + i * 1.3, .9, -7.0, 1.26, .18, .9, .07)
        for x, c in ((-4.8, '#d8c8a8'), (-1.0, '#6a4a3a'), (-3.6, '#8a7a60')):
            with s.at(x, .45, -5.95, rx=-.3, ry=.3): s.m('linen', c); soft(s, 0, 0, 0, .45, .4, .14, .06)
        # leather ottoman
        s.m(*HIDE); soft(s, -1.2, .1, -1.6, 1.2, .3, .8, .08); bx(s, *CON, -1.7, 0, -1.9, -.7, .1, -1.3)
    s.solid(-7.5, -7.6, 2, -6.5, 1); s.solid(-1.8, -2.0, -.6, -1.2, .4)
    # glass coffee table at (-3.2, -4.0): open beneath for the camera
    with fine(s):
        for sx in (-1, 1):
            for sz in (-1, 1): bx(s, 'chrome', '#c8c8c8', tx + sx * .8 - .02, 0, tz + sz * .45 - .02, tx + sx * .8 + .02, ty, tz + sz * .45 + .02)
        for sz in (-1, 1): bx(s, 'chrome', '#c8c8c8', tx - .8, ty - .03, tz + sz * .45 - .015, tx + .8, ty, tz + sz * .45 + .015)
        for sx in (-1, 1): bx(s, 'chrome', '#c8c8c8', tx + sx * .8 - .015, ty - .03, tz - .45, tx + sx * .8 + .015, ty, tz + .45)
        s.m('clear'); flat(s, tx - .85, tz - .5, tx + .85, tz + .5, ty + .01)
        s.m('gloss', '#6a9a90')
        for sz in (-1, 1): s.box(tx - .85, ty, tz + sz * .5 - .006, tx + .85, ty + .015, tz + sz * .5 + .006, bev=-1)
        for sx in (-1, 1): s.box(tx + sx * .85 - .006, ty, tz - .5, tx + sx * .85 + .006, ty + .015, tz + .5, bev=-1)
        s.m('ceramic', '#e8e0d0'); s.lathe([(0, 0), (.06, 0), (.16, .07), (.15, .075), (0, .02)], 16, tx + .6, ty + .015, tz + .25)
    s.solid(tx - .85, tz - .5, tx + .85, tz + .5, .45)
    s.extra['table'] = [tx, ty, tz]
    # north-east: cabinetry, bar and the raking stair
    with s.at(6.2, 0, -9): cabinet_(s, 7.4, .95, .6, TEAK, CON, doors=10, knob=('chrome', '#c0c0c0'))
    s.solid(2.5, -9, 10, -8.4, 1)
    # stair climbs toward +X along the north wall, in front of... keep the bar clear: stair on the east wall
    with s.at(9.2, 0, 3.5), fine(s):  # climbs toward -Z from z=3.5
        n, rise, run = 16, .19, .3
        s.m(*CON)
        for i in range(n): s.box(-.7, i * rise, -(i + 1) * run, .8, (i + 1) * rise, -i * run)
        s.extrude_x([(0, 0), (0, 1.0), (-n * run, n * rise + 1.0), (-n * run, 0)], -.95, -.7)
        s.m('chrome', '#c0c0c0'); s.rod((-.82, 1.08, 0), (-.82, n * rise + 1.08, -n * run), .025, 8)
        bx(s, *CON, -.95, n * rise - .3, -n * run - 2.5, .8, n * rise, -n * run)
        bx(s, *CON, -.95, n * rise, -n * run - 2.5, -.7, n * rise + 1.0, -n * run)
        bx(s, 'matte', '#0c0a08', .78, n * rise, -n * run - 2.0, .8, n * rise + 2.0, -n * run - .6)
    s.floor(8.5, 3.5, 10, 3.5 - 4.8, 0, 3.04); s.floor(8.5, -3.8, 10, -1.3, 3.04)
    s.solid(8.25, -3.8, 8.5, 3.5, 3); s.solid(8.5, -3.8, 10, -1.3, 3)
    # bar cart before the cabinets
    bxp, bzp = 4.6, -7.3
    with s.at(bxp, 0, bzp), fine(s):
        s.m(*TEAK); soft(s, 0, .86, 0, 1.6, .04, .6, .015, 1); soft(s, 0, .3, 0, 1.3, .03, .45, .01, 1)
        s.m('chrome', '#d0d0d0')
        for sx in (-1, 1):
            for sz in (-1, 1): s.rod((sx * .85, 0, sz * .38), (sx * .6, .86, sz * .2), .015, 6)
        bottles_(s, -.7, .1, .9, -.12, .12)
        s.m('chrome', '#d0d0d0'); s.lathe([(0, 0), (.09, 0), (.12, .2), (.11, .2)], 14, .25, .9, -.12)
        for i in range(3): cy(s, 'clear', None, .5 + (i % 2) * .12, .9, -.15 + i * .08, .04, .1, 10)
        bottles_(s, -.5, .5, .33, 0, .16)
    s.solid(bxp - .8, bzp - .3, bxp + .8, bzp + .3, .9)
    phone_(s, 6.6, .95, -8.7, .2, '#e8e0d0')
    with fine(s):
        # pin lights in the concrete
        r = random.Random(3)
        for i in range(26): s.m('glow', '#c8a070'); s.ball(r.uniform(2.5, 9.8), r.uniform(1.6, 4.6), -8.99, .018, 6)
        # shelves of tapes under the stair landing
    with s.at(10, 0, -6.2, ry=W_), fine(s):
        cabinet_(s, 3.0, .8, .5, TEAK, CON, knob=('chrome', '#c0c0c0'))
        for j in range(2):
            bx(s, *TEAK, -1.4, 1.3 + j * .5, 0, 1.4, 1.34 + j * .5, .25, skip='b'); art(s, 'vhs', 0, 1.34 + j * .5 + .11, 2.6, .22, z=.15)
    s.solid(9.5, -7.7, 10, -4.7, 1)
    with R.side('n'):
        art(s, 'abstract', 3.2 + 4, 2.9, 2.6, 2.0, z=.03, frame='metal', fc='#222222', f=.03)
        art(s, 'poster_flex', 17.6, 2.2, .8, frame='gold', f=.04); art(s, 'poster_fury', 18.8, 2.2, .8, frame='gold', f=.04)
    # sculpture and lounge by the pool
    with s.at(4.5, 0, 1.5), fine(s):
        cb(s, *CON, 0, 0, 0, .6, 1.0, .6)
        s.m('gold', '#b08040'); s.tube([(.25 * math.cos(a * 1.0) * (1 - a / 14), 1.0 + a * .09, .25 * math.sin(a) * (1 - a / 14)) for a in np.linspace(0, 11, 40)], .05, 8, caps=True)
    s.solid(4.2, 1.2, 4.8, 1.8, 1.2)
    model(s, 'late_lounge', 5.5, 0, 5.5, -2.2); model(s, 'late_ottoman', 4.6, 0, 4.9, -2.2, .8)
    s.solid(5.0, 5.0, 6.0, 6.0, 1)
    plant_(s, 7.5, 0, 7.8, 2.0, 'banana', ('late_concrete', '#c8c0b4')); plant_(s, -9.2, 0, 8.3, 1.8, 'palm', ('late_concrete', '#c8c0b4')); plant_(s, 2.2, 0, -8.4, 1.4, 'broad', ('ceramic', '#d8d0c0'))
    with fine(s):  # a low fire trough
        bx(s, *CON, -5, 0, 1.0, -1.5, .45, 1.7, skip='d'); bx(s, 'matte', '#111111', -4.8, .45, 1.15, -1.7, .46, 1.55, skip='d')
    s.solid(-5, 1.0, -1.5, 1.7, .5); s.effect('fire', -3.2, .45, 1.35, s=.8); s.light(-3.2, 1.0, 1.35, '#ff9040', .7, 6, 'fire')
    # entrance on the east, south of the stair
    for (x, z, p) in ((-3, -3.5, 1.1), (-5, -1, .6), (4.6, -6.8, 1.1), (7, -8, .6), (8.5, 0, .7), (5, 5, .7), (3, -2, .6), (-3, -7, .5)): s.light(x, 3.6, z, '#ffc890', p, 9)
    grid_fill(s, -9, -8, 9, 8, 3, .35, 0, 6, 10)
    s.meta['probe'] = [-2, 1.6, -2]
    s.light(-3.2, 2.5, -4.1, '#ffc890', .5, 6, ch=1)
    s.effect('shaft', -3.2, 4.8, -4.6, d=[0, -1, 0], len=4.6, w=1.0, i=.035)

    A(s, 'start', 7.2, 6.5, 0, 0); A(s, 'enter', 6.5, 4.0, 0, -2); A(s, 'enter2', 7.3, 4.8, 0, -2)
    A(s, 'dude', -3.2, -5.85, ry=0, y=-.02); A(s, 'dudestand', -2.0, -5.0, ry=0); A(s, 'pit', -1.0, -.2, -3, -4)
    A(s, 'host', -1.6, -3.0, -3.2, -5.85); A(s, 'host2', -4.6, -2.6, -3.2, -5.85); A(s, 'give', -2.3, -4.75, -3.2, -5.85)
    A(s, 'bar', bxp, bzp - .75, ry=0); A(s, 'barfront', bxp + .1, bzp + .75, ry=N); A(s, 'pad', bxp + .25, bzp + .12, ry=0, y=.9)
    A(s, 'phone', 6.6, -7.9, ry=N); A(s, 'stairfoot', 9.2, 4.1, ry=N); A(s, 'stairtop', 9.2, -2.2, ry=N, y=3.04)
    A(s, 'thug1', -.6, -3.3, -3.2, -5.85); A(s, 'thug2', -2.5, -2.5, -3.2, -5.85)
    A(s, 'fall', tx + .4, tz - .05, ry=-PI / 2 + .15, y=ty + .02); A(s, 'way1', 2.5, -1.0, ry=W_); A(s, 'way2', 3.5, -5.5, ry=N)
    cam(s, 'establish', (-7.5, 1.3, 8.6), (-1.5, 1.4, -5), 55)
    cam(s, 'wide', (3.5, 2.6, 1.5), (-3, .8, -4.5), 55)
    cam(s, 'dude', (-2.5, 1.25, -3.6), (-3.2, 1.1, -5.85), 36, dof=.6)
    cam(s, 'dudeclose', (-2.9, 1.2, -4.5), (-3.2, 1.18, -5.85), 30, dof=.8)
    cam(s, 'host', (-3.0, 1.2, -5.3), (-1.6, 1.55, -3.0), 40, dof=.6)
    cam(s, 'host2', (-3.3, 1.2, -5.3), (-4.6, 1.55, -2.6), 40, dof=.6)
    cam(s, 'two', (-.2, 1.6, .6), (-2.6, 1.0, -4.6), 45)
    cam(s, 'bar', (3.2, 1.6, -3.6), (4.8, 1.3, -7.8), 45)
    cam(s, 'pad', (bxp + .25, 1.45, bzp + .55), (bxp + .25, .9, bzp + .12), 40, dof=.7)
    cam(s, 'sneak', (bxp - .6, 1.3, bzp - .9), (bxp + .1, 1.5, bzp + .75), 42, dof=.6)
    cam(s, 'stair', (4.0, 1.5, 2.5), (9.2, 2.2, -.5), 50)
    cam(s, 'trio', (-3.1, .95, -5.6), (-1.6, 1.75, -3.0), 50)
    cam(s, 'under', (tx - .1, -.45, tz + .2), (tx - .3, ty + .1, tz - .02), 62, dof=0)
    return s
