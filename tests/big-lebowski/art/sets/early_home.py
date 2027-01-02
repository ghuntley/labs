"""The Dude's bungalow and the court it stands in."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../own/early'))
from furn import *
import lakit as LA

SETS = {}
PLASTER = ('plaster', '#c4ae88'); TRIM = '#e4d8bc'; BEAM = '#4a3222'


def bamboobar(s, w=1.5):
    with fine(s):
        with s.use('early_bamboo', '#b89868'): bx(s, -w / 2, 0, 0, w / 2, 1.0, .42, skip='bd')
        with s.use('wood', '#c8a870'):
            for i in range(int(w / .06)): s.cyl(-w / 2 + .03 + i * .06, 0, .43, .028, 1.0, 6, caps=False)
            for sx in (-1, 1):
                for k in range(7): s.cyl(sx * (w / 2 + .01), 0, .04 + k * .06, .028, 1.0, 6, caps=False)
            s.rod((-w / 2 - .03, .2, .47), (w / 2 + .03, .2, .47), .025, 6); s.rod((-w / 2 - .03, .9, .47), (w / 2 + .03, .9, .47), .025, 6)
        with s.use('wood', '#8a6440'): bx(s, -w / 2 - .06, 1.0, 0, w / 2 + .06, 1.05, .52, skip='b')


def fan(s, x, y, z):
    """Ceiling fan body; the blades turn in the set's own module."""
    with fine(s):
        with s.use('gold', '#8a7040'): s.cyl(x, y - .3, z, .015, .3, 6); s.lathe([(0, y - .4), (.1, y - .38), (.12, y - .32), (.05, y - .28)], 12, x, 0, z)
        with s.use('lamp', '#d8b888'):
            for i in range(3): a = i * 2.094; s.ball(x + .1 * math.cos(a), y - .46, z + .1 * math.sin(a), .06, 8, sy=1.2)


def deskfan(s, x, y, z):
    with fine(s), s.at(x, y, z):
        with s.use('enamel', '#6a7a70'): s.lathe([(0, 0), (.1, 0), (.08, .03), (.02, .05), (.015, .25)], 10); s.rod((0, .28, -.1), (0, .28, 0), .05, 10)
        with s.use('chrome', '#aaaaaa'):
            for r in (.06, .11, .16): ring(s, 0, .28, .06 - r * .2, r, .004, 16, 3, 'z')
            for i in range(8): a = i * PI / 4; s.rod((0, .28, .07), (.16 * math.cos(a), .28 + .16 * math.sin(a), .03), .003, 3)
        with s.use('metal', '#8a8070'):
            for i in range(4):
                with s.at(0, .28, .02, rz=i * PI / 2): s.ball(.08, 0, 0, .06, 6, sy=.6, sz=.1)


BZ = -.95  # the bathroom is laid out about its own origin and shifted so that both doorways line up


