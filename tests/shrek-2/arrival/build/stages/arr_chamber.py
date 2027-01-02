"""The highest room of the tallest tower."""
from more import *

AO = dict(rays=14, dist=2.5, strength=0.7)
ST, TR, GR = '#7c7a80', '#94908e', '#3e6a34'


def build(k):
    R = Room(k, -7, -8, 7, 8, 7)
    k.shade = grime(0, 2, 0.3)
    k.m('flag', '#7a7478'); R.floor(1)
    holes = {'n': [opening(x, 2.2, 1.6, 4, 'gothic') for x in (-2.6, 2.6)],
             'e': [opening(x, 2, 1.6, 4, 'gothic') for x in (-5, 0, 5)], 'w': [opening(x, 2, 1.6, 4, 'gothic') for x in (-5, 0, 5)],
             's': [opening(0, 0, 2.4, 3.8, 'gothic')]}
    k.m('castle', ST); R.walls(holes, 0.8, h=10.5)
    for sd in 'new':
        with R.side(sd):
            for x in ((-2.6, 2.6) if sd == 'n' else (-5, 0, 5)):
                window(k, x, 2.2 if sd == 'n' else 2, 1.6, 4, 'gothic', (TR, 'castle'), ('#6a88b8', 'glow'), 0.6, (2, 4), True, 0.2, glow=True)
    with R.side('s'):
        o = opening(0, 0, 2.4, 3.8, 'gothic')
        k.m('castle', TR); k.frame(o, 0.35, 0, 0.25, b=0.04, closed=False)
        with k.at(0, 0, -0.5): door_leaf(k, 2.4, 3.8, 'gothic', 'plank', '#4a3428', metal='#3a3634', t=0.15)
    k.m('castle', TR)
    for x in (-7, 7):
        for z in (-8, -2.67, 2.67, 8): column(k, x, z, 7, 0.4, 0, 10, 'gothic')
    room_trim(k, -7, -8, 7, 8, 0, 0.4, 0.15, 'base', [('s', -1.5, 1.5)])
    vault(k, 14, 16, 7, 3.2, 3, '#6e6c74', TR)
    # dais
    k.m('castle', '#8a8486')
    k.box(0, 0, -4.8, 7.2, 0.25, 6.4, b=0.04); k.box(0, 0.25, -5.1, 6, 0.25, 5.8, b=0.04)
    k.shade = None
    rug(k, 0, 2.5, 3.2, 7, c='#c8a0a0')
    # bed with a green canopy
    with k.at(0, 0.5, -5.2):
        bed(k, 2.8, 3.2, 0.7, '#5a3a24', '#c8b8c8', '#e8e8f0', 3.6, GR, True)
        k.m('cloth', '#2e5028'); k.drape(-1.4, 1.4, 0.5, 3.6, -1.62, 8, 0.05, rows=3)
        k.m('cloth', GR); hip_roof(k, 3.0, 3.4, 0.9, 0.1, 0, 3.75, 0)
        k.m('gold', '#c8a040'); k.ball(0, 4.7, 0, 0.12)
        k.m('cloth', '#8a2a30')
        for s in (-1, 1): k.box(s * 1.47, 0.05, 1.67, 0.1, 3.6, 0.1, b=0)
        k.m('fabric', '#9ab0c8')
        with k.at(0.7, 0.85, -1.0, rz=PI / 2): k.cyl(0, -0.4, 0, 0.16, 0.8, n=12, b=0.05)
        # the wolf's clutter
        k.m('paper', '#e8dcc0'); k.box(-0.9, 0.74, 0.3, 0.3, 0.02, 0.4, b=0, yaw=0.4); k.m('paper', '#d8a0a0'); k.box(-0.8, 0.76, 0.35, 0.28, 0.02, 0.38, b=0, yaw=0.9)
    with k.at(2.3, 0.5, -6.3):
        cabinet(k, 0.7, 0.8, 0.5, '#5a3a24', 1, 1); candle(k, 0, 0.8, 0, 0.2, 0.04); mug(k, 0.2, 0.8, 0.1, foam=False)
    with k.at(-2.3, 0.5, -6.2, 0.5): chest(k, 1.0, 0.6, 0.55)
    # torches
    for x in (-5, 5): torch(k, x, 2.65, -8)
    with R.side('e'):
        for u in (-2.6, 2.6): torch(k, u, 2.6, 0.5)
    with R.side('w'):
        for u in (-2.6, 2.6): torch(k, u, 2.6, 0.5)
    with R.side('s'):
        for u in (-3, 3): torch(k, u, 2.6, 0); banner(k, u * 1.6, 6, 0.2, 1.6, 4, '#6a1a1a', '#a88840')
    with R.side('w', 0.5):
        with k.at(-1.3): cabinet(k, 1.6, 1.0, 0.6, '#5a3a24', 2, 1)
        with k.at(1.3): wardrobe(k, 1.6, 2.6, 0.7, '#5a3a24')
    with R.side('e', 0.8):
        with k.at(1.2): table(k, 1.4, 0.8, 0.85, '#5a3a24'); candelabra(k, 0.3, 0.85, 0); vase(k, -0.3, 0.85, 0, 1, '#8a7a6a')
        with k.at(-6.5, 0, 0.4, 0.6): armchair(k, '#5a3a4a')
    for x, z, a in ((-6.9, -7.9, -PI / 2), (6.9, 7.9, PI / 2)):
        with k.at(x, 6.8, z, PI / 4 if x < 0 else -3 * PI / 4): cobweb(k, 0, 0, 0.3, 1.8, -PI / 2 - 0.8, 1.6)
    chandelier(k, 0, 6, 2.67, 1.3, 4, 10, '#3a3634', 'metal', 1)
