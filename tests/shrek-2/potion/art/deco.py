"""Paints the decoration atlas: book spines, potion shelves, paintings, banners, rugs, signs, labels and windows.
Everything here is drawn procedurally. Output: assets/potion/tex/deco.webp and deco.json."""
import json, math, random, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops
from texlib import *

N = 2048
SS = 2  # supersampling


def font(sz, kind='serif'):
    names = {'serif': ['NotoSerifDisplay-Bold.ttf', 'LiberationSerif-Bold.ttf', 'DejaVuSerif-Bold.ttf'],
             'italic': ['NotoSerifDisplay-BoldItalic.ttf', 'LiberationSerif-BoldItalic.ttf', 'DejaVuSerif-Bold.ttf'],
             'plain': ['LiberationSerif-Regular.ttf', 'DejaVuSerif.ttf'],
             'sans': ['LiberationSans-Bold.ttf', 'DejaVuSans-Bold.ttf']}[kind]
    for n in names:
        for d in ('noto', 'liberation', 'dejavu'):
            p = f'/usr/share/fonts/truetype/{d}/{n}'
            if os.path.exists(p): return ImageFont.truetype(p, int(sz))
    return ImageFont.load_default(int(sz))


def C(h, a=255):
    h = h.lstrip('#'); return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def sh(c, k):
    c = C(c) if isinstance(c, str) else c
    return tuple(max(0, min(255, int(v * k))) for v in c[:3]) + (c[3],)


def mix(a, b, t):
    a = C(a) if isinstance(a, str) else a; b = C(b) if isinstance(b, str) else b
    return tuple(int(x + (y - x) * t) for x, y in zip(a, b))


class Pic:
    def __init__(s, w, h, bg=None, seed=1):
        s.w, s.h = w * SS, h * SS; s.im = Image.new('RGBA', (s.w, s.h), C(bg) if bg else (0, 0, 0, 0)); s.d = ImageDraw.Draw(s.im, 'RGBA'); s.r = random.Random(seed)

    def c(s, c): return C(c) if isinstance(c, str) else c
    def rect(s, x0, y0, x1, y1, c, o=None, w=0): s.d.rectangle([x0 * s.w, y0 * s.h, x1 * s.w, y1 * s.h], fill=s.c(c) if c else None, outline=s.c(o) if o else None, width=int(w * SS))
    def ell(s, x, y, rx, ry=None, c='#000000', o=None, w=0):
        ry = rx * s.w / s.h if ry is None else ry
        s.d.ellipse([(x - rx) * s.w, (y - ry) * s.h, (x + rx) * s.w, (y + ry) * s.h], fill=s.c(c) if c else None, outline=s.c(o) if o else None, width=int(w * SS))
    def poly(s, pts, c, o=None): s.d.polygon([(x * s.w, y * s.h) for x, y in pts], fill=s.c(c) if c else None, outline=s.c(o) if o else None)
    def line(s, pts, c, w=3): s.d.line([(x * s.w, y * s.h) for x, y in pts], fill=s.c(c), width=max(1, int(w * SS)), joint='curve')
    def arc(s, x, y, rx, ry, a0, a1, c, w=3): s.d.arc([(x - rx) * s.w, (y - ry) * s.h, (x + rx) * s.w, (y + ry) * s.h], a0, a1, fill=s.c(c), width=int(w * SS))

    def grad(s, top, bot, y0=0, y1=1):
        a, b = int(y0 * s.h), int(y1 * s.h)
        for y in range(a, b): s.d.line([(0, y), (s.w, y)], fill=mix(top, bot, (y - a) / max(1, b - a)))

    def text(s, t, x, y, size, c, kind='serif', maxw=.9, stroke=0, sc=None, spacing=0):
        px = size * s.h; f = font(px, kind)
        lines = t.split('\n')
        wmax = max(s.d.textlength(l, font=f) for l in lines)
        if wmax > maxw * s.w: px *= maxw * s.w / wmax; f = font(px, kind)
        lh = px * 1.15; y0 = y * s.h - lh * (len(lines) - 1) / 2
        for i, l in enumerate(lines):
            s.d.text((x * s.w, y0 + i * lh), l, font=f, fill=s.c(c), anchor='mm', stroke_width=int(stroke * SS), stroke_fill=s.c(sc) if sc else None)

    def star(s, x, y, r, c, n=5, k=.45, rot=-90):
        pts = []
        for i in range(n * 2):
            a = math.radians(rot + i * 180 / n); rr = r if i % 2 == 0 else r * k
            pts.append((x + rr * math.cos(a), y + rr * math.sin(a) * s.w / s.h))
        s.poly(pts, c)

    def heart(s, x, y, r, c):
        pts = []
        for i in range(60):
            t = i / 60 * 2 * math.pi; hx = 16 * math.sin(t) ** 3; hy = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
            pts.append((x + hx / 16 * r, y - hy / 16 * r * s.w / s.h))
        s.poly(pts, c)

    def crown(s, x, y, r, c='#e8b848', o='#8a5a18'):
        k = s.w / s.h
        P = [(-1, .5), (-1.1, -.5), (-.5, 0), (0, -.7), (.5, 0), (1.1, -.5), (1, .5)]
        s.poly([(x + a * r, y + b * r * k) for a, b in P], c, o)
        s.rect(x - r, y + .3 * r * k, x + r, y + .6 * r * k, sh(c, .85))
        for a, b in ((-1.1, -.5), (0, -.7), (1.1, -.5)): s.ell(x + a * r, y + b * r * k, r * .14, None, c)
        for a in (-.6, 0, .6): s.ell(x + a * r, y + .45 * r * k, r * .1, None, '#b02030')

    def fleur(s, x, y, r, c):
        k = s.w / s.h; P = lambda a, b: (x + a * r, y + b * r * k)
        s.poly([P(0, -1.2), P(.28, -.5), P(.12, .2), P(-.12, .2), P(-.28, -.5)], c)
        for sg in (-1, 1):
            s.poly([P(sg * .15, .2), P(sg * .3, -.4), P(sg * .7, -.6), P(sg * 1, -.3), P(sg * .85, .1), P(sg * .7, -.2), P(sg * .45, -.15), P(sg * .3, .2)], c)
            s.poly([P(sg * .1, .4), P(sg * .6, .8), P(sg * .5, .5), P(sg * .3, .4)], c)
        s.poly([P(-.45, .2), P(.45, .2), P(.45, .4), P(-.45, .4)], c); s.poly([P(-.15, .4), P(.15, .4), P(0, 1)], c)

    def flower(s, x, y, r, c, mid='#f0c040', n=6):
        k = s.w / s.h
        for i in range(n):
            a = i * 2 * math.pi / n + s.r.random() * .2
            s.ell(x + math.cos(a) * r * .6, y + math.sin(a) * r * .6 * k, r * .45, None, sh(c, .85 + .2 * s.r.random()))
        s.ell(x, y, r * .3, None, mid)

    def leaf(s, x, y, L, a, c, wd=.35):
        k = s.w / s.h; pts = []
        for sg in (1, -1):
            for i in (range(9) if sg > 0 else range(8, -1, -1)):
                u = i / 8; w = math.sin(u * math.pi) * L * wd * sg
                px, py = u * L, w
                pts.append((x + px * math.cos(a) - py * math.sin(a), y + (px * math.sin(a) + py * math.cos(a)) * k))
        s.poly(pts, c)

    def grain(s, amt=.12, base=8, seed=0):
        a = np.asarray(s.im, np.float32) / 255; n = max(s.w, s.h)
        g = fbm(n, base, 5, seed)[:s.h, :s.w, None]; f = np.random.default_rng(seed).random((s.h, s.w, 1)).astype(np.float32)
        a[..., :3] *= 1 + (g - .5) * amt * 2 + (f - .5) * amt * .6
        s.im = img(a); s.d = ImageDraw.Draw(s.im, 'RGBA'); return s

    def vignette(s, k=.4):
        a = np.asarray(s.im, np.float32) / 255; yy, xx = np.mgrid[0:s.h, 0:s.w]
        d = np.hypot((xx / s.w - .5) * 2, (yy / s.h - .5) * 2)[..., None]
        a[..., :3] *= 1 - k * np.clip(d - .5, 0, 1); s.im = img(a); s.d = ImageDraw.Draw(s.im, 'RGBA'); return s

    def blur(s, r=1): s.im = s.im.filter(ImageFilter.GaussianBlur(r * SS)); s.d = ImageDraw.Draw(s.im, 'RGBA'); return s

    def painterly(s):
        s.im = s.im.filter(ImageFilter.GaussianBlur(1.2 * SS)).filter(ImageFilter.ModeFilter(5)); s.d = ImageDraw.Draw(s.im, 'RGBA')
        return s.grain(.1, 6, s.r.randint(0, 99)).vignette(.45)

    def scribble(s, x0, y0, x1, y1, rows, c='#4a3a2a', w=1.5):
        for i in range(rows):
            y = y0 + (y1 - y0) * (i + .5) / rows; x = x0; end = x1 - s.r.random() * (x1 - x0) * .3
            while x < end:
                L = (x1 - x0) * s.r.uniform(.06, .18); n = 8
                s.line([(x + L * j / n, y + (s.r.random() - .5) * (y1 - y0) / rows * .4) for j in range(n + 1)], c, w); x += L + (x1 - x0) * .04


