"""Original pictures drawn for posters, prints, signs and labels. Nothing here is copied from a real poster or brand."""
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageChops, ImageOps
from scipy import ndimage
from paintkit import C, rgb, text, font, arr, im8, noise, lum, ss, mix


class Pic:
    """A canvas addressed in a 1000-unit-wide space."""
    def __init__(s, aspect=1., bg='#ffffff', W=800, seed=1):
        s.W, s.H = W, int(W / aspect); s.k = W / 1000; s.h = 1000 / aspect; s.aspect = aspect
        s.im = Image.new('RGB', (s.W, s.H), bg); s.d = ImageDraw.Draw(s.im, 'RGBA'); s.r = random.Random(seed)
    def p(s, *a): return [v * s.k for v in a]
    def rect(s, x0, y0, x1, y1, c=None, o=None, w=0, r=0):
        b = s.p(min(x0, x1), min(y0, y1), max(x0, x1), max(y0, y1))
        if r: s.d.rounded_rectangle(b, r * s.k, fill=c, outline=o, width=int(w * s.k))
        else: s.d.rectangle(b, fill=c, outline=o, width=int(w * s.k))
    def ell(s, x, y, rx, ry=None, c=None, o=None, w=0):
        ry = rx if ry is None else ry; s.d.ellipse(s.p(x - rx, y - ry, x + rx, y + ry), fill=c, outline=o, width=int(w * s.k))
    def poly(s, pts, c=None, o=None, w=1): s.d.polygon([(x * s.k, y * s.k) for x, y in pts], fill=c, outline=o, width=max(1, int(w * s.k)))
    def line(s, pts, c, w=4, joint='curve'): s.d.line([(x * s.k, y * s.k) for x, y in pts], fill=c, width=max(1, int(w * s.k)), joint=joint)
    def limb(s, pts, c, w):
        s.line(pts, c, w)
        for x, y in pts: s.ell(x, y, w / 2, c=c)
    def arc(s, x, y, rx, ry, a0, a1, c, w=4): s.d.arc(s.p(x - rx, y - ry, x + rx, y + ry), a0, a1, fill=c, width=max(1, int(w * s.k)))
    def pie(s, x, y, rx, ry, a0, a1, c): s.d.pieslice(s.p(x - rx, y - ry, x + rx, y + ry), a0, a1, fill=c)
    def t(s, x, y, txt, f='anton', sz=100, c='white', w=None, a='mm', **kw):
        if 'stroke_width' in kw: kw['stroke_width'] = max(1, int(kw['stroke_width'] * s.k))
        return text(s.d, (x * s.k, y * s.k), txt, f, sz * s.k, c, w * s.k if w else None, a, **kw)
    def grad(s, y0, y1, c0, c1, x0=0, x1=1000):
        a, b = C(c0), C(c1); n = max(1, int((y1 - y0) * s.k))
        for i in range(n):
            u = i / n; s.d.line([(x0 * s.k, y0 * s.k + i), (x1 * s.k, y0 * s.k + i)], fill=tuple(int(v * 255) for v in a + (b - a) * u))
    def star(s, x, y, r, c, n=5, inner=.45, rot=-1.5708):
        s.poly([(x + math.cos(rot + i * math.pi / n) * r * (1 if i % 2 == 0 else inner), y + math.sin(rot + i * math.pi / n) * r * (1 if i % 2 == 0 else inner)) for i in range(2 * n)], c)
    def rays(s, x, y, n, c, R=2500, rot=0):
        for i in range(n):
            a = rot + i * 2 * math.pi / n; b = a + math.pi / n
            s.poly([(x, y), (x + math.cos(a) * R, y + math.sin(a) * R), (x + math.cos(b) * R, y + math.sin(b) * R)], c)
    def ridge(s, y, amp, c, seed=0, rough=1., bottom=None, peaks=()):
        r = np.random.default_rng(seed); xs = np.linspace(-20, 1020, 120); ys = np.zeros(120)
        for o in range(6):
            f = 2 ** o * 1.5; ys += np.sin(xs / 1000 * f * 3.14 + r.uniform(0, 6)) * amp / (1.8 ** o) * (rough if o > 2 else 1)
        for px, ph, pw in peaks: ys -= ph * np.maximum(0, 1 - np.abs(xs - px) / pw) ** 1.3
        pts = list(zip(xs, y + ys)); b = bottom or s.h + 10
        s.poly(pts + [(1020, b), (-20, b)], c); return pts
    def lines(s, x0, y, x1, n, c, gap=22, w=8):
        for i in range(n): s.rect(x0, y + i * gap, x1 - s.r.uniform(0, (x1 - x0) * .3), y + i * gap + w, c)
    def border(s, m, c, w=10): s.rect(m, m, 1000 - m, s.h - m, o=c, w=w)
    def frame(s, m, c):
        s.rect(0, 0, 1000, m, c); s.rect(0, s.h - m, 1000, s.h, c); s.rect(0, 0, m, s.h, c); s.rect(1000 - m, 0, 1000, s.h, c)
    def layer(s):
        o = Pic(s.aspect, (0, 0, 0), s.W); o.im = Image.new('RGBA', (s.W, s.H)); o.d = ImageDraw.Draw(o.im); o.r = s.r; return o
    def over(s, o, blur=0, rot=0, at=(0, 0)):
        im = o.im if isinstance(o, Pic) else o
        if blur: im = im.filter(ImageFilter.GaussianBlur(blur * s.k))
        if rot: im = im.rotate(rot, Image.BICUBIC)
        s.im.paste(im, (int(at[0] * s.k), int(at[1] * s.k)), im)
    def arr(s): return arr(s.im)
    def put(s, a): s.im = im8(a); s.d = ImageDraw.Draw(s.im, 'RGBA')
    def nz(s, f, seed, o=4): return arr(im8(noise(512, f, seed, o)), (s.W, s.H))


