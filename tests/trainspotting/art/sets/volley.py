"""The Volley: mustard paintwork, buttoned brown benches, a pool table and a long bar."""
from _north import *

MUST = '#b08a2a'


def build():
    Wd, Dp, H = 10.4, 12, 3.2
    ops = {'s': [D_(3.5, 1.1, 2.3, '#5a2a18', 'wood', d=dict(frame=MUST)), W(-2.6, 2.2, 1.3, 1.3), W(.6, 1.6, 1.3, 1.3)],
           'w': [D_(-2.0, .9, 2.15, MUST, d=dict(frame=MUST, panels=False)), D_(-3.6, .95, 2.15, '#6a5a2a', d=dict(frame=MUST, panels=False))],
           'e': [W(-1.6, 1.8, .7, 2.1), W(3.4, 1.8, .7, 2.1)]}
    s = interior('volley', Wd, Dp, H, ('woodchip', '#8a6a62'), ('pubcarpet', (.42, .36, .34)), ops, 'street', neglect=.7, ceil=('ceilingtile', '#a08a68'),
                 cornice=False, skirt=None, dado=('paint', MUST, 1.15), light=1.4, rng=9, fit=dict(frame=MUST, cols=3, rows=2), seed=41)
    r = s.rng
    # the bar
    with s.at(-3.6, 0, -3.75): bar(s, 8.0, ('wood', '#6a3a1c'), ('wood', '#4a2412'), taps=4)
    with s.at(4.4, 0, -3.75, ry=E): bar(s, 2.25, ('wood', '#6a3a1c'), ('wood', '#4a2412'), taps=0, brass=False)
    s.solid(-3.6, -6, -3.5, -4.3, 1.1); s.m('wood', '#6a3a1c'); s.box(-3.65, 0, -6, -3.55, 1.05, -4.35)
    s.m('lino', (.5, .45, .4)); ground(s, -3.55, -6, 3.8, -4.35, .01)
    with s.at(-3.4, 0, -6): backbar(s, 7.2, ('wood', '#5a3018'), '#a07030', 2.6)
    sign(s, 'THE VOLLEY', .2, 2.85, -5.95, 0, 2.6, .42, '#3a1a10', '#e0c070')
    for x in (-2.4, .2, 2.8):
        shade(s, x, 2.15, -4.05, H, '#a86a28', 1.3, 6.5, '#ffb060', 'cone', .2)
    s.light(.2, 2.0, -5.0, '#ffc080', 1.2, 6, 'fill')
    # till and the clutter of a bar top
    with s.at(.8, 1.0, -5.75):
        s.m('matte', '#3a3a3c'); rc(s, 0, 0, 0, .4, .2, .38, .02); s.m('glow', '#30a060'); flat(s, -.1, .22, .1, .28, .1); s.m('matte', '#222222'); s.cbox(0, .2, .05, .24, .1, .08)
    for x, f in ((-3.1, 1), (-2.9, .4), (-1.7, 0), (-.9, 1), (.3, .7), (1.6, 0), (1.75, 0), (3.4, .8), (4.0, 1)): pint(s, x, 1.08, -3.85 + r.uniform(-.05, .05), f, r.choice(['#b86a14', '#c89020', '#2a1208']))
    for x in (-2.2, .9, 3.0): ashtray(s, x, 1.08, -3.9)
    for x in (-2.6, -.4, 1.3): s.m('cloth', '#7a1a1a'); ground(s, x - .25, -4.0, x + .25, -3.75, 1.083)
    crisps(s, 3.7, 1.08, -3.85, '#2a6a3a')
    for x in (-3.0, -2.1, 1.4, 2.4):
        with s.at(x, 0, -3.3): stool(s)
        s.post(x, -3.3, .18, .8)
    # a card of crisps and a gantry
    with wallat(s, 'n', -4.4):
        s.m('matte', '#c8b890'); flat(s, -.3, 1.3, .3, 2.1, .03)
        for i in range(8): s.m('gloss', BRIGHT[i % 5]); rc(s, -.13 + (i % 2) * .26, 1.35 + (i // 2) * .18, .05, .16, .15, .05, .02)

    # pool table. The lamp hangs high so the playing camera stays clear of it.
    with s.at(2.5, 0, 1.0): pooltable(s)
    with s.at(2.5, 0, 1.0):
        s.m('paint', '#1e4a2a'); s.box(-.3, 2.92, -.8, .3, 3.05, .8); s.m('glow', '#c8c0a0'); s.quad((-.26, 2.915, -.76), (.26, 2.915, -.76), (.26, 2.915, .76), (-.26, 2.915, .76), sub=0)
        s.m('metal', '#222222')
        for z in (-.6, .6): s.rod((0, 3.05, z), (0, H, z), .01, 4)
    s.light(2.5, 2.4, .5, '#fff0d0', 1.8, 6); s.light(2.5, 2.4, 1.6, '#fff0d0', 1.4, 6, 'fill')
    s.effect('shaft', 2.5, 2.9, 1.0, d=[0, -1, 0], len=2.2, w=1.1, i=.05, c='#fff0d0')
    with wallat(s, 'e', 1.0):
        cuerack(s, -.6); cuerack(s, .3, 4)
        s.m('wood', '#4a2a18'); s.box(.8, 1.5, 0, 1.6, 1.9, .04, skip='b'); s.m('matte', '#111111'); flat(s, .85, 1.55, 1.55, 1.85, .042)
        s.m('matte', '#e8e0c8'); letters(s, '3', 1.02, 1.62, .16, .045); letters(s, '1', 1.38, 1.62, .16, .045)
    # the gang's table
    cx, cz = -2.5, 2.0
    with s.at(cx, 0, cz): roundtable(s, .55, .74)
    for i in range(6):
        x, z, a = P_('volley', f't{i}')
        with s.at(x, 0, z, ry=a):
            with s.at(0, 0, -.05):
                if i % 2: lowstool(s, '#5a2a1a')
                else: chair(s, '#5a3420', '#5a2a1a')
        ang = i / 6 * 2 * PI
        pint(s, cx + math.sin(ang) * .36, .74, cz + math.cos(ang) * .36, r.choice([1, .8, .5, 0, 1]))
    ashtray(s, cx, .74, cz); cigs(s, cx + .15, .74, cz - .1, .5); crisps(s, cx - .12, .74, cz + .12)

    # benches along the west and south walls
    with wallat(s, 'w', 4.6): banquette(s, 4.4, '#5a2e1c', 'vinyl', ('paint', MUST))
    with wallat(s, 's', -1.4): banquette(s, 3.2, '#5a2e1c', 'vinyl', ('paint', MUST))
    for i, (x, z) in enumerate(((-4.1, 1.2), (-4.1, 3.4), (-2.6, 4.9))):
        with s.at(x, 0, z, ry=E if i < 2 else 0): table(s, .9, .55, .72, ('wood', '#5a3420'), ('metal', '#1a1a1a'))
        pint(s, x + .1, .72, z + .1, r.choice([0, .5, 1])); pint(s, x - .1, .72, z - .15, 0); ashtray(s, x, .72, z - .05 + .2 * (i == 2))
    A(s, 'bench', -4.85, 1.2, ry=E); A(s, 'bench2', -4.85, 3.4, ry=E); A(s, 'bench3', -2.6, 5.65, ry=N)
    with s.at(-1.0, 0, 4.3):
        roundtable(s, .4, .74); pint(s, .1, .74, 0, .6); pint(s, -.15, .74, .1, 0)
    for k, (x, z) in enumerate(((-1.7, 4.3), (-.3, 4.3))):
        with s.at(x, 0, z, ry=face_to(x, z, -1, 4.3)): lowstool(s, '#5a2a1a')
        A(s, f'o{k}', x, z, -1, 4.3)
    shade(s, cx, 2.2, cz, H, '#a86a28', 1.5, 6.5, '#ffb060', 'drum', .25)
    shade(s, -1.0, 2.3, 4.3, H, '#a86a28', .9, 5, '#ffb060', 'drum', .2)
    shade(s, -.3, 2.4, -1.2, H, '#a86a28', 1.0, 6, '#ffb060', 'drum', .22)

    with s.at(.9, 0, 4.6):
        roundtable(s, .4, .74); pint(s, .1, .74, .1, 1); bottle(s, -.1, .74, -.1); ashtray(s, -.1, .74, .15)
    for k, (x, z) in enumerate(((.9, 3.9), (1.6, 4.7))):
        with s.at(x, 0, z, ry=face_to(x, z, .9, 4.6)): chair(s, '#5a3420', '#5a2a1a')
        A(s, f'o{k + 2}', x, z, .9, 4.6)
    # a pillar carrying the beam, hung with a shelf for drinks
    s.m('paint', MUST); s.cbox(-3.6, 0, -1.0, .3, H, .3, skip='dt'); s.solid(-3.75, -1.15, -3.45, -.85, 3)
    s.m('wood', '#4a2412'); s.cbox(-3.6, 1.05, -1.0, .7, .04, .7); pint(s, -3.35, 1.09, -.8, .5); ashtray(s, -3.85, 1.09, -1.2)
    s.m('paint', '#8a6c28'); s.box(-5.2, H - .25, -1.12, 5.2, H, -.88, skip='tlr')
    with wallat(s, 'e', -4.8):
        frame_pic(s, 0, 1.8, 1.0, .7, 'footy', 12, cols=('#d8d0b8', '#2a6a3a', '#f0f0f0'))
    with wallat(s, 'n', 4.5): frame_pic(s, 0, 1.9, .7, .5, 'stripes', 4, cols=('#e8e8e0', '#2a7a4a', '#e8e8e0'))
    # machines in the north-east and south-east
    with s.at(4.85, 0, -2.9, ry=W_): fruitmachine(s)
    s.light(4.2, 1.4, -2.9, '#c060ff', .5, 3)
    with s.at(4.85, 0, 4.6, ry=W_): jukebox(s)
    s.light(4.2, 1.2, 4.6, '#ff8030', .7, 3.5)
    A(s, 'juke', 4.0, 4.6, ry=E)
    with wallat(s, 'w', -.3): dartboard(s, 0, 1.73)
    s.m('matte', '#d8d0b0'); ground(s, -2.85, -.6, -2.8, 0, .006)
    A(s, 'darts', -2.7, -.3, ry=W_)
    # television up in the corner
    with s.at(-4.7, 2.15, -5.5, ry=.8):
        s.m('metal', '#222222'); s.cbox(0, -.04, 0, .6, .04, .5); tv(s, .62, '#2a5a2a', ('matte', '#222222'))
    # walls
    with wallat(s, 'w', -2.0):
        s.m('matte', '#e8e0c8'); flat(s, -.2, 1.6, .2, 1.75, -.095); s.m('matte', '#111111'); letters(s, 'GENTS', 0, 1.64, .07, -.093)
        s.m('chrome', '#aaaaaa'); flat(s, .3, 1.0, .4, 1.3, -.095)
    with wallat(s, 'w', -3.6):
        s.m('glow', '#1a8a3a'); s.box(-.2, 2.3, 0, .2, 2.45, .05, skip='b', bev=-1); s.m('matte', '#f0f0f0'); letters(s, 'EXIT', 0, 2.335, .08, .052)
        s.m('chrome', '#999999'); s.rod((-.35, 1.0, -.04), (.35, 1.0, -.04), .015, 6)
    with wallat(s, 'w', 2.4):
        frame_pic(s, -1.2, 1.95, .8, .55, 'footy', 1, cols=('#e8e0c8', '#2a6a3a', '#f0f0f0'), ); frame_pic(s, .2, 1.95, .6, .45, 'film', 3, cols=('#c8b898', '#6a5a48', '#3a3028'))
        frame_pic(s, 1.4, 1.95, .7, .5, 'footy', 5, cols=('#d8d0b8', '#3a6a3a', '#2a7a4a'))
        sconce(s, -.5, 2.0, p=.5); sconce(s, .8, 2.3, p=0)
    with wallat(s, 'e', -.2):
        mirror(s, -1.9, 1.75, .9, .6, ('wood', '#4a2a18'))
    with wallat(s, 'e', 3.0):
        frame_pic(s, -.6, 1.7, .5, .6, 'notice', 2, cols=('#e8e0c8', '#8a1a14', '#333333')); clock(s, .3, 1.75, .17, rim='#6a3a1c')
    with wallat(s, 's', -1.0):
        frame_pic(s, 0, 1.9, .7, .9, 'gig', 8, cols=('#1a1a1a', '#c8a040', '#e8e0c8'))
    with wallat(s, 's', 2.2):
        poster(s, 0, 1.7, .45, .6, 'notice', 11, .02, ('#e8d040', '#a01c1c', '#222222'), 'QUIZ')
    for c, w in ((-2.6, 2.2), (.6, 1.6)):
        with wallat(s, 's', c): drape(s, -w / 2, w / 2, 1.3, 1.95, '#c8b898', z=-.08, depth=.02)
    # a ceiling fan, stopped
    with s.at(.3, H, 3.6):
        s.m('wood', '#5a3420'); s.rod((0, 0, 0), (0, -.3, 0), .015, 5); s.cyl(0, -.4, 0, .1, .1, 10)
        for i in range(4):
            with s.at(0, -.36, 0, ry=i * PI / 2 + .3): s.box(.1, 0, -.07, .65, .015, .07, bev=-1)
    s.effect('motes', 2, 0, 1, r=3); s.effect('incense', cx, .8, cz, s=1.2)
    s.m('matte', '#3a2a20'); ground(s, 2.9, 5.0, 4.1, 5.95, .01)
    grime(s, .45, seed=5, low=.5)
    return planned(s)
