# Evens out broad light and dark patches in a tiled scan, which otherwise show as a repeating grid across a street.
#   python3 tests/time-enough-for-love/art/even.py [names...]   (run after borrow.py)
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage

TEXDIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/time-enough-for-love/assets/tex')


def even(a, k=.85, s=20):
    low = ndimage.gaussian_filter(a, a.shape[0] / s, mode='wrap')
    return a - (low - a.mean()) * k


for n in sys.argv[1:] or ['cobble']:
    p = f'{TEXDIR}/{n}.webp'; a = np.asarray(Image.open(p).convert('RGB'), np.float32)
    lum = a.mean(-1); gain = np.clip(even(lum) / np.maximum(lum, 8), .6, 1.7)
    Image.fromarray(np.clip(a * gain[..., None], 0, 255).astype(np.uint8)).save(p, quality=88, method=6)
    p = f'{TEXDIR}/{n}_n.webp'; a = np.asarray(Image.open(p).convert('RGB'), np.float32).copy()
    a[..., 2] = even(a[..., 2])
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(p, quality=90, method=6)