def figure(p, x, y, h, c, pose='stand', flip=1, hair=None):
    """A silhouette standing with feet at (x, y), h tall."""
    P = {
        'stand': dict(hd=(0, -.92), sh=(0, -.8), hp=(0, -.5), la=[(-.13, -.78), (-.16, -.62), (-.15, -.47)], ra=[(.13, -.78), (.16, -.62), (.15, -.47)], ll=[(-.06, -.5), (-.08, -.26), (-.09, 0)], rl=[(.06, -.5), (.08, -.26), (.09, 0)]),
        'sing': dict(hd=(.06, -.9), sh=(.02, -.79), hp=(-.03, -.5), la=[(-.1, -.78), (-.2, -.66), (-.08, -.6)], ra=[(.13, -.78), (.24, -.7), (.13, -.86)], ll=[(-.08, -.5), (-.16, -.27), (-.22, 0)], rl=[(.03, -.5), (.14, -.28), (.12, 0)]),
        'kick': dict(hd=(-.04, -.9), sh=(-.02, -.78), hp=(0, -.5), la=[(-.13, -.76), (-.27, -.72), (-.36, -.8)], ra=[(.1, -.77), (.2, -.66), (.3, -.62)], ll=[(-.04, -.5), (-.08, -.26), (-.1, 0)], rl=[(.05, -.5), (.24, -.42), (.42, -.36)]),
        'cheer': dict(hd=(0, -.92), sh=(0, -.8), hp=(0, -.5), la=[(-.12, -.79), (-.22, -.92), (-.26, -1.08)], ra=[(.12, -.79), (.22, -.92), (.26, -1.08)], ll=[(-.06, -.5), (-.1, -.26), (-.13, 0)], rl=[(.06, -.5), (.1, -.26), (.13, 0)]),
        'box': dict(hd=(.03, -.9), sh=(0, -.78), hp=(-.02, -.5), la=[(-.1, -.76), (-.02, -.62), (.14, -.8)], ra=[(.1, -.77), (.2, -.66), (.22, -.84)], ll=[(-.07, -.5), (-.14, -.26), (-.2, 0)], rl=[(.04, -.5), (.14, -.27), (.16, 0)]),
        'walk': dict(hd=(.02, -.92), sh=(.01, -.8), hp=(0, -.5), la=[(-.1, -.78), (-.16, -.63), (-.2, -.5)], ra=[(.11, -.78), (.17, -.64), (.24, -.54)], ll=[(-.05, -.5), (-.12, -.26), (-.2, 0)], rl=[(.05, -.5), (.12, -.26), (.18, 0)]),
        'dance': dict(hd=(.03, -.91), sh=(.02, -.79), hp=(-.02, -.5), la=[(-.1, -.78), (-.24, -.86), (-.3, -1.02)], ra=[(.13, -.78), (.26, -.7), (.34, -.8)], ll=[(-.07, -.5), (-.16, -.28), (-.14, 0)], rl=[(.04, -.5), (.16, -.32), (.26, -.12)]),
    }[pose]
    T = lambda q: (x + q[0] * h * flip, y + q[1] * h)
    for k in ('ll', 'rl'): p.limb([T(q) for q in P[k]], c, h * .085); f = T(P[k][-1]); p.ell(f[0] + h * .02 * flip, f[1], h * .06, h * .025, c)
    sh, hp = T(P['sh']), T(P['hp'])
    p.poly([(sh[0] - h * .13, sh[1] - h * .02), (sh[0] + h * .13, sh[1] - h * .02), (hp[0] + h * .1, hp[1] + h * .03), (hp[0] - h * .1, hp[1] + h * .03)], c)
    p.limb([(sh[0] - h * .1, sh[1]), (sh[0] + h * .1, sh[1])], c, h * .07)
    for k in ('la', 'ra'): p.limb([T(q) for q in P[k]], c, h * .062)
    hd = T(P['hd']); p.limb([sh, hd], c, h * .06); p.ell(hd[0], hd[1], h * .062, h * .078, c)
    if hair == 'long': p.poly([(hd[0] - h * .07, hd[1] - h * .05), (hd[0] + h * .07, hd[1] - h * .05), (hd[0] + h * .09, hd[1] + h * .13), (hd[0] - h * .09, hd[1] + h * .13)], c)
    if hair == 'spike':
        for i in range(7): a = -2.8 + i * .42; p.poly([(hd[0] + math.cos(a - .2) * h * .06, hd[1] + math.sin(a - .2) * h * .07), (hd[0] + math.cos(a) * h * .13, hd[1] + math.sin(a) * h * .14), (hd[0] + math.cos(a + .2) * h * .06, hd[1] + math.sin(a + .2) * h * .07)], c)
    return {k: ([T(q) for q in v] if isinstance(v, list) else T(v)) for k, v in P.items()}


def bust(p, x, y, s, skin, cloth, hair, style='short', shade=None):
    """A flat, graphic head and shoulders centred on the face."""
    shade = shade or rgb(skin, .78)
    p.poly([(x - s * 1.5, y + s * 2.6), (x - s * 1.35, y + s * 1.5), (x - s * .5, y + s * 1.1), (x + s * .5, y + s * 1.1), (x + s * 1.35, y + s * 1.5), (x + s * 1.5, y + s * 2.6)], cloth)
    p.rect(x - s * .28, y + s * .5, x + s * .28, y + s * 1.25, shade)
    if style == 'long': p.rect(x - s * .78, y - s * .6, x + s * .78, y + s * 1.2, hair, r=s * .4)
    p.ell(x, y, s * .62, s * .8, shade); p.ell(x - s * .08, y - s * .02, s * .54, s * .76, skin)
    if style == 'short': p.d.chord(p.p(x - s * .68, y - s * .92, x + s * .68, y + s * .5), 180, 360, fill=hair); p.poly([(x - s * .66, y - s * .25), (x + s * .3, y - s * .6), (x + s * .66, y - s * .2), (x + s * .6, y - s * .5), (x - s * .6, y - s * .5)], hair)
    if style == 'long': p.d.chord(p.p(x - s * .75, y - s * .95, x + s * .75, y + s * .4), 180, 360, fill=hair)
    if style == 'quiff': p.poly([(x - s * .64, y - s * .2), (x - s * .6, y - s * .8), (x - s * .1, y - s * 1.15), (x + s * .6, y - s * 1.0), (x + s * .66, y - s * .2), (x + s * .4, y - s * .55), (x - s * .4, y - s * .5)], hair)
    if style == 'crop': p.d.chord(p.p(x - s * .63, y - s * .83, x + s * .63, y + s * .3), 185, 355, fill=hair)
    for sg in (-1, 1):
        p.ell(x + sg * s * .24, y - s * .02, s * .1, s * .045, '#2a2020'); p.line([(x + sg * s * .1, y - s * .16), (x + sg * s * .38, y - s * .18)], hair if style != 'bald' else '#3a2a20', s * .06)
    p.line([(x, y), (x - s * .07, y + s * .25), (x + s * .05, y + s * .28)], rgb(skin, .6), s * .05)
    p.line([(x - s * .18, y + s * .45), (x + s * .18, y + s * .45)], '#7a3a34', s * .06)


def halftone(a, cell=8, ink='#111111', paper='#f0ece0'):
    L = lum(a) if a.ndim == 3 else a; H, W = L.shape; y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    u, v = (x + y) * .7071 / cell, (x - y) * .7071 / cell
    d = np.hypot(u % 1 - .5, v % 1 - .5); r = np.sqrt(np.clip(1 - L, 0, 1)) * .62
    return mix(np.ones((H, W, 3), np.float32) * C(paper), ink, ss(r + .08, r - .08, d))


def painterly(p, amt=1., seed=3):
    """Loosens flat shapes into something nearer a cheap printed oil."""
    a = p.arr(); H, W, _ = a.shape; r = np.random.default_rng(seed)
    n1 = p.nz(30, seed, 3); n2 = p.nz(30, seed + 1, 3)
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    a = np.dstack([ndimage.map_coordinates(a[..., i], [y + (n1 - .5) * 14 * amt, x + (n2 - .5) * 14 * amt], order=1, mode='nearest') for i in range(3)])
    st = ndimage.uniform_filter(r.random((H, W)).astype(np.float32), (3, 11)); st = (st - st.mean()) / st.std()
    a = a * (1 + st[..., None] * .05 * amt + (p.nz(8, seed + 2)[..., None] - .5) * .15 * amt)
    p.put(ndimage.gaussian_filter(a, (.8, .8, 0)))


