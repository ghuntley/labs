"""Better-made furniture and bar fittings for the pubs and clubs of the southern acts."""
from _south_art import *

DARK = ('s_darkwood', None)
BRASS = ('gold', '#b08a40')
CHROME = ('chrome', '#b4b6b8')


def slatchair(m, wood=DARK, seat=('s_hide', '#5a1e18'), n=5, fine_=True):
    """A pub chair with a slatted back and a drop-in seat. Sitter's hips over the origin."""
    with fine(m):
        M(m, wood)
        for sx in (-1, 1):
            m.beam((sx * .19, 0, .2), (sx * .18, .44, .18), .036)
            sweep(m, [(sx * .19, 0, -.25), (sx * .18, .44, -.19), (sx * .18, .7, -.22), (sx * .18, .93, -.27)], rrect(.036, .036, .008, 1), up=(1, 0, 0))
            m.beam((sx * .185, .18, -.22), (sx * .185, .18, .19), .02, .025)
        m.beam((-.18, .22, .19), (.18, .22, .19), .02, .025)
        m.box(-.2, .38, -.2, .2, .44, .21)
        m.beam((-.2, .88, -.26), (.2, .88, -.26), .028, .09)
        m.beam((-.18, .54, -.2), (.18, .54, -.2), .022, .04)
        for i in range(n):
            x = (i - (n - 1) / 2) * .3 / n; m.beam((x, .55, -.2), (x, .85, -.255), .035 if n > 3 else .06, .012)
        M(m, seat); seatpad(m, 0, .43, .01, .4, .4, .05, r=.02, puff=.01, n=5 if fine_ else 3)


def lowtable(m, w=1.1, d=.7, h=.72, top=DARK, r=0):
    """A pub table on cast-iron pedestals."""
    with fine(m):
        if r:
            M(m, top); m.lathe([(0, h - .04), (r - .015, h - .04), (r, h - .03), (r, h - .01), (r - .012, h), (0, h)], 28); xs = [0]
        else:
            top_(m, -w / 2, -d / 2, w / 2, d / 2, h, top, .04, .015); xs = [-w / 4, w / 4] if w > 1 else [0]
        m.m('paint', '#1a1816')
        for x in xs:
            m.lathe([(0, .06), (.06, .06), (.04, .14), (.028, .3), (.045, .36), (.028, .42), (.025, h - .1), (.08, h - .04)], 10, x, 0, 0)
            for i in range(3):
                a = i * 2.094 + .5; m.tube([(x, .12, 0), (x + .12 * math.cos(a), .08, .12 * math.sin(a)), (x + .24 * math.cos(a), .015, .24 * math.sin(a))], [.025, .02, .018], 6)
    if hasattr(m, 'solid'):
        if r: m.post(0, 0, r * .9, h)
        else: m.solid(-w / 2 + .03, -d / 2 + .03, w / 2 - .03, d / 2 - .03, h)


def settle(m, L, c='#5a241c', wood=DARK, back=1.1, tufted=True, mat='s_hide', plinth=None):
    """Fixed bench seating against the wall, from x=0 to L. Sitters at z=.36."""
    n = max(1, round(L / 1.1)); w = L / n
    with fine(m):
        M(m, plinth or wood); m.box(0, 0, 0, L, .34, .46, skip='bd'); m.box(0, .34, 0, L, back + .04, .07, skip='b')
        M(m, wood); moulding(m, 0, L, back + .04, [(0, 0), (.1, 0), (.12, .015), (.12, .05), (.1, .065), (0, .065)])
        for i in range(n):
            x = (i + .5) * w; m.m(mat, c)
            seatpad(m, x, .33, .3, w - .01, .5, .13, r=.05, puff=.015, n=6, wob=.006, seed=i)
            with m.at(x, (back + .45) / 2, .13, rx=-.1):
                if tufted: pad(m, 0, 0, 0, w - .01, back - .45, .12, .04, .008, 1, 16, (6, 3))
                else: pad(m, 0, 0, 0, w - .01, back - .45, .12, .04, .015, 1, 8, (5, 0))
    solid(m, 0, 0, L, .52, .9)


