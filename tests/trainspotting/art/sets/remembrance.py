"""Outside the crematorium: a covered walk, a lawn laid with floral tributes and a walled garden of remembrance."""
from _south_out import *
from _south_rest import spray, OAK


def build():
    s = city('remembrance', 200, (-20, -12, 20, 18), 163, ('grass', 'gravel', 'paving', 'leaves'), n=129, neglect=.1, hills=30, grass=.7, season='autumn', gtint=[.8, .8, .7])
    r = random.Random(8)
    s.track([(0, -9), (0, 0), (2, 8), (6, 20), (10, 40)], 3.2, 1, name='walk')
    s.track([(0, 2), (-8, 4), (-14, 10)], 2, 1)
    s.paint(3, np.clip((fbm(s.X, s.Z, .15, 3, 4) - .55) * 4, 0, .7))
    kerb(s, -9, -14, 9, -7, 'paving', .1)
    # the chapel
    brick = ('brick', (.8, .75, .72))
    with s.at(-7, 0, -14), fine(s, 0):
        mass(s, 14, 18, 5.5, brick, True, False)
        with s.at(7, 0, -9): roof(s, 14, 18, 5.5, .7, .4, ('tiles', (.7, .7, .7)), brick, 'z')
        s.m('wood', '#5a3a24'); Q(s, 6, 0, 8, 2.8, .03); s.m('stone', '#b8b0a0'); s.box(5.7, 0, 0, 6, 3.1, .2); s.box(8, 0, 0, 8.3, 3.1, .2); s.box(5.7, 2.8, 0, 8.3, 3.1, .2)
        s.m('window', '#3a4450'); fill(s, dict(x=7, y=4.2, w=2.4, h=4, kind='round'), .03)
        for x in (2.5, 11.5): s.m('window', '#3a4450'); fill(s, dict(x=x, y=1.5, w=1.2, h=2.8, kind='round'), .03)
        # cloister
        for x in (-1, 3, 5.5, 8.5, 11, 15): M(s, brick); B(s, x, 0, 5, .5, 3.2, .5); s.solid(x - .25, 4.75, x + .25, 5.25, 3)
        s.m('wood', '#5a3a24'); s.box(-1.4, 3.2, 0, 15.4, 3.45, 5.4)
        s.m('tiles', (.7, .7, .7)); s.quad((-1.5, 3.45, 5.6), (15.5, 3.45, 5.6), (15.5, 4.6, 0), (-1.5, 4.6, 0), sub=0)
        M(s, brick); s.box(11, 0, -16, 13, 16, -14, skip='d'); s.m('stone', '#a8a090'); s.box(10.8, 16, -16.2, 13.2, 16.5, -13.8)
    s.solid(-7, -32, 7, -14, 6)
    # tributes laid out on the grass
    for i in range(9):
        x, z = 5 + (i % 3) * 2.2 + r.uniform(-.3, .3), -4 + (i // 3) * 1.8 + r.uniform(-.2, .2)
        if i % 3 == 1: s.put('s_wreath', x, z, r.uniform(-.4, .4), 1.1, solid=False)
        else:
            with s.at(x, 0, z, ry=r.uniform(-.5, .5), sc=1.3): spray(s, 0, 0, 0, 1.1, .55, (('#f4f0e8', '#f0e8c0'), ('#f0d040', '#f4f0e8', '#e8a030'), ('#c82a3a', '#f4f0e8', '#e8a0b0'))[(i // 3 + i) % 3], 40, i)
        s.m('matte', '#f4f0e8')
        with s.at(x + .3, .12, z + .4, rx=-.6): Q(s, -.06, 0, .06, .09)
    with s.at(7.2, 0, -5.6, sc=1.3): spray(s, 0, 0, 0, 1.6, .7, ('#f8f8f0', '#f0f0e0', '#e8f0d8'), 90, 20)
    # walled garden to the west
    brickwall(s, (-19, -4), (-19, 14), 1.6, .4, brick, ('stone', '#a8a090')); brickwall(s, (-19, -4), (-11, -4), 1.6, .4, brick, ('stone', '#a8a090'))
    with s.at(-18.8, 0, 5, ry=H90), fine(s, 0):
        for i in range(14):
            for j in range(2):
                if r.random() < .7: s.m('stone', r.choice(('#c8c0b0', '#8a8a88', '#3a3a3c'))); x = -7 + i; s.box(x - .2, .7 + j * .4, 0, x + .2, .95 + j * .4, .03, skip='b')
    for i in range(10): s.tree('roses' if i % 2 else 'flowers', -17.8, -2 + i * 1.6, .9, solid=False)
    s.put('parkbench', -16.5, 12, 2.4); s.put('parkbench', 13, 6, -1.8); s.put('parkbench', -6, -5.5, .3)
    hedge(s, (12, -8), (19, -8)); hedge(s, (19, -8), (19, 14)); hedge(s, (-4, 15), (-16, 15))
    for x, z in ((-10, -10), (10.5, -11), (-15, -1.5), (15, 12), (-10, 13)): s.tree('yew', x, z, r.uniform(.7, 1.0))
    for x, z in ((16, -2), (-24, 4), (24, 8), (-3, 26)): s.tree(r.choice(('beech', 'oak', 'sycamore')), x, z, 1.0)
    woods(s, ['beech', 'oak', 'sycamore', 'yew'], 60, (-80, -80, 80, 80), lambda x, z: abs(x) > 26 or z > 26 or (z < -36), 7)
    horizon(s, 80)
    # the drive and a waiting car
    s.track([(30, -60), (28, 0), (26, 30), (14, 50)], 5, 2)
    s.put('saloon_s', 27, 14, .1, solid=False, tint='#151515'); s.put('estate_s', 27.5, 6, .05, solid=False, tint='#151515')
    s.effect('leaves', 0, 0, 4)

    anc(s, 'start', 0, -8, S_); anc(s, 'door', 0, -11.5, N); anc(s, 'mid', -.6, 0, E); anc(s, 'mid2', .6, 0, W_)
    anc(s, 'flowers', 7.2, -4.4, N); anc(s, 'order', -3.5, -7.6, N)
    look(s, 'aunt', 4.5, 3, 2, 2); look(s, 'uncle', 10.5, 4.5, 8, 3); look(s, 'lizzy', -13, 8, -10, 6)
    look(s, 'spud', -5, 1, -2, 1); look(s, 'begbie', 11, -1.5, 8, 0); look(s, 'sickboy', -9, -2, -6, 0); look(s, 'gav', 4, 12, 3, 8)
    for i, (x, z) in enumerate(((5.5, 4), (11.5, 5.5), (-2.5, -5), (3, -6), (-7, 6), (8, 9), (-11, 4), (12, 1))): look(s, f'm{i}', x, z, x * .7, z * .7)
    with s.at(-3.5, .1, -8.6):
        table_(s, 1.0, .5, .8, OAK)
        for i in range(6): s.prop('s_order', -.3 + (i % 3) * .3, .8 + (i // 3) * .01, (i // 3) * .05, r.uniform(-.2, .2), solid=False)
    return done(s, ('flowers', 'order', 'aunt', 'uncle', 'lizzy', 'spud', 'begbie', 'sickboy', 'gav'))