BOOKS = ['#7a2a22', '#2e4a6a', '#3a5a32', '#8a5a2a', '#5a2e4a', '#a07a3a', '#4a3020', '#6a6a50', '#2a3a4a', '#8a3a2a']
PASTEL = ['#c86a8a', '#7a8ac8', '#d8a04a', '#6aa88a', '#a07ac0', '#d87a5a', '#5a9ab0', '#e0c070']
POT = ['#e040c0', '#40c060', '#4080f0', '#f0c030', '#f05030', '#a050f0', '#30d0d0', '#f080b0', '#90e030']


def books(seed, pal=BOOKS, bg='#1e140c'):
    p = Pic(512, 128, bg, seed); r = p.r; x = 0
    while x < 1:
        w = r.uniform(.018, .045); h = r.uniform(.62, .95); c = r.choice(pal)
        if r.random() < .06 and x < .85:  # lying stack
            for i in range(r.randint(2, 4)):
                y1 = 1 - i * .13; p.rect(x + .005, y1 - .12, x + .1 - i * .008, y1, sh(r.choice(pal), .9)); p.rect(x + .03, y1 - .12, x + .036, y1, '#c8a050')
            x += .11; continue
        if r.random() < .04: x += .02; continue
        c = sh(c, r.uniform(.75, 1.15))
        for i in range(6):
            k = .6 + .5 * math.sin((i + .5) / 6 * math.pi); p.rect(x + w * i / 6, 1 - h, x + w * (i + 1) / 6, 1, sh(c, k))
        g = '#c8a050' if r.random() < .7 else sh(c, 1.5)
        for y in (1 - h + .08, 1 - h + .14, .88, .93)[:r.choice((2, 4))]: p.rect(x, y, x + w, y + .025, g)
        if r.random() < .5: p.rect(x + w * .15, 1 - h + .22, x + w * .85, 1 - h + .38, sh(c, .5) if r.random() < .5 else '#d8c8a0')
        x += w + .002
    return p.grain(.1, 16, seed)


def bottle(p, x, y, w, h, c, kind, glass='#c8d8e0'):
    k = p.w / p.h
    g = C(glass, 255); g = mix(g, '#3a3020', .55)
    if kind == 0:  # round flask
        p.rect(x - w * .15, y - h, x + w * .15, y - h * .4, g); p.ell(x, y - w * .5 * k, w * .5, None, g); p.ell(x, y - w * .45 * k, w * .43, w * .38 * k, c)
    elif kind == 1:  # tall
        p.rect(x - w * .3, y - h * .7, x + w * .3, y, g); p.poly([(x - w * .3, y - h * .7), (x + w * .3, y - h * .7), (x + w * .12, y - h * .85), (x - w * .12, y - h * .85)], g)
        p.rect(x - w * .12, y - h, x + w * .12, y - h * .8, g); p.rect(x - w * .26, y - h * .55, x + w * .26, y - .01, c)
    elif kind == 2:  # cone
        p.poly([(x - w * .5, y), (x + w * .5, y), (x + w * .12, y - h * .7), (x - w * .12, y - h * .7)], g); p.rect(x - w * .12, y - h, x + w * .12, y - h * .65, g)
        p.poly([(x - w * .46, y - .01), (x + w * .46, y - .01), (x + w * .26, y - h * .4), (x - w * .26, y - h * .4)], c)
    else:  # jar
        p.rect(x - w * .4, y - h * .6, x + w * .4, y, g); p.rect(x - w * .36, y - h * .45, x + w * .36, y - .01, c); p.rect(x - w * .44, y - h * .7, x + w * .44, y - h * .58, '#8a6a40')
    if kind < 3: p.rect(x - w * .16, y - h - .06, x + w * .16, y - h + .02, '#a07848')
    p.rect(x - w * .22, y - h * .5, x - w * .14, y - h * .15, mix(c, '#ffffff', .6))
    if p.r.random() < .4: p.rect(x - w * .2, y - h * .32, x + w * .2, y - h * .14, '#e8dcc0')