def age(a, seed=0, amt=1., folds=True):
    """Yellowing, creases and rubbed edges of paper."""
    H, W, _ = a.shape; n = arr(im8(noise(256, 5, seed, 5)), (W, H)); g = np.random.default_rng(seed).random((H, W)).astype(np.float32)
    y, x = np.mgrid[0:H, 0:W].astype(np.float32); e = np.minimum(np.minimum(x, W - 1 - x), np.minimum(y, H - 1 - y)) / min(W, H)
    a = a * (1 - .12 * amt * n[..., None]) * (1 + (g[..., None] - .5) * .06)
    a = mix(a, a * np.array([1.0, .93, .78], np.float32), (.35 + .4 * (1 - ss(0, .08, e))) * amt)
    if folds:
        for f in (np.abs(x - W / 2), np.abs(y - H / 2)):
            a = a * (1 - .18 * amt * np.exp(-(f / 1.5) ** 2))[..., None] + (.06 * amt * np.exp(-((f - 3) / 2) ** 2))[..., None]
    return np.clip(a, 0, 1)


def clouds(p, y0, y1, n=6, c=(255, 255, 255, 150)):
    L = p.layer()
    for _ in range(n):
        x, y, w = p.r.uniform(0, 1000), p.r.uniform(y0, y1), p.r.uniform(80, 200)
        for _ in range(6): L.ell(x + p.r.uniform(-w, w), y + p.r.uniform(-15, 15), w * .5, w * .18, c)
    p.over(L, 14)


def tree(p, x, y, h, c='#2e4a2a', kind='round'):
    p.rect(x - h * .04, y - h * .4, x + h * .04, y, '#3a2a1e')
    if kind == 'pine':
        for i in range(4): w = h * (.28 - i * .05); yy = y - h * (.2 + i * .18); p.poly([(x - w, yy), (x + w, yy), (x, yy - h * .4)], c)
    else:
        for _ in range(9): p.ell(x + p.r.uniform(-.22, .22) * h, y - h * p.r.uniform(.5, .85), h * .2, c=rgb(c, p.r.uniform(.8, 1.2)))


def ball(p, x, y, r):
    p.ell(x, y, r, c='#f4f4f0', o='#111111', w=r * .06)
    pent = lambda cx, cy, rr, rot=0: [(cx + math.cos(rot + i * 1.2566) * rr, cy + math.sin(rot + i * 1.2566) * rr) for i in range(5)]
    p.poly(pent(x, y, r * .36, -1.57), '#111111')
    for i in range(5):
        a = -1.57 + i * 1.2566; p.line([(x + math.cos(a) * r * .36, y + math.sin(a) * r * .36), (x + math.cos(a) * r * .7, y + math.sin(a) * r * .7)], '#111111', r * .05)
        b = a + .628; p.poly(pent(x + math.cos(b) * r * .86, y + math.sin(b) * r * .86, r * .2, b), '#111111')


# ------------------------------------------------------------ the pictures. Each returns a Pic; aspect is w/h.
ART = {}
def art(aspect, kind='poster'):
    def deco(fn): ART[fn.__name__] = (fn, aspect, kind); return fn
    return deco


@art(1.4, 'print')
def glen():
    p = Pic(1.4, seed=1); p.grad(0, 400, '#5a7aa0', '#e8d8b8'); clouds(p, 60, 220, 8)
    p.ridge(300, 40, '#7a84a0', 2, peaks=[(300, 170, 300), (720, 120, 260)])
    p.poly([(300, 130), (250, 190), (285, 180), (300, 200), (320, 178), (350, 192)], '#eef0f4')
    p.ridge(360, 30, '#5a6070', 3, peaks=[(850, 90, 300)]); p.ridge(420, 20, '#5e5a3a', 4)
    p.grad(440, 560, '#c8c0b0', '#4a6080')
    for i in range(30): x, y = p.r.uniform(0, 1000), p.r.uniform(450, 550); p.line([(x, y), (x + p.r.uniform(30, 120), y)], (255, 255, 255, 70), 3)
    p.ridge(580, 25, '#4e5a2a', 5, peaks=[(100, 80, 400)]); p.ridge(650, 20, '#5a3e4a', 6, peaks=[(900, 70, 400)])
    for _ in range(200): p.ell(p.r.uniform(0, 1000), p.r.uniform(600, 720), p.r.uniform(4, 14), 5, p.r.choice(['#7a5a7a', '#6a7a3a', '#8a7a4a', '#3a4a2a']))
    painterly(p); return p


@art(.72)
def railway():
    p = Pic(.72, '#efe4c8', seed=2); p.grad(60, 800, '#3a78b0', '#f0d8a0', 50, 950); clouds(p, 150, 350, 5)
    p.ridge(620, 30, '#6a8aa0', 3, peaks=[(250, 220, 350), (800, 160, 300)]); p.ridge(760, 30, '#4a7a4a', 4); p.ridge(1000, 30, '#3a6a3a', 5)
    # viaduct
    p.rect(0, 700, 1000, 1100, '#a8684a')
    for i in range(6): x = 90 + i * 165; p.rect(x - 60, 800, x + 60, 1200, '#3a6a3a'); p.ell(x, 800, 60, c='#3a6a3a')
    p.rect(0, 690, 1000, 712, '#7a4a34')
    from build_period import loco
    im = loco(0, '#2f6a44', '#e0b050', 460); p.over(im, at=(400, 700 - 205 * 460 / 520 / .8))
    p.rect(50, 575, 410, 680, '#7a2a2a'); p.rect(50, 565, 410, 582, '#d8d0c0'); p.rect(50, 640, 410, 648, '#e0c080')
    for i in range(6): p.rect(70 + i * 56, 595, 110 + i * 56, 632, '#f0e0b0')
    for i in range(5): p.ell(90 + i * 70, 686, 14, c='#222222')
    L = p.layer()
    for i in range(8): L.ell(470 - i * 50, 490 - i * 22, 30 + i * 9, c=(255, 255, 255, 200 - i * 18))
    p.over(L, 6); p.ridge(1080, 20, '#2e5a34', 8)
    p.frame(50, '#efe4c8'); p.rect(0, 1130, 1000, p.h, '#efe4c8')
    p.t(500, 1215, 'THE HIGHLANDS', 'alfa', 120, '#8a2a20', 880); p.t(500, 1310, 'BY RAIL  ·  THROUGH CARRIAGES DAILY', 'bebas', 60, '#2a3a4a', 860)
    return p


