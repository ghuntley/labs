"""Packs a height map for the `pbr` material family: R height, G occlusion, B where grime settles.
  python tests/blindsight/light/relief.py height.png earth/wall_h.webp 0.02
or, from a build script:  import relief; d.update(relief.pack(h, 'earth/wall_h.webp', 0.02))
`depth` is the full height range as a share of one texture repeat.
"""
import os, sys
sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__)); ART = os.path.join(HERE, '..', 'art')
sys.path.append(ART)
import numpy as np
from PIL import Image
from scipy import ndimage
from pack import save_img, OUT


def occlusion(h, depth):
    n = len(h); H = h * depth * n; occ = np.zeros_like(H)
    for k in range(12):
        a = (k + 0.5) / 12 * 2 * np.pi; best = np.zeros_like(H)
        for r in (1, 2, 3, 5, 8, 12, 18, 26):
            r2 = max(1, round(r * n / 512)); dx, dy = round(np.cos(a) * r2), round(np.sin(a) * r2)
            if dx or dy: best = np.maximum(best, (np.roll(H, (dy, dx), (0, 1)) - H) / np.hypot(dx, dy))
        occ += best / np.sqrt(1 + best ** 2)
    return np.clip(1 - occ / 12 * 1.6, 0, 1)


def pack(h, path, depth=0.015, size=512):
    """h: 0..1 array or image path. Returns the fields to add to the material."""
    if isinstance(h, str):
        im = Image.open(h); a = np.asarray(im, float); h = (a if a.ndim == 2 else a[..., 0]) / (65535 if a.max() > 255 else 255)
    h = np.asarray(Image.fromarray(np.asarray(h, np.float32)).resize((size, size), Image.BILINEAR), float); h = np.clip(h, 0, 1)
    b = lambda a, s: ndimage.gaussian_filter(a, s, mode='wrap')
    ao = occlusion(h, max(depth, 0.012)); grime = np.clip(0.45 * (1 - b(h, size / 128)) + (b(h, size / 40) - h) * 3 + 0.1, 0, 1)
    full = path if os.path.isabs(path) else os.path.join(OUT, path); os.makedirs(os.path.dirname(full), exist_ok=True)
    save_img(np.dstack([h, b(ao, 0.8), b(grime, 1.2)]), full, 75)
    return dict(family='pbr', heightMap=path, depth=depth, mean=round(float(h.mean()), 3))


if __name__ == '__main__': print(pack(sys.argv[1], sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 0.015))
