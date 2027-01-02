"""Fittings of a faded London hotel, shared by the `suite` and the `hotel` room of the last two chapters."""
from _south import *

PAPER = ('woodchip', '#a89a80')
MAROON = '#6a2a2c'
NAVY = ('carpet', tone('carpet', '#1e2c58', .9))
GOLD = '#96702c'


def goldbed(s, w=1.1, L=2.0, top=.55, made=True, seed=1, cover=True, col_=True):
    """A hotel bed with a scalloped, buttoned headboard and a gold satin spread. Head at -Z."""
    with fine(s):
        s.m('tweed', '#3a3040'); R(s, 0, .06, 0, w - .04, top - .24, L - .04, .02)
        s.m('wood', '#2a2018'); legs4(s, w - .15, L - .15, .06, .025)
        s.m('linen', '#e8e4da'); R(s, 0, top - .2, 0, w - .02, .2, L - .02, .05, 2)
        # headboard
        hw = w / 2 + .05; pts = [(-hw, .3), (hw, .3)]
        for i in range(25):
            u = 1 - i / 12; pts.append((u * hw, 1.0 + .38 * math.cos(u * H90) ** 1.5 + .05 * math.cos(u * 3 * PI) * (1 - abs(u))))
        s.m('velvet', GOLD); s.extrude(pts, -L / 2 - .08, -L / 2 - .01)
        s.m('velvet', shade(GOLD, .75)); s.tube([(x, y, -L / 2 - .01) for x, y in pts[2:]], .02, 5)
        s.m('velvet', shade(GOLD, .6))
        for j in range(3):
            for i in range(-3, 4):
                x = (i + (j % 2) * .5) * w / 7; y = .75 + j * .16
                if abs(x) < hw - .12 and y < .95 + .3 * math.cos(x / hw * H90): s.ball(x, y, -L / 2 - .005, .014, 5)
        s.m('linen', '#ece8de'); n = 1 if w < 1.25 else 2; pw = (w - .1) / n
        for i in range(n): cush(s, -w / 2 + .05 + (i + .5) * pw, top - .01, -L / 2 + .26, pw - .08, .13, .4, .6, 6, .006, seed + i, ry=(i - .5) * .06)
        if cover:
            s.m('velvet', GOLD)
            if made:
                drape(s, w, L - .5, top + .03, .3, .015, None, seed, .02, 'lrf', z0=.25)
                s.m('velvet', shade(GOLD, .85)); drape(s, w - .02, L - .02, top - .2, top - .24, .03, 20, seed + 3, 0, 'lrf')
                s.m('linen', '#ece8de'); R(s, 0, top + .01, -L / 2 + .58, w + .03, .05, .2, .02)
            else:
                drape(s, w, L - .8, top + .03, .3, .04, None, seed, .07, 'lrf', z0=.4)
    if col_: solid(s, -w / 2, -L / 2, w / 2, L / 2, top)


def bedside(s, on=True, light=True, phone=False):
    with fine(s):
        cabinet(s, .46, .6, .4, ('wood', '#4a2a1c'), 1, 1, 'doors')
        tlamp(s, -.06, .6, -.05, '#a8803a', '#e8c080', on and light, 1.0, .6, 4.5)
        if phone: tel(s, .1, .6, .08, '#d8ccb0', .4)
        else: ashtray(s, .12, .6, .1)


def washstand(s, w=.8):
    """A wide china basin on chrome legs, against the wall at z=0."""
    with fine(s):
        s.m('ceramic', '#eceae4')
        R(s, 0, .74, .25, w, .1, .5, .02); s.box(-w / 2, .84, 0, w / 2, .96, .04, skip='b')
        s.m('ceramic', '#c8ccc8')
        with s.at(0, .841, .28, rx=-H90, sc=(1.6, 1, 1)): disc(s, 0, 0, 0, .15, 20)
        s.m('chrome', '#c0c0c0')
        for sx in (-.25, .25):
            s.cyl(sx, .84, .1, .02, .08, 8); s.rod((sx, .9, .1), (sx * .8, .9, .2), .011, 6); s.box(sx - .04, .92, .09, sx + .04, .935, .11); s.box(sx - .01, .92, .06, sx + .01, .935, .14)
        for sx in (-w / 2 + .05, w / 2 - .05): s.cyl(sx, 0, .45, .014, .74, 6); s.rod((sx, .6, .45), (sx, .6, 0), .012, 6)
        s.rod((-w / 2 + .05, .6, .45), (w / 2 - .05, .6, .45), .012, 6); s.tube([(0, .74, .28), (0, .5, .28), (0, .45, .2), (0, .5, 0)], .02, 6)
        s.m('linen', '#e8e4d8'); hang(s, .05, .3, .62, .3, .47, 3, .015, rows=2)
        s.m('matte', '#e8c8c0'); R(s, -.3, .84, .3, .07, .025, .05, .01)
        s.m('clear'); s.cyl(.3, .84, .25, .03, .1, 10)
        mirror(s, 0, 1.55, w * .8, .8, '#4a2a1c', 'wood')
    solid(s, -w / 2, 0, w / 2, .5, .85)


