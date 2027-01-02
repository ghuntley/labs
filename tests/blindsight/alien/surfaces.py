"""Tiling surfaces of Rorschach, built from CC0 scans and generated structure.
   python tests/blindsight/alien/surfaces.py
Writes alien/rock_a.webp (albedo) and alien/rock_b.webp (normal x, y, height), one 1024 tile per layer."""
import os, sys
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'light'))
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'light')) if (os := __import__('os')) else None
import numpy as np
from numba import njit, prange
from alib import *
import src, relief

N = 1024


def lum(a): return a @ np.array([0.3, 0.59, 0.11])


def flat(a, s=80):
    """Removes broad shading from a scan and normalises it around 0."""
    l = lum(a) if a.ndim == 3 else a; d = l - blur(l, s); return d / (d.std() + 1e-6)


def rot(a): return np.rot90(a).copy()


@njit(cache=True, fastmath=True)
def flakes(n, count, seed, lx, ly, lift, grain):
    """Overlapping shingled leaves, each tilted so one edge lifts off the stack. Wraps."""
    np.random.seed(seed)
    H = np.zeros((n, n)); I = np.zeros((n, n)); E = np.zeros((n, n))
    for k in range(count):
        cx = np.random.rand() * n; cy = np.random.rand() * n
        L = lx * n * (0.5 + np.random.rand()); Wd = ly * n * (0.5 + np.random.rand())
        ang = (np.random.rand() - 0.5) * 0.25; ca = np.cos(ang); sa = np.sin(ang)
        z0 = (k / count) * 0.55 + np.random.rand() * 0.1; idv = np.random.rand(); up = lift * (0.4 + np.random.rand())
        sgn = 1.0 if np.random.rand() < 0.8 else -1.0
        R = int(L * 1.1) + 2; Ry = int(Wd * 1.3 + L * 0.15) + 2
        for j in range(-Ry, Ry):
            for i in range(-R, R):
                u = (i * ca + j * sa) / L; v = (-i * sa + j * ca) / Wd
                X = (int(cx) + i) % n; Y = (int(cy) + j) % n
                g = grain[Y, X]
                r = (abs(u) ** 2.5 + abs(v) ** 2.0) ** 0.45 + g * 0.12
                if r < 1.0:
                    h = z0 + up * (0.5 + 0.5 * v * sgn) + 0.03 * (1 - u * u)
                    if h > H[Y, X]:
                        H[Y, X] = h; I[Y, X] = idv; E[Y, X] = max(0.0, (r - 0.8) / 0.2)
    return H, I, E


def finish(H, depth):
    H = n01(H, 0.3, 99.7)
    ao = relief.occlusion(H, depth)
    return H, ao


def baklava():
    """The Devil's Baklava: hundreds of thin carbon leaves, split and lifting."""
    grain = spectral(N, 1.8, 3, 6, 200, (2, 1))
    H, I, E = flakes(N, 900, 5, 0.16, 0.035, 0.22, grain)
    H2, I2, E2 = flakes(N, 2500, 6, 0.06, 0.012, 0.2, grain)
    scan_h = src.load('cliff_side', 'h', N); scan_a = src.load('cliff_side', 'a', N)
    fib = spectral(N, 1.0, 7, 30, 500, (16, 1))
    w1 = spectral(N, 3.2, 1, 1, 5) * 14; w2 = spectral(N, 3.0, 2, 1, 8) * 22
    H = warp(H, w1, w2); I = warp(I, w1, w2); E = warp(E, w1, w2)
    H = blur(H, 0.8) + (H2 - blur(H2, 12)) * 0.35 + (n01(scan_h) - 0.5) * 0.25 + fib * 0.006
    H, ao = finish(H, 0.06)
    d = flat(scan_a)
    base = mix('#4a4644', '#7a7068', ss(0.1, 1.0, I))
    base = mix(base, '#8a5c48', ss(0.86, 0.97, I) * 0.55)
    base = mix(base, '#566070', ss(0.15, 0.03, I) * 0.6)
    col = base * ((1 + 0.2 * d) * (1 + 0.12 * fib) * (0.85 + 0.3 * I2))[..., None]
    col = mix(col, '#a39890', E * 0.35)
    col *= (0.35 + 0.65 * ao)[..., None]
    return col, H, ao, 0.06


