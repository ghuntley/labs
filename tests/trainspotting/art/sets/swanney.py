"""Swanney's room: a gutted tenement parlour. One corner burns red through a painted window; the rest lies in sickly daylight
under a ceiling that is letting go. Red carpet, mattresses, a green door to the back room."""
from _north import *
import indoors as I
from indoors import put, pic, AT
from bake import Bake, tessellate

PAPER, DIST, CEIL = ('n_paper', (.8, .74, .68)), ('n_distemper', (.72, .68, .62)), ('n_flakes', (.8, .76, .7))
WOOD, SKIRT, COVE = '#a89c80', '#4e5a48', '#9a8c72'
RX = -1.95  # the red window
CX0, CZ0, CX1, CZ1 = -1.25, -3.7, 2.85, 2.75  # the carpet


def fy(x, z): return .012 if CX0 < x < CX1 and CZ0 < z < CZ1 else 0.


def shelving(s, w=.9, y0=1.0, y1=2.5, d=.26, seed=1):
    """Swanney's stock: bottles on open shelves over a cupboard."""
    r = random.Random(seed); mat = ('paint', '#5e4a3a')
    s.m(*mat); s.box(-w / 2, 0, 0, w / 2, y0 - .03, d + .14, skip='bd'); s.box(-w / 2 - .02, y0 - .03, 0, w / 2 + .02, y0, d + .17, skip='b')
    for i in range(2):
        x0 = -w / 2 + .05 + i * w / 2; I.fielded(s, x0, .14, x0 + w / 2 - .1, y0 - .1, d + .14)
        s.m('gold', '#9a8040'); s.ball((i * 2 - 1) * .06, y0 - .25, d + .17, .016, 8); s.m(*mat)
    s.box(-w / 2, y0, 0, w / 2, y1, .015, skip='b', sub=.4)
    for sg in (-1, 1): s.box(sg * w / 2 - .015, y0, 0, sg * w / 2 + .015, y1, d, skip='b')
    s.box(-w / 2 - .03, y1, 0, w / 2 + .03, y1 + .06, d + .04, skip='b')
    n = 4
    for j in range(n):
        y = y0 + j * (y1 - y0) / n
        if j: s.m(*mat); s.box(-w / 2, y - .022, 0, w / 2, y, d - .01, skip='blr')
        x = -w / 2 + .07
        while x < w / 2 - .06:
            t = r.random()
            if j == 3 and t < .5: put(s, 'can', x, y, .14, r.uniform(0, 6)); x += .09
            elif t < .12: I.tumbler(s, x, y, .15); x += .09
            elif t < .2: put(s, 'soup', x, y, .14, r.uniform(0, 6)); x += .1
            else:
                I.glassbottle(s, x, y, r.uniform(.1, .17), r.choice(['#3a2410', '#1e3a1e', '#5a3a14', '#6a6a60', '#2a1a14']), r.uniform(.22, .31), r.uniform(.032, .04), r.choice(['whisky', 'beer1', 'beer2', 'tonic', None]), 8, r.uniform(-.5, .5))
                x += r.uniform(.085, .12)
    s.solid(-w / 2, 0, w / 2, d + .14, 2.5)


