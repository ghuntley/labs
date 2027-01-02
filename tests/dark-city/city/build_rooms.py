"""Paints the interiors seen through the city's windows.
python build_rooms.py [SRC=/tmp/src]
rooms.webp  4x4 tiles, each a one-point view into a lit room; the back wall fills the middle half.
front.webp  eight cut-outs that stand halfway into a room: colour in the top half, coverage below.
Tile order is read by js/city/glsl.js."""
import os, sys, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

SRC = sys.argv[1] if len(sys.argv) > 1 else '/tmp/src'
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
OUT = f'{ROOT}/games/dark-city/assets/city'
T = 256
W = 512  # working size


def C(h, k=1.0):
    h = h.lstrip('#'); return tuple(int(min(255, int(h[i:i + 2], 16) * k)) for i in (0, 2, 4))


def arr(im): return np.asarray(im, np.float32) / 255
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))


class Wall:
    def __init__(s, col, w=W, h=W, seed=0):
        s.im = Image.new('RGB', (w, h), C(col) if isinstance(col, str) else col)
        s.d = ImageDraw.Draw(s.im); s.w, s.h = w, h; s.r = np.random.default_rng(seed)
        s.glow = []  # (x, y, radius, colour, k) in 0..1

    def R(s, x0, y0, x1, y1, c, o=None, wd=2):
        c = C(c) if isinstance(c, str) else c
        s.d.rectangle([x0 * s.w, y0 * s.h, x1 * s.w, y1 * s.h], fill=c, outline=C(o) if isinstance(o, str) else o, width=wd)

    def E(s, x, y, rx, ry, c, o=None, wd=2):
        c = C(c) if isinstance(c, str) else c
        s.d.ellipse([(x - rx) * s.w, (y - ry) * s.h, (x + rx) * s.w, (y + ry) * s.h], fill=c, outline=C(o) if isinstance(o, str) else o, width=wd)

    def P(s, pts, c):
        s.d.polygon([(x * s.w, y * s.h) for x, y in pts], fill=C(c) if isinstance(c, str) else c)

    def L(s, pts, c, wd=3):
        s.d.line([(x * s.w, y * s.h) for x, y in pts], fill=C(c) if isinstance(c, str) else c, width=wd)

    def stripes(s, c, n=16, y0=0, y1=1, f=.4):
        for i in range(n): s.R(i / n, y0, (i + f) / n, y1, c)

    def damask(s, c, n=8):
        for j in range(n):
            for i in range(n):
                x, y = (i + .5 * (j % 2)) / n, (j + .5) / n; k = .3 / n
                s.P([(x, y - k * 1.4), (x + k, y), (x, y + k * 1.4), (x - k, y)], c)

    def wainscot(s, c, y=.62):
        s.R(0, y, 1, 1, c); s.R(0, y, 1, y + .02, C(c, 1.4)); s.R(0, .95, 1, 1, C(c, .6))
        for i in range(6): s.R(i / 6 + .02, y + .06, (i + 1) / 6 - .02, .92, C(c, .85), C(c, 1.2))
        s.R(0, 0, 1, .03, C(c, 1.3))

    def frame(s, x, y, w, h, c='#3a2a18', inner='#6a6450'):
        s.R(x - w / 2, y - h / 2, x + w / 2, y + h / 2, c)
        s.R(x - w / 2 + .015, y - h / 2 + .015, x + w / 2 - .015, y + h / 2 - .015, inner)
        s.P([(x - w / 2 + .015, y + h / 2 - .015), (x - w * .1, y - h * .1), (x + w * .15, y + h * .15), (x + w / 2 - .015, y), (x + w / 2 - .015, y + h / 2 - .015)], C(inner, .55))

    def door(s, x, w=.26, top=.25, c='#4a3020', open_=False):
        s.R(x - w / 2 - .02, top - .02, x + w / 2 + .02, 1, C(c, .7))
        if open_:
            s.R(x - w / 2, top, x + w / 2, 1, '#15100c'); return
        s.R(x - w / 2, top, x + w / 2, 1, c)
        for a, b in ((.05, .42), (.5, .92)):
            for u in (-1, 1):
                cx = x + u * w * .22
                s.R(cx - w * .16, top + (1 - top) * a, cx + w * .16, top + (1 - top) * b, C(c, .8), C(c, 1.25))
        s.E(x + w * .38, .64, .012, .012, '#c0a060')

    def shelf(s, x0, x1, y0, y1, rows=5, c='#3a2818', kind='books'):
        s.R(x0, y0, x1, y1, C(c, .5))
        pal = ['#7a2a20', '#2a4a3a', '#8a6a30', '#3a3a5a', '#a89878', '#5a3a28', '#c8b890'] if kind == 'books' else \
              ['#b03a28', '#d8c8a0', '#3a6a8a', '#d8a030', '#4a7a40', '#e0e0d0', '#7a4a2a']
        rh = (y1 - y0) / rows
        for j in range(rows):
            yb = y0 + (j + 1) * rh - .012; x = x0 + .015
            while x < x1 - .04:
                bw = s.r.uniform(.012, .03) if kind == 'books' else s.r.uniform(.025, .06)
                bh = rh * s.r.uniform(.55, .85); col = pal[s.r.integers(len(pal))]
                if kind == 'bottles':
                    col = ['#6a4a18', '#2a5a30', '#8a6a40', '#a8a090', '#5a2018'][s.r.integers(5)]
                    s.R(x, yb - bh * .65, x + bw, yb, col); s.R(x + bw * .35, yb - bh, x + bw * .65, yb - bh * .6, col)
                    s.R(x + bw * .15, yb - bh * .45, x + bw * .85, yb - bh * .2, '#c8b890')
                else:
                    s.R(x, yb - bh, x + bw - .003, yb, C(col, s.r.uniform(.6, 1.1)))
                    if kind == 'goods': s.R(x + .004, yb - bh * .7, x + bw - .007, yb - bh * .4, C(col, 1.5))
                x += bw + (s.r.uniform(0, .01) if kind != 'books' else 0)
                if s.r.random() < .06: x += .05
            s.R(x0, yb, x1, yb + .014, C(c, 1.3))
        s.R(x0, y0, x0 + .015, y1, c); s.R(x1 - .015, y0, x1, y1, c); s.R(x0, y0, x1, y0 + .015, c)

    def lamp(s, x, y, k=1.0, col=(1, .72, .4), shade='#f0d8a0'):
        s.L([(x, y), (x, y + .16)], '#2a2018', 5)
        s.P([(x - .04, y - .06), (x + .04, y - .06), (x + .07, y + .04), (x - .07, y + .04)], shade)
        s.glow.append((x, y, .38, col, k)); s.glow.append((x, y - .01, .07, col, 1.5 * k))

    def clock(s, x, y, r=.07):
        s.E(x, y, r, r, '#2a2018'); s.E(x, y, r * .82, r * .82, '#d8d0b8')
        s.L([(x, y), (x, y - r * .65)], '#111111', 4); s.L([(x, y), (x - r * .08, y - r * .45)], '#111111', 5)

    def cabinet(s, x0, x1, y0, c='#4a3020'):
        s.R(x0, y0, x1, 1, c); s.R(x0 - .01, y0, x1 + .01, y0 + .025, C(c, 1.4))
        n = max(1, int((x1 - x0) / .14))
        for i in range(n):
            a = x0 + (x1 - x0) * i / n; b = x0 + (x1 - x0) * (i + 1) / n
            s.R(a + .015, y0 + .06, b - .015, .95, C(c, .8), C(c, 1.2)); s.E((a + b) / 2, y0 + .12, .008, .008, '#b09050')

    def bricks(s, c, y0=0, y1=1):
        s.R(0, y0, 1, y1, C(c, .6)); rows = int(24 * (y1 - y0))
        for j in range(rows):
            for i in range(-1, 11):
                x = (i + .5 * (j % 2)) / 10; y = y0 + j * (y1 - y0) / rows
                s.R(x + .004, y + .004, x + .096, y + (y1 - y0) / rows - .004, C(c, s.r.uniform(.75, 1.15)))


