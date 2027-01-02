"""Synthesised skin texture: micro relief (pores and furrows), mottling, and patch-based extension of a person's own detail."""
import functools
import numpy as np, cv2
from scipy import ndimage
from scipy.spatial import cKDTree
from .geo import cached, fbm2

f32 = np.float32


def band(n, s0, s1, seed, stretch=(1.0, 1.0), angle=0.0):
    """Tileable noise of unit deviation holding features between s0 and s1 texels."""
    rng = np.random.default_rng(seed)
    F = np.fft.fft2(rng.standard_normal((n, n)))
    fy, fx = np.meshgrid(np.fft.fftfreq(n), np.fft.fftfreq(n), indexing='ij')
    c, s = np.cos(angle), np.sin(angle)
    u, v = (fx * c + fy * s) * stretch[0], (-fx * s + fy * c) * stretch[1]
    f2 = u * u + v * v
    g = np.exp(-2 * (np.pi * s0) ** 2 * f2) - np.exp(-2 * (np.pi * s1) ** 2 * f2)
    o = np.real(np.fft.ifft2(F * g))
    return (o / (o.std() + 1e-9)).astype(f32)


def _cells(n, count, seed, warp=0.0):
    """Distances to the nearest and second nearest of `count` scattered points, in cell widths, tileable."""
    rng = np.random.default_rng(seed); k = int(np.sqrt(count))
    g = (np.stack(np.meshgrid(np.arange(k), np.arange(k)), -1).reshape(-1, 2) + rng.uniform(0.05, 0.95, (k * k, 2))) * n / k
    tree = cKDTree(g, boxsize=n)
    yy, xx = np.mgrid[0:n, 0:n].astype(float)
    if warp:
        xx = xx + band(n, n / k * 0.5, n / k * 2, seed + 1) * warp * n / k; yy = yy + band(n, n / k * 0.5, n / k * 2, seed + 2) * warp * n / k
    d, i = tree.query(np.stack([xx.ravel() % n, yy.ravel() % n], 1) % n, k=2, workers=2)
    return (d[:, 0] * k / n).reshape(n, n), (d[:, 1] * k / n).reshape(n, n), i[:, 0].reshape(n, n), rng


@functools.lru_cache(None)
def micro(n=512):
    """Tileable micro relief of facial skin over about 16 mm: pores of mixed size set in a net of fine furrows.
    Returns height with unit-ish range, negative in pores and furrows."""
    def make():
        K = 20
        d1, d2, i, rng = _cells(n, K * K, 11, 0.08)
        size = rng.uniform(0.12, 0.30, K * K); depth = rng.uniform(0.4, 1.0, K * K) * (rng.random(K * K) > 0.2)
        r = d1 / size[i]
        pores = -depth[i] * np.exp(-r * r * 1.5) + 0.15 * depth[i] * np.exp(-((r - 1.7) / 0.8) ** 2)
        # the net of furrows between plateaus, at two scales
        a1, a2, _, _ = _cells(n, 28 * 28, 21, 0.3)
        b1, b2, _, _ = _cells(n, 12 * 12, 31, 0.35)
        net = -np.exp(-((a2 - a1) / 0.22) ** 2) * 0.22 - np.exp(-((b2 - b1) / 0.10) ** 2) * 0.28 * np.clip(0.5 + 0.7 * band(n, 20, 80, 5), 0, 1)
        # a few longer crossing lines
        lines = 0
        for j, ang in enumerate((0.6, -0.7)):
            q = band(n, 4, 9, 40 + j, (2.5, 1.0), ang)
            lines = lines - np.exp(-(q / 0.3) ** 2) * 0.18 * np.clip(band(n, 25, 90, 50 + j), 0, 1.2)
        h = pores + net + lines + 0.06 * band(n, 2, 5, 7) + 0.12 * band(n, 8, 24, 8)
        h = ndimage.gaussian_filter(h, 1.0, mode='wrap')
        return (h - h.mean()).astype(f32)
    return cached(f'micro3_{n}', make)


@functools.lru_cache(None)
def mottle(n=512):
    """Tileable fields for colour variation of skin: blotches of blood, fine pigment speckle, slow drift."""
    def make():
        a = band(n, 6, 30, 61) * 0.7 + band(n, 2.5, 8, 62) * 0.5
        b = band(n, 1.5, 5, 63) * 0.8 + band(n, 5, 16, 64) * 0.5
        c = band(n, 20, 80, 65)
        return np.dstack([a, b, c]).astype(f32) / np.float32([0.86, 0.94, 1.0])
    return cached(f'mottle1_{n}', make)


def tiled(t, n, reps=None):
    """Repeat a square tile over an n x n image."""
    if reps is not None:
        m = max(8, int(round(n / reps))); t = cv2.resize(t, (m, m), interpolation=cv2.INTER_AREA if m < len(t) else cv2.INTER_LINEAR)
    k = -(-n // len(t)); reps_ = (k, k) + ((1,) if t.ndim == 3 else ())
    return np.tile(t, reps_)[:n, :n]


def extend(detail, good, n_src=24, size=64, seed=3, where=None):
    """Cover the whole image with detail like that found where `good` is high, by scattering overlapping patches.
    detail: (n, n, c) zero-mean. Returns an image of the same shape, or None when too little is known."""
    n = detail.shape[0]; rng = np.random.default_rng(seed)
    one = detail.ndim == 2
    D = detail[..., None] if one else detail
    cover = cv2.blur(np.asarray(good, f32), (size, size))
    cover[:size] = 0; cover[-size:] = 0; cover[:, :size] = 0; cover[:, -size:] = 0
    thr = min(0.9, float(cover.max()) * 0.85)
    if thr < 0.4: return None
    cand = np.argwhere(cover[::4, ::4] >= thr) * 4
    pick = cand[rng.choice(len(cand), min(n_src, len(cand)), replace=False)]
    h = size // 2
    src = [D[i - h:i + h, j - h:j + h] for i, j in pick]
    # drop outliers (a mole, a stray hair) so they do not repeat everywhere
    en = np.array([np.abs(s).mean() for s in src]); med = np.median(en)
    src = [s for s, e in zip(src, en) if e < med * 1.5] or src
    t = (np.arange(size) + 0.5) / size; w1 = np.sin(np.pi * t) ** 1.5; W = (w1[:, None] * w1[None]).astype(f32)
    step = size // 2; m = n + size * 3
    acc = np.zeros((m, m, D.shape[2]), f32); wacc = np.zeros((m, m), f32)
    need = None if where is None else cv2.dilate((where > 0.01).astype(np.uint8), np.ones((size, size), np.uint8))
    for i in range(0, n + size, step):
        for j in range(0, n + size, step):
            if need is not None and not need[min(max(i - h, 0), n - 1), min(max(j - h, 0), n - 1)]: continue
            s = src[rng.integers(len(src))]
            if rng.random() < 0.5: s = s[:, ::-1]
            a, b = i + rng.integers(-step // 4, step // 4 + 1) + step // 2, j + rng.integers(-step // 4, step // 4 + 1) + step // 2
            acc[a:a + size, b:b + size] += s * W[..., None]; wacc[a:a + size, b:b + size] += W * W
    o = h + step // 2
    out = acc[o:o + n, o:o + n] / np.sqrt(np.maximum(wacc[o:o + n, o:o + n], 0.05))[..., None]
    return out[..., 0] if one else out
