"""The Rentons' home: a tidy, slightly dated living room and the parents' bedroom next door."""
from _south import *

TEAK = ('wood', '#8a5632')


def build():
    H = 2.6; z0, z1 = -3.0, 2.8
    s = interior('home', (-4.8, z0, 4.8, z1), H, 'suburb', .15, 21, sub=.5)
    L = Rm(s, -4.8, z0, .44, z1, H); Bd = Rm(s, .56, z0, 4.8, z1, H)
    fit = dict(cols=2, rows=2, frame='#ece8dc')
    # living room
    L.win('w', -.6, 2.0, 1.35, .85); L.door('s', -.5, .86, 2.04, '#e8e0cc'); L.door('s', -3.6, .86, 2.04, '#e8e0cc')
    L.shell(('wallpaper3', '#e8d8b8'), ('carpet', tone('carpet', '#8a5a40', .8)), ('plaster', '#ece6d8'), 1.6, 8, fit, skirt='#e8e0cc', skip='e', cornice=True)
    Bd.win('n', 3.0, 1.5, 1.3, .95); Bd.win('e', -.4, 1.2, 1.3, .95)
    Bd.shell(('wallpaper4', '#d8c0c0'), ('carpet', tone('carpet', '#7a6a78', .8)), ('plaster', '#ece6d8'), 1.5, 7, fit, skirt='#e8e0cc', skip='w')
    part(s, (.5, z0), (.5, z1), H, ('wallpaper3', '#e8d8b8'), [(3.0, 1.0, 2.05)], .12, ('wallpaper4', '#d8c0c0'), '#e8e0cc', '#e8e0cc')
    with s.at(.6, 0, -.5, ry=-H90): leaf_door(s, .95, 2.03, '#e8e0cc', ang=-1.62)

    with L.on('w', -.6): drapes(s, 0, 2.38, 2.0, .05, '#a8683a', 'velvet'); radiator(s, 0, 1.4)
    with L.on('s', -3.6):
        s.m('gloss', '#c8c0a0'); Q(s, -.25, 1.1, .25, 1.85, -.07)
    with L.on('s', .1): switch(s, 0)
    with L.on('w', 1.6): frame_pic(s, 0, 1.65, .8, .55, 'country', '#6a4a2a', mount='#e8e0cc')
    with L.on('w', -2.3): frame_pic(s, 0, 1.6, .35, .45, 'cottages', '#6a4a2a')

    # television corner
    with s.at(-2.2, 0, -2.68):
        cabinet(s, 1.3, .5, .48, TEAK, 1, 2, 'doors')
        crt(s, -.1, .5, 0, .66, '#5a3a24', wood=True)
        flowers_(s, .5, .5, .05, ('#e8a0b0', '#f0e0e0'), 7, .1, 3)
    with s.at(-3.9, 0, -2.75):  # wall unit
        cabinet(s, 1.4, .8, .45, TEAK, 2, 2)
        with s.at(0, .8, -.07):
            s.m(*TEAK); s.box(-.7, 0, -.15, .7, 1.2, -.13); s.box(-.7, 0, -.15, -.67, 1.2, .15); s.box(.67, 0, -.15, .7, 1.2, .15); s.box(-.02, 0, -.15, .02, 1.2, .15)
            for i, y in enumerate((.4, .8, 1.2)): s.m(*TEAK); s.box(-.7, y, -.15, .7, y + .03, .15)
            stock(s, -.65, -.05, 0, .1, .26, 'books'); stock(s, .05, .5, .43, .1, .24, 'books'); vcr(s, .35, 0, 0)
            for i in range(3): s.m('ceramic', '#e8eef4'); disc(s, -.5 + i * .18, .58, -.1, .08, 12); s.m('ceramic', '#3a5aa0'); disc(s, -.5 + i * .18, .58, -.098, .05, 12, .035)
            for i, x in enumerate((-.4, .3)):
                with s.at(x, .83, 0, rx=-.15): s.m('gold', '#b09050'); s.box(-.1, 0, 0, .1, .25, .015); s.m('paintings'); s.card(0, .03, .017, .14, .19, artrect(4 + i))
            s.m('ceramic', '#c8a060'); s.ball(-.45, .9, .05, .06, 8, sy=1.3)
    # electric fire on the north wall, right of the telly
    with L.on('n', -.6):
        s.m(*TEAK); s.box(-.7, 0, 0, .7, 1.1, .12, skip='bd'); s.box(-.78, 1.1, 0, .78, 1.16, .2, skip='b')
        s.m('walltile', '#c8b090'); Q(s, -.5, .1, .5, .95, .125); s.m('stone', '#a89880'); s.box(-.78, 0, 0, .78, .08, .45, skip='bd')
        s.m('gold', '#a08850'); s.box(-.32, .12, .12, .32, .72, .2, skip='b'); s.m('matte', '#151210'); Q(s, -.26, .18, .26, .62, .202)
        s.m('glow', '#c04010')
        for i in range(7): s.ball(-.2 + i * .066, .24 + (i % 2) * .03, .21, .04, 6, sy=.7)
        for i in range(2): s.box(-.2, .42 + i * .1, .2, .2, .44 + i * .1, .215)
        s.light(0, .5, .7, '#ff8a40', .7, 4.5, 'fire'); solid(s, -.75, 0, .75, .4, 1.1)
        with s.at(0, 0, 0): mirror(s, 0, 1.75, .8, .6)
        s.m(*TEAK); s.box(-.12, 1.16, .03, .12, 1.34, .13, bev=.02); s.m('matte', '#f0e8d0'); disc(s, 0, 1.25, .132, .06)
        for x, c in ((-.5, '#4a6a9a'), (.5, '#c8c0b0')): s.m('ceramic', c); s.lathe([(0, 0), (.04, 0), (.06, .1), (.03, .2), (.04, .24)], 10, x, 1.16, .1)

    # three-piece suite
    suite = ('velvet', '#8a6a48')
    with s.at(-2.2, 0, -1.0, ry=PI): sofa_(s, 2.5, suite, 3, pillows=(('chintz', None), ('velvet', '#a85a30')))
    with s.at(-4.15, 0, -1.75, ry=1.9): armchair_(s, suite, pillows=(('velvet', '#a85a30'),))
    with s.at(-3.75, 0, -.75): table_(s, .45, .45, .5, TEAK); mug_(s, .05, .5, 0, '#c84a3a'); papers(s, -.05, .5, .05, 2, .03)
    floorlamp(s, -4.5, .45, p=.5)
    rug_(s, -2.2, -1.9, 2.2, 1.1)
    with s.at(-2.2, 0, -1.95): table_(s, .9, .45, .42, TEAK); ashtray(s, .2, .42, 0); mug_(s, -.2, .42, .05); s.m('plastic', '#222222'); B(s, 0, .42, .08, .05, .02, .16)

    # dining table
    tx, tz = -2.0, .95
    with s.at(tx, 0, tz):
        table_(s, 1.2, .8, .75, TEAK)
        s.m('linen', '#ece4d0'); drape(s, 1.2, .8, .755, .16, .012, 10, 2)
        for x, z, a in ((-.4, 0, H90), (.4, 0, -H90), (0, -.22, 0)):
            plate_(s, x, .757, z, .12, food='#6a4028'); mug_(s, x * .8 + (0.2 if x == 0 else 0), .757, z + (.2 if x else 0), '#e8e4d8', a)
        s.m('ceramic', '#7a3a20'); s.lathe([(0, 0), (.06, 0), (.09, .07), (.06, .13), (.02, .16), (0, .17)], 12, .05, .757, .15); s.rod((.12, .82, .15), (.19, .88, .15), .015, 6, .01)
        for i, c in enumerate(('#f0f0f0', '#303030', '#c02020')): s.m('gloss', c); s.cyl(-.12 + i * .06, .757, .2, .02, .08 + i * .03, 8)
    for nm, x, z, a in (('mum', tx - .92, tz, E), ('dad', tx + .92, tz, W_), ('son', tx, tz - .72, S_)):
        with s.at(x, 0, z, ry=a): chair_(s, TEAK, ('velvet', '#6a7a4a'))
        anc(s, nm, x, z, a)
    with s.at(tx, 0, tz + .72, ry=PI): chair_(s, TEAK, ('velvet', '#6a7a4a'))
    anc(s, 'guest', tx, tz + .72, N)
    bulb(s, tx, 2.05, tz, H, 1.0, 7, shade_=('linen', '#e0b080', .24, .22))
    dome(s, -2.2, -1.6, H, .7, 7)
    with s.at(-2.1, 0, 2.55, ry=PI):
        cabinet(s, 1.5, .82, .42, TEAK, 1, 3, 'doors'); flowers_(s, -.45, .82, 0, ('#e8c040', '#f0f0e0'), 10, .16, 5)
        tel(s, .45, .82, 0, '#b8a888', .3)
        for i in range(3):
            with s.at(-.1 + i * .17, .82, -.05, rx=-.15, ry=(i - 1) * .3): s.m('wood', '#4a3020'); s.box(-.07, 0, 0, .07, .18, .012); s.m('paintings'); s.card(0, .02, .014, .1, .14, artrect(8 + i * 3))
    with L.on('s', -2.1): frame_pic(s, 0, 1.65, 1.0, .65, 'boats', '#b08a40', 'gold')
    with L.on('e', -1.8): clock(s, 0, 1.9, .16, '#8a5632')
    with L.on('e', 1.7): frame_pic(s, -.3, 1.6, .3, .4, 'leave', '#6a4a2a'); frame_pic(s, .2, 1.55, .3, .4, 'lilies', '#6a4a2a')
    with L.on('w', 1.9):
        with s.at(0, 0, .25): cabinet(s, .9, .75, .4, TEAK, 3, 1)
    plant(s, -4.5, 0, 1.05, 1.1, seed=2)
    with L.on('n', -1.4): socket(s, 0)

    # parents' bedroom
    bx, bz = 3.0, -1.75
    with s.at(bx, 0, bz):
        bed_(s, 1.5, 2.05, .52, ('quilt', '#e0c0c8'), '#f0ece8', ('velvet', '#a07888'), 1.15, base=('velvet', '#a07888'), seed=4)
        s.m('knit', '#8a6a8a'); drape(s, 1.54, .4, .58, .25, .015, 10, 3, .01, 'lr', z0=.7)
    for i, x in enumerate((bx - 1.15, bx + 1.15)):
        with s.at(x, 0, -2.7): cabinet(s, .45, .55, .4, TEAK, 2, 1)
        if i == 0: tlamp(s, x - .05, .55, -2.75, '#c8a0a8', p=.6); books_(s, x + .1, .55, -2.6, 2)
        else: tlamp(s, x + .05, .55, -2.75, '#c8a0a8', p=.5); s.m('plastic', '#6a2a20'); B(s, x - .12, .55, -2.6, .12, .08, .06)
    with Bd.on('n', 3.0): drapes(s, 0, 2.42, 1.5, .8, '#b08a98', 'linen'); nets(s, 0, .95, 2.25, 1.5)
    with Bd.on('e', -.4): drapes(s, 0, 2.42, 1.2, .8, '#b08a98', 'linen'); radiator(s, 0, 1.0)
    with s.at(4.52, 0, 1.6, ry=W_):
        cabinet(s, 1.1, .95, .48, TEAK, 4, 2)
        s.m('velvet', '#6a1020'); R(s, -.25, .95, 0, .24, .1, .16, .01); s.m('gold', '#d8b040'); B(s, -.25, 1.0, 0, .245, .01, .165)
        for i, c in enumerate(('#c8a0c0', '#a0c0d0', '#e0c080')): s.m('gloss', c); s.lathe([(0, 0), (.03, 0), (.035, .07), (.012, .1), (.015, .13), (0, .13)], 8, .15 + i * .1, .95, -.05)
    with Bd.on('e', 1.6): mirror(s, 0, 1.6, .7, .8, '#8a5632', 'wood')
    with s.at(1.6, 0, 2.48, ry=PI): wardrobe_(s, 1.5, 2.0, .58, TEAK); s.m('leather', '#6a4a30'); R(s, .2, 2.0, 0, .6, .2, .4, .03)
    with s.at(3.3, 0, 2.55, ry=PI):
        table_(s, 1.0, .42, .74, TEAK); s.m(*TEAK); s.box(-.3, .74, -.2, .3, 1.4, -.17); glassmirror(s, -.27, .8, .27, 1.37, -.168)
        s.m('ceramic', '#e0d0e0'); s.cyl(.3, .74, 0, .05, .06, 10)
    with s.at(3.3, 0, 2.0): stool_(s, .45, ('velvet', '#a07888'))
    with Bd.on('w', -1.8): frame_pic(s, 0, 1.6, .6, .45, 'lilies', '#b08a40', 'gold')
    rug_(s, 3.0, -.4, 1.6, .8, mat='carpet', c=tone('carpet', '#b8a0a8'))
    bulb(s, 2.7, 2.15, 0, H, .8, 6, shade_=('linen', '#e8c0c8', .2, .2))
    fill_light(s, -2.2, 2.0, 0, .5, 7); fill_light(s, 2.7, 2.0, 0, .4, 6)

    anc(s, 'start', -.5, 2.0, N); anc(s, 'door', -.5, 2.3, S_); anc(s, 'kitchen', -3.6, 2.2, S_)
    for i, x in enumerate((-2.9, -2.2, -1.5)): anc(s, f'sofa{i + 1}', x, -1.05, N)
    anc(s, 'armchair', -4.1, -1.76, 1.9); anc(s, 'tv', -2.2, -2.4, S_)
    anc(s, 'mid', -.3, -.4, N); anc(s, 'mid2', -.3, -1.5, S_)
    anc(s, 'bed', bx, bz - .1, S_); anc(s, 'bedside', 1.75, -1.5, E); anc(s, 'drawers', 3.85, 1.6, E); anc(s, 'wardrobe', 1.6, 1.8, S_); anc(s, 'hall', .5, 0, E)
    anc(s, 'window', -4.2, -.3, W_); anc(s, 'fire', -.6, -2.2, N)
    for i, (x, z) in enumerate(((-.3, .9), (.0, .3), (-.1, -.4), (-.5, -1.0), (-.6, -.2), (-.6, .4))): look(s, f's{i}', x, z, -.3, 0)
    return done(s, ('bedside', 'drawers', 'wardrobe', 'hall'))
