"""Tileable close-up grain shared by every creature: rg slope, b height.
  python tests/stormlight/art/beasts/detail.py"""
import os
import numpy as np
from scipy import ndimage
from scipy.spatial import cKDTree
from PIL import Image

N = 256; R = np.random.default_rng(5); y, x = np.mgrid[0:N, 0:N] / N
def fbm(s, o=4):
    t = 0
    for i in range(o):
        n = ndimage.gaussian_filter(R.normal(size=(N, N)), s / 2 ** i, mode='wrap'); t = t + n / n.std() * 0.5 ** i
    return t
def worley(k):
    d, _ = cKDTree(R.random((k, 2)), boxsize=1).query(np.stack([x.ravel(), y.ravel()], 1) % 1, k=2); return d[:, 0].reshape(N, N) * k ** 0.5, (d[:, 1] - d[:, 0]).reshape(N, N) * k ** 0.5
d1, e = worley(500); p1, _ = worley(160)
h = 0.5 * fbm(10) + 0.8 * np.clip(e * 3, 0, 1) - 1.2 * np.clip(1 - p1 * 3.5, 0, 1)
h = ndimage.gaussian_filter(h, 0.7, mode='wrap'); h = (h - h.mean()) / h.std()
gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5
img = np.stack([0.5 - gx * 0.5, 0.5 - gy * 0.5, 0.5 + h * 0.18], -1)
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../../games/stormlight/assets/beasts/grain.webp')
Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(out, 'WEBP', quality=90); print(os.path.getsize(out))