def light(a, glows, amb):
    h, w = a.shape[:2]; yy, xx = np.mgrid[0:h, 0:w] / np.array([h, w])[:, None, None]
    L = np.ones_like(a) * np.array(amb, np.float32)
    for x, y, r, col, k in glows:
        d = ((xx - x) ** 2 + (yy - y) ** 2) / (r * r)
        L += (k / (1 + d * 2.5))[..., None] * np.array(col, np.float32) * np.exp(-d * .15)[..., None]
    return a * L


def warp(src, quad, size):
    """Maps src image onto quad (tl, tr, br, bl) in an output of `size`."""
    w, h = src.size
    A, B = [], []
    for (x, y), (u, v) in zip(quad, [(0, 0), (w, 0), (w, h), (0, h)]):
        A += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]; B += [u, v]
    co = np.linalg.solve(np.array(A, float), np.array(B, float))
    return src.transform((size, size), Image.PERSPECTIVE, co, Image.BICUBIC)


def room(back, left, right, floor, ceil, amb=(.3, .26, .2), key=(1, .75, .45), k=1.0, ceilglow=True):
    S = 1024; out = np.zeros((S, S, 3), np.float32)
    a, b = S // 4, S * 3 // 4
    yy, xx = np.mgrid[0:W, 0:W] / W

    def side(wl, flip):
        g = list(wl.glow) + [((.2 if not flip else .8), .25, .9, key, .55 * k)]
        v = light(arr(wl.im), g, amb)
        ao = np.minimum(1, .55 + 2.5 * np.minimum(yy, 1 - yy)); return img(v * ao[..., None] * .8)

    bk = light(arr(back.im), back.glow + [(.5, .1, .8, key, .45 * k)], amb)
    e = np.minimum(np.minimum(xx, 1 - xx), np.minimum(yy, 1 - yy)); bk *= (.6 + .4 * np.minimum(1, e * 8))[..., None]
    fl = arr(floor.im) * (np.array(amb) + np.array(key) * .5 * k * np.exp(-((xx - .5) ** 2 + (yy - .4) ** 2) * 3)[..., None])
    cl = arr(ceil.im) * (np.array(amb) * .8 + np.array(key) * (.9 * k if ceilglow else .3) * np.exp(-((xx - .5) ** 2 + (yy - .5) ** 2) * 5)[..., None])
    faces = [(img(bk * .8), [(a, a), (b, a), (b, b), (a, b)]),
             (side(left, False), [(0, 0), (a, a), (a, b), (0, S)]),
             (side(right, True), [(b, a), (S, a), (S, S), (b, b)]),
             (img(fl * .8), [(a, b), (b, b), (S, S), (0, S)]),
             (img(cl * .8), [(0, 0), (S, 0), (b, a), (a, a)])]
    for im, q in faces:
        m = Image.new('L', (S, S), 0); ImageDraw.Draw(m).polygon(q, fill=255)
        # dilate source edges by drawing slightly oversize
        w_ = arr(warp(im, q, S)); mm = arr(m.filter(ImageFilter.MaxFilter(3)))[..., None]
        out = np.where(mm > .5, np.where(w_.sum(-1, keepdims=True) > 0, w_, out), out)
    return img(out).resize((T, T), Image.LANCZOS)


