"""A tenement close: worn stone steps down from Swanney's landing to the street door."""
from _south import *


def flight(s, x0, x1, z0, n, rise, run, y0, mat=('stone', '#6e6a62')):
    """Steps climbing toward -Z from z0."""
    r = random.Random(n)
    with fine(s, 0):
        for i in range(n):
            M(s, mat); s.tint = s.tint * r.uniform(.85, 1.1); z = z0 - i * run; y = y0 + (i + 1) * rise
            s.box(x0, y - rise - .12, z - run, x1, y, z + .02, skip='d')
        M(s, ('plaster', '#6a6458')); s.face([(x0, y0 - .1, z0), (x1, y0 - .1, z0), (x1, y0 + n * rise - .3, z0 - n * run), (x0, y0 + n * rise - .3, z0 - n * run)], (0, -1, -.5))
    s.floor(x0, z0, x1, z0 - n * run, y0, y0 + n * rise)


def banister(s, x, z0, y0, z1, y1):
    with fine(s, 0):
        L = math.hypot(z1 - z0, y1 - y0); n = int(L / .16)
        s.m('metal', '#1a1a1a')
        for i in range(n + 1):
            t = i / n; z, y = z0 + (z1 - z0) * t, y0 + (y1 - y0) * t; s.box(x - .012, y - .1, z - .012, x + .012, y + .92, z + .012, skip='dt')
        s.m('wood', '#4a2a18'); s.beam((x, y0 + .95, z0), (x, y1 + .95, z1), .07, .06)


