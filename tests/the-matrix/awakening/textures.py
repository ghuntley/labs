"""Procedural textures for act 1 (screens, signs, clippings). Run with python3 + Pillow + numpy.
Output goes to .cache/. Lit textures are embedded in the GLBs; surfaces.py builds full map sets from the rest."""
import os, sys, math, random, glob
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.cache'); os.makedirs(OUT, exist_ok=True)
R = random.Random(4)


def font(kind, size):
    names = {'sans': ['LiberationSans-Bold', 'DejaVuSans-Bold', 'Arial Bold'], 'reg': ['LiberationSans-Regular', 'DejaVuSans', 'Arial'],
             'serif': ['LiberationSerif-Bold', 'DejaVuSerif-Bold', 'Times New Roman Bold'], 'serifr': ['LiberationSerif-Regular', 'DejaVuSerif', 'Times New Roman'],
             'ital': ['LiberationSerif-BoldItalic', 'DejaVuSerif-BoldItalic', 'Times New Roman Bold Italic'], 'mono': ['LiberationMono-Regular', 'DejaVuSansMono', 'Courier New'],
             'display': ['NotoSerifDisplay-Bold', 'LiberationSerif-Bold', 'DejaVuSerif-Bold'], 'heavy': ['Inter-Bold', 'LiberationSans-Bold', 'DejaVuSans-Bold'],
             'light': ['Inter-Regular', 'LiberationSans-Regular', 'DejaVuSans'], 'script': ['NotoSerifDisplay-BoldItalic', 'LiberationSerif-BoldItalic', 'DejaVuSerif-Bold']}[kind]
    for n in names:
        for root in ('/usr/share/fonts', '/Library/Fonts', '/System/Library/Fonts'):
            f = glob.glob(f'{root}/**/{n}.ttf', recursive=True)
            if f: return ImageFont.truetype(f[0], size)
    return ImageFont.load_default(size)


def noise(w, h, scale=8, oct=4, seed=0):
    """Tileable value noise in 0..1."""
    g = np.random.default_rng(seed); acc = np.zeros((h, w), np.float32); amp = 1; tot = 0
    for o in range(oct):
        n = scale * 2 ** o; a = g.random((n, n)).astype(np.float32)
        a = np.tile(a, (3, 3)); im = Image.fromarray(a).resize((w * 3, h * 3), Image.BICUBIC)
        acc += np.asarray(im)[h:2 * h, w:2 * w] * amp; tot += amp; amp *= 0.5
    return acc / tot


def arr(im): return np.asarray(im).astype(np.float32) / 255
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))
def save(im, n): im.save(os.path.join(OUT, n + '.png'))
def grime(im, k=0.35, seed=1, scale=4):
    a = arr(im.convert('RGB')); n = noise(im.width, im.height, scale, 5, seed)[..., None]
    return img(a * (1 - k + k * 1.6 * n))


def lines(d, x, y, w, n, col, gap=6, th=2, jit=0.3):
    for i in range(n): d.rectangle([x, y + i * gap, x + w * (1 - R.random() * jit), y + i * gap + th], fill=col)


