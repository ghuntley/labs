"""Tommy's flat: lilac walls, a weights bench, a kitchen through the arch and a hundred tapes in a row along the skirting."""
from _north import *

LILAC, MAUVE = ('plaster', '#8e7488'), ('plaster', '#6e4466')


def bench(s):
    """Weights bench along Z, pad at .45, empty rack at -Z."""
    s.m('vinyl', '#1c1c20'); rc(s, 0, .38, .05, .3, .08, 1.2, .03, 2)
    s.m('paint', '#1e1e22'); s.box(-.03, .32, -.6, .03, .38, .6)
    for z in (-.5, .5): s.box(-.03, 0, z - .03, .03, .33, z + .03); s.box(-.28, 0, z - .03, .28, .05, z + .03)
    s.box(-.5, .3, -.53, .5, .35, -.47)
    for sx in (1, -1):
        s.box(sx * .48 - .025, 0, -.525, sx * .48 + .025, 1.1, -.475); s.box(sx * .48 - .03, 0, -.75, sx * .48 + .03, .05, -.25)
        s.box(sx * .48 - .03, 1.0, -.48, sx * .48 + .03, 1.02, -.4); s.box(sx * .48 - .03, 1.0, -.415, sx * .48 + .03, 1.07, -.4)
    solid(s, -.2, -.6, .2, .65, .5)


def row(s, x0, x1, gap=None):
    """Tapes standing on end along the skirting, spines out."""
    r = s.rng; x = x0; i = 0
    cols = ['#161618'] * 6 + ['#7a1a1a', '#1a3a6a', '#c8a020', '#e0dcd0', '#2a5a3a']
    while x < x1:
        if gap and gap[0] < x < gap[1]: x += .034; continue
        c = r.choice(cols); s.m('plastic', c); s.cbox(x, 0, .08, .031, .2, .12, skip='db', bev=-1)
        s.m('matte', r.choice(['#e8e4d8', '#e8e4d8', '#e8d080', '#d8e0e8'])); flat(s, x - .011, .025, x + .011, .175, .1415)
        s.m('matte', r.choice(['#1a1a1a', '#a01818', '#1a2a6a']))
        for k in range(r.randint(3, 6)): flat(s, x - .004, .15 - k * .02, x + .004, .162 - k * .02, .142)
        x += .034; i += 1


