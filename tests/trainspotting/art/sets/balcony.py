"""A two-level city pub on a Saturday night. The gang drinks on the gallery above a packed floor."""
from _north import *

Y = 3.5      # gallery floor
EDGE = 3.0   # z of the gallery's edge
MAH, TOP = ('wood', '#4a2214'), ('wood', '#3a1c10')


def rail(s, L, y=0):
    """Iron balustrade with a mahogany handrail, x=0..L."""
    s.m('metal', '#141414')
    n = int(L / .13)
    for i in range(n + 1):
        x = i * L / n; s.cbox(x, y, 0, .022, 1.0, .022, bev=-1, skip='td')
        if i % 2 == 0 and i < n: hoop(s, x + L / n, y + .78, 0, .11, .008, 10, 3, 'z')
    for h in (.12, .66, .9): s.box(0, y + h, -.015, L, y + h + .03, .015, bev=-1)
    s.m(*TOP); rc(s, L / 2, y + 1.0, 0, L + .04, .06, .12, .02)


def drinks(s, x, y, z, n=7, r=.3):
    R = s.rng
    for i in range(n):
        a = i / n * 6.28 + R.uniform(-.2, .2); d = r * R.uniform(.6, 1)
        px, pz = x + math.cos(a) * d, z + math.sin(a) * d
        s.m('matte', R.choice(['#e0c020', '#2a4a9a', '#e0c020']))
        with s.at(px, y, pz, ry=a): ground(s, -.05, -.05, .05, .05, .003)
        pint(s, px, y + .004, pz, R.choice([1, .8, .6, .3, 0, 1]), R.choice(['#c88a20', '#c88a20', '#b86a14']))
    ashtray(s, x, y, z)


