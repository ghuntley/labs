"""Lebowski manor: the stair hall, the long gallery and the study, which is dressed two ways in the same place
so that every shared anchor holds. `bright` is the white study crowded with awards; `library` the panelled, firelit one."""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../own/early'))
from furn import *

SETS = {}
CREAM = ('plaster', '#d4c4a4'); WHITE = '#dcd4c2'; WALNUT = '#5a3420'; MAHOG = '#4a2618'; GILT = '#b8923e'
STONE = ('stone', '#cfc4ac')


def moulding(m, L, y, prof, mat, c=None, x0=0):
    """A run of moulding along X; prof = [(out, up)] from bottom to top."""
    with fine(m), m.use(mat, c):
        for (a, b), (c_, d) in zip(prof, prof[1:]):
            m.face([(x0, y + b, a), (x0 + L, y + b, a), (x0 + L, y + d, c_), (x0, y + d, c_)], (0, -(c_ - a), d - b + 1e-4))


def crown(m, L, H, mat='plaster', c=WHITE, k=1.):
    moulding(m, L, H - .32 * k, [(a * k, b * k) for a, b in [(0, 0), (.03, .01), (.04, .06), (.08, .08), (.1, .14), (.18, .2), (.2, .26), (.26, .27), (.26, .32)]], mat, c)


def runs(L, O, top=9, pad=0):
    c = 0
    for a, b in sorted((o['x'] - o['w'] / 2 - pad, o['x'] + o['w'] / 2 + pad) for o in O if o.get('y', 0) < top):
        if a - c > .05: yield c, a
        c = b
    if L - c > .05: yield c, L


def panels(m, a, b, y0, y1, mat, c, rows=1, w=.8, z=0):
    """Raised and fielded panelling on a wall."""
    n = max(1, round((b - a) / w)); pw = (b - a) / n; ph = (y1 - y0) / rows
    with fine(m), m.use(mat, c):
        bx(m, a, y0, z, b, y1, z + .02, skip='bd')
        for i in range(n):
            for j in range(rows):
                x, y = a + i * pw, y0 + j * ph; e = .07
                soft(m, x + e, y + e, z + .01, x + pw - e, y + ph - e, z + .04, .012, 1)
                qb(m, x + e + .05, y + e + .05, z + .04, x + pw - e - .05, y + ph - e - .05, z + .05, 'b')


def wainscot(m, L, O, h=1.0, mat='paint', c=WHITE, z=0):
    for a, b in runs(L, O, h):
        panels(m, a, b, .16, h, mat, c, 1, .9, z)
        with m.at(0, 0, z):
            moulding(m, b - a, h, [(0, -.03), (.05, -.02), (.07, .02), (.07, .05), (0, .06)], mat, c, a)
            with fine(m), m.use(mat, c): bx(m, a, 0, 0, b, .17, .04, skip='bd')


def pilaster(m, x, H, mat='paint', c=WHITE, w=.4):
    with fine(m), m.use(mat, c):
        bx(m, x - w / 2 - .04, 0, 0, x + w / 2 + .04, .3, .12, skip='bd'); bx(m, x - w / 2, .3, 0, x + w / 2, H - .3, .08, skip='b')
        for i in (-1, 0, 1): qb(m, x + i * w / 4 - .025, .5, .08, x + i * w / 4 + .025, H - .5, .09, 'b')
        bx(m, x - w / 2 - .03, H - .3, 0, x + w / 2 + .03, H - .15, .11, skip='b'); bx(m, x - w / 2 - .07, H - .15, 0, x + w / 2 + .07, H, .15, skip='b')


def surround(m, o, mat='paint', c=WHITE, t=.14):
    """A grand door case with an entablature."""
    x, w, h = o['x'], o['w'], o['h']
    casing(m, x, w, h, c, mat, t, .05)
    with fine(m), m.use(mat, c):
        for s in (-1, 1): bx(m, x + s * w / 2, 0, 0, x + s * (w / 2 + t + .02), .28, .07, skip='bd')
        bx(m, x - w / 2 - t, h + t, 0, x + w / 2 + t, h + t + .22, .06, skip='b')
        bx(m, x - w / 2 - t - .08, h + t + .22, 0, x + w / 2 + t + .08, h + t + .3, .16, skip='b')
        bx(m, x - w / 2 - t - .04, h + t + .18, 0, x + w / 2 + t + .04, h + t + .22, .11, skip='b')


def leaf(m, w, h, mat='paint', c=WHITE):
    """A tall panelled door leaf from x=0 to w."""
    with fine(m):
        with m.use(mat, c):
            bx(m, 0, 0, -.03, w, h, .03)
            for s in (-1, 1):
                for a, b in ((.15, .9), (1.05, h - .75), (h - .62, h - .14)):
                    for i in range(2):
                        pw = (w - .3) / 2; x = .11 + i * (pw + .08)
                        soft(m, x, a, s * .03 - .015, x + pw, b, s * .03 + .015, .01, 1)
        with m.use('gold', GILT):
            for s in (-1, 1): m.ball(w - .08, 1.05, s * .08, .035, 8); qb(m, w - .1, .95, s * .03, w - .06, 1.15, s * .04)


def doubledoor(m, o, mat='paint', c=WHITE, open_=1.6, z=-.1):
    w = o['w'] / 2
    with m.at(o['x'] - w, 0, z, ry=-open_): leaf(m, w, o['h'], mat, c)
    with m.at(o['x'] + w, 0, z, ry=open_, sc=(-1, 1, 1)): leaf(m, w, o['h'], mat, c)


def chandelier(m, x, y, z, H, r=.6, n=8, p=1.4, rng=10):
    with fine(m), m.at(x, y, z):
        with m.use('gold', GILT):
            m.rod((0, .6, 0), (0, H - y, 0), .012, 5)
            m.lathe([(0, -.35), (.05, -.3), (.03, -.2), (.1, -.1), (.06, 0), (.04, .2), (.08, .3), (.03, .45), (.05, .55), (0, .65)], 10)
            for tier, (rr, yy, nn) in enumerate(((r, 0, n), (r * .6, .32, n - 2))):
                for i in range(nn):
                    a = (i + tier * .5) * 2 * PI / nn; ca, sa = math.cos(a), math.sin(a)
                    m.tube([(ca * rr * t, yy - .12 * math.sin(t * PI) + .05 * t, sa * rr * t) for t in np.linspace(.05, 1, 6)], .012, 4)
                    m.cyl(ca * rr, yy + .05, sa * rr, .04, .02, 6)
            ring(m, 0, -.05, 0, r * .55, .012, 16, 4)
        for tier, (rr, yy, nn) in enumerate(((r, 0, n), (r * .6, .32, n - 2))):
            for i in range(nn):
                a = (i + tier * .5) * 2 * PI / nn; ca, sa = math.cos(a) * rr, math.sin(a) * rr
                with m.use('matte', '#f0e8d8'): m.cyl(ca, yy + .07, sa, .016, .12, 5, caps=False)
                with m.use('lamp', '#ffd8a0'): m.ball(ca, yy + .23, sa, .025, 6, sy=1.6)
                with m.use('chrome', '#d8d8d0'): m.ball(ca, yy - .08, sa, .02, 4, sy=2.2)
    with fine(m), m.use('plaster', WHITE): m.lathe([(0, H - .06), (r * .5, H - .05), (r * .6, H - .02), (r * .9, H - .02), (r, H)], 20, x, 0, z)
    if p: m.light(x, y - .2, z, '#ffc890', p, rng)


