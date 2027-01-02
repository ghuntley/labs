"""Furniture, lighting fixtures, clutter and machinery. Each piece stands on the origin facing +Z."""
from kit import *

BOOKC = ['#7a2a22', '#2e4a6a', '#3a5a32', '#8a5a2a', '#5a2e4a', '#a07a3a', '#4a3020', '#8a3a2a']
PASTEL = ['#c86a8a', '#7a8ac8', '#d8a04a', '#6aa88a', '#a07ac0', '#d87a5a', '#5a9ab0']
POTC = ['#ff40c8', '#40e070', '#4088ff', '#ffc030', '#ff5030', '#a860ff', '#30d8e0', '#ff80b8']


def leg(m, x, z, h, r=.035, y=0, n=8, turned=True):
    if turned: m.lathe([(r * .6, 0), (r * .8, h * .1), (r * .7, h * .5), (r * 1.3, h * .7), (r * .8, h * .82), (r * 1.1, h * .88), (r * 1.1, h)], x, y, z, n)
    else: m.box(x, y, z, r * 1.6, h, r * 1.6, bev=0)


def table(m, w=1.6, d=.9, h=.78, mat=('wood', '#6a4428'), top=None, t=.05):
    m.use(*(top or mat)); m.box(0, h - t, 0, w, t, d, bev=.015)
    m.use(*mat); m.box(0, h - t - .1, 0, w - .16, .1, d - .16, bev=.01)
    for sx in (-1, 1):
        for sz in (-1, 1): leg(m, sx * (w / 2 - .12), sz * (d / 2 - .12), h - t - .1, .04)


def round_table(m, r=.6, h=.78, mat=('wood', '#6a4428'), top=None, n=20):
    m.use(*(top or mat)); m.cyl(0, h - .05, 0, r, .05, n, bev=.015)
    m.use(*mat); m.lathe([(.0, 0), (r * .5, 0), (r * .45, .05), (.08, .15), (.06, h * .4), (.1, h * .55), (.05, h * .75), (.12, h - .05)], n=10)


def cloth_table(m, r=1.0, h=.8, mat=('linen', '#f0ece4'), drop=.7, n=32):
    m.use(*mat); G = []; Cc = []
    rows = [(r + .08, h - drop), (r + .05, h - drop * .5), (r + .02, h - .03), (r - .02, h + .01), (0, h + .01)]
    for i, (rr, y) in enumerate(rows):
        amp = [.07, .04, .005, 0, 0][i]
        G.append([((rr + amp * sin(k / n * 2 * pi * 10)) * sin(2 * pi * k / n), y, (rr + amp * sin(k / n * 2 * pi * 10)) * cos(2 * pi * k / n)) for k in range(n + 1)])
        Cc.append([((.8 + .2 * sin(k / n * 2 * pi * 10)) if i < 2 else 1,) * 3 for k in range(n + 1)])
    m.grid(G, C=Cc, wrap=True, sharp=80)


def chair(m, mat=('wood', '#6a4428'), seat=('velvet', '#8a1c24'), h=1.0, w=.46):
    m.use(*mat)
    for sx in (-1, 1):
        m.box(sx * (w / 2 - .03), 0, w / 2 - .03, .04, .44, .04, bev=0); m.box(sx * (w / 2 - .03), 0, -w / 2 + .03, .04, h, .04, bev=0)
    m.box(0, .4, 0, w, .05, w, bev=.01); m.box(0, h - .08, -w / 2 + .03, w, .08, .04, bev=.01)
    m.use(*seat); m.cushion(0, .44, 0, w - .02, .07, w - .02, .15, 2); m.cushion(0, .58, -w / 2 + .03, w - .1, h - .7, .05, .15, 2)


def armchair(m, mat=('velvet', '#8a1c24'), wood=('wood', '#5a3a24'), w=.85, h=1.15, trim=None):
    d = .8; m.use(*wood)
    for sx in (-1, 1):
        for sz in (-1, 1): leg(m, sx * (w / 2 - .08), sz * (d / 2 - .08), .2, .035)
    m.use(*mat)
    m.cushion(0, .18, 0, w, .22, d, .12, 3); m.cushion(0, .36, .06, w - .26, .14, d - .14, .25, 3)
    m.cushion(0, .3, -d / 2 + .1, w - .06, h - .3, .2, .2, 3, rx=-6)
    for s in (-1, 1):
        m.cushion(s * (w / 2 - .08), .3, .02, .16, .32, d - .05, .2, 2); m.rod((s * (w / 2 - .08), .62, -d / 2 + .1), (s * (w / 2 - .08), .62, d / 2), .1, 8)
    if trim:
        m.use(*trim); m.tube(spline([(-w / 2 + .05, .6, -d / 2 + .2), (-w / 2 + .05, h - .15, -d / 2 + .14), (0, h + .02, -d / 2 + .12), (w / 2 - .05, h - .15, -d / 2 + .14), (w / 2 - .05, .6, -d / 2 + .2)], 4), .025, 6)