def build():
    Wd, Dp, H = 7.6, 8.6, 3.4
    red, mid, east = W(RX, 1.25, 2.25, .75, fit='none'), W(.35, 1.25, 2.25, .75, fit='none'), W(2.55, 1.25, 2.25, .75, fit='none')
    front, back = D_(1.5, .95, 2.25, fit='none'), D_(-2.5, .95, 2.25, fit='none')
    press = D_(3.1, .9, 2.2, fit='none')
    ops = {'n': [red, mid, east], 's': [front], 'w': [back], 'e': [press]}
    walls = {'n': PAPER, 'e': DIST, 'w': PAPER, 's': DIST}
    s = interior('swanney', Wd, Dp, H, walls, ('boards', '#8a745c'), ops, None, neglect=.9, ceil=CEIL, cornice=False, skirt=None, light=0, seed=31, th=.42, reveal=('paint', WOOD))
    s.meta['sun'] = [26, 200]; s.meta.pop('view', None)
    R = s.R_; Bk = Bake(s, bounce=.5, floor=(.03, .0), gamma=.75, gain=(1, 1.1))
    I.trim(s, R, ops, SKIRT, COVE, rail=(SKIRT, 2.75))

    # ---- windows
    with R.side('n'):
        I.sashwin(s, red['x'], .75, 1.25, 2.25, .32, '#6a4a3a', 3, 4, ('n_glaze', 'red'), .62)
        Bk.panel((red['x'], 1.9, .05), (.6, 0, 0), (0, 1.1, 0), 1.6, 1, reach=5.5, lean=((.2, -.35, 1), .5))
        I.sashwin(s, mid['x'], .75, 1.25, 2.25, .32, WOOD, 3, 4, ('clear', None))
        Bk.panel((mid['x'], 1.9, .05), (.6, 0, 0), (0, 1.1, 0), 1.3, 0, reach=13, lean=((.15, -.45, 1), .55))
        Bk.beam((mid['x'], 1.9, .02), (.6, 0, 0), (0, 1.1, 0), (.25, -.62, 1), .32, soft=.07, reach=9)
        I.sashwin(s, east['x'], .75, 1.25, 2.25, .32, WOOD, 3, 4, ('clear', None), lift=.25)
        Bk.panel((east['x'] - .2, 1.9, .05), (.4, 0, 0), (0, 1.1, 0), 1.1, 0, reach=13, lean=((-.1, -.45, 1), .55))
        Bk.beam((east['x'] - .25, 1.9, .02), (.35, 0, 0), (0, 1.1, 0), (.25, -.62, 1), .28, soft=.07, reach=9)
        I.outside(s, 5.2, 1.0, 6, 16, 9, AT.GLAZE, 'across', 1.25)
        # a sheet nailed across half the east window
        I.curtain(s, east['x'] + .05, east['x'] + .85, 3.05, 1.1, .12, 'n_duvet', (.7, .65, .6), .7, 3, .12, 3)
    # live light for the people in the room
    s.light(RX + .1, 2.2, -3.8, '#ff2414', 1.6, 6, 'lamp'); s.lights[-1].update(to=[-1.3, .6, -1.4], angle=.9, soft=.9)
    s.light(.5, 2.3, -3.6, '#d8dcc8', 1.3, 7, 'window'); s.lights[-1].update(to=[.9, .2, -.6], angle=.8, soft=.8)
    s.effect('motes', .8, 0, -2.2, r=1.8)
    s.effect('shaft', .35, 1.9, -4.3, d=[.25, -.62, 1], len=6, w=1.0, h=1.05, i=.03, c='#e8e4cc', shape='hazy', free=1)
    s.effect('shaft', RX, 1.9, -4.3, d=[.2, -.4, 1], len=4, w=1.0, h=1.05, i=.05, c='#ff2010', shape='hazy', free=1)

    # ---- doors
    with R.side('s'): I.doorway(s, front['x'], .95, 2.25, '#2c5a3c', '#8a8068')
    with R.side('e'): I.doorway(s, press['x'], .9, 2.2, '#3a3e44', '#7e7460')
    with R.side('w'):
        I.doorway(s, back['x'], .95, 2.25, '#1f5a50', '#7a9a78')
        I.switch2(s, back['x'] + .72, 1.3)

    # ---- the carpet, cut short of the walls and curling at one corner
    u, v = np.meshgrid(np.linspace(0, 1, 25), np.linspace(0, 1, 27))
    x0, z0, x1, z1 = CX0, CZ0, CX1, CZ1
    X, Z = x0 + u * (x1 - x0) + .02 * np.sin(v * 20), z0 + v * (z1 - z0) + .02 * np.sin(u * 17)
    curl = np.clip((u - .88) * 8, 0, 1) * np.clip((v - .9) * 10, 0, 1)
    Y = .012 + .004 * np.sin(u * 9 + v * 5) + curl * .05
    wear = .7 + .4 * fbm(X, Z, .8, 3, 4) - .2 * np.exp(-((X - .6) ** 2 + (Z - 1) ** 2) / 2)
    s.m('n_carpet', '#6e2c24'); s.sheet(np.stack([X, Y, Z], -1), (0, 1, 0), np.stack([X, Z], -1), s.tint * wear[..., None])
    s.m('cloth', '#3a1612')
    for a, b in (((x0, z0), (x1, z0)), ((x0, z1), (x1 - .6, z1)), ((x0, z0), (x0, z1)), ((x1, z0), (x1, z1 - .6))): s.rod((a[0], .01, a[1]), (b[0], .01, b[1]), .01, 4, caps=False)
    for x, z, q in ((1.1, 1.9, 1.0), (-.5, -1.3, .9), (.9, -1.9, .7), (-.4, 1.6, .8)): spill(s, 'spill', x, z, q, a=.55, y=.024, rot=x)

    # ---- ceiling
    I.rose(s, 0, H, 0, .42, COVE); I.lantern(s, 0, 2.72, 0, H - .08, .2, '#5a6a58')
    I.flakes(s, -3.2, -3.8, 3.2, 3.8, H, 14, 3, ('plaster', '#8e826c'), ('matte', '#6a5e4e'), 1.5)
    I.flakes(s, -.5, -3.6, 2.5, -1.5, H, 7, 8, ('plaster', '#8e826c'), ('matte', '#6a5e4e'), 1.7)
    I.cable(s, [(-3.8, 3.05, 1.2), (-1.8, 3.36, .6), (0, 3.33, 0)], .007, sag=.08); I.cable(s, [(0, 3.33, 0), (1.6, 3.37, -.8), (3.8, 3.0, -1.6)], .007, sag=.1)
    I.cable(s, [(-3.3, 3.3, -4.2), (-1, 3.3, -4.2), (1.4, 3.3, -4.2), (3.7, 3.1, -3.5)], .008, '#8a8478', .06)

    # ---- Swanney's corner
    with wallat(s, 'n', -3.25): shelving(s, .85, .95, 2.45)
    with wallat(s, 'n', RX):
        with s.at(0, 0, .27):
            s.m('paint', '#5a2e22'); s.box(-.6, .08, -.22, .6, .66, .22); s.box(-.63, .66, -.24, .63, .69, .25)
            for i in range(3): I.fielded(s, -.56 + i * .38, .14, -.24 + i * .38, .6, .22, .01, .03)
            s.m('wood', '#2a1a12')
            for sx in (-1, 1):
                for sz in (-1, 1): s.cyl(sx * .55, 0, sz * .18, .02, .08, 6, .03)
            s.solid(-.6, -.22, .6, .22, .7)
            I.fizzy(s, -.45, .69, .05); I.fizzy(s, -.3, .69, -.08, '#3a1a10', .4, '#c02020'); I.cashtin(s, .25, .69, -.05, .2)
            put(s, 'ashtray', -.05, .69, .08); put(s, 'cigs', .08, .69, .12, .5); I.mug(s, .48, .69, .1, '#b8b098', 2); put(s, 'can2', .5, .69, -.1)
            I.sheetpaper(s, -.15, .69, -.1, .15, .2, .3, 'letter')
    with wallat(s, 'n', -.8):
        with s.at(0, 1.75, 0, rz=.06): pic(s, AT.DEN, 'scrawl', -.16, -.07, .16, .07, .006)
        I.socket2(s, 0, .35, plug=True); stain(s, 'damp', 0, 2.4, .7, .6, .6)
    with wallat(s, 'n', 1.45):
        with s.at(0, 0, .14): I.columnrad(s, .6, .7)
    with wallat(s, 'n', .35):
        put(s, 'can', -.35, .754, -.1); put(s, 'bottle', .4, .754, -.12); put(s, 'ashtray', .1, .754, -.12); put(s, 'bottle2', .3, .754, -.05)
    # red light held in the corner
    Bk.bulb((RX + .3, 2.6, -3.3), .4, 1, .3, reach=4)

    # ---- the chimney breast
    with wallat(s, 'w', -.9):
        I.breast(s, 1.9, .28, H, PAPER, SKIRT, COVE)
        with s.at(0, 0, .28):
            I.surround(s, 1.45, 1.22, ('paint', '#3e2e26'))
            with s.at(0, .035, .34): I.barfire(s, True)
            s.light(0, .45, .8, '#ff6a30', .5, 3.5, 'fire'); Bk.bulb((0, .4, .6), .25, 1, .1, reach=3)
            for i, x in enumerate((-.62, -.5, .55)): put(s, ['can', 'can3', 'can2'][i], x, 1.22, .14, i)
            put(s, 'bottle', .66, 1.22, .12); put(s, 'n_alarm', .3, 1.22, .14, .3); I.mug(s, -.3, 1.22, .14, '#3a5a6a', 1)
            put(s, 'n_mirror', 0, 1.5, .02, 0, 1.25)
            I.flap(s, .7, 2.9, .4, .7, .5, 2, mat=PAPER)
    with wallat(s, 'w', -3.5):
        put(s, 'n_shelf', 0, 0, .22, 0, 1, solid=True); put(s, 'n_books', 0, 1.13, .2, 0, .85)
        put(s, 'whisky', -.1, .75, .2); put(s, 'tonic', .08, .75, .22); put(s, 'videos', 0, .45, .2, 0, .55)
        I.flap(s, .1, 2.7, .45, .8, .5, 9, mat=PAPER); stain(s, 'damp', 0, 1.9, .8, .9, .7)
    with wallat(s, 'w', 2.9):
        put(s, 'n_dresser', 0, 0, .38, 0, .95, solid=True)
        put(s, 'n_kettle', -.2, 1.11, .45); put(s, 'soup', .2, 1.11, .5); put(s, 'soup', .3, 1.11, .42, 1); I.mug(s, .1, 1.11, .55, '#a89a80')
        for i in range(4): I.glassbottle(s, -.3 + i * .12, 1.51, .22, ['#2a3a1a', '#3a2410'][i % 2], .24, .035, 'beer1', 8)
        put(s, 'n_books', .1, 1.8, .22, 0, .9)
        I.flap(s, -.9, 2.6, .5, .9, .6, 5, mat=PAPER); stain(s, 'damp', -1.1, 1.6, 1.0, 1.2, .7)

    # ---- the settee
    put(s, 'n_settee', 3.33, 0, -.85, W_, .86); s.solid(2.95, -2.0, 3.8, .3, .8)
    A(s, 'sofa', 3.2, -1.05, ry=W_)
    with s.at(3.33, 0, -.85, ry=W_):
        I.cushion(s, -.62, .54, -.12, .46, .16, .44, '#7a6034', 'velvet', 1.0, .3, .1, 3)
        I.blanket(s, .9, 1.0, [(-.8, 0, -.2, .8, .47, .3), (-.8, 0, -.38, .8, .85, -.22)], (.5, -.05), .4, 'n_check', (.6, .56, .52), 4, .7)
    with wallat(s, 'e', -.85):
        with s.at(-.1, 1.35, 0): I.overmantel(s, 1.5, .85)
        stain(s, 'drip', 1.2, 2.2, 1.0, 1.0, .7); stain(s, 'crack', -1.6, 2.0, 1.2, 1.2, .7); I.flap(s, .9, 2.72, .5, .8, .5, 14, mat=DIST)
    # television in the north-east corner, facing in
    with s.at(3.4, 0, -3.8, ry=-.8):
        put(s, 'n_bedside', 0, 0, 0, 0, 1, solid=True); put(s, 'bigtv', 0, .62, 0, 0, .85)
        s.m('chrome', '#999999'); s.rod((0, 1.05, -.05), (.22, 1.45, -.1), .004, 4); s.rod((0, 1.05, -.05), (-.2, 1.4, -.1), .004, 4)
        for i in range(5): put(s, 'vhs' if i % 2 else 'vhscase', .42, i * .028, .1, i * .4)
    # a row of odd chairs
    with wallat(s, 'e', 1.55):
        for i, (x, k, t) in enumerate(((-.62, 'n_schoolchair', '#b89898'), (0, 'n_chair', None), (.62, 'n_schoolchair', '#90a8b0'))): put(s, k, x, 0, .36, (i - 1) * .12, .95, tint=t)
        s.solid(-.9, 0, .9, .58, .9)
        stain(s, 'stain', .2, 1.9, 1.2, 1.2, .5); I.cable(s, [(.9, 3.1, .02), (.95, 2.2, .03), (.9, 1.0, .02), (.8, .4, .02)], .007, '#8a8478', .02)

    # ---- mattresses
    x, z, a = P_('swanney', 'f0')
    with s.at(x, .008, z, ry=a):
        I.tick(s, 1.0, 1.95, .14, 3)
        I.cushion(s, 0, .13, -.72, .62, .13, .4, '#9a907a', ry=.1, seed=2, press=.3)
        I.blanket(s, 1.1, .8, [(-.5, 0, -.97, .5, .13, .97)], (.4, .7), .5, 'n_duvet', (.6, .58, .55), 5, .6)
    x, z, a = P_('swanney', 'f2')
    with s.at(x - .2, .008, z, ry=a):
        I.tick(s, 1.25, 1.95, .14, 8, 'mattress', (.8, .75, .68), (1, 1, 0, 0))
        I.cushion(s, -.25, .13, -.72, .6, .13, .4, '#8e8676', ry=-.15, seed=5, press=.3); I.cushion(s, .35, .13, -.7, .55, .12, .38, '#7a6a5c', ry=.3, seed=6, press=.2)
        I.blanket(s, 1.3, .9, [(-.62, 0, -.97, .62, .13, .97)], (-.3, .8), -.3, 'n_check', (.6, .58, .55), 9, .6)
    A(s, 'mattress', x - .2, z, ry=a)

    # ---- cushions to sit on
    def nest(k, c1, c2, m1='velvet', m2='cloth', seed=0):
        x, z, a = P_('swanney', k)
        with s.at(x, fy(x, z), z, ry=a):
            I.cushion(s, 0, 0, 0, .74, .15, .72, c1, m1, ry=.2, seed=seed, press=.5)
            I.cushion(s, .03, .1, -.5, .68, .24, .56, c2, m2, .8, .15, .08, seed + 1, .25)
    nest('f1', '#6a5634', '#5e3a2e', 'tweed', 'cloth', 3)
    nest('f4', '#6e4432', '#3c4c40', 'cloth', 'velvet', 5)
    nest('f3', '#4a4250', '#6a645a', 'tweed', 'n_check', 6)
    # a spare cushion thrown down by the settee
    I.cushion(s, 2.5, .012, -1.3, .52, .16, .52, '#2e6264', 'velvet', ry=.6, seed=1)

    # a crate for a table
    with s.at(1.55, .012, -1.3, ry=.3):
        put(s, 'n_crate', 0, 0, 0); s.m('plywood', '#8a7458'); s.cbox(0, .25, 0, .6, .018, .48)
        put(s, 'ashtray', 0, .268, 0); put(s, 'can', .18, .268, .12); put(s, 'can3', -.18, .268, -.12, 2); I.mug(s, -.14, .268, .12, '#8a3a2a', 1); put(s, 'cigs', .14, .268, -.12, .4)
        I.butts(s, .3, 0, .3, .3, 8)

    # the dead telephone
    with s.at(-2.6, 0, 3.75, ry=2.6):
        put(s, 'n_stool', 0, 0, 0, 0, .75); put(s, 'phone', 0, .435, 0, 0)
    I.flex(s, [(-2.6, 3.9), (-2.9, 4.2), (-3.4, 4.25), (-3.7, 3.9)])
    A(s, 'phone', -2.3, 3.2, -2.6, 3.75)

    # ---- the chalk wall inside the front door
    with wallat(s, 's', -.05):
        # one stretch of wall painted green between the door and a pier
        u, v = np.meshgrid(np.linspace(0, 1, 9), np.linspace(0, 1, 11))
        s.m('n_den', 1.0); s.sheet(np.stack([-.95 + u * 1.9, .22 + v * 2.53, np.full_like(u, .006)], -1), (0, 0, 1), I.uvmap(AT.DEN, 'chalk', u, v))
        s.m('paint', '#2f6a40'); I.run(s, -.95, .95, I.SKIRT, 0, .008)
        with s.at(.95, 0, 0):
            s.m(*DIST); s.box(0, 0, 0, .3, H, .16, skip='bdt'); s.m('paint', SKIRT); I.run(s, 0, .3, I.SKIRT, 0, .16)
            s.m('plaster', COVE); I.run(s, 0, .3, I.COVE, H - .24, .16)
            with s.at(0, 0, 0, ry=-PI / 2): s.m('paint', SKIRT); I.run(s, 0, .16, I.SKIRT)
            s.solid(0, 0, .3, .16, 3)
        with s.at(0, 0, .008): I.socket2(s, -.72, .45)
    A(s, 'chalk', 0, 3.1, ry=0)
    Bk.bulb((-.3, 2.4, 2.4), 1.0, 0, .3, to=(0, 1.3, 4.3), cone=.7, reach=4)
    with wallat(s, 's', -2.2):
        stain(s, 'mould', .6, 2.3, 1.0, .8, .6)
        # coats on hooks
        s.m('wood', '#4a3424'); s.box(-.6, 1.7, 0, .2, 1.8, .025, skip='b')
        for i, c in enumerate(('#3a3a30', '#5a2a22')):
            I.curtain(s, -.55 + i * .4, -.25 + i * .4, 1.75, .95 + i * .1, .1, 'tweed', c, .45, 20 + i, .05, 2)
    with wallat(s, 's', 3.0):
        s.m('matte', '#2a2a2a'); I.SH.rc(s, 0, 1.7, .08, .3, .4, .16, .02)  # the meter
        s.m('gloss', '#8a8a80'); flat(s, -.09, 1.92, .09, 2.0, .162); s.m('plastic', '#b8b0a0'); s.box(-.15, 2.2, 0, .15, 2.4, .1, skip='b')
        for q in (-.08, 0, .08): I.cable(s, [(q, 2.1, .05), (q, 2.2, .05)], .01)
        I.cable(s, [(.05, 2.4, .03), (.05, H - .2, .03)], .012, '#8a8478'); I.cable(s, [(0, 1.7, .05), (.02, .3, .04)], .014, '#333333')
    A(s, 'redwin', -1.5, -3.0, RX, -4.3)

    # ---- the rest of the squalor
    with s.at(2.7, 0, 3.95): I.washing(s, seed=3)
    with s.at(-3.4, 0, 1.95): I.washing(s, (('cloth', '#4a4a3a'), ('n_duvet', (.7, .7, .7))), .3, .14, 5)
    put(s, 'n_binbag', 3.45, 0, -2.5, 2.5, .9); put(s, 'n_binbag', -3.45, 0, 3.95, 1)
    put(s, 'n_carton', 2.75, 0, -4.0, 1.4, .9)
    put(s, 'carrier', 2.2, 0, -4.05, .4); put(s, 'sportsbag', -1.6, 0, 3.95, .3, .8)
    put(s, 'empties', -.95, 0, -4.0, .5); put(s, 'empties', 3.5, 0, 3.95, 2)
    keep_ = [(v[0], v[1], .7) for v in PLAN['swanney']['a'].values()] + [(.2, 1.2, 1.1), (1.5, 3.6, .8), (-3.2, -2.5, .8)]
    K = ('can', 'can2', 'can3', 'bottle', 'bottle2', 'crisps', 'paper', 'news', 'take', 'fizz', 'mug', 'fizzy')
    for i, (x, z, q, n) in enumerate(((1.6, -3.85, .5, 5), (-.6, -3.9, .4, 3), (3.4, -3.0, .3, 3), (2.2, 3.3, .4, 4), (-2.9, 2.3, .3, 3), (1.9, -.6, .4, 3), (-1.9, -.3, .4, 3), (-.4, 3.8, .4, 4), (-2.9, -3.6, .25, 3))):
        I.scatter(s, x, z, q, n, K, fy(x, z), i, keep_)
    I.chips(s, -3.2, -3.3, .25, 12, 2); I.chips(s, 3.3, 2.5, .2, 10, 3)

    tessellate(s, .4)
    grime(s, .7, {'n_paper', 'n_distemper', 'n_flakes', 'boards', 'n_carpet', 'paint', 'plaster'}, seed=3)
    wash(s, (RX, 1.8, -4.1), '#ff3020', 2.8, .25, skip=('glow', 'pane', 'clear', 'decal', 'decal2', 'lamp', 'window', 'n_glaze'))
    Bk.install()
    return planned(s)
