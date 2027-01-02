"""Separates the clouds of the renderer's daylight panorama (Poly Haven, CC0) into a map the pier's sky relights.
   python3 tests/dark-city/act4/clouds.py      (needs numpy, scipy and pillow)
The upper half of the panorama is kept. R: cover. G: light within each cloud. B: how open that part is to a low sun."""
import os
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/dark-city/assets/')
RANGE = 3.618  # ceiling of gfx/env/day.webp, see js/gfx/meta.js


def ss(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def blur(x, s): return ndimage.gaussian_filter(x, s, mode=('nearest', 'wrap'))


a = (np.asarray(Image.open(ROOT + 'gfx/env/day.webp').convert('RGB')) / 255.) ** 2 * RANGE
H, W, _ = a.shape; h = H // 2; a = a[:h]
el = ((1 - (np.arange(h) + .5) / h) * 90)[:, None]

# Clear sky is far bluer than cloud; how blue depends on height and on nearness to the sun.
r = a[..., 0] / np.maximum(a[..., 2], 1e-3)
row = np.percentile(r, 8, axis=1)[:, None]
low = ndimage.minimum_filter(r.reshape(h // 8, 8, W // 8, 8).min((1, 3)), (5, 9), mode=('nearest', 'wrap'))
base = np.clip(ndimage.zoom(blur(low, 3), 8, order=1), row - 0.05, row + 0.12)
m = ss(base + 0.08, np.maximum(base + 0.32, 0.62), r)
m *= ss(3.5, 7.5, el)  # the lowest band is haze
# Close the gaps that blue shadows leave inside clouds.
hard = m > 0.5
solid = ndimage.binary_fill_holes(ndimage.binary_closing(hard, iterations=2) | hard)
m = np.maximum(m, blur(ndimage.binary_erosion(solid, iterations=2).astype(float), 1.5))
m = blur(m, 0.6)

# Light within each cloud, against its own surroundings so that clouds near the sun and far from it agree.
# Only the solid inside is trusted; its values are carried out over the soft edges.
lg = np.log(np.maximum(a @ [0.2126, 0.7152, 0.0722], 0.02))
w = ss(0.6, 0.95, ndimage.minimum_filter(m, 3)) + 1e-4
ref = 0.6 * blur(lg * w, 20) / blur(w, 20) + 0.4 * blur(lg * w, 160) / blur(w, 160)
lit = np.clip(0.55 + (lg - ref) * 1.3, 0, 1)
carry = np.full_like(lit, 0.55)
for s_ in (40, 12, 4, 1.5):
    ww = blur(w, s_); carry = carry + (blur(lit * w, s_) / ww - carry) * ss(0.002, 0.05, ww)
lit = carry + (lit - carry) * ss(0.3, 0.9, w)

# Openness to the sun: tops and one flank catch it, the body behind them falls into shade.
occ = sum(np.roll(np.roll(m, i * 2, 0), i * 3, 1) for i in range(1, 14)) / 13
open_ = np.clip(1.25 - blur(occ, 2.0) * 1.3, 0, 1)

out = np.stack([m, lit, open_], -1)
Image.fromarray((np.clip(out, 0, 1) * 255 + .5).astype(np.uint8)).save(ROOT + 'act4/clouds.webp', quality=90, method=6)
print('clouds', os.path.getsize(ROOT + 'act4/clouds.webp'))