def torchere(m, h=1.75, p=.8):
    with fine(m):
        with m.use('gold', '#9a7a3a'): m.lathe([(0, 0), (.2, 0), (.18, .04), (.06, .1), (.025, .3), (.02, h - .4), (.05, h - .3), (.04, h - .2)], 10)
        with m.use('lamp', '#e8d0a8'): m.lathe([(.04, h - .22), (.16, h - .14), (.24, h - .02), (.25, h + .02)], 16); m.lathe([(.24, h + .02), (.04, h - .2)], 16)
    if p: m.light(0, h + .3, 0, '#ffd0a0', p, 8)


def pedestal(m, h=1.15, c=MAHOG, mat='wood'):
    with fine(m), m.use(mat, c):
        bx(m, -.2, 0, -.2, .2, .12, .2); m.lathe([(.16, .12), (.12, .2), (.09, .3), (.12, .5), (.08, h - .2), (.14, h - .1)], 12); bx(m, -.19, h - .1, -.19, .19, h, .19)


def bronze(m, kind=0):
    """A small bronze figure on a base."""
    with fine(m):
        with m.use('marble', '#3a3a38'): bx(m, -.1, 0, -.1, .1, .08, .1)
        with m.use('gold', '#6a5030'):
            m.tube([(0, .08, 0), (.02, .25, 0), (-.01, .4, .01), (0, .52, 0)], [.03, .035, .055, .05], 7, caps=True)
            m.tube([(.03, .4, 0), (.08, .25, .04), (.07, .08, .05)], [.03, .025, .02], 6)
            m.ball(0, .6, 0, .05, 8, sy=1.2)
            if kind == 0: m.tube([(-.04, .5, 0), (-.15, .62, 0), (-.22, .78, .02)], [.025, .02, .012], 5); m.tube([(.04, .5, 0), (.14, .42, .05), (.2, .36, .1)], [.025, .02, .012], 5)
            else: m.tube([(-.04, .5, 0), (-.12, .4, .05), (-.05, .35, .1)], [.025, .02, .012], 5); m.tube([(.04, .5, 0), (.12, .6, 0), (.05, .7, 0)], [.025, .02, .012], 5)


def urn(m, s=1., mat=STONE, flowers=False):
    with fine(m), m.at(sc=s):
        with m.use(*mat): m.lathe([(0, 0), (.16, 0), (.16, .05), (.08, .1), (.07, .18), (.22, .3), (.3, .48), (.28, .55), (.34, .6), (.34, .64), (.28, .64), (.25, .58), (0, .58)], 16)
        if flowers:
            for i in range(4):
                a = i * PI / 4; leafcard(m, 'flowers', (0, .5, 0), (0, 1, .01), .6, .7, side=(math.cos(a), 0, math.sin(a)), bend=0, n=1)
            for i in range(7): a = i * .9; leafcard(m, 'fern', (0, .58, 0), (math.cos(a), .5, math.sin(a)), .5, .3, bend=.5)


def console(m, w=1.4, c=MAHOG, top=('marble', '#d8d0c0'), h=.85):
    with fine(m):
        with m.use('wood', c):
            bx(m, -w / 2, h - .16, 0, w / 2, h - .04, .42, skip='b')
            with m.at(0, 0, .21): PR.legs(m, w - .12, .34, h - .15, .03)
            qb(m, -w / 2 + .06, .15, .2, w / 2 - .06, .18, .23)
        with m.use(*top): bx(m, -w / 2 - .03, h - .04, 0, w / 2 + .03, h, .46, skip='b')
        with m.use('gold', GILT):
            for s in (-1, 1): m.ball(s * w / 4, h - .1, .43, .018, 6)


def frenchchair(m, c='#cfc6b4', mat='linen'):
    """A loose-covered fauteuil with a pale frame."""
    with fine(m):
        with m.use('paint', '#d8ccb0'):
            PR.legs(m, .56, .52, .3, .028)
            for s in (-1, 1): m.tube(spline([(s * .3, .4, .22), (s * .32, .62, .25), (s * .32, .66, 0), (s * .28, .7, -.28)], 4), .025, 6)
            m.tube([(s_ * .3, .4, -.28) for s_ in (-1,)] + [(.3 * math.cos(a), .95 + .15 * math.sin(a), -.36) for a in np.linspace(PI, 0, 9)] + [(.3, .4, -.28)], .03, 6)
        with m.use(mat, c):
            cushion(m, -.32, .28, -.3, .32, .4, .32, .04); cushion(m, -.28, .38, -.24, .28, .48, .32, .05)
            with m.at(0, .42, -.3, rx=-.12): cushion(m, -.28, 0, -.05, .28, .6, .06, .05)
            for s in (-1, 1): cushion(m, s * .32 - .04, .66, -.15, s * .32 + .04, .71, .15, .02)


def chaise(m, c='#d8d0c0'):
    with fine(m):
        with m.use('wood', '#6a4a30'): PR.legs(m, .6, 1.6, .2, .03)
        with m.use('linen', c):
            cushion(m, -.36, .2, -.9, .36, .42, .9, .06)
            with m.at(0, .38, -.55, rx=-.7): cushion(m, -.34, 0, -.08, .34, .7, .08, .07)
            m.rod((-.34, .5, -.45), (.34, .5, -.45), .1, 10)


def bigdesk(m, c=MAHOG, w=2.2, d=1.05, h=.78):
    """A carved partners' desk; its owner sits at -Z."""
    desk(m, w, d, h, ('wood', c), '#2c3a2c')
    with fine(m):
        with m.use('gold', GILT):
            for s in (-1, 1):
                for z in (-1, 1): qb(m, s * (w / 2 - .08) - .03, .1, z * (d / 2 - .06) - .012, s * (w / 2 - .08) + .03, h - .1, z * (d / 2 - .06) + .012)
            qb(m, -w / 2 + .02, h - .075, d / 2 - .03, w / 2 - .02, h - .06, d / 2 - .02)
            m.ball(0, .45, d / 2 - .06, .06, 8, sz=.3)
        with m.use('wood', c):
            for s in (-1, 1): m.cyl(s * (w / 2 - .07), .08, d / 2 - .07, .04, h - .16, 8)


def deskstuff(m, h=.78, lamp=True):
    with fine(m):
        papers(m, .05, h + .004, -.1, 4, .12)
        with m.at(-.45, h, .25, ry=.3):  # a slanted desk diary
            with m.use('hide', '#1e1a18'): m.extrude_x([(-.12, 0), (.12, 0), (.12, .02), (-.12, .14)], -.16, .16)
            with m.at(0, .082, 0, rx=-1.107): pic(m, 'misc', 'page', 0, 0, .28, .22, .003, (.8, .8, .8))
        bookpile(m, .6, h, .25, 3); bookpile(m, -.75, h, -.25, 2)
        phone(m, .75, h, -.2, '#2a2622', PI + .4)
        with m.use('gold', GILT):  # inkstand and letter rack
            bx(m, .1, h, .28, .34, h + .02, .4); m.cyl(.16, h + .02, .34, .03, .05, 8); m.cyl(.28, h + .02, .34, .03, .05, 8)
            m.rod((.22, h, .3), (.25, h + .16, .26), .006, 4)
        with m.use('hide', '#5a2a20'): bx(m, -.2, h, .3, .05, h + .1, .42)
        if lamp:
            with m.at(-.8, h, .2, sc=.8): desklamp(m, 0, 0, 0, .9, 6)


