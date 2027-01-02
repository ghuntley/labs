"""Paint the ship's monitor atlas and the builder's plaque.

    PYTHONPATH=/tmp/py python3 tests/the-matrix/training/screens.py     (numpy, scipy, pillow)

assets/training/screens.webp  4 x 4 cells, cell 0 at the bottom left. 0-3 falling code, 4-7 vitals, 8-15 instruments.
assets/training/plaque_c.webp, plaque_n.webp  cast lettering and its normal map.
"""
import math, os, random
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy import ndimage

OUT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/the-matrix/assets/training'))
FONTS = '/usr/share/fonts/truetype/dejavu/'
font = lambda n, s: ImageFont.truetype(FONTS + n, s)
MONO = lambda s: font('DejaVuSansMono.ttf', s)
S = 256
r = random.Random(7)
R = np.random.default_rng(7)


def glyph(d, x, y, s, col, w=2):
    """An invented half-width glyph on a 3 x 4 lattice."""
    P = lambda i, j: (x + i * s * .35, y + j * s / 3)
    for _ in range(r.randint(3, 5)):
        i, j = r.randrange(3), r.randrange(4)
        t = r.random()
        if t < .4: d.line([P(0, j), P(2, j)], fill=col, width=w)
        elif t < .75: d.line([P(i, j), P(i, min(3, j + r.randint(1, 3)))], fill=col, width=w)
        else: d.line([P(i, j), P(r.randrange(3), min(3, j + 2))], fill=col, width=w)