def sofa(m, w=2.0, mat=('velvet', '#8a1c24'), wood=('wood', '#5a3a24'), trim=('gold', None)):
    d = .85; m.use(*wood)
    for sx in (-1, 1):
        for sz in (-1, 1): leg(m, sx * (w / 2 - .1), sz * (d / 2 - .1), .2, .04)
    m.use(*mat); m.cushion(0, .18, 0, w, .22, d, .1, 3)
    n = max(2, round(w / .8))
    for i in range(n): cw = (w - .36) / n; m.cushion(-w / 2 + .18 + cw * (i + .5), .37, .08, cw - .02, .14, d - .2, .25, 3)
    m.cushion(0, .3, -d / 2 + .1, w - .1, .75, .2, .2, 3, rx=-5)
    for s in (-1, 1): m.cushion(s * (w / 2 - .1), .3, 0, .2, .35, d, .2, 2); m.rod((s * (w / 2 - .1), .65, -d / 2), (s * (w / 2 - .1), .65, d / 2), .12, 8)
    if trim: m.use(*trim); m.tube(spline([(-w / 2 + .1, .9, -d / 2 + .2), (0, 1.1, -d / 2 + .18), (w / 2 - .1, .9, -d / 2 + .2)], 6), .03, 6)


def bench(m, w=1.6, mat=('wood', '#6a4a30')):
    m.use(*mat); m.box(0, .4, 0, w, .06, .38, bev=.01)
    for s in (-1, 1): m.box(s * (w / 2 - .2), 0, 0, .06, .4, .32, bev=0)


def stool(m, mat=('wood', '#6a4a30'), h=.45):
    m.use(*mat); m.cyl(0, h - .05, 0, .18, .05, 12)
    for i in range(3): a = i * 2.09; m.rod((cos(a) * .17, 0, sin(a) * .17), (cos(a) * .1, h - .04, sin(a) * .1), .02, 5)


def cabinet(m, w=1.4, h=1.0, d=.5, mat=('wood', '#6a4428'), knob=('gold', None), drawers=0, top=None):
    from arch import panel
    m.use(*mat); m.box(0, 0, 0, w - .04, .1, d - .04, bev=.01); m.box(0, .1, 0, w, h - .15, d, bev=.015)
    m.use(*(top or mat)); m.box(0, h - .05, 0, w + .06, .05, d + .05, bev=.015)
    if drawers:
        k = drawers; dh = (h - .2) / k
        for i in range(k):
            y = .12 + i * dh; m.use(*mat); m.box(0, y + .01, d / 2, w - .1, dh - .03, .03, bev=.01)
            m.use(*knob)
            for s in ((-.25, .25) if w > .8 else (0,)): m.ball(s * w, y + dh / 2, d / 2 + .04, .025, 6)
    else:
        k = max(1, round(w / .6)); pw = (w - .08) / k
        for i in range(k):
            x = -w / 2 + .04 + pw * (i + .5); m.use(*mat); panel(m, x, .16, pw - .06, h - .3, .025, .05, d / 2)
            m.use(*knob); m.ball(x + (pw * .35 if i % 2 == 0 else -pw * .35), h * .6, d / 2 + .05, .025, 6)


def book(m, x, y, z, w, h, d, c, rz=0, ry=0, band=True):
    m.use('paint', c); m.box(x, y, z, w, h, d, bev=0, rz=rz, ry=ry)
    if band and not rz and not ry: m.use('paint', '#c8a050'); m.box(x, y + h * .75, z + d / 2, w * .9, h * .05, .006, bev=0)


def book_row(m, x0, x1, y, z, h=.32, d=.22, pal=BOOKC, fill=.95):
    r = m.r; x = x0 + .01
    while x < x1 - .06:
        if r.random() < .05: x += r.uniform(.05, .15); continue
        if r.random() < .05 and x < x1 - .35:
            for i in range(r.randint(2, 4)): m.use('paint', r.choice(pal)); m.box(x + .15, y + i * .05, z, .28, .05, d, bev=0, ry=r.uniform(-8, 8))
            x += .32; continue
        w = r.uniform(.03, .07); hh = h * r.uniform(.7, 1)
        if r.random() < fill: book(m, x + w / 2, y, z + r.uniform(-.02, .01), w, hh, d, mulc(r.choice(pal), r.uniform(.7, 1.2)), band=r.random() < .6)
        x += w + .003


def flat_books(m, x0, x1, y, z, h=.35, names=('books0', 'books1')):
    """Cheap row of spines from the atlas."""
    n = max(1, round((x1 - x0) / (h * 4)))
    for i in range(n):
        w = (x1 - x0) / n; m.decal(m.r.choice(names), x0 + w * (i + .5), y + h / 2, z, w, h)


