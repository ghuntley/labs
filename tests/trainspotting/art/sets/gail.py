"""The Houstons' house on a Sunday morning: Gail's floral bedroom to the west and a spotless kitchen-diner to the east."""
from _north import *
import os, sys, importlib.util
_sp = importlib.util.spec_from_file_location('mates_pack', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'packs', 'mates.py'))
MP = importlib.util.module_from_spec(_sp); _sp.loader.exec_module(MP)

PALE, FLORAL = ('plaster', '#c8d0c4'), ('wallpaper3', None)
PINE = ('wood', '#b08858')


def cane(s):
    """A bentwood chair with a cane back."""
    s.m('wood', '#6a3a20')
    for sx in (-.19, .19):
        s.rod((sx, 0, .19), (sx, .45, .17), .016, 6); s.tube([(sx, 0, -.22), (sx, .45, -.17), (sx * .95, .8, -.22), (sx * .5, .95, -.24), (0, .97, -.24)], .016, 6)
    s.cyl(0, .43, 0, .21, .04, 16)
    s.m('velvet', '#8a6a50'); s.cyl(0, .47, 0, .19, .03, 16)
    s.m('thatch', '#c8a870')
    with s.at(0, .72, -.215, rx=-.1): s.ball(0, 0, 0, .17, 12, sy=1.2, sz=.06)


def cup(s, x, y, z):
    s.m('ceramic', '#f0eee8'); s.lathe([(0, 0), (.05, 0), (.07, .012), (0, .006)], 12, x, y, z)
    s.lathe([(0, .008), (.025, .008), (.042, .07), (.038, .07), (.035, .055)], 12, x, y, z)
    s.tube([(x + .04, y + .06, z), (x + .065, y + .055, z), (x + .06, y + .03, z), (x + .032, y + .025, z)], .005, 4)
    s.m('shine', '#8a5a30'); s.lathe([(.036, .058), (0, .058)], 12, x, y, z)


def juice(s, x, y, z):
    s.m('shine', '#e89a18'); s.lathe([(0, 0), (.028, 0), (.033, .09), (0, .09)], 10, x, y, z)
    s.m('clear'); s.lathe([(.034, .09), (.036, .12)], 10, x, y, z)


def sauce(s, x, y, z, c):
    s.m('shine', c); s.lathe([(0, 0), (.03, 0), (.032, .13), (.014, .18), (.013, .21)], 10, x, y, z)
    s.m('matte', '#e8e0c8'); s.cyl(x, y + .04, z, .033, .07, 10, caps=False); s.m('plastic', '#e8e8e0'); s.cyl(x, y + .21, z, .016, .025, 8)


def breakfast(s, x, y, z):
    """Everything on the table."""
    with s.at(x, y, z):
        for i, (px, pz, ry) in enumerate(((0, .38, PI), (0, -.38, 0), (.38, 0, -PI / 2), (-.38, 0, PI / 2))):
            s.m('thatch', '#b89868'); s.cyl(px, 0, pz, .18, .005, 14)
            if i < 3: MP._fryup(s, px, .005, pz, ry + PI, 40, i + 2)
            with s.at(px, .005, pz, ry=ry):
                s.m('chrome', '#c0c0c0'); s.cbox(-.16, 0, 0, .015, .005, .18, bev=-1); s.cbox(.16, 0, 0, .015, .005, .19, bev=-1)
        for px, pz in ((.3, .3), (-.3, -.3), (.32, -.28)): cup(s, px, 0, pz)
        for px, pz in ((-.3, .3), (.18, .2), (-.2, -.18)): juice(s, px, 0, pz)
        sauce(s, -.12, 0, .12, '#a01810'); sauce(s, -.18, 0, .06, '#4a2010')
        # teapot
        with s.at(.12, 0, -.1, ry=.6):
            s.m('ceramic', '#f0eee8'); s.lathe([(0, 0), (.06, 0), (.09, .07), (.07, .14), (.05, .15), (.02, .17), (0, .18)], 8, smooth=False)
            s.tube([(.08, .06, 0), (.13, .1, 0), (.15, .15, 0)], [.02, .014, .01], 6); s.tube([(-.08, .12, 0), (-.13, .11, 0), (-.13, .05, 0), (-.08, .04, 0)], .01, 5)
        # toast rack
        with s.at(.1, 0, .1, ry=.3):
            s.m('chrome', '#c0c0c0'); s.cbox(0, 0, 0, .14, .01, .1, bev=-1)
            for i in range(4):
                with s.at(-.045 + i * .03, .01, 0, rz=.1): s.m('matte', '#a8682a'); s.cbox(0, 0, 0, .014, .1, .1, bev=-1)
        # milk jug, sugar, butter
        s.m('ceramic', '#f0eee8'); s.lathe([(0, 0), (.04, 0), (.05, .06), (.035, .11), (.04, .13), (0, .1)], 10, -.05, 0, -.16)
        s.lathe([(0, 0), (.04, 0), (.06, .05), (.055, .05), (0, .04)], 10, .22, 0, -.02)
        s.m('ceramic', '#f0eee8'); s.cbox(-.02, 0, .2, .14, .015, .1, bev=-1); s.m('wax', '#f0d880'); s.cbox(-.02, .015, .2, .09, .035, .06, bev=-1)
        # a posy in the middle
        s.m('ceramic', '#d8d0c0'); s.lathe([(0, 0), (.04, 0), (.05, .08), (.03, .13)], 10)
        r = random.Random(4)
        for i in range(16):
            a, d = r.uniform(0, 6.3), r.uniform(0, .09); s.m('matte', r.choice(['#e86010', '#f0a020', '#d83010', '#3a6a2a'])); s.ball(math.cos(a) * d, .16 + r.uniform(0, .08), math.sin(a) * d, .03, 6)