def barstool_(m, c='#5a1e18', h=.76):
    with fine(m):
        m.m('s_hide', c); m.lathe([(0, h - .08), (.16, h - .08), (.185, h - .06), (.185, h - .025), (.16, h), (0, h + .008)], 16)
        M(m, DARK); m.cyl(0, h - .12, 0, .15, .04, 12)
        for i in range(4):
            a = i * H90 + .78; m.rod((.21 * math.cos(a), 0, .21 * math.sin(a)), (.11 * math.cos(a), h - .1, .11 * math.sin(a)), .016, 6, .02)
        M(m, BRASS); hoop(m, 0, .28, 0, .175, .01, 16, 5)


def font_(m, x, y, z, i=0):
    """A beer font with an illuminated badge."""
    with fine(m), m.at(x, y, z):
        M(m, CHROME); m.lathe([(0, 0), (.05, 0), (.045, .015), (.025, .04), (.022, .26), (.03, .3), (0, .32)], 10)
        m.tube([(0, .24, 0), (0, .25, .07), (0, .22, .11), (0, .19, .11)], .011, 6)
        m.m('gloss', '#151515'); m.rod((0, .3, -.01), (0, .42, -.04), .012, 6, .016)
        with m.at(0, .4, .03):
            m.m('gloss', '#1a1a1a'); slabz(m, oval(.11, .14, 16), -.02, .015, .006, 1)
            pic2(m, 'pump%d' % (i % 5), 0, 0, .085, .11, .017, mat='s_printlit')


def handpull(m, x, y, z, i=0):
    with fine(m), m.at(x, y, z):
        M(m, BRASS); m.cyl(0, 0, 0, .035, .03, 10); m.rod((0, .03, 0), (0, .14, .02), .012, 6)
        with m.at(0, .13, .02, rx=.15):
            m.m('ceramic', '#e4dcc8'); m.lathe([(.015, 0), (.025, .06), (.024, .16), (.014, .2), (.02, .22), (0, .24)], 10)
            pic2(m, 'pump%d' % (i % 5), 0, .11, .05, .065, .027)


def barfront(m, L, front=DARK, top=DARK, h=1.08, d=.6, style='panel', taps=4, seed=0, glasses=6, pulls=0):
    """A bar counter from x=0 to L, customers at +Z."""
    r = random.Random(seed)
    with fine(m):
        M(m, front); m.box(0, .12, -d, L, h - .06, -.06, skip='d')
        m.m('matte', '#141010'); m.box(.02, 0, -d, L - .02, .12, -.12, skip='dt')
        if style == 'panel': fielded(m, 0, L, .14, h - .1, front, z=-.06)
        elif style == 'slats': slats(m, 0, L, .12, h - .06, front, .05, .025, .015, -.06)
        else: panels(m, 0, L, .12, h - .06, front, .9, .02, .006, -.06, sub=0)
        top_(m, -.06, -d - .03, L + .06, .1, h, top, .055, .02)
        M(m, top); moulding(m, -.03, L + .03, h - .1, [(0, 0), (.06, .01), (.1, .045), (0, .045)], -.06)
        M(m, BRASS); m.rod((.05, .2, .12), (L - .05, .2, .12), .024, 10)
        for x in np.arange(.3, L, 1.4): m.tube([(x, .2, .12), (x, .17, .05), (x, .17, -.06)], .013, 6); m.ball(x, .2, .12, .03, 8)
        x0 = L / 2 - (taps - 1) * .14
        for i in range(taps): font_(m, x0 + i * .28, h, -.42, i + seed)
        for i in range(pulls): handpull(m, L * .18 + i * .22, h, -.45, i + 1)
        if taps:
            M(m, CHROME); B(m, L / 2, h, -.3, taps * .28 + .1, .012, .16, bev=-1); m.m('matte', '#1a1a1a'); F(m, L / 2 - taps * .14, -.36, L / 2 + taps * .14, -.24, h + .013)
        for i in range(glasses):
            x = r.uniform(.3, L - .3)
            if abs(x - L / 2) < taps * .15: continue
            if i % 3 == 0: m.m('cloth', '#7a2a24'); B(m, x, h, -.12, .45, .008, .22, bev=-1)
            glass_(m, x + r.uniform(-.1, .1), h + .008, -.12, r.choice((0, .3, .6, 1)), r.choice(('lager', 'heavy', 'stout')), 10)
            if i % 2: ashtray_(m, x + .3, h, -.08, seed=i)
    solid(m, 0, -d, L, 0, h)


