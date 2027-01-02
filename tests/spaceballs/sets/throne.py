"""The throne room of Druidia and King Roland's private study."""
from regal import *

LIME = stone('#c8b898', tile=3, grime=.2)
WALL = WALLP('#e2d6c0')
PARQ = woodm('#9a6a40', 'planks', rough=.28, tile=2.5, wear=.05, grime=.1)
DARKW = woodm('#4a2c1c', 'walnut', rough=.4, wear=.1)


def armour(m):
    """A suit of plate on a stand."""
    P = steel('#c0c4c8', .3, wear=.2, grime=.3)
    m.box(DARKW, (0, .05, 0), (.6, .1, .6), .02)
    for s in (-1, 1):
        m.add(limb([(s * .13, .12, 0), (s * .14, .55, .02), (s * .12, 1.0, 0)], [.06, .075, .1], 8, 2), P)
        m.ball(P, (s * .14, .58, .06), .07, n=8); m.soft(P, (s * .13, .15, .06), (.13, .1, .28), .04)
        m.ball(P, (s * .27, 1.5, 0), .13, (1.1, .8, 1), 10)
        m.add(limb([(s * .3, 1.48, 0), (s * .34, 1.2, .05), (s * .2, 1.05, .25)], [.07, .06, .05], 8, 2), P)
        m.ball(P, (s * .18, 1.04, .27), .06, n=6)
    m.add(g_loft([[(x, y, z) for x, z in superellipse(w, d, 2.4, 14)] for y, w, d in ((.9, .24, .17), (1.1, .17, .13), (1.35, .23, .17), (1.52, .22, .14), (1.6, .08, .08))]), P)
    m.torus(GILT, (0, 1.1, 0), .17, .02, 14, 4)
    m.lathe(P, [(.08, 1.58), (.13, 1.65), (.14, 1.8), (.1, 1.92), (0, 1.96)], 14)
    m.box(DARK, (0, 1.78, .135), (.16, .025, .02))
    m.add(limb([(0, 1.95, 0), (0, 2.15, -.05), (0, 2.1, -.3)], [.03, .07, .02], 6, 3), VELV('#a01828'))
    m.rod(DARKW, (.2, .1, .3), (.2, 2.6, .3), .02, n=6); m.ext(P, [(.2, 2.3), (.45, 2.2), (.5, 2.45), (.45, 2.7), (.2, 2.55)], .02, (0, 0, .29), plane='xy')
    m.cyl(P, (.2, 2.6, .3), .03, .3, 6, r2=0)


def twiststand(m, p, h=1.3):
    x, y, z = p
    m.lathe(DARKW, [(.22, 0), (.2, .08), (.08, .2)], 10, p)
    for k in range(2):
        m.tube(DARKW, [(x + math.cos(t * 14 + k * 3.14) * .04, y + .2 + t * (h - .3), z + math.sin(t * 14 + k * 3.14) * .04) for t in np.linspace(0, 1, 30 if m.hi else 8)], .04, 6, caps=False)
    m.lathe(DARKW, [(.08, h - .12), (.25, h - .04), (.25, h), (0, h)], 14, p)


def gothicwin(m, p, w=2.6, h=5.5, normal=(0, 0, 1), curtain=None):
    archwin(m, p, w, h, 'point', litm('grid', '#fff4e0', 1.4, tile=1.2, chan=1), LIME, .25, 3, 6, LIME.k(.8))
    if curtain is not None:
        with onwall(m, p, normal), m.part(curtain, (0, h, .2), solo=True, noshadow=1): sheers(m, w + .2, -.8, h - .6, .25, e=.3)


def canopy(m, w, h, d):
    """A cloth of estate behind the throne."""
    m.drape(VELV('#7a1020'), (-w / 2, .15), (w / 2, .15), 0, h, int(w * 4), .1)
    m.box(VELV('#7a1020'), (0, h, d / 2), (w + .4, .2, d))
    for i in range(int(w / .8)):
        n = int(w / .8); a = -w / 2 - .2 + i * (w + .4) / n; ww = (w + .4) / n
        f = lambda u, v, a=a: (a + u * ww, h - v * (.5 + .3 * math.sin(u * math.pi)), d + .02)
        m.add(skin(patch(f, 6, 2), out=(0, 0, 1)).two(), VELV('#8a1424'))
        m.tube(GILT, [f(u, 1) for u in np.linspace(0, 1, 7)], .03, 4, caps=False)
    m.box(GILT, (0, h + .15, d / 2), (w + .6, .15, d + .1), .03)
    for s in (-1, 1):
        m.cyl(GILT, (s * (w / 2 + .1), 0, d - .1), .07, h, 10)
        m.add(limb([(s * (w / 2 + .1), h + .2, d - .1), (s * (w / 2 + .2), h + .7, d - .1), (s * (w / 2 + .4), h + .9, d - .1)], [.05, .14, .03], 6, 3), soft('cloth', '#f4f0e8'))
    m.label('arms', (0, h * .66, .3), w * .5, w * .5)