def boards(c, n=10, seed=0, check=None):
    f = Wall(c, seed=seed)
    if check:
        for j in range(8):
            for i in range(8):
                if (i + j) % 2: f.R(i / 8, j / 8, (i + 1) / 8, (j + 1) / 8, check)
        return f
    for i in range(n): f.R(i / n, 0, (i + 1) / n - .006, 1, C(c, f.r.uniform(.75, 1.15)))
    return f


def plain(c, seed=0): return Wall(c, seed=seed)


def ceiling(c='#b8b0a0', lamp=True, beams=False):
    f = Wall(c)
    if beams:
        for i in range(5): f.R(0, i / 5, 1, i / 5 + .05, C(c, .5))
    if lamp: f.E(.5, .5, .09, .09, '#fff4dc')
    return f


rooms = []
WARM, GOLD, GREEN, COOL, RED = (1, .7, .38), (1, .8, .45), (.72, .9, .55), (.7, .85, 1), (1, .35, .22)


def papered(c, c2, wood='#4a3424', seed=0, kind='d'):
    w = Wall(c, seed=seed)
    (w.damask(c2) if kind == 'd' else w.stripes(c2, 18))
    w.wainscot(wood); return w


# 0 parlour
b = papered('#8a7a50', '#7a6a44'); b.frame(.5, .36, .3, .24); b.cabinet(.3, .7, .68); b.lamp(.38, .56); b.clock(.62, .6, .05)
l = papered('#8a7a50', '#7a6a44', seed=1); l.door(.5); r = papered('#8a7a50', '#7a6a44', seed=2); r.shelf(.25, .75, .2, 1)
f = boards('#6a4a30'); f.R(.2, .2, .8, .8, '#6a2420', '#a08050', 8)
rooms.append(room(b, l, r, f, ceiling(), key=WARM))
# 1 green bedroom
b = papered('#6a7a58', '#5e6e4e', kind='s'); b.R(.25, .55, .75, 1, '#3a2818'); b.R(.28, .72, .72, 1, '#b8b0a0'); b.R(.32, .66, .48, .76, '#d8d0c0'); b.R(.52, .66, .68, .76, '#d8d0c0')
b.frame(.5, .33, .22, .16); b.cabinet(.8, .97, .72); b.lamp(.88, .6, .9, GOLD)
l = papered('#6a7a58', '#5e6e4e', kind='s'); l.R(.3, .15, .7, 1, '#3a2818', '#5a4028', 6); l.L([(.5, .15), (.5, 1)], '#20160c', 5)
r = papered('#6a7a58', '#5e6e4e', kind='s'); r.door(.45, open_=True)
rooms.append(room(b, l, r, boards('#5a4030'), ceiling(lamp=False), amb=(.16, .17, .12), key=GOLD, k=.7, ceilglow=False))
# 2 office
b = Wall('#8a8a70'); b.wainscot('#4a4030', .6)
for i in range(4):
    x = .08 + i * .13; b.R(x, .5, x + .12, 1, '#5a6050', '#30342a', 3)
    for j in range(4): b.R(x + .015, .52 + j * .12, x + .105, .62 + j * .12, '#666c5a', '#30342a'); b.R(x + .045, .55 + j * .12, x + .075, .565 + j * .12, '#c0c0b0')