def bookcase(m, w=2.0, h=3.0, d=.45, mat=('wood', '#5a3a24'), rows=None, real=2, pal=BOOKC, names=('books0', 'books1'), base=.5, trim=None):
    """Back against z=-d/2."""
    m.use(*mat)
    m.box(0, 0, -d / 2 + .02, w, h, .04, bev=0)
    for s in (-1, 1): m.box(s * (w / 2 - .04), 0, 0, .08, h, d, bev=.01)
    m.box(0, 0, 0, w, base, d, bev=.01); m.box(0, h - .1, .02, w + .1, .14, d + .06, bev=.02)
    if trim: m.use(*trim); m.box(0, h - .14, d / 2, w, .04, .03, bev=0)
    rows = rows or max(1, int((h - base - .1) / .42)); rh = (h - base - .1) / rows
    for i in range(rows):
        y = base + i * rh; m.use(*mat); m.box(0, y - .03, 0, w - .1, .04, d - .02, bev=0)
        if i < real: book_row(m, -w / 2 + .08, w / 2 - .08, y + .01, .02, min(.36, rh - .08), d * .6, pal)
        else: flat_books(m, -w / 2 + .08, w / 2 - .08, y + .01, d * .15, rh - .05, names)


def shelf(m, w=1.5, d=.3, y=0, mat=('wood', '#6a4428')):
    m.use(*mat); m.box(0, y - .04, 0, w, .04, d, bev=.008)
    for s in (-1, 1): m.extrude([(0, 0), (d * .8, 0), (0, -.2)], .03, m=M(s * w * .38, y - .04, -d / 2, -90))


def bed(m, w=2.0, l=2.4, wood=('paint', '#e8e0d0'), cover=('silk', '#b8a0d0'), posts=2.8, drape=('silk', '#d8c8f0')):
    """Head at -z."""
    m.use(*wood); m.box(0, .2, 0, w, .25, l, bev=.02)
    m.extrude([(-w / 2, 0), (w / 2, 0), (w / 2, 1.2)] + [(w / 2 * cos(pi * i / 10), 1.2 + .4 * sin(pi * i / 10)) for i in range(1, 10)] + [(-w / 2, 1.2)], .08, z=-l / 2, bev=.02)
    m.box(0, .2, l / 2, w, .6, .08, bev=.02)
    for sx in (-1, 1):
        for sz in (-1, 1):
            H = posts or 1.0; m.lathe([(.07, 0), (.08, .5), (.05, .7), (.07, 1.0), (.04, H * .6), (.05, H)], sx * w / 2, 0, sz * l / 2, 8); m.ball(sx * w / 2, H + .05, sz * l / 2, .07, 8)
    m.use('linen', '#f4f0ea'); m.cushion(0, .42, 0, w - .08, .25, l - .1, .1, 3)
    for s in (-1, 1): m.cushion(s * w * .24, .64, -l / 2 + .35, w * .4, .18, .45, .35, 3)
    m.use(*cover); m.cushion(0, .5, l * .15, w + .04, .24, l * .68, .12, 3); m.box(0, .25, l * .15, w + .06, .35, l * .68, bev=.03)
    if posts and drape:
        m.use(*wood)
        for s in (-1, 1): m.box(s * w / 2, posts - .1, 0, .06, .1, l, bev=0); m.box(0, posts - .1, s * l / 2, w, .1, .06, bev=0)
        m.use(*drape)
        from arch import swag
        swag(m, 0, posts, w, .4, l / 2 + .04, 3)
        for s in (-1, 1):
            with m.at(s * (w / 2 + .04), 0, 0, 90 * s): swag(m, 0, posts, l, .4, 0, 3)
            for sz in (-1, 1): m.drape(s * (w / 2 - .15), posts - .1, sz * l / 2, .5, posts - .2, 3, .05, tie=(.6, .35, s), rows=6)


# ---------------------------------------------------------------- lights
def candle(m, x, y, z, h=.18, r=.025, lit=True):
    m.use('matte', '#f0e6cc'); m.cyl(x, y, z, r, h, 6, bev=0)
    if lit: flame(m, x, y + h, z, r * 1.1)


def flame(m, x, y, z, r=.03, c='#ffb050'):
    m.use('glow', c); m.lathe([(0, 0), (r, r), (0, r * 3.2)], x, y, z, 5, sharp=90)


def candlestick(m, h=.3, mat=('gold', None)):
    m.use(*mat); m.lathe([(.07, 0), (.06, .02), (.015, .06), (.025, h * .5), (.012, h * .8), (.04, h)], n=8); candle(m, 0, h, 0)


def candelabra(m, h=1.6, mat=('gold', None), arms=5, light=True):
    m.use(*mat); m.lathe([(.2, 0), (.18, .05), (.04, .2), (.03, h * .5), (.06, h * .55), (.03, h * .6), (.03, h), (.06, h + .05)], n=8)
    candle(m, 0, h + .05, 0, .22)
    for i in range(arms - 1):
        a = i * 2 * pi / (arms - 1); d = V((cos(a), 0, sin(a))); m.use(*mat)
        m.tube(spline([V((0, h - .2, 0)), d * .15 + V((0, h - .25, 0)), d * .25 + V((0, h - .05, 0))], 3), .012, 4, cap=False)
        p = d * .25; m.cyl(p.x, h - .07, p.z, .04, .03, 6, bev=0); candle(m, p.x, h - .04, p.z, .18)
    if light: m.light(0, h + .4, 0, '#ffb060', 6, 8, kind='candle')


