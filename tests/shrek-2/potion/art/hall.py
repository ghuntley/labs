"""palace-hall: grand stair hall, fireside library, checkered corridor, salon and balcony."""
from palace import *

WALL = ('fine', '#dccfb8'); TR = ('trim', '#e2d8c4'); MARB = ('marble', '#e4dccc'); GOLD = ('gold', None)
OAK = ('wood', '#5e3a24'); RED = ('velvet', '#8e1a22'); FLOOR = ('mosaic', '#cfc0a8')
NIGHT = ['night', 'storm']; DAY = ['', 'day']


def pier(m, x, z, h, y=0):
    """Square panelled pier with gilded bands, as in the palace corridors."""
    m.use(*TR); m.box(x, y, z, 1.5, .5, 1.5, bev=.04); m.box(x, y + .5, z, 1.3, .9, 1.3, bev=.03); m.box(x, y + 1.4, z, 1.45, .15, 1.45, bev=.03)
    m.use('trim', '#e8e0d0'); m.box(x, y + 1.55, z, 1.05, h - 2.6, 1.05, bev=.06)
    for a in range(4):
        with m.at(x, y, z, a * 90):
            m.use(*OAK); panel(m, 0, .62, .9, .66, .03, .06, .65)
            m.decal('ornament', 0, .95, .7, .6, .3)
            m.use(*TR); panel(m, 0, 3.4, .7, h - 5.2, .03, .06, .525, False)
    m.use(*GOLD); m.box(x, y + 2.2, z, 1.12, .9, 1.12, bev=.03); m.box(x, y + h - 1.3, z, 1.14, .3, 1.14, bev=.03)
    m.box(x, y + h - 1.0, z, 1.15, .7, 1.15, bev=.04, taper=1.3)
    m.use(*TR); m.box(x, y + h - .3, z, 1.7, .3, 1.7, bev=.04)


def tall_window(m, x, y, w, h, drape=True):
    window(m, x, y, w, h, 'round', TR, ('metal', '#3a3430'), 'glass', None, 3, 5, .35, fw=.25)
    if drape: curtains(m, x, y - .6, w + .2, h + .8, RED, z=.35, cw=1.1)


