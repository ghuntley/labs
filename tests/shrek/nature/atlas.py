"""Paints the foliage atlas: games/shrek/assets/nature/foliage.webp (colour + coverage)
and foliage_n.webp (normal xy, translucency). Cell order is mirrored in nature/atlas.js.
    python3 tests/shrek/nature/atlas.py"""
import os, sys, math, json
import numpy as np, cv2
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../gfx'))
from fetch import out, GAME

S = 1024  # painted at 2x, stored at 512
CELLS = ['oak', 'oak2', 'birch', 'willow', 'pine', 'cypress', 'moss', 'fern',
         'grass', 'grass2', 'reeds', 'wheat', 'ivy', 'vine', 'broad', 'twig',
         'flowers', 'flowers2', 'sunflower', 'clover', 'litter', 'small', 'redleaf', 'cattail',
         'corn', 'solid', 'seeds', 'bramble', 'lily', 'dandelion', 'canopy', 'canopy2',
         'sunwall', 'suntop', 'grove', 'grove2', 'firs', 'fir', 'marsh', 'leaves']
ROWS = (len(CELLS) + 7) // 8


def hexc(h): h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255


class Cell:
    def __init__(s, seed):
        s.r = np.random.default_rng(seed)
        s.c = np.zeros((S, S, 3), np.float32); s.a = np.zeros((S, S), np.float32)
        s.n = np.zeros((S, S, 2), np.float32); s.t = np.zeros((S, S), np.float32)

    def jit(s, c, k=.15, hue=.06):
        c = np.asarray(c, np.float32) * s.r.uniform(1 - k, 1 + k)
        return np.clip(c * (1 + s.r.uniform(-hue, hue, 3)), 0, 1)

    def poly(s, pts, col, nrm=(0, 0), tr=.8, shade=None):
        p = np.asarray(pts, np.float32)
        x0, y0 = np.maximum(np.floor(p.min(0)).astype(int) - 2, 0); x1, y1 = np.minimum(np.ceil(p.max(0)).astype(int) + 2, S)
        if x1 <= x0 or y1 <= y0: return
        m = np.zeros((y1 - y0, x1 - x0), np.uint8)
        cv2.fillPoly(m, [np.round((p - [x0, y0]) * 16).astype(np.int32)], 255, cv2.LINE_AA, 4)
        m = m.astype(np.float32) / 255
        col = np.asarray(col, np.float32)
        if shade is not None:
            yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
            col = col * shade(xx, yy)[..., None]
        sl = np.s_[y0:y1, x0:x1]
        s.c[sl] = s.c[sl] * (1 - m[..., None]) + col * m[..., None]
        s.n[sl] = s.n[sl] * (1 - m[..., None]) + np.asarray(nrm, np.float32) * m[..., None]
        s.t[sl] = s.t[sl] * (1 - m) + tr * m
        s.a[sl] = s.a[sl] + m * (1 - s.a[sl])

    def line(s, pts, w0, w1, col, col1=None, tr=.2):
        pts = np.asarray(pts, np.float32); n = len(pts)
        col1 = col if col1 is None else col1
        for i in range(n - 1):
            u0, u1 = i / (n - 1), (i + 1) / (n - 1)
            d = pts[i + 1] - pts[i]; l = np.linalg.norm(d) + 1e-6; q = np.array([-d[1], d[0]]) / l
            a, b = (w0 + (w1 - w0) * u0) / 2, (w0 + (w1 - w0) * u1) / 2
            e = d / l * min(a, 2)
            c = np.asarray(col) * (1 - u0) + np.asarray(col1) * u0
            s.poly([pts[i] + q * a - e, pts[i + 1] + q * b + e, pts[i + 1] - q * b + e, pts[i] - q * a - e], c, q * .4, tr)

    def blade(s, pts, widths, c0, c1, tr=.8):
        """Tapered strip with a colour ramp, drawn in a few bands."""
        pts = np.asarray(pts, np.float32); n = len(pts)
        d = np.gradient(pts, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-6
        q = np.stack([-d[:, 1], d[:, 0]], 1) * np.asarray(widths, np.float32)[:, None] / 2
        k = 4
        for i in range(0, n - 1, k):
            j = min(n - 1, i + k); u = (i + j) / 2 / (n - 1)
            c = np.asarray(c0) * (1 - u) + np.asarray(c1) * u
            s.poly(np.concatenate([pts[i:j + 1] + q[i:j + 1], (pts[i:j + 1] - q[i:j + 1])[::-1]]), c, (s.r.uniform(-.3, .3), .2), tr)

    def leaf(s, p, ang, L, W, col, shape='oval', bend=0., vein=True, tr=.85, tilt=None):
        p = np.asarray(p, np.float32); d = np.array([math.cos(ang), math.sin(ang)], np.float32); q = np.array([-d[1], d[0]], np.float32)
        t = np.linspace(0, 1, 40 if L > 300 else 22 if shape in ('oak', 'ivy', 'heart') else 12)
        if shape == 'oak': w = (np.sin(np.pi * t ** 1.2) ** .7) * (.72 + .28 * np.cos(t * np.pi * 9))
        elif shape == 'heart': w = np.interp(t, [0, .04, .12, .25, .45, .7, 1], [.25, .7, .95, 1, .85, .45, 0])
        elif shape == 'lance': w = np.sin(np.pi * t) ** .9
        elif shape == 'round': w = np.sqrt(np.maximum(0, 1 - (2 * t - 1) ** 2))
        elif shape == 'ivy': w = np.interp(t, [0, .08, .2, .35, .48, .6, .75, 1], [.3, .75, 1, .95, .62, .6, .4, 0])
        elif shape == 'birch': w = np.interp(t, [0, .25, .5, 1], [.1, 1, .8, 0]) * (1 + .06 * np.sin(t * 60))
        elif shape == 'petal': w = np.sin(np.pi * t ** 1.3) ** .6
        else: w = np.sin(np.pi * t ** .85) ** .75
        mid = p + d * (t * L)[:, None] + q * (bend * L * t ** 2)[:, None]
        A, B = mid + q * (w * W)[:, None], mid - q * (w * W)[:, None]
        tl = np.array(tilt if tilt is not None else s.r.uniform(-.5, .5, 2), np.float32)
        col = np.asarray(col, np.float32)
        sh = lambda x, y: .78 + .4 * np.clip(((x - p[0]) * d[0] + (y - p[1]) * d[1]) / L, 0, 1)
        s.poly(np.concatenate([A, mid[::-1]]), col * 1.06, tl + q * .35, tr, sh)
        s.poly(np.concatenate([B, mid[::-1]]), col * .86, tl - q * .35, tr, sh)
        if vein and L > 40:
            s.line(mid[:-2], max(1.5, W * .08), 1, np.clip(col * 1.35 + .03, 0, 1), tr=tr)
            if L > 150:
                st = max(2, len(t) // 9)
                for i in range(st, len(t) - st - 2, st):
                    for E in (A, B): s.line([mid[i], mid[i] * .55 + E[i + st // 2 + 1] * .45, mid[i] * .15 + E[min(i + st + 2, len(t) - 1)] * .85], 5, 1.5, np.clip(col * 1.18, 0, 1), tr=tr)

    def disc(s, p, r, col, tr=.6, ry=None, soft=True):
        ry = ry or r; a = np.linspace(0, 2 * np.pi, 28)
        pts = np.stack([p[0] + np.cos(a) * r, p[1] + np.sin(a) * ry], 1)
        sh = (lambda x, y: 1.15 - .4 * np.clip(np.hypot(x - p[0] + r * .3, y - p[1] + ry * .3) / (r * 1.4), 0, 1)) if soft else None
        s.poly(pts, col, (0, .2), tr, sh)

    def shadow(s, k=.25):
        """Darken what is already painted, so later leaves sit in front."""
        s.c *= 1 - k


def curve(p, ang, L, bend, n=10, droop=0.):
    pts = [np.array(p, float)]; a = ang
    for i in range(n):
        a += bend / n
        v = np.array([math.cos(a), math.sin(a)]) * L / n; v[1] += droop * L / n * (i / n) ** 2
        pts.append(pts[-1] + v)
    return np.array(pts)


BARK = hexc('#4a3a2a')
C = S / 2


def cluster(c, pal, count, L, W, shape, twigs=11, spread=400, layers=3):
    r = c.r
    for layer in range(layers):
        depth = (layer + 1) / layers
        for t in range(twigs):
            a = t / twigs * 6.283 + r.uniform(-.3, .3) + layer
            ln = spread * r.uniform(.6, 1.) * (1.05 - .25 * layer / layers)
            o = np.array([C, C]) + r.uniform(-60, 60, 2)
            pts = curve(o, a, ln, r.uniform(-.6, .6), 6)
            c.line(pts, 9, 3, BARK * (.6 + .5 * depth))
            for i in range(count):
                u = r.uniform(.15, 1); k = min(5, int(u * 6)); p = pts[k] + (pts[k + 1] - pts[k]) * (u * 6 - k)
                la = a + r.choice([-1, 1]) * r.uniform(.2, 1.3)
                col = c.jit(pal[r.integers(len(pal))]) * (.55 + .5 * depth)
                c.leaf(p, la, L * r.uniform(.75, 1.25), W * r.uniform(.8, 1.2), col, shape, r.uniform(-.15, .15))


def puff(c, p, R, pal, k=1., n=None, L=None, sq=.85):
    """A rounded mass of distant foliage, lit from above."""
    r = c.r; L = L or max(18, R * .32); n = n or int(R * R / (L * L) * 9) + 20
    base = pal[r.integers(len(pal))]
    c.disc(p, R * .8, base * .45 * k, .5, ry=R * .8 * sq, soft=False)
    for j in range(n):
        a = r.uniform(0, 6.283); d = R * math.sqrt(r.random()) * (.9 + .12 * math.sin(a * 4 + p[0]))
        x, y = math.cos(a) * d, math.sin(a) * d * sq
        lit = (.55 + .5 * np.clip(.5 - y / R * .6 - x / R * .15, 0, 1)) * (.75 + .35 * j / n) * k
        c.leaf((p[0] + x, p[1] + y), r.uniform(0, 6.28), L * r.uniform(.7, 1.3), L * .36, c.jit(base if r.random() < .7 else pal[r.integers(len(pal))], .12) * lit, 'oval', vein=False, tr=.6, tilt=(x / R * .6, -y / R * .6))


def fir(c, x, top, bot, W, pal, k=1.):
    r = c.r; H = bot - top
    c.line([(x, bot), (x, top + H * .1)], W * .1, 3, BARK * .7 * k)
    c.poly([(x, top + 30), (x + W * .5, bot - H * .15), (x - W * .5, bot - H * .15)], pal[0] * .45 * k, (0, 0), .4)
    n = int(H / 22)
    for j in range(n):
        u = 1 - (j + r.random() * .5) / n; y = top + u * H * .86
        for sg in (-1, 1):
            w = W * (u ** .85) * r.uniform(.7, 1.15) + 8
            pts = curve((x, y), (0 if sg > 0 else 3.1416) + sg * r.uniform(.25, .5), w, -sg * .35, 8)
            for q in range(int(6 + w / 5)):
                t = r.random() * 8; m = min(7, int(t)); o = pts[m] + (pts[m + 1] - pts[m]) * (t - m)
                col = c.jit(pal[r.integers(len(pal))]) * (.55 + .55 * t / 8 + (.1 if sg < 0 else 0)) * k
                L = max(16, W * .16) * r.uniform(.7, 1.3)
                c.leaf(o + [0, r.uniform(-4, 8)], (0 if sg > 0 else 3.1416) + sg * r.uniform(-.3, 1.3), L, L * .22, col, 'lance', vein=False, tr=.5, tilt=(sg * .6, .3))


def sunhead(c, p, R, k=1., sq=1.):
    r = c.r; a0 = r.uniform(0, 6)
    for ring, (L, col) in enumerate([(1., '#e8960c'), (.85, '#f6bc1c')]):
        for j in range(14):
            a = a0 + j / 14 * 6.283 + ring * .2
            d = np.array([math.cos(a), math.sin(a) * sq]); q = np.array([-d[1], d[0]]) * R * .13
            o = np.array(p) + d * R * .3; e = np.array(p) + d * R * L; m = o * .45 + e * .55
            c.poly([o, m + q, e, m - q], c.jit(hexc(col), .07, .03) * k, (d[0] * .3, -d[1] * .3), .9)
    c.disc(p, R * .42, hexc('#6a4210') * k, .1, ry=R * .42 * sq)
    c.disc(p, R * .26, hexc('#3e2810') * k, .1, ry=R * .26 * sq, soft=False)


def paint(name, i):
    c = Cell(100 + i); r = c.r
    G = [hexc(h) for h in ['#4d6a22', '#5a7a28', '#3f5e20', '#66822c', '#52702a']]
    if name == 'oak': cluster(c, G, 11, 125, 42, 'oak', 12)
    elif name == 'oak2': cluster(c, [hexc(h) for h in ['#56702a', '#6b7f2c', '#48652a', '#7a8a34']], 12, 100, 32, 'oval', 12)
    elif name == 'birch': cluster(c, [hexc(h) for h in ['#6f8f30', '#86a03a', '#5f8030', '#9aa83c']], 20, 75, 28, 'birch', 12)
    elif name == 'small': cluster(c, [hexc(h) for h in ['#3c5a20', '#4a6a26', '#567428']], 22, 62, 20, 'oval', 13)
    elif name == 'redleaf': cluster(c, [hexc(h) for h in ['#5e2a22', '#6e3426', '#4e2220', '#7a3e2a', '#5a3a26']], 14, 85, 30, 'oval', 12)
    elif name in ('canopy', 'canopy2'):
        pal = G if name == 'canopy' else [hexc(h) for h in ['#3a5424', '#46602a', '#56702e']]
        for k in range(1500):
            a = r.uniform(0, 6.283); d = 400 * math.sqrt(r.random()) * (.85 + .15 * math.sin(a * 5 + i))
            p = np.array([C + math.cos(a) * d, C + math.sin(a) * d * .9])
            lit = .5 + .6 * np.clip(1 - (p[1] - 150) / 800, 0, 1) * (.6 + .4 * k / 1500)
            c.leaf(p, r.uniform(0, 6.28), 70, 26, c.jit(pal[r.integers(len(pal))]) * lit, 'oval', vein=False)
    elif name == 'willow':
        pal = [hexc(h) for h in ['#6a8030', '#7c8c38', '#58702c', '#8a9440']]
        for k in range(26):
            x = 90 + (k * 7 % 26 + r.random()) / 26 * 840; ln = r.uniform(450, 840) * (1 - .35 * (abs(x - C) / 450) ** 2)
            pts = curve((x, 20 + r.uniform(0, 140)), 1.5708 + r.uniform(-.08, .08), ln, r.uniform(-.3, .3), 14)
            dep = .6 + .5 * k / 26
            c.line(pts, 4, 2, hexc('#5a5030') * dep)
            for j in range(1, 60):
                u = j / 60 * 14; m = min(13, int(u)); p = pts[m] + (pts[m + 1] - pts[m]) * (u - m)
                c.leaf(p, 1.5708 + (1 if j % 2 else -1) * r.uniform(.25, .6), r.uniform(60, 95), 11, c.jit(pal[r.integers(4)]) * dep, 'lance', vein=False)
    elif name == 'moss':
        pal = [hexc(h) for h in ['#6e7448', '#80845a', '#5c643c', '#8c8c64']]
        for k in range(120):
            x = np.clip(r.normal(C, 190), 60, 960); ln = r.uniform(300, 980) * (1 - abs(x - C) / 700)
            pts = curve((x, 15), 1.5708, ln, 0, 30); ph = r.uniform(0, 6)
            pts[:, 0] += np.sin(np.linspace(0, 9, 31) + ph) * r.uniform(4, 14) + np.linspace(0, 1, 31) * (C - x) * .25
            col = c.jit(pal[r.integers(4)]) * (.55 + .5 * k / 120)
            c.line(pts, 16, 6, col, col * 1.15, tr=.6)
            for j in range(8):
                m = r.integers(2, 26); c.line(curve(pts[m], 1.57 + r.uniform(-.7, .7), r.uniform(40, 120), r.uniform(-1, 1), 5), 9, 4, col, tr=.6)
    elif name == 'pine':
        pal = [hexc(h) for h in ['#2f4a26', '#3a5a2c', '#46662e', '#2a4024']]
        def br(p, a, L, dep, w):
            pts = curve(p, a, L, r.uniform(-.2, .2), 10)
            c.line(pts, w, 3, BARK)
            if dep:
                for j in range(1, 10):
                    for sg in (-1, 1): br(pts[j], a + sg * r.uniform(.6, .9), L * .42 * (1 - j / 12), 0, 5)
            for j in range(int(L / 5)):
                u = r.uniform(.05, 1) * 10; m = min(9, int(u)); q = pts[m] + (pts[m + 1] - pts[m]) * (u - m)
                b = a + r.choice([-1, 1]) * r.uniform(.4, 1.1); l = r.uniform(50, 85)
                c.line([q, q + [math.cos(b) * l, math.sin(b) * l]], 11, 5, c.jit(pal[r.integers(4)]) * (.75 + .5 * u / 10), tr=.6)
        br((C, 1000), -1.5708, 930, 1, 14)
    elif name == 'cypress':
        pal = [hexc(h) for h in ['#2c4424', '#36502a', '#40592c']]
        for k in range(260):
            a = r.uniform(0, 6.283); d = 380 * math.sqrt(r.random()); p = np.array([C + math.cos(a) * d, C + math.sin(a) * d])
            col = c.jit(pal[r.integers(3)]) * (.5 + .7 * k / 260)
            for j in range(7): c.leaf(p, -1.57 + r.uniform(-1.2, 1.2), r.uniform(50, 90), 13, col, 'lance', vein=False, tr=.5)
    elif name == 'fern':
        pts = curve((C, 1010), -1.5708, 980, .12, 40)
        base = hexc('#4f7a26')
        for j in range(4, 40, 2):
            u = j / 40; L = 400 * math.sin(math.pi * (u * .88 + .1)) ** .8
            for sg in (-1, 1):
                a = -1.5708 + sg * (1.3 - u * .6)
                col = c.jit(base, .12) * (.75 + .4 * u)
                fr = curve(pts[j], a, L, -sg * .3, 9)
                c.line(fr, 6, 2, col * 1.1, tr=.7)
                for m in range(9):
                    for s2 in (-1, 1): c.leaf(fr[m], a + s2 * .8 - sg * .03 * m, 30 * (1 - m / 12) + 8, 8, col * (1.05 if s2 > 0 else .9), 'oval', vein=False)
        c.line(pts, 12, 3, hexc('#6a7a34'), tr=.5)
    elif name in ('grass', 'grass2', 'reeds', 'seeds'):
        cfg = {'grass': (150, 900, 16, 260, '#2c4214', '#7c9438'), 'grass2': (110, 980, 18, 380, '#2e4416', '#8c9a40'),
               'reeds': (46, 1000, 26, 200, '#2e4218', '#7e8c40'), 'seeds': (70, 700, 12, 220, '#34481a', '#96a04c')}[name]
        n, H, W, lean, c0, c1 = cfg
        for k in range(n):
            x = np.clip(r.normal(C, 190), 120, 900); h = H * r.uniform(.45, .98); l = (x - C) / 400 * lean + r.uniform(-lean, lean) * .6
            l = np.clip(l, 30 - x, 994 - x)
            t = np.linspace(0, 1, 13); pts = np.stack([x + l * t ** 1.8, 1020 - h * t + abs(l) * .35 * t ** 3], 1)
            f = .65 + .45 * k / n
            c.blade(pts, W * (1 - t ** 1.6) * r.uniform(.7, 1.3) + 2, hexc(c0) * f, c.jit(hexc(c1), .15) * f)
        if name == 'seeds':
            for k in range(12):
                x = r.uniform(200, 820); top = (x + r.uniform(-120, 120), r.uniform(60, 300))
                c.line([(x, 1020), ((x + top[0]) / 2, 600), top], 6, 4, hexc('#6a7030'), hexc('#b0a060'), .6)
                for j in range(14): c.leaf((top[0] + (x - top[0]) * j * .012, top[1] + j * 9), -1.57 + r.choice([-1, 1]) * .5, 30, 7, c.jit(hexc('#a89c60')), 'oval', vein=False)
    elif name == 'cattail':
        for k in range(30):
            x = r.uniform(200, 820); h = r.uniform(600, 980); l = r.uniform(-180, 180); t = np.linspace(0, 1, 13)
            c.blade(np.stack([x + l * t ** 2, 1020 - h * t], 1), 24 * (1 - t ** 2) + 2, hexc('#2c4018'), c.jit(hexc('#6e8238')))
        for k in range(7):
            x = 220 + k * 95 + r.uniform(-30, 30); top = r.uniform(60, 260); tx = x + r.uniform(-50, 50)
            c.line([(x, 1020), (tx, top)], 10, 6, hexc('#4a5a24'), hexc('#7a7a40'))
            c.line([(tx, top + 230), (tx, top + 70)], 44, 44, c.jit(hexc('#5a3a20')), tr=.1)
            c.line([(tx - 10, top + 225), (tx - 10, top + 75)], 12, 12, hexc('#7a5434'), tr=.1)
    elif name == 'wheat':
        for k in range(60):
            x = r.uniform(130, 890); top = np.array([x + r.uniform(-90, 90), r.uniform(180, 420)]); f = .6 + .5 * k / 60
            c.line([(x, 1020), (x, 700), top], 9, 6, hexc('#6a5424') * f, hexc('#c8a050') * f, .6)
            if k % 3 == 0: c.leaf((x, r.uniform(600, 850)), -1.57 + r.choice([-1, 1]) * .8, 260, 12, hexc('#a89048') * f, 'lance', .3, False)
            col = c.jit(hexc('#d0a850')) * f
            for j in range(9):
                for sg in (-1, 1):
                    p = top + [sg * 6, -j * 15]
                    c.leaf(p, -1.57 + sg * .45, 34, 11, col * (1.1 if sg < 0 else .9), 'oval', vein=False, tr=.6)
                    c.line([p + [sg * 12, -28], p + [sg * 34, -110]], 3, 1.5, col * 1.1, tr=.6)
    elif name == 'ivy':
        for k in range(9):
            pts = curve((r.uniform(200, 820), 1000), -1.57 + r.uniform(-.6, .6), 900, r.uniform(-1, 1), 16)
            pts = np.clip(pts, 90, 930); c.line(pts, 8, 4, BARK)
            for j in range(1, 17):
                for _ in range(2): c.leaf(pts[j], r.uniform(0, 6.28), r.uniform(80, 120), 48, c.jit(hexc('#3a5a22')) * (.6 + .5 * k / 9), 'ivy')
    elif name == 'vine':
        for k in range(7):
            x = 130 + k * 127 + r.uniform(-40, 40); ln = r.uniform(600, 980); t = np.linspace(0, 1, 30)
            pts = np.stack([x + np.sin(t * 7 + k) * 30, 10 + t * ln], 1)
            c.line(pts, 12, 5, hexc('#4a4428'))
            for j in range(1, 30):
                c.leaf(pts[j], 1.57 + (1 if j % 2 else -1) * r.uniform(.6, 1.3), r.uniform(80, 120) * (1.1 - t[j] * .5), 40, c.jit(G[r.integers(5)]), 'heart')
    elif name == 'broad':
        c.line([(C, 1020), (C, 800)], 22, 16, hexc('#5a7030'))
        c.leaf((C, 860), -1.5708, 820, 400, hexc('#4a6e26'), 'heart', tilt=(0, 0))
    elif name == 'corn':
        t = np.linspace(0, 1, 25); pts = np.stack([C + 60 * np.sin(t * 3), 1020 - t * 1000], 1)
        c.blade(pts, 260 * np.sin(np.pi * np.clip(t * .9 + .1, 0, 1)) ** .7 + 4, hexc('#3e5e20'), hexc('#6e8a34'))
        c.line(pts, 10, 3, hexc('#a0b070'), tr=.8)
    elif name == 'twig':
        def br(p, a, L, w, d):
            pts = curve(p, a, L, r.uniform(-.6, .6), 6); c.line(pts, w, w * .5, hexc('#5a4a3c'))
            if d:
                for j in (2, 3, 4, 5, 6): br(pts[j], a + r.choice([-1, 1]) * r.uniform(.3, .8), L * .6, w * .6, d - 1)
        for k in range(3): br((C + (k - 1) * 60, 1010), -1.57 + (k - 1) * .45, 480, 20, 3)
    elif name == 'bramble':
        for k in range(22):
            pts = curve((r.uniform(250, 770), 1010), -1.57 + r.uniform(-.9, .9), 800, r.uniform(-2.5, 2.5), 20); pts = np.clip(pts, 60, 960)
            c.line(pts, 12, 5, hexc('#4e3428'))
            for j in range(1, 20):
                c.leaf(pts[j], r.uniform(0, 6.28), 22, 6, hexc('#6a5040'), 'lance', vein=False, tr=.1)
                if r.random() < .7: c.leaf(pts[j], r.uniform(0, 6.28), 90, 34, c.jit(hexc('#3e5222')), 'oval')
                if r.random() < .12: c.disc(pts[j] + 15, 13, hexc('#2a1428'), .2)
    elif name in ('flowers', 'flowers2'):
        # petals are near white so instances can tint them; kept in the upper half, stems below are separate in 3D
        for k in range(4):
            cx, cy = 256 + (k % 2) * 512, 256 + (k // 2) * 512
            kind = k + (4 if name == 'flowers2' else 0)
            W_ = np.array([.95, .95, .93], np.float32)
            spec = [(14, 200, 30, 'petal'), (5, 190, 95, 'round'), (8, 200, 50, 'petal'), (5, 200, 70, 'oval'), (6, 200, 60, 'lance'), (20, 210, 22, 'lance'), (4, 190, 120, 'round'), (10, 180, 45, 'round')][kind]
            n, L, W, shp = spec
            for ring in range(2 if kind in (5, 7) else 1):
                for j in range(n):
                    a = j / n * 6.283 + ring * .3 + r.uniform(-.05, .05)
                    c.leaf((cx, cy), a, L * (1 - ring * .25) * r.uniform(.9, 1.05), W, W_ * r.uniform(.85, 1), shp, vein=False, tr=.9)
            c.disc((cx, cy), [55, 40, 50, 35, 30, 60, 45, 40][kind], hexc('#e0a020') if kind not in (6,) else hexc('#302820'), .3)
    elif name == 'sunflower':
        for ring, (L, col) in enumerate([(470, '#e89a10'), (420, '#f4b81c'), (360, '#f8c828')]):
            for j in range(22):
                a = j / 22 * 6.283 + ring * .14
                c.leaf((C + math.cos(a) * 120, C + math.sin(a) * 120), a + r.uniform(-.05, .05), L - 120 + r.uniform(-20, 20), 52, c.jit(hexc(col), .06, .02), 'petal', vein=True)
        yy, xx = np.mgrid[0:S, 0:S]; d = np.hypot(xx - C, yy - C)
        m = d < 215
        c.disc((C, C), 215, hexc('#3a2410'), .1)
        for j in range(700):
            rr = 205 * math.sqrt(j / 700); a = j * 2.39996
            col = hexc('#5a3a14') if rr < 150 else hexc('#8a5a14')
            if rr < 60: col = hexc('#4a4a18')
            c.disc((C + math.cos(a) * rr, C + math.sin(a) * rr), 7 + rr / 40, c.jit(col, .25), .1, soft=False)
    elif name == 'clover':
        for k in range(40):
            a = r.uniform(0, 6.283); d = 380 * math.sqrt(r.random()); p = (C + math.cos(a) * d, C + math.sin(a) * d); col = c.jit(hexc('#4a7428')) * (.6 + .5 * k / 40)
            for j in range(3): c.leaf(p, a + j * 2.094, 62, 34, col, 'round')
    elif name == 'litter':
        pal = [hexc(h) for h in ['#7a5228', '#8e6a30', '#5e4024', '#a07a38', '#6a5a2a']]
        for k in range(46):
            a = r.uniform(0, 6.283); d = 400 * math.sqrt(r.random())
            c.leaf((C + math.cos(a) * d, C + math.sin(a) * d), r.uniform(0, 6.28), r.uniform(90, 140), 40, c.jit(pal[r.integers(5)]), r.choice(['oak', 'oval']), .1, tr=.3)
    elif name == 'dandelion':
        for j in range(160):
            a = r.uniform(0, 6.283); l = r.uniform(250, 440); e = (C + math.cos(a) * l, C + math.sin(a) * l)
            c.line([(C, C), e], 5, 3, hexc('#d8d8d0'), tr=1)
            for m in range(5): b = a + r.uniform(-1, 1); c.line([e, (e[0] + math.cos(b) * 50, e[1] + math.sin(b) * 50)], 5, 3, hexc('#f4f4ee'), tr=1)
    elif name == 'lily':
        a = np.linspace(.25, 6.283 - .25, 60); rr = 470 + 10 * np.sin(a * 7)
        pts = np.concatenate([[[C, C]], np.stack([C + np.cos(a) * rr, C + np.sin(a) * rr], 1)])
        c.poly(pts, hexc('#4e6e2a'), (0, 0), .4, lambda x, y: .8 + .35 * np.hypot(x - C, y - C) / 470)
        for b in np.linspace(.4, 5.9, 18): c.line([(C, C), (C + math.cos(b) * 440, C + math.sin(b) * 440)], 7, 2, hexc('#6a8a3a'), tr=.4)
        c.line(pts[1:], 14, 14, hexc('#6e6a2a'), tr=.3)
    elif name == 'sunwall':
        # a dense stand of sunflowers seen from the side; the cell spans about 2.6 m
        G2 = [hexc(h) for h in ['#3e6420', '#4c7426', '#345a1c', '#5a7e2a']]
        heads = [(130 + (j % 7) * 127 + r.uniform(-50, 50), 120 + (j // 7) * 115 + r.uniform(-40, 60)) for j in range(27)]
        for layer in range(3):
            k = .55 + .25 * layer
            for x, y in heads[layer::3][::2]: c.line([(x + r.uniform(-20, 20), 1020), (x, y)], 16, 10, hexc('#4a6424') * k)
            for j in range(60):
                x, y = r.uniform(150, 874), r.uniform(220, 960)
                c.leaf((x, y), (r.choice([.5, 2.6]) if 250 < x < 774 else (.5 if x < C else 2.6) if r.random() < .7 else r.choice([.5, 2.6])) + r.uniform(-.5, .5), r.uniform(110, 170), r.uniform(45, 65), c.jit(G2[r.integers(4)]) * k * (1.1 - y / 2200), 'heart', vein=layer == 2)
            for x, y in heads[layer::3]: sunhead(c, (np.clip(x, 90, 934), y), r.uniform(70, 92), .72 + .16 * layer, r.uniform(.8, 1))
    elif name == 'suntop':
        G2 = [hexc(h) for h in ['#3e6420', '#4c7426', '#5a7e2a']]
        for j in range(160):
            a = r.uniform(0, 6.283); d = 380 * math.sqrt(r.random())
            c.leaf((C + math.cos(a) * d, C + math.sin(a) * d), r.uniform(0, 6.28), 130, 55, c.jit(G2[r.integers(3)]) * (.6 + .5 * j / 160), 'heart', vein=False)
        for j in range(22):
            a = j * 2.4; d = 370 * math.sqrt((j + .5) / 22)
            sunhead(c, (C + math.cos(a) * d, C + math.sin(a) * d), r.uniform(70, 95), 1, .75)
    elif name in ('grove', 'grove2', 'marsh'):
        # a stand of trees for distant treelines: overlapping crowns down to the undergrowth
        pal = {'grove': G, 'grove2': [hexc(h) for h in ['#56702a', '#6b7f2c', '#48652a', '#7a8a34', '#4a6a2a']], 'marsh': [hexc(h) for h in ['#3a5424', '#46602a', '#56702e', '#34482a']]}[name]
        crowns = [(C + dx + r.uniform(-40, 40), top + r.uniform(-50, 50), R) for dx, top, R in ([(-300, 520, 170), (290, 480, 180), (-120, 330, 210), (130, 380, 200)] if name != 'grove2' else [(-280, 450, 190), (250, 560, 170), (20, 300, 230), (330, 640, 130), (-330, 680, 130)])]
        for x, y, R in crowns: c.line([(x, 1010), (x + r.uniform(-20, 20), y + R * .5), (x, y)], 46 if name == 'marsh' else 30, 14, BARK * .8)
        for j in range(10): puff(c, (r.uniform(260, 760), r.uniform(520, 800)), r.uniform(110, 160), pal, .6, L=34)
        for x, y, R in crowns:
            for j in range(7):
                a = r.uniform(0, 6.283); d = R * .55 * math.sqrt(r.random())
                puff(c, (x + math.cos(a) * d, y + math.sin(a) * d * .8), R * r.uniform(.45, .65), pal, .8 + .3 * j / 7, L=34)
        if name == 'marsh':
            for j in range(14):
                x, y, R = crowns[r.integers(len(crowns))]; px = x + r.uniform(-R, R) * .8; py = y + r.uniform(R * .2, R * .6)
                for q in range(9):
                    o = px + r.normal(0, 22); ln = r.uniform(60, 200)
                    c.line(curve((o, py), 1.57, ln, r.uniform(-.3, .3), 5), 9, 3, c.jit(hexc('#5e6a40')) * r.uniform(.6, .9), tr=.6)
        for j in range(16):
            x = 150 + j * 48 + r.uniform(-20, 20); puff(c, (x, r.uniform(800, 950)), r.uniform(80, 130), pal, r.uniform(.65, .95), L=30)
    elif name == 'firs':
        pal = [hexc(h) for h in ['#2f4a26', '#3a5a2c', '#46662e', '#2a4024']]
        for x, top, W, k in [(250, 260, 170, .75), (760, 200, 170, .75), (520, 60, 210, .9), (360, 420, 170, 1), (680, 450, 180, 1)]: fir(c, x, top, 1010, W, pal, k)
        for j in range(8): puff(c, (180 + j * 95, 950), 80, pal, .8, L=26)
    elif name == 'fir':
        pal = [hexc(h) for h in ['#2f4a26', '#3a5a2c', '#46662e', '#2a4024']]
        fir(c, C, 20, 1015, 420, pal)
    elif name == 'leaves':
        # an airy, irregular spray of leaves on branching twigs, for breaking up crown outlines
        pal = [hexc(h) for h in ['#4a6c22', '#5c8028', '#3e6022', '#6c8a30']]
        def br(p, a, L, w, d):
            pts = curve(p, a, L, r.uniform(-.5, .5), 6); c.line(pts, w, w * .5, BARK)
            if d:
                for j in (2, 4, 6): br(pts[j], a + (0 if j == 6 else r.choice([-1, 1]) * r.uniform(.4, .9)), L * .62, w * .6, d - 1)
            for j in range(9 if d == 0 else 4):
                q = pts[r.integers(1, 7)]
                c.leaf(q, a + r.uniform(-1.2, 1.2), r.uniform(70, 110), 30, c.jit(pal[r.integers(4)]) * r.uniform(.7, 1.1), 'oval', r.uniform(-.15, .15))
        for k in range(5): br((C + r.uniform(-60, 60), 880), -1.57 + (k - 2) * .5, 290, 12, 2)
    elif name == 'solid':
        # left half: white for vertex-coloured parts; right: soft vertical gradient strip
        c.c[:] = 1; c.a[:] = 1; c.t[:] = .5
        g = np.linspace(1, .55, S)[:, None, None]; c.c[:, S // 2:] = g
        nz = ndimage.gaussian_filter(r.random((S, S)), 6); nz = (nz - nz.mean()) / nz.std()
        c.c *= (1 + nz[..., None] * .04).clip(.8, 1.2) * .95
    return c


def finish(c):
    m = c.a > .5
    col = c.c / np.maximum(c.a, 1e-3)[..., None]
    col = np.where(c.a[..., None] > .02, np.clip(col, 0, 1), 0)
    if m.any() and not m.all():
        ind = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
        col = col[ind[0], ind[1]]; n = c.n[ind[0], ind[1]]; t = c.t[ind[0], ind[1]]
    else: n, t = c.n, c.t
    a = c.a.copy()
    if not m.all(): a[:6] = 0; a[-6:] = 0; a[:, :6] = 0; a[:, -6:] = 0
    rgba = np.dstack([col, a]); nt = np.dstack([n * .5 + .5, t])
    return cv2.resize(rgba, (512, 512), interpolation=cv2.INTER_AREA), cv2.resize(nt, (256, 256), interpolation=cv2.INTER_AREA)


def one(i): return finish(paint(CELLS[i], i))


if __name__ == '__main__':
    from multiprocessing import Pool
    with Pool(4) as p: res = p.map(one, range(len(CELLS)))
    A = np.zeros((512 * ROWS, 4096, 4), np.float32); N = np.zeros((256 * ROWS, 2048, 3), np.float32)
    for i, (a, n) in enumerate(res):
        x, y = i % 8, i // 8; A[y * 512:y * 512 + 512, x * 512:x * 512 + 512] = a; N[y * 256:y * 256 + 256, x * 256:x * 256 + 256] = n
    im = Image.fromarray((A.clip(0, 1) * 255 + .5).astype(np.uint8))
    im.save(out('assets/nature/foliage.webp'), 'WEBP', quality=86, alpha_quality=90, method=5, exact=True)
    Image.fromarray((N.clip(0, 1) * 255 + .5).astype(np.uint8)).save(out('assets/nature/foliage_n.webp'), 'WEBP', quality=80, method=5)
    open(os.path.join(GAME, 'nature/atlas.js'), 'w').write(f'// Generated by tests/shrek/nature/atlas.py. 8 x {ROWS} cells.\nexport const ATLAS = {{ cols: 8, rows: {ROWS}, cells: ' + json.dumps(CELLS) + ' };\n')
    bg = Image.new('RGBA', im.size, (90, 110, 140, 255)); bg.alpha_composite(im); os.makedirs('/tmp/ov', exist_ok=True); bg.convert('RGB').resize((2048, 256 * ROWS)).save('/tmp/ov/atlas.jpg', quality=85)
    print(os.path.getsize(out('assets/nature/foliage.webp')) // 1024, 'KiB')
