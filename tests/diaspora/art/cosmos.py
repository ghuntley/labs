# Bakes the deep sky and the surfaces of invented worlds.
#   python3 tests/diaspora/art/cosmos.py
# sky/nebula.webp: r and g are two fields of glowing gas, b is the star clouds of a galaxy seen edge on.
# tex/detail.webp: tiling r billows, g filaments, b cells.
# tex/world.webp: equirectangular r height, g detail, b cracks for invented planets.
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pack import GAME


def spectral(shape, beta, seed, lo=1.0):
    r = np.random.default_rng(seed)
    F = np.fft.rfftn(r.standard_normal(shape, dtype=np.float32))
    ax = [np.fft.fftfreq(n) * n for n in shape[:-1]] + [np.fft.rfftfreq(shape[-1]) * shape[-1]]
    f = np.sqrt(sum(g ** 2 for g in np.meshgrid(*ax, indexing='ij'))).astype(np.float32)
    amp = np.where(f >= lo, np.maximum(f, 1) ** (-beta / 2), 0)
    o = np.fft.irfftn(F * amp, s=shape, axes=tuple(range(len(shape)))).astype(np.float32)
    return (o - o.mean()) / o.std()


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def n01(a, lo=.5, hi=99.5): l, h = np.percentile(a, [lo, hi]); return np.clip((a - l) / (h - l), 0, 1)
def save(a, name, q=88):
    p = f'{GAME}/assets/{name}'; os.makedirs(os.path.dirname(p), exist_ok=True)
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(p, quality=q, method=6); print(name, os.path.getsize(p) // 1024, 'K')


def sphere(W):
    H = W // 2
    v, u = (np.mgrid[0:H, 0:W].astype(np.float32) + .5)
    lon = u / W * 2 * np.pi; lat = (.5 - v / H) * np.pi
    return np.stack([np.cos(lat) * np.cos(lon), np.sin(lat), np.cos(lat) * np.sin(lon)]).astype(np.float32), lon, lat


class Vol:
    def __init__(s, seed, beta=2.6, n=128, lo=1.5): s.v = spectral((n, n, n), beta, seed, lo); s.n = n
    def __call__(s, d, k=1.0, o=0.):
        c = d * (s.n / 9 * k) + o * 17.3
        return ndimage.map_coordinates(s.v, c.reshape(3, -1), order=1, mode='grid-wrap').reshape(d.shape[1:])


def fbm3(V, d, k=1., oct=4, o=0.):
    t = 0; a = 1; s = 0
    for i in range(oct):
        t = t + V(d, k, o + i) * a; s += a * a; a *= .5; k *= 2.1
    return t / np.sqrt(s)


def nebula():
    d, lon, lat = sphere(2048)
    A, B, C = Vol(1, 3.0), Vol(2, 3.0), Vol(3, 2.6, 128, 3)
    w = np.stack([A(d, .7, 5), B(d, .7, 6), A(d, .7, 7)]) * .12
    q = d + w
    band = np.exp(-(d[1] / .16) ** 2); wide = np.exp(-(d[1] / .4) ** 2)
    core = np.exp(-((np.angle(np.exp(1j * (lon - 2.0))) / .8) ** 2)) * np.exp(-(d[1] / .22) ** 2)
    g1 = fbm3(A, q, .8, 5); g2 = fbm3(B, q, .9, 5, 3)
    fil = 1 - np.abs(fbm3(C, q + w, 1.2, 4)) * .8
    fil2 = 1 - np.abs(fbm3(C, q - w, 1.5, 4, 9)) * .8
    r = ss(.3, 2.2, g1 + wide * .5) ** 1.5 * (.45 + .8 * ss(.2, 1, fil))
    g = ss(.5, 2.3, g2 + wide * .3) ** 1.5 * (.4 + .9 * ss(.2, 1, fil2))
    clump = fbm3(B, d + w * .5, 2.5, 4, 11)
    dust = ss(-.3, 1.2, fbm3(A, d + w, 2.2, 5, 21)) * np.exp(-((d[1] + .03 * g1) / .07) ** 2)
    dust2 = ss(.6, 1.8, fbm3(B, q, 2, 4, 30)) * .6
    b = (band * (.6 + .35 * clump) + wide * .12 + core * 1.2 * (.8 + .3 * clump)).clip(0) * (1 - .85 * dust) * (1 - dust2)
    r = r * (1 - .7 * dust2); g = g * (1 - .6 * dust)
    save(np.sqrt(np.stack([n01(r, 1, 99.8), n01(g, 1, 99.8), n01(b, 1, 99.8)], -1)), 'sky/nebula.webp', 82)


def worley(n, cells, seed):
    r = np.random.default_rng(seed)
    pts = (np.stack(np.meshgrid(np.arange(cells), np.arange(cells)), -1) + r.random((cells, cells, 2))) / cells
    y, x = (np.mgrid[0:n, 0:n] + .5) / n
    ci, cj = (x * cells).astype(int), (y * cells).astype(int)
    d1 = np.full((n, n), 9.); d2 = d1.copy()
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            p = pts[(cj + dj) % cells, (ci + di) % cells]
            dx = p[..., 0] - x; dy = p[..., 1] - y; dx -= np.round(dx); dy -= np.round(dy)
            dd = np.hypot(dx, dy) * cells
            d2 = np.where(dd < d1, d1, np.minimum(d2, dd)); d1 = np.minimum(d1, dd)
    return d1, d2


def detail():
    n = 512; y, x = np.mgrid[0:n, 0:n].astype(float)
    wp = lambda a, dx, dy: ndimage.map_coordinates(a, [y + dy, x + dx], order=1, mode='grid-wrap')
    wx, wy = spectral((n, n), 3, 4, 2) * 30, spectral((n, n), 3, 5, 2) * 30
    r = n01(wp(spectral((n, n), 2.6, 1, 2), wx, wy))
    f = spectral((n, n), 2.4, 2, 3); g = n01(wp((1 - np.abs(f) / 2.5).clip(0) ** 4, wx, wy))
    d1, d2 = worley(n, 12, 3); b = n01(wp(d2 - d1, wx * .4, wy * .4))
    save(np.stack([r, g, b], -1), 'tex/detail.webp', 90)


def world():
    d, lon, lat = sphere(1536)
    A, B, C = Vol(11, 3.0), Vol(12, 2.6, 128, 3), Vol(13, 2.8, 128, 2)
    w = np.stack([A(d, 1.2, 5), A(d, 1.2, 6), A(d, 1.2, 7)]) * .08
    h = n01(fbm3(A, d + w, .9, 6))
    g = n01(fbm3(B, d + w * 2, 2.0, 4))
    c = n01((1 - np.abs(fbm3(C, d + w * 1.5, 1.3, 3))).clip(0) ** 5)
    save(np.stack([h, g, c], -1), 'tex/world.webp', 82)


def galaxy():
    n = 1024; y, x = (np.mgrid[0:n, 0:n] + .5) / n * 2 - 1
    r = np.hypot(x, y); th = np.arctan2(y, x)
    nz = spectral((n, n), 2.4, 31, 3); fine = spectral((n, n), 1.6, 32, 20)
    ph = 2 * (th - 3.2 * np.log(r + .08)) + nz * .5
    arm = (.5 + .5 * np.cos(ph)) ** 2.5
    arm2 = (.5 + .5 * np.cos(2 * ph + 1.3)) ** 4 * .4
    disc = np.exp(-r * 2.6) * ss(1, .6, r)
    stars = disc * (.12 + 2.2 * (arm + arm2) * (.7 + .5 * fine).clip(0))
    dust = ss(.2, 1, (.5 + .5 * np.cos(ph + .7)) ** 3 * (1 + nz * .6)) * ss(.08, .25, r)
    core = np.exp(-r * 11) * 3 + np.exp(-r * 40) * 4
    knots = ss(1.8, 3, fine + arm) * arm * disc * 4
    rng = np.random.default_rng(3); pts = (rng.random((n, n)) > .996) * rng.random((n, n)) * disc * 8
    pts = ndimage.gaussian_filter(pts, .7) * 4
    save(np.sqrt(np.stack([(stars * (1 - .7 * dust) + pts) / 1.5, core / 4, knots / 1.5], -1)), 'tex/galaxy.webp', 90)


if __name__ == '__main__':
    for f in sys.argv[1:] or ['nebula', 'detail', 'world', 'galaxy']: globals()[f]()
