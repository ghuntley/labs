"""Bakes seamless canopy surfaces (albedo, normal, roughness, height) from the foliage atlas, for warren walls and far foliage,
and a normal map for the atlas itself."""
import numpy as np
from PIL import Image
from scipy import ndimage
from pack import OUT, save_img
from textures import height
from noise import spectral, norm01

T = ['cotton', 'cotton2', 'dry', 'dry2', 'lush', 'bloom', 'bloom2', 'teal', 'fern', 'yfern', 'hair', 'weed', 'crop', 'twigs', 'frond', 'pods']
atlas = Image.open(f'{OUT}/tex/foliage.webp').convert('RGBA'); S = atlas.width // 4
def tile(n): i = T.index(n); return atlas.crop((i % 4 * S, i // 4 * S, i % 4 * S + S, i // 4 * S + S))


def normals(h, k, mode='wrap'):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    nr = np.stack([-gx, gy, np.ones_like(h)], -1); return nr / np.linalg.norm(nr, axis=-1, keepdims=True)


def leaves():
    a = np.asarray(atlas.resize((1024, 1024), Image.LANCZOS), np.float32) / 255
    L = a[..., :3].mean(-1); al = a[..., 3]
    h = ndimage.gaussian_filter(al, 5) * 0.6 + ndimage.gaussian_filter(L * al, 1.0) * 1.6
    nr = normals(h, 6)
    save_img(np.stack([nr[..., 0] * .5 + .5, nr[..., 1] * .5 + .5, np.clip(1 - L * 1.5, 0, 1)], -1), 'tex/foliage_n.webp', 80)


def bake(name, tiles, bg, n=1024, count=900, seed=1, sat=0.8, size=(0.13, 0.3)):
    r = np.random.default_rng(seed)
    col = np.ones((n, n, 3), np.float32) * bg; h = np.zeros((n, n), np.float32)
    # broad mounds that the sprays gather on, so the mass has body at a distance
    mound = norm01(spectral(n, 3.2, seed + 50, lo=4, hi=14)).astype(np.float32)
    src = [tile(t) for t in tiles]
    order = []
    for k in range(count):
        y, x = r.integers(0, n, 2); order.append((mound[y, x] * 0.7 + r.random() * 0.3, y, x))
    for k, (u, y, x) in enumerate(sorted(order)):
        u = k / count; s = int(r.uniform(*size) * n)
        im = src[r.integers(len(src))].resize((s, s), Image.BILINEAR).rotate(r.uniform(0, 360), expand=True, resample=Image.BILINEAR)
        a = np.asarray(im, np.float32) / 255; m = a.shape[0]
        ys = (np.arange(m) + y - m // 2) % n; xs = (np.arange(m) + x - m // 2) % n; ix = np.ix_(ys, xs)
        al = a[..., 3:4]; g = (0.4 + 0.8 * u) * r.uniform(0.85, 1.15) * r.uniform(0.93, 1.07, 3)
        col[ix] = col[ix] * (1 - al) + a[..., :3] * g * al
        yy, xx = np.mgrid[0:m, 0:m] / m - 0.5; dome = np.clip(1 - (xx ** 2 + yy ** 2) * 4, 0, 1)
        hh = u * 0.8 + dome * 0.15 + a[..., :3].mean(-1) * 0.25
        h[ix] = h[ix] * (1 - al[..., 0]) + hh * al[..., 0]
    ao = np.clip(1 - (ndimage.gaussian_filter(h, 12, mode='wrap') - h) * 2.2, 0.45, 1)
    col = col * ao[..., None]
    L = col.mean(-1, keepdims=True); col = L + (col - L) * sat
    col = np.clip(col * (0.34 / col.mean()), 0, 1)
    nr = normals(ndimage.gaussian_filter(h, 1.2, mode='wrap') + ndimage.gaussian_filter(h, 8, mode='wrap'), 9)
    save_img(col, f'tex/{name}.webp', 80); height(name, ndimage.gaussian_filter(h, 2.5, mode='wrap') * 0.7 + ndimage.gaussian_filter(h, 10, mode='wrap') * 0.3)
    save_img(np.stack([nr[..., 0] * .5 + .5, nr[..., 1] * .5 + .5, 0.95 - 0.3 * h], -1), f'tex/{name}_n.webp', 80, (512, 512))


leaves()
bake('canopy', ['lush', 'lush', 'cotton', 'cotton2', 'cotton2', 'teal', 'fern', 'lush'], (0.04, 0.06, 0.03))
bake('canopydry', ['dry', 'dry2', 'dry', 'twigs', 'dry'], (0.07, 0.05, 0.03), seed=2, sat=0.85)
print('canopy done')