@art(1.4, 'print')
def harbour():
    p = Pic(1.4, seed=3); p.grad(0, 330, '#7a9ab8', '#e0dcd0'); clouds(p, 50, 200, 7); p.ridge(300, 20, '#6a7a70', 4, bottom=340)
    for i in range(12):
        x = 20 + i * 62; h = p.r.uniform(50, 90); c = p.r.choice(['#e8e0d0', '#d8b890', '#c88a70', '#a8b8c0', '#e0d0a0'])
        p.rect(x, 340 - h, x + 58, 340, c); p.poly([(x - 4, 340 - h), (x + 62, 340 - h), (x + 29, 310 - h)], '#4a4e58'); p.rect(x + 12, 340 - h + 15, x + 24, 340 - h + 32, '#333a44'); p.rect(x + 34, 340 - h + 15, x + 46, 340 - h + 32, '#333a44')
    p.grad(340, 720, '#5a7a90', '#2a4458'); p.rect(0, 335, 780, 365, '#8a8070')
    for _ in range(120): x, y = p.r.uniform(0, 1000), p.r.uniform(370, 710); p.line([(x, y), (x + p.r.uniform(20, 70), y)], (220, 230, 240, 60), 3)
    for x, y, s, c in ((300, 520, 1.2, '#a83a2a'), (640, 450, .8, '#2a5a9a'), (800, 600, 1.4, '#2a7a5a')):
        p.line([(x, y), (x, y - 230 * s)], '#3a2a1e', 6 * s); p.line([(x, y - 220 * s), (x + 110 * s, y - 10)], '#3a2a1e', 2); p.line([(x, y - 220 * s), (x - 110 * s, y - 10)], '#3a2a1e', 2)
        p.rect(x - 60 * s, y - 70 * s, x - 5 * s, y - 10, '#e8e4d8'); p.rect(x - 50 * s, y - 60 * s, x - 15 * s, y - 40 * s, '#2a3440')
        p.poly([(x - 130 * s, y - 20 * s), (x + 140 * s, y - 30 * s), (x + 100 * s, y + 25 * s), (x - 110 * s, y + 25 * s)], c); p.line([(x - 125 * s, y - 8 * s), (x + 130 * s, y - 16 * s)], '#f0f0e8', 6 * s)
        p.ell(x, y + 50 * s, 110 * s, 14 * s, rgb(c, .8) + (110,))
    painterly(p, .8); return p


@art(.72)
def gig():
    p = Pic(.72, '#f0e040', seed=4)
    L = Pic(.72, '#000000'); L.grad(0, 1400, '#202020', '#909090'); figure(L, 480, 1250, 900, '#f0f0f0', 'sing', hair='spike')
    L.line([(600, 480), (640, 1300)], '#f0f0f0', 14)
    a = halftone(L.arr(), 9, '#151515', '#f0e040'); p.put(a)
    p.rect(0, 0, 1000, 330, '#151515'); p.t(500, 110, 'THE DROWNED', 'anton', 170, '#f0e040', 920); p.t(500, 260, 'RATS', 'anton', 150, '#e8302a', 900)
    o = p.layer(); o.rect(80, 900, 920, 1040, '#e8302a'); o.t(500, 968, 'LIVE AT THE MISSION', 'archivo', 80, 'white', 800); p.over(o, rot=6)
    p.rect(0, 1180, 1000, 1400, '#151515'); p.t(500, 1240, 'FRI 14 OCT  ·  DOORS 8PM  ·  £3', 'bebas', 90, 'white', 900); p.t(500, 1330, 'PLUS SUPPORT: SICK PARROT & THE MIDGES', 'elite', 44, '#f0e040', 900)
    return p


@art(.72)
def rocker():
    p = Pic(.72, '#0c0c0c', seed=5)
    L = p.layer(); L.ell(520, 620, 380, 480, (120, 120, 130, 255)); p.over(L, 120)
    f = figure(p, 500, 1330, 1050, '#d8d8d8', 'sing', hair='long')
    # shading down one side, a dark jacket and a microphone lead
    o = p.layer(); figure(o, 470, 1340, 1050, (40, 40, 44, 255), 'sing', hair='long')
    m = p.layer(); figure(m, 500, 1330, 1050, (255, 255, 255, 255), 'sing', hair='long')
    o.im.putalpha(ImageChops.multiply(o.im.getchannel('A'), m.im.getchannel('A'))); p.over(o, 8)
    hd = f['ra'][-1]; p.limb([hd, (hd[0] - 40, hd[1] - 50)], '#111111', 26)
    p.line([hd, (hd[0] + 80, hd[1] + 300), (hd[0] + 20, hd[1] + 600), (hd[0] + 200, 1400)], '#111111', 8)
    a = p.arr(); a = np.clip((a - .35) * 1.8 + .4, 0, 1) * (a > .05); g = np.random.default_rng(1).normal(0, .06, a.shape[:2])[..., None]; p.put(a + g * (a > .08))
    p.t(500, 110, 'RAW VOLTAGE', 'anton', 150, '#e8e8e8', 900); p.t(500, 215, 'WORLD TOUR 1988', 'bebas', 70, '#d02020', 700)
    return p


@art(.72)
def spy():
    p = Pic(.72, '#101820', seed=6)
    for i in range(12): p.ell(500, 640, 620 - i * 50, c=rgb('#c8a040', .25 + i * .06) if i % 2 else '#101820')
    p.ell(500, 640, 300, c='#e8e0c8')
    f = figure(p, 500, 900, 500, '#101010', 'walk'); p.poly([(490, 510), (510, 510), (505, 580), (495, 580)], '#f0f0f0'); p.poly([(485, 505), (515, 505), (500, 515)], '#101010')
    p.rect(0, 0, 1000, 250, '#101820'); p.t(500, 90, 'AGENT STERLING', 'bebas', 80, '#c8a040'); p.t(500, 180, 'DIAMONDS AT DUSK', 'alfa', 100, '#f0e8d0', 920)
    p.rect(0, 1040, 1000, 1400, '#101820'); p.t(500, 1110, 'ONE MAN. ONE CITY. NO WAY OUT.', 'bebas', 70, '#e04030', 900)
    p.lines(150, 1180, 850, 5, '#8a8a80', 30, 12)
    return p


@art(.72)
def rave():
    p = Pic(.72, '#1a0a3a', seed=7); p.rays(500, 620, 18, '#ff2a8a')
    for i in range(8): p.ell(500, 620, 420 - i * 50, c=['#20e0d0', '#1a0a3a', '#c0ff20', '#ff7a00'][i % 4])
    p.ell(500, 620, 190, c='#ffe020', o='#111111', w=12); p.ell(435, 570, 24, 44, '#111111'); p.ell(565, 570, 24, 44, '#111111'); p.arc(500, 620, 120, 110, 20, 160, '#111111', 18)
    p.rect(0, 60, 1000, 250, '#111111'); p.t(500, 155, 'ORBIT', 'bungee', 150, '#c0ff20', 920)
    p.rect(60, 1060, 940, 1330, '#111111', r=30); p.t(500, 1130, 'ALL NIGHT LONG', 'bungee', 80, '#20e0d0', 820); p.t(500, 1220, 'SAT 10PM - 6AM  ·  3 ARENAS', 'bebas', 70, 'white', 800); p.t(500, 1290, 'HOUSE · TECHNO · JUNGLE · GARAGE', 'bebas', 54, '#ff2a8a', 800)
    return p


@art(.8, 'print')
def abstract():
    p = Pic(.8, '#ece6da', seed=8)
    p.rect(100, 100, 900, 1050, '#f6f2ea'); p.ell(420, 480, 260, c='#e0603a'); p.rect(450, 520, 820, 960, '#2a4a8a'); p.poly([(160, 960), (420, 600), (560, 960)], '#e8b030')
    p.ell(700, 330, 110, c='#3a9a8a'); p.line([(150, 300), (850, 760)], '#1a1a1a', 14)
    for i in range(6): p.line([(180 + i * 30, 180), (180 + i * 30, 280)], '#1a1a1a', 8)
    p.t(500, 1140, 'FORM & COLOUR', 'bebas', 70, '#2a2a2a'); p.t(500, 1200, 'CITY ART CENTRE', 'bebas', 40, '#6a6a6a')
    return p


