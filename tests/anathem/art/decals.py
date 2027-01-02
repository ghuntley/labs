"""Draws the decal atlas and packs the foliage and prop atlases."""
import os, math, random, glob, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops
from scipy import ndimage
from atlas import DECAL, FOLIAGE, PROPS
from fetch import SRC

OUT = os.environ.get('AN_OUT', '../../../games/anathem/assets')
S = 512
rng = random.Random(5); nrng = np.random.default_rng(5)
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf'
font = lambda n: ImageFont.truetype(FONT, n)


def grain(n=S, s=8, amp=1.0):
    a = ndimage.gaussian_filter(nrng.random((n, n)), s, mode='wrap'); a = (a - a.mean()) / (a.std() + 1e-9); return a * amp


def weather(im, amt=0.12):
    a = np.asarray(im.convert('RGB'), float) / 255
    g = grain(a.shape[0], 20) * 0.6 + grain(a.shape[0], 3) * 0.3 + grain(a.shape[0], 0.7) * 0.3
    return Image.fromarray((np.clip(a * (1 + g[..., None] * amt), 0, 1) * 255).astype(np.uint8))


def pol(c, r, a): return (c + r * math.cos(a), c + r * math.sin(a))
def circ(d, c, r, **k):
    x, y = c if isinstance(c, tuple) else (c, c); d.ellipse([x - r, y - r, x + r, y + r], **k)


def glyph(d, x, y, s, col, w=3):
    """An invented Orth-like letter."""
    pts = [(x + rng.choice((0, .5, 1)) * s * .7, y + rng.choice((0, .5, 1)) * s) for _ in range(4)]
    d.line(pts, fill=col, width=w, joint='curve')
    if rng.random() < .4: circ(d, (x + s * .35, y + s * .5), s * .25, outline=col, width=w)


def dial():
    im = Image.new('RGB', (S, S), (28, 36, 58)); d = ImageDraw.Draw(im); c = S / 2; gold = (214, 172, 92); pale = (225, 215, 190)
    circ(d, c, 250, fill=(150, 120, 70)); circ(d, c, 240, fill=(30, 40, 66))
    for r, w in ((236, 5), (196, 3), (150, 3), (146, 1), (96, 3)): circ(d, c, r, outline=gold, width=w)
    for i in range(120):
        a = i / 120 * 2 * math.pi; d.line([pol(c, 196, a), pol(c, 208 if i % 5 else 232, a)], fill=gold, width=2 if i % 5 else 5)
    for i in range(12):
        a = i / 12 * 2 * math.pi - math.pi / 2; d.line([pol(c, 150, a + .26), pol(c, 196, a + .26)], fill=gold, width=2)
        x, y = pol(c, 173, a); glyph(d, x - 8, y - 11, 22, pale)
    for i in range(90):
        x, y = pol(c, rng.uniform(20, 140), rng.uniform(0, 6.3)); circ(d, (x, y), rng.choice((1, 1, 2, 3)), fill=pale)
    circ(d, (c + 30, c - 25), 105, outline=gold, width=6)
    for i in range(24):
        a = i / 24 * 2 * math.pi; x, y = c + 30, c - 25; d.line([(x + 98 * math.cos(a), y + 98 * math.sin(a)), (x + 112 * math.cos(a), y + 112 * math.sin(a))], fill=gold, width=2)
    circ(d, (c - 50, c + 60), 26, fill=(200, 200, 190)); circ(d, (c - 40, c + 55), 24, fill=(30, 40, 66))
    for a, L, w in ((-1.1, 200, 9), (2.3, 140, 12), (0.6, 170, 5)):
        p = [pol(c, L, a), pol(c, w, a + 1.57), pol(c, 40, a + 3.14), pol(c, w, a - 1.57)]; d.polygon(p, fill=gold, outline=(90, 60, 20))
    circ(d, pol(c, 120, -1.1), 16, fill=(240, 200, 90)); circ(d, c, 14, fill=gold)
    return weather(im, .1)