b.door(.8, c='#5a4630'); b.R(.72, .32, .88, .55, '#c8c8a0'); b.clock(.35, .25)
l = Wall('#8a8a70'); l.wainscot('#4a4030', .6); l.frame(.4, .35, .3, .25, inner='#a8a088'); l.frame(.75, .38, .14, .18)
r = Wall('#8a8a70'); r.wainscot('#4a4030', .6); r.shelf(.2, .8, .3, 1, 4)
c = ceiling('#c8c8b0', False); c.R(.3, .45, .7, .55, '#f4fff0')
rooms.append(room(b, l, r, boards('#5a5040'), c, amb=(.3, .32, .26), key=(.95, 1, .75), k=1.1))
# 3 kitchen
b = Wall('#b0a888'); b.R(0, .45, 1, .7, '#c8c8b8')
for i in range(20): b.L([(i / 20, .45), (i / 20, .7)], '#8a8a80', 2)
for j in range(5): b.L([(0, .45 + j * .05), (1, .45 + j * .05)], '#8a8a80', 2)
b.cabinet(0, .6, .68, '#7a8068'); b.cabinet(.05, .55, .15, '#7a8068'); b.R(.05, .4, .56, .68, '#b0a888')
for i in range(20): b.L([(i / 20, .45), (i / 20, .68)], '#8a8a80', 2)
b.R(0, .45, .6, .68, '#c8c8b8')
for i in range(12): b.L([(i / 20, .45), (i / 20, .68)], '#909088', 2)
b.R(.68, .35, .92, 1, '#d8d8cc', '#888880', 4); b.L([(.68, .55), (.92, .55)], '#888880', 4); b.clock(.62, .25, .05)
l = Wall('#b0a888'); l.door(.5, c='#6a6a50'); r = Wall('#b0a888'); r.shelf(.2, .8, .25, .6, 2, kind='goods'); r.cabinet(.2, .8, .7, '#7a8068')
rooms.append(room(b, l, r, boards('#b8b0a0', check='#3a3a34'), ceiling(), amb=(.35, .33, .26), key=(1, .9, .65), k=1.1))
# 4 dim red room
b = papered('#7a3a30', '#6a3028', '#2a1810'); b.E(.5, .38, .13, .17, '#a08040'); b.E(.5, .38, .11, .15, '#40383a'); b.cabinet(.3, .7, .7, '#2a1810'); b.lamp(.36, .58, 1.1, (1, .45, .25), '#e08060')
l = papered('#7a3a30', '#6a3028', '#2a1810'); l.frame(.5, .38, .2, .26); r = papered('#7a3a30', '#6a3028', '#2a1810'); r.door(.5, c='#2a1810')
rooms.append(room(b, l, r, boards('#3a2018'), ceiling('#806050', False), amb=(.14, .07, .06), key=RED, k=.8, ceilglow=False))
# 5 bare room with bulb
b = Wall('#8a8470'); b.R(0, .93, 1, 1, '#3a3028'); b.door(.3, c='#5a5040'); b.R(.6, .3, .8, .5, '#7a7460')
b.L([(.7, 0), (.7, .2)], '#111111', 3); b.E(.7, .22, .025, .03, '#ffffff'); b.glow.append((.7, .22, .4, GOLD, 1.2))
l = Wall('#847e6a'); l.R(.3, .7, .7, .95, '#4a4a44')
for i in range(10): l.R(.31 + i * .04, .7, .33 + i * .04, .95, '#6a6a60')
r = Wall('#847e6a'); r.frame(.5, .4, .15, .2)
rooms.append(room(b, l, r, boards('#5a4a38'), ceiling('#a09a88'), amb=(.15, .14, .1), key=GOLD, k=.8))
# 6 grand hall
b = Wall('#5a6a50'); b.damask('#526248', 10)
for x in (.1, .9): b.R(x - .05, 0, x + .05, 1, '#a89a78'); b.R(x - .07, 0, x + .07, .06, '#c0b088')
b.R(.32, .55, .68, 1, '#b0a890'); b.R(.38, .65, .62, 1, '#120c08'); b.glow.append((.5, .9, .15, (1, .5, .2), 1.5)); b.frame(.5, .32, .26, .3, '#a08040', '#3a4030')
for x in (.22, .78): b.E(x, .4, .02, .04, '#fff0c0'); b.glow.append((x, .4, .2, WARM, .8))
l = Wall('#5a6a50'); l.damask('#526248', 10); l.door(.5, .36, .2, '#3a2414'); r = Wall('#5a6a50'); r.damask('#526248', 10); r.shelf(.15, .85, .15, 1, 6)
f = boards('#4a3020', 14); f.E(.5, .5, .35, .35, '#5a1c1c', '#b09050', 8)
rooms.append(room(b, l, r, f, ceiling('#c0b090'), key=WARM, k=1.1))
# 7 hotel corridor-ish / cold room
b = papered('#5a6a70', '#52626a', '#2a3034', kind='s'); b.door(.65, c='#3a3a3a', open_=True); b.R(.56, .3, .74, 1, '#8aa0a0'); b.glow.append((.65, .6, .3, COOL, .9)); b.frame(.28, .4, .18, .22)
l = papered('#5a6a70', '#52626a', '#2a3034', kind='s'); r = papered('#5a6a70', '#52626a', '#2a3034', kind='s'); r.cabinet(.3, .7, .65, '#2a3034')
rooms.append(room(b, l, r, boards('#3a3a38'), ceiling('#8090a0', False), amb=(.12, .15, .17), key=COOL, k=.5, ceilglow=False))
# 8 warehouse
b = Wall('#6a4a3a'); b.bricks('#7a5040')
for i, (x, y, s_) in enumerate([(.05, .7, .3), (.3, .78, .22), (.1, .5, .2), (.62, .72, .28), (.7, .55, .17)]):
    b.R(x, y, x + s_, y + s_, '#8a6a44', '#4a3420', 6); b.L([(x, y), (x + s_, y + s_)], '#5a4028', 8)
