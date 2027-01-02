"""An old Italian cafe on Leith Walk: varnished panelling, red vinyl booths and tall milkshakes."""
from _north import *

PINE, DARK, RED = ('wood', '#a87a44'), ('wood', '#3a2416'), '#7a1c1a'


def bench(s, L=1.5):
    """A fluted vinyl bench, x=0..L, back at z=0."""
    s.m(*DARK); s.box(0, 0, 0, L, .36, .46, skip='d'); s.box(0, .36, 0, L, 1.2, .08); s.box(-.02, 1.2, -.01, L + .02, 1.25, .12)
    s.m('vinyl', RED); s.rbox(.01, .35, .08, L - .01, .47, .52, .04, 2)
    u, v = np.meshgrid(np.linspace(0, L, int(L / .03) + 1), np.linspace(0, 1, 6))
    f = np.abs(np.sin(u / .15 * PI)) ** .5
    s.sheet(np.stack([u, .46 + v * .72, .09 + .05 * f + .03 * (1 - v)], -1), (0, 0, 1), c=s.tint * (.65 + .45 * f)[..., None])
    s.solid(0, 0, L, .5, 1.0)


def condiments(s, x, y, z):
    s.m('plastic', '#c01818'); s.lathe([(0, 0), (.03, 0), (.035, .1), (.02, .16), (.005, .2)], 10, x, y, z)
    s.m('plastic', '#d8a818'); s.lathe([(0, 0), (.03, 0), (.035, .1), (.02, .16), (.005, .2)], 10, x, y, z + .08)
    s.m('chrome', '#b8b8b8'); s.cbox(x, y, z - .13, .07, .1, .13); s.m('matte', '#f0f0e8'); s.cbox(x, y + .1, z - .13, .05, .015, .11, bev=-1)
    s.m('chrome', '#c0c0c0'); s.cyl(x + .08, y, z - .02, .03, .1, 10); s.m('matte', '#f0f0f0'); s.cyl(x + .08, y + .1, z - .02, .025, .02, 10)


def menu(s, x, y):
    with s.at(0, 0, .045): _menu(s, x, y)


def _menu(s, x, y):
    s.m('matte', '#e0d4a8'); flat(s, x - .22, y - .32, x + .22, y + .32, .0)
    s.m('matte', '#a02018'); letters(s, 'MENU', x, y + .2, .07, .003)
    s.m('matte', '#3a3028')
    for i in range(13): flat(s, x - .17, y + .15 - i * .033, x + .05 - (i % 3) * .04, y + .162 - i * .033, .003); flat(s, x + .11, y + .15 - i * .033, x + .17, y + .162 - i * .033, .003)


