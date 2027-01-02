"""pot-study: the Fairy Godmother's office and brewing alcove."""
from arch import *
from furn import *

WALLC = ('plaster', '#c8b8d8'); PINK = ('paint', '#e4c4d4'); LILAC = ('paint', '#a8a0c8'); GOLD = ('gold', None)
PLUM = ('velvet', '#7a1a48'); WINE = ('velvet', '#8a2050')


def gothic_case(m, w, h, d=.7, kind='books', real=3, drape=True):
    """Tall pointed-arch bookcase, back on z=0."""
    P = hole(0, .9, w - .4, h - 1.1, 'point', 10); spring = min(p[1] for p in P if p[1] > 1)
    m.use(*PINK); m.extrude([(-w / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)], d, z=d / 2, holes=[P], back=False)
    m.use(*LILAC); frame(m, P, .1, .06, d, steps=2)
    m.use(*PINK); m.box(0, 0, d, w, .12, .08); m.box(0, .84, d, w + .02, .08, .12)
    for i in range(2):
        m.use(*LILAC); panel(m, (i - .5) * w * .45, .2, w * .4, .58, .03, .05, d); m.use(*GOLD); m.ball((i - .5) * .2, .5, d + .05, .03, 6)
    m.use('paint', '#6a5a80'); m.box(0, .9, .05, w - .4, h - 1.1, .05, bev=0)
    top = max(p[1] for p in P); y = .9; i = 0
    while y < top - .5:
        half = (w - .4) / 2
        if y + .4 > spring: half *= max(0, 1 - ((y + .4 - spring) / (top - spring)) ** 1.6)
        if half < .25: break
        m.use(*PINK); m.box(0, y - .03, d / 2, half * 2 + .1, .04, d - .1, bev=0)
        if kind == 'books':
            if i < real: book_row(m, -half, half, y + .01, d * .55, .36, .26, PASTEL)
            else: flat_books(m, -half, half, y + .01, d * .6, .4, ('books2', 'books3'))
        else:
            if i < real: bottle_row(m, -half, half, y + .01, d * .55, .32, (.14, .24))
            else: flat_books(m, -half, half, y + .01, d * .6, .4, ('pots0', 'pots1'))
        y += .46; i += 1
    if drape:
        m.use('silk', '#d890c0')
        for s in (-1, 1): m.drape(s * (w / 2 - .45), spring + .5, d + .04, .55, 1.8, 3, .05, tie=(.7, .3, s), rows=5)
    m.use(*GOLD); m.lathe([(.08, 0), (.1, .1), (0, .6)], w / 2, h, d - .1, 6)


def egg_chair(m):
    m.use(*LILAC)
    for i in range(4): a = i * pi / 2 + .78; leg(m, cos(a) * .35, sin(a) * .35, .3, .04)
    m.lathe([(0, .25), (.4, .28), (.55, .45), (.58, .8), (.5, 1.2), (.3, 1.5), (0, 1.6)], n=16, a0=60, a1=300, sharp=80)
    m.lathe([(0, .25), (.4, .28), (.55, .45)], n=16, a0=-60, a1=60)
    m.use(*WINE); m.lathe([(0, 1.55), (.27, 1.46), (.46, 1.18), (.53, .8), (.5, .45)], n=16, a0=60, a1=300, sharp=80)
    m.cushion(0, .4, .05, .9, .16, .9, .35, 3)
    m.use(*GOLD)
    for a in (60, 300):
        r_ = radians(a); m.tube([(rr * sin(r_), y, rr * cos(r_)) for rr, y in ((.55, .45), (.58, .8), (.5, 1.2), (.3, 1.5), (0, 1.6))], .025, 5)


