"""Backdrops for callers seen on a screen."""
from regal import *
from capital import TRIM

ZB = -2.6


def shellroom(m, fl, wl, cl=None):
    m.room(-4.5, ZB, 4.5, 5, 4.2, fl, wl, cl or wl)
    m.light((1.2, 2.6, 1.5), '#fff0e0', 1.0, 8, real=8, range=10, pri=3)


def chianti(m, p, s=1.):
    with m.at(p, s=s):
        m.lathe(soft('cloth', '#c8a060', tile=.15), [(0, 0), (.08, 0), (.13, .08), (.13, .16), (.1, .22)], 12)
        m.lathe(gloss('#2a4a2a', .15, wear=0), [(.1, .22), (.04, .3), (.03, .45), (0, .45)], 10)
        m.cyl(paint('#a01818', .5), (0, .4, 0), .032, .06, 8)


def lair(m):
    shellroom(m, M_('checker', '#c8b8a0', .3, tile=1.2), M_('brick', '#8a7060', .9, tile=2), dark('#1a100c'))
    m.drape(VELV('#6a0c14'), (-4.5, ZB + .15), (4.5, ZB + .15), 0, 4.2, 40, .1)
    m.box(GILT, (0, 3.3, ZB + .3), (9, .1, .1))
    # back bar
    m.box(MAHOG, (0, .5, ZB + .55), (8, 1.0, .6), .02); m.box(marble('#d8d0c0'), (0, 1.03, ZB + .55), (8.1, .06, .7), .01)
    for i, x in enumerate((-3.2, -2.7, -1.5, -1.1, 1.15, 1.5, 2.6, 3.1)): chianti(m, (x, 1.06, ZB + .55 + (i % 2) * .1), 1.5 + (i % 3) * .25)
    for s in (-1, 1):
        with m.at((s * 2.1, 1.06, ZB + .55)):
            for i in range(5): carton(m, (0, i * .07, 0), (.5, .065, .5), '#e8dcc0', yaw=i * 7)
        m.label('menu' if s > 0 else 'family', (s * 2.2, 2.3, ZB + .3), 1.1, 1.3)
        m.framebox(GILT, (s * 2.2, 2.3, ZB + .27), 1.1, 1.3, .06, .06)
    # strings of garlic and salami
    for s in (-1, 1):
        for i in range(8): m.ball(soft('paint', '#e8e0d0'), (s * 1.35 + (i % 2) * .05, 3.2 - i * .13, ZB + .35), .06, n=6)
        for i in range(3): m.add(limb([(s * 3.3, 3.2 - i * .4, ZB + .35), (s * 3.3, 3.02 - i * .4, ZB + .35), (s * 3.3, 2.84 - i * .4, ZB + .35)], [.03, .06, .03], 8, 2), gloss('#7a2a20', .5))
    m.label('neon', (0, 2.75, ZB + .3), 2.2, .6)
    for s in (-1, 1):
        m.rod(BLACK, (s * 1.8, 4.2, -1.2), (s * 1.8, 3.0, -1.2), .01); m.lathe(gloss('#2a5a3a'), [(.3, 2.8), (.05, 3.05)], 14, (s * 1.8, 0, -1.2)); m.ball(lamp('#ffc080', 3, 1), (s * 1.8, 2.82, -1.2), .07, n=8)
    m.light((0, 2.8, -1.6), '#ff6040', .8, 5)


def news(m):
    shellroom(m, gloss('#101830', .2), gloss('#0a1430', .3))
    m.screen('wall', (0, 2.0, ZB + .05), 7, 3.6)
    m.framebox(TRIM, (0, 2.0, ZB), 7, 3.6, .1, .15)
    with m.part('inset', (0, 0, 0), solo=True, noshadow=1):
        m.screen('inset', (.95, 1.85, ZB + .1), .9, .68)
        m.framebox(glow('#ffffff', 1.5), (.95, 1.85, ZB + .08), .9, .68, .025, .04)
    # anchor desk, low enough to stay out of a close-up
    m.prism(gloss('#1a2a50', .2), [(x, -.1 + .25 * math.cos(x)) for x in np.linspace(-1.8, 1.8, 12)] + [(x, -.5 + .25 * math.cos(x)) for x in np.linspace(1.8, -1.8, 12)], 0, .95, b=.02)
    m.prism(glow('#40a0ff', 2, chan=1), [(x, -.09 + .25 * math.cos(x)) for x in np.linspace(-1.8, 1.8, 12)] + [(x, -.2 + .25 * math.cos(x)) for x in np.linspace(1.8, -1.8, 12)], .7, .76)
    m.label('desk', (0, .4, .17), 1.6, .4)
    papers(m, (.2, .95, -.2), 3, 1, .1); mug(m, (-.6, .95, -.25), '#2050c0')
    for s in (-1, 1):
        m.box(TRIM, (s * 3.9, 2, ZB + .3), (.3, 4, .4)); m.rect(glow('#40a0ff', 2, chan=1), (s * 3.9, 2, ZB + .51), .08, 3.6)
    m.light((0, 2.2, -1.8), '#4080ff', 1.0, 5)


