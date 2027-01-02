"""Somebody's tidy flat on the afternoon it is burgled: blinds drawn, a lit close beyond the front door,
and a kitchen through the arch at the north end."""
from _north import *

PAPER, CREAM = ('wallpaper', (.62, .6, .58)), ('plaster', '#c8c0a0')
TEAK = ('wood', '#7a4a2a')
KITCH = '#c8b48a'


def freezer(s):
    """A tall fridge-freezer standing open, frost in the upper box. The joint sits at y=1.2."""
    w, h, d, c = .66, 1.75, .64, '#e4e0d4'
    s.m('gloss', c)
    s.cbox(0, 0, -d / 2 + .03, w, h, .06); s.cbox(0, h - .05, 0, w, .05, d); s.cbox(0, 0, 0, w, .1, d); s.cbox(0, 1.0, 0, w, .06, d)
    for k in (-1, 1): s.cbox(k * (w / 2 - .025), 0, 0, .05, h, d)
    s.m('glow', '#7a8488'); flat(s, -w / 2 + .05, .12, w / 2 - .05, .98, -d / 2 + .065)
    s.m('matte', '#dce8f0'); flat(s, -w / 2 + .05, 1.06, w / 2 - .05, h - .05, -d / 2 + .065)
    r = random.Random(4)
    s.m('matte', '#e8f0f4')
    for i in range(26): s.ball(r.uniform(-.27, .27), r.choice([1.07, 1.45, 1.69]) + r.uniform(-.01, .01), r.uniform(-.25, .25), r.uniform(.02, .05), 5, sy=.4)
    # fridge shelves
    for i, y in enumerate((.38, .68)):
        s.m('chrome', '#cccccc'); s.cbox(0, y, 0, w - .1, .01, .5, bev=-1)
    bottle(s, -.18, .69, -.05, '#e8e8e0', '#2a5a9a', .22, .04); bottle(s, -.08, .69, -.1, '#a01c14', '#e8e0c8', .22, .03)
    s.m('wax', '#e8c860'); s.cbox(.12, .69, .05, .14, .06, .1)
    for i in range(3): s.m('plastic', ['#e8e8e8', '#e08aa0', '#e8c040'][i]); s.cyl(-.15 + i * .1, .39, .1, .035, .08, 8)
    s.m('plastic', '#c8d0d0'); s.cbox(0, .1, 0, .5, .2, .45); s.m('wax', '#6a9a3a'); s.ball(-.1, .3, .05, .08, 8); s.m('wax', '#e87a10'); s.ball(.12, .32, 0, .05, 8)
    # freezer shelf and the peas
    s.m('chrome', '#cccccc'); s.cbox(0, 1.44, 0, w - .1, .012, .52, bev=-1); s.cbox(0, 1.19, 0, w - .1, .01, .52, bev=-1)
    for i in range(5):
        with s.at(-.13 + (i % 2) * .26, 1.455 + (i // 2) * .07, r.uniform(-.05, .05), ry=r.uniform(-.2, .2)):
            s.m('plastic', '#2a7a3a'); rc(s, 0, 0, 0, .22, .065, .28, .025); s.m('plastic', '#e8c020'); ground(s, -.08, -.05, .08, .05, .066)
    for i in range(4):
        s.m('matte', r.choice(['#2a5a9a', '#c83a20', '#e8a020'])); s.cbox(-.18 + i * .12, 1.06, .05, .1, .12, .3, bev=-1)
    # doors flung open
    with s.at(-w / 2, 0, d / 2, ry=-1.75):
        s.m('gloss', c); s.box(0, .08, 0, w, 1.02, .06); s.box(0, 1.04, 0, w, h, .06)
        s.m('plastic', '#d8dcd8')
        for y in (.3, .6, .85): s.box(.06, y, -.08, w - .06, y + .06, 0)
        for i, cc in enumerate(('#c83a20', '#e8c020', '#3a6a2a')): bottle(s, .15 + i * .15, .32, -.04, cc, '#e8e0c8', .2, .03)
        for i in range(4): s.m('gloss', BRIGHT[i]); disc(s, .15 + i * .12, 1.4 + (i % 2) * .15, .062, .025, 8)
    s.solid(-w / 2, -d / 2, w / 2, d / 2, h)


def opendrawer(s, x, y, w=.5, out=.3, c=KITCH):
    s.m('paint', c); s.box(x - w / 2, y, .56 + out, x + w / 2, y + .15, .58 + out)
    s.m('wood', '#c8a878'); s.box(x - w / 2 + .02, y + .01, .5, x + w / 2 - .02, y + .12, .56 + out)
    s.m('matte', '#3a3028'); ground(s, x - w / 2 + .04, .6, x + w / 2 - .04, .54 + out, y + .122)
    s.m('chrome', '#c0c0c0')
    for i in range(6): s.cbox(x - .15 + i * .06, y + .122, .7, .015, .006, .16, bev=-1)


def build():
    Wd, Dp, H = 7.0, 9.0, 2.8
    X, Z = Wd / 2, Dp / 2
    dx = 1.6
    ops = {'w': [W(1.6, 1.8, 1.6, .8)], 'n': [W(1.85, 1.2, 1.1, 1.15)], 's': [dict(c=dx, x=0, w=.98, h=2.12, fit='none', walk=True)], 'e': [D_(2.8, .9, 2.05, '#d8d0b8')]}
    s = interior('burgled', Wd, Dp, H, {'n': CREAM, 'w': PAPER, 'e': PAPER, 's': PAPER}, ('carpet', '#7a5a48'), ops, 'upper', neglect=.35, ceil=('plaster', '#cfc8b8'),
                 cornice=False, skirt='#d8d0b8', light=.9, rng=7, fit=dict(frame='#d8d0c0', cols=2, rows=2), seed=121)
    s.meta['sun'] = [22, 260]; s.meta['vb'] = [[-X, 0, -Z], [X, H, Z + 2.6]]
    r = s.rng
    KZ = -1.2
    partition(s, (-X, KZ), (X, KZ), H, PAPER, [(X + .4, 1.8, 2.2)], skirt='#d8d0b8', mat2=CREAM)
    # paper over the kitchen side of the side walls, lino underfoot
    s.m(*CREAM)
    s.quad((-X + .01, .2, KZ), (-X + .01, .2, -Z), (-X + .01, H, -Z), (-X + .01, H, KZ), sub=.6)
    s.quad((X - .01, .2, -Z), (X - .01, .2, KZ), (X - .01, H, KZ), (X - .01, H, -Z), sub=.6)
    s.m('lino2', (.8, .75, .7)); ground(s, -X, -Z, X, KZ, .006, sub=.6)

    # ---- the close outside the front door
    with s.at(dx, 0, Z):
        s.m('paint', '#d8d0b8'); s.box(-.58, 0, -.03, -.49, 2.2, .02); s.box(.49, 0, -.03, .58, 2.2, .02); s.box(-.58, 2.12, -.03, .58, 2.21, .02)
        s.m('wood', '#c8a878')
        for i in range(6): s.cbox(.5 + r.uniform(-.02, .02), .95 + i * .04, -.02, .03, .05, .05, bev=-1)
        s.m('wood', '#b89870')
        for i in range(10):
            with s.at(r.uniform(-.6, .6), 0, r.uniform(-1.2, -.1), ry=r.uniform(0, 3)): s.cbox(0, 0, 0, r.uniform(.04, .12), .012, .02, bev=-1)
        # hallway of the stair
        s.m('checker', (.6, .55, .5)); ground(s, -1.6, 0, 1.6, 2.6, 0, sub=.5)
        s.m('plaster', '#b8b098'); s.quad((-1.6, H, 0), (1.6, H, 0), (1.6, H, 2.6), (-1.6, H, 2.6), sub=.5)
        with s.at(0, 0, 2.6, ry=PI):
            s.m('wallpaper4', (.8, .75, .6)); s.quad((-1.6, 0, 0), (1.6, 0, 0), (1.6, H, 0), (-1.6, H, 0), sub=.5)
            s.m('paint', '#5a6a4a'); s.box(-1.6, 0, 0, 1.6, 1.2, .02, skip='b')
            s.m('paint', '#2a4a3a'); s.box(.3, 0, .02, 1.2, 2.1, .05, skip='b'); s.m('gold', '#c0a050'); s.ball(.4, 1.0, .08, .03, 8)
        for k in (-1, 1):
            with s.at(k * 1.6, 0, 1.3, ry=-k * PI / 2):
                s.m('wallpaper4', (.8, .75, .6)); s.quad((-1.3, 0, 0), (1.3, 0, 0), (1.3, H, 0), (-1.3, H, 0), sub=.5)
                s.m('paint', '#5a6a4a'); s.box(-1.3, 0, 0, 1.3, 1.2, .02, skip='b')
        s.m('plaster', '#b8b098'); s.quad((.49, 0, .3), (1.6, 0, .3), (1.6, H, .3), (.49, H, .3), sub=0); s.quad((-1.6, 0, .3), (-.49, 0, .3), (-.49, H, .3), (-1.6, H, .3), sub=0)
        s.quad((-.49, 2.12, .3), (.49, 2.12, .3), (.49, H, .3), (-.49, H, .3), sub=0)
        shade(s, 0, 2.4, 1.4, H, '#c8a060', 2.2, 7, '#ffc880', 'bulb')
        s.m('thatch', '#8a6a40'); ground(s, -.4, -.7, .4, -.15, .01)
    A(s, 'hinge', dx - .475, Z + .1, ry=0)
    A(s, 'close', dx, Z + 1.2, ry=N); A(s, 'close2', dx - .6, Z + 1.9, ry=N); A(s, 'close3', dx + .6, Z + 2.0, ry=N)
    A(s, 'door', dx, Z - .5, ry=S_); A(s, 'start', dx, Z - 1.0, ry=N)
    s.solid(dx - .6, Z + .3, dx + .6, Z + .5, 3)

    # ---- living room
    with wallat(s, 'w', 1.6):
        curtains(s, 0, 2.6, 1.8, .5, '#7a3a2a', 'velvet')
        blind(s, 0, .8, 1.8, 1.6, .85, '#c8b898', -.05)
        with s.at(0, 0, .1): radiator(s, 1.4, .5)
    s.effect('shaft', -X, 1.8, 1.6, d=[1, -.45, .2], len=4, w=1.2, i=.06, c='#ffe8c0')
    s.effect('motes', -1.5, 0, 1.5, r=2)
    # fireplace and mantel on the east wall
    with wallat(s, 'e', 1.0):
        s.m(*PAPER); s.box(-1.0, 0, 0, 1.0, H, .3, skip='bdt'); s.solid(-1, 0, 1, .3, 3)
        with s.at(0, 0, .3):
            fireplace(s, 'wood', False, '#6a4a30', 1.5)
            with s.at(0, .03, .3): efire(s, False)
            mirror(s, 0, 1.85, .9, .7, ('gold', '#a08040'))
            for k in (-1, 1):
                s.m('ceramic', '#e8e8f0'); s.lathe([(0, 0), (.04, 0), (.06, .1), (.03, .2), (.04, .25), (0, .24)], 10, k * .62, 1.21, .15)
            for i in range(3):
                with s.at(-.4 + i * .12 if i < 2 else .38, 1.21, .12, ry=.3 - i * .3): s.m('matte', ['#e8c0c8', '#c0d8e8', '#f0e0a0'][i]); s.cbox(0, 0, 0, .1, .14, .01, bev=-1)
    A(s, 'clock', X - .45, 1.0, ry=W_, y=1.21); A(s, 'mantel', X - 1.2, 1.0, ry=E)
    # three-piece suite
    with s.at(-.6, 0, 3.95, ry=PI): sofa(s, 2.1, '#6a4a5a', 'velvet', 3)
    cushion(s, -1.2, .45, 4.05, .42, .14, .42, '#c8a060', rx=1.1, ry=.3); cushion(s, 0, .45, 4.05, .42, .14, .42, '#4a6a6a', rx=1.1, ry=-.3)
    A(s, 'sofa', -.6, 3.1, ry=S_)
    with s.at(-2.7, 0, 3.5, ry=2.5): armchair(s, '#6a4a5a', 'velvet')
    with s.at(-3.1, 0, 2.75): floorlamp(s, '#a08050', True)
    s.light(-3.0, 1.5, 2.75, '#ffb070', .8, 5)
    rug(s, -.5, 2.2, 2.6, 1.8)
    with s.at(-.5, 0, 2.5):
        table(s, 1.0, .55, .42, TEAK, TEAK); mag(s, -.2, .42, 0, .3); mug(s, .25, .42, .1, '#3a6a8a'); ashtray(s, .05, .42, -.1)
        s.m('ceramic', '#c8a060'); s.lathe([(0, 0), (.08, 0), (.14, .07), (0, .02)], 12, .3, .42, -.12)
        for i in range(4): s.m('wax', ['#c83a20', '#e8a020', '#7aa030', '#e87a10'][i]); s.ball(.26 + (i % 2) * .08, .48 + (i // 2) * .03, -.15 + (i // 2) * .05, .04, 8)
    # wall unit against the partition, with the telly and the stereo
    with s.at(-2.1, 0, KZ + .32):
        cabinet(s, 2.2, .7, .48, TEAK, 4)
        with s.at(-.55, .725, 0): tv(s, .62, None, TEAK)
        with s.at(.45, .725, 0): hifi(s)
        s.m(*TEAK); s.box(-1.1, 1.5, -.24, 1.1, 1.53, .05); s.box(-1.1, .7, -.24, -1.07, 1.9, .05); s.box(1.07, .7, -.24, 1.1, 1.9, .05); s.box(-1.1, 1.9, -.24, 1.1, 1.93, .05)
        for i in range(14): vhs(s, -.95 + i * .035, 1.53, -.1, 0, r.choice(['#1a1a1a', '#8a1a1a', '#1a3a7a', '#c8a020']), up=True)
        for i in range(5): s.m('ceramic', '#e8eef4'); disc(s, -.1 + i * .24, 1.66, -.18, .1, 12); s.m('ceramic', '#3a5aa0'); disc(s, -.1 + i * .24, 1.66, -.178, .06, 12)
        s.m('gloss', '#c8a040'); s.lathe([(0, 0), (.05, 0), (.02, .05), (.06, .15), (.07, .25), (0, .23)], 10, .9, .725, .1)
    A(s, 'stereo', -1.65, KZ + 1.1, ry=N); A(s, 'telly', -2.65, KZ + 1.1, ry=N)
    for x in (-3.3, -.75):
        with s.at(x, 0, KZ + .25): speaker(s, .7)
    # bureau with its drawers pulled
    with s.at(2.5, 0, KZ + .3):
        drawers(s, 1.1, .9, .45, 3, TEAK, out=(0, 2))
        with s.at(-.3, .93, 0, ry=.3): phone(s, '#8a2a20')
        for i in range(5): paper(s, .2 + r.uniform(-.1, .1), .93 + i * .002, r.uniform(-.05, .05), .21, .3, r.uniform(-.4, .4), lines=6)
    with s.at(2.5, 0, KZ + .06): framed(s, 'stag', 0, 1.7, .9, fc='#6a4a2a')
    A(s, 'bureau', 2.5, KZ + 1.3, ry=N)
    with wallat(s, 's', -.6): framed(s, 'glen', 0, 1.7, 1.2, fc='#a08040', frame='gold')
    with wallat(s, 'w', 3.6): framed(s, 'team', 0, 1.7, .6, fc='#6a4a2a')
    with wallat(s, 'w', -.4): framed(s, 'flowers', 0, 1.6, .45, fc='#6a4a2a')
    with wallat(s, 's', 2.8):
        s.m(*TEAK); s.box(-.4, 1.7, 0, .4, 1.8, .03)
        for i, c in enumerate(('#5a4a3a', '#2a3a4a', '#7a6a50')): s.m('cloth', c); heapof(s, -.25 + i * .25, 1.3, .1, .3, .9, .16, seed=i + 5, sq=.6)
    A(s, 'coats', 2.8, Z - .8, ry=S_)
    with s.at(3.1, 0, 4.1): plant(s, 1.2)
    shade(s, -.3, 2.35, 1.6, H, '#a08050', .5, 7, '#ffc890', 'drum', .22)
    s.light(0, 2.2, 1.5, '#c8d0e0', .5, 8, 'fill', ch=0)
    litter(s, -2.5, 0, 2.8, 3.2, 8, ('paper', 'paper', 'mag'), .014, [(dx, 3.5, .6)])
    A(s, 'mid', -.4, 1.0, ry=E); A(s, 'mid2', .9, 1.0, ry=W_)
    A(s, 'begbie', 1.3, 2.4, ry=-2.6); A(s, 'sickboy', 2.2, .6, ry=2.6)
    for i in range(6):
        a = i / 6 * 2 * PI; A(s, f's{i}', .3 + math.sin(a) * .9, 1.1 + math.cos(a) * .7, .3, 1.1)

    # ---- kitchen
    with s.at(-2.75, 0, -Z + .36): freezer(s)
    s.light(-2.75, 1.2, -Z + 1.1, '#c8e0ff', .7, 3.5)
    A(s, 'fridge', -2.6, -Z + 1.35, ry=N); A(s, 'joint', -2.75, -Z + .45, ry=.3, y=1.2)
    with wallat(s, 'n', -.6):
        units(s, 3.6, KITCH, ('formica', '#7a6a58'), cooker=1)
        s.m('walltile', '#c8b890'); flat(s, -1.8, .91, 1.8, 1.45, .005)
        opendrawer(s, -.3, .7); opendrawer(s, .9, .7, out=.22)
        with s.at(.3, .91, .3): kettle(s, '#c84a20')
        s.m('chrome', '#c0c0c0'); rc(s, -.3, .91, .25, .26, .18, .16, .03)
        for i in range(3): s.m('ceramic', ['#c86a30', '#8a6a3a', '#c8a040'][i]); s.cyl(.75 + i * .16, .91, .15, .065, .18 - i * .03, 10)
        s.m('metal', '#555555'); s.cyl(-.77, .935, .42, .1, .1, 12); s.rod((-.7, 1.02, .45), (-.55, 1.04, .55), .01, 5)
        for i in range(5): tin(s, -1.65 + (i % 3) * .09, .91 + (i // 3) * .11, .2, BRIGHT[i])
    A(s, 'tins', -2.1, -Z + 1.2, ry=N); A(s, 'cutlery', -.9, -Z + 1.3, ry=N); A(s, 'sink', 1.85, -Z + 1.25, ry=N)
    with wallat(s, 'n', 2.35):
        units(s, 2.3, KITCH, ('formica', '#7a6a58'), upper=False, sink=1)
        s.m('walltile', '#c8b890'); flat(s, -1.15, .91, 1.15, 1.12, .005); flat(s, .12, 1.12, 1.15, 1.45, .005)
        drape(s, -1.1, -.8, 1.15, 2.3, '#c88a50', 'cloth', .05); drape(s, -.2, .1, 1.15, 2.3, '#c88a50', 'cloth', .05)
        s.m('gloss', '#e4e0d4'); rc(s, .6, .91, .25, .48, .28, .34, .012); s.m('window', '#1a1c1e'); flat(s, .39, .95, .7, 1.15, .422)
        s.m('matte', '#c89858'); heapof(s, -.9, .97, .3, .25, .12, .14, seed=2, sq=.6)
        for i in range(5): s.m('ceramic', '#e8e4d8'); s.cyl(.2, .91 + i * .015, .35, .11, .012, 12)
    with wallat(s, 'e', -2.6):
        with s.at(0, 0, .3): cabinet(s, 1.0, 1.9, .55, ('paint', KITCH), 2)
        with s.at(-.5, 0, .6, ry=-1.3): s.m('paint', KITCH); s.box(0, .12, 0, .48, 1.86, .02)
    A(s, 'larder', X - 1.3, -2.6, ry=E)
    with wallat(s, 'w', -2.4):
        art(s, 'calendar', -.2, 1.55, .6)
        s.m('wood', '#a07a50'); s.box(-.9, 2.05, 0, 1.0, 2.08, .25)
        for i in range(9):
            x = -.8 + i * .21; s.m('gloss', ['#c8a060', '#8a3a2a', '#e8e0c8', '#5a7a3a'][i % 4]); s.cyl(x, 2.08, .12, .06, .14 + (i % 3) * .04, 10)
            s.m('metal', '#b09050'); s.cyl(x, 2.22 + (i % 3) * .04, .12, .05, .02, 10)
        with s.at(-.75, 0, .1): radiator(s, .7, .55)
        s.m('cloth', '#c8d0e0'); s.cbox(-.75, .4, .15, .35, .32, .02, bev=-1)
        with s.at(.8, 0, .3):
            s.m('plastic', '#c8c0a8'); s.cyl(0, 0, 0, .17, .5, 12); s.m('plastic', '#8a6a4a'); s.cyl(0, .5, 0, .18, .04, 12)
    # the kitchen table, where the joint gets opened
    kx, kz = .4, -2.6
    with s.at(kx, 0, kz):
        table(s, 1.3, .8, .76, ('formica', '#b84a3a'), ('chrome', '#b0b0b0'), ('chrome', '#c0c0c0'))
        s.m('wood', '#c8a070'); rc(s, 0, .76, .05, .5, .025, .34, .008)
        mug(s, .5, .76, -.25, '#e8c040'); news(s, -.42, .76, -.15, .5)
        for i, c in enumerate(('#f0f0f0', '#303030')): s.m('gloss', c); s.cyl(.45 + i * .07, .76, .25, .02, .08, 8)
    A(s, 'board', kx, kz + .05, ry=0, y=.785); A(s, 'chop', kx, kz + .8, ry=N); A(s, 'chop2', kx + 1.15, kz, ry=W_); A(s, 'chop3', kx - 1.1, kz + .5, ry=2.0)
    with s.at(kx + .1, 0, kz - .62, ry=.1): chair(s, '#8a6a4a', '#b84a3a', 'chrome')
    with s.at(-1.2, 0, -2.3, ry=1.9): chair(s, '#8a6a4a', '#b84a3a', 'chrome')
    with s.at(-2.2, 0, KZ - .3, ry=PI):
        table(s, .9, .4, .8, ('paint', KITCH), ('paint', KITCH))
        s.m('gloss', '#8a2a20'); rc(s, -.2, .8, 0, .3, .18, .12, .02); s.m('matte', '#d8c8a0'); flat(s, -.32, .83, -.2, .95, .062)
        for i in range(3): paper(s, .2, .8 + i * .003, 0, .22, .12, i * .3, '#c8a878')
    A(s, 'dresser', -2.2, KZ - 1.0, ry=S_)
    with s.at(2.4, 0, KZ - .06, ry=PI): clock(s, 0, 1.9, .16, rim='#b84a3a')
    striplight(s, .2, -2.8, H, 0, 1.0, 7, '#b8c0b0', '#f0ffe8')
    A(s, 'arch', .4, KZ, ry=N)
    grime(s, .35, seed=8)
    return s