def potions(seed):
    p = Pic(512, 128, '#2a1e10', seed); r = p.r; x = .03
    while x < .97:
        w = r.uniform(.035, .06); bottle(p, x, 1, w, r.uniform(.45, .85), sh(r.choice(POT), r.uniform(.8, 1.1)), r.randint(0, 3)); x += w + r.uniform(.005, .03)
    return p


def landscape(seed, dusk=False):
    p = Pic(256, 192, None, seed); r = p.r
    p.grad('#e0a060' if dusk else '#7aa0c8', '#f0d8a8' if dusk else '#e8e4d0', 0, .7)
    for i in range(9): p.ell(r.random(), r.uniform(.1, .35), r.uniform(.08, .2), .04, mix('#e0a060' if dusk else '#90b0d0', '#fffaf0', .6))
    p.ell(.7, .3 if not dusk else .5, .05, None, '#fff4d0')
    for j, (c, y) in enumerate((('#8a90b0', .5), ('#6a8060', .58), ('#4a6a30', .68), ('#3a5424', .82))):
        ph = r.random() * 6; p.poly([(0, 1)] + [(i / 20, y + .06 * math.sin(i / 3 + ph) + .02 * math.sin(i + ph)) for i in range(21)] + [(1, 1)], mix(c, '#c08050', .25) if dusk else c)
    # castle
    cx = .35; p.rect(cx - .08, .42, cx + .08, .58, '#d8ccb8')
    for dx, hh in ((-.08, .3), (0, .24), (.08, .33)):
        p.rect(cx + dx - .018, hh, cx + dx + .018, .58, '#e0d4c0'); p.poly([(cx + dx - .025, hh), (cx + dx + .025, hh), (cx + dx, hh - .1)], '#5a6a90')
    p.poly([(.45, .62), (.5, .62), (.7, 1), (.4, 1)], '#a8c0d0')
    for i in range(14):
        x = r.choice((r.uniform(0, .25), r.uniform(.75, 1))); y = r.uniform(.6, .9)
        p.rect(x - .006, y, x + .006, y + .1, '#4a3020'); p.ell(x, y, r.uniform(.04, .08), None, sh('#3e5a24', r.uniform(.7, 1.3)))
    return p.painterly()


