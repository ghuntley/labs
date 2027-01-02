"""Tiling surfaces of Rorschach, built from CC0 scans and generated structure.
   python tests/blindsight/alien/surfaces.py
Writes alien/rock_a.webp (albedo) and alien/rock_b.webp (normal x, y, height), one 1024 tile per layer."""
import os, sys
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'light'))
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'light')) if (os := __import__('os')) else None
import numpy as np
from alib import *
import src, relief

N = 1024


def lum(a): return a @ np.array([0.3, 0.59, 0.11])


def flat(a, s=80):
    """Removes broad shading from a scan and normalises it around 0."""
    l = lum(a) if a.ndim == 3 else a; d = l - blur(l, s); return d / (d.std() + 1e-6)


def rot(a): return np.rot90(a).copy()


def finish(H, depth):
    H = n01(H, 0.3, 99.7)
    ao = relief.occlusion(H, depth)
    return H, ao


def twill(n, k=64):
    """2x2 twill of carbon tows."""
    y, x = (np.mgrid[0:n, 0:n] + 0.5) / n * k
    i, j = np.floor(x), np.floor(y); u, v = x - i, y - j
    over = ((i + j) % 4) < 2
    return np.where(over, np.sin(v * np.pi) * 0.8 + 0.2, np.sin(u * np.pi) * 0.8) , over.astype(float)


def baklava():
    """The Devil's Baklava seen edge-on: packets of thin carbon leaves in a repeating order, split here and there.
    Leaves run along x."""
    rng = np.random.default_rng(5)
    y, x = (np.mgrid[0:N, 0:N] + 0.5) / N
    w1 = spectral(N, 3.4, 1, 1, 4, (2, 1)); w2 = spectral(N, 2.6, 2, 2, 24, (5, 1))
    # a repeating motif of leaves: thick, thin thin thin, gap, medium...
    motif = np.array([4.0, 1.0, 1.0, 1.0, 2.2, 0.8, 0.8, 3.0, 1.0, 1.0, 1.0, 1.0, 1.8])
    kind = np.array([2, 0, 0, 0, 1, 0, 0, 2, 0, 0, 0, 0, 1])
    reps = 3; W_ = np.tile(motif, reps) * rng.uniform(0.8, 1.25, len(motif) * reps); K = np.tile(kind, reps)
    W_ /= W_.sum(); E = np.r_[0, np.cumsum(W_)]
    nL = len(W_); depth = rng.uniform(0.3, 1.0, nL) * np.where(K == 2, 1.0, 0.8); tone = rng.random(nL)
    gap = np.zeros(nL); gap[[5, 13 + 12, 26 + 6]] = 1; gap[rng.choice(nL, 3, replace=False)] = 0.6
    ph = rng.uniform(0, 6.28, nL); fr = rng.integers(1, 4, nL)
    v = (y + w1 * 0.012 + w2 * 0.003) % 1
    k = np.clip(np.searchsorted(E, v, side='right') - 1, 0, nL - 1); t = (v - E[k]) / W_[k]
    along = 0.5 + 0.5 * np.sin(2 * np.pi * fr[k] * x + ph[k])
    packet = 0.5 + 0.5 * np.sin(2 * np.pi * (np.floor(k / len(motif)) / reps) + 1)
    e = np.minimum(t, 1 - t)
    edge = ss(0.0, 0.25, e * np.minimum(W_[k] * 60, 1.5))
    split = gap[k] * ss(0.2, 0.6, along)
    H = (0.45 + 0.25 * depth[k] + 0.25 * packet + 0.2 * (along - 0.5)) * (0.8 + 0.2 * edge) - split * 0.6
    H += 0.18 * (t - 0.5) * (K[k] > 0)
    # fibre running along each leaf, and a little chipping
    fib = spectral(N, 1.0, 7, 40, 500, (24, 1))
    chipn = spectral(N, 1.8, 3, 10, 200, (3, 1))
    scan = flat(src.load('dark_rock_02', 'a', N), 30)
    H = blur(H, 1.0) + fib * 0.006 - 0.05 * ss(1.6, 2.6, chipn) * (1 - edge)
    H, ao = finish(H, 0.05)
    base = np.where((K[k] == 2)[..., None], hexc('#5a5858'), np.where((K[k] == 1)[..., None], hexc('#62564e'), hexc('#4c4c50')))
    base = base * (0.9 + 0.2 * tone[k])[..., None]
    col = base * ((1 + 0.10 * fib) * (1 + 0.10 * scan))[..., None]
    col = mix(col, '#807a76', ss(0.7, 0.95, t) * 0.3 * (K[k] > 0))
    col *= (0.3 + 0.7 * ao)[..., None]
    return col, H, ao, 0.05


