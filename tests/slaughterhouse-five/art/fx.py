"""Paints foliage cards, smoke, noise, wallpaper and rugs, and packs the paintings."""
import math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from pack import ASSETS
from fetch import ART, SRC

rng = np.random.default_rng(5); R = random.Random(5)


def tile_noise(n, scale, oct=5, seed=0):
    r = np.random.default_rng(seed); out = np.zeros((n, n)); amp = 1; tot = 0
    for o in range(oct):
        f = scale * 2 ** o
        g = r.standard_normal((f, f))
        out += amp * ndimage.zoom(g, n / f, order=3, mode='grid-wrap'); tot += amp; amp *= .5
    out /= tot
    return (out - out.min()) / (out.max() - out.min())



def shade(c, k, a=255): return tuple(int(max(0, min(255, ch * k))) for ch in c) + (a,)


def leaf(d, x, y, a, L, w, c, r):
    ca, sa = math.cos(a), math.sin(a)
    P = lambda t, s: (x + ca * L * t - sa * w * s, y + sa * L * t + ca * w * s)
    prof = [(t / 8, math.sin(math.pi * (t / 8) ** 0.8) ** 0.9) for t in range(9)]
    d.polygon([P(t, s) for t, s in prof], fill=shade(c, 1.12))
    d.polygon([P(t, -s) for t, s in prof], fill=shade(c, 0.86))
    d.line([P(0, 0), P(.9, 0)], fill=shade(c, 1.3), width=2)


def leaf_cluster(S=512, base=(70, 105, 45), n=260, size=1.0, seed=1, var=0.12):
    r = random.Random(seed); im = Image.new('RGBA', (S * 2, S * 2), (0, 0, 0, 0)); d = ImageDraw.Draw(im); W = S * 2
    tips = []
    def twig(x, y, a, L, w, dep):
        x2, y2 = x + math.cos(a) * L, y + math.sin(a) * L
        d.line([(x, y), (x2, y2)], fill=(70, 55, 40, 255), width=max(2, int(w)))
        tips.append((x2, y2)); tips.append(((x + x2) / 2, (y + y2) / 2))
        if dep:
            for _ in range(3): twig(x2, y2, a + r.uniform(-.8, .8), L * .7, w * .6, dep - 1)
    for i in range(7): twig(W / 2, W / 2, i * .9 + r.random(), W * .15, 9, 2)
    for i in range(n * 2):
        tx, ty = r.choice(tips); x, y = tx + r.gauss(0, W * .07), ty + r.gauss(0, W * .07)
        if math.hypot(x - W / 2, y - W / 2) > W * .42: continue
        a = math.atan2(y - W / 2, x - W / 2) + r.uniform(-1.2, 1.2); L = W * r.uniform(.04, .065) * size; w = L * .3
        k = .5 + .65 * (i / (n * 2)) + r.uniform(-.15, .15)
        c = [ch * k * r.uniform(1 - var, 1 + var) for ch in base]
        leaf(d, x, y, a, L, w, c, r)
    return im.resize((S, S), Image.LANCZOS)