def sconce(m, mat=('gold', None), light=False, n=2):
    """On a wall at the origin."""
    m.use(*mat); m.box(0, -.15, .02, .12, .3, .04, bev=.01)
    for i in range(n):
        x = (i - (n - 1) / 2) * .25; m.use(*mat)
        m.tube(spline([(0, 0, .03), (x * .6, -.08, .18), (x, .05, .25)], 3), .015, 4, cap=False); m.cyl(x, .04, .25, .045, .03, 6, bev=0); candle(m, x, .07, .25)
    if light: m.light(0, .4, .5, '#ffb060', 8, 9, kind='candle')


def chandelier(m, r=1.0, drop=2.0, n=10, mat=('metal', '#3a3430'), tiers=2, light=20, crystal=False):
    """Hangs from the origin down by `drop`."""
    y = -drop; m.use(*mat); m.rod((0, 0, 0), (0, y - .3, 0), .02, 5)
    m.lathe([(0, -.5), (.08, -.35), (.12, -.2), (.05, 0), (.08, .3), (.03, .6)], 0, y, 0, 8)
    for t in range(tiers):
        rr, yy, k = r * (1 - .4 * t), y + t * .45, max(4, n - 4 * t)
        m.use(*mat); m.torus(0, yy, 0, rr, .03, 20, 4)
        for i in range(k):
            a = 2 * pi * (i + .5 * t) / k; d = V((cos(a), 0, sin(a))); p = d * rr + V((0, yy, 0)); m.use(*mat)
            if i % 2 == 0: m.tube(spline([V((0, yy + .3, 0)), d * rr * .5 + V((0, yy - .15, 0)), p], 3), .018, 4, cap=False)
            m.cyl(p.x, yy, p.z, .06, .04, 6, bev=0); candle(m, p.x, yy + .04, p.z, .2, .03)
            if crystal: m.use('lamp', '#fff0d8'); m.lathe([(0, -.16), (.025, -.08), (0, 0)], p.x, yy - .02, p.z, 4, smooth=False)
    if light: m.light(0, y - .2, 0, '#ffc080', light, 16, kind='lamp', flicker=.08)


def lantern(m, s=1.0, c='#ffc070', light=0, hang=0):
    with m.at(sc=s):
        m.use('metal', '#2e2c2a'); m.cyl(0, 0, 0, .12, .04, 6, bev=0); m.lathe([(.15, .3), (.05, .42), (0, .46)], n=6, smooth=False)
        for i in range(6): a = i * pi / 3; m.rod((sin(a) * .11, .04, cos(a) * .11), (sin(a) * .11, .3, cos(a) * .11), .01, 4, cap=False)
        if hang: m.rod((0, .45, 0), (0, .45 + hang / s, 0), .01, 4, cap=False)
        m.use('glow', c); m.cyl(0, .05, 0, .09, .24, 6, bev=0)
    if light: m.light(0, .2 * s, 0, c, light, 10, kind='lantern')


def torch(m, light=12):
    m.use('metal', '#2e2c2a'); m.box(0, -.15, .02, .1, .3, .04, bev=0); m.rod((0, 0, 0), (0, .1, .25), .02, 5)
    m.lathe([(.03, 0), (.1, .15), (.12, .2)], 0, .05, .27, 8); flame(m, 0, .22, .27, .08, '#ff9030')
    if light: m.light(0, .6, .6, '#ff9040', light, 12, kind='torch')


def fireplace(m, w=3.0, h=2.0, d=.9, mat=('trim', '#d8ccb4'), hood=6.0, top=None, logs=True):
    """Back on z=0, opening facing +Z."""
    ow, oh = w * .6, h * .68
    from arch import hole, frame, prof_cornice, run
    m.use(*mat)
    P = hole(0, 0, ow, oh, 'seg')
    m.extrude([(-w / 2, 0), (-ow / 2, 0)] + [p for p in P[::-1] if p[1] > 0] + [(ow / 2, 0), (w / 2, 0), (w / 2, h), (-w / 2, h)], d, z=d / 2, bev=.02)
    frame(m, P, .14, .06, d, True, 2)
    for s in (-1, 1): m.box(s * (w / 2 - .15), 0, d, .3, h, .12, bev=.02); m.box(s * (w / 2 - .15), 0, d + .02, .4, .25, .16, bev=.02)
    m.use(*(top or mat)); m.box(0, h, d / 2 + .08, w + .4, .16, d + .3, bev=.03); m.box(0, h - .12, d / 2 + .04, w + .2, .12, d + .18, bev=.02)
    m.box(0, 0, d + .3, w + .4, .06, .7, bev=.02)
    if hood:
        m.use(*mat); m.box(0, h + .16, d * .4, w * .95, hood - h, d * .8, bev=.03, taper=(.6, .7))
    m.use('dark', '#2a2624'); m.box(0, 0, .05, ow, oh, .1, bev=0); m.box(0, 0, d / 2, ow, .03, d, bev=0)
    if logs:
        m.use('bark', '#3a2a20')
        for i, (a, yy) in enumerate(((10, .15), (-15, .15), (40, .3), (-35, .3))):
            with m.at(0, yy, d * .5, a): m.rod((-.4, 0, 0), (.4, 0, 0), .08, 6)
        m.use('glow', '#ff5010'); m.blob(0, .05, d * .5, .4, (1.2, .2, .6), 1)
        for i in range(7): flame(m, m.r.uniform(-.35, .35), .15, d * .5 + m.r.uniform(-.1, .1), m.r.uniform(.07, .13), m.r.choice(['#ff7020', '#ff9030', '#ffb040']))
        m.use('metal', '#2a2826')
        for s in (-1, 1): m.rod((s * .5, 0, d * .8), (s * .5, .4, d * .8), .025, 5); m.ball(s * .5, .42, d * .8, .05, 6)


