"""The royal chapel of Druidia: honey oak, pale plaster, tall windows and a great many flowers."""
from regal import *

X, Z0, Z1, H, D = 10., -20., 18., 11., .6
WALL = WALLP('#e4d8c4')
FLOOR = woodm('#b88a5c', 'planks', rough=.3, tile=3, wear=.05, grime=.1)
RUNNER = RUN('#7c2228')
GLASS = litm('stained', '#ffffff', 1.3, tile=2.2, chan=1)
PIPE = chrome('#c8ccd0', .25)
BAYS = [-9.6 + i * 4.8 for i in range(6)]   # window centres along the nave


def pew(m):
    w = 5.8
    m.box(OAK, (0, .42, 0), (w, .06, .5), .015)
    m.box(VELV('#7a1a24'), (0, .465, .02), (w - .1, .04, .44), .015)
    m.box(OAK, (0, .75, -.27), (w, .6, .05), .01, rot=(-8, 0, 0))
    m.box(OAK2, (0, 1.06, -.31), (w, .06, .1), .015)
    m.box(OAK2, (0, .2, -.2), (w, .4, .04))
    m.box(OAK2, (0, .7, -.38), (w - .2, .03, .14))   # hymn book ledge
    if m.hi:
        for i in range(5): m.box(paint(['#5a1a20', '#1a2a4a'][i % 2], .6, wear=0), (-2.2 + i * 1.1, .8, -.38), (.16, .2, .04))
    for s in (-1, 1):
        m.profile(OAK2, [(-.36, 0), (.3, 0), (.3, .6), (.2, .7), (-.1, .72), (-.22, 1.1), (-.3, 1.18), (-.38, 1.1)], s * w / 2 - .04, s * w / 2 + .04, b=.01)


def pewend(m):
    flowers(m, (0, 1.05, -.25), .16, BLOOMS, 8, 3)
    bow(m, (.1, .9, -.25), .9, yaw=90)


def pipes(m, w, h, n=40, seed=1):
    """Ranks of organ pipes in a case, standing on y=0 against z=0."""
    towers = 5; tw = w / towers
    m.box(OAK2, (0, h / 2, .1), (w + .4, h, .2))
    m.box(dark('#1a1410'), (0, h / 2, .21), (w, h - .4, .02))
    per = n // towers if m.hi else 4
    for t in range(towers):
        cx = -w / 2 + (t + .5) * tw; mid = 1 - abs(t - 2) / 3
        for i in range(per):
            u = (i + .5) / per - .5
            ph = h * (.45 + .5 * mid) * (1 - abs(u) * (.9 if t % 2 == 0 else -.2) - (.25 if t % 2 else 0))
            r = tw / per * .45; x = cx + u * tw * .92; z = .4 + (.25 * math.cos(u * math.pi) if t % 2 == 0 else 0)
            m.cyl(PIPE if (i + t) % 4 else GILT, (x, .5, z), r, ph - .5, 10, caps=False)
            m.cyl(PIPE, (x, .2, z), r * .2, .3, 8, r2=r, caps=False)
            if m.hi: m.box(DARK, (x, .75, z + r * .95), (r * 1.1, r * .5, .02))
        m.box(OAK, (cx - tw / 2, h / 2, .45), (.14, h, .6), .02)
        m.ext(OAK, [(cx - tw / 2, h), (cx + tw / 2, h), (cx + tw / 2, h - .9), (cx, h - .3), (cx - tw / 2, h - .9)], .1, (0, 0, .7), plane='xy')
    m.box(OAK, (w / 2, h / 2, .45), (.14, h, .6), .02)
    m.box(OAK, (0, h + .1, .45), (w + .6, .25, 1.0), .03); m.box(OAK, (0, .1, .45), (w + .5, .2, .95), .03)