def chalk():
    im = Image.new('L', (S, S), 0); d = ImageDraw.Draw(im)
    # axes, curves, a triangle proof and scribbles
    d.line([(40, 230), (230, 230)], 255, 3); d.line([(60, 250), (60, 40)], 255, 3)
    d.line([(60 + t * 3, 200 - 60 * math.sin(t / 9) - t) for t in range(55)], 255, 3)
    d.polygon([(300, 220), (460, 220), (300, 100)], outline=255, width=3); d.arc([260, 180, 340, 260], 270, 360, 255, 3)
    circ(d, (380, 160), 100, outline=200, width=2)
    for r in range(7):
        x = 40
        while x < 440 - rng.randint(0, 150):
            glyph(d, x, 290 + r * 30, 16, rng.randint(170, 255), 2); x += rng.choice((18, 20, 34))
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(0.8)), float) / 255 * np.clip(0.75 + grain(S, 1, .3), 0, 1)
    smudge = np.clip(grain(S, 30, .5) + .3, 0, 1) * .12
    base = np.array([.10, .13, .12]) + smudge[..., None]
    return Image.fromarray((np.clip(base + a[..., None] * .75, 0, 1) * 255).astype(np.uint8))


def stained():
    pts = nrng.random((160, 2)) * S; yy, xx = np.mgrid[0:S, 0:S]
    from scipy.spatial import cKDTree
    dist, idx = cKDTree(pts).query(np.stack([xx.ravel(), yy.ravel()], 1), k=2)
    pal = np.array([[.1, .2, .6], [.15, .3, .7], [.6, .1, .1], [.8, .55, .1], [.1, .4, .25], [.4, .15, .5]])
    col = pal[nrng.integers(0, 6, 160)]
    # a robed figure with a halo
    cx = pts[:, 0] - S / 2; cy = pts[:, 1]
    fig = (np.abs(cx) < 30 + (cy - 150) * .25) & (cy > 150); col[fig] = [.75, .6, .35]
    col[np.hypot(cx, cy - 120) < 60] = [.95, .75, .2]; col[np.hypot(cx, cy - 125) < 28] = [.85, .65, .5]
    col[(~fig) & (np.hypot(cx, cy - 120) > 60) & (nrng.random(160) < .6)] = [.12, .22, .55]
    a = col[idx[:, 0]].reshape(S, S, 3) * (0.8 + grain(S, 6, .15))[..., None]
    lead = (dist[:, 1] - dist[:, 0]).reshape(S, S) < 4
    a[lead] = .03; a[(yy % 128) < 5] = .03
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8))


