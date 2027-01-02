"""An NHS corridor running north into a curtained casualty bay, with a ward bay off the east side."""
from _south import *

WALL, LOW, RAIL, CURT = ('plaster', '#c4d0c0'), '#7a9a8a', '#3a6a8a', '#8ab0b8'


def trolley(s, blanket=None, col_=True, top=.72):
    with fine(s):
        s.m('chrome', '#b0b4b8')
        for sx in (-.3, .3):
            s.rod((sx, .2, -.9), (sx, .2, .9), .02, 6); s.rod((sx, top - .12, -.95), (sx, top - .12, .95), .02, 6)
            for sz in (-.8, .8): s.rod((sx, .12, sz), (sx, top - .12, sz), .022, 6)
            s.tube([(sx * 1.15, top - .12, -.5), (sx * 1.15, top + .15, -.45), (sx * 1.15, top + .15, .45), (sx * 1.15, top - .12, .5)], .012, 5)
        for sz in (-.95, .95): s.rod((-.3, top - .12, sz), (.3, top - .12, sz), .02, 6); s.rod((-.3, .2, sz * .85), (.3, .2, sz * .85), .02, 6)
        s.m('rubber', '#222222')
        for sx in (-.3, .3):
            for sz in (-.8, .8): s.ball(sx, .07, sz, .07, 8, sx=.4)
        s.m('metal', '#8a8e92'); s.box(-.32, top - .13, -.95, .32, top - .1, .95); s.box(-.28, .22, -.7, .28, .24, .7)
        s.m('vinyl', '#3a5a6a'); R(s, 0, top - .1, 0, .66, .1, 1.95, .03)
        s.m('linen', '#eef0ee'); drape(s, .66, 1.95, top + .008, .12, .008, 8, 1)
        cush(s, 0, top, -.72, .5, .1, .32, .5, 5)
        if blanket: s.m('knit', blanket); drape(s, .68, .9, top + .03, .2, .012, 8, 2, .01, 'lrf', z0=.52)
    if col_: s.solid(-.34, -.98, .34, .98, top)


def hbed(s, blanket='#6a8ab0'):
    with fine(s):
        s.m('paint', '#d8dcd8')
        for sz, h in ((-1.02, 1.0), (1.02, .85)):
            s.tube([(-.45, .15, sz), (-.45, h, sz), (.45, h, sz), (.45, .15, sz)], .02, 6); s.box(-.42, .5, sz - .01, .42, h - .05, sz + .01)
        s.box(-.45, .4, -1, .45, .45, 1)
        s.m('rubber', '#222222')
        for sx in (-.45, .45):
            for sz in (-1, 1): s.ball(sx, .07, sz, .07, 6, sx=.5)
        s.m('linen', '#eef0ee'); R(s, 0, .45, 0, .88, .15, 1.98, .04); cush(s, 0, .6, -.75, .6, .12, .36, .5, 5)
        s.m('knit', blanket); drape(s, .9, 1.4, .62, .25, .01, 8, 3, .01, 'lrf', z0=.3)
        s.m('matte', '#c8a878'); s.box(-.12, .55, 1.04, .12, .85, 1.05); s.m('matte', '#f0f0f0'); Q(s, -.1, .58, .1, .82, 1.052)
    s.solid(-.46, -1.03, .46, 1.03, .7)


