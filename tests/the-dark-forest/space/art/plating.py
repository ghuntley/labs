# python3 plating.py : tileable fine plating laid over hulls seen up close.
# r height, g tone (0.8 = unchanged), b roughness offset.
import os, sys
import numpy as np
from scipy import ndimage
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.append(os.path.join(HERE, '../../art'))
from noise import spectral, norm01
from pack import OUT, save_img

n = 1024; rng = np.random.default_rng(4)
H = np.full((n, n), .5, np.float32); C = np.full((n, n), .8, np.float32); R = np.full((n, n), .5, np.float32)


def rect(A, x, y, w, h, v, mul=False):
    ix = np.ix_(np.arange(int(y), int(y + h)) % n, np.arange(int(x), int(x + w)) % n)
    A[ix] = A[ix] * v if mul else v


def split(x, y, w, h, d, acc):
    if d > 5 or (w < 60 and h < 40) or (d > 1 and rng.random() < 0.2): acc.append((x, y, w, h)); return
    k = rng.uniform(0.3, 0.7)
    if w > h * rng.uniform(1.2, 2.5): c = int(w * k); split(x, y, c, h, d + 1, acc); split(x + c, y, w - c, h, d + 1, acc)
    else: c = int(h * k); split(x, y, w, c, d + 1, acc); split(x, y + c, w, h - c, d + 1, acc)


acc = []
for i in range(4):
    for j in range(8): split(i * 256, j * 128, 256, 128, 1, acc)
for x, y, w, h in acc:
    b = rng.uniform(.45, .6)
    rect(H, x, y, w, h, b); rect(C, x, y, w, h, rng.uniform(.76, .84)); rect(R, x, y, w, h, rng.uniform(.35, .65))
    rect(H, x, y, w, 2, .2); rect(H, x, y, 2, h, .2); rect(C, x, y, w, 2, .6, True); rect(C, x, y, 2, h, .6, True)
    if w < 24 or h < 20: continue
    k = rng.random()
    if k < .14:
        for _ in range(int(w * h / 500) + 2):
            gw, gh = rng.integers(3, max(5, w // 3)), rng.integers(3, max(5, h // 3)); gx, gy = x + rng.integers(3, max(4, w - gw - 3)), y + rng.integers(3, max(4, h - gh - 3))
            rect(H, gx, gy, gw, gh, b + rng.uniform(.1, .35)); rect(C, gx, gy, gw, gh, rng.uniform(.8, 1.1), True)
    elif k < .22:
        m = 5; rect(H, x + m, y + m, w - 2 * m, h - 2 * m, .25); rect(C, x + m, y + m, w - 2 * m, h - 2 * m, .6, True)
        for s in range(m, w - m - 2, 5): rect(H, x + s, y + m, 2, h - 2 * m, b); rect(C, x + s, y + m, 2, h - 2 * m, 1.5, True)
    elif k < .5:
        m = int(min(w, h) * .2); rect(H, x + m, y + m, w - 2 * m, h - 2 * m, b + rng.choice([-.12, .12]))
    elif k < .6:
        for s in range(6, w - 6, 8): rect(H, x + s, y + 5, 2, 2, b + .2); rect(H, x + s, y + h - 6, 2, 2, b + .2)
H = ndimage.gaussian_filter(H, .7, mode='wrap')
g = norm01(spectral(n, 2.2, 3, lo=4, aniso=(4, 1)))
C *= .94 + .12 * g; R += (g - .5) * .3
os.makedirs(f'{OUT}/space', exist_ok=True)
save_img(np.dstack([H, C, R]), 'space/plating.webp', 88)
