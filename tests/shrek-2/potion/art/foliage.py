"""Assembles the foliage atlas from CC0 leaf scans (ambientCG) and painted needles, fronds and flowers.
Output: assets/potion/tex/leaves.webp (RGBA) and the cell table in view/atlas.js."""
import json, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from texlib import *
from fetch import acg

C = 512      # working cell size
CELL = 448   # stored cell size


def sprites(a, rot=0, keep=None):
    """Cut individual leaves out of a scan, stem down."""
    d = f'{acg(a)}/{a}_1K-JPG_'
    col = np.asarray(Image.open(d + 'Color.jpg').convert('RGB')); al = np.asarray(Image.open(d + 'Opacity.jpg').convert('L'))
    lab, n = ndimage.label(al > 100); out = []
    for i, sl in enumerate(ndimage.find_objects(lab)):
        m = (lab[sl] == i + 1)
        if m.sum() < 1500: continue
        m = ndimage.binary_dilation(m, iterations=3)
        rgba = np.dstack([col[sl], al[sl] * m]).astype(np.uint8)
        im = Image.fromarray(rgba)
        if rot: im = im.rotate(rot, expand=True)
        out.append(im)
    return out[:keep] if keep else out


def tint(im, mul, sat=1.0):
    a = np.asarray(im, np.float32) / 255; c = a[..., :3]; l = lum(c)[..., None]
    c = (l + (c - l) * sat) * np.array(mul, np.float32)
    return img(np.dstack([c, a[..., 3]]))


def recolor(im, target, con=1.0):
    a = np.asarray(im, np.float32) / 255; c = a[..., :3]; w = a[..., 3] > .5
    mu = c[w].mean(0); c = (mu + (c - mu) * con) * (np.array(target) / mu)
    return img(np.dstack([c, a[..., 3]]))