def bathroom(s):
    r = s.rng
    with s.at(0, 0, BZ):
        T = Rm(s, 7.16, -1.7, 10.2, 2.0, 2.7)
        T.op('w', .2, .95, 2.1, walk=True, t='bd'); T.op('e', -.6, .7, .6, 1.6, t='win')
        T.shell(('early_wallpaper', None), ('early_mosaic', '#b8a890'), ('plaster', '#d8ccb4'), T.ops, th=.16, skirt=None, cornice=False)
        for k in 'nsew':
            with T.side(k):
                band(s, T.len(k), T.ops.get(k, []), 0, 1.35, 'tile', '#d6c4a4', .012, ('ceramic', '#3a4a44'))
                band(s, T.len(k), T.ops.get(k, []), 1.2, 1.27, 'ceramic', '#4a5a50', .016)
        for k, o in T.each('win'): window(s, o, TRIM, 2, 1, glass='glass', gtint='#c8c0b0', light=1.3, trim=False)
        for k, o in T.each('bd'): casing(s, o['x'], o['w'], o['h'], TRIM, d=.035)
        # the bath fills the south end; its head is to the west
        with s.at(8.95, 0, 1.52): tub(s, 2.5, .95, .56, '#e6d8c0', ('tile', '#d6c4a4'))
        s.solid(7.16, 1.04, 10.2, 2.0, .5)
        with fine(s):
            s.m('tile', '#d6c4a4'); bx(s, 7.16, 0, 1.04, 7.72, .6, 2.0, skip='d')  # a tiled shelf at the head
            s.quad((10.2, 1.35, 1.985), (7.16, 1.35, 1.985), (7.16, 2.3, 1.985), (10.2, 2.3, 1.985), sub=.6)
            s.quad((7.175, 1.35, 2.0), (7.175, 1.35, 1.0), (7.175, 2.3, 1.0), (7.175, 2.3, 2.0))
            s.m('ceramic', '#4a5a50'); qb(s, 7.16, 2.28, 1.97, 10.2, 2.34, 2.0)
            with s.use('chrome', '#bbbbbb'):
                s.tube([(7.2, 2.15, 1.0), (10.18, 2.15, 1.0)], .012, 6); s.rod((10.2, 1.9, 1.5), (10.0, 1.95, 1.5), .012, 6); s.cyl(9.98, 1.88, 1.5, .05, .05, 10, .02)
            with s.use('cloth', '#c8b8a0'):  # shower curtain bunched at the foot
                G = [[(9.8 + .38 * i / 16, 2.13 - 1.5 * j / 4, 1.0 + .05 * math.sin(i * 1.6)) for i in range(17)] for j in range(5)]
                s.sheet(G, (0, 0, -1), both=True)
            for i, c in enumerate(('#d86a90', '#3a8a5a', '#e8e8e0', '#4a6ab0')):
                with s.use('plastic', c): s.cyl(7.3 + (i % 2) * .12, .6, 1.15 + i * .22, .035, .2 - i * .02, 8, .03)
        with T.by('w', 1.52, .02): mirror(s, 0, 1.35, .7, .9, '#3a4a44', 'ceramic', True)
        with T.by('s', 9.0, .02), fine(s), s.use('ceramic', '#e6d8c0'): bx(s, -.1, 1.0, 0, .1, 1.03, .08)
        with T.by('n', 9.2): toilet(s, '#dcc0b0'); s.solid(-.25, 0, .25, .7, .5)
        with T.by('n', 8.0):
            basin(s, '#dcc0b0'); s.solid(-.27, 0, .27, .48, .9); mirror(s, 0, 1.6, .6, .75, '#a0a0a0', 'chrome')
            with fine(s), s.use('lamp', '#e0c090'):
                for i in (-1, 0, 1): s.ball(i * .18, 2.12, .08, .05, 8)
            with fine(s), s.use('chrome', '#aaaaaa'): qb(s, -.28, 2.1, 0, .28, 2.14, .05)
            s.light(0, 2.0, .5, '#ffd0a0', 1.1, 6)
        with T.by('e', .3): towel(s, 0, 1.25, '#7a8a6a')
        with T.by('e', -.9): towel(s, 0, 1.2, '#b07a5a', .4, .5)
        with T.by('n', 9.75), fine(s):
            with s.use('chrome', '#aaaaaa'): qb(s, -.1, .7, .012, .1, .72, .1)
            with s.use('matte', '#f0f0f0'): s.rod((-.06, .66, .08), (.06, .66, .08), .055, 10)
        with fine(s), s.use('early_terry', '#6a7a8a'): soft(s, 8.4, 0, .45, 9.2, .02, .95, .01, 1)
        with T.by('s', 8.9, .02): frame(s, 'posters', 3, 0, 1.85, .7, .5, '#2a2a2a', 'paint', .03)
        dome(s, 8.7, 2.7, .2, .15, p=.6, rng=5); fill(s, 8.7, 2, 0, .5, 5); fill(s, 8.7, 1.8, .5, .3, 5, 1)

        with s.part('candles'), fine(s):
            spots = [(7.55, .6, 1.3), (7.6, .6, 1.6), (7.5, .6, 1.85), (7.62, .6, 1.12), (8.3, .56, 1.95), (8.6, .56, 1.95), (9.3, .56, 1.95), (9.6, .56, 1.95), (10.14, .56, 1.2), (10.14, .56, 1.8),
                     (9.1, .82, -1.58), (9.35, .82, -1.58), (7.4, 0, -1.2), (7.5, 0, -1.4), (7.35, 0, -1.5), (9.9, 0, .85), (10.05, 0, .7), (9.95, 0, -1.5)]
            for x, y, z in spots: candle(s, x, y, z, r.uniform(.06, .2), r.uniform(.025, .04), jar=r.choice([None, None, '#a03018', '#2a7a40', '#b07020']))
            tlight(s, 'candles', 7.9, 1.1, 1.3, '#ff9a48', .8, 6); tlight(s, 'candles', 9.6, 1.1, 1.5, '#ff9a48', .6, 6); tlight(s, 'candles', 8.6, 1.3, -1.1, '#ff9a48', .5, 6)
            s.effect('glow', 7.55, .85, 1.5, s=1.2, i=.25, c='#ff9040', t='candles'); s.effect('glow', 9.4, .8, 1.85, s=1.0, i=.2, c='#ff9040', t='candles')
        with s.part('bubbles'), fine(s):
            s.m('wax', '#f4f2ee')
            G = [[(7.8 + 2.3 * i / 30, .5 + .04 * math.sin(i * 1.3 + j) + .03 * math.sin(j * 2.1 + i * .7) + (.14 * math.exp(-((i - 9) / 6.) ** 2)) * math.sin(PI * j / 10), 1.15 + .74 * j / 10) for i in range(31)] for j in range(11)]
            s.sheet(G, (0, 1, 0))
            for i in range(110): s.ball(r.uniform(7.85, 10.05), r.uniform(.5, .57), r.uniform(1.17, 1.87), r.uniform(.04, .1), 7, sy=.7)
            for i in range(24): s.ball(r.uniform(8.2, 9.2), r.uniform(.56, .64), r.uniform(1.3, 1.75), r.uniform(.05, .09), 7, sy=.8)