# ---------------------------------------------------------------- small things
def vase(m, h=.5, c='#4a6aa0', kind=0, mat='gloss'):
    m.use(mat, c); r = h * .3
    P = [[(r * .5, 0), (r, h * .4), (r * .5, h * .8), (r * .6, h)], [(r * .6, 0), (r * 1.1, h * .5), (r * .9, h * .9), (r, h)], [(r * .4, 0), (r * .9, h * .25), (r * .3, h * .6), (r * .45, h)]][kind % 3]
    m.lathe([(0, 0)] + P + [(P[-1][0] * .85, h), (0, h * .9)], n=12, sharp=70)


def bouquet(m, h=.6, cols=('#e04060', '#f0f0e8', '#f0a0c0'), n=9, pot='#e8e4dc'):
    vase(m, h * .45, pot, 0); r = m.r
    for i in range(n):
        a = i * 2.4; d = h * .25 * sqrt((i + .5) / n); p = V((cos(a) * d, h * (.75 + .25 * (1 - d / (h * .3))), sin(a) * d))
        m.use('matte', '#4a7a30'); m.rod((0, h * .4, 0), p, .008, 3, cap=False)
        m.use('matte', r.choice(cols)); m.ball(p.x, p.y, p.z, h * .08, 6, sc=(1, .7, 1))
    m.use('matte', '#3e6a2a')
    for i in range(6): a = i * 1.05; m.ball(cos(a) * h * .2, h * .55, sin(a) * h * .2, h * .1, 5, sc=(1, .4, 1))


def plant(m, h=1.4, pot='#b06a48', kind='broad'):
    m.use('matte', pot); m.lathe([(0, 0), (.18, 0), (.26, .4), (.29, .42), (.29, .48), (.25, .48), (0, .44)], n=12)
    m.use('leaf')
    for i in range(5):
        a = i * 1.26; ax = V((cos(a), 0, sin(a))) * h * .4
        m.card((0, .4 + h * .4, 0), ax, V((sin(a) * .1, h * .4, cos(a) * .1)), kind, shade=1.0, shade0=.6, nfix=(sin(a) * .4, 1, cos(a) * .4))


def urn(m, h=1.0, mat=('trim', '#d8ccb4'), flowers=True):
    m.use(*mat); r = h * .35
    m.box(0, 0, 0, r * 1.3, h * .12, r * 1.3, bev=.02)
    m.lathe([(r * .55, h * .12), (r * .25, h * .3), (r * .3, h * .4), (r * .9, h * .6), (r, h * .85), (r * 1.1, h * .95), (r * 1.1, h), (r * .9, h), (0, h * .9)], n=14, sharp=60)
    if flowers:
        m.use('hedge'); m.blob(0, h, 0, r * .95, (1, .6, 1), 1)
        for i in range(14):
            a = i * 2.4; e = (i / 14) * 1.3; m.use('matte', m.r.choice(['#e04060', '#f4f0e8', '#f0c040', '#e880b0']))
            m.lathe([(0, -r * .12), (r * .17, 0), (0, r * .12)], cos(a) * cos(e) * r * .9, h + sin(e) * r * .58, sin(a) * cos(e) * r * .9, 5, sharp=120)


def bottle(m, x=0, y=0, z=0, h=.3, c='#40e070', kind=0, n=8, mat='potion', label=False):
    r = h * .28; P = [
        [(r * .5, 0), (r, h * .2), (r * .9, h * .45), (r * .3, h * .62), (r * .3, h * .88)],
        [(r * .7, 0), (r * .7, h * .55), (r * .28, h * .7), (r * .28, h * .88)],
        [(r, 0), (r, h * .08), (r * .28, h * .65), (r * .28, h * .88)],
        [(r * .9, 0), (r, h * .1), (r, h * .55), (r * .7, h * .62)],
        [(r * .4, 0), (r * .8, h * .3), (r * .25, h * .7), (r * .25, h * .95)]][kind % 5]
    m.use(mat, c); m.lathe(P, x, y, z, n, sharp=70)
    top = P[-1]; m.use('matte', '#9a7048'); m.cyl(x, y + top[1] - .01, z, top[0] * 1.05, h * .12, 6, bev=0)
    if label: m.use('paper'); m.lathe([(P[1][0] * 1.03, h * .18), (P[1][0] * 1.03, h * .4)], x, y, z, 6, a0=-50, a1=50)