def soft(p, draw, r=3, alpha=1.0):
    """Paint onto a blurred overlay."""
    o = Pic(p.w // SS, p.h // SS); draw(o); o.im = o.im.filter(ImageFilter.GaussianBlur(r * SS))
    if alpha < 1: o.im.putalpha(o.im.getchannel('A').point(lambda v: int(v * alpha)))
    p.im.alpha_composite(o.im); p.d = ImageDraw.Draw(p.im, 'RGBA')


def figure(p, x, y, s, robe, hair, skin='#d8a888', crown=True, long=False, beard=False):
    k = p.w / p.h; Y = lambda v: y + v * s * k; X = lambda v: x + v * s
    fine = s > .4
    if long: p.ell(x, Y(.12), .3 * s, .46 * s * k, sh(hair, .7))
    body = [(X(-.75), Y(1.7)), (X(-.66), Y(.85)), (X(-.55), Y(.66)), (X(-.22), Y(.52)), (X(.22), Y(.52)), (X(.55), Y(.66)), (X(.66), Y(.85)), (X(.75), Y(1.7))]
    p.poly(body, robe)
    p.poly([(X(-.26), Y(.52)), (X(.26), Y(.52)), (X(.02), Y(1.0))], '#d8ccb4' if not long else sh(skin, .9))
    if long: p.poly([(X(-.3), Y(.78)), (X(.3), Y(.78)), (X(.1), Y(1.1)), (X(-.1), Y(1.1))], robe); p.line([(X(-.3), Y(.78)), (X(.3), Y(.78))], '#c8a050', 2)
    else:
        p.poly([(X(-.62), Y(.72)), (X(-.25), Y(.5)), (X(-.05), Y(1.7)), (X(-.4), Y(1.7))], '#d8d0c0'); p.poly([(X(.62), Y(.72)), (X(.25), Y(.5)), (X(.05), Y(1.7)), (X(.4), Y(1.7))], '#c8c0b0')
        for i in range(8): p.ell(X((-.3 if i % 2 else .3) * (1 - i * .03)), Y(.75 + i * .1), .02 * s, .04 * s * k, '#302820')
    p.arc(x, Y(.6), .3 * s, .3 * s * k, 20, 160, '#c8a050', 3)
    p.rect(X(-.09), Y(.2), X(.09), Y(.56), sh(skin, .8))
    p.ell(x, Y(-.02), .21 * s, .27 * s * k, skin); p.ell(x, Y(.1), .16 * s, .19 * s * k, skin)
    p.d.chord([X(-.24) * p.w, Y(-.34) * p.h, X(.24) * p.w, Y(.12) * p.h], 175, 365, fill=C(hair))
    for sg in (-1, 1): p.ell(X(sg * .21), Y(-.04), .05 * s, .14 * s * k, sh(hair, .85))
    if fine:
        def shade(o):
            o.ell(X(.17), Y(.05), .12 * s, .3 * s * k, (90, 50, 30, 150)); o.ell(x, Y(.34), .12 * s, .07 * s * k, (70, 40, 25, 170))
            o.poly([(X(.2), Y(.6)), (X(.8), Y(.7)), (X(.8), Y(1.7)), (X(.1), Y(1.7))], (20, 10, 10, 130))
            for sg in (-1, 1): o.ell(X(sg * .085), Y(-.01), .05 * s, .03 * s * k, (110, 60, 40, 120)); o.ell(X(sg * .11), Y(.1), .04 * s, None, (200, 90, 80, 70))
            o.ell(X(-.07), Y(-.1), .07 * s, .05 * s * k, (255, 230, 200, 90))
        soft(p, shade, 4)
    for sg in (-1, 1):
        p.ell(X(sg * .085), Y(0), .035 * s, .016 * s * k, '#e8dcc8'); p.ell(X(sg * .085), Y(0), .015 * s, None, '#3a2818')
        p.line([(X(sg * .04), Y(-.06)), (X(sg * .09), Y(-.075)), (X(sg * .14), Y(-.055))], sh(hair, .55), 1.5)
    p.line([(X(.015), Y(0)), (X(.03), Y(.1)), (X(0), Y(.115))], sh(skin, .7), 1.5)
    if beard: p.d.chord([X(-.2) * p.w, Y(-.02) * p.h, X(.2) * p.w, Y(.36) * p.h], 15, 165, fill=sh(hair, .9))
    p.line([(X(-.05), Y(.17)), (X(0), Y(.18)), (X(.05), Y(.17))], '#8a4a3a', 2)
    if crown: p.crown(x, Y(-.32), .19 * s, '#c89a40')


def portrait(seed, robe, hair, bg, **k):
    p = Pic(192, 256, bg, seed); p.grad(sh(bg, 1.2), sh(bg, .5))
    soft(p, lambda o: o.ell(.4, .35, .4, .3, sh(bg, 2.2)), 20, .7)
    for i in range(5): p.poly([(i * .06, 0), (i * .06 + .08, 0), (i * .04 + .05, .6), (i * .05 + .06, 1), (i * .05, 1)], sh('#6a1a20', .6 + .15 * (i % 3)))
    p.rect(.82, 0, .95, 1, sh(bg, 1.4)); p.rect(.8, .1, .97, .14, sh(bg, 1.7))
    p.blur(2)
    figure(p, .53, .37, .6, robe, hair, **k)
    p.im = p.im.filter(ImageFilter.GaussianBlur(.8 * SS)); p.d = ImageDraw.Draw(p.im, 'RGBA')
    a = np.asarray(p.im, np.float32) / 255; l = lum(a[..., :3])[..., None]; a[..., :3] = (l + (a[..., :3] - l) * .75) * np.array([1.0, .93, .8]); p.im = img(a)
    return p.grain(.12, 6, seed).vignette(.6)


def flowers(seed, bg='#e8dcc8'):
    p = Pic(192, 256, bg, seed); r = p.r
    for i in range(12):
        a = -math.pi / 2 + r.uniform(-1.2, 1.2); p.leaf(.5, .75, r.uniform(.25, .4), a, sh('#4a7a3a', r.uniform(.8, 1.2)))
    for i in range(7):
        x, y = r.uniform(.25, .75), r.uniform(.2, .6); p.line([(.5, .8), (x, y)], '#4a7a3a', 3)
        p.flower(x, y, r.uniform(.1, .16), r.choice(['#e86a9a', '#f0a0c0', '#f08a50', '#b080e0', '#f0d060']), n=r.choice((5, 7, 9)))
    p.poly([(.38, .72), (.62, .72), (.58, .95), (.42, .95)], '#6a8ac0')
    return p.grain(.08).blur(.6)


def fairy(seed):
    p = Pic(192, 256, None, seed); p.grad('#f0b0d0', '#a080c0')
    for i in range(20): p.star(p.r.random(), p.r.random(), p.r.uniform(.01, .03), '#fff8d0')
    for sg in (-1, 1): p.ell(.5 + sg * .25, .5, .16, .2, '#e8e0f4'); p.ell(.5 + sg * .2, .7, .1, .12, '#e0d8f0')
    p.ell(.5, .2, .16, None, '#d8d8e8')
    figure(p, .5, .38, .6, '#5a8ad8', '#d0d0e0', crown=False)
    for sg in (-1, 1): p.ell(.5 + sg * .05, .38, .045, None, None, '#c04060', 2)
    p.line([(.75, .7), (.85, .45)], '#604020', 3); p.star(.85, .44, .07, '#ffe060')
    return p.painterly()


def banner(c, g='#e0b048', kind=0):
    p = Pic(128, 320, None, 3)
    p.poly([(0, 0), (1, 0), (1, 1), (.5, .88), (0, 1)], c)
    p.line([(.07, 0), (.07, .95), (.5, .84), (.93, .95), (.93, 0)], g, 5); p.rect(0, 0, 1, .04, g)
    if kind == 0: p.crown(.5, .3, .3, g); p.fleur(.5, .6, .25, g)
    elif kind == 1: p.fleur(.5, .35, .33, g); p.star(.5, .65, .15, g, 8, .5)
    else: p.heart(.5, .35, .3, g); p.star(.5, .62, .2, g)
    a = np.asarray(p.im, np.float32) / 255; xx = np.arange(p.w) / p.w
    a[..., :3] *= (.85 + .15 * np.sin(xx * 18))[None, :, None]; p.im = img(a)
    return p.grain(.1, 8, kind)


def crest():
    p = Pic(192, 224, None, 4)
    S = [(.1, .1), (.9, .1), (.9, .5), (.8, .75), (.5, .97), (.2, .75), (.1, .5)]
    p.poly(S, '#d8a840'); p.poly([(.5 + (x - .5) * .88, .5 + (y - .5) * .9) for x, y in S], '#2a4a8a')
    p.poly([(.5, .15), (.85, .15), (.85, .5), (.5, .5)], '#a02030'); p.poly([(.15, .5), (.5, .5), (.5, .92), (.24, .72), (.15, .5)], '#a02030')
    p.fleur(.32, .33, .11, '#e8c060'); p.star(.68, .33, .1, '#e8c060'); p.star(.36, .64, .08, '#e8c060'); p.fleur(.64, .64, .09, '#e8c060')
    return p.grain(.08)


def rug(seed, w, h, c0, c1, c2, round_=False):
    p = Pic(w, h, None if round_ else c0, seed)
    if round_:
        for i, (rr, c) in enumerate(((1, c1), (.96, c0), (.86, c2), (.83, c0), (.6, c1), (.57, c2), (.5, c0), (.3, c1), (.26, c0))): p.ell(.5, .5, rr * .5, rr * .5, c)
        for i in range(24):
            a = i / 24 * 2 * math.pi; p.flower(.5 + .355 * math.cos(a), .5 + .355 * math.sin(a), .022, c1, c2, 5)
        for i in range(16):
            a = i / 16 * 2 * math.pi; p.leaf(.5, .5, .22 if i % 2 else .16, a, c1 if i % 2 else c2, .16)
        for i in range(48):
            a = i / 48 * 2 * math.pi; p.ell(.5 + .455 * math.cos(a), .5 + .455 * math.sin(a), .008, None, c1)
        for i in range(24):
            a = (i + .5) / 24 * 2 * math.pi; p.leaf(.5 + .31 * math.cos(a), .5 + .31 * math.sin(a), .05, a, c2, .3)
        p.flower(.5, .5, .09, c2, c1, 8)
    else:
        k = w / h
        for m, c in ((0, c1), (.02, c0), (.04, c2), (.12, c1), (.135, c0)): p.rect(m, m * k, 1 - m, 1 - m * k, c)
        n = int(1 / .08)
        for i in range(n):
            t = (i + .5) / n
            for y in (.08 * k, 1 - .08 * k): p.star(t, y, .025, c1, 4, .5)
        m = int(n / k)
        for i in range(1, m - 1):
            t = (i + .5) / m
            for x in (.08, .92): p.star(x, t, .025, c1, 4, .5)
        for j in range(max(1, round(1 / k))):
            cy = (j + .5) / max(1, round(1 / k))
            for q in range(7):
                for w_ in range(7): p.star(.2 + q * .1, cy + (w_ - 3) * .1 * k, .02, mix(c0, c1, .35), 4, .5)
            for rr, c in ((.26, c1), (.24, c2), (.16, c0), (.1, c1)): p.star(.5, cy, rr, c, 8, .75)
            p.flower(.5, cy, .07, c2, c0, 8)
            for sx in (-1, 1):
                for sy in (-1, 1): p.flower(.5 + sx * .24, cy + sy * .24 * k, .04, c1, c2, 5)
    a = np.asarray(p.im.filter(ImageFilter.GaussianBlur(1.5)), np.float32) / 255; yy, xx = np.mgrid[0:p.h, 0:p.w]
    mu = a[..., :3][a[..., 3] > .5].mean(0); a[..., :3] = mu + (a[..., :3] - mu) * .6
    a[..., :3] *= (.9 + .1 * ((xx // 2 + yy // 2) % 2))[..., None]; p.im = img(a)
    return p.grain(.12, 6, seed)


def tapestry():
    p = Pic(256, 320, '#3a5a4a', 9); r = p.r
    p.rect(.06, .05, .94, .95, '#5a7a8a'); p.rect(.06, .55, .94, .95, '#4a6a3a')
    for i in range(80): p.flower(r.uniform(.1, .9), r.uniform(.58, .92), .015, r.choice(['#e8d8b0', '#d06070', '#e0b050']), n=5)
    for x in (.25, .75):
        p.rect(x - .02, .35, x + .02, .75, '#6a4a30')
        for i in range(10): p.ell(x + r.uniform(-.1, .1), r.uniform(.2, .42), .08, None, sh('#3a6a3a', r.uniform(.8, 1.3)))
        for i in range(8): p.ell(x + r.uniform(-.12, .12), r.uniform(.18, .45), .015, None, '#d04040')
    figure(p, .5, .5, .3, '#a03040', '#c8a050', long=True)
    p.rect(.03, .025, .97, .975, None, '#c8a050', 6)
    return p.grain(.15, 12, 9).blur(.5)


def clock():
    p = Pic(192, 192, None, 2); p.ell(.5, .5, .5, None, '#c8a050'); p.ell(.5, .5, .46, None, '#f2ead6')
    R = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']
    for i in range(60):
        a = i / 60 * 2 * math.pi; L = .39 if i % 5 == 0 else .42
        p.line([(.5 + L * math.sin(a), .5 - L * math.cos(a)), (.5 + .44 * math.sin(a), .5 - .44 * math.cos(a))], '#302820', 2 if i % 5 == 0 else 1)
    for i, t in enumerate(R):
        a = i / 12 * 2 * math.pi; p.text(t, .5 + .32 * math.sin(a), .5 - .32 * math.cos(a), .09, '#302820', maxw=.14)
    p.line([(.5, .5), (.5 + .2 * math.sin(math.pi / 3), .5 - .2 * math.cos(math.pi / 3))], '#201810', 6); p.line([(.5, .5), (.5, .22)], '#201810', 4); p.ell(.5, .5, .03, None, '#a08030')
    return p


def sign(t, w, h, bg, fg, edge=None, kind='serif', size=.55, seed=1):
    p = Pic(w, h, bg, seed); p.grain(.15, 6, seed)
    if edge: p.rect(.02, .06, .98, .94, None, edge, 3)
    p.text(t, .5, .52, size, fg, kind, .88)
    return p


def planksign(t, arrow=1):
    p = Pic(256, 96, None, 5)
    P = [(0, .1), (.82, .05), (1, .5), (.82, .95), (0, .9)]
    p.poly(P if arrow > 0 else [(1 - x, y) for x, y in P], '#8a6440')
    for i in range(14): y = p.r.uniform(.12, .88); p.line([(.05, y), (.8, y + p.r.uniform(-.03, .03))], '#6a4a2c', 1.5)
    p.text(t, .43 if arrow > 0 else .57, .52, .5, '#f0e4c8', 'serif', .7)
    return p.grain(.2, 8, 5)


def label(t, seed=1, w=192, h=128):
    p = Pic(w, h, '#efe4c8', seed); p.rect(.04, .06, .96, .94, None, '#5a4030', 2); p.text(t, .5, .5, .3, '#2a1c14', 'serif', .84)
    return p.grain(.1, 6, seed).vignette(.3)


def fineprint():
    p = Pic(192, 128, '#efe4c8', 7); p.rect(.04, .06, .96, .94, None, '#5a4030', 2)
    p.text('Happily Ever After', .5, .2, .14, '#2a1c14'); p.scribble(.12, .32, .88, .7, 6, '#5a4a3a', 1); p.text('*until midnight', .5, .8, .13, '#8a2020', 'italic')
    return p.grain(.1, 6, 7)


def poster():
    p = Pic(192, 256, '#f4ecd8', 3); p.rect(.06, .05, .94, .95, '#8ab0d8'); p.grad('#f0c0d0', '#a0c0e8', .05, .78)
    p.rect(0, 0, .06, 1, '#f4ecd8'); p.rect(.94, 0, 1, 1, '#f4ecd8')
    for i in range(10): p.star(p.r.uniform(.1, .9), p.r.uniform(.1, .6), .03, '#fff8e0')
    # a generic storybook knight in shining armour
    p.poly([(.15, .78), (.22, .58), (.5, .5), (.78, .58), (.85, .78)], '#b8c0cc'); p.poly([(.4, .55), (.6, .55), (.62, .78), (.38, .78)], '#3a6a5a')
    p.ell(.25, .62, .1, .05, '#d0d8e0'); p.ell(.75, .62, .1, .05, '#d0d8e0'); p.fleur(.5, .67, .06, '#e8c060')
    p.rect(.45, .42, .55, .54, '#d8a888'); p.ell(.5, .34, .13, .13, '#ecc0a0')
    p.d.chord([.35 * p.w, .18 * p.h, .65 * p.w, .42 * p.h], 170, 370, fill=C('#7a4a28'))
    for sg in (-1, 1): p.ell(.5 + sg * .05, .35, .015, None, '#302018')
    p.arc(.5, .39, .05, .03, 20, 160, '#903a30', 2)
    p.rect(.06, .78, .94, .95, '#3a5a8a'); p.text('SIR GALAHAD', .5, .865, .08, '#f8e8b0', maxw=.8)
    return p.grain(.06)


def cover(c, g='#e0b048', motif=0, title=None):
    p = Pic(128, 160, c, motif + 20); p.rect(.08, .06, .92, .94, None, g, 3); p.rect(.14, .11, .86, .89, None, g, 1)
    p.rect(0, 0, .06, 1, sh(c, .7))
    if motif == 0: p.heart(.52, .55, .2, g)
    elif motif == 1: p.crown(.52, .55, .2, g)
    elif motif == 2: p.star(.52, .55, .22, g)
    else: p.fleur(.52, .55, .2, g)
    if title: p.text(title, .52, .25, .13, g, 'italic', .7)
    return p.grain(.12, 8, motif)


def page(seed, draw=0):
    p = Pic(256, 160, '#f0e6cc', seed); p.line([(.5, 0), (.5, 1)], '#a89878', 3)
    p.scribble(.06, .1, .45, .9, 9)
    if draw == 0: p.scribble(.55, .1, .94, .9, 9)
    elif draw == 1:
        p.rect(.68, .35, .82, .85, None, '#7a6aa0', 3); p.poly([(.65, .35), (.85, .35), (.75, .12)], None, '#c04060'); p.rect(.55, .85, .95, .9, '#60a050'); p.ell(.88, .2, .04, None, '#f0c030')
    else:
        p.rect(.55, .1, .95, .9, None, '#a08050', 2); figure(p, .75, .4, .2, '#a04060', '#c8a050', long=True)
    a = np.asarray(p.im, np.float32) / 255; xx = np.abs(np.arange(p.w) / p.w - .5); a[..., :3] *= (.7 + .3 * np.clip(xx * 12, 0, 1))[None, :, None]; p.im = img(a)
    return p.grain(.06, 8, seed)


def paper(seed):
    p = Pic(96, 128, '#eee4cc', seed); p.scribble(.12, .12, .88, .85, 10, '#4a4038', 1.2); return p.grain(.08, 6, seed)


def magazine(seed, c, t):
    p = Pic(96, 128, c, seed); p.text(t, .5, .15, .16, '#ffffff', maxw=.85); p.ell(.5, .6, .3, None, sh(c, 1.4)); p.star(.5, .6, .2, '#fff0a0'); return p


def carving():
    p = Pic(160, 200, None, 4)
    pts = [[(.3, .95), (.32, .1)], [(.32, .1), (.62, .08), (.8, .2), (.8, .38), (.62, .52), (.32, .52)], [(.15, .75), (.5, .62)]]
    for L in pts: p.line(L, '#2a1a10', 16)
    for L in pts: p.line(L, '#d8b888', 9)
    for L in pts: p.line([(x + .01, y + .005) for x, y in L], '#f0d8b0', 3)
    return p.grain(.15, 8, 4)


def claws():
    p = Pic(128, 192, None, 6)
    for i in range(4):
        x = .2 + i * .17; P = [(x + .12, .08 + i * .03), (x + .05, .5), (x - .08, .9 - (3 - i) * .03)]
        p.poly([P[0], (P[1][0] + .05, .5), P[2], (P[1][0] - .05, .5)], '#2a1a10'); p.poly([P[0], (P[1][0] + .025, .5), P[2], (P[1][0] - .025, .5)], '#e0c090')
    return p


def leaded(lit=False):
    p = Pic(128, 256, '#d8e4ec' if not lit else '#ffd890', 3); r = p.r
    for j in range(8):
        for i in range(4):
            x, y = i / 4, j / 8; c = sh('#c8d8e4' if not lit else '#ffcc80', r.uniform(.85, 1.1))
            p.rect(x, y, x + .25, y + .125, c, '#2a2a30', 3)
    for j in range(1, 8):
        for i in range(1, 4):
            x, y = i / 4, j / 8; p.poly([(x, y - .03), (x + .06, y), (x, y + .03), (x - .06, y)], '#80a8d0' if not lit else '#ffb060', '#2a2a30')
    p.rect(0, 0, 1, 1, None, '#2a2a30', 5)
    return p


def lattice():
    p = Pic(128, 192, '#f0d8a0', 8)
    for i in range(-8, 12):
        p.line([(i / 6, 0), (i / 6 + 1, 1)], '#2a2420', 3); p.line([(i / 6, 0), (i / 6 - 1, 1)], '#2a2420', 3)
    return p.grain(.15)


def stained():
    p = Pic(128, 256, '#3a5ab0', 5); r = p.r
    for j in range(10):
        for i in range(5): p.rect(i / 5, j / 10, (i + 1) / 5, (j + 1) / 10, sh(r.choice(['#3a5ab0', '#4a70c0', '#6a50b0']), r.uniform(.8, 1.2)), '#201820', 2)
    p.rect(.1, .05, .9, .95, None, '#e0a030', 8)
    p.ell(.5, .4, .3, None, '#d04060', '#201820', 3); p.flower(.5, .4, .26, '#f0c040', '#f8f0d0', 8); p.star(.5, .75, .18, '#60c080', 6)
    return p.grain(.15)


def rose_window():
    p = Pic(192, 192, None, 5)
    p.ell(.5, .5, .5, None, '#201820')
    for i in range(12):
        a = i * 30; p.d.pieslice([.04 * p.w, .04 * p.h, .96 * p.w, .96 * p.h], a + 2, a + 28, fill=C(['#d04060', '#4060c0', '#e0a030'][i % 3]))
    p.ell(.5, .5, .25, None, '#201820'); p.flower(.5, .5, .22, '#f0d060', '#e06080', 8)
    return p.grain(.1)


def employee():
    p = Pic(160, 208, '#c8a8d0', 3); p.rect(.05, .04, .95, .96, None, '#6a3a7a', 4)
    p.text('WORKER OF\nTHE MONTH', .5, .15, .09, '#4a1a5a'); p.rect(.3, .27, .7, .58, '#f0e8f0'); p.ell(.5, .45, .1, None, '#f0f0f0'); p.ell(.5, .42, .07, .04, '#4060a0')
    for i in range(8):
        x, y = .14 + (i % 4) * .19, .64 + (i // 4) * .15; p.rect(x, y, x + .15, y + .12, '#e8dcc8'); p.ell(x + .075, y + .06, .035, None, '#a08070')
    return p.grain(.08)


def hazard():
    p = Pic(160, 128, '#e0b030', 3); p.rect(.04, .05, .96, .95, None, '#201810', 4); p.text('MASKS\nREQUIRED', .5, .42, .24, '#201810', 'sans')
    p.ell(.5, .78, .06, None, '#201810'); return p.grain(.15)


def gauge():
    p = Pic(96, 96, None, 2); p.ell(.5, .5, .5, None, '#b08040'); p.ell(.5, .5, .42, None, '#f0e8d0')
    p.arc(.5, .5, .34, .34, 300, 400, '#c02020', 6)
    for i in range(9):
        a = math.radians(140 + i * 32); p.line([(.5 + .28 * math.cos(a), .5 + .28 * math.sin(a)), (.5 + .37 * math.cos(a), .5 + .37 * math.sin(a))], '#201810', 2)
    p.line([(.5, .5), (.72, .3)], '#a01010', 3); p.ell(.5, .5, .05, None, '#201810'); return p


def stencil():
    p = Pic(128, 128, None, 2); p.star(.5, .4, .25, '#3a2414'); p.text('FRAGILE', .5, .82, .18, '#3a2414', 'sans'); return p


def chart():
    p = Pic(192, 256, '#e8dcc0', 4); p.text('SAFETY FIRST', .5, .08, .07, '#6a2020')
    for i in range(5):
        for j in range(6):
            x, y = .14 + i * .18, .22 + j * .13; bottle(p, x, y + .05, .1, .1, POT[(i * 3 + j) % 9], (i + j) % 4)
    return p.grain(.1)


def map_():
    p = Pic(256, 192, '#dcc8a0', 11); r = p.r
    for cx, cy, R in ((.35, .5, .25), (.75, .4, .15)):
        ph = [r.random() * 6 for _ in range(3)]
        P = [(cx + R * (1 + .2 * math.sin(3 * a + ph[0]) + .1 * math.sin(7 * a + ph[1])) * math.cos(a), cy + R * 1.2 * (1 + .2 * math.sin(4 * a + ph[2])) * math.sin(a)) for a in np.linspace(0, 6.28, 50)]
        p.poly(P, '#b8a878', '#5a4028')
    for i in range(8): x, y = r.uniform(.25, .45), r.uniform(.35, .65); p.poly([(x - .03, y), (x + .03, y), (x, y - .07)], '#7a6040')
    p.star(.85, .8, .07, '#5a4028', 4, .3); p.rect(.02, .03, .98, .97, None, '#5a4028', 3)
    return p.grain(.15, 6, 11).vignette(.4)


def frieze():
    p = Pic(512, 64, '#e8dcc4', 1)
    for i in range(8):
        x = (i + .5) / 8; p.fleur(x, .5, .04, '#c8a050'); p.arc(x + .0625, .5, .03, .3, 0, 360, '#c8b898', 3)
    p.rect(0, 0, 1, .08, '#c8a050'); p.rect(0, .92, 1, 1, '#c8a050'); return p.grain(.06)


def ornament():
    """Gilded scrollwork on transparency."""
    p = Pic(256, 128, None, 1); g = '#d8a848'
    for sg in (-1, 1):
        for (ox, oy, R, t0) in ((.22, .5, .16, 0), (.4, .55, .08, 1)):
            P = [(.5 + sg * (ox + R * (1 - u * .85) * math.cos(t0 + u * 9)), oy + 2 * R * (1 - u * .85) * math.sin(t0 + u * 9)) for u in np.linspace(0, 1, 50)]
            p.line(P, g, 6)
        p.line([(.5, .8), (.5 + sg * .1, .85), (.5 + sg * .3, .85), (.5 + sg * .46, .7)], g, 6)
        for i in range(4): p.leaf(.5 + sg * (.08 + i * .1), .84, .08, -1.2 if sg > 0 else -1.94, g)
    p.fleur(.5, .45, .1, g); return p


def inlay():
    p = Pic(256, 256, None, 1)
    p.ell(.5, .5, .49, None, None, '#c8a050', 8); p.ell(.5, .5, .44, None, None, '#6a4a8a', 5)
    p.star(.5, .5, .42, (200, 160, 80, 255), 8, .4); p.star(.5, .5, .3, '#6a4a8a', 8, .4, -67); p.ell(.5, .5, .1, None, '#c8a050')
    return p.grain(.1)


def sigil():
    p = Pic(256, 256, None, 1); c = '#ffffff'
    for r_, w in ((.48, 5), (.4, 3), (.2, 3)): p.ell(.5, .5, r_, None, None, c, w)
    for k in (0, 1):
        P = [(.5 + .4 * math.cos(a), .5 + .4 * math.sin(a)) for a in [k * math.pi / 3 + i * 2 * math.pi / 3 for i in range(4)]]; p.line(P, c, 3)
    for i in range(24):
        a = i / 24 * 2 * math.pi; p.star(.5 + .44 * math.cos(a), .5 + .44 * math.sin(a), .02, c, 4)
    return p


def endgrain():
    p = Pic(128, 128, None, 3); p.ell(.5, .5, .5, None, '#4a3424'); p.ell(.5, .5, .45, None, '#b89468')
    for i in range(1, 10): p.ell(.52, .5, i * .045, i * .043, None, '#8a6a48', 1.5)
    p.line([(.5, .5), (.8, .3)], '#5a4028', 2); return p.grain(.1)


def web():
    p = Pic(128, 128, None, 3); c = (235, 235, 235, 255)
    A = [i / 6 * math.pi / 2 for i in range(7)]
    for a in A: p.line([(0, 0), (math.cos(a), math.sin(a))], c, 1.5)
    for r_ in (.2, .35, .5, .65, .8):
        for a, b in zip(A, A[1:]): m = (a + b) / 2; p.line([(r_ * math.cos(a), r_ * math.sin(a)), (r_ * .9 * math.cos(m), r_ * .9 * math.sin(m)), (r_ * math.cos(b), r_ * math.sin(b))], c, 1.2)
    return p


def facade_win():
    """Distant lit or dark arched window."""
    p = Pic(64, 128, None, 1); p.ell(.5, .25, .5, .25, '#3a3440'); p.rect(0, .25, 1, 1, '#3a3440')
    p.ell(.5, .27, .4, .2, '#ffd890'); p.rect(.1, .27, .9, .96, '#ffd890'); p.line([(.5, .07), (.5, 1)], '#3a3440', 3); p.line([(0, .6), (1, .6)], '#3a3440', 3)
    return p


def quilt():
    p = Pic(192, 192, '#e8d8e8', 3)
    for i in range(6):
        for j in range(6):
            x, y = i / 6, j / 6; p.rect(x, y, x + 1 / 6, y + 1 / 6, ['#e8c8d8', '#c8b8e0', '#f0e8f0'][(i + j) % 3], '#a898b8', 1)
            p.flower(x + 1 / 12, y + 1 / 12, .04, '#c070a0' if (i + j) % 2 else '#9080c0', '#f0d080', 5)
    return p.grain(.06)


def build():
    items = {
        'books0': books(1), 'books1': books(2), 'books2': books(3, PASTEL, '#6a5a70'), 'books3': books(4, PASTEL, '#6a5a70'),
        'pots0': potions(5), 'pots1': potions(6),
        'land0': landscape(1), 'land1': landscape(2, True),
        'king': portrait(1, '#2a4a8a', '#c8c0b0', '#3a3028', beard=True), 'queen': portrait(2, '#a03a5a', '#a05a30', '#2e3a40', long=True),
        'prince': portrait(3, '#e8e0d0', '#e8c060', '#4a3a50', crown=False), 'lord': portrait(4, '#3a5a3a', '#5a3a20', '#40302a', beard=True, crown=False),
        'flowers0': flowers(1), 'flowers1': flowers(2, '#d8e0e8'), 'fairy': fairy(1),
        'banner0': banner('#9a1e28'), 'banner1': banner('#2a4a8a', kind=1), 'banner2': banner('#7a3a8a', '#f0d0e0', 2), 'crest': crest(),
        'rug0': rug(1, 384, 384, '#7a1e24', '#d0a050', '#2a3a5a', True), 'rug1': rug(2, 256, 384, '#6a2430', '#c8a060', '#3a4a3a'),
        'rug2': rug(3, 384, 384, '#6a5a9a', '#e0c8e8', '#a07ab0', True), 'rug3': rug(4, 256, 384, '#3a5a6a', '#d8c8a0', '#8a4a3a'),
        'runner': rug(5, 128, 512, '#9a1a22', '#d8a848', '#6a1018'), 'tapestry': tapestry(),
        'clock': clock(),
        'potionroom': sign('POTION ROOM', 384, 80, '#4a1a4a', '#ff90e0', '#c080c0'),
        'congrats': sign('Congratulations, Newlyweds!', 768, 96, '#a01c24', '#f0c860', '#d8a848', 'italic', .6),
        'reception': sign('Reception', 256, 80, '#5a4a6a', '#f0e0b0', '#c8a050', 'italic'),
        'staff': sign('STAFF ONLY', 192, 64, '#6a4a30', '#f0e0c0'),
        'hunt': planksign('HUNT'), 'hunt2': planksign('THIS WAY', -1),
        'office': sign('F. Godmother', 256, 80, '#e8d8e8', '#8a4a8a', '#c8a050', 'italic'),
        'label0': label('Happily\nEver After'), 'label1': fineprint(), 'label2': label('Instant\nBaldness', 2), 'label3': label('Extra\nWarts', 3), 'label4': label('Less\nLumpy', 4),
        'poster': poster(),
        'diary': cover('#6a4a8a', '#e8c0e0', 0, 'Diary'), 'cover1': cover('#8a2a30', motif=1, title='Tales'), 'cover2': cover('#2a4a7a', motif=2, title='Fables'), 'cover3': cover('#2e5a3a', motif=3, title='Legends'),
        'page0': page(1), 'page1': page(2, 1), 'page2': page(3, 2), 'paper': paper(1),
        'mag0': magazine(1, '#d06090', 'WANDS'), 'mag1': magazine(2, '#5080c0', 'ROYAL'), 'mag2': magazine(3, '#60a070', 'CHARM'),
        'carving': carving(), 'claws': claws(),
        'leaded': leaded(), 'leadedlit': leaded(True), 'lattice': lattice(), 'stained': stained(), 'rose': rose_window(),
        'employee': employee(), 'hazard': hazard(), 'gauge': gauge(), 'stencil': stencil(), 'chart': chart(), 'map': map_(),
        'frieze': frieze(), 'ornament': ornament(), 'inlay': inlay(), 'sigil': sigil(), 'endgrain': endgrain(), 'web': web(), 'win': facade_win(), 'quilt': quilt(),
    }
    ims = {k: v.im.resize((v.w // SS, v.h // SS), Image.LANCZOS) for k, v in items.items()}
    from paintings import classics
    for k, c in classics().items():
        assert ims[k].size == (c.shape[1], c.shape[0]), k
        ims[k] = img(c).convert('RGBA')
    # skyline packing
    A = Image.new('RGBA', (N, N), (0, 0, 0, 0)); table = {}; pad = 4; sky = np.zeros(N, int)
    for k in sorted(ims, key=lambda k: (-ims[k].height * ims[k].width,)):
        im = ims[k]; W, H = im.width + pad * 2, im.height + pad * 2
        best = None
        for x in range(0, N - W + 1, 8):
            y = sky[x:x + W].max()
            if best is None or y < best[1]: best = (x, y)
        x, y = best; assert y + H <= N, 'atlas full at ' + k
        sky[x:x + W] = y + H
        a = np.asarray(im); ext = np.pad(a, ((pad, pad), (pad, pad), (0, 0)), mode='edge')
        A.paste(Image.fromarray(ext), (x, int(y)))
        u0, v0 = x + pad, int(y) + pad
        table[k] = [round((u0 + .5) / N, 5), round(1 - (v0 + im.height - .5) / N, 5), round((u0 + im.width - .5) / N, 5), round(1 - (v0 + .5) / N, 5)]
    print('atlas fill', sum(i.width * i.height for i in ims.values()) / N / N)
    a = np.asarray(A).copy(); m = a[..., 3] < 128
    idx = ndimage.distance_transform_edt(m, return_distances=False, return_indices=True)
    a[..., :3] = a[..., :3][idx[0], idx[1]]
    print('deco', save(Image.fromarray(a), 'tex/deco', 85) // 1024, 'KB')
    json.dump(table, open(os.path.join(HERE, 'deco.json'), 'w'))
    if os.path.isdir('/tmp/tex'):
        bg = Image.new('RGBA', (N, N), (90, 110, 130, 255)); bg.alpha_composite(A); bg.convert('RGB').resize((1400, 1400)).save('/tmp/tex/deco.jpg', quality=85)


if __name__ == '__main__': build()
