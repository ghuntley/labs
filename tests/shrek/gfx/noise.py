"""Bakes tileable noise for clouds and effects.
    python3 tests/shrek/gfx/noise.py
assets/gfx/clouds.webp: R billowy cloud density, G wispy fbm, B fine erosion."""
import sys, os
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch import out
from gen import fbm, cells, norm, grid, rng
from scipy import ndimage

n = 512


def worley(k, seed):
    r = rng(seed)
    pts = np.array([[(i + r.random()) / k, (j + r.random()) / k] for i in range(k) for j in range(k)])
    d1, _, _ = cells(n, k * k, seed, jitter=pts)
    return 1 - np.clip(d1 * k, 0, 1)


def warp(a, dx, dy):
    y, x = np.mgrid[0:n, 0:n].astype(float)
    return ndimage.map_coordinates(a, [y + dy, x + dx], order=1, mode='grid-wrap')


w = worley(5, 1) * .55 + worley(10, 2) * .3 + worley(20, 3) * .15
f = norm(fbm(n, 4, 6, 4, gain=.55))
dx, dy = fbm(n, 2, 2, 5) * 10, fbm(n, 2, 2, 6) * 10
cloud = norm(warp(f * .6 + w * .4, dx, dy))
wisp = norm(warp(fbm(n, 3, 6, 7, gain=.6, aniso=(.6, 1.4)), dx * 2, dy * 2))
ero = norm(worley(12, 8) * .5 + worley(24, 9) * .25 + norm(fbm(n, 12, 3, 10)) * .25)
img = np.dstack([cloud, wisp, ero])
Image.fromarray((img * 255 + .5).astype(np.uint8)).save(out('assets/gfx/clouds.webp'), 'WEBP', quality=88, method=6)