def build_throne():
    L = js('data/throne.js', 'D.throne'); mk_ = L['marks']
    X, Z0, Z1, H = 10., -14., 12., 10.
    def f(m):
        m.minfeat = .12
        m.room(-X, Z0, X, Z1, H, PARQ, WALL, M_('coffer', '#7a5434', .5, tile=4, wear=0, grime=.2), {'s': [(-2, 2, 0, 5)]})
        with m.shell():
            for z in range(-12, 12, 4): m.box(DARKW, (0, H - .3, z), (20, .6, .5), .04)
            for x in (-5, 0, 5): m.box(DARKW, (x, H - .2, -1), (.4, .4, 26))
            bigrug(m, 0, -2.5, 8, 16, 2.2)
        sides = {'w': ((-X, Z1), (-X, Z0)), 'e': ((X, Z0), (X, Z1)), 'n': ((X, Z1), (-X, Z1)), 's': ((-X, Z0), (X, Z0))}
        for k, (a, b) in sides.items():
            fr, Ln = along(m, a, b)
            with fr, m.shell():
                moulding(m, LIME, Ln, H - 1.2, 'cornice', 1.2)
                if k == 's':
                    for s in (-1, 1): wainscot(m, 7.4, 1.5, DARKW, DARKW.k(1.3), x=s * 6.3)
                else: wainscot(m, Ln, 1.5, DARKW, DARKW.k(1.3))
        # pilasters and a frieze give the hall some bones
        with m.shell():
            for z in (-12, -5.35, 0, 5.35, 10.8):
                with m.place((-X, 0, z), 90): pilaster(m, 0, 8.8, .7, LIME, GILT, .3)
            for z in (-12.6, -7.6, -3.0, 3.0, 7.4, 11.4):
                with m.place((X, 0, z), -90): pilaster(m, 0, 8.8, .6, LIME, GILT, .25)
            for x in (-4.2, 4.2, -8.8, 8.8):
                with m.place((x, 0, Z1), 180): pilaster(m, 0, 8.8, .7, LIME, GILT, .3)
            for x in (-4.4, 4.4, -8.8, 8.8):
                with m.place((x, 0, Z0), 0): pilaster(m, 0, 8.8, .7, LIME, GILT, .3)
            for a, b in sides.values():
                fr, Ln = along(m, a, b)
                with fr: m.rect(M_('damask', '#b8a888', .8, wear=0, grime=.1, tile=2.5), (0, 7.6, .01), Ln, 1.6); moulding(m, GILT, Ln, 6.75, 'rail', 1.5)
        # west: tall windows
        for i, z in enumerate((-8, -2.7, 2.7, 8)):
            gothicwin(m, (-X, 2.0, z), 2.4, 5.4, (1, 0, 0), f'cur{i}')
            drapes(m, (-X, 1.6, z), 2.5, 6.2, VELV('#7a1424'), (1, 0, 0), .22)
            m.shaft((-9.5, 6.5, z), (-2, 0, z + 2.5), 1.2, '#ffe8c0', .06, 2)
        m.light((-8.5, 5, -10), '#fff0d8', 1.4, 13, (-8.5, 5, 10), pri=3)
        # east: hearth and portraits
        with m.place((X, 0, 0), -90):
            m.box(LIME, (0, 5.8, .3), (4.4, 6.4, .6), .03)
            for s in (-1, 1): m.box(LIME, (s * 1.6, 1.3, .6), (.8, 2.6, 1.2), .04)
            m.box(LIME, (0, 2.3, .6), (2.4, .6, 1.2), .02); m.box(LIME.k(1.05), (0, 2.7, .7), (4.6, .25, 1.4), .04)
            m.rect(M_('brick', '#3a302a', .9, tile=1.5), (0, 1.0, .1), 2.4, 2.0)
            for i in range(3): m.cyl(M_('bark', '#3a2a20', .9, tile=.5), (-.7, .2 + (i == 2) * .2, .5 + (i % 2) * .3 - (i == 2) * .15), .12, 1.4, 8, axis='x')
            m.box(glow('#ff5010', 3, chan=3, kind='pulse'), (0, .1, .65), (1.6, .06, .6))
            picture(m, 'royalOil', (0, 5.2, .6), 2.2, 2.8, frame=GILT, t=.18, v=0)
            for s in (-1, 1): candelabra(m, (s * 1.7, 2.82, .9), .5, 3)
            m.box(LIME, (0, .04, .9), (4.4, .08, 1.8))
            m.meta['fire'] = r3(m.w((0, .25, .7)))
        m.light((8, 1.2, 0), '#ff9040', 1.6, 8, ch=3, real=10, range=10, flicker=True, pri=2)
        for i, z in enumerate((-10.1, -5.3, 5.2, 9.4)):
            picture(m, 'royalOil' if i % 2 == 0 else 'landscape', (X, 4.2, z), 2.0 if i % 2 == 0 else 3.0, 2.6 if i % 2 == 0 else 2.0, (-1, 0, 0), GILT, .15, v=i + 1)
            sconce(m, (X - .25, 3.0, (-7.6, -3.0, 3.0, 7.4)[i]), (-1, 0, 0))
        with m.place((9.4, 0, -8), -90): sofa(m, 3.0, M_('tuft', '#7a1424', .8, wear=0, tile=.5, kind='soft'), GILT)
        with m.place((9.5, 0, 7), -90):
            table(m, 3.0, .7, .9, marble(), GILT, .08); vase(m, (0, .9, 0), 1.6, GILT, BLOOMS, 16)
            for s in (-1, 1): m.lathe(GILT, [(.1, 0), (.03, .1), (.03, .4), (.08, .45)], 8, (s * 1.1, .9, 0)); candle(m, (s * 1.1, 1.35, 0), .3, .03, 3, .3)
        with m.place((-9.4, 0, -11), 90): sofa(m, 2.4, VELV('#7a1424'), GILT)
        # dais and throne
        for i in range(3): m.bx(LIME, -5, 0, 7 + i * .33, 5, (i + 1) / 6, Z1)
        m.floor(RUN('#7a1a24'), -4.6, 8.1, 4.6, Z1, .512)
        for i in range(3): m.floor(RUN('#7a1a24'), -1.6, 7 + i * .33, 1.6, 8.2, (i + 1) / 6 + .012); m.rect(RUN('#7a1a24'), (0, (i + .5) / 6, 7 + i * .33 - .01), 3.2, 1 / 6, (0, 0, -1))
        with m.place((0, .5, Z1), 180): canopy(m, 5.5, 6.5, 3.0)
        with m.onmark(mk_['throne']): thronechair(m)
        with m.onmark(mk_['throne2']): giltchair(m, M_('tuft', '#7a1424', .8, wear=0, tile=.5, kind='soft'), .7, 1.3, True, True)
        with m.onmark(mk_['chair']): giltchair(m, VELV('#8a1424'), .75, 1.0, True, True)
        twiststand(m, (5.6, 0, 6.8)); candle(m, (5.6, 1.3, 6.8), .4, .08, 3, .4)
        for s in (-1, 1):
            banner(m, 'royal', (s * 6.5, 8.2, Z1 - .05), 2.0, 5.0, (0, 0, -1), VELV('#1c2e6a' if s > 0 else '#7a1424'))
            candelabra(m, (s * 4.4, .5, 8.6), 1.8, 5)
            plinth(m, (s * 6.5, 0, 11.2), 1.3, .6); bust(m, (s * 6.5, 1.3, 11.2), 1.5, yaw=180, seed=s + 2)
        m.proto('armour', armour)
        for s in (-1, 1): m.put('armour', (s * 8.8, 0, 11), 180 - s * 30); m.put('armour', (s * 3.6, 0, -13.3), 0)
        # doors
        with m.place((0, 0, Z0), 0):
            doubledoor(m, 'door', 4.0, 5.0, DARKW, GILT, LIME); vestibule(m, 4.6, 5.2, 5, fl=PARQ, wl=WALL, e=1.0)
            m.ext(LIME, [(-2.8, 5.4), (2.8, 5.4), (0, 7.4)], .4, plane='xy', b=.03); m.label('royal', (0, 6.1, .42), 1.1, 1.1)
            for s in (-1, 1):
                picture(m, 'royalOil', (s * 6.5, 4.2, 0), 2.0, 2.6, frame=GILT, t=.15, v=3 + (s > 0))
        for s in (-1, 1):
            for z in (-9, -3.5, 2):
                if s > 0 and z == 2: continue
                banner(m, 'royal', (s * 5, 9.5, z), 1.3, 3.0, (0, 0, -1), VELV('#7a1424' if z != -3.5 else '#1c2e6a'))
        for z in (-5.35, 0, 5.35):
            plinth(m, (-9.3, 0, z), 1.0, .5); urn(m, (-9.3, 1.0, z), 1.0, GILT); flowers(m, (-9.3, 2.0, z), .38, BLOOMS, 16, int(z) + 9, spikes=5)
        for i, z in enumerate((-7, 2)):
            with m.shell(): chandelier(m, (0, 6.8, z), 1.6, 12, H - 6.8, GILT, 3)
            m.light((0, 6.2, z), '#ffdcb0', 1.0, 13, real=14, range=16, pri=3)
        m.light((0, 4.5, 7), '#ffe4c0', 1.1, 9, real=12, range=12, pri=3)
        m.light((0, 4, -11), '#ffe4c0', .8, 9)
        m.clutter += 20
    export_set(f, 'throne', reach=1.8, cell=1.2)