def code(c):
    """Tileable vertically, so the runtime can scroll it."""
    im = Image.new('RGB', (S, S), (2, 10, 6)); d = ImageDraw.Draw(im)
    cols = [20, 16, 24, 18][c]; cw = S / cols; rows = int(cols * .8); ch = S / rows
    for i in range(cols):
        head = r.randrange(rows); ln = r.randint(rows // 3, rows); on = r.random() < .7
        for j in range(rows):
            k = (head - j) % rows
            if not on or k > ln:
                if r.random() < .12: a = .12
                else: continue
            else: a = 1 - k / ln
            col = (190, 255, 215) if k == 0 and on else (int(30 * a), int(200 * a), int(110 * a))
            glyph(d, i * cw + 2, j * ch + 2, ch - 4, col, 1 if cols > 20 else 2)
    return im


def base(top=(8, 48, 88), bot=(3, 18, 40)):
    g = np.linspace(0, 1, S)[:, None, None]
    a = np.array(top) * (1 - g) + np.array(bot) * g
    im = Image.fromarray(np.repeat(a, S, 1).astype(np.uint8)); return im, ImageDraw.Draw(im, 'RGBA')


CY = (120, 220, 255); WH = (220, 245, 255); AM = (255, 170, 70); RD = (255, 80, 70); GR = (90, 255, 160)
A = lambda c, a: (*c, int(a * 255))


def grid(d, box, step=16, a=.15):
    x0, y0, x1, y1 = box
    for x in range(x0, x1 + 1, step): d.line([x, y0, x, y1], fill=A(CY, a))
    for y in range(y0, y1 + 1, step): d.line([x0, y, x1, y], fill=A(CY, a))


def head(d, t):
    d.rectangle([0, 0, S, 22], fill=A(CY, .35)); d.text((8, 4), t, font=MONO(13), fill=WH)
    d.text((S - 70, 5), f'{r.randrange(99):02d}:{r.randrange(60):02d}:{r.randrange(60):02d}', font=MONO(11), fill=A(WH, .8))


def text(d, x, y, n, w=20, col=CY, s=10):
    f = MONO(s); W = ['SYNC', 'LINK', '0x%04X', 'BUS', 'GAIN', 'NODE', 'CHK', 'RSI', 'CARRIER', 'PHASE', 'OK', 'LOAD']
    for i in range(n):
        t = ' '.join((q % r.randrange(65536) if '%' in q else q) if r.random() < .5 else f'{r.random() * 999:.1f}' for q in r.choices(W, k=4))[:w]
        d.text((x, y + i * (s + 3)), t, font=f, fill=A(col, r.uniform(.5, 1)))


def ecg(d, y, x0, x1, amp, col=GR, per=60):
    pts = []
    for x in range(x0, x1):
        u = (x % per) / per
        v = math.exp(-((u - .2) / .03) ** 2) * .15 - math.exp(-((u - .38) / .012) ** 2) * .2 + math.exp(-((u - .41) / .015) ** 2) - math.exp(-((u - .45) / .015) ** 2) * .35 + math.exp(-((u - .7) / .05) ** 2) * .25
        pts.append((x, y - v * amp))
    d.line(pts, fill=col, width=2)


def body(d, cx, cy, s, col):
    """Wire figure."""
    J = {'h': (0, -1), 'n': (0, -.82), 'p': (0, -.1), 'ls': (-.28, -.72), 'rs': (.28, -.72), 'le': (-.45, -.4), 're': (.45, -.4), 'lw': (-.55, -.1), 'rw': (.55, -.1), 'lk': (-.16, .4), 'rk': (.16, .4), 'la': (-.18, .9), 'ra': (.18, .9), 'lh': (-.14, -.1), 'rh': (.14, -.1)}
    P = {k: (cx + v[0] * s, cy + v[1] * s) for k, v in J.items()}
    for a, b in [('n', 'p'), ('n', 'ls'), ('n', 'rs'), ('ls', 'le'), ('rs', 're'), ('le', 'lw'), ('re', 'rw'), ('p', 'lh'), ('p', 'rh'), ('lh', 'lk'), ('rh', 'rk'), ('lk', 'la'), ('rk', 'ra'), ('ls', 'lh'), ('rs', 'rh')]:
        d.line([P[a], P[b]], fill=A(col, .5), width=int(s * .1)); d.line([P[a], P[b]], fill=WH, width=1)
    for p in P.values(): d.ellipse([p[0] - 3, p[1] - 3, p[0] + 3, p[1] + 3], fill=WH)
    h = P['h']; d.ellipse([h[0] - s * .12, h[1] - s * .14, h[0] + s * .12, h[1] + s * .14], outline=WH, width=2)


def burst(d, cx, cy, rad, n=10):
    """The star of traces on the operator's side monitors."""
    for i in range(n):
        a = i * math.tau / n + r.uniform(-.1, .1); col = [RD, CY, (200, 120, 255), AM][i % 4]
        for k in range(9):
            b = a + (k - 4) * .035; l = rad * r.uniform(.5, 1) * (1 - abs(k - 4) * .08)
            d.line([cx + math.cos(b) * 8, cy + math.sin(b) * 8, cx + math.cos(b) * l, cy + math.sin(b) * l], fill=A(col, .55), width=4)
    d.ellipse([cx - 10, cy - 10, cx + 10, cy + 10], fill=WH)


def cell(c):
    if c < 4: return code(c)
    im, d = base()
    if c == 4:
        head(d, 'VITALS  CH 01'); grid(d, (8, 30, 248, 190))
        for i, col in enumerate((GR, CY, AM)): ecg(d, 75 + i * 52, 10, 246, 34 - i * 6, col, 56 + i * 9)
        for i, (t, v) in enumerate((('HR', '72'), ('BP', '118/76'), ('O2', '98'))):
            d.text((12 + i * 82, 200), t, font=MONO(11), fill=CY); d.text((12 + i * 82, 216), v, font=MONO(20), fill=WH)
    elif c == 5:
        head(d, 'SUBJECT 01'); grid(d, (8, 30, 136, 246), 16, .1); body(d, 72, 140, 95, CY); text(d, 144, 34, 16, 16)
    elif c == 6:
        head(d, 'NEURAL MAP')
        y, x = np.mgrid[0:S, 0:S] / S; e = ((x - .5) / .36) ** 2 + ((y - .52) / .3) ** 2
        n = ndimage.gaussian_filter(R.random((S, S)), 5); n = (n - n.mean()) / n.std()
        m = np.clip((1 - e) * 6, 0, 1); v = np.clip(.5 + .3 * n, 0, 1)
        a = np.asarray(im, float); col = np.dstack([v ** 3 * 255, v * 200, 255 - v * 150]) * (.6 + .4 * (np.abs(np.sin(n * 6)) > .3))[..., None]
        im = Image.fromarray((a * (1 - m[..., None]) + col * m[..., None]).astype(np.uint8)); d = ImageDraw.Draw(im, 'RGBA')
        d.ellipse([128 - 92, 133 - 77, 128 + 92, 133 + 77], outline=WH, width=2); text(d, 10, 222, 2, 38)
    elif c == 7:
        head(d, 'KINETIC LOAD')
        for i in range(4):
            x, y = 10 + (i % 2) * 122, 32 + (i // 2) * 110; d.rectangle([x, y, x + 114, y + 102], outline=A(CY, .7))
            d.text((x + 6, y + 4), 'ABCD'[i], font=MONO(22), fill=WH)
            for j in range(8): v = r.uniform(.2, 1); d.rectangle([x + 8 + j * 13, y + 96 - v * 60, x + 17 + j * 13, y + 96], fill=A(CY if v < .8 else AM, .9))
    elif c in (8, 10, 12, 14):
        head(d, ['SIGNAL', '', 'PHASE', '', 'CARRIER', '', 'ARRAY'][c - 8]); grid(d, (0, 24, 256, 256), 32, .12)
        burst(d, 128, 140, 100, [8, 0, 12, 0, 6, 0, 14][c - 8])
    elif c == 9:
        head(d, 'BROADCAST'); text(d, 10, 30, 13, 38)
        d.rectangle([10, 210, 246, 236], outline=WH); d.rectangle([14, 214, 170, 232], fill=A(CY, .9))
    elif c == 11:
        head(d, 'POWER BUS'); grid(d, (10, 34, 246, 226), 24)
        for i in range(14):
            v = r.uniform(30, 180)
            for s in range(0, int(v), 8): d.rectangle([16 + i * 16, 220 - s, 27 + i * 16, 225 - s], fill=A(RD if s > 140 else CY, .9))
        text(d, 10, 234, 1, 38)
    elif c == 13:
        head(d, 'SCOPE')
        for i in range(1, 6): d.ellipse([128 - i * 20, 140 - i * 20, 128 + i * 20, 140 + i * 20], outline=A(CY, .6), width=1)
        d.line([28, 140, 228, 140], fill=A(CY, .5)); d.line([128, 40, 128, 240], fill=A(CY, .5))
        d.pieslice([28, 40, 228, 240], -70, -30, fill=A(CY, .35))
        for _ in range(7): x, y = r.uniform(70, 186), r.uniform(80, 200); d.ellipse([x - 3, y - 3, x + 3, y + 3], fill=RD if r.random() < .4 else WH)
    else:
        head(d, 'LINK STATUS')
        for i in range(12):
            x, y = 10 + (i % 4) * 60, 32 + (i // 4) * 50; d.rectangle([x, y, x + 54, y + 44], fill=A(CY, r.uniform(.1, .6)), outline=A(CY, .8))
            d.text((x + 5, y + 12), f'{r.randrange(100):02d}', font=MONO(18), fill=WH)
        text(d, 10, 190, 4, 38)
    return im


def atlas():
    out = Image.new('RGB', (S * 4, S * 4))
    for c in range(16):
        im = cell(c)
        a = np.asarray(im, float); g = np.asarray(im.filter(ImageFilter.GaussianBlur(4)), float)
        a = np.clip(a + g * .6, 0, 255)
        out.paste(Image.fromarray(a.astype(np.uint8)), ((c % 4) * S, (3 - c // 4) * S))
    out.save(f'{OUT}/screens.webp', quality=82, method=6)


def plaque():
    W, H = 1024, 640
    im = Image.new('L', (W, H), 0); d = ImageDraw.Draw(im)
    def line(t, y, size, maxw=900):
        f = font('DejaVuSerif-Bold.ttf', size)
        while d.textlength(t, font=f) > maxw: size -= 2; f = font('DejaVuSerif-Bold.ttf', size)
        d.text((W / 2, y), t, font=f, fill=255, anchor='mm')
    line('MARK III   No 11', 120, 70); line('NEBUCHADNEZZAR', 270, 130, 940); line('MADE IN THE USA', 430, 56); line('YEAR 2069', 520, 56)
    d.rectangle([14, 14, W - 14, H - 14], outline=255, width=14)
    L = ndimage.gaussian_filter(np.asarray(im, float) / 255, 2.2)
    def nz(s): n = ndimage.gaussian_filter(R.random((H, W)), s); return (n - n.mean()) / n.std()
    pits = np.clip(nz(2.5) - 1.2, 0, 2); broad = nz(25) * .6; fine = nz(1.2)
    h = np.clip(.25 + L * .65 + nz(6) * .05 - pits * .1, 0, 1)
    top = np.clip((L - .3) * 2, 0, 1)
    ground = np.array([.16, .21, .22]); face_ = np.array([.55, .56, .54])
    col = ground * (1 + .25 * broad[..., None] + .12 * fine[..., None]) * (1 - top[..., None]) + face_ * (1 + .12 * broad[..., None] + .08 * fine[..., None]) * top[..., None]
    col *= (1 - np.clip(pits, 0, 1) * .4)[..., None]
    dx = ndimage.sobel(h, 1) * 1.5; dy = ndimage.sobel(h, 0) * 1.5
    n = np.dstack([-dx, dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)).resize((768, 480), Image.LANCZOS).save(f'{OUT}/plaque_c.webp', quality=82, method=6)
    Image.fromarray(((n * .5 + .5) * 255).astype(np.uint8)).resize((768, 480), Image.LANCZOS).save(f'{OUT}/plaque_n.webp', quality=85, method=6)


if __name__ == '__main__':
    atlas(); plaque()
    for f in ('screens', 'plaque_c', 'plaque_n'): print(f, os.path.getsize(f'{OUT}/{f}.webp') // 1024, 'KiB')