def royal(m):
    shellroom(m, woodm('#9a6a40', 'planks', rough=.3, tile=2.5), WALLP('#d8ccb4'))
    m.drape(VELV('#7a0e1c'), (-3, ZB + .15), (3, ZB + .15), 0, 4.2, 26, .09)
    m.cyl(GILT, (0, 2.35, ZB + .25), .75, .08, 40, axis='z'); m.torus(GILT, (0, 2.35, ZB + .34), .75, .06, 40, 6, axis='z')
    m.label('seal', (0, 2.35, ZB + .34), 1.4, 1.4)
    # the high back of a throne behind the king
    with m.at((0, 0, -1.75)):
        out = [(-.6, 0), (.6, 0), (.6, 1.9)] + [(.6 * math.cos(t), 1.9 + .3 * math.sin(t)) for t in np.linspace(.2, math.pi - .2, 9)] + [(-.6, 1.9)]
        m.ext(GILT, out, .1, plane='xy', b=.02); m.ext(M_('tuft', '#6a0c18', .8, wear=0, tile=.5, kind='soft'), [(x * .85, y * .93) for x, y in out], .06, (0, 0, .09), plane='xy', b=.02)
        for s in (-1, 1): m.lathe(GILT, [(.06, 0), (.07, 1.9), (.1, 2.0), (.04, 2.15), (0, 2.3)], 10, (s * .62, 0, .05))
        for s in (-1, 1): m.box(GILT, (s * .6, .65, .4), (.1, .08, .8), .02); m.box(GILT, (s * .6, .32, .75), (.08, .65, .08))
    for s in (-1, 1):
        with m.at((s * 3.3, 0, ZB + .4)): column(m, .25, 4.2, marble(), GILT)
        candelabra(m, (s * 2.3, 0, ZB + .7), 1.5, 5)
        banner(m, 'royal', (s * 1.7, 3.4, ZB + .25), .8, 1.8, mt=VELV('#1c2e6a'))
    m.light((0, 2.5, -1.5), '#ffc890', .8, 5)


def comms(m):
    shellroom(m, deckm('#4a4c50'), dark('#0c0d10'), paint('#3a3c40'))
    # a black wall sown with amber and red lamps
    r = random.Random(7)
    for i in range(-3, 4):
        x = i * 1.25
        m.box(paint('#16171a', .5), (x, 2, ZB + .05), (1.2, 4, .1))
        m.box(TRIM, (x + .625, 2, ZB + .08), (.04, 4, .1))
        for j in range(14):
            y = .6 + j * .2
            if r.random() < .35: continue
            n = r.randint(3, 10); x0 = x - .5 + r.uniform(0, .3)
            lamps(m, (x0, y, ZB + .11), (x0 + n * .07, y, ZB + .11), n, .035, ('#ff3020', '#ffb020', '#ff7020', '#ffe0a0', '#ff3020'), 2, i * 31 + j)
    for s in (-1, 1):
        with m.place((s * 3.2, 0, ZB + .5)): console(m, 1.6, GREY2, 2 + s)
        m.rect(lamp('#dfe6ff', 1.5, 1), (s * 2.5, 3.7, ZB + .12), 1.6, .2)
    crt(m, (-1.9, 2.3, ZB + .1), .8, .55, 3, 3)
    m.label('tag', (1.9, 2.6, ZB + .12), 1.0, .3)
    m.light((0, 2, -1.8), '#ff8040', .5, 4)


def _b(name, fn):
    def go():
        def f(m): m.minfeat = .08; fn(m); m.clutter += 5
        export_set(f, name, reach=1.0, cell=.8)
    return go


build_lair, build_news, build_royal, build_comms = _b('lair', lair), _b('news', news), _b('royal', royal), _b('comms', comms)
