"""Assembles the foliage atlas (4x2 cells): broadleaf, small leaf, beech, conifer, bare twigs, fern, grass, flowers.
The first four cells are the boughs grown and rendered in Blender by boughs.py; the rest are painted here.
Leaves are kept near-neutral so the runtime can tint them by species and season.
python build_flora.py SRC OUT"""
import sys, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

SRC, OUT = sys.argv[1], sys.argv[2]; S = 512; SS = 2; N = S * SS
R = random.Random(4)


def cell(): im = Image.new('RGBA', (N, N), (0, 0, 0, 0)); return im, ImageDraw.Draw(im)


def shade(v, warm=0.):
    v = max(0, min(1, v)); return (int(255 * min(1, v * (1 + warm))), int(255 * v), int(255 * max(0, v * (1 - warm))), 255)


def leaf(d, x, y, a, L, W, v, kind='oval'):
    ca, sa = math.cos(a), math.sin(a); pts = []
    for side in (1, -1):
        rng = range(0, 13, 2) if side > 0 else range(12, -1, -2)
        for i in rng:
            t = i / 12
            w = math.sin(math.pi * t ** (.8 if kind == 'oval' else .6)) * W
            if kind == 'oak': w *= .7 + .3 * math.sin(t * 18)
            if kind == 'ivy': w = W * (math.sin(math.pi * t ** .5)) * (.75 + .35 * math.cos(t * 9))
            pts.append((x + ca * t * L - sa * w * side, y + sa * t * L + ca * w * side))
    warm = R.uniform(-.08, .1)
    d.polygon(pts, fill=shade(v * .8, warm))
    half = pts[:7] + [(x + ca * L * .5, y + sa * L * .5)]
    d.polygon(half, fill=shade(v, warm))
    d.line([(x, y), (x + ca * L * .9, y + sa * L * .9)], fill=shade(v * 1.15, warm), width=2)


def bough(name, mean=.58, spread=.15):
    """Colour, coverage and normals of a rendered bough, brought to a common level."""
    c, n = (np.load(f'{SRC}/boughs/{name}_{k}.npy').astype(np.float32) for k in 'cn')
    A = c[..., 3]; rgb = c[..., :3] / np.maximum(A, 1e-3)[..., None]
    L = rgb @ np.array([.3, .6, .1], np.float32); m = A > .5
    g = np.maximum(L, 1e-5) ** (1 / 2.2)
    v = np.clip((g - g[m].mean()) / g[m].std() * spread + mean, .08, 1)
    # a little of each leaf's own warmth survives
    hue = np.log((rgb[..., 0] + 1e-4) / (rgb[..., 1] + 1e-4)); hue = np.clip((hue - np.median(hue[m])) * .25, -.12, .15)
    hue = ndimage.gaussian_filter(hue, 1)
    col = np.dstack([v * (1 + hue), v, v * (1 - hue)])
    nv = n[..., :3] / np.maximum(n[..., 3], 1e-3)[..., None] * 2 - 1
    nv[..., 2] = np.maximum(np.abs(nv[..., 2]), .35)
    return shrink(np.dstack([np.clip(col, 0, 1), A])), shrink(np.dstack([nv, A]))


def shrink(a):
    """Resamples to a cell, weighting by coverage."""
    A = a[..., 3:]; pm = np.dstack([a[..., :3] * A, A])
    o = np.dstack([np.asarray(Image.fromarray(pm[..., i].astype(np.float32)).resize((S, S), Image.BOX)) for i in range(4)])
    return np.dstack([o[..., :3] / np.maximum(o[..., 3:], 1e-3), o[..., 3]])


def twigs():
    """A bare bough forking into fine shoots, kept inside the cell."""
    im, d = cell(); r = random.Random(21)

    def fork(x, y, a, L, w, depth):
        seg = 4
        for i in range(seg):
            a += r.uniform(-.16, .16)
            nx, ny = x + math.cos(a) * L / seg, y + math.sin(a) * L / seg
            if not (30 < nx < N - 30 and 30 < ny < N): return
            ww = max(4.5, w * (1 - i / seg * .35)); v = r.uniform(.5, .75)
            d.line([(x, y), (nx, ny)], fill=shade(v, .06), width=int(ww)); d.ellipse([nx - ww / 2, ny - ww / 2, nx + ww / 2, ny + ww / 2], fill=shade(v, .06))
            x, y = nx, ny
            if depth and i >= 1 and r.random() < .6: fork(x, y, a + r.choice((-1, 1)) * r.uniform(.35, .8), L * .6, ww * .65, depth - 1)
        if depth:
            for s in (-1, 1): fork(x, y, a + s * r.uniform(.15, .45), L * .7, w * .6, depth - 1)

    fork(N / 2, N - 8, -math.pi / 2, N * .36, 22, 4)
    for s in (-.75, .75): fork(N / 2, N * .9, -math.pi / 2 + s, N * .28, 13, 3)
    return im


