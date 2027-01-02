"""The back yard of the pub: harled walls, a fire door, kegs, and a high block wall with Leith beyond it."""
from _south_out import *


def keg(s, x, y, z, lying=None):
    with fine(s), s.at(x, y + (.21 if lying is not None else 0), z, ry=lying or 0, rx=H90 if lying is not None else 0):
        s.m('metal', '#a8acb0'); s.lathe([(0, .03), (.17, 0), (.2, .02), (.21, .15), (.22, .17), (.21, .19), (.21, .41), (.22, .43), (.21, .45), (.2, .58), (.18, .6), (.16, .56), (0, .56)], 14)


def crates(s, x, y, z, n=3, ry=0, seed=0):
    r = random.Random(seed)
    with fine(s, 0):
        for i in range(n):
            with s.at(x + r.uniform(-.03, .03), y + i * .3, z, ry=ry + r.uniform(-.1, .1)):
                c = r.choice(('#a82a20', '#2a5a9a', '#c89a20', '#2a7a4a')); s.m('plastic', c); B(s, 0, 0, 0, .5, .29, .36, skip='d')
                s.m('matte', '#1a1410'); F(s, -.22, -.15, .22, .15, .292)
                for sz in (-1, 1): s.box(-.1, .18, sz * .18 - .003, .1, .23, sz * .18 + .003)
                if i == n - 1:
                    for k in range(6): s.m('gloss', '#3a2410'); s.cyl(-.15 + (k % 3) * .15, .29, -.08 + (k // 3) * .16, .03, .06, 6, .015)


def build():
    s = city('yard', 160, (-4.5, -5.5, 4.5, 5.5), 81, ('concretefloor', 'setts', 'asphalt', 'mud'), neglect=.9, hills=30, gtint=[.62, .6, .58])
    s.paint(1, sstep(-8, -12, s.Z)); s.paint(3, np.clip((fbm(s.X, s.Z, .4, 2, 3) - .55) * 4, 0, .6))
    r = random.Random(4)
    # the pub's back wall to the south
    with s.at(6, 0, 5.5, ry=PI):
        mass(s, 12, 10, 7, ('harling', '#6e6a62'), top=False); pitched(s, 12, 10, 7, 3, gable=('harling', '#6e6a62')); stack(s, 1, 7, -5, ('sandstone', None), 4, 4)
        with s.at(6, 0, 0):
            fake_door(s, 0, 1.0, 2.1, '#4a2420', 'wood', '#3a2a24', panels=False)
            board(s, 'Fire Exit', 0, 1.75, .42, .13, '#1a7a3a', '#ffffff', .045, .005)
            s.m('concrete'); s.box(-.8, 0, 0, .8, .08, .5, skip='bd')
            s.m('metal', '#222222'); B(s, 0, 2.5, .1, .2, .25, .2); s.m('lamp', '#ffc080'); B(s, 0, 2.52, .2, .14, .18, .04)
            s.light(0, 2.6, .6, '#ffb060', 1.2, 8)
        for x in (3.6, 9.5):  # glass bricks
            with fine(s, 0):
                s.m('concrete', (.6, .6, .6)); s.box(x - .62, 1.0, 0, x + .62, 2.9, .05, skip='b')
                for i in range(5):
                    for j in range(8):
                        s.m('gloss', r.choice(('#5a6a70', '#62727a', '#52626a'))); s.box(x - .54 + i * .22, 1.08 + j * .22, .05, x - .35 + i * .22, 1.27 + j * .22, .07, skip='b')
                s.m('concrete', (.5, .5, .5)); s.box(x - .7, .92, 0, x + .7, 1.0, .12, skip='b')
            decal(s, 'drip', x, .5, 1.2, .9, .8)
        for x in (2.5, 6, 9.5): window_(s, x, 4.3, 1.2, 1.6, r, .4, '#c8c0b0')
        pipe(s, [(4.8, 7, .1), (4.8, .2, .1), (4.8, .05, .3)], .05, '#2a2a2a', 'metal'); pipe(s, [(7.5, 3.2, .08), (11, 3.2, .08)], .03, '#555555', 'metal')
        s.m('metal', '#777777'); B(s, 7.6, 2.6, .2, .7, .6, .4); s.m('matte', '#111111'); disc(s, 7.6, 2.9, .405, .24)
        decal(s, 'grime', 3, .5, 4, 1, .8); decal(s, 'grime', 9.5, .5, 4, 1, .8); decal(s, 'drip', 4.8, 4, 1, 3, .7); decal(s, 'peel', 8.2, 1.2, 1.2, 1.6, .8); decal(s, 'damp', 1.5, 2.5, 2, 2.5, .7)
    # side walls: tenement gable to the west with a kitchen window, lower wall and gate to the east
    with s.at(-4.6, 0, 6, ry=H90):
        mass(s, 12, 10, 13, ('tenement', None), top=False); pitched(s, 12, 10, 13, 3, gable=('tenement', None)); stack(s, 6, 14, -5, ('sandstone', None), 6, 3.5)
        window_(s, 5, 1.5, 1.2, 1.5, r, 1, '#d8d4c8')
        with fine(s, 0):
            s.m('cloth', '#c85a4a'); Q(s, 4.4, 1.5, 4.7, 3.0, .03); Q(s, 5.3, 1.5, 5.6, 3.0, .03)
            plant(s, 5.1, 1.42, .1, .35, seed=1, n=8)
        for f in range(1, 4):
            for x in (2.5, 6, 9.5): window_(s, x, 1.2 + f * 3.1, 1.1, 1.7, r, .35, '#c8c0b0', 0 if f < 2 else 1)
        pipe(s, [(8, 13, .1), (8, 0, .1)], .06, '#1c1c1c', 'metal')
        s.m('matte', '#dddddd'); s.tube([(3, 7.2, .1), (8, 6.6, 6), (11, 7, 12)], .01, 3)
    brickwall(s, (4.7, -5.8), (4.7, -1.2), 2.6, .35, ('brick', (.8, .75, .7))); brickwall(s, (4.7, 1.2), (4.7, 5.6), 2.6, .35, ('brick', (.8, .75, .7)))
    with s.at(4.7, 0, 0, ry=-H90), fine(s):
        for sx in (-1, 1):
            s.m('planks', '#3e5a48'); s.box(min(0, sx * 1.2) + .01, .05, -.04, max(0, sx * 1.2) - .01, 2.4, .04)
            s.m('wood', '#34503e')
            for y in (.4, 1.9): s.box(min(0, sx * 1.2) + .05, y, .04, max(0, sx * 1.2) - .05, y + .12, .08)
            s.beam((sx * .1, .5, .06), (sx * 1.1, 1.9, .06), .04, .1)
        s.m('metal', '#777777'); s.tube([(-.2, 1.2, .1), (-.1, 1.1, .14), (0, 1.08, .15), (.1, 1.1, .14), (.2, 1.2, .1)], .015, 5); s.m('gold', '#b09040'); B(s, 0, .98, .15, .07, .08, .03)
        s.solid(-1.2, -.1, 1.2, .1, 2.5)
    # the high wall
    brickwall(s, (-4.8, -5.7), (4.9, -5.7), 3.0, .4, ('breezeblock', (.62, .6, .58)), ('concrete', (.6, .6, .6)))
    with s.at(0, 0, -5.5):
        decal(s, 'grime', -2.5, .5, 4, 1, .9); decal(s, 'grime', 2.5, .5, 4, 1, .9); decal(s, 'damp', 2.6, 1.8, 2, 2, .7); decal(s, 'drip', -.5, 2.2, 2.5, 1.6, .7); decal(s, 'moss', -3.8, .5, 1.2, 1, .8); decal(s, 'crack2', -1.8, 2, 1.4, None, .7)
        with fine(s, 0):
            for i in range(9): s.m('matte', '#1e1c1a'); x = r.uniform(-1.3, 1.3); y = .4 + i * .28; Q(s, x, y, x + .22, y + .1, .01)
    # kegs and crates
    for x, z, n in ((-3.9, -5.1, 3), (-3.42, -5.1, 4), (-2.94, -5.1, 3), (-3.7, -4.6, 2), (-3.2, -4.6, 1), (-1.6, -5.15, 1), (1.5, -5.15, 2), (1.98, -5.15, 1)):
        for k in range(n): keg(s, x, k * .6, z)
    keg(s, -2.3, 0, -4.6, .7); s.post(1.98, -5.15, .25, .6)
    s.solid(-4.3, -5.4, -2.6, -4.35, 1.2); s.post(-1.6, -5.1, .25, .6); s.post(1.5, -5.1, .25, 1.2)
    for i, (x, z, n) in enumerate(((3.9, -4.9, 5), (3.3, -5.0, 4), (3.95, -4.3, 3), (2.7, -5.05, 2), (3.9, 4.8, 4), (3.3, 4.9, 2))): crates(s, x, 0, z, n, 0, i)
    s.solid(2.4, -5.4, 4.4, -4.7, 1.2); s.solid(3.6, -4.7, 4.4, -4.0, .9); s.solid(3.0, 4.6, 4.4, 5.4, 1.2)
    wheelie(s, -3.9, 4.6, .2, '#2e3a30'); wheelie(s, -3.1, 4.8, -.1, '#2a3a5a'); binbag(s, -2.4, 0, 5.0, .3, seed=1); binbag(s, -4.1, 0, 3.7, .28, seed=3)
    with s.at(-4.2, 0, -2.2, ry=H90):  # pallets
        for i in range(4):
            s.m('planks', '#8a7050')
            for k in range(5): s.box(-.6, i * .14 + .1, -.5 + k * .22, .6, i * .14 + .13, -.36 + k * .22, bev=-1)
            for k in (-.5, 0, .5): s.box(k - .05, i * .14, -.5, k + .05, i * .14 + .1, .5, bev=-1)
        s.solid(-.6, -.5, .6, .5, .6)
    stain(s, 'manhole', .8, 1.0, .7, None, 1, rot=0); stain(s, 'oil', -1, -1, 2); stain(s, 'litter', 2.5, 3, 1.6); stain(s, 'spill', -2.5, -3.5, 1.5)
    litter(s, -4.2, -5, 4.2, 5, 16, 5, ('can', 'bottle', 'paper'), avoid=((0, 0, 2), (0, -4.5, 1.5), (0, 4, 1.2)))
    # beyond the wall: a lane, low sheds, then the roofs of Leith and the cranes of the docks
    with s.at(-30, 0, -16), fine(s, 0):
        for i in range(6):
            with s.at(i * 10, 0, -r.uniform(0, 2)):
                h = r.uniform(2.6, 3.2); mass(s, 10, 8, h, r.choice((('brick', (.7, .7, .7)), ('harling', '#6a665e'))), top=False); pitched(s, 10, 8, h, 1.8, gable=('brick', (.7, .7, .7)))
                s.m('shutter', (.7, .7, .7)); Q(s, 3, 0, 6.5, 2.3, .02)
    for i in range(6):
        with s.at(-60 + i * 20, 0, -50 - r.uniform(0, 10)): tenement(s, 20, r.choice((3, 4, 4)), 11, r.choice((('sandstone', (.8, .8, .8)), ('sootstone', (1.3, 1.3, 1.3)), ('tenement', None))), i + 3, shops=False, lod=1, solid_=False)
    with s.at(16, 0, -10, ry=-H90): tenement(s, 30, 4, 11, ('tenement', None), 9, shops=False, lod=1, solid_=False)
    with s.at(20, 0, 40, ry=PI): tenement(s, 40, 3, 11, ('sandstone', None), 12, shops=False, lod=2, solid_=False)
    with s.at(-30, 0, 30, ry=H90): tenement(s, 60, 4, 11, ('sandstone', None), 13, shops=False, lod=2, solid_=False)
    with s.at(-22, 0, -70): tower(s, 6, 24, ('sootstone', (1.4, 1.4, 1.4)), 16, 2)
    with fine(s, 0):
        for x, z in ((14, -75), (34, -68)):  # dock cranes
            s.m('paint', '#8a3a2a')
            for sx in (-3, 3):
                for sz in (-3, 3): s.beam((x + sx, 0, z + sz), (x + sx * .5, 18, z + sz * .5), .6)
            B(s, x, 18, z, 5, 5, 6); s.beam((x, 22, z), (x + 6, 38, z - 16), .8); s.beam((x, 23, z), (x, 30, z), .5); s.beam((x, 30, z), (x + 6, 38, z - 16), .15)
        s.m('matte', '#151515')
        s.tube(spline([(-4.6, 9, -3), (2, 7.6, -5), (16, 9.5, -8)], 6), .015, 3); s.tube(spline([(-4.6, 10, 2), (4, 8.4, -3), (16, 10, -9)], 6), .015, 3)
        s.m('wood', '#3a3028'); s.cyl(8, 0, -12, .14, 8, 6, .1); s.beam((7.2, 7.5, -12), (8.8, 7.5, -12), .1)
    lamppost(s, -9, -13, 0, 7, False)
    s.put('car2_s', -7, -9.5, E, solid=False)
    age(s, .8, 3, H=6)

    anc(s, 'start', 0, 4.3, N); anc(s, 'door', 0, 4.9, S_); anc(s, 'gate', 3.8, 0, E); anc(s, 'wall', 0, -4.95, N); anc(s, 'top', 0, -5.7, N, 3.1)
    anc(s, 'kegs', -3.2, -3.6, N); anc(s, 'crates', 3.0, -3.8, N); anc(s, 'window', -3.7, 1.0, W_); anc(s, 'listen', 2.4, 4.7, S_); anc(s, 'beyond', 0, -8, N)
    anc(s, 'mid', -.6, .5, E); anc(s, 'mid2', .6, .5, W_)
    return done(s, ('gate', 'kegs', 'crates', 'window', 'listen'))