l = Wall('#6a4a3a', seed=3); l.bricks('#7a5040'); l.R(.3, .3, .7, 1, '#4a4a48')
for j in range(14): l.L([(.3, .3 + j * .05), (.7, .3 + j * .05)], '#2a2a28', 3)
r = Wall('#6a4a3a', seed=4); r.bricks('#7a5040'); r.shelf(.1, .9, .3, 1, 3, '#4a4038', 'goods')
rooms.append(room(b, l, r, plain('#5a5650'), ceiling('#4a4038', True, True), amb=(.14, .13, .1), key=GOLD, k=.9))
# 9 factory floor
b = Wall('#5a5a50'); b.bricks('#6a6458', .5, 1)
for i in range(4): b.R(.08 + i * .23, .12, .24 + i * .23, .42, '#2a3438', '#1a1a1a', 5)
b.R(0, .46, 1, .5, '#3a3a34'); b.R(.2, .6, .5, 1, '#3a4440'); b.E(.35, .62, .12, .12, '#4a5450', '#20241f', 6); b.R(.6, .7, .9, 1, '#44403a')
for x in (.25, .75): b.glow.append((x, .15, .35, (.9, 1, .7), .9))
l = Wall('#5a5a50'); l.bricks('#6a6458', .5, 1)
for i in range(3): l.R(0, .15 + i * .08, 1, .19 + i * .08, '#7a6a50')
r = Wall('#5a5a50'); r.bricks('#6a6458', .5, 1); r.R(.4, .2, .6, 1, '#33382f')
rooms.append(room(b, l, r, plain('#4a4844'), ceiling('#3a3a34', True, True), amb=(.16, .17, .13), key=(.9, 1, .7)))
# 10 grocer / drug store
b = Wall('#a89878'); b.shelf(.03, .97, .12, .75, 5, '#5a3a20', 'goods'); b.cabinet(0, 1, .75, '#5a3a20')
l = Wall('#a89878', seed=5); l.shelf(.05, .95, .15, 1, 6, '#5a3a20', 'goods'); r = Wall('#a89878', seed=6); r.shelf(.05, .95, .15, 1, 6, '#5a3a20', 'goods')
rooms.append(room(b, l, r, boards('#c8c0a8', check='#4a4038'), ceiling(), amb=(.45, .42, .34), key=(1, .92, .7), k=1.2))
# 11 bar
b = Wall('#3a2418'); b.R(.1, .15, .9, .6, '#5a5048', '#a08040', 8); b.shelf(.12, .88, .25, .62, 3, '#2a1810', 'bottles'); b.cabinet(0, 1, .7, '#3a2014')
b.glow += [(.3, .4, .3, WARM, 1.0), (.7, .4, .3, WARM, 1.0), (.5, .1, .15, RED, 1.2)]
l = papered('#5a2a20', '#4a221a', '#2a1810'); l.frame(.5, .35, .3, .2); r = papered('#5a2a20', '#4a221a', '#2a1810')
for x in (.3, .7): r.E(x, .35, .03, .05, '#ffc080'); r.glow.append((x, .35, .25, WARM, 1))
rooms.append(room(b, l, r, boards('#3a2818'), ceiling('#5a4030', False, True), amb=(.2, .13, .09), key=WARM, k=1.0, ceilglow=False))
# 12 diner
b = Wall('#c8c0a0'); b.R(0, .55, 1, 1, '#7a8a78'); b.R(0, .54, 1, .57, '#c0c0c0'); b.R(.15, .15, .6, .35, '#1a1a18', '#b0b0b0', 5)
for j in range(5):
    for i in range(3): b.R(.18 + i * .14, .18 + j * .032, .28 + i * .14, .19 + j * .032, '#d8d8c8')