def hearth(m, grand=False, H=4.4):
    """A fireplace against z = 0. The grand one has twisted columns and a deep carved overmantel."""
    w, ih, d = (1.5, 1.25, .55) if grand else (1.1, .95, .3)
    mat = ('stone', '#b8a484') if grand else ('marble', '#e4ded2')
    with fine(m):
        with m.use(*mat):
            for s in (-1, 1):
                bx(m, s * w / 2, 0, 0, s * (w / 2 + .45), ih + .4, d, skip='bd')
                bx(m, s * (w / 2 - .02), 0, 0, s * (w / 2 + .5), .2, d + .06, skip='bd')
                if grand:
                    for k in (.12, .33):
                        cx = s * (w / 2 + k)
                        m.tube([(cx + .035 * math.cos(t * 14), .25 + t * (ih - .3), d + .08 + .035 * math.sin(t * 14)) for t in np.linspace(0, 1, 40)], .055, 7)
                        bx(m, cx - .1, .2, d, cx + .1, .27, d + .18); bx(m, cx - .1, ih - .06, d, cx + .1, ih + .02, d + .18)
                else: bx(m, s * (w / 2 + .12), .3, d, s * (w / 2 + .32), ih - .05, d + .02, skip='b')
            bx(m, -w / 2, ih, 0, w / 2, ih + .4, d, skip='b')
            bx(m, -w / 2 - .55, ih + .4, 0, w / 2 + .55, ih + .48, d + .12, skip='b'); bx(m, -w / 2 - .6, ih + .48, 0, w / 2 + .6, ih + .55, d + .2, skip='b')
            bx(m, -w / 2 - .5, 0, d, w / 2 + .5, .03, d + .55, skip='d')
            if grand:
                m.extrude([(-.22, ih + .36), (.22, ih + .36), (.2, ih + .18), (0, ih + .05), (-.2, ih + .18)], d, d + .05)
                for s in (-1, 1):
                    for k in range(3): m.ball(s * (.4 + k * .25), ih + .2, d, .07, 8, sz=.4)
                bx(m, -w / 2 - .4, ih + .55, 0, w / 2 + .4, H, .25, skip='b')
                for s in (-1, 1): bx(m, s * (w / 2 + .15), ih + .55, .25, s * (w / 2 + .4), H, .35, skip='b')
                bx(m, -w / 2 - .5, H - .5, 0, w / 2 + .5, H - .35, .45, skip='b')
        with m.use('brick', '#2a2420'):
            m.quad((-w / 2, 0, .03), (w / 2, 0, .03), (w / 2, ih, .03), (-w / 2, ih, .03))
        with m.use('metal', '#1a1a1a'):
            for s in (-1, 1): qb(m, s * .35 - .02, 0, .1, s * .35 + .02, .15, d - .05); m.cyl(s * .4, 0, d - .02, .02, .4, 6)
            qb(m, -.4, .12, .15, .4, .15, d - .1)
        with m.use('gold', GILT):
            for s in (-1, 1): m.ball(s * .4, .43, d - .02, .045, 8)
            m.cyl(w / 2 + .75, 0, .25, .12, .03, 10); m.cyl(w / 2 + .75, 0, .25, .012, .75, 5)
            for i in range(3): a = i * 2.1; m.rod((w / 2 + .75 + .07 * math.cos(a), .08, .25 + .07 * math.sin(a)), (w / 2 + .75 + .07 * math.cos(a), .7, .25 + .07 * math.sin(a)), .008, 4)
        with m.use('bark', '#3a2c24'):
            for i in range(4): m.rod((-.35, .2 + (i > 1) * .1, .15 + (i % 2) * .14), (.35, .22 + (i > 1) * .1, .28 - (i % 2) * .12), .06, 7)
        top = ih + .55
        m.prop('early_mantelclock', 0, top, d * .6, 0, 1.8)
        for s in (-1, 1):
            with m.at(s * (w / 2 + .25), top, d * .6): PR.candlestick(m) if grand else urn(m, .45, ('gloss', '#2a4a7a'))
        if grand: painting(m, 'rumbold', 0, top + 1.05, 1.1, 1.4, .25)
        else: painting(m, 'country', 0, top + 1.0, 1.5, 1.1, 0)
    return d


def gallery(m, a, b, y0, y1, avoid=(), seed=0):
    """A wall crowded with framed citations and photographs."""
    r = random.Random(seed); y = y0; pool = [0, 1, 3, 4, 5, 6, 7, 10, 11, 12, 13, 15, 0, 1, 3, 4, 6]
    while y < y1 - .3:
        rowh = r.uniform(.38, .52); x = a + r.uniform(0, .15)
        while x < b - .35:
            h = rowh * r.uniform(.6, .85); w = h * 4 / 3; cx, cy = x + w / 2, y + rowh / 2 + r.uniform(-.03, .03)
            if x + w > b: break
            hit = [q for q in avoid if abs(cx - q[0]) < w / 2 + q[2] / 2 + .1 and abs(cy - q[1]) < h / 2 + q[3] / 2 + .1]
            if hit: x = max(q[0] + q[2] / 2 for q in hit) + .12; continue
            k = r.random(); fc, fm = (('#2a1e16', 'wood'), (GILT, 'gold'), ('#6a4a2a', 'wood'), ('#1a1a1a', 'paint'))[int(k * 4)]
            frame(m, 'awards', r.choice(pool), cx, cy, w, h, fc, fm, .03, 0, .03 if r.random() < .4 else 0)
            x += w + r.uniform(.14, .24)
        y += rowh + .06


def hero(m, i, x, y, w=.72, mount='#7a1a1a'):
    h = w * .75
    frame(m, 'awards', i, x, y, w + .14, h + .14, GILT, 'gold', .05)
    with fine(m), m.use('matte', mount): m.card(x, y - h / 2 - .07, .02, w + .14, h + .14)
    pic(m, 'awards', i, x, y, w, h, .024)
    return (x, y, w + .24, h + .24)


