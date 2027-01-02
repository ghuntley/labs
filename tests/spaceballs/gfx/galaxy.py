# Paints the deep-space backdrop: a faint galactic band with dust lanes and two families of nebula.
#   python3 tests/spaceballs/gfx/galaxy.py
# assets/gfx/sky/galaxy.webp is an equirectangular mask: R star clouds, G first nebula, B second nebula.
# The band lies on the equator of this map; the sky shader tilts it.
import os
import numpy as np
from PIL import Image

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/spaceballs/assets/gfx/sky/galaxy.webp')
rng = np.random.default_rng(1987)
W, H = 2048, 1024
v, u = (np.mgrid[0:H, 0:W].astype(np.float32) + .5)
lon = (u / W - .5) * 2 * np.pi; lat = (.5 - v / H) * np.pi
D = np.stack([np.cos(lat) * np.cos(lon), np.sin(lat), np.cos(lat) * np.sin(lon)], -1).astype(np.float32)

G = 64
grid = rng.random((G, G, G)).astype(np.float32)


def noise(p):
    i = np.floor(p).astype(np.int32); f = p - i; f = f * f * (3 - 2 * f)
    x, y, z = i[..., 0] % G, i[..., 1] % G, i[..., 2] % G; X, Y, Z = (x + 1) % G, (y + 1) % G, (z + 1) % G
    a, b, c = f[..., 0], f[..., 1], f[..., 2]
    l = lambda p, q, t: p + (q - p) * t
    return l(l(l(grid[x, y, z], grid[X, y, z], a), l(grid[x, Y, z], grid[X, Y, z], a), b), l(l(grid[x, y, Z], grid[X, y, Z], a), l(grid[x, Y, Z], grid[X, Y, Z], a), b), c)


def fbm(p, o=6, g=.5):
    t, a, s = 0, 1., 0
    for i in range(o):
        t = t + noise(p + i * 7.3) * a; s += a; a *= g; p = p * 2.03
    return t / s


def ridge(p, o=5):
    t, a, s = 0, 1., 0
    for i in range(o):
        n = 1 - np.abs(noise(p + i * 3.1) * 2 - 1); t = t + n * n * a; s += a; a *= .5; p = p * 2.1
    return t / s


def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def main():
    warp = np.stack([fbm(D * 2 + k * 11, 4) for k in range(3)], -1) - .5
    P = D + warp * .35
    core = np.exp(-(lon ** 2) / 1.2)
    width = np.clip(.07 + .09 * core + (fbm(D * 3 + 5, 3) - .5) * .1, .04, .3)
    band = np.exp(-((P[..., 1]) / width) ** 2)
    clouds = ss(.35, .7, fbm(P * 6, 7))
    lanes = ss(.45, .75, ridge(P * 5 + 20, 6)) * np.exp(-((P[..., 1] + .01) / (width * .6)) ** 2)
    stars = band * (.25 + .75 * clouds) * (.45 + .8 * core) * (1 - .85 * lanes)
    stars += ss(.55, .8, fbm(D * 4 + 40, 5)) * .015 * np.exp(-(D[..., 1] / .4) ** 2)

    def neb(centres, off):
        # broad, soft veils drawn out along the band, with fine filaments and no hard rims
        m = np.zeros((H, W), np.float32)
        Q = D + warp * .32
        for lo, la, r in centres:
            c = np.array([np.cos(la) * np.cos(lo), np.sin(la), np.cos(la) * np.sin(lo)], np.float32)
            d = Q - c; d[..., 1] *= 1.5
            m = np.maximum(m, np.exp(-(d * d).sum(-1) / (r * r * 1.1)))
        body = ss(.32, .78, fbm(Q * 4 + off, 8, .55))
        fil = ss(.3, .9, ridge(Q * 6 + off, 7))
        dust = ss(.5, .85, ridge(Q * 9 + off + 9, 6))
        v = m * (.12 + .88 * body) * (.45 + .9 * fil) * (1 - .6 * dust)
        return np.clip(v / max(np.percentile(v, 99.9), 1e-3), 0, 1) * .8

    n1 = neb([(.6, .1, .3), (2.6, -.15, .25), (-1.8, .2, .28)], 3)
    n2 = neb([(.85, -.05, .24), (-.9, .12, .28), (3.0, .3, .24)], 17)
    img = np.stack([stars, n1, n2], -1)
    img = np.sqrt(np.clip(img, 0, 1))
    Image.fromarray((img * 255 + .5).astype(np.uint8)).save(OUT, quality=88, method=6)


if __name__ == '__main__': main()