@reg
def bungalow():
    H = 2.9
    s = interior('bungalow', (-3.2, -3.4, 10.2, 4.4), H, 11, .45, view='valley', viewY=-.6, viewR=16, sun=[28, 300], probe=[0, 1.5, 0], neglect=.45)
    s.meta['vb'] = [[-3.2, 0, -3.4], [10.2, H, 2.8]]
    s.meta['clean'] = [[-1.6, -1.6, 1.6, 2.0]]
    r = s.rng
    # ---------------------------------------------------------------- living room
    L = Rm(s, -3.2, -3.4, 3.0, 2.8, H)
    L.op('s', -.4, .95, 2.1, walk=True, t='door')
    L.op('s', 1.75, 1.3, 1.3, 1.0, t='win'); L.op('s', -2.1, 1.1, 1.3, 1.0, t='win')
    L.op('w', -1.6, 1.4, 1.3, 1.0, t='win')
    L.op('n', 1.3, 1.1, .9, 1.2, t='kwin')
    L.op('e', -.75, 1.15, 2.25, kind='seg', walk=True, t='arch')
    L.shell(PLASTER, ('hardwood', '#7a5236'), ('plaster', '#d8ccb4'), L.ops, th=.16, skirt=None, cornice=False)
    for k in 'nsew':
        with L.side(k): skirting(s, L.len(k), L.ops.get(k, []), '#cbbd9e')
    for k, o in L.each('win'):
        window(s, o, TRIM, 3, 2, light=1.5, rng=7); blinds(s, o, .35 if k == 'w' else .5, '#d8c8a8', .6, z=-.05); drapes(s, o, '#8a6a4a', 'linen', .4, .2)
    for k, o in L.each('kwin'): window(s, o, TRIM, 2, 1, light=1.2); blinds(s, o, .4, '#d8c8a8', .7, z=-.05)
    for k, o in L.each('door'):
        casing(s, o['x'], o['w'], o['h'], TRIM); switch(s, o['x'] - .7)
    for k, o in L.each('arch'): casing(s, o['x'], o['w'], o['h'], '#d8c8a8', 'plaster', .06, .02, 'seg')
    # exposed beams and knee braces
    with fine(s), s.use('wood', BEAM):
        for x in (-2.6, .38):
            bx(s, x - .08, H - .2, -3.4, x + .08, H, 2.8, skip='t')
            for z, g in ((-3.4, 1), (2.8, -1)): s.beam((x, H - .75, z), (x, H - .15, z + g * .6), .1, .12)
    fan(s, -.05, H, -1.9); s.light(-.05, H - .7, -1.9, '#ffc890', .7, 7)
    s.extra['fan'] = [-.05, H - .33, -1.9]

    # the bar on the north wall, the poster above it
    with L.by('n', -1.5):
        bamboobar(s, 1.7); s.solid(-.9, 0, .9, .5, 1.05)
        pic(s, 'posters', 0, -.1, 1.95, .9, 1.2, .012)
        with s.use('matte', '#e8e0d0'):
            for sx in (-1, 1):
                for sy in (-1, 1):
                    with s.at(-.1 + sx * .44, 1.95 + sy * .59, .014, rz=.7): s.card(0, -.015, 0, .1, .03)
    bottlerow(s, -2.3, -1.55, 1.05, -3.25, 6); bottle(s, -1.45, 1.05, -3.05, 0); bottle(s, -1.3, 1.05, -3.2, 1)
    for i in range(4): tumbler(s, -1.15 + (i % 2) * .1, 1.05, -3.25 + (i // 2) * .1)
    with fine(s), s.use('chrome', '#b0b0b0'): s.lathe([(0, 0), (.07, 0), (.09, .16), (.085, .16), (0, .02)], 12, -1.75, 1.05, -3.02)  # ice bucket
    # side table with the answering machine and telephone
    with L.by('n', -.15):
        cabinet(s, .8, .82, .42, ('wood', '#6a4a30'), ('wood', '#7a5a3a'), 2, 1); s.solid(-.4, 0, .4, .45, .85)
        clock(s, 0, 1.9)
    answerer(s, -.33, .82, -3.15); phone(s, .03, .82, -3.15, '#c8b48c', -.2)
    with fine(s), s.use('matte', '#e8e0a0'): qb(s, .12, .82, -3.08, .22, .835, -3.0)
    cable(s, [(-.3, .83, -3.3), (-.3, .8, -3.39), (-.35, .3, -3.39), (-.5, .3, -3.39)])
    # kitchenette
    with L.by('n', 1.25):
        counter(s, 1.5, .62, .92, ('paint', '#b8a47c'), ('formica', '#b89a70'), sink=.05, upper=False, splash=('tile', '#c8a878')); s.solid(-.75, 0, .75, .65, .95)
    with L.by('n', 2.5): fridge(s, '#cfc2a0', .78, 1.72, .7); s.solid(-.4, 0, .4, .72, 1.7)
    with L.by('n', 2.5, .705):
        pic(s, 'misc', 'page', -.15, 1.4, .16, .2, .002); pic(s, 'misc', 2, .05, 1.0, .14, .14, .002); pic(s, 'misc', 'news', -.18, .85, .15, .18, .002)
    with L.by('e', -2.2):
        s.prop('early_stove', 0, 0, .36, 0, 1.08)
        cabinet(s, .9, .6, .34, ('paint', '#b8a47c'), None, 2, y=1.55)
    with fine(s):
        s.m('lino', '#a89878'); s.quad((.45, .006, -1.8), (3.0, .006, -1.8), (3.0, .006, -3.4), (.45, .006, -3.4), sub=.6)
        # dishes and odds on the counter
        for i in range(4):
            with s.use('ceramic', '#e0d8c8'): s.cyl(.75, .92 + i * .018, -3.1, .12, .015, 14)
        with s.use('ceramic', '#b04a30'): s.cyl(1.8, .92, -3.05, .04, .1, 10)
        with s.use('ceramic', '#3a6a8a'): s.cyl(1.88, .92, -3.2, .04, .1, 10)
        goodsbox(s, 1.85, .92, -3.3, .18, .28, .07, 1); goodsbox(s, .62, .92, -3.3, .14, .22, .07, 17)
        with s.use('chrome', '#999999'): s.lathe([(0, 0), (.1, 0), (.1, .08), (.06, .14), (0, .15)], 12, 2.65, .92, -2.3)
        goodsbox(s, 2.4, 1.72, -3.1, .2, .3, .08, 27, .3); goodsbox(s, 2.65, 1.72, -3.15, .2, .3, .08, 5, -.2)

    # easy chair in the north-west corner, with its lamp table
    cx, cz = -2.25, -1.75; cry = face_to(cx, cz, 0, .3)
    with s.at(cx, 0, cz, ry=cry): easychair(s, '#7d8a5c'); s.solid(-.42, -.45, .42, .35, .6)
    with s.at(-2.8, 0, -.75): rtable(s, .3, .62, ('wood', '#a88858'), ('wood', '#a88858')); s.post(0, 0, .3, .6)
    tablelamp(s, -2.9, .62, -.85, 1.1, '#6a4a30', '#d8a868', 1.3, 7)
    with s.at(-2.7, .62, -.6, ry=1.2): deskfan(s, 0, 0, 0)
    with s.at(-2.75, 0, -2.95): plant(s, 'rubber', 1.05); s.post(0, 0, .25, 1)

    # sofa on the east wall
    with s.at(2.5, 0, 1.35, ry=W_): sofa(s, 2.1, '#8a6a4a', 'tweed', throw=('early_serape', None), n=2); s.solid(-1.05, -.5, 1.05, .4, .6)
    s.prop('early_pillows', 2.62, .44, .95, W_, .8, solid=False)
    with L.by('e', 1.35):
        # open wall shelves over the sofa
        with fine(s):
            for y in (1.35, 1.75, 2.15):
                with s.use('wood', '#6a4a30'): bx(s, -.8, y, 0, .8, y + .03, .24, skip='b')
                with s.use('metal', '#222222'):
                    for x in (-.6, .6): qb(s, x - .01, y - .15, 0, x + .01, y, .18)
            bookpile(s, -.5, 1.38, .12, 4); trophy(s, .1, 1.38, .12, .9, 1); trophy(s, .35, 1.38, .12, .8, 0)
            with s.use('gloss', '#2a4a8a'): s.ball(.6, 1.49, .12, .1, 12)
            with s.at(-.3, 1.78, .12): plant(s, 'spider', .8)
            pic(s, 'misc', 3, .3, 1.94, .3, .3, .05); bookpile(s, .55, 2.18, .12, 3); can(s, -.5, 2.18, .12); trophy(s, -.1, 2.18, .12, .8, 2)

    # west wall: television, records, stereo
    with L.by('w', .9):
        cabinet(s, 1.3, .55, .45, ('wood', '#5a3a28'), ('wood', '#6a4a30'), 2); s.solid(-.65, 0, .65, .5, .6)
        with s.at(-.1, .55, .3): crt(s, .66, '#5a3a28')
        with s.use('plastic', '#222222'): bx(s, .3, .55, .1, .62, .63, .38)
        frame(s, 'posters', 3, 0, 1.85, .6, .8, '#2a1a14')
    with L.by('w', 2.2):
        shelfunit(s, .9, 1.0, .36, 2, ('wood', '#6a4a30'), 'records'); s.solid(-.45, 0, .45, .38, 1)
        stereo(s, 0, 1.0, .18);
        with s.use('plastic', '#2a2a2a'): bx(s, -.22, 1.13, .03, .22, 1.2, .35)
        with s.use('gloss', '#0a0a0a'): s.cyl(-.03, 1.2, .19, .15, .01, 16)
        pic(s, 'posters', 1, 0, 1.95, .6, .8, .012)
    with L.by('w', -.05): speaker(s, 0, 0, .16, .7); s.solid(-.17, 0, .17, .3, .7)
    with L.by('w', -.1): pic(s, 'posters', 6, 0, 1.7, .55, .73, .012)
    # south wall
    with L.by('s', -1.25):
        with fine(s), s.use('wood', '#6a4a30'): bx(s, -.2, 1.65, 0, .2, 1.75, .03, skip='b')
        with fine(s), s.use('cloth', '#6a6a48'): PR.heapof(s, 0, 1.3, .1, .4, .8, .16, seed=5, sq=.6)
    with L.by('s', .45): pic(s, 'posters', 7, 0, 1.55, .42, .56, .012)
    with L.by('e', .0): pic(s, 'misc', 'cork', 0, 1.6, .3, .4, .012)
    with s.at(1.75, 0, 2.55): floorlamp(s, 1.55, '#d8b080', .9, 6); s.post(0, 0, .18, 1)
    with s.at(-2.3, H, 2.45): hangplant(s, .4, .8)
    with s.at(-2.85, H, -1.3): hangplant(s, .45, .8)
    with L.by('e', .05): outlet(s, 0)
    with L.by('n', -2.8): outlet(s, 0)
    # a little lived-in mess that is always there
    clutter(s, -2.6, 1.6, -1.9, 2.5, 4, ('book', 'can'))
    with s.at(-1.3, 0, 2.6, ry=.3), fine(s), s.use('hide', '#6a4a30'): soft(s, -.15, 0, -.13, .15, .27, .13, .08)
    # mail and magazines heaped by the door
    with s.at(.45, 0, 2.55):
        table(s, .6, .35, .78, ('wood', '#5a3a28')); s.solid(-.3, -.18, .3, .18, .8)
        papers(s, 0, .78, 0, 5, .12); bookpile(s, -.15, .78, 0, 3)
        with s.at(.15, .78, 0): plant(s, 'spider', .6)
    fill(s, 0, 2.2, 0, .4, 8); fill(s, 0, 2.0, .5, .3, 8, 1)

    # ---------------------------------------------------------------- porch outside the front door
    with fine(s):
        s.m('concrete', '#a8a094'); bx(s, -1.8, -.2, 2.96, 1.2, -.02, 4.6)
        for i in range(3): bx(s, -1.2, -.8, 4.6 + i * .32, .6, -.2 - i * .18, 4.92 + i * .32)
        s.m('stucco', '#d8ccb4')
        for x in (-1.8, 1.2): bx(s, x - .12, -.8, 2.96, x + .12, .7, 4.6); bx(s, x - .1, -.8, 4.6, x + .1, .1, 5.6)
    with s.at(-1.8, 0, 2.97):
        s.m('stucco', '#d8ccb4'); wall(s, 3.0, 3.2, [dict(x=1.4, w=.95, h=2.1, y=-.02)], .01)
        s.m('wood', '#5a4030'); bx(s, -.3, 2.7, 0, 3.3, 2.85, 1.9)
        with s.use('lamp', '#e0b070'): s.ball(2.3, 2.0, .1, .09, 8, sy=1.4)
    s.light(.5, 2.0, 3.4, '#ffb870', .6, 5, bake=.3)
    for x, z, k, sc in ((-2.6, 5.2, 'birdofparadise', 1.1), (2.0, 5.4, 'bougainvillea', 1.), (-3, 7.5, 'palm', .8), (3.5, 8, 'oleander', 1), (-6, -2, 'birdofparadise', 1.2), (-7, -4, 'palm', .9), (1, -7, 'oleander', 1.2), (6, -6, 'ficus', .7), (-6.5, 1, 'agave', 1.2)):
        s.tree(k, x, z, sc, -.6, False)
    s.solid(-2.2, 2.96, -1.7, 4.6); s.solid(1.1, 2.96, 1.6, 4.6)
    s.extra['door'] = dict(hinge=[-.875, 0, 2.9], w=.95, h=2.1)

    # ---------------------------------------------------------------- bedroom
    B = Rm(s, 3.16, -3.4, 7.0, 1.8, H)
    B.op('w', -.75, 1.15, 2.25, kind='seg', walk=True, t='arch'); B.op('e', -.75, .95, 2.1, walk=True, t='bd')
    B.op('s', 5.1, 1.5, 1.3, 1.0, t='win'); B.op('n', 6.45, .7, 1.1, 1.2, t='win')
    B.shell(('plaster', '#bfae90'), ('hardwood', '#7a5236'), ('plaster', '#d8ccb4'), B.ops, th=.16, skirt=None, cornice=False)
    for k in 'nsew':
        with B.side(k): skirting(s, B.len(k), B.ops.get(k, []), '#cbbd9e')
    for k, o in B.each('win'): window(s, o, TRIM, 2, 2, light=1.4); blinds(s, o, .7, '#d8c8a8', .55, z=-.05)
    for k, o in B.each('arch'): casing(s, o['x'], o['w'], o['h'], '#d8c8a8', 'plaster', .06, .02, 'seg')
    for k, o in B.each('bd'): casing(s, o['x'], o['w'], o['h'], TRIM)
    with fine(s), s.use('hardwood', '#8a5a38'):
        s.quad((3.0, 0, -.15), (3.16, 0, -.15), (3.16, 0, -1.35), (3.0, 0, -1.35)); s.quad((7.0, 0, -.25), (7.16, 0, -.25), (7.16, 0, -1.25), (7.0, 0, -1.25))
    with s.at(5.0, 0, -3.38): bed(s, 1.55, 2.0, .55, ('early_serape', (.9, .85, .8))); s.solid(-.8, 0, .8, 2.0, .55)
    with B.by('n', 6.3): cabinet(s, .45, .55, .4, ('wood', '#5a3a28'), ('wood', '#6a4a30'), 0, 2); s.solid(-.23, 0, .23, .42, .55)
    tablelamp(s, 6.3, .55, -3.2, .9, '#7a3a2a', '#d8a868', 1.2, 6)
    with B.by('n', 5.0): frame(s, 'posters', 5, 0, 1.85, .6, .8)
    with B.by('w', .85):
        chest(s, 1.2, .95, .48, ('wood', '#6a4a30'), 4); s.solid(-.6, 0, .6, .5, 1)
        mirror(s, 0, 1.65, .8, .9, '#5a3a28', 'wood')
        bookpile(s, -.35, .98, .25, 3); can(s, .3, .98, .3);
        with s.use('ceramic', '#5a7a8a'): s.lathe([(0, 0), (.06, 0), (.1, .05), (0, .02)], 10, .05, .98, .25)
    with B.by('e', -2.45):
        # wardrobe with louvred doors
        with fine(s):
            with s.use('paint', '#cfc2a4'):
                bx(s, -.8, 0, 0, .8, 2.3, .55, skip='bd')
                for sx in (-1, 1):
                    for i in range(18): qb(s, sx * .4 - .32, .2 + i * .11, .55, sx * .4 + .32, .26 + i * .11, .57, 'b')
            with s.use('gold', '#a88848'):
                for sx in (-1, 1): s.ball(sx * .05, 1.1, .59, .02, 6)
        s.solid(-.8, 0, .8, .58, 2.3)
    with B.by('e', .9): pic(s, 'posters', 2, 0, 1.6, .6, .8, .012)
    with s.at(6.5, 0, 1.3, ry=-2.4): woodchair(s, '#5a4a3a'); s.solid(-.22, -.22, .22, .22, .5)
    with s.at(6.5, .46, 1.3), s.use('cloth', '#4a5a7a'): PR.heapof(s, 0, .08, 0, .45, .18, .4, seed=8)
    rug(s, 5.0, .5, 1.2, 1.7, 1, PI / 2)
    clutter(s, 6.0, .3, 6.6, .7, 2, ('cloth',))
    dome(s, 5.1, H, .3, .16, p=.5, rng=6); fill(s, 5, 2, 0, .5, 6); fill(s, 5, 2, 0, .3, 6, 1)

    bathroom(s)
    s.solid(3.16, 1.8, 10.2, 4.4); s.solid(1.6, 2.96, 3.16, 4.4); s.solid(-3.2, 2.96, -2.2, 4.4); s.solid(7.0, -3.4, 10.2, -2.65); s.solid(7.16, 1.05, 10.2, 1.8)

    # ---------------------------------------------------------------- switchable dressing
    with s.part('tidy'), fine(s):
        with s.at(-1.9, 0, 2.3, ry=2.6): woodchair(s, '#3a4a5a', ('early_serape', None), 'paint')
        flatpic(s, 'misc', 'news', -2.3, .47, -1.75, .3, .38, .6)
        bottle(s, -.95, 1.05, -3.0, 2); tumbler(s, -1.95, 1.05, -2.98, '#c8a880')
        with s.at(-2.9, .7, -.05, ry=E): bookpile(s, 0, 0, 0, 3)
    with s.part('wreck'), fine(s):
        clutter(s, -2.4, -2.4, 1.8, 2.4, 60, ('paper', 'paper', 'paper', 'can', 'book', 'cloth', 'record', 'book', 'box'))
        clutter(s, 3.9, -1.2, 6.6, 1.5, 30, ('paper', 'cloth', 'cloth', 'book'))
        with s.at(1.3, .3, 1.9, ry=.6), s.use('hide', '#6a4a30'), s.at(rz=PI / 2): s.lathe([(0, -.2), (.26, -.2), (.28, 0), (.26, .18), (0, .2)], 16)
        with s.at(-1.7, .22, 1.9, ry=1, rx=-PI / 2): woodchair(s, '#3a4a5a', None, 'paint')
        PR.pillowform(s.m('tweed', '#8a6a4a'), .6, .1, -1.9, .8, .18, .6, ry=.5, seed=3)
        PR.pillowform(s.m('corduroy', '#7d8a5c'), -1.3, .1, -.6, .7, .18, .6, ry=1.1, seed=4)
        with s.use('fleece', '#f0ece4'):
            for i in range(24): s.ball(min(1.95, r.gauss(1.6, .4)) if i < 12 else r.gauss(-1.6, .35), .03, r.gauss(1.2, .6) if i < 12 else r.gauss(-1.4, .35), r.uniform(.03, .07), 6, sy=.6)
            for i in range(10): s.ball(2.4 + r.uniform(-.2, .2), .47, 1.35 + r.uniform(-.7, .7), .06, 6, sy=.6)
        with s.use('matte', '#1a1410'):
            for i in range(4):
                with s.at(2.4, .465, .8 + i * .35, ry=r.uniform(-.5, .5)): qb(s, -.18, 0, -.012, .18, .004, .012)
        for i, (x, z) in enumerate(((.9, -2.4), (1.7, -2.3), (-.2, -2.6), (4.1, .5), (4.2, 1.3))):  # drawers pulled out and dumped
            with s.at(x, 0, z, ry=r.uniform(0, 3)), s.use('wood', '#6a4a30'):
                qb(s, -.25, 0, -.2, .25, .02, .2)
                for a in ((-.25, -.2, .25, -.18), (-.25, .18, .25, .2), (-.25, -.2, -.23, .2), (.23, -.2, .25, .2)): qb(s, a[0], 0, a[1], a[2], .14, a[3])
        for i in range(4):
            with s.at(r.uniform(-2.2, -.8), .04, r.uniform(-2.7, -2.3), ry=r.uniform(0, 6), rz=PI / 2): bottle(s, 0, 0, 0, i)
        flatpic(s, 'posters', 6, -2.5, .025, .1, .55, .73, .4)
        with s.at(4.8, .58, -2.3), s.use('linen', '#d8d0c0'): PR.heapof(s, 0, .05, 0, 1.0, .25, .8, seed=12, ry=.4)
    with s.part('holes'), fine(s):
        for x, ry, z in ((2.99, W_, -.0), (2.99, W_, -1.5), (3.17, E, -.0), (3.17, E, -1.5), (6.99, W_, -.1), (6.99, W_, -1.4), (7.185, E, -.1)):
            with s.at(x, 0, z, ry=ry):
                pic(s, 'cut', 'hole', 0, 1.5 + r.uniform(-.25, .25), .4, .5, .01)
                with s.use('plaster', '#d8ccb4'):
                    for i in range(6): s.ball(r.uniform(-.2, .2), .015, r.uniform(.05, .4), r.uniform(.015, .04), 5, sy=.5)

    with s.part('brace'), fine(s):
        with s.use('oak', '#c8a878'):
            bx(s, -.95, 0, 2.62, .15, .09, 2.72); bx(s, -.5, 0, 2.25, -.4, .05, 2.62)
            with s.at(-1.2, 0, 2.2, ry=.5): bx(s, -.4, 0, -.045, .4, .04, .045)
        with s.use('metal', '#888888'):
            for i in range(6): s.cyl(-.85 + i * .18, .09, 2.67, .006, .02, 5)
            for i in range(8):
                with s.at(-.1 + r.uniform(-.3, .3), .004, 2.2 + r.uniform(-.2, .2), ry=r.uniform(0, 3)): s.rod((0, 0, 0), (.07, 0, 0), .003, 3)

    # ---------------------------------------------------------------- anchors and cameras
    A_ = dict(ANCHORS['bungalow'])
    A_.update(start=(-.4, 2.0, N), door=(-.4, 2.25, N), outside=(-.4, 3.9, N), mid=(-.1, .3, N), rug=(-.1, .3, N),
              rugside=(1.35, .6, W_), rugside2=(-1.5, -.1, E), chair=(cx, cz, cry), sofa=(2.42, .9, W_), sofa2=(2.42, 1.8, W_),
              bar=(-1.5, -2.5, N), phone=(.1, -2.55, N), machine=(-.4, -2.55, N), kitchen=(1.3, -2.35, N), tv=(-2.2, .9, E), window=(1.3, 2.3, S_),
              hall=(3.08, -.75, E), bedroom=(4.8, .1, E), bed=(4.62, -2.3, S_), bed2=(5.38, -2.3, S_), bedside=to(6.1, -1.0, 5.2, -2.2),
              bathdoor=(7.08, -.75, E), bath=(8.2, .2 + BZ, E), toilet=(9.2, -.55 + BZ, N), toiletback=(9.2, -.8 + BZ, S_),
              tub=(8.45, 1.52 + BZ, E, .12), tubside=(8.7, .6 + BZ, S_), tubside2=to(7.9, .5 + BZ, 8.5, 1.5 + BZ), tubside3=to(9.6, .6 + BZ, 8.6, 1.5 + BZ), brace=(-.4, 1.95, S_),
              # extras of my own
              glass=(-1.55, -3.0, N, 1.05), poster=(-1.6, -2.3, N), plant=to(-1.6, -2.2, -2.75, -2.95), records=(-2.4, 2.1, W_),
              bedfoot=(5.0, -.95, N), dresser=(4.1, .85, W_), sink=(8.0, -.85 + BZ, N), lie=(-.1, .3, 0.), entry=(3.7, -.75, E))
    contract(s, A_)
    cam(s, 'wide', (-1.6, 2.1, 2.6), (.5, .8, -1.6), 64)
    cam(s, 'overhead', (-.1, 4.0, .31), (-.1, 0, .3), 50)
    cam(s, 'bathwide', (7.6, 1.9, -1.0 + BZ), (9.2, .6, 1.3 + BZ), 68)
    cam(s, 'doorway', (9.8, 1.2, -.75), (0, 1.2, -.75), 50)
    cam(s, 'brace', (.5, .35, 1.6), (-.4, .15, 2.7), 50)
    cam(s, 'high', (1.6, 2.75, 2.6), (-.8, .3, -1.0), 64)
    cam(s, 'bar', (-.2, 1.6, -1.5), (-1.6, 1.4, -3.2), 50)
    cam(s, 'stoop', (-.3, 1.75, 2.4), (-.4, 1.45, 3.9), 50)
    cam(s, 'toilet', (8.1, 1.0, .1 + BZ), (9.2, .6, -1.1 + BZ), 50)
    cam(s, 'bed', (5.0, 1.9, .2), (5.0, .7, -2.5), 55)
    cam(s, 'tub', (10.0, 1.25, 1.5 + BZ), (8.2, .8, 1.5 + BZ), 55)
    dress_with(s, 'acts/early/gfx/home.js')
    return s


def pathlight(s, x, z, light=False):
    with s.at(x, 0, z):
        s.m('metal', '#2a2a28'); s.cyl(0, 0, 0, .02, .5, 6); s.cyl(0, .55, 0, .12, .06, 10, .03)
        s.m('lamp', '#ffc890'); s.cyl(0, .48, 0, .05, .07, 8)
        s.effect('glow', 0, .5, 0, s=1.4, i=.5, night=1, c='#ffb870')
        if light: s.light(0, .8, 0, '#ffb870', .8, 7)


@reg
def court():
    s = land('court', 260, (-80, -9, 80, 27), ('lawn', 'tarmac', 'chaparral', 'drygrass'), 5, 65, grass=.5, view='valley', viewDir=[0, -1], neglect=.5)
    s.shape(lambda x, z: 0 * x); r = s.rng
    RZ = 19.0  # centre of the street; kerb at z = 13
    LA.street(s, [(-130, RZ), (130, RZ)], 12, 1.8, 2, verge=1.3, centre='dash', red=[(130 + 14, 130 + 20, -1)], drives=[(130 + 52, -1, 4), (130 - 40, -1, 4), (130 + 10, 1, 4)])
    s.meta.setdefault('nograss', []).extend([[-130, 9.6, 130, 28.4]])
    WALK = 9.7
    # the walk up the middle of the court
    s.m('sidewalk', '#b8b0a0'); s.box(-.8, -.1, -6.5, .8, .06, WALK + .1, skip='d')
    s.meta['nograss'].append([-.9, -7, .9, WALK])
    # the Dude's bungalow at the head of the court
    with s.on(0, -11.6, 0): LA.bungalow(s, 9, 8, wall='#d8c8a8', style='spanish', doorx=0, flat=False, porch=False, door='#cfc4a8', lit=True, light=True, seed=4)
    s.m('concrete', '#a8a094'); s.box(-1.3, -.2, -7.6, 1.3, .3, -6.6, skip='d'); s.floor(-1.3, -7.6, 1.3, -6.6, .3)
    s.m('stucco', '#d8c8a8')
    for sx in (-1, 1): s.box(sx * 1.3 - .12, -.2, -7.6, sx * 1.3 + .12, .85, -6.2)
    LA.lettering(s, '609', -.85, 2.0, -7.57, 0, .4, .16, '#d8c8a8', '#3a2a20', 'plain', False)
    with s.at(-.95, .3, -7.2): plant(s, 'fern', 1.2)
    s.prop('early_monobloc', 2.2, 0, -6.9, .3)
    # neighbours down both sides
    homes = [(1, -2.5, 'spanish', '#c8c0b0', 7), (-1, -2.0, 'spanish', '#d8b8a0', 8), (1, 5.6, 'craftsman', '#8a9aa4', 9), (-1, 5.8, 'spanish', '#b8c4c4', 12)]
    for sx, z, st, c, sd in homes:
        x = sx * 9.3
        with s.on(x, z, -sx * PI / 2): d = LA.bungalow(s, 7, 7.4, wall=c, style=st, doorx=0, lit=.6, light=(sd == 7), seed=sd, porch=st != 'spanish')['door']
        s.m('sidewalk', '#b8b0a0'); s.box(min(sx * .8, d[0]), -.1, d[2] - .55, max(sx * .8, d[0]), .05, d[2] + .55, skip='d')
        s.meta['nograss'].append([min(sx * .8, d[0]), d[2] - .6, max(sx * .8, d[0]), d[2] + .6])
        if sd == 7: marty = d
    # planting: lush and a little overgrown
    s.paint('drygrass', .5 * sstep(.5, .7, fbm(s.X, s.Z, .15, 3, 2))); s.paint('chaparral', .6 * sstep(4.2, 5.2, np.abs(s.X)) * (1 - sstep(9, 10, s.Z)))
    kinds = ['birdofparadise', 'agave', 'birdofparadise', 'oleander', 'yucca', 'flowers', 'bush']
    for sx in (-1, 1):
        for i, z in enumerate(np.arange(-6.5, 9.3, 1.15)):
            if min(abs(z - h[1]) for h in homes if h[0] == sx) < 1.3: continue
            s.tree(r.choice(kinds), sx * r.uniform(4.3, 5.0), z + r.uniform(-.3, .3), r.uniform(.7, 1.15))
        for z in (-4.5, 1.5, 8.6): s.tree(r.choice(['flowers', 'agave', 'iceplant']), sx * r.uniform(1.5, 2.2), z, r.uniform(.7, 1.0))
        s.tree('palm', sx * 3.4, 1.6 + sx * .4, .85); s.tree('bougainvillea', sx * 5.2, 1.8 if sx > 0 else -6, .9)
        for i in range(3 if sx < 0 else 2): s.tree('birdofparadise', sx * ((2.0 if sx < 0 else 3.2) + i * 1.1), -7.1, 1.0)
        s.tree('fanpalm', sx * 6.5, -9.5, 1.0 + sx * .1)
    s.tree('bougainvillea', -4.8, -7.3, 1.1); s.tree('datepalm', 3.4, -4.8, .7)
    for z in (-4.6, 0, 4, 8): pathlight(s, 1.05 if z in (0, 8) else -1.05, z, z in (-4.6, 4))
    # low wall and gate piers at the street, with the mailboxes
    for sx in (-1, 1):
        LA.blockwall(s, [(sx * 1.6, 9.5), (sx * 13.5, 9.5)], .7, '#d0c4ac', mat='stucco')
        s.m('stucco', '#d0c4ac'); s.cbox(sx * 1.5, 0, 9.5, .5, 1.5, .5, skip='d'); s.m('claytile'); s.cbox(sx * 1.5, 1.5, 9.5, .62, .1, .62)
        s.m('lamp', '#ffd0a0'); s.ball(sx * 1.5, 1.75, 9.5, .14, 10); s.effect('glow', sx * 1.5, 1.75, 9.5, s=2, i=.5, night=1)
        s.solid(sx * 1.5 - .25, 9.25, sx * 1.5 + .25, 9.75, 1.5)
        LA.chainlink(s, [(sx * 13.6, 9.5), (sx * 13.6, -17)], 1.6)
    LA.blockwall(s, [(-13.6, -17), (13.6, -17)], 1.8)
    s.light(0, 2.4, 9.8, '#ffc890', .7, 9)
    with s.at(2.6, 0, 9.3):
        s.m('wood', '#5a4a3a'); s.cbox(0, 0, 0, .1, 1.1, .1)
        for i in range(5):
            s.m('metal', ['#555555', '#7a6a5a', '#3a4a5a'][i % 3]); s.cbox(-.6 + i * .3, 1.1, 0, .26, .3, .3)
    with s.at(-2.4, 0, 3.6):  # birdbath
        s.m('concrete', '#b8b2a6'); s.lathe([(0, 0), (.25, 0), (.22, .08), (.1, .15), (.08, .6), (.14, .68), (.4, .78), (.42, .84), (.37, .84), (.1, .76), (0, .75)], 16)
        s.m('gloss', '#3a4a50'); s.lathe([(.33, .81), (0, .81)], 16); s.post(0, 0, .3, .8)
    s.prop('early_gnome', 2.6, 0, 3.4, -.6, .8)
    s.put('early_trashcan', 14.8, 8.6, 0); s.put('early_trashbag', 16.2, 8.8, 1)
    # the rest of the block
    for i, x in enumerate((23, 38, 54, 70, 86, 104, -23, -38, -55, -71, -88, -105)):
        st = ['spanish', 'ranch', 'craftsman', 'spanish'][i % 4]
        if i in (2, 9):
            with s.on(x, -2, 0): LA.apartments(s, 14, 14, 2, seed=i, lit=.5)
        elif i == 1:  # the long low block behind the Beetle
            with s.on(x, 0, 0): LA.warehouse(s, 14, 12, 4.2, wall='#c8c0b0', mat='stucco', docks=0, saw=False, lit=.5, seed=3)
        else:
            with s.on(x, -1 - (i % 3), 0): LA.bungalow(s, 11 if st == 'ranch' else 9, 10, style=st, seed=20 + i, drive=6, lit=.4)
        if i % 2: LA.picket(s, [(x - 6, 9.4), (x - 1, 9.4)], .9)
        s.tree(r.choice(['ficus', 'jacaranda', 'palm', 'datepalm']), x + 5, 7.5, r.uniform(.6, .9))
    for i, x in enumerate(range(-104, 110, 16)):
        st = ['ranch', 'spanish', 'craftsman'][i % 3]
        if i % 5 == 2:
            with s.on(x, 40, PI): LA.apartments(s, 14, 14, 2 + i % 2, seed=40 + i, style='spanish' if i % 2 else 'dingbat', lit=.5)
        else:
            with s.on(x, 38 + i % 2, PI): LA.bungalow(s, 12 if st == 'ranch' else 9.5, 10, style=st, seed=60 + i, drive=5, lit=.4)
        s.tree(r.choice(['ficus', 'palm', 'jacaranda', 'oleander']), x - 5, 30.5, r.uniform(.7, 1.0))
    for i in range(10):
        with s.on(-100 + i * 22, -34, 0): LA.bungalow(s, 10, 10, style=['spanish', 'ranch'][i % 2], seed=90 + i, lod=1, drive=0)
    # palms and lamps along the kerb
    for x in range(-110, 120, 13):
        if abs(x) > 5 and abs(x - 32) > 4 and abs(x + 40) > 3 and abs(x - 52) > 3: s.tree('fanpalm', x + 3, 12.2, r.uniform(.9, 1.25), .13)
        s.tree('fanpalm', x + 8, 25.8, r.uniform(.9, 1.25), .13)
    for x in (-62, -30, -12, 16, 36, 66): LA.lamppost(s, x, 12.5, 0, 7.5, True, '#ffb070')
    for x in (-45, 0, 50): LA.lamppost(s, x, 25.5, PI, 7.5, x == 0, '#ffb070')
    LA.wires(s, [(x, 26.2) for x in range(-120, 130, 34)], 11)
    LA.hydrant(s, 18, 12.3); LA.streetsign(s, -70, 12.4, 0, 'Venezia Av', '6th Av'); LA.stopsign(s, 76, 12.4, -PI / 2)
    LA.parked(s, [(x, 14.3, E) for x in (-60, -48, -33, -22, 22, 46, 60, 70)] + [(x, 23.7, W_) for x in (-55, -36, -20, -6, 14, 27, 41, 58, 72)], fill=.75)
    A_ = dict(ANCHORS['court'])
    A_.update(start=(0, 10.6, N), door=(0, -6.9, N, .3), stoop=(0, -5.6, S_), walk=(0, 2, N), marty=(marty[0] - 1.6, marty[2], E),
              curb=(0, 11.2, S_), car=(4.5, 14.4, E), car2=(-8, 14.4, E), far=(32, 14.4, W_), farside=(32, 12.9, S_),
              away=(-78, 20.8, W_), arrive=(78, 17.2, W_), road=(0, 19, E), birdbath=to(-1.2, 3.6, -2.4, 3.6), gnome=to(1.3, 3.4, 2.6, 3.4), mail=to(2.6, 8.4, 2.6, 9.3))
    contract(s, A_)
    cam(s, 'wide', (.8, 2.6, 12.0), (0, 1.3, -4), 58)
    cam(s, 'street', (-6, 1.6, 16.5), (30, 1.5, 14.5), 45)
    cam(s, 'door', (1.2, 1.5, -1.5), (0, 1.4, -7), 50)
    cam(s, 'far', (27, 1.5, 11.5), (32, 1.1, 14), 45)
    return s
