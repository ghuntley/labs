"""The day room of a seaside care home: mint walls, tall steel windows onto a balcony, chairs drawn up round the television,
and a long corridor running east to the fire door."""
from _north import *

MINT, CREAM = ('plaster', '#7fa8a0'), ('plaster', '#d8d0b4')
BEECH = ('wood', '#b08a58')
WHITE = '#e4e2d8'


def easychair(s, c, mat='tweed', tall=1.15, throw=None):
    """An institutional easy chair on a beech frame. Seat at 0.46."""
    s.m(*BEECH)
    for k in (-1, 1):
        x = k * .31
        s.beam((x, 0, .27), (x, .64, .24), .045); s.beam((x, 0, -.3), (x, .64, -.22), .045)
        rc(s, x, .62, .02, .07, .04, .62, .015)
        s.beam((x * .9, .3, -.25), (x * .9, .3, .25), .04)
    s.cbox(0, .28, .24, .58, .06, .04)
    s.m(mat, c); rc(s, 0, .32, .03, .56, .15, .56, .05, 2)
    with s.at(0, .36, -.24, rx=-.2):
        rc(s, 0, 0, 0, .56, tall - .36, .14, .05, 2)
        if tall > 1.1:
            for k in (-1, 1): rc(s, k * .27, tall - .75, .08, .08, .38, .2, .035)
    if throw:
        cloth_over(s, -.3, -.15, .32, .42, .49, throw, 'knit', int(tall * 10), .025, (10, 10), drop=.3, edge=.12)
    s.solid(-.33, -.33, .33, .33, 1.0)


def zimmer(s):
    """An aluminium walking frame, open toward -Z."""
    s.m('chrome', '#b8bcc0')
    for k in (-1, 1):
        x = k * .27
        s.tube([(x * 1.08, .03, -.24), (x, .8, -.18), (x, .84, -.12), (x, .84, .14), (x, .8, .2), (x * 1.08, .03, .26)], .012, 6)
        s.rod((x * 1.04, .4, -.21), (x * 1.04, .4, .23), .01, 5)
    for y in (.45, .78): s.rod((-.27, y, .21), (.27, y, .21), .011, 6)
    s.m('rubber', '#5a5e66')
    for k in (-1, 1):
        s.rod((k * .27, .84, -.1), (k * .27, .84, .06), .018, 8)
        for z in (-.24, .26): s.cyl(k * .29, 0, z, .018, .05, 6)
    s.solid(-.28, -.25, .28, .26, .85)


def stick_(s, x, z, lean=.25):
    with s.at(x, 0, z, rz=lean):
        s.m('wood', '#5a3420'); s.tube([(0, 0, 0), (0, .85, 0), (.02, .9, 0), (.07, .91, 0), (.11, .88, 0)], .013, 6)
        s.m('rubber', '#222222'); s.cyl(0, 0, 0, .018, .04, 6)


def teacup(s, x, y, z, c='#e8e4d8'):
    s.m('ceramic', c); s.lathe([(0, 0), (.05, 0), (.075, .012), (0, .006)], 12, x, y, z)
    s.lathe([(0, .008), (.026, .008), (.044, .07), (.04, .07), (.036, .056)], 12, x, y, z)
    s.tube([(x + .042, y + .06, z), (x + .066, y + .055, z), (x + .06, y + .03, z), (x + .033, y + .025, z)], .005, 4)
    s.m('shine', '#8a5a30'); s.lathe([(.037, .058), (0, .058)], 12, x, y, z)


def biscuits(s, x, y, z):
    s.m('ceramic', '#e8e4d8'); s.lathe([(0, 0), (.07, 0), (.11, .015), (0, .008)], 14, x, y, z)
    s.m('matte', '#c89858')
    for i in range(6): s.cyl(x + .05 * math.cos(i), y + .01 + (i % 2) * .006, z + .05 * math.sin(i), .028, .008, 10)


def teapot(s, x, y, z, c='#e8e4d8'):
    s.m('ceramic', c); s.lathe([(0, 0), (.07, 0), (.11, .08), (.08, .16), (.05, .17), (.02, .2), (0, .21)], 12, x, y, z)
    s.tube([(x + .1, y + .07, z), (x + .15, y + .11, z), (x + .18, y + .17, z)], [.022, .015, .011], 6)
    s.tube([(x - .09, y + .14, z), (x - .15, y + .13, z), (x - .15, y + .06, z), (x - .1, y + .05, z)], .011, 5)