def tallwin(s, w=1.3, y=.6, h=2.5, H=3.6, c=GOLD, closed=0., net=True, cw=.45):
    """Gold curtains with a pelmet, net curtains and a panelled apron."""
    top = min(H - .25, y + h + .3)
    drapes(s, 0, top, w, .03, c, 'velvet', closed, .16, cw)
    with fine(s):
        s.m('velvet', shade(c, .9)); s.box(-w / 2 - .35, top - .12, 0, w / 2 + .35, top + .14, .26, skip='b')
        s.m('velvet', shade(c, .65)); s.box(-w / 2 - .36, top - .16, .2, w / 2 + .36, top - .12, .27)
        s.m('paint', MAROON); s.box(-w / 2 - .1, 0, 0, w / 2 + .1, y - .03, .03, skip='bd')
        s.m('paint', shade(MAROON, 1.15)); s.box(-w / 2 + .05, .15, .03, w / 2 - .05, y - .15, .045, skip='b')
        for sx in (-1, 1): s.m('paint', MAROON); s.box(sx * (w / 2) - .1 * (sx < 0), y - .03, 0, sx * (w / 2) + .1 * (sx > 0), y + h + .1, .03, skip='b')
        s.box(-w / 2, y + h, 0, w / 2, y + h + .1, .03, skip='b')
        if net and closed < .8:
            # sheer nets either side of a gap, lit from behind
            for sx in (-1, 1):
                a, b = sorted((sx * w / 2, sx * w * .12)); s.m('linen', '#f4f0e6'); hang(s, a, b, y + h, y, -.08, 6, .015, rows=1, both=False)


def surround(s, w=.95, h=2.3, c=MAROON):
    """Architrave and overdoor round an opening centred on x=0."""
    with fine(s):
        s.m('paint', c)
        for sx in (-1, 1):
            a, b = sorted((sx * w / 2, sx * (w / 2 + .13))); s.box(a, 0, 0, b, h + .13, .04, skip='bd'); s.box(a - .01, 0, 0, b + .01, .28, .055, skip='bd')
        s.box(-w / 2 - .13, h, 0, w / 2 + .13, h + .13, .04, skip='b'); s.box(-w / 2 - .18, h + .13, 0, w / 2 + .18, h + .2, .08, skip='b')


def shutdoor(s, w=.95, h=2.3, c=MAROON, card=True, num=None):
    with fine(s):
        surround(s, w, h, c)
        with s.at(-w / 2, 0, .03): leaf_door(s, w, h, c)
        if card: notice(s, 0, 1.6, .2, .26, z=.07)
        if num: text(s, num, 0, 1.95, .07, .1, .4, 'gold', '#c8a048', bold=.04)


def rose(s, x, z, H, r=.5):
    with fine(s):
        s.m('plaster', '#e4dcc8'); s.lathe([(0, H - .08), (r * .2, H - .08), (r * .3, H - .04), (r * .6, H - .05), (r * .7, H - .02), (r, H - .02), (r * 1.05, H)], 24, x, 0, z)
        for i in range(12):
            with s.at(x, H - .05, z, ry=i / 12 * 2 * PI): s.ball(0, 0, r * .45, r * .08, 5, sy=.4, sz=1.6)


def sidechair(s, c='#6a2a2c'):
    chair_(s, ('wood', '#4a2a1c'), ('velvet', c), 'bar')
