"""A high-street variety store: books, tapes and stationery down one side, groceries and toiletries down the other."""
from _south import *

BRAND, CREAM = '#1c3a6a', '#f0e8d0'
COVERS = ['#b02a20', '#e0b020', '#2050a0', '#2a7a4a', '#e8e0d0', '#202020', '#e06a20', '#6a2a80', '#d85a80', '#208a9a']


def cover(m, x, y, z, w, h, r, lean=.2):
    """A face-out book or magazine."""
    a, b = r.sample(COVERS, 2); a = mix(a, '#6a645c', .25)
    with m.at(x, y, z, rx=-lean):
        m.m('matte', a); m.box(-w / 2, 0, -.03, w / 2, h, 0, skip='bd')
        k = r.random()
        if k < .6:
            art(m, r.choice(('castle', 'railway', 'football', 'spy', 'action', 'film2', 'abstract', 'flowers', 'glen', 'stag', 'london', 'sunset', 'harbour', 'team')), 0, h * .39, w * .84, h * .62, .002)
        else:
            m.m('matte', b); disc(m, w * .1, h * .38, .002, w * .22, 10); Q(m, -w * .4, h * .12, w * .4, h * .2, .002)
        m.m('matte', b if k >= .6 else '#f4f0e4'); Q(m, -w * .4, h * .8, w * .4, h * .9, .002); Q(m, -w * .3, h * .74, w * .2, h * .77, .002)


def run(s, x0, x1, kind, r, h=1.75, d=.42, rows=5, trim=BRAND):
    """One face of shelving from x0 to x1, back at z=0."""
    with fine(s, 0):
        s.m('paint', '#d8d4c8'); s.box(x0, 0, 0, x1, .14, d, skip='bd')
        st = (h - .16) / rows
        for i in range(rows):
            y = .16 + i * st
            s.m('paint', '#e0dcd0'); s.box(x0, y - .025, 0, x1, y, d, skip='b')
            s.m('matte', '#f4f0e0'); Q(s, x0, y - .03, x1, y, d + .003)
            s.m('matte', '#e8c020')
            for t in np.arange(x0 + .2, x1 - .1, .7): Q(s, t, y - .028, t + .08, y - .003, d + .005)
            if kind == 'mags':
                for t in np.arange(x0 + .15, x1 - .1, .26): cover(s, t, y, d - .06, .21, .28, r, .35)
            elif kind == 'tapes':
                stock(s, x0 + .02, x1 - .02, y, d - .05, .2, 'videos', r)
            elif kind == 'face':
                for t in np.arange(x0 + .2, x1 - .15, .34): cover(s, t, y, d - .08, .2, .27, r, .18)
            elif kind == 'books':
                s.m('matte', '#2a2622'); Q(s, x0, y, x1, y + st - .03, d - .24)
                spines(s, x0 + .03, x1 - .03, y, d - .05, .26, r, depth=.16 if i < 2 else 0)
            else:
                stock(s, x0 + .02, x1 - .02, y, d - .06, st - .05, kind, r)
                if kind == 'goods' and i < 3:  # a few real tins and boxes proud of the row
                    t = x0 + r.uniform(.1, .6)
                    while t < x1 - .3:
                        c = r.choice(COVERS)
                        for k in range(r.randint(2, 4)):
                            if r.random() < .5 or i == 1: s.m('gloss', c); s.cyl(t + k * .09, y, d - .05, .04, .11, 8)
                            else: s.m('matte', c); B(s, t + k * .13, y, d - .07, .12, .2, .06, skip='db')
                        t += r.uniform(1.2, 2.4)


