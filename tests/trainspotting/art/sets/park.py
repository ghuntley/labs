"""Princes Street Gardens on a hot afternoon: open lawns below the castle rock and a rhododendron thicket to hide in."""
from _north import *


def fountain(s):
    """A gilded cast-iron fountain in a stone basin."""
    s.m('stone', '#a89c88'); s.lathe([(5.2, -.3), (5.2, .6), (5.4, .7), (4.8, .7), (4.8, .3)], 28)
    s.m('gloss', '#2a4a50'); s.lathe([(4.8, .45), (0, .45)], 28)
    g = ('paint', '#3a6a8a')
    s.m(*g); s.lathe([(.9, .4), (.7, 1.5), (.5, 2.2)], 12); s.lathe([(.4, 2.2), (2.6, 2.8), (2.7, 3.1), (0, 3.0)], 20)
    s.m('gold', '#c8a040'); s.lathe([(2.65, 2.95), (2.75, 3.05), (2.7, 3.15)], 20)
    s.m(*g); s.lathe([(.5, 3.0), (.35, 4.2)], 10); s.lathe([(.3, 4.2), (1.6, 4.6), (1.7, 4.8), (0, 4.75)], 16); s.lathe([(.3, 4.7), (.2, 5.6)], 8); s.lathe([(.2, 5.6), (.9, 5.9), (.95, 6.05), (0, 6.0)], 12)
    s.m('gold', '#c8a040'); s.lathe([(.2, 6), (.25, 6.6), (.15, 7.2), (0, 7.5)], 8)
    for i in range(4):
        a = i * PI / 2 + .78; s.m('paint', '#c8b890'); s.lathe([(.3, .4), (.25, 1.3), (.12, 1.6), (.15, 1.8), (0, 1.95)], 8, math.cos(a) * 1.6, 0, math.sin(a) * 1.6)
    s.post(0, 0, 5.3, 1.0); s.effect('steam', 0, 6, 0, s=3)


def bandstand(s):
    s.m('stone', '#9a9080'); s.cyl(0, -.5, 0, 5, 1.7, 8)
    s.m('paint', '#e8e4d8')
    for i in range(8):
        a = i * PI / 4; s.cyl(math.cos(a) * 4.5, 1.2, math.sin(a) * 4.5, .1, 3.2, 6)
        b = a + PI / 4
        if i: s.beam((math.cos(a) * 4.5, 2.1, math.sin(a) * 4.5), (math.cos(b) * 4.5, 2.1, math.sin(b) * 4.5), .08)
    s.m('paint', '#2e5a44'); s.lathe([(5.6, 4.3), (5.6, 4.5), (2.5, 6), (.6, 7.5), (0, 8.5)], 8, smooth=False)
    s.post(0, 0, 5, 1.2)


def bed_(s, x, z, rx, rz, n=40):
    d = np.hypot((s.X - x) / rx, (s.Z - z) / rz); s.paint('soil', 1 - sstep(.8, 1.1, d))
    c = s.rng.choice([[.9, .75, .15], [.85, .15, .15], [.9, .9, .85], [.6, .35, .85], [.95, .45, .1]])
    for i in range(n):
        a, q = s.rng.uniform(0, 6.3), math.sqrt(s.rng.random()) * .9
        s.tree('flowers', x + math.cos(a) * rx * q, z + math.sin(a) * rz * q, s.rng.uniform(1.1, 1.7), col=c if q > .45 else [.95, .95, .9])