b.clock(.78, .25, .08); b.R(.65, .42, .95, .55, '#909088'); b.R(0, .72, 1, .76, '#d0c8b0'); b.R(0, .76, 1, 1, '#8a2a20')
l = Wall('#c8c0a0'); l.R(0, .55, 1, 1, '#7a8a78'); l.R(.1, .6, .9, 1, '#8a2a20'); r = Wall('#c8c0a0'); r.R(0, .55, 1, 1, '#7a8a78'); r.shelf(.2, .8, .25, .55, 2, kind='goods')
c = ceiling('#d8d8c8', False)
for i in range(3): c.R(.15, .2 + i * .28, .85, .25 + i * .28, '#ffffff')
rooms.append(room(b, l, r, boards('#d0d0c0', check='#202020'), c, amb=(.5, .52, .45), key=(.95, 1, .85), k=1.2))
# 13 barber / tailor
b = Wall('#a8b0a0')
for x in (.27, .73):
    b.R(x - .15, .2, x + .15, .6, '#707c80', '#c0c0b0', 8); b.P([(x - .1, .58), (x - .02, .22), (x + .04, .22), (x - .04, .58)], '#8a969a')
    b.E(x, .13, .04, .03, '#ffffff'); b.glow.append((x, .15, .3, (1, 1, .9), .8))
