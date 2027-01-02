"""Street dressing textures: leaf clusters, shop interiors and scaffold netting.
PYTHONPATH=/tmp/py python3 tests/the-matrix/finale/art/tex_street.py"""
import os, sys, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from texlib import *


def bleed(im):
    a = arr(im).copy(); idx = ndimage.distance_transform_edt(a[..., 3] < .3, return_distances=False, return_indices=True)
    a[..., :3] = a[idx[0], idx[1], :3]; return img(a)


# ------------------------------------------------------------------ leaves: 2 x 2 clusters
def leaf(d, x, y, a, L, W, col):
    ca, sa = math.cos(a), math.sin(a)
    P = lambda u, v: (x + ca * u * L - sa * v * W, y + sa * u * L + ca * v * W)
    side = [(t, math.sin(t * math.pi) ** .8) for t in np.linspace(0, 1, 7)]
    d.polygon([P(t, s) for t, s in side] + [P(t, -s) for t, s in side[::-1]], fill=col)
    d.polygon([P(t, s) for t, s in side], fill=tuple(int(c * .78) for c in col))


def cluster(seed, n=512, base=(92, 112, 58), count=420, size=1.0):
    R = random.Random(seed); S = n * 2; im = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(im); c = S / 2
    twigs = []
    for i in range(9):
        a = i / 9 * 6.283 + R.uniform(-.3, .3); L = S * R.uniform(.25, .4); x, y = c + R.uniform(-40, 40), c + R.uniform(-40, 40); pts = [(x, y)]
        for j in range(6):
            a += R.uniform(-.25, .25); x += math.cos(a) * L / 6; y += math.sin(a) * L / 6; pts.append((x, y))
        twigs.append(pts)
    for layer in range(3):
        if layer == 1:
            for pts in twigs:
                for j in range(6): d.line([pts[j], pts[j + 1]], fill=(70, 58, 44, 255), width=int(12 - j * 1.7))
        for _ in range(count // 3):
            pts = R.choice(twigs); j = R.randrange(1, 7); x, y = pts[j]; sp = S * .09 * (1.2 - j / 9)
            x += R.gauss(0, sp); y += R.gauss(0, sp)
            if math.hypot(x - c, y - c) > S * .43: continue
            k = (.55, .8, 1.05)[layer] * R.uniform(.8, 1.2) * (1.1 - .25 * y / S); hue = R.uniform(-.12, .15)
            col = tuple(int(min(255, v * k * m)) for v, m in zip(base, (1 + hue, 1, 1 - hue)))
            L = S * R.uniform(.045, .075) * size; leaf(d, x, y, math.atan2(y - c, x - c) + R.uniform(-1.1, 1.1), L, L * .3, col + (255,))
    return im.resize((n, n), Image.LANCZOS)


sheet = Image.new('RGBA', (1024, 1024))
for i, (b, cnt, s) in enumerate((((96, 116, 60), 800, 1.0), ((84, 108, 62), 650, 1.15), ((110, 120, 62), 900, .85), ((90, 110, 64), 420, 1.1))):
    sheet.paste(cluster(30 + i, 512, b, cnt, s), ((i % 2) * 512, (i // 2) * 512))
save('leaves_c', bleed(sheet), 70)

# ------------------------------------------------------------------ shop interiors: 4 x 2
GOODS = [(150, 60, 50), (60, 90, 130), (190, 160, 80), (80, 120, 80), (200, 195, 180), (120, 90, 60), (60, 60, 64), (170, 110, 60)]


def shade(c, k): return tuple(int(max(0, min(255, v * k))) for v in c)


def interior(i, w=512, h=384):
    R = random.Random(900 + i)
    wall = [(150, 128, 98), (120, 130, 128), (160, 140, 110), (110, 96, 84), (150, 150, 140), (130, 110, 100), (140, 120, 90), (100, 110, 120)][i]
    im = Image.new('RGB', (w, h), wall); d = ImageDraw.Draw(im)
    bx0, by0, bx1, by1 = 90, 70, w - 90, h - 110
    d.polygon([(0, 0), (w, 0), (bx1, by0), (bx0, by0)], fill=shade(wall, 1.15))
    d.polygon([(0, h), (w, h), (bx1, by1), (bx0, by1)], fill=shade((90, 80, 70), 1))
    d.polygon([(0, 0), (bx0, by0), (bx0, by1), (0, h)], fill=shade(wall, .72)); d.polygon([(w, 0), (bx1, by0), (bx1, by1), (w, h)], fill=shade(wall, .82))
    # fittings along both side walls, in perspective
    for s in (0, 1):
        for r in range(4):
            for j in range(7):
                t0, t1 = j / 7, (j + .8) / 7; c = shade(R.choice(GOODS), R.uniform(.45, .75))
                def Q(t, v):
                    X = bx0 * t; top = by0 * t; bot = h + (by1 - h) * t; return (w - X if s else X, top + (bot - top) * v)
                v0 = .25 + r * .15; d.polygon([Q(t0, v0 + R.uniform(0, .05)), Q(t1, v0 + .03), Q(t1, v0 + .12), Q(t0, v0 + .12)], fill=c)
    for j in range(3):
        t = .25 + j * .28; y = by0 * t; x0 = bx0 * t; hw = (w / 2 - x0) * .5
        d.polygon([(w / 2 - hw, y), (w / 2 + hw, y), (w / 2 + hw * .95, y + 7 - j * 1.5), (w / 2 - hw * .95, y + 7 - j * 1.5)], fill=(255, 248, 225))

    def shelves(x0, y0, x1, y1, rows=5, pal=GOODS, tall=(.5, .9), wid=(6, 16)):
        d.rectangle([x0, y0, x1, y1], fill=shade(wall, .45)); rh = (y1 - y0) / rows
        for r in range(rows):
            yb = y0 + (r + 1) * rh - 3; x = x0 + 2
            while x < x1 - 8:
                c = R.choice(pal); bw = R.uniform(*wid); bh = rh * R.uniform(*tall)
                for _ in range(R.randint(1, 4)):
                    if x + bw > x1: break
                    d.rectangle([x, yb - bh, x + bw - 1, yb], fill=shade(c, R.uniform(.7, 1))); d.rectangle([x, yb - bh * .6, x + bw - 1, yb - bh * .4], fill=shade(c, 1.25)); x += bw
            d.rectangle([x0, yb, x1, yb + 3], fill=shade(wall, .9))

    def person(x, y, s, c, skin=(190, 160, 140)):
        d.ellipse([x - 11 * s, y - 150 * s, x + 11 * s, y - 124 * s], fill=skin)
        d.polygon([(x - 22 * s, y - 118 * s), (x + 22 * s, y - 118 * s), (x + 16 * s, y - 60 * s), (x - 16 * s, y - 60 * s)], fill=c)
        d.polygon([(x - 16 * s, y - 60 * s), (x + 16 * s, y - 60 * s), (x + 20 * s, y - 20 * s), (x - 20 * s, y - 20 * s)], fill=shade(c, .7))
        d.rectangle([x - 2 * s, y - 20 * s, x + 2 * s, y], fill=(60, 60, 60))

    def counter(x0, x1, y, c=(80, 60, 45)):
        d.rectangle([x0, y, x1, y + 70], fill=c); d.rectangle([x0 - 4, y - 6, x1 + 4, y + 2], fill=shade(c, 1.6))

    kind = i % 8
    if kind == 0:   # deli
        shelves(bx0 + 10, by0 + 60, bx1 - 10, by1 - 40, 4)
        for j in range(3): d.rectangle([bx0 + 30 + j * 95, by0 + 10, bx0 + 115 + j * 95, by0 + 50], fill=(30, 34, 30)); [d.line([bx0 + 38 + j * 95, by0 + 18 + q * 8, bx0 + 100 + j * 95, by0 + 18 + q * 8], fill=(200, 200, 190), width=2) for q in range(4)]
        counter(60, w - 60, h - 120, (110, 110, 105)); d.rectangle([70, h - 160, w - 70, h - 126], fill=(170, 180, 175))
        for j in range(14): d.ellipse([80 + j * 26, h - 150, 104 + j * 26, h - 128], fill=R.choice([(170, 90, 80), (210, 180, 110), (120, 70, 50)]))
    elif kind == 1:  # pharmacy / grocer
        shelves(bx0 + 6, by0 + 20, bx1 - 6, by1, 6, [(210, 210, 205), (90, 130, 170), (200, 90, 80), (120, 170, 120), (220, 190, 90)], (.5, .8), (5, 10))
        for x in (150, 300): shelves(x, h - 170, x + 70, h - 30, 4, wid=(5, 10))
    elif kind == 2:  # cafe
        shelves(bx0 + 20, by0 + 70, bx1 - 20, by0 + 130, 2, [(200, 195, 185), (90, 60, 40), (60, 80, 60)])
        counter(bx0, bx1, by1 - 60, (70, 48, 34)); d.rectangle([bx0 + 60, by1 - 100, bx0 + 130, by1 - 66], fill=(170, 170, 165))
        for j in range(4):
            x = 90 + j * 110; d.line([x, 20, x, 110], fill=(30, 30, 30), width=2); d.pieslice([x - 20, 100, x + 20, 140], 180, 360, fill=(60, 80, 60)); d.ellipse([x - 8, 114, x + 8, 128], fill=(255, 230, 170))
        for x in (120, 380):
            d.ellipse([x - 60, h - 110, x + 60, h - 90], fill=(90, 64, 44)); d.rectangle([x - 4, h - 95, x + 4, h], fill=(40, 30, 25))
            d.ellipse([x - 95, h - 190, x - 65, h - 155], fill=(50, 40, 36)); d.rounded_rectangle([x - 105, h - 158, x - 55, h - 40], 14, fill=(60, 62, 70))
    elif kind == 3:  # books
        shelves(bx0 + 4, by0 + 8, bx1 - 4, by1, 7, [(110, 40, 36), (40, 60, 90), (150, 130, 90), (50, 80, 60), (90, 70, 50), (180, 170, 150)], (.7, .95), (4, 8))
        counter(140, 370, h - 90, (90, 66, 44))
        for j in range(6):
            for q in range(R.randint(2, 5)): d.rectangle([150 + j * 36, h - 104 - q * 8, 182 + j * 36, h - 97 - q * 8], fill=R.choice(GOODS))
    elif kind == 4:  # clothes
        for j in range(16): d.rounded_rectangle([bx0 + 20 + j * 18, by0 + 70, bx0 + 36 + j * 18, by0 + 150 + R.randint(-10, 20)], 5, fill=shade(R.choice(GOODS), .8))
        d.line([bx0 + 15, by0 + 68, bx1 - 15, by0 + 68], fill=(60, 60, 60), width=3)
        for x, c in ((130, (120, 40, 40)), (256, (50, 60, 80)), (380, (170, 150, 110))): person(x, h - 20, 1.6, c, (215, 205, 195))
    elif kind == 5:  # liquor
        shelves(bx0 + 6, by0 + 14, bx1 - 6, by1 - 10, 6, [(60, 90, 50), (140, 80, 30), (180, 180, 160), (90, 30, 30), (170, 140, 60)], (.75, .95), (7, 10))
        for j in range(5):
            for q in range(4 - j % 3):
                x, y = 90 + j * 68, h - 70 - q * 44; d.rectangle([x, y, x + 64, y + 42], fill=shade((160, 130, 90), R.uniform(.8, 1.1)), outline=(90, 70, 50)); d.rectangle([x + 12, y + 12, x + 50, y + 26], fill=R.choice(GOODS))
    elif kind == 6:  # bank / office lobby
        for j in range(5): d.rectangle([bx0 + 20 + j * 62, by0 + 20, bx0 + 60 + j * 62, by1], fill=shade(wall, .85))
        counter(bx0 + 20, bx1 - 20, by1 - 50, (100, 90, 80)); d.rectangle([bx0 + 20, by1 - 110, bx1 - 20, by1 - 56], outline=(150, 140, 110), width=3)
        for j in range(6): d.line([bx0 + 20 + j * 58, by1 - 110, bx0 + 20 + j * 58, by1 - 56], fill=(150, 140, 110), width=3)
        for x in (70, w - 70):
            d.rectangle([x - 18, h - 70, x + 18, h - 20], fill=(70, 60, 55))
            for _ in range(30): a = R.uniform(-2.8, -.3); d.line([x, h - 70, x + math.cos(a) * 60, h - 70 + math.sin(a) * 110], fill=(60, 90, 50), width=6)
    else:  # electronics / hardware
        for r in range(3):
            for j in range(6):
                x, y = bx0 + 14 + j * 52, by0 + 30 + r * 50; d.rectangle([x, y, x + 46, y + 40], fill=(30, 30, 32)); d.rectangle([x + 5, y + 5, x + 41, y + 33], fill=shade(R.choice([(120, 150, 190), (150, 170, 150), (190, 170, 140)]), R.uniform(.6, 1.1)))
        counter(80, w - 80, h - 100, (70, 72, 76))
        for j in range(8): d.rectangle([95 + j * 42, h - 140, 128 + j * 42, h - 106], fill=shade(R.choice(GOODS), .9))
    a = arr(im.filter(ImageFilter.GaussianBlur(1.2)))
    y, x = np.mgrid[0:h, 0:w] / np.array([h, w])[:, None, None]
    a = a * (1.05 - .45 * y)[..., None] * (.75 + .25 * sstep(0, .25, np.minimum(x, 1 - x)))[..., None]
    l = a.mean(-1, keepdims=True); a = l + (a - l) * .7
    # sky and street reflected in the glass
    refl = (np.clip(1 - y * 1.6, 0, 1) * .22 + np.clip(1 - abs(((x + y * .6 + i * .3) % .9) - .4) * 6, 0, 1) * .08)[..., None]
    return img(np.clip(a * .8 + refl * np.array([.8, .9, 1.0]), 0, 1))


shops = Image.new('RGB', (2048, 768))
for i in range(8): shops.paste(interior(i), ((i % 4) * 512, (i // 4) * 384))
save('shops_c', shops, 78)

# ------------------------------------------------------------------ scaffold netting over a frame, tileable
n = 512; y, x = np.mgrid[0:n, 0:n] / n
f = fbm(n, 3, 5, 71); fold = fbm(n, (2, 9), 4, 72); fine = fbm(n, 64, 2, 73); drape_ = fbm(n, (5, 3), 3, 75)
# one lift per tile: soft creases hanging between ties, with the slab behind barely showing
tie = np.exp(-((np.minimum(y, 1 - y)) / .05) ** 2); sagv = np.sin(y * math.pi)
crease = np.sin((x * 7 + fold * 2.5) * math.tau) * .5 + .5
base = hexc('#5d8486') * np.ones((n, n, 3), np.float32)
c = base * (.78 + .12 * sagv + .3 * (fold - .5) + .12 * (crease - .5) * sagv + .3 * (f - .5) + .1 * (fine - .5) - .18 * tie)[..., None]
c = mix(c, hexc('#3c5458'), sstep(.5, .9, drape_) * .45)
save('net_c', np.clip(c, 0, 1), 78)
save('net_n', normal_map(sagv + fold * 3 + crease * sagv * .6, 5), 70, 256)

if os.environ.get('PREVIEW'):
    P = Image.new('RGB', (1536, 768), (150, 160, 170)); P.paste(sheet.resize((512, 512)), (0, 0), sheet.resize((512, 512)))
    P.paste(shops.resize((1024, 384)), (512, 0)); P.paste(img(np.clip(c, 0, 1)).resize((384, 384)), (512, 384)); P.save('/tmp/w/tx.jpg', quality=88)
