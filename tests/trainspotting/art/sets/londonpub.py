"""A smoky London pub in the afternoon. The bar runs along the north wall; tall windows on the east throw hazy light
across an open floor kept clear for the brawl. The gang's table is in the south-west corner, against a bench under a
big picture flanked by shaded lamps. Seats t0 and t1 are on the bench, t2 and t3 on chairs opposite."""
from _south_bar import *
from shapes import label, toplabel

MAHOG = ('wood', '#3e2014')
PAPER = ('wallpaper3', tone('wallpaper3', '#8c8a80', .62))
FRIEZE = ('plaster', '#2e3a3a')


def frieze(s, rm, y=2.45):
    """A dark band above the picture rail, with a shelf of pewter along it."""
    r = random.Random(3)
    with fine(s, 0):
        for k in 'nsw':
            L = rm.R.len(k)
            with rm.R.side(k):
                M(s, FRIEZE); s.quad((0, y, .006), (L, y, .006), (L, rm.H, .006), (0, rm.H, .006), sub=1)
                M(s, MAHOG); s.box(0, y - .04, 0, L, y, .16, skip='b')
                if k == 'n': continue
                for x in np.arange(.4, L - .3, .55):
                    if r.random() < .3: continue
                    s.m('metal', r.choice(('#8a8a88', '#a08040', '#7a6a50'))); s.lathe([(.05, 0), (.055, .12), (.04, .14)], 6, x, y, .08)


def pillar_(s, x, z, H):
    with fine(s):
        s.m('paint', '#1e2a26'); s.lathe([(.16, 0), (.16, .3), (.1, .4), (.08, H - .5), (.12, H - .4), (.2, H - .2), (.2, H)], 12, x, 0, z)
        s.m('gold', '#a08040'); s.cyl(x, H - .45, z, .1, .05, 12)
    s.post(x, z, .14, H)


def pubset(s, x, z, r, n=3, pre=None, k=0):
    with s.at(x, 0, z):
        rtable(s, .42, .74, ('wood', '#4a2818'))
        for i in range(3): pint_(s, r.uniform(-.25, .25), .74, r.uniform(-.25, .25), r.choice((1, .6, .3, 0)), r.choice(('#b8701a', '#2a1208', '#c89020')))
        ashtray(s, .05, .74, .1)
    for i in range(n):
        a = i / n * 2 * PI + r.uniform(0, 1); px, pz = x + math.sin(a) * .8, z + math.cos(a) * .8
        with s.at(px, 0, pz, ry=a + PI):
            if i % 2: stool_(s, .46, ('vinyl', '#5a1c18'))
            else: chair_(s, MAHOG, ('vinyl', '#5a1c18'), 'bar')
        if pre: anc(s, f'{pre}{k + i}', px, pz, a + PI)


