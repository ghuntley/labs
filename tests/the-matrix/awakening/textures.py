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
             'ital': ['LiberationSerif-BoldItalic', 'DejaVuSerif-BoldItalic', 'Times New Roman Bold Italic'], 'mono': ['LiberationMono-Regular', 'DejaVuSansMono', 'Courier New']}[kind]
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
    im = Image.new('RGB', (512, 384)); d = ImageDraw.Draw(im)
    d.text((256, 110), "O' the city", font=font('ital', 110), fill=(255, 255, 255), anchor='mm'); d.text((256, 270), 'HOTEL', font=font('reg', 150), fill=(255, 255, 255), anchor='mm')
    m = arr(im.convert('L')); edge = arr(im.convert('L').filter(ImageFilter.FIND_EDGES).filter(ImageFilter.MaxFilter(5)))
    glow = arr(img(edge).filter(ImageFilter.GaussianBlur(10)))
    col = np.array([0.2, 0.95, 1.0]); core = np.array([0.8, 1, 1])
    a = edge[..., None] * core + glow[..., None] * col * 2.2 + m[..., None] * col * 0.15
    save(img(a), 'neon')
    im = Image.new('RGB', (256, 1280), (225, 220, 200)); d = ImageDraw.Draw(im)
    for i, ch in enumerate('HOTEL'):
        d.rectangle([8, i * 256 + 8, 248, i * 256 + 248], outline=(60, 50, 40), width=6); d.text((128, i * 256 + 132), ch, font=font('sans', 250), fill=(12, 12, 12), anchor='mm', stroke_width=10, stroke_fill=(12, 12, 12))
    save(grime(im, 0.25, 3), 'blade')


def dossier():
    im = Image.new('RGB', (256, 320), (28, 70, 44)); d = ImageDraw.Draw(im); d.rectangle([50, 60, 206, 130], fill=(210, 210, 195))
    d.text((128, 82), 'ANDERSON', font=font('mono', 24), fill=(20, 20, 20), anchor='mm'); d.text((128, 110), 'THOMAS A.', font=font('mono', 20), fill=(20, 20, 20), anchor='mm')
    save(grime(im, 0.25, 4), 'dossier')


def bookcover():
    im = Image.new('RGB', (256, 340), (40, 90, 60)); d = ImageDraw.Draw(im); d.rectangle([0, 200, 256, 340], fill=(200, 190, 160))
    d.text((128, 70), 'SIMULACRA', font=font('serif', 38), fill=(230, 225, 200), anchor='mm'); d.text((128, 115), '& SIMULATION', font=font('serif', 28), fill=(230, 225, 200), anchor='mm')
    d.ellipse([88, 225, 168, 305], outline=(40, 90, 60), width=6); save(grime(im, 0.2, 7), 'book')


if __name__ == '__main__':
    for f in (screens, paper, signs, neon, dossier, bookcover): f()
    print('textures ->', OUT)


