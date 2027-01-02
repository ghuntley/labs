"""Swanney's room: red carpet, one window painted red, a green door to the back room."""
from _north import *


def redwin(s, o):
    """A sash window whose glass has been painted over in red."""
    x, y, w, h = o['x'], o['y'], o['w'], o['h']
    u, v = np.meshgrid(np.linspace(0, 1, 7), np.linspace(0, 1, 11))
    G = np.stack([x - w / 2 + u * w, y + v * h, np.full_like(u, -.16)], -1)
    k = .75 + .35 * fbm(u * 3, v * 5, 1.3, 3, 4) + .15 * v
    s.m('glow', '#8a0603'); s.sheet(G, (0, 0, 1), c=s.tint * k[..., None])
    s.m('paint', '#3a1410'); f = .06; x0, x1 = x - w / 2, x + w / 2
    s.box(x0, y, -.2, x1, y + f, -.1); s.box(x0, y + h - f, -.2, x1, y + h, -.1); s.box(x0, y, -.2, x0 + f, y + h, -.1); s.box(x1 - f, y, -.2, x1, y + h, -.1)
    s.box(x0, y + h / 2 - .03, -.2, x1, y + h / 2 + .03, -.1); s.box(x - .015, y, -.18, x + .015, y + h, -.13, bev=-1)
    for j in (1, 3): s.box(x0, y + h * j / 4 - .015, -.18, x1, y + h * j / 4 + .015, -.13, bev=-1)
    s.box(x0 - .08, y - .04, -.2, x1 + .08, y + .01, .06)


