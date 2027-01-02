"""The 'beautifully converted' flat on the A1. Front room with the road outside the north windows; a box room to the
north-west and a galley kitchen to the north-east, both reached through doorways at z=-1."""
from _south import *
from shapes import label

CREAM = ('plaster', '#d8d0b4')
WHITE = '#e8e4d6'


def build():
    H = 2.7; x0, x1, z0, z1 = -3.4, 3.4, -4.6, 4.2; r = random.Random(7)
    s = interior('a1flat', (x0, z0, x1, z1), H, 'street', .55, 143, sub=.6, viewY=-60)
    fit = dict(cols=2, rows=2, frame=WHITE)
    floor = ('carpet', tone('carpet', '#7a6a58', .8))
    F_ = Rm(s, x0, -.94, x1, z1, H); Bx = Rm(s, x0, z0, -.36, -1.06, H); K = Rm(s, -.24, z0, x1, -1.06, H)
    F_.win('w', .6, 1.5, 1.6, .8); F_.win('w', 2.8, 1.5, 1.6, .8); F_.door('s', 1.6, .9, 2.05, WHITE)
    F_.shell(CREAM, floor, ('plaster', '#d8d2c0'), 1.6, 8, fit, skirt=WHITE, skip='n', cornice=True)
    Bx.win('w', -2.8, 1.0, 1.4, .9)
    Bx.shell(('wallpaper3', '#d8c8b0'), floor, ('plaster', '#d0c8b4'), 1.3, 6, fit, skirt=WHITE, skip='se')
    K.win('n', 1.6, 1.2, 1.1, 1.1)
    K.shell(('plaster', '#c8c4a8'), ('lino', (.9, .85, .75)), ('plaster', '#d0c8b4'), 1.3, 6, fit, skirt='#b8b0a0', skip='sw')
    part(s, (x0, -1.0), (-.3, -1.0), H, CREAM, [(1.5, .9, 2.05)], .12, ('wallpaper3', '#d8c8b0'), WHITE, WHITE)
    part(s, (-.3, -1.0), (x1, -1.0), H, CREAM, [(2.2, .9, 2.05)], .12, ('plaster', '#c8c4a8'), WHITE, WHITE)
    part(s, (-.3, z0), (-.3, -1.0), H, ('wallpaper3', '#d8c8b0'), [], .12, ('plaster', '#c8c4a8'), WHITE, WHITE)
    with s.at(-2.35, 0, -1.08, ry=0): leaf_door(s, .88, 2.03, WHITE, ang=-1.5)
    with s.at(2.35, 0, -1.08, ry=PI): leaf_door(s, .88, 2.03, WHITE, ang=1.5)
    with F_.on('s', 1.6):
        text(s, '6', 0, 1.65, -.07, .14, .2, 'metal', '#b89a50', bold=.04); s.m('gold', '#b89a50'); B(s, 0, 1.0, -.08, .26, .06, .02); switch(s, .7)

    # the A1 outside the west windows
    with fine(s, 0):
        s.m('asphalt'); F(s, -40, -120, -4, 120, -1.2); s.m('paving'); s.box(-6.5, -1.3, -120, -3.7, -1.05, 120)
        s.m('matte', '#d8d8d0')
        for x in (-10, -13.5, -17, -20.5):
            for z in range(-110, 110, 8): F(s, x - .07, z, x + .07, z + 3, -1.19)
        s.m('metal', '#8a8e90'); s.box(-6.3, -.1, -60, -6.25, -.05, 60); s.box(-6.3, -.8, -60, -6.25, -.75, 60)
        for z in np.arange(-40, 40, .5): s.box(-6.29, -1.05, z, -6.26, -.1, z + .03, skip='dt')
        s.m('paving'); s.box(-30, -1.3, -120, -25, -1.05, 120)
        s.m('asphalt'); F(s, -60, -120, 60, -4, -1.25)
    outside(s, 'w', 24, 160, 16, ('brick', (1.3, 1.2, 1.2)), -1.2, .2, 3); outside(s, 'n', 20, 80, 14, ('stockbrick', None), -1.2, .2, 4)
    for z in (.6, 2.8):
        with F_.on('w', z):
            radiator(s, 0, 1.2, .5, .15, '#d8d0b8'); drapes(s, 0, 2.5, 1.5, .6, '#8a7a5a', 'linen', 0, cw=.3)
            if z > 2: decal(s, 'damp', .3, .5, 1.0, None, .5, .1)

    # the stain the size of Wales
    cstain(s, 'stain', .3, H - .016, 1.4, 2.4, 2.0, 1.0); cstain(s, 'damp', .5, H - .018, 1.6, 1.8, None, .9); cstain(s, 'mould', -.1, H - .02, 1.2, 1.2, None, .7)
    with fine(s, 0):
        q = random.Random(2)
        for k, (rr, c) in enumerate(((.9, '#c8bca0'), (.6, '#b8a888'), (.35, '#a89474'))):
            s.m('matte', c); s.face([(.3 + rr * 1.2 * math.cos(a) * q.uniform(.7, 1.15), H - .008 - k * .002, 1.4 + rr * math.sin(a) * q.uniform(.7, 1.15)) for a in np.linspace(0, 2 * PI, 17)[:-1]], (0, -1, 0))
    grime(s, F_, 10, ('stain', 'damp', 'crack', 'scuff', 'drip'), 3, .5)
    with F_.on('e', 1.5): decal(s, 'crack', 0, 1.6, 1.6, None, .8); decal(s, 'damp', -1.5, .6, 1.4, None, .6)
    with s.at(0, 0, -.94): decal(s, 'stain', 0, 1.8, 1.4, None, .5); socket(s, .8)
    # sparse, tired furniture
    with s.at(2.9, 0, 1.6, ry=W_): sofa_(s, 1.9, ('tweed', '#6a5a48'), 2, seed=5)
    with s.at(1.7, 0, 1.6, ry=W_): table_(s, .9, .5, .42, ('wood', '#6a4a30'))
    with s.at(-2.6, 0, 3.6, ry=2.4): armchair_(s, ('velvet', '#5a6a50'), seed=2)
    with s.at(0, 0, -.7): cabinet(s, 1.6, .8, .45, ('wood', '#7a5034'), 2, 3); flowers_(s, .5, .8, 0, ('#c8a0a0', '#d8c8a0'), 6, .12, 2, '#8a9aa0')
    with s.at(0, 0, -.94): frame_pic(s, 0, 1.6, .8, None, 'cottage', '#8a7040', 'gold')
    with s.at(3.15, 0, -.2, ry=W_): wardrobe_(s, 1.1, 1.95, .5, ('wood', '#7a5034'))
    with s.at(-1.0, 0, 3.95, ry=PI): table_(s, 1.0, .45, .75, ('wood', '#7a5034')); mug_(s, .2, .75, 0, '#a8a090')
    floorlamp(s, 3.1, 3.0, '#c8b890', False)
    stain(s, 'stain', -1, 2.2, 1.2, None, .5); stain(s, 'spill', 1, 3, .8, None, .5)

    # the box room: a single bed wedged in, made narrower still by a built-in cupboard
    s.m('plaster', '#d0c8b0'); s.box(-1.5, 0, z0, -.36, H, -2.2, skip='dt'); s.solid(-1.5, z0, -.36, -2.2, H)
    with s.at(-.93, 0, -2.2): fake_door(s, 0, .7, 2.0, WHITE)
    with s.at(-2.9, 0, -3.55): bed_(s, .85, 1.95, .48, ('velvet', '#8a2a2a'), frame=('wood', '#8a6444'), head=.9, seed=3)
    with s.at(-1.75, 0, -4.2, ry=W_): cabinet(s, .6, .75, .4, ('wood', '#8a6444'), 3)
    with Bx.on('w', -2.8): drapes(s, 0, 2.4, 1.0, .8, '#7a8a6a', 'linen', 0, cw=.25)
    cstain(s, 'mould', -2.8, H, -4.0, 1.2, None, .7)

    # galley kitchen
    with K.on('e', -2.9):
        kitchen(s, 3.0, ('formica', '#c8b898'), ('formica', '#7a6a58'), sink=-.6, hob=.9, splash=('walltile', '#c8c0a8'))
        kettle_(s, .2, .91, .2, '#c8c0a8'); mug_(s, -1.3, .91, .3)
    with s.at(.1, 0, -4.25): fridge_(s, 1.4, '#d8d4c4')
    with K.on('n', 1.6): blind(s, 0, 2.2, 1.2, .4, '#c8b890')
    with s.at(.05, 0, -2.6, ry=E): table_(s, .8, .5, .75, ('formica', '#b8a888'), ('metal', '#888888'), metal=True)
    with s.at(.6, 0, -2.6, ry=W_): chair_(s, ('metal', '#888888'), ('vinyl', '#8a3a2a'), 'tube')
    with s.at(-.24, 0, -3.5, ry=E):  # boiler
        s.m('gloss', '#e0dcd0'); B(s, 0, 1.3, .15, .45, .7, .3); pipe(s, [(-.1, 1.3, .1), (-.1, 0, .1)], .015, '#b87333', 'metal'); pipe(s, [(.1, 1.3, .1), (.1, 0, .1)], .015, '#b87333', 'metal')
        decal(s, 'drip', 0, .8, .5, 1.0, .7)

    bulb(s, -1.2, 2.3, 2.6, H, .5, 6, '#ffc890', ('linen', '#d8c8a8')); bulb(s, -2.4, 2.3, -2.6, H, .4, 5); strip(s, 1.6, -2.8, H, 1.2, 'z', .6, 5)
    fill_light(s, 0, 2, 1.5, .7, 7); fill_light(s, -2.2, 2, -2.8, .4, 5)
    s.effect('motes', -2, .3, 1.5, r=1.5)

    anc(s, 'c1', -.6, 2.2, N); anc(s, 'c2', .3, 2.3, N); anc(s, 'agent', -.2, .6, S_)
    anc(s, 'hide', -2.6, -2.0, S_); anc(s, 'hide2', 2.3, -3.4, S_); anc(s, 'hide3', -.9, -1.6, W_)
    anc(s, 'start', 1.6, 3.4, N); anc(s, 'door', 1.6, 3.7, S_); anc(s, 'mid', -.6, 1.2, E); anc(s, 'mid2', .6, 1.2, W_)
    anc(s, 'stain', .3, 1.4, N); anc(s, 'window', -2.6, 1.7, W_); anc(s, 'boxroom', -1.9, -.3, N); anc(s, 'kitchen', 1.9, -.3, N)
    anc(s, 'sofa', 2.85, 1.2, W_); anc(s, 'sofa2', 2.85, 2.0, W_); anc(s, 'bed', -2.9, -3.6, S_); anc(s, 'chair', -2.55, 3.55, 2.4)
    ringa(s, 's', 6, -.4, 1.6, 1.1)
    s.paths['view'] = [[1.2, 3.0], [-.5, 2.5], [-2.4, 1.0], [-1.9, -.4], [0, .2], [1.9, -.4]]
    age(s, .6, 4)
    return done(s, ('c1', 'c2', 'agent', 'hide', 'hide2', 'hide3', 'window', 'boxroom', 'kitchen'))
