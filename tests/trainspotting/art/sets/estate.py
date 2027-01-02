"""The estate on the edge of town: a tower block over deck-access slabs, waste grass and a boarded stair door."""
from _south_out import *


def build():
    s = city('estate', 320, (-30, -14, 30, 34), 121, ('grass', 'asphalt', 'concretefloor', 'mud'), n=129, neglect=1, hills=40, grass=.8, gtint=[.8, .72, .62])
    r = random.Random(21)
    path = [(4, 40), (3, 22), (-2, 8), (0, -6), (0, -12)]
    s.track(path, 3.2, 2, name='walk')
    s.paint(1, (1 - sstep(3.5, 4.5, np.abs(s.Z - 26))) * 1.0)
    s.paint(2, sstep(-8, -10, s.Z) * (1 - sstep(30, 34, np.abs(s.X))))
    s.paint(3, np.clip((fbm(s.X, s.Z, .12, 3, 7) - .5) * 4, 0, .8))
    # the tower
    with s.at(-11, 0, -14):
        slab_block(s, 22, 18, 16, 3, ('concrete', (.8, .78, .75)), '#5a4a40', 0, .2, 2.9)
    with s.at(0, 0, -14), fine(s, 0):
        s.m('concrete', (.7, .7, .7)); s.box(-4, 0, 0, 4, 3.4, 2.5, skip='bd'); s.box(-5, 3.4, 0, 5, 3.8, 4.5)
        s.solid(-4, 0, 4, 2.5, 4)
        s.m('plywood', (1.1, .85, .55)); Q(s, -1.1, 0, 1.1, 2.3, 2.52); s.m('metal', '#333333')
        for x in (-1.15, 0, 1.1): s.box(x, 0, 2.5, x + .05, 2.35, 2.58)
        s.box(-1.15, 2.3, 2.5, 1.15, 2.36, 2.58)
        s.m('window', '#1a1e22'); Q(s, .3, 1.4, .8, 1.9, 2.53)
        board(s, 'CAIRN HOUSE', 0, 2.9, 3.2, .5, '#2a3a4a', '#e8e8e0', 2.5, bold=.03)
        s.m('metal', '#888888'); B(s, 1.5, 1.2, 2.52, .25, .4, .04)
        for i in range(12): s.m('matte', '#222222'); Q(s, 1.42 + (i % 3) * .06, 1.25 + (i // 3) * .07, 1.46 + (i % 3) * .06, 1.29 + (i // 3) * .07, 2.545)
        s.m('glow', '#c8c0a0'); down(s, -.6, 3.2, .6, 3.5, 3.39)
        decal(s, 'graffiti', -2.7, 1.4, 2.2, None, .9, 2.51); decal(s, 'tag', .5, .8, 1.0, None, .9, 2.53); decal(s, 'grime', 0, .4, 8, .8, .8, 2.51)
    s.light(0, 3, -10, '#ffe0b0', 1, 9)
    # the wall with the message on it
    brickwall(s, (5, -9), (13, -9), 2.4, .4, ('concrete', (.85, .85, .82)))
    with s.at(9, 0, -8.8):
        text(s, 'KEEP OUT', 0, 1.5, .01, .55, 5, 'matte', '#a01818', bold=.05, shear=.15)
        text(s, 'STAY AWAY', .4, .75, .01, .4, 5, 'matte', '#a01818', bold=.05, shear=.1)
        decal(s, 'drip', -1, .9, 3, 1.2, .6); decal(s, 'tag2', 3, 1.8, 1.2, None, .8)
    # deck-access slabs around
    with s.at(-34, 0, 30, ry=H90): slab_block(s, 60, 5, 12, 5, ('concrete', (.9, .88, .85)), '#7a5a3a', 0, .2, decks=True)
    with s.at(36, 0, -30, ry=-H90): slab_block(s, 60, 4, 12, 6, ('harling', '#8a847a'), '#4a5a6a', 0, .2, decks=True)
    with s.at(40, 0, 50, ry=PI): slab_block(s, 80, 4, 12, 7, ('concrete', None), '#6a4a3a', 1, .2)
    towerblock(s, -60, -70, 20, 16, 4, .3); towerblock(s, 55, -80, 20, 20, 5, -.2); towerblock(s, 90, 60, 18, 14, 6)
    skyline(s, 0, 0, 120, 150, 30, 8, 8, 20)
    # a dead playground
    with s.at(-16, 0, 8):
        s.m('asphalt'); F(s, -5, -4, 5, 4, .03); s.meta.setdefault('nograss', []).append([-21, 4, -11, 12])
        s.prop('swings', -1.5, 0, -1, .2)
        with fine(s, 0):
            s.m('paint', '#a83a2a'); s.cyl(2.5, 0, 1.5, 1.3, .25, 14); s.m('paint', '#c8a020')
            for i in range(4):
                with s.at(2.5, .25, 1.5, ry=i * H90): s.tube([(0, 0, 0), (0, .8, 0), (1.1, .8, 0), (1.2, 0, 0)], .03, 5)
        s.post(2.5, 1.5, 1.3, 1)
        fence(s, [(-5, -4), (5, -4), (5, 4)], 1.0, ('paint', '#3a5a7a'))
    # lock-up garages to kick against
    with s.at(14, 0, 6), fine(s, 0):
        mass(s, 12, 6, 2.6, ('brick', (.8, .8, .8)))
        for i in range(4):
            s.m('shutter', r.choice(((.6, .7, .9), (.8, .6, .5), (.7, .7, .7)))); Q(s, i * 3 + .3, 0, i * 3 + 2.7, 2.2, .02)
            if i % 2: decal(s, 'graffiti2', i * 3 + 1.5, 1.2, 2, None, .9, .03)
    s.solid(14, 0, 26, 6, 2.6)
    # bins, a burnt-out car, washing
    for i in range(3): wheelie(s, -6 - i * .8, -12.5, r.uniform(-.3, .3), '#3a3e40')
    for i in range(5): binbag(s, -9 + r.uniform(-1, 1), 0, -11.5 + r.uniform(-.5, .5), .3, seed=i)
    with s.at(-20, 0, -6, ry=.6):
        s.prop('car3_s', 0, 0, 0, 0, tint='#3a2a24'); stain(s, 'soot', 0, 0, 6, None, .9)
    with s.at(20, 0, -4), fine(s, 0):
        s.m('metal', '#777777')
        for x in (-4, 4): s.cyl(x, 0, 0, .04, 2.1, 6); s.rod((x, 2.0, -.6), (x, 2.0, .6), .03, 5)
        for z in (-.5, 0, .5): s.rod((-4, 2.0, z), (4, 2.0, z), .006, 3)
        for i in range(5):
            s.m('linen', r.choice(('#c8c8c0', '#8a4a4a', '#4a6a8a', '#c8b080'))); x = -3.5 + i * 1.5; hang(s, x, x + r.uniform(.6, 1.2), 2.0, r.uniform(1.0, 1.4), r.choice((-.5, 0, .5)), 4, .04)
    for x, z in ((-4, 18), (4, 4), (-6, -6), (12, 21), (-18, 21)): lamppost(s, x, z, E if x < 0 else W_, 6, abs(x) < 8)
    for i, (c, x) in enumerate((('citizen_s', -14), ('renault_s', -8), ('van2_s', 14), ('car2_s', 22))): s.put(c, x, 28.5 if i % 2 else 23.6, E if i % 2 else W_)
    s.put('parkbench', 6, 14, -1.8); bin_(s, 6.3, 16)
    litter(s, -12, -12, 14, 20, 40, 9, ('can', 'paper', 'bottle', 'box'))
    for i in range(14): s.tree(r.choice(('bush', 'bramble')), r.choice((-1, 1)) * r.uniform(24, 31), r.uniform(-10, 20), r.uniform(.8, 1.4), solid=False)
    for x, z in ((-26, -10), (28, 16), (-27, 18), (26, -11)): s.tree('birch', x, z, .8)

    anc(s, 'start', 3.5, 20, N); anc(s, 'door', 0, -10.6, N); anc(s, 'tommy', .5, -11.2, S_); anc(s, 'graffiti', 9, -6.5, N); anc(s, 'neighbour', 5.5, -5, -1.2)
    anc(s, 'wall', 17, 5.9, N); anc(s, 'gav', 1, 10, .3); anc(s, 'meet', 1.3, 11.6, N + .2); anc(s, 'away', 4, 32, S_)
    anc(s, 'mid', -.6, 12, E); anc(s, 'mid2', .6, 12, W_)
    return done(s, ('graffiti', 'neighbour', 'gav', 'meet'))