def bottle_row(m, x0, x1, y, z, h=.3, gap=(.1, .2), n=6):
    x = x0 + .08
    while x < x1 - .08:
        bottle(m, x, y, z + m.r.uniform(-.04, .04), h * m.r.uniform(.6, 1.1), m.r.choice(POTC), m.r.randrange(5), n); x += m.r.uniform(*gap)


def goblet(m, x, y, z, mat=('gold', None)):
    m.use(*mat); m.lathe([(.04, 0), (.01, .03), (.01, .09), (.045, .13), (.05, .2)], x, y, z, 8)


def plate(m, x, y, z, r=.13):
    m.use('gloss', '#f4f0e8'); m.lathe([(r * .6, 0), (r, .02), (r * .6, .008), (0, .008)], x, y, z, 10)


def fruit(m, x, y, z, n=7):
    m.use('gold'); m.lathe([(.06, 0), (.02, .05), (.03, .1), (.18, .16), (.2, .2)], x, y, z, 10)
    for i in range(n):
        a = i * 2.4; d = .1 if i < 5 else .03; m.use('gloss', m.r.choice(['#c02a20', '#e8a020', '#80a030', '#6a2a6a']))
        m.ball(x + cos(a) * d, y + .22 + (.08 if i >= 5 else 0), z + sin(a) * d, .055, 6)


def stack(m, x, y, z, n=4, pal=BOOKC):
    for i in range(n):
        with m.at(x, y + i * .06, z, m.r.uniform(-20, 20)):
            m.use('paint', m.r.choice(pal)); m.box(0, 0, 0, .26, .06, .34, bev=.005); m.use('paper'); m.box(.012, .01, 0, .245, .04, .32, bev=0)


def open_book(m, x, y, z, ry=0, s=1.0, page='page0', c='#7a2a22'):
    with m.at(x, y, z, ry, sc=s):
        m.use('paint', c); m.box(0, 0, 0, .5, .015, .34, bev=0); m.use('paper'); m.box(0, .015, 0, .47, .03, .31, bev=0)
        m.decal(page, 0, .047, 0, .47, .31, rx=-90)


def papers(m, x, y, z, n=4, spread=.3):
    for i in range(n): m.decal('paper', x + m.r.uniform(-spread, spread), y + .004 + i * .003, z + m.r.uniform(-spread, spread) * .6, .21, .28, rx=-90, ry=m.r.uniform(-40, 40))


def globe(m):
    m.use('wood', '#5a3a24'); m.lathe([(.25, 0), (.05, .15), (.04, .7), (.1, .8)], n=8); m.torus(0, 1.05, 0, .36, .03, 16, 4)
    m.use('gold'); m.torus(0, 1.05, 0, .3, .012, 16, 4, rx=90); m.use('gloss', '#6a90a8'); m.ball(0, 1.05, 0, .27, 12)


# ---------------------------------------------------------------- rustic and industrial
def barrel(m, r=.4, h=1.0, mat=('planks', '#8a6440'), n=12):
    m.use(*mat); m.lathe([(0, 0), (r * .82, 0), (r * .95, h * .25), (r, h * .5), (r * .95, h * .75), (r * .82, h), (r * .74, h), (r * .74, h * .95), (0, h * .95)], n=n, sharp=50)
    m.use('metal', '#3e3a38')
    for t, k in ((.15, .92), (.3, .975), (.7, .975), (.85, .92)): m.lathe([(r * k + .012, h * t - .03), (r * k + .012, h * t + .03)], n=n)


def crate(m, s=1.0, mat=('planks', '#9a7448'), edge=('wood', '#7a5634'), mark=True, sy=None, sz=None):
    sy, sz = sy or s, sz or s; e = min(.1, s * .1)
    m.use(*mat); m.box(0, .01, 0, s - .04, sy - .02, sz - .04, bev=0)
    m.use(*edge)
    for sx in (-1, 1):
        for sz_ in (-1, 1): m.box(sx * (s / 2 - e / 2), 0, sz_ * (sz / 2 - e / 2), e, sy, e, bev=0)
    for y in (0, sy - e):
        for k in (-1, 1): m.box(0, y, k * (sz / 2 - e / 2 + .005), s - e, e, e, bev=0); m.box(k * (s / 2 - e / 2 + .005), y, 0, e, e, sz - e, bev=0)
    for k in (-1, 1): m.beam((-s / 2 + e, e, k * (sz / 2 - .015)), (s / 2 - e, sy - e, k * (sz / 2 - .015)), e * .8, .03, bev=0, up=(0, 0, 1))
    if mark and s > .6: m.decal('stencil', s / 2 - .015, sy / 2, 0, min(sz, sy) * .5, ry=90)