b.cabinet(.05, .95, .68, '#d0d0c0'); b.clock(.5, .3, .06)
l = Wall('#a8b0a0'); [l.frame(.2 + i * .3, .35, .14, .18) for i in range(3)]; r = Wall('#a8b0a0', seed=8); r.shelf(.1, .9, .2, .7, 3, '#6a6a60', 'goods')
rooms.append(room(b, l, r, boards('#d8d8d0', check='#303030'), ceiling('#e0e0d8'), amb=(.5, .52, .48), key=(1, 1, .92), k=1.1))
# 14 lobby
b = Wall('#8a7a60'); b.wainscot('#3a2416', .55); b.R(.3, .2, .7, .7, '#a08850', '#5a4420', 6); b.L([(.5, .2), (.5, .7)], '#3a2c14', 5)
b.d.pieslice([.4 * W, .08 * W, .6 * W, .28 * W], 180, 360, fill=C('#d8c890')); b.R(.3, .18, .7, .2, '#8a7a60')
for x in (.15, .85): b.R(x - .02, .3, x + .02, .42, '#fff0c8'); b.glow.append((x, .36, .3, GOLD, 1))
l = Wall('#8a7a60'); l.wainscot('#3a2416', .55); l.shelf(.2, .8, .25, .55, 3, '#3a2416'); r = Wall('#8a7a60'); r.wainscot('#3a2416', .55); r.frame(.5, .32, .4, .25, '#a08040')
rooms.append(room(b, l, r, boards('#b0a890', check='#5a4a40'), ceiling('#c8b898'), amb=(.35, .3, .22), key=GOLD, k=1.2))
# 15 bookshop / pawn
b = Wall('#6a5a40', seed=11); b.shelf(.02, .98, .08, 1, 7); b.glow.append((.5, .2, .5, WARM, .8))
l = Wall('#6a5a40', seed=12); l.shelf(0, 1, .1, 1, 6); r = Wall('#6a5a40', seed=13); r.shelf(0, 1, .1, 1, 6)
rooms.append(room(b, l, r, boards('#4a3424'), ceiling('#8a7a60'), amb=(.3, .25, .18), key=WARM, k=1.1))

