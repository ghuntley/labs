"""The impossible sea beneath the worst toilet in Scotland. Seabed near y=0, the way out at y=30 above the origin."""
from _north import *

P1, P2 = (-12, -12), (13, -20)


def clam(s, x, z, ry=0):
    """An open shell on a plinth of rock."""
    y = s.h(x, z)
    boulder(s, x, y, z, 1.6, .9, 1.4, int(x) + 50, ('mossstone', '#5a6a70'))
    with s.at(x, y + .85, z, ry=ry):
        for up in (0, 1):
            with s.at(0, 0, -.6, rx=-1.0 if up else 0):
                a, t = np.meshgrid(np.linspace(-1.3, 1.3, 25), np.linspace(.05, 1, 7))
                rib = .05 * np.sin(a * 22) * t
                R = 1.2 * t; Y = (.35 * t ** 2 + rib) * (1 if not up else 1)
                s.m('ceramic', '#c8b8c8' if up else '#b8a8b8')
                s.sheet(np.stack([np.sin(a) * R, Y * (.6 if up else 1) - .1 * np.sin(t * PI), np.cos(a) * R], -1), (0, 1, 0), both=True)
    s.light(x, y + 2.2, z, '#ffe8c0', 1.5, 10)
    return y


def build():
    s = land('deep', 160, (-34, -40, 34, 30), ('sand', 'shingle', 'gravel', 'mud'), 53, 129, 'summer', grass=0, hills=40, gtint=[.7, .85, 1.0], bare=1)
    r = s.rng
    def shape(x, z):
        d = np.hypot(x, z + 5)
        h = (fbm(x, z, .05, 4, 3) - .5) * 7 + (fbm(x, z, .3, 2, 8) - .5) * .8
        h = h + sstep(30, 60, d) * 26
        for px, pz in (P1, P2): h = h * sstep(3, 10, np.hypot(x - px, z - pz))
        return h
    s.shape(shape)
    s.paint(1, sstep(.45, .6, fbm(s.X, s.Z, .08, 3, 11))); s.paint(2, sstep(.55, .7, fbm(s.X, s.Z, .12, 3, 12)) * .8); s.paint(3, sstep(30, 45, np.hypot(s.X, s.Z + 5)))
    rock = ('oldstone', '#5a6670')
    clear = lambda x, z, d=6: all(math.hypot(x - a, z - b) > d for a, b in (P1, P2))
    # a ring of cliffs and stacks
    for i in range(34):
        a = i / 34 * 2 * PI + r.uniform(-.05, .05); d = r.uniform(38, 48); x, z = math.sin(a) * d, math.cos(a) * d - 5
        h = r.uniform(8, 20); boulder(s, x, s.h(x, z) + h * .3, z, r.uniform(5, 9), h, r.uniform(5, 8), i, rock, 16, .4, '#4a6a6a', a)
    for i, (x, z, h) in enumerate(((0, -24, 13), (-24, -2, 10), (24, -4, 12), (2, -6, 5), (-6, 14, 7), (16, 12, 9), (-20, -28, 14), (26, -30, 11))):
        boulder(s, x, s.h(x, z) + h * .35, z, 2.5 + h * .15, h * .7, 2.2 + h * .12, 60 + i, rock, 16, .45, '#4a6a6a', i)
        boulder(s, x + 2.5, s.h(x + 2.5, z + 1), z + 1, 2.4, 1.8, 2, 80 + i, rock, 12, .4, '#4a6a6a')
    # an arch between the two pearls
    ax, az = 1, -17; y = s.h(ax, az)
    for k in range(9):
        t = k / 8 * PI; boulder(s, ax, y + math.sin(t) * 7, az + math.cos(t) * 6, 1.8, 1.7, 1.8, 100 + k, rock, 12, .4, '#4a6a6a')
    # rubble on the bed
    for i in range(150):
        x, z = r.uniform(-34, 34), r.uniform(-38, 28)
        if not clear(x, z, 3): continue
        q = r.uniform(.2, 1.1) * (1.8 if i % 9 == 0 else 1)
        boulder(s, x, s.h(x, z), z, q * 1.3, q * .7, q, 200 + i, ('oldstone', r.choice(['#5a6670', '#6a7078', '#4a5660'])), 8, .4, None, i)
    for i, (x, z) in enumerate((P1, P2)):
        y = clam(s, x, z, .6 if i == 0 else -.8); A(s, f'pearl{i + 1}', x, z, y=y + 1.6)

    # things that went down before him
    def put(n, x, z, ry=0, sc=1, dy=0, rx=0, rz=0): s.prop(n, x, s.h(x, z) + dy, z, ry, sc, solid=False, rx=rx, rz=rz)
    put('g_trolley', -5, -4, .8, 1.6, .1, .2, .5); A(s, 'trolley', -5, -4)
    put('bicycle', 7, -8, 2, 1.5, .3, 0, 1.3); put('cone', -2, 4, 1, 1.6); put('cone', -3, 5.5, 2, 1.6, .3, 1.4); put('tyre', 9, 2, 0, 1.8, .1, .3)
    put('g_tv', 18, -14, 2.5, 2, .2, -.3, .2); put('phonebox', -22, -16, .7, 1.2, -1.2, .15, .25); put('parkbench', 20, 4, 4, 1.5, 0, 0, .1)
    put('g_keg', -14, 6, 0, 1.6); put('g_keg', -15, 7, 1, 1.6, .4, 1.5); put('wheelchair', 5, -30, 3, 1.5); put('g_crates', -10, -24, .5, 1.6)
    with s.on(12, -28, 2.6, -.2):
        with s.at(sc=3, rx=-.2): wc(s, '#a8b0b0', '#3a3a3a', True, '#203040')
    # a drift of lost betting slips
    for i in range(160):
        x, z = (r.gauss(8, 5), r.gauss(-12, 5)) if i < 100 else (r.uniform(-25, 25), r.uniform(-30, 20))
        with s.at(x, s.h(x, z) + .06 + (r.uniform(0, 3) if i % 5 == 0 else 0), z, ry=r.uniform(0, 6), rx=r.uniform(-.3, .3) if i % 5 else .1):
            s.m('matte', r.choice(['#e8e8e0', '#e8e0a0', '#e8c8d0', '#c8d8e8'])); s.sheet([[(-.12, 0, -.2), (.12, 0, -.2)], [(-.12, .03, .2), (.12, .03, .2)]], (0, 1, 0), both=True)
    A(s, 'slips', 8, -12)
    # kelp holdfasts and fans of coral
    for i in range(40):
        x, z = r.uniform(-30, 30), r.uniform(-35, 25)
        if not clear(x, z, 4): continue
        with s.on(x, z, r.uniform(0, 6)):
            s.m('matte', r.choice(['#6a8aa0', '#8a7aa0', '#5a9a98']))
            for k in range(6):
                a = (k - 2.5) * .35; L = r.uniform(.6, 1.4)
                s.tube([(0, 0, 0), (math.sin(a) * L * .5, math.cos(a) * L * .5, .05), (math.sin(a) * L, math.cos(a) * L, 0)], [.06, .04, .015], 5)
    # the mouth of the pipe, far above
    s.light(0, 26, 0, '#a0e0ff', 3, 30)
    A(s, 'start', 0, 0, ry=PI, y=25); A(s, 'end', 0, 0, y=28.5)
    return planned(s)
