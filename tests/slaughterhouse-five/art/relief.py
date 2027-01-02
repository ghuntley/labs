"""Normal and roughness maps for the painted wallpapers: the print stands slightly proud of the paper and catches a little sheen."""
import os
import numpy as np
from PIL import Image
from scipy import ndimage

A = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/slaughterhouse-five/assets')
PAPERS = {'floral': (0.85, 0.7, 0.5), 'damask': (0.85, 0.55, 1.0), 'stripe': (0.85, 0.7, 0.5)}   # paper, print, relief


def grain(n, f, seed):
    g = ndimage.zoom(np.random.default_rng(seed).standard_normal((f, f)), n / f, order=3, mode='grid-wrap')
    return g / g.std()


def relief(name):
    paper, ink, k = PAPERS[name]
    l = np.asarray(Image.open(f'{A}/t_{name}.webp').convert('L')).astype(float) / 255; n = l.shape[0]
    ground = np.percentile(l, 80)
    p = np.clip(np.abs(l - ground) / max(np.percentile(np.abs(l - ground), 98), 1e-3), 0, 1)
    p = ndimage.gaussian_filter(p, 1.2, mode='wrap')
    fine = grain(n, 128, 7) * 0.6 + grain(n, 64, 8) * 0.4
    h = p * 2.0 * k + fine * 0.12
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2
    nx, ny = -dx * 0.6, dy * 0.6
    r = paper + (ink - paper) * p + fine * 0.02
    out = np.dstack([nx * 0.5 + 0.5, ny * 0.5 + 0.5, r])
    Image.fromarray((np.clip(out, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{A}/n_{name}.webp', quality=80, method=5)


def build():
    for name in PAPERS: relief(name)


if __name__ == '__main__': build()