def screen(s, pts, H=3.0, c=CURT, top=2.3):
    """Cubicle curtain on a ceiling track along a polyline."""
    with fine(s):
        for (ax, az), (bx, bz) in zip(pts, pts[1:]):
            L = math.hypot(bx - ax, bz - az)
            s.m('metal', '#b8bcc0'); s.beam((ax, top + .3, az), (bx, top + .3, bz), .03, .03)
            for t in (.1, .9): s.rod((ax + (bx - ax) * t, top + .3, az + (bz - az) * t), (ax + (bx - ax) * t, H, az + (bz - az) * t), .008, 4)
            with s.at(ax, 0, az, ry=math.atan2(-(bz - az), bx - ax)):
                s.m('linen', c); hang(s, 0, L, top, .3, 0, max(2, int(L / .2)), .035, rows=2)
                s.m('linen', '#e8ecec')
                for i in range(int(L / .1)): Q(s, i * .1, top, i * .1 + .012, top + .3, 0); s.quad((i * .1 + .012, top, 0), (i * .1, top, 0), (i * .1, top + .3, 0), (i * .1 + .012, top + .3, 0), sub=0)
                s.box(0, top + .26, -.005, L, top + .29, .005, bev=-1)


def monitor(s, x, y, z, ry=0):
    with fine(s), s.at(x, y, z, ry=ry):
        s.m('plastic', '#d8d8cc'); R(s, 0, 0, 0, .4, .32, .34, .02); s.m('gloss', '#0a1410'); Q(s, -.17, .05, .08, .28, .172)
        s.m('glow', '#30e070'); pts = [(-.16, .17), (-.1, .17), (-.08, .2), (-.06, .1), (-.04, .25), (-.02, .15), (0, .17), (.07, .17)]
        for (a, b), (c, d) in zip(pts, pts[1:]): s.beam((a, b, .175), (c, d, .175), .006, .006, (0, 0, 1))
        s.m('glow', '#e0a020'); Q(s, -.15, .08, -.08, .11, .175); s.m('plastic', '#555555')
        for i in range(3): knob(s, .13, .09 + i * .07, .17, .015)


def cart(s):
    with fine(s):
        s.m('chrome', '#b0b4b8')
        for sx in (-.3, .3):
            for sz in (-.2, .2): s.rod((sx, .08, sz), (sx, .9, sz), .012, 5)
        for y in (.3, .85): s.box(-.32, y, -.22, .32, y + .02, .22)
        s.m('rubber', '#222222')
        for sx in (-.3, .3):
            for sz in (-.2, .2): s.ball(sx, .04, sz, .04, 6)
        s.m('matte', '#f0f0f0'); B(s, -.15, .87, 0, .2, .08, .14); s.m('plastic', '#3a7ac0'); B(s, .12, .87, .05, .16, .07, .1); s.m('matte', '#e8e0c0'); B(s, 0, .32, 0, .4, .15, .3)
        s.m('chrome', '#c0c0c0'); s.lathe([(0, 0), (.06, 0), (.09, .04), (.085, .04), (0, .01)], 10, .15, .87, -.1)
    s.solid(-.3, -.2, .3, .2, .9)


def swingdoors(s, w=1.8, c='#6a8aa0', label=None):
    with fine(s):
        s.m('paint', '#d8dcd8'); s.box(-w / 2 - .08, 0, 0, w / 2 + .08, 2.25, .03, skip='bd')
        for sg in (-1, 1):
            x0, x1 = sorted((sg * .01, sg * w / 2))
            s.m('paint', c); s.box(x0, 0, .03, x1, 2.15, .06, skip='bd')
            cx = (x0 + x1) / 2; s.m('glow', '#3a4646'); Q(s, cx - .15, 1.2, cx + .15, 1.8, .063)
            s.m('chrome', '#a8acb0'); Q(s, x0 + .03, .05, x1 - .03, .3, .063); Q(s, sg * .08 - .05, 1.0, sg * .08 + .05, 1.3, .063)
        if label: board(s, label, 0, 2.5, 1.6, .26, '#1c4a8a', '#ffffff')


def seats(s, n=3, c='#2a5a8a'):
    with fine(s):
        w = n * .55; s.m('metal', '#555a60'); s.box(-w / 2, .36, .2, w / 2, .4, .26)
        for x in (-w / 2 + .2, w / 2 - .2): s.box(x - .02, 0, .1, x + .02, .38, .4)
        s.m('plastic', c)
        for i in range(n):
            x = -w / 2 + (i + .5) * .55; R(s, x, .4, .28, .46, .04, .42, .015)
            with s.at(x, .45, .08, rx=-.15): R(s, 0, 0, 0, .46, .4, .04, .015)
    s.solid(-w / 2, 0, w / 2, .5, .8)