@art(.72)
def football():
    p = Pic(.72, '#1e6a3a', seed=9)
    for i in range(8): p.rect(0, 300 + i * 140, 1000, 370 + i * 140, '#237a42')
    p.ell(500, 800, 300, o='#f0f0f0', w=10); p.line([(0, 800), (1000, 800)], '#f0f0f0', 10)
    figure(p, 420, 1180, 800, '#f4f4f0', 'kick'); ball(p, 830, 760, 90)
    for i in range(4): p.line([(700 - i * 10, 700 + i * 40), (640 - i * 30, 720 + i * 45)], (255, 255, 255, 120), 8)
    p.rect(0, 0, 1000, 300, '#123a8a'); p.t(500, 120, '100 GREAT', 'anton', 170, 'white', 900); p.t(500, 245, 'GOALS', 'anton', 110, '#ffd020')
    p.rect(0, 1240, 1000, 1400, '#123a8a'); p.t(500, 1315, 'THE LEGENDS COLLECTION', 'bebas', 90, 'white', 880)
    return p


@art(1.4, 'print')
def cottage():
    p = Pic(1.4, seed=10); p.grad(0, 400, '#8ab0d8', '#f0e8d8'); clouds(p, 60, 200, 6); p.ridge(330, 30, '#8aa080', 3); p.ridge(420, 20, '#6a9a4a', 4)
    tree(p, 150, 480, 330, '#3e6a30'); tree(p, 860, 470, 300, '#4a7a34')
    p.rect(300, 280, 700, 480, '#f0e6cc'); p.poly([(270, 290), (730, 290), (640, 170), (360, 170)], '#a8844a'); p.rect(600, 130, 640, 220, '#a85a40')
    p.rect(470, 370, 530, 480, '#3a6a8a')
    for x in (350, 580): p.rect(x, 340, x + 70, 410, '#f8f8f0'); p.rect(x + 8, 348, x + 62, 402, '#4a5a6a'); p.line([(x + 35, 340), (x + 35, 410)], '#f8f8f0', 5); p.line([(x, 375), (x + 70, 375)], '#f8f8f0', 5)
    p.poly([(470, 480), (530, 480), (700, 720), (380, 720)], '#d8c8a0')
    for _ in range(500):
        x, y = p.r.uniform(0, 1000), p.r.uniform(440, 720)
        if 470 - (y - 480) * .4 < x < 530 + (y - 480) * .7: continue
        p.ell(x, y, p.r.uniform(5, 12) * (y / 500), c=p.r.choice(['#d84a5a', '#e88aa0', '#f0d050', '#f8f8f8', '#9a6ac0', '#4a7a3a', '#5a8a3a']))
    painterly(p); return p


@art(.72)
def castle():
    p = Pic(.72, '#f2e8d0', seed=11); p.grad(0, 900, '#e86a3a', '#f8d890'); p.ell(680, 420, 150, c='#fff0c0')
    p.ridge(800, 20, '#b0607a', 3, peaks=[(900, 200, 250)])
    ink = '#2a2440'
    p.poly([(80, 1100), (160, 760), (260, 640), (760, 620), (860, 760), (960, 1100)], '#4a3a50')
    for x, w, h in ((260, 120, 120), (360, 90, 200), (440, 180, 150), (600, 80, 230), (670, 110, 110)):
        p.rect(x, 650 - h, x + w, 660, ink)
        for i in range(int(w / 24)): p.rect(x + i * 24, 636 - h, x + i * 24 + 13, 652 - h, ink)
        for j in range(int(h / 50)): p.rect(x + w / 2 - 6, 680 - h + j * 50, x + w / 2 + 6, 704 - h + j * 50, '#f8c860')
    p.line([(640, 420), (640, 340)], ink, 6); p.rect(640, 340, 700, 378, '#2a5ab0'); p.line([(640, 340), (700, 378)], 'white', 5); p.line([(700, 340), (640, 378)], 'white', 5)
    for i in range(14): x = i * 75; h = p.r.uniform(80, 200); p.rect(x, 1100 - h, x + 70, 1200, ink); p.poly([(x, 1100 - h), (x + 70, 1100 - h), (x + 35, 1050 - h)], ink)
    p.poly([(120, 1100), (150, 700), (180, 1100)], ink)
    p.rect(0, 1120, 1000, 1400, ink); p.frame(36, '#f2e8d0')
    p.t(500, 1220, 'EDINBURGH', 'alfa', 140, '#f2e8d0', 860); p.t(500, 1320, 'FESTIVAL CITY OF THE NORTH', 'bebas', 60, '#f8c860', 800)
    return p


@art(1.4)
def london():
    p = Pic(1.4, seed=12); p.grad(0, 480, '#2a4a8a', '#f0a878'); p.grad(470, 720, '#c88a80', '#2a3a6a')
    ink = '#1e2440'
    p.rect(80, 360, 560, 480, ink)
    for i in range(16): p.poly([(85 + i * 30, 362), (100 + i * 30, 362), (92 + i * 30, 320)], ink)
    p.rect(560, 170, 630, 480, ink); p.poly([(555, 175), (635, 175), (595, 60)], ink); p.ell(595, 230, 26, c='#fff0c0'); p.line([(595, 230), (595, 212)], ink, 4); p.line([(595, 230), (608, 236)], ink, 4)
    p.rect(90, 250, 170, 480, ink)
    for i in range(5): p.arc(700 + i * 90, 480, 45, 30, 180, 360, ink, 10)
    p.rect(650, 440, 1000, 452, ink)
    for _ in range(60): x, y = p.r.uniform(90, 620), p.r.uniform(380, 460); p.rect(x, y, x + 6, y + 12, '#f8c860')
    for _ in range(40): x, y = p.r.uniform(0, 1000), p.r.uniform(490, 600); p.line([(x, y), (x + 50, y)], (255, 220, 160, 90), 3)
    p.rect(0, 600, 1000, 720, '#c8202a'); p.t(500, 655, 'LONDON', 'alfa', 110, 'white'); p.t(180, 660, 'VISIT', 'bebas', 60, 'white'); p.t(830, 660, 'THIS YEAR', 'bebas', 60, 'white')
    return p


@art(.72)
def action():
    p = Pic(.72, '#200808', seed=13); p.grad(0, 1100, '#1a0a10', '#e85a1a')
    L = p.layer()
    for _ in range(40): a, d = p.r.uniform(0, 6.28), p.r.uniform(0, 260); L.ell(500 + math.cos(a) * d, 620 + math.sin(a) * d * .8, p.r.uniform(60, 150), c=p.r.choice([(255, 200, 60, 200), (255, 120, 30, 200), (255, 240, 180, 160)]))
    p.over(L, 20)
    for i in range(10): h = p.r.uniform(100, 350); p.rect(i * 100, 1100 - h, i * 100 + 90, 1100, '#1a0c10')
    figure(p, 500, 1120, 640, '#0e0808', 'stand')
    p.t(500, 110, 'NO WAY BACK', 'anton', 190, '#f0f0f0', 900); p.t(500, 230, 'THIS SUMMER THE CITY BURNS', 'bebas', 64, '#ffb040', 860)
    p.rect(0, 1110, 1000, 1400, '#0e0808'); p.t(500, 1180, 'STEEL JUSTICE II', 'alfa', 100, '#e8c060', 900); p.lines(120, 1260, 880, 4, '#777070', 26, 10)
    return p