def comb():
    """Grown comb: cells of several sizes, many shallow or sealed, thinning out across the tile."""
    from scipy.spatial import cKDTree
    y, x = np.mgrid[0:N, 0:N] / N
    rng = np.random.default_rng(12)
    wx = spectral(N, 3, 21, 1, 6) * 0.02; wy = spectral(N, 3, 22, 1, 6) * 0.02
    cover = n01(spectral(N, 3.2, 30, 1, 4))
    # dart throwing with a radius that varies over the tile
    size = n01(spectral(N, 3.2, 31, 1, 3))
    pts, rad = [], []
    for _ in range(6000):
        p = rng.random(2); i, j = (p * (N - 1)).astype(int); r = 0.022 + 0.05 * size[j, i] ** 1.5
        if pts:
            d = np.abs(np.array(pts) - p); d = np.minimum(d, 1 - d); d = np.hypot(d[:, 0], d[:, 1])
            if (d < (np.array(rad) + r) * 0.95).any(): continue
        pts.append(p); rad.append(r)
    pts, rad = np.array(pts), np.array(rad); n = len(pts)
    T = cKDTree(pts, boxsize=1)
    q = np.minimum(np.stack([((x + wx) % 1).ravel(), ((y + wy) % 1).ravel()], 1), 0.999999)
    d, i = T.query(q, k=3); d = d.reshape(N, N, 3); i = i.reshape(N, N, 3)
    r0, r1 = rad[i[..., 0]], rad[i[..., 1]]
    e = (d[..., 1] / r1 - d[..., 0] / r0)
    rr = d[..., 0] / r0
    state = rng.random(n)[i[..., 0]]; deep = rng.uniform(0.3, 1.0, n)[i[..., 0]]
    ci = (pts * (N - 1)).astype(int); cv = cover[ci[:, 1], ci[:, 0]][i[..., 0]]
    open_ = ss(0.15, 0.5, cv + (state - 0.5) * 0.5)
    well = np.minimum(ss(0.05, 0.9, e), ss(1.25, 0.35, rr))
    sealed = (state < 0.15)
    H = 1 - well * deep * open_ * np.where(sealed, 0.25, 1.0)
    H += 0.08 * np.exp(-((rr - 1.0) / 0.15) ** 2) * open_     # raised lips
    ch = src.load('coral_ground_02', 'h', N); ca = src.load('coral_ground_02', 'a', N)
    rings = np.sin(rr * 28 + spectral(N, 2, 25, 4, 40)) * 0.015 * well
    H = blur(H, 1.5) + rings + (n01(ch) - 0.5) * 0.12 + (cover - 0.5) * 0.2
    H, ao = finish(H, 0.08)
    dd = flat(ca)
    col = mix('#3e3432', '#6c625c', ss(0.3, 1.0, H))
    col = mix(col, '#6a4440', state * 0.35 * well)
    col *= ((1 + 0.15 * dd) * (0.3 + 0.7 * ao))[..., None]
    return col, H, ao, 0.08


