"""Bakes the tileable lava field assets/fx/lava.webp.
    python3 tests/shrek/fx/lava.py
R = heat of the molten flow (swirled filaments), G = distance into a crust plate (0 in the cracks), B = crust relief.
"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../gfx'))
from fetch import out
from gen import fbm, cells, norm, ss, grid, rng

N = 1024


def warp(a, dx, dy):
    y, x = np.mgrid[0:N, 0:N].astype(np.float32)
    return ndimage.map_coordinates(a, [y + dy * N, x + dx * N], order=1, mode='grid-wrap')


def ridge(a): return np.clip(1 - np.abs(a), 0, 1)


if __name__ == '__main__':
    wx, wy = fbm(N, 3, 3, 1) * .06, fbm(N, 3, 3, 2) * .06
    base = warp(fbm(N, 4, 5, 3), wx, wy)
    vx, vy = warp(fbm(N, 5, 3, 4), wx, wy) * .03, warp(fbm(N, 5, 3, 5), wx, wy) * .03
    fil = warp(ridge(fbm(N, 6, 4, 6) * 1.2) ** 3, wx + vx, wy + vy)
    fil2 = warp(ridge(fbm(N, 14, 3, 7) * 1.3) ** 4, wx * .7 + vx, wy * .7 + vy)
    heat = norm(base * .55 + fil * 1.3 + fil2 * .6)

    k = 7; r = rng(9)
    pts = np.array([[(i + .5 + r.uniform(-.4, .4)) / k, (j + .5 + r.uniform(-.4, .4)) / k] for i in range(k) for j in range(k)])
    d1, d2, i = cells(N, len(pts), 9, warp=.012, jitter=pts)
    e1 = (d2 - d1) * k
    d1b, d2b, _ = cells(N, 260, 10, warp=.006)
    e2 = (d2b - d1b) * 16
    per = r.random(len(pts))[i]
    plate = np.clip(e1 * 1.6 * (.6 + .8 * per), 0, 1)
    plate = plate * (.55 + .45 * np.clip(e2 * 3, 0, 1))
    plate = np.clip(plate + fbm(N, 20, 3, 11) * .06, 0, 1)

    relief = norm(fbm(N, 16, 5, 12) * .6 + ridge(fbm(N, 8, 4, 13)) * 1.2) * ss(0, .5, plate)
    img = np.dstack([heat, plate, relief])
    Image.fromarray((img * 255 + .5).astype(np.uint8)).save(out('assets/fx/lava.webp'), 'WEBP', quality=90, method=5)
    print('lava', os.path.getsize(out('assets/fx/lava.webp')) // 1024, 'KiB')
