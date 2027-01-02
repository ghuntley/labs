"""Left luggage under a London terminus: ranks of blue steel lockers under strip lights. Locker 309 stands open on the
west wall at z=0; its door is the prop `s_lockerdoor`, hinged at (-1.9, 0.9, 0.3), facing east."""
from _south import *
from shapes import label

BLUE = '#34507a'


def bank(s, n, open_=None, seed=0, rows=3, w=.6, h=.8, d=.6):
    """A run of lockers from x=0, backs to z=0."""
    r = random.Random(seed)
    with fine(s, 0):
        s.m('paint', shade(BLUE, .6)); s.box(0, 0, 0, n * w, .1, d - .03, skip='bd'); s.box(0, .1 + rows * h, 0, n * w, .16 + rows * h, d, skip='b')
        s.box(-.02, 0, 0, 0, .16 + rows * h, d); s.box(n * w, 0, 0, n * w + .02, .16 + rows * h, d)
        for i in range(n):
            for j in range(rows):
                x, y = i * w, .1 + j * h
                if (i, j) == open_:
                    s.m('paint', '#3a4a5a'); s.box(x, y, 0, x + w, y + .02, d); s.box(x, y + h - .02, 0, x + w, y + h, d); s.box(x, y, 0, x + .02, y + h, d); s.box(x + w - .02, y, 0, x + w, y + h, d); Q(s, x, y, x + w, y + h, .02)
                    continue
                s.m('paint', shade(BLUE, r.uniform(.85, 1.1))); s.box(x + .01, y + .01, d - .03, x + w - .01, y + h - .01, d, skip='b')
                s.m('matte', '#101820'); Q(s, x, y, x + w, y + h, d - .035)
                s.m('matte', '#16284a')
                for k in range(5): Q(s, x + .15, y + h - .12 - k * .035, x + w - .15, y + h - .105 - k * .035, d + .002)
                s.m('metal', '#b0b4b8'); s.box(x + w - .16, y + .3, d, x + w - .06, y + .5, d + .01, skip='b')
                s.m('matte', '#111111'); Q(s, x + w - .115, y + .4, x + w - .105, y + .46, d + .012)
                s.m('matte', '#e8c040'); Q(s, x + .2, y + .36, x + .36, y + .46, d + .002)
                s.m('matte', '#111111')
                for k in range(3): Q(s, x + .22 + k * .045, y + .385, x + .25 + k * .045, y + .435, d + .004)
                if r.random() < .5: s.m('plastic', '#e8a020'); B(s, x + w - .11, y + .3, d + .03, .03, .06, .01)
                if r.random() < .12: decal(s, r.choice(('tag', 'scuff', 'rust')), x + w / 2, y + h / 2, .5, None, .6, d + .005)
    solid(s, 0, 0, n * w, d, 2.5)


def build():
    Wd, D, H = 5, 9, 3.1; r = random.Random(4)
    s, rm = box_room('lockers', Wd, D, H, ('walltile', '#b8c0b0'), ('lino', (.8, .85, .85)), [Gap('s', 0, 2.4, 2.5, walk=False)], None, .5, 155, ('ceilingtile', (.8, .8, .8)), skirt='#3a4040')
    with s.at(-2.5, 0, 3.3, ry=E): bank(s, 12, (5, 1), 1)       # column 5 spans z 0.3..-0.3
    with s.at(2.5, 0, -3.9, ry=W_): bank(s, 12, None, 2)
    with s.at(-1.8, 0, -4.5): bank(s, 6, None, 3)
    with rm.on('n', 0): label(s, 'luggage', 0, 2.85, .02, 2.4, .375, lit=True)
    # the concourse glimpsed through the doorway
    C = Rm(s, -6, 4.8, 6, 12, 5)
    C.shell(('stockbrick', None), ('paving', None), ('concrete', (.6, .6, .6)), skip='n', skirt=None)
    s.meta['vb'] = [[-2.5, 0, -4.5], [2.5, H, 8]]
    with fine(s, 0):
        s.m('stockbrick'); s.face([(-6, 0, 4.8), (6, 0, 4.8), (6, 5, 4.8), (-6, 5, 4.8)], (0, 0, 1))
        s.m('lino', (.8, .85, .85)); F(s, -1.2, 4.5, 1.2, 4.9, .002)
    with C.on('s', 0), fine(s, 0):
        s.m('matte', '#101010'); s.box(-2.5, 2.2, 0, 2.5, 4.0, .1)
        text(s, 'DEPARTURES', 0, 3.8, .11, .2, 3, 'glow', '#e8e8e8', bold=.03)
        for i, t in enumerate(('06.10  EDINBURGH', '06.25  LEEDS', '06.40  NEWCASTLE', '07.00  GLASGOW')): text(s, t, 0, 3.4 - i * .32, .11, .17, 4.4, 'glow', '#e8a020', bold=.03, res=1)
        for x in (-4.2, 4.2): art(s, 'london' if x < 0 else 'railway', x, 1.8, None, 1.6, .02)
    s.light(0, 3.5, 7, '#e0e8ff', 1.2, 9, 'fill')
    # odds and ends
    with s.at(1.5, 0, 3.9, ry=-.4):
        s.m('chrome', '#aaaaaa'); s.tube([(-.25, .1, -.4), (-.25, .2, .4), (-.25, 1.0, .5), (.25, 1.0, .5), (.25, .2, .4), (.25, .1, -.4)], .015, 5); B(s, 0, .15, 0, .5, .02, .8)
        s.prop('s_case', 0, .17, 0, H90, solid=False)
    s.solid(1.1, 3.4, 1.9, 4.4, 1)
    with s.at(-2.1, 0, 3.9): s.m('metal', '#555a60'); s.cyl(0, 0, 0, .25, .8, 12); s.post(0, 0, .25, .8)
    with rm.on('w', -4.2): extinguisher(s, 0)
    with rm.on('s', 1.9): notice(s, 0, 1.6, .4, .55, head='#c02020'); clock(s, 0, 2.4, .2, t=(6, 5))
    with rm.on('s', -1.9): bill(s, 'nosmoking', 0, 1.7, .5)
    for z in (-2.5, 0, 2.5): strip(s, 0, z, H, 1.5, 'z', 1.0, 7, '#e0f0ff', light=z != 2.5)
    fill_light(s, 0, 2, 0, .6, 7)
    for i in range(6): stain(s, r.choice(('gum', 'scuff', 'spill')), r.uniform(-1.5, 1.5), r.uniform(-3.5, 4), .8, None, .5)
    anc(s, 'locker', -1.3, 0, W_); anc(s, 'start', 0, 3.6, N); anc(s, 'door', 0, 4.0, S_); anc(s, 'mid', -.5, 1.5, E); anc(s, 'mid2', .5, 1.5, W_)
    ringa(s, 's', 6, 0, 0, 1.0)
    age(s, .5, 2)
    return done(s, ('locker',))