def sack(m, s=1.0, c='#b8a078'):
    m.use('cloth', c); m.blob(0, .3 * s, 0, .32 * s, (1, 1.15, .8), 1, .12, flat=-.3 * s); m.lathe([(.08 * s, .6 * s), (.05 * s, .68 * s), (.1 * s, .78 * s)], n=6)


def bale(m, w=1.2, h=.5, d=.6):
    m.use('hay'); m.cushion(0, 0, 0, w, h, d, .08, 3)
    m.use('rope')
    for s in (-.25, .25): m.box(s * w, -.005, 0, .03, h + .01, d + .01, bev=0)


def bucket(m, r=.2, h=.35, water=False, handle=True):
    m.use('planks', '#8a6440'); m.lathe([(0, 0), (r * .8, 0), (r, h), (r * .9, h), (r * .72, .04), (0, .04)], n=12)
    m.use('metal', '#3e3a38')
    for t in (.2, .8): rr = r * (.8 + .2 * t) + .008; m.lathe([(rr, h * t - .02), (rr, h * t + .02)], n=12)
    if handle: m.tube([(cos(pi * i / 8) * r, h + sin(pi * i / 8) * r * .9, 0) for i in range(9)], .008, 4, cap=False)
    else: m.tube([(cos(pi * i / 8) * r * 1.05, h - sin(pi * i / 8) * r * .5, -sin(pi * i / 8) * r * 1.05) for i in range(9)], .008, 4, cap=False)
    if water: m.use('gloss', '#3a5a6a'); m.lathe([(r * .9, h * .8), (0, h * .8)], n=12)


def wheel(m, R=.6, w=.1, spokes=10, mat=('wood', '#6a4a30'), tyre=('metal', '#3a3836')):
    """Upright wheel in the XY plane centred on the origin."""
    m.use(*mat); t = R * .12
    m.lathe([(R - t, -w / 2), (R, -w / 2), (R, w / 2), (R - t, w / 2), (R - t, -w / 2)], n=20, rx=90)
    m.cyl(0, 0, -w, R * .16, w * 2, 10, rx=90)
    for i in range(spokes): a = 2 * pi * i / spokes; m.rod((cos(a) * R * .12, sin(a) * R * .12, 0), (cos(a) * (R - t * .8), sin(a) * (R - t * .8), 0), w * .25, 5, cap=False)
    if tyre: m.use(*tyre); m.lathe([(R + .01, -w / 2), (R + .01, w / 2)], n=20, rx=90)


