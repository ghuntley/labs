"""Eridian materials: cast xenonite (tiling) and an atlas of sixteen sample recipes.
  python3 xeno.py [preview.jpg]"""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree
from sheets import Sheet, fnoise, ss, rgb, SRC


def scan(a, n, k='Diffuse'):
    p = f'{SRC}/ph/{a}_{k}.jpg'
    if not os.path.exists(p):
        import fetch; e = fetch.files(a)[k]['1k']; fetch.get((e.get('jpg') or e['png'])['url'], f'{a}_{k}.jpg')
    x = np.asarray(Image.open(p).convert('RGB').resize((n, n), Image.LANCZOS), np.float32) / 255
    return x / x.reshape(-1, 3).mean(0)


def worley(n, count, seed, wrap=True):
    r = np.random.default_rng(seed); P = r.uniform(0, n, (count, 2))
    Q = np.concatenate([P + [i * n, j * n] for i in (-1, 0, 1) for j in (-1, 0, 1)]) if wrap else P
    Y, X = np.mgrid[0:n, 0:n]; d, i = cKDTree(Q).query(np.column_stack([X.ravel(), Y.ravel()]), 2)
    return d[:, 0].reshape(n, n), d[:, 1].reshape(n, n), (i[:, 0] % count).reshape(n, n)


def warp(a, amt, scale, seed):
    n = a.shape[0]; Y, X = np.mgrid[0:n, 0:n].astype(np.float32)
    return ndimage.map_coordinates(a, [Y + fnoise((n, n), scale, seed) * amt, X + fnoise((n, n), scale, seed + 1) * amt], order=1, mode='grid-wrap')


def cast():
    """Blotchy grey and tan xenonite, poured in courses: 3 m across."""
    n = 1024; s = Sheet(n, n, 3.0, seed=21, wrap=True); Y, X = np.mgrid[0:n, 0:n].astype(np.float32)
    big = warp(fnoise((n, n), 128, 1, 6), 30, 200, 2); mid = warp(fnoise((n, n), 48, 3, 4), 12, 80, 4)
    sc = scan('rock_face', n); sc2 = scan('rock_surface', n)
    t = ss(-0.8, 0.8, big + mid * 0.5)
    C = rgb('#7c7872') * (1 - t[..., None]) + rgb('#9a8a74') * t[..., None]
    C = C * (1 + 0.25 * (sc - 1)) * (1 + 0.6 * (sc2 - 1))
    C *= (1 - 0.12 * ss(0.2, 0.9, warp(fnoise((n, n), 128, 5, 4), 40, 100, 6)))[..., None]
    # flow lines left by pouring, and the joints between courses
    flow = np.sin((Y / n * 24 + big * 1.5 + mid * 0.5) * 2 * np.pi)
    course = (Y + 3 * mid) % 512; joint = ss(4, 0, np.minimum(course, 512 - course))
    row = np.floor(Y / 512); cx = (X + row * 400) % 1024; joint = np.maximum(joint, ss(4, 0, np.minimum(cx, 512 - cx)) * 0.8)
    f1, f2, _ = worley(n, 500, 8); pits = ss(5, 1, f1) * ss(0.0, 0.4, fnoise((n, n), 100, 9))
    s.H = (big * 4 + mid * 2.5 + flow * 1.2 + (sc2.mean(2) - 1) * 8 - joint * 6 - pits * 4 + 3 * np.sin(course / 512 * np.pi)).astype(np.float32)
    s.C = (C * (1 - 0.04 * flow[..., None]) * (1 - 0.25 * joint[..., None])).astype(np.float32)
    s.R = (0.58 - 0.1 * t + 0.1 * mid + joint * 0.2).astype(np.float32); s.M = (0.2 + 0.2 * (1 - t)).astype(np.float32)
    return s


def samples():
    """Sixteen recipes of xenonite, each its own colour and texture."""
    n = 256; A = Sheet(n * 4, n * 4, 2.0, seed=4); Y, X = np.mgrid[0:n, 0:n].astype(np.float32)
    cols = ['#8a6a48', '#6a6a70', '#66786a', '#8a5440', '#a89c88', '#4a4a52', '#7a7078', '#a08458', '#5a6a80', '#6e5a48', '#90987a', '#7a4a48', '#c0b8a8', '#586058', '#a07858', '#6a6070']
    for i, c in enumerate(cols):
        s = Sheet(n, n, 2.0, c, seed=50 + i); k = i % 8; nz = fnoise((n, n), 64, 60 + i, 4); f1, f2, id_ = worley(n, 60 if i < 8 else 160, i)
        cellv = np.random.default_rng(i).uniform(-1, 1, 200)[id_]
        if k == 0: h = ss(0, 8, f2 - f1) * 6 + cellv * 2; v = cellv * 0.15; r, m = 0.6, 0.2
        elif k == 1: h = np.sin((X + nz * 30) / 5) * 3; v = np.sin((X + nz * 30) / 5) * 0.08; r, m = 0.4, 0.6
        elif k == 2: h = -ss(10, 2, f1) * 8 + nz * 2; v = -ss(10, 2, f1) * 0.3; r, m = 0.8, 0
        elif k == 3: h = np.sin(np.hypot(X - 128, Y - 128) / 6 + nz * 2) * 2.5; v = nz * 0.1; r, m = 0.35, 0.7
        elif k == 4: h = nz * 8 + fnoise((n, n), 8, i, 2) * 1.5; v = nz * 0.2; r, m = 0.85, 0
        elif k == 5: h = (np.sin(X / 4) * np.sin(Y / 4)) * 3 * (((X // 25 + Y // 25) % 2) * 2 - 1); v = nz * 0.1; r, m = 0.5, 0.4
        elif k == 6: h = nz * 1.5; v = warp(nz, 40, 60, i) * 0.35; r, m = 0.15, 0.1
        else: h = cellv * 5 + ss(0, 3, f2 - f1) * 3; v = cellv * 0.25; r, m = 0.3, 0.5
        s.H = h.astype(np.float32); cc = rgb(c); cc = cc * 0.6 + cc.mean() * 0.4; s.C = (cc * (1 + 0.7 * np.asarray(v)[..., None] + nz[..., None] * 0.08)).astype(np.float32); s.R[:] = r; s.R += nz * 0.08; s.M[:] = m
        A.paste(s, (i % 4) * n, (i // 4) * n)
    return A


if __name__ == '__main__':
    p = sys.argv[1] if len(sys.argv) > 1 else None
    cast().save('xenocast', 30, preview=p)
    samples().save('xenoset', 16, preview=p and p.replace('.', '2.'))