@art(1.4, 'sign')
def brewery():
    p = Pic(1.4, '#1e3a2a', seed=14); p.border(25, '#d8b050', 14); p.border(55, '#d8b050', 4)
    p.ell(500, 360, 250, c='#8a1a1a', o='#d8b050', w=12); p.ell(500, 360, 215, o='#d8b050', w=4)
    p.t(500, 250, 'EST. 1849', 'dmserif', 50, '#f0d890'); p.t(500, 360, '80/-', 'alfa', 170, '#f0d890', 380); p.t(500, 480, 'HEAVY ALE', 'bebas', 70, '#f0d890')
    for x in (150, 850):
        p.t(x, 300, 'FINEST', 'bebas', 60, '#d8b050', 150); p.t(x, 370, 'SCOTCH', 'bebas', 60, '#d8b050', 150); p.t(x, 440, 'ALES', 'bebas', 60, '#d8b050', 150)
        p.star(x, 220, 30, '#d8b050'); p.star(x, 510, 30, '#d8b050')
    return p


@art(1.4, 'print')
def stag():
    p = Pic(1.4, seed=15); p.grad(0, 500, '#6a7480', '#c8b8a0'); clouds(p, 50, 250, 9, (90, 90, 100, 150)); p.ridge(380, 50, '#5a5a68', 7, peaks=[(700, 200, 400)]); p.ridge(520, 20, '#6a5a3a', 8)
    c = '#5a3420'; x, y = 430, 560
    p.ell(x, y - 150, 120, 55, c)
    for dx in (-90, -60, 60, 90): p.limb([(x + dx, y - 130), (x + dx * 1.1, y - 60), (x + dx * 1.15, y)], c, 20)
    p.limb([(x + 90, y - 170), (x + 140, y - 260)], c, 50); p.ell(x + 165, y - 270, 40, 24, c)
    for sg in (-1, 1):
        b = (x + 150 + sg * 10, y - 290); pts = [b, (b[0] + sg * 50, b[1] - 50), (b[0] + sg * 70, b[1] - 120)]; p.line(pts, '#d8c8a8', 8)
        for q in pts[1:]: p.line([q, (q[0] + sg * 35, q[1] - 20)], '#d8c8a8', 6); p.line([q, (q[0] - sg * 5, q[1] - 40)], '#d8c8a8', 6)
    p.ridge(600, 20, '#4a3a2a', 9); painterly(p); return p


@art(.8, 'print')
def flowers():
    p = Pic(.8, '#e8dcc0', seed=16); p.rect(0, 900, 1000, 1250, '#8a6a4a'); p.grad(0, 900, '#c8b898', '#e0d0b0')
    for _ in range(26):
        x, y = 500 + p.r.gauss(0, 150), 480 + p.r.gauss(0, 110); p.line([(500, 760), (x, y)], '#4a6a3a', 8)
    pts = [(500 + p.r.gauss(0, 160), 470 + p.r.gauss(0, 120)) for _ in range(30)]
    for x, y in pts: p.ell(x + 30, y + 40, 50, 22, '#4a7a3a')
    for x, y in pts:
        c = p.r.choice(['#c83a4a', '#e87a8a', '#f0c040', '#f4f0e8', '#e86a3a']); r = p.r.uniform(40, 70)
        for i in range(7): a = i * .9; p.ell(x + math.cos(a) * r * .5, y + math.sin(a) * r * .5, r * .5, c=rgb(c, p.r.uniform(.85, 1.1)))
        p.ell(x, y, r * .3, c=rgb(c, .6))
    p.poly([(400, 700), (600, 700), (640, 820), (580, 980), (420, 980), (360, 820)], '#3a5a9a'); p.ell(500, 700, 100, 20, '#2a4a8a'); p.line([(380, 820), (620, 820)], '#e8e8f0', 12)
    painterly(p); return p


# ---- second sheet
@art(.72)
def boxing():
    p = Pic(.72, '#f0e8d8', seed=17); p.rect(0, 0, 1000, 260, '#c81e1e'); p.t(500, 130, 'FIGHT NIGHT', 'anton', 200, 'white', 920)
    p.t(500, 330, 'CHAMPIONSHIP BOXING', 'bebas', 100, '#111111', 900)
    for i in range(3): p.line([(0, 700 + i * 90), (1000, 700 + i * 90)], '#c81e1e', 10)
    figure(p, 300, 1050, 600, '#111111', 'box'); figure(p, 700, 1050, 600, '#1e3a8a', 'box', -1)
    p.t(500, 560, 'V', 'alfa', 120, '#c81e1e')
    p.t(260, 1110, '"HAMMER" KERR', 'anton', 70, '#111111', 440); p.t(740, 1110, 'DANNY FLYNN', 'anton', 70, '#1e3a8a', 440)
    p.rect(0, 1180, 1000, 1400, '#111111'); p.t(500, 1250, 'SATURDAY 22ND · 7.30PM', 'bebas', 100, '#ffd020', 900); p.t(500, 1340, 'RINGSIDE £15  ·  HALL £6', 'bebas', 60, 'white')
    return p


@art(1.4, 'print')
def citymap():
    p = Pic(1.4, '#ece4cc', seed=18)
    for _ in range(9): x, y = p.r.uniform(0, 1000), p.r.uniform(0, 700); p.ell(x, y, p.r.uniform(40, 90), p.r.uniform(30, 60), '#b8d0a0')
    for _ in range(160):
        x, y, a = p.r.uniform(0, 1000), p.r.uniform(0, 714), p.r.uniform(0, 3.14); L = p.r.uniform(60, 200); p.line([(x, y), (x + math.cos(a) * L, y + math.sin(a) * L)], '#b8b0a0', 3)
    for _ in range(14):
        x, y, a = p.r.uniform(0, 1000), p.r.uniform(0, 714), p.r.uniform(0, 3.14); pts = [(x - math.cos(a) * 900, y - math.sin(a) * 900)]
        for i in range(12): x0, y0 = pts[-1]; a += p.r.uniform(-.15, .15); pts.append((x0 + math.cos(a) * 160, y0 + math.sin(a) * 160))
        p.line(pts, '#e0a040' if _ % 3 else '#d85a40', 8)
    riv = [(x, 380 + 90 * math.sin(x / 130) + 40 * math.sin(x / 60)) for x in range(-20, 1040, 20)]; p.line(riv, '#7aa8d0', 34)
    for i in range(1, 10): p.line([(i * 100, 0), (i * 100, 714)], (0, 0, 0, 40), 2)
    for i in range(1, 7): p.line([(0, i * 100), (1000, i * 100)], (0, 0, 0, 40), 2)
    for _ in range(25): p.ell(p.r.uniform(50, 950), p.r.uniform(50, 660), 9, c=p.r.choice(['#e02020', '#2040e0', '#20a040']), o='white', w=2)
    p.rect(20, 20, 300, 80, 'white', '#333333', 3); p.t(160, 50, 'STREET PLAN', 'bebas', 50, '#333333')
    return p


