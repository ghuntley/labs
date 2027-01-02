"""Tileable fabric micro-detail: (nx, ny, shade, roughness). Each entry has a physical tile size in metres."""
import numpy as np
from scipy import ndimage
from geo import *

N = 256
yy, xx = np.mgrid[0:N, 0:N] / N
G = lambda a, s: ndimage.gaussian_filter(a, s, mode='wrap')


def weave(n, kind='plain'):
    u, v = xx * n, yy * n; i, j = np.floor(u), np.floor(v); fu, fv = u - i, v - j
    if kind == 'plain': o = (i + j) % 2
    elif kind == 'twill': o = ((i + j) % 4 < 2).astype(float)
    else: o = ((i + 2 * j) % 5 < 1).astype(float)
    warp = np.sin(np.pi * fu) ** 0.7; weft = np.sin(np.pi * fv) ** 0.7
    return np.where(o > 0, warp * (0.7 + 0.3 * np.sin(np.pi * fv)), weft * (0.7 + 0.3 * np.sin(np.pi * fu)))


def knit(n=12, m=16):
    u, v = xx * n, yy * m; fu = u % 1; side = np.where(fu < 0.5, 1, -1); c = np.abs(fu - 0.5) * 2  # 0 centre .. 1 edge
    ph = (v - c * 0.9) % 1
    lobe = np.sin(np.pi * ph) ** 0.8 * np.sin(np.pi * np.clip(c, 0, 1)) ** 0.6
    fib = np.sin((u * 6 + v * 3 * side) * 2 * np.pi) * 0.08
    return lobe + fib


def rib(n=16):
    return (0.5 + 0.5 * np.cos(xx * n * 2 * np.pi)) ** 0.7 * 0.8 + knit(n * 2, 32) * 0.25


def leather(seed=1, cells=22):
    d1, d2, _ = worley2(N, cells, seed); e1, e2, _ = worley2(N, 7, seed + 1)
    return ss(0, 0.35, d2 - d1) * 0.6 + fbm2(N, 8, 4, seed) * 0.4 + ss(0, 0.1, e2 - e1) * 0.3


def scales(n=10, m=14, seed=2):
    """Snakeskin: staggered diamonds."""
    v = yy * m; row = np.floor(v); u = xx * n + 0.5 * (row % 2); fu, fv = u % 1 - 0.5, v % 1
    d = np.abs(fu) * 2 + np.abs(fv - 0.5) * 1.2
    rng = np.random.default_rng(seed); tone = rng.random((m, n))[row.astype(int) % m, np.floor(u).astype(int) % n]
    band = 0.5 + 0.5 * np.sin(yy * 2 * np.pi * 2 + 2 * np.sin(xx * 2 * np.pi * 2))
    return np.clip(1.2 - d, 0, 1) ** 0.5, np.clip(0.25 + 0.5 * tone * 0.5 + 0.6 * ss(0.4, 0.7, band), 0, 1)


def croc(seed=3):
    rng = np.random.default_rng(seed); n, m = 8, 10
    pts = np.array([[(i + 0.5 + rng.uniform(-0.2, 0.2)) / n, (j + 0.5 + rng.uniform(-0.15, 0.15)) / m] for i in range(n) for j in range(m)]) * N
    from scipy.spatial import cKDTree
    t = np.concatenate([pts + [a * N, b * N] for a in (-1, 0, 1) for b in (-1, 0, 1)])
    d, _ = cKDTree(t).query(np.stack([xx.ravel() * N, yy.ravel() * N], 1), k=2)
    return ss(0, 5, (d[:, 1] - d[:, 0]).reshape(N, N))