sheet = Image.new('RGB', (T * 4, T * 4))
for i, im in enumerate(rooms): sheet.paste(im, ((i % 4) * T, (i // 4) * T))
sheet.save(f'{OUT}/rooms.webp', 'WEBP', quality=84, method=6)
sheet.save('/tmp/rooms.jpg')

# ---- things standing in the middle of the room
F = 256


class Cut(Wall):
    def __init__(s, seed=0):
        super().__init__('#000000', seed=seed); s.m = Image.new('L', (W, W), 0); s.md = ImageDraw.Draw(s.m)

    def _both(s, fn, *a, **k):
        getattr(Wall, fn)(s, *a, **k); d = s.d; s.d = s.md
        a = list(a); idx = {'R': 4, 'E': 4, 'P': 1, 'L': 1}[fn]; a[idx] = 255
        if fn == 'L': getattr(Wall, fn)(s, *a)
        else: getattr(Wall, fn)(s, *a)
        s.d = d

    def r_(s, *a): s._both('R', *a)
    def e_(s, *a): s._both('E', *a)
    def p_(s, *a): s._both('P', *a)
    def l_(s, a, b, c, w): s._both('L', [a, b], c, w)


def person(c, x, y=1, h=.62, col='#1c1612', hat=False, flip=1):
    u = h / 10; hr = u * .62
    c.e_(x, y - h + hr * 1.1, hr * .85, hr * 1.1, col)
    if hat: c.r_(x - hr * 1.6, y - h + hr * .5, x + hr * 1.6, y - h + hr * .8, col); c.r_(x - hr * .9, y - h - hr * .5, x + hr * .9, y - h + hr * .6, col)
    sh = y - h + hr * 2.6
    c.r_(x - hr * .4, y - h + hr * 1.8, x + hr * .4, sh + .01, col)
    c.p_([(x - u * 1.3, sh + u * .5), (x - u * .8, sh), (x + u * .8, sh), (x + u * 1.3, sh + u * .5), (x + u * 1.5, sh + u * 4), (x + u * 1.0, sh + u * 4.2), (x + u * .9, y), (x - u * .9, y), (x - u * 1.0, sh + u * 4.2), (x - u * 1.5, sh + u * 4)], col)


cuts = []
c = Cut(); c.l_((.5, 0), (.5, .16), '#111111', 4); c.p_([(.4, .24), (.45, .15), (.55, .15), (.6, .24)], '#2a2420'); c.e_(.5, .25, .05, .02, '#fff0c0')
c.r_(.25, .72, .75, .76, '#3a2818'); c.r_(.28, .76, .31, 1, '#2a1c10'); c.r_(.69, .76, .72, 1, '#2a1c10'); c.r_(.78, .6, .81, 1, '#2a1c10'); c.r_(.78, .8, .92, .83, '#2a1c10'); c.r_(.9, .8, .92, 1, '#2a1c10'); cuts.append(c)
c = Cut(); person(c, .62, 1.05, .7, hat=True); c.r_(.1, .78, .4, 1, '#2a2018'); cuts.append(c)
c = Cut(); c.r_(.15, .7, .6, 1, '#3a2a24'); c.e_(.375, .7, .225, .08, '#3a2a24'); c.r_(.1, .76, .2, 1, '#2e201a'); c.r_(.55, .76, .65, 1, '#2e201a')
c.l_((.8, .45), (.8, 1), '#1a1410', 6); c.p_([(.74, .32), (.86, .32), (.92, .48), (.68, .48)], '#f0c080'); cuts.append(c)
c = Cut(); person(c, .35, 1.02, .66, '#241a16'); person(c, .6, 1.04, .72, '#1a1412', hat=True); cuts.append(c)
c = Cut(); c.r_(.7, .85, .86, 1, '#4a2a1a')
for i in range(14):
    a = -math.pi / 2 + (i - 7) * .2; L_ = .25 + (i % 3) * .08; x, y = .78 + math.cos(a) * L_ * .8, .85 + math.sin(a) * L_ * 1.3
    c.l_((.78, .86), (x, y), '#1a2414', 5); c.e_(x, y, .05, .025, '#1e2a18')
c.l_((.3, 0), (.3, .2), '#111111', 3); c.e_(.3, .24, .06, .06, '#fff4d8'); cuts.append(c)
c = Cut(); c.r_(.1, .74, .9, .78, '#2a2018'); c.r_(.14, .78, .4, 1, '#2a2018'); c.r_(.84, .78, .87, 1, '#2a2018'); c.r_(.5, .66, .66, .74, '#151515'); c.l_((.25, .74), (.25, .6), '#151515', 5); c.p_([(.18, .62), (.32, .62), (.29, .57), (.21, .57)], '#3a6a48')
c.e_(.72, .56, .045, .055, '#15110e'); c.p_([(.63, .74), (.66, .63), (.78, .63), (.82, .74)], '#15110e'); cuts.append(c)
c = Cut();  # shop display
c.r_(0, .82, 1, 1, '#3a2a1c'); c.r_(.05, .6, .3, .82, '#8a3a28'); c.r_(.08, .45, .27, .6, '#c8a860'); c.r_(.4, .68, .62, .82, '#4a6a50'); c.e_(.8, .7, .1, .12, '#b8b0a0'); c.r_(.76, .52, .84, .6, '#b8b0a0')
for i in range(6): c.r_(.36 + i * .045, .56, .39 + i * .045, .68, ['#a08040', '#803020', '#406080'][i % 3])
cuts.append(c)
c = Cut();  # dress forms and hanging sign shapes
for x in (.28, .7):
    c.l_((x, .7), (x, 1), '#151515', 6); c.p_([(x - .1, .38), (x + .1, .38), (x + .07, .55), (x + .13, .82), (x - .13, .82), (x - .07, .55)], '#5a4a40' if x < .5 else '#6a2a28'); c.e_(x, .34, .025, .04, '#2a2018')
cuts.append(c)

fs = Image.new('RGB', (F * 4, F * 4))
for i, c in enumerate(cuts):
    # bleed colour outward so that filtering leaves no black fringe
    col = c.im.resize((F, F), Image.LANCZOS); m = c.m.resize((F, F), Image.LANCZOS)
    fs.paste(col, ((i % 4) * F, (i // 4) * F)); fs.paste(m.convert('RGB'), ((i % 4) * F, (i // 4 + 2) * F))
fs.save(f'{OUT}/front.webp', 'WEBP', quality=85, method=6)
fs.save('/tmp/front.jpg')
for n in ('rooms', 'front'): print(n, os.path.getsize(f'{OUT}/{n}.webp') // 1000, 'K')
