"""Bakes tileable water textures: water_n.webp (normal xy, foam) and scum.webp (R duckweed, G patches, B flow streaks)."""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../gfx'))
from fetch import out
from gen import fbm, cells, norm, grid, rng, ss

n = 512
x, y = grid(n); r = rng(4)
h = np.zeros((n, n))
for i in range(40):  # sum of directional wave trains with integer wave numbers so it tiles
    a = r.normal(0, 1.0) if i % 3 else r.uniform(0, 6.28); f = r.uniform(3, 22)
    kx, ky = round(np.cos(a) * f), round(np.sin(a) * f)
    if kx == 0 and ky == 0: continue
    ph = 2 * np.pi * (kx * x + ky * y) + r.uniform(0, 6.28) + fbm(n, 3, 2, i) * 1.5
    h += (1 - np.abs(np.sin(ph))) ** 1.5 / f ** 1.1 if i % 2 else np.sin(ph) / f ** 1.1
h += fbm(n, 8, 4, 3) * h.std() * .5
gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)); gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0))
s = .35 / gx.std()
d1, d2, _ = cells(n, 300, 5, warp=.02); e1, e2, _ = cells(n, 1200, 6, warp=.01)
foam = np.clip((1 - ss(0, .012, d2 - d1)) * .6 + (1 - ss(0, .006, e2 - e1)) * .5, 0, 1) * (.4 + .6 * norm(fbm(n, 6, 4, 7)))
foam = norm(ndimage.gaussian_filter(foam, 1, mode='wrap') + norm(fbm(n, 10, 4, 8)) * .5)
img = np.dstack([np.clip(.5 - gx * s * .5, 0, 1), np.clip(.5 - gy * s * .5, 0, 1), foam])
Image.fromarray((img * 255).astype(np.uint8)).save(out('assets/nature/water_n.webp'), 'WEBP', quality=90, method=5)

# scum: R duckweed specks, G broad patches, B streaks
sp = np.zeros((n, n)); pts = r.integers(0, n, (26000, 2)); sp[pts[:, 0], pts[:, 1]] = r.uniform(.5, 1, len(pts))
sp = np.clip(ndimage.gaussian_filter(sp, 1.1, mode='wrap') * 7, 0, 1)
patch = norm(fbm(n, 3, 5, 11))
streak = norm(fbm(n, 6, 5, 12, aniso=(.25, 2)))
Image.fromarray((np.dstack([sp, patch, streak]) * 255).astype(np.uint8)).save(out('assets/nature/scum.webp'), 'WEBP', quality=88, method=5)
