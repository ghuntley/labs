# python3 probes.py : light probes that give polished hulls something to reflect in open space.
# 256 x 128 RGBE, top row up, u = 0.5 along the sun's bearing.
import os, sys, gzip
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.append(os.path.join(HERE, '../../art'))
from pack import OUT

W, H = 256, 128
az = ((np.arange(W) + .5) / W - .5) * 2 * np.pi; el = (.5 - (np.arange(H) + .5) / H) * np.pi
A, E = np.meshgrid(az, el); D = np.stack([np.cos(E) * np.cos(A), np.sin(E), np.cos(E) * np.sin(A)], -1)
rng = np.random.default_rng(2)


def d(a, e): return np.array([np.cos(e) * np.cos(a), np.sin(e), np.cos(e) * np.sin(a)])
def lobe(a, e, p): return np.maximum(D @ d(a, e), 0) ** p


def save(img, name):
    m = img.max(-1); e = np.ceil(np.log2(np.maximum(m, 1e-9))); s = 256 / 2.0 ** e
    o = np.dstack([np.clip(img * s[..., None], 0, 255), np.where(m > 1e-9, e + 128, 0)]).astype(np.uint8)
    open(f'{OUT}/space/{name}.bin', 'wb').write(gzip.compress(o.tobytes(), 9, mtime=0))


def base():
    n = np.array([.3, .8, .5]); n /= np.linalg.norm(n)
    band = np.exp(-(D @ n) ** 2 / .03)
    img = np.ones((H, W, 3)) * [.02, .025, .035] + band[..., None] * [.10, .10, .12]
    img += lobe(0, .4, 6)[..., None] * np.array([1, .95, .9]) * .8 + lobe(0, .4, 60)[..., None] * 6
    img += lobe(2.6, .5, 4)[..., None] * np.array([.5, .65, 1.]) * .5   # cool counter light
    return img


def ranks(img, col, k, e0=-.1):
    # rows of distant drives
    for j in range(6):
        for i in range(40):
            a = 1.2 + i * .07; e = e0 + j * .07
            x, y = int((a / (2 * np.pi) + .5) * W) % W, int((.5 - e / np.pi) * H); img[y, x] += np.array(col) * k
    return img


save(ranks(base(), [.7, .8, 1], 8), 'env_void')
img = base(); pl = np.clip((D @ d(2.2, -.5) - .55) * 4, 0, 1) * np.clip(D @ d(.8, .2) + .6, 0, 1)
save(img + pl[..., None] * np.array([1, .75, .5]) * 1.6, 'env_jupiter')
img = base() * .7
for _ in range(14): img += lobe(rng.uniform(-3, 3), rng.uniform(-.5, .3), rng.uniform(8, 40))[..., None] * np.array([1, .45, .15]) * rng.uniform(.5, 2.5)
img += np.exp(-((E + .25) / .25) ** 2)[..., None] * np.array([.5, .15, .05])
save(img, 'env_battle')