def build():
    Wd, Dp, H = 14, 16, 7.2
    ops = {'n': [D_(4.6, 1.4, 2.5, '#3a1c10', 'wood', d=dict(frame='#3a1c10'))]}
    s = interior('balcony', Wd, Dp, H, ('wallpaper4', (.75, .6, .42)), ('pubcarpet', (.6, .45, .4)), ops, 'street', neglect=.45, ceil=('plaster', '#8a7a64'),
                 cornice=False, skirt=None, dado=('wood', '#4a2a18', 1.3), seed=73)
    cornice(s, '#8a7a64')
    r = s.rng
    # ---- the gallery
    s.m('pubcarpet', (.6, .45, .4)); s.box(-7, Y - .05, EDGE, 7, Y, 8, skip='d', sub=1, bev=-1)
    s.m('plaster', '#7a6a58'); s.quad((-7, Y - .3, EDGE), (7, Y - .3, EDGE), (7, Y - .3, 8), (-7, Y - .3, 8), sub=1)
    s.m(*MAH); s.box(-7, Y - .45, EDGE - .08, 7, Y + .02, EDGE + .02, skip='lr')
    s.m('gold', '#a08040'); s.box(-7, Y - .2, EDGE - .09, 7, Y - .17, EDGE - .08, bev=-1)
    for x in np.arange(-6.5, 7, 1.0): s.m(*MAH); s.tint = s.tint * 1.2; s.box(x - .4, Y - .4, EDGE - .1, x + .4, Y - .24, EDGE - .08, skip='b')
    s.floor(-7, EDGE, 7, 8, Y)
    s.solid(-7, EDGE - .05, 7, 8, 3)   # the space beneath is closed off
    for x in (-6.8, -3.4, 2.0):
        s.m('paint', '#2a1a14'); s.lathe([(.16, 0), (.16, .3), (.1, .45), (.09, Y - .8), (.16, Y - .5), (.18, Y - .4)], 12, x, 0, EDGE + .1)
    with s.at(-7, Y, EDGE + .05): rail(s, 12.4)
    # stairs down the east wall
    n = 20; rise, run = Y / n, .28
    with s.at(6.25, 0, EDGE - n * run, ry=PI):
        stairs(s, 1.4, n, rise, run, ('wood', '#5a3020'), rail=False)
        s.m('redcarpet')
        for i in range(n): s.box(-.5, i * rise, -(i + 1) * run, .5, (i + 1) * rise + .005, -i * run + .025, skip='dlr', bev=-1)
        s.m(*MAH); s.extrude_x([(0, 0), (-n * run, 0), (-n * run, Y + .1), (0, .35)], .68, .76)
        s.m('metal', '#141414')
        for i in range(0, n, 1): s.cbox(.72, (i + 1) * rise, -(i + .5) * run, .025, .95, .025, bev=-1)
        s.m(*TOP); s.beam((.72, 1.0, 0), (.72, Y + 1.0, -n * run), .1, .06)
        for z, y in ((0, 0), (-n * run, Y)): s.cbox(.72, y, z, .14, 1.15, .14); s.ball(.72, y + 1.22, z, .08, 10)
    s.solid(5.45, EDGE - n * run, 5.55, EDGE, 1.2); s.solid(5.45, EDGE - n * run - .05, 7, EDGE - n * run + .05, 1.2)
    A(s, 'stairs', 6.25, EDGE - n * run - .5, ry=S_); A(s, 'stairtop', 6.25, EDGE + .6, ry=N, y=Y)

    # ---- the gang's corner: backs to the rail
    seats = [('t0', -2.0, 3.55), ('t1', -1.3, 3.5), ('t2', -.55, 3.5), ('t3', .2, 3.5), ('t4', .9, 3.55)]
    for k, x, z in seats:
        with s.at(x, Y, z - .03): lowstool(s, '#6a1a1a')
        A(s, k, x, z, ry=S_, y=Y)
    for x in (-1.3, .2):
        with s.at(x, Y, 4.3): roundtable(s, .52, .72, ('wood', '#5a2c18'))
        drinks(s, x, Y + .72, 4.3, 9, .38)
    # the bench opposite, against panelling hung with prints
    with s.at(0, Y, 0):
        with wallat(s, 's', 1.8): banquette(s, 4.6, '#6a1a1a', 'vinyl', MAH, 1.2)
    # the women sit across the tables, their backs to the wall
    for k, x, tx in (('t5', -1.0, -1.3), ('t6', -1.7, -1.3), ('t7', .3, .2)):
        with s.at(x, Y, 5.15, ry=face_to(x, 5.15, tx, 4.3)): lowstool(s, '#6a1a1a')
        A(s, k, x, 5.15, tx, 4.3, y=Y)
    for x in (-1.6, .8):
        with s.at(x, Y, 6.95): roundtable(s, .4, .72, ('wood', '#5a2c18'))
        drinks(s, x, Y + .72, 6.95, 5, .26)
    with s.at(0, Y, 0):
        with wallat(s, 's', -.5):
            s.m('panel', '#6a4a34'); s.box(-4, 0, 0, 4, 3.0, .02, skip='bd', sub=.6)
            for i, (x, y, w) in enumerate(((-2.6, 1.9, .7), (-1.2, 2.0, .6), (.2, 1.85, .8), (1.5, 2.0, .6), (2.8, 1.9, .7))):
                framed(s, ['harbour', 'cottage', 'castle', 'glen', 'brewery'][i], x, y, w, fc='#3a2414', z=.02)
            sconce(s, -.5, 2.1, p=.8, r=6); sconce(s, 2.15, 2.1, p=.6, r=6); sconce(s, -3.4, 2.1, p=0)
    # more drinkers further along
    for i, x in enumerate((-5.0, 3.8)):
        with s.at(x, Y, 5.6): roundtable(s, .45, .72)
        drinks(s, x, Y + .72, 5.6, 5, .3)
        for j in range(3):
            a = j * 2.1 + i; px, pz = x + math.sin(a) * .85, 5.6 + math.cos(a) * .85
            with s.at(px, Y, pz, ry=a + PI): lowstool(s, '#6a1a1a')
            A(s, f'u{i * 3 + j}', px, pz, ry=a + PI, y=Y)
    for x in (-4.5, -1.5, 1.0, 4):
        shade(s, x, Y + 2.3, 5.2, H, '#b07a38', 1.3 if abs(x) < 2 else .9, 7, '#ffb468', 'drum', .28)
    with s.at(0, Y, 0):
        with wallat(s, 'w', 5.5): framed(s, 'brewery', 0, 1.7, 1.4, fc='#2a1a10'); sconce(s, -1.4, 1.9, p=.5)
        with wallat(s, 'e', 5.5): framed(s, 'whisky', 0, 1.7, .8); framed(s, 'stag', 1.4, 1.7, .9)
    A(s, 'start', 2.2, 5.8, ry=N, y=Y); A(s, 'rail', -.55, 3.45, ry=N, y=Y)
    for i in range(6): A(s, f'w{i}', -2.6 + i * .85, 3.5, ry=N, y=Y)

    # ---- downstairs
    with s.at(-5.5, 0, -5.9): bar(s, 8.5, MAH, TOP, taps=5)
    with s.at(-5.5, 0, -8): backbar(s, 8.5, MAH, '#a07030', 2.7)
    s.m(*MAH); s.box(-5.6, 0, -8, -5.5, 1.05, -6.5); s.box(3.0, 0, -8, 3.1, 1.05, -6.5); s.solid(-5.6, -8, 3.1, -5.9, 1.1)
    for x in (-4, -1.2, 1.6): shade(s, x, 2.6, -6.1, 3.4, '#b07a38', 1.4, 7, '#ffb060', 'cone', .25)
    s.m(*MAH); s.box(-5.7, 3.3, -8, 3.2, 3.5, -5.7)
    sign(s, 'THE GALLERY', -1.2, 3.4, -5.68, 0, 3, .3, '#3a1a10', '#e0c070')
    for x in np.arange(-5, 3, .7): pint(s, x + r.uniform(-.2, .2), 1.08, -6.0, r.choice([1, .5, 0, .8]))
    s.light(-1.2, 2.2, -7.2, '#ffc080', 1.4, 7, 'fill')
    A(s, 'bar', -1, -5.3, ry=N); A(s, 'keeper', -1, -7.0, ry=S_)
    # red-lit arches high on the north wall
    with wallat(s, 'n', -1.2):
        for i in range(5):
            x = -3.6 + i * 1.8
            s.m(*MAH); s.extrude([(x - .6, 4.2), (x + .6, 4.2)] + arc(x, 5.6, .6, 0, PI, 10), 0, .05)
            s.m('glow', '#7a1408'); s.face([(x - .5, 4.3, .055), (x + .5, 4.3, .055)] + [(a, b, .055) for a, b in arc(x, 5.6, .5, 0, PI, 10)], (0, 0, 1))
            s.m(*MAH); s.box(x - .02, 4.3, .05, x + .02, 6.1, .08, bev=-1); s.box(x - .5, 5.0, .05, x + .5, 5.04, .08, bev=-1)
    s.light(-1.2, 5, -7, '#ff4020', 1.0, 9)
    # the front door
    with wallat(s, 'n', 4.6):
        s.m('glow', '#1a8a3a'); s.box(-.25, 2.7, 0, .25, 2.9, .05, skip='b', bev=-1); s.m('matte', '#f0f0f0'); letters(s, 'EXIT', 0, 2.75, .1, .052)
        s.m('gold', '#b09050'); s.box(-.5, 1.0, -.1, .5, 1.05, -.05)
    A(s, 'exit', 4.6, -7.0, ry=S_); A(s, 'door', 4.6, -7.4, ry=N)
    # west wall: benches, tables, jukebox
    with wallat(s, 'w', 1.5): banquette(s, 6, '#5a1a1a', 'vinyl', MAH)
    for i, z in enumerate((.5, -1.5, -3.5)):
        with s.at(-5.8, 0, z): roundtable(s, .45, .72)
        drinks(s, -5.8, .72, z, 5, .3)
        A(s, f'd{i}', -6.62, z, ry=E)
        with s.at(-5.0, 0, z, ry=W_): lowstool(s, '#5a1a1a')
        A(s, f'd{i + 3}', -5.0, z, ry=W_)
    with wallat(s, 'w', -1.5):
        for i in range(3): framed(s, ['brewery', 'team', 'harbour'][i], -2 + i * 2, 2.1, .9, fc='#2a1a10')
        sconce(s, -1, 2.3, p=.7); sconce(s, 1, 2.3, p=.7)
        framed(s, 'stag', -1.5, 4.8, 1.6, fc='#2a1a10'); framed(s, 'glen', 1.5, 4.8, 1.6, fc='#2a1a10')
    with s.at(-6.6, 0, -6.3, ry=E): jukebox(s)
    s.light(-5.8, 1.3, -6.3, '#ff8030', .8, 4); A(s, 'juke', -5.8, -6.3, ry=W_)
    with s.at(-4.5, 0, 2.6, ry=N): fruitmachine(s)
    with s.at(2.5, 0, 2.6, ry=N): fruitmachine(s)
    with wallat(s, 'e', -5):
        framed(s, 'castle', 0, 2.2, 1.0, fc='#2a1a10'); sconce(s, 1.2, 2.3, p=.7); framed(s, 'glen', 2.6, 4.6, 1.4, fc='#2a1a10')
    # lights over the floor, flush with the ceiling
    for x, z in ((-3, -1.5), (2, -1.5), (-.5, 1.0)):
        s.m('gold', '#a08040'); s.cyl(x, H - .1, z, .5, .1, 16); s.m('glow', '#c89050'); s.ball(x, H - .12, z, .35, 12, sy=.5)
        s.light(x, 4.0, z, '#ffb870', 1.8, 10)
    # the wall closing off the space beneath the gallery
    with s.at(5.5, 0, EDGE + .15, ry=PI):
        s.m(*MAH); s.box(0, 0, -.1, 12.5, Y - .4, 0, skip='bd')
        for i in range(12):
            s.m(*MAH); s.tint = s.tint * 1.25; s.box(i + .35, .3, 0, i + 1.15, 1.2, .03, skip='b'); s.box(i + .35, 1.4, 0, i + 1.15, 2.7, .03, skip='b')
        with s.at(0, 0, .03):
            for i in range(4): framed(s, ['team', 'brewery', 'harbour', 'cottage'][i], 1.2 + i * 2.6 + (1.5 if i > 1 else 0), 2.0, .8, fc='#1a100a')
            sconce(s, 4.9, 2.3, p=.8, r=6); sconce(s, 7.9, 2.3, p=.8, r=6)
    s.light(0, 2.5, 1.5, '#ffa860', 1.0, 8, 'fill')
    s.effect('motes', 0, 0, -1, r=5); s.effect('shaft', -3, 5.2, -1.5, d=[0, -1, 0], len=5, w=1.6, i=.035, c='#ffc890'); s.effect('shaft', 2, 5.2, -1.5, d=[0, -1, 0], len=5, w=1.6, i=.035, c='#ffc890')
    A(s, 'below', -.5, 1.5, ry=N); A(s, 'mid', -.6, -1.5, ry=E); A(s, 'mid2', .6, -1.5, ry=W_)
    for i in range(6):
        a = i / 6 * 2 * PI; A(s, f's{i}', math.sin(a) * 1.6, -1.5 + math.cos(a) * 1.6, 0, -1.5)
    grime(s, .35, seed=8, low=.6)
    return planned(s)
