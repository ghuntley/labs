# Close-up relief for what people wear, tileable: R woven cloth, G pebbled leather, B corduroy.
#   python3 tests/spaceballs/cast/weave.py
import os, math, sys
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from geo import noise

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/spaceballs/assets/cast/weave.webp')
n = 256; y, x = (np.mgrid[0:n, 0:n] + .5) / n
k = 32; u, v = x * k, y * k; over = ((np.floor(u) + np.floor(v)) % 4) < 2
twill = np.where(over, np.sin((v % 1) * math.pi), np.sin((u % 1) * math.pi) * .8)
cloth = (twill - twill.mean()) * 1.6 + noise(n, 6, 1) * .4 + noise(n, 1, 2) * .3
r = np.random.default_rng(5); pts = r.random((700, 2))
tile = np.concatenate([pts + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)])
d, _ = cKDTree(tile).query(np.stack([x.ravel(), y.ravel()], 1), k=2)
peb = np.clip((d[:, 1] - d[:, 0]) * 90, 0, 1).reshape(n, n)
leather = ndimage.gaussian_filter(peb, .8, mode='wrap'); leather = (leather - leather.mean()) / leather.std() * .8 + noise(n, 5, 3) * .5
cord = np.sin(x * math.pi * 2 * 24) * 1.2 + noise(n, 1.5, 4) * .35
os.makedirs(os.path.dirname(OUT), exist_ok=True)
Image.fromarray((np.clip(np.stack([cloth, leather, cord], -1) * .2 + .5, 0, 1) * 255 + .5).astype(np.uint8)).save(OUT, quality=88, method=6)
