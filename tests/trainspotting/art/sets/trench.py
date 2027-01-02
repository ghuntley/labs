"""Swanney's room as it feels from inside the carpet: a grave-shaped trench lined in deep red pile, a flaking ceiling far above.
The lining that moves is drawn by js/acts/fall/sink.js; what stands here lies just outside it."""
from _south_fall import *

TW, TL, TD = .56, 1.2, 2.3   # half width, half length, depth. Keep in step with sink.js.


def build():
    x0, x1, z0, z1, H = -3.6, 4.2, -4.2, 4.2, 3.4
    s = interior('trench', (x0, z0, x1, z1), H, None, .9, 93, sub=.5)
    s.meta['vb'] = [[x0, -TD - .2, z0], [x1, H, z1]]; s.nodress = True
    rm = Rm(s, x0, z0, x1, z1, H)
    rm.win('n', -1.4, 1.3, 2.1, .7, fit='none'); rm.win('n', 1.8, 1.3, 2.1, .7, fit='none')
    WALL = ('s_vinylpaper', tone('s_vinylpaper', '#4e4440', .8))
    rm.shell(WALL, None, None, 0, skirt=None, th=.3, reveal=('plaster', '#6a6458'))
    trim(s, rm, 0, [(.025, 0), (.025, .2), (.018, .215), (.018, .23), (.008, .25), (0, .25)], ('paint', '#6e6858'))
    trim(s, rm, H, COVE, ('plaster', '#8a8672'))
    trim(s, rm, H - .55, CAP, ('paint', '#6e6858'), 'sew')

    # the ceiling, its band of flakes laid across the view from below
    k = TILE['s_flake']; s.m('s_flake', (.5, .53, .48))
    q = [(x0, H, z0), (x1, H, z0), (x1, H, z1), (x0, H, z1)]
    s.quad(*q, uv=[(p[0] / k + .3, p[2] / k + .42) for p in q], sub=.5)
    with s.at(0, H, 0, rx=H90):  # local +Y runs toward +Z
        flakes(s, 70, -1.6, -.2, 1.6, .35, 4, (.05, .15), '#6e6c5c'); flakes(s, 14, -2.5, -2.5, 2.5, 2.5, 5, (.03, .08), '#74715f')
        flakes(s, 16, -2.5, 3.1, 2.5, 3.6, 6, (.03, .09), '#74715f'); flakes(s, 16, -2.5, -3.3, 2.5, -2.8, 8, (.03, .09), '#74715f')
    cstain(s, 'damp', 1.2, H, -1.4, 2.2, None, .5); cstain(s, 'crack', -1.3, H, 1.3, 1.8, None, .6); cstain(s, 'stain', -.6, H, -1.8, 1.6, None, .5)

    # bare screed round a great red rug
    rx0, rx1, rz0, rz1 = x0 + .25, 1.25, -3.0, 3.0
    s.m('s_steps', 1.3)
    for a in ((x0, z0, x1, rz0), (x0, rz1, x1, z1), (x0, rz0, rx0, rz1), (rx1, rz0, x1, rz1)): F(s, *a, -.025, sub=.8)
    s.m('s_pile')
    e = .03  # the moving lining sits inside this
    for a in ((rx0, rz0, rx1, -TL - e), (rx0, TL + e, rx1, rz1), (rx0, -TL - e, -TW - e, TL + e), (TW + e, -TL - e, rx1, TL + e)): F(s, *a, 0, sub=.5)
    s.box(rx0, -.03, rz0, rx1, 0, rz1, skip='dt', sub=0)
    W2, L2, D2 = TW + e, TL + e, TD + .1
    F(s, -W2, -L2, W2, L2, -D2, sub=.6)
    for (ax, az, bx, bz) in ((-W2, -L2, W2, -L2), (W2, -L2, W2, L2), (W2, L2, -W2, L2), (-W2, L2, -W2, -L2)):
        s.quad((ax, -D2, az), (bx, -D2, bz), (bx, 0, bz), (ax, 0, az), sub=.6)
    dim(s, lambda v, n: .8 - .5 * np.clip(-v[:, 1] / TD, 0, 1) - .25 * sstep(1.5, 4, np.hypot(v[:, 0], v[:, 2] * .8)), ['s_pile'])
    r = random.Random(7)
    with fine(s, 0):  # a frayed edge to the rug
        s.m('s_pile', .8)
        for i in range(200):
            z = r.uniform(rz0, rz1); l = r.uniform(.02, .07); s.tri((rx1 - .01, -.004, z), (rx1 - .01, -.004, z + .012), (rx1 + l, -.02, z + r.uniform(-.02, .03)))

    # the wall seen across the rug
    with rm.on('w', -.5): colrad(s, 0, 11, .72, '#7e8480')
    with s.at(x0 + .26, 0, 1.0, ry=H90 + .2, rx=-.12, sc=1.15): rucksack(s, '#a4a830')
    with rm.on('w', -1.6): socket(s, 0, .32)
    with rm.on('w', 2.6): paneldoor(s, .9, 2.2, ('paint', '#2e4a40'), ('paint', '#6e6858'))
    with rm.on('w', 0): flakes(s, 10, -3.5, .4, 2, 2.6, 9, (.03, .07), '#5a504a')
    s.prop('empties', x0 + .6, 0, -1.9, .4, solid=False); s.prop('can', x0 + .9, 0, 1.7, 1, solid=False); s.prop('newspaper', x0 + 1.3, .002, -1.2, .7, solid=False)

    # windows: one gelled red behind a rag of curtain, the other grey
    with rm.on('n', -1.4):
        sashwin(s, 1.3, 2.1, .7, '#5a5246', ('pane', (1.6, .12, .08)), .2, 2, 4)
        with fine(s): s.m('linen', '#6a1a14'); hang(s, -.95, -.35, 3.0, .3, .1, 5, .05, rows=6); hang(s, .45, .9, 3.0, .5, .1, 4, .05, rows=6)
    with rm.on('n', 1.8):
        sashwin(s, 1.3, 2.1, .7, '#5a5246', ('pane', (.5, .55, .55)), .2, 2, 4)
        with fine(s): s.m('linen', '#4a4a40'); hang(s, -.9, .2, 3.0, .4, .1, 8, .05, rows=6, sag=.08)
    with rm.on('n', .2): s.m('metal', '#333333'); s.rod((-2.6, 3.02, .1), (2.6, 3.02, .1), .012, 6)
    s.prop('mattress2', 3.1, -.02, 1.6, .25, solid=False); s.prop('binbag', 3.6, -.02, -3.4, 1, solid=False); s.prop('cardboard', 3.7, -.02, -2.6, .3, solid=False)
    s.prop('empties', 1.6, 0, -2.4, 2, solid=False); s.prop('s_coat', -1.8, 0, 2.2, 1, solid=False)
    with rm.on('s', 1.5): paneldoor(s, .95, 2.2, ('paint', '#3a3a34'), ('paint', '#6e6858'))
    with rm.on('e', -1): colrad(s, 0, 12, .7, '#7e8480')
    grime(s, rm, 12, ('stain', 'damp', 'drip', 'crack'), 3, .6, (1, 1.8))
    for i in range(14): bit(s, r.choice(('stub', 'scrap', 'wad')), r.uniform(2.4, 4), -.025, r.uniform(-3.5, 3.5))

    # daylight from the grey side, red from the gelled window
    s.light(1.8, 1.9, -3.4, power=1.6, rng=9, kind='fill', ch=0)
    s.light(1.2, 2.2, .6, '#e8ecd8', 1.0, 7, 'window', 0, 1.2)
    s.light(-1.2, 2.4, -.4, '#e8ecd8', .8, 6, 'window', 0, .8)
    fill_light(s, 0, 1.2, 0, 1.0, 5, 0); fill_light(s, x0 + 1.2, 1.4, .3, .9, 4, 0); fill_light(s, 2.2, 1.0, 0, .6, 3, 0); fill_light(s, .1, -1.2, .3, .5, 3, 0)
    s.light(-1.4, 1.8, -3.6, '#ff2a18', 1.0, 5, 'window', 1, 1.2)
    s.effect('shaft', -1.4, 1.9, -4.1, d=[.25, -.4, 1], len=4.5, w=.9, i=.03, c='#ff3020'); s.effect('motes', 0, -2, 0, r=1.5)
    age(s, .8, 2)

    anc(s, 'pit', 0, .05, S_, -TD); anc(s, 'edge', 1.0, -.3, W_); anc(s, 'edge2', -1.0, .2, E); anc(s, 'headend', 0, -1.7, S_); anc(s, 'footend', 0, 1.7, N)
    anc(s, 'start', 1.6, 2.5, N); anc(s, 'door', 1.5, 3.7, S_); anc(s, 'mid', 1.4, 0, W_); anc(s, 'mid2', 2.4, 0, W_)
    ringa(s, 's', 6, 0, 0, 2.3)
    return done(s, check=False)