def gondola(s, x, z0, z1, west, east, r, label):
    L = z1 - z0; zc = (z0 + z1) / 2
    with fine(s):
        s.m('paint', '#cfcabd'); s.box(x - .04, 0, z0, x + .04, 1.8, z1, skip='d')
        s.m('paint', BRAND); s.box(x - .06, 1.8, z0, x + .06, 1.86, z1)
        for z in np.arange(z0, z1 + .01, L / 4): s.m('metal', '#8a8c90'); s.box(x - .46, 0, z - .02, x + .46, .14, z + .02, skip='d'); s.box(x - .06, 0, z - .02, x + .06, 1.8, z + .02, skip='d')
    seg = L / 2
    for side, kinds in ((-1, west), (1, east)):
        with s.at(x + side * .04, 0, zc, ry=side * H90):
            for i, k in enumerate(kinds): run(s, -L / 2 + i * seg, -L / 2 + (i + 1) * seg, k, r, rows=6 if k == 'tapes' else 5)
    for z, a in ((z1, 0), (z0, PI)):
        with s.at(x, 0, z, ry=a), fine(s, 0):
            s.m('paint', BRAND); s.box(-.46, 0, 0, .46, 1.86, .04, skip='bd')
            if z == z1:
              with s.at(0, 0, .04):
                run(s, -.42, .42, 'face' if 'books' in west else 'goods', r, 1.5, .3, 4)
                board(s, 'OFFER', 0, 1.68, .7, .24, '#f0c020', '#c01818', 0, .01, bold=.03)
            else:
                with s.at(0, 0, .04): run(s, -.42, .42, 'goods' if x >= 0 else 'books', r, 1.6, .25, 4)
    s.solid(x - .46, z0 - .28, x + .46, z1 + .33, 1.8)
    # hanging aisle sign
    with s.at(x + (1.5 if x <= 0 else 1.2), 0, z1 - .4), fine(s, 0):
        s.m('metal', '#666666')
        for sx in (-.5, .5): s.rod((sx, 2.75, 0), (sx, s.H, 0), .005, 4)
        board(s, label, 0, 2.6, 1.5, .32, BRAND, CREAM, -.015, .03, bold=.02)
        with s.at(ry=PI): text(s, label, 0, 2.6, .02, .16, 1.3, 'matte', CREAM, bold=.02)


def chiller(s, x0, x1, r):
    with fine(s, 0):
        s.m('paint', '#e4e4e0'); s.box(x0, 0, 0, x1, .5, .8, skip='bd'); s.box(x0, 2.0, 0, x1, 2.3, .8, skip='b'); s.box(x0, .5, 0, x1, 2.0, .1, skip='b')
        for x in (x0, x1 - .05): s.box(x, .5, 0, x + .05, 2.0, .8)
        s.m('glow', '#c8dce8'); Q(s, x0 + .05, 1.93, x1 - .05, 1.98, .7); s.m('glow', '#56646c'); Q(s, x0 + .05, .5, x1 - .05, 2.0, .105)
        s.m('paint', '#2a7a4a'); Q(s, x0, 2.05, x1, 2.25, .803); text(s, 'CHILLED FOODS', (x0 + x1) / 2, 2.15, .806, .12, x1 - x0 - .4, 'matte', '#ffffff', bold=.03)
        for i in range(4):
            y = .52 + i * .36; d = .72 - i * .1
            s.m('metal', '#a0a4a8'); s.box(x0 + .05, y - .02, .1, x1 - .05, y, d, skip='b')
            t = x0 + .1
            while t < x1 - .3:
                k = r.randrange(4); n = r.randint(3, 6)
                for j in range(n):
                    if t > x1 - .25: break
                    if k == 0: s.m('gloss', '#e8c050'); B(s, t + .08, y, d - .15, .14, .08, .2, skip='d'); t += .16   # cheese
                    elif k == 1: s.m('gloss', '#f0f0f0'); B(s, t + .05, y, d - .1, .08, .2, .08, skip='d'); s.m('gloss', '#3060c0'); B(s, t + .05, y + .06, d - .1, .083, .07, .083, skip='dt'); t += .1
                    elif k == 2: s.m('gloss', '#e88a60'); B(s, t + .1, y, d - .15, .18, .03, .22, skip='d'); s.m('gloss', '#202830'); B(s, t + .1, y, d - .15, .2, .012, .24, skip='d'); t += .22  # salmon
                    else: s.m('gloss', r.choice(('#f0f0f0', '#e07090', '#f0d060'))); s.cyl(t + .05, y, d - .1, .04, .1, 8); s.cyl(t + .05, y + .1, d - .1, .04, .1, 8); t += .1
                t += .05
    s.solid(x0, 0, x1, .8, 2.3)


