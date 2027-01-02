"""pot-chamber: an upstairs palace room with a leaded window over a distant balcony."""
from palace import *

PAPER = ('wallpaper', '#9a8ab4'); WHITE = ('paint', '#e6e0d6'); WOOD = ('wood', '#7a4a30')


def build(B):
    L = B.layout('chamber'); R, Wn, F = L.ROOM, L.WINDOW, L.FAR
    X, Z, H = R['x'], R['z'], R['h']
    m = B.mesh('main', ao=1.5); sh = B.mesh('shell', ao=1.5)
    sh.use('parquet'); floor(sh, -X, -Z, X, Z, 0, 1.5)
    sh.use('plaster', '#e8e0d8'); ceiling(sh, -X, -Z, X, Z, H)
    S = sides(-X, -Z, X, Z)
    wx, wy, ww, wh = Wn['x'], Wn['y0'], Wn['w'], Wn['y1'] - Wn['y0']
    win = hole(wx, wy, ww, wh, 'flat')
    dh = hole(-3 * -1, 0, 2, 3.2, 'flat')  # south wall frame is mirrored
    for k, f in S.items():
        with on(sh, f):
            sh.use(*PAPER); wall(sh, f[4], H, .5, [win] if k == 'n' else [dh] if k == 's' else [])
        with on(m, f):
            gaps = [(2, 4)] if k == 's' else [(wx - ww / 2 - .2, wx + ww / 2 + .2)] if k == 'n' else []
            wainscot(m, -6, 6, 1.3, gaps, 1.2, WHITE)
            if k == 'n': m.use(*WHITE); m.box(wx, 0, .03, ww + .4, wy - .1, .06)
            m.use(*WHITE); run(m, prof_cornice(.45, .35), -6, 6, H - .45)
            for i in range(int(12 / .5)): m.box(-5.75 + i * .5, H - .6, .04, .2, .12, .08, bev=0)
            for x in (-5.8, 5.8): pilaster(m, x, H - .45, .4, .12, mat=WHITE)
    # coffered ceiling
    m.use(*WOOD); coffers(m, -X, -Z, X, Z, H, 6, 6, .22, .25)
    m.use('paint', '#5a6a9a')
    for i in range(6):
        for j in range(6): m.box(-5 + i * 2, H - .02, -5 + j * 2, 1.5, .02, 1.5, bev=0, skip='Y')
    m.use('gold')
    for i in range(1, 6):
        for j in range(1, 6): m.ball(-6 + i * 2, H - .26, -6 + j * 2, .07, 6, sc=(1, .5, 1))

    # the window
    with on(m, S['n']):
        m.use(*WHITE); frame(m, win, .22, .12, steps=2); m.box(wx, wy - .14, -.15, ww + .8, .14, .7, bev=.02)
        m.box(wx, wy + wh + .2, .1, ww + .9, .25, .25, bev=.03)
        leaded(m, wx, wy, ww, wh, -.25, .5)
        m.use('metal', '#2a2a30'); m.box(wx, wy, -.25, .06, wh, .06, bev=0)
        curtains(m, wx, 0, ww + .3, wy + wh, ('velvet', '#8a5a8a'), z=.3, cw=1.1)
        m.use('silk', '#f0ecf4')
        for s in (-1, 1): m.drape(wx + s * (ww / 2 - .1), wy + wh + .1, .12, .5, wh + .1, 4, .04, tie=(.6, .4, s))
        picture(m, 'queen', -3.8, 2.8, 1.0); picture(m, 'flowers0', 3.9, 3.6, .9)
    m.rec('volumes', kind='shaft', pos=(0, 2.6, -6), to=(-1.6, -.5, -2), radius=1.4, radius2=1.7, density=.25, square=True)
    m.light(0, 2.8, -4.5, '#e8f0ff', 14, 12, kind='window')
    m.light(1, 4, 2, '#ffe8d8', 10, 14, kind='lamp', flicker=0, haze=0)

    # door and corridor
    with on(m, S['s']):
        m.use(*WHITE); frame(m, dh, .2, .1, open_bottom=True, steps=2); m.box(3, 3.4, .1, 2.8, .2, .25)
        picture(m, 'land0', -3.5, 2.8, 1.8); picture(m, 'king', -.6, 2.8, 1.0)
        with m.at(1.4, 2.3, 0): sconce(m)
    doors(B, 'door', 2, 3.2, True, -100, mat=('wood', '#6a4030'))
    sh.use('planks', '#6a4a34'); floor(sh, -4.4, 6, -1.6, 9.2); sh.use('plaster', '#b8a898'); ceiling(sh, -4.4, 6, -1.6, 9.2, 3.6)
    for k, f in sides(-4.4, 6.5, -1.6, 9).items():
        if k != 'n':
            with on(sh, f): sh.use('wood', '#6a4a34'); wall(sh, f[4], 3.6, .3)
    with m.at(-3, 2.2, 9, 180): sconce(m, light=True)

    # bed, vanity, side walls
    with m.at(4.6, 0, -3.6, -90): bed(m, 2.6, 2.4, ('paint', '#e8e0d0'), ('silk', '#a898c8'), 3.2, ('silk', '#c8b8e0'))
    with m.at(-5.5, 0, -2, 90):
        cabinet(m, 2.0, .9, .7, WHITE, drawers=2, top=('marble', None))
        m.use('gold'); frame(m, hole(0, 1.2, 1.1, 1.6, 'round'), .1, .06, -.3, steps=2)
        with m.at(-.6, .9, 0): bouquet(m, .5)
        with m.at(.6, .9, 0): candlestick(m)
        bottle(m, .3, .9, .1, .18, '#ff80c0', 0, mat='gloss'); bottle(m, .15, .9, .15, .14, '#80c0ff', 2, mat='gloss')
    mir = B.mesh('mirror', ao=0, mirror={'kind': 'mirror'})
    with mir.at(-5.5, 0, -2, 90): pane(mir, hole(0, 1.2, 1.1, 1.6, 'round'), -.3, mat='mirror')
    with on(m, S['w']):
        picture(m, 'land1', 3.8, 2.9, 1.6); hanging(m, 'tapestry', -4.3, 4.2, 1.8)
        with m.at(-1.6, 2.4, 0): sconce(m)
    with on(m, S['e']):
        picture(m, 'prince', 4.6, 3.0, 1.0)
        with m.at(.2, 0, .25): bookcase(m, 1.6, 2.6, .4, WHITE, real=3, pal=PASTEL, names=('books2', 'books3'))
    with m.at(5.3, 0, 5.3): plant(m, 1.6, '#e8e4dc')
    with m.at(-5.3, 0, 5.3): plant(m, 1.4, '#e8e4dc')
    rug(m, 'rug2', 0, 0, 6.5, 6.5, tint=(.62, .58, .66))
    with m.at(0, H - .2, 0): chandelier(m, .8, 1.0, 8, ('gold', None), 2, 0, True)

    # outside: our own facade, the court below and the far balcony
    o = B.mesh('outside', ao=0, ground=None, noEdges=True)
    with o.at(0, 0, -6.5, 180):
        o.use(*STONE); wall(o, 40, 30, .05, [hole(-wx, wy, ww, wh, 'flat')], y=-16, back=False)
        o.use(*TRIM); frame(o, hole(-wx, wy, ww, wh, 'flat'), .3, .15, steps=2); o.box(0, wy - .3, .1, ww + 1.2, .25, .3)
        run(o, prof_band(.5, .3), -20, 20, -1.5); run(o, prof_cornice(1, .6), -20, 20, 6.5)
        for x in (-14, -8, 8, 14):
            for y in (.8, -6, -12): blind_window(o, x, y, 2, 3.6)
    fx, fy, fz = F['x'], F['y'], F['z']
    # far wing faces +Z (toward us)
    with o.at(fx, -16, fz - 2.5):
        facade(o, 44, 30, 8, 5, depth=10)
    o.use(*TRIM); o.span(fx - 5, fy - .5, fz - 2.6, fx + 4, fy, fz + 1.8, bev=.05)
    o.span(fx - 4.6, fy - 1.2, fz - 2.6, fx + 3.6, fy - .5, fz + 1.4, bev=.05, taper=1.0)
    for i in range(5): o.box(fx - 4 + i * 1.9, fy - 2.6, fz - 1.6, .5, 1.5, 1.6, bev=.05, taper=(1, 1.6))
    gothic_rail(o, (fx - 4.85, fy, fz + 1.65), (fx + 3.85, fy, fz + 1.65)); gothic_rail(o, (fx - 4.85, fy, fz - 2.5), (fx - 4.85, fy, fz + 1.65)); gothic_rail(o, (fx + 3.85, fy, fz + 1.65), (fx + 3.85, fy, fz - 2.5))
    with o.at(fx - 1, fy, fz - 2.4):
        P = hole(0, 0, 2.6, 4.2, 'point'); o.use(*TRIM); frame(o, P, .3, .4, open_bottom=True, steps=2); pane(o, P, .3, mat='matte', tint='#2a2420')
    o.use('paving'); floor(o, -60, -60, 60, -6, -16, 20)
    with o.at(-22, -16, -16, 90): facade(o, 24, 26, 4, 4, cheap=True)
    tower(o, fx + 16, -16, fz - 6, 4, 40, STONE, ROOF, 16); tower(o, fx - 20, -16, fz - 8, 4.5, 36, STONE, ROOF, 16)
    tower(o, 30, -16, -60, 6, 50, STONE, ROOF, 22)
    for i in range(6): o.put('nature/cypress', -14 + i * 7, -16, -18, 0, 1.0)