def scroll(m, p, yaw=0, L_=.4):
    with m.at(p, (0, yaw, 0)):
        m.cyl(paint('#e8dcb8', .8, wear=0), (-L_ / 2, .04, 0), .04, L_, 8, axis='x')
        for s in (-1, 1): m.ball(GILT, (s * (L_ / 2 + .03), .04, 0), .035, n=6)
        m.cyl(VELV('#a01828'), (-.02, .04, 0), .043, .04, 8, axis='x')
    m.clutter += 1


def build_study():
    L = js('data/throne.js', 'D.throne.variants.study'); mk_ = L['marks']
    X, H = 5., 4.5
    def f(m):
        m.minfeat = .08
        m.room(-X, -X, X, X, H, PARQ, WALL, M_('coffer', '#c8b898', .6, tile=2.5, wear=0, grime=.1), {'s': [(1.1, 2.9, 0, 3)]})
        with m.shell():
            bigrug(m, 0, -.5, 5, 5.5, 1.6)
            for a, b in (((X, -X), (X, X)), ((X, X), (-X, X)), ((-X, X), (-X, -X)), ((-X, -X), (X, -X))):
                fr, Ln = along(m, a, b)
                with fr:
                    moulding(m, IVORY, Ln, H - .3, 'crown', 1.2)
                    if a == (-X, -X): wainscot(m, 5.8, 1.0, IVORY, GILT, x=-2.1); wainscot(m, 1.8, 1.0, IVORY, GILT, x=4.1)
                    else: wainscot(m, Ln, 1.0, IVORY, GILT)
        for i, z in enumerate((-2.2, 1.6)):
            gothicwin(m, (-X, 1.3, z), 1.8, 2.6, (1, 0, 0), f'cur{i}')
            drapes(m, (-X, .05, z), 2.0, 4.0, VELV('#c8b088'), (1, 0, 0), .25)
        m.light((-4.2, 2.6, -2.5), '#fff0d8', 1.3, 8, (-4.2, 2.6, 2), pri=3)
        m.shaft((-4.8, 3.2, 1.6), (-1, 0, 2.5), .8, '#ffe8c0', .06, 1.4)
        # bookshelves
        for i, z in enumerate((-2.4, 0, 2.4)):
            with m.place((X - .25, 0, z), -90): shelf(m, 2.3, 3.4, .4, MAHOG, full('books', tile=1), 8); m.box(GILT, (0, 3.48, 0), (2.45, .08, .48))
        # the king's desk, dressed in red
        with m.place((0, 0, 3.2), 180):
            desk(m, 2.6, 1.1, .82, MAHOG, trim=GILT)
            m.box(VELV('#8a1424'), (0, .83, 0), (2.64, .03, 1.14)); m.box(VELV('#8a1424'), (0, .55, .57), (2.64, .58, .02)); m.box(GILT, (0, .27, .585), (2.64, .04, .01))
            m.label('royal', (0, .56, .585), .4, .4)
            scroll(m, (.7, .845, .1), 20, .6); scroll(m, (.75, .845, .25), 10, .6); scroll(m, (.72, .92, .17), 15, .55)
            m.rect(paint('#e8dcb8', .8, wear=0), (-.1, .85, -.1), .7, .5, (0, 1, 0), (0, 0, 1)); m.label('decree', (-.1, .853, -.1), .66, .46, (0, 1, 0), (0, 0, 1))
            candelabra(m, (-1.0, .845, .25), .35, 3)
            m.cyl(GILT, (-.6, .845, -.2), .04, .06, 8); m.add(limb([(-.6, .9, -.2), (-.55, 1.05, -.15), (-.45, 1.2, -.1)], [.005, .03, .005], 4, 3, .2), soft('cloth', '#f4f4f0'))
            with m.at((.2, .845, .35), (-12, 180, 0)): m.box(GILT, (0, .14, 0), (.22, .28, .02)); m.label('royalOil', (0, .14, .012), .18, .24, v=1)
        with m.onmark(mk_['throne']): giltchair(m, VELV('#8a1424'), .7, 1.2, True, True)
        with m.onmark(mk_['chair']): giltchair(m, VELV('#2a4a3a'), .75, .8)
        picture(m, 'royalOil', (0, 2.9, X), 1.3, 1.6, (0, 0, -1), GILT, .12, v=1)
        for s in (-1, 1): sconce(m, (s * 1.5, 2.6, X), (0, 0, -1))
        with m.place((3.2, 0, 4.6), 180):
            table(m, 1.6, .55, .85, MAHOG, MAHOG); m.box(VELV('#8a1424'), (0, .75, 0), (1.0, .22, .6)); vase(m, (0, .86, 0), 1.2, gloss('#e8e0d0'), ('#c01828', '#e04050', '#f0a0a0'), 12)
        with m.place((-1.5, 0, -4.6), 0):
            table(m, 3.0, .6, .85, MAHOG, MAHOG); m.box(VELV('#8a1424'), (0, .6, 0), (3.04, .52, .64)); m.box(GILT, (0, .36, .325), (3.04, .03, .01))
            # a globe of Druidia under its shield
            m.lathe(GILT, [(.15, 0), (.04, .1), (.03, .25)], 10, (-.8, .86, 0)); m.ball(gloss('#3a6aa8'), (-.8, 1.36, 0), .26, n=16); m.torus(GILT, (-.8, 1.36, 0), .3, .015, 24, 4, axis='z')
            for i in range(5): book(m, (.6, .86 + i * .05, 0), ['#6a1a1a', '#1a3a2a', '#2a2a5a'][i % 3], i * 9, (.24, .05, .32))
            m.label('bills', (1.15, .87, 0), .3, .4, (0, 1, 0), (0, 0, -1))
        picture(m, 'landscape', (-1.5, 2.6, -X), 2.4, 1.5, frame=GILT, t=.12, v=2)
        with m.place((2, 0, -X), 0): doubledoor(m, 'door', 1.8, 3.0, MAHOG, GILT, IVORY); vestibule(m, 2.2, 3.2, 3, fl=PARQ, wl=WALL, e=.8)
        plinth(m, (-4.3, 0, -4.3), 1.2, .5); bust(m, (-4.3, 1.2, -4.3), 1.3, yaw=45, seed=5)
        with m.at((3.6, 0, -4.2)):
            roundtable(m, .4, .7, MAHOG, GILT); bottle(m, (.1, .7, 0), '#6a1020'); m.lathe(glass('#c0d0d8', emit=.1), [(0, 0), (.04, 0), (.005, .02), (.005, .1), (.05, .16), (.05, .22)], 8, (-.12, .7, .05))
        with m.shell(): chandelier(m, (0, 3.5, 0), .7, 8, 1.0, GILT, 3)
        m.light((0, 3.3, .5), '#ffe0b8', 1.0, 8, real=10, range=10, pri=3)
        m.light((-1, 1.8, 3.2), '#ffc080', .7, 4, ch=3)
        m.light((2, 2.5, -3), '#ffe0b8', .6, 6, real=6, range=8)
        m.clutter += 15
    export_set(f, 'study', reach=1.0, cell=.6)