def build():
    Wd, Dp, H = 6.0, 7.6, 2.9
    ops = {'w': [W(.6, 1.5, 1.7, .8)], 's': [D_(.9, .95, 2.1, '#e0d8c8')]}
    s = interior('tommyflat', Wd, Dp, H, {'n': ('plaster', '#c8b070'), 's': LILAC, 'e': LILAC, 'w': LILAC}, ('tweed', '#4a5560'), ops, 'upper', neglect=.25, ceil=('plaster', '#cfc8c0'),
                 cornice=False, skirt='#e0d8c8', curtain='#5a3a6a', light=1.8, rng=9, fit=dict(frame='#e8e4da', cols=2, rows=2), seed=71)
    s.meta['sun'] = [28, 250]
    r = s.rng
    # kitchen behind a mauve wall
    kz = -2.0
    partition(s, (-3, kz), (3, kz), H, MAUVE, [(1.3, 1.1, 2.15)], skirt='#e0d8c8', mat2=('plaster', '#c8b070'))
    s.m('lino2'); ground(s, -3, -3.8, 3, kz - .06, .006, sub=.6)
    with wallat(s, 'n', -1.4):
        units(s, 3.0, '#e8e4d8', ('formica', '#6a6a60'), sink=1, cooker=2)
        with s.at(.9, .91, .3): kettle(s)
        mug(s, -.9, .91, .3, '#c03020'); tin(s, -1.1, .91, .2)
    with s.at(.5, 0, -3.45): fridge(s)
    with wallat(s, 'n', 1.9): art(s, 'calendar', 0, 1.6, .5)
    s.light(-1.5, 2.4, -3.0, '#fff0d0', 1.0, 5); panel_light(s, -1.5, -3.0, H, .6, .6, 0)
    A(s, 'kitchen', -1.7, -2.6, ry=S_)

    # the bench in front of the poster
    with s.at(1.6, 0, -.9): bench(s)
    s.prop('n_barbell', 1.6, 1.04, -1.34, 0, tag='bar', solid=False)
    A(s, 'weights', 1.6, -.85, ry=S_, y=0); A(s, 'benchseat', 1.6, -.6, ry=W_)
    with s.at(1.6, 0, kz + .06):
        art(s, 'rocker', 0, 1.75, 1.25, tape=False)
        framed(s, 'gig', -1.9, 1.7, .6, fc='#2a2a2a')
    A(s, 'poster', 1.6, -1.9, ry=S_)
    s.prop('dumbbell', 2.6, 0, -.3, .4); s.prop('dumbbell', 2.7, 0, -.05, .9)
    cloth_over(s, .8, -.6, 1.2, -.2, .04, '#e0e0d8', seed=5, amp=.03, n=(8, 8), drop=.04)
    fizzy(s, 2.6, 0, -1.7, '#a8c8d8', .3, .045, '#2a6ac0', '#2a6ac0')
    # coats on hooks
    with s.at(-2.6, 0, kz + .06):
        s.m('wood', '#6a4a30'); s.box(-.3, 1.75, 0, .3, 1.85, .03)
        for i, c in enumerate(('#1a1a22', '#d8d4c8', '#2a2a3a')):
            s.m('leather' if i != 1 else 'cloth', c); heapof(s, -.2 + i * .2, 1.35, .1 + i * .03, .3, .9, .14, seed=i + 2, sq=.6)

    # the row of tapes along the west wall, with a gap for the one that matters
    with wallat(s, 'w', 1.2, .03): row(s, -2.3, 2.3, (-.05, .05))
    A(s, 'videos', -2.2, 1.2, ry=W_); A(s, 'videos2', -2.2, -.6, ry=W_); A(s, 'videos3', -2.2, 2.9, ry=W_)
    s.prop('n_tapes', -1.9, 0, 1.0, 1.5, tag='mess', solid=False); s.prop('n_tapes', -1.6, 0, 2.6, .3, tag='mess', solid=False); s.prop('n_tapes', -.3, 0, 2.3, 2, .8, tag='mess', solid=False)
    with wallat(s, 'w', 2.6): art(s, 'boxing', 0, 1.6, .9, tilt=.02)
    with wallat(s, 'w', -1.1): art(s, 'football', 0, 1.6, .9, tilt=-.02)

    # bed against the east wall
    with s.at(1.95, 0, 1.2, ry=W_): bed(s, 1.4, 2.0, '#4a5a70', 'cloth', ('wood', '#b08850'))
    A(s, 'bed', 1.9, 1.2, ry=W_); A(s, 'bedside', 1.8, 1.85, ry=S_); A(s, 'bedfoot', 1.05, 1.2, ry=W_); A(s, 'underbed', 1.6, .2, ry=S_)
    with s.at(2.75, 0, .22, ry=W_):
        drawers(s, .45, .55, .4, 2, ('wood', '#b08850'))
        with s.at(0, .58, 0): tablelamp(s, '#c8a060', '#3a5a8a')
    s.light(2.5, 1.1, .2, '#ffb870', .6, 4)

    # television and video facing the bed
    tx, tz, ta = -1.0, 3.35, face_to(-.6, 3.3, 1.6, 1.2)
    with s.at(tx, 0, tz, ry=ta):
        s.m('wood', '#2a2420'); s.cbox(0, .5, 0, .8, .03, .5); s.cbox(0, .25, 0, .8, .03, .5); s.cbox(0, .05, 0, .8, .03, .5)
        for sx in (-.38, .38): s.cbox(sx, 0, 0, .03, .5, .5)
        with s.at(0, .53, .05): tv(s, .66, None, ('plastic', '#2a2a2c'))
        with s.at(0, .28, .05): vcr(s)
        for i in range(12): vhs(s, -.3 + i * .035, .08, 0, 0, r.choice(['#1a1a1a', '#7a1a1a', '#1a3a6a']), up=True)
        s.solid(-.4, -.25, .4, .25, 1)
    A(s, 'tv', tx + math.sin(ta) * .05, tz + math.cos(ta) * .05, ry=ta, y=.53); A(s, 'vcr', tx + math.sin(ta) * .9, tz + math.cos(ta) * .9, ry=ta + PI)

    # armchair and hi-fi
    with s.at(-.4, 0, -1.35, ry=.2): armchair(s, '#8a6a50', 'tweed')
    A(s, 'chair', -.39, -1.3, ry=.2)
    with s.at(2.75, 0, 2.6, ry=W_):
        cabinet(s, .9, .6, .42, ('wood', '#3a2a20'))
        with s.at(0, .625, 0): hifi(s)
    with s.at(2.8, 0, 3.4, ry=W_): speaker(s, .8)
    with wallat(s, 'e', 1.2): framed(s, 'team', 0, 1.75, 1.0, fc='#2a2a2a')
    with wallat(s, 's', -2.0): art(s, 'action', 0, 1.6, .9)
    with wallat(s, 's', 2.2):
        s.m('wood', '#b08850'); s.box(-.5, 1.5, 0, .5, 1.53, .2)
        for i in range(4):
            s.m('gold', '#c8a040'); s.lathe([(.04, 0), (.04, .03), (.012, .05), (.012, .12), (.06, .2), (.06, .26), (0, .24)], 10, -.35 + i * .23, 1.53, .1)
    s.prop('football', -2.3, 0, -1.5)
    s.prop('sportsbag', 2.1, 0, 3.5, .3, solid=False); A(s, 'bag', 1.9, 2.9, 2.1, 3.5)
    rug(s, -.3, 1.2, 1.8, 1.4, .1, 'fleece', '#6a5a50')
    shade(s, 0, 2.35, .8, H, '#c8a080', 1.0, 8, '#ffd0a0', 'ball', .2)
    s.light(0, 2.2, .5, '#d8d0e8', .7, 8, 'fill', ch=0)
    s.effect('shaft', -2.9, 1.9, .6, d=[1, -.45, .1], len=4, w=1.2, i=.06, c='#f0e8e0'); s.effect('motes', -1.5, 0, .6, r=1.5)
    A(s, 'start', .9, 2.9, ry=N); A(s, 'door', .9, 3.4, ry=S_); A(s, 'mid', -.8, 1.3, ry=E); A(s, 'mid2', .3, 1.3, ry=W_)
    for i in range(6):
        a = i / 6 * 2 * PI; A(s, f's{i}', -.5 + math.sin(a) * .9, 1.2 + math.cos(a) * .9, -.5, 1.2)
    grime(s, .2, seed=2)
    return planned(s)