def build():
    Wd, D, H = 13, 12, 3.6; r = random.Random(21); x0, x1, z0, z1 = -Wd / 2, Wd / 2, -D / 2, D / 2
    ops = [W('e', z, 2.0, 2.0, 1.0) for z in (-2.6, .6, 3.8)] + [Dr('s', 3.6, 1.3, 2.3, '#3e2014', 'wood', d=dict(frame='#3e2014')), Dr('w', -3.2, .95, 2.15, '#3e2014', 'wood', d=dict(frame='#3e2014'))]
    s, rm = box_room('londonpub', Wd, D, H, PAPER, ('pubcarpet', (.3, .24, .24)), ops, 'street', .45, 191, ('plaster', '#6e604c'), 1.2, 12,
                     dict(cols=3, rows=3, frame='#3e2014'), skirt='#2a160e', dado=('wood', '#3e2014', 1.0), cornice=True, meta=dict(sun=[24, 80]))
    frieze(s, rm)
    # ceiling beams
    with fine(s, 0):
        M(s, MAHOG)
        for z in (-2.5, 1.5): s.box(x0, H - .25, z - .15, x1, H, z + .15, skip='t')
        for x in (-2.5, 2.5): s.box(x - .15, H - .25, z0, x + .15, H, z1, skip='t')
    pillar_(s, -2.5, -2.5, H - .25); pillar_(s, 2.5, -2.5, H - .25)

    # ---- the bar
    with s.at(-4.2, 0, -4.0): counter(s, 8.4, MAHOG, ('wood', '#2e180e'), 1.08, .6, 6, True, 4)
    with s.at(-4.6, 0, z0): gantry(s, 9.2, MAHOG, 2.6, 5, '#c08040')
    s.solid(-4.2, -6, 4.2, -4.0, 1.08)
    with fine(s):  # bar back canopy and turned posts
        M(s, MAHOG); s.box(-4.3, 2.75, -4.7, 4.3, 3.0, -4.1)
        for x in (-4.1, -1.4, 1.4, 4.1):
            s.lathe([(.06, 1.08), (.04, 1.3), (.06, 1.6), (.035, 2.0), (.05, 2.5), (.06, 2.75)], 8, x, 0, -4.3)
        s.m('glow', '#8a5a28'); down(s, -4.2, -4.6, 4.2, -4.5, 2.745)
        text(s, 'WINES  &  SPIRITS', 0, 2.875, -4.095, .14, 4, 'gold', '#c8a048', bold=.03)
        # till and crisps
        s.m('gold', '#9a7a40'); B(s, 2.6, .95, -5.7, .45, .3, .35); s.m('matte', '#222222'); Q(s, 2.45, 1.12, 2.75, 1.2, -5.52)
        for i in range(6): label(s, 'crisps', -3.4 + (i % 3) * .14, 1.2 + (i // 3) * .18, -4.45, .12, .15)
    for x in (-3.2, 2.8, 3.6):
        with s.at(x, 0, -3.55): stool_(s, .76, ('vinyl', '#5a1c18'))
    for x in (-2.5, 0, 2.5): globe(s, x, 2.45, -3.7, H, '#ffb060', .8, 7, light=x == 0, rad=.14)

    # ---- the gang's corner
    TZ = 3.4
    with s.at(x0 + .05, 0, 5.6, ry=E): banquette(s, 5.4, '#4a1c18', 'leather', MAHOG)
    with s.at(-5.25, 0, TZ):
        table_(s, .8, 1.6, .75, ('wood', '#4a2818'), ('metal', '#1c1c1c'), metal=True)
        for (a, b, f) in ((-.1, -.7, 0), (.02, -.72, 0), (.12, -.68, .2), (-.05, .68, 0), (.08, .7, .3), (-.3, .7, 0), (.3, -.7, 0)): pint_(s, a, .75, b, f)
        for (a, b) in ((-.25, -.3), (.25, -.3), (-.25, .3), (.25, .3)): toplabel(s, 'mat', a, .752, b, .09, .09, a)
    with s.at(-5.25, 0, TZ + 1.15, ry=PI): stool_(s, .5, ('vinyl', '#5a1c18'))   # the bag's own stool
    for i, (x, z, a) in enumerate(((-6.05, TZ - .45, E), (-6.05, TZ + .45, E), (-4.5, TZ - .5, W_ - .25), (-4.5, TZ + .5, W_ + .25))):
        if i > 1:
            with s.at(x, 0, z, ry=a): chair_(s, MAHOG, ('leather', '#4a1c18'), 'bar')
        anc(s, f't{i}', x, z, a)
    with rm.on('w', TZ):
        frame_pic(s, 0, 1.85, 1.5, None, 'harbour', '#8a6a30', 'gold', painted=True)
    for z in (TZ - 1.45, TZ + 1.45):
        with rm.on('w', z): sconce(s, 1.95, .8, 5, '#ff9a50', '#e88a50')
    # a second table further up the same bench
    with s.at(-5.3, 0, 1.1):
        rtable(s, .38, .74, ('wood', '#4a2818')); pint_(s, .1, .74, 0, .5); pint_(s, -.1, .74, .1, 0)
    anc(s, 'p0', -6.05, 1.1, E)
    with rm.on('w', 1.0): frame_pic(s, 0, 1.85, .7, None, 'cottage', '#3a2014', painted=True)

    # ---- south wall
    with s.at(1.6, 0, z1 - .05, ry=PI): banquette(s, 4.6, '#4a1c18', 'leather', MAHOG)
    for i, x in enumerate((-2.0, .4)):
        with s.at(x, 0, 4.75):
            rtable(s, .4, .74, ('wood', '#4a2818')); pint_(s, .1, .74, .05, .7); pint_(s, -.15, .74, -.05, .3, '#2a1208'); ashtray(s, 0, .74, -.2)
        anc(s, f'p{1 + i * 2}', x - .35, 5.62, N); anc(s, f'p{2 + i * 2}', x + .4, 5.62, N)
        with rm.on('s', x): frame_pic(s, 0, 1.85, .9, None, ('glen', 'cottage')[i], '#3a2014', painted=True)
    with rm.on('s', -.8): sconce(s, 1.95, .7, 5, '#ff9a50', '#e88a50', light=False)
    with rm.on('s', 3.6):
        s.m('glow', '#8a8070'); Q(s, -.45, 1.3, -.08, 2.0, -.06); Q(s, .08, 1.3, .45, 2.0, -.06)
        s.m('matte', '#2a2420'); F(s, -.7, .05, .7, .8, .01)
    with s.at(5.6, 0, 5.65, ry=PI): s.prop('fruitmachine', 0, 0, 0)
    s.light(5.6, 1.5, 5.0, '#ff4080', .4, 3, 'fill')

    # ---- east windows
    for z in (-2.6, .6, 3.8):
        with rm.on('e', z):
            drapes(s, 0, 3.2, 2.0, .9, '#4a1a18', 'velvet', 0, .12, .35)
            s.m('matte', '#c8c0a8'); Q(s, -1.0, 1.0, 1.0, 1.7, -.1)  # frosted lower panes
            text(s, 'SALOON BAR' if z == .6 else 'ALES', 0, 1.4, -.095, .16, 1.6, 'gold', '#a08040', bold=.03)
        s.effect('shaft', 6.4, 2.8, z, d=[-1, -.45, .15], len=8, w=1.0, i=.09, sun=1)
    s.effect('motes', 3, .3, .5, r=3.5)
    pubset(s, 5.4, 3.6, r, 2, 'p', 5); pubset(s, 5.5, .6, r, 2, 'p', 7); pubset(s, -5.2, -1.3, r, 2, 'p', 9)

    # ---- west and north corners
    with rm.on('w', -3.2): board(s, 'GENTLEMEN', 0, 2.32, .8, .16, '#1a1a1a', '#d8c080', .0, .02, bold=.03)
    with rm.on('w', -1.6):
        s.m('wood', '#2e180e'); s.box(-.4, 1.3, 0, .4, 2.15, .04, skip='b'); art(s, 'darts', 0, 1.73, .55, .55, .045)
    with rm.on('w', -4.6): s.prop('payphone', 0, 0, .05, 0, solid=False)
    with s.at(5.6, 0, -5.6):  # stacked crates by the cellar door
        for i in range(3): s.prop('beercrate', (i % 2) * .5 - .2, (i // 2) * .3, 0, i * .1, solid=False)
        s.solid(-.5, -.3, .6, .3, .6)
    with rm.on('n', -5.6): label(s, 'chalk', 0, 1.75, .02, .6, .9); s.m('wood', '#2e180e'); s.box(-.34, 1.26, 0, .34, 2.24, .015, skip='b')
    with rm.on('e', -1.0): clock(s, 0, 2.6, .25, '#3e2014', t=(3, 20))
    with rm.on('n', 5.5): frame_pic(s, 0, 1.9, .8, None, 'brewery', '#3a2014', painted=True)

    for i in range(10): stain(s, r.choice(('spill', 'stain', 'scuff')), r.uniform(-4, 5), r.uniform(-3.5, 4), 1.2, None, .5)
    s.light(-4.2, 2.4, 3.4, '#ffb060', .5, 6, 'fill'); s.light(2, 2.8, 0, '#ffb060', .5, 9, 'fill')
    for z in (-1.0, 2.2): 
        with rm.on('e', z): sconce(s, 2.0 if z > 0 else 1.9, .6, 5, '#ff9a50', '#e88a50', light=False)
    fill_light(s, 1, 2.6, 0, .8, 10); fill_light(s, -4, 2.2, 3, .5, 6); fill_light(s, 0, 2.2, -3, .5, 7)

    anc(s, 'bar', -.5, -3.5, N); anc(s, 'bar2', 1.2, -3.5, N); anc(s, 'keeper', -.3, -5.0, S_); anc(s, 'loo', -5.9, -3.2, W_)
    anc(s, 'brawl', 2.0, -.8, S_); anc(s, 'spill', 1.6, -2.6, S_); anc(s, 'spill2', 1.6, -1.6, N)
    anc(s, 'start', 3.6, 5.2, N); anc(s, 'door', 3.6, 5.5, S_); anc(s, 'mid', .5, 1.0, E); anc(s, 'mid2', 1.7, 1.0, W_)
    anc(s, 'tableside', -3.7, TZ, W_); anc(s, 'bag', -5.25, TZ + 1.15, S_, .5)
    for i, (x, z, a) in enumerate(((-2.4, -3.5, N), (-3.4, -3.4, N + .5), (3.2, -3.5, N), (4.3, -1.6, -.46), (4.0, -1.0, 2.68), (-2.6, -1.6, .52), (-2.2, -.9, -2.62), (4.6, 2.2, W_))): anc(s, f'd{i}', x, z, a)
    ringa(s, 's', 6, 1.5, 0, 1.6)
    age(s, .5, 4); wash(s, (-6.3, 1.9, TZ), '#ff9a50', 3, .3)
    return done(s, ('bar', 'bar2', 'loo', 'brawl', 'spill', 'spill2', 'tableside'))