def backbar(m, L, wood=DARK, h=2.5, seed=0, glow='#8a5a28', mirror=True, bays=None, dense=1.):
    """Back bar against the wall from x=0 to L: fridges below, optics, mirrored shelves of spirits."""
    r = random.Random(seed); n = bays or max(1, round(L / 1.5)); w = L / n
    with fine(m):
        M(m, wood); m.box(0, 0, 0, L, .9, .5, skip='bd'); top_(m, 0, 0, L, .54, .94, wood, .04)
        M(m, wood); m.box(0, h, 0, L, h + .16, .36, skip='b'); moulding(m, 0, L, h + .16, [(0, 0), (.36, 0), (.4, .03), (.42, .08), (0, .08)])
        m.box(0, .94, 0, L, h, .02, skip='b')
        for i in range(n + 1):
            x = min(max(i * w, .05), L - .05); M(m, wood); m.box(x - .05, .94, 0, x + .05, h, .3, skip='b'); m.box(x - .065, .94, 0, x + .065, 1.06, .32, skip='b'); m.box(x - .065, h - .1, 0, x + .065, h, .32, skip='b')
        k = seed
        for i in range(n):
            x0, x1 = i * w + .06, (i + 1) * w - .06; cx = (x0 + x1) / 2
            # bottle fridge
            m.m('metal', '#2a2a2c'); m.box(x0 + .1, .1, .5, x1 - .1, .82, .52, skip='b')
            pic2(m, 'fridge', cx, .46, x1 - x0 - .28, .62, .523, mat='s_printlit', tint=.55)
            if mirror: m.m('chrome', '#8a8478'); Q(m, x0, .94, x1, h, .025)
            if glow: m.m('glow', glow); Q(m, x0 + .02, h - .05, x1 - .02, h - .025, .2); down(m, x0 + .02, .15, x1 - .02, .22, h - .004)
            if i % 2 == 0:  # optics
                M(m, CHROME); m.box(x0 + .05, 1.42, .02, x1 - .05, 1.46, .06, skip='b')
                for x in np.arange(x0 + .14, x1 - .1, .17):
                    M(m, CHROME); m.box(x - .02, 1.3, .06, x + .02, 1.46, .1, bev=-1); m.m('clear'); m.cyl(x, 1.28, .14, .025, .07, 8); m.m('matte', '#151515'); m.cyl(x, 1.24, .14, .012, .04, 6)
                    spirit(m, x, 1.35, .14, k, 8, 0, True); k += 3
                rows = (1.85, 2.2) if h > 2.45 else (1.8,)
            else: rows = (1.2, 1.62, 2.04) if h > 2.4 else (1.2, 1.62)
            for y in rows:
                if y > h - .3: break
                M(m, wood); m.box(x0, y - .03, .02, x1, y, .26, skip='b'); M(m, BRASS); m.rod((x0, y + .05, .25), (x1, y + .05, .25), .006, 5)
                if glow: m.m('glow', shade(glow, .7)); down(m, x0 + .02, .16, x1 - .02, .2, y - .032)
                x = x0 + .08
                while x < x1 - .06:
                    if r.random() < .8 * dense: spirit(m, x, y, .13 + r.uniform(-.02, .02), k, 8, r.uniform(-.3, .3)); k += r.choice((0, 1, 1, 3))
                    x += r.uniform(.11, .16) / dense
            if i % 2:  # glasses on the counter
                for j in range(5): glass_(m, x0 + .15 + j * .1, .94, .36, 0, seg=8)
            else:
                for j in range(6): beerbottle(m, x0 + .12 + j * .08, .94, .3 + (j % 2) * .05, j // 3, 6)


def till(m, x, y, z, ry=0):
    with fine(m), m.at(x, y, z, ry=ry):
        m.m('plastic', '#b8b0a0'); R(m, 0, 0, 0, .4, .1, .4, .01)
        m.extrude_x([(-.18, .1), (.18, .1), (.18, .14), (-.05, .24), (-.18, .24)], -.18, .18)
        with m.at(0, .19, .065, rx=-1.16): pic2(m, 'tillkeys', 0, 0, .3, .2, .003)
        m.m('plastic', '#2a2a2a'); B(m, .08, .24, -.12, .18, .08, .05); m.m('glow', '#1a6a40'); Q(m, .01, .265, .15, .3, -.094)


def dartboard(m, x, y, surround='#b8a888'):
    with fine(m), m.at(x, y, 0):
        m.m('matte', surround)
        with m.at(rx=H90): m.lathe([(.36, 0), (.36, .03), (.23, .035)], 28)
        m.m('matte', '#141414')
        with m.at(rx=H90): m.cyl(0, .02, 0, .23, .04, 28, caps=False)
        disc2(m, 'darts', 0, y * 0, .06, .23, 28)
        for a, b in ((.03, .1), (-.05, .02), (.06, -.08)):
            m.m('metal', '#999999'); m.rod((a, b, .06), (a, b + .01, .14), .004, 4); m.m('matte', '#a02020'); m.box(a - .015, b + .008, .13, a + .015, b + .012, .17, bev=-1); m.box(a - .002, b - .005, .13, a + .002, b + .025, .17, bev=-1)


def walllamp(s, x, y, p=.5, r=4, c='#ffb870', live=False, on=True):
    """A brass twin wall light."""
    with fine(s), s.at(x, y, 0):
        M(s, BRASS); s.box(-.04, -.08, 0, .04, .08, .02, skip='b')
        for sg in (-1, 1):
            M(s, BRASS); s.tube([(0, 0, .02), (sg * .08, -.04, .1), (sg * .14, .02, .13)], .008, 5)
            if on: s.m('glow', '#a8743c')
            else: s.m('linen', '#b8a080')
            s.lathe([(.08, .02), (.05, .15)], 12, sg * .14, 0, .13); s.lathe([(.05, .15), (.08, .02)], 12, sg * .14, 0, .13)
    if on: s.light(x, y, .45, c, p, r, 'lamp' if live else 'fill')


def shadelamp(s, x, y, z, H, c='#c88a40', p=1., r=6, lc='#ffb870', live=True, rad=.22, mat='glow'):
    """A pendant with a conical shade."""
    with fine(s):
        s.m('matte', '#1a1a1a'); s.rod((x, y + .15, z), (x, H, z), .006, 4)
        M(s, BRASS); s.cyl(x, y + .14, z, .03, .06, 8)
        s.m(mat, shade(c, .45) if mat == 'glow' else c); s.lathe([(rad, y - .05), (rad * .95, y - .02), (.06, y + .15)], 18, x, 0, z)
        s.m('glow', shade(lc, .7)); s.lathe([(.05, y + .14), (rad * .97, y - .045)], 18, x, 0, z)
    s.light(x, y - .3, z, lc, p, r, 'lamp' if live else 'fill')