# ---------------------------------------------------------------- screen atlas 4x4 of 256x192
def screens():
    W, H = 256, 192; A = Image.new('RGB', (W * 4, H * 4))
    for i in range(16):
        im = Image.new('RGB', (W, H), (2, 8, 6)); d = ImageDraw.Draw(im); G = (70, 255, 140); C = (90, 220, 255); Wh = (220, 240, 230)
        k = i % 8
        if i >= 8:  # office screens
            d.rectangle([0, 0, W, H], fill=(30, 90, 100)); d.rectangle([14, 12, W - 14, H - 24], fill=(205, 212, 208)); d.rectangle([14, 12, W - 14, 24], fill=(30, 50, 110))
            d.rectangle([0, H - 14, W, H], fill=(170, 175, 172))
            if k % 3 == 0:
                for x in range(20, W - 20, 36): d.line([x, 30, x, H - 30], fill=(150, 160, 160))
                for y in range(30, H - 30, 10): d.line([20, y, W - 20, y], fill=(150, 160, 160)); lines(d, 24, y + 4, 100, 1, (60, 60, 60), jit=0.8)
            elif k % 3 == 1: lines(d, 30, 34, 180, 20, (70, 70, 80), jit=0.5)
            else:
                d.rectangle([14, 24, W - 14, H - 24], fill=(10, 20, 60)); lines(d, 24, 32, 150, 20, (160, 200, 255), jit=0.8)
        elif k == 0: lines(d, 10, 10, 220, 28, G, jit=0.8)
        elif k == 1:
            for r in range(20, 90, 22): d.ellipse([W / 2 - r, H / 2 - r, W / 2 + r, H / 2 + r], outline=(30, 160, 80), width=2)
            d.line([W / 2, 8, W / 2, H - 8], fill=(30, 160, 80)); d.line([30, H / 2, W - 30, H / 2], fill=(30, 160, 80)); d.pieslice([W / 2 - 86, H / 2 - 86, W / 2 + 86, H / 2 + 86], 300, 340, fill=(40, 200, 100))
            for _ in range(6): x, y = R.randint(70, 190), R.randint(40, 150); d.ellipse([x, y, x + 6, y + 6], fill=Wh)
        elif k == 2:
            for j, col in enumerate([G, C, (255, 200, 80)]):
                pts = [(x, 40 + j * 56 + (math.sin(x * 0.2) * 4) - (26 if (x + j * 20) % 60 < 4 else 0) + (12 if (x + j * 20) % 60 in range(4, 8) else 0)) for x in range(0, W, 2)]
                d.line(pts, fill=col, width=2)
        elif k == 3:
            for x in range(0, W, 8):
                y0 = R.randint(-50, H)
                for y in range(y0, y0 + R.randint(30, 120), 8): d.rectangle([x + 1, y, x + 5, y + 5], fill=(int(40 + R.random() * 60), int(150 + R.random() * 100), 90))
        elif k == 4:
            d.rectangle([0, 0, W, H], fill=(8, 50, 50)); d.rectangle([20, 20, 200, 170], fill=(120, 220, 200)); d.rectangle([20, 20, 200, 32], fill=(40, 120, 120))
            d.text((28, 38), 'MANHUNT', font=font('serif', 22), fill=(5, 30, 30)); lines(d, 28, 70, 90, 15, (20, 70, 70)); d.rectangle([128, 70, 190, 150], fill=(15, 50, 50)); d.ellipse([145, 85, 173, 115], fill=(50, 110, 100))
        elif k == 5:
            for x in range(10, W - 10, 12): h = R.randint(10, 150); d.rectangle([x, H - 10 - h, x + 8, H - 10], fill=C if h < 110 else (255, 90, 60))
        elif k == 6:
            for _ in range(40): x, y = R.randint(0, W), R.randint(0, H); d.line([x, y, x + R.randint(-80, 80), y + R.randint(-10, 10)], fill=(40, 180, 120), width=2); d.line([x, y, x + R.randint(-10, 10), y + R.randint(-80, 80)], fill=(40, 180, 120), width=1)
            d.ellipse([110, 80, 130, 100], outline=(255, 80, 60), width=3)
        else:
            d.rectangle([0, 0, W, H], fill=(10, 30, 90)); lines(d, 12, 14, 200, 12, Wh, gap=9, jit=0.7); d.rectangle([60, 120, 196, 170], outline=Wh, width=2); d.rectangle([70, 140, 150, 152], fill=C)
        a = arr(im); a[::3] *= 0.7
        yy, xx = np.mgrid[0:H, 0:W]; v = 1 - 0.5 * (((xx - W / 2) / W) ** 2 + ((yy - H / 2) / H) ** 2) * 2
        A.paste(img(a * v[..., None]), ((i % 4) * W, (i // 4) * H))
    save(A, 'screens')


# ---------------------------------------------------------------- paper atlas 4x4 of 256
def paper():
    S = 256; A = Image.new('RGB', (S * 4, S * 4), (200, 195, 180))
    heads = ['FUGITIVE', 'SIEGE', 'WHO IS HE?', 'VANISHED', 'REWARD', 'NET BREACH']
    for i in range(16):
        bg = (205 - R.randint(0, 30), 200 - R.randint(0, 30), 180 - R.randint(0, 30)); im = Image.new('RGB', (S, S), bg); d = ImageDraw.Draw(im); ink = (35, 35, 35)
        if i < 6:
            d.text((S / 2, 34), heads[i], font=font('serif', 44), fill=ink, anchor='mm')
            d.rectangle([16, 70, 120, 180], fill=(70, 70, 70)); d.ellipse([48, 88, 88, 132], fill=(120, 118, 112)); d.rectangle([34, 134, 102, 180], fill=(40, 40, 40)); d.rectangle([52, 104, 84, 110], fill=(10, 10, 10))
            lines(d, 132, 72, 108, 18, (90, 90, 85)); lines(d, 16, 190, 224, 9, (90, 90, 85))
            if i % 2: d.ellipse([120, 90, 250, 130], outline=(160, 30, 30), width=3)
        elif i < 9: lines(d, 24, 24, 200, 34, (80, 80, 80), jit=0.4)
        elif i == 9:
            d.rectangle([0, 0, S, S], fill=(20, 20, 24)); d.ellipse([60, 50, 196, 186], outline=(200, 40, 40), width=10); d.text((128, 220), 'NO SIGNAL', font=font('sans', 30), fill=(220, 220, 220), anchor='mm')
        elif i == 10:
            d.rectangle([0, 0, S, S], fill=(60, 70, 60))
            for _ in range(60): x, y = R.randint(0, S), R.randint(0, S); d.line([x, y, R.randint(0, S), R.randint(0, S)], fill=(150, 150, 130), width=1)
            for _ in range(8): x, y = R.randint(20, 230), R.randint(20, 230); d.ellipse([x - 6, y - 6, x + 6, y + 6], fill=(200, 30, 30))
        elif i == 11:
            d.rectangle([0, 0, S, S], fill=(230, 220, 120)); lines(d, 30, 40, 180, 8, (40, 40, 90), gap=22, th=4, jit=0.6)
        elif i == 12:  # framed abstract
            d.rectangle([0, 0, S, S], fill=(220, 220, 210)); d.rectangle([40, 40, 216, 216], fill=(40, 80, 130)); d.ellipse([80, 70, 180, 170], fill=(200, 170, 90)); d.rectangle([40, 160, 216, 216], fill=(30, 50, 70))
        elif i == 13:
            d.rectangle([0, 0, S, S], fill=(215, 215, 205)); d.rectangle([40, 50, 216, 206], fill=(90, 120, 110)); d.polygon([(40, 206), (110, 100), (160, 160), (180, 130), (216, 206)], fill=(50, 70, 60))
        elif i == 14:  # old portrait
            d.rectangle([0, 0, S, S], fill=(40, 32, 22)); d.ellipse([50, 150, 206, 330], fill=(25, 22, 20)); d.ellipse([98, 60, 158, 140], fill=(150, 120, 90)); d.polygon([(110, 150), (146, 150), (128, 200)], fill=(170, 160, 140))
            im = im.filter(ImageFilter.GaussianBlur(3))
        else:
            d.rectangle([0, 0, S, S], fill=(70, 70, 50)); d.rectangle([0, 150, S, S], fill=(40, 42, 28)); d.ellipse([150, 50, 200, 100], fill=(160, 140, 100))
            for x in range(0, S, 30): d.polygon([(x, 170), (x + 15, 90 + R.randint(0, 40)), (x + 30, 170)], fill=(35, 38, 25))
            im = im.filter(ImageFilter.GaussianBlur(2))
        A.paste(grime(im, 0.2, i), ((i % 4) * S, (i // 4) * S))
    save(A, 'paper')


# ---------------------------------------------------------------- signs atlas: 1024x1024, rows of 128
SIGNS = [('POLICE', (240, 240, 240), (20, 30, 80), 'sans'), ('TELEPHONE', (235, 245, 255), (20, 60, 140), 'sans'), ('WELLS ST', (20, 90, 50), (240, 240, 240), 'sans'), ('LAKE ST', (20, 90, 50), (240, 240, 240), 'sans'),
         ('EXIT', (10, 120, 50), (240, 255, 240), 'sans'), ('METACORTEX', (30, 34, 36), (210, 215, 215), 'sans'), ('HOTEL LAFAYETTE', (40, 10, 10), (255, 210, 140), 'serif'), ('CITY SANITATION', (40, 50, 45), (200, 200, 190), 'sans'),
         ('ADAMS ST', (20, 90, 50), (240, 240, 240), 'sans'), ('LIQUOR', (20, 10, 10), (255, 70, 60), 'sans'), ('PAWN  LOANS', (200, 170, 40), (20, 20, 20), 'sans'), ('ROOMS', (30, 40, 60), (230, 230, 220), 'serif'),
         ('DELI 24 HRS', (120, 20, 20), (250, 240, 220), 'sans'), ('LAUNDRY', (220, 225, 230), (30, 60, 140), 'sans'), ('TAXI', (230, 180, 30), (20, 20, 20), 'sans'), ('NO PARKING', (230, 230, 230), (180, 20, 20), 'sans')]


def signs():
    A = Image.new('RGB', (1024, 1024))
    for i, (t, bg, fg, f) in enumerate(SIGNS):
        im = Image.new('RGB', (512, 128), bg); d = ImageDraw.Draw(im); d.rectangle([6, 6, 505, 121], outline=fg, width=4)
        s = 84
        while font(f, s).getlength(t) > 460: s -= 4
        d.text((256, 66), t, font=font(f, s), fill=fg, anchor='mm'); A.paste(grime(im, 0.15, i), ((i % 2) * 512, (i // 2) * 128))
    save(A, 'signs')


def neon():
    im = Image.new('L', (768, 576)); d = ImageDraw.Draw(im)
    d.text((384, 170), "O' the city", font=fit("O' the city", 'script', 170, 680), fill=255, anchor='mm'); d.text((384, 410), 'HOTEL', font=fit('HOTEL', 'light', 230, 680), fill=255, anchor='mm')
    save(img(tube(im, (50, 240, 255), 7) + arr(im)[..., None] * np.array([0.2, 0.95, 1.0]) * 0.12), 'neon')
    W, H = 256, 1280
    im = Image.new('RGB', (W, H), (215, 220, 195)); d = ImageDraw.Draw(im)
    for i, ch in enumerate('HOTEL'):
        d.rectangle([4, i * 256 + 4, 252, i * 256 + 252], outline=(60, 55, 45), width=8); d.text((128, i * 256 + 134), ch, font=font('heavy', 260), fill=(10, 10, 10), anchor='mm', stroke_width=12, stroke_fill=(10, 10, 10))
    a = arr(grime(im, 0.35, 3)); yy, xx = np.mgrid[0:H, 0:W] / np.array([256, W])[:, None, None]; v = yy % 1
    # Each panel is lit by one bulb on a bracket at its upper corner.
    k = 0.25 + 1.1 * np.exp(-(((xx - 0.85) * 1.3) ** 2 + ((v - 0.15) * 1.1) ** 2) * 2.2)
    save(img(a * k[..., None] * np.array([0.85, 1.0, 0.8])), 'blade')


def dossier():
    im = Image.new('RGB', (256, 320), (28, 70, 44)); d = ImageDraw.Draw(im); d.rectangle([50, 60, 206, 130], fill=(210, 210, 195))
    d.text((128, 82), 'ANDERSON', font=font('mono', 24), fill=(20, 20, 20), anchor='mm'); d.text((128, 110), 'THOMAS A.', font=font('mono', 20), fill=(20, 20, 20), anchor='mm')
    save(grime(im, 0.25, 4), 'dossier')


def bookcover():
    im = Image.new('RGB', (256, 340), (40, 90, 60)); d = ImageDraw.Draw(im); d.rectangle([0, 200, 256, 340], fill=(200, 190, 160))
    d.text((128, 70), 'SIMULACRA', font=font('serif', 38), fill=(230, 225, 200), anchor='mm'); d.text((128, 115), '& SIMULATION', font=font('serif', 28), fill=(230, 225, 200), anchor='mm')
    d.ellipse([88, 225, 168, 305], outline=(40, 90, 60), width=6); save(grime(im, 0.2, 7), 'book')


def windows():
    """4x2 atlas of lit windows seen at night: rooms with depth, lamps, blinds, curtains and furniture in silhouette."""
    W, H = 192, 288; A = Image.new('RGB', (W * 4, H * 2)); Q = random.Random(31)
    cols = [(255, 186, 112), (255, 212, 156), (176, 214, 240), (150, 245, 200), (255, 164, 84), (214, 226, 240), (255, 196, 130), (120, 160, 255)]
    yy, xx = np.mgrid[0:H, 0:W] / np.array([H, W])[:, None, None]
    for i, col in enumerate(cols):
        k = [1, 0.75, 0.8, 0.6, 0.55, 0.65, 0.9, 0.45][i]; t = i % 4
        lx, ly = Q.uniform(.3, .7), Q.uniform(.15, .4) if t != 3 else 0.7
        # back wall, ceiling and side walls of a shallow room
        bx0, bx1, by0, by1 = 0.18, 0.82, 0.2, 0.78
        v = 0.25 + 0.75 * np.exp(-(((xx - lx) * 1.4) ** 2 + ((yy - ly) * 1.2) ** 2) * 3.5)
        inside = (xx > bx0) & (xx < bx1) & (yy > by0) & (yy < by1)
        ceil = (yy < by0) & (np.abs(xx - .5) < .32 + (by0 - yy) * .9); flo = (yy > by1) & (np.abs(xx - .5) < .32 + (yy - by1) * .8)
        v = v * np.where(inside, 1.0, np.where(ceil, 1.15, np.where(flo, 0.45, 0.7)))
        im = Image.new('L', (W, H), 255); d = ImageDraw.Draw(im)
        # furniture against the light
        d.rectangle([bx0 * W + 20, by0 * H + 30, bx0 * W + 60, by0 * H + 80], fill=150)
        if i % 2: d.rectangle([W * .55, H * .55, W * .95, H], fill=40); d.rectangle([W * .6, H * .5, W * .7, H * .56], fill=60)
        else: d.rectangle([0, H * .7, W * .6, H], fill=45); d.rectangle([W * .08, H * .62, W * .5, H * .72], fill=70)
        d.rectangle([W * .7, H * .3, W * .86, H * .8], fill=110) if i in (2, 6) else None
        for _ in range(5): x = Q.uniform(.2, .8) * W; d.ellipse([x - 14, H * .8, x + 14, H * 1.1], fill=50) if i in (1, 5) else None
        v = v * arr(im.filter(ImageFilter.GaussianBlur(2.5)))
        lamp = np.exp(-(((xx - lx) * 6) ** 2 + ((yy - ly) * 8) ** 2) * 4) * 1.2
        v = v + lamp
        if t == 0:
            drop = Q.uniform(.5, .85); sl = np.where((yy * 30) % 1 < 0.4, 0.3, 0.85); v = np.where(yy < drop, v * sl, v * 0.8)
        if t == 1:
            edge = 0.2 + 0.1 * np.sin(yy * 3.2); cur = np.abs(xx - 0.5) > edge
            fold = 0.32 + 0.14 * np.sin(xx * 90 + np.sin(yy * 5)); v = np.where(cur, v * fold * 1.3, v)
        if t == 2:
            drop = Q.uniform(.35, .6); v = np.where(yy < drop, 0.35 * (0.6 + 0.6 * np.exp(-((xx - .5) * 2) ** 2)), v); v[np.abs(yy - drop) < 0.008] *= 0.3
        if t == 3:
            v = v * (0.75 + 0.25 * np.sin(xx * 60) ** 2) * 0.8; v[:, W // 2 - 4:W // 2 + 4] *= 0.1
        a = (v * k)[..., None] * (np.array(col) / 255)
        a = a * (0.9 + 0.2 * noise(W, H, 6, 3, i))[..., None]
        a[:, :5] *= 0.08; a[:, -5:] *= 0.08; a[:5] *= 0.08; a[-5:] *= 0.08; a[H // 2 - 3:H // 2 + 3] *= 0.08
        A.paste(img(a), ((i % 4) * W, (i // 4) * H))
    save(A, 'windows')
    # shop interiors 2x2
    W, H = 384, 192; A = Image.new('RGB', (W * 2, H * 2))
    yy, xx = np.mgrid[0:H, 0:W] / np.array([H, W])[:, None, None]
    for i, col in enumerate([(200, 240, 220), (255, 200, 140), (180, 210, 255), (255, 160, 120)]):
        c = np.array(col) / 255; im = Image.new('RGB', (W, H), tuple(int(v * 0.4) for v in col)); d = ImageDraw.Draw(im)
        for x in range(16, W, 80): d.rectangle([x, 8, x + 56, 13], fill=(255, 255, 250))
        if i % 2 == 0:
            for r in range(5):
                y = 34 + r * 24; d.line([0, y + 18, W, y + 18], fill=(20, 20, 20), width=3)
                x = 4
                while x < W - 8:
                    w = Q.randint(4, 14); q_ = Q.uniform(0.25, 0.85); cc = tuple(int(min(255, q_ * Q.uniform(0.85, 1.1) * v)) for v in col); d.rectangle([x, y + Q.randint(0, 10), x + w, y + 16], fill=cc); x += w + Q.randint(1, 6)
        else:
            for x in range(40, W, 100):
                d.line([x, 0, x, 50], fill=(10, 10, 10), width=2); d.pieslice([x - 18, 44, x + 18, 76], 180, 360, fill=(255, 240, 210))
                d.rectangle([x - 30, 120, x + 30, 126], fill=(25, 20, 18)); d.rectangle([x - 3, 126, x + 3, H], fill=(25, 20, 18))
                d.rectangle([x - 44, 110, x - 38, H], fill=(30, 24, 20))
            d.rectangle([0, 70, W, 96], fill=tuple(int(v * 0.6) for v in col))
        d.rectangle([0, H - 22, W, H], fill=(15, 15, 15))
        for x in (W // 3, 2 * W // 3): d.rectangle([x - 3, 0, x + 3, H], fill=(12, 12, 12))
        d.rectangle([W - 90, 60, W - 30, 100], fill=(230, 220, 200)); lines(d, W - 84, 68, 48, 4, (120, 30, 30), gap=8)
        a = arr(im.filter(ImageFilter.GaussianBlur(1.4))) * (0.55 + 0.6 * np.exp(-((yy - 0.2) * 1.6) ** 2))[..., None]
        A.paste(img(a), ((i % 2) * W, (i // 2) * H))
    save(A, 'shops')


def tube(m, col, w=5):
    """Neon tubing along the outline of a mask: a hot core, a coloured sheath and a wide glow."""
    e = m.filter(ImageFilter.FIND_EDGES).filter(ImageFilter.MaxFilter(w))
    core = arr(e.filter(ImageFilter.GaussianBlur(1)))[..., None]; g1 = arr(e.filter(ImageFilter.GaussianBlur(6)))[..., None]; g2 = arr(e.filter(ImageFilter.GaussianBlur(22)))[..., None]
    c = np.array(col) / 255
    return core * (c * 0.55 + 0.45) + g1 * c * 1.8 + g2 * c * 1.6


def fit(t, kind, s, w):
    while font(kind, s).getlength(t) > w and s > 10: s -= 4
    return font(kind, s)


def roofsigns():
    """2x4 atlas of rooftop neon and weathered painted billboards."""
    W, H = 768, 288; A = Image.new('RGB', (W * 2, H * 4)); Q = random.Random(8)
    items = [('HOTEL', (255, 60, 50), 'display'), ('Casino', (60, 230, 255), 'script'), ('BAR', (90, 255, 150), 'heavy'), ('OPEN 24 HRS', (255, 180, 60), 'heavy'),
             ('DRINK COLA', (150, 36, 30), 'script'), ('MERIDIAN TRUST', (28, 60, 90), 'display'), ('SLEEP WELL', (50, 90, 70), 'heavy'), ('INJURED?', (170, 130, 40), 'heavy')]
    subs = ['ICE COLD SINCE 1921', 'YOUR FUTURE, SECURED', 'MATTRESS OUTLET', 'CALL 555-0142']
    yy, xx = np.mgrid[0:H, 0:W] / np.array([H, W])[:, None, None]
    for i, (t, col, f) in enumerate(items):
        if i < 4:
            m = Image.new('L', (W, H)); d = ImageDraw.Draw(m); d.text((W / 2, H / 2 - 6), t, font=fit(t, f, 200, 640), fill=255, anchor='mm')
            a = tube(m, col)
            m2 = Image.new('L', (W, H)); d2 = ImageDraw.Draw(m2)
            if i % 2: d2.line([60, H - 34, W - 60, H - 34], fill=255, width=6); d2.line([60, 30, W - 60, 30], fill=255, width=6)
            else: d2.rounded_rectangle([22, 22, W - 22, H - 22], 40, outline=255, width=6)
            a = a + tube(m2, (255, 230, 190) if i != 3 else (255, 80, 60), 3) * 0.7
            # dark backing with a faint grid of rails
            a = a + (0.03 + 0.03 * ((xx * 12) % 1 < 0.06))[..., None] * np.ones(3)
            im = img(a)
        else:
            c = np.array(col) / 255; im = img(c * (0.75 + 0.4 * (1 - yy))[..., None] * np.ones((H, W, 3))); d = ImageDraw.Draw(im)
            ink = (232, 226, 208) if i != 7 else (30, 26, 22)
            if i == 4:
                d.ellipse([W - 300, -60, W + 80, H + 120], fill=(225, 215, 195)); d.rounded_rectangle([W - 150, 50, W - 80, 250], 20, fill=tuple(col)); d.rectangle([W - 128, 20, W - 102, 60], fill=tuple(col))
                d.text((250, 120), t, font=fit(t, f, 110, 400), fill=ink, anchor='mm'); d.text((260, 210), subs[0], font=font('heavy', 30), fill=ink, anchor='mm')
            elif i == 5:
                for r in range(3): d.arc([40 + r * 14, 60 + r * 14, 220 - r * 14, 240 - r * 14], 180, 360, fill=(210, 180, 110), width=8)
                d.rectangle([40, 150, 220, 160], fill=(210, 180, 110)); d.text((480, 125), t, font=fit(t, f, 80, 480), fill=ink, anchor='mm'); d.text((480, 195), subs[1], font=font('light', 28), fill=ink, anchor='mm')
            elif i == 6:
                d.ellipse([560, 40, 720, 200], fill=(230, 220, 170)); d.ellipse([600, 20, 760, 180], fill=tuple(int(v * 1.05) for v in col))
                d.text((290, 120), t, font=fit(t, f, 100, 500), fill=ink, anchor='mm'); d.rectangle([0, 200, W, 250], fill=(220, 214, 196)); d.text((290, 225), subs[2], font=font('heavy', 34), fill=tuple(col), anchor='mm')
            else:
                d.text((W / 2, 100), t, font=fit(t, f, 130, 680), fill=ink, anchor='mm'); d.rectangle([0, 180, W, H], fill=(120, 24, 20)); d.text((W / 2, 232), subs[3], font=font('heavy', 64), fill=(235, 228, 210), anchor='mm')
            a = arr(im)
            # paper seams, fading, streaks and the scallops of the floodlights below
            a = a * (0.8 + 0.3 * noise(W, H, 5, 5, i))[..., None]
            a = a * (1 - 0.25 * ((xx * 8) % 1 < 0.012))[..., None] * (1 - 0.2 * ((yy * 3) % 1 < 0.02))[..., None]
            streak = np.asarray(img(noise(W, 8, 40, 2, i + 3)).resize((W, H)), np.float32) / 255
            a = a * (1 - np.clip(streak - 0.55, 0, 1) * 0.8 * (1 - yy))[..., None]
            sc = sum(np.exp(-((xx - p) * 5 / (0.5 + (1 - yy))) ** 2) for p in (0.17, 0.5, 0.83)) * (0.35 + 0.9 * yy)
            im = img(a * (0.3 + 0.75 * np.clip(sc, 0, 1.2))[..., None])
        A.paste(im, ((i % 2) * W, (i // 2) * H))
    save(A, 'roofsigns')


def cash():
    im = Image.new('RGB', (256, 112), (150, 165, 140)); d = ImageDraw.Draw(im)
    d.rectangle([6, 6, 250, 106], outline=(50, 70, 55), width=4); d.ellipse([100, 22, 156, 90], fill=(90, 110, 90), outline=(40, 60, 45), width=3)
    for x, y in ((30, 26), (226, 26), (30, 86), (226, 86)): d.text((x, y), '100', font=font('serif', 22), fill=(40, 60, 45), anchor='mm')
    d.rectangle([60, 0, 84, 112], fill=(200, 170, 90)); save(im, 'cash')



def etch():
    """Scratched glass lit from within: bright near the edges, falling off, crossed by fine scoring."""
    W, H = 128, 512; g = random.Random(9); yy, xx = np.mgrid[0:H, 0:W] / np.array([H, W])[:, None, None]
    n = noise(W, H, 4, 5, 21)
    a = (0.25 + 0.75 * np.exp(-((xx - 0.15) / 0.3) ** 2)) * (0.5 + 0.8 * n) * (0.4 + 0.6 * np.sin(yy * math.pi))
    im = Image.new('L', (W, H)); d = ImageDraw.Draw(im)
    for _ in range(140):
        x, y, t, l = g.uniform(0, W), g.uniform(0, H), g.uniform(0, 6.3), g.uniform(10, 70)
        d.line([(x, y), (x + math.cos(t) * l * 0.6, y + math.sin(t) * l)], fill=g.randint(90, 255), width=1)
    for _ in range(30):
        x, y, t = g.uniform(0, W), g.uniform(0, H), g.uniform(0, 6.3); pts = [(x, y)]
        for _ in range(6): t += g.uniform(-0.8, 0.8); x += math.cos(t) * 8; y += math.sin(t) * 14; pts.append((x, y))
        d.line(pts, fill=g.randint(120, 220), width=1)
    s = arr(im); v = np.clip(a * 0.35 + s * (0.25 + a), 0, 1)
    save(img(np.dstack([v * 0.75, v, v * 0.9])), 'etch')

if __name__ == '__main__':
    for f in (screens, paper, signs, neon, dossier, bookcover, windows, roofsigns, cash, etch): f()
    print('textures ->', OUT)