def organ(m):
    """Console and bench. The player sits at the origin facing +z."""
    m.box(OAK2, (0, .42, 0), (1.4, .07, .4), .015)
    for s in (-1, 1): m.box(OAK2, (s * .6, .2, 0), (.06, .4, .36))
    with m.at((0, 0, 1.0)):
        m.box(OAK, (0, .75, .2), (2.2, 1.5, .6), .02)
        for s in (-1, 1):
            m.box(OAK, (s * .95, .6, -.3), (.3, 1.2, .5), .02)
            for i in range(12): m.cyl(paint('#f0e8d8' if i % 3 else '#8a1a20', .4, wear=0), (s * (.88 + (i % 2) * .14), .75 + (i // 2) * .08, -.55), .025, .05, 6, axis='-z')
        for k in range(3):
            y, z = .72 + k * .1, -.5 + k * .13
            m.box(paint('#f2eee4', .3, wear=0), (0, y, z), (1.5, .04, .16))
            if m.hi:
                for i in range(36):
                    if i % 7 in (2, 6): continue
                    m.box(BLACK, (-.72 + i * .041, y + .03, z + .03), (.022, .02, .09), skip='-y')
        m.box(OAK2, (0, 1.2, -.12), (.8, .4, .03), rot=(15, 0, 0)); m.label('score', (0, 1.21, -.145), .6, .34, (0, .26, -.97), (0, .97, .26))
        m.box(OAK2, (0, .06, -.3), (1.4, .05, .5))


def rose(m, p, r, normal):
    with onwall(m, p, normal):
        g = g_disc(r, 40).xf(RX(90) @ T(0, .03, 0)); m.add(g, litm('stained', '#ffffff', 1.5, tile=2.5, chan=1))
        m.torus(OAK, (0, 0, .1), r, .18, 40, 6, axis='z'); m.torus(GILT, (0, 0, .12), r * 1.12, .06, 40, 5, axis='z')
        m.torus(OAK2, (0, 0, .08), r * .35, .07, 24, 5, axis='z'); m.torus(OAK2, (0, 0, .08), r * .7, .05, 32, 4, axis='z')
        for i in range(12):
            a = i / 12 * TAU; m.beam(OAK2, (math.cos(a) * r * .35, math.sin(a) * r * .35, .08), (math.cos(a) * r, math.sin(a) * r, .08), .07, .07, up=(0, 0, 1))
        m.label('sun', (0, 0, .16), r * .66, r * .66)


def build():
    L = js('data/chapel.js', '{L:D.chapel,N:D.NAVE}'); N_ = L['N']; mk_ = L['L']['marks']
    def f(m):
        m.minfeat = .12
        ex = mk_['exit'][2]
        m.room(-X, Z0, X, Z1, H, FLOOR, WALL, False, {'s': [(-2, 2, 0, 4.6)], 'e': [(ex - 1.1, ex + 1.1, 0, 3.2)]})
        with m.shell():
            # pitched timber ceiling
            R_ = H + 4
            for s in (-1, 1):
                a, b, c, d = (s * X, H, Z0), (s * X, H, Z1), (0, R_, Z1), (0, R_, Z0)
                if s > 0: m.face(woodm('#c8a078', 'panelwood', tile=4, rough=.6), a, b, c, d, cell=2)
                else: m.face(woodm('#c8a078', 'panelwood', tile=4, rough=.6), b, a, d, c, cell=2)
            m.add(g_poly([(-X, H, Z1), (X, H, Z1), (0, R_, Z1)], (0, 0, -1)), WALL); m.add(g_poly([(-X, H, Z0), (X, H, Z0), (0, R_, Z0)], (0, 0, 1)), WALL)
            m.box(OAK2, (0, R_ - .3, -1), (.4, .6, 38))
            for i in range(8):
                z = -16.8 + i * 4.8
                for s in (-1, 1):
                    m.beam(OAK, (s * X, H - .1, z), (0, R_ - .2, z), .35, .5)
                    m.beam(OAK, (s * (X - .2), H - 2.2, z), (s * 6.5, H + 1.2, z), .3, .35)
                    m.box(OAK, (s * (X - .15), (H - 0) / 2, z), (.3, H, .5), .03)
                    m.box(OAK2, (s * (X - .2), .25, z), (.4, .5, .65), .03)
                m.beam(OAK, (-6.6, H + 1.2, z), (6.6, H + 1.2, z), .3, .4)
                m.beam(OAK, (0, H + 1.2, z), (0, R_ - .2, z), .3, .3)
            for s in (-1, 1):
                m.box(OAK, (s * (X - .2), H - .1, -1), (.4, .5, 38))
                m.box(OAK2, (s * 5, H + 1.85, -1), (.3, .35, 38), rot=(0, 0, -s * 22))
        # side walls
        for s in (-1, 1):
            a, b = ((X, Z0), (X, Z1)) if s > 0 else ((-X, Z1), (-X, Z0))
            fr, Ln = along(m, a, b)
            with fr:
                lx = lambda z: (z + 1) * s
                with m.shell():
                    if s > 0:
                        for u0, u1 in ((Z0, ex - 1.5), (ex + 1.5, Z1)): wainscot(m, u1 - u0, 1.4, OAK, OAK2, x=lx((u0 + u1) / 2))
                    else: wainscot(m, Ln, 1.4, OAK, OAK2)
                    moulding(m, OAK, Ln, 9.6, 'crown', 1.5)
                    for i, z in enumerate(BAYS):
                        if s < 0 and i == 5: continue
                        if s > 0 and i == 4: archwin(m, (lx(z), 4.8, 0), 2.0, 4.0, 'point', GLASS, OAK, .18, 2, 3, OAK2)
                        else:
                            archwin(m, (lx(z), 2.6, 0), 2.4, 6.2, 'point', litm('grid', '#fff2dc', 1.3, tile=1.6, chan=1), OAK, .18, 3, 6, OAK2)
                            m.add(g_poly([(x + lx(z), y + 2.6, .03) for x, y in m.arch(2.4, 6.2, 'point', 12)[1:-1]], (0, 0, 1)), GLASS)
                        # diagonal braces in the spandrels, as in the film
                        for q in (-1, 1): m.beam(OAK, (lx(z) + q * 2.2, 7.2, .1), (lx(z) + q * .6, 9.5, .1), .2, .2, up=(0, 0, 1))
                        m.box(GILT, (lx(z) + 2.4, 3.4, .32), (.2, .5, .06)); m.ball(lamp('#ffd8a0', 2.5, 3), (lx(z) + 2.4, 3.4, .45), .13, (1, 1.5, 1), 8)
            for i, z in enumerate(BAYS):
                if s < 0 and i < 5: m.shaft((s * 9.6, 7.5, z), (s * 1.5, 0, z + 3.5), 1.1, '#ffe8c0', .07, 1.8)
            m.light((s * 8.5, 5.5, -12), '#fff0d8', 1.3, 12, (s * 8.5, 5.5, 12), pri=3)
        # dais
        m.bx(FLOOR, -X, 0, 11.8, X, D, Z1)
        for i in range(3): m.bx(FLOOR, -X, 0, 10.6 + i * .4, X, (i + 1) * .2, 11.8 if i == 2 else 11.0 + i * .4)
        with m.shell():
            carpet(m, -1.5, Z0, 1.5, 10.6, RUNNER)
            for i in range(3):
                y = (i + 1) * .2; z = 10.6 + i * .4
                m.floor(RUNNER, -1.5, z, 1.5, z + .4, y + .012); m.rect(RUNNER, (0, y - .1, z - .01), 3, .2, (0, 0, -1))
            m.add(g_disc(3.6, 48), RUNNER, T(0, D + .012, 14.2)); m.add(g_disc(3.7, 48, 3.6), soft('cloth', '#c8a048'), T(0, D + .014, 14.2)); m.floor(RUNNER, -1.5, 11.8, 1.5, 12, D + .012)
        # sanctuary wall
        with m.place((0, D, Z1), 180):
            with m.shell():
                wainscot(m, 20, 1.4, OAK, OAK2)
                for i in range(-6, 7):
                    x = i * 1.5
                    if abs(x) < 3.5: continue
                    m.box(OAK, (x, 5.2, .1), (.25, 10.4, .2), .02)
                for q in (-1, 1):
                    for k in range(3): m.beam(OAK, (q * 3.1, 2 + k * 2.6, .12), (q * 5.9, 4.4 + k * 2.6, .12), .22, .2, up=(0, 0, 1))
                    archwin(m, (q * 7.5, 2.4, 0), 1.6, 5.5, 'point', GLASS, OAK, .15, 2, 5, OAK2)
                # reredos
                m.ext(OAK2, m.arch(6.4, 5.8, 'point', 12), .3, plane='xy', b=.03)
                m.ext(GILT, m.arch(5.9, 5.45, 'point', 12), .34, plane='xy')
                m.ext(OAK, m.arch(5.7, 5.3, 'point', 12), .4, plane='xy', b=.03)
                m.drape(VELV('#7a1424'), (-2.5, .55), (2.5, .55), 0, 2.9, 18, .08)
                m.box(GILT, (0, 2.95, .6), (5.4, .12, .25))
                for q in (-1, 1): m.cyl(GILT, (q * 2.6, 0, .6), .07, 2.95, 10)
                m.cyl(GILT, (0, 3.85, .4), .6, .06, 32, axis='z'); m.label('sun', (0, 3.85, .47), 1.15, 1.15)
                garland(m, (-2.6, 2.9, .75), (0, 2.9, .75), .35, .08, seed=4, bows=False); garland(m, (0, 2.9, .75), (2.6, 2.9, .75), .35, .08, seed=5, bows=False)
                rose(m, (0, 8.0, 0), 2.1, (0, 0, 1))
            # altar table
            with m.at((0, 0, 1.5)):
                m.box(marble('#ece6dc'), (0, .5, 0), (3.4, 1.0, 1.0), .03); m.box(marble('#ece6dc'), (0, 1.03, 0), (3.7, .08, 1.2), .02)
                m.box(soft('cloth', '#f4f0e8'), (0, .75, .52), (1.2, .7, .02)); m.label('royal', (0, .72, .54), .5, .5)
                for q in (-1, 1):
                    for k in range(3):
                        m.lathe(GILT, [(.08, 0), (.03, .08), (.02, .3), (.05, .35)], 8, (q * (.9 + k * .3), 1.07, 0)); candle(m, (q * (.9 + k * .3), 1.42, 0), .35 - k * .07, .03, 3, .3)
                    # the green crystal lamps
                    with m.at((q * 3.0, 0, .3)):
                        m.lathe(GILT, [(.2, 0), (.08, .2), (.05, 1.3), (.15, 1.45), (0, 1.45)], 10)
                        m.add(g_lathe([(0, 1.45), (.16, 1.7), (0, 2.5)], 6, sharp=10), glow('#40e080', 1.6, chan=3, kind='pulse'))
                        m.lamp((0, 1.8, 0), '#40ff80', .7, 3, k=.5, soft=1)
                m.box(GILT, (0, 1.1, 0), (.5, .06, .36)); m.box(paint('#f0e8d0', .8, wear=0), (0, 1.15, 0), (.46, .05, .32))
        m.light((0, 3.5, 14.5), '#ffe0b0', 1.2, 9, real=16, range=14, pri=3)
        m.shaft((0, 8.6, 17.6), (0, .6, 12.5), 1.6, '#ffd8b0', .06, 2.4)
        # flowers around the sanctuary
        m.proto('topi', lambda q: topiary(q, (0, 0, 0), 1.7, seed=2))
        m.proto('topi2', lambda q: topiary(q, (0, 0, 0), 2.1, ('#f6f2ec', '#f8e8c0', '#f0b0c0'), 5))
        def big(q):
            plinth(q, (0, 0, 0), 1.0, .55, OAK); urn(q, (0, 1.0, 0), 1.1, GILT); flowers(q, (0, 2.15, 0), .5, BLOOMS, 40, 7, (1.1, 1.2, 1.1), 9)
        m.proto('big', big)
        for s in (-1, 1):
            m.put('big', (s * 4.6, D, 15.8), s * 40); m.put('topi2', (s * 6.8, D, 16.5)); m.put('topi', (s * 3.6, D, 17.2)); m.put('topi', (s * 9.2, D, 16.8))
            m.put('topi2', (s * 3.2, 0, -19.3), 30); m.put('big', (s * (8.6 if s > 0 else 7.5), 0, -19), 80)
            # altar rail with garlands
            xs = [s * (2.5 + i * 1.8) for i in range(4)]
            for x in xs: stanchion(m, (x, 0, 10.3), 1.0)
            m.rod(GILT, (xs[0], .95, 10.3), (xs[-1], .95, 10.3), .035, n=8)
            for i in range(3):
                garland(m, (xs[i], .93, 10.25), (xs[i + 1], .93, 10.25), .3, .05, seed=i + s, bows=False); flowers(m, (xs[i], 1.08, 10.3), .13, BLOOMS, 5, i)
                rope(m, (xs[i], .8, 10.35), (xs[i + 1], .8, 10.35), .35)
        # pews
        m.proto('pew', pew); m.proto('end', pewend)
        for i in range(N_['rows']):
            z = N_['row0'] + i * N_['gap']
            for s in (-1, 1):
                m.put('pew', (s * N_['pewX'], 0, z - .05))
                m.put('end', (s * (N_['pewX'] - N_['pewW'] / 2), 0, z - .05), 0 if s < 0 else 180)
        # chandeliers
        for i, z in enumerate((-8, 0, 8)):
            with m.part(f'chand{i}', (0, H + 4, z), solo=True, noshadow=1): chandelier(m, (0, 8.4, z), 1.4, 12, H + 4 - 8.4, GILT, 3)
            m.light((0, 7, z), '#ffd8a8', .9, 12, real=10 if i != 1 else 0, range=16, pri=2)
        # organ
        with m.onmark(mk_['organ']): organ(m)
        with m.place((-X, D + 3.2, mk_['organ'][2]), 90), m.shell(): pipes(m, 3.6, 4.5, 25)
        # side exit
        with m.place((X, 0, ex), -90):
            doubledoor(m, 'exit', 2.2, 3.2, OAK, GILT, OAK2); vestibule(m, 2.6, 3.4, 3, wl=WALLP('#e8dcc8'), e=1.2)
            m.label('exitl', (0, 3.95, .05), 1.6, .4)
        # great doors and the loft above
        with m.place((0, 0, Z0), 0):
            doubledoor(m, 'door', 4.0, 4.6, OAK, GILT, OAK2); vestibule(m, 4.6, 4.8, 5, wl=WALLP('#e8dcc8'), e=1.3)
            for q in (-1, 1): m.put('topi', (q * 1.6, 0, -4.2))
            with m.shell():
                for s in (-1, 1): wainscot(m, 7.5, 1.4, OAK, OAK2, x=s * 6.25)
                m.drape(VELV('#6a1020'), (-4.2, .3), (-2.5, .3), 0, 4.9, 8, .08); m.drape(VELV('#6a1020'), (2.5, .3), (4.2, .3), 0, 4.9, 8, .08)
                m.bx(OAK, -X, 5.2, 0, X, 5.6, 2.6, .03)
                m.box(OAK, (0, 6.1, 2.5), (20, 1.0, .15), .02); m.box(OAK2, (0, 6.65, 2.5), (20, .1, .3), .02)
                for i in range(10):
                    x = -9 + i * 2; m.framebox(OAK2, (x, 6.1, 2.58), 1.5, .6, .05, .03)
                for x in (-7, -3, 3, 7): m.beam(OAK2, (x, 4.0, .1), (x, 5.2, 2.2), .25, .3)
                with m.at((0, 5.6, 0)): pipes(m, 12, 6.2, 50)
                for s in (-1, 1):
                    with m.at((s * 8, 5.6, 0)): pipes(m, 2.6, 3.6, 15)
            garland(m, (-6, 6.6, 2.7), (-2, 6.6, 2.7), .5, .1, seed=1); garland(m, (2, 6.6, 2.7), (6, 6.6, 2.7), .5, .1, seed=2)
            m.cyl(GILT, (0, 6.1, 2.6), .6, .08, 32, axis='z'); m.label('sun', (0, 6.1, 2.69), 1.15, 1.15)
        # dress the plain walls under the loft and beside the sanctuary
        with m.place((0, 0, Z0), 0), m.shell():
            for s in (-1, 1):
                picture(m, 'hymns' if s > 0 else 'notice', (s * 5.6, 2.7, .02), 1.3, 1.7, frame=OAK2, t=.1)
                banner(m, 'royal', (s * 9.0, 4.6, .02), 1.0, 2.6, mt=VELV('#7a1424'))
                sconce(m, (s * 4.6, 2.6, .02)); sconce(m, (s * 6.6, 2.6, .02))
                moulding(m, OAK, 5.8, 4.9, 'crown', 1.2, s * 7.1)
        for s in (-1, 1):
            with m.place((s * X, 0, -18.4), -90 * s), m.shell():
                picture(m, 'portrait', (0, 2.8, .02), 1.3, 1.7, frame=GILT, t=.12, v=1 if s > 0 else 2)
                for q in (-1, 1): sconce(m, (q * 1.1, 2.6, .02))
            with m.place((s * X, D, 17.4 - (0 if s > 0 else 1.0)), -90 * s), m.shell():
                banner(m, 'royal', (0, 6.5, .02), 1.0 if s > 0 else 1.2, 3.6, mt=VELV('#7a1424'))
        with m.place((-X, D, 10.9), 90), m.shell(): banner(m, 'royal', (0, 6.5, .35), 1.0, 3.6, mt=VELV('#7a1424'))
        # a table of wedding presents
        with m.place((6.6, 0, -18.9), 0):
            table(m, 2.4, .8, .8, OAK, OAK2); m.box(soft('cloth', '#f4f0e8'), (0, .6, 0), (2.45, .42, .85))
            r = random.Random(6)
            for i in range(9):
                w_, h_ = r.uniform(.22, .4), r.uniform(.15, .35); x, z = -.95 + (i % 5) * .47, (i % 2) * .3 - .15
                y = .81 + (.3 if i > 4 else 0)
                if i > 4: x, z, y = -.7 + (i - 5) * .47, 0, 1.12
                c = ['#e8a0b8', '#a8c0e8', '#f0e0a0', '#c0a0d8', '#f4f0e8'][i % 5]
                with m.at((x, y, z), (0, r.uniform(-20, 20), 0)):
                    m.slab(paint(c, .5, wear=0, grime=0), (0, 0, 0), (w_, h_ if i > 4 else .31, w_), .01)
                    hh = h_ if i > 4 else .31
                    m.box(GILT, (0, hh / 2, 0), (w_ + .01, hh + .01, .04)); m.box(GILT, (0, hh / 2, 0), (.04, hh + .01, w_ + .01))
        # vestibule dressing: sheers and a guest book
        for s in (-1, 1):
            with m.place((s * X, 0, -14.4), -90 * s): sheers(m, 4.2, 0, 6.0, .4)
        with m.place((-7.5, 0, -14.5), 0):
            table(m, 3.0, .8, .8, OAK, OAK2); m.box(soft('cloth', '#f4f0e8'), (0, .6, 0), (3.05, .42, .85))
            m.box(hide('#f0ece0'), (0, .84, 0), (.6, .05, .4)); m.label('guest', (0, .87, 0), .56, .36, (0, 1, 0), (0, 0, -1))
            vase(m, (-1.1, .81, 0), 1., GILT, BLOOMS); vase(m, (1.1, .81, 0), 1., GILT, BLOOMS, seed=4)
            for i in range(6): m.box(paint('#f4f0e8', .7, wear=0), (.5 + (i % 2) * .2, .82 + (i // 2) * .02, .1), (.16, .02, .22))
        # an easel with the order of service
        with m.place((4.2, 0, -14.0), -30):
            for q in (-1, 1): m.rod(GILT, (q * .4, 0, .1), (q * .05, 2.2, -.15), .02, n=5)
            m.rod(GILT, (0, 0, -.7), (0, 2.0, -.15), .02, n=5)
            with m.at((0, 1.5, .02), (-7, 0, 0)):
                m.box(GILT, (0, 0, 0), (.95, 1.25, .04)); m.screen('order', (0, 0, .025), .85, 1.15)
        # second-wedding touches
        with m.part('again', (0, 0, 0), solo=True, noshadow=1):
            m.box(soft('cloth', '#f4ecd8'), (0, 4.75, -17.3), (5.0, .7, .03), rot=(0, 0, 2)); m.label('again', (0, 4.75, -17.28), 4.8, .62, (0, 0, 1), (-.035, 1, 0))
            with m.place((6.4, 0, 9.6), 180):
                m.box(OAK2, (0, .6, 0), (.06, 1.2, .06)); m.box(OAK, (0, 1.4, 0), (1.0, .5, .04)); m.label('lock', (0, 1.4, .025), .94, .44)
        for s in (-1, 1): m.light((s * 6, 3.5, -16.5), '#fff0e0', 1.0, 8, real=8 if s > 0 else 0, range=12, pri=2)
        m.light((0, 3, -16), '#fff0e0', .6, 8)
        m.clutter += 30
    export_set(f, 'chapel', reach=2., cell=1.2)
