"""A Leith social club on a weekday afternoon: embossed paper, honey matchboard, a darts corner and high windows."""
from _south_pub import *

PINE = ('s_matchboard', None)
PINE2 = ('s_ash', (.95, .74, .42))
PAPER = ('s_vinylpaper', None)


def pillar(s, x, z, w, d, H):
    with fine(s):
        s.m(*PINE2); s.box(x - w / 2, 0, z - d / 2, x + w / 2, H, z + d / 2, skip='dt')
        for a, L, o in ((0, w, d / 2), (PI, w, d / 2), (H90, d, w / 2), (-H90, d, w / 2)):
            with s.at(x, 0, z, ry=a): slats(s, -L / 2, L / 2, 0, H, PINE2, .045, .015, .012, o, '#3a2a14')
    s.solid(x - w / 2, z - d / 2, x + w / 2, z + d / 2, H)


def clerestory(s, rm, k, c, w=2.2, y=2.25, h=.6):
    with rm.on(k, c), fine(s):
        s.m('paint', '#b8b0a0'); s.box(-w / 2 - .08, y - .06, -.2, w / 2 + .08, y, .06, skip='b')
        for i in range(4):
            x = -w / 2 + i * w / 3; s.box(x - .03, y, -.2, x + .03, y + h, -.12)
        s.box(-w / 2, y + h - .05, -.2, w / 2, y + h, -.12); s.box(-w / 2, y, -.2, w / 2, y + .05, -.12)
        s.m('pane'); Q(s, -w / 2, y, w / 2, y + h, -.2)
        s.light(0, y - .5, 2.0, power=.55, rng=7, kind='fill', ch=0)