def build():
    Wd, D, H = 11, 15, 3.3; r = random.Random(5)
    s, rm = box_room('shop', Wd, D, H, ('plaster', '#d8d2c0'), ('lino', (1.25, 1.25, 1.2)), [Gap('s', 0, 2.2, 2.4, walk=False), W('s', -3.3, 3.4, 2.0, .5), W('s', 3.3, 3.4, 2.0, .5), Dr('n', 4.6, 1.0, 2.1, '#8a8c90')],
                     'street', .2, 31, ('ceilingtile', None), 1.2, 10, dict(cols=2, rows=1, frame='#3a3e44'), skirt='#3a3e44')
    s.anchors.clear()
    # glazed entrance
    with rm.on('s', 0), fine(s):
        s.solid(-1.1, -.4, 1.1, 0)
        s.m('clear'); Q(s, -1.1, 0, 1.1, 2.4, -.15)
        s.m('metal', '#5a5e64')
        for x in (-1.1, -.04, 1.02): s.box(x, 0, -.2, x + .08, 2.4, -.1)
        s.box(-1.1, 0, -.2, 1.1, .15, -.1); s.box(-1.1, 2.3, -.2, 1.1, 2.4, -.1)
        for x in (-.15, .15): s.rod((x, .9, -.05), (x, 1.4, -.05), .015, 6)
        s.m('rubber', '#2a2a2c'); F(s, -1.3, 0, 1.3, 1.2, .008)
        for x in (-1.35, 1.35):  # security gates
            s.m('plastic', '#c8c8c0'); R(s, x, 0, .9, .06, 1.5, .5, .02); s.m('glow', '#c02020'); B(s, x, 1.5, .9, .03, .02, .1)
        board(s, 'EXIT', 0, 2.75, .6, .22, '#1a7a3a', '#ffffff', lit=True)
    for x in (-3.3, 3.3):
        with rm.on('s', x):
            for i in range(3):
                with s.at(-1 + i, 0, -.13, ry=PI): art(s, ('castle', 'sale', 'band')[i] if x < 0 else ('football', 'sale', 'film2')[i], 0, 1.6, .8)
            art(s, 'sale', .6 if x > 0 else -.6, 1.7, .9, None, -.12)
    # gondolas
    gondola(s, -3, -5.2, 2.6, ('books', 'books'), ('books', 'face'), r, 'BOOKS')
    gondola(s, 0, -5.2, 2.6, ('tapes', 'mags'), ('goods', 'goods'), r, 'MUSIC & TAPES')
    gondola(s, 3, -5.2, 2.6, ('goods', 'goods'), ('goods', 'goods'), r, 'GROCERIES')
    with rm.on('w', -1.3):
        s.m('paint', '#cfcabd'); s.box(-4.5, 0, 0, 4.5, 2.1, .03, skip='b'); run(s, -4.5, 0, 'books', r, 2.05, .36, 6); run(s, 0, 4.5, 'mags', r, 2.05, .36, 6); s.solid(-4.5, 0, 4.5, .36, 2.1)
        board(s, 'BOOKS  ·  MAPS  ·  STATIONERY', 0, 2.6, 5, .5, BRAND, CREAM)
    with rm.on('e', -1.5):
        chiller(s, -4, 1.5, r)
        s.m('paint', '#cfcabd'); s.box(1.7, 0, 0, 4.6, 2.1, .03, skip='b'); run(s, 1.7, 4.6, 'goods', r, 2.05, .36, 6); s.solid(1.7, 0, 4.6, .36, 2.1)
        board(s, 'HEALTH & BEAUTY', 3.15, 2.6, 2.8, .5, '#7a2a6a', CREAM)
    with rm.on('n', -1.2):
        s.m('paint', '#cfcabd'); s.box(-4, 0, 0, 4.6, 2.1, .03, skip='b'); run(s, -4, 0, 'books', r, 2.05, .36, 6); run(s, 0, 4.6, 'videos', r, 2.05, .36, 7); s.solid(-4, 0, 4.6, .36, 2.1)
        board(s, 'CALEDONIAN STORES', .3, 2.65, 6, .6, BRAND, '#f0c860', bold=.03)
    with rm.on('n', 4.6): board(s, 'STAFF ONLY', 0, 1.6, .5, .14, '#b01818', '#ffffff', -.09, .005)
    # promo table of hardbacks
    with s.at(-3.4, 0, 4.5):
        table_(s, 1.6, .9, .8, ('wood', '#a07a50'))
        for i in range(5):
            for j in range(2): books_(s, -.6 + i * .3, .8, -.2 + j * .4, r.randint(3, 7), i * 3 + j)
        with s.at(0, .8, 0): s.m('metal', '#888888'); s.rod((0, 0, 0), (0, .6, 0), .01, 4); board(s, 'SCOTTISH\nINTEREST', 0, .7, .5, .26, '#f0c020', BRAND, 0, .01)
    # sunglasses spinner
    with s.at(-1.9, 0, 4.3), fine(s, 0):
        s.m('chrome', '#aaaaaa'); s.cyl(0, 0, 0, .22, .03, 12); s.cyl(0, 0, 0, .02, 1.7, 6); s.post(0, 0, .25, 1.7)
        for i in range(8):
            for k in range(4):
                with s.at(0, .7 + i * .12, 0, ry=k * H90 + i * .2):
                    s.m('gloss', '#101010'); B(s, -.035, 0, .12, .055, .04, .01); B(s, .035, 0, .12, .055, .04, .01); s.m('metal', '#888888'); B(s, 0, .02, .06, .01, .01, .12)
    # tills
    with s.at(4.0, 0, 5.0, ry=W_):
        with fine(s):
            s.m('paint', BRAND); s.box(-1.3, 0, -.3, 1.3, .9, .3, skip='d'); s.m('formica', '#d8d0c0'); s.box(-1.33, .9, -.33, 1.33, .94, .33)
            s.m('rubber', '#1c1c1c'); s.box(-1.2, .94, -.2, -.1, .95, .2)
            s.m('plastic', '#cfc8b4'); R(s, .4, .94, -.05, .4, .12, .38, .01)
            with s.at(.4, 1.06, 0, rx=-.3): R(s, 0, 0, 0, .36, .06, .3, .01); s.m('matte', '#444444'); F(s, -.14, -.1, .14, .12, .062)
            s.m('plastic', '#333333'); s.rod((.55, 1.06, .1), (.55, 1.3, .1), .015, 6); B(s, .55, 1.3, .1, .2, .08, .06); s.m('glow', '#30d070'); Q(s, .47, 1.32, .63, 1.36, .132)
            for i in range(3):
                for j in range(6): s.m('gloss', r.choice(COVERS)); B(s, -1.1 + j * .16, .3 + i * .18, .33, .12, .1, .05, skip='b')
            s.m('metal', '#888888')
            for i in range(3): s.box(-1.2, .28 + i * .18, .3, -.1, .3 + i * .18, .37)
        s.solid(-1.3, -.3, 1.3, .33, 1.0)
    with rm.on('e', 5.0): run(s, -1.2, 1.2, 'goods', r, 1.9, .25, 6); s.solid(-1.2, 0, 1.2, .25, 1.9)
    # baskets
    with s.at(1.9, 0, 6.6), fine(s, 0):
        for i in range(6): s.m('plastic', '#b02020'); B(s, 0, i * .07, 0, .45, .2 if i == 5 else .07, .32, skip='d')
        s.m('matte', '#501010'); F(s, -.2, -.14, .2, .14, .552); s.solid(-.22, -.16, .22, .16, .6)
    # fruit stand by the door
    with s.at(-4.9, 0, 6.6, ry=H90), fine(s, 0):
        s.m('planks', '#a08058'); B(s, 0, 0, 0, 1.2, .7, .7, skip='d')
        for i, c in enumerate(('#e88a10', '#c02818', '#78a830')):
            s.m('planks', '#b89868'); B(s, -.4 + i * .4, .7, 0, .38, .1, .6, skip='d'); s.m('gloss', c)
            for k in range(12): s.ball(-.52 + i * .4 + (k % 3) * .12, .83 + (k // 12) * .05, -.2 + (k // 3) * .13, .055, 6)
        s.solid(-.6, -.35, .6, .35, .9)
    # ceiling
    for x in (-4.3, -1.5, 1.5, 4.3):
        for i, z in enumerate((-5, -1.5, 2, 5.3)): panel_light(s, x, z, H, .6, 1.5, .8, 8, light=(i + int(x)) % 3 == 0)
    with s.at(0, H, 6.5): s.m('gloss', '#151515'); s.ball(0, 0, 0, .12, 10)
    with rm.on('w', 5.5): s.m('chrome', '#c0c0c0'); s.ball(0, 2.7, .1, .3, 12, sz=.4)
    fill_light(s, 0, 2.5, 0, .6, 12); fill_light(s, 0, 2.5, -5, .5, 10)

    anc(s, 'start', 0, 6.4, N); anc(s, 'door', 0, 6.9, S_); anc(s, 'till', 3.2, 5.0, E); anc(s, 'clerk', 4.75, 5.0, W_); anc(s, 'guard', -3.9, 6.2, N)
    anc(s, 'mid', -1.5, 0, N); anc(s, 'mid2', -1.5, -1.4, S_)
    for i in range(12):
        c, row = i % 4, i // 4; x = (-4.55, -1.5, 1.5, 4.2)[c]; z = -4.2 + row * 3.0 + (i % 2) * .6
        anc(s, f'a{i}', x, z, E if i % 2 else W_)
    ringa(s, 's', 6, .3, 4.6, .9)
    anc(s, 'table', -3.4, 5.5, N); anc(s, 'shades', -1.9, 5.0, N); anc(s, 'chiller', 4.2, -2.5, E); anc(s, 'back', 4.4, -6.6, N)
    s.paths['patrol'] = [[-1.5, 3.6], [-1.5, -6.2], [1.5, -6.2], [1.5, 3.6]]
    s.paths['patrol2'] = [[4.2, 3.4], [4.2, -6.2], [-4.5, -6.2], [-4.5, 3.6]]
    return done(s, [f'a{i}' for i in range(12)] + ['till', 'clerk', 'guard'])