@art(1.4, 'sign')
def runners():
    """Bookmaker's board."""
    p = Pic(1.4, '#1c2420', seed=19); p.t(500, 60, '3.15  KELSO  ·  2m HANDICAP CHASE', 'bebas', 70, '#f0d040', 940)
    names = ['MISTY BRAE', 'TARTAN LAD', 'SECOND CHANCE', 'HOPEFUL MORTON', 'WEE DRAM', 'NORTHERN STAR', 'LUCKY ESCAPE', 'DOUR BUT FAIR']
    for i, n in enumerate(names):
        y = 140 + i * 70; c = p.r.choice(['#d02020', '#2040c0', '#e0c020', '#20a040', '#f0f0f0', '#e07020', '#9030a0'])
        p.t(60, y, str(i + 1), 'bebas', 56, 'white'); p.rect(110, y - 24, 160, y + 24, c); p.line([(110, y - 24), (160, y + 24)], 'white', 8)
        p.t(190, y, n, 'bebas', 58, 'white', 520, 'lm'); p.t(900, y, p.r.choice(['5/2', '7/1', 'EVS', '12/1', '9/4', '20/1', '100/30']), 'bebas', 58, '#f0d040')
    return p


@art(1.4, 'sign')
def bingo():
    p = Pic(1.4, '#3a1a6a', seed=20); p.rays(500, 360, 16, '#4a2a8a')
    for i, (ch, c) in enumerate(zip('BINGO', ['#e83a3a', '#f0a020', '#30b050', '#3080e0', '#e050a0'])):
        x = 140 + i * 180; p.ell(x, 300, 88, c=c, o='white', w=8); p.ell(x, 300, 58, c='white'); p.t(x, 300, ch, 'alfa', 90, '#222222')
    p.t(500, 500, 'EVERY TUESDAY & FRIDAY', 'righteous', 70, '#ffe060', 900); p.t(500, 610, 'JACKPOT £500', 'bungee', 80, 'white', 800)
    return p


@art(.72)
def health():
    p = Pic(.72, '#f4f4f0', seed=21); p.rect(0, 0, 1000, 300, '#1a5aa8'); p.t(500, 150, 'KNOW THE FACTS', 'archivo', 110, 'white', 900)
    p.ell(500, 640, 250, c='#e8f0f8', o='#1a5aa8', w=16); p.ell(500, 530, 38, c='#1a5aa8'); p.rect(465, 600, 535, 790, '#1a5aa8', r=12)
    p.t(500, 990, 'Free, confidential advice', 'dmserif', 70, '#1a3a6a', 880); p.t(500, 1080, 'Ask at reception today', 'dmserif', 60, '#444444', 800)
    p.lines(150, 1170, 850, 5, '#a0a8b0', 32, 12)
    return p


@art(1.4, 'sign')
def menu():
    p = Pic(1.4, '#22262a', seed=22); p.border(10, '#8a5a30', 24); p.t(500, 90, "Today's Menu", 'pacifico', 80, '#f0f0e8')
    for i, (a, b) in enumerate([('Roll & Sausage', '90p'), ('All Day Breakfast', '£2.50'), ('Beans on Toast', '£1.20'), ('Milkshake', '80p'), ('Pot of Tea', '50p'), ('Chips', '60p')]):
        y = 200 + i * 82; p.t(90, y, a, 'hand', 70, '#f0f0e8', 600, 'lm'); p.t(910, y, b, 'hand', 70, '#f0d870', None, 'rm')
    return p


@art(.72)
def calendar():
    p = Pic(.72, '#f8f8f4', seed=23); sub = glen(); p.over(sub.im.convert('RGBA').resize((p.W, int(p.W / 1.4))))
    p.rect(0, 714, 1000, 800, '#b02a2a'); p.t(500, 757, 'OCTOBER', 'archivo', 60, 'white')
    for i, d in enumerate('MTWTFSS'): p.t(110 + i * 130, 840, d, 'archivo', 36, '#b02a2a' if i > 4 else '#333333')
    for n in range(31):
        i, j = (n + 3) % 7, (n + 3) // 7; x, y = 110 + i * 130, 920 + j * 95; p.rect(x - 62, y - 45, x + 62, y + 45, o='#cccccc', w=2); p.t(x, y, str(n + 1), 'bebas', 54, '#b02a2a' if i > 4 else '#333333')
        if n in (4, 17): p.ell(x, y, 40, o='#2040c0', w=5)
    return p


@art(1., 'sign')
def darts():
    p = Pic(1., '#1a1a1a', seed=24); p.ell(500, 500, 480, c='#111111')
    order = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]
    for i, n in enumerate(order):
        a0 = -99 + i * 18; a1 = a0 + 18; k = i % 2
        p.pie(500, 500, 370, 370, a0, a1, '#1e8a4a' if k else '#c8202a'); p.pie(500, 500, 345, 345, a0, a1, '#e8d8b0' if k else '#1a1a1a')
        p.pie(500, 500, 235, 235, a0, a1, '#1e8a4a' if k else '#c8202a'); p.pie(500, 500, 210, 210, a0, a1, '#e8d8b0' if k else '#1a1a1a')
        a = math.radians(a0 + 9); p.t(500 + math.cos(a) * 425, 500 + math.sin(a) * 425, str(n), 'archivo', 50, 'white')
    p.ell(500, 500, 40, c='#1e8a4a'); p.ell(500, 500, 17, c='#c8202a')
    return p


@art(1.4, 'print')
def sunset():
    p = Pic(1.4, seed=25); p.grad(0, 420, '#3a2a6a', '#ff9a40'); p.ell(500, 400, 110, c='#ffe080'); p.grad(420, 720, '#e07a40', '#2a2a5a')
    for _ in range(70): y = p.r.uniform(425, 700); x = 500 + p.r.gauss(0, 60 + (y - 420)); p.line([(x, y), (x + p.r.uniform(20, 80), y)], (255, 220, 140, 150), 4)
    p.poly([(0, 720), (0, 560), (300, 600), (600, 720)], '#1a1428')
    p.limb([(180, 600), (200, 450), (260, 300)], '#1a1428', 22)
    for a in range(7):
        t = -3.0 + a * .5; p.line([(260, 300), (260 + math.cos(t) * 90, 280 + math.sin(t) * 60), (260 + math.cos(t) * 170, 340 + math.sin(t) * 60)], '#1a1428', 18)
    return p


@art(.72)
def band():
    p = Pic(.72, '#e8e4dc', seed=26)
    for i, c in enumerate(['#e8402a', '#f0b020', '#20a0a0', '#3050c0']): p.rect(0, 250 + i * 220, 1000, 470 + i * 220, c)
    figure(p, 220, 1110, 700, '#141414', 'cheer', hair='quiff'); f = figure(p, 520, 1120, 780, '#141414', 'sing', hair='long'); g = figure(p, 800, 1110, 700, '#141414', 'walk', -1)
    p.ell(800, 800, 90, 70, '#f4f0e0', '#141414', 10); p.limb([(780, 790), (600, 660)], '#f4f0e0', 22); p.ell(800, 800, 22, c='#141414')
    p.rect(0, 0, 1000, 250, '#111111'); p.t(500, 125, 'VELVET STATIC', 'shrikhand', 130, '#f0b020', 920)
    p.rect(0, 1110, 1000, 1400, '#111111'); p.t(500, 1210, 'NEW ALBUM  "NEON RAIN"', 'bebas', 100, 'white', 900); p.t(500, 1310, 'OUT NOW ON LP · CASSETTE · CD', 'bebas', 60, '#20a0a0', 860)
    return p


