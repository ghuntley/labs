"""Paints the foliage atlas: 4x2 cells. 0 leaves, 1 fir, 2 grass, 3 reeds, 4 fern frond, 5 autumn leaves, 6 whole fir, 7 whole broadleaf.
foliage_n.webp carries its relief and roughness."""
import math, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage
from pack import OUT

S = 512; rng = np.random.default_rng(11)
atlas = Image.new('RGBA', (S * 4, S * 2))


def col(base, k=1.0, j=.12):
    return tuple(int(np.clip(c * k * rng.uniform(1 - j, 1 + j), 0, 255)) for c in base) + (255,)


def leaf(d, x, y, a, L, W, c):
    ca, sa = math.cos(a), math.sin(a)
    pts = [(x + ca * L * t - sa * W * math.sin(t * math.pi) * s, y + sa * L * t + ca * W * math.sin(t * math.pi) * s) for s in (1, -1) for t in (np.linspace(0, 1, 7) if s > 0 else np.linspace(1, 0, 7))]
    d.polygon(pts, fill=c); d.line([(x, y), (x + ca * L * .9, y + sa * L * .9)], fill=tuple(int(v * .75) for v in c[:3]) + (255,), width=1)


def cluster(base, n=420):
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for i in range(7):
        a = i / 7 * 6.28; d.line([(S / 2, S / 2), (S / 2 + math.cos(a) * 170, S / 2 + math.sin(a) * 170)], fill=(60, 45, 30, 255), width=5)
    for i in range(n):
        a = rng.uniform(0, 6.28); r = 200 * math.sqrt(rng.random()) * (0.85 + .15 * math.sin(a * 5))
        x, y = S / 2 + math.cos(a) * r, S / 2 + math.sin(a) * r
        leaf(d, x, y, a + rng.uniform(-1, 1), rng.uniform(26, 44), rng.uniform(8, 13), col(base, .55 + .6 * i / n + (S / 2 - y) / 900))
    return im


def needles(d, x0, y0, x1, y1, L, base, k=1):
    d.line([(x0, y0), (x1, y1)], fill=(55, 40, 28, 255), width=3)
    n = int(math.hypot(x1 - x0, y1 - y0) / 3); a = math.atan2(y1 - y0, x1 - x0)
    for i in range(n):
        t = i / n; x, y = x0 + (x1 - x0) * t, y0 + (y1 - y0) * t
        for s in (-1, 1):
            b = a + s * rng.uniform(.6, 1.1); l = L * (1 - t * .6) * rng.uniform(.7, 1.2)
            d.line([(x, y), (x + math.cos(b) * l, y + math.sin(b) * l)], fill=col(base, k * rng.uniform(.7, 1.2)), width=2)


def fir():
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for i in range(9):
        t = .1 + i * .09; y = S - 20 - t * (S - 60); w = 190 * (1 - t * .8)
        for s in (-1, 1): needles(d, S / 2, y, S / 2 + s * w, y - w * .6, 22, (48, 72, 44))
    needles(d, S / 2, S - 10, S / 2, 20, 26, (52, 78, 46), 1.1)
    return im


def blades(n, base, hmin, hmax, w, heads=False):
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for i in range(n):
        x = rng.normal(S / 2, 90); x = min(max(x, 60), S - 60); h = rng.uniform(hmin, hmax); bend = rng.uniform(-90, 90); c = col(base, rng.uniform(.6, 1.2))
        ww = w * rng.uniform(.7, 1.3); L, R = [], []
        for t in np.linspace(0, 1, 8):
            px, py = x + bend * t * t, S - h * t; L.append((px - ww * (1 - t), py)); R.append((px + ww * (1 - t), py))
        d.polygon(L + R[::-1], fill=c)
        if heads and rng.random() < .3: d.ellipse((x + bend * .8 - 7, S - h * .95 - 10, x + bend * .8 + 7, S - h * .95 + 40), fill=(70, 48, 30, 255))
    return im


def frond():
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    for k, (ang, L) in enumerate(((-1.57, 470), (-2.1, 380), (-1.05, 380), (-2.5, 260), (-.65, 260))):
        for i in range(22):
            t = i / 22; x = S / 2 + math.cos(ang) * L * t; y = S - 5 + math.sin(ang) * L * t + 60 * t * t * abs(math.cos(ang)) * 2
            for s in (-1, 1): leaf(d, x, y, ang + s * 1.2, 70 * math.sin(min(1, t + .15) * math.pi) * L / 470 + 8, 9, col((62, 96, 40), .7 + .5 * t))
    return im


def wholefir():
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    d.rectangle((S / 2 - 8, 300, S / 2 + 8, S), fill=(50, 38, 30, 255))
    for i in range(26):
        t = i / 26; y = 450 - t * 430; w = 120 * (1 - t) ** .9 + 8
        for s in (-1, 1):
            for k in range(3): needles(d, S / 2, y - k * 6, S / 2 + s * w * rng.uniform(.8, 1.05), y + 18 * (1 - t) + k * 3, 14, (44, 66, 42), .7 + .4 * t + .1 * k)
    return im


def wholetree():
    im = Image.new('RGBA', (S, S)); d = ImageDraw.Draw(im)
    d.polygon([(S / 2 - 16, S), (S / 2 + 16, S), (S / 2 + 8, 250), (S / 2 - 8, 250)], fill=(62, 50, 40, 255))
    blobs = [(rng.normal(S / 2, 70), rng.normal(200, 55), rng.uniform(60, 100)) for _ in range(12)]
    for i in range(2600):
        bx, by, br = blobs[i % 12]; a = rng.uniform(0, 6.28); r = br * math.sqrt(rng.random())
        x, y = bx + math.cos(a) * r, by + math.sin(a) * r
        if 10 < x < S - 10 and 10 < y < 400: leaf(d, x, y, a, 20, 8, col((70, 92, 44), .5 + .5 * i / 2600 + (200 - y) / 500))
    return im


cells = [cluster((72, 96, 44)), fir(), blades(160, (98, 112, 56), 150, 420, 6), blades(60, (104, 108, 62), 300, 500, 6, True),
         frond(), cluster((150, 96, 40)), wholefir(), wholetree()]
for i, c in enumerate(cells): atlas.paste(c, ((i % 4) * S, (i // 4) * S))
a = np.asarray(atlas).copy(); solid = a[..., 3] > 0
idx = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True)
a[..., :3] = a[idx[0], idx[1], :3]
Image.fromarray(a).save(OUT + '/tex/foliage.webp', quality=85, method=5)

# Each leaf domes toward its middle; waxy green leaves are glossier than dry grass and bark.
f = a[..., :3].astype(np.float32) / 255; lum = f.mean(2)
edge = np.minimum(ndimage.distance_transform_edt(solid), 8) / 8
h = ndimage.gaussian_filter(lum * 2.5 + edge * 0.8, 1.5)
dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 4; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 4
n = np.dstack([-dx, dy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
base = np.kron(np.array([[.55, .7, .75, .8], [.6, .8, .75, .7]]), np.ones((S, S)))
rough = np.clip(base + (0.3 - lum) * 0.4 + np.where(f[..., 0] > f[..., 1] * 1.1, .15, 0), .4, .95)
out = np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, rough])
Image.fromarray((np.clip(out, 0, 1) * 255 + .5).astype(np.uint8)).resize((S * 2, S), Image.LANCZOS).save(OUT + '/tex/foliage_n.webp', quality=80)