def grass(S=512, base=(85, 115, 50), n=170, seed=3, flowers=None):
    r = random.Random(seed); W = S * 2; im = Image.new('RGBA', (W, W), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for i in range(n):
        x = min(W * .85, max(W * .15, r.gauss(W / 2, W * .17))); h = r.uniform(.3, .92) * W; bend = (x - W / 2) * .5 + r.uniform(-.15, .15) * W; w = r.uniform(5, 11)
        k = .55 + .6 * i / n + r.uniform(-.1, .1); c = [ch * r.uniform(.9, 1.1) for ch in base]
        ts = np.linspace(0, 1, 7)
        for t0, t1 in zip(ts, ts[1:]):
            e = lambda t, s: (x + bend * t * t + s * w * (1 - t), W - h * t)
            d.polygon([e(t0, -1), e(t1, -1), e(t1, 1), e(t0, 1)], fill=shade(c, k * (.55 + .6 * t0)))
        if flowers and i % 9 == 0 and i > n * .3:
            fx, fy = x + bend, W - h; fc = r.choice(flowers); R = r.uniform(14, 24)
            for p in range(6):
                a = p * 1.047; px, py = fx + math.cos(a) * R * .6, fy + math.sin(a) * R * .6
                d.ellipse([px - R * .5, py - R * .5, px + R * .5, py + R * .5], fill=shade(fc, r.uniform(.85, 1.05)))
            d.ellipse([fx - 7, fy - 7, fx + 7, fy + 7], fill=(220, 170, 40, 255))
    return im.resize((S, S), Image.LANCZOS)


def bough(S=512):
    r = random.Random(4); W = S * 2; im = Image.new('RGBA', (W, W), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    def needles(x, y, x2, y2, L, k0=1):
        d.line([(x, y), (x2, y2)], fill=(60, 45, 30, 255), width=6)
        n = int(math.hypot(x2 - x, y2 - y) / 5); a = math.atan2(y2 - y, x2 - x)
        for i in range(n):
            t = i / n; px, py = x + (x2 - x) * t, y + (y2 - y) * t
            for s in (1, -1):
                b = a + s * r.uniform(.5, 1.1); k = r.uniform(.7, 1.3) * k0 * (.8 + .4 * t); l = L * (1 - t * .4)
                d.line([(px, py), (px + math.cos(b) * l, py + math.sin(b) * l)], fill=shade((48, 78, 52), k), width=5)
    for i in range(11):
        t = .08 + i * .08; y = W * (.95 - t * .9); L = W * .42 * (1 - t * .8)
        for s in (1, -1):
            x2, y2 = W / 2 + s * L, y - L * .55
            for j in (0.35, 0.6):
                mx, my = W / 2 + s * L * j, y - L * .55 * j
                needles(mx, my, mx + s * L * .15, my - L * .35, 26, .85)
            needles(W / 2, y, x2, y2, 32)
    needles(W / 2, W * .98, W / 2, W * .05, 40)
    return im.resize((S, S), Image.LANCZOS)


def fronds(S=512):  # a houseplant
    r = random.Random(8); W = S * 2; im = Image.new('RGBA', (W, W), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    for i in range(16):
        a = -math.pi / 2 + r.uniform(-1.0, 1.0); L = W * r.uniform(.25, .55); x, y = W / 2 + r.uniform(-30, 30), W - 10
        x2, y2 = x + math.cos(a) * L * .7, y + math.sin(a) * L
        d.line([(x, y), (x2, y2)], fill=(60, 80, 40, 255), width=8)
        leaf(d, x2, y2, a + (a + math.pi / 2) * .5, W * r.uniform(.2, .3), W * .07, [c * r.uniform(.7, 1.2) for c in (55, 100, 50)], r)
    return im.resize((S, S), Image.LANCZOS)


def twigs(S=512):
    r = random.Random(12); W = S * 2; im = Image.new('RGBA', (W, W), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    def tw(x, y, a, L, w, dep):
        for _ in range(3):
            a += r.uniform(-.25, .25); x2, y2 = x + math.cos(a) * L / 3, y + math.sin(a) * L / 3
            d.line([(x, y), (x2, y2)], fill=shade((70, 58, 48), r.uniform(.8, 1.2)), width=max(3, int(w))); x, y = x2, y2
            if dep and r.random() < .7: tw(x, y, a + r.choice((-1, 1)) * r.uniform(.3, .8), L * .6, w * .65, dep - 1)
    for i in range(7): tw(W / 2 + r.uniform(-60, 60), W, -math.pi / 2 + (i - 3) * .28, W * .5, 14, 3)
    return im.resize((S, S), Image.LANCZOS)


def bleed(im):
    a = np.asarray(im).astype(float); m = a[..., 3] < 20
    ind = ndimage.distance_transform_edt(m, return_distances=False, return_indices=True)
    a[..., :3] = a[ind[0], ind[1], :3]
    return Image.fromarray(a.astype(np.uint8))


# 4 x 2 cells: leaves, light leaves, grass, bough | flowers, dry grass, houseplant, twigs
cells = [leaf_cluster(), leaf_cluster(base=(100, 128, 58), n=200, size=1.15, seed=7), grass(), bough(),
         grass(n=110, seed=5, flowers=[(240, 240, 230), (235, 200, 60), (220, 120, 150), (160, 130, 220)]), grass(base=(150, 130, 85), n=120, seed=6), fronds(), twigs()]
atlas = Image.new('RGBA', (2048, 1024))
for i, c in enumerate(cells): atlas.paste(c, ((i % 4) * 512, (i // 4) * 512))
bleed(atlas).save(f'{ASSETS}/foliage.webp', quality=78, method=5)

n = 256
nz = np.dstack([tile_noise(n, 4, 5, 1), tile_noise(n, 8, 4, 2), tile_noise(n, 16, 3, 3)])
Image.fromarray((nz * 255).astype(np.uint8)).save(f'{ASSETS}/noise.webp', quality=90, method=5)

yy, xx = np.mgrid[0:n, 0:n] / n - .5; rr = np.hypot(xx, yy) * 2
puff = np.clip((1 - rr) * 1.6 - (1 - tile_noise(n, 4, 5, 9)) * .9, 0, 1) * np.clip((1 - rr) * 4, 0, 1)
sh = np.clip(.75 - yy * .6 + (tile_noise(n, 6, 4, 11) - .5) * .5, 0, 1)
Image.fromarray((np.dstack([sh, sh, sh, puff]) * 255).astype(np.uint8)).save(f'{ASSETS}/smoke.webp', quality=85, method=5)


def save(a, name, q=80): Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(f'{ASSETS}/{name}.webp', quality=q, method=5)


def wrapped(S, bg, fn):
    """Draw with wrap-around so the tile repeats."""
    im = Image.new('RGB', (S, S), bg); d = ImageDraw.Draw(im, 'RGBA')
    for ox in (-S, 0, S):
        for oy in (-S, 0, S): fn(d, ox, oy, random.Random(21))
    return im


def rose(d, x, y, R, c, r):
    for ring in range(4):
        rad = R * (1 - ring * .22); k = 1.15 - ring * .13
        for p in range(6):
            a = p * 1.047 + ring * .5; px, py = x + math.cos(a) * rad * .45, y + math.sin(a) * rad * .45
            d.ellipse([px - rad * .55, py - rad * .5, px + rad * .55, py + rad * .5], fill=shade(c, k * r.uniform(.93, 1.05)), outline=shade(c, k * .8), width=2)


def floral(d, ox, oy, r):
    S = 1024
    for i in range(8): d.rectangle([ox + i * 128, oy, ox + i * 128 + 6, oy + S], fill=(200, 188, 160, 120))
    for gy in range(4):
        for gx in range(4):
            cx, cy = ox + gx * 256 + 128 + (gy % 2) * 128, oy + gy * 256 + 128
            for j in range(9):
                a = j * .7 + r.random(); L = r.uniform(50, 80)
                leaf(d, cx + math.cos(a) * 15, cy + math.sin(a) * 15, a, L, 13, (128 * r.uniform(.9, 1.1), 140, 108), r)
            rose(d, cx, cy, 34, (190, 128, 124), r); rose(d, cx + 42, cy + 30, 20, (204, 150, 130), r); rose(d, cx - 36, cy + 36, 16, (200, 170, 110), r)
            for j in range(5):
                a = r.random() * 6.28; px, py = cx + math.cos(a) * 95, cy + math.sin(a) * 95
                d.ellipse([px - 6, py - 6, px + 6, py + 6], fill=(150, 160, 180, 255))


im = wrapped(1024, (222, 212, 190), floral).resize((512, 512), Image.LANCZOS)
save((np.asarray(im).astype(float) * .6 + np.array([222, 212, 190]) * .4) * (.94 + .08 * tile_noise(512, 8, 4, 4))[..., None], 't_floral')


def damask(d, ox, oy, r):  # neutral ogee damask, tinted in the game
    c = (150, 150, 150, 255); c2 = (165, 165, 165, 255)
    for gx in range(4):
        for gy in range(4):
            cx, cy = ox + gx * 256 + 128 + (gy % 2) * 128, oy + gy * 256 + 128
            pts = [(cx + 120 * math.sin(math.pi * t) ** 1.5 * s, cy - 128 + 256 * t) for s in (1, -1) for t in (np.linspace(0, 1, 30) if s > 0 else np.linspace(1, 0, 30))]
            d.line(pts + pts[:1], fill=c2, width=7)
            for s in (1, -1):
                for j in range(4):
                    a = -math.pi / 2 + s * (.35 + j * .5)
                    leaf(d, cx, cy + 40 - j * 8, a, 80 - j * 10, 14, (158, 158, 158), r)
                d.ellipse([cx + s * 30 - 12, cy + 50, cx + s * 30 + 12, cy + 74], fill=c)
            d.polygon([(cx, cy - 80), (cx + 14, cy - 20), (cx, cy + 60), (cx - 14, cy - 20)], fill=c)


im = wrapped(1024, (196, 196, 196), damask).resize((512, 512), Image.LANCZOS)
save((np.asarray(im).astype(float) * .65 + 196 * .35) * (.96 + .06 * tile_noise(512, 16, 3, 5))[..., None], 't_damask')

# fine vertical stripes
S = 512; x = np.arange(S) / S
st = np.where((x * 8) % 1 < .5, 1.0, .94) - np.where(abs((x * 8) % 1 - .25) < .02, .06, 0)
save((np.ones((S, S)) * st * 190 * (.97 + .05 * tile_noise(S, 16, 3, 6)))[..., None].repeat(3, 2), 't_stripe')
import relief; relief.build()


def rug(seed, pal):
    W, H = 1536, 1024; r = random.Random(seed); P = [tuple(c) + (255,) for c in pal]
    im = Image.new('RGB', (W, H), pal[0]); d = ImageDraw.Draw(im, 'RGBA')
    def rosette(x, y, R, c1, c2, n=8):
        for i in range(n):
            a = i * 6.283 / n; px, py = x + math.cos(a) * R * .6, y + math.sin(a) * R * .6
            d.ellipse([px - R * .4, py - R * .4, px + R * .4, py + R * .4], fill=P[c1])
        d.ellipse([x - R * .45, y - R * .45, x + R * .45, y + R * .45], fill=P[c2]); d.ellipse([x - R * .2, y - R * .2, x + R * .2, y + R * .2], fill=P[c1])
    def vine(x0, y0, x1, y1, amp, per, c):
        L = math.hypot(x1 - x0, y1 - y0); ux, uy = (x1 - x0) / L, (y1 - y0) / L
        d.line([(x0 + ux * t - uy * amp * math.sin(t / per * 6.283), y0 + uy * t + ux * amp * math.sin(t / per * 6.283)) for t in np.linspace(0, L, int(L / 4))], fill=P[c], width=4)
    def star(cx, cy, rx, ry, n, depth, c):
        d.polygon([(cx + math.cos(t) * rx * (1 + depth * math.cos(t * n)), cy + math.sin(t) * ry * (1 + depth * math.cos(t * n))) for t in np.linspace(0, 6.283, 240)], fill=P[c])
    for j in range(14): vine(100, 120 + j * 60, W - 100, 120 + j * 60, 22, 120, 3)
    for i in range(26):
        for j in range(17):
            x, y = 130 + i * 52 + (j % 2) * 26, 130 + j * 48
            if r.random() < .55: rosette(x, y, r.uniform(9, 15), r.choice((1, 2, 3)), r.choice((0, 1, 2)), 6)
            else: leaf(d, x, y, r.random() * 6.28, 26, 8, pal[r.choice((1, 3))], r)
    cx, cy = W / 2, H / 2
    for sx in (150, W - 150):
        for sy in (150, H - 150): star(sx, sy, 230, 190, 16, .05, 2); star(sx, sy, 218, 178, 16, .05, 1); rosette(sx + (70 if sx < cx else -70), sy + (55 if sy < cy else -55), 34, 2, 0)
    for s in (1, -1):
        d.polygon([(cx + s * 300, cy), (cx + s * 420, cy - 60), (cx + s * 520, cy), (cx + s * 420, cy + 60)], fill=P[2]); d.polygon([(cx + s * 320, cy), (cx + s * 420, cy - 48), (cx + s * 500, cy), (cx + s * 420, cy + 48)], fill=P[1]); rosette(cx + s * 420, cy, 26, 2, 0)
    star(cx, cy, 330, 250, 16, .06, 2); star(cx, cy, 316, 236, 16, .06, 1)
    for i in range(16):
        t = i * 6.283 / 16; rosette(cx + math.cos(t) * 250, cy + math.sin(t) * 185, 20, 2 if i % 2 else 3, 0)
    star(cx, cy, 180, 135, 8, .12, 2); star(cx, cy, 166, 122, 8, .12, 0); rosette(cx, cy, 80, 2, 1, 12); rosette(cx, cy, 36, 3, 2)
    def band(m, c):
        d.rectangle([0, 0, W, m], fill=P[c]); d.rectangle([0, H - m, W, H], fill=P[c]); d.rectangle([0, 0, m, H], fill=P[c]); d.rectangle([W - m, 0, W, H], fill=P[c])
    band(160, 2); band(152, 3); band(128, 2); band(120, 1)
    for (x0, y0, x1, y1) in ((80, 80, W - 80, 80), (80, H - 80, W - 80, H - 80), (80, 80, 80, H - 80), (W - 80, 80, W - 80, H - 80)):
        vine(x0, y0, x1, y1, 18, 160, 3); L = math.hypot(x1 - x0, y1 - y0); k = int(L / 80)
        for i in range(k + 1):
            x, y = x0 + (x1 - x0) * i / k, y0 + (y1 - y0) * i / k; rosette(x, y, 26 if i % 2 else 18, 2 if i % 2 else 0, 0 if i % 2 else 2)
    for i in range(0, W, 32):
        for y in (140, H - 140): d.ellipse([i + 10, y - 6, i + 22, y + 6], fill=P[0])
    for j in range(0, H, 32):
        for x in (140, W - 140): d.ellipse([x - 6, j + 10, x + 6, j + 22], fill=P[0])
    band(40, 2); band(32, 0); band(12, 3)
    img = np.asarray(im.resize((768, 512), Image.LANCZOS)).astype(float)
    g = img.mean(2, keepdims=True); img = g + (img - g) * .75
    wear = ndimage.zoom(tile_noise(256, 4, 4, seed), (2, 3), order=1)
    img = img * .8 + 18
    return img * (.85 + .22 * wear)[..., None] * (.93 + .1 * np.random.default_rng(seed).random((512, 768)))[..., None]


rugs = [rug(1, [(122, 38, 32), (36, 44, 70), (206, 184, 140), (150, 110, 60)]), rug(2, [(44, 58, 84), (120, 50, 40), (200, 186, 150), (90, 120, 120)]),
        rug(3, [(150, 120, 80), (90, 60, 44), (220, 205, 175), (110, 110, 80)]), rug(4, [(70, 84, 64), (110, 60, 44), (200, 190, 160), (140, 120, 70)])]
save(np.concatenate([np.concatenate(rugs[:2], 1), np.concatenate(rugs[2:], 1)], 0), 'rugs', 78)

# paintings, 4 x 3
A = Image.new('RGB', (1536, 864))
for i, k in enumerate(ART):
    im = Image.open(f'{SRC}/art/c_{k}.jpg').convert('RGB'); w, h = im.size; t = 4 / 3
    cw, ch = (h * t, h) if w / h > t else (w, w / t); cw, ch = cw * .97, ch * .97
    A.paste(im.crop((int((w - cw) / 2), int((h - ch) / 2), int((w + cw) / 2), int((h + ch) / 2))).resize((384, 288), Image.LANCZOS), ((i % 4) * 384, (i // 4) * 288))
A.save(f'{ASSETS}/art.webp', quality=80, method=5)
