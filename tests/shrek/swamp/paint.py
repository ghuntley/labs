"""Textures painted for the polished swamp sets.  python3 tests/shrek/swamp/paint.py [name...]  (Pillow, numpy)"""
import os, sys, math, random
sys.path.insert(0, '/tmp/py')
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops
import numpy as np

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..', 'games', 'shrek', 'assets', 'swamp', 'tex')
FONTS = os.environ.get('FONTS', '/tmp/fonts')
os.makedirs(OUT, exist_ok=True)
R = random.Random(11)
JOBS = {}


def job(f): JOBS[f.__name__] = f; return f


def save(im, name, q=86):
    im.save(os.path.join(OUT, name + '.webp'), quality=q, method=6)


def bleed(im):
    """Fill transparent texels with nearby colour so mips keep clean edges."""
    a = np.asarray(im).astype(np.float32); m = (a[..., 3] > 90).astype(np.float32)
    avg = a[m > 0][:, :3].mean(0)
    out = np.zeros_like(a[..., :3]) + avg
    for r in (24, 8, 3):
        w = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255
        c = np.stack([np.asarray(Image.fromarray((a[..., i] * m).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(np.float32) for i in range(3)], -1)
        k = np.clip(w * 4, 0, 1)[..., None]
        out = out * (1 - k) + np.clip(c / np.maximum(w, 1e-3)[..., None], 0, 255) * k
    a[..., :3] = np.where(m[..., None] > 0, a[..., :3], out)
    return Image.fromarray(a.astype(np.uint8))


def noise(n, cells, seed=0, m=None):
    """Tileable value noise in 0..1."""
    m = m or n; g = np.random.default_rng(seed).random((cells, cells)).astype(np.float32)
    big = np.tile(g, (3, 3)); im = Image.fromarray(big, 'F').resize((n * 3, m * 3), Image.BICUBIC)
    return np.asarray(im)[m:2 * m, n:2 * n]


def fbm(n, cells=4, oct=5, seed=0, m=None):
    s = sum(noise(n, cells << i, seed + i, m) * .5 ** i for i in range(oct)); s = s - s.min(); return s / s.max()


def normal(h, k=4.0):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    l = np.sqrt(dx * dx + dy * dy + 1)
    return Image.fromarray((np.stack([-dx / l, dy / l, 1 / l], -1) * 127.5 + 127.5).astype(np.uint8))


def blade(d, x, y, L, w, a, curl, c0, c1, seg=14, wave=0.0):
    """One tapered blade from (x, y) heading a (0 = up), shaded root to tip."""
    ph = R.uniform(0, 6); pts = []
    for i in range(seg + 1):
        t = i / seg; h = a + curl * t * t + wave * math.sin(t * 7 + ph)
        pts.append((x, y, h, w * (1 - t ** 1.7) * (.7 + .3 * math.sin(min(1, t * 3) * 1.57))))
        x += math.sin(h) * L / seg; y -= math.cos(h) * L / seg
    for i in range(seg):
        (x0, y0, h0, w0), (x1, y1, h1, w1) = pts[i], pts[i + 1]; t = i / seg
        c = tuple(int(c0[k] + (c1[k] - c0[k]) * t ** .8) for k in range(3)) + (255,)
        nx0, ny0, nx1, ny1 = math.cos(h0) * w0, math.sin(h0) * w0, math.cos(h1) * w1, math.sin(h1) * w1
        d.polygon([(x0 - nx0, y0 - ny0), (x0 + nx0, y0 + ny0), (x1 + nx1, y1 + ny1), (x1 - nx1, y1 - ny1)], fill=c)
        if w0 > 3: d.polygon([(x0, y0), (x0 + nx0, y0 + ny0), (x1 + nx1, y1 + ny1), (x1, y1)], fill=tuple(int(v * .8) for v in c[:3]) + (255,))


def jitc(c, k=1.0, j=12): return tuple(max(0, min(255, v * k + R.uniform(-j, j))) for v in c)


@job
def shag():
    """2 x 2: two locks of long combed grass, a fountain tussock, and hanging beard moss (root at the bottom)."""
    S = 1024; sheet = Image.new('RGBA', (S * 2, S * 2))
    root, mid, tip = (52, 74, 22), (104, 134, 40), (158, 172, 70)
    for n in range(3):
        im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
        N = 95 if n < 2 else 110
        for i in range(N):
            k = .6 + .45 * i / N
            if n < 2:
                x = R.gauss(S / 2, S * .13); x = max(140, min(S - 140, x)); o = (x - S / 2) / (S / 2)
                L = S * R.uniform(.5, .95) * (1 - abs(o) * .5); a = o * .45 + R.uniform(-.12, .12); curl = (.4 if n == 0 else -.3) * R.uniform(.2, 1.3) + o * .5
                y0 = S - R.uniform(0, 60) - abs(o) * 160
            else:
                x = R.gauss(S / 2, S * .07); o = R.uniform(-1, 1); L = S * R.uniform(.6, 1.0) * (1 - abs(o) * .3); a = o * .35; curl = o * 1.1; y0 = S + 5
            dry = R.random() < .1
            t = (176, 160, 84) if dry else jitc(tip if R.random() < .6 else mid, 1.1)
            blade(d, x, y0, L, R.uniform(5, 9), a, curl, jitc(root, k), jitc(t, k), wave=.1)
        sheet.paste(im, ((n % 2) * S, (n // 2) * S))
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for i in range(110):
        x = R.gauss(S / 2, S * .2); x = max(60, min(S - 60, x)); o = abs(x - S / 2) / (S / 2)
        L = S * R.uniform(.35, .98) * (1 - o * .6); k = R.uniform(.6, 1.1); ph = R.uniform(0, 6); dr = R.uniform(-80, 80)
        c = tuple(int(v) for v in jitc((104, 122, 76), k)) + (255,)
        pts = [(x + math.sin(t * 6 + ph) * 18 + dr * t, S - t * L) for t in np.linspace(0, 1, 40)]
        d.line(pts, fill=c, width=R.randint(4, 8))
        for j, (px, py) in enumerate(pts):
            for _ in range(4):
                l = R.uniform(15, 60) * (1 - j / 55); an = R.uniform(-1.2, 1.2)
                ex, ey = px + math.sin(an) * l, py - math.cos(an) * l
                d.line([(px, py), ((px + ex) / 2 + R.uniform(-8, 8), (py + ey) / 2), (ex, ey)], fill=c, width=4)
    sheet.paste(im, (S, S))
    save(bleed(sheet.resize((1024, 1024), Image.LANCZOS)), 'shag')



def font(name, size): return ImageFont.truetype(os.path.join(FONTS, name), int(size))


def scrawl(im, text, cx, cy, size, col, width=None, name='CaveatBrush-Regular.ttf', wob=1.0, stroke=0):
    """Hand-lettered line, each glyph a little off."""
    f = font(name, size); d = ImageDraw.Draw(im)
    adv = [d.textlength(c, font=f) for c in text]; W = sum(adv)
    if width and W > width: return scrawl(im, text, cx, cy, size * width / W, col, None, name, wob, stroke)
    x = cx - W / 2
    for c, a in zip(text, adv):
        g = Image.new('RGBA', (int(size * 2), int(size * 2))); gd = ImageDraw.Draw(g)
        gd.text((size, size), c, font=f, fill=col, anchor='mm', stroke_width=stroke, stroke_fill=col)
        g = g.rotate(R.uniform(-7, 7) * wob, Image.BICUBIC)
        im.alpha_composite(g, (int(x + a / 2 - size), int(cy - size + R.uniform(-.05, .05) * size * wob))) if x + a / 2 - size >= 0 and cy - size * 1.1 >= 0 else im.paste(g, (int(x + a / 2 - size), int(cy - size)), g)
        x += a


def worn(im, amt=.25, seed=1):
    """Scuff paint so the grain shows through."""
    a = np.asarray(im).astype(np.float32); h, w = a.shape[:2]
    n = fbm(w, 8, 5, seed, h); streak = np.asarray(Image.fromarray(noise(w, 64, seed + 9, h), 'F').resize((w, 8)).resize((w, h), Image.BICUBIC))
    k = np.clip((n * .6 + streak * .4 - amt) * 5, 0, 1)
    a[..., 3] *= k
    return Image.fromarray(a.astype(np.uint8))


def ogre_face(d, cx, cy, r):
    G, D, K = (112, 138, 48, 255), (78, 100, 34, 255), (48, 38, 22, 255)
    for s in (-1, 1):
        d.line([(cx + s * r * .6, cy - r * .5), (cx + s * r * 1.15, cy - r * .95)], fill=G, width=int(r * .22))
        d.ellipse([cx + s * r * 1.2 - r * .2, cy - r * 1.2, cx + s * r * 1.2 + r * .2, cy - r * .8], fill=G, outline=K, width=5)
        d.ellipse([cx + s * r * 1.2 - r * .09, cy - r * 1.09, cx + s * r * 1.2 + r * .09, cy - r * .91], fill=K)
    d.ellipse([cx - r, cy - r * .95, cx + r, cy + r * .9], fill=G, outline=K, width=7)
    d.ellipse([cx - r * 1.08, cy - r * .1, cx + r * 1.08, cy + r * .95], fill=G, outline=K, width=7)
    d.ellipse([cx - r * .95, cy - r * .5, cx + r * .95, cy + r * .6], fill=G)
    for s in (-1, 1):
        ex = cx + s * r * .38
        d.ellipse([ex - r * .2, cy - r * .42, ex + r * .2, cy - r * .1], fill=(240, 232, 200, 255), outline=K, width=5)
        d.ellipse([ex - r * .08, cy - r * .33, ex + r * .08, cy - r * .17], fill=K)
        d.line([(ex + s * r * .32, cy - r * .62), (ex - s * r * .28, cy - r * .36)], fill=(90, 50, 20, 255), width=int(r * .14))
    d.ellipse([cx - r * .2, cy - r * .2, cx + r * .2, cy + r * .08], fill=D, outline=K, width=4)
    d.chord([cx - r * .7, cy - r * .2, cx + r * .7, cy + r * .75], 10, 170, fill=(90, 20, 20, 255), outline=K, width=6)
    for i in range(7):
        x = cx - r * .55 + i * r * .183
        d.polygon([(x - r * .08, cy + r * .36), (x + r * .08, cy + r * .36), (x, cy + r * .52)], fill=(240, 232, 200, 255))
        if 0 < i < 6: d.polygon([(x - r * .07, cy + r * .68 - abs(i - 3) * r * .04), (x + r * .07, cy + r * .68 - abs(i - 3) * r * .04), (x, cy + r * .55)], fill=(240, 232, 200, 255))


@job
def signs():
    """4 x 2 cells of paint for Shrek's warning boards."""
    C = 512; sheet = Image.new('RGBA', (C * 4, C * 2))
    RED, WHITE, DARK = (150, 28, 24, 255), (236, 228, 208, 255), (48, 30, 18, 255)
    def cellim(): im = Image.new('RGBA', (C, C)); return im, ImageDraw.Draw(im)
    cells = []
    im, d = cellim(); scrawl(im, 'BEWARE', 256, 78, 130, RED, 440, stroke=3); ogre_face(d, 256, 272, 100); scrawl(im, 'OGRE', 256, 440, 140, RED, 420, stroke=3); cells.append(im)
    for (a, b, c) in (('KEEP', 'OUT', WHITE), ('STAY', 'OUT', WHITE), ('GO', 'AWAY', RED), ('TURN', 'BACK', WHITE), ('NO', 'ENTRY', DARK)):
        im, d = cellim(); scrawl(im, a, 256, 165, 230, c, 450, stroke=5); scrawl(im, b, 256, 360, 230, c, 450, stroke=5); cells.append(im)
    im, d = cellim(); ogre_face(d, 256, 280, 160); cells.append(im)
    im, d = cellim(); scrawl(im, 'DANGER', 256, 150, 170, RED, 460, stroke=4)
    d.ellipse([176, 240, 336, 390], fill=WHITE); d.rectangle([212, 370, 300, 430], fill=WHITE)
    for s in (-1, 1): d.ellipse([256 + s * 36 - 24, 290, 256 + s * 36 + 24, 340], fill=(0, 0, 0, 0)); d.line([(256 - 150, 330 + s * 110), (256 + 150, 330 - s * 110)], fill=WHITE, width=22)
    d.ellipse([176, 240, 336, 390], fill=WHITE); d.rectangle([212, 370, 300, 430], fill=WHITE)
    for s in (-1, 1): d.ellipse([256 + s * 36 - 24, 290, 256 + s * 36 + 24, 340], fill=DARK)
    for i in range(4): d.line([(228 + i * 19, 395), (228 + i * 19, 430)], fill=DARK, width=6)
    cells.append(im)
    for i, im in enumerate(cells): sheet.paste(worn(im, .12, i), ((i % 4) * C, (i // 4) * C))
    save(bleed(sheet.resize((1536, 768), Image.LANCZOS)), 'signs', 88)



@job
def keepout():
    """The sign Shrek paints on his easel."""
    C = 768; im = Image.new('RGBA', (C, C)); d = ImageDraw.Draw(im)
    RED = (156, 30, 24, 255)
    scrawl(im, 'KEEP', C / 2, 120, 210, RED, 620, stroke=5)
    ogre_face(d, C / 2, 405, 150)
    scrawl(im, 'OUT!', C / 2, 655, 210, RED, 600, stroke=5)
    for i in range(9):
        x = R.uniform(150, 620); y = R.choice([190, 720]); l = R.uniform(15, 40)
        d.line([(x, y), (x, y + l)], fill=RED, width=7); d.ellipse([x - 5, y + l - 5, x + 5, y + l + 5], fill=RED)
    save(bleed(worn(im, .06, 3)), 'keepout', 88)



@job
def mirror():
    """Old silvered glass with a soft reflected sky and glints."""
    N = 256; y, x = np.mgrid[0:N, 0:N] / N
    n = fbm(N, 4, 4, 5)
    top, bot = np.array([170, 200, 205.]), np.array([70, 95, 80.])
    c = top + (bot - top) * np.clip(y * 1.2 + (n - .5) * .5, 0, 1)[..., None]
    d = x + y * .7
    for o, w in ((.55, .06), (.75, .025), (1.25, .08)): c += (np.clip(1 - abs(d - o) / w, 0, 1) * 60)[..., None]
    edge = np.clip((np.hypot(x - .5, y - .5) - .3) * 3 + (n - .5), 0, 1)[..., None]
    c = c * (1 - edge * .6) + np.array([60, 50, 35.]) * edge * .6
    save(Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)), 'mirror')



def weave(N, k=1.0, seed=0, m=None):
    m = m or N; y, x = np.mgrid[0:m, 0:N]
    w = .5 + .25 * np.sin(x * 1.6) * np.sign(np.sin(y * .8)) + .25 * np.sin(y * 1.6) * np.sign(np.sin(x * .8 + 1.5))
    return w * k


def rgbf(a): return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


@job
def textiles():
    """2 x 2: braided oval rug, patchwork quilt, woven rug, striped blanket. With normals."""
    C = 512; y, x = np.mgrid[0:C, 0:C] / C
    cols = np.array([[112, 88, 64], [132, 116, 88], [98, 98, 76], [120, 100, 78], [100, 80, 66], [140, 128, 106], [96, 94, 92], [118, 104, 84]], float)
    out = np.zeros((C * 2, C * 2, 3)); H = np.zeros((C * 2, C * 2))
    # braided rug
    r = np.hypot(x - .5, y - .5) * 2; a = np.arctan2(y - .5, x - .5); band = r * 22; i = (band.astype(int) // 3 + (band.astype(int) % 7 == 0) * 2) % 8; f = band % 1
    braid = np.sin(a * (40 + i * 14) + f * 5) * .5 + .5
    h = np.sin(f * math.pi) * (.6 + .4 * braid)
    out[:C, :C] = cols[(i * 3) % 8] * (.7 + .35 * h)[..., None]; H[:C, :C] = h
    # quilt
    n = 6; q = np.zeros((C, C, 3)); hq = np.zeros((C, C)); s = C // n + 1
    for j in range(n):
        for k in range(n):
            y0, x0 = j * C // n, k * C // n; y1, x1 = (j + 1) * C // n, (k + 1) * C // n
            yy, xx = np.mgrid[y0:y1, x0:x1]; u = (xx - x0) / (x1 - x0); v = (yy - y0) / (y1 - y0)
            c = cols[R.randrange(8)] * R.uniform(.85, 1.15); kind = R.randrange(4)
            pat = [np.ones_like(u), .85 + .2 * (np.sin(u * 30) > 0), .85 + .2 * (((u * 6).astype(int) + (v * 6).astype(int)) % 2), .8 + .3 * (u > v)][kind]
            e = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v)); puff = np.clip(e * 6, 0, 1) ** .6
            st = ((abs(e - .07) < .012) & (((u + v) * 20).astype(int) % 2 == 0))
            q[y0:y1, x0:x1] = c * (pat * (.6 + .4 * puff))[..., None] + st[..., None] * 50; hq[y0:y1, x0:x1] = puff
    out[:C, C:] = q; H[:C, C:] = hq
    # woven rug with border and lozenges
    e = np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y))
    base = np.zeros((C, C, 3)) + cols[0]; base[e < .1] = cols[2]; base[(e > .1) & (e < .13)] = cols[5]; base[(e > .03) & (e < .07) & (((x + y) * 24).astype(int) % 2 == 0)] = cols[1]
    d = abs((x * 3) % 1 - .5) + abs((y * 4) % 1 - .5); inner = e > .15
    base[inner & (d < .38)] = cols[4]; base[inner & (d < .26)] = cols[1]; base[inner & (d < .12)] = cols[2]
    w = weave(C); out[C:, :C] = base * (.75 + .35 * w)[..., None]; H[C:, :C] = w * .6
    # striped blanket
    sb = (y * 14).astype(int); st = cols[(sb * 5 + sb // 3) % 8]; st = np.where(((y * 14) % 1 < .2)[..., None], cols[5] * .9, st)
    out[C:, C:] = st * (.75 + .35 * w)[..., None]; H[C:, C:] = w * .6
    g = fbm(C * 2, 6, 5, 21); g2 = fbm(C * 2, 24, 3, 31); out *= (.62 + .4 * g + .15 * g2)[..., None]
    save(rgbf(out), 'textiles', 85); save(normal(H, 2.0).resize((512, 512)), 'textiles_n', 80)


@job
def outlook():
    """What shows through the windows: night woods on the left, grey day on the right."""
    W, Hh = 256, 384
    sheet = Image.new('RGB', (W * 2, Hh))
    for k, (top, bot, tree, moon) in enumerate((((14, 24, 48), (50, 74, 110), (10, 16, 28), True), ((150, 162, 172), (196, 200, 198), (84, 96, 96), False))):
        y = np.linspace(0, 1, Hh)[:, None, None]; im = rgbf(np.zeros((Hh, W, 3)) + top + (np.array(bot) - np.array(top)) * y); d = ImageDraw.Draw(im)
        if moon:
            for _ in range(40): d.point((R.randrange(W), R.randrange(Hh // 2)), fill=(200, 210, 240))
            d.ellipse([150, 70, 200, 120], fill=(220, 228, 240))
        for layer in range(3):
            c = tuple(int(lerp_(b, t, .4 + layer * .3)) for b, t in zip(bot, tree))
            for _ in range(7 - layer * 2):
                x0 = R.uniform(0, W); w0 = R.uniform(6, 14) * (1 + layer * .7)
                d.polygon([(x0 - w0, Hh), (x0 - w0 * .5, 0), (x0 + w0 * .5, 0), (x0 + w0, Hh)], fill=c)
                for _ in range(4):
                    cx, cy, r = x0 + R.uniform(-60, 60), R.uniform(0, 90), R.uniform(30, 60); d.ellipse([cx - r, cy - r * .6, cx + r, cy + r * .6], fill=c)
            d.rectangle([0, Hh - 70 + layer * 20, W, Hh], fill=c)
        sheet.paste(im.filter(ImageFilter.GaussianBlur(2.5)), (k * W, 0))
    save(sheet, 'outlook')


def lerp_(a, b, t): return a + (b - a) * t



@job
def drape():
    """Tileable heavy curtain cloth: madder red with an ochre lozenge and leaf repeat, worn and woven."""
    N = 512; y, x = np.mgrid[0:N, 0:N] / N
    red, deep, ochre = np.array([128, 34, 22.]), np.array([78, 20, 14.]), np.array([176, 112, 52.])
    c = np.zeros((N, N, 3)) + red; h = np.zeros((N, N))
    # vertical stripes
    u = (x * 4) % 1
    c[(u < .06) | ((u > .1) & (u < .13))] = deep
    # staggered medallions
    col = (x * 4).astype(int); v = (y * 3 + (col % 2) * .5) % 1; mu = (u - .56) / .4; mv = (v - .5) / .42
    d = abs(mu) + abs(mv)
    for lo, hi, cc, hh in ((.8, 1.0, ochre, .8), (.62, .8, deep, .3), (.0, .62, ochre * .8, .6), (.0, .3, deep, .4)):
        m = (d >= lo) & (d < hi); c[m] = cc; h[m] = hh
    # little leaves between
    v2 = (y * 3 + (col % 2) * .5 + .5) % 1; lu = (u - .56) / .3; lv = (v2 - .5) / .2
    leaf = (abs(lu) ** 1.5 + abs(lv) * 1.2 < .5) & (abs(lu) > .08); c[leaf] = ochre * .7; h[leaf] = .5
    w = weave(N); g = fbm(N, 4, 5, 41); g2 = fbm(N, 32, 3, 43)
    c *= (.7 + .3 * w + .25 * (g - .5) + .15 * (g2 - .5))[..., None]
    save(rgbf(c), 'drape', 85); save(normal(h * .5 + w * .5, 2.0).resize((256, 256)), 'drape_n', 80)


@job
def shade():
    """Pierced hide lampshade, glowing from within."""
    W, Hh = 512, 256; y, x = np.mgrid[0:Hh, 0:W] / np.array([Hh, W])[:, None, None]
    g = fbm(W, 6, 5, 51, Hh)
    glow_ = np.exp(-((y - .55) / .4) ** 2)
    base = np.array([255, 150, 60.]) * (.35 + .5 * glow_ + .3 * (g - .5))[..., None]
    u = (x * 12) % 1 - .5; v = (y * 4) % 1 - .5; row = (y * 4).astype(int)
    u = ((x * 12 + (row % 2) * .5) % 1) - .5
    hole = (abs(u) + abs(v) * .8) < .22
    base[hole] = [255, 225, 160]
    band = (y < .08) | (y > .92) | (abs(y - .5) < .02); base[band] *= .35
    save(rgbf(base).filter(ImageFilter.GaussianBlur(.8)), 'shade', 85)



@job
def notice():
    """The bounty notice the mob drops: a woodcut of fairy-tale folk on creased paper."""
    W, H = 768, 1024
    y, x = np.mgrid[0:H, 0:W] / np.array([H, W])[:, None, None]
    g = fbm(W, 4, 6, 61, H); fine = fbm(W, 48, 3, 67, H)
    edge = np.minimum(np.minimum(x, 1 - x) * 1.0, np.minimum(y, 1 - y) * 1.33)
    burn = np.clip(1 - edge * 9 + (g - .5) * .9, 0, 1)
    paper = np.array([226, 208, 168.]) * (.86 + .2 * g + .08 * (fine - .5))[..., None]
    paper = paper * (1 - burn[..., None] * .45) + np.array([120, 80, 40.]) * (burn[..., None] * .25)
    # folds
    fold = np.exp(-((x - .5) / .006) ** 2) + np.exp(-((y - .36) / .005) ** 2) + np.exp(-((y - .7) / .005) ** 2)
    paper *= (1 - .12 * np.clip(fold, 0, 1))[..., None]
    ink = Image.new('L', (W, H)); d = ImageDraw.Draw(ink)
    red = Image.new('L', (W, H)); rd = ImageDraw.Draw(red)
    F = 'IMFeENrm28P.ttf'
    def line(dd, t, cy, size, width=600, name=F, stroke=2):
        f = font(name, size); w = dd.textlength(t, font=f)
        if w > width: f = font(name, size * width / w)
        dd.text((W / 2, cy), t, font=f, fill=255, anchor='mm', stroke_width=stroke, stroke_fill=255)
    d.rectangle([44, 44, W - 44, H - 44], outline=255, width=8); d.rectangle([62, 62, W - 62, H - 62], outline=255, width=3)
    for cx, cy in ((62, 62), (W - 62, 62), (62, H - 62), (W - 62, H - 62)): d.polygon([(cx, cy - 18), (cx + 18, cy), (cx, cy + 18), (cx - 18, cy)], fill=255)
    line(d, 'WANTED', 150, 150, 590, stroke=4)
    line(d, 'by order of the Lord of DuLoc', 238, 44, 520, 'IMFeENit28P.ttf', 0)
    # woodcut panel
    X0, Y0, X1, Y1 = 130, 280, W - 130, 640
    pan = Image.new('L', (X1 - X0, Y1 - Y0)); p = ImageDraw.Draw(pan); PW, PH = pan.size
    for i in range(0, PH, 11):
        p.line([(0, i), (PW, i + R.uniform(-3, 3))], fill=150, width=3)
    def shape(pts, fill=0, w=7): p.polygon(pts, fill=fill); p.line(pts + [pts[0]], fill=255, width=w, joint='curve')
    def oval(cx, cy, rx, ry, fill=0, w=7): p.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], fill=fill, outline=255, width=w)
    def hatch(cx, cy, rx, ry, n=7):
        for i in range(n):
            t = (i + .5) / n; yy = cy - ry * .7 + t * ry * 1.4; ww = rx * math.sqrt(max(0, 1 - ((yy - cy) / ry) ** 2))
            p.line([(cx + ww * .45, yy), (cx + ww * .92, yy - 8)], fill=255, width=3)
    # witch in the middle
    cx = PW / 2
    shape([(cx - 110, PH + 10), (cx - 60, 250), (cx + 60, 250), (cx + 110, PH + 10)], 200)
    oval(cx, 200, 52, 62); hatch(cx, 200, 52, 62)
    shape([(cx - 4, 190), (cx + 40, 222), (cx - 2, 224)], 0, 5)
    for s in (-1, 1): p.ellipse([cx + s * 20 - 7, 184, cx + s * 20 + 7, 198], fill=255)
    p.arc([cx - 25, 215, cx + 25, 245], 20, 160, fill=255, width=5)
    oval(cx, 152, 120, 20, 255)
    shape([(cx - 58, 150), (cx + 58, 150), (cx + 18, 70), (cx + 50, 18), (cx - 12, 52)], 255)
    p.line([(cx - 52, 136), (cx + 52, 136)], fill=0, width=10)
    # pig on the left
    px, py = 105, 270
    for s in (-1, 1): shape([(px + s * 30, py - 50), (px + s * 78, py - 88), (px + s * 70, py - 20)])
    oval(px, py, 80, 72); hatch(px, py, 80, 72)
    oval(px, py + 18, 34, 25)
    for s in (-1, 1): p.ellipse([px + s * 12 - 6, py + 8, px + s * 12 + 6, py + 28], fill=255); p.ellipse([px + s * 30 - 7, py - 30, px + s * 30 + 7, py - 14], fill=255)
    # long-nosed puppet on the right
    qx, qy = PW - 100, 250
    shape([(qx - 60, PH + 10), (qx - 40, qy + 50), (qx + 40, qy + 50), (qx + 60, PH + 10)], 0)
    for i in range(3): p.ellipse([qx - 7, qy + 70 + i * 22, qx + 7, qy + 84 + i * 22], fill=255)
    oval(qx, qy, 55, 58); hatch(qx, qy, 55, 58)
    shape([(qx - 62, qy - 22), (qx + 62, qy - 22), (qx + 30, qy - 80), (qx - 30, qy - 80)], 255)
    shape([(qx + 20, qy - 70), (qx + 80, qy - 130), (qx + 50, qy - 70)], 0, 5)
    for s in (-1, 1): oval(qx + s * 20, qy - 2, 11, 13, 0, 4); p.ellipse([qx + s * 20 - 4, qy - 6, qx + s * 20 + 4, qy + 4], fill=255)
    shape([(qx + 5, qy + 12), (qx - 110, qy + 22), (qx + 5, qy + 28)], 0, 5)
    p.arc([qx - 20, qy + 25, qx + 20, qy + 45], 10, 170, fill=255, width=5)
    ink.paste(pan, (X0, Y0)); d.rectangle([X0, Y0, X1, Y1], outline=255, width=8)
    line(d, 'FAIRY TALE', 712, 100, 580, stroke=3)
    line(d, 'CREATURES', 800, 100, 580, stroke=3)
    line(rd, 'REWARD', 898, 110, 480, stroke=4)
    for s in (-1, 1):
        cx, cy = W / 2 + s * 262, 902; d.polygon([(cx, cy - 20), (cx + 14, cy), (cx, cy + 20), (cx - 14, cy)], fill=255)
    wear = np.clip((fbm(W, 16, 4, 71, H) - .1) * 5, .7, 1) * (.88 + .15 * fine)
    a = np.asarray(ink.filter(ImageFilter.GaussianBlur(.9))).astype(np.float32)[..., None] / 255 * wear[..., None] * .92
    b = np.asarray(red.filter(ImageFilter.GaussianBlur(.9))).astype(np.float32)[..., None] / 255 * wear[..., None] * .92
    out = paper * (1 - a) + np.array([38, 28, 22.]) * a
    out = out * (1 - b) + np.array([150, 32, 26.]) * b
    # a muddy thumbprint
    for cx, cy in ((.1, .66),):
        r = np.sqrt(((x - cx) * 1.0) ** 2 + ((y - cy) * 1.33 * .8) ** 2)
        m = np.clip(1 - r / .12, 0, 1) * np.clip(fine * 1.6 - .3, 0, 1) * g
        out *= (1 - .5 * m)[..., None]
    save(rgbf(out), 'notice', 86)
    crease = np.abs(fbm(W, 6, 4, 77, H) - .5) * 2
    save(normal((crease * 3 + fold * 1.5 + fine * .6 - a[..., 0] * .4).astype(np.float32), 3.0).resize((384, 512)), 'notice_n', 80)



@job
def canvas():
    """Tileable weathered tent canvas, about 2.5 m across: scanned linen, felled seams, stitched patches and grime."""
    from scans import scan, detail
    N = 1024; y, x = np.mgrid[0:N, 0:N] / N
    weave_ = detail(scan('rough_linen', 'diff', N, 4)); h = scan('rough_linen', 'disp', N, 4)
    g = fbm(N, 3, 6, 41); g2 = fbm(N, 4, 3, 47)
    streak = np.asarray(Image.fromarray(noise(N, 48, 7), 'F').resize((N, 6)).resize((N, N), Image.BICUBIC))
    base = np.array([214, 196, 160.])
    v = (.55 + .45 * weave_) * (.84 + .22 * g) * (1 - .22 * np.clip(streak - .45, 0, 1) * 2)
    c = base * v[..., None]
    # water stains with darker tide lines
    stain = np.clip((g2 - .5) * 3, 0, 1); tide = np.exp(-((g2 - .6) / .03) ** 2)
    c *= (1 - .14 * stain - .05 * tide)[..., None] * np.array([1, .97, .92]) + (1 - stain)[..., None] * np.array([0, .03, .08])
    H = h * .5
    # felled seams between bolts
    for s0 in (.0, .5):
        d = np.minimum(abs(x - s0), 1 - abs(x - s0))
        band = d < .012; c[band] *= .86; H = H + band * .8
        c[abs(d - .012) < .002] *= .6
        st = (abs(d - .007) < .0015) & ((y * 90) % 1 < .6); c[st] = [120, 100, 76]; H = H + st * .5
    # creases
    cr = np.abs(fbm(N, 5, 3, 53) - .5); H = H + (1 - np.clip(cr * 12, 0, 1)) * .9
    # patches of other cloth
    im = rgbf(c); d = ImageDraw.Draw(im); hm = Image.fromarray(np.zeros((N, N), np.uint8)); hd = ImageDraw.Draw(hm)
    for i, (px, py) in enumerate(((150, 180), (660, 640))):
        px += R.randrange(60); py += R.randrange(40); w, hh = R.randrange(110, 200), R.randrange(90, 170)
        col = [(176, 152, 116), (168, 140, 108)][i]
        q = [(px + R.uniform(-8, 8), py + R.uniform(-8, 8)), (px + w + R.uniform(-8, 8), py + R.uniform(-8, 8)), (px + w + R.uniform(-8, 8), py + hh + R.uniform(-8, 8)), (px + R.uniform(-8, 8), py + hh + R.uniform(-8, 8))]
        m = Image.new('L', (N, N)); ImageDraw.Draw(m).polygon(q, fill=255)
        sh = np.roll(np.roll(weave_, 97 * i, 0), 53 * i, 1)
        patch_ = rgbf(np.array(col, float) * ((.5 + .5 * sh) * (.8 + .3 * g))[..., None])
        im.paste(Image.new('RGB', (N, N), (70, 56, 40)), (3, 4), m.filter(ImageFilter.GaussianBlur(3)).point(lambda t: t * .6))
        im.paste(patch_, (0, 0), m); hd.polygon(q, fill=255); d = ImageDraw.Draw(im)
        for a, b in zip(q, q[1:] + q[:1]):
            L = math.hypot(b[0] - a[0], b[1] - a[1]); nx, ny = -(b[1] - a[1]) / L, (b[0] - a[0]) / L
            for k in range(int(L // 14)):
                t = (k + .5) * 14 / L; sx, sy = lerp_(a[0], b[0], t), lerp_(a[1], b[1], t)
                d.line([(sx - nx * 4, sy - ny * 4), (sx + nx * 4 + 2, sy + ny * 4)], fill=(96, 78, 58), width=2)
    H = H + np.asarray(hm.filter(ImageFilter.GaussianBlur(2))).astype(np.float32) / 255 * 1.2
    save(im, 'canvas', 84); save(normal(H.astype(np.float32), 2.2).resize((512, 512), Image.LANCZOS), 'canvas_n', 82)



@job
def eviction():
    """The pigs' eviction notice, sealed in red wax."""
    W, H = 576, 768
    y, x = np.mgrid[0:H, 0:W] / np.array([H, W])[:, None, None]
    g = fbm(W, 4, 6, 81, H); fine = fbm(W, 48, 3, 83, H)
    edge = np.minimum(np.minimum(x, 1 - x), np.minimum(y, 1 - y) * 1.33)
    burn = np.clip(1 - edge * 10 + (g - .5) * .8, 0, 1)
    paper = np.array([232, 220, 190.]) * (.88 + .16 * g + .06 * (fine - .5))[..., None]
    paper = paper * (1 - burn[..., None] * .4) + np.array([130, 90, 50.]) * (burn[..., None] * .2)
    fold = np.exp(-((y - .34) / .005) ** 2) + np.exp(-((y - .67) / .005) ** 2)
    paper *= (1 - .1 * np.clip(fold, 0, 1))[..., None]
    ink = Image.new('L', (W, H)); d = ImageDraw.Draw(ink); red = Image.new('L', (W, H)); rd = ImageDraw.Draw(red)
    F, I = 'IMFeENrm28P.ttf', 'IMFeENit28P.ttf'
    def line(dd, t, cy, size, width=470, name=F, stroke=1):
        f = font(name, size); w = dd.textlength(t, font=f)
        if w > width: f = font(name, size * width / w)
        dd.text((W / 2, cy), t, font=f, fill=255, anchor='mm', stroke_width=stroke, stroke_fill=255)
    d.rectangle([28, 28, W - 28, H - 28], outline=255, width=6); d.rectangle([40, 40, W - 40, H - 40], outline=255, width=2)
    line(d, 'By order of Lord Farquaad', 92, 40, 440, I, 0)
    line(rd, 'EVICTION', 180, 120, 470, F, 3)
    line(d, 'NOTICE', 275, 84, 400, F, 2)
    d.line([(90, 330), (W - 90, 330)], fill=255, width=4)
    line(d, 'Vacate these premises', 380, 46, 440, I, 0)
    line(d, 'at once.', 432, 50, 440, I, 1)
    for k, t in enumerate(('All houses of straw, sticks or bricks', 'are forfeit to the crown of DuLoc.', 'Tenants will report to the swamp', 'and remain there indefinitely.')):
        line(d, t, 492 + k * 30, 28, 420, F, 0)
    # a flourish of a signature
    pts = [(90 + i * 4, 660 + 22 * math.sin(i * .5) * (1 - i / 70) + 8 * math.sin(i * 1.7)) for i in range(60)]
    d.line(pts, fill=255, width=4, joint='curve')
    wear = np.clip((fbm(W, 16, 4, 87, H) - .1) * 5, .75, 1)
    a = np.asarray(ink.filter(ImageFilter.GaussianBlur(.7))).astype(np.float32)[..., None] / 255 * wear[..., None] * .92
    b = np.asarray(red.filter(ImageFilter.GaussianBlur(.7))).astype(np.float32)[..., None] / 255 * wear[..., None] * .95
    out = paper * (1 - a) + np.array([40, 30, 24.]) * a
    out = out * (1 - b) + np.array([160, 28, 24.]) * b
    # wax seal
    cx, cy = .76, .86; dx, dy = x - cx, (y - cy) * 1.333; r = np.sqrt(dx * dx + dy * dy); th = np.arctan2(dy, dx)
    seal = (r < .1 + .008 * np.sin(th * 9)).astype(np.float32)
    ring_ = np.exp(-((r - .07) / .008) ** 2)
    shade = .8 + .4 * (-dx - dy) * 5 - .3 * ring_
    out = out * (1 - seal[..., None]) + np.array([150, 24, 20.]) * (seal * np.clip(shade, .4, 1.3))[..., None]
    save(rgbf(out), 'eviction', 86)
    crease = np.abs(fbm(W, 6, 4, 89, H) - .5) * 2
    save(normal((crease * 2.5 + fold * 1.5 + fine * .5 + seal * 4 - ring_ * 2).astype(np.float32), 3.0).resize((288, 384)), 'eviction_n', 80)


@job
def hearthview():
    """The view in through Shrek's open door, taken from a render of the hut itself:
    node tests/shrek/swamp/look.mjs '{"name":"hearthview","set":"swamp-hut","variant":"guests","cast":"",
      "setup":"g.light(g.lightId,{vignette:0,exposure:1.8,ev:[0.6,1.2]})","steps":[{"wait":1.5,"cam":[0.3,1.5,1.5,0.5,1.6,-5,48]}]}'
      --size 768x960 --out /tmp/look"""
    src = os.environ.get('HEARTHVIEW', '/tmp/look/hearthview.jpg')
    if not os.path.exists(src): return
    W, H = 512, 640
    im = Image.open(src).convert('RGB').resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.1))
    a = np.asarray(im).astype(np.float32) / 255
    y, x = np.mgrid[0:H, 0:W] / np.array([H, W])[:, None, None]
    # firelight pools low in the middle and falls away into the corners
    pool = np.exp(-(((x - .52) / .5) ** 2 + ((y - .58) / .32) ** 2))
    a = a / (1 + a * .8) * 1.5
    a = a ** 1.15 * (.4 + .7 * pool)[..., None] * np.array([1.05, .98, .86])
    save(rgbf(a * 255), 'hearthview', 84)


if __name__ == '__main__':
    for k, f in JOBS.items():
        if len(sys.argv) < 2 or k in sys.argv[1:]:
            R.seed(k); f(); print('painted', k)