# name: (tile metres, fn -> height, shade, rough, strength)
def defs():
    nz = fbm2(N, 8, 4, 1); fine = fbm2(N, 32, 2, 2)
    D = {}
    w = weave(32); D['cotton'] = (0.03, w + 0.3 * fine, 0.5 + 0.12 * (w - 0.5) + 0.15 * (nz - 0.5), 0.5 + 0.2 * (fine - 0.5), 1.2)
    w = weave(32, 'twill'); D['wool'] = (0.035, G(w, 0.6) + 0.6 * fine, 0.5 + 0.10 * (w - 0.5) + 0.2 * (nz - 0.5), 0.5 + 0.2 * (nz - 0.5), 1.0)
    w = weave(24, 'twill'); D['denim'] = (0.03, w + 0.4 * fine, 0.5 + 0.35 * (w - 0.5) + 0.3 * (nz - 0.5), 0.5 + 0.1 * fine, 1.5)
    k = knit(10, 14); D['knit'] = (0.06, k + 0.15 * fine, 0.25 + 0.5 * k + 0.15 * (nz - 0.5), 0.6 + 0.1 * fine, 5.0)
    k = knit(16, 22); D['jersey'] = (0.04, k + 0.2 * fine, 0.42 + 0.2 * k + 0.1 * (nz - 0.5), 0.55 + 0.1 * fine, 2.0)
    r = rib(12); D['rib'] = (0.06, r, 0.3 + 0.4 * r, 0.6 + 0 * r, 5.0)
    l = leather(); D['leather'] = (0.08, l, 0.45 + 0.15 * (l - 0.7) + 0.2 * (nz - 0.5), 0.5 + 0.4 * (nz - 0.5) - 0.15 * (l - 0.7), 1.3)
    cr = fbm2(N, 4, 4, 7); cr = 1 - np.abs(cr - 0.5) * 2
    D['vinyl'] = (0.25, G(cr, 4) + 0.02 * fine, 0.5 + 0.03 * (nz - 0.5), 0.5 + 0.3 * (nz - 0.5), 3.0)
    c = croc(); D['croc'] = (0.12, G(c, 3.0) + 0.05 * fine, 0.40 + 0.14 * c + 0.1 * (nz - 0.5), 0.6 - 0.15 * c, 1.3)
    s, t = scales(); D['snake'] = (0.08, G(s, 0.8), 0.15 + 0.7 * t * (0.5 + 0.5 * s), 0.6 - 0.2 * s, 1.8)
    D['nylon'] = (0.05, weave(48) * 0.5 + ((xx * 8 % 1 < 0.06) | (yy * 8 % 1 < 0.06)) * 0.8, 0.5 + 0.1 * (nz - 0.5), 0.5 + 0.2 * (nz - 0.5), 1.0)
    D['satin'] = (0.2, G(fbm2(N, 3, 3, 4), 3), 0.5 + 0.06 * (nz - 0.5), 0.5 + 0.3 * (nz - 0.5), 5.0)
    D['smooth'] = (0.1, fine * 0.2, 0.5 + 0.04 * (nz - 0.5), 0.5 + 0.2 * (nz - 0.5), 0.5)
    # worn, pilled wool with slubs
    k = knit(12, 16); sl = fbm2(N, 6, 4, 11)
    D['worn'] = (0.07, k * (0.6 + 0.6 * sl) + 0.3 * fine, 0.25 + 0.4 * k + 0.35 * (sl - 0.5), 0.7 + 0 * k, 5.0)
    # coarse linen
    a = G(np.random.default_rng(1).random((N, N)), (0.6, 12)); b = G(np.random.default_rng(2).random((N, N)), (12, 0.6))
    l2 = (a - a.mean()) / a.std() + (b - b.mean()) / b.std()
    D['linen'] = (0.06, l2 * 0.3 + weave(32) * 0.5, 0.5 + 0.07 * l2, 0.6 + 0.05 * l2, 1.5)
    # pinstripe suiting
    st = ss(0.06, 0.0, np.abs((xx * 4) % 1 - 0.5)); w = weave(32, 'twill')
    D['stripe'] = (0.05, w, 0.45 + 0.08 * (w - 0.5) + 0.4 * st, 0.5 + 0 * w, 0.8)
    # plaid / check
    c1 = ((xx * 4) % 1 < 0.5).astype(float); c2 = ((yy * 4) % 1 < 0.5).astype(float); c3 = (np.abs((xx * 4) % 1 - 0.75) < 0.04) | (np.abs((yy * 4) % 1 - 0.75) < 0.04)
    D['plaid'] = (0.12, weave(48, 'twill'), 0.3 + 0.2 * c1 + 0.2 * c2 + 0.25 * c3, 0.6 + 0 * c1, 1.0)
    # floral-ish print
    d1, d2, id_ = worley2(N, 6, 21); pet = 0.5 + 0.5 * np.sin(np.arctan2(yy, xx) * 5)
    fl = ss(0.45, 0.3, d1 + 0.25 * (fbm2(N, 12, 2, 5) - 0.5)); D['print'] = (0.16, weave(48) * 0.5, 0.35 + 0.45 * fl * (0.6 + 0.4 * ((id_ % 3) / 2)), 0.55 + 0 * fl, 0.8)
    # quilted
    q = np.minimum(np.abs(((xx + yy) * 6) % 1 - 0.5), np.abs(((xx - yy) * 6) % 1 - 0.5)); D['quilt'] = (0.2, ss(0, 0.3, q), 0.35 + 0.2 * ss(0, 0.3, q), 0.5 + 0 * q, 8.0)
    # metal brushed
    br = G(np.random.default_rng(3).random((N, N)), (0.5, 20)); br = (br - br.mean()) / br.std()
    D['metal'] = (0.1, br * 0.1, 0.5 + 0.05 * br, 0.5 + 0.15 * br, 1.0)
    # fishnet-free mesh / webbing
    D['canvas'] = (0.04, weave(20) + 0.5 * fine, 0.5 + 0.2 * (weave(20) - 0.5) + 0.2 * (nz - 0.5), 0.6 + 0 * nz, 2.0)
    return D


def main():
    out = {}
    for name, (size, h, shade, rough, k) in defs().items():
        n = height_to_normal(np.asarray(h, float) * np.ones((N, N)), k, True)
        img = np.stack([n[..., 0], n[..., 1], np.clip(shade, 0, 1) * np.ones((N, N))], -1)
        r = np.repeat((np.clip(rough, 0, 1) * np.ones((N, N)))[..., None], 3, -1)
        save_img(np.concatenate([img, r], 0), f'fabric/{name}.webp', 90)
        out[name] = size
    return out


TILE = {'cotton': 0.03, 'wool': 0.035, 'denim': 0.03, 'knit': 0.06, 'jersey': 0.04, 'rib': 0.06, 'leather': 0.08, 'vinyl': 0.25, 'croc': 0.12, 'snake': 0.08,
        'nylon': 0.05, 'satin': 0.2, 'smooth': 0.1, 'worn': 0.07, 'linen': 0.06, 'stripe': 0.05, 'plaid': 0.12, 'print': 0.16, 'quilt': 0.2, 'metal': 0.1, 'canvas': 0.04}

if __name__ == '__main__': main()
