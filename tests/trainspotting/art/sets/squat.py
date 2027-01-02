"""Renton's bare room: cold blue-grey walls, a yellow table and whatever he brings in for the week."""
from _north import *


def build():
    Wd, Dp, H = 5.2, 5.6, 3.2
    ops = {'n': [W(-.9, 1.3, 2.1, .7), W(1.2, 1.3, 2.1, .7)], 's': [D_(1.2, 1.0, 2.25, '#5a6a70', d=dict(frame='#7a8488'))]}
    s = interior('squat', Wd, Dp, H, {'n': ('plaster', '#7a8c96'), 's': ('plaster', '#7a8c96'), 'e': ('wallpaper4', (.55, .65, .72)), 'w': ('plaster', '#72848e')}, ('carpet', '#5e5448'), ops, 'street', neglect=.8, ceil=('plaster', '#8a8c88'), cornice=False,
                 skirt='#4a5a60', light=1.5, rng=8, fit=dict(frame='#a8aca4', cols=2, rows=4), seed=41, reveal=('plaster', '#7a8488'))
    cornice(s, '#8a8c88'); s.meta['viewY'] = -8; s.meta['sun'] = [26, 195]
    r = s.rng
    with wallat(s, 'n', -.9):
        drape(s, -.75, -.2, 1.2, 2.85, '#5a6a5a', z=.06, sag=.2)
        with s.at(0, 0, .1): radiator(s, 1.0, .55, '#a8a89a')
    with wallat(s, 'n', 1.2):
        s.m('plywood', (.8, .75, .7)); s.box(-.62, .72, -.1, .62, 1.72, -.08, bev=-1)  # one pane boarded
        stain(s, 'crack', .3, 2.3, .5, .5, .5, -.14)
    s.effect('shaft', -.9, 2.0, -2.7, d=[.3, -.5, 1], len=4, w=1.0, i=.07, c='#c8d8e8'); s.effect('motes', -.4, 0, -1.2, r=1.8)
    peel(s, -2, 2, H, 7, '#8a8c88', 7, -2.2, 2.2)
    shade(s, .2, 2.45, .2, H, '#c8a070', .7, 7, '#ffc890', 'bulb')
    s.light(0, 2.2, 1.0, '#c8d8e8', .5, 7, 'fill', ch=0)

    # chimney breast on the west wall, grate boarded
    with wallat(s, 'w', .6):
        s.m('plaster', '#72848e'); s.box(-.9, 0, 0, .9, H, .3, skip='bdt'); s.solid(-.9, 0, .9, .3, 3)
        with s.at(0, 0, .3):
            fireplace(s, 'iron', False, '#2a2c2e', 1.3)
            s.m('plywood', (.7, .65, .6)); s.box(-.4, .03, .05, .4, .95, .07)
            stain(s, 'soot', 0, 1.6, 1.0, .8, .5)
    with wallat(s, 'w', 2.1):
        wallpeel(s, 0, 1.7, .7, 1.0, '#8a9aa0', ('decay', '#7a746a'), 3); stain(s, 'torn', 0, 1.0, .5, .6, .8)

    # the yellow table, free-standing so the camera can sit across it
    tx, tz = .9, -1.2
    with s.at(tx, 0, tz): table(s, 1.5, .75, .76, ('formica', '#d8a818'), ('chrome', '#b0b0b0'), ('chrome', '#c0c0c0'))
    A(s, 'stash', tx, tz - .75, ry=S_)
    for i, (n, dx, dz, a) in enumerate((('soup', -.55, .14, 0), ('mush', .05, .17, .1), ('tub', -.22, .2, -.2), ('bottles', .45, .14, 0), ('mags', .5, -.2, .3), ('tape', -.2, -.2, .1))):
        s.prop('n_' + n, tx + dx, .76, tz + dz, a, tag=n, solid=False)

    # mattress in the north-west
    s.prop('n_mattress', -1.9, 0, -1.5, 0, tag='bed', solid=False); A(s, 'bed', -1.9, -1.5, ry=S_)
    for i, (x, z) in enumerate(((-1.05, -.6), (-.68, -.7), (-.31, -.6))): s.prop(f'n_bucket{i + 1}', x, 0, z, i * 2, tag=f'bucket{i + 1}', solid=False)
    A(s, 'buckets', -.6, .1, -.68, -.65)
    s.prop('n_tv', -.3, 0, -2.35, -1.2, tag='tv', solid=False); A(s, 'tv', -.3, -2.35, ry=-1.2)
    s.prop('n_empties', -1.0, 0, -1.9, .4, tag='mess', solid=False); s.prop('n_empties', .3, 0, .6, 2, tag='mess', solid=False)
    for i, (x, z) in enumerate(((1.9, 1.9), (1.5, 2.2), (2.1, 1.4))): s.prop('n_carrier', x, 0, z, i * 1.7, 1.2, tag='bags', solid=False)
    A(s, 'bags', 1.5, 1.6, 1.9, 1.9)

    # planks across the door
    for i, (y, a) in enumerate(((.6, .35), (1.25, -.4), (1.8, .25), (1.2, .9))):
        s.prop('n_plank', 1.2, y, Dp / 2 - .05 - i * .03, PI, tag=f'plank{i}', solid=False, rz=a)
    A(s, 'door', 1.2, 2.1, ry=S_); A(s, 'start', 1.0, 1.6, ry=PI)

    # a turquoise alcove on the east wall with a mirror
    with wallat(s, 'e', .9):
        s.m('plaster', '#2a8a90'); s.box(-.9, 0, 0, .9, H, .02, skip='bd', sub=.5)
        for k in range(4):
            s.m('paint', '#1e6a70'); s.box(-.9 + k * .45, 0, .02, -.88 + k * .45, H, .03, skip='b', bev=-1)
        mirror(s, 0, 1.6, .6, .8, ('wood', '#3a2a20'))
        s.m('wood', '#5a4030'); s.box(-.35, 1.05, .02, .35, 1.08, .18)
        s.m('plastic', '#e8e8e8'); s.cyl(-.2, 1.08, .1, .025, .16, 8); mug(s, .2, 1.08, .1, '#3a6a8a')
    s.light(1.8, 2.1, .9, '#80d0d8', .5, 4)
    A(s, 'mirror', 1.85, .9, ry=E)
    with wallat(s, 'e', -1.4):
        art(s, 'gig', 0, 1.7, .8, tilt=.04); stain(s, 'damp', .8, 2.5, 1.2, 1.2, .7); socket(s, -.6, .3, '#b8b0a0')
    with wallat(s, 's', -1.0):
        wallpeel(s, .3, 2.0, .8, 1.1, '#8a9aa0', ('decay', '#7a746a'), 8); stain(s, 'drip', -.6, 2.3, 1, 1.5, .7); switch(s, -1.5, 1.3, '#b8b0a0')
        stain(s, 'peel', -.2, 1.0, .8, .8, .8); stain(s, 'crack', 1.0, 2.2, .8, 1.0, .7)
    with s.at(-1.4, 0, 2.2, ry=2.4): chair(s, '#b08a50')
    carton(s, -2.2, 0, 2.4, .5, .4, .4, .2); carton(s, -2.2, .4, 2.4, .4, .3, .35, -.2)
    s.solid(-2.5, 2.1, -1.9, 2.7, .7)
    with wallat(s, 'n', .15): stain(s, 'damp', 0, 2.4, .8, 1.2, .8); stain(s, 'peel', 0, 1.3, .6, .8, .8)
    with wallat(s, 'w', -1.5): stain(s, 'stain', 0, 2.2, 1.4, 1.4, .8); stain(s, 'peel', .5, 1.2, .8, 1, .8); art(s, 'band', -.4, 1.5, .7, tilt=-.03)
    A(s, 'window', 1.2, -2.3, ry=N); A(s, 'mid', -.5, .9, ry=E); A(s, 'mid2', .6, .9, ry=W_)
    for i in range(6):
        a = i / 6 * 2 * PI; A(s, f's{i}', math.sin(a) * .9, .8 + math.cos(a) * .8, 0, .8)
    grime(s, .8, seed=5)
    return planned(s)