@art(.72, 'sign')
def whisky():
    p = Pic(.72, '#e8dcc0', seed=27); p.border(30, '#1a1a1a', 10); p.border(55, '#8a1a1a', 4)
    p.t(500, 170, 'GLEN MORRACH', 'alfa', 110, '#1a1a1a', 820); p.t(500, 280, 'SINGLE HIGHLAND MALT', 'bebas', 70, '#8a1a1a', 760)
    p.poly([(430, 380), (570, 380), (570, 560), (680, 680), (680, 1120), (320, 1120), (320, 680), (430, 560)], '#b86a1a', '#5a3008', 8)
    p.rect(425, 350, 575, 430, '#1a1a1a'); p.rect(350, 760, 650, 1020, '#f4ecd8', '#1a1a1a', 5); p.t(500, 850, '12', 'alfa', 120, '#8a1a1a'); p.t(500, 960, 'YEARS OLD', 'bebas', 56, '#1a1a1a')
    p.rect(360, 700, 390, 1100, (255, 255, 255, 70)); p.t(500, 1240, 'A dram of distinction', 'dmserif', 70, '#1a1a1a', 800)
    return p


@art(1.4, 'sign')
def sale():
    p = Pic(1.4, '#d81e1e', seed=28); p.star(500, 357, 520, '#ffe020', 18, .78)
    p.t(500, 290, 'SALE', 'anton', 330, '#d81e1e', 700); p.t(500, 510, 'EVERYTHING MUST GO!', 'archivo', 60, '#111111', 620)
    return p


@art(1.4, 'sign')
def nosmoking():
    p = Pic(1.4, '#f4f4f0', seed=29); p.border(15, '#c81e1e', 12)
    p.rect(130, 330, 400, 380, '#222222'); p.rect(410, 330, 440, 380, '#222222')
    p.line([(425, 310), (405, 270), (440, 230), (420, 190)], '#555555', 12)
    p.ell(285, 357, 200, o='#c81e1e', w=44); p.line([(150, 222), (420, 492)], '#c81e1e', 44)
    p.t(740, 290, 'NO', 'archivo', 150, '#111111'); p.t(740, 440, 'SMOKING', 'archivo', 110, '#111111', 420)
    return p


@art(.72)
def clubnight():
    p = Pic(.72, '#0a0a0a', seed=30); p.grad(300, 1100, '#0a0a0a', '#c82a0a')
    p.poly([(100, 1100), (420, 560), (580, 560), (900, 1100)], '#1a0a08')
    L = p.layer()
    for _ in range(60): a = p.r.uniform(-2.4, -.7); d = p.r.uniform(50, 330); L.ell(500 + math.cos(a) * d, 560 + math.sin(a) * d, p.r.uniform(6, 26), c=(255, p.r.randint(80, 220), 30, 255))
    L.ell(500, 560, 120, 50, (255, 200, 60, 255)); p.over(L, 5)
    p.line([(480, 570), (440, 700), (480, 820), (400, 1000)], '#ff7a1a', 22); p.line([(530, 570), (580, 760), (640, 900)], '#ffb02a', 14)
    p.t(500, 150, 'INFERNO', 'anton', 240, '#ff5a1a', 920)
    p.t(500, 1190, 'SATURDAYS · 10 TILL 3', 'bebas', 110, 'white', 900); p.t(500, 1300, 'DRESS SMART · OVER 18s', 'bebas', 70, '#ff8a3a', 800)
    return p


@art(.72)
def film2():
    p = Pic(.72, '#0a1430', seed=31); p.grad(0, 1100, '#050a20', '#1a5a8a')
    for _ in range(160): p.ell(p.r.uniform(0, 1000), p.r.uniform(0, 1000), p.r.uniform(1.5, 4), c='white')
    p.ell(640, 620, 260, c='#d8783a'); p.d.chord(p.p(380, 360, 900, 880), 60, 240, fill='#8a3a2a')
    for i in range(5): p.arc(640, 560 + i * 40, 250 - abs(i - 2) * 20, 40, 10, 170, (255, 220, 170, 90), 14)
    p.arc(640, 620, 420, 90, 160, 380, '#f0d8a0', 16); p.ell(250, 420, 70, c='#c8d0d8')
    p.poly([(150, 900), (420, 800), (300, 880), (330, 960)], '#e8e8f0'); p.poly([(300, 880), (330, 960), (120, 1040)], (120, 220, 255, 160))
    p.t(500, 150, 'STAR DRIFT', 'bungee', 140, '#f0d8a0', 920)
    p.rect(0, 1100, 1000, 1400, '#050a20'); p.t(500, 1170, 'THE LONG WAY HOME', 'bebas', 90, '#80d8ff', 880); p.lines(150, 1250, 850, 4, '#5a6a8a', 28, 10)
    return p


@art(1.4, 'print')
def team():
    """A framed team photograph, reduced to rows of small figures."""
    p = Pic(1.4, '#f0ece0', seed=32); p.rect(60, 60, 940, 600, '#7a8a9a')
    for _ in range(900): p.ell(p.r.uniform(60, 940), p.r.uniform(60, 330), 6, c=p.r.choice(['#5a5a6a', '#8a7a70', '#a89a90', '#4a4a5a', '#6a4a4a']))
    p.rect(60, 330, 940, 600, '#4a7a3a')
    for row, (n, y, s) in enumerate(((6, 400, 46), (5, 520, 52))):
        for i in range(n):
            x = 500 + (i - (n - 1) / 2) * 125; o = p.layer(); bust(o, x, y - 60, s, p.r.choice(['#e0b090', '#d0a080', '#a87050']), '#1e7a3a' if i != 2 or row else '#e0b020', p.r.choice(['#3a2a1a', '#8a6a3a', '#1a1a1a', '#a85a2a']), p.r.choice(['short', 'crop', 'quiff']))
            o.rect(x - s * 1.6, y + s * 1.3, x + s * 1.6, y + s * 3, (0, 0, 0, 0)); o.rect(x - s * .2, y - s * .1 + s * 1.25, x + s * .2, y + s * 1.3, '#f0f0f0'); p.over(o)
    p.rect(60, 585, 940, 600, '#4a7a3a'); p.frame(60, '#f0ece0'); p.t(500, 655, 'LEITH HARBOUR ROVERS  1986-87', 'dmserif', 44, '#2a2a2a', 800)
    return p


SHEET1 = ['glen', 'railway', 'harbour', 'gig', 'rocker', 'spy', 'rave', 'abstract', 'football', 'cottage', 'castle', 'london', 'action', 'brewery', 'stag', 'flowers']
SHEET2 = ['boxing', 'citymap', 'runners', 'bingo', 'health', 'menu', 'calendar', 'darts', 'sunset', 'band', 'whisky', 'sale', 'nosmoking', 'clubnight', 'film2', 'team']
