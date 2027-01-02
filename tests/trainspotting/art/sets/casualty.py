"""Outside Accident & Emergency: a sixties hospital block, a canopy with a red sign, a wet forecourt."""
from _south_out import *
import _south_cars as CARS_


def build():
    s = city('casualty', 200, (-14, -8, 14, 14), 95, ('asphalt', 'paving', 'concretefloor', 'grass'), neglect=.5, hills=15)
    s.paint(3, sstep(22, 28, np.abs(s.X)) * sstep(0, 6, s.Z))
    r = random.Random(7)
    # the block
    with s.at(-36, 0, -12):
        slab_block(s, 72, 6, 16, 5, ('concrete', (1.15, 1.15, 1.15)), '#6a7a88', 0, .45, 3.4)
    with s.at(30, 0, -12, ry=-H90): slab_block(s, 30, 3, 14, 8, ('concrete', None), '#6a7a88', 1, .4, 3.4)
    with s.at(-30, 0, 30, ry=H90): slab_block(s, 42, 4, 14, 9, ('concrete', None), '#7a7068', 1, .4, 3.4)
    # entrance
    with s.at(0, 0, -12), fine(s, 0):
        s.m('concrete', (1.1, 1.1, 1.1)); s.box(-7, 0, 0, 7, 3.6, 4, skip='bd')
        s.m('glow', '#8a9488'); Q(s, -5, .1, 5, 2.8, 4.02)
        s.m('glow', '#c8d0c0'); Q(s, -4.8, 2.3, 4.8, 2.6, 4.03)
        s.m('matte', '#3a4a48')
        for x in (-4, -2.5, 2.8): Q(s, x, .1, x + 1.2, 1.1, 4.04)
        s.m('matte', '#5a6a80'); Q(s, -1, .1, 1, 2.2, 4.035)
        s.m('metal', '#55585c')
        for x in np.arange(-5, 5.1, 1.25): s.box(x - .04, 0, 4, x + .04, 2.85, 4.1, skip='b')
        s.box(-5, 2.8, 4, 5, 2.9, 4.1); s.box(-5, 0, 4, 5, .12, 4.1)
        # canopy
        s.m('concrete', (.9, .9, .9)); s.box(-8, 3.6, 0, 8, 4.1, 11)
        for x in (-7.5, 7.5): s.box(x - .25, 0, 10.2, x + .25, 3.6, 10.7, skip='d'); s.solid(x - .25, 10.2, x + .25, 10.7, 4)
        for x in (-5, -1.7, 1.7, 5):
            for z in (5.5, 9): s.m('glow', '#e8f0e0'); down(s, x - .6, z - .3, x + .6, z + .3, 3.59)
        s.m('paint', '#a01414'); s.box(-5.2, 3.55, 11, 5.2, 4.55, 11.15, skip='b')
        text(s, 'Accident & Emergency', 0, 4.05, 11.16, .55, 9.8, 'glow', '#ffffff', bold=.04)
        s.light(-3, 3.0, 7.5, '#e0f0e0', 2.2, 14); s.light(3, 3.0, 7.5, '#e0f0e0', 2.2, 14); s.light(0, 3.8, 13, '#ff3020', 1.0, 10)
        s.effect('glow', 0, 4.05, 11.6, s=9, i=.25, c='#ff2010', night=1)
        s.solid(-7, 0, 7, 4, 4)
        board(s, 'AMBULANCES ONLY', -6, 2.2, 1.6, .3, '#1c4a8a', '#ffffff', 4.0)
        board(s, 'No smoking', 6, 1.8, .8, .25, '#eeeeee', '#b01818', 4.0)
    kerb(s, -14, -12, 14, -6.5, 'paving', .1)
    for x in (-6, -4, 4, 6): bollard_(s, x, -6.8, .1, '#c8a020')
    bin_(s, 3, -7.5, .1, '#3a3a3a')
    s.put('parkbench', -5.5, -7.6, 0, dy=.1)
    with s.at(-10.5, 0, -3, ry=.15): CARS_.ambulance(s)
    s.solid(-11.7, -5.8, -9.3, -.2, 2.5)
    # markings
    for i in range(12): paintline(s, -6 + i, -6.3, -5.9 + i, -4.5, '#d8a820')
    paintline(s, -6, -4.6, 5.1, -4.5, '#d8a820')
    with s.at(0, .015, 3, rx=-H90): text(s, 'KEEP CLEAR', 0, 0, 0, .9, 7, 'matte', '#c8a020', bold=.04)
    for i in range(8): paintline(s, 8 + i * 2.6, 6, 8.1 + i * 2.6, 11)
    for i, c in enumerate(('car2_s', 'renault_s', 'citizen_s', 'rover_s')): s.put(c, 9.3 + i * 5.2 if i < 2 else 9.3 + (i + 2) * 2.6, 8.5, N, solid=i < 2)
    for x in (-13, 13): lamppost(s, x, 13, PI, 8)
    stain(s, 'manhole', 2, 6, .8, None, 1, rot=0); stain(s, 'oil', -3, 1, 2.5); stain(s, 'grate', 5, -6.2, .6, None, 1, rot=0)
    for x, z in ((-24, 20), (24, 22), (-20, 30), (18, 32), (2, 40)): s.tree(r.choice(('sycamore', 'ash', 'oak')), x, z, 1.1, solid=False)
    skyline(s, 0, 0, 70, 95, 24, 3, 10, 30)

    anc(s, 'start', 0, 6, N); anc(s, 'door', 0, -7.2, N); anc(s, 'drop', 0, -2.5, E); anc(s, 'cab', 0, -.3, E); anc(s, 'porter', -1, -6, S_); anc(s, 'porter2', 1, -6.2, S_)
    anc(s, 'mid', -.8, 4, E); anc(s, 'mid2', .8, 4, W_)
    s.paths['in'] = [[-22, 40], [-18, 14], [-10, 1.5], [-4, -.2], [0, -.3]]; s.paths['out'] = [[0, -.3], [6, 0], [7, 14], [8, 45]]
    return done(s)
