"""The street outside Swanney's close: a lone tenement, waste ground and a long empty road along Z."""
from _south_out import *


def build():
    s = city('close', 260, (-9, -40, 9, 40), 97, ('asphalt', 'paving', 'mud', 'grass'), neglect=1, hills=25, street=1, grass=.6)
    s.paint(2, sstep(10, 13, np.abs(s.X))); s.paint(3, sstep(16, 30, np.abs(s.X)) * np.clip(fbm(s.X, s.Z, .08, 3, 2) * 2 - .4, 0, 1))
    r = random.Random(11)
    kerb(s, -9, -130, -5, 130); kerb(s, 5, -130, 9, 130)
    dashes(s, 0, -125, 125); yellows(s, -4.6, -60, 60)
    # Swanney's tenement on the west, its close at z=-10
    with s.at(-9, 0, -3, ry=H90):
        tenement(s, 14, 4, 12, ('sootstone', (1.5, 1.45, 1.4)), 4, shops=False, lit=.3)
        with fine(s, 0):
            s.m('glow', '#7a3a14'); Q(s, 6.4, 0, 7.6, 2.5, .04); s.m('matte', '#120c08'); Q(s, 6.4, 0, 7.6, .5, .05)
            for i in range(6): s.m('matte', '#2a1a10'); Q(s, 6.5, .5 + i * .18, 7.5, .56 + i * .18, .05)
            s.m('glow', '#a01008'); Q(s, 11.65, 8.0, 12.85, 9.9, .05)  # the red window upstairs
            decal(s, 'graffiti', 3, 1.4, 2.4, None, .9, .05); decal(s, 'tag', 10.5, 1.2, 1.6, None, .9, .05); decal(s, 'flypost', 8.6, 1.6, 1, 1.2, .9, .05)
            text(s, '41', 7, 3.6, .03, .3, .6, 'matte', '#d8d0c0', bold=.03)
        s.light(7, 2.2, 1.0, '#ffb060', 1.4, 9)
    with s.at(-9, 0, -17, ry=H90): tenement(s, 16, 4, 12, ('sandstone', (.75, .75, .75)), 8, shops=False, lit=.3, lod=1)
    with s.at(-9, 0, 40, ry=H90): tenement(s, 30, 4, 12, ('tenement', None), 9, shops=True, lit=.3, lod=1, shut=.6)
    with s.at(-9, 0, -50, ry=H90): tenement(s, 45, 4, 12, ('sandstone', (.8, .8, .8)), 10, shops=False, lit=.3, lod=1)
    with s.at(-9, 0, 90, ry=H90): tenement(s, 50, 4, 12, ('tenement', None), 11, shops=False, lit=.3, lod=2)
    # across the road: a gap site behind hoardings, tenements further off
    brickwall(s, (9.3, -30), (9.3, 10), 1.2, .4, ('tenement', None))
    with s.at(9.4, 0, -30, ry=-H90), fine(s, 0):
        for i in range(16):
            if i in (6, 7): continue
            s.m('plywood', (.6 + r.random() * .2,) * 3); s.box(i * 2.5, 1.2, -.05, i * 2.5 + 2.45, 2.6, .05)
            if i % 3 == 0: decal(s, r.choice(('flypost', 'flypost2', 'graffiti2', 'tag2')), i * 2.5 + 1.2, 1.9, 2, 1.2, .9, .06)
    with s.at(9, 0, -32, ry=-H90): tenement(s, 60, 4, 12, ('sandstone', (.8, .8, .8)), 12, shops=False, lit=.3, lod=1)
    with s.at(9, 0, 12, ry=-H90): tenement(s, 60, 4, 12, ('sootstone', (1.5, 1.5, 1.5)), 13, shops=True, lit=.3, lod=1, shut=.5)
    with s.at(40, 0, -40, ry=-H90): slab_block(s, 60, 5, 12, 3, lod=1, lit=.35, decks=True, solid_=False)
    towerblock(s, 70, 20, 18, 16, 2); towerblock(s, -60, -90, 18, 14, 3)
    with s.at(-40, 0, -125): tenement(s, 80, 4, 12, ('sandstone', None), 14, shops=False, lod=2, lit=.4, solid_=False)
    with s.at(40, 0, 125, ry=PI): tenement(s, 80, 4, 12, ('sandstone', None), 15, shops=False, lod=2, lit=.4, solid_=False)
    for i, z in enumerate(range(-100, 101, 24)):
        lamppost(s, -5.5 if i % 2 else 5.5, z + 4, E if i % 2 else W_, 7.5, abs(z) < 40, .12)
    for i, (c, x, z) in enumerate((('car3_s', 3.8, 14), ('citizen_s', 3.8, 22), ('van2_s', -3.8, 26), ('renault_s', 3.8, -40), ('car2_s', -3.8, -48))): s.put(c, x, z, N if x > 0 else S_)
    s.put('phonebox', -7.8, 6, E, dy=.12); bin_(s, -5.6, -2, .12)
    for i in range(4): binbag(s, -8.4 + (i % 2) * .5, .12, -4.5 + i * .5, .3, seed=i)
    litter(s, -8.8, -25, -5.2, 5, 22, 6, ('can', 'paper', 'bottle'), y=.12, avoid=((-7, -10, 2),))
    for i in range(8): stain(s, r.choice(('oil', 'manhole', 'repair', 'crack')), r.uniform(-4, 4), r.uniform(-40, 30), r.uniform(.8, 2))
    for i in range(10): s.tree('bush', r.uniform(14, 35), r.uniform(-28, 8), r.uniform(.8, 1.6), solid=False)
    s.put('tyre', 13, -8, 0, solid=False); s.put('sofa', 18, -14, .7, solid=False)

    anc(s, 'close', -8.2, -10, E); anc(s, 'kerb', -5.6, -10, E); anc(s, 'taxi', -3.6, -10, S_)
    anc(s, 'start', -7, -6, N); anc(s, 'door', -8.3, -10, W_); anc(s, 'mid', -7, -12, E); anc(s, 'mid2', -6, -12, W_)
    return done(s)