def build(B):
    L = B.layout('palace-hall'); X, Z, H, GY, GZ = 12, 16, 12, 5, -10
    m = B.mesh('main', ao=2.0, rays=10); sh = B.mesh('shell', ao=2.0, rays=8); c = B.mesh('corridor', ao=1.5, rays=8)
    d = B.mesh('detail', ao=.8, rays=8, detail=1)
    S = sides(-X, -Z, X, Z)
    # ---------------- shell
    fl = B.mesh('floor', ao=2.0, rays=8, mirror={'kind': 'floor', 'strength': .3})
    fl.use(*FLOOR); floor(fl, -X, GZ, X, Z, 0, 2); floor(fl, X, 1.5, 52, 6.5, 0, 2.5)
    sh.use(*FLOOR); floor(sh, -20.5, 2, -X, 6); floor(sh, -X, -Z, X, GZ, GY); floor(sh, X, -16, 20.5, -10, GY)
    sh.use('plaster', '#e8dcc8'); ceiling(sh, -X, -Z, X, Z, H, 3)
    T = .6
    front = hole(0, 0, 5, 7.2, 'round')
    e_door = hole(along(S['e'], 12, 4), 0, 5, 6.3, 'round'); e_up = hole(along(S['e'], 12, -13), GY, 3, 3.8, 'round')
    w_door = hole(along(S['w'], -12, 4), 0, 3, 4.4, 'round')
    e_w = [(along(S['e'], 12, z), 2.2, 3.0, 7.6) for z in (11.5, -4)]
    w_w = [(along(S['w'], -12, z), 6.2, 2.4, 4.2) for z in (3, 11)]
    n_w = [(x, 6.6, 2.6, 4.2) for x in (-7.5, 7.5)]
    s_w = [(x, 3, 2.6, 6.5) for x in (-8, 8)]
    H_ = {'s': [front] + [hole(*w) for w in s_w], 'e': [e_door, e_up] + [hole(*w) for w in e_w], 'w': [w_door] + [hole(*w) for w in w_w], 'n': [hole(*w) for w in n_w]}
    for k, f in S.items():
        with on(sh, f): sh.use(*WALL); wall(sh, f[4] + 1.2, H, T, H_[k])
    # ---------------- wall dressing
    for k, f in S.items():
        hw = f[4] / 2
        with on(m, f):
            m.use(*TR); run(m, prof_cornice(.9, .7), -hw, hw, H - .9)
            m.use(*GOLD); run(m, prof_band(.12, .12), -hw, hw, H - 1.1)
            m.use(*TR); run(m, prof_band(.35, .2), -hw, hw, GY - .3)
            for i in range(int(f[4] / .8)): m.box(-hw + .4 + i * .8, H - 1.45, .12, .3, .3, .24, bev=0)
    with on(m, S['s']):
        m.use(*TR); frame(m, front, .5, .25, open_bottom=True, steps=2); wainscot(m, -12, 12, 1.6, [(-3.1, 3.1)], 1.5, OAK)
        for s in (-1, 1):
            column(m, s * 3.6, 0, .5, 6.2, .32, 12, GOLD, MARB)
            hanging(m, 'banner0', s * 5, 9.5, 1.5, 4.5)
        m.use(*TR); m.box(0, 7.75, .4, 8.4, .4, 1.0, bev=.04)
        for s in (-1, 1): m.box(s * 3.6, 6.2, .4, .9, 1.6, .8, bev=.03)
        m.decal('crest', 0, 9.4, .1, 1.8, 2.1)
        for w in s_w: tall_window(m, *w)
        m.use(*OAK); pane(m, [p for p in front if p[1] > 4.6], -.3, mat='wood', tint='#5e3a24')
        m.box(0, 4.6, -.3, 5, .25, .3)
    with on(m, S['e']):
        m.use(*TR); frame(m, e_door, .4, .2, open_bottom=True, steps=2); frame(m, e_up, .3, .15, open_bottom=True, steps=2)
        ex = along(S['e'], 12, 4); wainscot(m, -10, 16, 1.6, [(ex - 3, ex + 3)], 1.5, OAK)
        for w in e_w: tall_window(m, *w)
        for z in (7.8, 0.2, -8.5, 15.2): pilaster(m, along(S['e'], 12, z), H - 1.1, .9, .3, cap=GOLD, mat=TR)
        hanging(m, 'banner1', ex, 10.6, 1.6, 3.6)
        for z in (7.8, .2):
            with m.at(along(S['e'], 12, z), 3.2, .3): sconce(m, light=True, n=3)
    with on(m, S['w']):
        wx = along(S['w'], -12, 4); m.use(*TR); frame(m, w_door, .35, .2, open_bottom=True, steps=2)
        wainscot(m, -16, -6.2, 1.6, (), 1.5, OAK)
        for w in w_w: tall_window(m, *w)
        picture(m, 'king', along(S['w'], -12, 8.6), 3.3, 1.5, fw=.15); picture(m, 'queen', along(S['w'], -12, 10.8), 3.3, 1.5, fw=.15)
        picture(m, 'land0', along(S['w'], -12, 13.8), 3.3, 2.2, fw=.15)
        with m.at(along(S['w'], -12, 9.7), 0, .4):
            cabinet(m, 2.2, .95, .6, OAK, top=MARB)
            with m.at(0, .95, 0): bouquet(m, .8)
            for s in (-1, 1):
                with m.at(s * .8, .95, 0): candlestick(m, .4)
        for z in (6.8, 15.4, -0.5): pilaster(m, along(S['w'], -12, z), H - 1.1, .9, .3, cap=GOLD, mat=TR)
        hanging(m, 'tapestry', along(S['w'], -12, -13), 10.3, 2.6)
    with on(m, S['n']):
        for w in n_w: tall_window(m, *w, drape=False); curtains(m, w[0], GY + .1, w[2], 5.8, RED, z=.35, cw=.9)
        # great door on the gallery
        P = hole(0, GY, 3.4, 4.6, 'round'); m.use(*TR); frame(m, P, .4, .25, open_bottom=True, steps=2)
        for s in (-1, 1):
            with m.at(s * 1.7, GY, .1): door_leaf(m, 1.7, 4.6, .1, 'round', OAK, side=-s, full=3.4)
            hanging(m, 'banner0', s * 3.8, 10.6, 1.4, 4)
            with m.at(s * 2.6, GY + 2.6, 0): sconce(m, n=3)
        m.decal('crest', 0, 10.5, .12, 1.0, 1.15)
        # under the gallery
        wainscot(m, -12, 12, 1.6, (), 1.5, OAK)

    # ---------------- gallery and stairs
    m.use(*WALL); m.span(-X, 0, GZ - .4, X, GY - .02, GZ, bev=0, skip='yYz')
    with m.at(0, 0, GZ):
        wainscot(m, 3.4, 12, 1.6, (), 1.5, OAK)
        m.use(*TR); run(m, prof_cornice(.6, .4), -12, 12, GY - .6)
        for x in (5.5, 9.5):
            P = hole(x, 1.8, 2.2, 2.4, 'round'); m.use(*TR); frame(m, P, .15, .1, steps=2); pane(m, P, .02, 'land0' if x < 7 else 'land1', 'deco')
        for x in (3.6, 7.5, 11.6): pilaster(m, x, GY - .6, .6, .25, mat=TR)
    n = 26; m.use(*MARB); stairs(m, 0, 0, 0, 6, GY, 10, n, 180)
    m.use('carpet', '#9a1c22')
    for i in range(n):
        t, z0 = GY / n * (i + 1), -10 / n * i
        m.span(-1.6, t - GY / n, z0 - 10 / n, 1.6, t + .012, z0 + .045, bev=0, skip='yz')
    m.use('gold')
    for i in range(0, n, 2): m.span(-1.65, GY / n * i, -10 / n * i + .04, 1.65, GY / n * i + .03, -10 / n * i + .07, bev=0)
    for s in (-1, 1):
        m.use(*MARB); m.extrude([(0, 0), (10, 0), (10, GY + .1), (0, .3)], .35, m=M(s * 3.17, 0, 0, 90))
        m.use(*TR); balustrade(m, (s * 3.17, .25, -.3), (s * 3.17, GY + .05, -9.9), 1.0, .36, .3, 3.3)
        m.box(s * 3.3, 0, .1, .8, 1.5, .8, bev=.04); m.box(s * 3.3, 1.5, .1, .95, .15, .95, bev=.03)
        with m.at(s * 3.3, 1.65, .1): urn(m, .8, GOLD, False)
        m.use(*GOLD); m.ball(s * 3.3, 2.5, .1, .2, 10)
        m.use(*TR); balustrade(m, (s * 3.17, GY, GZ - .15), (s * 12, GY, GZ - .15), 1.05, .36, .3, 3)
    m.use('carpet', '#9a1c22'); m.span(-1.6, 0, 0, 1.6, .015, 15.8, bev=0, skip='y'); m.span(-1.6, GY, -15.9, 1.6, GY + .015, -10, bev=0, skip='y')
    m.use('carpet', '#c8a050')
    for s in (-1, 1): m.span(s * 1.4, 0, 0, s * 1.5, .02, 15.8, bev=0, skip='y')

    # ---------------- piers and ceiling
    for x, z in L.COLUMNS: pier(m, x, z, H)
    m.use(*TR)
    for z in (12, 8.5, 4, -1, -6, -10): m.box(0, H - .6, z, 24, .6, .7, bev=.05, skip='Y')
    for x in (-8, 8): m.box(x, H - .55, 0, .7, .55, 32, bev=.05, skip='Y')
    m.use('paint', '#6a7c9c')
    for z0, z1 in ((12, 16), (8.5, 12), (4, 8.5), (-1, 4), (-6, -1), (-10, -6), (-16, -10)):
        for x0, x1 in ((-12, -8), (-8, 8), (8, 12)):
            m.use('paint', '#a8b4c8'); m.span(x0 + .7, H - .04, z0 + .7, x1 - .7, H, z1 - .7, bev=0, skip='Y')
            m.use(*GOLD); ring_mould(m, prof_band(.1, .1), x0 + .7, z0 + .7, x1 - .7, z1 - .7, H - .12)
    for z in (6.2, -3.5):
        with m.at(0, H, z): chandelier(m, 1.8, 3.6 if z > 0 else 2.4, 14, GOLD, 3, 40, True)
    m.lights[-1]['range'] = m.lights[-2]['range'] = 26

    # ---------------- fireside library
    with m.at(-12, 0, -4, 90):
        fireplace(m, 4.0, 2.6, 1.2, TR, 10.8, MARB)
        m.use(*TR); m.box(0, 2.76, .5, 4.2, .5, 1.1, bev=.04)
        for i in range(9): m.box(-1.8 + i * .45, 2.86, 1.06, .25, .3, .06, bev=.01)
        m.decal('crest', 0, 5.0, .93, 1.4, 1.65, rx=-1.5)
        for s in (-1, 1):
            with m.at(s * 2.35, 0, .9): candelabra(m, 1.7, GOLD, 5, False)
        m.light(0, 1.2, 2.2, '#ff9040', 30, 16, kind='fire')
    for z in (-8.1, .1):
        with m.at(-11.7, 0, z, 90): bookcase(m, 3.0, 4.0, .6, OAK, real=4, trim=GOLD)
    for x in (-9.5, -6.5):
        with m.at(x, 0, -9.7): bookcase(m, 3.0, 4.0, .6, OAK, real=4, trim=GOLD)
    with m.at(-6.2, 0, -9.0): ladder(m, 3.8, .5, 10, OAK)
    rug(m, 'rug0', -8.2, -4, 6.5, 6.5)
    with m.at(-10.6, 0, -6.3): globe(m)
    with m.at(-5.6, 0, -9.0): plant(m, 1.5)

    # ---------------- dressing
    for x, z in ((11.2, 9.0), (11.2, -1.0), (11.2, 14.2), (-11.2, 15.2), (4.6, 15.2), (-4.6, 15.2), (11.3, -9.3)):
        with d.at(x, 0, z): urn(d, 1.3, MARB)
    for x, z, a in ((11.4, -4, -90), (-8, 15.4, 180), (8, 15.4, 180)):
        with d.at(x, 0, z, a): sofa(d, 2.2, ('velvet', '#2e4a7a'), OAK)
    for x in (-10.5, -5, 5):
        with d.at(x, GY, -15.3): urn(d, 1.2, MARB)
    for w, z in zip(e_w, (11.5, -4)):
        m.rec('volumes', kind='shaft', pos=(12, 6.5, z), to=(2, -.5, z - 4.3), radius=1.6, radius2=2.2, density=.22, only=DAY)
        m.light(10, 5, z, '#fff0dc', 30, 18, kind='window', only=DAY, haze=0)
    m.light(0, 8, -12, '#ffd8a8', 25, 18, kind='lamp', haze=0)

    doors(B, 'front_doors', 5, 4.7, True, -105, t=.16, mat=OAK)

    # ---------------- east corridor
    cz0, cz1, ch = 1.5, 6.5, 6.5
    C = sides(12.3, cz0, 52, cz1)
    bays = [16 + i * 5 for i in range(7)]
    with on(sh, C['s']):
        sh.use(*WALL); wall(sh, 40.5, ch, .5, [hole(along(C['s'], x, 6.5), 1.3, 2.2, 3.6) for x in bays])
    with on(sh, C['n']): sh.use('plaster', '#d8cbb6'); wall(sh, 40.5, ch, .5)
    with on(sh, C['e']): sh.use(*WALL); wall(sh, 6, ch + 1, .5)
    sh.use('plaster', '#d8ccb8')
    with sh.at(32.3, 0, 4, 90): A = vault(sh, -2.5, 2.5, -20.3, 20, 5.0, 1.5, 12, 4)
    for i, x in enumerate(bays):
        with on(c, C['s']):
            lx = along(C['s'], x, 6.5); window(c, lx, 1.3, 2.2, 3.6, 'round', TR, ('metal', '#3a3430'), cols=2, rows=4, depth=.3)
            c.use(*RED)
            for s in (-1, 1): c.drape(lx + s * 1.35, 5.0, .2, .6, 4.6, 3, .06, tie=(.6, .45, s), rows=5, two=False)
        with on(c, C['n']):
            lx = along(C['n'], x, 1.5); c.use(*OAK); wainscot(c, lx - 2.5, lx + 2.5, 1.3, (), 1.25, OAK)
            picture(c, ['king', 'land0', 'queen', 'land1', 'lord', 'prince', 'land0'][i], lx, 2.9, 1.8 if i in (1, 3, 6) else 1.2, fw=.12)
            with c.at(lx, 0, .3):
                if i % 2: cabinet(c, 1.6, .9, .45, OAK, top=MARB)
                else:
                    with c.at(0, 0, .05): urn(c, 1.2, MARB)
            if i % 2:
                with c.at(lx, .9, .3): vase(c, .5, '#3a5a90', 2)
        if i % 2 == 0: c.rec('volumes', kind='shaft', pos=(x, 3.2, 6.5), to=(x - 1.5, -.5, 2.5), radius=1.1, radius2=1.4, density=.2, only=DAY)
        if i % 2 == 1:
            with c.at(x, ch, 4): chandelier(c, .7, 1.6, 8, GOLD, 1, 16)
    for i in range(8):
        x = 13.5 + i * 5
        with c.at(x, 0, 4, 90):
            c.use(*TR); c.sweep([(-.25, -.25), (.25, -.25), (.25, .05), (-.25, .05)], [(px, py, 0) for px, py in A], up=(0, 0, 1))
            for s in (-1, 1):
                with c.at(s * 2.5, 0, 0, -90 * s): pilaster(c, 0, 5.0, .6, .25, cap=GOLD, mat=TR)
    with on(c, C['e']):
        P = hole(0, 0, 3, 4.4, 'round'); c.use(*TR); frame(c, P, .35, .2, open_bottom=True, steps=2)
        for s in (-1, 1):
            with c.at(s * 1.5, 0, .08): door_leaf(c, 1.5, 4.4, .1, 'round', OAK, side=-s, full=3)
    with c.at(32.3, 0, 4, 90):
        c.use(*TR)
        for s in (-1, 1): c.box(s * 2.4, 4.85, 0, .3, .25, 40, bev=.03)
    # west passage
    W_ = sides(-20, 2, -12.3, 6)
    for k in 'nsw':
        with on(sh, W_[k]): sh.use(*OAK); wall(sh, W_[k][4] + .6, 4.6, .4)
    sh.use('plaster', '#c8b8a0'); ceiling(sh, -20, 2, -12, 6, 4.6)
    with on(c, W_['w']):
        for s in (-1, 1):
            with c.at(s * 1.2, 0, .08): door_leaf(c, 1.2, 3.4, .1, 'flat', ('wood', '#4a2c1c'), side=-s)
    for k in 'ns':
        with on(c, W_[k]):
            picture(c, 'lord' if k == 'n' else 'land1', 0, 2.4, 1.2 if k == 'n' else 1.8)
            with c.at(2.2, 2.4, 0): sconce(c, light=k == 'n')

    # ---------------- salon
    Q = sides(12.6, -16, 20, -10, GY); bd = hole(0, 0, 3.4, 4.0, 'round')
    sh.use('plaster', '#e4dccf'); ceiling(sh, 12, -16, 20.5, -10, GY + 5)
    for k in 'nse':
        with on(sh, Q[k]): sh.use('wallpaper', '#c8b088'); wall(sh, Q[k][4] + .5, 5, .5, [bd] if k == 'e' else [])
        with on(m, Q[k]):
            hw = Q[k][4] / 2; wainscot(m, -hw, hw, 1.1, [(-2, 2)] if k == 'e' else [], 1.2, ('paint', '#e6dccb'))
            m.use(*TR); run(m, prof_cornice(.4, .3), -hw, hw, 4.6)
    with on(m, Q['e']):
        m.use(*TR); frame(m, bd, .25, .12, open_bottom=True, steps=2); curtains(m, 0, 0, 3.6, 3.9, ('velvet', '#a8782a'), z=.3, cw=.9)
    with on(m, Q['n']):
        picture(m, 'land1', 0, 2.7, 2.2, fw=.12)
        with m.at(0, 0, .5): sofa(m, 2.4, ('velvet', '#a8782a'), OAK)
    with on(m, Q['s']):
        picture(m, 'queen', -1.5, 2.7, 1.1); picture(m, 'king', 1.5, 2.7, 1.1)
        with m.at(0, 0, .35):
            cabinet(m, 1.8, .9, .5, OAK, top=MARB)
            with m.at(0, .9, 0): bouquet(m, .7)
    with m.at(16, GY + 5, -13): chandelier(m, .6, 1.0, 6, GOLD, 1, 12, True)
    rug(m, 'rug1', 16, -13, 3, 4.5, GY, 90)

    # ---------------- exterior
    o = B.mesh('outside', ao=1.5, ground=None, rays=6)
    o.use(*STONE); o.span(12.6, -14, -16.6, 20.6, GY - .05, -9.4, bev=0)
    o.span(-12.8, -14, -16.8, 12.8, 0, 16.8, bev=0, skip='Y')
    # outer skins
    E_ = sides(-12.7, -16.7, 12.7, 16.7, 0, False)
    for k, f in E_.items():
        src = S[k]; flip = [[(-px, py) for px, py in h] for h in H_[k]]
        with on(o, f):
            o.use(*STONE); wall(o, f[4], H + 1, .15, flip, back=False)
            o.use(*TRIM); run(o, prof_cornice(1.2, .8), -f[4] / 2, f[4] / 2, H)
            for h in flip: frame(o, h, .35, .2, open_bottom=min(p[1] for p in h) < .1 or abs(min(p[1] for p in h) - GY) < .1)
    o.use(*ROOF); o.box(0, H + 1, 0, 25, 7, 33, bev=0, taper=(.3, .6), skip='y')
    for sx, sz in ((-1, -1), (-1, 1), (1, 1)): tower(o, sx * 13, -14, sz * 17, 3.2, 30, STONE, ROOF, 12)
    # salon skin and balcony
    with o.at(20.6, GY, -13, 90):
        o.use(*STONE); wall(o, 7.4, 7, .1, [bd], back=False); o.use(*TRIM); frame(o, bd, .35, .2, open_bottom=True, steps=2); run(o, prof_cornice(.8, .5), -3.8, 3.8, 6.2)
        for y in (-6.5, -12): blind_window(o, 0, y, 2, 3.6)
    o.use(*STONE); o.span(12.6, GY, -16.7, 20.6, GY + 7, -16.5, bev=0); o.span(12.6, GY, -9.5, 20.6, GY + 7, -9.3, bev=0)
    o.use(*ROOF); o.box(16.6, GY + 7, -13, 8.4, 4, 7.8, bev=0, taper=(.2, .2), skip='y')
    o.use(*FLOOR); floor(o, 20.5, -16.3, 24.3, -9.7, GY)
    o.use(*TRIM); o.span(20.5, GY - .6, -16.4, 24.4, GY - .01, -9.6, bev=.05)
    for z in (-15.5, -13, -10.5): o.extrude([(0, 0), (3.2, 0), (3.2, -.3), (1.2, -1.2), (.4, -2.6), (0, -2.8)], .5, 20.6, GY - .6, z, bev=.03)
    gothic_rail(o, (24.15, GY, -16.15), (24.15, GY, -9.85)); gothic_rail(o, (20.6, GY, -16.15), (24.15, GY, -16.15)); gothic_rail(o, (20.6, GY, -9.85), (24.15, GY, -9.85))
    o.use(*TRIM)
    for z in (-16.15, -9.85): o.box(24.15, GY, z, .45, 1.25, .45); o.ball(24.15, GY + 1.45, z, .2, 8)
    # corridor skin
    o.use(*STONE); o.span(12.6, -14, 1, 52.6, -.05, 7, bev=0)
    with o.at(32.3, 0, 7.05):
        o.use(*STONE); wall(o, 40.5, ch + .5, .1, [hole(x - 32.3, 1.3, 2.2, 3.6) for x in bays], back=False)
    o.use(*ROOF); o.box(32.5, ch + .5, 4, 40, 3, 6.4, bev=0, taper=(.98, .2), skip='y')
    o.use(*STONE); o.span(12.6, 0, .9, 52.6, ch + .5, 1.0, bev=0); o.span(52.5, 0, 1, 52.7, ch + .5, 7, bev=0)
    # porch
    o.use('paving', '#c8bcae'); floor(o, -8, 16.6, 8, 24, 0)
    o.use(*STONE); o.span(-8, -14, 16.6, 8, -.02, 24, bev=0, skip='Y')
    o.use(*TRIM); balustrade(o, (-7.8, 0, 23.8), (7.8, 0, 23.8), 1.05, .4); balustrade(o, (-7.8, 0, 20), (-7.8, 0, 23.8), 1.05, .4); balustrade(o, (7.8, 0, 20), (7.8, 0, 23.8), 1.05, .4)
    for s in (-1, 1):
        column(o, s * 5.5, 0, 21.5, 8.5, .5, 14, TRIM, TRIM)
        with o.at(s * 4, 0, 17.6): urn(o, 1.4, TRIM)
    o.use(*TRIM); o.span(-6.6, 8.5, 16.6, 6.6, 9.5, 22.6, bev=.05)
    # the tower seen when the camera tilts up from the balcony
    far = B.mesh('far', ao=0, ground=None, noEdges=True, noshadow=True)
    with far.at(8, -14, -40, 60): facade(far, 36, 30, 6, 5, depth=12)
    tower(far, 26, -14, -36, 5, 34, STONE, ROOF, 18); tower(far, -6, -14, -52, 6, 44, STONE, ROOF, 22)
    with far.at(30, -14, 40, 200): facade(far, 40, 22, 7, 3, cheap=True, depth=12)
    tower(far, 52, -14, 34, 4, 30, STONE, ROOF, 14)
    far.use('grass', '#5a7a30'); floor(far, -400, -400, 70, 400, -14, 100)
    far.use(*STONE); far.span(66, -30, -400, 72, -13, 400, bev=0)
    town(far, 0, 0, 60, 220, 70, -14, 150, 330, seed=4)
    for i in range(30):
        a = radians(far.r.uniform(0, 360)); r_ = far.r.uniform(45, 65)
        far.put('nature/cypress' if i % 2 else 'nature/oak_lo', 10 + cos(a) * r_ * .8, -14, sin(a) * r_, 0, 1.3)