def keycase(m, x, y):
    w, h = .8, .6
    with fine(m):
        with m.use('wood', MAHOG): bx(m, x - w / 2 - .05, y - h / 2 - .05, 0, x + w / 2 + .05, y + h / 2 + .05, .03, skip='b')
        with m.use('wood', MAHOG):
            for a in ((-1, -1, 1, -1), (-1, 1, 1, 1)): bx(m, x - w / 2 - .05, y + a[1] * (h / 2 + .025) - .025, 0, x + w / 2 + .05, y + a[1] * (h / 2 + .025) + .025, .1)
            for s in (-1, 1): bx(m, x + s * (w / 2 + .025) - .025, y - h / 2, 0, x + s * (w / 2 + .025) + .025, y + h / 2, .1)
        with m.use('velvet', '#7a1420'): m.card(x, y - h / 2, .035, w, h)
        with m.use('gold', '#d8b048'):
            ring(m, x - .22, y + .05, .06, .08, .018, 16, 6, 'z'); ring(m, x - .22, y + .05, .06, .035, .01, 10, 4, 'z')
            m.rod((x - .14, y + .05, .06), (x + .3, y + .05, .06), .016, 8)
            for k in range(3): bx(m, x + .16 + k * .05, y - .07 + (k % 2) * .03, .05, x + .19 + k * .05, y + .05, .07)
            bx(m, x - .15, y - .24, .035, x + .15, y - .17, .045)
        with m.use('clear'): m.card(x, y - h / 2, .095, w, h)
    return (x, y, w + .1, h + .1)


def coffers(m, x0, z0, x1, z1, H, nx, nz, mat='wood', c=WALNUT):
    with fine(m), m.use(mat, c):
        m.quad((x0, H - .01, z0), (x1, H - .01, z0), (x1, H - .01, z1), (x0, H - .01, z1), sub=1.5)
        for i in range(nx + 1): x = x0 + (x1 - x0) * i / nx; bx(m, x - .12, H - .25, z0, x + .12, H, z1, skip='t')
        for j in range(nz + 1): z = z0 + (z1 - z0) * j / nz; bx(m, x0, H - .24, z - .12, x1, H, z + .12, skip='t')
    with fine(m), m.use('gold', GILT):
        for i in range(nx):
            for j in range(nz): m.cyl(x0 + (x1 - x0) * (i + .5) / nx, H - .06, z0 + (z1 - z0) * (j + .5) / nz, .12, .05, 8, .16)


def ironrail(m, pts, h=.95, step=.16):
    """Wrought balustrade with a wooden handrail along a 3D polyline at floor level."""
    P = [V(p) for p in pts]
    with fine(m):
        with m.use('wood', MAHOG): m.tube([p + V(0, h, 0) for p in P], .045, 8, caps=True)
        with m.use('metal', '#1c1a18'):
            m.tube([p + V(0, .12, 0) for p in P], .015, 4)
            for a, b in zip(P, P[1:]):
                n = max(1, int(np.linalg.norm(b - a) / step))
                for i in range(n):
                    q = a + (b - a) * i / n; m.rod(q, q + V(0, h, 0), .011, 4, caps=False)
                    if i % 3 == 1: m.ball(*(q + V(0, h * .5, 0)), .035, 6, sy=1.8)
        with m.use('wood', MAHOG):
            for q in (P[0], P[-1]): m.lathe([(.09, 0), (.09, .2), (.06, .3), (.08, .6), (.05, h), (.09, h + .05), (.04, h + .12), (.07, h + .2), (0, h + .28)], 10, *q)


def flight(m, w, n, rise=.18, run=.3, runner='#7a1e1e'):
    """Stone stair climbing toward -Z from the origin, solid beneath."""
    with fine(m):
        for i in range(n):
            with m.use('marble', '#d8d0c0'): bx(m, -w / 2, i * rise, -(i + 1) * run, w / 2, (i + 1) * rise, -i * run + .03, skip='db')
            with m.use('carpet', runner):
                y = (i + 1) * rise; rw = w / 2 - .25
                m.quad((-rw, y + .008, -i * run + .035), (rw, y + .008, -i * run + .035), (rw, y + .008, -(i + 1) * run), (-rw, y + .008, -(i + 1) * run))
                m.quad((-rw, i * rise, -i * run + .036), (rw, i * rise, -i * run + .036), (rw, y, -i * run + .036), (-rw, y, -i * run + .036))
        with m.use(*CREAM):
            L, T = n * run, n * rise
            for s in (-1, 1): m.face([(s * w / 2, 0, 0), (s * w / 2, 0, -L), (s * w / 2, T - .05, -L), (s * w / 2, .1, 0)], (s, 0, 0))
            m.face([(-w / 2, 0, -L), (w / 2, 0, -L), (w / 2, T, -L), (-w / 2, T, -L)], (0, 0, -1))


def shopbag(m, c):
    with fine(m):
        with m.use('matte', c): bx(m, -.18, 0, -.08, .18, .4, .08, skip='d')
        with m.use('matte', '#e8e0d0'): m.tube([(-.08, .4, 0), (-.05, .52, 0), (.05, .52, 0), (.08, .4, 0)], .008, 4); qb(m, -.1, .15, .08, .1, .25, .083, 'b')


# ------------------------------------------------------------------ the house
SX, SZ, SH = 5.4, -11.0, 4.4   # study half width, far wall, height
DX, DZ = 1.7, -7.6              # the desk
FZ = -3.4                       # fireplace on the east wall
FX = -.6                        # French doors


