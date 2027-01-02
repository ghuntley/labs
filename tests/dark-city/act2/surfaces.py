"""Tileable surfaces for the world under the city."""
import os, sys, math
import numpy as np
from scipy import ndimage as nd
from scipy.spatial import cKDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

N = 1024; sh = (N, N); yy, xx = np.mgrid[0:N, 0:N] / N


def cells(n, seed, warp=0.0, stretch=(1, 1), jit=1.0):
    r = np.random.default_rng(seed)
    s = r.random((n, 2))
    t = np.concatenate([s + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    wx = (fbm(sh, 256, 3, seed + 1, tile=True) - 0.5) * warp; wy = (fbm(sh, 256, 3, seed + 2, tile=True) - 0.5) * warp
    k = np.array(stretch)
    d, i = cKDTree(t * k).query(np.stack([(xx + wx).ravel(), (yy + wy).ravel()], 1) * k, k=2)
    return (d[:, 1] - d[:, 0]).reshape(sh), d[:, 0].reshape(sh), (i[:, 0] % n).reshape(sh)


def out(name, col, h, rough, metal, strength, ao=None):
    if ao is None: ao = np.clip(1 - np.clip((nd.gaussian_filter(h, 8, mode='wrap') - h) * 4, 0, 0.8), 0, 1)
    save(name + '_c.webp', srgb(col), 86)
    save(name + '_n.webp', normal_map(h, strength, tile=True), 90)
    m = np.broadcast_to(metal, sh)
    save(name + '_m.webp', np.stack([ao, np.clip(rough, 0.05, 1), m], -1)[::2, ::2], 85)


# ---- sinew stone: dark rock drawn into long vertical fibres, like petrified roots
n1 = fbm(sh, 400, 6, 1, tile=True); n2 = fbm(sh, 80, 5, 2, tile=True); n3 = fbm(sh, 16, 3, 3, tile=True)
fib = fbm(sh, (340, 90), 5, 4, tile=True)
fib2 = fbm(sh, (200, 50), 4, 5, tile=True)
ridge = 1 - np.abs(fib - 0.5) * 2
e, d, idx = cells(60, 6, warp=0.2, stretch=(1.0, 0.5))
crack = ss(0.01, 0.0, e) * ss(0.5, 0.75, n2)
h = ridge ** 2 * 0.5 + fib2 * 0.25 + n1 * 0.3 + n2 * 0.25 + n3 * 0.08 - crack * 0.15
h = (h - h.min()) / (h.max() - h.min())
col = mix(np.array([0.025, 0.03, 0.03]), np.array([0.11, 0.12, 0.115]), ss(0.2, 0.9, h))
col = mix(col, np.array([0.12, 0.1, 0.07]), ss(0.55, 0.8, n1) * 0.5)
col *= (0.8 + 0.4 * n3)[..., None] * (1 - crack * 0.4)[..., None]
out('sinew', col, h, 0.75 - 0.3 * ss(0.6, 0.9, h) + (n2 - 0.5) * 0.2, 0.0, 14)

# ---- hull: overlapping plates of dark alloy, riveted, engraved with fine channels
r = np.random.default_rng(8)
h = np.zeros(sh); tone = np.zeros(sh); seam = np.zeros(sh)
# irregular courses
ys = np.cumsum([0, 0.18, 0.3, 0.12, 0.25, 0.15])
for j in range(5):
    y0, y1 = ys[j], ys[j + 1]; band = (yy >= y0) & (yy < y1)
    k = r.integers(2, 5); cuts = np.sort((r.random() * 0.2 + np.arange(k)) / k + r.random()) % 1
    for i in range(k):
        x0, x1 = cuts[i], cuts[(i + 1) % k]; w = (x1 - x0) % 1
        u = (xx - x0) % 1; m = band & (u < w)
        dd = np.minimum(np.minimum(u, w - u), np.minimum(yy - y0, y1 - yy))
        h[m] = (0.5 + r.uniform(-0.1, 0.1) + 0.2 * ss(0, 0.008, dd))[m]
        tone[m] = r.random()
        seam = np.maximum(seam, np.where(m, ss(0.004, 0.001, dd), 0))
        # rivets
        if r.random() < 0.7:
            along = np.where(np.minimum(u, w - u) < np.minimum(yy - y0, y1 - yy), yy, u)
            q = np.hypot(((along / 0.04) % 1 - 0.5) * 0.04, dd - 0.016)
            h += np.where(m, ss(0.006, 0.002, q) * 0.25, 0)
        elif r.random() < 0.3:  # engraved channels
            ch = ss(0.3, 0.15, np.abs(((yy - y0) / 0.02) % 1 - 0.5)) * ss(0.03, 0.04, dd)
            h -= np.where(m, ch * 0.2, 0)
n1 = fbm(sh, 300, 6, 11, tile=True); n2 = fbm(sh, 60, 5, 12, tile=True); n3 = fbm(sh, 200, 4, 13, tile=True)
streak = fbm(sh, (400, 12), 4, 14, tile=True)
brush = fbm(sh, (4, 200), 2, 15, tile=True)
h = h + (n2 - 0.5) * 0.08 - seam * 0.3
wear = np.clip((h - nd.gaussian_filter(h, 5, mode='wrap')) * 8, 0, 1) * ss(0.3, 0.7, n2)
grime = ss(0.5, 0.9, n1 * 0.75 + streak * 0.35)
col = mix(np.array([0.07, 0.08, 0.085]), np.array([0.13, 0.12, 0.1]), tone) * (0.9 + 0.2 * brush)[..., None]
col = mix(col, np.array([0.3, 0.27, 0.22]), wear * 0.7)
col = mix(col, np.array([0.04, 0.06, 0.055]), grime * 0.7)
col = mix(col, np.array([0.1, 0.07, 0.045]), ss(0.7, 0.95, n3 * 0.7 + streak * 0.4) * 0.35)
col *= (1 - seam * 0.8)[..., None]
out('hull', col, h, 0.42 + grime * 0.35 + (brush - 0.5) * 0.15 - wear * 0.15 + (tone - 0.5) * 0.1, 0.85 - grime * 0.6, 6)