def nets(s, w, y, h):
    s.m('cloth', '#e8e8e0')
    for k in (-1, 1): drape(s, min(k * w / 2, k * w * .28), max(k * w / 2, k * w * .28), y, y + h, '#ecebe4', 'cloth', .03, depth=.02)


def build():
    Wd, Dp, H = 10.4, 5.6, 2.7
    ops = {'w': [W(.9, 1.3, 1.4, .9)], 'n': [W(3.7, .6, 1.0, 1.15, curtain=None)], 'e': [W(.6, 1.6, 1.6, .7)], 's': [D_(.1, .95, 2.1, '#5a3a28', 'wood')]}
    s = interior('gail', Wd, Dp, H, {'w': FLORAL, 'n': PALE, 'e': PALE, 's': PALE}, ('tweed', '#8a7a68'), ops, 'upper', neglect=.08, ceil=('plaster', '#dcdcd4'),
                 cornice=False, skirt='#e4e2da', curtain='#8a8a98', light=1.8, rng=8, fit=dict(frame='#ecebe4', cols=2, rows=2), seed=91)
    s.meta['sun'] = [24, 110]
    r = s.rng
    X = -1.0
    partition(s, (X, -2.8), (X, 2.8), H, FLORAL, [(3.6, 1.0, 2.1)], skirt='#e4e2da', mat2=PALE)
    # paper the bedroom side
    s.m(*FLORAL); s.quad((-5.2, .2, -2.79), (X, .2, -2.79), (X, H, -2.79), (-5.2, H, -2.79), sub=.6); s.quad((X, .2, 2.79), (-5.2, .2, 2.79), (-5.2, H, 2.79), (X, H, 2.79), sub=.6)
    s.m('tweed', '#9a8490'); ground(s, -5.2, -2.8, X, 2.8, .006, sub=.6)

    # ---- bedroom
    bx_, bz = -3.4, -1.65
    with s.at(bx_, 0, bz):
        w, L = 1.35, 2.0
        s.m('paint', '#e8e4dc'); s.cbox(0, .12, 0, w + .06, .2, L + .06); rc(s, 0, .1, -L / 2 - .05, w + .1, 1.0, .06, .02)
        for sx in (-1, 1):
            for sz in (-1, 1): s.cbox(sx * (w / 2 - .03), 0, sz * (L / 2 - .03), .06, .12, .06)
        s.m('cloth', '#e8dcd8'); rc(s, 0, .3, 0, w, .2, L, .05, 2)
        for i in (-1, 1): cushion(s, i * .33, .48, -L / 2 + .27, .62, .16, .42, '#f0e8e8')
        for i in range(6):
            a = i * PI / 3; s.m('matte', '#d06080'); s.ball(.33 + .022 * math.cos(a), .622, -L / 2 + .27 + .022 * math.sin(a), .014, 6, sy=.3)
        s.m('matte', '#e0b030'); s.ball(.33, .625, -L / 2 + .27, .012, 6, sy=.4)
        with s.at(0, 0, -L / 2 - .02): stain(s, 'spill', -.25, .95, .25, None, .6)
        s.solid(-w / 2, -L / 2, w / 2, L / 2, .6)
    s.prop('n_bedding', bx_, 0, bz, 0, tag='bedding', solid=False)
    A(s, 'bed', bx_, bz + .1, ry=S_); A(s, 'bedside', bx_ + .62, bz + .4, ry=E); A(s, 'bedfoot', bx_, bz + 1.45, ry=N); A(s, 'pillow', bx_ + 1.05, bz - .2, ry=W_)
    with s.at(-4.6, 0, -2.5):
        drawers(s, .5, .55, .42, 2, ('paint', '#e8e4dc'))
        with s.at(0, .58, 0): tablelamp(s, '#e8c8c0', '#c8a0b0', lit=False)
    with s.at(-2.2, 0, -2.5):
        drawers(s, .5, .55, .42, 2, ('paint', '#e8e4dc'))
        s.m('plastic', '#c8c8c0'); s.cbox(0, .58, 0, .18, .08, .1); s.m('glow', '#c02010'); flat(s, -.05, .6, .05, .64, .052)
    with s.at(-1.35, 0, 2.1, ry=W_): wardrobe(s, 1.1, 2.0, .58, ('paint', '#e8e4dc'))
    with s.at(-3.4, 0, 2.55, ry=N):
        drawers(s, 1.1, .8, .45, 3, PINE)
        with s.at(0, 0, -.2): mirror(s, 0, 1.35, .6, .8, ('paint', '#e8e4dc'))
        for i in range(6): bottle(s, -.4 + i * .15, .83, .05, r.choice(BRIGHT), h=.12, r=.025, square=i % 2 == 0)
    with wallat(s, 'n', bx_): framed(s, 'flowers', 0, 1.75, .6, fc='#c8b080')
    with s.at(X - .06, 0, -1.0, ry=W_): art(s, 'band', 0, 1.6, .8)
    with wallat(s, 's', -4.6): framed(s, 'sunset', 0, 1.6, .6, fc='#c8b080')
    with s.at(-4.7, 0, 2.2, ry=2.4):
        chair(s, '#e8e4dc', '#c8a0b0', 'paint'); heap(s, 0, .48, 0, .4, .15, .35, ('#3a4a6a', '#8a7a60'), 3)
    rug(s, -2.2, .6, 1.2, 1.6, 0, 'fleece', '#d8c8c0')
    # a teddy on the shelf
    with wallat(s, 'w', -1.6):
        s.m('paint', '#e8e4dc'); s.box(-.5, 1.5, 0, .5, 1.53, .22)
        s.m('fleece', '#a87848'); s.ball(-.2, 1.63, .11, .1, 10); s.ball(-.2, 1.78, .11, .075, 10); s.ball(-.26, 1.84, .11, .03, 6); s.ball(-.14, 1.84, .11, .03, 6)
        for i in range(5): s.m('matte', BRIGHT[i]); s.cbox(.1 + i * .05, 1.53, .1, .04, .2, .14, bev=-1)
    shade(s, -3.1, 2.3, 0, H, '#e0c0c0', .5, 6, '#ffe0d0', 'ball', .18)
    A(s, 'start', -2.2, .4, ry=E); A(s, 'window', -4.6, .9, ry=W_); A(s, 'door', X - .5, .8, ry=E)

    # ---- hall end
    with s.at(-.1, 0, 2.3): s.m('thatch', '#8a6a40'); ground(s, .0 - .3, -.1, .7, .4, .01)
    with wallat(s, 's', 1.3):
        s.m('wood', '#6a4a30'); s.box(-.4, 1.7, 0, .4, 1.8, .03)
        for i, c in enumerate(('#5a4a3a', '#2a3a4a', '#8a2a2a')): s.m('cloth', c); heapof(s, -.25 + i * .25, 1.3, .1, .3, .9, .16, seed=i + 5, sq=.6)
    A(s, 'front', .1, 2.2, ry=S_)
    with s.at(X + .06, 0, -.6, ry=E): framed(s, 'cottage', 0, 1.6, .5, fc='#8a6a40'); clock(s, .9, 1.9, .14)
    A(s, 'hall', -.4, .8, ry=E); A(s, 'spud', .5, .5, ry=E); A(s, 'tug1', .4, 1.0, ry=E); A(s, 'tug2', 1.6, 1.0, ry=W_)

    # ---- kitchen run along the north wall
    with wallat(s, 'n', 2.2):
        units(s, 4.8, '#d8d0b8', ('formica', '#8a8478'), sink=6, cooker=2)
        s.m('ceramic', '#c8d0c0'); flat(s, -2.4, .91, 2.4, 1.45, .005)
        with s.at(-1.9, .91, .3): kettle(s, '#e8e4dc')
        s.m('chrome', '#c0c0c0'); rc(s, -.1, .91, .3, .26, .18, .16, .03)
        for i in range(3): s.m('ceramic', ['#c8a060', '#a8c0a0', '#c8a0a0'][i]); s.cyl(.5 + i * .16, .91, .15, .06, .16 - i * .02, 10)
        s.m('metal', '#222222'); s.cyl(-1.03, .935, .42, .12, .04, 12)
    with s.at(-.55, 0, -2.45): fridge(s, '#e8e4dc')
    with s.at(4.9, 0, -1.7, ry=W_):  # washing machine
        s.m('gloss', '#eceae4'); rc(s, 0, 0, 0, .6, .85, .58, .02); s.m('chrome', '#aaaaaa'); disc(s, 0, .42, .292, .2, 18); s.m('shine', '#20262a'); disc(s, 0, .42, .295, .15, 16)
        s.m('plastic', '#888888'); flat(s, -.28, .72, .28, .82, .292); s.solid(-.3, -.3, .3, .3, .9)
    A(s, 'cooker', 1.3, -1.8, ry=N); A(s, 'washer', 4.2, -1.4, ry=E)

    # ---- the table
    tx, tz = 3.0, .6
    s.m('wood', '#4a2a18'); s.lathe([(0, .72), (.62, .72), (.63, .75), (.62, .76), (0, .76)], 28, tx, 0, tz, smooth=False)
    s.lathe([(.35, 0), (.33, .05), (.08, .12), (.06, .6), (.2, .72)], 12, tx, 0, tz); s.post(tx, tz, .6, .8)
    breakfast(s, tx, .76, tz)
    for i, a in enumerate((0, PI / 2, PI, -PI / 2)):
        cx, cz = tx + math.sin(a) * .92, tz + math.cos(a) * .92
        with s.at(cx, 0, cz, ry=a + PI): cane(s)
        A(s, f't{i}', cx, cz, ry=a + PI)
    A(s, 'table', tx, tz, y=.76)
    s.prop('n_fryup', tx - .38, .765, tz, PI / 2, solid=False)
    with wallat(s, 's', 3.2): framed(s, 'harbour', 0, 1.75, 1.3, frame='gold', fc='#b08a40')
    with s.at(3.2, 0, 2.55, ry=N):
        cabinet(s, 1.4, .8, .42, ('wood', '#5a3420'), 3)
        s.m('ceramic', '#3a5a8a'); s.lathe([(0, .825), (.06, .825), (.1, .95), (.05, 1.1)], 12, .4)
        with s.at(-.4, .825, 0): phone(s, '#e8e4dc')
    with s.at(4.8, 0, 2.3): plant(s, 1.8, '#3a6a2a', '#e0dcd0')
    with s.at(4.8, 0, -.8): plant(s, 1.3)
    with wallat(s, 'e', .6): nets(s, 1.6, .7, 1.6); radiator(s, 1.2, .45)
    with wallat(s, 'e', 2.1): clock(s, 0, 1.9, .15, '#f0ece0', '#3a3a3a')
    shade(s, tx, 2.25, tz, H, '#d8c8a8', .6, 7, '#fff0d8', 'drum', .25)
    s.light(1.5, 2.2, 0, '#f0f4ff', .8, 8, 'fill', ch=0); s.light(-3, 2.2, 0, '#fff0f0', .7, 6, 'fill', ch=0)
    s.effect('shaft', 5.1, 1.8, .6, d=[-1, -.4, .1], len=4, w=1.3, i=.05, c='#fff0e0'); s.effect('motes', 3.5, 0, .6, r=1.5)
    s.prop('n_mess', 1.3, 0, .9, .4, tag='mess', solid=False); s.prop('n_mess', 2.0, 0, -.6, 2, .7, tag='mess', solid=False)
    A(s, 'mid', 1.0, -.4, ry=E); A(s, 'mid2', 1.8, -.4, ry=W_)
    for i in range(6):
        a = i / 6 * 2 * PI; A(s, f's{i}', .6 + math.sin(a) * .8, -.2 + math.cos(a) * .8, .6, -.2)
    return planned(s)