def build():
    Wd, D, H = 10, 11, 3.3
    ops = [W('s', x, 2.2, .6, 2.25, fit='none') for x in (-3, 0, 3)] + [W('w', z, 2.2, .6, 2.25, fit='none') for z in (-.5, 2.8)]
    s, rm = box_room('socialclub', Wd, D, H, PAPER, ('s_clubcarpet', None), ops, None, .55, 83, ('ceilingtile', (.3, .28, .25)), 0, skirt=None, th=.35, reveal=('plaster', '#8a8070'))
    s.meta['sun'] = [24, -20]
    for k, c in (('s', -3), ('s', 0), ('s', 3), ('w', -.5), ('w', 2.8)): clerestory(s, rm, k, c)
    # downstand beams
    with fine(s, 0):
        s.m('plaster', '#4a443c')
        for z in (-3.4, 0, 3.2): s.box(-5, H - .3, z - .15, 5, H, z + .15, skip='tlr')
    trim(s, rm, 0, SKIRT, DARK)
    trim(s, rm, 1.15, DADO, PINE2, 'sw')
    with fine(s, 0):
        for k in 'sw':
            for L in along_wall(rm, k): s.m(*PINE); s.tint = s.tint * .45; s.box(-L / 2, .2, -.05, L / 2, 1.12, .012, skip='b', sub=.8)

    # the darts corner, sunk behind a matchboard pier
    with rm.on('n', -3.1), fine(s):
        s.m('s_vinylpaper', '#3e3a36'); s.quad((-1.9, 0, .01), (1.9, 0, .01), (1.9, H, .01), (-1.9, H, .01), sub=.6)
        with s.at(0, 0, .01):
            dartboard(s, .3, 1.85); framed(s, 'chalk', 1.15, 1.8, .4, .53, DARK, .03); framed(s, 'honours', -.75, 1.85, .45, .6, DARK, .03)
            with s.at(-1.9, 0, 0): settle(s, 3.7, '#6a3a1c', PINE2, 1.15, True, plinth=PINE2)
    with s.at(-1.2, 0, -4.45): pillar(s, 0, 0, .3, 2.1, H)
    with s.at(-3.6, 0, -4.3): lowtable(s, r=.4); tabletop(s, 0, .72, 0, .28, 3, 4)
    with s.at(-3.5, 0, -3.55, ry=PI + .3): slatchair(s)
    with s.at(-2.85, 0, -4.2, ry=-1.9): slatchair(s)

    # the family's table
    TX, TZ = .8, -4.2
    with rm.on('n', 1.95), s.at(-2.95, 0, 0): settle(s, 5.9, '#4e2a20', PINE2, 1.1, False, plinth=PINE2)
    with s.at(TX, 0, TZ):
        lowtable(s, 1.5, .85, .72)
        r = random.Random(5)
        for i, (x, z) in enumerate(((-.55, -.28), (0, -.3), (.55, -.28), (-.62, .12), (.62, .12), (-.32, .3), (.34, .3))):
            flat2(s, 'mat%d' % (i % 5), x, .722, z, .09, .09, i); glass_(s, x, .724, z, (.8, .5, 1, .6, .9, .4, .7)[i], ('lager', 'heavy', 'lager', 'stout', 'lager', 'bitter', 'heavy')[i], 16, True)
        for i in range(9): glass_(s, -.48 + i * .12 + r.uniform(-.015, .015), .72, r.uniform(-.1, .1), r.choice((0, 0, .15, .3)), r.choice(('lager', 'heavy')), 14, True)
        ashtray_(s, .14, .72, .2, seed=2); ashtray_(s, -.28, .72, -.2, '#2a3a2a', 3)
        with s.at(.3, .72, -.2, ry=.4): s.m('matte', '#b89a50'); B(s, 0, 0, 0, .056, .022, .086, bev=-1); SH.toplabel(s, 'cigs', 0, .0225, 0, .056, .086)
    for x in (-.4, 2.9):
        with rm.on('n', x): walllamp(s, 0, 2.4, .3, 3.5, '#ffc890')
    with rm.on('n', 4.0): framed(s, 'photo0', 0, 1.85, None, .6, DARK, .04)

    seats = [('t0', TX - .66, -5.12, .3), ('t1', TX, -5.12, 0), ('t2', TX + .66, -5.12, -.3)]
    for n, x, z, ry in (('t3', TX - 1.1, TZ + .1, H90 - .2), ('t4', TX + 1.1, TZ + .1, -H90 + .2), ('t5', TX - .5, TZ + .8, PI + .3), ('t6', TX + .55, TZ + .8, PI - .35)):
        with s.at(x, 0, z, ry=ry): slatchair(s)
        seats.append((n, x, z, ry))
    for n, x, z, ry in seats: anc(s, n, x, z, ry)

    # the bar down the east side, faced in matchboard
    with s.at(3.2, 0, -2.2, ry=W_): barfront(s, 5.8, PINE2, DARK, style='slats', taps=4, seed=1, glasses=7, pulls=2)
    with s.at(5.0, 0, -2.2, ry=PI): barfront(s, 1.8, PINE2, DARK, style='slats', taps=0, seed=2, glasses=2)
    with rm.on('e', -2.1): backbar(s, 5.6, DARK, 2.45, 3, '#7a4c20', dense=.8)
    till(s, 4.72, .94, 1.2, W_)
    with s.at(4.1, H - .3, .7, ry=W_): pic2(s, 'clubname', 0, -.25, 2.6, .4, 0)
    with fine(s): s.m(*DARK); s.box(4.1, H - .78, -.7, 4.16, H - .32, 2.1)
    for z in (-1.4, 2.9):
        with s.at(2.75, 0, z): barstool_(s)
    for z in (-1, 1, 2.8): shadelamp(s, 3.6, 2.35, z, H, '#b87830', .6, 4.5, '#ffc080', z == 1)

    # the way in, under the high windows
    with rm.on('s', 1.5, .012), fine(s):
        s.m(*DARK); s.box(-1.0, 0, 0, 1.0, 2.2, .05, skip='bd')
        for sx in (-1, 1):
            with s.at(sx * .46, 0, .05):
                s.m(*DARK); s.box(-.45, 0, 0, .45, 2.1, .04, skip='b'); fielded(s, -.4, .4, .25, 1.0, DARK, 1, 1, .04)
                s.m('pane', (.05, .05, .05)); Q(s, -.15, 1.4, .15, 1.8, .042); M(s, BRASS); s.box(-sx * .4 - .04, 1.0, .04, -sx * .4 + .04, 1.3, .045, skip='b', bev=-1)
        pic2(s, 'members', 1.5, 1.6, .5)
    with rm.on('s', -1.4, .012):
        for i in range(4): pic2(s, 'flyer%d' % i, -.6 + i * .36, 1.65 + (i % 2) * .08, .28, None, .01, (i - 1.5) * .03)
        with fine(s): s.m(*DARK); s.box(-.85, 1.3, -.01, .75, 2.0, .006, skip='b')
    with rm.on('w', -2.3, .012): flush_door(s, 0, .85, 2.05, DARK, DARK, kick=False); pic2(s, 'gents', 0, 1.6, .3, z=.035)
    with rm.on('w', 1.15, .012): wallclock(s, 0, 1.8, .2, 'clock', '#3a2414')
    with rm.on('e', 4.5): s.prop('fruitmachine', 0, 0, .4, 0)
    with rm.on('w', .9), s.at(-1.6, 0, .012): settle(s, 3.2, '#5a2a20', PINE2, 1.1, False, plinth=PINE2)
    for i, z in enumerate((0, 1.8)):
        with s.at(-3.85, 0, z): lowtable(s, r=.38); tabletop(s, 0, .72, 0, .26, 3, 10 + i)
        with s.at(-3.15, 0, z + .1, ry=W_ + .2 * i): slatchair(s, fine_=False)
        anc(s, f'o{i}', -4.62, z - .2, E); anc(s, f'o{i + 2}', -3.15, z + .1, W_ + .2 * i)
    for i, (x, z) in enumerate(((-2.6, 4.5), (-.6, 4.6))):
        with s.at(x, 0, z): lowtable(s, .9, .6); tabletop(s, 0, .72, 0, .2, 2, 20 + i)
        for j, (dx, dz) in enumerate(((-.75, 0), (.75, .05), (0, -.62))):
            ry = face_to(dx, dz, 0, 0)
            with s.at(x + dx, 0, z + dz, ry=ry): slatchair(s, fine_=False)
            anc(s, f'o{4 + i * 3 + j}', x + dx, z + dz, ry)
    with rm.on('s', -4.2, .012): radiator(s, 0, 1.0, .6, .25, '#a89c88')

    # daylight from the high windows carries the room; a little warmth over the table
    s.light(TX - 1.3, 2.1, TZ + 1.5, '#f0e6dc', 1.3, 5, 'window', 0, 1.0)
    s.light(TX + 1.6, 2.3, TZ + .6, '#ffd8b0', .5, 4, 'window', 1, .4)
    s.light(-3.0, 2.5, -4.6, '#ffc890', .6, 3.5, 'fill')
    fill_light(s, .3, 2.3, 1.0, .4, 7, 0); fill_light(s, .5, 2.4, -2.5, .5, 6, 0)
    s.light(.2, 2.1, 1.6, '#d8e0e8', 1.0, 4, 'window', 0, .5)
    for x in (-3, 0, 3): s.effect('shaft', x, 2.55, 5.3, d=[.3, -.45, -1], len=6, w=1.0, i=.015, c='#e8e4d8')
    s.effect('motes', 0, .5, 2, r=3.5)
    age(s, .5, 3)
    dim(s, lambda v, n: (1 - .4 * sstep(2.2, 3.3, v[:, 1])) * (1 - .35 * sstep(3.5, 5.5, v[:, 2])))

    anc(s, 'start', 1.2, 4.6, N); anc(s, 'door', 1.5, 5.0, S_); anc(s, 'mid', .3, 0, E); anc(s, 'mid2', 1.3, 0, W_)
    look(s, 'murphy', 1.4, 2.8, TX, TZ); anc(s, 'keeper', 4.2, -.6, W_); anc(s, 'punter', 2.7, -.8, E); anc(s, 'punter2', 2.7, -1.9, E + .5)
    look(s, 'stand', TX + 1.25, TZ + 1.6, 1.4, 2.8); look(s, 'beside', .75, 1.8, 1.4, 2.8)
    return done(s, ('murphy', 'stand', 'beside'))