def build():
    H = 3.0
    s = interior('hospital', (-4.5, -15.5, 7.5, 15.5), H, 'street', .1, 41, sub=1.0)
    fl, ce = ('lino', (1.15, 1.3, 1.25)), ('ceilingtile', None)
    kw = dict(skirt='#4a6a6a', dado=('paint', LOW, 1.1))
    # casualty
    A_ = Rm(s, -4.5, -15.5, 4.5, -10, H); A_.gap('s', 0, 3.0, 2.6); A_.win('w', -12.7, 1.6, 1.2, 1.3); A_.win('e', -12.7, 1.6, 1.2, 1.3)
    A_.shell(WALL, fl, ce, 1.0, 8, dict(cols=2, rows=1), **kw)
    # corridor
    C = Rm(s, -1.5, -10, 1.5, 15.5, H); C.gap('e', -4, 3.0, 2.5); C.gap('s', 0, 2.0, 2.3, walk=False)
    C.shell(WALL, fl, ce, 1.0, 8, skip='n', **kw)
    # ward
    Wd = Rm(s, 1.5, -8.5, 7.5, .5, H); Wd.gap('w', -4, 3.0, 2.5)
    for z in (-6.5, -4, -1.5): Wd.win('e', z, 1.5, 1.5, 1.0)
    Wd.shell(WALL, fl, ce, 1.4, 9, dict(cols=2, rows=2), **kw)

    # ---- casualty bay
    with s.at(0, 0, -13.1):
        trolley(s); s.m('knit', '#a83a30'); R(s, 0, .24, .1, .5, .12, .6, .03)
    screen(s, [(-1.9, -15.5), (-1.9, -11.2), (-1.3, -10.9)]); screen(s, [(1.9, -15.5), (1.9, -11.6)]); screen(s, [(1.9, -10.9), (1.5, -10.9)])
    s.solid(-1.95, -15.5, -1.85, -11.2, 2.3); s.solid(1.85, -15.5, 1.95, -11.6, 2.3)
    with A_.on('n', 0), fine(s):
        s.m('paint', '#e4e8e4'); s.box(-1.5, 1.3, 0, 1.5, 1.5, .08, skip='b')
        for i, c in enumerate(('#f0f0f0', '#202020', '#e0c020', '#f0f0f0')): s.m('plastic', c); knob(s, -1.2 + i * .25, 1.4, .08, .03)
        s.m('glow', '#c8d8d8'); s.box(-.6, 2.0, 0, .6, 2.06, .1)
        monitor(s, 1.05, 1.55, .2, -.3); s.m('metal', '#888888'); s.box(.85, 1.52, 0, 1.25, 1.55, .35)
        # gas cylinder on a stand
        s.m('gloss', '#1a1a1a'); s.lathe([(0, 0), (.1, 0), (.1, 1.0), (.05, 1.12), (0, 1.14)], 12, -1.3, .1, .3); s.m('gloss', '#f0f0f0'); s.lathe([(.102, .95), (.102, 1.0), (.052, 1.12)], 12, -1.3, .1, .3)
        s.m('metal', '#777777'); s.cyl(-1.3, 0, .3, .18, .1, 10); s.cyl(-1.3, 1.24, .3, .02, .1, 6)
        clock(s, 0, 2.5, .16)
    with s.at(0, H, -13.3), fine(s):  # examination lamp
        s.m('paint', '#e8e8e8'); s.cyl(0, -.3, 0, .04, .3, 8); s.rod((0, -.3, 0), (.4, -.6, .2), .03, 6); s.lathe([(.3, -.85), (.25, -.7), (.05, -.6)], 16, .4, 0, .2)
        s.m('glow', '#e8f0ff'); s.cyl(.4, -.86, .2, .26, .01, 16)
    s.light(.3, 1.9, -13.0, '#e8f4ff', 1.6, 7)
    with s.at(1.35, 0, -14.6, ry=-.4): cart(s)
    with s.at(-1.4, 0, -11.8): s.m('plastic', '#8a9098'); s.cyl(0, 0, 0, .18, .55, 12); s.m('plastic', '#6a7078'); s.cyl(0, .55, 0, .19, .05, 12)
    for sx in (-1, 1):
        with s.at(sx * 3.3, 0, -14.3): trolley(s, '#6a8ab0')
        with A_.on('n', sx * 3.3): monitor(s, 0, 1.5, .2); s.m('metal', '#888888'); s.box(-.2, 1.47, 0, .2, 1.5, .35)
        panel_light(s, sx * 3.2, -12.5, H, .6, 1.2, .9, 8, light=False)
    screen(s, [(-4.5, -11.0), (-3.6, -11.0)]); screen(s, [(4.5, -11.0), (3.4, -11.0)])
    panel_light(s, 0, -11.5, H, 1.2, .6, 1.0, 8, light=False)
    with A_.on('s', -3): basin(s, 0); s.m('plastic', '#f0f0f0'); B(s, .5, 1.2, .06, .28, .36, .12)
    with A_.on('s', 3):
        with s.at(0, 0, .25): cabinet(s, 1.4, 1.9, .45, ('paint', '#dfe4e0'), 2, 2, 'doors', ('chrome', '#aaaaaa'))
    with A_.on('s', 0): board(s, 'WAY OUT', 0, 2.8, 1.2, .26, '#1a7a3a', '#ffffff')

    # ---- corridor
    with fine(s):
        for x, sg in ((-1.5, 1), (1.5, -1)):
            for a, b in (((-10, -8.5), (-6.5, -2), (0, 3.2), (5.8, 8.5), (10.5, 15.5)) if x < 0 else ((-10, -5.6), (-2.4, 2), (4, 10.5), (12.5, 15.5))):
                s.m('wood', '#b08a60'); s.box(x, .88, a, x + sg * .07, .96, b, bev=-1)
        s.m('matte', '#5a7090'); F(s, -.5, -9.5, -.45, 15, .004); s.m('matte', '#a89050'); F(s, .45, -4, .5, 15, .004); F(s, .45, -4.02, 2.5, -3.97, .004)
    for i, z in enumerate(range(-8, 15, 3)): panel_light(s, 0, z, H, .6, 1.2, .9, 7, light=i % 2 == 0)
    for z, lab in ((-7.5, 'X-RAY'), (-1, 'TREATMENT 2'), (9.5, 'FRACTURE CLINIC')):
        with C.on('w', z): swingdoors(s, 1.6, label=lab)
    for z, lab in ((3, 'OUTPATIENTS'), (11.5, 'PORTERS')):
        with C.on('e', z): swingdoors(s, 1.6, '#7a9a8a', lab)
    with C.on('w', 4.5): seats(s, 4); pinboard(s, 0, 1.75, 1.6, .8, 3)
    with C.on('e', 7.2): seats(s, 3, '#a85a30'); poster(s, -.5, 1.75, .45, .65, 2, 'WASH\nHANDS', ('#f0f0f0', '#1c4a8a', '#c02020')); poster(s, .5, 1.75, .45, .65, 5, 'FLU\nJABS', ('#f0f0f0', '#c02020', '#202020'))
    with C.on('w', -4.2): extinguisher(s, 0); board(s, 'FIRE POINT', 0, 1.5, .4, .14, '#b01818', '#ffffff')
    with s.at(-1.05, 0, 12.8): trolley(s, None)
    s.prop('wheelchair', 1.0, 0, 13.8, -.3)
    with C.on('e', -8): 
        with s.at(0, 0, .3): cart(s)
    with s.at(0, 0, 2.0), fine(s, 0):
        s.m('metal', '#666666')
        for x in (-.6, .6): s.rod((x, 2.7, 0), (x, H, 0), .006, 4)
        board(s, 'CASUALTY', 0, 2.55, 1.6, .3, '#b01818', '#ffffff', -.015, .03, bold=.02)
        with s.at(ry=PI): text(s, 'MAIN ENTRANCE', 0, 2.55, .02, .13, 1.4, 'matte', '#ffffff', bold=.02)
    with s.at(1.45, 0, -4, ry=-H90): board(s, 'WARD 7', 0, 2.75, 1.2, .28, '#1c4a8a', '#ffffff')
    with C.on('s', 0), fine(s):
        s.m('clear'); Q(s, -1, 0, 1, 2.3, -.15); s.m('metal', '#6a6e74')
        for x in (-1, -.04, .92): s.box(x, 0, -.2, x + .08, 2.3, -.1)
        s.box(-1, 0, -.2, 1, .12, -.1); s.box(-1, 2.2, -.2, 1, 2.3, -.1); s.box(-1, 1.0, -.18, 1, 1.06, -.12)
        board(s, 'EXIT', 0, 2.6, .6, .22, '#1a7a3a', '#ffffff', lit=True)
        fill_light(s, 0, 1.5, .8, 1.2, 8)

    # ---- ward
    for i, (x, z, a) in enumerate(((3.6, -7.4, 0), (6.2, -7.4, 0), (3.6, -.6, PI), (6.2, -.6, PI))):
        with s.at(x, 0, z, ry=a):
            hbed(s, ('#6a8ab0', '#7aa890', '#6a8ab0', '#b09a70')[i])
            with s.at(.85, 0, -.75): cabinet(s, .45, .8, .42, ('formica', '#d8d0b8'), 2, 1); flowers_(s, 0, .8, 0, ('#e8c040', '#e86a6a', '#f0f0f0'), 8, .13, i) if i % 2 == 0 else mug_(s, 0, .8, 0)
            screen(s, [(-1.0, -1.1), (-1.0, .2 if i % 2 else 1.0)])
            with s.at(-.0, 0, -1.1): s.m('glow', '#b8b0a0'); s.box(-.4, 1.7, 0, .4, 1.76, .08)
    with s.at(6.9, 0, -4, ry=W_): armchair_(s, ('vinyl', '#5a7a8a'))
    for x in (3.3, 5.8): panel_light(s, x, -4, H, 1.2, .6, .9, 8, light=x > 4)
    with Wd.on('w', -7): clock(s, 0, 2.2, .18)
    with Wd.on('w', -1): pinboard(s, 0, 1.6, 1.0, .7, 8)

    anc(s, 'start', 0, 14, N); anc(s, 'door', 0, 14.8, S_); anc(s, 'bay', 0, -11.6, N); anc(s, 'bed', 0, -13.15, S_)
    anc(s, 'side', 1.0, -12.9, W_); anc(s, 'side2', -1.0, -12.9, E); anc(s, 'foot', 0, -11.4, N); anc(s, 'head', .8, -14.3, -2.2)
    anc(s, 'hall', 0, 0, N); anc(s, 'mid', -.5, 4, E); anc(s, 'mid2', .5, 4, W_)
    ringa(s, 's', 6, 0, 8, .9)
    anc(s, 'ward', 4.6, -4, E); anc(s, 'wardbed', 3.6, -7.45, S_); anc(s, 'wardbed2', 6.2, -.55, N); anc(s, 'visitor', 4.6, -7.2, W_); anc(s, 'wardchair', 6.85, -4, W_)
    anc(s, 'wait', -1.2, 4.2, E); anc(s, 'wait2', -1.2, 4.78, E)
    s.paths['walk'] = [[0, -10.5], [0, 14]]
    return done(s, ('side', 'side2', 'foot', 'hall', 'bay', 'ward'))