class Cell:
    def __init__(s, seed):
        s.im = Image.new('RGBA', (C, C), (0, 0, 0, 0)); s.r = random.Random(seed); s.d = ImageDraw.Draw(s.im)

    def put(s, sp, x, y, ang, L, shade=1.0, wide=1.0, hue=0.0):
        """Place a sprite with its stem at x,y pointing along ang (radians, 0 = up, clockwise)."""
        w = max(2, int(sp.width * L / sp.height * wide)); h = max(2, int(L))
        t = sp.resize((w, h), Image.BILINEAR)
        if shade != 1 or hue:
            a = np.asarray(t, np.float32); a[..., :3] *= np.array([shade * (1 + hue), shade, shade * (1 - hue * .5)])
            t = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
        big = Image.new('RGBA', (max(w, h) * 2 + 4, max(w, h) * 2 + 4)); o = big.width // 2
        big.paste(t, (o - w // 2, o - h)); big = big.rotate(-math.degrees(ang), Image.BILINEAR)
        s._comp(big, int(x) - o, int(y) - o)

    def _comp(s, t, x, y):
        x0, y0 = max(0, x), max(0, y); x1, y1 = min(C, x + t.width), min(C, y + t.height)
        if x1 <= x0 or y1 <= y0: return
        s.im.alpha_composite(t.crop((x0 - x, y0 - y, x1 - x, y1 - y)), (x0, y0))

    def line(s, pts, w, col):
        s.d = ImageDraw.Draw(s.im)
        for i in range(len(pts) - 1):
            k = 1 - .7 * i / len(pts); s.d.line([pts[i], pts[i + 1]], fill=col + (255,), width=max(1, int(w * k)))

    def blade(s, pts, w, c0, c1, shape=lambda u: math.sin(math.pi * min(.999, u * .95 + .05)) ** .7):
        s.d = ImageDraw.Draw(s.im); n = len(pts) - 1
        for i in range(n):
            (x0, y0), (x1, y1) = pts[i], pts[i + 1]; dx, dy = x1 - x0, y1 - y0; l = math.hypot(dx, dy) or 1; nx, ny = -dy / l, dx / l
            a, b = w * shape(i / n), w * shape((i + 1) / n); u = i / n
            col = tuple(int(c0[k] + (c1[k] - c0[k]) * u) for k in range(3))
            s.d.polygon([(x0 + nx * a, y0 + ny * a), (x1 + nx * b, y1 + ny * b), (x1, y1), (x0, y0)], fill=col + (255,))
            s.d.polygon([(x0 - nx * a, y0 - ny * a), (x1 - nx * b, y1 - ny * b), (x1, y1), (x0, y0)], fill=tuple(int(v * .8) for v in col) + (255,))


def curve(x, y, ang, L, bend=0, n=8):
    pts = [(x, y)]
    for i in range(n):
        a = ang + bend * i / n; x += math.sin(a) * L / n; y -= math.cos(a) * L / n; pts.append((x, y))
    return pts


TWIG = (70, 52, 36)


def cluster(seed, sps, L, count, twigs=11, rad=200, wide=1.0, var=.25):
    c = Cell(seed); r = c.r; items = []
    for i in range(count * 3):  # shadowed core
        a = r.uniform(0, 6.283); d = rad * .6 * r.random() ** .5
        items.append((r.random() * .3, C / 2 + math.cos(a) * d, C / 2 + math.sin(a) * d, r.uniform(0, 6.283)))
    for t in range(twigs):
        a = t / twigs * 6.283 + r.uniform(-.3, .3); ln = rad * r.uniform(.6, .95)
        pts = curve(C / 2 + r.uniform(-20, 20), C / 2 + r.uniform(-20, 20), a, ln, r.uniform(-.6, .6))
        c.line(pts, 5, TWIG)
        for i in range(count):
            u = r.uniform(.05, 1); k = min(8, int(u * 8)); x, y = pts[k]
            items.append((r.random(), x + r.uniform(-30, 30), y + r.uniform(-30, 30), a + r.uniform(-1.8, 1.8)))
    items.sort()
    for z, x, y, a in items:
        ln = L * r.uniform(.7, 1.2)
        # keep inside the cell
        ex, ey = x + math.sin(a) * ln - C / 2, y - math.cos(a) * ln - C / 2
        if math.hypot(ex, ey) > C / 2 - 10: a = math.atan2(C / 2 - x, y - C / 2) + r.uniform(-1.3, 1.3)
        c.put(r.choice(sps), x, y, a, ln, (.55 + .6 * z) * r.uniform(1 - var / 2, 1 + var / 2), wide, r.uniform(-.12, .15))
    return c.im


def conifer(seed, base, tip, dense=1.0):
    c = Cell(seed); r = c.r
    def needles(pts, L, k):
        n = len(pts) - 1
        for i in range(int(n * 7 * dense)):
            u = r.random(); f = u * n; j = min(n - 1, int(f)); t = f - j
            x = pts[j][0] + (pts[j + 1][0] - pts[j][0]) * t; y = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * t
            a = math.atan2(pts[j + 1][0] - pts[j][0], -(pts[j + 1][1] - pts[j][1]))
            for sg in (-1, 1):
                b = a + sg * r.uniform(.5, 1.1); l = L * (1 - .5 * u) * r.uniform(.7, 1.2)
                v = r.uniform(.75, 1.25) * k
                c.blade(curve(x, y, b, l, -sg * .3, 3), 3.2, tuple(q * v * .7 for q in base), tuple(min(255, q * v) for q in tip), lambda u: 1 - u * .8)
    main = curve(C / 2, C - 6, 0, C - 30, .1, 12); c.line(main, 8, TWIG)
    for i in range(11):
        u = .08 + i * .08; x, y = main[int(u * 12)]
        for sg in (-1, 1):
            ln = 215 * math.sin(math.pi * (u * .75 + .25)) * r.uniform(.8, 1.05) + 20
            pts = curve(x, y, sg * 1.05, ln, -sg * .5, 6); c.line(pts, 4, TWIG); needles(pts, 30, r.uniform(.8, 1.1))
            for q in (2, 4):
                if ln > 90: needles(curve(*pts[q], sg * 1.05 + (q - 3) * .6, ln * .35, 0, 3), 22, 1)
    needles(main, 32, 1.1)
    return c.im


def fern(seed, base, tip):
    c = Cell(seed); r = c.r
    main = curve(C / 2 - 10, C - 4, .0, C - 20, .12, 30); c.line(main, 7, (80, 90, 40))
    for i in range(3, 30):
        u = i / 30; x, y = main[i]; L = 150 * math.sin(math.pi * (u * .9 + .08)) ** .8 + 10
        for sg in (-1, 1):
            pts = curve(x, y, sg * (1.25 - u * .5), L, -sg * .35, 10); v = r.uniform(.85, 1.15)
            c0 = tuple(q * v for q in base); c1 = tuple(min(255, q * v) for q in tip)
            c.blade(pts, 9, c0, c1)
            for j in range(1, 9):
                for s2 in (-1, 1): c.blade(curve(*pts[j], sg * 1.1 + s2 * .9, 16 * (1 - j / 11), 0, 2), 5, c0, c1)
    return c.im


def grass(seed, sps, n, H, spread=150, lean=.5, base=(62, 92, 30), tip=(128, 150, 58), even=False):
    c = Cell(seed); r = c.r
    for i in range(n):
        x = r.uniform(-spread, spread) if even else max(-spread, min(spread, r.gauss(0, spread * .55))); z = i / n
        L = H * r.uniform(.45, 1) * (1 if even else 1 - abs(x) / spread * .4)
        v = (.7 + .4 * z) * r.uniform(.85, 1.15); w = r.uniform(-.12, .15)
        c0 = tuple(q * v for q in base); c1 = (min(255, tip[0] * v * (1 + w)), min(255, tip[1] * v), tip[2] * v)
        ang = (0 if even else x / spread * lean) + r.uniform(-.25, .25)
        c.blade(curve(C / 2 + x, C + 2, ang, L, r.uniform(-.7, .7) + ang, 7), r.uniform(5, 9), c0, c1, lambda u: (1 - u ** 1.6) * .95 + .05)
    return c.im


def shade_up(im, lo=.45):
    a = np.asarray(im, np.float32); g = np.linspace(1.1, lo, C)[:, None, None]; a[..., :3] *= g
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def flower(c, x, y, R, col, mid=(230, 170, 40), n=6):
    d = ImageDraw.Draw(c.im); o = c.r.uniform(0, 6)
    for i in range(n):
        a = o + i * 6.283 / n; px, py = x + math.cos(a) * R * .55, y + math.sin(a) * R * .55; q = R * .45
        k = .85 + .15 * math.sin(a)
        d.ellipse([px - q, py - q, px + q, py + q], fill=tuple(int(v * k) for v in col) + (255,))
    q = R * .3; d.ellipse([x - q, y - q, x + q, y + q], fill=mid + (255,))


def flowers(seed, sps, cols, kind='daisy'):
    c = Cell(seed); r = c.r
    c.im.alpha_composite(grass(seed, sps, 50, 280, 170))
    heads = sorted([(r.uniform(90, 330), C / 2 + r.uniform(-170, 170)) for _ in range(13)], reverse=True)
    for y, x in heads:
        bx = C / 2 + (x - C / 2) * .5; col = r.choice(cols)
        c.line([(bx, C), ((bx + x) / 2, (C + y) / 2), (x, y)], 5, (70, 100, 35))
        if kind == 'daisy': flower(c, x, y, r.uniform(16, 24), col)
        else:
            d = ImageDraw.Draw(c.im)
            for k in range(12):
                u = k / 12; w = 20 * (1 - u * .8); yy = y + 90 - k * 11
                for sg in (-1, 1):
                    v = r.uniform(.75, 1.15); d.ellipse([x + sg * w * .5 - 9, yy - 8, x + sg * w * .5 + 9, yy + 8], fill=tuple(int(min(255, q * v)) for q in col) + (255,))
    return shade_up(c.im, .8)


def broad(seed, sps):
    c = Cell(seed); r = c.r
    for i in range(15):
        a = -1.2 + 2.4 * ((i * 7) % 15) / 14 + r.uniform(-.1, .1); ln = r.uniform(60, 230)
        pts = curve(C / 2, C - 4, a, ln, a * .3); c.line(pts, 7, (70, 95, 40))
        c.put(r.choice(sps), *pts[-1], a * 1.3, r.uniform(120, 170), .6 + .5 * i / 15, 1, r.uniform(-.1, .1))
    return c.im


def willow(seed, sps):
    c = Cell(seed); r = c.r
    for i in range(16):
        x = 60 + i * 26 + r.uniform(-10, 10); L = r.uniform(280, 490)
        pts = curve(x, 4, math.pi + r.uniform(-.08, .08), L, r.uniform(-.2, .2), 24); c.line(pts, 3, (110, 90, 40))
        for k in range(1, 25):
            sg = 1 if k % 2 else -1
            c.put(r.choice(sps), *pts[k], math.pi + sg * r.uniform(.2, .6), r.uniform(45, 70), r.uniform(.7, 1.15), .45, r.uniform(-.1, .15))
    return c.im


def ivy(seed, sps):
    c = Cell(seed); r = c.r
    for i in range(7):
        x = 90 + i * 55; pts = curve(x, 6, math.pi + r.uniform(-.3, .3), r.uniform(250, 470), r.uniform(-.8, .8), 14); c.line(pts, 4, TWIG)
        for k in range(1, 15):
            c.put(r.choice(sps), *pts[k], math.pi + r.choice((-1, 1)) * r.uniform(.4, 1.6), r.uniform(55, 85) * (1 - k / 30), r.uniform(.65, 1.15))
    return c.im


def reeds(seed, sps):
    c = Cell(seed); r = c.r
    c.im.alpha_composite(grass(seed, sps, 50, 490, 130, .3))
    d = ImageDraw.Draw(c.im)
    for i in range(6):
        x = C / 2 + r.uniform(-130, 130); y = r.uniform(40, 150); d.line([(C / 2 + (x - C / 2) * .5, C), (x, y)], fill=(90, 100, 45, 255), width=5)
        d.rounded_rectangle([x - 9, y + 20, x + 9, y + 90], 8, fill=(95, 60, 35, 255))
    return shade_up(c.im, .7)


def straw(seed):
    c = Cell(seed); r = c.r
    for i in range(160):
        x = C / 2 + r.uniform(-200, 200); v = r.uniform(.7, 1.15)
        c.blade(curve(x, C - 2, (x - C / 2) / 300 + r.uniform(-.5, .5), r.uniform(120, 330), r.uniform(-.8, .8), 5), 3.5, (120 * v, 90 * v, 45 * v), (min(255, 225 * v), 190 * v, 110 * v), lambda u: 1 - u * .5)
    return c.im


def bleed(im):
    """Fill transparent texels with nearby colour so mips have no dark fringe."""
    a = np.asarray(im, np.float32) / 255; w = (a[..., 3] > .3).astype(np.float32); c = a[..., :3] * w[..., None]
    out = a[..., :3].copy(); have = w.copy()
    for s in (2, 6, 16, 48):
        W = ndimage.gaussian_filter(w, s); Cc = np.dstack([ndimage.gaussian_filter(c[..., k], s) for k in range(3)])
        m = (have < .5) & (W > .01); out[m] = Cc[m] / W[m, None]; have[m] = 1
    out[have < .5] = c.sum((0, 1)) / max(w.sum(), 1)
    return img(np.dstack([out, a[..., 3]]))


def build():
    oak = [recolor(s, (.31, .39, .14), 1.2) for s in sprites('LeafSet026', -90)]
    beech = [recolor(s, (.32, .41, .14), 1.2) for s in sprites('LeafSet009', 0)]
    iv = [recolor(s, (.22, .36, .12), 1.2) for s in sprites('LeafSet029', -90)[:7]]
    G = g2 = None
    gold = [recolor(s, (.56, .47, .17)) for s in beech[:3]]
    cells = {
        'oak': cluster(1, oak, 92, 24, 14, 205, 1.6),
        'beech': cluster(2, beech, 66, 26, 14, 210),
        'small': cluster(3, beech, 50, 36, 14, 215),
        'pine': conifer(4, (40, 62, 34), (92, 116, 60), 1.5),
        'fern': fern(5, (50, 85, 28), (120, 150, 50)),
        'grass': grass(6, G, 130, 440, 190, .4),
        'tuft': grass(7, G, 260, 330, 250, even=True),
        'broad': broad(8, beech),
        'daisy': flowers(9, G, [(245, 242, 230), (250, 215, 70), (245, 242, 230)]),
        'lupin': flowers(10, G, [(120, 105, 165), (150, 125, 175), (105, 110, 165)], 'spike'),
        'willow': willow(11, gold),
        'ivy': ivy(12, iv),
        'reeds': reeds(13, g2),
        'straw': straw(14),
        'bloom': None,
        'cypress': conifer(16, (36, 58, 30), (80, 105, 50), 1.4),
    }
    c = Cell(15); c.im.alpha_composite(cluster(15, beech, 70, 10, 12, 200))
    for i in range(26):
        a = c.r.uniform(0, 6.28); d = c.r.uniform(0, 190); flower(c, C / 2 + math.cos(a) * d, C / 2 + math.sin(a) * d, c.r.uniform(14, 22), c.r.choice([(235, 120, 150), (245, 235, 235), (220, 70, 90)]))
    cells['bloom'] = c.im
    A = Image.new('RGBA', (CELL * 4, CELL * 4)); table = {}
    for i, (k, im) in enumerate(cells.items()):
        x, y = i % 4, i // 4
        A.paste(bleed(im).resize((CELL, CELL), Image.LANCZOS), (x * CELL, y * CELL))
        e = 3 / (CELL * 4)
        # u0, v0 (bottom), u1, v1 (top) with v up
        table[k] = [round(x / 4 + e, 4), round(1 - (y + 1) / 4 + e, 4), round((x + 1) / 4 - e, 4), round(1 - y / 4 - e, 4)]
    print('leaves', save(A, 'tex/leaves', 82) // 1024, 'KB')
    return table


if __name__ == '__main__':
    t = build()
    open(f'{HERE}/leaves.json', 'w').write(json.dumps(t))
    im = Image.open(f'{OUT}/tex/leaves.webp'); bg = Image.new('RGBA', im.size, (150, 170, 200, 255)); bg.alpha_composite(im); bg.convert('RGB').save('/tmp/tex/atlas.jpg')