def build():
    Wd, Dp, H = 7.6, 8.6, 3.4
    red = W(-2.2, 1.3, 2.3, .7, fit='none')
    ops = {'n': [red, W(.2, 1.3, 2.3, .7), W(2.5, 1.3, 2.3, .7)],
           's': [D_(1.5, 1.0, 2.3, '#1e6a3a', d=dict(frame='#8a7a50'))],
           'w': [D_(-2.5, .95, 2.25, '#1f5a48', d=dict(frame='#b8a880'))]}
    walls = {'n': ('wallpaper4', (.75, .62, .5)), 'e': ('peeling', '#7a6454'), 'w': ('wallpaper2', (.55, .4, .36)), 's': ('peeling', '#6a5a60')}
    s = interior('swanney', Wd, Dp, H, walls, ('boards', '#7a6450'), ops, 'street', neglect=1.0, ceil=('plaster', '#8a7a62'), cornice=False, skirt='#4a3424',
                 light=1.2, rng=8, fit=dict(frame='#a89878', cols=2, rows=4), seed=31, reveal=('plaster', '#8a7a68'))
    cornice(s, '#8a7a62')
    s.meta['viewY'] = -7; s.meta['sun'] = [28, 200]
    with s.R_.side('n'):
        redwin(s, red)
        # a sheet nailed half across the east window
        drape(s, 5.6, 6.4, 1.5, 3.05, '#7a6a50', z=.06, sag=.25)
    s.light(-2.2, 1.8, -3.5, '#ff1a10', 4, 8); s.light(-1.2, 1.4, -2.0, '#ff2a18', 2.5, 6, 'fill')
    s.effect('shaft', -2.2, 2.0, -4.2, d=[.25, -.45, 1], len=4.5, w=1.0, i=.16, c='#ff2010')
    s.effect('shaft', .2, 2.2, -4.2, d=[.3, -.5, 1], len=4.5, w=.9, i=.06, c='#ffe8c0')
    s.effect('glow', -2.2, 1.9, -4.1, s=3.2, i=.35, c='#ff1808')
    s.effect('motes', .5, 0, -2, r=2.5)

    # the red carpet, laid short of the walls
    s.m('redcarpet'); ground(s, -3.1, -3.5, 3.2, 3.4, .012, sub=.5)
    s.m('cloth', '#5a1410')
    for a in ((-3.12, -3.52, 3.22, -3.48), (-3.12, 3.38, 3.22, 3.42), (-3.12, -3.5, -3.08, 3.4), (3.18, -3.5, 3.22, 3.4)): ground(s, *a, .014)
    for x, z, r in ((1.2, 1.5, 1.2), (-1.8, -1.2, 1.0), (.3, -1.8, .9), (-1.5, 2.6, 1.1)): spill(s, 'damp', x, z, r, a=.6, y=.016, rot=x)

    # ceiling coming away, a dead paper lantern
    peel(s, -3, 3, H, 14, '#8a7a62', 3, -3.8, 3.5)
    s.m('plaster', '#8a7a62'); s.lathe([(.45, H), (.4, H - .04), (.2, H - .06), (.08, H - .1)], 16)
    shade(s, 0, 2.55, 0, H - .1, '#3a2410', .35, 6, '#ff9a50', 'ball', .18)
    wire(s, (-3.8, 3.0, 1), (0, 3.3, 0), .35); wire(s, (0, 3.3, 0), (3.8, 2.9, -1.5), .4)

    # Swanney's corner: shelves in the alcove, a cluttered sideboard
    with wallat(s, 'w', -3.75):
        with s.at(0, 0, .17): shelfunit(s, .9, 2.3, .3, 6, ('paint', '#6a2a20'), ['bottles', 'bits', 'glasses', 'bottles', 'bits', 'books'])
    with wallat(s, 'n', -2.2):
        with s.at(0, 0, .3):
            cabinet(s, 1.3, .62, .45, ('paint', '#7a3a20'), 2)
            fizzy(s, -.45, .645, 0, '#d87a10'); fizzy(s, -.3, .645, .08, '#3a1a10', label='#c02020'); mug(s, .4, .645, .05, '#c8c0a0'); ashtray(s, .1, .645, .05)
            s.m('gloss', '#8a1a14'); rc(s, .3, .645, -.1, .26, .12, .16, .01)  # the cash tin
            s.m('gold', '#b09040'); s.cbox(.3, .7, -.018, .04, .03, .01, bev=-1)
    with wallat(s, 'n', -1.0): switch(s, 0, 1.3, '#b8a888'); stain(s, 'damp', 0, 2.6, .8, 1.2, .7)
    with wallat(s, 'n', 1.35):
        with s.at(0, 0, .25): radiator(s, .8, .6, '#a89a80')
    with wallat(s, 'n', .2):
        can(s, -.3, .71, -.05); bottle(s, .35, .71, -.05, '#1e3a1a'); ashtray(s, .05, .71, -.06)

    # the back door, shut, a draught excluder along its foot
    with wallat(s, 'w', -2.5):
        s.m('cloth', '#8a6a8a'); s.rod((-.45, .05, .08), (.45, .05, .08), .05, 8)
        s.m('matte', '#e8d8e0'); flat(s, -.12, 1.5, .12, 1.68, -.07)
        s.m('matte', '#c06080'); disc(s, 0, 1.59, -.068, .05, 10)

    # fireplace on the west wall with a two-bar fire
    with wallat(s, 'w', -.9):
        s.m('wallpaper2', (.55, .4, .36)); s.box(-1.0, 0, 0, 1.0, H, .3, skip='bdt'); s.solid(-1, 0, 1, .3, 3)
        with s.at(0, 0, .3):
            fireplace(s, 'wood', False, '#4a2c20', 1.5)
            with s.at(0, .03, .3): efire(s)
            s.light(0, .5, .9, '#ff6a30', 1.0, 4.5, 'fire')
            for i, x in enumerate((-.6, -.45, .5)): can(s, x, 1.21, .15)
            bottle(s, .65, 1.21, .15); mug(s, -.2, 1.21, .15, '#3a6a8a')
            poster(s, .1, 1.9, .6, .85, 'film', 4, .04, ('#1a1410', '#c8a040', '#8a1a14'), fade=.5)
        stain(s, 'soot', 0, 1.6, 1.2, .8, .5, .31)

    # the turquoise sofa on the east wall
    with s.at(3.3, 0, -.75, ry=W_):
        sofa(s, 2.0, '#1f8a90', 'velvet', 3, True)
        cushion(s, -.6, .45, -.05, .45, .16, .45, '#c8a030', rx=.9, ry=.3)
        cloth_over(s, .2, -.3, .8, .5, .5, '#6a3a5a', 'cloth', 5, .03, drop=.3)
    A(s, 'sofa', 3.2, -1.05, ry=W_)
    with wallat(s, 'e', -.75):
        poster(s, -.5, 1.9, .7, 1.0, 'sun', 2, -.03, ('#2a1a3a', '#e06a20', '#e8c040'), fade=.55); poster(s, .6, 1.8, .5, .7, 'gig', 7, .05, fade=.55)
        stain(s, 'drip', 1.4, 2.5, 1.0, 1.6, .8)
    with s.at(3.4, 0, 1.2, ry=W_):
        cabinet(s, .8, .5, .45, ('wood', '#6a4a30'), 2)
        with s.at(-.12, .525, 0): tv(s, .5, None, aerial=True)
        for i in range(4): vhs(s, .3, .525 + i * .027, .1, 1.5 + i * .1)
    # mattress under the east window side, and another in the south-west
    x, z, r = P_('swanney', 'f0')
    with s.at(x, .012, z, ry=r): mattress(s, 1.0, 1.95, .13, '#b8a888', '#4a5a3a', '#c8bca0', 3)
    x, z, r = P_('swanney', 'f2')
    with s.at(x - .2, .012, z, ry=r): mattress(s, 1.25, 1.95, .13, '#a89c88', '#7a4a2a', '#b8b0a0', 8, 'tweed')
    A(s, 'mattress', x - .2, z, ry=r)
    # cushions
    x, z, r = P_('swanney', 'cushion')
    with s.at(x, .012, z, ry=r):
        cushion(s, 0, 0, -.05, .8, .16, .75, '#1a7a7a'); cushion(s, .05, .12, -.5, .75, .26, .5, '#146468', rx=1.0)
    x, z, r = P_('swanney', 'f1')
    with s.at(x, .012, z, ry=r):
        cushion(s, 0, 0, 0, .7, .15, .7, '#8a6a2a'); cushion(s, 0, .1, -.42, .7, .24, .5, '#8a3a2a', rx=1.0)
    x, z, r = P_('swanney', 'f3')
    with s.at(x, .012, z, ry=r):
        s.m('cloth', '#5a4a7a'); heapof(s, 0, .22, -.5, .85, .5, .6, seed=4, sq=.9); cushion(s, 0, 0, 0, .7, .12, .7, '#6a5a8a')
    x, z, r = P_('swanney', 'f4')
    with s.at(x, .012, z, ry=r):
        cushion(s, 0, 0, 0, .7, .13, .7, '#a84a2a'); cushion(s, 0, .1, -.45, .7, .24, .5, '#3a5a44', rx=1.0)
    x, z, r = P_('swanney', 'f5')
    with s.at(x, .012, z, ry=r): cushion(s, 0, 0, 0, .65, .1, .65, '#8a7a48', ry=.4)

    # a crate for a table
    with s.at(1.5, .012, -1.3, ry=.3):
        crate(s, '#8a2a20'); s.m('plywood'); s.cbox(0, .3, 0, .55, .02, .45)
        ashtray(s, 0, .32, 0); can(s, .15, .32, .1); can(s, -.15, .32, -.1); mug(s, -.12, .32, .12, '#a83a2a'); cigs(s, .12, .32, -.1, .4)

    # the telephone on the floor by the south wall
    with s.at(-2.6, 0, 3.75, ry=2.6):
        crate(s, '#2a4a8a'); s.m('plywood'); s.cbox(0, .3, 0, .46, .02, .36)
        with s.at(0, .32, 0): phone(s, '#b8a888')
    floorwire(s, [(-2.6, 3.9), (-2.9, 4.2), (-3.4, 4.25), (-3.7, 3.6)])
    A(s, 'phone', -2.3, 3.2, -2.6, 3.75)

    # chalk on the green panel inside the front door
    with wallat(s, 's', 0):
        s.m('paint', '#1c5a50'); s.box(-.85, .5, 0, .85, 2.1, .03, skip='b')
        s.m('paint', '#3a9a4a'); s.box(-.92, .43, 0, .92, .5, .05, skip='b'); s.box(-.92, 2.1, 0, .92, 2.17, .05, skip='b')
        for k in (-1, 1): s.box(k * .885 - .035, .5, 0, k * .885 + .035, 2.1, .05, skip='b', bev=-1)
        s.m('matte', '#c8d8d0')
        letters(s, 'WELCOME TO', 0, 1.55, .17, .034, .018, .12, .1, seed=1); letters(s, "MOTHER", 0, 1.2, .22, .034, .022, .12, .1, seed=2); letters(s, "SUPERIOR'S", 0, .85, .17, .034, .018, .12, .1, seed=3)
    A(s, 'chalk', 0, 3.1, ry=0)
    with wallat(s, 's', -2.2):
        wallpeel(s, 0, 1.8, .9, 1.2, '#8a7a8a', ('plaster', '#7a6a58'), 2); wallpeel(s, .9, .9, .5, .6, '#8a7a8a', ('plaster', '#7a6a58'), 5)
        s.prop('coatrack', 0, 0, .05, 0, solid=False)
    with wallat(s, 's', 3.0):
        s.m('matte', '#3a3a3a'); s.box(-.2, 1.6, 0, .2, 2.1, .15, skip='b'); s.m('gloss', '#888880'); flat(s, -.1, 1.85, .1, 1.95, .152)  # the meter
        pipe(s, [(.1, 2.1, .05), (.1, H, .05)], .015, '#222222', 'matte')
    with wallat(s, 'w', 2.6):
        stain(s, 'damp', 0, 2.4, 1.6, 1.4, .8); poster(s, .3, 1.5, .45, .6, 'stripes', 9, -.06, fade=.5)
    with wallat(s, 'e', 2.7):
        wallpeel(s, 0, 2.0, 1.0, 1.3, '#9a7a68', ('plaster', '#6a5a50'), 7)
        with s.at(0, 0, .25): drawers(s, 1.0, .85, .45, 3, ('paint', '#8a7a50'), out=(1,))
        with s.at(-.2, .88, .25): tablelamp(s, '#8a2a14', '#3a4a3a')
        s.light(-.2, 1.4, .7, '#ff5a30', .9, 5)
        fizzy(s, .3, .88, .25, '#a8c0c8', cap='#2a5a9a')
    A(s, 'redwin', -1.5, -3.0, -2.2, -4.3)

    heap(s, 2.9, 0, 3.7, .8, .3, .6, seed=3); heap(s, -3.4, 0, 2.1, .6, .25, .6, ('#4a4a3a', '#7a6a5a'), 5)
    binbag(s, 3.4, 0, -3.9); binbag(s, 3.0, 0, -4.0, .8); carton(s, -3.4, 0, 3.9, .5, .4, .4, .3)
    with s.at(-3.3, 0, 2.9, ry=E + .3): stackchair(s, '#a84a2a')
    keep_ = [(v[0], v[1], .75) for v in PLAN['swanney']['a'].values()]
    litter(s, -3.5, -4, 3.5, 4, 46, ('can', 'can', 'bottle', 'paper', 'crisps', 'take', 'news', 'fizzy', 'mug', 'pizza'), .012, keep_)
    litter(s, -3.7, -4.2, 3.7, -3.6, 10, ('can', 'bottle', 'fizzy'))
    grime(s, .8, seed=3); wash(s, (-2.2, 1.7, -4.0), '#ff2010', 4.6, .75)
    return planned(s)
