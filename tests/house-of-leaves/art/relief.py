# Height maps for parallax occlusion mapping, from the displacement scans.
# Packed five across and four down into two greyscale sheets, in material order.
#   python relief.py
import os
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from fetch import TEX, OUT, tex, height

N, COLS, ROWS = 512, 5, 4
# How much broad drift to take out (sigma in texels), for scans whose tiles tilt or swell.
LEVEL = {'lino': 10, 'marble': 8, 'leather': 14, 'ashfloor': 30, 'asphalt': 40, 'snow': 60, 'sand': 60, 'cinder': 60, 'rock': 70, 'plaster': 30, 'concrete': 30, 'stucco': 30, 'ceiling': 40, 'velvet': 30}
# Scans too faint to use: rebuild the height from the normal map.
FROM_NORMAL = {'oldboards', 'lab', 'wood', 'roof', 'paper', 'ruin'}
# Where plaster has fallen away the wall is darker: let that sink the height too.
PEELED = {'ruin': 1.0}


def grey(p, n=N): return np.asarray(Image.open(p).convert('L').resize((n, n), Image.LANCZOS), np.float32) / 255


def integrate(nm):
    """Frankot-Chellappa: the periodic height field that best fits a normal map (OpenGL convention)."""
    nx, ny = nm[..., 0] * 2 - 1, nm[..., 1] * 2 - 1; nz = np.sqrt(np.clip(1 - nx * nx - ny * ny, 0.05, 1))
    gx, gy = -nx / nz, ny / nz  # image rows run downward
    h, w = gx.shape; fy = np.fft.fftfreq(h)[:, None] * 2 * np.pi; fx = np.fft.fftfreq(w)[None, :] * 2 * np.pi
    den = fx ** 2 + fy ** 2 + (2 * np.pi / 128) ** 2
    return np.real(np.fft.ifft2((-1j * fx * np.fft.fft2(gx) - 1j * fy * np.fft.fft2(gy)) / den)).astype(np.float32)


def band(rng, c, w=0.6, stretch=1.0):
    fy = np.fft.fftfreq(N)[:, None] * N; fx = np.fft.fftfreq(N)[None, :] * N * stretch
    v = np.real(np.fft.ifft2(np.fft.fft2(rng.standard_normal((N, N))) * np.exp(-((np.hypot(fx, fy) - c) / (c * w)) ** 2)))
    return (v / v.std()).astype(np.float32)


def pores(rng, count, r0, r1, where):
    out = np.zeros((N, N), np.float32)
    for _ in range(count):
        x, y = rng.integers(0, N, 2)
        if rng.random() > where[y, x]: continue
        r = r0 + (r1 - r0) * rng.random() ** 2.5; m = int(r * 2) + 2
        g = np.arange(-m, m + 1); d = np.hypot(g[:, None], g[None, :] * rng.uniform(0.8, 1.25)) / r
        pit = np.clip(1 - d * d, 0, 1) ** 0.6 * rng.uniform(0.5, 1)
        ix = np.ix_((g + y) % N, (g + x) % N); out[ix] = np.maximum(out[ix], pit)
    return out


def dressed(k='ash'):
    """The walls of the labyrinth: nearly smooth stone. The scan's broad swell is taken out, and
    fine trowel grain, scattered pores and a few shallow chips are cut into what is left.
    Returns height in 0..1 and the pores alone."""
    rng = np.random.default_rng(1990)
    nm = np.asarray(Image.open(tex(TEX[k])['n']).convert('RGB').resize((N, N), Image.LANCZOS), np.float32) / 255
    h = integrate(nm); h = h - gaussian_filter(h, 7, mode='wrap'); h /= h.std()
    swell = grey(height(TEX[k])); swell = swell - gaussian_filter(swell, 24, mode='wrap'); swell /= swell.std()
    grain = band(rng, 110, 0.7) * 0.6 + band(rng, 48, 0.6) * 0.5 + band(rng, 18, 0.6, 1.6) * 0.35
    where = np.clip(0.45 + 0.5 * band(rng, 5), 0.05, 1)
    pits = np.maximum(pores(rng, 1100, 0.7, 2.0, where) * 0.8, pores(rng, 30, 2.2, 3.6, where) * 0.6)
    # shallow chips with a crisp lip
    ch = band(rng, 14, 0.7) + 0.4 * band(rng, 50); chips = gaussian_filter(np.clip((ch - 2.3) * 4, 0, 1), 0.8, mode='wrap')
    out = 0.78 + 0.035 * h + 0.025 * swell + 0.03 * grain - 0.4 * pits - 0.2 * chips
    return np.clip(out, 0, 1).astype(np.float32), np.maximum(pits, chips * 0.6)


def one(k):
    a = TEX[k]
    if k == 'ash': return dressed()[0]
    if k == 'tile':
        import tile; return tile.make()[2]
    if k in FROM_NORMAL: h = integrate(np.asarray(Image.open(tex(a)['n']).convert('RGB').resize((N, N), Image.LANCZOS), np.float32) / 255)
    else: h = grey(height(a))
    if k in PEELED:
        l = grey(tex(a)['d']); l = gaussian_filter(l, 2.0, mode='wrap')
        body = gaussian_filter(l, 60, mode='wrap'); sunk = np.clip((body - l - 0.01) / 0.06, 0, 1)
        h = (h - h.mean()) / max(h.std(), 1e-6) * 0.12 - gaussian_filter(sunk, 1.2, mode='wrap') * PEELED[k]
    if k in LEVEL: h = h - gaussian_filter(h, LEVEL[k], mode='wrap')
    lo, hi = np.percentile(h, [0.5, 99.5]); h = np.clip((h - lo) / max(hi - lo, 1e-5), 0, 1)
    # keep the body of the surface near the top, so that relief mostly cuts into it
    med = float(np.median(h)); g = np.clip(np.log(0.72) / np.log(np.clip(med, 0.05, 0.95)), 0.45, 2.2)
    h = h ** g
    return gaussian_filter(h, 0.7, mode='wrap')


if __name__ == '__main__':
    names = list(TEX); per = COLS * ROWS
    for s in range(0, len(names), per):
        sheet = np.full((ROWS * N, COLS * N), 1.0, np.float32)
        for i, k in enumerate(names[s:s + per]):
            y, x = (i // COLS) * N, (i % COLS) * N; sheet[y:y + N, x:x + N] = one(k)
        Image.fromarray((sheet * 255 + 0.5).astype(np.uint8), 'L').save(f'{OUT}/m/relief{s // per}.webp', quality=70, method=5)