def proof():
    """The Adrakhonic (Pythagorean) proof in mosaic."""
    im = Image.new('RGB', (S, S), (40, 38, 40)); d = ImageDraw.Draw(im)
    o = 96; k = 64; a, b = 2, 3
    P = lambda x, y: (o + x * k, o + y * k)
    sq = [(0, 0), (5, 0), (5, 5), (0, 5)]; d.polygon([P(*p) for p in sq], fill=(200, 190, 170))
    q = [(a, 0), (5, a), (b, 5), (0, b)]
    for t in ([(0, 0), (a, 0), (0, b)], [(5, 0), (5, a), (a, 0)], [(5, 5), (b, 5), (5, a)], [(0, 5), (0, b), (b, 5)]): d.polygon([P(*p) for p in t], fill=(170, 70, 40), outline=(20, 20, 20))
    d.polygon([P(*p) for p in q], fill=(225, 180, 70), outline=(20, 20, 20))
    for i in range(6):
        for j in range(6): pass
    arr = np.asarray(im, float) / 255; yy, xx = np.mgrid[0:S, 0:S]
    cell = nrng.random((S // 8, S // 8)).repeat(8, 0).repeat(8, 1); arr *= (0.8 + .3 * cell)[..., None]; arr[(xx % 8 == 0) | (yy % 8 == 0)] *= .5
    return Image.fromarray((np.clip(arr, 0, 1) * 255).astype(np.uint8))


def window():
    im = Image.new('RGB', (S, S), (20, 18, 16)); d = ImageDraw.Draw(im)
    for i in range(4):
        for j in range(6):
            k = rng.uniform(.7, 1); d.rectangle([i * 128 + 8, j * 85 + 6, i * 128 + 120, j * 85 + 80], fill=(int(255 * k), int(235 * k), int(200 * k)))
    return im.filter(ImageFilter.GaussianBlur(2))


def screen():
    im = Image.new('RGB', (S, S), (8, 20, 30)); d = ImageDraw.Draw(im)
    for i in range(0, S, 32): d.line([(i, 0), (i, S)], fill=(15, 45, 60)); d.line([(0, i), (S, i)], fill=(15, 45, 60))
    circ(d, (170, 200), 110, outline=(80, 220, 255), width=4); d.ellipse([20, 150, 320, 250], outline=(255, 120, 80), width=3); circ(d, (300, 215), 9, fill=(255, 120, 80))
    for r in range(12): d.rectangle([320, 60 + r * 24, 320 + rng.randint(40, 160), 70 + r * 24], fill=(60, 200, 160) if r % 4 else (255, 180, 60))
    d.line([(30 + t * 9, 430 - 40 * math.sin(t / 4) * math.cos(t / 11)) for t in range(50)], fill=(120, 255, 200), width=3)
    return im


def sign():
    im = Image.new('RGB', (S, S), (25, 10, 35)); d = ImageDraw.Draw(im)
    cols = [(255, 60, 140), (60, 220, 255), (255, 200, 50), (120, 255, 120)]
    for r in range(4):
        c = cols[r]; d.rounded_rectangle([20, 20 + r * 122, 492, 122 + r * 122], 20, outline=c, width=6)
        for i in range(6):
            x, y = 70 + i * 74, 71 + r * 122; k = rng.randint(0, 3)
            if k == 0: circ(d, (x, y), 26, outline=c, width=8)
            elif k == 1: d.polygon([(x, y - 30), (x + 28, y + 24), (x - 28, y + 24)], fill=c)
            elif k == 2: d.rectangle([x - 24, y - 24, x + 24, y + 24], outline=c, width=8); d.line([(x - 24, y), (x + 24, y)], fill=c, width=8)
            else: d.arc([x - 28, y - 28, x + 28, y + 28], 30, 300, fill=c, width=9)
    return ImageChops.add(im, im.filter(ImageFilter.GaussianBlur(10)))


def fresco():
    im = Image.new('RGB', (S, S), (196, 160, 110)); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, S, 300], fill=(120, 140, 150)); d.rectangle([0, 300, S, S], fill=(150, 110, 70))
    for i in range(5): d.rectangle([40 + i * 100, 120, 64 + i * 100, 310], fill=(220, 205, 180))
    d.polygon([(20, 120), (256, 40), (492, 120)], fill=(210, 190, 160))
    for i, (x, c) in enumerate(((150, (150, 50, 40)), (280, (60, 80, 120)), (360, (90, 110, 70)), (420, (170, 130, 60)))):
        y = 250 + (i % 2) * 20; d.polygon([(x - 18, y), (x + 18, y), (x + 40, y + 170), (x - 40, y + 170)], fill=c); circ(d, (x, y - 20), 20, fill=(190, 140, 100))
        d.line([(x - 10, y + 20), (x + 15, y + 160)], fill=tuple(v * 2 // 3 for v in c), width=6)
    d.line([(170, 280), (300, 400)], fill=(90, 60, 30), width=8); d.line([(270, 420), (330, 380)], fill=(90, 60, 30), width=10)
    d.rectangle([6, 6, S - 6, S - 6], outline=(120, 50, 30), width=14)
    return weather(im.filter(ImageFilter.GaussianBlur(1.5)), .18)


def page():
    im = Image.new('RGB', (S, S), (222, 208, 176)); d = ImageDraw.Draw(im)
    for side in (0, 1):
        for r in range(22):
            x = 30 + side * 256
            while x < 220 + side * 256:
                w = rng.randint(8, 30); d.line([(x, 40 + r * 20), (x + w, 40 + r * 20)], fill=(70, 55, 45), width=4); x += w + 7
    d.rectangle([60, 120, 200, 260], fill=(222, 208, 176)); circ(d, (130, 190), 60, outline=(120, 40, 30), width=4); d.polygon([pol(0, 0, 0)] and [(130 + 60 * math.cos(a), 190 + 60 * math.sin(a)) for a in (-1.57, .52, 2.62)], outline=(40, 50, 90), width=3)
    a = np.asarray(im, float); x = np.abs(np.arange(S) - S / 2) / S; a *= (0.6 + 0.4 * np.clip(x * 12, 0, 1))[None, :, None]
    return weather(Image.fromarray(a.astype(np.uint8)), .08)


def lattice():
    yy, xx = np.mgrid[0:S, 0:S] / S * 8
    u, v = (xx + yy) % 1, (xx - yy) % 1; r = np.hypot(xx % 2 - 1, yy % 2 - 1)
    m = (np.minimum(u, 1 - u) < .08) | (np.minimum(v, 1 - v) < .08) | (np.abs(r - .7) < .07)
    a = np.where(m[..., None], np.array([.75, .6, .35]), np.array([.08, .07, .06]))
    return weather(Image.fromarray((a * 255).astype(np.uint8)), .15)


def stars():
    im = Image.new('RGB', (S, S), (6, 8, 16)); d = ImageDraw.Draw(im)
    for i in range(500):
        r = rng.uniform(20, 360); a = rng.uniform(0, 360); k = rng.randint(80, 255)
        d.arc([256 - r, 200 - r, 256 + r, 200 + r], a, a + 25, fill=(k, k, min(255, k + 30)), width=1 if k < 220 else 2)
    for i in range(6):
        a = i * .5; d.line([(256 - 400 * math.cos(a), 230 - 400 * math.sin(a)), (256 + 400 * math.cos(a), 230 + 400 * math.sin(a))], fill=(255, 190, 120), width=2)
    return im


def rug():
    yy, xx = (np.mgrid[0:S, 0:S] - S / 2) / (S / 2); m = np.maximum(abs(xx), abs(yy)); dm = abs(xx) + abs(yy)
    a = np.zeros((S, S, 3)) + [.42, .08, .07]
    a[m > .82] = [.12, .14, .28]; a[(m > .86) & (m < .9)] = [.7, .55, .3]; a[m > .96] = [.7, .55, .3]
    a[dm < .6] = [.14, .18, .32]; a[dm < .45] = [.65, .45, .2]; a[dm < .3] = [.42, .08, .07]; a[dm < .12] = [.8, .7, .5]
    pat = (np.sin(xx * 40) * np.sin(yy * 40) > .6) & (m < .8) & (dm > .65); a[pat] = [.7, .5, .3]
    return weather(Image.fromarray((a * 255).astype(np.uint8)), .2)


def tile():
    """Girih-like star tiling for Elkhazg."""
    im = Image.new('RGB', (S, S), (225, 215, 190)); d = ImageDraw.Draw(im)
    def star(x, y, r, n, col, k=.55):
        d.polygon([(x + (r if i % 2 == 0 else r * k) * math.cos(i * math.pi / n), y + (r if i % 2 == 0 else r * k) * math.sin(i * math.pi / n)) for i in range(2 * n)], fill=col, outline=(30, 30, 40), width=3)
    for i in range(3):
        for j in range(3):
            star(i * 256, j * 256, 120, 8, (25, 80, 140)); star(i * 256, j * 256, 60, 8, (40, 150, 150)); star(i * 256, j * 256, 22, 8, (220, 170, 60))
    for i in range(2):
        for j in range(2):
            star(128 + i * 256, 128 + j * 256, 90, 4, (180, 90, 40), .4); star(128 + i * 256, 128 + j * 256, 40, 8, (25, 80, 140))
    return weather(im, .1)


def hull():
    im = Image.new('RGB', (S, S), (150, 152, 155)); d = ImageDraw.Draw(im)
    def split(x, y, w, h, n):
        if n == 0 or (w < 60 and h < 60):
            k = rng.randint(110, 185); d.rectangle([x, y, x + w, y + h], fill=(k, k, k + 4), outline=(50, 50, 55), width=3)
            if rng.random() < .3:
                for i in range(int(y) + 10, int(y + h) - 10, 8): d.line([(x + 10, i), (x + w - 10, i)], fill=(60, 60, 65), width=3)
            elif rng.random() < .15: d.rectangle([x + 8, y + 8, x + 30, y + 16], fill=(200, 120, 30))
            return
        if w > h: c = int(w * rng.uniform(.3, .7)); split(x, y, c, h, n - 1); split(x + c, y, w - c, h, n - 1)
        else: c = int(h * rng.uniform(.3, .7)); split(x, y, w, c, n - 1); split(x, y + c, w, h - c, n - 1)
    split(0, 0, S, S, 6)
    return weather(im, .15)


def facade():
    im = Image.new('RGB', (S, S), (120, 115, 110)); d = ImageDraw.Draw(im)
    for i in range(4):
        for j in range(4):
            x, y = i * 128 + 24, j * 128 + 24; lit = rng.random() < .35
            d.rectangle([x - 6, y - 6, x + 86, y + 80], fill=(80, 78, 75))
            d.rectangle([x, y, x + 80, y + 74], fill=(240, 200, 130) if lit else (35, 45, 58))
            if not lit: d.polygon([(x, y + 74), (x + 50, y), (x + 80, y), (x + 20, y + 74)], fill=(55, 68, 85))
            d.line([(x + 40, y), (x + 40, y + 74)], fill=(70, 70, 70), width=4)
    return weather(im, .15)


def glyphs():
    im = Image.new('RGB', (S, S), (150, 140, 125)); d = ImageDraw.Draw(im)
    for r in range(8):
        for i in range(9): glyph(d, 30 + i * 52, 30 + r * 58, 34, (70, 62, 55), 5)
    return weather(im.filter(ImageFilter.GaussianBlur(1.2)), .15)


F = dict(dial=dial, chalk=chalk, stained=stained, proof=proof, window=window, screen=screen, sign=sign, fresco=fresco, page=page, lattice=lattice,
         stars=stars, rug=rug, tile=tile, hull=hull, facade=facade, glyph=glyphs)
A = Image.new('RGB', (S * 4, S * 4))
for i, n in enumerate(DECAL): A.paste(F[n](), ((i % 4) * S, (i // 4) * S))
A.save(f'{OUT}/decal.webp', quality=82, method=6)

# books: one tileable row of spines, 4 rows
B = Image.new('RGB', (1024, 1024), (18, 12, 8)); d = ImageDraw.Draw(B)
pal = [(90, 30, 25), (60, 40, 25), (40, 55, 40), (35, 40, 65), (110, 80, 45), (70, 25, 30), (130, 110, 80), (50, 35, 30)]
for r in range(4):
    x = 0
    while x < 1024:
        w = rng.randint(14, 40); w = min(w, 1024 - x); h = rng.randint(170, 240); c = tuple(int(v * rng.uniform(.7, 1.3)) for v in rng.choice(pal)); y1 = r * 256 + 256
        for k in range(w):
            sh = .55 + .6 * math.sin(math.pi * (k + .5) / w); d.line([(x + k, y1 - h), (x + k, y1)], fill=tuple(min(255, int(v * sh)) for v in c))
        for yy in (y1 - h + 20, y1 - h + 30, y1 - 30, y1 - h // 2): d.line([(x + 2, yy), (x + w - 3, yy)], fill=(170, 135, 70) if rng.random() < .8 else (30, 20, 10), width=3)
        x += w + (rng.randint(10, 40) if rng.random() < .04 else 0)
weather(B, .15).save(f'{OUT}/books.webp', quality=80)

# foliage
C = 512; Fa = np.zeros((C * 2, C * 4, 4))
for i, n in enumerate(FOLIAGE):
    a = np.asarray(Image.open(f'{SRC}/fol/{n}.png').convert('RGBA').resize((C, C), Image.LANCZOS), float) / 255
    m = a[..., 3] > .5; _, (iy, ix) = ndimage.distance_transform_edt(~m, return_indices=True)
    rgb = a[..., :3][iy, ix]; rgb = np.where(m[..., None], a[..., :3], rgb)
    Fa[(i // 4) * C:(i // 4 + 1) * C, (i % 4) * C:(i % 4 + 1) * C] = np.dstack([rgb, a[..., 3]])
Image.fromarray((Fa * 255).astype(np.uint8)).save(f'{OUT}/leaf.webp', quality=85, method=6, exact=True)

# props
Pa = Image.new('RGB', (2048, 2048), (90, 80, 70))
for i, n in enumerate(PROPS):
    j = json.load(open(f'{SRC}/models/{n}/{n}.gltf'))
    t = j['materials'][0]['pbrMetallicRoughness']['baseColorTexture']['index']
    uri = j['images'][j['textures'][t]['source']]['uri']
    Pa.paste(Image.open(f'{SRC}/models/{n}/{uri}').convert('RGB').resize((512, 512), Image.LANCZOS), ((i % 4) * 512, (i // 4) * 512))
Pa.save(f'{OUT}/props.webp', quality=82, method=6)