def waterwheel(m, R=2.0, w=1.0, n=12, mat=('timber', '#6a5040')):
    for s in (-1, 1):
        with m.at(0, 0, s * w / 2): wheel(m, R, .12, 8, mat, None)
    m.use(*mat); m.cyl(0, 0, -w * .8, R * .1, w * 1.6, 10, rx=90)
    for i in range(n * 2 // 1):
        a = 360 * i / (n * 2)
        with m.at(rz=a): m.box(R * .88, -.03, 0, R * .26, .06, w, bev=0)


def gear(m, R=1.0, teeth=16, t=.2, mat=('metal', '#6a5a48'), spokes=5):
    """Toothed wheel in the XY plane."""
    m.use(*mat); d = min(R * .15, 2 * pi * R / teeth * .5); P = []
    for i in range(teeth):
        a = 2 * pi * i / teeth; s = 2 * pi / teeth
        for f, rr in ((0, R - d), (.15, R), (.45, R), (.6, R - d)): P.append((rr * cos(a + f * s), rr * sin(a + f * s)))
    inner = R - d * 2.2
    m.extrude(P, t, holes=[circle(inner, teeth)])
    m.cyl(0, 0, -t * .7, R * .2, t * 1.4, 12, rx=90)
    for i in range(spokes):
        a = 2 * pi * i / spokes; m.beam((cos(a) * R * .15, sin(a) * R * .15, 0), (cos(a) * (inner + .02), sin(a) * (inner + .02), 0), R * .12, t * .6, bev=0, up=(0, 0, 1))


def pipe(m, pts, r=.15, mat=('copper', None), bend=.5, flanges=3.0, n=10):
    """Pipe through corner points with rounded elbows."""
    P = [V(p) for p in pts]; out = [P[0]]
    for i in range(1, len(P) - 1):
        a, b, c = P[i - 1], P[i], P[i + 1]; k = min(bend, (a - b).length / 2, (c - b).length / 2)
        p0, p1 = b + (a - b).normalized() * k, b + (c - b).normalized() * k
        for j in range(5): t = j / 4; out.append(p0 * (1 - t) ** 2 + b * 2 * t * (1 - t) + p1 * t * t)
    out.append(P[-1]); m.use(*mat); m.tube(out, r, n)
    if flanges:
        for i in range(len(P) - 1):
            a, b = P[i], P[i + 1]; L = (b - a).length; d = (b - a).normalized(); k = int(L / flanges)
            for j in range(k + 1):
                q = a + d * (bend + .1 + (L - 2 * bend - .2) * j / max(1, k)) if k else a.lerp(b, .5)
                if L > 2 * bend + .3: m.rod(q - d * .04, q + d * .04, r * 1.3, n)


def cauldron(m, r=1.0, mat=('metal', '#3a3a40'), brew='#60e080', legs=True, n=20, fill=True):
    """Returns the height of the liquid."""
    y0 = r * .25 if legs else 0; h = r * 1.1
    m.use(*mat)
    m.lathe([(0, 0), (r * .6, r * .05), (r * .95, h * .3), (r, h * .55), (r * .85, h * .88), (r * .92, h * .95), (r * .92, h), (r * .8, h), (r * .78, h * .8)], 0, y0, 0, n, sharp=60)
    m.torus(0, y0 + h * .55, 0, r, r * .03, n, 4)
    for s in (-1, 1): m.torus(s * r * .98, y0 + h * .8, 0, r * .12, r * .025, 10, 4, rx=90)
    if legs:
        for i in range(3): a = i * 2.09; m.rod((cos(a) * r * .7, 0, sin(a) * r * .7), (cos(a) * r * .55, y0 + r * .2, sin(a) * r * .55), r * .07, 6)
    lvl = y0 + h * .85
    if fill: m.use('potion', brew); m.lathe([(r * .8, lvl), (0, lvl)], n=n)
    return lvl


def chain(m, a, b, r=.03):
    m.use('metal', '#3a3836'); m.rod(a, b, r, 4, cap=False)


def rope(m, a, b, sag=.3, r=.02, n=8):
    a, b = V(a), V(b); m.use('rope'); m.tube([a.lerp(b, i / n) - V((0, sag * 4 * (i / n) * (1 - i / n), 0)) for i in range(n + 1)], r, 4, cap=False)


def bunting(m, a, b, sag=.6, cols=('#c02a30', '#f0c040', '#f0ece0', '#3a5aa0'), step=.5):
    a, b = V(a), V(b); rope(m, a, b, sag, .012); L = (b - a).length; n = int(L / step); d = (b - a).normalized()
    f = lambda t: a.lerp(b, t) - V((0, sag * 4 * t * (1 - t), 0))
    for i in range(n):
        t = (i + .5) / n; p = f(t); m.use('cloth', cols[i % len(cols)])
        vs = [p - d * step * .4, p + d * step * .4, p - V((0, step * .8, 0))]; m.tris(vs, [(0, 1, 2)])


def fence(m, pts, h=1.1, gap=2.2, mat=('timber', '#7a6650'), H=None, rails=2):
    m.use(*mat); H = H or (lambda x, z: 0)
    for (x0, z0), (x1, z1) in zip(pts, pts[1:]):
        L = hypot(x1 - x0, z1 - z0); n = max(1, round(L / gap)); prev = None
        for i in range(n + 1):
            x, z = x0 + (x1 - x0) * i / n, z0 + (z1 - z0) * i / n; y = H(x, z)
            m.box(x, y - .3, z, .14, h + .3 + m.r.uniform(0, .1), .14, bev=.02, rx=m.r.uniform(-3, 3), rz=m.r.uniform(-3, 3))
            if prev:
                for k in range(rails): o = V((0, h * (.4 + .5 * k / max(1, rails - 1)), 0)); m.beam(prev + o, V((x, y, z)) + o, .06, .12, bev=0)
            prev = V((x, y, z))


def ladder(m, h=3, w=.5, lean=12, mat=('wood', '#7a5a3a')):
    m.use(*mat)
    with m.at(rx=-lean):
        for s in (-1, 1): m.box(s * w / 2, 0, 0, .06, h, .06, bev=0)
        for i in range(1, int(h / .32)): m.rod((-w / 2, i * .32, 0), (w / 2, i * .32, 0), .02, 5, cap=False)


def cart(m, mat=('planks', '#8a6440')):
    m.use(*mat); m.box(0, .6, 0, 1.3, .08, 2.0, bev=.01)
    for s in (-1, 1): m.box(s * .65, .68, 0, .05, .4, 2.0, bev=0); m.box(0, .68, s, 1.3, .4, .05, bev=0); m.beam((s * .4, .62, 1), (s * .4, .3, 2.4), .07)
    for s in (-1, 1):
        with m.at(s * .78, .5, -.1, 90): wheel(m, .5)


def truss(m, w, y, h, z=0, t=.3, mat=('timber', '#5a4634')):
    """King-post roof truss spanning x."""
    m.use(*mat); m.beam((-w / 2, y, z), (w / 2, y, z), t, t * 1.2)
    m.beam((0, y, z), (0, y + h, z), t * .8)
    for s in (-1, 1):
        m.beam((s * w / 2, y, z), (0, y + h, z), t, t)
        m.beam((0, y + t, z), (s * w / 4, y + h / 2, z), t * .6)