def build():
    Wd, Dp, H = 6.4, 9.0, 3.3
    ops = {'s': [W(-1.6, 2.6, 2.0, .7), D_(1.6, 1.1, 2.4, '#2a4a3a', d=dict(frame='#2a4a3a'))], 'w': [W(3.4, 1.4, 1.8, .9)], 'n': [D_(2.3, .9, 2.1, '#6a4a30')]}
    s = interior('cafe', Wd, Dp, H, ('plaster', '#c8b890'), ('lino', (.7, .6, .55)), ops, 'street', neglect=.4, ceil=('plaster', '#b8a888'), cornice=False,
                 skirt='#3a2416', light=1.8, rng=10, fit=dict(frame='#3a2a1c', cols=2, rows=2), seed=61)
    s.meta['sun'] = [30, 20]
    # banded panelling: honey pine between dark rails
    for side, runs in (('w', [(-4.5, 2.6)]), ('e', [(-4.5, 4.5)]), ('n', [(-3.2, 1.7)])):
        for a, b in runs:
            c = (a + b) / 2; L = (b - a) / 2
            with wallat(s, side, c):
                s.m(*PINE); s.box(-L, 0, 0, L, 2.5, .02, skip='bd', sub=.6)
                s.m(*DARK)
                for y, h in ((1.25, .12), (1.85, .14), (2.45, .1)): s.box(-L, y, .02, L, y + h, .04, skip='b')
                s.m('gloss', '#4a4034'); flat(s, -L, 2.6, L, 3.1, .01); s.m(*DARK); s.box(-L, 2.55, 0, L, 2.6, .05); s.box(-L, 3.1, 0, L, 3.16, .05)
    # booths down the west wall
    x0 = -Wd / 2 + .02
    for i, z in enumerate((1.6, -0.6, -2.8)):
        with s.at(x0, 0, z + 1.1, ry=PI):
            with s.at(-1.5, 0, 0): bench(s)
        with s.at(x0, 0, z - 1.1): bench(s)
        with s.at(x0 + .72, 0, z):
            s.m('matte', '#a89878'); rc(s, 0, .72, 0, 1.3, .04, .7, .012); s.m('chrome', '#b0b0b0'); s.cbox(0, .725, 0, 1.31, .025, .71, bev=-1)
            for k in (-.4, .4): s.cyl(k, 0, 0, .03, .72, 8); s.cyl(k, 0, 0, .18, .02, 12)
            s.solid(-.65, -.35, .65, .35, .76)
        condiments(s, x0 + .18, .76, z)
        with wallat(s, 'w', z): menu(s, .3 if i % 2 else -.3, 1.75)
        shade(s, x0 + .8, 2.3, z, H, '#b08050', 0, 5, '#ffc890', 'ball', .16); s.light(x0 + 2.2, 2.0, z, '#ffc890', .6, 5)
        A(s, f'b{i}a', x0 + .85, z + .72, ry=N); A(s, f'b{i}b', x0 + .85, z - .72, ry=S_)
        if i != 0:
            mug(s, x0 + .7, .76, z + .15); s.m('ceramic', '#f0f0e8'); s.lathe([(0, 0), (.08, 0), (.12, .015), (0, .01)], 14, x0 + .9, .76, z - .12)
    A(s, 'booth1', x0 + .85, 2.32, ry=N); A(s, 'booth2', x0 + .85, .88, ry=S_)
    # the counter on the east
    cx = 1.7
    s.m('formica', '#8a2a20'); s.box(cx, 0, -3.4, cx + .55, .95, 1.4, skip='d')
    s.m('chrome', '#c0c0c0')
    for y in (.15, .5, .85): s.box(cx - .01, y, -3.4, cx, y + .03, 1.4, bev=-1)
    s.m('formica', '#d8ccb0'); rc(s, cx + .25, .95, -1.0, .7, .05, 4.9, .015); s.solid(cx - .1, -3.4, cx + .6, 1.45, 1)
    for i in range(5):
        with s.at(cx - .45, 0, -2.9 + i * .95):
            s.m('chrome', '#c0c0c0'); s.lathe([(.2, 0), (.18, .03), (.03, .06), (.03, .68)], 10); s.m('vinyl', RED); s.lathe([(0, .68), (.18, .68), (.19, .73), (.16, .77), (0, .77)], 14)
        A(s, f'stool{i}', cx - .45, -2.9 + i * .95, ry=E)
    # cake under glass, till, urn
    with s.at(cx + .2, 1.0, .6):
        s.m('ceramic', '#f0f0f0'); s.lathe([(0, 0), (.08, 0), (.02, .1), (.16, .12), (0, .12)], 14); s.m('matte', '#5a3020'); s.cyl(0, .12, 0, .12, .1, 16); s.m('wax', '#f0e0d0'); s.cyl(0, .22, 0, .12, .02, 16)
        s.m('clear'); s.lathe([(.16, .12), (.16, .28), (.1, .36), (0, .38)], 16)
    with s.at(cx + .25, 1.0, -.4, ry=E):
        s.m('plastic', '#c8c0a8'); s.extrude_x([(-.18, 0), (.18, 0), (.18, .1), (-.05, .2), (-.18, .22)], -.18, .18); s.m('glow', '#30a060'); s.cbox(0, .22, -.12, .16, .06, .05)
    with s.at(cx + .25, 1.0, -2.6):
        s.m('chrome', '#c8c8c8'); s.lathe([(0, 0), (.16, 0), (.17, .5), (.12, .58), (0, .6)], 16); s.rod((-.15, .12, 0), (-.25, .12, 0), .015, 6)
    s.effect('steam', cx + .25, 1.6, -2.6, s=.5)
    with wallat(s, 'e', -1.0):
        units(s, 4.2, '#c8b898', ('formica', '#8a6a4a'), upper=False, sink=2, cooker=5)
        with s.at(-.9, .91, .3):  # espresso machine
            s.m('chrome', '#c8c8c8'); rc(s, 0, 0, 0, .8, .45, .45, .03); s.m('gloss', '#a01818'); s.box(-.41, .1, -.2, .41, .4, .2)
            for k in (-.2, .2): s.m('matte', '#111111'); s.rod((k, .22, .22), (k, .2, .4), .015, 6)
            for k in range(5): mug(s, -.3 + k * .15, .45, 0)
        with s.at(.2, .91, .3):  # milkshake mixer
            s.m('gloss', '#6ab0a0'); s.cbox(0, 0, 0, .3, .04, .2); s.cbox(0, 0, -.07, .06, .45, .05); rc(s, 0, .4, 0, .3, .1, .16, .03)
            s.m('chrome', '#c8c8c8')
            for k in (-.08, .08): s.cyl(k, .12, .03, .035, .16, 10, .045)
        s.m(*DARK)
        for y in (1.55, 1.95): s.box(-2.1, y, .02, 2.1, y + .03, .28)
        for i in range(22):
            if i % 3: bottle(s, -2 + i * .18, 1.58, .15, ['#c01818', '#e8c020', '#6a3a1a', '#f0a0b8'][i % 4], '#f0f0e8', .28)
            else: mug(s, -2 + i * .18, 1.58, .15)
        for i in range(12): tin(s, -1.9 + i * .33, 1.98, .15, BRIGHT[i % 8])
        sign(s, 'MILKSHAKES  ICE CREAM  COFFEE', 0, 2.85, .03, 0, 3.6, .4, '#7a1c1a', '#f0e0c0')
    A(s, 'counter', cx - .9, -1.4, ry=E); A(s, 'serve', cx + .85, -1.4, ry=W_)
    # jukebox by the door
    with s.at(2.75, 0, 2.8, ry=W_): jukebox(s)
    s.light(2.2, 1.2, 2.8, '#ff8040', .6, 3); A(s, 'juke', 1.9, 2.8, ry=E)
    with wallat(s, 'n', -.6): framed(s, 'harbour', 0, 1.9, 1.2); clock(s, 1.5, 2.2, .2, rim='#a01818')
    with s.at(-.2, 0, -4.1): plant(s, 1.3)
    with wallat(s, 's', .4):
        s.m(*PINE); s.box(-.6, 0, 0, .6, 2.5, .02, skip='bd'); s.m(*DARK)
        for y, h in ((1.25, .12), (1.85, .14), (2.45, .1)): s.box(-.6, y, .02, .6, y + h, .04, skip='b')
        with s.at(0, 0, .045): framed(s, 'castle', 0, 1.75, .6)
    with wallat(s, 's', 2.7):
        s.m(*DARK); s.box(-.4, 1.7, 0, .4, 1.8, .03)
        for i in range(4): s.m('gold', '#a08040'); s.rod((-.3 + i * .2, 1.75, .03), (-.3 + i * .2, 1.8, .1), .01, 5)
        s.m('cloth', '#4a4a3a'); heapof(s, -.1, 1.35, .12, .4, .8, .16, seed=3, sq=.5)
    with wallat(s, 's', -1.6):
        s.m('cloth', '#e8e0c8'); drape(s, -1.3, 1.3, .75, 1.3, '#e8e0c8', z=.05, depth=.02)
    s.effect('shaft', -1.6, 2.0, 4.3, d=[0, -.4, -1], len=5, w=1.8, i=.06, c='#e0e8f0'); s.effect('motes', -1.8, 0, 2.5, r=1.5)
    shade(s, .3, 2.5, -1, H, '#b09070', .8, 7, '#ffd8b0', 'ball', .2); shade(s, .3, 2.5, 2.2, H, '#b09070', .6, 7, '#ffd8b0', 'ball', .2)
    A(s, 'start', 1.5, 3.7, ry=N); A(s, 'door', 1.6, 4.0, ry=S_); A(s, 'mid', -.4, 1.0, ry=E); A(s, 'mid2', .5, 1.0, ry=W_); A(s, 'aisle', -1.1, 1.6, ry=W_)
    for i in range(6):
        a = i / 6 * 2 * PI; A(s, f's{i}', -.2 + math.sin(a) * .8, .2 + math.cos(a) * .8, -.2, .2)
    grime(s, .4, seed=3)
    return planned(s)
