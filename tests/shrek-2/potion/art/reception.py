"""pot-reception: the waiting room inside the cottage."""
from arch import *
from furn import *

WALLC = ('plaster', '#a8a4c4'); MAUVE = ('paint', '#9a6a8a'); BIRCH = ('wood', '#c09a68'); SEAT = ('velvet', '#a03a6a')


def lobby_chair(m):
    m.use(*BIRCH)
    for s in (-1, 1):
        m.beam((s * .28, 0, .28), (s * .28, .62, .22), .05, bev=0); m.beam((s * .28, 0, -.28), (s * .28, 1.0, -.3), .05, bev=0)
        m.box(s * .28, .6, -.02, .07, .04, .56, bev=.01); m.box(s * .28, .36, 0, .04, .06, .55, bev=0)
    m.box(0, .36, 0, .56, .05, .52, bev=0); m.box(0, .95, -.3, .6, .08, .05, bev=.01)
    m.use(*SEAT); m.cushion(0, .4, .02, .5, .1, .5, .2, 2); m.cushion(0, .55, -.28, .48, .38, .08, .2, 2)


def build(B):
    X, Z, H = 5, 4.5, 3.6
    m = B.mesh('main', ao=1.2); sh = B.mesh('shell', ao=1.2)
    sh.use('checker', '#c0a8b0'); floor(sh, -X, -Z, X, Z, 0, 1)
    sh.use('plaster', '#c8c0d0'); ceiling(sh, -X, -Z, X, Z, H)
    S = sides(-X, -Z, X, Z)
    fd, sd = hole(0, 0, 1.8, 2.8, 'round'), hole(along(S['e'], 5, -1), 0, 1.8, 2.8, 'round')
    wins = [hole(x, 1.2, 1.1, 1.5, 'round') for x in (-3, 3)]
    for k, f in S.items():
        with on(sh, f): sh.use(*WALLC); wall(sh, f[4] + .6, H, .3, [fd] + wins if k == 's' else [sd] if k == 'e' else [])
        with on(m, f):
            hw = f[4] / 2; gaps = [(-1.3, 1.3)] if k == 's' else [(-2.3, .3)] if k == 'e' else []
            m.use(*MAUVE); runs(m, prof_band(.12, .05), -hw, hw, 1.05, gaps); runs(m, prof_base(.2, .05), -hw, hw, 0, gaps); run(m, prof_cornice(.25, .2), -hw, hw, H - .25)
    # ceiling beams and light panels
    m.use('wood', '#6a4a50')
    for i in range(6): m.box(-4.2 + i * 1.68, H - .2, 0, .18, .2, 9, bev=.02)
    for x in (-2.5, 2.5):
        for z in (-1.5, 2):
            m.use('wood', '#6a4a50'); m.box(x, H - .08, z, 1.2, .08, .7); m.use('lamp', '#fff4e8'); m.box(x, H - .1, z, 1.05, .03, .55, bev=0)
    m.light(0, 3.0, 0, '#fff0f0', 14, 12, kind='lamp', flicker=0, haze=0); m.light(0, 2.6, -3, '#ffe0f0', 6, 7, kind='lamp', flicker=0, haze=0)

    # doors
    with on(m, S['s']):
        m.use('trim', '#8a8494'); voussoirs(m, 0, 1.9, .9, .35, .12, 9)
        for s in (-1, 1):
            for i in range(5): m.box(s * 1.07, i * .38, .05, .34 + (i % 2) * .1, .36, .14, bev=.02)
        for x in (-3, 3): window(m, x, 1.2, 1.1, 1.5, 'round', MAUVE, None, 'decolit', 'lattice', 0)
        m.use(*MAUVE); m.box(3.6 - 1.8, 0, .02, .2, H, .06); m.box(-1.8, 0, .02, .2, H, .06)
    with on(m, S['e']):
        m.use(*MAUVE); frame(m, sd, .18, .1, open_bottom=True, steps=2); m.decal('staff', -1, 3.15, .03, .8)
        picture(m, 'flowers1', 2.4, 2.1, .8); picture(m, 'land0', -3.4, 2.1, 1.1)
    doors(B, 'front', 1.8, 2.8, False, -100, kind='round', style='plank', mat=('planks', '#7a5a3a'))
    doors(B, 'staff', 1.8, 2.8, False, 100, kind='round', style='plank', mat=('planks', '#8a5a5a'))
    # vestibules
    sh.use('flag'); floor(sh, -1.6, 4.5, 1.6, 7.2); floor(sh, 5, -2.3, 8.2, .3)
    sh.use('lamp', '#c8d8b0'); sh.box(0, 0, 7.1, 3.2, 3.2, .1, bev=0); sh.use('wall'); sh.span(-1.8, 0, 4.8, -1.5, 3.2, 7.2, bev=0); sh.span(1.5, 0, 4.8, 1.8, 3.2, 7.2, bev=0); sh.span(-1.8, 3, 4.8, 1.8, 3.2, 7.2, bev=0)
    sh.use('rubble'); sh.span(5.3, 0, -2.5, 8.3, 3.2, -2.2, bev=0); sh.span(5.3, 0, .2, 8.3, 3.2, .5, bev=0); sh.span(5.3, 3, -2.5, 8.3, 3.2, .5, bev=0)
    sh.use('lamp', '#80c0b0'); sh.box(8.1, 0, -1, .1, 3.2, 2.6, bev=0)

    # curved reception desk
    with m.at(0, 0, -1.7):
        arc = [(1.35 * sin(a), -.5 + 1.05 * cos(a) * 1.0 + .0) for a in np.linspace(-1.9, 1.9, 17)]
        arc = [(x, z * .95) for x, z in arc]
        body = arc + [(x * .8, z * .6 - .1) for x, z in arc[::-1]]
        m.use(*MAUVE); m.slab(body, .86, bev=.01)
        m.use(*BIRCH); m.slab([(x * 1.05, z * 1.08) for x, z in arc] + [(1.0, -.55), (-1.0, -.55)], .06, y=.84, bev=.015)
        m.use('gold')
        for y in (.12, .7): m.tube([(x * 1.01, y, z * 1.01) for x, z in arc], .02, 4, cap=False)
        # desk clutter
        y = .9; open_book(m, -.1, y, -.15, 180, .9, 'page0', '#5a3a6a'); papers(m, .45, y, -.2, 4, .15); stack(m, -.75, y, -.25, 3, PASTEL)
        m.use('gloss', '#2a3a6a'); m.lathe([(.04, 0), (.05, .05), (.02, .08)], .3, y, -.35, 8)
        m.use('gold'); m.lathe([(.06, 0), (.05, .03), (0, .06)], -.4, y, .2, 8)
        with m.at(-1.0, y, .0):
            m.use('matte', '#8a8a70'); m.blob(0, .12, 0, .16, (1.2, .8, 1), 1)
            m.use('matte', '#4a7a3a')
            for i in range(7): a = i * .9; m.tube(spline([(0, .2, 0), (cos(a) * .1, .5, sin(a) * .1), (cos(a) * .25, .75 + (i % 3) * .1, sin(a) * .25)], 3), [.02, .02, .018, .016, .014, .01, .005], 4, cap=False)
    ic = B.prop('intercom', ao=.2)
    ic.use('gold'); ic.lathe([(0, 0), (.12, 0), (.1, .03), (.03, .06), (.02, .2)], n=12)
    ic.tube(spline([(0, .18, 0), (0, .3, -.05), (0, .36, .02)], 4), .02, 6)
    with ic.at(0, .36, .02, rx=75):
        ic.lathe([(.02, 0), (.04, .08), (.08, .14), (.15, .18), (.14, .185), (.07, .15), (.02, .08)], n=16, sharp=70)
        ic.use('potion', '#ff70d0'); ic.ball(0, .1, 0, .035, 8)
    with m.at(0, 0, -3.5): lobby_chair(m)

    # back wall
    for x in (-1.75, 0, 1.75):
        with m.at(x, 0, -4.25): cabinet(m, 1.7, 1.1, .5, BIRCH, drawers=3 if x else 0)
    stack(m, -2.1, 1.1, -4.25, 4, PASTEL); papers(m, 1.6, 1.1, -4.25, 3, .3)
    with m.at(2.2, 1.1, -4.25): vase(m, .4, '#6a8ac0', 2)
    bottle_row(m, -1.4, -.6, 1.1, -4.3, .25)
    with on(m, S['n']):
        picture(m, 'fairy', 0, 2.35, 1.3, 1.6, fw=.14)
        for s in (-1, 1):
            with m.at(s * 1.5, 2.2, 0): sconce(m)
            picture(m, 'flowers0' if s < 0 else 'prince', s * 3.4, 2.1, .8)
            m.use(*MAUVE); m.box(s * 2.75, 0, .03, .25, H, .08)
    with on(m, S['w']):
        picture(m, 'fairy', 1.5, 2.1, .9, fw=.12); picture(m, 'flowers1', -.6, 2.1, .8); picture(m, 'land1', -2.6, 2.1, 1.2)
        m.decal('clock', 3.3, 2.6, .03, .6)
        with m.at(.45, 2.2, 0): sconce(m)
    for i in range(6):
        with m.at(-4.6, 0, -2.0 + i * .8, 90): lobby_chair(m)
    for i in range(3):
        with m.at(4.6, 0, 1.5 + i * .85, -90): lobby_chair(m)
    with m.at(-2.8, 0, 1.2):
        table(m, 1.0, .7, .5, BIRCH)
        for i in range(4): m.decal(f'mag{i % 3}', -.3 + i * .2, .505 + i * .004, (i % 2) * .1 - .05, .22, .3, rx=-90, ry=i * 23 - 30)
    with m.at(-4.3, 0, -3.8): plant(m, 1.5, '#8a7aa0')
    with m.at(4.3, 0, -3.8): plant(m, 1.6, '#8a7aa0', 'reeds')
    with m.at(-4.4, 0, 3.9): plant(m, 1.2, '#8a7aa0')
