"""Tileable detail for armour and carapace, appended to the character detail array by js/chars.js.

  python forge.py [OUT_DIR]

armour.webp, four cells of 256 side by side, each r, g = normal and b = tone:
  11 chitin: pitted, finely striated along v
  12 polished plate: faint hammering and brushed streaks along v
  13 mail
  14 mottling (r broad, g fine, b speckles), used as masks
"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree

OUT = sys.argv[1] if len(sys.argv) > 1 else '../../../games/stormlight/assets'
C = 256
y, x = np.mgrid[0:C, 0:C] / C


def fbm(base=4, octaves=5, seed=0, stretch=1):
    r = np.random.default_rng(seed); out = np.zeros((C, C)); amp = 1
    for o in range(octaves):
        f = base * 2 ** o; fy = max(1, f // stretch); g = r.random((fy, f))
        out += ndimage.zoom(g, (C / fy, C / f), order=3, mode='grid-wrap', grid_mode=True) * amp; amp *= 0.5
    return (out - out.min()) / (out.max() - out.min())


def cells(n, seed, wob=0.0):
    r = np.random.default_rng(seed); P = r.random((n, 2))
    q = np.stack([x + wob * (fbm(6, 3, seed + 1) - 0.5), y + wob * (fbm(6, 3, seed + 2) - 0.5)], -1) % 1
    d, i = cKDTree(P, boxsize=1).query(q.reshape(-1, 2), 2)
    return d[:, 0].reshape(C, C), d[:, 1].reshape(C, C), i[:, 0].reshape(C, C)


def cell(h, k, tone):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return np.stack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, tone], -1)


def chitin():
    r = np.random.default_rng(3)
    d1, d2, i = cells(420, 4); size = r.uniform(0.004, 0.014, 420)[i]
    pits = np.exp(-(d1 / size) ** 2)
    d1b, d2b, ib = cells(60, 5, 0.05); bumps = np.clip(1 - d1b / 0.08, 0, 1) ** 0.7
    stri = fbm(32, 3, 6, 8); broad = fbm(4, 4, 7)
    h = 0.35 * bumps + 0.5 * (stri - 0.5) + 0.4 * broad - 0.6 * pits
    h = ndimage.gaussian_filter(h, 0.8, mode='wrap')
    return cell(h, 3.0, 0.5 + (broad - 0.5) * 0.35 + (stri - 0.5) * 0.25 + (bumps - 0.4) * 0.15 - pits * 0.25)


def plate():
    d1, d2, i = cells(90, 8, 0.04); ham = np.clip(d1 / 0.07, 0, 1.2) ** 2
    brush = fbm(64, 2, 9, 16); broad = fbm(3, 4, 10)
    h = ndimage.gaussian_filter(0.5 * ham + 0.6 * broad, 2, mode='wrap') + 0.05 * brush
    return cell(h, 2.5, 0.5 + (broad - 0.5) * 0.2 + (brush - 0.5) * 0.12)


def mail():
    n = 16; h = np.zeros((C, C))
    for row in range(n * 2):
        for col in range(n):
            cx, cy = (col + 0.5 * (row % 2)) / n, row / (n * 2)
            dx, dy = (x - cx + 0.5) % 1 - 0.5, (y - cy + 0.5) % 1 - 0.5
            near = (np.abs(dx) < 1 / n) & (np.abs(dy) < 1 / n)
            if not near.any(): continue
            d = np.hypot(dx[near], dy[near] * 1.2) * n
            h[near] = np.maximum(h[near], np.sqrt(np.clip(1 - ((d - 0.45) / 0.16) ** 2, 0, 1)) * (0.8 + 0.4 * dy[near] * n))
    h = ndimage.gaussian_filter(h, 0.6, mode='wrap')
    return cell(h, 2.0, 0.15 + 0.7 * np.clip(h, 0, 1))


def mottle():
    d1, d2, i = cells(200, 12, 0.06); r = np.random.default_rng(1)
    sp = np.clip(1 - d1 / r.uniform(0.01, 0.035, 200)[i], 0, 1) * (r.random(200)[i] > 0.4)
    return np.stack([fbm(3, 5, 13), fbm(12, 4, 14), ndimage.gaussian_filter(np.clip(sp * 2, 0, 1), 0.7, mode='wrap')], -1)


if __name__ == '__main__':
    A = np.concatenate([chitin(), plate(), mail(), mottle()], 1)
    Image.fromarray((np.clip(A, 0, 1) * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/tex/armour.webp', quality=88, method=5)
    print('armour', os.path.getsize(f'{OUT}/tex/armour.webp') // 1024, 'KB')