def build(B):
    X, Z, H = 8, 8, 8
    m = B.mesh('main', ao=1.6, rays=10); sh = B.mesh('shell', ao=1.6, rays=8)
    sh.use('checker', '#d8c4d8'); floor(sh, -X, -Z, X, Z, 0, 2); floor(sh, -4.5, -14, 4.5, -8); floor(sh, 1.6, 8, 4.4, 11.2)
    S = sides(-X, -Z, X, Z)
    alc = hole(0, 0, 9, 7.2, 'ell'); dr = hole(-3, 0, 2.2, 3.5, 'round')
    wins = [(-1.0, 1.4, 2.2, 5.0), (5.6, 1.4, 1.8, 5.0)]
    for k, f in S.items():
        hs = {'n': [alc], 's': [dr], 'e': [hole(*w, 'point') for w in wins]}.get(k, [])
        with on(sh, f): sh.use(*WALLC); wall(sh, f[4] + .8, H, .4, hs)
        if k != 'w':
            with on(m, f):
                m.use(*PINK); run(m, prof_cornice(.6, .5), -8, 8, H - .6)
                wainscot(m, -8, 8, 1.2, {'n': [(-4.8, 4.8)], 's': [(-4.4, -1.6)]}.get(k, []), 1.4, LILAC, PINK)
    # vaulted ceiling with ribs
    sh.use('plaster', '#d8c8e0'); A = vault(sh, -8, 8, -8, 8, H, 2.5, 14, 4)
    for z in (-8, 8): sh.use(*WALLC); sh.extrude(A, .3, z=z + (.15 if z > 0 else -.15))
    m.use(*PINK)
    for z in (-7.8, -4, 0, 4, 7.8): m.sweep([(-.2, -.3), (.2, -.3), (.2, .05), (-.2, .05)], [(x, y, z) for x, y in A], up=(0, 0, 1))
    with m.at(1, H + 2.5, 0): chandelier(m, 1.3, 3.6, 12, GOLD, 2, 30, True)

    # west wall of shelves
    with m.at(-8, 0, 0, 90):
        for i in range(6):
            with m.at(-6.5 + i * 2.6, 0, 0): gothic_case(m, 2.6, 6.8, .75, 'books', 3)
        m.use(*PINK); m.box(0, 6.8, .4, 16, .3, .9, bev=.03); m.use(*GOLD); m.box(0, 6.75, .82, 16, .06, .06, bev=0)
    # alcove
    with on(m, S['n']):
        m.use(*PINK); frame(m, alc, .4, .3, open_bottom=True, steps=2); m.use(*GOLD); frame(m, grow_poly(alc, .4), .08, .2, open_bottom=True)
        m.use(*PLUM); swag(m, 0, 7.4, 10.4, 1.3, .75, 4); m.use(*GOLD); m.box(0, 7.35, .7, 10.4, .15, .2)
        for s in (-1, 1):
            picture(m, 'flowers0' if s < 0 else 'flowers1', s * 6.4, 3.4, 1.4, 1.9, fw=.12)
            with m.at(s * 6.4, 0, .4):
                cabinet(m, 1.6, 1.0, .5, LILAC, top=('marble', None))
                with m.at(0, 1.0, 0): bouquet(m, .8)
    Q = sides(-4.5, -14, 4.5, -8)
    for k in 'nwe':
        with on(sh, Q[k]): sh.use(*WALLC); wall(sh, Q[k][4] + .8, 7.5, .4)
    sh.use('plaster', '#b8a0c8'); ceiling(sh, -4.5, -14, 4.5, -8, 7.3)
    with on(m, Q['n']):
        for i in range(4):
            with m.at(-3.3 + i * 2.2, 0, 0): gothic_case(m, 2.2, 6.4 if i in (1, 2) else 5.6, .6, 'pots', 4)
    for k in 'we':
        with on(m, Q[k]):
            for i in range(2):
                with m.at((i - .5) * 2.1 + (-.3 if k == 'e' else .3), 0, 0): gothic_case(m, 2.1, 5.6, .55, 'pots', 3, False)
    with m.at(0, 0, -11.2):
        cauldron(m, 1.3, ('metal', '#4a4450'), fill=False, n=28)
        m.use(*GOLD); m.torus(0, .325 + 1.43 * .97, 0, 1.2, .05, 28, 5)
        m.use('glow', '#ff60c0')
        for i in range(6): a = i * 1.05; m.ball(cos(a) * .5, .1, sin(a) * .5, .12, 6, sc=(1, .6, 1))
    m.decal('sigil', 0, .02, -11.2, 5.5, 5.5, rx=-90, mat='decolit', tint='#c060ff')

    # curtains prop
    cr = B.prop('curtains', ao=0)
    for s, n in ((-1, 'l'), (1, 'r')):
        c = B.sub(cr, n, (s * 4.9, 0, .5), 0); c.use(*PLUM); c.drape(-s * 2.35, 7.3, 0, 4.7, 7.3, 12, .12, rows=4)
        c.use(*GOLD); c.box(-s * 2.35, .3, 0, 4.7, .12, .3, bev=0)

    # east windows, sofa
    with on(m, S['e']):
        for w in wins:
            window(m, *w, 'point', PINK, None, 'decolit', 'stained', 0, fw=.2)
            m.use('silk', '#e0a0c8')
            for s in (-1, 1): m.drape(w[0] + s * (w[2] / 2 + .3), 6.8, .25, .8, 6.7, 4, .07, tie=(.65, .4, s))
    m.rec('volumes', kind='shaft', pos=(8, 4, -1), to=(2, -.5, -2.5), radius=1.2, radius2=1.8, density=.2, color='#ffc0e8', intensity=.5)
    with m.at(6.7, 0, -4, -90): sofa(m, 3.0, WINE, LILAC)
    with on(m, S['e']): picture(m, 'fairy', -4, 3.2, 1.6, 2.1, fw=.16)
    with m.at(6.9, 0, 5.5, -90):
        cabinet(m, 1.6, 1.0, 1.0, LILAC, drawers=2, top=('marble', None))
        m.use('gloss', '#f0f0f8'); m.lathe([(.1, 0), (.18, .12), (.12, .25), (.03, .3), (0, .34)], -.3, 1.0, 0, 12)
        for i in range(3): m.lathe([(.03, 0), (.06, .08), (0, .02)], .2 + i * .15, 1.0, .1 * (i % 2), 8)
        stack(m, .4, 1.0, -.25, 3, PASTEL)
    # south wall
    with on(m, S['s']):
        m.use(*PINK); frame(m, dr, .25, .15, open_bottom=True, steps=2)
        picture(m, 'prince', -5.6, 2.8, .9); picture(m, 'flowers1', -.4, 2.8, 1.0)
        for x in (3.2, 5.6):
            with m.at(x, 0, 0): gothic_case(m, 2.4, 6.2, .6, 'books', 2)
        with m.at(1.2, 2.6, 0): sconce(m, n=3)
    doors(B, 'door', 2.2, 3.5, True, -100, kind='round', mat=('paint', '#b8a0c0'))
    sh.use('plaster', '#a08090')
    for k, f in sides(1.6, 8.4, 4.4, 11).items():
        if k != 'n':
            with on(sh, f): wall(sh, f[4] + .4, 3.8, .3)
    ceiling(sh, 1.6, 8, 4.4, 11.2, 3.7); m.light(3, 2.8, 9.8, '#ffc0a0', 8, 8)
    with m.at(-1.5, 0, 7.2, 180): egg_chair(m)

    # desk
    with m.at(-3, 0, -1.5, 90):
        m.use(*LILAC); m.box(0, .88, 0, 2.6, .07, 1.2, bev=.02)
        for s in (-1, 1):
            with m.at(s * .9, 0, 0): cabinet(m, .7, .9, 1.05, LILAC, drawers=3, top=LILAC)
        m.use(*LILAC); m.box(0, .3, -.5, 1.2, .58, .05); m.use(*GOLD); m.box(0, .86, .6, 2.6, .03, .03, bev=0)
        with m.at(1.05, .95, -.35): candlestick(m, .35)
        with m.at(-1.05, .95, -.35): bouquet(m, .45)
    with m.at(-4.4, 0, -1.5, 90): egg_chair(m)
    rug(m, 'rug2', 1.5, 1.5, 6, 6, tint=(.7, .6, .7))
    for x, z in ((7.2, 2.2), (7.2, -7.2), (-6.5, 7.3)):
        with m.at(x, 0, z): candelabra(m, 1.8, GOLD, 5, False)
    m.light(5, 3, 3, '#ffd0e8', 12, 12, kind='lamp', flicker=0, haze=0)
