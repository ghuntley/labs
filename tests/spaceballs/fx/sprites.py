# Paints the textures used by js/fx.
#   python3 tests/spaceballs/fx/sprites.py
# assets/fx/smoke.webp  4x2 cells. R, G the surface normal (x right, y up), B density.
#   cells 0-3 billowing smoke, 4-5 wisps, 6 dust, 7 fireball (R heat, G mottling, B density)
# assets/fx/noise.webp  tiling noise. R soft fbm, G billows, B ridged filaments
import os
import numpy as np
from PIL import Image
from scipy import ndimage
from scipy.spatial import cKDTree

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/spaceballs/assets/fx')
rng = np.random.default_rng(87)
N = 256
yy, xx = (np.mgrid[0:N, 0:N].astype(np.float32) + .5) / N * 2 - 1
R = np.hypot(xx, yy)
I, J = np.mgrid[0:N, 0:N].astype(np.float32)


def fbm(base=4, oct=6, slope=1.):
    f = np.fft.fftfreq(N) * N; r = np.hypot(f[:, None], f[None, :])
    spec = np.fft.fft2(rng.standard_normal((N, N)))
    amp = np.where(r < base * .6, 0, (np.maximum(r, base) / base) ** (-(slope + .7))) * (r < base * 2 ** oct)
    a = np.fft.ifft2(spec * amp).real.astype(np.float32)
    return (a - a.mean()) / a.std()


def worley(n):
    """Tiling cellular distance, 0 at cell centres."""
    d, _ = cKDTree(rng.random((n, 2)) * N, boxsize=N).query(np.stack([I.ravel(), J.ravel()], 1))
    return (d.reshape(N, N) / (N / np.sqrt(n))).astype(np.float32)


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def norm(a, lo=1, hi=99):
    l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / (h - l), 0, 1)
def warp(a, dx, dy): return ndimage.map_coordinates(a, [I + dy, J + dx], order=1, mode='wrap')
edge = ss(.98, .8, R)


def heap(n=40, spread=.5, big=.5, small=(.14, .3)):
    """Overlapping rounded puffs: the tallest wins, which leaves creases between billows."""
    H = np.sqrt(np.clip(1 - (R / big) ** 2, 0, 1)) * big * .8
    M = ss(1., .6, R / big)
    for k in range(n):
        a = rng.uniform(0, 6.28); d = spread * np.sqrt(rng.random())
        cx, cy = np.cos(a) * d, np.sin(a) * d; r = min(rng.uniform(*small) * (1.25 - d * .6), .9 - d)
        q = np.hypot(xx - cx, yy - cy) / r
        lift = np.sqrt(max(0, 1 - (d / .8) ** 2)) * .25
        b = np.sqrt(np.clip(1 - q * q, 0, 1))
        h = b * (r + lift)
        H = np.log(np.exp(H * 14) + np.exp(h * 14) - 1) / 14
        M = 1 - (1 - M) * (1 - ss(1.1, .35, q) * .9)
    return H, M


def shade(H, D, k=1.):
    Hs = ndimage.gaussian_filter(H, 3.5)
    gy, gx = np.gradient(Hs * N * .5 * k)
    l = np.sqrt(gx * gx + gy * gy + 1)
    return np.stack([.5 - .5 * gx / l, .5 + .5 * gy / l, D], -1)


cells = []
for k in range(4):
    H, M = heap(30 + k * 6, .5 + .02 * k, .55, (.16, .32))
    n, n2 = fbm(4, 5, 1.2), fbm(12, 3, 1.)
    dx, dy = fbm(3, 3, 1.2) * 5, fbm(3, 3, 1.2) * 5
    H, M = warp(H, dx, dy), warp(M, dx, dy)
    w = 1 - worley(70)
    H = H + (n * .05 + n2 * .008 + ndimage.gaussian_filter(w, 3) * .04) * M
    Mb = ndimage.gaussian_filter(M, 4)
    D = np.clip(Mb * 1.2 + (n * .16 + n2 * .06) * (1 - Mb * .7) * ss(0, .25, Mb), 0, 1)
    D = ss(.03, 1., D) * edge
    cells.append(shade(H + np.sqrt(np.clip(1 - R * R * 1.4, 0, 1)) * .3, D, .7))
for k in range(2):
    n = warp(fbm(3, 5, 1.), fbm(2, 2, 1.3) * 10, fbm(2, 2, 1.3) * 10)
    D = ss(-2., 2., n) * ss(.98, .25, R)
    cells.append(shade(D * .25, D * edge, .6))
n, n2 = fbm(4, 6, 1.1), fbm(16, 3, 1.)
H, M = heap(40, .55)
D = np.clip(ndimage.gaussian_filter(M, 7) * (.9 + n * .25 + n2 * .08), 0, 1) * edge
cells.append(shade(ndimage.gaussian_filter(H, 4) + n * .05, D, .7))
# fireball: a hot body broken by dark clots and frayed at the rim
H, M = heap(70, .55, .6, (.1, .24))
n = warp(fbm(6, 5, .7), fbm(3, 3) * 4, fbm(3, 3) * 4)
w, w2 = worley(90), worley(300)
ang = np.arctan2(yy, xx)
rays = ndimage.gaussian_filter1d(rng.standard_normal(720), 2, mode='wrap'); rays /= rays.std()
ray = rays[((ang + np.pi) / (2 * np.pi) * 719).astype(int)]
D = np.clip(M * 1.3 + n * .25 * (1 - M * .6) * ss(0, .2, ndimage.gaussian_filter(M, 6)) + ray * .15 * ss(.4, .7, R) * ss(.95, .6, R), 0, 1) * edge
clot = norm(n * .7 + (w - .5) * 1.6 + (w2 - .5) * .8)
heat = np.clip((H / H.max()) * .7 + (1 - R) * .55 + n * .12, 0, 1)
cells.append(np.stack([heat, clot, D], -1))

A = np.zeros((N * 2, N * 4, 3), np.float32)
for i, c in enumerate(cells):
    A[(i // 4) * N:(i // 4 + 1) * N, (i % 4) * N:(i % 4 + 1) * N] = c
os.makedirs(OUT, exist_ok=True)
Image.fromarray((np.clip(A, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/smoke.webp', quality=90, method=6)

soft = norm(fbm(4, 6, .9))
bil = norm(-(worley(24) * .55 + worley(90) * .3 + worley(300) * .15) + fbm(4, 4, 1.2) * .08)
r1 = warp(fbm(4, 4, 1.), fbm(3, 2) * 6, fbm(3, 2) * 6)
rid = norm(np.exp(-np.abs(r1) * 2.2) + .25 * fbm(8, 4, .9))
Image.fromarray((np.stack([soft, bil, rid], -1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/noise.webp', quality=90, method=6)