def build():
    x0, x1, z0, z1, H = -2.0, 2.0, -6.5, 7.0, 9.5
    s = interior('stair', (x0, z0, x1, z1), H, 'street', 1.0, 91, sub=.8)
    rm = Rm(s, x0, z0, x1, z1, H)
    top = 3.6; n = 20; run = .32; zs = 3.4; zt = zs - n * run
    rm.win('n', 0, 1.4, 2.6, top + 1.0); rm.gap('s', 0, 1.6, 2.7, walk=False)
    rm.shell(('peeling', '#8a8270'), ('flag', (.6, .6, .6)), ('plaster', '#8a8070'), 1.6, 12, dict(cols=2, rows=4, frame='#5a4a38'), skirt=None)
    # tiled dado, ochre and brown
    for k, L in (('w', z1 - z0), ('e', z1 - z0)):
        with rm.on(k, (z0 + z1) / 2), fine(s, 0):
            s.m('walltile', '#6e5a40'); Q(s, -L / 2, 0, L / 2, 1.3, .01); s.m('gloss', '#3a2414'); Q(s, -L / 2, 1.3, L / 2, 1.42, .012)
    # the main flight on the west, the next flight rising on the east
    flight(s, x0, .3, zs, n, top / n, run, 0)
    with fine(s, 0):
        s.m('stone', '#5e5a54'); s.face([(.3, 0, zs), (.3, 0, zt), (.3, top, zt), (.3, .05, zs)], (1, 0, 0))
        s.m('stone', '#6e6a62'); s.box(x0, top - .3, z0, x1, top, zt)
        s.m('peeling', '#8a7e64'); s.face([(.3, 0, zt), (x1, 0, zt), (x1, top, zt), (.3, top, zt)], (0, 0, 1))
    s.floor(x0, z0, x1, zt, top)
    banister(s, .27, zs, .1, zt, top)
    # dado following the stairs
    with fine(s, 0):
        s.m('walltile', '#6e5a40'); s.face([(x0 + .015, 0, zs), (x0 + .015, top, zt), (x0 + .015, top + 1.3, zt), (x0 + .015, 1.3, zs)], (1, 0, 0))
        Q2 = lambda a, b, c, d, m_, col: (s.m(m_, col), s.face([(x0 + .015, c, b), (x0 + .015, c, a), (x0 + .015, d, a), (x0 + .015, d, b)], (1, 0, 0)))
        Q2(z0, zt, top, top + 1.3, 'walltile', '#6e5a40')
        s.m('gloss', '#3a2414'); s.beam((x0 + .02, 1.36, zs), (x0 + .02, top + 1.36, zt), .02, .12); s.beam((x0 + .02, top + 1.36, zt), (x0 + .02, top + 1.36, z0), .02, .12)
    # upper flight climbing south
    with s.at(1.2, top, zt, ry=PI): flight(s, -.8, .8, 0, 18, .2, .3, 0)
    s.floors.pop()
    banister(s, .45, zt, top + .1, zt + 5.4, top + 3.6)
    s.solid(.3, zt, x1, zs - .2, 6)
    with s.at(1.15, 0, zt): fake_door(s, 0, .8, 1.9, '#4a3a2a', 'wood', '#3a2a20', panels=False); decal(s, 'tag', 0, 1.3, .7, None, .9, .05)
    s.m('metal', '#1a1a1a'); s.cyl(.3, 0, zs, .06, 1.15, 10); s.ball(.3, 1.2, zs, .08, 10)
    # doors
    with rm.on('w', -4.8, y=top):
        fake_door(s, 0, .95, 2.2, '#1e6a3a', 'paint', '#6a5a40'); text(s, '3F2', 0, 1.75, .06, .08, .3, 'gold', '#c8a850', bold=.03)
        s.m('gold', '#b09050'); B(s, 0, 1.0, .06, .25, .06, .01); s.m('matte', '#5a4a30'); F(s, -.4, .1, .4, .6, .01)
    with rm.on('e', -4.8, y=top): fake_door(s, 0, .95, 2.2, '#5a1e18', 'paint', '#6a5a40'); s.m('matte', '#4a3a30'); F(s, -.4, .1, .4, .6, .01)
    with rm.on('w', 5.4): fake_door(s, 0, .95, 2.2, '#2a3a5a', 'paint', '#6a5a40')
    with rm.on('e', 5.2): fake_door(s, 0, .95, 2.2, '#3a3a3a', 'paint', '#6a5a40')
    # street door standing open
    with rm.on('s', 0):
        with s.at(-.8, 0, -.1): leaf_door(s, .8, 2.65, '#2a1e18', 'wood', ang=1.5)
        with s.at(.8, 0, -.1, ry=PI): leaf_door(s, .8, 2.65, '#2a1e18', 'wood', ang=-1.5)
        s.m('stone', '#5a5650'); F(s, -1, -1.5, 1, 0, 0)
        fill_light(s, 0, 1.6, .8, 1.6, 10)
    with rm.on('e', 6.5):
        for i in range(6): s.m('metal', '#6a6a60'); B(s, 0, .9 + i * .22, .08, .5, .2, .16)
    # scrawl up the stair
    r = random.Random(5)
    for i in range(9):
        t = i / 8; z = zs + (zt - zs) * t; y = top * t + 1.9 + r.uniform(-.2, .5)
        with rm.on('w', z): decal(s, r.choice(('tag', 'tag2', 'scrawl', 'graffiti', 'damp', 'peel')), 0, y, r.uniform(.8, 1.6), None, .85, .02)
    for i in range(6):
        with rm.on('e', r.uniform(-2, 6)): decal(s, r.choice(('graffiti2', 'tag', 'scrawl', 'stain')), 0, r.uniform(1.8, 6), 1.4, None, .8, .02)
    with rm.on('n', -1.4, y=top): decal(s, 'graffiti', 0, 1.6, 1.1, None, .8)
    cstain(s, 'damp', 0, H, -4, 3); cstain(s, 'crack', 0, H, 2, 3)
    litter(s, -1.8, 3.8, 1.8, 6.5, 10, 3, ('paper', 'can')); litter(s, -1.8, -6.3, 1.8, -3.3, 6, 4, ('can', 'ball'), y=top)
    binbag(s, 1.6, 0, 3.8, .3, seed=2)
    bulb(s, 0, top + 2.6, -4.8, H, 1.3, 9, '#ffc080'); bulb(s, -.5, 2.9, 5.2, H, 1.1, 8, '#ffc080')
    fill_light(s, -.8, 3.5, 0, .8, 8, 1)
    s.effect('shaft', 0, top + 2.6, z0 + .1, d=[0, -.5, 1], len=7, w=1.0, i=.08, sun=1); s.effect('motes', 0, top, -4.5, r=2)
    age(s, .9, 4)

    anc(s, 'top', -.85, -4.6, S_, top); anc(s, 'brink', -.85, zt - .3, S_, top); anc(s, 'half', -.85, (zs + zt) / 2, S_, top / 2); anc(s, 'foot', -.85, zs + .6, S_)
    anc(s, 'bottom', 0, 6.2, S_); anc(s, 'start', 0, 6.0, N); anc(s, 'door', 0, 6.4, S_); anc(s, 'mid', -.6, 5, E); anc(s, 'mid2', .6, 5, W_)
    ringa(s, 's', 6, 0, 5.3, .8)
    return done(s)
