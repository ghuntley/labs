"""The bare room where the deal is put to Renton: brown striped paper, a hole knocked through to blue darkness, an
orange glazed door and a faded mural of a face in the corner."""
from _south import *

BROWN = ('woodchip', '#8a6448')


def mural(s, w=2.6, h=3.0):
    """The faded ground of a painted mural. The chapter paints the face over it."""
    r = random.Random(5)
    with fine(s, 0):
        for k, (c, f) in enumerate((('#6e5a4c', 1), ('#6a5c54', .75), ('#7a6650', .45))):
            s.m('matte', c); s.face([(math.cos(a) * w * .5 * f * r.uniform(.85, 1.1), 1.6 + math.sin(a) * h * .48 * f * r.uniform(.85, 1.1), .004 + k * .002) for a in np.linspace(0, 2 * PI, 25)[:-1]], (0, 0, 1))
        decal(s, 'peel', .6, 2.3, 1.2, None, .7, .012); decal(s, 'stain', 0, 2.4, 1.8, None, .5, .012)


def build():
    Wd, D, H = 7.6, 8.4, 3.2; r = random.Random(31)
    s, rm = box_room('lockup', Wd, D, H, BROWN, ('boards', '#5a4a3c'), [Gap('n', 1.6, 2.2, 1.3, y=1.0, walk=False), Dr('s', -2.4, .95, 2.1, '#5a4a3c', 'wood'), W('w', 1.8, 1.3, 1.8, .9)],
                     'street', 1.0, 167, ('plaster', '#8a8070'), 1.4, 9, dict(cols=2, rows=3, frame='#8a8070'), skirt='#4a3a2c', meta=dict(street=0))
    # the ragged hole in the north wall
    with rm.on('n', 1.6), fine(s, 0):
        s.m('glow', '#050a18'); Q(s, -1.6, .6, 1.6, 2.8, -1.2)
        s.m('matte', '#101420')
        for a in ((-1.6, .6, -1.55, 2.8), (1.55, .6, 1.6, 2.8)): s.box(a[0], a[1], -1.2, a[2], a[3], -.3)
        s.box(-1.6, .55, -1.2, 1.6, .6, -.3); s.box(-1.6, 2.8, -1.2, 1.6, 2.85, -.3)
        s.m('glow', '#0a1434')
        for i in range(4): Q(s, -1.0 + i * .55, .8, -.9 + i * .55, 2.6, -1.1)
        Q(s, -1.4, 1.6, 1.4, 1.7, -1.1)
        edge = []
        for i in range(40):
            a = i / 40 * 2 * PI; c, sn = math.cos(a), math.sin(a); k = max(abs(c) / 1.1, abs(sn) / .65)
            ox, oy = c / k, sn / k; f = r.uniform(.55, 1.0) if i % 2 else r.uniform(.75, 1.0)
            edge.append(((ox * 1.02, 1.65 + oy * 1.03), (ox * f, 1.65 + oy * f * r.uniform(.8, 1.05))))
        for (o1, i1), (o2, i2) in zip(edge, edge[1:] + edge[:1]):
            M(s, BROWN); s.face([(*o1, .005), (*o2, .005), (*i2, .005), (*i1, .005)], (0, 0, 1))
            s.m('plaster', '#b8b0a0'); s.face([(*i1, .008), (*i2, .008), (i2[0] * 1.08, 1.65 + (i2[1] - 1.65) * 1.12, .008), (i1[0] * 1.08, 1.65 + (i1[1] - 1.65) * 1.12, .008)], (0, 0, 1))
        s.m('wood', '#6a5440')
        for y in (1.2, 1.45, 2.0, 2.15): s.box(-1.1, y, -.06, -1.1 + r.uniform(.3, .8), y + .03, -.04)
        for x in (-.5, .4): s.box(x, 1.0, -.12, x + .05, 2.3, -.07)
        s.m('plaster', '#a8a090')
        for i in range(14): s.ball(r.uniform(-1.2, 1.2), .03, r.uniform(.1, .8), r.uniform(.03, .09), 5, sy=.5)
    s.light(1.6, 1.7, -3.6, '#3060ff', .9, 5)
    # the orange glazed door in the corner
    with s.at(-2.9, 0, -3.3, ry=PI / 4), fine(s):
        M(s, BROWN); s.box(-1.3, 0, -.1, 1.3, H, 0)
        s.m('glow', '#080c18'); Q(s, -.5, 0, .5, 2.3, .005)
        s.m('paint', '#c8601c')
        for a in ((-.6, 0, -.5, 2.4), (.5, 0, .6, 2.4), (-.6, 2.3, .6, 2.4)): s.box(a[0], a[1], 0, a[2], a[3], .08, skip='b')
        with s.at(-.5, 0, .08, ry=-1.1):
            s.m('paint', '#c8601c')
            for a in ((0, 0, .1, 2.28), (.9, 0, 1.0, 2.28), (0, 0, 1.0, .5), (0, 2.18, 1.0, 2.28), (.48, .5, .52, 2.18)): s.box(a[0], a[1], -.025, a[2], a[3], .025)
            for j in range(1, 5): s.box(.1, .5 + j * .336 - .02, -.02, .9, .5 + j * .336 + .02, .02)
            s.m('clear'); Q(s, .1, .5, .9, 2.18, 0)
        s.solid(-1.3, -1, 1.3, 0, H)
    with rm.on('w', -1.2): mural(s)
    with fine(s, 0):  # faint stripes in the paper
        for k, L in (('n', Wd), ('s', Wd), ('e', D), ('w', D)):
            for i in range(int(L / .24)):
                c = -L / 2 + .12 + i * .24; u = rm.u(k, c)
                if any(abs(o['x'] - u) < o['w'] / 2 + .15 for o in rm.ops.get(k, [])) or k == 'w' and abs(c + 1.2) < 1.3: continue
                with rm.on(k, c): s.m('woodchip', '#856044'); Q(s, -.04, .2, .04, H, .002)
    with rm.on('e', -.5):  # a dead serving hatch
        s.m('matte', '#15120f'); Q(s, -1.0, 1.0, 1.0, 2.0, .005); s.m('wood', '#4a3a2c'); s.box(-1.1, .95, 0, 1.1, 1.0, .3, skip='b'); s.box(-1.1, 2.0, 0, 1.1, 2.1, .06, skip='b')
        s.m('shutter', (.6, .6, .6)); Q(s, -1.0, 1.6, 1.0, 2.0, .02)
    with rm.on('w', 1.8):
        s.m('plywood', (.7, .65, .6)); Q(s, -.7, .85, .1, 2.75, .02)
        with s.at(.3, 1.3, .04, rz=.2): Q(s, -.6, -.15, .6, .15, 0)
    grime(s, rm, 22, ('stain', 'damp', 'peel', 'crack', 'mould', 'drip'), 8, .7, (.8, 1.6), avoid=(('w', -1.2, 1.6),))
    for i in range(6): cstain(s, r.choice(('stain', 'damp', 'mould')), r.uniform(-3, 3), H, r.uniform(-3, 3), 1.8, None, .8)
    for i in range(10): stain(s, r.choice(('stain', 'litter', 'mud', 'spill')), r.uniform(-3, 3), r.uniform(-3.5, 3.5), r.uniform(.8, 1.6), None, .6)
    # the little that is left
    with s.at(2.2, 0, -3.2, ry=-.5): chair_(s, ('wood', '#4a3a2c'), kind='bar')
    with s.at(-.6, 0, -3.3):  # an enamel basin on the floor
        s.m('gloss', '#d8d4c8'); s.lathe([(0, 0), (.25, 0), (.32, .16), (.3, .16), (.24, .02), (0, .02)], 16); s.m('gloss', '#1c2a5a'); s.cyl(0, .15, 0, .325, .015, 16, caps=False)
    with s.at(3.3, 0, 2.6, ry=W_): mattress(s, .9, 1.9, '#8a8070', .14, None, 3, None)
    cbox_(s, 3.3, 0, -3.7, .5, .4, .4, .3, '#7a6040', True); cbox_(s, -3.4, 0, 3.6, .5, .4, .4, .1, '#7a6040')
    s.prop('s_crate', 3.2, 0, 1.0, .3)
    litter(s, -3.5, -3.8, 3.5, 3.8, 30, 5, ('can', 'paper', 'bottle', 'box'), avoid=((0, -.5, 2.2),))
    pipe(s, [(3.7, 2.9, -4.2), (3.7, 2.9, 4.2)], .04, '#5a5048', 'metal'); pipe(s, [(3.7, 2.9, 3.5), (3.7, 0, 3.5)], .04, '#5a5048', 'metal')
    bulb(s, 0, 2.6, -.5, H, .9, 8, '#ffc890')
    fill_light(s, 0, 2.4, 1.5, .7, 8); fill_light(s, -2, 2, -1, .4, 5)
    s.effect('shaft', -3.7, 2.4, 2.0, d=[1, -.5, -.3], len=6, w=.8, i=.12, sun=1); s.effect('motes', -1.5, .3, 1, r=2.5)

    ringa(s, 't', 5, 0, -.5, 1.4, .3)
    anc(s, 'chair', 2.2, -3.2, -.5); anc(s, 'start', -2.4, 3.4, N); anc(s, 'door', -2.4, 3.7, S_); anc(s, 'mid', -.6, -.5, E); anc(s, 'mid2', .6, -.5, W_)
    anc(s, 'mural', -2.6, -1.2, 1.9); anc(s, 'hole', 1.4, -3.0, -.3); anc(s, 'orange', -2.0, -2.3, .8)
    age(s, 1.0, 9); wash(s, (1.6, 1.6, -4), '#3060ff', 3, .4)
    return done(s, ('t0', 't1', 't2', 't3', 't4', 'mural', 'hole', 'orange'))