def windows():
    """4x2 atlas of lit windows seen at night."""
    W, H = 128, 192; A = Image.new('RGB', (W * 4, H * 2))
    cols = [(255, 190, 120), (255, 215, 160), (170, 210, 255), (150, 255, 200), (255, 170, 90), (200, 220, 255), (255, 200, 140), (120, 160, 255)]
    for i, col in enumerate(cols):
        yy, xx = np.mgrid[0:H, 0:W] / np.array([H, W])[:, None, None]
        k = [1, 0.7, 0.8, 0.5, 0.45, 0.6, 0.9, 0.4][i]
        v = (0.35 + 0.65 * np.exp(-(((xx - R.uniform(.3, .7)) * 1.5) ** 2 + ((yy - 0.3) * 1.3) ** 2) * 3)) * k
        a = v[..., None] * (np.array(col) / 255)
        t = i % 4
        if t == 0: a = a * np.where((yy * 24) % 1 < 0.45, 0.35, 1)[..., None]; a[int(H * .6):] *= 0.5
        if t == 1:
            cur = (np.abs(xx - 0.5) > 0.22 + 0.1 * np.sin(yy * 3)); a[cur] *= 0.3 + 0.1 * np.sin(xx[cur] * 80)[:, None]
        if t == 2: a[:int(H * .45)] *= 0.4; a[int(H * .7):, 20:70] *= 0.15
        if t == 3: a[:, 60:68] *= 0.1; a[int(H * .75):] *= 0.25; a[100:150, 80:110] *= 0.2
        a[:, :4] *= 0.1; a[:, -4:] *= 0.1; a[:4] *= 0.1; a[-4:] *= 0.1; a[H // 2 - 2:H // 2 + 2] *= 0.1
        A.paste(img(a), ((i % 4) * W, (i // 4) * H))
    save(A, 'windows')
    # shop interiors 2x2
    W, H = 256, 128; A = Image.new('RGB', (W * 2, H * 2))
    for i, col in enumerate([(200, 240, 220), (255, 200, 140), (180, 210, 255), (255, 150, 120)]):
        im = Image.new('RGB', (W, H), tuple(int(c * 0.35) for c in col)); d = ImageDraw.Draw(im)
        for x in range(10, W, 60): d.rectangle([x, 6, x + 40, 10], fill=col)
        for r in range(4):
            y = 30 + r * 22; d.line([0, y + 16, W, y + 16], fill=(20, 20, 20), width=2)
            x = 4
            while x < W - 8:
                w = R.randint(4, 12); c = tuple(int(R.uniform(0.2, 0.8) * cc) for cc in col); d.rectangle([x, y + R.randint(0, 8), x + w, y + 15], fill=c); x += w + R.randint(1, 6)
        d.rectangle([0, H - 14, W, H], fill=(15, 15, 15))
        A.paste(im.filter(ImageFilter.GaussianBlur(1.2)), ((i % 2) * W, (i // 2) * H))
    save(A, 'shops')


if __name__ == '__main__':
    windows()


def roofsigns():
    """2x4 atlas of rooftop neon and painted billboards."""
    W, H = 512, 192; A = Image.new('RGB', (W * 2, H * 4))
    items = [('HOTEL', (255, 60, 50), 1), ('CASINO', (60, 230, 255), 1), ('BAR', (90, 255, 140), 1), ('OPEN 24H', (255, 190, 60), 1),
             ('DRINK COLA', (200, 40, 30), 0), ('FUTURE BANK', (30, 80, 120), 0), ('SLEEP WELL', (60, 110, 70), 0), ('CALL 555-0100', (190, 150, 40), 0)]
    for i, (t, col, neon_) in enumerate(items):
        s = 130
        while font('sans', s).getlength(t) > 450: s -= 6
        if neon_:
            m = Image.new('L', (W, H)); d = ImageDraw.Draw(m); d.text((W / 2, H / 2), t, font=font('sans', s), fill=255, anchor='mm'); d.rectangle([10, 10, W - 10, H - 10], outline=255, width=8)
            e = arr(m.filter(ImageFilter.FIND_EDGES).filter(ImageFilter.MaxFilter(5))); g = arr(img(e).filter(ImageFilter.GaussianBlur(8)))
            c = np.array(col) / 255; im = img(e[..., None] * (c * 0.6 + 0.4) + g[..., None] * c * 2.5)
        else:
            im = Image.new('RGB', (W, H), col); d = ImageDraw.Draw(im); d.rectangle([0, H - 40, W, H], fill=tuple(int(v * 0.5) for v in col))
            d.text((W / 2, H / 2 - 14), t, font=font('sans', min(s, 90)), fill=(235, 230, 215), anchor='mm'); im = grime(im, 0.4, i)
        A.paste(im, ((i % 2) * W, (i // 2) * H))
    save(A, 'roofsigns')


if __name__ == '__main__':
    roofsigns()


def cash():
    im = Image.new('RGB', (256, 112), (150, 165, 140)); d = ImageDraw.Draw(im)
    d.rectangle([6, 6, 250, 106], outline=(50, 70, 55), width=4); d.ellipse([100, 22, 156, 90], fill=(90, 110, 90), outline=(40, 60, 45), width=3)
    for x, y in ((30, 26), (226, 26), (30, 86), (226, 86)): d.text((x, y), '100', font=font('serif', 22), fill=(40, 60, 45), anchor='mm')
    d.rectangle([60, 0, 84, 112], fill=(200, 170, 90)); save(im, 'cash')


if __name__ == '__main__':
    cash()