def gutwall():
    """Fossilised gut: rhythmic transverse folds (across y) bound by longitudinal bands."""
    y, x = (np.mgrid[0:N, 0:N] + 0.5) / N
    w = spectral(N, 3.2, 31, 1, 4); w2 = spectral(N, 2.6, 32, 2, 12)
    band = (x * 3 + w * 0.05) % 1; bi = np.floor(x * 3 + w * 0.05) % 3
    across = np.sin(band * np.pi) ** 0.5
    f = y * 7 + w * 0.15 + w2 * 0.03 + 0.25 * np.sin(x * 2 * np.pi * 3 + 1) + 0.15 * np.cos(band * np.pi * 2)
    t = f % 1
    fold = np.sin(t * np.pi) ** 0.8 * (0.7 + 0.3 * t)
    fine = np.sin((y * 54 + w2 * 0.6) * 2 * np.pi) * 0.5 + 0.5
    cord = np.exp(-(np.minimum(band, 1 - band) / 0.03) ** 2)
    bark_h = rot(src.load('metasequoia_bark', 'h', N)); bark_a = rot(src.load('metasequoia_bark', 'a', N))
    H = fold * (0.35 + 0.65 * across) + cord * 0.45 + fine * 0.03 + n01(bark_h) * 0.12
    H, ao = finish(blur(H, 1), 0.05)
    d = flat(bark_a)
    col = mix('#463e3c', '#7a706a', ss(0.2, 0.9, H) * 0.8 + 0.15 * n01(w2))
    col = mix(col, '#5a3c38', ss(0.5, 0.1, fold) * 0.4)
    col *= ((1 + 0.14 * d) * (0.35 + 0.65 * ao))[..., None]
    return col, H, ao, 0.05


def crust():
    """The face of a carbon leaf: fibrous weave under a dull mineral bloom, with long splits."""
    tw, over = twill(N, 160)
    fib = spectral(N, 1.0, 41, 30, 500, (20, 1))
    h2 = src.load('dark_rock', 'h', N); a2 = src.load('dark_rock', 'a', N)
    bloom = ss(0.35, 0.8, n01(spectral(N, 2.6, 42, 2, 40)))
    split = ss(0.06, 0.0, np.abs(spectral(N, 2.8, 43, 2, 16, (6, 1))))
    H = n01(h2) * 0.5 * (0.4 + bloom) + tw * 0.025 * (1 - bloom) + fib * 0.02 - split * 0.4 + spectral(N, 3, 44, 1, 6) * 0.1
    H, ao = finish(H, 0.03)
    col = mix('#45454a', '#6a645e', bloom)
    col *= ((0.96 + 0.08 * over * (1 - bloom)) * (1 + 0.1 * fib) * (1 + 0.12 * flat(a2)) * (0.4 + 0.6 * ao))[..., None]
    return col, H, ao, 0.03


LAYERS = [('baklava', baklava), ('comb', comb), ('gut', gutwall), ('crust', crust)]


def main():
    A, B = [], []
    for name, fn in LAYERS:
        col, H, ao, depth = fn(); col = np.clip(col, 0, 1)
        n = nmap(blur(H, 1.0), depth * N * 0.6)
        A.append(col); B.append(np.dstack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, H]))
        # preview lit from the upper left
        l = np.clip((n * norm([-0.6, 0.5, 0.6])).sum(-1), 0, 1)
        save_img(to_srgb(to_lin(col) * (0.15 + 1.6 * l[..., None])), f'{W}/{name}.jpg', size=512)
        print(name, 'mean', col.mean((0, 1)).round(3), 'lin', to_lin(col).mean((0, 1)).round(3))
    sheet = lambda L: np.concatenate([np.concatenate(L[:2], 1), np.concatenate(L[2:], 1)], 0)
    save_img(sheet(A), 'alien/rock_a.webp', q=80); save_img(sheet(B), 'alien/rock_b.webp', q=75)


if __name__ == '__main__': main()