def fern():
    im, d = cell()
    for s in (-.7, -.35, 0, .35, .7):
        x, y, a = N / 2, N - 10, -math.pi / 2 + s
        for i in range(30):
            t = i / 30; a += s * .03 + .004; nx, ny = x + math.cos(a) * 28, y + math.sin(a) * 28
            d.line([(x, y), (nx, ny)], fill=shade(.5), width=5)
            L = 110 * math.sin(math.pi * (t * .9 + .08))
            for s2 in (-1, 1): leaf(d, nx, ny, a + s2 * 1.2, L, 14, R.uniform(.5, .9))
            x, y = nx, ny
    return im


def grass(flowers=False):
    im, d = cell()
    for i in range(150 if not flowers else 60):
        x = N / 2 + R.gauss(0, 170); h = R.uniform(300, 950); bend = R.uniform(-200, 200); w = R.uniform(8, 18); v = R.uniform(.5, 1)
        prev = None
        for k in range(9):
            t = k / 8; px, py, ww = x + bend * t * t, N - h * t, w * (1 - t * .95)
            if prev: d.polygon([prev[0], prev[1], (px + ww, py), (px - ww, py)], fill=shade(v * (.35 + .65 * t), .05))
            prev = ((px - ww, py), (px + ww, py))
    if flowers:
        for i in range(22):
            x, y = N / 2 + R.gauss(0, 180), R.uniform(150, 600); d.line([(x, N), (x + 10, y)], fill=shade(.5), width=6)
            r = R.uniform(22, 40)
            for k in range(6):
                a = k * 1.047; d.ellipse([x + math.cos(a) * r - r * .7, y + math.sin(a) * r - r * .7, x + math.cos(a) * r + r * .7, y + math.sin(a) * r + r * .7], fill=(255, 250, 245, 255))
            d.ellipse([x - 12, y - 12, x + 12, y + 12], fill=(200, 170, 90, 255))
    return im


grown = [bough(k) for k in ('oak', 'small', 'beech')] + [bough('fir', .62, .15)]
painted = [twigs(), fern(), grass(), grass(True)]
atlas = np.zeros((S * 2, S * 4, 4), np.float32); relief = np.zeros((S * 2, S * 4, 2), np.float32)


def bleed(rgb, m):
    """Carries colour into transparent texels so mips keep their hue."""
    idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    return rgb[idx[0], idx[1]]


for i in range(8):
    box = np.s_[(i // 4) * S:(i // 4 + 1) * S, (i % 4) * S:(i % 4 + 1) * S]
    if i < 4:
        a, n = grown[i]; m = a[..., 3] > .4
        nv = n[..., :3] / np.maximum(np.linalg.norm(n[..., :3], axis=-1, keepdims=True), 1e-3)
        relief[box] = bleed(nv[..., :2], m)
    else:
        a = np.asarray(painted[i - 4].resize((S, S), Image.LANCZOS)).astype(np.float32) / 255; m = a[..., 3] > .4
    atlas[box] = np.dstack([bleed(a[..., :3], m), a[..., 3]])
Image.fromarray((np.clip(atlas, 0, 1) * 255 + .5).astype(np.uint8), 'RGBA').save(f'{OUT}/tex/flora.webp', 'WEBP', quality=85, method=5, exact=True)

# relief and roughness: the grown boughs keep their own normals; painted blades dome from their edges; bare twigs stay matt
small = np.asarray(Image.fromarray((np.clip(atlas, 0, 1) * 255).astype(np.uint8), 'RGBA').resize((S * 2, S), Image.LANCZOS), np.float32) / 255
L = small[..., :3].mean(-1); A = small[..., 3]
h = ndimage.gaussian_filter(A, 2.5) * .6 + ndimage.gaussian_filter(L, .8) * .8
n = np.dstack([-ndimage.sobel(h, 1) * 1.2, ndimage.sobel(h, 0) * 1.2, np.ones_like(h)]); n /= np.linalg.norm(n, axis=-1, keepdims=True)
c = S // 2
n[:c, :, :2] = relief[:S].reshape(c, 2, S * 2, 2, 2).mean((1, 3))
rough = np.full_like(L, .55)
for i, r in enumerate((.5, .55, .42, .6, .9, .6, .7, .6)):
    rough[(i // 4) * c:(i // 4 + 1) * c, (i % 4) * c:(i % 4 + 1) * c] = r
rough = np.clip(rough + (.6 - L) * .4, .3, 1)
Image.fromarray((np.clip(np.dstack([n[..., :2] * .5 + .5, rough]), 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/tex/flora_n.webp', 'WEBP', quality=85, method=5)