def comb():
    y, x = np.mgrid[0:N, 0:N] / N
    from scipy.spatial import cKDTree
    wx = spectral(N, 3, 21, 1, 6) * 0.018; wy = spectral(N, 3, 22, 1, 6) * 0.018
    def lattice(nx, ny, jit, seed, wk=1.0):
        r = np.random.default_rng(seed); P = []
        for j in range(ny):
            for i in range(nx): P.append(((i + 0.5 * (j % 2) + r.uniform(-jit, jit)) / nx, (j + r.uniform(-jit, jit)) / ny))
        P = np.array(P) % 1; T = cKDTree(P, boxsize=1)
        q = np.minimum(np.stack([((x + wx * wk) % 1).ravel(), ((y + wy * wk) % 1).ravel()], 1), 0.999999)
        d, i = T.query(q, k=2)
        return d.reshape(N, N, 2) * nx, i[..., 0].reshape(N, N), r.random(len(P))
    d, i, rv = lattice(9, 10, 0.22, 1)
    e = d[..., 1] - d[..., 0]
    th = 0.16 + 0.10 * n01(spectral(N, 2.5, 23, 2, 12))
    # rounded hexagonal wells
    well = np.minimum(e / 0.9, 1.2 - d[..., 0] * 1.3)
    inner = ss(th * 0.6, th + 0.35, well)
    deep = 0.55 + 0.45 * rv[i]
    capped = (rv[i] < 0.12).astype(float)
    H = 1 - inner * deep * (1 - capped * 0.75)
    H -= 0.12 * ss(th, 0, e)          # a seam along each shared wall
    d2, i2, rv2 = lattice(40, 46, 0.4, 2, 0.5)
    pores = ss(0.1, 0.5, d2[..., 1] - d2[..., 0]) * (rv2[i2] > 0.5)
    ch = src.load('coral_ground_02', 'h', N); ca = src.load('coral_ground_02', 'a', N)
    rings = np.sin(well * 45 + spectral(N, 2, 25, 4, 40)) * 0.02 * inner
    H = blur(H, 1.5) + rings - pores * 0.04 + (n01(ch) - 0.5) * 0.12 + spectral(N, 2.5, 24, 1, 10) * 0.06
    H, ao = finish(H, 0.08)
    dd = flat(ca)
    col = mix('#4a3a36', '#8c7c70', ss(0.4, 0.95, H))
    col = mix(col, '#7a4a44', rv[i] * 0.45 * inner)
    col *= ((1 + 0.22 * dd) * (0.3 + 0.7 * ao))[..., None]
    return col, H, ao, 0.08


def gutwall():
    """Fossilised gut: soft swollen folds bound by fibres."""
    y, x = np.mgrid[0:N, 0:N] / N
    w = spectral(N, 3.2, 31, 1, 5); w2 = spectral(N, 2.6, 32, 2, 12)
    f = x * 5 + w * 0.22 + w2 * 0.04
    fold = np.sin((f % 1) * np.pi) ** 0.7
    g = y * 4 + w2 * 0.15 + (np.floor(f) % 5) * 0.37
    seg = np.sin((g % 1) * np.pi) ** 0.5
    bark_h = src.load('metasequoia_bark', 'h', N); bark_a = src.load('metasequoia_bark', 'a', N)
    bark_h = warp(bark_h, w * 25, w2 * 8); bark_a = np.stack([warp(bark_a[..., c], w * 25, w2 * 8) for c in range(3)], -1)
    rock = src.load('seaside_rock', 'h', N)
    crease = np.abs(spectral(N, 2.2, 33, 6, 60, (1, 4)))
    H = fold * (0.55 + 0.45 * seg) * 0.7 + n01(bark_h) * 0.22 + n01(rock) * 0.2 - 0.05 * ss(0.3, 0, crease)
    H, ao = finish(blur(H, 1), 0.05)
    d = flat(bark_a); d2 = flat(src.load('seaside_rock', 'a', N))
    col = mix('#4a3e3a', '#85766c', ss(0.2, 0.9, H) * 0.75 + 0.2 * n01(w2))
    col = mix(col, '#6a3c36', ss(0.6, 0.1, fold) * 0.55)
    col *= ((1 + 0.22 * d + 0.12 * d2) * (0.35 + 0.65 * ao))[..., None]
    return col, H, ao, 0.05


def crust():
    """Charred, glassy crust for the outer growth and for ridges."""
    h1 = src.load('rock_wall_10', 'h', N); a1 = src.load('rock_wall_10', 'a', N)
    h2 = src.load('dark_rock_02', 'h', N); a2 = src.load('burned_ground_01', 'a', N)
    q = src.load('quarry_wall_02', 'h', N)
    H = n01(h1) * 0.55 + n01(h2) * 0.25 + n01(q) * 0.3
    H, ao = finish(H, 0.04)
    d = flat(a1); d2 = flat(a2)
    col = mix('#403c3c', '#7c746e', n01(blur(lum(a1), 2)) * 0.8)
    col *= ((1 + 0.2 * d + 0.15 * d2) * (0.35 + 0.65 * ao))[..., None]
    return col, H, ao, 0.04


LAYERS = [('baklava', baklava), ('comb', comb), ('gut', gutwall), ('crust', crust)]


def main():
    A, B = [], []
    for name, fn in LAYERS:
        col, H, ao, depth = fn(); col = np.clip(col, 0, 1)
        n = nmap(blur(H, 0.7), depth * N * 0.8)
        A.append(col); B.append(np.dstack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, H]))
        # preview lit from the upper left
        l = np.clip((n * norm([-0.6, 0.5, 0.6])).sum(-1), 0, 1)
        save_img(to_srgb(to_lin(col) * (0.15 + 1.6 * l[..., None])), f'{W}/{name}.jpg', size=512)
        print(name, 'mean', col.mean((0, 1)).round(3), 'lin', to_lin(col).mean((0, 1)).round(3))
    sheet = lambda L: np.concatenate([np.concatenate(L[:2], 1), np.concatenate(L[2:], 1)], 0)
    save_img(sheet(A), 'alien/rock_a.webp', q=80); save_img(sheet(B), 'alien/rock_b.webp', q=75)


if __name__ == '__main__': main()