def build():
    s = land('park', 320, (-60, -60, 60, 60), ('grass', 'path', 'leaves', 'soil'), 1876, 129, 'summer', grass=1, grassH=.55, hills=30)
    r = s.rng

    def shape(x, z):
        h = (fbm(x, z, .02, 3, 7) - .5) * 2.0
        h = h * sstep(10, 40, np.hypot(x, (z - 15) * .8)) * .8
        h = h + 1.3 * sstep(22, 40, z) * (1 - sstep(50, 80, z)) * (1 - sstep(15, 45, abs(x)))   # the rise the hide sits on
        h = h + 16 * sstep(-30, -110, z) ** 1.3 + 10 * sstep(70, 130, z) + 8 * sstep(80, 150, abs(x))
        return h
    s.shape(shape)

    # paths
    s.track([(-160, 6), (-60, 0), (0, 0), (60, 0), (160, -8)], 3.2, 'path', name='path')
    s.paths['path'] = [[-55, 0], [-25, 0], [0, 0], [25, 0], [55, 0]]
    s.track([(40, 0), (34, 25), (22, 48), (8, 54), (-20, 62), (-60, 70)], 2.2, 'path')
    s.track([(-30, 0), (-34, -20), (-20, -40), (10, -48), (40, -60)], 2.2, 'path')
    s.paths['walk'] = [[22, 48], [10, 53], [5, 49], [0, 46]]

    # the hide: a horseshoe of dark shrubs open to the north
    s.paint('leaves', (1 - sstep(3, 8, np.hypot(s.X, s.Z - 48))) * .45)
    for i in range(26):
        a = r.uniform(.9, 2 * PI - .9); d = r.uniform(4.5, 9)   # a=0 points north
        x, z = math.sin(a) * d, 42 - math.cos(a) * d
        if z > 45 and 2 < x < 12 and z < 56: continue
        if abs(x) < 3.5 and z > 40: continue
        s.tree(r.choice(['bush', 'bush', 'hedge', 'bramble']), x, z, r.uniform(1.1, 1.9))
    for x, z, k in ((-2.9, 39.4, 1.0), (3.0, 39.6, 1.1), (-3.8, 41.5, 1.6), (3.9, 41.8, 1.6), (-4.2, 44, 2.0), (4.6, 44.5, 1.8), (-3.6, 47.5, 2.2), (-1.5, 50, 2.4), (1.5, 51, 2.2), (-5.5, 38, 1.5), (6, 38.5, 1.4), (-3.4, 43, 1.3), (3.6, 43, 1.2)):
        s.tree('bush', x, z, k)
    for x, z in ((-2.2, 38.6), (2.3, 38.8), (-2.6, 40.5), (2.7, 40.6)): s.tree('fern', x, z, .8)
    # a screen of leaves behind anyone lying in the hide
    for x, z, k in ((-1.6, 42.6, 1.5), (0.2, 42.9, 1.7), (1.9, 42.6, 1.5), (-2.8, 42.2, 1.3), (2.9, 42.3, 1.3)): s.tree('bush', x, z, k, ry=x * 2)
    for i in range(9): s.tree('bush', -2.4 + i * .6, 41.9 + (i % 2) * .3, .9 + (i % 3) * .15, ry=i * 1.7)
    for x in (-1.9, 2.0): s.tree('bush', x, 40.9, .8, ry=x)
    s.paint('leaves', (1 - sstep(1.5, 4, np.hypot(s.X, s.Z - 41))) * .6)
    for x, z, k in ((-7, 46, 'beech'), (8, 44, 'oak'), (-2, 55, 'sycamore'), (-11, 40, 'chestnut'), (12, 41, 'yew')): s.tree(k, x, z, 1.0)
    for x, z in ((-6, 42), (6.5, 43), (-4, 51)): s.tree('roses', x, z, 1.6, col=[.75, .3, .6])

    # benches: the planned one faces north; others across the path face the hide
    s.put('parkbench', 15, 2, PI)
    for i, x in enumerate((-22, -6, 8, 28)):
        s.put('parkbench', x, -2.8, 0); A(s, f'bench{i}', x, -2.8, ry=0)
    for x in (-40, -14, 20, 44):
        y = s.h(x, -2.6); s.prop('lamp', x, y, -2.6, 0, solid=False); s.post(x, -2.6, .15); s.light(x, y + 3.4, -2.6, '#ffb070', 1.4, 12)
    s.put('bin', 10, -2.8); s.put('bin', -24, -2.8)

    # a low wall with room for cans, a picnic, deckchairs
    y = s.h(-8, 20)
    with s.at(-8, y, 20):
        s.m('sandstone'); s.box(-2.5, -.4, -.25, 2.5, .7, .25, skip='d'); s.m('stone', '#9a9080'); s.box(-2.6, .7, -.3, 2.6, .8, .3); s.solid(-2.5, -.25, 2.5, .25, .8)
    for i in range(4): A(s, f'can{i}', -9.8 + i * 1.2, 20, y=y + .8)
    A(s, 'stump', 9, 18, y=s.h(9, 18) + .55); s.put('stump', 9, 18, 0, 1, solid=False)
    with s.on(-14, 14, .4):
        for i in range(6):
            for j in range(5): s.m('cloth', '#8a1c1c' if (i + j) % 2 else '#1e3a2e' if i % 2 else '#a8a060'); ground(s, -1.2 + i * .4, -1 + j * .4, -.8 + i * .4, -.6 + j * .4, .05)
        s.prop('basket', .8, .05, -.5, .3, solid=False)
    A(s, 'picnic', -14, 14, ry=.4)
    for i, (x, z) in enumerate(((20, 14), (22, 15), (-26, 12))): s.put('deckchair', x, z, r.uniform(-.6, .6))
    A(s, 'gent', 20, 14, ry=0)

    bed_(s, 24, 6, 5, 1.8); bed_(s, -24, 6, 5, 1.8); bed_(s, 0, -9, 6, 2.2, 50); bed_(s, 30, -10, 4, 3); bed_(s, -44, 8, 4, 3)
    A(s, 'beds', 24, 6)
    with s.on(-40, -22): fountain(s)
    with s.on(42, -26): bandstand(s)
    A(s, 'fountain', -40, -15, ry=N); A(s, 'bandstand', 42, -19, ry=N)

    # trees framing the lawn, thick behind the path
    clear = lambda x, z: not (abs(x) < 30 and -6 < z < 40) and abs(z) > 5 and math.hypot(x, z - 45) > 12 and math.hypot(x + 40, z + 22) > 9 and math.hypot(x - 42, z + 26) > 9 and s.layer_at(x, z, 'path') < .1 and s.layer_at(x, z, 'soil') < .1
    for x, z in ((-15, -7), (0, -14), (18, -7), (-30, -8), (36, -8)): s.tree(r.choice(['sycamore', 'chestnut', 'ash']), x, z, .8)
    woods(s, ['oak', 'beech', 'sycamore', 'chestnut', 'ash'], 150, (-150, -100, 150, 150), clear, 9)
    woods(s, ['oak', 'beech', 'sycamore', 'yew'], 40, (-60, -70, 60, -16), clear, 8, (1, 1.4))
    undergrowth(s, 120, (-70, -40, 70, 70), ('bush', 'bush', 'fern', 'bramble'), clear)
    s.paint('leaves', sstep(-20, -45, s.Z) * .5 + sstep(40, 60, abs(s.X)) * .4)
    horizon(s, 140, 120)

    # the castle above, the Old Town to the east, the monument to the west
    with s.at(-10, 10, -175): crag(s, 85, 50, 52, 4, y0=-15); castle(s, 1.25, 50)
    A(s, 'castle', -10, -175, y=78)
    for i in range(14): farblock(s, 80 + i * 12, -130 + r.uniform(-8, 8), 14, 12, r.uniform(14, 26), r.choice(['#6e665c', '#7a7064', '#5e5850']), 22 - i, .2, 0, 'sootstone', '#4a4c52')
    with s.at(120, 24, -135): tower(s, 8, 30, ('sootstone', None), 30, 2, False)
    with s.at(-150, 10, 40): monument(s, .9)
    for i in range(10): farblock(s, -120 + i * 26, 150, 24, 12, r.uniform(16, 24), '#8a8070', 10, .2, 0, 'sandstone')
    with s.on(10, 57, PI):
        s.m('wood', '#4a3424'); s.cbox(-.8, 0, 0, .1, 1.8, .1); s.cbox(.8, 0, 0, .1, 1.8, .1)
        sign(s, 'PRINCES STREET GARDENS', 0, 1.6, .07, 0, 2.2, .45, '#1e3a2e', '#e8d8a8')
    A(s, 'skin', 6, 12, ry=-.3); A(s, 'gate', 22, 48, ry=-1.9); A(s, 'jog1', -40, 0, ry=E); A(s, 'jog2', 40, 0, ry=W_)
    s.meta['neglect'] = .2
    return planned(s)
