"""A London warehouse club: brick arches, a DJ on a riser under a white projection wall, a bar down the east side and
a red-lit booth by the door where Renton sits it out."""
from _south_bar import *
from shapes import label


def build():
    Wd, D, H = 16, 16, 5; r = random.Random(9)
    brick = ('brick', (.6, .55, .6))
    s, rm = box_room('rave', Wd, D, H, brick, ('concretefloor', (.6, .6, .65)), [Dr('s', -5, 1.6, 2.3, '#1a1a1e', 'paint', d=dict(panels=False, frame='#222222'))],
                     None, .5, 153, ('concrete', (.4, .4, .45)), skirt=None)
    # arches down both long walls
    with fine(s, 0):
        for k in 'we':
            for i in range(5):
                c = -8 + i * 4
                with rm.on(k, max(-7.7, min(7.7, c))): s.m('brick', (.5, .45, .5)); s.box(-.35, 0, 0, .35, H, .5, skip='bdt')
                if i < 4:
                    with rm.on(k, c + 2): s.m('brick', (.5, .45, .5)); s.tube([(1.7 * math.cos(a), 2.8 + 1.5 * math.sin(a), .2) for a in np.linspace(0, PI, 11)], .22, 5)
        # trusses
        s.m('metal', '#55585e')
        for z in (-5, -1, 3):
            for dy in (0, .3):
                for dz in (-.15, .15): s.box(-6, 4.1 + dy, z + dz - .02, 6, 4.14 + dy, z + dz + .02)
            for x in np.arange(-6, 6, .6): s.beam((x, 4.12, z), (x + .6, 4.42, z), .025)
            for x in (-4.5, -1.5, 1.5, 4.5):
                s.m('matte', '#151515'); B(s, x, 3.8, z, .25, .3, .25); s.m('glow', r.choice(('#ff2040', '#2060ff', '#20ff60', '#ff20c0'))); down(s, x - .1, z - .1, x + .1, z + .1, 3.79); s.m('metal', '#55585e')
        s.m('metal', '#6a6e74'); s.rod((-7, 4.6, -8), (-7, 4.6, 8), .3, 10)
    # dance floor
    with fine(s, 0):
        s.m('gloss', '#15151a'); F(s, -5, -5.5, 5, 3.5, .006)
        s.m('glow', '#30104a')
        for i in range(-5, 6): F(s, i - .015, -5.5, i + .015, 3.5, .009)
        for i in range(10): F(s, -5, -5.5 + i - .015, 5, -5.5 + i + .015, .009)
    # DJ riser and the projection wall
    dais(s, -3, -8, 3, -6, .6, ('matte', '#1a1a1e')); s.solid(-3, -6.1, 3, -6, .6)
    with s.at(0, .6, -6.5), fine(s):
        s.m('matte', '#111114'); B(s, 0, 0, 0, 2.4, 1.0, .7); s.m('glow', '#c01880'); Q(s, -1.1, .2, 1.1, .25, .355); Q(s, -1.1, .8, 1.1, .85, .355)
        text(s, 'ORBIT', 0, .52, .356, .3, 1.8, 'glow', '#40c0ff', bold=.04)
        for x in (-.6, .6):
            s.m('metal', '#888890'); B(s, x, 1.0, 0, .46, .1, .36); s.m('gloss', '#0a0a0a'); s.cyl(x - .03, 1.1, 0, .15, .015, 16); s.m('matte', '#e8c020'); s.cyl(x - .03, 1.115, 0, .05, .003, 8)
        s.m('matte', '#2a2a2e'); B(s, 0, 1.0, 0, .3, .1, .36)
        for i in range(6): s.m('glow', '#30ff60' if i < 4 else '#ff3020'); F(s, -.1 + i * .035, -.05, -.08 + i * .035, .05, 1.103)
    with rm.on('n', 0), fine(s, 0):
        s.m('glow', '#30384a'); Q(s, -3.5, 1.9, 3.5, 4.6, .02)
    for sx in (-1, 1):
        for i in range(2):
            for j in range(3):
                with s.at(sx * (4.0 + i * .95), j * 1.0, -7.3, ry=-sx * .3):
                    speaker(s, .9, 1.0, .7)
                    if j == 0: s.solid(-.45, -.35, .45, .35, 3)
        with rm.on('n', sx * 6.6): bill(s, 'rave' if sx < 0 else 'clubnight', 0, 2.2, 1.8)
    # the bar along the east wall
    with s.at(6.4, 0, -4.5, ry=W_): counter(s, 6.5, ('paint', '#1c1c24'), ('metal', '#6a6e74'), 1.08, .6, 3, False, 4)
    with s.at(6.4, 0, -4.5, ry=W_), fine(s, 0): s.m('glow', '#2060ff'); Q(s, 0, .95, 6.5, 1.0, -.02); Q(s, 0, .05, 6.5, .1, -.02)
    with s.at(8, 0, -4.5, ry=W_): gantry(s, 6.5, ('paint', '#1c1c24'), 2.6, 5, '#20a0ff')
    s.light(6.8, 2.6, -1.2, '#3080ff', 1.0, 7)
    for i in range(4):
        with s.at(5.9, 0, 1.8 - i * 1.5): stool_(s, .46, ('vinyl', '#202028'), ('chrome', '#888888'))
    # the booth in the south-east: a wooden settle under red light
    with s.at(7.9, 0, 3.6, ry=W_):
        s.m('wood', '#8a4a28'); s.box(0, 0, 0, 3.4, 2.4, .08, skip='bd')
        for i in range(4): s.box(.15 + i * .82, 1.3, .08, .8 + i * .82, 2.2, .1, skip='b')
        banquette(s, 3.4, '#5a1a1a', 'vinyl', ('wood', '#5a3018'))
    with s.at(6.5, 0, 6.3): rtable(s, .4, .72, ('wood', '#3a2014')); pint_(s, .1, .72, 0, .6); bottle_(s, -.15, .72, .1)
    with fine(s, 0):  # sequinned curtain beside the booth
        for i in range(60):
            s.m('glow', r.choice(('#801010', '#a01818', '#600808', '#c03020'))); x, y = r.uniform(5.6, 7.8), r.uniform(.2, 2.8)
            with s.at(0, 0, 7.95, ry=PI): Q(s, -x, y, -x + .06, y + .06, .01)
        with s.at(0, 0, 7.97, ry=PI): s.m('velvet', '#5a0a10'); hang(s, -7.9, -5.5, 3.0, 0, 0, 12, .05, both=False)
    s.light(6.6, 2.6, 5.2, '#ff3020', 1.2, 6)
    # west wall: flyers, a green-lit chill corner
    with s.at(-7.95, 0, -2, ry=E): banquette(s, 6, '#1c3a2a', 'vinyl', ('paint', '#1a1a1a'))
    for i, z in enumerate((-6, -3.5, 5.5)):
        with rm.on('w', z): bill(s, ('rave', 'clubnight', 'gig')[i], 0, 2.0, 1.3, r.uniform(-.05, .05)); decal(s, 'flypost', 1.2, 1.6, 1.2, 1.4, .9)
    with rm.on('w', 1): text(s, 'ONE LOVE', 0, 3.0, .03, .6, 5, 'glow', '#30ff70', bold=.04)
    s.light(-6.5, 2.5, 1, '#30ff70', .9, 7)
    with rm.on('s', -5): label(s, 'exit', 0, 2.6, .02, .6, .25, lit=True)
    with rm.on('s', 1):
        for i in range(5): poster(s, -2.4 + i * 1.2, 1.8, .8, 1.1, i, ('ACID HOUSE', 'UNITY', 'ALL NIGHT', 'ORBIT', 'FREE')[i], (('#101018', '#f0e020', '#ff2080'), ('#ff2080', '#101018', '#40f0ff'))[i % 2])
    # pillars
    for x, z in ((-5.5, -5.5), (-5.5, 4.5), (4.5, 5.5)):
        s.m('metal', '#2a2a30'); s.cyl(x, 0, z, .18, H, 10); s.post(x, z, .2, H)
    s.light(0, 3.5, -1, '#c040ff', 1.0, 10, 'fill'); s.light(-2, 3.5, -3, '#4060ff', 1.0, 9); s.light(2, 3.5, 1, '#ff3060', 1.0, 9)
    fill_light(s, 0, 3, 5, .6, 8)
    litter(s, -6, -5, 5, 7, 25, 3, ('can', 'bottle', 'paper'))
    s.effect('motes', 0, .5, -1, r=5)

    anc(s, 'floor', 0, -1, N); anc(s, 'stool', 7.55, 5.1, W_); anc(s, 'stool2', 7.55, 4.2, W_)
    anc(s, 'start', -5, 7.0, N); anc(s, 'door', -5, 7.5, S_); anc(s, 'dj', 0, -7.2, S_, .6); anc(s, 'bar', 5.6, -.5, E); anc(s, 'keeper', 7.2, -.5, W_)
    anc(s, 'mid', -.6, 0, E); anc(s, 'mid2', .6, 0, W_); anc(s, 'beg', -2.5, -2.5, .6); anc(s, 'ask', 5.6, 4.6, E)
    wash(s, (7, 1.5, 5.2), '#ff3020', 5, .6); wash(s, (-7, 1.5, 1), '#30ff70', 6, .5); wash(s, (7, 1.5, -1), '#3080ff', 6, .5)
    return done(s, ('floor', 'bar', 'beg', 'ask'))
