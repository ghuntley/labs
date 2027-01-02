"""Postcard London folded into one street. The road runs north along Z to the Thames, with the clock tower across the water
and Tower Bridge downstream. A square with a column and sentries lies north-west, stucco hotels north-east, and the high
street and the A1 run south."""
from _south_sights import *
from bridge import cathedral

RX, FX = 6.4, 11.0      # kerb and building line
R0, R1 = -82, -165      # near and far banks


def west(s, z0, x=-FX): return s.at(x, 0, z0, ry=H90)    # runs toward -Z from z0
def east(s, z0, x=FX): return s.at(x, 0, z0, ry=-H90)    # runs toward +Z from z0


def build():
    s = city('london', 520, (-44, R0 + 1, 30, 84), 131, ('asphalt', 'paving', 'gravel', 'grass'), n=129, neglect=.35, hills=4, season='summer', street=0)
    r = random.Random(5)
    s.shape(lambda x, z: -8 * ((z < R0 + 3) & (z > R1 - 3)))
    s.water.append(dict(r=[-700, R1, 700, R0], y=-3.5, c='#3a4038', flow=[.5, 0], wave=.1))
    with fine(s, 0):
        s.m('stone', '#8a8478'); s.box(-600, -9, R0 - .5, 600, 1.05, R0 + .1, skip='d'); s.box(-600, -9, R1 - .1, 600, .8, R1 + .5, skip='d'); s.box(-600, -9, R1 - 12, 600, 0, R1, skip='d')
        s.m('stone', '#a8a294'); s.box(-600, 1.05, R0 - .6, 600, 1.2, R0 + .2)
        s.m('asphalt'); F(s, -700, R0, 700, 700, -.03); F(s, -700, -700, 700, R1, -.03)

    # ---- road and pavements. An embankment road crosses at z=-70.
    EZ0, EZ1 = -74, -64
    kerb(s, -200, R0, 200, EZ0)
    kerb(s, -60, EZ1, -RX, -22); kerb(s, -RX - 5, -22, -RX, 200); kerb(s, RX, EZ1, RX + 5, 200); kerb(s, RX + 5, 22, RX + 8, 62)
    s.m('paving'); F(s, -200, EZ1, -60, EZ1 + 5, .1); F(s, RX + 5, EZ1, 200, EZ1 + 5, .1)
    for x in (-3.2, 3.2): dashes(s, x, EZ1 + 2, -16, on=2, off=5); dashes(s, x, 16, 200, on=2, off=5)
    for x in (-.12, .12): paintline(s, x - .05, EZ1 + 2, x + .05, -16); paintline(s, x - .05, 16, x + .05, 200)
    zebra(s, -RX, RX, 0, 3.4)
    for sg in (-1, 1):
        yellows(s, sg * (RX - .35), EZ1 + 1, -16); yellows(s, sg * (RX - .35), 16, 90)
        for z in (-2.2, 2.2): belisha(s, sg * (RX + .4), z)
    for x in np.arange(-200, 200, 9): paintline(s, x, -69.06, x + 3, -68.94)
    with s.at(4.8, .015, 30, rx=-H90): text(s, 'A1', 0, 0, 0, 2.2, 2.2, 'matte', '#d8d8d0', bold=.05)
    with s.at(-4.8, .015, 50, ry=PI, rx=-H90): text(s, 'A1', 0, 0, 0, 2.2, 2.2, 'matte', '#d8d8d0', bold=.05)

    # ---- across the water
    riverwall(s, -300, 220, R1 + .5)
    with s.at(16, 0, R1 - 14, ry=.35): bigben(s, .82, (0, 3))
    with s.at(23, 0, R1 - 12): westminster(s, 150, 21, 72)
    with s.at(-95, -3.5, (R0 + R1) / 2, ry=H90): towerbridge2(s, .6, (0, 3))
    with s.at(-52, 0, R1 - 8): riverfront(s, 58, 18, 16, 3, ('stone', '#b0a48e'))
    with s.at(-84, 0, R1 - 10): riverfront(s, 30, 22, 16, 6, ('stockbrick', '#a88a68'), 1)
    for i, (x, L, H, mat, kind) in enumerate(((-128, 40, 20, ('stone', '#b4ac9c'), 0), (-160, 30, 24, ('brick', '#8a5a48'), 1), (-200, 38, 22, ('stockbrick', '#a08868'), 1),
                                              (-240, 38, 18, ('stone', '#b8b0a0'), 0), (-290, 46, 22, ('brick', '#7a5448'), 1))):
        with s.at(x, 0, R1 - 10 - (i % 2) * 3): riverfront(s, L, H, 16, 10 + i, mat, kind, i < 2)
    with s.at(-250, 0, -270, ry=.9): cathedral(s, 1.1)
    with s.at(62, -3.5, -148, ry=.1): launch_(s, 22, 5.5)
    with s.at(-150, -3.5, -128, ry=-.2): launch_(s, 24, 6, '#e8e4d8', '#8a1c1c')
    skyline(s, 0, -60, 260, 330, 40, 3, 15, 45)

    # ---- the square to the north-west
    with s.at(-30, 0, -44, sc=.8):
        column_(s, 34)
        M(s, PALE); s.box(-6, 0, -6, 6, .5, 6, skip='d')
        for a in range(4):
            with s.at(ry=a * H90 + PI / 4):
                with s.at(0, 0, 7.2): lion(s)
    s.solid(-35, -49, -25, -39, 5)
    with s.at(-19, 0, -30): fountain(s, 3.6)
    # palace front with sentries
    with west(s, -20, -52): frontage(s, 44, 17, 16, ('stone', '#c8bca8'), 7, 6, 0)
    flag(s, -58, 18, -42, 9)
    with fine(s, 0):
        railing(s, [(-44, -62), (-44, -46)], .12, 2.4, .22); railing(s, [(-44, -38), (-44, -22)], .12, 2.4, .22)
        for z in (-46, -38): M(s, PALE); B(s, -44, 0, z, 1.1, 3.4, 1.1); s.m('gold', '#c8a040'); s.ball(-44, 3.7, z, .35, 8)
        s.m('gravel'); F(s, -52, -64, -44, -22, .13)
    s.solid(-45, -64, -43.9, -22, 2.5)
    for z in (-48.5, -35.5):
        with s.at(-43, .12, z, ry=E): sentrybox(s)
    with s.at(-11, 0, -20, ry=PI): frontage(s, 50, 14, 12, PALE, 9, 6, 1)
    s.solid(-60, -20, -11, -8, 14)
    for x in (-14, -26, -38): gaslamp(s, x, -63.4)
    for x in (-70, -12, 12, 30): gaslamp(s, x, R0 + .8, .12, abs(x) < 20)
    s.put('parkbench', -24, R0 + 1.6, N, dy=.12); s.put('parkbench', 22, R0 + 1.6, N, dy=.12)
    # souvenir stall and a postcard spinner
    s.put('flowerstall', -10, -57, E, dy=.12)
    with s.at(-9.5, .12, -40), fine(s, 0):
        s.m('metal', '#333333'); s.cyl(0, 0, 0, .03, 1.8, 6); s.cyl(0, 0, 0, .25, .03, 8)
        for k in range(4):
            with s.at(ry=k * H90):
                for j in range(5): art(s, ('london', 'castle', 'sunset', 'harbour', 'glen')[(j + k) % 5], 0, .7 + j * .22, .26, .18, .15)
    s.post(-9.5, -40, .3, 1.8)
    for i in range(22): s.prop('s_pigeon', -15 + r.uniform(-2.5, 2.5), .12, -52 + r.uniform(-2.5, 2.5), r.uniform(0, 6.28), 1.25, solid=False)
    for x in (-140, -160, 45, 60): s.tree('sycamore', x, R0 + 3, .8, .12, False)

    # ---- west side going south
    with west(s, 14): georgian(s, 4, 5.5, 4, 12, 21, 0, .25, '#e8e0cc', full=True, porch=True)
    with west(s, 14): streetsign(s, 'CARLISLE PLACE', 'SW1', 20.6, 3.9)
    with west(s, 60): shoprow(s, 46, 22, [('SOUVENIRS', '#1c3a8a', '#ffffff'), ('THE CROWN', '#1c3a2a', '#e8c860'), ('CAPITAL LETS', '#1c5a3a', '#f4f0e0'), ('OFF LICENCE', '#8a1a1a', '#f8e0a0'),
                                          ('CAFE ROMA', '#c88a2a', '#2a1a0a'), ('NEWSAGENT', '#1c3a7a', '#ffffff'), ('CHEMIST', '#1a6a4a', '#ffffff')], 4, 0, n=7)
    with west(s, 80): georgian(s, 4, 5, 4, 12, 23, 0, .3, '#d8ccb0', ('brick', (.9, .85, .8)))
    with west(s, 80): streetsign(s, 'HOLLOWAY ROAD', 'N7', 18.5, 3.9)
    with west(s, 200): shoprow(s, 120, 24, (), 4, 1)
    # tube entrance on the west pavement
    with s.at(-9.6, .12, -14), fine(s, 0):
        s.m('matte', '#151515'); F(s, -.9, -2, .9, 2, .01)
        for i in range(8): s.m('stone', '#77736a'); F(s, -.9, 1.7 - i * .3, .9, 1.8 - i * .3, .015)
        s.m('metal', '#1c2a50')
        for sx in (-.95, .95): s.box(sx - .04, 1.0, -2, sx + .04, 1.06, 2); [s.box(sx - .03, 0, z, sx + .03, 1.0, z + .06) for z in (-2, -1, 0, 1, 1.94)]
        s.box(-.95, 1.0, -2.04, .95, 1.06, -1.96); s.cyl(.95, 0, 2, .05, 3.4, 6)
        with s.at(.95, 0, 2, ry=H90): roundel(s, 0, 3.7, 0, .55)
    s.solid(-10.6, -16, -8.6, -12, 1.1)

    # ---- east side: stucco hotels, then shops, then the A1
    with east(s, -58): georgian(s, 4, 6, 4, 12, 31, 0, .3, '#ece6d6', full=True, porch=True)
    with east(s, -34):  # the hotel, door at z=-30
        georgian(s, 2, 6, 5, 12, 32, 0, .5, '#f0eadc', full=True, porch=True, rail=False)
        with fine(s):
            s.m('stone', '#e4dcc8'); s.box(.2, 3.5, 0, 6.8, 4.3, 2.6); s.box(.1, 4.3, 0, 6.9, 4.45, 2.7)
            for x in (.6, 2.6, 4.4, 6.4): pillar(s, x, 2.2, 3.5, .22, ('stone', '#e4dcc8'))
            text(s, 'GRAND HOTEL', 3.5, 3.9, 2.61, .45, 6, 'matte', '#a8802a', bold=.04)
            s.m('render', '#f0eadc'); Q(s, 0, 0, 7, 3.5, .045); s.m('window', '#20262c'); Q(s, 5.2, 1.0, 6.2, 2.9, .05); Q(s, .8, 1.0, 1.8, 2.9, .05); s.m('gloss', '#101418'); Q(s, 2.7, .3, 4.3, 3.1, .06); s.m('lamp', '#ffc080'); Q(s, 2.9, 1.3, 3.4, 2.8, .07); Q(s, 3.6, 1.3, 4.1, 2.8, .07)
            s.m('stone', '#b8b2a4'); s.box(2.4, 0, 0, 4.6, .3, 1.2, skip='bd'); s.m('redcarpet'); F(s, 2.9, 0, 4.1, 1.2, .31); F(s, 2.9, 1.2, 4.1, 3.4, .13)
            railing(s, [(.2, 2.6), (6.8, 2.6)], 4.45, .9, .25, spikes=False)
            for x in (1.6, 5.4): s.m('stone', '#8a8478'); B(s, x, 0, 2.2, .6, .6, .6); s.m('matte', '#2e4a2a'); s.ball(x, 1.1, 2.2, .45, 8, sy=1.3)
            with s.at(3.5, 4.4, 2.5, ry=H90): flag(s, 0, 0, 0, 4)
        for x in (.6, 2.6, 4.4, 6.4): s.post(x, 2.2, .25)
        s.solid(0, 0, 12, .4, 10)
    with east(s, -22): georgian(s, 3, 6, 4, 12, 33, 0, .3, '#e4dcc8', full=True, porch=True)
    with east(s, -22): streetsign(s, 'BELGRAVE ROAD', 'SW1', 1.4, 3.9)
    with east(s, -4): shoprow(s, 26, 34, [('MINICABS', '#e0a010', '#1a1a1a'), ('FISH & CHIPS', '#e8e0c8', '#1c3a7a'), ('BOOKMAKER', '#1c3a8a', '#ffffff'), ('LAUNDERETTE', '#2a7aa8', '#ffffff')], 4, 0, ('brick', None), 4)
    with east(s, 25, FX + 3): mansion(s, 30, 4, 35, 0, door=4)
    with east(s, 25, FX + 3):
        tolet(s, 17.5, 4.6, .6); tolet(s, 8, 7.9, .6); streetsign(s, 'ARCHWAY ROAD', 'N19', 11.6, 3.0)
        with fine(s, 0):
            railing(s, [(0, 1.4), (13.5, 1.4)], .12, 1.0, .25); railing(s, [(16.5, 1.4), (30, 1.4)], .12, 1.0, .25)
            decal(s, 'grime', 15, .5, 30, 1, .7, .36)
        s.solid(0, 0, 13.5, 1.4, 1); s.solid(16.5, 0, 30, 1.4, 1)
    with east(s, 25, FX + 3), s.at(0, 0, 0, ry=-H90), fine(s, 0):
        for f in range(4):
            for i in range(4): window_(s, -12 + i * 3.4, f * 3.3 + 1, 1.4, 1.9, r, .2, lod=1)
    guardrail(s, (RX + .35, 24), (RX + .35, 56))
    with s.at(RX + .8, .12, 58, ry=-.3): roadsign(s, 'A1\nTHE NORTH\nEdinburgh 410')
    with s.at(-RX - .8, .12, 20, ry=PI + .3): roadsign(s, 'A1\nCentral London\nThe City', '#1c6a3a')
    with east(s, 62): shoprow(s, 26, 36, (), 3, 0, ('brick', None))
    with east(s, 88): shoprow(s, 110, 37, (), 4, 1)

    # ---- the City's towers
    for i, (x, z, w, h, c) in enumerate(((70, 40, 26, 110, '#3a5a7a'), (95, 90, 30, 80, '#4a6a78'), (40, 250, 30, 120, '#3a5070'), (-40, 260, 26, 90, '#5a6a7a'), (130, -10, 24, 130, '#2a4a6a'), (330, 60, 40, 170, '#6a7a8a'), (-120, 120, 24, 80, '#4a5a6a'))):
        glassblock(s, x, z, w, w, h, c, i, i == 5)
    with s.at(60, 0, 110), fine(s, 0):  # an inside-out tower with its pipes showing
        s.m('metal', '#9aa0a8'); s.box(-12, 0, -12, 12, 70, 12, skip='d')
        for i in range(6): s.cyl(-13, 0, -10 + i * 4, 1.6, 72 - (i % 3) * 12, 10); s.cyl(-10 + i * 4, 0, -13, 1.6, 60 + (i % 2) * 12, 10)
        s.m('metal', '#6a7078')
        for y in range(6, 70, 6): s.box(-12.3, y, -12.3, 12.3, y + 1, 12.3, skip='dt')
    with s.at(60, 0, 280, ry=PI): frontage(s, 120, 20, 14, PALE, 5, 0, 2)
    skyline(s, 0, 60, 150, 230, 40, 8, 12, 30, (-.2, PI + .2))

    # ---- street furniture
    for i, z in enumerate((-52, -24, 10, 36, 64, 100)):
        lamppost(s, -RX - .5 if i % 2 else RX + .5, z, E if i % 2 else W_, 7.5, i < 5, .12)
    s.put('phonebox', RX + 1.0, -10, W_, dy=.12); s.put('phonebox', RX + 1.0, -11.1, W_, dy=.12)
    s.put('postbox', -RX - .8, -8, E, dy=.12); s.put('postbox', RX + .8, 20, W_, dy=.12)
    bin_(s, -RX - .6, 8, .12); bin_(s, RX + .6, -18, .12); bin_(s, -RX - .6, 44, .12)
    busstop(s, -RX - 1.0, 30, E)
    s.put('g_aboard', -10.3, 50, E + .4, dy=.12); s.put('g_stall', -10.2, 56, E, dy=.12)
    for i, (c, x, z) in enumerate((('hatch_s', -5.2, 100), ('saloon_s', 5.2, 108), ('estate_s', -5.2, 120), ('whitevan_s', 5.2, 130), ('cab_s', -30, -66, ), ('saloon2_s', 40, -72))):
        s.put(c, x, z, (S_ if x < 0 else N) if i < 4 else (W_ if i == 4 else E), solid=False)
    s.put('redbus_s', -60, -67, W_, solid=False)
    for i in range(16): stain(s, r.choice(('oil', 'manhole', 'repair', 'crack')), r.uniform(-5.5, 5.5), r.uniform(-60, 80), r.uniform(.8, 2), None, .6)
    for i in range(14): stain(s, r.choice(('gum', 'litter', 'spill')), r.choice((-1, 1)) * r.uniform(7, 10.5), r.uniform(0, 80), r.uniform(.8, 1.6), None, .5, .125)
    litter(s, 7, 25, 12, 80, 14, 4, ('paper', 'can'), y=.12)
    for x, z in ((-9.8, -4), (9.9, -46), (-9.8, 8)): s.tree('sycamore', x, z, .55, .12)

    # ---- anchors
    anc(s, 'start', -8, 0, E); anc(s, 'cross', 8, 0, E); anc(s, 'hotel', 9.4, -30.5, E); anc(s, 'a1', 10.5, 40, E)
    anc(s, 'door', 9.6, -30.5, E); anc(s, 'mid', -8.6, -4, E); anc(s, 'mid2', -7.6, -4, W_)
    anc(s, 'embank', 0, -79.5, N); anc(s, 'ben', 6, -79, N - .15); look(s, 'bridgeview', -20, -79.5, -95, -123)
    anc(s, 'pigeons', -12, -50, -1.9); anc(s, 'guard', -40.5, -48.5, W_); anc(s, 'sentry', -42.9, -48.5, E); anc(s, 'sentry2', -42.9, -35.5, E)
    anc(s, 'tourist', 2, -78.5, .2); anc(s, 'square', -12, -44, W_)
    anc(s, 'bookies', 10, 14.5, E); anc(s, 'agency', -10, 41.2, W_); anc(s, 'offy', -10, 34.7, W_); anc(s, 'pub', -10, 47.8, W_); anc(s, 'home', -9.4, 78.7, W_)
    anc(s, 'coach', -8.4, 26, N); anc(s, 'tube', -9.6, -11, N)
    s.paths['road'] = [[-1.6, 150], [-1.6, -60]]; s.paths['road2'] = [[1.6, -60], [1.6, 150]]
    s.paths['west'] = [[-8.5, 80], [-8.5, -60]]; s.paths['east'] = [[8.5, -60], [8.5, 80]]
    return done(s, ('hotel', 'a1', 'bookies', 'agency', 'offy', 'pub', 'home', 'guard', 'pigeons', 'ben'))
