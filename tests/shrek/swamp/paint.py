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


if __name__ == '__main__':
    for k, f in JOBS.items():
        if len(sys.argv) < 2 or k in sys.argv[1:]:
            R.seed(k); f(); print('painted', k)