def sidetable(s, h=.62, w=.5):
    table(s, w, w * .85, h, BEECH, BEECH)


def teatrolley(s):
    s.m('chrome', '#b8bcc0')
    for x in (-.38, .38):
        for z in (-.22, .22):
            s.rod((x, .08, z), (x, .9, z), .012, 6); s.ball(x, .04, z, .04, 8)
    s.tube([(.38, .9, -.22), (.46, .95, -.22), (.46, .95, .22), (.38, .9, .22)], .012, 6)
    s.m('formica', '#c8b898')
    for y in (.25, .82): s.cbox(0, y, 0, .8, .025, .48)
    s.m('chrome', '#c0c0c0'); s.lathe([(0, 0), (.12, 0), (.13, .05), (.13, .32), (.1, .38), (.02, .4), (0, .43)], 14, -.2, .845, 0)  # the urn
    s.rod((-.2, .9, .12), (-.2, .9, .2), .012, 6)
    for i in range(6): teacup(s, .05 + (i % 3) * .12, .845, -.1 + (i // 3) * .17)
    biscuits(s, .1, .275, 0); teapot(s, -.2, .275, 0, '#8a4a2a')
    s.solid(-.4, -.25, .4, .25, .9)


def flowers(s, x, y, z, cols=('#e8c040', '#e86a30', '#f0f0e8'), n=12, seed=1):
    r = random.Random(seed)
    s.m('ceramic', '#d8dce0'); s.lathe([(0, 0), (.05, 0), (.07, .1), (.04, .2), (.05, .24), (0, .22)], 10, x, y, z)
    for i in range(n):
        a, d, h = r.uniform(0, 6.3), r.uniform(.03, .16), r.uniform(.32, .48)
        p = (x + math.cos(a) * d, y + h, z + math.sin(a) * d)
        s.m('matte', '#3a6a2a'); s.rod((x, y + .2, z), p, .004, 3, caps=False)
        s.m('matte', r.choice(cols)); s.ball(*p, .035, 6, sy=.7)


def steelwin(s, w, y, h, cols=4, rows=3, open_=None):
    """A steel-framed window in the current wall frame, centred on x=0. `open_` is the column whose lower lights stand open."""
    z = -.15; f = .05; cw = w / cols; rh = h / rows
    s.m('paint', WHITE)
    s.box(-w / 2, y, z - .03, w / 2, y + f, z + .04); s.box(-w / 2, y + h - f, z - .03, w / 2, y + h, z + .04)
    s.box(-w / 2, y, z - .03, -w / 2 + f, y + h, z + .04); s.box(w / 2 - f, y, z - .03, w / 2, y + h, z + .04)
    s.box(-w / 2 - .06, y - .03, z, w / 2 + .06, y + .01, .08, skip='b')
    for i in range(1, cols): s.box(-w / 2 + i * cw - .025, y, z - .03, -w / 2 + i * cw + .025, y + h, z + .03)
    for i in range(cols):
        for j in range(rows):
            x0, y0 = -w / 2 + i * cw, y + j * rh
            if open_ is not None and i in open_ and j < rows - 1: continue
            s.m('paint', WHITE); s.box(x0, y0 + rh - .02, z - .02, x0 + cw, y0 + rh + .02, z + .02, bev=-1)
            s.m('pane'); flat(s, x0, y0, x0 + cw, y0 + rh, z)
    if open_ is not None:
        # the casements swung out over the balcony
        for n, i in enumerate(open_):
            left = n == 0; hx = -w / 2 + (i if left else i + 1) * cw; sg = 1 if left else -1
            with s.at(hx, y, z, ry=sg * 1.25):
                a, b = (0, cw) if left else (-cw, 0); hh = rh * (rows - 1)
                s.m('paint', WHITE)
                s.box(a, 0, -.02, b, .04, .02); s.box(a, hh - .04, -.02, b, hh, .02); s.box(a, 0, -.02, a + .04, hh, .02); s.box(b - .04, 0, -.02, b, hh, .02); s.box(a, rh - .02, -.02, b, rh + .02, .02, bev=-1)
                s.m('clear'); flat(s, a, 0, b, hh, 0); s.quad((b, 0, 0), (a, 0, 0), (a, hh, 0), (b, hh, 0), sub=0)


def drapes(s, w, top, c=(.75, .95, .9)):
    s.m('paint', WHITE); s.box(-w / 2 - .6, top, .08, w / 2 + .6, top + .03, .12, bev=-1)
    for k in (-1, 1):
        a, b = sorted((k * (w / 2 - .15), k * (w / 2 + .6)))
        drape(s, a, b, .05, top, c, 'chintz', .12, folds=6, depth=.05)


def handrail(s, x0, x1, y=.9):
    s.m(*BEECH); s.rod((x0, y, .08), (x1, y, .08), .022, 8)
    s.m('chrome', '#aaaaaa'); n = max(2, int((x1 - x0) / 1.2) + 1)
    for i in range(n):
        x = x0 + .1 + i * (x1 - x0 - .2) / (n - 1); s.rod((x, y - .05, 0), (x, y - .03, .08), .008, 4); s.rod((x, y - .03, .08), (x, y, .08), .008, 4)


def swingdoor(s, w=.8, h=2.15):
    """One leaf of a pair of swing doors, hinged at the origin."""
    s.m('wood', '#b89468'); s.box(0, 0, -.02, w, 1.1, .02); s.box(0, 1.8, -.02, w, h, .02); s.box(0, 1.1, -.02, w * .35, 1.8, .02); s.box(w * .65, 1.1, -.02, w, 1.8, .02)
    s.m('clear'); s.box(w * .35, 1.1, -.005, w * .65, 1.8, .005, bev=-1)
    s.m('chrome', '#b0b0b0'); s.box(.02, 0, -.023, w - .02, .25, .023, bev=-1); s.box(w - .16, .95, -.023, w - .04, 1.3, .023, bev=-1)


def extinguisher(s, x):
    s.m('gloss', '#b01818'); s.lathe([(0, .7), (.07, .7), (.075, .75), (.075, 1.1), (.03, 1.18), (0, 1.18)], 12, x, 0, .1)
    s.m('rubber', '#1a1a1a'); s.cbox(x, 1.18, .1, .1, .04, .03, bev=-1); s.tube([(x + .03, 1.18, .1), (x + .1, 1.1, .12), (x + .1, .85, .12)], .01, 4)
    s.m('matte', '#b01818'); flat(s, x - .1, 1.35, x + .1, 1.6, .006); s.m('matte', '#f0f0f0'); flat(s, x - .06, 1.42, x + .06, 1.5, .008)


def noticeboard(s, x, y, w=1.2, h=.8, seed=1):
    r = random.Random(seed)
    s.m(*BEECH); s.box(x - w / 2 - .04, y - h / 2 - .04, 0, x + w / 2 + .04, y + h / 2 + .04, .03, skip='b')
    s.m('baize', '#3a6a4a'); flat(s, x - w / 2, y - h / 2, x + w / 2, y + h / 2, .032)
    for i in range(8):
        px, py = x - w * .36 + (i % 4) * w * .24, y + (h * .22 if i < 4 else -h * .22)
        poster(s, px, py, .2, .27, 'notice', seed * 10 + i, r.uniform(-.08, .08), (r.choice(['#f0ece0', '#f0e0a0', '#e8c0c8', '#c0d8e8']), r.choice(BRIGHT), '#444444'), z=.036 + i * .0005)


def build():
    H = 3.0
    X0, X1, Z0, Z1 = -6.0, 3.0, -4.0, 4.0
    C1, CZ0, CZ1 = 13.0, .6, 3.4
    s = shell('carehome', (X0, Z0, C1, Z1), H, seed=111, view='upper', neglect=.15)
    s.meta['viewY'] = -3.4; s.meta['sun'] = [30, 200]
    r = s.rng
    wins = [(-2.2, 2.6, None), (1.2, 2.8, (1, 2))]
    ops = {'n': [W(c, w, 2.1, .55, fit='none') for c, w, _ in wins], 'w': [W(-.2, 1.8, 1.8, .8, fit='none')]}
    R = subroom(s, X0, Z0, X1, Z1, H, MINT, ('carpet', '#56606a'), ops, ceil=('plaster', '#e0ded4'), skirt='#d8d4c4', cornice=False, skip='e')
    for c, w, o in wins:
        with wallat(s, 'n', c):
            steelwin(s, w, .55, 2.1, 4, 3, o); drapes(s, w, 2.8)
            s.light(0, 1.7, .6, power=2.4, rng=10, kind='fill', ch=0)
            if o is None:
                with s.at(0, 0, .1): radiator(s, 1.6, .32, WHITE)
        s.effect('shaft', c, 2.0, Z0, d=[.3, -.55, 1], len=4.5, w=1.6, i=.05, c='#f0f4ff')
    with wallat(s, 'w', -.2):
        steelwin(s, 1.8, .8, 1.8, 3, 3); drapes(s, 1.8, 2.75)
        s.light(0, 1.7, .6, power=1.6, rng=8, kind='fill', ch=0)
        with s.at(0, 0, .1): radiator(s, 1.2, .5, WHITE)
    s.effect('motes', -.5, 0, -2, r=2.5)
    A(s, 'window', 1.2, -3.2, ry=S_); A(s, 'sill', 1.2, -3.75, ry=S_)

    # the balcony outside, with its railing
    s.m('render', '#d8d4c4'); s.box(X0 - 4, -.25, Z0 - 2.0, X1 + 6, -.05, Z0 - .3)
    s.box(X0 - 4, H, Z0 - .5, X1 + 6, H + .5, Z0 - .3)
    s.m('render', '#d8d4c4')
    edges = [X0 - 4] + [e for c, w, _ in wins for e in (c - w / 2, c + w / 2)] + [X1 + 6]
    for a, b in zip(edges[::2], edges[1::2]): s.quad((b, -3.4, Z0 - .31), (a, -3.4, Z0 - .31), (a, H, Z0 - .31), (b, H, Z0 - .31), sub=0)
    for c, w, _ in wins:
        a, b = c - w / 2, c + w / 2
        s.quad((b, -3.4, Z0 - .31), (a, -3.4, Z0 - .31), (a, .55, Z0 - .31), (b, .55, Z0 - .31), sub=0); s.quad((b, 2.65, Z0 - .31), (a, 2.65, Z0 - .31), (a, H, Z0 - .31), (b, H, Z0 - .31), sub=0)
    railing(s, [(X0 - 4, Z0 - 1.95), (X1 + 6, Z0 - 1.95)], -.05, 1.05, .5, '#1c1c1c', False)
    s.m('metal', '#1c1c1c')
    for y in (.3, .6): s.rod((X0 - 4, y, Z0 - 1.95), (X1 + 6, y, Z0 - 1.95), .012, 4)
    with s.at(-4.6, -.05, Z0 - 1.2): plant(s, 1.3)
    with s.at(3.6, -.05, Z0 - 1.1, ry=2.6): chair(s, '#d8d8d0', None, 'paint')

    # ---- the television corner
    tx, tz, ta = -4.9, -3.0, .75
    with s.at(tx, 0, tz, ry=ta):
        s.m('metal', '#2a2a2c')
        for x in (-.36, .36):
            for z in (-.24, .24): s.rod((x, .06, z), (x, .62, z), .015, 6); s.ball(x, .035, z, .035, 6)
        s.m('wood', '#6a4a30'); s.cbox(0, .6, 0, .8, .03, .55); s.cbox(0, .2, 0, .76, .03, .5)
        with s.at(0, .23, .05): vcr(s)
        for i in range(6): vhs(s, -.3 + i * .035, .23, -.15, 0, up=True)
        s.solid(-.4, -.28, .4, .28, .65)
    A(s, 'set', tx, tz, ry=ta, y=.63)
    A(s, 'tv', tx + math.sin(ta) * 1.0, tz + math.cos(ta) * 1.0, tx, tz)
    floorwire(s, [(tx, tz), (-5.5, -3.6), (-5.95, -3.5)])
    with wallat(s, 'w', -3.3): socket(s, 0, .35)
    with s.at(-3.9, 0, -3.7): plant(s, 1.1, '#4a7a3a', '#c8b8a0')

    # ---- chairs drawn up in two loose arcs, with a way through between them
    seats = [(-5.3, -.6, '#b08a2a', 'velvet', 1.2), (-4.9, .6, '#8a3a2a', 'tweed', 1.2), (-3.9, 1.4, '#6a5a3a', 'tweed', 1.15),
             (-2.6, -1.9, '#a85a2a', 'velvet', 1.05), (-2.3, -.8, '#7a4a5a', 'tweed', 1.2), (-2.9, 2.3, '#5a6a4a', 'tweed', 1.15)]
    for i, (x, z, c, mat, tall) in enumerate(seats):
        a = face_to(x, z, tx, tz)
        with s.at(x, 0, z, ry=a): easychair(s, c, mat, tall, '#8a2a2a' if i == 5 else '#6a7a8a' if i == 2 else None)
        A(s, f'c{i}', x + math.sin(a) * .05, z + math.cos(a) * .05, ry=a)
    with s.at(-5.55, 0, 0): sidetable(s, .6, .4); teacup(s, 0, .6, 0); mag(s, .05, .6, .02, .4)
    with s.at(-2.0, 0, -1.5): sidetable(s, .6, .42); teacup(s, -.05, .6, .05); biscuits(s, .05, .6, -.05)
    with s.at(-4.6, 0, 1.6, ry=.6): sidetable(s, .55, .45); news(s, 0, .55, 0, .3)
    with s.at(-5.4, 0, 1.5, ry=1.2): zimmer(s)
    with s.at(-1.6, 0, -.2, ry=-1.9): zimmer(s)
    stick_(s, -4.45, 1.05, .2); stick_(s, -2.2, -2.4, -.2)
    # knitting bag
    s.m('chintz'); heapof(s, -3.4, .15, 2.1, .35, .3, .2, seed=4, sq=.6)
    s.m('knit', '#c87a9a'); s.ball(-3.4, .32, 2.1, .07, 8)

    # ---- the far side of the room: a jigsaw table and an upright piano
    jx, jz = .6, -.6
    with s.at(jx, 0, jz):
        roundtable(s, .6, .74, BEECH, BEECH)
        s.m('baize', '#2a5a3a'); s.cbox(0, .74, 0, .7, .01, .55)
        for i in range(40):
            s.m('matte', r.choice(['#5a8ac0', '#7aa0d0', '#6a8a4a', '#a08060', '#d8d0c0']))
            px, pz = (r.uniform(-.25, .1), r.uniform(-.2, .2)) if i < 28 else (r.uniform(-.32, .32), r.uniform(-.25, .25))
            with s.at(px, .75, pz, ry=r.uniform(0, 3)): s.cbox(0, 0, 0, .04, .004, .04, bev=-1)
        teapot(s, .3, .74, .35); teacup(s, -.4, .74, .2); teacup(s, .1, .74, -.45)
    with s.at(jx + .2, 0, jz - 1.0, ry=-.2): easychair(s, '#8a6a4a', 'tweed', 1.0)
    A(s, 'c6', jx + .2, jz - .95, ry=-.2)
    with s.at(jx + 1.05, 0, jz + .1, ry=-1.6): easychair(s, '#4a6a7a', 'velvet', 1.0, '#c8a860')
    A(s, 'c7', jx + 1.0, jz + .1, ry=-1.6)
    s.prop('piano', -.6, 0, Z1 - .35, PI)
    with s.at(-.6, 0, Z1 - 1.0): lowstool(s, '#6a2a2a', .5)
    s.solid(-.8, Z1 - 1.2, -.4, Z1 - .8, .5)
    with s.at(-4.6, 0, Z1 - .2, ry=PI): shelfunit(s, 1.6, 1.1, .32, 3, BEECH, ['bits', 'books', 'books'])
    flowers(s, -5.0, 1.1, Z1 - .2, seed=6)
    s.m('gloss', '#c8a040'); s.cbox(-4.2, 1.1, Z1 - .2, .3, .06, .22)
    with s.at(2.5, 0, -3.5): plant(s, 1.6, '#3a6a2a', '#a86a4a')
    s.post(2.5, -3.5, .25, 1)
    with s.at(-2.6, 0, Z1 - .5, ry=PI): teatrolley(s)
    with s.at(1.4, 0, Z1 - .45, ry=PI): easychair(s, '#6a4a6a', 'tweed', 1.2)
    with s.at(2.3, 0, Z1 - .4, ry=PI - .3): zimmer(s)
    # a magazine rack and a standard lamp by the window
    with s.at(-.75, 0, Z0 + .35):
        sidetable(s, .7, .6); flowers(s, -.1, .7, 0, seed=9); mag(s, .15, .7, .05, .3, '#c8a040')
    with s.at(-5.6, 0, 2.9): floorlamp(s, '#c8b088', False)
    with s.at(.3, 0, 3.3): plant(s, 1.3, '#3a6a2a', '#c8b8a0')
    s.post(.3, 3.3, .22, 1)
    rug(s, jx, jz, 2.8, 2.8, .3)

    with wallat(s, 's', -2.6): framed(s, 'harbour', 0, 1.75, 1.1, fc='#8a6a40'); clock(s, 1.0, 2.2, .18, rim='#8a6a40')
    with wallat(s, 's', 1.4): framed(s, 'glen', 0, 1.8, 1.0, fc='#8a6a40')
    with wallat(s, 's', -4.6): framed(s, 'flowers', 0, 1.8, .6, fc='#c8b080')
    with wallat(s, 'w', 2.6): noticeboard(s, 0, 1.6, 1.3, .8, 2)
    with wallat(s, 'w', -2.6): framed(s, 'cottage', 0, 1.8, .8, fc='#8a6a40')
    with wallat(s, 'n', -4.9): framed(s, 'sunset', 0, 1.9, .8, fc='#8a6a40')
    with wallat(s, 'n', -.45):
        s.m('gloss', '#e8e4d8'); s.cbox(0, 1.3, .01, .1, .14, .02, bev=-1); s.m('matte', '#d02020'); s.rod((0, 1.3, .03), (0, .5, .03), .004, 4); s.ball(0, .5, .03, .02, 6)
    for k in 'nsw':
        with R.side(k):
            s.m('paint', '#d8d4c4'); s.box(0, H - .08, 0, R.len(k), H, .06, skip='bt', bev=-1)
    for x, z in ((-3.5, -.5), (.5, 1.0), (-3.0, 2.4)):
        s.m('glow', '#8a8478'); s.lathe([(0, H - .12), (.25, H - .08), (.3, H)], 14, x, 0, z)
        s.light(x, H - .5, z, '#fff0d8', .7, 7, 'fill')

    # ---- the wall between, with its double doorway
    dz = (CZ0 + CZ1) / 2
    partition(s, (X1 + .06, Z0), (X1 + .06, Z1), H, MINT, [(dz - Z0, 1.7, 2.2)], skirt='#d8d4c4', mat2=CREAM)
    with s.at(X1, 0, -1.8, ry=W_):
        framed(s, 'stag', 0, 1.8, 1.0, fc='#8a6a40')
        with s.at(0, 0, .25): cabinet(s, 1.4, .8, .42, BEECH, 3)
        flowers(s, -.4, .825, .25, ('#e8a0b0', '#f0f0e8'), 12, 8)
        s.m('chrome', '#c0c0c0'); s.lathe([(0, 0), (.06, 0), (.02, .05), (.015, .12), (.08, .2), (.09, .3), (0, .28)], 12, .3, .825, .25)
    with s.at(X1, 0, dz, ry=W_):
        sign(s, 'WAY OUT', 0, 2.5, .02, 0, .7, .2, '#1a7a3a', '#ffffff')
        extinguisher(s, -1.5)
    with s.at(X1 + .12, 0, dz - .85, ry=-.1): swingdoor(s, .82)
    with s.at(X1 + .12, 0, dz + .85, ry=.1): swingdoor(s, .82)
    A(s, 'gap', X1 - .6, dz, ry=E)

    # ---- the corridor
    cops = {'s': [D_(c, 1.0, 2.1, '#b8a888', d=dict(panels=False, frame=WHITE)) for c in (5.6, 9.4)],
            'n': [D_(7.4, 1.0, 2.1, '#b8a888', d=dict(panels=False, frame=WHITE)), W(10.8, 1.6, 1.3, 1.0)],
            'e': [D_(dz, 1.7, 2.2, '#8a9a90', d=dict(panels=False, frame=WHITE))]}
    subroom(s, X1 + .12, CZ0, C1, CZ1, H, CREAM, ('lino', (.85, .95, .9)), cops, ceil=('ceilingtile', '#d8d4c8'), skirt='#6a7a70', cornice=False, skip='w',
            dado=('paint', '#8aa89a', .95), fit=dict(frame=WHITE, cols=2, rows=2), light=1.6, rng=7)
    s.m('lino', (.85, .95, .9)); ground(s, X1 - .02, dz - .85, X1 + .14, dz + .85, .004)
    s.solid(X1, Z0, C1, CZ0, 3); s.solid(X1, CZ1, C1, Z1, 3)
    with wallat(s, 's', 7.5): handrail(s, -1.2, 1.2); noticeboard(s, 0, 1.65, 1.4, .8, 5)
    with wallat(s, 's', 11.5): handrail(s, -1.3, 1.3); framed(s, 'harbour', -.4, 1.7, .8, fc='#8a6a40'); extinguisher(s, .8)
    with wallat(s, 's', 4.2): handrail(s, -.6, .6)
    with wallat(s, 'n', 5.4): handrail(s, -1.2, 1.2); framed(s, 'glen', 0, 1.7, .9, fc='#8a6a40')
    with wallat(s, 'n', 9.0): handrail(s, -.8, .8); art(s, 'health', 0, 1.65, .7)
    for i, (k, c) in enumerate((('s', 5.6), ('s', 9.4), ('n', 7.4))):
        with wallat(s, k, c):
            s.m('matte', '#2a4a6a'); flat(s, -.12, 1.5, .12, 1.66, -.095); s.m('matte', '#f0f0f0'); letters(s, str(12 + i), 0, 1.54, .08, -.093)
            s.m('chrome', '#b0b0b0'); flat(s, -.45, .02, .45, .25, -.095)
    with wallat(s, 'n', 7.4): sign(s, 'STAFF ROOM', 0, 2.4, .02, 0, .8, .18, '#2a4a6a', '#ffffff')
    with wallat(s, 'e', dz):
        s.m('paint', '#6a7a70'); s.box(-.01, 0, -.1, .01, 2.2, -.08, bev=-1)
        s.m('chrome', '#b0b0b0')
        for k in (-1, 1): s.rod((k * .1, 1.0, -.03), (k * .75, 1.0, -.03), .018, 6)
        s.m('window', '#8aa0b0')
        for k in (-1, 1): flat(s, k * .42 - .15, 1.3, k * .42 + .15, 1.9, -.095)
        s.m('glow', '#1a8a3a'); s.box(-.3, 2.4, 0, .3, 2.6, .05, skip='b', bev=-1); s.m('matte', '#f0f0f0'); letters(s, 'EXIT', 0, 2.45, .1, .052)
    for x in (5.0, 8.2, 11.4): striplight(s, x, dz, H, 0, .9, 7, '#b8c0b8', '#f0f8ff')
    # obstacles to steer round
    with s.at(6.6, 0, CZ0 + .35): teatrolley(s)
    with s.at(9.6, 0, CZ1 - .5, ry=PI / 2 + .2):
        s.m('chrome', '#b0b0b0')
        for x in (-.4, .4):
            for z in (-.25, .25): s.rod((x, .08, z), (x, .95, z), .012, 6); s.ball(x, .04, z, .04, 6)
        s.m('cloth', '#6a8aa8'); heapof(s, 0, .6, 0, .8, .7, .5, seed=9, sq=.4)
        s.m('cloth', '#ecece6'); heapof(s, -.1, .98, 0, .5, .2, .4, seed=10); heapof(s, .2, 1.0, .05, .3, .2, .3, seed=11)
        s.solid(-.42, -.27, .42, .27, 1)
    with s.at(11.3, 0, CZ0 + .4, ry=.3): zimmer(s)
    s.m('rubber', '#3a3a3a'); ground(s, C1 - 1.2, dz - .8, C1 - .1, dz + .8, .006)
    A(s, 'hall', 4.4, dz, ry=E); A(s, 'door', C1 - .9, dz, ry=E); A(s, 'end', C1 - 1.3, dz, ry=E)

    A(s, 'start', -3.9, -1.9, ry=.9); A(s, 'lift', -3.95, -2.0, ry=.95)
    A(s, 'mid', -1.2, .8, ry=E); A(s, 'mid2', 0, .8, ry=W_)
    for i in range(6):
        a = i / 6 * 2 * PI; A(s, f's{i}', -.6 + math.sin(a) * 1.0, 1.4 + math.cos(a) * 1.0, -.6, 1.4)
    s.paths['out'] = [[-3.95, -2.0], [-3.2, -.2], [-1.6, 1.2], [1.5, 2.0], [4.5, 2.2], [8.0, 2.0], [11.7, 2.2]]
    grime(s, .15, seed=4)
    s.R_ = R
    return s