@reg
def manor():
    s = interior('manor', (-6, -14, 6, 23), SH, 21, .8, view='estate', viewY=-.4, viewR=34, viewDir=[0, -1], sun=[32, 215], viewGain=1.0, probe=[0, 1.7, -5], neglect=.12)
    s.meta['vb'] = [[-6, 0, -14], [6, 9, 23]]
    r = s.rng

    # ------------------------------------------------------------ study shell
    T = Rm(s, -SX, SZ, SX, 0, SH)
    T.op('s', 0, 1.9, 2.9, walk=True, t='door')
    T.op('n', FX, 2.4, 3.1, walk=True, t='french')
    T.op('n', DX + .5, 2.8, 3.0, .2, t='win', walk=True)
    T.op('e', -8.4, 1.6, 2.5, .7, t='win')
    T.op('w', -9.6, 1.3, 2.4, .8, t='win')
    T.shell(('plaster', '#d6c8ac'), ('parquet', '#7a4c2c'), ('plaster', '#dcd4c4'), T.ops, th=.3, skirt=None, cornice=False)
    for k, o in T.each():
        if o['t'] == 'win': window(s, o, '#3a3a34', max(3, int(o['w'] / .5)), 5, z=-.15, light=1.8, rng=11, trim=False)
        if o['t'] == 'french':
            window(s, o, '#3a3a34', 4, 6, z=-.15, light=1.8, rng=11, trim=False, f=.07)
            with fine(s), s.use('paint', '#3a3a34'): bx(s, o['x'] - .05, 0, -.19, o['x'] + .05, o['h'], -.11); bx(s, o['x'] - 1.2, 0, -.18, o['x'] + 1.2, .3, -.12)
    s.solid(-SX, SZ - .4, SX, SZ, 1.2)  # low, so that cameras may look out through the glass
    # the terrace outside
    with fine(s):
        s.m('slab', '#c8bca4'); bx(s, -9, -.5, -16, 9, -.02, SZ - .3)
        s.m(*STONE); bx(s, -9, 0, -16, 9, .15, -15.7); bx(s, -9, .85, -16, 9, .98, -15.7)
        for x in np.arange(-8.8, 9, .35): s.cyl(x, .15, -15.85, .06, .7, 6, .05, caps=False)
        s.m(*CREAM)
        with s.at(9, -.4, SZ - .3, ry=PI): wall(s, 18, 6, [dict(x=9 - FX, w=2.4, h=3.1, y=.4), dict(x=9 - DX - .5, w=2.8, h=3.0, y=.6)], .01)
    for x, z, k, sc in ((-6, -19, 'datepalm', 1), (-1.5, -19, 'ficus', 1.2), (3, -18.5, 'ficus', 1.2), (0.5, -23, 'oak', 1.4), (5, -22, 'sycamore', 1.3), (7, -19, 'cypress', 1), (1, -17.2, 'hedge', 1.6), (3, -17.2, 'hedge', 1.6), (-1, -17.2, 'hedge', 1.6), (-4, -17.5, 'birdofparadise', 1.3), (5, -17.5, 'bush', 1.4),
                        (13, -9, 'ficus', 1), (9, -6, 'palm', 1), (8.5, -11, 'oleander', 1.2), (-14, -11, 'oak', 1), (-8.5, -8, 'bush', 1.3), (-13, 6, 'ficus', 1), (-10, 10, 'datepalm', 1), (-16, 18, 'ficus', 1), (18, 17, 'oak', 1), (12, 21, 'palm', 1)):
        s.tree(k, x, z, sc, -.4, False)
    with s.at(-2.6, 0, -15.2): urn(s, 1.3, flowers=True)
    with s.at(4.2, 0, -15.2): urn(s, 1.3, flowers=True)
    tlight(s, 'library', FX + .6, 2.8, -11.6, '#ffd8b0', 1.6, 8, 'lamp')
    # colliders common to both dressings
    s.solid(DX - 1.1, DZ - .52, DX + 1.1, DZ + .52, .8)
    s.solid(SX - .75, FZ - 1.3, SX, FZ + 1.3, 1.6)
    G1, G2 = (DX - .55, DZ + 1.75), (DX + .75, DZ + 1.85)
    g1r, g2r = face_to(*G1, DX, DZ - .8), face_to(*G2, DX, DZ - .8)
    for (gx, gz), gr in ((G1, g1r), (G2, g2r)):
        with s.at(gx, 0, gz, ry=gr): s.solid(-.3, -.35, .3, .3, .6)
    fill(s, 0, 3, -5, .7, 12); fill(s, -2, 2.5, -3, .5, 10)
    for x, z in ((-2.5, -3), (2.5, -3), (-2.5, -8), (2.5, -7.5)): fill(s, x, 2.4, z, .8, 9, 1)
    fill(s, SX - 1.5, 1.0, FZ, 1.0, 7, 1)

    AW = [-2.6, -4.8, -7.0]  # awards along the west wall
    A4, MX = -4.3, -3.0     # fourth award and the mirror on the north wall

    # ------------------------------------------------------------ the bright study
    with variant(s, 'bright', False):
        for k in 'nsew':
            with T.side(k):
                L, O = T.len(k), T.ops.get(k, [])
                wainscot(s, L, O, .95); crown(s, L, SH)
                moulding(s, L, 3.55, [(0, 0), (.03, .01), (.03, .05), (0, .06)], 'paint', WHITE)
        for k, o in T.each():
            if o['t'] == 'door': surround(s, o); doubledoor(s, o, 'paint', WHITE, 1.75)
            else:
                curtains(s, o['x'], o['y'] + o['h'] + .25, o['w'] + .3, .05, '#d8ccb4', 'linen', .14)
                with fine(s), s.use('linen', '#e4dcc6'): bx(s, o['x'] - o['w'] / 2 - .5, o['y'] + o['h'] + .1, .05, o['x'] + o['w'] / 2 + .5, o['y'] + o['h'] + .45, .25, skip='b')
        with T.side('w'):
            U = [T.u('w', z) for z in AW]
            av = [keycase(s, U[0], 1.65), hero(s, 7, U[1], 1.7, .8, '#1e2a44'), hero(s, 8, U[2], 1.65, .76)]
            av.append((T.u('w', -1.2), 1.7, .8, .6)); gallery(s, .4, T.u('w', -8.6), 1.1, 3.3, av, 3)
        with T.side('n'):
            u4, um = T.u('n', A4), T.u('n', MX)
            av = [hero(s, 9, u4, 1.7, .84, '#e8e0cc'), (um, 1.7, .62, .8)]
            gallery(s, .2, T.u('n', FX) - 1.75, 1.1, 3.3, av, 5)
            with fine(s):  # the novelty magazine cover with a mirror in it
                with s.use('wood', '#1a1a1a'): bx(s, um - .3, 1.3, 0, um + .3, 2.1, .03, skip='b')
                with s.use('gloss', '#c01818'): s.card(um, 1.33, .032, .54, .74)
                with s.use('matte', '#f0ece4'): s.card(um, 1.37, .034, .46, .66)
                with s.use('early_mirror'): s.card(um, 1.4, .036, .4, .5)
            s.extra['mirror'] = [MX, 1.7, SZ + .04, .46, .66]
        with T.side('s'):
            gallery(s, .5, 3.9, 1.2, 3.2, (), 11); gallery(s, 6.9, 10.3, 1.2, 3.2, (), 12)
        with T.side('e'): gallery(s, T.u('e', -7.0), T.u('e', -4.8), 1.2, 3.1, (), 13); gallery(s, T.u('e', -2.0), 10.5, 1.3, 3.0, (), 14)
        with T.by('w', -3.7, .05):
            console(s, 1.1); trophy(s, -.3, .85, .22, 1.1, 0); trophy(s, 0, .85, .2, 1.3, 1); trophy(s, .3, .85, .22, 1.0, 2)
        with T.by('w', -5.9, .05):
            console(s, 1.1)
            with s.at(0, .85, .22): plant(s, 'flowers', 1.3, '#e8e4dc')
            s.prop('early_horse', .35, .85, .22, .3, 1.4)
        with s.at(DX, 0, DZ): bigdesk(s, '#6a3a24'); deskstuff(s)
        for (gx, gz), gr in ((G1, g1r), (G2, g2r)):
            with s.at(gx, 0, gz, ry=gr): frenchchair(s)
        with T.by('e', FZ): hearth(s, False)
        with s.at(-2.6, 0, -7.6, ry=.9): chaise(s)
        with s.at(-4.9, 0, -1.9): torchere(s)
        with s.at(4.8, 0, -6.6): torchere(s)
        with s.at(4.6, 0, -10.2): plant(s, 'palm', 1.3, '#e0d8c8', 'gloss')
        with s.at(-4.9, 0, -8.4): pedestal(s); s.prop('bust', 0, 1.15, 0, 1.2, 1.1)
        with s.at(2.4, 0, -.6): pedestal(s)
        with s.at(2.4, 1.15, -.6): bronze(s, 0)
        with s.at(-2.4, 0, -.6): pedestal(s)
        with s.at(-2.4, 1.15, -.6): bronze(s, 1)
        rug(s, -1.6, -4.6, 2.6, 3.8, 1)
        rug(s, DX, DZ + .6, 3.2, 4.4, 0, 0, .014)
        chandelier(s, -1.6, 3.3, -6.0, SH, .55, 8, 1.0)

    # ------------------------------------------------------------ the firelit library
    with variant(s, 'library', False):
        for k in 'nsew':
            with T.side(k):
                L, O = T.len(k), T.ops.get(k, [])
                s.m('panel', '#6a3c24'); wall(s, L, SH, O, .05, z=.03)
                wainscot(s, L, O, 1.0, 'wood', WALNUT, .03)
                with s.at(0, 0, .03): crown(s, L, SH - .2, 'wood', WALNUT, 1.2)
        coffers(s, -SX, SZ, SX, 0, SH, 5, 5)
        for k, o in T.each():
            with s.at(0, 0, .03):
                if o['t'] == 'door': surround(s, o, 'wood', WALNUT, .18); doubledoor(s, o, 'wood', WALNUT, 1.75)
                else:
                    curtains(s, o['x'], o['y'] + o['h'] + .3, o['w'] + .2, .05, '#7a2a1c', 'velvet', .16)
                    with fine(s), s.use('wood', WALNUT): bx(s, o['x'] - o['w'] / 2 - .55, o['y'] + o['h'] + .15, .05, o['x'] + o['w'] / 2 + .55, o['y'] + o['h'] + .5, .3, skip='b')
                    with fine(s), s.use('gold', GILT): qb(s, o['x'] - o['w'] / 2 - .55, o['y'] + o['h'] + .15, .3, o['x'] + o['w'] / 2 + .55, o['y'] + o['h'] + .19, .31)
        with T.side('w'), s.at(0, 0, .04):
            shelves(s, .6, 3.2, 3.3, .36, 0, 'wood', WALNUT); shelves(s, 5.6, 8.4, 3.3, .36, 0, 'wood', WALNUT)
            painting(s, 'battle', 4.4, 2.3, 1.8, 1.4)
            with s.at(4.4, 0, .05):
                cabinet(s, 1.8, .95, .5, ('wood', MAHOG), ('marble', '#5a5048'), 3, 1)
                s.prop('early_horse', -.5, .95, .25, .2, 1.6)
                with s.at(.55, .95, .25): urn(s, .6, ('gloss', '#3a4a6a'))
                with s.at(0, .95, .25): PR.candlestick(s)
            with fine(s), s.use('gold', GILT): s.rod((.6, 3.0, .45), (8.4, 3.0, .45), .015, 5)
        with T.side('n'), s.at(0, 0, .04):
            painting(s, 'dupont', 1.4, 2.3, 1.3, 1.6)
            with s.at(1.4, 0, .05):
                console(s, 1.6, MAHOG, ('marble', '#4a4440'))
                s.prop('bust', 0, .85, .22, 0, 1.0)
                for q in (-.6, .6):
                    with s.at(q, .85, .22): PR.candlestick(s)
        with T.side('s'), s.at(0, 0, .04):
            shelves(s, .5, 3.7, 3.3, .36, 0, 'wood', WALNUT); shelves(s, 7.1, 10.3, 3.3, .36, 0, 'wood', WALNUT)
        with T.side('e'), s.at(0, 0, .04):
            with s.use('tapestry'): s.card(T.u('e', -6.0), 1.3, .03, 1.8, 2.2)
            with fine(s), s.use('gold', GILT): s.rod((T.u('e', -6.0) - 1.05, 3.52, .05), (T.u('e', -6.0) + 1.05, 3.52, .05), .02, 6)
            painting(s, 'naval', T.u('e', -10.2), 2.2, .9, .7)
        with T.by('e', FZ): hearth(s, True, SH)
        with s.at(DX, 0, DZ): bigdesk(s, MAHOG); deskstuff(s)
        for (gx, gz), gr in ((G1, g1r), (G2, g2r)):
            with s.at(gx, 0, gz, ry=gr): clubchair(s, '#5a2a1c', 'hide', .85)
        rug(s, 0, -5.2, 5.6, 8.0, 0, 0, .012, False)
        with s.at(-3.6, 0, -5.6, ry=E): s.prop('early_chesterfield', 0, 0, 0, 0, 1.15)
        with s.at(-2.5, 0, -5.6):
            table(s, .6, 1.1, .45, ('wood', MAHOG)); bookpile(s, 0, .45, .2, 3)
            with s.use('clear'): s.lathe([(0, 0), (.06, 0), (.07, .12), (.02, .2), (.025, .26)], 10, 0, .45, -.25)
            with s.use('gloss', '#8a4a10'): s.cyl(0, .46, -.25, .06, .08, 10)
        for x, z in ((SX - .6, FZ - 1.75), (SX - .6, FZ + 1.75), (-2.6, SZ + .9)):
            with s.at(x, 0, z): candelabra(s, 1.75, 5, .7, 6)
        with s.at(-4.4, 0, -9.6): s.prop('globe', 0, 0, 0, 0, 1.1)
        with s.at(4.7, 0, -10.3):
            pedestal(s, .7)
            tablelamp(s, 0, .7, 0, 1.4, '#3a4a3a', '#e0b080', 1.0, 7)
        with s.at(-4.3, 0, -1.3, ry=2.3): armchair_up(s, '#6a2a20', 'early_damask')
        chandelier(s, -2.2, 3.2, -6.2, SH, .6, 10, 1.0)
        tlight(s, 'library', 0, 2.6, -4.5, '#ffb070', .5, 9, 'lamp')
    # fire in the hearth
    with s.part('fire'), T.by('e', FZ), fine(s):
        with s.use('glow', '#ff4a10'):
            for i in range(14): s.ball(r.uniform(-.35, .35), .16, r.uniform(.15, .4), .05, 6, sy=.5)
        s.effect('fire', 0, .22, .28, s=.9, t='fire')
        s.effect('glow', 0, .7, .9, s=2.6, i=.18, c='#ff8030', t='fire')
        tlight(s, 'fire', 0, 1.0, 1.5, '#ff8a40', 1.6, 9, 'fire')

    # ------------------------------------------------------------ the long hall
    HX, HZ0, HZ1 = 2.1, .3, 13.0
    Hl = Rm(s, -HX, HZ0, HX, HZ1, SH)
    Hl.op('n', 0, 1.9, 2.9, walk=True, t='door'); Hl.op('s', 0, 3.0, 3.9, kind='round', walk=True, t='arch')
    Hl.op('e', 2.6, 3.6, 3.6, kind='seg', walk=True, t='alcove')
    Hl.op('w', 6.5, 1.4, 2.6, .7, t='win'); Hl.op('w', 10.3, 1.4, 2.6, .7, t='win')
    Hl.shell(CREAM, ('checker', None), ('plaster', '#ece6d8'), Hl.ops, th=.3, skirt=None, cornice=False)
    s.m('marble', '#cfc6b4'); s.quad((-1, 0, .3), (1, 0, .3), (1, 0, 0), (-1, 0, 0)); s.quad((-1.6, 0, 13.3), (1.6, 0, 13.3), (1.6, 0, 13), (-1.6, 0, 13))
    for k in 'nsew':
        with Hl.side(k):
            L, O = Hl.len(k), Hl.ops.get(k, [])
            wainscot(s, L, O, 1.05, 'wood', '#6a4028'); crown(s, L, SH)
    for k, o in Hl.each():
        if o['t'] == 'door': surround(s, o, 'wood', '#6a4028', .16)
        elif o['t'] == 'win': window(s, o, WHITE, 3, 6, z=-.15, light=1.6, rng=9); curtains(s, o['x'], 3.6, o['w'] + .2, .05, '#8a6a3a', 'velvet', .14)
        else: casing(s, o['x'], o['w'], o['h'], '#6a4028' if o['t'] == 'arch' else WHITE, 'wood' if o['t'] == 'arch' else 'paint', .16, .06, o['kind'])
    for z in (4.8, 8.4, 12.2):
        for k in 'ew':
            with Hl.by(k, z): pilaster(s, 0, SH - .3, 'paint', WHITE)
        with fine(s), s.use('plaster', WHITE): bx(s, -HX, SH - .25, z - .2, HX, SH, z + .2, skip='t')
    # Brandt's alcove
    Al = Rm(s, HX + .3, .6, 4.4, 4.6, 3.8)
    Al.op('w', 2.6, 3.6, 3.6, kind='seg', walk=True)
    Al.shell(CREAM, ('checker', None), ('plaster', '#ece6d8'), Al.ops, th=.3, skirt=None, cornice=True)
    s.m('checker'); s.quad((HX, 0, 4.4), (HX + .3, 0, 4.4), (HX + .3, 0, .8), (HX, 0, .8))
    with Al.by('e', 2.6):
        cabinet(s, 2.2, .95, .6, ('wood', MAHOG), ('wood', '#5a3020'), 4, 1); s.solid(-1.1, 0, 1.1, .62, 1)
        with s.at(0, .95, 0):
            shelfunit(s, 2.0, 1.5, .34, 3, ('wood', MAHOG), 'books')
        tablelamp(s, -.8, .95, .45, 1.0, '#2a4a3a', '#e8c898', 1.0, 6)
        phone(s, .7, .95, .45, '#1e1c1a', -.3)
        with fine(s), s.use('plastic', '#c8c0b0'):  # fax machine
            bx(s, .15, .95, .3, .5, 1.07, .58); qb(s, .2, 1.07, .32, .45, 1.25, .33)
        papers(s, -.3, .95, .47, 2, .05)
    fill(s, 3.3, 2.5, 2.6, .6, 6); fill(s, 3.3, 2.5, 2.6, .5, 6, 1)
    # along the hall
    with Hl.by('e', 6.6):
        console(s, 1.6); s.solid(-.8, 0, .8, .46, .9); painting(s, 'frith', 0, 2.3, 1.8, 1.3)
        with s.at(0, .85, .22): plant(s, 'flowers', 1.4, '#2a4a7a')
        for q in (-.6, .6): s.prop('early_hallchair', q * 2.4, 0, .35, 0, 1, solid=False)
    with Hl.by('e', 10.3):
        s.prop('clock', 0, 0, .25, 0, 1.05)
        for q in (-1.1, 1.1): painting(s, 'beatrix' if q < 0 else 'rumbold', q, 2.1, .7, .9)
    with Hl.by('w', 2.6):
        console(s, 1.4); s.solid(-.7, 0, .7, .46, .9); mirror(s, 0, 2.1, 1.1, 1.6, GILT, 'gold', True)
        with s.at(-.4, .85, .22): urn(s, .55, ('gloss', '#e8e4dc'))
        tablelamp(s, .35, .85, .22, 1.2, '#8a6a3a', '#e8c898', .9, 7)
    with Hl.by('w', 8.4, .1): sconce(s, 0, 2.1, p=.6)
    with Hl.by('e', 8.4, .1): sconce(s, 0, 2.1, p=.6)
    with Hl.by('e', 4.8, .1): sconce(s, 0, 2.1, p=0)
    with Hl.by('w', 4.8, .1): sconce(s, 0, 2.1, p=.6)
    for z in (3.0, 6.6, 10.3): chandelier(s, 0, 3.45, z, SH, .38, 6, 1.0, 8); fill(s, 0, 2.6, z, .6, 8)
    s.solid(-6, .3, -HX - .3, 13); s.solid(4.7, .3, 6, 13); s.solid(HX + .3, 4.9, 6, 13)

    # ------------------------------------------------------------ the stair hall
    ZX0, ZX1, ZZ0, ZZ1, ZH = -6, 6, 13.3, 23, 9.0
    F = Rm(s, ZX0, ZZ0, ZX1, ZZ1, ZH)
    F.op('n', 0, 3.0, 3.9, kind='round', walk=True, t='arch')
    F.op('s', 0, 2.4, 3.8, kind='round', t='front')
    F.op('s', -3.6, 1.5, 3.4, 1.0, kind='round', t='win'); F.op('s', 3.6, 1.5, 3.4, 1.0, kind='round', t='win')
    F.op('e', 18.2, 2.4, 5.0, 2.2, kind='round', t='win'); F.op('w', 18.2, 2.0, 4.6, 2.6, kind='round', t='win')
    F.shell(CREAM, ('checker', None), ('plaster', '#ece6d8'), F.ops, th=.3, skirt=None, cornice=False)
    for k in 'nsew':
        with F.side(k):
            L, O = F.len(k), F.ops.get(k, [])
            wainscot(s, L, O, 1.05, 'wood', '#6a4028'); crown(s, L, ZH, k=1.6)
    for k, o in F.each():
        if o['t'] == 'arch': casing(s, o['x'], o['w'], o['h'], '#6a4028', 'wood', .2, .08, 'round')
        elif o['t'] == 'win': window(s, o, WHITE, 4, 7, z=-.15, light=2.2, rng=14, trim=False); curtains(s, o['x'], o['y'] + o['h'] + .2, o['w'] + .3, o['y'] - .3, '#8a2a20', 'velvet', .15)
        else:
            casing(s, o['x'], o['w'], o['h'], '#6a4028', 'wood', .2, .08, 'round')
            with s.use('glass', '#e0c8a0'): arch.fill(s, o, -.2)
            doubledoor(s, dict(o, h=2.6), 'wood', MAHOG, 0, -.12)
            with fine(s), s.use('wood', MAHOG):
                bx(s, o['x'] - 1.2, 2.6, -.2, o['x'] + 1.2, 2.7, -.08)
                for a in np.linspace(.4, PI - .4, 5): s.beam((o['x'], 2.65, -.15), (o['x'] + 1.2 * math.cos(a), 2.6 + 1.2 * math.sin(a), -.15), .04)
    # the grand stair climbs the west wall to a gallery over the arch
    n, rise, run = 24, .19, .28; top = n * rise; z0 = 21.6; z1 = z0 - n * run
    with s.at(-5.0, 0, z0): flight(s, 2.0, n, rise, run)
    s.solid(-6, ZZ0, -4.0, z0 - .3, 3)
    with fine(s):
        s.m('wood', '#6a4028'); bx(s, -6, top - .4, ZZ0, 6, top, z1 + .0); bx(s, 4.2, top - .4, z1, 6, top, ZZ1)
        s.m('plaster', WHITE); bx(s, -4, top - .5, z1 - .05, 4.2, top - .38, z1 + .05)
        s.m('carpet', '#7a1e1e'); s.quad((-5.8, top + .01, z1 - .2), (5.8, top + .01, z1 - .2), (5.8, top + .01, ZZ0 + .2), (-5.8, top + .01, ZZ0 + .2))
    ironrail(s, [(-4.05, .2, z0), (-4.05, top, z1), (4.25, top, z1), (4.25, top, ZZ1 - .1)])
    for x in (-2.4, 2.4, 4.4):
        with fine(s): column(s, x, z1 - .2, top - .4, .2, ('marble', '#d8d0c0'))
    with fine(s): column(s, 4.4, 19.5, top - .4, .2, ('marble', '#d8d0c0'))
    with F.side('n'):
        for x in (2.5, 6, 9.5):
            with s.at(0, top, 0): door(s, dict(x=x, w=1.2, h=2.5, y=0), .1, '#6a4028', 'wood', frame=WHITE)
        for x in (4.25, 7.75): painting(s, 'dupont' if x < 6 else 'beatrix', x, top + 2.0, .8, 1.0)
    with F.by('e', 16.0): painting(s, 'country', 0, 2.3, 1.6, 1.2)
    with F.by('e', 20.8):
        console(s, 1.6); s.solid(-.8, 0, .8, .46, .9); painting(s, 'boats', 0, 2.3, 1.6, 1.2)
        with s.at(0, .85, .22): plant(s, 'flowers', 1.4, '#e8e4dc')
    with s.at(2.6, 0, 19.0):
        PR.roundtable(s.m('wood', MAHOG)); s.post(0, 0, .55, .8)
        with s.at(0, .76, 0): urn(s, .8, ('gloss', '#e8e4dc'), True)
    with s.at(-2.2, 0, 22.4): plant(s, 'palm', 1.1, '#d8d0c0', 'gloss')
    with s.at(3.0, 0, 22.4): plant(s, 'palm', 1.3, '#d8d0c0', 'gloss')
    with s.at(-3.3, 0, 14.0): pedestal(s, 1.3, '#d8d0c0', 'marble'); s.prop('bust', 0, 1.3, 0, .5, 1.3); s.post(0, 0, .25, 1.5)
    chandelier(s, 0, 5.6, 18.8, ZH, 1.0, 12, 2.2, 14)
    fill(s, 0, 4, 18.5, 1.2, 14); fill(s, 0, 3, 18.5, .8, 14, 1); fill(s, 0, 6.5, 14.5, .6, 10, 1)
    s.effect('shaft', 5.8, 6.5, 18.2, d=[-1, -.8, .2], len=8, w=1.4, i=.05, sun=1)

    # ------------------------------------------------------------ things dropped along the way
    with s.part('trail'), fine(s):
        cols = ['#e8a0b8', '#f0ece4', '#2a2a2a', '#e8c060', '#80b8c8', '#c83a3a']
        for i, (x, z) in enumerate(((.6, 21), (-.7, 19.4), (.9, 17.2), (-.3, 15.5), (.7, 12.2), (-.8, 10.6), (.5, 9.2), (-.6, 7.4), (.8, 5.8), (-.5, 3.6), (.4, 2.0))):
            with s.at(x, 0, z, ry=r.uniform(0, 6)):
                k = i % 4
                if k == 0: shopbag(s, cols[i % 6])
                elif k == 1:
                    with s.at(0, .08, 0, rx=PI / 2): shopbag(s, cols[(i + 2) % 6])
                elif k == 2:
                    with s.use('matte', cols[i % 6]): s.cyl(0, 0, 0, .2, .25, 14)
                    with s.use('matte', '#f0ece4'): s.cyl(.1, .25, .05, .21, .04, 14)
                else:
                    with s.use('linen', '#e8c040'): PR.heapof(s, 0, .04, 0, .6, .08, .4, seed=i)
                    with s.use('gloss', '#e04a8a'):
                        for q in (-.1, .1): soft(s, q - .04, 0, .3, q + .04, .06, .52, .02, 1); qb(s, q - .01, 0, .3, q + .01, .1, .32)

    # ------------------------------------------------------------ anchors and cameras
    A_ = dict(ANCHORS['manor'])
    A_.update(start=(0, 21.2, N), door=(0, 22.0, N), hall=(-.3, 7.6, N), hall2=(.5, 6.0, S_), trail=(.3, 8.6, N),
              cabinet=(3.2, 2.6, E), cabinet2=to(2.2, 3.6, 3.2, 2.6), studydoor=(0, 1.0, N), study=(0, -1.4, N),
              award1=(-4.2, AW[0], W_), award2=(-4.2, AW[1], W_), award3=(-4.2, AW[2], W_), award4=(A4, SZ + 1.2, N), mirror=(MX, SZ + 1.0, N),
              guide=to(-3.6, -3.7, -4.2, -4.8),
              desk=(DX, DZ - .95, S_), guest=(*G1, g1r), guest2=(*G2, g2r), aide=to(DX + 1.75, DZ - .5, G1[0], G1[1]),
              fire=(SX - 1.75, FZ, E), fire2=to(SX - 3.3, FZ + .9, SX - 1.75, FZ), fire3=to(SX - 3.0, FZ - 1.3, SX - 1.75, FZ),
              rug=(-1.6, -4.6, N), mid=(-.6, -4.4, N), floor=(.6, -3.4, S_), french=(FX + .6, SZ - 1.3, S_),
              # extras
              stairs=to(-2.5, 21.5, -5, 19), foyer=(0, 17.5, N), landing=(0, 14.1, S_, top), desktab=(DX, DZ, S_, .78), cabtop=(4.0, 2.6, W_, .95),
              arrive=(4.2, -6.2, W_), beside=to(DX - 1.8, DZ - .3, DX, DZ - .9), chaise=(-2.6, -7.6, .9), plaque=(-4.5, -1.2, W_), sofa=(-3.6, -5.6, E),
              bust=to(-3.9, -8.2, -4.9, -8.4), trophy=(-4.3, -3.7, W_), hallend=(0, 3.5, S_))
    contract(s, A_)
    s.extra['plaque'] = [-SX + .03, 1.7, -1.2, .7, .5]
    cam(s, 'hall', (.9, 1.7, 12.6), (-.2, 1.5, 2), 52)
    cam(s, 'study', (-3.6, 2.3, -.7), (1.2, 1.2, -7.5), 62)
    cam(s, 'fire', (.6, 1.5, FZ + 2.4), (SX - 1.4, 1.2, FZ - .2), 50)
    cam(s, 'desk', (DX + .15, 1.4, DZ + 1.3), (DX, 1.22, DZ - .95), 40)
    cam(s, 'guest', (DX + .5, 1.4, DZ - .7), (G1[0], 1.1, G1[1]), 42)
    cam(s, 'stairs', (2.5, 1.6, 22.2), (-3, 3.2, 15.5), 66)
    cam(s, 'overhead', (.6, 4.1, -3.39), (.6, 0, -3.4), 62)
    cam(s, 'awards', (-1.2, 1.7, -1.2), (-5.4, 1.8, -6.5), 58)
    cam(s, 'cabinet', (-1.2, 1.6, 4.6), (3.2, 1.3, 2.6), 50)
    cam(s, 'french', (0, 1.5, -7.6), (FX + .6, 1.4, SZ - 1.3), 50)
    cam(s, 'back', (-.8, 1.7, 1.2), (.2, 1.6, 12), 52)
    dress_with(s, 'acts/early/gfx/manor.js')
    return fold(s)
